import React, { useState, useEffect } from 'react';
import { adminAPI } from '../services/api';

function ManageCategories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editCat, setEditCat] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', icon: '' });

  useEffect(() => { loadCategories(); }, []);

  const loadCategories = () => {
    adminAPI.getCategories()
      .then(res => setCategories(res.data))
      .catch(err => console.error('Failed'))
      .finally(() => setLoading(false));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editCat) {
        await adminAPI.updateCategory(editCat.id, form);
      } else {
        await adminAPI.addCategory(form);
      }
      setShowModal(false);
      setEditCat(null);
      setForm({ name: '', description: '', icon: '' });
      loadCategories();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save category');
    }
  };

  const handleEdit = (cat) => {
    setEditCat(cat);
    setForm({ name: cat.name, description: cat.description || '', icon: cat.icon || '' });
    setShowModal(true);
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete category "${name}"?`)) return;
    try { await adminAPI.deleteCategory(id); loadCategories(); } catch (err) { alert('Failed'); }
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;

  return (
    <div className="bg-dark min-vh-100" style={{ background: '#0f0f1a' }}>
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4 className="fw-bold mb-0 text-white"><i className="bi bi-bookmarks me-2"></i>Manage Categories</h4>
          <button className="btn btn-primary" onClick={() => { setEditCat(null); setForm({ name: '', description: '', icon: '' }); setShowModal(true); }}>
            <i className="bi bi-plus-circle me-1"></i>New Category
          </button>
        </div>
        <div className="card border-0 shadow-sm rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
          <div className="card-body p-4">
            {categories.length === 0 ? (
              <p className="text-white-50 text-center py-3">No categories yet. Create your first category!</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-dark table-hover">
                  <thead>
                    <tr><th>ID</th><th>Name</th><th>Description</th><th>Icon</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {categories.map(c => (
                      <tr key={c.id}>
                        <td>{c.id}</td>
                        <td className="fw-bold">{c.name}</td>
                        <td>{c.description || '-'}</td>
                        <td>{c.icon ? <i className={`bi bi-${c.icon}`}></i> : '-'}</td>
                        <td>
                          <button className="btn btn-sm btn-outline-primary me-1" onClick={() => handleEdit(c)}>
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(c.id, c.name)}>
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
            <div className="modal-content border-0 shadow rounded-4" style={{ background: '#1a1a2e', color: 'white' }}>
              <div className="modal-header border-0">
                <h5 className="modal-title fw-bold">{editCat ? 'Edit Category' : 'Create New Category'}</h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowModal(false)}></button>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label">Name</label>
                    <input type="text" className="form-control bg-dark text-white border-secondary" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Description</label>
                    <textarea className="form-control bg-dark text-white border-secondary" rows="2" value={form.description} onChange={e => setForm({...form, description: e.target.value})}></textarea>
                  </div>
                  <div className="mb-3">
                    <label className="form-label">Icon (Bootstrap icon name, e.g. 'book', 'cpu')</label>
                    <input type="text" className="form-control bg-dark text-white border-secondary" value={form.icon} onChange={e => setForm({...form, icon: e.target.value})} placeholder="book, cpu, mortarboard, ..." />
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">{editCat ? 'Update' : 'Create'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ManageCategories;