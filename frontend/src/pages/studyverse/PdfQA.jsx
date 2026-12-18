import React, { useState } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

function PdfQA() {
  const [file, setFile] = useState(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [pages, setPages] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFile = (e) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setAnswer('');
    setPages(null);
    setHistory([]);
    setError('');
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!file) { setError('Please upload a PDF first.'); return; }
    if (!question.trim()) { setError('Please enter a question.'); return; }
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('pdf', file);
      formData.append('question', question);
      formData.append('history', JSON.stringify(history));
      const res = await studyverseAPI.pdfQA(formData);
      setAnswer(res.data.answer || 'No answer returned.');
      setPages(res.data.pages ?? null);
      setHistory((prev) => [...prev, { question, answer: res.data.answer || '' }]);
      setQuestion('');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudyVersePage emoji="📄" icon="bi-file-earmark-text" title="PDF Q&A"
      description="Ask questions about your PDF and get grounded answers with page references.">
      <form onSubmit={handleAsk}>
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <label className="form-label fw-semibold"><i className="bi bi-file-earmark-pdf me-1" style={{ color: '#EF4444' }}></i>Upload PDF</label>
                <input type="file" accept="application/pdf" className="form-control" onChange={handleFile} disabled={loading} />
                {file && (
                  <div className="mt-3 p-3 rounded-3 d-flex align-items-center gap-2" style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)' }}>
                    <i className="bi bi-file-earmark-pdf-fill" style={{ color: '#EF4444', fontSize: 20 }}></i>
                    <span style={{ fontSize: 12, wordBreak: 'break-all' }}>{file.name}</span>
                  </div>
                )}
                {pages !== null && (
                  <div className="mt-3 badge" style={{ background: 'rgba(79,70,229,0.1)', color: '#4F46E5', fontSize: 12 }}>
                    <i className="bi bi-files me-1"></i>{pages} page{pages === 1 ? '' : 's'} indexed
                  </div>
                )}
                <hr className="my-4" />
                <h6 className="fw-bold mb-3" style={{ fontSize: 13 }}><i className="bi bi-clock-history me-2" style={{ color: '#4F46E5' }}></i>Conversation</h6>
                {history.length === 0 ? (
                  <p className="mb-0" style={{ fontSize: 12, color: '#9ca3af' }}>No questions asked yet.</p>
                ) : (
                  <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                    {history.map((item, i) => (
                      <div key={i} className="mb-3 pb-2 border-bottom">
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#4F46E5' }}>Q{i + 1}. {item.question}</div>
                        <div className="sv-answer mt-1" style={{ fontSize: 12, color: '#6b7280' }}>{item.answer}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="col-lg-8">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <label className="form-label fw-semibold">Ask about the document</label>
                <textarea className="form-control" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. Summarise the conclusion on page 3" disabled={loading} />
                <div className="d-flex justify-content-end mt-3">
                  <button type="submit" className="btn btn-primary" disabled={loading || !file || !question.trim()}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                    {loading ? <><LoadingSpinner small />Thinking...</> : <><i className="bi bi-send me-1"></i>Ask</>}
                  </button>
                </div>
                {error && <div className="alert alert-danger py-2 mt-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
                {loading && <div className="text-center py-5"><LoadingSpinner /></div>}
                {answer && !loading && (
                  <div className="mt-4 p-3 rounded-3 sv-answer" style={{ background: 'linear-gradient(135deg, rgba(79,70,229,0.05), rgba(124,58,237,0.05))', border: '1px solid rgba(79,70,229,0.15)', fontSize: 14 }}>
                    {answer}
                  </div>
                )}
                {!answer && !loading && !error && (
                  <p className="text-center py-5 mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Upload a PDF and ask a question to start the conversation.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </form>
    </StudyVersePage>
  );
}

export default PdfQA;
