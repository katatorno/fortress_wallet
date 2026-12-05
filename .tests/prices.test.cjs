// .tests/prices.test.cjs
//
// The download of prices and exchange rates with both services stood in for: the
// questions and what the wallet takes of an answer (scripts/core/wallet/price-history.js),
// what goes out, how an answer is read and when the run waits (scripts/core/online.js),
// and the tool, tools/fetch-prices.cjs, from end to end on prepared answers, with a
// folder of its own for the answers it keeps. Nothing leaves the machine, nobody waits.
//
// In detail, what it holds: The download of prices and rates with the services stood in for: what is asked and sent,
// past the cache, when it waits, stored answers, the limit and refusals, the key in nothing which comes back, bad rows
// and rates left out, a session not closed, what a series is compared with, the day a download starts from (the first
// transaction, or the day an opening quantity was bought), and `fetch-prices` from end to end.
// Run: tonka test fortress_wallet   (or: node .tests/prices.test.cjs)

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { ok, done } = require("./check.cjs");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);


const KEY = "TEST7KEY0000";
const SINCE = "2026-01-05";

// ---------------------------------------------------------------- answers
/** Answers as the services write them; rows as [day, close], [day, opening, close] or [day, price]. */
const weekly = (rows) => ({ "Weekly Time Series": Object.fromEntries(rows.map(([d, close]) => [d, { "1. open": "1", "4. close": close }])) });
const daily = (rows) => ({ "Time Series (Daily)": Object.fromEntries(rows.map(([d, open, close]) => [d, { "1. open": open, "4. close": close }])) });
const metal = (rows) => ({ data: rows.map(([date, price]) => ({ date, price })) });
const GOOD = {
  "TIME_SERIES_WEEKLY|ONE.DEX": weekly([["2026-01-12", "11.5"], ["2026-01-05", "11"]]),
  "TIME_SERIES_DAILY|ONE.DEX": daily([["2026-01-13", "11.6", "11.7"]]),
  "TIME_SERIES_WEEKLY|TWO": weekly([["2026-01-12", "20"]]),
  "TIME_SERIES_DAILY|TWO": daily([["2026-01-13", "20.5", "21"]]),
  "GOLD_SILVER_HISTORY|GOLD": metal([["2026-01-13", "3000.127"], ["2026-01-12", "2990"]]),
  "GOLD_SILVER_HISTORY|SILVER": metal([["2026-01-13", "30.5"]]),
  rates: { rates: { "2026-01-12": { USD: 1.1, PLN: 4.2 }, "2026-01-13": { USD: 1.2, PLN: 4.25 } } },
};

/**
 * The app's logic and its download with both services answering `answers`, by
 * "function|symbol" or "rates": a body, or a function of the address which gives the
 * response. `sent` collects the requests.
 */
