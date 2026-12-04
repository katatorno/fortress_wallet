// .tests/gaps.test.cjs
//
// What a wallet lacks of prices and exchange rates as of a day (PriceHistory.gaps): the
// entries counted, the questions which would bring them and what the price window shows
// beside both, by what is stored and by what the wallet remembers as asked about, on
// chosen cases and on random wallets held to a count made day by day. What a run's
// answers leave remembered (PriceHistory.takeAll), and the life of a wallet asked day
// after day: after full answers nothing is left to ask. And the arithmetic of days it
// stands on (Dates.addDays, Dates.countDays).
//
// In detail, what it holds: What a wallet lacks as of a day, by what is stored and remembered, the questions which would
// bring it and what the price window shows of both, on chosen cases and on random wallets held to a count made day by
// day, and the category which goes first (its questions and entries ahead of the others, each part in its order, the
// rates last, the totals as they were); what a run's answers leave remembered, and one period made of two; what a
// service does not have is asked about once, and full answers leave nothing to ask.
// Run: tonka test fortress_wallet   (or: node .tests/gaps.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { Dates, PriceHistory, WalletFile } = loadCore();

const { ok, done } = require("./check.cjs");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- days, counted one by one
const DAY = 86400000;
/** `fn` of a text and a number, each worked out once: the random checks walk the same days over and over. */
function once(fn) {
  const known = new Map();
  return (day, n = 1) => {
    const key = `${day} ${n}`;
    if(!known.has(key)) known.set(key, fn(day, n));
    return known.get(key);
  };
}
const next = once((day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10));
const weekdayOf = once((day) => new Date(`${day}T00:00:00Z`).getUTCDay());
const workday = (day) => weekdayOf(day) >= 1 && weekdayOf(day) <= 5;
/** Every day from `from` to `to`, both among them, which passes. */
function between(from, to, pass = workday) {
  const days = [];
  for(let day = from; day <= to; day = next(day)) if(pass(day)) days.push(day);
  return days;
}

/**
 * A wallet of instruments held: `shares` by id → price symbol, `metals` by ticker.
 * Without `from` it has no transaction, so its period begins a year back. `asked` by id
 * and `fx_asked` are what it remembers as asked about.
 */
function wallet({ shares = {}, metals = [], prices = {}, fx = {}, fx_history = {}, from = null, asked = {},
  fx_asked = null } = {}) {
  const asset = (id, more) => ({ id, name: `name of ${id}`, bucket: "b", category: "equities", currency: "EUR",
    opening_quantity: 1, price: 5, price_asked: structuredClone(asked[id] || {}), ...more });
  return WalletFile.normalize({
    version: WalletFile.FORMAT, settings: { fx }, buckets: { b: { category: "equities", target_pct_in_category: 100 } },
    assets: [...Object.entries(shares).map(([id, price_symbol]) => asset(id, { price_symbol })),
      ...metals.map(ticker => asset(ticker.toLowerCase(), { category: "metals", ticker }))],
    transactions: from ? [{ id: "t", date: from, asset_id: "x", type: "buy", quantity: 1 }] : [],
    prices, fx_history, fx_asked: structuredClone(fx_asked),
  });
}
const closes = (...days) => Object.fromEntries(days.map(day => [day, [null, 10]]));
const opened = (...days) => Object.fromEntries(days.map(day => [day, [9, 10]]));
const friday = (day) => weekdayOf(day) === 5;
/** The close of every Friday from `from` to `to`, as the weekly series leaves them. */
const weeks = (from, to) => closes(...between(from, to, friday));
/** What is missing of an instrument or of the rates, as "daily/older". */
const lacks = (found, id) => {
  const m = found.missing.find(x => id === "rates" ? x.kind === "rates" : x.asset_id === id);
  return m ? `${m.daily}/${m.older}` : "-";
};
/** The list in words: whose, what, from when. */
const words = (found) => found.list.map(q => `${q.asset_id || q.kind}:${q.skip || (q.asset_id ? `${q.kind}@${q.since}` : q.since)}`)
  .join(" ");

// ---------------------------------------------------------------- the arithmetic of days
ok("a day is added across months, years and a leap day", Dates.addDays("2028-02-28", 1) === "2028-02-29"
  && Dates.addDays("2026-12-31", 1) === "2027-01-01" && Dates.addDays("2026-03-01", -1) === "2026-02-28"
  && Dates.addDays("0099-12-31", 1) === "0100-01-01" && Dates.addDays("2026-01-05", 0) === "2026-01-05");
ok("the weekdays of a span are counted, both ends among them", Dates.countDays("2026-03-02", "2026-03-08", [1, 2, 3, 4, 5]) === 5
  && Dates.countDays("2026-03-06", "2026-03-06", [5]) === 1 && Dates.countDays("2026-03-07", "2026-03-06", [0, 1, 2, 3, 4, 5, 6]) === 0
  && Dates.countDays("0001-01-01", "0001-01-07", [0, 1, 2, 3, 4, 5, 6]) === 7);
{
  const wrong = [];
  let seed = 3;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for(let i = 0; i < 300; i++) {
    const from = next("2025-01-01", rnd(800)), to = next(from, rnd(60) - 5), days = [0, 1, 2, 3, 4, 5, 6].filter(() => rnd(2));
    const want = between(from, to, (d) => days.includes(weekdayOf(d))).length;
    if(Dates.countDays(from, to, days) !== want || Dates.addDays(from, rnd(60)) <= next(from, -1)) wrong.push(`${from} ${to} ${days}`);
  }
  ok("as a count made day by day finds them", !wrong.length, wrong.slice(0, 5).join(" | "));
}

// ---------------------------------------------------------------- an instrument asked by its symbol
{
  // today is Saturday 28.11.2026, so the last session is the 27th
  const d = wallet({ shares: { one: "ONE" }, prices: { one: { ...opened(...between("2026-11-02", "2026-11-25")),
    ...closes("2026-11-26") } }, from: "2026-11-02" });
  const found = PriceHistory.gaps(d, "2026-11-28");
  ok("openings to the 25th, a close alone on the 26th: three entries are missing, and no older history",
    lacks(found, "one") === "3/0", lacks(found, "one"));
  ok("asked by the daily series from the first missing day", words(found) === "one:daily@2026-11-26" && found.requests === 1,
    words(found));
}
{
  const d = wallet({ shares: { one: "ONE" }, from: "2026-03-02" });
  const before = JSON.stringify(d);
  const found = PriceHistory.gaps(d, "2026-03-11");
  ok("nothing stored, a wallet younger than the daily series reaches: openings and closes of its weekdays",
    lacks(found, "one") === "14/0" && words(found) === "one:daily@2026-03-02", `${lacks(found, "one")} ${words(found)}`);
  ok("counting changes nothing", JSON.stringify(d) === before);
}
{
  // the last session is Tuesday 10.03.2026; the 100 weekdays ending with it begin on 22.10.2025
  const old = (prices = {}) => PriceHistory.gaps(wallet({ shares: { one: "ONE" }, prices, from: "2025-01-06" }), "2026-03-11");
  ok("a wallet older than that: 100 days of the daily series, and a close for each Friday before them",
    lacks(old(), "one") === "200/41" && words(old()) === "one:weekly@2025-01-06 one:daily@2025-10-22", words(old()));
  const imported = old({ one: closes("2025-03-14", "2025-12-01", "2026-03-06", "2026-03-07") });
  ok("points without openings, as an import brings, say nothing of how far the daily series was had; the week of one has a price",
    lacks(imported, "one") === "198/40" && words(imported) === words(old()), `${lacks(imported, "one")} ${words(imported)}`);
  const stale = old({ one: { ...weeks("2025-01-06", "2025-05-30"), ...opened("2025-06-02") } });
  ok("a last opening older than the series reaches: the weeks after it, then the whole series",
    lacks(stale, "one") === "200/19" && words(stale) === "one:weekly@2025-06-03 one:daily@2025-10-22",
    `${lacks(stale, "one")} ${words(stale)}`);
  const edge = old({ one: { ...weeks("2025-01-06", "2025-10-10"), ...opened("2025-10-17") } });
  ok("with no Friday left before the series, only the series is asked", lacks(edge, "one") === "200/0"
    && words(edge) === "one:daily@2025-10-22", words(edge));
  const lone = old({ one: opened("2025-06-02") });
  ok("an opening long ago says nothing of the weeks before it: all but its own lack, asked from the period's first day",
    lacks(lone, "one") === "200/40" && words(lone) === "one:weekly@2025-01-06 one:daily@2025-10-22",
    `${lacks(lone, "one")} ${words(lone)}`);
}

