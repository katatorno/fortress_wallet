// .tests/purchases.test.cjs
//
// A purchase in one step (scripts/core/wallet/purchases.js): a paper held or a new one, the currency it needs, the price given or counted
// from the amount paid, the account the money comes from, and every refusal, each of them leaving the wallet as it was, to the byte.
// Every figure is counted here by hand from the numbers of the test, not from the rates of the module which reads them.
// Run: tonka test fortress_wallet   (or: node .tests/purchases.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Instruments, Purchases, Texts, Transactions, Valuation, WalletFile, WalletHistory } = core;
const { example, asset, opens, refusal } = helpers(core);

const TODAY = "2026-12-28", DAY = "2026-11-20";
/** A new paper as a search gives it: Orlen of Warsaw, quoted in zlotys (the example has a rate for them). */
const ORLEN = { name: "Orlen", ticker: "PKN.PL", symbol: "PKN.WAR", currency: "PLN", bucket: "fortress" };
/** A new paper in francs, a currency the example lacks. */
const NESTLE = { name: "Nestle", ticker: "NESN.SW", symbol: "NESN.SW", currency: "CHF", bucket: "fortress" };
/** The example with stored rates for the day of the purchases (units per euro): 1.25 dollars, 5 zlotys; and a dollar account holding 300. */
const rated = () => {
  const d = example();
  d.fx_history = { [DAY]: { USD: 1.25, PLN: 5 } };
  d.cash.push({ id: "usd", name: "Dollar", role: "other", currency: "USD", amount: 300 });
  return d;
};
const buy = (d, spec) => Purchases.record(d, { paper: ORLEN, quantity: 2.5, amount: 50, currency: "EUR", date: DAY, ...spec }, TODAY);
const balance = (d, id) => d.cash.find(c => c.id === id).amount;
/** What a refusal comes to on `start`: its key, "data changed" if the wallet is not the same to the byte, null when it did not refuse. */
const refused = (spec, start = rated) => refusal(d => buy(d, spec), start);

// ---------------------------------------------------------------- one step: a new paper, paid from an account
{
  const d = rated();
  const r = buy(d, { from: "emergency" });
  const a = asset(d, r.assetId), t = d.transactions.at(-1), m = d.cash_log.at(-1);
  ok("Orlen for 50 euros from the emergency account: one instrument is added, with the symbol, the ticker and the currency it came with, in the bucket asked",
    r.added === true && d.assets.at(-1) === a && a.name === "Orlen" && a.ticker === "PKN.PL" && a.price_symbol === "PKN.WAR" && a.currency === "PLN" && a.bucket === "fortress" && a.category === "equities");
  ok("one transaction is added: a purchase of 2.5 units on that day, the price 20 euros (50 over 2.5), in the currency it was paid in",
    d.transactions.length === 1 && t.type === "buy" && t.asset_id === a.id && t.quantity === 2.5 && t.price === 20 && t.currency === "EUR" && t.date === DAY && t.fee === 0);
  ok("the account loses exactly the 50: one movement of that day, which is money from outside the wallet, and the amount booked is what the call says",
    r.booked === -50 && balance(d, "emergency") === 750 && d.cash_log.length === 1 && m.amount === -50 && m.date === DAY && m.own === true && m.note === "Purchase: Orlen");
  ok("the result says what was done: the instrument's id and name, the price per unit, the day, no currency added and no shares recalculated",
    r.assetId === a.id && r.name === "Orlen" && r.price === 20 && r.day === DAY && r.currency === null && r.buckets.length === 0);
  ok("the wallet still opens", opens(d));
  ok("the new instrument is priced as the purchase: 20 euros are 100 zlotys at the 5 of that day, and the day of its price is the day of the purchase", a.price === 100 && a.price_updated === DAY, JSON.stringify([a.price, a.price_updated]));
}

