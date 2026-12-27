// .tests/parts.test.cjs
//
// The parts a project keeps (scripts/core/wallet/parts.js): the known parts (the cash accounts, the emergency fund, the loan), the
// list a wallet keeps, the one table of the parts an account's role needs, what a part holds, the changes of the list (add, remove,
// keep), the refusal of a part which holds something and of one the app does not know, the home and the loan given back to what a
// new wallet has, the entries which refuse to put something into a part the project does not keep (an account of a role which
// needs one, a target of the emergency fund), the emergency fund's numbers and its rule of the advice and the plan, a known
// category brought in by the plus, and the XTB import which brings the cash accounts in.
//
// In detail, what it holds: The known parts and their texts in every language, the list a wallet keeps (in the app's order,
// all for a wallet which names none), the table of roles held to `Cash.ROLES` and written out by hand, what a part holds by hand
// (each place of the file: an account of each role, its movements, the target, the expenses, the home and the loan, and what is
// nothing), `need`, `needRole`, `chosen`, `add`, `remove` and `keep` from every list to every other with the wallet compared
// whole before and after each refusal, the loan which leaves and gives the home and the loan back to what a new wallet has,
// each entry (`Cash.open`, `save` with a changed role, `add`, `record`) for each role and each list of parts, `Cash.roles` (with a
// part too: the roles of a part's tab, written out by hand), the emergency fund without the accounts and the accounts without the
// emergency fund, `Settings.save` of a target, the numbers of the emergency fund and the rule (with the note of a fund with no
// target) and the plan which ask the part, a known category brought in with a target of 0 which leaves the others' targets as they
// are, and the XTB import which brings in `cash`.
// Run: tonka test fortress_wallet   (or: node .tests/parts.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { xtbSheets } = require("./export.cjs");

const core = loadCore();
const { Advice, Buckets, Cash, Categories, I18N, Mortgage, Parts, Plan, Rules, Settings, Start, Texts, Valuation, WalletFile, Xtb } = core;
const { ok, done, helpers } = require("./check.cjs");
const { example, opens } = helpers(core);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const text = (d) => JSON.stringify(d);
const LANGUAGES = Object.keys(I18N.languages());
const IDS = [...Categories.ids];
const PARTS = [...Parts.ids];
const LISTS = [0, 1, 2, 3, 4, 5, 6, 7].map(mask => PARTS.filter((id, i) => mask >> i & 1)); // every list of parts, in the app's order
// The table of the roles of an account, written out by hand: the parts the project must keep for an account of a role to be in it, in the app's order.
const NEEDS = { emergency: ["emergency"], prepay: ["cash", "loan"], home: ["cash", "loan"], other: ["cash"] };
const ROLE_LIST = Object.keys(NEEDS);

/** The refusal of `fn`: its key and variables, "none" when it did not refuse, "not a rule" for any other error. */
const refused = (fn) => {
  try { fn(); return "none"; }
  catch(e) { return e instanceof Rules.RuleError ? { key: e.key, vars: e.vars } : "not a rule"; }
};
/** The refusal of `fn` on `d`, and whether the wallet was left as it was. */
const refusedKeeping = (d, fn) => {
  const before = text(d);
  const r = refused(() => fn(d));
  return { r, kept: text(d) === before };
};
/** A new wallet which keeps the parts of `list`. */
const wallet = (list = PARTS, language = "en") => Start.fresh(language, IDS, "EUR", list);

/** An account of a role, and a movement on one, as a file would hold them. */
const account = (id, role) => ({ id, name: id.toUpperCase(), role, currency: "EUR", amount: 0 });
const movement = (accountId) => ({ id: `m-${accountId}`, date: "2026-01-02", account_id: accountId, amount: 1, note: "" });
/**
 * Each thing which makes parts hold something, made by hand into a wallet which keeps all three: [name, the places it makes each
 * part hold, make]. An account belongs to every part its role needs, and so do its movements; one of an account which is not there
 * is the cash accounts'.
 */
const THINGS = [
  ["an account", { cash: ["cash"] }, d => d.cash.push(account("a", "other"))],
  ["an account of the emergency fund", { emergency: ["cash"] }, d => d.cash.push(account("a", "emergency"))],
  ["an account of the prepayment pot", { cash: ["cash"], loan: ["cash"] }, d => d.cash.push(account("a", "prepay"))],
  ["an account of the home fund", { cash: ["cash"], loan: ["cash"] }, d => d.cash.push(account("a", "home"))],
  ["a cash movement of an account which is not there", { cash: ["cash_log"] }, d => d.cash_log.push(movement("a"))],
  ["a movement of an account", { cash: ["cash", "cash_log"] }, d => { d.cash.push(account("a", "other")); d.cash_log.push(movement("a")); }],
  ["a movement of an account of the emergency fund", { emergency: ["cash", "cash_log"] },
    d => { d.cash.push(account("a", "emergency")); d.cash_log.push(movement("a")); }],
  ["a movement of an account of the prepayment pot", { cash: ["cash", "cash_log"], loan: ["cash", "cash_log"] },
    d => { d.cash.push(account("a", "prepay")); d.cash_log.push(movement("a")); }],
  ["a target of the emergency fund", { emergency: ["settings.emergency_target"] }, d => { d.settings.emergency_target = 1; }],
  ["monthly expenses", { emergency: ["settings.monthly_expenses"] }, d => { d.settings.monthly_expenses = 1; }],
  ["a price of the home", { loan: ["house.purchase_price"] }, d => { d.house.purchase_price = 1; }],
  ["a value of the home", { loan: ["house.value"] }, d => { d.house.value = 1; }],
  ["a deposit paid", { loan: ["house.deposit_paid"] }, d => { d.house.deposit_paid = 1; }],
  ["an amount of the loan", { loan: ["mortgage.amount"] }, d => { d.mortgage.amount = 1; }],
  ["a payment of the contract", { loan: ["mortgage.bank_payment"] }, d => { d.mortgage.bank_payment = 1; }],
  ["an event of the loan", { loan: ["mortgage.events"] }, d => d.mortgage.events.push({ id: "e", date: "2027-01-01", type: "payment", amount: 1 })],
];
/** Each thing paired with each part it makes hold something: [name, part, place of it in that part, make]. */
const HELD = THINGS.flatMap(([name, holders, make]) => Object.entries(holders).map(([part, places]) => [name, part, places, make]));
/** A new wallet of all three parts which holds that one thing. */
const holding = (name) => { const d = wallet(); THINGS.find(t => t[0] === name)[2](d); return d; };

// ---------------------------------------------------------------- the known parts
{
  ok("the known parts are the cash accounts, the emergency fund and the loan, in the app's order", same(PARTS, ["cash", "emergency", "loan"]) && Object.isFrozen(Parts.ids));
  ok("a project begun in the page keeps the cash accounts and the emergency fund and not the loan at first, and the list is frozen; a wallet made without a list keeps all three",
    same(Parts.usual, ["cash", "emergency"]) && Object.isFrozen(Parts.usual) && same(Start.fresh("en", IDS).parts, PARTS) && Parts.usual.every(id => PARTS.includes(id))
    && same(Start.fresh("en", [], "EUR", Parts.usual).parts, ["cash", "emergency"]) && opens(Start.fresh("en", [], "EUR", Parts.usual)));
  ok("each part has the title of its tab for a name and a sentence of its own, in every language, no one the key itself",
    PARTS.every(id => LANGUAGES.every(l => [Parts.nameKey(id), Parts.helpKey(id)].every(key => I18N.t(l, key) !== key && I18N.t(l, key).length > 3)))
    && Parts.nameKey("cash") === "tab_cash" && Parts.nameKey("emergency") === "tab_emergency" && Parts.nameKey("loan") === "tab_mortgage");
  ok("the emergency fund's tab has the text of the role of its accounts, in every language: Emergency fund, Poduszka finansowa, Fundo de emergência",
    LANGUAGES.every(l => I18N.t(l, "tab_emergency") === I18N.t(l, "role_emergency")) && I18N.t("en", "tab_emergency") === "Emergency fund"
    && I18N.t("pl", "tab_emergency") === "Poduszka finansowa" && I18N.t("pt", "tab_emergency") === "Fundo de emergência");
  ok("a part the app does not know has no name and no sentence, whatever it is called", ["garden", "", "toString", "__proto__", "constructor", null, undefined, 5].every(id =>
    Parts.nameKey(id) === null && Parts.helpKey(id) === null));
}

