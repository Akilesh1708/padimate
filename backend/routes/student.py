import ast
import os
import requests
from flask import Blueprint, request, jsonify, send_file, current_app
from models import db, Student, Result, Recommendation, LearningPath, ChatSession, ChatMessage, VideoHistory, WatchLater, FavoriteVideo, SearchHistory, QuizAttempt, MalpracticeEvent, TutorProject, GeneratedImage, TutorSavedItem
from ml_model import cognitive_analyzer
from ai_engine import CognitiveProfile
from performance_predictor import performance_predictor
from explainable_ai import explainable_ai
from learning_path import learning_path_generator
from recommendation_engine import recommendation_engine
from gamification import gamification_engine
from notification_service import notification_service
from chat_tutor import chat_tutor
from adaptive_quiz import adaptive_quiz_engine
from datetime import datetime

student_bp = Blueprint('student', __name__)

@student_bp.route('/dashboard/<int:student_id>', methods=['GET'])
def get_dashboard(student_id):
    student = Student.query.get_or_404(student_id)
    results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at.desc()).all()
    recommendations = Recommendation.query.filter_by(student_id=student_id).order_by(Recommendation.created_at.desc()).first()

    total_quizzes = len(results)
    if total_quizzes > 0:
        avg_score = sum(r.score for r in results) / total_quizzes
        avg_response_time = sum(r.response_time for r in results) / total_quizzes
        total_correct = sum(r.correct_answers for r in results)
        total_questions = sum(r.total_questions for r in results)
        overall_accuracy = (total_correct / total_questions * 100) if total_questions > 0 else 0
    else:
        avg_score = 0
        avg_response_time = 0
        overall_accuracy = 0

    recent_results = [{
        'quiz_title': r.quiz.title,
        'score': r.score,
        'accuracy': (r.correct_answers / r.total_questions * 100) if r.total_questions > 0 else 0,
        'response_time': r.response_time,
        'attempted_at': r.attempted_at.isoformat()
    } for r in results[:10]]

    cognitive = CognitiveProfile(student_id)
    profile = cognitive.analyze()

    return jsonify({
        'student': {
            'id': student.id,
            'name': student.name,
            'email': student.email,
            'college_id': student.college_id,
            'college_name': student.college_name,
            'department': student.department,
            'department_name': student.department_name,
            'department_id': student.department_id,
            'register_number': student.register_number,
            'xp': student.xp_points or 0,
            'coins': student.coins or 0,
            'level': student.level or 1,
            'streak_days': student.streak_days or 0
        },
        'stats': {
            'total_quizzes': total_quizzes,
            'average_score': round(avg_score, 2),
            'average_response_time': round(avg_response_time, 2),
            'overall_accuracy': round(overall_accuracy, 2),
            'learning_speed': round(profile.get('learning_speed', 0), 2) if profile else 0,
            'consistency': round(profile.get('quiz_consistency', 0), 2) if profile else 0,
            'improvement_rate': round(profile.get('improvement_rate', 0), 2) if profile else 0
        },
        'recent_results': recent_results,
        'current_level': recommendations.learning_level if recommendations else 'Not Assessed'
    }), 200

@student_bp.route('/progress/<int:student_id>', methods=['GET'])
def get_progress(student_id):
    results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).order_by(Result.attempted_at).all()
    cognitive = CognitiveProfile(student_id)
    profile = cognitive.analyze()

    progress_data = [{
        'quiz_title': r.quiz.title,
        'date': r.attempted_at.strftime('%Y-%m-%d'),
        'score': r.score,
        'accuracy': (r.correct_answers / r.total_questions * 100) if r.total_questions > 0 else 0,
        'response_time': r.response_time,
        'mistake_frequency': r.mistake_frequency,
        'correct_answers': r.correct_answers,
        'incorrect_answers': r.incorrect_answers,
        'total_questions': r.total_questions
    } for r in results]

    # Full assessment history (including disqualified attempts) for reports.
    # `progress` above stays valid-only so charts/calculations are unchanged;
    # malpractice rows carry status/violation details and no score.
    all_results = Result.query.filter_by(student_id=student_id).order_by(Result.attempted_at).all()
    attempts_by_result = {a.result_id: a for a in QuizAttempt.query.filter_by(student_id=student_id).all() if a.result_id}
    assessment_history = []
    for r in all_results:
        is_mp = bool(r.is_malpractice)
        attempt = attempts_by_result.get(r.id)
        events = []
        if attempt:
            events = [{'event_type': e.event_type,
                       'created_at': e.created_at.isoformat() if e.created_at else None}
                      for e in (MalpracticeEvent.query.filter_by(attempt_id=attempt.id)
                                .order_by(MalpracticeEvent.created_at.asc(), MalpracticeEvent.id.asc()).all())]
        assessment_history.append({
            'result_id': r.id,
            'quiz_title': r.quiz.title if r.quiz else 'Quiz',
            'date': r.attempted_at.strftime('%Y-%m-%d') if r.attempted_at else None,
            'attempted_at': r.attempted_at.isoformat() if r.attempted_at else None,
            'status': 'MALPRACTICE' if is_mp else 'COMPLETED',
            'assessment_status': 'DISQUALIFIED' if is_mp else 'COMPLETED',
            'is_malpractice': is_mp,
            'score': None if is_mp else r.score,
            'correct_answers': None if is_mp else r.correct_answers,
            'incorrect_answers': None if is_mp else r.incorrect_answers,
            'response_time': r.response_time,
            'violation_count': r.violation_count or 0,
            'malpractice_reason': r.malpractice_reason,
            'violation_details': events,
        })

    weekly = cognitive.get_weekly_progress() if profile else []
    monthly = cognitive.get_monthly_progress() if profile else []

    return jsonify({
        'progress': progress_data,
        'assessment_history': assessment_history,
        'total_quizzes': len(results),
        'weekly_progress': weekly,
        'monthly_progress': monthly,
        'topic_mastery': profile.get('topic_mastery', {}) if profile else {},
        'weak_topics': profile.get('weak_topics', []) if profile else [],
        'strong_topics': profile.get('strong_topics', []) if profile else []
    }), 200