// ---------------------------------------------------------------- the older history, by the week
{
  // as above: from Monday 06.01.2025, with 41 Fridays before the daily series, the last of them 17.10.2025
  const found = (...stored) => PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2025-01-06",
    prices: { one: Object.assign({}, ...stored) } }), "2026-03-11");
  const told = (f) => `${f.missing[0].older} ${f.missing[0].olderFrom} | ${words(f)}`;
  const nothing = (f) => f.missing[0].older === 0 && f.missing[0].olderFrom === null && !words(f).includes("weekly");
  const lacks41 = (f, older, since) => f.missing[0].older === older && f.missing[0].olderFrom === since
    && f.list[0].kind === "weekly" && f.list[0].since === since;
  const all = between("2025-01-06", "2025-10-21", friday);
  /** The Fridays' closes but those named. */
  const but = (...gone) => closes(...all.filter(day => !gone.includes(day)));

  const none = found();
  ok("nothing stored: every week before the series lacks, asked from the period's first day", all.length === 41
    && lacks41(none, 41, "2025-01-06"), told(none));
  const weekly = found(weeks("2025-01-06", "2026-03-10"));
  ok("the closes of every week, without an opening: no older history lacks, and the daily question stays",
    nothing(weekly) && words(weekly) === "one:daily@2025-10-22"
    && weekly.missing[0].daily === 200 - between("2025-10-22", "2026-03-10", friday).length, told(weekly));
  const daily = found(opened(...between("2025-10-22", "2026-03-10")));
  ok("the daily series stored with nothing before it: the weeks before it lack, asked from the period's first day",
    lacks41(daily, 41, "2025-01-06") && words(daily) === "one:weekly@2025-01-06", told(daily));
  ok("a week without a price lacks, between two with one too", lacks41(found(but("2025-05-09")), 1, "2025-05-03"),
    told(found(but("2025-05-09"))));
  const apart = found(but("2025-05-09", "2025-05-23", "2025-08-01"));
  ok("each of several such weeks lacks, asked from before the first of them", lacks41(apart, 3, "2025-05-03"), told(apart));
  const two = found(but("2025-05-09", "2025-05-16"));
  ok("two such weeks in a row lack, asked from the day after the last stored before them", lacks41(two, 2, "2025-05-03"), told(two));
  const asked = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2025-01-06",
    prices: { one: but("2025-02-07", "2025-05-09", "2025-05-16") },
    asked: { one: { weekly: ["2025-01-06", "2025-02-07"] } } }), "2026-03-11");
  ok("the question begins at the first week lacking, not at a week asked about before it", lacks41(asked, 2, "2025-05-03"),
    told(asked));
  const monday = found(weeks("2025-01-06", "2025-04-25"), closes("2025-04-28 17:30"), weeks("2025-06-02", "2025-10-17"));
  ok("any day of a week, written with a time too, gives it a price: the question begins the day after it",
    lacks41(monday, 4, "2025-04-29"), told(monday));
  for(const [name, on] of [["Monday", -4], ["Saturday", 1], ["Sunday", 2]]) {
    const f = found(closes(...all.map(day => next(day, on))));
    ok(`a price of each week's ${name} leaves no week lacking`, nothing(f), told(f));
  }
  const sundays = found(closes(...all.map(day => next(day, -5))));
  ok("a price of the Sunday before a week is the week before's", sundays.missing[0].older === 1
    && sundays.missing[0].olderFrom === "2025-10-13", told(sundays));
  ok("a price of the week before the period says nothing of the first", lacks41(found(closes("2025-01-03"), but(all[0])), 1,
    "2025-01-06") && lacks41(found(but(all[0])), 1, "2025-01-06"), told(found(closes("2025-01-03"), but(all[0]))));
  const end = found(but(all.at(-1)), opened("2025-10-24"));
  ok("nor one of the week the daily series begins in of the last", lacks41(end, 1, "2025-10-11")
    && lacks41(found(but(all.at(-1))), 1, "2025-10-11"), `${told(end)} ${told(found(but(all.at(-1))))}`);
  const young = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2025-10-11", prices: {} }), "2026-03-11");
  const older = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2025-10-17", prices: {} }), "2026-03-11");
  const weekend = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2025-10-18", prices: {} }), "2026-03-11");
  ok("a week counts when its Friday is in the period, which may begin on it, and before the series",
    young.missing[0].older === 1 && older.missing[0].older === 1 && weekend.missing[0].older === 0,
    [young, older, weekend].map(f => f.missing[0].older).join());
  const ancient = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "0001-01-01" }), "2026-03-11");
  ok("a period from long ago is counted too", ancient.missing[0].older === between("2025-01-06", "2025-10-21", friday).length
    + Dates.countDays("0001-01-01", "2025-01-05", [5]) && ancient.missing[0].olderFrom === "0001-01-01", told(ancient));

  // ---------------------------------------------------------- after an answer
  const d = wallet({ shares: { one: "ONE" }, from: "2025-01-06" });
  /** Takes the weekly question's answer: a close for every Friday asked for, but those gone. */
  const answer = (into, ...gone) => {
    const question = PriceHistory.gaps(into, "2026-03-11").list.find(q => q.kind === "weekly");
    PriceHistory.takeAll(into, [{ question, rows: between(question.since, "2026-03-10", friday)
      .filter(day => !gone.includes(day)).map(day => [day, null, "10"]) }]);
    return PriceHistory.gaps(into, "2026-03-11");
  };
  const holiday = structuredClone(d);
  const after = answer(holiday, "2025-05-09");
  ok("after an answer without one week, no older history is asked again", nothing(after), told(after));
  const twice = structuredClone(d);
  const still = answer(twice, "2025-05-09", "2025-05-16");
  ok("nor after one without two in a row: what was asked about is remembered", nothing(still) && !twice.prices.one["2025-05-09"]
    && same(twice.assets[0].price_asked, { weekly: ["2025-01-06", "2026-03-10"] }), `${told(still)} ${JSON.stringify(twice.assets[0])}`);
  twice.assets[0].price_asked = {}; // as a file of the version before: only what is stored counts
  const had = answer(twice);
  ok("and the answer to that question leaves nothing older", nothing(had) && twice.prices.one["2025-05-09"], told(had));
}
{
  const held = (days, more = {}) => wallet({ shares: { one: "ONE" }, prices: { one: opened(...days) }, from: "2026-03-02", ...more });
  const but4 = ["2026-03-02", "2026-03-03", "2026-03-05", "2026-03-06", "2026-03-09", "2026-03-10"];
  const hole = PriceHistory.gaps(held(but4), "2026-03-11");
  ok("a day inside the series without a price lacks, asked from the day after the last stored before it",
    lacks(hole, "one") === "2/0" && words(hole) === "one:daily@2026-03-04", words(hole));
  const holiday = PriceHistory.gaps(held(but4, { asked: { one: { daily: ["2026-03-02", "2026-03-10"] } } }), "2026-03-11");
  ok("asked about and answered, it is no gap: a day without a session", lacks(holiday, "one") === "0/0"
    && words(holiday) === "one:complete" && holiday.requests === 0, words(holiday));
  const last = PriceHistory.gaps(held(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-09"]),
    "2026-03-11");
  ok("the last session, neither stored nor asked about, lacks", lacks(last, "one") === "2/0"
    && words(last) === "one:daily@2026-03-10", words(last));
  const timed = PriceHistory.gaps(held(["2026-03-10 17:30"], { from: "2026-03-10" }), "2026-03-11");
  ok("a day stored with a time counts as that day", lacks(timed, "one") === "0/0", words(timed));
  const closed = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2026-03-06",
    prices: { one: { ...closes("2026-03-09", "2026-03-09T12:00", "2026-03-10 09:00", "2026-03-08"), ...opened("2026-03-05") } } }),
  "2026-03-11");
  ok("a day stored without an opening, however often, lacks the opening alone", lacks(closed, "one") === "4/0", lacks(closed, "one"));
  const ahead = PriceHistory.gaps(held(["2026-04-01"]), "2026-03-11");
  ok("an opening of a later day says nothing of the days before it", lacks(ahead, "one") === "14/0"
    && words(ahead) === "one:daily@2026-03-02", words(ahead));
}

// ---------------------------------------------------------------- the day it is counted against
{
  const d = wallet({ metals: ["XAU"], prices: { xau: closes("2026-03-02") }, from: "2026-03-02" });
  const count = (today) => lacks(PriceHistory.gaps(d, today), "xau");
  ok("on a Monday, a Saturday and a Sunday the last session is the Friday before",
    count("2026-03-09") === "4/0" && count("2026-03-07") === "4/0" && count("2026-03-08") === "4/0",
    ["09", "07", "08"].map(x => count(`2026-03-${x}`)).join());
  ok("in the week it is the day before today", count("2026-03-11") === "6/0" && count("2026-03-06") === "3/0",
    `${count("2026-03-11")} ${count("2026-03-06")}`);
}

// ---------------------------------------------------------------- metals
{
  const none = PriceHistory.gaps(wallet({ metals: ["XAU"], from: "2026-03-07" }), "2026-03-11");
  ok("a metal without a stored day lacks each weekday of the period, asked from the first of them",
    lacks(none, "xau") === "2/0" && words(none) === "xau:metal@2026-03-09" && none.list[0].symbol === "GOLD", words(none));
  const any = PriceHistory.gaps(wallet({ metals: ["XAG"], prices: { xag: opened("2026-03-04") }, from: "2026-03-04" }),
    "2026-03-11");
  ok("a day with a price, whatever it holds, lacks nothing: the others after it do, asked from the day after it",
    lacks(any, "xag") === "4/0" && words(any) === "xag:metal@2026-03-05" && any.list[0].symbol === "SILVER", words(any));
  const holes = PriceHistory.gaps(wallet({ metals: ["XAG"], prices: { xag: closes("2026-03-04", "2026-03-09") },
    from: "2026-03-02" }), "2026-03-11");
  ok("those before it lack too, and those between two stored days", lacks(holes, "xag") === "5/0"
    && words(holes) === "xag:metal@2026-03-02", `${lacks(holes, "xag")} ${words(holes)}`);
  const long = PriceHistory.gaps(wallet({ metals: ["XAU"], from: "2025-01-06" }), "2026-03-11");
  ok("however old, a metal has one series and one question", long.list.length === 1
    && lacks(long, "xau") === `${between("2025-01-06", "2026-03-10").length}/0`, lacks(long, "xau"));
}