// ---------------------------------------------------------------- the list a wallet keeps
{
  const d = wallet();
  ok("a wallet which names no parts keeps all, whatever else it holds", same(Parts.list({}), PARTS) && same(Parts.list({ parts: undefined }), PARTS)
    && same(Parts.list({ parts: "cash" }), PARTS) && PARTS.every(id => Parts.kept({}, id)));
  ok("the list is in the app's order, whatever the order of the wallet's own, and an id the app does not know is not in it",
    same(Parts.list({ parts: ["loan", "emergency", "cash"] }), PARTS) && same(Parts.list({ parts: ["loan", "cash"] }), ["cash", "loan"])
    && same(Parts.list({ parts: ["loan", "garden"] }), ["loan"]) && same(Parts.list({ parts: [] }), []));
  ok("a part is kept when it is in the list, and only a known one", LISTS.every(list => PARTS.every(id => Parts.kept({ parts: list }, id) === list.includes(id)))
    && !Parts.kept(d, "garden") && !Parts.kept(d, "toString") && !Parts.kept(d, undefined));
  ok("a new wallet keeps all three, and the example does", same(Parts.list(d), PARTS) && same(Parts.list(example()), PARTS) && same(example().parts, PARTS));
}

// ---------------------------------------------------------------- what a part holds
{
  const empty = wallet();
  ok("a wallet of nothing holds nothing, in any part, and has no place to name", PARTS.every(id => !Parts.holds(empty, id) && Parts.places(empty, id).length === 0));
  const wrong = [];
  for(const [name, holders, make] of THINGS) {
    const d = wallet();
    make(d);
    for(const part of PARTS) {
      const want = holders[part] ?? [];
      if(Parts.holds(d, part) !== want.length > 0) wrong.push(`${name}: ${part} holds it: ${Parts.holds(d, part)}`);
      if(!same(Parts.places(d, part), want)) wrong.push(`${name}: places of ${part}: ${Parts.places(d, part)}`);
    }
  }
  ok("an account of each role, a movement of one, the target, the monthly expenses, a price, a value or a deposit of the home, an amount of the loan, a payment of the contract and an event each make the parts they belong to hold something and name their place, and nothing of the others",
    !wrong.length, wrong.slice(0, 5).join("\n       "));
  const nothing = [];
  for(const [what, make] of [
    ["a price of 0", d => { d.house.purchase_price = 0; }], ["a price which is the text 0", d => { d.house.purchase_price = "0"; }],
    ["a price which is empty", d => { d.house.purchase_price = ""; }], ["a value of 0", d => { d.house.value = 0; }],
    ["an amount of 0", d => { d.mortgage.amount = 0; }], ["an amount which is null", d => { d.mortgage.amount = null; }],
    ["a payment of the contract which is null", d => { d.mortgage.bank_payment = null; }], ["one which is empty", d => { d.mortgage.bank_payment = ""; }],
    ["a rate", d => { d.mortgage.rate_pct = 4.5; }], ["a term", d => { d.mortgage.term_months = 120; }], ["a deed's day", d => { d.house.deed_date = "2026-01-01"; }],
    ["a first payment's day", d => { d.mortgage.first_payment_date = "2027-01-01"; }], ["a fee for a prepayment", d => { d.mortgage.prepayment_fee_pct = 2; }],
    ["a default mode", d => { d.mortgage.default_mode = "reduce_payment"; }],
    ["an income", d => { d.settings.net_income = 3000; }], ["a share for the prepayment", d => { d.settings.prepay_share_pct = 40; }],
    ["a least prepayment", d => { d.settings.min_prepayment = 500; }], ["a yield of the alternative", d => { d.settings.alt_safe_yield_pct = 3; }],
    ["a drift to alert", d => { d.settings.drift_alert_pp = 5; }], ["the days of a price gone stale", d => { d.settings.stale_days = 30; }],
    ["a target which is the text 0", d => { d.settings.emergency_target = "0"; }], ["expenses which are empty", d => { d.settings.monthly_expenses = ""; }],
    ["a target which is null", d => { d.settings.emergency_target = null; }],
  ]) {
    const d = wallet();
    make(d);
    if(PARTS.some(id => Parts.holds(d, id))) nothing.push(what);
  }
  ok("what is nothing holds nothing: an amount of 0 or none, a payment of the contract left empty, a rate, a term, a day or a fee with no amount of the loan to go with it, and the budget's numbers which have a value of their own (the income, the share, the least prepayment, the yield, the drift, the days)",
    !nothing.length, nothing.join(", "));
  const e = example();
  ok("the example's accounts, its emergency fund and its loan are held, each in its part", PARTS.every(id => Parts.holds(e, id)) && Parts.places(e, "cash").includes("cash")
    && Parts.places(e, "emergency").includes("settings.emergency_target") && Parts.places(e, "loan").includes("mortgage.amount"));
  ok("what holds is read from the wallet as it stands: the same wallet changed to hold nothing holds nothing", (() => {
    const d = holding("an account");
    const before = Parts.holds(d, "cash");
    d.cash.pop();
    return before && !Parts.holds(d, "cash");
  })());
  ok("a file with a role outside the table (which the check of a file refuses) is no reason to throw: the account counts to the cash accounts, and so does its movement, as one with no role does",
    ["garden", undefined, null, "toString", "__proto__"].every(role => {
      const d = wallet();
      d.cash.push({ ...account("a", role), role });
      d.cash_log.push(movement("a"));
      return Parts.holds(d, "cash") && !Parts.holds(d, "emergency") && !Parts.holds(d, "loan") && same(Parts.places(d, "cash"), ["cash", "cash_log"]);
    }));
}

// ---------------------------------------------------------------- need: every entry into a part asks it
{
  ok("an entry into a part which the project does not keep is refused, naming the part by the title of its tab in the wallet's language", LANGUAGES.every(language =>
    PARTS.every(id => {
      const d = wallet(PARTS.filter(p => p !== id), language), { r, kept } = refusedKeeping(d, x => Parts.need(x, id));
      return r.key === "err_part_off" && r.vars.part === I18N.t(language, Parts.nameKey(id)) && kept;
    })));
  ok("and not refused when it does", LISTS.every(list => PARTS.every(id => list.includes(id) ? refused(() => Parts.need(wallet(list), id)) === "none" : true)));
  ok("a part the app does not know is no part to put anything into: it is refused as one the app does not know, whatever it is called", ["garden", "", "toString", null, 5].every(id => {
    const { r, kept } = refusedKeeping(wallet(), d => Parts.need(d, id));
    return r.key === "err_value_choice" && r.vars.field === I18N.t("en", "col_part") && kept;
  }));
  ok("the refusal has a text in every language with the same placeholders, and so have the other refusals of the parts", LANGUAGES.every(l =>
    ["err_part_off", "err_part_holds", "err_part_twice", "col_part"].every(k => I18N.t(l, k) !== k && I18N.t(l, k).length > 6
      && [...I18N.placeholders(I18N.t(l, k))].sort().join() === [...I18N.placeholders(I18N.t("en", k))].sort().join())));
}

