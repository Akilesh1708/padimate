import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { quizAPI } from '../services/api';
import { getUser } from '../services/auth';

const QUIZ_DURATION_SECONDS = 40 * 60;
// Three-violation rule: violations 1-2 warn and the user continues;
// violation 3 stops the assessment immediately as malpractice.
const MAX_VIOLATIONS = 3;

const VIOLATION_LABELS = {
  tab_switch: 'Tab switching detected',
  window_switch: 'Window switching detected',
  fullscreen_exit: 'Full-screen mode exited',
  visibility_hidden: 'Page became inactive',
  copy_paste: 'Copy/paste is not allowed during the assessment',
  right_click: 'Right-click is disabled during the assessment',
};

function TakeQuiz() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const user = getUser();
  const userId = user?.id;

  const [phase, setPhase] = useState('ready'); // ready | loading | active
  const [readyTitle, setReadyTitle] = useState(location.state?.quizTitle || '');
  const [quiz, setQuiz] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(null);
  const [violationCount, setViolationCount] = useState(0);
  const [violationAlert, setViolationAlert] = useState(null); // { type, count }
  const [fsWarning, setFsWarning] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [agreed, setAgreed] = useState(false); // instructions checkbox gate
  const [prepareState, setPrepareState] = useState('idle'); // idle | loading | ready | failed
  const difficulty = (() => {
    const d = String(location.state?.difficulty || '').trim().toLowerCase();
    if (d === 'easy') return 'easy';
    if (['medium_difficult', 'medium & difficult', 'medium and difficult', 'medium', 'hard'].includes(d)) return 'medium_difficult';
    return null;
  })();
  const difficultyLabel = difficulty === 'easy' ? 'Easy' : difficulty === 'medium_difficult' ? 'Medium & Difficult' : null;
  const difficultyParams = difficulty ? { difficulty } : {};

  const startedAtRef = useRef(null);
  const submittingRef = useRef(false);
  const submittedRef = useRef(false);
  const attemptIdRef = useRef(null);
  const violationCountRef = useRef(0);
  const fullscreenGrantedRef = useRef(false);
  const suppressViolationsRef = useRef(false);
  const lastViolationRef = useRef({ ts: 0, group: '' });

  useEffect(() => { attemptIdRef.current = attemptId; }, [attemptId]);

  // ---- Fullscreen helpers (must be called from a user-gesture handler) ----
  const requestFullscreen = async () => {
    try {
      if (document.fullscreenElement) { setIsFullscreen(true); fullscreenGrantedRef.current = true; return true; }
      if (!document.documentElement.requestFullscreen) throw new Error('unsupported');
      // Some embedded browsers leave the promise pending forever; never block
      // the assessment on it - race it against a short timeout.
      const request = document.documentElement.requestFullscreen()
        .then(() => 'ok')
        .catch(() => 'err');
      const timedOut = new Promise((resolve) => setTimeout(() => resolve('timeout'), 1500));
      const result = await Promise.race([request, timedOut]);
      if (result === 'ok') {
        fullscreenGrantedRef.current = true;
        setIsFullscreen(true);
        setFsWarning('');
        return true;
      }
      // Refused or timed out: continue windowed; a later fullscreenchange
      // event will mark it granted if the browser honours the request late.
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

  // ---- Apply a server attempt payload (prepared or started) to state ----
  const applyAttemptData = (data) => {
    setQuiz(data);
    setAttemptId(data.attempt_id || null);
    attemptIdRef.current = data.attempt_id || null;
    const vc = data.violation_count || 0;
    violationCountRef.current = vc;
    setViolationCount(vc);

    // Backend timestamps are UTC without a zone designator; browsers would
    // parse them as local time, so append 'Z' when no zone is present.
    let startedAt = NaN;
    if (data.started_at) {
      let iso = String(data.started_at).trim();
      if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(iso)) iso += 'Z';
      startedAt = Date.parse(iso);
    }
    startedAtRef.current = Number.isFinite(startedAt) ? startedAt : Date.now();

    const limitSeconds = (data.time_limit && data.time_limit > 0)
      ? data.time_limit * 60
      : QUIZ_DURATION_SECONDS;
    const remaining = Math.max(0, Math.ceil((startedAtRef.current + limitSeconds * 1000 - Date.now()) / 1000));
    setTimeLeft(remaining);
    setPhase('active');
    return data;
  };

  // Direct load (creates/starts the attempt server-side). Used as fallback
  // when pre-preparation has not finished or failed.
  const loadAttempt = useCallback(async () => {
    const res = await quizAPI.getById(id, { params: difficultyParams, timeout: 300000 });
    return applyAttemptData(res.data);
  }, [id, difficulty]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Pre-prepare on mount: reserve 30 unseen questions while the user
  // reads the instructions. The server attempt stays 'prepared' (timer not
  // started) until Start Quiz calls /begin, so display is then instant.
  const preparedRef = useRef(null);
  const prepareStartedRef = useRef(false);
  const preparePromiseRef = useRef(null);
  useEffect(() => {
    if (prepareStartedRef.current) return;
    prepareStartedRef.current = true;
    setPrepareState('loading');
    preparePromiseRef.current = quizAPI.getById(id, { params: { prepare: 1, ...difficultyParams }, timeout: 300000 })
      .then((res) => { preparedRef.current = res.data; setPrepareState('ready'); })
      .catch((err) => {
        setPrepareState('failed');
        if (err?.response?.status === 400 && (err.response.data?.insufficient_questions || err.response.data?.no_new_questions)) {
          setLoadError(err.response.data.error);
        }
      });
  }, [id]);

  const startingRef = useRef(false);

  const startAssessment = async () => {
    if (!agreed) return; // instructions must be acknowledged first
    if (startingRef.current) return; // prevent duplicate start requests
    startingRef.current = true;
    setLoadError('');
    setPhase('loading');
    // Request fullscreen from this click (user gesture) WITHOUT blocking on
    // it - the prepared attempt begins in parallel and displays immediately.
    requestFullscreen();
    try {
      // If preparation is still in flight, wait for THAT request instead of
      // firing a duplicate direct load.
      if (!preparedRef.current?.attempt_id && preparePromiseRef.current) {
        try { await preparePromiseRef.current; } catch (e) { /* fall through to direct load */ }
      }
      let data;
      if (preparedRef.current?.attempt_id) {
        const res = await quizAPI.begin(id, { attempt_id: preparedRef.current.attempt_id }, { timeout: 30000 });
        data = applyAttemptData(res.data);
      } else {
        data = await loadAttempt();
      }
      if (data?.terminated) {
        // Attempt was already terminated by a 3rd violation in a previous
        // session - finish its forced submission now.
        setTimeout(() => submitRef.current(true, { malpractice: true }), 100);
      }
    } catch (err) {
      exitFullscreen();
      startingRef.current = false;
      const timedOut = err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '');
      setLoadError(timedOut
        ? 'Quiz preparation timed out. The server may still be preparing your questions — please click Start Quiz again; any prepared attempt will resume safely.'
        : (err.response?.data?.error || 'Failed to load quiz. Please try again.'));
      setPhase('ready'); // always stop the loading indicator
    }
  };

  const submitQuiz = useCallback(async (auto = false, opts = {}) => {
    if (submittingRef.current || submittedRef.current) return;
    if (!auto) {
      suppressViolationsRef.current = true;
      const confirmed = window.confirm('Are you sure you want to submit?');
      suppressViolationsRef.current = false;
      if (!confirmed) return;
    }
    submittingRef.current = true;
    submittedRef.current = true;
    setSubmitting(true);

    const startedMs = startedAtRef.current || Date.now();
    const totalTime = Math.min(
      QUIZ_DURATION_SECONDS,
      Math.max(0, (Date.now() - startedMs) / 1000),
    );
    try {
      const res = await quizAPI.submit(id, {
        student_id: userId,
        attempt_id: attemptIdRef.current || attemptId,
        answers,
        response_time: totalTime,
        malpractice: Boolean(opts.malpractice) || violationCountRef.current >= MAX_VIOLATIONS,
        malpractice_reason: opts.reason || (violationCountRef.current >= MAX_VIOLATIONS
          ? `Assessment disqualified after ${violationCountRef.current} violations.`
          : violationCountRef.current >= 1
            ? `Assessment marked malpractice: submitted with ${violationCountRef.current} recorded violation(s).`
            : ''),
        violation_count: violationCountRef.current,
      });
      exitFullscreen();
      navigate(`/quiz/result/${id}`, { state: { result: res.data, quizTitle: quiz?.title, questions: quiz?.questions } });
    } catch (err) {
      submittingRef.current = false;
      submittedRef.current = false;
      suppressViolationsRef.current = false;
      setSubmitting(false);
      setViolationAlert(null);
      alert(err.response?.data?.error || 'Failed to submit quiz');
    }
  }, [id, userId, answers, attemptId, navigate, quiz, exitFullscreen]);

  const submitRef = useRef(submitQuiz);
  useEffect(() => { submitRef.current = submitQuiz; }, [submitQuiz]);

  const handleSubmit = useCallback(() => submitRef.current(false), []);

  // ---- Malpractice detection (server-persisted count; refresh cannot reset it) ----
  const recordViolation = useCallback(async (type) => {
    if (submittedRef.current || submittingRef.current || suppressViolationsRef.current) return;
    if (!attemptIdRef.current) return;

    const group = ['tab_switch', 'window_switch', 'visibility_hidden'].includes(type) ? 'focus' : type;
    const now = Date.now();
    const last = lastViolationRef.current;
    if (last.group === group && now - last.ts < 2000) return; // same burst - count once
    // Startup grace: entering fullscreen at assessment start can fire a
    // transient blur/visibility event in some browsers - ignore events in
    // the first 2 seconds so a legitimate start is never disqualified.
    if (startedAtRef.current && now - startedAtRef.current < 2000) return;
    lastViolationRef.current = { ts: now, group };

    // Optimistic local increment (server remains authoritative).
    violationCountRef.current += 1;
    const localCount = violationCountRef.current;
    setViolationCount(localCount);

    let count = localCount;
    try {
      const res = await quizAPI.recordViolation(id, { attempt_id: attemptIdRef.current, event_type: type });
      count = res.data.violation_count ?? localCount;
      violationCountRef.current = count;
      setViolationCount(count);
    } catch (e) {
      // Backend unreachable - keep the local count; the submit call sends
      // the final count and the backend records/validates it server-side.
    }

    // Disqualification threshold reached: stop the assessment immediately
    // (timer stops via submit) and save it as MALPRACTICE. Below the
    // threshold, show the warning and let the user continue.
    if (count >= MAX_VIOLATIONS) {
      suppressViolationsRef.current = true;
      submitRef.current(true, {
        malpractice: true,
        reason: `Assessment disqualified after ${count} violations (last: ${VIOLATION_LABELS[type] || type}).`,
      });
      return;
    }
    setViolationAlert({ type, count });
  }, [id]);

  const recordRef = useRef(recordViolation);
  useEffect(() => { recordRef.current = recordViolation; }, [recordViolation]);

  // Register browser-event listeners only while the assessment is active.
  useEffect(() => {
    if (phase !== 'active') return undefined;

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
    const onCopyPaste = (e) => { e.preventDefault(); recordRef.current('copy_paste'); };
    const onContextMenu = (e) => { e.preventDefault(); recordRef.current('right_click'); };
    // Block in-app/browser back-forward navigation while active: re-push the
    // assessment history entry and count it as a window-switch violation.
    // (The assessment route renders without the sidebar, so no dashboard
    // links exist to click; this covers the browser Back/Forward buttons.)
    window.history.pushState({ assessment: true }, '');
    const onPopState = () => {
      if (submittedRef.current || suppressViolationsRef.current) return;
      window.history.pushState({ assessment: true }, '');
      recordRef.current('window_switch');
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('copy', onCopyPaste);
    document.addEventListener('paste', onCopyPaste);
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('popstate', onPopState);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('copy', onCopyPaste);
      document.removeEventListener('paste', onCopyPaste);
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('popstate', onPopState);
    };
  }, [phase, attemptId]);

  // ---- 40-minute countdown anchored to the server attempt start ----
  useEffect(() => {
    if (phase !== 'active' || !quiz || timeLeft === null) return undefined;
    if (timeLeft <= 0) {
      submitRef.current(true);
      return undefined;
    }
    const endMs = (startedAtRef.current || Date.now()) + QUIZ_DURATION_SECONDS * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        submitRef.current(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, quiz]); // eslint-disable-line react-hooks/exhaustive-deps

  // Warn before accidental navigation away mid-attempt. The server keeps the
  // same attempt (and violation count) reserved, so returning resumes it.
  useEffect(() => {
    if (phase !== 'active') return undefined;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [phase]);

  // Cleanup listeners/timers/fullscreen on unmount
  useEffect(() => () => {
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (phase !== 'active' || violationAlert) return;
      if (e.key === 'ArrowRight' && currentQuestion < (quiz?.questions?.length || 0) - 1) {
        setCurrentQuestion(prev => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentQuestion > 0) {
        setCurrentQuestion(prev => prev - 1);
      } else if (e.key === 'Enter' && currentQuestion === (quiz?.questions?.length || 0) - 1) {
        handleSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentQuestion, quiz, handleSubmit, phase, violationAlert]);

  const handleAnswer = (questionId, answer) => {
    if (violationAlert) return;
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const formatTime = (seconds) => {
    const safe = Math.max(0, seconds || 0);
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const acknowledgeWarning = async () => {
    setViolationAlert(null);
    // If the violation was leaving full-screen, try to re-enter from this click.
    if (!document.fullscreenElement && fullscreenGrantedRef.current) {
      await requestFullscreen();
    }
  };

  // ---- Ready screen (Start Assessment -> fullscreen -> attempt) ----
  if (phase === 'ready' || phase === 'loading') {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: '#f0f2f5' }}>
        <div className="container" style={{ maxWidth: 560 }}>
          <div className="card" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-4 p-md-5 text-center">
              <i className="bi bi-shield-lock" style={{ fontSize: 44, color: '#4F46E5' }}></i>
              <h4 className="fw-bold mt-3 mb-2">{readyTitle || 'Quiz Assessment'}</h4>
              <p className="text-muted mb-4" style={{ fontSize: 13 }}>
                {'30 questions \u2022 40 minutes \u2022 Full-screen mode \u2022 No repeat questions' + (difficultyLabel ? ` \u2022 ${difficultyLabel} level` : '')}
              </p>
              <h6 className="fw-bold text-start mb-2" style={{ fontSize: 14 }}>Quiz Instructions</h6>
              <ul className="text-start mb-4" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.8 }}>
                <li>Read all questions carefully.</li>
                <li>Each question has only one correct answer.</li>
                <li>Do not switch tabs or leave fullscreen during the assessment.</li>
                <li>Do not refresh or close the assessment window.</li>
                <li>Violations (tab switch, leaving fullscreen, copy/paste, right-click) are recorded: the 1st and 2nd show a warning and you may continue; the <strong>3rd violation stops the assessment immediately</strong> and marks it <strong>Malpractice – Disqualified</strong>. Submitting after any violation also marks the assessment Disqualified.</li>
                <li>Complete the quiz within the given time.</li>
                <li>Once submitted, answers cannot be changed.</li>
              </ul>
              {loadError && <div className="alert alert-danger text-start" style={{ fontSize: 13 }}>{loadError}</div>}
              {fsWarning && phase === 'ready' && <div className="alert alert-warning text-start" style={{ fontSize: 13 }}>{fsWarning}</div>}
              <div className="form-check text-start mb-3">
                <input type="checkbox" className="form-check-input" id="instructionAgreement"
                  checked={agreed} onChange={(e) => setAgreed(e.target.checked)} disabled={phase === 'loading'} />
                <label className="form-check-label" htmlFor="instructionAgreement" style={{ fontSize: 13 }}>
                  I have read and understood all the instructions.
                </label>
              </div>
              {prepareState === 'loading' && (
                <p className="text-muted text-start mb-2" style={{ fontSize: 12 }}>
                  <span className="spinner-border spinner-border-sm me-2" style={{ width: 12, height: 12 }}></span>
                  Preparing your questions...
                </p>
              )}
              {prepareState === 'ready' && phase === 'ready' && (
                <p className="text-success text-start mb-2" style={{ fontSize: 12 }}>
                  <i className="bi bi-check-circle me-1"></i>Questions ready — click Start Quiz to begin instantly.
                </p>
              )}
              <button type="button" className="btn btn-primary px-4 py-3 w-100" disabled={phase === 'loading' || !agreed} onClick={startAssessment}
                style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, fontSize: 15, fontWeight: 600 }}>
                {phase === 'loading' ? <span className="spinner-border spinner-border-sm me-2"></span> : <i className="bi bi-play-circle me-2"></i>}
                {phase === 'loading' ? 'Preparing Assessment...' : 'Start Quiz'}
              </button>
              {phase === 'loading' && (
                <p className="text-muted mt-2 mb-0" style={{ fontSize: 12 }}>
                  Preparing your 30 questions — if new questions need to be generated, this may take a moment.
                </p>
              )}
              <button type="button" className="btn btn-outline-secondary mt-2 w-100" onClick={() => navigate('/quizzes')}
                style={{ borderRadius: 12, fontSize: 13 }}>
                <i className="bi bi-arrow-left me-1"></i>Back to Quizzes
              </button>
              <p className="text-muted mt-3 mb-0" style={{ fontSize: 11 }}>
                Note: browser-level detection cannot prevent using another device or applications outside the browser.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!quiz) return null;

  const questions = quiz.questions || [];
  const progress = questions.length ? ((Object.keys(answers).length / questions.length) * 100) : 0;
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="min-vh-100" style={{ background: '#f0f2f5', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div className="container py-4">
        <div className="row justify-content-center">
          <div className="col-md-8">
            {fsWarning && (
              <div className="alert alert-warning mb-3" style={{ fontSize: 13 }}>
                <i className="bi bi-exclamation-triangle me-2"></i>{fsWarning}
              </div>
            )}
            <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                  <div>
                    <h4 className="fw-bold mb-0" style={{ fontSize: 18 }}>{quiz.title}</h4>
                    <span className="text-muted small"><i className="bi bi-arrows-fullscreen me-1"></i>Full-Screen Assessment{isFullscreen ? ' Active' : ''}</span>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <span className="badge" style={{
                      background: violationCount >= MAX_VIOLATIONS ? '#fef2f2' : violationCount > 0 ? '#fffbeb' : '#f0fdf4',
                      color: violationCount >= MAX_VIOLATIONS ? '#dc2626' : violationCount > 0 ? '#d97706' : '#16a34a',
                      fontSize: 12, padding: '6px 12px',
                    }}>
                      <i className="bi bi-exclamation-triangle me-1"></i>{violationCount > 0 ? `Violation ${violationCount}` : 'Violations: 0'}
                    </span>
                    {timeLeft !== null && (
                      <span className="badge" style={{
                        background: timeLeft < 60 ? '#fef2f2' : '#f0fdf4',
                        color: timeLeft < 60 ? '#dc2626' : '#16a34a',
                        fontSize: 13, padding: '6px 14px',
                      }}>
                        <i className="bi bi-clock me-1"></i>{formatTime(timeLeft)}
                      </span>
                    )}
                    <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 13, padding: '6px 14px' }}>
                      <i className="bi bi-check-circle me-1"></i>{answeredCount}/{questions.length} answered
                    </span>
                  </div>
                </div>
                <div className="progress" style={{ height: 8, background: '#e5e7eb' }}>
                  <div className="progress-bar" style={{ width: `${progress}%`, borderRadius: 8, background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}></div>
                </div>
              </div>
            </div>

            <div className="card" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <span className="badge" style={{ background: '#f3f4f6', color: '#374151', fontSize: 12, padding: '6px 12px' }}>
                    <i className="bi bi-question-circle me-1"></i>Question {currentQuestion + 1} of {questions.length}
                  </span>
                  <span className="badge" style={{
                    background: questions[currentQuestion]?.difficulty === 'easy' ? '#f0fdf4' : questions[currentQuestion]?.difficulty === 'hard' ? '#fef2f2' : '#fffbeb',
                    color: questions[currentQuestion]?.difficulty === 'easy' ? '#16a34a' : questions[currentQuestion]?.difficulty === 'hard' ? '#dc2626' : '#d97706',
                    fontSize: 12, padding: '6px 12px',
                  }}>
                    <i className={`bi ${questions[currentQuestion]?.difficulty === 'easy' ? 'bi-emoji-smile' : questions[currentQuestion]?.difficulty === 'hard' ? 'bi-emoji-frown' : 'bi-emoji-neutral'} me-1`}></i>
                    {questions[currentQuestion]?.difficulty}
                  </span>
                </div>

                <h5 className="mb-4" style={{ fontSize: 16, lineHeight: 1.5, color: '#1f2937' }}>{questions[currentQuestion]?.question_text}</h5>

                <div className="d-grid gap-2">
                  {['A', 'B', 'C', 'D'].map(opt => {
                    const val = questions[currentQuestion]?.options[opt];
                    const isSelected = answers[questions[currentQuestion]?.id] === opt;
                    return (
                      <button key={opt} className="btn text-start p-3 rounded-3"
                        onClick={() => handleAnswer(questions[currentQuestion]?.id, opt)}
                        style={{
                          background: isSelected ? 'linear-gradient(135deg, rgba(79,70,229,0.1), rgba(124,58,237,0.1))' : '#fff',
                          border: isSelected ? '2px solid #4F46E5' : '2px solid #e5e7eb',
                          color: isSelected ? '#4F46E5' : '#374151',
                          fontSize: 14,
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => { if (!isSelected) { e.currentTarget.style.borderColor = '#4F46E5'; e.currentTarget.style.background = 'rgba(79,70,229,0.04)'; } }}
                        onMouseLeave={(e) => { if (!isSelected) { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.background = '#fff'; } }}>
                        <span className="fw-bold me-2">{opt}.</span> {val}
                        {isSelected && <i className="bi bi-check-circle-fill ms-2" style={{ color: '#4F46E5' }}></i>}
                      </button>
                    );
                  })}
                </div>

                <div className="d-flex justify-content-between mt-4">
                  <button className="btn btn-outline-secondary" onClick={() => setCurrentQuestion(prev => Math.max(0, prev - 1))} disabled={currentQuestion === 0}
                    style={{ borderRadius: 10, fontSize: 13, border: '2px solid #e5e7eb' }}>
                    <i className="bi bi-arrow-left me-1"></i>Previous
                  </button>
                  {currentQuestion < questions.length - 1 ? (
                    <button className="btn" onClick={() => setCurrentQuestion(prev => Math.min(questions.length - 1, prev + 1))}
                      style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13 }}>
                      Next <i className="bi bi-arrow-right ms-1"></i>
                    </button>
                  ) : (
                    <button className="btn" onClick={handleSubmit} disabled={submitting}
                      style={{ background: '#10B981', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13 }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#059669'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = '#10B981'; }}>
                      {submitting ? <span className="spinner-border spinner-border-sm" /> : 'Submit Quiz'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="d-flex justify-content-center mt-3 gap-2 flex-wrap">
              {questions.map((q, i) => (
                <button key={q.id} className={`btn btn-sm rounded-circle ${answers[q.id] ? 'btn-primary' : 'btn-outline-secondary'}`}
                  style={{
                    width: 38, height: 38, fontSize: 12, padding: 0,
                    border: i === currentQuestion ? '2px solid #1f2937' : answers[q.id] ? 'none' : '2px solid #e5e7eb',
                    background: answers[q.id] ? 'linear-gradient(135deg, #4F46E5, #7C3AED)' : '#fff',
                    color: answers[q.id] ? '#fff' : '#6b7280',
                    fontWeight: answers[q.id] ? 600 : 400,
                  }}
                  onClick={() => setCurrentQuestion(i)}>
                  {i + 1}
                </button>
              ))}
            </div>

            <div className="text-center mt-3">
              <button className="btn btn-outline-success" onClick={handleSubmit} disabled={submitting}
                style={{ borderRadius: 10, fontSize: 13, padding: '8px 20px' }}>
                {submitting ? <span className="spinner-border spinner-border-sm me-2" /> : <i className="bi bi-check2-circle me-1"></i>}
                Submit Quiz ({answeredCount}/{questions.length} answered)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Malpractice warning modal (shown on every violation) */}
      {violationAlert && (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
          style={{ background: 'rgba(15,23,42,0.65)', zIndex: 2000 }}>
          <div className="card mx-3" style={{ borderRadius: 16, border: 'none', maxWidth: 480, width: '100%' }}>
            <div className="card-body p-4 text-center">
              <div style={{ height: 5, borderRadius: 999, background: violationAlert.count >= MAX_VIOLATIONS ? '#EF4444' : '#F59E0B', marginBottom: 16 }}></div>
              <i className="bi bi-exclamation-triangle" style={{ fontSize: 40, color: violationAlert.count >= MAX_VIOLATIONS ? '#EF4444' : '#F59E0B' }}></i>
              <h5 className="fw-bold mt-2 mb-2" style={{ color: '#991B1B' }}>
                Warning {violationAlert.count}: Malpractice Violation
              </h5>
              <p className="mb-1" style={{ fontSize: 16, color: '#374151', fontWeight: 700 }}>
                Violation Count: {violationAlert.count}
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
    </div>
  );
}

export default TakeQuiz;