// ---------------------------------------------------------------- the price: given, or counted from the amount
{
  const d = rated();
  const r = buy(d, { amount: undefined, price: 20, from: "emergency" });
  ok("a price given is the price: 2.5 at 20 is the same 50 from the account", r.price === 20 && r.booked === -50 && d.transactions.at(-1).price === 20);
  const third = rated();
  const t = buy(third, { quantity: 3, amount: 50, from: "emergency" });
  ok("an amount over a quantity which is not even is a price of twelve digits (50 over 3), and the account loses the 50 and no more", t.price === 16.6666666667 && t.booked === -50 && balance(third, "emergency") === 750,
    JSON.stringify(t));
  const dollars = rated();
  const u = buy(dollars, { amount: 50, currency: "USD", from: "usd" });
  ok("an amount in dollars is a price in dollars (20), kept in dollars, and out of a dollar account it is those 50 dollars", u.price === 20 && dollars.transactions.at(-1).currency === "USD" && u.booked === -50 && balance(dollars, "usd") === 250);
  const pln = rated();
  const w = buy(pln, { amount: 50, currency: "USD", from: "emergency" });
  ok("the same 50 dollars out of an account in euros are 40 euros at 1.25 of that day, not at today's rate", w.booked === -40 && balance(pln, "emergency") === 760);
  const fee = rated();
  const f = buy(fee, { fee: 1.5, from: "emergency" });
  ok("a fee is on top of the amount, in euros: 51.5 leaves the account, and the price is still that of the amount", f.booked === -51.5 && f.price === 20 && fee.transactions.at(-1).fee === 1.5);
  const blankFee = rated();
  buy(blankFee, { fee: "", from: "emergency" });
  ok("an empty fee is no fee", blankFee.transactions.at(-1).fee === 0 && balance(blankFee, "emergency") === 750);
  ok("the price and the amount together are refused, and so are neither of them", refused({ price: 20 }) === "warn_purchase_price_or_amount" && refused({ amount: undefined }) === "warn_purchase_price_or_amount");
  ok("an empty one is none: a price of \"\" with an amount is the amount", (() => { const e = rated(); return buy(e, { price: "" }).price === 20; })());
  ok("a price or an amount of 0 or below is refused", refused({ amount: 0 }) === "warn_purchase_above_zero" && refused({ amount: -5 }) === "warn_purchase_above_zero"
    && refused({ amount: undefined, price: 0 }) === "warn_purchase_above_zero" && refused({ amount: undefined, price: -1 }) === "warn_purchase_above_zero");
  ok("a price or an amount which is no number is refused", refused({ amount: "x" }) === "err_value_number" && refused({ amount: undefined, price: "x" }) === "err_value_number");
  ok("an amount over a quantity of 0 is refused as a quantity of 0, and a quantity below 0 as one below", refused({ quantity: 0 }) === "warn_quantity_zero" && refused({ quantity: -1 }) === "warn_quantity_positive");
  ok("a price over a quantity of 0 or below is refused the same", refused({ amount: undefined, price: 20, quantity: 0 }) === "warn_quantity_zero" && refused({ amount: undefined, price: 20, quantity: -1 }) === "warn_quantity_positive");
}

// ---------------------------------------------------------------- a paper held, and a paper held twice
{
  const d = rated();
  const held = d.assets.length;
  const r = Purchases.record(d, { paper: "webg", quantity: 2, price: 14, fee: 0.5, date: DAY, from: "emergency" }, TODAY);
  ok("a paper the wallet holds is bought by its id: no instrument is added, the purchase is its", r.added === false && d.assets.length === held && d.transactions.at(-1).asset_id === "webg" && r.assetId === "webg" && r.booked === -28.5 && balance(d, "emergency") === 771.5);
  const e = rated();
  const first = buy(e, { from: "emergency" }), second = buy(e, { from: "emergency", quantity: 1, amount: 21 });
  ok("a new paper whose symbol and currency one instrument has already is that instrument: bought twice it is one, with two purchases", first.added === true && second.added === false && second.assetId === first.assetId
    && e.assets.filter(a => a.price_symbol === "PKN.WAR").length === 1 && e.transactions.length === 2);
  const spelled = rated();
  buy(spelled, { from: "emergency" });
  ok("a paper which is the same but for the case and the spaces of its symbol is the same paper: bought again it is no second instrument", Purchases.record(spelled, { paper: { ...ORLEN, symbol: " pkn.war " }, quantity: 1, price: 10, date: DAY }, TODAY).added === false && spelled.assets.filter(a => a.price_symbol === "PKN.WAR").length === 1);
  const other = rated();
  buy(other, { from: "emergency" });
  const usd = Purchases.record(other, { paper: { ...ORLEN, currency: "USD" }, quantity: 1, price: 10, date: DAY }, TODAY);
  ok("the same symbol in another currency is another instrument", usd.added === true && other.assets.filter(a => a.price_symbol === "PKN.WAR").length === 2);
  const metal = rated();
  metal.assets.push({ ...asset(metal, "webg"), id: "m1", category: "metals", price_symbol: "PKN.WAR", currency: "PLN" });
  ok("an instrument of another category with the symbol and the currency is not the paper: a new one is made", buy(metal, { from: "emergency" }).added === true);
  const spaced = rated();
  const trimmed = Purchases.record(spaced, { paper: { ...ORLEN, symbol: " pkn.war " }, quantity: 1, price: 10, date: DAY }, TODAY);
  ok("a symbol is kept in capitals and trimmed, as the form of an instrument keeps it", asset(spaced, trimmed.assetId).price_symbol === "PKN.WAR");
  const bucket = rated();
  buy(bucket, { from: "emergency" });
  const elsewhere = Purchases.record(bucket, { paper: { ...ORLEN, bucket: "sandbox" }, quantity: 1, price: 10, date: DAY }, TODAY);
  ok("the same symbol and currency among the same category's papers in another bucket is still that one", elsewhere.added === false);
  const twice = rated();
  const copy = (id) => ({ ...asset(twice, "webg"), id, name: id });
  twice.assets.push({ ...copy("dup1"), price_symbol: "ZZZ.US", currency: "USD" }, { ...copy("dup2"), price_symbol: "ZZZ.US", currency: "USD" });
  const n = twice.assets.length;
  const made = Purchases.record(twice, { paper: { name: "Zzz", ticker: "ZZZ", symbol: "ZZZ.US", currency: "USD", bucket: "fortress" }, quantity: 1, price: 5, date: DAY }, TODAY);
  ok("where two instruments have the symbol the paper is not guessed to be either: a new one is made", made.added === true && twice.assets.length === n + 1);
  ok("a paper without a symbol is added as it is, and is no one's twin", (() => {
    const x = rated();
    const a = Purchases.record(x, { paper: { name: "A", ticker: "AAA", symbol: "", currency: "EUR", bucket: "fortress" }, quantity: 1, price: 1, date: DAY }, TODAY);
    const b = Purchases.record(x, { paper: { name: "B", ticker: "BBB", symbol: "", currency: "EUR", bucket: "fortress" }, quantity: 1, price: 1, date: DAY }, TODAY);
    return a.added && b.added && a.assetId !== b.assetId;
  })());
}

