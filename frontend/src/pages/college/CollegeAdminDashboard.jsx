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

const PROGRESS_STATUS_META = {
  Completed: { bg: '#dcfce7', color: '#166534' },
  'In Progress': { bg: '#fef9c3', color: '#854d0e' },
  Disqualified: { bg: '#fee2e2', color: '#991b1b' },
  'Not Started': { bg: '#f3f4f6', color: '#4b5563' },
};

const fld = { fontSize: 13, borderRadius: 10 };
const blankForm = (subject = '') => ({
  subject, qtype: 'mcq', question_text: '',
  option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A',
  difficulty: 'Easy', marks: 1,
});
const emptyAssessmentForm = () => ({
  name: '', subject: '', department: '', department_ids: [], year: '', section: '', question_type: 'mcq',
  duration_minutes: '', passing_marks: '', start_at: '', end_at: '',
});
const blankProgForm = (subject = '') => ({
  title: '', subject, difficulty: 'Easy', description: '',
  input_format: '', output_format: '', constraints: '',
  sample_input: '', sample_output: '', marks: 1,
  test_cases: [{ input: '', output: '' }],
});

// College Admin Dashboard workflow:
//  Step 1: Create Assessment (details saved first, status = draft)
//  Step 2: Start Assessment -> opens Question Bank for that Assessment ID
//  Step 3: Generate N question forms -> Add Questions (linked to the ID)
//  Step 4: Review questions (edit/delete) -> Finish Assessment (published,
//          so it appears in the Student Dashboard Assessment module)
function CollegeAdminDashboard() {
  const user = getUser();
  const role = user?.role === 'admin' ? 'superadmin' : user?.role;
  const isSuper = role === 'superadmin';

  const [view, setView] = useState('create'); // create | questions
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [colleges, setColleges] = useState([]);
  const [selectedCollegeId, setSelectedCollegeId] = useState(user?.college_id || '');
  const scopeCollege = colleges.find((c) => String(c.id) === String(selectedCollegeId || user?.college_id));
  const scopeDepartments = (scopeCollege?.departments || []).filter(Boolean);
  // Mirror the backend resolution list: configured first, standard always selectable.
  const STANDARD_DEPTS = ['CSE', 'AIDS', 'ECE', 'MECH', 'CSBS', 'IT', 'EEE'];
  const departmentOptions = scopeDepartments.length
    ? [...scopeDepartments, ...STANDARD_DEPTS.filter((d) => !scopeDepartments.includes(d))]
    : STANDARD_DEPTS;

  const [assessmentForm, setAssessmentForm] = useState(emptyAssessmentForm());
  const [deptOpen, setDeptOpen] = useState(false);
  const toggleDeptId = (id) => {
    setAssessmentForm((prev) => {
      const cur = prev.department_ids || [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].sort((a, b) => a - b);
      return { ...prev, department_ids: next, department: next.length ? (departmentOptions[next[0] - 1] || prev.department || '') : '' };
    });
  };
  const toggleSelectAllDepts = (checked) => {
    setAssessmentForm((prev) => ({
      ...prev,
      department_ids: checked ? departmentOptions.map((_, i) => i + 1) : [],
      department: checked ? (departmentOptions[0] || '') : '',
    }));
  };
  const [creating, setCreating] = useState(false);
  const [editingAssessmentId, setEditingAssessmentId] = useState(null);
  const [currentAssessment, setCurrentAssessment] = useState(null);
  const [assessmentsList, setAssessmentsList] = useState([]);
  // Question Bank may only be entered via Start Assessment (or a saved
  // assessment's Add Questions button) in this session - never by tab/URL.
  const [startedInSession, setStartedInSession] = useState(false);

  const [countInput, setCountInput] = useState('');
  const [forms, setForms] = useState([]);
  const [saving, setSaving] = useState(false);
  const [assessmentQuestions, setAssessmentQuestions] = useState([]);
  const [editing, setEditing] = useState(null); // {id, ...fields}
  const [finishing, setFinishing] = useState(false);
  const [qbMode, setQbMode] = useState('manual'); // manual | upload
  const [progForms, setProgForms] = useState([]);
  const [progQuestions, setProgQuestions] = useState([]);
  const [editingProg, setEditingProg] = useState(null);
  const [progPreviewRows, setProgPreviewRows] = useState([]);
  const [progUploadFile, setProgUploadFile] = useState(null);
  const [parsingProg, setParsingProg] = useState(false);
  const [importingProg, setImportingProg] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [importing, setImporting] = useState(false);
  // ---- Student Progress tab (third option) ----
  const [progressList, setProgressList] = useState([]);
  const [progressLoading, setProgressLoading] = useState(false);
  const [selectedProgress, setSelectedProgress] = useState(null); // assessment summary from API
  const [progressRows, setProgressRows] = useState([]);
  const [progressSummary, setProgressSummary] = useState(null);
  const [progressFilter, setProgressFilter] = useState('All');
  const [progressSearch, setProgressSearch] = useState('');

  const loadProgressOverview = useCallback(async () => {
    try {
      const res = await collegeAPI.studentProgressOverview();
      setProgressList(res.data.assessments || []);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not load student progress.');
    }
  }, []);

  const loadProgressDetail = useCallback(async (assessmentId, silent = false) => {
    if (!assessmentId) return;
    if (!silent) setProgressLoading(true);
    try {
      const res = await collegeAPI.assessmentProgress(assessmentId);
      setSelectedProgress(res.data.assessment || null);
      setProgressSummary(res.data.summary || null);
      setProgressRows(res.data.students || []);
    } catch (err) {
      if (!silent) fail(err?.response?.data?.error || 'Could not load student progress.');
    } finally {
      if (!silent) setProgressLoading(false);
    }
  }, []);

  const openProgressAssessment = (a) => {
    setProgressFilter('All');
    setProgressSearch('');
    loadProgressDetail(a.id);
  };

  // Auto-refresh while the Student Progress tab/detail is open.
  const selectedProgressId = selectedProgress?.id;
  useEffect(() => {
    if (view !== 'progress') return undefined;
    const t = setInterval(() => {
      if (selectedProgressId) loadProgressDetail(selectedProgressId, true);
      else loadProgressOverview();
    }, 15000);
    return () => clearInterval(t);
  }, [view, selectedProgressId, loadProgressDetail, loadProgressOverview]);

  const flash = (msg) => { setMessage(msg); setError(''); setTimeout(() => setMessage(''), 7000); };
  const fail = (msg) => { setError(msg); setMessage(''); };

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

  const loadAssessmentQuestions = useCallback(async (assessmentId) => {
    if (!assessmentId) return;
    try {
      const res = await collegeAPI.listQuestions({ assessment_id: assessmentId });
      setAssessmentQuestions(res.data.questions || []);
    } catch (err) {
      fail(err?.response?.data?.error || 'Failed to load assessment questions.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadProgrammingQuestions = useCallback(async (assessmentId) => {
    if (!assessmentId) return;
    try {
      const res = await collegeAPI.listProgrammingQuestions({ assessment_id: assessmentId });
      setProgQuestions(res.data.questions || []);
    } catch (err) {
      fail(err?.response?.data?.error || 'Failed to load programming questions.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAssessmentsList = useCallback(async () => {
    try {
      const params = isSuper && selectedCollegeId ? { college_id: Number(selectedCollegeId) } : {};
      const res = await collegeAPI.listAssessments(params);
      setAssessmentsList(res.data.assessments || []);
    } catch (err) {
      // Selector is a convenience; the main flow does not depend on it.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuper, selectedCollegeId]);

  useEffect(() => { loadAssessmentsList(); }, [loadAssessmentsList]);

  // Open an assessment's Question Bank (used by the selector and to
  // restore the current assessment after a page refresh).
  const openAssessment = useCallback(async (assessmentId, shouldOpen = true, silent = false) => {
    if (!assessmentId) return;
    try {
      const res = await collegeAPI.getAssessment(assessmentId);
      const a = res.data;
      setCurrentAssessment(a);
      try { localStorage.setItem('padimate_current_assessment_id', String(a.id)); } catch (e) { /* ignore */ }
      if (shouldOpen) {
        setForms([]);
        setProgForms([]);
        setProgPreviewRows([]);
        setEditingProg(null);
        setCountInput('');
        setPreviewRows([]);
        setEditing(null);
        setQbMode('manual');
        setStartedInSession(true);
        try { localStorage.setItem('padimate_qb_view', 'questions'); } catch (e) { /* ignore */ }
        setView('questions');
      }
      if (a.question_type === 'programming') loadProgrammingQuestions(a.id);
      else loadAssessmentQuestions(a.id);
    } catch (err) {
      // Stale saved ID (deleted/other college): forget it so the
      // dashboard does not retry it on every load. Data stays in DB.
      // Silent on background restore so no error banner appears.
      try { localStorage.removeItem('padimate_current_assessment_id'); localStorage.removeItem('padimate_qb_view'); } catch (e) { /* ignore */ }
      if (!silent) fail(err?.response?.data?.error || 'Could not open this assessment.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadAssessmentQuestions]);

  // Restore after refresh ONLY when genuinely in progress: the saved
  // assessment must still be a draft AND the teacher was in its Question
  // Bank when the page refreshed. Published/finished assessments never
  // auto-reopen - every new assessment starts from a blank Assessment
  // Details form (old ones remain reachable via Saved Assessments).
  useEffect(() => {
    let savedId = null;
    let savedView = null;
    try {
      savedId = localStorage.getItem('padimate_current_assessment_id') || sessionStorage.getItem('padimate_current_assessment_id');
      savedView = localStorage.getItem('padimate_qb_view');
    } catch (e) { /* ignore */ }
    if (!savedId) return;
    (async () => {
      try {
        const res = await collegeAPI.getAssessment(savedId);
        const a = res.data;
        if (a.status === 'draft' && savedView === 'questions') {
          setCurrentAssessment(a);
          setStartedInSession(true);
          setQbMode('manual');
          setView('questions');
          loadAssessmentQuestions(a.id);
        } else {
          try {
            localStorage.removeItem('padimate_current_assessment_id');
            localStorage.removeItem('padimate_qb_view');
          } catch (e) { /* ignore */ }
        }
      } catch (e) {
        try {
          localStorage.removeItem('padimate_current_assessment_id');
          localStorage.removeItem('padimate_qb_view');
        } catch (err) { /* ignore */ }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user || !['admin', 'college_admin', 'faculty'].includes(user.role)) {
    return <Navigate to="/college-admin/login" replace />;
  }

  const collegeName = isSuper
    ? (colleges.find((c) => String(c.id) === String(selectedCollegeId))?.name || 'College Admin')
    : (colleges.find((c) => c.id === user.college_id)?.name || 'College Admin Dashboard');

  // ---------- Step 1/2: Create Assessment -> Question Bank ----------
  const toUtcIso = (v) => (v ? new Date(v).toISOString() : '');

  const startAssessment = async (e) => {
    e.preventDefault();
    if (creating) return;
    const f = assessmentForm;
    if (!f.name.trim()) return fail('Assessment Name is required.');
    if (!f.subject.trim()) return fail('Subject is required.');
    const duration = Number(f.duration_minutes);
    if (!Number.isInteger(duration) || duration < 1) return fail('Duration must be a valid number of minutes (1 or more).');
    const passing = Number(f.passing_marks);
    if (f.passing_marks === '' || Number.isNaN(passing) || passing < 0) return fail('Passing Marks must be a valid number (0 or more).');
    if (!f.start_at) return fail('Start Date & Time is required.');
    if (!f.end_at) return fail('End Date & Time is required.');
    if (!(new Date(f.end_at) > new Date(f.start_at))) return fail('End Date & Time must be later than Start Date & Time.');
    if (isSuper && !selectedCollegeId) return fail('Please select a college first.');

    setCreating(true);
    setError('');
    try {
      if (editingAssessmentId) {
        const res = await collegeAPI.updateAssessment(editingAssessmentId, {
          name: f.name.trim(),
          subject: f.subject.trim(),
          question_type: f.question_type || 'mcq',
          department_ids: f.department_ids || [],
          department: (f.department_ids || []).length ? (departmentOptions[f.department_ids[0] - 1] || f.department.trim()) : '',
          year: f.year.trim(),
          section: f.section.trim(),
          duration_minutes: duration,
          passing_marks: passing,
          start_at: toUtcIso(f.start_at),
          end_at: toUtcIso(f.end_at),
        });
        flash(`Assessment "${res.data.name}" updated successfully.`);
        setEditingAssessmentId(null);
        setAssessmentForm(emptyAssessmentForm());
        loadAssessmentsList();
        return;
      }
      const res = await collegeAPI.createAssessment({
        name: f.name.trim(),
        subject: f.subject.trim(),
        question_type: f.question_type || 'mcq',
        department_ids: f.department_ids || [],
        department: (f.department_ids || []).length ? (departmentOptions[f.department_ids[0] - 1] || f.department.trim()) : '',
        year: f.year.trim(),
        section: f.section.trim(),
        duration_minutes: duration,
        passing_marks: passing,
        start_at: toUtcIso(f.start_at),
        end_at: toUtcIso(f.end_at),
        status: 'draft',
        result_visible: true,
        questions: [],
        college_id: isSuper ? Number(selectedCollegeId) : undefined,
      });
      setCurrentAssessment(res.data);
      // Start Assessment flow: creation succeeded with the actual DB ID,
      // so navigate directly to its Question Bank with that ID selected.
      setStartedInSession(true);
      setQbMode('manual');
      try { localStorage.setItem('padimate_current_assessment_id', String(res.data.id)); } catch (e) { /* ignore */ }
      try { localStorage.setItem('padimate_qb_view', 'questions'); } catch (e) { /* ignore */ }
      setAssessmentsList((prev) => [{ ...res.data, question_count: 0 }, ...prev.filter((x) => x.id !== res.data.id)]);
      setAssessmentQuestions([]);
      setForms([]);
      setCountInput('');
      setPreviewRows([]);
      setEditing(null);
      setView('questions');
      flash(`Assessment "${res.data.name}" created successfully (ID #${res.data.id}). Add its questions below, then click Submit Assessment.`);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not create the assessment.');
    } finally {
      setCreating(false);
    }
  };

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

  const editAssessment = async (a) => {
    try {
      const res = await collegeAPI.getAssessment(a.id);
      const d = res.data;
      setEditingAssessmentId(a.id);
      setAssessmentForm({
        name: d.name, subject: d.subject || '', question_type: d.question_type || 'mcq', department: d.department || '',
        department_ids: d.department_ids || (d.department ? [departmentOptions.indexOf(d.department) + 1].filter((x) => x > 0) : []),
        year: d.year || '', section: d.section || '',
        duration_minutes: d.duration_minutes, passing_marks: d.passing_marks,
        start_at: toLocalInput(d.start_at), end_at: toLocalInput(d.end_at),
      });
      setView('create');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not load the assessment for editing.');
    }
  };

  const removeAssessment = async (a) => {
    if (!window.confirm("Are you sure you want to delete this assessment? It will also be removed from all eligible students' assessment lists.")) return;
    try {
      await collegeAPI.deleteAssessment(a.id);
      flash('Assessment deleted successfully.');
      if (currentAssessment?.id === a.id) {
        setCurrentAssessment(null);
        setStartedInSession(false);
        setAssessmentQuestions([]);
        try {
          localStorage.removeItem('padimate_current_assessment_id');
          localStorage.setItem('padimate_qb_view', 'create');
        } catch (e) { /* ignore */ }
        setView('create');
      }
      if (editingAssessmentId === a.id) {
        setEditingAssessmentId(null);
        setAssessmentForm(emptyAssessmentForm());
      }
      loadAssessmentsList();
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not delete the assessment.');
    }
  };

  // ---------- Step 3: Question Bank for the current assessment ----------
  const generateForms = () => {
    if (saving) return;
    const n = Number(countInput);
    if (!Number.isInteger(n) || n < 1) return fail('Enter a valid number of questions (1 or more).');
    if (n > 500) return fail('Please enter 500 or fewer questions at a time.');
    setError('');
    setForms(Array.from({ length: n }, () => blankForm(currentAssessment?.subject || '')));
  };

  const updateForm = (idx, field, value) => {
    setForms((prev) => prev.map((x, i) => (i === idx ? { ...x, [field]: value } : x)));
  };

  const validateFields = (x, label) => {
    const checks = [
      ['subject', 'Subject'], ['question_text', 'Question'],
      ['option_a', 'Option A'], ['option_b', 'Option B'],
      ['option_c', 'Option C'], ['option_d', 'Option D'],
    ];
    for (const [field, name] of checks) {
      if (!String(x[field] || '').trim()) return `${label}: ${name} is required.`;
    }
    if (!['A', 'B', 'C', 'D'].includes(x.correct_option)) return `${label}: Correct Answer must be A, B, C or D.`;
    if (x.marks !== undefined && x.marks !== '' && (!(Number(x.marks) > 0))) return `${label}: Marks must be a positive number.`;
    return null;
  };

  const saveAll = async () => {
    if (saving || forms.length === 0 || !currentAssessment) return;
    for (let i = 0; i < forms.length; i++) {
      const problem = validateFields(forms[i], `Question ${i + 1}`);
      if (problem) return fail(problem);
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
            difficulty: f.difficulty || 'Easy',
            marks: Number(f.marks) > 0 ? Number(f.marks) : 1,
            assessment_id: currentAssessment.id,
          });
          saved++;
        } catch (err) {
          fail(`Question ${i + 1}: ${err?.response?.data?.error || 'could not be saved.'} ${saved} question(s) were saved before this error.`);
          loadAssessmentQuestions(currentAssessment.id);
          return;
        }
      }
      flash(`${saved} question(s) added successfully to "${currentAssessment.name}".`);
      setForms([]);
      setCountInput('');
      loadAssessmentQuestions(currentAssessment.id);
      loadAssessmentsList();
    } finally {
      setSaving(false);
    }
  };

  // ---------- CSV / Excel upload: parse -> preview/edit -> import ----------
  const onFileChosen = (e) => {
    const file = e.target.files?.[0] || null;
    setUploadFile(file);
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      fail('Only CSV or Excel (.csv, .xlsx, .xls) files are supported.');
      setUploadFile(null);
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      fail('File is too large (max 10 MB).');
      setUploadFile(null);
      e.target.value = '';
    }
  };

  const parseUpload = async () => {
    if (!uploadFile || parsing || importing) return;
    setParsing(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', uploadFile);
      const res = await collegeAPI.parseQuestionUpload(form);
      const rows = (res.data.rows || []).filter(
        (r) => r.question_text?.trim() || r.option_a?.trim() || r.error !== 'Blank row',
      );
      if (rows.length === 0) {
        fail('No question rows found in this file.');
        return;
      }
      setPreviewRows(rows);
      flash(`${rows.length} row(s) extracted. Review and edit them, then click Import Questions. Nothing is saved yet.`);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not read this file. Please check the format and try again.');
    } finally {
      setParsing(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      const res = await collegeAPI.downloadQuestionTemplate();
      const url = window.URL.createObjectURL(new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'padimate-question-template.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not download the sample template.');
    }
  };

  const downloadProgTemplate = async () => {
    try {
      const res = await collegeAPI.downloadProgrammingTemplate();
      const url = window.URL.createObjectURL(new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'padimate-programming-template.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not download the sample template.');
    }
  };

  const updatePreviewRow = (idx, field, value) => {
    setPreviewRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const importPreview = async () => {
    if (importing || previewRows.length === 0 || !currentAssessment) return;
    const rows = previewRows.map((r) => ({
      subject: String(r.subject || '').trim() || currentAssessment.subject || '',
      qtype: r.qtype || 'mcq',
      question_text: String(r.question_text || '').trim(),
      option_a: String(r.option_a || '').trim(),
      option_b: String(r.option_b || '').trim(),
      option_c: String(r.option_c || '').trim(),
      option_d: String(r.option_d || '').trim(),
      correct_option: String(r.correct_option || '').toUpperCase(),
      difficulty: r.difficulty || 'Easy',
      marks: Number(r.marks) > 0 ? Number(r.marks) : 1,
    }));
    for (let i = 0; i < rows.length; i++) {
      const problem = validateFields(rows[i], `Row ${previewRows[i].row}`);
      if (problem) {
        setPreviewRows((prev) => prev.map((r, j) => (j === i ? { ...r, error: problem } : r)));
        return fail(problem);
      }
    }
    setImporting(true);
    setError('');
    let saved = 0;
    try {
      for (let i = 0; i < rows.length; i++) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await collegeAPI.createQuestion({ ...rows[i], assessment_id: currentAssessment.id });
          saved++;
        } catch (err) {
          fail(`Row ${previewRows[i].row}: ${err?.response?.data?.error || 'could not be imported.'} ${saved} question(s) were imported before this error.`);
          loadAssessmentQuestions(currentAssessment.id);
          return;
        }
      }
      flash(`${saved} question(s) imported successfully into "${currentAssessment.name}".`);
      setPreviewRows([]);
      setUploadFile(null);
      loadAssessmentQuestions(currentAssessment.id);
      loadAssessmentsList();
    } finally {
      setImporting(false);
    }
  };

  // ---------- Programming Question Bank (manual + CSV/Excel) ----------
  const generateProgForms = () => {
    if (saving) return;
    const n = Number(countInput);
    if (!Number.isInteger(n) || n < 1) return fail('Enter a valid number of questions (1 or more).');
    if (n > 500) return fail('Please enter 500 or fewer questions at a time.');
    setError('');
    setProgForms(Array.from({ length: n }, () => blankProgForm(currentAssessment?.subject || '')));
  };

  const updateProgForm = (idx, field, value) => {
    setProgForms((prev) => prev.map((x, i) => (i === idx ? { ...x, [field]: value } : x)));
  };

  const validateProg = (x, label) => {
    if (!String(x.title || '').trim()) return `${label}: Title is required.`;
    if (!String(x.description || '').trim()) return `${label}: Description is required.`;
    if (x.marks !== undefined && x.marks !== '' && !(Number(x.marks) > 0)) return `${label}: Marks must be a positive number.`;
    return null;
  };

  const progPayload = (f) => ({
    title: f.title.trim(),
    subject: (f.subject || '').trim(),
    difficulty: f.difficulty || 'Easy',
    description: f.description.trim(),
    input_format: (f.input_format || '').trim(),
    output_format: (f.output_format || '').trim(),
    constraints: (f.constraints || '').trim() || null,
    sample_input: (f.sample_input || '').trim() || null,
    sample_output: (f.sample_output || '').trim() || null,
    marks: Number(f.marks) > 0 ? Number(f.marks) : 1,
    test_cases: (f.test_cases || []).filter((tc) => String(tc.input || '').trim() !== '' || String(tc.output || '').trim() !== ''),
    assessment_id: currentAssessment.id,
  });

  const saveProgAll = async () => {
    if (saving || progForms.length === 0 || !currentAssessment) return;
    for (let i = 0; i < progForms.length; i++) {
      const problem = validateProg(progForms[i], `Question ${i + 1}`);
      if (problem) return fail(problem);
    }
    setSaving(true);
    setError('');
    let saved = 0;
    try {
      for (let i = 0; i < progForms.length; i++) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await collegeAPI.createProgrammingQuestion(progPayload(progForms[i]));
          saved++;
        } catch (err) {
          fail(`Question ${i + 1}: ${err?.response?.data?.error || 'could not be saved.'} ${saved} question(s) were saved before this error.`);
          loadProgrammingQuestions(currentAssessment.id);
          return;
        }
      }
      flash(`${saved} programming question(s) added successfully to "${currentAssessment.name}".`);
      setProgForms([]);
      setCountInput('');
      loadProgrammingQuestions(currentAssessment.id);
      loadAssessmentsList();
    } finally {
      setSaving(false);
    }
  };

  const onProgFileChosen = (e) => {
    const file = e.target.files?.[0] || null;
    setProgUploadFile(file);
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx') && !lower.endsWith('.xls')) {
      fail('Only CSV or Excel (.csv, .xlsx, .xls) files are supported.');
      setProgUploadFile(null);
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      fail('File is too large (max 10 MB).');
      setProgUploadFile(null);
      e.target.value = '';
    }
  };

  const parseProgUpload = async () => {
    if (!progUploadFile || parsingProg || importingProg) return;
    setParsingProg(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', progUploadFile);
      const res = await collegeAPI.parseProgrammingUpload(form);
      const rows = (res.data.rows || []).filter((r) => r.title?.trim() || r.description?.trim() || r.error !== 'Blank row');
      if (rows.length === 0) {
        fail('No programming question rows found in this file.');
        return;
      }
      setProgPreviewRows(rows);
      flash(`${rows.length} row(s) extracted. Review and edit them, then click Import Questions. Nothing is saved yet.`);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not read this file. Please check the format and try again.');
    } finally {
      setParsingProg(false);
    }
  };

  const importProgPreview = async () => {
    if (importingProg || progPreviewRows.length === 0 || !currentAssessment) return;
    const rows = progPreviewRows.map((r) => ({
      row: r.row,
      title: String(r.title || '').trim(),
      description: String(r.description || '').trim(),
      language: String(r.language || '').trim(),
      difficulty: r.difficulty || 'Easy',
      subject: String(r.subject || '').trim() || currentAssessment.subject || '',
      sample_input: String(r.sample_input || '').trim() || null,
      sample_output: String(r.sample_output || '').trim() || null,
      marks: Number(r.marks) > 0 ? Number(r.marks) : 1,
      time_limit: (r.time_limit === '' || r.time_limit === null || r.time_limit === undefined) ? null : Number(r.time_limit),
      test_cases: (r.test_cases || []).map((tc) => ({
        input: String(tc.input ?? ''), output: String(tc.output ?? ''), hidden: !!tc.hidden,
      })),
    }));
    const payload = [];
    let skippedInvalid = 0;
    rows.forEach((row, i) => {
      let problem = validateProg(row, `Row ${row.row}`);
      if (!problem && row.test_cases.length === 0) {
        problem = `Row ${row.row}: Sample Input/Output or test cases are required.`;
      }
      if (problem) {
        skippedInvalid += 1;
        setProgPreviewRows((prev) => prev.map((r, j) => (j === i ? { ...r, error: problem } : r)));
      } else if (progPreviewRows[i].error) {
        skippedInvalid += 1;
      } else {
        payload.push(row);
      }
    });
    if (payload.length === 0) {
      return fail('No valid rows to import — fix the errors marked in the preview and try again.');
    }
    setImportingProg(true);
    setError('');
    try {
      const res = await collegeAPI.importProgrammingQuestions({
        assessment_id: currentAssessment.id, questions: payload,
      });
      const { imported = 0, skipped_duplicates: skipped = 0, errors = [] } = res.data || {};
      if (errors.length > 0) {
        setProgPreviewRows((prev) => prev.map((r) => {
          const hit = errors.find((e) => String(e.row) === String(r.row));
          return hit ? { ...r, error: hit.error } : r;
        }));
        fail(`${errors.length} row(s) could not be imported — see the errors in the preview. ${imported} question(s) were imported.`);
      } else {
        flash(`${imported} programming question(s) imported successfully into "${currentAssessment.name}".${skipped ? ` ${skipped} duplicate(s) already in this assessment were skipped.` : ''}${skippedInvalid ? ` ${skippedInvalid} invalid row(s) were not imported — see the preview.` : ''}`);
      }
      if (imported > 0) {
        loadProgrammingQuestions(currentAssessment.id);
        loadAssessmentsList();
      }
      if (errors.length === 0 && skippedInvalid === 0) {
        setProgPreviewRows([]);
        setProgUploadFile(null);
      }
    } catch (err) {
      fail(err?.response?.data?.error || 'Import failed. Please check the file and try again.');
    } finally {
      setImportingProg(false);
    }
  };

  const startEditProg = (q) => {
    setEditingProg({
      id: q.id, title: q.title || '', subject: q.subject || '', difficulty: q.difficulty || 'Easy',
      description: q.description || '', input_format: q.input_format || '', output_format: q.output_format || '',
      constraints: q.constraints || '', sample_input: q.sample_input || '', sample_output: q.sample_output || '',
      marks: q.marks ?? 1,
      test_cases: (q.test_cases && q.test_cases.length ? q.test_cases : [{ input: q.sample_input || '', output: q.sample_output || '' }]),
    });
    setError('');
  };

  const saveEditProg = async () => {
    if (!editingProg || saving) return;
    const problem = validateProg(editingProg, 'Question');
    if (problem) return fail(problem);
    setSaving(true);
    try {
      const { id, marks, ...payload } = editingProg;
      await collegeAPI.updateProgrammingQuestion(id, {
        ...payload,
        test_cases: (payload.test_cases || []).filter((tc) => String(tc.input || '').trim() !== '' || String(tc.output || '').trim() !== ''),
      });
      flash('Programming question updated.');
      setEditingProg(null);
      loadProgrammingQuestions(currentAssessment.id);
      loadAssessmentsList();
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not update the programming question.');
    } finally {
      setSaving(false);
    }
  };

  const removeProgQuestion = async (q) => {
    if (saving) return;
    if (!window.confirm('Delete this programming question from the assessment?')) return;
    try {
      await collegeAPI.deleteProgrammingQuestion(q.id);
      flash('Programming question deleted.');
      if (editingProg?.id === q.id) setEditingProg(null);
      loadProgrammingQuestions(currentAssessment.id);
      loadAssessmentsList();
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not delete the programming question.');
    }
  };

  // ---------- Step 4: edit / delete / finish ----------
  const startEdit = (q) => {
    setEditing({
      id: q.id, subject: q.subject || '', qtype: q.qtype || 'mcq',
      question_text: q.question_text, option_a: q.option_a, option_b: q.option_b,
      option_c: q.option_c, option_d: q.option_d, correct_option: q.correct_option,
      difficulty: q.difficulty || 'Easy', marks: q.marks ?? 1,
    });
    setError('');
  };

  const saveEdit = async () => {
    if (!editing || saving) return;
    const problem = validateFields(editing, 'Question');
    if (problem) return fail(problem);
    setSaving(true);
    try {
      await collegeAPI.updateQuestion(editing.id, { ...editing, assessment_id: currentAssessment.id });
      flash('Question updated.');
      setEditing(null);
      loadAssessmentQuestions(currentAssessment.id);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not update the question.');
    } finally {
      setSaving(false);
    }
  };

  const removeQuestion = async (q) => {
    if (saving) return;
    if (!window.confirm('Delete this question from the assessment?')) return;
    try {
      await collegeAPI.deleteQuestion(q.id);
      flash('Question deleted.');
      if (editing?.id === q.id) setEditing(null);
      loadAssessmentQuestions(currentAssessment.id);
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not delete the question.');
    }
  };

  const finishAssessment = async () => {
    if (!currentAssessment || finishing) return;
    const qCount = currentAssessment.question_type === 'programming' ? progQuestions.length : assessmentQuestions.length;
    if (qCount === 0) {
      return fail('Add at least one question before submitting the assessment.');
    }
    if (!window.confirm(`Submit "${currentAssessment.name}" with ${qCount} question(s)? It will be published and become available to eligible students in this college.`)) return;
    setFinishing(true);
    try {
      const res = await collegeAPI.updateAssessment(currentAssessment.id, { status: 'published' });
      flash(`Assessment "${res.data.name}" submitted successfully — students of this college can now see and attend it in their Assessment module.`);
      // Finished: forget this assessment context entirely. The next
      // assessment must start from a blank Assessment Details form and
      // will receive its own new database ID. (The finished assessment
      // and its questions stay saved and reopenable from Saved list.)
      setCurrentAssessment(null);
      setStartedInSession(false);
      setAssessmentQuestions([]);
      setForms([]);
      setCountInput('');
      setPreviewRows([]);
      setEditing(null);
      setEditingAssessmentId(null);
      setAssessmentForm(emptyAssessmentForm());
      try {
        localStorage.removeItem('padimate_current_assessment_id');
        localStorage.setItem('padimate_qb_view', 'create');
      } catch (e) { /* ignore */ }
      setView('create');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      loadAssessmentsList();
    } catch (err) {
      fail(err?.response?.data?.error || 'Could not finish the assessment.');
    } finally {
      setFinishing(false);
    }
  };

  const inp = (obj, field, setObj, props = {}) => (
    <input className="form-control" style={fld} value={obj[field] ?? ''}
      onChange={(e) => setObj({ ...obj, [field]: e.target.value })} {...props} />
  );

  const questionFields = (obj, setObj, disabled) => (
    <>
      <div className="row g-2 mb-2">
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Subject</label>
          <input className="form-control" style={fld} value={obj.subject} disabled={disabled}
            onChange={(e) => setObj({ ...obj, subject: e.target.value })} placeholder="e.g. Mathematics" />
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Type</label>
          <select className="form-control" style={fld} value={obj.qtype} disabled={disabled}
            onChange={(e) => setObj({ ...obj, qtype: e.target.value })}>
            {QTYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <div className="col-md-6">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Question</label>
          <textarea className="form-control" style={fld} rows={2} value={obj.question_text} disabled={disabled}
            onChange={(e) => setObj({ ...obj, question_text: e.target.value })} placeholder="Enter the question" />
        </div>
      </div>
      <div className="row g-2">
        {['option_a', 'option_b', 'option_c', 'option_d'].map((field, i) => (
          <div key={field} className="col-md-3">
            <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Option {['A', 'B', 'C', 'D'][i]}</label>
            <input className="form-control" style={fld} value={obj[field]} disabled={disabled}
              onChange={(e) => setObj({ ...obj, [field]: e.target.value })} placeholder={`Option ${['A', 'B', 'C', 'D'][i]}`} />
          </div>
        ))}
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Correct Answer</label>
          <select className="form-control" style={fld} value={obj.correct_option} disabled={disabled}
            onChange={(e) => setObj({ ...obj, correct_option: e.target.value })}>
            {['A', 'B', 'C', 'D'].map((o) => <option key={o} value={o}>Option {o}</option>)}
          </select>
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Difficulty Level</label>
          <select className="form-control" style={fld} value={obj.difficulty || 'Easy'} disabled={disabled}
            onChange={(e) => setObj({ ...obj, difficulty: e.target.value })}>
            {['Easy', 'Medium', 'Hard'].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Marks</label>
          <input type="number" min="0.5" step="any" className="form-control" style={fld} value={obj.marks ?? 1} disabled={disabled}
            onChange={(e) => setObj({ ...obj, marks: e.target.value })} placeholder="1" />
        </div>
      </div>
    </>
  );

  const progFields = (obj, setObj, disabled) => (
    <>
      <div className="row g-2 mb-2">
        <div className="col-md-6">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Title</label>
          <input className="form-control" style={fld} value={obj.title} disabled={disabled}
            onChange={(e) => setObj({ ...obj, title: e.target.value })} placeholder="e.g. Sum of Two Numbers" />
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Subject</label>
          <input className="form-control" style={fld} value={obj.subject} disabled={disabled}
            onChange={(e) => setObj({ ...obj, subject: e.target.value })} placeholder="e.g. Programming" />
        </div>
        <div className="col-md-3">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Difficulty Level</label>
          <select className="form-control" style={fld} value={obj.difficulty || 'Easy'} disabled={disabled}
            onChange={(e) => setObj({ ...obj, difficulty: e.target.value })}>
            {['Easy', 'Medium', 'Hard'].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
      </div>
      <div className="mb-2">
        <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Description</label>
        <textarea className="form-control" style={fld} rows={3} value={obj.description} disabled={disabled}
          onChange={(e) => setObj({ ...obj, description: e.target.value })} placeholder="Describe the coding problem" />
      </div>
      <div className="row g-2 mb-2">
        <div className="col-md-2">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Marks</label>
          <input type="number" min="0.5" step="any" className="form-control" style={fld} value={obj.marks ?? 1} disabled={disabled}
            onChange={(e) => setObj({ ...obj, marks: e.target.value })} placeholder="1" />
        </div>
      </div>
      <div className="row g-2 mb-2">
        <div className="col-md-6">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Sample Input</label>
          <textarea className="form-control font-monospace" style={fld} rows={2} value={obj.sample_input || ''} disabled={disabled}
            onChange={(e) => setObj({ ...obj, sample_input: e.target.value })} placeholder="Sample input" />
        </div>
        <div className="col-md-6">
          <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Sample Output</label>
          <textarea className="form-control font-monospace" style={fld} rows={2} value={obj.sample_output || ''} disabled={disabled}
            onChange={(e) => setObj({ ...obj, sample_output: e.target.value })} placeholder="Sample output" />
        </div>
      </div>
      <div className="fw-semibold mb-1" style={{ fontSize: 12 }}>Test Cases</div>
      {(obj.test_cases || []).map((tc, tci) => (
        <div key={tci} className="row g-2 mb-2 align-items-start">
          <div className="col-md-5">
            <textarea className="form-control font-monospace" style={fld} rows={2} value={tc.input} disabled={disabled}
              onChange={(e) => setObj({ ...obj, test_cases: obj.test_cases.map((x, j) => (j === tci ? { ...x, input: e.target.value } : x)) })}
              placeholder={`Test ${tci + 1} input`} />
          </div>
          <div className="col-md-5">
            <textarea className="form-control font-monospace" style={fld} rows={2} value={tc.output} disabled={disabled}
              onChange={(e) => setObj({ ...obj, test_cases: obj.test_cases.map((x, j) => (j === tci ? { ...x, output: e.target.value } : x)) })}
              placeholder={`Test ${tci + 1} output`} />
          </div>
          <div className="col-md-2">
            <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8 }} disabled={disabled}
              title="Delete test case"
              onClick={() => setObj({ ...obj, test_cases: obj.test_cases.filter((_, j) => j !== tci) })}>
              <i className="bi bi-trash"></i>
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-sm btn-outline-primary" style={{ borderRadius: 8, fontSize: 12 }} disabled={disabled}
        onClick={() => setObj({ ...obj, test_cases: [...(obj.test_cases || []), { input: '', output: '' }] })}>
        <i className="bi bi-plus-lg me-1"></i>Add Test Case
      </button>
    </>
  );

  const isProgramming = currentAssessment?.question_type === 'programming';
  const currentQCount = isProgramming ? progQuestions.length : assessmentQuestions.length;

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
          <button type="button" disabled={view === 'create'}
            className={`btn btn-sm ${view === 'create' ? 'btn-primary' : 'btn-outline-secondary'}`}
            style={{ borderRadius: 999, fontSize: 12.5, padding: '7px 14px' }}
            onClick={() => {
              try { localStorage.setItem('padimate_qb_view', 'create'); } catch (e) { /* ignore */ }
              setView('create');
            }}>
            <i className="bi bi-clipboard-plus me-1"></i>Assessment Details
          </button>
          <button type="button" disabled={view === 'questions'}
            className={`btn btn-sm ${view === 'questions' ? 'btn-primary' : 'btn-outline-secondary'}`}
            style={{ borderRadius: 999, fontSize: 12.5, padding: '7px 14px' }}
            onClick={() => {
              if (!currentAssessment || !startedInSession) {
                // Restricted: Question Bank opens only via Start Assessment
                // after a successful creation in this session.
                setView('create');
                fail('Please create an assessment first to access the Question Bank.');
              } else {
                setQbMode('manual');
                try { localStorage.setItem('padimate_qb_view', 'questions'); } catch (e) { /* ignore */ }
                setView('questions');
              }
            }}>
            <i className="bi bi-question-circle me-1"></i>Question Bank
          </button>
          <button type="button" disabled={view === 'progress'}
            className={`btn btn-sm ${view === 'progress' ? 'btn-primary' : 'btn-outline-secondary'}`}
            style={{ borderRadius: 999, fontSize: 12.5, padding: '7px 14px' }}
            onClick={() => {
              try { localStorage.setItem('padimate_qb_view', 'progress'); } catch (e) { /* ignore */ }
              setView('progress');
              loadProgressOverview();
            }}>
            <i className="bi bi-people me-1"></i>Student Progress
          </button>
        </div>

        {view === 'create' && (
          <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
                <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>
                  <i className="bi bi-clipboard-plus me-2" style={{ color: '#4F46E5' }}></i>{editingAssessmentId ? 'Edit Assessment' : 'Add Assessment'}
                </h5>
                <span className="badge bg-primary ms-auto">{assessmentsList.length} assessments</span>
              </div>
              <form onSubmit={startAssessment}>
                <div className="row g-2 mb-2">
                  <div className="col-md-8">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Assessment Name *</label>
                    {inp(assessmentForm, 'name', setAssessmentForm, { required: true, placeholder: 'e.g. Midterm Maths Test' })}
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Question Type *</label>
                    <select className="form-control" style={fld} value={assessmentForm.question_type || 'mcq'}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, question_type: e.target.value })}>
                      <option value="mcq">MCQ</option>
                      <option value="programming">Programming</option>
                    </select>
                  </div>
                </div>
                <div className="row g-2 mb-2">
                  <div className="col-md-3">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Subject *</label>
                    {inp(assessmentForm, 'subject', setAssessmentForm, { required: true, placeholder: 'e.g. Mathematics' })}
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Departments</label>
                    <div style={{ position: 'relative' }}>
                      <button type="button" className="form-control text-start d-flex flex-wrap gap-1 align-items-center"
                        style={{ ...fld, minHeight: 38, height: 'auto', padding: '6px 10px' }}
                        onClick={() => setDeptOpen((o) => !o)}>
                        {(assessmentForm.department_ids || []).length === 0 ? (
                          <span className="text-muted">All Departments</span>
                        ) : (assessmentForm.department_ids || []).map((id) => (
                          <span key={id} className="badge" style={{ background: '#e0e7ff', color: '#3730a3', fontSize: 11 }}>
                            {departmentOptions[id - 1] || id}
                            <span role="button" className="ms-1" onClick={(e) => { e.stopPropagation(); toggleDeptId(id); }}>×</span>
                          </span>
                        ))}
                        <i className={`bi ${deptOpen ? 'bi-chevron-up' : 'bi-chevron-down'} ms-auto`} style={{ fontSize: 10 }}></i>
                      </button>
                      {deptOpen && (
                        <>
                          <div onClick={() => setDeptOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }}></div>
                          <div style={{
                            position: 'absolute', top: 'calc(100% + 4px)', left: 0, zIndex: 41, width: 280, maxWidth: '90vw',
                            maxHeight: 260, overflowY: 'auto', background: '#fff', border: '1px solid #d1d5db', borderRadius: 10,
                            padding: 6, boxShadow: '0 16px 40px rgba(0,0,0,.18)',
                          }}>
                            <label className="d-flex align-items-center gap-2 px-2 py-1" style={{ fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>
                              <input type="checkbox"
                                checked={(assessmentForm.department_ids || []).length === departmentOptions.length && departmentOptions.length > 0}
                                onChange={(e) => toggleSelectAllDepts(e.target.checked)} />
                              Select All Departments
                            </label>
                            <hr className="my-1" />
                            {departmentOptions.map((d, i) => (
                              <label key={d} className="d-flex align-items-center gap-2 px-2 py-1" style={{ fontSize: 13, cursor: 'pointer' }}>
                                <input type="checkbox"
                                  checked={(assessmentForm.department_ids || []).includes(i + 1)}
                                  onChange={() => toggleDeptId(i + 1)} />
                                {d}
                              </label>
                            ))}
                            {assessmentForm.department && !departmentOptions.includes(assessmentForm.department) && (
                              <div className="px-2 py-1 text-muted" style={{ fontSize: 12 }}>Existing: {assessmentForm.department}</div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Year</label>
                    <select className="form-control" style={fld} value={assessmentForm.year || ''}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, year: e.target.value })}>
                      <option value="">All Years</option>
                      {['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((y) => <option key={y} value={y}>{y}</option>)}
                      {assessmentForm.year && !['Year 1', 'Year 2', 'Year 3', 'Year 4'].includes(assessmentForm.year) && (
                        <option value={assessmentForm.year}>{assessmentForm.year} (existing)</option>
                      )}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Section</label>
                    <select className="form-control" style={fld} value={assessmentForm.section || ''}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, section: e.target.value })}>
                      <option value="">All Sections</option>
                      {['A', 'B', 'C'].map((s) => <option key={s} value={s}>Section {s}</option>)}
                      {assessmentForm.section && !['A', 'B', 'C'].includes(assessmentForm.section) && (
                        <option value={assessmentForm.section}>{assessmentForm.section} (existing)</option>
                      )}
                    </select>
                  </div>
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-md-2">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Duration (minutes) *</label>
                    <input type="number" min="1" className="form-control" style={fld} value={assessmentForm.duration_minutes}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, duration_minutes: e.target.value })} placeholder="60" />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Passing Marks *</label>
                    <input type="number" min="0" step="any" className="form-control" style={fld} value={assessmentForm.passing_marks}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, passing_marks: e.target.value })} placeholder="0" />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>Start Date &amp; Time *</label>
                    <input type="datetime-local" className="form-control" style={fld} value={assessmentForm.start_at}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, start_at: e.target.value })} />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold" style={{ fontSize: 12 }}>End Date &amp; Time *</label>
                    <input type="datetime-local" className="form-control" style={fld} value={assessmentForm.end_at}
                      onChange={(e) => setAssessmentForm({ ...assessmentForm, end_at: e.target.value })} />
                  </div>
                </div>
                <div className="d-flex gap-2">
                  <button type="submit" className="btn btn-primary px-4 py-2" disabled={creating}
                    style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                    {creating
                      ? <span><span className="spinner-border spinner-border-sm me-2"></span>Creating…</span>
                      : editingAssessmentId
                        ? <span><i className="bi bi-check-lg me-2"></i>Save Assessment</span>
                        : <span><i className="bi bi-play-circle me-2"></i>Submit Details</span>}
                  </button>
                  {editingAssessmentId && (
                    <button type="button" className="btn btn-outline-secondary px-3 py-2" disabled={creating}
                      style={{ borderRadius: 10, fontSize: 13 }}
                      onClick={() => { setEditingAssessmentId(null); setAssessmentForm(emptyAssessmentForm()); }}>
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
              <p className="text-muted mt-3 mb-0" style={{ fontSize: 12.5 }}>
                Clicking <strong>Start Assessment</strong> validates and saves the assessment, then opens its Question Bank where you add questions — students will then see this assessment under their <strong>Assessment</strong> menu.
              </p>
              {currentAssessment && (
                <div className="alert alert-success mt-3 mb-0 py-3 d-flex align-items-center gap-3 flex-wrap" style={{ fontSize: 13.5, borderRadius: 12 }}>
                  <div className="flex-grow-1">
                    <span className="fw-bold">Assessment created successfully</span>
                    <span className="text-muted"> — {currentAssessment.name} · {currentAssessment.subject} · ID #{currentAssessment.id}</span>
                  </div>
                  <button type="button" className="btn btn-primary px-4 py-2" disabled={creating}
                    style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}
                    onClick={() => openAssessment(currentAssessment.id)}>
                    <i className="bi bi-play-circle me-2"></i>Start Assessment
                  </button>
                </div>
              )}
              <hr className="my-4" />
              <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
                <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}>
                  <i className="bi bi-collection me-2" style={{ color: '#4F46E5' }}></i>Saved Assessments
                </h5>
                <span className="badge bg-primary ms-auto">{assessmentsList.length} assessments</span>
                <button type="button" className="btn btn-sm btn-outline-secondary" style={{ borderRadius: 8, fontSize: 12 }}
                  onClick={loadAssessmentsList}><i className="bi bi-arrow-clockwise me-1"></i>Refresh</button>
              </div>
              {assessmentsList.map((a) => (
                <div key={a.id} className="py-3" style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <div className="d-flex align-items-start gap-2 flex-wrap">
                    <div className="flex-grow-1" style={{ minWidth: 240 }}>
                      <div className="fw-bold" style={{ fontSize: 14 }}>
                        {a.name} <span className="text-muted fw-normal" style={{ fontSize: 12 }}>#{a.id}</span>
                        {' '}<span className={`badge ${a.status === 'draft' ? 'bg-secondary' : 'bg-success'}`} style={{ fontSize: 11 }}>
                          {a.status === 'draft' ? 'Draft' : 'Published'}
                        </span>
                      </div>
                      <div className="text-muted" style={{ fontSize: 12.5 }}>
                        {a.subject || '—'} · Dept: {a.department || 'All'} · Year: {a.year || 'All'} · Section: {a.section || 'All'}<br />
                        {a.question_count || 0} questions · {a.total_marks} marks · Passing {a.passing_marks} · {a.duration_minutes} min<br />
                        {fmtWhen(a.start_at)} → {fmtWhen(a.end_at)}
                      </div>
                    </div>
                    <span className="d-flex gap-1 flex-wrap">
                      <button type="button" className="btn btn-sm btn-outline-success" style={{ borderRadius: 10, fontSize: 12.5, padding: '7px 14px' }}
                        onClick={() => openAssessment(a.id)}>
                        <i className="bi bi-question-circle me-1"></i>Add Questions
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-primary" style={{ borderRadius: 10, fontSize: 12.5, padding: '7px 12px' }}
                        title="Edit assessment" onClick={() => editAssessment(a)}>
                        <i className="bi bi-pencil"></i>
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 10, fontSize: 12.5, padding: '7px 12px' }}
                        title="Delete assessment" onClick={() => removeAssessment(a)}>
                        <i className="bi bi-trash"></i>
                      </button>
                    </span>
                  </div>
                </div>
              ))}
              {assessmentsList.length === 0 && (
                <p className="text-muted mb-0" style={{ fontSize: 13 }}>No saved assessments yet — create your first one above.</p>
              )}
            </div>
          </div>
        )}

        {view === 'questions' && (
          <>
            {currentAssessment && startedInSession ? (
              <div className="card mb-4" style={{ borderRadius: 16, border: '2px solid #4F46E5' }}>
                <div className="card-body p-4 d-flex align-items-center gap-3 flex-wrap">
                  <div className="flex-grow-1" style={{ minWidth: 200 }}>
                    <div className="small text-muted fw-semibold">ASSESSMENT #{currentAssessment.id}</div>
                    <div className="fw-bold" style={{ fontSize: 17 }}>{currentAssessment.name}</div>
                    <div className="text-muted" style={{ fontSize: 13 }}>{currentAssessment.subject}</div>
                  </div>
                  <span className="badge bg-secondary" style={{ fontSize: 12 }}>{currentAssessment.status === 'draft' ? 'Draft — finish to publish' : 'Published'}</span>
                  <span className="badge" style={{ background: '#e0e7ff', color: '#3730a3', fontSize: 12 }}>{isProgramming ? 'Programming' : 'MCQ'}</span>
                  <span className="badge bg-primary" style={{ fontSize: 12 }}>{currentQCount} question(s) added</span>
                </div>
              </div>
            ) : (
              <div className="alert alert-warning py-3" style={{ fontSize: 13.5 }}>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <span className="fw-semibold">Please create an assessment first to access the Question Bank.</span>
                  <button type="button" className="btn btn-sm btn-primary" style={{ borderRadius: 8, fontSize: 12 }}
                    onClick={() => setView('create')}>Assessment Details</button>
                </div>
              </div>
            )}

            {currentAssessment && startedInSession && (
              <>
                <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h5 className="fw-bold mb-3" style={{ fontSize: 16 }}>
                      <i className="bi bi-question-circle me-2" style={{ color: '#4F46E5' }}></i>
                      Question Bank — {currentAssessment.name}
                    </h5>
                    <div className="mb-3" style={{ maxWidth: 460 }}>
                      <label className="form-label fw-semibold" style={{ fontSize: 12.5 }}>Select Assessment</label>
                      <select className="form-control" style={fld} value={currentAssessment.id}
                        onChange={(e) => { if (e.target.value) openAssessment(e.target.value); }}>
                        {assessmentsList.map((a) => (
                          <option key={a.id} value={a.id}>{a.name} (#{a.id})</option>
                        ))}
                      </select>
                      <div className="text-muted mt-1" style={{ fontSize: 12 }}>
                        Questions are saved directly to the selected assessment.
                      </div>
                    </div>
                    <div className="d-flex gap-2 flex-wrap mb-3">
                      <button type="button" className={`btn btn-sm ${qbMode === 'manual' ? 'btn-primary' : 'btn-outline-secondary'}`}
                        style={{ borderRadius: 999, fontSize: 12.5, padding: '7px 14px' }}
                        disabled={importing} onClick={() => setQbMode('manual')}>
                        <i className="bi bi-pencil-square me-1"></i>Add Questions Manually
                      </button>
                      <button type="button" className={`btn btn-sm ${qbMode === 'upload' ? 'btn-primary' : 'btn-outline-secondary'}`}
                        style={{ borderRadius: 999, fontSize: 12.5, padding: '7px 14px' }}
                        disabled={importing} onClick={() => setQbMode('upload')}>
                        <i className="bi bi-file-earmark-arrow-up me-1"></i>Upload Questions Using CSV / Excel
                      </button>
                    </div>

                    {qbMode === 'upload' && isProgramming && (
                      <div className="p-3 mb-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e5e7eb' }}>
                        <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                          <input type="file" accept=".csv,.xlsx,.xls" disabled={parsingProg || importingProg}
                            onChange={onProgFileChosen} style={{ fontSize: 13 }} />
                          <button type="button" className="btn btn-primary btn-sm" style={{ borderRadius: 10, fontSize: 13 }}
                            disabled={!progUploadFile || parsingProg || importingProg} onClick={parseProgUpload}>
                            {parsingProg
                              ? <span><span className="spinner-border spinner-border-sm me-2"></span>Reading file…</span>
                              : <span><i className="bi bi-upload me-1"></i>Upload CSV / Excel File</span>}
                          </button>
                          <button type="button" className="btn btn-outline-success btn-sm" style={{ borderRadius: 10, fontSize: 13 }}
                            disabled={parsingProg || importingProg} onClick={downloadProgTemplate}>
                            <i className="bi bi-download me-1"></i>Download Sample Excel Template
                          </button>
                        </div>
                        {progUploadFile && <div className="text-muted mb-1" style={{ fontSize: 12.5 }}>Selected: {progUploadFile.name}</div>}
                        <p className="text-muted mb-0" style={{ fontSize: 12.5 }}>
                          Columns: Question Title | Problem Description | Programming Language | Difficulty Level (Easy/Medium/Hard) |
                          Sample Input | Sample Output | Marks | Time Limit (minutes) | Public Test Cases | Hidden Test Cases | Expected Outputs.
                          Separate multiple test cases with | — Expected Outputs are in order: public cases first, then hidden.
                          If no test-case columns are given, the sample pair becomes the test case.
                          The file is only previewed first — nothing is saved until you click Import Questions.
                        </p>
                      </div>
                    )}

                    {qbMode === 'upload' && !isProgramming && (
                      <div className="p-3 mb-3 rounded-3" style={{ background: '#f8fafc', border: '1px solid #e5e7eb' }}>
                        <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                          <input type="file" accept=".csv,.xlsx,.xls" disabled={parsing || importing}
                            onChange={onFileChosen} style={{ fontSize: 13 }} />
                          <button type="button" className="btn btn-primary btn-sm" style={{ borderRadius: 10, fontSize: 13 }}
                            disabled={!uploadFile || parsing || importing} onClick={parseUpload}>
                            {parsing
                              ? <span><span className="spinner-border spinner-border-sm me-2"></span>Reading file…</span>
                              : <span><i className="bi bi-upload me-1"></i>Upload CSV / Excel File</span>}
                          </button>
                          <button type="button" className="btn btn-outline-success btn-sm" style={{ borderRadius: 10, fontSize: 13 }}
                            disabled={importing} onClick={downloadTemplate}>
                            <i className="bi bi-download me-1"></i>Download Sample Excel Template
                          </button>
                        </div>
                        {uploadFile && <div className="text-muted mb-1" style={{ fontSize: 12.5 }}>Selected: {uploadFile.name}</div>}
                        <p className="text-muted mb-0" style={{ fontSize: 12.5 }}>
                          Columns: Subject | Type | Question | Option A | Option B | Option C | Option D | Correct Answer (A, B, C or D).
                          The file is only previewed first — nothing is saved until you click Import Questions.
                        </p>
                      </div>
                    )}

                    {qbMode === 'manual' && (<>
                    <div className="d-flex align-items-end gap-2 flex-wrap mb-3">
                      <div style={{ width: 240 }}>
                        <label className="form-label fw-semibold" style={{ fontSize: 12.5 }}>Number of Questions</label>
                        <input type="number" min="1" className="form-control" style={fld} placeholder="Enter number"
                          value={countInput} disabled={saving}
                          onChange={(e) => setCountInput(e.target.value)} />
                      </div>
                      <button type="button" className="btn btn-sm px-4" style={{ borderRadius: 10, fontSize: 13.5, fontWeight: 600, color: '#fff', border: 'none', background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}
                        disabled={saving} onClick={isProgramming ? generateProgForms : generateForms}>
                        <i className="bi bi-ui-plus-square me-1"></i>Generate Questions
                      </button>
                    </div>
                    <p className="text-muted mb-0" style={{ fontSize: 12.5 }}>
                      Enter how many questions to add, click Generate Questions, fill every form, then click Add Questions.
                      Every question is linked to Assessment #{currentAssessment.id}. You can add more questions later before finishing.
                    </p>
                    </>)}
                  </div>
                </div>

                {qbMode === 'upload' && isProgramming && progPreviewRows.length > 0 && (
                  <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                    <div className="card-body p-4">
                      <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
                        <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}>
                          <i className="bi bi-eye me-2" style={{ color: '#4F46E5' }}></i>Preview — {progPreviewRows.length} question(s)
                        </h5>
                        <span className="text-muted" style={{ fontSize: 12.5 }}>
                          Review and edit below. Nothing is saved until you click Import Questions.{' '}
                          <strong>
                            {progPreviewRows.filter((r) => !r.error).length} valid · {progPreviewRows.filter((r) => r.error).length} invalid
                          </strong>
                        </span>
                      </div>
                      <div className="table-responsive">
                        <table className="table table-bordered align-middle" style={{ fontSize: 12.5 }}>
                          <thead>
                            <tr>
                              <th style={{ minWidth: 44 }}>Row</th>
                              <th style={{ minWidth: 160 }}>Title</th>
                              <th style={{ minWidth: 220 }}>Description</th>
                              <th style={{ minWidth: 110 }}>Language</th>
                              <th style={{ minWidth: 100 }}>Difficulty</th>
                              <th style={{ minWidth: 70 }}>Marks</th>
                              <th style={{ minWidth: 80 }}>Time Limit</th>
                              <th style={{ minWidth: 130 }}>Test Cases</th>
                              <th style={{ minWidth: 110 }}>Sample Input</th>
                              <th style={{ minWidth: 110 }}>Sample Output</th>
                              <th style={{ minWidth: 150 }}>Error</th>
                              <th style={{ minWidth: 44 }}></th>
                            </tr>
                          </thead>
                          <tbody>
                            {progPreviewRows.map((r, i) => (
                              <tr key={`${r.row}-${i}`}>
                                <td className="fw-bold">{r.row}</td>
                                <td><input className="form-control form-control-sm" style={fld} value={r.title} disabled={importingProg}
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} /></td>
                                <td><textarea className="form-control form-control-sm" style={fld} rows={2} value={r.description} disabled={importingProg}
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} /></td>
                                <td><input className="form-control form-control-sm" style={fld} value={r.language || ''} disabled={importingProg} placeholder="Python"
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, language: e.target.value } : x)))} /></td>
                                <td><input className="form-control form-control-sm" style={fld} value={r.difficulty || 'Easy'} disabled={importingProg}
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, difficulty: e.target.value } : x)))} /></td>
                                <td><input type="number" min="0.5" step="any" className="form-control form-control-sm" style={fld} value={r.marks ?? 1} disabled={importingProg}
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, marks: e.target.value } : x)))} /></td>
                                <td><input type="number" min="0" className="form-control form-control-sm" style={fld} value={r.time_limit ?? ''} disabled={importingProg} placeholder="min (optional)"
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, time_limit: e.target.value } : x)))} /></td>
                                <td>
                                  <span className="text-muted">
                                    {(r.test_cases || []).filter((tc) => !tc.hidden).length} public · {(r.test_cases || []).filter((tc) => tc.hidden).length} hidden
                                  </span>
                                </td>
                                <td><textarea className="form-control form-control-sm font-monospace" style={fld} rows={2} value={r.sample_input} disabled={importingProg}
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, sample_input: e.target.value } : x)))} /></td>
                                <td><textarea className="form-control form-control-sm font-monospace" style={fld} rows={2} value={r.sample_output} disabled={importingProg}
                                  onChange={(e) => setProgPreviewRows((prev) => prev.map((x, j) => (j === i ? { ...x, sample_output: e.target.value } : x)))} /></td>
                                <td>{r.error ? <span className="text-danger fw-semibold">{r.error}</span> : <span className="text-success">OK</span>}</td>
                                <td>
                                  <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8 }}
                                    disabled={importingProg} title="Remove row"
                                    onClick={() => setProgPreviewRows((prev) => prev.filter((_, j) => j !== i))}>
                                    <i className="bi bi-trash"></i>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="d-flex gap-2 flex-wrap mt-3">
                        <button type="button" className="btn btn-success px-4 py-2" disabled={importingProg} onClick={importProgPreview}
                          style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                          {importingProg
                            ? <span><span className="spinner-border spinner-border-sm me-2"></span>Importing…</span>
                            : <span><i className="bi bi-download me-2"></i>Import Questions</span>}
                        </button>
                        <button type="button" className="btn btn-outline-secondary px-3 py-2" disabled={importingProg}
                          style={{ borderRadius: 10, fontSize: 13 }}
                          onClick={() => { setProgPreviewRows([]); setProgUploadFile(null); }}>
                          Cancel Upload
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {qbMode === 'upload' && !isProgramming && previewRows.length > 0 && (
                  <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                    <div className="card-body p-4">
                      <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
                        <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}>
                          <i className="bi bi-eye me-2" style={{ color: '#4F46E5' }}></i>Preview — {previewRows.length} question(s)
                        </h5>
                        <span className="text-muted" style={{ fontSize: 12.5 }}>Review and edit below. Nothing is saved until you click Import Questions.</span>
                      </div>
                      <div className="table-responsive">
                        <table className="table table-bordered align-middle" style={{ fontSize: 12.5 }}>
                          <thead>
                            <tr>
                              <th style={{ minWidth: 44 }}>Row</th>
                              <th style={{ minWidth: 110 }}>Subject</th>
                              <th style={{ minWidth: 110 }}>Type</th>
                              <th style={{ minWidth: 200 }}>Question</th>
                              <th style={{ minWidth: 100 }}>Option A</th>
                              <th style={{ minWidth: 100 }}>Option B</th>
                              <th style={{ minWidth: 100 }}>Option C</th>
                              <th style={{ minWidth: 100 }}>Option D</th>
                              <th style={{ minWidth: 90 }}>Correct</th>
                              <th style={{ minWidth: 150 }}>Error</th>
                              <th style={{ minWidth: 44 }}></th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewRows.map((r, i) => (
                              <tr key={`${r.row}-${i}`}>
                                <td className="fw-bold">{r.row}</td>
                                <td><input className="form-control form-control-sm" style={fld} value={r.subject} disabled={importing}
                                  onChange={(e) => updatePreviewRow(i, 'subject', e.target.value)} placeholder={currentAssessment.subject} /></td>
                                <td>
                                  <select className="form-control form-control-sm" style={fld} value={r.qtype} disabled={importing}
                                    onChange={(e) => updatePreviewRow(i, 'qtype', e.target.value)}>
                                    {QTYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                                  </select>
                                </td>
                                <td><textarea className="form-control form-control-sm" style={fld} rows={2} value={r.question_text} disabled={importing}
                                  onChange={(e) => updatePreviewRow(i, 'question_text', e.target.value)} /></td>
                                {['option_a', 'option_b', 'option_c', 'option_d'].map((field) => (
                                  <td key={field}><input className="form-control form-control-sm" style={fld} value={r[field]} disabled={importing}
                                    onChange={(e) => updatePreviewRow(i, field, e.target.value)} /></td>
                                ))}
                                <td>
                                  <select className="form-control form-control-sm" style={fld}
                                    value={['A', 'B', 'C', 'D'].includes(String(r.correct_option || '').toUpperCase()) ? String(r.correct_option).toUpperCase() : ''}
                                    disabled={importing} onChange={(e) => updatePreviewRow(i, 'correct_option', e.target.value)}>
                                    <option value="">Select</option>
                                    {['A', 'B', 'C', 'D'].map((o) => <option key={o} value={o}>Option {o}</option>)}
                                  </select>
                                </td>
                                <td>{r.error ? <span className="text-danger fw-semibold">{r.error}</span> : <span className="text-success">OK</span>}</td>
                                <td>
                                  <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8 }}
                                    disabled={importing} title="Remove row"
                                    onClick={() => setPreviewRows((prev) => prev.filter((_, j) => j !== i))}>
                                    <i className="bi bi-trash"></i>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="d-flex gap-2 flex-wrap mt-3">
                        <button type="button" className="btn btn-success px-4 py-2" disabled={importing} onClick={importPreview}
                          style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                          {importing
                            ? <span><span className="spinner-border spinner-border-sm me-2"></span>Importing…</span>
                            : <span><i className="bi bi-download me-2"></i>Import Questions</span>}
                        </button>
                        <button type="button" className="btn btn-outline-secondary px-3 py-2" disabled={importing}
                          style={{ borderRadius: 10, fontSize: 13 }}
                          onClick={() => { setPreviewRows([]); setUploadFile(null); }}>
                          Cancel Upload
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {qbMode === 'manual' && isProgramming && progForms.map((f, idx) => (
                  <div key={idx} className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                    <div className="card-body p-4">
                      <div className="d-flex align-items-center mb-3">
                        <span className="badge bg-primary fw-bold" style={{ fontSize: 12.5 }}>Question {idx + 1}</span>
                        <button type="button" className="btn btn-sm btn-outline-danger ms-auto" style={{ borderRadius: 8, fontSize: 12 }}
                          disabled={saving} title="Delete this question form"
                          onClick={() => setProgForms((prev) => prev.filter((_, i) => i !== idx))}>
                          <i className="bi bi-trash me-1"></i>Delete
                        </button>
                      </div>
                      {progFields(f, (next) => setProgForms((prev) => prev.map((x, i) => (i === idx ? next : x))), saving)}
                    </div>
                  </div>
                ))}

                {qbMode === 'manual' && isProgramming && progForms.length > 0 && (
                  <button type="button" className="btn btn-success px-4 py-2 mb-4" disabled={saving} onClick={saveProgAll}
                    style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                    {saving
                      ? <span><span className="spinner-border spinner-border-sm me-2"></span>Saving questions…</span>
                      : <span><i className="bi bi-check2-circle me-2"></i>Add Questions</span>}
                  </button>
                )}

                {qbMode === 'manual' && !isProgramming && forms.map((f, idx) => (
                  <div key={idx} className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
                    <div className="card-body p-4">
                      <div className="d-flex align-items-center mb-3">
                        <span className="badge bg-primary fw-bold" style={{ fontSize: 12.5 }}>Question {idx + 1}</span>
                        <button type="button" className="btn btn-sm btn-outline-danger ms-auto" style={{ borderRadius: 8, fontSize: 12 }}
                          disabled={saving} title="Delete this question form"
                          onClick={() => setForms((prev) => prev.filter((_, i) => i !== idx))}>
                          <i className="bi bi-trash me-1"></i>Delete
                        </button>
                      </div>
                      {questionFields(f, (next) => setForms((prev) => prev.map((x, i) => (i === idx ? next : x))), saving)}
                    </div>
                  </div>
                ))}

                {qbMode === 'manual' && !isProgramming && forms.length > 0 && (
                  <button type="button" className="btn btn-success px-4 py-2 mb-4" disabled={saving} onClick={saveAll}
                    style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                    {saving
                      ? <span><span className="spinner-border spinner-border-sm me-2"></span>Saving questions…</span>
                      : <span><i className="bi bi-check2-circle me-2"></i>Add Questions</span>}
                  </button>
                )}

                <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h5 className="fw-bold mb-1" style={{ fontSize: 15 }}>
                      <i className="bi bi-collection me-2" style={{ color: '#4F46E5' }}></i>
                      Questions in this Assessment
                      <span className="badge bg-primary ms-2">{currentQCount}</span>
                    </h5>
                    <p className="text-muted mb-3" style={{ fontSize: 12.5 }}>Total questions: {currentQCount}</p>

                    {isProgramming && editingProg && (
                      <div className="p-3 mb-3 rounded-3" style={{ background: '#eef2ff', border: '1px solid #c7d2fe' }}>
                        <div className="fw-bold mb-2" style={{ fontSize: 13.5 }}>Edit Programming Question</div>
                        {progFields(editingProg, setEditingProg, saving)}
                        <div className="d-flex gap-2 mt-3">
                          <button type="button" className="btn btn-primary btn-sm" style={{ borderRadius: 8, fontSize: 12.5 }}
                            disabled={saving} onClick={saveEditProg}>Save Changes</button>
                          <button type="button" className="btn btn-outline-secondary btn-sm" style={{ borderRadius: 8, fontSize: 12.5 }}
                            disabled={saving} onClick={() => setEditingProg(null)}>Cancel</button>
                        </div>
                      </div>
                    )}

                    {isProgramming && progQuestions.map((q, i) => (
                      <div key={q.id} className="py-3" style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <div className="d-flex gap-2 align-items-start flex-wrap">
                          <span className="badge bg-primary" style={{ fontSize: 11 }}>Q{i + 1}</span>
                          <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>Programming</span>
                          {q.difficulty && <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.difficulty}</span>}
                          <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.subject || '—'}</span>
                          <span className="ms-auto d-flex gap-1">
                            <button type="button" className="btn btn-sm btn-outline-primary" style={{ borderRadius: 8, fontSize: 12 }}
                              disabled={saving} onClick={() => startEditProg(q)}><i className="bi bi-pencil me-1"></i>Edit</button>
                            <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8, fontSize: 12 }}
                              disabled={saving} onClick={() => removeProgQuestion(q)}><i className="bi bi-trash me-1"></i>Delete</button>
                          </span>
                        </div>
                        <div className="fw-semibold mt-1" style={{ fontSize: 13.5 }}>{q.title}</div>
                        <div className="text-muted" style={{ fontSize: 12.5, whiteSpace: 'pre-wrap' }}>{q.description}</div>
                        {q.sample_input && <div className="mt-1" style={{ fontSize: 12 }}>Sample Input: <span className="font-monospace">{q.sample_input}</span></div>}
                        {q.sample_output && <div style={{ fontSize: 12 }}>Sample Output: <span className="font-monospace">{q.sample_output}</span></div>}
                      </div>
                    ))}
                    {isProgramming && progQuestions.length === 0 && (
                      <p className="text-muted mb-0" style={{ fontSize: 13 }}>No programming questions added yet — generate forms above and click Add Questions.</p>
                    )}

                    {!isProgramming && editing && (
                      <div className="p-3 mb-3 rounded-3" style={{ background: '#eef2ff', border: '1px solid #c7d2fe' }}>
                        <div className="fw-bold mb-2" style={{ fontSize: 13.5 }}>Edit Question</div>
                        {questionFields(editing, setEditing, saving)}
                        <div className="d-flex gap-2 mt-3">
                          <button type="button" className="btn btn-primary btn-sm" style={{ borderRadius: 8, fontSize: 12.5 }}
                            disabled={saving} onClick={saveEdit}>Save Changes</button>
                          <button type="button" className="btn btn-outline-secondary btn-sm" style={{ borderRadius: 8, fontSize: 12.5 }}
                            disabled={saving} onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                      </div>
                    )}

                    {!isProgramming && assessmentQuestions.map((q, i) => (
                      <div key={q.id} className="py-3" style={{ borderBottom: '1px solid #f3f4f6' }}>
                        <div className="d-flex gap-2 align-items-start flex-wrap">
                          <span className="badge bg-primary" style={{ fontSize: 11 }}>Q{i + 1}</span>
                          <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>{q.qtype}</span>
                          {q.difficulty && <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.difficulty}</span>}
                          <span className="badge bg-light text-dark" style={{ fontSize: 11 }}>{q.subject || '—'}</span>
                          <span className="ms-auto d-flex gap-1">
                            <button type="button" className="btn btn-sm btn-outline-primary" style={{ borderRadius: 8, fontSize: 12 }}
                              disabled={saving} onClick={() => startEdit(q)}><i className="bi bi-pencil me-1"></i>Edit</button>
                            <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8, fontSize: 12 }}
                              disabled={saving} onClick={() => removeQuestion(q)}><i className="bi bi-trash me-1"></i>Delete</button>
                          </span>
                        </div>
                        <div className="fw-semibold mt-1" style={{ fontSize: 13.5 }}>{q.question_text}</div>
                        <div className="text-muted" style={{ fontSize: 12.5 }}>
                          A) {q.option_a} &nbsp; B) {q.option_b} &nbsp; C) {q.option_c} &nbsp; D) {q.option_d}
                        </div>
                        <div style={{ fontSize: 12, color: '#047857' }}>Correct: {q.correct_option}</div>
                      </div>
                    ))}
                    {!isProgramming && assessmentQuestions.length === 0 && (
                      <p className="text-muted mb-0" style={{ fontSize: 13 }}>No questions added yet — generate forms above and click Add Questions.</p>
                    )}
                  </div>
                </div>

                <button type="button" className="btn btn-primary px-4 py-2 mb-4" disabled={finishing || saving} onClick={finishAssessment}
                  style={{ borderRadius: 10, fontSize: 14, fontWeight: 600 }}>
                  {finishing
                    ? <span><span className="spinner-border spinner-border-sm me-2"></span>Finishing…</span>
                    : <span><i className="bi bi-send-check me-2"></i>Submit Assessment</span>}
                </button>
              </>
            )}
          </>
        )}

        {/* ---------- Student Progress (third option) ---------- */}
        {view === 'progress' && (
          <>
            {!selectedProgress ? (
              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <div className="d-flex align-items-center gap-2 mb-3 flex-wrap">
                    <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>
                      <i className="bi bi-people me-2" style={{ color: '#4F46E5' }}></i>Student Progress
                    </h5>
                    <span className="text-muted" style={{ fontSize: 12.5 }}>Select an assessment to see student-wise progress</span>
                    <span className="flex-grow-1"></span>
                    <button type="button" className="btn btn-sm btn-outline-secondary" style={{ borderRadius: 8, fontSize: 12 }}
                      onClick={loadProgressOverview}><i className="bi bi-arrow-clockwise me-1"></i>Refresh</button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-bordered align-middle mb-0" style={{ fontSize: 12.5 }}>
                      <thead>
                        <tr>
                          <th>Assessment Name</th>
                          <th>Subject</th>
                          <th>Teacher Name</th>
                          <th>Total Students</th>
                          <th>Completed Students</th>
                          <th>Not Started Students</th>
                          <th>In Progress Students</th>
                          <th>Completion Percentage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {progressList.map((a) => (
                          <tr key={a.id} onClick={() => openProgressAssessment(a)} style={{ cursor: 'pointer' }} title="Click to view student-wise progress">
                            <td className="fw-semibold">{a.name} <span className="text-muted fw-normal">#{a.id}</span></td>
                            <td>{a.subject || '—'}</td>
                            <td>{a.teacher_name}</td>
                            <td>{a.total_students}</td>
                            <td>{a.completed}</td>
                            <td>{a.not_started}</td>
                            <td>{a.in_progress}</td>
                            <td>
                              <span className="d-flex align-items-center gap-2">
                                <span className="progress flex-grow-1" style={{ height: 8, minWidth: 70 }}>
                                  <span className="progress-bar bg-success" style={{ width: `${a.completion_percentage || 0}%` }}></span>
                                </span>
                                <strong>{a.completion_percentage}%</strong>
                              </span>
                            </td>
                          </tr>
                        ))}
                        {progressList.length === 0 && (
                          <tr><td colSpan={8} className="text-center text-muted py-3">No assessments yet — create one in Assessment Details.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="card mb-4" style={{ borderRadius: 16, border: '2px solid #4F46E5' }}>
                <div className="card-body p-4">
                  <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
                    <button type="button" className="btn btn-sm btn-outline-secondary" style={{ borderRadius: 8, fontSize: 12 }}
                      onClick={() => { setSelectedProgress(null); setProgressRows([]); setProgressSummary(null); loadProgressOverview(); }}>
                      <i className="bi bi-arrow-left me-1"></i>All Assessments
                    </button>
                    <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>
                      <i className="bi bi-people me-2" style={{ color: '#4F46E5' }}></i>
                      {selectedProgress.name}
                    </h5>
                    <span className="badge" style={{ background: '#eef2ff', color: '#4338ca', fontSize: 11 }}>
                      {selectedProgress.subject || '—'}
                    </span>
                    <span className="flex-grow-1"></span>
                    <button type="button" className="btn btn-sm btn-outline-secondary" style={{ borderRadius: 8, fontSize: 12 }}
                      disabled={progressLoading} onClick={() => loadProgressDetail(selectedProgress.id)}>
                      <i className="bi bi-arrow-clockwise me-1"></i>Refresh
                    </button>
                  </div>

                  {progressSummary && (
                    <div className="row g-2 mb-3 text-center">
                      {[
                        ['Total Students', progressSummary.total_students],
                        ['Completed Students', progressSummary.completed],
                        ['Not Started Students', progressSummary.not_started],
                        ['In Progress Students', progressSummary.in_progress],
                        ['Completion Percentage', `${progressSummary.completion_percentage}%`],
                      ].map(([label, value]) => (
                        <div key={label} className="col-6 col-md">
                          <div className="p-2 rounded-3 h-100" style={{ background: '#f8fafc', border: '1px solid #e5e7eb' }}>
                            <div className="small fw-semibold" style={{ color: '#6b7280', fontSize: 11 }}>{label}</div>
                            <div className="fw-bold" style={{ fontSize: 18, color: '#111827' }}>{value}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="d-flex gap-2 flex-wrap mb-3">
                    <input className="form-control" style={{ ...fld, maxWidth: 280 }} placeholder="Search name or register number…"
                      value={progressSearch} onChange={(e) => setProgressSearch(e.target.value)} />
                    <select className="form-control" style={{ ...fld, maxWidth: 200 }} value={progressFilter}
                      onChange={(e) => setProgressFilter(e.target.value)}>
                      <option value="All">All statuses</option>
                      <option value="Completed">Completed</option>
                      <option value="Not Started">Not Started</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Disqualified">Disqualified</option>
                    </select>
                    <span className="text-muted align-self-center" style={{ fontSize: 12.5 }}>
                      Auto-refreshes every 15s while open
                    </span>
                    {progressLoading && <span className="spinner-border spinner-border-sm align-self-center" style={{ width: 14, height: 14 }}></span>}
                  </div>

                  <div className="table-responsive">
                    <table className="table table-bordered align-middle mb-0" style={{ fontSize: 12.5 }}>
                      <thead>
                        <tr>
                          <th>Student Name</th>
                          <th>Register Number</th>
                          <th>Department</th>
                          <th>Assessment Status</th>
                          <th>Marks Obtained</th>
                          <th>Pass/Fail</th>
                          <th>Submission Date and Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {progressRows
                          .filter((r) => progressFilter === 'All' || r.status === progressFilter)
                          .filter((r) => {
                            const q = progressSearch.trim().toLowerCase();
                            return !q || (r.student_name || '').toLowerCase().includes(q) || (r.register_number || '').toLowerCase().includes(q);
                          })
                          .map((r) => {
                            const meta = PROGRESS_STATUS_META[r.status] || PROGRESS_STATUS_META['Not Started'];
                            return (
                              <tr key={r.student_id}>
                                <td className="fw-semibold">{r.student_name}</td>
                                <td>{r.register_number}</td>
                                <td>{r.department || '—'}</td>
                                <td><span className="badge" style={{ background: meta.bg, color: meta.color, fontSize: 11 }}>{r.status}</span></td>
                                <td>{r.score !== null && r.score !== undefined ? `${r.score}/${r.total_marks}` : '—'}</td>
                                <td>{r.passed === null || r.passed === undefined ? '—' : (r.passed ? <span className="badge" style={{ background: '#dcfce7', color: '#166534', fontSize: 11 }}>Pass</span> : <span className="badge" style={{ background: '#fee2e2', color: '#991b1b', fontSize: 11 }}>Fail</span>)}</td>
                                <td>{r.submitted_at ? fmtWhen(r.submitted_at) : '—'}</td>
                              </tr>
                            );
                          })}
                        {progressRows.length === 0 && !progressLoading && (
                          <tr><td colSpan={7} className="text-center text-muted py-3">No eligible students for this assessment yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default CollegeAdminDashboard;