// ---------------------------------------------------------------- chosen
{
  ok("a list of parts is given in the app's order whatever its own, and an empty one is allowed", same(Parts.chosen(wallet(), ["loan", "emergency", "cash"]), PARTS)
    && same(Parts.chosen(wallet(), ["loan", "cash"]), ["cash", "loan"]) && same(Parts.chosen(wallet(), []), []) && same(Parts.chosen(wallet(), ["loan"]), ["loan"]));
  const bad = [null, undefined, "cash", 3, {}, { 0: "cash", length: 1 }, true];
  ok("anything but a list is refused as a part the app does not know is, naming the field, and changes nothing", bad.every(x => {
    const { r, kept } = refusedKeeping(wallet(), d => Parts.chosen(d, x));
    return r.key === "err_value_choice" && r.vars.field === I18N.t("en", "col_part") && kept;
  }));
  ok("a part the app does not know, whatever it is called, is refused, with the good ones beside it too", [["garden"], ["Cash"], [""], [null], [5], ["toString"], ["__proto__"],
    ["cash", "garden"], ["garden", "loan"], [["cash"]], [{}]].every(x => {
    const { r, kept } = refusedKeeping(wallet(), d => Parts.chosen(d, x));
    return r.key === "err_value_choice" && kept;
  }));
  ok("a part named twice is refused, naming it, wherever the two stand", PARTS.every(id => [[id, id], [id, ...PARTS.filter(p => p !== id), id]].every(x => {
    const { r, kept } = refusedKeeping(wallet(), d => Parts.chosen(d, x));
    return r.key === "err_part_twice" && r.vars.part === I18N.t("en", Parts.nameKey(id)) && kept;
  })));
  ok("a part which holds something is refused when the list leaves it out, naming the part and what holds it; one which holds nothing is not", HELD.every(([name, part]) => {
    const d = holding(name), { r, kept } = refusedKeeping(d, x => Parts.chosen(x, PARTS.filter(p => p !== part)));
    return r.key === "err_part_holds" && r.vars.part === I18N.t("en", Parts.nameKey(part)) && r.vars.what.length > 3 && kept
      && same(Parts.chosen(d, PARTS), PARTS) && same(Parts.chosen(wallet(), []), []);
  }));
  ok("a part which is not kept holds nothing, so the list which leaves it out is not refused for it: it is the list of a wallet which keeps none", (() => {
    const d = wallet(["loan"]);
    return same(Parts.chosen(d, []), []) && same(Parts.chosen(d, ["loan"]), ["loan"]);
  })());
  ok("what holds a part is said by its kind, with a count: two accounts and a movement are 'accounts: 2, cash movements: 1'", (() => {
    const d = wallet();
    d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 0 }, { id: "b", name: "B", role: "other", currency: "EUR", amount: 0 });
    d.cash_log.push({ id: "m", date: "2026-01-02", account_id: "a", amount: 1, note: "" });
    return refused(() => Parts.chosen(d, ["loan"])).vars.what === "accounts: 2, cash movements: 1";
  })());
  ok("the emergency fund says what it holds as well: its accounts, their movements, the target and the monthly expenses; the loan the accounts of the prepayment pot and of the home beside its own", (() => {
    const d = wallet();
    d.cash.push(account("e", "emergency"), account("p", "prepay"), account("h", "home"), account("o", "other"));
    d.cash_log.push(movement("e"), movement("e"), movement("o"));
    d.settings.emergency_target = 5000;
    d.settings.monthly_expenses = 1500;
    d.mortgage.amount = 9;
    return refused(() => Parts.chosen(d, ["cash", "loan"])).vars.what === "emergency fund accounts: 1, cash movements: 2, a target, monthly expenses"
      && refused(() => Parts.chosen(d, ["emergency", "cash"])).vars.what === "accounts for the prepayment or the home: 2, an amount of the loan"
      && refused(() => Parts.chosen(d, ["emergency", "loan"])).vars.what === "accounts: 3, cash movements: 1";
  })());
  ok("what a part holds has a text in every language with the same placeholders: the emergency fund's accounts, its target and expenses, and the accounts of the loan", LANGUAGES.every(l =>
    ["part_found_emergency", "part_found_target", "part_found_expenses", "part_found_saving"].every(k => I18N.t(l, k) !== k && I18N.t(l, k).length >= 3
      && [...I18N.placeholders(I18N.t(l, k))].sort().join() === [...I18N.placeholders(I18N.t("en", k))].sort().join())));
}

// ---------------------------------------------------------------- add, remove, keep
{
  const wrong = [];
  for(const language of LANGUAGES) for(const from of LISTS) for(const id of PARTS) {
    const d = wallet(from, language), before = text(d);
    const had = from.includes(id), changed = Parts.add(d, id);
    const name = `${language} ${from.join() || "none"} + ${id}`;
    if(changed !== !had) wrong.push(`${name}: says ${changed}`);
    if(!same(d.parts, PARTS.filter(p => from.includes(p) || p === id))) wrong.push(`${name}: list ${d.parts}`);
    if(had && text(d) !== before) wrong.push(`${name}: changed what it keeps`);
    if(!opens(d)) wrong.push(`${name}: does not open`);
    const { parts: a, ...rest } = d, { parts: b, ...rest0 } = JSON.parse(before);
    if(text(rest) !== text(rest0)) wrong.push(`${name}: something else changed`);
  }
  ok("a part is added to any list, in the app's order, nothing else changed, and a part which is there changes nothing and says so", !wrong.length, wrong.slice(0, 5).join("\n       "));

  const gone = [];
  for(const language of LANGUAGES) for(const from of LISTS) for(const id of PARTS) {
    const d = wallet(from, language), before = text(d);
    const had = from.includes(id), changed = Parts.remove(d, id);
    const name = `${language} ${from.join() || "none"} - ${id}`;
    if(changed !== had) gone.push(`${name}: says ${changed}`);
    if(!same(d.parts, from.filter(p => p !== id))) gone.push(`${name}: list ${d.parts}`);
    if(!had && text(d) !== before) gone.push(`${name}: changed what it keeps`);
    if(!opens(d)) gone.push(`${name}: does not open`);
  }
  ok("a part which holds nothing is taken out of any list, and says so; one which is not there changes nothing and says so", !gone.length, gone.slice(0, 5).join("\n       "));

  const held = [];
  for(const language of LANGUAGES) for(const [name, part] of HELD) {
    const d = holding(name), before = text(d);
    const { r, kept } = refusedKeeping(d, x => Parts.remove(x, part));
    const label = `${language} ${name}`;
    if(r.key !== "err_part_holds" || r.vars.part !== I18N.t("en", Parts.nameKey(part)) || !kept) held.push(`${label}: ${r.key ?? r}`);
    if(text(d) !== before) held.push(`${label}: changed`);
  }
  ok("a part which holds an account, a movement, a target, expenses, a price, a value, a deposit, an amount, a payment or an event is not taken out: err_part_holds, the wallet compared whole before and after",
    !held.length, held.slice(0, 5).join("\n       "));
  ok("a part which is not kept holds nothing, so what is asked to leave it is not refused: the list of one part, removed twice", (() => {
    const d = wallet(["loan"]);
    return Parts.remove(d, "cash") === false && Parts.remove(d, "emergency") === false && Parts.remove(d, "loan") === true && Parts.remove(d, "loan") === false && same(d.parts, []);
  })());
  ok("the emergency fund goes once nothing holds it: its accounts closed and the target and the expenses at 0; the cash accounts go once no account which needs them is left, the emergency fund's accounts being no reason to keep them", (() => {
    const d = wallet(["cash", "emergency"]);
    const fund = Cash.open(d, { name: "Fund", role: "emergency", amount: 10 });
    Settings.save(d, { settings: { emergency_target: 5000, monthly_expenses: 1000 } });
    const stays = refused(() => Parts.remove(d, "emergency")).key === "err_part_holds";
    const cashLeaves = Parts.remove(d, "cash") === true && same(d.parts, ["emergency"]) && opens(d);
    Cash.add(d, fund.id, -10);
    Cash.close(d, fund.id);
    const targetStays = refused(() => Parts.remove(d, "emergency")).key === "err_part_holds";
    Settings.save(d, { settings: { emergency_target: 0 } });
    const expensesStay = refused(() => Parts.remove(d, "emergency")).key === "err_part_holds";
    Settings.save(d, { settings: { monthly_expenses: 0 } });
    return stays && cashLeaves && targetStays && expensesStay && Parts.remove(d, "emergency") === true && same(d.parts, []) && opens(d);
  })());
  ok("the emergency fund without the cash accounts, and the cash accounts without the emergency fund, are projects like any other: each opens, holds what it has and counts it", (() => {
    const fund = wallet(["emergency"]), cash = wallet(["cash"]);
    Cash.open(fund, { name: "Fund", role: "emergency", amount: 700 });
    Cash.open(cash, { name: "Pocket", amount: 300 });
    return opens(fund) && opens(cash) && Parts.holds(fund, "emergency") && !Parts.holds(fund, "cash") && Parts.holds(cash, "cash") && !Parts.holds(cash, "emergency")
      && Valuation.summary(fund).cash_total === 700 && Valuation.summary(cash).cash_total === 300 && Valuation.emergencyFund(fund).have === 700 && Valuation.emergencyFund(cash).have === 0;
  })());

  const unknown = ["garden", "Cash", "", null, undefined, 5, {}, ["cash"], "toString", "__proto__", "constructor"];
  ok("a part the app does not know is refused by add and by remove, whatever it is called, naming the field, and changes nothing", unknown.every(id =>
    [Parts.add, Parts.remove].every(fn => {
      const { r, kept } = refusedKeeping(wallet(["cash"]), d => fn(d, id));
      return r.key === "err_value_choice" && r.vars.field === I18N.t("en", "col_part") && kept;
    })));

  // keep: the whole list at once
  const moved = [];
  for(const language of LANGUAGES) for(const from of LISTS) for(const to of LISTS) for(const given of [to, [...to].reverse()]) {
    const d = wallet(from, language), name = `${language} ${from.join() || "none"} -> ${to.join() || "none"}`;
    const changed = Parts.keep(d, given);
    if(changed !== (from.join() !== to.join())) moved.push(`${name}: says ${changed}`);
    if(text(d) !== text(wallet(to, language))) moved.push(`${name}: not what a new wallet of that list is`);
  }
  ok("from any list of parts to any other, in either order of it: the wallet is the one a new wallet of the list is, and keep says it changed one only when the list did", !moved.length, moved.slice(0, 5).join("\n       "));
  ok("the same list changes nothing, whatever its order, and says so", LISTS.every(list => [list, [...list].reverse()].every(given => {
    const d = wallet(list), before = text(d);
    return Parts.keep(d, given) === false && text(d) === before;
  })));
  ok("a list which is left out is both parts", (() => { const d = wallet(["cash"]); return Parts.keep(d) === true && same(d.parts, PARTS) && Parts.keep(d) === false; })());
  ok("a list of parts is the wallet's own: the one given is not kept, and changing it does not change the wallet", (() => {
    const given = ["cash"], d = wallet();
    Parts.keep(d, given);
    given.push("loan");
    return same(d.parts, ["cash"]) && d.parts !== given;
  })());
  const refusals = [];
  for(const list of [[null], ["garden"], ["cash", "cash"], ["cash", "garden", "loan"], "cash", null, 5]) {
    const { r, kept } = refusedKeeping(wallet(), d => Parts.keep(d, list));
    if(!(r.key === "err_value_choice" || r.key === "err_part_twice") || !kept) refusals.push(`${text(list)}: ${r.key ?? r}`);
  }
  for(const [name, part] of HELD) {
    const { r, kept } = refusedKeeping(holding(name), d => Parts.keep(d, PARTS.filter(p => p !== part)));
    if(r.key !== "err_part_holds" || !kept) refusals.push(`${name}: ${r.key ?? r}`);
  }
  ok("every refusal of keep, a list which is no list, a part unknown, one twice and one which holds something, leaves the wallet as it was, to the character", !refusals.length, refusals.slice(0, 5).join("\n       "));
  ok("a refusal comes before any change: the good part beside the bad one is not taken out or brought in", (() => {
    const d = wallet(["cash"]);
    const { r, kept } = refusedKeeping(d, x => Parts.keep(x, ["loan", "garden"]));
    return r.key === "err_value_choice" && kept && same(d.parts, ["cash"]);
  })());
}

