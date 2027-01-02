import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { getApiError, safeFilename } from './StudyVerseMarkdown';
import './studyverse.css';
import './notes.css';
import './unified.css';

const HISTORY_KEY = 'padimate_sv_notes_history_v1';

const NOTE_TYPES = [
  {
    value: 'short',
    label: 'Short Notes',
    tag: 'Quick revision',
    description: 'Crisp bullets, key definitions and must-remember points.',
    icon: 'bi-lightning-charge',
  },
  {
    value: 'medium',
    label: 'Medium Notes',
    tag: 'Exam ready',
    description: 'Balanced explanations, examples and structured headings.',
    icon: 'bi-journal-text',
  },
  {
    value: 'detailed',
    label: 'Detailed Notes',
    tag: 'Deep study',
    description: 'Complete explanations with examples, pros, cons and applications.',
    icon: 'bi-book',
  },
];

const TYPE_LABELS = NOTE_TYPES.reduce((acc, item) => ({ ...acc, [item.value]: item.label }), {});
const SUGGESTIONS = ['Photosynthesis', 'Binary Search', 'Indian Constitution', 'Machine Learning', 'Cell Division'];

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function estimateReadTime(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return { words, minutes: Math.max(1, Math.ceil(words / 180)) };
}

function NotesGenerator() {
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState('medium');
  const [notes, setNotes] = useState('');
  const [generatedTopic, setGeneratedTopic] = useState('');
  const [generatedLevel, setGeneratedLevel] = useState('medium');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState(loadHistory);
  const [activeHistoryId, setActiveHistoryId] = useState(null);
  const pdfRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 6)));
    } catch {
      /* storage may be unavailable — notes still work in memory */
    }
  }, [history]);

  const stats = useMemo(() => estimateReadTime(notes), [notes]);

  const persistToHistory = (entry) => {
    setHistory((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)].slice(0, 6));
  };

  const generateNotes = async (event) => {
    event?.preventDefault();
    if (!topic.trim()) {
      setError('Please enter a topic to generate notes.');
      return;
    }
    setLoading(true);
    setError('');
    setCopied(false);
    try {
      const cleanTopic = topic.trim();
      const res = await studyverseAPI.notes({ topic: cleanTopic, level, length: level, detail: level });
      const generated = res.data?.notes || 'No notes returned.';
      setNotes(generated);
      setGeneratedTopic(cleanTopic);
      setGeneratedLevel(res.data?.level || level);
      setEditing(false);
      const entry = {
        id: `${Date.now()}`,
        topic: cleanTopic,
        level: res.data?.level || level,
        notes: generated,
        createdAt: new Date().toISOString(),
      };
      persistToHistory(entry);
      setActiveHistoryId(entry.id);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const copyNotes = async () => {
    if (!notes) return;
    try {
      await navigator.clipboard.writeText(notes);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy notes. Please select the text and copy manually.');
    }
  };

  const downloadPDF = async () => {
    if (!notes || downloading) return;
    setDownloading(true);
    setError('');
    try {
      if (editing) {
        setEditing(false);
        await new Promise((resolve) => setTimeout(resolve, 220));
      }
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const node = pdfRef.current;
      if (!node) throw new Error('Preview not ready');
      const module = await import('html2pdf.js');
      const html2pdf = module.default || module;
      await html2pdf().set({
        margin: [12, 12, 15, 12],
        filename: `${safeFilename(generatedTopic || topic, 'PadiMate Notes')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['h3', 'h4', 'h5', 'h6', 'li', 'tr'] },
      }).from(node).save();
    } catch (err) {
      setError('Could not create the PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const openHistoryItem = (item) => {
    setTopic(item.topic);
    setLevel(item.level);
    setNotes(item.notes);
    setGeneratedTopic(item.topic);
    setGeneratedLevel(item.level);
    setEditing(false);
    setError('');
    setActiveHistoryId(item.id);
  };

  const deleteHistoryItem = (id, event) => {
    event?.stopPropagation();
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (activeHistoryId === id) setActiveHistoryId(null);
  };

  return (
    <div className="sv-notes-page">
      <div className="sv-notes-shell">
        <div className="sv-notes-top">
          <Link to="/studyverse" className="sv-back-link sv-notes-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-notes-brand"><i className="bi bi-journal-richtext" aria-hidden="true"></i> Study Notebook</span>
        </div>

        <header className="sv-notes-header">
          <div>
            <span className="sv-notes-eyebrow">NOTE-TAKING WORKSPACE</span>
            <h1>Notes Generator</h1>
            <p>Turn any topic into a tidy notebook page you can edit, copy and download as a PDF.</p>
          </div>
          <div className="sv-notes-header-badge" aria-hidden="true">
            <i className="bi bi-pencil-square"></i>
            <span>Write · Edit · Revise</span>
          </div>
        </header>

        <div className="sv-notes-layout">
          <aside className="sv-notes-desk">
            <form className="sv-notes-panel" onSubmit={generateNotes}>
              <div className="sv-notes-panel-head">
                <span className="sv-notes-step">01</span>
                <div>
                  <h2>Pick your topic</h2>
                  <p>What are you studying today?</p>
                </div>
              </div>
              <label className="sv-visually-hidden" htmlFor="sv-notes-topic">Topic</label>
              <input
                id="sv-notes-topic"
                className="sv-notes-input"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
                placeholder="e.g. Photosynthesis, Binary Search..."
                disabled={loading}
                maxLength={120}
              />
              <div className="sv-notes-tags">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" className="sv-notes-tag" onClick={() => setTopic(suggestion)} disabled={loading}>
                    {suggestion}
                  </button>
                ))}
              </div>

              <div className="sv-notes-divider"></div>

              <div className="sv-notes-panel-head">
                <span className="sv-notes-step">02</span>
                <div>
                  <h2>Choose note depth</h2>
                  <p>How detailed should your notebook be?</p>
                </div>
              </div>
              <div className="sv-notes-type-list" role="group" aria-label="Note length">
                {NOTE_TYPES.map((option) => {
                  const selected = level === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`sv-notes-type${selected ? ' is-selected' : ''}`}
                      onClick={() => setLevel(option.value)}
                      disabled={loading}
                      aria-pressed={selected}
                    >
                      <span className="sv-notes-type-icon"><i className={`bi ${option.icon}`} aria-hidden="true"></i></span>
                      <span className="sv-notes-type-copy">
                        <span className="sv-notes-type-title">{option.label} <em>{option.tag}</em></span>
                        <span className="sv-notes-type-desc">{option.description}</span>
                      </span>
                      <span className="sv-notes-radio" aria-hidden="true">{selected && <i className="bi bi-check-lg"></i>}</span>
                    </button>
                  );
                })}
              </div>

              <button type="submit" className="sv-notes-generate-btn" disabled={loading || !topic.trim()}>
                {loading ? (
                  <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Writing notes...</>
                ) : (
                  <><i className="bi bi-magic" aria-hidden="true"></i> Generate Notes</>
                )}
              </button>
            </form>

            <div className="sv-notes-panel sv-notes-recent-panel">
              <div className="sv-notes-recent-head">
                <h2><i className="bi bi-clock-history" aria-hidden="true"></i> Recent notebooks</h2>
                <span>{history.length}</span>
              </div>
              {history.length === 0 ? (
                <p className="sv-notes-recent-empty">Generated notes will be saved here on this device for quick access.</p>
              ) : (
                <ul className="sv-notes-recent-list">
                  {history.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`sv-notes-recent-item${activeHistoryId === item.id ? ' is-active' : ''}`}
                        onClick={() => openHistoryItem(item)}
                      >
                        <span className="sv-notes-recent-icon"><i className="bi bi-file-earmark-text" aria-hidden="true"></i></span>
                        <span className="sv-notes-recent-copy">
                          <strong>{item.topic}</strong>
                          <small>{TYPE_LABELS[item.level] || item.level}</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="sv-notes-recent-delete"
                        onClick={(event) => deleteHistoryItem(item.id, event)}
                        aria-label={`Delete ${item.topic} from recent notebooks`}
                      >
                        <i className="bi bi-x-lg" aria-hidden="true"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          <section className="sv-notes-workspace" aria-label="Notebook workspace">
            <div className="sv-notes-toolbar">
              <div className="sv-notes-toolbar-left">
                <button
                  type="button"
                  className={`sv-notes-tool${!editing ? ' is-active' : ''}`}
                  onClick={() => setEditing(false)}
                  disabled={!notes || loading}
                >
                  <i className="bi bi-eye" aria-hidden="true"></i> Preview
                </button>
                <button
                  type="button"
                  className={`sv-notes-tool${editing ? ' is-active' : ''}`}
                  onClick={() => setEditing(true)}
                  disabled={!notes || loading}
                >
                  <i className="bi bi-pencil" aria-hidden="true"></i> Edit
                </button>
              </div>
              <div className="sv-notes-toolbar-right">
                <button type="button" className="sv-notes-tool" onClick={copyNotes} disabled={!notes || loading}>
                  <i className={`bi ${copied ? 'bi-check2' : 'bi-copy'}`} aria-hidden="true"></i> {copied ? 'Copied' : 'Copy'}
                </button>
                <button type="button" className="sv-notes-tool is-primary" onClick={downloadPDF} disabled={!notes || loading || downloading}>
                  {downloading ? (
                    <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Preparing...</>
                  ) : (
                    <><i className="bi bi-file-earmark-pdf" aria-hidden="true"></i> Download PDF</>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="sv-alert sv-notes-alert" role="alert">
                <i className="bi bi-exclamation-triangle" aria-hidden="true"></i>
                <div>
                  <strong>Could not finish that</strong>
                  <p>{error}</p>
                </div>
                <button type="button" className="sv-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
                  <i className="bi bi-x-lg" aria-hidden="true"></i>
                </button>
              </div>
            )}

            {loading && (
              <div className="sv-notes-paper sv-notes-paper-loading" aria-label="Generating notes">
                <div className="sv-notes-loading-head">
                  <span className="spinner-border" aria-hidden="true"></span>
                  <div>
                    <strong>Opening a fresh notebook page</strong>
                    <span>Structuring headings, definitions and revision points...</span>
                  </div>
                </div>
                <span className="sv-skel-line" style={{ width: '58%' }}></span>
                <span className="sv-skel-line" style={{ width: '94%' }}></span>
                <span className="sv-skel-line" style={{ width: '86%' }}></span>
                <span className="sv-skel-line" style={{ width: '72%' }}></span>
                <span className="sv-skel-line" style={{ width: '90%' }}></span>
              </div>
            )}

            {!loading && !notes && (
              <div className="sv-notes-empty">
                <div className="sv-notes-empty-paper" aria-hidden="true">
                  <span></span><span></span><span></span><span></span>
                </div>
                <h2>Your notebook page is waiting</h2>
                <p>Enter a topic on the left, choose Short or Medium notes, and press <strong>Generate Notes</strong>.</p>
                <div className="sv-notes-empty-points">
                  <span><i className="bi bi-check2-circle" aria-hidden="true"></i> Structured headings &amp; bullets</span>
                  <span><i className="bi bi-check2-circle" aria-hidden="true"></i> Edit before exporting</span>
                  <span><i className="bi bi-check2-circle" aria-hidden="true"></i> Clean PDF download</span>
                </div>
              </div>
            )}

            {!loading && notes && (
              <div className="sv-notes-paper-wrap">
                <div className="sv-notes-binder" aria-hidden="true">
                  {Array.from({ length: 9 }).map((_, index) => <span key={index}></span>)}
                </div>
                {editing ? (
                  <div className="sv-notes-editor-shell">
                    <div className="sv-notes-paper-meta">
                      <span className="sv-notes-paper-chip">{generatedTopic || topic}</span>
                      <span className="sv-notes-paper-chip is-soft">{TYPE_LABELS[generatedLevel] || generatedLevel}</span>
                      <span className="sv-notes-editor-hint"><i className="bi bi-pencil-square" aria-hidden="true"></i> Editing Markdown — preview updates live</span>
                    </div>
                    <label className="sv-visually-hidden" htmlFor="sv-notes-editor">Edit generated notes</label>
                    <textarea
                      id="sv-notes-editor"
                      className="sv-notes-editor"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      spellCheck="false"
                    />
                    <div className="sv-notes-paper-foot">
                      <span>{stats.words} words</span>
                      <span>·</span>
                      <span>{stats.minutes} min read</span>
                      <span>·</span>
                      <span>Edits are included in PDF and copy</span>
                    </div>
                  </div>
                ) : (
                  <div
                    ref={pdfRef}
                    className="sv-notes-paper sv-notes-print"
                  >
                    <div className="sv-notes-print-head">
                      <div className="sv-notes-print-brand">PadiMate · StudyVerse Notes</div>
                      <h1>{generatedTopic || topic}</h1>
                      <div className="sv-notes-print-meta">
                        <span>{TYPE_LABELS[generatedLevel] || generatedLevel}</span>
                        <span>{new Date().toLocaleDateString()}</span>
                        <span>{stats.words} words</span>
                      </div>
                    </div>
                    <div className="sv-notes-print-body">
                      <StudyVerseMarkdown markdown={notes} />
                    </div>
                    <div className="sv-notes-print-foot">
                      <span>Generated with PadiMate StudyVerse</span>
                      <span>{stats.minutes} min read</span>
                    </div>
                  </div>
                )}
                {!editing && (
                  <div className="sv-notes-paper-foot sv-notes-paper-foot-outside">
                    <span><i className="bi bi-pencil me-1" aria-hidden="true"></i>Switch to Edit to change any part of these notes</span>
                    <span>{stats.words} words · {stats.minutes} min read</span>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default NotesGenerator;
