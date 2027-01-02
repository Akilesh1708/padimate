import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { formatBytes, getApiError } from './StudyVerseMarkdown';
import './studyverse.css';
import './image.css';
import './unified.css';

const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
const MAX_BYTES = 10 * 1024 * 1024;
const SUGGESTIONS = [
  'Solve this question step by step',
  'Explain the diagram in simple terms',
  'Summarise the key points in this image',
  'Translate the text in this image',
];

function validateImage(file) {
  if (!file) return 'Please choose an image first.';
  const typeOk = ALLOWED_TYPES.includes(String(file.type || '').toLowerCase())
    || /\.(png|jpe?g|webp|gif)$/i.test(file.name || '');
  if (!typeOk) return 'Unsupported format. Please upload PNG, JPG, WEBP or GIF.';
  if (file.size > MAX_BYTES) return 'Image is too large. Maximum size is 10 MB.';
  return '';
}

function ImageToAnswer() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [question, setQuestion] = useState('');
  const [askedQuestion, setAskedQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const inputRef = useRef(null);
  const objectUrlRef = useRef('');
  const dragDepthRef = useRef(0);

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  const applyFile = (selected) => {
    const problem = validateImage(selected);
    if (problem) {
      setError(problem);
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(selected);
    objectUrlRef.current = url;
    setFile(selected);
    setPreview(url);
    setAnswer('');
    setAskedQuestion('');
    setError('');
    setZoomed(false);
  };

  useEffect(() => {
    const handlePaste = (event) => {
      const items = event.clipboardData?.items || [];
      for (const item of items) {
        if (String(item.type || '').startsWith('image/')) {
          const pasted = item.getAsFile();
          if (pasted) {
            event.preventDefault();
            applyFile(pasted);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleInput = (event) => {
    const selected = event.target.files?.[0];
    if (selected) applyFile(selected);
    event.target.value = '';
  };

  const removeFile = (event) => {
    event?.stopPropagation();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = '';
    }
    setFile(null);
    setPreview('');
    setAnswer('');
    setAskedQuestion('');
    setError('');
    setZoomed(false);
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
    setDragging(true);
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

  const generateAnswer = async (event) => {
    event?.preventDefault();
    if (!file) {
      setError('Please upload an image first.');
      return;
    }
    setLoading(true);
    setError('');
    setCopied(false);
    const cleanQuestion = question.trim();
    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('question', cleanQuestion);
      const res = await studyverseAPI.imageAnswer(formData);
      setAnswer(res.data?.answer || 'No answer returned.');
      setAskedQuestion(cleanQuestion || 'Describe and explain this image');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const copyAnswer = async () => {
    if (!answer) return;
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('Could not copy to clipboard. Please select and copy the text manually.');
    }
  };

  const downloadAnswer = () => {
    if (!answer) return;
    const text = `PadiMate StudyVerse · Image to Answer\nQuestion: ${askedQuestion}\n\n${answer}\n`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'padimate-image-answer.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sv-img-page">
      <div className="sv-img-shell">
        <div className="sv-img-top">
          <Link to="/studyverse" className="sv-back-link sv-img-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-img-badge"><i className="bi bi-eye" aria-hidden="true"></i> Vision Lens</span>
        </div>

        <header className="sv-img-hero">
          <div className="sv-img-hero-copy">
            <span className="sv-img-eyebrow">IMAGE INTELLIGENCE</span>
            <h1>Image to <span>Answer</span></h1>
            <p>Drop a photo, diagram, or question sheet. PadiMate reads it and explains the answer in clear, study-ready language.</p>
            <div className="sv-img-steps" aria-label="How it works">
              <span><b>01</b> Upload image</span>
              <i className="bi bi-arrow-right" aria-hidden="true"></i>
              <span><b>02</b> Ask a question</span>
              <i className="bi bi-arrow-right" aria-hidden="true"></i>
              <span><b>03</b> Get explanation</span>
            </div>
          </div>
          <div className="sv-img-hero-art" aria-hidden="true">
            <div className="sv-img-orb sv-img-orb-a"></div>
            <div className="sv-img-orb sv-img-orb-b"></div>
            <div className="sv-img-art-card">
              <i className="bi bi-image"></i>
              <span className="sv-img-art-scan"></span>
            </div>
          </div>
        </header>

        <div className="sv-img-grid">
          <section className="sv-img-card sv-img-upload-card" aria-labelledby="sv-img-upload-title">
            <div className="sv-img-card-head">
              <div>
                <span className="sv-img-kicker">STEP 1</span>
                <h2 id="sv-img-upload-title">Upload your image</h2>
              </div>
              <span className="sv-img-format-pill">PNG · JPG · WEBP · GIF</span>
            </div>

            <div
              className={`sv-img-dropzone${dragging ? ' is-dragging' : ''}${preview ? ' has-preview' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => !preview && inputRef.current?.click()}
              onKeyDown={(event) => {
                if ((event.key === 'Enter' || event.key === ' ') && !preview) {
                  event.preventDefault();
                  inputRef.current?.click();
                }
              }}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              aria-label={preview ? 'Uploaded image preview' : 'Drag and drop an image here or press Enter to browse'}
            >
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sv-visually-hidden"
                onChange={handleInput}
                disabled={loading}
                tabIndex={-1}
              />
              {preview ? (
                <div className="sv-img-preview-wrap">
                  <img
                    src={preview}
                    alt={`Preview of ${file?.name || 'uploaded image'}`}
                    className={`sv-img-preview${zoomed ? ' is-zoomed' : ''}`}
                    onClick={() => setZoomed((value) => !value)}
                    title="Click to toggle zoom"
                  />
                  <span className="sv-img-zoom-hint"><i className="bi bi-zoom-in" aria-hidden="true"></i> Click image to {zoomed ? 'fit' : 'zoom'}</span>
                </div>
              ) : (
                <div className="sv-img-drop-inner">
                  <div className="sv-img-drop-icon"><i className="bi bi-cloud-arrow-up" aria-hidden="true"></i></div>
                  <strong>Drag &amp; drop your image here</strong>
                  <span>or click to browse — you can also paste with Ctrl + V</span>
                  <span className="sv-img-browse-btn"><i className="bi bi-folder2-open" aria-hidden="true"></i> Choose image</span>
                </div>
              )}
              {dragging && (
                <div className="sv-img-drag-overlay">
                  <i className="bi bi-image" aria-hidden="true"></i>
                  <span>Release to upload</span>
                </div>
              )}
            </div>

            {file && (
              <div className="sv-img-file-row">
                <div className="sv-img-file-info">
                  <i className="bi bi-file-earmark-image" aria-hidden="true"></i>
                  <div>
                    <strong>{file.name}</strong>
                    <span>{formatBytes(file.size)} · Image ready</span>
                  </div>
                </div>
                <div className="sv-img-file-actions">
                  <button type="button" className="sv-img-icon-btn" onClick={() => inputRef.current?.click()} disabled={loading} title="Replace image">
                    <i className="bi bi-arrow-repeat" aria-hidden="true"></i><span>Replace</span>
                  </button>
                  <button type="button" className="sv-img-icon-btn is-danger" onClick={removeFile} disabled={loading} title="Remove image">
                    <i className="bi bi-x-lg" aria-hidden="true"></i><span>Remove</span>
                  </button>
                </div>
              </div>
            )}

            <form className="sv-img-question-form" onSubmit={generateAnswer}>
              <div className="sv-img-card-head sv-img-question-head">
                <div>
                  <span className="sv-img-kicker">STEP 2</span>
                  <h2 id="sv-img-question-title">Ask about the image</h2>
                </div>
                <span className="sv-img-optional">{question.length}/500</span>
              </div>
              <label htmlFor="sv-img-question" className="sv-visually-hidden">Your question about the image</label>
              <textarea
                id="sv-img-question"
                className="sv-img-textarea"
                rows={3}
                maxLength={500}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="e.g. Solve the problem shown and explain each step..."
                disabled={loading}
              />
              <div className="sv-img-suggestions">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="sv-img-chip"
                    onClick={() => setQuestion(suggestion)}
                    disabled={loading}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <button type="submit" className="sv-img-primary-btn" disabled={loading || !file}>
                {loading ? (
                  <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Reading image...</>
                ) : (
                  <><i className="bi bi-stars" aria-hidden="true"></i> Generate Answer</>
                )}
              </button>
            </form>
          </section>

          <section className="sv-img-card sv-img-answer-card" aria-labelledby="sv-img-answer-title" aria-live="polite">
            <div className="sv-img-card-head">
              <div>
                <span className="sv-img-kicker">STEP 3</span>
                <h2 id="sv-img-answer-title">Answer studio</h2>
              </div>
              {answer && !loading && (
                <span className="sv-img-status is-ready"><i className="bi bi-check-circle-fill" aria-hidden="true"></i> Answer ready</span>
              )}
              {loading && (
                <span className="sv-img-status is-busy"><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Thinking</span>
              )}
            </div>

            {error && (
              <div className="sv-alert sv-img-alert" role="alert">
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

            {loading && (
              <div className="sv-img-answer-skeleton" aria-label="Generating answer">
                <div className="sv-img-answer-loading">
                  <div className="sv-img-pulse-ring"><i className="bi bi-eye" aria-hidden="true"></i></div>
                  <div>
                    <strong>Examining your image</strong>
                    <span>Reading the visual details and shaping a clear explanation...</span>
                  </div>
                </div>
                <span className="sv-skel-line" style={{ width: '92%' }}></span>
                <span className="sv-skel-line" style={{ width: '100%' }}></span>
                <span className="sv-skel-line" style={{ width: '84%' }}></span>
                <span className="sv-skel-line" style={{ width: '68%' }}></span>
              </div>
            )}

            {!loading && answer && (
              <div className="sv-img-answer-result">
                {askedQuestion && (
                  <div className="sv-img-asked">
                    <i className="bi bi-question-circle" aria-hidden="true"></i>
                    <div>
                      <span>You asked</span>
                      <p>{askedQuestion}</p>
                    </div>
                  </div>
                )}
                <div className="sv-img-answer-body">
                  <StudyVerseMarkdown markdown={answer} />
                </div>
                <div className="sv-img-answer-actions">
                  <button type="button" className="sv-ghost-btn" onClick={copyAnswer}>
                    <i className={`bi ${copied ? 'bi-check2' : 'bi-copy'}`} aria-hidden="true"></i> {copied ? 'Copied!' : 'Copy answer'}
                  </button>
                  <button type="button" className="sv-ghost-btn" onClick={downloadAnswer}>
                    <i className="bi bi-download" aria-hidden="true"></i> Download .txt
                  </button>
                  <button type="button" className="sv-ghost-btn is-accent" onClick={generateAnswer}>
                    <i className="bi bi-arrow-clockwise" aria-hidden="true"></i> Regenerate
                  </button>
                </div>
              </div>
            )}

            {!loading && !answer && !error && (
              <div className="sv-img-empty">
                <div className="sv-img-empty-visual" aria-hidden="true">
                  <i className="bi bi-image"></i>
                  <i className="bi bi-chat-square-text"></i>
                </div>
                <h3>Your answer will appear here</h3>
                <p>Upload an image on the left, type a question or pick a suggestion, then hit <strong>Generate Answer</strong>.</p>
                <ul>
                  <li><i className="bi bi-check2-circle" aria-hidden="true"></i> Step-by-step explanations</li>
                  <li><i className="bi bi-check2-circle" aria-hidden="true"></i> Diagrams and handwritten questions</li>
                  <li><i className="bi bi-check2-circle" aria-hidden="true"></i> Copy or download the result</li>
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default ImageToAnswer;
