import os
import random
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import jwt
from flask import Blueprint, request, jsonify, current_app

from config import Config
from models import db, Quiz, Question, Result, QuizAttempt, UserAttemptedQuestion, MalpracticeEvent
from gamification import gamification_engine
from recommendation_engine import recommendation_engine
from learning_path import learning_path_generator
from notification_service import notification_service
from studyverse_ai import get_ai, parse_json
from datetime import datetime, timedelta

quiz_bp = Blueprint('quiz', __name__)

QUESTIONS_PER_ATTEMPT = 30
QUIZ_TIME_LIMIT_MINUTES = 40
# Three-violation rule: violations 1 and 2 warn and the assessment
# continues; violation 3 stops it immediately as MALPRACTICE. A voluntary
# submit after 1-2 violations is also marked malpractice (DISQUALIFIED)
# in the outcome (see submit_quiz), but does not stop the assessment early.
MAX_VIOLATIONS = 3
VIOLATION_EVENT_TYPES = {
    'tab_switch', 'window_switch', 'fullscreen_exit',
    'visibility_hidden', 'copy_paste', 'right_click',
}

# Serializes question generation + attempt creation within this process so
# simultaneous requests cannot generate duplicates or double-create attempts.
_GENERATION_LOCK = threading.Lock()
# Per-model rate-limit circuit breaker: model name -> epoch until which it
# should be skipped (provider said quota is exhausted until then).
_MODEL_BLOCKED_UNTIL = {}
_GENERATION_MAX_ROUNDS = 12
_GENERATION_BATCH = 5


def _student_id(data=None):
    """Authenticated student id: JWT is authoritative, body is legacy fallback."""
    auth = request.headers.get('Authorization', '')
    if auth.lower().startswith('bearer '):
        token = auth[7:].strip()
        if token:
            try:
                payload = jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=['HS256'])
                return int(payload.get('user_id'))
            except Exception:
                pass
    sid = ((data or {}).get('student_id')
           if isinstance(data, dict) else None)
    if sid is None:
        sid = request.args.get('student_id', type=int)
    try:
        return int(sid) if sid is not None else None
    except (TypeError, ValueError):
        return None


def _attempted_question_ids(student_id, pool_ids=None, pool_quiz_ids=None):
    """Question IDs this user has already seen in submitted quizzes.

    Source of truth is UserAttemptedQuestion; ids from legacy Result rows
    (created before that table existed) are merged in so previous attempts
    are never repeated. When pool ids are given, only that pool is queried
    (column-only, category-scoped) instead of loading the user's full history.
    """
    if pool_ids is not None:
        ids = {row[0] for row in db.session.query(UserAttemptedQuestion.question_id)
               .filter(UserAttemptedQuestion.student_id == student_id,
                       UserAttemptedQuestion.question_id.in_(pool_ids)).all()}
        q = (db.session.query(Result.answers_detail)
             .filter(Result.student_id == student_id))
        if pool_quiz_ids:
            q = q.filter(Result.quiz_id.in_(pool_quiz_ids))
        for (details,) in q.all():
            if isinstance(details, list):
                for detail in details:
                    if isinstance(detail, dict) and detail.get('question_id') is not None:
                        try:
                            qid = int(detail['question_id'])
                        except (TypeError, ValueError):
                            continue
                        if qid in pool_ids:
                            ids.add(qid)
        return ids

    ids = {row.question_id for row in
           UserAttemptedQuestion.query.filter_by(student_id=student_id).all()}
    for result in Result.query.filter_by(student_id=student_id).all():
        details = result.answers_detail
        if isinstance(details, list):
            for detail in details:
                if isinstance(detail, dict) and detail.get('question_id') is not None:
                    try:
                        ids.add(int(detail['question_id']))
                    except (TypeError, ValueError):
                        pass
    return ids


def _category_quiz_ids(quiz):
    """Question pool for an attempt: all quizzes in the same category.

    Each individual quiz bank is smaller than 30 questions, while a whole
    category holds enough questions for repeated 30-question attempts.
    """
    if quiz.category:
        ids = [q.id for q in Quiz.query.filter_by(category=quiz.category).all()]
        if ids:
            return ids
    return [quiz.id]


DIFFICULTY_LEVELS = ('easy', 'medium', 'hard')


def _normalize_difficulty(value):
    """Canonical difficulty key ('easy'|'medium'|'hard') or None when the
    value is blank/unknown. Case/space-insensitive; never guesses."""
    v = str(value or '').strip().lower()
    return v if v in DIFFICULTY_LEVELS else None





def _difficulty_pool(quiz):
    """Per-quiz pools by difficulty: {level: [Question]} for this quiz
    only (no cross-quiz/category mixing when a level is selected)."""
    pool = Question.query.filter_by(quiz_id=quiz.id).all()
    return {lvl: [q for q in pool if _normalize_difficulty(q.difficulty) == lvl]
            for lvl in DIFFICULTY_LEVELS}


def _shuffle_options(question):
    """One random display order of the original option letters."""
    letters = ['A', 'B', 'C', 'D']
    random.shuffle(letters)
    return letters


def _serialize_question(q, display_order=None):
    """Serialize with options in the attempt's display order; the letters
    A-D in the payload always refer to display positions."""
    orig = {'A': q.option_a, 'B': q.option_b, 'C': q.option_c, 'D': q.option_d}
    order = display_order if display_order and len(display_order) == 4 else ['A', 'B', 'C', 'D']
    options = {}
    for pos, letter in enumerate('ABCD'):
        options[letter] = orig.get(order[pos], '')
    return {
        'id': q.id,
        'question_text': q.question_text,
        'options': options,
        'topic': q.topic,
        'subtopic': q.subtopic,
        'difficulty': q.difficulty,
        'explanation': q.explanation,
    }


