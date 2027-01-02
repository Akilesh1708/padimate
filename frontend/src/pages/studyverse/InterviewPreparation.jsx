import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { getApiError } from './StudyVerseMarkdown';
import './studyverse.css';
import './interview.css';
import './unified.css';

const ROLES = [
  { value: 'Software Engineer', topicHint: 'Data Structures, DBMS, OS', group: 'Engineering' },
  { value: 'Full Stack Developer', topicHint: 'JavaScript, React, APIs', group: 'Engineering' },
  { value: 'Frontend Developer', topicHint: 'HTML, CSS, JavaScript, React', group: 'Engineering' },
  { value: 'Backend Developer', topicHint: 'APIs, Databases, Python / Java', group: 'Engineering' },
  { value: 'Data Analyst', topicHint: 'SQL, Excel, Statistics', group: 'Data' },
  { value: 'Data Scientist', topicHint: 'Machine Learning, Python, Statistics', group: 'Data' },
  { value: 'AI / ML Engineer', topicHint: 'Deep Learning, Python, Math', group: 'Data' },
  { value: 'Cloud Engineer', topicHint: 'AWS, Linux, Networking', group: 'Infrastructure' },
  { value: 'DevOps Engineer', topicHint: 'CI/CD, Docker, Kubernetes', group: 'Infrastructure' },
  { value: 'Cybersecurity Analyst', topicHint: 'Networks, Security, Threats', group: 'Infrastructure' },
  { value: 'Testing / QA Engineer', topicHint: 'Manual Testing, Automation, Selenium', group: 'Infrastructure' },
  { value: 'Business Analyst', topicHint: 'Requirements, SQL, Communication', group: 'Business' },
  { value: 'HR Executive', topicHint: 'Recruitment, Communication, HR Policies', group: 'Business' },
  { value: 'Teacher / Lecturer', topicHint: 'Subject Knowledge, Communication, Classroom Management', group: 'Education' },
  { value: 'Custom role', topicHint: 'Type your own target role below', group: 'Other' },
];

const DIFFICULTIES = [
  { value: 'beginner', label: 'Beginner', hint: 'Basics & fundamentals', icon: 'bi-1-circle' },
  { value: 'intermediate', label: 'Intermediate', hint: 'Real project level', icon: 'bi-2-circle' },
  { value: 'advanced', label: 'Advanced', hint: 'Deep & scenario based', icon: 'bi-3-circle' },
];

const ROUNDS = [
  { key: 'technical', label: 'Technical', icon: 'bi-cpu', tone: 'blue' },
  { key: 'hr', label: 'HR', icon: 'bi-people', tone: 'violet' },
  { key: 'aptitude', label: 'Aptitude', icon: 'bi-puzzle', tone: 'amber' },
  { key: 'coding', label: 'Coding', icon: 'bi-code-slash', tone: 'green' },
];

const CATEGORY_FIELD = {
  technical: 'technical_questions',
  hr: 'hr_questions',
  aptitude: 'aptitude_questions',
  coding: 'coding_questions',
};

const ROUND_BY_KEY = ROUNDS.reduce((acc, item) => ({ ...acc, [item.key]: item }), {});
const STORAGE_KEY = 'padimate_interview_history_v1';

function loadSessions() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildQueue(data, categories) {
  const buckets = {};
  categories.forEach((key) => {
    const list = Array.isArray(data?.[CATEGORY_FIELD[key]]) ? data[CATEGORY_FIELD[key]] : [];
    buckets[key] = list.map((item, index) => ({
      id: `${key}-${index}`,
      category: key,
      question: item.question,
      answer: item.answer || '',
      explanation: item.explanation || '',
      tags: [item.category, item.language].filter(Boolean),
    }));
  });
  const queue = [];
  let added = true;
  let round = 0;
  while (added) {
    added = false;
    categories.forEach((key) => {
      if (buckets[key] && buckets[key][round]) {
        queue.push(buckets[key][round]);
        added = true;
      }
    });
    round += 1;
  }
  return queue;
}

