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
// says, every `Alert`, `Theme` and `UI` name one the kit gives, the table of levels, what belongs to a part shown only where
// `Parts.kept` says the project keeps it (the rail, the steps, the dashboard, the calculator, the transactions, the budget panel with its table of fields and
// parts), the accounts offered the roles of `Cash.roles` and shown by the one table of Accounts.jsx, the form of a new account
// offering the roles of its part (`Cash.roles(data, part)`), the plus asking
// `Start.lacks` and keeping no table of ids of its own, every change of what the project keeps made inside `app.attempt`, and the
// ticks of the first step of a new project matched to the wallet by one function before any is read, and the form of a new bond (the types and their
// labels from `Bonds.types`, the fields a type asks for, the nominal of the line under the units from the logic, no amount, whole units, no type of a view's own),
// the prices in a new project (the one button of the price window opening a category's step, left out for the bonds by the table of extras alone, the last step with one place which
// keeps the project and the numbers of what its prices lack from `Start.contents`, the bar of the download to make left out over the steps by the open view) and the
// position of `.content` in `styles/app.css`, and the ten colours of the lines of single papers there.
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

/** The text of the declaration of `name`, a function or a constant, up to the next declaration at the top level; "" where there is none. */
function declText(text, name) {
  const m = new RegExp(`^(?:function\\s+${name}\\s*\\(|const\\s+${name}\\s*=)`, "m").exec(text);
  if(!m) return "";
  const rest = text.slice(m.index + m[0].length);
  const next = /\n(?=(?:function|const|let)\b|\/\*\*)/.exec(rest);
  return text.slice(m.index, m.index + m[0].length + (next ? next.index : rest.length));
}

/** The tabs of the rail which belong to a part, `[key of the tab, the part]`: each is put in by `kept(part, …)`, which asks `Parts.kept`. */
const PART_TABS = [["cash", "cash"], ["emergency", "emergency"], ["mortgage", "loan"]];

/** The steps of a new project which belong to a part, `[the step, the part]`: each is put in by `Parts.kept(…, part)`. */
const PART_STEPS = [["accounts", "cash"], ["emergency", "emergency"], ["loan", "loan"]];

/**
 * The faults of the views which belong to a part, in the texts of `App.jsx` and `NewProject.jsx`: the rail puts a part's tab in only by
 * asking `Parts.kept` (`kept(part, …)` in `_appViews`); each step of a part (the accounts, the emergency fund, the loan) is put in by the same
 * question; and there is no step "budget": the fields of the budget stand in the steps of the parts they belong to.
 */
function partViews(app, project) {
  const wrong = [], rail = declText(app, "_appViews"), steps = declText(project, "_newSteps");
  if(!/const kept = \(id, view\) => Parts\.kept\(\w+, id\)/.test(rail)) wrong.push("_appViews does not ask Parts.kept before it puts a part's tab in");
  for(const [key, part] of PART_TABS) {
    if(!new RegExp(`\\.\\.\\.kept\\("${part}",\\s*\\{\\s*key: "${key}"`).test(rail)) wrong.push(`the tab "${key}" is not put in by kept("${part}", …)`);
  }
  for(const [step, part] of PART_STEPS) {
    if(!new RegExp(`\\.\\.\\.\\(Parts\\.kept\\(\\w+, "${part}"\\) \\? \\["${step}"\\] : \\[\\]\\)`).test(steps)) wrong.push(`the step "${step}" is not put in by Parts.kept(…, "${part}")`);
  }
  if(!/"hello"/.test(steps) || !/"done"/.test(steps)) wrong.push("_newSteps does not begin with the greeting and end with the end");
  if(/"budget"/.test(steps) || declText(project, "_budgetStep")) wrong.push('there is a step "budget": the fields of the budget stand in the steps of the emergency fund and the loan, and no project has a step of its own for them');
  return wrong;
}

/**
 * The faults of the steps of the parts, in the text of `NewProject.jsx`: each is put together of the panels the tab of its part uses (the
 * accounts' table and form, `emergencyPanels`, `loanPanels`, the income through the budget panel), and writes no table or panel of its own.
 */