@student_bp.route('/analyze/<int:student_id>', methods=['POST'])
def analyze_student(student_id):
    student = Student.query.get_or_404(student_id)
    results = Result.query.filter_by(student_id=student_id).filter(Result.is_malpractice.is_not(True)).all()
    if not results:
        return jsonify({'error': 'No quiz results found for analysis'}), 400

    latest_result = results[-1]
    score = latest_result.score
    response_time = latest_result.response_time
    retry_count = latest_result.retry_count
    mistake_frequency = latest_result.mistake_frequency

    prediction = cognitive_analyzer.predict_level(score, response_time, retry_count, mistake_frequency)
    cognitive = CognitiveProfile(student_id)
    profile = cognitive.analyze()

    weak_topics = profile.get('weak_topics', []) if profile else []
    strong_topics = profile.get('strong_topics', []) if profile else []
    weak_topics_str = ','.join(weak_topics) if weak_topics else 'General improvement needed'

    recs = cognitive_analyzer.get_recommendations(prediction['learning_level'], weak_topics_str)
    smart_recs = recommendation_engine.generate(student_id)

    recommendation = Recommendation(
        student_id=student_id,
        quiz_id=latest_result.quiz_id,
        learning_level=prediction['learning_level'],
        weak_topics=weak_topics_str,
        strong_topics=','.join(strong_topics) if strong_topics else '',
        recommended_resources=str(recs['resources'])
    )
    db.session.add(recommendation)
    db.session.commit()

    xai = explainable_ai.explain_level(student_id)
    pred = performance_predictor.predict(student_id)

    return jsonify({
        'learning_level': prediction['learning_level'],
        'confidence': prediction['confidence'],
        'probabilities': prediction['probabilities'],
        'weak_topics': weak_topics,
        'strong_topics': strong_topics,
        'recommendations': recs,
        'smart_recommendations': smart_recs.get('recommendations', []) if smart_recs else [],
        'explanation': xai,
        'prediction': pred,
        'cognitive_profile': profile
    }), 200

@student_bp.route('/level/<int:student_id>', methods=['GET'])
def get_level(student_id):
    recommendation = Recommendation.query.filter_by(student_id=student_id).order_by(Recommendation.created_at.desc()).first()
    if not recommendation:
        return jsonify({'level': 'Not Assessed', 'message': 'Take a quiz to get assessed'}), 200
    return jsonify({
        'level': recommendation.learning_level,
        'weak_topics': recommendation.weak_topics.split(',') if recommendation.weak_topics else [],
        'strong_topics': recommendation.strong_topics.split(',') if recommendation.strong_topics else [],
        'resources': ast.literal_eval(recommendation.recommended_resources) if recommendation.recommended_resources else [],
        'assessed_at': recommendation.created_at.isoformat()
    }), 200

@student_bp.route('/cognitive-profile/<int:student_id>', methods=['GET'])
def get_cognitive_profile(student_id):
    cognitive = CognitiveProfile(student_id)
    profile = cognitive.analyze()
    if not profile:
        # No quiz data yet — return an empty profile instead of an error so
        # the dashboard does not log failed requests for new students.
        return jsonify({'topic_mastery': {}, 'weak_topics': [], 'strong_topics': []}), 200
    return jsonify(profile), 200

@student_bp.route('/prediction/<int:student_id>', methods=['GET'])
def get_prediction(student_id):
    pred = performance_predictor.predict(student_id)
    return jsonify(pred), 200

@student_bp.route('/explain/<int:student_id>', methods=['GET'])
def get_explanation(student_id):
    xai = explainable_ai.explain_level(student_id)
    if not xai:
        # No quiz data yet — return an empty explanation instead of an error.
        return jsonify({'reasons': [], 'feature_importance': []}), 200
    return jsonify(xai), 200

@student_bp.route('/learning-path/<int:student_id>', methods=['GET'])
def get_learning_path(student_id):
    path = learning_path_generator.get_path(student_id)
    return jsonify({'learning_path': path}), 200

@student_bp.route('/learning-path/generate/<int:student_id>', methods=['POST'])
def generate_learning_path(student_id):
    path = learning_path_generator.generate(student_id)
    return jsonify({'learning_path': path}), 200

@student_bp.route('/gamification/<int:student_id>', methods=['GET'])
def get_gamification(student_id):
    stats = gamification_engine.get_student_stats(student_id)
    if not stats:
        return jsonify({'error': 'Student not found'}), 404
    return jsonify(stats), 200

@student_bp.route('/notifications/<int:student_id>', methods=['GET'])
def get_notifications(student_id):
    unread_only = request.args.get('unread_only', 'false').lower() == 'true'
    notifications = notification_service.get_notifications(student_id, unread_only)
    unread_count = notification_service.get_unread_count(student_id)
    return jsonify({'notifications': notifications, 'unread_count': unread_count}), 200

@student_bp.route('/notifications/mark-read/<int:notification_id>', methods=['PUT'])
def mark_notification_read(notification_id):
    success = notification_service.mark_as_read(notification_id)
    return jsonify({'success': success}), 200

@student_bp.route('/notifications/mark-all-read/<int:student_id>', methods=['PUT'])
def mark_all_notifications_read(student_id):
    notification_service.mark_all_read(student_id)
    return jsonify({'success': True}), 200

@student_bp.route('/chats', methods=['GET'])
def list_chats():
    student_id = request.args.get('student_id', type=int)
    if not student_id:
        return jsonify({'error': 'student_id required'}), 400
    sessions = ChatSession.query.filter_by(student_id=student_id).order_by(
        ChatSession.is_pinned.desc(), ChatSession.updated_at.desc()
    ).all()
    result = []
    for s in sessions:
        msg_count = ChatMessage.query.filter_by(session_id=s.id).count()
        result.append({
            'id': s.id, 'title': s.title, 'is_pinned': s.is_pinned, 'project_id': s.project_id,
            'created_at': s.created_at.isoformat() if s.created_at else None,
            'updated_at': s.updated_at.isoformat() if s.updated_at else None,
            'message_count': msg_count,
        })
    return jsonify({'chats': result}), 200

@student_bp.route('/chats', methods=['POST'])
def create_chat():
    data = request.get_json()
    student_id = data.get('student_id')
    if not student_id:
        return jsonify({'error': 'student_id required'}), 400
    title = data.get('title', 'New Chat')
    session = ChatSession(student_id=student_id, title=title, project_id=data.get('project_id'))
    db.session.add(session)
    db.session.commit()
    return jsonify({'id': session.id, 'title': session.title, 'created_at': session.created_at.isoformat()}), 201

@student_bp.route('/chats/<int:session_id>', methods=['GET'])
def get_chat(session_id):
    session = ChatSession.query.get_or_404(session_id)
    messages = ChatMessage.query.filter_by(session_id=session_id).order_by(ChatMessage.created_at).all()
    return jsonify({
        'id': session.id, 'title': session.title, 'is_pinned': session.is_pinned, 'project_id': session.project_id,
        'created_at': session.created_at.isoformat() if session.created_at else None,
        'updated_at': session.updated_at.isoformat() if session.updated_at else None,
        'messages': [{'id': m.id, 'role': m.role, 'content': m.content, 'created_at': m.created_at.isoformat() if m.created_at else None} for m in messages],
    }), 200

@student_bp.route('/chats/<int:session_id>', methods=['PUT'])
def update_chat(session_id):
    session = ChatSession.query.get_or_404(session_id)
    data = request.get_json()
    if 'title' in data:
        session.title = data['title']
    if 'is_pinned' in data:
        session.is_pinned = data['is_pinned']
    db.session.commit()
    return jsonify({'success': True}), 200

