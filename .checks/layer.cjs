// .checks/layer.cjs
//
// The slow layer of checks, beside `tonka test`: what `tools/checks.cjs` runs. Walks (the page in a headless browser, one
// process a walk and language), probes (random wallets held to a second count) and deliberate breakages (a copy of the
// tree with one fault made, run against every suite or against the walk which is to notice it, to the first check which
// fails). Each function reports its lines through `emit(status, name, details)` as they come, runs `jobs` of its processes
// at a time, and returns what it counted. Everything it writes (the copies of the tree, the browser's profiles) goes to the
// temporary folder of the system.

"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const harness = require("./harness.cjs");
const places = require("./breakages/places.cjs");

const ROOT = path.resolve(__dirname, "..");
const LANGS = ["en", "pl", "pt"];
const WALK_LIMIT = 300;                 // seconds a walk may take before it is held to have broken
const SUITE_LIMIT = 240000;             // milliseconds a suite may take in a copy
// suites which take long: tried last when a breakage is run against them one after another
const SLOW = ["prices", "tools", "build", "download", "online", "privacy", "remember", "store"];
// the suite about the lists of breakages themselves: a fault made in a copy always breaks it (its place is no longer there), so it can notice nothing
const NOT_TRIED = ["checks"];
// the one check of the suites which asks git, which a copy of the tree is no repository of
const GIT_CHECK = /wallet files and their copies stay out of git/;
// suites of a fault run which always go to their end: they write temporary files, which their `finally` takes away (a suite which ends at
// a failed check skips it), and `tools` holds the check a copy fails whatever the fault, at which it would otherwise stop
const WHOLE_SUITES = ["prices", "tools"];

/** A thing the machine lacks for what was asked (a browser, the libraries): said in a sentence, not as a stack. */
class Missing extends Error {}

const names = (dir, ext) => fs.readdirSync(path.join(__dirname, dir)).filter(f => f.endsWith(ext)).map(f => f.slice(0, -ext.length)).sort();
const walkNames = () => names("walks", ".cjs");
const probeNames = () => names("probes", ".cjs");
const suiteNames = (tree) => fs.readdirSync(path.join(tree, ".tests")).filter(f => f.endsWith(".test.cjs")).map(f => f.slice(0, -".test.cjs".length)).sort();
const breakageLists = () => ({ logic: require("./breakages/logic.cjs"), views: require("./breakages/views.cjs") });

/** Runs `work` over `items`, `jobs` at a time; the results come back in the order of the items. */
async function pool(items, jobs, work) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(Math.max(jobs, 1), items.length) }, async () => {
    while(next < items.length) { const i = next++; results[i] = await work(items[i], i); }
  }));
  return results;
}

/** Runs a script of Node and gathers what it prints. */
const exec = (args, { cwd = ROOT, timeout = 600000, env = process.env } = {}) => new Promise(resolve => {
  const t0 = Date.now();
  const child = spawn(process.execPath, args, { cwd, env });
  let out = "", timedOut = false;
  child.stdout.on("data", d => { out += d; });
  child.stderr.on("data", d => { out += d; });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeout);
  child.on("close", code => { clearTimeout(timer); resolve({ code, out, ms: Date.now() - t0, timedOut }); });
});

const lastLine = (out) => out.trim().split("\n").at(-1).trim();
const failLines = (out) => (out.match(/^ *FAIL .*$/gm) || []).map(l => l.trim());
const seconds = (ms) => ms >= 60000 ? `${Math.floor(Math.round(ms / 1000) / 60)} min ${Math.round(ms / 1000) % 60} s` : `${(ms / 1000).toFixed(1)} s`;

/** Sees to it that the browser and the libraries the walks need are there. */
function needBrowser() {
  if(!harness.findBrowser()) throw new Missing("no browser found: the walks need Edge or Chrome (give its path in FORTRESS_BROWSER)");
  const gone = harness.missingLibraries();
  if(gone.length) {
    throw new Missing(`the page's libraries are not in .checks/.cache: ${gone.map(l => `${l.file} (from ${l.url})`).join(", ")}; fetch them with: node tools/checks.cjs --fetch-libs`);
  }
}

