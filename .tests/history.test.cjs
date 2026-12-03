// .tests/history.test.cjs
//
// Stored prices, the net-worth history built from them, the ranges and axes of the
// charts, and the import of a broker's export (made-up records, never a real account).
// Run: tonka test fortress_wallet   (or: node .tests/history.test.cjs)

const { ChartMath, Instruments, Transactions, WalletFile, WalletHistory } = require("../tools/wallet.cjs");
const { importInto } = require("../tools/import-xtb.cjs");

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

// ---------------------------------------------------------------- the import
{
  const d = wallet();
  const x = {
    date: "2026-03-01",
    names: { "WEBN.DE": "World", "OLD.US": "Old Co" },
    lots: [{ id: "1", ticker: "WEBN.DE", side: "BUY", volume: 3, openPrice: 10, openDate: "2026-01-05", price: 12 }],
    closed: [{ id: "2-0", ticker: "OLD.US", side: "BUY", volume: 5, openPrice: 20, openDate: "2026-01-06",
      closePrice: 25, closeDate: "2026-02-01", comment: "STC Transfer IN" }],
    cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 100, comment: "" },
      { id: "10", type: "Stock purchase", ticker: "WEBN.DE", date: "2026-01-05", amount: -30, comment: "" }],
  };
  importInto(d, x);
  const q = Transactions.quantities(d);
  ok("quantities match the broker", q.webg === 3 && q.oldus === 0);
  const old = d.assets.find(a => a.id === "oldus");
  ok("a sold instrument is added, in its currency", old.currency === "USD" && old.price === 25);
  ok("it counts as sold out", Instruments.soldOut(d, old) && !Instruments.soldOut(d, d.assets[0]));
  ok("the broker's price is the current one", d.assets[0].price === 12 && d.assets[0].price_updated === "2026-03-01");
  ok("a transferred share's old cost is no price point", !d.prices.oldus["2026-01-06"] && d.prices.oldus["2026-02-01"][1] === 25);
  ok("the account's cash is the sum of its operations", d.cash.find(c => c.id === "xtb").amount === 70);
  ok("an import remembers nothing as asked about", d.fx_asked === null
    && d.assets.every(a => JSON.stringify(a.price_asked) === "{}"), JSON.stringify(d.assets.map(a => a.price_asked)));
  const once = WalletFile.serialize(d);
  importInto(d, x);
  ok("importing again changes nothing", WalletFile.serialize(d) === once);
  WalletHistory.rebuild(d, "2026-01-04", "2026-12-31");
  ok("other money is left alone", d.cash.find(c => c.id === "safe").amount === 100
    && d.history.every(h => h.cash >= 100));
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
    first[0].date === "2026-01-03" && first[0].invested === 50 && first[0].value === 48 && first.length === 4);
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
  ok("for each day of the history, what was invested on the last day of the portfolio's history no later than it, 0 before it",
    same(WalletHistory.invested(hist), [["2026-01-02", 0], ["2026-01-05", 20], ["2026-01-06", 20], ["2026-01-07", 60], ["2026-01-09", 45], ["2026-01-20", 45]]
      .map(([date, invested]) => ({ date, invested }))));
  const timed = make([{ id: "a", opening_quantity: 0, price: 10 }], { history: [{ date: "2026-01-05", investments: 1, cash: 1, house_equity: 0, mortgage: 0, net_worth: 2 }] });
  buy(timed, "a", "2026-01-05T10:00", 2, 10);
  ok("a purchase with a time counts on its day", WalletHistory.invested(timed)[0].invested === 20);
  const opened = make([stock()], { history: [{ date: "2026-01-04" }, { date: "2026-01-05" }].map(h => ({ ...h, investments: 1, cash: 1, house_equity: 0, mortgage: 0, net_worth: 2 })) });
  ok("an opening quantity counts from the day it was bought", same(WalletHistory.invested(opened).map(x => x.invested), [0, 30]));
  ok("with no history there are no days, and with nothing invested every day has 0", !WalletHistory.invested(make([stock()])).length
    && WalletHistory.invested(make([], { history: [{ date: "2026-01-05", investments: 0, cash: 0, house_equity: 0, mortgage: 0, net_worth: 0 }] }))[0].invested === 0);
}

done();