// ---------------------------------------------------------------- a metal: the unit it is held in
{
  /** Gold as a search or a form gives it: the metal of the list, held in a unit. The example holds gold in ounces (`gold`) and silver. */
  const GOLD = (unit, more = {}) => ({ name: "Gold", ticker: "XAU", symbol: "XAUUSD.FOREX", currency: "USD", bucket: "metals", unit, ...more });
  const metals = (d, unit) => d.assets.filter(a => a.ticker === "XAU" && a.unit === unit);
  const d = rated();
  const held = d.assets.length;
  const r = Purchases.record(d, { paper: GOLD("g"), quantity: 10, price: 80, currency: "USD", date: DAY, from: "emergency" }, TODAY);
  const grams = asset(d, r.assetId);
  ok("gold bought in grams is a new instrument held in grams, counted in the ounces of its quotation: 31.1034768 of them, as the form of an instrument makes it",
    r.added === true && d.assets.length === held + 1 && grams.unit === "g" && grams.quote_units === 31.1034768 && grams.category === "metals" && grams.ticker === "XAU" && grams.price_symbol === "XAUUSD.FOREX", JSON.stringify(grams));
  ok("the 10 grams at 80 dollars a gram are 800 dollars, 640 euros at 1.25, out of the account, and the purchase is of 10 units at 80", r.booked === -640 && balance(d, "emergency") === 160 && d.transactions.at(-1).quantity === 10 && d.transactions.at(-1).price === 80);
  ok("gold bought in ounces is not that instrument: it is the one the wallet holds in ounces, with the same symbol and the same currency",
    (() => { const o = Purchases.record(d, { paper: GOLD("oz"), quantity: 1, price: 2400, currency: "USD", date: DAY }, TODAY); return o.added === false && o.assetId === "gold" && d.assets.length === held + 1; })());
  ok("and in grams again it is the one in grams: two purchases, one instrument", (() => { const g2 = Purchases.record(d, { paper: GOLD("g"), quantity: 5, price: 81, currency: "USD", date: DAY }, TODAY); return g2.added === false && g2.assetId === r.assetId && metals(d, "g").length === 1; })());
  const lone = rated();
  lone.assets = lone.assets.filter(a => a.id !== "gold");
  const first = Purchases.record(lone, { paper: GOLD("oz"), quantity: 1, price: 2400, currency: "USD", date: DAY }, TODAY);
  const second = Purchases.record(lone, { paper: GOLD("g"), quantity: 1, price: 80, currency: "USD", date: DAY }, TODAY);
  ok("with no gold in ounces held, a purchase of gold in grams and then one in ounces are two instruments, whatever the order: the symbol alone does not make them one",
    first.added === true && second.added === true && first.assetId !== second.assetId && asset(lone, first.assetId).quote_units === 1 && asset(lone, second.assetId).quote_units === 31.1034768);
  ok("silver is another paper than gold in the same unit", (() => { const s = rated(); const a = Purchases.record(s, { paper: GOLD("oz", { name: "Silver", ticker: "XAG", symbol: "XAGUSD.FOREX" }), quantity: 1, price: 30, currency: "USD", date: DAY }, TODAY);
    return a.added === false && a.assetId === "silver"; })());
  ok("a metal of the list in another currency than the one it is held in is another instrument", (() => { const e = rated(); const a = Purchases.record(e, { paper: GOLD("oz", { currency: "EUR" }), quantity: 1, price: 2000, date: DAY }, TODAY); return a.added === true && asset(e, a.assetId).currency === "EUR"; })());
  const none = rated();
  const bare = Purchases.record(none, { paper: GOLD(undefined), quantity: 1, price: 80, currency: "USD", date: DAY }, TODAY);
  const blank = Purchases.record(none, { paper: GOLD(""), quantity: 1, price: 80, currency: "USD", date: DAY }, TODAY);
  ok("a metal with no unit given is held in pieces, as `Instruments.add` makes it, counted in no ounces: an empty unit is none, and the same paper", bare.added === true && blank.added === false && blank.assetId === bare.assetId
    && asset(none, bare.assetId).unit === "pcs" && asset(none, bare.assetId).quote_units === 1);
  const odd = rated();
  const kilo = Purchases.record(odd, { paper: GOLD("kg"), quantity: 1, price: 80000, currency: "USD", date: DAY }, TODAY);
  ok("a unit the list does not have is kept as it is given, as `Instruments.add` keeps it, and counted in no ounces: it is its own instrument, and the same one again", kilo.added === true && asset(odd, kilo.assetId).unit === "kg" && asset(odd, kilo.assetId).quote_units === 1
    && Purchases.record(odd, { paper: GOLD("kg"), quantity: 1, price: 80000, currency: "USD", date: DAY }, TODAY).added === false);
  ok("a unit given for a share is of no use: it is held in pieces, and bought again it is the same paper whatever unit the second one comes with", (() => {
    const s = rated(); const a = buy(s, { paper: { ...ORLEN, unit: "g" } }); const b = buy(s, { paper: { ...ORLEN, unit: "oz" } });
    return a.added === true && b.added === false && asset(s, a.assetId).unit === "pcs" && asset(s, a.assetId).quote_units === 1;
  })());
  ok("a metal of one's own (a ticker the list lacks) is the paper by its symbol and currency as any other: the unit does not tell two apart", (() => {
    const s = rated(); const own = (unit) => ({ name: "Platinum", ticker: "XPT", symbol: "XPTUSD.FOREX", currency: "USD", bucket: "metals", unit });
    const a = Purchases.record(s, { paper: own("g"), quantity: 1, price: 30, currency: "USD", date: DAY }, TODAY);
    const b = Purchases.record(s, { paper: own("oz"), quantity: 1, price: 900, currency: "USD", date: DAY }, TODAY);
    return a.added === true && b.added === false && asset(s, a.assetId).unit === "g" && asset(s, a.assetId).quote_units === 1;
  })());
  ok("the wallet with the gold in grams opens", opens(d));
}

