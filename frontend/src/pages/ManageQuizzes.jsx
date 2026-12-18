import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../services/api';
import { getUser } from '../services/auth';

function ManageQuizzes() {
  const navigate = useNavigate();
  const user = getUser();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editQuiz, setEditQuiz] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', time_limit: 0 });

  useEffect(() => { loadQuizzes(); }, []);

  const loadQuizzes = () => {
    adminAPI.getDashboard()
      .then(res => setQuizzes(res.data.quizzes || []))
      .catch(err => console.error('Failed'))
      .finally(() => setLoading(false));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editQuiz) {
        await adminAPI.updateQuiz(editQuiz.id, form);
      } else {
        await adminAPI.createQuiz({ ...form, admin_id: user?.id || 1 });
      }
      setShowModal(false);
      setEditQuiz(null);
      setForm({ title: '', description: '', time_limit: 0 });
      loadQuizzes();
    } catch (err) {
      alert('Failed to save quiz');
    }
  };

  const handleEdit = (quiz) => {
    setEditQuiz(quiz);
    setForm({ title: quiz.title, description: quiz.description || '', time_limit: quiz.time_limit || 0 });
    setShowModal(true);
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete quiz "${title}"?`)) return;
    try { await adminAPI.deleteQuiz(id); loadQuizzes(); } catch (err) { alert('Failed'); }
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;

  return (
    <div className="bg-light min-vh-100">
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4 className="fw-bold mb-0"><i className="bi bi-journal-text me-2"></i>Manage Quizzes</h4>
          <button className="btn btn-primary" onClick={() => { setEditQuiz(null); setForm({ title: '', description: '', time_limit: 0 }); setShowModal(true); }}>
            <i className="bi bi-plus-circle me-1"></i>New Quiz
          </button>
        </div>
        <div className="card border-0 shadow-sm rounded-4">
          <div className="card-body p-4">
            {quizzes.length === 0 ? (
              <p className="text-muted text-center py-3">No quizzes yet. Create your first quiz!</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover">
                  <thead>
                    <tr><th>ID</th><th>Title</th><th>Questions</th><th>Attempts</th><th>Created</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {quizzes.map(q => (
                      <tr key={q.id}>
                        <td>{q.id}</td>
                        <td>{q.title}</td>
                        <td><span className="badge bg-info">{q.questions_count}</span></td>
                        <td><span className="badge bg-secondary">{q.attempts}</span></td>
                        <td>{new Date(q.created_at).toLocaleDateString()}</td>
                        <td>
                          <button className="btn btn-sm btn-outline-primary me-1" onClick={() => handleEdit(q)}>
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button className="btn btn-sm btn-outline-info me-1" onClick={() => navigate(`/admin/questions/${q.id}`)}>
                            <i className="bi bi-question-circle"></i>
                          </button>
                          <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(q.id, q.title)}>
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

      {showModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow rounded-4">
              <div className="modal-header border-0">
                <h5 className="modal-title fw-bold">{editQuiz ? 'Edit Quiz' : 'Create New Quiz'}</h5>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label">Title</label>
                    <input type="text" className="form-control" value={form.title} onChange={e => setForm({...form, title: e.target.value})} required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Description</label>
                    <textarea className="form-control" rows="2" value={form.description} onChange={e => setForm({...form, description: e.target.value})}></textarea>
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Time Limit (minutes, 0 = no limit)</label>
                    <input type="number" className="form-control" value={form.time_limit} onChange={e => setForm({...form, time_limit: parseInt(e.target.value) || 0})} min="0" />
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">{editQuiz ? 'Update' : 'Create'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ManageQuizzes;