// ---------------------------------------------------------------- the rates
{
  const rates = (fx_history, more = {}) => PriceHistory.gaps(wallet({ fx: { USD: 1.1, PLN: 4.3 }, fx_history, from: "2026-03-02",
    ...more }), "2026-03-11");
  const day = { USD: 1.1, PLN: 4.3 };
  ok("without a history the rates lack each weekday of the period", lacks(rates({}), "rates") === "7/0"
    && words(rates({})) === "rates:2026-03-02" && rates({}).requests === 0, words(rates({})));
  const had = rates({ "2026-03-05": day }, { from: "2026-03-05" });
  ok("with a day stored, the weekdays without rates lack", lacks(had, "rates") === "3/0" && words(had) === "rates:2026-03-06",
    words(had));
  const friday = rates({ "2026-03-06": day }, { from: "2026-03-06" });
  ok("asked from the day after it, a weekend's too", lacks(friday, "rates") === "2/0" && words(friday) === "rates:2026-03-07",
    words(friday));
  const short = rates({ "2026-03-05": day, "2026-03-09": { USD: 1.1 } }, { from: "2026-03-05" });
  ok("a day lacking a currency lacks, asked from the day after the last with any rate before it", lacks(short, "rates") === "3/0"
    && words(short) === "rates:2026-03-06", words(short));
  const lone = rates({ "2026-03-05": { USD: 1.1 }, "2026-03-06": {} }, { from: "2026-03-05" });
  ok("a day with one rate of two has something stored, one with none has not", words(lone) === "rates:2026-03-05"
    && words(rates({ "2026-03-05": day, "2026-03-06": {} }, { from: "2026-03-05" })) === "rates:2026-03-06", words(lone));
  const split = rates({ "2026-03-10": { USD: 1.1 }, "2026-03-10T12:00": { PLN: 4.3 } }, { from: "2026-03-10" });
  ok("a day written twice, with a time too, holds what both hold", words(split) === "rates:complete", words(split));
  const full = rates({ "2026-03-10": day }, { from: "2026-03-10" });
  ok("up to the last session nothing is missing, and the rates are listed so", lacks(full, "rates") === "0/0"
    && same(full.list, [{ kind: "rates", skip: "complete" }]), JSON.stringify(full.list));
  const euro = rates({ "2026-03-10": day }, { fx: { EUR: 1, USD: 1.1, PLN: 4.3, "my savings": 2 }, from: "2026-03-10" });
  ok("no day holds a rate of the euro, so none is waited for", words(euro) === "rates:complete", words(euro));
  const asked = rates({}, { fx: { EUR: 1, USD: 1.1, "my savings": 2 } });
  ok("the question carries the codes, as the tool's does", same(asked.list.at(-1),
    { kind: "rates", currencies: ["EUR", "USD"], since: "2026-03-02", until: "2026-03-10" }), JSON.stringify(asked.list));
  const nothing = [{}, { EUR: 1 }, { "my savings": 2, usd: 1 }].map(fx => PriceHistory.gaps(wallet({ fx }), "2026-03-11"));
  ok("a wallet without a code but the euro's has no rates to lack", nothing.every(f => !f.list.length && !f.missing.length),
    JSON.stringify(nothing));
}

// ---------------------------------------------------------------- what is remembered as asked about
{
  // from Monday 02.03.2026 to the last session, Tuesday the 10th: seven weekdays
  const found = (asked, fx_asked = null, more = {}) => PriceHistory.gaps(wallet({ shares: { one: "ONE" }, metals: ["XAU"],
    fx: { USD: 1.1 }, from: "2026-03-02", asked, fx_asked, ...more }), "2026-03-11");
  /** All three remembered from one day to another. */
  const over = (from, to, more) => found({ one: { daily: [from, to] }, xau: { metal: [from, to] } },
    { from, to, currencies: ["USD"] }, more);
  const counts = (f) => ["one", "xau", "rates"].map(id => lacks(f, id)).join(" ");
  const nothing = counts(found({}));
  ok("nothing stored and nothing remembered: every day lacks", nothing === "14/0 7/0 7/0", nothing);
  const all = over("2026-03-02", "2026-03-10");
  ok("a period remembered over days with nothing stored: none of them lacks, in any series", all.entries === 0
    && all.list.every(q => q.skip === "complete"), words(all));
  const inner = over("2026-03-04", "2026-03-06");
  ok("the days before a remembered period and after it lack, asked from the first of them", counts(inner) === "8/0 4/0 4/0"
    && words(inner) === "one:daily@2026-03-02 xau:metal@2026-03-02 rates:2026-03-02", `${counts(inner)} ${words(inner)}`);
  const stored = ["2026-03-02", "2026-03-03"];
  const back = over("2026-03-02", "2026-03-06", { prices: { one: opened(...stored), xau: closes(...stored) },
    fx_history: Object.fromEntries(stored.map(day => [day, { USD: 1.1 }])) });
  ok("asked from the day after the last stored before the first day lacking, over the remembered days between",
    counts(back) === "4/0 2/0 2/0" && words(back) === "one:daily@2026-03-04 xau:metal@2026-03-04 rates:2026-03-04",
    `${counts(back)} ${words(back)}`);
  const long = found({}, null, { prices: { one: opened("2026-02-20"), xau: closes("2026-02-20") },
    fx_history: { "2026-02-20": { USD: 1.1 } } });
  ok("and no day before the period's first, whatever is stored before it", words(long)
    === "one:daily@2026-03-02 xau:metal@2026-03-02 rates:2026-03-02", words(long));
  const span = ["2026-03-02", "2026-03-10"];
  const others = found({ one: { weekly: span, metal: span }, xau: { daily: span, weekly: span } });
  ok("each kind of question has a period of its own: another's covers nothing", counts(others) === nothing, counts(others));
  const fewer = found({}, { from: span[0], to: span[1], currencies: ["USD"] }, { fx: { USD: 1.1, PLN: 4 } });
  const more = found({}, { from: span[0], to: span[1], currencies: ["GBP", "PLN", "USD"] }, { fx: { USD: 1.1, PLN: 4 } });
  ok("the rates' period counts when it was asked for every currency asked about now, and for more",
    lacks(fewer, "rates") === "7/0" && lacks(more, "rates") === "0/0", `${lacks(fewer, "rates")} ${lacks(more, "rates")}`);

  // the 41 weeks from 06.01.2025 to the daily series, as above
  const weekly = (period, from = "2025-01-06") => PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from,
    asked: { one: { weekly: period } } }), "2026-03-11").missing[0];
  for(const [what, period, older] of [
    ["from a Monday to a Friday holds the weeks of both", ["2025-02-03", "2025-03-07"], 36],
    ["so does one from the weekend before to the weekend after", ["2025-02-01", "2025-03-09"], 36],
    ["from a Tuesday does not hold that week", ["2025-02-04", "2025-03-07"], 37],
    ["to a Thursday does not hold that week", ["2025-02-03", "2025-03-06"], 37]]) {
    ok(`a remembered period ${what}`, weekly(period).older === older, `${weekly(period).older}`);
  }
  const first = ["2025-01-09", "2026-03-10"]; // from a Thursday
  ok("the first week is held by a period which begins on the first day of the wallet's, or before it",
    weekly(first, "2025-01-09").older === 0 && weekly(first, "2025-01-10").older === 0, `${weekly(first, "2025-01-09").older}`);
  const moved = weekly(first, "2025-01-07");
  ok("the first day moved back within that week: the week lacks again, asked from the new first day", moved.older === 1
    && moved.olderFrom === "2025-01-07", `${moved.older} ${moved.olderFrom}`);
}

// ---------------------------------------------------------------- the list
{
  const d = wallet({ shares: { one: "ONE.DEX", hand: "", odd: "SWX:ODD", sold: "SOLD", two: "TWO" }, metals: ["XAU"],
    fx: { USD: 1.1 }, prices: { two: { ...weeks("2025-01-06", "2025-10-17"), ...opened(...between("2025-10-22", "2026-03-10")) } },
    from: "2025-01-06" });
  d.assets.find(a => a.id === "sold").opening_quantity = 0;
  const found = PriceHistory.gaps(d, "2026-03-11");
  ok("every instrument held is listed in the file's order, the rates last, each with its questions or why it has none",
    words(found) === "one:weekly@2025-01-06 one:daily@2025-10-22 hand:none odd:symbol two:complete xau:metal@2025-01-06 "
      + "rates:2025-01-06", words(found));
  /** A question of the tool's list with the last session, which the tool's have not. */
  const written = (q) => ({ ...q, until: "2026-03-10" });
  ok("a question is written as the tool's list writes it, and carries the last session", same(found.list[0],
    written(PriceHistory.questions(d, "2025-01-06")[0])) && same(found.list.find(q => q.asset_id === "xau"),
    written(PriceHistory.questions(d, "2025-01-06").find(q => q.asset_id === "xau")))
    && same(found.list[2], { asset_id: "hand", name: "name of hand", skip: "none" }), JSON.stringify(found.list));
  ok("the missing entries are told for those asked about, in the list's order", same(found.missing.map(m => m.asset_id || m.kind),
    ["one", "two", "xau", "rates"]) && same(found.missing[1], { asset_id: "two", name: "name of two", symbol: "TWO",
    daily: 0, dailyFrom: null, older: 0, olderFrom: null, requests: 0 }), JSON.stringify(found.missing));
  ok("the questions of the price service are counted, the rates' not", found.requests === 3, found.requests);
}

