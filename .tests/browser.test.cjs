// .tests/browser.test.cjs
//
// The check of the browser in app.html (docs/browsers.md): the first script of the page, written in ES5, which finds out what
// the browser has before anything else runs. It is run here with made-up browsers (a window, a document and a navigator built
// in a `vm`): a full one, one which lacks each thing of its list singly, one which lacks everything, in three languages and a
// fourth. The message of a browser which lacks a thing of the core is there when and only when it lacks one; `FortressBlocked`
// and `FortressCaps` say what they should; the script never throws, is ES5, sends and stores nothing, holds nothing a page
// or a build reads as its own and leaves no name on the page but its three. The sources of the page are held to the list in both directions (`needs.cjs`): what the code
// uses is in the check and what is in the check is used, in the scripts and in the styles (`needs.cjs`); the cosmetic CSS is given in
// docs/browsers.md with its versions, and the lowest versions in the message, the README and the docs are those of the list. The
// suite reads the script of app.html as a person's browser does, and the built page when there is one (build.test).
// Run: tonka test fortress_wallet   (or: node .tests/browser.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { APP } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");
const { scan } = require("./source.cjs");
const { headScripts, checkScript } = require("./page.cjs");
const { NEEDS, COSMETIC, WATCHED, found } = require("./needs.cjs");

const has = (list, ...parts) => parts.every(part => list.some(line => line.includes(part)));
const read = (file) => fs.readFileSync(path.join(APP, file), "utf8");
const html = read("app.html");
const script = checkScript(html);

// ---------------------------------------------------------------- a browser made up
// the keys of the list which are a piece of syntax, run by a script of their own; the rest are questions put to objects
const SYNTAX = ["chain", "nullish", "logicalAssign", "spread", "catchBare", "lookbehind", "namedGroups", "dFlag"];
// the keys which are a question of CSS: put to `CSS.supports`, but the layers, which are an object
const CSS_KEYS = ["lightDark", "colorMix", "hasSelector", "container", "layers"];
// what depends on an extra: lacking the extra, these are lacking too (a download needs the time limit, remembering a file needs the file)
const DEPENDENTS = { rates: ["prices"], files: ["remember"] };

const textOf = (node) => node.tagName === "#text" ? node.text : (node.children || []).map(textOf).join("");

/**
 * Makes a browser and runs `source` in it. `lacks`: keys of the list it does not have; `language`: its `navigator.language`;
 * `body`: whether the document has a body yet (a page's head runs before it); `navigator`: what it has (null: none);
 * `deflateRaw`: whether its decompression stream knows that format; `setup(context, document)` may spoil it further.
 * @returns {{context: object, document: object, listeners: object, caps: object, blocked: boolean, list: object[], box: ?object,
 *   added: string[]}}  `added`: the names the script left on the window
 */