// ---------------------------------------------------------------- a currency the wallet lacks
{
  const d = rated();
  const before = JSON.stringify(d);
  const none = refusal(e => Purchases.record(e, { paper: NESTLE, quantity: 1, price: 90, date: DAY }, TODAY), rated);
  ok("a paper in a currency with no rate is refused, naming the currency, and nothing is added", none === "err_purchase_rate_needed");
  try { Purchases.record(d, { paper: NESTLE, quantity: 1, price: 90, date: DAY }, TODAY); } catch(e) {
    ok("the refusal says which currency lacks", e.key === "err_purchase_rate_needed" && e.vars.currency === "CHF");
  }
  ok("and the wallet is the same to the byte", JSON.stringify(d) === before);
  const e = rated();
  const r = Purchases.record(e, { paper: NESTLE, quantity: 1, price: 90, currency: "CHF", rate: 0.94, date: DAY, from: "emergency" }, TODAY);
  ok("with a rate the currency is added, and says so", r.currency === "CHF" && e.settings.fx.CHF === 0.94 && r.added === true && asset(e, r.assetId).currency === "CHF");
  ok("a price in francs out of an account in euros is counted at that rate: 90 francs at 0.94 to the euro, 95.74", r.booked === -95.74 && balance(e, "emergency") === 704.26);
  ok("a rate which is no rate is refused, and so is a code which is no currency", refused({ paper: NESTLE, price: 90, amount: undefined, currency: "EUR", rate: 0 }) === "err_rate"
    && refused({ paper: NESTLE, price: 90, amount: undefined, currency: "EUR", rate: -2 }) === "err_rate");
  ok("a currency which is no code is refused as a choice", refused({ paper: { ...NESTLE, currency: "francs" }, rate: 1 }) === "err_value_choice");
  const known = rated();
  const withRate = Purchases.record(known, { paper: ORLEN, quantity: 1, price: 10, currency: "EUR", rate: 99, date: DAY }, TODAY);
  ok("a rate for a currency the wallet has is not read: the zloty stays at its rate", withRate.currency === null && known.settings.fx.PLN === 4.48);
  const small = rated();
  const short = refusal(x => Purchases.record(x, { paper: NESTLE, quantity: 1, price: 9000, currency: "CHF", rate: 0.94, date: DAY, from: "emergency" }, TODAY), rated);
  ok("a purchase from an account too small leaves no currency behind, no instrument and no movement", short === "err_source_short");
  ok("the price of a currency the wallet lacks is refused as a choice, not asked of the rate", refused({ currency: "CHF" }) === "err_value_choice");
  ok("a paper of the lowercase currency is read as one", (() => { const x = rated(); return Purchases.record(x, { paper: { ...ORLEN, currency: "pln" }, quantity: 1, price: 10, currency: "EUR", date: DAY }, TODAY).added; })());
  ok("what was added a little earlier by a refusal's rehearsal is not there: a refused purchase of a new currency leaves the rate table as it was", (() => {
    const x = rated(), keys = Object.keys(x.settings.fx).join();
    try { Purchases.record(x, { paper: NESTLE, quantity: -1, price: 90, currency: "CHF", rate: 0.94, date: DAY }, TODAY); } catch(e) { /* the refusal is the point */ }
    return Object.keys(x.settings.fx).join() === keys && !Object.hasOwn(x.settings.fx, "CHF") && x.assets.length === example().assets.length;
  })());
}

