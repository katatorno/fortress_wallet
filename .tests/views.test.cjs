// .tests/views.test.cjs
//
// What can be read off the text of the views (scripts/*.jsx and app.jsx) without running
// them, which no other suite does: every component a view writes and every function it
// calls by name has a source; a name at the top level of a view's file which only that
// file reads begins with `_`, and one another file reads does not; a view XView lives in
// X.jsx, which gives the others nothing else; and no view file needs another, not round
// a circle either. No parser and no dependency: text and regular expressions, as core.test
// reads the logic. Each rule is a function of the sources, and is also shown to find a
// breach made up for it.
//
// In detail, what it holds: What can be read off the text of the views: every component and function they use has a
// source, a name only its file reads begins with `_`, a view `XView` is in `X.jsx` and gives nothing else, no view file
// needs another, not round a circle either, no function longer than 100 lines, a refusal caught only where the list
// says, every `Alert`, `Theme` and `UI` name one the kit gives, the table of levels.
// Run: tonka test fortress_wallet   (or: node .tests/views.test.cjs)

const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const { scan, functions } = require("./source.cjs");
const { loadCore } = require("../tools/wallet.cjs");

const APP = path.join(__dirname, "..");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
const rel = (f) => path.relative(APP, f).split(path.sep).join("/");

const { ok, done } = require("./check.cjs");
const check = (name, wrong) => ok(name, !wrong.length, wrong.join("\n       "));

// ---------------------------------------------------------------- reading the text

const IDENT = "[A-Za-z_$][\\w$]*";

/** What stands between the bracket at `at` and the one which closes it. */
function inside(code, at) {
  const open = code[at], close = { "(": ")", "{": "}", "[": "]" }[open];
  let depth = 0;
  for(let i = at; i < code.length; i++) {
    if(code[i] === open) depth++;
    else if(code[i] === close && --depth === 0) return code.slice(at + 1, i);
  }
  return code.slice(at + 1);
}

/** What stands between the bracket which closes at `at` and the one which opens it. */
function before(code, at) {
  const close = code[at], open = { ")": "(", "}": "{", "]": "[" }[close];
  let depth = 0;
  for(let i = at; i >= 0; i--) {
    if(code[i] === close) depth++;
    else if(code[i] === open && --depth === 0) return code.slice(i + 1, at);
  }
  return "";
}

const words = (text) => [...text.matchAll(new RegExp(IDENT, "g"))].map(m => m[0]);

/** The names a file declares at its top level (a line which starts in the first column). */
function topLevel(code) {
  const names = new Set();
  for(const [, name] of code.matchAll(new RegExp(`^(?:async\\s+)?function\\s*\\*?\\s*(${IDENT})`, "gm"))) names.add(name);
  for(const [, name] of code.matchAll(new RegExp(`^(?:const|let|var|class)\\s+(${IDENT})`, "gm"))) names.add(name);
  for(const [, list] of code.matchAll(/^(?:const|let|var)\s*[{[]([^}\]]*)[}\]]/gm)) {
    for(const part of list.split(",")) names.add(part.split(":").pop().split("=")[0].trim());
  }
  return names;
}

