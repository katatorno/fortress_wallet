// .tests/mortgage.test.cjs
//
// The mortgage: the save of the home and the loan (Mortgage.save), payments and prepayments booked and deleted,
// the loan's schedule counting every event in full, no booking, save or deletion cutting more off an event, the
// numbers the loan's view shows, and the schedule with prepayments.
//
// In detail, what it holds: The loan: the schedule with prepayments, the changes of it (payments and prepayments booked
// and deleted, the saves of the parameters), the schedule counting every event booked in full whatever is saved or
// deleted, no booking, save or deletion cutting more off an event a file already cuts, no capital part below 0 booked,
// the pot paying its cost in its currency, the numbers the view shows.
// Run: tonka test fortress_wallet   (or: node .tests/mortgage.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, near, helpers } = require("./check.cjs");

const core = loadCore();
const { Base, Cash, Dates, Mortgage, Rules, Valuation, WalletFile } = core;
const { example, opens, refusal } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);
const total = (lines) => lines.reduce((s, l) => s + l.base, 0);

// ---------------------------------------------------------------- mortgage
{
  const house = { purchase_price: 300000, value: 310000, deposit_paid: 500, deed_date: "2026-12-20" };
  const loan = { amount: 270000, rate_pct: 3.5, term_months: "419.6", first_payment_date: "2027-03-01", bank_payment: 0,
    prepayment_fee_pct: 1, default_mode: "reduce_term" };
  const d = example();
  Mortgage.save(d, house, loan);
  ok("the parameters are saved", d.house.value === 310000 && d.mortgage.term_months === 420 && d.mortgage.bank_payment === null
    && d.house.deed_date === "2026-12-20");
  ok("a negative rate is refused", refusal(d => Mortgage.save(d, house, { ...loan, rate_pct: -1 })) === "err_value_range");
  ok("no payments at all is refused", refusal(d => Mortgage.save(d, house, { ...loan, term_months: 0 })) === "err_value_range");
  ok("a negative price is refused", refusal(d => Mortgage.save(d, { ...house, value: -5 }, loan)) === "err_value_min");
  ok("a date that is none is refused", refusal(d => Mortgage.save(d, { ...house, deed_date: "soon" }, loan)) === "err_date");
  ok("an unknown mode is refused", refusal(d => Mortgage.save(d, house, { ...loan, default_mode: "fast" })) === "err_value_choice");
}

// ---------------------------------------------------------------- the day of the deposit and the day of the deed
{
  const today = Dates.today(), later = Dates.addDays(today, 1), earlier = Dates.addDays(today, -1);
  const house = { purchase_price: 300000, value: 310000, deposit_paid: 500, deposit_date: "2026-02-03", deed_date: "2026-12-20" };
  const loan = { amount: 270000, rate_pct: 3.5, term_months: 420, first_payment_date: "2027-03-01", bank_payment: 0, prepayment_fee_pct: 1, default_mode: "reduce_term" };
  const saves = (h) => refusal(d => Mortgage.save(d, { ...house, ...h }, loan));
  const d = example();
  Mortgage.save(d, house, loan);
  ok("the day the deposit was paid is saved, and an empty one is saved as none (the deposit counts from always)", d.house.deposit_date === "2026-02-03"
    && (() => { Mortgage.save(d, { ...house, deposit_date: "" }, loan); return d.house.deposit_date === null; })()
    && (() => { Mortgage.save(d, { ...house, deposit_date: null }, loan); return d.house.deposit_date === null; })());
  ok("a day of the deposit which is no date is refused", saves({ deposit_date: "soon" }) === "err_date" && saves({ deposit_date: "2026-02-30" }) === "err_date");
  ok("a deed dated after today is refused, with a warning (warn_deed_future), and the wallet is as it was: tomorrow", saves({ deed_date: later }) === "warn_deed_future" && Rules.level("warn_deed_future") === "warn");
  ok("a deed dated today or before is saved", saves({ deed_date: today }) === null && saves({ deed_date: earlier }) === null && saves({ deed_date: null }) === null);
  ok("a deposit dated after today is refused, with a warning (warn_deposit_future), and the wallet is as it was", saves({ deposit_date: later }) === "warn_deposit_future" && Rules.level("warn_deposit_future") === "warn");
  ok("a deposit dated today or before is saved, and its date may be after the deed's, which it does not touch", saves({ deposit_date: today }) === null && saves({ deposit_date: earlier }) === null && saves({ deposit_date: today, deed_date: earlier }) === null);
  ok("both days in the future: the deed's is the refusal which is named, and nothing is saved", saves({ deed_date: later, deposit_date: later }) === "warn_deed_future");
  ok("a refusal for a future day leaves the loan alone too: no field of the loan is saved either", (() => {
    const e = example(), before = JSON.stringify([e.house, e.mortgage]);
    try { Mortgage.save(e, { ...house, deed_date: later }, { ...loan, amount: 1 }); } catch(x) { return x.key === "warn_deed_future" && JSON.stringify([e.house, e.mortgage]) === before; }
    return false;
  })());
  ok("a file which holds a deed dated after today opens and passes its check, and its home is not yet bought", (() => {
    const e = example();
    e.house.deed_date = later;
    return !WalletFile.check(e).length && Valuation.houseState(e).status === "deposit";
  })());
}

// ---------------------------------------------------------------- what is left to repay on a day
{
  const m = { amount: 100000, rate_pct: 3, term_months: 360, first_payment_date: "2026-06-01", bank_payment: null, prepayment_fee_pct: 0, default_mode: "reduce_term", events: [
    { id: "e1", date: "2026-06-01", type: "payment", amount: 1100, interest: 700, principal: 400 },
    { id: "e2", date: "2026-07-01", type: "payment", amount: 1100, interest: 600, principal: 500 },
    { id: "e3", date: "2026-09-01", type: "prepayment", amount: 2000, fee_pct: 0, mode: "reduce_term" }] };
  const bal = (day) => Mortgage.balanceOn(m, day);
  ok("the balance on a day is what the events up to it, those of the day included, leave: 100000 before the first, 99600, 99100, 97100", bal("2026-05-31") === 100000 && bal("2026-06-01") === 99600
    && bal("2026-06-30") === 99600 && bal("2026-07-01") === 99100 && bal("2026-08-31") === 99100 && bal("2026-09-01") === 97100 && bal("2040-01-01") === 97100);
  ok("the balance of the last day is the balance of the loan, and the loan itself is not changed", bal("2099-01-01") === Mortgage.state(m).balance && m.events.length === 3);
}

