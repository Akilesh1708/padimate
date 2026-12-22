import React, { useState, useEffect, useCallback, useRef } from 'react';
import { collegeAPI } from '../../services/api';
import { getApiError, LoadingSpinner } from '../studyverse/StudyVersePage';
import CodeEditor from './CodeEditor';
import ProgTestPanel from './ProgTestPanel';

const CODE_LANGS = [
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'python', label: 'Python' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'csharp', label: 'C#' },
  { id: 'c', label: 'C' },
  { id: 'go', label: 'Go' },
  { id: 'kotlin', label: 'Kotlin' },
  { id: 'swift', label: 'Swift' },
  { id: 'rust', label: 'Rust' },
  { id: 'ruby', label: 'Ruby' },
  { id: 'php', label: 'PHP' },
  { id: 'dart', label: 'Dart' },
  { id: 'scala', label: 'Scala' },
  { id: 'elixir', label: 'Elixir' },
];

// Same malpractice policy as CodeArena: violations 1-2 warn, 3rd disqualifies.
const MAX_VIOLATIONS = 3;
const VIOLATION_LABELS = {
  tab_switch: 'Tab switching detected',
  window_switch: 'Window switching detected',
  fullscreen_exit: 'Full-screen mode exited',
  visibility_hidden: 'Page became inactive',
  page_leave: 'Attempt to leave the assessment page',
};

