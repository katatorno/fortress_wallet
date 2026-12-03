// .tests/cash.test.cjs
//
// Cash accounts and their movements: the save of the table (Cash.save), a new account (Cash.open), the movement of
// the form (Cash.record), every balance moves by what its log says, and an account with a movement keeps its currency.
// Run: tonka test fortress_wallet   (or: node .tests/cash.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Cash, Dates, Mortgage, Plan, Rates, Rules, Texts } = core;
const { example, opens, refusal } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);

// ---------------------------------------------------------------- cash
{
  const rows = (d, change = {}) => d.cash.map(c => ({ ...c, ...(change[c.id] || {}) }));
  const d = example();
  const id = d.cash[0].id;
  const logged = d.cash_log.length;
  Cash.save(d, rows(d, { [id]: { amount: d.cash[0].amount + 25, name: "Renamed" } }), "fix", "2026-11-27");
  ok("a changed balance is logged as a correction", d.cash_log.length === logged + 1 && d.cash_log.at(-1).amount === 25
    && d.cash_log.at(-1).note === "fix" && d.cash[0].name === "Renamed");
  ok("an unknown role is refused", refusal(d => Cash.save(d, rows(d, { [id]: { role: "toys" } }))) === "err_value_choice");
  ok("a currency without a rate is refused", refusal(d => Cash.save(d, rows(d, { [id]: { currency: "XYZ" } }))) === "err_value_choice");
  ok("a balance that is no number is refused, the rows before it unsaved too",
    refusal(d => Cash.save(d, rows(d, { [d.cash[0].id]: { amount: 1 }, [d.cash.at(-1).id]: { amount: "x" } }))) === "err_value_number");
  ok("a date that is none refuses the table before any row is saved",
    refusal(d => Cash.save(d, rows(d, { [id]: { amount: 1, name: "Renamed" } }), "fix", "soon")) === "err_date");
  ok("a movement with a date that is none leaves the balance",
    refusal(d => Cash.add(d, id, 5, "", "soon")) === "err_date");
  ok("a movement on an account that is none is refused", refusal(d => Cash.add(d, "nope", 5)) === "err_value_choice");
  ok("a table's balance too large to be counted in cents is refused",
    refusal(d => Cash.save(d, rows(d, { home: { amount: 1e308 } }))) === "err_value_number");

  /** The example with a movement on the home account. */
  const moved = () => {
    const x = example();
    Cash.record(x, { accountId: "home", amount: 5 });
    return x;
  };
  const zloty = (change) => (x) => Cash.save(x, rows(x, { home: { currency: "PLN", ...change } }));
  ok("an account with movements in the log keeps its currency", refusal(zloty(), moved) === "err_currency_logged");
  ok("whatever the balance saved with it, and the rows before it unsaved too", refusal(x => Cash.save(x,
    rows(x, { [id]: { name: "Renamed", amount: 1 }, home: { currency: "PLN", amount: 1000 } })), moved) === "err_currency_logged");
  let named = null;
  try { zloty()(moved()); } catch(e) { named = e.vars.name; }
  ok("and the refusal names the account", !!named && named === Cash.account(example(), "home").name, named);
  ok("movements on one account do not hold the currency of another",
    refusal(x => Cash.save(x, rows(x, { [id]: { currency: "USD" } })), moved) === null && id !== "home");
  ok("an account with movements takes the rest of the table's changes", refusal(x => Cash.save(x,
    rows(x, { home: { name: "Renamed", amount: 1 } })), moved) === null);
  {
    const x = example();
    const logged = x.cash_log.length;
    zloty({ amount: 1000 })(x);
    const home = Cash.account(x, "home");
    ok("an account without movements takes a new currency, the balance saved with it unlogged",
      home.currency === "PLN" && home.amount === 1000 && x.cash_log.length === logged && opens(x), JSON.stringify(home));
  }
  {
    const x = example(), y = example();
    zloty()(x);
    zloty({ amount: "100.126" })(y);
    ok("a balance left as it was stays, a new one is set in cents",
      Cash.account(x, "home").amount === Cash.account(example(), "home").amount && Cash.account(y, "home").amount === 100.13
      && !y.cash_log.length, `${Cash.account(x, "home").amount} ${Cash.account(y, "home").amount}`);
    Cash.record(y, { accountId: "home", amount: 5 });
    ok("with a movement logged in it, the new currency stays",
      refusal(d => Cash.save(d, rows(d, { home: { currency: "EUR" } })), () => y) === "err_currency_logged");
  }
  ok("a balance too large to be counted in cents is refused in a new currency too",
    refusal(zloty({ amount: 1e308 })) === "err_value_number" && refusal(zloty({ amount: "x" })) === "err_value_number");
  {
    let n = 3, switched = 0, entries = 0, one = true, x, logged;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    for(let i = 0; i < 600; i++) {
      if(i % 12 === 0) { x = example(); logged = new Map(); } // entry id → its account's currency then
      const account = pick(["emergency", "prepay", "home"]), before = Cash.account(x, account).currency;
      try {
        if(rnd() < 0.5) {
          const currency = pick(["EUR", "PLN", "USD"]), change = Math.round(rnd() * 100) - 40;
          Cash.save(x, x.cash.map(c => c.id !== account ? { ...c }
            : { ...c, currency, amount: Number(c.amount) + (rnd() < 0.5 ? change : 0) }));
        }
        else Cash.record(x, { accountId: account, amount: Math.round(rnd() * 100) - 50 });
      }
      catch(e) { if(!(e instanceof Rules.RuleError)) throw e; }
      if(Cash.account(x, account).currency !== before) switched++;
      for(const l of x.cash_log) if(!logged.has(l.id)) { logged.set(l.id, Cash.account(x, l.account_id).currency); entries++; }
      one &&= x.cash_log.every(l => logged.get(l.id) === Cash.account(x, l.account_id).currency);
    }
    ok("through 600 saves and movements, each log holds its account's currency only", one && switched > 30 && entries > 100,
      `${switched} ${entries}`);
  }
}

