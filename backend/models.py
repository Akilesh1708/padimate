from flask_sqlalchemy import SQLAlchemy
from flask_bcrypt import Bcrypt
from datetime import datetime

db = SQLAlchemy()
bcrypt = Bcrypt()

class Student(db.Model):
    __tablename__ = 'students'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), unique=True, nullable=False)
    phone_number = db.Column(db.String(20))
    password = db.Column(db.String(255), nullable=False)
    xp_points = db.Column(db.Integer, default=0)
    coins = db.Column(db.Integer, default=0)
    level = db.Column(db.Integer, default=1)
    streak_days = db.Column(db.Integer, default=0)
    last_login = db.Column(db.DateTime)
    last_active_date = db.Column(db.Date)
    # College assignment (multi-college isolation); null = PADIMATE-only user
    college_id = db.Column(db.Integer, db.ForeignKey('colleges.id'), index=True)
    college_name = db.Column(db.String(200))  # display/reference snapshot at registration
    department = db.Column(db.String(100))
    department_name = db.Column(db.String(100))  # display/reference snapshot at registration
    department_id = db.Column(db.Integer)  # 1-based index into the college's department list
    register_number = db.Column(db.String(50), index=True)  # college roll/register no. (required)
    year = db.Column(db.String(20))
    section = db.Column(db.String(20))
    # Password reset: only a SHA-256 hash of the token is stored.
    reset_token_hash = db.Column(db.String(255))
    reset_expires_at = db.Column(db.DateTime)
    reset_otp_hash = db.Column(db.String(255))  # SHA-256 of the 6-digit OTP (never plain)
    reset_otp_expires_at = db.Column(db.DateTime)
    reset_otp_attempts = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    results = db.relationship('Result', backref='student', lazy=True)
    recommendations = db.relationship('Recommendation', backref='student', lazy=True)
    learning_paths = db.relationship('LearningPath', backref='student', lazy=True)
    achievements = db.relationship('Achievement', backref='student', lazy=True)
    notifications = db.relationship('Notification', backref='student', lazy=True)

    def set_password(self, password):
        self.password = bcrypt.generate_password_hash(password).decode('utf-8')

    def check_password(self, password):
        return bcrypt.check_password_hash(self.password, password)

class Admin(db.Model):
    __tablename__ = 'admin'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    email = db.Column(db.String(100), unique=True)
    password = db.Column(db.String(255), nullable=False)
    # Role-based access: 'superadmin' (platform, legacy rows) |
    # 'college_admin' | 'faculty'. College-scoped users carry college_id.
    role = db.Column(db.String(20), default='superadmin', index=True)
    college_id = db.Column(db.Integer, db.ForeignKey('colleges.id'), index=True)
    department = db.Column(db.String(100))
    can_create_assessments = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def set_password(self, password):
        self.password = bcrypt.generate_password_hash(password).decode('utf-8')

    def check_password(self, password):
        return bcrypt.check_password_hash(self.password, password)

class Quiz(db.Model):
    __tablename__ = 'quizzes'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)
    time_limit = db.Column(db.Integer, default=0)
    difficulty = db.Column(db.String(20), default='medium')
    category = db.Column(db.String(100))
    is_adaptive = db.Column(db.Boolean, default=False)
    created_by = db.Column(db.Integer, db.ForeignKey('admin.id'))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    questions = db.relationship('Question', backref='quiz', lazy=True, cascade='all, delete-orphan')
    results = db.relationship('Result', backref='quiz', lazy=True)

class Question(db.Model):
    __tablename__ = 'questions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'), nullable=False)
    question_text = db.Column(db.Text, nullable=False)
    option_a = db.Column(db.String(255), nullable=False)
    option_b = db.Column(db.String(255), nullable=False)
    option_c = db.Column(db.String(255), nullable=False)
    option_d = db.Column(db.String(255), nullable=False)
    correct_option = db.Column(db.String(1), nullable=False)
    topic = db.Column(db.String(100))
    subtopic = db.Column(db.String(100))
    difficulty = db.Column(db.String(10), default='medium')
    explanation = db.Column(db.Text)

