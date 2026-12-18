import React, { useState, useRef, useEffect, useCallback } from 'react';
import { studyverseAPI } from '../../services/api';
import ResumeTemplatePreview from './ResumeTemplatePreview';
import StudyVersePage from './StudyVersePage';
import { getApiError, LoadingSpinner } from './StudyVersePage';

const DRAFT_KEY = 'padimate_resume_builder_draft_v1';

const TEMPLATES = [
  { id: 'two-column', name: 'Professional Two-Column Resume' },
  { id: 'modern', name: 'Modern Professional Resume' },
  { id: 'ats', name: 'Simple ATS-Friendly Resume' },
  { id: 'fresher', name: 'Fresher Resume' },
  { id: 'developer', name: 'Software Developer Resume' },
];

const emptyPersonal = () => ({
  fullName: '', professionalTitle: '', email: '', phone: '', location: '',
  linkedin: '', github: '', portfolio: '',
});

const emptyProfile = () => ({
  professionalSummary: '', careerObjective: '',
});

const emptyEducation = () => ({
  college: '', degree: '', department: '', year: '', cgpa: '',
  schoolName: '', higherSecondaryDetails: '',
});

const emptyExperience = () => ({
  company: '', role: '', duration: '', description: '',
});

const emptyProject = () => ({
  title: '', description: '', technologies: '', link: '',
});

const emptyWorkshop = () => ({
  eventName: '', organizer: '', participationDetails: '', achievements: '',
});

const emptyAward = () => ({
  certificateName: '', organization: '', year: '',
});

const emptySoftSkill = () => ({
  name: '', level: '',
});

const emptyResume = () => ({
  personal: emptyPersonal(),
  profile: emptyProfile(),
  education: [],
  experiences: [],
  projects: [],
  workshops: [],
  awards: [],
  softSkills: [],
  skills: {
    programmingLanguages: [],
    frameworks: [],
    databases: [],
    tools: [],
    otherTechnicalSkills: [],
  },
});

