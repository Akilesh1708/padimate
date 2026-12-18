import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { studentAPI } from '../services/api';
import { getUser } from '../services/auth';

const asList = (value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value);
  if (value === null || value === undefined || value === '') return [];
  return [value];
};

const labelOf = (item) => {
  if (item && typeof item === 'object') {
    return item.title || item.name || item.topic || item.label || item.resource || JSON.stringify(item);
  }
  return String(item);
};

function Recommendations() {
  const user = getUser();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!user?.id) { setLoading(false); return; }
      try {
        const res = await studentAPI.getRecommendations(user.id);
        if (mounted) setData(res.data);
      } catch (err) {
        if (!mounted) return;
        const message = err.response?.data?.error || 'Something went wrong';
        setError(err.response?.status === 400 || /quiz/i.test(message) ? "Take a quiz first — we'll build your recommendations from your results." : message);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [user?.id]);

  const topicBadge = (items, background, color) => (
    <div className="d-flex flex-wrap gap-2">
      {items.length === 0 ? <span style={{ fontSize: 13, color: '#9ca3af' }}>Not enough data yet</span> : items.map((item, i) => (
        <span className="badge" key={i} style={{ background, color, fontSize: 12 }}>{labelOf(item)}</span>
      ))}
    </div>
  );

  return (
    <div className="min-vh-100 py-4" style={{ background: '#f0f2f5' }}>
      <div className="container">
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none', overflow: 'hidden' }}>
          <div className="sv-page-gradient p-4 text-white">
            <div className="d-flex align-items-center gap-3 flex-wrap">
              <div className="sv-page-icon"><i className="bi bi-stars" style={{ fontSize: 22 }}></i></div>
              <div>
                <h4 className="fw-bold mb-1" style={{ fontSize: 21 }}>🎯 Recommendations</h4>
                <p className="mb-0" style={{ fontSize: 13, opacity: 0.9 }}>Personalised learning suggestions based on your quiz performance</p>
              </div>
            </div>
          </div>
        </div>

        {loading && (
          <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
            <div className="spinner-border" style={{ width: 44, height: 44, color: '#4F46E5' }} role="status"><span className="visually-hidden">Loading...</span></div>
          </div>
        )}

        {!loading && error && (
          <div className="card mb-4" style={{ borderRadius: 16, border: '1px solid rgba(245,158,11,0.25)' }}>
            <div className="card-body p-4 text-center">
              <div style={{ fontSize: 34 }}>📝</div>
              <h5 className="fw-bold mt-3 mb-2" style={{ fontSize: 16 }}>Ready when you are</h5>
              <p className="mb-3" style={{ fontSize: 13, color: '#6b7280' }}>{error}</p>
              <Link to="/quizzes" className="btn btn-primary" style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                <i className="bi bi-pencil-square me-1"></i>Browse Quizzes
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4 text-center">
                    <div className="sv-tool-icon mx-auto mb-3"><i className="bi bi-mortarboard" style={{ fontSize: 21 }}></i></div>
                    <div style={{ fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.6 }}>Learning level</div>
                    <div className="fw-bold mt-1" style={{ fontSize: 22, color: '#4F46E5' }}>{data.learning_level || data.level || 'N/A'}</div>
                  </div>
                </div>
              </div>
              <div className="col-md-4">
                <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h6 className="fw-bold mb-3" style={{ fontSize: 13, color: '#EF4444' }}><i className="bi bi-exclamation-circle me-2"></i>Weak topics</h6>
                    {topicBadge(asList(data.weak_topics), 'rgba(239,68,68,0.1)', '#DC2626')}
                  </div>
                </div>
              </div>
              <div className="col-md-4">
                <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h6 className="fw-bold mb-3" style={{ fontSize: 13, color: '#10B981' }}><i className="bi bi-check-circle me-2"></i>Strong topics</h6>
                    {topicBadge(asList(data.strong_topics), 'rgba(16,185,129,0.1)', '#047857')}
                  </div>
                </div>
              </div>
            </div>

            {asList(data.recommendations).length > 0 && (
              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-lightbulb me-2" style={{ color: '#F59E0B' }}></i>What to focus on next</h5>
                  <ul className="mb-0 ps-3" style={{ fontSize: 13, lineHeight: 2 }}>
                    {asList(data.recommendations).map((item, i) => <li key={i}>{labelOf(item)}</li>)}
                  </ul>
                </div>
              </div>
            )}

            {asList(data.resources).length > 0 && (
              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-collection me-2" style={{ color: '#4F46E5' }}></i>Resources</h5>
                  {asList(data.resources).map((item, i) => {
                    if (item && typeof item === 'object' && (item.url || item.link)) {
                      const url = item.url || item.link;
                      return (
                        <a key={i} href={url} target="_blank" rel="noreferrer"
                          className="d-flex align-items-center gap-2 mb-2 text-decoration-none" style={{ fontSize: 13, color: '#4F46E5' }}>
                          <i className="bi bi-link-45deg"></i>{labelOf(item)}
                        </a>
                      );
                    }
                    return <div key={i} className="mb-2" style={{ fontSize: 13, color: '#4b5563' }}><i className="bi bi-bookmark me-2" style={{ color: '#7C3AED' }}></i>{labelOf(item)}</div>;
                  })}
                </div>
              </div>
            )}
          </>
        )}

        <Link to="/videos" className="sv-video-card text-decoration-none d-block p-4">
          <div className="d-flex align-items-center gap-3 flex-wrap">
            <div className="sv-page-icon" style={{ background: 'rgba(255,255,255,0.2)' }}><i className="bi bi-youtube" style={{ fontSize: 24 }}></i></div>
            <div className="flex-grow-1">
              <h5 className="fw-bold mb-1" style={{ fontSize: 17 }}>📺 Study Videos</h5>
              <p className="mb-0" style={{ fontSize: 13, opacity: 0.9 }}>Watch curated video lessons for your weak topics and learn at your own pace.</p>
            </div>
            <span className="btn btn-light btn-sm fw-semibold" style={{ borderRadius: 9, fontSize: 12, color: '#4F46E5' }}>
              Watch now <i className="bi bi-arrow-right ms-1"></i>
            </span>
          </div>
        </Link>
      </div>
    </div>
  );
}

export default Recommendations;
