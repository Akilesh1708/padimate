import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { adminAPI } from '../services/api';

function ManageQuestions() {
  const { quizId } = useParams();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [quizTitle, setQuizTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editQuestion, setEditQuestion] = useState(null);
  const [form, setForm] = useState({ question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', topic: '', difficulty: 'medium' });

  useEffect(() => { loadQuestions(); }, [quizId]);

  const loadQuestions = () => {
    setLoading(true);
    adminAPI.getQuizQuestions(quizId)
      .then(res => {
        setQuestions(res.data);
        setQuizTitle('');
      })
      .catch(err => console.error('Failed'))
      .finally(() => setLoading(false));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editQuestion) {
        await adminAPI.updateQuestion(editQuestion.id, form);
      } else {
        await adminAPI.addQuestion({ ...form, quiz_id: parseInt(quizId) });
      }
      setShowModal(false);
      setEditQuestion(null);
      setForm({ question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', topic: '', difficulty: 'medium' });
      loadQuestions();
    } catch (err) {
      alert('Failed to save question');
    }
  };

  const handleEdit = (q) => {
    setEditQuestion(q);
    setForm({ question_text: q.question_text, option_a: q.option_a, option_b: q.option_b, option_c: q.option_c, option_d: q.option_d, correct_option: q.correct_option, topic: q.topic || '', difficulty: q.difficulty || 'medium' });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this question?')) return;
    try { await adminAPI.deleteQuestion(id); loadQuestions(); } catch (err) { alert('Failed'); }
  };

  if (loading) return <div className="text-center p-5"><div className="spinner-border text-primary" /></div>;

  return (
    <div className="bg-light min-vh-100">
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4">
          <div>
            <h4 className="fw-bold mb-1"><i className="bi bi-question-circle me-2"></i>Questions for Quiz</h4>
            <p className="text-muted mb-0">{quizTitle || `Quiz #${quizId}`}</p>
          </div>
          <div className="d-flex gap-2">
            <button className="btn btn-outline-secondary" onClick={() => navigate('/admin/quizzes')}>
              <i className="bi bi-arrow-left me-1"></i>Back
            </button>
            <button className="btn btn-primary" onClick={() => { setEditQuestion(null); setForm({ question_text: '', option_a: '', option_b: '', option_c: '', option_d: '', correct_option: 'A', topic: '', difficulty: 'medium' }); setShowModal(true); }}>
              <i className="bi bi-plus-circle me-1"></i>Add Question
            </button>
          </div>
        </div>
        <div className="card border-0 shadow-sm rounded-4">
          <div className="card-body p-4">
            {questions.length === 0 ? (
              <p className="text-muted text-center py-3">No questions yet. Add your first question!</p>
            ) : (
              <div className="accordion" id="questionsAccordion">
                {questions.map((q, i) => (
                  <div key={q.id} className="accordion-item border-0 mb-2">
                    <h2 className="accordion-header">
                      <button className="accordion-button collapsed bg-light rounded-3" type="button" data-bs-toggle="collapse" data-bs-target={`#q${q.id}`}>
                        <strong className="me-2">Q{i+1}:</strong> {q.question_text.substring(0, 80)}...
                        <span className={`ms-2 badge bg-${q.difficulty === 'easy' ? 'success' : q.difficulty === 'hard' ? 'danger' : 'warning'}`}>{q.difficulty}</span>
                      </button>
                    </h2>
                    <div id={`q${q.id}`} className="accordion-collapse collapse" data-bs-parent="#questionsAccordion">
                      <div className="accordion-body">
                        <div className="row">
                          <div className="col-md-6">
                            <p className="mb-1"><strong>A:</strong> {q.option_a}</p>
                            <p className="mb-1"><strong>B:</strong> {q.option_b}</p>
                          </div>
                          <div className="col-md-6">
                            <p className="mb-1"><strong>C:</strong> {q.option_c}</p>
                            <p className="mb-1"><strong>D:</strong> {q.option_d}</p>
                          </div>
                        </div>
                        <p className="mt-2 mb-0"><strong>Correct:</strong> {q.correct_option} | <strong>Topic:</strong> {q.topic || 'General'}</p>
                        <div className="mt-2">
                          <button className="btn btn-sm btn-outline-primary me-1" onClick={() => handleEdit(q)}><i className="bi bi-pencil"></i> Edit</button>
                          <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(q.id)}><i className="bi bi-trash"></i> Delete</button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {showModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow rounded-4">
              <div className="modal-header border-0">
                <h5 className="modal-title fw-bold">{editQuestion ? 'Edit Question' : 'Add New Question'}</h5>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label">Question Text</label>
                    <textarea className="form-control" rows="2" value={form.question_text} onChange={e => setForm({...form, question_text: e.target.value})} required />
                  </div>
                  <div className="row mb-3">
                    <div className="col-md-6">
                      <label className="form-label">Option A</label>
                      <input type="text" className="form-control" value={form.option_a} onChange={e => setForm({...form, option_a: e.target.value})} required />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label">Option B</label>
                      <input type="text" className="form-control" value={form.option_b} onChange={e => setForm({...form, option_b: e.target.value})} required />
                    </div>
                  </div>
                  <div className="row mb-3">
                    <div className="col-md-6">
                      <label className="form-label">Option C</label>
                      <input type="text" className="form-control" value={form.option_c} onChange={e => setForm({...form, option_c: e.target.value})} required />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label">Option D</label>
                      <input type="text" className="form-control" value={form.option_d} onChange={e => setForm({...form, option_d: e.target.value})} required />
                    </div>
                  </div>
                  <div className="row mb-3">
                    <div className="col-md-4">
                      <label className="form-label">Correct Option</label>
                      <select className="form-select" value={form.correct_option} onChange={e => setForm({...form, correct_option: e.target.value})}>
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="C">C</option>
                        <option value="D">D</option>
                      </select>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label">Topic</label>
                      <input type="text" className="form-control" value={form.topic} onChange={e => setForm({...form, topic: e.target.value})} placeholder="e.g., Algebra" />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label">Difficulty</label>
                      <select className="form-select" value={form.difficulty} onChange={e => setForm({...form, difficulty: e.target.value})}>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary">{editQuestion ? 'Update' : 'Add'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ManageQuestions;
