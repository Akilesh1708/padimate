import React, { useMemo, useState } from 'react';
import { collegeAPI } from '../../services/api';

// LeetCode-style Testcase / Test Result panel shown below the student code
// editor. Public cases come from the question payload (inputs only);
// custom cases are the student's own stdin. Running uses the student run
// endpoint — hidden cases are never exposed here, they grade at submit.
const MONO = "'Consolas', 'Courier New', monospace";
const BOX_STYLE = {
  background: '#2b2b3d', border: '1px solid #3a3a52', borderRadius: 8, padding: '10px 12px',
  fontFamily: MONO, fontSize: 13, color: '#e6edf3', whiteSpace: 'pre-wrap', wordBreak: 'break-word', minHeight: 44,
};
const PILL_STYLE = (active) => ({
  display: 'inline-flex', alignItems: 'center', gap: 5, background: active ? '#37375a' : 'transparent',
  color: active ? '#fff' : '#c9d1e3', border: '1px solid ' + (active ? '#56568a' : 'transparent'),
  borderRadius: 8, padding: '5px 12px', fontSize: 13, cursor: 'pointer',
});

function verdictOf(results, passed) {
  if (results == null) return null;
  if (passed === true || results.every((r) => r.passed === true)) return { text: 'Accepted', color: '#4ade80' };
  if (results.some((r) => r.expected != null && r.passed === false)) return { text: 'Wrong Answer', color: '#f87171' };
  if (results.some((r) => r.status && r.status !== 'success')) return { text: 'Error', color: '#f87171' };
  return { text: 'Completed', color: '#c9d1e3' };
}

