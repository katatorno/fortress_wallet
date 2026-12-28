// .tests/proxy.test.cjs
//
// The price go-between (proxy/prices.mjs, with proxy/wrangler.toml) run in Node with EODHD stood in for by a `fetch` which writes down
// what it was asked: what the Worker takes (two questions and a preflight, nothing else, in the parts each allows), whom it answers
// (the pages of `ORIGINS`, whole, and no other), the key (in a header, to EODHD as `api_token` only), what is asked of EODHD (an address
// built from a constant and the parts checked, no redirect, no cache, a time limit, nothing of the page's headers), what is given back
// (rows of a shape of its own, refusals in a word, never EODHD's text, the key nowhere), and that the files keep it all: no storage, no
// secret, no log. A rule about the text of the files is a function of sources, shown to find a breach made up for it. No network is used.
// Run: tonka test fortress_wallet   (or: node .tests/proxy.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { APP, loadCore } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");

const read = (file) => fs.readFileSync(path.join(APP, file), "utf8").replace(/\r\n/g, "\n");
const has = (list, ...parts) => parts.every(p => list.some(line => line.includes(p)));

// ---------------------------------------------------------------- rules about the files, as functions of their text

/** A reader of the small part of TOML `wrangler.toml` is written in: whole-line comments, `[table]`, `[[array of tables]]` and `key = "text" | true | false | a whole number`. */
function toml(text) {
  const root = {};
  let at = root;
  const value = (v) => /^"[^"\\]*"$/.test(v) ? v.slice(1, -1) : v === "true" ? true : v === "false" ? false : /^-?\d+$/.test(v) ? Number(v) : undefined;
  for(const [i, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if(!line || line.startsWith("#")) continue;
    let m;
    if((m = /^\[\[([\w.-]+)\]\]$/.exec(line))) { at = {}; (root[m[1]] ??= []).push(at); continue; }
    if((m = /^\[([\w.-]+)\]$/.exec(line))) { at = root[m[1]] = {}; continue; }
    if((m = /^([\w-]+)\s*=\s*(.+)$/.exec(line)) && value(m[2]) !== undefined) { at[m[1]] = value(m[2]); continue; }
    throw new Error(`line ${i + 1} is not in the part of TOML this reader knows: ${raw}`);
  }
  return root;
}

const SITE = "https://fortress.tomaszmeyer.com";
const isDay = (s) => { const d = new Date(`${s}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(d) && d.toISOString().startsWith(s); };

/** What is wrong with a `wrangler.toml`: anything beyond the little the Worker needs (a store, a secret, a log, an address of its own), and what it must say. */
function wranglerProblems(text) {
  let c;
  try { c = toml(text); } catch(e) { return [e.message]; }
  const problems = [];
  const only = (what, got, list) => Object.keys(got).filter(k => !list.includes(k)).forEach(k => problems.push(`${what} has \`${k}\`, which the go-between does not need`));
  only("the file", c, ["name", "main", "compatibility_date", "workers_dev", "routes", "observability", "vars"]);
  if(c.name !== "fortress-prices") problems.push("the name is not fortress-prices");
  if(c.main !== "prices.mjs") problems.push("the main file is not prices.mjs");
  if(typeof c.compatibility_date !== "string" || !isDay(c.compatibility_date)) problems.push("the compatibility date is no day of the calendar");
  else if(c.compatibility_date < "2024-11-11") problems.push("the compatibility date is before 2024-11-11, from which `fetch` takes the cache option the Worker asks with");
  if(c.workers_dev !== false) problems.push("workers_dev is not false");
  const routes = Array.isArray(c.routes) ? c.routes : [];
  if(routes.length !== 1 || routes[0].pattern !== "fortress-prices.tomaszmeyer.com" || routes[0].custom_domain !== true) problems.push("the one route is not the custom domain fortress-prices.tomaszmeyer.com");
  routes.forEach(r => only("a route", r, ["pattern", "custom_domain"]));
  if(!c.observability || c.observability.enabled !== false) problems.push("observability is not switched off");
  else only("the observability table", c.observability, ["enabled"]);
  if(!c.vars) problems.push("there is no [vars]");
  else {
    only("[vars]", c.vars, ["ORIGINS"]);
    const entries = String(c.vars.ORIGINS ?? "").split(",");
    const fine = (o) => o === SITE || /^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(o);
    if(!entries.includes(SITE)) problems.push(`ORIGINS lacks ${SITE}`);
    entries.filter(o => !fine(o)).forEach(o => problems.push(`ORIGINS holds "${o}", which is neither the page nor a development address of this computer`));
    if(new Set(entries).size !== entries.length) problems.push("ORIGINS names a page twice");
  }
  return problems;
}

