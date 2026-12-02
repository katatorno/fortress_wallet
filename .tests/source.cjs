// .tests/source.cjs
//
// How the suites which read the app's scripts as text read them (views.test, translations.test):
// without comments, and with each string put away, so that a regular expression finds code and
// not what a string happens to say. No parser, no dependency. Not a suite: `tonka test` runs
// the `*.test.cjs` files only.

/**
 * A source with its comments taken out and each quoted string replaced by its number between the
 * quotes ("0", "1" …), which `strings` hold. The text of a template string goes, but what its
 * `${ … }` holds stays. JSX text is not told from code: it holds no call, and a quote in it would
 * show in `open`. A regular expression's body goes too, so that its quotes and brackets are not read.
 * @returns {{code: string, strings: string[], open: number}} `open` the strings which end with their
 *   line and not with a quote
 */
function scan(source) {
  let out = "", i = 0, open = 0;
  const strings = [];
  const n = source.length;
  const quoted = (quote) => {
    const from = ++i;
    while(i < n && source[i] !== quote && source[i] !== "\n") i += source[i] === "\\" ? 2 : 1;
    if(source[i] === quote) strings.push(source.slice(from, i++)); else { strings.push(source.slice(from, i)); open++; }
    out += `${quote}${strings.length - 1}${quote}`;
  };
  const template = () => {
    out += "`";
    while(i < n && source[i] !== "`") {
      if(source[i] === "\\") i += 2;
      else if(source[i] === "$" && source[i + 1] === "{") { out += "${"; i += 2; code(true); out += "}"; }
      else i++;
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
      else if(c === "/" && next === "*") { const end = source.indexOf("*/", i + 2); i = end < 0 ? n : end + 2; out += " "; }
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

module.exports = { scan };