// ---------------------------------------------------------------- the loan which leaves gives the home and the loan back
{
  const plain = wallet(["cash", "emergency"]);
  ok("a new wallet which does not keep the loan has the home and the loan at what a new one has: no price, value or deposit, no deed, no amount, a rate of 0, a term of 360 months, no first payment, no payment of the contract, a fee of 1%, the term shortened, no event",
    same(plain.house, { purchase_price: 0, value: 0, deposit_paid: 0, deposit_date: null, deed_date: null })
    && same(plain.mortgage, { amount: 0, rate_pct: 0, term_months: 360, first_payment_date: null, bank_payment: null, prepayment_fee_pct: 1, fixed_months: null, variable_rate_pct: null, variable_fee_pct: null, default_mode: "reduce_term", events: [] }));
  const d = wallet();
  d.house.deed_date = "2026-01-01";
  d.mortgage.rate_pct = 4;
  d.mortgage.term_months = 120;
  d.mortgage.first_payment_date = "2026-02-01";
  d.mortgage.prepayment_fee_pct = 3;
  d.mortgage.default_mode = "reduce_payment";
  Parts.remove(d, "loan");
  ok("the loan taken out gives them back, whole: the rate, the term, the days, the fee and the mode which held nothing go with it, and it is the wallet which keeps no loan from the start",
    text(d) === text(wallet(["cash", "emergency"])));
  ok("the home and the loan taken out are made again, as new objects: the wallet shares none with another", (() => {
    const a = wallet(["cash", "emergency"]), b = wallet(["cash", "emergency"]);
    a.mortgage.events.push({ id: "x" });
    a.house.value = 9;
    return b.mortgage.events.length === 0 && b.house.value === 0;
  })());
  ok("the cash taken out changes nothing but the list: no home, no loan, no setting is touched (the emergency fund's target stays)", (() => {
    const e = example();
    e.cash = [];
    e.cash_log = [];
    const before = JSON.parse(text(e));
    Parts.remove(e, "cash");
    const { parts, ...rest } = e, { parts: was, ...rest0 } = before;
    return same(parts, ["emergency", "loan"]) && text(rest) === text(rest0);
  })());
  ok("the loan added gives nothing: the home and the loan are as they were, and the wallet opens", (() => {
    const e = wallet(["cash", "emergency"]);
    const before = JSON.parse(text(e));
    Parts.add(e, "loan");
    const { parts, ...rest } = e, { parts: was, ...rest0 } = before;
    return same(parts, PARTS) && text(rest) === text(rest0) && opens(e);
  })());
  ok("the loan which leaves and comes back is the same wallet as before for one which held nothing", LISTS.every(list => LISTS.every(to => {
    const e = wallet(list), before = text(e);
    Parts.keep(e, to);
    Parts.keep(e, list);
    return text(e) === before;
  })));
  ok("the figures of a wallet do not move with the list: the net worth of the example is the same with a part taken out which held nothing", (() => {
    const e = example();
    e.cash = [];
    e.cash_log = [];
    const before = core.Valuation.summary(e);
    Parts.remove(e, "cash");
    return same(core.Valuation.summary(e), before);
  })());
}

// ---------------------------------------------------------------- complete: the keys a file lacks
{
  const raw = {};
  Parts.complete(raw);
  ok("a wallet without the keys is given the list of all the parts, the home and the loan of a new wallet", same(raw.parts, PARTS) && same(raw.house, wallet(["cash"]).house)
    && same(raw.mortgage, wallet(["cash"]).mortgage));
  const given = { parts: ["cash"], house: { purchase_price: 5 }, mortgage: { amount: 3, events: [{ id: "e" }] } };
  Parts.complete(given);
  ok("what is there stays, and the value of the home is its price where a file gives none", same(given.parts, ["cash"]) && given.house.purchase_price === 5 && given.house.value === 5
    && given.mortgage.amount === 3 && same(given.mortgage.events, [{ id: "e" }]) && given.mortgage.term_months === 360);
  ok("a value which is there stays whatever the price is", (() => { const d = { house: { purchase_price: 5, value: 8 } }; Parts.complete(d); return d.house.value === 8; })());
  ok("a list of none is a list: it is not given the parts again", (() => { const d = { parts: [] }; Parts.complete(d); return same(d.parts, []); })());
}