function service(answers = GOOD) {
  const sent = [];
  const fetch = async (url, opts) => {
    const u = new URL(url);
    const name = u.hostname === "api.frankfurter.dev" ? "rates" : `${u.searchParams.get("function")}|${u.searchParams.get("symbol")}`;
    sent.push({ url, opts, name });
    const answer = Object.hasOwn(answers, name) ? answers[name] : { "Error Message": "no such series" };
    return typeof answer === "function" ? answer(url) : { ok: true, status: 200, json: async () => answer };
  };
  const loaded = loadCore(["online.js"], { fetch, AbortSignal });
  return { ...loaded, Online: loaded.run("Online"), sent };
}
/** A response with a status and a text for its body. */
const response = (status, text) => () => ({ ok: status === 200, status, json: async () => JSON.parse(text) });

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
      asset("one", "First share", { price_symbol: "ONE.DEX" }),
      asset("au", "Gold bar", { ...metals, ticker: "XAU" }),
      asset("hand", "By hand"),
      asset("odd", "Odd symbol", { price_symbol: "ODD&apikey=x" }),
      asset("two", "Second share", { price_symbol: "TWO" }),
      asset("ag", "Silver coin", { ...metals, ticker: "XAG", price_symbol: "typed before" }),
      asset("gone", "Sold out", { price_symbol: "GONE", opening_quantity: 0 }),
    ] });
}
const asset = (d, id) => d.assets.find(a => a.id === id);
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
    const list = PriceHistory.questions(d, SINCE, true);
    const words = list.map(q => `${q.asset_id || ""}:${q.skip || q.kind}:${q.symbol || q.currencies || ""}`);
    ok("every instrument held is listed in the file's order, a metal under its ticker's name, another under its symbol, or why it is not asked about",
      words.join(" ") === "one:weekly:ONE.DEX one:daily:ONE.DEX au:metal:GOLD hand:none: odd:symbol: two:weekly:TWO two:daily:TWO "
        + "ag:metal:SILVER :rates:USD,PLN", words.join(" "));
    ok("each question carries the first day", list.filter(q => !q.skip).every(q => q.since === SINCE));
    ok("without the daily ones a share has its weekly question only",
      PriceHistory.questions(d, SINCE).filter(q => q.asset_id === "one").map(q => q.kind).join() === "weekly");
    ok("listing the questions changes nothing", JSON.stringify(d) === before);
    ok("a symbol is 1 to 20 letters, digits, dots and dashes", ["A", "36BZ.DEX", "brk-b", "A".repeat(20)].every(PriceHistory.isSymbol)
      && !["", "A".repeat(21), "A B", " AB", "AB\n", "A&B", "A_B", "A/B", "A=1", "ĄB", 12, null, ["AB"]].some(PriceHistory.isSymbol));
    // the symbol which follows a ticker typed by hand, each case worked out by hand: the ticker alone, a market of the United States
    // before it, the endings of a broker (the table of the import for the tickers it lists), and an empty text for what is not sure
    const BY_HAND = [
      ["NKE", "NKE"], ["nke", "NKE"], ["BRK-B", "BRK-B"], ["2B77", "2B77"], ["US", "US"],
      ["NYSE:NKE", "NKE"], ["NASDAQ:AAPL", "AAPL"], ["NYSEARCA:SPY", "SPY"], ["AMEX:GLD", "GLD"], ["BATS:CBOE", "CBOE"], ["nyse:nke", "NKE"],
      ["NYSE:BRK-B", "BRK-B"], ["  NYSE:NKE  ", "NKE"], [" NASDAQ : AAPL ", "AAPL"],
      ["NKE.US", "NKE"], ["GPC.US", "GPC"], ["nke.us", "NKE"], ["MSFT.US", "MSFT"], ["abcd.us", "ABCD"], ["WEBN.DE", "WEBN.DEX"], ["ABCD.DE", "ABCD.DEX"], ["GALP.PT", "GALP.LIS"],
      ["abcd.pt", "ABCD.LIS"], ["N-KE.PT", "N-KE.LIS"],
      ["CNYA.DE", "36BZ.DEX"], ["2B77.DE", "2B77.DEX"], ["ZPRS.DE", "ZPRS.DEX"],
      ["SWX:WEBG", ""], ["ELI:GALP", ""], ["LON:VOD", ""], ["NYSE:BRK.B", ""], ["NYSE:NKE.US", ""], ["A:B:C", ""], [":NKE", ""], ["NYSE:", ""],
      ["VOD.L", ""], ["BRK.B", ""], ["NKE.UK", ""], ["NKE.", ""], [".US", ""], ["A..US", ""], ["A.B.US", ""],
      ["", ""], ["   ", ""], ["NYSE NKE", ""], ["N KE", ""], ["NKE!", ""], ["NKE_1", ""], ["NYSE:NK/E", ""], ["ŁÓDŹ", ""], ["ß", ""], ["straße", ""],
      ["A".repeat(20), "A".repeat(20)], ["A".repeat(21), ""], ["A".repeat(17) + ".DE", ""], ["A".repeat(16) + ".DE", "A".repeat(16) + ".DEX"],
      [12, ""], [null, ""], [undefined, ""], [["NKE"], ""], [{}, ""], [true, ""],
    ];
    const wrong = BY_HAND.filter(([ticker, want]) => PriceHistory.symbolFor(ticker) !== want).map(([t, w]) => JSON.stringify(t) + ": " + JSON.stringify(PriceHistory.symbolFor(t)) + " not " + JSON.stringify(w));
    ok("the symbol of a ticker typed by hand is the ticker, NYSE:NKE or NKE.US give NKE, WEBN.DE and GALP.PT give WEBN.DEX and GALP.LIS, the tickers of the import's table have its symbols, and a market or an ending it does not know, a space, a sign, a second colon, a text too long or no text give none",
      !wrong.length, wrong.join("; "));
    const alphabet = ["A", "b", "0", "-", ".", ":", " ", "ß", "Ä", "!", "_", "N", "Y", "S", "E", "U", "D", "P", "T"];
    let seed = 7; const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const random = Array.from({ length: 4000 }, () => Array.from({ length: Math.floor(next() * 9) }, () => alphabet[Math.floor(next() * alphabet.length)]).join(""));
    const fuzz = [...random, ...["NYSE:", "NASDAQ:", "SWX:", ""].flatMap(m => random.slice(0, 300).map(r => m + r)), ...random.slice(0, 600).map(r => r + ".DE"), ...random.slice(0, 600).map(r => r + ".US")];
    const bad = fuzz.filter(t => { const s = PriceHistory.symbolFor(t); return s !== "" && (!PriceHistory.isSymbol(s) || s !== s.toUpperCase()); });
    ok("whatever is typed, the symbol which follows is empty or one the service may be sent, in capitals", !bad.length && fuzz.length > 6000, bad.slice(0, 3).join(" | "));
    ok("a ticker is judged as it stands: symbolFor changes nothing it is given, and the same ticker gives the same symbol each time",
      (() => { const t = " nyse:nke "; const x = PriceHistory.symbolFor(t); return t === " nyse:nke " && x === PriceHistory.symbolFor(t) && x === "NKE"; })());
    const metals = Categories.metalList("metals");
    ok("the metals the list gives are those the price service is asked about as metals, by the name the list says, and no other ticker, nor a metal ticker of another category, is one",
      metals.length === 2 && metals.every(m => same(PriceHistory.series({ category: "metals", ticker: m.ticker, price_symbol: "" }), { symbol: m.service, metal: true }))
      && ["XPT", "XCU", "xau", "toString", "", undefined].every(t => PriceHistory.series({ category: "metals", ticker: t, price_symbol: "" }) === null)
      && metals.every(m => PriceHistory.series({ category: "equities", ticker: m.ticker, price_symbol: "" }) === null
        && same(PriceHistory.series({ category: "equities", ticker: m.ticker, price_symbol: "ABC" }), { symbol: "ABC", metal: false })),
      JSON.stringify(metals));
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
    const list = s.PriceHistory.questions(wallet(s.WalletFile), SINCE, true);
    const run = await ran(s, list);
    const price = (query) => `https://www.alphavantage.co/query?${query}&apikey=${KEY}`;
    const wanted = [
      price("function=TIME_SERIES_WEEKLY&symbol=ONE.DEX"), price("function=TIME_SERIES_DAILY&symbol=ONE.DEX"),
      price("function=GOLD_SILVER_HISTORY&symbol=GOLD&interval=daily"),
      price("function=TIME_SERIES_WEEKLY&symbol=TWO"), price("function=TIME_SERIES_DAILY&symbol=TWO"),
      price("function=GOLD_SILVER_HISTORY&symbol=SILVER&interval=daily"),
      `https://api.frankfurter.dev/v1/${SINCE}..?base=EUR&symbols=USD%2CPLN`,
    ];
    ok("the requests go out in the list's order, with these parameters and no others", same(s.sent.map(r => r.url), wanted),
      s.sent.map(r => r.url).join("\n       "));
    ok("a request goes past the browser's cache and carries a signal to give it up, and nothing else", s.sent.every(r =>
      Object.keys(r.opts).sort().join() === "cache,signal" && r.opts.cache === "no-store" && r.opts.signal instanceof AbortSignal),
      s.sent.map(r => Object.keys(r.opts).join()).join(" "));
    ok("a pause of 13 s stands between two requests to the price service, none before the first or before the rates",
      same(run.waits, [1, 2, 3, 4, 5].map(after => ({ ms: 13000, after }))), JSON.stringify(run.waits));
    ok("the caller hears of every entry of the list, in its order", run.steps.length === list.length
      && run.steps.every((step, i) => step.question === list[i]) && run.steps.map(said).join() === "one.weekly rows,one.daily rows,"
      + "au.metal rows,hand -,odd -,two.weekly rows,two.daily rows,ag.metal rows,rates rates", run.steps.map(said).join());
    ok("a text that is no symbol never goes out", !s.sent.some(r => /ODD|typed|GONE/.test(r.url)));
    ok("the run says how many requests it sent to the price service", same(run.result, { requests: 6, limited: false }));
    const slow = service(), sentWhenDone = [];
    await slow.Online.download(slow.PriceHistory.questions(wallet(slow.WalletFile), SINCE), { key: KEY, pause: async () => {},
      onStep: async () => { await new Promise(r => setImmediate(r)); sentWhenDone.push(slow.sent.length); } });
    ok("the next question waits for what the caller does with a step", sentWhenDone.join() === "1,2,2,2,3,4,5", sentWhenDone.join());
    ok("rows come as day, opening and close; a week and a metal bring no opening",
      same(run.steps[0].rows[0], ["2026-01-12", null, "11.5"]) && same(run.steps[1].rows, [["2026-01-13", "11.6", "11.7"]])
      && same(run.steps[2].rows[0], ["2026-01-13", null, "3000.127"]), JSON.stringify(run.steps.slice(0, 3).map(x => x.rows)));

    const hand = service();
    const unsent = await ran(hand, [{ kind: "weekly", symbol: "A&apikey=x" }, { kind: "metal", symbol: "" },
      { kind: "rates", currencies: ["my savings"], since: SINCE }, { kind: "rates", currencies: ["USD"], since: "2026-1-5/../x" }]);
    ok("a list made by hand sends nothing which may not be sent", !hand.sent.length && unsent.steps.every(x => x.unsent === true)
      && unsent.steps.length === 4, hand.sent.map(r => r.url).join());
    const codes = service();
    await ran(codes, [{ kind: "rates", currencies: ["USD", "X&a=b", "PLN"], since: SINCE }]);
    ok("of a rates question only the currency codes go out", codes.sent[0].url.endsWith("?base=EUR&symbols=USD%2CPLN"), codes.sent[0].url);
  }
  {
    const s = service();
    const d = wallet(s.WalletFile, { fx: {} });
    for(const a of d.assets) a.opening_quantity = 0;
    const run = await ran(s, s.PriceHistory.questions(d, SINCE));
    ok("a wallet without foreign currencies and nothing held asks nothing", !s.sent.length && !run.steps.length);
  }

  // -------------------------------------------------------------- stored answers
  {
    const s = service({ ...GOOD, "TIME_SERIES_WEEKLY|TWO": { "Error Message": "Invalid API call" } });
    const list = s.PriceHistory.questions(wallet(s.WalletFile), SINCE);
    const first = await ran(s, list);
    ok("an answer is stored under the question's parameters, the key not among them, as it came", same([...first.store.keys()], [
      '{"function":"TIME_SERIES_WEEKLY","symbol":"ONE.DEX"}', '{"function":"GOLD_SILVER_HISTORY","symbol":"GOLD","interval":"daily"}',
      '{"function":"GOLD_SILVER_HISTORY","symbol":"SILVER","interval":"daily"}'])
      && [...first.store.values()][0] === JSON.stringify(GOOD["TIME_SERIES_WEEKLY|ONE.DEX"]), [...first.store.keys()].join());
    s.sent.length = 0;
    const again = await ran(s, list, { store: first.store });
    ok("a stored answer costs no request and no pause: only what was refused is asked again, and the rates",
      s.sent.map(r => r.name).join() === "TIME_SERIES_WEEKLY|TWO,rates" && !again.waits.length && again.result.requests === 1,
      s.sent.map(r => r.name).join());
    ok("and gives the same rows", same(again.steps[0].rows, first.steps[0].rows) && same(again.steps[1].rows, first.steps[1].rows));
    s.sent.length = 0;
    first.store.set('{"function":"TIME_SERIES_WEEKLY","symbol":"ONE.DEX"}', "{}");
    const damaged = await ran(s, list, { store: first.store });
    ok("a stored answer without rows is asked again", s.sent[0].name === "TIME_SERIES_WEEKLY|ONE.DEX" && !!damaged.steps[0].rows
      && damaged.waits.length === 1);
  }

  // -------------------------------------------------------------- the limit and refusals
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE.DEX": { Information: "Our standard API rate limit is 25 requests per day." } });
    const d = wallet(s.WalletFile);
    const store = new Map([['{"function":"TIME_SERIES_WEEKLY","symbol":"TWO"}', JSON.stringify(GOOD["TIME_SERIES_WEEKLY|TWO"])]]);
    const run = await ran(s, s.PriceHistory.questions(d, SINCE, true), { store, onStep: take(s, d) });
    ok("after the limit no further request goes to the price service; the rates are still asked",
      s.sent.map(r => r.name).join() === "TIME_SERIES_WEEKLY|ONE.DEX,TIME_SERIES_DAILY|ONE.DEX,rates" && run.waits.length === 1,
      s.sent.map(r => r.name).join());
    ok("a question left unasked is told as such, a stored answer is still used", run.steps.map(said).join() === "one.weekly rows,"
      + "one.daily refused,au.metal limited,hand -,odd -,two.weekly rows,two.daily limited,ag.metal limited,rates rates",
      run.steps.map(said).join());
    ok("the run says that the limit was reached", same(run.result, { requests: 2, limited: true }), JSON.stringify(run.result));
    ok("what came before it stays in the wallet", d.prices.one?.["2026-01-12"]?.[1] === 11.5 && d.prices.two?.["2026-01-12"]?.[1] === 20
      && d.settings.fx.USD === 1.2 && !d.prices.au);
    ok("a limit said in a note counts too", (await ran(service({ "TIME_SERIES_WEEKLY|A": { Note: "25 requests per day" } }),
      [{ kind: "weekly", symbol: "A" }])).result.limited === true);
  }
  {
    const long = "bad ".repeat(100);
    const s = service({ ...GOOD,
      "TIME_SERIES_WEEKLY|ONE.DEX": { "Error Message": "Invalid API call" },
      "GOLD_SILVER_HISTORY|GOLD": response(503, "{}"),
      "TIME_SERIES_WEEKLY|TWO": { Information: long },
      "GOLD_SILVER_HISTORY|SILVER": { Information: { toString: "no text" } },
      rates: response(404, "{}") });
    const run = await ran(s, s.PriceHistory.questions(wallet(s.WalletFile), SINCE));
    const refused = run.steps.filter(x => x.refused !== undefined).map(x => x.refused);
    ok("a refusal for one instrument does not stop the others", s.sent.length === 5 && run.result.requests === 4 && !run.result.limited);
    ok("it is told with what the service said, at most 160 characters of it, else with its status",
      same(refused, ["Invalid API call", "HTTP 503", long.slice(0, 160), "HTTP 200", "HTTP 404"]), JSON.stringify(refused));
    ok("a refused answer is not stored", !run.store.size);
    const shapes = [null, 5, "x", [], { data: {} }, { data: "x" }, { data: null }, { "Weekly Time Series": [] },
      { "Weekly Time Series": "x" }];
    const odd = [];
    for(const body of shapes) {
      const other = await ran(service({ "TIME_SERIES_WEEKLY|A": body, "GOLD_SILVER_HISTORY|GOLD": body, rates: body }),
        [{ kind: "weekly", symbol: "A" }, { kind: "metal", symbol: "GOLD" }, { kind: "rates", currencies: ["USD"], since: SINCE }]);
      if(other.error || other.steps.map(x => x.refused).join() !== "HTTP 200,HTTP 200,HTTP 200") odd.push(`${JSON.stringify(body)} ${other.error}`);
    }
    ok("an answer of another shape is a refusal, whatever it is", !odd.length, odd.join(" | "));
  }
  {
    const s = service({ ...GOOD, "GOLD_SILVER_HISTORY|GOLD": () => { throw new Error("fetch failed"); } });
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
      "TIME_SERIES_WEEKLY|ONE.DEX": { "Error Message": `no such key ${echo}` },
      "TIME_SERIES_DAILY|ONE.DEX": { "Meta Data": { [key]: echo }, ...daily([[key, echo, "1"]]) },
      "GOLD_SILVER_HISTORY|GOLD": metal([[echo, { [key]: [echo] }]]),
      "TIME_SERIES_WEEKLY|TWO": response(200, JSON.stringify({ Note: echo })),
      rates: { rates: { [key]: { [key]: echo } } },
    });
    const list = s.PriceHistory.questions(wallet(s.WalletFile), SINCE, true);
    const run = await ran(s, list, { key });
    const out = JSON.stringify(run.steps.map(({ question, ...rest }) => rest)) + [...run.store.values()].join();
    const shown = (text) => forms.filter(f => text.includes(f) || text.includes(JSON.stringify(f).slice(1, -1)));
    ok("the key goes to the price service as its parameter", new URL(s.sent[0].url).searchParams.get("apikey") === key);
    ok("it is in no message, row or rate the caller gets, nor in a stored answer", !run.error && run.store.size === 2
      && out.includes("***") && !shown(out).length, `${shown(out).join(" ")} ${run.error}`);
    const failed = [];
    for(const answer of [(url) => { throw new Error(`cannot reach ${url} with ${echo} ${"x".repeat(300)}`); },
      response(200, `${key} is not JSON`), response(502, `<html>${key}`)]) {
      const other = await ran(service({ "TIME_SERIES_WEEKLY|A": answer }), [{ kind: "weekly", symbol: "A" }], { key });
      failed.push(other.error);
    }
    ok("nor in the message of a run which fails, short as any", failed.every(m => m && m.length <= 160 && !shown(m).length)
      && failed[0].includes("***"), failed.join("\n       "));
  }

  // -------------------------------------------------------------- what the wallet takes of prices
  {
    const s = service();
    const { PriceHistory, WalletFile } = s;
    const d = wallet(WalletFile);
    const question = (id, kind = "weekly") => PriceHistory.questions(d, SINCE, true).find(q => q.asset_id === id && q.kind === kind);
    const bad = [["2026-02-30", null, "9"], ["__proto__", null, "9"], ["2026-01-19 16:00", null, "9"], ["soon", null, "9"],
      [20260119, null, "9"], [undefined, null, "9"], ["2026-01-19", null, "0"], ["2026-01-20", null, "-1"], ["2026-01-21", null, "abc"],
      ["2026-01-22", null, ""], ["2026-01-23", null, null], ["2026-01-26", null, "1e999"], ["2026-01-27", null, true]];
    const good = [["2026-01-12", null, "11.5"], ["2026-01-05", undefined, 11], ["2026-01-02", null, "7"], ["2025-12-29", null, "0"]];
    const took = PriceHistory.takePrices(d, question("one"), [...bad, ...good]);
    ok("a row needs a day of the calendar and a close above 0; the others are left out and counted",
      took.taken === 2 && took.bad === bad.length && took.newest === "2026-01-12" && took.used, JSON.stringify(took));
    ok("what is taken is stored by day, the days before the period left out and not counted",
      same(d.prices.one, { "2026-01-05": [null, 11], "2026-01-12": [null, 11.5] }), JSON.stringify(d.prices.one));
    ok("the newest close becomes the instrument's price", asset(d, "one").price === 11.5 && asset(d, "one").price_updated === "2026-01-12");
    const sessions = PriceHistory.takePrices(d, question("two", "daily"), [["2026-01-13", "", "21"], ["2026-01-14", undefined, "22"],
      ["2026-01-15", "20.5", "23"], ["2026-01-16", "0", "24"], ["2026-01-19", "x", "25"], ["2026-01-20", {}, "26"]]);
    ok("an opening is empty or above 0", sessions.taken === 3 && sessions.bad === 3
      && same(d.prices.two, { "2026-01-13": [null, 21], "2026-01-14": [null, 22], "2026-01-15": [20.5, 23] }), JSON.stringify(d.prices.two));
    asset(d, "two").price_updated = "2026-02-01";
    PriceHistory.takePrices(d, question("two"), [["2026-01-26", null, "99"]]);
    ok("a price which is newer stays", asset(d, "two").price === 23 && d.prices.two["2026-01-26"][1] === 99);
    {
      // an instrument typed today with no price: the closes of the days before it are its price, whatever day it carries
      const closes = [["2026-01-12", null, "11.5"], ["2026-01-05", null, "11"]];
      const typed = (fields, stamp = "2026-01-15") => {
        const w = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { price_api_key: KEY, fx: { USD: 1 } },
          buckets: { b: { category: "equities", target_pct_in_category: 100 }, m: { category: "metals" } } });
        s.Instruments.add(w, { bucket: "b", currency: "EUR", opening_quantity: 3, ...fields }, stamp);
        return w;
      };
      const take = (w, kind = "weekly", rows = closes) =>
        PriceHistory.takePrices(w, PriceHistory.questions(w, SINCE, true).find(q => q.asset_id === w.assets[0].id && q.kind === kind), rows);
      const at = (w) => [w.assets[0].price, w.assets[0].price_updated];
      const nike = { name: "Nike", ticker: "NYSE:NKE" };
      const free = typed(nike);
      const before = at(free);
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
      take(bare, "metal", rows); take(kept, "metal", rows);
      ok("a metal added today with no price takes the newest close in cents, one with a price keeps it", same(at(bare), [3000.13, "2026-01-13"]) && same(at(kept), [2500, "2026-01-15"]), JSON.stringify([at(bare), at(kept)]));
      ok("the closes are stored by day in each of these cases, the price taken or not",
        [free, priced, late].every(w => same(w.prices[w.assets[0].id], { "2026-01-05": [null, 11], "2026-01-12": [null, 11.5] }))
        && [bare, kept].every(w => same(Object.keys(w.prices[w.assets[0].id]), ["2026-01-12", "2026-01-13"])), JSON.stringify([free.prices, bare.prices]));
      const sold = typed(nike);
      sold.assets[0].price = 12; sold.assets[0].price_updated = "2026-01-12";
      take(sold);
      ok("a price above 0 of the same day as the newest close is not taken over", same(at(sold), [12, "2026-01-12"]), JSON.stringify(at(sold)));
    }
    const gold = PriceHistory.takePrices(d, question("au", "metal"),
      [["2026-01-13", null, "3000.127"], ["2026-01-12", null, "2990"], ["2026-01-14", null, "0.001"], ["2026-01-15", null, "1e308"]]);
    ok("a metal's prices are kept in cents, by day", same(Object.entries(d.prices.au), [["2026-01-12", [null, 2990]],
      ["2026-01-13", [null, 3000.13]]]) && asset(d, "au").price === 3000.13 && gold.gap === null, JSON.stringify(d.prices.au));
    ok("one which comes to nothing in cents, or to no number, is no price", gold.taken === 2 && gold.bad === 2, JSON.stringify(gold));
    PriceHistory.takePrices(d, question("ag", "metal"), []);
    ok("an answered metal gets the symbol it is asked under", asset(d, "au").price_symbol === "GOLD" && asset(d, "ag").price_symbol === "SILVER"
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
      took.days === 3 && took.newest === "2026-01-09" && took.bad === 10, JSON.stringify(took));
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
      "TIME_SERIES_WEEKLY|ONE.DEX": weekly([["__proto__", "1"], ["2026-01-12", "0"], ["2026-01-19", "x"]]),
      "TIME_SERIES_WEEKLY|TWO": { "Weekly Time Series": { "2026-01-12": null, "2026-01-19": 5 } },
      "GOLD_SILVER_HISTORY|GOLD": { data: [null, 5, "x", {}, { date: "2026-01-12" }] },
      "GOLD_SILVER_HISTORY|SILVER": metal([["soon", "1"]]),
      rates:{ rates: { "2026-01-12": { USD: 0, PLN: "?" }, "constructor": {} } } });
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
    const question = (d, id, kind = "weekly") => PriceHistory.questions(d, SINCE, true).find(q => q.asset_id === id && q.kind === kind);
    // by hand: cents of the ounce first (2345.678 is 2345.68, 3000.127 is 3000.13), then the division, then the millionth
    const gold = [["2026-01-13", "2345.678", "3000.127"], ["2026-01-12", null, "2990"], ["2026-01-14", null, "0.004"]];
    const d = held();
    const took = PriceHistory.takePrices(d, question(d, "au", "metal"), gold);
    ok("gold held in grams is taken as the price of a gram: cents of the ounce, then divided by 31.1034768, to the millionth, an opening as a close",
      same(Object.entries(d.prices.au), [["2026-01-12", [null, 96.130732]], ["2026-01-13", [75.415363, 96.456419]]]), JSON.stringify(d.prices.au));
    ok("the newest close, divided, is the instrument's price, and the row which came to nothing in cents is a bad one as it is for the ounce",
      asset(d, "au").price === 96.456419 && asset(d, "au").price_updated === "2026-01-13" && took.taken === 2 && took.bad === 1 && took.newest === "2026-01-13"
      && took.used && took.gap === null, JSON.stringify(took));
    ok("the cents come before the division: 2345.678 and 2345.675 are the same price of a gram, and 2345.674 another", (() => {
      const e = held();
      PriceHistory.takePrices(e, question(e, "au", "metal"), [["2026-01-12", "2345.678", "2345.675"], ["2026-01-13", "2345.674", "2345.674"]]);
      return same(e.prices.au, { "2026-01-12": [75.415363, 75.415363], "2026-01-13": [75.415042, 75.415042] });
    })(), JSON.stringify(d.prices.au));
    const silver = PriceHistory.takePrices(d, question(d, "ag", "metal"), [["2026-01-13", null, "28.5"], ["2026-01-12", null, "30.5"]]);
    ok("silver held in grams is taken the same way", same(d.prices.ag, { "2026-01-12": [null, 0.980598], "2026-01-13": [null, 0.916296] })
      && asset(d, "ag").price === 0.916296 && silver.taken === 2 && silver.bad === 0 && asset(d, "ag").price_symbol === "SILVER", JSON.stringify(d.prices.ag));
    ok("a price of a cent is still a price of a gram, of 0.000322, and the one of 0.004 is none", (() => {
      const e = held();
      const r = PriceHistory.takePrices(e, question(e, "au", "metal"), [["2026-01-12", null, "0.01"], ["2026-01-13", null, "0.005"], ["2026-01-14", null, "0.004"]]);
      return same(e.prices.au, { "2026-01-12": [null, 0.000322], "2026-01-13": [null, 0.000322] }) && r.taken === 2 && r.bad === 1;
    })());
    ok("a bad row is bad as it was: a day the calendar has not, a close of 0, below it, text, none, beyond 1e12 once divided, an opening of 0 or text", (() => {
      const e = held();
      const bad = [["2026-02-30", null, "9"], ["2026-01-19", null, "0"], ["2026-01-20", null, "-1"], ["2026-01-21", null, "abc"], ["2026-01-22", null, ""],
        ["2026-01-23", null, null], ["2026-01-26", null, "4e13"], ["2026-01-27", "0", "9"], ["2026-01-28", "x", "9"], ["soon", null, "9"]];
      const r = PriceHistory.takePrices(e, question(e, "au", "metal"), [...bad, ["2026-01-12", null, "2990"]]);
      return r.taken === 1 && r.bad === bad.length && same(e.prices.au, { "2026-01-12": [null, 96.130732] });
    })());
    ok("the wallet with them opens", opens(s, d));

    // the ounce is as it was: a quotation of 1 unit gives the numbers of the commit before, to the cent for a metal
    const ounce = held(1);
    const again = PriceHistory.takePrices(ounce, question(ounce, "au", "metal"), gold);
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
    const q = question(twice, "au", "metal");
    PriceHistory.takePrices(twice, q, gold);
    const once = JSON.stringify(twice);
    PriceHistory.takePrices(twice, q, gold);
    ok("the same answer taken again changes nothing stored", JSON.stringify(twice) === once, JSON.stringify(twice.prices.au));
    ok("taken by a run of answers, a second time changes nothing and says so", (() => {
      const e = held();
      const answers = [{ question: question(e, "au", "metal"), rows: gold }, { question: question(e, "one"), rows: [["2026-01-12", null, "11.5"]] }];
      const first = PriceHistory.takeAll(e, answers), after = JSON.stringify(e);
      const second = PriceHistory.takeAll(e, answers);
      return first.changed && !second.changed && JSON.stringify(e) === after && asset(e, "au").price === 96.456419;
    })());
    ok("an answer which comes later does not divide what an earlier one stored", (() => {
      const e = held();
      PriceHistory.takePrices(e, question(e, "au", "metal"), gold);
      PriceHistory.takePrices(e, question(e, "au", "metal"), [["2026-01-15", null, "3100"]]);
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
      return PriceHistory.takePrices(e, { asset_id: "one", kind: "daily", symbol: "X", since: "2026-01-01" }, [["2026-01-05", null, "100"], ["2026-01-06", null, "100"], ["2026-01-07", null, "100"]]);
    };
    ok("a series quoted for 2 units is held to the prices paid after the division: 100 is 50 a unit; with none it is twice what was paid, 50% off, and is another instrument's",
      taken(2).used && taken(2).gap === 0 && !taken(1).used && taken(1).gap === 50, JSON.stringify([taken(2), taken(1)]));
    const without = held();
    without.assets = without.assets.filter(a => a.id !== "au");
    const before = JSON.stringify(without);
    ok("an instrument the wallet no longer has is as untouched as ever: its answer changes nothing, whatever it was held in",
      PriceHistory.takePrices(without, { asset_id: "au", kind: "metal", symbol: "GOLD", since: SINCE }, gold).gone === true && JSON.stringify(without) === before);
  }

  // -------------------------------------------------------------- what makes no sense
  {
    const s = service();
    const { PriceHistory, WalletFile, Dates } = s;
    const d = wallet(WalletFile);
    const [tomorrow, later] = [1, 2].map(n => Dates.addDays(Dates.today(), n));
    const question = (id, kind = "weekly") => PriceHistory.questions(d, SINCE, true).find(q => q.asset_id === id && q.kind === kind);
    const took = PriceHistory.takePrices(d, question("one"), [["2026-01-12", null, "11"], [tomorrow, null, "12"],
      [later, null, "13"], ["9999-12-31", null, "14"]]);
    ok("a row of a day after tomorrow is a bad one, tomorrow's is taken", took.taken === 2 && took.bad === 2
      && took.newest === tomorrow && asset(d, "one").price_updated === tomorrow && !d.prices.one[later], JSON.stringify(took));
    const huge = PriceHistory.takePrices(d, question("two", "daily"), [["2026-01-12", "5", "1e12"], ["2026-01-13", "5", "1000000000001"],
      ["2026-01-14", "1e13", "5"], ["2026-01-15", "1e12", "5"], ["2026-01-16", null, 1e308]]);
    ok("a number above 1e12 is no price, as a close or as an opening", huge.taken === 2 && huge.bad === 3
      && same(d.prices.two, { "2026-01-12": [5, 1e12], "2026-01-15": [1e12, 5] }), JSON.stringify(d.prices.two));
    const gold = PriceHistory.takePrices(d, question("au", "metal"), [["2026-01-12", null, "2e12"], ["2026-01-13", null, "3000"]]);
    ok("nor for a metal", gold.taken === 1 && gold.bad === 1 && !d.prices.au["2026-01-12"]);
    ok("and the wallet opens", opens(s, d));
    const without = wallet(WalletFile);
    without.assets = without.assets.filter(a => a.id !== "one" && a.id !== "au");
    const before = JSON.stringify(without);
    const gone = [question("one"), question("au", "metal")].map(q => PriceHistory.takePrices(without, q, [["2026-01-12", null, "11"]]));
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
    const taken = (transactions, rows, id = "one", kind = "daily") => {
      const d = wallet(s.WalletFile, { transactions });
      return s.PriceHistory.takePrices(d, { asset_id: id, kind, symbol: "X", since: "2026-01-01" }, rows);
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
    const gold = taken(bought(["2026-03-02", "2026-03-02", "2026-03-02"], "au"), late.map(([day]) => [day, null, "3000"]), "au",
      "metal");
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
      return { d, result: s.PriceHistory.takePrices(d, { asset_id: "one", kind: "daily", symbol: "X", since: "2026-03-01" }, rows) };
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
    const today = Dates.today(), yesterday = Dates.addDays(today, -1);
    const paid = [today, today, today].map((date, i) =>
      ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" }));
    const asked = PriceHistory.questions(wallet(WalletFile), SINCE, true).find(q => q.asset_id === "one" && q.kind === "daily");
    const rows = [[today, "7", "7"], [Dates.addDays(today, 1), null, "0"], ["9999-12-31", null, "7"], [SINCE, "9", "10"]];
    const ofGaps = wallet(WalletFile, { transactions: paid });
    const closed = PriceHistory.takePrices(ofGaps, { ...asked, until: yesterday }, rows);
    ok("a row of a day after the question's last session is neither taken nor counted", closed.taken === 1 && closed.bad === 0
      && closed.newest === SINCE && same(Object.keys(ofGaps.prices.one), [SINCE]), JSON.stringify(closed));
    ok("nor is a price paid held to it", closed.used && closed.gap === null, JSON.stringify(closed));
    const ofTool = wallet(WalletFile);
    const open = PriceHistory.takePrices(ofTool, asked, rows);
    ok("a question of the tool's names no such day: today's row is taken, the bad ones counted", open.taken === 2
      && open.bad === 2 && open.newest === today && ofTool.prices.one[today][1] === 7, JSON.stringify(open));
    const listed = PriceHistory.gaps(wallet(WalletFile), "2026-03-09").list.filter(q => !q.skip);
    ok("every question of what is missing carries the last session, none of the tool's does",
      listed.length > 3 && listed.every(q => q.until === "2026-03-06")
      && PriceHistory.questions(wallet(WalletFile), SINCE, true).every(q => !("until" in q)), JSON.stringify(listed));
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

  // -------------------------------------------------------------- the tool
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fortress-prices-"));
  try {
    const { WalletFile, Dates } = service();
    const stub = path.join(dir, "stub.cjs"), file = path.join(dir, "wallet.json"), cache = path.join(dir, "cache");
    const answers = path.join(dir, "answers.json");
    // requests and pauses go to the error output; "fail" makes a request fail, naming its address
    fs.writeFileSync(stub, `const answers = JSON.parse(require("node:fs").readFileSync(process.env.ANSWERS, "utf8"));
      globalThis.fetch = async (url, options) => {
        process.stderr.write(url + "\\n");
        process.stderr.write("cache " + options?.cache + "\\n");
        const u = new URL(url);
        const body = answers[u.hostname === "api.frankfurter.dev" ? "rates" : u.searchParams.get("function") + "|" + u.searchParams.get("symbol")]
          ?? { "Error Message": "no such series" };
        if(body === "fail") throw new Error("cannot reach " + url);
        return { ok: true, status: 200, json: async () => body };
      };
      const wait = globalThis.setTimeout;
      globalThis.setTimeout = (fn, ms) => { process.stderr.write("pause " + ms + "\\n"); return wait(fn, 0); };\n`);
    const tool = (given, args = [`--since=${SINCE}`]) => {
      fs.writeFileSync(answers, JSON.stringify(given));
      const run = spawnSync(process.execPath, ["--require", stub, path.join(APP, "tools", "fetch-prices.cjs"), file, ...args],
        { encoding: "utf8", env: { ...process.env, ANSWERS: answers, FORTRESS_PRICE_CACHE: cache }, timeout: 60000 });
      const lines = run.stderr.trim().split("\n");
      return { status: run.status, out: run.stdout.replace(/\r/g, "").trimEnd(), asked: lines.filter(l => l.startsWith("https:")),
        pauses: lines.filter(l => l === "pause 13000").length, caches: lines.filter(l => l.startsWith("cache ")) };
    };
    const written = () => WalletFile.parse(fs.readFileSync(file, "utf8"));
    const given = { ...GOOD, "TIME_SERIES_WEEKLY|TWO": { "Error Message": `Invalid API call, key ${KEY}` },
      "TIME_SERIES_WEEKLY|ONE.DEX": weekly([["2026-01-12", "11.5"], ["2026-01-05", "11"], ["2026-01-19", "0"]]),
      rates: { rates: { "2026-01-13": { USD: 1.2, PLN: 4.25, GBP: 0.8 } } } };
    const start = WalletFile.serialize(wallet(WalletFile));
    fs.writeFileSync(file, start);

    const first = tool(given, [`--since=${SINCE}`, "--daily"]);
    const copy = first.out.match(/previous version kept in (.*)$/)?.[1];
    const lines = [
      "  First share: 2 weeks, newest 2026-01-12, bad rows skipped: 1",
      "  First share: 1 days, newest 2026-01-13",
      "  Gold bar: 2 days, newest 2026-01-13",
      "  By hand: no price symbol, price stays manual",
      "  Odd symbol: price symbol not sent (letters, digits, dots and dashes only, at most 20), price stays manual",
      "  TWO: Invalid API call, key ***",
      "  Second share: 1 days, newest 2026-01-13",
      "  Silver coin: 1 days, newest 2026-01-13",
      "  exchange rates: 1 dates, newest 2026-01-13, bad rates skipped: 1",
      "requests used now: 6",
      `history: 3 days rebuilt since ${SINCE}; previous version kept in ${copy}`,
    ];
    ok("the tool says what came of every instrument, of the rates and of the history", first.status === 0 && first.out === lines.join("\n"),
      first.out);
    ok("it sends its requests with a pause between those to the price service", first.asked.length === 7 && first.pauses === 5,
      `${first.asked.length} ${first.pauses}`);
    ok("each of its requests, to either service, goes past the cache", same(first.caches, Array(7).fill("cache no-store")),
      first.caches.join(", "));
    const d = written();
    ok("the wallet it writes holds the prices, the rates and the history", asset(d, "one").price === 11.7 && asset(d, "au").price === 3000.13
      && asset(d, "au").price_symbol === "GOLD" && d.prices.one["2026-01-13"][0] === 11.6 && d.settings.fx.USD === 1.2
      && d.history.length === 4 && d.history.at(-1).date === Dates.today(), JSON.stringify(d.history.map(h => h.date)));
    ok("the copy it keeps holds the wallet as it was", !!copy && fs.readFileSync(copy, "utf8") === start);
    const stored = fs.existsSync(cache) ? fs.readdirSync(cache).sort() : [];
    ok("it stores each answer in the folder named to it, a file a question, without the key", same(stored, [
      "GOLD_SILVER_HISTORY_GOLD_daily", "GOLD_SILVER_HISTORY_SILVER_daily", "TIME_SERIES_DAILY_ONE.DEX", "TIME_SERIES_DAILY_TWO",
      "TIME_SERIES_WEEKLY_ONE.DEX"].map(name => `${Dates.today()}_${name}.json`))
      && stored.every(f => !fs.readFileSync(path.join(cache, f), "utf8").includes(KEY)), stored.join());

    const second = tool(given, [`--since=${SINCE}`, "--daily"]);
    ok("run again, it asks only for what it was refused, and for the rates", second.status === 0 && second.asked.length === 2
      && !second.pauses && /requests used now: 1\n/.test(second.out), second.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const limited = tool({ ...given, "GOLD_SILVER_HISTORY|GOLD": { Information: "rate limit" } });
    ok("at the limit it writes what it has and says so", limited.status === 0 && limited.asked.length === 3
      && /requests used now: 2 \(limit reached, run again tomorrow\)/.test(limited.out), limited.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const copies = () => fs.readdirSync(dir).filter(f => f.includes(".backup-"));
    for(const f of copies()) fs.rmSync(path.join(dir, f));
    const text = fs.readFileSync(file, "utf8");
    const broken = tool({ ...given, "GOLD_SILVER_HISTORY|GOLD": "fail" });
    ok("a request which fails ends it with the reason, the key blanked out", broken.status === 1
      && /\nERROR cannot reach https:\/\/\S+apikey=\*\*\*$/.test(broken.out) && !broken.out.includes(KEY), broken.out);
    ok("and the wallet is left as it was, with no copy made", fs.readFileSync(file, "utf8") === text && !copies().length,
      copies().join());

    const euros = wallet(WalletFile, { fx: {} });
    fs.writeFileSync(file, WalletFile.serialize(euros));
    const alone = tool(GOOD);
    ok("for a wallet without foreign currencies it asks for no rates, and says so", alone.status === 0
      && !alone.asked.some(u => u.includes("frankfurter")) && /exchange rates: not asked/.test(alone.out)
      && same(written().settings.fx, {}), alone.out);

    fs.rmSync(cache, { recursive: true, force: true });
    fs.writeFileSync(file, start);
    const senseless = tool({ ...GOOD, "TIME_SERIES_WEEKLY|ONE.DEX": weekly([["2026-01-12", "11.5"], ["9999-12-31", "12"],
      ["2026-01-19", "1e13"]]), rates: { rates: { "2026-01-12": {}, "2026-01-13": { USD: "1.5" } } } });
    ok("the tool skips and counts a day yet to come and a price beyond 1e12, and writes a rate as a number", senseless.status === 0
      && senseless.out.includes("  First share: 1 weeks, newest 2026-01-12, bad rows skipped: 2\n")
      && senseless.out.includes("  exchange rates: 1 dates, newest 2026-01-13\n") && written().settings.fx.USD === 1.5
      && written().fx_history["2026-01-13"].USD === 1.5 && !written().fx_history["2026-01-12"], senseless.out);

    fs.rmSync(cache, { recursive: true, force: true });
    const paid = ["08", "09", "10"].map(day => ({ id: `x${day}`, date: `2025-12-${day}`, asset_id: "one", type: "buy",
      quantity: 1, price: 100, note: "XTB" }));
    fs.writeFileSync(file, WalletFile.serialize(wallet(WalletFile, { transactions: paid })));
    const judged = tool({ ...GOOD, "TIME_SERIES_WEEKLY|ONE.DEX": weekly([["2026-01-12", "150"], ["2025-12-12", "150"]]),
      rates: { rates: { "2026-01-13": { USD: 1e-9, PLN: 4.25 }, "9999-12-31": { USD: 9 } } } }, [`--since=${SINCE}`, "--daily"]);
    ok("the tool holds a series to the prices paid by the rows before its period, and skips rates beyond sense",
      judged.status === 0 && judged.out.includes("  First share: ONE.DEX differs from the prices paid by 33.3% – not used\n")
      && judged.out.includes("  exchange rates: 1 dates, newest 2026-01-13, bad rates skipped: 2\n")
      && written().settings.fx.USD === 1 && written().settings.fx.PLN === 4.25, judged.out);
    ok("it takes a series at a time: the daily one of the same instrument, which nothing is held to, is taken",
      judged.out.includes("  First share: 1 days, newest 2026-01-13\n")
      && same(Object.keys(written().prices.one), ["2026-01-13"]), judged.out);

    // what the page remembers as asked about is the page's: the tool writes none and changes none
    const unasked = (d) => d.fx_asked === null && d.assets.every(a => same(a.price_asked, {}));
    for(const [what, memory] of [["with nothing remembered gets nothing remembered", null],
      ["which remembers something keeps just that", { fx_asked: { from: "2026-01-05", to: "2026-01-09", currencies: ["USD"] },
        price_asked: { weekly: ["2026-01-05", "2026-01-09"], daily: ["2026-01-09", "2026-01-09"] } }]]) {
      fs.rmSync(cache, { recursive: true, force: true });
      const d = wallet(WalletFile);
      if(memory) {
        d.fx_asked = memory.fx_asked;
        asset(d, "one").price_asked = memory.price_asked;
      }
      fs.writeFileSync(file, WalletFile.serialize(d));
      const run = tool(GOOD, [`--since=${SINCE}`, "--daily"]);
      const after = written();
      ok(`a wallet ${what} by the tool`, run.status === 0 && after.prices.one["2026-01-13"]
        && (memory ? same(after.fx_asked, memory.fx_asked) && same(asset(after, "one").price_asked, memory.price_asked)
          && same(asset(after, "au").price_asked, {}) : unasked(after)),
      JSON.stringify([after.fx_asked, after.assets.map(a => a.price_asked)]));
    }
  }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }

  done();
})().catch((e) => { console.log(e); process.exit(1); });