@quiz_bp.route('/all', methods=['GET'])
def get_all_quizzes():
    quizzes = Quiz.query.all()
    out = []
    for q in quizzes:
        pools = _difficulty_pool(q)
        out.append({
            'id': q.id,
            'title': q.title,
            'description': q.description,
            # Every attempt is exactly 30 questions in 40 minutes.
            'time_limit': QUIZ_TIME_LIMIT_MINUTES,
            'attempt_question_count': QUESTIONS_PER_ATTEMPT,
            'difficulty': q.difficulty or 'medium',
            'category': q.category,
            'is_adaptive': q.is_adaptive,
            'questions_count': len(q.questions),
            'difficulty_counts': {lvl: len(pools[lvl]) for lvl in DIFFICULTY_LEVELS},
            'created_at': q.created_at.isoformat()
        })
    return jsonify(out), 200


def _normalized_question_text(text):
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', '', str(text or '').lower())).strip()


def _find_resumable_attempt(student_id, quiz_id, difficulty=None):
    query = (QuizAttempt.query
             .filter_by(student_id=student_id, quiz_id=quiz_id)
             .filter(QuizAttempt.status.in_(['in_progress', 'malpractice', 'prepared'])))
    if difficulty:
        query = query.filter(QuizAttempt.difficulty == difficulty)
    candidates = query.order_by(QuizAttempt.id.desc()).all()
    # Expire stale 'prepared' attempts (never begun): their questions were
    # never marked attempted, so a fresh prepare may reuse them safely.
    stale_cutoff = datetime.utcnow() - timedelta(minutes=30)
    changed = False
    for a in candidates:
        if a.status == 'prepared' and (a.created_at is None or a.created_at < stale_cutoff):
            a.status = 'abandoned'
            changed = True
            continue
        if a.status in ('in_progress', 'prepared') or (a.status == 'malpractice' and a.result_id is None):
            if changed:
                db.session.commit()
            return a
    if changed:
        db.session.commit()
    return None


# Quizzes using the fixed 10 Easy + 10 Medium + 10 Hard distribution.
# (Matched by title, case-insensitive; other quizzes keep legacy flow.)
DISTRIBUTION_TITLES = {'logical reasoning', 'quantitative aptitude', 'verbal ability'}
DISTRIBUTION_PER_LEVEL = 10


def _uses_distribution(quiz):
    return str(quiz.title or '').strip().lower() in DISTRIBUTION_TITLES


def _generate_for_level(quiz, level, needed, existing_norm, deadline):
    """Generate `needed` new original questions at one difficulty level,
    reusing the existing AI generator with a level-specific topic hint."""
    if needed <= 0:
        return []
    topics = sorted({q.topic for q in quiz.questions if q.topic}) or [quiz.title]
    hint_quiz = quiz
    # _generate_unique_questions prompts with quiz.title; level is encoded
    # via the topic hint so candidates come back at the wanted level and
    # are filtered by their returned difficulty at save/validation time.
    return _generate_unique_questions(
        hint_quiz, needed, existing_norm,
        [f'{t} ({level} level)' for t in topics], deadline=deadline)


def _displayed_correct_letter(question, option_orders):
    """Displayed letter (position in the shuffled order) of the correct
    option. Legacy attempts without stored orders display A-D as-is.
    Legacy rows with a blank stored correct_option have no correct
    letter (''), so they can never be scored as correct."""
    orig_correct = str(question.correct_option or '').strip().upper()
    if orig_correct not in ('A', 'B', 'C', 'D'):
        return ''
    order = (option_orders or {}).get(str(question.id))
    if not order or len(order) != 4 or orig_correct not in order:
        return orig_correct
    return 'ABCD'[order.index(orig_correct)]


def _reserved_question_ids(student_id, category_quiz_ids):
    """Question IDs reserved by this user's other active attempts in the
    same category. Excluded when selecting a new attempt so the same
    question can never be assigned twice to the same user."""
    rows = (QuizAttempt.query
            .filter(QuizAttempt.student_id == student_id,
                    QuizAttempt.quiz_id.in_(category_quiz_ids),
                    QuizAttempt.status.in_(['in_progress', 'malpractice', 'prepared']))
            .all())
    reserved = set()
    for a in rows:
        if a.status == 'malpractice' and a.result_id is not None:
            continue
        reserved.update(a.question_ids or [])
    return reserved


def _terminate_if_disqualified(attempt):
    """Convert an in-progress attempt that already reached the violation
    threshold to 'malpractice' so resumed/legacy attempts (recorded under
    an older threshold) terminate with terminated=true in the payload."""
    if attempt.status == 'in_progress' and (attempt.violation_count or 0) >= MAX_VIOLATIONS:
        attempt.status = 'malpractice'
        attempt.termination_reason = (
            f'Auto-terminated after {attempt.violation_count} violation(s)'
        )[:300]
        db.session.commit()


def _attempt_payload(quiz, attempt, questions, resumed, generated_count=0):
    orders = attempt.option_orders or {}
    return {
        'id': quiz.id,
        'title': quiz.title,
        'description': quiz.description,
        'time_limit': QUIZ_TIME_LIMIT_MINUTES,
        'attempt_question_count': QUESTIONS_PER_ATTEMPT,
        'difficulty': attempt.difficulty or quiz.difficulty or 'medium',
        'category': quiz.category,
        'is_adaptive': quiz.is_adaptive,
        'attempt_id': attempt.id,
        'resumed': resumed,
        'generated_questions': generated_count,
        'terminated': attempt.status == 'malpractice',
        'violation_count': attempt.violation_count or 0,
        'max_violations': MAX_VIOLATIONS,
        'started_at': attempt.started_at.isoformat() if attempt.started_at else None,
        'questions': [_serialize_question(q, orders.get(str(q.id))) for q in questions],
    }


def _retry_delay_seconds(exc, default=10):
    """Extract provider's suggested retry delay (seconds) from an error, if any."""
    match = re.search(r'try again in ([\d.]+)\s*s', str(exc or ''))
    if match:
        try:
            return float(match.group(1))
        except ValueError:
            pass
    return default