// ---------------------------------------------------------------- the changes of the loan
{
  /** The example with a loan of `amount` over a year, nothing booked, and `saved` in the prepayment pot. */
  const owing = (amount = 1000, saved = 5000) => {
    const d = example();
    Object.assign(d.mortgage, { amount, rate_pct: 3.5, term_months: 12, first_payment_date: "2027-03-01", bank_payment: null,
      events: [] });
    d.cash.find(c => c.role === "prepay").amount = saved;
    return d;
  };
  const events = (d) => d.mortgage.events;
  const pot = (d) => Cash.account(d, "prepay").amount;
  const same = (a, b) => JSON.stringify({ ...a, id: 0 }) === JSON.stringify({ ...b, id: 0 });

  // -------------------------------------------------------------- a payment of the schedule
  {
    const d = owing();
    const due = Mortgage.nextPaymentEvent(d.mortgage);
    Mortgage.bookPayment(d);
    ok("the next payment of the schedule is booked as it stands", events(d).length === 1 && same(events(d)[0], due),
      JSON.stringify(events(d)));
  }
  const paid = () => {
    const d = owing();
    Mortgage.bookPrepayment(d, { amount: 1000, date: "2027-01-10", mode: "reduce_term" });
    return d;
  };
  ok("a loan paid off has no payment left to book", refusal(d => Mortgage.bookPayment(d), paid) === "warn_mortgage_paid_off");
  ok("nor has a wallet without a loan", refusal(d => Mortgage.bookPayment(d), () => owing(0)) === "warn_mortgage_paid_off");
  /** The loan at a bank payment of `bank`, its first month's interest being 2.92. */
  const paying = (bank) => () => {
    const d = owing();
    d.mortgage.bank_payment = bank;
    return d;
  };
  ok("a payment of the schedule less than the interest is not booked", [1, 2.91].every(bank =>
    refusal(d => Mortgage.bookPayment(d), paying(bank)) === "err_payment_too_low"));
  for(const [what, bank, capital] of [["just the interest", 2.92, 0], ["more than the interest", 10, 7.08]]) {
    const d = paying(bank)();
    const due = Mortgage.nextPaymentEvent(d.mortgage);
    Mortgage.bookPayment(d);
    ok(`one of ${what} is booked as it stands`, events(d).length === 1 && same(events(d)[0], due)
      && events(d)[0].principal === capital, JSON.stringify(events(d)));
  }

  // -------------------------------------------------------------- a payment of the statement
  const statement = { date: "2027-03-02", amount: 85, interest: "2.9", principal: 82.1 };
  {
    const d = owing();
    Mortgage.bookStatement(d, statement);
    ok("a payment of the statement is booked as typed", same(events(d)[0], { id: 0, date: "2027-03-02", type: "payment",
      amount: 85, interest: 2.9, principal: 82.1, note: "from bank statement" }) && !d.cash_log.length, JSON.stringify(events(d)));
    Mortgage.bookStatement(d, { date: null, amount: null, interest: "" });
    const empty = events(d)[1];
    ok("an empty date is the day the next payment is due, an empty number 0", empty.date === "2027-04-01"
      && empty.amount === 0 && empty.interest === 0 && empty.principal === 0, JSON.stringify(empty));
  }
  const booked = (change) => refusal(d => Mortgage.bookStatement(d, { ...statement, ...change }), owing);
  for(const part of ["amount", "interest", "principal"]) {
    ok(`a negative ${part} on a statement is refused`, booked({ [part]: -1 }) === "err_value_min");
    ok(`so is one of the ${part} that is no number`, booked({ [part]: "x" }) === "err_value_number");
  }
  ok("a statement with a date that is none is refused", booked({ date: "soon" }) === "err_date");

  // -------------------------------------------------------------- a prepayment
  const prepay = (d, change) => Mortgage.bookPrepayment(d,
    { amount: 100, date: "2027-01-10", feePct: 1, mode: "reduce_term", fromPot: true, ...change });
  const why = (change, start = owing) => refusal(d => prepay(d, change), start);
  for(const [what, amount] of [["of 0", 0], ["below 0", -5], ["left empty", null], ["that is no number", "x"]]) {
    ok(`a prepayment ${what} is refused`, why({ amount }) === "warn_prepayment_amount");
  }
  ok("a prepayment with a date that is none is refused", why({ date: "soon" }) === "err_date");
  ok("a fee below 0 is refused", why({ feePct: -1 }) === "err_value_range");
  ok("a fee above 100 is refused", why({ feePct: 101 }) === "err_value_range");
  ok("a mode that is none is refused", why({ mode: "fast" }) === "err_value_choice");
  ok("3000 on a balance of 1000 is refused", why({ amount: 3000 }) === "warn_prepayment_over_balance");
  let balance = null;
  try { prepay(owing(), { amount: 3000 }); } catch(e) { balance = e.vars.balance; }
  ok("and the refusal names the balance", balance === "€1,000.00", balance);
  /** 1000 owed, 400 of it paid on 2027-03-01. */
  const partly = () => {
    const d = owing();
    Mortgage.bookStatement(d, { date: "2027-03-01", amount: 400, principal: 400 });
    return d;
  };
  ok("the balance counted is that of the day, the day's own events included",
    why({ date: "2027-03-01", amount: 600.01 }, partly) === "warn_prepayment_over_balance"
    && why({ date: "2027-03-01", amount: 600 }, partly) === null && why({ date: "2027-02-28", amount: 600 }, partly) === null
    && why({ date: "2027-02-28", amount: 1000 }, partly) === "warn_event_cut");
  ok("a pot short of the amount with its fee is refused", why({ amount: 1000 }, () => owing(1000, 1009.99)) === "warn_pot_too_small");
  ok("one holding just the cost pays it", why({ amount: 1000 }, () => owing(1000, 1010)) === null);
  ok("a balance written as text is read as a number", why({ amount: 1000 }, () => owing(1000, "1010")) === null);
  ok("taking from a pot that is none is refused", why({}, () => {
    const d = owing();
    d.cash = d.cash.filter(c => c.role !== "prepay");
    return d;
  }) === "warn_pot_too_small");
  {
    const d = owing(2000);
    prepay(d, { amount: 1000 });
    const move = d.cash_log.at(-1);
    ok("1000 from the pot at a fee of 1% takes 1010", pot(d) === 3990 && d.cash_log.length === 1 && move.amount === -1010
      && move.date === "2027-01-10" && move.note === "mortgage prepayment + fee", JSON.stringify(move));
    const [row] = Mortgage.run(d.mortgage, [], false).rows;
    ok("and the schedule counts the same: 1000 and a fee of 10", row.prepayment === 1000 && row.fee === 10
      && -move.amount === row.prepayment + row.fee, JSON.stringify(row));
    ok("the event is booked with it", events(d).length === 1 && same(events(d)[0],
      { id: 0, date: "2027-01-10", type: "prepayment", amount: 1000, fee_pct: 1, mode: "reduce_term", note: "" }));
    ok("the fee and the cost come from one place",
      JSON.stringify(Mortgage.prepaymentCost(1000, 1)) === JSON.stringify({ fee: 10, cost: 1010 }));
  }
  {
    const d = owing();
    prepay(d, { fromPot: false, date: null, feePct: null });
    ok("without the pot no money moves; an empty date is today, an empty fee 0", pot(d) === 5000 && !d.cash_log.length
      && events(d)[0].date === Dates.today() && events(d)[0].fee_pct === 0);
  }

  // -------------------------------------------------------------- deleting events
  {
    const d = owing();
    for(let i = 0; i < 3; i++) Mortgage.bookPayment(d);
    const [first, second, third] = events(d).map(e => e.id);
    Mortgage.deleteEvents(d, new Set([first, third]));
    ok("the events named are deleted, the others stay", events(d).map(e => e.id).join() === second);
    Mortgage.deleteEvents(d, ["nope"]);
    ok("an id that is none deletes nothing", events(d).length === 1);
  }

  // -------------------------------------------------------------- every event counted in full
  /** Whether each event repays in the schedule what it records, to the cent. */
  const counted = (d) => {
    const { rows } = Mortgage.run(d.mortgage, [], false);
    const list = (items, key) => items.map(x => Base.round2(Number(x[key]))).sort().join();
    const recorded = (type) => events(d).filter(e => e.type === type);
    const shown = (type) => rows.filter(r => r.kind === type);
    return list(recorded("prepayment"), "amount") === list(shown("prepayment"), "prepayment")
      && list(recorded("payment"), "principal") === list(shown("payment"), "principal");
  };
  /** What a refusal says besides its key. */
  const said = (fn) => { try { fn(); return null; } catch(e) { return e.vars; } };
  /** 800 of the 1000 prepaid on 2027-01-10. */
  const early = () => {
    const d = owing();
    prepay(d, { amount: 800 });
    return d;
  };
  ok("a back-dated prepayment which would cut a later one is refused",
    why({ amount: 500, date: "2027-01-05" }, early) === "warn_event_cut");
  const later = said(() => prepay(early(), { amount: 500, date: "2027-01-05" }));
  ok("and the refusal names the day of the one it would cut", later?.date === "10.01.2027", JSON.stringify(later));
  {
    const d = early();
    prepay(d, { amount: 200, date: "2027-01-05" });
    ok("one which leaves the later one whole is booked", events(d).length === 2 && counted(d) && Mortgage.paidOff(d.mortgage));
  }
  ok("so is a payment of the statement refused which would cut a later prepayment",
    refusal(d => Mortgage.bookStatement(d, { date: "2027-01-05", principal: 300 }), early) === "warn_event_cut");
  ok("a cut of one cent is a cut", why({ amount: 200.01, date: "2027-01-05" }, early) === "warn_event_cut");
  const two = () => {
    const d = owing();
    prepay(d, { amount: 400 });
    prepay(d, { amount: 400, date: "2027-01-12" });
    return d;
  };
  const sooner = said(() => prepay(two(), { amount: 700, date: "2027-01-05" }));
  ok("of two events it would cut, the refusal names the first", sooner?.date === "10.01.2027", JSON.stringify(sooner));
  ok("a capital part above the balance is refused", booked({ principal: 1000.01 }) === "warn_capital_over_balance"
    && booked({ amount: 1002.92, principal: 1000 }) === null);
  const over = said(() => Mortgage.bookStatement(owing(), { ...statement, principal: 5000 }));
  ok("and the refusal names the balance it meets", over?.balance === "€1,000.00", JSON.stringify(over));
  const after = (change) => refusal(d => Mortgage.bookStatement(d, { ...statement, ...change }), paid);
  ok("a loan paid off takes no payment of the statement", after({}) === "warn_mortgage_paid_off"
    && after({ principal: 0 }) === "warn_mortgage_paid_off" && after({ date: null }) === "warn_mortgage_paid_off");
  ok("one of a day before it was paid off, repaying nothing, is booked", after({ date: "2027-01-05", principal: 0 }) === null);
  {
    const d = owing(1000.005);
    d.mortgage.bank_payment = 2000;
    Mortgage.bookPayment(d); // it records 1000.01 of capital
    ok("a last payment rounded past a balance in parts of a cent is booked", events(d).length === 1 && Mortgage.paidOff(d.mortgage));
  }
  {
    const d = owing();
    while(!Mortgage.paidOff(d.mortgage)) Mortgage.bookPayment(d);
    ok("the payments of the schedule, to the last, are counted in full", events(d).length >= 12 && counted(d), events(d).length);
  }
  {
    let n = 7, taken = 0, whole = true, paidRight = true;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const d = owing(1000, 100000);
    for(let i = 0; i < 600; i++) {
      const date = `2027-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 10)}`, x = Math.round(rnd() * 30000) / 100;
      const op = Math.floor(rnd() * 4), held = pot(d);
      try {
        if(op === 0) Mortgage.bookPayment(d);
        else if(op === 1) Mortgage.bookStatement(d, { date, amount: x, principal: x });
        else if(op === 2) prepay(d, { date, amount: x });
        else Mortgage.deleteEvents(d, [events(d)[Math.floor(rnd() * events(d).length)]?.id]);
        taken++;
        if(op === 2) paidRight &&= d.cash_log.at(-1).amount === Base.round2(-Mortgage.prepaymentCost(x, 1).cost)
          && pot(d) === Base.round2(held + d.cash_log.at(-1).amount);
      }
      catch(e) { if(!(e instanceof Rules.RuleError)) throw e; }
      whole &&= counted(d);
    }
    ok("through 600 changes, taken or refused, every event is counted as recorded", whole && taken > 200 && opens(d), taken);
    ok("and the pot pays each prepayment's cost", paidRight);
  }
  /** A loan of 1000 as a file gives it, with these events. */
  const filed = (...list) => () => {
    const d = owing();
    events(d).push(...list);
    return WalletFile.parse(WalletFile.serialize(d));
  };
  const prepaid = (id, date, amount) => ({ id, date, type: "prepayment", amount, fee_pct: 1, mode: "reduce_term" });
  /** The second prepayment is 300 more than the first one left. */
  const cut = filed(prepaid("a", "2027-01-10", 800), prepaid("b", "2027-01-12", 500));
  const [, second] = Mortgage.run(cut().mortgage, [], false).rows;
  ok("a file whose schedule cuts an event opens and counts as before", second.prepayment === 200 && second.fee === 2);
  /** A payment of the statement before both of them, repaying `principal`. */
  const before = (principal) => (d) => Mortgage.bookStatement(d, { date: "2027-01-05", amount: 3, principal });
  {
    const d = cut();
    before()(d);
    ok("it takes a booking which cuts nothing more", events(d).length === 3 && opens(d)
      && Mortgage.run(d.mortgage, [], false).rows.at(-1).prepayment === 200, JSON.stringify(events(d)));
  }
  ok("a booking which would cut more off that event is refused, were it by a cent", [100, 0.01].every(principal =>
    refusal(before(principal), cut) === "warn_event_cut") && why({ date: "2027-01-05" }, cut) === "warn_event_cut");
  const more = said(() => before(100)(cut()));
  ok("and the refusal names the day of the event cut more", more?.date === "12.01.2027", JSON.stringify(more));
  ok("so is a booking which is cut itself", why({ date: "2027-02-01" }, cut) === "warn_prepayment_over_balance");
  /** Cut, and later, on `day`, a payment which adds to the debt, so that something is owed again. */
  const owed = (day, ...list) => filed(...list,
    { id: "p", date: day, type: "payment", amount: 0, interest: 100, principal: -100 });
  const again = owed("2027-03-01", prepaid("a", "2027-01-10", 800), prepaid("b", "2027-01-12", 500));
  ok("a payment of the schedule coming after the events cut is booked",
    refusal(d => Mortgage.bookPayment(d), again) === null);
  ok("a payment of the statement after them is cut itself above what is owed",
    refusal(d => Mortgage.bookStatement(d, { date: "2027-04-01", principal: 100.01 }), again) === "warn_capital_over_balance"
    && refusal(d => Mortgage.bookStatement(d, { date: "2027-04-01", principal: 100 }), again) === null);
  ok("one coming before an event cut, and adding to its cut, is refused", refusal(d => Mortgage.bookPayment(d),
    owed("2027-07-01", prepaid("a", "2027-06-10", 800), prepaid("b", "2027-06-12", 500))) === "warn_event_cut");
  {
    const d = cut();
    Mortgage.deleteEvents(d, ["b"]);
    prepay(d, { date: "2027-02-01" });
    ok("and takes changes again once that event is gone", events(d).length === 2 && counted(d));
  }

  // -------------------------------------------------------------- a pot in another currency
  const zloty = (held) => () => {
    const d = owing(2000, held);
    Cash.account(d, "prepay").currency = "PLN";
    return d;
  };
  {
    const d = zloty(5000)();
    prepay(d, { amount: 1000 });
    const move = d.cash_log.at(-1);
    ok("a pot in zloty pays the cost converted into zloty", move.amount === -4524.8 && pot(d) === 475.2
      && events(d)[0].amount === 1000 && opens(d), JSON.stringify(move));
  }
  ok("1500 zloty do not pay a prepayment of 1000 EUR", why({ amount: 1000 }, zloty(1500)) === "warn_pot_too_small");
  const short = said(() => prepay(zloty(1500)(), { amount: 1000 }));
  ok("and both are told in EUR", short?.pot === "€334.82" && short?.cost === "€1,010.00", JSON.stringify(short));
  ok("the cost to the grosz pays, a grosz less does not", why({ amount: 1000 }, zloty(4524.8)) === null
    && why({ amount: 1000 }, zloty(4524.79)) === "warn_pot_too_small");
  {
    const d = owing(2000);
    prepay(d, { amount: 100.5 }); // its cost, 101.505, ends in half a cent
    ok("the balance of the pot moves by just what the log says", d.cash_log.at(-1).amount === -101.51 && pot(d) === 4898.49,
      `${d.cash_log.at(-1).amount} ${pot(d)}`);
  }
  ok("a pot too large to be counted in cents is refused", why({}, () => owing(1000, 1e308)) === "err_value_number");
  ok("the pot is worth its balance in EUR", Math.abs(Mortgage.prepaymentPot(zloty(4480)()).base - 1000) < 1e-9
    && Mortgage.prepaymentPot({ ...example(), cash: [] }) === null);

  // -------------------------------------------------------------- the preview
  const form = { amount: 100, date: "2027-01-10", feePct: 1, mode: "reduce_term" };
  const shown = (change, start = owing) => refusal(d => Mortgage.prepaymentEffect(d, { ...form, ...change }), start);
  for(const [what, change, start = owing] of [["of 0", { amount: 0 }], ["above the balance", { amount: 3000 }],
    ["with a fee above 100", { feePct: 101 }], ["with a mode that is none", { mode: "fast" }],
    ["with a date that is none", { date: "soon" }], ["which cuts a later event", { amount: 500, date: "2027-01-05" }, early],
    ["of a loan paid off", {}, paid]]) {
    const reason = said(() => Mortgage.prepaymentEffect(start(), { ...form, ...change }));
    const booking = said(() => prepay(start(), { ...change, fromPot: false }));
    ok(`a preview ${what} gives the reason booking it gives`, shown(change, start) !== null
      && shown(change, start) === why({ ...change, fromPot: false }, start) && JSON.stringify(reason) === JSON.stringify(booking),
      `${shown(change, start)} ${JSON.stringify(reason)}`);
  }
  ok("a preview does not look at the pot", shown({}, () => owing(1000, 0)) === null);

  // -------------------------------------------------------------- the parameters
  const params = (change) => (d) => Mortgage.save(d, { ...d.house }, { ...d.mortgage, ...change });
  ok("parameters under which a recorded prepayment would be cut are refused",
    refusal(params({ amount: 500 }), early) === "err_params_cut_event");
  const cutBy = said(() => params({ amount: 500 })(early()));
  ok("and the refusal names the day of that event", cutBy?.date === "10.01.2027", JSON.stringify(cutBy));
  ok("a loan which just holds it is saved", refusal(params({ amount: 800 }), early) === null);
  /** 1002 paid, its capital left to the rate: at 3.5% 999.08 of the 1000, at 0% more than there is. */
  const derived = () => {
    const d = owing();
    events(d).push({ id: "p", date: "2027-03-01", type: "payment", amount: 1002 });
    return d;
  };
  ok("so is a rate which would give a payment more capital than is left",
    refusal(params({ rate_pct: 0 }), derived) === "err_params_cut_event" && refusal(params({ rate_pct: 3.5 }), derived) === null);
  {
    const d = cut();
    Mortgage.save(d, { ...d.house, value: 1 }, { ...d.mortgage });
    ok("a file which already cuts an event takes a save of the home's value alone", d.house.value === 1 && opens(d));
  }
  ok("and parameters which leave the cut as it is", refusal(params({ term_months: 24 }), cut) === null);
  ok("it takes no parameters which cut more off that event, were it by a cent", [900, 1299.99, 999.99].map(amount =>
    refusal(params({ amount }), cut)).join() === "err_params_cut_event,,err_params_cut_event");
  ok("it takes those which cut less", refusal(params({ amount: 1100 }), cut) === null);
  ok("it takes those which hold every event", refusal(params({ amount: 1300 }), cut) === null);
  /** Cut by the first event; the last one's capital is left to the rate, 0.54 above what is owed at 3.5%. */
  const both = filed(prepaid("a", "2027-01-10", 2000),
    { id: "p", date: "2027-03-01", type: "payment", amount: 0, interest: 500, principal: -500 },
    { id: "q", date: "2027-04-01", type: "payment", amount: 502 });
  const grown = said(() => params({ rate_pct: 0 })(both()));
  ok("the refusal of parameters names the event cut more, not one cut as much as before",
    grown?.date === "01.04.2027" && refusal(params({ rate_pct: 4 }), both) === null, JSON.stringify(grown));

  // -------------------------------------------------------------- deletions which would cut
  /** At a bank payment of 1 a payment added 1.92 to the debt of 1000, and all of it was then prepaid. */
  const added = () => {
    const d = owing();
    d.mortgage.bank_payment = 1;
    events(d).push({ id: "p", date: "2027-03-01", type: "payment", amount: 1, interest: 2.92, principal: -1.92 },
      prepaid("q", "2027-04-01", 1001.92));
    return WalletFile.parse(WalletFile.serialize(d));
  };
  const drop = (...ids) => (d) => Mortgage.deleteEvents(d, ids);
  ok("a deletion after which an event staying would be cut is refused", refusal(drop("p"), added) === "warn_delete_cuts");
  const lost = said(() => drop("p")(added()));
  ok("and the refusal names the day of that event", lost?.date === "01.04.2027", JSON.stringify(lost));
  {
    const d = added();
    drop("p", "q")(d);
    ok("the two deleted together go", !events(d).length && opens(d));
  }
  ok("and the one repaying the debt goes alone", refusal(drop("q"), added) === null);
  ok("a deletion which would cut one cent is refused too", refusal(drop("p"), filed(
    { id: "p", date: "2027-03-01", type: "payment", amount: 0, interest: 0.01, principal: -0.01 },
    prepaid("q", "2027-04-01", 1000.01))) === "warn_delete_cuts");
  /** Cut as `cut` is, with a payment after both which repays nothing. */
  const idle = filed(prepaid("a", "2027-01-10", 800), prepaid("b", "2027-01-12", 500),
    { id: "c", date: "2027-02-01", type: "payment", amount: 3, interest: 3, principal: 0 });
  {
    const d = idle();
    drop("c")(d);
    ok("a file which already cuts an event takes the deletion of one with no part in that",
      events(d).map(e => e.id).join() === "a,b" && opens(d), JSON.stringify(events(d)));
  }
  /** 200 added to the debt between the two, so that the second one is cut by less. */
  const eased = filed(prepaid("a", "2027-01-10", 800), prepaid("b", "2027-01-12", 500),
    { id: "n", date: "2027-01-11", type: "payment", amount: 0, interest: 100, principal: -100 },
    { id: "m", date: "2027-01-11", type: "prepayment", amount: 200, fee_pct: 1, mode: "reduce_term" });
  ok("and deletions after which less is cut, or nothing", [["m"], ["a"], ["b"], ["a", "b"]].every(ids =>
    refusal(drop(...ids), eased) === null) && refusal(drop("a"), idle) === null);
  const deeper = said(() => drop("n")(eased()));
  ok("yet none which cuts more off an event it cuts already, whose day the refusal names",
    refusal(drop("n"), eased) === "warn_delete_cuts" && deeper?.date === "12.01.2027" && refusal(drop("n", "b"), eased) === null,
    JSON.stringify(deeper));

  /** What the schedule leaves out of each recorded event, by its id: what it records less what is counted. */
  const leftOut = (d) => {
    const { rows } = Mortgage.run(d.mortgage, [], false);
    const order = [...events(d)].sort((a, b) => a.date.localeCompare(b.date) || (a.type !== "payment") - (b.type !== "payment"));
    return new Map(order.map((e, i) => [e.id, e.type === "prepayment" ? Base.round2(e.amount - rows[i].prepayment)
      : Base.round2((e.principal ?? e.amount - rows[i].interest) - rows[i].principal)]));
  };
  {
    let n = 5, taken = 0, onCut = 0, removed = 0, held = 0, grew = "", astray = "", d;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const day = () => `2027-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 10)}`;
    const sum = (most) => Math.round(rnd() * most * 100) / 100;
    /** A payment of a file which adds to the debt. */
    const adding = (id, by) => ({ id, date: day(), type: "payment", amount: 0, interest: by, principal: -by });
    for(let i = 0; i < 1500; i++) {
      // a file of three prepayments, most often more than the 1000 owed, and two payments which add to it
      if(i % 15 === 0) d = filed(...[1, 2, 3].map(k => prepaid(`f${k}`, day(), 1 + sum(1400))),
        ...[4, 5].map(k => adding(`f${k}`, sum(200))))();
      const date = day(), x = rnd() < 0.3 ? 0 : sum(300), op = Math.floor(rnd() * 5), was = leftOut(d);
      const one = () => events(d)[Math.floor(rnd() * events(d).length)]?.id;
      const gone = op === 4 ? new Set([one(), one()]) : null;
      // whether the schedule without them, made here, would leave more out of an event
      const worse = !!gone && [...leftOut({ mortgage: { ...d.mortgage, events: events(d).filter(e => !gone.has(e.id)) } })]
        .some(([id, off]) => off > Math.max(was.get(id) ?? 0, 0));
      let done = false;
      try {
        if(op === 0) Mortgage.bookPayment(d);
        else if(op === 1) Mortgage.bookStatement(d, { date, amount: x, principal: x });
        else if(op === 2) prepay(d, { date, amount: x });
        else if(op === 3) Mortgage.save(d, d.house, { ...d.mortgage, amount: 500 + sum(1500) });
        else Mortgage.deleteEvents(d, gone);
        done = true;
        taken++;
        if([...was.values()].some(off => off > 0)) onCut++;
        for(const [id, off] of leftOut(d)) if(off > Math.max(was.get(id) ?? 0, 0)) grew ||= `change ${i}: ${id} by ${off}`;
      }
      catch(e) { if(!(e instanceof Rules.RuleError)) throw e; }
      if(gone) {
        if(done) removed++; else held++;
        if(done === worse) astray ||= `change ${i}: ${[...gone]} ${done ? "deleted" : "refused"}`;
      }
    }
    ok("through 1500 changes of files which cut events, none taken cuts more off any event",
      !grew && taken > 300 && onCut > 100, grew || `${taken} ${onCut}`);
    ok("and among them a deletion is refused just when it would cut more off an event staying",
      !astray && removed > 100 && held > 20, astray || `${removed} ${held}`);
  }
}