// ---------------------------------------------------------------- walks

/** The arguments of `walk.cjs` for one walk of a tree in one language; with `stopFirst` the walk ends at its first failed check. */
const walkArgs = (name, lang, tree, stopFirst = false) =>
  [path.join(__dirname, "walk.cjs"), name, "--lang", lang, "--app", tree, "--limit", String(WALK_LIMIT), ...(stopFirst ? ["--stop-first"] : [])];

/** What a run of `walk.cjs` says (`{ code, out, ms, timedOut }`): good only where it ended with 0 and its last line is `all good`; how many checks passed, what failed. */
function judge(r) {
  const good = r.code === 0 && lastLine(r.out) === "all good";
  const checks = (r.out.match(/^ok {2}/gm) || []).length;
  const bad = failLines(r.out);
  const broke = r.out.split("\n").filter(l => l.startsWith("THE WALK BROKE")).map(l => l.slice(0, 300));
  return { good, checks, details: [...bad, ...broke, ...(r.timedOut ? ["killed: it ran too long"] : [])], ms: r.ms, out: r.out };
}

/** One walk in one language, as a result (`judge`). */
async function walkOnce(name, lang, tree = ROOT, { stopFirst = false } = {}) {
  return judge(await exec(walkArgs(name, lang, tree, stopFirst), { timeout: (WALK_LIMIT + 60) * 1000 }));
}

/** The walks a name picks of `all`: the walk of that very name and the parts of a walk split into several (`project` picks `project-steps` and the rest). */
const walksOf = (all, name) => all.filter(w => w === name || w.startsWith(name + "-"));

/**
 * Runs the walks (all, or those a name picks), each in each language (or the one given).
 * @param {{name?: string, lang?: string, jobs: number, emit: function}} options
 */
async function walks({ name, lang, jobs, emit }) {
  needBrowser();
  const chosen = name ? walksOf(walkNames(), name) : walkNames();
  if(!chosen.length) throw new Missing(`no such walk: ${name}; there are ${walkNames().join(", ")}`);
  const tasks = chosen.flatMap(w => (lang ? [lang] : LANGS).map(l => [w, l]));
  const t0 = Date.now();
  const results = await pool(tasks, jobs, async ([w, l]) => {
    const r = await walkOnce(w, l);
    emit(r.good ? "ok" : "FAIL", `walk ${w} [${l}] (${r.checks} checks, ${seconds(r.ms)})`, r.good ? [] : r.details);
    return r;
  });
  return { passed: results.filter(r => r.good).length, failed: results.filter(r => !r.good).length, ms: Date.now() - t0 };
}

// ---------------------------------------------------------------- probes

/** Runs the probes (random wallets held to a second count). */
async function probes({ name, runs, jobs, emit }) {
  const chosen = name ? probeNames().filter(p => p === name) : probeNames();
  if(!chosen.length) throw new Missing(`no such probe: ${name}; there are ${probeNames().join(", ")}`);
  const t0 = Date.now();
  const results = await pool(chosen, jobs, async (p) => {
    const r = await exec([path.join(__dirname, "probes", `${p}.cjs`), ...(runs ? ["--runs", String(runs)] : [])], { timeout: 900000 });
    const good = r.code === 0 && lastLine(r.out) === "all good";
    const lines = (r.out.match(/^ {2}ok {2}/gm) || []).length;
    emit(good ? "ok" : "FAIL", `probe ${p} (${lines} lines, ${seconds(r.ms)})`, good ? [] : [...failLines(r.out), ...(lastLine(r.out) !== "all good" ? [lastLine(r.out)] : [])]);
    return { good };
  });
  return { passed: results.filter(r => r.good).length, failed: results.filter(r => !r.good).length, ms: Date.now() - t0 };
}

// ---------------------------------------------------------------- breakages