def _generate_unique_questions(quiz, needed, existing_norm_texts, topics, deadline=None):
    """Generate up to `needed` new unique MCQs with AI. Returns validated dicts.

    Every candidate is checked against existing question texts (normalized)
    and against other accepted candidates, so duplicates are never saved.
    """
    if needed <= 0:
        return []
    system = (
        'You are an expert exam question setter for an online learning platform. '
        'Return ONLY a JSON object like {"questions": [{"question_text": "...", '
        '"options": {"A": "...", "B": "...", "C": "...", "D": "..."}, '
        '"correct_option": "A", "topic": "...", "difficulty": "easy|medium|hard", '
        '"explanation": "..."}]}. Each question must have exactly one correct '
        'answer and three plausible wrong options. Distribute the correct '
        'answers evenly across A, B, C and D - do not make A correct for all.'
    )
    # Token-efficient prompts: each batch only gets a rotating slice of the
    # existing questions (server-side dedupe against the full bank happens
    # at save time regardless). Including the whole bank in every call burned
    # the daily Groq token quota.
    existing_texts = list(existing_norm_texts)
    slice_size = 50

    # Build batch specs, then call the AI for all batches in parallel.
    # Worker threads only call the AI API - no database access off-thread.
    batch_specs = []
    remaining = needed
    batch_index = 0
    while remaining > 0:
        batch = min(_GENERATION_BATCH, remaining)
        remaining -= batch
        topic_hint = topics[batch_index % len(topics)] if topics else quiz.title
        batch_specs.append((batch, topic_hint, batch_index))
        batch_index += 1

    def _call_ai(spec):
        batch, topic_hint, idx = spec
        if existing_texts:
            start = (idx * slice_size) % len(existing_texts)
            rotated = existing_texts[start:start + slice_size] + existing_texts[:start]
            existing_list = '\n'.join(f'- {t}' for t in rotated[:slice_size])
        else:
            existing_list = '(none yet)'
        prompt = (
            f'Create exactly {batch} new multiple-choice questions for the quiz '
            f'"{quiz.title}" (category: {quiz.category or "General"}), focusing on '
            f'topic "{topic_hint}" (vary sub-topics and angles across questions). '
            'They must be genuinely different in wording and concept from every '
            'existing question listed below - do not rephrase any of them. '
            'Keep options short and explanations to one short sentence.\n\n'
            f'EXISTING QUESTIONS (do not repeat or closely paraphrase these):\n'
            + existing_list
        )
        # Try primary, then fallback model; on rate-limit errors respect the
        # provider's stated retry delay (capped) and retry, instead of
        # burning further quota with instant retries.
        fallback_model = os.getenv('STUDYVERSE_FALLBACK_MODEL', 'openai/gpt-oss-20b')
        primary_model = os.getenv('STUDYVERSE_TEXT_MODEL', 'openai/gpt-oss-120b')
        last_error = None
        for attempt_no in range(3):
            if deadline is not None and time.time() >= deadline:
                break
            if time.time() >= _MODEL_BLOCKED_UNTIL.get(primary_model, 0):
                try:
                    result = get_ai().complete_json(system, prompt, max_tokens=3000)
                    candidates = result.get('questions') if isinstance(result, dict) else result
                    return candidates if isinstance(candidates, list) else []
                except Exception as exc:
                    last_error = exc
                    if '429' in str(exc) or 'RateLimit' in type(exc).__name__:
                        _MODEL_BLOCKED_UNTIL[primary_model] = time.time() + min(
                            _retry_delay_seconds(exc, default=120), 600)
                    print(f"[quiz-gen] primary model failed (batch={batch}, try={attempt_no + 1}): "
                          f"{type(exc).__name__}: {str(exc)[:300]}", flush=True)
            # Fallback chain: secondary model with its own quota, then a
            # last-resort model. Each has separate daily token limits.
            fallback_chain = [
                (fallback_model, {'reasoning_effort': 'low'}, 6000, False),
                (os.getenv('STUDYVERSE_FALLBACK_MODEL_2', 'allam-2-7b'), {}, 4000, True),
            ]
            for fb_model, extra_kwargs, fb_max_tokens, use_json_mode in fallback_chain:
                if time.time() < _MODEL_BLOCKED_UNTIL.get(fb_model, 0):
                    continue  # known quota-exhausted - go straight to next model
                try:
                    ai = get_ai()
                    # gpt-oss-20b without response_format: on long outputs JSON
                    # mode can fail validation when generation is truncated;
                    # parse_json handles fenced/plain JSON robustly. The
                    # last-resort model works reliably WITH json mode.
                    fb_kwargs = {
                        'model': fb_model,
                        'messages': [
                            {'role': 'system', 'content': system},
                            {'role': 'user', 'content': prompt},
                        ],
                        'temperature': 0.4,
                        'max_tokens': fb_max_tokens,
                    }
                    fb_kwargs.update(extra_kwargs)
                    if use_json_mode:
                        fb_kwargs['response_format'] = {'type': 'json_object'}
                    response = ai.client.chat.completions.create(**fb_kwargs)
                    result = parse_json(response.choices[0].message.content or '')
                    candidates = result.get('questions') if isinstance(result, dict) else result
                    return candidates if isinstance(candidates, list) else []
                except Exception as exc:
                    last_error = exc
                    if '429' in str(exc) or 'RateLimit' in type(exc).__name__:
                        _MODEL_BLOCKED_UNTIL[fb_model] = time.time() + min(
                            _retry_delay_seconds(exc, default=120), 600)
                    print(f"[quiz-gen] fallback {fb_model} failed (batch={batch}, try={attempt_no + 1}): "
                          f"{type(exc).__name__}: {str(exc)[:300]}", flush=True)
                    continue
            if attempt_no < 2:
                if deadline is not None and time.time() >= deadline:
                    break
                wait = _retry_delay_seconds(last_error, default=10 * (attempt_no + 1))
                wait = min(wait, 75)
                if deadline is not None:
                    wait = min(wait, max(0, deadline - time.time()))
                if wait <= 0:
                    break
                time.sleep(wait)
        print(f"[quiz-gen] giving up batch={batch} after retries: {last_error}", flush=True)
        return []

    if batch_specs:
        with ThreadPoolExecutor(max_workers=min(4, len(batch_specs))) as executor:
            batch_results = list(executor.map(_call_ai, batch_specs))
    else:
        batch_results = []

    accepted = []
    accepted_norm = set(existing_norm_texts)
    for candidates in batch_results:
        for cand in candidates:
            if len(accepted) >= needed:
                break
            if not isinstance(cand, dict):
                continue
            text = str(cand.get('question_text') or '').strip()
            options = cand.get('options') or {}
            if not isinstance(options, dict):
                continue
            opt_values = {k: str(options.get(k) or '').strip() for k in 'ABCD'}
            correct = str(cand.get('correct_option') or '').strip().upper()
            if len(text) < 10 or correct not in 'ABCD':
                continue
            if any(not v for v in opt_values.values()):
                continue
            if len({_normalized_question_text(v) for v in opt_values.values()}) < 4:
                continue  # duplicate options
            norm = _normalized_question_text(text)
            if not norm or norm in accepted_norm:
                continue  # duplicate of existing or already-accepted question
            accepted_norm.add(norm)
            cand_topic = str(cand.get('topic') or '').strip()
            if topics and cand_topic not in topics:
                cand_topic = topics[len(accepted) % len(topics)]
            difficulty = str(cand.get('difficulty') or 'medium').strip().lower()
            if difficulty not in ('easy', 'medium', 'hard'):
                difficulty = 'medium'
            accepted.append({
                'question_text': text,
                'options': opt_values,
                'correct_option': correct,
                'topic': (cand_topic or quiz.title)[:100],
                'difficulty': difficulty,
                'explanation': (str(cand.get('explanation') or '').strip() or None),
            })

    return accepted


