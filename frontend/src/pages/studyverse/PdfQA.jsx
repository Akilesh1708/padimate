import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { formatBytes, getApiError } from './StudyVerseMarkdown';
import './studyverse.css';
import './pdf.css';
import './unified.css';

const MAX_BYTES = 10 * 1024 * 1024;
const SUGGESTED_QUESTIONS = [
  'Summarise this document in simple points',
  'What are the key definitions and concepts?',
  'List the most important exam points',
  'Explain the conclusion in easy words',
];

function PdfQA() {
  const [file, setFile] = useState(null);
  const [pdfUrl, setPdfUrl] = useState('');
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [pageCount, setPageCount] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [viewerOpen, setViewerOpen] = useState(true);

  const inputRef = useRef(null);
  const pdfUrlRef = useRef('');
  const dragDepthRef = useRef(0);
  const threadRef = useRef(null);
  const idRef = useRef(0);

  const nextId = () => {
    idRef.current += 1;
    return idRef.current;
  };

  useEffect(() => () => {
    if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
  }, []);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, asking]);

  const applyFile = (selected) => {
    if (!selected) return;
    const isPdf = String(selected.type || '').toLowerCase() === 'application/pdf'
      || /\.pdf$/i.test(selected.name || '');
    if (!isPdf) {
      setError('Please upload a PDF file (.pdf).');
      return;
    }
    if (selected.size > MAX_BYTES) {
      setError('PDF is too large. Maximum size is 10 MB.');
      return;
    }
    if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    const url = URL.createObjectURL(selected);
    pdfUrlRef.current = url;
    setFile(selected);
    setPdfUrl(url);
    setMessages([]);
    setPageCount(null);
    setQuestion('');
    setError('');
    setCopiedId(null);
  };

  const handleFileInput = (event) => {
    const selected = event.target.files?.[0];
    if (selected) applyFile(selected);
    event.target.value = '';
  };

  const resetDoc = () => {
    if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    pdfUrlRef.current = '';
    setFile(null);
    setPdfUrl('');
    setMessages([]);
    setPageCount(null);
    setError('');
    setQuestion('');
    setCopiedId(null);
  };

  const handleDragEnter = (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current += 1;
    setDragging(true);
  };
  const handleDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const handleDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };
  const handleDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) applyFile(dropped);
  };

  const askQuestion = async (rawText) => {
    const text = String(rawText ?? question).trim();
    if (!file) {
      setError('Upload a PDF first to start asking questions.');
      return;
    }
    if (!text) {
      setError('Type a question about your PDF.');
      return;
    }
    if (asking) return;

    setError('');
    setQuestion('');
    setAsking(true);
    setMessages((prev) => [...prev, { id: nextId(), role: 'user', text }]);

    try {
      const formData = new FormData();
      formData.append('pdf', file);
      formData.append('question', text);
      formData.append('history', JSON.stringify(messages.map((m) => ({ role: m.role, text: m.text || '' }))));
      const res = await studyverseAPI.pdfQA(formData);
      setPageCount(res.data?.pages ?? pageCount);
      setMessages((prev) => [...prev, {
        id: nextId(),
        role: 'assistant',
        text: res.data?.answer || 'No answer returned.',
        pageRefs: Array.isArray(res.data?.page_refs) ? res.data.page_refs : [],
        pages: res.data?.pages ?? null,
        question: text,
      }]);
    } catch (err) {
      setMessages((prev) => [...prev, {
        id: nextId(),
        role: 'assistant',
        error: getApiError(err),
        question: text,
      }]);
    } finally {
      setAsking(false);
    }
  };

  const retryQuestion = (item) => {
    if (!item?.question) return;
    setMessages((prev) => prev.filter((message) => message.id !== item.id));
    askQuestion(item.question);
  };

  const copyMessage = async (item) => {
    if (!item?.text) return;
    try {
      await navigator.clipboard.writeText(item.text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('Could not copy the answer. Please select and copy it manually.');
    }
  };

  const clearChat = () => {
    setMessages([]);
    setPageCount(null);
    setError('');
    setQuestion('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    askQuestion();
  };

  return (
    <div className="sv-pdf-page">
      <div className="sv-pdf-shell">
        <div className="sv-pdf-top">
          <Link to="/studyverse" className="sv-back-link sv-pdf-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-pdf-brand"><i className="bi bi-file-earmark-pdf" aria-hidden="true"></i> Research Desk</span>
        </div>

        <header className="sv-pdf-header">
          <div className="sv-pdf-header-main">
            <div className="sv-pdf-header-icon"><i className="bi bi-file-earmark-text" aria-hidden="true"></i></div>
            <div>
              <span className="sv-pdf-eyebrow">DOCUMENT INTELLIGENCE</span>
              <h1>PDF Q&amp;A</h1>
              <p>Read your document side by side and ask questions. Answers stay grounded in the PDF, with page references when available.</p>
            </div>
          </div>
          <div className="sv-pdf-header-stats">
            <div><strong>{file ? '1' : '0'}</strong><span>Document</span></div>
            <div><strong>{pageCount ?? '—'}</strong><span>Pages indexed</span></div>
            <div><strong>{messages.filter((m) => m.role === 'user').length}</strong><span>Questions asked</span></div>
          </div>
        </header>

        {error && (
          <div className="sv-alert sv-pdf-alert" role="alert">
            <i className="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <div>
              <strong>Heads up</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="sv-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        )}

        <div className="sv-pdf-layout">
          <section className="sv-pdf-doc-pane" aria-label="PDF document">
            <div className="sv-pdf-pane-head">
              <div>
                <span className="sv-pdf-kicker">SOURCE DOCUMENT</span>
                <h2>{file ? 'Reading desk' : 'Upload a PDF'}</h2>
              </div>
              {file && (
                <div className="sv-pdf-pane-actions">
                  <button type="button" className="sv-pdf-mini-btn" onClick={() => setViewerOpen((value) => !value)} title={viewerOpen ? 'Hide viewer' : 'Show viewer'}>
                    <i className={`bi ${viewerOpen ? 'bi-arrows-collapse' : 'bi-arrows-expand'}`} aria-hidden="true"></i>
                    <span>{viewerOpen ? 'Collapse' : 'Viewer'}</span>
                  </button>
                  <button type="button" className="sv-pdf-mini-btn is-danger" onClick={resetDoc} title="Remove document">
                    <i className="bi bi-x-lg" aria-hidden="true"></i>
                    <span>Remove</span>
                  </button>
                </div>
              )}
            </div>

            {!file ? (
              <div
                className={`sv-pdf-upload${dragging ? ' is-dragging' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input ref={inputRef} type="file" accept="application/pdf" className="sv-visually-hidden" onChange={handleFileInput} tabIndex={-1} />
                <div className="sv-pdf-upload-stack" aria-hidden="true">
                  <span><i className="bi bi-file-earmark-text"></i></span>
                  <span><i className="bi bi-file-earmark-pdf"></i></span>
                </div>
                <h3>Drop your PDF here</h3>
                <p>or click to browse — maximum 10 MB, text-based PDFs work best</p>
                <span className="sv-pdf-browse-btn"><i className="bi bi-upload" aria-hidden="true"></i> Choose PDF</span>
                {dragging && <div className="sv-pdf-drop-overlay"><i className="bi bi-file-earmark-arrow-down" aria-hidden="true"></i><span>Release to open</span></div>}
              </div>
            ) : (
              <div
                className={`sv-pdf-viewer-card${dragging ? ' is-dragging' : ''}`}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input ref={inputRef} type="file" accept="application/pdf" className="sv-visually-hidden" onChange={handleFileInput} tabIndex={-1} />
                <div className="sv-pdf-filebar">
                  <div className="sv-pdf-file-icon"><i className="bi bi-file-earmark-pdf-fill" aria-hidden="true"></i></div>
                  <div className="sv-pdf-file-meta">
                    <strong title={file.name}>{file.name}</strong>
                    <span>{formatBytes(file.size)} · PDF document</span>
                  </div>
                  <button type="button" className="sv-pdf-icon-btn" onClick={() => inputRef.current?.click()} title="Replace PDF">
                    <i className="bi bi-arrow-repeat" aria-hidden="true"></i>
                  </button>
                </div>
                {viewerOpen && (
                  <div className="sv-pdf-viewer">
                    <iframe src={`${pdfUrl}#view=FitH`} title={`Preview of ${file.name}`} className="sv-pdf-frame" />
                    <a href={pdfUrl} target="_blank" rel="noreferrer" className="sv-pdf-open-link">
                      <i className="bi bi-box-arrow-up-right" aria-hidden="true"></i> Open PDF in new tab
                    </a>
                  </div>
                )}
                {dragging && <div className="sv-pdf-drop-overlay"><i className="bi bi-file-earmark-arrow-down" aria-hidden="true"></i><span>Drop to replace</span></div>}
              </div>
            )}

            <div className="sv-pdf-doc-tips">
              <i className="bi bi-lightbulb" aria-hidden="true"></i>
              <p>Tip: ask specific questions like “Explain the algorithm on page 4” to get sharper answers and exact page references.</p>
            </div>
          </section>

          <section className="sv-pdf-chat-pane" aria-label="Chat with PDF">
            <div className="sv-pdf-chat-head">
              <div>
                <span className="sv-pdf-kicker">CONVERSATION</span>
                <h2>Ask your document</h2>
              </div>
              {messages.length > 0 && (
                <button type="button" className="sv-pdf-mini-btn is-danger" onClick={clearChat} disabled={asking}>
                  <i className="bi bi-trash3" aria-hidden="true"></i><span>Clear chat</span>
                </button>
              )}
            </div>

            <div className="sv-pdf-thread" ref={threadRef} aria-live="polite">
              {messages.length === 0 && (
                <div className="sv-pdf-chat-empty">
                  <div className="sv-pdf-empty-badge" aria-hidden="true"><i className="bi bi-chat-dots"></i></div>
                  <h3>{file ? 'Your PDF is ready' : 'Start a document conversation'}</h3>
                  <p>{file ? 'Ask anything about the uploaded PDF. Every answer is based only on your document.' : 'Upload a PDF on the left to unlock document-grounded answers with page citations.'}</p>
                  <div className="sv-pdf-starters">
                    {(file ? SUGGESTED_QUESTIONS : ['Upload a PDF to begin']).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="sv-pdf-starter"
                        onClick={() => file && askQuestion(suggestion)}
                        disabled={!file || asking}
                      >
                        <i className="bi bi-arrow-up-right" aria-hidden="true"></i> {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((message) => (
                <div key={message.id} className={`sv-pdf-message is-${message.role}`}>
                  <div className="sv-pdf-msg-avatar" aria-hidden="true">
                    <i className={`bi ${message.role === 'user' ? 'bi-person-fill' : 'bi-stars'}`}></i>
                  </div>
                  <div className={`sv-pdf-bubble${message.error ? ' is-error' : ''}`}>
                    {message.role === 'user' ? (
                      <p>{message.text}</p>
                    ) : message.error ? (
                      <>
                        <p className="sv-pdf-error-text"><i className="bi bi-exclamation-triangle" aria-hidden="true"></i> {message.error}</p>
                        <button type="button" className="sv-pdf-retry-btn" onClick={() => retryQuestion(message)}>
                          <i className="bi bi-arrow-clockwise" aria-hidden="true"></i> Retry question
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="sv-pdf-msg-label"><i className="bi bi-stars" aria-hidden="true"></i> PadiMate · grounded in your PDF</div>
                        <StudyVerseMarkdown markdown={message.text} />
                        <div className="sv-pdf-msg-footer">
                          <div className="sv-pdf-citations">
                            {message.pageRefs?.length > 0 ? (
                              <>
                                <span>Referenced pages</span>
                                {message.pageRefs.map((page) => (
                                  <a key={page} href={`${pdfUrl}#page=${page}`} target="_blank" rel="noreferrer" className="sv-pdf-page-chip">
                                    <i className="bi bi-bookmark" aria-hidden="true"></i> Page {page}
                                  </a>
                                ))}
                              </>
                            ) : message.pages ? (
                              <span className="sv-pdf-grounded-note"><i className="bi bi-shield-check" aria-hidden="true"></i> Grounded in {message.pages} page{message.pages === 1 ? '' : 's'}</span>
                            ) : null}
                          </div>
                          <button type="button" className="sv-pdf-copy-btn" onClick={() => copyMessage(message)}>
                            <i className={`bi ${copiedId === message.id ? 'bi-check2' : 'bi-copy'}`} aria-hidden="true"></i>
                            {copiedId === message.id ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}

              {asking && (
                <div className="sv-pdf-message is-assistant">
                  <div className="sv-pdf-msg-avatar" aria-hidden="true"><i className="bi bi-stars"></i></div>
                  <div className="sv-pdf-bubble sv-pdf-typing" aria-label="Reading PDF and writing answer">
                    <span></span><span></span><span></span>
                    <em>Reading your PDF...</em>
                  </div>
                </div>
              )}
            </div>

            {file && messages.length > 0 && !asking && (
              <div className="sv-pdf-quick-row">
                {SUGGESTED_QUESTIONS.slice(0, 3).map((suggestion) => (
                  <button key={suggestion} type="button" className="sv-pdf-quick-chip" onClick={() => askQuestion(suggestion)}>
                    {suggestion}
                  </button>
                ))}
              </div>
            )}

            <form className="sv-pdf-composer" onSubmit={handleSubmit}>
              <label htmlFor="sv-pdf-question" className="sv-visually-hidden">Ask a question about the PDF</label>
              <textarea
                id="sv-pdf-question"
                rows={2}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    askQuestion();
                  }
                }}
                placeholder={file ? 'Ask a question about your PDF... (Enter to send)' : 'Upload a PDF first, then ask your question...'}
                disabled={!file || asking}
              />
              <div className="sv-pdf-composer-foot">
                <span><i className="bi bi-return" aria-hidden="true"></i> Enter to send · Shift + Enter for new line</span>
                <button type="submit" className="sv-pdf-send-btn" disabled={!file || asking || !question.trim()}>
                  {asking ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span> : <i className="bi bi-send-fill" aria-hidden="true"></i>}
                  <span>Ask</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}

export default PdfQA;
