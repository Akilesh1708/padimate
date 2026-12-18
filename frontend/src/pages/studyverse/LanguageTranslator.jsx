import React, { useState, useEffect } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

function LanguageTranslator() {
  const [direction, setDirection] = useState('en-ta');
  const [text, setText] = useState('');
  const [translation, setTranslation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('translate');
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState(null);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await studyverseAPI.translationHistory();
      setHistory(res.data.translations || []);
    } catch (err) {
      /* history load failures are non-fatal */
    } finally {
      setHistoryLoading(false);
    }
  };

  const filteredHistory = history.filter((item) => {
    const q = search.toLowerCase();
    return (
      (item.source_text || '').toLowerCase().includes(q) ||
      (item.translated_text || '').toLowerCase().includes(q)
    );
  });

  const handleTranslate = async (e) => {
    e.preventDefault();
    if (!text.trim()) { setError('Please enter some text to translate.'); return; }
    setLoading(true);
    setError('');
    try {
      const res = await studyverseAPI.translate({ direction, text });
      const translated = res.data.translation || 'No translation returned.';
      setTranslation(translated);
      await loadHistory();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    setDirection((prev) => (prev === 'en-ta' ? 'ta-en' : 'en-ta'));
    if (translation) { setText(translation); setTranslation(text); }
    setError('');
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this translation?')) return;
    try {
      await studyverseAPI.deleteTranslationHistory(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all translation history? This cannot be undone.')) return;
    try {
      await studyverseAPI.clearTranslationHistory();
      setHistory([]);
      setViewing(null);
    } catch (err) {
      setError(getApiError(err));
    }
  };

  const handleCopy = (txt) => {
    navigator.clipboard.writeText(txt || '');
    setError('Copied to clipboard.');
    setTimeout(() => setError(''), 2000);
  };

  return (
    <StudyVersePage emoji="🌐" icon="bi-globe2" title="Language Translator"
      description="Translate text between English and Tamil, with a one-click swap in either direction.">
      <div className="d-flex align-items-center justify-content-between mb-3">
        <div className="d-flex gap-2">
          <button type="button" className={`btn ${tab === 'translate' ? 'btn-primary' : 'btn-outline-secondary'}`}
            onClick={() => setTab('translate')} style={{ borderRadius: 10, fontSize: 13, padding: '8px 16px' }}>
            <i className="bi bi-translate me-1"></i> Translation
          </button>
          <button type="button" className={`btn ${tab === 'history' ? 'btn-primary' : 'btn-outline-secondary'}`}
            onClick={() => { setTab('history'); setViewing(null); }} style={{ borderRadius: 10, fontSize: 13, padding: '8px 16px' }}>
            <i className="bi bi-clock-history me-1"></i> History
          </button>
        </div>
        {tab === 'history' && history.length > 0 && (
          <button type="button" className="btn btn-outline-danger" onClick={handleClearAll}
            style={{ borderRadius: 10, fontSize: 13, padding: '8px 16px' }}>
            <i className="bi bi-trash3 me-1"></i> Clear All
          </button>
        )}
      </div>

      {tab === 'translate' && (
        <>
          <form onSubmit={handleTranslate}>
            <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-4">
                <div className="row g-3 align-items-end">
                  <div className="col-md-5">
                    <label className="form-label fw-semibold">Direction</label>
                    <select className="form-select" value={direction} onChange={(e) => setDirection(e.target.value)} disabled={loading}>
                      <option value="en-ta">English → Tamil</option>
                      <option value="ta-en">Tamil → English</option>
                    </select>
                  </div>
                  <div className="col-md-2 d-grid">
                    <button type="button" className="btn btn-outline-primary" onClick={handleSwap} disabled={loading}
                      style={{ borderRadius: 10, fontSize: 13 }}>
                      <i className="bi bi-arrow-left-right me-1"></i>Swap
                    </button>
                  </div>
                  <div className="col-md-5 d-grid">
                    <button type="submit" className="btn btn-primary" disabled={loading || !text.trim()}
                      style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                      {loading ? <><LoadingSpinner small />Translating...</> : <><i className="bi bi-globe2 me-1"></i>Translate</>}
                    </button>
                  </div>
                  <div className="col-12">
                    <label className="form-label fw-semibold">Text</label>
                    <textarea className="form-control" rows={5} value={text} onChange={(e) => setText(e.target.value)}
                      placeholder={direction === 'en-ta' ? 'Type English text here...' : 'இங்கு தமிழ் உரையை உள்ளிடவும்...'} disabled={loading} />
                  </div>
                </div>
              </div>
            </div>
          </form>
          {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
          {loading && <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}><LoadingSpinner /></div>}
          {translation && !loading && (
            <div className="card" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.15)', background: 'linear-gradient(135deg, rgba(79,70,229,0.04), rgba(124,58,237,0.04))' }}>
              <div className="card-body p-4">
                <h5 className="fw-bold mb-3" style={{ fontSize: 15 }}><i className="bi bi-translate me-2" style={{ color: '#4F46E5' }}></i>Translation</h5>
                <div className="sv-answer" style={{ fontSize: 16, lineHeight: 1.8 }}>{translation}</div>
                <div className="mt-3 d-flex gap-2">
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleCopy(translation)}
                    style={{ borderRadius: 10 }}>
                    <i className="bi bi-copy me-1"></i> Copy
                  </button>
                </div>
              </div>
            </div>
          )}
          {!translation && !loading && !error && (
            <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
              <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Your translation will appear here.</p>
            </div>
          )}
        </>
      )}

      {tab === 'history' && (
        <>
          <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-3">
              <div className="input-group">
                <span className="input-group-text"><i className="bi bi-search"></i></span>
                <input type="text" className="form-control" placeholder="Search translations..." value={search}
                  onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
          </div>
          {historyLoading && <div className="text-center py-3"><LoadingSpinner small /></div>}
          {!historyLoading && history.length === 0 && (
            <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
              <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>No translation history yet.</p>
            </div>
          )}
          {!historyLoading && history.length > 0 && (
            <div className="list-group list-group-flush">
              {filteredHistory.map((item) => (
                <div key={item.id} className="list-group-item list-group-item-action d-flex align-items-start justify-content-between"
                  style={{ borderRadius: 10, marginBottom: 8, border: '1px solid rgba(79,70,229,0.1)', cursor: 'pointer' }}
                  onClick={() => setViewing(item)}>
                  <div className="flex-fill me-3">
                    <div className="d-flex justify-content-between align-items-start mb-1">
                      <span className="badge bg-primary" style={{ fontSize: 11 }}>{item.translation_type}</span>
                      <span className="text-muted small" style={{ fontSize: 11 }}>
                        {new Date(item.created_at || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="mb-1"><strong style={{ fontSize: 13 }}>Original:</strong> <span className="text-break" style={{ fontSize: 14 }}>{item.source_text}</span></div>
                    <div className="mb-0"><strong style={{ fontSize: 13, color: '#4F46E5' }}>Translated:</strong> <span className="text-break" style={{ fontSize: 14 }}>{item.translated_text}</span></div>
                  </div>
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={(e) => { e.stopPropagation(); handleCopy(item.translated_text); }}
                      style={{ borderRadius: 8, padding: '4px 10px', fontSize: 12 }}>
                      <i className="bi bi-copy"></i>
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-danger" onClick={(e) => { e.stopPropagation(); handleDelete(item.id); }}
                      style={{ borderRadius: 8, padding: '4px 10px', fontSize: 12 }}>
                      <i className="bi bi-trash3"></i>
                    </button>
                  </div>
                </div>
              ))}
              {filteredHistory.length === 0 && history.length > 0 && (
                <div className="list-group-item text-center text-muted py-3" style={{ borderRadius: 10 }}>
                  No matching translations.
                </div>
              )}
            </div>
          )}
          {viewing && (
            <div className="card mt-3" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.15)', background: 'linear-gradient(135deg, rgba(79,70,229,0.04), rgba(124,58,237,0.04))' }}>
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-start mb-3">
                  <div>
                    <h5 className="fw-bold mb-1" style={{ fontSize: 15 }}><i className="bi bi-clock-history me-2" style={{ color: '#4F46E5' }}></i>View Translation</h5>
                    <span className="badge bg-primary" style={{ fontSize: 11 }}>{viewing.translation_type}</span>
                  </div>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setViewing(null)}
                    style={{ borderRadius: 10 }}>
                    <i className="bi bi-x me-1"></i> Close
                  </button>
                </div>
                <div className="mb-3"><strong className="d-block text-muted small">Original:</strong> <span className="text-break" style={{ fontSize: 15 }}>{viewing.source_text}</span></div>
                <div className="mb-3"><strong className="d-block text-muted small" style={{ color: '#4F46E5' }}>Translated:</strong> <span className="sv-answer" style={{ fontSize: 16, lineHeight: 1.8 }}>{viewing.translated_text}</span></div>
                <div className="text-muted small">{new Date(viewing.created_at || 0).toLocaleString()}</div>
                <div className="mt-3">
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => handleCopy(viewing.translated_text)}
                    style={{ borderRadius: 10 }}>
                    <i className="bi bi-copy me-1"></i> Copy Translation
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </StudyVersePage>
  );
}

export default LanguageTranslator;
