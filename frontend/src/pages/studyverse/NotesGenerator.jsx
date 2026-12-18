import React, { useRef, useState } from 'react';
import { studyverseAPI } from '../../services/api';
import StudyVersePage, { getApiError, LoadingSpinner } from './StudyVersePage';

const LENGTH_OPTIONS = [
  {
    value: 'short',
    label: 'Short Notes',
    description: 'Important points, simple definitions and key concepts for quick revision.',
  },
  {
    value: 'medium',
    label: 'Medium Notes',
    description: 'Clear explanations, examples and exam-focused points for semester preparation.',
  },
  {
    value: 'detailed',
    label: 'Detailed Notes',
    description: 'Complete explanations, examples, applications and in-depth learning.',
  },
];

const LENGTH_LABELS = LENGTH_OPTIONS.reduce((labels, option) => {
  labels[option.value] = option.label;
  return labels;
}, {});

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;

function renderInline(text) {
  return String(text).split(INLINE_PATTERN).map((part, index) => {
    if (!part) return null;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function buildBlocks(markdown) {
  const lines = String(markdown || '')
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n');
  const blocks = [];
  let list = null;
  let table = null;
  let key = 0;

  const flushList = () => {
    if (list) {
      blocks.push(list);
      list = null;
    }
  };

  const flushTable = () => {
    if (!table) return;
    const rows = table.rows.filter((row) => !row.every((cell) => /^:?-{3,}:?$/.test(cell)));
    if (rows.length) {
      blocks.push({ type: 'table', header: rows[0], rows: rows.slice(1), key: table.key });
    }
    table = null;
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    const isTableRow = line.startsWith('|') && line.split('|').length >= 3;
    if (!isTableRow) flushTable();

    if (!line) {
      flushList();
      return;
    }
    if (/^([-*_])\1{2,}$/.test(line)) {
      flushList();
      blocks.push({ type: 'hr', key: key++ });
      return;
    }

    if (isTableRow) {
      flushList();
      if (!table) table = { rows: [], key: key++ };
      table.rows.push(line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
      return;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushList();
      blocks.push({ type: 'heading', depth: Math.min(heading[1].length, 4), text: heading[2], key: key++ });
      return;
    }

    const bullet = line.match(/^[-*•]\s+(.+)$/);
    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [], key: key++ };
      }
      list.items.push((bullet || numbered)[1]);
      return;
    }

    flushList();
    blocks.push({ type: 'paragraph', text: line, key: key++ });
  });

  flushList();
  flushTable();
  return blocks;
}