/** What is wrong with the Worker's source: a log, a variable of the environment but `ORIGINS`, a store, an import, an address but EODHD's, an export but the one. */
function sourceProblems(text) {
  const problems = [];
  if(/\bconsole\b/.test(text)) problems.push("it names the console");
  for(const m of text.matchAll(/\benv\??\.(\w+)/g)) if(m[1] !== "ORIGINS") problems.push(`it reads env.${m[1]}`);
  if(/\b(caches|localStorage|sessionStorage|indexedDB|XMLHttpRequest|WebSocket|importScripts|waitUntil|eval)\b|new Function/.test(text)) problems.push("it names a store, a second way out or a way to run text");
  if(/^\s*import\b|\brequire\(|\bimport\(/m.test(text)) problems.push("it imports");
  const addresses = [...text.matchAll(/\b[a-z]+:\/\/[^\s"'`)]+/g)].map(m => m[0]);
  if(addresses.length !== 1 || addresses[0] !== "https://eodhd.com/api/") problems.push(`it names addresses other than EODHD's: ${addresses.join(" ")}`);
  if((text.match(/^export /gm) || []).length !== 1 || !/^export default \{\n  async fetch\(request, env\) \{/m.test(text)) problems.push("it does not give just `export default { fetch }`");
  const [first, second, third] = text.split("\n");
  if(first !== "// proxy/prices.mjs" || second !== "//" || !/^\/\/ \S/.test(third ?? "")) problems.push("it does not open with its path, an empty comment line and what it holds");
  return problems;
}

/** What is wrong with an address the Worker asked EODHD for: anything but the constant, one of the two paths, the key and the parameters of its question. */
function addressProblems(address) {
  let u;
  try { u = new URL(address); } catch { return ["it is no address"]; }
  const problems = [];
  if(u.protocol !== "https:" || u.host !== "eodhd.com" || u.username || u.password || u.port || u.hash) problems.push("it is not plain https://eodhd.com");
  const eod = /^\/api\/eod\/[A-Z0-9-]{1,15}\.[A-Z0-9]{1,10}$/.test(u.pathname), search = /^\/api\/search\/[^/]+$/.test(u.pathname) && !/%2f|%5c|\.\./i.test(u.pathname);
  if(!eod && !search) problems.push(`its path is none of the two: ${u.pathname}`);
  const names = [...u.searchParams.keys()].join();
  if(names !== (eod ? "api_token,fmt,from" : "api_token,fmt,limit")) problems.push(`its parameters are ${names}`);
  return problems;
}

// ---------------------------------------------------------------- the Worker, with EODHD stood in for

const KEY = "k3y-AbC.123_xyz";                            // made up: a key of the right shape
const OTHER_KEY = "Zq9.Zq9-Zq9_Zq9";
const wrangler = toml(read("proxy/wrangler.toml"));
const ENV = { ORIGINS: wrangler.vars.ORIGINS };
const BASE = "https://fortress-prices.tomaszmeyer.com";

const calls = [];                                          // what EODHD was asked since the last `ask`
const everyCall = [];
let reply = () => ({ status: 200, body: [] });
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init });
  everyCall.push({ url: String(url), init });
  const r = await reply(String(url), init);
  const empty = [204, 205, 304].includes(r.status);
  return new Response(empty ? null : typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status, headers: r.headers ?? {} });
};

const seen = [];                                           // every answer the Worker gave, for the rules which hold for all of them
let worker, threw = 0;            // `threw`: how many questions made the Worker throw, which it must never do

/** One request to the Worker: the answer (status, headers, text, json), and in `calls` what it asked EODHD. */
async function ask(target, { origin = SITE, key = KEY, method = "GET", headers = {}, answer = { status: 200, body: [] }, ...rest } = {}) {
  calls.length = 0;
  reply = typeof answer === "function" ? answer : () => answer;
  const h = new Headers(headers);
  if(origin !== null) h.set("Origin", origin);
  if(key !== null) h.set("X-Price-Key", key);
  const env = "env" in rest ? rest.env : ENV;
  let res;
  try { res = await worker.fetch(new Request(`${BASE}${target}`, { method, headers: h }), env); }
  catch(e) { res = new Response(`the Worker threw: ${e && e.message}`, { status: 500 }); threw++; }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  const out = { status: res.status, headers: res.headers, text, json, calls: calls.slice(), origin, key, env };
  seen.push(out);
  return out;
}
const word = (r) => r.json && r.json.error;
const refused = (r, status, said) => r.status === status && word(r) === said && !r.calls.length;
const sentTo = (r) => r.calls.length === 1 ? r.calls[0].url : null;

(async () => {
  const mod = await import(pathToFileURL(path.join(APP, "proxy", "prices.mjs")).href);
  worker = mod.default;

  // ---------------------------------------------------------------- what it gives
  ok("the module gives one thing, `fetch`, as the default of a module", Object.keys(mod).join() === "default" && Object.keys(worker).join() === "fetch" && typeof worker.fetch === "function");

  // ---------------------------------------------------------------- the question about a day's closes
  const SAMPLE = [{ date: "2026-12-21", open: 336.2, high: 342.59, low: 336, close: 342.01, adjusted_close: 341.5, volume: 39083800 },
    { date: "2026-12-22", open: 342, high: 345, low: 340, close: 344.5, adjusted_close: 344.1, volume: 1 }];
  {
    const r = await ask("/eod/AAPL.US?from=2026-12-01", { answer: { status: 200, body: SAMPLE } });
    ok("a question about a symbol and a day is asked of EODHD once, at the address built of its constant, the symbol, the key, the format and the day",
      sentTo(r) === `https://eodhd.com/api/eod/AAPL.US?api_token=${KEY}&fmt=json&from=2026-12-01`, JSON.stringify(r.calls.map(c => c.url)));
    ok("what comes back is each day's date, open and plain close and nothing more: the adjusted close, the high, the low and the volume stay behind",
      r.status === 200 && r.text === '[{"date":"2026-12-21","open":336.2,"close":342.01},{"date":"2026-12-22","open":342,"close":344.5}]', r.text);
    ok("what comes back is JSON, never kept: `Cache-Control: no-store`", /^application\/json/.test(r.headers.get("content-type")) && r.headers.get("cache-control") === "no-store");
    const none = await ask("/eod/AAPL.US?from=2026-12-01", { answer: { status: 200, body: [] } });
    ok("a symbol with no rows gives an empty list", none.status === 200 && none.text === "[]");
    const odd = await ask("/eod/AAPL.US?from=2026-12-01", { answer: { status: 200, body: '[{"date":"2026-12-21","open":"x","close":1e999},{"date":5,"open":null,"close":3}]' } });
    ok("a field of the wrong type, or no number, comes back as null, and a row has no other field",
      odd.text === '[{"date":"2026-12-21","open":null,"close":null},{"date":null,"open":null,"close":3}]', odd.text);
    const part = await ask("/eod/AAPL.US?from=2026-12-01", { answer: { status: 200, body: '[{"date":"2026-12-23","open":340},{"date":"2026-12-24","open":341,"close":null},{"date":"2026-12-26","close":343.5}]' } });
    ok("a row with no close, or a null one, stays on the list with a null: what to do with it is the app's to decide, not the Worker's",
      part.text === '[{"date":"2026-12-23","open":340,"close":null},{"date":"2026-12-24","open":341,"close":null},{"date":"2026-12-26","open":null,"close":343.5}]', part.text);
  }
  {
    const good = ["AAPL.US", "BRK-B.US", "CDR.WAR", "LYQ2.XETRA", "A.B", "0700.HK", "ABCDEFGHIJKLMNO.US", "AAPL.ABCDEFGHIJ"];
    const found = [];
    for(const s of good) { const r = await ask(`/eod/${s}?from=2026-12-01`); if(r.status !== 200 || !sentTo(r)?.startsWith(`https://eodhd.com/api/eod/${s}?`)) found.push(s); }
    ok("a symbol of a code of up to 15 capitals, digits and dashes, a dot and an exchange of up to 10 capitals and digits is asked about", !found.length, found.join());
    const bad = ["aapl.us", "AAPL.us", "ABCDEFGHIJKLMNOP.US", "AAPL.ABCDEFGHIJK", "AAPL", "AAPL.", ".US", "A.B.C", "AAPL.U-S", "AA%20PL.US", "AAPL.US%00", "%41APL.US", "AAPL%2eUS",
      "AAPL.US%20", "%C5%81%C3%93D.WAR", "AAPL@evil.US", "..%2f..%2fx", "AAPL.US%0d%0a", "AAPL.US%2fx", "AAPL.US%5cx", "AAPL%2fUS", "AAPL.US%252e", "AAPL.US%3fx=1", "AAPL.US%23"];
    const missed = [];
    for(const s of bad) { const r = await ask(`/eod/${s}?from=2026-12-01`); if(!refused(r, 400, "request")) missed.push(`${s}: ${r.status}`); }
    ok("a symbol in lower case, too long, with no exchange, with two dots, a space, a letter of another alphabet, an escape of any kind or anything which might leave its place in the address is refused with 400, and EODHD is not asked", !missed.length, missed.join(" | "));
  }
  {
    const found = [];
    for(const d of ["2026-12-01", "2024-02-29", "2000-02-29", "1990-01-01", "2026-02-28"]) { const r = await ask(`/eod/AAPL.US?from=${d}`); if(r.status !== 200 || !sentTo(r).endsWith(`&from=${d}`)) found.push(d); }
    ok("a day of the calendar is taken, a leap day too", !found.length, found.join());
    const bad = ["2026-02-29", "2100-02-29", "2026-13-01", "2026-00-10", "2026-12-32", "2026-12-00", "26-12-01", "2026-1-1", "20261201", "2026-12-01x", "2026-12-01T00:00:00", "", "%202026-12-01",
      "2026-12-01%20", "2026-12-01%0a", "%EF%BC%92026-12-01", "2026/12/01", "today", "2026-12-01%2f", "2026-12-01&x"];
    const missed = [];
    for(const d of bad) { const r = await ask(`/eod/AAPL.US?from=${d}`); if(!refused(r, 400, "request") && !refused(r, 404, "request")) missed.push(`${d}: ${r.status}`); }
    ok("a day which is not a day of the calendar, or is written otherwise, is refused (400, or 404 where it is a second parameter), and EODHD is not asked", !missed.length, missed.join(" | "));
    const strict = [];
    for(const d of bad.filter(d => !d.includes("&"))) { const r = await ask(`/eod/AAPL.US?from=${d}`); if(r.status !== 400) strict.push(`${d}: ${r.status}`); }
    ok("a bad day, with nothing else in the question, is a 400 and no other word", !strict.length, strict.join(" | "));
    ok("a question with no day is refused with 400", refused(await ask("/eod/AAPL.US"), 400, "request") && refused(await ask("/eod/AAPL.US?"), 400, "request") && refused(await ask("/eod/AAPL.US?from"), 400, "request"));
  }
  {
    const extra = ["&api_token=abc", "&fmt=csv", "&limit=5", "&to=2026-12-31", "&from=2026-12-02", "&x", "&=1", "&FROM=2026-12-01"];
    const missed = [];
    for(const e of extra) { const r = await ask(`/eod/AAPL.US?from=2026-12-01${e}`); if(!refused(r, 404, "request")) missed.push(`${e}: ${r.status}`); }
    ok("a parameter it does not know, or the day twice, is a 404 and EODHD is not asked", !missed.length, missed.join(" | "));
    const alone = [];
    for(const e of ["?From=2026-12-01", "?api_token=abc&from=2026-12-01", "?to=2026-12-01", "?x=1"]) { const r = await ask(`/eod/AAPL.US${e}`); if(!refused(r, 404, "request")) alone.push(`${e}: ${r.status}`); }
    ok("a name of another case, the key in the address and a parameter in place of the day are a 404 as well", !alone.length, alone.join(" | "));
  }

  // ---------------------------------------------------------------- the search
  {
    const good = [["/search/apple", "apple"], ["/search/Apple%20Inc.", "Apple%20Inc."], ["/search/S%26P%20500", "S%26P%20500"], ["/search/%20apple%20", "apple"],
      ["/search/%C5%BBabka", "%C5%BBabka"], ["/search/e%CC%81", "%C3%A9"], ["/search/%E6%9D%B1%E4%BA%AC", "%E6%9D%B1%E4%BA%AC"], ["/search/%D0%9A%D0%A2", "%D0%9A%D0%A2"],
      ["/search/BRK-B", "BRK-B"], ["/search/3M", "3M"], [`/search/${"a".repeat(40)}`, "a".repeat(40)], ["/search/a.b", "a.b"], ["/search/Apple%20%20Inc", "Apple%20%20Inc"],
      ["/search/%CE%94%CE%B5%CE%B9", "%CE%94%CE%B5%CE%B9"]];
    const found = [];
    for(const [target, sent] of good) {
      const r = await ask(target);
      if(sentTo(r) !== `https://eodhd.com/api/search/${sent}?api_token=${KEY}&fmt=json&limit=15` || r.status !== 200) found.push(`${target}: ${sentTo(r)}`);
    }
    ok("a text of letters of any alphabet, digits, spaces, dots, dashes and ampersands is asked about, trimmed and in one normal form, the way a text is written in an address, with the key, the format and the number of rows", !found.length, found.join(" | "));
    const refusals = [["/search/." , 404], ["/search/%2e", 404], ["/search/%2e%2e", 404], ["/search/..%2f", 400], ["/search/%2e%2e%2f", 400], ["/search/a%2fb", 400], ["/search/a%3fb", 400], ["/search/a%23b", 400],
      ["/search/a%25b", 400], ["/search/%252e%252e", 400], ["/search/%252f", 400], ["/search/a..b", 400], ["/search/a%2e%2eb", 400], ["/search/a@b", 400], ["/search/a%40b", 400],
      ["/search/a%5Cb", 400], ["/search/a%0d%0ab", 400], ["/search/a%00b", 400], ["/search/%E0%A4%A", 400], ["/search/%ED%A0%80", 400], ["/search/a%2Bb", 400], ["/search/a+b", 400],
      ["/search/a,b", 400], ["/search/a;b", 400], ["/search/%3Cscript%3E", 400], ["/search/-", 400], ["/search/&", 400], ["/search/%20-%20", 400], ["/search/%20%20", 400],
      ["/search/a%C2%A0b", 400], ["/search/a%09b", 400], [`/search/${"a".repeat(41)}`, 400], [`/search/${"%C5%BB".repeat(41)}`, 400], ["/search/a/b", 404], ["/search/a\\b", 404],
      ["/search/apple?x=1", 404], ["/search/apple?from=2026-12-01", 404], ["/search/apple?api_token=abc", 404]];
    const missed = [];
    for(const [target, status] of refusals) { const r = await ask(target); if(!refused(r, status, "request")) missed.push(`${target}: ${r.status}`); }
    ok("a text with an escape of a slash, a question mark, a number sign or a percent sign, double encoding, two dots, an @, a backslash, a control character, a bad escape, no letter or digit, none at all or more than 40 characters is refused, EODHD is not asked, and a text which has no place of its own in the address is another path", !missed.length, missed.join(" | "));
    const stays = [];
    for(const [target] of good) { const r = await ask(target); const u = new URL(sentTo(r)); if(u.pathname.split("/").length !== 4) stays.push(target); }
    ok("what is sent on of a text is one part of the path, whatever the text", !stays.length, stays.join());
    // the page's own rule for the text of a search (`Online.search`) is the Worker's: a text one sends is a text the other takes, and the part of the path they send on is the same
    const page = [];
    const fetched = async (url) => { page.push(String(url)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => [] }; };
    const { Online } = (() => { const l = loadCore(["online.js"], { Config: { priceProxy: "https://prices.example" }, fetch: fetched, AbortSignal }); return { Online: l.run("Online") }; })();
    const decoded = (target) => { try { return decodeURIComponent(target.slice("/search/".length).split("?")[0]); } catch { return null; } };
    const texts = [...new Set([...good, ...refusals].map(([target]) => decoded(target)).filter(t => t !== null).concat([" apple ", "\u017babka", "e\u0301", "a".repeat(40), "a".repeat(41), "A&B", "a\u00a0b", "..", "a..b",
      "x.y", "", " ", "-", "\u30c8\u30e8\u30bf", "\u0e01\u0e32", "\u0663\u0662", "a\u200bb", "1", "\u00b2", "\u2160", "a\u0301".repeat(30), "\u0301", "a b", "a\tb"]))];
    const differ = [];
    for(const t of texts) {
      page.length = 0;
      await Online.search(t, { key: KEY });
      const w = await ask("/search/" + encodeURIComponent(t));
      const sends = page.length === 1, takes = w.status === 200 && w.calls.length === 1;
      if(sends !== takes) differ.push(JSON.stringify(t) + (sends ? ": the page sends it, the Worker refuses" : ": the page keeps it back, the Worker takes it"));
      else if(sends && new URL(page[0]).pathname.split("/")[2] !== new URL(sentTo(w)).pathname.split("/")[3]) differ.push(JSON.stringify(t) + ": not the same part of the path");
    }
    ok("the page sends a text of a search exactly when the Worker takes it, and the part of the path they send on is the same, for every text of the search checks above and more (" + texts.length + ")", !differ.length && texts.length > 40, differ.join(" | "));
  }
  {
    const other = ["/", "/eod", "/eod/", "/search", "/search/", "/EOD/AAPL.US", "/api/eod/AAPL.US", "//eod/AAPL.US", "/eod//AAPL.US", "/eod/AAPL.US/", "/eod/AAPL.US/extra", "/favicon.ico",
      "/search/apple/", "/eod/AAPL.US/..", "/eod/..", "/eod/%2e%2e/AAPL.US", "/exchanges", "/user"];
    const missed = [];
    for(const t of other) { const r = await ask(`${t}${t.startsWith("/eod") ? "?from=2026-12-01" : ""}`); if(!refused(r, 404, "request")) missed.push(`${t}: ${r.status}`); }
    ok("any other path is a 404, with the right key and page, and EODHD is not asked", !missed.length, missed.join(" | "));
  }

  // ---------------------------------------------------------------- the methods and the preflight
  {
    const missed = [];
    for(const method of ["POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
      for(const target of ["/eod/AAPL.US?from=2026-12-01", "/search/apple", "/nowhere"]) {
        const r = await ask(target, { method });
        if(r.status !== 405 || r.calls.length || r.headers.get("allow") !== "GET, OPTIONS" || r.headers.get("access-control-allow-origin") !== SITE) missed.push(`${method} ${target}: ${r.status}`);
        else if(method !== "HEAD" && word(r) !== "request") missed.push(`${method} ${target}: ${word(r)}`);
      }
    }
    ok("any other method is a 405 `request` which says what is allowed, shown to a page which is allowed, and EODHD is not asked", !missed.length, missed.join(" | "));
  }
  {
    const pre = { method: "OPTIONS", key: null, headers: { "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "x-price-key" } };
    const r = await ask("/eod/AAPL.US?from=2026-12-01", pre);
    ok("a preflight of a page which is allowed is a 204 with the page's address, the method GET, the header X-Price-Key and an age, and EODHD is not asked",
      r.status === 204 && r.text === "" && !r.calls.length && r.headers.get("access-control-allow-origin") === SITE && r.headers.get("access-control-allow-methods") === "GET"
      && r.headers.get("access-control-allow-headers") === "X-Price-Key" && /^[1-9]\d*$/.test(r.headers.get("access-control-max-age")) && /\bOrigin\b/.test(r.headers.get("vary")), JSON.stringify([...r.headers]));
    const s = await ask("/search/apple", pre);
    const bad = await ask("/eod/not%20a%20symbol?from=nonsense", pre);
    ok("it is the same for the search, and for a question whose symbol or day the real request will refuse", s.status === 204 && !s.calls.length && bad.status === 204 && !bad.calls.length);
    const dev = await ask("/search/apple", { ...pre, origin: "http://localhost:3000" });
    ok("the page of the development server gets its own address back", dev.status === 204 && dev.headers.get("access-control-allow-origin") === "http://localhost:3000");
    ok("a preflight of another path is a 404, and of a page which is not allowed a 403 with no header of CORS",
      refused(await ask("/nowhere", pre), 404, "request") && refused(await ask("/search/apple", { ...pre, origin: "https://evil.example" }), 403, "origin"));
  }

  // ---------------------------------------------------------------- the key
  {
    const found = [];
    for(const k of ["abcdefgh", "a".repeat(128), "A.b_c-d1"]) { const r = await ask("/search/apple", { key: k }); if(r.status !== 200 || !sentTo(r).includes(`api_token=${k}&`)) found.push(k); }
    ok("a key of 8 to 128 letters, digits, dots, underscores and dashes is taken, whole", !found.length, found.join());
    const bad = [null, "", "abcdefg", "a".repeat(129), "abc defgh", "abcdefgh/", "abcdefg@h", "abcdefg%41", "abcdefg+h", "abcdefg=h", "abc,defgh", "abcdefgh\u00e9", "a;b;cdefgh"];
    const missed = [];
    for(const k of bad) { const r = await ask("/search/apple", { key: k }); if(!refused(r, 401, "key")) missed.push(`${JSON.stringify(k)}: ${r.status}`); }
    ok("a key which is missing, too short or too long, or has any other character is a 401 `key`, and EODHD is not asked", !missed.length, missed.join(" | "));
    const r2 = await ask("/search/apple", { key: null, headers: { "X-Price-Key": "abcdefgh1, abcdefgh2" } });
    ok("two keys in one request are no key", refused(r2, 401, "key"));
    const inUrl = await ask(`/search/apple?api_token=${KEY}`, { key: null });
    ok("a key in the address is never taken, for it is a parameter nobody knows (404), and it is not sent on", refused(inUrl, 404, "request"));
    const both = await ask(`/eod/AAPL.US?api_token=${KEY}&from=2026-12-01`);
    ok("not even with a key in the header too", refused(both, 404, "request"));
    const sent = await ask("/search/apple", { key: OTHER_KEY });
    ok("the key goes to EODHD as the parameter `api_token` and nowhere else: not in the path, not in a header", new URL(sentTo(sent)).searchParams.get("api_token") === OTHER_KEY
      && sentTo(sent).split(OTHER_KEY).length === 2 && !JSON.stringify(sent.calls[0].init).includes(OTHER_KEY) && !sent.text.includes(OTHER_KEY), sentTo(sent));
  }

  // ---------------------------------------------------------------- whom it answers
  {
    const foreign = [SITE + ".example.com", SITE + ":8443", SITE + "/", "http://fortress.tomaszmeyer.com", "https://FORTRESS.tomaszmeyer.com", "https://xfortress.tomaszmeyer.com",
      "https://evil.example", "https://evil.example/https://fortress.tomaszmeyer.com", "https://fortress.tomaszmeyer.com@evil.example", "https://fortress.tomaszmeyer.com.", "null", "*", "",
      "http://localhost:3000.evil.example", "http://localhost:3001", "http://localhost", "https://localhost:3000", "http://127.0.0.1:3000/x", "http://127.0.0.1:30000", null];
    const missed = [];
    const targets = ["/eod/AAPL.US?from=2026-12-01", "/search/apple", "/nowhere", "/eod/bad?from=x"];
    for(const origin of foreign) {
      for(const method of ["GET", "OPTIONS", "POST"]) {
        for(const target of targets) {
          const r = await ask(target, { origin, method });
          const cors = [...r.headers.keys()].filter(k => k.startsWith("access-control-"));
          if(!refused(r, 403, "origin") || cors.length) missed.push(`${origin} ${method} ${target}: ${r.status} ${cors.join()}`);
        }
      }
    }
    ok("a page which is not in the list, or no page, is a 403 `origin` with no header of CORS and EODHD is not asked, whatever the method, and where the address only begins as one on the list, ends with something or differs in a letter, a scheme or a port", !missed.length, missed.slice(0, 6).join(" | "));
  }
  {
    const found = [];
    for(const origin of ENV.ORIGINS.split(",")) {
      const r = await ask("/search/apple", { origin });
      if(r.status !== 200 || r.headers.get("access-control-allow-origin") !== origin || !/\bOrigin\b/.test(r.headers.get("vary")) || !/\bRetry-After\b/i.test(r.headers.get("access-control-expose-headers"))) found.push(origin);
    }
    ok("each page of the list gets its own address back, `Vary: Origin`, and `Retry-After` shown to it", !found.length && ENV.ORIGINS.split(",").length >= 3, found.join());
  }
  {
    const nobody = [undefined, {}, { ORIGINS: "" }, { ORIGINS: "   " }, { ORIGINS: "," }, { ORIGINS: "*" }, { ORIGINS: "null" }, { ORIGINS: 5 }, { ORIGINS: null }, { ORIGINS: [SITE] },
      { ORIGINS: "https://a.example/path,https://b.example?x,https://c.example#y,ftp://d.example,https://e example" }];
    const missed = [];
    for(const env of nobody) {
      for(const origin of [SITE, "*", "null", "https://a.example/path", "https://b.example"]) {
        const r = await ask("/search/apple", { origin, env });
        if(!refused(r, 403, "origin") || [...r.headers.keys()].some(k => k.startsWith("access-control-"))) missed.push(`${JSON.stringify(env)} ${origin}`);
      }
    }
    ok("with no list, an empty one, one of `*` or one of entries which are no scheme, host and port nobody may ask, and the list is never taken for a wildcard", !missed.length, missed.slice(0, 5).join(" | "));
    const two = { ORIGINS: " https://a.example , https://b.example:8080 ,, *" };
    const a = await ask("/search/apple", { origin: "https://a.example", env: two });
    const b = await ask("/search/apple", { origin: "https://b.example:8080", env: two });
    const star = await ask("/search/apple", { origin: "*", env: two });
    const c = await ask("/search/apple", { origin: "https://b.example", env: two });
    ok("the entries of the list are trimmed and each one is a page; `*` among them is left out, and a port makes another page",
      a.headers.get("access-control-allow-origin") === "https://a.example" && b.headers.get("access-control-allow-origin") === "https://b.example:8080"
      && star.status === 403 && c.status === 403);
  }
  {
    const r = await ask("/search/apple", { origin: SITE, answer: { status: 429, body: "slow down", headers: { "Content-Type": "text/html", "Retry-After": "7" } } });
    ok("a refusal is shown to the page which asked too, so the page can read the reason, and the time to wait with it",
      r.status === 429 && r.headers.get("access-control-allow-origin") === SITE && r.headers.get("retry-after") === "7" && /Retry-After/.test(r.headers.get("access-control-expose-headers")));
    const none = await ask("/search/apple", { key: "short" });
    const nope = await ask("/search/apple", { method: "PUT" });
    const nf = await ask("/nowhere");
    ok("so is every refusal of the Worker's own: a 401, a 405 and a 404 carry the page's address",
      [none, nope, nf].every(x => x.headers.get("access-control-allow-origin") === SITE));
  }

  // ---------------------------------------------------------------- what is asked of EODHD
  {
    const r = await ask("/eod/AAPL.US?from=2026-12-01", { headers: { Cookie: "session=s3cret", Authorization: "Bearer topsecret", Referer: `${SITE}/page`, "User-Agent": "Mozilla/5.0 (made up)",
      "X-Forwarded-For": "203.0.113.9", "CF-Connecting-IP": "203.0.113.9", "X-Custom": "custom-value-1", "Accept-Language": "pl-PL", "Content-Type": "text/plain" } });
    const init = r.calls[0].init;
    const all = JSON.stringify([r.calls[0].url, init, Object.entries(init.headers)]);
    ok("nothing of the page's headers is passed on: EODHD gets one header of the Worker's own, `Accept`, and no cookie, no address, no browser's name",
      Object.keys(init.headers).join() === "Accept" && init.headers.Accept === "application/json" && !/s3cret|topsecret|203\.0\.113|custom-value|Mozilla|pl-PL|fortress\.tomaszmeyer/.test(all), all);
    ok("it is a GET, with no body, which follows no redirect (the key is in the address) and goes round Cloudflare's cache with `cache: \"no-store\"` and no `cf` option beside it, for the two together break every question",
      init.method === "GET" && init.body === undefined && init.redirect === "manual" && init.cache === "no-store" && init.cf === undefined, JSON.stringify(init));
    ok("it has a time limit", init.signal instanceof AbortSignal);
  }
  {
    const real = AbortSignal.timeout, limits = [];
    AbortSignal.timeout = (ms) => { limits.push(ms); return real.call(AbortSignal, 15); };
    const hang = (url, init) => new Promise((_, no) => init.signal.addEventListener("abort", () => no(init.signal.reason)));
    const keep = setInterval(() => {}, 1000);                  // the timer of a signal does not keep Node alive by itself
    const r = await ask("/search/apple", { answer: hang });
    clearInterval(keep);
    AbortSignal.timeout = real;
    ok("the limit is 25 seconds, and an answer which does not come by then is a 504 `service`", limits.join() === "25000" && r.status === 504 && word(r) === "service" && r.calls.length === 1, `${limits} ${r.status} ${r.text}`);
    const aborted = await ask("/search/apple", { answer: () => { throw new DOMException("gone", "AbortError"); } });
    ok("a request which is aborted is a 504 as well", aborted.status === 504 && word(aborted) === "service");
  }
  {
    const found = [];
    const cases = [[401, "key"], [402, "limit"], [403, "plan"], [404, "symbol"], [429, "pace"]];
    for(const [status, said] of cases) {
      const body = `Unauthenticated. The token ${KEY} is not valid. Ask https://eodhd.com/api/eod/AAPL.US?api_token=${KEY} again`;
      const r = await ask("/search/apple", { answer: { status, body, headers: { "Content-Type": "text/html" } } });
      if(r.status !== status || r.text !== JSON.stringify({ error: said }) || r.text.includes(KEY) || r.text.includes("Unauthenticated")) found.push(`${status}: ${r.status} ${r.text}`);
    }
    ok("the refusals of EODHD are told in a word with the same status (401 key, 402 limit, 403 plan, 404 symbol, 429 pace), and the text of the refusal, which has the key in it, is not passed on", !found.length, found.join(" | "));
    const other = [];
    for(const status of [400, 418, 500, 502, 503, 504, 301, 302, 307, 308, 204, 304, 206]) {
      const r = await ask("/search/apple", { answer: { status, body: `see ${KEY}`, headers: { Location: `https://evil.example/?api_token=${KEY}` } } });
      if(r.status !== 502 || r.text !== '{"error":"service"}' || r.headers.has("location") || r.text.includes(KEY)) other.push(`${status}: ${r.status} ${r.text}`);
    }
    ok("any other answer which is not a 200, a redirect among them, is a 502 `service`, and no address of it is passed on", !other.length, other.join(" | "));
    const partial = [];
    for(const status of [201, 202, 203, 206, 226]) {
      const r = await ask("/eod/AAPL.US?from=2026-12-01", { answer: { status, body: JSON.stringify(SAMPLE) } });
      if(r.status !== 502 || r.text !== '{"error":"service"}') partial.push(`${status}: ${r.status}`);
    }
    ok("a 2xx which is no 200 is a 502 `service` as well, even with a good list for a body: only a 200 is an answer", !partial.length, partial.join(" | "));
    const strange = [];
    for(const body of ['{"error":"x"}', '"Invalid API call"', "null", "7", "Invalid API call. Token abc", "", "<html>oops</html>", "[null]", "[1]", '["a"]', "[[]]"]) {
      const r = await ask("/search/apple", { answer: { status: 200, body } });
      if(r.status !== 502 || r.text !== '{"error":"service"}') strange.push(`${body}: ${r.status}`);
    }
    ok("a 200 which is no list of rows (an object, a text, nothing, a list of anything but objects) is a 502 `service`", !strange.length, strange.join(" | "));
    const failed = await ask("/search/apple", { answer: () => { throw new Error(`fetch failed for https://eodhd.com/api/search/apple?api_token=${KEY}`); } });
    const failedText = await ask("/search/apple", { answer: () => { throw `no ${KEY}`; } });
    ok("a request which fails is a 502 `service`, and what it said, the key in it, is not passed on", failed.status === 502 && failed.text === '{"error":"service"}' && failedText.status === 502 && failedText.text === '{"error":"service"}');
  }
  {
    const waits = [["30", "30"], ["0", "0"], ["030", "30"], ["30 ", "30"], ["Wed, 21 Oct 2026 07:28:00 GMT", null], ["1.5", null], ["-3", null], ["", null], ["abc", null], ["1234567", null]];
    const found = [];
    for(const [sent, given] of waits) {
      const r = await ask("/search/apple", { answer: { status: 429, body: "x", headers: { "Content-Type": "text/html", "Retry-After": sent } } });
      if(r.status !== 429 || r.headers.get("retry-after") !== given) found.push(`${JSON.stringify(sent)}: ${r.headers.get("retry-after")}`);
    }
    ok("the time to wait of a 429 comes through where it is a number of seconds, and is dropped where it is anything else", !found.length, found.join(" | "));
    const none = await ask("/search/apple", { answer: { status: 429, body: "x", headers: { "Content-Type": "text/html" } } });
    const on503 = await ask("/search/apple", { answer: { status: 503, body: "x", headers: { "Retry-After": "5" } } });
    const on402 = await ask("/search/apple", { answer: { status: 402, body: "x", headers: { "Content-Type": "text/html", "Retry-After": "5" } } });
    ok("a 429 with no time to wait gives none, and a time to wait of another refusal is not passed on, whether the Worker names that refusal or not",
      none.status === 429 && !none.headers.has("retry-after") && on503.status === 502 && !on503.headers.has("retry-after") && on402.status === 402 && !on402.headers.has("retry-after"));
  }

  {
    const twice = [];
    const statuses = [200, 201, 203, 206, 400, 401, 402, 403, 404, 418, 429, 500, 502, 503, 504, 301, 302, 307, 308, 204, 304];
    for(const target of ["/eod/AAPL.US?from=2026-12-01", "/search/apple"]) {
      for(const status of statuses) {
        const r = await ask(target, { answer: { status, body: JSON.stringify(SAMPLE), headers: { "Retry-After": "3" } } });
        if(r.calls.length !== 1) twice.push(`${target} ${status}: ${r.calls.length}`);
      }
      const failures = [["no list", { status: 200, body: "{}" }], ["bad JSON", { status: 200, body: "oops" }], ["a network error", () => { throw new TypeError("fetch failed"); }],
        ["an abort", () => { throw new DOMException("x", "AbortError"); }]];
      for(const [what, answer] of failures) { const r = await ask(target, { answer }); if(r.calls.length !== 1) twice.push(`${target} ${what}: ${r.calls.length}`); }
    }
    ok("EODHD is asked exactly once for each question, whatever it answers (a list, a refusal of any kind, a failing, a redirect, a 2xx which is no 200, no list, a network error, an abort; a time limit is held in its own check): every question costs the key one of the day's few", !twice.length, twice.join(" | "));
  }

  // ---------------------------------------------------------------- the search's rows
  {
    const FOUND = [{ Code: "AAPL", Exchange: "US", Name: "Apple Inc.", Type: "Common Stock", Country: "USA", Currency: "USD", ISIN: "US0378331005", isPrimary: true, previousClose: 326.57, previousCloseDate: "2026-09-10" },
      { Code: "CDR", Exchange: "WAR", Name: "CD Projekt", Type: "Common Stock", Country: "Poland", Currency: "PLN", isPrimary: true, previousClose: null, previousCloseDate: null },
      { Code: "IWDA", Exchange: "LSE", Name: "Made-up World ETF", Type: "ETF", Currency: "USD", previousClose: 101.5, previousCloseDate: "2026-12-24" },
      { Code: "X1", Exchange: "PA", Name: 5, Type: "Bond", previousClose: "n/a" }];
    const r = await ask("/search/apple", { answer: { status: 200, body: FOUND } });
    const expected = [{ code: "AAPL", exchange: "US", name: "Apple Inc.", type: "Common Stock", currency: "USD", close: 326.57, day: "2026-09-10" },
      { code: "CDR", exchange: "WAR", name: "CD Projekt", type: "Common Stock", currency: "PLN", close: null, day: null },
      { code: "IWDA", exchange: "LSE", name: "Made-up World ETF", type: "ETF", currency: "USD", close: 101.5, day: "2026-12-24" },
      { code: "X1", exchange: "PA", name: null, type: "Bond", currency: null, close: null, day: null }];
    ok("a search gives each row as code, exchange, name, type, currency, the last close and its day, in the order EODHD had them, and nothing of the rest (country, ISIN, the primary mark)",
      r.status === 200 && r.text === JSON.stringify(expected), r.text);
    ok("it filters nothing: shares, an ETF and a bond, of any exchange, all come", r.json.length === 4);
  }

  // ---------------------------------------------------------------- how the questions are put together, on many
  {
    let seed = 20261228;
    const next = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (list) => list[Math.floor(next() * list.length)];
    const pieces = ["eod", "search", "AAPL.US", "CDR.WAR", "..", ".", "%2e%2e", "%2e", "%2f", "%2F", "%5c", "\\", "@", "?", "#", "%", "%25", "%252f", "%0d%0a", "%00", "evil.example", "https://evil.example",
      "apple", "%20", ":", "//", "/", "a b", "\u0142", "%C5%82", "&", "=", "from=2026-12-01", "api_token=x", "from=2026-12-01&from=2026-12-02", "-", "_", ";", ",", "+", "%C5", "%ED%A0%80", "é", "e%CC%81", "1", "AAPL", "US"];
    const symbols = ["AAPL.US", "CDR.WAR", "BRK-B.US", "aapl.us", "AAPL", "A.B.C", "AAPL.US%2f", "%2e%2e", "AAPL@x.US", "ABCDEFGHIJKLMNOP.US"];
    const days = ["2026-12-01", "2024-02-29", "2026-02-29", "2026-13-01", "", "x", "2026-12-01%20"];
    const texts = ["apple", "Apple%20Inc.", "S%26P", "%C5%BBabka", "a%2fb", "..", "%2e%2e", "a..b", "%20", "-", "a%00b", "a@b", "%25", "e%CC%81"];
    let asked = 0, bad = [], shapes = new Set();
    for(let i = 0; i < 4000; i++) {
      const parts = Array.from({ length: 1 + Math.floor(next() * 5) }, () => pick(pieces));
      const odd = pick(["/", "/eod/", "/search/", "/eod/", "/search/"]) + parts.join(pick(["", "", "/", "?"]));
      const built = pick([`/eod/${pick(symbols)}?from=${pick(days)}${pick(["", "", "", "&x=1"])}`, `/search/${pick(texts)}${pick(["", "", "", "?x=1"])}`]);
      const target = next() < 0.3 ? odd : built;
      let valid = true;
      try { new URL(BASE + target); } catch { valid = false; }
      if(!valid) continue;
      const method = pick(["GET", "GET", "GET", "OPTIONS", "POST"]);
      const r = await ask(target, { method, key: pick([KEY, KEY, null, "short", OTHER_KEY]), origin: pick([SITE, SITE, SITE, "https://evil.example", null]) });
      shapes.add(r.status);
      if(r.calls.length > 1) bad.push(`${target}: ${r.calls.length} questions`);
      for(const c of r.calls) { asked++; const p = addressProblems(c.url); if(p.length) bad.push(`${target}: ${c.url} ${p.join(", ")}`); }
    }
    ok("on 4000 questions put together of odd pieces, EODHD is asked at most once and only at an address of the constant, one of the two paths, no further host, user, port or fragment, and the parameters of its question",
      !bad.length && asked > 100 && [200, 204, 400, 401, 403, 404, 405].every(s => shapes.has(s)), `${asked} asked; ${bad.slice(0, 4).join(" | ")}; ${[...shapes]}`);
    ok("the rule about an address finds an address of another host, with a user or a port, with the host as a prefix, with a second parameter, with a path out of its place and a symbol in lower case",
      !addressProblems(`https://eodhd.com/api/eod/AAPL.US?api_token=${KEY}&fmt=json&from=2026-12-01`).length && !addressProblems(`https://eodhd.com/api/search/apple%20inc?api_token=${KEY}&fmt=json&limit=15`).length
      && has(addressProblems("https://eodhd.com.evil.example/api/eod/AAPL.US?api_token=k&fmt=json&from=2026-12-01"), "not plain https://eodhd.com")
      && has(addressProblems("https://user@eodhd.com/api/search/a?api_token=k&fmt=json&limit=15"), "not plain")
      && has(addressProblems("https://eodhd.com:8443/api/search/a?api_token=k&fmt=json&limit=15"), "not plain")
      && has(addressProblems("http://eodhd.com/api/search/a?api_token=k&fmt=json&limit=15"), "not plain")
      && has(addressProblems("https://eodhd.com/api/search/a?api_token=k&fmt=json&limit=15&x=1"), "its parameters are")
      && has(addressProblems("https://eodhd.com/api/search/a%2fb?api_token=k&fmt=json&limit=15"), "its path is none")
      && has(addressProblems("https://eodhd.com/api/search/a/b?api_token=k&fmt=json&limit=15"), "its path is none")
      && has(addressProblems("https://eodhd.com/api/eod/aapl.us?api_token=k&fmt=json&from=2026-12-01"), "its path is none")
      && has(addressProblems("https://eodhd.com/api/user?api_token=k&fmt=json"), "its path is none") && has(addressProblems("not an address"), "no address"));
  }

  // ---------------------------------------------------------------- what every answer has, and what none has
  {
    const all = seen.length;
    const notKept = seen.filter(r => r.headers.get("cache-control") !== "no-store").length;
    const notJson = seen.filter(r => r.status !== 204 && (!/^application\/json/.test(r.headers.get("content-type") ?? "") || r.json === undefined)).length;
    const star = seen.filter(r => r.headers.get("access-control-allow-origin") === "*").length;
    const wrongPage = seen.filter(r => r.headers.has("access-control-allow-origin") && r.headers.get("access-control-allow-origin") !== r.origin).length;
    const withKey = seen.filter(r => r.key && (r.text.includes(r.key) || [...r.headers.values()].some(v => v.includes(r.key)))).length;
    const home = seen.filter(r => r.env === ENV && ENV.ORIGINS.split(",").includes(r.origin) && r.headers.get("access-control-allow-origin") !== r.origin).length;
    const varies = seen.filter(r => !/\bOrigin\b/.test(r.headers.get("vary") ?? "")).length;
    ok(`all ${all} answers this suite got were kept nowhere (\`no-store\`), and every one with a body was JSON`, all > 3000 && !notKept && !notJson, `${notKept} kept, ${notJson} not JSON`);
    ok("not one of them said `*` to anyone, or named a page which was not the one asking, and every page of the list was named back in every answer it got", !star && !wrongPage && !home, `${star} stars, ${wrongPage} other pages, ${home} unnamed`);
    ok("not one of them held the key it was asked with, in its body or in a header, whatever EODHD said, and every one said `Vary: Origin`", !withKey && !varies, `${withKey} with the key, ${varies} with no Vary`);
    const cors = (r) => [...r.headers.keys()].filter(k => k.startsWith("access-control-")).sort().join();
    const PLAIN = "access-control-allow-origin,access-control-expose-headers";
    const PREFLIGHT = "access-control-allow-headers,access-control-allow-methods,access-control-allow-origin,access-control-max-age";
    const stray = seen.filter(r => { const n = cors(r); return n !== "" && n !== PLAIN && !(n === PREFLIGHT && r.status === 204); }).length;
    const bare = seen.filter(r => r.status === 204 && cors(r) !== PREFLIGHT).length, foreignOnes = seen.filter(r => r.json && r.json.error === "origin" && r.status === 403 && cors(r) !== "").length;
    ok("the headers of CORS of every answer are only these: the page's address and the shown `Retry-After` on an ordinary answer, the address, the method, the header and the age on a preflight, none for a page which is not allowed; no `Allow-Credentials`, no other",
      !stray && !bare && !foreignOnes && seen.some(r => cors(r) === PLAIN) && seen.some(r => cors(r) === PREFLIGHT), `${stray} with others, ${bare} preflights not whole, ${foreignOnes} of a foreign page`);
    const words = new Set(seen.filter(r => r.status >= 400 && r.json && r.json.error).map(r => `${r.status} ${r.json.error}`));
    const allowedWords = ["400 request", "404 request", "405 request", "401 key", "403 origin", "402 limit", "403 plan", "404 symbol", "429 pace", "502 service", "504 service"];
    ok("the Worker threw on no question: whatever was asked and whatever EODHD said, it answered", !threw, `${threw} questions made it throw`);
    ok("every refusal is one of the words, with its status: request (400, 404, 405), key (401), origin (403), and EODHD's own: key, limit, plan, symbol, pace; service (502, 504)",
      [...words].every(w => allowedWords.includes(w)) && [...words].length >= 10, [...words].join());
  }

  // ---------------------------------------------------------------- the files
  const source = read("proxy/prices.mjs"), config = read("proxy/wrangler.toml");
  ok("the Worker keeps nothing, writes nothing, reads nothing of the environment but `ORIGINS`, imports nothing and names no address but EODHD's", !sourceProblems(source).length, sourceProblems(source).join(" | "));
  {
    const fine = source;
    const found = (from, to) => sourceProblems(fine.replace(from, () => to));
    ok("the rule about the source finds a log, a secret, a store, an import, a second address and a second export, and a file which opens otherwise",
      has(found("const ROUTE", "console.log(1);\nconst ROUTE"), "it names the console") && has(found("env?.ORIGINS", "env?.API_KEY"), "it reads env.API_KEY")
      && has(found("const ROUTE", "const k = caches.default;\nconst ROUTE"), "it names a store") && has(found("const EODHD", "import x from \"y\";\nconst EODHD"), "it imports")
      && has(found("const ROUTE", "const u = \"https://evil.example/x\";\nconst ROUTE"), "addresses other than EODHD's") && has(found("const ROUTE", "export const x = 1;\nconst ROUTE"), "just `export default")
      && has(found("// proxy/prices.mjs", "// prices.mjs"), "does not open with its path") && has(found("const ROUTE", "waitUntil(1);\nconst ROUTE"), "a store, a second way out"));
  }
  ok("wrangler.toml names the Worker, its custom domain and `ORIGINS`, switches the logs off and has no storage, no secret, no address of its own and nothing else", !wranglerProblems(config).length, wranglerProblems(config).join(" | "));
  {
    const found = (from, to) => wranglerProblems(config.replace(from, () => to));
    ok("the rule about wrangler.toml finds a storage, a secret, a log, an address of its own, a second page for everybody and a name changed",
      has(found("[observability]", "[[kv_namespaces]]\nbinding = \"CACHE\"\nid = \"abc\"\n\n[observability]"), "the file has `kv_namespaces`")
      && has(found("[vars]", "[vars]\nAPI_KEY = \"x\""), "[vars] has `API_KEY`") && has(found("enabled = false", "enabled = true"), "observability is not switched off")
      && has(found("workers_dev = false", "workers_dev = true"), "workers_dev is not false") && has(found("custom_domain = true", "custom_domain = false"), "the one route is not the custom domain")
      && has(found("name = \"fortress-prices\"", "name = \"other\""), "the name is not") && has(found("ORIGINS = \"https://", "ORIGINS = \"*,https://"), "which is neither the page")
      && has(found("name = \"fortress-prices\"", "account_id = \"x\"\nname = \"fortress-prices\""), "the file has `account_id`") && has(found("[observability]\nenabled = false", "[observability]\nenabled = false\nhead_sampling_rate = 1"), "the observability table has")
      && has(found("compatibility_date = \"2026-09-01\"", "compatibility_date = \"2026-02-30\""), "no day of the calendar")
      && has(found("compatibility_date = \"2026-09-01\"", "compatibility_date = \"2024-11-10\""), "before 2024-11-11") && !found("compatibility_date = \"2026-09-01\"", "compatibility_date = \"2024-11-11\"").length && has(found("main = \"prices.mjs\"", "main = \"other.mjs\""), "main file")
      && has(found("[observability]", "secrets = [\"A\"]\n[observability]"), "not in the part of TOML") && has(found("http://127.0.0.1:3000", "http://127.0.0.1:3000,https://fortress.tomaszmeyer.com"), "names a page twice")
      && has(wranglerProblems("name = \"x\"\n[[routes]]\npattern = \"a\"\ncustom_domain = true\n[[routes]]\npattern = \"b\"\n"), "the one route"));
    ok("the reader of TOML reads comments, tables, arrays of tables, text, booleans and whole numbers, and refuses what it does not know (an array, an inline table, a comment after a value)",
      JSON.stringify(toml("# c\na = \"x\"\nb = true\nc = -3\n[t]\nd = false\n[[r]]\ne = \"y\"\n[[r]]\ne = \"z\"\n")) === '{"a":"x","b":true,"c":-3,"t":{"d":false},"r":[{"e":"y"},{"e":"z"}]}'
      && ["a = [1, 2]", "a = { b = 1 }", "a = \"x\" # c", "a = 1.5", "just text"].every(t => { try { toml(t); return false; } catch { return true; } }));
  }
  {
    const prices = read("docs/prices.md");
    ok("docs/prices.md says how the Worker is deployed, from the folder above the project, with the login and the one config", /wrangler\.js login/.test(prices) && /wrangler\.js deploy --config fortress_wallet\/proxy\/wrangler\.toml/.test(prices));
  }

  done();
})();
