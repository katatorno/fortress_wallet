// .tests/holdings.test.cjs
//
// The one table of a category's instruments (scripts/core/wallet/holdings.js): its rows (the order of the buckets, what is
// held, what the opening quantity cost in all, in which currency and in euros at the rate of the day bought, the price and the
// worth) and its save (every field, every refusal, the amount which becomes a price of a unit, the currency of the purchase,
// a table saved as it was shown which changes nothing, a deletion, a move). The numbers are counted by hand.
//
// In detail, what it holds: The one table of a category's instruments: its rows (the order of the buckets, what is held,
// what the opening quantity cost in all, in the currency it was paid in and in euros at the rate of the day bought,
// counted by hand and another way on random wallets), its save (every field and every refusal, the amount which becomes
// the price of a unit, the currency of the purchase and the instrument's own, the table saved as it was shown which
// changes nothing, a deletion, a move, a bond counted from rates whose price is not read), what each instrument cost and
// gained (counted by hand, with a price in another currency, a sale, an instrument no day enters, and on 500 random
// wallets against a replay of its own, with the costs of a category adding up to the invested of its last day).
// Run: tonka test fortress_wallet   (or: node .tests/holdings.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");

const core = loadCore();
const { Dates, Holdings, I18N, Instruments, Rules, Valuation, WalletFile, WalletHistory } = core;
const { ok, done, near } = require("./check.cjs");

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ON = "2026-12-01";

/** The rates of three days of March 2022: the euro cost 4.5 zlotys on the 10th, 4.5559 on the 14th (and 1.18 dollars), 4.6 on the 20th. */
const FX = { "2022-03-10": { PLN: 4.5 }, "2022-03-14": { USD: 1.18, PLN: 4.5559 }, "2022-03-20": { PLN: 4.6 } };

/** An instrument of the metals, in a bucket of them. */
const metal = (id, more = {}) => ({ id, name: `Metal ${id}`, category: "metals", bucket: "m1", currency: "USD", price: 25, price_updated: "2026-11-20", unit: "oz", ...more });
/** A wallet of the instruments given, with the rates 1.1 dollars and 4.3 zlotys to the euro now and those of `FX`, in three buckets of the metals and one of the equities. */
const wallet = (assets, more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { USD: 1.1, PLN: 4.3 } },
  categories: { equities: { target_pct: 50, buy: true }, metals: { target_pct: 50, buy: false } },
  buckets: { b: { category: "equities", target_pct_in_category: 100 }, m1: { category: "metals", target_pct_in_category: 60 },
    m2: { category: "metals", target_pct_in_category: 40 } }, assets, fx_history: FX, ...more });
const move = (id, type, quantity, price, date) => ({ id: `t${Math.random().toString(16).slice(2)}`, asset_id: id, type, quantity, price, date, fee: 0 });

/** The world of the tests: gold paid in zlotys, silver with no price paid, platinum held through transactions alone, rhodium and a dollar metal paid in their own. */
const world = () => wallet([
  metal("g", { name: "Gold", ticker: "XAU", opening_quantity: 2, bought: "2022-03-14", paid: 1000, paid_currency: "PLN", price: 1900 }),
  metal("s", { name: "Silver", opening_quantity: 10, price: 25 }),
  metal("p", { name: "Platinum", bucket: "m2", currency: "EUR", opening_quantity: 0, price: 900 }),
  metal("r", { name: "Rhodium", bucket: "m2", currency: "EUR", opening_quantity: 1, bought: "2022-03-14", paid: 500, price: 600 }),
  metal("u", { name: "Palladium", opening_quantity: 4, bought: "2022-03-14", paid: 100, price: 120 }),
  { id: "e", name: "Share", category: "equities", bucket: "b", currency: "EUR", price: 10, opening_quantity: 2, price_updated: "2026-11-20", unit: "pcs" },
], { transactions: [move("p", "buy", 3, 900, "2026-01-05"), move("s", "buy", 5, 26, "2026-02-05")] });

const row = (d, id) => Holdings.rows(d, "metals").find(r => r.id === id);
const key = (fn, start = world) => {
  const d = start();
  const before = JSON.stringify(d);
  try { fn(d); }
  catch(e) {
    if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
    return JSON.stringify(d) === before ? e.key : "data changed";
  }
  return null;
};
/** The table as it is shown, with changes to some of its rows; saved, and the wallet it leaves. */
const edited = (changes, on = ON, d = world()) => {
  const rows = Holdings.rows(d, "metals").map(r => ({ ...r, ...(changes[r.id] || {}) }));
  const result = Holdings.save(d, "metals", rows, on);
  return { d, result, a: (id) => d.assets.find(x => x.id === id) };
};