class Result(db.Model):
    __tablename__ = 'results'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'), nullable=False)
    score = db.Column(db.Float)
    total_questions = db.Column(db.Integer)
    correct_answers = db.Column(db.Integer)
    incorrect_answers = db.Column(db.Integer)
    response_time = db.Column(db.Float)
    retry_count = db.Column(db.Integer, default=0)
    mistake_frequency = db.Column(db.Float)
    attempted_at = db.Column(db.DateTime, default=datetime.utcnow)
    answers_detail = db.Column(db.JSON)
    learning_speed = db.Column(db.Float, default=0.0)
    topic_mastery = db.Column(db.JSON)
    confidence_level = db.Column(db.Float, default=0.0)
    guessing_score = db.Column(db.Float, default=0.0)
    consistency_score = db.Column(db.Float, default=0.0)
    # Malpractice-invalidated attempts are preserved for admin review but
    # excluded from scores, averages, rankings and performance analytics.
    is_malpractice = db.Column(db.Boolean, default=False)
    malpractice_reason = db.Column(db.String(300))
    violation_count = db.Column(db.Integer, default=0)

class Recommendation(db.Model):
    __tablename__ = 'recommendations'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'))
    learning_level = db.Column(db.String(20), nullable=False)
    weak_topics = db.Column(db.Text)
    strong_topics = db.Column(db.Text)
    recommended_resources = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class Topic(db.Model):
    __tablename__ = 'topics'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), nullable=False)
    category = db.Column(db.String(100))
    difficulty = db.Column(db.String(20), default='medium')
    order_index = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class LearningPath(db.Model):
    __tablename__ = 'learning_paths'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    week_number = db.Column(db.Integer)
    topic = db.Column(db.String(100))
    status = db.Column(db.String(20), default='pending')
    score = db.Column(db.Float)
    completed_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class Prediction(db.Model):
    __tablename__ = 'predictions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    predicted_score = db.Column(db.Float)
    pass_probability = db.Column(db.Float)
    risk_level = db.Column(db.String(20))
    expected_improvement = db.Column(db.Float)
    expected_level = db.Column(db.String(20))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class Achievement(db.Model):
    __tablename__ = 'achievements'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    badge_name = db.Column(db.String(100))
    badge_type = db.Column(db.String(50))
    description = db.Column(db.Text)
    xp_rewarded = db.Column(db.Integer, default=0)
    coins_rewarded = db.Column(db.Integer, default=0)
    unlocked_at = db.Column(db.DateTime, default=datetime.utcnow)

class Badge(db.Model):
    __tablename__ = 'badges'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text)
    icon = db.Column(db.String(50))
    xp_required = db.Column(db.Integer, default=0)
    criteria = db.Column(db.Text)

class Notification(db.Model):
    __tablename__ = 'notifications'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    title = db.Column(db.String(200))
    message = db.Column(db.Text)
    notification_type = db.Column(db.String(50))
    is_read = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class ActivityLog(db.Model):
    __tablename__ = 'activity_logs'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    activity_type = db.Column(db.String(50))
    description = db.Column(db.Text)
    xp_earned = db.Column(db.Integer, default=0)
    coins_earned = db.Column(db.Integer, default=0)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class ChatSession(db.Model):
    __tablename__ = 'chat_sessions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    project_id = db.Column(db.Integer, db.ForeignKey('tutor_projects.id'))
    title = db.Column(db.String(200), default='New Chat')
    is_pinned = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    messages = db.relationship('ChatMessage', backref='session', lazy=True, cascade='all, delete-orphan', order_by='ChatMessage.created_at')

