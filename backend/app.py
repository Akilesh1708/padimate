from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from config import Config
from models import db, bcrypt, Admin, Student
import os
from dotenv import load_dotenv
from sqlalchemy import text
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env'), override=True)

def create_app():
    _base = os.path.dirname(os.path.abspath(__file__))
    app = Flask(__name__,
                instance_path=os.path.join(_base, 'instance'),
                static_folder=os.path.join(_base, '..', 'frontend', 'build'),
                static_url_path='')
    app.config.from_object(Config)

    CORS(app)
    db.init_app(app)
    bcrypt.init_app(app)

    from routes.auth import auth_bp
    from routes.student import student_bp
    from routes.admin import admin_bp
    from routes.quiz import quiz_bp
    from routes.report import report_bp
    from routes.studyverse import studyverse_bp
    from routes.communication_coach import communication_coach_bp
    from routes.codearena import codearena_bp
    from routes.college import college_bp

    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(student_bp, url_prefix='/api/student')
    app.register_blueprint(admin_bp, url_prefix='/api/admin')
    app.register_blueprint(quiz_bp, url_prefix='/api/quiz')
    app.register_blueprint(report_bp, url_prefix='/api/report')
    app.register_blueprint(studyverse_bp, url_prefix='/api/studyverse')
    app.register_blueprint(communication_coach_bp, url_prefix='/api/communication-coach')
    app.register_blueprint(codearena_bp, url_prefix='/api/codearena')
    app.register_blueprint(college_bp, url_prefix='/api/college')

    # Create any newly added tables (e.g. StudyVerse study plans) without
    # altering or removing existing tables/records.
    with app.app_context():
        db.create_all()
        # Additive column migration that must also run in production
        # (serverless imports never reach the __main__ block below).
        try:
            cols = {c['name'] for c in db.inspect(db.engine).get_columns('college_assessments')}
            if 'question_type' not in cols:
                db.session.execute(text(
                    "ALTER TABLE college_assessments ADD COLUMN question_type VARCHAR(20) DEFAULT 'mcq'"))
                db.session.commit()
            if 'department_ids' not in cols:
                db.session.execute(text(
                    "ALTER TABLE college_assessments ADD COLUMN department_ids JSON"))
                db.session.commit()
        except Exception:
            db.session.rollback()
        try:
            pcols = {c['name'] for c in db.inspect(db.engine).get_columns('college_programming_questions')}
            if 'language' not in pcols:
                db.session.execute(text(
                    "ALTER TABLE college_programming_questions ADD COLUMN language VARCHAR(30) DEFAULT ''"))
            if 'time_limit' not in pcols:
                db.session.execute(text(
                    "ALTER TABLE college_programming_questions ADD COLUMN time_limit INTEGER"))
            db.session.commit()
        except Exception:
            db.session.rollback()
        # Per-column migrations: one dialect-incompatible ALTER must not
        # roll back the others (Postgres rejects BOOLEAN DEFAULT 0).
        try:
            acols = {c['name'] for c in db.inspect(db.engine).get_columns('college_assessment_attempts')}
        except Exception:
            acols = set()
        for _col, _ddl in (
            ('violation_count', "ALTER TABLE college_assessment_attempts ADD COLUMN violation_count INTEGER DEFAULT 0"),
            ('is_disqualified', "ALTER TABLE college_assessment_attempts ADD COLUMN is_disqualified BOOLEAN DEFAULT FALSE"),
            ('termination_reason', "ALTER TABLE college_assessment_attempts ADD COLUMN termination_reason VARCHAR(300)"),
            ('violation_details', "ALTER TABLE college_assessment_attempts ADD COLUMN violation_details JSON"),
        ):
            if _col not in acols:
                try:
                    db.session.execute(text(_ddl))
                    db.session.commit()
                except Exception:
                    db.session.rollback()

        try:
            ccols = {c['name'] for c in db.inspect(db.engine).get_columns('colleges')}
            if 'departments' not in ccols:
                db.session.execute(text(
                    "ALTER TABLE colleges ADD COLUMN departments JSON"))
                db.session.commit()
                # Seed the standard department list only at column creation.
                from models import College as _College, DEFAULT_DEPARTMENTS as _DEF_DEPTS
                for _c in _College.query.all():
                    if not _c.departments:
                        _c.departments = list(_DEF_DEPTS)
                db.session.commit()
        except Exception:
            db.session.rollback()

        try:
            scols = {c['name'] for c in db.inspect(db.engine).get_columns('students')}
            for _col, _ddl in (
                ('college_name', "ALTER TABLE students ADD COLUMN college_name VARCHAR(200)"),
                ('department_name', "ALTER TABLE students ADD COLUMN department_name VARCHAR(100)"),
            ):
                if _col not in scols:
                    try:
                        db.session.execute(text(_ddl))
                        db.session.commit()
                    except Exception:
                        db.session.rollback()
            if 'register_number' not in scols:
                try:
                    db.session.execute(text(
                        "ALTER TABLE students ADD COLUMN register_number VARCHAR(50)"))
                    db.session.commit()
                except Exception:
                    db.session.rollback()
            if 'department_id' not in scols:
                try:
                    db.session.execute(text(
                        "ALTER TABLE students ADD COLUMN department_id INTEGER"))
                    db.session.commit()
                except Exception:
                    db.session.rollback()
            for _col, _ddl in (
                ('reset_otp_hash', "ALTER TABLE students ADD COLUMN reset_otp_hash VARCHAR(255)"),
                ('reset_otp_expires_at', "ALTER TABLE students ADD COLUMN reset_otp_expires_at TIMESTAMP"),
                ('reset_otp_attempts', "ALTER TABLE students ADD COLUMN reset_otp_attempts INTEGER DEFAULT 0"),
            ):
                if _col not in scols:
                    try:
                        db.session.execute(text(_ddl))
                        db.session.commit()
                    except Exception:
                        db.session.rollback()
            # Backfill department_id for students registered before the
            # column existed (derived from their saved department name).
            try:
                from routes.college import backfill_department_ids as _bf_dept
                _bf_dept()
            except Exception:
                db.session.rollback()
            # Backfill display snapshots for existing college students.
            try:
                from models import College as _College2, Student as _Student2
                for _s in _Student2.query.filter(_Student2.college_id.isnot(None)).all():
                    _c = _College2.query.get(_s.college_id)
                    if _c and not _s.college_name:
                        _s.college_name = _c.name
                    if _s.department and not _s.department_name:
                        _s.department_name = _s.department
                    if _c and _s.department and _s.department_id is None:
                        from models import department_key as _dk
                        _depts = [str(d).strip() for d in (_c.departments or []) if str(d).strip()]
                        _idx = next((i + 1 for i, d in enumerate(_depts)
                                     if _dk(d) == _dk(_s.department)), None)
                        if _idx:
                            _s.department_id = _idx
                db.session.commit()
            except Exception:
                db.session.rollback()
        except Exception:
            db.session.rollback()

        try:
            qcols = {c['name'] for c in db.inspect(db.engine).get_columns('quiz_attempts')}
            for _col, _ddl in (
                ('difficulty', "ALTER TABLE quiz_attempts ADD COLUMN difficulty VARCHAR(20)"),
                ('option_orders', "ALTER TABLE quiz_attempts ADD COLUMN option_orders JSON"),
            ):
                if _col not in qcols:
                    try:
                        db.session.execute(text(_ddl))
                        db.session.commit()
                    except Exception:
                        db.session.rollback()
        except Exception:
            db.session.rollback()

    @app.route('/api/health')
    def health_check():
        return jsonify({'status': 'healthy', 'message': 'PadiMate API is running'})

    @app.route('/', defaults={'path': ''})
    @app.route('/<path:path>')
    def serve_react(path):
        if path and os.path.exists(os.path.join(app.static_folder, path)):
            return send_from_directory(app.static_folder, path)
        return send_from_directory(app.static_folder, 'index.html')

    # Flask's built-in static route (static_url_path='') can claim page URLs
    # like /codearena and 404 instead of reaching serve_react. For GET page
    # routes (no file extension, not under /api) serve the SPA entry point;
    # genuine API 404s are untouched.
    @app.errorhandler(404)
    def spa_fallback(err):
        if (request.method == 'GET' and not request.path.startswith('/api/')
                and '.' not in os.path.basename(request.path)):
            index = os.path.join(app.static_folder, 'index.html')
            if os.path.isfile(index):
                return send_from_directory(app.static_folder, 'index.html')
        return err

    return app

