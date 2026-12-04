// .tests/build.test.cjs
//
// The built page (`tonka build fortress_wallet -i -f`), when there is one: it keeps
// the content security policy and fetches no code, style or font from elsewhere.
// Without a built index.html there is nothing to check but the reader of a page's policy, which is shown on made-up pages;
// build first to check it. What only a browser shows is in docs/tests.md → Manual checks.
// Run: tonka test fortress_wallet   (or: node .tests/build.test.cjs)

const { readFileSync, existsSync } = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "index.html");
const { ok, done } = require("./check.cjs");
const { checkScript, policyOf, rulesOf } = require("./page.cjs");

/** Whether a policy is the page's: nothing by default, the page itself and the two services to connect to, no base address. */
const keeps = (policy) => { const rule = rulesOf(policy);
  return rule["default-src"] === "'none'" && rule["connect-src"] === "'self' https://api.frankfurter.dev https://www.alphavantage.co" && rule["base-uri"] === "'none'"; };
const meta = (attributes) => `<html><head><meta charset="UTF-8">${attributes}</head></html>`;
const POLICY = "default-src 'none'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://api.frankfurter.dev https://www.alphavantage.co; base-uri 'none'; form-action 'none'";
ok("the reader of a page's policy gives it whole, with 'none' and 'self' in it, in either kind of quote and in either order of the attributes, and an empty one where the page has none",
  [meta(`<meta http-equiv="Content-Security-Policy" content="${POLICY}">`), meta(`<meta content="${POLICY}" http-equiv="content-security-policy">`)]
    .every(page => policyOf(page) === POLICY && keeps(policyOf(page)))
  && policyOf(meta("<meta name=\"viewport\" content=\"width=device-width\">")) === "" && policyOf(meta("")) === ""
  && policyOf(meta(`<meta http-equiv='Content-Security-Policy' content='default-src "x"'>`)) === "default-src \"x\"");
ok("a page whose policy lacks its connect-src, names another default, lacks the base address or has no policy does not keep it, and the page's own does",
  keeps(POLICY) && !keeps(POLICY.replace(" connect-src 'self' https://api.frankfurter.dev https://www.alphavantage.co;", "")) && !keeps(POLICY.replace("default-src 'none'", "default-src 'self'"))
  && !keeps(POLICY.replace(" base-uri 'none';", "")) && !keeps(POLICY.replace("https://www.alphavantage.co", "https://www.alphavantage.co https://example.com")) && !keeps(""));

if(!existsSync(FILE)) console.log("  (skipped) no built index.html: run `tonka build fortress_wallet -i -f` to check it");
else {
  const html = readFileSync(FILE, "utf8");
  const policy = policyOf(html);
  const rule = rulesOf(policy);
  ok("the built page keeps the policy", keeps(policy), policy);
  const outside = [
    ...[...html.matchAll(/<script\b[^>]*\bsrc=["']?([^"'\s>]+)/gi)].map(m => m[1]),
    ...[...html.matchAll(/<link\b[^>]*\bhref=["']?([^"'\s>]+)/gi)].map(m => m[1]).filter(h => !/\.svg$/.test(h)),
    ...[...html.matchAll(/url\(\s*["']?((?:https?:)?\/\/[^"')]+)/gi)].map(m => m[1]),
  ].filter(u => /^(https?:)?\/\//i.test(u));
  ok("no code, style or font is fetched from elsewhere", !outside.length, outside.join(", "));
  ok("JSX is compiled: no Babel in the page", !/babel/i.test(html.match(/<head[\s\S]*?<\/head>/i)?.[0] || "")
    && !/type=["']?text\/babel/i.test(html));
  // the check of the browser (docs/browsers.md) stays the first script of the head and is the one of app.html, before the bundle which needs what it checks
  const alike = (text) => String(text).replace(/\s+/g, " ").trim();
  const checked = checkScript(html);
  ok("the check of the browser is the first script of the built page, the one of app.html", !!checked && alike(checked) === alike(checkScript(readFileSync(path.join(__dirname, "..", "app.html"), "utf8"))));
  const spare = (rule["script-src"] || "").split(" ").filter(v => /^https:/.test(v));
  if(spare.length) console.log(`  (info) the policy also names ${spare.join(", ")} for \`tonka serve\`; this page fetches nothing from them (above)`);
}

done();