function InterviewPreparation() {
  const [roleChoice, setRoleChoice] = useState('Software Engineer');
  const [customRole, setCustomRole] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [language, setLanguage] = useState('English');
  const [numQuestions, setNumQuestions] = useState(3);
  const [categories, setCategories] = useState(['technical', 'hr', 'aptitude', 'coding']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [session, setSession] = useState(null);
  const [queue, setQueue] = useState([]);
  const [current, setCurrent] = useState(0);
  const [results, setResults] = useState({});
  const [showAnswer, setShowAnswer] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState(loadSessions);

  const selectedRole = roleChoice === 'Custom role' ? customRole.trim() : roleChoice;
  const roleMeta = ROLES.find((item) => item.value === roleChoice);
  const totalQuestions = numQuestions * categories.length;

  const toggleCategory = (key) => {
    setCategories((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== key);
      }
      return ROUNDS.map((item) => item.key).filter((item) => prev.includes(item) || item === key);
    });
  };

  const adjustCount = (delta) => {
    setNumQuestions((prev) => Math.min(10, Math.max(1, prev + delta)));
  };

  const startInterview = async (event) => {
    event?.preventDefault();
    if (!selectedRole) {
      setError('Choose a role or type your custom role.');
      return;
    }
    if (!topic.trim()) {
      setError('Please enter a topic for your interview practice.');
      return;
    }
    setLoading(true);
    setError('');
    setSession(null);
    setQueue([]);
    setResults({});
    setFinished(false);
    try {
      const res = await studyverseAPI.interviewPrepare({
        role: selectedRole,
        topic: topic.trim(),
        difficulty,
        language,
        num_questions: numQuestions,
      });
      const data = res.data || {};
      const ordered = ROUNDS.map((item) => item.key).filter((key) => categories.includes(key));
      const items = buildQueue(data, ordered);
      if (!items.length) {
        throw new Error('The AI did not return any interview questions. Please try again.');
      }
      setSession({
        role: selectedRole,
        topic: data.topic || topic.trim(),
        difficulty: data.difficulty || difficulty,
        language: data.language || language,
        tips: Array.isArray(data.tips) ? data.tips : [],
        startedAt: new Date().toISOString(),
      });
      setQueue(items);
      setCurrent(0);
      setShowAnswer(false);
      setShowExplanation(false);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const recordResult = (status) => {
    const item = queue[current];
    if (!item) return;
    const nextResults = { ...results, [item.id]: status };
    setResults(nextResults);
    setShowAnswer(false);
    setShowExplanation(false);
    if (current + 1 >= queue.length) {
      const correct = Object.values(nextResults).filter((value) => value === 'got-it').length;
      const total = queue.length;
      const score = total ? Math.round((correct / total) * 100) : 0;
      const byCategory = {};
      queue.forEach((q) => {
        if (!byCategory[q.category]) byCategory[q.category] = { total: 0, correct: 0 };
        byCategory[q.category].total += 1;
        if (nextResults[q.id] === 'got-it') byCategory[q.category].correct += 1;
      });
      const completed = {
        id: `${Date.now()}`,
        role: session.role,
        topic: session.topic,
        difficulty: session.difficulty,
        language: session.language,
        total,
        correct,
        score,
        byCategory,
        tips: session.tips || [],
        date: new Date().toISOString(),
      };
      setFinished(true);
      setHistory((prev) => {
        const next = [completed, ...prev].slice(0, 5);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          /* ignore quota errors */
        }
        return next;
      });
    } else {
      setCurrent((value) => value + 1);
    }
  };

  const restartSame = async () => {
    setSession(null);
    setQueue([]);
    setCurrent(0);
    setResults({});
    setFinished(false);
    setShowAnswer(false);
    setShowExplanation(false);
    setError('');
  };

  const summary = useMemo(() => {
    const total = queue.length;
    const answered = Object.keys(results).length;
    const correct = Object.values(results).filter((value) => value === 'got-it').length;
    const score = total ? Math.round((Object.values(results).filter((v) => v === 'got-it').length / Math.max(1, total)) * 100) : 0;
    const item = queue[current];
    const categoryStats = ROUNDS.map((round) => {
      const list = queue.filter((q) => q.category === round.key);
      if (!list.length) return null;
      const done = list.filter((q) => results[q.id]);
      const good = done.filter((q) => results[q.id] === 'got-it').length;
      return { ...round, total: list.length, done: done.length, correct: good };
    }).filter(Boolean);
    return { total, answered, correct, score, item, categoryStats };
  }, [queue, results, current]);

  const progressPct = summary.total ? Math.round((summary.answered / summary.total) * 100) : 0;

  const scoreVerdict = (score) => {
    if (score >= 80) return { title: 'Interview ready!', text: 'Strong recall across rounds. Keep practising to stay sharp.', icon: 'bi-trophy', tone: 'great' };
    if (score >= 55) return { title: 'Good progress', text: 'Solid base — review the questions you marked for revision and try again.', icon: 'bi-graph-up-arrow', tone: 'good' };
    return { title: 'More practice needed', text: 'Focus on the questions marked “Need review” and retry this session.', icon: 'bi-arrow-repeat', tone: 'low' };
  };

  return (
    <div className="sv-int-page">
      <div className="sv-int-shell">
        <div className="sv-int-top">
          <Link to="/studyverse" className="sv-back-link sv-int-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-int-brand"><i className="bi bi-mic" aria-hidden="true"></i> Mock Interview Room</span>
        </div>

        <header className="sv-int-header">
          <div>
            <span className="sv-int-eyebrow">PLACEMENT PRACTICE</span>
            <h1>Interview <span>Preparation</span></h1>
            <p>Pick a role, choose a topic and difficulty, then practise questions one at a time with model answers, explanations and a final performance report.</p>
          </div>
          <div className="sv-int-header-stats" aria-hidden="true">
            <div><strong>4</strong><span>Rounds</span></div>
            <div><strong>{totalQuestions}</strong><span>Questions planned</span></div>
            <div><strong>{summary.answered}/{summary.total || totalQuestions}</strong><span>Progress</span></div>
          </div>
        </header>

        {error && (
          <div className="sv-alert sv-int-alert" role="alert">
            <i className="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <div>
              <strong>Something needs attention</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="sv-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        )}

        {!session && !loading && (
          <div className="sv-int-setup-grid">
            <form className="sv-int-setup" onSubmit={startInterview}>
              <div className="sv-int-step">
                <span className="sv-int-step-num">01</span>
                <div>
                  <h2>Choose your role</h2>
                  <p>Questions and tips are tailored to this role.</p>
                </div>
              </div>
              <div className="sv-int-field">
                <label htmlFor="sv-int-role">Target role</label>
                <select id="sv-int-role" className="sv-int-select" value={roleChoice} onChange={(event) => setRoleChoice(event.target.value)} disabled={loading}>
                  {['Engineering', 'Data', 'Infrastructure', 'Business', 'Education', 'Other'].map((group) => (
                    <optgroup key={group} label={group}>
                      {ROLES.filter((item) => item.group === group).map((item) => (
                        <option key={item.value} value={item.value}>{item.value}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {roleChoice === 'Custom role' && (
                  <input
                    className="sv-int-input mt-2"
                    value={customRole}
                    onChange={(event) => setCustomRole(event.target.value)}
                    placeholder="e.g. Android Developer"
                    maxLength={80}
                    aria-label="Custom role"
                    disabled={loading}
                  />
                )}
                {roleMeta?.topicHint && <small className="sv-int-hint"><i className="bi bi-lightbulb" aria-hidden="true"></i> Suggested topics: {roleMeta.topicHint}</small>}
              </div>

              <div className="sv-int-field">
                <label htmlFor="sv-int-topic">Topic or subject</label>
                <input
                  id="sv-int-topic"
                  className="sv-int-input"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="e.g. DBMS, React, Operating Systems..."
                  maxLength={120}
                  disabled={loading}
                />
              </div>

              <div className="sv-int-step sv-int-step-gap">
                <span className="sv-int-step-num">02</span>
                <div>
                  <h2>Set difficulty</h2>
                  <p>Pick the level that matches your interview stage.</p>
                </div>
              </div>
              <div className="sv-int-seg" role="group" aria-label="Difficulty">
                {DIFFICULTIES.map((item) => (
                  <button key={item.value} type="button" className={difficulty === item.value ? 'is-active' : ''} onClick={() => setDifficulty(item.value)} disabled={loading} aria-pressed={difficulty === item.value}>
                    <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    <strong>{item.label}</strong>
                    <span>{item.hint}</span>
                  </button>
                ))}
              </div>

              <div className="sv-int-step sv-int-step-gap">
                <span className="sv-int-step-num">03</span>
                <div>
                  <h2>Choose rounds &amp; count</h2>
                  <p>Number of questions is per selected round.</p>
                </div>
              </div>
              <div className="sv-int-rounds" role="group" aria-label="Interview rounds">
                {ROUNDS.map((round) => {
                  const active = categories.includes(round.key);
                  return (
                    <button key={round.key} type="button" className={`sv-int-round is-${round.tone}${active ? ' is-active' : ''}`} onClick={() => toggleCategory(round.key)} disabled={loading} aria-pressed={active}>
                      <i className={`bi ${round.icon}`} aria-hidden="true"></i>
                      <span>{round.label}</span>
                      <em>{active ? <i className="bi bi-check-lg"></i> : <i className="bi bi-plus-lg"></i>}</em>
                    </button>
                  );
                })}
              </div>

              <div className="sv-int-count-row">
                <div>
                  <label className="sv-int-count-label">Questions per round</label>
                  <small className="sv-int-hint">Total session: {totalQuestions} question{totalQuestions === 1 ? '' : 's'}</small>
                </div>
                <div className="sv-int-stepper">
                  <button type="button" onClick={() => adjustCount(-1)} disabled={loading || numQuestions <= 1} aria-label="Decrease count"><i className="bi bi-dash-lg" aria-hidden="true"></i></button>
                  <output aria-live="polite">{numQuestions}</output>
                  <button type="button" onClick={() => adjustCount(1)} disabled={loading || numQuestions >= 10} aria-label="Increase count"><i className="bi bi-plus-lg" aria-hidden="true"></i></button>
                </div>
              </div>

              <div className="sv-int-lang">
                <span>Answer language</span>
                <div className="sv-int-lang-toggle">
                  {['English', 'Tamil'].map((lang) => (
                    <button key={lang} type="button" className={language === lang ? 'is-active' : ''} onClick={() => setLanguage(lang)} disabled={loading} aria-pressed={language === lang}>
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              <button type="submit" className="sv-int-start-btn" disabled={loading || !topic.trim() || !selectedRole || categories.length === 0}>
                {loading ? (
                  <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Preparing your interview...</>
                ) : (
                  <><i className="bi bi-play-circle-fill" aria-hidden="true"></i> Start Mock Interview</>
                )}
              </button>
            </form>

            <aside className="sv-int-aside">
              <div className="sv-int-aside-card">
                <span className="sv-int-eyebrow">HOW IT WORKS</span>
                <ul className="sv-int-timeline">
                  <li><span>1</span><div><strong>Answer like the real interview</strong><p>Read each question, think aloud and draft your answer before revealing.</p></div></li>
                  <li><span>2</span><div><strong>Compare with model answer</strong><p>Open the model answer and the reasoning behind it at your own pace.</p></div></li>
                  <li><span>3</span><div><strong>Rate yourself honestly</strong><p>Mark each question “Got it” or “Need review” — it drives your report.</p></div></li>
                  <li><span>4</span><div><strong>Get a performance report</strong><p>See overall score, round-wise strengths, revision list and interview tips.</p></div></li>
                </ul>
              </div>
              {history.length > 0 && (
                <div className="sv-int-aside-card">
                  <span className="sv-int-eyebrow">RECENT SESSIONS</span>
                  <ul className="sv-int-history">
                    {history.map((item) => (
                      <li key={item.id}>
                        <div>
                          <strong>{item.role}</strong>
                          <span>{item.topic} · {item.difficulty}</span>
                        </div>
                        <em className={item.score >= 70 ? 'is-good' : ''}>{item.score}%</em>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>
        )}

        {loading && (
          <div className="sv-int-loading" aria-label="Preparing interview">
            <div className="sv-int-loading-head">
              <span className="spinner-border" aria-hidden="true"></span>
              <div>
                <strong>Building your mock interview</strong>
                <span>Selecting role-specific technical, HR, aptitude and coding questions...</span>
              </div>
            </div>
            <div className="sv-int-loading-cards">
              {[0, 1, 2].map((item) => (
                <div key={item}>
                  <span className="sv-skel-line" style={{ width: '42%' }}></span>
                  <span className="sv-skel-line" style={{ width: '92%' }}></span>
                  <span className="sv-skel-line" style={{ width: '76%' }}></span>
                </div>
              ))}
            </div>
          </div>
        )}

        {session && !finished && summary.item && (
          <div className="sv-int-session">
            <div className="sv-int-session-bar">
              <div className="sv-int-session-meta">
                <span className="sv-int-role-pill"><i className="bi bi-briefcase" aria-hidden="true"></i> {session.role}</span>
                <span className="sv-int-meta-item"><i className="bi bi-book" aria-hidden="true"></i> {session.topic}</span>
                <span className="sv-int-meta-item"><i className="bi bi-speedometer2" aria-hidden="true"></i> {session.difficulty}</span>
              </div>
              <div className="sv-int-progress-wrap">
                <div className="sv-int-progress-copy">
                  <span>Question {current + 1} of {queue.length}</span>
                  <strong>{progressPct}% answered</strong>
                </div>
                <div className="sv-int-progress-track">
                  <div className="sv-int-progress-fill" style={{ width: `${Math.max(4, progressPct)}%` }}></div>
                </div>
              </div>
            </div>

            <div className="sv-int-stage">
              <div className="sv-int-round-dots" aria-label="Question map">
                {queue.map((q, index) => {
                  const status = results[q.id];
                  const state = index === current ? 'is-current' : status === 'got-it' ? 'is-good' : status === 'review' ? 'is-review' : '';
                  return (
                    <span
                      key={q.id}
                      className={`sv-int-dot ${state} is-${q.category}`}
                      title={`${ROUND_BY_KEY[q.category]?.label} · Q${index + 1}`}
                    >
                      {index + 1}
                    </span>
                  );
                })}
              </div>

              <article className="sv-int-card" aria-live="polite">
                <div className="sv-int-card-top">
                  <span className={`sv-int-cat is-${ROUND_BY_KEY[summary.item.category]?.tone || 'blue'}`}>
                    <i className={`bi ${ROUND_BY_KEY[summary.item.category]?.icon || 'bi-question'}`} aria-hidden="true"></i>
                    {ROUND_BY_KEY[summary.item.category]?.label} round
                  </span>
                  <span className="sv-int-qnum">Question {current + 1} / {queue.length}</span>
                </div>
                <h2 className="sv-int-question">{summary.item.question}</h2>
                {summary.item.tags.length > 0 && (
                  <div className="sv-int-tags">
                    {summary.item.tags.map((tag) => <span key={tag}>{tag}</span>)}
                  </div>
                )}

                <div className="sv-int-answer-area">
                  <label htmlFor="sv-int-notes">Your rough answer <em>optional — not saved</em></label>
                  <textarea id="sv-int-notes" className="sv-int-thoughts" rows={3} placeholder="Jot down the key points you would say in the interview..." />
                </div>

                <div className="sv-int-reveal-row">
                  <button type="button" className={`sv-int-reveal${showAnswer ? ' is-active' : ''}`} onClick={() => setShowAnswer((v) => !v)} aria-expanded={showAnswer}>
                    <i className={`bi ${showAnswer ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i> {showAnswer ? 'Hide model answer' : 'Show model answer'}
                  </button>
                  <button type="button" className={`sv-int-reveal${showExplanation ? ' is-active' : ''}`} onClick={() => setShowExplanation((v) => !v)} aria-expanded={showExplanation}>
                    <i className={`bi ${showExplanation ? 'bi-lightbulb-fill' : 'bi-lightbulb'}`} aria-hidden="true"></i> {showExplanation ? 'Hide explanation' : 'Show explanation'}
                  </button>
                </div>

                {showAnswer && (
                  <div className="sv-int-answer-panel">
                    <span className="sv-int-panel-label"><i className="bi bi-check2-circle" aria-hidden="true"></i> Model answer</span>
                    {summary.item.answer ? <StudyVerseMarkdown markdown={summary.item.answer} /> : <p>No model answer was returned for this question.</p>}
                  </div>
                )}
                {showExplanation && (
                  <div className="sv-int-explain-panel">
                    <span className="sv-int-panel-label"><i className="bi bi-lightbulb" aria-hidden="true"></i> Why this answer works</span>
                    {summary.item.explanation ? <StudyVerseMarkdown markdown={summary.item.explanation} /> : <p>No explanation was returned. Focus on the structure and key terms in the model answer.</p>}
                  </div>
                )}

                <div className="sv-int-rate-row">
                  <span>How did you do?</span>
                  <div>
                    <button type="button" className="sv-int-rate is-review" onClick={() => recordResult('review')}>
                      <i className="bi bi-arrow-counterclockwise" aria-hidden="true"></i> Need review
                    </button>
                    <button type="button" className="sv-int-rate is-good" onClick={() => recordResult('got-it')}>
                      <i className="bi bi-check2-circle" aria-hidden="true"></i> Got it
                    </button>
                  </div>
                </div>
              </article>

              <button type="button" className="sv-int-quit" onClick={restartSame}>
                <i className="bi bi-x-circle" aria-hidden="true"></i> End session &amp; go back
              </button>
            </div>
          </div>
        )}

        {session && finished && (
          <section className="sv-int-report" aria-label="Interview performance report">
            <div className={`sv-int-score-card is-${scoreVerdict(summary.score).tone}`}>
              <div className="sv-int-score-ring" style={{ '--score': `${summary.score * 3.6}deg` }}>
                <div>
                  <strong>{summary.score}%</strong>
                  <span>Confidence score</span>
                </div>
              </div>
              <div className="sv-int-score-copy">
                <span className="sv-int-eyebrow">PERFORMANCE REPORT</span>
                <h2><i className={`bi ${scoreVerdict(summary.score).icon}`} aria-hidden="true"></i> {scoreVerdict(summary.score).title}</h2>
                <p>{scoreVerdict(summary.score).text}</p>
                <div className="sv-int-report-meta">
                  <span><i className="bi bi-briefcase" aria-hidden="true"></i> {session.role}</span>
                  <span><i className="bi bi-book" aria-hidden="true"></i> {session.topic}</span>
                  <span><i className="bi bi-speedometer2" aria-hidden="true"></i> {session.difficulty}</span>
                </div>
              </div>
              <div className="sv-int-score-stats">
                <div><strong>{summary.total}</strong><span>Total</span></div>
                <div><strong>{summary.correct}</strong><span>Got it</span></div>
                <div><strong>{summary.total - summary.correct}</strong><span>Review</span></div>
              </div>
            </div>

            <div className="sv-int-report-grid">
              <div className="sv-int-report-card">
                <h3><i className="bi bi-bar-chart-line" aria-hidden="true"></i> Round-wise performance</h3>
                <div className="sv-int-round-stats">
                  {summary.categoryStats.map((stat) => {
                    const pct = stat.total ? Math.round((stat.correct / stat.total) * 100) : 0;
                    return (
                      <div className="sv-int-round-stat" key={stat.key}>
                        <div className="sv-int-round-stat-head">
                          <span className={`sv-int-cat is-${stat.tone}`}><i className={`bi ${stat.icon}`} aria-hidden="true"></i> {stat.label}</span>
                          <strong>{stat.correct}/{stat.total}</strong>
                        </div>
                        <div className="sv-int-bar"><div className={`sv-int-bar-fill is-${stat.tone}`} style={{ width: `${pct}%` }}></div></div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="sv-int-report-card">
                <h3><i className="bi bi-list-check" aria-hidden="true"></i> Questions to revise</h3>
                {queue.filter((q) => results[q.id] !== 'got-it').length === 0 ? (
                  <p className="sv-int-all-good"><i className="bi bi-check-circle-fill" aria-hidden="true"></i> You marked every question as “Got it”. Excellent work!</p>
                ) : (
                  <ul className="sv-int-review-list">
                    {queue.filter((q) => results[q.id] !== 'got-it').map((q) => (
                      <li key={q.id}>
                        <span className={`sv-int-mini-cat is-${ROUND_BY_KEY[q.category]?.tone || 'blue'}`}>{ROUND_BY_KEY[q.category]?.label}</span>
                        <p>{q.question}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="sv-int-report-card">
                <h3><i className="bi bi-stars" aria-hidden="true"></i> Interview tips for you</h3>
                {session.tips.length > 0 ? (
                  <ul className="sv-int-tips">
                    {session.tips.map((tip, index) => <li key={index}><i className="bi bi-lightbulb" aria-hidden="true"></i> {tip}</li>)}
                  </ul>
                ) : (
                  <ul className="sv-int-tips">
                    <li><i className="bi bi-lightbulb" aria-hidden="true"></i> Use the STAR method (Situation, Task, Action, Result) for HR and behavioural questions.</li>
                    <li><i className="bi bi-lightbulb" aria-hidden="true"></i> Think aloud in technical rounds — interviewers value clear reasoning over silence.</li>
                    <li><i className="bi bi-lightbulb" aria-hidden="true"></i> Restate the question in your own words before answering to buy thinking time.</li>
                    <li><i className="bi bi-lightbulb" aria-hidden="true"></i> Revise every question you marked “Need review” before your next attempt.</li>
                  </ul>
                )}
              </div>
            </div>

            <div className="sv-int-report-actions">
              <button type="button" className="sv-int-start-btn sv-int-again-btn" onClick={startInterview}>
                <i className="bi bi-arrow-repeat" aria-hidden="true"></i> Retry this interview
              </button>
              <button type="button" className="sv-int-quit" onClick={restartSame}>
                <i className="bi bi-sliders" aria-hidden="true"></i> Change role or topic
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default InterviewPreparation;
