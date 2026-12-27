// .checks/probes/loan.cjs
//
// Random loans with a fixed period and another rate after it (`Mortgage.run`), held to a count of their own. With no event: the
// balance after the fixed period against the closed form P(1+i)^f - A((1+i)^f - 1)/i, the payment after the change against the annuity of what is
// left over the months left, the balance 0 on the day of the term, and the interest of the loan the sum of the interest of its rows. With one
// prepayment, or two or three one after the other between the same two payments (in both modes, in both orders), either side of the change, planned or booked:
// their fees, and every payment of the schedule against a loop of mine
// written month by month from the rules (the rate of each payment, the fee of its period, the payment worked out again at the change for the months
// the old payment would take, counted by paying them), which calls none of the functions of the loan.
// usage: node .checks/probes/loan.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 1000, seed: 484848 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const { Mortgage, Dates } = core;
const cents = (x) => Math.round(x * 100) / 100;
const near = (a, b, tol = 0.006) => Math.abs(a - b) <= tol;

/** The payment which repays `p` in `n` months at `rate` %. */
const pmt = (p, rate, n) => { const i = rate / 1200; return i === 0 ? p / n : p * i / (1 - Math.pow(1 + i, -n)); };
/** What is left of `p` after `f` payments of `pay` at `rate` %. */
const left = (p, rate, pay, f) => { const i = rate / 1200, g = Math.pow(1 + i, f); return i === 0 ? p - pay * f : p * g - pay * (g - 1) / i; };

/** The nearest whole number to `num / den`, a half upwards: exact, for whole numbers below 2^52. */
const half = (num, den) => Math.floor((2 * num + den) / (2 * den));

/**
 * The schedule by my rules, month by month, in whole cents (so that no half of a cent is rounded by luck of the float). `L` is the loan as plain
 * numbers: its amount, the first rate `r1`, the rate after the fixed period `r2` (null: none), the term, the fixed period `f` (null: none), the
 * fee `fee1` and the fee after the period `fee2` (null: the first). The prepayments `pres` (each `{amount, mode}`) are made, in their order, after `k`
 * payments; with `booked` the first `k` payments are booked as the bank statement has them, each to the cent.
 * @returns {{rows: Array<{n:number, interest:number, payment:number, balance:number}>, fees: number[]}}
 */
function mine(L, k, pres, booked) {
  const rateOf = (n) => (L.f !== null && L.r2 !== null && n > L.f ? L.r2 : L.r1);
  const feeOf = (paid) => (L.f !== null && paid >= L.f && L.fee2 !== null ? L.fee2 : L.fee1);
  const interestOf = (bal, rate) => half(bal * Math.round(rate * 100), 120000);
  const payFor = (bal, rate, months) => { const i = rate / 1200; return i === 0 ? bal / months : 100 * (bal / 100 * i / (1 - Math.pow(1 + i, -months))); };
  let bal = Math.round(L.amount * 100), pay = payFor(bal, L.r1, L.term), payRate = L.r1, end = Infinity;
  const fees = [];
  const rows = [];
  for(let n = 1; n <= L.term + 5 && bal > 0; n++) {
    if(n - 1 === k) {
      for(const { amount, mode } of pres) {
        const a = Math.min(Math.round(amount * 100), bal);
        fees.push(a * feeOf(k) / 10000);
        bal -= a;
        if(mode === "reduce_payment" && bal > 0) { payRate = rateOf(k + 1); pay = payFor(bal, payRate, Math.max(L.term - k, 1)); end = Infinity; }
      }
      if(bal <= 0) break;
    }
    const rate = rateOf(n);
    if(rate !== payRate) {
      // the months the old payment would take at the old rate: paid one by one, until what is left is no more than 50 cents
      let b = bal, months = 0;
      while(b > 50 && months < 5000) { b = Math.round(b - (pay - interestOf(b, payRate))); months++; }
      months = Math.min(Math.max(months, 1), Math.max(L.term - n + 1, 1));
      pay = payFor(bal, rate, months);
      payRate = rate;
      end = n - 1 + months;
    }
    const interest = interestOf(bal, rate);
    let paid = pay;
    if(booked && n <= k) paid = Math.round(Math.min(pay, bal + interest));
    let principal = paid - interest;
    if(!(booked && n <= k) && (n >= L.term || n >= end || principal > bal)) principal = bal;
    if(booked && n <= k && principal > bal) principal = bal;
    bal = Math.round(bal - principal);
    rows.push({ n, interest: interest / 100, payment: (interest + principal) / 100, balance: bal / 100 });
  }
  return { rows, fees };
}

