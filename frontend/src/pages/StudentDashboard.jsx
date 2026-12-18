import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { studentAPI, collegeAPI } from '../services/api';
import { getUser } from '../services/auth';
import ScoreChart from '../components/Charts/ScoreChart';
import AccuracyChart from '../components/Charts/AccuracyChart';
import ResponseTimeChart from '../components/Charts/ResponseTimeChart';
import ImprovementChart from '../components/Charts/ImprovementChart';

function StudentDashboard() {
  const navigate = useNavigate();
  const user = getUser();
  const [data, setData] = useState(null);
  const [progress, setProgress] = useState([]);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState(null);
  const [gamification, setGamification] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [learningPath, setLearningPath] = useState(null);
  const [prediction, setPrediction] = useState(null);
  const [explanation, setExplanation] = useState(null);
  const [cognitiveProfile, setCognitiveProfile] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [showNotifications, setShowNotifications] = useState(false);
  const [myAssessments, setMyAssessments] = useState([]);

  useEffect(() => {
    if (!user?.id) return;
    collegeAPI.studentAssessments()
      .then((res) => setMyAssessments(res.data.assessments || []))
      .catch(() => setMyAssessments([]));
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    loadData();
    // Depend on the primitive id only: getUser() returns a fresh object every
    // render, so depending on `user` caused an infinite re-render loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const loadData = async () => {
    try {
      const [dashRes, progressRes, levelRes, gamificationRes, notifRes] = await Promise.all([
        studentAPI.getDashboard(user.id),
        studentAPI.getProgress(user.id),
        studentAPI.getLevel(user.id),
        studentAPI.getGamification(user.id),
        studentAPI.getNotifications(user.id),
      ]);
      setData(dashRes.data);
      setProgress(progressRes.data);
      setLevel(levelRes.data);
      setGamification(gamificationRes.data);
      setNotifications(notifRes.data);
      try { const pathRes = await studentAPI.getLearningPath(user.id); setLearningPath(pathRes.data.learning_path); } catch(e) {}
      try { const predRes = await studentAPI.getPrediction(user.id); setPrediction(predRes.data); } catch(e) {}
      try { const explainRes = await studentAPI.getExplanation(user.id); setExplanation(explainRes.data); } catch(e) {}
      try { const profileRes = await studentAPI.getCognitiveProfile(user.id); setCognitiveProfile(profileRes.data); } catch(e) {}
    } catch (err) {
      console.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async () => {
    try {
      const res = await studentAPI.analyze(user.id);
      setLevel({ level: res.data.learning_level });
      setExplanation(res.data.explanation);
      setPrediction(res.data.prediction);
      setCognitiveProfile(res.data.cognitive_profile);
      loadData();
    } catch (err) {
      alert('Take at least one quiz before analysis');
    }
  };

  if (loading) return (
    <div className="min-vh-100 pt-5" style={{ background: '#f0f2f5' }}>
      <div className="container">
        <div className="text-center py-5">
          <div className="spinner-border" role="status" style={{ width: '3rem', height: '3rem', color: '#4F46E5' }}></div>
          <p className="mt-3" style={{ color: '#6b7280' }}>Loading your learning dashboard...</p>
        </div>
      </div>
    </div>
  );

  if (!data) return <div className="text-center p-5">Please login again</div>;

  const levelColors = { Beginner: '#EF4444', Intermediate: '#F59E0B', Advanced: '#10B981', 'Not Assessed': '#9ca3af' };
  const levelIcon = { Beginner: 'bi-arrow-up-circle', Intermediate: 'bi-star', Advanced: 'bi-trophy', 'Not Assessed': 'bi-question-circle' };
  const currentLevel = level?.level || 'Not Assessed';

  const totalCorrect = progress.progress?.reduce((sum, p) => sum + (p.correct_answers || 0), 0) || 0;
  const totalIncorrect = progress.progress?.reduce((sum, p) => sum + (p.incorrect_answers || 0), 0) || 0;

  const stats = [
    { label: 'Quizzes', value: data.stats.total_quizzes, icon: 'bi-pencil-square', color: '#4F46E5', bg: 'rgba(79,70,229,0.1)' },
    { label: 'Avg Score', value: `${(data.stats.average_score || 0).toFixed(1)}%`, icon: 'bi-percent', color: '#10B981', bg: 'rgba(16,185,129,0.1)' },
    { label: 'Speed', value: data.stats.learning_speed?.toFixed(1) || '0', icon: 'bi-arrow-up-circle', color: '#3B82F6', bg: 'rgba(59,130,246,0.1)' },
    { label: 'Level', value: currentLevel, icon: levelIcon[currentLevel], color: levelColors[currentLevel], bg: `${levelColors[currentLevel]}15` },
  ];

  return (
    <div className="min-vh-100" style={{ background: '#f0f2f5' }}>
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
          <div className="d-flex align-items-center gap-3">
            <img src="/assets/padimate-logo.png" alt="PadiMate Logo" style={{ width: 52, height: 'auto', borderRadius: 14, objectFit: 'contain', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }} />
            <div>
              <h4 className="fw-bold mb-0" style={{ fontSize: 22 }}>Welcome, {user?.name}</h4>
              <p className="mb-0" style={{ color: '#6b7280', fontSize: 14 }}>Track your learning journey</p>
            </div>
          </div>
          <div className="d-flex gap-2 align-items-center">
            {gamification && (
              <div className="d-flex gap-3 rounded-pill px-3 py-2" style={{ background: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', fontSize: 13 }}>
                <span><i className="bi bi-trophy" style={{ color: '#F59E0B' }}></i> Lvl {gamification.level}</span>
                <span><i className="bi bi-star" style={{ color: '#4F46E5' }}></i> {gamification.xp} XP</span>
                <span><i className="bi bi-fire" style={{ color: '#EF4444' }}></i> {gamification.streak_days}d</span>
              </div>
            )}
            <div className="position-relative">
              <button className="btn position-relative" style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10, padding: '8px 12px' }} onClick={() => setShowNotifications(!showNotifications)}>
                <i className="bi bi-bell" style={{ color: '#6b7280' }}></i>
                {notifications.unread_count > 0 && (
                  <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill" style={{ fontSize: '0.6rem', background: '#EF4444' }}>
                    {notifications.unread_count}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="position-absolute end-0 mt-2 rounded-4 shadow-lg p-3" style={{ width: 350, zIndex: 1000, maxHeight: 400, overflowY: 'auto', background: '#fff', border: '1px solid rgba(0,0,0,0.06)' }}>
                  <h6 className="fw-bold mb-2" style={{ fontSize: 14 }}>Notifications</h6>
                  {notifications.notifications?.length === 0 ? <p style={{ color: '#9ca3af', fontSize: 13, margin: 0 }}>No notifications</p> :
                    notifications.notifications?.slice(0, 5).map((n, i) => (
                      <div key={i} className="p-2 rounded-3 mb-1" style={{ background: n.is_read ? 'transparent' : 'rgba(79,70,229,0.06)' }}>
                        <small className="fw-bold d-block" style={{ fontSize: 12 }}>{n.title}</small>
                        <small style={{ color: '#6b7280', fontSize: 12 }}>{n.message}</small>
                      </div>
                    ))
                  }
                  {notifications.notifications?.length > 5 && <span style={{ color: '#9ca3af', fontSize: 12 }}>Scroll for more</span>}
                </div>
              )}
            </div>
            <button className="btn" style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13 }} onClick={() => navigate('/quizzes')}>
              <i className="bi bi-pencil-square me-1"></i>Take Quiz
            </button>
          </div>
        </div>

        <ul className="nav nav-pills mb-4 gap-1 flex-nowrap overflow-auto pb-1" style={{ fontSize: 14 }}>
          {['overview', 'analytics', 'learning-path', 'predictions', 'badges'].map(tab => (
            <li className="nav-item" key={tab}>
              <button className={`nav-link ${activeTab === tab ? 'active' : ''}`} onClick={() => setActiveTab(tab)} style={{ whiteSpace: 'nowrap', fontSize: 13 }}>
                <i className={`bi ${tab === 'overview' ? 'bi-speedometer2' : tab === 'analytics' ? 'bi-graph-up' : tab === 'learning-path' ? 'bi-signpost-2' : tab === 'predictions' ? 'bi-cpu' : 'bi-award'} me-1`}></i>
                {tab === 'overview' ? 'Overview' : tab === 'analytics' ? 'Analytics' : tab === 'learning-path' ? 'Learning Path' : tab === 'predictions' ? 'AI Predictions' : 'Badges'}
              </button>
            </li>
          ))}
        </ul>

        {activeTab === 'overview' && (
          <>
            <div className="row g-3 mb-4">
              {stats.map((s, i) => (
                <div key={i} className="col-md-3 col-6" style={{ animation: `fadeInUp 0.4s ease ${i * 0.08}s both` }}>
                  <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
                    <div className="card-body text-center p-3">
                      <div className="rounded-circle p-2 d-inline-flex mb-2" style={{ background: s.bg }}>
                        <i className={`bi ${s.icon}`} style={{ fontSize: 20, color: s.color }}></i>
                      </div>
                      <h5 className="fw-bold mb-0" style={{ fontSize: 20, color: s.color }}>{s.value}</h5>
                      <small style={{ color: '#9ca3af', fontSize: 12 }}>{s.label}</small>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {currentLevel !== 'Not Assessed' && (
              <div className="card mb-4" style={{ borderRadius: 16, border: 'none', borderLeft: `4px solid ${levelColors[currentLevel]}`, overflow: 'hidden' }}>
                <div className="card-body p-4">
                  <div className="d-flex align-items-center">
                    <i className={`bi ${levelIcon[currentLevel]} fs-1 me-3`} style={{ color: levelColors[currentLevel] }}></i>
                    <div className="flex-grow-1">
                      <h5 className="fw-bold mb-1" style={{ fontSize: 16 }}>Learning Assessment: {currentLevel}</h5>
                      <p className="mb-0" style={{ color: '#6b7280', fontSize: 13 }}>{explanation?.reasons?.slice(0, 2).map(r => r.factor).join(', ') || ''}</p>
                    </div>
                    <button className="btn btn-sm" onClick={handleAnalyze} style={{ border: '2px solid #4F46E5', color: '#4F46E5', background: 'transparent', borderRadius: 8, fontSize: 12 }}>
                      <i className="bi bi-arrow-repeat me-1"></i>Re-analyze
                    </button>
                  </div>
                  {explanation?.feature_importance && (
                    <div className="mt-3">
                      <small className="fw-bold" style={{ color: '#6b7280', fontSize: 12 }}>Feature Importance:</small>
                      <div className="d-flex flex-wrap gap-2 mt-1">
                        {explanation.feature_importance.slice(0, 4).map((f, i) => (
                          <span key={i} className="badge" style={{ background: '#f3f4f6', color: '#374151', fontSize: 11, fontWeight: 500 }}>{f.feature}: {f.importance.toFixed(2)}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="row g-3 mb-4">
              <div className="col-md-8">
                <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <ImprovementChart data={progress.progress || []} />
                  </div>
                </div>
              </div>
              <div className="col-md-4">
                <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <AccuracyChart correct={totalCorrect} incorrect={totalIncorrect} />
                  </div>
                </div>
              </div>
            </div>

            <div className="card" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-header bg-transparent border-0 pt-4 px-4 d-flex justify-content-between align-items-center">
                <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}><i className="bi bi-clock-history me-2" style={{ color: '#4F46E5' }}></i>Recent Results</h5>
                <Link to="/report" className="btn btn-sm" style={{ border: '2px solid #4F46E5', color: '#4F46E5', background: 'transparent', borderRadius: 8, fontSize: 12 }}><i className="bi bi-download me-1"></i>Report</Link>
              </div>
              <div className="card-body p-4">
                {data.recent_results.length === 0 ? (
                  <div className="text-center py-4">
                    <i className="bi bi-journal-text" style={{ fontSize: 40, color: '#d1d5db' }}></i>
                    <p style={{ color: '#9ca3af', marginTop: 8 }}>No quizzes taken yet.</p>
                    <button className="btn btn-primary" onClick={() => navigate('/quizzes')} style={{ borderRadius: 10, fontSize: 13 }}>Take a Quiz</button>
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-hover">
                      <thead><tr><th>Quiz</th><th>Score</th><th>Accuracy</th><th>Time</th><th>Date</th></tr></thead>
                      <tbody>
                        {data.recent_results.slice(0, 5).map((r, i) => (
                          <tr key={i}>
                            <td style={{ fontSize: 13 }}>{r.quiz_title}</td>
                            <td><span className={`badge bg-${r.score >= 70 ? 'success' : r.score >= 40 ? 'warning' : 'danger'}`} style={{ fontSize: 11 }}>{r.score.toFixed(1)}%</span></td>
                            <td style={{ fontSize: 13 }}>{r.accuracy.toFixed(1)}%</td>
                            <td style={{ fontSize: 13 }}>{r.response_time.toFixed(0)}s</td>
                            <td style={{ fontSize: 13 }}>{new Date(r.attempted_at).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* My Assessments: college assessments assigned by the college admin */}
            <div className="card mt-4" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-header bg-transparent border-0 pt-4 px-4 d-flex justify-content-between align-items-center">
                <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}><i className="bi bi-mortarboard me-2" style={{ color: '#4F46E5' }}></i>My Assessments</h5>
                <Link to="/college-assessments" className="btn btn-sm" style={{ border: '2px solid #4F46E5', color: '#4F46E5', background: 'transparent', borderRadius: 8, fontSize: 12 }}><i className="bi bi-eye me-1"></i>View all</Link>
              </div>
              <div className="card-body p-4">
                {myAssessments.length === 0 ? (
                  <p className="mb-0 text-center py-2" style={{ color: '#9ca3af', fontSize: 13 }}>
                    No college assessments assigned yet. When your college admin publishes one for your department/year/section, it will appear here automatically.
                  </p>
                ) : myAssessments.map((a) => {
                  const statusMap = {
                    available: { label: 'Available', cls: 'bg-primary' },
                    upcoming: { label: 'Upcoming', cls: 'bg-warning text-dark' },
                    submitted: { label: 'Completed', cls: 'bg-success' },
                    ended: { label: 'Expired', cls: 'bg-secondary' },
                  };
                  const st = statusMap[a.status] || { label: a.status, cls: 'bg-secondary' };
                  const fmt = (v) => {
                    if (!v) return '—';
                    const s = String(v).trim();
                    const d = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(s) ? s : `${s}Z`);
                    return Number.isNaN(d.getTime()) ? s : d.toLocaleString();
                  };
                  return (
                    <div key={a.id} className="d-flex align-items-center gap-3 py-3 flex-wrap" style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <div className="flex-grow-1" style={{ minWidth: 220 }}>
                        <div className="fw-bold" style={{ fontSize: 14 }}>{a.name}</div>
                        <div className="text-muted" style={{ fontSize: 12.5 }}>
                          {a.subject || 'Assessment'} · {a.duration_minutes} minutes · {a.total_marks} marks<br />
                          {fmt(a.start_at)} → {fmt(a.end_at)}
                          {a.status === 'submitted' && a.result_visible && a.score !== undefined && (
                            <span className="fw-semibold" style={{ color: a.passed ? '#059669' : '#DC2626' }}> · Score: {a.score}/{a.total_marks} {a.passed ? '(Passed)' : '(Failed)'}</span>
                          )}
                        </div>
                      </div>
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                      <button type="button" className="btn btn-sm btn-primary" style={{ borderRadius: 8, fontSize: 12 }}
                        onClick={() => navigate('/college-assessments')}>
                        {a.status === 'submitted' ? 'View' : 'Start Assessment'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'analytics' && (
          <div className="row g-3">
            <div className="col-md-6">
              <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4"><ScoreChart data={progress.progress || []} /></div>
              </div>
            </div>
            <div className="col-md-6">
              <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4"><ResponseTimeChart data={progress.progress || []} /></div>
              </div>
            </div>
            {cognitiveProfile?.topic_mastery && (
              <div className="col-12">
                <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h6 className="fw-bold mb-3" style={{ fontSize: 14 }}>Topic-wise Performance</h6>
                    <div className="row g-2">
                      {Object.entries(cognitiveProfile.topic_mastery).map(([topic, score], i) => (
                        <div key={i} className="col-md-4 col-6">
                          <div className="p-3 rounded-3" style={{ background: score >= 80 ? '#ecfdf5' : score >= 50 ? '#fffbeb' : '#fef2f2' }}>
                            <div className="d-flex justify-content-between mb-1">
                              <small className="fw-bold" style={{ fontSize: 12 }}>{topic}</small>
                              <small className={`fw-bold`} style={{ fontSize: 12, color: score >= 80 ? '#10B981' : score >= 50 ? '#F59E0B' : '#EF4444' }}>{score}%</small>
                            </div>
                            <div className="progress" style={{ height: 6 }}>
                              <div className="progress-bar" style={{ width: `${score}%`, background: score >= 80 ? '#10B981' : score >= 50 ? '#F59E0B' : '#EF4444' }}></div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {cognitiveProfile?.weak_topics?.length > 0 && (
              <div className="col-12">
                <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h6 className="fw-bold mb-2" style={{ fontSize: 14, color: '#EF4444' }}><i className="bi bi-exclamation-triangle me-2"></i>Weak Topics</h6>
                    <div className="d-flex flex-wrap gap-2">
                      {cognitiveProfile.weak_topics.map((t, i) => <span key={i} className="badge" style={{ background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 500 }}>{t}</span>)}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {cognitiveProfile?.strong_topics?.length > 0 && (
              <div className="col-12">
                <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                  <div className="card-body p-4">
                    <h6 className="fw-bold mb-2" style={{ fontSize: 14, color: '#10B981' }}><i className="bi bi-check-circle me-2"></i>Strong Topics</h6>
                    <div className="d-flex flex-wrap gap-2">
                      {cognitiveProfile.strong_topics.map((t, i) => <span key={i} className="badge" style={{ background: '#ecfdf5', color: '#059669', fontSize: 12, fontWeight: 500 }}>{t}</span>)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'learning-path' && (
          <div className="row justify-content-center">
            <div className="col-md-8">
              <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <div className="d-flex justify-content-between align-items-center mb-4">
                    <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}><i className="bi bi-signpost-2 me-2" style={{ color: '#4F46E5' }}></i>Your Learning Roadmap</h5>
                    <button className="btn btn-sm" style={{ border: '2px solid #4F46E5', color: '#4F46E5', background: 'transparent', borderRadius: 8, fontSize: 12 }} onClick={async () => {
                      try { const res = await studentAPI.generateLearningPath(user.id); setLearningPath(res.data.learning_path); } catch(e) {}
                    }}><i className="bi bi-arrow-repeat me-1"></i>Regenerate</button>
                  </div>
                  {learningPath ? (
                    Object.entries(learningPath).map(([week, topics]) => (
                      <div key={week} className="mb-3">
                        <h6 className="fw-bold mb-2" style={{ color: '#4F46E5', fontSize: 14 }}><i className="bi bi-calendar-week me-1"></i>{week}</h6>
                        <div className="row g-2">
                          {topics.map((t, i) => (
                            <div key={i} className="col-md-6">
                              <div className={`p-3 rounded-3 d-flex align-items-center`} style={{ background: t.status === 'completed' ? '#ecfdf5' : '#f9fafb' }}>
                                <i className={`bi ${t.status === 'completed' ? 'bi-check-circle-fill' : 'bi-circle'} me-2`} style={{ color: t.status === 'completed' ? '#10B981' : '#d1d5db' }}></i>
                                <span style={{ fontSize: 13, textDecoration: t.status === 'completed' ? 'line-through' : 'none', color: t.status === 'completed' ? '#9ca3af' : '#374151' }}>{t.topic}</span>
                                {t.score && <span className="ms-auto badge" style={{ background: '#e0e7ff', color: '#4F46E5', fontSize: 11 }}>{t.score.toFixed(0)}%</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-4">
                      <i className="bi bi-map" style={{ fontSize: 40, color: '#d1d5db' }}></i>
                      <p className="mt-2" style={{ color: '#9ca3af' }}>Take a quiz to generate your personalized learning path.</p>
                      <button className="btn btn-primary" onClick={handleAnalyze} style={{ borderRadius: 10, fontSize: 13 }}>Generate Path</button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'predictions' && (
          <div className="row justify-content-center">
            <div className="col-md-8">
              {prediction ? (
                <>
                  <div className="row g-3 mb-4">
                    {[
                      { label: 'Predicted Score', value: `${prediction.predicted_score}%`, icon: 'bi-graph-up-arrow', color: '#4F46E5' },
                      { label: 'Pass Probability', value: `${prediction.pass_probability}%`, icon: 'bi-check-circle', color: '#10B981' },
                      { label: 'Risk Level', value: prediction.risk_level, icon: `bi-shield-${prediction.risk_level === 'Low' ? 'check' : prediction.risk_level === 'Medium' ? 'exclamation' : 'x'}`, color: prediction.risk_level === 'Low' ? '#10B981' : prediction.risk_level === 'Medium' ? '#F59E0B' : '#EF4444' },
                      { label: 'Expected Level', value: prediction.expected_level, icon: 'bi-arrow-up-circle', color: '#3B82F6' },
                    ].map((s, i) => (
                      <div key={i} className="col-md-3 col-6">
                        <div className="card h-100" style={{ borderRadius: 16, border: 'none' }}>
                          <div className="card-body text-center p-3">
                            <i className={`bi ${s.icon}`} style={{ fontSize: 24, color: s.color }}></i>
                            <h5 className="fw-bold mt-2 mb-0" style={{ color: s.color, fontSize: 18 }}>{s.value}</h5>
                            <small style={{ color: '#9ca3af', fontSize: 12 }}>{s.label}</small>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                    <div className="card-body p-4">
                      <h6 className="fw-bold mb-3" style={{ fontSize: 14, color: '#4F46E5' }}><i className="bi bi-cpu me-2"></i>AI Analysis Summary</h6>
                      <p style={{ fontSize: 14, color: '#374151' }}>Based on your performance trend, you are predicted to score <strong>{prediction.predicted_score}%</strong> in your next quiz with a <strong>{prediction.pass_probability}%</strong> probability of passing. Your risk level is <strong style={{ color: prediction.risk_level === 'Low' ? '#10B981' : prediction.risk_level === 'Medium' ? '#F59E0B' : '#EF4444' }}>{prediction.risk_level}</strong>.</p>
                      <p className="mb-0" style={{ fontSize: 14 }}>Expected improvement: <strong>{prediction.expected_improvement > 0 ? '+' : ''}{prediction.expected_improvement}%</strong>. Target level: <strong>{prediction.expected_level}</strong>.</p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-5">
                  <i className="bi bi-cpu" style={{ fontSize: 48, color: '#d1d5db' }}></i>
                  <p className="mt-2" style={{ color: '#9ca3af' }}>Take more quizzes to get AI predictions.</p>
                  <button className="btn btn-primary" onClick={handleAnalyze} style={{ borderRadius: 10, fontSize: 13 }}>Analyze Now</button>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'badges' && (
          <div className="row justify-content-center">
            <div className="col-md-8">
              <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}><i className="bi bi-award me-2" style={{ color: '#F59E0B' }}></i>Your Progress</h5>
                  </div>
                  {gamification && (
                    <div className="row g-3">
                      <div className="col-md-4 col-6">
                        <div className="text-center p-3 rounded-3" style={{ background: 'rgba(79,70,229,0.08)' }}>
                          <h3 className="fw-bold mb-0" style={{ color: '#4F46E5', fontSize: 24 }}>{gamification.xp}</h3>
                          <small style={{ color: '#6b7280' }}>XP Points</small>
                        </div>
                      </div>
                      <div className="col-md-4 col-6">
                        <div className="text-center p-3 rounded-3" style={{ background: 'rgba(245,158,11,0.08)' }}>
                          <h3 className="fw-bold mb-0" style={{ color: '#F59E0B', fontSize: 24 }}>{gamification.coins}</h3>
                          <small style={{ color: '#6b7280' }}>Coins</small>
                        </div>
                      </div>
                      <div className="col-md-4 col-6">
                        <div className="text-center p-3 rounded-3" style={{ background: 'rgba(239,68,68,0.08)' }}>
                          <h3 className="fw-bold mb-0" style={{ color: '#EF4444', fontSize: 24 }}>{gamification.streak_days}</h3>
                          <small style={{ color: '#6b7280' }}>Day Streak</small>
                        </div>
                      </div>
                    </div>
                  )}
                  {gamification && (
                    <div className="mt-3">
                      <div className="d-flex justify-content-between mb-1">
                        <small style={{ fontSize: 12, color: '#6b7280' }}>Level {gamification.level} Progress</small>
                        <small style={{ fontSize: 12, color: '#6b7280' }}>{gamification.xp_progress?.toFixed(0) || 0}%</small>
                      </div>
                      <div className="progress" style={{ height: 10 }}>
                        <div className="progress-bar" style={{ width: `${gamification.xp_progress || 0}%`, background: 'linear-gradient(135deg, #4F46E5, #7C3AED)' }}></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="card" style={{ borderRadius: 16, border: 'none' }}>
                <div className="card-body p-4">
                  <h5 className="fw-bold mb-3" style={{ fontSize: 16 }}><i className="bi bi-trophy me-2" style={{ color: '#F59E0B' }}></i>Badges & Achievements</h5>
                  {gamification?.badge_list?.length > 0 ? (
                    <div className="row g-2">
                      {gamification.badge_list.map((b, i) => (
                        <div key={i} className="col-md-4 col-6">
                          <div className="text-center p-3 rounded-3" style={{ background: '#f9fafb' }}>
                            <i className="bi bi-award-fill" style={{ fontSize: 28, color: '#F59E0B' }}></i>
                            <small className="fw-bold d-block mt-1" style={{ fontSize: 12 }}>{b.name}</small>
                            <small style={{ color: '#9ca3af', fontSize: 11 }}>{new Date(b.unlocked_at).toLocaleDateString()}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-4">
                      <i className="bi bi-trophy" style={{ fontSize: 48, color: '#d1d5db' }}></i>
                      <p style={{ color: '#9ca3af', marginTop: 8 }}>Complete quizzes to earn badges!</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default StudentDashboard;