// ---------------------------------------------------------------- the entries into a part
{
  const asks = [
    ["Cash.open", "cash", (d) => Cash.open(d, { name: "New" })],
    ["Cash.open of the emergency fund", "emergency", (d) => Cash.open(d, { name: "New", role: "emergency" })],
    ["Cash.add", "cash", (d) => Cash.add(d, "a", 5)],
    ["Cash.record", "cash", (d) => Cash.record(d, { accountId: "a", amount: 5 })],
    ["Cash.record of nothing", "cash", (d) => Cash.record(d, { accountId: "a", amount: 0 })],
    ["Mortgage.save", "loan", (d) => Mortgage.save(d, { purchase_price: 1, value: 1, deposit_paid: 0, deed_date: null },
      { amount: 1, rate_pct: 1, term_months: 12, first_payment_date: "2027-01-01", bank_payment: "", prepayment_fee_pct: 0, default_mode: "reduce_term" })],
    ["Mortgage.bookPayment", "loan", (d) => Mortgage.bookPayment(d)],
    ["Mortgage.bookStatement", "loan", (d) => Mortgage.bookStatement(d, { date: "2027-02-01", amount: 5, interest: 1, principal: 4 })],
    ["Mortgage.bookPrepayment", "loan", (d) => Mortgage.bookPrepayment(d, { amount: 10, date: "2027-02-01", mode: "reduce_term" })],
    ["Settings.save of a target", "emergency", (d) => Settings.save(d, { settings: { emergency_target: 5000 } })],
    ["Settings.save of the monthly expenses", "emergency", (d) => Settings.save(d, { settings: { monthly_expenses: 900 } })],
  ];
  const wrong = [];
  for(const language of LANGUAGES) for(const [name, part, call] of asks) {
    const d = wallet(PARTS.filter(p => p !== part), language);
    const { r, kept } = refusedKeeping(d, call);
    if(r.key !== "err_part_off" || r.vars.part !== I18N.t(language, Parts.nameKey(part)) || !kept) wrong.push(`${language} ${name}: ${r.key ?? r} / ${kept ? "kept" : "changed"}`);
    // a project which keeps no part at all, and the entries of the other parts
    const none = wallet([], language);
    const e = refusedKeeping(none, call);
    if(e.r.key !== "err_part_off" || !e.kept) wrong.push(`${language} ${name} with none: ${e.r.key ?? e.r}`);
  }
  ok("every entry which puts something into a part, the new account (of the cash accounts' role and of the emergency fund's), a movement, a deposit, a target or the monthly expenses, the loan's save and its three bookings, refuses with err_part_off naming the part when the project does not keep it, and changes nothing",
    !wrong.length, wrong.slice(0, 5).join("\n       "));
  ok("the same entries do not refuse for it when the part is kept: a new account opens, a movement books, the loan saves, a target is set", (() => {
    const d = wallet();
    const made = Cash.open(d, { name: "New", amount: 10 });
    Cash.add(d, made.id, 5);
    Cash.record(d, { accountId: made.id, amount: -3 });
    Cash.save(d, d.cash.map(c => ({ id: c.id, name: c.name, role: c.role, currency: c.currency, amount: c.amount })));
    const fund = Cash.open(d, { name: "Fund", role: "emergency", amount: 100 });
    Cash.record(d, { accountId: fund.id, amount: 20 });
    Settings.save(d, { settings: { emergency_target: 5000, monthly_expenses: 900 } });
    Mortgage.save(d, { purchase_price: 100, value: 100, deposit_paid: 20, deed_date: null }, { amount: 80, rate_pct: 3, term_months: 120,
      first_payment_date: "2027-01-01", bank_payment: "", prepayment_fee_pct: 1, default_mode: "reduce_term" });
    return d.cash.length === 2 && d.cash[0].amount === 12 && d.cash[1].amount === 120 && d.mortgage.amount === 80 && d.settings.emergency_target === 5000
      && opens(d) && PARTS.every(id => Parts.holds(d, id));
  })());
  ok("a target or monthly expenses of 0 are never refused, whatever the project keeps; one above 0 is refused only where it does not keep the emergency fund, and the whole save with it", LISTS.every(list => {
    const d = wallet(list), kept = list.includes("emergency");
    const zero = refused(() => Settings.save(d, { settings: { emergency_target: 0, monthly_expenses: 0, net_income: 100 } }));
    const mixed = refusedKeeping(d, x => Settings.save(x, { settings: { drift_alert_pp: 7, emergency_target: 5 } }));
    return zero === "none" && d.settings.net_income === 100 && (kept ? mixed.r === "none" && d.settings.drift_alert_pp === 7
      : mixed.r.key === "err_part_off" && mixed.kept && d.settings.drift_alert_pp === 2);
  }));
  ok("closing an account, a way of emptying the cash, is not refused for the part: a project which keeps it can close what it holds", (() => {
    const d = wallet();
    const made = Cash.open(d, { name: "New" });
    Cash.close(d, made.id);
    return d.cash.length === 0 && !Parts.holds(d, "cash") && Parts.remove(d, "cash") === true;
  })());
  ok("an account can be closed whatever the project keeps: one of a role whose part is not kept (a file's made by hand) closes all the same", ROLE_LIST.every(role => LISTS.every(list => {
    const d = wallet(); d.cash.push(account("a", role)); d.parts = list;
    Cash.close(d, "a");
    return d.cash.length === 0;
  })));
  ok("the loan can be emptied by the page's own calls, each of them: its save with 0 and no payment, its events deleted, and then the part leaves", (() => {
    const d = wallet();
    Mortgage.save(d, { purchase_price: 100000, value: 100000, deposit_paid: 20000, deed_date: null }, { amount: 80000, rate_pct: 3, term_months: 120,
      first_payment_date: "2027-01-01", bank_payment: 900, prepayment_fee_pct: 1, default_mode: "reduce_term" });
    Mortgage.bookStatement(d, { date: "2027-01-01", amount: 900, interest: 200, principal: 700 });
    const held = Parts.holds(d, "loan");
    Mortgage.deleteEvents(d, d.mortgage.events.map(e => e.id));
    Mortgage.save(d, { purchase_price: 0, value: 0, deposit_paid: 0, deed_date: null }, { amount: 0, rate_pct: 3, term_months: 120,
      first_payment_date: "2027-01-01", bank_payment: "", prepayment_fee_pct: 1, default_mode: "reduce_term" });
    return held && !Parts.holds(d, "loan") && Parts.remove(d, "loan") === true && same(d.parts, ["cash", "emergency"]) && text(d.house) === text(wallet(["cash"]).house);
  })());
}