// ---------------------------------------------------------------- the category which goes first
{
  const d = wallet({ shares: { one: "ONE.DEX", hand: "", two: "TWO" }, metals: ["XAU", "XAG"], fx: { USD: 1.1 },
    prices: { two: { ...weeks("2025-01-06", "2025-10-17"), ...opened(...between("2025-10-22", "2026-03-10")) } }, from: "2025-01-06" });
  const was = PriceHistory.gaps(d, "2026-03-11");
  const ofShares = "one:weekly@2025-01-06 one:daily@2025-10-22 hand:none two:complete";
  const ofMetals = "xau:metal@2025-01-06 xag:metal@2025-01-06";
  ok("with no category to go first, as with null, the list and what is missing are as they were",
    words(was) === `${ofShares} ${ofMetals} rates:2025-01-06` && same(PriceHistory.gaps(d, "2026-03-11", null), was)
    && same(was.missing.map(m => m.asset_id || m.kind), ["one", "two", "xau", "xag", "rates"]), words(was));
  const metals = PriceHistory.gaps(d, "2026-03-11", "metals");
  ok("with a category, the questions of its instruments stand first, each part in the order it had, the rates last",
    words(metals) === `${ofMetals} ${ofShares} rates:2025-01-06`, words(metals));
  ok("and the entries of what is missing go the same way", same(metals.missing.map(m => m.asset_id || m.kind), ["xau", "xag", "one", "two", "rates"]),
    metals.missing.map(m => m.asset_id || m.kind).join(" "));
  const sorted = (items) => items.map(x => JSON.stringify(x)).sort();
  ok("nothing else of the result changes: the same questions, the same entries, the same totals",
    same(sorted(metals.list), sorted(was.list)) && same(sorted(metals.missing), sorted(was.missing))
    && same([metals.entries, metals.requests, metals.seconds], [was.entries, was.requests, was.seconds]), JSON.stringify(metals));
  ok("the category which already stands first changes nothing, nor does one no instrument held is of",
    same(PriceHistory.gaps(d, "2026-03-11", "equities"), was) && same(PriceHistory.gaps(d, "2026-03-11", "bonds"), was));
  const bare = structuredClone(d);
  bare.assets.find(a => a.id === "xau").ticker = "";
  ok("an instrument of the category with no question to ask stands first with the others, with its reason",
    words(PriceHistory.gaps(bare, "2026-03-11", "metals")) === `xau:none xag:metal@2025-01-06 ${ofShares} rates:2025-01-06`,
    words(PriceHistory.gaps(bare, "2026-03-11", "metals")));
  const before = JSON.stringify(d);
  PriceHistory.gaps(d, "2026-03-11", "metals");
  ok("counting with a category changes nothing of the wallet", JSON.stringify(d) === before);
}

// ---------------------------------------------------------------- what the price window shows
{
  /** Of an entry of `missing`, what stands beside its counts. */
  const beside = (m) => [m.asset_id || m.kind, m.symbol ?? "-", m.dailyFrom ?? "-", m.olderFrom ?? "-", m.requests ?? "-"].join(" ");
  const lacking = PriceHistory.gaps(wallet({ shares: { one: "ONE.DEX", two: "TWO" }, metals: ["XAU"], fx: { USD: 1.1 },
    prices: { two: { ...weeks("2025-01-06", "2025-10-17"), ...opened(...between("2025-10-22", "2026-03-10")) } },
    from: "2025-01-06" }), "2026-03-11");
  ok("each entry names the symbol it is asked under, the first day of each part which lacks something, and its questions",
    same(lacking.missing.map(beside), ["one ONE.DEX 2025-10-22 2025-01-06 2", "two TWO - - 0", "xau GOLD 2025-01-06 - 1",
      "rates - 2025-01-06 - -"]), lacking.missing.map(beside).join(" | "));
  ok("with the entries of all, the rates' among them, and the questions of the price service", lacking.entries === 200 + 41 + 307 + 307
    && lacking.requests === 3, `${lacking.entries} ${lacking.requests}`);
  ok("a run takes about the pauses of 13 s between the price questions, and a second a question",
    lacking.seconds === 2 * 13 + 4 && PriceHistory.PAUSE_SECONDS === 13, lacking.seconds);
  const full = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, prices: { one: opened("2026-03-10") }, fx: { USD: 1.1 },
    fx_history: { "2026-03-10": { USD: 1.1 } }, from: "2026-03-10" }), "2026-03-11");
  ok("with nothing lacking there is nothing to ask, and no time to take", full.entries === 0 && full.requests === 0
    && full.seconds === 0 && same(full.missing.map(beside), ["one ONE - - 0", "rates - - - -"]), JSON.stringify(full));
  const rates = PriceHistory.gaps(wallet({ fx: { USD: 1.1 }, from: "2026-03-07" }), "2026-03-11");
  ok("the rates alone take a second, and lack from their first weekday, though asked from the day before",
    rates.seconds === 1 && rates.missing[0].dailyFrom === "2026-03-09" && rates.list[0].since === "2026-03-07", JSON.stringify(rates));
  const example = WalletFile.parse(readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
  const shown = PriceHistory.gaps(example, "2026-11-28");
  const year = between("2025-11-28", "2026-11-27").length;
  ok("the example has symbols of none but its metals, asked by their tickers: they and the rates lack a year",
    same(shown.missing.map(m => `${m.symbol || m.kind}:${m.daily}:${m.dailyFrom}`),
      [`SILVER:${year}:2025-11-28`, `GOLD:${year}:2025-11-28`, `rates:${year}:2025-11-28`]) && shown.requests === 2
    && shown.entries === 3 * year && shown.list.filter(q => q.skip === "none").length === 10, JSON.stringify(shown.missing));
}