@student_bp.route('/chats/<int:session_id>', methods=['DELETE'])
def delete_chat(session_id):
    session = ChatSession.query.get_or_404(session_id)
    db.session.delete(session)
    db.session.commit()
    return jsonify({'success': True}), 200

@student_bp.route('/chats/all/<int:student_id>', methods=['DELETE'])
def delete_all_chats(student_id):
    ChatMessage.query.filter(ChatMessage.session_id.in_(
        db.session.query(ChatSession.id).filter(ChatSession.student_id == student_id)
    )).delete(synchronize_session=False)
    ChatSession.query.filter_by(student_id=student_id).delete()
    db.session.commit()
    return jsonify({'success': True}), 200

def _tutor_images_dir():
    d = os.path.join(current_app.instance_path, 'generated_images')
    os.makedirs(d, exist_ok=True)
    return d


def _image_url(filename):
    return f"/api/student/tutor-images/{filename}"


def _style_suffix(prompt):
    """Map style words in the student's prompt to generation style hints."""
    p = (prompt or '').lower()
    styles = []
    if '3d' in p or 'three-dimensional' in p:
        styles.append('3D render, cinematic lighting, octane render, ultra detailed')
    if 'anime' in p:
        styles.append('beautiful anime style, vibrant colors, detailed illustration')
    if 'cartoon' in p:
        styles.append('colorful cartoon style, clean outlines, cheerful illustration')
    if 'realistic' in p or 'photograph' in p or 'photo' in p or 'wallpaper' in p or 'landscape' in p:
        styles.append('photorealistic, ultra detailed, natural lighting, 8k photograph')
    if 'poster' in p or 'banner' in p:
        styles.append('professional poster design, bold composition, clean typography space')
    if 'logo' in p:
        styles.append('professional logo design, clean vector style, minimal, centered on plain background')
    if 'portrait' in p:
        styles.append('detailed portrait photograph, natural lighting, sharp focus')
    if 'infographic' in p:
        styles.append('clean educational infographic, labeled sections, flat vector style')
    if 'city' in p or 'skyline' in p:
        styles.append('detailed cityscape, cinematic lighting, wide angle view')
    if 'house' in p or 'building' in p or 'interior' in p or 'room' in p:
        styles.append('architectural visualization, detailed, realistic proportions')
    if 'app ui' in p or 'mobile app' in p or 'mockup' in p:
        styles.append('clean mobile app UI design mockup, modern interface, flat design')
    if 'diagram' in p or 'flowchart' in p or 'educational' in p or 'science' in p:
        styles.append('clear educational diagram, labeled parts, clean lines, textbook illustration')
    if not styles:
        styles.append('clear educational illustration, clean and simple, high detail')
    return ', '.join(styles)


def _generate_and_save_image(student_id, session_id, prompt):
    """Generate a real image via the configured image API and save it.

    Default provider is the keyless Pollinations Flux endpoint; set
    TUTOR_IMAGE_URL_TEMPLATE (with {prompt}) to use another provider.
    Raises RuntimeError with an honest message on any failure.
    """
    import urllib.parse
    import uuid as _uuid
    full_prompt = f"{prompt}, {_style_suffix(prompt)}"
    template = os.getenv('TUTOR_IMAGE_URL_TEMPLATE',
                         'https://image.pollinations.ai/prompt/{prompt}?width=1024&height=1024&model=flux&nologo=true')
    # The free endpoint can rate-limit/queue: retry a few times with pauses.
    import time as _time
    last_exc = None
    resp = None
    for attempt in range(5):
        url = template.replace('{prompt}', urllib.parse.quote(full_prompt))
        if '?' in url and 'seed=' not in url:
            url += f"&seed={_uuid.uuid4().int % 1000000}"
        try:
            resp = requests.get(url, timeout=150, headers={'User-Agent': 'Padimate-AI-Tutor/1.0'})
        except Exception as exc:
            last_exc = exc
            resp = None
        ctype = resp.headers.get('Content-Type', '') if resp is not None else ''
        if resp is not None and resp.status_code == 200 and 'image' in ctype and len(resp.content) >= 1000:
            break
        last_exc = RuntimeError(
            f'HTTP {resp.status_code} ({ctype or "no image"})' if resp is not None else str(last_exc))
        wait = 30
        if resp is not None:
            import re as _re2
            hint = _re2.search(r'Retry after (\d+)s', resp.text or '')
            if hint:
                wait = min(max(int(hint.group(1)) + 3, 15), 70)
        resp = None
        if attempt < 4:
            # Free endpoint allows ~1 image / 45s per network; honour its
            # "Retry after Ns" hint when present.
            _time.sleep(wait)
    if resp is None:
        raise RuntimeError(f'image service unavailable ({last_exc})')
    filename = f"img_{student_id}_{_uuid.uuid4().hex}.jpg"
    with open(os.path.join(_tutor_images_dir(), filename), 'wb') as fh:
        fh.write(resp.content)
    row = GeneratedImage(student_id=student_id, session_id=session_id,
                         prompt=prompt, filename=filename)
    db.session.add(row)
    db.session.commit()
    return row


_IMAGE_INTENT_RE = None


def _is_image_request(message):
    import re
    global _IMAGE_INTENT_RE
    if _IMAGE_INTENT_RE is None:
        _IMAGE_INTENT_RE = re.compile(
            r'\b(draw|generate|create|design|make|illustrate|paint|show me)\b[^.?\n]{0,80}'
            r'\b(image|picture|diagram|illustration|drawing|poster|chart|flowchart|wallpaper|landscape|painting|character'
            r'|logo|portrait|infographic|city|skyline|house|building|interior|room|banner|thumbnail|icon|mockup|scene|scenery|design)\b'
            r'|\b(image|picture|diagram|illustration|poster|chart|flowchart|wallpaper|landscape|logo|portrait|infographic)\b[^.?\n]{0,40}'
            r'\b(generate|create|draw|design|make)\b',
            re.IGNORECASE)
    return bool(_IMAGE_INTENT_RE.search(message or ''))


_EDIT_COLORS = {
    'blue': (30, 100, 230), 'red': (230, 40, 40), 'green': (30, 180, 60),
    'yellow': (245, 210, 30), 'pink': (245, 130, 180), 'purple': (140, 60, 220),
    'orange': (245, 140, 30), 'black': (15, 15, 15), 'white': (245, 245, 245),
    'grey': (128, 128, 128), 'gray': (128, 128, 128), 'brown': (140, 85, 40),
}


