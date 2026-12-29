// .tests/privacy.test.cjs
//
// A lint of the sources, the app's and the UI kit's copy alike: no cookies, no
// service worker, the browser's storage touched in scripts/core/remember.js only
// (see remember.test.cjs), nothing of a sealed file kept in it, no HTML written from text in the app's own files, and
// no address but the ones the policy names. It reads the text, comments left out:
// a name or an address put together while the page runs is beyond it. What the
// browser enforces is the page's Content Security Policy, checked at the end.
// Run: tonka test fortress_wallet   (or: node .tests/privacy.test.cjs)

const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");

const APP = path.join(__dirname, "..");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const rel = (f) => path.relative(APP, f).split(path.sep).join("/");

const scripts = [...walk(path.join(APP, "scripts")).filter(f => /\.jsx?$/.test(f)), path.join(APP, "app.jsx")];
const kit = (f) => rel(f).startsWith("scripts/ui/");
const own = scripts.filter(f => !kit(f));
const styles = walk(path.join(APP, "styles")).filter(f => f.endsWith(".css"));

/** A file's text without its comments; a "//" right after a letter or a colon (an address) stays. */
function code(f) {
  return readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n").map(line => line.replace(/(^|\s)\/\/.*$/, "$1")).join("\n");
}

const KEEPER = "scripts/core/remember.js";
const FORBIDDEN = {
  "cookies": /document\s*\.\s*cookie|cookieStore|\bCookie\s*\.\s*(set|get|remove)/,
  "the cache of the browser": /\bcaches\s*\./,
  "a service worker": /serviceWorker/,
  "requests that send cookies": /credentials\s*:\s*["']include["']|withCredentials/,
  "writing into the browser's storage": /\.setItem\s*\(/,
  "a store for the theme or the library": /Theme\s*\.\s*remember|createCache|createStore/,
  "other ways to send data": /sendBeacon|WebSocket|EventSource|XMLHttpRequest|RTCPeerConnection/,
};
// allowed in the keeper, nowhere else
const KEEPER_ONLY = {
  "localStorage": /localStorage/,
  "sessionStorage": /sessionStorage/,
  "IndexedDB": /indexedDB/,
};
// text turned into HTML: the kit paints code this way, the app never does. The names count
// wherever they stand: assigned, added to, in brackets, a JSX attribute or a key of an object
const AS_HTML = /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b|document\s*\.\s*write/;

const { ok, done } = require("./check.cjs");

ok("the sources are found", own.length > 10 && scripts.length > own.length && styles.length > 5);
const using = (files, pattern) => files.filter(f => pattern.test(code(f))).map(rel);
for(const [what, pattern] of Object.entries(FORBIDDEN)) {
  const found = using(scripts, pattern);
  ok(`no use of ${what}`, !found.length, found.join(", "));
}
for(const [what, pattern] of Object.entries(KEEPER_ONLY)) {
  const found = using(scripts, pattern).filter(f => f !== KEEPER);
  ok(`${what} only in ${KEEPER}`, !found.length, found.join(", "));
}
ok("the app writes no HTML from text", !using(own, AS_HTML).length, using(own, AS_HTML).join(", "));
const written = ["el.innerHTML = x", "el.innerHTML += x", "el[\"innerHTML\"] = x", "<span innerHTML={x}/>",
  "Object.assign(el, { innerHTML: x })", "el.outerHTML=x", "<div outerHTML={x}></div>", "el.insertAdjacentHTML(\"beforeend\", x)",
  "el[\"insertAdjacentHTML\"](\"afterbegin\", x)", "document.write(x)"];
ok("and the search for it finds each way of writing it", written.every(line => AS_HTML.test(line)),
  written.filter(line => !AS_HTML.test(line)).join(" | "));

// every address the sources name: the exchange rate service, the price service (only the
// page where its key is had, a link followed only on a click: the prices are asked of the
// go-between, whose address is `price_proxy` of app.ini, not of a script), and two that are
// no request: a namespace, and the footer's link, followed only on a click
const SERVICES = ["https://api.frankfurter.dev", "https://eodhd.com"];
const ALLOWED = [...SERVICES, "http://www.w3.org", "https://tonkajsx.com"];
const SERVED = ["https://unpkg.com", "https://lib.tonkajsx.com", "https://font.tonkajsx.com"]; // named by the policy
const FONTS = ["https://font.tonkajsx.com"];
const ADDRESS = /(?:https?|wss?):\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const addresses = (files, allowed) => files.flatMap(f => [...code(f).matchAll(ADDRESS)]
  .map(m => m[0]).filter(a => !allowed.includes(a)).map(a => `${rel(f)}: ${a}`));
ok("no other address in the scripts", !addresses(scripts, ALLOWED).length, addresses(scripts, ALLOWED).join(", "));
ok("no address in the styles but the font server", !addresses(styles, FONTS).length, addresses(styles, FONTS).join(", "));
const naming = using(scripts, new RegExp(SERVICES.map(a => a.replaceAll(".", "\\.")).join("|")));
ok("the services' addresses are written in scripts/core/online.js only", naming.join() === "scripts/core/online.js",
  naming.join(", "));
// a host in a text or a view would be a second place to change, and could say another one
const hosted = [...scripts, path.join(APP, "locales", "translations.toml")].filter(f =>
  SERVICES.some(a => readFileSync(f, "utf8").includes(new URL(a).host))).map(rel);
ok("their hosts are named there only: in no other script and no text, comments included",
  hosted.join() === "scripts/core/online.js", hosted.join(", "));
const logic = own.filter(f => rel(f).startsWith("scripts/core/wallet/"));
ok("the wallet logic asks the network nothing", logic.length > 10 && !using(logic, /\bfetch\b/).length,
  using(logic, /\bfetch\b/).join(", "));

// the browser keeps a link to a file and nothing of the sealing: the keeper knows of no ring, password, code or envelope (nor of the text of
// the wallet), and the one thing handed to it is the handle of the open file
const SEALING = /\b(Crypt|ring|sealWith|unseal|sealed|sealing|password|recovery|envelope|serialize)\b/i;
ok(`${KEEPER} knows nothing of a sealed file, a password or the text of a wallet`, !SEALING.test(code(path.join(APP, KEEPER))));
const bad = ["const keep = (ring) => _run(\"readwrite\", s => s.put(ring, KEY));", "s.put(password, KEY)", "s.put(WalletFile.serialize(data), KEY)",
  "const sealed = await Crypt.seal(a, b); s.put(sealed, KEY)"];
ok("and the search for it finds each way of keeping one", bad.every(line => SEALING.test(line)), bad.filter(line => !SEALING.test(line)).join(" | "));
/** The calls of `Remember.keepFile` in a text which are given anything but a name declared in it as the handle of the open file. */
const keptOther = (text) => {
  const all = [...text.matchAll(/Remember\s*\.\s*keepFile\b/g)].length;
  const good = [...text.matchAll(/Remember\s*\.\s*keepFile\s*\(\s*([A-Za-z_$][\w$]*)\s*\)/g)]
    .filter(m => new RegExp(`const\\s+${m[1]}\\s*=\\s*Store\\s*\\.\\s*fileHandle\\s*\\(\\s*\\)`).test(text)).length;
  return all - good;
};
const elsewhere = scripts.filter(f => rel(f) !== KEEPER);
ok("what is handed to it to keep is the handle of the open file and nothing else", elsewhere.every(f => !keptOther(code(f))) && elsewhere.some(f => /Remember\s*\.\s*keepFile/.test(code(f))),
  elsewhere.filter(f => keptOther(code(f))).map(rel).join(", "));
const handed = ["const open = Store.fileHandle(); Remember.keepFile(Store.ring());", "const open = Store.ring(); Remember.keepFile(open);",
  "const h = Store.fileHandle(); Remember.keepFile({ h, ring: Store.ring() });", "const keep = Remember.keepFile; keep(Store.ring());"];
ok("and the search for it finds each way of handing over more", handed.every(t => keptOther(t) > 0), handed.filter(t => !keptOther(t)).join(" | "));

// the policy the browser enforces
const html = readFileSync(path.join(APP, "app.html"), "utf8");
const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || "";
const rule = Object.fromEntries(policy.split(";").map(p => p.trim().split(/\s+/)).map(([name, ...v]) => [name, v]));
const hosts = (name) => (rule[name] || []).filter(v => !v.startsWith("'") && !/^(data|blob):$/.test(v));
ok("the page has a content security policy", !!policy);
ok("nothing is allowed unless named", rule["default-src"]?.join(" ") === "'none'" && !/\*|unsafe-eval/.test(policy), policy);
ok("data may be requested from this server, the rate service and the go-between for the prices only, whose address the build fills in",
  rule["connect-src"]?.join(" ") === "'self' https://api.frankfurter.dev {{price_proxy}}", rule["connect-src"]?.join(" "));
// the go-between's address: app.ini holds it, and what may hold the key is an address of https, or the computer's own
const ini = Object.fromEntries(readFileSync(path.join(APP, "app.ini"), "utf8").split("\n")
  .map(line => line.match(/^\s*([a-z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));
ok("the address of the go-between is in app.ini, an https address with a host and no path, or the computer's own",
  /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/i.test(ini.price_proxy) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(ini.price_proxy),
  ini.price_proxy);
ok("and no script, text or style of the page names it: it is the build which carries it into the page",
  ![...scripts, ...styles, path.join(APP, "locales", "translations.toml")].some(f => readFileSync(f, "utf8").includes(ini.price_proxy)));
ok("scripts come from this page and the named servers only",
  hosts("script-src").every(h => SERVED.includes(h)) && !(rule["script-src"] || []).some(v => /^(data|blob|http):/.test(v)),
  rule["script-src"]?.join(" "));
ok("fonts come from this page and the font server only", hosts("font-src").every(h => FONTS.includes(h)), rule["font-src"]?.join(" "));
ok("no forms, no base address and no outside pictures", rule["form-action"]?.join(" ") === "'none'"
  && rule["base-uri"]?.join(" ") === "'none'" && !hosts("img-src").length, policy);
// a "//host" address follows the page onto plain http, which the policy refuses
ok("outside scripts come over https", !/(src|href)="\/\//.test(html) && !/(src|href)="http:/.test(html));
const outside = [...html.matchAll(/<script\b[^>]*\bsrc="(https:[^"]+)"/g)].map(m => m[1]);
ok("outside scripts are named by the policy", outside.every(u => SERVED.includes(new URL(u).origin)), outside.join(", "));
// a package named without its full version is whatever was published last
const loose = outside.filter(u => new URL(u).origin === "https://unpkg.com" && !/@\d+\.\d+\.\d+\//.test(u));
ok("packages from unpkg name their exact version", !loose.length, loose.join(", "));

done();
