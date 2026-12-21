// .checks/probes/home.cjs
//
// Random wallets held to a count of their own, written day by day from the plain data and calling none of the functions it
// holds to account: the history written by `WalletHistory.rebuild` (every field of the snapshot of every day, the days which are written,
// the home of each day: the deposit from the day it was paid, the home owned from the day of the deed with the loan its events leave that
// day, a deed or a deposit in the future), `Valuation.houseState` on days of its own, the history of the days before a change of the
// deed's day left as it was by a second rebuild, and the sale dated back (`Transactions.record`: refused with the least held at the end
// of any day from the sale on, saved otherwise, two sales of a day, a purchase and a sale of a day, an adjustment).
// Every number is counted in quarters and powers of two, so that each sum is exact and compared exactly.
// usage: node .checks/probes/home.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 1000, seed: 464646 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const NEW = core;
const TODAY = core.Dates.today();
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const plusDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
/** The days the wallets draw on: some far back, some near, today, and, for the days which may be dated after it, some to come. */
const PAST = ["2025-03-10", "2025-06-01", "2025-06-02", "2025-09-15", "2025-12-31", "2026-01-01", "2026-02-28", "2026-03-01", "2026-05-20", "2026-08-08", plusDays(TODAY, -40), plusDays(TODAY, -9), plusDays(TODAY, -1), TODAY];
const FUTURE = [plusDays(TODAY, 1), plusDays(TODAY, 30), "2099-01-01"];
/** A number of quarters: exact in binary, so every sum and every half of it is. */
const quarters = (max) => upTo(max * 4 + 1) / 4;
/** A cent-rounding of mine, for a number of quarters, which is a number of cents already: the figure itself. */
const FX = { EUR: 1, USD: 2, PLN: 4 };

/** The home and the loan, as plain data a wallet is made of; the events give their interest and principal, so that no rate counts in them. */
function homeOf() {
  const kind = pick(["none", "deposit", "owned", "owned", "future", "deposit-late"]);
  const loan = rnd() < 0.8 ? 100 + quarters(400000) : 0;
  const events = [];
  for(let k = loan ? upTo(6) : 0; k > 0; k--) {
    const date = pick(PAST);
    if(rnd() < 0.7) { const principal = quarters(900), interest = quarters(500); events.push({ id: `e${events.length}`, date, type: "payment", amount: principal + interest, interest, principal, fee_pct: null, mode: null, note: "" }); }
    else events.push({ id: `e${events.length}`, date, type: "prepayment", amount: 1 + quarters(5000), interest: null, principal: null, fee_pct: 0, mode: "reduce_term", note: "" });
  }
  const price = pick([0, 100000, 250000.5, 313000.25]);
  return {
    kind,
    house: { purchase_price: price, value: pick([0, price, price + 10000, 90000.75]), deposit_paid: kind === "none" ? 0 : pick([0, 1000, 5000.5, 24999.75]),
      deposit_date: rnd() < 0.35 ? null : pick(rnd() < 0.1 ? FUTURE : PAST), deed_date: kind === "none" || kind === "deposit" || kind === "deposit-late" ? null : kind === "future" ? pick(FUTURE) : pick(PAST) },
    mortgage: { amount: loan, rate_pct: 3, term_months: 360, first_payment_date: "2025-01-01", bank_payment: null, prepayment_fee_pct: 0, default_mode: "reduce_term", events },
  };
}

/** A wallet as plain data: instruments with their prices of some days, transactions, accounts with movements, and a home. */
function shape() {
  const home = homeOf();
  const categories = { equities: { target_pct: 60, buy: true }, metals: { target_pct: 40, buy: true } };
  const buckets = { "b-equities": { category: "equities", target_pct_in_category: 100 }, "b-metals": { category: "metals", target_pct_in_category: 100 } };
  const assets = [], transactions = [], prices = {};
  for(let i = 0, n = upTo(4); i < n; i++) {
    const id = `a${i}`, category = pick(["equities", "metals"]);
    assets.push({ id, name: `I ${i}`, ticker: "", category, bucket: `b-${category}`, currency: pick(["EUR", "EUR", "USD", "PLN"]), opening_quantity: pick([0, 0, 1, 2.5, 10, 40.25]),
      price: pick([0, 50, 101, 3000]), target_in_bucket: 0, price_updated: "2026-11-25" });
    for(let k = rnd() < 0.7 ? 1 + upTo(5) : 0; k > 0; k--) {
      const type = pick(["buy", "buy", "sell", "adjust"]);
      transactions.push({ id: `t${transactions.length}`, date: pick(PAST), asset_id: id, type, quantity: type === "adjust" ? pick([1, -1, 2.5]) : 0.25 + quarters(8), price: pick([1, 10, 100]), currency: null, fee: 0, note: "" });
    }
    if(rnd() < 0.7) {
      prices[id] = {};
      for(let k = 1 + upTo(4); k > 0; k--) prices[id][pick(PAST)] = [rnd() < 0.2 ? pick([5, 7]) : null, pick([10, 20, 40, 80.5, 160])];
    }
  }
  const cash = [], cash_log = [];
  for(let i = 0, n = upTo(4); i < n; i++) {
    cash.push({ id: `c${i}`, name: `C${i}`, role: pick(["emergency", "other"]), currency: pick(["EUR", "USD", "PLN"]), amount: quarters(5000) });
    for(let k = upTo(4); k > 0; k--) cash_log.push({ id: `l${cash_log.length}`, date: pick(PAST), account_id: `c${i}`, amount: pick([1, -1, 1]) * (0.25 + quarters(300)), note: "" });
  }
  return { kind: home.kind, wallet: { version: core.WalletFile.FORMAT, settings: { fx: { USD: FX.USD, PLN: FX.PLN } }, categories, buckets, assets, transactions, cash, cash_log, prices,
    house: home.house, mortgage: home.mortgage } };
}

