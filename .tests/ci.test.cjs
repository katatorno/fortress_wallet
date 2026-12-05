// .tests/ci.test.cjs
//
// The checks on GitHub (docs/tests.md, "Checks in continuous integration"): the workflow `.github/workflows/ci.yml` and the action
// `.github/actions/workspace/action.yml`, the parts of the faults (`--shard K/N`) which the matrix of the job `breakages` runs, and what
// the copy of the tree a fault is made in leaves out.
// There is no package of YAML in the workspace, so the suite brings a small reader of the subset the two files are written in, and
// shows that it reads made-up files well and badly. The rules are functions of what it reads: the triggers (a push to any branch,
// a pull request to main, a run by hand, nothing else), nothing of a safety kind (no `pull_request_target`, no secrets, only the right
// to read, nothing of `data/`), a time limit for every job which runs steps, which jobs run on a push and which do not, the job
// `slow` which waits for all of the slow layer and the tests and is the only one which does, the languages of the walks and the parts
// of the breakages in their matrices, every `uses` pinned (and the local action there), and the steps of the action as the workspace's
// own workflow has them, the script of `slow` (it fails for every result but success and for a number of results other than its
// jobs, swallows nothing, and is run by a bash for every combination of results where one is found), nothing which fails and goes on
// (no `continue-on-error`, no step run after a failure), and one command of its layer in each job. Each rule is shown to find the faults made up for it. The parts of the faults: together all of them, each
// once, none twice, and a value which is no part refused before anything runs. The suite runs nothing on GitHub: what the runner does
// is not here.
// Run: tonka test fortress_wallet   (or: node .tests/ci.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { APP } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");

