from flask import Blueprint, request, jsonify
from models import db, Student, Admin, Quiz, Question, Result, Recommendation, Achievement, ActivityLog, Topic, Category
from datetime import datetime, timedelta
import numpy as np

admin_bp = Blueprint('admin', __name__)

@admin_bp.route('/dashboard', methods=['GET'])
def admin_dashboard():
    total_students = Student.query.count()
    total_quizzes = Quiz.query.count()
    # Valid (non-malpractice) results only for all score/ranking aggregates.
    # Malpractice records remain visible in per-student admin review.
    valid_results = Result.query.filter(Result.is_malpractice.is_not(True)).all()
    total_results = len(valid_results)

    students = Student.query.order_by(Student.created_at.desc()).all()
    quiz_list = Quiz.query.order_by(Quiz.created_at.desc()).all()

    recent_students = Student.query.filter(Student.created_at >= datetime.utcnow() - timedelta(days=7)).count()
    active_students = len([s for s in students if len([r for r in s.results if not r.is_malpractice]) > 0])
    all_scores = [r.score for r in valid_results]
    avg_score = np.mean(all_scores) if all_scores else 0
    total_correct = sum(r.correct_answers for r in valid_results)
    total_q = sum(r.total_questions for r in valid_results)
    overall_accuracy = (total_correct / total_q * 100) if total_q else 0

    topic_stats = {}
    for r in valid_results:
        if r.answers_detail:
            for detail in r.answers_detail:
                topic = detail.get('topic', 'General')
                if topic not in topic_stats:
                    topic_stats[topic] = {'correct': 0, 'total': 0}
                topic_stats[topic]['total'] += 1
                if detail.get('is_correct'):
                    topic_stats[topic]['correct'] += 1

    most_difficult_topic = ''
    lowest_mastery = 100
    for topic, stats in topic_stats.items():
        mastery = (stats['correct'] / stats['total'] * 100) if stats['total'] > 0 else 0
        if mastery < lowest_mastery:
            lowest_mastery = mastery
            most_difficult_topic = topic

    quiz_attempts = {}
    for r in valid_results:
        title = r.quiz.title
        if title not in quiz_attempts:
            quiz_attempts[title] = {'total': 0, 'scores': []}
        quiz_attempts[title]['total'] += 1
        quiz_attempts[title]['scores'].append(r.score)

    most_failed_quiz = ''
    lowest_avg = 100
    for title, data in quiz_attempts.items():
        avg = np.mean(data['scores'])
        if avg < lowest_avg:
            lowest_avg = avg
            most_failed_quiz = title

    top_performers = sorted(
        [{'id': s.id, 'name': s.name,
          'avg_score': round(np.mean([r.score for r in s.results if not r.is_malpractice]), 2) if [r for r in s.results if not r.is_malpractice] else 0,
          'quiz_count': len([r for r in s.results if not r.is_malpractice])}
         for s in students],
        key=lambda x: x['avg_score'], reverse=True
    )[:10]

    student_growth = []
    for s in sorted(students, key=lambda x: x.created_at):
        month = s.created_at.strftime('%Y-%m')
        if not student_growth or student_growth[-1]['month'] != month:
            student_growth.append({'month': month, 'count': 1})
        else:
            student_growth[-1]['count'] += 1

    return jsonify({
        'stats': {
            'total_students': total_students,
            'active_students': active_students,
            'total_quizzes': total_quizzes,
            'total_results': total_results,
            'average_score': round(avg_score, 2),
            'overall_accuracy': round(overall_accuracy, 2),
            'most_difficult_topic': most_difficult_topic or 'N/A',
            'most_failed_quiz': most_failed_quiz or 'N/A'
        },
        'students': [{
            'id': s.id,
            'name': s.name,
            'email': s.email,
            'created_at': s.created_at.isoformat(),
            'quiz_count': len(s.results),
            'avg_score': round(np.mean([r.score for r in s.results]), 2) if s.results else 0,
            'level': s.level or 1,
            'xp': s.xp_points or 0,
            'streak': s.streak_days or 0
        } for s in students],
        'quizzes': [{
            'id': q.id,
            'title': q.title,
            'description': q.description,
            'difficulty': q.difficulty or 'medium',
            'is_adaptive': q.is_adaptive,
            'questions_count': len(q.questions),
            'attempts': len(q.results),
            'avg_score': round(np.mean([r.score for r in q.results]), 2) if q.results else 0,
            'created_at': q.created_at.isoformat()
        } for q in quiz_list],
        'top_performers': top_performers,
        'student_growth': student_growth
    }), 200

