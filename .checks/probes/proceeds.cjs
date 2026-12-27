// .checks/probes/proceeds.cjs
//
// Random sales whose money goes to an account (`Transactions.record` with `proceeds`), held to a count of their own written from the plain
// numbers of the wallet, calling none of the functions it holds to account: the amount booked (the quantity times the price, in the currency
// the price is in, less the fee, which is in the base currency, at the rates of the day of the sale: the rates stored for the day, or for the last
// day before it, or for the first after it, and today's where the day has none for a currency or is today; into the currency of the account, to
// the cent once), the movement in the cash log (its account, its day, its note), the balance of that account and of no other, a sale which
// names no account (nothing booked, the accounts and the log as they were), every refusal (an account which is not there, one whose part the
// project does not keep, a price of 0, an account named for a purchase or an adjustment, more than is held, an account in a currency with no
// rate) with the wallet as it was, and the net worth: a sale at the valuation in one currency and with no fee leaves it where it was when the
// money goes to an account and takes the amount of the sale out of it when the money goes nowhere.
// Quantities, prices, fees and rates are quarters and powers of two, so that every sum is exact and compared exactly.
// usage: node .checks/probes/proceeds.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 464647 });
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
/** The days the sales are dated on: far back, near, yesterday, today; the rates are stored for some of them. */
const DAYS = ["2025-03-10", "2025-12-31", "2026-02-28", "2026-05-20", plusDays(TODAY, -40), plusDays(TODAY, -9), plusDays(TODAY, -1), TODAY];
const RATES = [0.25, 0.5, 1, 2, 4, 8];
/** A cent-rounding of mine: half away from 0. */
const r2 = (x) => Math.sign(x) * Math.round(Math.abs(x) * 100) / 100;
const blank = (v) => v === null || v === undefined || v === "";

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

/** Whether a currency's rate of a day comes from the table of stored days (and not from today's), for the tally. */
function storedFor(w, currency, day) {
  if(currency === "EUR" || day >= TODAY) return false;
  const days = Object.keys(w.fx_history).sort();
  return !!days.length && !!Number(w.fx_history[days.filter(d => d <= day).at(-1) ?? days[0]]?.[currency]);
}

const seen = {};
const off = { crash: [], booked: [], log: [], balance: [], none: [], refused: [], kept: [], worth: [], saved: [] };
let sales = 0, booked = 0, outside = 0, refusals = 0, worthChecked = 0;