/** A loan as plain numbers. */
function draw() {
  const term = 24 + upTo(300);
  const kind = pick(["lower", "higher", "equal", "equal-fixed-to-end", "none", "zero-after", "zero-first"]);
  const r1 = kind === "zero-first" ? 0 : pick([0.5, 1.75, 3, 3.5, 4.25, 6]);
  const r2 = kind === "none" ? null : kind === "equal" ? r1 : kind === "zero-after" ? 0 : kind === "lower" ? pick([0.25, 1, 2]) : pick([5, 7.5, 9]);
  const f = kind === "none" ? null : kind === "equal-fixed-to-end" ? term : 1 + upTo(term - 1);
  const feeKind = pick(["same", "other", "other", "zero"]);
  const fee1 = pick([0, 1, 2.5]);
  const fee2 = feeKind === "same" ? null : feeKind === "zero" ? 0 : pick([2, 3.5, 5]);
  return { amount: 20000 + upTo(80000) * 4 + pick([0, 0.25, 0.5]), r1, r2, term, f, fee1, fee2, kind };
}

/** The loan as the app keeps it. */
const asLoan = (L, events = []) => ({ amount: L.amount, rate_pct: L.r1, term_months: L.term, first_payment_date: "2027-03-01", bank_payment: null,
  prepayment_fee_pct: L.fee1, default_mode: "reduce_term", events, fixed_months: L.f, variable_rate_pct: L.f === null ? null : L.r2, variable_fee_pct: L.f === null ? null : L.fee2 });

const seen = {};
const off = { crash: [], form: [], pay: [], zero: [], interest: [], rows: [], fee: [], count: [] };
let loans = 0, rowsChecked = 0;

let now = ""; // the loan and the prepayment of the run, named by a failure
for(let i = 0; i < RUNS; i++) {
  try {
    const L = draw();
    now = JSON.stringify(L);
    if(L.f === null) { L.r2 = null; L.fee2 = null; }
    const m = asLoan(L);
    const { rows, info } = Mortgage.run(m);
    const pays = rows.filter(r => r.kind.startsWith("payment"));
    loans++;
    bump(seen, L.kind);

    // no event: the closed form, the payment of the change, the end, the interest
    const i1 = L.r1 / 1200;
    const A = pmt(L.amount, L.r1, L.term);
    if(L.f !== null && L.f < L.term) {
      // the payment is not rounded and the balance is, so each month moves it by the same fraction of a cent, which the interest compounds
      const drift = 0.0055 * (i1 === 0 ? L.f : (Math.pow(1 + i1, L.f) - 1) / i1) + 0.05;
      const want = left(L.amount, L.r1, A, L.f);
      if(!near(pays[L.f - 1].balance, want, drift)) off.form.push(`run ${i}: balance after ${L.f} of ${L.term} payments ${pays[L.f - 1].balance} against ${want}`);
      const rate2 = L.r2 === null ? L.r1 : L.r2;
      const after = pmt(want, rate2, L.term - L.f);
      const tol = drift * (1 / (L.term - L.f) + rate2 / 1200) + 0.012;
      if(!near(pays[L.f].payment, after, tol)) off.pay.push(`run ${i}: payment ${L.f + 1} is ${pays[L.f].payment}, my ${after} (${rate2}% over ${L.term - L.f} months, from ${want})`);
      bump(seen, "a change inside the term");
    }
    else bump(seen, "no change inside the term");
    if(pays.length !== L.term || pays.at(-1).balance !== 0 || pays.at(-1).n !== L.term || info.end_date !== Dates.addMonths("2027-03-01", L.term - 1)) {
      off.zero.push(`run ${i}: ${pays.length} payments of ${L.term}, last balance ${pays.at(-1).balance}`);
    }
    const sum = (key) => pays.reduce((s, r) => s + r[key], 0);
    if(!near(info.total_interest, sum("interest"), 0.011) || !near(sum("payment") - L.amount, sum("interest"), 0.01 * pays.length + 0.5)) {
      off.interest.push(`run ${i}: interest ${info.total_interest} of the loan, ${sum("interest")} of its rows, ${sum("payment") - L.amount} paid over the amount`);
    }

    // one prepayment, planned or booked, either side of the change
    const k = pick([0, 1 + upTo(L.term - 2), L.f === null ? 1 : Math.max(L.f - 1, 0), L.f === null ? 2 : Math.min(L.f, L.term - 2), L.f === null ? 3 : Math.min(L.f + 1, L.term - 2)]);
    const mode = pick(["reduce_term", "reduce_payment"]);
    const balanceK = k === 0 ? L.amount : pays[k - 1].balance;
    // what is left after it is not a few euros: a payment of a euro or two, in which the rounding of the cents is a part of the principal, is worked out for
    // a number of months which a count of the months and a closed form may give a month apart, and below the interest rounded to the cent it is refused
    if(!(balanceK > 3500)) continue;
    // one prepayment, or (in two runs of five) two or three between the same two payments, each in either mode, so that the order of the modes is met too
    const pres = [{ amount: cents(Math.max(1, Math.min(balanceK - 3000, 1000 + upTo(60000)))), mode }];
    for(let more = pick([0, 0, 0, 1, 1, 2]); more > 0; more--) {
      const rest = balanceK - pres.reduce((t, p) => t + p.amount, 0);
      if(!(rest > 3500)) break;
      pres.push({ amount: cents(Math.max(1, Math.min(rest - 3000, 500 + upTo(30000)))), mode: pick(["reduce_term", "reduce_payment"]) });
    }
    const dayOf = (j) => Dates.addDays(k === 0 ? "2027-02-01" : Dates.addMonths("2027-03-01", k - 1), 10 + 4 * j);
    const events = pres.map((p, j) => ({ id: "x" + j, date: dayOf(j), type: "prepayment", amount: p.amount, mode: p.mode, note: "" }));
    const via = pick(["planned", "booked"]);
    now += " prepayments " + pres.map(p => p.amount + " " + p.mode).join(", ") + " after " + k + " payments (" + via + ")";
    let got;
    if(via === "planned") got = Mortgage.run(m, events);
    else {
      const x = asLoan(L);
      for(let j = 0; j < k; j++) x.events.push({ ...Mortgage.nextPaymentEvent(x), id: "p" + j });
      x.events.push(...events);
      got = Mortgage.run(x);
    }
    const want = mine(L, k, pres, via === "booked");
    const gotPays = got.rows.filter(r => r.kind.startsWith("payment"));
    const gotPres = got.rows.filter(r => r.kind.startsWith("prepayment"));
    const side = L.f !== null && k >= L.f ? "after the change" : "before the change";
    bump(seen, `a prepayment ${side}, ${mode}, ${via}`);
    if(pres.length > 1) {
      bump(seen, `${pres.length} prepayments between two payments, ${pres.map(p => p.mode).join(" then ")}`);
      if(side === "after the change") bump(seen, "prepayments between two payments after the change");
    }
    if(L.fee2 !== null && L.f !== null && L.fee2 !== L.fee1) bump(seen, "a fee after the period of another percent");
    let rest = balanceK;
    const amounts = pres.map(p => { const a = Math.min(p.amount, rest); rest = cents(rest - a); return a; });
    if(gotPres.length !== want.fees.length || gotPres.some((r, j) => !near(r.fee, want.fees[j], 0.0051) || !near(r.prepayment, amounts[j], 0.0051))) {
      off.fee.push(`run ${i}: the fees of ${pres.length} prepayments after ${k} payments (${side}) are ${gotPres.map(r => r.fee)}, my ${want.fees}`);
    }
    if(gotPays.length !== want.rows.length) { off.count.push(`run ${i}: ${gotPays.length} payments, my ${want.rows.length} (${side}) ${now}`); continue; }
    for(const [j, r] of gotPays.entries()) {
      rowsChecked++;
      const w = want.rows[j];
      if(r.n !== w.n || !near(r.balance, w.balance) || !near(r.payment, w.payment, 0.011) || !near(r.interest, w.interest)) {
        off.rows.push(`run ${i}: payment ${w.n}: ${r.payment}/${r.interest}/${r.balance}, my ${cents(w.payment)}/${w.interest}/${w.balance} (${side}) ${now}`);
        break;
      }
    }
  }
  catch(err) { off.crash.push(`run ${i}: ${err.message} | ${now}`); }
}

