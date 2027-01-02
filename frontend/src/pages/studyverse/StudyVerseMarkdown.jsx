import React from 'react';

const INLINE_PATTERN = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*)/g;

function renderInline(text) {
  return String(text).split(INLINE_PATTERN).map((part, index) => {
    if (!part) return null;
    if (part.length > 4 && ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__')))) {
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
  let code = null;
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
  const flushCode = () => {
    if (code) {
      blocks.push({ type: 'code', text: code.lines.join('\n'), key: code.key });
      code = null;
    }
  };

  lines.forEach((rawLine) => {
    const trimmed = rawLine.trim();

    if (code) {
      if (/^```/.test(trimmed)) {
        flushCode();
      } else {
        code.lines.push(rawLine);
      }
      return;
    }
    if (/^```/.test(trimmed)) {
      flushList();
      flushTable();
      code = { lines: [], key: key++ };
      return;
    }

    const isTableRow = trimmed.startsWith('|') && trimmed.split('|').length >= 3;
    if (!isTableRow) flushTable();

    if (!trimmed) {
      flushList();
      return;
    }
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushList();
      blocks.push({ type: 'hr', key: key++ });
      return;
    }
    if (isTableRow) {
      flushList();
      if (!table) table = { rows: [], key: key++ };
      table.rows.push(trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
      return;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushList();
      blocks.push({ type: 'heading', depth: Math.min(heading[1].length, 4), text: heading[2], key: key++ });
      return;
    }

    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      flushList();
      blocks.push({ type: 'quote', text: quote[1], key: key++ });
      return;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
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
    blocks.push({ type: 'paragraph', text: trimmed, key: key++ });
  });

  flushList();
  flushTable();
  flushCode();
  return blocks;
}

function StudyVerseMarkdown({ markdown, className = '' }) {
  const blocks = buildBlocks(markdown);
  if (!blocks.length) return null;
  return (
    <div className={`sv-md ${className}`.trim()}>
      {blocks.map((block) => {
        if (block.type === 'hr') return <hr key={block.key} />;
        if (block.type === 'code') {
          return <pre key={block.key} className="sv-md-code"><code>{block.text}</code></pre>;
        }
        if (block.type === 'heading') {
          const Tag = block.depth <= 1 ? 'h3' : block.depth === 2 ? 'h4' : block.depth === 3 ? 'h5' : 'h6';
          return <Tag key={block.key}>{renderInline(block.text)}</Tag>;
        }
        if (block.type === 'quote') {
          return <blockquote key={block.key}>{renderInline(block.text)}</blockquote>;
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
            <div className="sv-md-table-wrap" key={block.key}>
              <table className="sv-md-table">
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

export const safeFilename = (value, fallback = 'PadiMate') => {
  const cleaned = String(value || fallback)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
};

export const formatBytes = (bytes) => {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const getApiError = (err) => (
  err?.response?.data?.error
  || (err?.code === 'ECONNABORTED' ? 'The request took too long. Please try again.' : '')
  || err?.message
  || 'Something went wrong. Please try again.'
);

export default StudyVerseMarkdown;