// ---------------------------------------------------------------- the roles of an account and the parts they need
{
  ok("the table of roles and parts has exactly the roles of the accounts, each needing known parts in the app's order, and is frozen; it is written out so here", same(Object.keys(Parts.roleNeeds), Cash.ROLES)
    && same(ROLE_LIST, Cash.ROLES) && Object.isFrozen(Parts.roleNeeds) && ROLE_LIST.every(role => Object.isFrozen(Parts.roleNeeds[role]) && same(Parts.roleNeeds[role], NEEDS[role])));
  ok("the table is read the same through inPart: an account belongs to each part its role needs and to no other, and one of a role the table lacks to the cash accounts", ROLE_LIST.every(role =>
    PARTS.every(id => Parts.inPart({ role }, id) === NEEDS[role].includes(id))) && ["garden", undefined, null, "toString"].every(role => PARTS.every(id => Parts.inPart({ role }, id) === (id === "cash"))));

  // what each part holds with an account of each role, and with a movement on it, by hand
  const wrong = [];
  for(const role of ROLE_LIST) for(const withMovement of [false, true]) {
    const d = wallet();
    d.cash.push(account("a", role));
    if(withMovement) d.cash_log.push(movement("a"));
    for(const id of PARTS) {
      const held = NEEDS[role].includes(id), name = `${role}${withMovement ? " with a movement" : ""} / ${id}`;
      if(Parts.holds(d, id) !== held) wrong.push(`${name}: holds ${Parts.holds(d, id)}`);
      if(!same(Parts.places(d, id), held ? (withMovement ? ["cash", "cash_log"] : ["cash"]) : [])) wrong.push(`${name}: places ${Parts.places(d, id)}`);
    }
  }
  ok("an account of each role, and a movement on it, are held by exactly the parts the table says: the emergency fund's by the emergency fund alone, the prepayment pot's and the home fund's by the cash accounts and the loan, any other by the cash accounts",
    !wrong.length, wrong.slice(0, 5).join("\n       "));

  // every account counted by exactly the parts its role needs, with each part listing the accounts it holds
  ok("an account is counted once by each part its role needs: the counts of the parts add up to the accounts, each as often as its role needs parts", (() => {
    const d = wallet();
    ROLE_LIST.forEach((role, i) => d.cash.push(account(`a${i}`, role), account(`b${i}`, role)));
    const count = (id) => d.cash.filter(c => Parts.inPart(c, id)).length;
    const said = (id) => Number(/\d+/.exec(refused(() => Parts.chosen(d, PARTS.filter(p => p !== id))).vars.what)?.[0]);
    return PARTS.every(id => count(id) === d.cash.filter(c => NEEDS[c.role].includes(id)).length && said(id) === count(id))
      && PARTS.reduce((sum, id) => sum + count(id), 0) === d.cash.reduce((sum, c) => sum + NEEDS[c.role].length, 0);
  })());

  // the roles a project can give, for each list
  const roles = LISTS.map(list => [list, ROLE_LIST.filter(role => NEEDS[role].every(p => list.includes(p)))]);
  ok("Cash.roles gives the roles whose parts the project keeps, in the order of Cash.ROLES, and the same wallet gives the same list again", roles.every(([list, want]) => {
    const d = wallet(list);
    return same(Cash.roles(d), want) && same(Cash.roles(d), want) && Cash.roles(d) !== Cash.roles(d) && Cash.roles(d).every(r => Cash.ROLES.includes(r));
  }) && same(Cash.roles(wallet([])), []) && same(Cash.roles(wallet(["emergency"])), ["emergency"]) && same(Cash.roles(wallet(["cash"])), ["other"])
    && same(Cash.roles(wallet()), Cash.ROLES));
  // the roles of a part's tab, written out by hand for each list of parts: the roles whose accounts lie in the part's tab and which the project can give
  const BY_PART = {
    "": { cash: [], emergency: [], loan: [] },
    "cash": { cash: ["other"], emergency: [], loan: [] },
    "emergency": { cash: [], emergency: ["emergency"], loan: [] },
    "loan": { cash: [], emergency: [], loan: [] },
    "cash,emergency": { cash: ["other"], emergency: ["emergency"], loan: [] },
    "cash,loan": { cash: ["prepay", "home", "other"], emergency: [], loan: ["prepay", "home"] },
    "emergency,loan": { cash: [], emergency: ["emergency"], loan: [] },
    "cash,emergency,loan": { cash: ["prepay", "home", "other"], emergency: ["emergency"], loan: ["prepay", "home"] },
  };
  ok("Cash.roles with a part gives the roles of that part's tab which the project can give, in the order of Cash.ROLES: for each list of parts the cash accounts' tab has other, and prepay and home with the loan, the emergency fund's has emergency, the loan's prepay and home, a part the app does not know none, and without a part the roles are what they were",
    LISTS.every(list => {
      const d = wallet(list), want = BY_PART[list.join()];
      return PARTS.every(id => same(Cash.roles(d, id), want[id]) && Cash.roles(d, id) !== Cash.roles(d, id) && Cash.roles(d, id).every(r => Cash.roles(d).includes(r) && Parts.inPart({ role: r }, id)))
        && same(Cash.roles(d, null), Cash.roles(d)) && same(Cash.roles(d, undefined), Cash.roles(d))
        && ["garden", "Cash", "", "toString", "__proto__", "constructor", 5, {}].every(x => same(Cash.roles(d, x), []))
        && PARTS.every(id => Cash.roles(d, id).every((r, i, all) => !i || Cash.ROLES.indexOf(all[i - 1]) < Cash.ROLES.indexOf(r)))
        && refused(() => Cash.roles(d, "garden")) === "none" && text(d) === text(wallet(list));
    }) && Object.keys(BY_PART).length === LISTS.length && LISTS.every(list => Object.hasOwn(BY_PART, list.join())));

  // the entries, for each role and each list: they pass exactly where the table lets them, and refuse naming the first part missing
  const entries = [];
  const missing = (list, role) => NEEDS[role].find(p => !list.includes(p));
  for(const language of LANGUAGES) for(const list of LISTS) for(const role of ROLE_LIST) {
    const gap = missing(list, role), name = `${language} [${list.join()}] ${role}`;
    const judge = (label, r, kept) => {
      if(gap === undefined ? r !== "none" : r.key !== "err_part_off" || r.vars.part !== I18N.t(language, Parts.nameKey(gap))) entries.push(`${name} ${label}: ${r.key ?? r}`);
      if(gap !== undefined && !kept) entries.push(`${name} ${label}: changed the wallet`);
    };
    // open
    { const d = wallet(list, language), { r, kept } = refusedKeeping(d, x => Cash.open(x, { name: "New", role })); judge("open", r, kept); }
    // save with a changed role: an account of another role gets this one
    { const d = wallet(PARTS, language), from = ROLE_LIST.find(x => x !== role); d.cash.push(account("a", from)); d.parts = list;
      const row = { id: "a", name: "A", role, currency: "EUR", amount: 0 };
      const { r, kept } = refusedKeeping(d, x => Cash.save(x, [row])); judge("save", r, kept); if(gap === undefined && d.cash[0].role !== role) entries.push(`${name} save: the role did not change`); }
    // add and record: the account of the role
    for(const [label, call] of [["add", (x) => Cash.add(x, "a", 5)], ["record", (x) => Cash.record(x, { accountId: "a", amount: 5 })]]) {
      const d = wallet(PARTS, language); d.cash.push(account("a", role)); d.parts = list;
      const { r, kept } = refusedKeeping(d, call); judge(label, r, kept);
      if(gap === undefined && d.cash[0].amount !== 5) entries.push(`${name} ${label}: no movement`);
    }
  }
  ok("each entry into an account (open, save with a role the row gets, add, record), for each role and each list of parts, passes exactly where the table lets the role be and otherwise refuses with err_part_off naming the first part the role needs which is missing, the wallet compared whole before and after",
    !entries.length, entries.slice(0, 5).join("\n       "));

  ok("a row which keeps its role is not asked for the parts of it (a file made by hand, which the check of a file refuses, can be corrected a row at a time; a balance it changes is a movement, which asks), and one which gives it another is", (() => {
    const d = wallet(PARTS); d.cash.push(account("a", "prepay"), account("b", "other")); d.parts = ["cash"];
    const keeps = refused(() => Cash.save(d, [{ id: "a", name: "A2", role: "prepay", currency: "EUR", amount: 0 }]));
    const gives = refusedKeeping(d, x => Cash.save(x, [{ id: "b", name: "B", role: "home", currency: "EUR", amount: 0 }]));
    return keeps === "none" && d.cash[0].name === "A2" && gives.r.key === "err_part_off" && gives.r.vars.part === I18N.t("en", "tab_mortgage") && gives.kept;
  })());
  ok("a row with a role the app does not know is a value to correct whatever the project keeps, as it was, and Cash.save without rows asks for nothing", LISTS.every(list => {
    const d = wallet(PARTS); d.cash.push(account("a", "other")); d.parts = list;
    const bad = refusedKeeping(d, x => Cash.save(x, [{ id: "a", name: "A", role: "garden", currency: "EUR", amount: 0 }]));
    return bad.r.key === "err_value_choice" && bad.kept && refused(() => Cash.save(d, [])) === "none";
  }));
  ok("an entry on an account the wallet lacks is refused as it was, for the cash accounts' part where the project does not keep it, and as an account which is not there where it does", LISTS.every(list => {
    const d = wallet(list), cash = list.includes("cash");
    return [(x) => Cash.add(x, "nobody", 5), (x) => Cash.record(x, { accountId: "nobody", amount: 5 })].every(call => {
      const { r, kept } = refusedKeeping(d, call);
      return kept && (cash ? r.key === "err_value_choice" && r.vars.field === I18N.t("en", "col_account") : r.key === "err_part_off" && r.vars.part === I18N.t("en", "tab_cash"));
    });
  }));
}

