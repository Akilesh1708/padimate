from flask import Blueprint, request, jsonify, current_app
from models import db, Student, Admin
import jwt
from config import Config
from datetime import datetime, timedelta
import hashlib
import os
import re
import secrets

auth_bp = Blueprint('auth', __name__)


def generate_token(user_id, role='student', expires_seconds=None):
    seconds = expires_seconds if expires_seconds is not None else Config.JWT_ACCESS_TOKEN_EXPIRES
    payload = {
        'user_id': user_id,
        'role': role,
        'exp': datetime.utcnow() + timedelta(seconds=seconds)
    }
    return jwt.encode(payload, Config.JWT_SECRET_KEY, algorithm='HS256')


def _normalize_email(email):
    return (email or '').strip().lower()


def _hash_token(token):
    return hashlib.sha256(token.encode('utf-8')).hexdigest()

def validate_email(email):
    pattern = r'^[\w\.-]+@[\w\.-]+\.\w+$'
    return re.match(pattern, email) is not None

@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    # Preferred: separate first/last names. Legacy clients may send 'name'.
    first_name = (data.get('first_name') or '').strip()
    last_name = (data.get('last_name') or '').strip()
    full_name = (data.get('name') or '').strip()
    if first_name or last_name:
        full_name = f"{first_name} {last_name}".strip()
    email = _normalize_email(data.get('email', ''))
    phone_number = (data.get('phone_number') or '').strip()
    password = data.get('password', '') or ''

    if not full_name or not email or not password:
        return jsonify({'error': 'First name, last name, email and password are required'}), 400

    if not validate_email(email):
        return jsonify({'error': 'Invalid email format'}), 400

    if len(password) < 8:
        return jsonify({'error': 'Password must be at least 8 characters'}), 400

    existing = Student.query.filter_by(email=email).first()
    if existing:
        return jsonify({'error': 'Email already registered'}), 409  # frontend adds Sign In / reset-password guidance

    # College + department are REQUIRED at registration (no defaults):
    # the student-facing form starts empty and the user must pick their
    # actual college, then a department belonging to that college. The
    # saved registration department is the source of truth for
    # assessment visibility; name snapshots are kept for display.
    college_id = data.get('college_id') or None
    if not college_id:
        return jsonify({'error': 'Please select your college'}), 400
    try:
        college_id = int(college_id)
    except (TypeError, ValueError):
        return jsonify({'error': 'Invalid college selected'}), 400
    from models import College, DEFAULT_DEPARTMENTS, canonical_department, department_key
    college = College.query.get(college_id)
    if not college:
        return jsonify({'error': 'Selected college not found'}), 400

    department_raw = (data.get('department') or '').strip()
    if not department_raw:
        return jsonify({'error': 'Please select your department'}), 400
    configured = [str(d).strip() for d in (college.departments or []) if str(d).strip()]
    known = configured + [d for d in DEFAULT_DEPARTMENTS if d not in configured]
    wanted_key = department_key(department_raw)
    match = next((d for d in known if department_key(d) == wanted_key), None)
    if not match:
        # Accept a known alias (e.g. full name) only via its canonical code.
        canon = canonical_department(department_raw)
        match = next((d for d in known if department_key(d) == department_key(canon)), None)
    if not match:
        return jsonify({'error': 'Invalid department for selected college'}), 400
    department_value = canonical_department(match) or match

    # Roll/Register Number: REQUIRED uppercase letters+digits (letters are
    # normalised to uppercase); unique within the same college only.
    import re as _re
    # Studying year: REQUIRED (Year 1-4 dropdown); stored canonically.
    _y_digits = _re.findall(r'\d+', str(data.get('year') or ''))
    _y_num = int(_y_digits[0]) if _y_digits else None
    if _y_num is None or not (1 <= _y_num <= 4):
        return jsonify({'error': 'Please select your year (Year 1, Year 2, Year 3 or Year 4)'}), 400
    year_value = f'Year {_y_num}'

    # Section: REQUIRED (A/B/C dropdown); stored uppercase.
    section_value = (data.get('section') or '').strip().upper()
    if section_value not in ('A', 'B', 'C'):
        return jsonify({'error': 'Please select your section (Section A, B or C)'}), 400

    register_number = (data.get('register_number') or data.get('roll_number') or '').strip().upper()
    if not register_number:
        return jsonify({'error': 'Please enter your roll number / register number'}), 400
    if len(register_number) < 3 or len(register_number) > 50 or not _re.fullmatch(r'[A-Z0-9]+', register_number):
        return jsonify({'error': 'Roll number must be 3-50 characters using only uppercase letters and numbers'}), 400
    dup = Student.query.filter(
        Student.college_id == college_id,
        db.func.upper(db.func.trim(Student.register_number)) == register_number).first()
    if dup:
        return jsonify({'error': 'This register number is already registered in your college. '
                                  'Please check the number or sign in if this is your account.'}), 409
    department_id = known.index(match) + 1

    student = Student(
        name=full_name, email=email, phone_number=phone_number,
        college_id=college_id,
        college_name=college.name,
        department=department_value,
        department_name=department_value,
        department_id=department_id,
        register_number=register_number,
        year=year_value,
        section=section_value,
    )
    student.set_password(password)  # bcrypt-hashed, never stored in plain text
    db.session.add(student)
    db.session.commit()

    return jsonify({
        'message': 'Registration successful. Please sign in.',
        'student': {'id': student.id, 'name': student.name, 'email': student.email,
                    'college_id': student.college_id, 'college_name': student.college_name,
                    'department': student.department, 'department_name': student.department_name,
                    'department_id': student.department_id,
                    'register_number': student.register_number,
                    'year': student.year,
                    'section': student.section},
    }), 201