class ChatMessage(db.Model):
    __tablename__ = 'chat_messages'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    session_id = db.Column(db.Integer, db.ForeignKey('chat_sessions.id'), nullable=False)
    role = db.Column(db.String(20), nullable=False)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class TutorProject(db.Model):
    """AI Tutor projects: folders that group chat sessions per student."""
    __tablename__ = 'tutor_projects'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    name = db.Column(db.String(200), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class GeneratedImage(db.Model):
    """Images generated by the AI Tutor image tool, saved on disk."""
    __tablename__ = 'tutor_generated_images'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    session_id = db.Column(db.Integer, db.ForeignKey('chat_sessions.id'))
    prompt = db.Column(db.Text, nullable=False)
    filename = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class TutorSavedItem(db.Model):
    """Library items saved from the AI Tutor (notes, images, chats)."""
    __tablename__ = 'tutor_saved_items'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    kind = db.Column(db.String(20), nullable=False)  # note | image
    title = db.Column(db.String(300), default='')
    content = db.Column(db.Text, default='')
    image_filename = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class Category(db.Model):
    __tablename__ = 'categories'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), unique=True, nullable=False)
    description = db.Column(db.Text)
    icon = db.Column(db.String(50))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class QuizAttempt(db.Model):
    """One server-side quiz attempt.

    Questions are reserved when the attempt starts and the same set is
    returned on refresh/relogin until the attempt is submitted. This
    prevents bypassing the no-repeat rule by refreshing, and questions are
    only marked attempted (UserAttemptedQuestion) after submission.
    """
    __tablename__ = 'quiz_attempts'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'), nullable=False, index=True)
    category = db.Column(db.String(100))
    difficulty = db.Column(db.String(20))  # selected level (easy|medium|hard); null = legacy mixed pool
    # Per-question displayed-option order: {str(question_id): [orig letters in display order]}
    option_orders = db.Column(db.JSON)
    question_ids = db.Column(db.JSON, nullable=False)
    status = db.Column(db.String(20), default='in_progress', index=True)  # in_progress | submitted | malpractice
    result_id = db.Column(db.Integer, db.ForeignKey('results.id'))
    violation_count = db.Column(db.Integer, default=0)
    termination_reason = db.Column(db.String(300))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    started_at = db.Column(db.DateTime, default=datetime.utcnow)
    submitted_at = db.Column(db.DateTime)