def _edit_instruction_kind(message):
    """Classify follow-up image requests.

    Returns ('variation', None) | ('style', style-phrase) | ('edit', None) | None.
    'style' means restyle the previous generated image's subject; 'edit'
    means a concrete pixel edit (background colour, grayscale, brightness...).
    """
    import re
    text = (message or '').lower()
    if re.search(r'\b(another|new) (version|variation|one)\b', text) or \
       re.search(r'\b(generate|create|make) another\b', text):
        return ('variation', None)
    style_map = [
        (r'\b3d\b|three-dimensional', '3D render, cinematic lighting, octane render, ultra detailed'),
        (r'\banime\b', 'beautiful anime style, vibrant colors, detailed illustration'),
        (r'\bcartoon\b', 'colorful cartoon style, clean outlines, cheerful illustration'),
        (r'\bmore realistic\b|\bphotorealistic\b|\bmake it realistic\b', 'photorealistic, ultra detailed, natural lighting, 8k photograph'),
        (r'\billustration style\b|\bmake it an illustration\b', 'clean educational illustration, high detail'),
    ]
    if re.search(r'\b(make|change|turn|convert|look|style)\b', text):
        for pattern, phrase in style_map:
            if re.search(pattern, text):
                return ('style', phrase)
    edit_patterns = [
        r'background.*\bto\b', r'remove.*background', r'black and white|grayscale|greyscale',
        r'sepia', r'invert', r'\bbrighter\b|\bbrighten\b', r'\bdarker\b|\bdarken\b',
        r'\bblur\b', r'\bwarm\b', r'\bcool\b.*tone', r'more details|add details|sharper|detail enhance',
        r'\bposterize\b', r'change.*col', r'\bcolour\b.*\bto\b|\bcolor\b.*\bto\b',
    ]
    if any(re.search(p, text) for p in edit_patterns):
        return ('edit', None)
    # Generic follow-ups that refer to the previous image
    if re.search(r'\b(make it|change it|edit it|this image|the image|it more)\b', text) and \
       re.search(r'\b(more|better|clear|hd|quality)\b', text):
        return ('edit', None)
    return None