@admin_bp.route('/students', methods=['GET'])
def get_students():
    students = Student.query.order_by(Student.created_at.desc()).all()
    return jsonify([{
        'id': s.id,
        'name': s.name,
        'email': s.email,
        'created_at': s.created_at.isoformat(),
        'quiz_count': len([r for r in s.results if not r.is_malpractice]),
        'avg_score': round(np.mean([r.score for r in s.results if not r.is_malpractice]), 2) if [r for r in s.results if not r.is_malpractice] else 0,
        'level': s.level or 1,
        'xp': s.xp_points or 0,
        'streak': s.streak_days or 0
    } for s in students]), 200

@admin_bp.route('/students/<int:student_id>', methods=['GET'])
def get_student_detail(student_id):
    student = Student.query.get_or_404(student_id)
    results = Result.query.filter_by(student_id=student_id).order_by(Result.attempted_at.desc()).all()
    recommendations = Recommendation.query.filter_by(student_id=student_id).order_by(Recommendation.created_at.desc()).first()
    achievements = Achievement.query.filter_by(student_id=student_id).all()
    activity = ActivityLog.query.filter_by(student_id=student_id).order_by(ActivityLog.created_at.desc()).limit(20).all()

    return jsonify({
        'student': {
            'id': student.id,
            'name': student.name,
            'email': student.email,
            'level': student.level or 1,
            'xp': student.xp_points or 0,
            'coins': student.coins or 0,
            'streak': student.streak_days or 0,
            'created_at': student.created_at.isoformat()
        },
        'results': [{
            'id': r.id,
            'quiz_title': r.quiz.title,
            'score': r.score,
            'correct': r.correct_answers,
            'incorrect': r.incorrect_answers,
            'total': r.total_questions,
            'response_time': r.response_time,
            'attempted_at': r.attempted_at.isoformat(),
            'is_malpractice': bool(r.is_malpractice),
            'malpractice_reason': r.malpractice_reason,
            'violation_count': r.violation_count or 0
        } for r in results],
        'current_level': recommendations.learning_level if recommendations else 'Not Assessed',
        'weak_topics': recommendations.weak_topics if recommendations else '',
        'strong_topics': recommendations.strong_topics if recommendations else '',
        'achievements': [{'name': a.badge_name, 'type': a.badge_type, 'unlocked_at': a.unlocked_at.isoformat()} for a in achievements],
        'recent_activity': [{'type': a.activity_type, 'description': a.description, 'time': a.created_at.isoformat()} for a in activity]
    }), 200

@admin_bp.route('/students/<int:student_id>', methods=['DELETE'])
def delete_student(student_id):
    student = Student.query.get_or_404(student_id)
    Result.query.filter_by(student_id=student_id).delete()
    Recommendation.query.filter_by(student_id=student_id).delete()
    Achievement.query.filter_by(student_id=student_id).delete()
    ActivityLog.query.filter_by(student_id=student_id).delete()
    db.session.delete(student)
    db.session.commit()
    return jsonify({'message': 'Student deleted successfully'}), 200

