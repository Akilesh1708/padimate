import React, { useState, useRef } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

const DIFFICULTY_OPTIONS = [
  { value: 'beginner', label: 'Beginner', description: 'Foundational questions for those new to the topic.' },
  { value: 'intermediate', label: 'Intermediate', description: 'Questions for those with some practical experience.' },
  { value: 'advanced', label: 'Advanced', description: 'Deep technical questions for experienced professionals.' },
];

const TOPICS = [
  'Java', 'Python', 'C', 'C++', 'JavaScript', 'React', 'MERN Stack', 'DBMS', 'SQL',
  'Operating Systems', 'Computer Networks', 'Data Structures & Algorithms', 'AI/ML',
];

function InterviewPreparation() {
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('beginner');
  const [language, setLanguage] = useState('English');
  const [numQuestions, setNumQuestions] = useState('5');
  const [prep, setPrep] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('technical');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [userAnswer, setUserAnswer] = useState('');
  const [userAnswers, setUserAnswers] = useState({});
  const [showResults, setShowResults] = useState(false);

  const sections = [
    { key: 'technical', label: 'Technical Questions' },
    { key: 'hr', label: 'HR Questions' },
    { key: 'aptitude', label: 'Aptitude Questions' },
    { key: 'coding', label: 'Coding Questions' },
    { key: 'tips', label: 'Interview Tips' },
  ];

  const generatePrep = async () => {
    if (!topic.trim()) {
      setError('Please enter a topic.');
      return;
    }
    const nq = parseInt(numQuestions, 10);
    if (isNaN(nq) || nq < 1 || !Number.isInteger(nq)) {
      setError('Number of questions must be a positive whole number.');
      return;
    }
    setLoading(true);
    setError('');
    setPrep(null);
    setActiveSection('technical');
    setCurrentQuestionIndex(0);
    setShowAnswer(false);
    setUserAnswer('');
    setUserAnswers({});
    setShowResults(false);
    try {
      const res = await studyverseAPI.interviewPrepare({
        topic: topic.trim(),
        difficulty,
        language,
        num_questions: nq,
      });
      setPrep(res.data);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    generatePrep();
  };

  const currentSectionData = () => {
    if (!prep) return [];
    if (activeSection === 'technical') return prep.technical_questions || [];
    if (activeSection === 'hr') return prep.hr_questions || [];
    if (activeSection === 'aptitude') return prep.aptitude_questions || [];
    if (activeSection === 'coding') return prep.coding_questions || [];
    if (activeSection === 'tips') return prep.tips || [];
    return [];
  };

  const currentItem = () => {
    const items = currentSectionData();
    return items[currentQuestionIndex] || null;
  };

  const totalItems = () => currentSectionData().length;

  const nextQuestion = () => {
    const total = totalItems();
    if (currentQuestionIndex < total - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
      setShowAnswer(false);
      setUserAnswer('');
    }
  };

  const prevQuestion = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
      setShowAnswer(false);
      setUserAnswer('');
    }
  };

  const saveUserAnswer = (answer) => {
    const item = currentItem();
    if (!item) return;
    const key = `${activeSection}_${currentQuestionIndex}`;
    setUserAnswers((prev) => ({ ...prev, [key]: answer || '' }));
    setUserAnswer(answer || '');
  };

  const renderItem = (item) => {
    if (!item) return null;
    if (activeSection === 'coding') {
      return (
        <>
          <p className="mb-2 fw-semibold">{item.question}</p>
          <p className="mb-1 text-muted"><strong>Language:</strong> {item.language || 'Not specified'}</p>
          <p className="mb-2"><strong>Explanation:</strong> {item.explanation || 'No explanation provided.'}</p>
          {showAnswer && (
            <div className="alert alert-info py-2" style={{ fontSize: 13 }}>
              <strong>Sample Answer:</strong> {item.answer || 'No answer provided.'}
            </div>
          )}
        </>
      );
    }
    return (
      <>
        <p className="mb-2 fw-semibold">{item.question}</p>
        {showAnswer && (
          <div className="alert alert-info py-2" style={{ fontSize: 13 }}>
            <strong>Answer:</strong> {item.answer || 'No answer provided.'}
          </div>
        )}
      </>
    );
  };

  const handleCopy = () => {
    const item = currentItem();
    if (!item) return;
    const text = item.answer || '';
    navigator.clipboard.writeText(text).then(() => {
      const prev = error;
      setError('Answer copied to clipboard!');
      setTimeout(() => setError(prev), 2500);
    });
  };

  const downloadPDF = () => {
    if (!prep) return;
    const content = `
Interview Preparation - ${prep.topic}
Difficulty: ${prep.difficulty}
Language: ${prep.language}

Technical Questions:
${(prep.technical_questions || []).map((q, i) => `${i + 1}. ${q.question}\nAnswer: ${q.answer}\n`).join('\n')}

HR Questions:
${(prep.hr_questions || []).map((q, i) => `${i + 1}. ${q.question}\nAnswer: ${q.answer}\n`).join('\n')}

Aptitude Questions:
${(prep.aptitude_questions || []).map((q, i) => `${i + 1}. ${q.question}\nAnswer: ${q.answer}\n`).join('\n')}

Coding Questions:
${(prep.coding_questions || []).map((q, i) => `${i + 1}. ${q.question}\nAnswer: ${q.answer}\n`).join('\n')}

Tips:
${(prep.tips || []).map((t, i) => `${i + 1}. ${t}\n`).join('\n')}
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview_prep_${prep.topic}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const calculateScore = () => {
    let correct = 0;
    let total = 0;
    const sectionsData = [
      prep.technical_questions || [],
      prep.hr_questions || [],
      prep.aptitude_questions || [],
      prep.coding_questions || [],
    ];
    sectionsData.forEach((section) => {
      section.forEach((item, index) => {
        total++;
        const key = `${section === prep.technical_questions ? 'technical' : section === prep.hr_questions ? 'hr' : section === prep.aptitude_questions ? 'aptitude' : 'coding'}_${index}`;
        const userAns = userAnswers[key] || '';
        const correctAns = item.answer || '';
        if (userAns.toLowerCase().trim() === correctAns.toLowerCase().trim()) {
          correct++;
        }
      });
    });
    return { correct, total };
  };

  const showFinalResults = () => {
    setShowResults(true);
  };

  const resetPractice = () => {
    setCurrentQuestionIndex(0);
    setShowAnswer(false);
    setUserAnswer('');
    setUserAnswers({});
    setShowResults(false);
    setActiveSection('technical');
  };

  const scoreResult = prep ? calculateScore() : { correct: 0, total: 0 };

  return (
    <StudyVersePage emoji="💼" icon="bi-briefcase" title="Interview Preparation"
      description="Technical and HR interview preparation with questions, answers and mock practice.">
      <form onSubmit={handleGenerate}>
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label fw-semibold">Topic</label>
                <div className="d-flex">
                  <select className="form-select" value={topic} onChange={(e) => setTopic(e.target.value)} disabled={loading}
                    style={{ flex: 1 }}>
                    <option value="">Select or type a topic</option>
                    {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input className="form-control ms-2" value={topic} onChange={(e) => setTopic(e.target.value)}
                    placeholder="or type topic" disabled={loading} style={{ maxWidth: 150 }} />
                </div>
              </div>
              <div className="col-md-2">
                <label className="form-label fw-semibold">Difficulty</label>
                <select className="form-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={loading}>
                  {DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label fw-semibold">Number of Questions</label>
                <input
                  type="number"
                  className="form-control"
                  value={numQuestions}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9]/g, '');
                    setNumQuestions(v);
                  }}
                  placeholder="e.g. 22"
                  min="1"
                  disabled={loading}
                />
              </div>
              <div className="col-md-2 d-grid">
                <button type="submit" className="btn btn-primary" disabled={loading || !topic.trim() || !/^\d+$/.test(numQuestions)}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                  {loading ? <><LoadingSpinner small />Generating</> : <><i className="bi bi-magic me-1"></i>Generate</>}
                </button>
              </div>
              <div className="col-md-2">
                <label className="form-label fw-semibold">Language</label>
                <select className="form-select" value={language} onChange={(e) => setLanguage(e.target.value)} disabled={loading}>
                  <option value="English">English</option>
                  <option value="Tamil">Tamil</option>
                </select>
              </div>
            </div>

            <div className="mt-3 d-flex gap-2 flex-wrap">
              <span className="text-muted" style={{ fontSize: 12 }}>Try:</span>
              {['Java', 'Python', 'React', 'DBMS', 'DSA'].map((t) => (
                <button type="button" key={t} className="sv-chip" onClick={() => setTopic(t)} disabled={loading}>{t}</button>
              ))}
            </div>
          </div>
        </div>
      </form>

      {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
      {loading && <div className="text-center py-5"><LoadingSpinner /></div>}

      {showResults && prep && !loading && (
        <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4 text-center">
            <h4 className="fw-bold mb-3" style={{ fontSize: 20 }}>Practice Complete!</h4>
            <div className="mb-4">
              <div className="d-flex justify-content-center">
                <span className="display-4 fw-bold" style={{ color: '#4F46E5' }}>{scoreResult.correct}</span>
                <span className="text-muted" style={{ fontSize: 18, marginLeft: 5 }}>/</span>
                <span className="display-4 fw-bold" style={{ color: '#374151' }}>{scoreResult.total}</span>
              </div>
              <p className="mb-0 mt-2" style={{ fontSize: 14 }}>Questions Answered Correctly</p>
            </div>
            <div className="progress mb-3" style={{ height: 20, backgroundColor: '#e5e7eb' }}>
              <div className="progress-bar" role="progressbar"
                style={{ width: `${(scoreResult.correct / scoreResult.total * 100)}%`, backgroundColor: '#4F46E5' }}
                aria-valuenow={scoreResult.correct} aria-valuemin={0} aria-valuemax={scoreResult.total}>
              </div>
            </div>
            <div className="mt-3">
              <p className="mb-2" style={{ fontSize: 14, color: '#6b7280' }}>
                {scoreResult.correct === scoreResult.total
                  ? 'Excellent! You answered all questions correctly.'
                  : scoreResult.correct >= scoreResult.total * 0.7
                    ? 'Great job! You have a strong understanding of this topic.'
                    : scoreResult.correct >= scoreResult.total * 0.4
                      ? 'Good effort! Review the areas where you struggled.'
                      : 'Keep practicing! Review the answers and try again.'}
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={resetPractice}
              style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13, padding: '10px 24px' }}>
              <i className="bi bi-arrow-clockwise me-1"></i> Practice Again
            </button>
          </div>
        </div>
      )}

      {prep && !loading && !showResults && (
        <>
          <div className="card mb-3" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-3">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="fw-bold mb-0" style={{ fontSize: 14 }}>{prep.topic}</h6>
                <span className="badge bg-primary" style={{ fontSize: 11 }}>{prep.difficulty}</span>
                <span className="badge bg-info text-dark" style={{ fontSize: 11 }}>{prep.language}</span>
              </div>
              <div className="d-flex gap-2">
                {sections.map((sec) => (
                  <button key={sec.key} type="button" className={`btn btn-sm ${activeSection === sec.key ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => { setActiveSection(sec.key); setCurrentQuestionIndex(0); setShowAnswer(false); setUserAnswer(''); }}
                    style={{ borderRadius: 8, fontSize: 12, padding: '6px 14px' }}>{sec.label}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="card" style={{ borderRadius: 16, border: 'none' }}>
            <div className="card-body p-4">
              <div className="mb-3">
                <h6 className="fw-bold mb-2" style={{ fontSize: 15 }}>{sections.find((s) => s.key === activeSection)?.label}</h6>
                {currentItem() ? (
                  <div className="p-3 rounded-3" style={{ background: '#f8f9fc', border: '1px solid rgba(79,70,229,0.1)' }}>
                    {renderItem(currentItem())}
                    {!showAnswer && (
                      <div className="mt-3 d-flex gap-2">
                        <div className="flex-grow-1">
                          <label className="form-label fw-semibold mb-1">Your Answer:</label>
                          <textarea className="form-control" rows={2} value={userAnswer}
                            onChange={(e) => saveUserAnswer(e.target.value)}
                            placeholder="Type your answer here..." disabled={loading} />
                        </div>
                        <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setShowAnswer(true)}
                          style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12 }}>
                          <i className="bi bi-lightbulb me-1"></i> Show Answer
                        </button>
                        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleCopy}
                          style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12 }}>
                          <i className="bi bi-copy me-1"></i> Copy Answer
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-muted text-center py-3">No items available.</p>
                )}
              </div>
              <div className="d-flex justify-content-between align-items-center">
                <div className="text-muted small">
                  Question {currentQuestionIndex + 1} of {totalItems()}
                </div>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={prevQuestion} disabled={currentQuestionIndex === 0}
                    style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12 }}>
                    <i className="bi bi-arrow-left me-1"></i> Previous
                  </button>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={nextQuestion} disabled={currentQuestionIndex >= totalItems() - 1 || totalItems() === 0}
                    style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12 }}>
                    Next <i className="bi bi-arrow-right me-1"></i>
                  </button>
                </div>
                {currentQuestionIndex === totalItems() - 1 && totalItems() > 0 ? (
                  <button type="button" className="btn btn-sm btn-success" onClick={showFinalResults}
                    style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12 }}>
                    <i className="bi bi-check2 me-1"></i> See Results
                  </button>
                ) : (
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={downloadPDF}
                    style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12 }}>
                    <i className="bi bi-download me-1"></i> Download as PDF
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </StudyVersePage>
  );
}

export default InterviewPreparation;
