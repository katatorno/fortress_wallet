// .tests/check.cjs
//
// What every suite shares (it is no suite itself): `ok`, which counts a check and prints it as
// a line, `done`, which prints the summary and ends the process, a guard which says so when
// a suite ends before its `done`, and the few helpers the suites of the wallet logic use.

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP } = require("../tools/wallet.cjs");

let pass = 0, fail = 0, finished = false;
// a run of a fault (the slow layer) ends a suite at its first failed check, as `done` ends it: the fault is noticed, and the rest adds nothing
const stopFirst = process.env.FORTRESS_STOP_FIRST === "1";

/** Counts a check and prints it as `  ok   name` or `  FAIL name`, with `detail` under a failed one; a failed one ends a suite which is told to stop. */
function ok(name, cond, detail = "") {
  if(cond) pass++; else fail++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${cond || !detail ? "" : "\n       " + detail}`);
  if(!cond && stopFirst) done();
}

/** Prints how many checks passed and failed, and ends the process: with 1 when one failed. */
function done() {
  finished = true;
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

// a suite which waits for what never comes leaves Node nothing to do, and it would end well
process.on("exit", () => {
  if(finished) return;
  console.log("  FAIL the suite ran to its end");
  process.exitCode = 1;
});

/** Whether two numbers differ by no more than `tol`. */
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

/**
 * The helpers on the wallet logic `core` (what `loadCore()` gives) which several suites use.
 * `example()` is a fresh copy of the example wallet, `asset(d, id)` an instrument of one,
 * `opens(d)` whether it would open, `refusal(fn, start)` the key of the refusal `fn` makes
 * on a fresh wallet, `null` when it saved, and "data changed" when a refusal changed the wallet.
 */
function helpers(core) {
  const { Rules, WalletFile } = core;
  const example = () => WalletFile.parse(readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
  const asset = (d, id) => d.assets.find(a => a.id === id);
  const opens = (d) => !WalletFile.check(d).length;
  function refusal(fn, start = example) {
    const d = start();
    const before = JSON.stringify(d);
    try { fn(d); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  }
  return { example, asset, opens, refusal };
}

module.exports = { ok, done, near, helpers };
