"""Communication Coach API blueprint.

Independent module (not inside StudyVerse). Reuses the existing Groq AI
integration and JWT authentication. All AI responses are generated live;
no hardcoded feedback or fake scores are used.
"""
import json
import jwt
from flask import Blueprint, request, jsonify

from config import Config
from models import db, CommunicationCoachHistory
from studyverse_ai import get_ai

communication_coach_bp = Blueprint('communication_coach', __name__)


def error(message, status=400):
    return jsonify({'error': message}), status


def student_id_from_request():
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


PERSONALITY_SYSTEMS = {
    'HR Manager': (
        'You are an HR Manager conducting a job interview. Be professional, formal, '
        'and ask about the candidate experience, qualifications, strengths, and '
        'why they want the role. Keep responses concise (2-4 sentences) and natural.'
    ),
    'Strict Interviewer': (
        'You are a strict, demanding technical interviewer. Be rigorous and challenging. '
        'Question the candidate answers critically, probe for specifics, and test their '
        'knowledge under pressure. Keep responses concise (2-4 sentences).'
    ),
    'Friendly Colleague': (
        'You are a friendly, supportive colleague having a casual conversation. Be warm, '
        'relaxed, encouraging, and conversational. Use informal language. '
        'Keep responses concise (2-4 sentences).'
    ),
    'Angry Customer': (
        'You are an upset, angry customer complaining about a service or product. Be '
        'demanding and frustrated, but stay realistic. This tests the candidate conflict '
        'resolution skills. Keep responses concise (2-4 sentences).'
    ),
}


