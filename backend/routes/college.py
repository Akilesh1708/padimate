"""College Admin Question Management and Assessment System.

Multi-tenant: every college-scoped row carries college_id and every
endpoint enforces it from the JWT role, so one college can never read
another college's questions, students, assessments or results.
Existing PADIMATE AI Practice (Quiz/CodeArena) is untouched.
"""
import csv
import io
import json
import os
import re
import tempfile
from datetime import datetime

import jwt
from flask import Blueprint, request, jsonify, send_file

from config import Config
from models import (db, Student, Admin, College, CollegeQuestion, DEFAULT_DEPARTMENTS,
                    department_key, canonical_department,
                    CollegeProgrammingQuestion, CollegeAssessment,
                    CollegeAssessmentQuestion, CollegeAssessmentSubmission,
                    CollegeAssessmentAttempt,
                    ChatSession, ChatMessage)
from routes.codearena import execute_code, normalize_output, LANGUAGES

college_bp = Blueprint('college', __name__)

QTYPES = {'mcq', 'aptitude', 'logical', 'verbal', 'technical'}
DIFFICULTIES = {'Easy', 'Medium', 'Hard'}
# Same malpractice policy as Code Arena / Quiz: violations 1-2 warn and the
# attempt continues; the 3rd violation disqualifies it permanently.
MAX_VIOLATIONS = 3
COLLEGE_VIOLATION_TYPES = {
    'tab_switch', 'window_switch', 'visibility_hidden', 'fullscreen_exit', 'page_leave',
}


def _error(message, status=400):
    return jsonify({'error': message}), status


def _decode_actor():
    """Return ('admin', Admin) | ('student', Student) | (None, None)."""
    auth = request.headers.get('Authorization', '')
    if not auth.lower().startswith('bearer '):
        return None, None
    try:
        payload = jwt.decode(auth[7:].strip(), Config.JWT_SECRET_KEY, algorithms=['HS256'])
    except Exception:
        return None, None
    role = payload.get('role')
    uid = payload.get('user_id')
    if role == 'student':
        student = Student.query.get(uid)
        return ('student', student) if student else (None, None)
    # 'admin' (legacy superadmin), 'college_admin', 'faculty' all live in Admin
    admin = Admin.query.get(uid)
    if admin:
        return ('admin', admin)
    return None, None


def _admin_role(admin):
    role = admin.role or 'superadmin'
    return 'superadmin' if role == 'admin' else role


def _require_admin(*roles):
    """Returns (admin, role, None) or (None, None, error_response)."""
    kind, actor = _decode_actor()
    if kind != 'admin':
        return None, None, _error('Admin login required', 401)
    role = _admin_role(actor)
    if roles and role not in roles:
        return None, None, _error('You do not have permission for this action', 403)
    return actor, role, None


def _scope_college_id(admin, role, requested=None):
    """Effective college filter: forced to the actor's own college unless
    the actor is the platform superadmin."""
    if role == 'superadmin':
        return requested
    return admin.college_id


def _parse_dt(value):
    if not value:
        return None
    text = str(value).strip()
    if text.endswith('Z'):
        text = text[:-1] + '+00:00'
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is not None:
        dt = dt.replace(tzinfo=None)
    return dt


def _norm(value):
    return ' '.join(str(value or '').strip().lower().split())


def _field_match(assessment_value, student_value):
    """Targeting match for year/section: blank assessment field matches
    everyone; a blank student field (not specified at registration) also
    matches, so an incomplete profile never silently hides an assessment.
    Otherwise compare normalized text, and for year-like values compare
    the digits (so 'Year 2', '2nd Year' and '2' all match)."""
    if not str(assessment_value or '').strip():
        return True
    if not str(student_value or '').strip():
        return True
    if _norm(assessment_value) == _norm(student_value):
        return True
    a_digits = re.findall(r'\d+', str(assessment_value or ''))
    s_digits = re.findall(r'\d+', str(student_value or ''))
    if a_digits and s_digits and a_digits == s_digits:
        return True
    return False


YEAR_OPTIONS = ('Year 1', 'Year 2', 'Year 3', 'Year 4')


def _normalize_year(value):
    """Canonical 'Year N' (1-4) or None. Accepts '2', 'Year 2', '2nd Year'."""
    digits = re.findall(r'\d+', str(value or ''))
    if not digits:
        return None
    try:
        n = int(digits[0])
    except (TypeError, ValueError):
        return None
    return f'Year {n}' if 1 <= n <= 4 else None


SECTION_OPTIONS = ('A', 'B', 'C')


def _normalize_section(value):
    """Canonical section letter (A/B/C) or '' when blank. Other legacy
    values are returned trimmed/uppercased so they still save/compare."""
    v = str(value or '').strip().upper()
    return v


def _valid_section(value):
    v = _normalize_section(value)
    return v == '' or v in SECTION_OPTIONS


def _section_match(assessment_value, student_value):
    """Strict section eligibility: blank assessment section = All Sections;
    otherwise the student's saved section must equal it exactly
    (case-insensitive A/B/C). A student with no saved section never
    matches a specific-section assessment."""
    a = _normalize_section(assessment_value)
    if not a:
        return True
    s = _normalize_section(student_value)
    return bool(s) and a == s


def _year_match(assessment_value, student_value):
    """Strict year eligibility: blank assessment year = All Years;
    otherwise the student's saved year must normalize to the same
    Year N (a student with no saved year never matches a specific year)."""
    if not str(assessment_value or '').strip():
        return True
    a = _normalize_year(assessment_value)
    s = _normalize_year(student_value)
    return bool(a) and a == s


def _dept_match(assessment_value, student_value):
    """Department targeting match via canonical alias keys: blank
    assessment department matches everyone in the college; a specific
    department matches only students whose department resolves to the
    same canonical code (CSBS == 'Computer Science and Business Systems',
    case/space/punctuation-insensitive). A blank student department
    never matches a specific-department assessment."""
    if not str(assessment_value or '').strip():
        return True
    a_key = department_key(assessment_value)
    s_key = department_key(student_value)
    return bool(a_key) and a_key == s_key


def _clean_departments(value):
    """Normalize a departments payload (list, or comma-separated string)
    into a de-duplicated list of non-empty names (max 50)."""
    if isinstance(value, str):
        value = value.split(',')
    out = []
    seen = set()
    for raw in (value or []):
        s = str(raw or '').strip()
        if not s or len(s) > 60:
            continue
        key = s.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(s)
    return out[:50]


def _college_departments(college):
    """Configured departments for a college, falling back to the standard
    list when the college has none configured yet."""
    if college is not None:
        cleaned = _clean_departments(getattr(college, 'departments', None))
        if cleaned:
            # Configured departments first; standard ones always remain
            # selectable (e.g. IT) even if a college configured a subset.
            return cleaned + [d for d in DEFAULT_DEPARTMENTS if d not in cleaned]
    return list(DEFAULT_DEPARTMENTS)


def _canonical_department(college, value, allow_existing=None):
    """Resolve a department value against the college's configured list.

    Returns (canonical_value, error). Blank means '' (all departments).
    allow_existing lets an update keep a legacy stored value unchanged.
    """
    v = str(value or '').strip()
    if not v:
        return '', None
    if allow_existing is not None and _norm(v) == _norm(allow_existing):
        return str(allow_existing).strip(), None
    for d in _college_departments(college):
        if _norm(d) == _norm(v):
            return d, None
    return None, 'Invalid department for this college'


def _resolve_department_selection(college, data):
    """Resolve multi-department selection for create/update.

    Accepts department_ids (preferred), departments/department names
    (legacy single value or list), or none (= All Departments).
    Returns (ids, display_name, error): ids are unique ints in college
    list order; display_name mirrors the first selection for the legacy
    `department` column ('' when All)."""
    depts_all = _college_departments(college)
    raw_ids = data.get('department_ids')
    ids = []
    if raw_ids is not None:
        if not isinstance(raw_ids, list):
            return None, None, 'department_ids must be a list'
        seen = set()
        for raw in raw_ids:
            try:
                did = int(raw)
            except (TypeError, ValueError):
                return None, None, 'Invalid department ID'
            if did < 1 or did > len(depts_all):
                return None, None, 'Invalid department for this college'
            if did not in seen:
                seen.add(did)
                ids.append(did)
    else:
        raw_names = data.get('departments', data.get('department'))
        if raw_names is None:
            return [], '', None
        if isinstance(raw_names, str):
            raw_names = [raw_names] if raw_names.strip() else []
        wanted = set()
        for raw in (raw_names or []):
            key = department_key(raw)
            if not key:
                continue
            match = next((i + 1 for i, d in enumerate(depts_all)
                          if department_key(d) == key), None)
            if match is None:
                return None, None, 'Invalid department for this college'
            wanted.add(match)
        ids = sorted(wanted)
    ids = sorted(set(ids))
    display = depts_all[ids[0] - 1] if ids else ''
    return ids, display, None


def _student_eligible_department(assessment, student):
    """Strict ID-based eligibility (no name-only matching at runtime):

    - Assessment has department_ids: eligible iff the student's saved
      department_id is one of them (and same college, checked by caller
      via _assigned_students / endpoint guards).
    - Legacy assessments without IDs: canonical name-key matching via
      _dept_match (blank = All Departments); preserved untouched so
      existing single-department records keep working.
    Students whose department_id is missing are backfilled from their
    saved department name at startup (see backfill_department_ids), so
    they still match by ID afterwards."""
    ids = assessment.department_ids or []
    if ids:
        if not student.department_id:
            return False
        try:
            return int(student.department_id) in [int(i) for i in ids]
        except (TypeError, ValueError):
            return False
    return _dept_match(assessment.department, student.department)


def backfill_department_ids():
    """One-time repair: fill students.department_id from the saved
    department name (canonical key) within their college's list.
    Idempotent; never overwrites an existing ID."""
    patched = 0
    colleges = {}
    for stu in Student.query.filter(Student.department_id.is_(None),
                                    Student.college_id.isnot(None),
                                    Student.department.isnot(None)).all():
        if stu.id not in colleges:
            colleges[stu.id] = _college_departments(College.query.get(stu.college_id))
        key = department_key(stu.department)
        if not key:
            continue
        match = next((i + 1 for i, d in enumerate(colleges[stu.id])
                      if department_key(d) == key), None)
        if match:
            stu.department_id = match
            patched += 1
    if patched:
        db.session.commit()
    return patched


def _assessment_items(assessment):
    return (CollegeAssessmentQuestion.query
            .filter_by(assessment_id=assessment.id)
            .order_by(CollegeAssessmentQuestion.id.asc()).all())


def _assigned_students(assessment):
    students = Student.query.filter_by(college_id=assessment.college_id).all()
    result = []
    explicit_ids = set()
    for raw_id in (assessment.assigned_student_ids or []):
        try:
            explicit_ids.add(int(raw_id))
        except (TypeError, ValueError):
            continue
    for s in students:
        if s.id in explicit_ids or (
                _student_eligible_department(assessment, s)
                and _year_match(assessment.year, s.year)
                and _section_match(assessment.section, s.section)):
            result.append(s)
    return result


def _validate_student_assignment(college_id, student_ids):
    """Validate explicit per-student assignment. Students with no college
    yet are linked to this college; students of another college are rejected.
    Returns (clean_ids, error_message)."""
    if student_ids is None:
        return [], None
    if not isinstance(student_ids, list):
        return None, 'student_ids must be a list'
    clean = []
    for raw in student_ids:
        try:
            sid = int(raw)
        except (TypeError, ValueError):
            return None, 'student_ids must contain valid student IDs'
        student = Student.query.get(sid)
        if not student:
            return None, f'Student {sid} not found'
        if student.college_id is not None and student.college_id != college_id:
            return None, f'Student {sid} belongs to another college'
        if student.college_id is None:
            student.college_id = college_id
        if sid not in clean:
            clean.append(sid)
    return clean, None


def _is_assigned(student, assessment):
    return any(s.id == student.id for s in _assigned_students(assessment))


