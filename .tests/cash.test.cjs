// .tests/cash.test.cjs
//
// Cash accounts and their movements: the save of the table (Cash.save), a new account (Cash.open), the movement of
// the form (Cash.record), every balance moves by what its log says, and an account with a movement keeps its currency.
//
// In detail, what it holds: The cash accounts: the save of the table, a new account (its place, its id, its balance in
// cents and no entry in the log, its refusals), a movement of the form, every balance moving by what its log says, an
// account with a movement keeping its currency, an account closed (every refusal, the table's ticked rows, the wallet
// which is the one which never had it for each role, the plan and the pot without it, 400 random wallets against a count
// of its own), a table which names an account twice (refused whole, on 500 random tables against a count of its own), an account and the plan
// of investing (a new account is outside it, one in it which closes takes its share with it).
// An account and the plan of investing: a new account is outside it, closing an account of it brings the targets of the rest back to 100.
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
  ok("every movement made here is money from outside the wallet: a movement, a deposit and a correction of the table's balance have own true",
    (() => { const e = example(); Cash.add(e, id, 5, "x"); Cash.record(e, { accountId: id, amount: -2 }); Cash.save(e, rows(e, { [id]: { amount: 99 } }), "fix"); return e.cash_log.length === 3 && e.cash_log.every(l => l.own === true); })());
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

