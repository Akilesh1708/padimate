import React, { useState, useEffect } from 'react';
import { adminAPI } from '../services/api';

function ManageTopics() {
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editTopic, setEditTopic] = useState(null);
  const [form, setForm] = useState({ name: '', category: '', difficulty: 'medium', order_index: 0 });

  useEffect(() => { loadTopics(); }, []);

  const loadTopics = () => {
    adminAPI.getTopics()
      .then(res => setTopics(res.data))
      .catch(err => console.error('Failed'))
      .finally(() => setLoading(false));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await adminAPI.addTopic(form);
      setShowModal(false);
      setForm({ name: '', category: '', difficulty: 'medium', order_index: 0 });
      loadTopics();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save topic');
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete topic "${name}"?`)) return;
    try { await adminAPI.deleteTopic(id); loadTopics(); } catch (err) { alert('Failed'); }
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;

  return (
    <div className="bg-dark min-vh-100" style={{ background: '#0f0f1a' }}>
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4 className="fw-bold mb-0 text-white"><i className="bi bi-tags me-2"></i>Manage Topics</h4>
          <button className="btn btn-primary" onClick={() => { setEditTopic(null); setForm({ name: '', category: '', difficulty: 'medium', order_index: 0 }); setShowModal(true); }}>
            <i className="bi bi-plus-circle me-1"></i>New Topic
          </button>
        </div>
        <div className="card border-0 shadow-sm rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
          <div className="card-body p-4">
            {topics.length === 0 ? (
              <p className="text-white-50 text-center py-3">No topics yet.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-dark table-hover">
                  <thead>
                    <tr><th>ID</th><th>Name</th><th>Category</th><th>Difficulty</th><th>Order</th></tr>
                  </thead>
                  <tbody>
                    {topics.map(t => (
                      <tr key={t.id}>
                        <td>{t.id}</td>
                        <td className="fw-bold">{t.name}</td>
                        <td>{t.category || '-'}</td>
                        <td><span className={`badge bg-${t.difficulty === 'easy' ? 'success' : t.difficulty === 'hard' ? 'danger' : 'warning'}`}>{t.difficulty}</span></td>
                        <td>{t.order_index}</td>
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
            <div className="modal-content border-0 shadow rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
              <div className="modal-header border-0">
                <h5 className="modal-title fw-bold">Add New Topic</h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowModal(false)}></button>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label">Topic Name</label>
                    <input type="text" className="form-control bg-dark text-white border-secondary" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Category</label>
                    <input type="text" className="form-control bg-dark text-white border-secondary" value={form.category} onChange={e => setForm({...form, category: e.target.value})} placeholder="e.g., Mathematics" />
                  </div>
                  <div className="row mb-3">
                    <div className="col-md-6">
                      <label className="form-label">Difficulty</label>
                      <select className="form-select bg-dark text-white border-secondary" value={form.difficulty} onChange={e => setForm({...form, difficulty: e.target.value})}>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label">Order Index</label>
                      <input type="number" className="form-control bg-dark text-white border-secondary" value={form.order_index} onChange={e => setForm({...form, order_index: parseInt(e.target.value) || 0})} />
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">Add Topic</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ManageTopics;