class UserAttemptedQuestion(db.Model):
    """Questions a user has already been presented in a submitted quiz.

    One row per (student, question) - persists across logins/devices in the
    database (never localStorage) and is used to exclude seen questions from
    every future attempt.
    """
    __tablename__ = 'user_attempted_questions'
    __table_args__ = (db.UniqueConstraint('student_id', 'question_id', name='uq_user_attempted_question'),)
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    question_id = db.Column(db.Integer, db.ForeignKey('questions.id'), nullable=False, index=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'))
    result_id = db.Column(db.Integer, db.ForeignKey('results.id'))
    attempted_at = db.Column(db.DateTime, default=datetime.utcnow)


class CodeProblem(db.Model):
    """CodeArena problem bank. Samples are visible; hidden tests stay server-side."""
    __tablename__ = 'code_problems'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    slug = db.Column(db.String(100), unique=True, nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    topic = db.Column(db.String(100), nullable=False, index=True)
    difficulty = db.Column(db.String(20), nullable=False, index=True)
    description = db.Column(db.Text, nullable=False)
    input_format = db.Column(db.Text, nullable=False)
    output_format = db.Column(db.Text, nullable=False)
    constraints = db.Column(db.Text)
    samples = db.Column(db.JSON, nullable=False, default=list)
    hidden_tests = db.Column(db.JSON, nullable=False, default=list)
    # Category collection (Python/Java/JavaScript/HTML & CSS/DSA), kind is
    # 'code' (stdin/stdout judged) or 'web' (HTML preview + static checks).
    category = db.Column(db.String(60), default='Data Structures & Algorithms', index=True)
    kind = db.Column(db.String(20), default='code')
    hints = db.Column(db.Text)
    checks = db.Column(db.JSON, default=list)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self, include_hidden=False):
        data = {
            'id': self.id,
            'slug': self.slug,
            'title': self.title,
            'topic': self.topic,
            'difficulty': self.difficulty,
            'category': self.category or 'Data Structures & Algorithms',
            'kind': self.kind or 'code',
            'hints': self.hints or '',
            'description': self.description,
            'input_format': self.input_format,
            'output_format': self.output_format,
            'constraints': self.constraints,
            'samples': self.samples or [],
        }
        if include_hidden:
            data['hidden_tests'] = self.hidden_tests or []
        return data


class CodeSolvedProblem(db.Model):
    """One row per (student, problem) - solves are never double-counted."""
    __tablename__ = 'code_solved_problems'
    __table_args__ = (db.UniqueConstraint('student_id', 'problem_id', name='uq_code_solved_problem'),)
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    problem_id = db.Column(db.Integer, db.ForeignKey('code_problems.id'), nullable=False, index=True)
    language = db.Column(db.String(30))
    solved_at = db.Column(db.DateTime, default=datetime.utcnow)


class CodeSubmission(db.Model):
    """Every judged submission (for accuracy statistics and history)."""
    __tablename__ = 'code_submissions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    problem_id = db.Column(db.Integer, db.ForeignKey('code_problems.id'), nullable=False, index=True)
    language = db.Column(db.String(30), nullable=False)
    status = db.Column(db.String(20), nullable=False)  # passed | failed | error
    passed_count = db.Column(db.Integer, default=0)
    total_count = db.Column(db.Integer, default=0)
    time_ms = db.Column(db.Integer, default=0)
    # Malpractice-invalidated submissions keep their evaluation results for
    # review but never count as solved or in accuracy statistics.
    is_malpractice = db.Column(db.Boolean, default=False)
    violation_count = db.Column(db.Integer, default=0)
    malpractice_reason = db.Column(db.String(300))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class CodeAssessment(db.Model):
    """One CodeArena V2 assessment session (created on Start Coding).

    Mirrors the QuizAttempt lifecycle: in_progress while the student is in
    the locked full-screen assessment, then submitted or malpractice.
    The violation count lives here server-side so refresh cannot reset it.
    """
    __tablename__ = 'code_assessments'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    problem_id = db.Column(db.Integer, db.ForeignKey('code_problems.id'), nullable=False, index=True)
    status = db.Column(db.String(20), default='in_progress', index=True)  # in_progress | submitted | malpractice
    violation_count = db.Column(db.Integer, default=0)
    termination_reason = db.Column(db.String(300))
    submission_id = db.Column(db.Integer, db.ForeignKey('code_submissions.id'))
    started_at = db.Column(db.DateTime, default=datetime.utcnow)
    submitted_at = db.Column(db.DateTime)


class CodeMalpracticeEvent(db.Model):
    """One recorded malpractice event during a CodeArena assessment."""
    __tablename__ = 'code_malpractice_events'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    assessment_id = db.Column(db.Integer, db.ForeignKey('code_assessments.id'), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    problem_id = db.Column(db.Integer, db.ForeignKey('code_problems.id'), index=True)
    event_type = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'assessment_id': self.assessment_id,
            'event_type': self.event_type,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class MalpracticeEvent(db.Model):
    """One recorded malpractice event (tab switch, fullscreen exit, etc.)."""
    __tablename__ = 'malpractice_events'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    attempt_id = db.Column(db.Integer, db.ForeignKey('quiz_attempts.id'), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'), index=True)
    event_type = db.Column(db.String(50), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'attempt_id': self.attempt_id,
            'student_id': self.student_id,
            'quiz_id': self.quiz_id,
            'event_type': self.event_type,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class QuizHistory(db.Model):
    __tablename__ = 'quiz_history'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    quiz_id = db.Column(db.Integer, db.ForeignKey('quizzes.id'))
    score = db.Column(db.Float)
    difficulty = db.Column(db.String(20))
    topic = db.Column(db.String(100))
    time_spent = db.Column(db.Float)
    is_adaptive = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

class StudyPlan(db.Model):
    __tablename__ = 'study_plans'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    plan = db.Column(db.JSON, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)


class ResumeRecord(db.Model):
    __tablename__ = 'studyverse_resumes'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    template = db.Column(db.String(50), default='modern')
    data = db.Column(db.JSON, nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class TranslationHistory(db.Model):
    __tablename__ = 'translation_history'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    source_text = db.Column(db.Text, nullable=False)
    translated_text = db.Column(db.Text, nullable=False)
    source_lang = db.Column(db.String(20), nullable=False)
    target_lang = db.Column(db.String(20), nullable=False)
    translation_type = db.Column(db.String(50), default='manual')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'source_text': self.source_text,
            'translated_text': self.translated_text,
            'source_lang': self.source_lang,
            'target_lang': self.target_lang,
            'translation_type': self.translation_type,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class CommunicationCoachHistory(db.Model):
    __tablename__ = 'communication_coach_history'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    type = db.Column(db.String(50), nullable=False)
    title = db.Column(db.String(300))
    transcript = db.Column(db.Text)
    result = db.Column(db.JSON)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'type': self.type,
            'title': self.title,
            'transcript': self.transcript,
            'result': self.result,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class VideoHistory(db.Model):
    __tablename__ = 'video_history'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    video_id = db.Column(db.String(100), nullable=False)
    title = db.Column(db.String(300), nullable=False)
    channel_name = db.Column(db.String(200))
    thumbnail = db.Column(db.String(500))
    category = db.Column(db.String(100))
    watched_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'video_id': self.video_id,
            'title': self.title,
            'channel_name': self.channel_name,
            'thumbnail': self.thumbnail,
            'category': self.category,
            'watched_at': self.watched_at.isoformat() if self.watched_at else None,
        }


class WatchLater(db.Model):
    __tablename__ = 'watch_later'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    video_id = db.Column(db.String(100), nullable=False)
    title = db.Column(db.String(300), nullable=False)
    channel_name = db.Column(db.String(200))
    thumbnail = db.Column(db.String(500))
    category = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'video_id': self.video_id,
            'title': self.title,
            'channel_name': self.channel_name,
            'thumbnail': self.thumbnail,
            'category': self.category,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class FavoriteVideo(db.Model):
    __tablename__ = 'favorite_videos'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    video_id = db.Column(db.String(100), nullable=False)
    title = db.Column(db.String(300), nullable=False)
    channel_name = db.Column(db.String(200))
    thumbnail = db.Column(db.String(500))
    category = db.Column(db.String(100))
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'video_id': self.video_id,
            'title': self.title,
            'channel_name': self.channel_name,
            'thumbnail': self.thumbnail,
            'category': self.category,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class SearchHistory(db.Model):
    __tablename__ = 'search_history'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False)
    query = db.Column(db.String(300), nullable=False)
    searched_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            'id': self.id,
            'query': self.query,
            'searched_at': self.searched_at.isoformat() if self.searched_at else None,
        }


# ---------------- College Assessment System (multi-tenant) ----------------

# Standard department list used when a college has no configured list yet
# (overridable per college via College.departments).
DEFAULT_DEPARTMENTS = ['CSE', 'AIDS', 'ECE', 'MECH', 'CSBS', 'IT', 'EEE']

# Department alias mapping: normalized alias -> canonical department code.
# Students registered with free-text departments (e.g. the full name)
# must match assessments created with the code (e.g. CSBS) and vice versa.
DEPARTMENT_ALIASES = {
    'csbs': 'CSBS',
    'computer science and business systems': 'CSBS',
    'computer science and business system': 'CSBS',
    'cse': 'CSE',
    'computer science': 'CSE',
    'computer science and engineering': 'CSE',
    'computer science engineering': 'CSE',
    'aids': 'AIDS',
    'artificial intelligence and data science': 'AIDS',
    'artificial intelligence and data sciences': 'AIDS',
    'ai and data science': 'AIDS',
    'ai and ds': 'AIDS',
    'artificial intelligence': 'AIDS',
    'ece': 'ECE',
    'electronics and communication engineering': 'ECE',
    'electronics and communications engineering': 'ECE',
    'electronics communication engineering': 'ECE',
    'mech': 'MECH',
    'mechanical engineering': 'MECH',
    'mechanical': 'MECH',
    'it': 'IT',
    'information technology': 'IT',
    'information technologies': 'IT',
    'eee': 'EEE',
    'electrical and electronics engineering': 'EEE',
    'electrical electronics engineering': 'EEE',
    'electrical and electronic engineering': 'EEE',
}


def _dept_norm_key(value):
    import re as _re
    s = str(value or '').strip().lower().replace('&', ' and ')
    s = _re.sub(r'[^a-z0-9]+', ' ', s)
    return ' '.join(s.split())


def department_key(value):
    """Canonical comparison key for a department value ('' when blank)."""
    k = _dept_norm_key(value)
    if not k:
        return ''
    return DEPARTMENT_ALIASES.get(k, k)


def canonical_department(value):
    """Canonical display/stored form: the code for known aliases, else the
    trimmed original value ('' when blank)."""
    v = str(value or '').strip()
    if not v:
        return ''
    return DEPARTMENT_ALIASES.get(_dept_norm_key(v), v)


class College(db.Model):
    __tablename__ = 'colleges'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(200), nullable=False)
    code = db.Column(db.String(50), unique=True)
    departments = db.Column(db.JSON, default=list)  # configured department names for this college
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {'id': self.id, 'name': self.name, 'code': self.code,
                'departments': self.departments or [],
                'created_at': self.created_at.isoformat() if self.created_at else None}


class CollegeQuestion(db.Model):
    """College-owned MCQ-style question (aptitude/logical/verbal/technical)."""
    __tablename__ = 'college_questions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    college_id = db.Column(db.Integer, db.ForeignKey('colleges.id'), nullable=False, index=True)
    created_by = db.Column(db.Integer, db.ForeignKey('admin.id'))
    qtype = db.Column(db.String(30), default='mcq')  # mcq|aptitude|logical|verbal|technical
    subject = db.Column(db.String(100), default='')
    topic = db.Column(db.String(100), default='')
    difficulty = db.Column(db.String(20), default='Easy')
    question_text = db.Column(db.Text, nullable=False)
    option_a = db.Column(db.Text, nullable=False)
    option_b = db.Column(db.Text, nullable=False)
    option_c = db.Column(db.Text, nullable=False)
    option_d = db.Column(db.Text, nullable=False)
    correct_option = db.Column(db.String(1), nullable=False)  # A-D
    explanation = db.Column(db.Text)
    # Primary assessment this question was added for (Question Bank workflow);
    # the join table CollegeAssessmentQuestion remains the student's source.
    assessment_id = db.Column(db.Integer, db.ForeignKey('college_assessments.id'), index=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self, include_answer=True):
        data = {
            'id': self.id, 'college_id': self.college_id, 'created_by': self.created_by,
            'qtype': self.qtype, 'subject': self.subject, 'topic': self.topic,
            'difficulty': self.difficulty, 'question_text': self.question_text,
            'option_a': self.option_a, 'option_b': self.option_b,
            'option_c': self.option_c, 'option_d': self.option_d,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'assessment_id': self.assessment_id,
        }
        if include_answer:
            data['correct_option'] = self.correct_option
            data['explanation'] = self.explanation
        return data


class CollegeProgrammingQuestion(db.Model):
    """College-owned programming question judged with the CodeArena executor."""
    __tablename__ = 'college_programming_questions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    college_id = db.Column(db.Integer, db.ForeignKey('colleges.id'), nullable=False, index=True)
    created_by = db.Column(db.Integer, db.ForeignKey('admin.id'))
    subject = db.Column(db.String(100), default='')
    topic = db.Column(db.String(100), default='')
    difficulty = db.Column(db.String(20), default='Easy')
    title = db.Column(db.String(300), nullable=False)
    description = db.Column(db.Text, nullable=False)
    input_format = db.Column(db.Text, default='')
    output_format = db.Column(db.Text, default='')
    constraints = db.Column(db.Text)
    sample_input = db.Column(db.Text)
    sample_output = db.Column(db.Text)
    language = db.Column(db.String(30), default='')
    time_limit = db.Column(db.Integer)  # minutes, optional
    test_cases = db.Column(db.JSON, default=list)  # [{input, output, hidden}]
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self, include_tests=True):
        data = {
            'id': self.id, 'college_id': self.college_id, 'created_by': self.created_by,
            'subject': self.subject, 'topic': self.topic, 'difficulty': self.difficulty,
            'title': self.title, 'description': self.description,
            'input_format': self.input_format, 'output_format': self.output_format,
            'constraints': self.constraints, 'sample_input': self.sample_input,
            'sample_output': self.sample_output,
            'language': self.language or '',
            'time_limit': self.time_limit,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }
        if include_tests:
            data['test_cases'] = self.test_cases or []
        return data


