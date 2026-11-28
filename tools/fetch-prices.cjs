// tools/fetch-prices.cjs
//
// Downloads price history into a wallet and rebuilds its net-worth history:
// Alpha Vantage (the key from the wallet) for instruments and metals, Frankfurter
// (ECB) for exchange rates. Answers of the price service are kept for the day in
// data/price-cache/ (or the folder FORTRESS_PRICE_CACHE names), so running it again
// costs no requests. It stops asking at the service's limit and keeps what it has.
// What is asked and how is in scripts/core/online.js, what the wallet takes of it in
// scripts/core/wallet/price-history.js; here are the arguments, the kept answers, what
// is printed and the file.
//
//   node tools/fetch-prices.cjs <wallet.json> [--daily] [--since=YYYY-MM-DD]
//
// Without --daily: weekly closes, the whole history, one request an instrument.
// With --daily: openings and closes of the last 100 sessions, one request more each.

const fs = require("node:fs");
const path = require("node:path");
const { loadCore, open, save } = require("./wallet.cjs");

// the app's scripts with the network of Node in the browser's place
const { run, Dates, PriceHistory, WalletFile } = loadCore(["online.js"],
  { fetch: (...args) => fetch(...args), AbortSignal, setTimeout });
const Online = run("Online");

const CACHE = path.resolve(process.env.FORTRESS_PRICE_CACHE || path.join(__dirname, "..", "data", "price-cache"));
const SKIPPED = {
  none: "no price symbol",
  symbol: "price symbol not sent (letters, digits, dots and dashes only, at most 20)",
};

/**
 * The cache file of one answer: the day and the parameters, each cut down to
 * letters, digits, dots, dashes and underscores, so that a symbol from the wallet
 * never leads out of the cache folder.
 */
function cachePath(params, day = Dates.today(), dir = CACHE) {
  const part = (v) => String(v).replace(/[^A-Za-z0-9._-]/g, "_");
  const file = path.join(dir, `${part(day)}_${Object.values(params).map(part).join("_")}.json`);
  const inside = path.relative(dir, file);
  if(!inside || inside.startsWith("..") || path.isAbsolute(inside) || inside.includes(path.sep)) {
    throw new Error(`Not a cache name: ${JSON.stringify(params)}`);
  }
  return file;
}

/** Today's answers of the price service, a file each; what comes to be stored holds no key. */
const cache = {
  get(params) {
    const file = cachePath(params);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  },
  put(params, text) {
    const file = cachePath(params);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, text);
  },
};

/** Takes one step of the download into the wallet and says what came of it. */
function told(data, { question: q, rows, rates, refused }) {
  if(q.skip) console.log(`  ${q.name}: ${SKIPPED[q.skip]}, price stays manual`);
  else if(refused !== undefined) console.log(`  ${q.kind === "rates" ? "exchange rates" : q.symbol}: ${refused}`);
  else if(rates) {
    const { days, newest, bad } = PriceHistory.takeRates(data, q, rates);
    console.log(`  exchange rates: ${days} dates, newest ${newest}` + (bad ? `, bad rates skipped: ${bad}` : ""));
  }
  else if(rows) {
    const { taken, newest, bad, gap, used } = PriceHistory.takePrices(data, q, rows);
    const skipped = bad ? `, bad rows skipped: ${bad}` : "";
    if(!used) console.log(`  ${q.name}: ${q.symbol} differs from the prices paid by ${gap.toFixed(1)}% – not used${skipped}`);
    else console.log(`  ${q.name}: ${taken} ${q.kind === "weekly" ? "weeks" : "days"}, newest ${newest}`
      + (gap === null ? "" : `, typical gap to prices paid ${gap.toFixed(1)}%`) + skipped);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith("--"));
  if(!file) { console.log("node tools/fetch-prices.cjs <wallet.json> [--daily] [--since=YYYY-MM-DD]"); process.exit(1); }
  const daily = args.includes("--daily");

  const data = open(file);
  const key = data.settings.price_api_key;
  if(!key) { console.log("the wallet has no settings.price_api_key"); process.exit(1); }
  const since = args.find(a => a.startsWith("--since="))?.slice(8) ?? PriceHistory.startDay(data);
  if(!Dates.isDay(since)) { console.log(`--since takes a date YYYY-MM-DD, not ${since}`); process.exit(1); }

  try {
    const list = PriceHistory.questions(data, since, daily);
    const { requests, limited } = await Online.download(list, { key, cache, onStep: (step) => told(data, step) });
    if(!list.some(q => q.kind === "rates")) console.log("  exchange rates: not asked, no currency with a three-letter code");
    const days = PriceHistory.finish(data, since);
    WalletFile.parse(WalletFile.serialize(data)); // the result must open
    const backup = save(file, data);
    console.log(`requests used now: ${requests}${limited ? " (limit reached, run again tomorrow)" : ""}`);
    console.log(`history: ${days} days rebuilt since ${since}; previous version kept in ${backup}`);
  }
  // an error of the download comes with the key blanked out
  catch(e) { console.log("ERROR", e.message); process.exit(1); }
}

if(require.main === module) main();

module.exports = { cachePath };