function toList(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return String(value || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
}

function normalizeResume(raw) {
  if (!raw) return emptyResume();
  const data = { ...emptyResume() };
  if (raw.personal) data.personal = { ...emptyPersonal(), ...raw.personal };
  if (raw.profile) data.profile = { ...emptyProfile(), ...raw.profile };
  if (raw.objective !== undefined && !raw.profile) {
    data.profile.careerObjective = raw.objective;
  }
  ['education', 'experiences', 'projects', 'workshops', 'awards', 'softSkills'].forEach((k) => {
    data[k] = Array.isArray(raw[k]) ? raw[k] : [];
  });
  if (raw.skills) {
    data.skills = {
      ...emptyResume().skills,
      ...raw.skills,
    };
  }
  return data;
}

function safeFilename(value) {
  const cleaned = String(value || 'Resume')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Resume';
}

function computeCompleteness(data) {
  let total = 0;
  let filled = 0;

  const add = (val) => {
    total += 1;
    if (val !== null && val !== undefined && String(val).trim().length > 0) filled += 1;
  };

  // Personal info (8 fields)
  const p = data.personal || {};
  add(p.fullName); add(p.professionalTitle); add(p.email); add(p.phone);
  add(p.location); add(p.linkedin); add(p.github); add(p.portfolio);

  // Profile (2 fields)
  const pr = data.profile || {};
  add(pr.professionalSummary); add(pr.careerObjective);

  // Education (at least one entry with fields)
  const edu = Array.isArray(data.education) ? data.education : [];
  if (edu.length > 0) {
    const e = edu[0];
    add(e.college); add(e.degree); add(e.department); add(e.year);
    add(e.cgpa); add(e.schoolName); add(e.higherSecondaryDetails);
  } else {
    total += 7; filled += 0;
  }

  // Skills (5 groups)
  const s = data.skills || {};
  add(toList(s.programmingLanguages).length > 0);
  add(toList(s.frameworks).length > 0);
  add(toList(s.databases).length > 0);
  add(toList(s.tools).length > 0);
  add(toList(s.otherTechnicalSkills).length > 0);

  // Projects (at least one)
  const proj = Array.isArray(data.projects) ? data.projects : [];
  if (proj.length > 0) {
    add(proj[0].title); add(proj[0].description); add(proj[0].technologies); add(proj[0].link);
  } else {
    total += 4; filled += 0;
  }

  // Experience (at least one)
  const exp = Array.isArray(data.experiences) ? data.experiences : [];
  if (exp.length > 0) {
    add(exp[0].company); add(exp[0].role); add(exp[0].duration); add(exp[0].description);
  } else {
    total += 4; filled += 0;
  }

  // Workshops (at least one)
  const ws = Array.isArray(data.workshops) ? data.workshops : [];
  if (ws.length > 0) {
    add(ws[0].eventName); add(ws[0].organizer); add(ws[0].participationDetails); add(ws[0].achievements);
  } else {
    total += 4; filled += 0;
  }

  // Awards (at least one)
  const aw = Array.isArray(data.awards) ? data.awards : [];
  if (aw.length > 0) {
    add(aw[0].certificateName); add(aw[0].organization); add(aw[0].year);
  } else {
    total += 3; filled += 0;
  }

  // Soft Skills (5 skills)
  const ss = Array.isArray(data.softSkills) ? data.softSkills : [];
  ['Communication', 'Problem Solving', 'Leadership', 'Adaptability', 'Teamwork'].forEach((skill) => {
    const found = ss.find((item) => item && item.name === skill);
    add(found && found.level ? 1 : 0);
  });
  total += 5;

  return total > 0 ? Math.round((filled / total) * 100) : 0;
}

function ResumeBuilder() {
  const [data, setData] = useState(emptyResume());
  const [template, setTemplate] = useState('two-column');
  const [savedId, setSavedId] = useState(null);
  const [savedResumes, setSavedResumes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState([]);
  const [savedMode, setSavedMode] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiPanel, setAiPanel] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [downloading, setDownloading] = useState(false);
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState(11);

  const pdfRef = useRef(null);

  const FONT_OPTIONS = [
    'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New',
    'Verdana', 'Tahoma', 'Trebuchet MS', 'Calibri', 'Garamond',
    'Book Antiqua', 'Century Gothic', 'Lucida Sans', 'Palatino',
  ];

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setData(normalizeResume(parsed));
      }
    } catch (e) { /* ignore */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch (e) { /* ignore */ }
  }, [data]);

  useEffect(() => {
    studyverseAPI.listResumes().then((res) => {
      setSavedResumes(Array.isArray(res.data) ? res.data : []);
    }).catch(() => {});
  }, []);

  const setField = (path, value) => {
    setData((prev) => {
      const parts = path.split('.');
      if (parts.length === 1) return { ...prev, [parts[0]]: value };
      if (parts.length === 2) {
        return { ...prev, [parts[0]]: { ...prev[parts[0]], [parts[1]]: value } };
      }
      return prev;
    });
    setFieldErrors((prev) => {
      const n = { ...prev };
      delete n[path];
      return n;
    });
  };

  const updatePersonal = (key, value) => setField(`personal.${key}`, value);
  const updateProfile = (key, value) => setField(`profile.${key}`, value);

  const addEntry = (section) => {
    setData((prev) => ({ ...prev, [section]: [...prev[section], {}] }));
  };

  const removeEntry = (section, index) => {
    setData((prev) => {
      const next = [...prev[section]];
      next.splice(index, 1);
      return { ...prev, [section]: next };
    });
  };

  const updateEntry = (section, index, field, value) => {
    setData((prev) => {
      const next = [...prev[section]];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, [section]: next };
    });
  };

  const toggleSkill = (group, skill) => {
    setData((prev) => {
      const current = prev.skills[group] || [];
      const idx = current.indexOf(skill);
      const next = idx >= 0 ? current.filter((_, i) => i !== idx) : [...current, skill];
      return { ...prev, skills: { ...prev.skills, [group]: next } };
    });
  };

  const toggleSoftSkill = (index, level) => {
    setData((prev) => {
      const next = [...prev.softSkills];
      if (next[index]) {
        next[index] = { ...next[index], level };
      }
      return { ...prev, softSkills: next };
    });
  };

  // Pure validation - NO state setters here. Safe to call during render.
  // (Calling setFieldErrors during render caused an infinite re-render loop / React error #301.)
  const isValid = () => {
    const name = (data?.personal?.fullName || '').trim();
    const email = (data?.personal?.email || '').trim();
    return Boolean(name) && Boolean(email);
  };

  // Validates AND displays errors - only call from event handlers, never during render.
  const validateAndSetErrors = () => {
    const errs = {};
    if (!(data?.personal?.fullName || '').trim()) errs.fullName = 'Full name is required';
    if (!(data?.personal?.email || '').trim()) errs.email = 'Email is required';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const addNotice = (type, text) => {
    const id = Date.now();
    setNotices((prev) => [...prev, { id, type, text }]);
    setTimeout(() => setNotices((prev) => prev.filter((n) => n.id !== id)), 4000);
  };

  const handleSave = async () => {
    if (!validateAndSetErrors()) return;
    setLoading(true);
    setError('');
    try {
      const payload = {
        title: data.personal.fullName || 'Untitled Resume',
        template,
        data,
      };
      const res = await studyverseAPI.saveResume(payload);
      setSavedId(res.data.id || res.data.resume_id || Date.now());
      setSavedMode(true);
      addNotice('success', 'Resume saved successfully.');
      studyverseAPI.listResumes().then((r) => {
        setSavedResumes(Array.isArray(r.data) ? r.data : []);
      });
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const loadSaved = (resume) => {
    setData(normalizeResume(resume.data));
    setTemplate(TEMPLATES.some((t) => t.id === resume.template) ? resume.template : 'two-column');
    setSavedId(resume.id);
    setSavedMode(false);
    setError('');
  };

  const deleteSaved = async (resume) => {
    if (!window.confirm(`Delete the saved resume "${resume.title}"?`)) return;
    try {
      await studyverseAPI.deleteResume(resume.id);
      setSavedResumes((prev) => prev.filter((r) => r.id !== resume.id));
      if (savedId === resume.id) setSavedId(null);
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleGenerateObjective = async () => {
    if (!aiPrompt.trim()) {
      setAiError('Please enter details about yourself.');
      return;
    }
    const res = await studyverseAPI.resumeAI({
      action: 'objective',
      field: 'objective',
      prompt: aiPrompt,
      resume: data,
    });
    if (res && res.data) {
      setData((prev) => ({ ...prev, profile: { ...prev.profile, careerObjective: res.data.objective || res.data.result || '' } }));
      setAiPanel(null);
      setAiPrompt('');
      addNotice('success', 'Career objective generated.');
    }
  };

  const handleGenerateSummary = async () => {
    const res = await studyverseAPI.resumeAI({
      action: 'professional-summary',
      resume: data,
    });
    if (res && res.data) {
      setData((prev) => ({ ...prev, profile: { ...prev.profile, professionalSummary: res.data.result || '' } }));
      setAiPanel(null);
      addNotice('success', 'Professional summary generated.');
    }
  };

  const handleImproveContent = async () => {
    if (!aiPrompt.trim()) {
      setAiError('Please enter text to improve.');
      return;
    }
    const res = await studyverseAPI.resumeAI({
      action: 'improve',
      text: aiPrompt,
    });
    if (res && res.data) {
      setData((prev) => ({ ...prev, profile: { ...prev.profile, professionalSummary: res.data.result || prev.profile.professionalSummary } }));
      setAiPanel(null);
      setAiPrompt('');
      addNotice('success', 'Content improved.');
    }
  };

  const downloadResume = async () => {
    if (!validateAndSetErrors()) return;
    const holder = pdfRef.current;
    if (!holder) { setError('Preview not ready.'); return; }
    setDownloading(true);
    setError('');
    holder.classList.add('sv-resume-capturing');
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      const mod = await import('html2pdf.js');
      const html2pdf = mod.default || mod;
      await html2pdf().set({
        margin: [8, 8, 8, 8],
        filename: `${safeFilename(data.personal.fullName || 'Resume')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.sv-r-entry', '.sv-r-section-title', '.sv-r-skill-row', '.tc-entry'] },
      }).from(holder).save();
    } catch (err) {
      setError('Could not create PDF.');
    } finally {
      holder.classList.remove('sv-resume-capturing');
      setDownloading(false);
    }
  };

  const resetForm = () => {
    if (!window.confirm('Reset the form and clear all resume details? This cannot be undone.')) return;
    setData(emptyResume());
    setTemplate('two-column');
    setSavedId(null);
    setFieldErrors({});
    setError('');
    setAiError('');
    setAiPanel(null);
    setAiPrompt('');
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
    addNotice('success', 'Form reset.');
  };

  const renderFieldEntry = (section, index, fields) => (
    <div key={index} className="mb-3 pb-3 border-bottom" style={{ borderColor: '#e5e7eb' }}>
      <div className="row g-2">
        {fields.map((f) => (
          <div key={f.name} className={`col-${f.col}`}>
            <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>{f.label}</label>
            {f.multiline ? (
              <textarea
                className="form-control form-control-sm"
                rows={2}
                value={data[section][index][f.name] || ''}
                onChange={(e) => updateEntry(section, index, f.name, e.target.value)}
                placeholder={f.placeholder}
              />
            ) : f.type === 'select' ? (
              <select
                className="form-select form-control-sm"
                value={data[section][index][f.name] || ''}
                onChange={(e) => updateEntry(section, index, f.name, e.target.value)}
              >
                {f.options.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            ) : (
              <input
                className="form-control form-control-sm"
                value={data[section][index][f.name] || ''}
                onChange={(e) => updateEntry(section, index, f.name, e.target.value)}
                placeholder={f.placeholder}
              />
            )}
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => removeEntry(section, index)} style={{ fontSize: 10, float: 'right' }}>
        <i className="bi bi-trash me-1"></i> Remove
      </button>
    </div>
  );

  const renderSoftSkillsSection = () => (
    <div className="mb-3" key="softSkills">
      <div className="d-flex align-items-center justify-content-between mb-2">
        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Soft Skills</h6>
      </div>
      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
        <div className="card-body p-3">
          {['Communication', 'Problem Solving', 'Leadership', 'Adaptability', 'Teamwork'].map((skill, index) => {
            const existing = data.softSkills.find((s) => s && s.name === skill);
            return (
              <div key={skill} className="mb-2">
                <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>{skill}</label>
                <select
                  className="form-select form-control-sm"
                  value={existing?.level || ''}
                  onChange={(e) => toggleSoftSkill(index, e.target.value)}
                >
                  <option value="">Select level</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                  <option value="Expert">Expert</option>
                </select>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const completeness = computeCompleteness(data);

  return (
    <StudyVersePage emoji="📄" icon="bi-file-person" title="Resume Builder"
      description="Create a professional resume with live preview, multiple templates, and AI assistance.">
      <div className="row g-4">
        {/* Left Column: Form / Saved Resumes */}
        <div className="col-lg-6 col-xl-7">
          {!savedMode && (
            <>
              {/* Completeness Indicator */}
              <div className="card mb-3" style={{ borderRadius: 12, border: '1px solid #e5e7eb' }}>
                <div className="card-body p-3">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span className="fw-semibold" style={{ fontSize: 13, color: '#4b5563' }}>Resume Completeness</span>
                    <span className="fw-bold" style={{ fontSize: 14, color: '#4F46E5' }}>{completeness}%</span>
                  </div>
                  <div className="progress" style={{ height: 8, borderRadius: 999, background: '#e5e7eb' }}>
                    <div className="progress-bar" role="progressbar"
                      style={{ width: `${Math.min(100, completeness)}%`, background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}></div>
                  </div>
                </div>
              </div>

              <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <form onSubmit={(e) => { e.preventDefault(); downloadResume(); }} noValidate>
                    {/* Personal Information */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Personal Information</h6>
                      </div>
                      <div className="row g-3">
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">Full Name</label>
                          <input className={`form-control ${fieldErrors.fullName ? 'is-invalid' : ''}`} value={data.personal.fullName} onChange={(e) => updatePersonal('fullName', e.target.value)} placeholder="e.g. John Doe" />
                          {fieldErrors.fullName && <div className="invalid-feedback" style={{ fontSize: 11 }}>{fieldErrors.fullName}</div>}
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">Professional Title</label>
                          <input className="form-control" value={data.personal.professionalTitle} onChange={(e) => updatePersonal('professionalTitle', e.target.value)} placeholder="e.g. Software Engineer" />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">Email</label>
                          <input className={`form-control ${fieldErrors.email ? 'is-invalid' : ''}`} type="email" value={data.personal.email} onChange={(e) => updatePersonal('email', e.target.value)} placeholder="you@example.com" />
                          {fieldErrors.email && <div className="invalid-feedback" style={{ fontSize: 11 }}>{fieldErrors.email}</div>}
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">Phone</label>
                          <input className="form-control" value={data.personal.phone} onChange={(e) => updatePersonal('phone', e.target.value)} placeholder="+91 98765 43210" />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">Location</label>
                          <input className="form-control" value={data.personal.location} onChange={(e) => updatePersonal('location', e.target.value)} placeholder="City, State" />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">LinkedIn</label>
                          <input className="form-control" value={data.personal.linkedin} onChange={(e) => updatePersonal('linkedin', e.target.value)} placeholder="linkedin.com/in/username" />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">GitHub</label>
                          <input className="form-control" value={data.personal.github} onChange={(e) => updatePersonal('github', e.target.value)} placeholder="github.com/username" />
                        </div>
                        <div className="col-md-6">
                          <label className="form-label fw-semibold">Portfolio</label>
                          <input className="form-control" value={data.personal.portfolio} onChange={(e) => updatePersonal('portfolio', e.target.value)} placeholder="yourportfolio.com" />
                        </div>
                      </div>
                    </div>

                    {/* Profile */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Profile</h6>
                        <div className="d-flex gap-1">
                          {!aiPanel && (
                            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setAiPanel('professional-summary')} style={{ fontSize: 10, padding: '4px 8px' }}><i className="bi bi-magic me-1"></i>Generate Summary</button>
                          )}
                          {aiPanel === 'professional-summary' && (
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAiPanel(null)} style={{ fontSize: 10, padding: '4px 8px' }}>Close</button>
                          )}
                          {!aiPanel && (
                            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setAiPanel('objective')} style={{ fontSize: 10, padding: '4px 8px' }}><i className="bi bi-magic me-1"></i>Generate Objective</button>
                          )}
                          {aiPanel === 'objective' && (
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAiPanel(null)} style={{ fontSize: 10, padding: '4px 8px' }}>Close</button>
                          )}
                          {!aiPanel && (
                            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setAiPanel('improve')} style={{ fontSize: 10, padding: '4px 8px' }}><i className="bi bi-magic me-1"></i>Improve Content</button>
                          )}
                          {aiPanel === 'improve' && (
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setAiPanel(null)} style={{ fontSize: 10, padding: '4px 8px' }}>Close</button>
                          )}
                        </div>
                      </div>

                      <div className="row g-3">
                        <div className="col-12">
                          <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Professional Summary</label>
                          <textarea className="form-control form-control-sm" rows={3} value={data.profile.professionalSummary} onChange={(e) => updateProfile('professionalSummary', e.target.value)} placeholder="Write your professional summary..."></textarea>
                          {aiPanel === 'professional-summary' && (
                            <div className="mt-2">
                              <button type="button" className="btn btn-primary btn-sm mt-2 w-100" onClick={handleGenerateSummary} disabled={aiBusy} style={{ fontSize: 11 }}>
                                {aiBusy ? <span><LoadingSpinner small />Generating</span> : <span><i className="bi bi-magic me-1"></i> Generate</span>}
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="col-12">
                          <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Career Objective</label>
                          <textarea className="form-control form-control-sm" rows={3} value={data.profile.careerObjective} onChange={(e) => updateProfile('careerObjective', e.target.value)} placeholder="Write your career objective..."></textarea>
                          {aiPanel === 'objective' && (
                            <div className="mt-2">
                              <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Tell the AI about yourself:</label>
                              <input className="form-control form-control-sm" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="e.g. Computer Science graduate with Python and React experience" />
                              <button type="button" className="btn btn-primary btn-sm mt-2 w-100" onClick={handleGenerateObjective} disabled={aiBusy} style={{ fontSize: 11 }}>
                                {aiBusy ? <span><LoadingSpinner small />Generating</span> : <span><i className="bi bi-magic me-1"></i> Generate</span>}
                              </button>
                            </div>
                          )}
                          {aiPanel === 'improve' && (
                            <div className="mt-2">
                              <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Enter text to improve:</label>
                              <textarea className="form-control form-control-sm" rows={2} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Paste text to improve..." />
                              <button type="button" className="btn btn-primary btn-sm mt-2 w-100" onClick={handleImproveContent} disabled={aiBusy} style={{ fontSize: 11 }}>
                                {aiBusy ? <span><LoadingSpinner small />Improving</span> : <span><i className="bi bi-magic me-1"></i> Improve</span>}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                      {aiError && <div className="alert alert-danger mt-2" style={{ fontSize: 11, padding: '6px 10px' }}>{aiError}</div>}
                    </div>

                    {/* Education */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Education</h6>
                        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => addEntry('education')} style={{ fontSize: 11 }}><i className="bi bi-plus me-1"></i> Add Education</button>
                      </div>
                      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
                        <div className="card-body p-3">
                          {data.education.map((item, index) => (
                            <div key={index} className="mb-3 pb-3 border-bottom" style={{ borderColor: '#e5e7eb' }}>
                              <div className="row g-2">
                                <div className="col-md-3">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>College / University</label>
                                  <input className="form-control form-control-sm" value={item.college || ''} onChange={(e) => updateEntry('education', index, 'college', e.target.value)} placeholder="e.g. Anna University" />
                                </div>
                                <div className="col-md-3">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Degree</label>
                                  <input className="form-control form-control-sm" value={item.degree || ''} onChange={(e) => updateEntry('education', index, 'degree', e.target.value)} placeholder="e.g. B.Tech" />
                                </div>
                                <div className="col-md-2">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Department</label>
                                  <input className="form-control form-control-sm" value={item.department || ''} onChange={(e) => updateEntry('education', index, 'department', e.target.value)} placeholder="e.g. CSE" />
                                </div>
                                <div className="col-md-2">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Year</label>
                                  <input className="form-control form-control-sm" value={item.year || ''} onChange={(e) => updateEntry('education', index, 'year', e.target.value)} placeholder="2024" />
                                </div>
                                <div className="col-md-2">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>CGPA / %</label>
                                  <input className="form-control form-control-sm" value={item.cgpa || ''} onChange={(e) => updateEntry('education', index, 'cgpa', e.target.value)} placeholder="8.5" />
                                </div>
                              </div>
                              <div className="row g-2 mt-2">
                                <div className="col-md-6">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>School Name</label>
                                  <input className="form-control form-control-sm" value={item.schoolName || ''} onChange={(e) => updateEntry('education', index, 'schoolName', e.target.value)} placeholder="e.g. St. John's School" />
                                </div>
                                <div className="col-md-6">
                                  <label className="form-label fw-semibold d-block mb-1" style={{ fontSize: 12 }}>Higher Secondary</label>
                                  <input className="form-control form-control-sm" value={item.higherSecondaryDetails || ''} onChange={(e) => updateEntry('education', index, 'higherSecondaryDetails', e.target.value)} placeholder="12th Grade Details" />
                                </div>
                              </div>
                              <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => removeEntry('education', index)} style={{ fontSize: 10, float: 'right' }}>
                                <i className="bi bi-trash me-1"></i> Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Technical Skills */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Technical Skills</h6>
                        <button type="button" className="btn btn-outline-primary btn-sm ms-2" onClick={() => setAiPanel('suggest-skills')} style={{ fontSize: 11 }}><i className="bi bi-magic me-1"></i> Suggest Skills</button>
                      </div>
                      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
                        <div className="card-body p-3">
                          {[
                            { group: 'programmingLanguages', label: 'Programming Languages', skills: ['C', 'C++', 'Java', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Swift', 'Kotlin', 'Ruby', 'PHP', 'R', 'MATLAB'] },
                            { group: 'frameworks', label: 'Frameworks', skills: ['React', 'Angular', 'Vue.js', 'Next.js', 'Node.js', 'Django', 'Flask', 'Spring Boot', 'ASP.NET', 'Laravel', 'Bootstrap', 'Tailwind CSS'] },
                            { group: 'databases', label: 'Databases', skills: ['MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'SQL Server', 'Oracle', 'SQLite', 'Cassandra', 'DynamoDB', 'Firebase'] },
                            { group: 'tools', label: 'Tools & Technologies', skills: ['Git', 'Docker', 'Kubernetes', 'Jenkins', 'AWS', 'Azure', 'GCP', 'Jira', 'Figma', 'Postman', 'VS Code', 'IntelliJ'] },
                            { group: 'otherTechnicalSkills', label: 'Other Technical Skills', skills: ['HTML', 'CSS', 'REST API', 'GraphQL', 'CI/CD', 'Agile', 'Scrum', 'Linux', 'Unit Testing'] },
                          ].map(({ group, label, skills }) => (
                            <div key={group} className="mb-3">
                              <label className="form-label fw-semibold d-block mb-2" style={{ fontSize: 12 }}>{label}</label>
                              <div className="d-flex flex-wrap gap-2">
                                {skills.map((skill) => (
                                  <button
                                    key={skill}
                                    type="button"
                                    className={`btn btn-sm ${data.skills[group].includes(skill) ? 'btn-primary' : 'btn-outline-secondary'}`}
                                    onClick={() => toggleSkill(group, skill)}
                                    style={{ fontSize: 11 }}
                                  >
                                    {skill}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Projects */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Projects</h6>
                        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => addEntry('projects')} style={{ fontSize: 11 }}><i className="bi bi-plus me-1"></i> Add Project</button>
                      </div>
                      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
                        <div className="card-body p-3">
                          {data.projects.map((item, index) => (
                            renderFieldEntry('projects', index, [
                              { name: 'title', label: 'Project Name', col: '4', placeholder: 'e.g. E-commerce Platform' },
                              { name: 'technologies', label: 'Technologies Used', col: '4', placeholder: 'e.g. React, Node.js' },
                              { name: 'link', label: 'Project Link', col: '2', placeholder: 'e.g. github.com/...' },
                              { name: 'description', label: 'Description', col: '12', multiline: true, placeholder: 'Describe your project...' },
                            ])
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Internship / Experience */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Internship / Experience</h6>
                        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => addEntry('experiences')} style={{ fontSize: 11 }}><i className="bi bi-plus me-1"></i> Add Experience</button>
                      </div>
                      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
                        <div className="card-body p-3">
                          {data.experiences.map((item, index) => (
                            renderFieldEntry('experiences', index, [
                              { name: 'company', label: 'Company Name', col: '4', placeholder: 'e.g. Tech Corp' },
                              { name: 'role', label: 'Role', col: '3', placeholder: 'e.g. Software Engineer Intern' },
                              { name: 'duration', label: 'Duration', col: '2', placeholder: 'e.g. 6 months' },
                              { name: 'description', label: 'Work Description', col: '12', multiline: true, placeholder: 'Describe your responsibilities...' },
                            ])
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Workshops and Hackathons */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Workshops &amp; Hackathons</h6>
                        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => addEntry('workshops')} style={{ fontSize: 11 }}><i className="bi bi-plus me-1"></i> Add Event</button>
                      </div>
                      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
                        <div className="card-body p-3">
                          {data.workshops.map((item, index) => (
                            renderFieldEntry('workshops', index, [
                              { name: 'eventName', label: 'Event Name', col: '4', placeholder: 'e.g. Hackathon 2024' },
                              { name: 'organizer', label: 'Organizer', col: '3', placeholder: 'e.g. IEEE' },
                              { name: 'participationDetails', label: 'Participation Details', col: '3', placeholder: 'e.g. Participant' },
                              { name: 'achievements', label: 'Achievements', col: '2', placeholder: 'e.g. Winner' },
                            ])
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Awards and Certifications */}
                    <div className="mb-4">
                      <div className="d-flex align-items-center justify-content-between mb-2">
                        <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Awards &amp; Certifications</h6>
                        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => addEntry('awards')} style={{ fontSize: 11 }}><i className="bi bi-plus me-1"></i> Add Certification</button>
                      </div>
                      <div className="card" style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}>
                        <div className="card-body p-3">
                          {data.awards.map((item, index) => (
                            renderFieldEntry('awards', index, [
                              { name: 'certificateName', label: 'Certificate Name', col: '5', placeholder: 'e.g. AWS Certified' },
                              { name: 'organization', label: 'Organization', col: '4', placeholder: 'e.g. Amazon' },
                              { name: 'year', label: 'Year', col: '3', placeholder: '2024' },
                            ])
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Soft Skills */}
                    {renderSoftSkillsSection()}

                    {/* Action Buttons */}
                    <div className="d-flex gap-2 flex-wrap mt-4">
                      <button type="button" className="btn btn-outline-secondary" onClick={resetForm} disabled={loading} style={{ borderRadius: 10, fontSize: 13 }}>
                        <i className="bi bi-arrow-repeat me-1"></i> Reset Form
                      </button>
                      <button type="button" className="btn btn-outline-primary" onClick={handleSave} disabled={loading || !isValid()} style={{ borderRadius: 10, fontSize: 13 }}>
                        <i className="bi bi-save me-1"></i> Save Resume
                      </button>
                      <button type="button" className="btn btn-primary" onClick={downloadResume} disabled={loading || downloading} style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                        {downloading ? <span><LoadingSpinner small /></span> : <span><i className="bi bi-download me-1"></i> Download PDF</span>}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
              {notices.map((n) => (
                <div key={n.id} className={`alert alert-${n.type === 'success' ? 'success' : 'danger'} py-2 mb-3`} style={{ fontSize: 13 }}>{n.text}</div>
              ))}
            </>
          )}
          {savedMode && (
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Saved Resumes</h6>
                  <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setSavedMode(false)} style={{ fontSize: 11 }}>
                    <i className="bi bi-pencil me-1"></i> Edit Resume
                  </button>
                </div>
                {savedResumes.length === 0 ? (
                  <div className="text-center py-4" style={{ color: '#9ca3af' }}>No saved resumes yet.</div>
                ) : (
                  <div className="list-group list-group-flush">
                    {savedResumes.map((resume) => (
                      <div key={resume.id} className="list-group-item list-group-item-action p-3" style={{ borderRadius: 10, cursor: 'pointer' }} onClick={() => loadSaved(resume)}>
                        <div className="d-flex justify-content-between align-items-start">
                          <div>
                            <h6 className="fw-bold mb-1" style={{ fontSize: 13 }}>{resume.title}</h6>
                            <div className="text-muted small" style={{ fontSize: 11 }}>{resume.template}</div>
                          </div>
                          <div className="d-flex gap-1">
                            <button type="button" className="btn btn-outline-danger btn-sm" onClick={(e) => { e.stopPropagation(); deleteSaved(resume); }} style={{ fontSize: 10 }}><i className="bi bi-trash"></i></button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Preview */}
        <div className="col-lg-6 col-xl-5">
          <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-3">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h6 className="fw-bold mb-0" style={{ fontSize: 13, color: '#4F46E5' }}>Live Preview</h6>
                <div className="d-flex gap-1">
                  {TEMPLATES.map((t) => (
                    <button key={t.id} type="button" className={`btn btn-sm ${template === t.id ? 'btn-primary' : 'btn-outline-secondary'}`} onClick={() => setTemplate(t.id)} style={{ fontSize: 10, padding: '4px 6px' }}>{t.name}</button>
                  ))}
                </div>
              </div>
              <div className="d-flex align-items-center gap-3 mt-3">
                <label className="form-label fw-semibold mb-0" style={{ fontSize: 12 }}>Font:</label>
                <select
                  className="form-select form-select-sm"
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  style={{ width: '150px', fontSize: 11 }}
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
                  ))}
                </select>
                <label className="form-label fw-semibold mb-0" style={{ fontSize: 12 }}>Size:</label>
                <select
                  className="form-select form-select-sm"
                  value={fontSize}
                  onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                  style={{ width: '80px', fontSize: 11 }}
                >
                  {[9, 10, 11, 12, 14, 16, 18].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="sv-resume-doc" ref={pdfRef} style={{ width: '794px', background: '#fff', border: '1px solid #e5e7eb' }}>
                <ResumeTemplatePreview data={data} template={template} fontFamily={fontFamily} fontSize={fontSize} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </StudyVersePage>
  );
}

export default ResumeBuilder;