class CollegeAssessment(db.Model):
    __tablename__ = 'college_assessments'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    college_id = db.Column(db.Integer, db.ForeignKey('colleges.id'), nullable=False, index=True)
    created_by = db.Column(db.Integer, db.ForeignKey('admin.id'))
    name = db.Column(db.String(300), nullable=False)
    subject = db.Column(db.String(100), default='')
    question_type = db.Column(db.String(20), default='mcq')  # mcq | programming
    department = db.Column(db.String(100), default='')  # legacy/display: first selected dept name or blank=all
    department_ids = db.Column(db.JSON, default=list)  # selected department IDs (1-based college list indexes); []=all
    year = db.Column(db.String(20), default='')
    section = db.Column(db.String(20), default='')
    duration_minutes = db.Column(db.Integer, default=60)
    total_marks = db.Column(db.Float, default=0)
    passing_marks = db.Column(db.Float, default=0)
    start_at = db.Column(db.DateTime)
    end_at = db.Column(db.DateTime)
    result_visible = db.Column(db.Boolean, default=True)
    # 'published' assessments are visible to assigned students; 'draft' are not.
    status = db.Column(db.String(20), default='published', index=True)
    # Explicit per-student assignment (in addition to dept/year/section targeting)
    assigned_student_ids = db.Column(db.JSON, default=list)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def _department_names(self):
        # Display names for selected department IDs, resolved against the
        # college's department list; falls back to the legacy single value.
        ids = self.department_ids or []
        if not ids:
            return [self.department] if str(self.department or '').strip() else []
        college = College.query.get(self.college_id) if self.college_id else None
        depts = []
        if college is not None:
            raw = [str(d).strip() for d in (college.departments or []) if str(d).strip()]
            depts = raw + [d for d in DEFAULT_DEPARTMENTS if d not in raw]
        names = []
        for did in ids:
            try:
                idx = int(did) - 1
            except (TypeError, ValueError):
                continue
            if 0 <= idx < len(depts):
                names.append(depts[idx])
        return names or ([self.department] if str(self.department or '').strip() else [])

    def to_dict(self):
        return {
            'id': self.id, 'college_id': self.college_id, 'created_by': self.created_by,
            'name': self.name, 'subject': self.subject, 'question_type': self.question_type or 'mcq',
            'department': self.department,
            'department_ids': self.department_ids or [],
            'department_names': self._department_names(),
            'year': self.year, 'section': self.section,
            'duration_minutes': self.duration_minutes, 'total_marks': self.total_marks,
            'passing_marks': self.passing_marks,
            'start_at': self.start_at.isoformat() if self.start_at else None,
            'end_at': self.end_at.isoformat() if self.end_at else None,
            'result_visible': bool(self.result_visible),
            'status': self.status or 'published',
            'assigned_student_ids': self.assigned_student_ids or [],
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


class CollegeAssessmentQuestion(db.Model):
    __tablename__ = 'college_assessment_questions'
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    assessment_id = db.Column(db.Integer, db.ForeignKey('college_assessments.id'), nullable=False, index=True)
    kind = db.Column(db.String(20), nullable=False)  # mcq | programming
    question_id = db.Column(db.Integer, nullable=False)
    marks = db.Column(db.Float, default=1)

    def to_dict(self):
        return {'id': self.id, 'assessment_id': self.assessment_id, 'kind': self.kind,
                'question_id': self.question_id, 'marks': self.marks}


class CollegeAssessmentAttempt(db.Model):
    """Server-anchored exam start time per student+assessment.

    Created when the student starts the assessment; the countdown is
    computed from this timestamp so refreshing the page cannot extend
    the teacher-configured duration.
    """
    __tablename__ = 'college_assessment_attempts'
    __table_args__ = (db.UniqueConstraint('assessment_id', 'student_id', name='uq_college_attempt'),)
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    assessment_id = db.Column(db.Integer, db.ForeignKey('college_assessments.id'), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    started_at = db.Column(db.DateTime, default=datetime.utcnow)
    # Malpractice tracking (mirrors CodeArena): count survives refresh/
    # reopen; the 3rd violation disqualifies the attempt permanently.
    violation_count = db.Column(db.Integer, default=0)
    is_disqualified = db.Column(db.Boolean, default=False)
    termination_reason = db.Column(db.String(300))
    violation_details = db.Column(db.JSON, default=list)  # [{event_type, at}]


class CollegeAssessmentSubmission(db.Model):
    __tablename__ = 'college_assessment_submissions'
    __table_args__ = (db.UniqueConstraint('assessment_id', 'student_id', name='uq_college_submission'),)
    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    assessment_id = db.Column(db.Integer, db.ForeignKey('college_assessments.id'), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey('students.id'), nullable=False, index=True)
    answers = db.Column(db.JSON, default=dict)  # {str(question_id): 'A'..'D'}
    code_answers = db.Column(db.JSON, default=dict)  # {str(question_id): {language, code, results}}
    score = db.Column(db.Float, default=0)
    total_marks = db.Column(db.Float, default=0)
    passed = db.Column(db.Boolean, default=False)
    submitted_at = db.Column(db.DateTime, default=datetime.utcnow)