// ---------------------------------------------------------------- the rows
{
  const d = world();
  const rows = Holdings.rows(d, "metals");
  ok("the instruments of the category and no other, bucket by bucket in the order of the buckets, the wallet's order inside one", rows.map(r => r.id).join() === "g,s,u,p,r"
    && Holdings.rows(d, "equities").map(r => r.id).join() === "e" && !Holdings.rows(d, "bonds").length);
  ok("the buckets' order is that of the file's buckets, not of the instruments: with the buckets turned about the rows follow", (() => {
    const e = world();
    e.buckets = { m2: e.buckets.m2, m1: e.buckets.m1, b: e.buckets.b };
    return Holdings.rows(e, "metals").map(r => r.id).join() === "p,r,g,s,u";
  })());
  ok("a row has what the instrument is and its price and worth", same(Object.keys(rows[0]).sort(), ["alert_price", "bought", "bucket", "cost_base", "cost_known", "currency", "fixed", "gain_base", "id", "name", "paid", "paid_base", "paid_currency",
    "price", "price_symbol", "price_updated", "quantity", "ticker", "unit", "units", "value_base"]) && rows[0].name === "Gold" && rows[0].bucket === "m1" && rows[0].ticker === "XAU"
    && rows[0].currency === "USD" && rows[0].unit === "oz" && rows[0].price === 1900 && rows[0].price_symbol === "" && rows[0].alert_price === null && rows[0].price_updated === "2026-11-20", JSON.stringify(rows[0]));
  ok("its worth and price are those of the positions", rows.every(r => { const p = Valuation.positions(d).find(x => x.id === r.id); return r.price === p.price && r.value_base === p.value_base && r.quantity === p.quantity; })
    && near(row(d, "g").value_base, 2 * 1900 / 1.1, 1e-9));
  ok("the quantity is what is held (the opening quantity and the transactions), fixed says whether there are transactions, units is the opening quantity",
    row(d, "s").quantity === 15 && row(d, "s").fixed === true && row(d, "s").units === 10 && row(d, "p").quantity === 3 && row(d, "p").units === 0 && row(d, "p").fixed === true
    && row(d, "g").quantity === 2 && row(d, "g").fixed === false && row(d, "g").units === 2);
  ok("one sold out is not there", (() => {
    const e = world();
    e.transactions.push(move("p", "sell", 3, 950, "2026-03-05"));
    e.assets.find(a => a.id === "p").target_in_bucket = 0;
    return !Holdings.rows(e, "metals").some(r => r.id === "p");
  })());
  ok("what was paid is the units times the price of a unit the file holds, in the currency it names: gold 2 times 1000 zlotys, paid_currency PLN, and in euros at the rate of 14.03.2022 (4.5559): 438.99",
    row(d, "g").paid === 2000 && row(d, "g").paid_currency === "PLN" && row(d, "g").paid_base === 438.99, JSON.stringify(row(d, "g")));
  ok("where the file names no currency of the purchase the instrument's own is it, never null: 4 units at 100 dollars are 400 dollars, 338.98 euros at 1.18; rhodium 500 euros", row(d, "u").paid === 400
    && row(d, "u").paid_currency === "USD" && row(d, "u").paid_base === 338.98 && row(d, "r").paid === 500 && row(d, "r").paid_currency === "EUR" && row(d, "r").paid_base === 500);
  ok("with no price paid there is no amount, none in euros, and the currency is still named; the same with no opening quantity", row(d, "s").paid === null && row(d, "s").paid_base === null
    && row(d, "s").paid_currency === "USD" && row(d, "p").paid === null && row(d, "p").paid_base === null && row(d, "p").paid_currency === "EUR" && row(d, "s").bought === null);
  ok("a price paid of 0 is a price: an amount of 0", (() => { const e = world(); e.assets.find(a => a.id === "u").paid = 0; return row(e, "u").paid === 0 && row(e, "u").paid_base === 0; })());
  ok("with an opening quantity of 0 the price paid in the file is no amount", (() => { const e = world(); Object.assign(e.assets.find(a => a.id === "p"), { paid: 700, bought: "2022-03-14" }); return row(e, "p").paid === null && row(e, "p").paid_base === null; })());
  ok("the amount is to the grosz, and so is the amount in euros: 3 units at 0.3333 are 1, and 0.23 euros at 4.3", (() => {
    const e = world();
    Object.assign(e.assets.find(a => a.id === "r"), { opening_quantity: 3, paid: 0.3333, bought: null, paid_currency: "PLN" });
    return row(e, "r").paid === 1 && row(e, "r").paid_base === 0.23;
  })());
  ok("the rate is that of the day bought: before the first stored day the first after it, between two the last before, after the last the last stored (not today's), with no day today's", (() => {
    const at = (day, currency = "PLN") => { const e = world(); Object.assign(e.assets.find(a => a.id === "g"), { bought: day, paid: 450, opening_quantity: 1, paid_currency: currency }); return row(e, "g").paid_base; };
    return at("2022-03-01") === 100 && at("2022-03-12") === 100 && at("2022-03-14") === 98.77 && at("2022-03-19") === 98.77 && at("2025-01-01") === 97.83 && at(null) === 104.65;
  })(), "450 over 4.5, 4.5, 4.5559, 4.5559, 4.6 (the last stored day), 4.3 (today's, with no day)");
  ok("with no rate stored for the currency on the day found the rate of today is used", (() => { const e = world(); Object.assign(e.assets.find(a => a.id === "g"), { bought: "2022-03-10", paid: 430, opening_quantity: 1, paid_currency: "USD" }); return row(e, "g").paid_base === 390.91; })());
  ok("a day written with a time is the day, and the row says it as the file does", (() => { const e = world(); e.assets.find(a => a.id === "g").bought = "2022-03-14T10:30:00"; return row(e, "g").bought === "2022-03-14T10:30:00" && row(e, "g").paid_base === 438.99; })());
  ok("a currency of the purchase which is the euro is converted by 1", (() => { const e = world(); Object.assign(e.assets.find(a => a.id === "g"), { paid_currency: "EUR" }); return row(e, "g").paid === 2000 && row(e, "g").paid_base === 2000; })());
  ok("what the sell alert and the day of the price are is the file's, none where it has none", (() => { const e = world(); Object.assign(e.assets.find(a => a.id === "g"), { alert_price: 2500 }); return row(e, "g").alert_price === 2500 && row(e, "s").alert_price === null; })());
  ok("an instrument of a category the app does not know has its table", (() => {
    const e = wallet([{ id: "x", name: "Ruby", category: "gems", bucket: "gm", currency: "EUR", price: 10, opening_quantity: 1, paid: 8 }], { categories: { gems: { target_pct: 100, buy: false } }, buckets: { gm: { category: "gems" } } });
    return Holdings.rows(e, "gems").length === 1 && Holdings.rows(e, "gems")[0].paid === 8;
  })());
  ok("the rows change nothing", JSON.stringify(world().assets.length) === "6" && (() => { const e = world(); const before = JSON.stringify(e); Holdings.rows(e, "metals"); return JSON.stringify(e) === before; })());
}

// ---------------------------------------------------------------- saving the table as it is shown
{
  ok("a table saved as it was shown changes nothing, to the character: the amounts, the days, the currencies and the prices stay", (() => {
    const d = world();
    const before = JSON.stringify(d);
    const result = Holdings.save(d, "metals", Holdings.rows(d, "metals"), ON);
    return JSON.stringify(d) === before && same(result, { buckets: [], cleared: [], moved: [] });
  })());
  ok("the price of a unit which is not a round amount stays as it is: 3 units at 0.3333 are shown as 1 and saved as 1", (() => {
    const d = world();
    Object.assign(d.assets.find(a => a.id === "r"), { opening_quantity: 3, paid: 0.3333, bought: null });
    const before = JSON.stringify(d);
    Holdings.save(d, "metals", Holdings.rows(d, "metals"), ON);
    return JSON.stringify(d) === before && d.assets.find(a => a.id === "r").paid === 0.3333;
  })());
  ok("an amount which differs from the shown one by less than a grosz is the same amount", (() => { const e = edited({ g: { paid: 2000.004 } }); return e.a("g").paid === 1000; })());
  ok("a day with a time, a price paid and an opening quantity written as text stay as the file has them when the row says what it said", (() => {
    const d = world();
    Object.assign(d.assets.find(a => a.id === "g"), { bought: "2022-03-14T10:30:00", paid: "1000", opening_quantity: "2" });
    const before = JSON.stringify(d);
    Holdings.save(d, "metals", Holdings.rows(d, "metals"), ON);
    return JSON.stringify(d) === before;
  })());
  ok("a wallet which has no instrument without a currency of the purchase is counted as before: the same table saved over and over changes nothing", (() => {
    const d = world();
    for(const a of d.assets) a.paid_currency = null;
    const before = JSON.stringify(d);
    for(let i = 0; i < 3; i++) Holdings.save(d, "metals", Holdings.rows(d, "metals"), ON);
    return JSON.stringify(d) === before;
  })());
  ok("an instrument held in grams keeps its quotation through the one table, whatever the table changes: the amount, the day, the price, the unit text, the bucket's other rows, a row saved as shown", (() => {
    const G = 31.1034768;
    const d = world();
    Object.assign(d.assets.find(a => a.id === "g"), { unit: "g", quote_units: G, opening_quantity: 62, price: 75 });
    const before = JSON.stringify(d);
    Holdings.save(d, "metals", Holdings.rows(d, "metals"), ON);
    const unchanged = JSON.stringify(d) === before && d.assets.find(a => a.id === "g").quote_units === G;
    const e = edited({ g: { units: 70, paid: 5000, bought: "2022-03-20", price: 80, unit: "kg", name: "Gold bars", alert_price: 90 } }, ON, d);
    return unchanged && e.a("g").quote_units === G && e.a("g").opening_quantity === 70 && e.a("g").unit === "kg" && e.a("s").quote_units === 1 && !("quote_units" in Holdings.rows(d, "metals")[0]);
  })());
  ok("the table of a wallet refused for a row changes nothing, the quotation of an instrument held in grams with it", (() => {
    const d = world();
    d.assets.find(a => a.id === "g").quote_units = 31.1034768;
    const before = JSON.stringify(d);
    const rows = Holdings.rows(d, "metals").map(r => r.id === "g" ? { ...r, units: -1 } : r);
    try { Holdings.save(d, "metals", rows, ON); return false; } catch(e) { return e instanceof Rules.RuleError && JSON.stringify(d) === before; }
  })());
}

