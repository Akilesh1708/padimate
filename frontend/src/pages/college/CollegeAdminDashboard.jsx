import React, { useState, useEffect, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import { collegeAPI } from '../../services/api';
import { getUser, logout } from '../../services/auth';

const QTYPES = [
  { id: 'mcq', label: 'MCQ' },
  { id: 'aptitude', label: 'Aptitude' },
  { id: 'logical', label: 'Logical Reasoning' },
  { id: 'verbal', label: 'Verbal Ability' },
  { id: 'technical', label: 'Technical' },
];

const fld = { fontSize: 13, borderRadius: 10 };
const blankForm = () => ({
  subject: '', qtype: 'mcq', question_text: '',
  option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A',
});

// College Admin Dashboard - Question Bank module.
// Teacher enters how many questions to add, clicks Generate Questions to
// see exactly that many blank forms, fills them, then Add Questions saves
// every question to the database. Repeatable any number of times; saved
// questions are never overwritten.
function CollegeAdminDashboard() {
  const user = getUser();
  const role = user?.role === 'admin' ? 'superadmin' : user?.role;
  const isSuper = role === 'superadmin';

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [colleges, setColleges] = useState([]);
  const [selectedCollegeId, setSelectedCollegeId] = useState(user?.college_id || '');

  const [countInput, setCountInput] = useState('');
  const [forms, setForms] = useState([]);
  const [saving, setSaving] = useState(false);
  const [savedQuestions, setSavedQuestions] = useState([]);

  const scopeParams = useCallback(() => (
    isSuper && selectedCollegeId ? { college_id: Number(selectedCollegeId) } : {}
  ), [isSuper, selectedCollegeId]);

  const flash = (msg) => { setMessage(msg); setError(''); setTimeout(() => setMessage(''), 6000); };
  const fail = (msg) => { setError(msg); setMessage(''); };

  const loadQuestions = useCallback(async () => {
    try {
      const res = await collegeAPI.listQuestions(scopeParams());
      setSavedQuestions(res.data.questions || []);
    } catch (err) {
      fail(err?.response?.data?.error || 'Failed to load saved questions.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeParams]);

  useEffect(() => {
    collegeAPI.listColleges()
      .then((res) => {
        setColleges(res.data.colleges || []);
        if (isSuper && !selectedCollegeId && res.data.colleges?.length) {
          setSelectedCollegeId(String(res.data.colleges[0].id));
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { loadQuestions(); }, [loadQuestions]);

  if (!user || !['admin', 'college_admin', 'faculty'].includes(user.role)) {
    return <Navigate to="/college-admin/login" replace />;
  }

  const collegeName = isSuper
    ? (colleges.find((c) => String(c.id) === String(selectedCollegeId))?.name || 'College Admin')
    : (colleges.find((c) => c.id === user.college_id)?.name || 'College Admin Dashboard');

  const generateForms = () => {
    if (saving) return;
    const n = Number(countInput);
    if (!Number.isInteger(n) || n < 1) {
      fail('Enter a valid number of questions (1 or more).');
      return;
    }
    if (n > 500) {
      fail('Please enter 500 or fewer questions at a time.');
      return;
    }
    setError('');
    setForms(Array.from({ length: n }, blankForm));
  };

  const updateForm = (idx, field, value) => {
    setForms((prev) => prev.map((f, i) => (i === idx ? { ...f, [field]: value } : f)));
  };

  const validateAll = () => {
    for (let i = 0; i < forms.length; i++) {
      const f = forms[i];
      const checks = [
        ['subject', 'Subject'],
        ['question_text', 'Question'],
        ['option_a', 'Option A'],
        ['option_b', 'Option B'],
        ['option_c', 'Option C'],
        ['option_d', 'Option D'],
      ];
      for (const [field, label] of checks) {
        if (!String(f[field] || '').trim()) return `Question ${i + 1}: ${label} is required.`;
      }
      if (!['A', 'B', 'C', 'D'].includes(f.correct_option)) {
        return `Question ${i + 1}: Correct Answer must be A, B, C or D.`;
      }
    }
    return null;
  };

  const saveAll = async () => {
    if (saving || forms.length === 0) return;
    const problem = validateAll();
    if (problem) {
      fail(problem);
      return;
    }
    if (isSuper && !selectedCollegeId) {
      fail('Please select a college first.');
      return;
    }
    setSaving(true);
    setError('');
    let saved = 0;
    try {
      for (let i = 0; i < forms.length; i++) {
        const f = forms[i];
        try {
          // eslint-disable-next-line no-await-in-loop
          await collegeAPI.createQuestion({
            subject: f.subject.trim(),
            qtype: f.qtype,
            question_text: f.question_text.trim(),
            option_a: f.option_a.trim(),
            option_b: f.option_b.trim(),
            option_c: f.option_c.trim(),
            option_d: f.option_d.trim(),
            correct_option: f.correct_option,
            college_id: isSuper ? Number(selectedCollegeId) : undefined,
          });
          saved++;
        } catch (err) {
          fail(`Question ${i + 1}: ${err?.response?.data?.error || 'could not be saved.'} ${saved} question(s) were saved before this error.`);
          loadQuestions();
          return;
        }
      }
      flash(`${saved} question(s) added successfully.`);
      setForms([]);
      setCountInput('');
      loadQuestions();
    } finally {
      setSaving(false);
    }
  };

  const inp = (idx, field, props = {}) => (
    <input className="form-control" style={fld} value={forms[idx][field]}
      onChange={(e) => updateForm(idx, field, e.target.value)} {...props} />
  );

  return (
    <div style={{ background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)', color: '#fff' }}>
        <div className="container py-3 d-flex align-items-center gap-3 flex-wrap">
          <img src="/assets/padimate-logo.png" alt="PadiMate Logo" style={{ width: 40, height: 'auto', borderRadius: 10 }} />
          <div className="flex-grow-1" style={{ minWidth: 180 }}>
            <div className="fw-bold" style={{ fontSize: 18 }}>College Admin Dashboard</div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.65)' }}>{collegeName} · {user.email}</div>
          </div>
          <span className="badge" style={{ background: '#4F46E5', fontSize: 12 }}>
            {isSuper ? 'Super Admin' : role === 'college_admin' ? 'College Admin' : 'Faculty'}
          </span>
          {isSuper && (
            <select className="form-select form-select-sm" style={{ width: 220, fontSize: 13 }} value={selectedCollegeId}
              onChange={(e) => setSelectedCollegeId(e.target.value)}>
              <option value="">Select a college…</option>
              {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <button type="button" className="btn btn-sm btn-outline-light" onClick={() => logout()}>
            <i className="bi bi-box-arrow-right me-1"></i>Logout
          </button>
        </div>
      </div>

      <div className="container py-4">
        {message && <div className="alert alert-success py-2" style={{ fontSize: 13 }}>{message}</div>}
        {error && <div className="alert alert-danger py-2" style={{ fontSize: 13 }}>{error}</div>}

        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
              <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>
                <i className="bi bi-question-circle me-2" style={{ color: '#4F46E5' }}></i>Question Bank
              </h5>
              <span className="badge bg-primary ms-auto">{savedQuestions.length} saved questions</span>
            </div>

            <div className="d-flex align-items-end gap-2 flex-wrap mb-3">
              <div style={{ width: 240 }}>
                <label className="form-label fw-semibold" style={{ fontSize: 12.5 }}>Number of Questions</label>
                <input type="number" min="1" className="form-control" style={fld} placeholder="Enter number"
                  value={countInput} disabled={saving}
                  onChange={(e) => setCountInput(e.target.value)} />
              </div>
              <button type="button" className="btn btn-primary btn-sm" style={{ borderRadius: 10, fontSize: 13 }}
                disabled={saving} onClick={generateForms}>
                <i className="bi bi-ui-plus-square me-1"></i>Generate Questions
              </button>
            </div>
            <p className="text-muted mb-0" style={{ fontSize: 12.5 }}>
              Enter how many questions you want to add, click Generate Questions, fill every form, then click Add Questions.
              You can repeat this process any number of times — previously saved questions stay in the bank below.
            </p>
          </div>
        </div>

        {forms.map((f, idx) => (
          <div key={idx} className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-4">
              <div className="fw-bold mb-3" style={{ fontSize: 14 }}>
                <span className="badge bg-primary me-2">Question {idx + 1}</span>
              </div>
              <div className="row g-2 mb-2">
                <div className="col-md-3">
                  <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Subject</label>
                  {inp(idx, 'subject', { placeholder: 'e.g. Mathematics', disabled: saving })}
                </div>
                <div className="col-md-3">
                  <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Type</label>
                  <select className="form-control" style={fld} value={f.qtype} disabled={saving}
                    onChange={(e) => updateForm(idx, 'qtype', e.target.value)}>
                    {QTYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Question</label>
                  <textarea className="form-control" style={fld} rows={2} value={f.question_text} disabled={saving}
                    onChange={(e) => updateForm(idx, 'question_text', e.target.value)} placeholder="Enter the question" />
                </div>
              </div>
              <div className="row g-2">
                {['option_a', 'option_b', 'option_c', 'option_d'].map((field, i) => (
                  <div key={field} className="col-md-3">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Option {['A', 'B', 'C', 'D'][i]}</label>
                    {inp(idx, field, { placeholder: `Option ${['A', 'B', 'C', 'D'][i]}`, disabled: saving })}
                  </div>
                ))}
                <div className="col-md-3">
                  <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Correct Answer</label>
                  <select className="form-control" style={fld} value={f.correct_option} disabled={saving}
                    onChange={(e) => updateForm(idx, 'correct_option', e.target.value)}>
                    {['A', 'B', 'C', 'D'].map((o) => <option key={o} value={o}>Option {o}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>
        ))}

        {forms.length > 0 && (
          <button type="button" className="btn btn-success px-4 py-2 mb-4" disabled={saving} onClick={saveAll}
            style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
            {saving
              ? <span><span className="spinner-border spinner-border-sm me-2"></span>Saving questions…</span>
              : <span><i className="bi bi-check2-circle me-2"></i>Add Questions</span>}
          </button>
        )}

        <div className="card" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}>
              <i className="bi bi-collection me-2" style={{ color: '#4F46E5' }}></i>Saved Questions
              <span className="badge bg-primary ms-2">{savedQuestions.length}</span>
            </h5>
            {savedQuestions.map((q) => (
              <div key={q.id} className="py-3" style={{ borderBottom: '1px solid #f3f4f6' }}>
                <div className="d-flex gap-2 flex-wrap mb-1">
                  <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>{q.qtype}</span>
                  <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.subject || '—'}</span>
                </div>
                <div className="fw-semibold" style={{ fontSize: 13.5 }}>{q.question_text}</div>
                <div className="text-muted" style={{ fontSize: 12.5 }}>
                  A) {q.option_a} &nbsp; B) {q.option_b} &nbsp; C) {q.option_c} &nbsp; D) {q.option_d}
                </div>
                <div style={{ fontSize: 12, color: '#047857' }}>Correct: {q.correct_option}</div>
              </div>
            ))}
            {savedQuestions.length === 0 && (
              <p className="text-muted mb-0" style={{ fontSize: 13 }}>No questions saved yet — generate forms above and click Add Questions.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CollegeAdminDashboard;