def _apply_image_edit(src_filename, instruction, student_id, session_id):
    """Apply a concrete pixel edit to a saved image with Pillow.

    Supports: background colour change / removal, grayscale, sepia, invert,
    brighter/darker, blur, warm/cool tones, cartoon (posterize), and
    detail/realism enhancement. Returns the new GeneratedImage row or None
    when the instruction is not a supported pixel edit.
    """
    import re
    import uuid as _uuid
    from PIL import Image, ImageEnhance, ImageFilter, ImageOps
    src_path = os.path.join(_tutor_images_dir(), os.path.basename(src_filename))
    if not os.path.isfile(src_path):
        return None
    text = (instruction or '').lower()
    img = Image.open(src_path).convert('RGB')
    applied = True
    out_ext = 'jpg'

    bg_match = re.search(r'background.*?\bto\s+([a-z]+)', text)
    color_match = re.search(r'\b(?:colour|color)\b.*?\bto\s+([a-z]+)', text)
    if 'remove' in text and 'background' in text:
        img = img.convert('RGBA')
        out_ext = 'png'
        # Background colour = most common border colour; make it transparent.
        w, h = img.size
        border = [img.getpixel((x, 0)) for x in range(0, w, max(1, w // 20))] + \
                 [img.getpixel((x, h - 1)) for x in range(0, w, max(1, w // 20))]
        bg = max(set(border), key=border.count)[:3]
        px = img.load()
        for yy in range(h):
            for xx in range(w):
                r, g, b, a = px[xx, yy]
                if (r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2 < 60 ** 2:
                    px[xx, yy] = (r, g, b, 0)
    elif bg_match and bg_match.group(1) in _EDIT_COLORS:
        target = _EDIT_COLORS[bg_match.group(1)]
        w, h = img.size
        border = [img.getpixel((x, 0)) for x in range(0, w, max(1, w // 20))] + \
                 [img.getpixel((x, h - 1)) for x in range(0, w, max(1, w // 20))] + \
                 [img.getpixel((0, y)) for y in range(0, h, max(1, h // 20))] + \
                 [img.getpixel((w - 1, y)) for y in range(0, h, max(1, h // 20))]
        bg = max(set(border), key=border.count)
        px = img.load()
        for yy in range(h):
            for xx in range(w):
                r, g, b = px[xx, yy]
                if (r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2 < 60 ** 2:
                    px[xx, yy] = target
    elif color_match and color_match.group(1) in _EDIT_COLORS and 'background' in text:
        target = _EDIT_COLORS[color_match.group(1)]
        img = ImageOps.colorize(ImageOps.grayscale(img), black=(0, 0, 0), white=target, mid=target)
    elif 'black and white' in text or 'grayscale' in text or 'greyscale' in text:
        img = ImageOps.grayscale(img).convert('RGB')
    elif 'sepia' in text:
        sepia = ImageOps.grayscale(img).convert('RGB')
        px = sepia.load()
        for yy in range(sepia.size[1]):
            for xx in range(sepia.size[0]):
                r, g, b = px[xx, yy]
                px[xx, yy] = (min(int(r * 1.07), 255), min(int(g * 0.74), 255), min(int(b * 0.43), 255))
        img = sepia
    elif 'invert' in text:
        img = ImageOps.invert(img)
    elif 'brighter' in text or 'brighten' in text:
        img = ImageEnhance.Brightness(img).enhance(1.4)
    elif 'darker' in text or 'darken' in text:
        img = ImageEnhance.Brightness(img).enhance(0.6)
    elif 'blur' in text:
        img = img.filter(ImageFilter.GaussianBlur(radius=2))
    elif 'warm' in text:
        px = img.load()
        for yy in range(img.size[1]):
            for xx in range(img.size[0]):
                r, g, b = px[xx, yy]
                px[xx, yy] = (min(255, int(r * 1.15)), g, max(0, int(b * 0.8)))
    elif 'cool' in text and 'tone' in text:
        px = img.load()
        for yy in range(img.size[1]):
            for xx in range(img.size[0]):
                r, g, b = px[xx, yy]
                px[xx, yy] = (max(0, int(r * 0.85)), g, min(255, int(b * 1.15)))
    elif 'cartoon' in text:
        img = ImageEnhance.Color(ImageOps.posterize(img, 4)).enhance(1.7)
        img = ImageEnhance.Sharpness(img).enhance(2.0)
    elif 'more details' in text or 'add details' in text or 'sharper' in text or \
            'more realistic' in text or 'realistic' in text or 'enhance' in text or 'quality' in text:
        img = ImageEnhance.Color(img).enhance(1.25)
        img = ImageEnhance.Contrast(img).enhance(1.12)
        img = ImageEnhance.Sharpness(img).enhance(1.8)
    elif '3d' in text:
        embossed = img.filter(ImageFilter.EMBOSS)
        img = Image.blend(img, embossed, 0.35)
        img = ImageEnhance.Color(img).enhance(1.3)
        img = ImageEnhance.Sharpness(img).enhance(1.6)
    else:
        applied = False

    if not applied:
        return None
    filename = f"edit_{student_id}_{_uuid.uuid4().hex}.{out_ext}"
    img.save(os.path.join(_tutor_images_dir(), filename),
             format='PNG' if out_ext == 'png' else 'JPEG', quality=92)
    row = GeneratedImage(student_id=student_id, session_id=session_id,
                         prompt=instruction, filename=filename)
    db.session.add(row)
    db.session.commit()
    return row


@student_bp.route('/chats/<int:session_id>/messages', methods=['POST'])
def send_message(session_id):
    session = ChatSession.query.get_or_404(session_id)
    data = request.get_json()
    message = (data.get('message') or '').strip()
    image_data_url = data.get('image_data_url') or None
    if not message and not image_data_url:
        return jsonify({'error': 'Message required'}), 400
    if not message:
        message = 'Explain this image in simple English for a beginner student.'

    # Save an attached image to disk and reference it in the stored message.
    stored_content = message
    uploaded_filename = None
    if image_data_url and image_data_url.startswith('data:image'):
        try:
            import base64
            import uuid as _uuid
            header, _, encoded = image_data_url.partition(',')
            if 'webp' in header:
                ext = 'webp'
            elif 'png' in header:
                ext = 'png'
            else:
                ext = 'jpg'
            filename = f"up_{session.student_id}_{_uuid.uuid4().hex}.{ext}"
            with open(os.path.join(_tutor_images_dir(), filename), 'wb') as fh:
                fh.write(base64.b64decode(''.join(encoded.split())))
            uploaded_filename = filename
            stored_content = f"{message}\n\n![Uploaded image]({_image_url(filename)})"
        except Exception:
            image_data_url = None

    user_msg = ChatMessage(session_id=session_id, role='user', content=stored_content)
    db.session.add(user_msg)
    db.session.commit()

    history = ChatMessage.query.filter_by(session_id=session_id).order_by(ChatMessage.created_at).all()
    import re as _re
    def _strip_images(text):
        return _re.sub(r'!\[[^\]]*\]\([^)]*\)', '[image]', text or '')
    history_list = [{'role': m.role, 'content': _strip_images(m.content)} for m in history[:-1]]

    edit_kind = _edit_instruction_kind(message)
    if uploaded_filename and edit_kind:
        # Image editing: apply the requested change to the uploaded image.
        try:
            row = _apply_image_edit(uploaded_filename, message, session.student_id, session.id)
        except Exception as exc:
            row = None
            reply = f"Sorry, I could not edit this image ({exc}). Please try a different instruction."
        else:
            if row:
                reply = (f"Here is your edited image:\n\n"
                         f"![Edited image: {message}]({_image_url(row.filename)})\n\n"
                         f"Edit applied: {message}")
            else:
                reply = ("I received your image, but that exact edit is not supported yet. "
                         "Supported edits: change background colour, remove background, "
                         "black & white, sepia, invert colours, brighter/darker, blur, "
                         "warm/cool tone, cartoon style, more details/sharpen.")
    elif not uploaded_filename and edit_kind:
        # Follow-up on the previous generated/edited image in this chat.
        last_img = (GeneratedImage.query
                    .filter_by(session_id=session.id)
                    .order_by(GeneratedImage.created_at.desc(), GeneratedImage.id.desc())
                    .first())
        if not last_img:
            reply = ("Please generate or upload an image first, and then tell me the change "
                     "(for example: \"Change the background to blue\" or \"Make it more realistic\").")
        elif edit_kind[0] == 'variation':
            try:
                row = _generate_and_save_image(session.student_id, session.id, last_img.prompt)
                reply = (f"Here is another version:\n\n"
                         f"![{last_img.prompt}]({_image_url(row.filename)})\n\n"
                         f"Generated image for: {last_img.prompt}")
            except Exception as exc:
                reply = (f"Sorry, I could not generate another version right now ({exc}). "
                         f"Please try again in a minute.")
        elif edit_kind[0] == 'style':
            # Restyle the same subject: regenerate with the style applied.
            new_prompt = f"{last_img.prompt}, {edit_kind[1]}"
            try:
                row = _generate_and_save_image(session.student_id, session.id, new_prompt)
                reply = (f"Here is the restyled image:\n\n"
                         f"![{new_prompt}]({_image_url(row.filename)})\n\n"
                         f"Based on your previous image: {last_img.prompt}")
            except Exception as exc:
                reply = (f"Sorry, I could not restyle the image right now ({exc}). "
                         f"Please try again in a minute.")
        else:
            try:
                row = _apply_image_edit(last_img.filename, message, session.student_id, session.id)
            except Exception as exc:
                row = None
                reply = f"Sorry, I could not edit the image ({exc}). Please try a different instruction."
            else:
                if row:
                    reply = (f"Here is your edited image:\n\n"
                             f"![Edited image: {message}]({_image_url(row.filename)})\n\n"
                             f"Edit applied: {message}")
                else:
                    reply = ("That exact edit is not supported yet. Supported edits: change "
                             "background colour, remove background, black & white, sepia, "
                             "invert, brighter/darker, blur, warm/cool tone, more details.")
    elif not image_data_url and _is_image_request(message):
        # Real image generation request -> generate, save, show in chat.
        try:
            row = _generate_and_save_image(session.student_id, session.id, message)
            reply = (f"Here is your generated image:\n\n"
                     f"![{message}]({_image_url(row.filename)})\n\n"
                     f"Generated image for: {message}")
        except Exception as exc:
            reply = (f"Sorry, I could not generate the image right now ({exc}). "
                     f"Please check your internet connection and try again.")
    else:
        try:
            reply = chat_tutor.process_message(
                message, history_list,
                language=data.get('language'), level=data.get('level'),
                image_data_url=image_data_url)
        except Exception as e:
            reply = f'Sorry, I encountered an error: {str(e)}. Please try again.'

    ai_msg = ChatMessage(session_id=session_id, role='assistant', content=reply)
    db.session.add(ai_msg)

    if session.title == 'New Chat':
        session.title = message[:50] + ('...' if len(message) > 50 else '')

    session.updated_at = datetime.utcnow()
    db.session.commit()

    return jsonify({
        'user_message': {'id': user_msg.id, 'role': 'user', 'content': stored_content, 'created_at': user_msg.created_at.isoformat()},
        'ai_message': {'id': ai_msg.id, 'role': 'assistant', 'content': reply, 'created_at': ai_msg.created_at.isoformat()},
        'session_title': session.title,
    }), 201

@student_bp.route('/chats/<int:session_id>/messages/<int:message_id>', methods=['DELETE'])
def delete_message(session_id, message_id):
    msg = ChatMessage.query.filter_by(id=message_id, session_id=session_id).first_or_404()
    db.session.delete(msg)
    db.session.commit()
    return jsonify({'success': True}), 200

# ---------------- AI Tutor: images, projects, library, documents ----------------

@student_bp.route('/tutor-images/<filename>', methods=['GET'])
def serve_tutor_image(filename):
    safe = os.path.basename(filename)
    path = os.path.join(_tutor_images_dir(), safe)
    if not os.path.isfile(path):
        return jsonify({'error': 'Image not found'}), 404
    mime = {'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'png': 'image/png',
            'webp': 'image/webp'}.get(safe.rsplit('.', 1)[-1].lower(), 'image/jpeg')
    return send_file(path, mimetype=mime)


@student_bp.route('/tutor-images', methods=['GET'])
def list_tutor_images():
    sid = _get_student_id() or request.args.get('student_id', type=int)
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    rows = (GeneratedImage.query.filter_by(student_id=sid)
            .order_by(GeneratedImage.created_at.desc()).all())
    return jsonify({'images': [{
        'id': r.id, 'prompt': r.prompt, 'session_id': r.session_id,
        'url': _image_url(r.filename), 'filename': r.filename,
        'created_at': r.created_at.isoformat() if r.created_at else None,
    } for r in rows]}), 200


@student_bp.route('/tutor-images/<int:image_id>', methods=['DELETE'])
def delete_tutor_image(image_id):
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    row = GeneratedImage.query.filter_by(id=image_id, student_id=sid).first_or_404()
    try:
        os.remove(os.path.join(_tutor_images_dir(), os.path.basename(row.filename)))
    except OSError:
        pass
    db.session.delete(row)
    db.session.commit()
    return jsonify({'success': True}), 200


@student_bp.route('/tutor/generate-image', methods=['POST'])
def tutor_generate_image():
    """Generate an image now; optionally append it to a chat session."""
    data = request.get_json(silent=True) or {}
    sid = _get_student_id()
    prompt = (data.get('prompt') or '').strip()
    if not sid:
        return jsonify({'error': 'Please login'}), 401
    if not prompt:
        return jsonify({'error': 'Prompt required'}), 400
    session_id = data.get('session_id')
    session = None
    if session_id:
        session = ChatSession.query.filter_by(id=session_id, student_id=sid).first()
        if not session:
            return jsonify({'error': 'Chat not found'}), 404
    try:
        row = _generate_and_save_image(sid, session.id if session else None, prompt)
    except Exception as exc:
        return jsonify({'error': f'Image generation failed: {exc}'}), 502
    image = {'id': row.id, 'prompt': row.prompt, 'url': _image_url(row.filename),
             'filename': row.filename}
    ai_message = None
    if session:
        content = (f"Here is your generated image:\n\n"
                   f"![{prompt}]({_image_url(row.filename)})\n\nGenerated image for: {prompt}")
        ai_message = ChatMessage(session_id=session.id, role='assistant', content=content)
        db.session.add(ai_message)
        session.updated_at = datetime.utcnow()
        db.session.commit()
        ai_message = {'id': ai_message.id, 'role': 'assistant', 'content': ai_message.content,
                      'created_at': ai_message.created_at.isoformat() if ai_message.created_at else None}
    return jsonify({'image': image, 'ai_message': ai_message}), 201


@student_bp.route('/tutor-projects', methods=['GET'])
def list_tutor_projects():
    sid = _get_student_id() or request.args.get('student_id', type=int)
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    rows = (TutorProject.query.filter_by(student_id=sid)
            .order_by(TutorProject.created_at.desc()).all())
    return jsonify({'projects': [{'id': p.id, 'name': p.name,
                                    'created_at': p.created_at.isoformat() if p.created_at else None}
                                   for p in rows]}), 200


@student_bp.route('/tutor-projects', methods=['POST'])
def create_tutor_project():
    data = request.get_json(silent=True) or {}
    sid = _get_student_id()
    name = (data.get('name') or '').strip()
    if not sid:
        return jsonify({'error': 'Please login'}), 401
    if not name:
        return jsonify({'error': 'Project name required'}), 400
    project = TutorProject(student_id=sid, name=name[:200])
    db.session.add(project)
    db.session.commit()
    return jsonify({'id': project.id, 'name': project.name}), 201


@student_bp.route('/tutor-projects/<int:project_id>', methods=['DELETE'])
def delete_tutor_project(project_id):
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    project = TutorProject.query.filter_by(id=project_id, student_id=sid).first_or_404()
    ChatSession.query.filter_by(project_id=project.id).update({'project_id': None})
    db.session.delete(project)
    db.session.commit()
    return jsonify({'success': True}), 200


@student_bp.route('/tutor-library', methods=['GET'])
def list_tutor_library():
    sid = _get_student_id() or request.args.get('student_id', type=int)
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    rows = (TutorSavedItem.query.filter_by(student_id=sid)
            .order_by(TutorSavedItem.created_at.desc()).all())
    return jsonify({'items': [{
        'id': r.id, 'kind': r.kind, 'title': r.title, 'content': r.content,
        'image_filename': r.image_filename,
        'image_url': _image_url(r.image_filename) if r.image_filename else None,
        'created_at': r.created_at.isoformat() if r.created_at else None,
    } for r in rows]}), 200


@student_bp.route('/tutor-library', methods=['POST'])
def save_tutor_library_item():
    data = request.get_json(silent=True) or {}
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Please login'}), 401
    item = TutorSavedItem(
        student_id=sid,
        kind=(data.get('kind') or 'note')[:20],
        title=(data.get('title') or '')[:300],
        content=data.get('content') or '',
        image_filename=data.get('image_filename'),
    )
    db.session.add(item)
    db.session.commit()
    return jsonify({'id': item.id}), 201


@student_bp.route('/tutor-library/<int:item_id>', methods=['DELETE'])
def delete_tutor_library_item(item_id):
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    item = TutorSavedItem.query.filter_by(id=item_id, student_id=sid).first_or_404()
    db.session.delete(item)
    db.session.commit()
    return jsonify({'success': True}), 200


@student_bp.route('/tutor-transcribe', methods=['POST'])
def tutor_transcribe():
    """Speech-to-text for the AI Tutor microphone (Groq Whisper).

    Returns recognized text only - the frontend puts it in the input box
    for the user to verify/edit before sending. Never auto-sends.
    """
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Please login'}), 401
    upload = request.files.get('file') or request.files.get('audio')
    if not upload or not upload.filename:
        return jsonify({'error': 'No audio recording received'}), 400
    audio_bytes = upload.read()
    if not audio_bytes:
        return jsonify({'error': 'Recording is empty. Please record a little longer and try again.'}), 400
    if len(audio_bytes) > 25 * 1024 * 1024:
        return jsonify({'error': 'Recording is too large (maximum 25 MB).'}), 400
    language_pref = request.form.get('language') or 'auto'
    try:
        text = chat_tutor.transcribe(audio_bytes, upload.filename, language_pref)
    except Exception as exc:
        return jsonify({'error': f'Speech recognition failed: {exc}'}), 502
    return jsonify({'text': text}), 200


@student_bp.route('/tutor-extract', methods=['POST'])
def tutor_extract_document():
    """Extract text from an uploaded PDF/TXT so the tutor can summarise it."""
    import io as _io
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Please login'}), 401
    upload = request.files.get('file')
    if not upload or not upload.filename:
        return jsonify({'error': 'No file uploaded'}), 400
    name = upload.filename.lower()
    raw = upload.read()
    text = ''
    try:
        if name.endswith('.pdf'):
            try:
                from pypdf import PdfReader
            except ImportError:
                from PyPDF2 import PdfReader
            reader = PdfReader(_io.BytesIO(raw))
            text = '\n'.join((page.extract_text() or '') for page in reader.pages)
        elif name.endswith(('.txt', '.md')):
            text = raw.decode('utf-8', errors='replace')
        else:
            return jsonify({'error': 'Only PDF and TXT files are supported'}), 400
    except Exception as exc:
        return jsonify({'error': f'Could not read this file: {exc}'}), 400
    text = (text or '').strip()
    if not text:
        return jsonify({'error': 'No readable text found in this file'}), 400
    truncated = len(text) > 15000
    return jsonify({'filename': upload.filename, 'text': text[:15000],
                    'truncated': truncated}), 200


def _parse_iso_duration(iso):
    """Convert ISO 8601 duration (PT4M30S) to readable string."""
    if not iso:
        return ''
    import re
    m = re.match(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', iso)
    if not m:
        return ''
    parts = []
    if m.group(1):
        parts.append(f"{m.group(1)}h")
    if m.group(2):
        parts.append(f"{m.group(2)}m")
    if m.group(3):
        parts.append(f"{m.group(3)}s")
    return ' '.join(parts) or ''


def _upstream_error(resp):
    """Extract a readable reason/message from a YouTube API error response."""
    try:
        err = resp.json().get('error', {}) or {}
        first = (err.get('errors') or [{}])[0]
        reason = first.get('reason') or err.get('status') or 'unknown_error'
        message = err.get('message') or first.get('message') or 'YouTube API request failed'
        return reason, message
    except Exception:
        return 'unknown_error', f'HTTP {resp.status_code}'


def _search_youtube(api_key, query, max_results=15, page_token=None):
    skip_keywords = ['song', 'music', 'movie', 'shorts', 'gaming', 'comedy', 'entertainment', 'trailer', 'gameplay']
    # Quota-friendly: one search with the query as-is; only if that yields
    # nothing usable, one retry with a ' tutorial' suffix. (Previously up to
    # 4 search calls per query, burning the daily search quota rapidly.)
    queries = [query]
    if not any(word in query.lower() for word in ('tutorial', 'course', 'lecture', 'education')):
        queries.append(query + ' tutorial')

    last_error = None
    for q in queries:
        params = {
            'part': 'snippet',
            'q': q,
            'type': 'video',
            'maxResults': max_results,
            'key': api_key,
            'relevanceLanguage': 'en',
            'videoDuration': 'medium',
        }
        if page_token:
            params['pageToken'] = page_token

        resp = requests.get('https://www.googleapis.com/youtube/v3/search', params=params, timeout=10)

        if resp.status_code != 200:
            reason, message = _upstream_error(resp)
            last_error = RuntimeError(f'YouTube API {resp.status_code} ({reason}): {message}')
            # Quota/auth failures will fail every retry too - surface at once
            # instead of silently returning an empty list.
            if resp.status_code in (403, 429) or reason in ('quotaExceeded', 'rateLimitExceeded', 'apiKeyInvalid'):
                raise last_error
            continue

        data = resp.json()
        items = data.get('items', [])
        if not items:
            continue

        videos = []
        video_ids = [item['id']['videoId'] for item in items if item.get('id', {}).get('videoId')]

        # Fetch duration and viewCount via videos.list
        detail_resp = requests.get(
            'https://www.googleapis.com/youtube/v3/videos',
            params={
                'part': 'contentDetails,statistics',
                'id': ','.join(video_ids),
                'key': api_key,
            },
            timeout=10
        )

        details_map = {}
        if detail_resp.status_code == 200:
            detail_data = detail_resp.json()
            for d in detail_data.get('items', []):
                details_map[d['id']] = d

        for item in items:
            snippet = item.get('snippet', {})
            title = (snippet.get('title', '') or '').lower()
            if any(kw in title for kw in skip_keywords):
                continue

            vid = item['id']['videoId']
            detail = details_map.get(vid, {})
            content_details = detail.get('contentDetails', {})
            statistics = detail.get('statistics', {})

            videos.append({
                'videoId': vid,
                'title': snippet.get('title', ''),
                'channelName': snippet.get('channelTitle', ''),
                'publishedAt': snippet.get('publishedAt', '')[:10],
                'thumbnail': snippet.get('thumbnails', {}).get('high', {}).get('url', ''),
                'durationISO': content_details.get('duration', ''),
                'duration': _parse_iso_duration(content_details.get('duration', '')),
                'viewCount': int(statistics.get('viewCount', 0)) if statistics.get('viewCount') else 0,
            })

        if videos:
            return videos, data.get('nextPageToken')
        # All items filtered out as non-educational: try the next query variant.

    if last_error:
        raise last_error
    return [], None

@student_bp.route('/youtube-search', methods=['POST'])
def youtube_search():
    data = request.get_json() or {}
    query = (data.get('query') or '').strip()
    page_token = data.get('pageToken')
    if not query:
        return jsonify({'error': 'Query is required', 'videos': [], 'nextPageToken': None}), 200

    api_key = os.getenv('YOUTUBE_API_KEY', '')
    if not api_key or api_key == 'your_youtube_api_key_here':
        return jsonify({
            'error': 'YouTube API key is not configured. Please set YOUTUBE_API_KEY in backend/.env and restart the server.',
            'videos': [], 'nextPageToken': None,
        }), 200

    try:
        videos, next_page_token = _search_youtube(api_key, query, max_results=20, page_token=page_token)
    except requests.exceptions.RequestException:
        return jsonify({
            'error': 'Network error: unable to reach YouTube API. Please check your internet connection.',
            'videos': [], 'nextPageToken': None,
        }), 200
    except Exception as exc:
        return jsonify({
            'error': f'YouTube API error: {exc}',
            'videos': [], 'nextPageToken': None,
        }), 200

    if not videos:
        return jsonify({'videos': [], 'message': 'No educational videos found.', 'nextPageToken': None}), 200
    return jsonify({'videos': videos, 'nextPageToken': next_page_token}), 200

DEFAULT_QUERIES = [
    'Python programming', 'Java programming', 'C programming', 'C++ programming',
    'HTML CSS', 'JavaScript', 'React JS', 'Node JS',
    'SQL database', 'DBMS', 'Operating Systems', 'Computer Networks',
    'Data Structures', 'Algorithms', 'Machine Learning', 'Artificial Intelligence',
]

@student_bp.route('/youtube-defaults', methods=['GET'])
def youtube_defaults():
    api_key = os.getenv('YOUTUBE_API_KEY', '')
    if not api_key or api_key == 'your_youtube_api_key_here':
        return jsonify({'error': 'YouTube API key is not configured. Please configure the API key.', 'videos': []}), 200

    all_videos = []
    seen = set()
    try:
        for query in DEFAULT_QUERIES:
            videos, _ = _search_youtube(api_key, query, max_results=3)
            for v in videos:
                if v['videoId'] not in seen:
                    seen.add(v['videoId'])
                    all_videos.append(v)
            if len(all_videos) >= 48:
                break
    except Exception as exc:
        return jsonify({'error': f'YouTube API error: {exc}', 'videos': all_videos}), 200

    return jsonify({'videos': all_videos}), 200


def _get_student_id():
    """Resolve student id from JWT token or request body."""
    auth = request.headers.get('Authorization', '')
    if auth.lower().startswith('bearer '):
        token = auth[7:].strip()
        if token:
            try:
                import jwt
                from config import Config
                payload = jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=['HS256'])
                return int(payload.get('user_id'))
            except Exception:
                pass
    body = request.get_json(silent=True) or {}
    sid = body.get('student_id')
    try:
        return int(sid) if sid is not None else None
    except (TypeError, ValueError):
        return None


@student_bp.route('/video-history', methods=['GET'])
def list_video_history():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    records = VideoHistory.query.filter_by(student_id=sid).order_by(VideoHistory.watched_at.desc()).all()
    return jsonify({'videos': [r.to_dict() for r in records]}), 200


@student_bp.route('/video-history', methods=['POST'])
def save_video_history():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    data = request.get_json(silent=True) or {}
    video_id = data.get('video_id')
    title = data.get('title', '')
    channel_name = data.get('channel_name', '')
    thumbnail = data.get('thumbnail', '')
    category = data.get('category', '')
    if not video_id:
        return jsonify({'error': 'video_id is required'}), 400
    VideoHistory.query.filter_by(student_id=sid, video_id=video_id).delete()
    record = VideoHistory(
        student_id=sid, video_id=video_id, title=title,
        channel_name=channel_name, thumbnail=thumbnail, category=category,
    )
    db.session.add(record)
    db.session.commit()
    return jsonify({'message': 'Saved', 'video': record.to_dict()}), 200


@student_bp.route('/watch-later', methods=['GET'])
def list_watch_later():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    records = WatchLater.query.filter_by(student_id=sid).order_by(WatchLater.created_at.desc()).all()
    return jsonify({'videos': [r.to_dict() for r in records]}), 200


@student_bp.route('/watch-later', methods=['POST'])
def toggle_watch_later():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    data = request.get_json(silent=True) or {}
    video_id = data.get('video_id')
    if not video_id:
        return jsonify({'error': 'video_id is required'}), 400
    existing = WatchLater.query.filter_by(student_id=sid, video_id=video_id).first()
    if existing:
        db.session.delete(existing)
        db.session.commit()
        return jsonify({'message': 'Removed', 'added': False}), 200
    record = WatchLater(
        student_id=sid, video_id=video_id,
        title=data.get('title', ''),
        channel_name=data.get('channel_name', ''),
        thumbnail=data.get('thumbnail', ''),
        category=data.get('category', ''),
    )
    db.session.add(record)
    db.session.commit()
    return jsonify({'message': 'Added', 'added': True, 'video': record.to_dict()}), 200


@student_bp.route('/favorite-videos', methods=['GET'])
def list_favorite_videos():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    records = FavoriteVideo.query.filter_by(student_id=sid).order_by(FavoriteVideo.created_at.desc()).all()
    return jsonify({'videos': [r.to_dict() for r in records]}), 200


@student_bp.route('/favorite-videos', methods=['POST'])
def toggle_favorite_video():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    data = request.get_json(silent=True) or {}
    video_id = data.get('video_id')
    if not video_id:
        return jsonify({'error': 'video_id is required'}), 400
    existing = FavoriteVideo.query.filter_by(student_id=sid, video_id=video_id).first()
    if existing:
        db.session.delete(existing)
        db.session.commit()
        return jsonify({'message': 'Removed', 'added': False}), 200
    record = FavoriteVideo(
        student_id=sid, video_id=video_id,
        title=data.get('title', ''),
        channel_name=data.get('channel_name', ''),
        thumbnail=data.get('thumbnail', ''),
        category=data.get('category', ''),
    )
    db.session.add(record)
    db.session.commit()
    return jsonify({'message': 'Added', 'added': True, 'video': record.to_dict()}), 200


@student_bp.route('/search-history', methods=['GET'])
def list_search_history():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    records = SearchHistory.query.filter_by(student_id=sid).order_by(SearchHistory.searched_at.desc()).limit(50).all()
    return jsonify({'queries': [r.to_dict() for r in records]}), 200


@student_bp.route('/search-history', methods=['POST'])
def save_search_history():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    data = request.get_json(silent=True) or {}
    query = data.get('query', '').strip()
    if not query:
        return jsonify({'error': 'query is required'}), 400
    SearchHistory.query.filter_by(student_id=sid, query=query).delete()
    record = SearchHistory(student_id=sid, query=query)
    db.session.add(record)
    db.session.commit()
    return jsonify({'message': 'Saved', 'query': record.to_dict()}), 200


@student_bp.route('/search-history/clear', methods=['DELETE'])
def clear_search_history():
    sid = _get_student_id()
    if not sid:
        return jsonify({'error': 'Student not found'}), 401
    SearchHistory.query.filter_by(student_id=sid).delete()
    db.session.commit()
    return jsonify({'message': 'Cleared'}), 200


@student_bp.route('/adaptive-quiz/<int:student_id>', methods=['GET'])
def get_adaptive_quiz(student_id):
    quiz_id = request.args.get('quiz_id', type=int)
    count = request.args.get('count', 5, type=int)
    if quiz_id:
        questions, difficulty = adaptive_quiz_engine.get_adaptive_questions(student_id, quiz_id, count)
    else:
        questions, difficulty = adaptive_quiz_engine.generate_personalized_quiz(student_id)
    return jsonify({
        'questions': questions,
        'difficulty': difficulty,
        'is_adaptive': True
    }), 200

@student_bp.route('/recommendations/<int:student_id>', methods=['GET'])
def get_recommendations(student_id):
    recs = recommendation_engine.generate(student_id)
    if not recs:
        return jsonify({'error': 'Take a quiz first'}), 400
    return jsonify(recs), 200
