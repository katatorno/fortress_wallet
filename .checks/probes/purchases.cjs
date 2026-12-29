// .checks/probes/purchases.cjs
//
// Random purchases in one step (`Purchases.record`), held to a count of their own written from the plain numbers of the wallet, calling none of the
// functions it holds to account: a paper held, a new one, or one the wallet holds already (no second instrument of it), a new one in a currency
// the wallet lacks (with its rate, or refused for the lack of one); the price given, or the amount paid over the quantity; the amount which leaves
// the account (quantity times price, in the currency the price is in, over the rate of that day, plus the fee, which is in the base currency; into the
// account's currency at the rate of the day, to the cent once), its movement in the cash log, the balance of that account and of no other; a purchase
// with no account (the accounts and the log as they were); a metal of the list held in grams, in ounces, in none or in a unit the list lacks (it is
// the paper by its ticker, unit and currency, and a gram is counted in the ounces of its quotation); every refusal (a day after today, an account too small, a currency with no rate, a price and an
// amount both or neither, one of 0, a quantity of 0, no bucket, an account or a paper which is not there, a fee below 0), each with the wallet
// as it was to the byte; and what was put in from outside (`WalletHistory.contributed` of the first snapshot): unmoved by a purchase from an account,
// up by what the purchase cost in the base currency when it came from outside, as long as the day is no later than the snapshot's.
// Quantities, prices, fees and rates are quarters and powers of two, so that every sum is exact and compared exactly (but for the cents of an account).
// Then, by the same counting from the plain numbers: what a form shows while it is filled (`Purchases.figures`: the price of an amount, the amount of a price, none
// where the quantity or the pair is wrong) and a paper held for long (`Purchases.hold`: one new instrument with its quantity, day and what was paid for a unit,
// no transaction, account or log moved, every refusal as counted, the same paper twice refused as held already).
// usage: node .checks/probes/purchases.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 484849 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const TODAY = core.Dates.today();
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const plusDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const EXAMPLE = fs.readFileSync(path.join(P.app, "data", "wallet.example.json"), "utf8");
const SNAPSHOT = JSON.parse(EXAMPLE).history[0].date.slice(0, 10);
/** The days the purchases are dated on: far back, before and after the example's one snapshot, yesterday, today. */
const DAYS = ["2025-03-10", "2025-12-31", "2026-02-28", "2026-05-20", "2026-11-20", SNAPSHOT, plusDays(TODAY, -40), plusDays(TODAY, -9), plusDays(TODAY, -1), TODAY];
const RATES = [0.25, 0.5, 1, 2, 4, 8];
/** A cent-rounding of mine: half away from 0. */
const r2 = (x) => Math.sign(x) * Math.round(Math.abs(x) * 100) / 100;
const blank = (v) => v === null || v === undefined || v === "";
const SYMBOLS = [["PKN.WAR", "PKN.PL"], ["NKE.US", "NKE.US"], ["ABC.XETRA", "ABC.DE"], ["PKY1.F", "PKY1.F"], ["GALP.LS", "GALP.PT"]];

/** A wallet as the example is, with the base currency, today's rates, rates stored for some days and some accounts of its own at random. */
function wallet() {
  const w = core.WalletFile.parse(EXAMPLE);
  w.settings.base_currency = pick(["EUR", "EUR", "USD", "PLN"]);
  w.settings.fx = { USD: pick(RATES), PLN: pick(RATES) };
  w.fx_history = {};
  for(let k = upTo(4); k > 0; k--) {
    const day = {};
    if(rnd() < 0.8) day.USD = pick(RATES);
    if(rnd() < 0.8) day.PLN = pick(RATES);
    w.fx_history[pick(DAYS)] = day;
  }
  // no opening stock: it is valued at the instrument's price now where it has no price paid, which a purchase at another price moves, and that is not what is held to account here
  for(const a of w.assets) { a.opening_quantity = 0; a.bought = null; }
  for(let k = upTo(3); k > 0; k--) w.cash.push({ id: `x${k}`, name: `X${k}`, role: "other", currency: pick(["EUR", "USD", "PLN"]), amount: pick([0, 10.25, 500]) });
  return w;
}