function browser({ lacks = [], language = "en-US", body = true, navigator: nav, deflateRaw = true, setup = null, source = script } = {}) {
  const lacking = new Set(lacks);
  const context = vm.createContext({});
  const listeners = {};
  const executed = {}; // the text of each piece of syntax the check put in a script of its own, by its key
  const execute = (text) => {
    const key = /FortressProbe\("(\w+)"\)/.exec(text)?.[1];
    if(key) executed[key] = text;
    if(key && lacking.has(key)) return; // a browser which cannot parse a piece of syntax runs nothing of it
    vm.runInContext(text, context);
  };
  const element = (tag) => {
    const el = {
      tagName: tag.toUpperCase(), children: [], style: {}, attrs: {}, parentNode: null, id: "", className: "", text: "",
      setAttribute(name, value) { el.attrs[name] = value; },
      appendChild(child) {
        if(child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = el;
        el.children.push(child);
        if(child.tagName === "SCRIPT") execute(child.text);
        return child;
      },
      removeChild(child) {
        const at = el.children.indexOf(child);
        if(at >= 0) el.children.splice(at, 1);
        child.parentNode = null;
        return child;
      },
    };
    if(!lacking.has("replaceChildren")) el.replaceChildren = () => {};
    return el;
  };
  const document = {
    head: element("head"), documentElement: element("html"), body: body ? element("body") : null,
    createElement: element, createTextNode: (text) => ({ tagName: "#text", text, parentNode: null }),
    addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
  };
  Object.assign(context, {
    window: context, document,
    ResizeObserver: function () {}, Blob: class { text() {} arrayBuffer() {} },
    AbortSignal: Object.assign(function () {}, { timeout() {}, any() {} }), AbortController: function () {},
    DecompressionStream: function (format) { if(!deflateRaw && format === "deflate-raw") throw new TypeError("not a format"); },
    indexedDB: {}, showOpenFilePicker: function () {}, CSSLayerBlockRule: function () {},
    crypto: { subtle: { deriveKey() {} }, getRandomValues() {} },
    CSS: { supports: (...args) => {
      const text = args.join(" ");
      const key = /light-dark/.test(text) ? "lightDark" : /color-mix/.test(text) ? "colorMix" : /:has\(/.test(text) ? "hasSelector" : /container-type/.test(text) ? "container" : null;
      return key === null || !lacking.has(key);
    } },
  });
  if(nav !== null) context.navigator = nav === undefined ? { language } : nav;
  const remove = {
    finally: () => vm.runInContext("delete Promise.prototype.finally", context),
    hasOwn: () => vm.runInContext("delete Object.hasOwn", context),
    at: () => vm.runInContext("delete Array.prototype.at", context),
    lists: () => vm.runInContext("delete Array.prototype.flat", context),
    resize: () => delete context.ResizeObserver,
    blob: () => delete context.Blob.prototype.text,
    files: () => delete context.showOpenFilePicker,
    xtb: () => delete context.DecompressionStream,
    rates: () => delete context.AbortSignal.timeout,
    prices: () => delete context.AbortSignal.any,
    remember: () => delete context.indexedDB,
    crypto: () => delete context.crypto.subtle,
    layers: () => delete context.CSSLayerBlockRule,
  };
  for(const key of lacks) if(remove[key]) remove[key]();
  if(setup) setup(context, document);
  const had = new Set(Object.getOwnPropertyNames(context));
  vm.runInContext(source, context);
  const added = Object.getOwnPropertyNames(context).filter(name => !had.has(name)).sort();
  const places = [...(document.documentElement?.children ?? []), ...(document.body?.children ?? [])];
  return { context, document, listeners, executed, added, caps: context.FortressCaps, blocked: context.FortressBlocked, list: context.FortressList,
    box: places.find(node => node.id === "fortress-blocked") ?? null };
}

const full = browser();
const list = full.list ?? [];
const keys = list.map(t => t.key);
const core = list.filter(t => t.core), extras = list.filter(t => !t.core);
const lacksKeys = (...lacks) => lacks.flatMap(k => [k, ...(DEPENDENTS[k] || [])]);

// ---------------------------------------------------------------- the script is the first of the page
const scripts = headScripts(html);
ok("the check of the browser is the first script of the head of app.html, written in the page, before Babel and the rest",
  !!script && scripts.length >= 3 && !scripts[0].src && /babel/.test(scripts[1].src ?? "") && scripts.slice(1).every(s => s.src),
  scripts.map(s => s.src ?? "(written in the page)").join(", "));

// ---------------------------------------------------------------- a full browser, and the list
ok("in a browser which has everything the page is not blocked, there is no message, and every extra is there",
  full.blocked === false && !full.box && extras.length > 3 && extras.every(t => full.caps[t.key] === true) && Object.keys(full.caps).length === extras.length,
  JSON.stringify(full.caps));
ok("the list has every key once, the core before the extras, a name which the message uses and three versions for each thing (a number, or none where the browser has it not)",
  keys.length === new Set(keys).size && core.length > 10 && list.length === core.length + extras.length
  && list.slice(0, core.length).every(t => t.core) && list.every(t => typeof t.label === "string" && t.label && t.v.length === 3
    && t.v.every(v => v === null || (typeof v === "number" && v > 0))) && core.every(t => t.v.every(v => typeof v === "number")));
ok("the made-up browser can lack each thing of the list and nothing which is not in it",
  keys.slice().sort().join() === [...SYNTAX, "finally", "hasOwn", "at", "replaceChildren", "lists", "resize", "blob", ...CSS_KEYS, "files", "xtb", "rates", "prices", "remember", "crypto"].sort().join());

// ---------------------------------------------------------------- a browser which lacks a thing
const alone = (key) => browser({ lacks: [key] });
ok("a browser which lacks any one thing of the core is blocked: a message which names the thing is in place of the app, and the extras are as they were",
  core.every(t => { const b = alone(t.key); return b.blocked === true && b.box && textOf(b.box).includes(t.label) && keys.filter(k => !core.some(c => c.key === k)).every(k => b.caps[k] === true); }),
  core.filter(t => { const b = alone(t.key); return !(b.blocked === true && b.box); }).map(t => t.key).join(", "));
ok("a browser which lacks any one extra is not blocked and has no message, and its caps name what it lacks and what depends on it",
  extras.every(t => {
    const b = alone(t.key), off = lacksKeys(t.key);
    return b.blocked === false && !b.box && extras.every(e => b.caps[e.key] === !off.includes(e.key));
  }));
const noFormat = browser({ deflateRaw: false });
ok("a browser whose decompression stream has not the deflate-raw format cannot import an XTB export and lacks nothing else",
  noFormat.blocked === false && !noFormat.box && noFormat.caps.xtb === false && extras.filter(t => t.key !== "xtb").every(t => noFormat.caps[t.key] === true));
const nothing = browser({ lacks: keys });
ok("a browser which lacks everything is blocked and has no extra", nothing.blocked === true && !!nothing.box && extras.every(t => nothing.caps[t.key] === false)
  && core.every(t => textOf(nothing.box).includes(t.label)));

const label = (key) => list.find(t => t.key === key)?.label;
const withoutCss = browser({ setup: (c) => { delete c.CSS; } }), withoutSupports = browser({ setup: (c) => { c.CSS = {}; } });
ok("a browser with no CSS, or with a CSS which has no supports, is blocked, and the message names the four things it cannot be asked after and not the layers, which it has",
  [withoutCss, withoutSupports].every(b => b.blocked === true && b.box && CSS_KEYS.filter(k => k !== "layers").every(k => textOf(b.box).includes(label(k))) && !textOf(b.box).includes(label("layers"))
    && extras.every(t => b.caps[t.key] === true)));

// ---------------------------------------------------------------- the message
const parts = (box) => box.children.map(c => `${c.tagName.toLowerCase()}.${c.className}`).join(" ");
const message = (language) => browser({ lacks: ["hasOwn"], language }).box;
const en = message("en-US"), pl = message("pl-PL"), pt = message("pt-BR");
ok("the message is in the language of the browser, Polish or Portuguese or English, and in English for any other, for none and in capitals",
  textOf(pl) !== textOf(en) && textOf(pt) !== textOf(en) && textOf(pl) !== textOf(pt)
  && ["de-DE", "", "xx", "fr"].every(l => textOf(message(l)) === textOf(en)) && textOf(message("PL")) === textOf(pl) && textOf(message("pt")) === textOf(pt)
  && textOf(browser({ lacks: ["hasOwn"], navigator: null }).box) === textOf(en) && textOf(browser({ lacks: ["hasOwn"], navigator: {} }).box) === textOf(en));
const [chrome, firefox, safari] = [0, 1, 2].map(i => Math.max(...core.map(t => t.v[i])));
ok("every language of the message has the parts of the English one, names what is lacking and the lowest versions of the three browsers, and leaves no placeholder",
  [en, pl, pt].every(box => parts(box) === parts(en) && parts(box) === "h1.fortress-title p.fortress-missing p.fortress-needs p.fortress-safe"
    && box.children.every(c => textOf(c).trim().length > 10 && !/\{\w+\}/.test(textOf(c)))
    && textOf(box.children[1]).includes("Object.hasOwn") && [chrome, firefox, safari].every(v => textOf(box.children[2]).includes(String(v)))
    && box.attrs.role === "alert"), `${chrome}, ${firefox}, ${safari}`);
/** Whether a text gives the lowest versions as the check holds them: Chrome or Edge, Firefox and Safari. */
const states = (text, [c, f, s]) => text.includes(`Chrome or Edge ${c}`) && text.includes(`Firefox ${f}`) && text.includes(`Safari ${s}`);
ok("the README and docs/browsers.md give as the lowest versions those the check asks for: the highest of its core, one for each browser",
  states(read("README.md"), [chrome, firefox, safari]) && states(read("docs/browsers.md"), [chrome, firefox, safari]), `${chrome}, ${firefox}, ${safari}`);
ok("the search for the lowest versions finds a text which gives other ones, and takes the right ones for none",
  states("Chrome or Edge 5, Firefox 6 or Safari 7", [5, 6, 7]) && !states("Chrome or Edge 93, Firefox 6 or Safari 7", [5, 6, 7])
  && !states("Chrome or Edge 5, Firefox 92 or Safari 7", [5, 6, 7]) && !states("Chrome or Edge 5, Firefox 6 or Safari 16.4", [5, 6, 7]));
const early = browser({ lacks: ["hasOwn"], body: false });
const late = () => { early.document.body = early.document.createElement("body"); for(const fn of early.listeners.DOMContentLoaded || []) fn(); };
const before = early.box?.parentNode === early.document.documentElement;
late();
ok("the message is shown where there is no body yet: it stands in the document, and moves into the body when the body is made",
  before && early.document.body.children.includes(early.box) && early.box.parentNode === early.document.body && !early.document.documentElement.children.includes(early.box));

// ---------------------------------------------------------------- the script never throws
const hostile = {
  "no body": { body: false },
  "no navigator": { navigator: null },
  "an empty navigator": { navigator: {} },
  "no head": { setup: (c, d) => { d.head = undefined; } },
  "no document": { setup: (c) => { delete c.document; } },
  "a document which cannot make an element": { setup: (c, d) => { d.createElement = () => { throw new Error("no"); }; } },
  "no body and no document element": { body: false, setup: (c, d) => { d.documentElement = null; }, lacks: ["hasOwn"] },
  "no window": { setup: (c) => { delete c.window; } },
};
const thrown = Object.entries(hostile).flatMap(([name, options]) => { try { browser(options); return []; } catch(e) { return [`${name}: ${e.message}`]; } });
ok("the script never throws: with no body, no navigator, an empty one, no head, no document, no window, a document which cannot make an element", !thrown.length, thrown.join(" | "));

// ---------------------------------------------------------------- what it leaves on the page
const OWN = "FortressBlocked FortressCaps FortressList";
const more = [full, nothing, browser({ lacks: ["hasOwn"] })].flatMap(b => b.added).filter(name => !OWN.split(" ").includes(name));
ok("the check leaves its three names on the page and none of a piece of syntax which it ran: the built page has short names of its own, and a script which declares one a second time does not run",
  [full, nothing].every(b => b.added.join(" ") === OWN) && !more.length, [...new Set(more)].join(", "));
ok("the search for the names a script leaves on the page finds a variable and a property of the window",
  browser({ source: "var stray = 1; window.other = 2;" }).added.join(" ") === "other stray");

// ---------------------------------------------------------------- what the script is written in and what it does
/** What a text written for ES5 must not hold, outside its strings and comments. */
const ES5 = [[/=>/, "an arrow function"], [/\blet\b/, "let"], [/\bconst\b/, "const"], [/`/, "a template string"], [/\?\./, "optional chaining"],
  [/\?\?/, "??"], [/\.\.\./, "spread"], [/\bclass\b/, "class"], [/\b(async|await)\b/, "async"]];
const es5Breaches = (source) => { const code = scan(source).code; return ES5.filter(([re]) => re.test(code)).map(([, what]) => what); };
ok("the script is written in ES5: no arrow, let, const, template string, ?., ??, spread, class or async outside its strings", !es5Breaches(script).length, es5Breaches(script).join(", "));
ok("the search for what ES5 lacks finds each of them in code, and not in a string or a comment",
  has(es5Breaches("var f = (a) => a; let b; const c = 1; var d = `x`; e?.f; g ?? h; k(...m); class N {} async function p() {}"),
    "an arrow function", "let", "const", "a template string", "optional chaining", "??", "spread", "class", "async")
  && !es5Breaches("var s = \"a => b; let c; x?.y; z ?? w\"; // const d = `e`; ...f\nvar t = 'class';").length);
let acorn = null;
try { acorn = require(path.join(APP, "..", "node_modules", "acorn")); } catch { acorn = null; }
ok("acorn, where it is in the workspace, parses the script as ES5 and parses what is not ES5 as the search says",
  !acorn || ((() => { try { acorn.parse(script, { ecmaVersion: 5 }); return true; } catch(e) { return false; } })()
    && (() => { try { acorn.parse("var f = (a) => a;", { ecmaVersion: 5 }); return false; } catch(e) { return true; } })()));

/** What each piece of syntax is written with, so that one which is changed for something harmless is found without a parser. */
const TOKEN = { chain: /\?\./, nullish: /\?\?(?!=)/, logicalAssign: /\?\?=.*\|\|=.*&&=/, spread: /\{\s*\.\.\.\w/, catchBare: /catch\s*\{/,
  lookbehind: /\(\?<!.*\(\?<=/, namedGroups: /\(\?<\w+>/, dFlag: /\/[^\/\n]+\/[a-z]*d[a-z]*;/ };
/** The keys of `pieces` (`{ key: text }`) whose text does not hold what its piece of syntax is written with. */
const hollow = (pieces) => Object.keys(TOKEN).filter(key => !TOKEN[key].test(pieces[key] ?? ""));
ok("each piece of syntax which the check runs holds what it names: ?., ??, ??= ||= &&=, { ...x }, catch { }, look-behind, a named group and the d flag",
  SYNTAX.length === Object.keys(TOKEN).length && SYNTAX.every(k => k in TOKEN) && !hollow(full.executed).length, hollow(full.executed).join(", "));
ok("the search for a piece of syntax which holds nothing of what it names finds one changed for something harmless and one that is not there, and takes the real ones for none",
  has(hollow({ ...full.executed, lookbehind: "var r = /x/;", dFlag: "var r = /a/;" }), "lookbehind", "dFlag") && hollow({ ...full.executed, chain: undefined }).join() === "chain"
  && !hollow(full.executed).length);
/** Whether `parse(code)` fails, which is what a piece of syntax which a browser may lack must do in an engine of the old kind. */
const fails = (parse, code) => { try { parse(code); return false; } catch(e) { return true; } };
ok("each piece of syntax which the check runs is one that ES5 cannot parse and a current engine can, so that it tests what it names (acorn, where it is there)",
  SYNTAX.every(k => typeof full.executed[k] === "string") && (!acorn || SYNTAX.every(k => {
    const code = full.executed[k];
    return fails(c => acorn.parse(c, { ecmaVersion: 5 }), code) && !fails(c => acorn.parse(c, { ecmaVersion: "latest" }), code);
  })), SYNTAX.filter(k => typeof full.executed[k] !== "string").join(", "));

/** What a script which only checks must not do: ask a server, keep anything in the browser or open a connection. */
const leaks = (source) => /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|postMessage|localStorage|sessionStorage|cookie)\b|\.(open|send)\(|\.src\b/
  .exec(scan(source).code)?.[0] ?? null;
ok("the script sends nothing and stores nothing: no request, no storage, no cookie, no connection", leaks(script) === null, String(leaks(script)));
ok("the search for what a script must not do finds a request, a storage, a cookie and a source, and takes a question put to the browser for none",
  ["fetch(u);", "localStorage.x = 1;", "document.cookie = 1;", "new WebSocket(u);", "s.src = u;", "x.open();"].every(code => leaks(code) !== null)
  && leaks("var a = !!w.indexedDB; if (\"showOpenFilePicker\" in w) a = typeof w.Blob;") === null);

/** What the build or the page would read as its own inside a script written in a page: a `{{`, an end tag, a comment's marks. */
const unsafe = (text) => ["{{", "</", "<!--", "-->"].filter(mark => text.includes(mark));
ok("the script holds nothing which the build or the page reads as its own: no {{, no end tag, no mark of a comment", !unsafe(script).length, unsafe(script).join(" "));
ok("the search for what the page reads as its own finds each of the four", unsafe("a {{b}} </c> <!-- d -->").length === 4 && !unsafe("{ { a } } < / b").length);

// ---------------------------------------------------------------- the sources and the check hold each other
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const readAll = (files) => Object.fromEntries(files.map(f => [path.relative(APP, f).split(path.sep).join("/"), fs.readFileSync(f, "utf8")]));
const jsSources = readAll([path.join(APP, "app.jsx"), ...walk(path.join(APP, "scripts")).filter(f => /\.jsx?$/.test(f))]);
const cssSources = readAll(walk(path.join(APP, "styles")).filter(f => f.endsWith(".css")));
const sources = { js: jsSources, css: cssSources };
const used = found(sources, NEEDS).map(hit => hit.entry.key);
const patterned = NEEDS.map(e => e.key);
ok("the list of patterns has one for each thing of the check and none for a thing which is not in it",
  patterned.length === new Set(patterned).size && patterned.slice().sort().join() === keys.slice().sort().join(),
  `patterns: ${patterned.filter(k => !keys.includes(k)).join(", ")}; check: ${keys.filter(k => !patterned.includes(k)).join(", ")}`);
ok("everything the page's own code needs is in the check, and the check lists nothing the code does not use",
  keys.every(k => used.includes(k)) && used.every(k => keys.includes(k)),
  `used and not listed: ${used.filter(k => !keys.includes(k)).join(", ")}; listed and not used: ${keys.filter(k => !used.includes(k)).join(", ")}`);
const made = (e, text) => e.css ? { css: { "a.css": text } } : { js: { "a.js": text } };
ok("the search for what the code and the styles need finds the sample of every entry of the list, and not the same thing in a comment",
  NEEDS.every(e => found(made(e, e.sample), [e]).length === 1 && !found(made(e, e.css ? `/* ${e.sample} */` : `// ${e.sample}\n/* ${e.sample} */`), [e]).length));
const watched = found(sources, WATCHED);
ok("the code and the styles use none of the newer things which the check does not know: one that is used has to be listed in the check first",
  !watched.length, watched.map(h => `${h.entry.name} in ${h.files.join(", ")}`).join(" | "));
ok("the search for the newer things finds the sample of each of them", WATCHED.every(w => found(made(w, w.sample), [w]).length === 1));

// the newer CSS which no check blocks on: used, older than the lowest versions of the core in Chrome and Firefox, and given in the docs with its versions
const cosmetic = COSMETIC.map(c => ({ ...c, css: true }));
const unused = cosmetic.filter(c => !found(sources, [c]).length);
ok("every newer CSS which the docs give as cosmetic is used by the styles, and is no more than a taste: older than the core's lowest Chrome and Firefox",
  !unused.length && COSMETIC.every(c => c.v[0] <= chrome && c.v[1] <= firefox), unused.map(c => c.name).join(", "));
ok("the search for a cosmetic thing which is not used finds it, and a sample finds its own", cosmetic.every(c => found(made(c, c.sample), [c]).length === 1)
  && unused.length === 0 && found({ css: { "a.css": ".a { color: red; }" } }, cosmetic).length === 0);
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The cosmetic things of `list` which `doc` does not name between backticks with their versions in the parenthesis which follows (Chrome and Edge, Firefox, Safari). */
const unnamed = (doc, list) => list.filter(c => !new RegExp(`${escaped(`\`${c.name}\``)}[^()]*\\(Chrome and Edge ${escaped(String(c.v[0]))}, Firefox ${escaped(String(c.v[1]))}, Safari ${escaped(String(c.v[2]))}\\)`).test(doc)).map(c => c.name);
ok("docs/browsers.md names each cosmetic thing with its versions", !unnamed(read("docs/browsers.md"), COSMETIC).length, unnamed(read("docs/browsers.md"), COSMETIC).join(", "));
ok("the search for a cosmetic thing the docs leave out finds one with no line, one with other versions and one not between backticks, and takes a right line for none",
  unnamed("`a` is x (Chrome and Edge 1, Firefox 2, Safari 3); `:b()` is y (Chrome and Edge 4, Firefox 5, Safari 6)", [{ name: "a", v: [1, 2, 3] }, { name: ":b()", v: [4, 5, 6] }]).length === 0
  && unnamed("`a` is x (Chrome and Edge 1, Firefox 2, Safari 4)", [{ name: "a", v: [1, 2, 3] }]).join() === "a" && unnamed("a is x (Chrome and Edge 1, Firefox 2, Safari 3)", [{ name: "a", v: [1, 2, 3] }]).join() === "a"
  && unnamed("`a` is x (Chrome and Edge 1, Firefox 2, Safari 3); `c` is z (Chrome and Edge 7, Firefox 8, Safari 9)", [{ name: "a", v: [7, 8, 9] }]).join() === "a"
  && unnamed("nothing", [{ name: "a", v: [1, 2, 3] }]).join() === "a");

/** The keys `Browser.can` is asked for in `sources`, written as a text or as the `key` of a row of the table of the Data & privacy view (`{ key, name: "browser_…" }`). */
const asked = (texts) => [...new Set(Object.values(texts).flatMap(text =>
  [...text.matchAll(/Browser\.can\(\s*["'](\w+)["']\s*\)|\bkey:\s*["'](\w+)["']\s*,\s*name:\s*["']browser_/g)].map(m => m[1] ?? m[2])))];
const asks = asked(jsSources);
ok("every Browser.can in the page asks for an extra of the check, and every extra is asked for somewhere",
  asks.every(k => extras.some(t => t.key === k)) && extras.every(t => asks.includes(t.key)),
  `asked and not an extra: ${asks.filter(k => !extras.some(t => t.key === k)).join(", ")}; an extra not asked: ${extras.filter(t => !asks.includes(t.key)).map(t => t.key).join(", ")}`);
ok("the search for what the page asks the browser finds a call and a row of the table, and a key which is not asked for",
  asked({ "a.jsx": "if(Browser.can(\"xtb\")) a(); { key: \"files\", name: \"browser_files_name\" } { key: \"other\", name: \"x\" } Browser.can(other);" }).join() === "xtb,files");

// what a question to the network needs of the browser: a request with a time limit (`rates`), and for a download which can be stopped (`prices`) the means to stop it as well
const QUESTIONS = { search: "rates", closeOn: "rates", rateOf: "rates", fetchFx: "rates", fetchPrices: "prices", download: "prices" };
/** The questions of `Online` which a view of `views` (`{ file: text }`) asks with no `Browser.can` in the file for what they need (`prices` holds `rates`, so it does for a question which needs the time limit alone). */
function unguarded(views) {
  return Object.entries(views).flatMap(([file, text]) => {
    const { code, strings } = scan(text);
    const keys = [...code.matchAll(/\bBrowser\.can\(\s*(["'])(\d+)\1\s*\)/g)].map(m => strings[Number(m[2])]);
    const calls = [...new Set([...code.matchAll(/\bOnline\.(\w+)\s*\(/g)].map(m => m[1]).filter(name => Object.hasOwn(QUESTIONS, name)))];
    return calls.filter(name => !keys.some(k => k === QUESTIONS[name] || (QUESTIONS[name] === "rates" && k === "prices")))
      .map(name => `${file}: Online.${name} needs Browser.can("${QUESTIONS[name]}")`);
  });
}
const viewFiles = Object.fromEntries(Object.entries(jsSources).filter(([file]) => /^scripts\/[^/]+\.jsx$/.test(file)));
ok("every view which asks the network (a search, the close of a day, a rate, the ECB rates, a download) asks Browser.can for what that needs: the time limit of a request (rates), and for a download the means to stop it (prices)",
  !unguarded(viewFiles).length, unguarded(viewFiles).join(" | "));
const onlineText = read("scripts/core/online.js");
const given = (/return \{ ([\w, ]+) \};\s*\}\)\(\);\s*$/.exec(onlineText)?.[1] ?? "").split(", ").filter(name => !["services", "proxy", "outline"].includes(name));
ok("the list of questions which need the browser holds each question `Online` gives, and none which it does not give", given.length > 3 && given.slice().sort().join() === Object.keys(QUESTIONS).sort().join(), given.join(", "));
ok("the search for a question asked unguarded finds a call with no Browser.can, one with a key which is not its own, and one which asks for the time limit where a stop is needed, and takes a call asked for, a call in a comment and one in a string for none",
  has(unguarded({ "A.jsx": "Online.closeOn(a)" }), "A.jsx: Online.closeOn needs Browser.can(\"rates\")")
  && has(unguarded({ "A.jsx": "if(Browser.can(\"xtb\")) Online.rateOf(a)" }), "Online.rateOf")
  && has(unguarded({ "A.jsx": "if(Browser.can(\"rates\")) Online.fetchPrices(a)" }), "Online.fetchPrices needs Browser.can(\"prices\")")
  && !unguarded({ "A.jsx": "if(Browser.can(\"rates\")) Online.closeOn(a); if(Browser.can(\"prices\")) { Online.search(a); Online.fetchPrices(a); }" }).length
  && !unguarded({ "A.jsx": "// Online.closeOn(a)\nconst s = \"Online.rateOf(a)\"; Online.proxy();" }).length);

// ---------------------------------------------------------------- the docs name what the check holds
/** The faults of a table of the docs against the list: a thing with no row, a row of no thing, a level or a version which differs. */
function tableProblems(doc, things) {
  // the rows of the table of things: the key, then a name, a level and three versions (a table of another shape is not read)
  const rows = [...doc.matchAll(/^\| `(\w+)` \|(.*)\|$/gm)].map(m => ({ key: m[1], cells: m[2].split("|").map(c => c.trim()) })).filter(r => r.cells.length === 5);
  return [...things.filter(t => !rows.some(r => r.key === t.key)).map(t => `${t.key}: has no row`),
    ...rows.filter(r => !things.some(t => t.key === r.key)).map(r => `${r.key}: has a row and is no thing of the check`),
    ...rows.flatMap(r => {
      const t = things.find(x => x.key === r.key);
      if(!t) return [];
      const [, level, ...versions] = r.cells;
      const want = t.v.map(v => v === null ? "none" : String(v));
      return [...(level === (t.core ? "core" : "extra") ? [] : [`${r.key}: its level is ${level}`]),
        ...(versions.slice(0, 3).join(" ") === want.join(" ") ? [] : [`${r.key}: its versions are ${versions.slice(0, 3).join(" ")}, the check's ${want.join(" ")}`])];
    })];
}
ok("docs/browsers.md has a row for each thing of the check, with its level and the versions the check holds", !tableProblems(read("docs/browsers.md"), list).length,
  tableProblems(read("docs/browsers.md"), list).slice(0, 5).join(" | "));
const things = [{ key: "a", core: true, v: [80, 74, 13.1] }, { key: "b", core: false, v: [86, null, null] }];
const table = (rows) => rows.map(r => `| \`${r[0]}\` | a name | ${r.slice(1).join(" | ")} |`).join("\n");
ok("the search for the faults of that table finds a thing with no row, a row of no thing, a wrong level and a stale version, and takes a right table for none",
  !tableProblems(table([["a", "core", 80, 74, 13.1], ["b", "extra", 86, "none", "none"]]), things).length
  && has(tableProblems(table([["a", "core", 80, 74, 13.1], ["c", "extra", 1, 1, 1]]), things), "b: has no row", "c: has a row and is no thing of the check")
  && has(tableProblems(table([["a", "extra", 80, 74, 13.1], ["b", "extra", 86, "none", "none"]]), things), "a: its level is extra")
  && has(tableProblems(table([["a", "core", 80, 74, 13], ["b", "extra", 86, "none", "none"]]), things), "a: its versions are 80 74 13, the check's 80 74 13.1"));

done();
