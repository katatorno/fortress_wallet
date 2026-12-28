// .tests/gaps.test.cjs
//
// What a wallet lacks of prices and exchange rates as of a day (PriceHistory.gaps): the
// days counted, the questions which would bring them and what the price window shows
// beside both, by what is stored and by what the wallet remembers as asked about, on
// chosen cases and on random wallets held to a count made day by day. What a run's
// answers leave remembered (PriceHistory.takeAll), and the life of a wallet asked day
// after day: after full answers nothing is left to ask, days older than the service
// reaches included. And the arithmetic of days it stands on (Dates.addDays, Dates.countDays).
//
// In detail, what it holds: What a wallet lacks as of a day, by what is stored and remembered, the questions which would
// bring it (one for each instrument, the same for a paper and a metal) and what the price window shows of both, on chosen
// cases and on random wallets held to a count made day by day, and the order they are asked in (the category which goes
// first, then the one lacking from the earliest day, the rates last); what a run's answers leave remembered, and one
// period made of two; what a service does not have is asked about once, and full answers leave nothing to ask.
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
/** What is missing of an instrument or of the rates: the weekdays. */
const lacks = (found, id) => {
  const m = found.missing.find(x => id === "rates" ? x.kind === "rates" : x.asset_id === id);
  return m ? String(m.days) : "-";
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
  const d = wallet({ shares: { one: "ONE.US" }, prices: { one: { ...opened(...between("2026-11-02", "2026-11-25")),
    ...closes("2026-11-26") } }, from: "2026-11-02" });
  const found = PriceHistory.gaps(d, "2026-11-28");
  ok("openings to the 25th, a close alone on the 26th: two days are missing, the one with the close alone and the last session",
    lacks(found, "one") === "2", lacks(found, "one"));
  ok("asked by its one series from the first day missing", words(found) === "one:days@2026-11-26" && found.requests === 1 && found.days === 2,
    words(found));
}
{
  const d = wallet({ shares: { one: "ONE.US" }, from: "2026-03-02" });
  const before = JSON.stringify(d);
  const found = PriceHistory.gaps(d, "2026-03-11");
  ok("nothing stored, a wallet of a week and a half: each of its weekdays up to the last session lacks, once, whatever it lacks of it",
    lacks(found, "one") === "7" && words(found) === "one:days@2026-03-02", `${lacks(found, "one")} ${words(found)}`);
  ok("counting changes nothing", JSON.stringify(d) === before);
}
{
  // the last session is Tuesday 10.03.2026
  const total = between("2025-01-06", "2026-03-10").length;
  const old = (prices = {}) => PriceHistory.gaps(wallet({ shares: { one: "ONE.US" }, prices, from: "2025-01-06" }), "2026-03-11");
  ok("a wallet of more than a year: every weekday of it lacks, and one question asks them all, from its first day",
    lacks(old(), "one") === String(total) && words(old()) === "one:days@2025-01-06" && old().requests === 1, words(old()));
  const imported = old({ one: closes("2025-03-14", "2025-12-01", "2026-03-06", "2026-03-07") });
  ok("points without openings, as an import brings, say nothing: those days lack all the same, and the question is as before",
    lacks(imported, "one") === String(total) && words(imported) === words(old()), `${lacks(imported, "one")} ${words(imported)}`);
  const lone = old({ one: opened("2025-06-02") });
  ok("an opening long ago says nothing of the days before it: all but its own lack, asked from the period's first day",
    lacks(lone, "one") === String(total - 1) && words(lone) === "one:days@2025-01-06", `${lacks(lone, "one")} ${words(lone)}`);
  const edge = old({ one: opened(...between("2025-01-06", "2025-10-17")) });
  ok("openings to a Friday: the weekdays after it lack, asked from the Monday", lacks(edge, "one") === String(between("2025-10-20", "2026-03-10").length)
    && words(edge) === "one:days@2025-10-20", `${lacks(edge, "one")} ${words(edge)}`);
  const holes = old({ one: opened(...between("2025-01-06", "2026-03-10").filter(day => day !== "2025-05-09" && day !== "2025-08-12")) });
  ok("two days lacking inside a series are asked from the day after the last stored before the first of them",
    lacks(holes, "one") === "2" && words(holes) === "one:days@2025-05-09", `${lacks(holes, "one")} ${words(holes)}`);
}
{
  const held = (days, more = {}) => wallet({ shares: { one: "ONE.US" }, prices: { one: opened(...days) }, from: "2026-03-02", ...more });
  const but4 = ["2026-03-02", "2026-03-03", "2026-03-05", "2026-03-06", "2026-03-09", "2026-03-10"];
  const hole = PriceHistory.gaps(held(but4), "2026-03-11");
  ok("a day inside the series without a price lacks, asked from the day after the last stored before it",
    lacks(hole, "one") === "1" && words(hole) === "one:days@2026-03-04", words(hole));
  const holiday = PriceHistory.gaps(held(but4, { asked: { one: { days: ["2026-03-02", "2026-03-10"] } } }), "2026-03-11");
  ok("asked about and answered, it is no gap: a day without a session", lacks(holiday, "one") === "0"
    && words(holiday) === "one:complete" && holiday.requests === 0, words(holiday));
  const last = PriceHistory.gaps(held(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-09"]),
    "2026-03-11");
  ok("the last session, neither stored nor asked about, lacks", lacks(last, "one") === "1"
    && words(last) === "one:days@2026-03-10", words(last));
  const timed = PriceHistory.gaps(held(["2026-03-10 17:30"], { from: "2026-03-10" }), "2026-03-11");
  ok("a day stored with a time counts as that day", lacks(timed, "one") === "0", words(timed));
  const closed = PriceHistory.gaps(wallet({ shares: { one: "ONE.US" }, from: "2026-03-06",
    prices: { one: { ...closes("2026-03-09", "2026-03-09T12:00", "2026-03-10 09:00", "2026-03-08"), ...opened("2026-03-05") } } }),
  "2026-03-11");
  ok("a day stored without an opening, however often, lacks all the same, once", lacks(closed, "one") === "3", lacks(closed, "one"));
  const ahead = PriceHistory.gaps(held(["2026-04-01"]), "2026-03-11");
  ok("an opening of a later day says nothing of the days before it", lacks(ahead, "one") === "7"
    && words(ahead) === "one:days@2026-03-02", words(ahead));
  const weekend = PriceHistory.gaps(held(["2026-03-07", "2026-03-08"]), "2026-03-11");
  ok("a price of a day of a weekend is no weekday stored, but it is the day to ask from the day after", lacks(weekend, "one") === "7"
    && words(weekend) === "one:days@2026-03-02", words(weekend));
  const late = PriceHistory.gaps(held(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07"]), "2026-03-11");
  ok("a weekend's price is a stored day: the question begins after it, on the Monday", lacks(late, "one") === "2" && words(late) === "one:days@2026-03-09",
    words(late));
}

// ---------------------------------------------------------------- the day it is counted against
{
  const d = wallet({ metals: ["XAU"], prices: { xau: opened("2026-03-02") }, from: "2026-03-02" });
  const count = (today) => lacks(PriceHistory.gaps(d, today), "xau");
  ok("on a Monday, a Saturday and a Sunday the last session is the Friday before",
    count("2026-03-09") === "4" && count("2026-03-07") === "4" && count("2026-03-08") === "4",
    ["09", "07", "08"].map(x => count(`2026-03-${x}`)).join());
  ok("in the week it is the day before today", count("2026-03-11") === "6" && count("2026-03-06") === "3",
    `${count("2026-03-11")} ${count("2026-03-06")}`);
}

// ---------------------------------------------------------------- metals
{
  const none = PriceHistory.gaps(wallet({ metals: ["XAU"], from: "2026-03-07" }), "2026-03-11");
  ok("a metal is asked like any instrument, by its metal's symbol, flagged as a metal: without a stored day each weekday of the period lacks",
    lacks(none, "xau") === "2" && words(none) === "xau:days@2026-03-09" && none.list[0].symbol === "XAUUSD.FOREX" && none.list[0].metal === true
    && none.missing[0].symbol === "XAUUSD.FOREX", words(none));
  const any = PriceHistory.gaps(wallet({ metals: ["XAG"], prices: { xag: opened("2026-03-04") }, from: "2026-03-04" }),
    "2026-03-11");
  ok("a day with a price which has an opening lacks nothing: the others after it do, asked from the day after it",
    lacks(any, "xag") === "4" && words(any) === "xag:days@2026-03-05" && any.list[0].symbol === "XAGUSD.FOREX", words(any));
  const holes = PriceHistory.gaps(wallet({ metals: ["XAG"], prices: { xag: opened("2026-03-04", "2026-03-09") },
    from: "2026-03-02" }), "2026-03-11");
  ok("those before it lack too, and those between two stored days", lacks(holes, "xag") === "5"
    && words(holes) === "xag:days@2026-03-02", `${lacks(holes, "xag")} ${words(holes)}`);
  const long = PriceHistory.gaps(wallet({ metals: ["XAU"], from: "2025-01-06" }), "2026-03-11");
  ok("however old, a metal has one series and one question", long.list.length === 1
    && lacks(long, "xau") === String(between("2025-01-06", "2026-03-10").length), lacks(long, "xau"));
  ok("a metal whose price came with no opening lacks it, as a paper does", lacks(PriceHistory.gaps(wallet({ metals: ["XAU"], prices: { xau: closes("2026-03-09", "2026-03-10") },
    from: "2026-03-09" }), "2026-03-11"), "xau") === "2");
}

// ---------------------------------------------------------------- the rates
{
  const rates = (fx_history, more = {}) => PriceHistory.gaps(wallet({ fx: { USD: 1.1, PLN: 4.3 }, fx_history, from: "2026-03-02",
    ...more }), "2026-03-11");
  const day = { USD: 1.1, PLN: 4.3 };
  ok("without a history the rates lack each weekday of the period", lacks(rates({}), "rates") === "7"
    && words(rates({})) === "rates:2026-03-02" && rates({}).requests === 0, words(rates({})));
  const had = rates({ "2026-03-05": day }, { from: "2026-03-05" });
  ok("with a day stored, the weekdays without rates lack", lacks(had, "rates") === "3" && words(had) === "rates:2026-03-06",
    words(had));
  const friday = rates({ "2026-03-06": day }, { from: "2026-03-06" });
  ok("asked from the day after it, a weekend's too", lacks(friday, "rates") === "2" && words(friday) === "rates:2026-03-07",
    words(friday));
  const short = rates({ "2026-03-05": day, "2026-03-09": { USD: 1.1 } }, { from: "2026-03-05" });
  ok("a day lacking a currency lacks, asked from the day after the last with any rate before it", lacks(short, "rates") === "3"
    && words(short) === "rates:2026-03-06", words(short));
  const lone = rates({ "2026-03-05": { USD: 1.1 }, "2026-03-06": {} }, { from: "2026-03-05" });
  ok("a day with one rate of two has something stored, one with none has not", words(lone) === "rates:2026-03-05"
    && words(rates({ "2026-03-05": day, "2026-03-06": {} }, { from: "2026-03-05" })) === "rates:2026-03-06", words(lone));
  const split = rates({ "2026-03-10": { USD: 1.1 }, "2026-03-10T12:00": { PLN: 4.3 } }, { from: "2026-03-10" });
  ok("a day written twice, with a time too, holds what both hold", words(split) === "rates:complete", words(split));
  const full = rates({ "2026-03-10": day }, { from: "2026-03-10" });
  ok("up to the last session nothing is missing, and the rates are listed so", lacks(full, "rates") === "0"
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
  const found = (asked, fx_asked = null, more = {}) => PriceHistory.gaps(wallet({ shares: { one: "ONE.US" }, metals: ["XAU"],
    fx: { USD: 1.1 }, from: "2026-03-02", asked, fx_asked, ...more }), "2026-03-11");
  /** All three remembered from one day to another. */
  const over = (from, to, more) => found({ one: { days: [from, to] }, xau: { days: [from, to] } },
    { from, to, currencies: ["USD"] }, more);
  const counts = (f) => ["one", "xau", "rates"].map(id => lacks(f, id)).join(" ");
  const nothing = counts(found({}));
  ok("nothing stored and nothing remembered: every day lacks", nothing === "7 7 7", nothing);
  const all = over("2026-03-02", "2026-03-10");
  ok("a period remembered over days with nothing stored: none of them lacks, in any series", all.days === 0
    && all.list.every(q => q.skip === "complete"), words(all));
  const inner = over("2026-03-04", "2026-03-06");
  ok("the days before a remembered period and after it lack, asked from the first of them", counts(inner) === "4 4 4"
    && words(inner) === "one:days@2026-03-02 xau:days@2026-03-02 rates:2026-03-02", `${counts(inner)} ${words(inner)}`);
  const stored = ["2026-03-02", "2026-03-03"];
  const back = over("2026-03-02", "2026-03-06", { prices: { one: opened(...stored), xau: opened(...stored) },
    fx_history: Object.fromEntries(stored.map(day => [day, { USD: 1.1 }])) });
  ok("asked from the day after the last stored before the first day lacking, over the remembered days between",
    counts(back) === "2 2 2" && words(back) === "one:days@2026-03-04 xau:days@2026-03-04 rates:2026-03-04",
    `${counts(back)} ${words(back)}`);
  const long = found({}, null, { prices: { one: opened("2026-02-20"), xau: opened("2026-02-20") },
    fx_history: { "2026-02-20": { USD: 1.1 } } });
  ok("and no day before the period's first, whatever is stored before it", words(long)
    === "one:days@2026-03-02 xau:days@2026-03-02 rates:2026-03-02", words(long));
  const span = ["2026-03-02", "2026-03-10"];
  const others = found({ xau: { days: span } });
  ok("a period remembered of one instrument covers nothing of another's", counts(others) === "7 0 7", counts(others));
  const fewer = found({}, { from: span[0], to: span[1], currencies: ["USD"] }, { fx: { USD: 1.1, PLN: 4 } });
  const more = found({}, { from: span[0], to: span[1], currencies: ["GBP", "PLN", "USD"] }, { fx: { USD: 1.1, PLN: 4 } });
  ok("the rates' period counts when it was asked for every currency asked about now, and for more",
    lacks(fewer, "rates") === "7" && lacks(more, "rates") === "0", `${lacks(fewer, "rates")} ${lacks(more, "rates")}`);
  const moved = found({ one: { days: ["2026-03-04", "2026-03-10"] } }, null, { from: "2026-03-03" });
  ok("the first day moved back before the period remembered: the day before it lacks again, asked from the new first day",
    lacks(moved, "one") === "1" && words(moved).startsWith("one:days@2026-03-03"), `${lacks(moved, "one")} ${words(moved)}`);
}

// ---------------------------------------------------------------- the list
{
  const d = wallet({ shares: { one: "ONE.XETRA", hand: "", odd: "SWX:ODD", sold: "SOLD.US", two: "TWO.US" }, metals: ["XAU"],
    fx: { USD: 1.1 }, prices: { two: opened(...between("2025-01-06", "2026-03-10")) }, from: "2025-01-06" });
  d.assets.find(a => a.id === "sold").opening_quantity = 0;
  const found = PriceHistory.gaps(d, "2026-03-11");
  ok("every instrument held is listed, those lacking something first, the one lacking from the earliest day ahead, the others in the file's order, the rates last, each with its question or why it has none",
    words(found) === "one:days@2025-01-06 xau:days@2025-01-06 hand:none odd:symbol two:complete rates:2025-01-06", words(found));
  /** A question of the tool's list with the last session, which the tool's have not. */
  const written = (q) => ({ ...q, until: "2026-03-10" });
  ok("a question is written as the tool's list writes it, and carries the last session", same(found.list[0],
    written(PriceHistory.questions(d, "2025-01-06")[0])) && same(found.list.find(q => q.asset_id === "xau"),
    written(PriceHistory.questions(d, "2025-01-06").find(q => q.asset_id === "xau")))
    && same(found.list.find(q => q.asset_id === "hand"), { asset_id: "hand", name: "name of hand", skip: "none" }), JSON.stringify(found.list));
  ok("the missing entries are told for those asked about, in the same order", same(found.missing.map(m => m.asset_id || m.kind),
    ["one", "xau", "two", "rates"]) && same(found.missing.find(m => m.asset_id === "two"), { asset_id: "two", name: "name of two", symbol: "TWO.US",
    days: 0, from: null }), JSON.stringify(found.missing));
  ok("the questions of the price service are counted, the rates' not", found.requests === 2, found.requests);
}

// ---------------------------------------------------------------- the order they are asked in
{
  const total = between("2025-01-06", "2026-03-10").length;
  // the three instruments lack from three different days, in the file's order latest first
  const d = wallet({ shares: { late: "LATE.US", mid: "MID.US", early: "EARLY.US", done: "DONE.US" }, metals: ["XAU"],
    prices: { late: opened(...between("2025-01-06", "2026-03-03")), mid: opened(...between("2025-01-06", "2026-02-03")),
      early: opened(...between("2025-01-06", "2025-12-03")), done: opened(...between("2025-01-06", "2026-03-10")) }, from: "2025-01-06", fx: { USD: 1.1 } });
  const found = PriceHistory.gaps(d, "2026-03-11");
  ok("the one lacking from the earliest day is asked first, then the others by their first day, those lacking nothing after them, the rates last: the last ones are not those left out each day",
    words(found) === "xau:days@2025-01-06 early:days@2025-12-04 mid:days@2026-02-04 late:days@2026-03-04 done:complete rates:2025-01-06", words(found));
  ok("the missing entries go the same way", same(found.missing.map(m => m.asset_id || m.kind), ["xau", "early", "mid", "late", "done", "rates"]),
    found.missing.map(m => m.asset_id || m.kind).join());
  const alike = wallet({ shares: { b: "B.US", a: "A.US" }, from: "2026-03-02" });
  ok("those lacking from the same day keep the file's order", words(PriceHistory.gaps(alike, "2026-03-11")) === "b:days@2026-03-02 a:days@2026-03-02");
  const from = (day) => between(day, "2026-03-10").length;
  ok("the days lacking are counted the same in any order: each instrument's own and the rates'", found.days === total + from("2025-12-04") + from("2026-02-04") + from("2026-03-04") + total,
    String(found.days));
}

// ---------------------------------------------------------------- the category which goes first
{
  const total = between("2025-01-06", "2026-03-10").length;
  const d = wallet({ shares: { one: "ONE.XETRA", hand: "", two: "TWO.US" }, metals: ["XAU", "XAG"], fx: { USD: 1.1 },
    prices: { two: opened(...between("2025-01-06", "2026-03-10")) }, from: "2025-01-06" });
  const was = PriceHistory.gaps(d, "2026-03-11");
  const ofShares = "one:days@2025-01-06 hand:none two:complete";
  ok("with no category to go first, as with null, the list and what is missing are as they were",
    words(was) === "one:days@2025-01-06 xau:days@2025-01-06 xag:days@2025-01-06 hand:none two:complete rates:2025-01-06"
    && same(PriceHistory.gaps(d, "2026-03-11", null), was)
    && same(was.missing.map(m => m.asset_id || m.kind), ["one", "xau", "xag", "two", "rates"]), words(was));
  const metals = PriceHistory.gaps(d, "2026-03-11", "metals");
  ok("with a category, the questions of its instruments stand first, each part in its order (those lacking something first), the rates last",
    words(metals) === "xau:days@2025-01-06 xag:days@2025-01-06 one:days@2025-01-06 hand:none two:complete rates:2025-01-06", words(metals));
  ok("and the entries of what is missing go the same way", same(metals.missing.map(m => m.asset_id || m.kind), ["xau", "xag", "one", "two", "rates"]),
    metals.missing.map(m => m.asset_id || m.kind).join(" "));
  const sorted = (items) => items.map(x => JSON.stringify(x)).sort();
  ok("nothing else of the result changes: the same questions, the same entries, the same totals",
    same(sorted(metals.list), sorted(was.list)) && same(sorted(metals.missing), sorted(was.missing))
    && same([metals.days, metals.requests], [was.days, was.requests]) && was.days === 4 * total, JSON.stringify(metals));
  const shares = wallet({ shares: { one: "ONE.XETRA", hand: "", two: "TWO.US" }, fx: { USD: 1.1 }, from: "2025-01-06" });
  ok("a category no instrument held is of changes nothing, nor does the one all of them are of",
    same(PriceHistory.gaps(d, "2026-03-11", "bonds"), was) && same(PriceHistory.gaps(shares, "2026-03-11", "equities"), PriceHistory.gaps(shares, "2026-03-11")));
  ok("one which already stands first among the others is moved to the front of those lacking nothing too: its part is ordered as any is",
    words(PriceHistory.gaps(d, "2026-03-11", "equities")) === "one:days@2025-01-06 hand:none two:complete xau:days@2025-01-06 xag:days@2025-01-06 rates:2025-01-06");
  const bare = structuredClone(d);
  bare.assets.find(a => a.id === "xau").ticker = "";
  ok("an instrument of the category with no question to ask stands with those of its part which lack nothing, with its reason",
    words(PriceHistory.gaps(bare, "2026-03-11", "metals")) === `xag:days@2025-01-06 xau:none ${ofShares} rates:2025-01-06`,
    words(PriceHistory.gaps(bare, "2026-03-11", "metals")));
  const before = JSON.stringify(d);
  PriceHistory.gaps(d, "2026-03-11", "metals");
  ok("counting with a category changes nothing of the wallet", JSON.stringify(d) === before);
}

// ---------------------------------------------------------------- what the price window shows
{
  /** Of an entry of `missing`, what stands beside its count. */
  const beside = (m) => [m.asset_id || m.kind, m.symbol ?? "-", m.days, m.from ?? "-"].join(" ");
  const total = between("2025-01-06", "2026-03-10").length;
  const lacking = PriceHistory.gaps(wallet({ shares: { one: "ONE.XETRA", two: "TWO.US" }, metals: ["XAU"], fx: { USD: 1.1 },
    prices: { two: opened(...between("2025-01-06", "2026-03-10")) }, from: "2025-01-06" }), "2026-03-11");
  ok("each entry names the symbol it is asked under, the days it lacks and the first of them",
    same(lacking.missing.map(beside), [`one ONE.XETRA ${total} 2025-01-06`, `xau XAUUSD.FOREX ${total} 2025-01-06`, "two TWO.US 0 -", `rates - ${total} 2025-01-06`]),
    lacking.missing.map(beside).join(" | "));
  ok("with the days of all, the rates' among them, and the questions of the price service", lacking.days === 3 * total
    && lacking.requests === 2, `${lacking.days} ${lacking.requests}`);
  const full = PriceHistory.gaps(wallet({ shares: { one: "ONE.US" }, prices: { one: opened("2026-03-10") }, fx: { USD: 1.1 },
    fx_history: { "2026-03-10": { USD: 1.1 } }, from: "2026-03-10" }), "2026-03-11");
  ok("with nothing lacking there is nothing to ask", full.days === 0 && full.requests === 0
    && same(full.missing.map(beside), ["one ONE.US 0 -", "rates - 0 -"]), JSON.stringify(full));
  const rates = PriceHistory.gaps(wallet({ fx: { USD: 1.1 }, from: "2026-03-07" }), "2026-03-11");
  ok("the rates lack from their first weekday, though asked from the day before",
    rates.missing[0].from === "2026-03-09" && rates.list[0].since === "2026-03-07", JSON.stringify(rates));
  const example = WalletFile.parse(readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
  const shown = PriceHistory.gaps(example, "2026-11-28");
  const year = between("2025-11-28", "2026-11-27").length;
  ok("the example has symbols of none but its metals, asked by their metal's symbols: they and the rates lack a year",
    same(shown.missing.map(m => `${m.symbol || m.kind}:${m.days}:${m.from}`),
      [`XAGUSD.FOREX:${year}:2025-11-28`, `XAUUSD.FOREX:${year}:2025-11-28`, `rates:${year}:2025-11-28`]) && shown.requests === 2
    && shown.days === 3 * year && shown.list.filter(q => q.skip === "none").length === 10, JSON.stringify(shown.missing));
}

// ---------------------------------------------------------------- what a run leaves remembered
{
  /** Rows as the go-between gives them: openings and closes of the days given. */
  const rows = (...days) => days.map(day => [day, "9", "10"]);
  /** A question of an instrument's series, as a list carries it, up to Tuesday 10.03.2026. */
  const asks = (id, since, until = "2026-03-10") =>
    ({ asset_id: id, kind: "days", metal: id === "xau", symbol: id === "xau" ? "XAUUSD.FOREX" : `${id.toUpperCase()}.US`, since, until });
  const held = (more = {}) => wallet({ shares: { one: "ONE.US" }, metals: ["XAU"], fx: { USD: 1.1, PLN: 4 }, from: "2026-03-02", ...more });
  /** The answers of a run taken into a copy of a wallet: what it remembers then, and whether it changed. */
  function took(d, ...answers) {
    const into = structuredClone(d);
    const { changed } = PriceHistory.takeAll(into, answers);
    const [one, xau] = into.assets.map(a => a.price_asked);
    return { d: into, changed, one, xau, fx: into.fx_asked, opens: !WalletFile.check(into).length };
  }
  const silent = (d, t) => !t.changed && same(t.d, d);

  const full = took(held(), { question: asks("one", "2026-03-02"), rows: rows("2026-03-03") });
  ok("an answer with a row of the period is remembered: from the question's first day to its last session",
    same(full.one, { days: ["2026-03-02", "2026-03-10"] }) && same(full.xau, {}) && full.fx === null && full.changed && full.opens,
    JSON.stringify(full.one));
  const closing = took(held(), { question: asks("one", "2026-03-02"), rows: rows("2026-03-10") });
  ok("so is one whose only row is of the last session itself", same(closing.one, { days: ["2026-03-02", "2026-03-10"] }),
    JSON.stringify(closing.one));
  for(const id of ["one", "xau"]) {
    // asked on Wednesday the 11th: the answer has a row of that day too, whose session has not closed
    const t = took(held(), { question: asks(id, "2026-03-02"), rows: rows("2026-03-10", "2026-03-11") });
    const period = t.d.assets.find(a => a.id === id).price_asked.days;
    const next = PriceHistory.gaps(t.d, "2026-03-12").list.find(q => q.asset_id === id);
    ok(`${id}: with a row of a day after the last session, the period remembered ends on that session`,
      same(period, ["2026-03-02", "2026-03-10"]), JSON.stringify(period));
    ok(`${id}: and the next weekday that day is asked about`, next.kind === "days" && next.since === "2026-03-11"
      && next.until === "2026-03-11", JSON.stringify(next));
  }
  const before = held();
  const early = took(before, { question: asks("one", "2026-03-06"), rows: rows("2026-03-04", "2026-03-05") });
  ok("so is one whose only rows lie before the period asked for: the wallet is another", early.changed && early.opens
    && same(early.one, { days: ["2026-03-06", "2026-03-10"] }), JSON.stringify(early.one));
  ok("and nothing else of it: no price is taken and no history rebuilt", same(early.d, { ...before, assets: early.d.assets })
    && same(early.d.assets, before.assets.map((a, i) => i ? a : { ...a, price_asked: early.one })), JSON.stringify(early.d.history));
  const metal = took(held(), { question: asks("xau", "2026-03-06"), rows: [["2026-03-05", null, "3000"]] });
  ok("a metal's answer the same way, which gives it the symbol it was asked under", same(metal.xau, { days: ["2026-03-06", "2026-03-10"] })
    && metal.d.assets[1].price_symbol === "XAUUSD.FOREX" && !metal.d.prices.xau && metal.changed, JSON.stringify(metal.d.assets[1]));
  const weekendRows = took(held(), { question: asks("one", "2026-03-02"), rows: [["2026-03-07", "9", "10"], ["2026-03-08", "9", "10"]] });
  ok("rows of a weekend alone say nothing: they are no sound row of a weekday", silent(held(), weekendRows), JSON.stringify(weekendRows.one));
  for(const [what, given] of [["with rows of after the last session alone", rows("2026-03-11")], ["with no row", []],
    ["with bad rows alone", [["2026-03-03", "9", "0"], ["soon", null, 1], ["2026-03-04", "9", "x"]]]]) {
    const d = held();
    const t = took(d, { question: asks("one", "2026-03-02"), rows: given },
      { question: asks("xau", "2026-03-02"), rows: given });
    ok(`an answer ${what} is not remembered, and leaves the wallet as it is`, silent(d, t), JSON.stringify([t.one, t.xau]));
  }
  {
    const paid = held();
    paid.transactions.push(...["2026-03-02", "2026-03-03", "2026-03-04"].map((date, i) =>
      ({ id: `x${i}`, date, asset_id: "one", type: "buy", quantity: 1, price: 100, note: "XTB" })));
    const at = (close) => ["2026-03-02", "2026-03-03", "2026-03-04"].map(day => [day, null, close]);
    const t = took(paid, { question: asks("one", "2026-03-02"), rows: at("150") },
      { question: asks("xau", "2026-03-02"), rows: at("3000") });
    ok("nor a series which is another instrument's, though a metal's is never judged so", same(t.one, {})
      && same(t.xau, { days: ["2026-03-02", "2026-03-10"] }), JSON.stringify([t.one, t.xau]));
    const d = held();
    const gone = took(d, { question: asks("sold", "2026-03-02"), rows: rows("2026-03-03") });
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
  for(const [what, question] of [["without a last session", { ...asks("one", "2026-03-02"), until: undefined }],
    ["whose days are in no order", asks("one", "2026-03-09", "2026-03-06")]]) {
    const t = took(held(), { question, rows: rows("2026-03-03", "2026-03-09") },
      { question: { ...rates("2026-03-09"), until: question.until && "2026-03-06" }, rates: { "2026-03-09": { USD: 1.2 } } });
    ok(`of a question ${what} there is no period to remember`, same(t.one, {}) && t.fx === null && t.opens, JSON.stringify([t.one, t.fx]));
  }

  // ---------------------------------------------------------- one period of two
  /** What is remembered of a series after a question from `since` on is answered, given what was and what is stored. */
  function joined(id, had, stored, since, until = "2026-03-10") {
    if(id === "rates") {
      const [from, to] = had;
      const history = Object.fromEntries(stored.map(day => [day, { USD: 1, PLN: 4 }]));
      return took(held({ fx_history: history, fx_asked: { from, to, currencies: ["USD", "PLN"] } }),
        { question: rates(since, until), rates: { "2026-03-10": { USD: 1.2 } } }).fx;
    }
    const d = held({ prices: { [id]: opened(...stored) }, asked: { [id]: { days: had } } });
    return took(d, { question: asks(id, since, until), rows: rows("2026-03-02") })[id === "one" ? "one" : "xau"].days;
  }
  for(const id of ["one", "xau", "rates"]) {
    const of = (...args) => {
      const got = joined(id, ...args);
      return id === "rates" ? [got.from, got.to] : got;
    };
    const check = (name, got, want) => ok(`${id === "rates" ? "rates" : id === "xau" ? "a metal" : "a paper"}: ${name}`, same(got, want), `${JSON.stringify(got)} against ${JSON.stringify(want)}`);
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
  ok("a price without an opening is nothing stored of the series, in a gap or at an end", same(
    took(held({ prices: { one: { ...opened("2026-03-02", "2026-03-03"), ...closes("2026-03-04") } },
      asked: { one: { days: ["2026-03-02", "2026-03-03"] } } }),
    { question: asks("one", "2026-03-05"), rows: rows("2026-03-05") }).one.days, ["2026-03-05", "2026-03-10"]));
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
    // an answer which reaches back a year only: the days before it are remembered as asked, and do not return
    const t = took(held({ from: "2024-06-03" }), { question: asks("one", "2024-06-03"), rows: [["2025-03-10", "9", "10"], ["2025-03-11", "9", "10"]] });
    const found = PriceHistory.gaps(t.d, "2026-03-11").list.find(q => q.asset_id === "one");
    ok("an answer which has rows of the last year only is remembered from the question's first day: the older days are not asked again",
      same(t.one, { days: ["2024-06-03", "2026-03-10"] }) && found.skip === "complete", JSON.stringify([t.one, found]));
  }
}

// ---------------------------------------------------------------- the go-between and the rate service stood in for
/** The weekday before a day. */
function session(today) {
  let day = next(today, -1);
  while(!workday(day)) day = next(day, -1);
  return day;
}

/**
 * The answer a stand-in gives to a question when it has the sessions of the weekdays up
 * to `out` but the `closed` ones: prices as the go-between gives them (a row a weekday
 * from the question's first day on, but not before the day `listed` names for an instrument, nor
 * more than `reach` days before `out`: the last year, as the free key reaches), rates as the rate
 * service does, with the last day before the first one asked when that has none; null for
 * a currency it does not publish asked alone.
 */
function served(q, { out, closed = new Set(), listed = {}, reach = 365 }) {
  const had = (from) => between(from, out, (day) => workday(day) && !closed.has(day));
  if(q.kind === "rates") {
    const known = q.currencies.filter(c => c === "USD" || c === "PLN");
    if(!known.length) return null;
    const days = had(next(q.since, -20));
    const first = days.filter(day => day <= q.since).at(-1);
    return { question: q, rates: Object.fromEntries(days.filter(day => day >= (first ?? q.since))
      .map(day => [day, Object.fromEntries(known.map(c => [c, 2]))])) };
  }
  const from = [q.since, listed[q.asset_id] ?? q.since, next(out, -reach)].sort().at(-1);
  return { question: q, rows: had(from).map(day => [day, "9", "10"]) };
}

// ---------------------------------------------------------------- asked once, and not again
{
  const held = (more = {}) => wallet({ shares: { one: "ONE.US" }, metals: ["XAU"], fx: { USD: 1.1 }, from: "2025-06-02", ...more });
  /** A run on `today` with every question answered, and the list of the same day after it. */
  function run(d, today, service = {}) {
    const list = PriceHistory.gaps(d, today).list.filter(q => !q.skip);
    PriceHistory.takeAll(d, list.map(q => served(q, { out: session(today), ...service })).filter(Boolean));
    return PriceHistory.gaps(d, today);
  }
  const done = (found) => found.list.every(q => q.skip);
  /** Whether the next day's list asks about what has come since alone. */
  const onlyNew = (d) => words(PriceHistory.gaps(d, "2026-03-12"))
    === "one:days@2026-03-11 xau:days@2026-03-11 rates:2026-03-11";
  for(const [what, service] of [
    ["an instrument listed after the period began", { listed: { one: "2026-02-16" } }],
    ["two weeks in a row without a session", { closed: new Set(between("2025-08-04", "2025-08-15")) }],
    ["a first week of the period without a session", { closed: new Set(between("2025-06-02", "2025-06-06")) }],
    ["days older than the service reaches", { reach: 120 }]]) {
    const d = held();
    const after = run(d, "2026-03-11", service);
    ok(`${what}: asked about once, and then what is new alone`, done(after) && onlyNew(d), `${words(after)} | ${words(PriceHistory.gaps(d, "2026-03-12"))}`);
  }
  {
    const d = held({ from: "2024-06-03" });
    const asked = words(PriceHistory.gaps(d, "2026-03-11"));
    const after = run(d, "2026-03-11");
    ok("a wallet older than a year, the service reaching back a year: the days before it are asked about once, none of them comes back",
      asked.startsWith("one:days@2024-06-03 ") && done(after) && onlyNew(d) && !d.prices.one["2025-03-07"] && d.prices.one["2025-03-11"],
      `${asked} | ${words(after)}`);
  }
  {
    const d = held({ prices: { one: opened(...between("2025-06-02", "2026-03-10").filter(day => day !== "2025-08-08")) } });
    const asked = words(PriceHistory.gaps(d, "2026-03-11"));
    const after = run(d, "2026-03-11");
    ok("a single day without a price between two with one is asked about, and had", asked.includes("one:days@2025-08-08")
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
      === "one:days@2026-03-10 xau:days@2026-03-10 rates:2026-03-10", words(later));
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
    ok("a first day moved back: the paper, the metal and the rates are asked about the days before the old one",
      words(back) === "one:days@2025-06-02 xau:days@2025-06-02 rates:2025-06-02", words(back));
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
      kept === JSON.stringify([{ days: ["2026-03-02", "2026-03-10"] }, "2026-03-02"])
      && words(back).includes("xau:days@2025-12-") && words(back).includes("rates:2025-12-") && done(run(d, "2026-03-11"))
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
  /** A remembered period: any two days around the wallet's past, often up to the last sessions. */
  const period = () => {
    const to = next(today, -rnd(rnd(3) ? 12 : 500) + (rnd(8) ? 0 : 5));
    return [next(to, -rnd(rnd(2) ? 700 : 30)), to];
  };
  const some = () => rnd(2) ? { days: period() } : {};
  const kind = pick([() => [null, 10], () => [9, 10], () => pick([[null, 10], [9, 10]])]);
  const codes = ["USD", "PLN"].filter(() => rnd(3));
  const [first, last] = period();
  const d = wallet({
    shares: { one: "ONE.US", two: "TWO.US" }, metals: rnd(2) ? ["XAU", "XAG"] : [], from,
    prices: { one: stored(kind), two: stored(pick([() => [null, 10], () => [9, 10], () => ["", 10]])), xau: stored(kind) },
    asked: { one: some(), two: some(), xau: some(), xag: some() },
    fx: Object.fromEntries(codes.map(c => [c, 2])),
    // rates as the service dates them: of sessions which have closed
    fx_history: Object.fromEntries(Object.entries(stored(() => Object.fromEntries(["USD", "PLN"].filter(() => rnd(5))
      .map(c => [c, 2])))).filter(([key]) => workday(key.slice(0, 10)) && key.slice(0, 10) <= session(today))),
    fx_asked: rnd(2) ? { from: first, to: last, currencies: ["USD", "PLN", "GBP"].filter(() => rnd(4)) } : null,
  });
  return { d, today, codes };
}

/**
 * The gaps as their rules say them, counted a day at a time: each instrument's weekdays from the first day to the last session
 * which are neither stored with an opening nor within the period remembered, the day its question asks from, and the order of it
 * all (`arranged`: those lacking something first, by the first day, in the part of the category which goes first and in the rest).
 */
function counted({ d, today, codes }) {
  const last = session(today);
  const start = d.transactions[0]?.date.slice(0, 10) ?? Dates.addMonths(today, -12);
  const later = (a, b) => a > b ? a : b;
  const within = (day, period) => !!period && period[0] <= day && day <= period[1];
  const workdayFrom = (day) => { while(!workday(day)) day = next(day); return day; };
  // beside the gaps: the units not stored which are remembered, and the questions which begin after a stored day
  const out = { entries: [], remembered: 0, after: 0, days: 0 };
  /** The day a question asks from: after the last stored before the first day lacking, no day before `from`. */
  const asksFrom = (days, before, from) => {
    const kept = days.filter(day => day < before).sort().at(-1);
    const since = later(from, kept ? next(kept) : from);
    out.after += since > from ? 1 : 0;
    return since;
  };
  for(const a of d.assets) {
    const stored = Object.entries(d.prices[a.id] || {}).map(([day, p]) => [day.slice(0, 10), p[0] !== null && p[0] !== ""]);
    const opened = stored.filter(([, open]) => open).map(([day]) => day);
    const open = between(start, last).filter(day => !opened.includes(day));
    out.remembered += open.filter(day => within(day, a.price_asked.days)).length;
    const lacked = open.filter(day => !within(day, a.price_asked.days));
    const since = lacked.length ? asksFrom(opened, lacked[0], start) : null;
    const from = since && workdayFrom(since);
    const symbol = a.category === "metals" ? (a.ticker === "XAU" ? "XAUUSD.FOREX" : "XAGUSD.FOREX") : a.price_symbol;
    out.days += lacked.length;
    out.entries.push({ category: a.category, from, missing: `${a.id}:${lacked.length}`, list: from ? `${a.id}:days@${from}` : `${a.id}:complete`,
      beside: `${a.id} ${symbol} ${lacked.length} ${from ?? "-"}` });
  }
  const rates = { missing: [], list: [], beside: [] };
  if(codes.length) {
    const on = (day) => Object.entries(d.fx_history).filter(([key]) => key.slice(0, 10) === day).flatMap(([, of]) => Object.keys(of));
    const counts = d.fx_asked && codes.every(c => d.fx_asked.currencies.includes(c));
    const period = counts ? [d.fx_asked.from, d.fx_asked.to] : null;
    const open = between(start, last).filter(day => !codes.every(c => on(day).includes(c)));
    out.remembered += open.filter(day => within(day, period)).length;
    const lacked = open.filter(day => !within(day, period));
    const rated = Object.keys(d.fx_history).map(key => key.slice(0, 10)).filter(day => on(day).length);
    const since = lacked.length ? asksFrom(rated, lacked[0], start) : null;
    out.days += lacked.length;
    rates.missing.push(`rates:${lacked.length}`);
    rates.list.push(since ? `rates:${since}` : "rates:complete");
    rates.beside.push(`rates - ${lacked.length} ${since ? workdayFrom(since) : "-"}`);
  }
  /** The entries in the order they are asked in, a category `first` ahead of the others, the rates last. */
  out.arranged = (first = null) => {
    const sorted = (part) => [...part.filter(e => e.from).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0), ...part.filter(e => !e.from)];
    const own = out.entries.filter(e => first !== null && e.category === first);
    const items = [...sorted(own), ...sorted(out.entries.filter(e => !own.includes(e)))];
    return { missing: [...items.map(e => e.missing), ...rates.missing], list: [...items.map(e => e.list), ...rates.list],
      beside: [...items.map(e => e.beside), ...rates.beside] };
  };
  return out;
}

/** A full answer to a question, as a service with a session every weekday up to `last` gives it. */
const answered = (q, last) => served(q, { out: last });

/** A full answer without one day between two which it brings, a holiday; null when it has no such day. */
function short(q, last) {
  const full = answered(q, last);
  const inner = q.kind === "days" ? full.rows.filter(([day]) => day >= next(q.since, 7) && day <= next(last, -7)) : [];
  if(!inner.length) return null;
  const gone = pick(inner)[0];
  return { ...full, rows: full.rows.filter(([day]) => day !== gone) };
}

{
  const wrong = [], left = [], shown = [], holes = [], twice = [];
  const seen = { days: 0, complete: 0, rates: 0, remembered: 0, after: 0, short: 0 };
  for(let i = 0; i < 400; i++) {
    const one = random();
    const found = PriceHistory.gaps(one.d, one.today);
    const got = { missing: found.missing.map(m => `${m.asset_id || m.kind}:${m.days}`), list: words(found).split(" ").filter(Boolean) };
    const want = counted(one);
    const wanted = want.arranged();
    if(!same(got.missing, wanted.missing) || !same(got.list, wanted.list)
      || found.requests !== wanted.list.filter(x => /:days@/.test(x)).length) {
      wrong.push(`${i} ${one.today}: ${JSON.stringify(got)} against ${JSON.stringify(wanted)}`);
    }
    const beside = found.missing.map(m => [m.asset_id || m.kind, m.symbol ?? "-", m.days, m.from ?? "-"].join(" "));
    const asked = found.list.filter(q => !q.skip);
    if(!same(beside, wanted.beside) || found.days !== want.days || !asked.every(q => q.until === session(one.today))) {
      shown.push(`${i} ${one.today}: ${beside} against ${wanted.beside}`);
    }
    for(const q of found.list) seen[q.skip === "complete" ? "complete" : q.kind === "rates" ? "rates" : "days"] += q.skip && q.skip !== "complete" ? 0 : 1;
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
    if(after.requests || after.list.some(q => !q.skip) || after.missing.some(m => m.days) || WalletFile.check(bare).length) {
      left.push(`${i} ${one.today}: ${words(after)}`);
    }
    // what a made-up memory holds may be given up for a question's own period, and then asked about once more
    for(let n = 0; n < 2; n++) {
      PriceHistory.takeAll(one.d, PriceHistory.gaps(one.d, one.today).list.filter(q => !q.skip)
        .map(q => answered(q, session(one.today))));
    }
    const then = PriceHistory.gaps(one.d, one.today);
    if(then.list.some(q => !q.skip) || WalletFile.check(one.d).length) twice.push(`${i} ${one.today}: ${words(then)}`);
  }
  ok("on random wallets and days the counts and the list are those of a count made day by day, in the order they are asked in", !wrong.length
    && Object.values(seen).every(n => n > 20), `${JSON.stringify(seen)} ${wrong.slice(0, 2).join(" | ")}`);
  ok("after full answers to a list, the list of the same day has no question, and the wallet opens", !left.length,
    left.slice(0, 3).join(" | "));
  ok("with whatever was remembered before, a second list answered in full leaves none, and the wallet opens", !twice.length,
    twice.slice(0, 3).join(" | "));
  ok("so it is when each answer lacks one day between two which it brings", !holes.length, holes.slice(0, 3).join(" | "));
  ok("so is what stands beside the counts, the total of the days and the last session of each question", !shown.length,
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
      const wanted = counted(one).arranged(first);
      seen.asked++;
      if(!same(words(got).split(" ").filter(Boolean), wanted.list) || !same(got.missing.map(m => `${m.asset_id || m.kind}:${m.days}`), wanted.missing)) {
        wrong.push(`${i} ${first}: ${words(got)} against ${wanted.list.join(" ")}`);
      }
      if(!same(wanted.list, counted(one).arranged().list)) seen.moved++;
      if(was.list.some(q => q.kind === "rates")) seen.rates++;
      if(!same([got.days, got.requests], [was.days, was.requests])) wrong.push(`${i} ${first}: the totals changed`);
      if(was.list.some(q => q.kind === "rates") && got.list.at(-1).kind !== "rates") wrong.push(`${i} ${first}: the rates are not last`);
    }
  }
  ok("on random wallets a category goes first the way a count of its own says: its questions and entries first, each part in its order, the rates last, the totals as they were",
    !wrong.length && seen.moved > 100 && seen.rates > 300, `${JSON.stringify(seen)} ${wrong.slice(0, 2).join(" | ")}`);
}

done();