// ---------------------------------------------------------------- closing an account
{
  const rows = (d, change = {}) => d.cash.map(c => ({ ...c, ...(change[c.id] || {}) }));
  /** The example with a spare account of a role, which took 40 in and gave 40 out: a balance of 0 and two movements in the log. */
  const spare = (role = "other") => {
    const d = example();
    const made = Cash.open(d, { name: "Spare", role, currency: "USD", amount: 0 });
    Cash.add(d, made.id, 40, "in", "2026-11-01");
    Cash.add(d, made.id, -40, "out", "2026-11-02");
    return { d, id: made.id };
  };
  {
    const { d, id } = spare();
    Cash.add(d, "emergency", 5, "kept", "2026-11-03");
    ok("the account which holds 0 is closed with its movements, the others and their movements stay",
      (Cash.close(d, id), d.cash.map(c => c.id).join() === "emergency,prepay,home" && d.cash_log.length === 1 && d.cash_log[0].note === "kept" && opens(d)), JSON.stringify(d.cash_log));
  }
  {
    const x = example(), y = example();
    Cash.account(x, "prepay").amount = 0.004;
    Cash.close(x, "prepay");
    Cash.account(y, "prepay").amount = -0.006;
    ok("a balance which is 0 in cents counts as 0, one which is not does not", x.cash.length === 2 && refusal(d => { Cash.account(d, "prepay").amount = 0.006; Cash.close(d, "prepay"); }) === "data changed"
      && refusal(() => y.cash.length && Cash.close(y, "prepay"), () => y) === "err_account_balance");
  }
  ok("an account which is none is refused", refusal(d => Cash.close(d, "nope")) === "err_value_choice"
    && refusal(d => Cash.close(d, undefined)) === "err_value_choice");
  ok("an account which holds money is refused, whatever its sign, and the wallet stays as it was", refusal(d => Cash.close(d, "emergency")) === "err_account_balance"
    && refusal(d => { Cash.account(d, "home").amount = -3; Cash.close(d, "home"); }) === "data changed");
  {
    let said = null;
    try { Cash.close(example(), "emergency"); } catch(e) { said = e.vars; }
    ok("and the refusal names the account and its balance, in the account's currency", said?.name === "Emergency fund" && said.balance === Texts.amount(example(), 800, "EUR"), JSON.stringify(said));
    ok("its text says to bring the balance to 0 first, in every language", ["en", "pl", "pt"].every(l => /0/.test(core.I18N.t(l, "err_account_balance", { name: "A", balance: "5" }))));
  }
  {
    const { d, id } = spare();
    Cash.save(d, rows(d, { [id]: { delete: true, role: "toys", name: 5 }, emergency: { amount: 810 } }), "fix", "2026-11-27");
    ok("a table with a ticked account closes it and saves the other rows; the ticked row is read no further, a role which is none in it is no matter",
      d.cash.map(c => c.id).join() === "emergency,prepay,home" && Cash.account(d, "emergency").amount === 810
      && d.cash_log.length === 1 && d.cash_log[0].amount === 10 && d.cash_log[0].note === "fix" && opens(d), JSON.stringify(d.cash_log));
  }
  {
    const { d, id } = spare();
    d.cash.unshift(d.cash.pop()); // the account to close stands first
    Cash.save(d, rows(d, { [id]: { delete: true }, emergency: { amount: 820 } }), "fix", "2026-11-27");
    ok("a ticked account which stands before others does not stop the rows after it from being saved",
      d.cash.map(c => c.id).join() === "emergency,prepay,home" && Cash.account(d, "emergency").amount === 820 && opens(d));
  }
  ok("a ticked account which holds money refuses the whole table: the other rows are not saved either",
    refusal(d => Cash.save(d, rows(d, { emergency: { delete: true }, home: { amount: 1 } }))) === "err_account_balance");
  ok("a ticked account which is none refuses it, and so does a bad row beside a good ticked one",
    refusal(d => Cash.save(d, [{ id: "nope", delete: true }])) === "err_value_choice"
    && refusal(d => { const s = spare("other"); d.cash = s.d.cash; d.cash_log = s.d.cash_log; Cash.save(d, rows(d, { [s.id]: { delete: true }, home: { role: "toys" } })); }) === "data changed");
  ok("the balance a ticked row says does not count: the wallet's does", refusal(d => Cash.save(d, rows(d, { emergency: { delete: true, amount: 0 } }))) === "err_account_balance");
  // what a wallet which closed an account is: the one which never had it, the roles one by one
  for(const role of Cash.ROLES) {
    const { d, id } = spare(role);
    Cash.close(d, id);
    ok(`a spare account of the role ${role} closed leaves the wallet as it was before it was opened, to the letter`, JSON.stringify(d) === JSON.stringify(example()));
  }
  for(const account of ["emergency", "prepay", "home"]) {
    const closed = example(), never = example();
    Cash.save(closed, rows(closed, { [account]: { amount: 0 } }), "to zero", "2026-11-27");
    Cash.close(closed, account);
    never.cash = never.cash.filter(c => c.id !== account);
    ok(`the ${account} account brought to 0 and closed is the wallet which never had it: the file, what each role holds, the plan, the pot and the hints`,
      JSON.stringify(closed) === JSON.stringify(never) && JSON.stringify(core.Valuation.cashByRole(closed)) === JSON.stringify(core.Valuation.cashByRole(never))
      && JSON.stringify(Plan.contribution(closed, 700)) === JSON.stringify(Plan.contribution(never, 700)) && opens(closed));
  }
  {
    const d = example();
    Cash.save(d, rows(d, { emergency: { amount: 0 }, prepay: { amount: 0 } }));
    Cash.close(d, "emergency"); Cash.close(d, "prepay");
    const lines = Plan.contribution(d, 1500).lines.filter(l => l.kind === "cash");
    ok("what asks for the account of a role finds none: the plan has its line without an account, there is no prepayment pot, and a prepayment from it is refused",
      lines.length >= 1 && lines.every(l => l.account_id === null) && Mortgage.prepaymentPot(d) === null
      && refusal(x => { Cash.save(x, rows(x, { prepay: { amount: 0 } })); Cash.close(x, "prepay"); Mortgage.bookPrepayment(x, { amount: 1000, mode: "reduce_term", fromPot: true }); }) === "data changed"
      && Cash.account(d, "emergency") === null && Cash.account(d, "home").id === "home");
  }
  // 400 wallets of accounts of any role and currency, each money in and out counted in a model of its own; the accounts which hold 0 are closed one way or the other
  {
    let n = 11;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const wrong = [], seen = { closed: 0, refused: 0, byTable: 0, roles: new Set() };
    for(let i = 0; i < 400; i++) {
      const d = example();
      d.cash = []; d.cash_log = [];
      const model = new Map(); // id → { role, currency, amount, entries }
      for(let k = 1 + Math.floor(rnd() * 5); k > 0; k--) {
        const made = Cash.open(d, { name: `A${k}`, role: pick(Cash.ROLES), currency: pick(["EUR", "USD", "PLN"]), amount: pick([0, 0, 25, -10]) });
        model.set(made.id, { role: made.role, currency: made.currency, amount: made.amount, entries: 0 });
        for(let m = Math.floor(rnd() * 4); m > 0; m--) {
          const moved = Math.round(rnd() * 80 - 30);
          if(!moved) continue;
          Cash.add(d, made.id, moved, "m", "2026-11-0" + (1 + Math.floor(rnd() * 8)));
          model.get(made.id).amount = Math.round((model.get(made.id).amount + moved) * 100) / 100;
          model.get(made.id).entries++;
        }
        const left = model.get(made.id);
        if(left.amount !== 0 && rnd() < 0.6) { Cash.add(d, made.id, -left.amount, "to 0", "2026-11-09"); left.entries++; left.amount = 0; }
      }
      const byTable = rnd() < 0.5;
      const ids = [...model.keys()].filter(() => rnd() < 0.6);
      const empty = ids.filter(id => model.get(id).amount === 0);
      const held = ids.filter(id => model.get(id).amount !== 0);
      // an attempt at one which holds money is refused and changes nothing, the table's with every ticked row among them; then those which hold none go
      if(held.length) {
        const x = structuredClone(d), before = JSON.stringify(x);
        let key = null;
        try { if(byTable) Cash.save(x, x.cash.map(c => ({ ...c, delete: ids.includes(c.id) }))); else Cash.close(x, held[0]); }
        catch(e) { key = e.key; }
        if(key !== "err_account_balance" || JSON.stringify(x) !== before) wrong.push(`${i}: a refusal ${key} or a change`);
        seen.refused++;
      }
      if(byTable) { Cash.save(d, d.cash.map(c => ({ ...c, delete: empty.includes(c.id) }))); seen.byTable++; }
      else for(const id of empty) Cash.close(d, id);
      seen.closed += empty.length;
      const left = [...model.entries()].filter(([id]) => !empty.includes(id));
      const byRole = {};
      for(const [, a] of left) { byRole[a.role] = (byRole[a.role] || 0) + a.amount / (a.currency === "EUR" ? 1 : d.settings.fx[a.currency]); seen.roles.add(a.role); }
      const got = core.Valuation.cashByRole(d);
      const mine = Math.abs(Cash.ROLES.reduce((s, r) => s + Math.abs((got[r] || 0) - (byRole[r] || 0)), 0));
      if(d.cash.map(c => c.id).join() !== left.map(([id]) => id).join() || mine > 1e-6) wrong.push(`${i}: the accounts or what the roles hold`);
      if(d.cash_log.length !== left.reduce((s, [, a]) => s + a.entries, 0) || d.cash_log.some(l => empty.includes(l.account_id) || !d.cash.some(c => c.id === l.account_id))) wrong.push(`${i}: the log`);
      if(!opens(d)) wrong.push(`${i}: it does not open`);
    }
    ok("on 400 random wallets the accounts which hold 0 are closed, by the table or by id, with their movements and nothing else, what each role holds is what my own count says, a refusal changes nothing and the wallet opens",
      !wrong.length && seen.closed > 300 && seen.refused > 100 && seen.byTable > 100 && seen.roles.size === 4, JSON.stringify([seen.closed, seen.refused, seen.byTable, [...seen.roles]]) + wrong.slice(0, 3).join(" | "));
  }
}