// ---------------------------------------------------------------- the emergency fund's numbers, and what asks for the part
{
  const fund = (target, expenses, balance, list = PARTS) => {
    const d = wallet(list);
    Settings.save(d, { settings: { emergency_target: list.includes("emergency") ? target : 0, monthly_expenses: list.includes("emergency") ? expenses : 0 } });
    d.cash.push(account("f", "emergency"), account("c", "other"));
    d.cash[0].amount = balance; d.cash[1].amount = 4000;
    return d;
  };
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const n = Valuation.emergencyFund(fund(10000, 1500, 6000));
  ok("the emergency fund's numbers: what the accounts of the role hold (not the others), the target, the share of it, the months of expenses it covers and what is missing", n.have === 6000 && n.target === 10000
    && near(n.pct, 60) && near(n.months, 4) && n.missing === 4000);
  const full = Valuation.emergencyFund(fund(5000, 1000, 7500)), none = Valuation.emergencyFund(fund(0, 0, 500));
  ok("a fund above its target misses nothing, and over 100%; without a target the share is 0 and nothing is missing, without expenses the months are 0, and the numbers are those of the summary", full.missing === 0 && near(full.pct, 150) && near(full.months, 7.5)
    && none.target === 0 && none.pct === 0 && none.months === 0 && none.missing === 0 && none.have === 500
    && Valuation.emergencyFund(fund(10000, 1500, 6000)).have === Valuation.summary(fund(10000, 1500, 6000)).cash.emergency
    && Valuation.emergencyFund(wallet()).have === 0 && Valuation.emergencyFund(wallet()).pct === 0);
  ok("the numbers say nothing of whether the project keeps the part: they are the wallet's own, and a wallet which keeps none has a fund of 0", PARTS.every(id => {
    const d = fund(10000, 1500, 6000);
    const a = text(Valuation.emergencyFund(d));
    d.parts = PARTS.filter(p => p !== id);
    return text(Valuation.emergencyFund(d)) === a;
  }));

  // the rule of the advice and the line of the plan ask the part
  const DAY = "2026-12-01";
  /** The hints the emergency fund's rule gives: those the same wallet does not give without the part. */
  const fundHints = (d) => {
    const without = JSON.parse(text(d));
    without.parts = d.parts.filter(id => id !== "emergency");
    const rest = Advice.recommendations(without, DAY).map(h => h.title);
    return Advice.recommendations(d, DAY).filter(h => !rest.includes(h.title));
  };
  ok("the advice speaks of the emergency fund only where the project keeps it: one hint (a warning below half the target, a note under it, a good word above, one for a target of 0) with it, none without, its words as they were", LANGUAGES.every(language => {
    const make = (target, balance, list = PARTS) => { const d = fund(target, 1500, balance); d.settings.language = language; d.parts = list; return d; };
    const w = make(10000, 2000), i = make(10000, 7000), g = make(5000, 7000), z = make(0, 0);
    const warn = fundHints(w), info = fundHints(i), good = fundHints(g), zero = fundHints(z);
    const m = (d, x) => Texts.money(d, x);
    return warn.length === 1 && warn[0].level === "warn" && info.length === 1 && info[0].level === "info" && good.length === 1 && good[0].level === "ok" && zero.length === 1 && zero[0].level === "info"
      && LISTS.every(list => fundHints(make(10000, 2000, list)).length === (list.includes("emergency") ? 1 : 0))
      && warn[0].title === Texts.tr(w, "rec_ef_t", { have: m(w, 2000), target: m(w, 10000), pct: Texts.num(w, 20), missing: m(w, 8000) })
      && warn[0].text === Texts.tr(w, "rec_ef_x", { have: m(w, 2000), target: m(w, 10000), pct: Texts.num(w, 20), missing: m(w, 8000) })
      && good[0].title === Texts.tr(g, "rec_ef_full_t", { have: m(g, 7000), months: Texts.num(g, 7000 / 1500, 1) });
  }));
  ok("an emergency fund with no target is told as one note of level info and not as a full fund: the title and the text are those of the note, with the amount in the fund and the name of the fund's tab in the wallet's language, whatever the balance, in every language; a project without the fund has none, and a target above 0 gives the hints it gave", LANGUAGES.every(language => {
    const make = (target, balance, list = PARTS) => { const d = fund(target, 0, balance); d.settings.language = language; d.parts = list; return d; };
    const tab = I18N.t(language, "tab_emergency");
    return [0, 500, 7000].every(balance => {
      const d = make(0, balance), hints = fundHints(d), vars = { have: Texts.money(d, balance), tab };
      return hints.length === 1 && hints[0].level === "info" && hints[0].title === Texts.tr(d, "rec_ef_none_t", vars) && hints[0].text === Texts.tr(d, "rec_ef_none_x", vars)
        && hints[0].text.includes(vars.have) && hints[0].text.includes(tab) && hints[0].title !== I18N.t(language, "rec_ef_full_t");
    }) && I18N.t(language, "rec_ef_none_x").includes("{have}") && I18N.t(language, "rec_ef_none_x").includes("{tab}") && !I18N.t(language, "rec_ef_none_x").includes(tab)
      && LISTS.every(list => fundHints(make(0, 500, list)).length === (list.includes("emergency") ? 1 : 0))
      && fundHints(make(1, 0)).every(h => h.title !== Texts.tr(make(1, 0), "rec_ef_none_t"))
      && fundHints(make(10000, 2000)).length === 1 && fundHints(make(10000, 2000))[0].level === "warn";
  }));
  ok("the other rules of the advice are the same with and without the emergency fund: the hints but its own are those of the wallet which keeps it", LISTS.filter(l => !l.includes("emergency")).every(list => {
    const a = wallet(list), b = wallet([...list, "emergency"]), own = fundHints(b).map(h => h.title);
    return own.length === 1 && text(Advice.recommendations(a, DAY)) === text(Advice.recommendations(b, DAY).filter(h => !own.includes(h.title)));
  }));
  ok("the plan fills the emergency fund first only where the project keeps it, whatever the flag says: a line for the account and the note of what is still short with it, none without", LISTS.every(list => {
    const d = fund(10000, 1500, 6000, list), has = list.includes("emergency");
    d.settings.emergency_target = 10000; // set by hand: Settings.save refuses it without the part, and the plan must still not fill what is not kept
    const on = Plan.contribution(d, 3000, true, 0), off = Plan.contribution(d, 3000, false, 0);
    const label = Texts.roleLabel(d, "emergency");
    return has ? on.lines.some(l => l.label === label && l.base === 3000) && on.notes.length === 1 && !off.lines.some(l => l.label === label) && off.notes.length === 0
      : text(on) === text(off) && !on.lines.some(l => l.label === label) && on.notes.length === 0;
  }));
  ok("a plan which fills the fund puts what is short on the account of the role, up to the target, and the rest to the purchases as before", (() => {
    const d = fund(10000, 1500, 9000, PARTS);
    const p = Plan.contribution(d, 3000, true, 0), l = p.lines.find(x => x.kind === "cash");
    return l.base === 1000 && l.account_id === "f" && p.lines.some(x => x.kind === "buy" || x.kind === "cash") && p.lines.length >= 1;
  })());
}