function ProgTestPanel({ assessmentId, questionId, publicCases = [], language, code, readOnly = false, reviewEntry = null }) {
  const reviewResults = (reviewEntry && reviewEntry.results) || null;
  const [tab, setTab] = useState(reviewResults ? 'result' : 'testcase');
  const [customs, setCustoms] = useState([]);
  const [selKey, setSelKey] = useState(null);
  const [results, setResults] = useState(null);
  const [resultSel, setResultSel] = useState(0);
  const [running, setRunning] = useState(false);

  const cases = useMemo(() => [
    ...publicCases.map((c, i) => ({ kind: 'public', index: i, label: `Case ${i + 1}`, input: c.input || '' })),
    ...customs.map((c, i) => ({ kind: 'custom', id: c.id, label: `Custom ${i + 1}`, input: c.input })),
  ], [publicCases, customs]);
  const caseKey = (c) => (c.kind === 'public' ? `p:${c.index}` : `c:${c.id}`);
  const current = cases.find((c) => caseKey(c) === selKey) || cases[0] || null;

  const displayResults = reviewResults
    ? reviewResults.map((r) => ({
      input: r.input ?? '', output: r.stdout ?? '', expected: r.expected_output ?? null,
      stderr: r.stderr || '', passed: r.passed ?? null, status: r.passed ? 'success' : 'error', time: 0,
    }))
    : results;
  const verdict = verdictOf(displayResults, reviewEntry ? !!reviewEntry.passed : undefined);
  const runtimeMs = displayResults ? Math.round(displayResults.reduce((s, r) => s + (Number(r.time) || 0), 0) * 1000) : 0;
  const shownResult = displayResults && displayResults[Math.min(resultSel, displayResults.length - 1)];

  const addCustom = () => {
    if (customs.length >= 5) return;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    setCustoms((p) => [...p, { id, input: '' }]);
    setSelKey(`c:${id}`);
  };

  const runAll = async () => {
    if (running || cases.length === 0) return;
    setRunning(true);
    const out = [];
    for (const cs of cases) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const res = await collegeAPI.runStudentCode(assessmentId, {
          question_id: questionId,
          language: language || 'python',
          code: code || '',
          stdin: cs.input || '',
          test_index: cs.kind === 'public' ? cs.index : null,
        });
        const d = res.data || {};
        out.push({
          input: cs.input || '', output: d.stdout ?? '', expected: d.expected_output ?? null,
          stderr: d.stderr || d.compile_output || '', passed: d.passed ?? null,
          status: d.status || '', time: d.time || 0,
        });
      } catch (err) {
        out.push({
          input: cs.input || '', output: '', expected: null,
          stderr: err?.response?.data?.error || 'Could not run code.',
          passed: null, status: 'error', time: 0,
        });
      }
    }
    setResults(out);
    setResultSel(0);
    setRunning(false);
    setTab('result');
  };

  return (
    <div style={{ background: '#1e1e2e', border: '1px solid #45475a', borderRadius: 10, overflow: 'hidden', marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#252535', borderBottom: '1px solid #45475a', padding: '4px 10px' }}>
        <button type="button" onClick={() => setTab('testcase')}
          style={{ background: tab === 'testcase' ? '#37375a' : 'transparent', color: tab === 'testcase' ? '#fff' : '#c9d1e3', border: 'none', borderRadius: 6, padding: '5px 12px', fontSize: 13, cursor: 'pointer' }}>
          <i className="bi bi-check2-square me-1" style={{ color: tab === 'testcase' ? '#4ade80' : '#9aa3b2' }}></i>Testcase
        </button>
        <button type="button" onClick={() => setTab('result')}
          style={{ background: tab === 'result' ? '#37375a' : 'transparent', color: tab === 'result' ? '#fff' : '#c9d1e3', border: 'none', borderRadius: 6, padding: '5px 12px', fontSize: 13, cursor: 'pointer' }}>
          <i className="bi bi-terminal me-1" style={{ color: tab === 'result' ? '#4ade80' : '#9aa3b2' }}></i>Test Result
        </button>
        <span style={{ flex: 1 }}></span>
        {!readOnly && (
          <button type="button" className="btn btn-success btn-sm" disabled={running || cases.length === 0} onClick={runAll}
            style={{ borderRadius: 8, fontSize: 13 }}>
            {running
              ? <span><span className="spinner-border spinner-border-sm me-1"></span>Running…</span>
              : <span><i className="bi bi-play-fill me-1"></i>Run</span>}
          </button>
        )}
      </div>

      {tab === 'testcase' && (
        <div className="p-3">
          {cases.length === 0 ? (
            <div className="text-muted" style={{ fontSize: 13 }}>No test cases for this question.</div>
          ) : (
            <>
              <div className="d-flex flex-wrap gap-1 mb-3">
                {cases.map((c) => (
                  <button key={caseKey(c)} type="button" onClick={() => setSelKey(caseKey(c))} style={PILL_STYLE(current && caseKey(current) === caseKey(c))}>
                    {c.label}
                  </button>
                ))}
                {!readOnly && customs.length < 5 && (
                  <button type="button" onClick={addCustom} title="Add custom test case"
                    style={{ background: 'transparent', color: '#c9d1e3', border: '1px dashed #56568a', borderRadius: 8, padding: '5px 11px', fontSize: 14, cursor: 'pointer' }}>
                    +
                  </button>
                )}
              </div>
              {current && current.kind === 'public' && (
                <>
                  <div className="small fw-semibold mb-1" style={{ color: '#c9d1e3' }}>Input</div>
                  <pre style={BOX_STYLE}>{current.input || '(no input)'}</pre>
                </>
              )}
              {current && current.kind === 'custom' && (
                <>
                  <div className="small fw-semibold mb-1" style={{ color: '#c9d1e3' }}>Custom Input (stdin)</div>
                  <textarea className="form-control font-monospace" rows={3} value={current.input} disabled={readOnly}
                    onChange={(e) => setCustoms((p) => p.map((x) => (x.id === current.id ? { ...x, input: e.target.value } : x)))}
                    placeholder="Type the input your program will read…"
                    style={{ background: '#2b2b3d', border: '1px solid #3a3a52', color: '#e6edf3', fontSize: 13 }} />
                </>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'result' && (
        <div className="p-3">
          {!displayResults ? (
            <div className="text-muted" style={{ fontSize: 13 }}>
              {readOnly ? 'No result available.' : 'Run your code to see the result here.'}
            </div>
          ) : (
            <>
              <div className="d-flex align-items-center gap-3 flex-wrap mb-3">
                <strong style={{ color: verdict.color, fontSize: 17 }}>{verdict.text}</strong>
                {!reviewResults && <span className="text-muted" style={{ fontSize: 13 }}>Runtime: {runtimeMs} ms</span>}
              </div>
              <div className="d-flex flex-wrap gap-1 mb-3">
                {displayResults.map((r, i) => (
                  <button key={i} type="button" onClick={() => setResultSel(i)} style={PILL_STYLE(resultSel === i)}>
                    {r.passed === true
                      ? <i className="bi bi-check-square-fill" style={{ color: '#4ade80' }}></i>
                      : r.passed === false
                        ? <i className="bi bi-x-square-fill" style={{ color: '#f87171' }}></i>
                        : <i className="bi bi-dash-square" style={{ color: '#9aa3b2' }}></i>}
                    Case {i + 1}
                  </button>
                ))}
              </div>
              {shownResult && (
                <>
                  <div className="small fw-semibold mb-1" style={{ color: '#c9d1e3' }}>Input</div>
                  <pre style={BOX_STYLE}>{shownResult.input || '(no input)'}</pre>
                  <div className="small fw-semibold mt-3 mb-1" style={{ color: '#c9d1e3' }}>Output</div>
                  <pre style={{ ...BOX_STYLE, color: shownResult.stderr && !shownResult.output ? '#fca5a5' : '#e6edf3' }}>
                    {shownResult.output || shownResult.stderr || '(no output)'}
                  </pre>
                  {shownResult.expected != null && (
                    <>
                      <div className="small fw-semibold mt-3 mb-1" style={{ color: '#c9d1e3' }}>Expected</div>
                      <pre style={BOX_STYLE}>{shownResult.expected || '(empty)'}</pre>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default ProgTestPanel;
