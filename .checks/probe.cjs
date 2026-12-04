// .checks/probe.cjs
//
// What a random probe stands on: the options it is given (`--runs`, `--seed`, `--app`), a generator which gives the same
// run for the same seed, the logic of the tree under test, and the lines it prints (`  ok   what` or `  FAIL what`, then
// `all good` or the number which failed; a probe which ends before its last line says so and counts as failed).

"use strict";
const path = require("node:path");

/** A generator of numbers in [0, 1) which gives the same run for the same seed (mulberry32). */
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Starts a probe: reads the options and loads the logic.
 * @param {{runs?: number, seed?: number}} defaults  the number of runs and the seed when none is given
 * @returns {{core: object, app: string, runs: number, seed: number, rnd: function, pick: function, int: function, say: function,
 *   show: function, thin: function, done: function}}  `rnd()` in [0, 1), `pick(list)` one of a list, `int(n)` a whole number below `n`,
 *   `say(good, what)` one line, `show(list)` what is under a failed line, `thin(seen, need, min)` the classes of `need` of which a
 *   tally `seen` has fewer than `min` cases (none for a run under 200: a class may then be missing by chance), `done()` the last line and the exit code
 */
function start({ runs: defaultRuns = 1000, seed = 1 } = {}) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : fallback; };
  const appOption = args.indexOf("--app");
  const app = path.resolve(appOption >= 0 ? args[appOption + 1] : path.join(__dirname, ".."));
  const core = require(path.join(app, "tools", "wallet.cjs")).loadCore();
  const rnd = generator(option("--seed", seed));
  const runs = option("--runs", defaultRuns);
  let failed = 0, ended = false;
  process.on("exit", () => { if(!ended) console.log("\nTHE PROBE ENDED BEFORE ITS LAST LINE"); });
  return {
    core, app, runs, seed: option("--seed", seed), rnd,
    pick: (list) => list[Math.floor(rnd() * list.length)],
    int: (n) => Math.floor(rnd() * n),
    say: (good, what) => { if(!good) failed++; console.log(`  ${good ? "ok  " : "FAIL"} ${what}`); },
    thin: (seen, need, min) => (runs < 200 ? [] : need.filter(k => (seen[k] || 0) < min)),
    show: (off) => off.length ? `\n       ${[...new Set(off)].slice(0, 5).join("\n       ")}\n       (${off.length} in all)` : "",
    done: () => { ended = true; console.log(failed ? `\n${failed} FAILED` : "\nall good"); process.exit(failed ? 1 : 0); },
  };
}

module.exports = { start, generator };
