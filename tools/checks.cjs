// tools/checks.cjs
//
// The slow checks beside `tonka test`: the walks of the page in a headless browser, the random probes and the deliberate
// breakages (`.checks/`). It is no part of `tonka test`: it needs a browser and time. Prints a line for each check
// (`  ok   name` or `  FAIL name`, the failed one with what failed under it) and a summary of each layer with its time;
// ends with 0 when all passed, with 1 when anything failed or broke off, with 2 when it cannot run (no browser, no libraries).
// usage: node tools/checks.cjs <walks|probes|breakages|all> [name] [--lang en|pl|pt] [--runs N] [--jobs N] [--shard K/N] [--list]
//        --shard K/N  (breakages only) the K-th of N parts of the faults, every N-th from the K-th: the parts 1 to N hold each fault once
//        --list       (breakages only) says which faults a name and a shard select and runs none
//        node tools/checks.cjs --fetch-libs      (the one time it touches the network: the page's libraries into .checks/.cache)

const os = require("node:os");
const path = require("node:path");

const layer = require(path.join(__dirname, "..", ".checks", "layer.cjs"));
const harness = require(path.join(__dirname, "..", ".checks", "harness.cjs"));

const args = process.argv.slice(2);
const flags = new Set(["--lang", "--runs", "--jobs", "--shard"]);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith("--") && !flags.has(args[i - 1]));
const [what, name] = positional;
const LAYERS = ["walks", "probes", "breakages"];
const usage = "usage: node tools/checks.cjs <walks|probes|breakages|all> [name] [--lang en|pl|pt] [--runs N] [--jobs N] [--shard K/N] [--list]  |  --fetch-libs";

const lang = option("--lang");
const jobs = Number(option("--jobs")) || Math.max(2, Math.floor(os.cpus().length / 4));
const runs = option("--runs") ? Number(option("--runs")) : null;
const say = (status, text, details = []) => {
  console.log(`  ${status === "ok" ? "ok  " : "FAIL"} ${text}`);
  for(const d of details.slice(0, 6)) console.log(`       ${String(d).slice(0, 300)}`);
};

(async () => {
  if(args.includes("--fetch-libs")) {
    const got = await harness.fetchLibraries();
    console.log(`fetched into .checks/.cache: ${got.map(l => `${l.file} (${l.url})`).join(", ")}`);
    if(!what) return 0;
  }
  if(!LAYERS.includes(what) && what !== "all") { console.log(usage); return 2; }
  if(lang && !layer.LANGS.includes(lang)) { console.log(`no such language: ${lang}; ${usage}`); return 2; }
  const chosen = what === "all" ? LAYERS : [what];
  if(what === "all" && name) { console.log(`a name goes with one layer, not with all; ${usage}`); return 2; }
  // a part of the faults, or a list of them: said before anything is run, and refused in a sentence where it is not right
  const given = args.includes("--shard");
  if((given || args.includes("--list")) && what !== "breakages") { console.log(`${given ? "--shard" : "--list"} goes with breakages; ${usage}`); return 2; }
  const raw = given ? args[args.indexOf("--shard") + 1] : undefined;
  const shard = given ? layer.parseShard(raw !== undefined && raw.startsWith("--") ? undefined : raw) : null;
  if(args.includes("--list")) {
    const { entries } = await layer.breakages({ name, shard, dry: true, emit: say });
    console.log(`${entries.length} breakages${shard ? ` in the part ${shard.k}/${shard.n}` : ""}`);
    for(const e of entries) console.log(`  [${e.kind}] ${e.name}`);
    return 0;
  }
  if(what === "all" || what === "walks") layer.needBrowser(); // said at once, before the first probe has run
  let failed = 0;
  const lines = [];
  for(const l of chosen) {
    console.log(`\n== ${l}`);
    const r = await layer[l]({ name, lang, runs, jobs, shard, emit: say });
    failed += r.failed;
    lines.push(`${l}: ${r.passed} passed, ${r.failed} failed, ${layer.seconds(r.ms)}`);
  }
  console.log(`\n${lines.join("\n")}`);
  console.log(failed ? `\n${failed} failed` : "\nall good");
  return failed ? 1 : 0;
})().then(code => process.exit(code), e => {
  if(e instanceof layer.Missing) { console.log(e.message); process.exit(2); }
  console.log(`${e.stack || e.message}`);
  process.exit(1);
});
