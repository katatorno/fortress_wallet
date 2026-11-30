// .tests/gaps.test.cjs
//
// What a wallet lacks of prices and exchange rates as of a day (PriceHistory.gaps): the
// entries counted, the questions which would bring them and what the price window shows
// beside both, on chosen cases and on random wallets held to a count made day by day;
// after full answers nothing is left to ask. And the arithmetic of days it stands on
// (Dates.addDays, Dates.countDays).
// Run: tonka test fortress_wallet   (or: node .tests/gaps.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { Dates, PriceHistory, WalletFile } = loadCore();

let pass = 0, fail = 0;
function ok(name, cond, detail = "") {
  if(cond) pass++; else fail++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : "\n       " + detail}`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- days, counted one by one
const DAY = 86400000;
const next = (day, n = 1) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekdayOf = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();
const workday = (day) => weekdayOf(day) >= 1 && weekdayOf(day) <= 5;
/** Every day from `from` to `to`, both among them, which passes. */
function between(from, to, pass = workday) {
  const days = [];
  for(let day = from; day <= to; day = next(day)) if(pass(day)) days.push(day);
  return days;
}

/**
 * A wallet of instruments held: `shares` by id → price symbol, `metals` by ticker.
 * Without `from` it has no transaction, so its period begins a year back.
 */
function wallet({ shares = {}, metals = [], prices = {}, fx = {}, fx_history = {}, from = null } = {}) {
  const asset = (id, more) => ({ id, name: `name of ${id}`, bucket: "b", category: "equities", currency: "EUR",
    opening_quantity: 1, price: 5, ...more });
  return WalletFile.normalize({
    version: WalletFile.FORMAT, settings: { fx }, buckets: { b: { category: "equities", target_pct_in_category: 100 } },
    assets: [...Object.entries(shares).map(([id, price_symbol]) => asset(id, { price_symbol })),
      ...metals.map(ticker => asset(ticker.toLowerCase(), { category: "metals", ticker }))],
    transactions: from ? [{ id: "t", date: from, asset_id: "x", type: "buy", quantity: 1 }] : [],
    prices, fx_history,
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
  ok("one week without a price between two with one is a week without a session", nothing(found(but("2025-05-09"))),
    told(found(but("2025-05-09"))));
  ok("so is each of several such weeks which stand apart", nothing(found(but("2025-05-09", "2025-05-23", "2025-08-01"))),
    told(found(but("2025-05-09", "2025-05-23", "2025-08-01"))));
  const two = found(but("2025-05-09", "2025-05-16"));
  ok("two such weeks in a row lack, asked from the day after the last stored before them", lacks41(two, 2, "2025-05-03"), told(two));
  const apart = found(but("2025-02-07", "2025-05-09", "2025-05-16"));
  ok("the question begins at the first week lacking, not at a week without a session before it",
    lacks41(apart, 2, "2025-05-03"), told(apart));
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
  ok("a week before the period counts as a neighbour of the first", nothing(found(closes("2025-01-03"), but(all[0])))
    && lacks41(found(but(all[0])), 1, "2025-01-06"), told(found(but(all[0]))));
  const end = found(but(all.at(-1)), opened("2025-10-24"));
  ok("so does the week the daily series begins in, of the last", nothing(end)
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
  ok("after one without two in a row, those two are, from the day after the last before them", lacks41(still, 2, "2025-05-03"),
    told(still));
  const had = answer(twice);
  ok("and the answer to that question leaves nothing older", nothing(had) && twice.prices.one["2025-05-09"], told(had));
}
{
  const held = (...days) => wallet({ shares: { one: "ONE" }, prices: { one: opened(...days) }, from: "2026-03-02" });
  const holiday = PriceHistory.gaps(held("2026-03-02", "2026-03-03", "2026-03-05", "2026-03-06", "2026-03-09", "2026-03-10"),
    "2026-03-11");
  ok("a day without a session inside the series is no gap", lacks(holiday, "one") === "0/0" && words(holiday) === "one:complete"
    && holiday.requests === 0, words(holiday));
  const last = held("2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-09");
  ok("one at its end looks like one only until the next session is stored", lacks(PriceHistory.gaps(last, "2026-03-11"), "one") === "2/0"
    && lacks(PriceHistory.gaps(held("2026-03-09", "2026-03-11"), "2026-03-12"), "one") === "0/0");
  const timed = PriceHistory.gaps(held("2026-03-10 17:30"), "2026-03-11");
  ok("a day stored with a time counts as that day", lacks(timed, "one") === "0/0", words(timed));
  const closed = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, from: "2026-03-02",
    prices: { one: { ...closes("2026-03-09", "2026-03-09T12:00", "2026-03-10 09:00", "2026-03-08"), ...opened("2026-03-05") } } }),
  "2026-03-11");
  ok("a day stored without an opening, however often, lacks the opening alone", lacks(closed, "one") === "4/0", lacks(closed, "one"));
  const ahead = PriceHistory.gaps(held("2026-04-01"), "2026-03-11");
  ok("an opening of a later day leaves nothing missing", words(ahead) === "one:complete", words(ahead));
}

// ---------------------------------------------------------------- the day it is counted against
{
  const d = wallet({ metals: ["XAU"], prices: { xau: closes("2026-03-02") }, from: "2026-02-02" });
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
  const any = PriceHistory.gaps(wallet({ metals: ["XAG"], prices: { xag: opened("2026-03-04") }, from: "2026-03-02" }),
    "2026-03-11");
  ok("with one, each weekday after the last, whatever that day holds", lacks(any, "xag") === "4/0"
    && words(any) === "xag:metal@2026-03-05" && any.list[0].symbol === "SILVER", words(any));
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
  const had = rates({ "2026-03-03": day, "2026-03-05": day });
  ok("with one, each weekday after its last day", lacks(had, "rates") === "3/0" && words(had) === "rates:2026-03-06", words(had));
  const friday = rates({ "2026-03-06": day });
  ok("asked from the day after it, a weekend's too", lacks(friday, "rates") === "2/0" && words(friday) === "rates:2026-03-07",
    words(friday));
  const short = rates({ "2026-03-05": day, "2026-03-09": { USD: 1.1 } });
  ok("a last day lacking a currency asks for the whole period", lacks(short, "rates") === "7/0"
    && words(short) === "rates:2026-03-02", words(short));
  const split = rates({ "2026-03-10": { USD: 1.1 }, "2026-03-10T12:00": { PLN: 4.3 } });
  ok("a day written twice, with a time too, holds what both hold", words(split) === "rates:complete", words(split));
  const full = rates({ "2026-03-10": day });
  ok("up to the last session nothing is missing, and the rates are listed so", lacks(full, "rates") === "0/0"
    && same(full.list, [{ kind: "rates", skip: "complete" }]), JSON.stringify(full.list));
  const euro = rates({ "2026-03-10": day }, { fx: { EUR: 1, USD: 1.1, PLN: 4.3, "my savings": 2 } });
  ok("no day holds a rate of the euro, so none is waited for", words(euro) === "rates:complete", words(euro));
  const asked = rates({}, { fx: { EUR: 1, USD: 1.1, "my savings": 2 } });
  ok("the question carries the codes, as the tool's does", same(asked.list.at(-1),
    { kind: "rates", currencies: ["EUR", "USD"], since: "2026-03-02", until: "2026-03-10" }), JSON.stringify(asked.list));
  const nothing = [{}, { EUR: 1 }, { "my savings": 2, usd: 1 }].map(fx => PriceHistory.gaps(wallet({ fx }), "2026-03-11"));
  ok("a wallet without a code but the euro's has no rates to lack", nothing.every(f => !f.list.length && !f.missing.length),
    JSON.stringify(nothing));
}

// ---------------------------------------------------------------- the list
{
  const d = wallet({ shares: { one: "ONE.DEX", hand: "", odd: "SWX:ODD", sold: "SOLD", two: "TWO" }, metals: ["XAU"],
    fx: { USD: 1.1 }, prices: { two: { ...weeks("2025-01-06", "2025-10-17"), ...opened("2026-03-10") } }, from: "2025-01-06" });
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

// ---------------------------------------------------------------- what the price window shows
{
  /** Of an entry of `missing`, what stands beside its counts. */
  const beside = (m) => [m.asset_id || m.kind, m.symbol ?? "-", m.dailyFrom ?? "-", m.olderFrom ?? "-", m.requests ?? "-"].join(" ");
  const lacking = PriceHistory.gaps(wallet({ shares: { one: "ONE.DEX", two: "TWO" }, metals: ["XAU"], fx: { USD: 1.1 },
    prices: { two: { ...weeks("2025-01-06", "2025-10-17"), ...opened("2026-03-10") } }, from: "2025-01-06" }), "2026-03-11");
  ok("each entry names the symbol it is asked under, the first day of each part which lacks something, and its questions",
    same(lacking.missing.map(beside), ["one ONE.DEX 2025-10-22 2025-01-06 2", "two TWO - - 0", "xau GOLD 2025-01-06 - 1",
      "rates - 2025-01-06 - -"]), lacking.missing.map(beside).join(" | "));
  ok("with the entries of all, the rates' among them, and the questions of the price service", lacking.entries === 200 + 41 + 307 + 307
    && lacking.requests === 3, `${lacking.entries} ${lacking.requests}`);
  ok("a run takes about the pauses of 13 s between the price questions, and a second a question",
    lacking.seconds === 2 * 13 + 4 && PriceHistory.PAUSE_SECONDS === 13, lacking.seconds);
  const full = PriceHistory.gaps(wallet({ shares: { one: "ONE" }, prices: { one: opened("2026-03-10") }, fx: { USD: 1.1 },
    fx_history: { "2026-03-10": { USD: 1.1 } }, from: "2026-03-02" }), "2026-03-11");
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

// ---------------------------------------------------------------- random wallets
let seed = 17;
const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const pick = (list) => list[rnd(list.length)];

/** The weekday before a day. */
function session(today) {
  let day = next(today, -1);
  while(!workday(day)) day = next(day, -1);
  return day;
}

/**
 * A wallet with a stored past of its own kind, and a day to count against: one long gone,
 * so that no row of it is a day yet to come to the clock.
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
    let monday = next(today, -rnd(700) - 20);
    while(weekdayOf(monday) !== 1) monday = next(monday, -1);
    for(let week = rnd(3) ? 1 + rnd(90) : 0; week > 0; week--, monday = next(monday, 7)) {
      const day = next(monday, rnd(3) ? 4 : rnd(7));
      if(rnd(7) && day <= session(today)) days[day] = maker();
    }
    return days;
  };
  const kind = pick([() => [null, 10], () => [9, 10], () => pick([[null, 10], [9, 10]])]);
  const codes = ["USD", "PLN"].filter(() => rnd(3));
  const d = wallet({
    shares: { one: "ONE", two: "TWO" }, metals: rnd(2) ? ["XAU", "XAG"] : [], from,
    prices: { one: { ...weekly(() => [null, 10]), ...stored(kind) },
      two: { ...weekly(() => [null, 10]), ...stored(pick([() => [null, 10], () => [9, 10], () => ["", 10]])) }, xau: stored(kind) },
    fx: Object.fromEntries(codes.map(c => [c, 2])),
    // rates as the service dates them: of sessions which have closed
    fx_history: Object.fromEntries(Object.entries(stored(() => Object.fromEntries(["USD", "PLN"].filter(() => rnd(5))
      .map(c => [c, 2])))).filter(([key]) => workday(key.slice(0, 10)) && key.slice(0, 10) <= session(today))),
  });
  return { d, today, codes };
}

/** The gaps as their rules say them, counted a day at a time. */
function counted({ d, today, codes }) {
  const last = session(today);
  const window = [];
  for(let day = last; window.length < 100; day = next(day, -1)) if(workday(day)) window.unshift(day);
  const start = d.transactions[0]?.date.slice(0, 10) ?? Dates.addMonths(today, -12);
  const later = (a, b) => a > b ? a : b;
  // beside the gaps: the weeks excused as without a session, and the questions which begin after a stored day
  const out = { missing: [], list: [], beside: [], entries: 0, excused: 0, after: 0 };
  for(const a of d.assets) {
    const days = Object.entries(d.prices[a.id] || {}).map(([day, p]) => [day.slice(0, 10), p[0] !== null && p[0] !== ""]);
    const asked = (kind, since) => out.list.push(`${a.id}:${kind}@${since}`);
    if(a.category === "metals") {
      const m = days.map(([day]) => day).sort().at(-1);
      const lacking = between(later(start, m ? next(m) : start), last);
      out.missing.push(`${a.id}:${lacking.length}/0`);
      out.entries += lacking.length;
      out.beside.push(`${a.id} ${a.ticker === "XAU" ? "GOLD" : "SILVER"} ${lacking[0] ?? "-"} - ${lacking.length ? 1 : 0}`);
      if(lacking.length) asked("metal", lacking[0]); else out.list.push(`${a.id}:complete`);
      continue;
    }
    const had = days.filter(([, open]) => open).map(([day]) => day).sort().at(-1);
    const first = later(start, had ? next(had) : start);
    const recent = between(later(first, window[0]), last);
    const daily = recent.reduce((n, day) => n + (days.some(([x]) => x === day) ? 1 : 2), 0);
    // a week has a price when a day of it, Monday to Sunday, is stored
    const priced = (f) => days.some(([x]) => x >= next(f, -4) && x <= next(f, 2));
    const unpriced = between(start, next(window[0], -1), friday).filter(f => !priced(f));
    const lacked = unpriced.filter(f => !(priced(next(f, -7)) && priced(next(f, 7))));
    const older = lacked.length;
    const kept = older ? days.map(([day]) => day).filter(day => day < next(lacked[0], -4)).sort().at(-1) : undefined;
    const since = later(start, kept ? next(kept) : start);
    out.excused += unpriced.length - older;
    out.after += since > start ? 1 : 0;
    out.missing.push(`${a.id}:${daily}/${older}`);
    out.entries += daily + older;
    out.beside.push(`${a.id} ${a.price_symbol} ${recent[0] ?? "-"} ${older ? since : "-"} ${!!older + !!daily}`);
    if(older) asked("weekly", since);
    if(daily) asked("daily", recent[0]);
    if(!older && !daily) out.list.push(`${a.id}:complete`);
  }
  if(codes.length) {
    const k = Object.keys(d.fx_history).map(day => day.slice(0, 10)).sort().at(-1);
    const there = Object.entries(d.fx_history).filter(([day]) => day.slice(0, 10) === k).flatMap(([, of]) => Object.keys(of));
    const q = k && codes.every(c => there.includes(c)) ? later(start, next(k)) : start;
    const lacking = between(q, last);
    out.missing.push(`rates:${lacking.length}/0`);
    out.entries += lacking.length;
    out.beside.push(`rates - ${lacking[0] ?? "-"} - -`);
    out.list.push(lacking.length ? `rates:${q}` : "rates:complete");
  }
  return out;
}

/** A full answer to a question, as a service with a session every weekday up to `last` gives it. */
function answered(q, last) {
  if(q.kind === "rates") {
    return { question: q, rates: Object.fromEntries(between(q.since, last)
      .map(day => [day, Object.fromEntries(q.currencies.map(c => [c, 2]))])) };
  }
  const days = q.kind === "daily" ? between(next(last, -200), last).slice(-100)
    : between(next(q.since, -30), last, q.kind === "weekly" ? (day) => friday(day) || day === last : workday);
  return { question: q, rows: days.map(day => [day, q.kind === "daily" ? "9" : null, "10"]) };
}

/** A full answer without one week of a weekly question, one between two which it brings; null when it has no such week. */
function short(q, last) {
  const full = answered(q, last);
  const inner = q.kind === "weekly" ? full.rows.filter(([day]) => friday(day) && day >= next(q.since, 7) && day <= next(last, -7)) : [];
  if(!inner.length) return null;
  const gone = pick(inner)[0];
  return { ...full, rows: full.rows.filter(([day]) => day !== gone) };
}

{
  const wrong = [], left = [], shown = [], holes = [];
  const seen = { weekly: 0, daily: 0, metal: 0, rates: 0, complete: 0, excused: 0, after: 0, short: 0 };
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
    seen.excused += want.excused;
    seen.after += want.after;
    const cut = asked.map(q => short(q, session(one.today)));
    if(cut.some(Boolean)) {
      const gappy = structuredClone(one.d);
      PriceHistory.takeAll(gappy, asked.map((q, n) => cut[n] || answered(q, session(one.today))));
      const still = PriceHistory.gaps(gappy, one.today);
      if(still.requests || still.list.some(q => !q.skip)) holes.push(`${i} ${one.today}: ${words(still)}`);
      seen.short += cut.filter(Boolean).length;
    }
    PriceHistory.takeAll(one.d, found.list.filter(q => !q.skip).map(q => answered(q, session(one.today))));
    const after = PriceHistory.gaps(one.d, one.today);
    if(after.requests || after.list.some(q => !q.skip) || after.missing.some(m => m.daily || m.older)
      || WalletFile.check(one.d).length) left.push(`${i} ${one.today}: ${words(after)}`);
  }
  ok("on random wallets and days the counts and the list are those of a count made day by day", !wrong.length
    && Object.values(seen).every(n => n > 20), `${JSON.stringify(seen)} ${wrong.slice(0, 2).join(" | ")}`);
  ok("after full answers to a list, the list of the same day has no question, and the wallet opens", !left.length,
    left.slice(0, 3).join(" | "));
  ok("so it is when each weekly answer lacks one week between two which it brings", !holes.length, holes.slice(0, 3).join(" | "));
  ok("so is what stands beside the counts, the totals and the last session of each question", !shown.length,
    shown.slice(0, 2).join(" | "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
