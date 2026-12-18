import React from 'react';
import { Link } from 'react-router-dom';

export const getApiError = (err) => err.response?.data?.error || 'Something went wrong';

export function LoadingSpinner({ small = false }) {
  return (
    <div className={small ? 'spinner-border spinner-border-sm me-2' : 'spinner-border me-3'} style={{ width: small ? undefined : 48, height: small ? undefined : 48, color: '#4F46E5' }} role="status">
      <span className="visually-hidden">Loading...</span>
    </div>
  );
}

function StudyVersePage({ emoji, icon, title, description, children }) {
  return (
    <div className="min-vh-100 py-4" style={{ background: '#f0f2f5' }}>
      <div className="container">
        <div className="d-flex justify-content-between align-items-center mb-3 gap-2 flex-wrap">
          <Link to="/studyverse" style={{ textDecoration: 'none', color: '#4F46E5', fontSize: 13, fontWeight: 600 }}>
            <i className="bi bi-arrow-left me-1"></i>Back to StudyVerse
          </Link>
          <span className="badge gradient-badge" style={{ fontSize: 11 }}>
            <i className="bi bi-stars me-1"></i>AI Powered
          </span>
        </div>

        <div className="card sv-page-header-card mb-4">
          <div className="sv-page-gradient p-4 text-white">
            <div className="d-flex align-items-center gap-3 flex-wrap">
              <div className="sv-page-icon">
                {icon ? <i className={`bi ${icon}`} style={{ fontSize: 22 }}></i> : <span style={{ fontSize: 24 }}>{emoji}</span>}
              </div>
              <div>
                <h3 className="fw-bold mb-1" style={{ fontSize: 22 }}>{emoji} {title}</h3>
                <p className="mb-0" style={{ fontSize: 13, opacity: 0.9 }}>{description}</p>
              </div>
            </div>
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}

export default StudyVersePage;