/** The units of a currency for 1 unit of the base on a day, from the plain table of the wallet (mine, not `Rates.on`). */
function rateOf(w, currency, day) {
  const base = w.settings.base_currency;
  const perEuro = (c) => {
    if(c === "EUR") return 1;
    const days = Object.keys(w.fx_history).sort();
    let stored = null;
    if(day < TODAY && days.length) stored = w.fx_history[days.filter(d => d <= day).at(-1) ?? days[0]];
    return Number(stored?.[c]) || w.settings.fx[c];
  };
  return perEuro(currency) / perEuro(base);
}

const seen = {};
const off = { crash: [], refused: [], kept: [], booked: [], log: [], balance: [], none: [], paper: [], saved: [], price: [], currency: [], put: [] };
let purchases = 0, booked = 0, outside = 0, refusals = 0, added = 0, twins = 0, currencies = 0, putChecked = 0;

/** What a purchase must give, counted from the plain numbers: `{ key }` of a refusal, or the figures of a purchase which goes through. */
function count(w, s, day) {
  const held = s.paper.id ? w.assets.find(a => a.id === s.paper.id) : null;
  const account = blank(s.from) ? null : w.cash.find(c => c.id === s.from);
  const currencies = ["EUR", w.settings.base_currency, ...Object.keys(w.settings.fx)];
  const wants = {};
  if(s.fault === "future") return { key: "err_day_future" };
  if(s.fault === "paper") return { key: "err_value_choice" };
  if(s.fault === "bucket") return { key: "warn_bucket_required" };
  const own = held ? held.currency : s.paper.currency;
  const fresh = !held && !currencies.includes(own);
  if(fresh && blank(s.rate)) return { key: "err_purchase_rate_needed" };
  if(fresh && !(Number(s.rate) > 0)) return { key: "err_rate" };
  if(s.fault === "both" || s.fault === "neither") return { key: "warn_purchase_price_or_amount" };
  if(s.fault === "zeroprice") return { key: "warn_purchase_above_zero" };
  if(s.fault === "zeroqty") return { key: "warn_quantity_zero" };
  if(s.fault === "fee") return { key: "err_value_min" };
  if(s.fault === "from") return { key: "err_value_choice" };
  // the wallet after the currency is added
  const after = clone(w);
  if(fresh) after.settings.fx[own] = Number(s.rate);
  const paid = s.currency ?? own;
  const price = blank(s.amount) ? s.price : s.amount / s.quantity;
  const cost = s.quantity * price / rateOf(after, paid, day) + (s.fee || 0); // in the base currency
  wants.cost = cost;
  wants.price = price;
  wants.fresh = fresh;
  wants.after = after;
  if(account) {
    wants.moved = -r2(rateOf(after, account.currency, day) * cost);
    if(wants.moved < 0 && r2(account.amount + wants.moved) < 0) return { key: "err_source_short" };
  }
  return wants;
}

