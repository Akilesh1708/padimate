import React, { useMemo, useRef } from 'react';
import { tokenizeCode, TOKEN_COLORS } from '../../utils/codeHighlight';

// Syntax-highlighting code editor: a transparent-text textarea layered over a
// highlighted <pre>, with a synced line-number gutter. Same value/onChange
// contract as a plain textarea, so existing state, Run/Submit flows and
// per-question code preservation in the parent are unchanged.
const FONT_FAMILY = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const LINE_HEIGHT = 20;

function CodeEditor({ value = '', onChange, language = 'python', disabled = false, placeholder = '', rows = 8 }) {
  const taRef = useRef(null);
  const preRef = useRef(null);
  const gutterRef = useRef(null);

  const tokens = useMemo(() => tokenizeCode(value, language), [value, language]);
  const lineCount = (value || '').split('\n').length;
  const height = rows * LINE_HEIGHT + 20;

  const syncScroll = (e) => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (preRef.current) { preRef.current.scrollTop = scrollTop; preRef.current.scrollLeft = scrollLeft; }
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop;
  };

  const insertAtCursor = (ta, text) => {
    const s = ta.selectionStart ?? value.length;
    const en = ta.selectionEnd ?? s;
    onChange(value.slice(0, s) + text + value.slice(en));
    const pos = s + text.length;
    requestAnimationFrame(() => {
      try { ta.focus(); ta.setSelectionRange(pos, pos); } catch (err) { /* noop */ }
    });
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    const ta = e.currentTarget;
    if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor(ta, '  ');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const before = (value || '').slice(0, ta.selectionStart ?? value.length);
      const line = before.split('\n').pop() || '';
      const indent = (line.match(/^[ \t]*/) || [''])[0];
      let extra = '';
      if (language === 'python' && /:\s*$/.test(line)) extra = '  ';
      else if (language !== 'python' && /\{\s*$/.test(line)) extra = '  ';
      insertAtCursor(ta, '\n' + indent + extra);
    }
  };

  const sharedTextStyle = {
    fontFamily: FONT_FAMILY, fontSize: 13, lineHeight: `${LINE_HEIGHT}px`,
    whiteSpace: 'pre', tabSize: 2,
  };

  return (
    <div style={{ display: 'flex', background: '#1e1e2e', border: '1px solid #45475a', borderRadius: 10, overflow: 'hidden' }}>
      <style>{'.code-editor-input::placeholder{color:#8b93a7;opacity:1}'}</style>
      <div ref={gutterRef} aria-hidden="true"
        style={{
          width: Math.max(36, String(lineCount).length * 9 + 20), flexShrink: 0, overflow: 'hidden',
          background: '#181825', paddingTop: 10, textAlign: 'right', userSelect: 'none',
        }}>
        {Array.from({ length: lineCount }, (_, idx) => (
          <div key={idx} style={{ height: LINE_HEIGHT, lineHeight: `${LINE_HEIGHT}px`, paddingRight: 10, fontFamily: FONT_FAMILY, fontSize: 12, color: '#6c7086' }}>
            {idx + 1}
          </div>
        ))}
      </div>
      <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
        <pre ref={preRef} aria-hidden="true"
          style={{
            position: 'absolute', inset: 0, margin: 0, padding: '10px 12px', overflow: 'auto',
            pointerEvents: 'none', color: TOKEN_COLORS.plain, ...sharedTextStyle,
          }}>
          {tokens.map((tok, idx) => (
            <span key={idx} style={{ color: TOKEN_COLORS[tok.type], fontStyle: tok.type === 'comment' ? 'italic' : 'normal' }}>{tok.text}</span>
          ))}
          {'\n'}
        </pre>
        <textarea ref={taRef} className="code-editor-input" spellCheck={false} disabled={disabled}
          value={value} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll} onKeyDown={handleKeyDown}
          style={{
            position: 'relative', display: 'block', width: '100%', height, padding: '10px 12px',
            background: 'transparent', color: 'transparent', caretColor: '#e6edf3',
            border: 'none', outline: 'none', resize: 'none', overflow: 'auto', ...sharedTextStyle,
          }} />
      </div>
    </div>
  );
}

export default CodeEditor;