// ---------------------------------------------------------------- the amount and its currency
{
  ok("an amount typed is saved as a price of a unit: 2 units for 2400 zlotys are 1200 a unit, and the amount shown again is 2400 (in euros at 4.5559: 526.79)",
    (() => { const e = edited({ g: { paid: 2400 } }); return e.a("g").paid === 1200 && e.a("g").paid_currency === "PLN" && row(e.d, "g").paid === 2400 && row(e.d, "g").paid_base === 526.79; })());
  ok("the price of a unit is the amount over the units, not rounded: 100 for 3 units", (() => { const e = edited({ r: { units: 3, paid: 100 } }); return e.a("r").paid === 100 / 3 && e.a("r").opening_quantity === 3 && row(e.d, "r").paid === 100; })());
  ok("the units typed with the amount of the table untouched: the amount stays what was paid, the price of a unit follows: 4 units for 2000 zlotys are 500 each", (() => {
    const e = edited({ g: { units: 4 } });
    return e.a("g").opening_quantity === 4 && e.a("g").paid === 500 && row(e.d, "g").paid === 2000;
  })());
  ok("an empty amount takes the price paid away", (() => { const e = edited({ g: { paid: null } }); return e.a("g").paid === null && row(e.d, "g").paid === null && row(e.d, "g").paid_base === null; })());
  ok("an amount can be 0, a price of 0", (() => { const e = edited({ g: { paid: 0 } }); return e.a("g").paid === 0 && row(e.d, "g").paid === 0; })());
  ok("an amount typed as text is a number", (() => { const e = edited({ g: { paid: "3000" } }); return e.a("g").paid === 1500; })());
  ok("an amount for an instrument which had no price paid is its price: silver 10 units for 300 dollars", (() => { const e = edited({ s: { paid: 300, bought: "2022-03-14" } }); return e.a("s").paid === 30 && e.a("s").bought === "2022-03-14" && row(e.d, "s").paid_base === 254.24; })());
  ok("a currency chosen is saved: the euro, a currency the wallet has", (() => { const e = edited({ g: { paid_currency: "EUR" } }); return e.a("g").paid_currency === "EUR" && e.a("g").paid === 1000 && row(e.d, "g").paid_base === 2000; })()
    && edited({ s: { paid_currency: "PLN", paid: 100 } }).a("s").paid_currency === "PLN");
  ok("the instrument's own currency is none: it is saved as null, whatever the amount (gold in dollars; an empty one the same)", edited({ g: { paid_currency: "USD" } }).a("g").paid_currency === null
    && edited({ g: { paid_currency: "" } }).a("g").paid_currency === null && edited({ g: { paid_currency: null } }).a("g").paid_currency === null
    && edited({ s: { paid_currency: "USD" } }).a("s").paid_currency === null && edited({ s: { paid_currency: "USD", paid: 50 } }).a("s").paid_currency === null);
  ok("the instrument's own currency after the save is what counts: gold moved to the euro and paid in the euro has none", (() => { const e = edited({ g: { currency: "EUR", paid_currency: "EUR" } }); return e.a("g").paid_currency === null && e.a("g").currency === "EUR"; })()
    && edited({ g: { currency: "PLN", paid_currency: "PLN" } }).a("g").paid_currency === null && edited({ g: { currency: "EUR", paid_currency: "USD" } }).a("g").paid_currency === "USD");
  ok("a row without the field leaves the currency as the file has it, whatever it is and whatever else changes", (() => {
    const rows = (d) => Holdings.rows(d, "metals").map(({ paid_currency, ...r }) => r);
    const d = world();
    Holdings.save(d, "metals", rows(d).map(r => r.id === "g" ? { ...r, paid: 3000 } : r), ON);
    const e = world();
    Holdings.save(e, "metals", rows(e).map(r => r.id === "g" ? { ...r, currency: "EUR" } : r), ON);
    return d.assets.find(a => a.id === "g").paid_currency === "PLN" && d.assets.find(a => a.id === "g").paid === 1500 && e.assets.find(a => a.id === "g").paid_currency === "PLN";
  })());
  ok("the currency is saved with no amount at all: an instrument which has none", edited({ s: { paid_currency: "PLN" } }).a("s").paid_currency === "PLN" && edited({ s: { paid_currency: "PLN" } }).a("s").paid === null);
  ok("with no opening quantity the currency is saved and the price paid of the file stays", (() => {
    const d = world();
    d.assets.find(a => a.id === "p").paid = 700;
    const e = edited({ p: { paid_currency: "PLN" } }, ON, d);
    return e.a("p").paid_currency === "PLN" && e.a("p").paid === 700;
  })());
  ok("what the file gets after a change opens, and is read back as it is", (() => {
    const e = edited({ g: { paid: 2400, paid_currency: "EUR", units: 3 }, s: { paid: 90, paid_currency: "PLN", bought: "2022-01-05", units: 12 } });
    return !WalletFile.check(e.d).length && JSON.stringify(WalletFile.parse(WalletFile.serialize(e.d))) === JSON.stringify(e.d);
  })());
}

