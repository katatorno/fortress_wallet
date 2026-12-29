// .checks/walk.cjs
//
// One walk in one language, in a process of its own: opens the page of a tree in a headless browser (`harness.cjs`),
// hands it to the walk of `.checks/walks/<name>.cjs`, and prints a line a check, then `all good` or the number which
// failed. A walk which breaks off says so ("THE WALK BROKE") and counts as failed: a walk which stops is no pass.
// With `--stop-first` (the run of a fault) the walk ends at its first failed check, and that is its verdict.
// usage: node .checks/walk.cjs <name> [--lang en|pl|pt] [--app <tree>] [--limit <seconds>] [--stop-first]

"use strict";
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const harness = require("./harness.cjs");

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const name = args[0];
const lang = option("--lang", "en");
const app = path.resolve(option("--app", path.join(__dirname, "..")));
const limit = Number(option("--limit", 300));
const stopFirst = args.includes("--stop-first");
let page = null; // the page of the walk, so that the browser is closed when the walk runs out of time

/** The names of the walks: the files of `.checks/walks`. */
const walks = () => fs.readdirSync(path.join(__dirname, "walks")).filter(f => f.endsWith(".cjs")).map(f => f.replace(/\.cjs$/, "")).sort();

/**
 * A walk on the page `h`, and its verdict: the walk, then the end of every walk (`h.finish`: the console, the requests,
 * the wallet), then `all good` or the number which failed. A walk which stopped at its first failed check has its verdict
 * already: the browser is closed and nothing more is asked of it. Any other error of a walk goes to the caller.
 * @param {(h: object) => Promise<void>} walk
 * @param {object} h  what `harness.open` gives
 * @returns {Promise<number>} the exit code: 0 where nothing failed
 */
async function run(walk, h, print = console.log) {
  let result, stopped = false;
  try { await walk(h); }
  catch(e) {
    if(!(e instanceof harness.Stopped)) throw e;
    stopped = true;
  }
  finally {
    h.toTheEnd();
    result = stopped ? await h.closeAll().then(() => h.counts())
      : await h.finish().catch(e => { print(`THE WALK BROKE in its end: ${e.message}`); return { failed: 1 }; });
  }
  print(`\n${result.failed ? result.failed + " FAILED" : "all good"}`);
  return result.failed ? 1 : 0;
}

async function main() {
  if(!name || !walks().includes(name)) throw new Error(`no such walk: ${name}; there are ${walks().join(", ")}`);
  const walk = require(path.join(__dirname, "walks", `${name}.cjs`));
  const h = page = await harness.open({ app, lang, scratch: fs.mkdtempSync(path.join(os.tmpdir(), "fw-walk-")), keepProjectWindow: walk.keepProjectWindow === true, stopFirst });
  process.exit(await run(walk, h));
}

module.exports = { run };

if(require.main === module) {
  setTimeout(async () => {
    console.log(`THE WALK BROKE: it did not end in ${limit} s`);
    await Promise.race([page?.closeAll(), new Promise(r => setTimeout(r, 8000))]).catch(() => {});
    console.log("\n1 FAILED");
    process.exit(1);
  }, limit * 1000).unref();

  main().catch(e => { console.log(`THE WALK BROKE: ${e.stack || e.message}`); console.log("\n1 FAILED"); process.exit(1); });
}
