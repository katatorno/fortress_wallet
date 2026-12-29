// .tests/prices.test.cjs
//
// The download of prices and exchange rates with both services stood in for: the
// questions and what the wallet takes of an answer (scripts/core/wallet/price-history.js),
// what goes out, how an answer is read and when the run waits (scripts/core/online.js),
// and the tool, tools/fetch-prices.cjs, from end to end on prepared answers, with a
// folder of its own for the answers it keeps. Nothing leaves the machine, nobody waits.
//
// In detail, what it holds: The download of prices and rates with the services stood in for: the symbol of a ticker typed by hand,
// what is asked and sent (the key in a header, never in an address; no pause), past the cache, when it waits for a refusal for asking
// too fast, stored answers, the limit and the key ending the questions, the other refusals, the key in nothing which comes back,
// bad rows and rates left out, weekend rows and openings which are no price, a session not closed, what a series is compared
// with, the day a download starts from (the first transaction, or the day an opening quantity was bought), and `fetch-prices`
// from end to end, with the go-between in its own process.
// Run: tonka test fortress_wallet   (or: node .tests/prices.test.cjs)

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { ok, done } = require("./check.cjs");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);


const KEY = "TEST7KEY0000";
const SINCE = "2026-01-05"; // a Monday
const PROXY = "https://prices.example"; // the go-between, as the page's settings name it

// ---------------------------------------------------------------- answers
/** What the go-between gives for a symbol: a row each, `[day, opening, close]`, with the fields the app does not read as well. */
const eod = (rows) => rows.map(([date, open, close]) => ({ date, open, close, high: 99, low: 0.5, adjusted_close: 1, volume: 7 }));
const GOOD = {
  "ONE.XETRA": eod([["2026-01-12", 11.4, 11.5], ["2026-01-05", 10.9, 11], ["2026-01-13", "11.6", "11.7"]]),
  "TWO.US": eod([["2026-01-12", 20.2, 20], ["2026-01-13", 20.5, 21]]),
  "XAUUSD.FOREX": eod([["2026-01-13", 2995, "3000.127"], ["2026-01-12", 2980, 2990], ["2026-01-10", 2970, 2975]]),
  "XAGUSD.FOREX": eod([["2026-01-13", 30, 30.5]]),
  rates: { rates: { "2026-01-12": { USD: 1.1, PLN: 4.2 }, "2026-01-13": { USD: 1.2, PLN: 4.25 } } },
};

/** A response of a status, with a body (an object, or a text which is no JSON when it is a text that does not parse) and the headers it carries. */
const response = (status, body, headers = {}) => () => ({ ok: status >= 200 && status < 300, status,
  headers: { get: (name) => headers[name] ?? null },
  json: async () => typeof body === "string" ? JSON.parse(body) : body });
/** The go-between's refusal in a word, with the status it has. */
const refusal = (status, word, headers) => response(status, { error: word }, headers);

/**
 * The app's logic and its download with both services answering `answers`, by symbol
 * or "rates": a body, or a function of the address and the options which gives the
 * response. `sent` collects the requests.
 */
function service(answers = GOOD, proxy = PROXY) {
  const sent = [];
  const fetch = async (url, opts) => {
    const u = new URL(url);
    const name = u.hostname === "api.frankfurter.dev" ? "rates" : decodeURIComponent(u.pathname.split("/")[2] ?? "");
    sent.push({ url, opts, name, key: opts?.headers?.["X-Price-Key"] });
    const answer = Object.hasOwn(answers, name) ? answers[name] : refusal(404, "symbol");
    return typeof answer === "function" ? answer(url, opts, sent.filter(r => r.name === name).length)
      : { ok: true, status: 200, headers: { get: () => null }, json: async () => answer };
  };
  const loaded = loadCore(["online.js"], { Config: { priceProxy: proxy }, fetch, AbortSignal });
  return { ...loaded, Online: loaded.run("Online"), sent };
}

/**
 * A run over a list: its steps, its pauses (with the number of requests sent before
 * each), what it stored, and its result or the message it ended with.
 */
async function ran(s, list, { key = KEY, store = new Map(), onStep } = {}) {
  const steps = [], waits = [];
  const cache = { get: (p) => store.get(JSON.stringify(p)), put: (p, text) => store.set(JSON.stringify(p), text) };
  const out = { steps, waits, store, result: null, error: null };
  try {
    out.result = await s.Online.download(list, { key, cache, pause: async (ms) => waits.push({ ms, after: s.sent.length }),
      onStep: (step) => { steps.push(step); onStep?.(step); } });
  }
  catch(e) { out.error = e.message; }
  return out;
}
/** A step in a word: whose it is, and what came of it. */
const said = ({ question: q, ...step }) => `${q.asset_id || q.kind}${q.asset_id && q.kind ? "." + q.kind : ""} ${Object.keys(step).join() || "-"}`;

/**
 * Held: two shares with symbols, gold and silver, an instrument without a symbol and
 * one whose symbol is no symbol; sold out: one more.
 */
function wallet(WalletFile, { fx = { USD: 1, PLN: 4, "my savings": 2 }, transactions = [] } = {}) {
  const asset = (id, name, more) => ({ id, name, category: "equities", bucket: "b", currency: "EUR", opening_quantity: 1,
    price: 5, price_updated: "2026-01-01", ...more });
  const metals = { category: "metals", bucket: "m" };
  return WalletFile.normalize({ version: WalletFile.FORMAT, settings: { price_api_key: KEY, fx }, transactions,
    buckets: { b: { category: "equities", target_pct_in_category: 100 }, m: { category: "metals" } },
    assets: [
      asset("one", "First share", { price_symbol: "ONE.XETRA" }),
      asset("au", "Gold bar", { ...metals, ticker: "XAU" }),
      asset("hand", "By hand"),
      asset("odd", "Odd symbol", { price_symbol: "ODD&apikey=x" }),
      asset("two", "Second share", { price_symbol: "TWO.US" }),
      asset("ag", "Silver coin", { ...metals, ticker: "XAG", price_symbol: "typed before" }),
      asset("gone", "Sold out", { price_symbol: "GONE.US", opening_quantity: 0 }),
    ] });
}
const asset = (d, id) => d.assets.find(a => a.id === id);
/**
 * The days a row's fate turns on, whatever day the test runs on: `edge`, the last weekday a row may be of (tomorrow, or the
 * weekday before it), and `past`, the first weekday after tomorrow, whose row is a bad one.
 */
function limits(Dates) {
  const weekday = (day) => Dates.countDays(day, day, [1, 2, 3, 4, 5]) === 1;
  let edge = Dates.addDays(Dates.today(), 1), past = Dates.addDays(Dates.today(), 2);
  while(!weekday(edge)) edge = Dates.addDays(edge, -1);
  while(!weekday(past)) past = Dates.addDays(past, 1);
  return { edge, past };
}
/** Whether the wallet, written to a file, opens again. */
function opens(s, d) {
  try { s.WalletFile.parse(s.WalletFile.serialize(d)); return true; }
  catch(e) { console.log("       " + e.message); return false; }
}
/** Takes a step into the wallet, as the tool and the page do. */
const take = (s, d) => ({ question, rows, rates }) => {
  if(rows) s.PriceHistory.takePrices(d, question, rows);
  if(rates) s.PriceHistory.takeRates(d, question, rates);
};

