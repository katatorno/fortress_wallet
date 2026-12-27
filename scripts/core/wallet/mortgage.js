// scripts/core/wallet/mortgage.js
//
// The mortgage: annuity, the schedule with the payments and prepayments booked (at one
// rate, or at one for a fixed period and another after it: `rateAt`, `feeAt`), its
// projection to the end, what prepaying is worth, and every change of the loan:
// booking and deleting payments and prepayments, and the save of the home and the
// loan's parameters. No booking is cut by the schedule or records a capital part below
// 0, and no booking, save or deletion has more cut off a recorded event than before it. The loan is a part of the
// project (`Parts`): a project which does not keep it refuses every booking and every save of the home and the loan.

const Mortgage = (() => {
  const MODES = ["reduce_term", "reduce_payment"];

  /** The constant payment which repays `balance` in `months` at the annual rate `annualRatePct`. */
  function annuity(balance, annualRatePct, months) {
    if(months <= 0) return balance;
    const i = annualRatePct / 1200;
    if(Math.abs(i) < 1e-12) return balance / months;
    return balance * i / (1 - Math.pow(1 + i, -months));
  }

  /** Annual rate (%) implied by loan amount, monthly payment and number of payments. */
  function impliedRate(amount, payment, months) {
    if(months <= 0 || payment * months <= amount) return 0;
    let lo = 0, hi = 30;
    for(let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if(annuity(amount, mid, months) < payment) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** The day of the first payment of a loan: the one it holds, else the first day of the month two months on. */
  function firstPaymentDate(m) {
    const d = Dates.parse(m.first_payment_date);
    if(d) return d;
    return Dates.addMonths(Dates.today().slice(0, 8) + "01", 2);
  }

  /** The payment of a loan before any event: the bank's where it is given, else the annuity. */
  function initialPayment(m) {
    if(!Base.isBlank(m.bank_payment) && Number(m.bank_payment) !== 0) return Number(m.bank_payment);
    return annuity(Number(m.amount), Number(m.rate_pct), Number(m.term_months));
  }

  const _row = (date, kind, payment, interest, principal, prepayment, fee, balance, actual, n, rate) => ({
    date, kind, n, payment: Base.round2(payment), interest: Base.round2(interest), principal: Base.round2(principal),
    prepayment: Base.round2(prepayment), fee: Base.round2(fee), balance: Base.round2(balance), actual, rate_pct: rate,
  });

  /** What a prepayment of `amount` costs at a fee of `feePct` %: the fee, and the amount with it. */
  function prepaymentCost(amount, feePct) {
    const fee = Number(amount) * Number(feePct) / 100;
    return { fee, cost: Number(amount) + fee };
  }

  /**
   * A line of the schedule: a payment or a prepayment, booked (`actual`) or projected.
   * @typedef {object} ScheduleRow
   * @property {string} date
   * @property {"payment"|"prepayment"|"payment_plan"|"prepayment_plan"} kind  the plan kinds are projected
   * @property {number} n  the number of payments made, with this one if it is a payment
   * @property {number} payment  what is paid, in cents
   * @property {number} interest  the part of it which is interest
   * @property {number} principal  the part which repays the loan
   * @property {number} prepayment  what a prepayment repays
   * @property {number} fee  the fee of a prepayment
   * @property {number} balance  what is left to repay after this line
   * @property {boolean} actual  booked, not projected
   * @property {number} rate_pct  the annual rate (%) of the payment (of a prepayment: of the payment which follows it), so the row
   *   where it changes is where the rate does
   */

  /**
   * Where the loan stands and where the schedule ends.
   * @typedef {object} ScheduleInfo
   * @property {number} balance  what is left to repay after the events booked
   * @property {number} payment  the payment due now
   * @property {number} paid_count  the payments booked
   * @property {number} interest_paid  the interest of the payments booked
   * @property {number} fees_paid  the fees of the prepayments booked
   * @property {number} prepaid  what the prepayments booked repaid
   * @property {string} next_due  the day the next payment falls due
   * @property {number} rate_pct  the annual rate (%) of the next payment
   * @property {?string} fixed_until  the day of the last payment of the fixed period, null where the loan has none
   * @property {?number} fixed_remaining  the payments left of the fixed period, null where the loan has none
   * @property {?number} payment_after  the payment worked out for the rate after the fixed period, null where the rate does not change
   *   or has changed already (with a projection)
   * @property {?string} end_date  the day of the last payment (with a projection)
   * @property {?number} remaining_payments  the payments left, null when the loan is never repaid
   * @property {number} total_interest  the interest of the whole loan
   * @property {number} future_interest  the interest still to come
   * @property {number} total_fees  the fees of the whole loan
   * @property {number} total_prepaid  what the prepayments repay in all
   * With no projection (`project` false) only the fields down to `payment_after`, which is then null.
   */

  /** The fixed period of a loan in payments, null where it has none (an empty field, which is no 0). */
  const _fixed = (m) => Base.isBlank(m.fixed_months) ? null : Number(m.fixed_months);

  /**
   * The annual rate (%) the payment number `n` is paid at: the loan's `rate_pct` up to the last payment of the fixed period, the
   * rate after it (`variable_rate_pct`) from the next one on, where the loan has both.
   */
  function rateAt(m, n) {
    const fixed = _fixed(m);
    if(fixed === null || Base.isBlank(m.variable_rate_pct) || n <= fixed) return Number(m.rate_pct || 0);
    return Number(m.variable_rate_pct);
  }

  /**
   * The fee (%) of a prepayment made after `k` payments: that of the fixed period (`prepayment_fee_pct`) while `k` is below its
   * length, then `variable_fee_pct`, which is the same fee where it is empty.
   */
  function feeAt(m, k) {
    const fixed = _fixed(m);
    if(fixed === null || k < fixed || Base.isBlank(m.variable_fee_pct)) return Number(m.prepayment_fee_pct || 0);
    return Number(m.variable_fee_pct);
  }

  /** The number of the first payment at another rate than the one before it; null where the rate never changes. */
  function _changeAt(m) {
    const fixed = _fixed(m);
    if(fixed === null || fixed >= Number(m.term_months || 0)) return null;
    return rateAt(m, fixed + 1) === rateAt(m, fixed) ? null : fixed + 1;
  }

  /**
   * The payments a payment of `pay` at the rate `ratePct` takes to repay `balance`: whole months, a remainder of 50 cents or less
   * (the rounding of the cents, which the last payment settles) not counting as one; `fallback` where it never repays.
   */
  function _monthsLeft(balance, pay, ratePct, fallback) {
    const i = ratePct / 1200;
    const x = Math.abs(i) < 1e-12 ? balance / pay : -Math.log(1 - balance * i / pay) / Math.log1p(i);
    return Number.isFinite(x) && pay > 0 ? Math.max(Math.ceil(x - 0.5 / pay), 1) : fallback;
  }

  /**
   * Works the payment out again for the rate of payment number `n`, if it is not the one the payment in force was worked out at:
   * the annuity of what is left over the months it would take at the old payment and the old rate, which are no more than are
   * left of the term. The last of those months (`s.end`) settles what is left.
   */
  function _reprice(m, s, n) {
    const rate = rateAt(m, n);
    if(rate === s.payRate || s.bal <= 0) return;
    const toTerm = Math.max(s.term - n + 1, 1);
    const months = Math.min(_monthsLeft(s.bal, s.pay, s.payRate, toTerm), toTerm);
    s.pay = annuity(s.bal, rate, months);
    s.payRate = rate;
    s.end = n - 1 + months;
  }

  /** What is repaid ahead of the schedule, and its fee; "reduce_payment" works the payment out again at the rate of the next payment. */
  function _prepay(m, s, amount, feePct, mode, done) {
    const amt = Math.min(Number(amount), s.bal);
    const { fee } = prepaymentCost(amt, feePct);
    s.bal = Base.round2(s.bal - amt);
    if(mode === "reduce_payment" && s.bal > 0) {
      s.payRate = rateAt(m, done + 1);
      s.pay = annuity(s.bal, s.payRate, Math.max(s.term - done, 1));
      s.end = null;
    }
    return [amt, fee];
  }

  /** The recorded events booked into `s`, in the order of their days, a payment before a prepayment of its day. */
  function _bookEvents(m, s, onEvent) {
    const events = [...(m.events || [])].sort((a, b) =>
      String(a.date).localeCompare(String(b.date)) || (a.type === "payment" ? 0 : 1) - (b.type === "payment" ? 0 : 1));
    for(const e of events) {
      const d = Dates.parse(e.date);
      if(e.type === "payment") {
        _reprice(m, s, s.k + 1);
        const rate = rateAt(m, s.k + 1);
        const interest = Base.isBlank(e.interest) ? Base.round2(s.bal * (rate / 1200)) : Number(e.interest);
        let principal = Base.isBlank(e.principal) ? Number(e.amount) - interest : Number(e.principal);
        onEvent?.(e, s.bal, principal);
        principal = Math.min(principal, s.bal);
        s.bal = Base.round2(s.bal - principal);
        s.k += 1;
        s.interestPaid += interest;
        s.rows.push(_row(d, "payment", Number(e.amount), interest, principal, 0, 0, s.bal, true, s.k, rate));
      }
      else if(e.type === "prepayment") {
        onEvent?.(e, s.bal, Number(e.amount));
        const [amt, fee] = _prepay(m, s, e.amount, e.fee_pct ?? feeAt(m, s.k), e.mode || m.default_mode || "reduce_term", s.k);
        s.feesPaid += fee;
        s.prepaid += amt;
        s.rows.push(_row(d, "prepayment", 0, 0, 0, amt, fee, s.bal, true, s.k, rateAt(m, s.k + 1)));
      }
    }
  }

  /**
   * Projects what is left to the end, booking the hypothetical prepayments of `extra` on their days, into `s`: the rows follow
   * the ones booked. Gives the interest, the fees and the prepayments of the projection and, at the change of the rate, the
   * payment then. Throws Rules.RuleError for a payment which does not cover the interest.
   */
  function _project(m, s, extra, first) {
    const sorted = [...extra].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const changeAt = _changeAt(m);
    const booked = s.k;
    const out = { interest: 0, fees: 0, prepaid: 0, paymentAfter: null, n: s.k };
    let ei = 0, guard = 0;
    while(s.bal > 0.005 && guard < s.term + 1200) {
      guard += 1;
      out.n += 1;
      const n = out.n, due = Dates.addMonths(first, n - 1);
      while(ei < sorted.length && Dates.parse(sorted[ei].date) < due) {
        const e = sorted[ei++];
        if(s.bal <= 0.005) break;
        const [amt, fee] = _prepay(m, s, e.amount, e.fee_pct ?? feeAt(m, n - 1), e.mode || m.default_mode || "reduce_term", n - 1);
        out.fees += fee;
        out.prepaid += amt;
        s.rows.push(_row(Dates.parse(e.date), "prepayment_plan", 0, 0, 0, amt, fee, s.bal, false, n - 1, rateAt(m, n)));
      }
      if(s.bal <= 0.005) break;
      _reprice(m, s, n);
      if(n === changeAt && n > booked + 1) out.paymentAfter = s.pay; // the payment of the change, where the next payment is not that one
      const rate = rateAt(m, n);
      const interest = Base.round2(s.bal * (rate / 1200));
      let principal = s.pay - interest;
      if(principal <= 0) throw new Rules.RuleError("err_payment_too_low");
      if(n >= s.term || n >= (s.end ?? Infinity) || principal > s.bal) principal = s.bal;
      s.bal = Base.round2(s.bal - principal);
      out.interest += interest;
      s.rows.push(_row(due, "payment_plan", interest + principal, interest, principal, 0, 0, s.bal, false, n, rate));
    }
    return out;
  }

  /**
   * Books the recorded events (payments and prepayments), then projects to the end.
   * extraEvents: hypothetical prepayments ({date, amount, mode, fee_pct}) for simulations; an empty `fee_pct` is
   * the fee of the period of the day.
   * onEvent(e, left, given) is told of each recorded event before it is booked: what is
   * left to repay then, and what the event repays, of which no more than that is counted.
   * @returns {{rows: ScheduleRow[], info: ScheduleInfo}} throws Rules.RuleError for a payment
   *   which does not cover the interest, so the loan is never paid off
   */
  function run(m, extraEvents = [], project = true, onEvent = null) {
    const s = { bal: Number(m.amount || 0), pay: initialPayment(m), payRate: Number(m.rate_pct || 0), term: Number(m.term_months || 0),
      k: 0, interestPaid: 0, feesPaid: 0, prepaid: 0, end: null, rows: [] };
    const first = firstPaymentDate(m), fixed = _fixed(m);
    _bookEvents(m, s, onEvent);
    _reprice(m, s, s.k + 1);
    const info = {
      balance: s.bal, payment: s.pay, paid_count: s.k, interest_paid: s.interestPaid, fees_paid: s.feesPaid, prepaid: s.prepaid,
      next_due: Dates.addMonths(first, s.k), rate_pct: rateAt(m, s.k + 1),
      fixed_until: fixed === null ? null : Dates.addMonths(first, fixed - 1),
      fixed_remaining: fixed === null ? null : Math.max(fixed - s.k, 0), payment_after: null,
    };
    if(!project) return { rows: s.rows, info };

    const proj = _project(m, s, extraEvents, first);
    const last = [...s.rows].reverse().find(r => r.kind.startsWith("payment"));
    Object.assign(info, {
      payment_after: proj.paymentAfter,
      end_date: last ? last.date : null,
      remaining_payments: s.bal <= 0.005 ? proj.n - s.k : null,
      total_interest: s.interestPaid + proj.interest,
      future_interest: proj.interest,
      total_fees: s.feesPaid + proj.fees,
      total_prepaid: s.prepaid + proj.prepaid,
    });
    return { rows: s.rows, info };
  }

  /** Where the loan stands after its events, as the `info` of `run` says (a loan of nothing: a balance of 0). */
  function state(m) {
    if(!Number(m.amount)) return { balance: 0, payment: 0, paid_count: 0 };
    return run(m, [], false).info;
  }

  /**
   * The schedule with the comparison with a variant without any prepayments: `info` has, besides the
   * fields of `ScheduleInfo`, `baseline_interest`, `baseline_end`, `interest_saved` and `net_saved` (what the
   * prepayments save, less their fees); `baseRows` is the schedule of the variant.
   * @returns {{rows: ScheduleRow[], info: ScheduleInfo, baseRows: ScheduleRow[]}}
   */
  function report(m, extraEvents = []) {
    const { rows, info } = run(m, extraEvents);
    const base = run({ ...m, events: [] });
    Object.assign(info, {
      baseline_interest: base.info.total_interest,
      baseline_end: base.info.end_date,
      interest_saved: base.info.total_interest - info.total_interest,
    });
    info.net_saved = info.interest_saved - info.total_fees;
    return { rows, info, baseRows: base.rows };
  }

  /**
   * A prepayment of `amount` on `start` and on each of its anniversaries, `years` of them, to try what that would do. An empty
   * `feePct` is the fee of the period each of them falls in.
   */
  function yearlyPrepayments(start, amount, mode, feePct, years = 60) {
    return Array.from({ length: years }, (_, y) => ({
      date: Dates.addMonths(start, 12 * y), amount, mode, fee_pct: feePct,
    }));
  }

  /** The fee (%) a prepayment made now, after the payments booked, would pay. */
  const feeNow = (m) => feeAt(m, state(m).paid_count);

  /**
   * How many months of interest a prepayment's fee equals, so how long the prepayment takes to pay for it, at the rate of the next
   * payment and the fee a prepayment made now would pay (`feeNow`); null for a loan with no interest.
   */
  function prepaymentBreakEvenMonths(m) {
    const rate = rateAt(m, state(m).paid_count + 1);
    if(rate <= 0) return null;
    return feeNow(m) / (rate / 12);
  }

  /**
   * Where the rate changes in a schedule: the day of each payment whose rate is not that of the one before, with the two.
   * @param {ScheduleRow[]} rows
   * @returns {Array<{date:string, from:number, to:number}>}
   */
  function rateChanges(rows) {
    const pays = rows.filter(r => r.kind.startsWith("payment"));
    return pays.flatMap((r, i) => i && r.rate_pct !== pays[i - 1].rate_pct ? [{ date: r.date, from: pays[i - 1].rate_pct, to: r.rate_pct }] : []);
  }

  /** The payments made by a day: the booked ones dated up to it, or the ones the schedule has fallen due, the greater. */
  function _paymentsBy(m, day) {
    const booked = (m.events || []).filter(e => e.type === "payment" && Dates.parse(e.date) <= day).length;
    const first = firstPaymentDate(m), term = Number(m.term_months || 0);
    let due = 0;
    while(due < term && Dates.addMonths(first, due) <= day) due += 1;
    return Math.max(booked, due);
  }

  /**
   * The fee (%) of a prepayment made on a day, and the period it belongs to.
   * @param {object} m  the loan
   * @param {string} day  "YYYY-MM-DD"
   * @returns {{pct:number, period:?string}}  `period` is "fixed" or "variable", null for a loan with no fixed period
   */
  function feeOn(m, day) {
    const paid = _paymentsBy(m, day), fixed = _fixed(m);
    return { pct: feeAt(m, paid), period: fixed === null ? null : paid < fixed ? "fixed" : "variable" };
  }

  /**
   * The change of the rate which is ahead: the day of the first payment at the new rate, and that rate. Null where the loan has
   * no fixed period, its rate does not change, or the first payment at the new rate is the next one or is paid already.
   * @returns {?{date:string, rate_pct:number}}
   */
  function rateChange(m) {
    const at = _changeAt(m);
    if(at === null || state(m).paid_count >= at - 1) return null;
    return { date: Dates.addMonths(firstPaymentDate(m), at - 1), rate_pct: rateAt(m, at) };
  }

  /**
   * The fixed period of a loan and what follows it, as the parameters' line says: the payments of each and the day the rate of the
   * second begins (the first payment at it), null where the loan has no fixed period, or none follows it.
   *   and each period in years and months too (`fixed_years`, `fixed_rest`, `variable_years`, `variable_rest`)
   * @returns {?{fixed:number, variable:number, from:?string, fixed_years:number, fixed_rest:number, variable_years:number, variable_rest:number}}
   */
  function periods(m) {
    const fixed = _fixed(m);
    if(fixed === null) return null;
    const variable = Math.max(Number(m.term_months || 0) - fixed, 0);
    return {
      fixed, variable, from: variable > 0 ? Dates.addMonths(firstPaymentDate(m), fixed) : null,
      fixed_years: Math.floor(fixed / 12), fixed_rest: fixed % 12, variable_years: Math.floor(variable / 12), variable_rest: variable % 12,
    };
  }

  /**
   * Interest and principal of schedule rows summed by year, prepayments counted into
   * the principal.
   * @returns {Array<{year:string, interest:number, principal:number}>} oldest first
   */
  function yearlyTotals(rows) {
    const years = {};
    for(const r of rows) {
      const y = r.date.slice(0, 4);
      years[y] ??= { interest: 0, principal: 0 };
      years[y].interest += r.interest;
      years[y].principal += r.principal + r.prepayment;
    }
    return Object.keys(years).sort().map(year => ({ year, ...years[year] }));
  }

  /**
   * The payment in force on a day, among schedule rows: that of the first payment from
   * the day on. The last row, which settles what remains, counts only when no earlier
   * one is that late.
   */
  function paymentOn(rows, date) {
    const list = rows.filter(r => r.kind.startsWith("payment"));
    for(const r of list.slice(0, -1)) if(r.date >= date) return r.payment;
    return list.length ? list[list.length - 1].payment : 0;
  }

  /**
   * What a prepayment would change, as a preview: the interest saved, the fee, what is
   * gained net of it, and the end and the payment before and after. A prepayment which
   * `bookPrepayment` would refuse, the pot aside, is refused here the same way.
   * @param {{amount:any, date?:string, feePct?:any, mode:string}} prepayment  an empty date is today
   * @returns {{saved:number, fee:number, net:number, end_date:string, old_end_date:string,
   *   payment:number, old_payment:number}}
   */
  function prepaymentEffect(data, prepayment) {
    const m = data.mortgage;
    const event = _prepayment(data, prepayment);
    const before = run(m).info, after = run({ ...m, events: [...m.events, event] }).info;
    const saved = before.future_interest - after.future_interest;
    const { fee } = prepaymentCost(event.amount, event.fee_pct);
    return {
      saved, fee, net: saved - fee, end_date: after.end_date, old_end_date: before.end_date,
      payment: after.payment, old_payment: before.payment,
    };
  }

  /** Next payment to book, split into interest and principal according to the schedule. */
  function nextPaymentEvent(m) {
    const { info } = run(m, [], false);
    const interest = Base.round2(info.balance * info.rate_pct / 1200);
    const amount = Base.round2(Math.min(info.payment, info.balance + interest));
    return {
      id: Base.newId(), date: info.next_due, type: "payment", amount,
      interest, principal: Base.round2(amount - interest), note: "",
    };
  }

  // ---------------------------------------------------------------- changes of the loan
  // Each checks everything first and throws Rules.RuleError before changing anything.

  /** Whether the events recorded leave nothing to pay. */
  const paidOff = (m) => run(m, [], false).info.balance <= 0;

  /**
   * What is left to repay on a day: the balance after the events recorded up to it, those of that day included (the ones
   * after it are not in it, nor is any projection).
   * @param {object} m  the loan
   * @param {string} day  "YYYY-MM-DD"
   * @returns {number}
   */
  const balanceOn = (m, day) =>
    run({ ...m, events: m.events.filter(e => Dates.parse(e.date) <= day) }, [], false).info.balance;

  /**
   * What the schedule of a loan cuts off its events, to the cent: of a prepayment, or of
   * the capital of a payment, what is more than is left to repay at its turn.
   * `meet(e, left)` is told what is left at each event's turn.
   * @returns {Map<object, number>} the events cut, in the schedule's order, with the amounts
   */
  function _cuts(m, meet = null) {
    const cuts = new Map();
    run(m, [], false, (e, left, given) => {
      meet?.(e, left);
      const off = Base.round2(Base.round2(given) - Base.round2(left));
      if(off > 0) cuts.set(e, off);
    });
    return cuts;
  }

  /**
   * The first event, in the schedule's order, off which the loan `after` cuts more than
   * the loan `before` does, a new event being cut off nothing before; null when none.
   * What a file cuts already stands in nobody's way while it grows no larger.
   */
  function _worsened(before, after, meet = null) {
    const was = _cuts(before);
    const found = [..._cuts(after, meet)].find(([e, off]) => off > (was.get(e) || 0));
    return found ? found[0] : null;
  }

  /** The day of a recorded event, as a message names it. */
  const _dayOf = (e) => Dates.dayMonthYear(Dates.parse(e.date));

  /**
   * The check every new payment and prepayment passes: with it among the events, neither
   * it nor, more than before, any other is cut (see `_worsened`), and a new payment finds
   * something left to repay. Throws Rules.RuleError.
   */
  function _checkCounted(data, event) {
    const m = data.mortgage;
    let left = 0;
    const worse = _worsened(m, { ...m, events: [...m.events, event] }, (e, balance) => { if(e === event) left = balance; });
    if(event.type === "payment" && left <= 0) throw new Rules.RuleError("warn_mortgage_paid_off");
    if(worse === event) {
      const key = event.type === "payment" ? "warn_capital_over_balance" : "warn_prepayment_over_balance";
      throw new Rules.RuleError(key, { balance: Texts.money(data, left, 2) });
    }
    if(worse) throw new Rules.RuleError("warn_event_cut", { date: _dayOf(worse) });
  }

  /** A prepayment of the form, checked but for the pot: the event to book. */
  function _prepayment(data, { amount, date = null, feePct = null, mode }) {
    if(!Base.isNumeric(amount) || Number(amount) <= 0) throw new Rules.RuleError("warn_prepayment_amount");
    const sum = Number(amount);
    const day = Rules.date(data, date, "field_date") || Dates.today();
    const percent = Base.isBlank(feePct) ? 0 : Rules.number(data, feePct, "field_fee_pct", 0, 100);
    if(!MODES.includes(mode)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_mode") });
    const balance = balanceOn(data.mortgage, day);
    if(sum > balance + 1e-9) {
      throw new Rules.RuleError("warn_prepayment_over_balance", { balance: Texts.money(data, balance, 2) });
    }
    const event = { id: Base.newId(), date: day, type: "prepayment", amount: sum, fee_pct: percent, mode, note: "" };
    _checkCounted(data, event);
    return event;
  }

  /**
   * The prepayment pot, the cash account of that role, with what it holds in the base currency; null
   * without one.
   * @returns {{id:string, currency:string, base:number}|null}
   */
  function prepaymentPot(data) {
    const account = Cash.account(data, "prepay");
    if(!account) return null;
    const currency = account.currency || "EUR";
    return { id: account.id, currency, base: Rates.toBase(data, account.amount || 0, currency) };
  }

  /**
   * Books the next payment of the schedule; refused once the loan is paid off, and when
   * the payment is less than the interest, which would book a capital part below 0.
   */
  function bookPayment(data) {
    Parts.need(data, "loan");
    const m = data.mortgage;
    if(paidOff(m)) throw new Rules.RuleError("warn_mortgage_paid_off");
    const event = nextPaymentEvent(m);
    if(event.principal < 0) throw new Rules.RuleError("err_payment_too_low");
    _checkCounted(data, event);
    m.events.push(event);
  }

  /**
   * Books a payment as the bank statement gives it. An empty date is the day the next
   * payment is due, an empty amount or part counts as 0. Refused when nothing is left to
   * repay at its turn, and when it would be cut or have more cut off another event.
   * @param {{date?:string, amount?:any, interest?:any, principal?:any}} statement
   */
  function bookStatement(data, { date = null, amount = null, interest = null, principal = null }) {
    Parts.need(data, "loan");
    const m = data.mortgage;
    const day = Rules.date(data, date, "field_date") || run(m, [], false).info.next_due;
    const part = (v, key) => Base.isBlank(v) ? 0 : Rules.number(data, v, key, 0);
    const event = { id: Base.newId(), date: day, type: "payment", amount: part(amount, "field_payment_base"),
      interest: part(interest, "field_interest_part"), principal: part(principal, "field_principal_part"),
      note: Texts.tr(data, "note_from_statement") };
    _checkCounted(data, event);
    m.events.push(event);
  }

  /**
   * Books a prepayment and, with `fromPot`, takes it with its fee from the prepayment
   * pot, converted into the pot's currency: both or neither. Refused above the balance of
   * its day, when it would have more cut off another event, and when the pot does not
   * hold the cost.
   * @param {{amount:any, date?:string, feePct?:any, mode:string, fromPot?:boolean}} prepayment
   *   an empty date is today, an empty fee 0
   */
  function bookPrepayment(data, { fromPot = false, ...prepayment }) {
    Parts.need(data, "loan");
    const event = _prepayment(data, prepayment);
    const { cost } = prepaymentCost(event.amount, event.fee_pct);
    const pot = fromPot ? prepaymentPot(data) : null;
    if(fromPot && (!pot || pot.base + 1e-9 < cost)) {
      throw new Rules.RuleError("warn_pot_too_small",
        { pot: Texts.money(data, pot?.base || 0, 2), cost: Texts.money(data, cost, 2) });
    }
    if(pot) {
      const taken = Rates.fromBase(data, cost, pot.currency);
      if(!Cash.countable(Cash.account(data, "prepay").amount || 0, -taken)) {
        throw new Rules.RuleError("err_value_number", { field: Texts.tr(data, "col_amount") });
      }
      Cash.add(data, pot.id, -taken, Texts.tr(data, "note_prepayment_with_fee"), event.date);
    }
    data.mortgage.events.push(event);
  }

  /**
   * Removes the recorded events of the ids given. Refused, like a booking, when the
   * schedule would then cut more off an event which stays (see `_worsened`): one taken
   * away may have added to the debt that event repays. Throws Rules.RuleError.
   */
  function deleteEvents(data, ids) {
    const gone = new Set(ids);
    const m = data.mortgage;
    const events = m.events.filter(e => !gone.has(e.id));
    const worse = _worsened(m, { ...m, events });
    if(worse) throw new Rules.RuleError("warn_delete_cuts", { date: _dayOf(worse) });
    m.events = events;
  }

  /**
   * The fixed period, the rate after it and the fee after it, as the form gives them: each empty (null) or checked. The fixed period
   * is a whole number of payments from 1 to the term, and the rate after it needs it. Throws Rules.RuleError.
   */
  function _periodFields(data, loan, term) {
    const out = { fixed_months: null, variable_rate_pct: null, variable_fee_pct: null };
    if(!Base.isBlank(loan.fixed_months)) {
      const fixed = Rules.number(data, loan.fixed_months, "field_fixed_months", 1);
      if(!Number.isInteger(fixed)) throw new Rules.RuleError("err_value_whole", { field: Texts.tr(data, "field_fixed_months") });
      if(fixed > term) throw new Rules.RuleError("err_fixed_over_term", { fixed: Texts.num(data, fixed, 0), term: Texts.num(data, term, 0) });
      out.fixed_months = fixed;
    }
    if(!Base.isBlank(loan.variable_rate_pct)) {
      const rate = Rules.number(data, loan.variable_rate_pct, "field_variable_rate", 0, 100);
      if(out.fixed_months === null) throw new Rules.RuleError("err_variable_needs_fixed");
      out.variable_rate_pct = rate;
    }
    if(!Base.isBlank(loan.variable_fee_pct)) out.variable_fee_pct = Rules.number(data, loan.variable_fee_pct, "field_variable_fee", 0, 100);
    return out;
  }

  /**
   * The home and mortgage parameters. Refused, like a booking, when the schedule they give
   * would cut more off a recorded event than the one in force (see `_worsened`), and when the deed or the paying of the deposit
   * is dated after today (`warn_deed_future`, `warn_deposit_future`: a day which has not come is no day it happened on).
   * @param {{purchase_price, value, deposit_paid, deposit_date, deed_date}} house  `deposit_date` empty: the deposit counts from always
   * @param {{amount, rate_pct, term_months, first_payment_date, bank_payment, prepayment_fee_pct, default_mode, fixed_months,
   *   variable_rate_pct, variable_fee_pct}} loan  the last three empty: no fixed period (one rate to the end, one fee), see `_periodFields`
   */
  function save(data, house, loan) {
    Parts.need(data, "loan");
    const h = {
      purchase_price: Rules.number(data, house.purchase_price ?? 0, "field_purchase_price", 0),
      value: Rules.number(data, house.value ?? 0, "field_house_value", 0),
      deposit_paid: Rules.number(data, house.deposit_paid ?? 0, "field_deposit", 0),
      deed_date: Rules.date(data, house.deed_date, "field_deed_date"),
      deposit_date: Rules.date(data, house.deposit_date, "field_deposit_date"),
    };
    if(h.deed_date && h.deed_date > Dates.today()) throw new Rules.RuleError("warn_deed_future");
    if(h.deposit_date && h.deposit_date > Dates.today()) throw new Rules.RuleError("warn_deposit_future");
    if(!MODES.includes(loan.default_mode)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_default_mode") });
    const bank = Base.isBlank(loan.bank_payment) ? 0 : Rules.number(data, loan.bank_payment, "field_bank_payment", 0);
    const term = Math.round(Rules.number(data, loan.term_months, "field_term", 1, 1200));
    const m = {
      amount: Rules.number(data, loan.amount ?? 0, "field_loan_amount", 0),
      rate_pct: Rules.number(data, loan.rate_pct ?? 0, "field_rate", 0, 100),
      term_months: term,
      first_payment_date: Rules.date(data, loan.first_payment_date, "field_first_payment"),
      bank_payment: bank || null,
      prepayment_fee_pct: Rules.number(data, loan.prepayment_fee_pct ?? 0, "field_prepayment_fee", 0, 100),
      default_mode: loan.default_mode,
      ..._periodFields(data, loan, term),
    };
    const worse = _worsened(data.mortgage, { ...data.mortgage, ...m });
    if(worse) throw new Rules.RuleError("err_params_cut_event", { date: _dayOf(worse) });
    Object.assign(data.house, h);
    Object.assign(data.mortgage, m);
  }

  return {
    MODES, annuity, impliedRate, firstPaymentDate, initialPayment, prepaymentCost, rateAt, feeAt, feeNow, feeOn, periods, rateChange, rateChanges, run, state,
    report, yearlyPrepayments, prepaymentBreakEvenMonths, yearlyTotals, paymentOn,
    prepaymentEffect, nextPaymentEvent, paidOff, balanceOn, prepaymentPot, bookPayment, bookStatement,
    bookPrepayment, deleteEvents, save,
  };
})();