def _save_generated_questions(quiz, candidates):
    """Save generated candidates, re-checking duplicates against the live DB.

    Must be called while holding _GENERATION_LOCK (short critical section).
    A concurrent request may have saved a look-alike question while AI calls
    were in flight; those are discarded here instead of being duplicated.
    Returns the newly saved Question objects.
    """
    pool = Question.query.filter(Question.quiz_id.in_(_category_quiz_ids(quiz))).all()
    existing_norm = {_normalized_question_text(q.question_text) for q in pool}
    saved = []
    for cand in candidates:
        norm = _normalized_question_text(cand['question_text'])
        if not norm or norm in existing_norm:
            continue
        existing_norm.add(norm)
        question = Question(
            quiz_id=quiz.id,
            question_text=cand['question_text'],
            option_a=cand['options']['A'],
            option_b=cand['options']['B'],
            option_c=cand['options']['C'],
            option_d=cand['options']['D'],
            correct_option=cand['correct_option'],
            topic=cand['topic'],
            difficulty=cand['difficulty'],
            explanation=cand['explanation'],
        )
        db.session.add(question)
        saved.append(question)
    if saved:
        db.session.commit()
    return saved


TARGET_POOL_SIZE = 150
_REPLENISH_LOCK = threading.Lock()


def _schedule_pool_replenish(quiz_id, student_id=None):
    """Top up questions in a daemon thread (non-blocking) so quiz starts
    never wait for inline generation.

    Targets: global pool >= TARGET_POOL_SIZE and, when a student is given,
    that student's unseen questions in the category >= 60 (enough for the
    next two attempts). Only one worker runs at a time (non-blocking lock);
    generation happens outside the DB lock and saving re-checks duplicates
    under _GENERATION_LOCK.
    """
    if not _REPLENISH_LOCK.acquire(blocking=False):
        return
    app = current_app._get_current_object()

    def worker():
        try:
            with app.app_context():
                quiz = Quiz.query.get(quiz_id)
                if not quiz:
                    return
                category_ids = _category_quiz_ids(quiz)
                pool = Question.query.filter(
                    Question.quiz_id.in_(category_ids)).all()
                needed = 0
                if len(pool) < TARGET_POOL_SIZE:
                    needed = max(needed, min(30, TARGET_POOL_SIZE - len(pool)))
                if student_id:
                    pool_ids = {q.id for q in pool}
                    attempted = _attempted_question_ids(student_id, pool_ids, category_ids)
                    unseen = len(pool) - len(attempted)
                    if unseen < 60:
                        needed = max(needed, min(30, 60 - unseen))
                if needed <= 0:
                    return
                topics = sorted({q.topic for q in quiz.questions if q.topic}) or [quiz.title]
                existing_norm = {_normalized_question_text(q.question_text) for q in pool}
                candidates = _generate_unique_questions(
                    quiz, needed, existing_norm, topics, deadline=time.time() + 240)
                if candidates:
                    with _GENERATION_LOCK:
                        _save_generated_questions(quiz, candidates)
        except Exception:
            try:
                db.session.rollback()
            except Exception:
                pass
        finally:
            _REPLENISH_LOCK.release()

    threading.Thread(target=worker, daemon=True).start()