const layer = require(path.join(APP, ".checks", "layer.cjs"));
const has = (list, ...parts) => parts.every(part => list.some(line => line.includes(part)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- a reader of the subset of YAML the workflows are written in

/** A line without its comment: a `#` at the start or after a space, outside quotes. */
function withoutComment(line) {
  let quote = null;
  for(let i = 0; i < line.length; i++) {
    const c = line[i];
    if(quote) { if(c === quote) quote = null; }
    else if(c === "\"" || c === "'") quote = c;
    else if(c === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i).trimEnd();
  }
  return line.trimEnd();
}

/**
 * What a text holds, for the subset the workflows use: mappings and lists by indentation (a list at the indentation of its key too),
 * `key: value`, a list on one line (`[a, b]`), plain and quoted values (a number is a number, `true` and `false` booleans, `null` and `~`
 * none), a block text (`|` or `>`) and comments. A tab in the indentation, a key said twice, a line out of its place, an anchor, a tag,
 * a map on one line, a list or a quote left open, and what it does not know are refused with the number of the line.
 */
function readYaml(text) {
  const raw = text.replace(/\r\n/g, "\n").split("\n");
  const lines = raw.map(withoutComment);
  const fail = (n, why) => { throw new Error(`line ${n + 1}: ${why}`); };
  raw.forEach((line, n) => { if(/^ *\t/.test(line)) fail(n, "a tab in the indentation"); });
  const indentOf = (line) => line.length - line.trimStart().length;
  const dash = (line) => /^-(\s|$)/.test(line.trim());
  const KEY = /^("[^"]*"|'[^']*'|[^\s:'"#\[\]{},&*!|>%@`-][^:]*?|-[^\s:][^:]*?)\s*:(?:\s+(.*))?$/;
  let i = 0;
  const skip = () => { while(i < lines.length && lines[i].trim() === "") i++; };

  function scalar(text, n) {
    const t = text.trim();
    if(t.startsWith("\"")) { try { return JSON.parse(t); } catch { fail(n, `a quote left open or wrong: ${t.slice(0, 30)}`); } }
    if(t.startsWith("'")) { if(t.length < 2 || !t.endsWith("'")) fail(n, `a quote left open: ${t.slice(0, 30)}`); return t.slice(1, -1).replace(/''/g, "'"); }
    if(/^(true|false)$/.test(t)) return t === "true";
    if(/^(null|~)$/.test(t)) return null;
    if(/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
    return t;
  }
  function flowList(text, n) {
    const t = text.trim();
    if(!t.endsWith("]")) fail(n, "a list on one line which is left open");
    const inner = t.slice(1, -1), items = [];
    let depth = 0, quote = null, from = 0;
    for(let k = 0; k <= inner.length; k++) {
      const c = inner[k];
      if(quote) { if(c === quote) quote = null; }
      else if(c === "\"" || c === "'") quote = c;
      else if(c === "[" || c === "{") fail(n, "a list or a map inside a list on one line");
      else if(c === "," || k === inner.length) { const item = inner.slice(from, k).trim(); if(item) items.push(scalar(item, n)); else if(k < inner.length) fail(n, "an empty item in a list"); from = k + 1; }
    }
    return items;
  }
  function blockText(indent, folded) {
    const body = [];
    let first = null;
    while(i < raw.length && (raw[i].trim() === "" || indentOf(raw[i]) > indent)) {
      if(raw[i].trim() !== "" && first === null) first = indentOf(raw[i]);
      body.push(raw[i].trim() === "" ? "" : raw[i].slice(first ?? 0));
      i++;
    }
    while(body.length && body.at(-1) === "") body.pop();
    return folded ? body.join(" ") + "\n" : body.join("\n") + "\n";
  }
  function value(rest, indent, n) {
    if(rest === undefined || rest === "") {
      skip();
      if(i < lines.length) {
        const at = indentOf(lines[i]);
        if(at > indent) return block(at);
        if(at === indent && dash(lines[i])) return sequence(indent);
      }
      return null;
    }
    if(/^[|>][+-]?$/.test(rest)) return blockText(indent, rest[0] === ">");
    if(rest.startsWith("[")) return flowList(rest, n);
    if(/^[{&*!]/.test(rest)) fail(n, `outside the subset: ${rest.slice(0, 20)}`);
    return scalar(rest, n);
  }
  function mapping(indent) {
    const out = {};
    for(;;) {
      skip();
      if(i >= lines.length || indentOf(lines[i]) < indent) return out;
      if(indentOf(lines[i]) > indent) fail(i, "more indented than the mapping it is in");
      const line = lines[i].trim();
      if(dash(line)) fail(i, "a list item where a key is");
      const m = KEY.exec(line);
      if(!m) fail(i, `no key and no value: ${line.slice(0, 30)}`);
      const key = m[1].replace(/^["']|["']$/g, "");
      if(Object.hasOwn(out, key)) fail(i, `the key ${key} twice`);
      const n = i++;
      out[key] = value(m[2], indent, n);
    }
  }
  function sequence(indent) {
    const out = [];
    for(;;) {
      skip();
      if(i >= lines.length || indentOf(lines[i]) < indent || (indentOf(lines[i]) === indent && !dash(lines[i]))) return out;
      if(indentOf(lines[i]) > indent) fail(i, "more indented than the list it is in");
      const line = lines[i], after = line.slice(indent + 1), lead = after.length - after.trimStart().length, rest = after.trim(), inner = indent + 1 + lead, n = i;
      if(rest === "") { i++; skip(); out.push(i < lines.length && indentOf(lines[i]) > indent ? block(indentOf(lines[i])) : null); }
      else if(KEY.test(rest) && !rest.startsWith("[")) { lines[i] = " ".repeat(inner) + rest; out.push(mapping(inner)); }
      else { i++; out.push(rest.startsWith("[") ? flowList(rest, n) : /^[{&*!]/.test(rest) ? fail(n, `outside the subset: ${rest.slice(0, 20)}`) : scalar(rest, n)); }
    }
  }
  function block(indent) {
    skip();
    if(i >= lines.length || indentOf(lines[i]) < indent) return null;
    return dash(lines[i]) ? sequence(indentOf(lines[i])) : mapping(indentOf(lines[i]));
  }
  const result = block(0);
  skip();
  if(i < lines.length) fail(i, "a line which belongs to nothing");
  return result;
}

const SAMPLE = [
  "# a made-up workflow", "name: Sample", "on:", "  push:", "    branches: [\"**\", main]", "  workflow_dispatch:", "env:", "  GREETING: 'it''s'", "jobs:",
  "  build:", "    if: github.event_name == 'push'  # a comment", "    timeout-minutes: 20", "    needs: [a, b]", "    steps:", "      - uses: actions/checkout@v7", "        with:", "          path: .ci",
  "      - run: |", "          echo one", "          # not a comment", "", "          echo two", "      - name: plain", "        run: node x.js --flag", "    list:", "    - first", "    - second: 2",
  "      third: true", "",
].join("\n");
const sample = readYaml(SAMPLE);
ok("the reader of YAML reads what the workflows are written in: mappings, lists of either form, quoted and plain values, block texts, comments",
  same(sample.on, { push: { branches: ["**", "main"] }, workflow_dispatch: null }) && sample.env.GREETING === "it's" && sample.jobs.build.if === "github.event_name == 'push'"
  && sample.jobs.build["timeout-minutes"] === 20 && same(sample.jobs.build.needs, ["a", "b"]) && sample.jobs.build.steps.length === 3
  && same(sample.jobs.build.steps[0], { uses: "actions/checkout@v7", with: { path: ".ci" } })
  && sample.jobs.build.steps[1].run === "echo one\n# not a comment\n\necho two\n" && sample.jobs.build.steps[2].run === "node x.js --flag"
  && same(sample.jobs.build.list, ["first", { second: 2, third: true }]), JSON.stringify(sample.jobs.build));
const refused = (text) => { try { readYaml(text); return ""; } catch(e) { return e.message; } };
ok("the reader of YAML refuses what it does not read, with the number of the line: a tab, a key twice, a line out of its place, an anchor, a map on one line, a list or a quote left open",
  has([refused("a:\n\tb: 1\n"), refused("a: 1\na: 2\n"), refused("a:\n  b: 1\n    c: 2\n"), refused("a: &x 1\n"), refused("a: { b: 1 }\n"), refused("a: [b, c\n"),
    refused("a: \"b\n"), refused("a:\n  - b\n c: 1\n"), refused("a: 1\n  b\n"), refused("a: [[b]]\n")],
  "line 2: a tab", "line 2: the key a twice", "line 3: more indented", "line 1: outside the subset", "line 1: outside the subset", "line 1: a list on one line which is left open",
  "line 1: a quote left open", "line 3:", "line 2:", "line 1: a list or a map inside")
  && !refused("a: 1\nb:\n  - c\n  - d: 1\n").length);

// ---------------------------------------------------------------- the files
const read = (file) => fs.readFileSync(path.join(APP, file), "utf8");
const WORKFLOW = ".github/workflows/ci.yml", ACTION = ".github/actions/workspace/action.yml";
const wfText = read(WORKFLOW), actionText = read(ACTION);
const wf = readYaml(wfText), action = readYaml(actionText);
const workspaceFile = path.join(APP, "..", ".github", "workflows", "app.yml");
let workspace = null;
try { workspace = fs.existsSync(workspaceFile) ? readYaml(fs.readFileSync(workspaceFile, "utf8")) : null; } catch { workspace = null; }
ok("ci.yml and the action are read by the reader of the suite, and have their parts: the jobs, and the steps of a composite action",
  !!wf && typeof wf.jobs === "object" && Object.keys(wf.jobs).length >= 6 && action?.runs?.using === "composite" && Array.isArray(action.runs.steps) && action.runs.steps.length >= 6);

// ---------------------------------------------------------------- the rules
const WORKSPACE_WORKFLOW = "Xaeian/TonkaJSX/.github/workflows/app.yml@main";
const uncommented = (text) => text.split("\n").map(withoutComment).join("\n");
const jobs = (c) => Object.entries(c.wf.jobs ?? {});
const stepsOf = (job) => Array.isArray(job?.steps) ? job.steps : [];
const SLOW_JOBS = ["walks", "probes", "breakages"];
const WANTS = ["test", ...SLOW_JOBS];

const RULES = [
  { group: "triggers", says: "the workflow runs on a push to any branch, a pull request to main and a run started by hand, and on nothing else", check(c) {
    const on = c.wf.on ?? {}, out = [];
    const keys = Object.keys(on).sort();
    if(keys.join() !== "pull_request,push,workflow_dispatch") out.push(`the triggers are ${keys.join(", ") || "none"}, not push, pull_request and workflow_dispatch`);
    if(!same(on.pull_request?.branches, ["main"])) out.push("pull_request is not to main alone");
    const push = on.push ?? {};
    if(Object.keys(push).some(k => k !== "branches") || (push.branches !== undefined && !same(push.branches, ["**"]))) out.push("push is not on every branch, with nothing to narrow it");
    return out;
  } },
  { group: "safety", says: "nothing of a safety kind is there: no pull_request_target, no secrets, only the right to read, nothing of data/", check(c) {
    const out = [], text = uncommented(c.text) + "\n" + uncommented(c.actionText);
    if(/\bpull_request_target\b/.test(text)) out.push("pull_request_target is used");
    if(/\bsecrets\b/i.test(text)) out.push("secrets are named");
    if(/\bdata[\/\\]/.test(text)) out.push("a file of data/ is named");
    if(!same(c.wf.permissions, { contents: "read" })) out.push("the permissions are not contents: read alone");
    for(const [id, job] of jobs(c)) if(job.permissions !== undefined && !same(job.permissions, { contents: "read" })) out.push(`the job ${id} has permissions of its own`);
    if(c.wf.concurrency?.["cancel-in-progress"] !== true || !/github\.event\.pull_request\.number/.test(c.wf.concurrency?.group ?? "") || !/github\.ref/.test(c.wf.concurrency?.group ?? "")) {
      out.push("a newer run does not take the place of an older one on the same branch or pull request");
    }
    return out;
  } },
  { group: "limits", says: "every job which runs steps has a time limit, and a job which calls a workflow calls the workspace's and no other", check(c) {
    const out = [];
    for(const [id, job] of jobs(c)) {
      if(job.uses !== undefined) { if(job.uses !== WORKSPACE_WORKFLOW || job.steps !== undefined) out.push(`the job ${id} calls ${job.uses}, not the workspace's workflow alone`); continue; }
      if(!(typeof job["timeout-minutes"] === "number" && job["timeout-minutes"] > 0 && job["timeout-minutes"] <= 360)) out.push(`the job ${id} has no time limit up to 360 minutes`);
    }
    return out;
  } },
  { group: "push", says: "a push runs the tests and the smoke walk alone: the walks, the probes, the breakages and the slow check do not run on a push", check(c) {
    const out = [], J = c.wf.jobs ?? {};
    if(!/github\.event_name\s*==\s*'push'/.test(J.smoke?.if ?? "")) out.push("smoke is not for a push alone");
    for(const id of [...SLOW_JOBS, "slow"]) if(!/github\.event_name\s*!=\s*'push'/.test(J[id]?.if ?? "")) out.push(`${id} is not kept from a push`);
    if(J.test === undefined || J.test.if !== undefined) out.push("test is not for every run");
    if(!stepsOf(J.smoke).some(s => /node tools\/checks\.cjs walks project --lang en\s*$/.test(s.run ?? ""))) out.push("smoke does not run the walk project in English");
    return out;
  } },
  { group: "slow", says: "the job slow exists, is called slow, waits for the tests and every job of the slow layer and nothing else, runs whatever they came to, fails unless all passed, and no other job waits for them", check(c) {
    const out = [], J = c.wf.jobs ?? {};
    if(!J.slow) return ["there is no job slow"];
    if(J.slow.name !== "slow") out.push("the job slow is not named slow");
    const needs = [].concat(J.slow.needs ?? []).slice().sort();
    if(!same(needs, [...WANTS].sort())) out.push(`slow waits for ${needs.join(", ") || "nothing"}, not for ${WANTS.join(", ")}`);
    if(!/\balways\(\)/.test(J.slow.if ?? "")) out.push("slow does not run whatever the jobs came to");
    if(!stepsOf(J.slow).some(s => /needs\.\*\.result/.test(JSON.stringify(s.env ?? {}) + (s.run ?? "")) && /exit 1/.test(s.run ?? ""))) out.push("slow does not fail where a job did not pass");
    for(const [id, job] of jobs(c)) if(id !== "slow" && job.needs !== undefined) out.push(`the job ${id} waits for another: only slow does`);
    return out;
  } },
  { group: "matrices", says: "the walks run in each of the languages of the layer, one job a language, and the breakages in parts 1 to N of N, each once, with the same N in the command", check(c) {
    const out = [], J = c.wf.jobs ?? {};
    const lang = J.walks?.strategy?.matrix?.lang;
    if(!same(lang, c.langs)) out.push(`the languages of the walks are ${JSON.stringify(lang)}, not ${JSON.stringify(c.langs)}`);
    if(!stepsOf(J.walks).some(s => /node tools\/checks\.cjs walks --lang \$\{\{ matrix\.lang \}\}\s*$/.test(s.run ?? ""))) out.push("the walks do not run in the language of the matrix");
    const run = stepsOf(J.breakages).map(s => /node tools\/checks\.cjs breakages --shard \$\{\{ matrix\.shard \}\}\/(\d+)\s*$/.exec(s.run ?? "")).find(Boolean);
    const shard = J.breakages?.strategy?.matrix?.shard;
    if(!run) out.push("the breakages do not run in the part of the matrix");
    else if(!same(shard, Array.from({ length: Number(run[1]) }, (_, k) => k + 1))) out.push(`the parts of the breakages are ${JSON.stringify(shard)}, not 1 to ${run[1]} once each`);
    for(const id of ["walks", "breakages"]) if(J[id]?.strategy?.["fail-fast"] !== false) out.push(`the matrix of ${id} stops at the first failure`);
    return out;
  } },
  { group: "pins", says: "every `uses` is pinned to a version (only the workspace's workflow is at main) or is the local action, which is there, and each job of the layer uses it after a checkout of the actions", check(c) {
    const out = [], uses = [];
    for(const [id, job] of jobs(c)) { if(job.uses !== undefined) uses.push([id, job.uses]); for(const s of stepsOf(job)) if(s.uses !== undefined) uses.push([id, s.uses]); }
    for(const s of c.action?.runs?.steps ?? []) if(s.uses !== undefined) uses.push(["the action", s.uses]);
    for(const [where, u] of uses) {
      if(u === WORKSPACE_WORKFLOW) continue;
      if(u.startsWith("./")) { if(!c.exists(u.replace(/^\.\/\.ci\//, "") + "/action.yml")) out.push(`${where} uses ${u}, which is not there`); continue; }
      if(!/^[\w.-]+\/[\w.-]+(\/[\w./-]+)?@(v\d+(\.\d+){0,2}|[0-9a-f]{40})$/.test(u)) out.push(`${where} uses ${u}, which is not pinned to a version`);
    }
    for(const id of ["smoke", ...SLOW_JOBS]) {
      const steps = stepsOf(c.wf.jobs?.[id]);
      const at = steps.findIndex(s => s.uses === "./.ci/.github/actions/workspace");
      const checked = steps.findIndex(s => /^actions\/checkout@/.test(s.uses ?? "") && s.with?.path === ".ci" && /^\.github\/actions\/?$/.test(s.with?.["sparse-checkout"] ?? ""));
      if(at < 0 || checked < 0 || checked > at) out.push(`the job ${id} does not check out the actions into .ci and then use the workspace action`);
    }
    return out;
  } },
  { group: "action", says: "the action is composite, every `run` of it has a shell, and its steps are the workspace's own: TonkaJSX and the app checked out, the library, Node 24 with its cache, npm ci, the libraries of the walks, in the versions of the workspace's workflow", check(c) {
    const out = [], steps = c.action?.runs?.steps ?? [];
    if(c.action?.runs?.using !== "composite") out.push("the action is not composite");
    steps.forEach((s, n) => { if(s.run !== undefined && !s.shell) out.push(`step ${n + 1} of the action runs with no shell`); });
    const has1 = (test) => steps.some(test);
    if(!has1(s => /^actions\/checkout@/.test(s.uses ?? "") && s.with?.repository === "Xaeian/TonkaJSX")) out.push("the action does not check out TonkaJSX");
    if(!has1(s => /^actions\/checkout@/.test(s.uses ?? "") && !s.with?.repository && /^tonka\/\$\{\{ github\.event\.repository\.name \}\}$/.test(s.with?.path ?? ""))) out.push("the action does not check out the app into the folder of its name in TonkaJSX");
    if(!has1(s => /lib\.tonkajsx\.com\/list\.txt/.test(s.run ?? ""))) out.push("the action does not fetch the library");
    if(!has1(s => /^actions\/setup-node@/.test(s.uses ?? "") && s.with?.["node-version"] === 24 && s.with?.cache === "npm")) out.push("the action does not set up Node 24 with the cache of npm");
    if(!has1(s => /^npm ci\s*$/.test(s.run ?? ""))) out.push("the action does not run npm ci");
    if(!has1(s => /node tools\/checks\.cjs --fetch-libs\s*$/.test(s.run ?? ""))) out.push("the action does not fetch the libraries of the walks");
    if(c.workspace) {
      const theirs = Object.fromEntries((c.workspace.jobs?.test?.steps ?? []).filter(s => s.uses).map(s => [s.uses.split("@")[0], s.uses]));
      for(const s of steps) if(s.uses && theirs[s.uses.split("@")[0]] && theirs[s.uses.split("@")[0]] !== s.uses) out.push(`the action uses ${s.uses}, the workspace's workflow ${theirs[s.uses.split("@")[0]]}`);
      const node = (c.workspace.jobs?.test?.steps ?? []).find(s => /^actions\/setup-node@/.test(s.uses ?? ""))?.with?.["node-version"];
      if(node !== undefined && steps.find(s => /^actions\/setup-node@/.test(s.uses ?? ""))?.with?.["node-version"] !== node) out.push(`the action sets up Node ${steps.find(s => /^actions\/setup-node@/.test(s.uses ?? ""))?.with?.["node-version"]}, the workspace's workflow ${node}`);
    }
    return out;
  } },
  { group: "slowScript", says: "the script of the job slow reads the results of the jobs it waits for, fails for every result but success and for any number of results other than that of its jobs, and swallows no failure", check(c) {
    const slow = c.wf.jobs?.slow, steps = stepsOf(slow), wants = [].concat(slow?.needs ?? []).length;
    const step = steps.find(s => /needs\.\*\.result/.test(JSON.stringify(s.env ?? {}) + (s.run ?? "")));
    if(!step) return ["slow has no step which reads needs.*.result"];
    const out = [], run = uncommented(String(step.run ?? ""));
    if(!/join\(\s*needs\.\*\.result\s*,/.test(JSON.stringify(step.env ?? {}) + run)) out.push("slow does not read the results as join(needs.*.result, …)");
    if(!/\[\s*"\$result"\s*!=\s*"?success"?\s*\]\s*;\s*then[\s\S]*?\bexit\s+1\b/.test(run)) out.push("slow does not fail for every result which is not success");
    const count = /\[\s*"\$#"\s*-ne\s*(\d+)\s*\]\s*;\s*then[\s\S]*?\bexit\s+1\b/.exec(run);
    if(!count || Number(count[1]) !== wants) out.push(`slow does not fail where the number of results is not ${wants}, the number of the jobs it waits for`);
    if(/\|\|\s*(true|:|exit\s+0)\b|;\s*true\b|\bexit\s+0\b|\bset\s+\+e\b|\btrap\b/.test(run)) out.push("a failure is swallowed in the script of slow");
    if(steps.some(s => s.if !== undefined)) out.push("a step of slow has a condition of its own");
    return out;
  } },
  { group: "failing", says: "nothing fails and goes on: no job and no step has continue-on-error, no step is run after a failure or a cancel, and only the job slow runs whatever its jobs came to", check(c) {
    const out = [], after = /\b(always|failure|cancelled)\(\)/;
    if(/\bcontinue-on-error\b/.test(uncommented(c.text) + "\n" + uncommented(c.actionText))) out.push("continue-on-error is written");
    const stepProblems = (where, list) => list.flatMap(s => [...(s["continue-on-error"] !== undefined ? [`a step of ${where} has continue-on-error`] : []),
      ...(after.test(s.if ?? "") ? [`a step of ${where} is run after a failure or a cancel`] : [])]);
    for(const [id, job] of jobs(c)) {
      if(job["continue-on-error"] !== undefined) out.push(`the job ${id} has continue-on-error`);
      if(id !== "slow" && after.test(job.if ?? "")) out.push(`the job ${id} runs whatever the jobs before it came to`);
      out.push(...stepProblems(`the job ${id}`, stepsOf(job)));
    }
    out.push(...stepProblems("the action", c.action?.runs?.steps ?? []));
    return out;
  } },
  { group: "commands", says: "each job of the layer does one thing besides setting up its workspace: the command of its layer and nothing round it (smoke walks project in English, walks the language of its matrix, probes, breakages the part of its matrix)", check(c) {
    const out = [], J = c.wf.jobs ?? {};
    const WANT = { smoke: /^node tools\/checks\.cjs walks project --lang en$/, walks: /^node tools\/checks\.cjs walks --lang \$\{\{ matrix\.lang \}\}$/,
      probes: /^node tools\/checks\.cjs probes$/, breakages: /^node tools\/checks\.cjs breakages --shard \$\{\{ matrix\.shard \}\}\/\d+$/ };
    for(const [id, want] of Object.entries(WANT)) {
      const steps = stepsOf(J[id]), runs = steps.filter(s => s.run !== undefined);
      if(runs.length !== 1 || !want.test(String(runs[0].run).trim())) out.push(`the job ${id} does not run its one command: ${runs.map(s => JSON.stringify(String(s.run).trim())).join(", ") || "no command"}`);
      if(steps.filter(s => s.run === undefined).some(s => !/^actions\/checkout@|^\.\/\.ci\/\.github\/actions\/workspace$/.test(s.uses ?? ""))) out.push(`the job ${id} has a step which is neither the checkout nor the workspace`);
    }
    return out;
  } },
];

const here = (file) => fs.existsSync(path.join(APP, file));
const real = { wf, action, text: wfText, actionText, langs: layer.LANGS, exists: here, workspace };
const problemsOf = (group, c) => RULES.find(r => r.group === group).check(c);
for(const rule of RULES) ok(`${rule.says[0].toUpperCase()}${rule.says.slice(1)}`, !problemsOf(rule.group, real).length, problemsOf(rule.group, real).join(" | "));

// ---- each rule is shown to find the faults made up for it, on a copy of what the files hold
const clone = (x) => JSON.parse(JSON.stringify(x));
/** A made-up fault: `[the group, what is wrong, how the copy is spoiled, a part of what the rule says]`. */
const FAULTS = [
  ["triggers", "a trigger more", (c) => { c.wf.on.schedule = [{ cron: "0 3 * * *" }]; }, "the triggers are"],
  ["triggers", "no run by hand", (c) => { delete c.wf.on.workflow_dispatch; }, "the triggers are"],
  ["triggers", "a pull request to any branch", (c) => { delete c.wf.on.pull_request.branches; }, "not to main alone"],
  ["triggers", "a push to main alone", (c) => { c.wf.on.push.branches = ["main"]; }, "push is not on every branch"],
  ["safety", "pull_request_target", (c) => { c.text += "\n  pull_request_target:\n"; }, "pull_request_target is used"],
  ["safety", "a secret", (c) => { c.text += "\n      token: ${{ secrets.TOKEN }}\n"; }, "secrets are named"],
  ["safety", "a file of data/", (c) => { c.actionText += "\n      run: cat data/wallet.json\n"; }, "a file of data/ is named"],
  ["safety", "the right to write", (c) => { c.wf.permissions = { contents: "write" }; }, "permissions are not contents: read"],
  ["safety", "a job with permissions of its own", (c) => { c.wf.jobs.smoke.permissions = { contents: "write" }; }, "has permissions of its own"],
  ["safety", "a run which does not give way to a newer one", (c) => { c.wf.concurrency["cancel-in-progress"] = false; }, "does not take the place"],
  ["limits", "a job with no time limit", (c) => { delete c.wf.jobs.smoke["timeout-minutes"]; }, "the job smoke has no time limit"],
  ["limits", "a time limit of a week", (c) => { c.wf.jobs.breakages["timeout-minutes"] = 10080; }, "the job breakages has no time limit"],
  ["limits", "a job which calls another workflow", (c) => { c.wf.jobs.test.uses = "someone/else/.github/workflows/x.yml@v1"; }, "not the workspace's workflow alone"],
  ["push", "a smoke which is not for a push", (c) => { delete c.wf.jobs.smoke.if; }, "smoke is not for a push alone"],
  ["push", "walks which run on a push", (c) => { delete c.wf.jobs.walks.if; }, "walks is not kept from a push"],
  ["push", "a slow which runs on a push", (c) => { c.wf.jobs.slow.if = "always()"; }, "slow is not kept from a push"],
  ["push", "tests which do not run on a run by hand", (c) => { c.wf.jobs.test.if = "github.event_name == 'push'"; }, "test is not for every run"],
  ["push", "a smoke which walks another walk", (c) => { c.wf.jobs.smoke.steps.at(-1).run = "node tools/checks.cjs walks tabs --lang en"; }, "smoke does not run the walk project"],
  ["slow", "no job slow", (c) => { delete c.wf.jobs.slow; }, "there is no job slow"],
  ["slow", "a slow which does not wait for the probes", (c) => { c.wf.jobs.slow.needs = c.wf.jobs.slow.needs.filter(n => n !== "probes"); }, "slow waits for"],
  ["slow", "a slow which waits for the smoke too", (c) => { c.wf.jobs.slow.needs.push("smoke"); }, "slow waits for"],
  ["slow", "a slow which is not named slow", (c) => { c.wf.jobs.slow.name = "all"; }, "not named slow"],
  ["slow", "a slow which does not run when a job failed", (c) => { c.wf.jobs.slow.if = "github.event_name != 'push'"; }, "does not run whatever"],
  ["slow", "a slow which never fails", (c) => { c.wf.jobs.slow.steps = [{ run: "echo done" }]; }, "does not fail where a job did not pass"],
  ["slow", "another job which waits for the layer", (c) => { c.wf.jobs.smoke.needs = ["test"]; }, "the job smoke waits for another"],
  ["matrices", "a matrix without a language", (c) => { c.wf.jobs.walks.strategy.matrix.lang = ["en", "pl"]; }, "the languages of the walks are"],
  ["matrices", "walks which do not take the language of the matrix", (c) => { c.wf.jobs.walks.steps.at(-1).run = "node tools/checks.cjs walks --lang en"; }, "the walks do not run in the language"],
  ["matrices", "parts with a hole", (c) => { c.wf.jobs.breakages.strategy.matrix.shard = [1, 3, 4]; }, "the parts of the breakages are"],
  ["matrices", "a part twice", (c) => { c.wf.jobs.breakages.strategy.matrix.shard = [1, 2, 2, 4]; }, "the parts of the breakages are"],
  ["matrices", "a command of another number of parts than the matrix", (c) => { c.wf.jobs.breakages.steps.at(-1).run = "node tools/checks.cjs breakages --shard ${{ matrix.shard }}/5"; }, "the parts of the breakages are"],
  ["matrices", "a matrix which stops at the first failure", (c) => { delete c.wf.jobs.breakages.strategy["fail-fast"]; }, "the matrix of breakages stops"],
  ["pins", "an action at main", (c) => { c.wf.jobs.smoke.steps[0].uses = "actions/checkout@main"; }, "is not pinned to a version"],
  ["pins", "an action with no version", (c) => { c.action.runs.steps[0].uses = "actions/checkout"; }, "is not pinned to a version"],
  ["pins", "a local action which is not there", (c) => { c.exists = () => false; }, "which is not there"],
  ["pins", "a job which does not check the actions out first", (c) => { c.wf.jobs.probes.steps.shift(); }, "the job probes does not check out the actions"],
  ["pins", "a job which does not use the action", (c) => { c.wf.jobs.walks.steps = c.wf.jobs.walks.steps.filter(s => s.uses !== "./.ci/.github/actions/workspace"); }, "the job walks does not check out"],
  ["action", "an action which is not composite", (c) => { c.action.runs.using = "node24"; }, "the action is not composite"],
  ["action", "a step with no shell", (c) => { delete c.action.runs.steps.find(s => s.run).shell; }, "runs with no shell"],
  ["action", "no checkout of TonkaJSX", (c) => { c.action.runs.steps.shift(); }, "does not check out TonkaJSX"],
  ["action", "no fetch of the libraries of the walks", (c) => { c.action.runs.steps.pop(); }, "does not fetch the libraries of the walks"],
  ["action", "another Node than 24", (c) => { c.action.runs.steps.find(s => /setup-node/.test(s.uses ?? "")).with["node-version"] = 20; }, "does not set up Node 24"],
  ["action", "another version of an action than the workspace's", (c) => { c.action.runs.steps[0].uses = "actions/checkout@v6"; }, "the workspace's workflow"],
  ["slowScript", "a test of failure alone in the place of one of not success", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace("!= success", "= failure"); }, "does not fail for every result which is not success"],
  ["slowScript", "a test of not failure", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace("!= success", "!= failure"); }, "does not fail for every result which is not success"],
  ["slowScript", "a loop which does not exit", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace(/(echo "the slow layer did not pass")\n\s*exit 1/, "$1"); }, "does not fail for every result which is not success"],
  ["slowScript", "an exit with 0 before the loop", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace("set -- $RESULTS", "set -- $RESULTS\nexit 0"); }, "a failure is swallowed"],
  ["slowScript", "a failure of the loop which is made true", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace("done\n", "done || true\n"); }, "a failure is swallowed"],
  ["slowScript", "errors which are switched off", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = "set +e\n" + s.run; }, "a failure is swallowed"],
  ["slowScript", "no check of the number of results, so that an empty list passes", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace(/if \[ "\$#" -ne 4 \]; then[\s\S]*?\n\s*fi\n/, ""); }, "does not fail where the number of results is not"],
  ["slowScript", "a number of results which is not that of the jobs", (c) => { const s = c.wf.jobs.slow.steps[0]; s.run = s.run.replace("-ne 4", "-ne 5"); }, "does not fail where the number of results is not"],
  ["slowScript", "a step with a condition of its own", (c) => { c.wf.jobs.slow.steps[0].if = "success()"; }, "has a condition of its own"],
  ["slowScript", "results which are not those of every job", (c) => { c.wf.jobs.slow.steps[0].env.RESULTS = "${{ needs.walks.result }}"; }, "reads needs.*.result"],
  ["failing", "a job which goes on after a failure", (c) => { c.wf.jobs.walks["continue-on-error"] = true; }, "the job walks has continue-on-error"],
  ["failing", "a step of the action which goes on after a failure", (c) => { c.action.runs.steps.at(-1)["continue-on-error"] = true; }, "a step of the action has continue-on-error"],
  ["failing", "a step which is run after a failure", (c) => { c.wf.jobs.breakages.steps.at(-1).if = "always()"; }, "is run after a failure or a cancel"],
  ["failing", "a job of the layer which runs whatever the jobs before it came to", (c) => { c.wf.jobs.walks.if = "always() && github.event_name != 'push'"; }, "runs whatever the jobs before it came to"],
  ["failing", "continue-on-error given by an expression", (c) => { c.text += "\n    continue-on-error: ${{ matrix.lang == 'pt' }}\n"; }, "continue-on-error is written"],
  ["commands", "probes which only echo", (c) => { c.wf.jobs.probes.steps.at(-1).run = "echo probes"; }, "the job probes does not run its one command"],
  ["commands", "probes which go on whatever the command did", (c) => { c.wf.jobs.probes.steps.at(-1).run = "node tools/checks.cjs probes || true"; }, "the job probes does not run its one command"],
  ["commands", "a second command in a job", (c) => { c.wf.jobs.probes.steps.push({ run: "echo done" }); }, "the job probes does not run its one command"],
  ["commands", "walks of one language alone", (c) => { c.wf.jobs.walks.steps.at(-1).run = "node tools/checks.cjs walks --lang en"; }, "the job walks does not run its one command"],
  ["commands", "a smoke which walks another walk", (c) => { c.wf.jobs.smoke.steps.at(-1).run = "node tools/checks.cjs walks tabs --lang en"; }, "the job smoke does not run its one command"],
  ["commands", "breakages which go on whatever the command did", (c) => { c.wf.jobs.breakages.steps.at(-1).run += " || true"; }, "the job breakages does not run its one command"],
  ["commands", "a job with no command", (c) => { c.wf.jobs.breakages.steps.pop(); }, "the job breakages does not run its one command: no command"],
  ["commands", "a step which is neither the checkout nor the workspace", (c) => { c.wf.jobs.smoke.steps.splice(1, 0, { uses: "actions/setup-node@v7" }); }, "neither the checkout nor the workspace"],
];
// the workspace's workflow, as far as the rule of the versions reads it: a copy of the tree has none beside it, and the faults are no less found there
const MADE_UP_WORKSPACE = { jobs: { test: { steps: [{ uses: "actions/checkout@v7" }, { uses: "actions/setup-node@v7", with: { "node-version": 24 } }] } } };
const spoiled = (fault) => { const c = { ...clone({ wf, action, text: wfText, actionText }), langs: layer.LANGS, exists: here, workspace: workspace ?? MADE_UP_WORKSPACE }; fault[2](c); return problemsOf(fault[0], c); };
for(const rule of RULES) {
  const mine = FAULTS.filter(f => f[0] === rule.group);
  const missed = mine.filter(f => !spoiled(f).some(p => p.includes(f[3]))).map(f => f[1]);
  ok(`the rule about ${rule.group} finds every fault made up for it: ${mine.map(f => f[1]).join("; ")}`, mine.length >= 3 && !missed.length, missed.join(" | "));
}
ok("the made-up faults leave the real files alone: they are copies, and the files still pass every rule",
  RULES.every(rule => !problemsOf(rule.group, real).length) && RULES.every(rule => FAULTS.some(f => f[0] === rule.group)));
ok("where the workspace's workflow is not there (a copy of the tree) the rule of its versions is left, and the rest stands",
  !problemsOf("action", { ...real, workspace: null }).length && has(problemsOf("action", { ...real, workspace: null, action: { runs: { using: "composite", steps: [] } } }), "does not check out TonkaJSX"));

// ---- the script of slow, run: where a bash is, for every combination of the results of the jobs it waits for, and for lists of other lengths
/** A bash: Git's of the user or of the machine, the one beside the git on the path, one on the path (not the one of the system folder, which is the launcher of WSL), the usual ones elsewhere; null where there is none. */
function findBash() {
  const on = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const git = on.map(dir => path.join(dir, "git.exe")).find(p => fs.existsSync(p));
  const roots = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs"), git && path.resolve(path.dirname(git), "..", "..")]
    .filter(Boolean).flatMap(root => [path.join(root, "Git", "bin", "bash.exe"), path.join(root, "Git", "usr", "bin", "bash.exe"), path.join(root, "bin", "bash.exe")]);
  const elsewhere = [...on.filter(dir => !/[\\/]system32$/i.test(dir)).map(dir => path.join(dir, process.platform === "win32" ? "bash.exe" : "bash")), "/bin/bash", "/usr/bin/bash", "/usr/local/bin/bash"];
  return [...roots, ...elsewhere].find(p => fs.existsSync(p) && spawnSync(p, ["-c", "echo ok"], { encoding: "utf8" }).stdout?.trim() === "ok") ?? null;
}
const bash = findBash();
const STATES = ["success", "failure", "cancelled", "skipped"];
/** The lists of results the step may be given for `n` jobs: every combination of the four results, and lists of other lengths, the empty one too. */
const resultLists = (n) => {
  const out = [];
  const grow = (k, acc) => k === 0 ? out.push(acc.join(" ")) : STATES.forEach(s => grow(k - 1, [...acc, s]));
  grow(n, []);
  for(const k of [0, 1, 2, n - 1, n + 1, n + 2]) out.push(Array(k).fill("success").join(" "));
  return [...new Set(out)];
};
/** The lists of results, of `resultLists(n)`, for which the text `run` of a step ends with 0, as `bash` runs it (each in a shell of its own, the text as the step has it); none can be said where there is no bash. */
function endingWell(run, n) {
  const cases = resultLists(n);
  const program = `SCRIPT=$(cat <<'END_OF_THE_STEP'\n${run}\nEND_OF_THE_STEP\n)\nwhile IFS= read -r RESULTS; do ( eval "$SCRIPT" ) >/dev/null 2>&1; echo "$?|$RESULTS"; done <<'THE_CASES'\n${cases.join("\n")}\nTHE_CASES\n`;
  const r = spawnSync(bash, ["-s"], { input: program, encoding: "utf8", timeout: 120000 });
  const lines = r.stdout.replace(/\r/g, "").split("\n").filter(l => /^\d+\|/.test(l));
  if(lines.length !== cases.length) throw new Error(`the bash gave ${lines.length} answers to ${cases.length} lists: ${String(r.stderr).slice(0, 120)}`);
  return lines.filter(l => l.startsWith("0|")).map(l => l.slice(2));
}
const slowRun = wf.jobs.slow.steps.find(s => /needs\.\*\.result/.test(JSON.stringify(s.env ?? {}) + (s.run ?? ""))).run, jobsWaited = [].concat(wf.jobs.slow.needs).length;
const allWell = Array(jobsWaited).fill("success").join(" ");
ok("the script of slow, run by a bash for every combination of the four results of the four jobs it waits for and for lists of other lengths, the empty one too, ends with 0 for four successes and with 1 for every other list",
  !!bash && same(endingWell(slowRun, jobsWaited), [allWell]), bash ? `${endingWell(slowRun, jobsWaited).length} lists end with 0` : "no bash was found (the places looked in: Git of the user and of the machine, the one beside git on the path, the path, /bin): the script of slow was not run");
const lastExit = slowRun.lastIndexOf("exit 1");
const letThrough = [slowRun.replace("!= success", "= failure"), slowRun.replace("!= success", "!= failure"), slowRun.replace("set -- $RESULTS", "set -- $RESULTS\nexit 0"),
  slowRun.slice(0, lastExit) + "true" + slowRun.slice(lastExit + "exit 1".length), slowRun.replace(/if \[ "\$#" -ne 4 \]; then[\s\S]*?\n\s*fi\n/, "")];
ok("the run of the script shows what the text rules say: a test of failure alone or of not failure, an exit with 0 before the loop, a loop which does not exit with 1 and no check of the number of results (an empty list passes) each let a list through which is not four successes",
  !!bash && letThrough.every(run => run !== slowRun && !same(endingWell(run, jobsWaited), [allWell])), bash ? "" : "no bash was found: the spoiled scripts were not run");
// the `exit 1` of the loop leaves the shell, whatever follows the loop and whatever the options: only the text rule holds these two, and the run says they would not have shown
const quiet = [slowRun.replace("done\n", "done || true\n"), "set +e\n" + slowRun];
ok("a failure made true at the end of the loop, and errors switched off, change nothing in a run of this script, so the text rule is what holds them, and each of them is found by it",
  !!bash && quiet.every(run => run !== slowRun && same(endingWell(run, jobsWaited), [allWell])), bash ? "" : "no bash was found: the spoiled scripts were not run");

// ---------------------------------------------------------------- the parts of the faults
const all = layer.breakageEntries();
const names = (list) => list.map(e => `${e.kind} ${e.name}`);
const sizes = (n) => Array.from({ length: n }, (_, k) => layer.shardOf(all, { k: k + 1, n }).length);
ok("the parts 1 to N of the faults are together exactly the list, each fault once and none in two parts, in the order of the list, for any N",
  all.length > 500 && [1, 2, 3, 4, 5, 7, 10, 64].every(n => {
    const parts = Array.from({ length: n }, (_, k) => layer.shardOf(all, { k: k + 1, n }));
    const merged = parts.flat();
    return merged.length === all.length && new Set(names(merged)).size === all.length && new Set(names(all)).size === all.length
      && same(names(merged.slice().sort((a, b) => all.indexOf(a) - all.indexOf(b))), names(all)) && parts.every(p => same(p, p.slice().sort((a, b) => all.indexOf(a) - all.indexOf(b))))
      && Math.max(...sizes(n)) - Math.min(...sizes(n)) <= 1;
  }));
ok("one part of one is the whole list, and the parts of four hold every fourth fault from the first, the second, the third and the fourth",
  same(layer.shardOf(all, { k: 1, n: 1 }), all) && [1, 2, 3, 4].every(k => same(layer.shardOf(all, { k, n: 4 }), all.filter((_, i) => i % 4 === k - 1))) && layer.shardOf(all, { k: 2, n: 4 }).length >= Math.floor(all.length / 4));
ok("a part is read from K/N with whole numbers and 1 <= K <= N, and anything else is refused in a sentence of the layer",
  same(layer.parseShard("1/4"), { k: 1, n: 4 }) && same(layer.parseShard("4/4"), { k: 4, n: 4 }) && same(layer.parseShard("12/30"), { k: 12, n: 30 })
  && ["0/4", "5/4", "a/b", "1/0", "", "1/4/2", "-1/4", "1.5/4", " 1/4", "1/ 4", "1\\4", undefined, null].every(v => { try { layer.parseShard(v); return false; } catch(e) { return e instanceof layer.Missing && /--shard wants K\/N/.test(e.message); } }));

const tool = path.join(APP, "tools", "checks.cjs");
const tooled = (...args) => { const r = spawnSync(process.execPath, [tool, ...args], { cwd: APP, encoding: "utf8", timeout: 60000 }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
const listed = (...args) => { const r = tooled("breakages", ...args, "--list"); return { ...r, count: Number(/^(\d+) breakages/.exec(r.out)?.[1]), lines: r.out.split("\n").filter(l => l.startsWith("  [")) }; };
const whole = listed();
const four = [1, 2, 3, 4].map(k => listed("--shard", `${k}/4`));
ok("the tool says by --list which faults a part holds: the four parts add up to the whole list, with every fault once, and the count it gives is the count of its lines",
  whole.code === 0 && whole.count === all.length && whole.lines.length === all.length && four.every(p => p.code === 0 && p.count === p.lines.length)
  && four.reduce((sum, p) => sum + p.count, 0) === whole.count && new Set(four.flatMap(p => p.lines)).size === whole.count && same(four.flatMap(p => p.lines).sort(), whole.lines.slice().sort()),
  `${whole.count}: ${four.map(p => p.count).join(" + ")}`);
const naming = listed("browser:", "--shard", "2/3");
ok("a name and a part go together: the part holds every third of the faults the name selects", naming.code === 0 && naming.count === layer.shardOf(layer.breakageEntries({ name: "browser:" }), { k: 2, n: 3 }).length && naming.count > 0
  && naming.lines.every(l => l.includes("browser:")));
const refusals = [["--shard", "0/4"], ["--shard", "5/4"], ["--shard", "a/b"], ["--shard", "1/0"], ["--shard"], ["--shard", "--jobs", "2"], ["--shard", ""]].map(extra => tooled("breakages", ...extra));
ok("the tool refuses a part which is none, in a sentence and with code 2, before it runs anything: 0/4, 5/4, a/b, 1/0, none, a flag in its place, empty",
  refusals.every(r => r.code === 2 && /--shard wants K\/N/.test(r.out) && !/== breakages|passed|FAIL/.test(r.out)), refusals.map(r => `${r.code}: ${r.out.slice(0, 60)}`).join(" | "));
const stray = [tooled("walks", "--shard", "1/4"), tooled("probes", "--shard", "1/4"), tooled("all", "--shard", "1/4"), tooled("walks", "--list")];
ok("a part and a list go with the breakages alone: with the walks, the probes or all the tool refuses them with code 2", stray.every(r => r.code === 2 && /goes with breakages/.test(r.out)), stray.map(r => `${r.code}: ${r.out.slice(0, 60)}`).join(" | "));
ok("a part which holds no fault is refused, not run as nothing: a name which selects one fault, in the second of four parts",
  (() => { const r = listed("browser: Browser.can says yes to everything", "--shard", "2/4"); return r.code === 2 && /holds no entry/.test(r.out); })());

// ---------------------------------------------------------------- the copy of the tree a breakage runs on
// what the tools keep in the project's folder (git, Claude Code: a lock of a session lies in `.claude/`) is no part of it. The rule is held here, not in
// the suite `checks`: that one is never tried against a fault (a fault made in a copy always breaks it), so it could notice nothing of `layer.cjs`
const copiedOf = (tree, dir = "") => (tree[dir] ?? []).flatMap(name => {
  const p = (dir ? dir + "/" : "") + name.replace(/\/$/, "");
  return !layer.copied(p) ? [] : name.endsWith("/") ? copiedOf(tree, p) : [p];
});
ok("the copy of the tree for a breakage leaves out the folders of the tools (git, .claude with the lock of a session), the libraries' cache, the scratch of the tests, node_modules and the owner's data, and takes the rest",
  copiedOf({ "": [".claude/", ".git/", "data/", "node_modules/", "scripts/", ".checks/", ".tests/", "app.html"], ".claude": ["scheduled_tasks.lock"], ".git": ["HEAD"], data: ["wallet.json"],
    node_modules: ["x/"], "node_modules/x": ["index.js"], scripts: ["a.js"], ".checks": [".cache/", "layer.cjs"], ".checks/.cache": ["babel.js"], ".tests": [".run/", "a.test.cjs"], ".tests/.run": ["scratch"] }).join()
  === "scripts/a.js,.checks/layer.cjs,.tests/a.test.cjs,app.html"
  && layer.copied("") && layer.copied("scripts") && !layer.copied(".claude") && !layer.copied(".git"));

done();
