import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import ResumeTemplatePreview from './ResumeTemplatePreview';
import StudyVerseMarkdown, { getApiError, safeFilename } from './StudyVerseMarkdown';
import './studyverse.css';
import './resume.css';
import './unified.css';

const DRAFT_KEY = 'padimate_resume_builder_draft_v1';

const TEMPLATES = [
  { id: 'two-column', name: 'Professional Two-Column', tagline: 'Classic split layout for balanced resumes', badge: 'Most popular' },
  { id: 'modern', name: 'Modern Professional', tagline: 'Bold header band with clean sections', badge: 'Standout' },
  { id: 'ats', name: 'Simple ATS-Friendly', tagline: 'Single-column, parser-friendly structure', badge: 'ATS safe' },
  { id: 'fresher', name: 'Fresher Resume', tagline: 'Highlights education, skills and projects', badge: 'For students' },
  { id: 'developer', name: 'Software Developer', tagline: 'Monospace accents for technical roles', badge: 'Tech' },
];

const FONT_OPTIONS = [
  'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Courier New',
  'Verdana', 'Tahoma', 'Trebuchet MS', 'Calibri', 'Garamond',
  'Book Antiqua', 'Century Gothic', 'Lucida Sans', 'Palatino',
];

const NAV_SECTIONS = [
  { id: 'personal', label: 'Personal', icon: 'bi-person-vcard' },
  { id: 'profile', label: 'Profile', icon: 'bi-card-text' },
  { id: 'education', label: 'Education', icon: 'bi-mortarboard' },
  { id: 'skills', label: 'Skills', icon: 'bi-stars' },
  { id: 'projects', label: 'Projects', icon: 'bi-folder2-open' },
  { id: 'experience', label: 'Experience', icon: 'bi-briefcase' },
  { id: 'extras', label: 'Extras', icon: 'bi-award' },
];

const emptyPersonal = () => ({
  fullName: '', professionalTitle: '', email: '', phone: '', location: '',
  linkedin: '', github: '', portfolio: '',
});
const emptyProfile = () => ({ professionalSummary: '', careerObjective: '' });
const emptyEducation = () => ({
  college: '', degree: '', department: '', year: '', cgpa: '',
  schoolName: '', higherSecondaryDetails: '',
});
const emptyExperience = () => ({ company: '', role: '', duration: '', description: '' });
const emptyProject = () => ({ title: '', description: '', technologies: '', link: '' });
const emptyWorkshop = () => ({ eventName: '', organizer: '', participationDetails: '', achievements: '' });
const emptyAward = () => ({ certificateName: '', organization: '', year: '' });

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

const SOFT_SKILLS = ['Communication', 'Problem Solving', 'Leadership', 'Adaptability', 'Teamwork'];
const SOFT_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

