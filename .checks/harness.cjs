// .checks/harness.cjs
//
// What a walk stands on: the page served on 127.0.0.1 as a person opens it in development mode (the address of the
// go-between for the prices, `price_proxy` of app.ini, filled in as the build fills it), a headless Edge or Chrome driven
// over the DevTools protocol (the WebSocket of Node, no package), and both outside services stood in for with made-up answers. Every request which is not the page's own is paused in the browser and answered here, the
// libraries from `.checks/.cache/`, the services from `world.cjs`, any other host with a 404 it is held to account
// for: a walk fails when the console logged an error, when a request tried to leave the machine, or when a host
// nobody gave leave to was asked. Of `data/` nothing but the example is served.

"use strict";
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { world } = require("./world.cjs");

const APP = path.resolve(__dirname, "..");
const CACHE = path.join(__dirname, ".cache");
/** The address of the go-between for the prices, as app.ini of `app` gives it. */
const proxyOf = (app) => fs.readFileSync(path.join(app, "app.ini"), "utf8").match(/^\s*price_proxy\s*=\s*(\S+)\s*$/m)?.[1] || "";
/** The hosts of the two services the walks stand in for. */
const servicesOf = (app) => new Set(["api.frankfurter.dev", new URL(proxyOf(app)).hostname]);
const LIBRARY_HOSTS = new Set(["unpkg.com", "lib.tonkajsx.com"]);
const FONT_HOST = "font.tonkajsx.com"; // the kit's icon font: asked in development mode, answered with nothing
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "application/javascript", ".jsx": "application/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".toml": "text/plain" };
const KEY = "PROBEKEY1234WXYZ";
const sleep = (t) => new Promise(r => setTimeout(r, t));
const ATTEMPTS = 3; // how many times the page is loaded, each given 25 seconds, before the app is said not to start

