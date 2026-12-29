// tools/import-xtb.cjs
//
// Puts an XTB account export (.xlsx, or the zip XTB wraps it in) into a wallet: a transaction per lot
// bought and sold, the account's cash with its log, the prices paid as price points and the broker's
// current prices. Running it again replaces what an earlier run brought in. The page does the same
// from the Market tab; both read the file with `Xlsx` and import with `Xtb` (scripts/core), and what is
// here is the file, the arguments and what is printed. A refusal is printed in the wallet's language, and
// nothing is written.
//
//   node tools/import-xtb.cjs <export.xlsx> <wallet.json> [--dry-run]

const fs = require("node:fs");
const { Rules, Texts, WalletFile, Xlsx, Xtb, openOrStop, save } = require("./wallet.cjs");

async function main() {
  const [source, target] = process.argv.slice(2).filter(a => !a.startsWith("--"));
  if(!source || !target) { console.log("node tools/import-xtb.cjs <export.xlsx> <wallet.json> [--dry-run]"); process.exit(1); }
  const dry = process.argv.includes("--dry-run");
  const data = openOrStop(target);
  let done;
  try {
    const x = Xtb.read(await Xlsx.read(new Uint8Array(fs.readFileSync(source))));
    done = dry ? Xtb.preview(data, x) : Xtb.apply(data, x);
  }
  catch(e) {
    if(e instanceof Xlsx.Unreadable) console.log(Texts.tr(data, e.why));
    else if(e instanceof Rules.RuleError) console.log(Texts.tr(data, e.key, e.vars));
    else throw e;
    process.exit(1);
  }
  if(!dry) WalletFile.parse(WalletFile.serialize(data)); // the result must open
  console.log("ticker     | id     | quantity before → now | price");
  for(const r of done.rows) {
    if(r.now || r.before) console.log(`${r.ticker.padEnd(10)} | ${r.id.padEnd(6)} | ${+r.before.toFixed(4)} → ${r.now} | ${r.price}`);
  }
  console.log(`sold out: ${done.rows.filter(r => !r.now).map(r => r.ticker).join(", ")}`);
  console.log(`transactions ${done.transactions}, cash operations ${done.operations}, XTB cash ${done.cash}, since ${done.first}`);
  if(done.part) console.log(`the project did not keep the part "${done.part}": the import ${dry ? "would bring" : "brought"} it in`);
  if(dry) console.log("dry run: nothing written");
  else console.log(`written, previous version kept in ${save(target, data)}`);
}

if(require.main === module) main();