@quiz_bp.route('/<int:quiz_id>', methods=['GET'])
def get_quiz(quiz_id):
    """Start/resume an attempt with 30 unseen questions for this user.

    With ?prepare=1 the attempt is created in 'prepared' status (timer not
    started, started_at is None) so the frontend can fetch questions while
    the user reads instructions; POST /begin then starts the timer.
    """
    quiz = Quiz.query.get_or_404(quiz_id)
    student_id = _student_id()
    if not student_id:
        return jsonify({'error': 'Please login to start a quiz'}), 401
    prepare_only = request.args.get('prepare') in ('1', 'true', 'yes')

    # ---- Fixed distribution attempt: 10 Easy + 10 Medium + 10 Hard ----
    # Applies to Logical Reasoning / Quantitative Aptitude / Verbal
    # Ability only (per-quiz pools). Strict no-repeat via the permanent
    # UserAttemptedQuestion history across all levels; never recycles.
    # Short levels are topped up by generating original questions
    # (existing AI generator); if generation cannot fill a level, a
    # clear insufficient-questions message is returned instead.
    if _uses_distribution(quiz):
        attempt = _find_resumable_attempt(student_id, quiz_id)
        if attempt:
            _terminate_if_disqualified(attempt)
            by_id = {q.id: q for q in Question.query.filter(Question.id.in_(attempt.question_ids or [])).all()}
            questions = [by_id[qid] for qid in (attempt.question_ids or []) if qid in by_id]
            return jsonify(_attempt_payload(quiz, attempt, questions, resumed=True)), 200

        deadline = time.time() + 150
        generated_total = 0
        for _cycle in range(4):
            pools = _difficulty_pool(quiz)
            pool_ids = {q.id for q in Question.query.filter_by(quiz_id=quiz.id).all()}
            attempted_ids = _attempted_question_ids(student_id, pool_ids, [quiz.id])
            reserved_ids = _reserved_question_ids(student_id, [quiz.id])
            excluded = attempted_ids | reserved_ids
            unseen_by_level = {
                lvl: [q for q in pools[lvl] if q.id not in excluded]
                for lvl in DIFFICULTY_LEVELS
            }
            short = {lvl: DISTRIBUTION_PER_LEVEL - len(unseen_by_level[lvl])
                     for lvl in DIFFICULTY_LEVELS if len(unseen_by_level[lvl]) < DISTRIBUTION_PER_LEVEL}
            if not short:
                with _GENERATION_LOCK:
                    attempt = _find_resumable_attempt(student_id, quiz_id)
                    if attempt:
                        by_id = {q.id: q for q in Question.query.filter(Question.id.in_(attempt.question_ids or [])).all()}
                        questions = [by_id[qid] for qid in (attempt.question_ids or []) if qid in by_id]
                        return jsonify(_attempt_payload(quiz, attempt, questions, resumed=True, generated_count=generated_total)), 200
                    pools_now = _difficulty_pool(quiz)
                    unseen_now = {
                        lvl: [q for q in pools_now[lvl] if q.id not in excluded]
                        for lvl in DIFFICULTY_LEVELS
                    }
                    if all(len(unseen_now[lvl]) >= DISTRIBUTION_PER_LEVEL for lvl in DIFFICULTY_LEVELS):
                        selected = []
                        for lvl in DIFFICULTY_LEVELS:
                            selected.extend(random.sample(unseen_now[lvl], DISTRIBUTION_PER_LEVEL))
                        random.shuffle(selected)
                        attempt = QuizAttempt(
                            student_id=student_id,
                            quiz_id=quiz.id,
                            category=quiz.category,
                            difficulty='mixed_10_10_10',
                            option_orders={str(q.id): _shuffle_options(q) for q in selected},
                            question_ids=[q.id for q in selected],
                            status='prepared' if prepare_only else 'in_progress',
                        )
                        db.session.add(attempt)
                        db.session.commit()
                        if prepare_only:
                            attempt.started_at = None
                            db.session.commit()
                if attempt:
                    return jsonify(_attempt_payload(quiz, attempt, selected, resumed=False, generated_count=generated_total)), 200
                continue

            # Top up short levels with newly generated original questions.
            if time.time() >= deadline:
                break
            existing_norm = {_normalized_question_text(q.question_text)
                             for lvl in DIFFICULTY_LEVELS for q in pools[lvl]}
            # Never generate more than is needed to reach 30 unseen per level.
            any_saved = False
            for lvl, need in short.items():
                if time.time() >= deadline:
                    break
                try:
                    candidates = _generate_for_level(quiz, lvl, need, existing_norm, deadline)
                except Exception:
                    db.session.rollback()
                    candidates = []
                if not candidates:
                    continue
                # Keep only candidates validated at the requested level.
                level_candidates = [c for c in candidates
                                    if _normalize_difficulty(c.get('difficulty')) == lvl]
                if not level_candidates:
                    continue
                with _GENERATION_LOCK:
                    saved = _save_generated_questions(quiz, level_candidates)
                    generated_total += len(saved)
                    if saved:
                        any_saved = True
            if not any_saved:
                break

        pools = _difficulty_pool(quiz)
        pool_ids = {q.id for q in Question.query.filter_by(quiz_id=quiz.id).all()}
        attempted_ids = _attempted_question_ids(student_id, pool_ids, [quiz.id])
        details = []
        for lvl in DIFFICULTY_LEVELS:
            total_lvl = len(pools[lvl])
            unseen_lvl = len([q for q in pools[lvl] if q.id not in attempted_ids])
            details.append(f'{lvl.capitalize()}: {unseen_lvl} unseen of {total_lvl} available')
        return jsonify({
            'error': ('Not enough new questions are available for ' + quiz.title +
                      ' to start a 30-question quiz (10 Easy, 10 Medium, 10 Hard). ' +
                      '; '.join(details) + '. Questions already attempted are never repeated.'),
            'insufficient_questions': True,
            'distribution': {'easy': DISTRIBUTION_PER_LEVEL, 'medium': DISTRIBUTION_PER_LEVEL, 'hard': DISTRIBUTION_PER_LEVEL},
        }), 400

    # Resume an in-progress/prepared attempt: refreshing / relogging in
    # returns the SAME questions, so the no-repeat rule cannot be bypassed.
    # A 'malpractice' attempt with no result yet is also resumable so the
    # frontend can finish its forced submission (violation count persists).
    attempt = _find_resumable_attempt(student_id, quiz_id)
    if attempt:
        _terminate_if_disqualified(attempt)
        by_id = {q.id: q for q in Question.query.filter(Question.id.in_(attempt.question_ids or [])).all()}
        questions = [by_id[qid] for qid in (attempt.question_ids or []) if qid in by_id]
        return jsonify(_attempt_payload(quiz, attempt, questions, resumed=True)), 200

    # Slow AI generation runs OUTSIDE the lock; the lock only guards the
    # short save + attempt-creation sections, so other quiz starts are never
    # blocked behind generation (previously every start queued behind it).
    generated_count = 0
    attempt = None
    selected = None
    # Hard bound on interactive generation: prepare resolves (success or a
    # clear 502) within this budget instead of hanging indefinitely.
    generation_deadline = time.time() + 150
    category_quiz_ids = _category_quiz_ids(quiz)
    # Extra cycles so a successful generation on the last pass still gets a
    # following iteration to re-check unseen and create the attempt.
    for _cycle in range(5):
        pool = Question.query.filter(Question.quiz_id.in_(category_quiz_ids)).all()
        pool_ids = {q.id for q in pool}
        attempted_ids = _attempted_question_ids(student_id, pool_ids, category_quiz_ids)
        excluded_ids = attempted_ids | _reserved_question_ids(student_id, category_quiz_ids)
        unseen = [q for q in pool if q.id not in excluded_ids]

        if len(unseen) >= QUESTIONS_PER_ATTEMPT:
            with _GENERATION_LOCK:
                # Another concurrent request may have created the attempt meanwhile.
                attempt = _find_resumable_attempt(student_id, quiz_id)
                if attempt:
                    by_id = {q.id: q for q in Question.query.filter(Question.id.in_(attempt.question_ids or [])).all()}
                    questions = [by_id[qid] for qid in (attempt.question_ids or []) if qid in by_id]
                    return jsonify(_attempt_payload(quiz, attempt, questions, resumed=True, generated_count=generated_count)), 200
                # Recompute inside the lock: unseen may have shrunk meanwhile.
                pool_now = Question.query.filter(Question.quiz_id.in_(category_quiz_ids)).all()
                pool_now_ids = {q.id for q in pool_now}
                attempted_now = _attempted_question_ids(student_id, pool_now_ids, category_quiz_ids)
                excluded_now = attempted_now | _reserved_question_ids(student_id, category_quiz_ids)
                unseen_now = [q for q in pool_now if q.id not in excluded_now]
                if len(unseen_now) >= QUESTIONS_PER_ATTEMPT:
                    selected = random.sample(unseen_now, QUESTIONS_PER_ATTEMPT)
                    attempt = QuizAttempt(
                        student_id=student_id,
                        quiz_id=quiz.id,
                        category=quiz.category,
                        question_ids=[q.id for q in selected],
                        status='prepared' if prepare_only else 'in_progress',
                    )
                    db.session.add(attempt)
                    db.session.commit()
                    if prepare_only:
                        # Column default stamps started_at on insert; clear it
                        # so the timer only starts at /begin.
                        attempt.started_at = None
                        db.session.commit()
            if attempt:
                break
            continue  # unseen shrank under the lock - loop to generate more

        # Not enough unseen questions: generate outside the lock, then save
        # under the lock (saving re-checks duplicates against the live DB).
        topics = sorted({q.topic for q in quiz.questions if q.topic}) or [quiz.title]
        existing_norm = {_normalized_question_text(q.question_text) for q in pool}
        if time.time() >= generation_deadline:
            break
        try:
            candidates = _generate_unique_questions(
                quiz, QUESTIONS_PER_ATTEMPT - len(unseen), existing_norm, topics,
                deadline=generation_deadline)
        except Exception as exc:
            db.session.rollback()
            return jsonify({
                'error': f'Could not prepare your quiz right now: {exc}',
            }), 502
        if not candidates:
            continue
        with _GENERATION_LOCK:
            saved = _save_generated_questions(quiz, candidates)
            generated_count += len(saved)
    else:
        return jsonify({
            'error': 'Could not prepare your quiz right now. Please try again in a moment.',
        }), 502

    if not attempt:
        return jsonify({
            'error': 'Could not prepare your quiz right now. Please try again in a moment.',
        }), 502

    # Keep the category pool topped up in the background for future starts.
    _schedule_pool_replenish(quiz.id, student_id)
    return jsonify(_attempt_payload(quiz, attempt, selected, resumed=False, generated_count=generated_count)), 200


