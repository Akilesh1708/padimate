// Lightweight syntax tokenizer for the student programming editor.
// Zero dependencies: classifies code into keyword/string/number/comment/
// function/operator/plain tokens for live colouring while typing.

const KEYWORDS = {
  python: new Set(('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield').split(' ')),
  java: new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public record return sealed permits short static strictfp super switch synchronized this throw throws transient try var void volatile while yield').split(' ')),
  javascript: new Set(('await async break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof var void while yield as').split(' ')),
  c: new Set(('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool _Complex _Generic').split(' ')),
  cpp: new Set(('auto break case char class concept const consteval constexpr constinit continue co_await co_return co_yield default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator private protected public register reinterpret_cast requires return short signed sizeof static static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile while').split(' ')),
  typescript: new Set(('any await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface let namespace never new null number of readonly return set static string super switch this throw true try type typeof undefined unknown var void while yield as').split(' ')),
  csharp: new Set(('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly record ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using var virtual void volatile while').split(' ')),
  go: new Set(('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var').split(' ')),
  kotlin: new Set(('actual break class const continue data do dynamic else enum expect external false final finally for fun if import in infix init inline inner interface internal is it lateinit nested null object open operator out override package private protected public reified return sealed static super suspend this throw to true try typealias typeof val var vararg when while').split(' ')),
  swift: new Set(('associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private precedencegroup protocol public rethrows static struct subscript typealias var break case catch continue default defer do else fallthrough for guard if in repeat return throw switch where while as any false self Self super nil true try throws').split(' ')),
  rust: new Set(('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while').split(' ')),
  ruby: new Set(('alias and begin BEGIN break case class def do else elsif end END ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require').split(' ')),
  php: new Set(('echo function class public private protected static return if else elseif endif while endfor foreach as new try catch finally throw instanceof const abstract final interface extends implements namespace use global var int float string bool true false null array list print require include').split(' ')),
  scala: new Set(('abstract case catch class def do else extends false final finally for if implicit import lazy match new null object override package private protected return sealed super this throw trait try true type val var while with yield').split(' ')),
  dart: new Set(('abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for get hide if implements import in is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield').split(' ')),
  elixir: new Set(('def defp defmodule defmacro defmacrop do end if unless cond case try catch rescue raise throw fn receive after alias require import use in and or not true false nil when').split(' ')),
};

export const TOKEN_COLORS = {
  keyword: '#c792ea',
  string: '#a5d6a7',
  number: '#f78c6c',
  comment: '#7f848e',
  function: '#82aaff',
  operator: '#89ddff',
  plain: '#e6edf3',
};

const OPERATORS = '+-*/%=<>!&|^~?:;,.()[]{}@';

export function tokenizeCode(code, language) {
  const src = code || '';
  const lang = KEYWORDS[language] ? language : 'python';
  const kw = KEYWORDS[lang];
  const isPython = lang === 'python';
  const tokens = [];
  const push = (type, text) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last && last.type === type && (type === 'plain' || type === 'operator')) last.text += text;
    else tokens.push({ type, text });
  };

  const readString = (start, quote) => {
    // start points at the opening quote; returns index just past the string
    if (isPython && src.startsWith(quote.repeat(3), start)) {
      const end = src.indexOf(quote.repeat(3), start + 3);
      return end === -1 ? src.length : end + 3;
    }
    let j = start + 1;
    while (j < src.length) {
      const c = src[j];
      if (c === '\\') { j += 2; continue; }
      if (c === quote) return j + 1;
      if (c === '\n') return j;
      j += 1;
    }
    return j;
  };

  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1] || '';

    // comments
    if (!isPython && ch === '/' && next === '/') {
      let j = src.indexOf('\n', i);
      if (j === -1) j = n;
      push('comment', src.slice(i, j)); i = j; continue;
    }
    if (!isPython && ch === '/' && next === '*') {
      let j = src.indexOf('*/', i + 2);
      j = j === -1 ? n : j + 2;
      push('comment', src.slice(i, j)); i = j; continue;
    }
    if (isPython && ch === '#') {
      let j = src.indexOf('\n', i);
      if (j === -1) j = n;
      push('comment', src.slice(i, j)); i = j; continue;
    }

    // strings
    if (ch === '"' || ch === "'" || (ch === '`' && lang === 'javascript')) {
      const j = readString(i, ch);
      push('string', src.slice(i, j)); i = j; continue;
    }

    // numbers
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(next))) {
      const m = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?[\d_]+)?|\.\d+(?:[eE][+-]?[\d_]+)?)/.exec(src.slice(i));
      if (m) { push('number', m[0]); i += m[0].length; continue; }
    }

    // identifiers: keywords, function calls, python string prefixes
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j += 1;
      const word = src.slice(i, j);
      if (isPython && /^[rbfuRBFU]{1,2}$/.test(word) && (src[j] === '"' || src[j] === "'")) {
        const e = readString(j, src[j]);
        push('string', src.slice(i, e)); i = e; continue;
      }
      if (kw.has(word)) {
        push('keyword', word);
      } else {
        let k = j;
        while (k < n && (src[k] === ' ' || src[k] === '\t')) k += 1;
        push(src[k] === '(' ? 'function' : 'plain', word);
      }
      i = j; continue;
    }

    if (OPERATORS.includes(ch)) { push('operator', ch); i += 1; continue; }

    push('plain', ch); i += 1;
  }
  return tokens;
}