// ---------------------------------------------------------------- the opening quantity and the day
{
  ok("the units of an instrument without transactions are saved, as a number; empty is 0", (() => { const e = edited({ g: { units: "5" } }); return e.a("g").opening_quantity === 5 && e.a("g").paid === 400; })()
    && edited({ g: { units: "", paid: null } }).a("g").opening_quantity === 0 && edited({ g: { units: null, paid: null } }).a("g").opening_quantity === 0);
  ok("those of an instrument with transactions are read by no one: nothing refuses them, nothing is saved", (() => {
    const e = edited({ s: { units: "abc" } });
    const f = edited({ s: { units: -5 } });
    return e.a("s").opening_quantity === 10 && f.a("s").opening_quantity === 10;
  })());
  ok("the amount for an instrument with transactions and an opening quantity is saved over that quantity: silver, 10 units, 280 dollars", (() => { const e = edited({ s: { paid: 280 } }); return e.a("s").paid === 28; })());
  ok("an amount for no opening quantity is refused, with a text of its own: platinum held by transactions alone, and an opening quantity set to 0 in the same save",
    key(d => Holdings.save(d, "metals", Holdings.rows(d, "metals").map(r => r.id === "p" ? { ...r, paid: 5 } : r), ON)) === "err_paid_no_units"
    && key(d => Holdings.save(d, "metals", Holdings.rows(d, "metals").map(r => r.id === "g" ? { ...r, units: 0 } : r), ON)) === "err_paid_no_units"
    && key(d => Holdings.save(d, "metals", Holdings.rows(d, "metals").map(r => r.id === "p" ? { ...r, paid: 0 } : r), ON)) === "err_paid_no_units");
  ok("units set to 0 with the amount emptied: the opening quantity is 0 and the price paid of the file stays", (() => { const e = edited({ g: { units: 0, paid: null } }); return e.a("g").opening_quantity === 0 && e.a("g").paid === 1000; })());
  ok("the day is saved as a day, empty is none, one with a time is read as the day", edited({ s: { bought: "2022-03-04" } }).a("s").bought === "2022-03-04" && edited({ g: { bought: "" } }).a("g").bought === null
    && edited({ g: { bought: null } }).a("g").bought === null && edited({ s: { bought: "2022-03-04T10:00:00" } }).a("s").bought === "2022-03-04");
  ok("a day after today (the day given) is refused, naming the instrument and the column; so is one the calendar does not have", key(d => edited({ g: { bought: "2026-12-02" } }, ON, d)) === "err_day_future"
    && key(d => edited({ g: { bought: "2021-02-30" } }, ON, d)) === "err_date" && key(d => edited({ g: { bought: "soon" } }, ON, d)) === "err_date" && key(d => edited({ g: { bought: "2026-12-01" } }, ON, d)) === null);
  ok("the day the check is made by is one of the calendar, and today without one", key(d => edited({ g: {} }, "2026-02-30", d)) === "err_date"
    && key(d => edited({ g: { bought: Dates.today() } }, null, d)) === null && key(d => edited({ g: { bought: Dates.addDays(Dates.today(), 1) } }, null, d)) === "err_day_future");
  ok("the words of the refusal name the instrument and the column, in each language", ["en", "pl", "pt"].every(language => {
    const d = world();
    d.settings.language = language;
    try { edited({ g: { bought: "2026-12-02" } }, ON, d); return false; }
    catch(e) { const text = I18N.t(language, e.key, e.vars); return text.includes("Gold") && text.includes(I18N.t(language, "col_bought")); }
  }));
}

// ---------------------------------------------------------------- what the instruments' table saves, and its refusals
{
  ok("the name, bucket, ticker, symbol, currency, unit, price and alert are what the instruments' table saves", (() => {
    const e = edited({ s: { name: "Silver bars", ticker: "XAG", price_symbol: "SLV.US", unit: "kg", price: 30, alert_price: 40, currency: "EUR", bucket: "m2" } });
    const a = e.a("s");
    return a.name === "Silver bars" && a.ticker === "XAG" && a.price_symbol === "SLV.US" && a.unit === "kg" && a.price === 30 && a.alert_price === 40 && a.currency === "EUR" && a.bucket === "m2"
      && a.price_updated === ON && a.target_in_bucket === 0;
  })());
  ok("the result is its result: the bucket brought back to 100 (the one which lost an instrument; the one which got it holds one at 0, which needs none) and the instruments whose stored prices were removed", (() => {
    const d = world();
    d.assets.find(a => a.id === "g").target_in_bucket = 60;
    d.assets.find(a => a.id === "s").target_in_bucket = 40;
    d.prices = { s: { "2026-01-05": [null, 25] } };
    d.assets.find(a => a.id === "s").price_symbol = "SLV.US";
    const rows = Holdings.rows(d, "metals").map(r => r.id === "s" ? { ...r, bucket: "m2", price_symbol: "XAGP.US" } : r);
    const result = Holdings.save(d, "metals", rows, ON);
    return same(result.buckets, ["m1"]) && same(result.cleared, ["Silver"]) && d.assets.find(a => a.id === "g").target_in_bucket === 100 && d.assets.find(a => a.id === "s").target_in_bucket === 0;
  })());
  ok("a changed price is dated by the day given, an unchanged one is not", edited({ g: { price: 2000 } }).a("g").price_updated === ON && edited({ g: {} }).a("g").price_updated === "2026-11-20");
  ok("the refusals are its own: an empty name, a bucket there is none of, a currency the wallet does not have, a price below 0 or no number, an alert below 0",
    key(d => edited({ g: { name: "  " } }, ON, d)) === "warn_name_required" && key(d => edited({ g: { bucket: "nope" } }, ON, d)) === "warn_bucket_required"
    && key(d => edited({ g: { currency: "CHF" } }, ON, d)) === "err_value_choice" && key(d => edited({ g: { price: -1 } }, ON, d)) === "err_value_min"
    && key(d => edited({ g: { price: "x" } }, ON, d)) === "err_value_number" && key(d => edited({ g: { alert_price: -3 } }, ON, d)) === "err_value_min");
  ok("a refusal of one row keeps every other from being saved, whichever of the two kinds of fields it is", key(d => edited({ g: { paid: 5000, name: "Gold X" }, s: { name: "" } }, ON, d)) === "warn_name_required"
    && key(d => edited({ g: { paid: 5000, name: "Gold X" }, u: { units: "x" } }, ON, d)) === "err_value_number"
    && key(d => edited({ g: { paid: 5000 }, s: { paid_currency: "CHF" } }, ON, d)) === "err_value_choice" && key(d => edited({ g: { paid: 5000 }, u: { paid: -1 } }, ON, d)) === "err_value_min");
  ok("the amount, the units and the currency of the purchase are refused as numbers and as currencies: no number, below 0, a currency the wallet has no rate for, no text", key(d => edited({ g: { paid: "x" } }, ON, d)) === "err_value_number"
    && key(d => edited({ g: { paid: -1 } }, ON, d)) === "err_value_min" && key(d => edited({ u: { units: -1 } }, ON, d)) === "err_value_min" && key(d => edited({ g: { paid_currency: "CHF" } }, ON, d)) === "err_value_choice"
    && key(d => edited({ g: { paid_currency: "usd" } }, ON, d)) === "err_value_choice" && key(d => edited({ g: { paid_currency: 5 } }, ON, d)) === "err_value_choice"
    && key(d => edited({ g: { paid_currency: ["USD"] } }, ON, d)) === "err_value_choice" && key(d => edited({ g: { paid_currency: "constructor" } }, ON, d)) === "err_value_choice");
  ok("the words of the refusals name the instrument and the column, in each language", ["en", "pl", "pt"].every(language => [[{ paid: "x" }, "col_paid_amount"], [{ paid_currency: "CHF" }, "col_paid_currency"],
    [{ units: "x" }, "col_quantity"]].every(([change, label]) => {
    const d = world();
    d.settings.language = language;
    try { edited({ u: { paid: 1, ...change } }, ON, d); return false; }
    catch(e) { const text = I18N.t(language, e.key, e.vars); return text.includes("Palladium") && text.includes(I18N.t(language, label)); }
  })));
  ok("the words of the refusal of an amount with no quantity are in every language and name the instrument and the column", ["en", "pl", "pt"].every(language => {
    const d = world();
    d.settings.language = language;
    try { edited({ p: { paid: 5 } }, ON, d); return false; }
    catch(e) { const text = I18N.t(language, e.key, e.vars); return text.includes("Platinum") && text.includes(I18N.t(language, "col_paid_amount")) && text.length > 20; }
  }));
  ok("an instrument of another category, and an id there is none of, are refused", key(d => Holdings.save(d, "metals", [{ ...Holdings.rows(d, "equities")[0] }], ON)) === "err_value_choice"
    && key(d => Holdings.save(d, "metals", [{ ...Holdings.rows(d, "metals")[0], id: "nope" }], ON)) === "err_value_choice"
    && key(d => Holdings.save(d, "metals", [{ ...Holdings.rows(d, "metals")[0], id: undefined }], ON)) === "err_value_choice");
  ok("rows which are none change nothing: no rows", (() => { const d = world(); const before = JSON.stringify(d); const r = Holdings.save(d, "metals", [], ON); return JSON.stringify(d) === before && same(r, { buckets: [], cleared: [], moved: [] }); })());
  ok("instruments not among the rows stay as they are", (() => { const d = world(); const e = JSON.stringify(d.assets.find(a => a.id === "r")); Holdings.save(d, "metals", Holdings.rows(d, "metals").filter(r => r.id === "g").map(r => ({ ...r, paid: 10 })), ON); return JSON.stringify(d.assets.find(a => a.id === "r")) === e; })());
  ok("a row of an instrument sold out is accepted too", (() => {
    const start = () => { const d = world(); d.transactions.push(move("p", "sell", 3, 950, "2026-03-05")); d.assets.find(a => a.id === "p").target_in_bucket = 0; return d; };
    return key(d => Holdings.save(d, "metals", [{ id: "p", name: "Platinum", bucket: "m2", currency: "EUR", unit: "oz", price: 950, ticker: "", price_symbol: "", alert_price: null,
      units: 0, bought: null, paid: null }], ON), start) === null;
  })());
}