@quiz_bp.route('/<int:quiz_id>/begin', methods=['POST'])
def begin_quiz(quiz_id):
    """Start the timer for a prepared attempt (idempotent for in-progress)."""
    data = request.get_json(silent=True) or {}
    student_id = _student_id(data)
    if not student_id:
        return jsonify({'error': 'Please login to start a quiz'}), 401
    quiz = Quiz.query.get_or_404(quiz_id)
    try:
        attempt_id = int(data.get('attempt_id'))
    except (TypeError, ValueError):
        return jsonify({'error': 'Invalid attempt'}), 400
    attempt = (QuizAttempt.query
               .filter_by(id=attempt_id, student_id=student_id, quiz_id=quiz_id)
               .first())
    if not attempt:
        return jsonify({'error': 'Quiz attempt not found for this user'}), 404
    if attempt.status == 'submitted' or (attempt.status == 'malpractice' and attempt.result_id is not None):
        return jsonify({'error': 'This quiz attempt has already been submitted'}), 409

    _terminate_if_disqualified(attempt)
    was_prepared = attempt.status == 'prepared'
    if was_prepared:
        attempt.status = 'in_progress'
        attempt.started_at = datetime.utcnow()
        db.session.commit()
    by_id = {q.id: q for q in Question.query.filter(Question.id.in_(attempt.question_ids or [])).all()}
    questions = [by_id[qid] for qid in (attempt.question_ids or []) if qid in by_id]
    return jsonify(_attempt_payload(quiz, attempt, questions, resumed=not was_prepared)), 200


