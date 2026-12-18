import React, { useState, useEffect, useCallback, useRef } from 'react';
import { codeArenaAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from '../studyverse/StudyVersePage';

const LANGUAGES = [
  { id: 'python', label: 'Python' },
  { id: 'c', label: 'C (GCC 14)' },
  { id: 'cpp', label: 'C++ (GCC 14)' },
  { id: 'java', label: 'Java' },
  { id: 'javascript', label: 'JavaScript (Node)' },
];

const CATEGORIES = [
  { name: 'Python', icon: 'bi-filetype-py', color: '#16a34a' },
  { name: 'Java', icon: 'bi-cup-hot', color: '#ea580c' },
  { name: 'JavaScript', icon: 'bi-filetype-js', color: '#ca8a04' },
  { name: 'HTML & CSS', icon: 'bi-filetype-html', color: '#2563eb' },
  { name: 'Data Structures & Algorithms', icon: 'bi-diagram-3', color: '#7c3aed' },
];

const CATEGORY_LANGUAGE = { Python: 'python', Java: 'java', JavaScript: 'javascript' };

const STARTERS = {
  html: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>My Page</title>\n</head>\n<body>\n  <!-- TODO: build your page here -->\n</body>\n</html>\n',
  python: '# Write your solution here. Read input from stdin.\nimport sys\n\ndef solve():\n    data = sys.stdin.read()\n    # TODO: your solution here\n    print()\n\nif __name__ == "__main__":\n    solve()\n',
  c: '#include <stdio.h>\n\nint main() {\n    // TODO: write your solution here\n    return 0;\n}\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // TODO: write your solution here\n    return 0;\n}\n',
  java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // TODO: write your solution here\n        sc.close();\n    }\n}\n',
  javascript: "const fs = require('fs');\n\nfunction solve() {\n  const input = fs.readFileSync(0, 'utf8');\n  // TODO: write your solution here\n}\n\nsolve();\n",
};

const KEYWORDS = {
  html: 'html head body title meta div span p a img ul ol li table tr td th form input button label select option header footer main nav section article aside h1 h2 h3 h4 h5 h6 style script link',
  python: 'def return if elif else for while import from as class print None True False and or not in is lambda pass break continue try except finally with yield global raise',
  c: 'int long short char float double void return if else for while do switch case break continue sizeof unsigned signed const static struct typedef enum goto',
  cpp: 'int long short char float double bool void return if else for while do switch case break continue class public private protected virtual template typename namespace using new delete try catch throw const static struct enum auto nullptr true false',
  java: 'public class static void int long double boolean return if else for while new try catch finally import final abstract extends implements this super switch case break continue',
  javascript: 'const let var function return if else for while do switch case break continue new class extends import from export default try catch finally typeof instanceof in of true false null undefined',
};

function highlightCode(code, language) {
  const escaped = String(code || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const keywords = (KEYWORDS[language] || KEYWORDS.python).split(/\s+/).filter(Boolean);
  const pattern = new RegExp(
    '(//[^\\n]*|#[^\\n]*|/\\*[\\s\\S]*?\\*/)'
    + '|("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'|`(?:\\\\.|[^`\\\\])*`)'
    + '|\\b(\\d[\\d_]*)\\b'
    + `|\\b(${keywords.join('|')})\\b`,
    'g',
  );
  return escaped.replace(pattern, (m, com, str, num, kw) => {
    if (com) return `<span class="ca-tok-com">${m}</span>`;
    if (str) return `<span class="ca-tok-str">${m}</span>`;
    if (num) return `<span class="ca-tok-num">${m}</span>`;
    if (kw) return `<span class="ca-tok-kw">${m}</span>`;
    return m;
  });
}

function CodeEditor({ code, language, onChange }) {
  const preRef = useRef(null);
  const taRef = useRef(null);
  const highlighted = highlightCode(code, language);

  const syncScroll = () => {
    if (preRef.current && taRef.current) {
      preRef.current.scrollTop = taRef.current.scrollTop;
      preRef.current.scrollLeft = taRef.current.scrollLeft;
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const { selectionStart, selectionEnd } = ta;
      const next = code.slice(0, selectionStart) + '    ' + code.slice(selectionEnd);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = selectionStart + 4;
      });
    }
  };

  return (
    <div className="ca-editor-wrap">
      <pre ref={preRef} className="ca-editor-layer ca-editor-highlighted" aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: highlighted + '\n' }} />
      <textarea ref={taRef} className="ca-editor-layer ca-editor-input"
        value={code} onChange={(e) => onChange(e.target.value)}
        onScroll={syncScroll} onKeyDown={onKeyDown}
        onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()}
        onPaste={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}
        spellCheck="false" autoCapitalize="off" autoCorrect="off" />
    </div>
  );
}

const DIFF_COLORS = { Easy: '#10B981', Medium: '#F59E0B', Hard: '#EF4444' };

// Same malpractice policy as the Quiz assessment module.
const MAX_VIOLATIONS = 3;
const VIOLATION_LABELS = {
  tab_switch: 'Tab switching detected',
  window_switch: 'Window switching detected',
  fullscreen_exit: 'Full-screen mode exited',
  visibility_hidden: 'Page became inactive',
  copy_paste: 'Copy/paste is not allowed during the assessment',
  right_click: 'Right-click is disabled during the assessment',
  client_reported_termination: 'Disqualification threshold reached',
};

function CodeArena() {
  const [view, setView] = useState('list'); // list | problem
  const [problems, setProblems] = useState([]);
  const [topics, setTopics] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [previewKey, setPreviewKey] = useState(0);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topicFilter, setTopicFilter] = useState('All');
  const [diffFilter, setDiffFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [selected, setSelected] = useState(null);
  const [language, setLanguage] = useState('python');
  const [code, setCode] = useState(STARTERS.python);
  const [customInput, setCustomInput] = useState('');
  const [busy, setBusy] = useState(null); // 'run' | 'submit'
  const [runResult, setRunResult] = useState(null);
  const [submitResult, setSubmitResult] = useState(null);

  // ---- V2 assessment state (mirrors the Quiz assessment flow) ----
  const [phase, setPhase] = useState('instructions'); // instructions | active | result
  const [agreed, setAgreed] = useState(false);
  const [assessmentId, setAssessmentId] = useState(null);
  const [violationCount, setViolationCount] = useState(0);
  const [violationAlert, setViolationAlert] = useState(null); // {type, count}
  const [violationDetails, setViolationDetails] = useState([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsWarning, setFsWarning] = useState('');
  const [submittedCode, setSubmittedCode] = useState('');

  const submittingRef = useRef(false);
  const submittedRef = useRef(false);
  const startingRef = useRef(false);
  const assessmentIdRef = useRef(null);
  const violationCountRef = useRef(0);
  const startedAtRef = useRef(null);
  const fullscreenGrantedRef = useRef(false);
  const suppressViolationsRef = useRef(false);
  const lastViolationRef = useRef({ ts: 0, group: '' });
  const submitRef = useRef(null);

  const loadList = useCallback(async () => {
    setError('');
    try {
      const [listRes, statsRes] = await Promise.all([
        codeArenaAPI.listProblems(),
        codeArenaAPI.stats().catch(() => null),
      ]);
      setProblems(listRes.data.problems || []);
      setTopics(listRes.data.topics || []);
      setCategories(listRes.data.categories || []);
      if (statsRes) setStats(statsRes.data);
    } catch (err) {
      setError(getApiError(err) || 'Failed to load problems.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  const openProblem = async (problem) => {
    setError('');
    setRunResult(null);
    setSubmitResult(null);
    setPhase('instructions');
    setAgreed(false);
    setAssessmentId(null);
    assessmentIdRef.current = null;
    setViolationCount(0);
    violationCountRef.current = 0;
    setViolationAlert(null);
    setViolationDetails([]);
    setSubmittedCode('');
    submittedRef.current = false;
    submittingRef.current = false;
    suppressViolationsRef.current = false;
    startedAtRef.current = null;
    lastViolationRef.current = { ts: 0, group: '' };
    setLanguage('python');
    setCode(STARTERS.python);
    try {
      const res = await codeArenaAPI.getProblem(problem.slug);
      const detail = res.data;
      setSelected(detail);
      const isWeb = detail.kind === 'web';
      const langFor = isWeb ? 'html' : (CATEGORY_LANGUAGE[detail.category] || 'python');
      setLanguage(langFor);
      setCode(isWeb ? (detail.samples?.[0]?.input || STARTERS.html) : STARTERS[langFor]);
      setPreviewKey((k) => k + 1);
      setCustomInput(isWeb ? '' : (detail.samples?.[0]?.input || ''));
    } catch (err) {
      setError(getApiError(err) || 'Failed to open problem.');
    }
  };

  const changeLanguage = (lang) => {
    if (lang === language) return;
    if (code.trim() && code !== STARTERS[language] && !window.confirm('Switch language and discard current code?')) return;
    setLanguage(lang);
    setCode(STARTERS[lang]);
    setRunResult(null);
    setSubmitResult(null);
  };

  const resetCode = () => {
    if (!window.confirm('Reset the code to the starter template? Your current code will be lost.')) return;
    setCode(STARTERS[language]);
    setRunResult(null);
    setSubmitResult(null);
  };

  const runCode = async () => {
    if (busy) return;
    if (selected?.kind === 'web') {
      // Live preview only - rendering happens in the browser iframe.
      setPreviewKey((k) => k + 1);
      setRunResult({ status: 'success', stdout: 'Live preview updated below.', stderr: '', compile_output: '', time: null, memory: null });
      return;
    }
    setBusy('run');
    setRunResult(null);
    try {
      const res = await codeArenaAPI.run({ language, code, stdin: customInput });
      setRunResult(res.data);
    } catch (err) {
      setRunResult({
        status: 'error',
        stderr: getApiError(err) || 'Execution request failed. Please try again.',
        stdout: '', compile_output: '', time: null, memory: null,
      });
    } finally {
      setBusy(null);
    }
  };

  // ---- Fullscreen helpers (same pattern as the Quiz assessment) ----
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

  const startCoding = async () => {
    if (!agreed || !selected || startingRef.current) return;
    startingRef.current = true;
    setError('');
    requestFullscreen(); // from the click gesture; never blocks the start
    try {
      const res = await codeArenaAPI.startAssessment({ problem_slug: selected.slug });
      const d = res.data;
      assessmentIdRef.current = d.assessment_id;
      setAssessmentId(d.assessment_id);
      violationCountRef.current = d.violation_count || 0;
      setViolationCount(d.violation_count || 0);
      setViolationDetails(d.violation_details || []);
      let startedAt = NaN;
      if (d.started_at) {
        let iso = String(d.started_at).trim();
        if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(iso)) iso += 'Z';
        startedAt = Date.parse(iso);
      }
      startedAtRef.current = Number.isFinite(startedAt) ? startedAt : Date.now();
      setPhase('active');
      if ((d.violation_count || 0) >= MAX_VIOLATIONS) {
        // Terminated in a previous session: finish its forced submission.
        suppressViolationsRef.current = true;
        setTimeout(() => submitRef.current && submitRef.current(true), 150);
      }
    } catch (err) {
      exitFullscreen();
      setError(getApiError(err) || 'Could not start the coding assessment. Please try again.');
    } finally {
      startingRef.current = false;
    }
  };

  const submitCode = async (auto = false) => {
    if (submittingRef.current || submittedRef.current || !selected) return;
    submittingRef.current = true;
    submittedRef.current = true;
    setBusy('submit');
    setSubmitResult(null);
    setError('');
    setSubmittedCode(code);
    try {
      const res = await codeArenaAPI.submit({
        problem_slug: selected.slug,
        language,
        code,
        assessment_id: assessmentIdRef.current || undefined,
        violation_count: violationCountRef.current,
        malpractice: Boolean(auto) || violationCountRef.current >= MAX_VIOLATIONS,
        malpractice_reason: auto
          ? `Assessment disqualified after ${violationCountRef.current} violations.`
          : violationCountRef.current >= 1
            ? `Assessment marked malpractice: submitted with ${violationCountRef.current} recorded violation(s).`
            : '',
      });
      suppressViolationsRef.current = true;
      exitFullscreen();
      setSubmitResult(res.data);
      setViolationAlert(null);
      setPhase('result');
      if (res.data.newly_solved) {
        setSelected((prev) => (prev ? { ...prev, solved: true } : prev));
      }
      loadList();
    } catch (err) {
      submittingRef.current = false;
      submittedRef.current = false;
      suppressViolationsRef.current = false;
      setViolationAlert(null);
      setError(getApiError(err) || 'Submission failed. Please try again.');
    } finally {
      setBusy(null);
    }
  };
  submitRef.current = submitCode;

  // ---- Malpractice detection (server-persisted; mirrors Quiz) ----
  const recordViolation = useCallback(async (type) => {
    if (submittedRef.current || submittingRef.current || suppressViolationsRef.current) return;
    if (!assessmentIdRef.current) return;

    const group = ['tab_switch', 'window_switch', 'visibility_hidden'].includes(type) ? 'focus' : type;
    const now = Date.now();
    const last = lastViolationRef.current;
    if (last.group === group && now - last.ts < 2000) return; // same burst - count once
    // Startup grace so the fullscreen-engagement transient is not counted.
    if (startedAtRef.current && now - startedAtRef.current < 2000) return;
    lastViolationRef.current = { ts: now, group };

    violationCountRef.current += 1;
    const localCount = violationCountRef.current;
    setViolationCount(localCount);

    let count = localCount;
    try {
      const res = await codeArenaAPI.recordViolation(assessmentIdRef.current, { event_type: type });
      count = res.data.violation_count ?? localCount;
      violationCountRef.current = count;
      setViolationCount(count);
      if (Array.isArray(res.data.violation_details)) setViolationDetails(res.data.violation_details);
    } catch (e) {
      // Backend unreachable - local count is kept and sent with the submit.
    }

    if (count >= MAX_VIOLATIONS) {
      suppressViolationsRef.current = true;
      if (submitRef.current) submitRef.current(true);
      return;
    }
    setViolationAlert({ type, count });
  }, []);

  const recordRef = useRef(recordViolation);
  useEffect(() => { recordRef.current = recordViolation; }, [recordViolation]);

  // Lock app navigation while the assessment is active.
  useEffect(() => {
    if (phase !== 'active') return undefined;
    document.body.classList.add('ca-assessment-lock');
    return () => document.body.classList.remove('ca-assessment-lock');
  }, [phase]);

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
    const onCopyCutPaste = (e) => { e.preventDefault(); recordRef.current('copy_paste'); };
    const onContextMenu = (e) => { e.preventDefault(); recordRef.current('right_click'); };
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x'].includes((e.key || '').toLowerCase())) {
        e.preventDefault();
        recordRef.current('copy_paste');
      }
    };
    window.history.pushState({ codeAssessment: true }, '');
    const onPopState = () => {
      if (submittedRef.current || suppressViolationsRef.current) return;
      window.history.pushState({ codeAssessment: true }, '');
      recordRef.current('window_switch');
    };
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('copy', onCopyCutPaste);
    document.addEventListener('cut', onCopyCutPaste);
    document.addEventListener('paste', onCopyCutPaste);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('copy', onCopyCutPaste);
      document.removeEventListener('cut', onCopyCutPaste);
      document.removeEventListener('paste', onCopyCutPaste);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [phase, assessmentId]);

  const acknowledgeWarning = async () => {
    setViolationAlert(null);
    if (!document.fullscreenElement && fullscreenGrantedRef.current) {
      await requestFullscreen();
    }
  };

  const selectCategory = (cat) => {
    setCategoryFilter((prev) => (prev === cat ? 'All' : cat));
    setTopicFilter('All');
  };

  const categoryTopics = categoryFilter === 'All'
    ? topics
    : [...new Set(problems.filter((p) => p.category === categoryFilter).map((p) => p.topic))].sort();

  const difficultyCounts = ['Easy', 'Medium', 'Hard'].reduce((acc, d) => {
    acc[d] = problems.filter((p) => (categoryFilter === 'All' || p.category === categoryFilter) && p.difficulty === d).length;
    return acc;
  }, {});

  const filtered = problems.filter((p) => {
    if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
    if (topicFilter !== 'All' && p.topic !== topicFilter) return false;
    if (diffFilter !== 'All' && p.difficulty !== diffFilter) return false;
    if (searchQuery && !p.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  if (view === 'problem' && selected) {
    const outputText = runResult
      ? (runResult.compile_output || runResult.stderr || runResult.stdout || '')
      : '';
    const outputIsError = runResult && (runResult.status === 'compile_error' || runResult.status === 'runtime_error' || runResult.status === 'error');

    const fmtDateTime = (v) => {
      if (!v) return '—';
      let s = String(v).trim();
      if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? s : d.toLocaleString();
    };
    const fmtSecs = (secs) => {
      const total = Math.round(secs || 0);
      return total >= 60 ? `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, '0')}s` : `${total}s`;
    };

    // ---- Instructions screen (before the assessment starts) ----
    if (phase === 'instructions') {
      return (
        <StudyVersePage emoji="💻" icon="bi-code-square" title="CodeArena"
          description="Coding Practice — solve problems, run code, and submit for judging.">
          <button type="button" className="btn btn-outline-secondary mb-3" onClick={() => setView('list')}
            style={{ borderRadius: 10, fontSize: 13 }}>
            <i className="bi bi-arrow-left me-1"></i>Back to Problems
          </button>
          <div className="row justify-content-center">
            <div className="col-lg-7">
              <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4 p-md-5 text-center">
                  <i className="bi bi-shield-lock" style={{ fontSize: 44, color: '#4F46E5' }}></i>
                  <h4 className="fw-bold mt-3 mb-1">Coding Assessment Instructions</h4>
                  <p className="text-muted mb-4" style={{ fontSize: 13 }}>
                    {selected.category} · {selected.topic} · {selected.difficulty}
                  </p>
                  <h6 className="fw-bold text-start mb-2" style={{ fontSize: 14 }}>{selected.title}</h6>
                  <ul className="text-start mb-4" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.8 }}>
                    <li>Clicking <strong>Start Coding</strong> enters full-screen mode. Stay inside the assessment until you submit your code — other app pages are locked during the assessment.</li>
                    <li>Do not switch tabs, leave the browser window, exit full-screen, or try to navigate away. These are recorded as malpractice violations.</li>
                    <li>Copy, paste, cut and right-click are disabled in the code editor during the assessment.</li>
                    <li><strong>Violation 1</strong> and <strong>Violation 2</strong> show a warning and you may continue. The <strong>3rd violation stops the assessment immediately</strong> and marks it <strong>Malpractice – Disqualified</strong>.</li>
                    <li>Submitting after any recorded violation also marks the assessment <strong>DISQUALIFIED</strong> — the score will not count as valid.</li>
                    <li>Use <strong>Run Code</strong> to test with custom input before submitting. Once you click <strong>Submit Code</strong>, your program is evaluated against all test cases and cannot be changed.</li>
                    <li>Refreshing the page resumes this same assessment with the same violation count.</li>
                  </ul>
                  {error && <div className="alert alert-danger text-start" style={{ fontSize: 13 }}>{error}</div>}
                  {fsWarning && <div className="alert alert-warning text-start" style={{ fontSize: 13 }}>{fsWarning}</div>}
                  <div className="form-check text-start mb-3">
                    <input type="checkbox" className="form-check-input" id="ca-agreement"
                      checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                    <label className="form-check-label" htmlFor="ca-agreement" style={{ fontSize: 13 }}>
                      I have read and understood all instructions.
                    </label>
                  </div>
                  <button type="button" className="btn btn-primary px-4 py-3 w-100" disabled={!agreed}
                    onClick={startCoding}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, fontSize: 15, fontWeight: 600 }}>
                    <i className="bi bi-play-circle me-2"></i>Start Coding
                  </button>
                </div>
              </div>
            </div>
          </div>
        </StudyVersePage>
      );
    }

    // ---- Result screen (after submission; fullscreen already exited) ----
    if (phase === 'result' && submitResult) {
      const isMalpractice = submitResult.is_malpractice === true || submitResult.assessment_status === 'DISQUALIFIED';
      const details = submitResult.violation_details || violationDetails || [];
      const totalViolations = submitResult.violation_count ?? details.length;
      const failedResults = (submitResult.results || []).filter((r) => !r.passed);
      return (
        <StudyVersePage emoji="💻" icon="bi-code-square" title="CodeArena"
          description="Coding Practice — solve problems, run code, and submit for judging.">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              {isMalpractice ? (
                <div className="card mb-4" style={{ borderRadius: 16, border: '2px solid #EF4444', background: '#fef2f2', overflow: 'hidden' }}>
                  <div style={{ height: 6, background: '#EF4444' }}></div>
                  <div className="card-body p-4 p-md-5 text-center">
                    <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: 52, color: '#DC2626' }}></i>
                    <h3 className="fw-bold mt-3 mb-2" style={{ color: '#991B1B', fontSize: 22 }}>MALPRACTICE DETECTED</h3>
                    <p style={{ color: '#7F1D1D', fontSize: 14, marginBottom: 20 }}>
                      Your assessment has been disqualified due to violation of examination rules. This score is not valid.
                    </p>
                    <div className="text-start mx-auto" style={{ maxWidth: 520 }}>
                      {[['Assessment', selected.title],
                        ['Status', 'DISQUALIFIED'],
                        ['Total Violations', `${totalViolations}`],
                        ['Assessment Date', fmtDateTime(submitResult.submitted_at)],
                        ['Time Before Disqualification', fmtSecs(submitResult.time_taken_seconds)]].map(([k, v], i) => (
                        <div key={k} className="d-flex justify-content-between py-2" style={{ borderBottom: i < 4 ? '1px solid #fecaca' : 'none' }}>
                          <span style={{ fontSize: 13, color: '#991B1B' }}>{k}</span>
                          {k === 'Status'
                            ? <span className="badge bg-danger" style={{ fontSize: 12 }}>{v}</span>
                            : <span style={{ fontSize: 13, fontWeight: 700, color: '#7F1D1D', textAlign: 'right' }}>{v}</span>}
                        </div>
                      ))}
                    </div>
                    {details.length > 0 && (
                      <div className="text-start mx-auto mt-3" style={{ maxWidth: 520 }}>
                        <div className="fw-bold mb-2" style={{ fontSize: 13.5, color: '#991B1B' }}>Violation Details</div>
                        {details.map((v, i) => (
                          <div key={i} className="d-flex justify-content-between py-1" style={{ fontSize: 12.5 }}>
                            <span className="text-dark"><strong className="me-2">Violation {i + 1}</strong>{VIOLATION_LABELS[v.event_type] || v.event_type}</span>
                            <span className="text-muted">{fmtDateTime(v.created_at)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : submitResult.passed ? (
                <div className="card mb-4 text-center" style={{ borderRadius: 16, border: '2px solid #10B981', background: '#f0fdf4', overflow: 'hidden' }}>
                  <div style={{ height: 6, background: '#10B981' }}></div>
                  <div className="card-body p-4 p-md-5">
                    <div className="ca-celebrate" style={{ fontSize: 54 }}>🎉</div>
                    <i className="bi bi-trophy-fill ca-trophy-bounce" style={{ fontSize: 40, color: '#F59E0B', display: 'block', marginTop: 6 }}></i>
                    <h3 className="fw-bold mt-3 mb-2" style={{ color: '#065f46', fontSize: 22 }}>Congratulations! All Test Cases Passed!</h3>
                    <p style={{ color: '#047857', fontSize: 14, marginBottom: 20 }}>{selected.title} — solved successfully.</p>
                    <div className="row g-2 justify-content-center">
                      {[
                        { label: 'Score', value: `${submitResult.passed_percentage ?? 100}%`, color: '#059669' },
                        { label: 'Test Cases Passed', value: `${submitResult.passed_count}/${submitResult.total_count}`, color: '#059669' },
                        { label: 'Execution Status', value: 'Passed', color: '#059669' },
                        { label: 'Evaluation Time', value: `${submitResult.time_ms ?? 0} ms`, color: '#6b7280' },
                      ].map((s) => (
                        <div key={s.label} className="col-6 col-md-3">
                          <div className="p-3 rounded-3 h-100" style={{ background: '#fff', border: `1px solid ${s.color}33` }}>
                            <div style={{ fontSize: 12, color: '#9ca3af' }}>{s.label}</div>
                            <div style={{ fontSize: 16, fontWeight: 700, color: s.color }}>{s.value}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {submitResult.newly_solved && <span className="badge bg-success mt-3" style={{ fontSize: 12 }}>Newly Solved 🎉</span>}
                  </div>
                </div>
              ) : (
                <div className="card mb-4 text-center" style={{ borderRadius: 16, border: '2px solid #F59E0B', background: '#fffbeb', overflow: 'hidden' }}>
                  <div style={{ height: 6, background: '#F59E0B' }}></div>
                  <div className="card-body p-4 p-md-5">
                    <i className="bi bi-x-circle-fill" style={{ fontSize: 48, color: '#D97706' }}></i>
                    <h3 className="fw-bold mt-3 mb-2" style={{ color: '#92400e', fontSize: 21 }}>Not All Test Cases Passed</h3>
                    <p style={{ color: '#92400e', fontSize: 14, marginBottom: 20 }}>{selected.title} — review the failed test cases below and try again.</p>
                    <div className="row g-2 justify-content-center">
                      {[
                        { label: 'Score', value: `${submitResult.passed_percentage ?? 0}%`, color: '#D97706' },
                        { label: 'Test Cases Passed', value: `${submitResult.passed_count}/${submitResult.total_count}`, color: '#DC2626' },
                        { label: 'Execution Status', value: 'Failed', color: '#DC2626' },
                        { label: 'Evaluation Time', value: `${submitResult.time_ms ?? 0} ms`, color: '#6b7280' },
                      ].map((s) => (
                        <div key={s.label} className="col-6 col-md-3">
                          <div className="p-3 rounded-3 h-100" style={{ background: '#fff', border: `1px solid ${s.color}33` }}>
                            <div style={{ fontSize: 12, color: '#9ca3af' }}>{s.label}</div>
                            <div style={{ fontSize: 16, fontWeight: 700, color: s.color }}>{s.value}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-code-slash me-2" style={{ color: '#4F46E5' }}></i>Your Submitted Code</h5>
                  <pre className="ca-sample-pre" style={{ maxHeight: 320, overflow: 'auto' }}>{submittedCode || code}</pre>
                </div>
              </div>

              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}>
                    <i className={`bi ${submitResult.passed && !isMalpractice ? 'bi-clipboard-check' : 'bi-clipboard-x'} me-2`} style={{ color: submitResult.passed && !isMalpractice ? '#10B981' : '#EF4444' }}></i>
                    Test Case Results — {selected.title}
                    <span className="badge ms-2" style={{ background: '#f3f4f6', color: '#374151' }}>{submitResult.passed_count}/{submitResult.total_count} passed</span>
                  </h5>
                  <div className="list-group list-group-flush">
                    {(submitResult.results || []).map((r) => (
                      <div key={r.index} className="list-group-item px-0 py-2" style={{ background: 'transparent' }}>
                        <div className="d-flex justify-content-between align-items-center">
                          <span style={{ fontSize: 13.5 }}>
                            <i className={`bi ${r.passed ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} me-2`}></i>
                            {selected.kind === 'web' ? (r.description || `Check ${r.index}`) : <>Test {r.index} <span className="text-muted small">({r.visible ? 'sample' : 'hidden'})</span></>}
                          </span>
                          <span className={`badge ${r.passed ? 'bg-success' : 'bg-danger'}`}>{r.passed ? 'Passed' : 'Failed'}</span>
                        </div>
                        {!r.passed && (
                          <div className="mt-2 ms-4">
                            {r.input !== undefined && <><div className="small fw-bold text-muted">Input</div><pre className="ca-sample-pre">{r.input}</pre></>}
                            {r.expected_output !== undefined && <><div className="small fw-bold text-muted">Expected Output</div><pre className="ca-sample-pre">{r.expected_output || '(empty)'}</pre></>}
                            <div className="small fw-bold text-muted">Actual Output</div>
                            <pre className={`ca-sample-pre ${r.stderr || r.compile_output ? '' : ''}`}>{r.stdout || '(no output)'}</pre>
                            {(r.stderr || r.compile_output) && <><div className="small fw-bold text-danger">Error Message</div><pre className="ca-sample-pre" style={{ color: '#dc2626' }}>{r.compile_output || r.stderr}</pre></>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {failedResults.length === 0 && !isMalpractice && (
                    <p className="mb-0 mt-2 text-success fw-semibold" style={{ fontSize: 13 }}>All test cases passed — great work! 🎉</p>
                  )}
                </div>
              </div>

              {(selected.hints || (selected.samples || []).some((s) => s.explanation)) && (
                <div className="card mb-4" style={{ borderRadius: 16, border: '1px solid #fde68a', background: '#fffbeb' }}>
                  <div className="card-body p-4">
                    <h5 className="fw-bold mb-2" style={{ fontSize: 15, color: '#92400e' }}><i className="bi bi-lightbulb me-2"></i>Explanation &amp; Hints</h5>
                    {(selected.samples || []).filter((s) => s.explanation).map((s, i) => (
                      <p key={i} className="mb-2" style={{ fontSize: 13, color: '#78350f' }}><strong>Sample explanation:</strong> {s.explanation}</p>
                    ))}
                    {selected.hints && <p className="mb-0" style={{ fontSize: 13, color: '#78350f', whiteSpace: 'pre-wrap' }}><strong>Hints:</strong> {selected.hints}</p>}
                  </div>
                </div>
              )}

              <div className="d-flex flex-wrap gap-2 justify-content-center mb-4">
                <button type="button" className="btn rounded-pill px-4" onClick={() => { setView('list'); loadList(); }}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', fontSize: 13 }}>
                  <i className="bi bi-grid me-1"></i>Back to Problems
                </button>
                <button type="button" className="btn rounded-pill px-4" onClick={() => {
                  submittedRef.current = false;
                  submittingRef.current = false;
                  suppressViolationsRef.current = false;
                  assessmentIdRef.current = null;
                  setAssessmentId(null);
                  violationCountRef.current = 0;
                  setViolationCount(0);
                  setViolationDetails([]);
                  setViolationAlert(null);
                  setSubmitResult(null);
                  setRunResult(null);
                  setAgreed(false);
                  setPhase('instructions');
                }} style={{ border: '2px solid #e5e7eb', color: '#374151', background: '#fff', fontSize: 13 }}>
                  <i className="bi bi-arrow-clockwise me-1"></i>Try Again
                </button>
              </div>
            </div>
          </div>
        </StudyVersePage>
      );
    }
    return (
      <StudyVersePage emoji="💻" icon="bi-code-square" title="CodeArena"
        description="Coding Practice — solve problems, run code, and submit for judging.">
        {phase !== 'active' && (
          <button type="button" className="btn btn-outline-secondary mb-3" onClick={() => { setView('list'); loadList(); }}
            style={{ borderRadius: 10, fontSize: 13 }}>
            <i className="bi bi-arrow-left me-1"></i>Back to Problems
          </button>
        )}
        {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}

        {phase === 'active' && (
          <div className="card mb-3" style={{ borderRadius: 14, border: 'none' }}>
            <div className="card-body py-3 px-4 d-flex align-items-center gap-2 flex-wrap">
              <span className="fw-bold" style={{ fontSize: 14 }}>
                <i className="bi bi-shield-lock me-1" style={{ color: '#4F46E5' }}></i>{selected.title} — Assessment in progress
              </span>
              <span className="ms-auto badge" style={{
                background: violationCount >= MAX_VIOLATIONS ? '#fef2f2' : violationCount > 0 ? '#fffbeb' : '#f0fdf4',
                color: violationCount >= MAX_VIOLATIONS ? '#dc2626' : violationCount > 0 ? '#d97706' : '#16a34a',
                fontSize: 12, padding: '7px 12px',
              }}>
                <i className="bi bi-exclamation-triangle me-1"></i>{violationCount > 0 ? `Violation ${violationCount}` : 'Violations: 0'}
              </span>
              <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 12, padding: '7px 12px' }}>
                <i className="bi bi-arrows-fullscreen me-1"></i>Full-Screen Assessment{isFullscreen ? ' Active' : ''}
              </span>
            </div>
            {fsWarning && <div className="px-4 pb-3"><div className="alert alert-warning mb-0 py-2" style={{ fontSize: 12.5 }}><i className="bi bi-exclamation-triangle me-2"></i>{fsWarning}</div></div>}
          </div>
        )}

        <div className="row g-4">
          {/* Problem statement */}
          <div className="col-12 col-lg-5">
            <div className="card" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-2 mb-2 flex-wrap">
                  <h5 className="fw-bold mb-0" style={{ fontSize: 18 }}>{selected.title}</h5>
                  {selected.solved && <span className="badge bg-success"><i className="bi bi-check-circle me-1"></i>Solved</span>}
                </div>
                <div className="d-flex gap-2 mb-3 flex-wrap">
                  <span className="badge" style={{ background: '#4F46E5', color: '#fff', fontSize: 11 }}>{selected.category}</span>
                  <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>{selected.topic}</span>
                  <span className="badge" style={{ background: DIFF_COLORS[selected.difficulty] + '1a', color: DIFF_COLORS[selected.difficulty], fontSize: 11 }}>{selected.difficulty}</span>
                  {selected.kind === 'web' && <span className="badge bg-info" style={{ fontSize: 11 }}><i className="bi bi-play-btn me-1"></i>Live Preview</span>}
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.7, color: '#374151', whiteSpace: 'pre-wrap' }}>{selected.description}</p>
                <h6 className="fw-bold mt-4 mb-1" style={{ fontSize: 13 }}>Input Format</h6>
                <pre className="ca-sample-pre">{selected.input_format}</pre>
                <h6 className="fw-bold mt-3 mb-1" style={{ fontSize: 13 }}>Output Format</h6>
                <pre className="ca-sample-pre">{selected.output_format}</pre>
                <h6 className="fw-bold mt-3 mb-1" style={{ fontSize: 13 }}>Constraints</h6>
                <pre className="ca-sample-pre">{selected.constraints || '—'}</pre>
                {(selected.samples || []).map((s, i) => (
                  <div key={i} className="mt-3">
                    <h6 className="fw-bold mb-1" style={{ fontSize: 13 }}>Sample {i + 1}</h6>
                    <div className="mb-1"><span className="text-muted small fw-bold">{selected.kind === 'web' ? 'Starter Template:' : 'Input:'}</span></div>
                    <pre className="ca-sample-pre">{s.input}</pre>
                    <div className="mb-1 mt-2"><span className="text-muted small fw-bold">{selected.kind === 'web' ? 'Expected Page:' : 'Output:'}</span></div>
                    <pre className="ca-sample-pre">{s.output}</pre>
                    {s.explanation && <p className="mb-0 mt-2" style={{ fontSize: 12.5, color: '#6b7280' }}><strong>Explanation:</strong> {s.explanation}</p>}
                  </div>
                ))}
                {selected.hints && (
                  <div className="mt-4 p-3 rounded-3" style={{ background: '#fffbeb', border: '1px solid #fde68a' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#92400e', marginBottom: 4 }}>
                      <i className="bi bi-lightbulb me-1"></i>Hints
                    </div>
                    <p className="mb-0" style={{ fontSize: 12.5, color: '#78350f', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{selected.hints}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Editor column */}
          <div className="col-12 col-lg-7">
            <div className="card" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
                  {selected.kind === 'web' ? (
                    <span className="badge" style={{ background: '#2563eb', fontSize: 12, padding: '7px 12px' }}>
                      <i className="bi bi-filetype-html me-1"></i>HTML &amp; CSS — Live Preview
                    </span>
                  ) : (
                    <select className="form-select form-select-sm" value={language} disabled={!!CATEGORY_LANGUAGE[selected.category]}
                      onChange={(e) => changeLanguage(e.target.value)} style={{ width: 190, fontSize: 13 }}>
                      {(CATEGORY_LANGUAGE[selected.category]
                        ? LANGUAGES.filter((l) => l.id === CATEGORY_LANGUAGE[selected.category])
                        : LANGUAGES
                      ).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                    </select>
                  )}
                  <div className="d-flex gap-2 ms-auto flex-wrap">
                    <button type="button" className="btn btn-outline-secondary" onClick={resetCode} disabled={busy}
                      style={{ borderRadius: 10, fontSize: 13 }}>
                      <i className="bi bi-arrow-counterclockwise me-1"></i>Reset Code
                    </button>
                    <button type="button" className="btn btn-outline-primary" onClick={runCode} disabled={busy}
                      style={{ borderRadius: 10, fontSize: 13 }}>
                      {busy === 'run' ? <span><LoadingSpinner small />Running...</span> : <span><i className="bi bi-play-fill me-1"></i>{selected.kind === 'web' ? 'Run Preview' : 'Run Code'}</span>}
                    </button>
                    <button type="button" className="btn btn-success" onClick={() => submitCode(false)} disabled={busy}
                      style={{ borderRadius: 10, fontSize: 13 }}>
                      {busy === 'submit' ? <span><LoadingSpinner small />Judging...</span> : <span><i className="bi bi-check2-circle me-1"></i>Submit Code</span>}
                    </button>
                  </div>
                </div>

                <CodeEditor code={code} language={language} onChange={setCode} />

                {selected.kind === 'web' ? (
                  <div className="mt-3">
                    <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>
                      Live Preview
                      <span className="text-muted fw-normal ms-2">Click <strong>Run Preview</strong> to refresh after editing</span>
                      {runResult && <span className="badge ms-2 bg-success" style={{ fontSize: 11 }}>Rendered</span>}
                    </label>
                    <iframe key={previewKey} title="HTML live preview" sandbox="allow-scripts"
                      srcDoc={code} style={{ width: '100%', height: 340, borderRadius: 12, border: '1px solid #e5e7eb', background: '#fff' }} />
                  </div>
                ) : (
                  <>
                    <div className="mt-3">
                      <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Custom Input (stdin)</label>
                      <textarea className="form-control font-monospace" rows={3} value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)} style={{ fontSize: 13 }}></textarea>
                    </div>

                    <div className="mt-3">
                      <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>
                        Output
                        {runResult && (
                          <span className={`badge ms-2 ${runResult.status === 'success' ? 'bg-success' : 'bg-danger'}`} style={{ fontSize: 11 }}>
                            {runResult.status}
                            {runResult.time != null ? ` • ${runResult.time}s` : ''}
                            {runResult.memory != null ? ` • ${runResult.memory} KB` : ''}
                          </span>
                        )}
                      </label>
                      <pre className={`ca-output-pre ${outputIsError ? 'ca-output-error' : ''}`}>
                        {runResult ? (outputText || '(no output)') : 'Run your code to see output here.'}
                      </pre>
                    </div>
                  </>
                )}

                {submitResult && (
                  <div className="mt-3 p-3 rounded-3" style={{
                    background: submitResult.passed ? '#f0fdf4' : '#fef2f2',
                    border: `1px solid ${submitResult.passed ? '#bbf7d0' : '#fecaca'}`,
                  }}>
                    <div className="d-flex align-items-center gap-2 mb-2 flex-wrap">
                      {submitResult.passed
                        ? <i className="bi bi-trophy" style={{ color: '#16a34a', fontSize: 18 }}></i>
                        : <i className="bi bi-x-circle" style={{ color: '#dc2626', fontSize: 18 }}></i>}
                      <strong style={{ fontSize: 14 }}>
                        {submitResult.passed ? 'All tests passed!' : 'Not all tests passed'}
                      </strong>
                      <span className="text-muted small">
                        {submitResult.passed_count}/{submitResult.total_count} passed
                        {submitResult.time_ms != null ? ` • ${submitResult.time_ms} ms` : ''}
                      </span>
                      {submitResult.newly_solved && <span className="badge bg-success">Newly Solved 🎉</span>}
                    </div>
                    <div className="list-group list-group-flush">
                      {(submitResult.results || []).map((r) => (
                        <div key={r.index} className="list-group-item px-0 py-2 d-flex justify-content-between align-items-center"
                          style={{ background: 'transparent', fontSize: 13 }}>
                          <span>
                            <i className={`bi ${r.passed ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} me-2`}></i>
                            {selected.kind === 'web'
                              ? (r.description || `Check ${r.index}`)
                              : <>Test {r.index} <span className="text-muted small">({r.visible ? 'sample' : 'hidden'})</span></>}
                            {r.time != null && <span className="text-muted small ms-2">{r.time}s{r.memory != null ? ` • ${r.memory} KB` : ''}</span>}
                          </span>
                          <span className={`badge ${r.passed ? 'bg-success' : 'bg-danger'}`}>{r.passed ? 'Passed' : 'Failed'}</span>
                        </div>
                      ))}
                    </div>
                    {(submitResult.results || []).filter((r) => r.visible && !r.passed && r.expected_output !== undefined).map((r) => (
                      <div key={`exp-${r.index}`} className="mt-2">
                        <div className="small fw-bold">Test {r.index} — your output vs expected</div>
                        <pre className="ca-sample-pre mb-1">{`Your output:\n${r.stdout || '(empty)'}`}</pre>
                        <pre className="ca-sample-pre">{`Expected:\n${r.expected_output || ''}`}</pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Malpractice warning modal (same behaviour as the Quiz module) */}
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
      </StudyVersePage>
    );
  }

  // ---- Problem list dashboard ----
  return (
    <StudyVersePage emoji="💻" icon="bi-code-square" title="CodeArena"
      description="Coding Practice — 225 problems across Python, Java, JavaScript, HTML & CSS and DSA, with real code execution and live web previews.">
      {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}

      {stats && (
        <div className="row g-3 mb-4">
          <div className="col-6 col-lg-3">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-3 text-center">
                <div className="fw-bold" style={{ fontSize: 24, color: '#4F46E5' }}>{stats.total_solved}<span className="text-muted" style={{ fontSize: 14 }}>/{stats.total_problems}</span></div>
                <div className="text-muted small">Total Solved · {stats.total_attempted ?? 0} attempted</div>
              </div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-3 text-center">
                <div className="fw-bold" style={{ fontSize: 24, color: '#10B981' }}>{stats.accuracy}%</div>
                <div className="text-muted small">Accuracy ({stats.passed_submissions}/{stats.total_submissions} submissions)</div>
              </div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-3">
                <div className="text-muted small mb-2 text-center">By Difficulty</div>
                {['Easy', 'Medium', 'Hard'].map((d) => (
                  <div key={d} className="d-flex justify-content-between" style={{ fontSize: 12 }}>
                    <span style={{ color: DIFF_COLORS[d], fontWeight: 600 }}>{d}</span>
                    <span>{stats.by_difficulty?.[d]?.solved ?? 0}/{stats.by_difficulty?.[d]?.total ?? 0}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="col-6 col-lg-3">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-3">
                <div className="text-muted small mb-2 text-center">Solved by Language</div>
                {stats.by_language && Object.keys(stats.by_language).length > 0 ? (
                  Object.entries(stats.by_language).map(([lang, n]) => (
                    <div key={lang} className="d-flex justify-content-between" style={{ fontSize: 12 }}>
                      <span className="text-capitalize">{lang}</span><span>{n}</span>
                    </div>
                  ))
                ) : <div className="text-muted small text-center">No solves yet</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Category collections: 45 problems each (15 Easy / 20 Medium / 10 Hard) */}
      <div className="row g-3 mb-4">
        {(categories.length ? categories : CATEGORIES.map((c) => ({ name: c.name, solved: 0, total: 45 }))).map((cat) => {
          const meta = CATEGORIES.find((c) => c.name === cat.name) || { icon: 'bi-code-square', color: '#4F46E5' };
          const bc = stats?.by_category?.[cat.name];
          const solved = bc ? bc.solved : (cat.solved || 0);
          const pct = cat.total ? Math.round((solved / cat.total) * 100) : 0;
          const active = categoryFilter === cat.name;
          return (
            <div key={cat.name} className="col-6 col-lg">
              <div className="card h-100" onClick={() => selectCategory(cat.name)}
                style={{ borderRadius: 16, border: active ? `2px solid ${meta.color}` : '1px solid #eef0f6', background: '#fff', cursor: 'pointer', transition: 'all 0.2s ease' }}>
                <div className="card-body p-3">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <span style={{ width: 34, height: 34, borderRadius: 9, background: meta.color + '1a', color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
                      <i className={`bi ${meta.icon}`}></i>
                    </span>
                    <span className="fw-bold" style={{ fontSize: 12.5, lineHeight: 1.25 }}>{cat.name}</span>
                  </div>
                  <div className="progress mb-2" style={{ height: 7 }}>
                    <div className="progress-bar" style={{ width: `${pct}%`, background: meta.color }}></div>
                  </div>
                  <div className="text-muted" style={{ fontSize: 11 }}>
                    {solved}/{cat.total} solved{bc ? ` · ${bc.attempted} attempted` : ''}<br />
                    E {bc?.easy?.solved ?? 0}/15 · M {bc?.medium?.solved ?? 0}/20 · H {bc?.hard?.solved ?? 0}/10
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="d-flex flex-wrap gap-2 align-items-center mb-4">
        <div className="position-relative" style={{ width: 260, maxWidth: '100%' }}>
          <i className="bi bi-search" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', fontSize: 13 }}></i>
          <input type="text" className="form-control" placeholder="Search problems..." value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: 34, borderRadius: 10, fontSize: 13, height: 40 }} />
        </div>
        <select className="form-select" value={topicFilter} onChange={(e) => setTopicFilter(e.target.value)}
          style={{ width: 220, borderRadius: 10, fontSize: 13, height: 40 }}>
          <option value="All">All Topics</option>
          {categoryTopics.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <div className="d-flex gap-1 flex-wrap">
          {['All', 'Easy', 'Medium', 'Hard'].map((d) => (
            <button key={d} type="button" className={`btn btn-sm ${diffFilter === d ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => setDiffFilter(d)} style={{ borderRadius: 999, fontSize: 12, padding: '6px 14px' }}>
              {d}{d !== 'All' ? ` (${difficultyCounts[d] || 0})` : ''}
            </button>
          ))}
        </div>
        {categoryFilter !== 'All' && (
          <span className="badge" style={{ background: '#4F46E5', fontSize: 12, padding: '7px 12px' }}>
            {categoryFilter} <i className="bi bi-x-circle ms-1" style={{ cursor: 'pointer' }} onClick={() => selectCategory(categoryFilter)}></i>
          </span>
        )}
      </div>

      {loading ? (
        <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}><LoadingSpinner /></div>
      ) : filtered.length === 0 ? (
        <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
          <i className="bi bi-code-square" style={{ fontSize: 44, color: '#c7d2fe', display: 'block', marginBottom: 12 }}></i>
          <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>No problems match your filters.</p>
        </div>
      ) : (
        <div className="row g-3">
          {filtered.map((p) => (
            <div key={p.id} className="col-12 col-md-6 col-xl-4">
              <div className="card h-100 ca-problem-card" style={{ borderRadius: 16, border: '1px solid #eef0f6', background: '#fff', cursor: 'pointer', transition: 'all 0.25s ease' }}
                onClick={async () => { await openProblem(p); setView('problem'); }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 10px 32px rgba(79,70,229,0.12)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
              >
                <div className="card-body p-4 d-flex flex-column">
                  <div className="d-flex justify-content-between align-items-start mb-2">
                    <h6 className="fw-bold mb-0" style={{ fontSize: 15, lineHeight: 1.35 }}>{p.title}</h6>
                    {p.solved && <span className="badge bg-success flex-shrink-0 ms-2"><i className="bi bi-check-lg"></i>Solved</span>}
                  </div>
                  <p className="text-muted mb-3 flex-grow-1" style={{ fontSize: 12.5, lineHeight: 1.55 }}>{p.description}</p>
                  <div className="d-flex gap-2 flex-wrap">
                    <span className="badge" style={{ background: '#4F46E5', color: '#fff', fontSize: 11 }}>{p.category}</span>
                    <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>{p.topic}</span>
                    <span className="badge" style={{ background: DIFF_COLORS[p.difficulty] + '1a', color: DIFF_COLORS[p.difficulty], fontSize: 11 }}>{p.difficulty}</span>
                    {p.kind === 'web' && <span className="badge bg-info" style={{ fontSize: 11 }}><i className="bi bi-play-btn me-1"></i>Live Preview</span>}
                  </div>
                  <button type="button" className="btn btn-primary w-100 mt-3"
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13, padding: '9px 16px' }}>
                    <i className="bi bi-code-slash me-1"></i>{p.solved ? 'Practice Again' : 'Solve Problem'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </StudyVersePage>
  );
}

export default CodeArena;