// ---------------------------------------------------------------- what the loan's view shows
{
  const near = (a, b, tol = 0.005) => Math.abs(a - b) <= tol;
  const d = example(); // 270 000 at 3.5% over 420 months from 2027-03-01
  const report = Mortgage.report(d.mortgage);
  const lowered = Mortgage.report(d.mortgage, Mortgage.yearlyPrepayments("2028-02-01", 5000, "reduce_payment", 1));
  const total = (years, key) => years.reduce((s, y) => s + y[key], 0);

  const years = Mortgage.yearlyTotals(report.rows);
  ok("a total for each year of the schedule, oldest first", years.length === 36 && years[0].year === "2027"
    && years.at(-1).year === "2062" && years.every((y, i) => !i || y.year > years[i - 1].year));
  ok("each year's interest and principal", near(years[0].interest, 7831.56) && near(years[0].principal, 3327.24)
    && near(years[1].interest, 9267.84) && near(years[1].principal, 4122.72), JSON.stringify(years.slice(0, 2)));
  ok("together they repay the loan and carry its interest", near(total(years, "principal"), 270000)
    && near(total(years, "interest"), report.info.total_interest));
  ok("prepayments count into the principal", near(total(Mortgage.yearlyTotals(lowered.rows), "principal"), 270000));

  const on = (rows, date) => Mortgage.paymentOn(rows, date);
  ok("the payment in force on a day", on(report.rows, "2020-01-01") === 1115.88 && on(report.rows, "2030-01-01") === 1115.88);
  ok("after the end, the last one", on(report.rows, "2099-01-01") === report.rows.at(-1).payment && on([], "2030-01-01") === 0);
  ok("lower after each prepayment which lowers it", on(lowered.rows, "2028-01-01") === 1115.88
    && on(lowered.rows, "2028-03-01") === 1094.91 && on(lowered.rows, "2032-02-01") === 1029.89);

  const before = JSON.stringify(d);
  const effect = (mode, amount = 10000) => Mortgage.prepaymentEffect(d, { amount, date: "2027-06-15", feePct: 1.5, mode });
  const term = effect("reduce_term"), less = effect("reduce_payment");
  ok("a prepayment shortening the term: interest saved, fee, gain and the new end", near(term.saved, 22603.2)
    && term.fee === 150 && near(term.net, 22453.2) && term.end_date === "2059-09-01" && term.old_end_date === "2062-02-01"
    && near(term.payment, term.old_payment), JSON.stringify(term));
  ok("one lowering the payment: the new payment, the same end", near(less.saved, 7361.94) && near(less.net, 7211.94)
    && near(less.payment, 1074.5556) && near(less.old_payment, 1115.8847) && less.end_date === less.old_end_date,
    JSON.stringify(less));
  ok("no effect without an amount above 0: refused as booking it is", [0, null].every(amount => refusal(d =>
    Mortgage.prepaymentEffect(d, { amount, feePct: 1.5, mode: "reduce_term" })) === "warn_prepayment_amount"));
  ok("a preview changes nothing", JSON.stringify(d) === before);
}