for(let i = 0; i < RUNS; i++) {
  try {
    const w = wallet();
    const first = { name: `Paper ${i}`, ticker: "T", symbol: null, currency: pick(["EUR", "USD", "PLN"]), bucket: "fortress" };
    [first.symbol, first.ticker] = pick(SYMBOLS);
    // a metal of the list in a quarter of the runs: gold or silver, held in a unit, in dollars or in euros
    if(rnd() < 0.3) Object.assign(first, { name: `Metal ${i}`, ticker: pick(["XAU", "XAG"]), currency: pick(["USD", "USD", "EUR"]), bucket: "metals", unit: pick(["g", "g", "oz", "oz", undefined, "", "kg"]) },
      { symbol: null });
    if(first.bucket === "metals") first.symbol = first.ticker === "XAU" ? "XAUUSD.FOREX" : "XAGUSD.FOREX";
    const rounds = 1 + upTo(2);
    for(let round = 0; round < rounds; round++) {
      // the paper: one held, a new one, the same new one again, one in a currency the wallet lacks
      const kind = round === 1 && rnd() < 0.6 ? "again" : pick(["held", "held", "new", "new", "new", "franc"]);
      const held = pick(["webg", "gpc", "edo0134"]);
      // the same paper again, a metal sometimes in the other unit of the two (then it is another instrument)
      const flipped = first.unit === "g" ? "oz" : "g";
      const paper = kind === "held" ? { id: held } : kind === "again" ? { ...first, unit: first.bucket === "metals" && rnd() < 0.5 ? flipped : first.unit }
        : kind === "franc" ? { ...first, name: `Franc ${i}`, symbol: "NESN.SW", ticker: "NESN.CH", currency: "CHF", bucket: "fortress", unit: undefined } : { ...first };
      const quantity = pick([0.25, 0.5, 1, 2, 4, 8]);
      const wished = pick([null, null, null, null, null, null, null, null, "future", "both", "neither", "zeroprice", "zeroqty", "from", "bucket", "paper", "fee", "short"]);
      const fault = kind === "held" && wished === "bucket" ? null : wished; // a paper held has no bucket to lack
      const useAmount = rnd() < 0.4;
      const unit = pick([0.25, 0.5, 1, 2, 4, 8, 16, 32, 100.25]);
      const day = fault === "future" ? plusDays(TODAY, 1 + upTo(3)) : pick(DAYS);
      const spec = { paper: kind === "held" ? paper.id : { ...paper, bucket: fault === "bucket" ? "" : paper.bucket }, date: day, quantity, fee: pick([0, 0, 0.25, 1, 2.5]),
        currency: pick([null, null, "EUR", "USD", "PLN"]), from: null, rate: null };
      if(fault === "paper") spec.paper = "nope";
      if(fault === "zeroqty") spec.quantity = 0;
      if(fault === "fee") spec.fee = -1;
      if(useAmount) spec.amount = unit * quantity; else spec.price = unit;
      if(fault === "both") { spec.price = unit; spec.amount = unit * quantity; }
      if(fault === "neither") { delete spec.price; delete spec.amount; }
      if(fault === "zeroprice") { if(useAmount) spec.amount = 0; else spec.price = 0; }
      if(kind === "franc" && rnd() < 0.75) spec.rate = pick(RATES);
      // the account: money from outside the app, or an account which holds enough, or one which holds none
      const via = fault === "from" ? "nope" : fault === "short" ? "short" : pick([null, "", undefined, "account", "account", "account", "account"]);
      if(via === "account" || via === "short") {
        const a = pick(w.cash);
        a.amount = via === "short" ? 0 : 100000;
        spec.from = a.id;
      }
      else spec.from = via;
      // what I count from: the spec as it is, the paper as a record, and the fault which is made (an account which holds nothing is no fault: it is counted like any)
      const s = { ...spec, paper: kind === "held" ? { id: paper.id } : paper, fault: fault === "short" ? null : fault };

      const was = clone(w), text = JSON.stringify(w);
      const isMetal = paper.bucket === "metals" && kind !== "held";
      const heldAlready = kind === "held" ? [] : isMetal
        ? w.assets.filter(a => a.category === "metals" && a.ticker === paper.ticker && a.unit === (paper.unit || "pcs") && a.currency === paper.currency)
        : w.assets.filter(a => a.category === "equities" && a.price_symbol === paper.symbol && a.currency === paper.currency);
      const want = count(w, s, day);
      let got = null, key = null;
      purchases++;
      try { got = core.Purchases.record(w, spec, TODAY); }
      catch(e) { key = e.key; }
      bump(seen, `paper: ${kind}`);

      if(want.key || key) {
        refusals++;
        bump(seen, `refused: ${want.key}`);
        if(key !== want.key) off.refused.push(`run ${i}: ${kind}, fault ${fault}, ${useAmount ? "amount" : "price"} ${unit} × ${spec.quantity} on ${day}, from ${spec.from}: code ${key}, mine ${want.key}`);
        if(JSON.stringify(w) !== text) off.kept.push(`run ${i}: refused (${key}), yet the wallet changed`);
        continue;
      }
      // a purchase which went through
      const t = w.transactions.at(-1), made = w.assets.length - was.assets.length;
      const account = blank(spec.from) ? null : w.cash.find(c => c.id === spec.from);
      if(w.transactions.length !== was.transactions.length + 1 || t.type !== "buy" || t.date !== day || t.quantity !== spec.quantity || t.fee !== (spec.fee || 0)) off.saved.push(`run ${i}: the transaction is not the one asked for`);
      if(t.price !== want.price) off.price.push(`run ${i}: ${useAmount ? `amount ${spec.amount} over ${spec.quantity}` : "price"}: kept ${t.price}, mine ${want.price}`);
      if(got.price !== want.price) off.price.push(`run ${i}: the result says ${got.price}, mine ${want.price}`);
      // the paper
      const asset = w.assets.find(a => a.id === t.asset_id);
      if(kind === "held") {
        if(made !== 0 || got.added || t.asset_id !== paper.id) off.paper.push(`run ${i}: a paper held, yet ${made} instruments added`);
      }
      else if(heldAlready.length === 1) {
        twins++;
        bump(seen, "paper: new, but the wallet holds it already: no second");
        if(isMetal) bump(seen, "metal: held already, found by its ticker, unit and currency");
        if(made !== 0 || got.added || t.asset_id !== heldAlready[0].id) off.paper.push(`run ${i}: ${paper.symbol} ${paper.currency} is held, yet ${made} instruments added`);
      }
      else {
        added++;
        bump(seen, "paper: a new instrument");
        const wantsIn = { name: paper.name, ticker: paper.ticker, price_symbol: paper.symbol, currency: paper.currency, bucket: isMetal ? "metals" : "fortress", category: isMetal ? "metals" : "equities",
          unit: isMetal ? (paper.unit || "pcs") : "pcs", quote_units: isMetal && paper.unit === "g" ? 31.1034768 : 1 };
        if(isMetal) bump(seen, `metal: a new instrument in ${paper.unit || "none"}`);
        if(isMetal && kind === "again" && paper.unit !== first.unit) bump(seen, "metal: held in the other unit, so another instrument");
        if(made !== 1 || !got.added || Object.entries(wantsIn).some(([k, v]) => asset?.[k] !== v)) off.paper.push(`run ${i}: a new paper ${paper.symbol} ${paper.currency}: ${made} added, ${JSON.stringify(asset)}`);
        if(!isMetal && w.assets.filter(a => a.price_symbol === paper.symbol && a.currency === paper.currency).length !== 1) off.paper.push(`run ${i}: ${paper.symbol} ${paper.currency} is held more than once`);
        if(isMetal && w.assets.filter(a => a.ticker === paper.ticker && a.unit === (paper.unit || "pcs") && a.currency === paper.currency).length !== 1) off.paper.push(`run ${i}: ${paper.ticker} in ${paper.unit} ${paper.currency} is held more than once`);
      }
      // the currency
      if(want.fresh) {
        currencies++;
        bump(seen, "currency: added with its rate");
        if(w.settings.fx.CHF !== spec.rate || got.currency !== "CHF") off.currency.push(`run ${i}: CHF at ${spec.rate}: the wallet holds ${w.settings.fx.CHF}, the result says ${got.currency}`);
      }
      else if(got.currency !== null || JSON.stringify(w.settings.fx) !== JSON.stringify(was.settings.fx)) off.currency.push(`run ${i}: no currency to add, yet the rates changed or the result names one`);
      // the account
      const paid = spec.currency ?? asset.currency;
      if(!account) {
        outside++;
        bump(seen, "money: from outside the app");
        if(got.booked !== 0 || JSON.stringify([w.cash, w.cash_log]) !== JSON.stringify([was.cash, was.cash_log])) off.none.push(`run ${i}: no account, yet ${got.booked} booked or the accounts changed`);
      }
      else {
        booked++;
        bump(seen, "money: from an account");
        if(got.booked !== want.moved) off.booked.push(`run ${i}: ${spec.quantity} × ${want.price} ${paid} + ${spec.fee}, ${account.currency} account, ${day}: booked ${got.booked}, mine ${want.moved}`);
        const log = w.cash_log.length - was.cash_log.length, entry = w.cash_log.at(-1);
        if(want.moved === 0 ? log !== 0 : (log !== 1 || entry.account_id !== account.id || entry.amount !== want.moved || entry.date !== day || entry.own !== true || entry.note !== `Purchase: ${asset.name}`)) {
          off.log.push(`run ${i}: the log has ${log} movements more${entry ? `, the last ${entry.account_id} ${entry.amount} ${entry.date} "${entry.note}"` : ""}, mine ${want.moved} on ${account.id} ${day}`);
        }
        for(const c of w.cash) {
          const old = was.cash.find(x => x.id === c.id).amount;
          const wants = c.id === account.id ? r2(old + want.moved) : old;
          if(c.amount !== wants) off.balance.push(`run ${i}: ${c.id} holds ${c.amount}, mine ${wants}`);
        }
        if(paid !== account.currency) bump(seen, "currencies: price and account differ");
        if(new Set([paid, asset.currency, account.currency]).size === 3) bump(seen, "currencies: price, instrument and account all different");
        if(account.currency !== "EUR" && day < TODAY && w.fx_history && Object.keys(w.fx_history).length) bump(seen, "rates: of stored days in play");
        if(want.moved === 0) bump(seen, "amount: rounds to 0");
        if(account.amount === 0) bump(seen, "balance: to exactly 0");
      }
      if(useAmount) bump(seen, "price: counted from the amount");
      if(spec.fee) bump(seen, "fee: above 0");
      if(w.settings.base_currency !== "EUR") bump(seen, "base: not the euro");
      // what was put in, as of the first snapshot of the history
      const put = (d) => core.WalletHistory.contributed(d)[0].contributed;
      const dropped = clone(was);
      if(want.fresh) dropped.settings.fx.CHF = spec.rate;
      const delta = put(w) - put(dropped);
      const rateAcc = account ? rateOf(want.after, account.currency, day) : 1;
      const expected = day <= SNAPSHOT ? (account ? 0 : want.cost) : 0;
      const slack = (account ? 0.006 / Math.min(rateAcc, 1) : 0) + 0.011;
      putChecked++;
      bump(seen, account ? (day <= SNAPSHOT ? "put in: from an account, within the snapshots" : "put in: from an account, after the snapshot") : (day <= SNAPSHOT ? "put in: from outside, within the snapshots" : "put in: from outside, after the snapshot"));
      if(Math.abs(delta - expected) > slack) off.put.push(`run ${i}: ${account ? "from " + account.id : "from outside"} on ${day}: put in moved ${delta}, mine ${expected}`);
    }
  } catch(e) { off.crash.push(`run ${i}: ${String(e.stack || e).slice(0, 300)}`); }
}