@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    email = _normalize_email(data.get('email', ''))
    password = data.get('password', '') or ''

    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400

    # Real accounts only: no hardcoded/default credentials, no auto-creation.
    student = Student.query.filter_by(email=email).first()
    if not student or not student.check_password(password):
        return jsonify({'error': 'Invalid email or password'}), 401

    student.last_login = datetime.utcnow()
    db.session.commit()
    # Remember-me: 30-day token; otherwise the configured default (1 day).
    expires = 30 * 24 * 3600 if data.get('remember_me') else None
    token = generate_token(student.id, 'student', expires_seconds=expires)
    return jsonify({
        'message': 'Login successful',
        'token': token,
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
            'year': student.year,
            'section': student.section,
        }
    }), 200


def _otp_hash(otp):
    return _hash_token(str(otp).strip())


def _send_reset_mail(student, otp, reset_link):
    """Send the OTP mail via Resend (HTTPS), falling back to SMTP.
    Returns True when a provider accepted the message."""
    subject = 'Your PADIMATE password reset OTP'
    text = (f"Hello {student.name},\n\n"
            f"Your PADIMATE password reset code (OTP) is:\n\n"
            f"    {otp}\n\n"
            f"Enter this 6-digit code on the password reset page within 10 minutes "
            f"to set a new password.\n\n"
            f"If the link method works better for you, open:\n{reset_link}\n\n"
            f"If you did not request this, ignore this email.")
    resend_key = os.getenv('RESEND_API_KEY', '')
    if resend_key:
        try:
            import requests as _requests
            resp = _requests.post(
                'https://api.resend.com/emails',
                headers={'Authorization': f'Bearer {resend_key}', 'Content-Type': 'application/json'},
                json={'from': os.getenv('MAIL_FROM', 'onboarding@resend.dev'),
                      'to': [student.email], 'subject': subject, 'text': text}, timeout=25)
            if resp.status_code in (200, 201):
                return True
            print(f'[auth] resend failed for {student.email}: HTTP {resp.status_code} {resp.text[:200]}', flush=True)
        except Exception as exc:
            print(f'[auth] resend failed for {student.email}: {exc}', flush=True)
    smtp_host = os.getenv('SMTP_HOST', '')
    if smtp_host:
        try:
            import smtplib
            from email.message import EmailMessage
            smtp_port = int(os.getenv('SMTP_PORT', '587'))
            msg = EmailMessage()
            msg['Subject'] = subject
            msg['From'] = os.getenv('SMTP_FROM', 'no-reply@padimate.local')
            msg['To'] = student.email
            msg.set_content(text)
            smtp_user = os.getenv('SMTP_USERNAME', '')
            smtp_pass = os.getenv('SMTP_PASSWORD', '')
            if smtp_port == 465:
                with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=25) as server:
                    if smtp_user:
                        server.login(smtp_user, smtp_pass)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(smtp_host, smtp_port, timeout=25) as server:
                    server.ehlo()
                    server.starttls()
                    server.ehlo()
                    if smtp_user:
                        server.login(smtp_user, smtp_pass)
                    server.send_message(msg)
            return True
        except Exception as exc:
            print(f'[auth] reset email failed for {student.email}: {exc}', flush=True)
    return False