app = create_app()

def add_column_if_not_exists(table, column_def):
    try:
        db.session.execute(text(f'ALTER TABLE {table} ADD COLUMN {column_def}'))
        db.session.commit()
    except Exception:
        pass

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        add_column_if_not_exists('students', 'last_login DATETIME')
        add_column_if_not_exists('students', 'phone_number VARCHAR(20)')
        add_column_if_not_exists('admin', 'email VARCHAR(100)')
        # Full-screen assessment / malpractice tracking columns
        add_column_if_not_exists('results', 'is_malpractice BOOLEAN DEFAULT 0')
        add_column_if_not_exists('results', 'malpractice_reason VARCHAR(300)')
        add_column_if_not_exists('results', 'violation_count INTEGER DEFAULT 0')
        add_column_if_not_exists('quiz_attempts', 'violation_count INTEGER DEFAULT 0')
        add_column_if_not_exists('quiz_attempts', 'termination_reason VARCHAR(300)')
        add_column_if_not_exists('quiz_attempts', 'created_at DATETIME')
        # AI Tutor projects grouping
        add_column_if_not_exists('chat_sessions', 'project_id INTEGER')
        # CodeArena categories / web problems / hints
        add_column_if_not_exists('code_problems', 'category VARCHAR(60)')
        add_column_if_not_exists('code_problems', 'kind VARCHAR(20)')
        add_column_if_not_exists('code_problems', 'hints TEXT')
        add_column_if_not_exists('code_problems', 'checks JSON')
        # CodeArena V2 malpractice outcome on submissions
        add_column_if_not_exists('code_submissions', 'is_malpractice BOOLEAN DEFAULT 0')
        add_column_if_not_exists('code_submissions', 'violation_count INTEGER DEFAULT 0')
        add_column_if_not_exists('code_submissions', 'malpractice_reason VARCHAR(300)')
        # Password-reset token storage (hashed) for student accounts
        add_column_if_not_exists('students', 'reset_token_hash VARCHAR(255)')
        add_column_if_not_exists('students', 'reset_expires_at DATETIME')
        # College Assessment multi-tenancy columns
        add_column_if_not_exists('students', 'college_id INTEGER')
        add_column_if_not_exists('students', 'department VARCHAR(100)')
        add_column_if_not_exists('students', 'year VARCHAR(20)')
        add_column_if_not_exists('students', 'section VARCHAR(20)')
        add_column_if_not_exists('admin', "role VARCHAR(20) DEFAULT 'superadmin'")
        add_column_if_not_exists('admin', 'college_id INTEGER')
        add_column_if_not_exists('admin', 'department VARCHAR(100)')
        add_column_if_not_exists('admin', 'can_create_assessments BOOLEAN DEFAULT 0')
        add_column_if_not_exists('college_assessments', "status VARCHAR(20) DEFAULT 'published'")
        add_column_if_not_exists('college_assessments', "question_type VARCHAR(20) DEFAULT 'mcq'")
        add_column_if_not_exists('college_assessments', 'assigned_student_ids JSON')
        add_column_if_not_exists('college_questions', 'assessment_id INTEGER')
        existing_admin = Admin.query.filter_by(username='admin').first()
        if existing_admin and not existing_admin.email:
            existing_admin.email = 'admin@padimate.com'
            db.session.commit()
            print('Default admin email set: admin@padimate.com')
        if not existing_admin:
            admin = Admin(username='admin', email='admin@padimate.com')
            admin.set_password('admin123')
            db.session.add(admin)
            print('Default admin created: admin / admin123')
        db.session.commit()
    import os
    app.run(debug=True, host='0.0.0.0', port=int(os.environ.get('PORT', 5000)))