// ---------------------------------------------------------------- a deletion and a move
{
  const gone = edited({ s: { delete: true, name: "", units: "x", paid: -9, bought: "never", paid_currency: "XXX" } });
  ok("a row with `delete` takes the instrument away, with its transactions, and is read no further: nothing else of it is checked", !gone.d.assets.some(a => a.id === "s") && !gone.d.transactions.some(t => t.asset_id === "s")
    && gone.d.transactions.some(t => t.asset_id === "p") && !WalletFile.check(gone.d).length);
  ok("the percentages of its bucket are brought back to 100, and the result says which bucket", (() => {
    const d = world();
    d.assets.find(a => a.id === "g").target_in_bucket = 60;
    d.assets.find(a => a.id === "s").target_in_bucket = 40;
    const result = edited({ s: { delete: true } }, ON, d);
    return same(result.result.buckets, ["m1"]) && result.a("g").target_in_bucket === 100;
  })());
  ok("a deletion with the rest of the table saved: the others' changes are made", (() => { const e = edited({ s: { delete: true }, g: { paid: 3000 } }); return e.a("g").paid === 1500 && !e.d.assets.some(a => a.id === "s"); })());
  ok("an instrument moved to another bucket of its category starts at 0 there, and the buckets are brought back to 100", (() => {
    const d = world();
    d.assets.find(a => a.id === "g").target_in_bucket = 60;
    d.assets.find(a => a.id === "s").target_in_bucket = 40;
    const e = edited({ s: { bucket: "m2" } }, ON, d);
    return e.a("s").bucket === "m2" && e.a("s").target_in_bucket === 0 && e.a("g").target_in_bucket === 100 && e.a("s").category === "metals";
  })());
  ok("a deletion of what is no instrument of the category is refused, and a refusal in a later row keeps the deletion from being made", key(d => Holdings.save(d, "metals", [{ id: "e", delete: true }], ON)) === "err_value_choice"
    && key(d => edited({ s: { delete: true }, g: { paid: "x" } }, ON, d)) === "err_value_number");
}

// ---------------------------------------------------------------- a bond counted from its rates is not given a price by the table
{
  const bonds = () => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { PLN: 4.5 } }, categories: { bonds: { target_pct: 100, buy: false } },
    buckets: { o: { category: "bonds" } }, assets: [{ id: "b", name: "Bond", category: "bonds", bucket: "o", currency: "PLN", opening_quantity: 10, price: 90, bond_kind: "EDO", bought: "2024-01-10",
      paid: 100, bond_rates: [7, 5], price_updated: "2026-11-20" }] });
  const d = bonds();
  const before = JSON.stringify(d);
  const shown = Holdings.rows(d, "bonds")[0];
  ok("the price of a bond counted from rates is the one they give, in the row", shown.price !== 90 && shown.price === Valuation.positions(d).find(p => p.id === "b").price);
  Holdings.save(d, "bonds", Holdings.rows(d, "bonds"), "2026-12-01");
  ok("and saving it as shown leaves the price entered as it is, and the day of the price", JSON.stringify(d) === before && d.assets[0].price === 90);
  const e = bonds();
  Holdings.save(e, "bonds", Holdings.rows(e, "bonds").map(r => ({ ...r, price: 5 })), "2026-12-01");
  ok("a price typed over it is read by no one", e.assets[0].price === 90 && e.assets[0].price_updated === "2026-11-20");
}

