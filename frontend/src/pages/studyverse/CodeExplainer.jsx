import React, { useState, useRef, useCallback } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

function CodeExplainer() {
  const [language, setLanguage] = useState('Python');
  const [code, setCode] = useState('');
  const [englishExplanation, setEnglishExplanation] = useState('');
  const [tamilExplanation, setTamilExplanation] = useState('');
  const [thanglishExplanation, setThanglishExplanation] = useState('');
  const [activeTab, setActiveTab] = useState('english');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pdfRef = useRef(null);

  const handleExplain = async (e) => {
    e.preventDefault();
    if (!code.trim()) { setError('Please paste some code first.'); return; }
    setLoading(true);
    setError('');
    setEnglishExplanation('');
    setTamilExplanation('');
    setThanglishExplanation('');
    setActiveTab('english');
    try {
      const res = await studyverseAPI.codeExplain({ language, code });
      setEnglishExplanation(res.data.english_explanation || 'No English explanation returned.');
      setTamilExplanation(res.data.tamil_explanation || 'No Tamil explanation returned.');
      setThanglishExplanation(res.data.thanglish_explanation || 'No Thanglish explanation returned.');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const getCurrentExplanation = () => {
    if (activeTab === 'tamil') return tamilExplanation;
    if (activeTab === 'thanglish') return thanglishExplanation;
    return englishExplanation;
  };

  const tabLabel = (key) => {
    if (key === 'tamil') return 'Tamil';
    if (key === 'thanglish') return 'Thanglish';
    return 'English';
  };

  const copyExplanation = () => {
    const text = getCurrentExplanation();
    navigator.clipboard.writeText(text).then(() => {
      const prev = error;
      setError('Explanation copied to clipboard!');
      setTimeout(() => setError(prev), 2500);
    });
  };

  const downloadPDF = () => {
    const text = getCurrentExplanation();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `code_explanation_${activeTab}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <StudyVersePage emoji="💻" icon="bi-code-slash" title="Code Explainer"
      description="Understand any snippet line by line in English, Tamil, and Thanglish.">
      <form onSubmit={handleExplain}>
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="row g-3">
                  <div className="col-12">
                    <label className="form-label fw-semibold">Programming Language</label>
                    <select className="form-select" value={language} onChange={(e) => setLanguage(e.target.value)} disabled={loading}>
                      {['C', 'C++', 'Java', 'Python', 'JavaScript', 'React'].map((lang) => (
                        <option key={lang} value={lang}>{lang}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold"><i className="bi bi-code me-1" style={{ color: '#4F46E5' }}></i>Your Code</label>
                    <textarea className="form-control" rows={14} value={code} onChange={(e) => setCode(e.target.value)}
                      placeholder="// Paste your code here..." disabled={loading}
                      style={{ fontFamily: 'Courier New, monospace', fontSize: 13 }} />
                  </div>
                </div>
                <div className="d-grid mt-3">
                  <button type="submit" className="btn btn-primary" disabled={loading || !code.trim()}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                    {loading ? <><LoadingSpinner small />Explaining...</> : <><i className="bi bi-magic me-1"></i>Explain Code</>}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="col-lg-7">
            <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
                  <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-card-text me-2" style={{ color: '#4F46E5' }}></i>Code Explanation</h5>
                  <div className="d-flex gap-2">
                    <button type="button" className={`btn btn-sm ${activeTab === 'english' ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => setActiveTab('english')} style={{ borderRadius: 8, fontSize: 12, padding: '6px 12px' }}>English</button>
                    <button type="button" className={`btn btn-sm ${activeTab === 'tamil' ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => setActiveTab('tamil')} style={{ borderRadius: 8, fontSize: 12, padding: '6px 12px' }}>Tamil</button>
                    <button type="button" className={`btn btn-sm ${activeTab === 'thanglish' ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => setActiveTab('thanglish')} style={{ borderRadius: 8, fontSize: 12, padding: '6px 12px' }}>Thanglish</button>
                  </div>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={copyExplanation} disabled={loading || !getCurrentExplanation()}
                      style={{ borderRadius: 8, fontSize: 12, padding: '6px 12px' }}>
                      <i className="bi bi-copy me-1"></i> Copy
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={downloadPDF} disabled={loading || !getCurrentExplanation()}
                      style={{ borderRadius: 8, fontSize: 12, padding: '6px 12px' }}>
                      <i className="bi bi-download me-1"></i> Download
                    </button>
                  </div>
                </div>
                {error && <div className="alert alert-danger py-2" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
                {loading && <div className="text-center py-5"><LoadingSpinner /></div>}
                {getCurrentExplanation() && !loading && (
                  <pre className="sv-pre mb-0 p-3 rounded-3" style={{ background: '#0f0c29', color: '#e5e7eb', border: '1px solid rgba(255,255,255,0.08)', fontSize: 12.5, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{getCurrentExplanation()}</pre>
                )}
                {!getCurrentExplanation() && !loading && !error && (
                  <div className="text-center py-5 rounded-3" style={{ background: '#f8f9fc', border: '2px dashed #d8dcf5' }}>
                    <i className="bi bi-code-square" style={{ fontSize: 32, color: '#c7d2fe' }}></i>
                    <p className="mt-3 mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Your explanation will appear here.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </form>
    </StudyVersePage>
  );
}

export default CodeExplainer;
