// .checks/probes/contributed.cjs
//
// Random wallets held to a count of their own for the money put in from outside (`WalletHistory.contributed`): one currency, prices which
// never change and no fee, so that nothing is gained, and only moves of money, each of a kind the wallet knows: a deposit, a withdrawal, a purchase
// with no account named (money from outside), a purchase paid by a withdrawal, a sale whose money is put on an account (`Transactions.record`
// with `proceeds`), a sale whose money goes nowhere, a transfer between two accounts, the deposit of a home paid from an account and a deed which
// takes the rest of its price from one. My count is the sum of what came in from outside, written from the plain numbers of the events: on
// every day it is the line the wallet gives, and, as nothing is gained, the net worth of the day too. Then the same wallet with prices which
// change (a stored price on some days) and interest which is no money from outside: the line is the one it was, the net worth is not.
// usage: node .checks/probes/contributed.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 1000, seed: 474747 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const { Cash, Transactions, WalletFile, WalletHistory, Dates } = core;
const TODAY = Dates.today();
const near = (a, b) => Math.abs(a - b) < 0.011;
/** The days the events fall on, in order. */
const DAYS = ["2026-01-05", "2026-01-12", "2026-02-03", "2026-02-20", "2026-03-09", "2026-04-01", "2026-04-18", "2026-05-06", "2026-06-15", "2026-07-30"];
const PRICES = { a: 10, b: 12.5, c: 4.75 };

/** A wallet of three instruments at prices which never move, two accounts and a loan which no payment ever touches. */
function wallet(opening) {
  return WalletFile.normalize({
    version: WalletFile.FORMAT, settings: { fx: { USD: 2 } },
    categories: { equities: { target_pct: 100, buy: true } }, buckets: { e: { category: "equities", target_pct_in_category: 100 } },
    assets: Object.entries(PRICES).map(([id, price]) => ({ id, name: id, category: "equities", bucket: "e", currency: "EUR", price, price_updated: "2026-01-01", opening_quantity: 0 })),
    cash: [{ id: "a1", name: "A1", role: "other", currency: "EUR", amount: opening[0] }, { id: "a2", name: "A2", role: "other", currency: "EUR", amount: opening[1] }],
    mortgage: { amount: 0, rate_pct: 3, term_months: 120, first_payment_date: "2099-01-01", prepayment_fee_pct: 0, default_mode: "reduce_term", events: [], bank_payment: null },
  });
}

const seen = {};
const off = { crash: [], mine: [], worth: [], prices: [], interest: [], more: [] };
let wallets = 0, daysChecked = 0, movedWorth = 0;

