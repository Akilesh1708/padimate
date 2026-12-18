import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../services/api';

function ManageStudents() {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStudents();
  }, []);

  const loadStudents = () => {
    adminAPI.getStudents()
      .then(res => setStudents(res.data))
      .catch(err => console.error('Failed to load'))
      .finally(() => setLoading(false));
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete student "${name}"? This will also delete all their quiz results.`)) return;
    try {
      await adminAPI.deleteStudent(id);
      loadStudents();
    } catch (err) {
      alert('Failed to delete student');
    }
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;

  return (
    <div className="bg-light min-vh-100">
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4 className="fw-bold mb-0"><i className="bi bi-people me-2"></i>Manage Students</h4>
        </div>
        <div className="card border-0 shadow-sm rounded-4">
          <div className="card-body p-4">
            {students.length === 0 ? (
              <p className="text-muted text-center py-3">No students registered yet.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover">
                  <thead>
                    <tr><th>ID</th><th>Name</th><th>Email</th><th>Quizzes</th><th>Avg Score</th><th>Joined</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {students.map(s => (
                      <tr key={s.id}>
                        <td>{s.id}</td>
                        <td>{s.name}</td>
                        <td>{s.email}</td>
                        <td><span className="badge bg-info">{s.quiz_count}</span></td>
                        <td><span className={`badge bg-${s.avg_score >= 70 ? 'success' : s.avg_score >= 40 ? 'warning' : 'danger'}`}>{s.avg_score}%</span></td>
                        <td>{new Date(s.created_at).toLocaleDateString()}</td>
                        <td>
                          <button className="btn btn-sm btn-outline-primary me-1" onClick={() => navigate(`/admin/students/${s.id}`)}>
                            <i className="bi bi-eye"></i>
                          </button>
                          <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(s.id, s.name)}>
                            <i className="bi bi-trash"></i>
                          </button>
                        </td>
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

export default ManageStudents;