// ---------------------------------------------------------------- the account
{
  ok("an account with too little is refused, saying so, and the wallet is the same to the byte: no instrument, no transaction, no movement (80 of the 70 in it)", refused({ amount: 80, quantity: 4, from: "prepay" }) === "err_source_short");
  ok("one with exactly enough pays (the amount is 70 of 70)", (() => { const x = rated(); const r = buy(x, { amount: 70, from: "prepay" }); return r.booked === -70 && balance(x, "prepay") === 0; })());
  ok("an account which is not there is refused as a choice, and nothing changes", refused({ from: "nope" }) === "err_value_choice");
  ok("no account is money from outside the app: the transaction and no movement, null and an empty text as none", ["", null, undefined].every(from => {
    const x = rated(); const r = buy(x, { from });
    return r.booked === 0 && x.cash_log.length === 0 && x.transactions.length === 1 && balance(x, "emergency") === 800;
  }));
  ok("an account in dollars pays at the rate of the day: 50 euros are 62.5 dollars at 1.25, not 54.7 at today's 1.0943", (() => {
    const x = rated(); const r = buy(x, { from: "usd" });
    return r.booked === -62.5 && balance(x, "usd") === 237.5;
  })());
  ok("an account in a currency with no rate is refused, naming it, and nothing is added", refused({ from: "x" }, () => { const x = rated(); x.cash.push({ id: "x", name: "Franc", role: "other", currency: "CHF", amount: 500 }); return x; }) === "err_fx_missing");
}

// ---------------------------------------------------------------- the day, and the rest of what is refused
{
  ok("a day after today is refused", refused({ date: "2026-12-29" }) === "err_day_future");
  ok("today is a day, and so is none given: it is today", (() => {
    const x = rated();
    const a = Purchases.record(x, { paper: "webg", quantity: 1, price: 10, date: TODAY }, TODAY), b = Purchases.record(x, { paper: "webg", quantity: 1, price: 10 }, TODAY);
    return a.day === TODAY && b.day === TODAY && x.transactions.every(t => t.date === TODAY);
  })());
  ok("a day which is not one is refused", refused({ date: "soon" }) === "err_date");
  ok("an instrument which is not there is refused as a choice", refusal(d => Purchases.record(d, { paper: "nope", quantity: 1, price: 1, date: DAY }, TODAY)) === "err_value_choice");
  ok("a paper with no bucket, or one of a bucket which does not exist, is refused", refused({ paper: { ...ORLEN, bucket: "" } }) === "warn_bucket_required" && refused({ paper: { ...ORLEN, bucket: "nope" } }) === "warn_bucket_required");
  ok("a paper which is neither an id nor a record is refused as a choice", refused({ paper: null }) === "err_value_choice" && refused({ paper: 5 }) === "err_value_choice");
  ok("a paper with no name is refused as the form of an instrument refuses it, and a quantity which is no number as a quantity of nothing", refused({ paper: { ...ORLEN, name: "" } }) === "warn_name_required" && refused({ quantity: "x" }) === "warn_quantity_zero");
  ok("a fee below 0 is refused", refused({ fee: -1 }) === "err_value_min");
  ok("every refusal above left the wallet as it was: the refused calls return a key, never \"data changed\"", [
    refused({ amount: 80, from: "prepay" }), refused({ from: "nope" }), refused({ date: "2026-12-29" }), refused({ paper: NESTLE }), refused({ fee: -1 }), refused({ quantity: 0 }), refused({ price: 20 }),
  ].every(k => typeof k === "string" && k !== "data changed"));
}

// ---------------------------------------------------------------- what was put in, and what is worth
// The example has one snapshot of its history, the 25th of November: a purchase of the 20th is in it.
{
  const put = (d) => WalletHistory.contributed(d)[0].contributed;
  const worth = (d) => Valuation.summary(d).net_worth;
  const start = rated(), from = rated(), outside = rated();
  const before = put(start);
  buy(from, { paper: "webg", amount: undefined, price: 14, quantity: 2, fee: 0.5, from: "emergency" });
  buy(outside, { paper: "webg", amount: undefined, price: 14, quantity: 2, fee: 0.5 });
  ok("a purchase from an account puts nothing in from outside: what was put in is what it was, to the cent (the two entries are of the same size, with opposite signs)", Math.abs(put(from) - before) <= 0.01, [put(from), before]);
  ok("a purchase from outside the app puts in what it cost, 2 × 14 + 0.5 = 28.5", Math.abs(put(outside) - before - 28.5) <= 0.01, [put(outside), before]);
  const dollars = rated(), dollarsFrom = rated();
  buy(dollars, { amount: 50, currency: "USD" });
  buy(dollarsFrom, { amount: 50, currency: "USD", from: "usd" });
  ok("a price in dollars is put in at the rate of the day, 50 dollars at 1.25 are 40 euros; and from a dollar account it is nothing", Math.abs(put(dollars) - put(start) - 40) <= 0.01 && Math.abs(put(dollarsFrom) - put(start)) <= 0.01, [put(dollars), put(dollarsFrom), put(start)]);
  // at the valuation, with no fee, in one currency: the money moves from one place of the wallet to another
  const priced = () => { const x = rated(); asset(x, "webg").price = 14; return x; };
  const p = priced(), q = priced(), o = priced();
  buy(q, { paper: "webg", amount: undefined, price: 14, quantity: 2, from: "emergency" });
  buy(o, { paper: "webg", amount: undefined, price: 14, quantity: 2 });
  ok("a purchase at the valuation from an account leaves the net worth as it was, and one from outside raises it by the 28", Math.abs(worth(q) - worth(p)) < 1e-9 && Math.abs(worth(o) - worth(p) - 28) < 1e-9, [worth(p), worth(q), worth(o)]);
}