/** The names bound anywhere in a file: its top level, functions, variables, patterns, parameters and a catch's. */
function bound(code) {
  const names = new Set(topLevel(code));
  for(const [, name] of code.matchAll(new RegExp(`\\bfunction\\s*\\*?\\s*(${IDENT})`, "g"))) names.add(name);
  for(const [, name] of code.matchAll(new RegExp(`\\b(?:const|let|var|class)\\s+(${IDENT})`, "g"))) names.add(name);
  for(const [, name] of code.matchAll(new RegExp(`\\bcatch\\s*\\(\\s*(${IDENT})`, "g"))) names.add(name);
  for(const m of code.matchAll(/\b(?:const|let|var)\s*[{[]/g)) words(inside(code, m.index + m[0].length - 1)).forEach(w => names.add(w));
  for(const m of code.matchAll(/\bfunction\s*\*?\s*[\w$]*\s*\(/g)) words(inside(code, m.index + m[0].length - 1)).forEach(w => names.add(w));
  for(const m of code.matchAll(/=>/g)) {
    const left = code.slice(0, m.index).trimEnd();
    if(left.endsWith(")")) words(before(left, left.length - 1)).forEach(w => names.add(w));
    else { const last = left.match(new RegExp(`(${IDENT})$`)); if(last) names.add(last[1]); }
  }
  return names;
}

/** Whether a source reads a name: written outside a property access, and not as part of a longer name. */
const readsName = (code, name) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}(?![\\w$])`).test(code);

// ---------------------------------------------------------------- the rules

// what the page gives a script, and the words which stand before a bracket in code
const BUILT_IN = ["AbortController", "Array", "Boolean", "Date", "Error", "Event", "Map", "Number", "Object", "Promise", "ResizeObserver",
  "Set", "String", "URL", "Uint8Array", "clearInterval", "clearTimeout", "requestAnimationFrame", "setInterval", "setTimeout"];
const KEYWORDS = ["await", "catch", "delete", "for", "function", "if", "return", "switch", "throw", "typeof", "void", "while"];

/** What each of `files` (`{ file: text }`) makes of its text: its code, and what it declares and binds. */
const read = (files) => Object.fromEntries(Object.entries(files).map(([file, text]) => {
  const { code: plain, open } = scan(text);
  const code = plain.replaceAll("...", "   "); // a name after a spread is read as any other
  return [file, { code, open, tops: topLevel(code), bound: bound(code) }];
}));

/** The `<Component>`s written in the views which no file declares at its top level. */
const unknownComponents = (views, declared) => Object.entries(views).flatMap(([file, { code }]) =>
  [...code.matchAll(new RegExp(`<(${"[A-Z_$][\\w$]*"})(?=[\\s/>])`, "g"))].map(m => m[1])
    .filter((name, i, all) => !declared.has(name) && all.indexOf(name) === i).map(name => `${file}: <${name}>`));

/** The functions the views call by their bare name which are bound in neither their file nor any file's top level, nor built in. */
const unsourcedCalls = (views, declared) => Object.entries(views).flatMap(([file, { code, bound }]) =>
  [...new Set([...code.matchAll(new RegExp(`(?<![\\w$.])(${IDENT})\\(`, "g")).map(m => m[1])])]
    .filter(name => !KEYWORDS.includes(name) && !BUILT_IN.includes(name) && !bound.has(name) && !declared.has(name))
    .map(name => `${file}: ${name}(`));

/**
 * A name at the top level of a view's file which no other view file reads must begin with `_`; one which
 * another reads must not. The app itself (`App`) and the start (`boot`) are read by nobody.
 */
const underscores = (views) => Object.entries(views).flatMap(([file, { tops }]) => [...tops].flatMap(name => {
  const readers = Object.entries(views).filter(([other, v]) => other !== file && readsName(v.code, name)).map(([other]) => other);
  if(name.startsWith("_")) return readers.map(other => `${file}: ${name} is read by ${other}: it takes no _`);
  return readers.length || ["App", "boot"].includes(name) ? [] : [`${file}: ${name} is read by no other file: it takes an _`];
}));

/** A view `XView` must stand in `X.jsx`, and that file must give no other name to the views. */
const placement = (views) => Object.entries(views).flatMap(([file, { tops }]) => {
  const own = path.basename(file, ".jsx");
  const shown = [...tops].filter(name => /^[A-Z]\w*View$/.test(name));
  if(!shown.length) return [];
  const wrong = shown.filter(name => name !== `${own}View`).map(name => `${file}: ${name} does not stand in ${name.slice(0, -4)}.jsx`);
  const given = [...tops].filter(name => !shown.includes(name) && Object.entries(views).some(([other, v]) => other !== file && readsName(v.code, name)));
  return [...wrong, ...given.map(name => `${file}: holds a view and gives ${name} to others`)];
});

/** The files which need each other, directly or round a chain: a file needs the one which declares a name it reads. */
const circles = (views) => {
  const needs = Object.fromEntries(Object.entries(views).map(([file, { code }]) => [file,
    Object.entries(views).filter(([other, v]) => other !== file && [...v.tops].some(name => readsName(code, name))).map(([other]) => other)]));
  const loop = (file, way = []) => way.includes(file) ? [...way.slice(way.indexOf(file)), file].join(" → ")
    : needs[file].map(next => loop(next, [...way, file])).find(Boolean);
  const seen = new Set();
  return Object.keys(needs).map(file => loop(file)).filter(Boolean).filter(way => {
    const key = way.split(" → ").slice(0, -1).sort().join();
    return !seen.has(key) && seen.add(key);
  });
};

/** The functions at the top level of a view's file longer than `limit` lines, from the line which declares one to the line which closes it. */
const tooLong = (texts, limit = 100) => Object.entries(texts).flatMap(([file, text]) => functions(text, 0)
  .filter(fn => fn.lines > limit).map(fn => `${file}: ${fn.name} is ${fn.lines} lines, from line ${fn.from}`));

/**
 * The files of the views which name `Rules.RuleError`, which a view meets only where a refusal is not shown the usual way
 * (`app.attempt`): those not among `allowed` (`{ file: reason }`), and those among them which name it no more.
 */
const catches = (views, allowed) => [
  ...Object.entries(views).filter(([file, { code }]) => /\bRuleError\b/.test(code) && !Object.hasOwn(allowed, file))
    .map(([file]) => `${file}: names RuleError and is not among those allowed`),
  ...Object.keys(allowed).filter(file => !views[file] || !/\bRuleError\b/.test(views[file].code)).map(file => `${file}: is allowed to name RuleError and does not`),
];

/**
 * The names a kit module gives, read off the object its file returns (the last `return {` of the module).
 * @param {string} source  the text of the file
 */
function kitNames(source) {
  const { code } = scan(source);
  const at = code.lastIndexOf("return {");
  if(at < 0) return [];
  const body = inside(code, code.indexOf("{", at));
  const names = [];
  let depth = 0, item = "";
  for(const c of `${body},`) {
    if("({[".includes(c)) depth++;
    else if(")}]".includes(c)) depth--;
    if(c === "," && depth === 0) { const name = /^\s*([A-Za-z_$][\w$]*)/.exec(item); if(name) names.push(name[1]); item = ""; }
    else item += c;
  }
  return names;
}

/** The `Module.name` the views write of the kit's `Alert`, `Theme` and `UI` which the kit does not give (`gives`: module → names). */
const kitMisses = (views, gives) => Object.entries(views).flatMap(([file, { code }]) =>
  [...code.matchAll(new RegExp(`(?<![\\w$.])(${Object.keys(gives).join("|")})\\.(${IDENT})`, "g"))]
    .filter(([, module, name]) => !gives[module].includes(name)).map(([, module, name]) => `${file}: ${module}.${name}`));

/** The charts which draw amounts of money, which a view gives the currency the wallet counts in (a RangeChart takes it from the app it is given). */
const MONEY_CHARTS = ["GroupedBars", "LineChart", "StackedBars", "TargetBars", "Treemap"];

/** Where a view draws one of those without a currency=: its opening tag read to the bracket which closes it, the braces of its values counted. */
const chartsWithoutCurrency = (views) => Object.entries(views).flatMap(([file, { code }]) =>
  [...code.matchAll(new RegExp("<(" + MONEY_CHARTS.join("|") + ")(?=[\\s/>])", "g"))].flatMap(m => {
    let depth = 0, end = m.index + m[0].length;
    for(; end < code.length; end++) {
      if(code[end] === "{") depth++;
      else if(code[end] === "}") depth--;
      else if(code[end] === ">" && depth === 0 && code[end - 1] !== "=") break;
    }
    return /(?<![\w$.])currency\s*=/.test(code.slice(m.index, end)) ? [] : [file + ": <" + m[1] + "> has no currency="];
  }));

/** The keys `T("…")` a text names, in the order they are written. */
const keysIn = (text) => [...text.matchAll(/\bT\("(\w+)"/g)].map(m => m[1]);

/** The body of the function `name` declared in `text`, nested or not, from its brace to the brace which closes it; "" where there is none. */
function bodyOf(text, name) {
  const m = new RegExp(`function\\s+${name}\\s*\\(`).exec(text);
  return m ? inside(text, text.indexOf("{", m.index + m[0].length)) : "";
}

/** The three ways in of the Project window, in the order the window of a first visit and the later one both show them. */
const WAYS_IN = ["btn_load_example", "btn_new_project", "btn_open_local"];

/**
 * The faults of the ways in of the Project window in the text of `FileDialog.jsx`: `entries()` writes them in the order of `WAYS_IN`, each
 * is written once in the file (not a second set for the other window), and `entries()` is called twice at least (by both windows).
 */
function waysIn(text) {
  const order = keysIn(bodyOf(text, "entries")).filter(key => WAYS_IN.includes(key));
  const written = keysIn(text).filter(key => WAYS_IN.includes(key)).length;
  const calls = (scan(text).code.match(/(?<![\w$.])entries\(\)/g) || []).length - 1; // the declaration is no call
  return [
    ...(order.join() === WAYS_IN.join() ? [] : [`entries() writes the ways in as ${order.join(", ") || "none"}, not as ${WAYS_IN.join(", ")}`]),
    ...(written === WAYS_IN.length ? [] : [`the ways in are written ${written} times in the file, once each is the rule: a window has no set of its own`]),
    ...(calls >= 2 ? [] : [`entries() is called ${calls} times: the window of a first visit and the later one both call it`]),
  ];
}

/** The four frames of the first step of a new project, in the order `_helloStep` puts them: three of their own, and under them what the project covers. */
const FRAMES = ["_helloAbout", "_helloBasics", "_helloPrivacy", "_helloKeep"];

/**
 * The faults of the first step in the text of `NewProject.jsx`: `_helloStep` calls the four frames one after another and draws none itself, each
 * draws one `Panel` of its own and holds no other frame, and the keys of the privacy stand in the privacy frame and nowhere else.
 */
function helloFrames(text) {
  const step = bodyOf(text, "_helloStep");
  const called = [...step.matchAll(/\{(_hello\w+)\(app\)\}/g)].map(m => m[1]);
  const wrong = called.join() === FRAMES.join() ? [] : [`_helloStep puts ${called.join(", ") || "nothing"} one after another, not ${FRAMES.join(", ")}`];
  if(/<Panel[\s>]/.test(step)) wrong.push("_helloStep draws a frame of its own: the frames are the four it calls");
  for(const name of FRAMES) {
    const body = bodyOf(text, name), panels = (body.match(/<Panel[\s>]/g) || []).length;
    if(panels !== 1) wrong.push(`${name} draws ${panels} frames, one of its own is the rule`);
    if(/\{_hello\w+\(app\)\}/.test(body)) wrong.push(`${name} holds another frame inside its own`);
    const privacy = keysIn(body).filter(key => key.startsWith("new_privacy_"));
    if(name === "_helloPrivacy" ? privacy.length < 3 : privacy.length) wrong.push(`${name} ${name === "_helloPrivacy" ? "does not hold" : "holds"} the keys of the privacy`);
  }
  return wrong;
}

/**
 * The faults of the choice of the theme: the list of themes (`themeSelect` in `Basics.jsx`) and the theme button (`_themeButton` in `App.jsx`) both choose
 * through `chooseTheme`, which is the one place which shows the theme and keeps it in the wallet, and neither sets the theme itself.
 * @param {{basics: string, app: string}} texts  the texts of the two files
 */
function themePath({ basics, app }) {
  const wrong = [];
  for(const [who, body] of [["the list of themes", bodyOf(basics, "themeSelect")], ["the theme button", bodyOf(app, "_themeButton")]]) {
    if(!/(?<![\w$.])chooseTheme\(/.test(body)) wrong.push(`${who} does not choose through chooseTheme`);
    if(/\bTheme\.(?:set|toggle)\(|\bsettings\.theme\s*=/.test(body)) wrong.push(`${who} shows or keeps the theme by itself`);
  }
  return wrong;
}

// ---------------------------------------------------------------- the sources

const scripts = walk(path.join(APP, "scripts")).filter(f => /\.jsx?$/.test(f));
const viewFiles = [...scripts.filter(f => path.dirname(f) === path.join(APP, "scripts") && f.endsWith(".jsx")), path.join(APP, "app.jsx")];
const texts = (list) => Object.fromEntries(list.map(f => [rel(f), readFileSync(f, "utf8")]));
const viewTexts = texts(viewFiles);
const views = read(viewTexts);
const everything = read(texts([...scripts, path.join(APP, "app.jsx")]));
const declared = new Set(Object.values(everything).flatMap(({ tops }) => [...tops]));

ok("the views are found", Object.keys(views).length > 15 && Object.keys(views).includes("app.jsx") && declared.size > 100);
check("the views are read whole: no string is left open at the end of its line", Object.entries(views)
  .filter(([, { open }]) => open).map(([file, { open }]) => `${file}: ${open} open`));
check("every component a view writes is declared at the top level of a file of the app or of the kit", unknownComponents(views, declared));
check("every function a view calls by its name is bound in its file, declared at the top level of the app or of the kit, or built in",
  unsourcedCalls(views, declared));
check("a name at the top level of a view's file which no other file reads begins with _, and one another reads does not",
  underscores(views));
check("a view XView stands in X.jsx, and its file gives the others nothing but it", placement(views));
check("no view file needs another, not round a circle either", circles(views));
check("no function at the top level of a view's file is longer than 100 lines", tooLong(viewTexts));
check("every chart which draws amounts of money is given the currency the wallet counts in: no amount is written with a euro sign by default", chartsWithoutCurrency(views));
check("the Project window shows the three ways in in one order, the example, a new project, a project of this device, from the one function both windows call", waysIn(viewTexts["scripts/FileDialog.jsx"]));
check("the first step of a new project is four frames in this order: what a project is, the basics, the privacy of the data, what the project covers; the privacy is a frame of its own", helloFrames(viewTexts["scripts/NewProject.jsx"]));
check("the list of themes and the theme button of the top bar choose the theme through the one function, and neither shows it or keeps it by itself", themePath({ basics: viewTexts["scripts/Basics.jsx"], app: viewTexts["scripts/App.jsx"] }));
// where a view meets a RuleError itself: the others show a refusal through app.attempt, and a view which catches and
// shows one its own way is not held to the colour and the words of the rest
const CATCHES = {
  "scripts/App.jsx": "attempt: the one place which catches a refusal of a change and shows it",
  "scripts/Loan.jsx": "two refusals written into the page and not shown as a message: a loan which has no schedule, and the preview of a prepayment",
};
check("a view names RuleError only in the files listed, each with its reason", catches(views, CATCHES));
const kit = (file, module) => kitNames(readFileSync(path.join(APP, "scripts", "ui", file), "utf8"));
const kitGives = { Alert: kit("Alert.jsx"), Theme: kit("theme.js"), UI: kit("ui.js") };
// one table says how each level of a message looks: its colour is a toast of the kit, and it has a row for every level a refusal has
const levels = /const LEVELS = \{([\s\S]*?)\n\};/.exec(viewTexts["scripts/Widgets.jsx"])?.[1] ?? "";
const refusalLevels = [loadCore().Rules.level("warn_x"), loadCore().Rules.level("err_x")];
check("the table of levels gives each level a colour which is a toast of the kit, and has a row for the levels of a refusal", [
  ...[...levels.matchAll(/color: "(\w+)"/g)].filter(([, color]) => !kitGives.Alert.includes(color)).map(([, color]) => `${color} is no toast of the kit`),
  ...refusalLevels.filter(level => !new RegExp(`^\\s*${level}: \\{`, "m").test(levels)).map(level => `no row for the level ${level}`),
  ...(levels ? [] : ["the table of levels is not found"])]);
check("every Alert, Theme and UI name the views write is one the kit gives", [
  ...kitMisses(views, kitGives),
  ...(kitGives.Alert.includes("ok") && kitGives.Theme.includes("toggle") && kitGives.UI.includes("markup") ? [] : ["the names of the kit are not found in its text"])]);

// ---------------------------------------------------------------- each rule finds a breach made up for it

const made = (files) => read(files);
const here = new Set(["Panel", "Table"]);
ok("the search for a component finds one nobody declares, and not one declared, a tag in lower case or a closing tag", unknownComponents(
  made({ "a.jsx": "const A = () => <Panel><Missing x={1} /><stack></stack><_Hidden/></Panel>;" }), here).join() === "a.jsx: <Missing>,a.jsx: <_Hidden>");
ok("the search for a call finds one with no source, and not a bound name, a method, a keyword or a built-in", unsourcedCalls(made({
  "a.jsx": "const A = (draw, { text }) => { const own = () => 1; if(own()) draw(); text(); lost(); x.method(); new Set(); catch(e) {} };\n"
    + "function inner(a = 1) { return a; }\nconst B = () => inner(2) + Table() + (\"gone(\") + /gone2(/.test(\"\");\n// ghost()\n",
}), here).join() === "a.jsx: lost(");
ok("the search for a name finds one which no other file reads without an _, one which another reads with one, and spares App and boot", underscores(made({
  "a.jsx": "const shared = 1;\nconst _own = 2;\nconst _taken = 3;\nconst kept = shared + _own;\nfunction App() {}\n",
  "b.jsx": "const user = shared + _taken + kept;\nfunction boot() {}\n",
})).join("|") === "a.jsx: _taken is read by b.jsx: it takes no _|b.jsx: user is read by no other file: it takes an _");
ok("the search for a view finds one in the wrong file and a file which gives another name with its view", placement(made({
  "Market.jsx": "const MarketView = () => helper();\nconst helper = () => 1;\n", "Other.jsx": "const MarketView = () => 1;\nconst x = helper;\n",
})).join("|") === "Market.jsx: holds a view and gives helper to others|Other.jsx: MarketView does not stand in Market.jsx");
ok("the search for a circle finds two files which need each other and three which go round, and not a chain", circles(made({
  "a.jsx": "const A = () => B();", "b.jsx": "const B = () => A();",
})).length === 1 && circles(made({
  "a.jsx": "const A = () => B();", "b.jsx": "const B = () => C();", "c.jsx": "const C = () => A();",
})).length === 1 && circles(made({
  "a.jsx": "const A = () => B();", "b.jsx": "const B = () => C();", "c.jsx": "const C = () => 1;",
})).length === 0);
/** A view file with one function of `lines` lines, as a declaration or as an arrow. */
const lengthy = (lines, arrow = false) => arrow
  ? `const A = () => {\n${"  x();\n".repeat(lines - 2)}};\n` : `function a() {\n${"  x();\n".repeat(lines - 2)}}\n`;
ok("the search for a long function finds one of 101 lines, declared or an arrow, and not one of 100, nor a short one beside a long value", tooLong({
  "a.jsx": lengthy(101), "b.jsx": lengthy(102, true) }).join("|") === "a.jsx: a is 101 lines, from line 1|b.jsx: A is 102 lines, from line 1"
  && !tooLong({ "a.jsx": lengthy(100), "b.jsx": lengthy(100, true), "c.jsx": `const T = {\n${"  k: 1,\n".repeat(150)}};\nconst g = () => 1;\n` }).length);
ok("the search for a view which meets a RuleError finds one not allowed and an allowed one which does not, and not a comment", catches(made({
  "a.jsx": "const A = () => { try { x(); } catch(e) { if(e instanceof Rules.RuleError) y(); } };", "b.jsx": "const B = () => 1; // RuleError\n",
  "c.jsx": "const C = () => 1;" }), { "b.jsx": "no", "c.jsx": "no" }).join("|")
  === "a.jsx: names RuleError and is not among those allowed|b.jsx: is allowed to name RuleError and does not|c.jsx: is allowed to name RuleError and does not");
ok("the search for a chart without the currency finds a line chart and a stacked one given none, and not one given it, a chart of no money, a chart whose values hold brackets and arrows, or a word like it", chartsWithoutCurrency(made({
  "a.jsx": "const A = () => <Panel><LineChart lang={L} series={[1].map(x => x > 2 ? 1 : 0)} /><Treemap lang={L} currency={c} groups={[]} />"
    + "<StackedBars xs={[]} /><RangeChart app={app} /><TargetBars rows={[]} currencyName={1} total={0} lang={L} /></Panel>;\n",
  "b.jsx": "const B = () => <GroupedBars lang={L} cats={[]} series={(v) => v >= 1} currency={app.base} />;\n",
})).join("|") === "a.jsx: <LineChart> has no currency=|a.jsx: <StackedBars> has no currency=|a.jsx: <TargetBars> has no currency=");
const kitText = "const Alert = (() => {\n  const show = () => {};\n  // a note, { not: 1 }\n  return {\n    show, ask: (a, { b }) => a,\n    /** A toast. */\n    ok: (msg) => show(\"ok\", msg),\n    err: (msg, ms) => show(\"err\", msg, ms),\n  };\n})();";
ok("the names of a kit module are read off the object it returns, with each item's own brackets and comments left alone",
  kitNames(kitText).join() === "show,ask,ok,err");
ok("the search for a kit name finds one the kit does not give, and not one it gives, a property of another thing or a comment", kitMisses(made({
  "a.jsx": "const A = () => { Alert.ok(1); Alert.info(2); x.Alert.nope(); Theme.set(); Theme.paint(); UI.markup(); }; // Alert.gone()\n",
}), { Alert: kitNames(kitText), Theme: ["set"], UI: ["markup"] }).join() === "a.jsx: Alert.info,a.jsx: Theme.paint");
/** The text of a dialog file whose `entries()` writes `ways` and which calls it `calls` times, with `more` after it. */
const dialog = (ways, calls = 2, more = "") => `function openFileDialog(app) {\n  function entries() {\n    return <row>${ways.map(k => `<Button>{T("${k}")}</Button>`).join("")}</row>;\n  }\n  ${"entries();\n  ".repeat(calls)}}\n${more}`;
ok("the search for the ways in of the window finds another order, a way written twice, a set of buttons outside entries() and one call of it, and spares the right order called twice",
  !waysIn(dialog(WAYS_IN)).length && waysIn(dialog([WAYS_IN[1], WAYS_IN[0], WAYS_IN[2]])).length === 1 && waysIn(dialog([...WAYS_IN].reverse())).length === 1
  && waysIn(dialog([...WAYS_IN, WAYS_IN[0]])).length === 2 && waysIn(dialog(WAYS_IN, 2, "const x = <Button>{T(\"btn_new_project\")}</Button>;")).length === 1
  && waysIn(dialog(WAYS_IN, 1)).length === 1 && waysIn(dialog(WAYS_IN, 0)).length === 1 && waysIn("function openFileDialog(app) {}").length === 3);
/** The text of a first step: `step` is what `_helloStep` holds, `frames` the body of each frame by name (the good one where it is not given). */
const hello = (step, frames = {}) => {
  const own = { _helloAbout: "<Panel>{T(\"a\")}</Panel>", _helloBasics: "<Panel>{T(\"b\")}</Panel>",
    _helloPrivacy: "<Panel>{T(\"new_privacy_title\")}{T(\"new_privacy_where\")}{T(\"new_privacy_out\")}{T(\"new_privacy_open\")}</Panel>", _helloKeep: "<Panel>{T(\"k\")}</Panel>", ...frames };
  return `function _helloStep(app) {\n  return <stack>${step}</stack>;\n}\n` + FRAMES.map(name => `function ${name}(app) {\n  return ${own[name]};\n}\n`).join("");
};
const goodStep = FRAMES.map(name => `{${name}(app)}`).join("");
ok("the search for the frames of the first step finds them in another order, the privacy inside another frame, a frame drawn by the step itself, a frame with two panels and the keys of the privacy outside its frame, and spares the right ones",
  !helloFrames(hello(goodStep)).length
  && helloFrames(hello("{_helloAbout(app)}{_helloPrivacy(app)}{_helloBasics(app)}{_helloKeep(app)}")).length === 1
  && helloFrames(hello("{_helloAbout(app)}{_helloBasics(app)}{_helloKeep(app)}", { _helloBasics: "<Panel>{T(\"b\")}{_helloPrivacy(app)}</Panel>" })).length === 2
  && helloFrames(hello("{_helloAbout(app)}{_helloBasics(app)}<Panel>{_helloPrivacy(app)}</Panel>{_helloKeep(app)}")).length === 1
  && helloFrames(hello(goodStep, { _helloAbout: "<Panel>{T(\"a\")}</Panel><Panel>{T(\"a2\")}</Panel>" })).length === 1
  && helloFrames(hello(goodStep, { _helloBasics: "<Panel>{T(\"b\")}{T(\"new_privacy_open\")}</Panel>" })).length === 1
  && helloFrames(hello(goodStep, { _helloPrivacy: "<Panel>{T(\"new_privacy_title\")}</Panel>" })).length === 1
  && helloFrames("const x = 1;").length >= 4);
const goodTheme = { basics: "function themeSelect(app) {\n  const list = <Select onChange={(v) => chooseTheme(app, v)} />;\n  return list;\n}\n",
  app: "function _themeButton(app) {\n  const b = <IconBtn onClick={() => chooseTheme(app, Theme.isDark() ? \"light\" : \"dark\")} />;\n  return b;\n}\n" };
ok("the search for the choice of the theme finds a list or a button which does not choose through chooseTheme, one which shows or keeps the theme itself, and spares the right ones",
  !themePath(goodTheme).length
  && themePath({ ...goodTheme, basics: goodTheme.basics.replace("chooseTheme(app, v)", "Theme.set(v)") }).length === 2
  && themePath({ ...goodTheme, app: goodTheme.app.replace(/chooseTheme\(app, [^)]*\)[^)]*\)/, "Theme.toggle()") }).length === 2
  && themePath({ ...goodTheme, basics: goodTheme.basics.replace("chooseTheme(app, v)", "{ chooseTheme(app, v); app.data.settings.theme = v; }") }).length === 1
  && themePath({ basics: "", app: "" }).length === 2);
ok("the search reads a template's expression, a regular expression and a comment as they are", unsourcedCalls(made({
  "a.jsx": "const A = () => `x ${lost()} fn(a)`; const r = /(a+)b(/; // gone()\n/* gone() */ const s = 'it(' + \"x(\";\n",
}), here).join() === "a.jsx: lost(");

done();