function fmtClock(totalSecs) {
  const s = Math.max(0, Math.floor(totalSecs || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function fmtDateTime(v) {
  if (!v) return '';
  let s = String(v).trim();
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z'; // stored as UTC
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString();
}

function parseUtc(v) {
  if (!v) return null;
  let s = String(v).trim();
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

function CollegeStudentAssessments() {
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [taking, setTaking] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [codes, setCodes] = useState({});
  const [attemptStartedAt, setAttemptStartedAt] = useState(null); // epoch ms (server)
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const submittedRef = useRef(false);
  const takingRef = useRef(null);
  // ---- Fullscreen + malpractice state (mirrors CodeArena) ----
  const [pendingInstr, setPendingInstr] = useState(null); // assessment awaiting instruction acceptance
  const [agreedInstr, setAgreedInstr] = useState(false);
  const [violationCount, setViolationCount] = useState(0);
  const [violationAlert, setViolationAlert] = useState(null); // {type, count}
  const [violationDetails, setViolationDetails] = useState([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsWarning, setFsWarning] = useState('');
  const violationCountRef = useRef(0);
  const lastViolationRef = useRef({ ts: 0, group: '' });
  const suppressViolationsRef = useRef(false);
  const fullscreenGrantedRef = useRef(false);
  const attemptStartedAtRef = useRef(null);

  useEffect(() => { takingRef.current = taking; }, [taking]);
  useEffect(() => { attemptStartedAtRef.current = attemptStartedAt; }, [attemptStartedAt]);

  const load = useCallback(async () => {
    try {
      const res = await collegeAPI.studentAssessments();
      setAssessments(res.data.assessments || []);
    } catch (err) {
      setError(getApiError(err) || 'Failed to load college assessments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // ---- Countdown anchored to the SERVER attempt start: refreshing the
  // page re-fetches the same started_at, so time cannot be extended. ----
  useEffect(() => {
    if (!taking || result || !attemptStartedAt) return undefined;
    const durationSecs = (taking.duration_minutes || 60) * 60;
    const tick = () => {
      const remaining = durationSecs - Math.floor((Date.now() - attemptStartedAt) / 1000);
      setSecondsLeft(Math.max(0, remaining));
      if (remaining <= 0 && !submittedRef.current) {
        handleSubmitRef.current(true);
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taking, result, attemptStartedAt]);

  const startAssessment = async (a) => {
    setError('');
    try {
      // Record (or resume) the server-side attempt start first.
      let startedAt = null;
      try {
        const startRes = await collegeAPI.startStudentAttempt(a.id);
        startedAt = parseUtc(startRes.data.attempt_started_at);
      } catch (e) {
        // 409 = already submitted; 400 = disqualified/not available.
        // Either way the detail view below decides what to show.
      }
      const res = await collegeAPI.studentAssessment(a.id);
      const detail = res.data;
      if (detail.status === 'disqualified' || detail.disqualified) {
        setTaking(detail);
        setResult({ ...detail, disqualified: true, score: 0, passed: false });
        violationCountRef.current = detail.violation_count || 0;
        setViolationCount(detail.violation_count || 0);
        setViolationDetails(detail.violation_details || []);
        return;
      }
      if (detail.submitted) {
        setResult(detail);
        setTaking(detail);
        // Restore submitted answers from the database so the review
        // shows the student's actual selections after refresh/re-login.
        setAnswers(detail.answers || {});
        const restoredCodes = {};
        Object.entries(detail.code_answers || {}).forEach(([qid, v]) => {
          restoredCodes[qid] = { language: v.language || 'python', code: v.code || '' };
        });
        setCodes(restoredCodes);
        return;
      }
      if (detail.status !== 'available') {
        setError(detail.status === 'upcoming'
          ? 'This assessment has not started yet. Please come back at the scheduled time.'
          : 'This assessment has ended. Please contact your college admin if you think this is wrong.');
        load();
        return;
      }
      violationCountRef.current = detail.violation_count || 0;
      setViolationCount(detail.violation_count || 0);
      setViolationDetails(detail.violation_details || []);
      suppressViolationsRef.current = false;
      setViolationAlert(null);
      setTaking(detail);
      setResult(null);
      setCurrentIdx(0);
      setAnswers({});
      const initCodes = {};
      (detail.questions || []).filter((q) => q.kind === 'programming').forEach((q) => {
        initCodes[String(q.id)] = { language: q.language || 'python', code: '' };
      });
      setCodes(initCodes);
      setAttemptStartedAt(startedAt || parseUtc(detail.attempt_started_at) || Date.now());
      submittedRef.current = false;
    } catch (err) {
      setError(getApiError(err) || 'Could not open this assessment.');
    }
  };

  const handleSubmit = async (auto = false) => {
    if (!takingRef.current || submittedRef.current) return;
    if (!auto && !window.confirm('Submit your assessment? You cannot change your answers after submitting.')) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const res = await collegeAPI.submitStudentAssessment(takingRef.current.id, { answers, code_answers: codes });
      suppressViolationsRef.current = true;
      exitFullscreen();
      setResult(res.data);
      // Sync taking with the backend review payload: per-question status and
      // correct answers come from the server response (computed at submit),
      // NOT from the pre-submit question list, which has no correct answers
      // and would wrongly render every answered question as WRONG until
      // refresh. When results are not released yet there is no review
      // payload - clear taking so the list (with Completed badge) shows.
      if (Array.isArray(res.data?.questions)) {
        setTaking((prev) => (prev ? { ...prev, questions: res.data.questions } : prev));
      } else {
        setTaking(null);
      }
      load();
    } catch (err) {
      submittedRef.current = false;
      setError(getApiError(err) || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };
  const handleSubmitRef = useRef(handleSubmit);
  useEffect(() => { handleSubmitRef.current = handleSubmit; });

  // ---- Fullscreen helpers (same pattern as CodeArena) ----
  const requestFullscreen = async () => {
    try {
      if (document.fullscreenElement) { setIsFullscreen(true); fullscreenGrantedRef.current = true; return true; }
      if (!document.documentElement.requestFullscreen) throw new Error('unsupported');
      const request = document.documentElement.requestFullscreen().then(() => 'ok').catch(() => 'err');
      const timedOut = new Promise((resolve) => setTimeout(() => resolve('timeout'), 1500));
      const result = await Promise.race([request, timedOut]);
      if (result === 'ok') {
        fullscreenGrantedRef.current = true;
        setIsFullscreen(true);
        setFsWarning('');
        return true;
      }
      fullscreenGrantedRef.current = false;
      setIsFullscreen(false);
      setFsWarning('Full-screen could not be activated in this browser. You can continue, but leaving this window will be recorded as a violation.');
      return false;
    } catch (e) {
      fullscreenGrantedRef.current = false;
      setIsFullscreen(false);
      setFsWarning('Full-screen could not be activated in this browser. You can continue, but leaving this window will be recorded as a violation.');
      return false;
    }
  };

  const exitFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } catch (e) { /* unsupported */ }
    setIsFullscreen(false);
  }, []);

  const disqualifyNow = (count, details) => {
    suppressViolationsRef.current = true;
    setViolationAlert(null);
    exitFullscreen();
    setViolationCount(count);
    if (Array.isArray(details)) setViolationDetails(details);
    const t = takingRef.current;
    setResult({
      disqualified: true, result_visible: true, passed: false, score: 0,
      total_marks: t?.total_marks || 0, passing_threshold: t?.passing_marks || 0,
      submitted_at: new Date().toISOString(),
      violation_count: count, violation_details: Array.isArray(details) ? details : [],
      questions: [], code_answers: {},
    });
    load();
  };

  // ---- Malpractice detection (server-persisted; mirrors CodeArena) ----
  const recordViolation = useCallback(async (type) => {
    if (submittedRef.current || suppressViolationsRef.current) return;
    const aid = takingRef.current?.id;
    if (!aid) return;

    const group = ['tab_switch', 'window_switch', 'visibility_hidden', 'page_leave'].includes(type) ? 'focus' : type;
    const now = Date.now();
    const last = lastViolationRef.current;
    if (last.group === group && now - last.ts < 2000) return; // same burst - count once
    // Startup grace so the fullscreen-engagement transient is not counted.
    if (attemptStartedAtRef.current && now - attemptStartedAtRef.current < 2000) return;
    lastViolationRef.current = { ts: now, group };

    violationCountRef.current += 1;
    const localCount = violationCountRef.current;
    setViolationCount(localCount);

    let count = localCount;
    let details = null;
    try {
      const res = await collegeAPI.recordStudentViolation(aid, { event_type: type });
      count = res.data.violation_count ?? localCount;
      violationCountRef.current = count;
      setViolationCount(count);
      details = Array.isArray(res.data.violation_details) ? res.data.violation_details : null;
      if (details) setViolationDetails(details);
      if (res.data.disqualified || count >= MAX_VIOLATIONS) { disqualifyNow(count, details); return; }
    } catch (e) {
      // Backend unreachable - local count is kept for this session.
    }
    if (count >= MAX_VIOLATIONS) { disqualifyNow(count, details); return; }
    setViolationAlert({ type, count });
  }, [exitFullscreen, load]);

  const recordRef = useRef(recordViolation);
  useEffect(() => { recordRef.current = recordViolation; }, [recordViolation]);

  // Register browser-event listeners only while the assessment is active.
  useEffect(() => {
    if (!taking || result) return undefined;

    const onVisibility = () => { if (document.hidden) recordRef.current('tab_switch'); };
    const onBlur = () => { if (!document.hidden) recordRef.current('window_switch'); };
    const onFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) {
        fullscreenGrantedRef.current = true;
        setFsWarning('');
      } else if (fullscreenGrantedRef.current && !submittedRef.current && !suppressViolationsRef.current) {
        recordRef.current('fullscreen_exit');
      }
    };
    window.history.pushState({ collegeAssessment: true }, '');
    const onPopState = () => {
      if (submittedRef.current || suppressViolationsRef.current) return;
      window.history.pushState({ collegeAssessment: true }, '');
      recordRef.current('window_switch');
    };
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [taking, result]);

  const acknowledgeWarning = async () => {
    setViolationAlert(null);
    if (!document.fullscreenElement && fullscreenGrantedRef.current) {
      await requestFullscreen();
    }
  };

  const beginAssessment = () => {
    const a = pendingInstr;
    if (!a || !agreedInstr) return;
    requestFullscreen(); // from the click gesture; never blocks the start
    setPendingInstr(null);
    startAssessment(a);
  };

  const statusBadge = (a) => {
    if (a.status === 'disqualified') return <span className="badge bg-danger">Disqualified</span>;
    if (a.status === 'submitted') return <span className="badge bg-success">Completed</span>;
    if (a.status === 'available') return <span className="badge bg-primary">Available</span>;
    if (a.status === 'upcoming') return <span className="badge bg-warning text-dark">Upcoming</span>;
    return <span className="badge bg-secondary">Expired</span>;
  };

  const isAnswered = (q) => (q.kind === 'programming'
    ? !!(codes[String(q.id)]?.code || '').trim()
    : !!answers[String(q.id)]);

  const clearResponse = (q) => {
    if (q.kind === 'programming') {
      setCodes((p) => ({ ...p, [String(q.id)]: { ...(p[String(q.id)] || { language: 'python' }), code: '' } }));
    } else {
      setAnswers((p) => {
        const next = { ...p };
        delete next[String(q.id)];
        return next;
      });
    }
  };

  const renderQuestionBody = (q, readOnly) => {
    if (q.kind === 'mcq') {
      return (
        <div className="d-grid gap-2">
          {['A', 'B', 'C', 'D'].map((opt) => {
            const text = q[`option_${opt.toLowerCase()}`];
            const selected = answers[String(q.id)] === opt;
            return (
              <label key={opt} className="d-flex align-items-center gap-2 p-3 rounded-3"
                style={{
                  background: selected ? 'rgba(79,70,229,0.1)' : '#fff',
                  border: selected ? '2px solid #4F46E5' : '2px solid #e5e7eb',
                  color: '#374151', fontSize: 14, cursor: readOnly ? 'default' : 'pointer', marginBottom: 0,
                }}>
                <input type="radio" name={`question-${q.id}`} value={opt} disabled={readOnly}
                  checked={selected}
                  onChange={() => setAnswers((p) => ({ ...p, [String(q.id)]: opt }))} />
                <span><strong className="me-2">{opt}.</strong>{text}</span>
              </label>
            );
          })}
        </div>
      );
    }
    return (
      <>
        <h6 className="fw-bold" style={{ fontSize: 15 }}>{q.title}</h6>
        <p style={{ fontSize: 13.5, lineHeight: 1.65, color: '#374151', whiteSpace: 'pre-wrap' }}>{q.description}</p>
        {q.input_format && <><div className="small fw-bold text-muted">Input Format</div><pre className="ca-sample-pre">{q.input_format}</pre></>}
        {q.output_format && <><div className="small fw-bold text-muted">Output Format</div><pre className="ca-sample-pre">{q.output_format}</pre></>}
        {q.constraints && <><div className="small fw-bold text-muted">Constraints</div><pre className="ca-sample-pre">{q.constraints}</pre></>}
        {q.sample_input !== null && q.sample_input !== undefined && q.sample_input !== '' && (
          <><div className="small fw-bold text-muted">Sample Input</div><pre className="ca-sample-pre">{q.sample_input}</pre></>
        )}
        {q.sample_output !== null && q.sample_output !== undefined && q.sample_output !== '' && (
          <><div className="small fw-bold text-muted">Sample Output</div><pre className="ca-sample-pre">{q.sample_output}</pre></>
        )}
        <label className="form-label fw-semibold mt-2" style={{ fontSize: 12 }}>Your Solution</label>
        <CodeEditor
          value={codes[String(q.id)]?.code || ''}
          language={codes[String(q.id)]?.language || q.language || 'python'}
          disabled={readOnly}
          placeholder="Write your code here..."
          languages={CODE_LANGS}
          onLanguageChange={(lang) => setCodes((p) => ({ ...p, [String(q.id)]: { ...p[String(q.id)], language: lang } }))}
          onChange={(code) => setCodes((p) => ({ ...p, [String(q.id)]: { ...(p[String(q.id)] || { language: q.language || 'python' }), code } }))} />
        <ProgTestPanel key={q.id} assessmentId={taking?.id} questionId={q.id}
          publicCases={q.public_test_cases || []}
          language={codes[String(q.id)]?.language || q.language || 'python'}
          code={codes[String(q.id)]?.code || ''}
          readOnly={readOnly}
          reviewEntry={taking?.code_answers?.[String(q.id)] || null} />
      </>
    );
  };

  const questions = taking?.questions || [];
  const currentQ = questions[currentIdx];
  const answeredCount = questions.filter(isAnswered).length;

  return (
    <div style={{ background: '#f0f2f5', minHeight: '100vh' }}>
      <div className="container py-4">
        <div className="d-flex align-items-center gap-3 mb-4">
          <span style={{ width: 46, height: 46, borderRadius: 13, background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <i className="bi bi-mortarboard text-white" style={{ fontSize: 22 }}></i>
          </span>
          <div>
            <h4 className="fw-bold mb-0">Assessment</h4>
            <p className="text-muted mb-0" style={{ fontSize: 13 }}>Assessments assigned to you by your college</p>
          </div>
        </div>

        {error && <div className="alert alert-danger py-2" style={{ fontSize: 13 }}>{error}</div>}

        {/* Assessment instructions gate (mirrors CodeArena): Start is
            enabled only after agreeing; the click also requests fullscreen. */}
        {pendingInstr && (
          <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
            style={{ background: 'rgba(15,23,42,0.65)', zIndex: 2000 }}>
            <div className="card mx-3" style={{ borderRadius: 16, border: 'none', maxWidth: 560, width: '100%', maxHeight: '92vh', overflowY: 'auto' }}>
              <div className="card-body p-4 p-md-5 text-center">
                <i className="bi bi-shield-lock" style={{ fontSize: 40, color: '#4F46E5' }}></i>
                <h5 className="fw-bold mt-2 mb-1">Assessment Instructions</h5>
                <p className="text-muted mb-3" style={{ fontSize: 13 }}>
                  {pendingInstr.name} · {pendingInstr.subject || 'Assessment'} · {pendingInstr.question_count || 0} questions · {pendingInstr.duration_minutes || 60} minutes · {pendingInstr.total_marks || 0} marks
                </p>
                <ul className="text-start mb-4" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.8 }}>
                  <li>Clicking <strong>Start Assessment</strong> enters full-screen mode. Stay inside the assessment until you submit — other app pages are locked during the assessment.</li>
                  <li>Do not switch tabs, leave the browser window, exit full-screen, or try to navigate away. These are recorded as malpractice violations.</li>
                  <li><strong>Violation 1</strong> and <strong>Violation 2</strong> show a warning and you may continue. The <strong>3rd violation stops the assessment immediately</strong> and marks it <strong>Malpractice – Disqualified</strong>. No marks are awarded.</li>
                  <li>The timer starts the first time you start and cannot be extended by refreshing. Refreshing resumes this same attempt with the same violation count.</li>
                  <li>Once you submit, your answers cannot be changed.</li>
                </ul>
                {fsWarning && <div className="alert alert-warning text-start" style={{ fontSize: 13 }}>{fsWarning}</div>}
                <div className="form-check text-start mb-3">
                  <input type="checkbox" className="form-check-input" id="college-assessment-agreement"
                    checked={agreedInstr} onChange={(e) => setAgreedInstr(e.target.checked)} />
                  <label className="form-check-label" htmlFor="college-assessment-agreement" style={{ fontSize: 13 }}>
                    I have read and agree to the assessment instructions.
                  </label>
                </div>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-outline-secondary px-3 py-2" style={{ borderRadius: 10, fontSize: 13 }}
                    onClick={() => setPendingInstr(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-primary px-4 py-2 flex-grow-1" disabled={!agreedInstr}
                    onClick={beginAssessment}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                    <i className="bi bi-play-circle me-2"></i>Start Assessment
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Malpractice warning modal (same behaviour as CodeArena) */}
        {violationAlert && (
          <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
            style={{ background: 'rgba(15,23,42,0.65)', zIndex: 2000 }}>
            <div className="card mx-3" style={{ borderRadius: 16, border: 'none', maxWidth: 480, width: '100%' }}>
              <div className="card-body p-4 text-center">
                <div style={{ height: 5, borderRadius: 999, background: '#F59E0B', marginBottom: 16 }}></div>
                <i className="bi bi-exclamation-triangle" style={{ fontSize: 40, color: '#F59E0B' }}></i>
                <h5 className="fw-bold mt-2 mb-2" style={{ color: '#991B1B' }}>
                  Warning {violationAlert.count}: Malpractice Violation
                </h5>
                <p className="mb-1" style={{ fontSize: 16, color: '#374151', fontWeight: 700 }}>
                  Violation Count: {violationAlert.count}/{MAX_VIOLATIONS}
                </p>
                <p className="mb-1" style={{ fontSize: 13, fontWeight: 600 }}>
                  {VIOLATION_LABELS[violationAlert.type] || 'Violation detected'}
                </p>
                <p className="mb-3" style={{ fontSize: 13, color: '#6b7280' }}>
                  {violationAlert.count === 1
                    ? `Warning 1: ${VIOLATION_LABELS[violationAlert.type] || 'Violation detected'}. Please stay on the assessment screen. Another violation will be recorded.`
                    : 'Warning 2: Another malpractice violation detected. One more violation will disqualify your assessment.'}
                </p>
                <button type="button" className="btn btn-danger px-4 py-2" onClick={acknowledgeWarning}
                  style={{ borderRadius: 10, fontSize: 13, fontWeight: 600 }}>
                  <i className="bi bi-shield-check me-2"></i>I Understand — Continue Assessment
                </button>
              </div>
            </div>
          </div>
        )}

        {!taking ? (
          loading ? (
            <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}><LoadingSpinner /></div>
          ) : assessments.length === 0 ? (
            <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
              <i className="bi bi-clipboard-check" style={{ fontSize: 44, color: '#c7d2fe', display: 'block', marginBottom: 12 }}></i>
              <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>No assessments are assigned to you yet. Please contact your college admin.</p>
            </div>
          ) : (
            <div className="row g-3">
              {assessments.map((a) => (
                <div key={a.id} className="col-12 col-md-6 col-xl-4">
                  <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6', background: '#fff' }}>
                    <div className="card-body p-4 d-flex flex-column">
                      <div className="d-flex justify-content-between align-items-start mb-2 gap-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 15, lineHeight: 1.35 }}>{a.name}</h6>
                        {statusBadge(a)}
                      </div>
                      <div className="text-muted mb-3 flex-grow-1" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                        {a.subject && <div>Subject: {a.subject}</div>}
                        <div><i className="bi bi-question-circle me-1"></i>{a.question_count} questions · {a.total_marks} marks</div>
                        <div><i className="bi bi-clock me-1"></i>{a.duration_minutes} minutes</div>
                        <div><i className="bi bi-calendar-event me-1"></i>
                          {a.end_at ? `Deadline: ${fmtDateTime(a.end_at)}` : 'No deadline set'}
                        </div>
                        {a.status === 'submitted' && a.result_visible && a.score !== undefined && (
                          <div className="fw-bold mt-1" style={{ color: a.passed ? '#059669' : '#DC2626' }}>
                            Score: {a.score} / {a.total_marks} · {a.passed ? 'Passed' : 'Failed'}
                          </div>
                        )}
                        {a.status === 'submitted' && !a.result_visible && (
                          <div className="fw-semibold mt-1 text-muted">Result will be visible when your college releases it.</div>
                        )}
                      </div>
                      {a.status === 'available' && (
                        <button type="button" className="btn btn-primary w-100" onClick={() => { setPendingInstr(a); setAgreedInstr(false); setError(''); }}
                          style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13, padding: '9px 16px' }}>
                          <i className="bi bi-play-circle me-1"></i>Start Assessment
                        </button>
                      )}
                      {a.status === 'submitted' && (
                        <button type="button" className="btn btn-outline-primary w-100" onClick={() => startAssessment(a)}
                          style={{ borderRadius: 10, fontSize: 13, padding: '9px 16px' }}>
                          <i className="bi bi-eye me-1"></i>View Submission
                        </button>
                      )}
                      {a.status === 'disqualified' && (
                        <button type="button" className="btn btn-outline-danger w-100" onClick={() => startAssessment(a)}
                          style={{ borderRadius: 10, fontSize: 13, padding: '9px 16px' }}>
                          <i className="bi bi-shield-exclamation me-1"></i>View Submission
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : result ? (
          // ---- Result / review after submission (read-only) ----
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4 d-flex align-items-center gap-2 flex-wrap">
                  <div className="flex-grow-1">
                    <h5 className="fw-bold mb-0">{taking.name}</h5>
                    <span className="text-muted small">{taking.subject || 'Assessment'} · {(taking.questions || []).length} questions · {taking.total_marks} marks</span>
                  </div>
                  <button type="button" className="btn btn-sm btn-outline-secondary" style={{ borderRadius: 8, fontSize: 12 }}
                    onClick={() => { setTaking(null); setResult(null); submittedRef.current = false; }}>
                    <i className="bi bi-arrow-left me-1"></i>Back
                  </button>
                </div>
              </div>

              <div className="card mb-4 text-center" style={{ borderRadius: 16, border: `2px solid ${result.result_visible === false ? '#F59E0B' : result.passed ? '#10B981' : '#EF4444'}`, background: result.result_visible === false ? '#fffbeb' : result.passed ? '#f0fdf4' : '#fef2f2' }}>
                <div className="card-body p-4">
                  {result.disqualified ? (
                    <>
                      <i className="bi bi-shield-exclamation" style={{ fontSize: 40, color: '#DC2626' }}></i>
                      <h5 className="fw-bold mt-2 mb-1" style={{ color: '#991B1B' }}>Disqualified Due to Malpractice</h5>
                      <p className="mb-1" style={{ fontSize: 13.5, color: '#7f1d1d' }}>
                        Your assessment has been disqualified after {result.violation_count || violationCount} malpractice violation(s) (tab switching, window switching, or exiting full-screen). No marks are awarded for this attempt.
                      </p>
                      {(result.violation_details || violationDetails || []).length > 0 && (
                        <div className="mt-2" style={{ fontSize: 12.5, color: '#991b1b' }}>
                          {(result.violation_details || violationDetails || []).map((v, i) => (
                            <div key={i}>Violation {i + 1}: {VIOLATION_LABELS[v.event_type] || v.event_type}{v.at ? ` · ${fmtDateTime(v.at)}` : ''}</div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : result.result_visible === false ? (
                    <>
                      <i className="bi bi-hourglass-split" style={{ fontSize: 40, color: '#D97706' }}></i>
                      <h5 className="fw-bold mt-2 mb-1" style={{ color: '#92400e' }}>Submitted Successfully</h5>
                      <p className="mb-0" style={{ fontSize: 13, color: '#92400e' }}>Your answers are recorded. Your result will be visible when your college releases it.</p>
                    </>
                  ) : (
                    <>
                      <i className={`bi ${result.passed ? 'bi-trophy-fill' : 'bi-x-circle-fill'}`} style={{ fontSize: 40, color: result.passed ? '#F59E0B' : '#DC2626' }}></i>
                      <h5 className="fw-bold mt-2 mb-1" style={{ color: result.passed ? '#065f46' : '#991B1B' }}>
                        {result.passed ? 'Passed 🎉' : 'Not Passed — keep practising'}
                      </h5>
                      <div className="fw-bold" style={{ fontSize: 20 }}>{result.score} / {result.total_marks}</div>
                      <div className="text-muted" style={{ fontSize: 12.5 }}>
                        Passing marks: {result.passing_threshold ?? result.passing_marks} · Submitted {result.submitted_at ? fmtDateTime(result.submitted_at) : ''}
                      </div>
                      {result.review && (
                        <div className="d-flex justify-content-center gap-2 flex-wrap mt-3" style={{ fontSize: 12.5 }}>
                          <span className="badge" style={{ background: '#e0e7ff', color: '#3730a3', padding: '7px 12px' }}>Total Questions: {result.review.total_questions}</span>
                          <span className="badge" style={{ background: '#d1fae5', color: '#065f46', padding: '7px 12px' }}>Correct: {result.review.correct_answers}</span>
                          <span className="badge" style={{ background: '#fee2e2', color: '#991b1b', padding: '7px 12px' }}>Wrong: {result.review.wrong_answers}</span>
                          <span className="badge" style={{ background: '#fef3c7', color: '#92400e', padding: '7px 12px' }}>Unanswered: {result.review.unanswered_questions}</span>
                          <span className="badge bg-light text-dark border" style={{ padding: '7px 12px' }}>Obtained: {result.review.obtained_marks} / {result.review.total_marks}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {!result.disqualified && (taking.questions || []).map((q, idx) => {
                const selected = q.selected_option || answers[String(q.id)] || '';
                // Normalize correct answer to a letter even if stored as
                // option text, so the review never shows an empty value.
                const resolveCorrect = () => {
                  const raw = String(q.correct_option || '').trim();
                  if (/^[A-D]$/i.test(raw)) return raw.toUpperCase();
                  const idx2 = ['A', 'B', 'C', 'D'].findIndex((L) => String(q[`option_${L.toLowerCase()}`] || '').trim().toLowerCase() === raw.toLowerCase());
                  return idx2 >= 0 ? 'ABCD'[idx2] : raw;
                };
                const correctLetter = resolveCorrect();
                const status = q.status || (q.kind === 'mcq'
                  ? (!selected ? 'unanswered' : (String(selected).trim().toUpperCase() === correctLetter ? 'correct' : 'wrong'))
                  : (result.code_answers?.[String(q.id)]?.passed ? 'correct' : 'wrong'));
                const statusMeta = status === 'correct'
                  ? { label: 'CORRECT', bg: '#059669' }
                  : status === 'unanswered'
                    ? { label: 'UNANSWERED', bg: '#D97706' }
                    : { label: 'WRONG', bg: '#DC2626' };
                const optText = (letter) => (letter ? q[`option_${letter.toLowerCase()}`] || '' : '');
                return (
                <div key={`${q.kind}-${q.id}`} className="card mb-3" style={{ borderRadius: 16, border: q.kind === 'mcq' ? `2px solid ${statusMeta.bg}` : 'none' }}>
                  <div className="card-body p-4">
                    <div className="d-flex gap-2 mb-2 flex-wrap">
                      <span className="badge bg-primary" style={{ fontSize: 11 }}>Q{idx + 1}</span>
                      <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.kind === 'programming' ? 'Programming' : (q.qtype || 'MCQ')}</span>
                      <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.difficulty}</span>
                      <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.marks} mark(s)</span>
                    </div>
                    {q.kind === 'mcq'
                      ? <p className="fw-semibold" style={{ fontSize: 14.5 }}>{q.question_text}</p>
                      : null}
                    {renderQuestionBody(q, true)}
                    {q.kind === 'mcq' && (
                      <div className="mt-3 pt-3" style={{ borderTop: '1px solid #f3f4f6', fontSize: 13.5 }}>
                        <div>
                          <span className="text-muted">Student Selected Answer: </span>
                          <span className="fw-semibold" style={{ color: status === 'correct' ? '#047857' : status === 'wrong' ? '#b91c1c' : '#92400e' }}>
                            {selected ? `${selected}. ${optText(selected)}` : 'Not Answered'}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted">Correct Answer: </span>
                          <span className="fw-semibold" style={{ color: '#047857' }}>{correctLetter ? `${correctLetter}. ${optText(correctLetter)}` : (optText(q.correct_option) || q.correct_option || '—')}</span>
                        </div>
                        <div className="mt-2">
                          <span className="badge" style={{ background: statusMeta.bg, fontSize: 11.5, padding: '5px 12px' }}>
                            <i className={`bi ${status === 'correct' ? 'bi-check-circle-fill' : status === 'unanswered' ? 'bi-dash-circle-fill' : 'bi-x-circle-fill'} me-1`}></i>
                            Status: {statusMeta.label}
                          </span>
                        </div>
                      </div>
                    )}
                    {q.kind === 'programming' && result.code_answers?.[String(q.id)] && (
                      <div className="mt-2">
                        {(result.code_answers[String(q.id)].results || []).map((r, i) => (
                          <div key={i} className="small py-1">
                            <i className={`bi ${r.passed ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} me-1`}></i>
                            Test {i + 1}: {r.passed ? 'Passed' : 'Failed'}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        ) : (
          // ---- Interactive examination screen (one question at a time) ----
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4 d-flex align-items-center gap-2 flex-wrap">
                  <div className="flex-grow-1" style={{ minWidth: 200 }}>
                    <h5 className="fw-bold mb-0">{taking.name}</h5>
                    <span className="text-muted small">{taking.subject || 'Assessment'} · {questions.length} questions · {taking.total_marks} marks</span>
                  </div>
                  <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 12, padding: '7px 12px' }}>
                    Question {questions.length ? currentIdx + 1 : 0} of {questions.length}
                  </span>
                  <span className="badge" style={{ background: (secondsLeft ?? 9999) < 60 ? '#fef2f2' : '#f0fdf4', color: (secondsLeft ?? 9999) < 60 ? '#dc2626' : '#16a34a', fontSize: 13, padding: '7px 14px' }}>
                    <i className="bi bi-clock me-1"></i>{fmtClock(secondsLeft)}
                  </span>
                  <span className="badge" style={{ background: violationCount >= MAX_VIOLATIONS ? '#fef2f2' : violationCount > 0 ? '#fffbeb' : '#f0fdf4', color: violationCount >= MAX_VIOLATIONS ? '#dc2626' : violationCount > 0 ? '#d97706' : '#16a34a', fontSize: 12, padding: '7px 12px' }}>
                    <i className="bi bi-exclamation-triangle me-1"></i>{violationCount > 0 ? `Violation ${violationCount}/${MAX_VIOLATIONS}` : 'Violations: 0'}
                  </span>
                  <span className="badge" style={{ background: '#eef2ff', color: '#4F46E5', fontSize: 12, padding: '7px 12px' }}>
                    <i className="bi bi-arrows-fullscreen me-1"></i>Full-Screen Assessment{isFullscreen ? ' Active' : ''}
                  </span>
                  <button type="button" className="btn btn-sm btn-outline-secondary" style={{ borderRadius: 8, fontSize: 12 }}
                    disabled title="Submit the assessment to finish"
                    onClick={() => { setTaking(null); setAttemptStartedAt(null); submittedRef.current = false; }}>
                    <i className="bi bi-arrow-left me-1"></i>Back
                  </button>
                </div>
                <div className="px-4 pb-3">
                  <div className="progress" style={{ height: 8 }}>
                    <div className="progress-bar" style={{ width: `${questions.length ? ((currentIdx + 1) / questions.length) * 100 : 0}%` }}></div>
                  </div>
                  <div className="text-muted mt-1" style={{ fontSize: 12 }}>
                    Answered {answeredCount} of {questions.length} · Time remaining {fmtClock(secondsLeft)}
                  </div>
                </div>
              </div>

              {currentQ ? (
                <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <div className="d-flex gap-2 mb-3 flex-wrap">
                      <span className="badge bg-primary" style={{ fontSize: 11 }}>Q{currentIdx + 1}</span>
                      <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{currentQ.kind === 'programming' ? 'Programming' : (currentQ.qtype || 'MCQ')}</span>
                      <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{currentQ.difficulty}</span>
                      <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{currentQ.marks} mark(s)</span>
                    </div>
                    {currentQ.kind === 'mcq' && (
                      <p className="fw-semibold" style={{ fontSize: 16, lineHeight: 1.55 }}>{currentQ.question_text}</p>
                    )}
                    {renderQuestionBody(currentQ, false)}
                  </div>
                </div>
              ) : (
                <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4 text-center text-muted">No questions in this assessment yet.</div>
                </div>
              )}

              <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <div className="fw-bold mb-2" style={{ fontSize: 13.5 }}>Question Navigation</div>
                  <div className="d-flex flex-wrap gap-2 mb-2">
                    {questions.map((q, i) => {
                      const isCurrent = i === currentIdx;
                      const answered = isAnswered(q);
                      return (
                        <button key={`${q.kind}-${q.id}`} type="button" onClick={() => setCurrentIdx(i)}
                          className="btn btn-sm rounded-circle"
                          style={{
                            width: 38, height: 38, fontSize: 13, padding: 0, fontWeight: 600,
                            background: answered ? '#16a34a' : '#fff',
                            color: answered ? '#fff' : '#374151',
                            border: isCurrent ? '3px solid #4F46E5' : '2px solid #e5e7eb',
                          }}>
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                  <div className="d-flex gap-3 flex-wrap text-muted" style={{ fontSize: 12 }}>
                    <span><span className="badge" style={{ background: '#16a34a' }}>Answered</span></span>
                    <span><span className="badge bg-light text-dark border">Not Answered</span></span>
                    <span><span className="badge" style={{ background: '#4F46E5' }}>Current</span></span>
                  </div>
                </div>
              </div>

              <div className="d-flex gap-2 flex-wrap justify-content-between mb-4">
                <div className="d-flex gap-2 flex-wrap">
                  <button type="button" className="btn btn-outline-secondary px-3 py-2" style={{ borderRadius: 10, fontSize: 13 }}
                    disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}>
                    <i className="bi bi-arrow-left me-1"></i>Previous
                  </button>
                  <button type="button" className="btn btn-outline-primary px-3 py-2" style={{ borderRadius: 10, fontSize: 13 }}
                    disabled={currentIdx >= questions.length - 1} onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}>
                    Save &amp; Next<i className="bi bi-arrow-right ms-1"></i>
                  </button>
                  <button type="button" className="btn btn-outline-danger px-3 py-2" style={{ borderRadius: 10, fontSize: 13 }}
                    disabled={!currentQ} onClick={() => currentQ && clearResponse(currentQ)}>
                    <i className="bi bi-eraser me-1"></i>Clear Response
                  </button>
                </div>
                <button type="button" className="btn btn-success px-4 py-2" disabled={submitting || questions.length === 0} onClick={() => handleSubmit(false)}
                  style={{ borderRadius: 10, fontSize: 14, fontWeight: 600, background: '#10B981', border: 'none' }}>
                  {submitting ? <span><span className="spinner-border spinner-border-sm me-2"></span>Submitting...</span> : <span><i className="bi bi-check2-circle me-2"></i>Submit Assessment</span>}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CollegeStudentAssessments;
