import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { getUser } from '../services/auth';
import { reportAPI } from '../services/api';

function QuizResult() {
  const location = useLocation();
  const navigate = useNavigate();
  const { result, quizTitle, questions } = location.state || {};
  const user = getUser();
  const [showAll, setShowAll] = useState(false);

  if (!result) {
    return (
      <div className="text-center p-5" style={{ background: '#f0f2f5', minHeight: '100vh', paddingTop: 80 }}>
        <i className="bi bi-inbox display-3" style={{ color: '#d1d5db' }}></i>
        <p className="mt-3" style={{ color: '#9ca3af' }}>No result data.</p>
        <Link to="/quizzes" className="btn btn-primary rounded-pill px-4" style={{ borderRadius: 10, fontSize: 13 }}>Take a quiz</Link>
      </div>
    );
  }

  // ---- Disqualified (malpractice) assessment: dedicated screen, no score ----
  const isMalpractice = result.is_malpractice === true
    || result.status === 'MALPRACTICE'
    || result.assessment_status === 'DISQUALIFIED';

  if (isMalpractice) {
    const VIOLATION_LABELS = {
      tab_switch: 'Tab switching detected',
      window_switch: 'Window switching detected',
      fullscreen_exit: 'Full-screen mode exited',
      visibility_hidden: 'Page became inactive',
      copy_paste: 'Copy/paste is not allowed during the assessment',
      right_click: 'Right-click is disabled during the assessment',
      client_reported_termination: 'Disqualification threshold reached',
    };
    const parseUtc = (v) => {
      if (!v) return null;
      let s = String(v).trim();
      if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? null : d;
    };
    const fmtDateTime = (v) => {
      const d = parseUtc(v);
      return d ? d.toLocaleString() : (v || '—');
    };
    const secs = Math.round(result.time_taken_seconds ?? result.response_time ?? 0);
    const timeTaken = secs >= 60
      ? `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`
      : `${secs}s`;
    const violationDetails = Array.isArray(result.violation_details) ? result.violation_details : [];
    const totalViolations = result.violation_count ?? violationDetails.length;
    const quizId = location.pathname.split('/').pop();

    return (
      <div style={{ background: '#f0f2f5', minHeight: '100vh' }}>
        <div className="container py-4">
          <div className="row justify-content-center">
            <div className="col-lg-8">
              <div className="card mb-4" style={{ borderRadius: 16, border: '2px solid #EF4444', background: '#fef2f2', overflow: 'hidden' }}>
                <div style={{ height: 6, background: '#EF4444' }}></div>
                <div className="card-body p-4 p-md-5 text-center">
                  <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: 56, color: '#DC2626' }}></i>
                  <h3 className="fw-bold mt-3 mb-2" style={{ color: '#991B1B', fontSize: 22 }}>MALPRACTICE DETECTED</h3>
                  <p style={{ color: '#7F1D1D', fontSize: 14, marginBottom: 24 }}>
                    Your assessment has been disqualified due to violation of examination rules.
                  </p>

                  <div className="text-start mx-auto" style={{ maxWidth: 480 }}>
                    <div className="d-flex justify-content-between py-2" style={{ borderBottom: '1px solid #fecaca' }}>
                      <span style={{ fontSize: 13, color: '#991B1B' }}>Assessment</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#7F1D1D' }}>{result.quiz_title || quizTitle || 'Quiz'}</span>
                    </div>
                    <div className="d-flex justify-content-between py-2" style={{ borderBottom: '1px solid #fecaca' }}>
                      <span style={{ fontSize: 13, color: '#991B1B' }}>Status</span>
                      <span className="badge bg-danger" style={{ fontSize: 12 }}>DISQUALIFIED</span>
                    </div>
                    <div className="d-flex justify-content-between py-2" style={{ borderBottom: '1px solid #fecaca' }}>
                      <span style={{ fontSize: 13, color: '#991B1B' }}>Total Violations</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#7F1D1D' }}>{totalViolations}</span>
                    </div>
                    <div className="d-flex justify-content-between py-2" style={{ borderBottom: '1px solid #fecaca' }}>
                      <span style={{ fontSize: 13, color: '#991B1B' }}>Assessment Date</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#7F1D1D' }}>{fmtDateTime(result.assessment_date || result.attempted_at || result.submitted_at)}</span>
                    </div>
                    <div className="d-flex justify-content-between py-2">
                      <span style={{ fontSize: 13, color: '#991B1B' }}>Time Taken Before Disqualification</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#7F1D1D' }}>{timeTaken}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card mb-4" style={{ borderRadius: 16, border: '1px solid #fecaca', background: '#fff' }}>
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-3" style={{ fontSize: 15, color: '#991B1B' }}>
                    <i className="bi bi-list-ul me-2"></i>Violation Details
                  </h5>
                  {violationDetails.length > 0 ? (
                    violationDetails.map((v, i) => (
                      <div key={i} className="d-flex justify-content-between align-items-center py-2" style={{ borderBottom: i < violationDetails.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                        <span style={{ fontSize: 13, color: '#374151' }}>
                          <span className="fw-bold me-2">Violation {i + 1}</span>
                          {VIOLATION_LABELS[v.event_type] || v.event_type || 'Violation detected'}
                        </span>
                        <span className="text-muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtDateTime(v.created_at || v.timestamp)}</span>
                      </div>
                    ))
                  ) : (
                    <p className="mb-1" style={{ fontSize: 13, color: '#6b7280' }}>
                      {result.malpractice_reason || 'Disqualification threshold reached.'}
                    </p>
                  )}
                  {result.malpractice_reason && violationDetails.length > 0 && (
                    <p className="mt-3 mb-0" style={{ fontSize: 12, color: '#9ca3af' }}>{result.malpractice_reason}</p>
                  )}
                </div>
              </div>

              <div className="d-flex flex-wrap gap-2 justify-content-center mb-4">
                <button className="btn rounded-pill px-4" onClick={() => navigate('/dashboard')}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', fontSize: 13 }}>
                  <i className="bi bi-speedometer2 me-1"></i>Dashboard
                </button>
                <button className="btn rounded-pill px-4" onClick={() => navigate(`/quiz/${quizId}`)}
                  style={{ border: '2px solid #e5e7eb', color: '#374151', background: '#fff', fontSize: 13 }}>
                  <i className="bi bi-arrow-clockwise me-1"></i>Retake Quiz
                </button>
                <a className="btn rounded-pill px-4" href={reportAPI.download(user?.id)} target="_blank" rel="noopener noreferrer"
                  style={{ border: '2px solid #EF4444', color: '#EF4444', background: '#fff', fontSize: 13 }}>
                  <i className="bi bi-filetype-pdf me-1"></i>Download PDF
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const gradeColor = result.score >= 80 ? '#10B981' : result.score >= 50 ? '#F59E0B' : '#EF4444';
  const gradeIcon = result.score >= 80 ? 'bi-emoji-smile' : result.score >= 50 ? 'bi-emoji-neutral' : 'bi-emoji-frown';
  const level = result.score >= 80 ? 'Advanced' : result.score >= 50 ? 'Intermediate' : 'Beginner';

  const weakTopics = Object.entries(result.topic_mastery || {})
    .filter(([, pct]) => pct < 60)
    .map(([topic]) => topic);

  const questionsMap = {};
  if (questions) {
    for (const q of questions) {
      questionsMap[q.id] = q;
    }
  }

  const getOptionText = (questionId, optionKey) => {
    const q = questionsMap[questionId];
    if (q && q.options && q.options[optionKey]) return q.options[optionKey];
    return optionKey;
  };

  const getScoreMessage = () => {
    if (result.score >= 80) return 'Excellent! Keep up the great work!';
    if (result.score >= 60) return 'Good job! A little more practice will make you perfect.';
    if (result.score >= 40) return 'Keep trying! Review the topics below and try again.';
    return 'Don\'t give up! Practice makes progress.';
  };

  const handleOpenTutor = () => {
    const msg = encodeURIComponent('Explain the questions I answered incorrectly.');
    navigate(`/tutor?q=${msg}`);
  };

  const handleYouTubeSearch = (topic) => {
    window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(topic + ' tutorial')}`, '_blank');
  };

  const handleRetake = () => {
    const quizId = location.pathname.split('/').pop();
    navigate(`/quiz/${quizId}`);
  };

  const questionList = showAll ? result.details : result.details.slice(0, 5);

  return (
    <div style={{ background: '#f0f2f5', minHeight: '100vh' }}>
      <div className="container py-4">
        <div className="row justify-content-center">
          <div className="col-lg-8">
            <div className="card mb-4" style={{ borderRadius: 16, border: 'none', overflow: 'hidden' }}>
              <div style={{ height: 6, background: `linear-gradient(90deg, #10B981 0%, ${gradeColor} 100%)` }}></div>
              <div className="card-body p-4 p-md-5 text-center">
                <i className={`bi ${gradeIcon}`} style={{ fontSize: 52, color: gradeColor }}></i>
                <h3 className="fw-bold mt-2 mb-1" style={{ fontSize: 20 }}>{quizTitle || 'Quiz'} - Review</h3>
                <p style={{ color: '#6b7280', fontSize: 14, marginBottom: 24 }}>{getScoreMessage()}</p>

                <div className="d-inline-block p-4 rounded-4 mb-3" style={{ background: `${gradeColor}10`, minWidth: 200 }}>
                  <div style={{ fontSize: 40, fontWeight: 700, color: gradeColor, lineHeight: 1 }}>{result.score?.toFixed(1)}%</div>
                  <div style={{ fontSize: 13, color: gradeColor, opacity: 0.8 }}>Overall Score</div>
                </div>

                <div className="row g-2 g-md-3 justify-content-center mt-2">
                  {(() => {
                    const unanswered = result.unanswered_questions ?? (result.details || []).filter(d => !d.user_answer).length;
                    const wrong = result.wrong_answers ?? Math.max(0, (result.incorrect_answers || 0) - unanswered);
                    const attempted = (result.total_questions || 0) - unanswered;
                    const secs = Math.round(result.response_time || 0);
                    const timeTaken = secs >= 60
                      ? `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`
                      : `${secs}s`;
                    return [
                      { label: 'Total Questions', value: result.total_questions, color: '#6b7280', icon: 'bi-list-ol' },
                      { label: 'Attempted', value: attempted, color: '#6b7280', icon: 'bi-check2-circle' },
                      { label: 'Correct', value: result.correct_answers, color: '#10B981', icon: 'bi-check-lg' },
                      { label: 'Wrong', value: wrong, color: '#EF4444', icon: 'bi-x-lg' },
                      { label: 'Unanswered', value: unanswered, color: '#F59E0B', icon: 'bi-question-circle' },
                      { label: 'Percentage', value: `${result.score?.toFixed(1)}%`, color: gradeColor, icon: 'bi-pie-chart' },
                      { label: 'Time Taken', value: timeTaken, color: '#6b7280', icon: 'bi-clock' },
                      { label: 'Learning Level', value: level, color: gradeColor, icon: 'bi-graph-up-arrow' },
                    ];
                  })().map((s, i) => (
                    <div key={i} className="col-4 col-md-3">
                      <div className="p-2 p-md-3 rounded-3 h-100" style={{ background: `${s.color}08`, border: `1px solid ${s.color}15` }}>
                        <i className={`bi ${s.icon}`} style={{ fontSize: 16, color: s.color }}></i>
                        <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>{s.label}</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: s.color }}>{s.value}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2 justify-content-center mb-4">
              <button className="btn rounded-pill px-4" onClick={() => navigate('/dashboard')}
                style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', fontSize: 13 }}>
                <i className="bi bi-speedometer2 me-1"></i>Dashboard
              </button>
              <button className="btn rounded-pill px-4" onClick={handleRetake} style={{ border: '2px solid #e5e7eb', color: '#374151', background: '#fff', fontSize: 13 }}>
                <i className="bi bi-arrow-clockwise me-1"></i>Retake Quiz
              </button>
              <a className="btn rounded-pill px-4" href={reportAPI.download(user?.id)} target="_blank" rel="noopener noreferrer"
                style={{ border: '2px solid #EF4444', color: '#EF4444', background: '#fff', fontSize: 13 }}>
                <i className="bi bi-filetype-pdf me-1"></i>Download PDF
              </a>
            </div>

            {result.details && result.details.length > 0 && (
              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-header bg-transparent border-0 pt-4 px-4 d-flex justify-content-between align-items-center">
                  <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>
                    <i className="bi bi-question-circle me-1" style={{ color: '#4F46E5' }}></i>Question Review
                  </h5>
                  <span className="badge" style={{ background: '#f3f4f6', color: '#374151', fontSize: 12 }}>{result.correct_answers}/{result.total_questions} Correct</span>
                </div>
                <div className="card-body p-4">
                  {questionList.map((d, i) => {
                    const qData = questionsMap[d.question_id];
                    return (
                      <div key={i} className="p-3 p-md-4 rounded-4 mb-3" style={{
                        background: d.is_correct ? '#f0fdf4' : '#fef2f2',
                        border: `1px solid ${d.is_correct ? '#bbf7d0' : '#fecaca'}`,
                      }}>
                        <div className="d-flex align-items-start gap-2 mb-2">
                          <span className={`badge rounded-pill ${d.is_correct ? 'bg-success' : 'bg-danger'}`} style={{ fontSize: 11, flexShrink: 0 }}>
                            Q{i + 1}
                          </span>
                          <div className="flex-grow-1">
                            <div style={{ fontSize: 14, fontWeight: 600, color: '#1f2937', marginBottom: 2 }}>{d.question_text}</div>
                            <div style={{ fontSize: 12, color: '#9ca3af' }}>
                              {d.topic && <span className="me-2"><i className="bi bi-tag me-1"></i>{d.topic}</span>}
                              {d.difficulty && <span className={`badge bg-opacity-10`} style={{
                                background: d.difficulty === 'easy' ? '#dcfce7' : d.difficulty === 'hard' ? '#fee2e2' : '#fef3c7',
                                color: d.difficulty === 'easy' ? '#16a34a' : d.difficulty === 'hard' ? '#dc2626' : '#d97706',
                                fontSize: 10,
                              }}>{d.difficulty}</span>}
                            </div>
                          </div>
                          <span className={`badge rounded-pill ${d.is_correct ? 'bg-success' : d.user_answer ? 'bg-danger' : 'bg-warning'}`} style={{ fontSize: 11, flexShrink: 0 }}>
                            {d.is_correct ? 'Correct' : d.user_answer ? 'Wrong' : 'Not Answered'}
                          </span>
                        </div>

                        {qData && qData.options && (
                          <div className="row g-1 mt-2">
                            {['A', 'B', 'C', 'D'].map((opt) => {
                              const optText = qData.options[opt];
                              if (!optText) return null;
                              const isUserAnswer = d.user_answer === opt;
                              const isCorrectAnswer = d.correct_answer === opt;
                              let bg = 'transparent';
                              let border = '1px solid #e5e7eb';
                              let textColor = '#6b7280';
                              if (isCorrectAnswer) { bg = '#bbf7d0'; border = '1px solid #22c55e'; textColor = '#166534'; }
                              if (isUserAnswer && !d.is_correct) { bg = '#fecaca'; border = '1px solid #EF4444'; textColor = '#991b1b'; }
                              return (
                                <div key={opt} className="col-12 col-md-6">
                                  <div style={{ padding: '6px 10px', borderRadius: 8, background: bg, border, fontSize: 13, color: textColor }}>
                                    <span className="fw-bold me-2">{opt}.</span>{optText}
                                    {isCorrectAnswer && <i className="bi bi-check-circle-fill ms-1" style={{ color: '#22c55e', fontSize: 12 }}></i>}
                                    {isUserAnswer && !d.is_correct && <i className="bi bi-x-circle-fill ms-1" style={{ color: '#EF4444', fontSize: 12 }}></i>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {!d.is_correct && (
                          <div className="mt-3 p-3 rounded-3" style={{ background: '#fefce8', border: '1px solid #fde68a' }}>
                            <div style={{ fontSize: 13, color: '#92400e', marginBottom: 4 }}>
                              <strong>Correct Answer: </strong>
                              <span className="fw-bold" style={{ color: '#16a34a' }}>{d.correct_answer}. {getOptionText(d.question_id, d.correct_answer)}</span>
                            </div>
                            {d.explanation && (
                              <div style={{ fontSize: 13, color: '#92400e', lineHeight: 1.5 }}>
                                <strong>Explanation: </strong>{d.explanation}
                              </div>
                            )}
                            <div style={{ fontSize: 12, color: '#a16207', marginTop: 4 }}>
                              <i className="bi bi-lightbulb me-1"></i>Tip: Watch a tutorial on <strong>{d.topic || 'this topic'}</strong> to strengthen your understanding.
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {result.details.length > 5 && (
                    <div className="text-center mt-2">
                      <button className="btn btn-sm rounded-pill px-4" onClick={() => setShowAll(!showAll)}
                        style={{ border: '2px solid #4F46E5', color: '#4F46E5', background: 'transparent', fontSize: 13 }}>
                        <i className={`bi ${showAll ? 'bi-chevron-up' : 'bi-chevron-down'} me-1`}></i>
                        {showAll ? 'Show Less' : `Show All (${result.details.length} Questions)`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="card mb-4" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.15)', background: 'linear-gradient(135deg, rgba(79,70,229,0.04), rgba(124,58,237,0.04))' }}>
              <div className="card-body p-4">
                <h5 className="fw-bold mb-1" style={{ fontSize: 16 }}><i className="bi bi-robot me-1" style={{ color: '#4F46E5' }}></i>AI Recommendations</h5>
                <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 16 }}>Personalized learning suggestions based on your performance</p>

                {weakTopics.length > 0 && (
                  <div className="mb-3">
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#EF4444', marginBottom: 6 }}>
                      <i className="bi bi-exclamation-triangle me-1"></i>Weak Topics to Improve
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      {weakTopics.map((t, i) => (
                        <button key={i} className="btn btn-sm rounded-pill" onClick={() => handleYouTubeSearch(t)}
                          style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: 12 }}>
                          <i className="bi bi-youtube me-1"></i>{t}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {weakTopics.length > 0 && (
                  <div className="mb-3">
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#4F46E5', marginBottom: 6 }}>
                      <i className="bi bi-journal-text me-1"></i>Recommended Practice
                    </div>
                    <Link to="/quizzes" className="btn btn-sm rounded-pill" style={{ background: '#eef2ff', border: '1px solid #c7d2fe', color: '#4F46E5', fontSize: 12 }}>
                      <i className="bi bi-pencil-square me-1"></i>Take a quiz on weak topics
                    </Link>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#7C3AED', marginBottom: 6 }}>
                    <i className="bi bi-chat-dots me-1"></i>Need Help?
                  </div>
                  <button className="btn btn-sm rounded-pill" onClick={handleOpenTutor}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', fontSize: 12 }}>
                    <i className="bi bi-robot me-1"></i>Ask AI Tutor to explain incorrect answers
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default QuizResult;