@admin_bp.route('/quiz/create', methods=['POST'])
def create_quiz():
    data = request.get_json()
    title = data.get('title', '').strip()
    description = data.get('description', '').strip()
    time_limit = data.get('time_limit', 0)
    difficulty = data.get('difficulty', 'medium')
    category = data.get('category', '')
    is_adaptive = data.get('is_adaptive', False)
    admin_id = data.get('admin_id')

    if not title:
        return jsonify({'error': 'Quiz title is required'}), 400

    quiz = Quiz(title=title, description=description, time_limit=time_limit,
                difficulty=difficulty, category=category, is_adaptive=is_adaptive, created_by=admin_id)
    db.session.add(quiz)
    db.session.commit()

    return jsonify({
        'message': 'Quiz created successfully',
        'quiz': {'id': quiz.id, 'title': quiz.title, 'description': quiz.description,
                 'time_limit': quiz.time_limit, 'difficulty': quiz.difficulty, 'is_adaptive': quiz.is_adaptive}
    }), 201

@admin_bp.route('/quiz/<int:quiz_id>', methods=['PUT'])
def update_quiz(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    data = request.get_json()
    quiz.title = data.get('title', quiz.title)
    quiz.description = data.get('description', quiz.description)
    quiz.time_limit = data.get('time_limit', quiz.time_limit)
    quiz.difficulty = data.get('difficulty', quiz.difficulty)
    quiz.category = data.get('category', quiz.category)
    quiz.is_adaptive = data.get('is_adaptive', quiz.is_adaptive)
    db.session.commit()
    return jsonify({'message': 'Quiz updated successfully'}), 200

@admin_bp.route('/quiz/<int:quiz_id>', methods=['DELETE'])
def delete_quiz(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    db.session.delete(quiz)
    db.session.commit()
    return jsonify({'message': 'Quiz deleted successfully'}), 200

@admin_bp.route('/question/add', methods=['POST'])
def add_question():
    data = request.get_json()
    quiz_id = data.get('quiz_id')
    question_text = data.get('question_text', '').strip()
    option_a = data.get('option_a', '').strip()
    option_b = data.get('option_b', '').strip()
    option_c = data.get('option_c', '').strip()
    option_d = data.get('option_d', '').strip()
    correct_option = data.get('correct_option', '').upper()
    topic = data.get('topic', '').strip()
    subtopic = data.get('subtopic', '').strip()
    difficulty = data.get('difficulty', 'medium')
    explanation = data.get('explanation', '').strip()

    if not all([quiz_id, question_text, option_a, option_b, option_c, option_d, correct_option]):
        return jsonify({'error': 'All fields are required'}), 400
    if correct_option not in ['A', 'B', 'C', 'D']:
        return jsonify({'error': 'Correct option must be A, B, C, or D'}), 400

    question = Question(quiz_id=quiz_id, question_text=question_text, option_a=option_a,
                        option_b=option_b, option_c=option_c, option_d=option_d,
                        correct_option=correct_option, topic=topic, subtopic=subtopic,
                        difficulty=difficulty, explanation=explanation)
    db.session.add(question)
    db.session.commit()
    return jsonify({'message': 'Question added successfully', 'question': {
        'id': question.id, 'question_text': question.question_text, 'topic': question.topic, 'difficulty': question.difficulty
    }}), 201

@admin_bp.route('/question/<int:question_id>', methods=['PUT'])
def update_question(question_id):
    question = Question.query.get_or_404(question_id)
    data = request.get_json()
    for field in ['question_text', 'option_a', 'option_b', 'option_c', 'option_d',
                  'correct_option', 'topic', 'subtopic', 'difficulty', 'explanation']:
        if field in data:
            setattr(question, field, data[field])
    db.session.commit()
    return jsonify({'message': 'Question updated successfully'}), 200

@admin_bp.route('/question/<int:question_id>', methods=['DELETE'])
def delete_question(question_id):
    question = Question.query.get_or_404(question_id)
    db.session.delete(question)
    db.session.commit()
    return jsonify({'message': 'Question deleted successfully'}), 200

@admin_bp.route('/quiz/<int:quiz_id>/questions', methods=['GET'])
def get_quiz_questions(quiz_id):
    quiz = Quiz.query.get_or_404(quiz_id)
    return jsonify([{
        'id': q.id, 'question_text': q.question_text, 'option_a': q.option_a,
        'option_b': q.option_b, 'option_c': q.option_c, 'option_d': q.option_d,
        'correct_option': q.correct_option, 'topic': q.topic, 'subtopic': q.subtopic,
        'difficulty': q.difficulty, 'explanation': q.explanation
    } for q in quiz.questions]), 200

@admin_bp.route('/topics', methods=['GET'])
def get_topics():
    topics = Topic.query.order_by(Topic.order_index).all()
    return jsonify([{
        'id': t.id, 'name': t.name, 'category': t.category, 'difficulty': t.difficulty, 'order_index': t.order_index
    } for t in topics]), 200

@admin_bp.route('/topics', methods=['POST'])
def add_topic():
    data = request.get_json()
    topic = Topic(name=data['name'], category=data.get('category'), difficulty=data.get('difficulty', 'medium'), order_index=data.get('order_index', 0))
    db.session.add(topic)
    db.session.commit()
    return jsonify({'message': 'Topic added', 'topic': {'id': topic.id, 'name': topic.name}}), 201

@admin_bp.route('/categories', methods=['GET'])
def get_categories():
    categories = Category.query.order_by(Category.name).all()
    return jsonify([{
        'id': c.id, 'name': c.name, 'description': c.description, 'icon': c.icon
    } for c in categories]), 200

@admin_bp.route('/topics/<int:topic_id>', methods=['DELETE'])
def delete_topic(topic_id):
    topic = Topic.query.get_or_404(topic_id)
    db.session.delete(topic)
    db.session.commit()
    return jsonify({'message': 'Topic deleted'}), 200

@admin_bp.route('/categories', methods=['POST'])
def add_category():
    data = request.get_json()
    name = data.get('name', '').strip()
    if not name:
        return jsonify({'error': 'Category name is required'}), 400
    existing = Category.query.filter_by(name=name).first()
    if existing:
        return jsonify({'error': 'Category already exists'}), 409
    category = Category(name=name, description=data.get('description', ''), icon=data.get('icon', ''))
    db.session.add(category)
    db.session.commit()
    return jsonify({'message': 'Category added', 'category': {'id': category.id, 'name': category.name}}), 201

@admin_bp.route('/categories/<int:category_id>', methods=['PUT'])
def update_category(category_id):
    category = Category.query.get_or_404(category_id)
    data = request.get_json()
    if 'name' in data:
        category.name = data['name']
    if 'description' in data:
        category.description = data['description']
    if 'icon' in data:
        category.icon = data['icon']
    db.session.commit()
    return jsonify({'message': 'Category updated'}), 200

@admin_bp.route('/categories/<int:category_id>', methods=['DELETE'])
def delete_category(category_id):
    category = Category.query.get_or_404(category_id)
    db.session.delete(category)
    db.session.commit()
    return jsonify({'message': 'Category deleted'}), 200

@admin_bp.route('/ai-insights', methods=['GET'])
def get_ai_insights():
    students = Student.query.all()
    total = len(students)
    levels = {'Beginner': 0, 'Intermediate': 0, 'Advanced': 0}
    for s in students:
        rec = Recommendation.query.filter_by(student_id=s.id).order_by(Recommendation.created_at.desc()).first()
        if rec:
            levels[rec.learning_level] = levels.get(rec.learning_level, 0) + 1

    results = Result.query.all()
    avg_scores = np.mean([r.score for r in results]) if results else 0

    return jsonify({
        'student_level_distribution': levels,
        'average_score_trend': round(avg_scores, 2),
        'total_analyses': sum(levels.values()),
        'beginners_pct': round(levels.get('Beginner', 0) / max(total, 1) * 100, 1),
        'intermediate_pct': round(levels.get('Intermediate', 0) / max(total, 1) * 100, 1),
        'advanced_pct': round(levels.get('Advanced', 0) / max(total, 1) * 100, 1)
    }), 200