function stepPanels(project) {
  const wanted = { _accountsStep: [/\baccountsPanel\(\w+, "cash"\)/, /\baddAccountPanel\(\w+, "cash"/], _emergencyStep: [/\bemergencyPanels\(/],
    _loanStep: [/\bloanPanels\(/, /\bbudgetPanel\([^\n]*\["income"\]/] };
  return Object.entries(wanted).flatMap(([name, calls]) => {
    const body = declText(project, name);
    if(!body) return [`${name} is not there`];
    return [...calls.filter(call => !call.test(body)).map(call => `${name} does not call ${call.source.slice(0, 40)}`),
      ...(/<EditGrid|<Panel\b/.test(body) ? [`${name} writes a table or a panel of its own`] : [])];
  });
}

/** Where a view shows what belongs to a part, `[file, declaration, part]`: its text asks `Parts.kept(…, part)`. */
const PART_GUARDS = [
  ["scripts/NewProject.jsx", "_newSteps", "cash"], ["scripts/NewProject.jsx", "_newSteps", "emergency"], ["scripts/NewProject.jsx", "_newSteps", "loan"],
  ["scripts/NewProject.jsx", "_doneStep", "cash"], ["scripts/NewProject.jsx", "_doneStep", "emergency"],
  ["scripts/Dashboard.jsx", "_dashboardMetrics", "loan"], ["scripts/Dashboard.jsx", "_dashboardMetrics", "cash"], ["scripts/Dashboard.jsx", "_dashboardMetrics", "emergency"],
  ["scripts/Dashboard.jsx", "DashboardView", "cash"], ["scripts/Dashboard.jsx", "DashboardView", "emergency"], ["scripts/Plan.jsx", "planFillBox", "emergency"],
  ["scripts/Transactions.jsx", "TransactionsView", "cash"], ["scripts/Transactions.jsx", "TransactionsView", "emergency"],
];

/** The faults of what a view shows of a part: a place of `PART_GUARDS` which does not ask `Parts.kept(…, part)`, in the texts of the files. */
function partGuards(texts, guards = PART_GUARDS) {
  return guards.flatMap(([file, name, part]) => {
    const body = declText(texts[file] ?? "", name);
    if(!body) return [`${file}: ${name} is not there`];
    return new RegExp(`Parts\\.kept\\([^)]*"${part}"\\)`).test(body) ? [] : [`${file}: ${name} shows what belongs to the part ${part} without asking Parts.kept`];
  });
}

/** The fields of the budget and the part each belongs to (null: none), as `_BUDGET` of Basics.jsx says: the one table which links a field to a part. */
const BUDGET_PARTS = [["emergency", "emergency"], ["expenses", "emergency"], ["income", "loan"], ["share", "loan"], ["minPrepay", "loan"], ["alt", "loan"], ["drift", null], ["stale", null]];

/**
 * The faults of how the budget's fields are linked to the parts, in the text of `Basics.jsx`: `_BUDGET` holds each field with its part (the
 * table above), and `budgetPanel` asks `Parts.kept` of the part of each field, with or without a list of fields to show, so that a field of a
 * part the project does not keep is never shown; no other file keeps a table of fields and parts.
 */
function budgetParts(texts) {
  const basics = texts["scripts/Basics.jsx"] ?? "", table = declText(basics, "_BUDGET"), body = declText(basics, "budgetPanel");
  if(!table) return ["_BUDGET is not there"];
  const wrong = [];
  for(const [name, part] of BUDGET_PARTS) {
    if(!new RegExp(`name: "${name}",[^}]*part: ${part === null ? "null" : `"${part}"`} \\}`).test(table)) wrong.push(`the field ${name} is not linked to ${part === null ? "no part" : `the part ${part}`} by _BUDGET`);
  }
  if(!/_BUDGET\.filter\(\(\{[^)]*\bpart\b[^)]*\}\) => [^;]*&& \(part === null \|\| Parts\.kept\(\w+, part\)\)\)/.test(body)) wrong.push("budgetPanel does not ask Parts.kept of the part of each field of _BUDGET");
  for(const [file, text] of Object.entries(texts)) {
    if(file !== "scripts/Basics.jsx" && /\bemergency_target\b|\bmonthly_expenses\b|\bnet_income\b/.test(declText(text, "budgetPanel"))) wrong.push(`${file}: has a table of budget fields of its own`);
  }
  return wrong;
}

/**
 * The faults of what the accounts are offered with and shown by, in the texts of the views: the roles a project can give are `Cash.roles(data)`'s
 * (no view reads `Cash.ROLES`, the roles there are, or writes a list of roles of its own), only Accounts.jsx reads what a role needs
 * (`Parts.roleNeeds`), only Accounts.jsx has a table of the accounts, which holds those of one part (`Parts.inPart`), and each part's tab and step
 * shows the table of its own part: the cash view and the step of the accounts the cash's, `emergencyPanels` the emergency fund's, with its form
 * of a new account of that role.
 */
function accountTables(texts) {
  const wrong = [], bare = (text) => text.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, "$1");
  for(const [file, text] of Object.entries(texts)) {
    const code = bare(text);
    if(/\bCash\.ROLES\b/.test(code)) wrong.push(`${file}: reads Cash.ROLES: the roles a project can give are Cash.roles(data)'s`);
    if(file !== "scripts/Accounts.jsx" && /\bParts\.roleNeeds\b/.test(code)) wrong.push(`${file}: reads Parts.roleNeeds: a table of roles and parts of its own`);
    if(/\[\s*"(?:emergency|prepay|home|other)"\s*(?:,\s*"(?:emergency|prepay|home|other)"\s*)+\]/.test(code)) wrong.push(`${file}: writes a list of roles of its own`);
    if(file !== "scripts/Accounts.jsx" && /<EditGrid\s+rows=\{[^}]*\bdata\.cash\b/.test(code)) wrong.push(`${file}: has a table of the accounts of its own`);
  }
  const accounts = texts["scripts/Accounts.jsx"] ?? "";
  if(!/Cash\.roles\(/.test(declText(accounts, "_roleOptions"))) wrong.push("Accounts.jsx: the roles offered are not Cash.roles(data)'s");
  if(!/<EditGrid\s+rows=\{data\.cash\.filter\(\w+ => Parts\.inPart\(\w+, part\)\)/.test(declText(accounts, "accountsPanel"))) wrong.push("Accounts.jsx: the table does not hold just the accounts of its part (Parts.inPart)");
  for(const [file, name, call] of [["scripts/Cash.jsx", "CashView", /\baccountsPanel\(\w+, "cash"\)/], ["scripts/NewProject.jsx", "_accountsStep", /\baccountsPanel\(\w+, "cash"\)/],
    ["scripts/Fund.jsx", "emergencyPanels", /\baccountsPanel\(\w+, "emergency"/], ["scripts/Fund.jsx", "emergencyPanels", /\baddAccountPanel\(\w+, "emergency"/]]) {
    if(!call.test(declText(texts[file] ?? "", name))) wrong.push(`${file}: ${name} does not show ${call.source.slice(0, 40)}`);
  }
  return wrong;
}

/**
 * The faults of the form of a new account, in the texts of Accounts.jsx and of the views which call it: `addAccountPanel(app, part, open)`
 * offers the roles of its part, `Cash.roles(data, part)` through `_roleOptions(data, part)`, filters none of them itself, while the table of the
 * accounts offers every role the project can give (`_roleOptions(data)`), which is how an account is moved to the other tab; and the cash
 * view and the step of the accounts say their part, `"cash"`.
 */
function accountForms(texts) {
  const wrong = [], accounts = texts["scripts/Accounts.jsx"] ?? "";
  const form = declText(accounts, "addAccountPanel"), table = declText(accounts, "accountsPanel"), options = declText(accounts, "_roleOptions");
  if(!/^function addAccountPanel\(\w+, part\b/.test(form)) wrong.push("Accounts.jsx: addAccountPanel does not take the part its account is to lie in");
  if(!/\bCash\.roles\(\w+, part\)/.test(options)) wrong.push("Accounts.jsx: _roleOptions does not ask Cash.roles(data, part) for the roles of a part");
  if(!/\b_roleOptions\(\w+, part\)/.test(form)) wrong.push("Accounts.jsx: the form of a new account does not offer the roles of its part");
  if(/\.filter\(/.test(form)) wrong.push("Accounts.jsx: the form of a new account filters the roles itself");
  if(!/\b_roleOptions\(\w+\)/.test(table)) wrong.push("Accounts.jsx: the table of the accounts does not offer every role the project can give");
  for(const [file, name, call] of [["scripts/Cash.jsx", "CashView", /\baddAccountPanel\(\w+, "cash"\)/], ["scripts/NewProject.jsx", "_accountsStep", /\baddAccountPanel\(\w+, "cash"/]]) {
    if(!call.test(declText(texts[file] ?? "", name))) wrong.push(`${file}: ${name} does not call ${call.source.slice(0, 40)}`);
  }
  return wrong;
}

/** A view's text with its comments taken out, so that a rule reads the code and not what is said about it. */
const _bare = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

/**
 * The faults of the form which adds a paper (Buy.jsx) and of the tables of the instruments, in the texts of the views: a table has the column of the
 * unit only behind `withUnit ?`, which is `Categories.hasUnit`'s; the form has the field of the unit of a paper typed by hand only where the category has one, takes the
 * metals from `Categories.metalList` and has no field of the symbol (a paper comes with its symbol, from the search or from the table of the metals); the
 * quote in a few words, `quoteLabel`, is `Listings.parts`' and works out nothing itself (no case, no split, no market or ending of its own); and no view
 * names a metal, its ticker or its name at the price service (the list of the metals is the logic's).
 */
function instrumentForms(texts) {
  const wrong = [], buy = _bare(texts["scripts/Buy.jsx"] ?? "");
  const manual = declText(buy, "_manualChoice"), panel = declText(buy, "buyPanel"), label = declText(_bare(texts["scripts/Search.jsx"] ?? ""), "quoteLabel");
  for(const file of ["scripts/Instruments.jsx", "scripts/Holdings.jsx"]) {
    const code = _bare(texts[file] ?? ""), columns = code.match(/key:\s*"unit"/g)?.length ?? 0, guarded = code.match(/\(withUnit \? \[\{ key: "unit"/g)?.length ?? 0;
    if(!columns) wrong.push(`${file}: the table has no column of the unit at all`);
    if(columns !== guarded) wrong.push(`${file}: a column of the unit is not shown only where the category has a unit (withUnit)`);
    if(!/const withUnit = [^;\n]*\bCategories\.hasUnit\(/.test(code)) wrong.push(`${file}: withUnit is not Categories.hasUnit's`);
  }
  if(!/\bconst unit = [^\n]*\bCategories\.hasUnit\(/.test(manual)) wrong.push("Buy.jsx: the form has the field of the unit without asking Categories.hasUnit");
  if(!/\blist: [^\n]*\bCategories\.metalList\(/.test(panel)) wrong.push("Buy.jsx: the form does not take the metals from Categories.metalList");
  if(/(?:^|[\s{,])\w*symbol\w*\s*:\s*<(?:Input|NumberInput|Select)\b|\bf\.\w*symbol|col_price_symbol/i.test(buy)) wrong.push("Buy.jsx: the form has a field of the symbol: a paper comes with it");
  if(!/\bListings\.parts\(/.test(label)) wrong.push("Search.jsx: quoteLabel does not ask Listings.parts");
  if(/\.(?:toUpperCase|toLowerCase|split|replace|slice|startsWith|endsWith|includes|match|indexOf|lastIndexOf)\(|\b(?:NYSE|NASDAQ|AMEX|BATS)\b|\.(?:US|DE|PT|LIS|DEX)\b/.test(label)) wrong.push("Search.jsx: quoteLabel works the symbol out itself");
  for(const [file, text] of Object.entries(texts)) {
    const code = _bare(text), named = code.match(/\b(?:XAU|XAG)\b|["'`](?:GOLD|SILVER)["'`]|["']metal_(?:gold|silver)["']/g);
    if(named) wrong.push(`${file}: names a metal itself (${[...new Set(named)].join(", ")}): the list is Categories.metalList's`);
  }
  return wrong;
}

/**
 * The faults of the choice of the unit of a metal, in the texts of the views: the units offered are those of the metal chosen, each named by
 * the key the list gives it (`m.units`, `u.name`); the line of the gram stands only for a metal of the list whose unit chosen is not the ounce
 * (the number of the unit in an ounce, `in_ounce`, is read from the list, in one place, `_gramNote`); the choice is a field only where there are
 * metals; the note under the table of a category stands only where the category has a list of metals; and no view writes the code of a unit
 * of a metal, nor the number of grams in an ounce or its inverse (the table of the metals is the logic's).
 */
function unitChoice(texts) {
  const wrong = [], buy = _bare(texts["scripts/Buy.jsx"] ?? "");
  const choice = declText(buy, "_metalChoice"), gram = declText(buy, "_gramNote"), what = declText(buy, "_whatRows");
  if(!/\bm\.units\.map\(/.test(choice) || !/\bu\.name\b/.test(choice)) wrong.push("Buy.jsx: the units offered are not those of the metal chosen, each named by its own key");
  if(!/\bm\.units\.find\(/.test(gram) || !/\.in_ounce\b/.test(gram)) wrong.push("Buy.jsx: _gramNote does not read the number of the unit from the metal's list");
  if(!/\bif\(b\.list\.length\) return \[_metalChoice\(b\)/.test(what)) wrong.push("Buy.jsx: the choice of a metal is a field where there are no metals");
  if(!/\bb\.paper\?\.kind === "metal" \? b\.list\.find\(/.test(gram)) wrong.push("Buy.jsx: the line of the gram is not for a metal of the list only");
  if(!/\bm && per !== undefined && per !== 1 \? formNote\(<small tone="note">\{b\.T\("buy_gram_note"\)\}/.test(gram)) wrong.push("Buy.jsx: the line of the gram is not shown for a metal of the list whose unit is not the ounce, only");
  if(!/Categories\.metalList\(category\)\.length \? <small tone="note">\{T\("metal_unit_help"\)\}/.test(_bare(texts["scripts/Holdings.jsx"] ?? ""))) wrong.push("Holdings.jsx: the note of the unit is not under the table of a category with a list of metals only");
  for(const [file, text] of Object.entries(texts)) {
    const code = _bare(text);
    const own = code.match(/["'`](?:oz|g|gram|grams|ounce|kg|t)["'`]|(?<![\w.])31\.10\d*|(?<![\w.])0\.0321\d*/g);
    if(own) wrong.push(`${file}: writes a unit of a metal or the grams in an ounce itself (${[...new Set(own)].join(", ")}): the table of the metals is Categories'`);
    if(file !== "scripts/Buy.jsx" && /\bin_ounce\b/.test(code)) wrong.push(`${file}: reads the number of a unit in an ounce: only _gramNote of Buy.jsx does`);
  }
  if((buy.match(/\bin_ounce\b/g) ?? []).length > 1) wrong.push("Buy.jsx: reads the number of a unit in an ounce in more than one place");
  return wrong;
}

/**
 * The faults of the form of a new bond and of the table of bonds, in the texts of the views and of `styles/app.css`: the types in the list are
 * `Bonds.types()`'s, in its order, each as `_typeLabel` writes it (the label the logic gives a Polish series, so that it reads as Polish when
 * the list is closed); the rows of the form are the fields the type asks for (`type.fields`); the line "1 unit = 100 PLN" stands under the units
 * only for a type which has a nominal, and its number is the logic's (`type.nominal` or `Series.NOMINAL`), never typed; there is no field of an
 * amount; the units are whole where they are typed, in the form and in the table (`step`); a bond is added only through the logic, inside
 * `app.attempt`, by `Bonds.add` for a Polish series and `Bonds.addGeneric` for the others; no view writes the id of a type, a series or the text
 * key of one (the table of the types is the logic's); and `.content` has a position of its own in `app.css`, so that the hidden input of a box
 * the kit leaves without one scrolls with the page, not with the window (the page does not jump when a box is ticked low on a long tab).
 */
function bondForm(texts, css) {
  const wrong = [], bonds = _bare(texts["scripts/Bonds.jsx"] ?? "");
  const form = declText(bonds, "addBondPanel"), rows = declText(bonds, "_bondRows"), label = declText(bonds, "_typeLabel");
  if(!/\bconst types = Bonds\.types\(\);/.test(form)) wrong.push("Bonds.jsx: the form does not take its types from Bonds.types()");
  if(!/options\(types\.map\(t => \[t\.id, _typeLabel\(app, t\)\]\)\)/.test(form)) wrong.push("Bonds.jsx: the list is not the types of the logic, in its order, each as _typeLabel writes it");
  if(!/\btype\.label \? app\.T\(type\.label, \{ name: app\.T\(type\.name\) \}\) : app\.T\(type\.name\)/.test(label)) wrong.push("Bonds.jsx: _typeLabel does not give a type the label the logic gives it");
  if(!/\btype\.fields\.flatMap\(field => rows\[field\]\)\.filter\(Boolean\)/.test(rows)) wrong.push("Bonds.jsx: the rows of the form are not the fields the type asks for, with the rows which are none left out");
  const notes = [...bonds.matchAll(/T\("bond_units_nominal", \{ nominal: ([^}]*?) \}\)/g)].map(m => m[1]);
  if(!/\btype\.nominal \? formNote\([^\n]*T\("bond_units_nominal"/.test(rows) || notes.length !== 1) wrong.push("Bonds.jsx: the line under the units does not stand only for a type which has a nominal, in one place");
  if(notes.some(n => !/^(?:type\.nominal|Series\.NOMINAL)$/.test(n))) wrong.push(`Bonds.jsx: the number of the line under the units is typed, not the nominal of the logic (${notes.join(", ")})`);
  if(/\bamount\b|field_bond_amount/.test(form + rows)) wrong.push("Bonds.jsx: the form of a new bond has a field of an amount: a bond is bought in whole units");
  if(!/\bunits: <NumberInput [^>]*\bmin="1" step="1"/.test(form)) wrong.push("Bonds.jsx: the units of the form are not whole, from 1 (min and step)");
  if(!/\{ key: "units"[^\n]*\bstep: "1"/.test(bonds)) wrong.push("Bonds.jsx: the units of the table are not whole (step)");
  if(!/app\.attempt\(\(\) => \{ made = [^;]*\bBonds\.add\(data, \{ kind: type\.id,[^;]*\bBonds\.addGeneric\(data, \{ type: type\.id,/.test(form)) wrong.push("Bonds.jsx: a bond is not added inside app.attempt, by Bonds.add for a series and Bonds.addGeneric for the others");
  for(const [file, text] of Object.entries(texts)) {
    const own = _bare(text).match(/["'`](?:government|municipal|corporate)["'`]|["'`](?:OTS|ROR|DOR|TOS|COI|EDO|ROS|ROD)["'`]|\bbond_(?:kind|type)_\w+/g);
    if(own) wrong.push(`${file}: writes a type of bond or the text of one itself (${[...new Set(own)].join(", ")}): the table of the types is Bonds.types()'`);
  }
  const rule = _bare(css).split("}").map(r => r.split("{")).find(([selector]) => selector?.trim() === ".content");
  if(!rule || !/(?:^|[\s;])position:\s*relative\b/.test(rule[1])) wrong.push("app.css: .content has no position of its own: the hidden input of a box scrolls the window, not the page");
  return wrong;
}

/** The arguments of every call of `name(` in `code`, each call an array of the texts between its commas at the top level. */
function callsOf(code, name) {
  const calls = [];
  for(const m of code.matchAll(new RegExp(`(?<![\\w$.])(?<!function\\s+)${name}\\(`, "g"))) {
    const body = inside(code, m.index + m[0].length - 1), args = [];
    let depth = 0, from = 0;
    for(let i = 0; i < body.length; i++) {
      if("([{".includes(body[i])) depth++;
      else if(")]}".includes(body[i])) depth--;
      else if(body[i] === "," && depth === 0) { args.push(body.slice(from, i).trim()); from = i + 1; }
    }
    if(body.trim()) args.push(body.slice(from).trim());
    calls.push(args);
  }
  return calls;
}

/**
 * The faults of the move of an instrument from the bonds' tab to the equities, in the texts of the views: the table of the instruments takes the
 * categories it may move an instrument to as one argument, `moveTo`, and asks the one function `bucketOptions` for the buckets of them, which
 * says the category of each bucket when there are several; only the folded table of the bonds' tab (`Category.jsx`) is given one, and the form
 * which adds a paper is not; `instrumentChange` says where an instrument went from the `moved` the save gives, naming the category by
 * `Texts.categoryLabel`, and compares no list of its own before and after; the table writes no category and no list of buckets of its own.
 */
function instrumentMove(texts) {
  const wrong = [], ins = _bare(texts["scripts/Instruments.jsx"] ?? ""), cat = _bare(texts["scripts/Category.jsx"] ?? ""), buy = _bare(texts["scripts/Buy.jsx"] ?? "");
  const table = declText(ins, "instrumentTable"), change = declText(ins, "instrumentChange"), options = declText(ins, "bucketOptions");
  if(!/^function instrumentTable\(app, categories, only = \(\) => true, moveTo = \[\]\)/.test(table)) wrong.push("Instruments.jsx: instrumentTable does not take moveTo as its fourth argument, empty by default");
  if((table.match(/\bmoveTo\b/g) ?? []).length !== 2 || !/options: bucketOptions\(app, categories, moveTo\)/.test(table)) wrong.push("Instruments.jsx: the column of the bucket does not take the buckets it may move to from bucketOptions(app, categories, moveTo), the one place");
  const own = KNOWN_IDS.filter(id => table.includes(`"${id}"`));
  if(own.length) wrong.push(`Instruments.jsx: instrumentTable writes a category of its own (${own.join(", ")}): the categories to move to are given`);
  if(/\bBuckets\.of\([^)]*moveTo|\bmoveTo\.(?:flatMap|map)\(/.test(table)) wrong.push("Instruments.jsx: instrumentTable lists the buckets to move to itself");
  if(!/function bucketOptions\(app, categories, more = \[\]\)/.test(options) || !/const all = \[...categories, ...more\.filter\(c => [\s\S]*?Buckets\.of\(data, c\)\.length\)/.test(options)
    || !/const several = all\.length > 1;/.test(options) || !/Texts\.categoryLabel\(data, data\.buckets\[b\]\.category\)/.test(options)) {
    wrong.push("Instruments.jsx: bucketOptions does not offer the buckets of the categories to move to after the others, only where the wallet has some, each saying its category where there are several");
  }
  const mine = callsOf(ins, "bucketOptions").filter(a => a.length);
  if(mine.length !== 1 || mine[0].length !== 3) wrong.push("Instruments.jsx: bucketOptions is not asked for with the categories to move to by the table alone");
  const forms = callsOf(buy, "bucketOptions").filter(a => a.length);
  if(!forms.length || forms.some(a => a.length !== 2) || /\bmoveTo\b/.test(buy)) wrong.push("Buy.jsx: the form asks for the buckets of its own categories alone (bucketOptions with two arguments, no moveTo)");
  if(!/const \{ buckets, cleared = \[\], moved = \[\] \} = done;/.test(change) || !/moved\.map\(m => T\("flash_instrument_moved", \{ name: m\.name, category: Texts\.categoryLabel\(data, m\.category\) \}\)\)/.test(change)) {
    wrong.push("Instruments.jsx: instrumentChange does not say where an instrument went from the moved of the result, the category by Texts.categoryLabel");
  }
  if(/\bValuation\b|\bdata\.assets\b|\.positions\(|\.category\s*[!=]==?/.test(change)) wrong.push("Instruments.jsx: instrumentChange compares lists or categories itself: what moved is the logic's to say");
  for(const [file, text] of Object.entries(texts)) {
    if(file === "scripts/Instruments.jsx") continue;
    for(const args of callsOf(_bare(text), "instrumentTable")) {
      if(args.length > 3 && file !== "scripts/Category.jsx") wrong.push(`${file}: gives the categories to move to to a table of instruments: only the folded table of the bonds' tab has them`);
    }
  }
  const tables = callsOf(cat, "instrumentTable");
  if(tables.length !== 1 || tables[0].length !== 4 || !/^\[\w+\]$/.test(tables[0][3])) wrong.push("Category.jsx: the folded table of the bonds' tab is not given the one category to move to, as an array");
  if(/\bbuyPanel\([^)]*\bshares\b/.test(cat)) wrong.push("Category.jsx: the form which adds a paper is given the categories to move to");
  return wrong;
}

/**
 * The faults of the prices in a new project, in the texts of `NewProject.jsx` and `App.jsx`: the step of a category opens with the one
 * button of the price window, `pricesButton(app, category)`, which the table `_STEP_EXTRAS` leaves out for the bonds alone (`prices: false`
 * in the entry of the bonds and in no other; no category named in the step's own function and no button of its own); the last step has one
 * place which keeps the project (`_keepPanel`: the one function which calls `saveProjectAs` and `downloadProject`, once each) and says what
 * the prices lack from the numbers `Start.contents` gives (`_pricesPanel` takes them as `prices`, opens the window with the category the logic
 * names, and sums, filters and looks into the wallet for nothing); and the bar which says the changes are only in this tab is left out
 * by the state of the app, the open view against the key of the steps (`_appView`, `_STEPS_VIEW`), in that branch alone, and is drawn again
 * whenever a view is chosen.
 */
function stepPrices(texts) {
  const wrong = [], np = _bare(texts["scripts/NewProject.jsx"] ?? ""), app = _bare(texts["scripts/App.jsx"] ?? "");
  const step = declText(np, "_categoryStep"), extras = declText(np, "_STEP_EXTRAS"), done = declText(np, "_doneStep");
  const panel = declText(np, "_pricesPanel"), keep = declText(np, "_keepPanel"), banner = declText(app, "_fileBanner");
  // the step of a category: the one button, the function the tabs use, the category of the step, left out by the table alone
  if((step.match(/\bpricesButton\(/g) ?? []).length !== 1 || !/\{extra\.prices === false \? null : pricesButton\(app, category\)\}/.test(step)) {
    wrong.push("NewProject.jsx: _categoryStep does not open with the one pricesButton(app, category), left out only where the entry of the category says prices: false");
  }
  const named = KNOWN_IDS.filter(id => step.includes(`"${id}"`));
  if(named.length) wrong.push(`NewProject.jsx: _categoryStep names a category (${named.join(", ")}): the table _STEP_EXTRAS is the one place which does`);
  if(/["']btn_prices["']|cloud_download/.test(np)) wrong.push("NewProject.jsx: a button to the price window of its own: it is pricesButton's");
  const entries = extras.split(/\n  (?=\w+: \{)/).slice(1).map(e => [/^\w+/.exec(e)[0], e]);
  const leaving = entries.filter(([, e]) => /\bprices:/.test(e)).map(([name]) => name);
  if(leaving.join() !== "bonds" || !/\bprices: false\b/.test(entries.find(([name]) => name === "bonds")?.[1] ?? "") || (extras.match(/\bprices:/g) ?? []).length !== 1) {
    wrong.push(`NewProject.jsx: _STEP_EXTRAS leaves the button out of ${leaving.join(", ") || "no step"}, not of the bonds' alone, once`);
  }
  // the last step: one place which keeps the project
  for(const call of ["saveProjectAs", "downloadProject"]) {
    if((np.match(new RegExp(`\\b${call}\\(`, "g")) ?? []).length !== 1 || !new RegExp(`\\b${call}\\(`).test(keep)) wrong.push(`NewProject.jsx: ${call} is not called once, in _keepPanel`);
  }
  if((np.match(/\b_keepPanel\(/g) ?? []).length !== 1 || !/\b_keepPanel\(app\)/.test(done) || /btn_save_as_file|btn_download_copy/.test(done + panel)) {
    wrong.push("NewProject.jsx: the last step does not keep the project in one place, _keepPanel, which _doneStep asks once");
  }
  // what the prices lack is the logic's: the numbers of Start.contents, and the category it names
  if(!/\bStart\.contents\(app\.data\)|\bStart\.contents\(data\)/.test(done) || !/\b_pricesPanel\(app, held\.prices\)/.test(done)) wrong.push("NewProject.jsx: _doneStep does not give _pricesPanel the prices of Start.contents");
  if(!/^function _pricesPanel\(app, prices\)/.test(panel) || !/\bprices\.missing\b/.test(panel) || !/\bprices\.askable\b/.test(panel) || !/\bpricesButton\(app, prices\.first\)/.test(panel)) {
    wrong.push("NewProject.jsx: _pricesPanel does not read missing and askable from prices, nor open the window with prices.first");
  }
  if(/\bValuation\b|\bPriceHistory\b|\.positions\(|\bdata\.assets\b|\.filter\(|\.reduce\(|\.length\b/.test(panel) || /\bValuation\b|\bPriceHistory\b|\.positions\(|\bdata\.assets\b|\.reduce\(/.test(done)) {
    wrong.push("NewProject.jsx: the last step counts what the prices lack itself: Start.contents does");
  }
  // the bar: by the state of the app, in its own branch, and drawn again when a view is chosen
  const branch = /if\(([^\n]*)\)\s*\{\s*return <Note level="warn" title=\{T\("banner_download_needed"\)/.exec(banner);
  if(!branch || !/!inSteps\b/.test(branch[1])) wrong.push("App.jsx: the bar of the download to make is not left out by inSteps");
  const inSteps = /const inSteps = ([^;]*);/.exec(banner);
  if(!inSteps || !/\b_appView === _STEPS_VIEW\b/.test(inSteps[1]) || /\bT\(|textContent|innerText|document\./.test(inSteps[1])) wrong.push("App.jsx: inSteps is not the open view (_appView) against the key of the steps (_STEPS_VIEW)");
  if((banner.match(/\b_appView\b/g) ?? []).length !== 1) wrong.push("App.jsx: _fileBanner reads the open view other than once, in inSteps: another bar is left out over the steps");
  const show = /function show\(key\) \{[\s\S]*?\n  \}/.exec(app)?.[0] ?? "";
  if(!/\bstatus\.update\(/.test(show)) wrong.push("App.jsx: show does not draw the banner again for the view it opens");
  return wrong;
}

/** The ids of the known parts and categories, as a view could write them in a table of its own. */
const KNOWN_IDS = ["cash", "emergency", "loan", "equities", "metals", "bonds"];

/**
 * The faults of what the plus offers and where it stands, in the texts of `App.jsx` and `Kept.jsx`: `_appPlus` and the window `openAddToProject`
 * ask the logic what the project lacks (`Start.lacks`) and write no id of a part or a category and no list of them (no table of their own to
 * keep up to date), the plus stands after the rail's views, behind a spacer, and carries the tooltip `add_part_title`.
 */
function plusOffers(app, kept) {
  const wrong = [];
  for(const [who, body] of [["_appPlus", declText(app, "_appPlus")], ["openAddToProject", declText(kept, "openAddToProject")]]) {
    if(!/\bStart\.lacks\(/.test(body)) wrong.push(`${who} does not ask Start.lacks what the project lacks`);
    const quoted = KNOWN_IDS.filter(id => body.includes(`"${id}"`)), lists = body.match(/\b(?:Parts|Categories)\.ids\b/g) ?? [];
    if(quoted.length || lists.length) wrong.push(`${who} writes a table of its own (${[...quoted.map(id => `"${id}"`), ...lists].join(", ")}): what is lacking is Start.lacks's`);
  }
  const plus = declText(app, "_appPlus"), shell = app.slice(app.indexOf("<Sidebar>"), app.indexOf("</Sidebar>") + 1);
  if(!(shell.indexOf("views.map") >= 0 && shell.indexOf("views.map") < shell.indexOf("_appPlus("))) wrong.push("the plus does not stand after the views of the rail");
  if(!(plus.indexOf("<spacer") >= 0 && plus.indexOf("<spacer") < plus.indexOf("<SidebarBtn"))) wrong.push("the plus is not put behind a spacer");
  if(!/title=\{[^}]*"add_part_title"/.test(plus)) wrong.push("the plus has not the tooltip add_part_title");
  return wrong;
}

/** The changes a view makes of what the project keeps, `[file, declaration]`: each goes through the logic, inside `app.attempt(…)`. */
const KEEPS = [["scripts/Kept.jsx", "openAddToProject"], ["scripts/Kept.jsx", "partsPanel"], ["scripts/NewProject.jsx", "_helloNext"]];

/**
 * The faults of the changes of what the project keeps: in each of `KEEPS` every call of `Parts.add`, `Parts.keep`, `Parts.remove`,
 * `Settings.addCategory`, `Start.keep` or `Start.base` stands inside `app.attempt(…)`, so that a refusal is shown and the view told, and no
 * line writes into the wallet's own `parts`, `categories`, `house` or `mortgage`.
 */
function keepWrites(texts, keeps = KEEPS) {
  return keeps.flatMap(([file, name]) => {
    const code = scan(declText(texts[file] ?? "", name)).code;
    if(!code) return [`${file}: ${name} is not there`];
    const spans = [...code.matchAll(/\bapp\.attempt\(/g)].map(m => [m.index, m.index + m[0].length + inside(code, m.index + m[0].length - 1).length]);
    const wrong = [...code.matchAll(/\b(?:Parts\.(?:add|keep|remove)|Settings\.addCategory|Start\.(?:keep|base))\(/g)]
      .filter(m => !spans.some(([from, to]) => m.index > from && m.index < to)).map(m => `${file}: ${name} calls ${m[0].slice(0, -1)} outside app.attempt`);
    if(/\bdata\.(?:parts|categories|house|mortgage)\b(?:\.[\w$]+)*\s*=(?!=)/.test(code)) wrong.push(`${file}: ${name} writes into the wallet itself`);
    return wrong;
  });
}

/**
 * The faults of how the ticks of the first step are matched to the wallet, in the text of `NewProject.jsx`: `_syncTicks` is the one
 * function which does it (it reads the wallet's categories and parts, compares them with what `_newSeen` held and stores them there), each
 * other function which reads `_newKept` or `_newParts` calls it before its first such read, so that no draw and no "Next" works from ticks
 * the wallet has left behind (a kind or a part brought in by the plus, or changed in the settings), and nothing but `_syncTicks` sets
 * `_newSeen` to anything but null.
 */
function tickSync(text) {
  const sync = scan(declText(text, "_syncTicks")).code;
  if(!sync) return ["_syncTicks is not there"];
  const wrong = [];
  if(!/\bObject\.keys\(\w+\.categories\)/.test(sync) || !/\bParts\.list\(/.test(sync)) wrong.push("_syncTicks does not read the categories and the parts of the wallet");
  if(!/\b_newSeen\s*\?\?/.test(sync)) wrong.push("_syncTicks does not compare the wallet with what it was when the ticks were last matched to it (_newSeen)");
  if(!/\b_newSeen\s*=(?!=)/.test(sync)) wrong.push("_syncTicks does not keep what the wallet is for the next time (_newSeen)");
  for(const [, a, b] of text.matchAll(/^(?:(?:async\s+)?function\s+(\w+)|const\s+(\w+)\s*=)/gm)) {
    const name = a || b;
    if(name === "_syncTicks") continue;
    const code = scan(declText(text, name)).code;
    const read = /\b_new(?:Kept|Parts)\b(?!\s*=(?!=))/.exec(code), call = code.indexOf("_syncTicks(");
    if(read && (call < 0 || call > read.index)) wrong.push(`${name} reads ${read[0]} before it matches the ticks to the wallet with _syncTicks`);
    if(/\b_newSeen\s*=(?!=)(?!\s*null\b)/.test(code)) wrong.push(`${name} sets _newSeen to something but null: _syncTicks keeps it`);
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
check("the rail puts a part's tab in only by asking Parts.kept, and the steps of a new project do the same for the accounts, the emergency fund and the loan, while there is no step of the budget", partViews(viewTexts["scripts/App.jsx"], viewTexts["scripts/NewProject.jsx"]));
check("the steps of the parts are put together of the panels of their tabs: the accounts, the emergency fund's panels and the loan's, with the income through the budget panel, none a table or a panel of its own", stepPanels(viewTexts["scripts/NewProject.jsx"]));
check("what a view shows of a part, in the rail, the steps, the dashboard, the calculator and the transactions, is shown only where Parts.kept says the project keeps it", partGuards(viewTexts));
check("the budget's fields are linked to their parts by the one table of Basics.jsx, and the budget panel shows a field only where the project keeps its part", budgetParts(viewTexts));
check("the accounts are offered the roles of Cash.roles and shown by the one table of Accounts.jsx, of one part each: no view reads Cash.ROLES or what a role needs, or writes a list of roles or a table of the accounts of its own", accountTables(viewTexts));
check("the form of a new account offers the roles of its part, from Cash.roles(data, part), filters none itself and has no list of its own, while the table of the accounts offers every role the project can give; the cash view and the step of the accounts give their part", accountForms(viewTexts));
check("the unit of a metal is chosen from the units its list gives it, named by their own keys, with the line of the gram for a unit which is not the ounce, the note under the table of a category which has a list, and no unit or number of grams in an ounce written in any view", unitChoice(viewTexts));
check("the form of a new instrument has the field of the unit only for a category which has a unit, the metals from the logic's list and no field of the symbol, its line under the ticker is the logic's, and the tables show the unit only for such a category", instrumentForms(viewTexts));
check("the form of a new bond lists the types of the logic, as it labels them, asks the fields the type asks for and writes the line of the nominal from the logic only for a type which has one, has no amount and whole units, adds through app.attempt, writes no type of its own, and the page has a position for .content so that a box ticked low on a long tab does not move it", bondForm(viewTexts, readFileSync(path.join(APP, "styles", "app.css"), "utf8")));
check("the table of the instruments takes the categories it may move an instrument to as one argument which only the folded table of the bonds' tab is given, offers their buckets after its own with the category of each, and what it says of a move is the save's, not a comparison of its own", instrumentMove({ ...viewTexts }));
check("the step of a category opens with the one button of the price window, which only the table of extras leaves out, for the bonds; the last step keeps the project in one place and says what the prices lack from the numbers of Start.contents; the bar of the download to make is left out over the steps by the state of the app", stepPrices(viewTexts));
check("the plus asks the logic what the project lacks, writes no table of ids of its own, stands behind a spacer after the views and has its tooltip", plusOffers(viewTexts["scripts/App.jsx"], viewTexts["scripts/Kept.jsx"]));
check("every change of what the project keeps, by the plus, by the settings and by the first step, goes through the logic inside app.attempt and writes nothing into the wallet itself", keepWrites(viewTexts));
check("the ticks of the first step are matched to the wallet by one function, which each draw and the Next of the step ask before they read a tick, so what the plus or the settings change is not undone", tickSync(viewTexts["scripts/NewProject.jsx"]));
// where a view meets a RuleError itself: the others show a refusal through app.attempt, and a view which catches and
// shows one its own way is not held to the colour and the words of the rest
const CATCHES = {
  "scripts/App.jsx": "attempt: the one place which catches a refusal of a change and shows it",
  "scripts/Loan.jsx": "two refusals written into the page and not shown as a message: a loan which has no schedule, and the preview of a prepayment",
  "scripts/Widgets.jsx": "problemText: the words of a failure with a file (a sealed one, a browser which cannot), which no change of the wallet goes through",
  "scripts/Password.jsx": "the calls of Crypt are asynchronous and `app.attempt` is not: a refusal is written in the window, beside the field it belongs to",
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
const goodRail = `function _appViews(app) {\n  const kept = (id, view) => Parts.kept(data, id) ? [view] : [];\n  return [...kept("cash", { key: "cash" }), ...kept("emergency", { key: "emergency" }), ...kept("loan", { key: "mortgage" })];\n}\n`;
const goodSteps = `const _newSteps = (data) => ["hello",\n  ...(Parts.kept(data, "cash") ? ["accounts"] : []), ...(Parts.kept(data, "emergency") ? ["emergency"] : []),\n  ...(Parts.kept(data, "loan") ? ["loan"] : []), "done"];\n`;
ok("the search for a part's view finds a tab put in with no question, a question which is no Parts.kept, a step of a part with no question, a step of the budget, and spares the right ones",
  !partViews(goodRail, goodSteps).length
  && partViews(goodRail.replace('...kept("loan", { key: "mortgage" })', '{ key: "mortgage" }'), goodSteps).length === 1
  && partViews(goodRail.replace('...kept("emergency", { key: "emergency" })', '{ key: "emergency" }'), goodSteps).length === 1
  && partViews(goodRail.replace('...kept("cash", { key: "cash" })', '{ key: "cash" }'), goodSteps).length === 1
  && partViews(goodRail.replace("Parts.kept(data, id) ? [view] : []", "[view]"), goodSteps).length === 1
  && partViews(goodRail, goodSteps.replace('...(Parts.kept(data, "loan") ? ["loan"] : [])', '"loan"')).length === 1
  && partViews(goodRail, goodSteps.replace('...(Parts.kept(data, "emergency") ? ["emergency"] : [])', '"emergency"')).length === 1
  && partViews(goodRail, goodSteps.replace('...(Parts.kept(data, "cash") ? ["accounts"] : [])', '"accounts"')).length === 1
  && partViews(goodRail, goodSteps.replace('"hello",', '"hello", "budget",')).length === 1
  && partViews(goodRail, goodSteps + "function _budgetStep(app) {\n  return 1;\n}\n").length === 1
  && partViews(goodRail, goodSteps.replace('"done"', '"end"')).length === 1 && partViews("", "").length >= 5);
const goodStepBodies = `function _accountsStep(app) {\n  return <stack>{accountsPanel(app, "cash")}{addAccountPanel(app, "cash", true)}</stack>;\n}\n\n`
  + `function _emergencyStep(app) {\n  return <stack>{emergencyPanels(app, true)}</stack>;\n}\n\n`
  + `function _loanStep(app) {\n  return <stack>{budgetPanel(app, settingsFields(app), ["income"], "t")}{loanPanels(app)}</stack>;\n}\n`;
ok("the search for the steps of the parts finds a step without its panels, one with a table or a panel of its own, an income without the budget panel, and one which is not there, and spares the right ones",
  !stepPanels(goodStepBodies).length
  && stepPanels(goodStepBodies.replace('accountsPanel(app, "cash")', "1")).length === 1 && stepPanels(goodStepBodies.replace('accountsPanel(app, "cash")', 'accountsPanel(app, "emergency")')).length === 1
  && stepPanels(goodStepBodies.replace('addAccountPanel(app, "cash", true)', "")).length === 1
  && stepPanels(goodStepBodies.replace('addAccountPanel(app, "cash", true)', 'addAccountPanel(app, "emergency", true)')).length === 1
  && stepPanels(goodStepBodies.replace("emergencyPanels(app, true)", "<EditGrid rows={data.cash} />")).length === 2
  && stepPanels(goodStepBodies.replace("emergencyPanels(app, true)", "emergencyPanels(app, true)<Panel>x</Panel>")).length === 1
  && stepPanels(goodStepBodies.replace('["income"]', '["expenses"]')).length === 1 && stepPanels(goodStepBodies.replace("{loanPanels(app)}", "")).length === 1
  && stepPanels("").length === 3);
const goodGuards = { "a.jsx": "function _a(app) {\n  return Parts.kept(app.data, \"cash\") ? 1 : 0;\n}\n\nconst B = (app) => {\n  const loan = Parts.kept(data, \"loan\");\n  return loan;\n};\n" };
ok("the search for what a view shows of a part finds a place which does not ask Parts.kept, one which asks for the other part, and one which is not there, and spares the places which ask",
  !partGuards(goodGuards, [["a.jsx", "_a", "cash"], ["a.jsx", "B", "loan"]]).length
  && partGuards(goodGuards, [["a.jsx", "_a", "loan"]]).length === 1 && partGuards({ "a.jsx": "function _a(app) {\n  return 1;\n}\n" }, [["a.jsx", "_a", "cash"]]).length === 1
  && partGuards(goodGuards, [["a.jsx", "_missing", "cash"], ["b.jsx", "_a", "cash"]]).length === 2
  && partGuards(viewTexts, PART_GUARDS.map(([file, name]) => [file, name, "garden"])).length === PART_GUARDS.length
  && ["emergency", "cash", "loan"].every(part => PART_GUARDS.some(([, , asked]) => asked === part)));
const goodBasics = { "scripts/Basics.jsx": "const _BUDGET = [\n" + BUDGET_PARTS.map(([name, part]) => `  { name: "${name}", key: "k", label: "l", part: ${part === null ? "null" : `"${part}"`} },`).join("\n")
  + "\n];\n\nfunction budgetPanel(app, f, only = null) {\n  const rows = _BUDGET.filter(({ name, part }) => (!only || only.includes(name)) && (part === null || Parts.kept(data, part)));\n  return rows;\n}\n" };
const basicsWith = (from, to) => budgetParts({ "scripts/Basics.jsx": goodBasics["scripts/Basics.jsx"].replace(from, to) }).length;
ok("the search for the budget's fields and parts finds a field linked to another part or to none, a table which is not there, a panel which does not ask Parts.kept of each field's part, and a table of fields of its own, and spares the right one",
  !budgetParts(goodBasics).length
  && basicsWith('name: "income", key: "k", label: "l", part: "loan"', 'name: "income", key: "k", label: "l", part: "emergency"') === 1
  && basicsWith('name: "expenses", key: "k", label: "l", part: "emergency"', 'name: "expenses", key: "k", label: "l", part: null') === 1
  && basicsWith('name: "stale", key: "k", label: "l", part: null', 'name: "stale", key: "k", label: "l", part: "loan"') === 1
  && basicsWith("part === null || Parts.kept(data, part)", "part === null") === 1
  && basicsWith("(!only || only.includes(name)) && (part === null || Parts.kept(data, part))", "only ? only.includes(name) : part === null || Parts.kept(data, part)") === 1
  && budgetParts({ "scripts/Basics.jsx": "" }).length === 1
  && budgetParts({ ...goodBasics, "x.jsx": "function budgetPanel(app) {\n  return app.data.settings.net_income;\n}\n" }).length === 1);
const goodAccountTexts = {
  "scripts/Accounts.jsx": "const _roleOptions = (data, part = null) => Cash.roles(data, part).map(r => [r, 1]);\n\nfunction accountsPanel(app, part) {\n  return <EditGrid rows={data.cash.filter(c => Parts.inPart(c, part)).map(c => c)} columns={[]} />;\n}\n\nfunction moved(r) {\n  return Parts.roleNeeds[r.role];\n}\n",
  "scripts/Cash.jsx": "const CashView = (app) => <stack>{accountsPanel(app, \"cash\")}</stack>;\n",
  "scripts/Fund.jsx": "function emergencyPanels(app, open) {\n  return [accountsPanel(app, \"emergency\", \"t\"), addAccountPanel(app, \"emergency\", open)];\n}\n",
  "scripts/NewProject.jsx": "function _accountsStep(app) {\n  return <stack>{accountsPanel(app, \"cash\")}</stack>;\n}\n",
};
/** How many faults the rule finds in the made-up accounts' texts with `from` of `file` changed to `to`. */
const accountFaults = (file, from, to) => accountTables({ ...goodAccountTexts, [file]: goodAccountTexts[file].replace(from, to) }).length;
ok("the search for the accounts' tables and roles finds a view which reads Cash.ROLES or what a role needs, one with a list of roles or a table of the accounts of its own, a table of all the accounts, roles which are not Cash.roles's, a part's tab with the table of another part, and spares the right ones, a comment too",
  !accountTables(goodAccountTexts).length
  && accountFaults("scripts/Accounts.jsx", "Cash.roles(data, part)", "Cash.ROLES") === 2
  && accountFaults("scripts/Accounts.jsx", "data.cash.filter(c => Parts.inPart(c, part))", "data.cash") === 1
  && accountFaults("scripts/Cash.jsx", "{accountsPanel(app, \"cash\")}", "{accountsPanel(app, \"cash\")}<EditGrid rows={data.cash} />") === 1
  && accountFaults("scripts/Cash.jsx", "{accountsPanel(app, \"cash\")}", "{Parts.roleNeeds.other}{accountsPanel(app, \"cash\")}") === 1
  && accountFaults("scripts/Cash.jsx", "<stack>", "<stack>{[\"prepay\", \"home\"].map(r => r)}") === 1
  && accountFaults("scripts/Cash.jsx", "<stack>", "<stack>{Cash.ROLES.map(r => r)}") === 1
  && accountFaults("scripts/Cash.jsx", "accountsPanel(app, \"cash\")", "accountsPanel(app, \"emergency\")") === 1
  && accountFaults("scripts/NewProject.jsx", "accountsPanel(app, \"cash\")", "accountsPanel(app)") === 1
  && accountFaults("scripts/Fund.jsx", "accountsPanel(app, \"emergency\", \"t\")", "accountsPanel(app, \"cash\", \"t\")") === 1
  && accountFaults("scripts/Fund.jsx", "addAccountPanel(app, \"emergency\", open)", "addAccountPanel(app, open)") === 1
  && accountFaults("scripts/Fund.jsx", "addAccountPanel(app, \"emergency\", open)", "addAccountPanel(app, \"cash\", open)") === 1
  && accountFaults("scripts/Cash.jsx", "<stack>", "<stack>{/* Cash.ROLES, [\"prepay\", \"home\"] */}") === 0
  && accountTables({}).length >= 4);
const goodFormTexts = {
  "scripts/Accounts.jsx": "const _roleOptions = (data, part = null) => Cash.roles(data, part).map(r => [r, 1]);\n\nfunction accountsPanel(app, part) {\n  const roles = _roleOptions(data);\n  return roles;\n}\n\nfunction addAccountPanel(app, part, open = false) {\n  const roles = _roleOptions(data, part);\n  return roles.find(([r]) => r === \"other\");\n}\n",
  "scripts/Cash.jsx": "const CashView = (app) => <stack>{addAccountPanel(app, \"cash\")}</stack>;\n",
  "scripts/NewProject.jsx": "function _accountsStep(app) {\n  return <stack>{addAccountPanel(app, \"cash\", true)}</stack>;\n}\n",
};
/** How many faults the rule of the form finds in the made-up texts with `from` of `file` changed to `to`. */
const formFaults = (file, from, to) => accountForms({ ...goodFormTexts, [file]: goodFormTexts[file].replace(from, to) }).length;
ok("the search for the form of a new account finds a form which takes no part, roles which are not those of its part, a form which filters the roles itself, a table which offers the roles of its part only, and a caller which gives another part or none, and spares the right ones",
  !accountForms(goodFormTexts).length
  && formFaults("scripts/Accounts.jsx", "function addAccountPanel(app, part, open = false)", "function addAccountPanel(app, open = false)") === 1
  && formFaults("scripts/Accounts.jsx", "Cash.roles(data, part)", "Cash.roles(data)") === 1
  && formFaults("scripts/Accounts.jsx", "const roles = _roleOptions(data, part);", "const roles = _roleOptions(data);") === 1
  && formFaults("scripts/Accounts.jsx", "return roles.find", "return roles.filter(([r]) => r !== \"emergency\").find") === 1
  && formFaults("scripts/Accounts.jsx", "const roles = _roleOptions(data);\n  return roles;", "const roles = _roleOptions(data, part);\n  return roles;") === 1
  && formFaults("scripts/Cash.jsx", "addAccountPanel(app, \"cash\")", "addAccountPanel(app, \"emergency\")") === 1
  && formFaults("scripts/Cash.jsx", "addAccountPanel(app, \"cash\")", "addAccountPanel(app)") === 1
  && formFaults("scripts/NewProject.jsx", "addAccountPanel(app, \"cash\", true)", "addAccountPanel(app, \"emergency\", true)") === 1
  && formFaults("scripts/NewProject.jsx", "addAccountPanel(app, \"cash\", true)", "addAccountPanel(app, true)") === 1
  && accountForms({}).length >= 5);
const goodInstrumentTexts = {
  "scripts/Instruments.jsx": "function instrumentTable(app, categories) {\n  const withUnit = categories.some(c => Categories.hasUnit(c));\n  return columns = [...(withUnit ? [{ key: \"unit\", label: 1 }] : []), { key: \"price\" }];\n}\n",
  "scripts/Buy.jsx": "function _manualChoice(b) {\n  const unit = b.categories.some(c => Categories.hasUnit(c)) ? <Input /> : null;\n  return unit;\n}\n\n"
    + "function buyPanel(app, categories, mode = \"bought\") {\n  const b = { list: categories.length === 1 ? Categories.metalList(categories[0]) : [], mode };\n  return b;\n}\n",
  "scripts/Search.jsx": "function quoteLabel(app, symbol) {\n  const parts = Listings.parts(symbol);\n  return parts ? `${parts.code} · ${parts.ending}` : \"\";\n}\n",
  "scripts/Holdings.jsx": "function holdingsPanel(app, category) {\n  const withUnit = Categories.hasUnit(category);\n  return [...(withUnit ? [{ key: \"unit\" }] : []), quoteColumn(app, category)];\n}\n",
  "scripts/Widgets.jsx": "// the net worth (gold, purple) and the metal_gold of a comment, XAU too\nconst W = 1;\n",
};
/** How many faults the rule of the form of a paper finds in the made-up texts with `from` of `file` changed to `to`. */
const instrumentFaults = (file, from, to) => instrumentForms({ ...goodInstrumentTexts, [file]: goodInstrumentTexts[file].replace(from, to) }).length;
ok("the search for the form of a paper and its tables finds a unit column which is always there, a unit which is not asked of the category, a field of the symbol, a quote worked out in the view, metals taken from the form's own list or written in any view, and spares the right ones and a comment",
  !instrumentForms(goodInstrumentTexts).length
  && instrumentFaults("scripts/Instruments.jsx", "...(withUnit ? [{ key: \"unit\", label: 1 }] : [])", "{ key: \"unit\", label: 1 }") === 1
  && instrumentFaults("scripts/Holdings.jsx", "...(withUnit ? [{ key: \"unit\" }] : [])", "{ key: \"unit\" }") === 1
  && instrumentFaults("scripts/Holdings.jsx", "Categories.hasUnit(category)", "true") === 1
  && instrumentFaults("scripts/Instruments.jsx", "const withUnit = categories.some(c => Categories.hasUnit(c))", "const withUnit = true") === 1
  && instrumentFaults("scripts/Buy.jsx", "const unit = b.categories.some(c => Categories.hasUnit(c)) ? <Input /> : null", "const unit = <Input />") === 1
  && instrumentFaults("scripts/Buy.jsx", "Categories.metalList(categories[0])", "[{ ticker: \"X\" }]") === 1
  && instrumentFaults("scripts/Buy.jsx", "const b = { list:", "const b = { symbol: <Input />, list:") === 1
  && instrumentFaults("scripts/Buy.jsx", "const b = { list:", "const f = { price_symbol: <Input /> }, b = { list:") === 1
  && instrumentFaults("scripts/Buy.jsx", "const b = { list:", "const t = T(\"col_price_symbol\"), b = { list:") === 1
  && instrumentFaults("scripts/Search.jsx", "Listings.parts(symbol)", "symbol") === 1
  && instrumentFaults("scripts/Search.jsx", "Listings.parts(symbol)", "Listings.parts(symbol.toUpperCase())") === 1
  && instrumentFaults("scripts/Search.jsx", "const parts = Listings.parts(symbol);", "const parts = Listings.parts(symbol) || { code: symbol.split(\":\").pop() };") === 1
  && instrumentFaults("scripts/Search.jsx", "const parts = Listings.parts(symbol);", "const parts = Listings.parts(symbol) || (symbol.endsWith(\".US\") ? 1 : 0);") === 1
  && instrumentFaults("scripts/Holdings.jsx", "return [", "const gold = \"XAU\";\n  return [") === 1
  && instrumentFaults("scripts/Holdings.jsx", "return [", "const metals = [\"GOLD\", \"SILVER\"];\n  return [") === 1
  && instrumentFaults("scripts/Buy.jsx", "const b =", "const names = [\"metal_gold\"], b =") === 1
  && instrumentForms({}).length >= 6);
const goodUnitTexts = {
  "scripts/Buy.jsx": "function _metalChoice(b) {\n  b.units.replaceChildren(...options(m.units.map(u => [u.unit, Texts.tr(data, u.name)])));\n  return formRow(T(\"a\"), b.metal, b.units);\n}\n\n"
    + "function _gramNote(b) {\n  const m = b.paper?.kind === \"metal\" ? b.list.find(x => x.ticker === b.paper.ticker) : null;\n  const per = m && m.units.find(u => u.unit === b.paper.unit)?.in_ounce;\n"
    + "  return m && per !== undefined && per !== 1 ? formNote(<small tone=\"note\">{b.T(\"buy_gram_note\")}</small>) : null;\n}\n\n"
    + "function _whatRows(b) {\n  if(b.list.length) return [_metalChoice(b), formNote(1)];\n  return [];\n}\n",
  "scripts/Holdings.jsx": "function holdingsPanel(app, category) {\n  return <stack>{Categories.metalList(category).length ? <small tone=\"note\">{T(\"metal_unit_help\")}</small> : null}</stack>;\n}\n",
  "scripts/Widgets.jsx": "// the gram (\"g\") of a comment, 31.1034768 of an ounce, and a note (gram)\nconst W = 1;\n",
};
/** How many faults the rule of the unit choice finds in the made-up texts with `from` of `file` changed to `to`. */
const unitFaults = (file, from, to) => unitChoice({ ...goodUnitTexts, [file]: goodUnitTexts[file].replace(from, to) }).length;
ok("the search for the choice of the unit of a metal finds units of the view's own, a number of grams in an ounce written in a view, units not of the metal chosen, the choice for another than a metal of the list or where there are none, a line of the gram for the ounce or for any, a number read in a second place, a note under every table, and spares the right ones and a comment",
  !unitChoice(goodUnitTexts).length
  && unitFaults("scripts/Buy.jsx", "m.units.map(u => [u.unit,", "[[\"oz\", 1], [\"g\", 2]].map(u => [u[0],") === 2
  && unitFaults("scripts/Buy.jsx", "m.units.map(u => [u.unit, Texts.tr(data, u.name)])", "m.units.map(u => [u.unit, u.unit])") === 1
  && unitFaults("scripts/Buy.jsx", "m.units.find(u => u.unit === b.paper.unit)?.in_ounce", "b.paper.unit === 1 ? 31.1035 : 1") === 2
  && unitFaults("scripts/Buy.jsx", "m.units.find(u => u.unit === b.paper.unit)?.in_ounce", "b.paper.unit === \"g\" ? 31.1034768 : 1") === 2
  && unitFaults("scripts/Buy.jsx", "if(b.list.length) return", "if(true) return") === 1
  && unitFaults("scripts/Buy.jsx", "b.paper?.kind === \"metal\" ? b.list.find(", "true ? b.list.find(") === 1
  && unitFaults("scripts/Buy.jsx", "m && per !== undefined && per !== 1 ?", "m ?") === 1
  && unitFaults("scripts/Buy.jsx", "m && per !== undefined && per !== 1 ?", "per !== undefined && per !== 1 ?") === 1
  && unitFaults("scripts/Buy.jsx", "m && per !== undefined && per !== 1 ?", "m && b.paper.unit === \"g\" ?") === 2
  && unitFaults("scripts/Buy.jsx", "  return m && per", "  const x = m.in_ounce;\n  return m && per") === 1
  && unitFaults("scripts/Holdings.jsx", "Categories.metalList(category).length ?", "true ?") === 1
  && unitFaults("scripts/Holdings.jsx", "<stack>", "<stack>{x.in_ounce}") === 1
  && unitFaults("scripts/Widgets.jsx", "const W = 1;", "const W = 1.5, X = 0.0321507, Y = \"kg\";") === 1
  && unitChoice({}).length >= 6);
const goodBondTexts = {
  "scripts/Bonds.jsx": "const _typeLabel = (app, type) => type.label ? app.T(type.label, { name: app.T(type.name) }) : app.T(type.name);\n\n"
    + "function _bondRows(app, f, type, several) {\n  const rows = {\n    units: [formRow(T(\"col_units\"), f.units), type.nominal ? formNote(<small tone=\"note\">{T(\"bond_units_nominal\", { nominal: type.nominal })}</small>) : null],\n  };\n  return type.fields.flatMap(field => rows[field]).filter(Boolean);\n}\n\n"
    + "function addBondPanel(app, category, open = false) {\n  const types = Bonds.types();\n  const f = {\n    type: <Select value={types[0].id}>{options(types.map(t => [t.id, _typeLabel(app, t)]))}</Select>,\n    units: <NumberInput value={null} min=\"1\" step=\"1\" />,\n  };\n"
    + "  const go = () => { app.attempt(() => { made = type.group === \"polish\" ? Bonds.add(data, { kind: type.id, ...own })\n    : Bonds.addGeneric(data, { type: type.id, ...own }); }); };\n  return f;\n}\n\n"
    + "function bondTable(app) {\n  return [{ key: \"units\", label: 1, type: (row) => row.fixed ? \"readonly\" : \"number\", min: 0, step: \"1\", width: \"4.5rem\" }];\n}\n",
  "scripts/Other.jsx": "// a bond of a series (EDO), as the Series says; \"government\" in a comment\nconst Other = () => <b>{T(\"bond_units\")}</b>;\n",
};
const goodContentCss = "/* a comment .content { position: static; } */\n.view-title { margin: 0; }\n.content { position: relative; }\n";
/** How many faults the rule of the form of a bond finds in the made-up texts with `from` of `file` changed to `to`, and in the style `css`. */
const bondFaults = (file, from, to, css = goodContentCss) => bondForm({ ...goodBondTexts, [file]: goodBondTexts[file].replace(from, to) }, css).length;
ok("the search for the form of a new bond finds types of the view's own, a list which is not the logic's or not labelled as it says, rows which are not the fields of the type, a line of the nominal for every type or with a number typed, a field of an amount, units which are not whole in the form or the table, a bond added outside app.attempt or by one function only, a type or its text written in a view, and a .content with no position, and spares the right ones and a comment",
  !bondForm(goodBondTexts, goodContentCss).length
  && bondFaults("scripts/Bonds.jsx", "const types = Bonds.types();", "const types = [{ id: \"x\", name: \"bond_kind_x\" }];") === 2
  && bondFaults("scripts/Bonds.jsx", "const types = Bonds.types();", "const types = Bonds.types().reverse();") === 1
  && bondFaults("scripts/Bonds.jsx", "options(types.map(t => [t.id, _typeLabel(app, t)]))", "options(types.map(t => [t.id, app.T(t.name)]))") === 1
  && bondFaults("scripts/Bonds.jsx", "options(types.map(t => [t.id, _typeLabel(app, t)]))", "options(types.filter(t => t.group === \"polish\").map(t => [t.id, _typeLabel(app, t)]))") === 1
  && bondFaults("scripts/Bonds.jsx", "type.label ? app.T(type.label, { name: app.T(type.name) }) : app.T(type.name)", "app.T(type.name)") === 1
  && bondFaults("scripts/Bonds.jsx", "return type.fields.flatMap(field => rows[field]).filter(Boolean);", "return Object.values(rows).flat().filter(Boolean);") === 1
  && bondFaults("scripts/Bonds.jsx", ".filter(Boolean);\n}\n\nfunction addBondPanel", ";\n}\n\nfunction addBondPanel") === 1
  && bondFaults("scripts/Bonds.jsx", "type.nominal ? formNote(", "true ? formNote(") === 1
  && bondFaults("scripts/Bonds.jsx", "{ nominal: type.nominal }", "{ nominal: 100 }") === 1
  && bondFaults("scripts/Bonds.jsx", "{ nominal: type.nominal }", "{ nominal: Series.NOMINAL }") === 0
  && bondFaults("scripts/Bonds.jsx", "{ nominal: type.nominal }", "{ nominal: 100 * 1 }") === 1
  && bondFaults("scripts/Bonds.jsx", "  const rows = {\n", "  const rows = {\n    amount: [formRow(T(\"field_bond_amount\"), f.amount)],\n") === 1
  && bondFaults("scripts/Bonds.jsx", "    units: <NumberInput", "    amount: <NumberInput value={null} />,\n    units: <NumberInput") === 1
  && bondFaults("scripts/Bonds.jsx", "min=\"1\" step=\"1\"", "min=\"0\" step=\"any\"") === 1
  && bondFaults("scripts/Bonds.jsx", "min=\"1\" step=\"1\"", "min=\"1\"") === 1
  && bondFaults("scripts/Bonds.jsx", "min: 0, step: \"1\"", "min: 0, step: \"any\"") === 1
  && bondFaults("scripts/Bonds.jsx", "min: 0, step: \"1\", ", "min: 0, ") === 1
  && bondFaults("scripts/Bonds.jsx", "app.attempt(() => { made = ", "(() => { made = ") === 1
  && bondFaults("scripts/Bonds.jsx", "Bonds.addGeneric(data, { type: type.id, ...own })", "Bonds.add(data, { kind: type.id, ...own })") === 1
  && bondFaults("scripts/Bonds.jsx", "Bonds.add(data, { kind: type.id, ...own })", "Bonds.addGeneric(data, { type: type.id, ...own })") === 1
  && bondFaults("scripts/Other.jsx", "const Other = () =>", "const kinds = [\"EDO\", \"COI\"];\nconst Other = () =>") === 1
  && bondFaults("scripts/Other.jsx", "const Other = () =>", "const kinds = { government: T(\"bond_type_government\") };\nconst Other = () =>") === 1
  && bondFaults("scripts/Other.jsx", "const Other = () =>", "const kind = \"municipal\";\nconst Other = () =>") === 1
  && bondFaults("scripts/Other.jsx", "T(\"bond_units\")", "T(\"bond_kind_edo\")") === 1
  && bondFaults("scripts/Other.jsx", "// a bond", "// a bond (\"EDO\", bond_kind_edo)") === 0
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".content { position: relative; }") === 0
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".view-title { margin: 0; }\n") === 1
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".content { position: static; }") === 1
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".content { overflow: auto; }") === 1
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".contents { position: relative; }") === 1
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".content .x { position: relative; }") === 1
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", "/* .content { position: relative; } */") === 1
  && bondFaults("scripts/Bonds.jsx", "units: <NumberInput", "units: <NumberInput", ".content { position: relative; }\n.x { }\n.content { color: red; }") === 0
  && bondForm({}, goodContentCss).length >= 8 && bondForm({}, "").length >= 9);
const goodMoveTexts = {
  "scripts/Instruments.jsx": "function instrumentChange(app, make, message) {\n  const { data, T } = app;\n  const { buckets, cleared = [], moved = [] } = done;\n  app.commit([message, buckets.length ? 1 : null,\n    ...moved.map(m => T(\"flash_instrument_moved\", { name: m.name, category: Texts.categoryLabel(data, m.category) })),\n    cleared.length ? 2 : null].filter(Boolean));\n}\n\n"
    + "function bucketOptions(app, categories, more = []) {\n  const { data } = app;\n  const all = [...categories, ...more.filter(c => !categories.includes(c) && Buckets.of(data, c).length)];\n  const several = all.length > 1;\n  return all.flatMap(c => Buckets.of(data, c)).map(b => [b, several ? `${b} (${Texts.categoryLabel(data, data.buckets[b].category)})` : b]);\n}\n\n"
    + "function instrumentTable(app, categories, only = () => true, moveTo = []) {\n  const bucketNames = categories.flatMap(c => Buckets.of(data, c));\n  return [{ key: \"bucket\", options: bucketOptions(app, categories, moveTo) }];\n}\n",
  "scripts/Buy.jsx": "function _buyFields(b) {\n  Object.assign(b, { bucket: <Select>{options(bucketOptions(app, b.categories))}</Select> });\n}\n",
  "scripts/Category.jsx": "function _bondsTab(app, category) {\n  const shares = \"equities\";\n  return [buyPanel(app, [category]), instrumentTable(app, [category], (p) => p.kind === null, [shares])];\n}\n",
  "scripts/Market.jsx": "const MarketView = (app) => <stack>{buyPanel(app, [\"equities\"])}{instrumentTable(app, [\"equities\"])}</stack>;\n",
  "scripts/NewProject.jsx": "const steps = { equities: { panels: (app, category) => [buyPanel(app, [category], \"held\"), instrumentTable(app, [category]), openingPanel(app, category)] } };\n",
};
/** How many faults the rule of the move finds in the made-up texts with `from` of `file` changed to `to`. */
const moveFaults = (file, from, to) => instrumentMove({ ...goodMoveTexts, [file]: goodMoveTexts[file].replace(from, to) }).length;
ok("the search for the move of an instrument finds a table which does not take moveTo, one with a list of buckets or a category of its own, a column which does not ask the one function or a function which does not say the category of each bucket or does not offer them after the others, a form or a table of another view given the categories to move to, a message which compares lists itself or does not read the result, and spares the right ones",
  !instrumentMove(goodMoveTexts).length
  && moveFaults("scripts/Instruments.jsx", "only = () => true, moveTo = []", "only = () => true") >= 1
  && moveFaults("scripts/Instruments.jsx", "options: bucketOptions(app, categories, moveTo)", "options: bucketOptions(app, categories)") >= 1
  && moveFaults("scripts/Instruments.jsx", "options: bucketOptions(app, categories, moveTo)", "options: bucketOptions(app, categories, [\"equities\"])") >= 1
  && moveFaults("scripts/Instruments.jsx", "options: bucketOptions(app, categories, moveTo)", "options: [...bucketOptions(app, categories), ...moveTo.flatMap(c => Buckets.of(data, c))]") >= 1
  && moveFaults("scripts/Instruments.jsx", "const bucketNames", "const here = [\"equities\"], bucketNames") >= 1
  && moveFaults("scripts/Instruments.jsx", "const several = all.length > 1;", "const several = categories.length > 1;") === 1
  && moveFaults("scripts/Instruments.jsx", "Texts.categoryLabel(data, data.buckets[b].category)", "data.buckets[b].category") === 1
  && moveFaults("scripts/Instruments.jsx", "more.filter(c => !categories.includes(c) && Buckets.of(data, c).length)", "more") === 1
  && moveFaults("scripts/Instruments.jsx", "const all = [...categories, ...more.filter", "const all = [...more, ...categories].filter(() => true || more.filter") >= 1
  && moveFaults("scripts/Buy.jsx", "bucketOptions(app, b.categories)", "bucketOptions(app, b.categories, moveTo)") >= 1
  && moveFaults("scripts/Buy.jsx", "bucketOptions(app, b.categories)", "bucketOptions(app, b.categories, [\"equities\"])") >= 1
  && moveFaults("scripts/Instruments.jsx", "moved = [] } = done;", "} = done;") >= 1
  && moveFaults("scripts/Instruments.jsx", "...moved.map(m =>", "...[].map(m =>") >= 1
  && moveFaults("scripts/Instruments.jsx", "category: Texts.categoryLabel(data, m.category)", "category: m.category") >= 1
  && moveFaults("scripts/Instruments.jsx", "  const { data, T } = app;\n  const { buckets", "  const { data, T } = app;\n  const was = Valuation.positions(data);\n  const { buckets") === 1
  && moveFaults("scripts/Instruments.jsx", "cleared.length ? 2 : null", "data.assets.length ? 2 : null") === 1
  && moveFaults("scripts/Category.jsx", "[shares])]", "[shares], 3)]") >= 1
  && moveFaults("scripts/Category.jsx", "(p) => p.kind === null, [shares])", "(p) => p.kind === null)") >= 1
  && moveFaults("scripts/Category.jsx", "[shares])]", "shares)]") >= 1
  && moveFaults("scripts/Category.jsx", "buyPanel(app, [category])", "buyPanel(app, [category], shares)") >= 1
  && moveFaults("scripts/Market.jsx", "instrumentTable(app, [\"equities\"])", "instrumentTable(app, [\"equities\"], undefined, [\"bonds\"])") === 1
  && moveFaults("scripts/NewProject.jsx", "instrumentTable(app, [category])", "instrumentTable(app, [category], undefined, [\"bonds\"])") === 1
  && instrumentMove({}).length >= 5);
const goodStepTexts = {
  "scripts/NewProject.jsx": [
    "const _STEP_EXTRAS = {",
    "  equities: {",
    "    panels: (app, category) => [buyPanel(app, [category], \"held\")],",
    "  },",
    "  bonds: { panels: (app, category) => [addBondPanel(app, category, true)], help: \"new_bonds_help\", prices: false },",
    "};",
    "",
    "function _categoryStep(app, category) {",
    "  const extra = Object.hasOwn(_STEP_EXTRAS, category) ? _STEP_EXTRAS[category] : {};",
    "  return (",
    "    <stack gap=\"md\">",
    "      {extra.prices === false ? null : pricesButton(app, category)}",
    "      <small tone=\"note\">{app.T(\"new_category_help\")}</small>",
    "    </stack>",
    "  );",
    "}",
    "",
    "function _pricesPanel(app, prices) {",
    "  if(!prices.missing && !prices.askable) return null;",
    "  return <Panel>{prices.missing ? <span>{app.T(\"new_prices_missing\", { count: prices.missing })}</span> : null}{prices.askable ? pricesButton(app, prices.first) : null}</Panel>;",
    "}",
    "",
    "const _keepPanel = (app) => (",
    "  <Panel>",
    "    <Button onClick={() => saveProjectAs(app)}>{app.T(\"btn_save_as_file\")}</Button>",
    "    <Button onClick={() => downloadProject(app)}>{app.T(\"btn_download_copy\")}</Button>",
    "  </Panel>",
    ");",
    "",
    "function _doneStep(app) {",
    "  const held = Start.contents(app.data);",
    "  return <stack>{held.categories.length ? <Table /> : null}{_pricesPanel(app, held.prices)}{_keepPanel(app)}</stack>;",
    "}",
    "",
  ].join("\n"),
  "scripts/App.jsx": [
    "const _STEPS_VIEW = \"new\";",
    "",
    "function _fileBanner(app, st) {",
    "  if(st.status === \"conflict\") return null;",
    "  const inSteps = st.source.kind === \"new\" && _appView === _STEPS_VIEW;",
    "  if(st.status === \"dirty\" && !st.canSaveInPlace && !inSteps) {",
    "    return <Note level=\"warn\" title={T(\"banner_download_needed\")} />;",
    "  }",
    "  return null;",
    "}",
    "",
    "const App = () => {",
    "  function show(key) {",
    "    current = key;",
    "    _appView = key;",
    "    refresh();",
    "    if(Store.state().source.kind === \"new\") status.update(Store.state());",
    "  }",
    "};",
    "",
  ].join("\n"),
};
/** How many faults the rule of the prices in the steps finds in the made-up texts with `from` of `file` changed to `to`. */
const stepFaults = (file, from, to) => stepPrices({ ...goodStepTexts, [file]: goodStepTexts[file].replace(from, to) }).length;
const STEP_BUTTON = "{extra.prices === false ? null : pricesButton(app, category)}";
ok("the search for the prices in the steps finds a step with no button of the price window, one which has it for the bonds too, one whose button asks about another category, a button of its own, a category named in the step's function, the bonds' exception missing or made for another step, a second place which saves or downloads, a last step or a panel of the prices which counts itself or reads the wallet, a button which names its own category, a bar left out by a text or by no condition, another bar left out over the steps, and a view chosen which does not draw the bar again, and spares the right ones and the comments",
  !stepPrices(goodStepTexts).length
  && stepFaults("scripts/NewProject.jsx", STEP_BUTTON, "") >= 1
  && stepFaults("scripts/NewProject.jsx", STEP_BUTTON, "{pricesButton(app, category)}") >= 1
  && stepFaults("scripts/NewProject.jsx", "pricesButton(app, category)}\n", "pricesButton(app, \"equities\")}\n") >= 1
  && stepFaults("scripts/NewProject.jsx", STEP_BUTTON, "<Button icon=\"cloud_download\">{app.T(\"btn_prices\")}</Button>") >= 1
  && stepFaults("scripts/NewProject.jsx", STEP_BUTTON, "{category === \"bonds\" ? null : pricesButton(app, category)}") >= 1
  && stepFaults("scripts/NewProject.jsx", "  equities: {\n", "  equities: {\n    prices: false,\n") >= 1
  && stepFaults("scripts/NewProject.jsx", ", prices: false }", " }") >= 1
  && stepFaults("scripts/NewProject.jsx", ", prices: false }", ", prices: false, help: \"x\", prices: false }") >= 1
  && stepFaults("scripts/NewProject.jsx", "{_keepPanel(app)}", "{_keepPanel(app)}<Button onClick={() => saveProjectAs(app)} />") >= 1
  && stepFaults("scripts/NewProject.jsx", "{_keepPanel(app)}", "{_keepPanel(app)}{_keepPanel(app)}") >= 1
  && stepFaults("scripts/NewProject.jsx", "  if(!prices.missing", "  downloadProject(app);\n  if(!prices.missing") >= 1
  && stepFaults("scripts/NewProject.jsx", "  if(!prices.missing && !prices.askable) return null;", "  const n = Valuation.positions(app.data).filter(p => !p.price).length;\n  if(!n && !prices.askable) return null;") >= 1
  && stepFaults("scripts/NewProject.jsx", "const held = Start.contents(app.data);", "const held = { ...Start.contents(app.data), prices: { missing: app.data.assets.filter(a => !a.price).length, askable: 0, first: null } };") >= 1
  && stepFaults("scripts/NewProject.jsx", "const held = Start.contents(app.data);", "const held = { categories: [], prices: { missing: 0, askable: 0, first: null } };") >= 1
  && stepFaults("scripts/NewProject.jsx", "pricesButton(app, prices.first)", "pricesButton(app, \"equities\")") >= 1
  && stepFaults("scripts/NewProject.jsx", "{prices.missing ? <span>", "{prices.askable.length ? <span>") >= 1
  && stepFaults("scripts/App.jsx", "_appView === _STEPS_VIEW;", "document.querySelector(\".view-title\").textContent === T(\"tab_new_project\");") >= 1
  && stepFaults("scripts/App.jsx", " && !inSteps) {", ") {") >= 1
  && stepFaults("scripts/App.jsx", "if(st.status === \"conflict\") return null;", "if(st.status === \"conflict\" && _appView !== _STEPS_VIEW) return null;") >= 1
  && stepFaults("scripts/App.jsx", "    if(Store.state().source.kind === \"new\") status.update(Store.state());\n", "") === 1
  && stepFaults("scripts/NewProject.jsx", "function _doneStep(app) {", "// saveProjectAs(app) downloadProject(app) Valuation.positions btn_prices\nfunction _doneStep(app) {") === 0
  && stepFaults("scripts/NewProject.jsx", "function _pricesPanel(app, prices) {", "/** the numbers are Start.contents's: no filter(), no Valuation */\nfunction _pricesPanel(app, prices) {") === 0
  && stepPrices({}).length >= 8);
const goodPlusApp = `function _appPlus(app) {\n  const lacks = Start.lacks(app.data);\n  return [<spacer />, <SidebarBtn icon="add" title={app.T("add_part_title")} />];\n}\n\nconst App = () => {\n  return <Sidebar>{views.map(v => v.nav)}{_appPlus(app)}</Sidebar>;\n};\n`;
const goodPlusKept = `function openAddToProject(app) {\n  const lacks = Start.lacks(app.data);\n  return lacks;\n}\n`;
ok("the search for what the plus offers finds a table of ids of its own, a list of the known ones, an offer which does not ask Start.lacks, a plus before the views or with no spacer or no tooltip, and spares the right one",
  !plusOffers(goodPlusApp, goodPlusKept).length
  && plusOffers(goodPlusApp, goodPlusKept.replace("return lacks;", 'return ["loan", lacks];')).length === 1
  && plusOffers(goodPlusApp.replace("Start.lacks(app.data)", "Parts.ids.filter(id => !Parts.kept(app.data, id))"), goodPlusKept).length === 2
  && plusOffers(goodPlusApp, goodPlusKept.replace("Start.lacks(app.data)", "Categories.ids")).length === 2
  && plusOffers(goodPlusApp.replace("{views.map(v => v.nav)}{_appPlus(app)}", "{_appPlus(app)}{views.map(v => v.nav)}"), goodPlusKept).length === 1
  && plusOffers(goodPlusApp.replace("<spacer />, ", ""), goodPlusKept).length === 1 && plusOffers(goodPlusApp.replace('app.T("add_part_title")', 'app.T("x")'), goodPlusKept).length === 1
  && plusOffers("", "").length >= 4);
const goodKeepText = { "k.jsx": "function openAddToProject(app) {\n  const go = () => { if(app.attempt(() => { Parts.add(app.data, 1); })) done(); };\n  return go;\n}\n\nfunction partsPanel(app) {\n  app.attempt(() => { changed = Parts.keep(data, ticked); });\n}\n" };
const keeps = [["k.jsx", "openAddToProject"], ["k.jsx", "partsPanel"]];
ok("the search for a change of what the project keeps finds a call of the logic outside app.attempt, a write into the wallet itself, and a function which is not there, and spares the calls inside",
  !keepWrites(goodKeepText, keeps).length
  && keepWrites({ "k.jsx": goodKeepText["k.jsx"].replace("app.attempt(() => { Parts.add(app.data, 1); })", "Parts.add(app.data, 1)") }, keeps).length === 1
  && keepWrites({ "k.jsx": goodKeepText["k.jsx"].replace("app.attempt(() => { changed = Parts.keep(data, ticked); });", "changed = Parts.keep(data, ticked);") }, keeps).length === 1
  && keepWrites({ "k.jsx": goodKeepText["k.jsx"].replace("return go;", "data.parts = [];\n  return go;") }, keeps).length === 1
  && keepWrites({ "k.jsx": goodKeepText["k.jsx"].replace("return go;", "Settings.addCategory(data, 1);\n  Start.keep(data);\n  return go;") }, keeps).length === 2
  && keepWrites({ "k.jsx": goodKeepText["k.jsx"].replace("return go;", "if(data.parts === 1) return go;\n  return go;") }, keeps).length === 0
  && keepWrites({}, keeps).length === 2);
const goodTicks = [
  "let _newKept = null;", "let _newSeen = null;", "",
  "function _syncTicks(data) {", "  const have = { categories: Object.keys(data.categories), parts: Parts.list(data) };", "  const was = _newSeen ?? have;",
  "  _newKept = [...(_newKept ?? have.categories)];", "  _newSeen = have;", "}", "",
  "function _helloKeep(app) {", "  _syncTicks(app.data);", "  return <Checkbox onChange={(on) => { _newKept = on ? [..._newKept, 1] : []; }} checked={_newKept.includes(1)} />;", "}", "",
  "function _helloNext(app) {", "  _syncTicks(app.data);", "  const kept = _newKept.filter(c => c);", "  _newKept = null;", "  _newSeen = null;", "}", "",
  "const NewProjectView = (app) => {", "  if(app.source) { _newKept = null; _newSeen = null; }", "};", "",
].join("\n");
const ticksWith = (from, to) => tickSync(goodTicks.replace(from, to)).length;
ok("the search for the matching of the first step's ticks to the wallet finds no _syncTicks, one which does not read the wallet, compare it with the last or keep it, a function which reads a tick before it asks, or sets what the wallet was to anything but null, and spares the right one",
  !tickSync(goodTicks).length && tickSync("").length === 1
  && ticksWith("  _syncTicks(app.data);\n  return <Checkbox", "  return <Checkbox") === 1
  && ticksWith("  _syncTicks(app.data);\n  const kept", "  const kept") === 1
  && ticksWith("  _syncTicks(app.data);\n  const kept = _newKept.filter(c => c);", "  const kept = _newKept.filter(c => c);\n  _syncTicks(app.data);") === 1
  && ticksWith("Object.keys(data.categories)", "[]") === 1 && ticksWith("Parts.list(data)", "[]") === 1
  && ticksWith("_newSeen ?? have", "have") === 1 && ticksWith("  _newSeen = have;\n", "") === 1
  && ticksWith("  _newKept = null;\n  _newSeen = null;", "  _newKept = null;\n  _newSeen = {};") === 1
  && ticksWith(" _newSeen = null; }", " _newSeen = []; }") === 1
  && ticksWith("  _syncTicks(app.data);\n  return <Checkbox", "  // _syncTicks(app.data);\n  return <Checkbox") === 1
  && ticksWith("  _newSeen = null;\n}", "  _newSeen = null;\n  _newParts = [];\n}") === 0);
ok("the search reads a template's expression, a regular expression and a comment as they are", unsourcedCalls(made({
  "a.jsx": "const A = () => `x ${lost()} fn(a)`; const r = /(a+)b(/; // gone()\n/* gone() */ const s = 'it(' + \"x(\";\n",
}), here).join() === "a.jsx: lost(");

// ---------------------------------------------------------------- the colours of the lines of single papers (styles/app.css), on the panels of styles/face/brand.css

const linear = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
// how a colour is seen: as it is, and by a protanope and a deuteranope (Machado, Oliveira and Fernandes, 2009)
const SEEN = { normal: null,
  protanope: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranope: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]] };
const seenBy = (c, m) => m ? m.map(k => Math.min(Math.max(k[0] * c[0] + k[1] * c[1] + k[2] * c[2], 0), 1)) : c;
/** How far apart two colours look: their distance in OKLab, times 100. */
function apart(a, b) {
  const lab = ([r, g, bl]) => {
    const [l, m, s] = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map(k => Math.cbrt(k[0] * r + k[1] * g + k[2] * bl));
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const [x, y] = [lab(a), lab(b)];
  return 100 * Math.hypot(...x.map((v, i) => v - y[i]));
}

/**
 * What is wrong with the ten colours `--i1` to `--i10`: one missing or with no class of its own, one which stands out from the background
 * of a panel (`--bg3`, what a chart is drawn on) by less than 3:1 in a theme, or in the dark one from the surface of a card
 * (`--surface2`, lighter there and so the harder), and two which look too near in a theme to a normal eye (under 14) or to a protanope
 * or a deuteranope (under 8.5).
 */
function paperColours(css, brand) {
  const wrong = [], found = [];
  const panel = brand.match(/--bg3:\s*light-dark\((#\w{6}),\s*(#\w{6})\)/)?.slice(1, 3);
  const card = brand.match(/--surface2:\s*light-dark\(#\w{6},\s*(#\w{6})\)/)?.[1];
  if(!panel || !card) return ["no background of a panel (--bg3) or of a card (--surface2) in brand.css"];
  const behind = [[panel[0]], [panel[1], card]];
  for(let n = 1; n <= 10; n++) {
    const m = css.match(new RegExp(`--i${n}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\);`));
    if(!m) { wrong.push(`no colour --i${n}`); continue; }
    if(!css.includes(`.s-i${n} { stroke: var(--i${n}); fill: var(--i${n}); }`) || !css.includes(`.chart-key.i${n} { background: var(--i${n}); }`)) wrong.push(`--i${n}: no class of its line or of its mark in the read-out`);
    found.push({ n, of: [linear(m[1]), linear(m[2])] });
  }
  ["light", "dark"].forEach((theme, t) => {
    for(const a of found) {
      const least = Math.min(...behind[t].map(back => contrast(a.of[t], linear(back))));
      if(least < 3) wrong.push(`--i${a.n} is too near the ${theme} panel: ${least.toFixed(2)}:1`);
    }
    for(const [who, m] of Object.entries(SEEN)) for(const a of found) for(const b of found) {
      const far = a.n < b.n ? apart(seenBy(a.of[t], m), seenBy(b.of[t], m)) : null;
      if(far !== null && far < (who === "normal" ? 14 : 8.5)) wrong.push(`--i${a.n} and --i${b.n} are one to a ${who} eye in the ${theme} theme: ${far.toFixed(1)}`);
    }
  });
  return wrong;
}

const styles = readFileSync(path.join(APP, "styles/app.css"), "utf8"), brand = readFileSync(path.join(APP, "styles/face/brand.css"), "utf8");
check("the ten colours of the lines of single papers each stand out from the panel at 3:1 or more in both themes and are apart from one another, also to a protanope and a deuteranope",
  paperColours(styles, brand));
{
  const with_ = (n, pair) => styles.replace(new RegExp(`--i${n}: light-dark\\([^)]*\\);`), `--i${n}: light-dark(${pair});`);
  const finds = (css, what) => paperColours(css, brand).some(x => x.includes(what));
  ok("the search for the colours of the papers finds one too pale for the light panel, one too dark for the dark, two which only a deuteranope sees as one, a colour gone and one with no class of its line",
    finds(with_(1, "#ffd000, #64afff"), "--i1 is too near the light panel") && finds(with_(1, "#0582ec, #202040"), "--i1 is too near the dark panel")
    // 2.86:1 on the background of a panel, though 3.06:1 on the surface a card is drawn on
    && finds(with_(1, "#0589f2, #64afff"), "--i1 is too near the light panel")
    // 3.16:1 on the background of a dark panel, though 2.71:1 on the surface of a card
    && finds(with_(1, "#0582ec, #6060a0"), "--i1 is too near the dark panel")
    && finds(with_(2, "#d35400, #c94d0d").replace(/--i3: light-dark\([^)]*\);/, "--i3: light-dark(#7f8c00, #ad4eac);"), "--i2 and --i3 are one to a deuteranope eye")
    && !finds(with_(2, "#d35400, #c94d0d").replace(/--i3: light-dark\([^)]*\);/, "--i3: light-dark(#7f8c00, #ad4eac);"), "--i2 and --i3 are one to a normal eye")
    && finds(styles.replace("--i10:", "--i0:"), "no colour --i10") && finds(styles.replace(".s-i4 {", ".s-x4 {"), "--i4: no class"));
}

done();
