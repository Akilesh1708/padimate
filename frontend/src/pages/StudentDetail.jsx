import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { adminAPI, reportAPI } from '../services/api';

function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminAPI.getStudentDetail(id)
      .then(res => setData(res.data))
      .catch(err => { alert('Failed to load student'); navigate('/admin/students'); })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const handleDownloadReport = () => {
    const link = document.createElement('a');
    link.href = reportAPI.download(id);
    link.download = `learning_report_${id}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;
  if (!data) return null;

  return (
    <div className="bg-light min-vh-100">
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h4 className="fw-bold mb-1">{data.student.name}</h4>
            <p className="text-muted mb-0">{data.student.email}</p>
          </div>
          <div className="d-flex gap-2">
            <button className="btn btn-outline-primary" onClick={handleDownloadReport}>
              <i className="bi bi-download me-1"></i>Download Report
            </button>
            <button className="btn btn-outline-secondary" onClick={() => navigate('/admin/students')}>
              <i className="bi bi-arrow-left me-1"></i>Back
            </button>
          </div>
        </div>

        <div className="row g-3 mb-4">
          <div className="col-md-6">
            <div className="card border-0 shadow-sm rounded-4">
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3">Learning Level</h6>
                <span className={`badge fs-6 bg-${data.current_level === 'Advanced' ? 'success' : data.current_level === 'Intermediate' ? 'warning' : data.current_level === 'Beginner' ? 'danger' : 'secondary'}`}>
                  {data.current_level}
                </span>
              </div>
            </div>
          </div>
          <div className="col-md-6">
            <div className="card border-0 shadow-sm rounded-4">
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3">Weak Topics</h6>
                {data.weak_topics ? (
                  <div className="d-flex flex-wrap gap-1">
                    {data.weak_topics.split(',').map((t, i) => <span key={i} className="badge bg-warning text-dark">{t.trim()}</span>)}
                  </div>
                ) : <span className="text-muted">No data</span>}
              </div>
            </div>
          </div>
        </div>

        <div className="card border-0 shadow-sm rounded-4">
          <div className="card-header bg-transparent border-0 pt-4 px-4">
            <h5 className="fw-bold mb-0">Quiz Results</h5>
          </div>
          <div className="card-body p-4">
            {data.results.length === 0 ? (
              <p className="text-muted text-center py-3">No quizzes taken.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover">
                  <thead>
                    <tr><th>Quiz</th><th>Score</th><th>Correct</th><th>Incorrect</th><th>Time</th><th>Date</th></tr>
                  </thead>
                  <tbody>
                    {data.results.map(r => (
                      <tr key={r.id}>
                        <td>{r.quiz_title}</td>
                        <td><span className={`badge bg-${r.score >= 70 ? 'success' : r.score >= 40 ? 'warning' : 'danger'}`}>{r.score.toFixed(1)}%</span></td>
                        <td>{r.correct}</td>
                        <td>{r.incorrect}</td>
                        <td>{r.response_time.toFixed(0)}s</td>
                        <td>{new Date(r.attempted_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudentDetail;
