// .tests/page.cjs
//
// How the suites read a page (app.html, or the built index.html): the scripts of its head in their order, so that "the first script
// of the page" is a rule about text, and its content security policy, whole, as the tag holds it. Not a suite: `tonka test` runs the
// `*.test.cjs` files only.

/** The scripts of the head of `html` in their order: `{ src, text }`, `src` null for one written in the page. */
function headScripts(html) {
  const head = (/<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "").replace(/<!--[\s\S]*?-->/g, "");
  return [...head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .map(m => ({ src: /\bsrc=["']?([^"'\s>]+)/i.exec(m[1])?.[1] ?? null, text: m[2] }));
}

/** The text of the check of the browser: the first script of the head, when it is written in the page and holds the check; else null. */
function checkScript(html) {
  const first = headScripts(html)[0];
  return first && !first.src && /\bFortressCaps\b/.test(first.text) && /\bFortressBlocked\b/.test(first.text) ? first.text : null;
}

/**
 * The content security policy of a page, as its `<meta http-equiv="Content-Security-Policy">` holds it: the whole value of `content`,
 * whichever kind of quote the attribute is in (the value has `'none'` and `'self'` in it) and whichever order the attributes are in; "" where there is none.
 */
function policyOf(html) {
  for(const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if(!/\bhttp-equiv\s*=\s*(["']?)content-security-policy\1/i.test(tag)) continue;
    const value = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if(value) return value[1] ?? value[2];
  }
  return "";
}

/** A policy as its rules: `{ "default-src": "'none'", … }`, each name with what follows it. */
const rulesOf = (policy) => Object.fromEntries(policy.split(";").map(p => p.trim().split(/\s+/)).filter(p => p[0]).map(([name, ...v]) => [name, v.join(" ")]));

module.exports = { headScripts, checkScript, policyOf, rulesOf };