@quiz_bp.route('/<int:quiz_id>/violation', methods=['POST'])
def record_violation(quiz_id):
    """Persist one malpractice event server-side and return the authoritative count.

    The count lives on the attempt row, so refreshing or relogging in can
    never reset it. At MAX_VIOLATIONS the attempt is terminated server-side;
    the frontend then submits it and the score is saved as invalid.
    """
    data = request.get_json(silent=True) or {}
    student_id = _student_id(data)
    if not student_id:
        return jsonify({'error': 'Please login to continue the quiz'}), 401

    event_type = (data.get('event_type') or '').strip()
    if event_type not in VIOLATION_EVENT_TYPES:
        return jsonify({'error': 'Invalid violation type'}), 400

    attempt_id = data.get('attempt_id')
    try:
        attempt_id = int(attempt_id)
    except (TypeError, ValueError):
        return jsonify({'error': 'Invalid attempt'}), 400

    attempt = (QuizAttempt.query
               .filter_by(id=attempt_id, student_id=student_id, quiz_id=quiz_id)
               .first())
    if not attempt:
        return jsonify({'error': 'Quiz attempt not found for this user'}), 404
    if attempt.status == 'submitted':
        return jsonify({'error': 'This attempt has already been submitted'}), 409
    if attempt.status not in ('in_progress', 'malpractice'):
        return jsonify({'error': 'This attempt is no longer active'}), 409

    attempt.violation_count = (attempt.violation_count or 0) + 1
    db.session.add(MalpracticeEvent(
        attempt_id=attempt.id,
        student_id=student_id,
        quiz_id=quiz_id,
        event_type=event_type,
    ))

    terminated = attempt.violation_count >= MAX_VIOLATIONS
    if terminated and attempt.status == 'in_progress':
        attempt.status = 'malpractice'
        attempt.termination_reason = (
            f'Auto-terminated after {attempt.violation_count} violations '
            f'(last: {event_type})'
        )[:300]
    db.session.commit()

    return jsonify({
        'violation_count': attempt.violation_count,
        'max_violations': MAX_VIOLATIONS,
        'terminated': terminated,
        'attempt_status': attempt.status,
        'event_type': event_type,
    }), 201