// ---------------------------------------------------------------- a cash movement of the form
{
  const movement = { accountId: "emergency", amount: 25.5, date: "2026-11-20", note: "gift" };
  const why = (change) => refusal(d => Cash.record(d, { ...movement, ...change }));
  {
    const d = example();
    const held = Cash.account(d, "emergency").amount;
    Cash.record(d, movement);
    const { id, ...entry } = d.cash_log.at(-1);
    ok("a deposit is booked on its account and in the log", !!id && Cash.account(d, "emergency").amount === held + 25.5
      && JSON.stringify(entry) === JSON.stringify({ date: "2026-11-20", account_id: "emergency", amount: 25.5, note: "gift" })
      && opens(d), JSON.stringify(entry));
    Cash.record(d, { accountId: "emergency", amount: "-25.5" });
    ok("a withdrawal, without a date today's", Cash.account(d, "emergency").amount === held
      && d.cash_log.at(-1).amount === -25.5 && d.cash_log.at(-1).date === Dates.today() && opens(d));
  }
  for(const [what, amount] of [["of 0", 0], ["of a written 0", "0"], ["left empty", null], ["that is no number", "x"],
    ["beyond any number", Infinity]]) {
    ok(`a cash movement ${what} is refused`, why({ amount }) === "warn_amount_zero");
  }
  ok("so is one too large to be counted in cents", why({ amount: 1e308 }) === "err_value_number");
  ok("a movement of less than half a cent is refused like 0",
    why({ amount: 0.004 }) === "warn_amount_zero" && why({ amount: "-0.004" }) === "warn_amount_zero");
  {
    const d = example();
    Cash.record(d, { ...movement, amount: -0.005 });
    ok("one of half a cent is a cent", d.cash_log.at(-1).amount === -0.01 && opens(d), d.cash_log.at(-1).amount);
  }
  ok("a cash movement on an account that is none is refused", why({ accountId: "nope" }) === "err_value_choice");

  /** Whether a change moves every balance by just what it logs on that account. */
  const follows = (d, change) => {
    const before = new Map(d.cash.map(c => [c.id, Number(c.amount)])), logged = d.cash_log.length;
    change(d);
    return d.cash.every(c => {
      const sum = d.cash_log.slice(logged).filter(l => l.account_id === c.id).reduce((s, l) => s + l.amount, 0);
      return Math.abs(Number(c.amount) - before.get(c.id) - sum) < 1e-9;
    });
  };
  {
    const d = example();
    const one = follows(d, x => Cash.record(x, { accountId: "home", amount: -100.505 }));
    ok("a movement is rounded to cents once, the balance moved by what the log says", one
      && d.cash_log.at(-1).amount === -100.51 && Cash.account(d, "home").amount === 29.49,
    `${d.cash_log.at(-1).amount} ${Cash.account(d, "home").amount}`);
  }
  {
    const d = example();
    Cash.account(d, "home").amount = 130.005;
    const one = follows(d, x => Cash.record(x, { accountId: "home", amount: -100.505 }));
    ok("so is a balance a file gives in parts of a cent", one && Cash.account(d, "home").amount === 29.495,
      Cash.account(d, "home").amount);
  }
  {
    const d = example();
    const cash = () => JSON.stringify([d.cash, d.cash_log]);
    const before = cash();
    const moved = Cash.add(d, "home", 0.004);
    Cash.save(d, d.cash.map(c => ({ ...c, amount: c.amount + 0.002 })));
    Mortgage.bookPrepayment(d, { amount: 0.004, mode: "reduce_term", fromPot: true });
    ok("a movement which in cents is nothing changes no balance and logs nothing", moved === 0 && cash() === before
      && opens(d), cash());
  }
  {
    let n = 11, taken = 0, all = true;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const d = example();
    Object.assign(Cash.account(d, "prepay"), { currency: "PLN", amount: 100000 });
    Cash.account(d, "emergency").currency = "USD";
    for(let i = 0; i < 400; i++) {
      const x = Math.round(rnd() * 200000 - 90000) / 1000, id = ["emergency", "prepay", "home"][Math.floor(rnd() * 3)];
      all &&= follows(d, y => {
        try {
          if(i % 4 === 0) Cash.record(y, { accountId: id, amount: x });
          else if(i % 4 === 1) Cash.save(y, y.cash.map(c => ({ ...c, amount: Number(c.amount) + (c.id === id ? x : 0) })));
          else if(i % 4 === 2) Plan.apply(y, { lines: [{ kind: "cash", account_id: id, eur: Math.abs(x) }] });
          else Mortgage.bookPrepayment(y, { amount: Math.abs(x) + 1, date: "2027-01-10", feePct: 1, mode: "reduce_term", fromPot: true });
          taken++;
        }
        catch(e) { if(!(e instanceof Rules.RuleError)) throw e; }
      });
    }
    ok("through 400 movements of every kind each balance moves by what the log says", all && taken > 300 && opens(d), taken);
    ok("an account's amount is written with its currency", Texts.amount(d, -1234.5, "PLN") === "-1,234.50 PLN"
      && Texts.amount(d, -1234.5, "EUR") === Texts.money(d, -1234.5, 2) && Texts.amount(d, 5) === "€5.00"
      && Texts.amount(d, NaN, "PLN") === "–", Texts.amount(d, -1234.5, "PLN"));
  }
  ok("so is one with a date that is none", why({ date: "soon" }) === "err_date");
}