// What the form of a purchase shows while it is filled (`Purchases.figures`), and what the owner has held for long (`Purchases.hold`): both counted
// here from the plain numbers, as above. Quantities, prices and amounts are powers of two, so that every figure is exact.
const FIG = [0.25, 0.5, 1, 2, 4, 8, 0, -1, "", "x", null, undefined, "2"];
const FIGP = [0.25, 0.5, 1, 4, 16, 0, -2, "", "x", null, undefined, "0.5"];
const wrongFigures = [], wrongHold = [], heldBack = [], keptHold = [];
let figured = 0, figuredNone = 0, held = 0, heldRefused = 0, heldTwice = 0;
const pos = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)))) && Number(v) > 0 ? Number(v) : null;
for(let i = 0; i < RUNS; i++) {
  try {
    const spec = { quantity: pick(FIG), price: pick(FIGP), amount: pick(FIGP) };
    const q = pos(spec.quantity), p = pos(spec.price), a = pos(spec.amount);
    const want = q === null || (p === null) === (a === null) ? null : p !== null ? { price: p, amount: p * q } : { price: a / q, amount: a };
    const got = core.Purchases.figures(spec);
    figured++;
    if(!want) figuredNone++;
    if(JSON.stringify(got) !== JSON.stringify(want)) wrongFigures.push(`run ${i}: ${JSON.stringify(spec)}: got ${JSON.stringify(got)}, mine ${JSON.stringify(want)}`);

    // a paper held for long: new, in a currency of the wallet or one it lacks, with a day, a price or an amount, or neither
    const w = wallet();
    const franc = rnd() < 0.2;
    const paper = { name: `Long ${i}`, ticker: "T", symbol: null, currency: franc ? "CHF" : pick(["EUR", "USD", "PLN"]), bucket: "fortress" };
    [paper.symbol, paper.ticker] = franc ? ["NESN.SW", "NESN.CH"] : pick(SYMBOLS);
    const wished = pick([null, null, null, null, null, "future", "both", "zeroprice", "zeroqty", "negative", "rate"]);
    const quantity = wished === "zeroqty" ? 0 : wished === "negative" ? -1 : pick([0.25, 1, 2, 8]);
    const kindOfPrice = pick(["price", "amount", "none"]);
    const unit = pick([0.25, 0.5, 1, 4, 100.25]);
    const day = wished === "future" ? plusDays(TODAY, 1 + upTo(3)) : pick([...DAYS, "", null]);
    const s = { paper, quantity, bought: day, current: pick([null, "", 5, 12.5]), rate: franc && wished !== "rate" ? pick(RATES) : null };
    if(kindOfPrice === "price") s.price = unit; else if(kindOfPrice === "amount") s.amount = unit * Math.max(quantity, 0.25);
    if(wished === "both") { s.price = unit; s.amount = unit; }
    if(wished === "zeroprice" && kindOfPrice !== "none") { delete s.price; delete s.amount; s[kindOfPrice] = 0; }
    const was = JSON.stringify(w);
    const key = wished === "future" ? "err_day_future" : wished === "zeroqty" ? "warn_quantity_zero" : wished === "negative" ? "warn_quantity_positive"
      : wished === "both" ? "warn_purchase_price_or_amount" : wished === "zeroprice" && kindOfPrice !== "none" ? "warn_purchase_above_zero" : franc && wished === "rate" ? "err_purchase_rate_needed" : null;
    let got2 = null, thrown = null;
    held++;
    try { got2 = core.Purchases.hold(w, s, TODAY); } catch(e) { thrown = e.key; }
    if(key || thrown) {
      heldRefused++;
      if(thrown !== key) wrongHold.push(`run ${i}: asked for ${wished}: code ${thrown}, mine ${key}`);
      if(JSON.stringify(w) !== was) keptHold.push(`run ${i}: refused (${thrown}), yet the wallet changed`);
      continue;
    }
    const before = JSON.parse(was), asset = w.assets.find(x => x.id === got2.assetId);
    const paid = kindOfPrice === "price" ? unit : kindOfPrice === "amount" ? Number((unit * Math.max(quantity, 0.25) / quantity).toPrecision(12)) : null;
    if(!asset || asset.opening_quantity !== quantity || (asset.bought ?? null) !== (day || null) || (asset.paid ?? null) !== paid || got2.paid !== paid || got2.quantity !== quantity) {
      wrongHold.push(`run ${i}: ${JSON.stringify(asset)} for ${quantity} on ${JSON.stringify(day)}, ${kindOfPrice} ${unit}: result ${JSON.stringify(got2)}, mine paid ${paid}`);
    }
    if(!got2.added || w.assets.length !== before.assets.length + 1 || (!blank(s.current) && asset.price !== s.current)) wrongHold.push(`run ${i}: a new paper is one new instrument, priced by what was found`);
    if(JSON.stringify([w.transactions, w.cash, w.cash_log]) !== JSON.stringify([before.transactions, before.cash, before.cash_log])) heldBack.push(`run ${i}: a paper held for long moved a transaction, an account or the log`);
    if(franc && w.settings.fx.CHF !== s.rate) wrongHold.push(`run ${i}: CHF at ${s.rate}: the wallet holds ${w.settings.fx.CHF}`);
    // the same paper again is held already: refused, the wallet as it was
    const after = JSON.stringify(w);
    heldTwice++;
    let twice = null;
    try { core.Purchases.hold(w, { ...s, quantity: 1 }, TODAY); } catch(e) { twice = e.key; }
    if(twice !== "warn_hold_already") wrongHold.push(`run ${i}: the same paper twice: code ${twice}, mine warn_hold_already`);
    if(JSON.stringify(w) !== after) keptHold.push(`run ${i}: refused as held already, yet the wallet changed`);
  } catch(e) { off.crash.push(`run ${i}: hold or figures: ${String(e.stack || e).slice(0, 300)}`); }
}