@auth_bp.route('/forgot-password', methods=['POST'])
def forgot_password():
    """Start a password reset: generates a 6-digit OTP (and keeps the
    classic reset link working), emails the OTP, and always returns the
    same generic message so account existence is not leaked."""
    data = request.get_json(silent=True) or {}
    email = _normalize_email(data.get('email', ''))
    generic = {'message': 'If an account exists for this email, a password reset OTP has been sent.'}
    if not email or not validate_email(email):
        return jsonify(generic), 200

    student = Student.query.filter_by(email=email).first()
    if not student:
        return jsonify(generic), 200

    token = secrets.token_urlsafe(32)
    otp = f"{secrets.randbelow(1000000):06d}"
    student.reset_token_hash = _hash_token(token)
    student.reset_expires_at = datetime.utcnow() + timedelta(hours=1)
    student.reset_otp_hash = _otp_hash(otp)
    student.reset_otp_expires_at = datetime.utcnow() + timedelta(minutes=10)
    student.reset_otp_attempts = 0
    db.session.commit()

    frontend_base = os.getenv('FRONTEND_BASE_URL', 'http://localhost:5173')
    reset_link = f"{frontend_base}/forgot-password?token={token}"
    mail_sent = _send_reset_mail(student, otp, reset_link)
    if not mail_sent:
        print(f'[auth] password reset OTP for {email}: {otp} (link: {reset_link})', flush=True)

    response = dict(generic)
    if current_app.debug and not mail_sent:
        response['dev_otp'] = otp
        response['dev_reset_token'] = token
    return jsonify(response), 200


@auth_bp.route('/reset-password', methods=['POST'])
def reset_password():
    """Reset with either the emailed 6-digit OTP (+ email) or the classic
    reset-link token. OTP is single-use, attempts are capped, token/OTP
    are cleared on success."""
    data = request.get_json(silent=True) or {}
    token = (data.get('token') or '').strip()
    otp = re.sub(r'\D', '', str(data.get('otp') or ''))
    email = _normalize_email(data.get('email', ''))
    password = data.get('password', '') or ''
    if not password:
        return jsonify({'error': 'New password is required'}), 400
    if len(password) < 8:
        return jsonify({'error': 'Password must be at least 8 characters'}), 400
    if not token and not otp:
        return jsonify({'error': 'OTP or reset token is required'}), 400

    student = None
    if otp and len(otp) == 6:
        if not email:
            return jsonify({'error': 'Email is required with the OTP'}), 400
        student = Student.query.filter_by(email=email).first()
        if (not student or not student.reset_otp_hash or not student.reset_otp_expires_at
                or student.reset_otp_expires_at < datetime.utcnow()):
            return jsonify({'error': 'Invalid or expired OTP. Please request a new code.'}), 400
        if (student.reset_otp_attempts or 0) >= 5:
            return jsonify({'error': 'Too many incorrect OTP attempts. Please request a new code.'}), 400
        if not secrets.compare_digest(student.reset_otp_hash, _otp_hash(otp)):
            student.reset_otp_attempts = (student.reset_otp_attempts or 0) + 1
            db.session.commit()
            return jsonify({'error': 'Incorrect OTP. Please check the code in your email and try again.'}), 400
    else:
        student = Student.query.filter_by(reset_token_hash=_hash_token(token)).first()
        if (not student or not student.reset_expires_at
                or student.reset_expires_at < datetime.utcnow()):
            return jsonify({'error': 'Invalid or expired reset token'}), 400

    student.set_password(password)
    student.reset_token_hash = None
    student.reset_expires_at = None
    student.reset_otp_hash = None
    student.reset_otp_expires_at = None
    student.reset_otp_attempts = 0
    db.session.commit()
    return jsonify({'message': 'Password reset successful. Please sign in.'}), 200

@auth_bp.route('/admin/login', methods=['POST'])
def admin_login():
    data = request.get_json()
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400

    admin = Admin.query.filter_by(email=email).first()
    if not admin or not admin.check_password(password):
        return jsonify({'error': 'Invalid email or password'}), 401

    # Legacy platform admins (role null/'superadmin') keep the 'admin'
    # token role so existing admin pages keep working; college-scoped
    # accounts carry their own role ('college_admin' | 'faculty').
    role = admin.role or 'superadmin'
    token_role = 'admin' if role in ('superadmin', 'admin') else role
    token = generate_token(admin.id, token_role)
    return jsonify({
        'message': 'Admin login successful',
        'token': token,
        'admin': {
            'id': admin.id,
            'username': admin.username,
            'email': admin.email,
            'role': role,
            'college_id': admin.college_id,
            'department': admin.department,
            'can_create_assessments': bool(admin.can_create_assessments),
        }
    }), 200
