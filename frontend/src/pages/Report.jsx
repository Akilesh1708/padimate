import React, { useState, useEffect } from 'react';
import { studentAPI, reportAPI } from '../services/api';
import { getUser } from '../services/auth';

function Report() {
  const user = getUser();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    loadData();
    // Depend on primitive id: getUser() returns a new object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const loadData = async () => {
    try {
      const [dashRes, progressRes, levelRes] = await Promise.all([
        studentAPI.getDashboard(user.id),
        studentAPI.getProgress(user.id),
        studentAPI.getLevel(user.id),
      ]);
      setData({ dashboard: dashRes.data, progress: progressRes.data, level: levelRes.data });
    } catch (err) {
      console.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    setDownloading(true);
    const link = document.createElement('a');
    link.href = reportAPI.download(user.id);
    link.download = `learning_report_${user.id}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => setDownloading(false), 3000);
  };

  if (loading) return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: '#f0f2f5' }}>
      <div className="spinner-border" style={{ width: 48, height: 48, color: '#4F46E5' }} role="status">
        <span className="visually-hidden">Loading...</span>
      </div>
    </div>
  );
  if (!data) return <div className="text-center p-5">Please login again</div>;

  const levelColor = data.level?.level === 'Advanced' ? '#10B981' : data.level?.level === 'Intermediate' ? '#F59E0B' : data.level?.level === 'Beginner' ? '#EF4444' : '#9ca3af';
  // Full history incl. disqualified attempts; progress (valid only) drives
  // averages/trend above, so malpractice marks never affect calculations.
  const history = data.progress.assessment_history || data.progress.progress || [];
  const totalScore = data.dashboard.stats.average_score || 0;
  const trend = data.progress.progress.length > 1
    ? data.progress.progress[data.progress.progress.length - 1].score - data.progress.progress[0].score
    : 0;

  return (
    <div className="min-vh-100" style={{ background: '#f0f2f5' }}>
      <div className="container py-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
          <div className="d-flex align-items-center gap-3">
            <div style={{ width: 48, height: 48, borderRadius: 14, background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
              <i className="bi bi-file-text text-white" style={{ fontSize: 22 }}></i>
            </div>
            <div>
              <h4 className="fw-bold mb-0" style={{ fontSize: 20 }}>Performance Report</h4>
              <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>View and download your learning report</p>
            </div>
          </div>
          <button className="btn" onClick={handleDownload} disabled={downloading}
            style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13 }}>
            <i className="bi bi-download me-1"></i>{downloading ? 'Downloading...' : 'Download PDF'}
          </button>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-md-3 col-6">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body text-center p-3">
                <div style={{ fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>Average Score</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: totalScore >= 70 ? '#10B981' : totalScore >= 40 ? '#F59E0B' : '#EF4444' }}>{totalScore.toFixed(1)}%</div>
                <div style={{ fontSize: 12, color: trend >= 0 ? '#10B981' : '#EF4444' }}>
                  <i className={`bi bi-arrow-${trend >= 0 ? 'up' : 'down'}`}></i> {Math.abs(trend).toFixed(1)}% {trend >= 0 ? 'increase' : 'decrease'}
                </div>
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body text-center p-3">
                <div style={{ fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>Quizzes Taken</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#4F46E5' }}>{data.dashboard.stats.total_quizzes}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Total attempts</div>
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body text-center p-3">
                <div style={{ fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>Learning Level</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: levelColor }}>{data.level?.level || 'N/A'}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Current assessment</div>
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body text-center p-3">
                <div style={{ fontSize: 11, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 }}>Learning Speed</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#3B82F6' }}>{(data.dashboard.stats.learning_speed || 0).toFixed(1)}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>Speed index</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-person me-2" style={{ color: '#4F46E5' }}></i>Student Information</h5>
            <div className="row">
              <div className="col-md-3 mb-2">
                <div style={{ fontSize: 12, color: '#9ca3af' }}>Name</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{user?.name}</div>
              </div>
              <div className="col-md-3 mb-2">
                <div style={{ fontSize: 12, color: '#9ca3af' }}>Email</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{user?.email}</div>
              </div>
              <div className="col-md-3 mb-2">
                <div style={{ fontSize: 12, color: '#9ca3af' }}>Learning Level</div>
                <span className="badge" style={{ background: `${levelColor}15`, color: levelColor, fontSize: 12, marginTop: 2 }}>{data.level?.level || 'N/A'}</span>
              </div>
              <div className="col-md-3 mb-2">
                <div style={{ fontSize: 12, color: '#9ca3af' }}>Total Quizzes</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{data.dashboard.stats.total_quizzes}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-header bg-transparent border-0 pt-4 px-4">
            <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-table me-2" style={{ color: '#4F46E5' }}></i>Performance Summary</h5>
          </div>
          <div className="card-body p-4">
            {history.length === 0 ? (
              <p className="text-center py-3" style={{ color: '#9ca3af' }}>No quiz data available yet.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Quiz</th>
                      <th>Status</th>
                      <th>Score</th>
                      <th>Correct</th>
                      <th>Incorrect</th>
                      <th>Accuracy</th>
                      <th>Time</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((p, i) => {
                      const disqualified = p.is_malpractice || p.status === 'MALPRACTICE' || p.assessment_status === 'DISQUALIFIED';
                      return (
                        <tr key={p.result_id ?? i}>
                          <td style={{ fontSize: 13 }}>{i + 1}</td>
                          <td style={{ fontSize: 13 }}>{p.quiz_title}</td>
                          <td>
                            {disqualified
                              ? <span className="badge bg-danger" style={{ fontSize: 11 }}><i className="bi bi-exclamation-triangle me-1"></i>DISQUALIFIED</span>
                              : <span className="badge bg-success" style={{ fontSize: 11 }}>Completed</span>}
                          </td>
                          <td>
                            {disqualified || p.score == null
                              ? <span className="text-muted">—</span>
                              : <span className={`badge bg-${p.score >= 70 ? 'success' : p.score >= 40 ? 'warning' : 'danger'}`} style={{ fontSize: 11 }}>{p.score.toFixed(1)}%</span>}
                          </td>
                          <td style={{ fontSize: 13 }}>{disqualified ? '—' : p.correct_answers}</td>
                          <td style={{ fontSize: 13 }}>{disqualified ? '—' : p.incorrect_answers}</td>
                          <td style={{ fontSize: 13 }}>{disqualified || p.accuracy == null ? '—' : `${p.accuracy.toFixed(1)}%`}</td>
                          <td style={{ fontSize: 13 }}>{(p.response_time ?? 0).toFixed(0)}s</td>
                          <td style={{ fontSize: 13 }}>{p.date}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {data.progress.progress.length >= 2 && (
          <div className="card mt-4" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.15)', background: 'linear-gradient(135deg, rgba(79,70,229,0.04), rgba(124,58,237,0.04))' }}>
            <div className="card-body p-4">
              <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-cpu me-2" style={{ color: '#4F46E5' }}></i>AI Insights</h5>
              <div className="row g-3">
                <div className="col-md-6">
                  <div className="p-3 rounded-3" style={{ background: '#fff', border: '1px solid #e5e7eb' }}>
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <i className="bi bi-trending-up" style={{ color: '#10B981', fontSize: 18 }}></i>
                      <span className="fw-bold" style={{ fontSize: 14 }}>Performance Trend</span>
                    </div>
                    <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>
                      {trend > 5
                        ? 'Your scores are consistently improving! Keep up the great work.'
                        : trend >= 0
                          ? 'Your performance is stable with slight improvement. Try more quizzes to accelerate growth.'
                          : 'Your scores have dipped recently. Review weak topics and practice more.'}
                    </p>
                  </div>
                </div>
                <div className="col-md-6">
                  <div className="p-3 rounded-3" style={{ background: '#fff', border: '1px solid #e5e7eb' }}>
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <i className="bi bi-lightbulb" style={{ color: '#F59E0B', fontSize: 18 }}></i>
                      <span className="fw-bold" style={{ fontSize: 14 }}>Recommendation</span>
                    </div>
                    <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>
                      {data.level?.level === 'Advanced'
                        ? 'Focus on advanced topics and challenge yourself with harder quizzes.'
                        : data.level?.level === 'Intermediate'
                          ? 'Review weak topics and aim for 80%+ scores consistently.'
                          : 'Start with easier quizzes and gradually increase difficulty. Use AI Tutor for help.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Report;