// ---------------------------------------------------------------- my count
/** What is left to repay on a day, by my count: the events up to it in order, the payments of a day before its prepayments. */
function owedOn(m, day) {
  let bal = Number(m.amount);
  const events = m.events.filter(e => e.date <= day).sort((a, b) => a.date.localeCompare(b.date) || (a.type === "payment" ? 0 : 1) - (b.type === "payment" ? 0 : 1));
  for(const e of events) bal = Math.round((bal - Math.min(e.type === "payment" ? Number(e.principal) : Number(e.amount), bal)) * 100) / 100;
  return bal;
}
/** The home on a day, by my count: [status, asset, mortgage, equity]. */
function homeOn(w, day) {
  const h = w.house;
  if(h.deed_date && h.deed_date <= day) {
    const owed = owedOn(w.mortgage, day), value = Number(h.value) || Number(h.purchase_price) || 0;
    return ["owned", value, owed, value - owed];
  }
  const paid = !h.deposit_date || h.deposit_date <= day ? Number(h.deposit_paid) : 0;
  return ["deposit", paid, 0, paid];
}
/** To the cent, a half going away from 0, as a bank rounds (mine: the sign, then the magnitude). */
const r2 = (x) => Math.sign(x) * Math.round(Math.abs(x) * 100) / 100;
/** The price an instrument had on a day: the close (else the open) of the day or of the last day before it, else of the first after; the entered one with none stored. */
function priceOn(w, a, day) {
  const days = Object.keys(w.prices[a.id] || {}).sort();
  if(!days.length) return Number(a.price);
  const at = days.filter(k => k <= day).pop() ?? days[0];
  const [open, close] = w.prices[a.id][at];
  return close ?? open;
}
/** The snapshot of a day, by my count. */
function snapshotOn(w, day) {
  const snap = { date: day };
  let invested = 0, byCategory = { equities: 0, metals: 0 };
  for(const a of w.assets) {
    let q = Number(a.opening_quantity);
    for(const t of w.transactions) if(t.asset_id === a.id && t.date <= day) q += t.type === "sell" ? -t.quantity : t.quantity;
    if(Math.abs(q) < 1e-6) q = 0;
    const worth = q * (priceOn(w, a, day) / FX[a.currency]);
    invested += worth;
    byCategory[a.category] += worth;
  }
  let cash = 0;
  for(const c of w.cash) cash += (r2(c.amount - w.cash_log.filter(l => l.account_id === c.id && l.date > day).reduce((s, l) => s + l.amount, 0))) / FX[c.currency];
  const [, , owed, equity] = homeOn(w, day);
  Object.assign(snap, { investments: r2(invested), cash: r2(cash), house_equity: r2(equity), mortgage: r2(owed), net_worth: r2(invested + cash + equity), cat_equities: r2(byCategory.equities), cat_metals: r2(byCategory.metals) });
  return snap;
}
/** The days which are written, by my count: those of a stored price, a transaction or a movement of the cash, from `from` to `to`. */
function daysOf(w, from, to) {
  const all = new Set([...Object.values(w.prices).flatMap(p => Object.keys(p)), ...w.transactions.map(t => t.date), ...w.cash_log.map(l => l.date)]);
  return [...all].filter(d => d >= from && d <= to).sort();
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- the sale dated back, by my count
/** The stock of one instrument at the end of each day from `day` on, the day itself first, the least of them. */
function leastFrom(w, assetId, day) {
  const a = w.assets.find(x => x.id === assetId);
  const stockAt = (d) => w.transactions.filter(t => t.asset_id === assetId && t.date <= d)
    .reduce((q, t) => q + (t.type === "sell" ? -t.quantity : t.quantity), Number(a.opening_quantity));
  const days = [...new Set([day, ...w.transactions.filter(t => t.asset_id === assetId && t.date > day).map(t => t.date)])];
  return Math.min(...days.map(stockAt));
}

const off = { crash: [], days: [], fields: [], house: [], stable: [], sale: [], kept: [], after: [] };
const seen = {};
let wallets = 0, daysCompared = 0, fieldsCompared = 0, houseDays = 0, changes = 0, stableDays = 0, sales = 0, refused = 0, saved = 0;

for(let i = 0; i < RUNS; i++) {
  try {
    const { kind, wallet: w } = shape();
    const d = NEW.WalletFile.normalize(clone(w));
    wallets++;
    bump(seen, `home: ${kind}`);
    if(w.house.deposit_date) bump(seen, `home: a deposit with a day`);
    if(w.house.deposit_date && w.house.deposit_date > TODAY) bump(seen, "home: a deposit dated after today");
    if(w.house.deed_date && w.house.deed_date > TODAY) bump(seen, "home: a deed dated after today");
    if(w.mortgage.events.length) bump(seen, "home: a loan with events");

    // 1. the history, day by day
    const from = pick(["2025-01-01", "2025-06-01", "2026-01-01", plusDays(TODAY, -30)]);
    const to = pick([TODAY, TODAY, "2026-06-30"]);
    const written = NEW.WalletHistory.rebuild(d, from, to);
    const want = daysOf(w, from, to);
    daysCompared++;
    if(written !== want.length || !same(d.history.map(h => h.date), want)) off.days.push(`run ${i}: days written ${JSON.stringify(d.history.map(h => h.date))}, mine ${JSON.stringify(want)}`);
    for(const day of want) {
      const mine = snapshotOn(w, day), got = d.history.find(h => h.date === day);
      daysCompared++;
      if(!got) continue;
      for(const key of Object.keys(mine)) {
        fieldsCompared++;
        if(got[key] !== mine[key]) off.fields.push(`run ${i} ${kind} ${day} ${key}: code ${got[key]}, mine ${mine[key]}`);
      }
      const home = homeOn(w, day);
      bump(seen, `day: ${home[0]}${home[0] === "deposit" && home[1] === 0 && Number(w.house.deposit_paid) > 0 ? ", the deposit not paid yet" : ""}`);
      if(home[0] === "owned" && home[2] > 0) bump(seen, "day: owned with a loan owed");
    }

    // 2. the home on days of its own
    for(const day of [...PAST, ...FUTURE.slice(0, 2), "2024-01-01"].filter(() => rnd() < 0.4)) {
      const got = NEW.Valuation.houseState(d, day), mine = homeOn(w, day);
      houseDays++;
      if(!same([got.status, got.asset, got.mortgage, got.equity], mine)) off.house.push(`run ${i} ${kind} ${day}: code ${JSON.stringify([got.status, got.asset, got.mortgage, got.equity])}, mine ${JSON.stringify(mine)}`);
    }
    const today = NEW.Valuation.houseState(d), now = homeOn(w, TODAY);
    if(!same([today.status, today.asset, today.mortgage, today.equity], now)) off.house.push(`run ${i} ${kind}: today, code ${JSON.stringify(today)}, mine ${JSON.stringify(now)}`);

    // 3. a change of the deed's day, and the history written again: what lies before both days stays as it was
    if(w.house.deed_date && w.house.deed_date <= TODAY && want.length) {
      const moved = pick(PAST.filter(x => x !== w.house.deed_date));
      const first = [w.house.deed_date, moved].sort()[0];
      const before = clone(d.history.filter(h => h.date < first));
      d.house.deed_date = moved;
      w.house.deed_date = moved;
      NEW.WalletHistory.rebuild(d, from, to);
      changes++;
      stableDays += before.length;
      if(!same(before, d.history.filter(h => h.date < first))) off.stable.push(`run ${i}: the days before ${first} changed after the deed was moved to ${moved}`);
      for(const day of daysOf(w, from, to)) {
        const mine = snapshotOn(w, day), got = d.history.find(h => h.date === day);
        if(!got || !same(Object.keys(mine).map(k => got[k]), Object.keys(mine).map(k => mine[k]))) off.stable.push(`run ${i}: after the deed was moved to ${moved}, ${day} is not my count`);
      }
    }

    // 4. a sale dated back, or a purchase, an adjustment, on an instrument with transactions
    const own = w.assets.filter(a => w.transactions.some(t => t.asset_id === a.id));
    if(own.length) {
      const a = pick(own);
      const day = pick(PAST), type = pick(["sell", "sell", "sell", "buy", "adjust"]);
      const least = leastFrom(w, a.id, day);
      let quantity = pick([least, least, least + 0.25, least - 0.25, 0.25 + quarters(30)]);
      if(type === "adjust") quantity = pick([-1, 1, -least, 2.25]);
      if(!(quantity > 0 || type === "adjust") || !quantity) quantity = 0.25;
      const prior = clone(d), text = JSON.stringify(d);
      const wanted = type === "sell" && quantity > least + 1e-9 ? "warn_sell_more" : null;
      sales++;
      let key = null, held = null;
      try { NEW.Transactions.record(d, { assetId: a.id, type, quantity, price: 1, date: day, updatePrice: false }); }
      catch(e) { key = e.key; held = e.vars?.held; }
      bump(seen, `sale: ${type} ${key ? "refused" : "saved"}`);
      if(key !== wanted) off.sale.push(`run ${i}: ${type} ${quantity} of ${a.id} on ${day}, least held ${least}: code ${key}, mine ${wanted}`);
      if(key) {
        refused++;
        if(JSON.stringify(d) !== text) off.kept.push(`run ${i}: refused, yet the wallet changed`);
        if(key === "warn_sell_more" && Number(held) !== least) off.sale.push(`run ${i}: the least named is ${held}, mine ${least}`);
        if(wanted === "warn_sell_more" && quantity - least <= 0.25) bump(seen, "sale: refused by a quarter at most");
      }
      else {
        saved++;
        if(d.transactions.length !== prior.transactions.length + 1) off.sale.push(`run ${i}: saved, yet ${d.transactions.length - prior.transactions.length} transactions came`);
        if(type === "sell" && quantity === least) bump(seen, "sale: the whole of the least saved");
        const sameDay = w.transactions.some(t => t.asset_id === a.id && t.date === day);
        if(sameDay) bump(seen, "sale: on the day of another transaction");
        // a sale which the stock could bear leaves no day below what it was: the least of the days from the sale on is the least less the sale
        if(type === "sell") {
          const after = clone(w); after.transactions.push({ id: "new", date: day, asset_id: a.id, type, quantity, price: 1, currency: null, fee: 0, note: "" });
          const was = leastFrom(w, a.id, "0000-01-01"), now2 = leastFrom(after, a.id, "0000-01-01");
          if(least >= 0 && was >= 0 && now2 < -1e-9) off.after.push(`run ${i}: a sale saved which leaves a day at ${now2}`);
        }
      }
    }
  } catch(e) { off.crash.push(`run ${i}: ${String(e.stack || e).slice(0, 300)}`); }
}

console.log(`${RUNS} wallets made, ${daysCompared} histories and days compared (${fieldsCompared} fields), ${houseDays} days of the home, ${changes} deeds moved (${stableDays} days kept), ${sales} sales (${saved} saved, ${refused} refused)`);
list(seen);
const min = Math.max(1, Math.floor(RUNS / 100));
const lackHome = thin(seen, ["home: none", "home: deposit", "home: owned", "home: future", "home: deposit-late", "home: a deposit with a day", "home: a deposit dated after today", "home: a deed dated after today", "home: a loan with events"], min);
const lackDay = thin(seen, ["day: deposit", "day: deposit, the deposit not paid yet", "day: owned", "day: owned with a loan owed"], min);
const lackSale = thin(seen, ["sale: sell refused", "sale: sell saved", "sale: buy saved", "sale: adjust saved", "sale: refused by a quarter at most", "sale: the whole of the least saved", "sale: on the day of another transaction"], min);
const too = (lack) => (lack.length ? "; TOO FEW: " + lack.join(", ") : "");
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.days.length && daysCompared > 0, `the days written are those of a price, a transaction and a movement of the cash (${wallets} wallets)` + show(off.days));
say(!off.fields.length && fieldsCompared > 0 && !lackHome.length && !lackDay.length, `every field of every snapshot is my count: investments, cash, the home's equity and loan, the net worth and the categories (${fieldsCompared} fields${too([...lackHome, ...lackDay])})` + show(off.fields));
say(!off.house.length && houseDays > 0, `Valuation.houseState is my count on days of its own and today (${houseDays} days)` + show(off.house));
say(!off.stable.length && changes > 0 && stableDays > 0, `a deed moved and the history written again leaves the days before both days as they were, and the rest my count (${changes} deeds, ${stableDays} days kept)` + show(off.stable));
say(!off.sale.length && sales > 0 && refused > 0 && saved > 0 && !lackSale.length, `a sale dated back is refused where it is more than the least held from its day on, with that least, and saved otherwise (${sales} sales: ${refused} refused, ${saved} saved${too(lackSale)})` + show(off.sale));
say(!off.kept.length && refused > 0, `a refusal leaves the wallet as it was (${refused} refusals)` + show(off.kept));
say(!off.after.length, "a sale which is saved leaves no day below 0 where none was" + show(off.after));
done();