// ---------------------------------------------------------------- a purchase is the steps it is made of
{
  const a = rated(), b = rated();
  const r = Purchases.record(a, { paper: "webg", quantity: 2, price: 14, fee: 0.5, date: DAY, from: "emergency" }, TODAY);
  Transactions.record(b, { assetId: "webg", type: "buy", quantity: 2, price: 14, fee: 0.5, date: DAY, source: "emergency" });
  const shape = (d) => { const e = JSON.parse(JSON.stringify(d)); for(const t of e.transactions) t.id = "t"; for(const l of e.cash_log) l.id = "l"; return JSON.stringify(e); };
  ok("a purchase of a paper held is just what the call of the transaction with the account does, nothing more", shape(a) === shape(b) && r.booked === -28.5);
  ok("a wallet which was bought into still opens, and what it holds is what it was plus the quantity", opens(a) && Transactions.heldOn(a, "webg") === Transactions.heldOn(example(), "webg") + 2);
  ok("the wallet's own shape is kept: a file written and read again is the same wallet", (() => { const x = rated(); buy(x, { from: "emergency" }); return WalletFile.parse(WalletFile.serialize(x)).assets.length === x.assets.length; })());
}

// ---------------------------------------------------------------- what a form shows while it is filled
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok("an amount over a quantity is the price of one unit, and the price over it the amount, as the purchase counts them (twelve digits)",
    same(Purchases.figures({ quantity: 3, amount: 50 }), { price: 16.6666666667, amount: 50 }) && same(Purchases.figures({ quantity: "2.5", price: "20" }), { price: 20, amount: 50 })
    && same(Purchases.figures({ quantity: 3, price: 0.1 }), { price: 0.1, amount: 0.3 }));
  ok("a price is written with two places, more only where it has them up to four, in every language and currency; a quantity with none it does not need",
    ["en", "pl", "pt"].every(lang => {
      const d = example(); d.settings.language = lang;
      const dp = lang === "en" ? "." : ",";
      return Texts.price(d, 25, "USD").includes(`25${dp}00`) && !Texts.price(d, 25, "USD").includes(`25${dp}000`) && Texts.price(d, 0.125, "EUR").includes(`0${dp}125`)
        && !Texts.price(d, 0.125, "EUR").includes(`0${dp}1250`) && Texts.price(d, 16.6666666667, "PLN").includes(`16${dp}6667`) && Texts.price(d, 25, "EUR") === Texts.amount(d, 25, "EUR", 2)
        && Texts.count(d, 2) === "2" && Texts.count(d, "2") === "2" && Texts.count(d, 0.5) === `0${dp}5` && Texts.count(d, 2.25) === `2${dp}25` && Texts.count(d, 1234.5) === Texts.num(d, 1234.5, 1);
    }) && Texts.price(example(), NaN, "PLN") === "–" && Texts.count(example(), "x") === "–");
  ok("a quantity in a message names its unit where the paper is counted in another than the piece (10 g, 0.5 oz), and is the count alone for the piece, for no unit and for an empty one",
    ["en", "pl", "pt"].every(lang => {
      const d = example(); d.settings.language = lang;
      const dp = lang === "en" ? "." : ",";
      return Texts.quantity(d, 10, "g") === "10 g" && Texts.quantity(d, 0.5, "oz") === `0${dp}5 oz` && Texts.quantity(d, 2, "pcs") === "2" && Texts.quantity(d, 2) === "2" && Texts.quantity(d, 2, "") === "2" && Texts.quantity(d, 2, null) === "2";
    }));
  ok("it is what a purchase books: the price of the one is the price the other makes", Purchases.figures({ quantity: 3, amount: 50 }).price === buy(rated(), { quantity: 3, amount: 50, from: "emergency" }).price);
  ok("it is none while the quantity is missing, no number or not above 0", [undefined, null, "", "x", 0, -1].every(q => Purchases.figures({ quantity: q, amount: 50 }) === null));
  ok("it is none while neither is given, both are, or the one given is not above 0 or no number", Purchases.figures({ quantity: 2 }) === null && Purchases.figures({ quantity: 2, price: 5, amount: 10 }) === null
    && [0, -5, "x", NaN].every(v => Purchases.figures({ quantity: 2, amount: v }) === null && Purchases.figures({ quantity: 2, price: v }) === null)
    && same(Purchases.figures({ quantity: 2, price: "", amount: 10 }), { price: 5, amount: 10 }) && same(Purchases.figures({ quantity: 2, price: null, amount: 10 }), { price: 5, amount: 10 }));
}

