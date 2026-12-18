import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../services/api';

function AdminDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [aiInsights, setAiInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      adminAPI.getDashboard(),
      adminAPI.getAiInsights()
    ])
    .then(([dashboard, insights]) => {
      setData(dashboard.data);
      setAiInsights(insights.data);
    })
    .catch(err => console.error('Failed to load'))
    .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;
  if (!data) return <div className="text-center p-5">Failed to load dashboard</div>;

  return (
    <div className="bg-dark min-vh-100" style={{ background: '#0f0f1a' }}>
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h4 className="fw-bold mb-1 text-white"><i className="bi bi-shield-check me-2"></i>Admin Dashboard</h4>
            <p className="text-white-50 mb-0 small">Platform analytics & management</p>
          </div>
          <div className="d-flex gap-2 flex-wrap">
            <button className="btn btn-outline-light btn-sm" onClick={() => navigate('/admin/categories')}><i className="bi bi-bookmarks me-1"></i>Categories</button>
            <button className="btn btn-outline-light btn-sm" onClick={() => navigate('/admin/topics')}><i className="bi bi-tags me-1"></i>Topics</button>
            <button className="btn btn-outline-light btn-sm" onClick={() => navigate('/admin/quizzes')}><i className="bi bi-journal-text me-1"></i>Quizzes</button>
            <button className="btn btn-outline-light btn-sm" onClick={() => navigate('/admin/students')}><i className="bi bi-people me-1"></i>Students</button>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-md-3 col-6">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
              <div className="card-body text-white p-3">
                <i className="bi bi-people fs-2"></i>
                <h2 className="fw-bold mt-2 mb-0">{data.stats.total_students}</h2>
                <small>Total Students <span className="badge bg-light text-dark ms-1">{data.stats.active_students} active</span></small>
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #4CAF50 0%, #2E7D32 100%)' }}>
              <div className="card-body text-white p-3">
                <i className="bi bi-journal-text fs-2"></i>
                <h2 className="fw-bold mt-2 mb-0">{data.stats.total_quizzes}</h2>
                <small>Total Quizzes</small>
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #FF9800 0%, #E65100 100%)' }}>
              <div className="card-body text-white p-3">
                <i className="bi bi-check-circle fs-2"></i>
                <h2 className="fw-bold mt-2 mb-0">{data.stats.average_score}%</h2>
                <small>Avg Score <span className="badge bg-light text-dark ms-1">{data.stats.overall_accuracy}% acc</span></small>
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #f44336 0%, #B71C1C 100%)' }}>
              <div className="card-body text-white p-3">
                <i className="bi bi-activity fs-2"></i>
                <h2 className="fw-bold mt-2 mb-0">{data.stats.total_results}</h2>
                <small>Total Attempts</small>
              </div>
            </div>
          </div>
        </div>

        {aiInsights && (
          <div className="row g-3 mb-4">
            <div className="col-md-6">
              <div className="card border-0 shadow-sm rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
                <div className="card-body p-4">
                  <h6 className="fw-bold mb-3"><i className="bi bi-cpu me-2"></i>AI Insights - Student Distribution</h6>
                  <div className="d-flex gap-3">
                    <div className="text-center flex-fill p-3 rounded-3" style={{ background: 'rgba(244,67,54,0.2)' }}>
                      <h4 className="text-danger fw-bold mb-0">{aiInsights.beginners_pct}%</h4>
                      <small className="text-white-50">Beginners</small>
                    </div>
                    <div className="text-center flex-fill p-3 rounded-3" style={{ background: 'rgba(255,152,0,0.2)' }}>
                      <h4 className="text-warning fw-bold mb-0">{aiInsights.intermediate_pct}%</h4>
                      <small className="text-white-50">Intermediate</small>
                    </div>
                    <div className="text-center flex-fill p-3 rounded-3" style={{ background: 'rgba(76,175,80,0.2)' }}>
                      <h4 className="text-success fw-bold mb-0">{aiInsights.advanced_pct}%</h4>
                      <small className="text-white-50">Advanced</small>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="col-md-6">
              <div className="card border-0 shadow-sm rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
                <div className="card-body p-4">
                  <h6 className="fw-bold mb-3"><i className="bi bi-bar-chart me-2"></i>Platform Stats</h6>
                  <div className="row g-2">
                    <div className="col-6"><small className="text-white-50">Most Difficult Topic:</small><br /><span className="fw-bold text-danger">{data.stats.most_difficult_topic}</span></div>
                    <div className="col-6"><small className="text-white-50">Most Failed Quiz:</small><br /><span className="fw-bold text-warning">{data.stats.most_failed_quiz}</span></div>
                    <div className="col-6 mt-2"><small className="text-white-50">Avg Score:</small><br /><span className="fw-bold">{data.stats.average_score}%</span></div>
                    <div className="col-6 mt-2"><small className="text-white-50">Overall Accuracy:</small><br /><span className="fw-bold">{data.stats.overall_accuracy}%</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="row g-3">
          <div className="col-lg-7">
            <div className="card border-0 shadow-sm rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
              <div className="card-header bg-transparent border-0 pt-4 px-4 d-flex justify-content-between">
                <h6 className="fw-bold mb-0 text-white"><i className="bi bi-trophy me-2 text-warning"></i>Top Performers</h6>
              </div>
              <div className="card-body px-4 pb-4">
                {data.top_performers?.length > 0 ? (
                  <div className="table-responsive">
                    <table className="table table-dark table-hover">
                      <thead><tr><th>#</th><th>Name</th><th>Avg Score</th><th>Quizzes</th></tr></thead>
                      <tbody>
                        {data.top_performers.map((s, i) => (
                          <tr key={s.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/admin/students/${s.id}`)}>
                            <td>{i + 1}</td>
                            <td>{s.name}</td>
                            <td><span className={`badge bg-${s.avg_score >= 70 ? 'success' : s.avg_score >= 40 ? 'warning' : 'danger'}`}>{s.avg_score}%</span></td>
                            <td>{s.quiz_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="text-white-50 mb-0">No data yet</p>}
              </div>
            </div>
          </div>
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
              <div className="card-header bg-transparent border-0 pt-4 px-4">
                <h6 className="fw-bold mb-0 text-white"><i className="bi bi-people me-2"></i>Recent Students</h6>
              </div>
              <div className="card-body px-4 pb-4">
                {data.students?.slice(0, 5).length > 0 ? (
                  data.students.slice(0, 5).map(s => (
                    <div key={s.id} className="d-flex justify-content-between align-items-center p-2 rounded-3 mb-1" style={{ background: 'rgba(255,255,255,0.05)', cursor: 'pointer' }} onClick={() => navigate(`/admin/students/${s.id}`)}>
                      <div>
                        <small className="fw-bold d-block">{s.name}</small>
                        <small className="text-white-50">{s.email}</small>
                      </div>
                      <div className="text-end">
                        <small className="d-block">Lvl {s.level}</small>
                        <small className="text-white-50">{s.quiz_count} quizzes</small>
                      </div>
                    </div>
                  ))
                ) : <p className="text-white-50 mb-0">No students</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
