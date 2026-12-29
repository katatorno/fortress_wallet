// .tests/history.test.cjs
//
// Stored prices, the net-worth history built from them, what was put in against what it is worth, and
// the ranges and axes of the charts.
//
// In detail, what it holds: Stored prices, the history built from them, what was put in against what it is worth (the
// day and the price of an opening stock, an opening quantity bought after the last day, every instrument, what was put
// in on each day of the history, a price paid in another currency counted at the rate of the day bought), the rate of a
// day (the day, before, after, no currency stored, no day, today), what the worth was just before the moves of a day
// (`before`) and what a day with no worth known would be worth with what has no quote at its cost (`estimate`), a choice of
// instruments (the sum and a line for each ticked, each counted as in the whole) and the change of their prices in per cent,
// the ranges (five and three years too) and axes of the charts, the months a time axis names, and how the ticks of an axis are written,
// by hand and on thousands of axes: each exact, no two alike.
// Run: tonka test fortress_wallet   (or: node .tests/history.test.cjs)

const { Cash, ChartMath, Dates, Series, Transactions, WalletFile, WalletHistory } = require("../tools/wallet.cjs");

const { ok, done } = require("./check.cjs");
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

const wallet = () => WalletFile.normalize({
  version: WalletFile.FORMAT,
  settings: { fx: { USD: 2 } },
  categories: { equities: { target_pct: 100, buy: true } },
  buckets: { core: { category: "equities", target_pct_in_category: 100 } },
  assets: [{ id: "webg", name: "World", category: "equities", bucket: "core", currency: "EUR", price: 99 }],
  cash: [{ id: "safe", name: "Safe", amount: 100 }],
});

// ---------------------------------------------------------------- stored prices
{
  const d = wallet();
  const day = () => d.prices.webg["2026-01-02"];
  WalletHistory.addPrice(d, "webg", "2026-01-02", null, 10, true);
  WalletHistory.addPrice(d, "webg", "2026-01-02", null, 11, true);
  ok("a filling price keeps what is there", day()[1] === 10);
  WalletHistory.addPrice(d, "webg", "2026-01-02", null, 12);
  ok("a market close replaces a price paid", day()[1] === 12);
  WalletHistory.addPrice(d, "webg", "2026-01-02", 12.5, 13);
  WalletHistory.addPrice(d, "webg", "2026-01-02", null, 14);
  ok("a day with an opening is not replaced by one without", day()[0] === 12.5 && day()[1] === 13);
}

// ---------------------------------------------------------------- the history
{
  const d = wallet();
  d.transactions.push({ id: "a", date: "2026-01-05", asset_id: "webg", type: "buy", quantity: 2, price: 10, fee: 0 },
    { id: "b", date: "2026-01-09", asset_id: "webg", type: "sell", quantity: 1, price: 30, fee: 0 });
  d.cash_log.push({ id: "c", date: "2026-01-07", account_id: "safe", amount: 40, note: "" });
  for(const [date, close] of [["2026-01-05", 10], ["2026-01-07", 20], ["2026-01-09", 30]]) WalletHistory.addPrice(d, "webg", date, null, close);
  ok("a day per stored price", WalletHistory.rebuild(d, "2026-01-01", "2026-12-31") === 3 && d.history.length === 3);
  const on = (date) => d.history.find(h => h.date === date);
  ok("quantity and price as they were that day",
    on("2026-01-05").investments === 20 && on("2026-01-07").investments === 40 && on("2026-01-09").investments === 30);
  ok("cash as it was before a later entry", on("2026-01-05").cash === 60 && on("2026-01-07").cash === 100);
  ok("the wallet itself stays untouched", d.assets[0].price === 99 && d.cash[0].amount === 100);
  WalletHistory.rebuild(d, "2026-01-01", "2026-12-31");
  ok("building again adds nothing", d.history.length === 3);

  d.assets[0].currency = "USD";
  d.fx_history = { "2026-01-05": { USD: 1 }, "2026-01-08": { USD: 4 } };
  WalletHistory.rebuild(d, "2026-01-01", "2026-12-31");
  ok("each day at the last known rate", on("2026-01-07").investments === 40 && near(on("2026-01-09").investments, 7.5));
}

// ---------------------------------------------------------------- put in vs worth
{
  const d = wallet();
  const move = (id, date, type, quantity, price, fee = 0) =>
    d.transactions.push({ id, date, asset_id: "webg", type, quantity, price, fee });
  move("a", "2026-01-05", "buy", 2, 10, 1);
  move("b", "2026-01-07", "buy", 2, 20);
  move("c", "2026-01-09", "sell", 1, 50);
  WalletHistory.addPrice(d, "webg", "2026-01-05", null, 10);
  WalletHistory.addPrice(d, "webg", "2026-01-09", null, 30);
  d.assets[0].price = 40;
  const days = WalletHistory.portfolio(d, "equities", "2026-01-12");
  const on = (date) => days.find(x => x.date === date);
  ok("it starts with the first purchase and ends today", days[0].date === "2026-01-05" && days.at(-1).date === "2026-01-12");
  ok("invested is cost with fees", on("2026-01-05").invested === 21 && on("2026-01-07").invested === 61);
  ok("a day without a price uses the last one", on("2026-01-07").value === 40);
  ok("a sale takes its share of the cost out", on("2026-01-09").invested === 45.75 && on("2026-01-09").value === 90);
  ok("today at the current price", days.at(-1).value === 120 && days.at(-1).invested === 45.75);
  move("d", "2026-01-10", "sell", 3, 50);
  ok("everything sold leaves nothing invested", WalletHistory.portfolio(d, "equities", "2026-01-12").at(-1).invested === 0);
  d.assets[0].currency = "USD";
  d.fx_history = { "2026-01-05": { USD: 4 } };
  ok("cost at the rate of the day it was paid", WalletHistory.portfolio(d, "equities", "2026-01-12")[0].invested === 6);
  ok("another category has no history", !WalletHistory.portfolio(d, "metals").length);
}

// ---------------------------------------------------------------- the history of a wallet in zloty
{
  // by hand: on the 5th 1 EUR = 4.8 PLN = 1.2 USD, so 1 USD = 4 PLN; from the 8th 1 EUR = 2.4 USD, so 1 USD = 2 PLN
  const zloty = (base = "PLN") => {
    const d = wallet();
    d.settings.base_currency = base;
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    d.assets[0].currency = "USD";
    d.cash[0].currency = "PLN";
    d.fx_history = { "2026-01-05": { USD: 1.2, PLN: 4.8 }, "2026-01-08": { USD: 2.4, PLN: 4.8 } };
    d.transactions.push({ id: "a", date: "2026-01-05", asset_id: "webg", type: "buy", quantity: 2, price: 10, fee: 1 },
      { id: "b", date: "2026-01-09", asset_id: "webg", type: "sell", quantity: 1, price: 30, fee: 0 });
    d.cash_log.push({ id: "c", date: "2026-01-07", account_id: "safe", amount: 40, note: "" });
    for(const [date, close] of [["2026-01-05", 10], ["2026-01-07", 20], ["2026-01-09", 30]]) WalletHistory.addPrice(d, "webg", date, null, close);
    return d;
  };
  const d = zloty();
  WalletHistory.rebuild(d, "2026-01-01", "2026-12-31");
  const on = (date) => d.history.find(h => h.date === date);
  ok("each day's worth is in zloty at the last known rate of the day: 20 USD are 80 PLN on the 5th, 40 USD still 160 on the 7th, 30 USD at 2 are 60 on the 9th",
    on("2026-01-05").investments === 80 && on("2026-01-07").investments === 160 && on("2026-01-09").investments === 60, JSON.stringify(d.history));
  ok("the cash of a day is as it was, in zloty as it is: 60 before the entry of the 7th, 100 after, none converted", on("2026-01-05").cash === 60 && on("2026-01-07").cash === 100 && on("2026-01-09").cash === 100);
  const days = WalletHistory.portfolio(d, "equities", "2026-01-12"), at = (date) => days.find(x => x.date === date);
  ok("what was put in is the cost at the rate of the day it was paid plus the fee, which is in zloty: 20 USD at 4 and a fee of 1 are 81 PLN on the 5th, half of it left after the sale of one of two: 40.5",
    at("2026-01-05").invested === 81 && at("2026-01-05").value === 80 && at("2026-01-09").invested === 40.5 && at("2026-01-09").value === 60 && days.at(-1).invested === 40.5, JSON.stringify(days));
  ok("today at the current price and rates: 99 USD are 396 PLN", days.at(-1).value === 396);
  // by hand: the opening 100 less the 40 moved on the 7th is 60 zloty; 20 USD bought on the 5th and a fee of 1 are 81; the 40 on the 7th; one of the two
  // sold on the 9th for 30 USD at 2 zloty is 60 out
  ok("what was put in, day by day, in zloty at the rate of each day: the opening 60 and the purchase 81 on the 5th, the 40 moved on the 7th, the sale's 60 out on the 9th",
    WalletHistory.contributed(d).map(x => x.contributed).join() === "141,181,121", JSON.stringify(WalletHistory.contributed(d)));
  ok("the rate of a day is the units of a currency for a zloty: 0.25 USD on the 5th, 0.5 on the 8th, 1 for the zloty itself, and 1 / 4.8 euros",
    WalletHistory.rateOn(d, "USD", "2026-01-05") === 0.25 && WalletHistory.rateOn(d, "USD", "2026-01-08") === 0.5 && WalletHistory.rateOn(d, "PLN", "2026-01-08") === 1
    && near(WalletHistory.rateOn(d, "EUR", "2026-01-08"), 1 / 4.8, 1e-12));
  ok("the wallet in euros built the same way is worth what the euro rates make of it: 20 USD are 16.67 EUR on the 5th", (() => {
    const e = zloty("EUR");
    WalletHistory.rebuild(e, "2026-01-01", "2026-12-31");
    return near(e.history.find(h => h.date === "2026-01-05").investments, 20 / 1.2);
  })());
}

