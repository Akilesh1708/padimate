import React, { useState } from 'react';
import { getUser } from '../services/auth';

const PREFS_KEY = 'padimate_prefs';

const loadPrefs = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      difficulty: ['easy', 'medium', 'hard'].includes(stored.difficulty) ? stored.difficulty : 'medium',
      style: ['english', 'tamil', 'both'].includes(stored.style) ? stored.style : 'both',
    };
  } catch {
    return { difficulty: 'medium', style: 'both' };
  }
};

function Settings() {
  const user = getUser();
  const [prefs, setPrefs] = useState(loadPrefs);
  const [saved, setSaved] = useState(false);

  const updatePref = (key, value) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    setSaved(true);
  };

  return (
    <div className="min-vh-100 py-4" style={{ background: '#f0f2f5' }}>
      <div className="container">
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none', overflow: 'hidden' }}>
          <div className="sv-page-gradient p-4 text-white">
            <div className="d-flex align-items-center gap-3 flex-wrap">
              <div className="sv-page-icon"><i className="bi bi-gear" style={{ fontSize: 22 }}></i></div>
              <div>
                <h4 className="fw-bold mb-1" style={{ fontSize: 21 }}>⚙️ Settings</h4>
                <p className="mb-0" style={{ fontSize: 13, opacity: 0.9 }}>Manage your account details and study preferences</p>
              </div>
            </div>
          </div>
        </div>

        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <h5 className="fw-bold mb-4" style={{ fontSize: 15 }}><i className="bi bi-person-circle me-2" style={{ color: '#4F46E5' }}></i>Account</h5>
                <div className="d-flex align-items-center gap-3 mb-4">
                  <div className="sv-tool-icon" style={{ borderRadius: '50%', width: 52, height: 52, fontSize: 20 }}>
                    {(user?.name || user?.username || 'U')[0].toUpperCase()}
                  </div>
                  <div>
                    <div className="fw-bold" style={{ fontSize: 15 }}>{user?.name || user?.username || 'Student'}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{user?.email || 'No email available'}</div>
                  </div>
                </div>
                <div className="border-top pt-3">
                  <div className="d-flex justify-content-between mb-2" style={{ fontSize: 13 }}>
                    <span style={{ color: '#9ca3af' }}>Username</span>
                    <span className="fw-semibold">{user?.username || '—'}</span>
                  </div>
                  <div className="d-flex justify-content-between mb-2" style={{ fontSize: 13 }}>
                    <span style={{ color: '#9ca3af' }}>Role</span>
                    <span className="badge gradient-badge" style={{ fontSize: 11 }}>{user?.role || 'student'}</span>
                  </div>
                  <div className="d-flex justify-content-between" style={{ fontSize: 13 }}>
                    <span style={{ color: '#9ca3af' }}>Account ID</span>
                    <span className="fw-semibold">{user?.id ?? '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
                  <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-sliders me-2" style={{ color: '#4F46E5' }}></i>Study preferences</h5>
                  {saved && <span className="badge" style={{ background: 'rgba(16,185,129,0.1)', color: '#10B981', fontSize: 11 }}><i className="bi bi-check-circle me-1"></i>Saved</span>}
                </div>
                <p className="mb-4" style={{ fontSize: 13, color: '#6b7280' }}>These preferences are stored on this device and applied automatically where supported.</p>
                <div className="mb-4">
                  <label className="form-label fw-semibold">Default quiz difficulty</label>
                  <select className="form-select" value={prefs.difficulty} onChange={(e) => updatePref('difficulty', e.target.value)}>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                  <div className="mt-2" style={{ fontSize: 12, color: '#9ca3af' }}>Preferred level for generated practice questions.</div>
                </div>
                <div>
                  <label className="form-label fw-semibold">Default explanation style</label>
                  <select className="form-select" value={prefs.style} onChange={(e) => updatePref('style', e.target.value)}>
                    <option value="english">English</option>
                    <option value="tamil">Tamil / Thanglish</option>
                    <option value="both">Both</option>
                  </select>
                  <div className="mt-2" style={{ fontSize: 12, color: '#9ca3af' }}>Used by the Code Explainer and other explanation tools.</div>
                </div>
                <div className="mt-4 p-3 rounded-3" style={{ background: 'linear-gradient(135deg, rgba(79,70,229,0.05), rgba(124,58,237,0.05))', border: '1px solid rgba(79,70,229,0.15)' }}>
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <i className="bi bi-shield-check" style={{ color: '#4F46E5' }}></i>
                    <span className="fw-semibold" style={{ fontSize: 13 }}>Saved locally</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>Your choices are saved instantly under <code>padimate_prefs</code>.</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Settings;
