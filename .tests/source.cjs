// .tests/source.cjs
//
// How the suites which read the app's scripts as text read them (views.test, core.test,
// translations.test): without comments, and with each string put away, so that a regular
// expression finds code and not what a string happens to say. No parser, no dependency. Not a
// suite: `tonka test` runs the `*.test.cjs` files only.

/**
 * A source with its comments taken out and each quoted string replaced by its number between the
 * quotes ("0", "1" …), which `strings` hold. The text of a template string goes, but what its
 * `${ … }` holds stays. JSX text is not told from code: it holds no call, and a quote in it would
 * show in `open`. A regular expression's body goes too, so that its quotes and brackets are not read.
 * What is taken out keeps its line breaks, so that the code has the lines of the source.
 * @returns {{code: string, strings: string[], open: number}} `open` the strings which end with their
 *   line and not with a quote
 */
function scan(source) {
  let out = "", i = 0, open = 0;
  const strings = [];
  const n = source.length;
  const breaks = (from, to) => source.slice(from, to).replace(/[^\n]/g, "");
  const quoted = (quote) => {
    const from = ++i;
    while(i < n && source[i] !== quote && source[i] !== "\n") i += source[i] === "\\" ? 2 : 1;
    if(source[i] === quote) strings.push(source.slice(from, i++)); else { strings.push(source.slice(from, i)); open++; }
    out += `${quote}${strings.length - 1}${quote}${breaks(from, i)}`;
  };
  const template = () => {
    out += "`";
    while(i < n && source[i] !== "`") {
      if(source[i] === "\\") { out += breaks(i, i + 2); i += 2; }
      else if(source[i] === "$" && source[i + 1] === "{") { out += "${"; i += 2; code(true); out += "}"; }
      else out += source[i++] === "\n" ? "\n" : "";
    }
    out += "`";
    i++;
  };
  const regex = () => {
    out += "/";
    i++;
    for(let inClass = false; i < n && source[i] !== "\n" && (source[i] !== "/" || inClass); i++) {
      if(source[i] === "\\") i++;
      else if(source[i] === "[") inClass = true;
      else if(source[i] === "]") inClass = false;
    }
    i++;
    out += "/";
    while(/[a-z]/.test(source[i] ?? "")) out += source[i++];
  };
  /** Reads code; inside a template's `${` it stops at the `}` which closes it. */
  function code(inside) {
    let depth = 0;
    while(i < n) {
      const c = source[i], next = source[i + 1];
      if(c === "/" && next === "/") { while(i < n && source[i] !== "\n") i++; }
      else if(c === "/" && next === "*") {
        const end = source.indexOf("*/", i + 2), to = end < 0 ? n : end + 2;
        out += ` ${breaks(i, to)}`;
        i = to;
      }
      else if(c === '"' || c === "'") quoted(c);
      else if(c === "`") { i++; template(); }
      else if(c === "/" && /^$|[(,=:[!&|?{;+*%~^-]$/.test(out.trimEnd().slice(-1))) regex();
      else {
        if(c === "{") depth++;
        else if(c === "}") { if(inside && depth === 0) { i++; return; } depth--; }
        out += c;
        i++;
      }
    }
  }
  code(false);
  return { code: out, strings, open };
}

/**
 * The functions declared at the top level of a source, `indent` spaces deep (0 in a file of the
 * views, 2 directly in the module a file of scripts/core is): `function name(` and `const name =`
 * followed by an arrow or `function`. Each runs from its first line to the line which closes the
 * brackets it opened; the comment above it is not counted.
 * @returns {Array<{name: string, from: number, lines: number}>} `from` the line it begins on, 1-based
 */
function functions(source, indent = 0) {
  const lines = scan(source).code.split("\n");
  const head = new RegExp(`^${" ".repeat(indent)}(?:(?:async\\s+)?function\\b\\s*\\*?\\s*([\\w$]+)|(?:const|let|var)\\s+([\\w$]+)\\s*=(?![=>]))`);
  const found = [];
  for(let from = 0; from < lines.length; from++) {
    const m = head.exec(lines[from]);
    if(!m) continue;
    let depth = 0, opened = false, callable = !!m[1], end = -1;
    for(let at = from; at < lines.length && end < 0; at++) {
      const text = at === from ? lines[at].slice(m[0].length) : lines[at];
      for(let k = 0; k < text.length; k++) {
        const c = text[k];
        if("([{".includes(c)) { depth++; opened = true; }
        else if(")]}".includes(c)) depth--;
        else if(depth === 0 && (text.startsWith("=>", k) || /^function\b/.test(text.slice(k)) && !/\w/.test(text[k - 1] ?? " "))) callable = true;
      }
      if(depth <= 0 && (opened || at > from) && /[;})\]]\s*$/.test(text)) end = at;
      else if(depth <= 0 && !m[1] && /;\s*$/.test(text)) end = at;
    }
    if(end < 0) end = lines.length - 1;
    if(callable) found.push({ name: m[1] || m[2], from: from + 1, lines: end - from + 1 });
  }
  return found;
}

module.exports = { scan, functions };