// ---------------------------------------------------------------- chart ranges
{
  const to = "2026-11-27";
  ok("the ranges start where they should", ChartMath.rangeStart("all", to) === null
    && ChartMath.rangeStart("year", to) === "2025-11-27" && ChartMath.rangeStart("quarter", to) === "2026-08-27"
    && ChartMath.rangeStart("month", to) === "2026-10-27" && ChartMath.rangeStart("week", to) === "2026-11-20");
  ok("a week reaches back over a year's end", ChartMath.rangeStart("week", "2027-01-03") === "2026-12-27");
  ok("a month ago from a long month's end", ChartMath.rangeStart("month", "2027-03-31") === "2027-02-28");
  const points = [["2026-11-01", 1], ["2026-11-15", 2], ["2026-11-22", 3], ["2026-11-27", 4]];
  ok("the whole history keeps every point", ChartMath.clipPoints(points, null) === points);
  const week = ChartMath.clipPoints(points, "2026-11-20");
  ok("a range opens with the value of its first day", week.length === 3 && week[0][0] === "2026-11-20" && week[0][1] === 2);
  ok("a point on the first day is not doubled", ChartMath.clipPoints(points, "2026-11-15").length === 3);
  ok("a history shorter than the range stays whole", ChartMath.clipPoints(points, "2025-01-01").length === 4);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok("a line of steps holds each value until the next day and then jumps: three points make five, level and then straight",
    same(ChartMath.stepPoints([["d1", 1], ["d2", 3], ["d3", 2]]), [["d1", 1], ["d2", 1], ["d2", 3], ["d3", 3], ["d3", 2]]));
  ok("one point is one, none are none, and a point of the same value as the one before it still gets its own corner",
    same(ChartMath.stepPoints([["d1", 5]]), [["d1", 5]]) && same(ChartMath.stepPoints([]), []) && same(ChartMath.stepPoints([["d1", 4], ["d2", 4]]), [["d1", 4], ["d2", 4], ["d2", 4]]));
  ok("steps leave the points they are made of as they were", (() => {
    const own = [["d1", 1], ["d2", 3]], was = JSON.stringify(own);
    ChartMath.stepPoints(own);
    return JSON.stringify(own) === was;
  })());
  ok("the runs of a series are the pieces which have a value: a gap ends one and a point after it begins another",
    same(ChartMath.runs([["d1", 1], ["d2", null], ["d3", 2], ["d4", 3], ["d5", null], ["d6", null], ["d7", 0]]), [[["d1", 1]], [["d3", 2], ["d4", 3]], [["d7", 0]]]));
  ok("a series with no gap is one run (a 0 is a value), one with nothing but gaps has none, an empty one none",
    same(ChartMath.runs([["d1", 0], ["d2", 2]]), [[["d1", 0], ["d2", 2]]]) && same(ChartMath.runs([["d1", null], ["d2", undefined]]), []) && same(ChartMath.runs([]), []));
  ok("a range opens with a gap where the value before its first day was unknown, and with the value known where it was",
    same(ChartMath.clipPoints([["2026-11-01", null], ["2026-11-15", 2]], "2026-11-10"), [["2026-11-10", null], ["2026-11-15", 2]])
    && same(ChartMath.clipPoints([["2026-11-01", 1], ["2026-11-15", null]], "2026-11-10"), [["2026-11-10", 1], ["2026-11-15", null]]));
  ok("the ranges are seven, the whole history first and then the shorter ones, longest to shortest",
    ChartMath.RANGES.join() === "all,five_years,three_years,year,quarter,month,week");
  ok("five years and three years start where they should: 60 and 36 months back",
    ChartMath.rangeStart("five_years", to) === "2021-11-27" && ChartMath.rangeStart("three_years", to) === "2023-11-27");
  ok("from a 29 February the day five or three years back which has no 29 February is the 28th, and from a leap day four years back it is the 29th",
    ChartMath.rangeStart("five_years", "2028-02-29") === "2023-02-28" && ChartMath.rangeStart("three_years", "2028-02-29") === "2025-02-28"
    && ChartMath.rangeStart("three_years", "2024-02-29") === "2021-02-28" && ChartMath.rangeStart("five_years", "2029-02-28") === "2024-02-28");
  ok("from the end of a month the same day, or the last of a shorter month: 31 August, 30 November, 31 May",
    ChartMath.rangeStart("five_years", "2026-08-31") === "2021-08-31" && ChartMath.rangeStart("three_years", "2026-11-30") === "2023-11-30"
    && ChartMath.rangeStart("five_years", "2026-05-31") === "2021-05-31" && ChartMath.rangeStart("three_years", "2027-02-28") === "2024-02-28");
  ok("a year, a quarter, a month and a week start as before, whatever is between them and the whole history",
    ChartMath.rangeStart("year", "2028-02-29") === "2027-02-28" && ChartMath.rangeStart("quarter", "2026-05-31") === "2026-02-28");
  const jumps = ChartMath.jumpPoints([["a", 1], ["b", 3, 2], ["c", 4], ["d", 5, null], ["e", 6, 6]]);
  ok("a point with the value before its day's moves is preceded by a point of that value on its own day, only to draw the path: the level run, then straight up or down",
    same(jumps, [["a", 1], ["b", 2], ["b", 3, 2], ["c", 4], ["d", 5, null], ["e", 6], ["e", 6, 6]]));
  ok("a third item of null, or none, inserts nothing, an empty series is empty, and the points are left as they were", (() => {
    const own = [["a", 1], ["b", 3, 2]], was = JSON.stringify(own);
    ChartMath.jumpPoints(own);
    return JSON.stringify(own) === was && same(ChartMath.jumpPoints([]), []) && same(ChartMath.jumpPoints([["a", 1, null]]), [["a", 1, null]]);
  })());
  ok("a jump is straight in a run which the range opened: the point which opens the run keeps its third item, a point carried from before the range has none",
    same(ChartMath.jumpPoints(ChartMath.clipPoints([["2026-11-01", 1], ["2026-11-15", 2, 1.5], ["2026-11-27", 4]], "2026-11-10")), [["2026-11-10", 1], ["2026-11-15", 1.5], ["2026-11-15", 2, 1.5], ["2026-11-27", 4]]));
  const day = (iso) => Date.UTC(...iso.split("-").map((v, i) => i === 1 ? v - 1 : +v));
  const labelled = (e) => e && e.times.map(t => new Date(t).toISOString().slice(0, 7)).join();
  ok("three years of a phone's width, 322 pixels: a label a year, in January",
    labelled(ChartMath.monthTicks(day("2023-11-01"), day("2026-11-01"), 322)) === "2024-01,2025-01,2026-01" && ChartMath.monthTicks(day("2023-11-01"), day("2026-11-01"), 322).every === 12);
  ok("a year at 322 pixels: every third month from January; at 1232 pixels: every month, from the month of the first day",
    labelled(ChartMath.monthTicks(day("2025-11-01"), day("2026-11-01"), 322)) === "2026-01,2026-04,2026-07,2026-10"
    && ChartMath.monthTicks(day("2025-11-01"), day("2026-11-01"), 1232).times.length === 12 && ChartMath.monthTicks(day("2025-11-01"), day("2026-11-01"), 1232).every === 1);
  ok("a month which begins on the last day of the period is not named, its label would run off the chart: 1 November 2026 ends the year above, and October is the last; one day earlier it is named",
    labelled(ChartMath.monthTicks(day("2025-11-01"), day("2026-11-01"), 1232)).endsWith("2026-10") && labelled(ChartMath.monthTicks(day("2025-11-01"), day("2026-11-01"), 322)).endsWith("2026-10")
    && labelled(ChartMath.monthTicks(day("2025-10-31"), day("2026-10-31"), 1232)).endsWith("2026-10") && labelled(ChartMath.monthTicks(day("2025-11-01"), day("2026-11-20"), 1232)).endsWith("2026-11"));
  ok("five years at 1232 pixels: January and July; at 322 pixels the months do not fit and the axis names years (none)",
    labelled(ChartMath.monthTicks(day("2021-11-27"), day("2026-11-27"), 1232)) === "2022-01,2022-07,2023-01,2023-07,2024-01,2024-07,2025-01,2025-07,2026-01,2026-07"
    && ChartMath.monthTicks(day("2021-11-27"), day("2026-11-27"), 322) === null);
  ok("a period of two months or less, and one of more than six years, have no months (days, years)",
    ChartMath.monthTicks(day("2026-01-01"), day("2026-03-03"), 1232) === null && ChartMath.monthTicks(day("2026-01-01"), day("2026-03-05"), 1232) !== null
    && ChartMath.monthTicks(day("2019-01-01"), day("2026-01-01"), 5000) === null);
  ok("on thousands of periods and widths the months are the first of a month, January is one of them whenever the step is a year, a label is within the period and 16 pixels from its end, and two are at least 62 pixels apart", (() => {
    let seed = 7;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for(let n = 0; n < 4000; n++) {
      const x0 = Date.UTC(2015, 0, 1) + Math.floor(rand() * 3650) * 86400000, span = 1 + Math.floor(rand() * 2600), x1 = x0 + span * 86400000, w = 230 + Math.floor(rand() * 1100);
      const m = ChartMath.monthTicks(x0, x1, w);
      if(!m) { if(span > 62 && span <= 2200 && [1, 2, 3, 6, 12].some(e => e * 30.44 / span * w >= 70)) return false; continue; }
      if(span <= 62 || span > 2200 || ![1, 2, 3, 6, 12].includes(m.every)) return false;
      for(const [i, t] of m.times.entries()) {
        const d = new Date(t);
        if(d.getUTCDate() !== 1 || d.getUTCMonth() % m.every !== 0 || t < x0 || (x1 - t) / (x1 - x0) * w < 16) return false;
        if(i && (t - m.times[i - 1]) / (x1 - x0) * w < 62) return false;
      }
    }
    return true;
  })());
  const axis = ChartMath.axisRange(18966, 20350);
  ok("a zoomed axis holds the values closely", axis.lo <= 18966 && axis.hi >= 20350 && axis.lo > 18000 && axis.hi < 21500);
  ok("its steps are even and end at the limits", axis.ticks[0] === axis.lo && axis.ticks.at(-1) === axis.hi
    && axis.ticks.every((t, i) => !i || near(t - axis.ticks[i - 1], axis.step)));
  const flat = ChartMath.axisRange(500, 500);
  ok("a flat line still gets an axis", flat.hi > flat.lo);
  const top = ChartMath.niceMax;
  ok("an axis from zero ends at a round limit", [[1, 1], [7, 8], [13, 15], [101, 120], [1000, 1000], [2400, 2500],
    [8.5, 10], [270000, 300000]].every(([v, limit]) => near(top(v), limit, 1e-9)) && near(top(0.03), 0.03, 1e-9));
  ok("an axis with nothing above zero ends at 1", [0, -5, NaN, undefined].every(v => top(v) === 1));
}