// ---------------------------------------------------------------- the rows against many wallets
{
  let seed = 4242;
  const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = (n) => Math.floor(random() * n);
  const days = ["2022-03-01", "2022-03-10", "2022-03-12", "2022-03-14", "2022-03-17", "2022-03-20", "2022-12-31", null, "2024-05-06T09:30:00", Dates.addDays(ON, -3)]; // a recent day: three before the day the tables are saved on (ON), which is no later than the real today whatever it is
  const wrong = [];
  let tables = 0;
  for(let i = 0; i < 400; i++) {
    const assets = Array.from({ length: 1 + pick(5) }, (_, k) => {
      const currency = ["EUR", "USD", "PLN"][pick(3)];
      const own = [null, "EUR", "USD", "PLN"][pick(4)];
      return metal(`r${k}`, { bucket: ["m1", "m2"][pick(2)], currency, opening_quantity: pick(4) ? 1 + pick(9) / (pick(2) ? 1 : 4) : 0, price: 1 + pick(500) / 10,
        paid: pick(3) ? pick(20000) / 100 : null, paid_currency: own === currency ? null : own, bought: days[pick(days.length)] });
    });
    const moves = assets.flatMap(a => pick(3) ? [] : [move(a.id, pick(2) ? "buy" : "sell", 1 + pick(3), 10 + pick(90), "2022-02-02")]);
    const d = wallet(assets, { transactions: moves });
    const before = JSON.stringify(d);
    const rows = Holdings.rows(d, "metals");
    // a table saved as it was shown changes nothing
    try { Holdings.save(d, "metals", rows, ON); } catch(e) { wrong.push(`${i}: refused ${e.key ?? e.message}`); continue; }
    tables += rows.length;
    if(JSON.stringify(d) !== before) wrong.push(`${i}: changed`);
    for(const r of rows) {
      const a = d.assets.find(x => x.id === r.id);
      const units = Number(a.opening_quantity || 0);
      const total = !Base0(a.paid) && units > 0 ? units * Number(a.paid) : null;
      const rate = (c, day) => c === "EUR" ? 1 : (() => {
        const on = day ? day.slice(0, 10) : null;
        const dates = Object.keys(FX).sort();
        if(!on || on >= Dates.today()) return d.settings.fx[c];
        const at = [...dates].reverse().find(x => x <= on) ?? dates[0];
        return FX[at][c] || d.settings.fx[c];
      })();
      const cur = a.paid_currency ?? a.currency;
      const want = total === null ? null : Math.round((total / rate(cur, a.bought) + Math.sign(total) * 1e-9) * 100) / 100;
      if(r.paid_base !== want && !(want !== null && Math.abs(r.paid_base - want) <= 0.0101)) wrong.push(`${i} ${r.id}: ${r.paid_base} instead of ${want}`);
      if(r.paid_currency !== cur) wrong.push(`${i} ${r.id}: currency ${r.paid_currency}`);
    }
  }
  function Base0(v) { return v === null || v === undefined || v === ""; }
  ok(`${tables} rows of 400 random wallets: a table saved as shown changes nothing, and what is paid in euros is the amount over the rate of the day, counted another way`, !wrong.length && tables > 400, wrong.slice(0, 4).join("; "));
}

// ---------------------------------------------------------------- the day's rate, which the amount in euros and the history of what was put in share
{
  const w = wallet([metal("g", { opening_quantity: 1, bought: "2022-03-14", paid: 5000, paid_currency: "PLN", price: 1900 })]);
  ok("the amount in euros of a row is what the history puts in for the first day: the same rate, the same euros", row(w, "g").paid_base === 1097.48
    && WalletHistory.portfolio(w, "metals", "2026-01-10")[0].invested === 1097.48);
}

