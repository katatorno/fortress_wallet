// .tests/download.test.cjs
//
// The page's run over a list of questions (Online.fetchPrices) with both services stood
// in for: what the price window shows would be sent, what goes out, what the receiver
// hears, a stop, the time limit, the service's limit, a question which fails, a refused
// question asked once more, a series which is another instrument's, a session not
// closed, a wallet put in place of the open one, no key, that the wallet changes once,
// at the end, what it remembers as asked about then, and the runs of many days one after
// another. Nothing leaves the machine, nobody waits.
//
// In detail, what it holds: The page's download with the services stood in for: what is said it would send and what goes
// out, what the caller hears, a stop, a question's time limit, the service's limit, a failure, a refused question asked
// once more, what the next list asks after a series which was not had, a series of another instrument, another wallet
// opened meanwhile, no key, one change of the wallet, at the end, what it remembers as asked, and runs over many days.
// Run: tonka test fortress_wallet   (or: node .tests/download.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { ok, done } = require("./check.cjs");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// a run which waits for what never comes leaves Node nothing to do, and it would end well

const KEY = 'se"cr et&1';
const TODAY = "2026-03-11"; // a Wednesday: the last session is Tuesday the 10th
const DAYS = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-09", "2026-03-10"];

// ---------------------------------------------------------------- answers
const daily = (close) => ({ "Time Series (Daily)": Object.fromEntries(DAYS.map(d => [d, { "1. open": "9", "4. close": close }])) });
const GOOD = {
  "TIME_SERIES_DAILY|ONE": daily("11"),
  "TIME_SERIES_DAILY|TWO": daily("22"),
  "GOLD_SILVER_HISTORY|GOLD": { data: DAYS.map(date => ({ date, price: "3000" })) },
  rates: { rates: Object.fromEntries(DAYS.map(d => [d, { USD: 1.2, PLN: 4.25 }])) },
};
const LIMIT = { Information: "Our standard API rate limit is 25 requests per day." };

/**
 * The logic with both services answering `answers`, by "function|symbol" or "rates": a
 * body, or a function of the address and the options which gives the response. `sent`
 * collects the requests; `globals` stand in for more of what the browser gives.
 */
function service(answers = GOOD, globals = {}) {
  const sent = [];
  const fetch = (url, opts) => {
    const u = new URL(url);
    const name = u.hostname === "api.frankfurter.dev" ? "rates" : `${u.searchParams.get("function")}|${u.searchParams.get("symbol")}`;
    sent.push({ url, opts, name });
    const answer = Object.hasOwn(answers, name) ? answers[name] : { "Error Message": "no such series" };
    return typeof answer === "function" ? answer(url, opts) : Promise.resolve({ ok: true, status: 200, json: async () => answer });
  };
  const loaded = loadCore(["online.js"], { fetch, AbortSignal, ...globals });
  return { ...loaded, Online: loaded.run("Online"), sent };
}

/** Held: two shares and gold; sold out: one more. Its first transaction opens the period on 2 March. */
function wallet(WalletFile, { key = KEY, prices = {} } = {}) {
  const asset = (id, more) => ({ id, name: `name of ${id}`, bucket: "b", category: "equities", currency: "EUR",
    opening_quantity: 1, price: 5, price_updated: "2026-01-01", ...more });
  return WalletFile.normalize({ version: WalletFile.FORMAT, settings: { price_api_key: key, fx: { USD: 1, PLN: 4 } }, prices,
    buckets: { b: { category: "equities", target_pct_in_category: 100 }, m: { category: "metals" } },
    assets: [asset("one", { price_symbol: "ONE" }), asset("two", { price_symbol: "TWO" }),
      asset("au", { category: "metals", bucket: "m", ticker: "XAU" }), asset("gone", { price_symbol: "GONE", opening_quantity: 0 })],
    transactions: [{ id: "t", date: "2026-03-02", asset_id: "gone", type: "adjust", quantity: 0 }] });
}
const asset = (d, id) => d.assets.find(a => a.id === id);
const opens = (s, d) => !s.WalletFile.check(d).length;

/**
 * A run over the list of what the wallet lacks, or another one: the wallet's text at
 * the start and at each step heard of, the steps, the pauses and the result.
 */
async function ran(s, { d = wallet(s.WalletFile), list = s.PriceHistory.gaps(d, TODAY).list, onStep, pause, ...options } = {}) {
  const before = JSON.stringify(d), steps = [], waits = [], seen = new Set();
  const result = await s.Online.fetchPrices(d, list, {
    pause: pause || (async (ms) => waits.push({ ms, after: s.sent.length })), ...options,
    onStep: (step) => { steps.push(step); seen.add(JSON.stringify(d)); return onStep?.(step, d); },
  });
  return { d, list, before, steps, waits, seen, result };
}
/** A step in a word: whose it is, and the pause before it or what came of it. */
const said = ({ question: q, wait, outcome }) => `${q.asset_id || q.kind || "-"}:${outcome ?? `wait${wait}`}`;
/** An answer of a result in a word. */
const gave = ({ question: q, result, reason }) => `${q.asset_id || q.kind}:${result ? "taken" : reason}`;
/** A request which never comes back, and `then` at once. */
const never = (then) => () => { then(); return new Promise(() => {}); };