// ---------------------------------------------------------------- mortgage
{
  const m = { amount: 229500, rate_pct: 3.70, term_months: 444, first_payment_date: "2027-02-01",
    bank_payment: 950, prepayment_fee_pct: 1, default_mode: "reduce_term", events: [] };
  const base = Mortgage.run(m).info;
  ok("schedule ends after 444 payments", base.end_date === Dates.addMonths("2027-02-01", 443));
  ok("total interest in the expected range", base.total_interest > 180000 && base.total_interest < 200000);
  ok("implied rate from the payment", near(Mortgage.impliedRate(229500, 950, 444), 3.70, 0.01));
  for(let i = 0; i < 12; i++) m.events.push(Mortgage.nextPaymentEvent(m));
  const bal = Mortgage.state(m).balance;
  ok("balance after 12 payments", bal > 226000 && bal < 227000);
  m.events.push({ id: "x", date: "2028-01-15", type: "prepayment", amount: 10000, fee_pct: 1, mode: "reduce_term" });
  const r = Mortgage.report(m).info;
  ok("prepayment fee 1%", near(r.total_fees, 100));
  ok("prepayment saves interest and ends earlier", r.interest_saved > 15000 && r.end_date < base.end_date);
  const m2 = JSON.parse(JSON.stringify(m));
  m2.events[m2.events.length - 1].mode = "reduce_payment";
  ok("lower-payment mode keeps the end, lowers the payment",
    Mortgage.state(m2).payment < 950 && Mortgage.run(m2).info.end_date === base.end_date);
  const st2 = Mortgage.state(m2);
  ok("the lower payment spreads the balance over the payments left",
    near(st2.payment, Mortgage.annuity(st2.balance, 3.70, 444 - st2.paid_count), 0.005));
  let threw = false, thrown = null;
  try { Mortgage.run({ ...m, bank_payment: 1, events: [] }); } catch(e) { thrown = e; threw = e.key === "err_payment_too_low"; }
  ok("a payment below the interest is reported", threw);
  ok("as a refusal like any other, a RuleError", thrown instanceof Rules.RuleError);
}