// ---------------------------------------------------------------- a known category brought in by the plus
{
  const targets = (d) => Object.fromEntries(Object.entries(d.categories).map(([c, v]) => [c, v.target_pct]));
  const wrong = [];
  for(const language of LANGUAGES) for(const have of [[], ["equities"], ["metals"], ["bonds"], ["equities", "metals"], ["equities", "bonds"], ["metals", "bonds"]]) {
    for(const category of IDS.filter(c => !have.includes(c))) {
      const d = Start.fresh(language, have), before = JSON.parse(text(d));
      const given = Settings.addCategory(d, category);
      const name = `${language} ${have.join() || "none"} + ${category}`;
      const expected = have.length ? 0 : 100;
      if(given !== expected) wrong.push(`${name}: target ${given}`);
      if(!same(Object.keys(d.categories), [...have, category])) wrong.push(`${name}: order ${Object.keys(d.categories)}`);
      if(d.categories[category].target_pct !== expected || d.categories[category].buy !== Categories.defaults()[category].buy) wrong.push(`${name}: its own values`);
      if(!have.every(c => d.categories[c].target_pct === before.categories[c].target_pct && d.categories[c].buy === before.categories[c].buy)) wrong.push(`${name}: the others' targets or bought`);
      if(!Buckets.isWhole(Object.values(targets(d)).reduce((s, x) => s + x, 0)) || Object.values(targets(d)).reduce((s, x) => s + x, 0) !== 100) wrong.push(`${name}: sum`);
      const bucket = Texts.categoryLabel(d, category);
      if(!same(d.buckets[bucket], { category }) || Object.keys(d.buckets).length !== have.length + 1) wrong.push(`${name}: bucket ${Object.keys(d.buckets)}`);
      if(!same(Object.keys(d.buckets).slice(0, have.length), Object.keys(before.buckets))) wrong.push(`${name}: the buckets which were there`);
      if(!opens(d)) wrong.push(`${name}: does not open`);
    }
  }
  ok("a known category the wallet lacks comes in as the last one, with a bucket of its name in the wallet's language, bought as the app knows it, with a target of 0 which leaves the others' as they are and the sum at 100 (the whole 100 where no category had one), in every language",
    !wrong.length, wrong.slice(0, 5).join("\n       "));
  ok("the target a category coming in is given is said beforehand, and is the one it gets: 0 where a category has a target, 100 where none has", (() => {
    const zero = Start.fresh("en", ["equities"]);
    zero.categories.equities.target_pct = 0;
    const made = [[Start.fresh("en", []), "metals"], [Start.fresh("en", ["metals", "bonds"]), "equities"], [zero, "metals"]];
    const said = made.map(([d]) => Settings.newTarget(d));
    return same(said, [100, 0, 100]) && made.every(([d, c], i) => Settings.addCategory(d, c) === said[i] && d.categories[c].target_pct === said[i]);
  })());
  ok("a wallet whose categories all have a target of 0 gives the one coming the whole 100, so that the targets still add up", (() => {
    const d = Start.fresh("en", ["equities"]);
    d.categories.equities.target_pct = 0;
    const given = Settings.addCategory(d, "metals");
    return given === 100 && d.categories.equities.target_pct === 0 && d.categories.metals.target_pct === 100 && opens(d);
  })());
  ok("what is already in the wallet is kept: an instrument, its bucket, a transaction and the targets typed by hand", (() => {
    const d = example();
    delete d.categories.bonds;
    for(const [b, v] of Object.entries(d.buckets)) if(v.category === "bonds") delete d.buckets[b];
    d.assets = d.assets.filter(a => a.category !== "bonds");
    d.categories.equities.target_pct = 60;
    d.categories.metals.target_pct = 40;
    d.transactions = d.transactions.filter(t => d.assets.some(a => a.id === t.asset_id));
    const before = JSON.parse(text(d));
    Settings.addCategory(d, "bonds");
    return d.categories.equities.target_pct === 60 && d.categories.metals.target_pct === 40 && d.categories.bonds.target_pct === 0 && text(d.assets) === text(before.assets)
      && text(d.transactions) === text(before.transactions) && Object.keys(before.buckets).every(b => same(d.buckets[b], before.buckets[b])) && opens(d);
  })());
  ok("a category which is there is refused, naming it, and so is one the app does not know, whatever it is called; the wallet compared whole before and after", LANGUAGES.every(language => {
    const d = Start.fresh(language, ["equities"]);
    const there = refusedKeeping(d, x => Settings.addCategory(x, "equities"));
    const unknown = ["gems", "Equities", "", null, undefined, 5, {}, ["metals"], "toString", "__proto__"].every(c => {
      const { r, kept } = refusedKeeping(d, x => Settings.addCategory(x, c));
      return r.key === "err_value_choice" && r.vars.field === I18N.t(language, "col_category") && kept;
    });
    return there.r.key === "err_category_present" && there.r.vars.category === Texts.categoryLabel(d, "equities") && there.kept && unknown;
  }));
  ok("the refusal of a category which is there has a text in every language naming it", LANGUAGES.every(l => I18N.t(l, "err_category_present") !== "err_category_present"
    && [...I18N.placeholders(I18N.t(l, "err_category_present"))].join() === "category"));
  ok("every known category brought in, one after the other, gives the wallet of all of them: the last has the first's bucket naming and the sum is 100 at each step", (() => {
    const d = Start.fresh("pt", []);
    return IDS.every(c => {
      Settings.addCategory(d, c);
      return Object.values(targets(d)).reduce((s, x) => s + x, 0) === 100 && opens(d);
    }) && same(Object.keys(d.categories), IDS) && same(targets(d), { equities: 100, metals: 0, bonds: 0 });
  })());
}

// ---------------------------------------------------------------- the XTB import brings the cash accounts in
{
  const records = {
    date: "2026-03-01", names: { "WEBN.DE": "World" },
    lots: [{ id: "1", ticker: "WEBN.DE", side: "BUY", volume: 3, openPrice: 10, openDate: "2026-01-05", price: 12 }], closed: [],
    cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 100, comment: "" },
      { id: "10", type: "Stock purchase", ticker: "WEBN.DE", date: "2026-01-05", amount: -30, comment: "" }],
  };
  const withoutCash = (list = ["loan"]) => {
    const d = Start.fresh("en", IDS, "EUR", list);
    return d;
  };
  const bad = { ...records, lots: [{ ...records.lots[0], ticker: "VOD.UK" }], names: { "VOD.UK": "Vodafone" } };
  const gone = [];
  for(const list of LISTS.filter(l => !l.includes("cash"))) {
    const d = withoutCash(list), before = text(d);
    const seen = Xtb.preview(d, records);
    if(text(d) !== before) gone.push(`${list.join() || "none"}: the preview changed the wallet`);
    if(seen.part !== "cash") gone.push(`${list.join() || "none"}: the preview says ${seen.part}`);
    const done = Xtb.apply(d, records);
    if(done.part !== "cash") gone.push(`${list.join() || "none"}: apply says ${done.part}`);
    if(!same(d.parts, PARTS.filter(p => p === "cash" || list.includes(p)))) gone.push(`${list.join() || "none"}: list ${d.parts}`);
    if(d.cash.length !== 1 || d.cash[0].id !== "xtb" || d.cash[0].amount !== 70 || d.cash_log.length !== 2) gone.push(`${list.join() || "none"}: the account`);
    if(!opens(d)) gone.push(`${list.join() || "none"}: does not open`);
    const again = Xtb.apply(d, records);
    if(again.part !== null) gone.push(`${list.join() || "none"}: the second import says ${again.part}`);
    const refusal = refusedKeeping(withoutCash(list), x => Xtb.apply(x, bad));
    if(refusal.r.key !== "err_xtb_market" || !refusal.kept) gone.push(`${list.join() || "none"}: a refused import ${refusal.r.key ?? refusal.r} / ${refusal.kept ? "kept" : "changed"}`);
  }
  ok("an import into a project which does not keep the cash accounts brings the part in (the preview says so and changes nothing), makes the account, is the same wallet in every other respect, says nothing the second time, and a refused import leaves the list as it was",
    !gone.length, gone.slice(0, 5).join("\n       "));
  ok("a project which keeps the cash accounts has its list left as it is, and the import says no part", (() => {
    const d = Start.fresh("en", IDS), before = d.parts.slice();
    const seen = Xtb.preview(d, records), done = Xtb.apply(d, records);
    return seen.part === null && done.part === null && same(d.parts, before);
  })());
  ok("the wallet an import into a project without the cash accounts leaves is the one it leaves in a project with them, but for the list of parts", (() => {
    const a = Start.fresh("en", IDS, "EUR", ["loan"]), b = Start.fresh("en", IDS, "EUR", ["loan"]);
    b.parts = ["cash", "loan"];
    Xtb.apply(a, records);
    Xtb.apply(b, records);
    return text(a) === text(b);
  })());
  ok("what the import says is a part the app knows: its name has a text in every language, and so has the sentence the preview shows", (() => {
    const d = Start.fresh("en", IDS, "EUR", []);
    const seen = Xtb.preview(d, records);
    return Parts.ids.includes(seen.part) && LANGUAGES.every(l => I18N.t(l, Parts.nameKey(seen.part)) !== Parts.nameKey(seen.part)
      && I18N.t(l, "import_part_added") !== "import_part_added" && [...I18N.placeholders(I18N.t(l, "import_part_added"))].join() === "part");
  })());
}

done();
