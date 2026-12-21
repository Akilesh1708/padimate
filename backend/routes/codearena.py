"""CodeArena API blueprint.

Independent module (not inside StudyVerse). User code is NEVER executed on
this application server: submissions are sent to an external sandboxed
executor (Judge0 CE by default, configurable via CODEARENA_EXECUTOR_URL).
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

import jwt
import requests
from flask import Blueprint, request, jsonify

from datetime import datetime

from config import Config
from models import db, CodeProblem, CodeSolvedProblem, CodeSubmission, CodeAssessment, CodeMalpracticeEvent
from routes.codearena_problems import PROBLEMS, CATEGORIES

codearena_bp = Blueprint('codearena', __name__)

EXECUTOR_URL = os.getenv('CODEARENA_EXECUTOR_URL', 'https://ce.judge0.com')
LANGUAGES = {
    # Standard Python 3 (CPython) via Judge0 - the only Python option.
    'python': {'id': 100, 'name': 'Python', 'filename': 'main.py'},
    'c': {'id': 103, 'name': 'C (GCC 14)', 'filename': 'main.c'},
    'cpp': {'id': 105, 'name': 'C++ (GCC 14)', 'filename': 'main.cpp'},
    'java': {'id': 91, 'name': 'Java', 'filename': 'Main.java'},
    'javascript': {'id': 97, 'name': 'JavaScript (Node 20)', 'filename': 'main.js'},
    'typescript': {'id': 101, 'name': 'TypeScript', 'filename': 'main.ts'},
    'csharp': {'id': 51, 'name': 'C#', 'filename': 'Main.cs'},
    'go': {'id': 107, 'name': 'Go', 'filename': 'main.go'},
    'kotlin': {'id': 111, 'name': 'Kotlin', 'filename': 'Main.kt'},
    'swift': {'id': 83, 'name': 'Swift', 'filename': 'main.swift'},
    'rust': {'id': 108, 'name': 'Rust', 'filename': 'main.rs'},
    'ruby': {'id': 72, 'name': 'Ruby', 'filename': 'main.rb'},
    'php': {'id': 98, 'name': 'PHP', 'filename': 'main.php'},
    'scala': {'id': 112, 'name': 'Scala', 'filename': 'Main.scala'},
    'dart': {'id': 90, 'name': 'Dart', 'filename': 'main.dart'},
    'elixir': {'id': 57, 'name': 'Elixir', 'filename': 'main.exs'},
}
MAX_CODE_CHARS = 65536
MAX_STDIN_CHARS = 65536
# Same malpractice policy as the Quiz module: violations 1-2 warn and the
# assessment continues, violation 3 stops it immediately as malpractice,
# and any submit after recorded violations is marked malpractice.
MAX_VIOLATIONS = 3
VIOLATION_EVENT_TYPES = {
    'tab_switch', 'window_switch', 'fullscreen_exit',
    'visibility_hidden', 'copy_paste', 'right_click',
}


def error(message, status=400):
    return jsonify({'error': message}), status


def student_id_from_request(data=None):
    auth = request.headers.get('Authorization', '')
    if auth.lower().startswith('bearer '):
        token = auth[7:].strip()
        if token:
            try:
                payload = jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=['HS256'])
                return int(payload.get('user_id'))
            except Exception:
                pass
    sid = ((data or {}).get('student_id') if isinstance(data, dict) else None)
    if sid is None:
        sid = request.args.get('student_id', type=int)
    try:
        return int(sid) if sid is not None else None
    except (TypeError, ValueError):
        return None


def ensure_seeded():
    """Insert missing problems and sync changed fields by slug (idempotent)."""
    changed = False
    for p in PROBLEMS:
        existing = CodeProblem.query.filter_by(slug=p['slug']).first()
        if not existing:
            db.session.add(CodeProblem(**p))
            changed = True
        else:
            for field in ('title', 'topic', 'difficulty', 'description',
                          'input_format', 'output_format', 'constraints',
                          'samples', 'hidden_tests', 'category', 'kind',
                          'hints', 'checks'):
                if getattr(existing, field) != p.get(field):
                    setattr(existing, field, p.get(field))
                    changed = True
    if changed:
        db.session.commit()


def _violation_details(assessment_id):
    return [e.to_dict() for e in (CodeMalpracticeEvent.query
            .filter_by(assessment_id=assessment_id)
            .order_by(CodeMalpracticeEvent.created_at.asc(), CodeMalpracticeEvent.id.asc())
            .all())]


def _resolve_assessment(data, student_id, problem):
    """Resolve the active assessment for a submission and decide malpractice.

    Returns (assessment_or_None, violation_count, is_malpractice, reason).
    The persisted server-side count is authoritative; a higher client count
    (violation requests failed offline) is back-filled as events, mirroring
    the Quiz module.
    """
    assessment = None
    assessment_id = data.get('assessment_id') if isinstance(data, dict) else None
    if assessment_id:
        try:
            assessment = CodeAssessment.query.filter_by(
                id=int(assessment_id), student_id=student_id).first()
        except (TypeError, ValueError):
            assessment = None
    if not assessment:
        assessment = (CodeAssessment.query
                      .filter_by(student_id=student_id, problem_id=problem.id,
                                 status='in_progress')
                      .order_by(CodeAssessment.id.desc()).first())
    violation_count = (assessment.violation_count or 0) if assessment else 0

    try:
        client_count = int(data.get('violation_count') or 0)
    except (TypeError, ValueError):
        client_count = 0
    client_count = max(0, min(client_count, 20))

    if assessment:
        target = violation_count
        if client_count > target:
            target = client_count
        if data.get('malpractice') and target < MAX_VIOLATIONS:
            target = MAX_VIOLATIONS
        while violation_count < target:
            violation_count += 1
            db.session.add(CodeMalpracticeEvent(
                assessment_id=assessment.id, student_id=student_id,
                problem_id=problem.id, event_type='client_reported_termination'))
        if target != (assessment.violation_count or 0):
            assessment.violation_count = violation_count
        db.session.flush()
    else:
        violation_count = client_count
        if data.get('malpractice') and violation_count < MAX_VIOLATIONS:
            violation_count = MAX_VIOLATIONS

    is_malpractice = violation_count >= 1
    reason = None
    if is_malpractice:
        reason = ((data.get('malpractice_reason') or '').strip()
                  or (assessment.termination_reason if assessment else None)
                  or f'Invalid assessment: {violation_count} malpractice violation(s) recorded')[:300]
    return assessment, violation_count, is_malpractice, reason


def _finalize_assessment(assessment, submission, is_malpractice, reason):
    if not assessment:
        return None, None, None
    assessment.status = 'malpractice' if is_malpractice else 'submitted'
    if is_malpractice:
        assessment.termination_reason = reason
    assessment.submitted_at = datetime.utcnow()
    assessment.submission_id = submission.id
    started_at = assessment.started_at
    time_taken = None
    if started_at:
        time_taken = max(0.0, (assessment.submitted_at - started_at).total_seconds())
    return started_at, assessment.submitted_at, time_taken


@codearena_bp.route('/assessments', methods=['POST'])
def start_assessment():
    """Start (or resume) the locked CodeArena assessment for a problem."""
    student_id = student_id_from_request()
    if not student_id:
        return error('Please login to start a coding assessment', 401)
    data = request.get_json(silent=True) or {}
    ensure_seeded()
    problem = None
    if data.get('problem_slug'):
        problem = CodeProblem.query.filter_by(slug=data['problem_slug']).first()
    elif data.get('problem_id'):
        try:
            problem = CodeProblem.query.get(int(data['problem_id']))
        except (TypeError, ValueError):
            problem = None
    if not problem:
        return error('Problem not found', 404)

    assessment = (CodeAssessment.query
                  .filter_by(student_id=student_id, problem_id=problem.id,
                             status='in_progress')
                  .order_by(CodeAssessment.id.desc()).first())
    resumed = assessment is not None
    if not assessment:
        assessment = CodeAssessment(student_id=student_id, problem_id=problem.id)
        db.session.add(assessment)
        db.session.commit()
    return jsonify({
        'assessment_id': assessment.id,
        'problem_id': problem.id,
        'slug': problem.slug,
        'status': assessment.status,
        'violation_count': assessment.violation_count or 0,
        'max_violations': MAX_VIOLATIONS,
        'resumed': resumed,
        'started_at': assessment.started_at.isoformat() if assessment.started_at else None,
        'violation_details': _violation_details(assessment.id),
    }), 201 if not resumed else 200


@codearena_bp.route('/assessments/<int:assessment_id>/violation', methods=['POST'])
def record_assessment_violation(assessment_id):
    """Persist one malpractice event; count survives refresh/relogin."""
    student_id = student_id_from_request()
    if not student_id:
        return error('Please login to continue the assessment', 401)
    data = request.get_json(silent=True) or {}
    event_type = (data.get('event_type') or '').strip()
    if event_type not in VIOLATION_EVENT_TYPES:
        return error('Invalid violation type', 400)
    assessment = CodeAssessment.query.filter_by(
        id=assessment_id, student_id=student_id).first()
    if not assessment:
        return error('Assessment not found for this user', 404)
    if assessment.status == 'submitted':
        return error('This assessment has already been submitted', 409)

    assessment.violation_count = (assessment.violation_count or 0) + 1
    db.session.add(CodeMalpracticeEvent(
        assessment_id=assessment.id, student_id=student_id,
        problem_id=assessment.problem_id, event_type=event_type))
    terminated = assessment.violation_count >= MAX_VIOLATIONS
    if terminated and assessment.status == 'in_progress':
        assessment.status = 'malpractice'
        assessment.termination_reason = (
            f'Auto-terminated after {assessment.violation_count} violations '
            f'(last: {event_type})')[:300]
    db.session.commit()
    return jsonify({
        'violation_count': assessment.violation_count,
        'max_violations': MAX_VIOLATIONS,
        'terminated': terminated,
        'assessment_status': assessment.status,
        'event_type': event_type,
        'violation_details': _violation_details(assessment.id),
    }), 201


def normalize_output(text):
    lines = str(text or '').replace('\r\n', '\n').replace('\r', '\n').split('\n')
    return '\n'.join(line.rstrip() for line in lines).strip()


# Piston fallback mapping (public Piston instances). Versions match the
# runtimes published at piston2.emkc.org / emkc.org at integration time.
PISTON_LANGUAGES = {
    'python': ('python', '3.10.0'),
    'java': ('java', '15.0.2'),
    'javascript': ('javascript', '18.15.0'),
    'typescript': ('typescript', '5.0.3'),
    'c': ('c', '10.2.0'),
    'cpp': ('c++', '10.2.0'),
    'go': ('go', '1.16.2'),
    'rust': ('rust', '1.68.2'),
    'csharp': ('csharp', '6.12.0'),
    'ruby': ('ruby', '3.0.1'),
    'php': ('php', '8.2.3'),
    'kotlin': ('kotlin', '1.8.20'),
    'swift': ('swift', '5.3.3'),
    'scala': ('scala', '3.2.2'),
    'dart': ('dart', '2.19.6'),
    'elixir': ('elixir', '1.11.3'),
}
PISTON_BASES = [
    os.getenv('PISTON_EXECUTOR_URL', 'https://piston2.emkc.org/api/v2/piston'),
    'https://emkc.org/api/v2/piston',
]


def _execute_judge0(language, code, stdin):
    info = LANGUAGES[language]
    payload = {
        'source_code': code,
        'language_id': info['id'],
        'stdin': stdin or '',
        'cpu_time_limit': 5,
        'wall_time_limit': 10,
        'memory_limit': 262144,
        'enable_per_process_and_thread_time_limit': True,
    }
    try:
        resp = requests.post(f'{EXECUTOR_URL}/submissions?wait=true', json=payload, timeout=40)
    except requests.exceptions.RequestException:
        time.sleep(1)  # one transient-failure retry
        resp = requests.post(f'{EXECUTOR_URL}/submissions?wait=true', json=payload, timeout=40)
    if resp.status_code != 200:
        raise RuntimeError(f'Execution service error: HTTP {resp.status_code} {resp.text[:200]}')
    data = resp.json()
    status_desc = (data.get('status') or {}).get('description', '')
    stdout = data.get('stdout') or ''
    stderr = data.get('stderr') or ''
    compile_output = data.get('compile_output') or ''
    exit_code = data.get('exit_code')
    if compile_output:
        kind = 'compile_error'
    elif stderr and exit_code not in (0, None):
        kind = 'runtime_error'
    elif status_desc == 'Accepted':
        kind = 'success'
    elif status_desc:
        kind = 'runtime_error'
    else:
        kind = 'success' if exit_code in (0, None) else 'runtime_error'
    return {
        'status': kind,
        'judge_status': status_desc,
        'stdout': stdout,
        'stderr': stderr,
        'compile_output': compile_output,
        'exit_code': exit_code,
        'time': data.get('time'),
        'memory': data.get('memory'),
    }


def _execute_piston(language, code, stdin):
    piston_lang, version = PISTON_LANGUAGES[language]
    payload = {
        'language': piston_lang,
        'version': version,
        'files': [{'content': code}],
        'stdin': stdin or '',
    }
    last_err = None
    for base in PISTON_BASES:
        try:
            resp = requests.post(f'{base}/execute', json=payload, timeout=40)
        except requests.exceptions.RequestException as exc:
            last_err = exc
            continue
        if resp.status_code != 200:
            last_err = RuntimeError(f'Piston HTTP {resp.status_code}')
            continue
        data = resp.json()
        compile_part = data.get('compile') or {}
        run_part = data.get('run') or {}
        compile_output = ''
        if compile_part.get('code') not in (0, None):
            compile_output = compile_part.get('stderr') or compile_part.get('stdout') or ''
        stdout = run_part.get('stdout')
        if stdout is None:
            stdout = run_part.get('output') or ''
        stderr = run_part.get('stderr') or ''
        if compile_output:
            kind = 'compile_error'
        elif run_part.get('code') not in (0, None) or run_part.get('signal'):
            kind = 'runtime_error'
        else:
            kind = 'success'
        return {
            'status': kind,
            'judge_status': kind,
            'stdout': stdout,
            'stderr': stderr,
            'compile_output': compile_output,
            'exit_code': run_part.get('code'),
            'time': run_part.get('time') or 0,
            'memory': None,
        }
    raise RuntimeError(f'Piston execution failed: {last_err}')


def _execute_local_dev(language, code, stdin):
    """Dev-only subprocess executor (LOCAL_EXECUTOR=1). NEVER enable in
    production: it runs student code on this host without a sandbox.
    Production uses Judge0/Piston above."""
    runners = {
        'python': ([sys.executable, 'main.py'], 'main.py'),
        'javascript': (['node', 'main.js'], 'main.js'),
        'typescript': (['node', 'main.js'], 'main.ts'),
    }
    compiler_dir = ''
    with tempfile.TemporaryDirectory() as tmp:
        compile_output = ''
        if language in runners:
            if language == 'typescript':
                raise RuntimeError('TypeScript requires the remote executor locally')
            cmd, filename = runners[language]
            path = os.path.join(tmp, filename)
            with open(path, 'w', encoding='utf-8') as fh:
                fh.write(code)
        elif language == 'java':
            m = re.search(r'\bclass\s+(\w+)', code)
            cls = m.group(1) if m else 'Main'
            path = os.path.join(tmp, f'{cls}.java')
            with open(path, 'w', encoding='utf-8') as fh:
                fh.write(code)
            comp = subprocess.run(['javac', path], capture_output=True, text=True, timeout=15, cwd=tmp)
            compile_output = (comp.stderr or comp.stdout or '') if comp.returncode != 0 else ''
            if compile_output:
                return {'status': 'compile_error', 'judge_status': 'compile_error', 'stdout': '',
                        'stderr': '', 'compile_output': compile_output[:5000],
                        'exit_code': comp.returncode, 'time': 0, 'memory': None}
            cmd = ['java', '-cp', tmp, cls]
        elif language in ('c', 'cpp'):
            compiler = shutil.which('gcc' if language == 'c' else 'g++')
            if not compiler:
                # Dev convenience: find a winget-installed MinGW even when
                # this process predates the PATH update.
                import glob as _glob
                exe_name = 'gcc.exe' if language == 'c' else 'g++.exe'
                hits = _glob.glob(os.path.expandvars(
                    r'%LOCALAPPDATA%\Microsoft\WinGet\Packages\*\mingw64\bin\\' + exe_name))
                compiler = hits[0] if hits else None
            if not compiler:
                raise RuntimeError(f'No local compiler for {language}')
            compiler_dir = os.path.dirname(compiler)
            ext = 'c' if language == 'c' else 'cpp'
            src = os.path.join(tmp, f'main.{ext}')
            exe = os.path.join(tmp, 'prog.exe' if os.name == 'nt' else 'prog')
            with open(src, 'w', encoding='utf-8') as fh:
                fh.write(code)
            link_flags = ['-static-libgcc'] + (['-static-libstdc++'] if language == 'cpp' else [])
            comp = subprocess.run([compiler, src, '-o', exe] + link_flags, capture_output=True, text=True, timeout=20, cwd=tmp)
            compile_output = (comp.stderr or comp.stdout or '') if comp.returncode != 0 else ''
            if compile_output:
                return {'status': 'compile_error', 'judge_status': 'compile_error', 'stdout': '',
                        'stderr': '', 'compile_output': compile_output[:5000],
                        'exit_code': comp.returncode, 'time': 0, 'memory': None}
            cmd = [exe]
        else:
            raise RuntimeError(f'Local dev executor does not support {language}')
        # Minimal env allowlist: enough for node/java/python to start on
        # Windows/unix, but app secrets (DATABASE_URL, API keys) never leak
        # into student code.
        safe_env = {k: os.environ[k] for k in (
            'PATH', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
            'SystemRoot', 'windir', 'APPDATA', 'LOCALAPPDATA',
            'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE') if k in os.environ}
        if compiler_dir:
            # MinGW-built exes need their runtime DLLs (libstdc++ etc.) on PATH
            safe_env['PATH'] = compiler_dir + os.pathsep + safe_env.get('PATH', '')
        try:
            proc = subprocess.run(cmd, input=stdin or '', capture_output=True, text=True,
                                  timeout=5, cwd=tmp, env=safe_env)
            kind = 'success' if proc.returncode == 0 else 'runtime_error'
            return {'status': kind, 'judge_status': kind,
                    'stdout': (proc.stdout or '')[:100000], 'stderr': (proc.stderr or '')[:100000],
                    'compile_output': compile_output[:5000], 'exit_code': proc.returncode,
                    'time': 0, 'memory': None}
        except subprocess.TimeoutExpired:
            return {'status': 'runtime_error', 'judge_status': 'timeout', 'stdout': '',
                    'stderr': 'Execution timed out after 5 seconds', 'compile_output': '',
                    'exit_code': None, 'time': 5, 'memory': None}


def execute_code(language, code, stdin):
    """Run code in an external sandbox. Returns a result dict.

    Chain: Judge0 (primary) -> Piston (fallback) -> local subprocess
    (dev only, LOCAL_EXECUTOR=1). Raises RuntimeError if every executor
    is unavailable; callers turn that into an execution-error result,
    so grading never fabricates a pass.
    """
    errors = []
    try:
        return _execute_judge0(language, code, stdin)
    except Exception as exc:
        errors.append(f'judge0: {str(exc)[:150]}')
    if language in PISTON_LANGUAGES:
        try:
            return _execute_piston(language, code, stdin)
        except Exception as exc:
            errors.append(f'piston: {str(exc)[:150]}')
    if os.getenv('LOCAL_EXECUTOR') == '1':
        try:
            return _execute_local_dev(language, code, stdin)
        except Exception as exc:
            errors.append(f'local: {str(exc)[:150]}')
    raise RuntimeError('All executors failed: ' + ' | '.join(errors))


@codearena_bp.route('/problems', methods=['GET'])
def list_problems():
    ensure_seeded()
    student_id = student_id_from_request()
    topic = request.args.get('topic')
    difficulty = request.args.get('difficulty')
    category = request.args.get('category')
    search = (request.args.get('q') or '').strip().lower()
    q = CodeProblem.query
    if category:
        q = q.filter_by(category=category)
    if topic:
        q = q.filter_by(topic=topic)
    if difficulty:
        q = q.filter_by(difficulty=difficulty)
    problems = q.order_by(CodeProblem.category, CodeProblem.topic, CodeProblem.id).all()
    if search:
        problems = [p for p in problems
                    if search in p.title.lower() or search in p.topic.lower()]

    solved_ids = set()
    if student_id:
        solved_ids = {row.problem_id for row in
                      CodeSolvedProblem.query.filter_by(student_id=student_id).all()}

    categories = []
    for cat in CATEGORIES:
        rows = [p for p in PROBLEMS if p.get('category') == cat]
        categories.append({
            'name': cat,
            'total': len(rows),
            'easy': sum(1 for p in rows if p['difficulty'] == 'Easy'),
            'medium': sum(1 for p in rows if p['difficulty'] == 'Medium'),
            'hard': sum(1 for p in rows if p['difficulty'] == 'Hard'),
            'solved': sum(1 for p in rows
                          if CodeProblem.query.filter_by(slug=p['slug']).first() is not None
                          and CodeProblem.query.filter_by(slug=p['slug']).first().id in solved_ids),
        })

    scoped_topics = sorted({p['topic'] for p in PROBLEMS
                            if not category or p.get('category') == category})
    return jsonify({
        'problems': [
            {**p.to_dict(), 'solved': p.id in solved_ids}
            for p in problems
        ],
        'topics': scoped_topics,
        'categories': categories,
        'languages': [{'id': k, 'name': v['name']} for k, v in LANGUAGES.items()],
    }), 200


@codearena_bp.route('/problems/<slug>', methods=['GET'])
def get_problem(slug):
    ensure_seeded()
    student_id = student_id_from_request()
    problem = CodeProblem.query.filter_by(slug=slug).first()
    if not problem:
        return error('Problem not found', 404)
    solved = bool(student_id and CodeSolvedProblem.query.filter_by(
        student_id=student_id, problem_id=problem.id).first())
    return jsonify({**problem.to_dict(), 'solved': solved}), 200


def _validated_code_and_language(data):
    language = (data.get('language') or '').strip().lower()
    code = data.get('code') or ''
    if language not in LANGUAGES:
        return None, None, (f'Unsupported language. Choose one of: {", ".join(LANGUAGES)}', 400)
    if not isinstance(code, str) or not code.strip():
        return None, None, ('Code is empty', 400)
    if len(code) > MAX_CODE_CHARS:
        return None, None, (f'Code is too large (maximum {MAX_CODE_CHARS} characters)', 400)
    stdin = data.get('stdin') or ''
    if not isinstance(stdin, str):
        stdin = str(stdin)
    if len(stdin) > MAX_STDIN_CHARS:
        return None, None, ('Input is too large', 400)
    return language, code, stdin


@codearena_bp.route('/run', methods=['POST'])
def run_code():
    student_id = student_id_from_request()
    if not student_id:
        return error('Please login to run code', 401)
    data = request.get_json(silent=True) or {}
    parsed = _validated_code_and_language(data)
    if isinstance(parsed[2], tuple):
        return error(parsed[2][0], parsed[2][1])
    language, code, stdin = parsed
    try:
        started = time.time()
        result = execute_code(language, code, stdin)
        result['time_ms'] = int((time.time() - started) * 1000)
    except requests.exceptions.RequestException as exc:
        return error(f'Execution service unavailable: {exc}', 502)
    except Exception as exc:
        return error(f'Execution failed: {exc}', 502)
    return jsonify(result), 200


def _submit_web_problem(student_id, problem, code, data=None):
    """Judge an HTML/CSS (or DOM JavaScript) submission with static checks.

    The submitted page is never executed on this server; each required
    element/style/pattern from the problem's checks is verified with a
    case-insensitive regex search over the submitted HTML.
    """
    import re
    if not isinstance(code, str) or not code.strip():
        return error('Code is empty', 400)
    if len(code) > MAX_CODE_CHARS:
        return error(f'Code is too large (maximum {MAX_CODE_CHARS} characters)', 400)
    checks = problem.checks or []
    if not checks:
        return error('This problem has no checks configured', 400)
    started = time.time()
    results = []
    passed = 0
    for idx, chk in enumerate(checks):
        try:
            ok = re.search(chk.get('pattern', ''), code, re.IGNORECASE | re.DOTALL) is not None
        except re.error:
            ok = False
        if ok:
            passed += 1
        results.append({
            'index': idx + 1,
            'visible': True,
            'passed': ok,
            'description': chk.get('description', f'Check {idx + 1}'),
            'status': 'passed' if ok else 'failed',
            'time': None,
            'memory': None,
        })
    total_ms = int((time.time() - started) * 1000)
    all_passed = passed == len(checks)
    assessment, violation_count, is_malpractice, reason = _resolve_assessment(
        data or {}, student_id, problem)
    submission = CodeSubmission(
        student_id=student_id, problem_id=problem.id, language='html',
        status='passed' if all_passed else 'failed',
        passed_count=passed, total_count=len(checks), time_ms=total_ms,
        is_malpractice=is_malpractice, violation_count=violation_count,
        malpractice_reason=reason)
    db.session.add(submission)
    db.session.flush()
    newly_solved = False
    if all_passed and not is_malpractice and not CodeSolvedProblem.query.filter_by(
            student_id=student_id, problem_id=problem.id).first():
        db.session.add(CodeSolvedProblem(
            student_id=student_id, problem_id=problem.id, language='html'))
        newly_solved = True
    started_at, submitted_at, time_taken = _finalize_assessment(
        assessment, submission, is_malpractice, reason)
    db.session.commit()
    return jsonify({
        'passed': all_passed,
        'passed_count': passed,
        'total_count': len(checks),
        'results': results,
        'time_ms': total_ms,
        'newly_solved': newly_solved,
        'problem_id': problem.id,
        'slug': problem.slug,
        'is_malpractice': is_malpractice,
        'status': 'MALPRACTICE' if is_malpractice else 'COMPLETED',
        'assessment_status': 'DISQUALIFIED' if is_malpractice else 'COMPLETED',
        'violation_count': violation_count,
        'malpractice_reason': reason,
        'violation_details': _violation_details(assessment.id) if assessment else [],
        'problem_title': problem.title,
        'started_at': started_at.isoformat() if started_at else None,
        'submitted_at': submitted_at.isoformat() if submitted_at else None,
        'time_taken_seconds': time_taken,
        'passed_percentage': round(passed / len(checks) * 100, 1) if checks else 0,
    }), 201


@codearena_bp.route('/submit', methods=['POST'])
def submit_code():
    student_id = student_id_from_request()
    if not student_id:
        return error('Please login to submit code', 401)
    data = request.get_json(silent=True) or {}

    # Web (HTML/CSS + DOM JavaScript) problems are judged by static checks,
    # not by the code sandbox, and do not carry a programming language.
    slug_peek = data.get('problem_slug')
    if slug_peek:
        ensure_seeded()
        peek = CodeProblem.query.filter_by(slug=slug_peek).first()
        if peek and (peek.kind or 'code') == 'web':
            return _submit_web_problem(student_id, peek, data.get('code') or '', data)

    parsed = _validated_code_and_language(data)
    if isinstance(parsed[2], tuple):
        return error(parsed[2][0], parsed[2][1])
    language, code, _stdin = parsed

    ensure_seeded()
    problem = None
    slug = data.get('problem_slug')
    if slug:
        problem = CodeProblem.query.filter_by(slug=slug).first()
    if not problem and data.get('problem_id'):
        try:
            problem = CodeProblem.query.get(int(data['problem_id']))
        except (TypeError, ValueError):
            problem = None
    if not problem:
        return error('Problem not found', 404)

    # Language-category problems must be solved in their own language;
    # DSA problems accept any supported language.
    expected_language = {'Python': 'python', 'Java': 'java',
                         'JavaScript': 'javascript'}.get(problem.category or '')
    if expected_language and language != expected_language:
        return error(f'This is a {problem.category} problem — please solve it in {expected_language.capitalize()}.', 400)

    tests = []
    for s in (problem.samples or []):
        tests.append({'input': s.get('input', ''), 'expected': s.get('output', ''), 'visible': True})
    for h in (problem.hidden_tests or []):
        tests.append({'input': h.get('input', ''), 'expected': h.get('output', ''), 'visible': False})
    if not tests:
        return error('This problem has no test cases configured', 400)

    results = []
    passed = 0
    started = time.time()
    service_errors = 0
    for idx, test in enumerate(tests):
        try:
            res = execute_code(language, code, test['input'])
        except Exception as exc:
            # One test's execution-service failure must not abort the whole
            # submission: record it as a failed test and continue.
            service_errors += 1
            res = {'status': 'error', 'stdout': '', 'stderr': str(exc)[:300],
                   'compile_output': '', 'time': None, 'memory': None}
        if True:
            out_ok = (res['status'] == 'success'
                      and normalize_output(res['stdout']) == normalize_output(test['expected']))
            if out_ok:
                passed += 1
            entry = {
                'index': idx + 1,
                'visible': test['visible'],
                'passed': out_ok,
                'time': res.get('time'),
                'memory': res.get('memory'),
                'status': res['status'],
            }
            entry['stdout'] = res['stdout']
            if test['visible']:
                entry['input'] = test['input']
                entry['expected_output'] = test['expected']
            if res.get('compile_output'):
                entry['compile_output'] = res['compile_output']
            if res.get('stderr') and not out_ok:
                entry['stderr'] = res['stderr'][:1000]
            results.append(entry)

    total_ms = int((time.time() - started) * 1000)
    all_passed = passed == len(tests)
    status = 'passed' if all_passed else 'failed'
    assessment, violation_count, is_malpractice, reason = _resolve_assessment(
        data, student_id, problem)
    submission = CodeSubmission(
        student_id=student_id,
        problem_id=problem.id,
        language=language,
        status=status,
        passed_count=passed,
        total_count=len(tests),
        time_ms=total_ms,
        is_malpractice=is_malpractice,
        violation_count=violation_count,
        malpractice_reason=reason,
    )
    db.session.add(submission)
    db.session.flush()

    # A malpractice submission's score is never valid: it cannot mark the
    # problem solved and is excluded from accuracy statistics.
    newly_solved = False
    if all_passed and not is_malpractice:
        existing = CodeSolvedProblem.query.filter_by(
            student_id=student_id, problem_id=problem.id).first()
        if not existing:
            db.session.add(CodeSolvedProblem(
                student_id=student_id, problem_id=problem.id, language=language))
            newly_solved = True
    started_at, submitted_at, time_taken = _finalize_assessment(
        assessment, submission, is_malpractice, reason)
    db.session.commit()

    return jsonify({
        'passed': all_passed,
        'passed_count': passed,
        'total_count': len(tests),
        'results': results,
        'time_ms': total_ms,
        'newly_solved': newly_solved,
        'problem_id': problem.id,
        'slug': problem.slug,
        'is_malpractice': is_malpractice,
        'status': 'MALPRACTICE' if is_malpractice else 'COMPLETED',
        'assessment_status': 'DISQUALIFIED' if is_malpractice else 'COMPLETED',
        'violation_count': violation_count,
        'malpractice_reason': reason,
        'violation_details': _violation_details(assessment.id) if assessment else [],
        'problem_title': problem.title,
        'started_at': started_at.isoformat() if started_at else None,
        'submitted_at': submitted_at.isoformat() if submitted_at else None,
        'time_taken_seconds': time_taken,
        'passed_percentage': round(passed / len(tests) * 100, 1) if tests else 0,
    }), 201


@codearena_bp.route('/stats', methods=['GET'])
def get_stats():
    student_id = student_id_from_request()
    if not student_id:
        return error('Please login to view statistics', 401)
    ensure_seeded()
    solved_rows = CodeSolvedProblem.query.filter_by(student_id=student_id).all()
    solved_ids = {r.problem_id for r in solved_rows}

    by_difficulty = {}
    for diff in ('Easy', 'Medium', 'Hard'):
        total = CodeProblem.query.filter_by(difficulty=diff).count()
        solved = sum(1 for r in solved_rows
                     if (p := CodeProblem.query.get(r.problem_id)) and p.difficulty == diff)
        by_difficulty[diff] = {'solved': solved, 'total': total}

    all_submissions = CodeSubmission.query.filter_by(student_id=student_id).all()
    # Malpractice-invalidated submissions keep their history but are excluded
    # from accuracy and attempted/solved calculations.
    submissions = [s for s in all_submissions if not s.is_malpractice]
    malpractice_submissions = len(all_submissions) - len(submissions)
    passed_subs = sum(1 for s in submissions if s.status == 'passed')
    accuracy = round(passed_subs / len(submissions) * 100, 1) if submissions else 0.0

    by_language = {}
    for r in solved_rows:
        lang = r.language or 'unknown'
        by_language[lang] = by_language.get(lang, 0) + 1

    attempted_ids = {s.problem_id for s in submissions}
    by_category = {}
    for cat in CATEGORIES:
        cat_problems = CodeProblem.query.filter_by(category=cat).all()
        entry = {'solved': 0, 'total': len(cat_problems), 'attempted': 0}
        for diff in ('Easy', 'Medium', 'Hard'):
            rows = [p for p in cat_problems if p.difficulty == diff]
            entry[diff.lower()] = {
                'solved': sum(1 for p in rows if p.id in solved_ids),
                'total': len(rows),
                'attempted': sum(1 for p in rows if p.id in attempted_ids),
            }
        entry['solved'] = sum(1 for p in cat_problems if p.id in solved_ids)
        entry['attempted'] = sum(1 for p in cat_problems if p.id in attempted_ids)
        by_category[cat] = entry

    return jsonify({
        'total_solved': len(solved_ids),
        'total_problems': CodeProblem.query.count(),
        'total_attempted': len(attempted_ids),
        'by_difficulty': by_difficulty,
        'by_category': by_category,
        'accuracy': accuracy,
        'total_submissions': len(submissions),
        'malpractice_submissions': malpractice_submissions,
        'passed_submissions': passed_subs,
        'by_language': by_language,
        'solved_problem_ids': sorted(solved_ids),
    }), 200
