// .tests/dates.test.cjs
//
// Dates: one is a date the calendar has (a time after it allowed), every form refuses one it has not, and the
// rate service's date is taken only when it is one.
// Run: tonka test fortress_wallet   (or: node .tests/dates.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Cash, Dates, I18N, Instruments, Mortgage, Plan, Transactions, run } = core;
const { example, refusal } = helpers(core);

// ---------------------------------------------------------------- the weekday of a day
{
  ok("the weekday of a day is 0 for Sunday to 6 for Saturday: Sunday 28 December 2026, Friday the 26th, Monday the 29th, and a leap day, Tuesday 29 February 2028",
    Dates.weekday("2026-12-28") === 1 && Dates.weekday("2026-12-27") === 0 && Dates.weekday("2026-12-26") === 6 && Dates.weekday("2026-12-25") === 5
    && Dates.weekday("2028-02-29") === 2 && Dates.weekday("1970-01-01") === 4 && Dates.weekday("2026-01-01") === 4);
  ok("what is no day has none", ["2026-02-30", "soon", "", null, undefined, 5, "2026-12-28T10:00"].every(v => Dates.weekday(v) === null));
}

// ---------------------------------------------------------------- dates of the calendar
{
  ok("a date is one the calendar has, a time after it allowed",
    ["2026-01-02", "2028-02-29", "2026-12-31", "2026-01-02T10:00", "0099-12-31"].every(v => Dates.isDate(v))
    && ["2026-13-45", "2026-02-30", "2027-02-29", "2026-00-10", "2026-11-00", "2026-04-31", "26-01-02", "soon", ""]
      .every(v => !Dates.isDate(v)));
  ok("reading one takes the day and drops the time", Dates.parse("2026-01-02T10:00") === "2026-01-02"
    && run("Dates.parse(new Date(2026, 0, 2))") === "2026-01-02" && Dates.parse("") === null);
  ok("what is no day is not read, a broken Date neither", ['"2026-02-30"', 'new Date("soon")'].every(v => {
    try { run(`Dates.parse(${v})`); return false; } catch { return true; }
  }));
  const loan = (d) => ({ amount: 270000, term_months: 420, default_mode: "reduce_term", ...d.mortgage });
  const forms = {
    "a cash movement": (d, date) => Cash.record(d, { accountId: "home", amount: 5, date }),
    "the cash table": (d, date) => Cash.save(d, d.cash.map(c => ({ ...c })), "", date),
    "a transaction": (d, date) => Transactions.record(d, { assetId: "webg", type: "buy", quantity: 1, date }),
    "a new instrument": (d, date) => Instruments.add(d, { name: "New", bucket: "metals", currency: "EUR" }, date),
    "the instrument table": (d, date) => Instruments.save(d, d.assets.map(a => ({ ...a })), date),
    "the date of the deed": (d, date) => Mortgage.save(d, { ...d.house, deed_date: date }, loan(d)),
    "the date of the first payment": (d, date) => Mortgage.save(d, d.house, { ...loan(d), first_payment_date: date }),
    "a payment of the statement": (d, date) => Mortgage.bookStatement(d, { date, amount: 5 }),
    "a prepayment": (d, date) => Mortgage.bookPrepayment(d, { amount: 5, date, mode: "reduce_term" }),
    "the preview of a prepayment": (d, date) => Mortgage.prepaymentEffect(d, { amount: 5, date, mode: "reduce_term" }),
    "a plan": (d, date) => Plan.apply(d, Plan.contribution(d, 100), date),
  };
  for(const [what, fn] of Object.entries(forms)) {
    ok(`${what}: a date the calendar does not have is refused`,
      ["2026-13-45", "2026-02-30"].every(date => refusal(d => fn(d, date)) === "err_date"));
  }
  const text = (lang, key) => I18N.t(lang, key, { field: "X" });
  ok("the refusal of a date has a text of its own in every language", ["en", "pl", "pt"].every(l =>
    text(l, "err_date").startsWith("X: ") && text(l, "err_date") !== text(l, "err_value_choice")));
}

// ---------------------------------------------------------------- dates from outside the app
(async () => {
  /** The day the rates are told to be of when the service's answer, stood in for, names `date`. */
  const answered = async (date) => {
    const inside = loadCore(["online.js"], { Config: { priceProxy: "" }, fetch: async () => ({ ok: true, json: async () => ({ date, rates: {} }) }) });
    return (await inside.run("Online").fetchFx(example())).date;
  };
  for(const date of ["2026-11-20", "2028-02-29"]) {
    ok(`the service's date ${date} is taken`, await answered(date) === date);
  }
  for(const date of ["2026-02-30", "2026-13-45", "2027-02-29", "2026-11-20T16:00", "soon"]) {
    ok(`the service's date ${date} gives today's`, await answered(date) === Dates.today(), await answered(date));
  }
  for(const date of [["2026-11-20"], 20261120, {}, true, null]) {
    ok(`a date which is no text, ${JSON.stringify(date)}, gives today's`, await answered(date) === Dates.today(),
      JSON.stringify(await answered(date)));
  }

  done();
})().catch((e) => { console.log(e); process.exit(1); });
