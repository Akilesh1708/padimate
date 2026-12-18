import React, { useRef, useState } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

const FONTS = {
  'Sans Serif': [
    'Arial', 'Helvetica', 'Calibri', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Century Gothic', 'Segoe UI',
  ],
  Serif: [
    'Times New Roman', 'Georgia', 'Garamond', 'Book Antiqua', 'Palatino Linotype', 'Cambria',
  ],
  Monospace: [
    'Courier New', 'Consolas', 'Lucida Console',
  ],
  'Tamil & Regional': [
    'Nirmala UI', 'Latha', 'Noto Sans Tamil', 'Noto Serif Tamil',
  ],
};

// Flat, de-duplicated list used by the font search dropdown below.
const FONT_FLAT = [...new Set(Object.values(FONTS).flat())];

const FONT_SIZES = [10, 11, 12, 14, 16, 18];

const safeFilename = (value) => {
  const cleaned = String(value || 'Resume')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'Resume';
};

function AssignmentGenerator() {
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('');
  const [length, setLength] = useState('');
  const [language, setLanguage] = useState('English');
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState(12);
  const [fontSearch, setFontSearch] = useState('');
  const [fontDropdownOpen, setFontDropdownOpen] = useState(false);
  const [assignment, setAssignment] = useState('');
  const [generatedTopic, setGeneratedTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const pdfRef = useRef(null);

  const filteredFonts = FONT_FLAT.filter((f) =>
    f.toLowerCase().includes(fontSearch.toLowerCase()),
  );

  const generateAssignment = async () => {
    if (!topic.trim()) {
      setError('Please enter a topic.');
      return;
    }
    if (!length.trim()) {
      setError('Please enter the required assignment length (e.g. 1000 words or 5 pages).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await studyverseAPI.assignmentGenerate({
        topic: topic.trim(),
        subject: subject.trim(),
        length: length.trim(),
        language,
      });
      setAssignment(res.data.assignment || 'No assignment generated.');
      setGeneratedTopic(topic.trim());
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    generateAssignment();
  };

  const handleDownload = async () => {
    if (!assignment || !pdfRef.current || downloading) return;
    setDownloading(true);
    setError('');
    try {
      const module = await import('html2pdf.js');
      const html2pdf = module.default || module;
      await html2pdf().set({
        margin: [12, 12, 15, 12],
        filename: `${safeFilename(generatedTopic || topic || 'Assignment')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.sv-notes-pdf-body p', '.sv-notes-pdf-body h1', '.sv-notes-pdf-body h2', '.sv-notes-pdf-body h3', '.sv-notes-pdf-body h4', '.sv-notes-pdf-body h5', '.sv-notes-pdf-body h6', '.sv-notes-pdf-body ul', '.sv-notes-pdf-body ol', '.sv-notes-pdf-body .font-list-item'] },
      }).from(pdfRef.current).save();
    } catch (err) {
      setError('Could not create the PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = () => {
    if (!assignment) return;
    navigator.clipboard.writeText(assignment).then(() => {
      const prev = error;
      setError('Assignment copied to clipboard!');
      setTimeout(() => setError(prev), 2500);
    });
  };

  const toggleFontDropdown = () => {
    setFontDropdownOpen((prev) => !prev);
  };

  const selectFont = (font) => {
    setFontFamily(font);
    setFontDropdownOpen(false);
    setFontSearch('');
  };

  const fontStyleValue = {
    fontFamily: `"${fontFamily}", "Nirmala UI", "Latha", "Noto Sans Tamil", sans-serif`,
    fontSize: `${fontSize}px`,
  };

  return (
    <StudyVersePage emoji="📝" icon="bi-file-earmark-text" title="Assignment Generator"
      description="Generate assignments based on your topic and subject with introduction, headings, examples, and conclusion.">
      <form onSubmit={handleGenerate}>
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-5">
                <label className="form-label fw-semibold">Topic</label>
                <input className="form-control" value={topic} onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Photosynthesis, Binary Search, Indian Constitution" disabled={loading} />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Subject</label>
                <input className="form-control" value={subject} onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Science, Computer Science, History" disabled={loading} />
              </div>
              <div className="col-md-3 d-grid">
                <button type="submit" className="btn btn-primary" disabled={loading || !topic.trim() || !length.trim()}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                  {loading ? <><LoadingSpinner small />Generating</> : <><i className="bi bi-magic me-1"></i>Generate Assignment</>}
                </button>
              </div>
            </div>

            <div className="mt-3">
              <label className="form-label fw-semibold">Assignment Length</label>
              <input className="form-control" value={length} onChange={(e) => setLength(e.target.value)}
                placeholder="Enter your required assignment length (e.g. 1000 words or 5 pages)" disabled={loading} />
            </div>

            <div className="mt-3">
              <label className="form-label fw-semibold mb-2">Language</label>
              <div className="row g-2">
                <div className="col-12 col-md-6">
                  <button
                    type="button"
                    className={`btn btn-outline-primary w-100 ${language === 'English' ? 'active' : ''}`}
                    onClick={() => setLanguage('English')}
                    disabled={loading}
                    style={{ borderRadius: 10, fontSize: 13 }}
                  >
                    English
                  </button>
                </div>
                <div className="col-12 col-md-6">
                  <button
                    type="button"
                    className={`btn btn-outline-primary w-100 ${language === 'Tamil' ? 'active' : ''}`}
                    onClick={() => setLanguage('Tamil')}
                    disabled={loading}
                    style={{ borderRadius: 10, fontSize: 13 }}
                  >
                    Tamil
                  </button>
                </div>
              </div>
            </div>

            {/* Font Customization Section */}
            <div className="mt-4">
              <label className="form-label fw-semibold mb-2">Font Customization</label>
              <div className="font-customization-wrapper">
                {/* LEFT – Font Family */}
                <div className="font-family-card">
                  <div className="font-family-card-body p-3">
                    <div className="font-family-input-wrapper" style={{ position: 'relative', width: '100%' }}>
                      <input type="text" className="form-control form-control-sm" value={fontSearch}
                        onChange={(e) => setFontSearch(e.target.value)}
                        onFocus={() => setFontDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setFontDropdownOpen(false), 200)}
                        placeholder="Search fonts..." disabled={loading} />
                      <button type="button" className="btn btn-outline-secondary btn-sm ms-2"
                        onClick={toggleFontDropdown} disabled={loading}
                        style={{ borderRadius: 6, padding: '6px 10px', fontSize: 12 }}>
                        <i className={`bi ${fontDropdownOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`}></i>
                      </button>
                      {fontDropdownOpen && !loading && (
                        <div className="font-family-dropdown" style={{ zIndex: 1050 }}>
                          <div className="font-list-header">
                            <span className="text-muted small mb-2" style={{ fontSize: 11 }}>
                              {filteredFonts.length === 0 ? 'No fonts found' : `${filteredFonts.length} font${filteredFonts.length !== 1 ? 's' : ''} found`}
                            </span>
                            {filteredFonts.map((font) => (
                              <button key={font} type="button"
                                onClick={() => selectFont(font)}
                                className="font-list-item"
                                style={{ fontFamily: `"${font}", "Nirmala UI", "Latha", "Noto Sans Tamil", sans-serif`,
                                  background: fontFamily === font ? 'rgba(79,70,229,0.1)' : 'transparent',
                                  color: fontFamily === font ? '#4F46E5' : '#374151',
                                  cursor: 'pointer' }}>
                                {font}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="mt-2" style={{ fontFamily: fontStyleValue.fontFamily }}>
                        <span style={{ fontSize: fontSize, fontWeight: fontSize >= 14 ? 600 : 400 }}>
                          Selected: {fontFamily}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT – Font Size */}
                  <div className="font-size-card">
                    <div className="card-body p-3">
                      <label className="form-label fw-semibold mb-2 d-block" style={{ fontSize: 13 }}>Font Size</label>
                      <div className="font-size-grid">
                        {FONT_SIZES.map((size) => (
                          <button key={size} type="button"
                            onClick={() => setFontSize(size)}
                            className={`btn btn-sm ${fontSize === size ? 'btn-primary' : 'btn-outline-secondary'}`}
                            disabled={loading}
                            style={{ borderRadius: 8, padding: '6px 14px', fontSize: 12, flexShrink: 0 }}>
                            {size}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

              <div className="mt-3 d-flex gap-2 flex-wrap">
                <span className="text-muted" style={{ fontSize: 12 }}>Try:</span>
                {['Water Cycle', 'Machine Learning', 'World War II', 'Photosynthesis'].map((suggestion) => (
                  <button key={suggestion} type="button" className="sv-chip" onClick={() => setTopic(suggestion)} disabled={loading}>{suggestion}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>

        {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
        <div className="card" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
              <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-file-earmark-text me-2" style={{ color: '#4F46E5' }}></i>Generated Assignment</h5>
              {assignment && <span className="badge" style={{ background: 'rgba(79,70,229,0.1)', color: '#4F46E5', fontSize: 11 }}>{length}</span>}
            </div>

            {assignment && !loading && (
              <div className="d-flex gap-2 flex-wrap mb-3">
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={generateAssignment} disabled={downloading}
                  style={{ borderRadius: 9, fontSize: 12 }}>
                    <i className="bi bi-arrow-clockwise me-1"></i>Regenerate Assignment
                  </button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={handleCopy} disabled={downloading}
                    style={{ borderRadius: 9, fontSize: 12 }}>
                    <i className="bi bi-copy me-1"></i> Copy
                  </button>
                  <button type="button" className="btn btn-sm btn-primary" onClick={handleDownload} disabled={downloading}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 9, fontSize: 12 }}>
                    {downloading ? <><LoadingSpinner small />Preparing PDF...</> : <><i className="bi bi-download me-1"></i>Download Resume as PDF</>}
                  </button>
                </div>
              )}

              {loading && <div className="text-center py-5"><LoadingSpinner /></div>}
              {assignment && !loading && (
                <div
                  ref={pdfRef}
                  className="sv-notes-pdf p-3 p-md-4 rounded-3"
                  style={{ background: '#fff', border: '1px solid #e5e7eb', fontFamily: fontStyleValue.fontFamily }}
                >
                  <div className="sv-notes-pdf-header">
                    <div className="sv-notes-pdf-brand">PadiMate • StudyVerse</div>
                    <h1 style={{ fontFamily: fontStyleValue.fontFamily }}>{generatedTopic || topic}</h1>
                    <div className="sv-notes-pdf-length">{length} • {language}</div>
                  </div>
                  <div className="sv-notes-pdf-body" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: 14, color: '#374151', fontFamily: fontStyleValue.fontFamily }}>
                    {assignment}
                  </div>
                  <div className="sv-notes-pdf-footer">Built with PadiMate StudyVerse</div>
                </div>
              )}
              {!assignment && !loading && <p className="text-center py-5 mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Your assignment will appear here.</p>}
            </div>
          </div>
        </StudyVersePage>
  );
}

export default AssignmentGenerator;