// ---------------------------------------------------------------- what is held for long: the opening stock, no transaction, no account
{
  const held = (spec) => Purchases.hold(rated(), { paper: ORLEN, quantity: 4, ...spec }, TODAY);
  const d = rated();
  const accounts = JSON.stringify(d.cash), log = d.cash_log.length;
  const r = Purchases.hold(d, { paper: ORLEN, quantity: 4, bought: "2024-05-06", amount: 200, current: 90 }, TODAY);
  const a = asset(d, r.assetId);
  ok("Orlen held for long: one instrument is added, with the symbol, the ticker and the currency of the search, and 4 units as its opening stock",
    r.added === true && d.assets.at(-1) === a && a.name === "Orlen" && a.price_symbol === "PKN.WAR" && a.ticker === "PKN.PL" && a.currency === "PLN" && a.opening_quantity === 4);
  ok("the day it was bought and what was paid for a unit are kept as the opening table keeps them: 200 over 4 is 50", a.bought === "2024-05-06" && a.paid === 50 && r.paid === 50 && r.day === "2024-05-06");
  ok("no transaction is made and no account is touched: nothing in the log, the balances as they were", !d.transactions.length && JSON.stringify(d.cash) === accounts && d.cash_log.length === log);
  ok("the price of the new instrument is the one now, which the search found, and the wallet opens, holding exactly the 4", a.price === 90 && opens(d) && Transactions.heldOn(d, a.id) === 4);
  const bare = held({});
  ok("with no day and no amount, neither is kept, and the price is left as an instrument is made (0)", bare.paid === null && bare.day === null);
  const x = rated();
  const y = Purchases.hold(x, { paper: ORLEN, quantity: 4 }, TODAY);
  ok("what is not given is kept as null, not as 0 or the empty text", asset(x, y.assetId).paid === null && asset(x, y.assetId).bought === null && asset(x, y.assetId).price === 0);
  const per = rated(), pr = Purchases.hold(per, { paper: ORLEN, quantity: 3, price: 16.5 }, TODAY);
  ok("a price of one unit is kept as it is, an amount over the quantity is a price of twelve digits (50 over 3)", asset(per, pr.assetId).paid === 16.5 && held({ quantity: 3, amount: 50 }).paid === 16.6666666667);
  ok("a price and an amount together are refused, as in a purchase", refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 4, price: 5, amount: 20 }, TODAY), rated) === "warn_purchase_price_or_amount");
  ok("a price or an amount of 0 or below, or one which is no number, is refused", refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 4, amount: 0 }, TODAY), rated) === "warn_purchase_above_zero"
    && refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 4, price: -1 }, TODAY), rated) === "warn_purchase_above_zero"
    && refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 4, amount: "x" }, TODAY), rated) === "err_value_number");
  ok("a quantity of 0, below 0 or no number is refused, and a day after today is refused", refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 0 }, TODAY), rated) === "warn_quantity_zero"
    && refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: -2 }, TODAY), rated) === "warn_quantity_positive"
    && refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: "x" }, TODAY), rated) === "warn_quantity_zero"
    && refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 2, bought: "2027-01-01" }, TODAY), rated) === "err_day_future");
  ok("today is the day the call is given, not the clock's: a day after it is refused though the clock is past it", refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 2, bought: "2026-12-20" }, "2026-12-10"), rated) === "err_day_future");
  ok("a paper in a currency the wallet lacks needs its rate, which adds the currency; with it the currency is added, and the wallet opens",
    refusal(e => Purchases.hold(e, { paper: NESTLE, quantity: 2 }, TODAY), rated) === "err_purchase_rate_needed" && (() => {
      const e = rated(), res = Purchases.hold(e, { paper: NESTLE, quantity: 2, rate: 0.95 }, TODAY);
      return res.currency === "CHF" && e.settings.fx.CHF === 0.95 && opens(e);
    })());
  ok("a paper which has a quantity already is refused, by name, and the wallet is as it was", refusal(e => Purchases.hold(e, { paper: "webg", quantity: 2 }, TODAY), rated) === "warn_hold_already");
  const twice = rated();
  Purchases.hold(twice, { paper: ORLEN, quantity: 4 }, TODAY);
  const afterOne = JSON.stringify(twice);
  let again = null;
  try { Purchases.hold(twice, { paper: ORLEN, quantity: 1 }, TODAY); } catch(e) { again = e; }
  ok("the same paper held twice is the one instrument: refused by name, nothing changed", again?.key === "warn_hold_already" && again.vars?.name === "Orlen" && JSON.stringify(twice) === afterOne && twice.assets.filter(q => q.price_symbol === "PKN.WAR").length === 1);
  const bought = rated();
  buy(bought, {});
  ok("a paper which was bought in the app is refused too: more of it is a purchase", (() => { try { Purchases.hold(bought, { paper: ORLEN, quantity: 1 }, TODAY); return null; } catch(e) { return e.key; } })() === "warn_hold_already");
  const empty = rated();
  empty.assets.push(WalletFile.instrument({ id: "bare", name: "Bare", category: "equities", bucket: "fortress", currency: "EUR", opening_quantity: 0 }));
  asset(empty, "bare").price = 3;
  const filled = Purchases.hold(empty, { paper: "bare", quantity: 6, bought: DAY, price: 10, current: 99 }, TODAY);
  ok("an instrument of the wallet with no quantity and no transaction is given one, and is not added", filled.added === false && asset(empty, "bare").opening_quantity === 6 && asset(empty, "bare").paid === 10 && empty.assets.filter(q => q.id === "bare").length === 1);
  ok("the price now of a paper the wallet has already is not changed by a search's: only an instrument made here is priced by it", asset(empty, "bare").price === 3);
  ok("a price now which is no number is refused after the instrument was made, and nothing of it is left: the steps run on a copy first",
    refusal(e => Purchases.hold(e, { paper: NESTLE, quantity: 2, rate: 0.95, current: "x" }, TODAY), rated) === "err_value_number"
    && refusal(e => Purchases.hold(e, { paper: ORLEN, quantity: 2, current: -3 }, TODAY), rated) !== null);
  ok("a paper which is none, and a bucket which is none, are refused as in a purchase", refusal(e => Purchases.hold(e, { paper: "nope", quantity: 1 }, TODAY), rated) === "err_value_choice"
    && refusal(e => Purchases.hold(e, { paper: { ...ORLEN, bucket: "nope" }, quantity: 1 }, TODAY), rated) === "warn_bucket_required");
  const metal = rated(), gold = Purchases.hold(metal, { paper: { name: "Gold", ticker: "XAU", symbol: "XAUUSD.FOREX", currency: "USD", bucket: "metals", unit: "g" }, quantity: 10 }, TODAY);
  ok("a metal is held in the unit it is given in", asset(metal, gold.assetId).unit === "g" && asset(metal, gold.assetId).opening_quantity === 10, JSON.stringify(asset(metal, gold.assetId)));
}