console.log(`${RUNS} wallets made, ${purchases} purchases (${booked} from an account, ${outside} from outside, ${refusals} refused), ${added} new instruments, ${twins} of a paper held already, ${currencies} currencies added, ${putChecked} counted in what was put in`);
list(seen);
const min = Math.max(1, Math.floor(RUNS / 100));
const lack = thin(seen, ["paper: held", "paper: new", "paper: franc", "paper: again", "paper: a new instrument", "paper: new, but the wallet holds it already: no second", "currency: added with its rate",
  "money: from an account", "money: from outside the app", "refused: err_day_future", "refused: err_source_short", "refused: err_purchase_rate_needed", "refused: warn_purchase_price_or_amount",
  "refused: warn_purchase_above_zero", "refused: warn_quantity_zero", "refused: err_value_choice", "refused: warn_bucket_required", "refused: err_value_min",
  "currencies: price and account differ", "currencies: price, instrument and account all different", "price: counted from the amount", "fee: above 0", "base: not the euro",
  "metal: a new instrument in g", "metal: a new instrument in oz", "metal: held already, found by its ticker, unit and currency", "metal: held in the other unit, so another instrument", "rates: of stored days in play", "put in: from an account, within the snapshots", "put in: from outside, within the snapshots", "put in: from outside, after the snapshot"], min);
