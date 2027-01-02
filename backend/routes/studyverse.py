"""StudyVerse AI tools - additive Flask blueprint.

All routes live under /api/studyverse and reuse the existing Groq key/config.
Existing PadiMate routes and data are untouched.
"""
import io
import json
import jwt
from flask import Blueprint, request, jsonify

from config import Config
from models import db, StudyPlan, ResumeRecord, TranslationHistory
from studyverse_ai import get_ai

studyverse_bp = Blueprint('studyverse', __name__)

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_PDF_CHARS = 16000

TEACHER_SYSTEM = (
    'You are an expert tutor in an AI learning platform called PadiMate. '
    'Answer accurately, clearly and in simple exam-friendly language. '
    'Use Markdown formatting when helpful.'
)


def error(message, status=400):
    return jsonify({'error': message}), status


def student_id_from_request():
    """Read the student id from the token (preferred) or request data.

    The existing backend already issues JWTs containing user_id; this only
    reads that claim so saved StudyVerse data stays user-specific. It does not
    change login/authentication behaviour.
    """
    auth = request.headers.get('Authorization', '')
    if auth.lower().startswith('bearer '):
        token = auth[7:].strip()
        if token:
            try:
                payload = jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=['HS256'])
                return int(payload.get('user_id'))
            except Exception:
                pass
    body = request.get_json(silent=True) or {}
    sid = request.args.get('student_id', type=int) or body.get('student_id')
    try:
        return int(sid) if sid is not None else None
    except (TypeError, ValueError):
        return None


def allowed_upload(file_storage, extensions):
    if not file_storage or not file_storage.filename:
        return False
    return file_storage.filename.lower().endswith(tuple(extensions))


def read_upload(file_storage, extensions):
    if not allowed_upload(file_storage, extensions):
        return None, 'Unsupported file type'
    file_storage.seek(0, io.SEEK_END)
    size = file_storage.tell()
    file_storage.seek(0)
    if size > MAX_UPLOAD_BYTES:
        return None, 'File is too large (maximum 10 MB)'
    return file_storage.read(), None


def extract_pdf_text(file_storage):
    try:
        from pypdf import PdfReader
    except ImportError:
        return None, 0, 'PDF support is not installed on the server'
    raw, problem = read_upload(file_storage, ('.pdf',))
    if problem:
        return None, 0, problem
    try:
        reader = PdfReader(io.BytesIO(raw))
        # Detect encrypted / password-protected PDFs early
        try:
            is_encrypted = getattr(reader, 'is_encrypted', False)
        except Exception:
            is_encrypted = False
        if is_encrypted:
            return None, 0, 'This PDF is password-protected. Please upload an unprotected file.'
        pages = []
        for page in reader.pages:
            pages.append(page.extract_text() or '')
        text = '\n\n'.join(pages).strip()
        if not text:
            return None, len(pages), 'No readable text found in this PDF (it may be image-based or corrupted)'
        return text[:MAX_PDF_CHARS], len(pages), None
    except Exception as exc:
        msg = str(exc)
        if 'password' in msg.lower() or 'encrypted' in msg.lower() or 'decrypt' in msg.lower():
            return None, 0, 'This PDF is password-protected. Please upload an unprotected file.'
        return None, 0, f'Could not read PDF: {msg}'


def extract_pdf_pages(file_storage):
    """Return (page_texts, page_count, error) preserving page boundaries."""
    try:
        from pypdf import PdfReader
    except ImportError:
        return None, 0, 'PDF support is not installed on the server'
    raw, problem = read_upload(file_storage, ('.pdf',))
    if problem:
        return None, 0, problem
    try:
        reader = PdfReader(io.BytesIO(raw))
        try:
            is_encrypted = getattr(reader, 'is_encrypted', False)
        except Exception:
            is_encrypted = False
        if is_encrypted:
            return None, 0, 'This PDF is password-protected. Please upload an unprotected file.'
        pages = [(page.extract_text() or '').strip() for page in reader.pages]
        if not any(pages):
            return None, len(pages), 'No readable text found in this PDF (it may be image-based or corrupted)'
        return pages, len(pages), None
    except Exception as exc:
        msg = str(exc)
        if 'password' in msg.lower() or 'encrypted' in msg.lower() or 'decrypt' in msg.lower():
            return None, 0, 'This PDF is password-protected. Please upload an unprotected file.'
        return None, 0, f'Could not read PDF: {msg}'


def extract_docx_text(file_storage):
    try:
        from docx import Document
    except ImportError:
        return None, 0, 'DOCX support is not installed on the server'
    raw, problem = read_upload(file_storage, ('.docx',))
    if problem:
        return None, 0, problem
    try:
        document = Document(io.BytesIO(raw))
        paragraphs = []
        for para in document.paragraphs:
            if para.text.strip():
                paragraphs.append(para.text)
        # Also extract table text
        for table in document.tables:
            for row in table.rows:
                cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if cells:
                    paragraphs.append(' | '.join(cells))
        text = '\n'.join(paragraphs).strip()
        if not text:
            return None, 0, 'No readable text found in this DOCX file'
        return text[:MAX_PDF_CHARS], 0, None
    except Exception as exc:
        msg = str(exc)
        if 'password' in msg.lower() or 'encrypted' in msg.lower():
            return None, 0, 'This DOCX is password-protected. Please upload an unprotected file.'
        return None, 0, f'Could not read DOCX: {msg}'