// ---------------------------------------------------------------- what each instrument cost and gained
{
  // the rates of 14.03.2022 are 4 zlotys and 2 dollars to the euro, of 20.03.2022 8 zlotys and 2 dollars; now 1.1 dollars and 4.3 zlotys. Gold at 1100 dollars is worth 1000 euros an ounce.
  const RATES = { "2022-03-14": { PLN: 4, USD: 2 }, "2022-03-20": { PLN: 8, USD: 2 } };
  const gold = (more = {}) => metal("g", { name: "Gold", opening_quantity: 2, bought: "2022-03-14", paid: 1000, paid_currency: "PLN", price: 1100, ...more });
  const trade = (type, quantity, price, date, currency = null) => ({ ...move("g", type, quantity, price, date), currency });
  const rows = (assets, moves = [], to = ON) => Holdings.rows(wallet(assets, { fx_history: RATES, transactions: moves }), "metals", to);
  const g = (moves = [], more = {}) => rows([gold(more)], moves).find(r => r.id === "g");

  ok("the opening quantity costs its units at the price paid over the rate of the day, in euros: 2 ounces at 1000 zlotys at 4 are 500, worth 2000, a gain of 1500",
    near(g().cost_base, 500, 1e-9) && near(g().value_base, 2000, 1e-9) && near(g().gain_base, 1500, 1e-9) && g().cost_known === true, JSON.stringify(g()));
  ok("a purchase in zlotys adds its cost at the rate of its day: 1 ounce at 1000 zlotys on the 20th at 8 is 125, the cost 625 and the gain 2375",
    near(g([trade("buy", 1, 1000, "2022-03-20", "PLN")]).cost_base, 625, 1e-9) && near(g([trade("buy", 1, 1000, "2022-03-20", "PLN")]).gain_base, 2375, 1e-9));
  ok("one in the instrument's own currency, dollars at 2, is 600: the cost 1225 and the gain 2775",
    near(g([trade("buy", 1, 1000, "2022-03-20", "PLN"), trade("buy", 1, 1200, "2022-03-20")]).cost_base, 1225, 1e-9)
    && near(g([trade("buy", 1, 1000, "2022-03-20", "PLN"), trade("buy", 1, 1200, "2022-03-20")]).gain_base, 2775, 1e-9));
  ok("a sale takes its share of the cost out: 1 of 4 ounces sold leaves three quarters of 1225, 918.75, and the gain 3000 less that",
    near(g([trade("buy", 1, 1000, "2022-03-20", "PLN"), trade("buy", 1, 1200, "2022-03-20"), trade("sell", 1, 1000, "2022-03-25", "PLN")]).cost_base, 918.75, 1e-9)
    && near(g([trade("buy", 1, 1000, "2022-03-20", "PLN"), trade("buy", 1, 1200, "2022-03-20"), trade("sell", 1, 1000, "2022-03-25", "PLN")]).gain_base, 2081.25, 1e-9));
  ok("an opening quantity with no day, in a category whose history begins on a day of another instrument, enters on that day at the price known then: 4 at 50 dollars at 2 cost 100, worth 181.82",
    (() => { const r = rows([gold(), metal("s", { name: "Silver", opening_quantity: 4, price: 50 })]).find(x => x.id === "s"); return near(r.cost_base, 100, 1e-9) && near(r.value_base, 4 * 50 / 1.1, 1e-9) && near(r.gain_base, 4 * 50 / 1.1 - 100, 1e-9) && r.cost_known; })());
  ok("with no day anywhere in the category the history has none, and the cost is not known: it is 0, the gain is the worth",
    (() => { const r = rows([metal("s", { name: "Silver", opening_quantity: 4, price: 50 })]).find(x => x.id === "s"); return r.cost_base === 0 && r.cost_known === false && near(r.gain_base, r.value_base, 1e-9); })());
  // two categories: what an opening quantity with no day cost is that of the replay of ITS category, whose first day is its own, not that of the whole wallet's
  {
    const share = { id: "e", name: "Share", category: "equities", bucket: "b", currency: "EUR", price: 10, price_updated: "2026-11-20", opening_quantity: 0 };
    const two = (assets, moves) => wallet([share, ...assets], { fx_history: RATES, transactions: [{ ...move("e", "buy", 1, 10, "2022-03-14"), currency: null }, ...moves] });
    // the shares begin on the 14th; the gold of the metals is bought on the 20th (their first day); the silver has no day and 800 zlotys paid for its one ounce
    const d = two([gold({ bought: "2022-03-20" }), metal("s", { name: "Silver", opening_quantity: 1, price: 50, paid: 800, paid_currency: "PLN" })], []);
    const rowsOf = Holdings.rows(d, "metals", ON), silver = rowsOf.find(r => r.id === "s"), goldRow = rowsOf.find(r => r.id === "g");
    ok("the silver enters the metals' history on its first day, the 20th, and costs 800 zlotys at 8 to the euro, 100: not at the 4 of the 14th, the first day of the whole wallet's, which would make 200",
      near(silver.cost_base, 100, 1e-9) && silver.cost_known === true && near(WalletHistory.costs(d, null, ON).s.cost, 200, 1e-9), JSON.stringify([silver.cost_base, WalletHistory.costs(d, null, ON).s]));
    ok("the gold of that day costs 1000 zlotys an ounce at 8, two ounces 250, and the costs of the rows of the metals add up to the invested of their history: 350",
      near(goldRow.cost_base, 250, 1e-9) && Math.round(rowsOf.reduce((t, r) => t + r.cost_base, 0) * 100) / 100 === 350 && WalletHistory.portfolio(d, "metals", ON).at(-1).invested === 350);
    // a category with no day of its own has no history, though another's has: its opening quantity costs nothing known, where the whole wallet's history would give it a cost
    const bare = two([metal("s", { name: "Silver", opening_quantity: 4, price: 50 })], []);
    const only = Holdings.rows(bare, "metals", ON).find(r => r.id === "s");
    ok("a category with no day of its own has no history of its own, though the shares' begins on the 14th: its silver costs 0 and the cost is not known, where the whole wallet's history would give it 4 at 50 dollars at 2, 100",
      only.cost_base === 0 && only.cost_known === false && WalletHistory.portfolio(bare, "metals", ON).length === 0
      && near(WalletHistory.costs(bare, null, ON).s.cost, 100, 1e-9) && WalletHistory.costs(bare, null, ON).s.known === true, JSON.stringify([only.cost_base, only.cost_known, WalletHistory.costs(bare, null, ON).s]));
  }
  ok("one bought after the last day of the replay is not in it: cost 0, not known",
    (() => { const r = rows([gold({ bought: "2030-01-01" })]).find(x => x.id === "g"); return r.cost_base === 0 && r.cost_known === false; })());
  ok("the last day of the replay may be given: the rows of a day before a purchase have not that purchase's cost", near(rows([gold()], [trade("buy", 1, 1000, "2022-03-20", "PLN")], "2022-03-19").find(r => r.id === "g").cost_base, 500, 1e-9));
  ok("the last day asked is in the replay, and a purchase of that day is at the rate of today, as the last day of the history is: 1000 zlotys at 4.3 are 232.56 euros, the cost 500 and 232.56",
    near(rows([gold()], [trade("buy", 1, 1000, "2022-03-20", "PLN")], "2022-03-20").find(r => r.id === "g").cost_base, 500 + 1000 / 4.3, 1e-9)
    && near(rows([gold()], [trade("buy", 1, 1000, "2022-03-20", "PLN")], "2022-03-21").find(r => r.id === "g").cost_base, 500 + 1000 / 4.3, 1e-9) === false);
  ok("the costs of the rows of a category add up, to the grosz, to the invested of the last day of its history: 918.75 and 100 are 1018.75",
    (() => {
      const d = wallet([gold(), metal("s", { name: "Silver", opening_quantity: 4, price: 50 })], { fx_history: RATES,
        transactions: [trade("buy", 1, 1000, "2022-03-20", "PLN"), trade("buy", 1, 1200, "2022-03-20"), trade("sell", 1, 1000, "2022-03-25", "PLN")] });
      const sum = Holdings.rows(d, "metals", ON).reduce((t, r) => t + r.cost_base, 0);
      return Math.round(sum * 100) / 100 === 1018.75 && WalletHistory.portfolio(d, "metals", ON).at(-1).invested === 1018.75;
    })());

  // 500 wallets of any instruments, purchases and sales in any currency, counted again by my own replay: each row's cost, and the sum against the history
  {
    let n = 7;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const day = (from, span) => new Date(Date.parse(from) + Math.floor(rnd() * span) * 864e5).toISOString().slice(0, 10);
    const NOW = { USD: 1.1, PLN: 4.3 };
    const wrong = [], seen = { wallets: 0, rows: 0, known: 0, unknown: 0, mixed: 0, sold: 0 };
    for(let i = 0; i < 500; i++) {
      const history = {};
      for(let k = Math.floor(rnd() * 5); k > 0; k--) history[day("2022-03-01", 200)] = Object.fromEntries(["USD", "PLN"].filter(() => rnd() < 0.7).map(c => [c, Math.round((0.5 + rnd() * 6) * 1e4) / 1e4]));
      const assets = [], moves = [];
      for(let k = 1 + Math.floor(rnd() * 4); k > 0; k--) {
        const id = `a${k}`, own = pick(["EUR", "USD", "PLN"]);
        const opening = pick([0, 0, 3, 10]);
        assets.push(metal(id, { name: id, currency: own, price: pick([10, 25, 100]), opening_quantity: opening,
          bought: opening && rnd() < 0.6 ? day("2022-03-01", 400) : null, paid: opening && rnd() < 0.6 ? pick([5, 20, 90]) : null, paid_currency: rnd() < 0.5 ? pick([null, "USD", "PLN", "EUR"]) : null }));
        let held = opening;
        for(const date of Array.from({ length: Math.floor(rnd() * 5) }, () => day("2022-03-01", 500)).sort()) {
          const sell = held > 0 && rnd() < 0.35, quantity = sell ? Math.min(held, pick([1, 2, 5])) : pick([1, 2, 5]);
          held += sell ? -quantity : quantity;
          moves.push({ ...move(id, sell ? "sell" : "buy", quantity, pick([8, 30, 120]), date), currency: rnd() < 0.5 ? pick([null, "USD", "PLN", "EUR"]) : null, fee: rnd() < 0.3 ? 2 : 0 });
        }
      }
      const d = wallet(assets, { fx_history: history, transactions: moves });
      if(WalletFile.check(d).length) { wrong.push(`${i}: the made wallet does not open`); continue; }
      seen.wallets++;
      // my own lookup of the rate of a day, and my own replay of what each instrument held cost
      const days = Object.keys(history).sort();
      const rate = (cur, date) => {
        if(cur === "EUR") return 1;
        const rec = date < ON && days.length ? history[days.filter(x => x <= date).at(-1) ?? days[0]] : null;
        return rec && Number(rec[cur]) > 0 ? rec[cur] : NOW[cur];
      };
      const tradedDays = moves.map(t => t.date), boughtDays = assets.filter(a => a.opening_quantity > 0 && a.bought).map(a => a.bought);
      const start = [...tradedDays, ...boughtDays].sort()[0];
      const mine = {};
      for(const a of assets) {
        const own = moves.filter(t => t.asset_id === a.id).sort((x, y) => x.date.localeCompare(y.date) || (x.type === "sell" ? 1 : 0) - (y.type === "sell" ? 1 : 0));
        let held = 0, cost = 0, entered = false;
        if(a.opening_quantity > 0 && start && start <= ON) {
          const at = a.bought ? (own[0] && own[0].date < a.bought ? own[0].date : a.bought) : start;
          if(at <= ON) {
            held = a.opening_quantity; entered = true;
            cost = a.paid !== null ? held * a.paid / rate(a.paid_currency ?? a.currency, at) : held * a.price / rate(a.currency, at);
          }
        }
        for(const t of own) {
          if(t.date > ON) continue;
          if(t.type === "sell") { cost -= cost * (held > 0 ? Math.min(t.quantity / held, 1) : 1); held -= t.quantity; }
          else { cost += t.quantity * t.price / rate(t.currency ?? a.currency, t.date) + t.fee; held += t.quantity; }
          if(Math.abs(held) < 1e-6) { held = 0; cost = 0; }
        }
        mine[a.id] = { cost: held ? cost : 0, known: !!held };
      }
      const got = Holdings.rows(d, "metals", ON);
      for(const r of got) {
        seen.rows++;
        if(Math.abs(r.cost_base - mine[r.id].cost) > 1e-7 * (1 + Math.abs(mine[r.id].cost)) || r.cost_known !== mine[r.id].known) wrong.push(`${i} ${r.id}: ${r.cost_base} ${r.cost_known} against ${mine[r.id].cost} ${mine[r.id].known}`);
        if(Math.abs(r.gain_base - (r.value_base - r.cost_base)) > 1e-9) wrong.push(`${i} ${r.id}: the gain`);
        seen[r.cost_known ? "known" : "unknown"]++;
      }
      const invested = WalletHistory.portfolio(d, "metals", ON).at(-1)?.invested ?? 0;
      if(Math.round(got.reduce((t, r) => t + r.cost_base, 0) * 100) / 100 !== invested) wrong.push(`${i}: the sum ${got.reduce((t, r) => t + r.cost_base, 0)} against ${invested}`);
      if(moves.some(t => t.currency && t.currency !== assets.find(a => a.id === t.asset_id).currency) && moves.some(t => !t.currency)) seen.mixed++;
      if(moves.some(t => t.type === "sell")) seen.sold++;
    }
    ok("on 500 random wallets the cost of each instrument is what my own replay says, the gain is the worth less it, and the costs of a category add up to the invested of its last day",
      !wrong.length && seen.wallets > 450 && seen.known > 500 && seen.unknown > 20 && seen.mixed > 100 && seen.sold > 150, JSON.stringify(seen) + " " + wrong.slice(0, 3).join(" | "));
  }
}