/** Whether the copy of the tree for a breakage takes a path (with slashes, from the project's folder): not the folders of the tools (git, Claude Code, `node_modules`), the libraries' cache, the scratch of the tests, the owner's data, the work folder and the state wrangler keeps beside the go-between. */
const copied = (rel) => ![".git", ".claude", ".checks/.cache", ".tests/.run", "node_modules", "work", "proxy/.wrangler", "data"].includes(rel);

/** A copy of the tree for a breakage: the project but what `copied` leaves out (the example of the data stays). */
function copyTree(dest) {
  fs.rmSync(dest, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
  fs.cpSync(ROOT, dest, { recursive: true, filter: (src) => copied(path.relative(ROOT, src).split(path.sep).join("/")) });
  fs.mkdirSync(path.join(dest, "data"), { recursive: true });
  fs.copyFileSync(path.join(ROOT, "data", "wallet.example.json"), path.join(dest, "data", "wallet.example.json"));
}

/** Removes a folder a browser may still hold for a moment. */
const remove = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch(e) { /* left behind, in the temporary folder */ } };

/** The environment of a suite of a tree: its own cache of prices and, with `stopFirst`, the word to end at the first failed check (not for `WHOLE_SUITES`). */
const suiteEnv = (tree, suite, stopFirst = false) => ({ ...process.env, FORTRESS_PRICE_CACHE: path.join(tree, ".tests", ".run", "cache"),
  FORTRESS_STOP_FIRST: stopFirst && !WHOLE_SUITES.includes(suite) ? "1" : undefined });

/** One suite of a tree: whether it passed, and the lines which failed. */
async function suiteOnce(tree, suite, { stopFirst = false } = {}) {
  const r = await exec([path.join(tree, ".tests", `${suite}.test.cjs`)], { cwd: tree, timeout: SUITE_LIMIT, env: suiteEnv(tree, suite, stopFirst) });
  const fails = failLines(r.out).filter(l => !GIT_CHECK.test(l));
  const crashed = !/[0-9]+ passed, [0-9]+ failed/.test(r.out);
  return { suite, good: !fails.length && !crashed, fails, crashed, timedOut: r.timedOut, tail: crashed ? r.out.trim().split("\n").slice(-3).join(" / ").slice(0, 200) : "" };
}

/** The order in which the suites are tried on a breakage: the one named for it, then those about the text of the code, then the rest. */
function suiteOrder(tree, entry) {
  const base = path.basename(entry.places[0].file).replace(/\.(js|jsx|cjs)$/, "");
  const all = suiteNames(tree);
  const first = [entry.suite, ...all.filter(s => s === base || base.startsWith(s) || s.startsWith(base.split("-")[0])), "core", "views", "translations"].filter(s => s && all.includes(s));
  return [...new Set([...first, ...all.filter(s => !SLOW.includes(s)), ...all])].filter(s => !NOT_TRIED.includes(s));
}

/** The tree before any fault: every suite of the copy must pass, one after another in parallel (the control). */
async function controlSuites(tree) {
  const all = await Promise.all(suiteNames(tree).map(s => suiteOnce(tree, s)));
  return all.filter(r => !r.good);
}

/** Makes the places of an entry in a copy; the names of those which are not there exactly once. */
function make(tree, entry) {
  const lost = [];
  for(const place of entry.places) {
    const file = path.join(tree, place.file);
    const source = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
    const next = places.apply(source, place);
    if(next === null) { lost.push(`${place.file}: ${places.count(source, place.from)} places`); continue; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, next);
  }
  return lost;
}

/**
 * What noticed a breakage, or null: the suites one after another to the first which fails, or the walk (`runSuite` and `runWalk` are `suiteOnce`
 * and `walkOnce` here). The first check which fails has noticed a fault, and its suite or walk ends there; a fault said to change nothing runs
 * them whole, and they must pass.
 */