const SKILL_GROUPS = [
  { group: 'programmingLanguages', label: 'Programming Languages', skills: ['C', 'C++', 'Java', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Swift', 'Kotlin', 'Ruby', 'PHP', 'R', 'MATLAB'] },
  { group: 'frameworks', label: 'Frameworks & Libraries', skills: ['React', 'Angular', 'Vue.js', 'Next.js', 'Node.js', 'Django', 'Flask', 'Spring Boot', 'ASP.NET', 'Laravel', 'Bootstrap', 'Tailwind CSS'] },
  { group: 'databases', label: 'Databases', skills: ['MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'SQL Server', 'Oracle', 'SQLite', 'Cassandra', 'DynamoDB', 'Firebase'] },
  { group: 'tools', label: 'Tools & Platforms', skills: ['Git', 'Docker', 'Kubernetes', 'Jenkins', 'AWS', 'Azure', 'GCP', 'Jira', 'Figma', 'Postman', 'VS Code', 'IntelliJ'] },
  { group: 'otherTechnicalSkills', label: 'Other Technical Skills', skills: ['HTML', 'CSS', 'REST API', 'GraphQL', 'CI/CD', 'Agile', 'Scrum', 'Linux', 'Unit Testing'] },
];

function normalizeResume(raw) {
  const data = emptyResume();
  if (!raw || typeof raw !== 'object') return data;
  if (raw.personal) data.personal = { ...emptyPersonal(), ...raw.personal };
  if (raw.profile) data.profile = { ...emptyProfile(), ...raw.profile };
  if (raw.objective !== undefined && !raw.profile) data.profile.careerObjective = raw.objective;
  ['education', 'experiences', 'projects', 'workshops', 'awards', 'softSkills'].forEach((key) => {
    data[key] = Array.isArray(raw[key]) ? raw[key] : [];
  });
  if (raw.skills) {
    data.skills = { ...emptyResume().skills, ...raw.skills };
    Object.keys(data.skills).forEach((key) => {
      if (!Array.isArray(data.skills[key])) data.skills[key] = [];
    });
  }
  return data;
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).length > 0 && String(value).trim().length > 0;
}

function computeCompleteness(data) {
  let total = 0;
  let filled = 0;
  const add = (value) => {
    total += 1;
    if (hasValue(value)) filled += 1;
  };
  const p = data.personal || {};
  Object.keys(emptyPersonal()).forEach((key) => add(p[key]));
  const profile = data.profile || {};
  add(profile.professionalSummary);
  add(profile.careerObjective);
  const edu = data.education || [];
  if (edu.length) {
    Object.keys(emptyEducation()).forEach((key) => add(edu[0]?.[key]));
  } else {
    total += Object.keys(emptyEducation()).length;
  }
  const skills = data.skills || {};
  SKILL_GROUPS.forEach(({ group }) => add(Array.isArray(skills[group]) && skills[group].length > 0));
  const addEntrySection = (items, fields) => {
    if (items.length) {
      fields.forEach((field) => add(items[0]?.[field]));
    } else {
      total += fields.length;
    }
  };
  addEntrySection(data.projects || [], ['title', 'description', 'technologies', 'link']);
  addEntrySection(data.experiences || [], ['company', 'role', 'duration', 'description']);
  addEntrySection(data.workshops || [], ['eventName', 'organizer', 'participationDetails', 'achievements']);
  addEntrySection(data.awards || [], ['certificateName', 'organization', 'year']);
  SOFT_SKILLS.forEach((skill) => {
    const existing = (data.softSkills || []).find((item) => item && item.name === skill);
    add(existing?.level || '');
  });
  return total > 0 ? Math.round((filled / total) * 100) : 0;
}

function ResumeBuilder() {
  const [data, setData] = useState(emptyResume);
  const [template, setTemplate] = useState('two-column');
  const [savedId, setSavedId] = useState(null);
  const [savedResumes, setSavedResumes] = useState([]);
  const [savedOpen, setSavedOpen] = useState(false);
  const [fetchingResumes, setFetchingResumes] = useState(false);
  const [savedError, setSavedError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState([]);
  const [aiBusy, setAiBusy] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiPanel, setAiPanel] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState('');
  const [aiItems, setAiItems] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [downloading, setDownloading] = useState(false);
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState(11);
  const [activeSection, setActiveSection] = useState('personal');
  const [mobileView, setMobileView] = useState('edit');
  const [previewScale, setPreviewScale] = useState(1);
  const [customSkill, setCustomSkill] = useState('');

  const pdfRef = useRef(null);
  const previewViewportRef = useRef(null);
  const scaleWrapRef = useRef(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setData(normalizeResume(parsed));
      }
    } catch {
      /* ignore unavailable or malformed draft */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch {
      /* ignore storage quota/privacy errors */
    }
  }, [data]);

  const refreshSavedResumes = useCallback(async () => {
    setFetchingResumes(true);
    setSavedError('');
    try {
      const res = await studyverseAPI.listResumes();
      const list = Array.isArray(res.data?.resumes) ? res.data.resumes : (Array.isArray(res.data) ? res.data : []);
      setSavedResumes(list);
    } catch (err) {
      setSavedError(getApiError(err));
    } finally {
      setFetchingResumes(false);
    }
  }, []);

  useEffect(() => {
    refreshSavedResumes();
  }, [refreshSavedResumes]);

  useEffect(() => {
    const node = previewViewportRef.current;
    if (!node) return undefined;
    const measure = () => {
      const width = node.clientWidth || 0;
      if (width > 0) setPreviewScale(Math.min(1, Math.max(0.32, width / 794)));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const addNotice = (type, text) => {
    const id = `${Date.now()}-${Math.random()}`;
    setNotices((prev) => [...prev, { id, type, text }]);
    setTimeout(() => setNotices((prev) => prev.filter((notice) => notice.id !== id)), 3600);
  };

  const completeness = useMemo(() => computeCompleteness(data), [data]);
  const activeIndex = NAV_SECTIONS.findIndex((section) => section.id === activeSection);

  const setField = (path, value) => {
    setData((prev) => {
      const parts = path.split('.');
      if (parts.length === 1) return { ...prev, [parts[0]]: value };
      if (parts.length === 2) return { ...prev, [parts[0]]: { ...prev[parts[0]], [parts[1]]: value } };
      return prev;
    });
    setFieldErrors((prev) => {
      if (!prev[path]) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
  };

  const updatePersonal = (key, value) => setField(`personal.${key}`, value);
  const updateProfile = (key, value) => setField(`profile.${key}`, value);

  const addEntry = (section, factory) => {
    setData((prev) => ({ ...prev, [section]: [...prev[section], factory()] }));
  };
  const removeEntry = (section, index) => {
    setData((prev) => ({ ...prev, [section]: prev[section].filter((_, i) => i !== index) }));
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
      const next = current.includes(skill) ? current.filter((item) => item !== skill) : [...current, skill];
      return { ...prev, skills: { ...prev.skills, [group]: next } };
    });
  };

  const addCustomSkill = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    if (!data.skills.otherTechnicalSkills.includes(clean)) {
      setData((prev) => ({
        ...prev,
        skills: { ...prev.skills, otherTechnicalSkills: [...prev.skills.otherTechnicalSkills, clean] },
      }));
    }
    setCustomSkill('');
  };

  const setSoftSkill = (name, level) => {
    setData((prev) => {
      const list = [...prev.softSkills];
      const index = list.findIndex((item) => item && item.name === name);
      if (index >= 0) list[index] = { ...list[index], level };
      else list.push({ name, level });
      return { ...prev, softSkills: list };
    });
  };

  const validate = () => {
    const errs = {};
    if (!(data.personal.fullName || '').trim()) errs.fullName = 'Full name is required';
    if (!(data.personal.email || '').trim()) errs.email = 'Email is required';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) {
      setActiveSection('personal');
      setError('Please add your full name and email before saving.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const payload = {
        title: data.personal.fullName || 'Untitled Resume',
        template,
        data,
      };
      if (savedId) payload.id = savedId;
      const res = await studyverseAPI.saveResume(payload);
      const saved = res.data?.resume || res.data || {};
      const nextId = saved.id ?? saved.resume_id ?? savedId;
      if (nextId) setSavedId(nextId);
      if (saved.id) {
        setSavedResumes((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
      } else {
        refreshSavedResumes();
      }
      addNotice('success', savedId ? 'Resume updated successfully.' : 'Resume saved successfully.');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const loadSaved = (resume) => {
    setData(normalizeResume(resume.data));
    setTemplate(TEMPLATES.some((item) => item.id === resume.template) ? resume.template : 'two-column');
    setSavedId(resume.id);
    setSavedOpen(false);
    setActiveSection('personal');
    setError('');
    setFieldErrors({});
    addNotice('success', `Loaded "${resume.title}".`);
  };

  const deleteSaved = async (resume, event) => {
    event?.stopPropagation();
    if (!window.confirm(`Delete the saved resume "${resume.title}"?`)) return;
    try {
      await studyverseAPI.deleteResume(resume.id);
      setSavedResumes((prev) => prev.filter((item) => item.id !== resume.id));
      if (savedId === resume.id) setSavedId(null);
      addNotice('success', 'Saved resume deleted.');
    } catch (err) {
      setSavedError(getApiError(err));
    }
  };

  const resetResume = () => {
    if (!window.confirm('Start a new blank resume? Unsaved changes will be cleared.')) return;
    setData(emptyResume());
    setTemplate('two-column');
    setSavedId(null);
    setFieldErrors({});
    setError('');
    setAiError('');
    setAiPanel(null);
    setAiResult('');
    setAiItems([]);
    setAiPrompt('');
    setActiveSection('personal');
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    addNotice('success', 'New resume started.');
  };

  const downloadResume = async () => {
    if (!validate()) {
      setActiveSection('personal');
      setError('Please add your full name and email before downloading.');
      return;
    }
    if (downloading) return;
    setDownloading(true);
    setError('');
    const wrap = scaleWrapRef.current;
    const previousZoom = wrap ? wrap.style.zoom : '';
    try {
      if (wrap) wrap.style.zoom = '1';
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const holder = pdfRef.current;
      if (!holder) throw new Error('Preview not ready');
      const mod = await import('html2pdf.js');
      const html2pdf = mod.default || mod;
      await html2pdf().set({
        margin: [8, 8, 8, 8],
        filename: `${safeFilename(data.personal.fullName || 'Resume')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.sv-r-entry', '.sv-r-section-title', '.sv-r-skill-row', '.sv-r-paragraph', '.tc-entry'] },
      }).from(holder).save();
    } catch (err) {
      setError('Could not create PDF. Please try again.');
    } finally {
      if (wrap) wrap.style.zoom = previousZoom || String(previewScale);
      setDownloading(false);
    }
  };

  const openAi = (action, prefill = '') => {
    setAiPanel(action);
    setAiError('');
    setAiResult('');
    setAiItems([]);
    setAiPrompt(prefill);
    if (action === 'ats' || action === 'missing-sections' || action === 'objective' || action === 'professional-summary') {
      setMobileView('edit');
    }
  };

  const closeAi = () => {
    setAiPanel(null);
    setAiError('');
    setAiResult('');
    setAiItems([]);
    setAiPrompt('');
  };

  const callAi = async (action, extra = {}) => {
    setAiBusy(action);
    setAiError('');
    setAiResult('');
    try {
      const res = await studyverseAPI.resumeAI({ action, resume: extra.resume || data, ...extra.payload });
      return { res, data: res.data || {} };
    } catch (err) {
      setAiError(getApiError(err));
      return null;
    } finally {
      setAiBusy('');
    }
  };

  const generateSummary = async () => {
    const out = await callAi('professional-summary');
    if (!out) return;
    const text = out.data.result || '';
    setData((prev) => ({ ...prev, profile: { ...prev.profile, professionalSummary: text } }));
    addNotice('success', 'Professional summary generated.');
    closeAi();
  };

  const generateObjective = async () => {
    const out = await callAi('objective');
    if (!out) return;
    const text = out.data.result || out.data.objective || '';
    setData((prev) => ({ ...prev, profile: { ...prev.profile, careerObjective: text } }));
    addNotice('success', 'Career objective generated.');
    closeAi();
  };

  const improveProfileText = async (target) => {
    const text = (aiPrompt || '').trim();
    if (!text) {
      setAiError('Add or edit some text to improve first.');
      return;
    }
    const out = await callAi('improve', { payload: { text } });
    if (!out) return;
    const improved = out.data.result || '';
    setData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...(target === 'objective' ? { careerObjective: improved } : { professionalSummary: improved }),
      },
    }));
    addNotice('success', target === 'objective' ? 'Career objective improved.' : 'Professional summary improved.');
    closeAi();
  };

  const suggestSkills = async () => {
    const out = await callAi('suggest-skills');
    if (!out) return;
    const items = Array.isArray(out.data.items) ? out.data.items : [];
    setAiItems(items);
    if (!items.length) setAiError('No additional skills could be suggested from your current resume details.');
  };

  const addSuggestedSkill = (skill) => {
    if (!data.skills.otherTechnicalSkills.includes(skill)) {
      setData((prev) => ({
        ...prev,
        skills: { ...prev.skills, otherTechnicalSkills: [...prev.skills.otherTechnicalSkills, skill] },
      }));
      addNotice('success', `Added "${skill}" to your skills.`);
    }
  };

  const improveProjects = async () => {
    if (!data.projects.length) {
      setAiError('Add at least one project before using Improve Projects.');
      return;
    }
    const out = await callAi('improve-projects');
    if (!out) return;
    const items = Array.isArray(out.data.projects) ? out.data.projects : [];
    if (!items.length) {
      setAiError('No project improvements were returned. Try adding more detail to your projects.');
      return;
    }
    setData((prev) => {
      const next = [...prev.projects];
      items.forEach((item) => {
        if (next[item.index]) next[item.index] = { ...next[item.index], description: item.description };
      });
      return { ...prev, projects: next };
    });
    addNotice('success', `Improved ${items.length} project description${items.length === 1 ? '' : 's'}.`);
    closeAi();
  };

  const fixGrammar = async () => {
    const resumePayload = {
      ...data,
      experiences: (data.experiences || []).map((item) => ({ ...item, responsibilities: item.description || '' })),
    };
    const out = await callAi('grammar', { resume: resumePayload });
    if (!out) return;
    const result = out.data || {};
    let applied = 0;
    setData((prev) => {
      const next = { ...prev };
      if (result.objective && String(result.objective).trim()) {
        next.profile = { ...next.profile, careerObjective: result.objective };
        applied += 1;
      }
      if (Array.isArray(result.projects) && result.projects.length) {
        const projects = [...next.projects];
        result.projects.forEach((item) => {
          if (projects[item.index] && item.description) {
            projects[item.index] = { ...projects[item.index], description: item.description };
            applied += 1;
          }
        });
        next.projects = projects;
      }
      if (Array.isArray(result.experiences) && result.experiences.length) {
        const experiences = [...next.experiences];
        result.experiences.forEach((item) => {
          if (experiences[item.index] && item.responsibilities) {
            experiences[item.index] = { ...experiences[item.index], description: item.responsibilities };
            applied += 1;
          }
        });
        next.experiences = experiences;
      }
      return next;
    });
    if (applied > 0) addNotice('success', `Applied grammar fixes to ${applied} section${applied === 1 ? '' : 's'}.`);
    else setAiError('No grammar corrections were found to apply.');
    closeAi();
  };

  const runAtsReview = async () => {
    const out = await callAi('ats');
    if (!out) return;
    setAiResult(out.data.result || '');
  };

  const checkMissingSections = async () => {
    const out = await callAi('missing-sections');
    if (!out) return;
    const items = Array.isArray(out.data.items) ? out.data.items : [];
    setAiItems(items);
    if (!items.length) setAiResult('All key resume sections look filled in.');
  };

  const renderFieldEntry = (section, index, fields, addLabel) => (
    <div className="sv-resume-entry" key={index}>
      <div className="sv-resume-entry-head">
        <span className="sv-resume-entry-index">{addLabel} {index + 1}</span>
        <button type="button" className="sv-resume-remove" onClick={() => removeEntry(section, index)}>
          <i className="bi bi-trash3" aria-hidden="true"></i> Remove
        </button>
      </div>
      <div className="row g-2">
        {fields.map((field) => (
          <div key={field.name} className={`col-12 col-md-${field.col || 6}`}>
            <label className="sv-resume-label" htmlFor={`resume-${section}-${index}-${field.name}`}>{field.label}</label>
            {field.multiline ? (
              <textarea
                id={`resume-${section}-${index}-${field.name}`}
                className="sv-resume-input sv-resume-textarea"
                rows={field.rows || 2}
                value={data[section][index]?.[field.name] || ''}
                onChange={(event) => updateEntry(section, index, field.name, event.target.value)}
                placeholder={field.placeholder}
              />
            ) : (
              <input
                id={`resume-${section}-${index}-${field.name}`}
                className="sv-resume-input"
                value={data[section][index]?.[field.name] || ''}
                onChange={(event) => updateEntry(section, index, field.name, event.target.value)}
                placeholder={field.placeholder}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderAiPanel = () => {
    if (!aiPanel) return null;
    const busy = Boolean(aiBusy);
    const panelTitle = {
      'professional-summary': 'AI Professional Summary',
      objective: 'AI Career Objective',
      improve: 'AI Content Improver',
      'suggest-skills': 'AI Skill Suggestions',
      'improve-projects': 'AI Project Polish',
      grammar: 'Grammar & Polish',
      ats: 'ATS Readiness Review',
      'missing-sections': 'Missing Sections Check',
    }[aiPanel] || 'AI Assistant';

    return (
      <div className="sv-resume-ai-panel" role="region" aria-label={panelTitle}>
        <div className="sv-resume-ai-head">
          <div>
            <span className="sv-resume-ai-kicker"><i className="bi bi-stars" aria-hidden="true"></i> Career Lab AI</span>
            <h3>{panelTitle}</h3>
          </div>
          <button type="button" className="sv-resume-ai-close" onClick={closeAi} aria-label="Close AI assistant">
            <i className="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>

        {(aiPanel === 'professional-summary' || aiPanel === 'objective') && (
          <>
            <p className="sv-resume-ai-desc">
              {aiPanel === 'objective'
                ? 'Writes a 2–3 sentence ATS-friendly career objective using only the facts already in your resume.'
                : 'Writes a 3–4 sentence professional summary using only your existing education, skills, projects and experience.'}
            </p>
            <button type="button" className="sv-resume-ai-run" onClick={aiPanel === 'objective' ? generateObjective : generateSummary} disabled={busy}>
              {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Writing...</> : <><i className="bi bi-magic" aria-hidden="true"></i> Generate</>}
            </button>
          </>
        )}

        {(aiPanel === 'improve') && (
          <>
            <p className="sv-resume-ai-desc">Paste or edit the text you want to sharpen. Meaning and facts stay unchanged.</p>
            <textarea
              className="sv-resume-input sv-resume-textarea"
              rows={4}
              value={aiPrompt}
              onChange={(event) => setAiPrompt(event.target.value)}
              placeholder="Paste your text here..."
              disabled={busy}
            />
            <div className="sv-resume-ai-actions">
              <button type="button" className="sv-resume-ai-run" onClick={() => improveProfileText('summary')} disabled={busy || !aiPrompt.trim()}>
                {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Improving...</> : <><i className="bi bi-magic" aria-hidden="true"></i> Apply to Summary</>}
              </button>
              <button type="button" className="sv-resume-ai-run is-outline" onClick={() => improveProfileText('objective')} disabled={busy || !aiPrompt.trim()}>
                <i className="bi bi-bullseye" aria-hidden="true"></i> Apply to Objective
              </button>
            </div>
          </>
        )}

        {aiPanel === 'suggest-skills' && (
          <>
            <p className="sv-resume-ai-desc">Suggested skills are based only on your existing projects, education and title. Click one to add it.</p>
            <button type="button" className="sv-resume-ai-run" onClick={suggestSkills} disabled={busy}>
              {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Analysing...</> : <><i className="bi bi-lightbulb" aria-hidden="true"></i> Suggest Skills</>}
            </button>
            {aiItems.length > 0 && (
              <div className="sv-resume-ai-items">
                {aiItems.map((item) => (
                  <button key={item} type="button" className="sv-resume-ai-chip" onClick={() => addSuggestedSkill(item)}>
                    <i className="bi bi-plus-lg" aria-hidden="true"></i> {item}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {aiPanel === 'improve-projects' && (
          <>
            <p className="sv-resume-ai-desc">Rewrites every project description to be clearer and stronger without inventing facts.</p>
            <button type="button" className="sv-resume-ai-run" onClick={improveProjects} disabled={busy}>
              {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Polishing...</> : <><i className="bi bi-magic" aria-hidden="true"></i> Improve Projects</>}
            </button>
          </>
        )}

        {aiPanel === 'grammar' && (
          <>
            <p className="sv-resume-ai-desc">Checks grammar, spelling and punctuation across your objective, projects and experience without changing facts.</p>
            <button type="button" className="sv-resume-ai-run" onClick={fixGrammar} disabled={busy}>
              {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Checking...</> : <><i className="bi bi-spellcheck" aria-hidden="true"></i> Fix Grammar</>}
            </button>
          </>
        )}

        {aiPanel === 'ats' && (
          <>
            <p className="sv-resume-ai-desc">Get actionable ATS feedback on keywords, headings, formatting and measurable impact.</p>
            <button type="button" className="sv-resume-ai-run" onClick={runAtsReview} disabled={busy}>
              {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Reviewing...</> : <><i className="bi bi-shield-check" aria-hidden="true"></i> Run ATS Review</>}
            </button>
            {aiResult && (
              <div className="sv-resume-ai-result">
                <StudyVerseMarkdown markdown={aiResult} />
              </div>
            )}
          </>
        )}

        {aiPanel === 'missing-sections' && (
          <>
            <p className="sv-resume-ai-desc">Find thin or empty sections you may want to complete before applying.</p>
            <button type="button" className="sv-resume-ai-run" onClick={checkMissingSections} disabled={busy}>
              {busy ? <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Checking...</> : <><i className="bi bi-list-check" aria-hidden="true"></i> Check Sections</>}
            </button>
            {aiResult && <div className="sv-resume-ai-result"><p>{aiResult}</p></div>}
            {aiItems.length > 0 && (
              <ul className="sv-resume-ai-list">
                {aiItems.map((item) => <li key={item}><i className="bi bi-dot" aria-hidden="true"></i>{item}</li>)}
              </ul>
            )}
          </>
        )}

        {aiError && <div className="sv-resume-ai-error" role="alert"><i className="bi bi-exclamation-triangle" aria-hidden="true"></i> {aiError}</div>}
      </div>
    );
  };

  const filledSoft = (name) => (data.softSkills || []).find((item) => item && item.name === name);

  return (
    <div className="sv-resume-page">
      <div className="sv-resume-shell">
        <div className="sv-resume-top">
          <Link to="/studyverse" className="sv-back-link sv-resume-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-resume-brand"><i className="bi bi-person-badge" aria-hidden="true"></i> Career Lab</span>
        </div>

        <header className="sv-resume-header">
          <div className="sv-resume-header-main">
            <span className="sv-resume-eyebrow">RESUME STUDIO</span>
            <h1>Resume Builder</h1>
            <p>Write your resume section by section, let AI polish the wording, switch templates and export a crisp PDF.</p>
          </div>
          <div className="sv-resume-header-actions">
            <div className="sv-resume-progress-box">
              <div className="sv-resume-progress-label">
                <span>Resume strength</span>
                <strong>{completeness}%</strong>
              </div>
              <div className="sv-resume-progress-track">
                <div className="sv-resume-progress-fill" style={{ width: `${Math.min(100, completeness)}%` }}></div>
              </div>
              <small>{savedId ? `Editing saved resume #${savedId}` : 'Draft autosaved on this device'}</small>
            </div>
            <div className="sv-resume-header-buttons">
              <button type="button" className="sv-resume-btn is-ghost" onClick={resetResume} disabled={loading}>
                <i className="bi bi-plus-lg" aria-hidden="true"></i> New
              </button>
              <button type="button" className="sv-resume-btn is-ghost" onClick={() => setSavedOpen(true)}>
                <i className="bi bi-bookmark" aria-hidden="true"></i> Saved
                <span className="sv-resume-count">{savedResumes.length}</span>
              </button>
              <button type="button" className="sv-resume-btn is-soft" onClick={handleSave} disabled={loading}>
                {loading ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-save" aria-hidden="true"></i>}
                {savedId ? 'Update' : 'Save'}
              </button>
              <button type="button" className="sv-resume-btn is-primary" onClick={downloadResume} disabled={loading || downloading}>
                {downloading ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-file-earmark-pdf" aria-hidden="true"></i>}
                {downloading ? 'Preparing...' : 'Download PDF'}
              </button>
            </div>
          </div>
        </header>

        {error && (
          <div className="sv-alert sv-resume-alert" role="alert">
            <i className="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <div>
              <strong>Resume action failed</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="sv-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        )}

        <div className="sv-resume-view-toggle" role="tablist" aria-label="Mobile resume workspace view">
          <button type="button" className={mobileView === 'edit' ? 'is-active' : ''} onClick={() => setMobileView('edit')} role="tab" aria-selected={mobileView === 'edit'}>
            <i className="bi bi-pencil-square" aria-hidden="true"></i> Editor
          </button>
          <button type="button" className={mobileView === 'preview' ? 'is-active' : ''} onClick={() => setMobileView('preview')} role="tab" aria-selected={mobileView === 'preview'}>
            <i className="bi bi-eye" aria-hidden="true"></i> Live Preview
          </button>
        </div>

        <div className="sv-resume-workspace">
          <aside className="sv-resume-nav" aria-label="Resume sections">
            <div className="sv-resume-nav-title">Sections</div>
            {NAV_SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                className={`sv-resume-nav-item${activeSection === section.id ? ' is-active' : ''}`}
                onClick={() => setActiveSection(section.id)}
                aria-current={activeSection === section.id ? 'step' : undefined}
              >
                <span className="sv-resume-nav-icon"><i className={`bi ${section.icon}`} aria-hidden="true"></i></span>
                <span>{section.label}</span>
                <i className="bi bi-chevron-right sv-resume-nav-arrow" aria-hidden="true"></i>
              </button>
            ))}
            <div className="sv-resume-nav-tip">
              <i className="bi bi-lightbulb" aria-hidden="true"></i>
              <p>Use the <strong>AI</strong> buttons inside each section to write and polish content.</p>
            </div>
          </aside>

          <section className={`sv-resume-editor-col${mobileView === 'preview' ? ' is-mobile-hidden' : ''}`} aria-label="Resume editor">
            <div className="sv-resume-section-head">
              <div>
                <span className="sv-resume-step-counter">Section {activeIndex + 1} of {NAV_SECTIONS.length}</span>
                <h2>{NAV_SECTIONS[activeIndex]?.label}</h2>
              </div>
              <div className="sv-resume-section-nav">
                <button type="button" onClick={() => setActiveSection(NAV_SECTIONS[Math.max(0, activeIndex - 1)].id)} disabled={activeIndex <= 0} aria-label="Previous section">
                  <i className="bi bi-arrow-left" aria-hidden="true"></i>
                </button>
                <button type="button" onClick={() => setActiveSection(NAV_SECTIONS[Math.min(NAV_SECTIONS.length - 1, activeIndex + 1)].id)} disabled={activeIndex >= NAV_SECTIONS.length - 1} aria-label="Next section">
                  <i className="bi bi-arrow-right" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div className="sv-resume-editor-card">
              {renderAiPanel()}

              {activeSection === 'personal' && (
                <div className="sv-resume-form-grid">
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-fullname">Full name <span className="sv-required">*</span></label>
                    <input
                      id="resume-fullname"
                      className={`sv-resume-input${fieldErrors.fullName ? ' is-invalid' : ''}`}
                      value={data.personal.fullName}
                      onChange={(event) => updatePersonal('fullName', event.target.value)}
                      placeholder="e.g. John Doe"
                      autoComplete="name"
                    />
                    {fieldErrors.fullName && <span className="sv-field-error">{fieldErrors.fullName}</span>}
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-title">Professional title</label>
                    <input id="resume-title" className="sv-resume-input" value={data.personal.professionalTitle} onChange={(event) => updatePersonal('professionalTitle', event.target.value)} placeholder="e.g. Software Engineer" />
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-email">Email <span className="sv-required">*</span></label>
                    <input id="resume-email" type="email" className={`sv-resume-input${fieldErrors.email ? ' is-invalid' : ''}`} value={data.personal.email} onChange={(event) => updatePersonal('email', event.target.value)} placeholder="you@example.com" autoComplete="email" />
                    {fieldErrors.email && <span className="sv-field-error">{fieldErrors.email}</span>}
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-phone">Phone</label>
                    <input id="resume-phone" className="sv-resume-input" value={data.personal.phone} onChange={(event) => updatePersonal('phone', event.target.value)} placeholder="+91 98765 43210" autoComplete="tel" />
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-location">Location</label>
                    <input id="resume-location" className="sv-resume-input" value={data.personal.location} onChange={(event) => updatePersonal('location', event.target.value)} placeholder="City, State" />
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-linkedin">LinkedIn</label>
                    <input id="resume-linkedin" className="sv-resume-input" value={data.personal.linkedin} onChange={(event) => updatePersonal('linkedin', event.target.value)} placeholder="linkedin.com/in/username" />
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-github">GitHub</label>
                    <input id="resume-github" className="sv-resume-input" value={data.personal.github} onChange={(event) => updatePersonal('github', event.target.value)} placeholder="github.com/username" />
                  </div>
                  <div className="sv-resume-field col-12 col-md-6">
                    <label className="sv-resume-label" htmlFor="resume-portfolio">Portfolio</label>
                    <input id="resume-portfolio" className="sv-resume-input" value={data.personal.portfolio} onChange={(event) => updatePersonal('portfolio', event.target.value)} placeholder="yourportfolio.com" />
                  </div>
                </div>
              )}

              {activeSection === 'profile' && (
                <div className="sv-resume-stack">
                  <div className="sv-resume-field">
                    <div className="sv-resume-label-row">
                      <label className="sv-resume-label" htmlFor="resume-summary">Professional summary</label>
                      <div className="sv-resume-ai-btns">
                        <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('professional-summary')}><i className="bi bi-magic" aria-hidden="true"></i> AI Summary</button>
                        <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('improve', data.profile.professionalSummary)}><i className="bi bi-stars" aria-hidden="true"></i> Improve</button>
                      </div>
                    </div>
                    <textarea id="resume-summary" className="sv-resume-input sv-resume-textarea" rows={4} value={data.profile.professionalSummary} onChange={(event) => updateProfile('professionalSummary', event.target.value)} placeholder="Write 3–4 lines describing your strengths, focus areas and goals..." />
                  </div>
                  <div className="sv-resume-field">
                    <div className="sv-resume-label-row">
                      <label className="sv-resume-label" htmlFor="resume-objective">Career objective</label>
                      <div className="sv-resume-ai-btns">
                        <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('objective')}><i className="bi bi-magic" aria-hidden="true"></i> AI Objective</button>
                        <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('improve', data.profile.careerObjective)}><i className="bi bi-stars" aria-hidden="true"></i> Improve</button>
                      </div>
                    </div>
                    <textarea id="resume-objective" className="sv-resume-input sv-resume-textarea" rows={3} value={data.profile.careerObjective} onChange={(event) => updateProfile('careerObjective', event.target.value)} placeholder="Write a short career objective tailored to your target role..." />
                  </div>
                  <div className="sv-resume-ai-toolbar">
                    <button type="button" className="sv-resume-ai-tool" onClick={() => openAi('ats')}><i className="bi bi-shield-check" aria-hidden="true"></i> ATS Review</button>
                    <button type="button" className="sv-resume-ai-tool" onClick={() => openAi('missing-sections')}><i className="bi bi-list-check" aria-hidden="true"></i> Missing Sections</button>
                    <button type="button" className="sv-resume-ai-tool" onClick={() => openAi('grammar')}><i className="bi bi-spellcheck" aria-hidden="true"></i> Fix Grammar</button>
                  </div>
                </div>
              )}

              {activeSection === 'education' && (
                <div className="sv-resume-stack">
                  <div className="sv-resume-add-row">
                    <p className="sv-resume-helper">Add your college, school and higher secondary details. The first entry appears at the top of your resume.</p>
                    <button type="button" className="sv-resume-add-btn" onClick={() => addEntry('education', emptyEducation)}><i className="bi bi-plus-lg" aria-hidden="true"></i> Add Education</button>
                  </div>
                  {data.education.length === 0 && <div className="sv-resume-empty-note"><i className="bi bi-mortarboard" aria-hidden="true"></i> No education added yet.</div>}
                  {data.education.map((item, index) => (
                    <div className="sv-resume-entry" key={index}>
                      <div className="sv-resume-entry-head">
                        <span className="sv-resume-entry-index">Education {index + 1}</span>
                        <button type="button" className="sv-resume-remove" onClick={() => removeEntry('education', index)}><i className="bi bi-trash3" aria-hidden="true"></i> Remove</button>
                      </div>
                      <div className="row g-2">
                        <div className="col-12 col-md-4">
                          <label className="sv-resume-label">College / University</label>
                          <input className="sv-resume-input" value={item.college || ''} onChange={(event) => updateEntry('education', index, 'college', event.target.value)} placeholder="e.g. Anna University" />
                        </div>
                        <div className="col-12 col-md-4">
                          <label className="sv-resume-label">Degree</label>
                          <input className="sv-resume-input" value={item.degree || ''} onChange={(event) => updateEntry('education', index, 'degree', event.target.value)} placeholder="e.g. B.Tech" />
                        </div>
                        <div className="col-6 col-md-2">
                          <label className="sv-resume-label">Department</label>
                          <input className="sv-resume-input" value={item.department || ''} onChange={(event) => updateEntry('education', index, 'department', event.target.value)} placeholder="CSE" />
                        </div>
                        <div className="col-6 col-md-2">
                          <label className="sv-resume-label">Year</label>
                          <input className="sv-resume-input" value={item.year || ''} onChange={(event) => updateEntry('education', index, 'year', event.target.value)} placeholder="2026" />
                        </div>
                        <div className="col-6 col-md-3">
                          <label className="sv-resume-label">CGPA / %</label>
                          <input className="sv-resume-input" value={item.cgpa || ''} onChange={(event) => updateEntry('education', index, 'cgpa', event.target.value)} placeholder="8.5" />
                        </div>
                        <div className="col-6 col-md-4">
                          <label className="sv-resume-label">School name</label>
                          <input className="sv-resume-input" value={item.schoolName || ''} onChange={(event) => updateEntry('education', index, 'schoolName', event.target.value)} placeholder="e.g. St. John's School" />
                        </div>
                        <div className="col-12 col-md-5">
                          <label className="sv-resume-label">Higher secondary details</label>
                          <input className="sv-resume-input" value={item.higherSecondaryDetails || ''} onChange={(event) => updateEntry('education', index, 'higherSecondaryDetails', event.target.value)} placeholder="12th Grade Details" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeSection === 'skills' && (
                <div className="sv-resume-stack">
                  <div className="sv-resume-add-row">
                    <p className="sv-resume-helper">Tap a skill to add or remove it. Your selections appear in the skills section of the resume.</p>
                    <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('suggest-skills')}><i className="bi bi-magic" aria-hidden="true"></i> Suggest Skills</button>
                  </div>
                  {SKILL_GROUPS.map(({ group, label, skills }) => (
                    <div className="sv-resume-skill-group" key={group}>
                      <div className="sv-resume-skill-head">
                        <span className="sv-resume-skill-label">{label}</span>
                        <span className="sv-resume-skill-count">{(data.skills[group] || []).length} selected</span>
                      </div>
                      <div className="sv-resume-skill-chips">
                        {[...new Set([...skills, ...(data.skills[group] || [])])].map((skill) => {
                          const selected = (data.skills[group] || []).includes(skill);
                          return (
                            <button
                              key={skill}
                              type="button"
                              className={`sv-resume-skill-chip${selected ? ' is-selected' : ''}`}
                              onClick={() => toggleSkill(group, skill)}
                              aria-pressed={selected}
                            >
                              {selected && <i className="bi bi-check2" aria-hidden="true"></i>} {skill}
                            </button>
                          );
                        })}
                      </div>
                      {group === 'otherTechnicalSkills' && (
                        <div className="sv-resume-custom-skill">
                          <input
                            className="sv-resume-input"
                            value={customSkill}
                            onChange={(event) => setCustomSkill(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                addCustomSkill();
                              }
                            }}
                            placeholder="Add a custom skill..."
                          />
                          <button type="button" className="sv-resume-add-btn" onClick={addCustomSkill} disabled={!customSkill.trim()}>
                            <i className="bi bi-plus-lg" aria-hidden="true"></i> Add
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {activeSection === 'projects' && (
                <div className="sv-resume-stack">
                  <div className="sv-resume-add-row">
                    <p className="sv-resume-helper">List your best projects with the tools used, a short description and a link.</p>
                    <div className="sv-resume-add-actions">
                      <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('improve-projects')}><i className="bi bi-magic" aria-hidden="true"></i> Improve Projects</button>
                      <button type="button" className="sv-resume-add-btn" onClick={() => addEntry('projects', emptyProject)}><i className="bi bi-plus-lg" aria-hidden="true"></i> Add Project</button>
                    </div>
                  </div>
                  {data.projects.length === 0 && <div className="sv-resume-empty-note"><i className="bi bi-folder2-open" aria-hidden="true"></i> No projects added yet.</div>}
                  {data.projects.map((item, index) => renderFieldEntry('projects', index, [
                    { name: 'title', label: 'Project name', col: 4, placeholder: 'e.g. E-commerce Platform' },
                    { name: 'technologies', label: 'Technologies used', col: 4, placeholder: 'e.g. React, Node.js' },
                    { name: 'link', label: 'Project link', col: 4, placeholder: 'e.g. github.com/...' },
                    { name: 'description', label: 'Description', col: 12, multiline: true, rows: 3, placeholder: 'What it does, your role and the outcome...' },
                  ], 'Project'))}
                </div>
              )}

              {activeSection === 'experience' && (
                <div className="sv-resume-stack">
                  <div className="sv-resume-add-row">
                    <p className="sv-resume-helper">Add internships, part-time roles or freelance work you want to highlight.</p>
                    <div className="sv-resume-add-actions">
                      <button type="button" className="sv-resume-ai-btn" onClick={() => openAi('grammar')}><i className="bi bi-spellcheck" aria-hidden="true"></i> Fix Grammar</button>
                      <button type="button" className="sv-resume-add-btn" onClick={() => addEntry('experiences', emptyExperience)}><i className="bi bi-plus-lg" aria-hidden="true"></i> Add Experience</button>
                    </div>
                  </div>
                  {data.experiences.length === 0 && <div className="sv-resume-empty-note"><i className="bi bi-briefcase" aria-hidden="true"></i> No experience added yet.</div>}
                  {data.experiences.map((item, index) => renderFieldEntry('experiences', index, [
                    { name: 'company', label: 'Company name', col: 4, placeholder: 'e.g. Tech Corp' },
                    { name: 'role', label: 'Role', col: 4, placeholder: 'e.g. Software Engineer Intern' },
                    { name: 'duration', label: 'Duration', col: 4, placeholder: 'e.g. Jun 2025 – Aug 2025' },
                    { name: 'description', label: 'Work description', col: 12, multiline: true, rows: 3, placeholder: 'Describe your responsibilities and impact...' },
                  ], 'Experience'))}
                </div>
              )}

              {activeSection === 'extras' && (
                <div className="sv-resume-stack">
                  <div className="sv-resume-subsection">
                    <div className="sv-resume-add-row">
                      <span className="sv-resume-subtitle"><i className="bi bi-easel" aria-hidden="true"></i> Workshops &amp; Hackathons</span>
                      <button type="button" className="sv-resume-add-btn" onClick={() => addEntry('workshops', emptyWorkshop)}><i className="bi bi-plus-lg" aria-hidden="true"></i> Add Event</button>
                    </div>
                    {data.workshops.map((item, index) => renderFieldEntry('workshops', index, [
                      { name: 'eventName', label: 'Event name', col: 6, placeholder: 'e.g. Hackathon 2026' },
                      { name: 'organizer', label: 'Organizer', col: 6, placeholder: 'e.g. IEEE' },
                      { name: 'participationDetails', label: 'Participation', col: 6, placeholder: 'e.g. Participant' },
                      { name: 'achievements', label: 'Achievements', col: 6, placeholder: 'e.g. Winner' },
                    ], 'Event'))}
                  </div>

                  <div className="sv-resume-subsection">
                    <div className="sv-resume-add-row">
                      <span className="sv-resume-subtitle"><i className="bi bi-award" aria-hidden="true"></i> Awards &amp; Certifications</span>
                      <button type="button" className="sv-resume-add-btn" onClick={() => addEntry('awards', emptyAward)}><i className="bi bi-plus-lg" aria-hidden="true"></i> Add Certificate</button>
                    </div>
                    {data.awards.map((item, index) => renderFieldEntry('awards', index, [
                      { name: 'certificateName', label: 'Certificate / award', col: 6, placeholder: 'e.g. AWS Cloud Practitioner' },
                      { name: 'organization', label: 'Organization', col: 4, placeholder: 'e.g. Amazon' },
                      { name: 'year', label: 'Year', col: 2, placeholder: '2026' },
                    ], 'Award'))}
                  </div>

                  <div className="sv-resume-subsection">
                    <div className="sv-resume-add-row">
                      <span className="sv-resume-subtitle"><i className="bi bi-people" aria-hidden="true"></i> Soft Skills</span>
                    </div>
                    <div className="sv-resume-soft-grid">
                      {SOFT_SKILLS.map((skill) => (
                        <div className="sv-resume-field" key={skill}>
                          <label className="sv-resume-label">{skill}</label>
                          <select
                            className="sv-resume-input sv-resume-select"
                            value={filledSoft(skill)?.level || ''}
                            onChange={(event) => setSoftSkill(skill, event.target.value)}
                          >
                            <option value="">Select level</option>
                            {SOFT_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className={`sv-resume-preview-col${mobileView === 'edit' ? ' is-mobile-hidden' : ''}`} aria-label="Live resume preview">
            <div className="sv-resume-preview-head">
              <div>
                <span className="sv-resume-step-counter">LIVE PREVIEW</span>
                <h2>{TEMPLATES.find((item) => item.id === template)?.name || 'Resume'}</h2>
              </div>
              <div className="sv-resume-preview-controls">
                <label htmlFor="sv-resume-font">Font</label>
                <select id="sv-resume-font" className="sv-resume-preview-select" value={fontFamily} onChange={(event) => setFontFamily(event.target.value)}>
                  {FONT_OPTIONS.map((font) => <option key={font} value={font}>{font}</option>)}
                </select>
                <label htmlFor="sv-resume-size">Size</label>
                <select id="sv-resume-size" className="sv-resume-preview-select" value={fontSize} onChange={(event) => setFontSize(parseInt(event.target.value, 10))}>
                  {[9, 10, 11, 12, 13, 14, 16, 18].map((size) => <option key={size} value={size}>{size}px</option>)}
                </select>
              </div>
            </div>

            <div className="sv-resume-template-strip" role="group" aria-label="Resume templates">
              {TEMPLATES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`sv-resume-template-card${template === item.id ? ' is-selected' : ''}`}
                  onClick={() => setTemplate(item.id)}
                  aria-pressed={template === item.id}
                >
                  <span className={`sv-resume-thumb is-${item.id}`} aria-hidden="true">
                    <i></i><i></i><i></i><i></i>
                  </span>
                  <span className="sv-resume-template-copy">
                    <strong>{item.name}</strong>
                    <small>{item.tagline}</small>
                  </span>
                  <em>{item.badge}</em>
                </button>
              ))}
            </div>

            <div className="sv-resume-preview-viewport" ref={previewViewportRef}>
              <div
                className="sv-resume-scale-wrap"
                ref={scaleWrapRef}
                style={{ zoom: previewScale }}
              >
                <div className="sv-resume-doc sv-resume-doc-shell" ref={pdfRef} style={{ width: 794 }}>
                  <ResumeTemplatePreview data={data} template={template} fontFamily={fontFamily} fontSize={fontSize} />
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="sv-resume-notices" aria-live="polite">
          {notices.map((notice) => (
            <div key={notice.id} className={`sv-resume-notice is-${notice.type}`}>
              <i className={`bi ${notice.type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill'}`} aria-hidden="true"></i>
              {notice.text}
            </div>
          ))}
        </div>

        {savedOpen && (
          <div className="sv-resume-drawer-backdrop" onClick={() => setSavedOpen(false)}>
            <aside className="sv-resume-drawer" onClick={(event) => event.stopPropagation()} aria-label="Saved resumes">
              <div className="sv-resume-drawer-head">
                <div>
                  <span className="sv-resume-step-counter">LIBRARY</span>
                  <h2>Saved resumes</h2>
                </div>
                <button type="button" className="sv-resume-ai-close" onClick={() => setSavedOpen(false)} aria-label="Close saved resumes">
                  <i className="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>
              <div className="sv-resume-drawer-actions">
                <button type="button" className="sv-resume-add-btn" onClick={refreshSavedResumes} disabled={fetchingResumes}>
                  <i className="bi bi-arrow-clockwise" aria-hidden="true"></i> Refresh
                </button>
                <button type="button" className="sv-resume-btn is-ghost" onClick={resetResume}>
                  <i className="bi bi-plus-lg" aria-hidden="true"></i> New resume
                </button>
              </div>
              {savedError && <div className="sv-resume-ai-error"><i className="bi bi-exclamation-triangle" aria-hidden="true"></i> {savedError}</div>}
              {fetchingResumes && savedResumes.length === 0 ? (
                <div className="sv-resume-drawer-empty"><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Loading saved resumes...</div>
              ) : savedResumes.length === 0 ? (
                <div className="sv-resume-drawer-empty">
                  <i className="bi bi-bookmark" aria-hidden="true"></i>
                  <p>No saved resumes yet. Fill in your details and hit <strong>Save</strong> to keep a copy here.</p>
                </div>
              ) : (
                <ul className="sv-resume-saved-list">
                  {savedResumes.map((resume) => (
                    <li key={resume.id} className={savedId === resume.id ? 'is-current' : ''}>
                      <button type="button" className="sv-resume-saved-item" onClick={() => loadSaved(resume)}>
                        <span className="sv-resume-saved-icon"><i className="bi bi-file-earmark-person" aria-hidden="true"></i></span>
                        <span className="sv-resume-saved-copy">
                          <strong>{resume.title}</strong>
                          <small>{TEMPLATES.find((item) => item.id === resume.template)?.name || resume.template}</small>
                        </span>
                      </button>
                      <button type="button" className="sv-resume-saved-delete" onClick={(event) => deleteSaved(resume, event)} aria-label={`Delete saved resume ${resume.title}`}>
                        <i className="bi bi-trash3" aria-hidden="true"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

export default ResumeBuilder;