function NotesContent({ markdown }) {
  return (
    <div className="sv-notes-doc">
      {buildBlocks(markdown).map((block) => {
        if (block.type === 'hr') return <hr key={block.key} />;
        if (block.type === 'heading') {
          const Tag = block.depth <= 1 ? 'h3' : block.depth === 2 ? 'h4' : block.depth === 3 ? 'h5' : 'h6';
          return <Tag key={block.key}>{renderInline(block.text)}</Tag>;
        }
        if (block.type === 'ul' || block.type === 'ol') {
          const Tag = block.type;
          return (
            <Tag key={block.key}>
              {block.items.map((item, index) => <li key={index}>{renderInline(item)}</li>)}
            </Tag>
          );
        }
        if (block.type === 'table') {
          return (
            <div className="sv-notes-table-wrap" key={block.key}>
              <table className="sv-notes-table">
                <thead>
                  <tr>{block.header.map((cell, index) => <th key={index}>{renderInline(cell)}</th>)}</tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => <td key={cellIndex}>{renderInline(cell)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={block.key}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}

const safeFilename = (value) => {
  const cleaned = String(value || 'PadiMate Notes')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || 'PadiMate Notes';
};

function NotesGenerator() {
  const [topic, setTopic] = useState('');
  const [length, setLength] = useState('detailed');
  const [notes, setNotes] = useState('');
  const [generatedTopic, setGeneratedTopic] = useState('');
  const [generatedLength, setGeneratedLength] = useState('detailed');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const pdfRef = useRef(null);

  const generateNotes = async () => {
    if (!topic.trim()) {
      setError('Please enter a topic.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await studyverseAPI.notes({ topic: topic.trim(), level: length, length, detail: length });
      setNotes(res.data.notes || 'No notes returned.');
      setGeneratedTopic(topic.trim());
      setGeneratedLength(length);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    generateNotes();
  };

  const handleDownload = async () => {
    if (!notes || !pdfRef.current || downloading) return;
    setDownloading(true);
    setError('');
    try {
      const module = await import('html2pdf.js');
      const html2pdf = module.default || module;
      await html2pdf().set({
        margin: [12, 12, 15, 12],
        filename: `${safeFilename(generatedTopic || topic)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['h3', 'h4', 'h5', 'h6', 'li'] },
      }).from(pdfRef.current).save();
    } catch (err) {
      setError('Could not create the PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <StudyVersePage emoji="📝" icon="bi-journal-text" title="Notes Generator"
      description="Convert any topic into structured, exam-ready notes in seconds.">
      <form onSubmit={handleGenerate}>
        <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
          <div className="card-body p-4">
            <div className="row g-3 align-items-end">
              <div className="col-md-8 col-lg-9">
                <label className="form-label fw-semibold">Topic</label>
                <input className="form-control" value={topic} onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Photosynthesis, Binary Search, Indian Constitution" disabled={loading} />
              </div>
              <div className="col-md-4 col-lg-3 d-grid">
                <button type="submit" className="btn btn-primary" disabled={loading || !topic.trim()}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 10, fontSize: 13 }}>
                  {loading ? <><LoadingSpinner small />Generating</> : <><i className="bi bi-magic me-1"></i>Generate Notes</>}
                </button>
              </div>
            </div>

            <div className="mt-3">
              <label className="form-label fw-semibold mb-2">Note length</label>
              <div className="row g-2">
                {LENGTH_OPTIONS.map((option) => {
                  const selected = length === option.value;
                  return (
                    <div className="col-12 col-md-4" key={option.value}>
                      <button
                        type="button"
                        className={`sv-notes-length-card${selected ? ' selected' : ''}`}
                        onClick={() => setLength(option.value)}
                        disabled={loading}
                        aria-pressed={selected}
                      >
                        <div className="d-flex align-items-center justify-content-between gap-2">
                          <span className="fw-semibold" style={{ fontSize: 13 }}>{option.label}</span>
                          {selected && <i className="bi bi-check-circle-fill" style={{ color: '#7C3AED', fontSize: 14 }}></i>}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#6b7280', lineHeight: 1.45, marginTop: 4 }}>
                          {option.description}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 d-flex gap-2 flex-wrap">
              <span className="text-muted" style={{ fontSize: 12 }}>Try:</span>
              {['Gravity', 'Cell Division', 'Machine Learning'].map((suggestion) => (
                <button type="button" key={suggestion} className="sv-chip" onClick={() => setTopic(suggestion)} disabled={loading}>{suggestion}</button>
              ))}
            </div>
          </div>
        </div>
      </form>
      {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{error}</div>}
      <div className="card" style={{ borderRadius: 16, border: 'none' }}>
        <div className="card-body p-4">
          <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
            <h5 className="fw-bold mb-0" style={{ fontSize: 15 }}><i className="bi bi-journal-text me-2" style={{ color: '#4F46E5' }}></i>Generated Notes</h5>
            {notes && <span className="badge" style={{ background: 'rgba(79,70,229,0.1)', color: '#4F46E5', fontSize: 11 }}>{LENGTH_LABELS[generatedLength]}</span>}
          </div>

          {notes && !loading && (
            <div className="d-flex gap-2 flex-wrap mb-3">
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={generateNotes} disabled={downloading}
                style={{ borderRadius: 9, fontSize: 12 }}>
                <i className="bi bi-arrow-clockwise me-1"></i>Regenerate Notes
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={handleDownload} disabled={downloading}
                style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 9, fontSize: 12 }}>
                {downloading ? <><LoadingSpinner small />Preparing PDF...</> : <>📥 Download as PDF</>}
              </button>
            </div>
          )}

          {loading && <div className="text-center py-5"><LoadingSpinner /></div>}
          {notes && !loading && (
            <div
              ref={pdfRef}
              className="sv-notes-pdf p-3 p-md-4 rounded-3"
              style={{ background: '#fff', border: '1px solid #e5e7eb' }}
            >
              <div className="sv-notes-pdf-header">
                <div className="sv-notes-pdf-brand">PadiMate • StudyVerse</div>
                <h1>{generatedTopic || topic}</h1>
                <div className="sv-notes-pdf-length">{LENGTH_LABELS[generatedLength]}</div>
              </div>
              <NotesContent markdown={notes} />
              <div className="sv-notes-pdf-footer">Generated with PadiMate StudyVerse</div>
            </div>
          )}
          {!notes && !loading && <p className="text-center py-5 mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>Your notes will appear here.</p>}
        </div>
      </div>
    </StudyVersePage>
  );
}

export default NotesGenerator;