// ---------------------------------------------------------------- the instrument a paper already is, before it is booked
{
  const paper = { name: "Orlen", ticker: "PKN.PL", symbol: "PKN.WAR", currency: "PLN" };
  const d = rated();
  ok("a paper the wallet does not hold is no instrument yet", Purchases.existing(d, paper, ["equities"]) === undefined);
  const r = buy(d, {});
  const a = asset(d, r.assetId);
  ok("once bought, it is the instrument the purchase made: the one a second purchase takes (no second instrument), the bucket and all", Purchases.existing(d, paper, ["equities"]) === a && buy(d, {}).assetId === a.id
    && d.assets.filter(x => x.price_symbol === "PKN.WAR").length === 1);
  ok("the symbol and the currency are read as a purchase reads them: trimmed and in capitals, and the ticker's own where no symbol is given",
    Purchases.existing(d, { ...paper, symbol: "  pkn.war ", currency: "pln" }, ["equities"]) === a && Purchases.existing(d, { name: "Orlen", ticker: "PKN.PL", currency: "PLN" }, ["equities"]) === a);
  ok("another currency, another symbol or another category is another instrument", Purchases.existing(d, { ...paper, currency: "EUR" }, ["equities"]) === undefined
    && Purchases.existing(d, { ...paper, symbol: "PKN.XETRA" }, ["equities"]) === undefined && Purchases.existing(d, paper, ["metals"]) === undefined && Purchases.existing(d, paper, []) === undefined);
  ok("more than one category is searched, in their order: the instrument is found in the second one", Purchases.existing(d, paper, ["metals", "equities"]) === a && Purchases.existing(d, paper, ["equities", "metals"]) === a);
  ok("a paper of no symbol is never an instrument already (a paper typed by hand is new each time)", Purchases.existing(d, { name: "Hand", ticker: "", symbol: "", currency: "PLN" }, ["equities"]) === undefined);
  ok("the id of an instrument the wallet holds is that instrument, one it does not hold is none, and what is no paper is none", Purchases.existing(d, a.id, ["metals"]) === a && Purchases.existing(d, "nothing", ["equities"]) === undefined
    && Purchases.existing(d, null, ["equities"]) === undefined && Purchases.existing(d, 5, ["equities"]) === undefined);
  const gold = (unit) => ({ name: "Gold", ticker: "XAU", symbol: "", currency: "USD", unit });
  const m = rated();
  Purchases.record(m, { paper: { ...gold("g"), bucket: "metals" }, quantity: 5, amount: 300, currency: "USD", date: DAY }, TODAY);
  ok("a metal of the list is the instrument with its ticker, its unit and its currency: gold in grams is not gold in ounces (the example holds the ounces, the purchase the grams) nor gold in kilograms", Purchases.existing(m, gold("g"), ["metals"])?.unit === "g" && Purchases.existing(m, gold("oz"), ["metals"])?.unit === "oz" && Purchases.existing(m, gold("kg"), ["metals"]) === undefined
    && Purchases.existing(m, { ...gold("g"), currency: "EUR" }, ["metals"]) === undefined);
  const bare = rated();
  Instruments.add(bare, { name: "Bare", bucket: "fortress", currency: "EUR" });
  ok("an instrument has a quantity once it began with one or has a transaction, and an instrument made without either has none (what `hold` refuses and what it takes)",
    Purchases.holds(d, a) === true && Purchases.holds(rated(), asset(rated(), "webg")) === true && Purchases.holds(bare, bare.assets.at(-1)) === false
    && (() => { const h = rated(), x = Purchases.hold(h, { paper: ORLEN, quantity: 3 }, TODAY); return Purchases.holds(h, asset(h, x.assetId)); })() === true);
}

done();