async function noticedBy(tree, entry, kind, { runSuite = suiteOnce, runWalk = walkOnce } = {}) {
  const stopFirst = !entry.equivalent;
  if(kind === "logic" || entry.suite) {
    const order = kind === "logic" ? suiteOrder(tree, entry) : [entry.suite];
    for(const s of order) {
      const r = await runSuite(tree, s, { stopFirst });
      if(!r.good) return { by: `suite ${s}`, what: r.crashed ? `crashed (${r.tail})` : r.timedOut ? "hangs" : r.fails[0]?.slice(0, 120) };
    }
  }
  if(kind === "views" && entry.walk) {
    const r = await runWalk(entry.walk, entry.lang, tree, { stopFirst });
    if(!r.good) return { by: `walk ${entry.walk}`, what: r.details[0]?.slice(0, 120) || "it did not end well" };
  }
  return null;
}

/** The entries of the lists a name selects: a list's name (`logic`, `views`), else every entry whose name holds the text, or one of the texts a `|` parts. */
function selectEntries(name) {
  const lists = breakageLists();
  const out = [];
  for(const kind of ["logic", "views"]) {
    for(const raw of lists[kind]) {
      const entry = places.normalize(raw);
      if(!name || name === kind || name.split("|").some(part => entry.name.includes(part))) out.push({ ...entry, kind });
    }
  }
  return out;
}

/**
 * Why a fault is not tried, or null where it is: the control of the tree failed the suites (every fault of the logic waits on them) or the walk the fault
 * names (`broken` holds "logic" and "walk <name> <language>" for the controls which failed).
 * @param {{kind: string, walk?: string, lang?: string}} entry
 * @param {Set<string>} broken
 * @returns {?string}
 */
function notTriedBecause(entry, broken) {
  if(entry.kind === "logic") return broken.has("logic") ? "the control of the suites failed" : null;
  const key = entry.walk ? `walk ${entry.walk} ${entry.lang}` : null;
  return key && broken.has(key) ? `the control of the ${key.replace(/ (\w+)$/, " [$1]")} failed` : null;
}

/**
 * Takes out of the entries those whose control failed, and says of each, by its name, that it was not tried and why (the run is red already, for the control):
 * a fault passed over in silence looks like a fault which was noticed.
 * @param {object[]} entries
 * @param {Set<string>} broken  as for `notTriedBecause`
 * @param {function(string, string, string[]): void} emit
 * @returns {{rest: object[], skipped: number}}  the entries to try, and how many were left out
 */
function leaveOut(entries, broken, emit) {
  const rest = [];
  for(const entry of entries) {
    const why = notTriedBecause(entry, broken);
    if(why) emit("FAIL", `[${entry.kind}] ${entry.name}: not tried, ${why}`, []);
    else rest.push(entry);
  }
  return { rest, skipped: entries.length - rest.length };
}

/**
 * `K/N` of `--shard` as `{ k, n }`, whole numbers with 1 <= K <= N; anything else is refused in a sentence (`Missing`, which the tool ends on
 * with code 2 before it runs anything).
 * @param {?string} text
 */
function parseShard(text) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(String(text ?? ""));
  if(!m || Number(m[1]) > Number(m[2])) throw new Missing(`--shard wants K/N, whole numbers with 1 <= K <= N, as 2/4; it was given ${text === undefined || text === null ? "nothing" : JSON.stringify(text)}`);
  return { k: Number(m[1]), n: Number(m[2]) };
}

/** The line of a layer in the summary of a run: what passed and what failed, how many faults were not tried (their control failed) where there were any, and the time. */
const summaryLine = (name, r) => `${name}: ${r.passed} passed, ${r.failed} failed${r.skipped ? `, ${r.skipped} not tried (their control failed)` : ""}, ${seconds(r.ms)}`;

/** The shard `{ k, n }` of a list: every n-th entry from the k-th, in the order of the list, so that the shards 1 to n hold every entry once and none twice. */
const shardOf = (list, { k, n }) => list.filter((_, i) => i % n === k - 1);