// ---------------------------------------------------------------- put in vs worth: the day and the price of the opening stock
{
  const TO = "2026-01-10";
  /** A wallet of hand-made instruments, `more` given to the file; equities in bucket e, metals in bucket m, a dollar worth 1/2 euro. */
  const make = (assets, more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { fx: { USD: 2 } },
    categories: { equities: { target_pct: 50, buy: true }, metals: { target_pct: 50, buy: false } },
    buckets: { e: { category: "equities", target_pct_in_category: 100 }, m: { category: "metals", target_pct_in_category: 100 } },
    assets: assets.map(a => ({ currency: "EUR", price_updated: "2026-01-02", category: "equities", bucket: "e", name: a.id, ...a })), ...more });
  const stock = (more = {}) => ({ id: "a", opening_quantity: 3, price: 99, bought: "2026-01-05", paid: 10, ...more });
  const priced = (d, id, prices) => { for(const [day, close] of Object.entries(prices)) WalletHistory.addPrice(d, id, day, null, close); return d; };
  const buy = (d, id, date, quantity, price, type = "buy") => d.transactions.push({ id: `t${d.transactions.length}`, date, asset_id: id, type, quantity, price, fee: 0 });
  const rows = (days) => days.map(x => [x.date, x.invested, x.value]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const d = priced(make([stock()]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  ok("an opening quantity enters the history on the day it was bought, at the price paid, with no transaction at all",
    same(rows(WalletHistory.portfolio(d, "equities", TO)), [["2026-01-05", 30, 36], ["2026-01-08", 30, 45], ["2026-01-10", 30, 297]]));
  const unpaid = priced(make([stock({ paid: null })]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  ok("without a price paid it costs its quantity at the price known on the day it enters",
    same(rows(WalletHistory.portfolio(unpaid, "equities", TO))[0], ["2026-01-05", 36, 36]));
  const zero = make([stock({ paid: 0 })]);
  ok("a price paid of 0 is a price", WalletHistory.portfolio(zero, "equities", TO)[0].invested === 0);
  const dollars = priced(make([stock({ currency: "USD", paid: 8 })], { fx_history: { "2026-01-05": { USD: 4 } } }), "a", { "2026-01-05": 12 });
  ok("the price paid is in the instrument's currency, and its cost at the rate of the day the quantity enters",
    same(rows(WalletHistory.portfolio(dollars, "equities", TO))[0], ["2026-01-05", 6, 9]));

  const early = priced(make([stock()]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  buy(early, "a", "2026-01-03", 1, 20);
  const first = WalletHistory.portfolio(early, "equities", TO);
  ok("a transaction before the day bought makes the quantity enter on the day of that transaction",
    first[0].date === "2026-01-03" && first[0].invested === 50 && first[0].value === null && first[1].value === 48 && first.length === 4);
  // the days before the first price stored: held, and worth nothing known (null); the cost is a number all the same
  const late = priced(make([stock({ bought: "2026-01-03" })]), "a", { "2026-01-08": 15, "2026-01-09": 16 });
  ok("by hand: 3 units bought on the 3rd at 10 have no worth on the 3rd, a day before the first price stored (the 8th), and 45, 48 and, on the last day, the price entered 99, 297, from then on; what was put in is 30 on every day",
    same(rows(WalletHistory.portfolio(late, "equities", TO)), [["2026-01-03", 30, null], ["2026-01-08", 30, 45], ["2026-01-09", 30, 48], ["2026-01-10", 30, 297]]));
  ok("the day of the first price stored has its worth, that price being of that day", WalletHistory.portfolio(late, "equities", TO)[1].value === 45);
  ok("the last day has a worth, though the only price stored is of a day after it: the price entered, as the table counts it, 297", (() => {
    const w = priced(make([stock({ bought: "2026-01-03" })]), "a", { "2026-01-11": 15 });
    const days = WalletHistory.portfolio(w, "equities", TO);
    return same(rows(days), [["2026-01-03", 30, null], ["2026-01-10", 30, 297]]);
  })());
  ok("an instrument with no price stored is worth the price entered on every day, as before: 3 at 99 are 297 on the 3rd and on the last",
    same(rows(WalletHistory.portfolio(make([stock({ bought: "2026-01-03" })]), "equities", TO)), [["2026-01-03", 30, 297], ["2026-01-10", 30, 297]]));
  ok("what was put in is the same with or without the prices stored, a price paid being a price and a cost counted at the price known too: the cost of an opening quantity of no price paid is the first price stored, 3 * 15",
    (() => {
      const w = priced(make([stock({ bought: "2026-01-03", paid: null })]), "a", { "2026-01-08": 15 });
      return same(rows(WalletHistory.portfolio(w, "equities", TO)), [["2026-01-03", 45, null], ["2026-01-08", 45, 45], ["2026-01-10", 45, 297]]);
    })());
  ok("one instrument with no worth known makes the day one with none, whatever the others are worth: a second with no price stored and 297 does not make 297 of it",
    (() => {
      const w = priced(make([stock({ bought: "2026-01-03" }), { id: "b", opening_quantity: 1, price: 50, bought: "2026-01-03", paid: 40 }]), "a", { "2026-01-08": 15 });
      return same(rows(WalletHistory.portfolio(w, "equities", TO)), [["2026-01-03", 70, null], ["2026-01-08", 70, 95], ["2026-01-10", 70, 347]]);
    })());
  ok("an instrument sold before its first price stored has a worth of what is held on the days after the sale: 0 of it", (() => {
    const w = priced(make([stock({ opening_quantity: 0, bought: null, paid: null })]), "a", { "2026-01-08": 15 });
    buy(w, "a", "2026-01-03", 2, 20);
    buy(w, "a", "2026-01-04", 2, 21, "sell");
    return same(rows(WalletHistory.portfolio(w, "equities", TO)), [["2026-01-03", 40, null], ["2026-01-04", 0, 0], ["2026-01-08", 0, 0], ["2026-01-10", 0, 0]]);
  })());
  ok("a category's history says nothing of another's instruments: the instrument of another category with no price stored before the day does not make a day of this one's null", (() => {
    const w = priced(make([stock({ bought: "2026-01-03", category: "metals", bucket: "m" }), { id: "c", opening_quantity: 1, price: 70, bought: "2026-01-03", paid: 60 }]), "a", { "2026-01-08": 15 });
    return WalletHistory.portfolio(w, "equities", TO)[0].value === 70 && WalletHistory.portfolio(w, "metals", TO)[0].value === null && WalletHistory.portfolio(w, null, TO)[0].value === null;
  })());
  ok("what was put in, of the history of the whole wallet, is 30 with the prices stored or without them", (() => {
    const a = WalletHistory.portfolio(late, null, TO).map(x => x.invested), b = WalletHistory.portfolio(make([stock({ bought: "2026-01-03" })]), null, TO).map(x => x.invested);
    return a[0] === 30 && a.at(-1) === 30 && b[0] === 30 && b.at(-1) === 30;
  })());
  const sold = priced(make([stock({ opening_quantity: 4 })]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  buy(sold, "a", "2026-01-08", 1, 20, "sell");
  ok("a sale takes its share of what the opening quantity cost out, and the sale of all of it all",
    WalletHistory.portfolio(sold, "equities", TO).find(x => x.date === "2026-01-08").invested === 30
    && (buy(sold, "a", "2026-01-09", 3, 20, "sell"), WalletHistory.portfolio(sold, "equities", TO).at(-1).invested === 0));

  const two = priced(make([stock(), { id: "b", opening_quantity: 2, price: 7, bought: null, paid: null }]), "a", { "2026-01-05": 12 });
  const both = WalletHistory.portfolio(two, "equities", TO);
  ok("an opening quantity with no day enters on the first day of the history, which the earliest day bought begins",
    both[0].date === "2026-01-05" && both[0].invested === 44 && both[0].value === 36 + 14);
  const later = priced(make([stock(), { id: "b", opening_quantity: 2, price: 7, bought: "2026-01-08", paid: 20 }]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  ok("each opening quantity enters on the day it was bought: one bought later joins the history on its day, with its own cost",
    same(rows(WalletHistory.portfolio(later, "equities", TO)), [["2026-01-05", 30, 36], ["2026-01-08", 70, 59], ["2026-01-10", 70, 311]]));
  const plain = make([{ id: "a", opening_quantity: 2, price: 99 }]);
  priced(plain, "a", { "2026-01-05": 10 });
  buy(plain, "a", "2026-01-05", 1, 20);
  ok("a wallet with no day and no price of purchase is counted as before: the opening quantity from the first transaction on",
    same(rows(WalletHistory.portfolio(plain, "equities", TO))[0], ["2026-01-05", 40, 30]));

  const another = make([stock(), { id: "m1", category: "metals", bucket: "m", opening_quantity: 1, price: 50, bought: "2026-01-02", paid: 40 }]);
  priced(another, "a", { "2026-01-05": 12 });
  const everything = WalletHistory.portfolio(another, null, TO), metalsOnly = WalletHistory.portfolio(another, "metals", TO);
  ok("a category of null counts every instrument: the history begins with the earliest of them, and sums those of the categories",
    everything[0].date === "2026-01-02" && everything.at(-1).invested === 70 && everything.at(-1).value === 297 + 50
    && WalletHistory.portfolio(another, "equities", TO).at(-1).invested + metalsOnly.at(-1).invested === 70);
  ok("one category's history begins with its own first day", WalletHistory.portfolio(another, "equities", TO)[0].date === "2026-01-05"
    && metalsOnly[0].date === "2026-01-02");
  ok("there is no history without a transaction or a day an opening quantity was bought, and a day with no quantity bought does not begin one",
    !WalletHistory.portfolio(make([stock({ bought: null })]), "equities", TO).length
    && !WalletHistory.portfolio(make([stock({ opening_quantity: 0 })]), "equities", TO).length
    && !WalletHistory.portfolio(make([]), null, TO).length);
  ok("a day bought after the last day asked for does not count", !WalletHistory.portfolio(d, "equities", "2026-01-04").length
    && WalletHistory.portfolio(d, "equities", "2026-01-05").length === 1);
  ok("a day with a time after it is read as its day", WalletHistory.portfolio(make([stock({ bought: "2026-01-05T09:30" })]), "equities", TO)[0].date === "2026-01-05");

  // ---- an opening quantity bought after the last day of the history is not in it
  const future = priced(make([stock(), { id: "b", opening_quantity: 2, price: 7, bought: "2026-01-12", paid: 20 },
    { id: "c", opening_quantity: 1, price: 9, bought: null, paid: 4 }]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  ok("a day bought after the last day keeps the quantity out of the history up to it, beside other instruments, and out of its sums too",
    same(rows(WalletHistory.portfolio(future, "equities", TO)), [["2026-01-05", 34, 36 + 9], ["2026-01-08", 34, 45 + 9], ["2026-01-10", 34, 297 + 9]]));
  ok("it enters on the day itself where that is the last day, and with the quantity of the others when the history reaches it",
    same(rows(WalletHistory.portfolio(future, "equities", "2026-01-12")).at(-1), ["2026-01-12", 74, 297 + 9 + 14])
    && !rows(WalletHistory.portfolio(future, "equities", "2026-01-11")).flat().includes(74));
  const only = make([{ id: "b", opening_quantity: 2, price: 7, bought: "2026-01-12", paid: 20 }, { id: "c", opening_quantity: 1, price: 9, bought: null, paid: 4 }]);
  ok("with no other day to begin on it has no history, whatever the other quantities with no day are",
    !WalletHistory.portfolio(only, "equities", TO).length && WalletHistory.portfolio(only, "equities", "2026-01-12").length === 1);
  const traded = priced(make([stock({ bought: "2026-01-12" })]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  buy(traded, "a", "2026-01-08", 1, 20);
  ok("a transaction before the day bought, within the history, brings the quantity in on the day of that transaction",
    same(rows(WalletHistory.portfolio(traded, "equities", TO)), [["2026-01-08", 50, 60], ["2026-01-10", 50, 396]]));

  const odd = make([stock(), { id: "toString", category: "metals", bucket: "m", opening_quantity: 1, price: 50, bought: "2026-01-02", paid: 40 }]);
  buy(odd, "toString", "2026-01-03", 1, 45);
  ok("an instrument called like something every object has is of its category alone: a transaction of it is not one of another",
    same(rows(WalletHistory.portfolio(odd, "equities", TO)), rows(WalletHistory.portfolio(make([stock()]), "equities", TO)))
    && WalletHistory.portfolio(odd, "metals", TO)[0].date === "2026-01-02" && WalletHistory.portfolio(odd, "metals", TO).at(-1).invested === 85);

  // ---- what was put in, on the days of the history
  const hist = make([{ id: "a", opening_quantity: 0, price: 10 }], { history: ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-09", "2026-01-20"]
    .map(date => ({ date, investments: 1, cash: 1, house_equity: 0, mortgage: 0, net_worth: 2 })) });
  buy(hist, "a", "2026-01-05", 2, 10);
  buy(hist, "a", "2026-01-07", 2, 20);
  buy(hist, "a", "2026-01-09", 1, 50, "sell");
  ok("for each day of the history, what the moves put in up to it: purchases less sales, 0 before them",
    same(WalletHistory.contributed(hist), [["2026-01-02", 0], ["2026-01-05", 20], ["2026-01-06", 20], ["2026-01-07", 60], ["2026-01-09", 10], ["2026-01-20", 10]]
      .map(([date, contributed]) => ({ date, contributed }))));
  const timed = make([{ id: "a", opening_quantity: 0, price: 10 }], { history: [{ date: "2026-01-05", investments: 1, cash: 1, house_equity: 0, mortgage: 0, net_worth: 2 }] });
  buy(timed, "a", "2026-01-05T10:00", 2, 10);
  ok("a purchase with a time counts on its day", WalletHistory.contributed(timed)[0].contributed === 20);
  const mixed = make([{ id: "a", opening_quantity: 0, price: 10 }, { id: "m1", category: "metals", bucket: "m", opening_quantity: 0, price: 50 }],
    { history: ["2026-01-05", "2026-01-06", "2026-01-20"].map(date => ({ date, investments: 1, cash: 1, house_equity: 0, mortgage: 0, net_worth: 2 })) });
  buy(mixed, "a", "2026-01-05", 1, 10);
  buy(mixed, "m1", "2026-01-06", 2, 40);
  ok("what was put in is that of every instrument, whatever its category: the first one of the wallet does not settle it",
    same(WalletHistory.contributed(mixed).map(x => x.contributed), [10, 90, 90]));
  const opened = make([stock()], { history: [{ date: "2026-01-04" }, { date: "2026-01-05" }].map(h => ({ ...h, investments: 1, cash: 1, house_equity: 0, mortgage: 0, net_worth: 2 })) });
  ok("an opening quantity counts from the day it was bought", same(WalletHistory.contributed(opened).map(x => x.contributed), [0, 30]));
  ok("with no history there are no days, and with nothing put in every day has 0", !WalletHistory.contributed(make([stock()])).length
    && WalletHistory.contributed(make([], { history: [{ date: "2026-01-05", investments: 0, cash: 0, house_equity: 0, mortgage: 0, net_worth: 0 }] }))[0].contributed === 0);
}

// ---------------------------------------------------------------- the money put in from outside
{
  const DAYS = ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-09", "2026-01-20"];
  /** A wallet of two accounts (1000 and 0 euros, as they stand) and one share of 10 euros, with a snapshot on each of the days; `more` is given to the file. */
  const make = (more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { fx: { USD: 2 } },
    categories: { equities: { target_pct: 100, buy: true } }, buckets: { e: { category: "equities", target_pct_in_category: 100 } },
    assets: [{ id: "a", name: "a", category: "equities", bucket: "e", currency: "EUR", price: 10, price_updated: "2026-01-02" }],
    cash: [{ id: "acc", name: "Acc", amount: 1000 }, { id: "two", name: "Two", amount: 0 }],
    history: DAYS.map(date => ({ date, investments: 0, cash: 0, house_equity: 0, mortgage: 0, net_worth: 0 })), ...more });
  const series = (d) => WalletHistory.contributed(d).map(x => x.contributed);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const move = (d, accountId, amount, date) => Cash.record(d, { accountId, amount, date });
  const trade = (d, t) => Transactions.record(d, { assetId: "a", type: "buy", quantity: 1, price: 10, ...t });
  const baseline = series(make());
  ok("a wallet with nothing but its accounts has put in what they held, on every day", same(baseline, DAYS.map(() => 1000)));

  const dep = make();
  move(dep, "acc", 300, "2026-01-06");
  ok("a deposit of X raises it by X, from its day", same(series(dep), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-06" ? 300 : 0))), JSON.stringify(series(dep)));
  const out = make();
  move(out, "acc", -200, "2026-01-07");
  ok("a withdrawal lowers it by what was taken, from its day", same(series(out), baseline.map((v, i) => v - (DAYS[i] >= "2026-01-07" ? 200 : 0))));

  // a share bought on the 5th for 20 with no account in the way is money from outside; sold on the 7th, its money put on an account, nothing moves
  const sold = make();
  trade(sold, { quantity: 2, date: "2026-01-05" });
  const before = series(sold);
  ok("a purchase with no account named raises it by its cost", same(before, baseline.map((v, i) => v + (DAYS[i] >= "2026-01-05" ? 20 : 0))));
  trade(sold, { type: "sell", quantity: 2, price: 15, date: "2026-01-07", proceeds: "acc" });
  const after = series(sold);
  ok("a sale whose money is put on an account changes nothing, and the money is on the account", same(after, before) && after[3] === after[2] && sold.cash[0].amount === 1030, JSON.stringify(after));
  const by = make();
  trade(by, { quantity: 2, date: "2026-01-05" });
  trade(by, { type: "sell", quantity: 2, price: 15, date: "2026-01-07" });
  move(by, "acc", 30, "2026-01-07");
  ok("so does a sale and a deposit of its money by hand: the same days as the sale with an account", same(series(by), after));
  const gone = make();
  trade(gone, { quantity: 2, date: "2026-01-05" });
  trade(gone, { type: "sell", quantity: 2, price: 15, date: "2026-01-07" });
  ok("a sale whose money goes nowhere takes it out of what was put in: 30 less from the 7th", same(series(gone), before.map((v, i) => v - (DAYS[i] >= "2026-01-07" ? 30 : 0))));
  const priceless = make();
  trade(priceless, { quantity: 2, date: "2026-01-05" });
  WalletHistory.addPrice(priceless, "a", "2026-01-06", null, 12);
  trade(priceless, { type: "sell", quantity: 1, price: 0, date: "2026-01-07" });
  ok("a sale with no price counts at the instrument's price of its day: the last stored one, 12", series(priceless)[3] === series(priceless)[2] - 12, JSON.stringify(series(priceless)));

  const paid = make();
  trade(paid, { quantity: 2, date: "2026-01-05" });
  move(paid, "acc", -20, "2026-01-05");
  ok("a purchase paid by a withdrawal from an account changes nothing", same(series(paid), baseline));
  const between = make();
  move(between, "acc", -100, "2026-01-06");
  move(between, "two", 100, "2026-01-06");
  ok("a transfer between two accounts in one currency changes nothing", same(series(between), baseline));
  const across = make({ cash: [{ id: "acc", name: "Acc", amount: 1000 }, { id: "usd", name: "Usd", currency: "USD", amount: 0 }] });
  const crossBase = series(across);
  move(across, "acc", -100, "2026-01-06");
  move(across, "usd", 200, "2026-01-06");
  ok("and one between accounts in two currencies at the same rate: 100 euros are 200 dollars at 2", same(series(across), crossBase));

  // the deposit of a home: 500 euros from the account on the 6th; the deed on the 7th, 3000 less a loan of 2000 is 1000, 500 more from the account
  const homeLoan = (d) => { Object.assign(d.house, { purchase_price: 3000, value: 3000, deposit_paid: 500, deposit_date: "2026-01-06" }); d.mortgage.amount = 2000; return d; };
  const home = homeLoan(make());
  ok("the deposit of the home counts from the day it was paid", same(series(home), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-06" ? 500 : 0))));
  move(home, "acc", -500, "2026-01-06");
  ok("a deposit paid from an account changes nothing", same(series(home), baseline));
  Object.assign(home.house, { deed_date: "2026-01-07" });
  move(home, "acc", -500, "2026-01-07");
  ok("a deed which takes a part from an account changes nothing: the price less the loan, 1000, is the 500 of the deposit and the 500 of the account", same(series(home), baseline));
  home.house.value = 4000;
  ok("a home which gains in value puts nothing in", same(series(home), baseline));
  const repaid = homeLoan(make());
  repaid.house.deed_date = "2026-01-07";
  repaid.mortgage.events.push({ id: "p", date: "2026-01-09", type: "payment", amount: 300, interest: 0, principal: 300, note: "" });
  ok("what is repaid of the loan is money put in: 300 more from the day of the payment", same(series(repaid), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-07" ? 1000 : DAYS[i] >= "2026-01-06" ? 500 : 0) + (DAYS[i] >= "2026-01-09" ? 300 : 0))), JSON.stringify(series(repaid)));
  // a loan of 2000 at 3% for the first payment, 7.2% after it: the interest of the first is 5 (balance 1705), of the second 1705 at 7.2% is 10.23, so 289.77 repaid (1415.23)
  const changing = homeLoan(make());
  changing.house.deed_date = "2026-01-07";
  Object.assign(changing.mortgage, { rate_pct: 3, term_months: 12, first_payment_date: "2026-01-09", fixed_months: 1, variable_rate_pct: 7.2 });
  changing.mortgage.events.push({ id: "p1", date: "2026-01-09", type: "payment", amount: 300, note: "" }, { id: "p2", date: "2026-01-20", type: "payment", amount: 300, note: "" });
  ok("what is put in after the deed is the price less the balance of the schedule with its change of rate: on the day after the change 3000 less 1415.23, not less the 1409.26 of one rate",
    same(series(changing), [1000, 1000, 1500, 2000, 2295, 2584.77]) && !same(series(changing), series({ ...changing, mortgage: { ...changing.mortgage, fixed_months: null, variable_rate_pct: null } })),
    JSON.stringify(series(changing)));
  const unhomed = homeLoan(make({ parts: ["cash", "emergency"] }));
  ok("a project which keeps no loan has no home in it", same(series(unhomed), baseline));

  const earned = make();
  earned.cash[0].amount += 50;
  earned.cash_log.push({ id: "i", date: "2026-01-06", account_id: "acc", amount: 50, note: "interest", own: false });
  ok("interest which is not money from outside changes nothing", same(series(earned), baseline));
  earned.cash_log[0].own = true;
  ok("the same movement as money from outside raises it by 50, from its day", same(series(earned), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-06" ? 50 : 0))));

  // what the instruments do inside the wallet
  const adjusted = make();
  trade(adjusted, { quantity: 4, price: 10, date: "2026-01-05" });
  trade(adjusted, { type: "adjust", quantity: -1, date: "2026-01-07", price: 0 });
  trade(adjusted, { type: "adjust", quantity: 2, date: "2026-01-09", price: 0 });
  ok("an adjustment down takes its share of the cost out (a quarter of 40), and one up brings nothing", same(series(adjusted), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-09" ? 30 : DAYS[i] >= "2026-01-07" ? 30 : DAYS[i] >= "2026-01-05" ? 40 : 0))), JSON.stringify(series(adjusted)));
  const priced = make();
  WalletHistory.addPrice(priced, "a", "2026-01-05", null, 50);
  WalletHistory.addPrice(priced, "a", "2026-01-09", null, 80);
  trade(priced, { quantity: 2, price: 10, date: "2026-01-05" });
  ok("a rise in the price puts nothing in: the days of other prices are what the purchase was", same(series(priced), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-05" ? 20 : 0))));
  const fee = make();
  trade(fee, { quantity: 2, fee: 1, date: "2026-01-05" });
  trade(fee, { type: "sell", quantity: 1, price: 30, fee: 2, date: "2026-01-07" });
  ok("a purchase counts with its fee, and a sale less its fee", same(series(fee).slice(1, 4), [1021, 1021, 993]), JSON.stringify(series(fee)));
  const dollars = make();
  dollars.assets[0].currency = "USD";
  dollars.fx_history = { "2026-01-05": { USD: 2 }, "2026-01-07": { USD: 4 } };
  trade(dollars, { quantity: 1, price: 40, date: "2026-01-05" });
  trade(dollars, { quantity: 1, price: 40, date: "2026-01-09" });
  ok("a purchase counts at the rate of its own day: 40 dollars are 20 euros on the 5th and 10 on the 9th", same(series(dollars).slice(1, 6), [1020, 1020, 1020, 1030, 1030]), JSON.stringify(series(dollars)));

  // a transaction in a currency other than its instrument's: the instrument is in dollars, the transaction in zloty; 1 euro is 2 dollars and 4 zloty on the
  // 5th, 4 dollars and 8 zloty from the 9th, and 5 dollars and 10 zloty today, so that no day's rate can stand for another's
  const crossed = () => {
    const d = make({ settings: { fx: { USD: 5, PLN: 10 } }, fx_history: { "2026-01-05": { USD: 2, PLN: 4 }, "2026-01-09": { USD: 4, PLN: 8 } },
      assets: [{ id: "a", name: "a", category: "equities", bucket: "e", currency: "USD", price: 10, price_updated: "2026-01-02" }] });
    return d;
  };
  const inDollars = (d) => trade(d, { quantity: 2, price: 20, date: "2026-01-05", updatePrice: false }); // 40 dollars at 2 are 20 euros on the 5th
  const bought = crossed();
  trade(bought, { quantity: 1, price: 40, currency: "PLN", date: "2026-01-05" });
  ok("a purchase in zloty of an instrument in dollars is counted at the zloty of its day: 40 zloty at 4 to the euro are 10 euros on the 5th (the dollar's 2 would give 20)",
    same(series(bought), [1000, 1010, 1010, 1010, 1010, 1010]), JSON.stringify(series(bought)));
  const soldPriced = crossed();
  inDollars(soldPriced);
  trade(soldPriced, { type: "sell", quantity: 1, price: 80, currency: "PLN", date: "2026-01-09" });
  ok("a sale in zloty of an instrument in dollars is counted at the zloty of its day: 80 zloty at 8 to the euro are 10 euros out on the 9th, of the 20 in (the dollar's 4 would give 20)",
    same(series(soldPriced), [1000, 1020, 1020, 1020, 1010, 1010]), JSON.stringify(series(soldPriced)));
  const soldPriceless = crossed();
  inDollars(soldPriceless);
  trade(soldPriceless, { type: "sell", quantity: 1, price: 0, currency: "PLN", date: "2026-01-09" });
  ok("a sale with no price, whatever currency it names, is the instrument's price of the day in the instrument's currency: 10 dollars at 4 to the euro are 2.5 euros out on the 9th (the zloty's 8 would give 1.25)",
    same(series(soldPriceless), [1000, 1020, 1020, 1020, 1017.5, 1017.5]), JSON.stringify(series(soldPriceless)));

  const opening = make({ assets: [{ id: "a", name: "a", category: "equities", bucket: "e", currency: "EUR", price: 10, opening_quantity: 3, paid: 8, price_updated: "2026-01-02" }] });
  ok("an opening quantity with no day enters, at the price paid, on the first day of the history", same(series(opening), baseline.map(v => v + 24)));
  opening.assets[0].bought = "2026-01-06";
  ok("one with the day it was bought enters on it", same(series(opening), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-06" ? 24 : 0))));
  const foreign = make({ cash: [{ id: "usd", name: "Usd", currency: "USD", amount: 100 }] });
  foreign.fx_history = { "2026-01-02": { USD: 4 }, "2026-01-07": { USD: 8 } }; // today's rate is another: 2
  move(foreign, "usd", 100, "2026-01-06");
  move(foreign, "usd", 100, "2026-01-09");
  ok("an account in dollars: the opening balance of 100 at the rate of the first day, each movement at the rate of its own: 25 euros, 25 more, 12.5 more", same(series(foreign), [25, 25, 50, 50, 62.5, 62.5]), JSON.stringify(series(foreign)));

  // what a broker's import keeps inside its account
  const inner = make();
  inner.transactions.push({ id: "xtb-1-buy", date: "2026-01-05", asset_id: "a", type: "buy", quantity: 2, price: 10, currency: null, fee: 0, note: "XTB" },
    { id: "xtb-2-buy", date: "2026-01-06", asset_id: "a", type: "buy", quantity: 1, price: 10, currency: null, fee: 0, note: "XTB transfer" },
    { id: "xtb-1-sell", date: "2026-01-07", asset_id: "a", type: "sell", quantity: 1, price: 15, currency: null, fee: 0, note: "XTB" });
  ok("what the import of a broker's export bought and sold inside the account puts in nothing, a lot which came over from another broker its cost", same(series(inner), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-06" ? 10 : 0))), JSON.stringify(series(inner)));
  const reset = make();
  reset.transactions.push({ id: "xtb-2-buy", date: "2026-01-06", asset_id: "a", type: "buy", quantity: 1, price: 10, currency: null, fee: 0, note: "XTB" });
  trade(reset, { date: "2026-01-06" });
  ok("a purchase of one's own of a lot id which looks like the import's is not the import's: the id is what says so", same(series(reset), baseline.map((v, i) => v + (DAYS[i] >= "2026-01-06" ? 10 : 0))));
}

// ---------------------------------------------------------------- bonds counted from the rates entered
{
  const ON = "2025-07-11";
  /** A wallet of a share and an EDO bought on 2024-01-10 (ten units, rates of 7 and 5, a price entered of 90), at 4 zlotys to the euro. */
  const held = (rates = [7, 5]) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { PLN: 4 } },
    categories: { equities: { target_pct: 60, buy: true }, bonds: { target_pct: 40, buy: false } },
    buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" } },
    assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 10 },
      { id: "x", name: "X", category: "bonds", bucket: "o", currency: "PLN", opening_quantity: 10, price: 90, bond_kind: "EDO", bought: "2024-01-10", paid: 100, bond_rates: rates }] });

  const d = held();
  WalletHistory.upsertSnapshot(d, ON);
  ok("the snapshot of a day counts a bond at the price of that day: 1096.70 zlotys, 274.18 euros at 4 to the euro, and the category and the investments with it",
    d.history.length === 1 && d.history[0].date === ON && d.history[0].cat_bonds === 274.18 && d.history[0].investments === 284.18 && d.history[0].net_worth === 284.18, JSON.stringify(d.history));
  WalletHistory.upsertSnapshot(d, "2025-01-10");
  ok("another day another price: 107 a unit on 2025-01-10, and the history stays by date", d.history.map(h => h.date).join() === "2025-01-10," + ON && d.history[0].cat_bonds === 267.5);
  const today = held();
  WalletHistory.upsertSnapshot(today);
  ok("with no day it is today's", today.history[0].date === Dates.today() && today.history[0].cat_bonds === Math.round(Series.price(today.assets[1], Dates.today()) * 10 / 4 * 100) / 100);

  // a rebuilt history: the days are those of the stored prices, a bond is counted at the prices of its day
  const r = held();
  for(const [day, close] of [["2024-07-10", 11], ["2025-01-10", 12], [ON, 13]]) WalletHistory.addPrice(r, "e", day, null, close);
  ok("a history rebuilt counts a bond at the price of each day: 103.48 a unit on 2024-07-10, 107 on 2025-01-10, 109.67 on 2025-07-11, whatever price is stored or entered for it", WalletHistory.rebuild(r, "2024-01-01", "2026-01-01") === 3
    && r.history.map(h => h.cat_bonds).join() === [1034.8 / 4, 267.5, 1096.7 / 4].map(x => Math.round(x * 100) / 100).join()
    && r.history.map(h => h.investments).join() === [11 + 258.7, 12 + 267.5, 13 + 274.18].join(), JSON.stringify(r.history));
  const stored = held();
  stored.prices.x = { "2024-07-10": [null, 50], "2025-01-10": [null, 51] };
  WalletHistory.addPrice(stored, "e", "2024-07-10", null, 11);
  WalletHistory.rebuild(stored, "2024-01-01", "2026-01-01");
  ok("a price stored for a bond counted from rates is not used", stored.history.map(h => h.cat_bonds).join() === "258.7,267.5");
  const bare = held([]);
  bare.prices.x = { "2024-07-10": [null, 50] };
  WalletHistory.rebuild(bare, "2024-01-01", "2026-01-01");
  ok("one with no rate has the price stored for the day, as before", bare.history.map(h => h.cat_bonds).join() === "125");

  // what was put in against what it is worth: a bond counted from rates is worth what they give, day by day, in euros
  const p = held();
  p.assets[1].bought = "2024-01-10";
  const days = WalletHistory.portfolio(p, "bonds", ON);
  const last = days.at(-1);
  ok("the portfolio of the bonds is counted from the rates: the day of purchase costs 250 euros (10 units at 100, 4 zlotys to the euro) and is worth that, and the last day is worth what the day's price gives",
    days[0].date === "2024-01-10" && days[0].invested === 250 && days[0].value === 250 && last.date === ON && last.invested === 250 && last.value === 274.18, JSON.stringify([days[0], last]));
  const pt = held();
  pt.prices.x = { "2024-07-10": [null, 50], "2025-01-10": [null, 60] };
  const stays = WalletHistory.portfolio(pt, "bonds", ON);
  ok("a price stored or entered for such a bond is not its worth: the days of the stored prices are days of the chart, the worth on them is the rates'", stays.some(x => x.date === "2024-07-10")
    && stays.find(x => x.date === "2024-07-10").value === 258.7 && stays.find(x => x.date === "2025-01-10").value === 267.5 && stays.at(-1).value === 274.18);
  const free = held([]);
  free.prices.x = { "2024-07-10": [null, 50] };
  const unrated = WalletHistory.portfolio(free, "bonds", ON);
  ok("one with no rate is as it was: the price stored for the day, the price entered on the last", unrated.find(x => x.date === "2024-07-10").value === 125 && unrated.at(-1).value === 225);
  ok("all the instruments together count the bond from its rates too", WalletHistory.portfolio(held(), null, ON).at(-1).value === 284.18);

  // the prices stored, by day
  const c = held();
  for(const [day, open, close] of [["2025-01-06", null, 20], ["2025-01-10", 21, null], ["2025-01-14", 22, 23]]) WalletHistory.addPrice(c, "e", day, open, close ?? 99);
  c.prices.e["2025-01-10"] = [21, null];
  const closes = WalletHistory.closes(c);
  ok("the stored price of a day is the close of that day, the last before it where there is none, the first after it where none comes before", closes("e", "2025-01-06") === 20
    && closes("e", "2025-01-08") === 20 && closes("e", "2025-01-12") === 21 && closes("e", "2025-01-14") === 23 && closes("e", "2025-12-31") === 23 && closes("e", "2024-01-01") === 20);
  ok("the opening is the price of a day with no close", closes("e", "2025-01-10") === 21);
  c.prices.nothing = {};
  ok("an instrument with an empty record of prices has none", closes("nothing", "2025-01-10") === null);
  ok("an instrument with no price stored has none, and so has one there is none of; a name every object has is not an instrument", closes("x", "2025-01-10") === null
    && closes("nope", "2025-01-10") === null && closes("toString", "2025-01-10") === null && closes("__proto__", "2025-01-10") === null && closes("constructor", "2025-01-10") === null);
  ok("a day with a time is read as the day, and the function is for the wallet it was made of: prices stored afterwards are read", closes("e", "2025-01-08T10:00") === 20
    && (() => { const f = WalletHistory.closes(c); WalletHistory.addPrice(c, "x", "2025-01-01", null, 77); return f("x", "2025-02-01") === 77; })());
}

// ---------------------------------------------------------------- the rate of a day, and what was put in where a price was paid in another currency
{
  const FX = { "2022-03-10": { PLN: 4.5 }, "2022-03-14": { USD: 1.18, PLN: 4.5559 }, "2022-03-20": { PLN: 4.6 } };
  /** An ounce of gold held in dollars, bought on 14.03.2022 for 5000 in the currency given; the rates now 1.1 dollars and 4.3 zlotys to the euro, those of three days of 2022 stored (or `rates`). */
  const gold = (more = {}, rates = FX, paid = 5000) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { USD: 1.1, PLN: 4.3 } },
    categories: { metals: { target_pct: 100, buy: false } }, buckets: { m: { category: "metals", target_pct_in_category: 100 } }, fx_history: rates,
    assets: [{ id: "g", name: "Gold", category: "metals", bucket: "m", currency: "USD", price: 1900, opening_quantity: 1, bought: "2022-03-14", paid, paid_currency: "PLN", price_updated: "2026-01-02", ...more }] });
  const first = (d) => WalletHistory.portfolio(d, "metals", "2026-01-10")[0].invested;

  ok("what was put in on the first day is the amount paid over the rate of the day bought of the currency it was paid in: 5000 zlotys at 4.5559 are 1097.48 euros", first(gold()) === 1097.48);
  ok("with no rate stored the rate of today is used: 5000 at 4.3 are 1162.79", first(gold({}, {})) === 1162.79);
  ok("with rates of the 10th and of the 20th the last before the day is the rate: 4.5, 1111.11", first(gold({}, { "2022-03-10": { PLN: 4.5 }, "2022-03-20": { PLN: 4.6 } })) === 1111.11);
  ok("with one rate only, of a day after the day bought, that one is: 4.6, 1086.96", first(gold({}, { "2023-01-03": { PLN: 4.6 } })) === 1086.96);
  ok("with the rates of the day bought lacking the zloty, today's rate is used: 1162.79", first(gold({}, { "2022-03-14": { USD: 1.18 } })) === 1162.79);
  ok("a price paid in the instrument's own currency (the file names none) is over the rate of the day of that one: 1500 at 1.18 is 1271.19",
    first(gold({ paid_currency: null }, FX, 1500)) === 1271.19);
  ok("the currency of the purchase may be the euro, which costs 1, or the instrument's own named", first(gold({ paid_currency: "EUR" }, FX, 1500)) === 1500 && first(gold({ paid_currency: "USD" }, FX, 1500)) === 1271.19);
  ok("with no price paid the price known on the day is the cost, in the instrument's currency, whatever currency the file names for the purchase: 1900 dollars at 1.18",
    (() => { const d = gold({ paid: null, paid_currency: "PLN" }); WalletHistory.addPrice(d, "g", "2022-03-14", null, 1900); return first(d) === 1610.17; })());
  ok("the amount counts as many units as are held: 3 ounces for 5000 a unit are three times as much", first(gold({ opening_quantity: 3 })) === 3292.43);
  ok("the last day of the history is today for the rate: a purchase on it is at the current rate though a rate is stored for the day, one the day before is at the stored one: 5000 at 4.3, at 4.5559",
    WalletHistory.portfolio(gold(), "metals", "2022-03-14")[0].invested === 1162.79 && WalletHistory.portfolio(gold(), "metals", "2022-03-15")[0].invested === 1097.48);
  ok("a purchase among the transactions is in the instrument's currency at the rate of its day, as before: 2 ounces at 1900 dollars on 14.03.2022, at 1.18",
    (() => { const d = gold({ opening_quantity: 0, bought: null, paid: null, paid_currency: null }); d.transactions.push({ id: "t", asset_id: "g", date: "2022-03-14", type: "buy", quantity: 2, price: 1900, fee: 0 }); return first(d) === 3220.34; })());
  ok("a wallet in which no instrument has a currency of the purchase counts as it did: the price paid in the instrument's own, at the rate of the day", (() => {
    const d = gold({ paid_currency: null }, FX, 1500);
    return first(d) === 1271.19 && first({ ...d, assets: d.assets.map(({ paid_currency, ...a }) => a) }) === 1271.19;
  })());

  // the rate of a day
  const w = gold();
  ok("the euro costs 1 euro, whatever the day, and a day which is none for it does not matter", WalletHistory.rateOn(w, "EUR", "2022-03-14") === 1 && WalletHistory.rateOn(w, "EUR", null) === 1 && WalletHistory.rateOn(w, "EUR", "never") === 1);
  ok("the rate stored for the day is the rate of it", WalletHistory.rateOn(w, "PLN", "2022-03-14") === 4.5559 && WalletHistory.rateOn(w, "USD", "2022-03-14") === 1.18 && WalletHistory.rateOn(w, "PLN", "2022-03-10") === 4.5);
  ok("between two days the last before, before the first the first after, after the last the last stored", WalletHistory.rateOn(w, "PLN", "2022-03-12") === 4.5 && WalletHistory.rateOn(w, "PLN", "2022-03-17") === 4.5559
    && WalletHistory.rateOn(w, "PLN", "2022-03-01") === 4.5 && WalletHistory.rateOn(w, "PLN", "1999-01-01") === 4.5 && WalletHistory.rateOn(w, "PLN", "2022-05-05") === 4.6);
  ok("the rate stored of a day which lacks the currency is not looked for in another day: the current rate (the record of the day found is the one asked)", WalletHistory.rateOn(w, "USD", "2022-03-10") === 1.1
    && WalletHistory.rateOn(w, "USD", "2022-03-12") === 1.1 && WalletHistory.rateOn(w, "USD", "2022-03-30") === 1.1 && WalletHistory.rateOn(w, "USD", "2022-03-14") === 1.18);
  ok("with no day, and for a day which is not one, the current rate", WalletHistory.rateOn(w, "PLN", null) === 4.3 && WalletHistory.rateOn(w, "PLN", undefined) === 4.3 && WalletHistory.rateOn(w, "PLN", "") === 4.3
    && WalletHistory.rateOn(w, "USD") === 1.1);
  ok("today and the days after it have the current rate, though a rate is stored for them: the day of today is the one given", WalletHistory.rateOn(w, "PLN", "2022-03-20", "2022-03-20") === 4.3
    && WalletHistory.rateOn(w, "PLN", "2022-03-20", "2022-03-21") === 4.6 && WalletHistory.rateOn(w, "PLN", "2022-03-20", "2022-03-19") === 4.3 && WalletHistory.rateOn(w, "PLN", "2999-01-01") === 4.3
    && WalletHistory.rateOn(w, "PLN", Dates.today()) === 4.3 && WalletHistory.rateOn(w, "PLN", Dates.addDays(Dates.today(), -1)) === 4.6);
  ok("a day with a time is the day", WalletHistory.rateOn(w, "PLN", "2022-03-14T23:59:00") === 4.5559 && WalletHistory.rateOn(w, "PLN", "2022-03-13T10:00") === 4.5);
  ok("with no rates stored it is the current rate, and the stored ones of other days do not make a rate for a currency they lack", WalletHistory.rateOn(gold({}, {}), "PLN", "2022-03-14") === 4.3
    && WalletHistory.rateOn(gold({}, { "2022-03-14": { USD: 1.18 } }), "PLN", "2022-03-14") === 4.3);
  ok("a currency the wallet has no rate for is an error where nothing is stored for it, a day which is none is refused", (() => {
    const bad = (f) => { try { f(); return false; } catch { return true; } };
    return bad(() => WalletHistory.rateOn(w, "CHF", "2022-03-14")) && bad(() => WalletHistory.rateOn(w, "PLN", "2021-02-30")) && WalletHistory.rateOn(gold({}, { "2022-03-14": { CHF: 0.9 } }), "CHF", "2022-03-14") === 0.9;
  })());
  ok("the rates stored are read from the wallet as it stands now: another stored afterwards counts", (() => {
    const d = gold();
    const before = WalletHistory.rateOn(d, "PLN", "2022-03-15");
    d.fx_history["2022-03-15"] = { PLN: 4.7 };
    return before === 4.5559 && WalletHistory.rateOn(d, "PLN", "2022-03-15") === 4.7;
  })());
}

// ---------------------------------------------------------------- how the ticks of an axis are written
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const labels = (ticks) => ChartMath.tickLabels(ticks);
  ok("ticks which are not whole thousands are written whole, in one unit: 0 1250 2500 3750 5000 stay 1, 0 decimals", same(labels([0, 1250, 2500, 3750, 5000]), { unit: 1, decimals: 0 }));
  ok("whole thousands are written in thousands: 0 2000 4000 6000 8000 are 1000, 0 decimals", same(labels([0, 2000, 4000, 6000, 8000]), { unit: 1000, decimals: 0 }));
  ok("a run of ticks close to one another, none a whole thousand, stays 1: 4400 4450 4500 4550 4600", same(labels([4400, 4450, 4500, 4550, 4600]), { unit: 1, decimals: 0 }));
  ok("a million is not the unit where a tick is not a whole number of hundreds of thousands: 0 250000 500000 750000 1000000 are 1000, 0", same(labels([0, 250000, 500000, 750000, 1000000]), { unit: 1000, decimals: 0 }));
  ok("a million is the unit with one decimal where the ticks are hundreds of thousands: 0 500000 1000000 1500000 2000000 are 1000000, 1", same(labels([0, 500000, 1000000, 1500000, 2000000]), { unit: 1000000, decimals: 1 }));
  ok("a decimal is added where the ticks need it: 99.5 100 100.5 101 are 1, 1; 0 0.25 0.5 0.75 1 are 1, 2", same(labels([99.5, 100, 100.5, 101]), { unit: 1, decimals: 1 }) && same(labels([0, 0.25, 0.5, 0.75, 1]), { unit: 1, decimals: 2 }));
  ok("more of the same: whole millions are 1000000 with 0 decimals, hundreds of thousands in a range under a million are 1000", same(labels([0, 1e6, 2e6, 3e6]), { unit: 1000000, decimals: 0 })
    && same(labels([0, 100000, 200000, 300000, 400000]), { unit: 1000, decimals: 0 }) && same(labels([0, 100, 200, 300]), { unit: 1, decimals: 0 }) && same(labels([0, 250, 500, 750, 1000]), { unit: 1, decimals: 0 }));
  ok("the unit is that of the largest tick by size, a negative one too: -2000 0 2000 are 1000; -1500 0 1500 are 1", same(labels([-2000, 0, 2000]), { unit: 1000, decimals: 0 })
    && same(labels([-1500, 0, 1500]), { unit: 1, decimals: 0 }) && same(labels([-2500000, -1000000, 0]), { unit: 1000000, decimals: 1 }));
  ok("a tick of 0 alone is 1, 0", same(labels([0]), { unit: 1, decimals: 0 }));
  ok("floating errors are no reason for a decimal: 0.1 + 0.2 over 3 ticks, thousands made by sums", same(labels([0, 0.1 + 0.2, 0.6, 0.9]), { unit: 1, decimals: 1 }) && same(labels([0, 1000 * 1.1 * 1.1 / 1.21, 2000, 3000]), { unit: 1000, decimals: 0 }));

  // the axes the charts make: from zero (niceMax) and close around the values (axisRange): every tick exactly, no two alike
  const exact = (ticks) => {
    const { unit, decimals } = ChartMath.tickLabels(ticks);
    const texts = ticks.map(t => (t / unit).toFixed(decimals));
    return { ok: texts.every((x, i) => Math.abs(Number(x) - ticks[i] / unit) < 1e-9) && new Set(texts).size === texts.length, texts, decimals };
  };
  let seed = 99;
  const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const wrong = [], tight = [];
  let axes = 0;
  for(let i = 0; i < 4000; i++) {
    const v = Math.pow(10, random() * 8) * (1 + random());   // from 1 to 2e8
    const full = ChartMath.niceMax(Math.max(v, 1));
    const zero = [0, 0.25, 0.5, 0.75, 1].map(f => f * full);
    const r = exact(zero);
    axes++;
    // the only axes from zero which are no exact in two decimals are those which end at 1.5 and 2.5: a chart of values that small is none
    if(!r.ok) (full === 1.5 || full === 2.5 ? tight : wrong).push(`zero ${v}: ${r.texts}`);
    const lo = random() * Math.pow(10, random() * 7), hi = lo + (random() < 0.1 ? 0 : random() * Math.pow(10, random() * 6));
    const zoom = ChartMath.axisRange(lo, hi);
    const z = exact(zoom.ticks);
    axes++;
    if(!z.ok) wrong.push(`zoom ${lo}..${hi}: ${z.texts}`);
  }
  ok(`${axes} axes from zero and close around the values: every tick written exactly and no two alike`, !wrong.length, wrong.slice(0, 4).join(" | "));
  ok("the axes from zero which the charts make, by their top (the ticks are the quarters of it): 2000 3000 5000 10000 25000 stay whole, 4000 8000 12000 20000 60000 are in thousands, 2e6 4e6 1e7 in millions",
    [[2000, 1, 0], [3000, 1, 0], [5000, 1, 0], [10000, 1, 0], [25000, 1, 0], [4000, 1000, 0], [8000, 1000, 0], [12000, 1000, 0], [20000, 1000, 0], [60000, 1000, 0], [2e6, 1e6, 1], [4e6, 1e6, 0], [1e7, 1e6, 1]]
      .every(([top, unit, decimals]) => same(labels([0, 0.25, 0.5, 0.75, 1].map(f => f * top)), { unit, decimals })));
  ok("the ticks of an axis from zero which end at 1.5 or 2.5 (a chart of a euro or two) take two decimals, the most", ChartMath.tickLabels([0, 0.25, 0.5, 0.75, 1].map(f => f * 1.5)).decimals === 2
    && ChartMath.tickLabels([0, 0.25, 0.5, 0.75, 1].map(f => f * 2.5)).decimals === 2);
  ok("a narrow range of values has an axis of steps of a grosz at the least: the worth of a bond which moved by 0.01 over a month, or 4e-3", (() => {
    const a = ChartMath.axisRange(1498.79, 1498.8);
    const b = ChartMath.axisRange(1498.79, 1498.794);
    return a.step >= 0.01 && b.step >= 0.01 && a.lo <= 1498.79 && a.hi >= 1498.8 && b.lo <= 1498.79 && b.hi >= 1498.794 && exact(a.ticks).ok && exact(b.ticks).ok && new Set(a.ticks).size === a.ticks.length;
  })());
  ok("an axis of values a tenth apart has the steps of a quarter of a tenth too: 0.25, not 0.025 at two decimals", ChartMath.axisRange(1.1, 1.9).ticks.every(t => Math.abs(t * 100 - Math.round(t * 100)) < 1e-9));
  ok("a step of 2.5 units is taken from a unit of a tenth and not below it: 1 to 1.96 steps by 0.25, 0 to 0.1 by 0.05 (not by 0.025), and the ticks of both are lo and its steps, no more no less", (() => {
    const quarter = ChartMath.axisRange(1, 1.96), small = ChartMath.axisRange(0, 0.1);
    const onSteps = (r) => r.ticks.every((t, i) => Math.abs(t - (r.lo + i * r.step)) < 1e-9) && Math.abs(r.ticks.at(-1) - r.hi) < 1e-9;
    return quarter.step === 0.25 && small.step === 0.05 && onSteps(quarter) && onSteps(small) && same(small.ticks, [0, 0.05, 0.1]) && same(quarter.ticks, [1, 1.25, 1.5, 1.75, 2]);
  })());
  ok("the axes of a wallet's worth: 1250 and 2500 and 5000 are written whole, never as 1k, 3k, 5k, and no two are alike", (() => {
    const t = ChartMath.tickLabels([0, 1250, 2500, 3750, 5000]);
    return t.unit === 1 && [1250, 2500, 3750].every(x => (x / t.unit).toFixed(t.decimals) === String(x));
  })());
}

// ---------------------------------------------------------------- a price in the currency it was paid in
{
  // The rates now 1.1 dollars and 4.3 zlotys to the euro. An ounce of gold held in dollars; its transactions' prices in zlotys or dollars. Rates of 14.03.2022 are
  // 4 zlotys and 2 dollars to the euro, of 20.03.2022 8 zlotys and 2 dollars; the numbers are counted by hand.
  const RATES = { "2022-03-14": { PLN: 4, USD: 2 }, "2022-03-20": { PLN: 8, USD: 2 } };
  const trade = (day, type, quantity, price, currency = null, fee = 0, id = `${day}${type}${quantity}${price}${currency}`) => ({ id, date: day, asset_id: "g", type, quantity, price, currency, fee, note: "" });
  const gold = (moves, rates = RATES) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { USD: 1.1, PLN: 4.3 } },
    categories: { metals: { target_pct: 100, buy: false } }, buckets: { m: { category: "metals", target_pct_in_category: 100 } }, fx_history: rates,
    assets: [{ id: "g", name: "Gold", category: "metals", bucket: "m", currency: "USD", price: 1100, opening_quantity: 0, price_updated: "2026-01-02" }], transactions: moves });
  const day = (d, date) => WalletHistory.portfolio(d, "metals", "2026-01-10").find(x => x.date === date)?.invested;
  ok("a purchase for zlotys costs its quantity at its price over the rate of its day of the zloty: 2 ounces at 1000 zlotys, the zloty at 4, are 500 euros",
    day(gold([trade("2022-03-14", "buy", 2, 1000, "PLN")]), "2022-03-14") === 500);
  ok("with no rate of the day stored, the last before it is the rate: 5 zlotys on the 10th, 2000 over 5 are 400", day(gold([trade("2022-03-14", "buy", 2, 1000, "PLN")], { "2022-03-10": { PLN: 5 } }), "2022-03-14") === 400);
  ok("and where none is before, the first after it: 8 zlotys on the 20th, 2000 over 8 are 250", day(gold([trade("2022-03-14", "buy", 2, 1000, "PLN")], { "2022-03-20": { PLN: 8 } }), "2022-03-14") === 250);
  ok("with no rate stored at all the rate of today: 2000 zlotys at 4.3 are 465.12", day(gold([trade("2022-03-14", "buy", 2, 1000, "PLN")], {}), "2022-03-14") === 465.12);
  ok("a price in the instrument's own currency, named or not, is over the rate of that currency: 2 ounces at 1000 dollars, the dollar at 2, are 1000 euros",
    day(gold([trade("2022-03-14", "buy", 2, 1000)]), "2022-03-14") === 1000 && day(gold([trade("2022-03-14", "buy", 2, 1000, "USD")]), "2022-03-14") === 1000);
  ok("a price in euros is itself: 2 ounces at 300 euros are 600", day(gold([trade("2022-03-14", "buy", 2, 300, "EUR")]), "2022-03-14") === 600);
  ok("the fee is in euros whatever the currency of the price: 2000 zlotys at 4 and a fee of 3 are 503", day(gold([trade("2022-03-14", "buy", 2, 1000, "PLN", 3)]), "2022-03-14") === 503);
  ok("two purchases of one day, in two currencies, add up: 500 and 500 are 1000", day(gold([trade("2022-03-14", "buy", 2, 1000, "PLN"), trade("2022-03-14", "buy", 1, 1000)]), "2022-03-14") === 1000);
  ok("each purchase has the rate of its own day: the second ounce, bought on the 20th for 1000 zlotys at 8, adds 125 to the 250 of the first at 4", (() => {
    const d = gold([trade("2022-03-14", "buy", 1, 1000, "PLN"), trade("2022-03-20", "buy", 1, 1000, "PLN")]);
    return day(d, "2022-03-14") === 250 && day(d, "2022-03-20") === 375;
  })());
  ok("a sale takes its share of the cost out: of 2 ounces which cost 500 one sold leaves 250", (() => {
    const d = gold([trade("2022-03-14", "buy", 2, 1000, "PLN"), trade("2022-03-15", "sell", 1, 1200, "PLN")]);
    return day(d, "2022-03-14") === 500 && day(d, "2022-03-15") === 250;
  })());
  ok("a transaction made before the file had a currency, with no key, is in the instrument's currency", (() => {
    const d = gold([trade("2022-03-14", "buy", 2, 1000)]);
    delete d.transactions[0].currency;
    return day(d, "2022-03-14") === 1000;
  })());
  ok("the costs which `costs` gives add up to the invested of the last day, and a sold-out instrument costs 0", (() => {
    const d = gold([trade("2022-03-14", "buy", 2, 1000, "PLN"), trade("2022-03-20", "buy", 1, 1000, "PLN"), trade("2022-03-25", "sell", 1, 1000, "PLN")]);
    const last = WalletHistory.portfolio(d, "metals", "2026-01-10").at(-1).invested, c = WalletHistory.costs(d, "metals", "2026-01-10").g;
    return c.known && Math.abs(c.cost - 625 * 2 / 3) < 1e-9 && last === Math.round(c.cost * 100) / 100
      && WalletHistory.costs(gold([trade("2022-03-14", "buy", 1, 1, "PLN"), trade("2022-03-15", "sell", 1, 1, "PLN")]), "metals", "2026-01-10").g.cost === 0;
  })());
}

// ---------------------------------------------------------------- the worth just before a day's moves, and the estimate of a day with no worth
{
  const TO = "2026-01-20";
  /** A wallet of hand-made instruments, all of equities in euro, `more` given to the file; the price entered is the current one. */
  const make = (assets, more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { fx: { USD: 2 } },
    categories: { equities: { target_pct: 100, buy: true } }, buckets: { e: { category: "equities", target_pct_in_category: 100 } },
    assets: assets.map(a => ({ currency: "EUR", price_updated: "2026-01-02", category: "equities", bucket: "e", name: a.id, ...a })), ...more });
  const priced = (d, id, prices) => { for(const [date, close] of Object.entries(prices)) WalletHistory.addPrice(d, id, date, null, close); return d; };
  const trade = (d, id, date, type, quantity, price = 1) => d.transactions.push({ id: `t${d.transactions.length}`, date, asset_id: id, type, quantity, price, fee: 0 });
  // by hand: [date, invested, value, before] of every day, with before left out where the day has none
  const lines = (d, category = "equities") => WalletHistory.portfolio(d, category, TO).map(x => [x.date, x.invested, x.value, Object.hasOwn(x, "before") ? x.before : "-"].join(" "));

  const one = () => priced(make([{ id: "a", price: 20 }]), "a", { "2026-01-05": 10, "2026-01-12": 12, "2026-01-19": 14 });
  const d1 = one();
  trade(d1, "a", "2026-01-05", "buy", 2, 10);
  trade(d1, "a", "2026-01-15", "buy", 2, 13);
  ok("a purchase between quotes has the worth of what was held before it at the price of its day: 2 at the 12 of the 12th are 24 before the purchase of the 15th and 48 after it; the days with no move have none, and the first day has none",
    lines(d1).join() === "2026-01-05 20 20 -,2026-01-12 20 24 -,2026-01-15 46 48 24,2026-01-19 46 56 -,2026-01-20 46 80 -", lines(d1));
  trade(d1, "a", "2026-01-17", "sell", 1, 15);
  trade(d1, "a", "2026-01-18", "sell", 3, 15);
  ok("a partial sale has what was held before it, and a sale of all of it leaves nothing: 4 at 12 are 48 before the sale of one and 36 before that of the other three, which leaves 0",
    lines(d1).slice(2, 5).join() === "2026-01-15 46 48 24,2026-01-17 34.5 36 48,2026-01-18 0 0 36" && lines(d1).at(-1) === "2026-01-20 0 0 -", lines(d1));
  const d2 = one();
  trade(d2, "a", "2026-01-05", "buy", 2, 10);
  trade(d2, "a", "2026-01-15", "buy", 2, 13);
  trade(d2, "a", "2026-01-15", "sell", 1, 15);
  ok("two moves of one day have one figure, that of before both: 2 at 12 are 24, and 3 at 12 are 36 after a purchase of two and a sale of one",
    lines(d2)[2] === "2026-01-15 34.5 36 24" && lines(d2).length === 5, lines(d2));
  const d3 = one();
  trade(d3, "a", "2026-01-05", "buy", 2, 10);
  trade(d3, "a", "2026-01-20", "buy", 1, 21);
  ok("a move today is counted at the current price, as the last day is: 2 at 20 are 40 before the purchase, 60 after it",
    lines(d3).at(-1) === "2026-01-20 41 60 40", lines(d3));
  const d4 = one();
  trade(d4, "a", "2026-01-05", "buy", 2, 10);
  trade(d4, "a", "2026-01-12", "buy", 1, 12);
  ok("the figures of a day which a quote and a move share are the quote's price: 2 at 12 before, 3 at 12 after", lines(d4)[1] === "2026-01-12 32 36 24", lines(d4));
  const cents = priced(make([{ id: "a", price: 11.111111 }]), "a", { "2026-01-05": 11.111111 });
  trade(cents, "a", "2026-01-05", "buy", 3, 11);
  trade(cents, "a", "2026-01-08", "buy", 1, 11);
  ok("the worth before a move is to the grosz, as the worth is: 3 at 11.111111 are 33.333333 before the purchase of the 8th, which is 33.33, and 44.44 after it",
    WalletHistory.portfolio(cents, "equities", TO)[1].before === 33.33 && WalletHistory.portfolio(cents, "equities", TO)[1].value === 44.44, WalletHistory.portfolio(cents, "equities", TO));
  const opens = priced(make([{ id: "a", price: 20, opening_quantity: 3, bought: "2026-01-05", paid: 10 }, { id: "b", price: 7, opening_quantity: 2, bought: "2026-01-08", paid: 20 }]), "a", { "2026-01-05": 12, "2026-01-08": 15 });
  ok("an opening quantity entering is a move: on the day the second enters, the first, 3 at 15, is 45 before it and 59 with it (2 at 7); the first day has none",
    lines(opens).join() === "2026-01-05 30 36 -,2026-01-08 70 59 45,2026-01-20 70 74 -", lines(opens));
  const first = priced(make([{ id: "a", price: 20 }]), "a", { "2026-01-05": 10 });
  trade(first, "a", "2026-01-05", "buy", 1, 10);
  trade(first, "a", "2026-01-12", "buy", 1, 10);
  trade(first, "a", "2026-01-13", "sell", 2, 10);
  trade(first, "a", "2026-01-14", "buy", 1, 10);
  ok("after everything is sold a new purchase has 0 before it: nothing was held", lines(first).filter(x => x.startsWith("2026-01-14")).join() === "2026-01-14 10 10 0" && lines(first)[0] === "2026-01-05 10 10 -", lines(first));

  // the days with no worth: b has its first quote on the 9th, a is quoted from the 2nd
  const gap = priced(make([{ id: "a", price: 12 }, { id: "b", price: 6 }]), "a", { "2026-01-02": 10, "2026-01-12": 12 });
  priced(gap, "b", { "2026-01-09": 6 });
  trade(gap, "a", "2026-01-02", "buy", 2, 8);
  trade(gap, "b", "2026-01-05", "buy", 3, 5);
  const days = WalletHistory.portfolio(gap, "equities", "2026-01-12"), at = (date) => days.find(x => x.date === date);
  ok("a move on a day with no worth known has the worth of what was held before it where that is known: the 20 of a (bought at 8, quoted at 10), with b bought on the day and unquoted until the 9th; value none",
    at("2026-01-05").before === 20 && at("2026-01-05").value === null && at("2026-01-05").invested === 31, days);
  ok("the estimate of that day counts what has no quote at its cost and the rest at its price: a's 20 (it cost 16) and b's 15 are 35; the first quote of b makes the worth known again, 20 + 18 = 38, and the day has no estimate",
    at("2026-01-05").estimate === 35 && at("2026-01-09").value === 38 && !Object.hasOwn(at("2026-01-09"), "estimate"), days);
  ok("no day with a worth has an estimate, and every day without one has: the estimate is the only field of that day which a quote changes",
    days.every(x => (x.value === null) === Object.hasOwn(x, "estimate")) && days.map(x => x.date).join() === "2026-01-02,2026-01-05,2026-01-09,2026-01-12");
  const blind = priced(make([{ id: "a", price: 99 }]), "a", { "2026-01-10": 12 });
  trade(blind, "a", "2026-01-03", "buy", 1, 10);
  trade(blind, "a", "2026-01-04", "buy", 1, 11);
  const bd = WalletHistory.portfolio(blind, "equities", TO), bAt = (date) => bd.find(x => x.date === date);
  ok("where what was held has no worth known either, before is null, the estimate is the cost of all of it (10, then 21), and the days of the first quote and after have no estimate",
    bAt("2026-01-03").value === null && bAt("2026-01-03").estimate === 10 && !Object.hasOwn(bAt("2026-01-03"), "before")
    && bAt("2026-01-04").before === null && bAt("2026-01-04").estimate === 21 && bAt("2026-01-10").value === 24 && !Object.hasOwn(bAt("2026-01-10"), "estimate"), bd);
  ok("what was put in and what it is worth are what they were before the fields were added: 10 and none, 21 and none, 21 and 24, and today 21 and 2 at the price entered, 198",
    bd.map(x => [x.date, x.invested, x.value].join()).join(";") === "2026-01-03,10,;2026-01-04,21,;2026-01-10,21,24;2026-01-20,21,198", bd);
  ok("costs are those of the replay still: the one instrument which is held costs what it cost", WalletHistory.costs(blind, "equities", TO).a.cost === 21);
}

// ---------------------------------------------------------------- a choice of instruments: the sum and the lines of those ticked, and the change of their prices
{
  const TO = "2026-01-10";
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** Three shares, a dollar worth 1/3 euro: `a` bought on the 5th at 10, `b` an opening quantity with no day and no price paid, `c` bought on the 8th; `more` adds transactions. */
  const make = (more = [], assets = null) => {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { fx: { USD: 3 } }, categories: { equities: { target_pct: 100, buy: true } },
      buckets: { e: { category: "equities", target_pct_in_category: 100 } },
      assets: (assets || [{ id: "a", opening_quantity: 3, price: 99, bought: "2026-01-05", paid: 10 }, { id: "b", opening_quantity: 2, price: 7 }, { id: "c", price: 8 }])
        .map(a => ({ currency: "EUR", category: "equities", bucket: "e", name: a.id, ...a })),
      transactions: (assets ? more : [["2026-01-08", "c", "buy", 4, 5], ...more]).map(([date, asset_id, type, quantity, price], i) => ({ id: `t${i}`, date, asset_id, type, quantity, price, fee: 0 })) });
    if(!assets) for(const [id, day, close] of [["a", "2026-01-05", 12], ["a", "2026-01-08", 15], ["b", "2026-01-06", 20], ["c", "2026-01-08", 5], ["c", "2026-01-09", 6]]) WalletHistory.addPrice(d, id, day, null, close);
    return d;
  };
  const of = (d, ids, to = TO) => WalletHistory.portfolio(d, "equities", to, ids);
  const rows = (days) => days.map(x => [x.date, x.invested, x.value]);
  const day = (days, date) => days.find(x => x.date === date);
  const bare = (days) => days.map(({ each, ...rest }) => rest);
  const d = make(), sold = make([["2026-01-09", "a", "sell", 3, 15], ["2026-01-09", "c", "buy", 1, 6]]);

  ok("with every instrument ticked the days are those with no choice made, to the grosz and field by field, each line beside them", [d, sold].every(w => same(bare(of(w, ["a", "b", "c"])), WalletHistory.portfolio(w, "equities", TO)))
    && !WalletHistory.portfolio(d, "equities", TO).some(x => "each" in x));
  ok("the sum, what was put in and the estimate are of the instruments ticked alone: of a and b 36 and 40, no worth and 76 estimated on the 5th, 30 and 40 put in; of c none of it",
    same(rows(of(d, ["a"])), [["2026-01-05", 30, 36], ["2026-01-06", 30, 36], ["2026-01-08", 30, 45], ["2026-01-09", 30, 45], ["2026-01-10", 30, 297]])
    && same(rows(of(d, ["a", "b"])), [["2026-01-05", 70, null], ["2026-01-06", 70, 76], ["2026-01-08", 70, 85], ["2026-01-09", 70, 85], ["2026-01-10", 70, 311]])
    && day(of(d, ["a", "b"]), "2026-01-05").estimate === 76 && !("estimate" in day(of(d, ["a"]), "2026-01-05")));
  ok("an instrument not ticked has no line, and a line is the worth of one instrument on the day, 45 of a and 20 of c on the 8th",
    same(day(of(d, ["a", "c"]), "2026-01-08").each, { a: { value: 45 }, c: { value: 20 } }) && same(day(of(d, ["c"]), "2026-01-08").each, { c: { value: 20 } })
    && same(day(of(d, ["a", "c"]), "2026-01-05").each, { a: { value: 36 } }));
  ok("an instrument whose worth is not known has a line with no value on that day, and the day has no sum",
    same(day(of(d, ["a", "b"]), "2026-01-05").each, { a: { value: 36 }, b: { value: null } }) && day(of(d, ["a", "b"]), "2026-01-05").value === null);
  const thirds = make([], [1, 2, 3].map(i => ({ id: `u${i}`, currency: "USD", opening_quantity: 1, price: 10, bought: "2026-01-05" })));
  ok("each line is rounded to the grosz by itself and the sum is rounded once: three thirds of 10 are lines of 3.33 and a sum of 10, the difference within half a grosz a line",
    same(Object.values(of(thirds, ["u1", "u2", "u3"]).at(-1).each), [{ value: 3.33 }, { value: 3.33 }, { value: 3.33 }]) && of(thirds, ["u1", "u2", "u3"]).at(-1).value === 10);
  ok("an instrument is counted in a choice as in the whole: the opening quantity with no day enters on the category's first day and costs the 40 known then, though it is the one ticked, and a wallet of it alone has no history",
    same(rows(of(d, ["b"])).slice(0, 2), [["2026-01-05", 40, null], ["2026-01-06", 40, 40]])
    && !WalletHistory.portfolio(make([], [{ id: "b", opening_quantity: 2, price: 7 }]), "equities", TO).length);
  ok("the history of a choice begins with its own first day, with nothing before it: c alone from the 8th; nothing ticked, or an id of no instrument, has no day",
    same(rows(of(d, ["c"])), [["2026-01-08", 20, 20], ["2026-01-09", 20, 24], ["2026-01-10", 20, 32]]) && !("before" in of(d, ["c"])[0])
    && !of(d, []).length && !of(d, ["nobody"]).length);
  ok("`before` is of the days on which an instrument ticked moves: the purchase of c gives a and c one on the 8th, and a alone none",
    day(of(d, ["a", "c"]), "2026-01-08").before === 45 && !("before" in day(of(d, ["a"]), "2026-01-08")));
  const nine = day(of(sold, ["a", "b", "c"]), "2026-01-09");
  ok("on the day a holding changes its line has the worth before the moves: a sold out stands at 0 after 45, c grows from 24 to 30, b which did not move has none",
    same(nine.each, { a: { value: 0, before: 45 }, b: { value: 40 }, c: { value: 30, before: 24 } }) && nine.before === 109 && nine.value === 70);
  ok("the day after it was sold out an instrument has no line any more, and a purchase of one not held before begins its line with no jump from nothing",
    same(day(of(sold, ["a", "b", "c"]), "2026-01-10").each, { b: { value: 14 }, c: { value: 40 } }) && same(day(of(sold, ["b", "c"]), "2026-01-08").each, { b: { value: 40 }, c: { value: 20 } }));

  const change = (w, ids, from = null) => WalletHistory.priceChanges(w, ids, from, TO);
  ok("the price of each is its change in per cent since its first price stored, the last day at the current price; nothing of what was held is in it: a from 12 to 15 and 99 is 0, 25 and 725",
    same(change(d, ["a"]), { lines: [{ id: "a", points: [["2026-01-05", 0], ["2026-01-08", 25], ["2026-01-10", 725]] }], missing: [] }));
  ok("in a range the change is counted from the first day of it which has a price: from the 6th a begins at 15, 99 being 560 above it",
    same(change(d, ["a"], "2026-01-06").lines[0].points, [["2026-01-08", 0], ["2026-01-10", 560]]));
  ok("a price stored on the very first day of the range is in it: from the 8th a begins at 15 on the 8th, and is not missing",
    same(change(d, ["a"], "2026-01-08"), { lines: [{ id: "a", points: [["2026-01-08", 0], ["2026-01-10", 560]] }], missing: [] }));
  ok("the lines are in the order of the ids, an id of no instrument left out, and each has its own days",
    same(change(d, ["c", "nobody", "a"]).lines.map(l => [l.id, l.points.length]), [["c", 3], ["a", 3]]));
  ok("each line is counted from its own first price, whichever stands before it: c from 5, 6 being 20 and 8 being 60 above it, and after it a from its 12",
    same(change(d, ["c", "a"]).lines.map(l => l.points.map(p => p[1])), [[0, 20, 60], [0, 25, 725]]));
  const dollar = make([], [{ id: "u", currency: "USD", price: 12 }]);
  dollar.fx_history = { "2026-01-05": { USD: 1 }, "2026-01-08": { USD: 9 } };
  for(const [date, close] of [["2026-01-05", 10], ["2026-01-08", 11]]) WalletHistory.addPrice(dollar, "u", date, null, close);
  ok("the change is of the price in the instrument's own currency, whatever the rates did", same(change(dollar, ["u"]).lines[0].points, [["2026-01-05", 0], ["2026-01-08", 10], ["2026-01-10", 20]]));
  const gaps = make([], [{ id: "x", price: 20 }, { id: "y", price: 5 }, { id: "z", price: 5 }]);
  for(const [id, date, open, close] of [["x", "2026-01-05", null, 10], ["x", "2026-01-10", null, 50], ["y", "2026-01-02", null, 4]]) WalletHistory.addPrice(gaps, id, date, open, close);
  ok("an instrument with no price stored in the range has no line and is named, whatever its current price: one with none at all and one whose prices are all older",
    same(change(gaps, ["x", "y", "z"], "2026-01-05").missing, ["y", "z"]) && same(change(gaps, ["x", "y", "z"]).missing, ["z"]));
  ok("a price stored for the last day gives way to the current one, as in the worth: 10 then 20, not 50", same(change(gaps, ["x"]).lines[0].points, [["2026-01-05", 0], ["2026-01-10", 100]]));
  const nil = make([], [{ id: "n", price: 0 }]);
  for(const [date, close] of [["2026-01-05", 10], ["2026-01-08", 15]]) WalletHistory.addPrice(nil, "n", date, null, close);
  ok("a current price of 0 is no price: the line ends at the last one stored", same(change(nil, ["n"]).lines[0].points, [["2026-01-05", 0], ["2026-01-08", 50]]));
}

// ---------------------------------------------------------------- the history of the home and the days which are written
{
  // the home as of each day, by hand: the deposit of 5000 paid on 2026-01-08, the deed on 2026-03-01, a loan of 100000 less 400 repaid on 2026-04-01
  const home = (more = {}) => {
    const d = wallet();
    Object.assign(d.house, { purchase_price: 300000, value: 320000, deposit_paid: 5000, deposit_date: "2026-01-08", deed_date: "2026-03-01", ...more });
    Object.assign(d.mortgage, { amount: 100000, rate_pct: 3, term_months: 360, first_payment_date: "2026-04-01", events: [
      { id: "p1", date: "2026-04-01", type: "payment", amount: 1100, interest: 700, principal: 400, fee_pct: null, mode: null, note: "" }] });
    d.transactions.push({ id: "a", date: "2026-01-05", asset_id: "webg", type: "buy", quantity: 2, price: 10, fee: 0 },
      { id: "b", date: "2026-02-10", asset_id: "webg", type: "buy", quantity: 1, price: 10, fee: 0 });
    d.cash_log.push({ id: "c", date: "2026-04-01", account_id: "safe", amount: 10, note: "" });
    for(const [date, close] of [["2026-01-05", 10], ["2026-03-01", 10], ["2026-05-01", 10]]) WalletHistory.addPrice(d, "webg", date, null, close);
    return d;
  };
  const rows = (d) => d.history.map(h => [h.date, h.house_equity, h.mortgage].join(":")).join(" ");
  const d = home();
  const written = WalletHistory.rebuild(d, "2026-01-01", "2026-12-31");
  ok("a day is written for every day with a price, a transaction or a movement of the cash: the 5th of January, the 10th of February, the 1st of March, the 1st of April (the cash only) and the 1st of May", written === 5 && d.history.map(h => h.date).join() === "2026-01-05,2026-02-10,2026-03-01,2026-04-01,2026-05-01");
  ok("each day has the home as it was: no deposit yet on the 5th of January, the 5000 on the 10th of February, the deed on the 1st of March with the whole loan, the loan less 400 from the 1st of April",
    rows(d) === "2026-01-05:0:0 2026-02-10:5000:0 2026-03-01:220000:100000 2026-04-01:220400:99600 2026-05-01:220400:99600", rows(d));
  ok("and the net worth of the day has it: the investments, the cash of the day and the home of the day, each counted by hand, on the 5th of January 20 + 90, on the 1st of March 30 + 90 + 220000",
    d.history[0].net_worth === 110 && d.history[2].net_worth === 220120, JSON.stringify([d.history[0].net_worth, d.history[2].net_worth]));
  ok("the days before the deed do not count the loan of today, nor the deed's home: not the home as it is today", d.history.slice(0, 2).every(h => h.mortgage === 0 && h.house_equity < 6000));
  // the day of the deed moved to a later day: the days before both days are as they were, the ones between change
  const before = JSON.stringify(d.history.slice(0, 2));
  d.house.deed_date = "2026-04-01";
  WalletHistory.rebuild(d, "2026-01-01", "2026-12-31");
  ok("with the deed moved to the 1st of April and the history written again, the days before the old date are as they were, the day of the old deed is only a deposit now and the 1st of April holds the home",
    JSON.stringify(d.history.slice(0, 2)) === before && rows(d) === "2026-01-05:0:0 2026-02-10:5000:0 2026-03-01:5000:0 2026-04-01:220400:99600 2026-05-01:220400:99600", rows(d));
  const o = home({ deposit_date: null });
  WalletHistory.rebuild(o, "2026-01-01", "2026-12-31");
  ok("a deposit with no day counts from always: from the first day written", o.history[0].house_equity === 5000);
  const late = home({ deed_date: "2099-01-01" });
  WalletHistory.rebuild(late, "2026-01-01", "2026-12-31");
  ok("a deed in the future is no home on any day written: the deposit stands, and no loan", late.history.every(h => h.mortgage === 0) && late.history[2].house_equity === 5000);
  const cut = home();
  ok("only the days from the day given to the last one given are written, those of a transaction and of the cash too", WalletHistory.rebuild(cut, "2026-02-01", "2026-04-01") === 3 && cut.history.map(h => h.date).join() === "2026-02-10,2026-03-01,2026-04-01");
  const own = home();
  WalletHistory.upsertSnapshot(own, "2026-03-01");
  const kept = own.history[0];
  ok("the snapshot of a day taken as the wallet stands is the home of that day too", kept.date === "2026-03-01" && kept.house_equity === 220000 && kept.mortgage === 100000);
}

done();