(async () => {
  // -------------------------------------------------------------- a whole run
  {
    const s = service();
    const run = await ran(s);
    const price = (query) => `https://www.alphavantage.co/query?${query}&apikey=${new URLSearchParams({ k: KEY }).toString().slice(2)}`;
    ok("exactly the list's questions go out, in its order", same(s.sent.map(r => r.url), [
      price("function=TIME_SERIES_DAILY&symbol=ONE"), price("function=TIME_SERIES_DAILY&symbol=TWO"),
      price("function=GOLD_SILVER_HISTORY&symbol=GOLD&interval=daily"),
      "https://api.frankfurter.dev/v1/2026-03-02..?base=EUR&symbols=USD%2CPLN"]), s.sent.map(r => r.url).join("\n       "));
    ok("a request goes past the browser's cache and carries a signal to give it up, and nothing else", s.sent.every(r =>
      Object.keys(r.opts).sort().join() === "cache,signal" && r.opts.cache === "no-store" && r.opts.signal instanceof AbortSignal),
      s.sent.map(r => Object.keys(r.opts).join()).join(" "));
    ok("a pause of 13 s stands between two requests to the price service", same(run.waits, [{ ms: 13000, after: 1 },
      { ms: 13000, after: 2 }]), JSON.stringify(run.waits));
    ok("the receiver hears of each request with the pause before it, then of what came of it", run.steps.map(said).join(" ")
      === "one:wait0 one:answered two:wait13000 two:answered au:wait13000 au:answered rates:wait0 rates:answered",
      run.steps.map(said).join(" "));
    ok("of a step it is told the question and nothing of the answer", run.steps.every(x => run.list.includes(x.question)
      && Object.keys(x).every(k => ["question", "wait", "outcome", "message"].includes(k))));
    ok("the wallet is the same at every step", run.seen.size === 1 && run.seen.has(run.before));
    ok("at the end it holds all that came", asset(run.d, "one").price === 11 && asset(run.d, "two").price === 22
      && asset(run.d, "au").price === 3000 && asset(run.d, "au").price_symbol === "GOLD" && run.d.settings.fx.USD === 1.2
      && Object.keys(run.d.prices.one).length === 7 && opens(s, run.d), JSON.stringify(run.d.prices));
    ok("with the history rebuilt from the first day asked about, and today's snapshot",
      same(run.d.history.map(h => h.date), [...DAYS, s.Dates.today()]), run.d.history.map(h => h.date).join());
    const { answers, ...rest } = run.result;
    ok("the result says for each question what was taken", answers.map(gave).join(" ")
      === "one:taken two:taken au:taken rates:taken" && same(answers[0].result,
      { taken: 7, newest: "2026-03-10", bad: 0, gap: null, used: true }) && same(answers[3].result,
      { days: 7, newest: "2026-03-10", bad: 0, absent: [] }), JSON.stringify(answers));
    ok("and how the run went", same(rest, { requests: 3, limited: false, stopped: false, failed: null, replaced: false,
      changed: true }), JSON.stringify(rest));
    const again = s.PriceHistory.gaps(run.d, TODAY);
    ok("then nothing is missing any more", !again.requests && again.list.every(q => q.skip === "complete"), JSON.stringify(again.list));
    s.sent.length = 0;
    const empty = await ran(s, { d: run.d, list: again.list });
    ok("and a run over that list asks nothing and leaves the wallet as it is", !s.sent.length && !empty.result.changed
      && JSON.stringify(run.d) === empty.before && empty.result.answers.every(a => a.reason === "skipped"));
    s.sent.length = 0;
    const same2 = await ran(s, { d: run.d, list: run.list });
    ok("no answer is kept: the same list is asked again, and what is stored already changes nothing", s.sent.length === 4
      && same2.result.changed === false && JSON.stringify(run.d) === same2.before, String(same2.result.changed));
  }
  {
    const s = service();
    const slow = [];
    await ran(s, { onStep: async () => { await new Promise(r => setImmediate(r)); slow.push(s.sent.length); } });
    ok("the next question waits for what the receiver does with a step", slow.join() === "0,1,1,2,2,3,3,4", slow.join());
  }

  // -------------------------------------------------------------- what is shown before a run
  {
    const s = service();
    const d = wallet(s.WalletFile);
    d.assets.push({ ...asset(d, "one"), id: "twin" }); // a second instrument under the same symbol
    d.settings.fx = { EUR: 1, USD: 1, "my savings": 2, PLN: 4 };
    const list = s.PriceHistory.gaps(d, TODAY).list;
    const before = JSON.stringify(d);
    const shown = s.Online.outline(list);
    ok("what would be sent: the price service's host with each symbol once, the rate service's with the codes and the first day",
      same(shown, { prices: { host: "www.alphavantage.co", symbols: ["ONE", "TWO", "GOLD"] },
        rates: { host: "api.frankfurter.dev", currencies: ["EUR", "USD", "PLN"], since: "2026-03-02" } }), JSON.stringify(shown));
    ok("saying it sends nothing and changes nothing", !s.sent.length && JSON.stringify(d) === before);
    await ran(s, { d, list });
    const urls = s.sent.map(r => new URL(r.url));
    const [prices, rates] = [shown.prices, shown.rates].map(x => urls.filter(u => u.host === x.host));
    ok("a run over the list sends those symbols and codes and that day, to those hosts, and nothing to another",
      same([...new Set(prices.map(u => u.searchParams.get("symbol")))], shown.prices.symbols) && prices.length === 4
      && rates.length === 1 && rates[0].searchParams.get("symbols") === shown.rates.currencies.join(",")
      && rates[0].pathname === `/v1/${shown.rates.since}..` && urls.length === prices.length + rates.length, urls.join(" "));
    const full = s.Online.outline(s.PriceHistory.gaps(d, TODAY).list);
    ok("with nothing lacking, nothing would be sent to either", same(full, { prices: null, rates: null }), JSON.stringify(full));
    const hand = s.Online.outline([{ asset_id: "one", skip: "complete", kind: "daily", symbol: "ONE" },
      { asset_id: "two", kind: "daily", symbol: "A&apikey=x" }, { kind: "rates", currencies: ["my savings"], since: "2026-03-02" }]);
    ok("nor of an entry which asks nothing, or of what may not be sent", same(hand, { prices: null, rates: null })
      && s.Online.outline([{ kind: "rates", currencies: ["USD"], since: "soon" }]).rates === null, JSON.stringify(hand));
    const example = s.WalletFile.parse(readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
    const its = s.Online.outline(s.PriceHistory.gaps(example, "2026-11-28").list);
    ok("the example, which has no key and no symbol, would send its metals and its rates",
      !s.Settings.shownKey(example) && same(its.prices.symbols, ["SILVER", "GOLD"])
      && same(its.rates.currencies, ["USD", "PLN"]) && its.rates.since === "2025-11-28", JSON.stringify(its));
    const { prices: price, rates: rate } = s.Online.services;
    ok("the services are named for the window and for Data & privacy, with where a key is had and what a free one allows",
      price.host === "www.alphavantage.co" && rate.host === "api.frankfurter.dev" && price.perDay === 25
      && price.keyPage === "https://www.alphavantage.co/support/#api-key", JSON.stringify(s.Online.services));
  }

  // -------------------------------------------------------------- a series which is another instrument's
  {
    const weekly = (close) => ({ "Weekly Time Series": { "2026-03-06": { "4. close": close } } });
    const list = [{ asset_id: "one", kind: "weekly", symbol: "ONE", since: "2026-03-02" },
      { asset_id: "two", kind: "daily", symbol: "TWO", since: "2026-03-09" },
      { asset_id: "one", kind: "daily", symbol: "ONE", since: "2026-03-02" }];
    /** The wallet, with three purchases of the first share at 100. */
    const paid = (WalletFile) => {
      const d = wallet(WalletFile);
      d.transactions = ["2026-03-02", "2026-03-03", "2026-03-04"].map((date, i) =>
        ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" }));
      return d;
    };
    for(const [kind, answers, bad, other] of [
      ["weekly", { "TIME_SERIES_WEEKLY|ONE": weekly("150"), "TIME_SERIES_DAILY|ONE": daily("100") }, 0, 2],
      ["daily", { "TIME_SERIES_WEEKLY|ONE": weekly("100"), "TIME_SERIES_DAILY|ONE": daily("150") }, 2, 0]]) {
      const s = service({ ...GOOD, ...answers });
      const run = await ran(s, { d: paid(s.WalletFile), list });
      const refused = run.result.answers[bad].result, held = run.result.answers[other].result;
      ok(`a ${kind} series which is another instrument's keeps the other series of its instrument out too`,
        !refused.used && refused.gap > 33 && !refused.withheld && !held.used && held.taken > 0
        && same(held.withheld, { kind, gap: refused.gap }) && !run.d.prices.one && asset(run.d, "one").price === 5,
        JSON.stringify(run.result.answers.map(a => a.result)));
      ok("another instrument's series is taken, and the history rebuilt from its first day alone",
        run.result.changed && run.result.answers[1].result.used && asset(run.d, "two").price === 22
        && same(run.d.history.map(h => h.date), [...DAYS.slice(5), s.Dates.today()]) && opens(s, run.d),
        run.d.history.map(h => h.date).join());
    }
    const s = service({ ...GOOD, "TIME_SERIES_WEEKLY|ONE": weekly("150"), "TIME_SERIES_DAILY|ONE": daily("100") });
    const alone = await ran(s, { d: paid(s.WalletFile), list: [list[0], list[2]] });
    ok("with nothing else to take, the wallet is not touched", !alone.result.changed && JSON.stringify(alone.d) === alone.before,
      JSON.stringify(alone.result));
  }

  // -------------------------------------------------------------- the older history, and a series which was not had
  {
    // the period begins before the daily series reaches: each share has a weekly question and a daily one
    const fridays = [];
    for(let day = "2025-09-05"; day <= "2026-03-06"; day = new Date(Date.parse(day) + 7 * 86400000).toISOString().slice(0, 10)) {
      fridays.push(day);
    }
    const weeks = { "Weekly Time Series": Object.fromEntries(fridays.map(day => [day, { "4. close": "11" }])) };
    for(const [what, answers, left] of [
      ["a refused weekly question and a taken daily one leave the weekly question on the next list",
        { "TIME_SERIES_WEEKLY|ONE": { "Error Message": "no" } }, "weekly@2025-09-01"],
      ["a taken weekly question and a daily one the limit keeps out leave the daily question alone",
        { "TIME_SERIES_WEEKLY|ONE": weeks, "TIME_SERIES_DAILY|ONE": LIMIT }, "daily@2025-10-22"]]) {
      const s = service({ ...GOOD, ...answers });
      const d = wallet(s.WalletFile);
      d.transactions[0].date = "2025-09-01";
      const run = await ran(s, { d });
      const ones = (list) => list.filter(q => q.asset_id === "one").map(q => q.skip || `${q.kind}@${q.since}`).join(" ");
      const next = ones(s.PriceHistory.gaps(run.d, TODAY).list);
      ok(what, ones(run.list) === "weekly@2025-09-01 daily@2025-10-22" && next === left && run.result.changed && opens(s, run.d),
        `${ones(run.list)} | ${next} | ${run.result.answers.map(gave).join(" ")}`);
    }
  }

  // -------------------------------------------------------------- a session which has not closed
  {
    const rows = { ...daily("11")["Time Series (Daily)"], [TODAY]: { "1. open": "50", "4. close": "50" } };
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": { "Time Series (Daily)": rows } });
    const run = await ran(s);
    ok("a run takes no price of a day after the last session, and counts none of it as bad",
      !run.d.prices.one[TODAY] && asset(run.d, "one").price === 11 && asset(run.d, "one").price_updated === "2026-03-10"
      && run.result.answers[0].result.taken === 7 && run.result.answers[0].result.bad === 0, JSON.stringify(run.result.answers[0]));
  }

  // -------------------------------------------------------------- the history's first day
  {
    const stored = Object.fromEntries(DAYS.slice(0, 4).map(d => [d, [null, 20]]));
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|TWO": { "Error Message": "no" } });
    const run = await ran(s, { d: wallet(s.WalletFile, { prices: { two: stored } }), list: [
      { asset_id: "two", kind: "daily", symbol: "TWO", since: "2026-03-02" },
      { asset_id: "au", kind: "metal", symbol: "GOLD", since: "2026-03-09" },
      { asset_id: "one", kind: "daily", symbol: "ONE", since: "2026-03-04" }] });
    ok("the history is rebuilt from the earliest first day of the questions which brought something, not of the others",
      same(run.d.history.map(h => h.date), [...DAYS.slice(2), s.Dates.today()]), run.d.history.map(h => h.date).join());
  }

  // -------------------------------------------------------------- what is remembered as asked about
  {
    const period = ["2026-03-02", "2026-03-10"];
    const memory = (d) => d.assets.map(a => `${a.id}:${Object.entries(a.price_asked).map(([k, p]) => `${k} ${p.join("/")}`)}`)
      .concat(d.fx_asked ? `rates ${d.fx_asked.from}/${d.fx_asked.to} ${d.fx_asked.currencies}` : "rates:").join(" | ");
    /** The memory of the wallet above after a whole run, but of those named. */
    const whole = (...but) => [...["one:daily", "two:daily", "au:metal"].map(x => {
      const [id, kind] = x.split(":");
      return but.includes(id) ? `${id}:` : `${id}:${kind} ${period.join("/")}`;
    }), "gone:", but.includes("rates") ? "rates:" : `rates ${period.join("/")} USD,PLN`].join(" | ");
    const s = service();
    const run = await ran(s);
    ok("a whole run is remembered: each series from its question's first day to the last session, the rates with their currencies",
      memory(run.d) === whole() && opens(s, run.d), memory(run.d));
    const stop = new AbortController();
    for(const [what, answers, options, but] of [
      ["a refused question", { "TIME_SERIES_DAILY|TWO": { "Error Message": "no" } }, {}, ["two"]],
      ["a refused rates question", { rates: async () => ({ ok: false, status: 404, json: async () => ({}) }) }, {}, ["rates"]],
      ["the question the limit refuses, nor one left unasked after it", { "TIME_SERIES_DAILY|TWO": LIMIT }, {}, ["two", "au"]],
      ["a question which fails, nor one not asked after it", { "TIME_SERIES_DAILY|TWO": () => Promise.reject(new Error("down")) },
        {}, ["two", "au", "rates"]],
      ["a question given up at a stop, nor one not asked after it", { "TIME_SERIES_DAILY|TWO": never(() => stop.abort()) },
        { signal: stop.signal }, ["two", "au", "rates"]],
      ["an answer with no row", { "TIME_SERIES_DAILY|TWO": { "Time Series (Daily)": {} }, "GOLD_SILVER_HISTORY|GOLD": { data: [] } },
        {}, ["two", "au"]]]) {
      const standing = service({ ...GOOD, ...answers });
      const one = await ran(standing, options);
      ok(`nothing is remembered of ${what}`, memory(one.d) === whole(...but) && opens(standing, one.d), memory(one.d));
    }
    const other = service();
    const open = wallet(other.WalletFile);
    const replaced = await ran(other, { current: () => open });
    ok("nor of any, in either wallet, when another one is open at the end", memory(replaced.d) === whole("one", "two", "au", "rates")
      && memory(open) === memory(replaced.d), `${memory(replaced.d)} / ${memory(open)}`);
  }
  {
    // the last session, Tuesday the 10th, is a holiday: nothing has it, and the rate service gives the day before
    const held = DAYS.slice(0, -1);
    const had = (close) => ({ "Time Series (Daily)": Object.fromEntries(held.map(d => [d, { "1. open": "9", "4. close": close }])) });
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": had("11"), "TIME_SERIES_DAILY|TWO": had("22"),
      "GOLD_SILVER_HISTORY|GOLD": { data: held.map(date => ({ date, price: "3000" })) },
      rates: { rates: Object.fromEntries(held.map(d => [d, { USD: 1.2, PLN: 4.25 }])) } });
    const run = await ran(s);
    const again = s.PriceHistory.gaps(run.d, TODAY);
    s.sent.length = 0;
    await ran(s, { d: run.d, list: again.list });
    ok("after a holiday a second run of the same day sends nothing", !s.sent.length && again.list.every(q => q.skip === "complete"),
      JSON.stringify(again.list));
    const next = s.PriceHistory.gaps(run.d, "2026-03-12").list;
    ok("the next day asks from the holiday on, in case it has come", next.every(q => q.since === "2026-03-10"), JSON.stringify(next));
    const late = await ran(s, { d: run.d, list: next });
    ok("a run which brings nothing of its period changes the wallet by what it remembers, and rebuilds no history",
      late.result.changed && JSON.stringify({ ...late.d, assets: null, fx_asked: null })
      === JSON.stringify({ ...JSON.parse(late.before), assets: null, fx_asked: null,
        history: late.d.history, fx_history: late.d.fx_history, settings: late.d.settings })
      && late.result.answers.slice(0, 3).every(a => a.result.taken === 0) && opens(s, late.d), JSON.stringify(late.result.answers));
  }

  // -------------------------------------------------------------- the life of a wallet
  {
    const DAY = 86400000;
    const shift = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
    const weekdayOf = (day) => new Date(day).getUTCDay();
    const workday = (day) => weekdayOf(day) % 6 !== 0;
    const monday = (day) => shift(day, -((weekdayOf(day) + 6) % 7));
    let seed = 29;
    const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const ALL = [];
    for(let day = "2025-01-06"; day <= "2026-10-30"; day = shift(day, 1)) if(workday(day)) ALL.push(day);
    const lastBefore = (today) => ALL.filter(day => day < today).at(-1);
    const failures = { left: [], again: [], gone: [], lacks: [], closed: [] };
    const seen = { runs: 0, whole: 0, refused: 0, limited: 0, stopped: 0, back: 0, forward: 0, late: 0, taken: 0,
      today: 0, holiday: 0 };

    for(let life = 0; life < 14; life++) {
      // weeks and days without a session, and a share listed after the first day
      const closed = new Set(Array.from({ length: 25 }, () => ALL[rnd(ALL.length)]));
      const quiet = monday(ALL[80 + rnd(200)]);
      for(let i = 0; i < 12; i++) closed.add(shift(quiet, i));
      const listed = { ONE: ALL[rnd(150)], TWO: ALL[0], GOLD: ALL[0], rates: ALL[0] };
      let out = ALL[0], announced = "", drawn = "", mode = 0, count = 0;
      /** The newest day a series is out up to: the rates may have a day's own before the day is over. */
      const upTo = (name) => name === "rates" && announced > out ? announced : out;
      /** The sessions of a series which are out. */
      const had = (name) => ALL.filter(day => day >= listed[name] && day <= upTo(name) && !closed.has(day));
      const response = (body, ok = true) => Promise.resolve({ ok, status: ok ? 200 : 404, json: async () => body });
      const stop = { controller: null };
      let refused = new Set();
      const serve = (kind, symbol) => (url) => {
        count++;
        if(mode === 3 && count > 2) { stop.controller.abort(); return new Promise(() => {}); }
        if(kind === "rates") {
          if(refused.has("rates")) return response({}, false);
          const since = new URL(url).pathname.slice(4, 14);
          const days = had("rates");
          const first = days.filter(day => day <= since).at(-1) ?? since;
          return response({ rates: Object.fromEntries(days.filter(day => day >= first).map(day => [day, { USD: 1.2, PLN: 4.3 }])) });
        }
        if(mode === 2 && count > 2) return response(LIMIT);
        if(refused.has(symbol)) return response({ "Error Message": "no" });
        let days = had(symbol);
        if(kind === "metal") return response({ data: days.map(date => ({ date, price: "3000" })) });
        if(kind === "weekly") days = days.filter((day, i) => i === days.length - 1 || monday(days[i + 1]) !== monday(day));
        else days = days.slice(-100);
        return response({ [kind === "weekly" ? "Weekly Time Series" : "Time Series (Daily)"]:
          Object.fromEntries(days.map(day => [day, { "1. open": "9", "4. close": "10" }])) });
      };
      const s = service({ "TIME_SERIES_WEEKLY|ONE": serve("weekly", "ONE"), "TIME_SERIES_WEEKLY|TWO": serve("weekly", "TWO"),
        "TIME_SERIES_DAILY|ONE": serve("daily", "ONE"), "TIME_SERIES_DAILY|TWO": serve("daily", "TWO"),
        "GOLD_SILVER_HISTORY|GOLD": serve("metal", "GOLD"), rates: serve("rates") });
      const d = wallet(s.WalletFile);
      let today = ALL[260 + rnd(60)];
      d.transactions[0].date = shift(today, -rnd(250) - 10);
      for(let step = 0; step < 14 && today < "2026-10-01"; step++) {
        if(step && !rnd(4)) {
          const by = rnd(2) ? -rnd(150) : rnd(120);
          const moved = shift(d.transactions[0].date, by);
          if(moved < today) { d.transactions[0].date = moved; seen[by < 0 ? "back" : "forward"]++; }
        }
        // sessions come out in order, some of them late, and stay so while the last session is the same
        const last = lastBefore(today);
        if(last !== drawn) {
          drawn = last;
          const come = rnd(4) ? last : ALL[ALL.indexOf(last) - 1 - rnd(2)];
          if(come > out) out = come;
        }
        if(out < last) seen.late++;
        // in the afternoon of a session the rate service has today's rate, once it has all before it
        if(ALL.includes(today) && !closed.has(today) && rnd(2)
          && !ALL.some(day => day > upTo("rates") && day < today && !closed.has(day))) announced = today;
        if(announced === today) {
          seen.today++;
          if(closed.has(last)) seen.holiday++;
        }
        mode = rnd(5) % 4; // 0: answers, 1: some refused, 2: the limit, 3: stopped
        count = 0;
        refused = new Set(mode === 1 ? ["ONE", "TWO", "GOLD", "rates"].filter(() => !rnd(3)) : []);
        stop.controller = new AbortController();
        const { list } = s.PriceHistory.gaps(d, today);
        const { result } = await ran(s, { d, list, signal: stop.controller.signal });
        seen.runs++;
        const at = `${life}/${step} ${today} mode ${mode}`;
        if(!opens(s, d)) failures.closed.push(at);
        const after = s.PriceHistory.gaps(d, today).list.filter(q => !q.skip);
        const named = (q) => `${q.asset_id || q.kind}:${q.kind}`;
        const answered = result.answers.filter(a => a.result);
        const unanswered = result.answers.filter(a => !a.result && !a.question.skip);
        seen.taken += answered.length;
        for(const { question: q, reason } of unanswered) {
          if(reason in seen) seen[reason]++;
          if(!after.some(x => named(x) === named(q))) failures.gone.push(`${at} ${named(q)}`);
        }
        for(const { question: q } of answered) {
          if(after.some(x => named(x) === named(q) && x.since === q.since)) failures.again.push(`${at} ${named(q)} ${q.since}`);
        }
        if(!unanswered.length) {
          seen.whole++;
          if(after.length) failures.left.push(`${at} ${after.map(q => `${named(q)}@${q.since}`)}`);
          // with nothing to ask, the wallet holds what the services had of the periods counted
          const start = d.transactions[0].date;
          let reach = lastBefore(today);
          for(let n = 1; n < 100; n++) reach = lastBefore(reach);
          const from = start > reach ? start : reach;
          const within = (name, first) => had(name).filter(day => day >= first && day <= last);
          const lacks = [
            ...[["one", "ONE"], ["two", "TWO"]].flatMap(([id, symbol]) => [
              ...within(symbol, from).filter(day => !(d.prices[id]?.[day]?.[0] > 0)).map(day => `${id} ${day}`),
              ...within(symbol, start).filter(day => {
                const friday = shift(monday(day), 4);
                return friday < reach && !Object.keys(d.prices[id] || {}).some(x => monday(x) === monday(day));
              }).map(day => `${id} week of ${day}`)]),
            ...within("GOLD", start).filter(day => !d.prices.au?.[day]).map(day => `au ${day}`),
            ...within("rates", start).filter(day => !(d.fx_history[day]?.USD && d.fx_history[day]?.PLN)).map(day => `rates ${day}`),
          ];
          if(lacks.length) failures.lacks.push(`${at} ${lacks.slice(0, 3)}`);
        }
        today = shift(today, rnd(5) ? rnd(5) : 20 + rnd(rnd(4) ? 20 : 200));
      }
    }
    const first = (list) => list.slice(0, 3).join(" | ");
    ok("days of runs with refusals, limits, stops, late sessions, today's rate out, quiet weeks, a late listing and a moving first day",
      Object.values(seen).every(n => n > 3) && !failures.closed.length, JSON.stringify(seen));
    ok("after each run in which every question was answered, there is nothing to ask", !failures.left.length, first(failures.left));
    ok("no question answered comes back the same day", !failures.again.length, first(failures.again));
    ok("a question without an answer stays on the list", !failures.gone.length, first(failures.gone));
    ok("with nothing to ask after such a run, the wallet holds all the services had of the periods counted",
      !failures.lacks.length, first(failures.lacks));
  }

  // -------------------------------------------------------------- a stop
  {
    const s = service();
    const stop = new AbortController();
    const run = await ran(s, { signal: stop.signal, pause: () => { stop.abort(); return new Promise(() => {}); } });
    ok("a stop during a pause ends it at once, and no further question goes out", s.sent.length === 1
      && run.result.answers.map(gave).join(" ") === "one:taken two:stopped au:stopped rates:stopped", run.result.answers.map(gave).join(" "));
    ok("what came before it goes into the wallet", run.result.stopped && run.result.changed && run.result.requests === 1
      && !run.result.failed && asset(run.d, "one").price === 11 && asset(run.d, "two").price === 5 && run.seen.size === 1
      && opens(s, run.d), JSON.stringify(run.result));
    ok("the receiver hears of every entry left", run.steps.map(said).join(" ")
      === "one:wait0 one:answered two:wait13000 two:stopped au:stopped rates:stopped", run.steps.map(said).join(" "));
  }
  for(const [how, given] of [["which never comes back", (stop) => never(() => stop.abort())],
    ["which fails as a given up one does", (stop) => (url, opts) => new Promise((done, failed) => {
      opts.signal.addEventListener("abort", () => failed(new Error("aborted")));
      setImmediate(() => stop.abort());
    })],
    ["whose body never arrives", (stop) => async () => ({ ok: true, status: 200, json: never(() => stop.abort()) })]]) {
    const stop = new AbortController();
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|TWO": given(stop) });
    const run = await ran(s, { signal: stop.signal });
    ok(`a stop gives up a request under way ${how}, and counts it as not asked`, s.sent.length === 2
      && s.sent[1].opts.signal.aborted && run.result.requests === 1 && run.result.stopped && !run.result.failed
      && run.result.answers.map(gave).join(" ") === "one:taken two:stopped au:stopped rates:stopped"
      && asset(run.d, "one").price === 11, `${JSON.stringify(run.result)} ${s.sent.length}`);
  }
  {
    const stop = new AbortController();
    const s = service({ ...GOOD, rates: never(() => stop.abort()) });
    const run = await ran(s, { signal: stop.signal });
    ok("the rates under way are given up too", run.result.answers.map(gave).join(" ") === "one:taken two:taken au:taken rates:stopped"
      && run.result.requests === 3 && run.d.settings.fx.USD === 1 && s.sent[3].opts.signal.aborted, JSON.stringify(run.result));
  }
  {
    const s = service();
    const stop = new AbortController();
    stop.abort();
    const run = await ran(s, { signal: stop.signal });
    ok("stopped before it begins, a run sends nothing and leaves the wallet as it is", !s.sent.length && run.result.stopped
      && !run.result.changed && JSON.stringify(run.d) === run.before && run.result.answers.every(a => a.reason === "stopped"));
    const late = service();
    const during = new AbortController();
    const heard = await ran(late, { signal: during.signal, onStep: (step) => { if(step.wait === 13000) during.abort(); } });
    ok("a stop while the receiver hears of a request keeps it from going out", late.sent.length === 1 && !heard.waits.length
      && heard.result.requests === 1 && heard.result.answers[1].reason === "stopped", `${late.sent.length}`);
  }
  {
    const s = service();
    const stop = new AbortController();
    const run = await ran(s, { signal: stop.signal, onStep: (step) => {
      if(step.question.kind === "rates" && step.wait === 0) stop.abort();
    } });
    ok("so are the rates kept from going out", s.sent.length === 3 && run.result.answers[3].reason === "stopped"
      && run.result.changed, s.sent.map(r => r.name).join());
  }
  {
    // the run's own wait, with timers which the test fires or does not
    const timers = [], cleared = [];
    let fire = false;
    const s = service(GOOD, { setTimeout: (fn, ms) => { timers.push(ms); if(fire) setImmediate(fn); return timers.length; },
      clearTimeout: (id) => cleared.push(id) });
    const stop = new AbortController();
    const d = wallet(s.WalletFile);
    const result = await s.Online.fetchPrices(d, s.PriceHistory.gaps(d, TODAY).list, { signal: stop.signal,
      onStep: (step) => { if(step.wait) setImmediate(() => stop.abort()); } });
    ok("the run's own wait of 13 s is ended by a stop, its timer put away", same(timers, [13000]) && cleared.includes(1)
      && result.stopped && s.sent.length === 1, `${timers} ${cleared}`);
    fire = true;
    timers.length = 0;
    const other = wallet(s.WalletFile);
    const whole = await s.Online.fetchPrices(other, s.PriceHistory.gaps(other, TODAY).list);
    ok("without one it waits its time", same(timers, [13000, 13000]) && whole.requests === 3 && whole.changed, `${timers}`);
  }

  // -------------------------------------------------------------- a question's time limit
  for(const [which, name, came] of [["a price question", "TIME_SERIES_DAILY|ONE", "one:failed two:unasked au:unasked rates:unasked"],
    ["the rates question", "rates", "one:taken two:taken au:taken rates:failed"]]) {
    // the clock of the limit, which the test lets run out
    const clock = new AbortController(), limits = [];
    const Signal = { timeout: (ms) => { limits.push(ms); return clock.signal; }, any: (signals) => AbortSignal.any(signals) };
    const s = service({ ...GOOD, [name]: (url, opts) => new Promise((done, failed) => {
      opts.signal.addEventListener("abort", () => failed(new Error("too long")));
      setImmediate(() => clock.abort());
    }) }, { AbortSignal: Signal });
    const stop = new AbortController();
    const run = await ran(s, { signal: stop.signal });
    ok(`${which} of the page's run, which a stop may end, is given up after 30 s all the same`,
      limits.length === s.sent.length && limits.every(ms => ms === 30000) && s.sent.at(-1).opts.signal.aborted
      && !stop.signal.aborted && !run.result.stopped && run.result.failed === "too long"
      && run.result.answers.map(gave).join(" ") === came, `${limits} ${JSON.stringify(run.result)}`);
  }

  // -------------------------------------------------------------- the limit, refusals, failures
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|TWO": LIMIT });
    const run = await ran(s);
    ok("after the limit no further price is asked, the rates are", s.sent.map(r => r.name.split("|").at(-1)).join() === "ONE,TWO,rates"
      && run.result.answers.map(gave).join(" ") === "one:taken two:refused au:limited rates:taken"
      && run.result.answers[1].message === LIMIT.Information, run.result.answers.map(gave).join(" "));
    ok("what came goes into the wallet, once", run.result.limited && run.result.changed && run.result.requests === 2
      && asset(run.d, "one").price === 11 && run.d.settings.fx.USD === 1.2 && !run.d.prices.au && run.seen.size === 1);
    ok("no pause stands before a question left unasked", run.waits.length === 1 && run.steps.map(said).join(" ")
      === "one:wait0 one:answered two:wait13000 two:refused au:limited rates:wait0 rates:answered", run.steps.map(said).join(" "));
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": { "Error Message": `no such key ${KEY}` } });
    const run = await ran(s);
    ok("a refusal is told in the service's words, the key blanked out, and the others go on",
      run.result.answers[0].message === "no such key ***" && run.steps[1].message === "no such key ***"
      && run.result.answers.map(gave).join(" ") === "one:refused two:taken au:taken rates:taken" && !run.result.failed);
  }
  for(const [how, answer] of [
    ["the network", (url) => Promise.reject(new Error(`cannot reach ${url} ${"x".repeat(300)}`))],
    ["an answer which is no JSON", async () => ({ ok: true, status: 200, json: async () => JSON.parse(`${KEY} <html>`) })]]) {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|TWO": answer });
    const run = await ran(s);
    const { failed } = run.result;
    ok(`a question which fails for ${how} ends the asking`, s.sent.length === 2 && run.result.requests === 2
      && run.result.answers.map(gave).join(" ") === "one:taken two:failed au:unasked rates:unasked",
      run.result.answers.map(gave).join(" "));
    ok("what came before it goes into the wallet", run.result.changed && asset(run.d, "one").price === 11 && run.seen.size === 1
      && run.d.settings.fx.USD === 1 && opens(s, run.d));
    ok("its reason is in the result, short, the key blanked out", !!failed && failed.length <= 160 && !failed.includes("se\"cr")
      && !failed.includes("se%22cr") && run.result.answers[1].message === failed && run.steps[3].message === failed, failed);
  }
  {
    const s = service();
    const run = await ran(s, { onStep: (step) => { if(step.outcome === "answered") throw new Error(`broken ${KEY}`); } });
    ok("an error of the receiver's ends the asking the same way, and loses nothing", s.sent.length === 1
      && run.result.failed === "broken ***" && run.result.answers.map(gave).join(" ")
      === "one:taken two:unasked au:unasked rates:unasked" && run.result.changed && asset(run.d, "one").price === 11,
      `${run.result.failed} ${run.result.answers.map(gave).join(" ")}`);
    const noisy = service();
    let heard = 0;
    const every = await ran(noisy, { onStep: () => { throw new Error(`number ${++heard} ${"x".repeat(300)}`); } });
    ok("of several errors the first is told, short as any", every.result.failed.startsWith("number 1 x")
      && every.result.failed.length === 160 && heard > 1, every.result.failed);
    const early = service();
    const first = await ran(early, { onStep: () => { throw new Error("at once"); } });
    ok("heard before a request, it keeps it from going out", !early.sent.length && first.result.failed === "at once"
      && !first.result.changed && first.result.answers[0].reason === "failed");
  }

  // -------------------------------------------------------------- a refused question, asked once more
  const NO = { "Error Message": "no" };
  /** A name of a service which answers as the next of these says, each time it is asked, then as the last. */
  const turns = (...answers) => {
    let n = 0;
    return () => {
      const { body, status = 200, error } = answers[Math.min(n++, answers.length - 1)];
      return error ? Promise.reject(new Error(error)) : Promise.resolve({ ok: status === 200, status, json: async () => body });
    };
  };
  const refused = { body: NO }, unavailable = { body: {}, status: 503 };
  const good = (name) => ({ body: GOOD[name] });
  const names = (s) => s.sent.map(r => r.name.split("|").at(-1)).join();
  const words = (run, from = 0) => run.steps.slice(from).map(said).join(" ");
  /** What the result keeps of a question: whose it is, what came and whether that came of asking once more. */
  const kept = (run) => run.result.answers.map(a => gave(a) + (a.again ? "+again" : "")).join(" ");
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|TWO": turns(refused, good("TIME_SERIES_DAILY|TWO")) });
    const run = await ran(s);
    ok("a refused question goes out once more, after the list's questions and the pause of 13 s", names(s) === "ONE,TWO,GOLD,rates,TWO"
      && s.sent[4].url === s.sent[1].url && same(run.waits, [{ ms: 13000, after: 1 }, { ms: 13000, after: 2 }, { ms: 13000, after: 4 }]),
      `${names(s)} ${JSON.stringify(run.waits)}`);
    ok("the receiver hears of it as of any request, after all of the list", words(run)
      === "one:wait0 one:answered two:wait13000 two:refused au:wait13000 au:answered rates:wait0 rates:answered "
      + "two:wait13000 two:answered" && !("message" in run.steps.at(-1)), words(run));
    ok("the answer takes the refusal's place in the result, which says so and counts the request", kept(run)
      === "one:taken two:taken+again au:taken rates:taken" && run.result.answers.every((a, i) => a.question === run.list[i])
      && !("reason" in run.result.answers[1]) && !("message" in run.result.answers[1]) && run.result.requests === 4
      && !run.result.failed && run.seen.size === 1, `${kept(run)} ${JSON.stringify(run.result)}`);
    const atOnce = await ran(service());
    ok("the wallet is at the end as after a run in which the service answered at once", run.result.changed
      && JSON.stringify(run.d) === JSON.stringify(atOnce.d), JSON.stringify(run.d.prices));
    ok("then nothing is left to ask", s.PriceHistory.gaps(run.d, TODAY).list.every(q => q.skip === "complete"));
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|TWO": turns({ body: { "Error Message": "first" } },
      { body: { "Error Message": "second" } }, good("TIME_SERIES_DAILY|TWO")) });
    const d = wallet(s.WalletFile);
    const run = await ran(s, { d, list: s.PriceHistory.gaps(d, TODAY).list.filter(q => q.asset_id === "two") });
    ok("a question refused twice goes out twice and no more, and the result holds the second refusal", s.sent.length === 2
      && run.result.requests === 2 && kept(run) === "two:refused+again" && run.result.answers[0].message === "second"
      && words(run) === "two:wait0 two:refused two:wait13000 two:refused"
      && run.steps[1].message === "first" && run.steps[3].message === "second", `${words(run)} ${JSON.stringify(run.result)}`);
    ok("the wallet is not touched, and the question is on the next list", !run.result.changed && JSON.stringify(d) === run.before
      && s.PriceHistory.gaps(d, TODAY).list.some(q => q.asset_id === "two" && q.since === "2026-03-02"));
  }
  {
    // a list the other way round, the rates first: the second round keeps its order
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": NO, "GOLD_SILVER_HISTORY|GOLD": NO, rates: turns(unavailable) });
    const d = wallet(s.WalletFile);
    const run = await ran(s, { d, list: s.PriceHistory.gaps(d, TODAY).list.reverse() });
    ok("several refused questions go out once more in the list's order, the rates without a pause", names(s)
      === "rates,GOLD,TWO,ONE,rates,GOLD,ONE" && same(run.waits, [{ ms: 13000, after: 2 }, { ms: 13000, after: 3 },
      { ms: 13000, after: 5 }, { ms: 13000, after: 6 }]) && words(run, 8)
      === "rates:wait0 rates:refused au:wait13000 au:refused one:wait13000 one:refused"
      && kept(run) === "rates:refused+again au:refused+again two:taken one:refused+again" && run.result.requests === 5,
      `${names(s)} ${words(run, 8)} ${JSON.stringify(run.waits)}`);
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": NO, "TIME_SERIES_DAILY|TWO": LIMIT, rates: turns(unavailable, good("rates")) });
    const run = await ran(s);
    ok("after the limit no price question goes out once more, the one it refused neither, and the rates do",
      names(s) === "ONE,TWO,rates,rates" && run.waits.length === 1 && run.result.requests === 2 && run.result.limited
      && kept(run) === "one:refused two:refused au:limited rates:taken+again", `${names(s)} ${kept(run)}`);
    ok("of a question not asked once more the receiver hears nothing further", words(run)
      === "one:wait0 one:refused two:wait13000 two:refused au:limited rates:wait0 rates:refused rates:wait0 rates:answered",
      words(run));
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, { body: LIMIT }), "GOLD_SILVER_HISTORY|GOLD": NO,
      rates: turns(unavailable, good("rates")) });
    const run = await ran(s);
    ok("the limit as a second answer is the limit: no further price question goes out, the rates do",
      names(s) === "ONE,TWO,GOLD,rates,ONE,rates" && run.result.limited && run.result.requests === 4
      && kept(run) === "one:refused+again two:taken au:refused rates:taken+again"
      && run.result.answers[0].message === LIMIT.Information && run.result.answers[2].message === "no"
      && words(run, 8) === "one:wait13000 one:refused rates:wait0 rates:answered", `${names(s)} ${words(run, 8)}`);
  }
  {
    const stop = new AbortController();
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": NO, "TIME_SERIES_DAILY|TWO": never(() => stop.abort()) });
    const run = await ran(s, { signal: stop.signal });
    const last = new AbortController();
    const whole = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": NO });
    const after = await ran(whole, { signal: last.signal,
      onStep: (step) => { if(step.question.kind === "rates" && step.outcome) last.abort(); } });
    ok("after a stop there is no second round", names(s) === "ONE,TWO" && words(run, 3)
      === "two:stopped au:stopped rates:stopped" && kept(run) === "one:refused two:stopped au:stopped rates:stopped"
      && names(whole) === "ONE,TWO,GOLD,rates" && after.steps.length === 8 && after.result.stopped
      && kept(after) === "one:refused two:taken au:taken rates:taken", `${words(run)} / ${words(after)}`);
  }
  {
    const stop = new AbortController();
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, good("TIME_SERIES_DAILY|ONE")),
      "GOLD_SILVER_HISTORY|GOLD": NO });
    const run = await ran(s, { signal: stop.signal, pause: async () => {
      if(s.sent.length < 4) return;
      stop.abort();
      await new Promise(() => {});
    } });
    ok("a stop in the pause before a second request keeps it from going out, and the refusal stays",
      names(s) === "ONE,TWO,GOLD,rates" && run.result.requests === 3 && run.result.stopped && !run.result.failed
      && kept(run) === "one:refused two:taken au:refused rates:taken" && run.result.answers[0].message === "no"
      && run.result.changed && asset(run.d, "two").price === 22, `${names(s)} ${JSON.stringify(run.result)}`);
    ok("and the receiver hears of the refusal again", words(run, 8) === "one:wait13000 one:refused"
      && run.steps.at(-1).message === "no", words(run, 8));
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": NO, "TIME_SERIES_DAILY|TWO": turns({ error: "down" }) });
    const run = await ran(s);
    const thrown = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": NO });
    const after = await ran(thrown, { onStep: (step) => {
      if(step.question.kind === "rates" && step.outcome) throw new Error("broken");
    } });
    ok("after a failure there is no second round, whether a question's or the receiver's", names(s) === "ONE,TWO"
      && kept(run) === "one:refused two:failed au:unasked rates:unasked" && run.steps.length === 6
      && names(thrown) === "ONE,TWO,GOLD,rates" && after.result.failed === "broken" && after.steps.length === 8
      && kept(after) === "one:refused two:taken au:taken rates:taken", `${words(run)} / ${words(after)}`);
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, { error: `down ${KEY}` }),
      "GOLD_SILVER_HISTORY|GOLD": NO });
    const run = await ran(s);
    ok("a second request which fails leaves the refusal, tells why, and ends the asking", names(s) === "ONE,TWO,GOLD,rates,ONE"
      && run.result.requests === 4 && run.result.failed === "down ***"
      && kept(run) === "one:refused two:taken au:refused rates:taken" && run.result.answers[0].message === "no"
      && words(run, 8) === "one:wait13000 one:refused" && run.steps.at(-1).message === "no" && run.result.changed
      && asset(run.d, "two").price === 22, `${names(s)} ${words(run, 8)} ${JSON.stringify(run.result)}`);
  }
  for(const [when, throws, sent, came, last] of [
    ["before a second request keeps it from going out", (step) => step.wait === 13000, "ONE,TWO,GOLD,rates",
      "one:refused two:taken au:refused rates:taken", "one:wait13000 one:refused"],
    ["after one keeps what came", (step) => step.outcome === "answered", "ONE,TWO,GOLD,rates,ONE",
      "one:taken+again two:taken au:refused rates:taken", "one:wait13000 one:answered"]]) {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, good("TIME_SERIES_DAILY|ONE")),
      "GOLD_SILVER_HISTORY|GOLD": NO });
    const run = await ran(s, { onStep: (step) => {
      if(step.question.asset_id === "one" && throws(step)) throw new Error(`broken ${KEY}`);
    } });
    ok(`an error of the receiver's ${when}, and ends the asking`, names(s) === sent && kept(run) === came
      && run.result.failed === "broken ***" && words(run, 8) === last,
      `${names(s)} ${kept(run)} ${words(run, 8)}`);
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, { body: { "Error Message": `no such key ${KEY}` } }) });
    const run = await ran(s);
    ok("the key is blanked out of a second refusal too", run.result.answers[0].message === "no such key ***"
      && run.result.answers[0].again && run.steps.at(-1).message === "no such key ***", JSON.stringify(run.result.answers[0]));
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, good("TIME_SERIES_DAILY|ONE")),
      rates: turns(unavailable, good("rates")) });
    const run = await ran(s);
    const held = run.result.answers.map(a => Object.keys(a).sort().join("+")).join(" ");
    ok("of an answered question the result holds the question, what was taken and whether it was asked once more, no rows "
      + "and no rates", held === "again+question+result question+result question+result again+question+result", held);
  }

  // -------------------------------------------------------------- nothing to take
  for(const [how, answers, asked] of [
    ["refused every question", { rates: async () => ({ ok: false, status: 503, json: async () => ({}) }) }, 8],
    ["sent empty and bad answers only", { "TIME_SERIES_DAILY|ONE": daily("0"), "TIME_SERIES_DAILY|TWO": { "Time Series (Daily)": {} },
      "GOLD_SILVER_HISTORY|GOLD": { data: [] }, rates: { rates: { "2026-03-02": {}, "2026-03-03": { USD: 0 } } } }, 4]]) {
    const s = service(answers);
    const run = await ran(s);
    ok(`when the service ${how}, the wallet is not touched`, !run.result.changed && JSON.stringify(run.d) === run.before
      && asset(run.d, "au").price_symbol === "" && !run.d.history.length && s.sent.length === asked, JSON.stringify(run.result));
  }
  {
    const s = service();
    const d = wallet(s.WalletFile);
    d.transactions = ["2026-03-02", "2026-03-03", "2026-03-04"].map((date, i) =>
      ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" }));
    const run = await ran(s, { d, list: [{ asset_id: "one", kind: "daily", symbol: "ONE", since: "2026-03-02" }] });
    ok("nor when the only series is another instrument's", run.result.answers[0].result.used === false && !run.result.changed
      && JSON.stringify(run.d) === run.before, JSON.stringify(run.result));
  }
  {
    const s = service({ ...GOOD, "GOLD_SILVER_HISTORY|GOLD": { data: [] } });
    const run = await ran(s);
    ok("an empty answer of a metal among others is taken as the tool takes it", run.result.answers[2].result.taken === 0
      && asset(run.d, "au").price_symbol === "GOLD" && asset(run.d, "au").price === 5);
  }

  // -------------------------------------------------------------- another wallet open
  {
    const s = service();
    const other = wallet(s.WalletFile);
    const otherBefore = JSON.stringify(other);
    let open = null;
    const d = wallet(s.WalletFile);
    const run = await ran(s, { d, current: () => open || d, onStep: (step) => { if(step.outcome === "answered") open = other; } });
    ok("a wallet put in place of the open one during the run gets nothing, nor does the one it replaced",
      JSON.stringify(d) === run.before && JSON.stringify(other) === otherBefore && s.sent.length === 4);
    ok("and the result says so", run.result.replaced && !run.result.changed && run.result.requests === 3
      && run.result.answers.every(a => a.reason === "replaced" && !a.result), JSON.stringify(run.result));
  }
  {
    const s = service({ ...GOOD, "TIME_SERIES_DAILY|ONE": turns(refused, good("TIME_SERIES_DAILY|ONE")) });
    const d = wallet(s.WalletFile);
    const other = wallet(s.WalletFile);
    let open = null;
    const run = await ran(s, { d, current: () => open || d, onStep: (step) => { if(step.outcome === "answered") open = other; } });
    ok("of a question answered when asked once more it says that too", JSON.stringify(d) === run.before
      && run.result.answers[0].reason === "replaced" && run.result.answers[0].again === true
      && run.result.answers.slice(1).every(a => a.reason === "replaced" && !a.again), JSON.stringify(run.result.answers));
  }
  {
    const s = service();
    const run = await ran(s, { onStep: (step, d) => { if(step.outcome === "answered" && step.question.asset_id === "one") {
      d.assets = d.assets.filter(a => a.id !== "one"); } } });
    ok("an instrument removed during the run gets nothing, the rest is taken", run.result.answers[0].result.gone === true
      && !run.d.prices.one && asset(run.d, "two").price === 22 && run.result.changed && opens(s, run.d));
  }

  // -------------------------------------------------------------- no key, and lists made by hand
  {
    const s = service();
    const run = await ran(s, { d: wallet(s.WalletFile, { key: "" }) });
    ok("without a key no price is asked, the rates are", s.sent.map(r => r.name).join() === "rates" && !run.waits.length
      && run.result.requests === 0 && run.result.answers.map(gave).join(" ") === "one:no_key two:no_key au:no_key rates:taken"
      && run.d.settings.fx.USD === 1.2, run.result.answers.map(gave).join(" "));
  }
  {
    const s = service();
    const run = await ran(s, { list: [{ asset_id: "one", skip: "complete" }, { asset_id: "two", kind: "daily", symbol: "A&apikey=x" },
      { kind: "rates", currencies: ["my savings"], since: "2026-03-02" }] });
    ok("what may not be sent does not go out, and is told so", !s.sent.length && !run.result.changed
      && run.result.answers.map(a => a.reason).join() === "skipped,unsent,unsent"
      && run.steps.map(x => x.outcome).join() === "skipped,unsent,unsent", run.result.answers.map(a => a.reason).join());
  }

  done();
})().catch((e) => { console.log(e); process.exit(1); });
