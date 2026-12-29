import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { quizAPI } from '../services/api';

const subjectIcons = {
  'python': 'bi-filetype-py',
  'java': 'bi-filetype-java',
  'javascript': 'bi-filetype-js',
  'html': 'bi-code-slash',
  'css': 'bi-brush',
  'sql': 'bi-database',
  'react': 'bi-react',
  'node': 'bi-node-plus',
  'c programming': 'bi-cpu',
  'c++': 'bi-cpu',
  'data structures': 'bi-diagram-3',
  'algorithms': 'bi-graph-up',
  'os': 'bi-hdd-stack',
  'networks': 'bi-globe2',
  'ai': 'bi-cpu',
  'ml': 'bi-gear-wide-connected',
  'aptitude': 'bi-calculator',
  'reasoning': 'bi-puzzle',
};

const DIFFICULTY_CATEGORIES = ['logical reasoning', 'quantitative aptitude', 'verbal ability'];
const DIFFICULTY_OPTIONS = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium_difficult', label: 'Medium & Difficult' },
];

function QuizList() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [difficultyByQuiz, setDifficultyByQuiz] = useState({});

  useEffect(() => {
    let cancelled = false;
    // Transient failures (e.g. serverless cold start) get one retry;
    // persistent failures stay on this page with an inline error instead
    // of the module appearing to exit. (401 expired-session handling is
    // left to the API interceptor.)
    (async () => {
      try {
        const res = await quizAPI.getAll();
        if (cancelled) return;
        setQuizzes(Array.isArray(res.data) ? res.data : (res.data?.quizzes || []));
        setError('');
      } catch (err) {
        if (cancelled) return;
        if (!err.response) {
          await new Promise((r) => setTimeout(r, 1500));
          if (cancelled) return;
          try {
            const res2 = await quizAPI.getAll();
            if (cancelled) return;
            setQuizzes(Array.isArray(res2.data) ? res2.data : (res2.data?.quizzes || []));
            setError('');
            return;
          } catch (e2) {
            if (!cancelled) setError('Quizzes could not be loaded right now. Please check your connection and try again.');
          }
        } else {
          setError('Quizzes could not be loaded right now. Please try again.');
        }
        console.error('Failed to load quizzes', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: '#f0f2f5' }}>
      <div className="spinner-border" style={{ width: 48, height: 48, color: '#4F46E5' }} role="status">
        <span className="visually-hidden">Loading...</span>
      </div>
    </div>
  );

  const getIcon = (title) => {
    const t = title.toLowerCase();
    const keys = Object.keys(subjectIcons);
    const found = keys.find(k => t.includes(k));
    return found ? subjectIcons[found] : 'bi-journal-text';
  };

  const filtered = quizzes.filter(q =>
    q.title.toLowerCase().includes(search.toLowerCase()) ||
    (q.description || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-vh-100" style={{ background: '#f0f2f5' }}>
      <div className="container py-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
          <div>
            <h4 className="fw-bold mb-1" style={{ fontSize: 22 }}>
              <i className="bi bi-journal-text me-2" style={{ color: '#4F46E5' }}></i>Available Quizzes
            </h4>
            <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>Test your knowledge across various subjects</p>
          </div>
          <div style={{ position: 'relative', width: 280, maxWidth: '100%' }}>
            <i className="bi bi-search" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', fontSize: 14, zIndex: 10 }}></i>
            <input type="text" className="form-control" placeholder="Search quizzes..." value={search} onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 36, borderRadius: 10, border: '2px solid #e5e7eb', fontSize: 13, height: 42 }} />
          </div>
        </div>
        {error && (
          <div className="alert alert-danger d-flex align-items-center gap-2 flex-wrap py-2 mb-3" style={{ fontSize: 13 }}>
            <i className="bi bi-exclamation-triangle me-1"></i><span className="flex-grow-1">{error}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" style={{ borderRadius: 8, fontSize: 12 }}
              onClick={() => window.location.reload()}>Retry</button>
          </div>
        )}
        {filtered.length === 0 ? (
          <div className="text-center py-5">
            <i className="bi bi-journal-x" style={{ fontSize: 48, color: '#d1d5db' }}></i>
            <p style={{ color: '#9ca3af', marginTop: 8 }}>{search ? 'No quizzes match your search.' : 'No quizzes available right now.'}</p>
          </div>
        ) : (
          <div className="row g-3">
            {filtered.map((quiz, idx) => (
              <div key={quiz.id} className="col-md-4" style={{ animation: `fadeInUp 0.4s ease ${idx * 0.05}s both` }}>
                <div className="card h-100" style={{ borderRadius: 16, border: 'none', overflow: 'hidden' }}>
                  <div style={{ height: 4, background: 'linear-gradient(90deg, #4F46E5, #7C3AED, #A78BFA)' }}></div>
                  <div className="card-body p-4 d-flex flex-column">
                    <div className="d-flex align-items-start gap-3 mb-3">
                      <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(79,70,229,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <i className={`bi ${getIcon(quiz.title)}`} style={{ fontSize: 20, color: '#4F46E5' }}></i>
                      </div>
                      <div className="flex-grow-1" style={{ minWidth: 0 }}>
                        <h5 className="fw-bold mb-1" style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{quiz.title}</h5>
                        <p style={{ color: '#6b7280', fontSize: 13, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {quiz.description || 'No description'}
                        </p>
                      </div>
                    </div>
                    <div className="d-flex justify-content-between align-items-center mt-auto">
                      <div className="d-flex gap-2">
                        <span className="badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>
                          <i className="bi bi-list-ol me-1"></i>{quiz.attempt_question_count || 30} Questions
                        </span>
                        <span className="badge" style={{ background: '#fef3c7', color: '#d97706', fontSize: 11 }}>
                          <i className="bi bi-clock me-1"></i>{quiz.time_limit || 40} min
                        </span>
                      </div>
                    </div>
                    {DIFFICULTY_CATEGORIES.includes((quiz.title || '').trim().toLowerCase()) && (
                      <div className="mt-3">
                        <div className="small fw-semibold mb-1" style={{ color: '#374151' }}>Select Difficulty Level</div>
                        <div className="d-flex gap-2">
                          {DIFFICULTY_OPTIONS.map((lvl) => {
                            const counts = quiz.difficulty_options || {};
                            const count = counts[lvl.id] ?? null;
                            const insufficient = count !== null && count < 30;
                            const active = (difficultyByQuiz[quiz.id] || 'medium_difficult') === lvl.id;
                            return (
                              <button key={lvl.id} type="button"
                                className="btn btn-sm flex-fill"
                                style={{
                                  borderRadius: 8, fontSize: 12, fontWeight: 600,
                                  background: active ? '#4F46E5' : '#eef2ff', color: active ? '#fff' : '#4338ca',
                                  border: '1px solid #c7d2fe',
                                }}
                                onClick={() => { setDifficultyByQuiz((p) => ({ ...p, [quiz.id]: lvl.id })); }}
                                onDoubleClick={() => navigate(`/quiz/${quiz.id}`, { state: { quizTitle: quiz.title, difficulty: lvl.id } })}>
                                {lvl.label}{count !== null ? ` (${count})` : ''}
                                {insufficient && <span className="d-block" style={{ fontSize: 9, fontWeight: 400 }}>&lt;30 questions</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <button className="btn w-100 mt-3" style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13, padding: '10px 16px' }}
                      onClick={() => navigate(`/quiz/${quiz.id}`, {
                        state: {
                          quizTitle: quiz.title,
                          difficulty: DIFFICULTY_CATEGORIES.includes((quiz.title || '').trim().toLowerCase())
                            ? (difficultyByQuiz[quiz.id] || 'medium_difficult') : undefined,
                        },
                      })}>
                      Start Assessment <i className="bi bi-arrows-fullscreen ms-1"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default QuizList;
