import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { getApiError, safeFilename } from './StudyVerseMarkdown';
import './studyverse.css';
import './assignment.css';
import './unified.css';

const FONT_GROUPS = [
  { label: 'Sans Serif', fonts: ['Arial', 'Helvetica', 'Calibri', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Century Gothic', 'Segoe UI'] },
  { label: 'Serif', fonts: ['Times New Roman', 'Georgia', 'Garamond', 'Book Antiqua', 'Palatino Linotype', 'Cambria'] },
  { label: 'Monospace', fonts: ['Courier New', 'Consolas', 'Lucida Console'] },
  { label: 'Tamil & Regional', fonts: ['Nirmala UI', 'Latha', 'Noto Sans Tamil', 'Noto Serif Tamil'] },
];

const SUGGESTIONS = ['Water Cycle', 'Machine Learning', 'World War II', 'Photosynthesis', 'Operating Systems'];

const estimateWords = (text) => String(text || '').trim().split(/\s+/).filter(Boolean).length;

function AssignmentGenerator() {
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('');
  const [pages, setPages] = useState(3);
  const [language, setLanguage] = useState('English');
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState(12);
  const [assignment, setAssignment] = useState('');
  const [generatedMeta, setGeneratedMeta] = useState(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const pdfRef = useRef(null);

  const fontStyle = useMemo(() => ({
    fontFamily: `"${fontFamily}", "Nirmala UI", "Latha", "Noto Sans Tamil", sans-serif`,
    fontSize: `${fontSize}px`,
  }), [fontFamily, fontSize]);

  const wordCount = useMemo(() => estimateWords(assignment), [assignment]);

  const adjustPages = (delta) => {
    setPages((prev) => Math.min(15, Math.max(1, prev + delta)));
  };

  const generateAssignment = async (event) => {
    event?.preventDefault();
    if (!topic.trim()) {
      setError('Please enter a topic for your assignment.');
      return;
    }
    setLoading(true);
    setError('');
    setCopied(false);
    try {
      const length = `${pages} page${pages === 1 ? '' : 's'} (approximately ${pages * 450} words)`;
      const res = await studyverseAPI.assignmentGenerate({
        topic: topic.trim(),
        subject: subject.trim(),
        length,
        language,
      });
      setAssignment(res.data?.assignment || 'No assignment generated.');
      setGeneratedMeta({
        topic: res.data?.topic || topic.trim(),
        subject: res.data?.subject || subject.trim(),
        pages,
        language: res.data?.language || language,
        length,
      });
      setEditing(false);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const copyAssignment = async () => {
    if (!assignment) return;
    try {
      await navigator.clipboard.writeText(assignment);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the assignment. Please try again.');
    }
  };

  const downloadPDF = async () => {
    if (!assignment || downloading) return;
    setDownloading(true);
    setError('');
    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const node = pdfRef.current;
      if (!node) throw new Error('Preview not ready');
      const module = await import('html2pdf.js');
      const html2pdf = module.default || module;
      await html2pdf().set({
        margin: [12, 12, 15, 12],
        filename: `${safeFilename(generatedMeta?.topic || topic || 'Assignment', 'Assignment')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.sv-assign-print h3', '.sv-assign-print h4', '.sv-assign-print h5', '.sv-assign-print li', '.sv-assign-print tr'] },
      }).from(node).save();
    } catch (err) {
      setError('Could not create the PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const docTitle = generatedMeta?.topic || topic || 'Untitled document';
  const currentSubject = generatedMeta?.subject || subject;
  const currentPages = generatedMeta?.pages || pages;
  const currentLanguage = generatedMeta?.language || language;

  return (
    <div className="sv-assign-page">
      <div className="sv-assign-shell">
        <div className="sv-assign-top">
          <Link to="/studyverse" className="sv-back-link sv-assign-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-assign-brand"><i className="bi bi-file-earmark-richtext" aria-hidden="true"></i> Document Studio</span>
        </div>

        <header className="sv-assign-header">
          <div className="sv-assign-header-main">
            <span className="sv-assign-eyebrow">ACADEMIC WRITING WORKSPACE</span>
            <h1>Assignment <span>Generator</span></h1>
            <p>Compose a polished assignment, tune its page count and typography, edit the content and export a clean PDF.</p>
          </div>
          <div className="sv-assign-header-card" aria-hidden="true">
            <i className="bi bi-file-earmark-text"></i>
            <div>
              <strong>Draft → Edit → Export</strong>
              <span>Live A4 document preview</span>
            </div>
          </div>
        </header>

        <div className="sv-assign-layout">
          <aside className="sv-assign-rail">
            <form className="sv-assign-panel" onSubmit={generateAssignment}>
              <div className="sv-assign-panel-title">
                <span>01</span>
                <div>
                  <h2>Assignment brief</h2>
                  <p>Tell PadiMate what to write about.</p>
                </div>
              </div>

              <div className="sv-assign-field">
                <label htmlFor="sv-assign-topic">Topic</label>
                <input
                  id="sv-assign-topic"
                  className="sv-assign-input"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="e.g. Photosynthesis, Machine Learning..."
                  disabled={loading}
                  maxLength={140}
                />
                <div className="sv-assign-tags">
                  {SUGGESTIONS.map((suggestion) => (
                    <button key={suggestion} type="button" className="sv-assign-tag" onClick={() => setTopic(suggestion)} disabled={loading}>
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sv-assign-field">
                <label htmlFor="sv-assign-subject">Subject <em>optional</em></label>
                <input
                  id="sv-assign-subject"
                  className="sv-assign-input"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="e.g. Computer Science, Biology"
                  disabled={loading}
                  maxLength={80}
                />
              </div>

              <div className="sv-assign-divider"></div>

              <div className="sv-assign-panel-title">
                <span>02</span>
                <div>
                  <h2>Length &amp; language</h2>
                  <p>Shape the size of your document.</p>
                </div>
              </div>

              <div className="sv-assign-field">
                <label>Page count</label>
                <div className="sv-assign-page-control">
                  <button type="button" onClick={() => adjustPages(-1)} disabled={loading || pages <= 1} aria-label="Decrease page count">
                    <i className="bi bi-dash-lg" aria-hidden="true"></i>
                  </button>
                  <div className="sv-assign-page-display">
                    <strong>{pages}</strong>
                    <span>page{pages === 1 ? '' : 's'}</span>
                    <small>≈ {pages * 450} words</small>
                  </div>
                  <button type="button" onClick={() => adjustPages(1)} disabled={loading || pages >= 15} aria-label="Increase page count">
                    <i className="bi bi-plus-lg" aria-hidden="true"></i>
                  </button>
                </div>
                <div className="sv-assign-page-quick">
                  {[1, 2, 3, 5, 8].map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      className={pages === quick ? 'is-active' : ''}
                      onClick={() => setPages(quick)}
                      disabled={loading}
                    >
                      {quick}p
                    </button>
                  ))}
                </div>
              </div>

              <fieldset className="sv-assign-field sv-assign-language-field">
                <legend>Language</legend>
                <div className="sv-assign-language-toggle" role="group" aria-label="Assignment language">
                  {['English', 'Tamil'].map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      className={language === lang ? 'is-active' : ''}
                      onClick={() => setLanguage(lang)}
                      disabled={loading}
                      aria-pressed={language === lang}
                    >
                      <i className={`bi ${lang === 'English' ? 'bi-translate' : 'bi-alphabet'}`} aria-hidden="true"></i> {lang}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="sv-assign-divider"></div>

              <div className="sv-assign-panel-title">
                <span>03</span>
                <div>
                  <h2>Typography</h2>
                  <p>Style the document before export.</p>
                </div>
              </div>

              <div className="sv-assign-field">
                <label htmlFor="sv-assign-font">Font family</label>
                <select
                  id="sv-assign-font"
                  className="sv-assign-select"
                  value={fontFamily}
                  onChange={(event) => setFontFamily(event.target.value)}
                  disabled={loading}
                  style={{ fontFamily: `"${fontFamily}", sans-serif` }}
                >
                  {FONT_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.fonts.map((font) => <option key={font} value={font}>{font}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="sv-assign-field">
                <div className="sv-assign-size-head">
                  <label htmlFor="sv-assign-size">Font size</label>
                  <span>{fontSize}px</span>
                </div>
                <div className="sv-assign-size-row">
                  <button type="button" onClick={() => setFontSize((value) => Math.max(10, value - 1))} disabled={loading || fontSize <= 10} aria-label="Decrease font size">
                    <i className="bi bi-dash" aria-hidden="true"></i>
                  </button>
                  <input
                    id="sv-assign-size"
                    type="range"
                    min="10"
                    max="20"
                    step="1"
                    value={fontSize}
                    onChange={(event) => setFontSize(parseInt(event.target.value, 10))}
                    disabled={loading}
                  />
                  <button type="button" onClick={() => setFontSize((value) => Math.min(20, value + 1))} disabled={loading || fontSize >= 20} aria-label="Increase font size">
                    <i className="bi bi-plus" aria-hidden="true"></i>
                  </button>
                </div>
              </div>

              <button type="submit" className="sv-assign-generate-btn" disabled={loading || !topic.trim()}>
                {loading ? (
                  <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Writing assignment...</>
                ) : (
                  <><i className="bi bi-magic" aria-hidden="true"></i> {assignment ? 'Generate New Draft' : 'Generate Assignment'}</>
                )}
              </button>
            </form>
          </aside>

          <section className="sv-assign-workspace" aria-label="Document workspace">
            <div className="sv-assign-toolbar">
              <div className="sv-assign-doc-meta">
                <span className="sv-assign-doc-icon"><i className="bi bi-file-earmark-richtext" aria-hidden="true"></i></span>
                <div>
                  <h2>{docTitle}</h2>
                  <div className="sv-assign-doc-chips">
                    <span>{currentPages} page{currentPages === 1 ? '' : 's'}</span>
                    <span>{currentLanguage}</span>
                    {assignment && <span>{wordCount} words</span>}
                    {currentSubject && <span>{currentSubject}</span>}
                  </div>
                </div>
              </div>
              <div className="sv-assign-toolbar-actions">
                <button
                  type="button"
                  className={`sv-assign-tool-btn${editing ? ' is-active' : ''}`}
                  onClick={() => setEditing((value) => !value)}
                  disabled={!assignment || loading}
                >
                  <i className={`bi ${editing ? 'bi-layout-split' : 'bi-pencil-square'}`} aria-hidden="true"></i>
                  <span>{editing ? 'Preview only' : 'Edit content'}</span>
                </button>
                <button type="button" className="sv-assign-tool-btn" onClick={copyAssignment} disabled={!assignment || loading}>
                  <i className={`bi ${copied ? 'bi-check2' : 'bi-copy'}`} aria-hidden="true"></i>
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button type="button" className="sv-assign-tool-btn is-primary" onClick={downloadPDF} disabled={!assignment || loading || downloading}>
                  {downloading ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-file-earmark-pdf" aria-hidden="true"></i>}
                  <span>{downloading ? 'Preparing...' : 'Download PDF'}</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="sv-alert sv-assign-alert" role="alert">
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
              <div className="sv-assign-desk">
                <div className="sv-assign-paper sv-assign-paper-loading" aria-label="Generating assignment">
                  <div className="sv-assign-loading-head">
                    <span className="spinner-border" aria-hidden="true"></span>
                    <div>
                      <strong>Composing your assignment</strong>
                      <span>Planning introduction, headings, examples and conclusion...</span>
                    </div>
                  </div>
                  <span className="sv-skel-line" style={{ width: '52%' }}></span>
                  <span className="sv-skel-line" style={{ width: '96%' }}></span>
                  <span className="sv-skel-line" style={{ width: '90%' }}></span>
                  <span className="sv-skel-line" style={{ width: '64%' }}></span>
                  <span className="sv-skel-line" style={{ width: '94%' }}></span>
                  <span className="sv-skel-line" style={{ width: '80%' }}></span>
                </div>
              </div>
            )}

            {!loading && !assignment && (
              <div className="sv-assign-desk">
                <div className="sv-assign-empty-paper">
                  <div className="sv-assign-empty-icon" aria-hidden="true"><i className="bi bi-file-earmark-plus"></i></div>
                  <h3>Your document preview will appear here</h3>
                  <p>Complete the assignment brief on the left and generate your first draft. You can edit every paragraph before downloading the PDF.</p>
                  <div className="sv-assign-empty-tags">
                    <span><i className="bi bi-check2" aria-hidden="true"></i> Live A4 preview</span>
                    <span><i className="bi bi-check2" aria-hidden="true"></i> Editable content</span>
                    <span><i className="bi bi-check2" aria-hidden="true"></i> Custom fonts</span>
                  </div>
                </div>
              </div>
            )}

            {!loading && assignment && (
              <div className={`sv-assign-desk${editing ? ' is-editing' : ''}`}>
                {editing && (
                  <div className="sv-assign-editor-card">
                    <div className="sv-assign-editor-head">
                      <span><i className="bi bi-pencil-square" aria-hidden="true"></i> Edit assignment content</span>
                      <small>Markdown supported · changes sync to preview</small>
                    </div>
                    <textarea
                      className="sv-assign-editor"
                      value={assignment}
                      onChange={(event) => setAssignment(event.target.value)}
                      spellCheck="false"
                      aria-label="Edit assignment content"
                    />
                    <div className="sv-assign-editor-foot">
                      <span>{wordCount} words</span>
                      <span>{assignment.length} characters</span>
                    </div>
                  </div>
                )}

                <div className="sv-assign-paper-wrap">
                  <div
                    ref={pdfRef}
                    className="sv-assign-paper sv-assign-print"
                    style={fontStyle}
                  >
                    <div className="sv-assign-print-header">
                      <div className="sv-assign-print-brand">PadiMate · StudyVerse Assignment</div>
                      <h1>{generatedMeta?.topic || topic}</h1>
                      <div className="sv-assign-print-meta">
                        {currentSubject && <span>{currentSubject}</span>}
                        <span>{currentPages} page{currentPages === 1 ? '' : 's'}</span>
                        <span>{currentLanguage}</span>
                        <span>{new Date().toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="sv-assign-print-body">
                      <StudyVerseMarkdown markdown={assignment} />
                    </div>
                    <div className="sv-assign-print-footer">
                      <span>Generated with PadiMate StudyVerse</span>
                      <span>{wordCount} words</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default AssignmentGenerator;
