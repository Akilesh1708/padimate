import React, { useState } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

const savedDifficulty = () => {
  try {
    const prefs = JSON.parse(localStorage.getItem('padimate_prefs') || '{}');
    return ['easy', 'medium', 'hard'].includes(prefs.difficulty) ? prefs.difficulty : 'medium';
  } catch {
    return 'medium';
  }
};

function QuestionGenerator() {
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState(savedDifficulty);
  const [notes, setNotes] = useState('');
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!topic.trim()) { setError('Please enter a topic.'); return; }
    setLoading(true);
    setError('');
    try {
      const res = await studyverseAPI.questions({ topic, difficulty, notes });
      setQuestions(res.data.questions || []);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudyVersePage emoji="❓" icon="bi-question-square" title="Question Generator"
      description="Create practice MCQs with four options, correct answers and clear explanations.">
      <form onSubmit={handleGenerate}>
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-5">
                <label className="form-label fw-semibold">Topic</label>
                <input className="form-control" value={topic} onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Javascript closures" disabled={loading} />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Difficulty</label>
                <select className="form-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={loading}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div className="col-md-4 d-grid">
                <button type="submit" className="btn btn-primary" disabled={loading || !topic.trim()}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                  {loading ? <><LoadingSpinner small />Generating...</> : <><i className="bi bi-stars me-1"></i>Generate Questions</>}
                </button>
              </div>
              <div className="col-12">
                <label className="form-label fw-semibold">Optional notes to include</label>
                <textarea className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add any specific concepts or points the questions should cover" disabled={loading} />
              </div>
            </div>
          </div>
        </div>
      </form>
      {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
      {loading && <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}><LoadingSpinner /></div>}
      {questions.length > 0 && !loading && (
        <>
          <div className="d-flex align-items-center justify-content-between mb-3">
            <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-list-check me-2" style={{ color: '#4F46E5' }}></i>{questions.length} Questions generated</h5>
            <span className="badge" style={{ background: 'rgba(16,185,129,0.1)', color: '#10B981', fontSize: 11 }}>Answers revealed</span>
          </div>
          {questions.map((q, i) => (
            <div className="card mb-3" key={i} style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex gap-2 align-items-start mb-3">
                  <span className="badge gradient-badge" style={{ fontSize: 11, flexShrink: 0 }}>Q{i + 1}</span>
                  <h6 className="fw-semibold mb-0" style={{ fontSize: 14 }}>{q.question}</h6>
                </div>
                <div className="row g-2 ps-1">
                  {['A', 'B', 'C', 'D'].map((key) => {
                    const correct = q.answer === key;
                    return (
                      <div className="col-md-6" key={key}>
                        <div className="p-2 px-3 rounded-3 d-flex align-items-center gap-2"
                          style={{
                            fontSize: 13,
                            background: correct ? 'rgba(16,185,129,0.12)' : '#f8f9fc',
                            border: correct ? '1px solid rgba(16,185,129,0.5)' : '1px solid #e5e7eb',
                            color: correct ? '#047857' : '#374151',
                            fontWeight: correct ? 600 : 400,
                          }}>
                          <strong style={{ color: correct ? '#047857' : '#4F46E5' }}>{key}.</strong>
                          <span>{q.options?.[key] ?? ''}</span>
                          {correct && <i className="bi bi-check-circle-fill ms-auto" style={{ color: '#10B981' }}></i>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {q.explanation && (
                  <div className="mt-3 p-3 rounded-3" style={{ background: 'rgba(79,70,229,0.04)', border: '1px solid rgba(79,70,229,0.12)', fontSize: 13, color: '#4b5563' }}>
                    <i className="bi bi-lightbulb me-2" style={{ color: '#F59E0B' }}></i><strong>Explanation:</strong> {q.explanation}
                  </div>
                )}
              </div>
            </div>
          ))}
        </>
      )}
      {!questions.length && !loading && !error && (
        <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
          <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Generate MCQs to see them here.</p>
        </div>
      )}
    </StudyVersePage>
  );
}

export default QuestionGenerator;
