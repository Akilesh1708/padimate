import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { getApiError } from './StudyVerseMarkdown';
import './studyverse.css';
import './question.css';
import './unified.css';

const SUGGESTIONS = ['JavaScript closures', 'Data Structures', 'Indian Constitution', 'Thermodynamics', 'Database Normalization'];

const DIFFICULTIES = [
  { value: 'easy', label: 'Easy', hint: 'Recall & basics', icon: 'bi-1-circle' },
  { value: 'medium', label: 'Medium', hint: 'Apply & analyse', icon: 'bi-2-circle' },
  { value: 'hard', label: 'Hard', hint: 'Tricky & exam-level', icon: 'bi-3-circle' },
];

const TYPES = [
  { value: 'mcq', label: 'MCQs', hint: '4 options + answer', icon: 'bi-ui-checks' },
  { value: 'descriptive', label: 'Descriptive', hint: 'Written answers', icon: 'bi-pencil-square' },
  { value: 'mixed', label: 'Mixed', hint: 'Both formats', icon: 'bi-shuffle' },
];

const QUICK_COUNTS = [5, 10, 15];

function QuestionGenerator() {
  const [topic, setTopic] = useState('');
  const [notes, setNotes] = useState('');
  const [difficulty, setDifficulty] = useState('medium');
  const [questionType, setQuestionType] = useState('mixed');
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revealedAnswers, setRevealedAnswers] = useState({});
  const [revealedExplanations, setRevealedExplanations] = useState({});
  const [selectedOptions, setSelectedOptions] = useState({});
  const [copied, setCopied] = useState(false);

  const summary = useMemo(() => {
    const mcqs = questions.filter((q) => q.type !== 'descriptive').length;
    return {
      total: questions.length,
      mcqs,
      descriptive: questions.length - mcqs,
    };
  }, [questions]);

  const adjustCount = (delta) => {
    setCount((prev) => Math.min(20, Math.max(1, prev + delta)));
  };

  const generateQuestions = async (event) => {
    event?.preventDefault();
    if (!topic.trim()) {
      setError('Please enter a topic for the questions.');
      return;
    }
    setLoading(true);
    setError('');
    setCopied(false);
    setRevealedAnswers({});
    setRevealedExplanations({});
    setSelectedOptions({});
    try {
      const res = await studyverseAPI.questions({
        topic: topic.trim(),
        difficulty,
        notes: notes.trim(),
        count,
        type: questionType,
      });
      const items = Array.isArray(res.data?.questions) ? res.data.questions : [];
      setQuestions(items);
      setMeta({
        difficulty: res.data?.difficulty || difficulty,
        questionType: res.data?.question_type || questionType,
        count: items.length,
      });
    } catch (err) {
      setError(getApiError(err));
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  };

  const toggleAnswer = (index) => {
    setRevealedAnswers((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const toggleExplanation = (index) => {
    setRevealedExplanations((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  const revealAll = (kind) => {
    const total = questions.length;
    if (kind === 'answers') {
      const allShown = questions.every((_, index) => revealedAnswers[index]);
      const next = {};
      if (!allShown) {
        for (let i = 0; i < total; i += 1) next[i] = true;
      }
      setRevealedAnswers(next);
    } else {
      const allShown = questions.every((_, index) => revealedExplanations[index]);
      const next = {};
      if (!allShown) {
        for (let i = 0; i < total; i += 1) next[i] = true;
      }
      setRevealedExplanations(next);
    }
  };

  const copyQuiz = async () => {
    if (!questions.length) return;
    const lines = [
      `PadiMate StudyVerse · Question Set`,
      `Topic: ${topic.trim()} | Difficulty: ${difficulty} | Format: ${questionType}`,
      '',
    ];
    questions.forEach((item, index) => {
      lines.push(`${index + 1}. [${item.type === 'descriptive' ? 'Descriptive' : 'MCQ'}] ${item.question}`);
      if (item.type !== 'descriptive') {
        ['A', 'B', 'C', 'D'].forEach((key) => {
          if (item.options?.[key]) lines.push(`   ${key}. ${item.options[key]}`);
        });
        lines.push(`   Answer: ${item.answer}`);
      } else {
        lines.push(`   Model Answer: ${item.answer || '—'}`);
      }
      if (item.explanation) lines.push(`   Explanation: ${item.explanation}`);
      lines.push('');
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the quiz. Please try again.');
    }
  };

  return (
    <div className="sv-q-page">
      <div className="sv-q-shell">
        <div className="sv-q-top">
          <Link to="/studyverse" className="sv-back-link sv-q-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-q-brand"><i className="bi bi-patch-question" aria-hidden="true"></i> Quiz Forge</span>
        </div>

        <header className="sv-q-hero">
          <div className="sv-q-hero-copy">
            <span className="sv-q-eyebrow">PRACTICE BUILDER</span>
            <h1>Question <span>Generator</span></h1>
            <p>Build a custom practice set with your topic, difficulty, question count and format. Answers and explanations stay tucked away until you reveal them.</p>
          </div>
          <div className="sv-q-hero-stats" aria-hidden="true">
            <div><strong>MCQ</strong><span>+</span><strong>WRITTEN</strong></div>
            <small>Answers revealed separately</small>
          </div>
        </header>

        <form className="sv-q-builder" onSubmit={generateQuestions}>
          <div className="sv-q-builder-main">
            <div className="sv-q-field">
              <label htmlFor="sv-q-topic"><span className="sv-q-step">01</span> Topic</label>
              <input
                id="sv-q-topic"
                className="sv-q-input"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="e.g. JavaScript closures, Photosynthesis..."
                disabled={loading}
                maxLength={140}
              />
              <div className="sv-q-tags">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" className="sv-q-tag" onClick={() => setTopic(suggestion)} disabled={loading}>
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            <div className="sv-q-field">
              <label htmlFor="sv-q-notes"><span className="sv-q-step">02</span> Source notes <em>optional</em></label>
              <textarea
                id="sv-q-notes"
                className="sv-q-notes"
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Paste specific points or concepts the questions should cover..."
                disabled={loading}
                maxLength={6000}
              />
            </div>
          </div>

          <div className="sv-q-builder-controls">
            <fieldset className="sv-q-fieldset">
              <legend><span className="sv-q-step">03</span> Difficulty</legend>
              <div className="sv-q-segmented is-three">
                {DIFFICULTIES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`sv-q-segment${difficulty === item.value ? ' is-active' : ''}`}
                    onClick={() => setDifficulty(item.value)}
                    disabled={loading}
                    aria-pressed={difficulty === item.value}
                  >
                    <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    <strong>{item.label}</strong>
                    <span>{item.hint}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="sv-q-fieldset">
              <legend><span className="sv-q-step">04</span> Question format</legend>
              <div className="sv-q-segmented is-three">
                {TYPES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`sv-q-segment${questionType === item.value ? ' is-active' : ''}`}
                    onClick={() => setQuestionType(item.value)}
                    disabled={loading}
                    aria-pressed={questionType === item.value}
                  >
                    <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                    <strong>{item.label}</strong>
                    <span>{item.hint}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="sv-q-count-row">
              <div className="sv-q-count-block">
                <span className="sv-q-count-label"><span className="sv-q-step">05</span> Number of questions</span>
                <div className="sv-q-stepper">
                  <button type="button" onClick={() => adjustCount(-1)} disabled={loading || count <= 1} aria-label="Decrease question count">
                    <i className="bi bi-dash-lg" aria-hidden="true"></i>
                  </button>
                  <output aria-live="polite">{count}</output>
                  <button type="button" onClick={() => adjustCount(1)} disabled={loading || count >= 20} aria-label="Increase question count">
                    <i className="bi bi-plus-lg" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
              <div className="sv-q-quick-counts" role="group" aria-label="Quick question counts">
                {QUICK_COUNTS.map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    className={count === quick ? 'is-active' : ''}
                    onClick={() => setCount(quick)}
                    disabled={loading}
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <button type="submit" className="sv-q-generate-btn" disabled={loading || !topic.trim()}>
                {loading ? (
                  <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Generating...</>
                ) : (
                  <><i className="bi bi-stars" aria-hidden="true"></i> Generate Questions</>
                )}
              </button>
            </div>
          </div>
        </form>

        {error && (
          <div className="sv-alert sv-q-alert" role="alert">
            <i className="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <div>
              <strong>Could not generate questions</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="sv-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        )}

        {loading && (
          <div className="sv-q-loading" aria-label="Generating questions">
            <div className="sv-q-loading-head">
              <span className="spinner-border" aria-hidden="true"></span>
              <div>
                <strong>Forging your practice set</strong>
                <span>Writing questions, options, answers and explanations...</span>
              </div>
            </div>
            {[0, 1, 2].map((item) => (
              <div className="sv-q-skeleton-card" key={item}>
                <span className="sv-skel-line" style={{ width: '70%' }}></span>
                <span className="sv-skel-line" style={{ width: '92%' }}></span>
                <span className="sv-skel-line" style={{ width: '84%' }}></span>
              </div>
            ))}
          </div>
        )}

        {!loading && !questions.length && !error && (
          <div className="sv-q-empty">
            <div className="sv-q-empty-icon" aria-hidden="true"><i className="bi bi-ui-checks-grid"></i></div>
            <h2>Your question paper will appear here</h2>
            <p>Set a topic, difficulty, format and count above, then generate a fresh practice set.</p>
          </div>
        )}

        {!loading && questions.length > 0 && (
          <section className="sv-q-results" aria-label="Generated questions">
            <div className="sv-q-results-head">
              <div>
                <span className="sv-q-eyebrow">GENERATED SET</span>
                <h2>{summary.total} question{summary.total === 1 ? '' : 's'} ready</h2>
                <div className="sv-q-result-chips">
                  <span><i className="bi bi-layers" aria-hidden="true"></i> {meta?.difficulty || difficulty}</span>
                  <span><i className="bi bi-check2-square" aria-hidden="true"></i> {summary.mcqs} MCQ</span>
                  <span><i className="bi bi-pencil" aria-hidden="true"></i> {summary.descriptive} descriptive</span>
                </div>
              </div>
              <div className="sv-q-results-actions">
                <button type="button" className="sv-q-action-btn" onClick={() => revealAll('answers')}>
                  <i className="bi bi-eye" aria-hidden="true"></i> Toggle answers
                </button>
                <button type="button" className="sv-q-action-btn" onClick={() => revealAll('explanations')}>
                  <i className="bi bi-lightbulb" aria-hidden="true"></i> Toggle explanations
                </button>
                <button type="button" className="sv-q-action-btn is-primary" onClick={copyQuiz}>
                  <i className={`bi ${copied ? 'bi-check2' : 'bi-copy'}`} aria-hidden="true"></i> {copied ? 'Copied' : 'Copy quiz'}
                </button>
              </div>
            </div>

            <div className="sv-q-list">
              {questions.map((item, index) => {
                const isDescriptive = item.type === 'descriptive';
                const answerShown = Boolean(revealedAnswers[index]);
                const explanationShown = Boolean(revealedExplanations[index]);
                const selected = selectedOptions[index];
                return (
                  <article className={`sv-q-card${isDescriptive ? ' is-descriptive' : ''}`} key={index}>
                    <div className="sv-q-card-head">
                      <span className="sv-q-number">{String(index + 1).padStart(2, '0')}</span>
                      <div className="sv-q-card-meta">
                        <span className="sv-q-type-pill">{isDescriptive ? 'Descriptive' : 'Multiple choice'}</span>
                        <span className="sv-q-difficulty-pill">{meta?.difficulty || difficulty}</span>
                      </div>
                    </div>
                    <h3 className="sv-q-question">{item.question}</h3>

                    {!isDescriptive ? (
                      <div className="sv-q-options" role="group" aria-label={`Options for question ${index + 1}`}>
                        {['A', 'B', 'C', 'D'].map((key) => {
                          const isCorrect = item.answer === key;
                          const isSelected = selected === key;
                          const stateClass = answerShown
                            ? (isCorrect ? ' is-correct' : isSelected ? ' is-wrong' : '')
                            : (isSelected ? ' is-selected' : '');
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`sv-q-option${stateClass}`}
                              onClick={() => setSelectedOptions((prev) => ({ ...prev, [index]: key }))}
                              aria-pressed={isSelected}
                            >
                              <span className="sv-q-option-key">{key}</span>
                              <span className="sv-q-option-text">{item.options?.[key] || 'Option not available'}</span>
                              {answerShown && isCorrect && <i className="bi bi-check-circle-fill sv-q-option-mark" aria-hidden="true"></i>}
                              {answerShown && isSelected && !isCorrect && <i className="bi bi-x-circle-fill sv-q-option-mark" aria-hidden="true"></i>}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="sv-q-written-note">
                        <i className="bi bi-pencil-square" aria-hidden="true"></i>
                        Write a structured answer, then reveal the model answer and key points to compare.
                      </div>
                    )}

                    {isDescriptive ? (
                      <div className="sv-q-reveals">
                        <button
                          type="button"
                          className={`sv-q-reveal-btn${answerShown ? ' is-open' : ''}`}
                          onClick={() => toggleAnswer(index)}
                          aria-expanded={answerShown}
                        >
                          <i className={`bi ${answerShown ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i>
                          {answerShown ? 'Hide model answer' : 'Show model answer'}
                        </button>
                        <button
                          type="button"
                          className={`sv-q-reveal-btn is-explanation${explanationShown ? ' is-open' : ''}`}
                          onClick={() => toggleExplanation(index)}
                          aria-expanded={explanationShown}
                        >
                          <i className={`bi ${explanationShown ? 'bi-lightbulb-fill' : 'bi-lightbulb'}`} aria-hidden="true"></i>
                          {explanationShown ? 'Hide explanation' : 'Show explanation'}
                        </button>
                      </div>
                    ) : (
                      <div className="sv-q-reveals">
                        <button
                          type="button"
                          className={`sv-q-reveal-btn${answerShown ? ' is-open' : ''}`}
                          onClick={() => toggleAnswer(index)}
                          aria-expanded={answerShown}
                        >
                          <i className={`bi ${answerShown ? 'bi-eye-slash' : 'bi-eye'}`} aria-hidden="true"></i>
                          {answerShown ? 'Hide answer' : 'Show answer'}
                        </button>
                        <button
                          type="button"
                          className={`sv-q-reveal-btn is-explanation${explanationShown ? ' is-open' : ''}`}
                          onClick={() => toggleExplanation(index)}
                          aria-expanded={explanationShown}
                        >
                          <i className={`bi ${explanationShown ? 'bi-lightbulb-fill' : 'bi-lightbulb'}`} aria-hidden="true"></i>
                          {explanationShown ? 'Hide explanation' : 'Show explanation'}
                        </button>
                      </div>
                    )}

                    <div className="sv-q-panels">
                      {answerShown && (
                        <div className="sv-q-panel is-answer">
                          <span className="sv-q-panel-label"><i className="bi bi-check2-circle" aria-hidden="true"></i> {isDescriptive ? 'Model answer' : 'Correct answer'}</span>
                          {isDescriptive ? (
                            <StudyVerseMarkdown markdown={item.answer || 'No model answer was provided.'} />
                          ) : (
                            <p className="sv-q-answer-text">
                              <strong>{item.answer}.</strong> {item.options?.[item.answer] || ''}
                            </p>
                          )}
                        </div>
                      )}
                      {explanationShown && (
                        <div className="sv-q-panel is-explanation">
                          <span className="sv-q-panel-label"><i className="bi bi-lightbulb" aria-hidden="true"></i> Explanation</span>
                          {item.explanation ? (
                            <StudyVerseMarkdown markdown={item.explanation} />
                          ) : (
                            <p className="sv-q-answer-text">No explanation was returned for this question.</p>
                          )}
                        </div>
                      )}
                      {!answerShown && !explanationShown && (
                        <p className="sv-q-hidden-hint"><i className="bi bi-eye-slash" aria-hidden="true"></i> Answer and explanation are hidden until you reveal them.</p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default QuestionGenerator;