// ---------------------------------------------------------------- a loan in zloty
{
  const { Start } = core;
  const nbsp = " ";
  // by hand: 1 EUR = 4.8 PLN = 1.2 USD, so 1 USD = 4 PLN. A loan of 1000 PLN over a year at 3.5%, a pot of 500 USD (2000 PLN)
  const owing = (saved = 500) => {
    const d = Start.fresh("en", ["equities"], "PLN");
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    Object.assign(d.mortgage, { amount: 1000, rate_pct: 3.5, term_months: 12, first_payment_date: "2027-03-01", bank_payment: null, events: [] });
    d.cash.push({ id: "pot", name: "Pot", role: "prepay", currency: "USD", amount: saved });
    return d;
  };
  const prepay = (d, change) => Mortgage.bookPrepayment(d, { amount: 100, date: "2027-01-10", feePct: 1, mode: "reduce_term", fromPot: true, ...change });
  const said = (fn) => { try { fn(); return null; } catch(e) { return e instanceof Rules.RuleError ? { key: e.key, ...e.vars } : { key: "not a rule" }; } };
  ok("the loan's numbers are those of a loan of 1000 over 12 months at 3.5%, whatever the currency: a payment of 84.92, the first month's interest 2.92", (() => {
    const d = owing(), st = Mortgage.state(d.mortgage);
    return near(st.payment, 84.92, 0.005) && near(st.balance, 1000, 1e-9) && opens(d);
  })());
  ok("the pot of 500 USD is worth 2000 PLN, the base currency of the wallet, under `base`", Mortgage.prepaymentPot(owing()).base === 2000 && Mortgage.prepaymentPot(owing()).currency === "USD");
  {
    const d = owing();
    prepay(d);
    ok("a prepayment of 100 PLN with a fee of 1% costs 101 PLN, which leaves the pot as 25.25 USD less: 474.75, the log says so, the event is 100",
      d.cash[0].amount === 474.75 && d.cash_log.at(-1).amount === -25.25 && d.mortgage.events.at(-1).amount === 100 && opens(d), JSON.stringify(d.cash_log));
  }
  ok("a pot of 100 USD, 400 PLN, does not pay 400 PLN with its fee: refused, the pot and the cost told in zloty, 400.00 zł and 404.00 zł",
    JSON.stringify(said(() => prepay(owing(100), { amount: 400 }))) === JSON.stringify({ key: "warn_pot_too_small", pot: `400.00${nbsp}zł`, cost: `404.00${nbsp}zł` }));
  ok("one of 101 USD, 404 PLN, pays it to the grosz", said(() => prepay(owing(101), { amount: 400 })) === null);
  ok("more than the balance is refused naming it in zloty, the balance after what was prepaid: 900.00 zł", JSON.stringify(said(() => { const d = owing(); prepay(d); prepay(d, { amount: 3000 }); }))
    === JSON.stringify({ key: "warn_prepayment_over_balance", balance: `900.00${nbsp}zł` }));
  ok("the same loan in the dollar tells its amounts in dollars: $400.00 and $404.00", (() => {
    const d = owing(100);
    d.settings.base_currency = "USD";
    const r = said(() => prepay(d, { amount: 400 }));
    return r.key === "warn_pot_too_small" && r.pot === "$100.00" && r.cost === "$404.00";
  })());
}