def _validate_mcq_fields(data, partial=False):
    fields = {}
    for key in ('question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_option'):
        if key in data or not partial:
            fields[key] = str(data.get(key) or '').strip()
    if not partial:
        for key, val in fields.items():
            if not val:
                return None, f'{key} is required'
    if 'correct_option' in fields and fields['correct_option']:
        correct = fields['correct_option'].upper()
        # Accept the full option text as the answer too.
        if correct not in ('A', 'B', 'C', 'D'):
            opts = [fields.get('option_a', ''), fields.get('option_b', ''),
                    fields.get('option_c', ''), fields.get('option_d', '')]
            lowered = [str(o).strip().lower() for o in opts]
            if fields['correct_option'].lower() in lowered:
                correct = 'ABCD'[lowered.index(fields['correct_option'].lower())]
            else:
                return None, 'correct_option must be A, B, C or D'
        fields['correct_option'] = correct
    return fields, None


# ---------------- Colleges ----------------

@college_bp.route('/public-colleges', methods=['GET'])
def list_public_colleges():
    """Unauthenticated college list for the registration form dropdown
    (id/name/code only - no sensitive data)."""
    rows = College.query.order_by(College.name.asc()).all()
    return jsonify({'colleges': [{'id': c.id, 'name': c.name, 'code': c.code,
                                    'departments': _college_departments(c)} for c in rows]}), 200


@college_bp.route('/colleges', methods=['GET'])
def list_colleges():
    admin, role, err = _require_admin()
    if err:
        return err
    if role == 'superadmin':
        rows = College.query.order_by(College.created_at.desc()).all()
    else:
        rows = College.query.filter_by(id=admin.college_id).all()
    return jsonify({'colleges': [c.to_dict() for c in rows]}), 200


@college_bp.route('/colleges', methods=['POST'])
def create_college():
    admin, role, err = _require_admin('superadmin')
    if err:
        return err
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    code = (data.get('code') or '').strip()
    if not name:
        return _error('College name is required')
    if code and College.query.filter_by(code=code).first():
        return _error('College code already exists', 409)
    college = College(name=name, code=code or None,
                      departments=_clean_departments(data.get('departments')) or list(DEFAULT_DEPARTMENTS))
    db.session.add(college)
    db.session.commit()
    return jsonify(college.to_dict()), 201


@college_bp.route('/colleges/<int:college_id>', methods=['PUT'])
def update_college(college_id):
    admin, role, err = _require_admin()
    if err:
        return err
    if role != 'superadmin' and admin.college_id != college_id:
        return _error('You can only manage your own college', 403)
    college = College.query.get_or_404(college_id)
    data = request.get_json(silent=True) or {}
    if 'name' in data and str(data['name']).strip():
        college.name = str(data['name']).strip()
    if 'code' in data:
        code = str(data['code']).strip() or None
        if code and code != college.code and College.query.filter_by(code=code).first():
            return _error('College code already exists', 409)
        college.code = code
    if 'departments' in data:
        college.departments = _clean_departments(data.get('departments'))
    db.session.commit()
    return jsonify(college.to_dict()), 200


@college_bp.route('/colleges/<int:college_id>', methods=['DELETE'])
def delete_college(college_id):
    admin, role, err = _require_admin('superadmin')
    if err:
        return err
    college = College.query.get_or_404(college_id)
    assessment_ids = [a.id for a in CollegeAssessment.query.filter_by(college_id=college.id).all()]
    CollegeAssessmentSubmission.query.filter(
        CollegeAssessmentSubmission.assessment_id.in_(assessment_ids)).delete(synchronize_session=False)
    CollegeAssessmentQuestion.query.filter(
        CollegeAssessmentQuestion.assessment_id.in_(assessment_ids)).delete(synchronize_session=False)
    CollegeAssessment.query.filter_by(college_id=college.id).delete(synchronize_session=False)
    CollegeQuestion.query.filter_by(college_id=college.id).delete(synchronize_session=False)
    CollegeProgrammingQuestion.query.filter_by(college_id=college.id).delete(synchronize_session=False)
    Student.query.filter_by(college_id=college.id).update({'college_id': None})
    Admin.query.filter_by(college_id=college.id).update({'college_id': None})
    db.session.delete(college)
    db.session.commit()
    return jsonify({'success': True}), 200


# ---------------- College-aware accounts (faculty / college admins) ----------------

@college_bp.route('/admins', methods=['GET'])
def list_admins():
    admin, role, err = _require_admin()
    if err:
        return err
    requested = request.args.get('college_id', type=int)
    scope = _scope_college_id(admin, role, requested)
    q = Admin.query
    if scope:
        q = q.filter_by(college_id=scope)
    elif role != 'superadmin':
        q = q.filter_by(college_id=admin.college_id)
    rows = q.order_by(Admin.id.desc()).all()
    return jsonify({'admins': [{
        'id': a.id, 'username': a.username, 'email': a.email,
        'role': _admin_role(a), 'college_id': a.college_id,
        'department': a.department,
        'can_create_assessments': bool(a.can_create_assessments),
    } for a in rows]}), 200