/** The entries of the lists which a name selects, and of those the shard (all of them where none is given), as `selectEntries` makes them. */
function breakageEntries({ name, shard } = {}) {
  const all = selectEntries(name);
  return shard ? shardOf(all, shard) : all;
}

/**
 * Runs the lists of breakages. First the tree as it is must pass (every suite; each walk the views list names); then each
 * breakage alone, in a copy: noticed is good; not noticed is a failure of the list unless it is listed as equivalent, with
 * its reason; a place which is not in its file exactly once is a failure of the list, which has to follow the code. With a `shard` (`{ k, n }`) it runs
 * the k-th of n parts of what the name selects: the control of the suites runs in every part, the control of the walks for the walks
 * the entries of the part name; the entries are as they are, only fewer. With `dry` it runs nothing and answers which entries it would run.
 */
async function breakages({ name, lang, jobs, shard, dry = false, emit }) {
  const entries = breakageEntries({ name, shard });
  if(!entries.length && !shard) throw new Missing(`no breakage of that name: ${name} (the lists are logic and views; a part of a breakage's name selects it)`);
  if(!entries.length) throw new Missing(`the part ${shard.k}/${shard.n} of the breakages ${name ? `of that name (${name}) ` : ""}holds no entry`);
  if(dry) return { passed: 0, failed: 0, ms: 0, entries: entries.map(e => ({ kind: e.kind, name: e.name })) };
  if(entries.some(e => e.kind === "views" && e.walk)) needBrowser();
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "fw-break-"));
  const t0 = Date.now();
  const tally = { passed: 0, failed: 0, skipped: 0 };
  const count = (good) => { tally[good ? "passed" : "failed"]++; };
  try {
    // the controls: a tree without a fault which does not pass is no ground to break
    const control = path.join(work, "control");
    copyTree(control);
    const broken = new Set();
    if(shard || entries.some(e => e.kind === "logic")) {
      const bad = await controlSuites(control);
      for(const b of bad) emit("FAIL", `control: the tree without a fault fails the suite ${b.suite}`, [...b.fails, b.tail].filter(Boolean));
      if(bad.length) { broken.add("logic"); count(false); }
    }
    const views = [...new Map(entries.filter(e => e.kind === "views" && e.walk).map(e => [`${e.walk} ${e.lang}`, { walk: e.walk, lang: e.lang }])).values()];
    await pool(views, jobs, async (w) => {
      const r = await walkOnce(w.walk, w.lang, control);
      if(!r.good) { broken.add(`walk ${w.walk} ${w.lang}`); emit("FAIL", `control: the tree without a fault fails the walk ${w.walk} [${w.lang}]`, r.details); count(false); }
    });
    remove(control);

    const { rest, skipped } = leaveOut(entries, broken, emit);
    tally.skipped = skipped;
    await pool(rest, jobs, async (entry, i) => {
      const label = `[${entry.kind}] ${entry.name}`;
      const tree = path.join(work, `b${i}`);
      copyTree(tree);
      const lost = make(tree, entry);
      if(lost.length) { emit("FAIL", `${label}: its place is not in its file exactly once`, lost); count(false); remove(tree); return; }
      const seen = await noticedBy(tree, entry, entry.kind);
      remove(tree);
      if(entry.equivalent) {
        emit(seen ? "FAIL" : "ok", `${label}: ${seen ? "listed as equivalent, yet noticed (" + seen.by + "): take the reason away" : "equivalent: " + entry.equivalent}`, []);
        count(!seen);
      }
      else if(seen) { emit("ok", `${label}: noticed by ${seen.by}`, []); count(true); }
      else { emit("FAIL", `${label}: nothing noticed it`, []); count(false); }
    });
  } finally { remove(work); }
  return { ...tally, ms: Date.now() - t0 };
}

module.exports = { walks, probes, breakages, breakageEntries, leaveOut, summaryLine, parseShard, shardOf, copied, Missing, needBrowser, walkNames, probeNames, seconds, LANGS,
  walkArgs, suiteEnv, judge, noticedBy, walksOf };