// ---------------------------------------------------------------- a fixed period, then another rate
{
  // A loan of 100000 over 120 payments from 2027-03-01 at 3.5% for the first 60, 4.5% after them. The fee of a prepayment is 1% in the
  // fixed period and 2% after it. Every figure is held to a formula written here, not to the code.
  const loan = (extra = {}) => ({ amount: 100000, rate_pct: 3.5, term_months: 120, first_payment_date: "2027-03-01", bank_payment: null,
    prepayment_fee_pct: 1, default_mode: "reduce_term", events: [], fixed_months: 60, variable_rate_pct: 4.5, variable_fee_pct: 2, ...extra });
  const none = (m) => ({ ...m, fixed_months: null, variable_rate_pct: null, variable_fee_pct: null });
  const payments = (m, extra = []) => Mortgage.run(m, extra).rows.filter(r => r.kind.startsWith("payment"));
  const seen = (rows) => JSON.stringify(rows.map(({ rate_pct, ...row }) => row)); // the rows as they were before they had a rate
  /** The payment which repays `p` in `n` months at `rate` %. */
  const pmt = (p, rate, n) => { const i = rate / 1200; return p * i / (1 - Math.pow(1 + i, -n)); };
  /** What is left of `p` after `f` payments of `pay` at `rate` %. */
  const left = (p, rate, pay, f) => { const i = rate / 1200, g = Math.pow(1 + i, f); return p * g - pay * (g - 1) / i; };
  /** The loan with `count` payments of its schedule booked. */
  const booked = (m, count) => {
    const x = { ...m, events: [...m.events] };
    for(let i = 0; i < count; i++) x.events.push({ ...Mortgage.nextPaymentEvent(x), id: "p" + i });
    return x;
  };
  const prepaid = (date, amount, mode = "reduce_term") => ({ id: "x" + date, date, type: "prepayment", amount, mode, note: "" });
  const m = loan();

  ok("a file with none of the three keys, or with all three empty, has the schedule of one rate to the end: 120 payments of 988.86, the last leaving 0",
    (() => {
      const bare = { ...m }; delete bare.fixed_months; delete bare.variable_rate_pct; delete bare.variable_fee_pct;
      const rows = payments(bare);
      return seen(payments(bare)) === seen(payments(none(m))) && rows.length === 120 && rows[0].payment === 988.86 && rows[119].balance === 0
        && rows.every(r => r.payment === 988.86 || r.n === 120);
    })());
  ok("a fixed period as long as the loan is no fixed period: the rate and the fee after it never come, the schedule is the one with none",
    seen(payments({ ...m, fixed_months: 120 })) === seen(payments(none(m))) && Mortgage.rateChange({ ...m, fixed_months: 120 }) === null);
  ok("a rate after the period equal to the first changes nothing: the schedule is the one with one rate, to the grosz",
    seen(payments({ ...m, variable_rate_pct: 3.5 })) === seen(payments(none(m))));
  ok("the first 60 payments are those of the loan at one rate, whatever follows",
    seen(payments(m).slice(0, 60)) === seen(payments(none(m)).slice(0, 60)));
  ok("the balance after the 60 payments of the fixed period is the closed form P(1+i)^f - A((1+i)^f - 1)/i, to 50 cents of the rounding of each month",
    near(payments(m)[59].balance, left(100000, 3.5, pmt(100000, 3.5, 120), 60), 0.5), String(payments(m)[59].balance));
  ok("the payment after the change is the annuity of what is left over the 60 months left at the new rate, not over the whole term",
    (() => {
      const rows = payments(m), pay = pmt(rows[59].balance, 4.5, 60);
      return near(rows[60].payment, pay, 0.01) && near(rows[60].payment, 1013.39, 0.005) && !near(rows[60].payment, pmt(rows[59].balance, 4.5, 120), 1);
    })());
  ok("the payments after the change stay what they are to the last, and the interest of the first is the balance at the new rate: 53547.92 at 4.5% is 203.84... of 54357.47",
    (() => {
      const rows = payments(m);
      return near(rows[60].interest, Base.round2(rows[59].balance * 4.5 / 1200), 0.005) && rows.slice(60, 119).every(r => near(r.payment, rows[60].payment, 0.015));
    })());
  ok("the loan is repaid to 0 on the day of its term: 120 payments, the last on 2037-02-01, 120 remaining from the start",
    (() => {
      const { rows, info } = Mortgage.run(m), last = rows.filter(r => r.kind.startsWith("payment")).at(-1);
      return last.n === 120 && last.balance === 0 && info.end_date === "2037-02-01" && info.remaining_payments === 120;
    })());
  ok("a row has the rate it is paid at: 3.5 for the first 60 payments, 4.5 after them, and a prepayment the rate of the payment which follows it",
    (() => {
      const x = booked(m, 59);
      x.events.push(prepaid("2032-01-15", 1000));
      const rows = Mortgage.run(x).rows;
      const pays = rows.filter(r => r.kind.startsWith("payment")), pre = rows.find(r => r.kind === "prepayment");
      return pays.slice(0, 60).every(r => r.rate_pct === 3.5) && pays.slice(60).every(r => r.rate_pct === 4.5) && pre.rate_pct === 3.5
        && Mortgage.rateChanges(rows).length === 1 && Mortgage.rateChanges(rows)[0].date === "2032-03-01"
        && Mortgage.rateChanges(rows)[0].from === 3.5 && Mortgage.rateChanges(rows)[0].to === 4.5;
    })());
  ok("a prepayment which is the last before the change is paid at the old rate and its row has the new one: the rate of the payment after it",
    (() => {
      const x = booked(m, 60);
      x.events.push(prepaid("2032-02-15", 1000));
      const pre = Mortgage.run(x).rows.find(r => r.kind === "prepayment");
      return pre.rate_pct === 4.5 && pre.fee === 20;
    })());
  ok("no change of the rate, no mark of one: the rows of a loan of one rate have one rate and no change in them",
    Mortgage.rateChanges(Mortgage.run(none(m)).rows).length === 0 && Mortgage.rateChanges(Mortgage.run({ ...m, variable_rate_pct: 3.5 }).rows).length === 0);

  // ---- what the schedule says of the loan
  ok("the loan says the rate of its next payment, the day its fixed period ends and the payments left of it, and the payment after the change",
    (() => {
      const { info } = Mortgage.run(m);
      return info.rate_pct === 3.5 && info.fixed_until === "2032-02-01" && info.fixed_remaining === 60 && near(info.payment_after, pmt(Mortgage.run(m).rows.filter(r => r.n === 60)[0].balance, 4.5, 60), 0.01);
    })());
  ok("ten payments on, 50 are left of the fixed period and the rate is the first still; the payment after the change is the same",
    (() => {
      const { info } = Mortgage.run(booked(m, 10));
      return info.rate_pct === 3.5 && info.fixed_remaining === 50 && info.paid_count === 10 && info.payment_after !== null;
    })());
  ok("with the 60 payments of the period paid, the rate is the new one, none are left of it, the payment due is the new one and there is no payment after to tell of",
    (() => {
      const x = booked(m, 60), { info } = Mortgage.run(x);
      return info.rate_pct === 4.5 && info.fixed_remaining === 0 && info.payment_after === null && near(info.payment, 1013.39, 0.005)
        && Mortgage.state(x).rate_pct === 4.5 && near(Mortgage.state(x).payment, 1013.39, 0.005);
    })());
  ok("a loan with no fixed period has none of it: no day, no payments left, no payment after; the rate is the loan's",
    (() => { const { info } = Mortgage.run(none(m)); return info.fixed_until === null && info.fixed_remaining === null && info.payment_after === null && info.rate_pct === 3.5; })());
  ok("a fixed period with the same rate after it has its day and its payments, and no payment after: nothing changes",
    (() => { const { info } = Mortgage.run({ ...m, variable_rate_pct: 3.5 }); return info.fixed_until === "2032-02-01" && info.fixed_remaining === 60 && info.payment_after === null; })());
  ok("a fixed period with no rate after it is the same: a rate to the end, the fee after it alone changes",
    (() => { const { info } = Mortgage.run({ ...m, variable_rate_pct: null }); return info.payment_after === null && info.rate_pct === 3.5
      && seen(payments({ ...m, variable_rate_pct: null })) === seen(payments(none(m))); })());
  ok("the rate and the fee by the number of the payment: payment 60 at the first rate, 61 at the second; a prepayment after 59 payments the first fee, after 60 the second, with no fee after it the first",
    Mortgage.rateAt(m, 60) === 3.5 && Mortgage.rateAt(m, 61) === 4.5 && Mortgage.feeAt(m, 59) === 1 && Mortgage.feeAt(m, 60) === 2
    && Mortgage.feeAt({ ...m, variable_fee_pct: null }, 60) === 1 && Mortgage.rateAt(none(m), 61) === 3.5 && Mortgage.feeAt(none(m), 99) === 1);
  ok("a period with no length is none, whatever follows: an empty one, which is no 0 (a rate after it does not come at the first payment)",
    [null, undefined, ""].every(v => Mortgage.rateAt({ ...m, fixed_months: v }, 1) === 3.5 && Mortgage.rateAt({ ...m, fixed_months: v }, 99) === 3.5
      && Mortgage.feeAt({ ...m, fixed_months: v }, 0) === 1 && Mortgage.feeAt({ ...m, fixed_months: v }, 99) === 1));

  // ---- the fee of a prepayment
  const fee = (x, date, amount = 10000) => Mortgage.run({ ...x, events: [...x.events, prepaid(date, amount)] }).rows.find(r => r.kind === "prepayment").fee;
  ok("a prepayment before the change pays the fee of the fixed period: 1% of 10000 after 10 payments, and of 10000 after 59",
    fee(booked(m, 10), "2028-01-10") === 100 && fee(booked(m, 59), "2032-01-10") === 100);
  ok("a prepayment after it pays the fee of the period after: 2% of 10000 after 60 payments, and of 10000 after 64",
    fee(booked(m, 60), "2032-02-10") === 200 && fee(booked(m, 64), "2032-06-10") === 200);
  ok("with no fee after the fixed period, the one after it is the first fee: 1% either side",
    fee(booked({ ...m, variable_fee_pct: null }, 64), "2032-06-10") === 100 && fee(booked({ ...m, variable_fee_pct: null }, 10), "2028-01-10") === 100);
  ok("the fee written with the event wins over the period's, either side: 0.5% of 10000 is 50",
    [10, 64].every(k => Mortgage.run({ ...booked(m, k), events: [...booked(m, k).events, { ...prepaid(k === 10 ? "2028-01-10" : "2032-06-10", 10000), fee_pct: 0.5 }] })
      .rows.find(r => r.kind === "prepayment").fee === 50));
  ok("the fee a prepayment would pay now is that of the period the payments booked are in: 1 after 10, 2 after 60",
    Mortgage.feeNow(booked(m, 10)) === 1 && Mortgage.feeNow(booked(m, 60)) === 2 && Mortgage.feeNow(none(m)) === 1);
  ok("the fee of a day is the fee of the payments made by it, the schedule's or the booked: 1% in the fixed period, 2% from the day of its last payment, and which period says so",
    (() => {
      const a = Mortgage.feeOn(m, "2028-01-10"), b = Mortgage.feeOn(m, "2032-01-31"), c = Mortgage.feeOn(m, "2032-02-01"), d = Mortgage.feeOn(m, "2027-02-01");
      return a.pct === 1 && a.period === "fixed" && b.pct === 1 && b.period === "fixed" && c.pct === 2 && c.period === "variable" && d.pct === 1 && d.period === "fixed";
    })());
  ok("the fee of a day of a loan with no fixed period is its fee and no period, any day; and the booked payments count where the schedule has not yet come to them",
    (() => {
      const early = { ...m, events: Array.from({ length: 61 }, (_, i) => ({ id: "e" + i, date: "2027-01-01", type: "payment", amount: 1 })) };
      const a = Mortgage.feeOn(none(m), "2040-01-01"), x = Mortgage.feeOn(early, "2027-01-01");
      return a.pct === 1 && a.period === null && x.pct === 2 && x.period === "variable";
    })());

  // ---- the two modes, either side of the change
  const bal = (x, day) => Mortgage.balanceOn(x, day);
  ok("a prepayment which shortens the term, before the change: the payments of the fixed period stay as they were, the loan ends earlier, and the new payment is worked out for what then is left",
    (() => {
      const x = booked(m, 10); x.events.push(prepaid("2028-01-10", 10000));
      const { rows, info } = Mortgage.run(x), pays = rows.filter(r => r.kind.startsWith("payment")), base = payments(m);
      const change = pays[60];
      const months = pays.length - 60;
      return pays.slice(10, 60).every(r => near(r.payment, 988.86, 0.015)) && pays.length < 120 && info.remaining_payments < 110
        && change.rate_pct === 4.5 && near(change.payment, pmt(pays[59].balance, 4.5, months), 0.02) && pays.at(-1).balance === 0 && base.length === 120;
    })());
  ok("a prepayment which lowers the payment, before the change: the payment is the annuity of the balance over the months to the end of the term at the old rate, and at the change over the months left at the new",
    (() => {
      const x = booked(m, 10); x.events.push(prepaid("2028-01-10", 10000, "reduce_payment"));
      const pays = payments(x), b = bal(x, "2028-01-10");
      return near(pays[10].payment, pmt(b, 3.5, 110), 0.01) && pays.length === 120 && near(pays[60].payment, pmt(pays[59].balance, 4.5, 60), 0.02);
    })());
  ok("a prepayment which shortens the term, after the change: the payment stays what the change gave and the loan ends earlier",
    (() => {
      const x = booked(m, 64); x.events.push(prepaid("2032-06-10", 10000));
      const pays = payments(x), was = payments(booked(m, 64));
      return near(pays[64].payment, was[64].payment, 0.015) && pays.length < was.length && pays.at(-1).balance === 0 && pays.slice(64).every(r => r.rate_pct === 4.5);
    })());
  ok("a prepayment which lowers the payment, after the change: the annuity of the balance at the new rate over the months to the end of the term, 120 less 64",
    (() => {
      const x = booked(m, 64); x.events.push(prepaid("2032-06-10", 10000, "reduce_payment"));
      const pays = payments(x), b = bal(x, "2032-06-10");
      return near(pays[64].payment, pmt(b, 4.5, 56), 0.01) && pays.length === 120 && pays[64].rate_pct === 4.5;
    })());
  ok("a prepayment which lowers the payment after the last payment of the period is worked out at the rate of the payment which follows it, the new one, and the change does not work it out again",
    (() => {
      const x = booked(m, 60); x.events.push(prepaid("2032-02-10", 10000, "reduce_payment"));
      const pays = payments(x), b = bal(x, "2032-02-10");
      return near(pays[60].payment, pmt(b, 4.5, 60), 0.01) && pays.length === 120;
    })());
  ok("a prepayment which shortens the term after the last payment of the period leaves the payment to the change, which works it out for the months left at the old payment",
    (() => {
      const x = booked(m, 60); x.events.push(prepaid("2032-02-10", 10000));
      const pays = payments(x), months = pays.length - 60;
      return months < 60 && near(pays[60].payment, pmt(bal(x, "2032-02-10"), 4.5, months), 0.02) && pays.at(-1).balance === 0;
    })());
  ok("a payment which the bank fixed holds only in the fixed period: 1000 a month for 60, then the payment of the new rate for the months it would still take at 1000",
    (() => {
      const pays = payments(loan({ bank_payment: 1000 })), b = pays[59].balance;
      const months = pays.length - 60;
      return pays.slice(0, 59).every(r => r.payment === 1000) && pays[60].payment !== 1000 && months < 60 && near(pays[60].payment, pmt(b, 4.5, months), 0.02)
        && pays.at(-1).balance === 0;
    })());

  // ---- payments booked, with their interest or without it
  ok("a payment booked without its interest has that of the rate of its number: at 3.5% up to the 60th, at 4.5% from the 61st; one booked with its parts keeps them, either side",
    (() => {
      const x = booked(m, 60);
      const b60 = Mortgage.run(x).info.balance;
      const without = { id: "n", date: "2032-03-01", type: "payment", amount: 1013.39 };
      const given = { id: "g", date: "2032-04-01", type: "payment", amount: 1013.39, interest: 150, principal: 863.39 };
      const rows = Mortgage.run({ ...x, events: [...x.events, without, given] }).rows;
      const first = rows.find(r => r.date === "2032-03-01"), second = rows.find(r => r.date === "2032-04-01");
      const early = Mortgage.run({ ...m, events: [{ id: "e", date: "2027-03-01", type: "payment", amount: 988.86 }] }).rows[0];
      return first.interest === Base.round2(b60 * (4.5 / 1200)) && second.interest === 150 && second.principal === 863.39 && early.interest === Base.round2(100000 * (3.5 / 1200));
    })());
  ok("the next payment to book is split at the rate of its number: the interest at 3.5% before the change, at 4.5% after it, and the payment is the one in force",
    (() => {
      const before = Mortgage.nextPaymentEvent(m), x = booked(m, 60), after = Mortgage.nextPaymentEvent(x), st = Mortgage.state(x);
      return before.interest === Base.round2(100000 * (3.5 / 1200)) && after.interest === Base.round2(st.balance * (4.5 / 1200))
        && near(after.amount, 1013.39, 0.005) && after.date === "2032-03-01";
    })());
  ok("the payments of a booked schedule reach 0 on the last day of the term, with the change of the rate in the middle of it",
    (() => { const x = booked(m, 119); const last = Mortgage.nextPaymentEvent(x); x.events.push(last); return Mortgage.state(x).balance <= 0.01 && Mortgage.state(x).paid_count === 120; })());

  // ---- what is worth prepaying, and the advice
  ok("a prepayment pays for itself after the fee in months of interest at the rate of the next payment and its fee: 1 / (3.5/12) before the change, 2 / (4.5/12) after, 1 / (4.5/12) with no fee after",
    near(Mortgage.prepaymentBreakEvenMonths(m), 12 / 3.5, 1e-9) && near(Mortgage.prepaymentBreakEvenMonths(booked(m, 60)), 24 / 4.5, 1e-9)
    && near(Mortgage.prepaymentBreakEvenMonths(booked({ ...m, variable_fee_pct: null }, 60)), 12 / 4.5, 1e-9)
    && near(Mortgage.prepaymentBreakEvenMonths(none(m)), 12 / 3.5, 1e-9) && Mortgage.prepaymentBreakEvenMonths({ ...none(m), rate_pct: 0 }) === null);
  {
    const advised = (fixed, paid) => {
      const d = example();
      d.settings.language = "en";
      d.settings.alt_safe_yield_pct = 4;
      d.mortgage = { ...d.mortgage, ...loan({ fixed_months: fixed, events: [] }) };
      if(paid) d.mortgage.events = booked(d.mortgage, paid).events;
      return core.Advice.recommendations(d).find(h => /prepay/i.test(h.title));
    };
    const before = advised(60, 0), after = advised(60, 60), plain = advised(null, 0);
    ok("the advice compares the rate of the next payment with the alternative: 3.5% against 4% says prepaying loses, and after the change 4.5% says it wins",
      !!before && !!after && before.title.includes("3.50") && after.title.includes("4.50") && before.text !== after.text, JSON.stringify([before?.title, after?.title]));
    ok("the advice says that the rate changes ahead, from what day and to what, and says nothing of it once it has changed or where it never does",
      before.text.includes("01.03.2032") && before.text.includes("4.50%") && !after.text.includes("2032") && !plain.text.includes("2032"), before.text);
  }

  // ---- the prepayments of the simulator
  ok("a simulated yearly prepayment with no fee of its own pays the fee of its period: 1% while the payments are in the fixed period, 2% after; one with a fee of its own pays that",
    (() => {
      const own = Mortgage.report(m, Mortgage.yearlyPrepayments("2028-03-15", 2000, "reduce_term", null)).rows.filter(r => r.kind === "prepayment_plan");
      const typed = Mortgage.report(m, Mortgage.yearlyPrepayments("2028-03-15", 2000, "reduce_term", 0.5)).rows.filter(r => r.kind === "prepayment_plan");
      return own.length > 4 && own.every(r => r.fee === (r.date < "2032-03-01" ? 20 : 40) && r.prepayment === 2000) && typed.every(r => r.fee === 10);
    })());
  ok("a simulated prepayment on the day of the last payment of the period comes after that payment and pays the second fee, and one a day earlier the first",
    (() => {
      const rows = Mortgage.run(m, [prepaid("2032-01-31", 1000), prepaid("2032-02-01", 1000)]).rows.filter(r => r.kind === "prepayment_plan");
      return rows[0].fee === 10 && rows[1].fee === 20;
    })());

  // ---- the parameters saved
  {
    const house = { purchase_price: 300000, value: 310000, deposit_paid: 500, deed_date: "2026-12-20" };
    const form = { amount: 100000, rate_pct: 3.5, term_months: 120, first_payment_date: "2027-03-01", bank_payment: 0, prepayment_fee_pct: 1,
      default_mode: "reduce_term", fixed_months: 60, variable_rate_pct: 4.5, variable_fee_pct: 2 };
    const saves = (change) => refusal(x => Mortgage.save(x, house, { ...form, ...change }));
    const d = example();
    Mortgage.save(d, house, { ...form, fixed_months: "60", variable_rate_pct: "4.5", variable_fee_pct: "2" });
    ok("the three values are saved, as numbers, whatever they are typed as", d.mortgage.fixed_months === 60 && d.mortgage.variable_rate_pct === 4.5 && d.mortgage.variable_fee_pct === 2 && opens(d));
    ok("empty ones are saved as none: the period, the rate after it and the fee after it each, as an empty field, a null, or no key at all", [{ fixed_months: "", variable_rate_pct: "" }, { fixed_months: null, variable_rate_pct: null }].every(blank => {
      const e = example();
      Mortgage.save(e, house, { ...form, ...blank, variable_fee_pct: "" });
      const g = example();
      const bare = { ...form }; delete bare.fixed_months; delete bare.variable_rate_pct; delete bare.variable_fee_pct;
      Mortgage.save(g, house, bare);
      return e.mortgage.fixed_months === null && e.mortgage.variable_rate_pct === null && e.mortgage.variable_fee_pct === null
        && g.mortgage.fixed_months === null && g.mortgage.variable_rate_pct === null && g.mortgage.variable_fee_pct === null;
    }));
    ok("a fixed period which is no whole number of payments is refused: 12.5", saves({ fixed_months: 12.5 }) === "err_value_whole");
    ok("one of 0 or less is refused: 0 and -12", saves({ fixed_months: 0 }) === "err_value_min" && saves({ fixed_months: -12 }) === "err_value_min");
    ok("one which is no number is refused", saves({ fixed_months: "long" }) === "err_value_number");
    ok("one longer than the term is refused, by the term it is saved with: 121 of 120, and a shortened term of 36 under a period of 60", saves({ fixed_months: 121 }) === "err_fixed_over_term"
      && saves({ term_months: 36 }) === "err_fixed_over_term" && saves({ term_months: 60 }) === null && saves({ fixed_months: 120 }) === null);
    ok("a rate after the period without the period is refused, with a key of its own", saves({ fixed_months: null, variable_rate_pct: 4.5 }) === "err_variable_needs_fixed"
      && saves({ fixed_months: "", variable_rate_pct: 4.5 }) === "err_variable_needs_fixed");
    ok("a rate after the period outside 0 to 100 is refused: -1 and 100.5, and 0 and 100 are not", saves({ variable_rate_pct: -1 }) === "err_value_range" && saves({ variable_rate_pct: 100.5 }) === "err_value_range"
      && saves({ variable_rate_pct: 0 }) === null && saves({ variable_rate_pct: 100 }) === null);
    ok("a fee after the period outside 0 to 100 is refused: -1 and 101, and 0 is not", saves({ variable_fee_pct: -1 }) === "err_value_range" && saves({ variable_fee_pct: 101 }) === "err_value_range"
      && saves({ variable_fee_pct: 0 }) === null);
    ok("a rate or a fee which is no number is refused", saves({ variable_rate_pct: "x" }) === "err_value_number" && saves({ variable_fee_pct: "x" }) === "err_value_number");
    ok("a refusal changes nothing: the wallet, as a file, is what it was", ["fixed_months", "variable_rate_pct", "variable_fee_pct"].every(k => {
      const e = example();
      Mortgage.save(e, house, form);
      const before = WalletFile.serialize(e);
      try { Mortgage.save(e, house, { ...form, [k]: 500 }); } catch(x) { return x instanceof Rules.RuleError && WalletFile.serialize(e) === before; }
      return false;
    }));
    ok("the parameters of a loan with a prepayment already booked are saved when they leave it uncut, and a fixed period changes none of the events",
      (() => { const e = example(); Mortgage.save(e, house, form); Mortgage.bookPrepayment(e, { amount: 1000, date: "2027-04-10", feePct: 1, mode: "reduce_term" }); Mortgage.save(e, house, { ...form, fixed_months: 24 }); return e.mortgage.fixed_months === 24 && e.mortgage.events.length === 1 && opens(e); })());
  }

  // ---- the line of the periods
  ok("the periods of a loan: the payments of each and the day the second begins; none for a loan with no fixed period or one which is fixed to the end",
    (() => {
      const p = Mortgage.periods(m), q = Mortgage.periods({ ...m, fixed_months: 120 });
      return p.fixed === 60 && p.variable === 60 && p.from === "2032-03-01" && p.fixed_years === 5 && p.fixed_rest === 0 && p.variable_years === 5 && p.variable_rest === 0
        && q.variable === 0 && q.from === null && Mortgage.periods(none(m)) === null;
    })());
  ok("of 420 payments with 300 fixed: 25 years and 0 months, then 10 years and 0 months from the first payment of the second; of 125, 10 years and 5 months",
    (() => {
      const p = Mortgage.periods({ ...m, term_months: 420, fixed_months: 300 }), q = Mortgage.periods({ ...m, term_months: 420, fixed_months: 125 });
      return p.fixed_years === 25 && p.fixed_rest === 0 && p.variable_years === 10 && p.variable_rest === 0 && p.from === "2052-03-01" && q.fixed_years === 10 && q.fixed_rest === 5 && q.variable_years === 24 && q.variable_rest === 7;
    })());
  ok("the change of the rate ahead: the day and the rate while the first payment at it is not the next, none once it is, none where nothing changes",
    (() => {
      const a = Mortgage.rateChange(m), b = Mortgage.rateChange(booked(m, 60)), c = Mortgage.rateChange(booked(m, 59));
      return a.date === "2032-03-01" && a.rate_pct === 4.5 && b === null && c !== null && Mortgage.rateChange(none(m)) === null && Mortgage.rateChange({ ...m, variable_rate_pct: 3.5 }) === null;
    })());
  ok("a payment which the bank fixed below the annuity repays what is left over the months of the term left, not over the months it would take: 1121.84 at the change, the last payment on the day of the term",
    (() => {
      const rows = payments({ ...m, bank_payment: 900 });
      return rows[59].payment === 900 && near(rows[60].payment, pmt(rows[59].balance, 4.5, 60), 0.01) && rows.length === 120 && rows[119].balance === 0;
    })());
  ok("a remainder of the cents is no month: of 98765.43 over 120 payments the 60 months left at the old payment are 60, so the payment after the change is the annuity over 60 months",
    (() => {
      const x = loan({ amount: 98765.43 }), rows = payments(x);
      return near(rows[60].payment, pmt(rows[59].balance, 4.5, 60), 0.01) && rows.length === 120 && rows[119].balance === 0;
    })());
  ok("a prepayment which lowers the payment, booked after the 60th payment, leaves the next payment at the new rate over the 60 months left: 44357.47 at 4.5% over 60 payments",
    (() => {
      const x = booked(m, 60); x.events.push(prepaid("2032-02-15", 10000, "reduce_payment"));
      const info = Mortgage.run(x).info;
      return near(info.balance, 44357.47, 0.01) && near(info.payment, pmt(info.balance, 4.5, 60), 0.005) && info.rate_pct === 4.5 && near(Mortgage.nextPaymentEvent(x).amount, info.payment, 0.01);
    })());
  ok("a prepayment which lowers the payment, booked after the change, leaves the next payment at the new rate over the months of the term left",
    (() => {
      const x = booked(m, 70); x.events.push(prepaid("2033-01-15", 10000, "reduce_payment"));
      const info = Mortgage.run(x).info;
      return near(info.payment, pmt(info.balance, 4.5, 50), 0.005) && info.remaining_payments === 50;
    })());
  ok("a prepayment which lowers the payment, after one which shortened the term before the change, takes the loan to the day of the term, in equal payments: no early end, no lump in the last",
    (() => {
      const rows = payments(m, [prepaid("2030-01-15", 20000), prepaid("2032-06-15", 5000, "reduce_payment")]);
      return rows.length === 120 && rows[119].balance === 0 && near(rows[119].payment, rows[118].payment, 1) && rows.slice(64, 119).every(r => near(r.payment, rows[64].payment, 0.015));
    })());
  ok("a remainder of 30 cents is no month at the change: 3000.30 left of a loan on a payment of 500 are 6 months, so the payment after the change is the annuity over 6 months, 508.84, not over 7",
    (() => {
      const x = { amount: 12000.3, rate_pct: 0, term_months: 36, first_payment_date: "2027-03-01", bank_payment: 500, prepayment_fee_pct: 0, default_mode: "reduce_term",
        events: [], fixed_months: 12, variable_rate_pct: 6, variable_fee_pct: null };
      const rows = payments(x, [prepaid("2027-04-15", 3000)]);
      return rows[11].balance === 3000.3 && rows[12].payment === 508.84 && rows.length === 18 && rows[17].balance === 0;
    })());

  // two prepayments between the same two payments: the payment lowered by one holds whatever the other does, in both orders, planned or booked
  {
    const big = loan({ amount: 200000, term_months: 120, first_payment_date: "2026-01-01", prepayment_fee_pct: 0, variable_fee_pct: null });
    const B = (k) => left(200000, 3.5, pmt(200000, 3.5, 120), k);   // what is left after k payments, to the cents of the rounding
    const i = 4.5 / 1200;
    /** The schedule with the prepayments made after `k` payments, planned or booked: the payments, and the info. */
    const made = (k, pres, how) => {
      const day = (j) => Dates.addDays(Dates.addMonths("2026-01-01", k - 1), 10 + 10 * j);
      const ev = pres.map(([amount, mode], j) => prepaid(day(j), amount, mode));
      if(how === "planned") return { ...Mortgage.run(big, ev), pays: payments(big, ev) };
      const x = booked(big, k); x.events.push(...ev);
      return { ...Mortgage.run(x), pays: payments(x) };
    };
    for(const how of ["planned", "booked"]) {
      ok(`two prepayments after the 60th payment, the payment lowered (20000) and then the term shortened (10000), ${how}: the payment is that of what was left after the first at 4.5% over 60 months, 1653.91, to the end; the loan ends on the payment which the balance after both needs (113), its last payment is what is left`,
        (() => {
          const { pays } = made(60, [[20000, "reduce_payment"], [10000, "reduce_term"]], how);
          const bal1 = B(60) - 20000, pay = pmt(bal1, 4.5, 60), bal2 = bal1 - 10000;
          const x = -Math.log(1 - bal2 * i / pay) / Math.log1p(i), whole = Math.ceil(x) - 1;
          const last = left(bal2, 4.5, pay, whole) * (1 + i);
          return near(pays[60].payment, 1653.91, 0.02) && near(pays[60].payment, pay, 0.02) && pays.length === 60 + Math.ceil(x) && pays.length === 113
            && pays.slice(60, -1).every(r => near(r.payment, pay, 0.02)) && near(pays.at(-1).payment, last, 0.5) && pays.at(-1).balance === 0;
        })());
      ok(`the same two prepayments the other way round (the term shortened by 10000, then the payment lowered by 20000), ${how}: the payment is worked out for what is left after both, over the 60 months left, 1467.48, and the loan runs to the day of its term`,
        (() => {
          const { pays } = made(60, [[10000, "reduce_term"], [20000, "reduce_payment"]], how);
          const pay = pmt(B(60) - 30000, 4.5, 60);
          return near(pays[60].payment, 1467.48, 0.02) && near(pays[60].payment, pay, 0.02) && pays.length === 120 && pays.slice(60, -1).every(r => near(r.payment, pay, 0.02))
            && near(pays.at(-1).payment, pay, 1) && pays.at(-1).balance === 0;
        })());
      ok(`two prepayments after the 70th payment (the 4.5% of the second period already), the payment lowered by 20000 and the term shortened by 10000, ${how}: the payment is that of what was left after the first over the 50 months left, to the end`,
        (() => {
          const { pays } = made(70, [[20000, "reduce_payment"], [10000, "reduce_term"]], how);
          const bal0 = left(B(60), 4.5, pmt(B(60), 4.5, 60), 10), bal1 = bal0 - 20000, pay = pmt(bal1, 4.5, 50), bal2 = bal1 - 10000;
          const x = -Math.log(1 - bal2 * i / pay) / Math.log1p(i);
          return near(pays[70].payment, pay, 0.04) && pays.length === 70 + Math.ceil(x) && pays.slice(70, -1).every(r => near(r.payment, pay, 0.04)) && pays.at(-1).balance === 0;
        })());
    }
  }

  // after the fixed period nothing of it is left to count, and a rate after it may be lower than the first
  ok("the payments left of the fixed period are never below 0: 60 and 65 payments booked, and the whole loan paid, leave 0, and the rate of the next payment is the one after the period",
    [60, 65, 119, 120].every(paid => {
      const info = Mortgage.run(booked(m, paid)).info;
      return info.fixed_remaining === 0 && info.rate_pct === 4.5 && info.fixed_until === "2032-02-01";
    }) && Mortgage.run(booked(m, 59)).info.fixed_remaining === 1 && Mortgage.run(m).info.fixed_remaining === 60);
  for(const lower of [3, 0]) {
    const low = loan({ variable_rate_pct: lower });
    ok(`a rate after the period lower than the first (3.5% then ${lower}%) is a change too: one change, on the day of the 61st payment, from 3.5 to ${lower}, ahead until that payment is the next, none once it has been, and none with the rate the same`,
      (() => {
        const changes = Mortgage.rateChanges(Mortgage.run(low).rows), c = Mortgage.rateChange(low);
        return changes.length === 1 && changes[0].date === "2032-03-01" && changes[0].from === 3.5 && changes[0].to === lower
          && !!c && c.date === "2032-03-01" && c.rate_pct === lower && Mortgage.rateChange(booked(low, 60)) === null && Mortgage.rateChange(loan({ variable_rate_pct: 3.5 })) === null
          && Mortgage.rateChanges(Mortgage.run(loan({ variable_rate_pct: 3.5 })).rows).length === 0;
      })());
    ok(`the rows after a lower rate (${lower}%) are at it, the payment after the change is the annuity of what is left over the 60 months left at it, and the interest is the balance at it`,
      (() => {
        const rows = payments(low), pay = lower === 0 ? rows[59].balance / 60 : pmt(rows[59].balance, lower, 60);
        return rows.slice(60).every(r => r.rate_pct === lower) && near(rows[60].payment, pay, 0.02) && near(rows[60].interest, Base.round2(rows[59].balance * lower / 1200), 0.005) && rows[119].balance === 0;
      })());
  }
  {
    const advised = (variable, paid) => {
      const d = example();
      d.settings.language = "en";
      d.settings.alt_safe_yield_pct = 4;
      d.mortgage = { ...d.mortgage, ...loan({ variable_rate_pct: variable, events: [] }) };
      if(paid) d.mortgage.events = booked(d.mortgage, paid).events;
      return core.Advice.recommendations(d).find(h => /prepay/i.test(h.title));
    };
    const before = advised(3, 0), after = advised(3, 60);
    ok("the advice with a lower rate to come says from what day and to what: 3.00% from 01.03.2032, and says nothing of it once it has come, when the rate it compares is 3.00%",
      !!before && !!after && before.text.includes("01.03.2032") && before.text.includes("3.00%") && !after.text.includes("2032") && after.title.includes("3.00"), JSON.stringify([before?.text, after?.title]));
  }
}

done();
