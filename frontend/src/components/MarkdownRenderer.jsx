import React from 'react';

// Convert any raw LaTeX in tutor replies (new or from old stored chats) into
// plain readable maths: \frac{a}{b} -> (a / b), \times -> ×, $...$ markers
// removed, \[ \] removed. Fenced code blocks are left untouched.
function cleanLatexSegment(s) {
  let out = s
    .replace(/\\\[|\\\]/g, '\n')
    .replace(/\\\(|\\\)/g, '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1');
  for (let i = 0; i < 5; i++) {
    const next = out.replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '($1 / $2)');
    if (next === out) break;
    out = next;
  }
  out = out
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, '√($1)')
    .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\mathrm\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pm/g, '±')
    .replace(/\\leq/g, '≤')
    .replace(/\\le(?![a-zA-Z])/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\ge(?![a-zA-Z])/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\%/g, '%')
    .replace(/\^\{([^{}]+)\}/g, '^($1)')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/\\/g, '');
  return out;
}

function cleanLatex(text) {
  const codeParts = [];
  let src = String(text).replace(/```[\s\S]*?(?:```|$)/g, (m) => {
    codeParts.push(m);
    return `\u0000${codeParts.length - 1}\u0000`;
  });
  src = cleanLatexSegment(src);
  return src.replace(/\u0000(\d+)\u0000/g, (_, i) => codeParts[Number(i)]);
}