@college_bp.route('/admins', methods=['POST'])
def create_admin_account():
    """Superadmin creates college admins/faculty; a college admin can
    create faculty only inside their own college."""
    admin, role, err = _require_admin()
    if err:
        return err
    data = request.get_json(silent=True) or {}
    new_role = (data.get('role') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    username = (data.get('username') or '').strip()
    if role == 'superadmin':
        if new_role not in ('college_admin', 'faculty', 'superadmin'):
            return _error('role must be college_admin, faculty or superadmin')
        college_id = data.get('college_id')
        if new_role != 'superadmin' and not college_id:
            return _error('college_id is required for college accounts')
    else:  # college_admin creating faculty in their own college
        if new_role == 'superadmin':
            return _error('Only the platform Super Admin can create super admins', 403)
        new_role = 'faculty'
        college_id = admin.college_id
    if not email or not password:
        return _error('Email and password are required')
    if len(password) < 8:
        return _error('Password must be at least 8 characters')
    if Admin.query.filter_by(email=email).first():
        return _error('Email already registered', 409)
    if not username:
        username = email.split('@')[0]
    if new_role != 'superadmin' and not College.query.get(college_id):
        return _error('College not found', 404)
    account = Admin(
        username=username, email=email,
        role=new_role, college_id=None if new_role == 'superadmin' else college_id,
        department=canonical_department(data.get('department')) or None,
        can_create_assessments=bool(data.get('can_create_assessments')),
    )
    account.set_password(password)
    db.session.add(account)
    db.session.commit()
    return jsonify({'id': account.id, 'email': account.email, 'role': new_role,
                    'college_id': account.college_id}), 201


# ---------------- Students (college-managed) ----------------

def _student_public(s):
    return {'id': s.id, 'name': s.name, 'email': s.email,
            'college_id': s.college_id, 'department': s.department,
            'year': s.year, 'section': s.section, 'phone_number': s.phone_number}


@college_bp.route('/students', methods=['GET'])
def list_college_students():
    admin, role, err = _require_admin()
    if err:
        return err
    requested = request.args.get('college_id', type=int)
    scope = _scope_college_id(admin, role, requested)
    q = Student.query
    if scope:
        q = q.filter_by(college_id=scope)
    elif role != 'superadmin':
        q = q.filter_by(college_id=admin.college_id)
    rows = q.order_by(Student.id.desc()).all()
    return jsonify({'students': [_student_public(s) for s in rows]}), 200


@college_bp.route('/students', methods=['POST'])
def create_college_student():
    admin, role, err = _require_admin('college_admin')
    if err:
        return err
    data = request.get_json(silent=True) or {}
    first_name = (data.get('first_name') or '').strip()
    last_name = (data.get('last_name') or '').strip()
    name = f"{first_name} {last_name}".strip() or (data.get('name') or '').strip()
    email = (data.get('email') or '').strip().lower()
    password = data.get('password') or ''
    if not name or not email or not password:
        return _error('Name, email and password are required')
    if len(password) < 8:
        return _error('Password must be at least 8 characters')
    if Student.query.filter_by(email=email).first():
        return _error('Email already registered', 409)
    student = Student(
        name=name, email=email,
        college_id=admin.college_id,
        department=canonical_department(data.get('department')) or None,
        year=(data.get('year') or '').strip() or None,
        section=(data.get('section') or '').strip() or None,
        phone_number=(data.get('phone_number') or '').strip() or None,
    )
    student.set_password(password)
    db.session.add(student)
    db.session.commit()
    return jsonify(_student_public(student)), 201


@college_bp.route('/students/search', methods=['GET'])
def search_unassigned_student():
    """Find an existing PADIMATE student account (not yet assigned to any
    college) by email, so a College Admin can link it to their college.
    Students already belonging to another college are never exposed."""
    admin, role, err = _require_admin('college_admin')
    if err:
        return err
    email = (request.args.get('email') or '').strip().lower()
    if not email:
        return _error('email query parameter is required')
    student = Student.query.filter_by(email=email).first()
    if not student or student.college_id is not None:
        return _error('No unassigned student found with this email', 404)
    return jsonify({'student': {'id': student.id, 'name': student.name, 'email': student.email}}), 200


@college_bp.route('/students/<int:student_id>/assign', methods=['PUT'])
def assign_existing_student(student_id):
    """Link an existing (unassigned) student account to the admin's college
    with department/year/section, so college assessments targeted at that
    student actually appear in their Assessment page. A student already
    belonging to another college can never be reassigned here."""
    admin, role, err = _require_admin('college_admin')
    if err:
        return err
    student = Student.query.get_or_404(student_id)
    if student.college_id is not None and student.college_id != admin.college_id:
        return _error('Student belongs to another college', 403)
    data = request.get_json(silent=True) or {}
    student.college_id = admin.college_id
    for field in ('department', 'year', 'section'):
        if field in data:
            setattr(student, field, str(data[field] or '').strip() or None)
    db.session.commit()
    return jsonify(_student_public(student)), 200


@college_bp.route('/students/<int:student_id>', methods=['PUT'])
def update_college_student(student_id):
    admin, role, err = _require_admin('college_admin', 'faculty')
    if err:
        return err
    student = Student.query.get_or_404(student_id)
    if role != 'superadmin' and student.college_id != admin.college_id:
        return _error('Student belongs to another college', 403)
    data = request.get_json(silent=True) or {}
    for field in ('name', 'department', 'year', 'section', 'phone_number'):
        if field in data:
            setattr(student, field, str(data[field]).strip() or None)
    db.session.commit()
    return jsonify(_student_public(student)), 200


@college_bp.route('/students/<int:student_id>', methods=['DELETE'])
def delete_college_student(student_id):
    admin, role, err = _require_admin('college_admin')
    if err:
        return err
    student = Student.query.get_or_404(student_id)
    if student.college_id != admin.college_id:
        return _error('Student belongs to another college', 403)
    CollegeAssessmentSubmission.query.filter_by(student_id=student.id).delete(synchronize_session=False)
    session_ids = [s.id for s in ChatSession.query.filter_by(student_id=student.id).all()]
    if session_ids:
        ChatMessage.query.filter(ChatMessage.session_id.in_(session_ids)).delete(synchronize_session=False)
        ChatSession.query.filter(ChatSession.id.in_(session_ids)).delete(synchronize_session=False)
    db.session.delete(student)
    db.session.commit()
    return jsonify({'success': True}), 200


# ---------------- MCQ question bank ----------------

@college_bp.route('/questions', methods=['GET'])
def list_questions():
    admin, role, err = _require_admin()
    if err:
        return err
    scope = _scope_college_id(admin, role, request.args.get('college_id', type=int))
    q = CollegeQuestion.query
    if scope:
        q = q.filter_by(college_id=scope)
    rows = q.order_by(CollegeQuestion.id.desc()).all()
    assessment_filter = request.args.get('assessment_id', type=int)
    if assessment_filter:
        linked_ids = {r[0] for r in db.session.query(CollegeAssessmentQuestion.question_id).filter_by(
            assessment_id=assessment_filter, kind='mcq').all()}
        rows = [r for r in rows if r.id in linked_ids or r.assessment_id == assessment_filter]
    for param, attr in (('subject', 'subject'), ('topic', 'topic'),
                        ('difficulty', 'difficulty'), ('qtype', 'qtype')):
        val = request.args.get(param)
        if val:
            rows = [r for r in rows if _norm(getattr(r, attr)) == _norm(val)]
    search = (request.args.get('q') or '').lower()
    if search:
        rows = [r for r in rows if search in (r.question_text or '').lower()]
    return jsonify({'questions': [r.to_dict() for r in rows]}), 200


@college_bp.route('/questions', methods=['POST'])
def create_question():
    admin, role, err = _require_admin()
    if err:
        return err
    data = request.get_json(silent=True) or {}
    fields, problem = _validate_mcq_fields(data)
    if problem:
        return _error(problem)
    college_id = _scope_college_id(admin, role, data.get('college_id'))
    if not college_id:
        return _error('college_id is required')
    qtype = (data.get('qtype') or 'mcq').strip().lower()
    if qtype not in QTYPES:
        return _error(f'qtype must be one of {sorted(QTYPES)}')
    # Required: every question must belong to an assessment created first
    # in the same college (Question Bank workflow enforcement).
    if not data.get('assessment_id'):
        return _error('assessment_id is required — create an assessment first to add questions', 400)
    try:
        assessment = CollegeAssessment.query.get(int(data['assessment_id']))
    except (TypeError, ValueError):
        assessment = None
    if not assessment or assessment.college_id != college_id:
        return _error('Selected assessment not found in this college', 404)
    if (assessment.question_type or 'mcq') != 'mcq':
        return _error('This assessment is a Programming assessment — use the Programming Question Bank', 400)
    question = CollegeQuestion(
        college_id=college_id, created_by=admin.id, qtype=qtype,
        subject=(data.get('subject') or '').strip(),
        topic=(data.get('topic') or '').strip(),
        difficulty=(data.get('difficulty') or 'Easy').strip() if (data.get('difficulty') or '').strip() in DIFFICULTIES else 'Easy',
        explanation=(data.get('explanation') or '').strip() or None,
        assessment_id=assessment.id if assessment else None,
        **fields)
    db.session.add(question)
    db.session.flush()
    if assessment:
        _link_question_to_assessment(question, assessment, data.get('marks', 1))
    db.session.commit()
    return jsonify(question.to_dict()), 201


def _own_question(admin, role, question_id):
    question = CollegeQuestion.query.get_or_404(question_id)
    if role != 'superadmin' and question.college_id != admin.college_id:
        return None, _error('Question belongs to another college', 403)
    return question, None


@college_bp.route('/questions/<int:question_id>', methods=['PUT'])
def update_question(question_id):
    admin, role, err = _require_admin()
    if err:
        return err
    question, scope_err = _own_question(admin, role, question_id)
    if scope_err:
        return scope_err
    data = request.get_json(silent=True) or {}
    fields, problem = _validate_mcq_fields(data, partial=True)
    if problem:
        return _error(problem)
    for key, val in fields.items():
        setattr(question, key, val)
    for key in ('subject', 'topic', 'explanation'):
        if key in data:
            setattr(question, key, str(data[key] or '').strip() or None)
    if 'difficulty' in data and str(data['difficulty']).strip() in DIFFICULTIES:
        question.difficulty = str(data['difficulty']).strip()
    if 'qtype' in data and str(data['qtype']).strip().lower() in QTYPES:
        question.qtype = str(data['qtype']).strip().lower()
    if 'assessment_id' in data:
        new_assessment_id = data.get('assessment_id') or None
        old_assessment_id = question.assessment_id
        new_assessment = None
        if new_assessment_id:
            try:
                new_assessment = CollegeAssessment.query.get(int(new_assessment_id))
            except (TypeError, ValueError):
                new_assessment = None
            if not new_assessment or new_assessment.college_id != question.college_id:
                return _error('Selected assessment not found in this college', 404)
        question.assessment_id = new_assessment.id if new_assessment else None
        db.session.flush()
        # Re-sync join rows to the (possibly changed) primary assessment.
        CollegeAssessmentQuestion.query.filter_by(kind='mcq', question_id=question.id).delete(synchronize_session=False)
        db.session.flush()
        if old_assessment_id and old_assessment_id != question.assessment_id:
            old_a = CollegeAssessment.query.get(old_assessment_id)
            if old_a:
                _recompute_total(old_a)
        if new_assessment:
            _link_question_to_assessment(question, new_assessment, data.get('marks', 1))
    db.session.commit()
    return jsonify(question.to_dict()), 200


@college_bp.route('/questions/<int:question_id>', methods=['DELETE'])
def delete_question(question_id):
    admin, role, err = _require_admin()
    if err:
        return err
    question, scope_err = _own_question(admin, role, question_id)
    if scope_err:
        return scope_err
    affected = [r[0] for r in db.session.query(CollegeAssessmentQuestion.assessment_id).filter_by(
        kind='mcq', question_id=question.id).all()]
    CollegeAssessmentQuestion.query.filter_by(
        kind='mcq', question_id=question.id).delete(synchronize_session=False)
    db.session.delete(question)
    db.session.flush()
    for aid in set(affected):
        a = CollegeAssessment.query.get(aid)
        if a:
            _recompute_total(a)
    db.session.commit()
    return jsonify({'success': True}), 200


MAX_UPLOAD_BYTES = 10 * 1024 * 1024


def _parse_uploaded_questions(upload):
    """Read a CSV/Excel upload into normalized question dicts.

    Returns (rows, error_message). Row dicts carry raw field values plus
    'row' (spreadsheet row number). Shared by the bulk-upload endpoint
    and the parse-only preview endpoint (which saves nothing).
    """
    if not upload or not upload.filename:
        return None, 'No file uploaded'
    filename = upload.filename.lower()
    if not filename.endswith(('.csv', '.xlsx', '.xls')):
        return None, 'Only CSV or Excel (.csv, .xlsx, .xls) files are supported'
    raw = upload.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        return None, 'File is too large (max 10 MB)'
    if not raw.strip():
        return None, 'Uploaded file is empty'
    rows = []
    try:
        if filename.endswith('.csv'):
            text = raw.decode('utf-8-sig', errors='replace')
            reader = csv.DictReader(io.StringIO(text))
            if not reader.fieldnames:
                return None, 'CSV file has no header row'
            rows = list(reader)
        else:
            from openpyxl import load_workbook
            wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
            ws = wb.active
            values = list(ws.iter_rows(values_only=True))
            if not values:
                return None, 'Spreadsheet is empty'
            headers = [str(h).strip() if h is not None else '' for h in values[0]]
            for row in values[1:]:
                rows.append({headers[i]: row[i] for i in range(min(len(headers), len(row)))})
    except Exception as exc:
        return None, f'Could not read this file: {exc}'

    normalized = []
    for idx, row in enumerate(rows, start=2):
        entry = {field: pick(row, keys) for field, keys in _QUESTION_ALIASES.items()}
        entry['row'] = idx
        entry['_raw'] = row
        normalized.append(entry)
    return normalized, None


_QUESTION_ALIASES = {
    'question_text': ('question', 'question_text', 'question text'),
    'option_a': ('option_a', 'option a', 'a', 'option1'),
    'option_b': ('option_b', 'option b', 'b', 'option2'),
    'option_c': ('option_c', 'option c', 'c', 'option3'),
    'option_d': ('option_d', 'option d', 'd', 'option4'),
    'correct_option': ('correct_answer', 'correct_option', 'correct answer', 'answer', 'correct'),
    'explanation': ('explanation', 'solution'),
    'difficulty': ('difficulty', 'level'),
    'subject': ('subject',),
    'topic': ('topic', 'chapter'),
    'qtype': ('type', 'qtype', 'question_type', 'question type'),
}


def pick(row, keys):
    lowered = {str(k).strip().lower(): v for k, v in row.items() if k is not None}
    for key in keys:
        if key in lowered and lowered[key] not in (None, ''):
            return str(lowered[key]).strip()
    return ''


@college_bp.route('/questions/parse-upload', methods=['POST'])
def parse_questions_preview():
    """Parse an uploaded CSV/Excel file for preview. Saves nothing:
    the teacher reviews/edits rows, then imports via create_question
    so every question is linked to the selected assessment."""
    admin, role, err = _require_admin()
    if err:
        return err
    rows, problem = _parse_uploaded_questions(request.files.get('file'))
    if problem:
        return _error(problem)
    if not rows:
        return _error('No question rows found in this file')
    out = []
    for entry in rows:
        data = {k: v for k, v in entry.items() if k != 'row'}
        fields, vproblem = _validate_mcq_fields(data)
        qtype = (data.get('qtype') or 'mcq').strip().lower()
        if qtype not in QTYPES:
            qtype = 'mcq'
        item = {
            'row': entry['row'],
            'subject': data.get('subject', ''),
            'qtype': qtype,
            'question_text': data.get('question_text', ''),
            'option_a': data.get('option_a', ''),
            'option_b': data.get('option_b', ''),
            'option_c': data.get('option_c', ''),
            'option_d': data.get('option_d', ''),
            'correct_option': (fields or {}).get('correct_option') or (data.get('correct_option', '') or '').strip().upper(),
            'error': vproblem,
        }
        if not item['question_text'].strip() and not any(item[k].strip() for k in ('option_a', 'option_b', 'option_c', 'option_d')):
            item['error'] = 'Blank row'
        out.append(item)
    return jsonify({'rows': out, 'total_rows': len(out)}), 200


@college_bp.route('/questions/sample-template', methods=['GET'])
def download_question_template():
    """Sample .xlsx template with the exact expected columns."""
    admin, role, err = _require_admin()
    if err:
        return err
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.append(['Subject', 'Type', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Answer'])
    ws.append(['Aptitude', 'MCQ', 'What is 10 + 20?', '20', '30', '40', '50', 'B'])
    ws.append(['Java', 'MCQ', 'Which keyword creates a class?', 'function', 'define', 'class', 'create', 'C'])
    ws.append(['DBMS', 'MCQ', 'What is SQL?', 'Language', 'OS', 'Browser', 'Compiler', 'A'])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return send_file(buf, mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                     as_attachment=True, download_name='padimate-question-template.xlsx')


@college_bp.route('/programming-questions/sample-template', methods=['GET'])
def download_programming_template():
    """Sample .xlsx template with the exact programming upload columns."""
    admin, role, err = _require_admin()
    if err:
        return err
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.append(['Question Title', 'Problem Description', 'Programming Language',
               'Difficulty Level', 'Sample Input', 'Sample Output', 'Marks',
               'Time Limit', 'Public Test Cases', 'Hidden Test Cases', 'Expected Outputs'])
    ws.append(['Sum of Two Numbers', 'Read two integers from input and print their sum.',
               'Python', 'Easy', '1 2', '3', '5', '2', '3 4|5 6', '10 20', '7|11|30'])
    ws.append(['Print Hello World', 'Print Hello World exactly as shown.',
               'Java', 'Easy', '', 'Hello World', '2', '1', '', '', 'Hello World'])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return send_file(buf, mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                     as_attachment=True, download_name='padimate-programming-template.xlsx')


@college_bp.route('/questions/upload', methods=['POST'])
def upload_questions():
    """Bulk-create MCQ questions from CSV or Excel (.xlsx).

    Expected headers (case-insensitive, aliases accepted):
    question, option_a (or a), option_b (b), option_c (c), option_d (d),
    correct_answer / correct_option / answer (A-D or the option text),
    explanation, difficulty, subject, topic, type/qtype.
    Invalid rows are reported and skipped; valid rows are saved.
    """
    admin, role, err = _require_admin()
    if err:
        return err
    college_id = _scope_college_id(admin, role, request.args.get('college_id', type=int) or (request.form.get('college_id') and int(request.form['college_id'])))
    if not college_id:
        return _error('college_id is required')
    # Required: bulk uploads are also tied to a previously created assessment.
    assessment_id = request.args.get('assessment_id', type=int) or (request.form.get('assessment_id') and int(request.form['assessment_id']))
    if not assessment_id:
        return _error('assessment_id is required — create an assessment first to add questions', 400)
    assessment = CollegeAssessment.query.get(assessment_id)
    if not assessment or assessment.college_id != college_id:
        return _error('Selected assessment not found in this college', 404)
    parsed, problem = _parse_uploaded_questions(request.files.get('file'))
    if problem:
        return _error(problem)
    rows = parsed

    created, errors = 0, []
    for idx, row in enumerate(rows, start=2):
        data = {field: row.get(field, '') for field in _QUESTION_ALIASES}
        fields, problem = _validate_mcq_fields(data)
        if problem:
            errors.append({'row': idx, 'error': problem})
            continue
        qtype = (data.get('qtype') or 'mcq').strip().lower()
        if qtype not in QTYPES:
            qtype = 'mcq'
        difficulty = (data.get('difficulty') or 'Easy').strip()
        if difficulty not in DIFFICULTIES:
            difficulty = 'Easy'
        question = CollegeQuestion(
            college_id=college_id, created_by=admin.id, qtype=qtype,
            subject=data.get('subject', ''), topic=data.get('topic', ''),
            difficulty=difficulty,
            explanation=data.get('explanation') or None,
            assessment_id=assessment.id, **fields)
        db.session.add(question)
        db.session.flush()
        _link_question_to_assessment(question, assessment, 1)
        created += 1
    db.session.commit()
    return jsonify({'created': created, 'skipped': len(errors), 'errors': errors[:50],
                    'total_rows': len(rows)}), 201


# ---------------- Programming question bank ----------------

def _own_programming_question(admin, role, question_id):
    question = CollegeProgrammingQuestion.query.get_or_404(question_id)
    if role != 'superadmin' and question.college_id != admin.college_id:
        return None, _error('Question belongs to another college', 403)
    return question, None


@college_bp.route('/programming-questions', methods=['GET'])
def list_programming_questions():
    admin, role, err = _require_admin()
    if err:
        return err
    scope = _scope_college_id(admin, role, request.args.get('college_id', type=int))
    q = CollegeProgrammingQuestion.query
    if scope:
        q = q.filter_by(college_id=scope)
    rows = q.order_by(CollegeProgrammingQuestion.id.desc()).all()
    assessment_filter = request.args.get('assessment_id', type=int)
    if assessment_filter:
        linked_ids = {r[0] for r in db.session.query(CollegeAssessmentQuestion.question_id).filter_by(
            assessment_id=assessment_filter, kind='programming').all()}
        rows = [r for r in rows if r.id in linked_ids]
    for param, attr in (('subject', 'subject'), ('topic', 'topic'), ('difficulty', 'difficulty')):
        val = request.args.get(param)
        if val:
            rows = [r for r in rows if _norm(getattr(r, attr)) == _norm(val)]
    return jsonify({'questions': [r.to_dict() for r in rows]}), 200


_LANGUAGE_ALIASES = {
    'python': 'python', 'py': 'python', 'python3': 'python',
    'java': 'java',
    'javascript': 'javascript', 'js': 'javascript',
    'typescript': 'typescript', 'ts': 'typescript',
    'c': 'c',
    'cpp': 'cpp', 'c++': 'cpp', 'c-plus-plus': 'cpp', 'c plus plus': 'cpp',
    'csharp': 'csharp', 'c#': 'csharp', 'cs': 'csharp',
    'go': 'go', 'golang': 'go',
    'kotlin': 'kotlin', 'kt': 'kotlin',
    'swift': 'swift',
    'rust': 'rust', 'rs': 'rust',
    'ruby': 'ruby', 'rb': 'ruby',
    'php': 'php',
    'scala': 'scala',
    'dart': 'dart',
    'elixir': 'elixir', 'ex': 'elixir', 'exs': 'elixir',
}


def _normalize_language(value):
    """Canonical editor language id, '' when blank, None when unsupported."""
    s = str(value or '').strip().lower()
    if not s:
        return ''
    return _LANGUAGE_ALIASES.get(s)


def _split_case_list(cell):
    """Split a bulk-upload test-case cell into entries.

    Accepts a JSON array string, '|'-separated values, or one value per
    line. Trailing empty entries (from a trailing separator) are dropped.
    """
    if cell is None:
        return []
    s = str(cell).strip()
    if not s:
        return []
    if s.startswith('['):
        try:
            parsed = json.loads(s)
            if isinstance(parsed, list):
                out = []
                for entry in parsed:
                    if isinstance(entry, dict):
                        out.append(str(entry.get('input', entry.get('in', ''))).strip())
                    else:
                        out.append(str(entry).strip())
                while out and out[-1] == '':
                    out.pop()
                return out
        except Exception:
            pass
    if '|' in s:
        parts = s.split('|')
    elif '\n' in s:
        parts = s.split('\n')
    else:
        parts = [s]
    parts = [p.strip() for p in parts]
    while parts and parts[-1] == '':
        parts.pop()
    return parts


def _build_test_cases(public_cell, hidden_cell, expected_cell):
    """Pair public/hidden inputs with Expected Outputs (public first)."""
    pub = _split_case_list(public_cell)
    hid = _split_case_list(hidden_cell)
    exp = _split_case_list(expected_cell)
    inputs = pub + hid
    if not inputs:
        return [], None
    if not exp:
        return None, 'Expected Outputs are required when Public/Hidden Test Cases are given'
    if len(exp) != len(inputs):
        return None, (f'Expected Outputs count ({len(exp)}) must match the number of '
                      f'test cases ({len(inputs)}: public + hidden)')
    tests = [{'input': i, 'output': o, 'hidden': False} for i, o in zip(pub, exp[:len(pub)])]
    tests += [{'input': i, 'output': o, 'hidden': True} for i, o in zip(hid, exp[len(pub):])]
    return tests, None


def _programming_fields(data):
    title = (data.get('title') or '').strip()
    description = (data.get('description') or '').strip()
    if not title or not description:
        return None, 'Title and description are required'
    language = _normalize_language(data.get('language'))
    if language is None:
        return None, 'Unsupported Programming Language'
    time_limit = None
    tl_raw = data.get('time_limit')
    if tl_raw not in (None, ''):
        try:
            time_limit = int(float(str(tl_raw).strip()))
        except (TypeError, ValueError):
            return None, 'Time Limit must be a whole number of minutes'
        if time_limit < 0:
            return None, 'Time Limit cannot be negative'
    test_cases = data.get('test_cases') or []
    if not isinstance(test_cases, list) or not test_cases:
        test_cases = []
        if data.get('sample_input') is not None or data.get('sample_output') is not None:
            test_cases = [{'input': data.get('sample_input') or '',
                           'output': data.get('sample_output') or ''}]
    cleaned = []
    for tc in test_cases:
        if isinstance(tc, dict):
            cleaned.append({
                'input': str(tc.get('input', '')),
                'output': str(tc.get('output', tc.get('expected_output', tc.get('expected', '')))),
                'hidden': bool(tc.get('hidden')),
            })
    difficulty = (data.get('difficulty') or 'Easy').strip()
    if difficulty not in DIFFICULTIES:
        difficulty = 'Easy'
    fields = {
        'title': title, 'description': description,
        'input_format': (data.get('input_format') or '').strip(),
        'output_format': (data.get('output_format') or '').strip(),
        'constraints': (data.get('constraints') or '').strip() or None,
        'sample_input': (data.get('sample_input') or '').strip() or None,
        'sample_output': (data.get('sample_output') or '').strip() or None,
        'subject': (data.get('subject') or '').strip(),
        'topic': (data.get('topic') or '').strip(),
        'difficulty': difficulty,
        'language': language,
        'time_limit': time_limit,
        'test_cases': cleaned,
    }
    return fields, None


@college_bp.route('/programming-questions', methods=['POST'])
def create_programming_question():
    admin, role, err = _require_admin()
    if err:
        return err
    data = request.get_json(silent=True) or {}
    fields, problem = _programming_fields(data)
    if problem:
        return _error(problem)
    college_id = _scope_college_id(admin, role, data.get('college_id'))
    if not college_id:
        return _error('college_id is required')
    # Required for Question Bank workflow: link to a Programming assessment.
    if not data.get('assessment_id'):
        return _error('assessment_id is required — create an assessment first to add questions', 400)
    try:
        assessment = CollegeAssessment.query.get(int(data['assessment_id']))
    except (TypeError, ValueError):
        assessment = None
    if not assessment or assessment.college_id != college_id:
        return _error('Selected assessment not found in this college', 404)
    if (assessment.question_type or 'mcq') != 'programming':
        return _error('This assessment is an MCQ assessment — use the MCQ Question Bank', 400)
    question = CollegeProgrammingQuestion(college_id=college_id, created_by=admin.id, **fields)
    db.session.add(question)
    db.session.flush()
    _link_question_to_assessment(question, assessment, data.get('marks', 1), kind='programming')
    db.session.commit()
    return jsonify(question.to_dict()), 201


@college_bp.route('/programming-questions/parse-upload', methods=['POST'])
def parse_programming_preview():
    """Parse CSV/Excel coding questions for preview. Saves nothing.

    Columns (case-insensitive): Question Title, Problem Description,
    Programming Language, Difficulty Level, Sample Input, Sample Output,
    Marks, Time Limit, Public Test Cases, Hidden Test Cases,
    Expected Outputs. Multiple test cases in one cell are '|'-separated
    (or one per line / a JSON array); Expected Outputs pair public cases
    first, then hidden. With no test-case columns the sample pair becomes
    the single public test case.
    """
    admin, role, err = _require_admin()
    if err:
        return err
    rows, problem = _parse_uploaded_questions(request.files.get('file'))
    if problem:
        return _error(problem)
    if not rows:
        return _error('No question rows found in this file')
    out = []
    seen_titles = set()
    for entry in rows:
        item = {
            'row': entry['row'],
            'title': '',
            'subject': '',
            'difficulty': 'Easy',
            'description': '',
            'language': '',
            'time_limit': None,
            'marks': 1,
            'sample_input': '',
            'sample_output': '',
            'test_cases': [],
        }
        # _parse_uploaded_questions normalizes MCQ aliases; programming
        # columns outside that set are re-read from the raw row keys.
        raw = entry.get('_raw') or {}
        lowered = {str(k).strip().lower(): v for k, v in raw.items() if k is not None}
        def pick2(keys, fallback=''):
            for k in keys:
                if k in lowered and lowered[k] not in (None, ''):
                    return str(lowered[k]).strip()
            return fallback
        title = pick2(('title', 'question title', 'name'))
        description = pick2(('description', 'problem description', 'problem', 'question', 'question_text'))
        language_raw = pick2(('programming language', 'language'))
        difficulty_raw = pick2(('difficulty', 'difficulty level', 'level'))
        sample_input = pick2(('sample_input', 'sample input', 'example input'))
        sample_output = pick2(('sample_output', 'sample output', 'example output'))
        subject = pick2(('subject',))
        marks_raw = pick2(('marks', 'mark'))
        time_raw = pick2(('time limit', 'time_limit', 'time limit (minutes)'))
        public_cell = pick2(('public test cases', 'public test case', 'public tests'))
        hidden_cell = pick2(('hidden test cases', 'hidden test case', 'hidden tests'))
        expected_cell = pick2(('expected outputs', 'expected output', 'expected'))
        item.update({'title': title, 'description': description, 'subject': subject,
                     'sample_input': sample_input, 'sample_output': sample_output})
        if not any([title, description, language_raw, difficulty_raw, sample_input,
                    sample_output, marks_raw, time_raw, public_cell, hidden_cell, expected_cell]):
            item['error'] = 'Blank row'
            out.append(item)
            continue
        error = None
        # difficulty (case-insensitive Easy/Medium/Hard)
        diff_norm = 'Easy'
        if difficulty_raw:
            matched = [d for d in DIFFICULTIES if d.lower() == difficulty_raw.strip().lower()]
            if matched:
                diff_norm = matched[0]
            else:
                error = 'Difficulty Level must be Easy, Medium or Hard'
        item['difficulty'] = diff_norm
        # programming language
        lang = _normalize_language(language_raw)
        if error is None and lang is None:
            error = 'Unsupported Programming Language'
        item['language'] = lang or ''
        # marks
        marks = 1
        if error is None and marks_raw:
            try:
                marks = float(marks_raw)
                if marks <= 0:
                    error = 'Marks must be greater than 0'
            except (TypeError, ValueError):
                error = 'Marks must be a number'
        item['marks'] = marks
        # time limit (minutes)
        time_limit = None
        if error is None and time_raw:
            try:
                time_limit = int(float(time_raw))
                if time_limit < 0:
                    error = 'Time Limit cannot be negative'
            except (TypeError, ValueError):
                error = 'Time Limit must be a whole number of minutes'
        item['time_limit'] = time_limit
        # test cases: public + hidden inputs paired with Expected Outputs
        tests = []
        if error is None:
            tests, terr = _build_test_cases(public_cell, hidden_cell, expected_cell)
            if terr:
                error = terr
            elif not tests:
                if sample_input.strip() or sample_output.strip():
                    tests = [{'input': sample_input, 'output': sample_output, 'hidden': False}]
                else:
                    error = 'Sample Input/Output or test cases are required'
        item['test_cases'] = tests or []
        if error is None and not sample_input.strip() and item['test_cases']:
            item['sample_input'] = item['test_cases'][0]['input']
        if error is None and not sample_output.strip() and item['test_cases']:
            item['sample_output'] = item['test_cases'][0]['output']
        if error is None and not title.strip():
            error = 'Title is required'
        elif error is None and not description.strip():
            error = 'Description is required'
        if error is None:
            norm = title.strip().lower()
            if norm in seen_titles:
                error = 'Duplicate question title in this file'
            else:
                seen_titles.add(norm)
        item['error'] = error
        out.append(item)
    non_blank = [i for i in out if i['error'] != 'Blank row']
    return jsonify({'rows': out, 'total_rows': len(out),
                    'valid_count': sum(1 for i in non_blank if not i['error']),
                    'invalid_count': sum(1 for i in non_blank if i['error'])}), 200


@college_bp.route('/programming-questions/import', methods=['POST'])
def import_programming_questions():
    """Bulk-import previewed programming questions into one assessment.

    Duplicates (same normalized title already linked to this assessment,
    or repeated within the payload) are skipped, not errors.
    """
    admin, role, err = _require_admin()
    if err:
        return err
    data = request.get_json(silent=True) or {}
    if not data.get('assessment_id'):
        return _error('assessment_id is required — create an assessment first', 400)
    try:
        assessment = CollegeAssessment.query.get(int(data['assessment_id']))
    except (TypeError, ValueError):
        assessment = None
    college_id = _scope_college_id(admin, role, data.get('college_id'))
    if not college_id:
        return _error('college_id is required')
    if not assessment or assessment.college_id != college_id:
        return _error('Selected assessment not found in this college', 404)
    if (assessment.question_type or 'mcq') != 'programming':
        return _error('This assessment is an MCQ assessment — use the MCQ Question Bank', 400)

    existing_titles = set()
    for link in CollegeAssessmentQuestion.query.filter_by(
            assessment_id=assessment.id, kind='programming').all():
        q = CollegeProgrammingQuestion.query.get(link.question_id)
        if q:
            existing_titles.add((q.title or '').strip().lower())

    imported = 0
    skipped_duplicates = 0
    errors = []
    for item in (data.get('questions') or []):
        row_no = item.get('row', '')
        fields, problem = _programming_fields(item)
        if problem:
            errors.append({'row': row_no, 'error': problem})
            continue
        norm = fields['title'].strip().lower()
        if norm in existing_titles:
            skipped_duplicates += 1
            continue
        try:
            marks = float(item.get('marks') or 1)
        except (TypeError, ValueError):
            marks = 1
        if marks <= 0:
            errors.append({'row': row_no, 'error': 'Marks must be greater than 0'})
            continue
        question = CollegeProgrammingQuestion(college_id=college_id, created_by=admin.id, **fields)
        db.session.add(question)
        db.session.flush()
        _link_question_to_assessment(question, assessment, marks, kind='programming')
        existing_titles.add(norm)
        imported += 1
    db.session.commit()
    return jsonify({'imported': imported, 'skipped_duplicates': skipped_duplicates,
                    'failed': len(errors), 'errors': errors}), 201


@college_bp.route('/programming-questions/<int:question_id>', methods=['PUT'])
def update_programming_question(question_id):
    admin, role, err = _require_admin()
    if err:
        return err
    question, scope_err = _own_programming_question(admin, role, question_id)
    if scope_err:
        return scope_err
    data = request.get_json(silent=True) or {}
    merged = question.to_dict()
    merged.update({k: data[k] for k in
                   ('title', 'description', 'input_format', 'output_format', 'constraints',
                    'sample_input', 'sample_output', 'subject', 'topic', 'difficulty',
                    'language', 'time_limit', 'test_cases')
                   if k in data})
    fields, problem = _programming_fields(merged)
    if problem:
        return _error(problem)
    for key, val in fields.items():
        setattr(question, key, val)
    db.session.commit()
    return jsonify(question.to_dict()), 200


@college_bp.route('/programming-questions/<int:question_id>', methods=['DELETE'])
def delete_programming_question(question_id):
    admin, role, err = _require_admin()
    if err:
        return err
    question, scope_err = _own_programming_question(admin, role, question_id)
    if scope_err:
        return scope_err
    CollegeAssessmentQuestion.query.filter_by(
        kind='programming', question_id=question.id).delete(synchronize_session=False)
    db.session.delete(question)
    db.session.commit()
    return jsonify({'success': True}), 200


# ---------------- Assessments ----------------

def _can_manage_assessments(admin, role):
    return role in ('superadmin', 'college_admin') or bool(admin.can_create_assessments)


def _effective_passing_marks(assessment):
    """Passing threshold in marks.

    Passing marks are normally compared directly. But when the configured
    value exceeds the assessment's total marks (and is <= 100), it can
    only be a percentage threshold (e.g. 19 on a 2-mark assessment means
    19%), so convert it to marks of this assessment. This prevents a
    full score (2/2) from being marked failed against an impossible
    raw-marks threshold.
    """
    total = float(assessment.total_marks or 0)
    passing = float(assessment.passing_marks or 0)
    if total > 0 and passing > total and passing <= 100:
        return total * passing / 100.0
    return passing


def _recompute_total(assessment):
    total = db.session.query(db.func.coalesce(db.func.sum(CollegeAssessmentQuestion.marks), 0)).filter_by(
        assessment_id=assessment.id).scalar()
    assessment.total_marks = float(total or 0)
    return assessment.total_marks


def _link_question_to_assessment(question, assessment, marks=1, kind='mcq'):
    existing = CollegeAssessmentQuestion.query.filter_by(
        assessment_id=assessment.id, kind=kind, question_id=question.id).first()
    if existing:
        existing.marks = float(marks or 1)
    else:
        db.session.add(CollegeAssessmentQuestion(
            assessment_id=assessment.id, kind=kind, question_id=question.id,
            marks=float(marks or 1)))
    _recompute_total(assessment)
    # Visibility fix: once questions are saved into a draft assessment it
    # becomes a completed, usable assessment - publish it so eligible
    # students see it in Dashboard -> Assessment without needing the
    # separate Finish step to happen first. (Finish remains available
    # and simply re-publishes; the start/end window still gates timing,
    # and college/dept/year/section assignment still gates eligibility.)
    if (assessment.status or 'published') != 'published':
        assessment.status = 'published'


def _validate_assessment_questions(college_id, items):
    """Returns (clean_items, total_marks, error_message). An empty list is
    valid in the Assessment Details workflow (questions are added later
    via the Question Bank, linked to the assessment)."""
    if items is None:
        return [], 0, None
    if not isinstance(items, list):
        return None, 0, 'questions must be a list'
    if not items:
        return [], 0, None
    clean, total = [], 0
    for item in items:
        kind = str(item.get('kind') or '').lower()
        qid = item.get('question_id') or item.get('id')
        marks = item.get('marks', 1)
        try:
            marks = float(marks)
            qid = int(qid)
        except (TypeError, ValueError):
            return None, 0, 'Each question needs a valid id and marks'
        if kind == 'mcq':
            q = CollegeQuestion.query.filter_by(id=qid, college_id=college_id).first()
        elif kind == 'programming':
            q = CollegeProgrammingQuestion.query.filter_by(id=qid, college_id=college_id).first()
        else:
            return None, 0, "Question kind must be 'mcq' or 'programming'"
        if not q:
            return None, 0, f'Question {qid} ({kind}) does not belong to this college'
        clean.append({'kind': kind, 'question_id': qid, 'marks': marks})
        total += marks
    return clean, total, None


def _get_student_assessment_or_none(assessment_id):
    """Fetch by ID; None when the assessment was deleted by the teacher
    (students must get a clear unavailable message, not a bare 404)."""
    return CollegeAssessment.query.get(assessment_id)


def _own_assessment(admin, role, assessment_id):
    assessment = CollegeAssessment.query.get_or_404(assessment_id)
    if role != 'superadmin' and assessment.college_id != admin.college_id:
        return None, _error('Assessment belongs to another college', 403)
    return assessment, None


@college_bp.route('/assessments', methods=['GET'])
def list_assessments():
    admin, role, err = _require_admin()
    if err:
        return err
    scope = _scope_college_id(admin, role, request.args.get('college_id', type=int))
    q = CollegeAssessment.query
    if scope:
        q = q.filter_by(college_id=scope)
    rows = q.order_by(CollegeAssessment.id.desc()).all()
    out = []
    for a in rows:
        data = a.to_dict()
        data['question_count'] = CollegeAssessmentQuestion.query.filter_by(assessment_id=a.id).count()
        out.append(data)
    return jsonify({'assessments': out}), 200


@college_bp.route('/assessments', methods=['POST'])
def create_assessment():
    admin, role, err = _require_admin()
    if err:
        return err
    if not _can_manage_assessments(admin, role):
        return _error('Your College Admin has not granted assessment-creation permission', 403)
    data = request.get_json(silent=True) or {}
    name = (data.get('name') or '').strip()
    if not name:
        return _error('Assessment name is required')
    college_id = _scope_college_id(admin, role, data.get('college_id'))
    if not college_id:
        return _error('college_id is required')
    items, total, problem = _validate_assessment_questions(college_id, data.get('questions'))
    if problem:
        return _error(problem)
    try:
        duration = int(data.get('duration_minutes') or 60)
        passing = float(data.get('passing_marks') or 0)
    except (TypeError, ValueError):
        return _error('Duration and passing marks must be numbers')
    status = str(data.get('status') or 'published').strip().lower()
    if status not in ('draft', 'published'):
        return _error("status must be 'published' or 'draft'")
    question_type = str(data.get('question_type') or 'mcq').strip().lower()
    if question_type not in ('mcq', 'programming'):
        return _error("question_type must be 'mcq' or 'programming'")
    if any(i['kind'] != question_type for i in items):
        return _error('All questions in the assessment must match its Question Type')
    student_ids, problem = _validate_student_assignment(college_id, data.get('student_ids'))
    if problem:
        return _error(problem)
    dept_ids, dept_value, dept_err = _resolve_department_selection(
        College.query.get(college_id), data)
    if dept_err:
        return _error(dept_err)
    year_raw = str(data.get('year') or '').strip()
    year_value = _normalize_year(year_raw) or ''
    if year_raw and not year_value:
        return _error('Invalid year — select Year 1, Year 2, Year 3, Year 4 or All Years')
    section_raw = str(data.get('section') or '').strip()
    if section_raw and not _valid_section(section_raw):
        return _error('Invalid section — select Section A, B, C or All Sections')
    section_value = _normalize_section(section_raw)
    assessment = CollegeAssessment(
        college_id=college_id, created_by=admin.id, name=name,
        question_type=question_type,
        subject=(data.get('subject') or '').strip(),
        department=dept_value,
        department_ids=dept_ids,
        year=year_value,
        section=section_value,
        duration_minutes=max(1, duration), total_marks=total, passing_marks=passing,
        start_at=_parse_dt(data.get('start_at')), end_at=_parse_dt(data.get('end_at')),
        result_visible=data.get('result_visible', True),
        status=status, assigned_student_ids=student_ids,
    )
    db.session.add(assessment)
    db.session.flush()
    for item in items:
        db.session.add(CollegeAssessmentQuestion(
            assessment_id=assessment.id, **item))
    db.session.commit()
    result = assessment.to_dict()
    result['questions'] = items
    return jsonify(result), 201


@college_bp.route('/assessments/<int:assessment_id>', methods=['GET'])
def get_assessment(assessment_id):
    admin, role, err = _require_admin()
    if err:
        return err
    assessment, scope_err = _own_assessment(admin, role, assessment_id)
    if scope_err:
        return scope_err
    result = assessment.to_dict()
    result['questions'] = [i.to_dict() for i in _assessment_items(assessment)]
    return jsonify(result), 200


@college_bp.route('/assessments/<int:assessment_id>', methods=['PUT'])
def update_assessment(assessment_id):
    admin, role, err = _require_admin()
    if err:
        return err
    if not _can_manage_assessments(admin, role):
        return _error('Your College Admin has not granted assessment-creation permission', 403)
    assessment, scope_err = _own_assessment(admin, role, assessment_id)
    if scope_err:
        return scope_err
    data = request.get_json(silent=True) or {}
    for field in ('name', 'subject'):
        if field in data:
            setattr(assessment, field, str(data[field] or '').strip())
    if 'section' in data:
        section_raw = str(data['section'] or '').strip()
        if section_raw and not _valid_section(section_raw):
            return _error('Invalid section — select Section A, B, C or All Sections')
        assessment.section = _normalize_section(section_raw)
    if 'year' in data:
        year_raw = str(data['year'] or '').strip()
        year_norm = _normalize_year(year_raw) or ''
        if year_raw and not year_norm:
            return _error('Invalid year — select Year 1, Year 2, Year 3, Year 4 or All Years')
        assessment.year = year_norm
    if any(k in data for k in ('department_ids', 'departments', 'department')):
        dept_ids, dept_value, dept_err = _resolve_department_selection(
            College.query.get(assessment.college_id), data)
        if dept_err:
            return _error(dept_err)
        assessment.department_ids = dept_ids
        assessment.department = dept_value
    if 'question_type' in data:
        new_type = str(data['question_type'] or '').strip().lower()
        if new_type not in ('mcq', 'programming'):
            return _error("question_type must be 'mcq' or 'programming'")
        existing_kinds = {i.kind for i in _assessment_items(assessment)}
        if existing_kinds and new_type not in existing_kinds:
            return _error('Cannot change Question Type: assessment already contains questions of the other type')
        assessment.question_type = new_type
    if 'duration_minutes' in data:
        try:
            assessment.duration_minutes = max(1, int(data['duration_minutes']))
        except (TypeError, ValueError):
            return _error('Duration must be a number')
    if 'passing_marks' in data:
        try:
            assessment.passing_marks = float(data['passing_marks'])
        except (TypeError, ValueError):
            return _error('Passing marks must be a number')
    if 'start_at' in data:
        assessment.start_at = _parse_dt(data['start_at'])
    if 'end_at' in data:
        assessment.end_at = _parse_dt(data['end_at'])
    if 'result_visible' in data:
        assessment.result_visible = bool(data['result_visible'])
    if 'status' in data:
        new_status = str(data['status'] or '').strip().lower()
        if new_status not in ('draft', 'published'):
            return _error("status must be 'published' or 'draft'")
        assessment.status = new_status
    if 'student_ids' in data:
        student_ids, problem = _validate_student_assignment(assessment.college_id, data['student_ids'])
        if problem:
            return _error(problem)
        assessment.assigned_student_ids = student_ids
    if 'questions' in data:
        items, total, problem = _validate_assessment_questions(assessment.college_id, data['questions'])
        if problem:
            return _error(problem)
        if any(i['kind'] != (assessment.question_type or 'mcq') for i in items):
            return _error('All questions in the assessment must match its Question Type')
        CollegeAssessmentQuestion.query.filter_by(assessment_id=assessment.id).delete(synchronize_session=False)
        for item in items:
            db.session.add(CollegeAssessmentQuestion(assessment_id=assessment.id, **item))
        assessment.total_marks = total
    db.session.commit()
    result = assessment.to_dict()
    result['questions'] = [i.to_dict() for i in _assessment_items(assessment)]
    return jsonify(result), 200


@college_bp.route('/assessments/<int:assessment_id>', methods=['DELETE'])
def delete_assessment(assessment_id):
    admin, role, err = _require_admin()
    if err:
        return err
    if not _can_manage_assessments(admin, role):
        return _error('Your College Admin has not granted assessment-creation permission', 403)
    assessment, scope_err = _own_assessment(admin, role, assessment_id)
    if scope_err:
        return scope_err
    try:
        CollegeAssessmentSubmission.query.filter_by(assessment_id=assessment.id).delete(synchronize_session=False)
        CollegeAssessmentAttempt.query.filter_by(assessment_id=assessment.id).delete(synchronize_session=False)
        CollegeAssessmentQuestion.query.filter_by(assessment_id=assessment.id).delete(synchronize_session=False)
        # Questions added for this assessment keep their bank records but
        # must be unlinked first - college_questions.assessment_id is a
        # foreign key, and on Postgres (production) deleting the parent
        # row while children still reference it raises an FK violation
        # (SQLite locally does not enforce FKs, which masked this bug).
        CollegeQuestion.query.filter_by(assessment_id=assessment.id).update(
            {CollegeQuestion.assessment_id: None}, synchronize_session=False)
        db.session.delete(assessment)
        db.session.commit()
    except Exception as exc:
        db.session.rollback()
        return _error(f'Could not delete the assessment: {exc}', 500)
    return jsonify({'success': True, 'deleted_assessment_id': assessment.id}), 200


# ---------------- Results, analytics, exports ----------------

def _student_display_reg(student):
    """Register number for display: stored value, else stable fallback."""
    rn = (getattr(student, 'register_number', None) or '').strip() if student else ''
    return rn or (f'STU{student.id:04d}' if student else '—')


def _progress_summary(assessment):
    """Live counts for one assessment from eligibility + attempt/submission
    tables (persisted; survives refresh/relogin)."""
    assigned = _assigned_students(assessment)
    assigned_ids = {s.id for s in assigned}
    subs = {s.student_id for s in CollegeAssessmentSubmission.query.filter_by(
        assessment_id=assessment.id).all() if s.student_id in assigned_ids}
    attempts = {a.student_id: a for a in CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id).all() if a.student_id in assigned_ids}
    completed = len(subs)
    disqualified = sum(1 for sid, a in attempts.items()
                       if a.is_disqualified and sid not in subs)
    in_progress = sum(1 for sid, a in attempts.items()
                      if not a.is_disqualified and sid not in subs)
    total = len(assigned)
    return {
        'total_students': total,
        'completed': completed,
        'not_started': total - completed - in_progress - disqualified,
        'in_progress': in_progress,
        'disqualified': disqualified,
        'not_completed': total - completed,
        'completion_percentage': round((completed / total * 100) if total else 0, 1),
    }


def _teacher_name(assessment):
    admin = Admin.query.get(assessment.created_by) if assessment.created_by else None
    if not admin:
        return 'Teacher'
    return admin.username or admin.email or 'Teacher'


@college_bp.route('/student-progress', methods=['GET'])
def student_progress_overview():
    """All assessments in scope with per-assessment completion summary
    (Teacher Name included) for the Student Progress tab."""
    admin, role, err = _require_admin()
    if err:
        return err
    scope = _scope_college_id(admin, role, request.args.get('college_id', type=int))
    query = CollegeAssessment.query
    if scope:
        query = query.filter_by(college_id=scope)
    if role == 'faculty':
        query = query.filter_by(created_by=admin.id)
    rows = []
    for a in query.order_by(CollegeAssessment.created_at.desc()).all():
        summ = _progress_summary(a)
        rows.append({
            'id': a.id, 'name': a.name, 'subject': a.subject or '',
            'teacher_name': _teacher_name(a),
            'status': a.status or 'published',
            **summ,
        })
    return jsonify({'assessments': rows}), 200


@college_bp.route('/assessments/<int:assessment_id>/student-progress', methods=['GET'])
def assessment_student_progress(assessment_id):
    """Student-wise progress table for one assessment (live statuses)."""
    admin, role, err = _require_admin()
    if err:
        return err
    assessment, scope_err = _own_assessment(admin, role, assessment_id)
    if scope_err:
        return scope_err
    if role == 'faculty' and assessment.created_by != admin.id:
        return _error('Faculty can view progress only for their own assessments', 403)
    assigned = _assigned_students(assessment)
    subs = {s.student_id: s for s in CollegeAssessmentSubmission.query.filter_by(
        assessment_id=assessment.id).all()}
    attempts = {a.student_id: a for a in CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id).all()}
    rows = []
    for stu in assigned:
        sub = subs.get(stu.id)
        att = attempts.get(stu.id)
        if sub:
            status = 'Completed'
        elif att and att.is_disqualified:
            status = 'Disqualified'
        elif att:
            status = 'In Progress'
        else:
            status = 'Not Started'
        rows.append({
            'student_id': stu.id,
            'student_name': stu.name,
            'register_number': _student_display_reg(stu),
            'department_id': stu.department_id,
            'email': stu.email,
            'department': stu.department or '',
            'year': stu.year or '',
            'section': stu.section or '',
            'status': status,
            'score': (sub.score if sub else None),
            'total_marks': (sub.total_marks if sub else (assessment.total_marks or 0)),
            'passed': (bool(sub.passed) if sub else None),
            'submitted_at': (sub.submitted_at.isoformat() if sub and sub.submitted_at else None),
            'started_at': (att.started_at.isoformat() if att and att.started_at else None),
            'violation_count': ((att.violation_count or 0) if att else 0),
        })
    summ = _progress_summary(assessment)
    return jsonify({
        'assessment': {
            'id': assessment.id, 'name': assessment.name,
            'subject': assessment.subject or '', 'status': assessment.status,
            'teacher_name': _teacher_name(assessment),
            'question_type': assessment.question_type or 'mcq',
            'total_marks': assessment.total_marks or 0,
            'passing_marks': assessment.passing_marks or 0,
            'passing_threshold': round(_effective_passing_marks(assessment), 2),
            'department': assessment.department or '',
        },
        'summary': summ,
        'students': rows,
    }), 200


def _submission_public(sub, student, assessment):
    return {
        'id': sub.id, 'student_id': sub.student_id,
        'student_name': student.name if student else None,
        'register_number': _student_display_reg(student) if student else None,
        'email': student.email if student else None,
        'department': student.department if student else None,
        'year': student.year if student else None,
        'section': student.section if student else None,
        'score': sub.score, 'total_marks': sub.total_marks,
        'passed': bool(sub.passed), 'submitted_at': sub.submitted_at.isoformat() if sub.submitted_at else None,
    }


@college_bp.route('/assessments/<int:assessment_id>/results', methods=['GET'])
def assessment_results(assessment_id):
    admin, role, err = _require_admin()
    if err:
        return err
    assessment, scope_err = _own_assessment(admin, role, assessment_id)
    if scope_err:
        return scope_err
    if role == 'faculty' and assessment.created_by != admin.id:
        return _error('Faculty can view results only for their own assessments', 403)
    subs = (CollegeAssessmentSubmission.query
            .filter_by(assessment_id=assessment.id)
            .order_by(CollegeAssessmentSubmission.submitted_at.asc()).all())
    by_student = {s.student_id: s for s in subs}
    results = [_submission_public(s, Student.query.get(s.student_id), assessment) for s in subs]
    assigned = _assigned_students(assessment)
    not_attended = [{'id': s.id, 'name': s.name, 'email': s.email,
                     'department': s.department, 'year': s.year, 'section': s.section}
                    for s in assigned if s.id not in by_student]
    return jsonify({
        'assessment': assessment.to_dict(),
        'results': results,
        'not_attended': not_attended,
        'assigned_count': len(assigned),
        'attended_count': len(subs),
        'passed_count': sum(1 for s in subs if s.passed),
        'failed_count': sum(1 for s in subs if not s.passed),
    }), 200


@college_bp.route('/analytics', methods=['GET'])
def college_analytics():
    admin, role, err = _require_admin()
    if err:
        return err
    scope = _scope_college_id(admin, role, request.args.get('college_id', type=int))
    assessment_id = request.args.get('assessment_id', type=int)
    students_q = Student.query
    if scope:
        students_q = students_q.filter_by(college_id=scope)
    students = students_q.all()
    subs_q = CollegeAssessmentSubmission.query
    if assessment_id:
        subs_q = subs_q.filter_by(assessment_id=assessment_id)
        assessment = CollegeAssessment.query.get(assessment_id)
        assigned = _assigned_students(assessment) if assessment else []
        subs = subs_q.all()
    else:
        if scope:
            ids = [a.id for a in CollegeAssessment.query.filter_by(college_id=scope).all()]
            subs = CollegeAssessmentSubmission.query.filter(
                CollegeAssessmentSubmission.assessment_id.in_(ids)).all()
        else:
            subs = subs_q.all()
        assigned = students

    def group_stats(key_fn):
        groups = {}
        by_id = {s.id: s for s in students}
        for sub in subs:
            stu = by_id.get(sub.student_id)
            key = key_fn(stu) if stu else 'Unknown'
            g = groups.setdefault(key, {'key': key, 'submissions': 0, 'passed': 0, 'total_score': 0.0})
            g['submissions'] += 1
            g['passed'] += 1 if sub.passed else 0
            g['total_score'] += float(sub.score or 0)
        out = []
        for g in groups.values():
            g['average_score'] = round(g['total_score'] / g['submissions'], 2) if g['submissions'] else 0
            g['pass_rate'] = round(g['passed'] / g['submissions'] * 100, 1) if g['submissions'] else 0
            del g['total_score']
            out.append(g)
        return sorted(out, key=lambda x: str(x['key']))

    attended_ids = {s.student_id for s in subs}
    return jsonify({
        'college_id': scope,
        'registered_students': len(students),
        'assigned_students': len(assigned),
        'attended_students': len(attended_ids),
        'not_attended_students': max(0, len(assigned) - len(attended_ids)),
        'total_submissions': len(subs),
        'passed_count': sum(1 for s in subs if s.passed),
        'failed_count': sum(1 for s in subs if not s.passed),
        'by_department': group_stats(lambda s: s.department or 'Unspecified'),
        'by_year': group_stats(lambda s: s.year or 'Unspecified'),
    }), 200


@college_bp.route('/assessments/<int:assessment_id>/export', methods=['GET'])
def export_assessment_results(assessment_id):
    admin, role, err = _require_admin()
    if err:
        return err
    assessment, scope_err = _own_assessment(admin, role, assessment_id)
    if scope_err:
        return scope_err
    fmt = (request.args.get('format') or 'xlsx').lower()
    subs = (CollegeAssessmentSubmission.query
            .filter_by(assessment_id=assessment.id)
            .order_by(CollegeAssessmentSubmission.submitted_at.asc()).all())
    header = ['Student Name', 'Email', 'Department', 'Year', 'Section', 'Score', 'Total Marks', 'Result', 'Submitted At']
    rows = []
    for sub in subs:
        stu = Student.query.get(sub.student_id)
        rows.append([
            stu.name if stu else '', stu.email if stu else '',
            stu.department or '' if stu else '', stu.year or '' if stu else '',
            stu.section or '' if stu else '', sub.score, sub.total_marks,
            'Pass' if sub.passed else 'Fail',
            sub.submitted_at.strftime('%Y-%m-%d %H:%M') if sub.submitted_at else '',
        ])
    safe_name = re.sub(r'[^A-Za-z0-9_-]+', '_', assessment.name)[:60] or 'assessment'
    if fmt == 'pdf':
        from reportlab.lib.pagesizes import A4
        from reportlab.lib import colors
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
        from reportlab.lib.styles import getSampleStyleSheet
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.pdf')
        tmp.close()
        doc = SimpleDocTemplate(tmp.name, pagesize=A4)
        styles = getSampleStyleSheet()
        elements = [Paragraph(f'College Assessment Results — {assessment.name}', styles['Title']), Spacer(1, 14)]
        table_data = [header] + [[str(c) for c in row] for row in rows]
        table = Table(table_data, repeatRows=1)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#4F46E5')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
        ]))
        elements.append(table)
        doc.build(elements)
        return send_file(tmp.name, as_attachment=True,
                         download_name=f'{safe_name}_results.pdf', mimetype='application/pdf')
    # Default: real Excel workbook
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.title = 'Results'
    ws.append([f'College Assessment Results — {assessment.name}'])
    ws.append(header)
    for row in rows:
        ws.append(row)
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx')
    tmp.close()
    wb.save(tmp.name)
    return send_file(tmp.name, as_attachment=True,
                     download_name=f'{safe_name}_results.xlsx',
                     mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')


# ---------------- Student-facing college assessments ----------------

def _require_student():
    kind, actor = _decode_actor()
    if kind != 'student':
        return None, _error('Student login required', 401)
    return actor, None


def _normalize_option_letter(value, q):
    """Normalize an answer value to its option letter A-D.

    Accepts a letter ('b', ' B '), an option-id style value ('option_b',
    'Option B'), the full option text ('30', 'Queue'), or a 1-based index
    ('2' -> B, only when no option text matches). Returns '' only when the
    value matches nothing (never guesses between different options).
    Scoring and review both use this normalizer so they cannot disagree.
    """
    raw = str(value or '').strip()
    if not raw:
        return ''
    if len(raw) == 1 and raw.upper() in ('A', 'B', 'C', 'D'):
        return raw.upper()
    m = re.match(r'(?i)^option[_\s-]?([a-d])$', raw)
    if m:
        return m.group(1).upper()
    options = [q.option_a, q.option_b, q.option_c, q.option_d]
    for i, opt in enumerate(options):
        if str(opt or '').strip().lower() == raw.lower():
            return 'ABCD'[i]
    if len(raw) == 1 and raw in '1234':
        return 'ABCD'[int(raw) - 1]
    return ''


def _build_answer_review(assessment, sub):
    """Post-submission review: questions (with correct answers revealed
    only after submission) plus correct/wrong/unanswered counts derived
    from the stored submission answers vs the stored correct answers."""
    answers = sub.answers or {}
    code_answers = sub.code_answers or {}
    questions = []
    correct = wrong = unanswered = 0
    for item in _assessment_items(assessment):
        if item.kind == 'mcq':
            q = CollegeQuestion.query.get(item.question_id)
            if not q:
                continue
            data = q.to_dict(include_answer=True)
            selected = _normalize_option_letter(
                answers.get(str(item.question_id)) or answers.get(item.question_id) or '', q)
            correct_option = _normalize_option_letter(q.correct_option, q)
            data['correct_option'] = correct_option
            if not selected:
                status = 'unanswered'
                unanswered += 1
            elif selected == correct_option:
                status = 'correct'
                correct += 1
            else:
                status = 'wrong'
                wrong += 1
            data.update({'kind': 'mcq', 'marks': item.marks, 'item_id': item.id,
                         'selected_option': selected or None, 'status': status})
            questions.append(data)
        elif item.kind == 'programming':
            q = CollegeProgrammingQuestion.query.get(item.question_id)
            if not q:
                continue
            data = q.to_dict(include_tests=False)
            ptests = q.test_cases or []
            if not ptests and q.sample_input is not None:
                ptests = [{'input': q.sample_input or '', 'output': q.sample_output or ''}]
            data['public_test_cases'] = [
                {'input': (tc.get('input') or '')} for tc in ptests
                if isinstance(tc, dict) and not tc.get('hidden')]
            entry = code_answers.get(str(item.question_id)) or {}
            code = (entry.get('code') or '').strip() if isinstance(entry, dict) else ''
            if not code:
                status = 'unanswered'
                unanswered += 1
            elif entry.get('passed'):
                status = 'correct'
                correct += 1
            else:
                status = 'wrong'
                wrong += 1
            data.update({'kind': 'programming', 'marks': item.marks, 'item_id': item.id,
                         'selected_option': None, 'status': status})
            questions.append(data)
    summary = {
        'total_questions': len(questions),
        'correct_answers': correct,
        'wrong_answers': wrong,
        'unanswered_questions': unanswered,
        'total_marks': float(assessment.total_marks or 0),
        'obtained_marks': float(sub.score or 0),
        'passed': bool(sub.passed),
    }
    return questions, summary


def _status_for(student, assessment):
    sub = CollegeAssessmentSubmission.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    if sub:
        return 'submitted', sub
    attempt = CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    if attempt and attempt.is_disqualified:
        return 'disqualified', None
    now = datetime.utcnow()
    if assessment.start_at and now < assessment.start_at:
        return 'upcoming', None
    if assessment.end_at and now > assessment.end_at:
        return 'ended', None
    return 'available', None


@college_bp.route('/student/assessments', methods=['GET'])
def list_student_assessments():
    student, err = _require_student()
    if err:
        return err
    assessments = CollegeAssessment.query.filter_by(college_id=student.college_id).all() \
        if student.college_id else []
    out = []
    for a in assessments:
        if (a.status or 'published') != 'published':
            continue  # drafts are hidden from students
        if not _is_assigned(student, a):
            continue
        status, sub = _status_for(student, a)
        item = a.to_dict()
        item['status'] = status
        item['question_count'] = CollegeAssessmentQuestion.query.filter_by(assessment_id=a.id).count()
        if sub and a.result_visible:
            item['score'] = sub.score
            item['passed'] = bool(sub.passed)
            item['submitted_at'] = sub.submitted_at.isoformat() if sub.submitted_at else None
        out.append(item)
    return jsonify({'assessments': out}), 200


@college_bp.route('/student/assessments/<int:assessment_id>/start', methods=['POST'])
def start_student_assessment(assessment_id):
    """Record the server-side exam start (idempotent): refreshing the page
    returns the same started_at, so the countdown cannot be extended."""
    student, err = _require_student()
    if err:
        return err
    assessment = _get_student_assessment_or_none(assessment_id)
    if assessment is None:
        return _error('This assessment is no longer available', 404)
    if student.college_id != assessment.college_id or not _is_assigned(student, assessment) or not _student_eligible_department(assessment, student):
        return _error('This assessment is not assigned to you', 403)
    if (assessment.status or 'published') != 'published':
        return _error('This assessment is not published yet', 403)
    status, sub = _status_for(student, assessment)
    if sub:
        return _error('You have already submitted this assessment', 409)
    if status != 'available':
        return _error('This assessment is not available right now', 400)
    attempt = CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    if not attempt:
        attempt = CollegeAssessmentAttempt(
            assessment_id=assessment.id, student_id=student.id)
        db.session.add(attempt)
        db.session.commit()
    return jsonify({
        'assessment_id': assessment.id,
        'attempt_started_at': attempt.started_at.isoformat() if attempt.started_at else None,
        'duration_minutes': assessment.duration_minutes,
    }), 201


@college_bp.route('/student/assessments/<int:assessment_id>/violation', methods=['POST'])
def record_student_violation(assessment_id):
    """Persist one malpractice event on the server-side attempt.

    The count is authoritative and survives refresh/reopen/relogin;
    the 3rd violation disqualifies the attempt (no marks, no further
    run/submit). Calls after disqualification are idempotent no-ops.
    """
    student, err = _require_student()
    if err:
        return err
    assessment = _get_student_assessment_or_none(assessment_id)
    if assessment is None:
        return _error('This assessment is no longer available', 404)
    if student.college_id != assessment.college_id or not _is_assigned(student, assessment) or not _student_eligible_department(assessment, student):
        return _error('This assessment is not assigned to you', 403)
    data = request.get_json(silent=True) or {}
    event_type = (data.get('event_type') or '').strip()
    if event_type not in COLLEGE_VIOLATION_TYPES:
        return _error('Invalid violation type', 400)
    if CollegeAssessmentSubmission.query.filter_by(
            assessment_id=assessment.id, student_id=student.id).first():
        return _error('This assessment has already been submitted', 409)
    attempt = CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    if not attempt:
        return _error('No active attempt for this assessment', 404)

    if not attempt.is_disqualified:
        attempt.violation_count = (attempt.violation_count or 0) + 1
        details = list(attempt.violation_details or [])
        details.append({'event_type': event_type, 'at': datetime.utcnow().isoformat()})
        attempt.violation_details = details
        if attempt.violation_count >= MAX_VIOLATIONS:
            attempt.is_disqualified = True
            attempt.termination_reason = (
                f'Auto-terminated after {attempt.violation_count} violations '
                f'(last: {event_type})')[:300]
        db.session.commit()
    terminated = bool(attempt.is_disqualified)
    return jsonify({
        'violation_count': attempt.violation_count or 0,
        'max_violations': MAX_VIOLATIONS,
        'terminated': terminated,
        'disqualified': terminated,
        'assessment_status': 'disqualified' if terminated else 'in_progress',
        'event_type': event_type,
        'violation_details': attempt.violation_details or [],
    }), 201


@college_bp.route('/student/assessments/<int:assessment_id>/run', methods=['POST'])
def run_student_programming(assessment_id):
    """Run one public (or custom) test case for the Testcase panel.

    Only public test-case expected outputs are ever compared/returned;
    hidden cases are evaluated solely at final submission grading.
    """
    student, err = _require_student()
    if err:
        return err
    assessment = _get_student_assessment_or_none(assessment_id)
    if assessment is None:
        return _error('This assessment is no longer available', 404)
    if student.college_id != assessment.college_id or not _is_assigned(student, assessment) or not _student_eligible_department(assessment, student):
        return _error('This assessment is not assigned to you', 403)
    if (assessment.status or 'published') != 'published':
        return _error('This assessment is not published yet', 403)
    attempt = CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    if attempt and attempt.is_disqualified:
        return _error('This attempt has been disqualified due to malpractice violations', 403)
    data = request.get_json(silent=True) or {}
    try:
        question_id = int(data.get('question_id'))
    except (TypeError, ValueError):
        return _error('question_id is required', 400)
    item = next((i for i in _assessment_items(assessment)
                 if i.kind == 'programming' and i.question_id == question_id), None)
    if not item:
        return _error('Question not found in this assessment', 404)
    q = CollegeProgrammingQuestion.query.get(question_id)
    language = _normalize_language(data.get('language') or 'python')
    if not language or language not in LANGUAGES:
        return _error('Unsupported language', 400)
    code = str(data.get('code') or '')
    if len(code) > 65536:
        return _error('Code is too large', 400)
    stdin = str(data.get('stdin') or '')
    if len(stdin) > 65536:
        return _error('Input is too large', 400)
    expected = None
    if data.get('test_index') is not None:
        publics = [tc for tc in (q.test_cases or []) if isinstance(tc, dict) and not tc.get('hidden')]
        try:
            ti = int(data['test_index'])
        except (TypeError, ValueError):
            return _error('Invalid test_index', 400)
        if 0 <= ti < len(publics):
            expected = publics[ti].get('output', '')
    try:
        res = execute_code(language, code, stdin)
    except Exception as exc:
        return jsonify({'status': 'error', 'stdout': '', 'stderr': str(exc),
                        'compile_output': '', 'time': 0, 'passed': False,
                        'expected_output': expected}), 200
    passed = None
    if expected is not None:
        passed = (res.get('status') == 'success'
                  and normalize_output(res.get('stdout')) == normalize_output(expected))
    return jsonify({**res, 'passed': passed, 'expected_output': expected}), 200


@college_bp.route('/student/assessments/<int:assessment_id>', methods=['GET'])
def get_student_assessment(assessment_id):
    student, err = _require_student()
    if err:
        return err
    assessment = _get_student_assessment_or_none(assessment_id)
    if assessment is None:
        return _error('This assessment is no longer available', 404)
    if student.college_id != assessment.college_id or not _is_assigned(student, assessment) or not _student_eligible_department(assessment, student):
        return _error('This assessment is not assigned to you', 403)
    if (assessment.status or 'published') != 'published':
        return _error('This assessment is not published yet', 403)
    status, sub = _status_for(student, assessment)
    result = assessment.to_dict()
    result['status'] = status
    attempt = CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    result['attempt_started_at'] = attempt.started_at.isoformat() if attempt and attempt.started_at else None
    result['violation_count'] = (attempt.violation_count or 0) if attempt else 0
    result['max_violations'] = MAX_VIOLATIONS
    result['disqualified'] = bool(attempt.is_disqualified) if attempt else False
    result['violation_details'] = (attempt.violation_details or []) if attempt else []
    result['termination_reason'] = (attempt.termination_reason if attempt else None)
    if sub:
        result['submitted'] = True
        if assessment.result_visible:
            result['score'] = sub.score
            result['passed'] = bool(sub.passed)
            result['passing_threshold'] = round(_effective_passing_marks(assessment), 2)
            result['answers'] = sub.answers
            result['code_answers'] = sub.code_answers
            review_questions, summary = _build_answer_review(assessment, sub)
            result['questions'] = review_questions
            result['review'] = summary
        return jsonify(result), 200
    if status != 'available':
        return jsonify({**result, 'questions': []}), 200
    questions = []
    for item in _assessment_items(assessment):
        if item.kind == 'mcq':
            q = CollegeQuestion.query.get(item.question_id)
            if q:
                data = q.to_dict(include_answer=False)
                data.update({'kind': 'mcq', 'marks': item.marks, 'item_id': item.id})
                questions.append(data)
        elif item.kind == 'programming':
            q = CollegeProgrammingQuestion.query.get(item.question_id)
            if q:
                data = q.to_dict(include_tests=False)
                data.update({'kind': 'programming', 'marks': item.marks, 'item_id': item.id})
                # Public test-case inputs only (never expected outputs or
                # hidden cases) so the student Testcase panel can run them.
                ptests = q.test_cases or []
                if not ptests and q.sample_input is not None:
                    ptests = [{'input': q.sample_input or '', 'output': q.sample_output or ''}]
                data['public_test_cases'] = [
                    {'input': (tc.get('input') or '')} for tc in ptests
                    if isinstance(tc, dict) and not tc.get('hidden')]
                questions.append(data)
    result['questions'] = questions
    return jsonify(result), 200


@college_bp.route('/student/assessments/<int:assessment_id>/submit', methods=['POST'])
def submit_student_assessment(assessment_id):
    student, err = _require_student()
    if err:
        return err
    assessment = _get_student_assessment_or_none(assessment_id)
    if assessment is None:
        return _error('This assessment is no longer available', 404)
    if student.college_id != assessment.college_id or not _is_assigned(student, assessment) or not _student_eligible_department(assessment, student):
        return _error('This assessment is not assigned to you', 403)
    if (assessment.status or 'published') != 'published':
        return _error('This assessment is not published yet', 403)
    status, existing = _status_for(student, assessment)
    if existing:
        return _error('You have already submitted this assessment', 409)
    if status == 'disqualified':
        return _error('This attempt has been disqualified due to malpractice violations', 403)
    if status != 'available':
        return _error('This assessment is not available right now', 400)
    # Enforce the teacher-configured duration from the server-side start
    # (120s grace for the client's auto-submit at zero).
    attempt = CollegeAssessmentAttempt.query.filter_by(
        assessment_id=assessment.id, student_id=student.id).first()
    if attempt and attempt.is_disqualified:
        return _error('This attempt has been disqualified due to malpractice violations', 403)
    if attempt and attempt.started_at:
        elapsed = (datetime.utcnow() - attempt.started_at).total_seconds()
        if elapsed > (assessment.duration_minutes or 60) * 60 + 120:
            return _error('Assessment time has expired', 400)
    elif not attempt:
        db.session.add(CollegeAssessmentAttempt(
            assessment_id=assessment.id, student_id=student.id))
        db.session.flush()

    data = request.get_json(silent=True) or {}
    answers = data.get('answers') or {}
    code_answers = data.get('code_answers') or {}
    score = 0.0
    graded_code = {}

    for item in _assessment_items(assessment):
        if item.kind == 'mcq':
            q = CollegeQuestion.query.get(item.question_id)
            chosen_raw = answers.get(str(item.question_id)) or answers.get(item.question_id) or ''
            chosen = _normalize_option_letter(chosen_raw, q) if q else ''
            correct = _normalize_option_letter(q.correct_option, q) if q else ''
            if q and chosen and chosen == correct:
                score += float(item.marks or 0)
        elif item.kind == 'programming':
            q = CollegeProgrammingQuestion.query.get(item.question_id)
            entry = (code_answers.get(str(item.question_id))
                     or code_answers.get(item.question_id) or {})
            code = entry.get('code') or ''
            language = (entry.get('language') or 'python').lower()
            tests = q.test_cases or [] if q else []
            if not tests and q and q.sample_input is not None:
                tests = [{'input': q.sample_input or '', 'output': q.sample_output or ''}]
            results = []
            all_pass = bool(tests)
            for tc in tests:
                try:
                    res = execute_code(language, code, tc.get('input', '')) if language in LANGUAGES else {
                        'status': 'error', 'stdout': '', 'stderr': 'Unsupported language', 'compile_output': ''}
                except Exception as exc:
                    res = {'status': 'error', 'stdout': '', 'stderr': str(exc), 'compile_output': ''}
                ok = (res.get('status') == 'success'
                      and normalize_output(res.get('stdout')) == normalize_output(tc.get('output', '')))
                all_pass = all_pass and ok
                results.append({
                    'passed': ok, 'input': tc.get('input', ''),
                    'expected_output': tc.get('output', ''), 'stdout': res.get('stdout', ''),
                    'stderr': res.get('stderr', ''), 'compile_output': res.get('compile_output', ''),
                })
            graded_code[str(item.question_id)] = {
                'language': language, 'code': code, 'results': results, 'passed': all_pass}
            if all_pass:
                score += float(item.marks or 0)

    passed = score >= _effective_passing_marks(assessment)
    sub = CollegeAssessmentSubmission(
        assessment_id=assessment.id, student_id=student.id,
        answers={str(k): str(v) for k, v in answers.items()},
        code_answers=graded_code, score=score,
        total_marks=float(assessment.total_marks or 0), passed=passed)
    db.session.add(sub)
    db.session.commit()

    response = {'submitted': True, 'result_visible': bool(assessment.result_visible)}
    if assessment.result_visible:
        review_questions, summary = _build_answer_review(assessment, sub)
        response.update({
            'score': score, 'total_marks': float(assessment.total_marks or 0),
            'passed': passed, 'passing_marks': assessment.passing_marks,
            'passing_threshold': round(_effective_passing_marks(assessment), 2),
            'submitted_at': sub.submitted_at.isoformat() if sub.submitted_at else None,
            'code_answers': graded_code,
            'questions': review_questions,
            'review': summary,
        })
    return jsonify(response), 201