for(let i = 0; i < RUNS; i++) {
  try {
    const w = wallet();
    const own = pick(["webg", "gpc", "edo0134"]);
    const a = w.assets.find(x => x.id === own);
    a.opening_quantity = 1000;
    a.price = pick([1, 2, 4, 8, 16, 0.5]);
    const scenario = pick(["account", "account", "account", "account", "account", "account", "outside", "outside", "unknown", "unkept", "norate", "purchase", "valuation", "valuation"]);
    let proceeds = null, type = "sell";
    if(scenario === "account") proceeds = pick(w.cash.map(c => c.id));
    else if(scenario === "outside") proceeds = pick([null, undefined, ""]);
    else if(scenario === "unknown") proceeds = "nope";
    else if(scenario === "unkept") { w.parts = ["cash"]; proceeds = "emergency"; }
    else if(scenario === "valuation") { // a wallet counting in the currency of the instrument, an account in it: the sale at the valuation, no fee
      w.settings.base_currency = a.currency;
      w.cash.push({ id: "v", name: "V", role: "other", currency: a.currency, amount: pick([0, 10.25, 500]) });
      proceeds = pick(w.cash.filter(c => c.currency === a.currency).map(c => c.id));
    }
    else if(scenario === "norate") { w.cash.push({ id: "q", name: "Q", role: "other", currency: "XYZ", amount: 0 }); proceeds = "q"; }
    else { type = pick(["buy", "adjust"]); proceeds = pick(w.cash.map(c => c.id)); }
    const base = w.settings.base_currency;
    const valued = scenario === "valuation"; // at the valuation: the price of the instrument, no fee, a whole number of cents
    const quantity = valued ? pick([0.5, 1, 2, 3, 4, 5]) : rnd() < 0.05 ? 1001 + upTo(5) : 0.25 + upTo(80) / 4;
    const currency = valued ? null : pick([null, null, "EUR", "USD", "PLN"]);
    const price = valued ? a.price : rnd() < 0.08 ? 0 : pick([0.25, 0.5, 1, 2, 4, 8, 16, 32, 100.25, a.price, a.price]);
    const fee = valued ? 0 : pick([0, 0, 0.25, 1, 2.5, 5]);
    const day = pick(DAYS);

    // my count of what must happen
    const account = blank(proceeds) ? null : w.cash.find(c => c.id === proceeds);
    let wantKey = null, mine = 0;
    if(type !== "sell" && !blank(proceeds)) wantKey = "warn_proceeds_only_sale";
    else if(type === "sell" && quantity > 1000 + 1e-9) wantKey = "warn_sell_more";
    else if(!blank(proceeds)) {
      if(w.parts && !w.parts.includes("emergency") && account?.role === "emergency") wantKey = "err_part_off";
      else if(!account) wantKey = "err_value_choice";
      else if(!price) wantKey = "warn_proceeds_need_price";
      else if(account.currency === "XYZ") wantKey = "err_fx_missing";
      else {
        const paid = currency ?? a.currency;
        mine = r2(rateOf(w, account.currency, day) * (quantity * price / rateOf(w, paid, day) - fee));
      }
    }

    const worthIn = (e) => core.Valuation.summary(e).net_worth;
    const single = type === "sell" && account && account.currency === base && a.currency === base && !fee && blank(currency) && price === a.price && !wantKey
      && Math.round(quantity * price * 100) === quantity * price * 100;
    const was = clone(w), text = JSON.stringify(w), worthBefore = single ? worthIn(w) : null;
    let got = null, key = null;
    sales++;
    try { got = core.Transactions.record(w, { assetId: a.id, type, quantity, price, fee, date: day, updatePrice: false, currency, proceeds }); }
    catch(e) { key = e.key; }
    bump(seen, `scenario: ${scenario}`);

    if(wantKey || key) {
      refusals++;
      bump(seen, `refused: ${wantKey}`);
      if(key !== wantKey) off.refused.push(`run ${i}: ${scenario}, ${type} ${quantity} of ${a.id} at ${price} ${currency}: code ${key}, mine ${wantKey}`);
      if(JSON.stringify(w) !== text) off.kept.push(`run ${i}: refused (${key}), yet the wallet changed`);
      continue;
    }
    if(w.transactions.length !== was.transactions.length + 1 || w.transactions.at(-1).type !== type || w.transactions.at(-1).date !== day || w.transactions.at(-1).quantity !== quantity) {
      off.saved.push(`run ${i}: the transaction is not the one asked for`);
    }
    if(!account) {
      outside++;
      bump(seen, "sale: outside, saved");
      if(got !== 0) off.none.push(`run ${i}: no account, yet ${got} given back`);
      if(JSON.stringify([w.cash, w.cash_log]) !== JSON.stringify([was.cash, was.cash_log])) off.none.push(`run ${i}: no account, yet the accounts or the log changed`);
    }
    else {
      booked++;
      bump(seen, "sale: to an account, saved");
      if(got !== mine) off.booked.push(`run ${i}: ${scenario} ${quantity} × ${price} ${currency ?? a.currency} less ${fee}, ${a.currency} instrument, ${account.currency} account, ${day}: booked ${got}, mine ${mine}`);
      const added = w.cash_log.length - was.cash_log.length, entry = w.cash_log.at(-1);
      if(mine === 0 ? added !== 0 : (added !== 1 || entry.account_id !== account.id || entry.amount !== mine || entry.date !== day || entry.note !== `Sale: ${a.name}`)) {
        off.log.push(`run ${i}: the log has ${added} movements more${entry ? `, the last ${entry.account_id} ${entry.amount} ${entry.date} "${entry.note}"` : ""}, mine ${mine} on ${account.id} ${day}`);
      }
      for(const c of w.cash) {
        const old = was.cash.find(x => x.id === c.id).amount;
        const wants = c.id === account.id ? r2(old + mine) : old;
        if(c.amount !== wants) off.balance.push(`run ${i}: ${c.id} holds ${c.amount}, mine ${wants}`);
      }
      // what the tally needs to know about the cases
      const paid = currency ?? a.currency;
      if(new Set([paid, a.currency, account.currency]).size === 3) bump(seen, "currencies: price, instrument and account all different");
      if(paid !== account.currency) bump(seen, "currencies: price and account differ");
      if(fee) bump(seen, "fee: above 0");
      if(base !== "EUR") bump(seen, "base: not the euro");
      if(storedFor(w, account.currency, day) || storedFor(w, paid, day)) bump(seen, "rates: of a day stored");
      if(day === TODAY) bump(seen, "rates: today's, the day is today");
      else if(account.currency !== "EUR" && !storedFor(w, account.currency, day)) bump(seen, "rates: today's, the stored days lack the currency");
      const exact = rateOf(w, account.currency, day) * (quantity * price / rateOf(w, paid, day) - fee);
      if(Math.abs(exact * 100 - Math.round(exact * 100)) > 1e-9) bump(seen, "amount: not whole cents");
      if(exact < 0) bump(seen, "amount: below 0");
      if(mine === 0) bump(seen, "amount: rounds to 0");
      if(single) {
        worthChecked++;
        bump(seen, "net worth: to an account");
        if(Math.abs(worthIn(w) - worthBefore) > 1e-6) off.worth.push(`run ${i}: sold ${quantity} at the valuation ${price} to ${account.id}, the net worth moved ${worthIn(w) - worthBefore}`);
      }
    }
    // the same sale with the money going nowhere: the net worth falls by the amount of the sale
    if(single) {
      const e = clone(was);
      core.Transactions.record(e, { assetId: a.id, type, quantity, price, fee, date: day, updatePrice: false, currency, proceeds: null });
      bump(seen, "net worth: outside");
      if(Math.abs(worthBefore - worthIn(e) - quantity * price) > 1e-6) off.worth.push(`run ${i}: sold ${quantity} at ${price} to nowhere, the net worth fell by ${worthBefore - worthIn(e)}, mine ${quantity * price}`);
    }
  } catch(e) { off.crash.push(`run ${i}: ${String(e.stack || e).slice(0, 300)}`); }
}