RESUME_SYSTEM = (
    'You are an expert resume reviewer and ATS (Applicant Tracking System) specialist. '
    'Analyze the resume text below and return ONLY valid JSON. Never invent degrees, '
    'colleges, companies, job roles, dates, certifications, skills, projects or experience '
    'that are not present in the text. Use only facts found in the resume. '
    'Return a JSON object with these exact keys:\n'
    '- overall_score: number 0-100 (overall resume quality)\n'
    '- ats_score: number 0-100 (ATS compatibility)\n'
    '- ats_feedback: string (concise ATS-specific feedback)\n'
    '- summary: string (brief professional summary)\n'
    '- education: array of strings (education entries found)\n'
    '- skills: array of strings (technical skills found)\n'
    '- projects: array of strings (projects found)\n'
    '- experience: array of strings (work/internship experience found)\n'
    '- certifications: array of strings (certifications found)\n'
    '- languages: array of strings (languages found)\n'
    '- strengths: array of strings (resume strengths)\n'
    '- weaknesses: array of strings (resume weaknesses)\n'
    '- missing_skills: array of strings (commonly expected skills not found)\n'
    '- missing_keywords: array of strings (ATS keywords missing from resume)\n'
    '- grammar_issues: array of strings (grammar/spelling/formatting issues)\n'
    '- formatting_issues: array of strings (structure/formatting problems)\n'
    '- suggestions: array of strings (actionable improvement suggestions)\n'
    'All string values must be plain text. All array values must be arrays of strings. '
    'If a section is not found, return an empty array for it.'
)