// ---------------------------------------------------------------- a table of a wallet in zloty
{
  // the rates of the day bought, the 14th of March 2022 (1.18 dollars and 4.5559 zlotys to the euro), and now (1.1 and 4.3), counted by hand:
  // one zloty then was 1.18 / 4.5559 dollars and 1 / 4.5559 euros, so 400 USD were 400 * 4.5559 / 1.18 = 1544.37 PLN and 500 EUR 500 * 4.5559 = 2277.95 PLN
  const zloty = () => wallet([
    metal("g", { name: "Gold", opening_quantity: 2, bought: "2022-03-14", paid: 1000, paid_currency: "PLN", price: 1900 }),
    metal("u", { name: "Palladium", opening_quantity: 4, bought: "2022-03-14", paid: 100, price: 120 }),
    metal("r", { name: "Rhodium", bucket: "m2", currency: "EUR", opening_quantity: 1, bought: "2022-03-14", paid: 500, price: 600 }),
    metal("z", { name: "Zloty metal", bucket: "m2", currency: "PLN", opening_quantity: 3, bought: "2022-03-14", paid: 40, price: 50 }),
  ], { settings: { emergency_target: 0, base_currency: "PLN", fx: { USD: 1.1, PLN: 4.3 } } });
  const rows = (d) => Holdings.rows(d, "metals", ON), at = (d, id) => rows(d).find(r => r.id === id);
  const d = zloty();
  ok("what was paid is in zloty at the rate of the day: 2000 PLN stay 2000 exactly, 400 USD were 1544.37, 500 EUR 2277.95, 120 PLN in the instrument's own currency 120",
    at(d, "g").paid_base === 2000 && at(d, "u").paid_base === 1544.37 && at(d, "r").paid_base === 2277.95 && at(d, "z").paid_base === 120
    && at(d, "g").paid_currency === "PLN" && at(d, "u").paid_currency === "USD" && at(d, "r").paid_currency === "EUR", JSON.stringify(rows(d).map(r => r.paid_base)));
  ok("what each is worth now at the rates of now: 3800 USD are 14854.55 PLN, 480 USD 1876.36, 600 EUR 2580, 150 PLN stay 150",
    near(at(d, "g").value_base, 3800 / 1.1 * 4.3) && near(at(d, "u").value_base, 480 / 1.1 * 4.3) && near(at(d, "r").value_base, 2580) && at(d, "z").value_base === 150);
  ok("what each cost is what was paid in zloty, and the gain the worth less it: 12854.55 for the gold, 100 less 120 for the zloty metal",
    rows(d).every(r => r.cost_known && near(r.cost_base, r.paid_base)) && near(at(d, "g").gain_base, 3800 / 1.1 * 4.3 - 2000) && near(at(d, "z").gain_base, 30), JSON.stringify(rows(d).map(r => [r.cost_base, r.gain_base])));
  ok("the costs of the category add up to the invested of its last day, in zloty", near(rows(d).reduce((s, r) => s + r.cost_base, 0), WalletHistory.portfolio(d, "metals", ON).at(-1).invested));
  ok("the same amounts in a wallet in euros are other numbers: what was paid is counted at the rate of the day into the euro, the zloty's 2000 are 439", (() => {
    const e = zloty();
    e.settings.base_currency = "EUR";
    return Holdings.rows(e, "metals", ON).find(r => r.id === "g").paid_base === 438.99;
  })());
}

done();