(async () => {
  // -------------------------------------------------------------- the questions
  {
    const { PriceHistory, WalletFile, Dates, Categories } = service();
    const d = wallet(WalletFile), before = JSON.stringify(d);
    const list = PriceHistory.questions(d, SINCE);
    const words = list.map(q => `${q.asset_id || ""}:${q.skip || q.kind}:${q.symbol || q.currencies || ""}`);
    ok("every instrument held is listed in the file's order, once, a metal under its metal's symbol, another under its own, or why it is not asked about",
      words.join(" ") === "one:days:ONE.XETRA au:days:XAUUSD.FOREX hand:none: odd:symbol: two:days:TWO.US ag:days:XAGUSD.FOREX :rates:USD,PLN",
      words.join(" "));
    ok("each question carries the first day, and says whether the series is a metal's", list.filter(q => !q.skip && q.kind === "days").every(q => q.since === SINCE)
      && same(list.filter(q => q.kind === "days").map(q => q.metal), [false, true, false, true]), JSON.stringify(list));
    ok("listing the questions changes nothing", JSON.stringify(d) === before);
    ok("a symbol is CODE.EXCHANGE in capitals: a code of up to 15 letters, digits and dashes, a dot, an exchange of up to 10 letters and digits",
      ["A.US", "36BZ.XETRA", "BRK-B.US", "XAUUSD.FOREX", `${"A".repeat(15)}.${"B".repeat(10)}`].every(PriceHistory.isSymbol)
      && !["", "A", "NKE", "nke.us", "NKE.us", "A.B.US", "A B.US", " NKE.US", "NKE.US\n", "A&B.US", "A_B.US", "A/B.US", "A=1.US", "ĄB.US", ".US", "A.", `${"A".repeat(16)}.US`,
        `A.${"B".repeat(11)}`, 12, null, ["NKE.US"]].some(PriceHistory.isSymbol));
    // the symbol which follows a ticker typed by hand, each case worked out by hand from the table of the exchanges: the ticker alone
    // is of the United States, a market before it and a broker's ending give the exchange's code, an exchange's own code stays,
    // the tickers of the import's table have its symbols, and what is not sure gives an empty text
    const BY_HAND = [
      ["NKE", "NKE.US"], ["nke", "NKE.US"], ["BRK-B", "BRK-B.US"], ["2B77", "2B77.US"], ["US", "US.US"], ["  NKE  ", "NKE.US"],
      ["NYSE:NKE", "NKE.US"], ["NASDAQ:AAPL", "AAPL.US"], ["NYSEARCA:SPY", "SPY.US"], ["AMEX:GLD", "GLD.US"], ["BATS:CBOE", "CBOE.US"], ["nyse:nke", "NKE.US"],
      ["NYSE:BRK-B", "BRK-B.US"], ["  NYSE:NKE  ", "NKE.US"], [" NASDAQ : AAPL ", "AAPL.US"],
      ["NKE.US", "NKE.US"], ["GPC.US", "GPC.US"], ["nke.us", "NKE.US"], ["abcd.us", "ABCD.US"],
      ["WEBN.DE", "WEBN.XETRA"], ["ABCD.DE", "ABCD.XETRA"], ["GALP.PT", "GALP.LS"], ["abcd.pt", "ABCD.LS"], ["N-KE.PT", "N-KE.LS"],
      ["PKN.PL", "PKN.WAR"], ["X.FR", "X.PA"], ["Y.NL", "Y.AS"], ["Z.ES", "Z.MC"], ["B.BE", "B.BR"], ["C.CH", "C.SW"],
      ["PKN.WAR", "PKN.WAR"], ["WEBN.XETRA", "WEBN.XETRA"], ["GALP.LS", "GALP.LS"], ["X.PA", "X.PA"], ["y.as", "Y.AS"], ["Z.MC", "Z.MC"], ["B.BR", "B.BR"], ["C.SW", "C.SW"],
      ["WSE:PKN", "PKN.WAR"], ["GPW:PKN", "PKN.WAR"], ["ETR:WEBN", "WEBN.XETRA"], ["XETRA:WEBN", "WEBN.XETRA"], ["ELI:GALP", "GALP.LS"], ["EPA:AIR", "AIR.PA"], ["AMS:ASML", "ASML.AS"],
      ["CNYA.DE", "36BZ.XETRA"], ["2B77.DE", "2B77.XETRA"], ["ZPRS.DE", "ZPRS.XETRA"],
      ["SWX:WEBG", ""], ["LON:VOD", ""], ["NYSE:BRK.B", ""], ["NYSE:NKE.US", ""], ["A:B:C", ""], [":NKE", ""], ["NYSE:", ""], ["PKN:WAR", ""],
      ["VOD.L", ""], ["VOD.LON", ""], ["BRK.B", ""], ["NKE.UK", ""], ["NKE.", ""], [".US", ""], ["A..US", ""], ["A.B.US", ""], ["XAU.FOREX", ""],
      ["", ""], ["   ", ""], ["NYSE NKE", ""], ["N KE", ""], ["NKE!", ""], ["NKE_1", ""], ["NYSE:NK/E", ""], ["ŁÓDŹ", ""], ["ß", ""], ["straße", ""],
      ["A".repeat(15), `${"A".repeat(15)}.US`], ["A".repeat(16), ""], ["A".repeat(16) + ".DE", ""], ["A".repeat(15) + ".DE", `${"A".repeat(15)}.XETRA`],
      [12, ""], [null, ""], [undefined, ""], [["NKE"], ""], [{}, ""], [true, ""],
    ];
    const wrong = BY_HAND.filter(([ticker, want]) => PriceHistory.symbolFor(ticker) !== want).map(([t, w]) => JSON.stringify(t) + ": " + JSON.stringify(PriceHistory.symbolFor(t)) + " not " + JSON.stringify(w));
    ok("the symbol of a ticker typed by hand is the ticker with .US, NYSE:NKE gives NKE.US, WEBN.DE and GALP.PT give WEBN.XETRA and GALP.LS, WSE:PKN gives PKN.WAR, an exchange's own code stays, and a market or an ending the table lacks (London too), a space, a sign, a second colon, a text too long or no text give none",
      !wrong.length, wrong.join("; "));
    const alphabet = ["A", "b", "0", "-", ".", ":", " ", "ß", "Ä", "!", "_", "N", "Y", "S", "E", "U", "D", "P", "T", "W", "L"];
    let seed = 7; const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const random = Array.from({ length: 4000 }, () => Array.from({ length: Math.floor(next() * 9) }, () => alphabet[Math.floor(next() * alphabet.length)]).join(""));
    const fuzz = [...random, ...["NYSE:", "NASDAQ:", "WSE:", "SWX:", ""].flatMap(m => random.slice(0, 300).map(r => m + r)), ...random.slice(0, 600).map(r => r + ".DE"),
      ...random.slice(0, 600).map(r => r + ".US"), ...random.slice(0, 600).map(r => r + ".PL")];
    const bad = fuzz.filter(t => { const s = PriceHistory.symbolFor(t); return s !== "" && (!PriceHistory.isSymbol(s) || s !== s.toUpperCase()); });
    ok("whatever is typed, the symbol which follows is empty or one the go-between may be sent, in capitals", !bad.length && fuzz.length > 7000, bad.slice(0, 3).join(" | "));
    ok("a ticker is judged as it stands: symbolFor changes nothing it is given, and the same ticker gives the same symbol each time",
      (() => { const t = " nyse:nke "; const x = PriceHistory.symbolFor(t); return t === " nyse:nke " && x === PriceHistory.symbolFor(t) && x === "NKE.US"; })());
    const metals = Categories.metalList("metals");
    ok("the metals the list gives are those the price service is asked about as metals, by the symbol the list says, and no other ticker, nor a metal ticker of another category, is one",
      metals.length === 2 && metals.map(m => m.service).join() === "XAUUSD.FOREX,XAGUSD.FOREX"
      && metals.every(m => same(PriceHistory.series({ category: "metals", ticker: m.ticker, price_symbol: "" }), { symbol: m.service, metal: true }))
      && ["XPT", "XCU", "xau", "toString", "", undefined].every(t => PriceHistory.series({ category: "metals", ticker: t, price_symbol: "" }) === null)
      && metals.every(m => PriceHistory.series({ category: "equities", ticker: m.ticker, price_symbol: "" }) === null
        && same(PriceHistory.series({ category: "equities", ticker: m.ticker, price_symbol: "ABC.US" }), { symbol: "ABC.US", metal: false })),
      JSON.stringify(metals));
    const gold = metals[0];
    ok("a close is asked with the series of the paper and how many of its units the price covers: a gram of gold is a troy ounce's price over 31.1034768, an ounce, a share and a unit the metal lacks are 1",
      same(PriceHistory.closeQuestion({ category: "metals", ticker: gold.ticker, unit: "g", price_symbol: "" }), { symbol: gold.service, metal: true, units: 31.1034768 })
      && same(PriceHistory.closeQuestion({ category: "metals", ticker: gold.ticker, unit: "oz", price_symbol: "" }), { symbol: gold.service, metal: true, units: 1 })
      && same(PriceHistory.closeQuestion({ category: "equities", ticker: "PKN.PL", unit: "pcs", price_symbol: "PKN.WAR" }), { symbol: "PKN.WAR", metal: false, units: 1 })
      && same(PriceHistory.closeQuestion({ category: "metals", ticker: gold.ticker, unit: "kg", price_symbol: "" }), { symbol: gold.service, metal: true, units: 1 }));
    ok("and none for a paper with no series: one typed by hand, or a metal of one's own", PriceHistory.closeQuestion({ category: "equities", ticker: "", unit: "pcs", price_symbol: "" }) === null
      && PriceHistory.closeQuestion({ category: "metals", ticker: "XPT", unit: "oz", price_symbol: "" }) === null);
    const foreign = PriceHistory.questions(wallet(WalletFile, { fx: { "my savings": 2 } }), SINCE);
    ok("a wallet without a currency code has no rates question", foreign.length && !foreign.some(q => q.kind === "rates"),
      JSON.stringify(foreign.at(-1)));
    const traded = (...dates) => wallet(WalletFile, { transactions: dates.map((date, i) => ({ id: `t${i}`, date, asset_id: "one",
      type: "buy", quantity: 1 })) });
    ok("the first day is that of the first transaction, whatever time follows it",
      PriceHistory.startDay(traded("2026-03-02", "2026-01-07T10:00")) === "2026-01-07");
    ok("without transactions it is a year back", PriceHistory.startDay(traded()) === Dates.addMonths(Dates.today(), -12));
    /** The wallet of `traded`, its instrument holding an opening quantity of `units` bought on `bought`. */
    const held = (units, bought, ...dates) => {
      const d = traded(...dates);
      Object.assign(d.assets.find(a => a.id === "one"), { opening_quantity: units, bought });
      return d;
    };
    ok("the first day is that of the earliest day an opening quantity was bought, where that is before the first transaction",
      PriceHistory.startDay(held(2, "2024-05-03", "2026-03-02")) === "2024-05-03"
      && PriceHistory.startDay(held(2, "2024-05-03T10:00", "2026-03-02")) === "2024-05-03");
    ok("or the first transaction, where that is before it", PriceHistory.startDay(held(2, "2026-05-03", "2026-03-02", "2026-04-01")) === "2026-03-02");
    ok("without a transaction it is the day an opening quantity was bought, the earliest of those of all instruments", (() => {
      const d = held(2, "2025-02-01");
      d.assets.push({ ...d.assets[0], id: "other", opening_quantity: 1, bought: "2024-09-09" });
      return PriceHistory.startDay(d) === "2024-09-09";
    })());
    ok("a day bought of no quantity, or of none, begins nothing: it is a year back, or the first transaction",
      PriceHistory.startDay(held(0, "2024-05-03")) === Dates.addMonths(Dates.today(), -12)
      && PriceHistory.startDay(held(2, null)) === Dates.addMonths(Dates.today(), -12)
      && PriceHistory.startDay(held(0, "2024-05-03", "2026-03-02")) === "2026-03-02");
  }

  // -------------------------------------------------------------- what goes out, and when it waits
  {
    const s = service();
    const list = s.PriceHistory.questions(wallet(s.WalletFile), SINCE);
    const run = await ran(s, list);
    const wanted = [...["ONE.XETRA", "XAUUSD.FOREX", "TWO.US", "XAGUSD.FOREX"].map(symbol => `${PROXY}/eod/${symbol}?from=${SINCE}`),
      `https://api.frankfurter.dev/v1/${SINCE}..?base=EUR&symbols=USD%2CPLN`];
    ok("the requests go out in the list's order, a question each, with these addresses and no others", same(s.sent.map(r => r.url), wanted),
      s.sent.map(r => r.url).join("\n       "));
    const prices = s.sent.filter(r => r.url.startsWith(PROXY)), rates = s.sent.at(-1);
    ok("a price request goes past the browser's cache, follows no redirect, carries a signal to give it up and the key in a header, and nothing else", prices.every(r =>
      Object.keys(r.opts).sort().join() === "cache,headers,redirect,signal" && r.opts.cache === "no-store" && r.opts.redirect === "error"
      && r.opts.signal instanceof AbortSignal && same(r.opts.headers, { "X-Price-Key": KEY })), prices.map(r => Object.keys(r.opts).join()).join(" "));
    ok("a rates request goes past the cache with a signal, and carries no key", Object.keys(rates.opts).sort().join() === "cache,signal"
      && rates.opts.cache === "no-store" && rates.opts.signal instanceof AbortSignal && !rates.url.includes(KEY));
    ok("the key is in no address, and goes to no service but the go-between", !s.sent.some(r => r.url.includes(KEY)) && s.sent.filter(r => r.key).length === 4
      && s.sent.every(r => r.key === undefined || r.url.startsWith(PROXY)));
    ok("nothing waits between two requests: no pause, to either service", !run.waits.length, JSON.stringify(run.waits));
    ok("the caller hears of every entry of the list, in its order", run.steps.length === list.length
      && run.steps.every((step, i) => step.question === list[i]) && run.steps.map(said).join() === "one.days rows,au.days rows,hand -,odd -,"
      + "two.days rows,ag.days rows,rates rates", run.steps.map(said).join());
    ok("a text that is no symbol never goes out", !s.sent.some(r => /ODD|typed|GONE/.test(r.url)));
    ok("the run says how many requests it sent to the price service, and that nothing ended it", same(run.result, { requests: 4, ended: null }), JSON.stringify(run.result));
    const slow = service(), sentWhenDone = [];
    await slow.Online.download(slow.PriceHistory.questions(wallet(slow.WalletFile), SINCE), { key: KEY, pause: async () => {},
      onStep: async () => { await new Promise(r => setImmediate(r)); sentWhenDone.push(slow.sent.length); } });
    ok("the next question waits for what the caller does with a step", sentWhenDone.join() === "1,2,2,2,3,4,5", sentWhenDone.join());
    ok("rows come as day, opening and close, as they are given and of no other field: an adjusted close is not the price of the day",
      same(run.steps[0].rows[0], ["2026-01-12", 11.4, 11.5]) && same(run.steps[0].rows[2], ["2026-01-13", "11.6", "11.7"])
      && run.steps.filter(x => x.rows).every(x => x.rows.every(r => r.length === 3 && r[2] !== 1)), JSON.stringify(run.steps.slice(0, 2).map(x => x.rows)));

    const hand = service();
    const unsent = await ran(hand, [{ kind: "days", symbol: "A&apikey=x.US", since: SINCE }, { kind: "days", symbol: "", since: SINCE },
      { kind: "days", symbol: "NKE", since: SINCE }, { kind: "days", symbol: "nke.us", since: SINCE }, { kind: "days", symbol: "NKE.US", since: "2026-1-5/../x" },
      { kind: "days", symbol: "NKE.US" },
      { kind: "rates", currencies: ["my savings"], since: SINCE }, { kind: "rates", currencies: ["USD"], since: "2026-1-5/../x" }]);
    ok("a list made by hand sends nothing which may not be sent", !hand.sent.length && unsent.steps.every(x => x.unsent === true)
      && unsent.steps.length === 8, hand.sent.map(r => r.url).join());
    const codes = service();
    await ran(codes, [{ kind: "rates", currencies: ["USD", "X&a=b", "PLN"], since: SINCE }]);
    ok("of a rates question only the currency codes go out", codes.sent[0].url.endsWith("?base=EUR&symbols=USD%2CPLN"), codes.sent[0].url);
    const symbol = service({ "NKE.US": [] });
    await ran(symbol, [{ kind: "days", symbol: "NKE.US", since: "2026-01-05" }]);
    ok("a price question sends its symbol and its first day, and nothing else of it", symbol.sent.length === 1
      && symbol.sent[0].url === `${PROXY}/eod/NKE.US?from=2026-01-05`, symbol.sent.map(r => r.url).join());
  }
  {
    const s = service();
    const d = wallet(s.WalletFile, { fx: {} });
    for(const a of d.assets) a.opening_quantity = 0;
    const run = await ran(s, s.PriceHistory.questions(d, SINCE));
    ok("a wallet without foreign currencies and nothing held asks nothing", !s.sent.length && !run.steps.length);
  }
  {
    const none = service(GOOD, "");
    const run = await ran(none, none.PriceHistory.questions(wallet(none.WalletFile), SINCE));
    ok("with no go-between nothing goes to the price service: its questions are not sent, the rates are still asked",
      none.sent.length === 1 && none.sent[0].name === "rates" && run.steps.filter(x => x.unsent).length === 4 && run.result.requests === 0, run.steps.map(said).join());
    const plain = service(GOOD, "http://prices.example");
    await ran(plain, plain.PriceHistory.questions(wallet(plain.WalletFile), SINCE));
    ok("nor to a go-between whose address is not https, where the key would go in the clear", plain.sent.every(r => !r.url.startsWith("http://prices.example")));
  }

  // -------------------------------------------------------------- when it waits: a refusal for asking too fast
  {
    /** `n` refusals for asking too fast, then the rows, each with the headers given. */
    const slowly = (n, headers) => (url, opts, count) => count <= n ? refusal(429, "pace", headers)() : { ok: true, status: 200, headers: { get: () => null }, json: async () => GOOD["ONE.XETRA"] };
    const one = (answers) => service({ "ONE.XETRA": answers });
    const question = [{ kind: "days", symbol: "ONE.XETRA", since: SINCE }];
    const says = one(slowly(1, { "Retry-After": "30" }));
    const waited = await ran(says, question);
    ok("a refusal for asking too fast is waited out for as long as it says, and the same question goes out once more, answered",
      same(waited.waits, [{ ms: 30000, after: 1 }]) && says.sent.length === 2 && says.sent[0].url === says.sent[1].url
      && waited.steps.length === 1 && !!waited.steps[0].rows && same(waited.result, { requests: 2, ended: null }), JSON.stringify([waited.waits, waited.result]));
    const without = one(slowly(1, {})), silent = await ran(without, question);
    ok("with no time said, a minute is waited", same(silent.waits, [{ ms: 60000, after: 1 }]) && !!silent.steps[0].rows, JSON.stringify(silent.waits));
    const odd = [];
    for(const [text, ms] of [["500", 120000], ["120", 120000], ["121", 120000], ["0", 0], ["7", 7000], ["abc", 60000], ["-3", 60000], ["1.5", 60000], ["", 60000], ["99999999", 60000]]) {
      const other = await ran(one(slowly(1, { "Retry-After": text })), question);
      if(!same(other.waits.map(w => w.ms), [ms])) odd.push(`${JSON.stringify(text)}: ${JSON.stringify(other.waits)} not ${ms}`);
    }
    ok("it waits what a number of seconds says, two minutes at most, and a minute for anything else", !odd.length, odd.join("; "));
    const twice = one(slowly(2, { "Retry-After": "5" })), refused = await ran(twice, [...question, { kind: "days", symbol: "TWO.US", since: SINCE }]);
    ok("asked once more it is not waited for again: a second refusal for asking too fast is a refusal like any, and the run goes on",
      same(refused.waits, [{ ms: 5000, after: 1 }]) && same(refused.steps.map(x => x.refused), ["pace", "symbol"])
      && twice.sent.length === 3 && !refused.result.ended, JSON.stringify([refused.waits, refused.steps.map(x => x.refused), twice.sent.map(r => r.name)]));
    const watched = service({ "ONE.XETRA": slowly(1, { "Retry-After": "1" }), "TWO.US": GOOD["TWO.US"] });
    const both = await ran(watched, [...question, { kind: "days", symbol: "TWO.US", since: SINCE }]);
    ok("the question which was refused for asking too fast is asked again before the next one is asked, and the wait is not counted as a request",
      watched.sent.map(x => x.name).join() === "ONE.XETRA,ONE.XETRA,TWO.US" && both.waits[0].after === 1 && both.steps.every(x => x.rows), watched.sent.map(x => x.name).join());
  }

  // -------------------------------------------------------------- stored answers
  {
    const s = service({ ...GOOD, "TWO.US": refusal(404, "symbol") });
    const list = s.PriceHistory.questions(wallet(s.WalletFile), SINCE);
    const first = await ran(s, list);
    ok("an answer is stored under the question's parameters, the symbol and the first day, the key not among them, as it came", same([...first.store.keys()], [
      `{"symbol":"ONE.XETRA","from":"${SINCE}"}`, `{"symbol":"XAUUSD.FOREX","from":"${SINCE}"}`, `{"symbol":"XAGUSD.FOREX","from":"${SINCE}"}`])
      && [...first.store.values()][0] === JSON.stringify(GOOD["ONE.XETRA"]), [...first.store.keys()].join());
    s.sent.length = 0;
    const again = await ran(s, list, { store: first.store });
    ok("a stored answer costs no request: only what was refused is asked again, and the rates",
      s.sent.map(r => r.name).join() === "TWO.US,rates" && again.result.requests === 1 && !again.waits.length, s.sent.map(r => r.name).join());
    ok("and gives the same rows", same(again.steps[0].rows, first.steps[0].rows) && same(again.steps[1].rows, first.steps[1].rows));
    s.sent.length = 0;
    first.store.set(`{"symbol":"ONE.XETRA","from":"${SINCE}"}`, "{}");
    const damaged = await ran(s, list, { store: first.store });
    ok("a stored answer which is no list is asked again", s.sent[0].name === "ONE.XETRA" && !!damaged.steps[0].rows);
    const other = service(), elsewhere = new Map(first.store);
    await ran(other, [{ kind: "days", symbol: "ONE.XETRA", since: "2026-01-06" }], { store: elsewhere });
    ok("an answer is kept for its first day: another first day is another question", other.sent.length === 1 && elsewhere.size === first.store.size + 1);
  }

  // -------------------------------------------------------------- the limit and the key end the price questions
  {
    const s = service({ ...GOOD, "XAUUSD.FOREX": refusal(402, "limit") });
    const d = wallet(s.WalletFile);
    const store = new Map([[`{"symbol":"TWO.US","from":"${SINCE}"}`, JSON.stringify(GOOD["TWO.US"])]]);
    const run = await ran(s, s.PriceHistory.questions(d, SINCE), { store, onStep: take(s, d) });
    ok("after the limit no further request goes to the price service; the rates are still asked",
      s.sent.map(r => r.name).join() === "ONE.XETRA,XAUUSD.FOREX,rates" && !run.waits.length, s.sent.map(r => r.name).join());
    ok("the question refused says the limit, those after it are told as unasked, a stored answer is still used", run.steps.map(said).join() === "one.days rows,"
      + "au.days refused,hand -,odd -,two.days rows,ag.days ended,rates rates" && run.steps[1].refused === "limit" && run.steps[5].ended === "limit",
      run.steps.map(said).join());
    ok("the run says that the limit ended it", same(run.result, { requests: 2, ended: "limit" }), JSON.stringify(run.result));
    ok("what came before it stays in the wallet", d.prices.one?.["2026-01-12"]?.[1] === 11.5 && d.prices.two?.["2026-01-12"]?.[1] === 20
      && d.settings.fx.USD === 1.2 && !d.prices.au);
  }
  {
    const s = service({ ...GOOD, "ONE.XETRA": refusal(401, "key") });
    const run = await ran(s, s.PriceHistory.questions(wallet(s.WalletFile), SINCE));
    ok("a key which is refused ends the price questions as well, and the rates are still asked", s.sent.map(r => r.name).join() === "ONE.XETRA,rates"
      && run.steps.map(said).join() === "one.days refused,au.days ended,hand -,odd -,two.days ended,ag.days ended,rates rates"
      && run.steps[0].refused === "key" && run.steps[1].ended === "key" && same(run.result, { requests: 1, ended: "key" }), run.steps.map(said).join());
  }
  {
    const s = service({ ...GOOD, "ONE.XETRA": refusal(404, "symbol"), "XAUUSD.FOREX": refusal(403, "plan"), "TWO.US": refusal(503, "service"),
      "XAGUSD.FOREX": refusal(502, "service"), rates: response(404, {}) });
    const run = await ran(s, s.PriceHistory.questions(wallet(s.WalletFile), SINCE));
    const refused = run.steps.filter(x => x.refused !== undefined).map(x => x.refused);
    ok("an unknown symbol, a plan which does not reach it and the service failing refuse that one question: the others are asked, and nothing ends the run",
      s.sent.length === 5 && same(refused, ["symbol", "plan", "service", "service", "HTTP 404"]) && same(run.result, { requests: 4, ended: null }), JSON.stringify(refused));
    ok("a refused answer is not stored", !run.store.size);
  }
  {
    const long = "bad ".repeat(100);
    const odd = [];
    for(const [status, body, want] of [[200, null, "service"], [200, 5, "service"], [200, "x", "service"], [200, {}, "service"], [200, { data: [] }, "service"],
      [200, { error: "limit" }, "service"], [200, { rows: [] }, "service"], [500, { error: "gibberish" }, "service"], [500, { error: 5 }, "service"],
      [500, { error: ["limit"] }, "service"], [500, { error: long }, "service"], [500, {}, "service"], [500, null, "service"], [500, "<html>", "service"],
      [418, { error: "<b>teapot</b>" }, "service"], [400, { error: "request" }, "service"], [429, { error: "pace" }, "pace"], [400, { error: "plan" }, "plan"],
      [500, { error: "symbol" }, "symbol"], [403, { error: "origin" }, "origin"], [500, { error: "service" }, "service"]]) {
      const other = await ran(service({ "NKE.US": response(status, body) }), [{ kind: "days", symbol: "NKE.US", since: SINCE }]);
      if(other.error || other.steps[0].refused !== want) odd.push(`${status} ${JSON.stringify(body)?.slice(0, 30)}: ${other.error ?? other.steps[0].refused} not ${want}`);
    }
    ok("a refusal is told in the go-between's word when it is one of its seven, in any other it is the service failing, whatever the text and the status", !odd.length, odd.join(" | "));
    ok("an empty list is an answer, with no rows", (await ran(service({ "NKE.US": [] }), [{ kind: "days", symbol: "NKE.US", since: SINCE }])).steps[0].rows?.length === 0);
    const shapes = [null, 5, "x", {}, { rates: [] }, { rates: "x" }, { rates: null }];
    const wrong = [];
    for(const body of shapes) {
      const other = await ran(service({ rates: body }), [{ kind: "rates", currencies: ["USD"], since: SINCE }]);
      if(other.error || other.steps[0].refused !== "HTTP 200") wrong.push(`${JSON.stringify(body)} ${other.error}`);
    }
    ok("an answer of rates of another shape is a refusal, whatever it is", !wrong.length, wrong.join(" | "));
  }
  {
    const s = service({ ...GOOD, "XAUUSD.FOREX": () => { throw new Error("fetch failed"); } });
    const d = wallet(s.WalletFile);
    const run = await ran(s, s.PriceHistory.questions(d, SINCE), { onStep: take(s, d) });
    ok("a request which fails ends the run, and what was told before stays", run.error === "fetch failed" && s.sent.length === 2
      && d.prices.one["2026-01-12"][1] === 11.5, run.error);
    const stopped = service();
    const halt = await ran(stopped, stopped.PriceHistory.questions(wallet(stopped.WalletFile), SINCE),
      { onStep: () => { throw new Error("enough"); } });
    ok("an error of the caller's ends it too", halt.error === "enough" && stopped.sent.length === 1);
  }

  // -------------------------------------------------------------- the key
  {
    const key = 'se"cr et&1';
    const forms = [key, JSON.stringify(key).slice(1, -1), encodeURIComponent(key), new URLSearchParams({ k: key }).toString().slice(2)];
    const echo = forms.join(" ");
    const s = service({
      "ONE.XETRA": [{ date: echo, open: echo, close: echo, [key]: echo }, { date: "2026-01-12", open: 1, close: 2, note: echo }],
      "XAUUSD.FOREX": response(200, JSON.stringify([{ date: "2026-01-12", close: 3, [key]: [echo] }])),
      "TWO.US": refusal(503, echo),
      "XAGUSD.FOREX": response(200, `${key} is not JSON`),
      rates: { rates: { [key]: { [key]: echo } } },
    });
    const list = s.PriceHistory.questions(wallet(s.WalletFile), SINCE);
    const run = await ran(s, list, { key });
    const out = JSON.stringify(run.steps.map(({ question, ...rest }) => rest)) + [...run.store.values()].join();
    const shown = (text) => forms.filter(f => text.includes(f) || text.includes(JSON.stringify(f).slice(1, -1)));
    ok("the key goes to the go-between in a header, and in no address", s.sent[0].key === key && !s.sent.some(r => shown(r.url).length));
    ok("it is in no row, rate or message the caller gets, nor in a stored answer: its text is no one's but the go-between's word", !run.error && run.store.size === 2
      && out.includes("***") && !shown(out).length && run.steps[2 + 2].refused === "service", `${shown(out).join(" ")} ${run.error}`);
    ok("and a refusal which echoes it says the word alone", run.steps.filter(x => x.refused !== undefined).every(x => /^(service|HTTP 200)$/.test(x.refused)),
      run.steps.map(x => x.refused).join());
    const failed = [];
    const thrown = (url) => { throw new Error(`cannot reach ${url} with ${echo} ${"x".repeat(300)}`); };
    const other = await ran(service({ "NKE.US": thrown }), [{ kind: "days", symbol: "NKE.US", since: SINCE }], { key });
    failed.push(other.error);
    const rated = await ran(service({ rates: thrown }), [{ kind: "rates", currencies: ["USD"], since: SINCE }], { key });
    failed.push(rated.error);
    ok("nor in the message of a run which fails, short as any", failed.every(m => m && m.length <= 160 && !shown(m).length)
      && failed[0].includes("***"), failed.join("\n       "));
  }

  // -------------------------------------------------------------- what the wallet takes of prices
  {
    const s = service();
    const { PriceHistory, WalletFile } = s;
    const d = wallet(WalletFile);
    const question = (id) => PriceHistory.questions(d, SINCE).find(q => q.asset_id === id);
    const bad = [["2026-02-30", null, "9"], ["__proto__", null, "9"], ["2026-01-19 16:00", null, "9"], ["soon", null, "9"],
      [20260119, null, "9"], [undefined, null, "9"], ["2026-01-19", null, "0"], ["2026-01-20", null, "-1"], ["2026-01-21", null, "abc"],
      ["2026-01-22", null, ""], ["2026-01-23", null, null], ["2026-01-26", null, "1e999"], ["2026-01-27", null, true]];
    const good = [["2026-01-12", null, "11.5"], ["2026-01-05", undefined, 11], ["2026-01-02", null, "7"], ["2025-12-29", null, "0"]];
    const took = PriceHistory.takePrices(d, question("one"), [...bad, ...good]);
    ok("a row needs a day of the calendar and a close above 0; the others are left out and counted",
      took.taken === 2 && took.bad === bad.length && took.oldest === "2026-01-05" && took.newest === "2026-01-12" && took.used, JSON.stringify(took));
    ok("what is taken is stored by day, the days before the period left out and not counted",
      same(d.prices.one, { "2026-01-05": [null, 11], "2026-01-12": [null, 11.5] }), JSON.stringify(d.prices.one));
    ok("the newest close becomes the instrument's price", asset(d, "one").price === 11.5 && asset(d, "one").price_updated === "2026-01-12");
    const weekend = PriceHistory.takePrices(d, question("one"), [["2026-01-10", null, "9"], ["2026-01-11", null, "abc"], ["2026-01-17", "x", "-5"],
      ["2026-01-13", null, "12"], ["2026-01-24", null, "0"]]);
    ok("a row of a day of a weekend is neither taken nor counted, whatever it holds", weekend.taken === 1 && weekend.bad === 0 && weekend.newest === "2026-01-13"
      && same(Object.keys(d.prices.one), ["2026-01-05", "2026-01-12", "2026-01-13"]), JSON.stringify(weekend));
    const sessions = PriceHistory.takePrices(d, question("two"), [["2026-01-13", "", "21"], ["2026-01-14", undefined, "22"],
      ["2026-01-15", "20.5", "23"], ["2026-01-16", "0", "24"], ["2026-01-19", "x", "25"], ["2026-01-20", {}, "26"], ["2026-01-21", "1e13", "27"], ["2026-01-22", "-4", "28"]]);
    ok("an opening is empty or above 0; one which is no price (0, below, text, too large) is none: the row stays without it", sessions.taken === 8 && sessions.bad === 0
      && same(d.prices.two, { "2026-01-13": [null, 21], "2026-01-14": [null, 22], "2026-01-15": [20.5, 23], "2026-01-16": [null, 24], "2026-01-19": [null, 25],
        "2026-01-20": [null, 26], "2026-01-21": [null, 27], "2026-01-22": [null, 28] }), JSON.stringify(d.prices.two));
    asset(d, "two").price_updated = "2026-02-01";
    PriceHistory.takePrices(d, question("two"), [["2026-01-26", null, "99"]]);
    ok("a price which is newer stays", asset(d, "two").price === 28 && d.prices.two["2026-01-26"][1] === 99);
    {
      // an instrument typed today with no price: the closes of the days before it are its price, whatever day it carries
      const closes = [["2026-01-12", null, "11.5"], ["2026-01-05", null, "11"]];
      const typed = (fields, stamp = "2026-01-15") => {
        const w = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { price_api_key: KEY, fx: { USD: 1 } },
          buckets: { b: { category: "equities", target_pct_in_category: 100 }, m: { category: "metals" } } });
        s.Instruments.add(w, { bucket: "b", currency: "EUR", opening_quantity: 3, ...fields }, stamp);
        return w;
      };
      const take = (w, rows = closes) =>
        PriceHistory.takePrices(w, PriceHistory.questions(w, SINCE).find(q => q.asset_id === w.assets[0].id), rows);
      const at = (w) => [w.assets[0].price, w.assets[0].price_updated];
      const nike = { name: "Nike", ticker: "NYSE:NKE" };
      const free = typed(nike);
      const before = at(free);
      ok("an instrument typed as NYSE:NKE is asked as NKE.US", free.assets[0].price_symbol === "NKE.US"
        && PriceHistory.questions(free, SINCE)[0].symbol === "NKE.US");
      take(free);
      ok("an instrument added today with no price takes the newest close for its price, and the day of that close", same(before, [0, "2026-01-15"]) && same(at(free), [11.5, "2026-01-12"]), JSON.stringify([before, at(free)]));
      const priced = typed({ ...nike, price: 7 });
      take(priced);
      ok("one added today with a price keeps it, though the closes are older", same(at(priced), [7, "2026-01-15"]), JSON.stringify(at(priced)));
      const late = typed(nike);
      late.assets[0].price_updated = "2026-03-01";
      take(late);
      ok("one with no price whose day is later than every close takes the newest close too", same(at(late), [11.5, "2026-01-12"]), JSON.stringify(at(late)));
      const gold = { name: "Gold", ticker: "XAU", bucket: "m", currency: "USD", unit: "oz" };
      const rows = [["2026-01-13", null, "3000.127"], ["2026-01-12", null, "2990"]];
      const bare = typed(gold), kept = typed({ ...gold, price: 2500 });
      take(bare, rows); take(kept, rows);
      ok("a metal added today with no price takes the newest close in cents, one with a price keeps it", same(at(bare)[0], 3000.13) && at(bare)[1] === "2026-01-13" && same(at(kept), [2500, "2026-01-15"]), JSON.stringify([at(bare), at(kept)]));
      ok("the closes are stored by day in each of these cases, the price taken or not",
        [free, priced, late].every(w => same(w.prices[w.assets[0].id], { "2026-01-05": [null, 11], "2026-01-12": [null, 11.5] }))
        && [bare, kept].every(w => same(Object.keys(w.prices[w.assets[0].id]), ["2026-01-12", "2026-01-13"])), JSON.stringify([free.prices, bare.prices]));
      const sold = typed(nike);
      sold.assets[0].price = 12; sold.assets[0].price_updated = "2026-01-12";
      take(sold);
      ok("a price above 0 of the same day as the newest close is not taken over", same(at(sold), [12, "2026-01-12"]), JSON.stringify(at(sold)));
    }
    const gold = PriceHistory.takePrices(d, question("au"),
      [["2026-01-13", null, "3000.127"], ["2026-01-12", null, "2990"], ["2026-01-14", null, "0.001"], ["2026-01-15", null, "1e308"], ["2026-01-17", null, "4000"]]);
    ok("a metal's prices are kept in cents, by day, a Saturday's row left aside", same(Object.entries(d.prices.au), [["2026-01-12", [null, 2990]],
      ["2026-01-13", [null, 3000.13]]]) && asset(d, "au").price === 3000.13 && gold.gap === null, JSON.stringify(d.prices.au));
    ok("one which comes to nothing in cents, or to no number, is no price", gold.taken === 2 && gold.bad === 2, JSON.stringify(gold));
    PriceHistory.takePrices(d, question("ag"), []);
    ok("an answered metal gets the symbol it is asked under", asset(d, "au").price_symbol === "XAUUSD.FOREX" && asset(d, "ag").price_symbol === "XAGUSD.FOREX"
      && asset(d, "ag").price === 5);
    ok("and the wallet opens", opens(s, d));
  }
  {
    const s = service();
    const bought = (price, count = 3, note = "XTB") => wallet(s.WalletFile, { transactions: Array.from({ length: count }, (_, i) =>
      ({ id: `t${i}`, date: `2026-01-0${5 + i}`, asset_id: "one", type: "buy", quantity: 1, price, note })) });
    const closes = [["2026-01-05", null, "100"], ["2026-01-12", null, "100"]];
    const tried = (d) => s.PriceHistory.takePrices(d, s.PriceHistory.questions(d, SINCE)[0], closes);
    const far = bought(108.1), before = JSON.stringify(far);
    const refused = tried(far);
    ok("a series more than 8 % from the prices paid is not used: nothing of it is kept", !refused.used && refused.gap > 8
      && JSON.stringify(far) === before, JSON.stringify(refused));
    const near = bought(107.9), kept = tried(near);
    ok("one within 8 % is, and the gap is told", kept.used && kept.gap > 7.8 && kept.gap <= 8 && asset(near, "one").price === 100,
      JSON.stringify(kept));
    ok("two trades prove nothing", tried(bought(500, 2)).used && tried(bought(500, 2)).gap === null);
    ok("nor do trades which are not the broker's", tried(bought(500, 3, "XTB transfer")).used);
  }

  // -------------------------------------------------------------- what the wallet takes of rates
  {
    const s = service();
    const d = wallet(s.WalletFile);
    d.fx_history = { "2026-01-07": { USD: 1.05, PLN: 4.1 }, "2026-01-08": { USD: 1.06, PLN: 4.12 } };
    const question = s.PriceHistory.questions(d, SINCE).at(-1);
    const took = s.PriceHistory.takeRates(d, question, JSON.parse(`{
      "2026-01-06": { "USD": 1.1, "PLN": "4.2" },
      "2026-01-07": { "USD": 0, "PLN": 4.3 },
      "2026-01-08": { "USD": "abc", "PLN": -4 },
      "2026-01-09": { "USD": 1.3, "PLN": null, "CHF": 0.9, "__proto__": 2 },
      "2026-02-30": { "USD": 9 }, "__proto__": { "USD": 9 }, "2026-01-12 10:00": { "USD": 9 }, "2026-01-13": 5 }`));
    ok("a rate needs a day of the calendar, a currency asked about and a value which is one; the others are counted",
      took.days === 3 && took.oldest === "2026-01-06" && took.newest === "2026-01-09" && took.bad === 10, JSON.stringify(took));
    ok("the history takes the sound ones, as numbers, and keeps what it held for the others", same(d.fx_history, {
      "2026-01-07": { PLN: 4.3, USD: 1.05 }, "2026-01-08": { USD: 1.06, PLN: 4.12 }, "2026-01-06": { USD: 1.1, PLN: 4.2 },
      "2026-01-09": { USD: 1.3 } }), JSON.stringify(d.fx_history));
    ok("the newest day's sound rates become the wallet's, no other currency joins them",
      same(d.settings.fx, { USD: 1.3, PLN: 4, "my savings": 2 }), JSON.stringify(d.settings.fx));
    ok("and the wallet opens", opens(s, d));
    const none = s.PriceHistory.takeRates(d, question, {});
    ok("an answer without a day changes nothing", none.days === 0 && none.newest === undefined && d.settings.fx.USD === 1.3);
  }
  {
    const s = service({ ...GOOD,
      "ONE.XETRA": [{ date: "__proto__", close: "1" }, { date: "2026-01-12", close: "0" }, { date: "2026-01-19", close: "x" }],
      "TWO.US": [null, 5, "x"],
      "XAUUSD.FOREX": [null, 5, "x", {}, { date: "2026-01-12" }],
      "XAGUSD.FOREX": [{ date: "soon", close: "1" }],
      rates: { rates: { "2026-01-12": { USD: 0, PLN: "?" }, "constructor": {} } } });
    const d = wallet(s.WalletFile);
    const run = await ran(s, s.PriceHistory.questions(d, SINCE), { onStep: take(s, d) });
    s.PriceHistory.finish(d, SINCE);
    ok("a run which gets bad values only leaves a wallet which opens, its prices and rates as they were", !run.error && opens(s, d)
      && d.assets.every(a => a.price === 5) && d.settings.fx.USD === 1 && !Object.keys(d.fx_history).length, run.error);
  }
  {
    const s = service();
    const d = wallet(s.WalletFile);
    await ran(s, s.PriceHistory.questions(d, SINCE), { onStep: take(s, d) });
    const days = s.PriceHistory.finish(d, "2026-01-13");
    ok("at the end the history is rebuilt from the first day on, and today gets a snapshot", days === 1
      && d.history.map(h => h.date).join() === `2026-01-13,${s.Dates.today()}`, d.history.map(h => h.date).join());
  }
  // -------------------------------------------------------------- an instrument held in other units than its quotation
  {
    const s = service();
    const { PriceHistory, WalletFile } = s;
    const GRAMS = 31.1034768; // the troy ounce in grams, as the table of the metals has it
    /** A wallet in which gold and silver are held in units GRAMS times smaller than the quotation's, and the first share in units of its own. */
    const held = (units = GRAMS, share = 1) => {
      const d = wallet(WalletFile);
      asset(d, "au").quote_units = units; asset(d, "ag").quote_units = units; asset(d, "one").quote_units = share;
      return d;
    };
    const question = (d, id) => PriceHistory.questions(d, SINCE).find(q => q.asset_id === id);
    // by hand: cents of the ounce first (2345.678 is 2345.68, 3000.127 is 3000.13), then the division, then the millionth
    const gold = [["2026-01-13", "2345.678", "3000.127"], ["2026-01-12", null, "2990"], ["2026-01-14", null, "0.004"]];
    const d = held();
    const took = PriceHistory.takePrices(d, question(d, "au"), gold);
    ok("gold held in grams is taken as the price of a gram: cents of the ounce, then divided by 31.1034768, to the millionth, an opening as a close",
      same(Object.entries(d.prices.au), [["2026-01-12", [null, 96.130732]], ["2026-01-13", [75.415363, 96.456419]]]), JSON.stringify(d.prices.au));
    ok("the newest close, divided, is the instrument's price, and the row which came to nothing in cents is a bad one as it is for the ounce",
      asset(d, "au").price === 96.456419 && asset(d, "au").price_updated === "2026-01-13" && took.taken === 2 && took.bad === 1 && took.newest === "2026-01-13"
      && took.used && took.gap === null, JSON.stringify(took));
    ok("the cents come before the division: 2345.678 and 2345.675 are the same price of a gram, and 2345.674 another", (() => {
      const e = held();
      PriceHistory.takePrices(e, question(e, "au"), [["2026-01-12", "2345.678", "2345.675"], ["2026-01-13", "2345.674", "2345.674"]]);
      return same(e.prices.au, { "2026-01-12": [75.415363, 75.415363], "2026-01-13": [75.415042, 75.415042] });
    })(), JSON.stringify(d.prices.au));
    const silver = PriceHistory.takePrices(d, question(d, "ag"), [["2026-01-13", null, "28.5"], ["2026-01-12", null, "30.5"]]);
    ok("silver held in grams is taken the same way", same(d.prices.ag, { "2026-01-12": [null, 0.980598], "2026-01-13": [null, 0.916296] })
      && asset(d, "ag").price === 0.916296 && silver.taken === 2 && silver.bad === 0 && asset(d, "ag").price_symbol === "XAGUSD.FOREX", JSON.stringify(d.prices.ag));
    ok("a price of a cent is still a price of a gram, of 0.000322, and the one of 0.004 is none", (() => {
      const e = held();
      const r = PriceHistory.takePrices(e, question(e, "au"), [["2026-01-12", null, "0.01"], ["2026-01-13", null, "0.005"], ["2026-01-14", null, "0.004"]]);
      return same(e.prices.au, { "2026-01-12": [null, 0.000322], "2026-01-13": [null, 0.000322] }) && r.taken === 2 && r.bad === 1;
    })());
    ok("a bad row is bad as it was: a day the calendar has not, a close of 0, below it, text, none, beyond 1e12 once divided; a day of a weekend is no row at all", (() => {
      const e = held();
      const bad = [["2026-02-30", null, "9"], ["2026-01-19", null, "0"], ["2026-01-20", null, "-1"], ["2026-01-21", null, "abc"], ["2026-01-22", null, ""],
        ["2026-01-23", null, null], ["2026-01-26", null, "4e13"], ["soon", null, "9"]];
      const r = PriceHistory.takePrices(e, question(e, "au"), [...bad, ["2026-01-24", null, "abc"], ["2026-01-25", null, "9"], ["2026-01-12", null, "2990"]]);
      return r.taken === 1 && r.bad === bad.length && same(e.prices.au, { "2026-01-12": [null, 96.130732] });
    })());
    ok("an opening of 0 or text is no opening, and the row stays without it, divided as the close is", (() => {
      const e = held();
      const r = PriceHistory.takePrices(e, question(e, "au"), [["2026-01-27", "0", "9"], ["2026-01-28", "x", "9"], ["2026-01-29", "4e13", "9"], ["2026-01-30", "9", "9"]]);
      return r.taken === 4 && r.bad === 0 && same(e.prices.au, { "2026-01-27": [null, 0.289357], "2026-01-28": [null, 0.289357], "2026-01-29": [null, 0.289357],
        "2026-01-30": [0.289357, 0.289357] });
    })());
    ok("the wallet with them opens", opens(s, d));

    // the ounce is as it was: a quotation of 1 unit gives the numbers of the commit before, to the cent for a metal
    const ounce = held(1);
    const again = PriceHistory.takePrices(ounce, question(ounce, "au"), gold);
    ok("a metal held in ounces is taken as before: kept in cents, no division, and the same bad rows",
      same(Object.entries(ounce.prices.au), [["2026-01-12", [null, 2990]], ["2026-01-13", [2345.68, 3000.13]]]) && asset(ounce, "au").price === 3000.13
      && again.taken === 2 && again.bad === 1, JSON.stringify(ounce.prices.au));
    ok("and so is every instrument which has no quotation of its own, the first share too", (() => {
      const e = held(GRAMS, 1), f = wallet(WalletFile);
      const rows = [["2026-01-12", null, "11.5"], ["2026-01-05", "10.123456789", "11"], ["2026-01-02", null, "7"]];
      PriceHistory.takePrices(e, question(e, "one"), rows);
      PriceHistory.takePrices(f, question(f, "one"), rows);
      return same(e.prices.one, f.prices.one) && f.assets.every(a => a.quote_units === 1) && same(f.prices.one["2026-01-05"], [10.123456789, 11]);
    })());

    // another quotation of an instrument which is not a metal: divided and kept to the millionth, no cents
    const share = held(GRAMS, 4);
    const quarter = PriceHistory.takePrices(share, question(share, "one"), [["2026-01-12", null, "11.5"], ["2026-01-05", "10.123456789", "11"], ["2026-01-19", null, "0.0000001"]]);
    ok("a share quoted for 4 of its units is divided by 4 and kept to the millionth", same(share.prices.one, { "2026-01-05": [2.530864, 2.75], "2026-01-12": [null, 2.875] })
      && asset(share, "one").price === 2.875 && quarter.taken === 2 && quarter.bad === 1, JSON.stringify(share.prices.one));
    ok("a price which comes to 0 at the millionth is none, as one of the ounce which comes to nothing in cents", (() => {
      const e = held(GRAMS, 1), f = held(GRAMS, 1000000);
      const rows = [["2026-01-12", null, "0.0001"]];
      return PriceHistory.takePrices(e, question(e, "one"), rows).taken === 1 && PriceHistory.takePrices(f, question(f, "one"), rows).taken === 0
        && same(f.prices.one ?? {}, {});
    })());

    // taken again, the same answer changes nothing: the division is made on the way in, and what is stored is never divided
    const twice = held();
    const q = question(twice, "au");
    PriceHistory.takePrices(twice, q, gold);
    const once = JSON.stringify(twice);
    PriceHistory.takePrices(twice, q, gold);
    ok("the same answer taken again changes nothing stored", JSON.stringify(twice) === once, JSON.stringify(twice.prices.au));
    ok("taken by a run of answers, a second time changes nothing and says so", (() => {
      const e = held();
      const answers = [{ question: question(e, "au"), rows: gold }, { question: question(e, "one"), rows: [["2026-01-12", null, "11.5"]] }];
      const first = PriceHistory.takeAll(e, answers), after = JSON.stringify(e);
      const second = PriceHistory.takeAll(e, answers);
      return first.changed && !second.changed && JSON.stringify(e) === after && asset(e, "au").price === 96.456419;
    })());
    ok("an answer which comes later does not divide what an earlier one stored", (() => {
      const e = held();
      PriceHistory.takePrices(e, question(e, "au"), gold);
      PriceHistory.takePrices(e, question(e, "au"), [["2026-01-15", null, "3100"]]);
      return same(e.prices.au["2026-01-13"], [75.415363, 96.456419]) && e.prices.au["2026-01-15"][1] === 99.667314 && asset(e, "au").price === 99.667314;
    })());

    // what is remembered as asked is judged by the same rows: one which comes to nothing after the division is not an answer
    ok("an answer whose only row comes to nothing after the division is not remembered as asked about, one which comes to a price is", (() => {
      const run = (units) => {
        const e = held(GRAMS, units);
        PriceHistory.takeAll(e, [{ question: { ...question(e, "one"), until: "2026-01-14" }, rows: [["2026-01-12", null, "0.0001"]] }]);
        return JSON.stringify(asset(e, "one").price_asked);
      };
      return run(1) !== "{}" && run(1000000) === "{}";
    })());

    // the series of a share quoted for several units is held to the prices paid in the units it is held in
    const paid = ["2026-01-05", "2026-01-06", "2026-01-07"].map((date, i) => ({ id: "x" + i, date, asset_id: "one", type: "buy", quantity: 1, price: 50, note: "XTB" }));
    const taken = (units) => {
      const e = wallet(WalletFile, { transactions: paid });
      asset(e, "one").quote_units = units;
      return PriceHistory.takePrices(e, { asset_id: "one", kind: "days", metal: false, symbol: "X.US", since: "2026-01-01" }, [["2026-01-05", null, "100"], ["2026-01-06", null, "100"], ["2026-01-07", null, "100"]]);
    };
    ok("a series quoted for 2 units is held to the prices paid after the division: 100 is 50 a unit; with none it is twice what was paid, 50% off, and is another instrument's",
      taken(2).used && taken(2).gap === 0 && !taken(1).used && taken(1).gap === 50, JSON.stringify([taken(2), taken(1)]));
    const without = held();
    without.assets = without.assets.filter(a => a.id !== "au");
    const before = JSON.stringify(without);
    ok("an instrument the wallet no longer has is as untouched as ever: its answer changes nothing, whatever it was held in",
      PriceHistory.takePrices(without, { asset_id: "au", kind: "days", metal: true, symbol: "XAUUSD.FOREX", since: SINCE }, gold).gone === true && JSON.stringify(without) === before);
  }

  // -------------------------------------------------------------- what makes no sense
  {
    const s = service();
    const { PriceHistory, WalletFile, Dates } = s;
    const d = wallet(WalletFile);
    const question = (id) => PriceHistory.questions(d, SINCE).find(q => q.asset_id === id);
    const { edge, past } = limits(Dates);
    const took = PriceHistory.takePrices(d, question("one"), [["2026-01-12", null, "11"], [edge, null, "12"],
      [past, null, "13"], ["9999-12-30", null, "14"]]);
    ok("a row of a weekday after tomorrow is a bad one, that of the last weekday up to tomorrow is taken", took.taken === 2 && took.bad === 2
      && took.newest === edge && asset(d, "one").price_updated === edge && !d.prices.one[past] && !d.prices.one["9999-12-30"], JSON.stringify(took));
    const huge = PriceHistory.takePrices(d, question("two"), [["2026-01-12", "5", "1e12"], ["2026-01-13", "5", "1000000000001"],
      ["2026-01-14", "1e13", "5"], ["2026-01-15", "1e12", "5"], ["2026-01-16", null, 1e308]]);
    ok("a number above 1e12 is no price as a close, and as an opening it is none: the row stays without it", huge.taken === 3 && huge.bad === 2
      && same(d.prices.two, { "2026-01-12": [5, 1e12], "2026-01-14": [null, 5], "2026-01-15": [1e12, 5] }), JSON.stringify(d.prices.two));
    const gold = PriceHistory.takePrices(d, question("au"), [["2026-01-12", null, "2e12"], ["2026-01-13", null, "3000"]]);
    ok("nor for a metal", gold.taken === 1 && gold.bad === 1 && !d.prices.au["2026-01-12"]);
    ok("and the wallet opens", opens(s, d));
    const without = wallet(WalletFile);
    without.assets = without.assets.filter(a => a.id !== "one" && a.id !== "au");
    const before = JSON.stringify(without);
    const gone = [question("one"), question("au")].map(q => PriceHistory.takePrices(without, q, [["2026-01-12", null, "11"]]));
    ok("rows of an instrument the wallet no longer has change nothing, and the result says so", JSON.stringify(without) === before
      && gone.every(r => r.gone === true && r.used === false && r.taken === 0), JSON.stringify(gone));
  }
  {
    const s = service();
    const d = wallet(s.WalletFile);
    d.fx_history = { "2026-01-07": { USD: 1.05, PLN: 4.1 } };
    const question = s.PriceHistory.questions(d, SINCE).at(-1);
    const before = JSON.stringify(d);
    const empty = s.PriceHistory.takeRates(d, question, { "2026-01-07": {}, "2026-01-08": {} });
    ok("a day which brings no rate leaves the stored one, and is not counted", empty.days === 0 && empty.bad === 0
      && JSON.stringify(d) === before, `${JSON.stringify(empty)} ${JSON.stringify(d.fx_history)}`);
    const took = s.PriceHistory.takeRates(d, question, { "2026-01-07": {}, "2026-01-09": { USD: " 1.5 ", PLN: "4.4" } });
    ok("a rate written as text is kept as a number", took.days === 1 && same(d.fx_history["2026-01-09"], { USD: 1.5, PLN: 4.4 })
      && d.settings.fx.USD === 1.5 && d.settings.fx.PLN === 4.4 && same(d.fx_history["2026-01-07"], { USD: 1.05, PLN: 4.1 }),
      JSON.stringify(d));
    const refused = service({ rates: response(404, JSON.stringify(GOOD.rates)) });
    const other = wallet(refused.WalletFile);
    const run = await ran(refused, [{ kind: "rates", currencies: ["USD", "PLN"], since: SINCE }], { onStep: take(refused, other) });
    ok("rates are not taken from an answer with another status than 200, whatever it holds",
      same(run.steps.map(x => x.refused), ["HTTP 404"]) && other.settings.fx.USD === 1 && !Object.keys(other.fx_history).length);
  }
  {
    const s = service();
    const names = { usd: 1, EURO: 2, PL: 3, GBP: 0.8 };
    const d = wallet(s.WalletFile, { fx: names });
    const list = s.PriceHistory.questions(d, SINCE);
    await ran(s, list.filter(q => q.kind === "rates"));
    await ran(s, [{ kind: "rates", currencies: Object.keys(names), since: SINCE }]);
    await s.Online.fetchFx(d);
    ok("a currency's name in small letters or of four letters is no code, and is not sent", same(list.at(-1).currencies, ["GBP"])
      && s.sent.length === 3 && s.sent.every(r => r.url.endsWith("?base=EUR&symbols=GBP")), s.sent.map(r => r.url).join());
    ok("three capital letters are a code", s.Rates.isCode("GBP") && !["usd", "Usd", "EURO", "PL", "GB1", "GBP "].some(s.Rates.isCode));
  }
  {
    const s = service();
    /** Bought at 100 on three days, the instrument `id`. */
    const bought = (days, id = "one", price = 100) => days.map((date, i) =>
      ({ id: `${id}${i}`, date, asset_id: id, type: "buy", quantity: 1, price, note: "XTB" }));
    const taken = (transactions, rows, id = "one", metal = false) => {
      const d = wallet(s.WalletFile, { transactions });
      return s.PriceHistory.takePrices(d, { asset_id: id, kind: "days", metal, symbol: "X.US", since: "2026-01-01" }, rows);
    };
    const late = [["2026-03-02", null, "150"], ["2026-03-03", null, "150"]];
    const old = bought(["2026-01-05", "2026-01-06", "2026-01-07"]);
    const kept = taken(old, late);
    ok("a series which begins later is not held to what was paid before it", kept.used && kept.gap === null && kept.taken === 2,
      JSON.stringify(kept));
    const near = taken([...old, ...bought(["2026-02-24", "2026-02-27", "2026-03-02"], "two")], late, "two");
    ok("one of another instrument, with trades within its days, still is", !near.used && near.gap > 33 && near.gap < 34, JSON.stringify(near));
    const six = taken(bought(["2026-02-24", "2026-02-24T18:00", "2026-02-24"]), late);
    const seven = taken(bought(["2026-02-23", "2026-02-23", "2026-02-23T01:00"]), late);
    ok("a trade is held to a close at most six days after its day", !six.used && six.gap > 33 && seven.used && seven.gap === null,
      `${JSON.stringify(six)} ${JSON.stringify(seven)}`);
    const timed = taken(bought(["2026-03-02T10:00", "2026-03-02T23:59", "2026-03-02 07:00"]),
      [["2026-03-02", null, "100"], ["2026-03-03", null, "150"]]);
    ok("a trade written with a time is held to the close of that day", timed.used && timed.gap === 0, JSON.stringify(timed));
    const first = taken(bought(["2026-03-01", "2026-03-01", "2026-03-01"]),
      [["2026-03-02", null, "100"], ["2026-03-03", null, "150"]]);
    ok("and to the first one on its day or after it", first.used && first.gap === 0, JSON.stringify(first));
    const gold = taken(bought(["2026-03-02", "2026-03-02", "2026-03-02"], "au"), late.map(([day]) => [day, null, "3000"]), "au", true);
    ok("a metal is not compared with the prices paid", gold.used && gold.gap === null && gold.taken === 2, JSON.stringify(gold));
  }

  // -------------------------------------------------------------- the whole answer, held to the prices paid
  {
    const s = service();
    const paid = ["2026-01-05", "2026-01-06", "2026-01-07"].map((date, i) =>
      ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" }));
    /** The answer to a question which asks from March on, with rows of January before it. */
    const taken = (january) => {
      const d = wallet(s.WalletFile, { transactions: paid });
      const rows = [["2026-03-02", null, "150"], ["2026-01-05", null, january], ["2026-01-06", null, january],
        ["2026-01-07", null, january], ["2026-01-08", null, "0"], ["2026-02-30", null, "9"], ["2026-03-03", null, "x"]];
      return { d, result: s.PriceHistory.takePrices(d, { asset_id: "one", kind: "days", metal: false, symbol: "X.US", since: "2026-03-01" }, rows) };
    };
    const own = taken("100");
    ok("a series asked from a late day is held to the prices paid by the earlier rows of its answer", own.result.used
      && own.result.gap === 0 && own.result.taken === 1 && own.result.newest === "2026-03-02", JSON.stringify(own.result));
    ok("only the rows of the period are taken, and only they are counted as bad, with those of no day",
      same(own.d.prices.one, { "2026-03-02": [null, 150] }) && own.result.bad === 2 && asset(own.d, "one").price === 150,
      `${JSON.stringify(own.result)} ${JSON.stringify(own.d.prices)}`);
    const foreign = taken("150");
    ok("so a foreign one is refused, with nothing of it kept", !foreign.result.used && foreign.result.gap > 33
      && foreign.result.gap < 34 && !foreign.d.prices.one && asset(foreign.d, "one").price === 5, JSON.stringify(foreign.result));
  }

  // -------------------------------------------------------------- a session which has not closed
  {
    const s = service();
    const { PriceHistory, WalletFile, Dates } = s;
    const { edge, past } = limits(Dates), until = Dates.addDays(edge, -1);
    const paid = [edge, edge, edge].map((date, i) =>
      ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" }));
    const asked = PriceHistory.questions(wallet(WalletFile), SINCE).find(q => q.asset_id === "one");
    const rows = [[edge, "7", "7"], [past, null, "0"], ["9999-12-30", null, "7"], [SINCE, "9", "10"]];
    const ofGaps = wallet(WalletFile, { transactions: paid });
    const closed = PriceHistory.takePrices(ofGaps, { ...asked, until }, rows);
    ok("a row of a day after the question's last session is neither taken nor counted", closed.taken === 1 && closed.bad === 0
      && closed.newest === SINCE && same(Object.keys(ofGaps.prices.one), [SINCE]), JSON.stringify(closed));
    ok("nor is a price paid held to it", closed.used && closed.gap === null, JSON.stringify(closed));
    const ofTool = wallet(WalletFile);
    const open = PriceHistory.takePrices(ofTool, asked, rows);
    ok("a question of the tool's names no such day: the newest weekday's row is taken, the bad ones counted", open.taken === 2
      && open.bad === 2 && open.newest === edge && ofTool.prices.one[edge][1] === 7, JSON.stringify(open));
    const listed = PriceHistory.gaps(wallet(WalletFile), "2026-03-09").list.filter(q => !q.skip);
    ok("every question of what is missing carries the last session, none of the tool's does",
      listed.length > 3 && listed.every(q => q.until === "2026-03-06")
      && PriceHistory.questions(wallet(WalletFile), SINCE).every(q => !("until" in q)), JSON.stringify(listed));
  }

  // -------------------------------------------------------------- which rates are taken
  {
    const s = service();
    const { PriceHistory, WalletFile, Dates, Rates } = s;
    const d = wallet(WalletFile, { fx: { USD: 1, PLN: 4, CHF: 1, GBP: 1, EUR: 1 } });
    const [tomorrow, later] = [1, 2].map(n => Dates.addDays(Dates.today(), n));
    const question = PriceHistory.questions(d, SINCE).at(-1);
    const took = PriceHistory.takeRates(d, question, {
      "2026-01-06": { USD: 0.000001, PLN: 1000000, CHF: 9e-7, GBP: 1000000.5 },
      "2026-01-07": { CHF: 1e-300, GBP: "2e6" },
      [tomorrow]: { USD: 1.2 }, [later]: { USD: 1.3, PLN: 4.4 }, "9999-12-31": {},
    });
    ok("a rate from 0.000001 to 1000000 is taken, any other is a bad one", took.days === 2
      && same(d.fx_history["2026-01-06"], { USD: 0.000001, PLN: 1000000 }) && !d.fx_history["2026-01-07"], JSON.stringify(took));
    ok("a day later than tomorrow is not taken, and its rates are bad ones", took.newest === tomorrow && d.settings.fx.USD === 1.2
      && d.settings.fx.PLN === 4 && !d.fx_history[later] && !d.fx_history["9999-12-31"] && took.bad === 7, JSON.stringify(took));
    ok("the currencies asked about which no day brought are told, the euro apart", same(took.absent, ["CHF", "GBP"]),
      JSON.stringify(took.absent));
    ok("all of them for an answer without a rate", same(PriceHistory.takeRates(d, question, {}).absent, ["USD", "PLN", "CHF", "GBP"]));
    ok("and the wallet opens", opens(s, d));
    ok("a rate to take is a number, or its text, between those", ["0.000001", 1, "1000000"].every(Rates.isQuote)
      && [0, -1, 9.99e-7, 1000000.01, "abc", "", null, true, Infinity, NaN, [2]].every(v => !Rates.isQuote(v)));
  }

  // -------------------------------------------------------------- a search for a paper, and the close of a day
  {
    const ROW = (code, exchange, name, type, currency, close, day) => ({ code, exchange, name, type, currency, close, day });
    // the answer to "orlen" as the go-between gives it: made up after the shape of what EODHD said, in EODHD's order
    const ORLEN = [
      ROW("PKN", "WAR", "Orlen SA", "Common Stock", "PLN", 85.5, "2026-12-24"),
      ROW("SAUBER-USD", "CC", "Orlen Sauber token", "Currency", "USD", 0.3, "2026-12-27"),
      ROW("PKY1", "F", "ORLEN S.A.", "Common Stock", "EUR", 19.9, "2026-12-24"),
      ROW("PKN", "PR", "Orlen SA", "Common Stock", "CZK", 480, "2026-12-24"),
      ROW("0FMN", "LSE", "Orlen SA", "Common Stock", "PLN", 85, "2026-12-24"),
      ROW("PSKOF", "US", "Orlen SA", "Common Stock", "USD", null, null),
      ROW("PKY", "F", "ORLEN S.A. UNSP.ADRS", "Common Stock", "EUR", 9.5, "2026-12-24"),
      ROW("ORLNY", "US", "Orlen SA ADR", "Common Stock", "USD", 11, "2026-12-24"),
    ];
    const found = async (answer, text = "orlen", options = {}) => {
      const s = service({ [text.trim()]: answer });
      return { s, got: await s.Online.search(text, { key: KEY, ...options }) };
    };
    const { s, got } = await found(ORLEN);
    ok("a search asks the go-between once, for the text, with the key in a header and no other: past the cache, no redirect, a signal to give it up", s.sent.length === 1 && s.sent[0].url === `${PROXY}/search/orlen`
      && Object.keys(s.sent[0].opts).sort().join() === "cache,headers,redirect,signal" && s.sent[0].opts.cache === "no-store" && s.sent[0].opts.redirect === "error"
      && same(s.sent[0].opts.headers, { "X-Price-Key": KEY }) && !s.sent[0].url.includes(KEY), JSON.stringify(s.sent.map(r => r.url)));
    ok("of the eight rows it keeps what the app can hold, in EODHD's order: Warsaw, Frankfurt's two, the American share and its receipt; not the token (a currency)",
      got.rows?.map(r => r.symbol).join() === "PKN.WAR,PKY1.F,PSKOF.US,PKY.F,ORLNY.US", JSON.stringify(got.rows?.map(r => r.symbol)));
    ok("it counts the shares of an exchange the table lacks (Prague, London) which it left out, and no other: not the token", got.skipped === 2, String(got.skipped));
    ok("a row is the symbol, the ticker the broker writes (PKN.PL), the name, the exchange, the currency, whether it is a fund or a receipt, and the last close with its day",
      same(got.rows[0], { symbol: "PKN.WAR", ticker: "PKN.PL", name: "Orlen SA", exchange: "WAR", currency: "PLN", etf: false, receipt: false, close: 85.5, day: "2026-12-24" }), JSON.stringify(got.rows[0]));
    ok("a close with no price or no day is none, both of it: the pair is told or not at all", got.rows[2].close === null && got.rows[2].day === null && got.rows[2].symbol === "PSKOF.US");
    ok("the tickers are those of the broker's: Warsaw's PL, Frankfurt's own where it has none, the American as it is", got.rows.map(r => r.ticker).join() === "PKN.PL,PKY1.F,PSKOF.US,PKY.F,ORLNY.US", got.rows.map(r => r.ticker).join());
    ok("a name which says it is a receipt (ADR, ADRS, GDR, ADS as a whole word) is marked, and the others are not", got.rows.map(r => r.receipt).join() === "false,false,false,true,true");
    const odd = [ROW("WEBN", "XETRA", "iShares MSCI World", "ETF", "EUR", 100, "2026-12-24"), ROW("RADRX", "US", "Radrx Systems", "Common Stock", "USD", 5, "2026-12-24"),
      ROW("BADR", "US", "Quadrs GDRS ADRsomething", "Preferred Stock", "USD", 5, "2026-12-24"), ROW("GDR", "US", "Plain GDR", "Common Stock", "USD", 5, "2026-12-24"),
      ROW("LOW", "US", "Ads Holdings adr", "Common Stock", "USD", 5, "2026-12-24")];
    const o = (await found(odd)).got;
    ok("a fund is marked, and its ticker is the broker's for Xetra (WEBN.DE); a receipt is a whole word only, in capitals (Radrx, ADRsomething, GDRS, Ads and a small-case adr are not)",
      o.rows[0].etf === true && o.rows[0].ticker === "WEBN.DE" && o.rows.map(r => r.receipt).join() === "false,false,false,true,false", JSON.stringify(o.rows));
    const dropped = [ROW("A", "WAR", "Wrong currency", "Common Stock", "EUR", 1, "2026-12-24"), ROW("B", "US", "A bond", "Bond", "USD", 1, "2026-12-24"), ROW("C", "US", "A fund", "Fund", "USD", 1, "2026-12-24"),
      ROW("bad code!", "US", "Bad code", "Common Stock", "USD", 1, "2026-12-24"), ROW("D", "US", "", "Common Stock", "USD", 1, "2026-12-24"), ROW("E", "US", "   ", "Common Stock", "USD", 1, "2026-12-24"),
      ROW("F", "US", null, "Common Stock", "USD", 1, "2026-12-24"), ROW("G", "US", "No currency", "Common Stock", null, 1, "2026-12-24"), ROW(null, "US", "No code", "Common Stock", "USD", 1, "2026-12-24"), ROW(7, "US", "A number for a code", "Common Stock", "USD", 1, "2026-12-24"), ROW("THIRTEENCHARSXXX", "US", "Long code", "Common Stock", "USD", 1, "2026-12-24"), ROW("I", "US", "Fine", "Common Stock", "USD", 1, "2026-12-24"), null, 7, "x"];
    const dr = (await found(dropped)).got;
    ok("it leaves out a row of another currency than its exchange's, of another type (a bond, a fund), with a code which is no code, with no name, with no currency, with a code which is a number, and what is no row; none of them counted as an exchange the app does not know",
      dr.rows.map(r => r.symbol).join() === "I.US" && dr.skipped === 0, JSON.stringify(dr));
    const dup = (await found([ROW("PKN", "WAR", "First", "Common Stock", "PLN", 1, "2026-12-24"), ROW("PKN", "WAR", "Second", "Preferred Stock", "PLN", 2, "2026-12-24"), ROW("PKN", "US", "Other exchange", "Common Stock", "USD", 3, "2026-12-24")])).got;
    ok("a symbol is told once, the first row's; the same code on another exchange is another symbol", dup.rows.map(r => r.name).join() === "First,Other exchange", JSON.stringify(dup));
    const odder = (await found([ROW("A", "US", "  Or\u0000d\u202eina\u200bry\t  name  ", "Common Stock", "USD", 1, "2026-12-24"), ROW("B", "US", "ó".repeat(100), "Common Stock", "USD", 1, "2026-12-24"),
      ROW("C", "US", "😀".repeat(100), "Common Stock", "USD", 1, "2026-12-24")])).got;
    ok("a name is cleaned of control and invisible characters, its spaces made one, and cut to 80 characters, of the letters, not of the bytes", odder.rows[0].name === "Or d ina ry name"
      && [...odder.rows[1].name].length === 80 && [...odder.rows[2].name].length === 80 && odder.rows[2].name.endsWith("😀"), JSON.stringify(odder.rows.map(r => r.name)));
    const prices = (await found([ROW("A", "US", "Zero", "Common Stock", "USD", 0, "2026-12-24"), ROW("B", "US", "Negative", "Common Stock", "USD", -1, "2026-12-24"), ROW("C", "US", "Text", "Common Stock", "USD", "5", "2026-12-24"),
      ROW("D", "US", "Huge", "Common Stock", "USD", 1e13, "2026-12-24"), ROW("E", "US", "No day", "Common Stock", "USD", 5, null), ROW("F", "US", "Bad day", "Common Stock", "USD", 5, "2026-02-30"),
      ROW("G", "US", "Short day", "Common Stock", "USD", 5, "2026-2-3"), ROW("H", "US", "Fine", "Common Stock", "USD", 5.25, "2026-12-24")])).got;
    ok("a close which is no price (0, below 0, a text, above 1e12) or a day which is none of the calendar's is told as none, both of the pair; the row stays", prices.rows.length === 8
      && prices.rows.slice(0, 7).every(r => r.close === null && r.day === null) && prices.rows[7].close === 5.25 && prices.rows[7].day === "2026-12-24", JSON.stringify(prices.rows.map(r => [r.close, r.day])));
    ok("the text is trimmed and written as part of the address: S&P 500 is S%26P%20500, and the key is in no address", await (async () => {
      const x = service({ "S&P 500": [] }); await x.Online.search("  S&P 500 ", { key: KEY });
      return x.sent.length === 1 && x.sent[0].url === `${PROXY}/search/S%26P%20500` && !x.sent[0].url.includes(KEY);
    })());
    ok("a search with no row in the answer has none, and none skipped", same((await found([])).got, { rows: [], skipped: 0 }));
    const twice = service({ orlen: ORLEN });
    await twice.Online.search("orlen", { key: KEY }); await twice.Online.search("orlen", { key: KEY });
    ok("a search is asked every time: nothing of it is kept", twice.sent.length === 2);
    const bad = ["", " ", "   ", "a".repeat(41), "a/b", "a?b", "..", "a..b", "-", "&", "a@b", "a\nb", "a%b", "<b>", 5, null, undefined, {}, ["a"]];
    const never = service({});
    const results = [];
    for(const t of bad) results.push(await never.Online.search(t, { key: KEY }));
    ok("a text which is none (empty, over 40 characters, with a slash, a question mark, two dots, no letter or digit, no text) is refused as `text`, and nothing is asked", never.sent.length === 0
      && results.every(r => same(r, { refused: "text" })), JSON.stringify(results));
    // a key pasted into the field of the search would go into the address (/search/<the key>): it is refused as a text, with nothing asked
    const pasted = service({}), LONG = "5ba84ea974ab42.45160048";
    const held = [];
    for(const [t, k] of [[KEY, KEY], [KEY.toLowerCase(), KEY], ["  " + KEY + "  ", KEY], ["orlen " + KEY, KEY], [KEY + " orlen", KEY], ["Orlen" + KEY.toUpperCase() + "x", KEY], [LONG.toUpperCase(), LONG], [LONG, LONG.toUpperCase()], ["orlen " + LONG, " " + LONG + " "]]) held.push(await pasted.Online.search(t, { key: k }));
    ok("a text which holds the key, in any case, with other words round it or alone, is refused as `text` and nothing is asked: the key is never in an address", pasted.sent.length === 0 && held.length === 9 && held.every(r => same(r, { refused: "text" })), JSON.stringify(held));
    const part = service({ test7key: [], orlen: [] });
    await part.Online.search("test7key", { key: KEY }); await part.Online.search("orlen", { key: KEY });
    ok("a text which holds only a part of the key, or none of it, is asked as any text is", part.sent.length === 2 && part.sent[0].url === `${PROXY}/search/test7key`);
    ok("a key of nothing but spaces holds no text: it does not make every text a refused one", !same(await service({ orlen: [] }).Online.search("orlen", { key: "   " }), { refused: "text" }));
    const none = service({}, ""), keyless = service({});
    ok("without a go-between nothing is asked (`unsent`), and without a key neither (`key`): in this order after the text", same(await none.Online.search("orlen", { key: KEY }), { refused: "unsent" }) && none.sent.length === 0
      && same(await keyless.Online.search("orlen", { key: "" }), { refused: "key" }) && same(await keyless.Online.search("orlen", {}), { refused: "key" }) && keyless.sent.length === 0);
    const words = [];
    for(const [status, word] of [[401, "key"], [402, "limit"], [404, "symbol"], [403, "plan"], [502, "service"], [403, "origin"]]) {
      const w = service({ orlen: refusal(status, word) });
      const r = await w.Online.search("orlen", { key: KEY });
      if(!same(r, { refused: word }) || w.sent.length !== 1) words.push(`${word}: ${JSON.stringify(r)}`);
    }
    ok("the go-between's words of refusal (key, limit, symbol, plan, service, origin) come back as they are, each after one question", !words.length, words.join("; "));
    const other = await found(refusal(500, "who knows"));
    ok("a refusal in a word the page does not know is the service's failing", same(other.got, { refused: "service" }));
    const notList = [{}, "x", 5, null, { rows: [] }];
    const lists = [];
    for(const b of notList) lists.push((await found(response(200, JSON.stringify(b)))).got);
    ok("an answer which is no list is the service's failing", lists.every(r => same(r, { refused: "service" })), JSON.stringify(lists));
    const slowly = (n) => (url, opts, count) => count <= n ? refusal(429, "pace", { "Retry-After": "7" })() : { ok: true, status: 200, headers: { get: () => null }, json: async () => ORLEN };
    const waits = [], paced = service({ orlen: slowly(1) });
    const p = await paced.Online.search("orlen", { key: KEY, pause: async (ms) => waits.push(ms), onWait: (ms) => waits.push("told " + ms) });
    ok("a refusal for asking too fast is waited out once, as the run of prices does, and the search asked once more; the one who asks is told of the wait", p.rows?.length === 5 && paced.sent.length === 2 && same(waits, ["told 7000", 7000]), JSON.stringify([waits, p]));
    const slow2 = service({ orlen: slowly(2) });
    ok("a second refusal for asking too fast is the answer: `pace`", same(await slow2.Online.search("orlen", { key: KEY, pause: async () => {} }), { refused: "pace" }) && slow2.sent.length === 2);
    const keyed = 'se"cr et&1', echo = [keyed, encodeURIComponent(keyed), JSON.stringify(keyed).slice(1, -1)].join(" ");
    const leaky = service({ orlen: [ROW("K", "US", `Name ${echo}`, "Common Stock", "USD", 1, "2026-12-24"), ROW("L", "US", "Other", "Common Stock", "USD", 1, "2026-12-24")] });
    const lk = await leaky.Online.search("orlen", { key: keyed });
    ok("the key is in no name which comes back: the places it stands in are blanked out, the row stays", lk.rows.length === 2 && !JSON.stringify(lk).includes(keyed) && !JSON.stringify(lk).includes(encodeURIComponent(keyed)) && lk.rows[0].name.includes("***"), JSON.stringify(lk));
    const thrown = service({ orlen: () => { throw new Error(`cannot reach ${PROXY} with ${keyed} ${"x".repeat(300)}`); } });
    const f = await thrown.Online.search("orlen", { key: keyed });
    ok("a failure of the network is `failed`, with its message short and the key out of it, and nothing is thrown", f.refused === "failed" && typeof f.message === "string" && !f.message.includes(keyed), JSON.stringify(f));
    const stop = new AbortController();
    stop.abort();
    const stopped = service({ orlen: ORLEN });
    ok("a search given up at a stop asks nothing and says `stopped`", same(await stopped.Online.search("orlen", { key: KEY, signal: stop.signal }), { refused: "stopped" }) && stopped.sent.length === 0);
    const holding = new AbortController(), hung = service({ orlen: () => new Promise(() => {}) });
    const waiting = hung.Online.search("orlen", { key: KEY, signal: holding.signal });
    await new Promise(r => setImmediate(r));
    holding.abort();
    ok("one under way is given up when the stop comes, and said so", same(await waiting, { refused: "stopped" }));
  }
  {
    const DAYS = eod([["2026-11-17", 83, 84], ["2026-11-16", 82, 83], ["2026-11-13", 81, 82], ["2026-11-12", 80, 81], ["2026-11-10", 79, 80]]);
    const on = async (day, answer = DAYS, options = {}, symbol = "PKN.WAR") => {
      const s = service({ [symbol]: answer });
      return { s, got: await s.Online.closeOn(symbol, day, { key: KEY, ...options }) };
    };
    const { s, got } = await on("2026-11-16");
    ok("the close of a day is asked once, from ten days before it, with the key in a header, and is the close of that day: 83 (the session after it closed at 84, the one before at 82)",
      s.sent.length === 1 && s.sent[0].url === `${PROXY}/eod/PKN.WAR?from=2026-11-06` && same(s.sent[0].opts.headers, { "X-Price-Key": KEY }) && same(got, { close: 83, day: "2026-11-16" }), JSON.stringify([s.sent.map(r => r.url), got]));
    ok("a day with no session (a Saturday) has the close of the session before it, and says which day it is from", same((await on("2026-11-14")).got, { close: 82, day: "2026-11-13", why: "weekend" }));
    ok("so does a day of a long weekend with the rows out of order: the last session before it, whatever the order of the rows", same((await on("2026-11-15", [...DAYS].reverse())).got, { close: 82, day: "2026-11-13", why: "weekend" })
      && same((await on("2026-11-15", [DAYS[2], DAYS[0], DAYS[4], DAYS[1], DAYS[3]])).got, { close: 82, day: "2026-11-13", why: "weekend" }));
    ok("a row of a weekend is no close, as the history does not keep one: of a Saturday's and a Sunday's rows the Friday's is taken for a Sunday, for the Saturday and for the Monday before its session",
      same((await on("2026-11-15", eod([["2026-11-14", 90, 91], ["2026-11-15", 92, 93], ["2026-11-13", 81, 82]]))).got, { close: 82, day: "2026-11-13", why: "weekend" })
      && same((await on("2026-11-14", eod([["2026-11-14", 90, 91], ["2026-11-13", 81, 82]]))).got, { close: 82, day: "2026-11-13", why: "weekend" })
      && same((await on("2026-11-16", eod([["2026-11-14", 90, 91], ["2026-11-13", 81, 82]]))).got, { close: 82, day: "2026-11-13", why: "no_session" })
      && same((await on("2026-11-15", eod([["2026-11-14", 90, 91]]))).got, { refused: "none", first: null }));
    ok("a day which has no close yet (today, before the session is closed) is the last one known", same((await on("2026-11-18", DAYS, { on: "2026-11-18" })).got, { close: 84, day: "2026-11-17", why: "not_yet" }));
    ok("rows of days after it are left out, and a row with a close which is no price is no row: the one before it is taken", same((await on("2026-11-16", eod([["2026-11-16", 82, 0], ["2026-11-13", 81, 82], ["2026-11-17", 83, 84]]))).got, { close: 82, day: "2026-11-13", why: "no_session" })
      && same((await on("2026-11-16", eod([["2026-11-16", 82, "x"], ["2026-11-13", 81, -2], ["2026-11-12", 80, null], ["2026-11-10", 79, 80]]))).got, { close: 80, day: "2026-11-10", why: "no_session" }));
    ok("a row with a day which is none is no row, one with a time of day in it too", same((await on("2026-11-16", eod([["2026-11-31", 1, 99], ["soon", 1, 98], [null, 1, 97], ["2026-11-14T10:00:00", 1, 96], ["2026-11-13", 81, 82]]))).got, { close: 82, day: "2026-11-13", why: "no_session" }));
    {
      const gone = eod([["2026-11-13", 81, 82], ["2026-11-12", 80, 81]]), asked = async (day, today) => (await on(day, gone, { on: today })).got;
      const week = { close: 82, day: "2026-11-13", why: "weekend" }, soon = { close: 82, day: "2026-11-13", why: "not_yet" }, none = { close: 82, day: "2026-11-13", why: "no_session" };
      ok("a close of an earlier day says why: a Saturday or a Sunday had no session (today or not); today or yesterday, a weekday, may not be closed yet; an earlier weekday had no session",
        same(await asked("2026-11-14", "2026-11-14"), week) && same(await asked("2026-11-15", "2026-11-16"), week)
        && same(await asked("2026-11-16", "2026-11-16"), soon) && same(await asked("2026-11-16", "2026-11-17"), soon)
        && same(await asked("2026-11-16", "2026-11-18"), none) && same(await asked("2026-11-16", "2026-12-29"), none),
        JSON.stringify([await asked("2026-11-16", "2026-11-16"), await asked("2026-11-16", "2026-11-18"), await asked("2026-11-14", "2026-11-14")]));
      ok("a close of the day asked says nothing of why, and a refusal gives no reason of that kind", !("why" in (await on("2026-11-13", gone, { on: "2026-11-13" })).got) && !("why" in (await on("2026-11-05", gone)).got));
    }
    ok("a close as a text of a number is a price, the opening is not read", same((await on("2026-11-16", eod([["2026-11-16", "x", "83.5"]]))).got, { close: 83.5, day: "2026-11-16" }));
    const early = await on("2026-11-05");
    ok("where nothing is up to that day it is refused as `none`, with the first day the service has a close from: a free key reaches back a year only", same(early.got, { refused: "none", first: "2026-11-10" }), JSON.stringify(early.got));
    ok("and with no rows at all there is no such day", same((await on("2026-11-16", [])).got, { refused: "none", first: null }));
    const gold = await on("2026-01-13", GOOD["XAUUSD.FOREX"], { metal: true, units: 31.1034768 }, "XAUUSD.FOREX");
    ok("the close of a metal held in grams is the ounce's in cents first, then divided by the units of the quotation: 3000.127 is 3000.13, over 31.1034768, kept to the millionth", gold.got.day === "2026-01-13" && gold.got.close === Math.round(3000.13 / 31.1034768 * 1e6) / 1e6, JSON.stringify(gold.got));
    const share = await on("2026-01-13", GOOD["TWO.US"], { units: 1 }, "TWO.US");
    ok("a share's close is not divided, whatever else it is given", same(share.got, { close: 21, day: "2026-01-13" }));
    ok("a close which would be a price only above 1e12 or at 0 after the division is none: a row of such a close is no row", same((await on("2026-11-16", eod([["2026-11-16", 1, 1e13], ["2026-11-13", 1, 5]]))).got, { close: 5, day: "2026-11-13", why: "no_session" }));
    const never = service({});
    const bads = [];
    for(const [symbol, day] of [["x", "2026-11-16"], ["PKN WAR", "2026-11-16"], ["PKN.WAR&x=1", "2026-11-16"], ["", "2026-11-16"], [null, "2026-11-16"], ["PKN.WAR", "2026-13-01"], ["PKN.WAR", "soon"], ["PKN.WAR", ""], ["PKN.WAR", null], ["PKN.WAR", "2026-2-3"]]) {
      bads.push(await never.Online.closeOn(symbol, day, { key: KEY }));
    }
    ok("a symbol or a day which may not be sent is refused as `unsent`, and nothing is asked", never.sent.length === 0 && bads.every(r => same(r, { refused: "unsent" })), JSON.stringify(bads));
    const LONG = "5ba84ea974ab42.45160048", shaped = service({});
    ok("a symbol which is the key, in any case, is refused as `unsent` though it has the shape of a symbol, and nothing is asked: the key is never in an address",
      same(await shaped.Online.closeOn(LONG.toUpperCase(), "2026-11-16", { key: LONG }), { refused: "unsent" }) && same(await shaped.Online.closeOn(LONG, "2026-11-16", { key: LONG.toUpperCase() }), { refused: "unsent" }) && shaped.sent.length === 0);
    const none = service({}, ""), keyless = service({});
    ok("with no go-between it is `unsent`, with no key `key`, and nothing is asked", same(await none.Online.closeOn("PKN.WAR", "2026-11-16", { key: KEY }), { refused: "unsent" })
      && same(await keyless.Online.closeOn("PKN.WAR", "2026-11-16", { key: "" }), { refused: "key" }) && !none.sent.length && !keyless.sent.length);
    const words = [];
    for(const [status, word] of [[401, "key"], [402, "limit"], [404, "symbol"], [403, "plan"], [502, "service"], [403, "origin"]]) {
      const w = await on("2026-11-16", refusal(status, word));
      if(!same(w.got, { refused: word }) || w.s.sent.length !== 1) words.push(`${word}: ${JSON.stringify(w.got)}`);
    }
    ok("the go-between's words come back as they are, each after one question", !words.length, words.join("; "));
    ok("an answer which is no list is the service's failing", same((await on("2026-11-16", response(200, JSON.stringify({ rows: [] })))).got, { refused: "service" }));
    const slowly = (url, opts, count) => count <= 1 ? refusal(429, "pace", { "Retry-After": "3" })() : { ok: true, status: 200, headers: { get: () => null }, json: async () => DAYS };
    const waits = [], paced = service({ "PKN.WAR": slowly });
    const p = await paced.Online.closeOn("PKN.WAR", "2026-11-16", { key: KEY, pause: async (ms) => waits.push(ms) });
    ok("a refusal for asking too fast is waited out once and asked again", same(p, { close: 83, day: "2026-11-16" }) && same(waits, [3000]) && paced.sent.length === 2);
    const keyed = 'se"cr et&1';
    const thrown = service({ "PKN.WAR": () => { throw new Error(`cannot reach ${PROXY} with ${keyed} ${"x".repeat(300)}`); } });
    const f = await thrown.Online.closeOn("PKN.WAR", "2026-11-16", { key: keyed });
    ok("a failure of the network is `failed`, the message short and without the key", f.refused === "failed" && !f.message.includes(keyed) && f.message.length <= 160, JSON.stringify(f));
    const stop = new AbortController();
    stop.abort();
    const stopped = service({ "PKN.WAR": DAYS });
    ok("one given up at a stop is `stopped` and asks nothing", same(await stopped.Online.closeOn("PKN.WAR", "2026-11-16", { key: KEY, signal: stop.signal }), { refused: "stopped" }) && stopped.sent.length === 0);
    const again = service({ "PKN.WAR": DAYS });
    await again.Online.closeOn("PKN.WAR", "2026-11-16", { key: KEY }); await again.Online.closeOn("PKN.WAR", "2026-11-16", { key: KEY });
    ok("a close is asked every time: nothing of it is kept", again.sent.length === 2);
  }

  // -------------------------------------------------------------- the rate of one currency, asked once at a click
  {
    const RATE = { base: "EUR", date: "2026-12-26", rates: { USD: 1.17 } };
    const s = service({ rates: RATE });
    const got = await s.Online.rateOf("USD");
    ok("the rate of a currency is asked once of the rate service, for one code, with no key, past the cache, with a signal to give it up",
      same(got, { rate: 1.17, date: "2026-12-26" }) && s.sent.length === 1 && s.sent[0].url === "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD"
      && s.sent[0].key === undefined && Object.keys(s.sent[0].opts).sort().join() === "cache,signal" && s.sent[0].opts.cache === "no-store", JSON.stringify([got, s.sent]));
    const texty = service({ rates: { rates: { USD: "1.17" } } });
    ok("a rate written as a text is a number when it is given", same((await texty.Online.rateOf("USD")).rate, 1.17));
    const nowhere = service({ rates: { rates: { USD: 1.17 } } });
    ok("an answer with no date is of today", (await nowhere.Online.rateOf("USD")).date === nowhere.Dates.today());
    const odd = [];
    for(const code of ["EUR", "", "my savings", "usd", "US", "USDT1", undefined, 5]) {
      const one = service({ rates: RATE });
      const res = await one.Online.rateOf(code);
      if(!same(res, { refused: "code" }) || one.sent.length) odd.push(String(code));
    }
    ok("a text which is no currency code, and the euro itself, is refused as `code` and nothing is asked", !odd.length, odd.join(" "));
    const words = [];
    for(const [name, answer, want] of [["no rate for the code", { base: "EUR", rates: { PLN: 4.2 } }, "service"], ["zero", { rates: { USD: 0 } }, "service"],
      ["negative", { rates: { USD: -1.1 } }, "service"], ["text which is no number", { rates: { USD: "much" } }, "service"], ["not a number", { rates: { USD: null } }, "service"],
      ["no rates at all", {}, "service"], ["a refusal of the service", refusal(500, "x"), "service"], ["a refused status with a good body", response(503, RATE), "service"], ["a failing network", () => { throw new Error("down"); }, "failed"]]) {
      const one = service({ rates: answer });
      const res = await one.Online.rateOf("USD");
      if(!same(res, { refused: want }) || one.sent.length !== 1) words.push(`${name}: ${JSON.stringify(res)}`);
    }
    ok("an answer without a rate which may be taken is the service's failing, a network which fails is `failed`, each after one question", !words.length, words.join("; "));
    const stop = new AbortController();
    stop.abort();
    const gone = service({ rates: (url, opts) => { if(opts.signal.aborted) throw new Error("aborted"); return { ok: true, status: 200, headers: { get: () => null }, json: async () => RATE }; } });
    ok("one given up at a stop is `stopped`, the stop being joined to the question's own signal", same(await gone.Online.rateOf("USD", { signal: stop.signal }), { refused: "stopped" }));
    ok("and the same question with no stop is answered", same(await gone.Online.rateOf("USD"), { rate: 1.17, date: "2026-12-26" }));
  }

  // -------------------------------------------------------------- the whole way: a search, the close of the day, the purchase, the import
  // The broker's export is made up here; nothing is the owner's. Orlen of Warsaw: found by "orlen", bought on 1 December in zlotys from the home account in euros, imported as the broker writes it.
  {
    const SEARCH = [{ code: "PKN", exchange: "WAR", name: "Orlen SA", type: "Common Stock", currency: "PLN", close: 85.5, day: "2026-12-24" }];
    const s = service({ orlen: SEARCH, "PKN.WAR": eod([["2026-11-30", 74, 74.5], ["2026-12-01", 74, 75], ["2026-12-02", 75, 76]]) });
    const { Online, Purchases, Xtb, Transactions, WalletFile } = s;
    const d = WalletFile.parse(fs.readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
    d.fx_history = { "2026-12-01": { PLN: 4.5 } };
    const found = (await Online.search("orlen", { key: KEY })).rows[0];
    const price = await Online.closeOn(found.symbol, "2026-12-01", { key: KEY });
    ok("the search finds Orlen, with the ticker of the broker's, and the close of the day asked for is that day's: 75 zlotys", found.symbol === "PKN.WAR" && found.ticker === "PKN.PL" && same(price, { close: 75, day: "2026-12-01" }), JSON.stringify([found, price]));
    const bought = Purchases.record(d, { paper: { name: found.name, ticker: found.ticker, symbol: found.symbol, currency: found.currency, bucket: "fortress" },
      date: "2026-12-01", quantity: 3, price: price.close, currency: "PLN", from: "home" }, "2026-12-28");
    ok("three units at 75 zlotys on a day with 4.5 zlotys to the euro are 50 euros out of the home account: 130 less 50 is 80", bought.added && bought.booked === -50 && d.cash.find(c => c.id === "home").amount === 80);
    ok("the new instrument has the symbol and the ticker the search gave and the currency of its exchange, and the wallet opens", (() => {
      const a = d.assets.find(x => x.id === bought.assetId);
      return a.price_symbol === "PKN.WAR" && a.ticker === "PKN.PL" && a.currency === "PLN" && !WalletFile.check(d).length;
    })());
    const x = { date: "2026-12-20", names: { "PKN.PL": "Orlen SA" }, closed: [], cash: [], lots: [{ id: "7", ticker: "PKN.PL", side: "BUY", volume: 3, openPrice: 75, openDate: "2026-12-01", price: 80 }] };
    let refusedWith = null, named = null;
    try { Xtb.apply(d, x); } catch(e) { refusedWith = e.key; named = e.vars?.name; }
    ok("the broker's export of the same lot, imported over the purchase made by hand, is refused for the quantity it would count twice, as it is for any instrument, and nothing changes", refusedWith === "err_xtb_quantity" && d.assets.filter(a => a.price_symbol === "PKN.WAR").length === 1);
    ok("and the refusal names the paper, so that the entry made by hand can be found", named === found.name, String(named));
    Transactions.remove(d, [d.transactions.at(-1).id]);
    const imported = Xtb.apply(d, x);
    ok("with the purchase of the same lot taken out, the import is of the one instrument: the paper which the search made, whose ticker is the broker's, none is added",
      d.assets.filter(a => a.price_symbol === "PKN.WAR").length === 1 && d.assets.filter(a => a.ticker === "PKN.PL").length === 1 && d.assets.filter(a => /orlen/i.test(a.name)).length === 1
      && d.transactions.filter(t => t.asset_id === bought.assetId).length === 1, JSON.stringify(imported).slice(0, 200));
    const other = WalletFile.parse(fs.readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
    other.assets.push(WalletFile.instrument({ id: "mine", name: "Orlen by hand", category: "equities", bucket: "fortress", currency: "PLN", price_symbol: "PKN.WAR", ticker: "WSE:PKN" }));
    Xtb.apply(other, x);
    ok("an instrument made by hand with the symbol, whatever ticker it was typed with, is that one too", other.assets.filter(a => a.price_symbol === "PKN.WAR").length === 1 && other.assets.find(a => a.id === "mine").ticker === "PKN.PL");
  }

  // -------------------------------------------------------------- the tool
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fortress-prices-"));
  try {
    const { WalletFile, Dates } = service();
    const stub = path.join(dir, "stub.cjs"), file = path.join(dir, "wallet.json"), cache = path.join(dir, "cache");
    const answers = path.join(dir, "answers.json");
    // the network of the tool: EODHD (which the go-between of the tool's own process asks) and Frankfurter. Requests and pauses go to
    // the error output; "fail" makes a request fail, naming its address and the key; {__status} is a refusal, {__retry} the time it asks to wait
    fs.writeFileSync(stub, `const answers = JSON.parse(require("node:fs").readFileSync(process.env.ANSWERS, "utf8"));
      globalThis.fetch = async (url, options) => {
        process.stderr.write(url + "\\n");
        process.stderr.write("cache " + options?.cache + "\\n");
        const u = new URL(url);
        const name = u.hostname === "api.frankfurter.dev" ? "rates" : decodeURIComponent(u.pathname.split("/")[3] ?? "");
        const body = Object.hasOwn(answers, name) ? answers[name] : { __status: 404 };
        if(body === "fail") throw new Error("cannot reach " + url + " with " + process.env.KEY);
        const status = body.__status ?? 200;
        return { ok: status === 200, status, headers: { get: (n) => n === "Retry-After" && body.__retry ? String(body.__retry) : null },
          json: async () => body, text: async () => JSON.stringify(body) };
      };
      const wait = globalThis.setTimeout;
      globalThis.setTimeout = (fn, ms) => { process.stderr.write("pause " + ms + "\\n"); return wait(fn, 0); };\n`);
    const tool = (given, args = [`--since=${SINCE}`], target = file) => {
      fs.writeFileSync(answers, JSON.stringify(given));
      const run = spawnSync(process.execPath, ["--require", stub, path.join(APP, "tools", "fetch-prices.cjs"), ...(target ? [target] : []), ...args],
        { encoding: "utf8", env: { ...process.env, ANSWERS: answers, KEY, FORTRESS_PRICE_CACHE: cache }, timeout: 60000 });
      const lines = run.stderr.trim().split("\n");
      return { status: run.status, out: run.stdout.replace(/\r/g, "").trimEnd(), asked: lines.filter(l => l.startsWith("https:")),
        pauses: lines.filter(l => l.startsWith("pause ")), caches: lines.filter(l => l.startsWith("cache ")) };
    };
    const written = () => WalletFile.parse(fs.readFileSync(file, "utf8"));
    const given = {
      "ONE.XETRA": eod([["2026-01-12", 11.4, 11.5], ["2026-01-13", 11.6, 11.7], ["2026-01-05", 11, 11], ["2026-01-19", 11, 0], ["2026-01-10", 3, 3]]),
      "TWO.US": { __status: 404 },
      "XAUUSD.FOREX": eod([["2026-01-13", 2995, 3000.127], ["2026-01-12", 2980, 2990]]),
      "XAGUSD.FOREX": eod([["2026-01-13", 30, 30.5]]),
      rates: { rates: { "2026-01-13": { USD: 1.2, PLN: 4.25, GBP: 0.8 } } },
    };
    const start = WalletFile.serialize(wallet(WalletFile));
    fs.writeFileSync(file, start);

    const first = tool(given, [`--since=${SINCE}`, "--daily"]);
    const copy = first.out.match(/previous version kept in (.*)$/)?.[1];
    const lines = [
      "--daily is no longer needed: the daily prices are what is always asked.",
      "  First share: 3 days, 2026-01-05 to 2026-01-13, bad rows skipped: 1",
      "  Gold bar: 2 days, 2026-01-12 to 2026-01-13",
      "  By hand: no price symbol, price stays manual",
      "  Odd symbol: price symbol not sent (CODE.EXCHANGE in capitals, as NKE.US), price stays manual",
      "  TWO.US: refused (symbol)",
      "  Silver coin: 1 days, 2026-01-13 to 2026-01-13",
      "  exchange rates: 1 dates, newest 2026-01-13, bad rates skipped: 1",
      "requests used now: 4",
      `history: 3 days rebuilt since ${SINCE}; previous version kept in ${copy}`,
    ];
    ok("the tool says what came of every instrument, of the rates and of the history, and that --daily is no longer needed",
      first.status === 0 && first.out === lines.join("\n"), first.out);
    ok("it asks EODHD for each instrument in one request, from the day it was told, and the rates of Frankfurter: five requests, no pause",
      first.asked.length === 5 && first.pauses.length === 0 && first.asked.filter(u => u.startsWith("https://eodhd.com/api/eod/")).length === 4
      && first.asked.every(u => !u.includes("eodhd.com") || u.endsWith(`&fmt=json&from=${SINCE}`)), first.asked.join("\n"));
    ok("the key goes to EODHD as its token and to no one else", first.asked.filter(u => u.includes(KEY)).length === 4
      && first.asked.filter(u => u.includes(KEY)).every(u => u.startsWith("https://eodhd.com/api/eod/") && u.includes(`?api_token=${KEY}&`))
      && !first.out.includes(KEY), first.asked.join("\n"));
    ok("each of its requests, to either service, goes past the cache", same(first.caches, Array(5).fill("cache no-store")),
      first.caches.join(", "));
    const d = written();
    ok("the wallet it writes holds the prices, the rates and the history, the weekend's row left out", asset(d, "one").price === 11.7 && asset(d, "au").price === 3000.13
      && asset(d, "au").price_symbol === "XAUUSD.FOREX" && d.prices.one["2026-01-13"][0] === 11.6 && !d.prices.one["2026-01-10"] && d.settings.fx.USD === 1.2
      && d.history.length === 4 && d.history.at(-1).date === Dates.today(), JSON.stringify(d.history.map(h => h.date)));
    ok("the copy it keeps holds the wallet as it was", !!copy && fs.readFileSync(copy, "utf8") === start);
    const stored = fs.existsSync(cache) ? fs.readdirSync(cache).sort() : [];
    ok("it stores each answer in the folder named to it, a file a question, without the key", same(stored,
      ["ONE.XETRA", "XAGUSD.FOREX", "XAUUSD.FOREX"].map(symbol => `${Dates.today()}_${symbol}_${SINCE}.json`))
      && stored.every(f => !fs.readFileSync(path.join(cache, f), "utf8").includes(KEY)), stored.join());

    const second = tool(given);
    ok("run again, it asks only for what it was refused, and for the rates", second.status === 0 && second.asked.length === 2
      && !second.pauses.length && /requests used now: 1\n/.test(second.out), second.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const limited = tool({ ...given, "XAUUSD.FOREX": { __status: 402 } });
    ok("at the limit it writes what it has, asks no more instruments, and says so", limited.status === 0 && limited.asked.length === 3
      && limited.out.includes("  XAUUSD.FOREX: refused (limit)\n") && limited.out.includes("  TWO.US: not asked, the limit was refused\n")
      && /requests used now: 2 \(limit reached, run again tomorrow\)/.test(limited.out), limited.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const refused = tool({ ...given, "ONE.XETRA": { __status: 401 } });
    ok("a key which is refused ends the instruments too, and is said", refused.status === 0 && refused.asked.length === 2
      && refused.out.includes("  ONE.XETRA: refused (key)\n") && /requests used now: 1 \(the key was refused\)/.test(refused.out), refused.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const failing = tool({ ...given, "XAUUSD.FOREX": { __status: 500 }, "XAGUSD.FOREX": { __status: 403 } });
    ok("the service failing, or a plan which does not reach a symbol, refuses that one instrument only", failing.status === 0 && failing.asked.length === 5
      && failing.out.includes("  XAUUSD.FOREX: refused (service)\n") && failing.out.includes("  XAGUSD.FOREX: refused (plan)\n")
      && failing.out.includes("  First share: 3 days"), failing.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const slow = tool({ ...given, "ONE.XETRA": { __status: 429, __retry: 7 } });
    ok("a refusal for asking too fast is waited out for as long as it says, and asked once more: a second refusal stands", slow.status === 0
      && same(slow.pauses, ["pause 7000"]) && slow.out.includes("  ONE.XETRA: refused (pace)\n") && slow.asked.length === 6, `${slow.pauses}\n${slow.out}`);

    fs.rmSync(cache, { recursive: true, force: true });
    const copies = () => fs.readdirSync(dir).filter(f => f.includes(".backup-"));
    for(const f of copies()) fs.rmSync(path.join(dir, f));
    const text = fs.readFileSync(file, "utf8");
    const broken = tool({ ...given, rates: "fail" });
    ok("a request which fails ends it with the reason, the key blanked out", broken.status === 1
      && /\nERROR cannot reach https:\/\/api\.frankfurter\.dev\/\S+ with \*\*\*$/.test(broken.out) && !broken.out.includes(KEY), broken.out);
    ok("and the wallet is left as it was, with no copy made", fs.readFileSync(file, "utf8") === text && !copies().length,
      copies().join());

    const euros = wallet(WalletFile, { fx: {} });
    fs.writeFileSync(file, WalletFile.serialize(euros));
    const alone = tool(given);
    ok("for a wallet without foreign currencies it asks for no rates, and says so", alone.status === 0
      && !alone.asked.some(u => u.includes("frankfurter")) && /exchange rates: not asked/.test(alone.out)
      && same(written().settings.fx, {}), alone.out);

    fs.rmSync(cache, { recursive: true, force: true });
    fs.writeFileSync(file, start);
    const senseless = tool({ ...given, "ONE.XETRA": eod([["2026-01-12", 11.5, 11.5], ["9999-12-30", 12, 12], ["2026-01-19", 1, 1e13]]),
      rates: { rates: { "2026-01-12": {}, "2026-01-13": { USD: "1.5" } } } });
    ok("the tool skips and counts a day yet to come and a price beyond 1e12, and writes a rate as a number", senseless.status === 0
      && senseless.out.includes("  First share: 1 days, 2026-01-12 to 2026-01-12, bad rows skipped: 2\n")
      && senseless.out.includes("  exchange rates: 1 dates, newest 2026-01-13\n") && written().settings.fx.USD === 1.5
      && written().fx_history["2026-01-13"].USD === 1.5 && !written().fx_history["2026-01-12"], senseless.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const paid = ["08", "09", "10"].map(day => ({ id: `x${day}`, date: `2025-12-${day}`, asset_id: "one", type: "buy",
      quantity: 1, price: 100, note: "XTB" }));
    fs.writeFileSync(file, WalletFile.serialize(wallet(WalletFile, { transactions: paid })));
    const judged = tool({ ...given, "ONE.XETRA": eod([["2026-01-12", 150, 150], ["2025-12-12", 150, 150]]),
      rates: { rates: { "2026-01-13": { USD: 1e-9, PLN: 4.25 }, "9999-12-31": { USD: 9 } } } });
    ok("the tool holds a series to the prices paid by the rows before its period, and skips rates beyond sense",
      judged.status === 0 && judged.out.includes("  First share: ONE.XETRA differs from the prices paid by 33.3% – not used\n")
      && judged.out.includes("  exchange rates: 1 dates, newest 2026-01-13, bad rates skipped: 2\n")
      && written().settings.fx.USD === 1 && written().settings.fx.PLN === 4.25 && !written().prices.one, judged.out);

    // what the page remembers as asked about is the page's: the tool writes none and changes none
    const unasked = (d) => d.fx_asked === null && d.assets.every(a => same(a.price_asked, {}));
    for(const [what, memory] of [["with nothing remembered gets nothing remembered", null],
      ["which remembers something keeps just that", { fx_asked: { from: "2026-01-05", to: "2026-01-09", currencies: ["USD"] },
        price_asked: { days: ["2026-01-05", "2026-01-09"] } }]]) {
      fs.rmSync(cache, { recursive: true, force: true });
      const d = wallet(WalletFile);
      if(memory) {
        d.fx_asked = memory.fx_asked;
        asset(d, "one").price_asked = memory.price_asked;
      }
      fs.writeFileSync(file, WalletFile.serialize(d));
      const run = tool(given);
      const after = written();
      ok(`a wallet ${what} by the tool`, run.status === 0 && after.prices.one["2026-01-13"]
        && (memory ? same(after.fx_asked, memory.fx_asked) && same(asset(after, "one").price_asked, memory.price_asked)
          && same(asset(after, "au").price_asked, {}) : unasked(after)),
      JSON.stringify([after.fx_asked, after.assets.map(a => a.price_asked)]));
    }

    // the arguments: a file is always named, and a wallet without a key asks nothing
    const unnamed = tool(given, [], null);
    ok("the file is always named: without one the tool asks nothing, says how it is used and fails", unnamed.status === 1 && !unnamed.asked.length
      && unnamed.out.startsWith("node tools/fetch-prices.cjs <wallet.json>"), unnamed.out);
    fs.writeFileSync(file, start);
    const badDay = tool(given, ["--since=2026-1-5"]);
    ok("a first day which is no day is refused before anything is asked", badDay.status === 1 && !badDay.asked.length && /--since takes a date/.test(badDay.out), badDay.out);
    const keyless = wallet(WalletFile);
    keyless.settings.price_api_key = "";
    fs.writeFileSync(file, WalletFile.serialize(keyless));
    const without = tool(given);
    ok("a wallet without a key asks nothing and says so", without.status === 1 && !without.asked.length && /no settings\.price_api_key/.test(without.out), without.out);
  }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }

  done();
})().catch((e) => { console.log(e); process.exit(1); });