// ---------------------------------------------------------------- a new account
{
  const d = example();
  const logged = d.cash_log.length, held = d.cash.length, ids = d.cash.map(c => c.id);
  const made = Cash.open(d, { name: "  Savings ", role: "home", currency: "USD", amount: 12.345 });
  ok("a new account is the last of the list, and is handed back: its name without the spaces round it, its role, its currency, its balance in cents",
    d.cash.length === held + 1 && d.cash.at(-1) === made && made.name === "Savings" && made.role === "home" && made.currency === "USD" && made.amount === 12.35 && opens(d),
    JSON.stringify(made));
  ok("it has an id of its own, and the others keep theirs", typeof made.id === "string" && made.id !== "" && !ids.includes(made.id)
    && d.cash.slice(0, held).every((c, i) => c.id === ids[i]) && Object.keys(made).join() === "id,name,role,currency,amount");
  ok("its opening balance is no movement: the log of the cash holds nothing of it", d.cash_log.length === logged && !d.cash_log.some(l => l.account_id === made.id));
  const taken = Cash.add(d, made.id, 10, "later");
  ok("from then on it is an account like any other: a movement moves its balance and is logged", taken === 10 && made.amount === 22.35 && d.cash_log.length === logged + 1
    && d.cash_log.at(-1).account_id === made.id && Cash.save(d, d.cash.map(c => ({ ...c, name: c.id === made.id ? "Rainy day" : c.name }))) === undefined && made.name === "Rainy day");
  const plain = Cash.open(d, { name: "Plain" });
  ok("without a role it is `other`, without a currency EUR, without a balance 0", plain.role === "other" && plain.currency === "EUR" && plain.amount === 0);
  const amounts = (...values) => values.map(amount => Cash.open(example(), { name: "a", amount }).amount);
  ok("a balance is a number, text which reads as one too, below 0 too, in cents; an empty one is 0",
    JSON.stringify(amounts(12.5, "12.5", " 7 ", -40.005, -3, 0, "", null, undefined, 0.1 + 0.2, 1e12 + 0.004)) === JSON.stringify([12.5, 12.5, 7, -40.01, -3, 0, 0, 0, 0, 0.3, 1e12]));
  const ids2 = new Set();
  const many = example();
  for(let i = 0; i < 200; i++) ids2.add(Cash.open(many, { name: `n${i}` }).id);
  ok("every account made has an id of its own", ids2.size === 200 && new Set(many.cash.map(c => c.id)).size === many.cash.length);

  const open = (fields) => refusal(x => Cash.open(x, { name: "Fine", ...fields }));
  ok("a name which is not a text, or is empty once its spaces are cut, is refused: a number is no name", ["", "   ", "\t\n", null, undefined, 5, 0, {}, [], true]
    .every(name => refusal(x => Cash.open(x, { name })) === "warn_name_required") && refusal(x => Cash.open(x, {})) === "warn_name_required");
  ok("a role which is none of the roles is refused", ["toys", "", null, "Home", 5, {}, "__proto__"].every(role => open({ role }) === "err_value_choice"));
  ok("so is a currency the wallet does not have, and one with no rate", ["XYZ", "", null, "eur", 5, "__proto__", "GBP"].every(currency => open({ currency }) === "err_value_choice"));
  ok("a balance which is no number is refused, and so is one which is too large to be counted", ["x", NaN, Infinity, -Infinity, {}, [], true, "1,5", "1e999", 1e308]
    .every(amount => open({ amount }) === "err_value_number"));
  ok("the refusals name the field, in the language of the wallet", (() => {
    const x = example();
    x.settings.language = "pl";
    const named = (fields) => { try { Cash.open(x, fields); } catch(e) { return e.vars?.field; } return null; };
    return named({ name: "a", role: "x" }) === Texts.tr(x, "col_role") && named({ name: "a", currency: "XYZ" }) === Texts.tr(x, "col_currency")
      && named({ name: "a", amount: "x" }) === Texts.tr(x, "col_amount");
  })());
  ok("a refusal leaves the wallet as it was, the log and the list of accounts too", ["", "x"].every(bad => (() => {
    const x = example(), was = JSON.stringify(x);
    try { Cash.open(x, bad === "" ? { name: "" } : { name: "ok", amount: bad }); } catch(e) { return e instanceof Rules.RuleError && JSON.stringify(x) === was; }
    return false;
  })()));
  ok("a currency which was added to the wallet is one an account may be opened in", (() => {
    const x = example();
    Rates.add(x, "chf", 0.95);
    return Cash.open(x, { name: "Swiss", currency: "CHF", amount: 5 }).currency === "CHF" && opens(x);
  })());
}

done();