for(let i = 0; i < RUNS; i++) {
  try {
    const opening = [pick([0, 250, 1000.5]), pick([0, 40, 700])];
    const d = wallet(opening);
    const held = { a: 0, b: 0, c: 0 };
    let outside = opening[0] + opening[1]; // what came in from outside up to the day, by my count
    const flows = []; // [day, what came in that day]
    let deposit = null, deed = null;
    const put = (day, amount) => { flows.push([day, amount]); };
    for(const day of DAYS) {
      for(let k = 1 + upTo(2); k > 0; k--) {
        const kind = pick(["deposit", "withdraw", "buy", "buy-paid", "sell-account", "sell-nowhere", "transfer", "home"]);
        const acc = pick(["a1", "a2"]), other = acc === "a1" ? "a2" : "a1";
        const id = pick(["a", "b", "c"]), price = PRICES[id], q = 1 + upTo(4), x = pick([25, 100, 133.5, 500]);
        if(kind === "deposit") { Cash.record(d, { accountId: acc, amount: x, date: day }); put(day, x); }
        else if(kind === "withdraw") { Cash.record(d, { accountId: acc, amount: -x, date: day }); put(day, -x); }
        else if(kind === "buy") { Transactions.record(d, { assetId: id, type: "buy", quantity: q, price, date: day }); held[id] += q; put(day, q * price); }
        else if(kind === "buy-paid") {
          Cash.record(d, { accountId: acc, amount: -q * price, date: day });
          Transactions.record(d, { assetId: id, type: "buy", quantity: q, price, date: day });
          held[id] += q;
        }
        else if(kind === "transfer") { Cash.record(d, { accountId: acc, amount: -x, date: day }); Cash.record(d, { accountId: other, amount: x, date: day }); }
        else if(kind === "home" && !deposit) {
          deposit = { day, amount: x };
          Cash.record(d, { accountId: acc, amount: -x, date: day });
          Object.assign(d.house, { deposit_paid: x, deposit_date: day });
        }
        else if(kind === "home" && !deed && day > deposit.day) {
          const part = pick([25, 100.5]), loan = pick([0, 1000, 5000]);
          deed = { day, part };
          Cash.record(d, { accountId: acc, amount: -part, date: day });
          Object.assign(d.house, { purchase_price: loan + deposit.amount + part, value: loan + deposit.amount + part, deed_date: day });
          d.mortgage.amount = loan;
        }
        else if((kind === "sell-account" || kind === "sell-nowhere") && held[id] > 0) {
          const sold = 1 + upTo(held[id]);
          Transactions.record(d, { assetId: id, type: "sell", quantity: sold, price, date: day, proceeds: kind === "sell-account" ? acc : null });
          held[id] -= sold;
          if(kind === "sell-nowhere") put(day, -sold * price);
        }
        else continue;
        bump(seen, kind === "home" ? (deed && deed.day === day ? "a deed which takes the rest from an account" : "the deposit of a home paid from an account") : kind);
      }
    }
    const mine = (day) => opening[0] + opening[1] + flows.filter(([f]) => f <= day).reduce((s, [, a]) => s + a, 0);
    WalletHistory.rebuild(d, "2000-01-01", TODAY);
    wallets++;
    const line = WalletHistory.contributed(d);
    if(line.length !== d.history.length || !line.length) { off.mine.push(`run ${i}: ${line.length} days for ${d.history.length} snapshots`); continue; }
    for(const [k, h] of d.history.entries()) {
      daysChecked++;
      const want = mine(h.date);
      if(line[k].date !== h.date || !near(line[k].contributed, want)) off.mine.push(`run ${i}: ${h.date}: ${line[k].contributed} against my ${want}`);
      if(!near(line[k].contributed, h.net_worth)) off.worth.push(`run ${i}: ${h.date}: ${line[k].contributed} against the net worth ${h.net_worth}`);
    }

    // the same wallet with prices which change and interest which is no money from outside: the line is the one it was
    const e = clone(d);
    const days = d.history.map(h => h.date);
    for(let k = 1 + upTo(4); k > 0; k--) {
      WalletHistory.addPrice(e, pick(["a", "b", "c"]), pick(days), null, pick([1, 3.5, 40, 90.25]));
    }
    const interest = rnd() < 0.7;
    if(interest) {
      const day = pick(days);
      e.cash[0].amount += 7.5;
      e.cash_log.push({ id: "interest", date: day, account_id: "a1", amount: 7.5, note: "Free funds interest", own: false });
      e.cash_log.sort((a, b) => a.date.localeCompare(b.date));
      bump(seen, "interest which is no money from outside");
    }
    WalletHistory.rebuild(e, "2000-01-01", TODAY);
    const was = new Map(line.map(x => [x.date, x.contributed]));
    const now = WalletHistory.contributed(e);
    for(const x of now) {
      if(was.has(x.date) && !near(x.contributed, was.get(x.date))) off.prices.push(`run ${i}: ${x.date}: ${x.contributed} against ${was.get(x.date)} before the prices moved`);
    }
    // a day which only the new snapshots have holds what the day before it held: nothing moved
    for(const [k, x] of now.entries()) {
      if(!was.has(x.date)) {
        const before = [...now.slice(0, k)].reverse().find(y => was.has(y.date));
        const prior = before ? was.get(before.date) : opening[0] + opening[1];
        if(!near(x.contributed, prior)) off.more.push(`run ${i}: ${x.date}: ${x.contributed} against ${prior} of the day before`);
      }
    }
    if(e.history.some(h => !near(h.net_worth, d.history.find(y => y.date === h.date)?.net_worth ?? h.net_worth))) movedWorth++;
    bump(seen, "prices moved");
  }
  catch(err) { off.crash.push(`run ${i}: ${err.stack?.split("\n").slice(0, 3).join(" | ") ?? err}`); }
}

console.log("\ncases met:");
list(seen);
const need = ["deposit", "withdraw", "buy", "buy-paid", "sell-account", "sell-nowhere", "transfer", "the deposit of a home paid from an account", "a deed which takes the rest from an account", "interest which is no money from outside"];
const min = Math.max(10, Math.floor(RUNS / 40));
const lack = thin(seen, need, min);
const too = (l) => (l.length ? "; TOO FEW: " + l.join(", ") : "");
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.mine.length && daysChecked > 0 && !lack.length, `contributed is my count on every day of ${wallets} wallets (${daysChecked} days${too(lack)})` + show(off.mine));
say(!off.worth.length, "with nothing gained, what was put in is what the wallet is worth on every day" + show(off.worth));
say(!off.prices.length && !off.more.length && (RUNS < 200 || movedWorth > 0), `with prices which move and interest which is no money from outside, the line is the one it was (${movedWorth} wallets whose worth did change)` + show([...off.prices, ...off.more]));
done();
