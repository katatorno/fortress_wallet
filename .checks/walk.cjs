// .checks/walk.cjs
//
// One walk in one language, in a process of its own: opens the page of a tree in a headless browser (`harness.cjs`),
// hands it to the walk of `.checks/walks/<name>.cjs`, and prints a line a check, then `all good` or the number which
// failed. A walk which breaks off says so ("THE WALK BROKE") and counts as failed: a walk which stops is no pass.
// usage: node .checks/walk.cjs <name> [--lang en|pl|pt] [--app <tree>] [--limit <seconds>]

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
let page = null; // the page of the walk, so that the browser is closed when the walk runs out of time

/** The names of the walks: the files of `.checks/walks`. */
const walks = () => fs.readdirSync(path.join(__dirname, "walks")).filter(f => f.endsWith(".cjs")).map(f => f.replace(/\.cjs$/, "")).sort();

async function main() {
  if(!name || !walks().includes(name)) throw new Error(`no such walk: ${name}; there are ${walks().join(", ")}`);
  const walk = require(path.join(__dirname, "walks", `${name}.cjs`));
  const h = page = await harness.open({ app, lang, scratch: fs.mkdtempSync(path.join(os.tmpdir(), "fw-walk-")), keepProjectWindow: walk.keepProjectWindow === true });
  let result;
  try { await walk(h); }
  finally { result = await h.finish().catch(e => { console.log(`THE WALK BROKE in its end: ${e.message}`); return { failed: 1 }; }); }
  console.log(`\n${result.failed ? result.failed + " FAILED" : "all good"}`);
  process.exit(result.failed ? 1 : 0);
}

setTimeout(async () => {
  console.log(`THE WALK BROKE: it did not end in ${limit} s`);
  await Promise.race([page?.closeAll(), new Promise(r => setTimeout(r, 8000))]).catch(() => {});
  console.log("\n1 FAILED");
  process.exit(1);
}, limit * 1000).unref();

main().catch(e => { console.log(`THE WALK BROKE: ${e.stack || e.message}`); console.log("\n1 FAILED"); process.exit(1); });