// ---------------------------------------------------------------- what a run leaves remembered
{
  /** Rows as the price service gives them: openings and closes of the days given. */
  const rows = (...days) => days.map(day => [day, "9", "10"]);
  /** A question of an instrument's series, as a list carries it, up to Tuesday 10.03.2026. */
  const asks = (id, kind, since, until = "2026-03-10") =>
    ({ asset_id: id, kind, symbol: kind === "metal" ? "GOLD" : id.toUpperCase(), since, until });
  const held = (more = {}) => wallet({ shares: { one: "ONE" }, metals: ["XAU"], fx: { USD: 1.1, PLN: 4 }, from: "2026-03-02", ...more });
  /** The answers of a run taken into a copy of a wallet: what it remembers then, and whether it changed. */
  function took(d, ...answers) {
    const into = structuredClone(d);
    const { changed } = PriceHistory.takeAll(into, answers);
    const [one, xau] = into.assets.map(a => a.price_asked);
    return { d: into, changed, one, xau, fx: into.fx_asked, opens: !WalletFile.check(into).length };
  }
  const silent = (d, t) => !t.changed && same(t.d, d);

  const full = took(held(), { question: asks("one", "daily", "2026-03-02"), rows: rows("2026-03-03") });
  ok("an answer with a row of the period is remembered: from the question's first day to its last session",
    same(full.one, { daily: ["2026-03-02", "2026-03-10"] }) && same(full.xau, {}) && full.fx === null && full.changed && full.opens,
    JSON.stringify(full.one));
  const closing = took(held(), { question: asks("one", "daily", "2026-03-02"), rows: rows("2026-03-10") });
  ok("so is one whose only row is of the last session itself", same(closing.one, { daily: ["2026-03-02", "2026-03-10"] }),
    JSON.stringify(closing.one));
  for(const [id, kind] of [["one", "daily"], ["xau", "metal"]]) {
    // asked on Wednesday the 11th: the answer has a row of that day too, whose session has not closed
    const t = took(held(), { question: asks(id, kind, "2026-03-02"), rows: rows("2026-03-10", "2026-03-11") });
    const period = t.d.assets.find(a => a.id === id).price_asked[kind];
    const next = PriceHistory.gaps(t.d, "2026-03-12").list.find(q => q.asset_id === id);
    ok(`${kind}: with a row of a day after the last session, the period remembered ends on that session`,
      same(period, ["2026-03-02", "2026-03-10"]), JSON.stringify(period));
    ok(`${kind}: and the next weekday that day is asked about`, next.kind === kind && next.since === "2026-03-11"
      && next.until === "2026-03-11", JSON.stringify(next));
  }
  const before = held();
  const early = took(before, { question: asks("one", "daily", "2026-03-06"), rows: rows("2026-03-04", "2026-03-05") });
  ok("so is one whose only rows lie before the period asked for: the wallet is another", early.changed && early.opens
    && same(early.one, { daily: ["2026-03-06", "2026-03-10"] }), JSON.stringify(early.one));
  ok("and nothing else of it: no price is taken and no history rebuilt", same(early.d, { ...before, assets: early.d.assets })
    && same(early.d.assets, before.assets.map((a, i) => i ? a : { ...a, price_asked: early.one })), JSON.stringify(early.d.history));
  const metal = took(held(), { question: asks("xau", "metal", "2026-03-06"), rows: [["2026-03-05", null, "3000"]] });
  ok("a metal's answer the same way, which gives it its symbol as before", same(metal.xau, { metal: ["2026-03-06", "2026-03-10"] })
    && metal.d.assets[1].price_symbol === "GOLD" && !metal.d.prices.xau && metal.changed, JSON.stringify(metal.d.assets[1]));
  for(const [what, given] of [["with rows of after the last session alone", rows("2026-03-11")], ["with no row", []],
    ["with bad rows alone", [["2026-03-03", "9", "0"], ["soon", null, 1], ["2026-03-04", "x", "10"]]]]) {
    const d = held();
    const t = took(d, { question: asks("one", "daily", "2026-03-02"), rows: given },
      { question: asks("xau", "metal", "2026-03-02"), rows: given });
    ok(`an answer ${what} is not remembered, and leaves the wallet as it is`, silent(d, t), JSON.stringify([t.one, t.xau]));
  }
  {
    const paid = held();
    paid.transactions.push(...["2026-03-02", "2026-03-03", "2026-03-04"].map((date, i) =>
      ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" })));
    const at = (close) => ["2026-03-02", "2026-03-03", "2026-03-04"].map(day => [day, null, close]);
    const t = took(paid, { question: asks("one", "weekly", "2026-03-02"), rows: at("100") },
      { question: asks("one", "daily", "2026-03-02"), rows: at("150") },
      { question: asks("xau", "metal", "2026-03-02"), rows: at("3000") });
    ok("nor a series which is another instrument's, nor another series of that instrument", same(t.one, {})
      && same(t.xau, { metal: ["2026-03-02", "2026-03-10"] }), JSON.stringify([t.one, t.xau]));
    const d = held();
    const gone = took(d, { question: asks("sold", "daily", "2026-03-02"), rows: rows("2026-03-03") });
    ok("nor a question of an instrument the wallet does not have", silent(d, gone), JSON.stringify(gone.d.assets));
  }
  /** A question of the rates as a list carries it. */
  const rates = (since, until = "2026-03-10") => ({ kind: "rates", currencies: ["EUR", "USD", "PLN"], since, until });
  const weekend = took(held(), { question: rates("2026-03-07"), rates: { "2026-03-06": { USD: 1.2 } } });
  ok("a rates answer with a rate taken is remembered with the currencies asked about but the euro, one with no rate among them",
    same(weekend.fx, { from: "2026-03-07", to: "2026-03-10", currencies: ["USD", "PLN"] }) && weekend.changed && weekend.opens,
    JSON.stringify(weekend.fx));
  /** What is remembered after an answer with a rate of Monday the 9th and what is given of the days after the last session. */
  const upTo = (more) => took(held(), { question: rates("2026-03-02"), rates: { "2026-03-09": { USD: 1.2 }, ...more } });
  const ahead = upTo({ "2026-03-11": { USD: 1.2 }, "2026-03-12": { USD: 0 } });
  ok("a rates answer with a day after the last session is remembered up to the newest day it brought a rate for",
    same(ahead.fx, { from: "2026-03-02", to: "2026-03-11", currencies: ["USD", "PLN"] }) && ahead.opens, JSON.stringify(ahead.fx));
  const behind = upTo({ "2026-03-11": { USD: 0 } });
  ok("one which brought no rate of such a day is remembered up to the last session", same(behind.fx,
    { from: "2026-03-02", to: "2026-03-10", currencies: ["USD", "PLN"] }), JSON.stringify(behind.fx));
  for(const [what, given] of [["with no day", {}], ["with no rate to take", { "2026-03-06": { USD: 0, GBP: 2 } }]]) {
    const d = held();
    const t = took(d, { question: rates("2026-03-02"), rates: given });
    ok(`a rates answer ${what} is not remembered`, silent(d, t), JSON.stringify(t.fx));
  }
  for(const [what, question] of [["without a last session", { ...asks("one", "daily", "2026-03-02"), until: undefined }],
    ["whose days are in no order", asks("one", "daily", "2026-03-09", "2026-03-06")]]) {
    const t = took(held(), { question, rows: rows("2026-03-03", "2026-03-09") },
      { question: { ...rates("2026-03-09"), until: question.until && "2026-03-06" }, rates: { "2026-03-09": { USD: 1.2 } } });
    ok(`of a question ${what} there is no period to remember`, same(t.one, {}) && t.fx === null && t.opens, JSON.stringify([t.one, t.fx]));
  }

  // ---------------------------------------------------------- one period of two
  /** What is remembered of a series after a question from `since` on is answered, given what was and what is stored. */
  function joined(kind, had, stored, since, until = "2026-03-10") {
    if(kind === "rates") {
      const [from, to] = had;
      const history = Object.fromEntries(stored.map(day => [day, { USD: 1, PLN: 4 }]));
      return took(held({ fx_history: history, fx_asked: { from, to, currencies: ["USD", "PLN"] } }),
        { question: rates(since, until), rates: { "2026-03-10": { USD: 1.2 } } }).fx;
    }
    const id = kind === "metal" ? "xau" : "one";
    const d = held({ prices: { [id]: (kind === "daily" ? opened : closes)(...stored) }, asked: { [id]: { [kind]: had } } });
    return took(d, { question: asks(id, kind, since, until), rows: rows("2026-03-02") })[id === "one" ? "one" : "xau"][kind];
  }
  for(const kind of ["daily", "metal", "rates"]) {
    const of = (...args) => {
      const got = joined(kind, ...args);
      return kind === "rates" ? [got.from, got.to] : got;
    };
    const check = (name, got, want) => ok(`${kind}: ${name}`, same(got, want), `${JSON.stringify(got)} against ${JSON.stringify(want)}`);
    const had = ["2026-03-02", "2026-03-04"];
    const all = ["2026-03-02", "2026-03-03", "2026-03-04"];
    check("a question which follows the period remembered makes it one with its own", of(had, all, "2026-03-05"),
      ["2026-03-02", "2026-03-10"]);
    check("so does one which begins within it", of(had, all.slice(0, 2), "2026-03-03"), ["2026-03-02", "2026-03-10"]);
    check("and one which begins before it, though it has nothing stored", of(had, [], "2026-02-23"), ["2026-02-23", "2026-03-10"]);
    check("the end of a period which reaches beyond the question is kept", of(["2026-03-02", "2026-03-12"], all, "2026-03-03"),
      ["2026-03-02", "2026-03-12"]);
    check("a period which begins after the question's last session is replaced", of(["2026-03-11", "2026-03-13"], all, "2026-03-05"),
      ["2026-03-05", "2026-03-10"]);
    check("one which begins on that session is joined", of(["2026-03-10", "2026-03-13"], all, "2026-03-05"),
      ["2026-03-05", "2026-03-13"]);
    check("a question after a gap whose every day is stored joins them", of(had, [...all, "2026-03-05", "2026-03-06"], "2026-03-09"),
      ["2026-03-02", "2026-03-10"]);
    check("after a gap with a day which is not stored it replaces the period", of(had, [...all, "2026-03-06"], "2026-03-09"),
      ["2026-03-09", "2026-03-10"]);
    check("so does a gap whose last day alone is not stored", of(had, [...all, "2026-03-05"], "2026-03-09"),
      ["2026-03-09", "2026-03-10"]);
    check("a weekend between them is no day of a gap", of(["2026-03-02", "2026-03-06"],
      ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06"], "2026-03-09"), ["2026-03-02", "2026-03-10"]);
    check("a day at the period's end with nothing stored, which the question passes over, makes it replace the period",
      of(had, ["2026-03-02", "2026-03-03", "2026-03-05"], "2026-03-06"), ["2026-03-06", "2026-03-10"]);
    check("a question from that day on joins them", of(had, ["2026-03-02", "2026-03-03", "2026-03-05"], "2026-03-04"),
      ["2026-03-02", "2026-03-10"]);
    check("so it is with nothing stored in the period: passed over, it is replaced", of(had, ["2026-03-05"], "2026-03-06"),
      ["2026-03-06", "2026-03-10"]);
    check("asked about from its first day, it is joined", of(had, ["2026-03-05"], "2026-03-02"), ["2026-03-02", "2026-03-10"]);
    check("a weekend at its end, passed over, is no day of it", of(["2026-03-02", "2026-03-08"],
      ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06"], "2026-03-09"), ["2026-03-02", "2026-03-10"]);
  }
  ok("a price without an opening is nothing stored of the daily series, in a gap or at an end", same(
    took(held({ prices: { one: { ...opened("2026-03-02", "2026-03-03"), ...closes("2026-03-04") } },
      asked: { one: { daily: ["2026-03-02", "2026-03-03"] } } }),
    { question: asks("one", "daily", "2026-03-05"), rows: rows("2026-03-05") }).one.daily, ["2026-03-05", "2026-03-10"]));
  ok("a day with any rate is something stored at the end of the rates' period, but no day of a gap", same(
    [["2026-03-03", "2026-03-04"], ["2026-03-02", "2026-03-04"]].map(([to, since]) => took(held({ fx_asked: { from: "2026-03-02", to,
      currencies: ["USD", "PLN"] }, fx_history: { "2026-03-02": { USD: 1, PLN: 4 }, "2026-03-03": { USD: 1 } } }),
    { question: rates(since), rates: { "2026-03-10": { USD: 1.2 } } }).fx.from),
  ["2026-03-02", "2026-03-04"]));
  for(const [what, currencies, want] of [["a currency less than asked about now is replaced", ["USD"], "2026-03-05"],
    ["every currency asked about and more is joined", ["GBP", "PLN", "USD"], "2026-03-02"]]) {
    const t = took(held({ fx_history: { "2026-03-02": { USD: 1, PLN: 4 }, "2026-03-03": { USD: 1, PLN: 4 }, "2026-03-04": { USD: 1,
      PLN: 4 } }, fx_asked: { from: "2026-03-02", to: "2026-03-04", currencies } }),
    { question: rates("2026-03-05"), rates: { "2026-03-05": { USD: 1.2 } } });
    ok(`rates: a period of ${what}, with the question's currencies`, same(t.fx, { from: want, to: "2026-03-10",
      currencies: ["USD", "PLN"] }), JSON.stringify(t.fx));
  }
  {
    // weeks: the question follows 07.02.2025, a Friday; the Friday between it and 17.02 is the 14th
    const weekly = (stored, since) => took(held({ prices: { one: closes(...stored) }, from: "2025-01-06",
      asked: { one: { weekly: ["2025-01-06", "2025-02-07"] } } }),
    { question: asks("one", "weekly", since), rows: [["2025-03-07", null, "10"]] }).one.weekly;
    ok("weekly: a gap whose every week is stored joins the two", same(weekly(["2025-02-12"], "2025-02-17"),
      ["2025-01-06", "2026-03-10"]), JSON.stringify(weekly(["2025-02-12"], "2025-02-17")));
    ok("weekly: one with a week without a price replaces the period", same(weekly([], "2025-02-17"), ["2025-02-17", "2026-03-10"])
      && same(weekly([], "2025-02-15"), ["2025-02-15", "2026-03-10"]), JSON.stringify(weekly([], "2025-02-17")));
    ok("weekly: a week lies in the gap when its Friday does", same(weekly([], "2025-02-14"), ["2025-01-06", "2026-03-10"]),
      JSON.stringify(weekly([], "2025-02-14")));
    ok("weekly: the end of its period may hold nothing stored", same(weekly(["2025-02-12", "2025-02-19"], "2025-02-24"),
      ["2025-01-06", "2026-03-10"]), JSON.stringify(weekly(["2025-02-12", "2025-02-19"], "2025-02-24")));
    /** As `weekly`, with a period which ends on Thursday 06.02, before the Friday of its last week. */
    const thursday = (stored) => took(held({ prices: { one: closes(...stored) }, from: "2025-01-06",
      asked: { one: { weekly: ["2025-01-06", "2025-02-06"] } } }),
    { question: asks("one", "weekly", "2025-02-10"), rows: [["2025-03-07", null, "10"]] }).one.weekly;
    ok("weekly: the week whose Friday lies after the period's end is one of the gap", same(thursday([]),
      ["2025-02-10", "2026-03-10"]) && same(thursday(["2025-02-05"]), ["2025-01-06", "2026-03-10"]),
    JSON.stringify([thursday([]), thursday(["2025-02-05"])]));
    // the same run's daily answer brings a price of the week between: what is judged is the wallet before it
    const t = took(held({ from: "2025-01-06", asked: { one: { weekly: ["2025-01-06", "2025-02-07"] } } }),
      { question: asks("one", "daily", "2025-02-10"), rows: rows("2025-02-12") },
      { question: asks("one", "weekly", "2025-02-17"), rows: [["2025-03-07", null, "10"]] });
    ok("a gap is judged by what the wallet held before the run's answers", same(t.one.weekly, ["2025-02-17", "2026-03-10"])
      && t.d.prices.one["2025-02-12"], JSON.stringify(t.one));
  }
}

// ---------------------------------------------------------------- both services stood in for
/** The weekday before a day. */
function session(today) {
  let day = next(today, -1);
  while(!workday(day)) day = next(day, -1);
  return day;
}
const monday = (day) => next(day, -((weekdayOf(day) + 6) % 7));

/**
 * The answer a stand-in gives to a question when it has the sessions of the weekdays up
 * to `out` but the `closed` ones, a series' from the day `listed` names on: prices as
 * the price service gives them (a row a week, the last 100 days, or all), rates as the
 * rate service does, with the last day before the first one asked when that has none;
 * null for a currency it does not publish asked alone.
 */
function served(q, { out, closed = new Set(), listed = {} }) {
  const had = (from) => between(from, out, (day) => workday(day) && !closed.has(day));
  if(q.kind === "rates") {
    const known = q.currencies.filter(c => c === "USD" || c === "PLN");
    if(!known.length) return null;
    const days = had(next(q.since, -20));
    const first = days.filter(day => day <= q.since).at(-1);
    return { question: q, rates: Object.fromEntries(days.filter(day => day >= (first ?? q.since))
      .map(day => [day, Object.fromEntries(known.map(c => [c, 2]))])) };
  }
  let days = had(listed[q.asset_id] ?? (q.kind === "daily" ? next(out, -200) : next(q.since, -20)));
  if(q.kind === "weekly") days = days.filter((day, i) => i === days.length - 1 || monday(days[i + 1]) !== monday(day));
  if(q.kind === "daily") days = days.slice(-100);
  return { question: q, rows: days.map(day => [day, q.kind === "daily" ? "9" : null, "10"]) };
}

// ---------------------------------------------------------------- asked once, and not again
{
  const held = (more = {}) => wallet({ shares: { one: "ONE" }, metals: ["XAU"], fx: { USD: 1.1 }, from: "2025-06-02", ...more });
  /** A run on `today` with every question answered, and the list of the same day after it. */
  function run(d, today, service = {}) {
    const list = PriceHistory.gaps(d, today).list.filter(q => !q.skip);
    PriceHistory.takeAll(d, list.map(q => served(q, { out: session(today), ...service })).filter(Boolean));
    return PriceHistory.gaps(d, today);
  }
  const done = (found) => found.list.every(q => q.skip);
  /** Whether the next day's list asks about what has come since alone. */
  const onlyNew = (d) => words(PriceHistory.gaps(d, "2026-03-12"))
    === "one:daily@2026-03-11 xau:metal@2026-03-11 rates:2026-03-11";
  for(const [what, service] of [
    ["an instrument listed after the period began", { listed: { one: "2026-02-16" } }],
    ["two weeks in a row without a session", { closed: new Set(between("2025-08-04", "2025-08-15")) }],
    ["a first week of the period without a session", { closed: new Set(between("2025-06-02", "2025-06-06")) }]]) {
    const d = held();
    const after = run(d, "2026-03-11", service);
    ok(`${what}: asked about once, and then what is new alone`, done(after) && onlyNew(d), `${words(after)} | ${words(PriceHistory.gaps(d, "2026-03-12"))}`);
  }
  {
    const d = held({ prices: { one: weeks("2025-06-02", "2025-10-17") } });
    delete d.prices.one["2025-08-08"];
    const asked = words(PriceHistory.gaps(d, "2026-03-11"));
    const after = run(d, "2026-03-11");
    ok("a single week without a price between two with one is asked about, and had", asked.includes("one:weekly@2025-08-02")
      && d.prices.one["2025-08-08"] && done(after) && onlyNew(d), `${asked} | ${words(after)}`);
  }
  {
    // the last session, Tuesday the 10th, is not out
    const d = held();
    const after = run(d, "2026-03-11", { out: "2026-03-09" });
    ok("a last session the service has not: the list of the same day asks nothing", done(after) && !d.prices.one["2026-03-10"],
      words(after));
    const later = PriceHistory.gaps(d, "2026-03-12");
    ok("the next day it is asked about again, with the new one", words(later)
      === "one:daily@2026-03-10 xau:metal@2026-03-10 rates:2026-03-10", words(later));
    run(d, "2026-03-12");
    ok("and taken when it has come", d.prices.one["2026-03-10"] && d.prices.xau["2026-03-10"] && d.fx_history["2026-03-10"],
      JSON.stringify(Object.keys(d.prices.one).slice(-3)));
  }
  {
    // the last session, Tuesday the 10th, is a holiday, and Wednesday's rate is out when asked on Wednesday
    const d = held({ from: "2026-03-02" });
    const closed = new Set(["2026-03-10"]);
    /** A run on `today` with every question answered, the rates' with today's rate too. */
    const afternoon = (today) => {
      const list = PriceHistory.gaps(d, today).list.filter(q => !q.skip);
      PriceHistory.takeAll(d, list.map(q => served(q, { out: q.kind === "rates" ? today : session(today), closed })));
      return PriceHistory.gaps(d, today);
    };
    const rates = (today) => PriceHistory.gaps(d, today).list.find(q => q.kind === "rates");
    const after = afternoon("2026-03-11");
    ok("a last session without a rate, today's in the answer: after the run there is nothing to ask", done(after)
      && d.fx_history["2026-03-11"] && !d.fx_history["2026-03-10"], `${words(after)} ${JSON.stringify(d.fx_asked)}`);
    const thursday = rates("2026-03-12");
    ok("the next weekday there are no rates to ask about", thursday.skip === "complete", JSON.stringify(thursday));
    const friday = rates("2026-03-13");
    ok("a weekday later they are asked about from the day after that run's", friday.since === "2026-03-12", JSON.stringify(friday));
    const end = afternoon("2026-03-13");
    ok("answered, the two periods are one, nothing is left to ask and the day without a rate does not come back", done(end)
      && same([d.fx_asked.from, d.fx_asked.to], ["2026-03-02", "2026-03-13"]), `${words(end)} ${JSON.stringify(d.fx_asked)}`);
  }
  {
    const d = held({ from: "2026-03-02" });
    run(d, "2026-03-11");
    d.transactions[0].date = "2025-06-02";
    const back = PriceHistory.gaps(d, "2026-03-11");
    ok("a first day moved back: the metal, the rates and the daily series are asked about the days before the old one",
      words(back) === "one:weekly@2025-06-02 one:daily@2025-10-22 xau:metal@2025-06-02 rates:2025-06-02", words(back));
    ok("and nothing more once answered", done(run(d, "2026-03-11")), words(PriceHistory.gaps(d, "2026-03-11")));
  }
  {
    const d = held({ from: "2025-12-01" });
    run(d, "2025-12-10");
    d.transactions[0].date = "2026-03-02";
    run(d, "2026-03-11");
    const kept = JSON.stringify([d.assets[1].price_asked, d.fx_asked.from]);
    d.transactions[0].date = "2025-12-01";
    const back = PriceHistory.gaps(d, "2026-03-11");
    ok("a first day moved forward past days never asked about, then back: those are asked about",
      kept === JSON.stringify([{ metal: ["2026-03-02", "2026-03-10"] }, "2026-03-02"])
      && words(back).includes("xau:metal@2025-12-") && words(back).includes("rates:2025-12-") && done(run(d, "2026-03-11"))
      && d.prices.xau["2026-01-15"] && d.fx_history["2026-01-15"], `${kept} ${words(back)}`);
  }
  {
    // XXX is a currency the rate service does not publish
    const d = wallet({ fx: { USD: 1.1, XXX: 2 }, from: "2026-03-02" });
    const after = run(d, "2026-03-11");
    const later = words(PriceHistory.gaps(d, "2026-03-12"));
    ok("a currency the service does not publish is not looked for again, from the start", done(after) && later === "rates:2026-03-11",
      `${words(after)} | ${later}`);
    d.settings.fx.PLN = 4;
    ok("a new currency asks about the whole period", words(PriceHistory.gaps(d, "2026-03-11")) === "rates:2026-03-02",
      words(PriceHistory.gaps(d, "2026-03-11")));
    delete d.settings.fx.PLN;
    delete d.settings.fx.XXX;
    ok("one removed leaves the others as asked about", done(PriceHistory.gaps(d, "2026-03-11")), words(PriceHistory.gaps(d, "2026-03-11")));
    d.settings.fx.XXX = 2;
    ok("put back before the next question, it was asked about with them", done(PriceHistory.gaps(d, "2026-03-11")),
      words(PriceHistory.gaps(d, "2026-03-11")));
    delete d.settings.fx.XXX;
    run(d, "2026-03-12");
    d.settings.fx.XXX = 2;
    const again = words(PriceHistory.gaps(d, "2026-03-12"));
    ok("put back after a question without it, it asks about the whole period again", again === "rates:2026-03-02", again);
    delete d.settings.fx.XXX;
    d.settings.fx.PLN = 4;
    run(d, "2026-03-12");
    delete d.settings.fx.PLN;
    run(d, "2026-03-13");
    d.settings.fx.PLN = 4;
    const published = words(PriceHistory.gaps(d, "2026-03-13"));
    ok("so does one the service publishes, from the first day lacking it: the period without it does not count",
      published === "rates:2026-03-12", published);
  }
}

// ---------------------------------------------------------------- random wallets
let seed = 17;
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const pick = (list) => list[rnd(list.length)];

/**
 * A wallet with a stored past and a remembered one of its own kinds, and a day to count
 * against: one long gone, so that no row of it is a day yet to come to the clock.
 */
function random() {
  const today = next("2024-06-01", rnd(600));
  const from = rnd(4) ? next(today, -rnd(rnd(2) ? 600 : 120)) : null;
  const stored = (maker) => {
    const days = {};
    for(let n = rnd(6); n; n--) {
      const day = next(today, -rnd(rnd(3) ? 40 : 400) + 2);
      const length = rnd(2) ? 1 : 1 + rnd(30);
      for(let i = 0; i < length; i++) days[next(day, -i) + pick(["", "", "", " 10:00"])] = maker();
    }
    return days;
  };
  /** A price on some day of most weeks, over a long stretch, as the weekly series leaves them. */
  const weekly = (maker) => {
    const days = {};
    let day = monday(next(today, -rnd(700) - 20));
    for(let week = rnd(3) ? 1 + rnd(90) : 0; week > 0; week--, day = next(day, 7)) {
      const of = next(day, rnd(3) ? 4 : rnd(7));
      if(rnd(7) && of <= session(today)) days[of] = maker();
    }
    return days;
  };
  /** A remembered period: any two days around the wallet's past, often up to the last sessions. */
  const period = () => {
    const to = next(today, -rnd(rnd(3) ? 12 : 500) + (rnd(8) ? 0 : 5));
    return [next(to, -rnd(rnd(2) ? 700 : 30)), to];
  };
  const some = (kinds) => Object.fromEntries(kinds.filter(() => rnd(2)).map(kind => [kind, period()]));
  const kind = pick([() => [null, 10], () => [9, 10], () => pick([[null, 10], [9, 10]])]);
  const codes = ["USD", "PLN"].filter(() => rnd(3));
  const [first, last] = period();
  const d = wallet({
    shares: { one: "ONE", two: "TWO" }, metals: rnd(2) ? ["XAU", "XAG"] : [], from,
    prices: { one: { ...weekly(() => [null, 10]), ...stored(kind) },
      two: { ...weekly(() => [null, 10]), ...stored(pick([() => [null, 10], () => [9, 10], () => ["", 10]])) }, xau: stored(kind) },
    asked: { one: some(["weekly", "daily"]), two: some(["weekly", "daily", "metal"]), xau: some(["metal", "daily"]),
      xag: some(["metal"]) },
    fx: Object.fromEntries(codes.map(c => [c, 2])),
    // rates as the service dates them: of sessions which have closed
    fx_history: Object.fromEntries(Object.entries(stored(() => Object.fromEntries(["USD", "PLN"].filter(() => rnd(5))
      .map(c => [c, 2])))).filter(([key]) => workday(key.slice(0, 10)) && key.slice(0, 10) <= session(today))),
    fx_asked: rnd(2) ? { from: first, to: last, currencies: ["USD", "PLN", "GBP"].filter(() => rnd(4)) } : null,
  });
  return { d, today, codes };
}

/** The gaps as their rules say them, counted a unit at a time. */
function counted({ d, today, codes }) {
  const last = session(today);
  const window = [];
  for(let day = last; window.length < 100; day = next(day, -1)) if(workday(day)) window.unshift(day);
  const start = d.transactions[0]?.date.slice(0, 10) ?? Dates.addMonths(today, -12);
  const later = (a, b) => a > b ? a : b;
  const within = (day, period) => !!period && period[0] <= day && day <= period[1];
  const workdayFrom = (day) => { while(!workday(day)) day = next(day); return day; };
  // beside the gaps: the units not stored which are remembered, and the questions which begin after a stored day
  const out = { missing: [], list: [], beside: [], entries: 0, remembered: 0, after: 0 };
  /** The day a question asks from: after the last stored before the first unit lacking, no day before `from`. */
  const asksFrom = (days, before, from) => {
    const kept = days.filter(day => day < before).sort().at(-1);
    const since = later(from, kept ? next(kept) : from);
    out.after += since > from ? 1 : 0;
    return since;
  };
  /** The weekdays from `from` on which are neither stored nor remembered. */
  const lacking = (from, stored, period) => {
    const open = between(from, last).filter(day => !stored(day));
    out.remembered += open.filter(day => within(day, period)).length;
    return open.filter(day => !within(day, period));
  };
  for(const a of d.assets) {
    const days = Object.entries(d.prices[a.id] || {}).map(([day, p]) => [day.slice(0, 10), p[0] !== null && p[0] !== ""]);
    const priced = days.map(([day]) => day);
    const asked = (kind, since) => out.list.push(`${a.id}:${kind}@${since}`);
    if(a.category === "metals") {
      const lacked = lacking(start, (day) => priced.includes(day), a.price_asked.metal);
      const since = lacked.length ? workdayFrom(asksFrom(priced, lacked[0], start)) : null;
      out.missing.push(`${a.id}:${lacked.length}/0`);
      out.entries += lacked.length;
      out.beside.push(`${a.id} ${a.ticker === "XAU" ? "GOLD" : "SILVER"} ${since ?? "-"} - ${since ? 1 : 0}`);
      if(since) asked("metal", since); else out.list.push(`${a.id}:complete`);
      continue;
    }
    const opened = days.filter(([, open]) => open).map(([day]) => day);
    const recent = later(start, window[0]);
    const lacked = lacking(recent, (day) => opened.includes(day), a.price_asked.daily);
    const daily = lacked.reduce((n, day) => n + (priced.includes(day) ? 1 : 2), 0);
    const from = lacked.length ? workdayFrom(asksFrom(opened, lacked[0], recent)) : null;
    // a week is stored with a price on a day of it, Monday to Sunday, and asked about with its weekdays from the start on
    const stored = (f) => priced.some(x => x >= next(f, -4) && x <= next(f, 2));
    const had = a.price_asked.weekly;
    const unstored = between(start, next(window[0], -1), friday).filter(f => !stored(f));
    const weeksLacked = unstored.filter(f => !(had && had[0] <= later(next(f, -4), start) && f <= had[1]));
    out.remembered += unstored.length - weeksLacked.length;
    const older = weeksLacked.length;
    const since = older ? asksFrom(priced, next(weeksLacked[0], -4), start) : null;
    out.missing.push(`${a.id}:${daily}/${older}`);
    out.entries += daily + older;
    out.beside.push(`${a.id} ${a.price_symbol} ${from ?? "-"} ${since ?? "-"} ${!!older + !!daily}`);
    if(older) asked("weekly", since);
    if(daily) asked("daily", from);
    if(!older && !daily) out.list.push(`${a.id}:complete`);
  }
  if(codes.length) {
    const on = (day) => Object.entries(d.fx_history).filter(([key]) => key.slice(0, 10) === day).flatMap(([, of]) => Object.keys(of));
    const counts = d.fx_asked && codes.every(c => d.fx_asked.currencies.includes(c));
    const lacked = lacking(start, (day) => codes.every(c => on(day).includes(c)),
      counts ? [d.fx_asked.from, d.fx_asked.to] : null);
    const rated = Object.keys(d.fx_history).map(key => key.slice(0, 10)).filter(day => on(day).length);
    const since = lacked.length ? asksFrom(rated, lacked[0], start) : null;
    out.missing.push(`rates:${lacked.length}/0`);
    out.entries += lacked.length;
    out.beside.push(`rates - ${since ? workdayFrom(since) : "-"} - -`);
    out.list.push(since ? `rates:${since}` : "rates:complete");
  }
  return out;
}

/** A full answer to a question, as a service with a session every weekday up to `last` gives it. */
const answered = (q, last) => served(q, { out: last });

/** A full answer without one week of a weekly question, one between two which it brings; null when it has no such week. */
function short(q, last) {
  const full = answered(q, last);
  const inner = q.kind === "weekly" ? full.rows.filter(([day]) => friday(day) && day >= next(q.since, 7) && day <= next(last, -7)) : [];
  if(!inner.length) return null;
  const gone = pick(inner)[0];
  return { ...full, rows: full.rows.filter(([day]) => day !== gone) };
}

{
  const wrong = [], left = [], shown = [], holes = [], twice = [];
  const seen = { weekly: 0, daily: 0, metal: 0, rates: 0, complete: 0, remembered: 0, after: 0, short: 0 };
  for(let i = 0; i < 400; i++) {
    const one = random();
    const found = PriceHistory.gaps(one.d, one.today);
    const got = { missing: found.missing.map(m => `${m.asset_id || m.kind}:${m.daily}/${m.older}`), list: words(found).split(" ") };
    const want = counted(one);
    if(!same(got.missing, want.missing) || got.list.filter(Boolean).join() !== want.list.join()
      || found.requests !== want.list.filter(x => /:(weekly|daily|metal)@/.test(x)).length) {
      wrong.push(`${i} ${one.today}: ${JSON.stringify(got)} against ${JSON.stringify(want)}`);
    }
    const beside = found.missing.map(m => [m.asset_id || m.kind, m.symbol ?? "-", m.dailyFrom ?? "-", m.olderFrom ?? "-",
      m.requests ?? "-"].join(" "));
    const asked = found.list.filter(q => !q.skip);
    if(!same(beside, want.beside) || found.entries !== want.entries
      || found.seconds !== Math.max(found.requests - 1, 0) * 13 + asked.length
      || !asked.every(q => q.until === session(one.today))) shown.push(`${i} ${one.today}: ${beside} against ${want.beside}`);
    for(const q of found.list) seen[q.skip === "complete" ? "complete" : q.kind] += q.skip && q.skip !== "complete" ? 0 : 1;
    seen.remembered += want.remembered;
    seen.after += want.after;
    // a run on the wallet as a file of the version before brings it: with nothing remembered
    const bare = structuredClone(one.d);
    for(const a of bare.assets) a.price_asked = {};
    bare.fx_asked = null;
    const list = PriceHistory.gaps(bare, one.today).list.filter(q => !q.skip);
    const cut = list.map(q => short(q, session(one.today)));
    if(cut.some(Boolean)) {
      const gappy = structuredClone(bare);
      PriceHistory.takeAll(gappy, list.map((q, n) => cut[n] || answered(q, session(one.today))));
      const still = PriceHistory.gaps(gappy, one.today);
      if(still.requests || still.list.some(q => !q.skip)) holes.push(`${i} ${one.today}: ${words(still)}`);
      seen.short += cut.filter(Boolean).length;
    }
    PriceHistory.takeAll(bare, list.map(q => answered(q, session(one.today))));
    const after = PriceHistory.gaps(bare, one.today);
    if(after.requests || after.list.some(q => !q.skip) || after.missing.some(m => m.daily || m.older)
      || WalletFile.check(bare).length) left.push(`${i} ${one.today}: ${words(after)}`);
    // what a made-up memory holds may be given up for a question's own period, and then asked about once more
    for(let n = 0; n < 2; n++) {
      PriceHistory.takeAll(one.d, PriceHistory.gaps(one.d, one.today).list.filter(q => !q.skip)
        .map(q => answered(q, session(one.today))));
    }
    const then = PriceHistory.gaps(one.d, one.today);
    if(then.list.some(q => !q.skip) || WalletFile.check(one.d).length) twice.push(`${i} ${one.today}: ${words(then)}`);
  }
  ok("on random wallets and days the counts and the list are those of a count made day by day", !wrong.length
    && Object.values(seen).every(n => n > 20), `${JSON.stringify(seen)} ${wrong.slice(0, 2).join(" | ")}`);
  ok("after full answers to a list, the list of the same day has no question, and the wallet opens", !left.length,
    left.slice(0, 3).join(" | "));
  ok("with whatever was remembered before, a second list answered in full leaves none, and the wallet opens", !twice.length,
    twice.slice(0, 3).join(" | "));
  ok("so it is when each weekly answer lacks one week between two which it brings", !holes.length, holes.slice(0, 3).join(" | "));
  ok("so is what stands beside the counts, the totals and the last session of each question", !shown.length,
    shown.slice(0, 2).join(" | "));
}

// ---------------------------------------------------------------- the category which goes first, on random wallets
{
  const wrong = [];
  const seen = { wallets: 0, asked: 0, moved: 0, rates: 0 };
  for(let i = 0; i < 300; i++) {
    const one = random();
    const was = PriceHistory.gaps(one.d, one.today);
    seen.wallets++;
    if(!same(PriceHistory.gaps(one.d, one.today, null), was)) wrong.push(`${i}: with null the result is another`);
    for(const first of ["metals", "equities", "bonds"]) {
      const got = PriceHistory.gaps(one.d, one.today, first);
      const own = new Set(one.d.assets.filter(a => a.category === first).map(a => a.id));
      const lead = (items) => [...items.filter(x => own.has(x.asset_id)), ...items.filter(x => !own.has(x.asset_id))];
      seen.asked++;
      if(!same(lead(was.list), was.list)) seen.moved++;
      if(was.list.some(q => q.kind === "rates")) seen.rates++;
      const rest = (g) => ({ entries: g.entries, requests: g.requests, seconds: g.seconds });
      if(!same(got.list, lead(was.list)) || !same(got.missing, lead(was.missing))) wrong.push(`${i} ${first}: ${words(got)} against ${words(was)}`);
      if(!same(rest(got), rest(was))) wrong.push(`${i} ${first}: the totals changed`);
      if(was.list.some(q => q.kind === "rates") && got.list.at(-1).kind !== "rates") wrong.push(`${i} ${first}: the rates are not last`);
    }
  }
  ok("on random wallets a category goes first the way a count of its own says: its questions and entries first, each part in its order, the rates last, the totals as they were",
    !wrong.length && seen.moved > 100 && seen.rates > 300, `${JSON.stringify(seen)} ${wrong.slice(0, 2).join(" | ")}`);
}

done();