console.log(`${RUNS} wallets made, ${sales} sales (${booked} to an account, ${outside} to nowhere, ${refusals} refused), ${worthChecked} of them at the valuation in one currency`);
list(seen);
const min = Math.max(1, Math.floor(RUNS / 100));
const lack = thin(seen, ["sale: to an account, saved", "sale: outside, saved", "refused: err_value_choice", "refused: err_part_off", "refused: warn_proceeds_need_price", "refused: warn_proceeds_only_sale", "refused: warn_sell_more",
  "refused: err_fx_missing", "currencies: price, instrument and account all different", "currencies: price and account differ", "fee: above 0", "base: not the euro", "rates: of a day stored", "rates: today's, the day is today",
  "rates: today's, the stored days lack the currency", "amount: not whole cents", "amount: below 0", "net worth: to an account", "net worth: outside"], min);
const too = (l) => (l.length ? "; TOO FEW: " + l.join(", ") : "");
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.booked.length && booked > 0 && !lack.length, `a sale to an account books my amount: quantity times price less the fee, at the rates of the day of the sale, in the account's currency, to the cent once (${booked} sales${too(lack)})` + show(off.booked));
say(!off.log.length && !off.balance.length, `its movement is one entry of the log with the account, the day and the note, the balance of that account is moved by it and no other balance is` + show([...off.log, ...off.balance]));
say(!off.none.length && outside > 0, `a sale which names no account books nothing: the accounts and the log as they were (${outside} sales)` + show(off.none));
say(!off.refused.length && refusals > 0, `every refusal is the one I count on, whatever the order of the faults (${refusals} refusals)` + show(off.refused));
say(!off.kept.length && !off.saved.length, "a refusal leaves the wallet as it was, and a sale which is saved holds the transaction asked for" + show([...off.kept, ...off.saved]));
say(!off.worth.length && worthChecked > 0, `at the valuation, in one currency, with no fee: the net worth stays when the money goes to an account and falls by the sale when it goes nowhere (${worthChecked} sales)` + show(off.worth));
done();