@quiz_bp.route('/<int:quiz_id>/submit', methods=['POST'])
def submit_quiz(quiz_id):
    data = request.get_json(silent=True) or {}
    student_id = _student_id(data)
    answers = data.get('answers', {}) or {}
    if not isinstance(answers, dict):
        answers = {}
    response_time = data.get('response_time', 0) or 0

    if not student_id:
        return jsonify({'error': 'Please login to submit a quiz'}), 401

    quiz = Quiz.query.get_or_404(quiz_id)

    # The attempt (and its exact question set) is determined server-side.
    attempt = None
    attempt_id = data.get('attempt_id')
    if attempt_id:
        try:
            attempt_id = int(attempt_id)
        except (TypeError, ValueError):
            return jsonify({'error': 'Invalid attempt'}), 400
    if attempt_id:
        attempt = (QuizAttempt.query
                   .filter_by(id=attempt_id, student_id=student_id, quiz_id=quiz_id)
                   .first())
        if not attempt:
            return jsonify({'error': 'Quiz attempt not found for this user'}), 404
    else:
        candidates = (QuizAttempt.query
                      .filter_by(student_id=student_id, quiz_id=quiz_id)
                      .filter(QuizAttempt.status.in_(['in_progress', 'malpractice']))
                      .order_by(QuizAttempt.started_at.desc())
                      .all())
        attempt = next(
            (a for a in candidates
             if a.status == 'in_progress' or (a.status == 'malpractice' and a.result_id is None)),
            None,
        )
    if not attempt:
        return jsonify({'error': 'No active quiz attempt found. Please start the quiz again.'}), 400
    if attempt.status == 'submitted' or (attempt.status == 'malpractice' and attempt.result_id is not None):
        return jsonify({'error': 'This quiz attempt has already been submitted'}), 409

    # Malpractice is decided server-side from the persisted violation count:
    # ANY recorded violation marks the submitted assessment MALPRACTICE /
    # DISQUALIFIED (violations 1-2 only warn during the assessment; a submit
    # after them is still recorded as disqualified with the score calculated
    # for the record but excluded from all performance analytics).
    # A client may also report termination at the 3-violation limit (e.g. its
    # violation requests failed offline); pad the count to the threshold and
    # record the claim as events so the attempt is still invalidated.
    violation_count = attempt.violation_count or 0
    if data.get('malpractice') and violation_count < MAX_VIOLATIONS:
        while violation_count < MAX_VIOLATIONS:
            violation_count += 1
            db.session.add(MalpracticeEvent(
                attempt_id=attempt.id,
                student_id=student_id,
                quiz_id=quiz_id,
                event_type='client_reported_termination',
            ))
        attempt.violation_count = violation_count
    is_malpractice = violation_count >= 1
    malpractice_reason = None
    if is_malpractice:
        malpractice_reason = (
            (data.get('malpractice_reason') or '').strip()
            or attempt.termination_reason
            or f'Invalid assessment: {violation_count} malpractice violation(s) reached the limit'
        )[:300]

    by_id = {q.id: q for q in Question.query.filter(Question.id.in_(attempt.question_ids or [])).all()}
    questions = [by_id[qid] for qid in (attempt.question_ids or []) if qid in by_id]
    option_orders = attempt.option_orders or {}
    total = len(questions)
    if total == 0:
        return jsonify({'error': 'This attempt has no valid questions'}), 400

    correct = 0
    wrong = 0
    unanswered = 0
    details = []
    topic_perf = {}

    for question in questions:
        user_answer = answers.get(str(question.id))
        if user_answer is None or (isinstance(user_answer, str) and not user_answer.strip()):
            user_answer = None
            unanswered += 1
            is_correct = False
        elif _displayed_correct_letter(question, option_orders) == user_answer:
            correct += 1
            is_correct = True
        else:
            wrong += 1
            is_correct = False
        details.append({
            'question_id': question.id,
            'question_text': question.question_text,
            'user_answer': user_answer,
            'correct_answer': question.correct_option,
            'is_correct': is_correct,
            'topic': question.topic,
            'subtopic': question.subtopic,
            'difficulty': question.difficulty,
            'explanation': question.explanation if not is_correct else None
        })

        topic = question.topic or 'General'
        if topic not in topic_perf:
            topic_perf[topic] = {'correct': 0, 'total': 0, 'time': 0}
        topic_perf[topic]['total'] += 1
        if is_correct:
            topic_perf[topic]['correct'] += 1

    try:
        response_time = float(response_time)
    except (TypeError, ValueError):
        response_time = 0
    # Never credit more time than the 40-minute limit.
    response_time = max(0.0, min(response_time, QUIZ_TIME_LIMIT_MINUTES * 60))

    per_q_time = response_time / total if total > 0 else 0
    score = (correct / total) * 100 if total > 0 else 0
    mistake_frequency = ((wrong + unanswered) / total) * 100 if total > 0 else 0
    existing_results = Result.query.filter_by(student_id=student_id, quiz_id=quiz_id).count()

    topic_mastery = {}
    for topic, perf in topic_perf.items():
        topic_mastery[topic] = round((perf['correct'] / perf['total'] * 100), 2)

    correct_streak = 0
    max_streak = 0
    for d in details:
        if d['is_correct']:
            correct_streak += 1
            max_streak = max(max_streak, correct_streak)
        else:
            correct_streak = 0

    confidence = (score * 0.6) + (max(0, 100 - per_q_time * 2) * 0.4)
    guessing_score = 0
    for d in details:
        if not d['is_correct'] and per_q_time < 5:
            guessing_score += 1
    guessing_score = (guessing_score / total * 100) if total > 0 else 0

    # The actual score is always calculated and stored for the record, but a
    # malpractice row is marked is_malpractice=True: the review screen shows
    # the DISQUALIFIED result (no marks/percentage) and every performance
    # calculation filters these rows out via is_malpractice.
    result = Result(
        student_id=student_id,
        quiz_id=quiz_id,
        score=score,
        total_questions=total,
        correct_answers=correct,
        # Legacy invariant: correct + incorrect == total (wrong + unanswered).
        incorrect_answers=wrong + unanswered,
        response_time=response_time,
        retry_count=existing_results,
        mistake_frequency=mistake_frequency,
        answers_detail=details,
        learning_speed=per_q_time,
        topic_mastery=topic_mastery,
        confidence_level=round(confidence, 2),
        guessing_score=round(guessing_score, 2),
        consistency_score=round(max(100 - (abs(score - 50) * 0.5), 0), 2),
        is_malpractice=is_malpractice,
        malpractice_reason=malpractice_reason,
        violation_count=violation_count,
    )
    db.session.add(result)
    db.session.flush()  # assign result.id before linking attempted rows

    # Only NOW (after submission) are these questions marked attempted.
    attempt.status = 'malpractice' if is_malpractice else 'submitted'
    if is_malpractice:
        attempt.termination_reason = malpractice_reason
    attempt.submitted_at = datetime.utcnow()
    attempt.result_id = result.id

    already = {row.question_id for row in
               UserAttemptedQuestion.query.filter_by(student_id=student_id).all()}
    for q in questions:
        if q.id not in already:
            db.session.add(UserAttemptedQuestion(
                student_id=student_id,
                question_id=q.id,
                quiz_id=quiz_id,
                result_id=result.id,
            ))

    db.session.commit()

    # Keep the category pool topped up in the background for the next start.
    _schedule_pool_replenish(quiz_id, student_id)

    # Invalidated (malpractice) attempts earn no XP, recommendations or
    # learning-path progress: their marks stay out of performance analytics.
    if not is_malpractice:
        try:
            gamification_engine.process_quiz_result(student_id, result)
        except Exception:
            pass
        try:
            recommendation_engine.generate(student_id)
        except Exception:
            pass
        try:
            learning_path_generator.update_progress(student_id, quiz_id, score)
        except Exception:
            pass

    # Persisted violation details (type + timestamp) for the result screen
    # and reports. Queried after commit so client-reported events are saved.
    violation_details = [{
        'event_type': ev.event_type,
        'created_at': ev.created_at.isoformat() if ev.created_at else None,
    } for ev in (MalpracticeEvent.query
                 .filter_by(attempt_id=attempt.id)
                 .order_by(MalpracticeEvent.created_at.asc(), MalpracticeEvent.id.asc())
                 .all())]
    assessment_status = 'DISQUALIFIED' if is_malpractice else 'COMPLETED'
    attempt_payload = {
        'result_id': result.id,
        'attempt_id': attempt.id,
        'is_malpractice': is_malpractice,
        'status': 'MALPRACTICE' if is_malpractice else 'COMPLETED',
        'assessment_status': assessment_status,
        'quiz_title': quiz.title,
        'malpractice_reason': malpractice_reason,
        'violation_count': violation_count,
        'violation_details': violation_details,
        'assessment_date': result.attempted_at.isoformat() if result.attempted_at else None,
        'attempted_at': result.attempted_at.isoformat() if result.attempted_at else None,
        'started_at': attempt.started_at.isoformat() if attempt.started_at else None,
        'submitted_at': attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        'time_taken_seconds': response_time,
        # Actual calculated score is returned for the record (Condition C);
        # the frontend malpractice screen does not display marks/percentage
        # for a disqualified assessment.
        'score': score,
        'correct_answers': correct,
        'total_questions': total,
    }
    if is_malpractice:
        return jsonify(attempt_payload), 201

    return jsonify({
        **attempt_payload,
        'score': score,
        'total_questions': total,
        'correct_answers': correct,
        'wrong_answers': wrong,
        'incorrect_answers': wrong + unanswered,
        'unanswered_questions': unanswered,
        'answered_questions': total - unanswered,
        'response_time': response_time,
        'mistake_frequency': mistake_frequency,
        'learning_speed': per_q_time,
        'confidence_level': round(confidence, 2),
        'guessing_score': round(guessing_score, 2),
        'topic_mastery': topic_mastery,
        'details': details
    }), 201