// ---------------------------------------------------------------- a table which names an account twice
{
  const rows = (d, change = {}) => d.cash.map(c => ({ ...c, ...(change[c.id] || {}) }));
  /** The example with a spare account which holds 0 and has two movements in the log, and the rows of its table. */
  const spare = () => {
    const d = example();
    const made = Cash.open(d, { name: "Spare", role: "other", currency: "USD", amount: 0 });
    Cash.add(d, made.id, 40, "in", "2026-11-01");
    Cash.add(d, made.id, -40, "out", "2026-11-02");
    return { d, id: made.id };
  };
  const twice = (extra, change = {}) => (x) => {
    const id = x.cash.at(-1).id;
    Cash.save(x, [...rows(x, { [id]: change }), ...extra(id)]);
  };
  ok("two rows which close the same account are refused, and the wallet keeps every account, the last one too",
    refusal(twice(id => [{ id, delete: true }], { delete: true }), () => spare().d) === "err_account_twice");
  {
    const { d, id } = spare();
    const before = JSON.stringify(d);
    let key = null;
    try { Cash.save(d, [...rows(d, { [id]: { delete: true } }), { id, delete: true }]); } catch(e) { key = e.key; }
    ok("whatever it was, nothing was taken: the accounts, the log and the rest of the wallet are as they were", key === "err_account_twice" && JSON.stringify(d) === before && d.cash.length === 4 && d.cash_log.length === 2);
  }
  ok("a row which closes an account and a row which changes its balance are refused as two things said of one account, not as a balance",
    refusal(twice(id => [{ id, name: "Spare", role: "other", currency: "USD", amount: 5 }], { delete: true }), () => spare().d) === "err_account_twice");
  ok("so is a row which closes it after a row which changes it, and one before",
    refusal(x => { const id = x.cash.at(-1).id; Cash.save(x, [...rows(x, { [id]: { amount: 5 } }), { id, delete: true }]); }, () => spare().d) === "err_account_twice"
    && refusal(x => { const id = x.cash.at(-1).id; Cash.save(x, [{ id, delete: true }, ...rows(x, { [id]: { amount: 5 } })]); }, () => spare().d) === "err_account_twice");
  ok("and two rows which only change it: the table says two things of one account, whichever comes last",
    refusal(twice(id => [{ id, name: "Spare", role: "other", currency: "USD", amount: 7 }], { amount: 5 }), () => spare().d) === "err_account_twice");
  {
    let said = null;
    try { Cash.save(example(), [...rows(example()), { id: "home", name: "x", role: "home", currency: "EUR", amount: 1 }]); } catch(e) { said = e.vars; }
    ok("the refusal names the account, and the text is in every language", said?.name === "Home fund (furniture, repairs)"
      && ["en", "pl", "pt"].every(l => core.I18N.t(l, "err_account_twice", { name: "Spare" }).includes("Spare")), JSON.stringify(said));
  }
  ok("a table which names each account once is saved as it was: the rows in any order", (() => {
    const { d, id } = spare();
    Cash.save(d, rows(d, { [id]: { delete: true } }).reverse());
    return d.cash.length === 3 && d.cash_log.length === 0 && opens(d);
  })());
  // 500 tables of any rows, some naming an account twice: refused exactly then (or for the money in a ticked account), whole, by my own count
  {
    let n = 21;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const wrong = [], seen = { twice: 0, balance: 0, saved: 0, closed: 0 };
    for(let i = 0; i < 500; i++) {
      const d = example();
      d.cash = []; d.cash_log = [];
      for(let k = 1 + Math.floor(rnd() * 4); k > 0; k--) {
        const made = Cash.open(d, { name: `A${k}`, role: pick(Cash.ROLES), currency: pick(["EUR", "USD"]), amount: pick([0, 0, 30]) });
        if(rnd() < 0.5) { Cash.add(d, made.id, 10, "x", "2026-11-01"); Cash.add(d, made.id, -10, "y", "2026-11-02"); }
      }
      const table = d.cash.flatMap(c => Array.from({ length: rnd() < 0.3 ? 2 : 1 }, () => rnd() < 0.35 ? { id: c.id, delete: true } : { ...c, amount: rnd() < 0.4 ? Number(c.amount) + 5 : c.amount }));
      const names = table.map(r => r.id);
      const doubled = names.some((id, k) => names.indexOf(id) !== k);
      const money = table.some(r => r.delete && Number(d.cash.find(c => c.id === r.id).amount) !== 0);
      const before = JSON.stringify(d);
      let key = null;
      try { Cash.save(d, table); } catch(e) { key = e.key; }
      const want = doubled ? "err_account_twice" : money ? "err_account_balance" : null;
      if(key !== want) wrong.push(`${i}: ${key} for ${want}`);
      else if(want) { if(JSON.stringify(d) !== before) wrong.push(`${i}: a refusal changed the wallet`); seen[doubled ? "twice" : "balance"]++; }
      else {
        const gone = new Set(table.filter(r => r.delete).map(r => r.id));
        const left = JSON.parse(before).cash.filter(c => !gone.has(c.id)).map(c => c.id);
        if(d.cash.map(c => c.id).join() !== left.join() || d.cash_log.some(l => gone.has(l.account_id))) wrong.push(`${i}: the accepted table`);
        seen.saved++; seen.closed += gone.size;
      }
      if(!opens(d)) wrong.push(`${i}: does not open`);
    }
    ok("on 500 random tables a table is refused whole exactly when it names an account twice (or ticks one which holds money, said by its own key), by my own count, and what is saved closes the ticked and nothing else",
      !wrong.length && seen.twice > 100 && seen.balance > 20 && seen.saved > 50 && seen.closed > 20, JSON.stringify(seen) + " " + wrong.slice(0, 3).join(" | "));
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
      && JSON.stringify(entry) === JSON.stringify({ date: "2026-11-20", account_id: "emergency", amount: 25.5, note: "gift", own: true })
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
          else if(i % 4 === 2) Plan.apply(y, { lines: [{ kind: "cash", account_id: id, base: Math.abs(x) }] });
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
    && d.cash.slice(0, held).every((c, i) => c.id === ids[i]) && Object.keys(made).join() === "id,name,role,currency,amount,in_plan,target_pct");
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

// ---------------------------------------------------------------- accounts of a wallet in zloty or dollars
{
  const { Start, Valuation } = core;
  const nbsp = " ";
  // by hand: 1 EUR = 4.8 PLN = 1.2 USD, so 1 USD = 4 PLN
  const counted = (base, language = "en") => {
    const d = Start.fresh(language, ["equities"], base);
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    return d;
  };
  ok("an account opened with no currency is in the wallet's base currency: zloty, dollars or euros", ["PLN", "USD", "EUR"].every(base => {
    const d = counted(base);
    const made = Cash.open(d, { name: "A", amount: 10 });
    return made.currency === base && d.cash[0].currency === base && opens(d);
  }));
  ok("an account in another currency still has it, and is counted in the base currency: 10 EUR are 48 PLN, 12 USD are 48 PLN, 48 PLN stay 48 exactly", (() => {
    const d = counted("PLN");
    Cash.open(d, { name: "E", currency: "EUR", amount: 10 });
    Cash.open(d, { name: "U", currency: "USD", amount: 12 });
    Cash.open(d, { name: "Z", amount: 48 });
    const total = Valuation.summary(d).cash_total;
    return d.cash.map(c => c.currency).join() === "EUR,USD,PLN" && Math.abs(total - 144) < 1e-9 && opens(d);
  })());
  ok("an amount is written with the base currency's sign, another currency by its code: in zloty 5.00 zł and 5.00 EUR, in dollars $5.00 and 5.00 PLN", (() => {
    const z = counted("PLN"), u = counted("USD");
    return Texts.amount(z, 5) === `5.00${nbsp}zł` && Texts.amount(z, 5, "PLN") === `5.00${nbsp}zł` && Texts.amount(z, 5, "EUR") === "5.00 EUR"
      && Texts.amount(u, 5) === "$5.00" && Texts.amount(u, 5, "PLN") === "5.00 PLN" && Texts.amount(counted("EUR"), 5, "EUR") === "€5.00";
  })());
  ok("in the other languages too: the zloty 5,00 zł, the dollar 5,00 USD, the euro 5,00 €", ["pl", "pt"].every(l =>
    Texts.amount(counted("PLN", l), 5) === `5,00${nbsp}zł` && Texts.amount(counted("USD", l), 5) === `5,00${nbsp}USD` && Texts.amount(counted("EUR", l), 5) === `5,00${nbsp}€`));
  ok("the refusal to close an account names its balance in the account's own currency: 800.00 EUR in a wallet in zloty, 1,000.00 zł for an account in zloty", (() => {
    const d = counted("PLN");
    const e = Cash.open(d, { name: "E", currency: "EUR", amount: 800 }), z = Cash.open(d, { name: "Z", amount: 1000 });
    const balance = (id) => { try { Cash.close(d, id); } catch(err) { return err.vars.balance; } return null; };
    return balance(e.id) === "800.00 EUR" && balance(z.id) === `1,000.00${nbsp}zł`;
  })());
  ok("a movement on an account is in the account's currency, whatever the base: 100 USD into an account of a wallet in zloty are worth 400 PLN more", (() => {
    const d = counted("PLN");
    const a = Cash.open(d, { name: "U", currency: "USD", amount: 0 });
    const before = Valuation.summary(d).cash_total;
    Cash.record(d, { accountId: a.id, amount: 100 });
    return Math.abs(Valuation.summary(d).cash_total - before - 400) < 1e-9 && d.cash_log.at(-1).amount === 100 && Number(d.cash[0].amount) === 100;
  })());
}

// ---------------------------------------------------------------- an account and the plan of investing
{
  const { Settings, Valuation } = core;
  /** The example with the targets of the three categories given (null: outside the plan), and the accounts of `plan` in the plan with their targets (`{ id: target }`); the balances of these and of `spare` are brought to 0. */
  const planned = (categories, plan = {}, spare = []) => {
    const d = example();
    for(const id of spare) Cash.save(d, d.cash.map(c => ({ ...c, amount: c.id === id ? 0 : c.amount })), "to zero", "2026-11-27");
    ["equities", "metals", "bonds"].forEach((c, i) => { d.categories[c].target_pct = categories[i]; d.categories[c].in_plan = categories[i] !== null; if(categories[i] === null) d.categories[c].target_pct = 0; });
    for(const [id, target] of Object.entries(plan)) {
      const a = d.cash.find(c => c.id === id);
      Cash.save(d, d.cash.map(c => ({ ...c, amount: c.id === id ? 0 : c.amount })), "to zero", "2026-11-27");
      Object.assign(a, { in_plan: true, target_pct: target });
    }
    return d;
  };
  const targets = (d) => Settings.planItems(d).filter(i => i.in_plan).map(i => `${i.id}:${i.target_pct}`).join();
  const whole = (d) => Settings.planItems(d).filter(i => i.in_plan).reduce((a, i) => a + i.target_pct, 0);

  ok("a new account is outside the plan of investing, with a target of 0, whatever its role, and the plan does not list it", ["emergency", "prepay", "home", "other"].every(role => {
    const d = example();
    const made = Cash.open(d, { name: "New", role, amount: 5 });
    return made.in_plan === false && made.target_pct === 0 && opens(d) && !Valuation.planRows(d).some(r => r.id === made.id)
      && Settings.planItems(d).find(i => i.id === made.id).in_plan === false;
  }));
  ok("an account in the plan which is closed takes its share with it: the targets of the rest are brought back to 100, in whole percents, in proportion (50, 30 and 0 with the 20 of the account go to 63, 37 and 0)", (() => {
    const d = planned([50, 30, 0], { home: 20 });
    const before = targets(d);
    Cash.close(d, "home");
    return before === "equities:50,metals:30,bonds:0,home:20" && targets(d) === "equities:63,metals:37,bonds:0" && whole(d) === 100 && opens(d) && !d.cash.some(c => c.id === "home");
  })());
  ok("so does a table whose ticked row closes it, and two accounts closed by one table are levelled once, after both: 40, 30 and 0 with 20 and 10 go to 57, 43 and 0", (() => {
    const one = planned([50, 30, 0], { home: 20 }), two = planned([40, 30, 0], { home: 20, prepay: 10 });
    const rows = (d, gone) => d.cash.map(c => ({ ...c, delete: gone.includes(c.id) }));
    Cash.save(one, rows(one, ["home"]), "x", "2026-11-27");
    Cash.save(two, rows(two, ["home", "prepay"]), "x", "2026-11-27");
    return targets(one) === "equities:63,metals:37,bonds:0" && targets(two) === "equities:57,metals:43,bonds:0" && opens(two);
  })());
  ok("where the rest of the plan has no target the plan is divided equally, and where nothing else is in the plan, it is left empty", (() => {
    const a = planned([0, 0, 0], { home: 100 }), b = planned([null, null, null], { home: 100 });
    Cash.close(a, "home");
    Cash.close(b, "home");
    return targets(a) === "equities:34,metals:33,bonds:33" && targets(b) === "" && opens(a) && opens(b);
  })());
  ok("an account with no target in the plan, or outside it, takes nothing with it: the targets of the rest stay as they are, a plan which does not add up to 100 too", (() => {
    const a = planned([75, 15, 5], { home: 0 }), b = planned([75, 15, 5], {}, ["home"]), c = planned([50, 30, 20], {}, ["prepay"]);
    Cash.close(a, "home");
    Cash.close(b, "home");
    Cash.close(c, "prepay");
    return targets(a) === "equities:75,metals:15,bonds:5" && targets(b) === "equities:75,metals:15,bonds:5" && targets(c) === "equities:50,metals:30,bonds:20";
  })());
  ok("an account which cannot be closed is refused as it was, and the plan stays as it was: the targets are not levelled", (() => {
    const d = planned([50, 30, 0], { home: 20 });
    d.cash.find(c => c.id === "home").amount = 3;
    return refusal(e => Cash.close(e, "home"), () => d) === "err_account_balance" && targets(d) === "equities:50,metals:30,bonds:0,home:20"
      && refusal(e => Cash.save(e, e.cash.map(c => ({ ...c, delete: c.id === "home" }))), () => d) === "err_account_balance";
  })());
  ok("the money of the accounts left is what it was: the closing of an account of the plan changes no balance, and the net worth is what the accounts and the rest hold", (() => {
    const d = planned([50, 30, 0], { home: 20 });
    const before = Valuation.summary(d);
    Cash.close(d, "home");
    const after = Valuation.summary(d);
    return after.investments === before.investments && after.net_worth === before.net_worth && after.cash_total === before.cash_total;
  })());
}

// ---------------------------------------------------------------- the account a movement may be put on
{
  const bare = () => { const e = example(); e.parts = ["cash"]; return e; };
  const d = example();
  ok("the account of an id which a movement may be put on is given as the table holds it", Cash.bookable(d, "emergency") === d.cash.find(c => c.id === "emergency"));
  ok("an account which is not there is refused as a choice outside the accounts, and the data is as it was", refusal(e => Cash.bookable(e, "nope")) === "err_value_choice");
  const cannot = refusal(e => Cash.add(e, "emergency", 1), bare);
  ok("an account whose part the project does not keep is refused with the very refusal a movement on it makes, and the data is as it was", cannot !== null && cannot !== "data changed" && refusal(e => Cash.bookable(e, "emergency"), bare) === cannot);
  ok("it changes nothing where it does not refuse: the balance and the log are the same", (() => { const e = example(), before = JSON.stringify(e); Cash.bookable(e, "home"); return JSON.stringify(e) === before; })());
}

done();