const too = (l) => (l.length ? "; TOO FEW: " + l.join(", ") : "");
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.refused.length && refusals > 0 && !lack.length, `every refusal is the one I count on (${refusals} refusals${too(lack)})` + show(off.refused));
say(!off.kept.length, "a refusal leaves the wallet as it was, to the byte: no instrument, no currency, no transaction, no movement" + show(off.kept));
say(!off.booked.length && booked > 0, `a purchase from an account takes my amount: quantity times price over the rate of the day, plus the fee, in the account's currency, to the cent once (${booked} purchases)` + show(off.booked));
say(!off.log.length && !off.balance.length, "its movement is one entry of the log, own, with the account, the day and the note; the balance of that account is moved by it and no other balance is" + show([...off.log, ...off.balance]));
say(!off.none.length && outside > 0, `a purchase from no account books nothing: the accounts and the log as they were (${outside} purchases)` + show(off.none));
say(!off.saved.length && !off.price.length, "the transaction is the one asked for, its price the price given or the amount over the quantity" + show([...off.saved, ...off.price]));
say(!off.paper.length && added > 0 && twins > 0, `a new paper is one new instrument with what it came with, a paper the wallet holds already is that one, a paper held is bought by its id (${added} added, ${twins} found)` + show(off.paper));
say(!off.currency.length && currencies > 0, `a currency the wallet lacks is added with the rate given, and no other rate changes (${currencies} added)` + show(off.currency));
say(!off.put.length && putChecked > 0, `what was put in: unmoved by a purchase from an account, up by its cost from outside (${putChecked} purchases)` + show(off.put));
say(!wrongFigures.length && figured > 0 && figuredNone > 0 && figured > figuredNone, `what the form shows is the other of the price and the amount, counted as a purchase counts, and none where the quantity or the pair is wrong (${figured} sets, ${figuredNone} of them none)` + show(wrongFigures));
say(!wrongHold.length && held > 0 && heldRefused > 0 && heldTwice > 0, `a paper held for long is one new instrument with its quantity, its day and what was paid for a unit, every refusal is the one I count on, the same paper again is held already (${held} papers, ${heldRefused} refused, ${heldTwice} twice)` + show(wrongHold));
say(!heldBack.length && !keptHold.length, "a paper held for long moves no transaction, account or log, and a refusal leaves the wallet as it was, to the byte" + show([...heldBack, ...keptHold]));
done();