@studyverse_bp.route('/image-answer', methods=['POST'])
def image_answer():
    image = request.files.get('image') or request.files.get('file')
    raw, problem = read_upload(image, ('.png', '.jpg', '.jpeg', '.webp', '.gif'))
    if problem:
        return error(problem)
    question = (request.form.get('question') or '').strip()
    try:
        answer = get_ai().answer_image(raw, image.mimetype or 'image/png', question)
        return jsonify({'answer': answer}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


import re

PAGE_CITE_PATTERN = re.compile(r'\bpage\s*(\d+)\b', re.IGNORECASE)


def _relevant_pdf_pages(page_texts, question, answer, page_count):
    """Find page references mentioned by the answer, else best keyword matches."""
    cited = []
    for match in PAGE_CITE_PATTERN.finditer(answer or ''):
        try:
            num = int(match.group(1))
        except ValueError:
            continue
        if 1 <= num <= page_count and num not in cited:
            cited.append(num)
    if cited:
        return sorted(cited)

    stop_words = {
        'about', 'above', 'after', 'again', 'also', 'answer', 'because', 'been',
        'before', 'being', 'between', 'could', 'describe', 'does', 'document',
        'explain', 'from', 'have', 'into', 'list', 'main', 'more', 'most', 'only',
        'other', 'page', 'pdf', 'please', 'question', 'said', 'same', 'should',
        'some', 'such', 'summary', 'summarize', 'than', 'that', 'their', 'them',
        'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under',
        'very', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'your',
    }
    keywords = [
        w for w in re.findall(r'[A-Za-z][A-Za-z0-9_-]{3,}', (question or '').lower())
        if w not in stop_words
    ]
    if not keywords:
        return []
    scores = []
    for idx, text in enumerate(page_texts):
        lower = (text or '').lower()
        score = sum(lower.count(word) for word in keywords)
        if score:
            scores.append((score, idx + 1))
    if not scores:
        return []
    scores.sort(reverse=True)
    top_score = scores[0][0]
    return sorted(page for score, page in scores[:2] if score >= max(1, top_score * 0.35))


@studyverse_bp.route('/pdf-qa', methods=['POST'])
def pdf_qa():
    page_texts, pages, problem = extract_pdf_pages(request.files.get('file') or request.files.get('pdf'))
    if problem:
        return error(problem)
    question = (request.form.get('question') or '').strip()
    if not question:
        return error('Please enter a question')
    labeled_parts = []
    used_chars = 0
    for idx, text in enumerate(page_texts):
        if not text:
            continue
        block = f'[Page {idx + 1}]\n{text}'
        if used_chars + len(block) > MAX_PDF_CHARS:
            remaining = MAX_PDF_CHARS - used_chars
            if remaining > 80:
                labeled_parts.append(block[:remaining])
            break
        labeled_parts.append(block)
        used_chars += len(block) + 2
    labeled_text = '\n\n'.join(labeled_parts)
    prompt = (
        'Answer using ONLY the following PDF text. If the answer is not present in the '
        'document, say so clearly. Every PDF page starts with a marker like [Page 2]. '
        'When the answer comes from specific pages, cite them inline like (Page 2) and '
        'finish with a line "Sources: Page 2, Page 5".\n\n'
        f'PDF TEXT:\n{labeled_text}\n\nQUESTION:\n{question}'
    )
    try:
        answer = get_ai().complete(TEACHER_SYSTEM, prompt)
        page_refs = _relevant_pdf_pages(page_texts, question, answer, pages)
        return jsonify({'answer': answer, 'pages': pages, 'page_refs': page_refs}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


NOTES_GUIDES = {
    'short': (
        'Write short, quick-revision notes. Cover only important points, simple '
        'definitions and key concepts in a quick revision format. Use brief bullet '
        'points and short headings, with no lengthy paragraphs.'
    ),
    'medium': (
        'Write medium-length, exam-ready notes suitable for semester exam preparation. '
        'Cover clear topic explanations, important definitions, main concepts with '
        'examples, and advantages and disadvantages wherever applicable. Use headings, '
        'subheadings, bullet points and numbered lists.'
    ),
    'detailed': (
        'Write detailed, in-depth study notes. Cover complete topic explanations with '
        'subheadings and descriptions, examples and important points, advantages, '
        'disadvantages and applications. Use headings, subheadings, bullet points and '
        'numbered lists.'
    ),
}


@studyverse_bp.route('/notes', methods=['POST'])
def notes():
    data = request.get_json(silent=True) or {}
    topic = (data.get('topic') or '').strip()
    if not topic:
        return error('Please enter a subject or topic')
    raw_level = data.get('level') or data.get('length') or data.get('detail') or 'detailed'
    level = str(raw_level).lower()
    if level not in NOTES_GUIDES:
        level = 'detailed'
    prompt = (
        f'{NOTES_GUIDES[level]}\n\n'
        f'Topic: {topic}\n\n'
        'Format the response with Markdown headings, subheadings, bullet points and '
        'numbered lists where appropriate. Do not use tables, LaTeX or display math, '
        'HTML tags, or code fences. Write equations in plain text. Write in the same '
        'language as the topic (for example, Tamil if the topic is in Tamil).'
    )
    max_tokens = {'short': 1200, 'medium': 2200, 'detailed': 3200}[level]
    try:
        notes_text = get_ai().complete(TEACHER_SYSTEM, prompt, max_tokens=max_tokens)
        return jsonify({'notes': notes_text, 'level': level}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


def _normalize_question_type(value):
    raw = str(value or 'mcq').strip().lower()
    if raw in ('mcq', 'multiple-choice', 'multiple_choice', 'objective'):
        return 'mcq'
    if raw in ('descriptive', 'descriptive_questions', 'written', 'theory', 'subjective'):
        return 'descriptive'
    if raw in ('mixed', 'mix', 'both', 'all'):
        return 'mixed'
    return None


@studyverse_bp.route('/questions', methods=['POST'])
def questions():
    data = request.get_json(silent=True) or {}
    topic = (data.get('topic') or '').strip()
    if not topic:
        return error('Please enter a topic or paste notes')
    difficulty = (data.get('difficulty') or 'medium').lower()
    if difficulty not in ('easy', 'medium', 'hard'):
        return error('Difficulty must be easy, medium or hard')

    raw_count = data.get('count', data.get('num_questions', 8))
    try:
        count = int(raw_count)
    except (TypeError, ValueError):
        return error('Number of questions must be a whole number between 1 and 20')
    if count < 1 or count > 20:
        return error('Number of questions must be between 1 and 20')

    question_type = _normalize_question_type(
        data.get('type') or data.get('question_type') or data.get('kind') or 'mcq'
    )
    if question_type is None:
        return error('Question type must be mcq, descriptive or mixed')

    notes_text = (data.get('notes') or '').strip()[:6000]
    if question_type == 'mcq':
        schema = (
            f'Generate exactly {count} multiple-choice questions. Return JSON with a '
            '"questions" array. Each item must have: type ("mcq"), question, options '
            '(object with keys A, B, C, D), answer (one letter A/B/C/D) and explanation.'
        )
    elif question_type == 'descriptive':
        schema = (
            f'Generate exactly {count} descriptive (written-answer) questions. Return JSON '
            'with a "questions" array. Each item must have: type ("descriptive"), question, '
            'answer (a clear model answer) and explanation (key points / why it matters).'
        )
    else:
        schema = (
            f'Generate exactly {count} questions mixing MCQs and descriptive questions '
            '(roughly half of each when count allows). Return JSON with a "questions" array. '
            'MCQ items must have type ("mcq"), question, options (object with keys A, B, C, D), '
            'answer (one letter A/B/C/D) and explanation. Descriptive items must have type '
            '("descriptive"), question, answer (model answer) and explanation (key points).'
        )
    prompt = (
        f'{schema} Difficulty: {difficulty}.\n'
        f'Topic: {topic}\n'
        + (f'Source notes:\n{notes_text}\n' if notes_text else '')
        + 'Make every question distinct and directly relevant to the topic and difficulty.'
    )
    try:
        result = get_ai().complete_json(TEACHER_SYSTEM, prompt, max_tokens=6000)
        items = result.get('questions') if isinstance(result, dict) else result
        if not isinstance(items, list):
            raise ValueError('Unexpected question format')
        clean = []
        for item in items:
            if len(clean) >= count:
                break
            if not isinstance(item, dict) or not item.get('question'):
                continue
            raw_type = str(item.get('type') or '').strip().lower()
            has_options = isinstance(item.get('options'), (dict, list)) and bool(item.get('options'))
            if raw_type in ('descriptive', 'written', 'theory', 'subjective') or (
                question_type == 'mixed' and raw_type == 'descriptive'
            ):
                item_type = 'descriptive'
            elif raw_type in ('mcq', 'multiple-choice', 'multiple_choice', 'objective'):
                item_type = 'mcq'
            elif question_type == 'descriptive' and not has_options:
                item_type = 'descriptive'
            elif question_type == 'mixed' and not has_options:
                item_type = 'descriptive'
            else:
                item_type = 'mcq'

            if item_type == 'descriptive':
                clean.append({
                    'type': 'descriptive',
                    'question': str(item.get('question')),
                    'answer': str(item.get('answer', '')),
                    'explanation': str(item.get('explanation', '')),
                })
            else:
                options = item.get('options') or {}
                if isinstance(options, list):
                    options = dict(zip('ABCD', options[:4]))
                answer = str(item.get('answer', 'A')).strip().upper()[:1]
                if answer not in 'ABCD':
                    answer = 'A'
                clean.append({
                    'type': 'mcq',
                    'question': str(item.get('question')),
                    'options': {k: str(options.get(k, '')) for k in 'ABCD'},
                    'answer': answer,
                    'explanation': str(item.get('explanation', '')),
                })
        return jsonify({
            'questions': clean,
            'count': len(clean),
            'difficulty': difficulty,
            'question_type': question_type,
        }), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@studyverse_bp.route('/assignment-generate', methods=['POST'])
def assignment_generate():
    data = request.get_json(silent=True) or {}
    topic = (data.get('topic') or '').strip()
    subject = (data.get('subject') or '').strip()
    length = (data.get('length') or '').strip()
    language = (data.get('language') or 'English').strip()
    if language not in ('English', 'Tamil'):
        language = 'English'
    if not topic:
        return error('Please enter a topic')
    if not length:
        return error('Please enter the required assignment length (e.g. 1000 words or 5 pages)')
    lang_instruction = 'Write the entire assignment in English.' if language == 'English' else 'Write the entire assignment in Tamil language. Use Tamil script.'
    prompt = (
        f'Generate an assignment with a length of approximately {length}. '
        'Include: Introduction, key headings with explanations, examples, and a conclusion. '
        f'{lang_instruction}\n\n'
        f'Subject: {subject or "General"}\n'
        f'Topic: {topic}\n\n'
        'Use Markdown formatting with headings, subheadings, bullet points, and numbered lists where appropriate. '
        'Ensure the content is original and directly relevant to the topic. '
        'Try to match the requested length as closely as possible.'
    )
    try:
        assignment = get_ai().complete(TEACHER_SYSTEM, prompt, max_tokens=3000)
        return jsonify({
            'assignment': assignment,
            'topic': topic,
            'subject': subject,
            'length': length,
            'language': language,
        }), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


def _clean_interview_item(item, extra_keys=()):
    if not isinstance(item, dict):
        return None
    question = str(item.get('question') or '').strip()
    if not question:
        return None
    cleaned = {
        'question': question,
        'answer': str(item.get('answer') or '').strip(),
        'explanation': str(item.get('explanation') or '').strip(),
    }
    for key in extra_keys:
        cleaned[key] = str(item.get(key) or '').strip()
    return cleaned


@studyverse_bp.route('/interview-prepare', methods=['POST'])
def interview_prepare():
    data = request.get_json(silent=True) or {}
    topic = (data.get('topic') or '').strip()
    role = (data.get('role') or '').strip()[:120]
    difficulty = (data.get('difficulty') or 'beginner').lower()
    language = (data.get('language') or 'English').strip()
    num_questions = data.get('num_questions')
    try:
        num_questions = int(num_questions) if num_questions is not None else 5
    except (TypeError, ValueError):
        return error('Number of questions must be a valid positive integer')
    if num_questions < 1:
        return error('Number of questions must be at least 1')
    if num_questions > 25:
        return error('Number of questions must be 25 or fewer')
    if difficulty not in ('beginner', 'intermediate', 'advanced'):
        difficulty = 'beginner'
    if language not in ('English', 'Tamil'):
        language = 'English'
    if not topic:
        return error('Please enter a topic')

    BATCH_SIZE = 10
    all_technical = []
    all_hr = []
    all_aptitude = []
    all_coding = []
    all_tips = []
    seen_questions = set()
    result = None

    batches_needed = (num_questions + BATCH_SIZE - 1) // BATCH_SIZE
    remaining = num_questions
    role_line = f'Target role: {role}.' if role else 'Target role: General / not specified.'

    for batch_idx in range(batches_needed):
        batch_count = min(BATCH_SIZE, remaining)
        remaining -= batch_count
        exclude = ''
        if seen_questions:
            exclude = f'\nAvoid repeating questions similar to these: {", ".join(list(seen_questions)[:30])}.'
        prompt = (
            f'You are an experienced interviewer and career coach. Generate interview preparation content for the topic "{topic}".\n'
            f'{role_line}\n'
            f'Difficulty level: {difficulty}.\n'
            f'Language: {language}.\n\n'
            'Return JSON with exactly these keys:\n'
            '- technical_questions: array of objects with {question, answer, explanation, category}\n'
            '- hr_questions: array of objects with {question, answer, explanation}\n'
            '- aptitude_questions: array of objects with {question, answer, explanation, category}\n'
            '- coding_questions: array of objects with {question, answer, explanation, language}\n'
            '- tips: array of 5 short, practical interview tips for this role and topic\n'
            f'Generate exactly {batch_count} questions for each category.\n'
            f'Write all content in {language}. Use {language} language for all questions, answers, explanations and tips.\n'
            f'Ensure questions are relevant to {topic} and the target role, and appropriate for {difficulty} level. '
            'Each explanation must explain why the answer is correct or what the interviewer is looking for.'
            f'{exclude}\n'
        )
        try:
            result = get_ai().complete_json(TEACHER_SYSTEM, prompt, max_tokens=7000)
            if not isinstance(result, dict):
                result = {}
            tech = result.get('technical_questions', []) or []
            hr = result.get('hr_questions', []) or []
            apt = result.get('aptitude_questions', []) or []
            cod = result.get('coding_questions', []) or []
            result_tips = result.get('tips', []) or []
            if not all_tips and isinstance(result_tips, list):
                all_tips = [str(tip).strip() for tip in result_tips if str(tip).strip()][:6]
            for q in tech:
                item = _clean_interview_item(q, ('category',))
                if item and item['question'] not in seen_questions:
                    seen_questions.add(item['question'])
                    all_technical.append(item)
            for q in hr:
                item = _clean_interview_item(q)
                if item and item['question'] not in seen_questions:
                    seen_questions.add(item['question'])
                    all_hr.append(item)
            for q in apt:
                item = _clean_interview_item(q, ('category',))
                if item and item['question'] not in seen_questions:
                    seen_questions.add(item['question'])
                    all_aptitude.append(item)
            for q in cod:
                item = _clean_interview_item(q, ('language',))
                if item and item['question'] not in seen_questions:
                    seen_questions.add(item['question'])
                    all_coding.append(item)
        except Exception as exc:
            return error(f'AI request failed on batch {batch_idx + 1}: {exc}', 502)

    return jsonify({
        'topic': topic,
        'role': role,
        'difficulty': difficulty,
        'language': language,
        'num_questions': num_questions,
        'technical_questions': all_technical[:num_questions],
        'hr_questions': all_hr[:num_questions],
        'aptitude_questions': all_aptitude[:num_questions],
        'coding_questions': all_coding[:num_questions],
        'tips': all_tips,
    }), 200


@studyverse_bp.route('/planner', methods=['POST'])
def planner():
    data = request.get_json(silent=True) or {}
    subjects = data.get('subjects')
    if isinstance(subjects, list):
        subjects = ', '.join(str(s) for s in subjects)
    subjects = (subjects or '').strip()
    if not subjects:
        return error('Please enter at least one subject')
    hours = data.get('hours_per_day', 2)
    try:
        hours = float(hours)
    except (TypeError, ValueError):
        return error('Invalid study hours')
    if hours <= 0 or hours > 24:
        return error('Study hours must be between 0 and 24')
    exams = data.get('exam_dates') or ''
    prompt = (
        'Create a realistic study timetable. Return JSON with "daily" (array of '
        '{day, subjects, duration_hours, tasks}) and "weekly" (array of '
        '{week, focus, subjects, milestones}). Subjects: ' + subjects +
        f'. Available hours per day: {hours}. Exam dates: {exams or "not specified"}.'
    )
    try:
        plan = get_ai().complete_json(TEACHER_SYSTEM, prompt, max_tokens=3000)
        if not isinstance(plan, dict):
            plan = {'daily': [], 'weekly': []}
        return jsonify({'plan': plan, 'saved': False}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@studyverse_bp.route('/plans', methods=['GET'])
def list_plans():
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    plans = StudyPlan.query.filter_by(student_id=sid).order_by(StudyPlan.created_at.desc()).all()
    return jsonify({'plans': [{
        'id': p.id,
        'title': p.title,
        'plan': p.plan,
        'created_at': p.created_at.isoformat() if p.created_at else None,
    } for p in plans]}), 200


@studyverse_bp.route('/plans', methods=['POST'])
def save_plan():
    data = request.get_json(silent=True) or {}
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    title = (data.get('title') or '').strip() or 'My study plan'
    plan = data.get('plan')
    if not isinstance(plan, (dict, list)):
        return error('Invalid plan data')
    record = StudyPlan(student_id=sid, title=title[:200], plan=plan)
    db.session.add(record)
    db.session.commit()
    return jsonify({'id': record.id, 'message': 'Study plan saved'}), 201


@studyverse_bp.route('/plans/<int:plan_id>', methods=['DELETE'])
def delete_plan(plan_id):
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    record = StudyPlan.query.filter_by(id=plan_id, student_id=sid).first()
    if not record:
        return error('Study plan not found', 404)
    db.session.delete(record)
    db.session.commit()
    return jsonify({'message': 'Study plan deleted'}), 200


@studyverse_bp.route('/skills', methods=['POST'])
def skills():
    data = request.get_json(silent=True) or {}
    skill = (data.get('skill') or '').strip()
    if not skill:
        return error('Please enter a skill')
    prompt = (
        'Create a beginner-to-advanced learning roadmap for ' + skill + '. '
        'Return JSON with keys beginner, intermediate, advanced, projects, milestones; '
        'each value is an array of short strings.'
    )
    try:
        roadmap = get_ai().complete_json(TEACHER_SYSTEM, prompt, max_tokens=2500)
        if not isinstance(roadmap, dict):
            roadmap = {}
        for key in ('beginner', 'intermediate', 'advanced', 'projects', 'milestones'):
            if not isinstance(roadmap.get(key), list):
                roadmap[key] = []
        return jsonify({'roadmap': roadmap}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@studyverse_bp.route('/flashcards', methods=['POST'])
def flashcards():
    data = request.get_json(silent=True) or {}
    topic = (data.get('topic') or '').strip()
    if not topic:
        return error('Please enter a topic')
    try:
        count = int(data.get('count', 10))
    except (TypeError, ValueError):
        count = 10
    count = max(3, min(count, 30))
    prompt = (
        f'Generate {count} flashcards for {topic}. Return JSON with a "flashcards" array '
        'of objects with question and answer strings. Keep answers short.'
    )
    try:
        result = get_ai().complete_json(TEACHER_SYSTEM, prompt, max_tokens=3000)
        items = result.get('flashcards') if isinstance(result, dict) else result
        if not isinstance(items, list):
            raise ValueError('Unexpected flashcard format')
        cards = [{'question': str(i.get('question', '')), 'answer': str(i.get('answer', ''))}
                 for i in items if isinstance(i, dict) and i.get('question')][:30]
        return jsonify({'flashcards': cards}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@studyverse_bp.route('/resume', methods=['POST'])
def resume():
    file_storage = request.files.get('file') or request.files.get('resume') or request.files.get('pdf')
    job_role = (request.form.get('job_role') or '').strip()

    text = None
    pages = 0
    problem = None

    if not file_storage or not file_storage.filename:
        return error('Please upload a PDF or DOCX resume file')

    filename = file_storage.filename.lower()

    if filename.endswith('.pdf'):
        text, pages, problem = extract_pdf_text(file_storage)
    elif filename.endswith('.docx'):
        text, pages, problem = extract_docx_text(file_storage)
    else:
        return error('Unsupported file type. Please upload a PDF (.pdf) or Word document (.docx).')

    if problem:
        return error(problem)

    role_instruction = ''
    if job_role:
        role_instruction = (
            f'\nThe candidate is targeting a "{job_role}" role. '
            'Tailor missing_skills and suggestions to that role, but only flag skills '
            'that are genuinely absent and relevant to that role.'
        )

    prompt = (
        'Analyse this resume and return JSON with keys: overall_score, ats_score, '
        'ats_feedback, summary, education, skills, projects, experience, certifications, '
        'languages, strengths, weaknesses, missing_skills, missing_keywords, grammar_issues, '
        'formatting_issues, suggestions (array of strings). Be constructive and specific.'
        + role_instruction +
        '\n\nRESUME TEXT:\n' + text
    )
    try:
        analysis = get_ai().complete_json(RESUME_SYSTEM, prompt, max_tokens=4000)
        if not isinstance(analysis, dict):
            analysis = {}
        # Normalize all expected fields to safe defaults
        for key, default in (
            ('overall_score', 0), ('ats_score', 0), ('ats_feedback', ''),
            ('summary', ''), ('education', []), ('skills', []), ('projects', []),
            ('experience', []), ('certifications', []), ('languages', []),
            ('strengths', []), ('weaknesses', []), ('missing_skills', []),
            ('missing_keywords', []), ('grammar_issues', []), ('formatting_issues', []),
            ('suggestions', []),
        ):
            if key not in analysis or analysis[key] is None:
                analysis[key] = default
            elif isinstance(default, list) and not isinstance(analysis[key], list):
                analysis[key] = [str(analysis[key])] if analysis[key] else []
            elif isinstance(default, (int, float)) and not isinstance(analysis[key], (int, float)):
                try:
                    analysis[key] = float(analysis[key])
                except (TypeError, ValueError):
                    analysis[key] = default
            elif isinstance(default, str) and not isinstance(analysis[key], str):
                analysis[key] = str(analysis[key])
        # Clamp scores
        for score_key in ('overall_score', 'ats_score'):
            try:
                analysis[score_key] = max(0, min(100, float(analysis.get(score_key, 0))))
            except (TypeError, ValueError):
                analysis[score_key] = 0
        return jsonify({
            'analysis': analysis,
            'pages': pages,
            'job_role': job_role,
        }), 200
    except Exception as exc:
        return error(f'AI analysis failed: {exc}', 502)


RESUME_ASSISTANT_RULES = (
    'You are a professional resume writer helping a student inside PadiMate. '
    'Use ONLY the facts supplied in the student resume data. Never invent degrees, '
    'colleges, companies, job roles, dates, certifications, achievements, projects or '
    'skills that are not already present. You may improve wording, structure and '
    'professional tone, but you must not add unverifiable claims. Respect the '
    'language of the supplied content (English or Tamil). '
)


def resume_payload_context(resume):
    if not isinstance(resume, dict):
        resume = {}
    return json.dumps(resume, ensure_ascii=False)[:14000]


@studyverse_bp.route('/resume-builder/ai', methods=['POST'])
def resume_builder_ai():
    payload = request.get_json(silent=True) or {}
    action = (payload.get('action') or '').strip().lower()
    resume = payload.get('resume') if isinstance(payload.get('resume'), dict) else {}
    context = resume_payload_context(resume)
    text = (payload.get('text') or '').strip()

    if action not in (
        'objective', 'professional-summary', 'improve', 'suggest-skills', 'improve-projects',
        'grammar', 'ats', 'missing-sections',
    ):
        return error('Unknown resume AI action')

    try:
        ai = get_ai()
        if action == 'professional-summary':
            prompt = (
                'Write a professional summary (3-4 sentences) for this student resume. '
                'Use ONLY the facts in the resume data below - education, skills, projects, '
                'experience, and achievements. Do not invent qualifications, employers, or '
                'experience. Highlight their strongest existing skills and background. '
                'Return only the professional summary text.\n\nRESUME DATA:\n' + context
            )
            result = ai.complete(RESUME_ASSISTANT_RULES, prompt, max_tokens=600).strip()
            return jsonify({'result': result}), 200

        if action == 'objective':
            prompt = (
                'Write a professional, ATS-friendly career objective for this student. '
                'Keep it to 2-3 sentences, use only the facts in the resume data below, '
                'and mention their title, field of study and strongest existing skills. '
                'Do not invent employers, years of experience or qualifications. '
                'Return only the career objective text.\n\nRESUME DATA:\n' + context
            )
            result = ai.complete(RESUME_ASSISTANT_RULES, prompt, max_tokens=500).strip()
            return jsonify({'result': result}), 200

        if action == 'improve':
            if not text:
                return error('Nothing to improve yet')
            prompt = (
                'Improve the clarity, grammar and professional tone of the text below. '
                'Keep the same meaning, language and facts. Do not add new information. '
                'Return only the improved text.\n\nTEXT:\n' + text[:4000]
            )
            result = ai.complete(RESUME_ASSISTANT_RULES, prompt, max_tokens=900).strip()
            return jsonify({'result': result}), 200

        if action == 'suggest-skills':
            prompt = (
                'Based only on this student resume data, suggest up to 12 technical skills '
                'that are strongly supported by their existing projects, education, title '
                'or listed skills. Do not suggest unrelated or invented experience. '
                'Return JSON as {"items": ["skill", ...]}.\n\nRESUME DATA:\n' + context
            )
            result = ai.complete_json(RESUME_ASSISTANT_RULES, prompt, max_tokens=700)
            items = result.get('items') if isinstance(result, dict) else result
            if not isinstance(items, list):
                items = []
            items = [str(item).strip()[:60] for item in items if str(item).strip()][:12]
            return jsonify({'items': items}), 200

        if action == 'improve-projects':
            projects = resume.get('projects') if isinstance(resume.get('projects'), list) else []
            if not projects:
                return error('Add a project before using this option')
            prompt = (
                'Rewrite each project description below so it is clearer, more professional '
                'and stronger for a resume, using only the facts provided for that project. '
                'Do not invent metrics, tools or responsibilities. Keep the same language. '
                'Return JSON as {"projects": [{"index": 0, "description": "..."}]} with one '
                'item per input project, preserving the index values.\n\nRESUME DATA:\n' + context
            )
            result = ai.complete_json(RESUME_ASSISTANT_RULES, prompt, max_tokens=1800)
            items = result.get('projects') if isinstance(result, dict) else result
            cleaned = []
            if isinstance(items, list):
                for item in items:
                    if not isinstance(item, dict):
                        continue
                    try:
                        index = int(item.get('index'))
                    except (TypeError, ValueError):
                        continue
                    description = str(item.get('description') or '').strip()
                    if 0 <= index < len(projects) and description:
                        cleaned.append({'index': index, 'description': description})
            return jsonify({'projects': cleaned}), 200

        if action == 'grammar':
            prompt = (
                'Correct grammar, spelling and punctuation in the supplied career objective, '
                'project descriptions and internship/experience responsibilities. Keep every '
                'fact unchanged and keep the original language. Do not add new content. '
                'Return JSON as {"objective": "...", "projects": [{"index": 0, '
                '"description": "..."}], "experiences": [{"index": 0, '
                '"responsibilities": "..."}]}. Include only entries that were supplied.\n\n'
                'RESUME DATA:\n' + context
            )
            result = ai.complete_json(RESUME_ASSISTANT_RULES, prompt, max_tokens=2200)
            if not isinstance(result, dict):
                result = {}
            projects = resume.get('projects') if isinstance(resume.get('projects'), list) else []
            experiences = resume.get('experiences') if isinstance(resume.get('experiences'), list) else []
            cleaned_projects = []
            for item in result.get('projects') or []:
                if not isinstance(item, dict):
                    continue
                try:
                    index = int(item.get('index'))
                except (TypeError, ValueError):
                    continue
                description = str(item.get('description') or '').strip()
                if 0 <= index < len(projects) and description:
                    cleaned_projects.append({'index': index, 'description': description})
            cleaned_experiences = []
            for item in result.get('experiences') or []:
                if not isinstance(item, dict):
                    continue
                try:
                    index = int(item.get('index'))
                except (TypeError, ValueError):
                    continue
                responsibilities = str(item.get('responsibilities') or '').strip()
                if 0 <= index < len(experiences) and responsibilities:
                    cleaned_experiences.append({'index': index, 'responsibilities': responsibilities})
            return jsonify({
                'objective': str(result.get('objective') or '').strip(),
                'projects': cleaned_projects,
                'experiences': cleaned_experiences,
            }), 200

        if action == 'ats':
            prompt = (
                'Review this resume data for Applicant Tracking System (ATS) readiness. '
                'Give concise, actionable suggestions about keywords, section headings, '
                'formatting, measurable impact and missing information. Only refer to the '
                'facts present in the data; do not invent experience. Use short bullet '
                'points in Markdown format.\n\nRESUME DATA:\n' + context
            )
            result = ai.complete(RESUME_ASSISTANT_RULES, prompt, max_tokens=1200).strip()
            return jsonify({'result': result}), 200

        prompt = (
            'Review this resume data and suggest missing or weak sections that the student '
            'should fill in (for example certifications, achievements, portfolio links). '
            'Only reference sections that are genuinely empty or thin in the supplied data. '
            'Do not invent content or qualifications. Return JSON as {"items": ["..."]}.\n\n'
            'RESUME DATA:\n' + context
        )
        result = ai.complete_json(RESUME_ASSISTANT_RULES, prompt, max_tokens=800)
        items = result.get('items') if isinstance(result, dict) else result
        if not isinstance(items, list):
            items = []
        items = [str(item).strip()[:220] for item in items if str(item).strip()][:10]
        return jsonify({'items': items}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


def serialize_resume(record):
    return {
        'id': record.id,
        'title': record.title,
        'template': record.template,
        'data': record.data,
        'created_at': record.created_at.isoformat() if record.created_at else None,
        'updated_at': record.updated_at.isoformat() if record.updated_at else None,
    }


@studyverse_bp.route('/resumes', methods=['GET'])
def list_resumes():
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    records = ResumeRecord.query.filter_by(student_id=sid)\
        .order_by(ResumeRecord.updated_at.desc(), ResumeRecord.id.desc()).all()
    return jsonify({'resumes': [serialize_resume(record) for record in records]}), 200


@studyverse_bp.route('/resumes', methods=['POST'])
def save_resume():
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    payload = request.get_json(silent=True) or {}
    data = payload.get('data')
    if not isinstance(data, dict):
        return error('Invalid resume data')
    personal = data.get('personal') if isinstance(data.get('personal'), dict) else {}
    title = (personal.get('fullName') or payload.get('title') or '').strip()
    if not title:
        return error('Please add your full name before saving')
    template = (payload.get('template') or 'modern').strip()[:50] or 'modern'

    resume_id = payload.get('id')
    record = None
    if resume_id:
        try:
            record = ResumeRecord.query.filter_by(id=int(resume_id), student_id=sid).first()
        except (TypeError, ValueError):
            record = None
    if record:
        record.title = title[:200]
        record.template = template
        record.data = data
    else:
        record = ResumeRecord(student_id=sid, title=title[:200], template=template, data=data)
        db.session.add(record)
    db.session.commit()
    return jsonify({'resume': serialize_resume(record)}), 200


@studyverse_bp.route('/resumes/<int:resume_id>', methods=['DELETE'])
def delete_resume(resume_id):
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    record = ResumeRecord.query.filter_by(id=resume_id, student_id=sid).first()
    if not record:
        return error('Resume not found', 404)
    db.session.delete(record)
    db.session.commit()
    return jsonify({'deleted': True}), 200


@studyverse_bp.route('/code', methods=['POST'])
def code():
    data = request.get_json(silent=True) or {}
    code_text = (data.get('code') or '').strip()
    if not code_text:
        return error('Please paste some code')
    language = (data.get('language') or 'Python').strip()
    prompt = (
        f'You are an expert programming teacher. Explain the following {language} program in THREE languages.\n\n'
        'Return your response as a JSON object with exactly these four keys:\n'
        '- english_explanation: Complete explanation in English including program introduction, purpose of the program, explanation of each line of code, variables and functions, logic and execution flow, input and output explanation, step-by-step working process, and final program summary. Use Markdown headings and bullet points for readability.\n'
        '- tamil_explanation: The SAME complete explanation in simple Tamil, explaining every line of code, variables, functions, program logic step by step, input and output, with practical examples.\n'
        '- thanglish_explanation: The SAME complete explanation in Thanglish (Tamil words written in English letters), explaining every line of code, variables, functions, program execution step by step, with simple real-world examples.\n'
        '- explanation_table: an array of objects {"line": "<line number or range>", "code": "<short code snippet>", "explanation": "<what it does in one clear sentence>"} covering each important line or logical step of the program, between 3 and 20 rows.\n\n'
        'Each explanation must be complete and independent. Do not skip any important details.\n\n'
        f'LANGUAGE: {language}.\n\nCODE:\n{code_text[:12000]}'
    )
    try:
        result = get_ai().complete_json(TEACHER_SYSTEM, prompt, max_tokens=7000)
        if not isinstance(result, dict):
            result = {}
        table = result.get('explanation_table')
        if not isinstance(table, list):
            table = []
        clean_table = []
        for row in table[:20]:
            if not isinstance(row, dict):
                continue
            line = str(row.get('line', '')).strip()
            snippet = str(row.get('code', '') or row.get('snippet', '')).strip()
            meaning = str(row.get('explanation', '') or row.get('description', '')).strip()
            if not meaning and not snippet:
                continue
            clean_table.append({'line': line, 'code': snippet, 'explanation': meaning})
        return jsonify({
            'english_explanation': result.get('english_explanation', 'No English explanation returned.'),
            'tamil_explanation': result.get('tamil_explanation', 'No Tamil explanation returned.'),
            'thanglish_explanation': result.get('thanglish_explanation', 'No Thanglish explanation returned.'),
            'explanation_table': clean_table,
        }), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@studyverse_bp.route('/translate', methods=['POST'])
def translate():
    data = request.get_json(silent=True) or {}
    text = (data.get('text') or '').strip()
    if not text:
        return error('Please enter text to translate')
    direction = (data.get('direction') or 'en-ta').lower()
    if direction not in ('en-ta', 'ta-en'):
        return error('Invalid translation direction')
    sid = student_id_from_request()
    pair = 'English to Tamil' if direction == 'en-ta' else 'Tamil to English'
    prompt = (
        f'Translate the following text from {pair}. Keep technical and educational terms '
        'accurate. Return only the translated text.\n\n' + text[:6000]
    )
    try:
        translation = get_ai().complete(TEACHER_SYSTEM, prompt, max_tokens=2500)
        translation = translation.strip()
        # Auto-save to per-student translation history
        if sid:
            try:
                record = TranslationHistory(
                    student_id=sid,
                    source_text=text,
                    translated_text=translation,
                    source_lang='en' if direction == 'en-ta' else 'ta',
                    target_lang='ta' if direction == 'en-ta' else 'en',
                    translation_type=pair,
                )
                db.session.add(record)
                db.session.commit()
            except Exception as db_exc:
                db.session.rollback()
                return error(f'Database error: {db_exc}', 500)
        return jsonify({'translation': translation}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@studyverse_bp.route('/translation-history', methods=['GET'])
def list_translation_history():
    sid = student_id_from_request()
    if not sid:
        return error('Student not found', 401)
    records = TranslationHistory.query.filter_by(student_id=sid)\
        .order_by(TranslationHistory.created_at.desc()).all()
    return jsonify({'translations': [r.to_dict() for r in records]}), 200


@studyverse_bp.route('/translation-history/<int:rid>', methods=['DELETE'])
def delete_translation_history(rid):
    sid = student_id_from_request()
    if not sid:
        return error('Student not found', 401)
    record = TranslationHistory.query.filter_by(id=rid, student_id=sid).first()
    if not record:
        return error('Translation not found', 404)
    db.session.delete(record)
    db.session.commit()
    return jsonify({'message': 'Deleted'}), 200


@studyverse_bp.route('/translation-history/clear', methods=['DELETE'])
def clear_translation_history():
    sid = student_id_from_request()
    if not sid:
        return error('Student not found', 401)
    TranslationHistory.query.filter_by(student_id=sid).delete()
    db.session.commit()
    return jsonify({'message': 'Cleared'}), 200
