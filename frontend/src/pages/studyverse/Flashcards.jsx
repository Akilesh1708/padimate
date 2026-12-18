import React, { useState } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

function Flashcards() {
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(10);
  const [cards, setCards] = useState([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!topic.trim()) { setError('Please enter a topic.'); return; }
    setLoading(true);
    setError('');
    try {
      const res = await studyverseAPI.flashcards({ topic, count: Number(count) || 10 });
      setCards(res.data.flashcards || []);
      setIndex(0);
      setFlipped(false);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const move = (step) => {
    if (cards.length === 0) return;
    setFlipped(false);
    setIndex((prev) => (prev + step + cards.length) % cards.length);
  };

  const shuffle = () => {
    setCards((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
    setIndex(0);
    setFlipped(false);
  };

  const current = cards[index];

  return (
    <StudyVersePage emoji="🧠" icon="bi-layers" title="Flashcards"
      description="Generate bite-sized flashcards and flip through them for active recall practice.">
      <form onSubmit={handleGenerate}>
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-7">
                <label className="form-label fw-semibold">Topic</label>
                <input className="form-control" value={topic} onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. World War II, Calculus, Biology cells" disabled={loading} />
              </div>
              <div className="col-md-2">
                <label className="form-label fw-semibold">Cards</label>
                <input type="number" min="1" max="30" className="form-control" value={count} onChange={(e) => setCount(e.target.value)} disabled={loading} />
              </div>
              <div className="col-md-3 d-grid">
                <button type="submit" className="btn btn-primary" disabled={loading || !topic.trim()}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                  {loading ? <><LoadingSpinner small />Creating</> : <><i className="bi bi-layers me-1"></i>Generate Cards</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
      {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
      {loading && <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}><LoadingSpinner /></div>}
      {current && !loading && (
        <div className="card p-3 p-md-4" style={{ borderRadius: 18, border: 'none' }}>
          <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
            <span className="badge" style={{ background: 'rgba(79,70,229,0.1)', color: '#4F46E5', fontSize: 12 }}>
              Card {index + 1} of {cards.length}
            </span>
            <span style={{ fontSize: 12, color: '#9ca3af' }}><i className="bi bi-mouse me-1"></i>Click the card to flip</span>
          </div>
          <div className="sv-flip-scene" onClick={() => setFlipped((prev) => !prev)} style={{ cursor: 'pointer' }}>
            <div className="sv-flip-inner" style={{ transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)', transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)' }}>
              <div className="card sv-flip-face d-flex align-items-center justify-content-center p-4 text-center" style={{ background: '#fff' }}>
                <div>
                  <div className="mb-3" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: '#9ca3af' }}>Question</div>
                  <div className="fw-semibold" style={{ fontSize: 17, lineHeight: 1.6 }}>{current.question}</div>
                </div>
              </div>
              <div className="card sv-flip-face sv-flip-back d-flex align-items-center justify-content-center p-4 text-center">
                <div>
                  <div className="mb-3" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, opacity: 0.8 }}>Answer</div>
                  <div className="fw-semibold sv-answer" style={{ fontSize: 17, lineHeight: 1.6 }}>{current.answer}</div>
                </div>
              </div>
            </div>
          </div>
          <div className="d-flex justify-content-center gap-2 mt-4 flex-wrap">
            <button className="btn btn-outline-primary" onClick={() => move(-1)} style={{ borderRadius: 10, fontSize: 13 }}>
              <i className="bi bi-chevron-left me-1"></i>Previous
            </button>
            <button className="btn" onClick={() => setFlipped((prev) => !prev)}
              style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13 }}>
              <i className="bi bi-arrow-repeat me-1"></i>Flip
            </button>
            <button className="btn btn-outline-primary" onClick={() => move(1)} style={{ borderRadius: 10, fontSize: 13 }}>
              Next<i className="bi bi-chevron-right ms-1"></i>
            </button>
            <button className="btn btn-outline-secondary" onClick={shuffle} style={{ borderRadius: 10, fontSize: 13 }}>
              <i className="bi bi-shuffle me-1"></i>Shuffle
            </button>
          </div>
        </div>
      )}
      {!current && !loading && !error && (
        <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
          <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Enter a topic to create your flashcard deck.</p>
        </div>
      )}
    </StudyVersePage>
  );
}

export default Flashcards;
