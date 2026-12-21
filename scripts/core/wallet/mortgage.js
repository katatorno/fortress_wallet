// scripts/core/wallet/mortgage.js
//
// The mortgage: annuity, the schedule with the payments and prepayments booked, its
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

  const _row = (date, kind, payment, interest, principal, prepayment, fee, balance, actual, n) => ({
    date, kind, n, payment: Base.round2(payment), interest: Base.round2(interest), principal: Base.round2(principal),
    prepayment: Base.round2(prepayment), fee: Base.round2(fee), balance: Base.round2(balance), actual,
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
   * @property {number} rate_pct
   * @property {?string} end_date  the day of the last payment (with a projection)
   * @property {?number} remaining_payments  the payments left, null when the loan is never repaid
   * @property {number} total_interest  the interest of the whole loan
   * @property {number} future_interest  the interest still to come
   * @property {number} total_fees  the fees of the whole loan
   * @property {number} total_prepaid  what the prepayments repay in all
   * With no projection (`project` false) only the fields down to `rate_pct`.
   */

  /**
   * Books the recorded events (payments and prepayments), then projects to the end.
   * extraEvents: hypothetical prepayments ({date, amount, mode, fee_pct}) for simulations.
   * onEvent(e, left, given) is told of each recorded event before it is booked: what is
   * left to repay then, and what the event repays, of which no more than that is counted.
   * @returns {{rows: ScheduleRow[], info: ScheduleInfo}} throws Rules.RuleError for a payment
   *   which does not cover the interest, so the loan is never paid off
   */
  function run(m, extraEvents = [], project = true, onEvent = null) {
    const rate = Number(m.rate_pct || 0);
    const i = rate / 1200;
    const term = Number(m.term_months || 0);
    const first = firstPaymentDate(m);
    const defaultFee = Number(m.prepayment_fee_pct || 0);
    const defaultMode = m.default_mode || "reduce_term";

    let bal = Number(m.amount || 0);
    let pay = initialPayment(m);
    let k = 0;
    let interestPaid = 0, feesPaid = 0, prepaid = 0;
    const rows = [];

    function prepay(amount, feePct, mode, nDone) {
      const amt = Math.min(Number(amount), bal);
      const { fee } = prepaymentCost(amt, feePct);
      bal = Base.round2(bal - amt);
      if(mode === "reduce_payment" && bal > 0) pay = annuity(bal, rate, Math.max(term - nDone, 1));
      return [amt, fee];
    }

    const events = [...(m.events || [])].sort((a, b) =>
      String(a.date).localeCompare(String(b.date)) || (a.type === "payment" ? 0 : 1) - (b.type === "payment" ? 0 : 1));
    for(const e of events) {
      const d = Dates.parse(e.date);
      if(e.type === "payment") {
        const interest = Base.isBlank(e.interest) ? Base.round2(bal * i) : Number(e.interest);
        let principal = Base.isBlank(e.principal) ? Number(e.amount) - interest : Number(e.principal);
        onEvent?.(e, bal, principal);
        principal = Math.min(principal, bal);
        bal = Base.round2(bal - principal);
        k += 1;
        interestPaid += interest;
        rows.push(_row(d, "payment", Number(e.amount), interest, principal, 0, 0, bal, true, k));
      }
      else if(e.type === "prepayment") {
        onEvent?.(e, bal, Number(e.amount));
        const [amt, fee] = prepay(e.amount, e.fee_pct ?? defaultFee, e.mode || defaultMode, k);
        feesPaid += fee;
        prepaid += amt;
        rows.push(_row(d, "prepayment", 0, 0, 0, amt, fee, bal, true, k));
      }
    }

    const info = {
      balance: bal, payment: pay, paid_count: k, interest_paid: interestPaid,
      fees_paid: feesPaid, prepaid, next_due: Dates.addMonths(first, k), rate_pct: rate,
    };
    if(!project) return { rows, info };

    const extra = [...extraEvents].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    let ei = 0, n = k, projInterest = 0, projFees = 0, projPrepaid = 0, guard = 0;
    while(bal > 0.005 && guard < term + 1200) {
      guard += 1;
      n += 1;
      const due = Dates.addMonths(first, n - 1);
      while(ei < extra.length && Dates.parse(extra[ei].date) < due) {
        const e = extra[ei++];
        if(bal <= 0.005) break;
        const [amt, fee] = prepay(e.amount, e.fee_pct ?? defaultFee, e.mode || defaultMode, n - 1);
        projFees += fee;
        projPrepaid += amt;
        rows.push(_row(Dates.parse(e.date), "prepayment_plan", 0, 0, 0, amt, fee, bal, false, n - 1));
      }
      if(bal <= 0.005) break;
      const interest = Base.round2(bal * i);
      let principal = pay - interest;
      if(principal <= 0) throw new Rules.RuleError("err_payment_too_low");
      if(n >= term || principal > bal) principal = bal;
      bal = Base.round2(bal - principal);
      projInterest += interest;
      rows.push(_row(due, "payment_plan", interest + principal, interest, principal, 0, 0, bal, false, n));
    }

    const last = [...rows].reverse().find(r => r.kind.startsWith("payment"));
    Object.assign(info, {
      end_date: last ? last.date : null,
      remaining_payments: bal <= 0.005 ? n - k : null,
      total_interest: interestPaid + projInterest,
      future_interest: projInterest,
      total_fees: feesPaid + projFees,
      total_prepaid: prepaid + projPrepaid,
    });
    return { rows, info };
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

  /** A prepayment of `amount` on `start` and on each of its anniversaries, `years` of them, to try what that would do. */
  function yearlyPrepayments(start, amount, mode, feePct, years = 60) {
    return Array.from({ length: years }, (_, y) => ({
      date: Dates.addMonths(start, 12 * y), amount, mode, fee_pct: feePct,
    }));
  }

  /** How many months of interest at the loan's rate a prepayment's fee equals, so how long the prepayment takes to pay for it; null for a loan with no interest. */
  function prepaymentBreakEvenMonths(m) {
    const rate = Number(m.rate_pct || 0);
    if(rate <= 0) return null;
    return Number(m.prepayment_fee_pct || 0) / (rate / 12);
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
    const interest = Base.round2(info.balance * Number(m.rate_pct) / 1200);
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
   * The home and mortgage parameters. Refused, like a booking, when the schedule they give
   * would cut more off a recorded event than the one in force (see `_worsened`), and when the deed or the paying of the deposit
   * is dated after today (`warn_deed_future`, `warn_deposit_future`: a day which has not come is no day it happened on).
   * @param {{purchase_price, value, deposit_paid, deposit_date, deed_date}} house  `deposit_date` empty: the deposit counts from always
   * @param {{amount, rate_pct, term_months, first_payment_date, bank_payment, prepayment_fee_pct, default_mode}} loan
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
    const m = {
      amount: Rules.number(data, loan.amount ?? 0, "field_loan_amount", 0),
      rate_pct: Rules.number(data, loan.rate_pct ?? 0, "field_rate", 0, 100),
      term_months: Math.round(Rules.number(data, loan.term_months, "field_term", 1, 1200)),
      first_payment_date: Rules.date(data, loan.first_payment_date, "field_first_payment"),
      bank_payment: bank || null,
      prepayment_fee_pct: Rules.number(data, loan.prepayment_fee_pct ?? 0, "field_prepayment_fee", 0, 100),
      default_mode: loan.default_mode,
    };
    const worse = _worsened(data.mortgage, { ...data.mortgage, ...m });
    if(worse) throw new Rules.RuleError("err_params_cut_event", { date: _dayOf(worse) });
    Object.assign(data.house, h);
    Object.assign(data.mortgage, m);
  }

  return {
    MODES, annuity, impliedRate, firstPaymentDate, initialPayment, prepaymentCost, run, state,
    report, yearlyPrepayments, prepaymentBreakEvenMonths, yearlyTotals, paymentOn,
    prepaymentEffect, nextPaymentEvent, paidOff, balanceOn, prepaymentPot, bookPayment, bookStatement,
    bookPrepayment, deleteEvents, save,
  };
})();
