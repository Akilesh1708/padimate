import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

function renderEntries(entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (list.length === 0) return <p className="mb-0" style={{ fontSize: 13, color: '#9ca3af' }}>Nothing planned here yet.</p>;
  return (
    <ul className="mb-0 ps-3" style={{ fontSize: 13, lineHeight: 1.9 }}>
      {list.map((entry, i) => {
        if (entry && typeof entry === 'object') {
          const label = entry.title || entry.subject || entry.task || entry.topic || entry.name || JSON.stringify(entry);
          const detail = entry.time || entry.duration || entry.hours || entry.description || entry.notes;
          return <li key={i}><strong>{label}</strong>{detail ? <span style={{ color: '#6b7280' }}> — {detail}</span> : null}</li>;
        }
        return <li key={i}>{String(entry)}</li>;
      })}
    </ul>
  );
}

function StudyPlanner() {
  const [subjects, setSubjects] = useState('');
  const [hours, setHours] = useState(2);
  const [examDates, setExamDates] = useState('');
  const [plan, setPlan] = useState(null);
  const [saved, setSaved] = useState(false);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [quizError, setQuizError] = useState(false);

  const loadPlans = async () => {
    try {
      const res = await studyverseAPI.listPlans();
      setPlans(res.data.plans || []);
    } catch { /* keep the page usable if history cannot load */ }
  };

  useEffect(() => { loadPlans(); }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!subjects.trim()) { setError('Please enter your subjects.'); return; }
    setLoading(true);
    setError('');
    setQuizError(false);
    try {
      const res = await studyverseAPI.planner({ subjects, hours_per_day: Number(hours), exam_dates: examDates });
      setPlan(res.data.plan || {});
      setSaved(!!res.data.saved);
      if (res.data.saved) loadPlans();
    } catch (err) {
      const message = getApiError(err);
      setError(message);
      setQuizError(err.response?.status === 400 || /quiz/i.test(message));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!plan) return;
    setSaving(true);
    setError('');
    try {
      await studyverseAPI.savePlan({ title: `${subjects.trim() || 'My'} Study Plan`, plan });
      setSaved(true);
      loadPlans();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await studyverseAPI.deletePlan(id);
      setPlans((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(getApiError(err));
    }
  };

  return (
    <StudyVersePage emoji="📚" icon="bi-calendar2-week" title="Study Planner"
      description="Generate a personalised daily and weekly study schedule around your goals and exam dates.">
      <form onSubmit={handleGenerate}>
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-5">
                <label className="form-label fw-semibold">Subjects / topics</label>
                <input className="form-control" value={subjects} onChange={(e) => setSubjects(e.target.value)}
                  placeholder="e.g. Maths, Physics, Chemistry" disabled={loading} />
              </div>
              <div className="col-md-2">
                <label className="form-label fw-semibold">Hours / day</label>
                <input type="number" min="1" max="24" className="form-control" value={hours} onChange={(e) => setHours(e.target.value)} disabled={loading} />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Exam date(s)</label>
                <input className="form-control" value={examDates} onChange={(e) => setExamDates(e.target.value)}
                  placeholder="e.g. 2026-12-15" disabled={loading} />
              </div>
              <div className="col-md-2 d-grid">
                <button type="submit" className="btn btn-primary" disabled={loading || !subjects.trim()}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                  {loading ? <><LoadingSpinner small />Wait</> : <><i className="bi bi-calendar-plus me-1"></i>Generate</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>

      {error && (
        <div className="alert alert-warning py-3" style={{ fontSize: 13 }}>
          <i className="bi bi-exclamation-triangle me-2"></i>{error}
          {quizError && <span className="d-block mt-1">Take a quiz first so your plan can be personalised. <Link to="/quizzes" style={{ fontWeight: 600 }}>Browse quizzes →</Link></span>}
        </div>
      )}

      {loading && <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}><LoadingSpinner /></div>}

      {plan && !loading && (
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
              <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-calendar2-week me-2" style={{ color: '#4F46E5' }}></i>Your Study Plan</h5>
              <div className="d-flex align-items-center gap-2">
                {saved && <span className="badge" style={{ background: 'rgba(16,185,129,0.1)', color: '#10B981', fontSize: 11 }}><i className="bi bi-check-circle me-1"></i>Saved</span>}
                <button className="btn btn-sm" onClick={handleSave} disabled={saving || saved}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', borderRadius: 8, fontSize: 12 }}>
                  {saving ? <><LoadingSpinner small />Saving</> : <><i className="bi bi-bookmark-plus me-1"></i>Save Plan</>}
                </button>
              </div>
            </div>
            <div className="row g-3">
              <div className="col-md-6">
                <div className="p-3 rounded-3 h-100" style={{ background: 'rgba(79,70,229,0.04)', border: '1px solid rgba(79,70,229,0.15)' }}>
                  <h6 className="fw-bold mb-3" style={{ fontSize: 13, color: '#4F46E5' }}><i className="bi bi-sun me-2"></i>Daily Schedule</h6>
                  {renderEntries(plan.daily)}
                </div>
              </div>
              <div className="col-md-6">
                <div className="p-3 rounded-3 h-100" style={{ background: 'rgba(124,58,237,0.04)', border: '1px solid rgba(124,58,237,0.15)' }}>
                  <h6 className="fw-bold mb-3" style={{ fontSize: 13, color: '#7C3AED' }}><i className="bi bi-calendar-week me-2"></i>Weekly Schedule</h6>
                  {renderEntries(plan.weekly)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card" style={{ borderRadius: 16, border: 'none' }}>
        <div className="card-body p-4">
          <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-archive me-2" style={{ color: '#4F46E5' }}></i>Saved Plans</h5>
          {plans.length === 0 ? (
            <p className="mb-0 text-center py-3" style={{ color: '#9ca3af', fontSize: 13 }}>No saved plans yet.</p>
          ) : (
            <div className="list-group list-group-flush">
              {plans.map((item) => (
                <div className="list-group-item d-flex justify-content-between align-items-center gap-2 px-0" key={item.id} style={{ borderColor: '#eef0f6' }}>
                  <div>
                    <div className="fw-semibold" style={{ fontSize: 13 }}>{item.title || 'Study Plan'}</div>
                    <div style={{ fontSize: 11, color: '#9ca3af' }}>{item.created_at ? new Date(item.created_at).toLocaleString() : 'Saved plan'}</div>
                  </div>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(item.id)}
                    style={{ borderRadius: 8, fontSize: 12 }}>
                    <i className="bi bi-trash"></i>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </StudyVersePage>
  );
}

export default StudyPlanner;
