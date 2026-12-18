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
const inputCls = 'form-control';

function SectionCard({ title, icon, children, right }) {
  return (
    <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
      <div className="card-body p-4">
        <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
          <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}><i className={`bi ${icon} me-2`} style={{ color: '#4F46E5' }}></i>{title}</h5>
          {right && <div className="ms-auto d-flex gap-2 flex-wrap">{right}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

// College Admin Dashboard with exactly two modules:
//  1) Assessment Details - create assessments first
//  2) Question Bank      - select an assessment, then add its questions
function CollegeAdminDashboard() {
  const user = getUser();
  const role = user?.role === 'admin' ? 'superadmin' : user?.role;
  const isSuper = role === 'superadmin';

  const [tab, setTab] = useState('assessments'); // assessments | questions
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [colleges, setColleges] = useState([]);
  const [selectedCollegeId, setSelectedCollegeId] = useState(user?.college_id || '');

  const [assessments, setAssessments] = useState([]);
  const [assessmentForm, setAssessmentForm] = useState({
    name: '', subject: '', department: '', year: '', section: '',
    duration_minutes: 60, passing_marks: 0, start_at: '', end_at: '',
  });
  const [editingAssessmentId, setEditingAssessmentId] = useState(null);

  const [questions, setQuestions] = useState([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState('');
  const [qFilter, setQFilter] = useState({ subject: '', qtype: 'All', q: '' });
  const [qForm, setQForm] = useState({
    subject: '', qtype: 'mcq', question_text: '',
    option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A',
  });
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [uploadResult, setUploadResult] = useState(null);

  const scopeParams = useCallback(() => (
    isSuper && selectedCollegeId ? { college_id: Number(selectedCollegeId) } : {}
  ), [isSuper, selectedCollegeId]);

  const flash = (msg) => { setMessage(msg); setError(''); setTimeout(() => setMessage(''), 4000); };
  const fail = (err, fallback) => { setError(err?.response?.data?.error || fallback); setMessage(''); };

  const loadAssessments = useCallback(async () => {
    try {
      const res = await collegeAPI.listAssessments(scopeParams());
      setAssessments(res.data.assessments || []);
    } catch (err) {
      fail(err, 'Failed to load assessments.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeParams]);

  const loadQuestions = useCallback(async () => {
    try {
      const params = { ...scopeParams() };
      if (qFilter.subject) params.subject = qFilter.subject;
      if (qFilter.qtype !== 'All') params.qtype = qFilter.qtype;
      if (qFilter.q) params.q = qFilter.q;
      if (selectedAssessmentId) params.assessment_id = Number(selectedAssessmentId);
      const res = await collegeAPI.listQuestions(params);
      setQuestions(res.data.questions || []);
    } catch (err) {
      fail(err, 'Failed to load questions.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeParams, qFilter, selectedAssessmentId]);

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

  useEffect(() => { loadAssessments(); }, [loadAssessments]);
  useEffect(() => { if (tab === 'questions') loadQuestions(); }, [tab, loadQuestions]);

  if (!user || !['admin', 'college_admin', 'faculty'].includes(user.role)) {
    return <Navigate to="/college-admin/login" replace />;
  }

  const collegeName = isSuper
    ? (colleges.find((c) => String(c.id) === String(selectedCollegeId))?.name || 'College Admin')
    : (colleges.find((c) => c.id === user.college_id)?.name || 'College Admin Dashboard');

  const inp = (name, obj, setObj, props = {}) => (
    <input name={name} className={inputCls} style={fld} value={obj[name] ?? ''}
      onChange={(e) => setObj({ ...obj, [name]: e.target.value })} {...props} />
  );

  const toUtcIso = (v) => (v ? new Date(v).toISOString() : '');
  const toLocalInput = (iso) => {
    if (!iso) return '';
    let s = String(iso).trim();
    if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
    const dt = new Date(s);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };
  const fmtWhen = (v) => {
    if (!v) return '—';
    const s = String(v).trim();
    const d = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(s) ? s : `${s}Z`);
    return Number.isNaN(d.getTime()) ? s : d.toLocaleString();
  };

  // ---------- Assessment Details ----------
  const saveAssessment = async (e) => {
    e.preventDefault();
    const payload = {
      ...assessmentForm,
      start_at: toUtcIso(assessmentForm.start_at),
      end_at: toUtcIso(assessmentForm.end_at),
      questions: [],
      college_id: isSuper ? Number(selectedCollegeId) : undefined,
    };
    if (isSuper && !selectedCollegeId) { setError('Please select a college first.'); return; }
    try {
      if (editingAssessmentId) {
        await collegeAPI.updateAssessment(editingAssessmentId, payload);
        flash('Assessment updated.');
      } else {
        await collegeAPI.createAssessment(payload);
        flash('Assessment created. Now open Question Bank, select this assessment, and add its questions.');
      }
      setEditingAssessmentId(null);
      setAssessmentForm({ name: '', subject: '', department: '', year: '', section: '', duration_minutes: 60, passing_marks: 0, start_at: '', end_at: '' });
      loadAssessments();
    } catch (err) { fail(err, 'Could not save the assessment.'); }
  };

  const editAssessment = async (a) => {
    try {
      const res = await collegeAPI.getAssessment(a.id);
      const d = res.data;
      setEditingAssessmentId(a.id);
      setAssessmentForm({
        name: d.name, subject: d.subject || '', department: d.department || '',
        year: d.year || '', section: d.section || '',
        duration_minutes: d.duration_minutes, passing_marks: d.passing_marks,
        start_at: toLocalInput(d.start_at), end_at: toLocalInput(d.end_at),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { fail(err, 'Could not load the assessment for editing.'); }
  };

  const removeAssessment = async (a) => {
    if (!window.confirm(`Delete assessment "${a.name}" and all its submissions?`)) return;
    try {
      await collegeAPI.deleteAssessment(a.id);
      flash('Assessment deleted.');
      if (String(selectedAssessmentId) === String(a.id)) setSelectedAssessmentId('');
      loadAssessments();
    } catch (err) { fail(err, 'Could not delete the assessment.'); }
  };

  // ---------- Question Bank ----------
  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQForm({ subject: '', qtype: 'mcq', question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A' });
  };

  const saveQuestion = async (e) => {
    e.preventDefault();
    const payload = {
      ...qForm,
      assessment_id: selectedAssessmentId ? Number(selectedAssessmentId) : undefined,
      college_id: isSuper ? Number(selectedCollegeId) : undefined,
    };
    try {
      if (editingQuestionId) {
        await collegeAPI.updateQuestion(editingQuestionId, payload);
        flash('Question updated.');
      } else {
        await collegeAPI.createQuestion(payload);
        flash(selectedAssessmentId ? 'Question added to the selected assessment.' : 'Question added to the question bank.');
      }
      resetQuestionForm();
      loadQuestions();
      loadAssessments(); // question counts / total marks may have changed
    } catch (err) { fail(err, 'Could not save the question.'); }
  };

  const editQuestion = (q) => {
    setEditingQuestionId(q.id);
    setQForm({
      subject: q.subject || '', qtype: q.qtype || 'mcq', question_text: q.question_text,
      option_a: q.option_a, option_b: q.option_b, option_c: q.option_c, option_d: q.option_d,
      correct_option: q.correct_option,
    });
    if (q.assessment_id) setSelectedAssessmentId(String(q.assessment_id));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeQuestion = async (q) => {
    if (!window.confirm('Delete this question?')) return;
    try {
      await collegeAPI.deleteQuestion(q.id);
      flash('Question deleted.');
      loadQuestions();
      loadAssessments();
    } catch (err) { fail(err, 'Could not delete the question.'); }
  };

  const onUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await collegeAPI.uploadQuestions(form);
      setUploadResult(res.data);
      flash(`Uploaded: ${res.data.created} questions created, ${res.data.skipped} rows skipped.`);
      loadQuestions();
    } catch (err) { fail(err, 'Upload failed. Please use a valid CSV or Excel file.'); }
  };

  const assessmentNameFor = (q) => {
    const a = assessments.find((x) => x.id === q.assessment_id);
    return a ? a.name : '—';
  };

  const tabs = [
    { id: 'assessments', label: 'Assessment Details', icon: 'bi-clipboard-check' },
    { id: 'questions', label: 'Question Bank', icon: 'bi-question-circle' },
  ];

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

        <div className="d-flex gap-2 flex-wrap mb-4">
          {tabs.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`btn btn-sm ${tab === t.id ? 'btn-primary' : 'btn-outline-secondary'}`}
              style={{ borderRadius: 999, fontSize: 12.5, padding: '7px 14px' }}>
              <i className={`bi ${t.icon} me-1`}></i>{t.label}
            </button>
          ))}
        </div>

        {tab === 'assessments' && (
          <SectionCard title={editingAssessmentId ? 'Edit Assessment' : 'Add Assessment'} icon="bi-clipboard-check"
            right={<span className="badge bg-primary">{assessments.length} assessments</span>}>
            <form onSubmit={saveAssessment}>
              <div className="row g-2 mb-2">
                <div className="col-md-4"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Assessment Name *</label>{inp('name', assessmentForm, setAssessmentForm, { required: true, placeholder: 'e.g. Midterm Maths Test' })}</div>
                <div className="col-md-2"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Subject</label>{inp('subject', assessmentForm, setAssessmentForm, { placeholder: 'e.g. Mathematics' })}</div>
                <div className="col-md-2"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Department (blank = all)</label>{inp('department', assessmentForm, setAssessmentForm, { placeholder: 'e.g. CSE' })}</div>
                <div className="col-md-2"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Year (blank = all)</label>{inp('year', assessmentForm, setAssessmentForm, { placeholder: 'e.g. 3' })}</div>
                <div className="col-md-2"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Section (blank = all)</label>{inp('section', assessmentForm, setAssessmentForm, { placeholder: 'e.g. A' })}</div>
              </div>
              <div className="row g-2 mb-3">
                <div className="col-md-2"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Duration (minutes)</label><input type="number" min="1" className={inputCls} style={fld} value={assessmentForm.duration_minutes} onChange={(e) => setAssessmentForm({ ...assessmentForm, duration_minutes: e.target.value })} /></div>
                <div className="col-md-2"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Passing Marks</label><input type="number" min="0" step="any" className={inputCls} style={fld} value={assessmentForm.passing_marks} onChange={(e) => setAssessmentForm({ ...assessmentForm, passing_marks: e.target.value })} /></div>
                <div className="col-md-3"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Start Date &amp; Time</label><input type="datetime-local" className={inputCls} style={fld} value={assessmentForm.start_at} onChange={(e) => setAssessmentForm({ ...assessmentForm, start_at: e.target.value })} /></div>
                <div className="col-md-3"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>End Date &amp; Time</label><input type="datetime-local" className={inputCls} style={fld} value={assessmentForm.end_at} onChange={(e) => setAssessmentForm({ ...assessmentForm, end_at: e.target.value })} /></div>
                <div className="col-md-2 d-flex align-items-end gap-2 pb-1">
                  <button type="submit" className="btn btn-primary btn-sm" style={{ borderRadius: 10, fontSize: 13 }}><i className="bi bi-plus-lg me-1"></i>{editingAssessmentId ? 'Save Assessment' : 'Add Assessment'}</button>
                  {editingAssessmentId && (
                    <button type="button" className="btn btn-outline-secondary btn-sm" style={{ borderRadius: 10, fontSize: 13 }}
                      onClick={() => { setEditingAssessmentId(null); setAssessmentForm({ name: '', subject: '', department: '', year: '', section: '', duration_minutes: 60, passing_marks: 0, start_at: '', end_at: '' }); }}>Cancel</button>
                  )}
                </div>
              </div>
            </form>
            <p className="text-muted mb-3" style={{ fontSize: 12.5 }}>
              After creating an assessment, open <strong>Question Bank</strong>, select this assessment, and add its questions — students will then see this assessment under their <strong>Assessment</strong> menu.
            </p>
            <hr className="my-3" />
            {assessments.map((a) => (
              <div key={a.id} className="py-3" style={{ borderBottom: '1px solid #f3f4f6' }}>
                <div className="d-flex gap-2 align-items-start flex-wrap">
                  <div className="flex-grow-1" style={{ minWidth: 220 }}>
                    <div className="fw-bold" style={{ fontSize: 14 }}>
                      {a.name} <span className="text-muted fw-normal" style={{ fontSize: 12 }}>#{a.id}</span>
                      {' '}<span className={`badge ${a.status === 'draft' ? 'bg-secondary' : 'bg-success'}`} style={{ fontSize: 10.5 }}>{a.status === 'draft' ? 'Draft' : 'Published'}</span>
                    </div>
                    <div className="text-muted" style={{ fontSize: 12.5 }}>
                      {a.subject || '—'} · Dept: {a.department || 'All'} · Year: {a.year || 'All'} · Section: {a.section || 'All'}<br />
                      {a.question_count} questions · {a.total_marks} marks · Passing {a.passing_marks} · {a.duration_minutes} min<br />
                      {fmtWhen(a.start_at)} → {fmtWhen(a.end_at)}
                    </div>
                  </div>
                  <span className="d-flex gap-1 flex-wrap">
                    <button type="button" className="btn btn-sm btn-outline-success" style={{ borderRadius: 8, fontSize: 12 }}
                      onClick={() => { setSelectedAssessmentId(String(a.id)); setTab('questions'); }}><i className="bi bi-question-circle me-1"></i>Add Questions</button>
                    <button type="button" className="btn btn-sm btn-outline-primary" style={{ borderRadius: 8, fontSize: 12 }} onClick={() => editAssessment(a)}><i className="bi bi-pencil"></i></button>
                    <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8, fontSize: 12 }} onClick={() => removeAssessment(a)}><i className="bi bi-trash"></i></button>
                  </span>
                </div>
              </div>
            ))}
            {assessments.length === 0 && <p className="text-muted mb-0" style={{ fontSize: 13 }}>No assessments yet — create your first one above.</p>}
          </SectionCard>
        )}

        {tab === 'questions' && (
          <SectionCard title="Question Bank" icon="bi-question-circle"
            right={<span className="badge bg-primary">{questions.length} questions</span>}>
            <div className="mb-3" style={{ maxWidth: 460 }}>
              <label className="form-label fw-semibold" style={{ fontSize: 12.5 }}>Select Assessment</label>
              <select className={inputCls} style={fld} value={selectedAssessmentId} onChange={(e) => setSelectedAssessmentId(e.target.value)}>
                <option value="">All Assessments (whole question bank)</option>
                {assessments.map((a) => <option key={a.id} value={a.id}>{a.name} (#{a.id})</option>)}
              </select>
              <div className="text-muted mt-1" style={{ fontSize: 12 }}>
                {selectedAssessmentId
                  ? 'New questions will be linked to the selected assessment and appear in its student view.'
                  : 'Select an assessment above to add questions directly to it.'}
              </div>
            </div>

            <form onSubmit={saveQuestion}>
              <div className="row g-2 mb-2">
                <div className="col-md-3"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Subject</label>{inp('subject', qForm, setQForm, { placeholder: 'e.g. Mathematics' })}</div>
                <div className="col-md-3"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Type</label>
                  <select className={inputCls} style={fld} value={qForm.qtype} onChange={(e) => setQForm({ ...qForm, qtype: e.target.value })}>
                    {QTYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select></div>
                <div className="col-md-6"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Question</label>
                  <textarea className={inputCls} style={fld} rows={2} required value={qForm.question_text} onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })} placeholder="Enter the question" /></div>
              </div>
              <div className="row g-2 mb-3">
                {['option_a', 'option_b', 'option_c', 'option_d'].map((f, i) => (
                  <div key={f} className="col-md-3"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Option {['A', 'B', 'C', 'D'][i]}</label>{inp(f, qForm, setQForm, { required: true, placeholder: `Option ${['A', 'B', 'C', 'D'][i]}` })}</div>
                ))}
                <div className="col-md-3"><label className="form-label fw-semibold" style={{ fontSize: 12 }}>Correct Answer</label>
                  <select className={inputCls} style={fld} value={qForm.correct_option} onChange={(e) => setQForm({ ...qForm, correct_option: e.target.value })}>
                    {['A', 'B', 'C', 'D'].map((o) => <option key={o}>{o}</option>)}
                  </select></div>
              </div>
              <div className="d-flex gap-2 flex-wrap mb-2">
                <button type="submit" className="btn btn-primary btn-sm" style={{ borderRadius: 10, fontSize: 13 }}><i className="bi bi-plus-lg me-1"></i>{editingQuestionId ? 'Save Changes' : 'Add Question'}</button>
                {editingQuestionId && (
                  <button type="button" className="btn btn-outline-secondary btn-sm" style={{ borderRadius: 10, fontSize: 13 }} onClick={resetQuestionForm}>Cancel Edit</button>
                )}
              </div>
            </form>

            <div className="d-flex align-items-center gap-2 flex-wrap my-3">
              <span className="fw-semibold" style={{ fontSize: 13 }}><i className="bi bi-upload me-1"></i>Bulk upload (CSV / Excel)</span>
              <input type="file" accept=".csv,.xlsx,.xls" onChange={onUpload} style={{ fontSize: 12.5 }} />
              <span className="text-muted" style={{ fontSize: 12 }}>Columns: question, option_a–d, correct_answer, explanation, difficulty, subject, topic, type</span>
            </div>
            {uploadResult && (
              <div className="alert alert-info py-2" style={{ fontSize: 12.5 }}>
                Created {uploadResult.created} of {uploadResult.total_rows} rows.
                {uploadResult.errors?.length > 0 && <span> First errors: {uploadResult.errors.slice(0, 3).map((e) => `row ${e.row}: ${e.error}`).join('; ')}</span>}
              </div>
            )}

            <div className="row g-2 mb-3">
              <div className="col-md-4"><input className={inputCls} style={fld} placeholder="Search questions..." value={qFilter.q} onChange={(e) => setQFilter({ ...qFilter, q: e.target.value })} /></div>
              <div className="col-md-3"><input className={inputCls} style={fld} placeholder="Subject" value={qFilter.subject} onChange={(e) => setQFilter({ ...qFilter, subject: e.target.value })} /></div>
              <div className="col-md-3">
                <select className={inputCls} style={fld} value={qFilter.qtype} onChange={(e) => setQFilter({ ...qFilter, qtype: e.target.value })}>
                  <option>All</option>
                  {QTYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select></div>
            </div>

            {questions.map((q) => (
              <div key={q.id} className="py-3" style={{ borderBottom: '1px solid #f3f4f6' }}>
                <div className="d-flex gap-2 align-items-start flex-wrap">
                  <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>{q.qtype}</span>
                  <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.subject || '—'}</span>
                  {q.assessment_id && <span className="badge bg-success" style={{ fontSize: 11 }}>Assessment: {assessmentNameFor(q)}</span>}
                  <span className="ms-auto d-flex gap-1">
                    <button type="button" className="btn btn-sm btn-outline-primary" style={{ borderRadius: 8, fontSize: 12 }} onClick={() => editQuestion(q)}><i className="bi bi-pencil"></i></button>
                    <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8, fontSize: 12 }} onClick={() => removeQuestion(q)}><i className="bi bi-trash"></i></button>
                  </span>
                </div>
                <div className="fw-semibold mt-1" style={{ fontSize: 13.5 }}>{q.question_text}</div>
                <div className="text-muted" style={{ fontSize: 12.5 }}>
                  A) {q.option_a} &nbsp; B) {q.option_b} &nbsp; C) {q.option_c} &nbsp; D) {q.option_d}
                </div>
                <div style={{ fontSize: 12, color: '#047857' }}>Correct: {q.correct_option}</div>
              </div>
            ))}
            {questions.length === 0 && <p className="text-muted mb-0" style={{ fontSize: 13 }}>No questions yet — add one above or upload a CSV/Excel file.</p>}
          </SectionCard>
        )}
      </div>
    </div>
  );
}

export default CollegeAdminDashboard;