function MarkdownRenderer({ content }) {
  if (!content) return null;

  const processContent = (rawText) => {
    let html = cleanLatex(rawText)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const lines = html.split('\n');
    const result = [];
    let inCodeBlock = false;
    let codeContent = '';
    let codeLang = '';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line.startsWith('```')) {
        if (inCodeBlock) {
          result.push({ type: 'code', content: codeContent, lang: codeLang });
          codeContent = '';
          codeLang = '';
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeLang = line.slice(3).trim();
        }
        continue;
      }

      if (inCodeBlock) {
        codeContent += (codeContent ? '\n' : '') + line;
        continue;
      }

      if (line.trim() === '') {
        result.push({ type: 'spacer' });
        continue;
      }

      if (line.startsWith('### ')) {
        result.push({ type: 'h3', content: line.slice(4) });
        continue;
      }
      if (line.startsWith('## ')) {
        result.push({ type: 'h2', content: line.slice(3) });
        continue;
      }
      if (line.startsWith('# ')) {
        result.push({ type: 'h1', content: line.slice(2) });
        continue;
      }

      // Tutor teaching structure: highlight the final answer, and render
      // Question/Concept/Step/Shortcut lines as readable headings.
      const plainLine = line.replace(/\*\*/g, '').trim();
      if (/^Final Answer\b/i.test(plainLine)) {
        result.push({ type: 'final', content: line });
        continue;
      }
      if (/^(Question|Concept|Step\s*\d+|Shortcut|Example|Note)\b/i.test(plainLine)) {
        result.push({ type: 'h3', content: line });
        continue;
      }

      const imageMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imageMatch) {
        result.push({ type: 'image', alt: imageMatch[1], src: imageMatch[2] });
        continue;
      }

      const listMatch = line.match(/^(\s*)[-*+]\s+(.*)/);
      if (listMatch) {
        result.push({ type: 'li', content: listMatch[2], indent: listMatch[1].length });
        continue;
      }

      const numListMatch = line.match(/^(\s*)\d+[.)]\s+(.*)/);
      if (numListMatch) {
        result.push({ type: 'li', content: numListMatch[2], indent: numListMatch[1].length });
        continue;
      }

      result.push({ type: 'p', content: line });
    }

    if (inCodeBlock && codeContent) {
      result.push({ type: 'code', content: codeContent, lang: codeLang });
    }

    return result;
  };

  const renderInline = (text) => {
    return text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code style="background:rgba(79,70,229,0.15);padding:2px 6px;border-radius:4px;font-size:13px;color:#A78BFA">$1</code>')
      .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:#818CF8;text-decoration:underline">$1</a>');
  };

  const blocks = processContent(content);

  return (
    <div>
      {blocks.map((block, i) => {
        if (block.type === 'spacer') {
          return <div key={i} style={{ height: 8 }} />;
        }
        if (block.type === 'code') {
          return (
            <div key={i} style={{
              position: 'relative', margin: '8px 0', borderRadius: 8,
              background: '#1a1a2e', border: '1px solid rgba(255,255,255,0.08)',
              overflow: 'hidden',
            }}>
              {block.lang && (
                <div style={{
                  padding: '4px 12px', fontSize: 11, color: 'rgba(255,255,255,0.4)',
                  borderBottom: '1px solid rgba(255,255,255,0.06)',
                  background: 'rgba(0,0,0,0.2)',
                  textTransform: 'uppercase', letterSpacing: 0.5,
                }}>
                  {block.lang}
                </div>
              )}
              <div style={{ padding: '12px 14px', overflow: 'auto' }}>
                <pre style={{ margin: 0, fontFamily: "'Fira Code','Consolas',monospace", fontSize: 13, lineHeight: 1.5, color: '#e2e8f0', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {block.content}
                </pre>
              </div>
              <button onClick={() => navigator.clipboard.writeText(block.content)} style={{
                position: 'absolute', top: 6, right: 6,
                background: 'rgba(255,255,255,0.08)', border: 'none', color: 'rgba(255,255,255,0.4)',
                cursor: 'pointer', fontSize: 12, padding: '4px 8px', borderRadius: 4,
              }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.15)'; e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}>
                <i className="bi bi-clipboard me-1"></i>Copy
              </button>
            </div>
          );
        }
        if (block.type === 'h1') {
          return <h1 key={i} style={{ fontSize: 20, fontWeight: 700, margin: '12px 0 8px', color: 'inherit', lineHeight: 1.3 }} dangerouslySetInnerHTML={{ __html: renderInline(block.content) }} />;
        }
        if (block.type === 'h2') {
          return <h2 key={i} style={{ fontSize: 17, fontWeight: 700, margin: '10px 0 6px', color: 'inherit', lineHeight: 1.3 }} dangerouslySetInnerHTML={{ __html: renderInline(block.content) }} />;
        }
        if (block.type === 'image') {
          return (
            <a key={i} href={block.src} target="_blank" rel="noopener noreferrer" title="Click to preview full size" style={{ display: 'block', margin: '8px 0' }}>
              <img src={block.src} alt={block.alt} style={{
                maxWidth: '100%', width: 'auto', maxHeight: 420, borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.12)', display: 'block',
              }} />
            </a>
          );
        }
        if (block.type === 'final') {
          return (
            <div key={i} style={{
              margin: '10px 0 4px', padding: '10px 14px', borderRadius: 10,
              background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(16,185,129,0.45)',
              borderLeft: '4px solid #10B981', fontSize: 15, fontWeight: 700,
              color: '#059669', lineHeight: 1.5, wordBreak: 'break-word',
            }}>
              <span dangerouslySetInnerHTML={{ __html: renderInline(block.content) }} />
            </div>
          );
        }
        if (block.type === 'h3') {
          return <h3 key={i} style={{ fontSize: 15, fontWeight: 700, margin: '12px 0 4px', color: '#A5B4FC', lineHeight: 1.35 }} dangerouslySetInnerHTML={{ __html: renderInline(block.content) }} />;
        }
        if (block.type === 'li') {
          return (
            <div key={i} style={{ display: 'flex', gap: 8, paddingLeft: block.indent + 16, marginBottom: 2 }}>
              <span style={{ color: '#818CF8', flexShrink: 0 }}>•</span>
              <span style={{ fontSize: 14, lineHeight: 1.6, color: 'inherit' }} dangerouslySetInnerHTML={{ __html: renderInline(block.content) }} />
            </div>
          );
        }
        return (
          <p key={i} style={{ fontSize: 14, lineHeight: 1.7, marginBottom: 4, color: 'inherit' }}>
            <span dangerouslySetInnerHTML={{ __html: renderInline(block.content) }} />
          </p>
        );
      })}
    </div>
  );
}

export default MarkdownRenderer;
