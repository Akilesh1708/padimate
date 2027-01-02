import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studyverseAPI } from '../../services/api';
import StudyVerseMarkdown, { getApiError } from './StudyVerseMarkdown';
import './studyverse.css';
import './code.css';
import './unified.css';

const LANGUAGES = ['Python', 'Java', 'JavaScript', 'C', 'C++', 'React'];

const KEYWORDS = {
  Python: ['def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'import', 'from', 'as', 'class', 'try', 'except', 'finally', 'with', 'lambda', 'True', 'False', 'None', 'break', 'continue', 'pass', 'yield', 'global', 'nonlocal', 'raise', 'is', 'async', 'await', 'print', 'range', 'len', 'int', 'str', 'float', 'list', 'dict', 'set', 'tuple', 'append'],
  Java: ['public', 'private', 'protected', 'class', 'interface', 'extends', 'implements', 'static', 'final', 'void', 'int', 'long', 'double', 'float', 'boolean', 'char', 'String', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'new', 'this', 'super', 'try', 'catch', 'finally', 'throw', 'throws', 'import', 'package', 'null', 'true', 'false', 'System', 'out', 'println'],
  JavaScript: ['const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'class', 'extends', 'new', 'this', 'super', 'try', 'catch', 'finally', 'throw', 'import', 'export', 'from', 'default', 'async', 'await', 'true', 'false', 'null', 'undefined', 'typeof', 'instanceof', 'of', 'in', 'console', 'log'],
  C: ['int', 'float', 'double', 'char', 'void', 'long', 'short', 'unsigned', 'signed', 'const', 'static', 'struct', 'typedef', 'enum', 'union', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'sizeof', 'include', 'define', 'printf', 'scanf', 'main', 'NULL'],
  'C++': ['int', 'float', 'double', 'char', 'void', 'long', 'short', 'bool', 'const', 'static', 'struct', 'class', 'public', 'private', 'protected', 'virtual', 'namespace', 'using', 'std', 'string', 'vector', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'new', 'delete', 'try', 'catch', 'throw', 'include', 'define', 'cout', 'cin', 'endl', 'true', 'false', 'nullptr'],
  React: ['import', 'export', 'default', 'from', 'const', 'let', 'var', 'function', 'return', 'if', 'else', 'useState', 'useEffect', 'useRef', 'useMemo', 'useCallback', 'class', 'extends', 'new', 'this', 'async', 'await', 'true', 'false', 'null', 'undefined', 'props', 'React'],
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenizeCode(code, language) {
  const isPython = language === 'Python';
  const isReact = language === 'React';
  const keywordSet = new Set(KEYWORDS[language] || KEYWORDS.JavaScript);
  const parts = [];
  if (isPython) parts.push('#[^\\n]*');
  else parts.push('\\/\\/[^\\n]*', '\\/\\*[\\s\\S]*?\\*\\/');
  parts.push('"""[\\s\\S]*?"""', "'''[\\s\\S]*?'''", '`(?:\\\\.|[^`\\\\])*`', '"(?:\\\\.|[^"\\\\\\n])*"', "'(?:\\\\.|[^'\\\\\\n])*'");
  if (isReact) parts.push('</?[A-Za-z][\\w.]*');
  parts.push('\\b\\d+(?:\\.\\d+)?\\b');
  parts.push('\\b[A-Za-z_$][\\w$]*(?=\\s*\\()');
  parts.push('\\b[A-Za-z_$][\\w$]*\\b');
  const pattern = new RegExp(`(${parts.join('|')})`, 'g');
  const tokens = [];
  let lastIndex = 0;
  let match;
  while ((match = pattern.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: '', value: code.slice(lastIndex, match.index) });
    }
    const value = match[0];
    let type = '';
    if (isPython && value.startsWith('#')) type = 'com';
    else if (!isPython && (value.startsWith('//') || value.startsWith('/*'))) type = 'com';
    else if (/^["'`]/.test(value)) type = 'str';
    else if (/^\d/.test(value)) type = 'num';
    else if (isReact && value.startsWith('<')) type = 'tag';
    else if (keywordSet.has(value)) type = 'kw';
    else if (/^[A-Za-z_$]/.test(value)) {
      const rest = code.slice(match.index + value.length);
      type = /^\s*\(/.test(rest) ? 'fn' : '';
    }
    tokens.push({ type, value });
    lastIndex = match.index + value.length;
  }
  if (lastIndex < code.length) tokens.push({ type: '', value: code.slice(lastIndex) });
  return tokens;
}

function highlightTokens(code, language) {
  return tokenizeCode(code, language).map((token, index) => (
    token.type
      ? <span key={index} className={`sv-tok-${token.type}`}>{token.value}</span>
      : <React.Fragment key={index}>{token.value}</React.Fragment>
  ));
}

const TABS = [
  { key: 'english', label: 'English', tag: 'Detailed', icon: 'bi-translate' },
  { key: 'tamil', label: 'Tamil', tag: 'தமிழ்', icon: 'bi-chat-heart' },
  { key: 'thanglish', label: 'Thanglish', tag: 'Tanglish', icon: 'bi-chat-dots' },
];

function CodeExplainer() {
  const [language, setLanguage] = useState('Python');
  const [code, setCode] = useState('');
  const [explanations, setExplanations] = useState({ english: '', tamil: '', thanglish: '' });
  const [explanationTable, setExplanationTable] = useState([]);
  const [activeTab, setActiveTab] = useState('english');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const preRef = useRef(null);
  const inputRef = useRef(null);
  const gutterRef = useRef(null);
  const outputRef = useRef(null);

  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const tokens = useMemo(() => tokenizeCode(code, language), [code, language]);

  const syncScroll = () => {
    const input = inputRef.current;
    if (!input) return;
    if (preRef.current) {
      preRef.current.scrollTop = input.scrollTop;
      preRef.current.scrollLeft = input.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = input.scrollTop;
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      const input = inputRef.current;
      if (!input) return;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const next = `${code.slice(0, start)}  ${code.slice(end)}`;
      setCode(next);
      requestAnimationFrame(() => {
        input.selectionStart = start + 2;
        input.selectionEnd = start + 2;
      });
    }
  };

  const explainCode = async (event) => {
    event?.preventDefault();
    if (!code.trim()) {
      setError('Paste or type some code before explaining.');
      return;
    }
    setLoading(true);
    setError('');
    setCopied(false);
    setExplanations({ english: '', tamil: '', thanglish: '' });
    setExplanationTable([]);
    setActiveTab('english');
    try {
      const res = await studyverseAPI.codeExplain({ language, code });
      setExplanations({
        english: res.data?.english_explanation || 'No English explanation returned.',
        tamil: res.data?.tamil_explanation || 'No Tamil explanation returned.',
        thanglish: res.data?.thanglish_explanation || 'No Thanglish explanation returned.',
      });
      setExplanationTable(Array.isArray(res.data?.explanation_table) ? res.data.explanation_table : []);
      requestAnimationFrame(() => {
        if (window.innerWidth < 992 && outputRef.current) {
          outputRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const currentExplanation = explanations[activeTab] || '';

  const copyExplanation = async () => {
    if (!currentExplanation) return;
    try {
      await navigator.clipboard.writeText(currentExplanation);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the explanation. Please select and copy manually.');
    }
  };

  const downloadExplanation = () => {
    if (!currentExplanation) return;
    const blob = new Blob([currentExplanation], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `padimate-${language.toLowerCase()}-${activeTab}-explanation.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sv-code-page">
      <div className="sv-code-shell">
        <div className="sv-code-top">
          <Link to="/studyverse" className="sv-back-link sv-code-back">
            <i className="bi bi-arrow-left" aria-hidden="true"></i> Back to StudyVerse
          </Link>
          <span className="sv-code-brand"><span className="sv-code-prompt">&gt;_</span> DevLens Console</span>
        </div>

        <header className="sv-code-hero">
          <div>
            <span className="sv-code-eyebrow">CODE INTELLIGENCE</span>
            <h1>Code <span>Explainer</span></h1>
            <p>Paste your program, get a line-by-line walkthrough in English first, with Tamil and Thanglish explanations plus a structured breakdown table.</p>
          </div>
          <div className="sv-code-hero-badges" aria-hidden="true">
            <span><i className="bi bi-1-circle"></i> English</span>
            <span><i className="bi bi-2-circle"></i> தமிழ்</span>
            <span><i className="bi bi-3-circle"></i> Tanglish</span>
          </div>
        </header>

        <div className="sv-code-layout">
          <section className="sv-code-pane sv-code-editor-pane" aria-label="Code editor">
            <div className="sv-code-pane-head">
              <div className="sv-code-lang-tabs" role="tablist" aria-label="Programming language">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    role="tab"
                    aria-selected={language === lang}
                    className={language === lang ? 'is-active' : ''}
                    onClick={() => setLanguage(lang)}
                    disabled={loading}
                  >
                    {lang}
                  </button>
                ))}
              </div>
              <div className="sv-code-editor-tools">
                <span className="sv-code-counter">{lineCount} line{lineCount === 1 ? '' : 's'} · {code.length} chars</span>
                <button type="button" className="sv-code-clear-btn" onClick={() => setCode('')} disabled={loading || !code}>
                  <i className="bi bi-eraser" aria-hidden="true"></i> Clear
                </button>
              </div>
            </div>

            <form onSubmit={explainCode}>
              <div className="sv-code-editor">
                <div className="sv-code-gutter" ref={gutterRef} aria-hidden="true">
                  <div>
                    {Array.from({ length: lineCount }).map((_, index) => <span key={index}>{index + 1}</span>)}
                  </div>
                </div>
                <div className="sv-code-edit-area">
                  <pre className="sv-code-highlight" ref={preRef} aria-hidden="true">
                    <code>
                      {tokens.map((token, index) => (
                        token.type
                          ? <span key={index} className={`sv-tok-${token.type}`}>{token.value}</span>
                          : <React.Fragment key={index}>{token.value}</React.Fragment>
                      ))}
                      {'\n'}
                    </code>
                  </pre>
                  <textarea
                    ref={inputRef}
                    className="sv-code-input"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    onScroll={syncScroll}
                    onKeyDown={handleKeyDown}
                    spellCheck="false"
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    wrap="off"
                    aria-label={`${language} code editor`}
                    placeholder={`// Paste your ${language} code here...`}
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="sv-code-editor-foot">
                <span><i className="bi bi-keyboard" aria-hidden="true"></i> Press <kbd>Tab</kbd> to indent · syntax highlighting is live</span>
                <button type="submit" className="sv-code-explain-btn" disabled={loading || !code.trim()}>
                  {loading ? (
                    <><span className="spinner-border spinner-border-sm" aria-hidden="true"></span> Explaining code...</>
                  ) : (
                    <><i className="bi bi-terminal" aria-hidden="true"></i> Explain Code</>
                  )}
                </button>
              </div>
            </form>
          </section>

          <section className="sv-code-pane sv-code-output-pane" aria-label="Code explanation" ref={outputRef}>
            <div className="sv-code-output-head">
              <div>
                <span className="sv-code-output-kicker">EXPLANATION</span>
                <h2>Walkthrough</h2>
              </div>
              <div className="sv-code-output-tabs" role="tablist" aria-label="Explanation language">
                {TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    className={activeTab === tab.key ? 'is-active' : ''}
                    onClick={() => setActiveTab(tab.key)}
                    disabled={loading || (!explanations[tab.key] && !loading)}
                  >
                    <i className={`bi ${tab.icon}`} aria-hidden="true"></i>
                    <span>{tab.label}</span>
                    <small>{tab.tag}</small>
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="sv-code-error" role="alert">
                <i className="bi bi-exclamation-triangle" aria-hidden="true"></i>
                <div>
                  <strong>Could not explain that code</strong>
                  <p>{error}</p>
                </div>
                <button type="button" onClick={() => setError('')} aria-label="Dismiss error"><i className="bi bi-x-lg" aria-hidden="true"></i></button>
              </div>
            )}

            {loading && (
              <div className="sv-code-loading" aria-label="Generating explanation">
                <div className="sv-code-loading-head">
                  <span className="spinner-border" aria-hidden="true"></span>
                  <div>
                    <strong>Reading your {language} code</strong>
                    <span>Preparing English, Tamil and Thanglish explanations...</span>
                  </div>
                </div>
                <span className="sv-skel-line is-dark" style={{ width: '64%' }}></span>
                <span className="sv-skel-line is-dark" style={{ width: '96%' }}></span>
                <span className="sv-skel-line is-dark" style={{ width: '88%' }}></span>
                <span className="sv-skel-line is-dark" style={{ width: '72%' }}></span>
                <span className="sv-skel-line is-dark" style={{ width: '92%' }}></span>
              </div>
            )}

            {!loading && !currentExplanation && !error && (
              <div className="sv-code-empty">
                <div className="sv-code-empty-art" aria-hidden="true">
                  <span>&lt;/&gt;</span>
                </div>
                <h3>Your walkthrough will appear here</h3>
                <p>Paste code on the left and click <strong>Explain Code</strong>. English opens first, with Tamil and Thanglish one click away.</p>
                <div className="sv-code-empty-points">
                  <span><i className="bi bi-check2" aria-hidden="true"></i> Line-by-line explanation</span>
                  <span><i className="bi bi-check2" aria-hidden="true"></i> Step breakdown table</span>
                  <span><i className="bi bi-check2" aria-hidden="true"></i> Copy or download</span>
                </div>
              </div>
            )}

            {!loading && currentExplanation && (
              <>
                <div className="sv-code-output-toolbar">
                  <span className="sv-code-output-lang">
                    <i className="bi bi-translate" aria-hidden="true"></i>
                    {TABS.find((tab) => tab.key === activeTab)?.label} explanation
                    {activeTab === 'english' && <em>shown first</em>}
                  </span>
                  <div className="sv-code-output-actions">
                    <button type="button" onClick={copyExplanation}>
                      <i className={`bi ${copied ? 'bi-check2' : 'bi-copy'}`} aria-hidden="true"></i> {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button type="button" onClick={downloadExplanation}>
                      <i className="bi bi-download" aria-hidden="true"></i> Download
                    </button>
                  </div>
                </div>

                <div className="sv-code-explanation">
                  <StudyVerseMarkdown markdown={currentExplanation} />
                </div>

                {explanationTable.length > 0 && (
                  <div className="sv-code-table-block">
                    <div className="sv-code-table-head">
                      <span><i className="bi bi-table" aria-hidden="true"></i> Step-by-step explanation table</span>
                      <small>{explanationTable.length} entries</small>
                    </div>
                    <div className="sv-code-table-scroll">
                      <table className="sv-code-table">
                        <thead>
                          <tr>
                            <th>Line</th>
                            <th>Code</th>
                            <th>What it does</th>
                          </tr>
                        </thead>
                        <tbody>
                          {explanationTable.map((row, index) => (
                            <tr key={index}>
                              <td className="sv-code-table-line">{row.line || index + 1}</td>
                              <td className="sv-code-table-code"><code>{row.code || '—'}</code></td>
                              <td>{row.explanation || ''}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default CodeExplainer;
