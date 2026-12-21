import React, { useMemo, useRef, useState } from 'react';
import { tokenizeCode, TOKEN_COLORS } from '../../utils/codeHighlight';

// Syntax-highlighting code editor: a transparent-text textarea layered over a
// highlighted <pre>, with a synced line-number gutter. Same value/onChange
// contract as a plain textarea, so existing state, Run/Submit flows and
// per-question code preservation in the parent are unchanged. Header carries
// the language dropdown + format/reset/fullscreen tools; the footer shows
// Saved state and cursor Ln/Col, like professional coding platforms.
const FONT_FAMILY = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
const LINE_HEIGHT = 20;

const LANG_BTN_STYLE = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: '#37375a', color: '#e6edf3',
  border: '1px solid #45475a', borderRadius: 8, padding: '4px 10px', fontSize: 13, cursor: 'pointer',
};
const ICON_BTN_STYLE = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 30, height: 28,
  background: 'transparent', color: '#c9d1e3', border: 'none', borderRadius: 6, fontSize: 15, cursor: 'pointer',
};

function CodeEditor({ value = '', onChange, language = 'python', disabled = false, placeholder = '', rows = 8, languages = null, onLanguageChange = null }) {
  const taRef = useRef(null);
  const preRef = useRef(null);
  const gutterRef = useRef(null);
  const rootRef = useRef(null);
  const [langOpen, setLangOpen] = useState(false);
  const [cursor, setCursor] = useState({ ln: 1, col: 1 });

  const tokens = useMemo(() => tokenizeCode(value, language), [value, language]);
  const lineCount = (value || '').split('\n').length;
  const height = rows * LINE_HEIGHT + 20;
  const currentLabel = (languages || []).find((l) => l.id === language)?.label || language;

  const syncScroll = (e) => {
    const { scrollTop, scrollLeft } = e.currentTarget;
    if (preRef.current) { preRef.current.scrollTop = scrollTop; preRef.current.scrollLeft = scrollLeft; }
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop;
  };

  const updateCursor = (ta) => {
    if (!ta) return;
    const pos = ta.selectionStart ?? 0;
    const before = (ta.value || '').slice(0, pos);
    setCursor({ ln: before.split('\n').length, col: pos - before.lastIndexOf('\n') });
  };

  const insertAtCursor = (ta, text) => {
    const s = ta.selectionStart ?? value.length;
    const en = ta.selectionEnd ?? s;
    onChange(value.slice(0, s) + text + value.slice(en));
    const pos = s + text.length;
    requestAnimationFrame(() => {
      try { ta.focus(); ta.setSelectionRange(pos, pos); updateCursor(ta); } catch (err) { /* noop */ }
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

  const formatCode = () => {
    if (disabled || !value) return;
    onChange(value.split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n'));
  };

  const resetCode = () => {
    if (disabled || !value) return;
    if (window.confirm('Reset code? Your current code will be cleared.')) onChange('');
  };

  const toggleFullscreen = () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (rootRef.current) rootRef.current.requestFullscreen();
    } catch (err) { /* fullscreen unavailable */ }
  };

  const sharedTextStyle = {
    fontFamily: FONT_FAMILY, fontSize: 13, lineHeight: `${LINE_HEIGHT}px`,
    whiteSpace: 'pre', tabSize: 2,
  };

  return (
    <div ref={rootRef} className="code-editor-root"
      style={{ display: 'flex', flexDirection: 'column', background: '#1e1e2e', border: '1px solid #45475a', borderRadius: 10, overflow: 'hidden' }}>
      <style>{`.code-editor-input::placeholder{color:#8b93a7;opacity:1}.code-editor-root:fullscreen{background:#1e1e2e}.code-editor-root:fullscreen .ce-mid{flex:1;min-height:0}.code-editor-root:fullscreen textarea.code-editor-input{height:100% !important}`}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 12px', background: '#252535', borderBottom: '1px solid #45475a', position: 'relative' }}>
        <span style={{ color: '#fff', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <i className="bi bi-code-slash" style={{ color: '#4ade80' }}></i>Code
        </span>
        {languages && onLanguageChange && (
          <div style={{ position: 'relative' }}>
            <button type="button" disabled={disabled} onClick={() => setLangOpen((o) => !o)} style={LANG_BTN_STYLE}>
              {currentLabel}<i className={`bi ${langOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`} style={{ fontSize: 10 }}></i>
            </button>
            {langOpen && (
              <>
                <div onClick={() => setLangOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }}></div>
                <div style={{
                  position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 41, width: 430, maxWidth: '90vw',
                  maxHeight: 320, overflowY: 'auto', background: '#252535', border: '1px solid #45475a', borderRadius: 10,
                  padding: 8, display: 'grid', gridTemplateColumns: 'repeat(3,minmax(110px,1fr))', gap: 2,
                  boxShadow: '0 16px 40px rgba(0,0,0,.5)',
                }}>
                  {languages.map((l) => (
                    <button key={l.id} type="button" onClick={() => { onLanguageChange(l.id); setLangOpen(false); }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', width: '100%',
                        background: l.id === language ? '#37375a' : 'transparent', color: l.id === language ? '#fff' : '#c9d1e3',
                        border: 'none', borderRadius: 6, padding: '7px 10px', fontSize: 13, cursor: 'pointer',
                      }}>
                      <span style={{ width: 16, display: 'inline-flex', justifyContent: 'center', flexShrink: 0 }}>
                        {l.id === language && <i className="bi bi-check-lg"></i>}
                      </span>
                      {l.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        <span style={{ flex: 1 }}></span>
        {!disabled && (
          <>
            <button type="button" title="Format code" onClick={formatCode} style={ICON_BTN_STYLE}><i className="bi bi-braces"></i></button>
            <button type="button" title="Reset code" onClick={resetCode} style={ICON_BTN_STYLE}><i className="bi bi-arrow-counterclockwise"></i></button>
          </>
        )}
        <button type="button" title="Fullscreen" onClick={toggleFullscreen} style={ICON_BTN_STYLE}><i className="bi bi-arrows-fullscreen"></i></button>
      </div>
      <div className="ce-mid" style={{ display: 'flex', minHeight: 0 }}>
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
            onChange={(e) => { onChange(e.target.value); updateCursor(e.currentTarget); }}
            onScroll={syncScroll} onKeyDown={handleKeyDown}
            onSelect={(e) => updateCursor(e.currentTarget)}
            onClick={(e) => updateCursor(e.currentTarget)}
            onKeyUp={(e) => updateCursor(e.currentTarget)}
            style={{
              position: 'relative', display: 'block', width: '100%', height, padding: '10px 12px',
              background: 'transparent', color: 'transparent', caretColor: '#e6edf3',
              border: 'none', outline: 'none', resize: 'none', overflow: 'auto', ...sharedTextStyle,
            }} />
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 12px', background: '#252535', borderTop: '1px solid #45475a', fontSize: 12, color: '#9aa3b2' }}>
        <span><i className="bi bi-check2 me-1" style={{ color: '#4ade80' }}></i>Saved</span>
        <span>Ln {cursor.ln}, Col {cursor.col}</span>
      </div>
    </div>
  );
}

export default CodeEditor;
