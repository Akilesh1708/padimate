import React, { useEffect, useState } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

function ImageToAnswer() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const handleFile = (e) => {
    const selected = e.target.files?.[0] || null;
    if (preview) URL.revokeObjectURL(preview);
    setFile(selected);
    setPreview(selected ? URL.createObjectURL(selected) : '');
    setAnswer('');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) { setError('Please choose an image first.'); return; }
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('question', question);
      const res = await studyverseAPI.imageAnswer(formData);
      setAnswer(res.data.answer || 'No answer returned.');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudyVersePage emoji="🖼️" icon="bi-image" title="Image-to-Answer"
      description="Upload an image, ask a question about it, and let AI read the answer for you.">
      <form onSubmit={handleSubmit}>
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <label className="form-label fw-semibold"><i className="bi bi-image me-1" style={{ color: '#4F46E5' }}></i>Upload image</label>
                <input type="file" accept="image/*" className="form-control" onChange={handleFile} disabled={loading} />
                {preview ? (
                  <div className="mt-3 text-center">
                    <img src={preview} alt="Upload preview" className="img-fluid rounded-3" style={{ maxHeight: 280, objectFit: 'contain', border: '1px solid #e5e7eb' }} />
                    <div className="mt-2" style={{ fontSize: 12, color: '#6b7280' }}>{file?.name}</div>
                  </div>
                ) : (
                  <div className="mt-3 text-center rounded-3 py-5" style={{ background: '#f8f9fc', border: '2px dashed #d8dcf5', color: '#9ca3af' }}>
                    <i className="bi bi-image" style={{ fontSize: 32 }}></i>
                    <div className="mt-2" style={{ fontSize: 12 }}>Image preview appears here</div>
                  </div>
                )}
                <label className="form-label fw-semibold mt-3">Your question</label>
                <textarea className="form-control" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. What does this diagram explain?" disabled={loading} />
              </div>
            </div>
          </div>
          <div className="col-lg-7">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
                  <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-chat-square-text me-2" style={{ color: '#4F46E5' }}></i>Answer</h5>
                  <button type="submit" className="btn btn-primary" disabled={loading || !file}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                    {loading ? <><LoadingSpinner small />Generating...</> : <><i className="bi bi-stars me-1"></i>Generate Answer</>}
                  </button>
                </div>
                {error && <div className="alert alert-danger py-2" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
                {loading && !answer && <div className="text-center py-5"><LoadingSpinner /></div>}
                {answer && !loading && (
                  <div className="p-3 rounded-3 sv-answer" style={{ background: 'rgba(79,70,229,0.04)', border: '1px solid rgba(79,70,229,0.15)', fontSize: 14 }}>
                    {answer}
                  </div>
                )}
                {!answer && !loading && !error && (
                  <p className="text-center py-5 mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Upload an image and ask a question to see the answer here.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </form>
    </StudyVersePage>
  );
}

export default ImageToAnswer;