/** The browser to drive: `FORTRESS_BROWSER`, else Edge or Chrome in their usual places; null where none is found. */
function findBrowser() {
  const env = process.env, here = [];
  if(env.FORTRESS_BROWSER) return fs.existsSync(env.FORTRESS_BROWSER) ? env.FORTRESS_BROWSER : null;
  for(const base of [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean)) {
    here.push(path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"), path.join(base, "Google", "Chrome", "Application", "chrome.exe"));
  }
  here.push("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  for(const dir of (env.PATH || "").split(path.delimiter)) {
    for(const name of ["microsoft-edge", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) here.push(path.join(dir, name));
  }
  return here.find(p => fs.existsSync(p)) || null;
}

/** The libraries the page takes from the network in development mode, as app.html names them: `{ url, host, file }`. */
function libraries(app = APP) {
  const html = fs.readFileSync(path.join(app, "app.html"), "utf8");
  return [...html.matchAll(/<script src="(https:\/\/[^"]+)"/g)].map(m => new URL(m[1]))
    .filter(u => LIBRARY_HOSTS.has(u.hostname)).map(u => ({ url: u.href, host: u.hostname, file: path.basename(u.pathname) }));
}

/** The libraries which are not in the cache yet. */
const missingLibraries = (app = APP) => libraries(app).filter(l => !fs.existsSync(path.join(CACHE, l.file)));

/** Fetches the missing libraries into the cache: the one moment this layer touches the network. Returns what it fetched. */
async function fetchLibraries(app = APP) {
  fs.mkdirSync(CACHE, { recursive: true });
  const got = [];
  for(const l of libraries(app)) {
    const res = await fetch(l.url);
    if(!res.ok) throw new Error(`${l.url}: HTTP ${res.status}`);
    fs.writeFileSync(path.join(CACHE, l.file), Buffer.from(await res.arrayBuffer()));
    got.push(l);
  }
  return got;
}

/** The files of a folder as the page's tags list them: folders first, each sorted, nothing that starts with a dot. */
function fileList(dir, exts) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch(e) { return []; }
  const dirs = entries.filter(e => e.isDirectory() && !e.name.startsWith(".")).map(e => e.name).sort();
  const files = entries.filter(e => e.isFile() && !e.name.startsWith(".") && exts.some(x => e.name.toLowerCase().endsWith(x))).map(e => e.name).sort();
  return [...dirs.flatMap(d => fileList(path.join(dir, d), exts).map(f => path.posix.join(d, f))), ...files];
}

/** The page of the app as `tonka serve` gives it: app.html with the tags of its styles and scripts. */
function indexOf(app) {
  const tags = [
    ...fileList(path.join(app, "styles"), [".css"]).map(f => `<link rel="stylesheet" href="./styles/${f}">`),
    ...fileList(path.join(app, "scripts"), [".js"]).map(f => `<script src="./scripts/${f}"></script>`),
    ...fileList(path.join(app, "scripts"), [".jsx"]).map(f => `<script type="text/babel" data-presets="tonka" src="./scripts/${f}"></script>`),
  ].join("\n");
  return fs.readFileSync(path.join(app, "app.html"), "utf8").replace("</head>", tags + "\n</head>").replace("{{title}}", "walk").replaceAll("{{price_proxy}}", proxyOf(app));
}

/** The server of the page: the app's own files and the example wallet, nothing else of the tree. */
async function serve(app) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const allowed = url === "/app.jsx" || url === "/fortress.svg" || url === "/data/wallet.example.json"
      || /^\/(scripts|styles|locales)\/[\w./-]+$/.test(url) && !url.includes("..");
    if(url === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(indexOf(app)); return; }
    const file = path.join(app, url);
    if(!allowed || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": (TYPES[path.extname(file)] || "application/octet-stream") + "; charset=utf-8" });
    // the one script the build fills in: the address of the go-between
    res.end(url === "/scripts/core/config.js" ? fs.readFileSync(file, "utf8").replace("{{price_proxy}}", proxyOf(app)) : fs.readFileSync(file));
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  return { server, base: `http://127.0.0.1:${server.address().port}/` };
}

/** The functions of the page a walk calls by name (texts by key, toasts, the dialog, the grids of the instruments). `t` writes a text as the page does (`Texts.tr`: `{currency}` is the wallet's base currency unless the walk names another). */
const PAGE_HELPERS = `window.t = (k, v) => Texts.tr(Store.get(), k, v);
  window.shown = (el) => !!el && el.isConnected && el.getBoundingClientRect().height > 0;
  window.toasts = (color) => [...document.querySelectorAll('.alert')]
    .filter(a => a.getAttribute('color') === color && shown(a)).map(a => a.querySelector('.alert-msg').textContent);
  window.button = (label, within = document) => [...within.querySelectorAll('button')].find(b => b.textContent.trim().endsWith(label));
  window.dlg = () => [...document.querySelectorAll('.modal')].find(m => !m.hidden && m.isConnected);
  window.dlgText = () => dlg() ? dlg().innerText : null;
  window.dlgButtons = () => dlg() ? [...dlg().querySelectorAll('button')].map(b => b.textContent.trim() + (b.disabled ? ' (off)' : '')) : null;
  window.typeKey = (text) => { const i = dlg().querySelector('.modal-body input'); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); };
  window.asked = (first = null) => PriceHistory.gaps(Store.get(), Dates.today(), first).list.filter(q => !q.skip)
    .map(q => q.kind === 'rates' ? 'rates' : q.kind + ' ' + q.symbol + ' from ' + q.since);
  window.bolds = () => [...dlg().querySelectorAll('.modal-body span')].filter(s => s.querySelector(':scope > strong')).map(s => ({ text: s.textContent, bold: [...s.querySelectorAll(':scope > strong')].map(b => b.textContent) }));
  true`;

/** What the first failed check of a walk which stops there throws, so that nothing more of the walk runs. */
class Stopped extends Error {}

/**
 * The checks of a walk, a line each, and their count. With `stopFirst` (the run of a fault: the first check which fails has
 * noticed it, and the rest of the walk adds nothing) the first which fails is counted and printed and then throws `Stopped`,
 * until `toTheEnd`: the checks of the end of a walk are all made, whatever fails.
 * @returns {{check: function, counts: () => {checks: number, failed: number}, toTheEnd: () => void}}
 */
function checker({ stopFirst = false, print = console.log } = {}) {
  let checks = 0, failed = 0, stops = stopFirst;
  const check = (name, good, detail = "") => {
    checks++;
    if(!good) failed++;
    print(`${good ? "ok  " : "FAIL"} ${name}${detail && !good ? "\n       " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 1200) : ""}`);
    if(!good && stops) throw new Stopped(name);
  };
  return { check, counts: () => ({ checks, failed }), toTheEnd: () => { stops = false; } };
}

/**
 * Opens the app of `app` (the tree under test) in a headless browser and gives a walk everything it stands on.
 * @param {{app?: string, lang?: string, scratch?: string, keepProjectWindow?: boolean, stopFirst?: boolean}} [options]  `lang` is
 *   chosen by the select of the top bar; the "Project" window which the page opens by itself at its start is closed, as a person
 *   closes it, unless `keepProjectWindow` (the walk which is about that window); `stopFirst` as `checker` takes it
 * @returns {Promise<object>} `js` (evaluate in the page), `check`, `see`, `state` (`state.phase` names what the stand-ins log,
 *   `state.respond` answers a service request), `net` (the requests which reached a stand-in), the world of `world.cjs`, and `finish`
 */
async function open({ app = APP, lang = "en", scratch = os.tmpdir(), keepProjectWindow = false, stopFirst = false } = {}) {
  const browser = findBrowser();
  if(!browser) throw new Error("no browser found: Edge or Chrome is needed (the path may be given in FORTRESS_BROWSER)");
  const gone = missingLibraries(app);
  if(gone.length) throw new Error(`libraries missing in ${CACHE}: ${gone.map(l => `${l.file} (${l.url})`).join(", ")}; fetch them with: node tools/checks.cjs --fetch-libs`);
  const core = require(path.join(app, "tools", "wallet.cjs")).loadCore();
  const W = world(core);
  const { server, base } = await serve(app);
  const net = [];          // each request to a service, as the stand-in met it
  const others = [];       // requests to hosts nobody gave leave to
  const loadFailed = [];   // requests which tried to leave the machine or failed
  const errors = [];       // what the console logged as an error
  const errorWhere = [];   // the script each of them came from (its address, empty where none is told), one for each of `errors`
  const state = { phase: "start", respond: () => ({}) };
  const tally = checker({ stopFirst });
  const { check } = tally;
  const seen = {};
  const see = (name, value) => { seen[name] = value; console.log(`  ${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`); };
  const bare = (x) => x.url.split(KEY).join("<the key>").replace("https://", "");

  fs.mkdirSync(scratch, { recursive: true });
  const profile = fs.mkdtempSync(path.join(scratch, "edge-"));
  const edge = spawn(browser, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--window-size=1400,1100",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "about:blank"], { stdio: "ignore" });
  const exited = new Promise(r => edge.on("exit", r));
  const portFile = path.join(profile, "DevToolsActivePort");
  for(let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  await sleep(300);
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map();
  const urlOf = new Map();
  const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const cors = { "Access-Control-Allow-Origin": "*" };
  const libs = libraries(app);
  const SERVICES = servicesOf(app);

  /** Answers a paused request in the browser's place; only the page's own files go on. */
  async function answer({ requestId, request }) {
    const u = new URL(request.url);
    const reply = (status, headers, body) => send("Fetch.fulfillRequest", { requestId, responseCode: status,
      responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })), body: Buffer.from(body).toString("base64") });
    if(u.protocol !== "http:" && u.protocol !== "https:") return send("Fetch.continueRequest", { requestId });
    if(u.hostname === "127.0.0.1") return send("Fetch.continueRequest", { requestId });
    if(LIBRARY_HOSTS.has(u.hostname)) {
      const lib = libs.find(l => l.host === u.hostname && path.basename(u.pathname) === l.file);
      if(!lib) { others.push(`${request.method} ${u.hostname}${u.pathname}`); return reply(404, {}, ""); }
      return reply(200, { "Content-Type": "application/javascript", ...cors }, fs.readFileSync(path.join(CACHE, lib.file)));
    }
    if(SERVICES.has(u.hostname)) {
      if(request.method === "OPTIONS") return reply(204, { ...cors, "Access-Control-Allow-Headers": "*" }, "");
      const mine = { at: Date.now(), host: u.hostname, url: u.href, method: request.method, headers: request.headers, phase: state.phase };
      net.push(mine);
      if(u.pathname === "/__probe") { mine.given = "probe"; return reply(404, { "Content-Type": "application/json", ...cors }, "{}"); }
      const how = state.respond(u, net.filter(x => x.phase === state.phase && x.given !== "probe").length, mine) || {};
      mine.given = `HTTP ${how.status || 200}`;
      // an answer held back for `how.wait` milliseconds: a walk which looks at what the page does while it waits, and after a late one
      if(how.wait) await sleep(how.wait);
      // what the go-between lets the page read of its answers: the wait it asks for, with a refusal for asking too fast (`how.headers`)
      return reply(how.status || 200, { "Content-Type": "application/json", ...cors, "Access-Control-Expose-Headers": "Retry-After", ...(how.headers || {}) }, JSON.stringify(how.body ?? W.bodyFor(u)));
    }
    if(u.hostname !== FONT_HOST) others.push(`${request.method} ${u.hostname}/`);
    return reply(404, {}, "");
  }

  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if(m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); return; }
    if(m.method === "Fetch.requestPaused") answer(m.params).catch(() => {});
    else if(m.method === "Network.requestWillBeSent") urlOf.set(m.params.requestId, m.params.request.url);
    else if(m.method === "Network.loadingFailed") {
      const url = urlOf.get(m.params.requestId) || "?";
      if(!url.startsWith("http://127.0.0.1")) loadFailed.push(`${url.slice(0, 90)} : ${m.params.errorText}${m.params.blockedReason ? " (" + m.params.blockedReason + ")" : ""}`);
    }
    else if(m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails;
      errors.push(d.exception?.description?.split("\n")[0] || d.text);
      errorWhere.push(d.url || d.stackTrace?.callFrames?.[0]?.url || "");
    }
    else if(m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      errors.push(m.params.args.map(a => a.value ?? a.description ?? "").join(" ").split("\n")[0]);
      errorWhere.push(m.params.stackTrace?.callFrames?.[0]?.url || "");
    }
  };
  const js = async (code) => {
    const m = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true });
    if(m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || "evaluate failed");
    return m.result.result.value;
  };
  // a screenshot is taken only when a folder for them is named (CHECKS_SHOTS): none is kept by default
  const shot = async (name) => {
    if(!process.env.CHECKS_SHOTS) return;
    const m = await send("Page.captureScreenshot", { format: "png" });
    fs.mkdirSync(process.env.CHECKS_SHOTS, { recursive: true });
    fs.writeFileSync(path.join(process.env.CHECKS_SHOTS, name), Buffer.from(m.result.data, "base64"));
  };
  /** Waits for `code` (evaluated in the page) to be true: on the state of the page, never on a time. */
  const waitFor = async (code, limit = 20000, step = 100) => {
    for(let t0 = Date.now(); Date.now() - t0 < limit;) { if(await js(code).catch(() => false)) return true; await sleep(step); }
    return false;
  };
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  await send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 1050, deviceScaleFactor: 1, mobile: false });
  // the page's quiet: what a walk waits for after an action is the end of the page's changes, not a time; the observer is there at every load
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__changed = performance.now(); new MutationObserver(() => { window.__changed = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });" });
  /** Loads the page, up to three times, 25 seconds each (a request left without an answer, a slow machine); whether the app came up. */
  async function bringUp() {
    for(let attempt = 0; attempt < ATTEMPTS; attempt++) {
      await send("Page.navigate", { url: base });
      if(await waitFor("!!document.querySelector('.shell')", 25000, 150)) return true;
    }
    return false;
  }
  /** What to say when the app did not come up: what the page logged, the hosts nobody gave leave to, the loads which failed, those since `from` (the lengths of the three lists when the load began). */
  const notUp = (head, from = [0, 0, 0]) => `${head}: ${errors.slice(from[0]).join(" | ")} // other hosts: ${JSON.stringify([...new Set(others.slice(from[1]))].slice(0, 10))} // failed loads: ${JSON.stringify(loadFailed.slice(from[2]).slice(0, 12))}`;
  const up = await bringUp();
  const closeAll = async () => {
    await send("Browser.close").catch(() => {});
    try { ws.close(); } catch(e) { /* closed already */ }
    await Promise.race([exited, sleep(6000)]);
    try { edge.kill(); } catch(e) { /* gone already */ }
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch(e) { /* a folder the browser still holds is left behind */ }
  };
  if(!up) {
    const why = notUp("the app did not start");
    await closeAll();
    throw new Error(why);
  }
  await js(PAGE_HELPERS);
  /** Waits until the page has not changed for `ms` (a render, a toast, a saved wallet): the state of the page, not a fixed time. */
  const quiet = async (ms = 250, limit = 10000) => {
    for(let t0 = Date.now(); Date.now() - t0 < limit;) {
      const idle = await js('performance.now() - window.__changed');
      if(idle >= ms) return true;
      await sleep(Math.max(25, ms - idle));
    }
    return false;
  };

  /** The "Project" window the page opens by itself at its start, closed by its close button; whether there was one. */
  async function closeProjectWindow() {
    const open = "[...document.querySelectorAll('.modal')].some(m => m.opened)";
    if(!await waitFor(open, 4000, 100)) return false;
    await js("[...document.querySelectorAll('.modal')].filter(m => m.opened).forEach(m => m.querySelector('button.btn-icon')?.click())");
    await waitFor("!" + open, 5000, 100);
    await quiet();
    return true;
  }
  if(!keepProjectWindow) await closeProjectWindow();

  /** Chooses the language as a person would, by the select of the top bar, and holds the page to it. */
  async function setLanguage(code) {
    if(code === "en") return;
    const chosen = await js(`(() => { const s = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === '${code}') && [...x.options].some(o => o.value === 'en'));
      if(!s) return null; s.value = '${code}'; s.dispatchEvent(new Event('change')); return s.value; })()`);
    await sleep(900);
    await js("Alert.clear()");
    if(chosen !== code || await js("Texts.lang(Store.get())") !== code) throw new Error(`the language was not switched to ${code}`);
  }
  await setLanguage(lang);
  /** The page loaded again, as a person reloads it: the example open, the language chosen again (not with `chooseLanguage: false`, which leaves what the start-up showed as it was). */
  async function reload({ chooseLanguage = true } = {}) {
    const from = [errors.length, others.length, loadFailed.length];
    if(!await bringUp()) throw new Error(notUp("the app did not start again", from));
    await js(PAGE_HELPERS);
    if(!keepProjectWindow) await closeProjectWindow();
    if(chooseLanguage) await setLanguage(lang);
  }
  const inPhase = (name) => net.filter(x => x.phase === name);

  /** The window of the page made `width` by `height` pixels wide and high (the harness starts at 1300 by 1050). */
  const resize = async (width, height = 1050) => { await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(150); };
  /**
   * A click as a person makes it, with the mouse: the element `code` gives (an expression evaluated in the page) is brought into the middle of its scrolled part, and the
   * mouse moves over its middle, presses and lets go. It is not `click()` from the code, which sets no focus the way a mouse does, so the faults of the focus (the page
   * which scrolls to a box it hid) are not seen by it.
   * @returns {Promise<boolean>} whether there was an element to click
   */
  const mouseClick = async (code) => {
    const at = await js(`(() => { const el = ${code}; if(!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if(!at) return false;
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: at.x, y: at.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: at.x, y: at.y, button: "left", clickCount: 1 });
    await quiet(120);
    return true;
  };
  /**
   * Where the frame of the page stands: how far `.shell` (which does not scroll) and `.content` (which does) are scrolled, the top edge of the top bar and the bottom edge of the
   * footer against the height of the window; `kept` says the frame is where it belongs, the shell not scrolled and the top bar and the footer at the edges of the window.
   */
  const frame = () => js(`(() => { const s = document.querySelector('.shell'), c = document.querySelector('.content'), top = document.querySelector('.topbar').getBoundingClientRect(), foot = document.querySelector('.footer').getBoundingClientRect();
    const f = { shellTop: s.scrollTop, shellLeft: s.scrollLeft, content: c.scrollTop, room: c.scrollHeight - c.clientHeight, topbar: Math.round(top.top), footer: Math.round(foot.bottom), height: window.innerHeight, width: window.innerWidth };
    f.kept = f.shellTop === 0 && f.shellLeft === 0 && f.topbar === 0 && f.footer === f.height; return f; })()`);

  /** The end of a walk: nothing in the console, nothing tried outside the machine, the wallet would open as a file; then the browser closes. */
  async function finish() {
    see("errors in the console", errors.length ? errors.slice(0, 6) : "none");
    check("the console logged no error", errors.length === 0, errors);
    const out = loadFailed.filter(f => /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION/.test(f));
    check("no request tried to leave the machine, and no host nobody gave leave to was asked", out.length === 0 && others.length === 0, { out, others });
    check("the wallet at the end would open as a file", await js("WalletFile.check(Store.get()).length === 0"));
    await closeAll();
    return tally.counts();
  }

  return { ...W, core, proxy: proxyOf(app), js, send, sleep, shot, waitFor, quiet, check, see, seen, state, net, others, errors, errorWhere, loadFailed, inPhase, bare, KEY, lang, base, app, resize, mouseClick, frame,
    clear: async () => { await js("Alert.clear()"); await sleep(450); },
    wallet: () => js("WalletFile.serialize(Store.get())"),
    counts: tally.counts, toTheEnd: tally.toTheEnd, finish, closeAll, setLanguage, reload, closeProjectWindow };
}

module.exports = { open, checker, Stopped, findBrowser, libraries, missingLibraries, fetchLibraries, fileList, CACHE, KEY };