console.log("\ncases met:");
list(seen);
const need = ["lower", "higher", "equal", "equal-fixed-to-end", "none", "zero-after", "zero-first", "a change inside the term",
  "a prepayment before the change, reduce_term, planned", "a prepayment before the change, reduce_payment, planned", "a prepayment after the change, reduce_term, planned",
  "a prepayment after the change, reduce_payment, planned", "a prepayment before the change, reduce_term, booked", "a prepayment after the change, reduce_payment, booked",
  "a fee after the period of another percent", "prepayments between two payments after the change", "2 prepayments between two payments, reduce_payment then reduce_term",
  "2 prepayments between two payments, reduce_term then reduce_payment"];
const min = Math.max(10, Math.floor(RUNS / 60));
const lack = thin(seen, need, min);
const too = (l) => (l.length ? "; TOO FEW: " + l.join(", ") : "");
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.form.length && !off.pay.length, `the balance after the fixed period and the payment after it are the formulas' (${loans} loans)` + show([...off.form, ...off.pay]));
say(!off.zero.length && !off.interest.length, "the loan is repaid to 0 on the day of its term, and its interest is the sum of the interest of its rows, and the money paid over the amount borrowed (to the rounding of the months)" + show([...off.zero, ...off.interest]));
say(!off.fee.length && !off.count.length && !off.rows.length && rowsChecked > 0 && !lack.length,
  `with a prepayment on either side of the change, its fee and every payment of the schedule are my loop's (${rowsChecked} payments${too(lack)})` + show([...off.fee, ...off.count, ...off.rows]));
done();