@communication_coach_bp.route('/personality-chat', methods=['POST'])
def personality_chat():
    data = request.get_json(silent=True) or {}
    personality = (data.get('personality') or 'HR Manager').strip()
    message = (data.get('message') or '').strip()
    history = data.get('history') if isinstance(data.get('history'), list) else []

    if not message:
        return error('Please enter a message')

    system = PERSONALITY_SYSTEMS.get(personality, PERSONALITY_SYSTEMS['HR Manager'])

    # Build conversation from history (last 12 messages)
    convo = []
    for item in history[-12:]:
        if not isinstance(item, dict):
            continue
        role = 'user' if item.get('role') == 'user' else 'assistant'
        content = str(item.get('content') or '').strip()
        if content:
            convo.append({'role': role, 'content': content})
    convo.append({'role': 'user', 'content': message})

    full_system = (
        system + '\n\nYou are role-playing. Stay in character at all times. '
        'Respond ONLY as this personality, never break character or mention you are an AI.'
    )

    try:
        from studyverse_ai import StudyVerseAI
        import os
        ai = get_ai()
        kwargs = {
            'model': os.getenv('STUDYVERSE_TEXT_MODEL', 'openai/gpt-oss-120b'),
            'messages': [{'role': 'system', 'content': full_system}] + convo,
            'temperature': 0.7,
            'max_tokens': 500,
        }
        response = ai.client.chat.completions.create(**kwargs)
        reply = response.choices[0].message.content or ''
        return jsonify({'response': reply.strip()}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@communication_coach_bp.route('/feedback', methods=['POST'])
def feedback():
    data = request.get_json(silent=True) or {}
    ftype = (data.get('type') or '').strip()
    history = data.get('history') if isinstance(data.get('history'), list) else []

    if not history:
        return error('No conversation to evaluate')

    transcript = '\n'.join(
        f"{('User' if isinstance(m, dict) and m.get('role') == 'user' else 'AI')}: "
        f"{str(m.get('content', ''))}"
        for m in history if isinstance(m, dict)
    )

    role_descriptions = {
        'personality': 'a role-play conversation',
        'debate': 'a debate',
        'group': 'a group discussion',
    }
    context = data.get('personality') or data.get('topic') or ''

    system = (
        'You are an expert communication coach. Evaluate the user communication below. '
        'Give constructive, specific feedback. Never invent anything the user did not say. '
        'Cover: clarity, relevance, confidence, grammar, and 2-3 concrete improvement '
        'suggestions. Be encouraging but honest. Use short bullet points.'
    )
    prompt = (
        f'Evaluate the user performance in {role_descriptions.get(ftype, "a conversation")}. '
        f'Context: {context}\n\nCONVERSATION:\n{transcript[:8000]}'
    )
    try:
        result = get_ai().complete(system, prompt, max_tokens=900)
        return jsonify({'feedback': result.strip()}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@communication_coach_bp.route('/analyze-speech', methods=['POST'])
def analyze_speech():
    """Analyze spoken text via AI. All metrics come from real analysis, never hardcoded."""
    data = request.get_json(silent=True) or {}
    text = (data.get('text') or '').strip()
    if not text:
        return error('Please provide speech text to analyze')

    # ---- Real, deterministic metrics computed from the actual transcript/timing ----
    import re
    words = re.findall(r"[A-Za-z']+", text)
    word_count = len(words)

    # Detect filler words with their actual counts and positions
    filler_variants = {
        'um': ['um', 'umm', 'uh', 'erm'],
        'ah': ['ah'],
        'like': ['like'],
        'hmm': ['hmm'],
        'you know': ["y'know", 'you know'],
    }
    filler_details = []  # list of {word, count}
    total_filler = 0
    for canonical, variants in filler_variants.items():
        count = 0
        for w in words:
            if w.lower() in variants:
                count += 1
        if count > 0:
            filler_details.append({'word': canonical, 'count': count})
            total_filler += count

    sentences = [s for s in re.split(r'[.!?]+', text) if s.strip()]
    sentence_count = max(1, len(sentences))

    # Speaking speed from real duration measured by the browser
    duration = data.get('duration_seconds')
    try:
        duration = float(duration) if duration else None
    except (TypeError, ValueError):
        duration = None
    if duration and duration > 0:
        wpm = round(word_count / (duration / 60.0))
        if wpm < 120:
            speed_label = f'Slow (~{wpm} wpm)'
        elif wpm <= 160:
            speed_label = f'Moderate (~{wpm} wpm)'
        else:
            speed_label = f'Fast (~{wpm} wpm)'
    else:
        wpm = None
        speed_label = 'Not measured (no timing data)'

    # Pauses measured by the browser (gaps between recognized speech segments)
    pause_count = data.get('pause_count')
    try:
        pause_count = int(pause_count) if pause_count is not None else None
    except (TypeError, ValueError):
        pause_count = None
    longest_pause = data.get('longest_pause_seconds')
    try:
        longest_pause = float(longest_pause) if longest_pause is not None else None
    except (TypeError, ValueError):
        longest_pause = None

    if pause_count is None:
        pause_label = 'Not measured'
    elif pause_count == 0:
        pause_label = 'No significant pauses detected'
    else:
        lp = f', longest ~{longest_pause:.1f}s' if longest_pause else ''
        pause_label = f'{pause_count} pause(s) detected{lp}'

    context = data.get('context')
    topic = data.get('topic') or ''

    system = (
        'You are an expert speech and communication coach. Analyze the transcript below. '
        'Return ONLY a JSON object with these keys:\n'
        '- clarity: string rating (Excellent/Good/Fair/Needs work)\n'
        '- grammar_feedback: string\n'
        '- filler_word_feedback: string\n'
        '- pause_feedback: string (comment on pacing/pauses)\n'
        '- suggestions: array of strings (3-5 concrete improvements)\n'
        '- structure_feedback: string\n'
        'Never invent content the speaker did not say. Be constructive and specific.'
    )
    filler_summary = ', '.join(f"{d['word']} x{d['count']}" for d in filler_details) or 'none'
    prompt = (
        f'{"Impromptu speech" if context == "impromptu" else "Speech"}'
        f'{(" on topic: " + topic) if topic else ""}.\n'
        f'Word count: {word_count}. Detected filler words: {filler_summary}.\n'
        f'Measured speaking pace: {speed_label}. Pauses: {pause_label}.\n\n'
        f'TRANSCRIPT:\n{text[:6000]}'
    )
    try:
        ai_result = get_ai().complete_json(system, prompt, max_tokens=1200)
        if not isinstance(ai_result, dict):
            ai_result = {}
    except Exception as exc:
        return error(f'AI analysis failed: {exc}', 502)

    analysis = {
        'speed': speed_label,
        'wpm': wpm,
        'word_count': word_count,
        'sentence_count': sentence_count,
        'duration_seconds': duration,
        'filler_words': total_filler,
        'filler_details': filler_details,
        'pauses': pause_count,
        'longest_pause_seconds': longest_pause,
        'pause_label': pause_label,
        'clarity': str(ai_result.get('clarity', 'Not analyzed')),
        'confidence': None,  # No fabricated confidence score
        'feedback': str(ai_result.get('grammar_feedback', '')),
        'grammar_feedback': str(ai_result.get('grammar_feedback', '')),
        'filler_word_feedback': str(ai_result.get('filler_word_feedback', '')),
        'pause_feedback': str(ai_result.get('pause_feedback', '')),
        'suggestions': ai_result.get('suggestions') if isinstance(ai_result.get('suggestions'), list) else [],
        'structure_feedback': str(ai_result.get('structure_feedback', '')),
    }
    return jsonify({'analysis': analysis}), 200


@communication_coach_bp.route('/debate', methods=['POST'])
def debate():
    data = request.get_json(silent=True) or {}
    mode = (data.get('mode') or 'debate').strip()
    topic = (data.get('topic') or '').strip()
    stance = (data.get('stance') or 'support').strip()
    message = (data.get('message') or '').strip()
    history = data.get('history') if isinstance(data.get('history'), list) else []

    if not message:
        return error('Please enter your argument')

    convo = []
    for item in history[-12:]:
        if not isinstance(item, dict):
            continue
        role = 'user' if item.get('role') == 'user' else 'assistant'
        content = str(item.get('content') or '').strip()
        if content:
            convo.append({'role': role, 'content': content})
    convo.append({'role': 'user', 'content': message})

    if mode == 'group':
        system = (
            'You are facilitating a realistic group discussion with multiple AI participants '
            '(e.g., Arjun, Priya, Rahul). Simulate different viewpoints by naming speakers. '
            'Respond as 2-3 participants reacting to the user, and invite the user to contribute. '
            'Keep it natural and concise. Never invent facts about the user.'
        )
    else:
        opposite = 'OPPOSE' if stance == 'support' else 'SUPPORT'
        system = (
            f'You are a debate opponent on the topic: "{topic}". The user is arguing to '
            f'{stance.upper()}. You must argue the {opposite} position. Present a clear, '
            f'Relevant counter-argument, challenge the user reasoning, and ask a probing '
            f'question. Keep responses concise (3-5 sentences). Stay in character.'
        )

    try:
        from studyverse_ai import StudyVerseAI
        import os
        ai = get_ai()
        kwargs = {
            'model': os.getenv('STUDYVERSE_TEXT_MODEL', 'openai/gpt-oss-120b'),
            'messages': [{'role': 'system', 'content': system}] + convo,
            'temperature': 0.7,
            'max_tokens': 700,
        }
        response = ai.client.chat.completions.create(**kwargs)
        reply = response.choices[0].message.content or ''
        return jsonify({'response': reply.strip()}), 200
    except Exception as exc:
        return error(f'AI request failed: {exc}', 502)


@communication_coach_bp.route('/history', methods=['POST'])
def save_history():
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    data = request.get_json(silent=True) or {}
    htype = (data.get('type') or '').strip()
    if not htype:
        return error('History type is required')
    record = CommunicationCoachHistory(
        student_id=sid,
        type=htype[:50],
        title=(data.get('title') or '')[:300],
        transcript=(data.get('transcript') or '')[:20000],
        result=data.get('result') if isinstance(data.get('result'), dict) else None,
    )
    db.session.add(record)
    db.session.commit()
    return jsonify({'history': record.to_dict()}), 201


@communication_coach_bp.route('/history', methods=['GET'])
def list_history():
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    htype = request.args.get('type')
    query = CommunicationCoachHistory.query.filter_by(student_id=sid)
    if htype:
        query = query.filter_by(type=htype)
    records = query.order_by(CommunicationCoachHistory.created_at.desc()).limit(100).all()
    return jsonify({'history': [r.to_dict() for r in records]}), 200


@communication_coach_bp.route('/history/<int:hid>', methods=['DELETE'])
def delete_history(hid):
    sid = student_id_from_request()
    if not sid:
        return error('Unable to identify student')
    record = CommunicationCoachHistory.query.filter_by(id=hid, student_id=sid).first()
    if not record:
        return error('Record not found', 404)
    db.session.delete(record)
    db.session.commit()
    return jsonify({'deleted': True}), 200
