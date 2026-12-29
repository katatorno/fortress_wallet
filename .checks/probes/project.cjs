// .checks/probes/project.cjs
//
// Random wallets begun from nothing, held to a count of their own: `Start.fresh` against my own making of a wallet which
// holds nothing, `Start.keep` changing the categories of a project in place, `Cash.open` and `Rates.add` against my own
// reading of their forms, a wallet built from nothing by random changes of the app's own logic (an account, an
// instrument, the opening stock, a purchase, a deposit, the budget, a currency, the XTB import, the bonds' table and a
// new bond, the one table of a category) which opens after every one of them, and `Store.openNew`: unsaved from the start,
// saved by a download or as a file, the file then written by itself. And two counts of the prices: the prices of the last step
// against my own count (`Start.contents(…).prices`, `instruments` and the net worth on a day, over instruments with and without
// a price, held or not, with and without a symbol, and Polish bonds counted from their rates), and the newest close (made-up
// answers given to `PriceHistory.takeAll`: the price and the day of an instrument with a price and of one with none, and the
// history of closes, held to the rule written out here).
// usage: node .checks/probes/project.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 230023 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const { loadCore } = require(path.join(P.app, "tools", "wallet.cjs"));
const { Start, Cash, Settings, WalletFile, Rules, I18N, Texts, Valuation, Advice, Plan, PriceHistory, WalletHistory, Bonds, Instruments, Holdings, Buckets, Transactions, Xtb, Rates, Series, Dates, Parts } = core;
const upTo = (k) => P.int(k);
const bump = (t, k) => { t[k] = (t[k] || 0) + 1; };
/** The tally of the cases met, a line each. */
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const example = () => fs.readFileSync(path.join(P.app, "data", "wallet.example.json"), "utf8");
const refused = (fn) => { try { return { value: fn() }; } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; return { error: e }; } };
/** Every number in a value which is none, with where it stands. */
function oddNumbers(value, where = "", out = []) {
  if(typeof value === "number") { if(!Number.isFinite(value)) out.push(`${where} = ${value}`); }
  else if(typeof value === "string") { if(/NaN|Infinity|undefined/.test(value)) out.push(`${where} = "${value.slice(0, 60)}"`); }
  else if(value && typeof value === "object") for(const [k, v] of Object.entries(value)) oddNumbers(v, `${where}.${k}`, out);
  return out;
}

const LANGS = ["en", "pl", "pt"], KNOWN = ["equities", "metals", "bonds"];
const MINE = { equities: [75, true], metals: [15, false], bonds: [10, false] }; // my own table of what the app knows of the three
const SUBSETS = Array.from({ length: 8 }, (_, m) => KNOWN.filter((_, i) => m & (1 << i)));
/** My own making of a wallet which holds nothing. */
function mine(lang, cats) {
  const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { language: lang }, categories: {} });
  const chosen = KNOWN.filter(c => cats.includes(c));
  const sum = chosen.reduce((s, c) => s + MINE[c][0], 0);
  const rows = chosen.map(c => ({ category: c, held: true, target_pct: Math.round(MINE[c][0] / sum * 100), buy: MINE[c][1] }));
  if(rows.length) rows[0].target_pct += 100 - rows.reduce((s, r) => s + r.target_pct, 0);
  if(rows.length) Settings.save(d, { categories: rows.map(({ category, held }) => ({ category, held })),
    plan: rows.map(r => ({ kind: "category", id: r.category, in_plan: true, target_pct: r.target_pct, buy: r.buy })) });
  Settings.save(d, { settings: { emergency_target: 0, monthly_expenses: 0, net_income: 0 } });
  return d;
}

/** A. A wallet which holds nothing. */
function freshSection() {
  const off = { same: [], inv: [], odd: [], refusal: [] };
  let made = 0, surfaces = 0;
  for(const lang of LANGS) for(const cats of SUBSETS) for(const given of [cats, [...cats].reverse()]) {
    const w = Start.fresh(lang, given);
    made++;
    const tag = `${lang} [${given}]`;
    if(WalletFile.serialize(w) !== WalletFile.serialize(mine(lang, cats))) off.same.push(`${tag}: another wallet than my making of it`);
    const names = Object.keys(w.buckets), total = Object.values(w.categories).reduce((s, c) => s + c.target_pct, 0);
    const wrong = [
      JSON.stringify(Object.keys(w.categories)) !== JSON.stringify(cats) && "the categories are not those chosen, in the app's order",
      names.length !== cats.length && "not one bucket a category",
      cats.some(c => w.buckets[Texts.categoryLabel(w, c)]?.category !== c) && "a bucket is not named after its category in the wallet's language",
      (w.assets.length || w.cash.length || w.transactions.length || w.cash_log.length || w.history.length || Object.keys(w.prices).length) && "it holds something",
      (w.mortgage.amount || w.house.value || w.settings.emergency_target || w.settings.monthly_expenses || w.settings.net_income) && "a loan, a home or a budget is not 0",
      w.settings.language !== lang && "the language is another",
      cats.length && total !== 100 && `the targets add up to ${total}`,
      Object.values(w.categories).some(c => c.target_pct !== Math.round(c.target_pct)) && "a target is no whole percent",
      WalletFile.check(w).length && `it would not open: ${WalletFile.check(w)[0]}`,
      WalletFile.serialize(WalletFile.parse(WalletFile.serialize(w))) !== WalletFile.serialize(w) && "it is not kept by a round trip through the file",
    ].filter(Boolean);
    for(const x of wrong) off.inv.push(`${tag}: ${x}`);
    // two of them share nothing
    const other = Start.fresh(lang, given), text = WalletFile.serialize(other);
    w.settings.fx.USD = 9; w.buckets.x = { category: "equities" }; if(cats.length) w.categories[cats[0]].target_pct = 1;
    if(WalletFile.serialize(other) !== text) off.inv.push(`${tag}: two fresh wallets share a part`);
    // what the logic says of it: numbers, and texts without a number which is none
    const d = Start.fresh(lang, given);
    const copy = Start.fresh(lang, given);
    WalletHistory.upsertSnapshot(copy);
    const surface = { summary: Valuation.summary(d), rows: Valuation.planRows(d), outside: Valuation.outsidePlan(d), positions: Valuation.positions(d), hints: Advice.recommendations(d),
      plan: Plan.contribution(d, 500, true), gaps: PriceHistory.gaps(d), portfolio: WalletHistory.portfolio(d, null), contributed: WalletHistory.contributed(copy),
      snapshot: copy.history, bonds: cats.includes("bonds") ? [Bonds.rows(d), Bonds.totals(d), Bonds.history(d, "PLN")] : null,
      holdings: cats.map(c => Holdings.rows(d, c)),
      buy: cats.includes("equities") ? Plan.purchases(d, "equities", 500) : null, opening: cats.map(c => Instruments.opening(d, c)) };
    surfaces++;
    for(const x of oddNumbers(surface).slice(0, 3)) off.odd.push(`${tag}: ${x}`);
    if(WalletFile.check(copy).length) off.odd.push(`${tag}: with the day's snapshot it would not open`);
  }
  const all = Start.fresh("en");
  if(JSON.stringify(Object.keys(all.categories)) !== JSON.stringify(KNOWN)) off.inv.push("with no list it has not the three known categories");
  let refusals = 0;
  const keysA = {};
  for(const [args, what] of [[["xx", []], "a language the app has not"], [[["en"], []], "a list for a language"], [[{ toString: () => "en" }, []], "a thing which says it is a language"], [["en", { length: 0 }], "a thing with a length for the list"], [["", []], "an empty language"], [[null, []], "no language"], [[5, []], "a number for a language"], [["toString", []], "a language called like something every object has"],
    [["en", ["gems"]], "a category the app does not know"], [["en", ["bonds", "bonds"]], "a category twice"], [["en", "bonds"], "a text for the list"], [["en", null], "nothing for the list"], [["en", ["toString"]], "a category called like something every object has"]]) {
    let r;
    try { r = refused(() => Start.fresh(...args)); } catch(e) { off.refusal.push(`${what}: ends in ${e?.name}: ${e?.message}`); continue; }
    refusals++;
    if(!r.error) off.refusal.push(`${what}: taken`);
    // as built: a category given twice has a key of its own (err_start_twice); the prompt named no key, so any refusal with a whole text counts
    else if(!["err_value_choice", "err_start_twice"].includes(r.error.key) || LANGS.some(l => { const t = I18N.t(l, r.error.key, r.error.vars); return !t || t === r.error.key || /\{[a-z_]+\}/.test(t); })) off.refusal.push(`${what}: refused with ${r.error.key} ${JSON.stringify(r.error.vars)}`);
    else bump(keysA, r.error.key);
  }
  say(!off.same.length && made > 0, `Start.fresh is my making of it: the format's empty wallet, the categories brought in as the settings bring one in, my targets (${made} wallets: 3 languages, 8 sets of categories, each in two orders)` + show(off.same));
  say(!off.inv.length, "it holds nothing, has one bucket a category under its name, whole targets which add up to 100, opens, and is kept by a round trip; two of them share nothing" + show(off.inv));
  say(!off.odd.length && surfaces > 0, `what the logic says of it is numbers: summary, the plan's rows and what is outside it, hints, a plan for 500, the questions of prices, the history, the bonds' tables (${surfaces} wallets)` + show(off.odd));
  say(!off.refusal.length && refusals > 0, `a language or a category the app does not know, one twice, and no list are refused with a refusal which has its text in every language (${refusals} cases: ${JSON.stringify(keysA)})` + show(off.refusal));
}

/** A2. The categories of a project changed in place (`Start.keep`), against my own table of targets. */
function keepSection() {
  const J = JSON.stringify;
  const whole = (e) => LANGS.every(l => { const t = I18N.t(l, e.key, e.vars); return t && t !== e.key && !/{[a-z_]+}/.test(t); });
  const off = [], seen = {};
  let same = 0, moves = 0, refusals = 0, quiet = 0, changes = 0;
  // on an empty project it makes the wallet `Start.fresh` makes, whatever the order given
  for(const lang of LANGS) for(const set of SUBSETS) {
    const a = Start.fresh(lang, []), changed = Start.keep(a, [...set].reverse());
    if(WalletFile.serialize(a) !== WalletFile.serialize(Start.fresh(lang, set)) || changed !== (set.length > 0)) off.push(`${lang} [${set}]: keep on an empty project is not fresh's wallet (changed: ${changed})`);
    same++;
  }
  for(let i = 0; i < Math.ceil(RUNS / 6); i++) {
    const w = Start.fresh(pick(LANGS), pick(SUBSETS));
    for(let s = 0; s < 5; s++) {
      if(rnd() < 0.5 && Object.keys(w.buckets).length) refused(() => Instruments.add(w, { name: `I${s}`, bucket: pick(Object.keys(w.buckets)), currency: "EUR", opening_quantity: 1, price: 10 }));
      if(rnd() < 0.3) Cash.open(w, { name: `Acc ${s}`, amount: 5 });
      if(rnd() < 0.3) Settings.save(w, { settings: { monthly_expenses: 100 * s } });
      if(rnd() < 0.2 && !Object.hasOwn(w.settings.fx, "CHF")) Rates.add(w, "CHF", 0.94);
      const want = pick(SUBSETS), before = J(w), was = JSON.parse(before);
      const had = KNOWN.filter(c => Object.hasOwn(was.categories, c));
      const going = had.filter(c => !want.includes(c));
      const inUse = going.some(c => was.assets.some(x => x.category === c || was.buckets[x.bucket]?.category === c));
      const r = (() => { try { return refused(() => Start.keep(w, want)); } catch(e) { return { broke: e }; } })();
      moves++;
      if(r.broke) { off.push(`run ${i}: keep ends in ${r.broke.message}`); break; }
      if(J(had) === J(want)) { quiet++; bump(seen, "the same set"); if(r.error || r.value !== false || J(w) !== before) off.push(`run ${i}: the same set, yet ${r.error ? "refused" : "something changed"}`); continue; }
      if(inUse) { refusals++; bump(seen, "refused: a category with an instrument goes"); if(!r.error || !whole(r.error) || J(w) !== before) off.push(`run ${i}: a category with an instrument goes: ${r.error ? "refused, the wallet changed or no text" : "taken"}`); continue; }
      if(r.error) { off.push(`run ${i}: [${had}] -> [${want}] refused with ${r.error.key}`); continue; }
      changes++; bump(seen, `changed: ${had.length} -> ${want.length} categories`);
      const sum = want.reduce((t, c) => t + MINE[c][0], 0);
      const shares = want.map(c => Math.round(MINE[c][0] / sum * 100));
      if(shares.length) shares[0] += 100 - shares.reduce((t, x) => t + x, 0);
      const rest = (x) => { const c = JSON.parse(J(x)); delete c.categories; delete c.buckets; return J(c); };
      if(J(Object.keys(w.categories)) !== J(want) || J(want.map(c => w.categories[c].target_pct)) !== J(shares) || r.value !== true) off.push(`run ${i}: [${had}] -> [${want}] left ${J(w.categories)}`);
      if(rest(w) !== rest(was)) off.push(`run ${i}: keep changed something besides the categories and the buckets`);
      if(want.some(c => !Buckets.of(w, c).length) || Object.values(w.buckets).some(b => !Object.hasOwn(w.categories, b.category))) off.push(`run ${i}: a category kept has no bucket, or a bucket is of a category which went`);
      if(Object.keys(was.buckets).some(b => want.includes(was.buckets[b].category) && J(w.buckets[b]) !== J(was.buckets[b]))) off.push(`run ${i}: a bucket of a category which stays changed`);
      if(WalletFile.check(w).length) off.push(`run ${i}: after keep the wallet would not open`);
    }
  }
  console.log(`${moves} changes of the categories of a filled project`); list(seen);
  const lacking = thin(seen, ["the same set", "refused: a category with an instrument goes"], Math.max(1, Math.floor(RUNS / 100)));
  say(!off.length && moves > 0 && changes > 0 && !lacking.length, `Start.keep: on an empty project it makes fresh's wallet (${same} sets); on one which is filled in it brings categories in and takes them out in place, in the app's order with my targets, changes nothing else, refuses a category which holds an instrument and leaves the same set alone (${moves} changes, ${changes} made, ${refusals} refused, ${quiet} of the same set${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off));
}

// ---------------------------------------------------------------- the forms of the accounts and currencies
const NAMES = ["Savings", "  Poduszka ", "Conta à ordem", "", "   ", null, 5, undefined];
const ROLES = ["emergency", "prepay", "home", "other", "savings", undefined, null, "toString"];
const CURRENCIES = ["EUR", "USD", "PLN", "CHF", undefined, "", "eur", "toString"];
const AMOUNTS = [0, "", null, undefined, 1500.129, "250.5", "250,5", -20, 1e308, "abc", NaN, 0.004, "12e2"];
const isNum = (v) => (typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)));

/** B. A new account. */
function accountSection() {
  const off = { open: [], kept: [], after: [] };
  const seen = {};
  let opened = 0, refusedCount = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = rnd() < 0.3 ? WalletFile.parse(example()) : Start.fresh(pick(LANGS), pick(SUBSETS));
    for(let k = upTo(3); k > 0; k--) Cash.open(w, { name: `Earlier ${k}`, role: pick(["other", "emergency"]), currency: "EUR", amount: 10 * k });
    const form = { name: pick(NAMES), role: pick(ROLES), currency: pick(CURRENCIES), amount: pick(AMOUNTS) };
    if(rnd() < 0.5) { form.name = pick(NAMES.slice(0, 3)); form.role = pick(ROLES.slice(0, 4)); form.currency = pick(CURRENCIES.slice(0, 3)); }
    for(const k of Object.keys(form)) if(form[k] === undefined) delete form[k];
    const before = JSON.stringify(w), was = JSON.parse(before);
    // my own reading of the form
    const name = typeof form.name === "string" ? form.name.trim() : "";
    const role = Object.hasOwn(form, "role") ? form.role : "other", currency = Object.hasOwn(form, "currency") ? form.currency : "EUR";
    const blank = !Object.hasOwn(form, "amount") || form.amount === null || form.amount === "";
    const amount = blank ? 0 : form.amount;
    const badKeys = [!name && "warn_name_required", !["emergency", "prepay", "home", "other"].includes(role) && "err_value_choice",
      !["EUR", ...Object.keys(w.settings.fx)].includes(currency) && "err_value_choice",
      !(isNum(amount) && Number.isFinite(Math.round(Number(amount) * 100) / 100) && Math.abs(Number(amount)) < 1e300) && "err_value_number"].filter(Boolean);
    let r;
    try { r = refused(() => Cash.open(w, form)); } catch(e) { off.open.push(`run ${i}: ${JSON.stringify(form)} ends in ${e?.name}: ${e?.message}`); continue; }
    if(badKeys.length) {
      refusedCount++;
      bump(seen, `refused: ${badKeys[0]}`);
      if(!r.error) off.open.push(`run ${i}: ${JSON.stringify(form)} was taken, I refuse it (${badKeys})`);
      else if(!badKeys.includes(r.error.key)) off.open.push(`run ${i}: ${JSON.stringify(form)} refused with ${r.error.key}, mine: ${badKeys}`);
      if(JSON.stringify(w) !== before) off.kept.push(`run ${i}: refused, yet the wallet changed`);
      continue;
    }
    opened++;
    bump(seen, `opened: ${role} in ${currency}`);
    if(r.error) { off.open.push(`run ${i}: ${JSON.stringify(form)} refused with ${r.error.key}, I take it`); continue; }
    const acc = w.cash[w.cash.length - 1], cents = Math.round(Number(amount) * 100) / 100;
    const told = { name: acc.name, role: acc.role, currency: acc.currency, amount: acc.amount };
    if(JSON.stringify(told) !== JSON.stringify({ name, role, currency, amount: cents })) off.open.push(`run ${i}: ${JSON.stringify(form)} made ${JSON.stringify(told)}`);
    if(r.value !== acc) off.open.push(`run ${i}: what it hands back is not the account`);
    if(typeof acc.id !== "string" || !acc.id || was.cash.some(c => c.id === acc.id) || Object.keys(acc).sort().join() !== "amount,currency,id,in_plan,name,role,target_pct" || acc.in_plan !== false || acc.target_pct !== 0) off.open.push(`run ${i}: the account's id or keys, or it is in the plan: ${JSON.stringify(acc)}`);
    const rest = JSON.parse(JSON.stringify(w)); rest.cash.pop();
    if(JSON.stringify(rest) !== before) off.kept.push(`run ${i}: something else of the wallet changed, or the account is not the last, or a movement was logged`);
    if(WalletFile.check(w).length) off.after.push(`run ${i}: with the account the wallet would not open: ${WalletFile.check(w)[0]}`);
    // the account is one like any other: a movement is booked on it, and before one it may change its currency
    if(i % 3 === 0) {
      const other = pick(["EUR", ...Object.keys(w.settings.fx)].filter(c => c !== acc.currency));
      const saved = refused(() => Cash.save(w, w.cash.map(c => c.id === acc.id ? { ...c, currency: other, amount: 77 } : { ...c })));
      if(saved.error || acc.currency !== other || acc.amount !== 77 || w.cash_log.some(l => l.account_id === acc.id)) off.after.push(`run ${i}: the table's save of a new currency and balance: ${saved.error?.key ?? "saved"}, ${JSON.stringify(acc)}`);
      const moved = refused(() => Cash.record(w, { accountId: acc.id, amount: 50 }));
      if(moved.error || acc.amount !== 127 || w.cash_log.filter(l => l.account_id === acc.id).length !== 1) off.after.push(`run ${i}: a deposit on the new account: ${moved.error?.key ?? "booked"}, ${acc.amount}`);
      if(WalletFile.check(w).length) off.after.push(`run ${i}: after a movement the wallet would not open`);
      bump(seen, "then: a new currency by the table, and a deposit");
    }
  }
  console.log(`${RUNS} forms of a new account: ${opened} opened, ${refusedCount} refused`);
  list(seen);
  const lackOpen = thin(seen, ["refused: warn_name_required", "refused: err_value_choice", "refused: err_value_number", "then: a new currency by the table, and a deposit"], Math.max(1, Math.floor(RUNS / 100)));
  say(!off.open.length && opened > 0 && refusedCount > 0 && !lackOpen.length, `Cash.open takes what I take and makes my account, the last one, with an id of its own and no movement logged; it refuses what I refuse, with my key (${opened} opened, ${refusedCount} refused${lackOpen.length ? "; TOO FEW: " + lackOpen.join(", ") : ""})` + show(off.open));
  say(!off.kept.length, "a refusal leaves the wallet as it was, and an opening changes nothing but the list of accounts" + show(off.kept));
  say(!off.after.length, "with the account the wallet opens; the table changes its currency before a movement, and a deposit is booked on it" + show(off.after));
}

/** B2. A currency more. */
function currencySection() {
  const off = { add: [], kept: [], use: [] };
  const seen = {};
  let added = 0, refusedCount = 0;
  const CODES = ["CHF", "chf", " gbp ", "SEK", "EUR", "eur", "USD", "pln", "FRANC", "CH", "", null, 5, "C1F", "toString"];
  const RATES = [0.94, "0.85", 11.2, 0, -1, "x", null, "", 1e400, NaN, 1e-9];
  for(let i = 0; i < Math.ceil(RUNS / 4); i++) {
    const w = Start.fresh(pick(LANGS), pick(SUBSETS));
    const code = pick(CODES), rate = pick(RATES);
    const before = JSON.stringify(w), had = ["EUR", ...Object.keys(w.settings.fx)];
    // as built: the code is not trimmed by the logic (the prompt asked for capitals only; the form trims what is typed)
    const mineCode = typeof code === "string" ? code.toUpperCase() : "";
    const goodCode = /^[A-Z]{3}$/.test(mineCode) && !had.includes(mineCode);
    const goodRate = isNum(rate) && Number(rate) > 0 && Number.isFinite(Number(rate));
    let r;
    try { r = refused(() => Rates.add(w, code, rate)); } catch(e) { off.add.push(`run ${i}: (${JSON.stringify(code)}, ${JSON.stringify(rate)}) ends in ${e?.name}: ${e?.message}`); continue; }
    if(!goodCode || !goodRate) {
      refusedCount++;
      bump(seen, `refused: ${!goodCode ? "the code" : "the rate"}`);
      if(!r.error) off.add.push(`run ${i}: (${JSON.stringify(code)}, ${JSON.stringify(rate)}) was taken, I refuse it`);
      else if(LANGS.some(l => { const t = I18N.t(l, r.error.key, r.error.vars); return !t || t === r.error.key || /\{[a-z_]+\}/.test(t); })) off.add.push(`run ${i}: the refusal ${r.error.key} has no whole text in every language`);
      if(JSON.stringify(w) !== before) off.kept.push(`run ${i}: refused, yet the wallet changed`);
      continue;
    }
    added++;
    bump(seen, "added");
    if(r.error) { off.add.push(`run ${i}: (${JSON.stringify(code)}, ${JSON.stringify(rate)}) refused with ${r.error.key}, I take it`); continue; }
    const want = JSON.parse(before); want.settings.fx[mineCode] = Number(rate);
    if(JSON.stringify(w) !== JSON.stringify(want) || r.value !== mineCode) off.add.push(`run ${i}: (${JSON.stringify(code)}, ${JSON.stringify(rate)}) left ${JSON.stringify(w.settings.fx)} and handed back ${JSON.stringify(r.value)}`);
    if(WalletFile.check(w).length || !Rates.currencies(w).includes(mineCode)) off.use.push(`run ${i}: with ${mineCode} the wallet would not open, or it is not among its currencies`);
    // the currency is one like any other: an account in it, a rate saved, and an instrument of it brought by an import
    const acc = refused(() => Cash.open(w, { name: "In it", currency: mineCode, amount: 10 }));
    const saved = refused(() => Rates.save(w, { [mineCode]: 2 }));
    if(acc.error || saved.error || w.settings.fx[mineCode] !== 2 || WalletFile.check(w).length) off.use.push(`run ${i}: an account in ${mineCode} or the save of its rate: ${acc.error?.key ?? saved.error?.key ?? "the wallet would not open"}`);
  }
  // the import which was refused for the lack of a rate is made once the currency is added
  const w = Start.fresh("en", ["equities"]);
  const x = { date: "2026-11-28", names: { "NOVN.CH": "Novartis" }, cash: [], closed: [], lots: [{ id: "1", ticker: "NOVN.CH", side: "BUY", volume: 2, openPrice: 90, openDate: "2025-07-01", price: 95 }] };
  const first = refused(() => Xtb.apply(w, x));
  Rates.add(w, "chf", 0.94);
  const second = refused(() => Xtb.apply(w, x));
  if(!first.error || second.error || !w.assets.some(a => a.currency === "CHF")) off.use.push(`the import of a share in francs: before the currency ${first.error?.key ?? "made"}, after it ${second.error?.key ?? "made"}`);
  console.log(`${Math.ceil(RUNS / 4)} currencies offered: ${added} added, ${refusedCount} refused`);
  list(seen);
  say(!off.add.length && added > 0 && refusedCount > 0, `Rates.add takes a code of three letters the wallet lacks, in capitals whatever the case typed, with a rate above 0, and refuses the rest with a text of every language (${added} added, ${refusedCount} refused)` + show(off.add));
  say(!off.kept.length, "a refusal leaves the wallet as it was" + show(off.kept));
  say(!off.use.length, "the currency is then one of the wallet's: an account in it, its rate saved, and the import of a share in it, refused before, is made" + show(off.use));
}

/** C. A wallet built from nothing. */
function buildSection() {
  const off = { thrown: [], opens: [], kept: [], odd: [], shares: [] };
  const seen = {};
  let steps = 0, wallets = 0, imports = 0;
  const DAYS = ["2023-05-10", "2024-01-15", "2025-02-03", "2025-11-11"];
  for(let i = 0; i < Math.ceil(RUNS / 5); i++) {
    const w = Start.fresh(pick(LANGS), pick(SUBSETS));
    wallets++;
    for(let s = 0; s < 14; s++) {
      const buckets = Object.keys(w.buckets), currencies = ["EUR", ...Object.keys(w.settings.fx)];
      const kind = pick(["account", "account", "instrument", "instrument", "opening", "buy", "sell", "deposit", "budget", "import", "rates", "snapshot", "bonds", "holdings", "bond", "genericbond"]);
      const before = JSON.stringify(w), had = new Set(w.assets.map(a => a.id));
      let r;
      try {
        r = refused(() => {
          if(kind === "account") return Cash.open(w, { name: pick(["Savings", "Pot", ""]), role: pick(["emergency", "prepay", "home", "other"]), currency: pick(currencies), amount: pick([0, 1200, 53.5]) });
          if(kind === "instrument") return Instruments.add(w, { name: pick(["Fund", "EDO0134", "Gold", ""]), ticker: pick(["", "ABC"]), bucket: pick([...buckets, "nowhere"]), currency: pick(currencies), opening_quantity: pick([0, 3, 0.5]), price: pick([0, 10, 104.5]) });
          if(kind === "opening") { const c = pick(KNOWN); const rows = Instruments.opening(w, c); return Instruments.saveOpening(w, c, rows.map(x => ({ ...x, bought: pick([null, ...DAYS]), paid: pick([null, 9.5, 0]) }))); }
          if(kind === "buy" || kind === "sell") return Transactions.record(w, { assetId: pick([...w.assets.map(a => a.id), "none"]), type: kind, quantity: pick([1, 2.5]), price: pick([10, 99]), fee: pick([0, 1]), date: pick(DAYS) });
          if(kind === "deposit") return Cash.record(w, { accountId: pick([...w.cash.map(c => c.id), "none"]), amount: pick([100, -30, 0]), date: pick(DAYS) });
          if(kind === "budget") return Settings.save(w, { settings: { emergency_target: pick([0, 5000]), monthly_expenses: pick([0, 1500]), net_income: pick([0, 2500]) } });
          if(kind === "rates") return Rates.add(w, pick(["CHF", "chf", "GBP", "EUR", "USD", "PLN", "PLN", "franc", ""]), pick([0.94, 0.85, 0, "x"]));
          if(kind === "snapshot") return WalletHistory.upsertSnapshot(w);
          if(kind === "holdings") { // the one table of a category: the amount paid, in the currency chosen, on a day
            const c = pick(KNOWN);
            return Holdings.save(w, c, Holdings.rows(w, c).map(x => ({ ...x, units: pick([x.units, 3, 0, "x"]), bought: pick([x.bought, null, ...DAYS, "2999-01-01"]), paid: pick([x.paid, null, 5000, 0, -1]), paid_currency: pick([x.paid_currency, "EUR", "PLN", "USD", "XYZ"]) })), "2026-11-28");
          }
          if(kind === "bond") return Bonds.add(w, { kind: pick(["EDO", "COI", "TOS", "XYZ"]), bought: pick(DAYS), units: pick([1, 5, 2.5, ""]), amount: pick(["", 1000]) }, "2026-11-28");
          if(kind === "genericbond") return Bonds.addGeneric(w, { type: pick(["government", "bill", "other", "EDO"]), name: pick(["Gov", "Bill", "", "Gov"]), currency: pick([...currencies, "GBP"]), bought: pick(DAYS), units: pick([1, 3, 0.5, ""]), price: pick([100, 0, -1, "", "x"]), maturity: pick(["", "2031-01-01", "2020-01-01", "soon"]), bucket: pick([...buckets, "", "nowhere"]) }, "2026-11-28");
          if(kind === "bonds") return Bonds.save(w, Bonds.rows(w).map(x => ({ ...x, paid: pick([100, null]), bought: pick([null, ...DAYS]) })));
          return Xtb.apply(w, { date: "2026-11-28", names: { "NEW.DE": "New Fund", "NKE.US": "Nike" }, cash: [{ type: "Deposit", ticker: "", date: "2024-01-15", amount: 500, id: "1", comment: "" }], closed: [],
            lots: [{ id: "7", ticker: pick(["NEW.DE", "NKE.US", "LYQ2.DE"]), side: "BUY", volume: 2, openPrice: 20, openDate: "2025-02-03", price: 21 }] });
        });
      }
      catch(e) { off.thrown.push(`wallet ${i}, step ${s} (${kind}): ends in ${e?.name}: ${String(e?.message).slice(0, 120)}`); break; }
      steps++;
      bump(seen, `${kind}: ${r.error ? "refused (" + r.error.key + ")" : "made"}`);
      if(r.error) { if(JSON.stringify(w) !== before) off.kept.push(`wallet ${i}, step ${s} (${kind}): refused with ${r.error.key}, yet the wallet changed`); continue; }
      // an import adds instruments to the equities, whatever they are (an ETF of bonds too) and whatever else the wallet keeps
      if(kind === "import") {
        imports++;
        for(const a of w.assets.filter(a => !had.has(a.id) && a.category !== "equities")) off.shares.push(`wallet ${i}, step ${s} (import): the new instrument ${a.ticker} went among the ${a.category}`);
      }
      const found = WalletFile.check(w);
      if(found.length) { off.opens.push(`wallet ${i}, step ${s} (${kind}): the wallet would not open: ${found[0]}`); break; }
      try { WalletFile.parse(WalletFile.serialize(w)); } catch(e) { off.opens.push(`wallet ${i}, step ${s} (${kind}): its file does not open: ${String(e.message).slice(0, 100)}`); break; }
      for(const x of oddNumbers({ summary: Valuation.summary(w), hints: Advice.recommendations(w), plan: Plan.contribution(w, 300, true) }).slice(0, 2)) off.odd.push(`wallet ${i}, step ${s} (${kind}): ${x}`);
    }
  }
  console.log(`${wallets} wallets built from nothing, ${steps} changes`);
  list(seen);
  const KINDS = ["account", "instrument", "opening", "buy", "sell", "deposit", "budget", "import", "rates", "snapshot", "bonds", "holdings", "bond"];
  const lacking = thin(Object.fromEntries(Object.entries(seen).filter(([k]) => k.endsWith(": made")).map(([k, c]) => [k.split(":")[0], c])), KINDS, Math.max(1, Math.floor(wallets / 30)));
  say(!off.thrown.length && steps > 0 && !lacking.length, `every change of the app's own logic on a wallet built from nothing is made or refused, and ends in nothing else (${steps} changes of ${wallets} wallets, each of ${KINDS.length} kinds made at least ${Math.max(1, Math.floor(wallets / 30))} times${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off.thrown));
  say(!off.opens.length, "after every change the wallet opens, as a wallet and as a file" + show(off.opens));
  say(!off.kept.length, "a refused change leaves it as it was" + show(off.kept));
  say(!off.odd.length, "and what the logic says of it stays numbers" + show(off.odd));
  say(!off.shares.length && imports > 0, `an import never puts a new instrument anywhere but among the equities, the fund of bonds LYQ2.DE too, in a wallet which keeps bonds or not (${imports} imports made)` + show(off.shares));
}

/** D. The store with a wallet which is in no file yet. */
async function storeSection() {
  function world() {
    const w = { writes: [], downloads: [], timers: new Map(), saveAs: null, file: null };
    let id = 0, modified = 0;
    const stampNow = () => ({ modified, size: w.file?.length ?? 0 });
    const LocalFile = {
      sameStamp: (a, b) => !!a && !!b && a.modified === b.modified && a.size === b.size,
      open: async () => null, reopen: async () => null, permit: async () => true, stamp: async () => stampNow(), canWrite: () => true,
      write: async (h, text) => { w.writes.push(text); w.file = text; modified++; return stampNow(); },
      download: (text, name) => w.downloads.push({ text, name }),
      saveAs: async (text, name) => { if(!w.saveAs) return null; w.asked = name; w.file = text; modified++; return w.saveAs === "handle" ? { handle: { name: "mine.json" }, name: "mine.json", stamp: stampNow() } : { name: "mine.json" }; },
    };
    const globals = { LocalFile, setTimeout: (fn) => { w.timers.set(++id, fn); return id; }, clearTimeout: (t) => w.timers.delete(t),
      fetch: async () => ({ text: async () => example() }) };
    const { ctx, run, ...modules } = loadCore(["store.js"], globals);
    Object.assign(w, modules);
    w.Store = run("Store");
    w.tick = async () => { const due = [...w.timers.values()]; w.timers.clear(); await Promise.all(due.map(fn => fn())); };
    return w;
  }
  const off = [];
  const want = (good, what, detail = "") => { if(!good) off.push(`${what}${detail ? ": " + JSON.stringify(detail) : ""}`); };
  let checks = 0;
  const brief = (st) => ({ kind: st.source.kind, name: st.source.name, status: st.status, unsaved: st.unsaved, inPlace: st.canSaveInPlace });
  for(const mode of ["handle", "download only"]) {
    const w = world(), S = w.Store;
    const made = w.Start.fresh("pl", ["equities", "bonds"]), text = w.WalletFile.serialize(made);
    S.openNew(made);
    let st = S.state();
    want(st.source.kind === "new" && st.source.name === "" && st.status === "dirty" && st.unsaved === true && st.canSaveInPlace === false && S.unsaved() === true, `${mode}: a new wallet is of the kind "new", has no name, and is unsaved from the start`, brief(st));
    want(w.WalletFile.serialize(S.get()) === text && S.get() !== made, `${mode}: the store holds the wallet made, as a copy of its own`);
    made.settings.fx.USD = 7;
    want(w.WalletFile.serialize(S.get()) === text, `${mode}: what is done to the wallet handed over afterwards does not reach the open one`);
    want(w.timers.size === 0 && !w.writes.length && !w.downloads.length, `${mode}: opening it writes nothing and waits for nothing`, [w.timers.size, w.writes.length]);
    w.Cash.open(S.get(), { name: "Poduszka", role: "emergency", currency: "PLN", amount: 100 });
    want(S.changed().length === 0 && S.state().status === "dirty" && S.unsaved() && w.timers.size === 0, `${mode}: a change is accepted, stays unsaved, and no save is planned`, brief(S.state()));
    S.get().assets.push({ id: "bad", name: "Bad", category: "equities", bucket: "nowhere", currency: "XXX", price: 1 });
    const found = S.changed();
    want(found.length > 0 && !S.get().assets.length && S.get().cash.length === 1, `${mode}: a change with which the wallet would not open is refused and undone, back to the last accepted`, found.slice(0, 1));
    checks += 6;
    // a wallet which would not open is not taken, and the one which was open stays
    const held = w.WalletFile.serialize(S.get());
    let threw = false;
    try { S.openNew({ ...w.Start.fresh("en"), assets: [{ id: "x", name: "X", category: "equities", bucket: "nowhere", currency: "XXX", price: 1 }] }); } catch(e) { threw = true; }
    want(threw && w.WalletFile.serialize(S.get()) === held && S.state().source.kind === "new", `${mode}: a wallet which would not open is not opened as new, and the open one stays`, [threw, brief(S.state())]);
    checks++;
    if(mode === "handle") {
      want(await S.saveAsLocal() === false && S.state().source.kind === "new" && S.unsaved(), "a save as a file which is given up leaves it new and unsaved", brief(S.state()));
      w.saveAs = "handle";
      const ok = await S.saveAsLocal();
      st = S.state();
      want(ok === true && st.source.kind === "local" && st.source.name === "mine.json" && st.status === "saved" && !st.unsaved && st.canSaveInPlace && w.file === w.WalletFile.serialize(S.get()), "saved as a file it is a local file of that name, saved, and what the file holds is the wallet", brief(st));
      w.Cash.open(S.get(), { name: "Druga", role: "other", currency: "EUR", amount: 5 });
      S.changed();
      want(w.timers.size === 1 && S.state().status === "dirty", "a change after that plans a save", [w.timers.size, S.state().status]);
      await w.tick();
      want(w.writes.length === 1 && w.writes[0] === w.WalletFile.serialize(S.get()) && S.state().status === "saved" && !S.unsaved(), "which writes the file by itself", [w.writes.length, S.state().status]);
      checks += 4;
    }
    else {
      await S.download(); // the sealing may take its moment: a download is awaited
      st = S.state();
      want(w.downloads.length === 1 && w.downloads[0].text === w.WalletFile.serialize(S.get()) && st.status === "saved" && !st.unsaved && !st.canSaveInPlace, "a download hands the wallet over and it counts as saved", brief(st));
      w.Cash.open(S.get(), { name: "Druga", role: "other", currency: "EUR", amount: 5 });
      S.changed();
      want(S.unsaved() && S.state().status === "dirty" && w.timers.size === 0, "a change after that is unsaved again, and nothing writes by itself", brief(S.state()));
      w.saveAs = "no handle";
      const ok = await S.saveAsLocal();
      want(ok === true && !S.unsaved() && S.state().status === "saved", "a save as a file in a browser which gives no handle counts as saved too", brief(S.state()));
      await S.openExample("en");
      want(S.state().source.kind === "example" && !S.unsaved(), "the example opened after it takes its place", brief(S.state()));
      checks += 4;
    }
  }
  say(!off.length && checks > 0, `Store.openNew: unsaved from the start, a copy of its own, nothing written by itself until it is a file; saved by a download or as a file, which is then written after a change; a broken wallet not taken (${checks} looks)` + show(off));
}

/**
 * E. The prices of the last step (`Start.contents(data, on).prices`, `instruments`, and the net worth, the one number the
 * day `on` reaches) against my own count of a wallet made of instruments, some of them Polish bonds counted from their rates.
 * The count is written here from the wallet alone: the quantities of `Transactions.quantities`, the price of a position the
 * bond's `Series.price` where it gives a number and the price entered where not.
 */
function pricesSection() {
  const today = Dates.today();
  const seen = {}, off = [];
  const days = [null, null, "2021-01-01", "2024-06-01", today, Dates.addDays(today, 30)];
  const kinds = SUBSETS.filter(s => s.length);
  for(let r = 0; r < RUNS; r++) {
    const cats = pick(kinds);
    const d = Start.fresh("en", cats, "EUR", Parts.usual);
    const bucketOf = (c) => Object.keys(d.buckets).find(b => d.buckets[b].category === c);
    for(let i = upTo(7); i > 0; i--) {
      const category = pick(cats);
      const metal = category === "metals";
      const symbol = pick([undefined, undefined, "NKE.US", "GALP.LS", "AAPL.US", "", "a b"]);
      const made = refused(() => Instruments.add(d, {
        name: `I${r}_${i}`, ticker: metal ? pick(["XAU", "XAG", "FOO", ""]) : pick(["", "NKE", "GALP"]), bucket: bucketOf(category),
        currency: pick(["EUR", "USD", "PLN"]), opening_quantity: pick([0, 0, 1, 2.5, 10]), price: pick([0, 0, 3.5, 120]),
        unit: metal ? pick(["oz", "g"]) : "pcs", price_symbol: symbol === "a b" ? undefined : symbol,
      }));
      if(made.error) { bump(seen, "an instrument refused"); continue; }
      if(symbol === "a b") d.assets.at(-1).price_symbol = symbol; // the form refuses it; a file may hold it
    }
    // a purchase gives a quantity (and a price, where it has one), a sale of what was held takes it away
    for(const a of d.assets) {
      const t = rnd();
      if(t < 0.2) refused(() => Transactions.record(d, { assetId: a.id, type: "buy", quantity: pick([1, 3]), price: pick([0, 0, 15]) }));
      else if(t < 0.4 && a.opening_quantity > 0) refused(() => Transactions.record(d, { assetId: a.id, type: "sell", quantity: a.opening_quantity, price: 0 }));
    }
    // a Polish bond, mostly with rates, and the price it was entered with sometimes 0
    if(cats.includes("bonds") && rnd() < 0.45) {
      const bond = refused(() => Bonds.add(d, { kind: "EDO", bought: pick(["2023-06-01", "2024-01-01", "2025-03-15", Dates.addDays(today, -5)]), units: pick([1, 5, 10]), bucket: bucketOf("bonds") }, today));
      if(bond.error) bump(seen, "a bond refused");
      else if(rnd() < 0.75) Bonds.saveRates(d, bond.value.id, pick([[5], [5, 4], [6.5, 3, 2]]));
    }
    const on = pick(days);
    for(const a of d.assets) if(Series.price(a, on) !== null && rnd() < 0.5) a.price = 0;
    // my count
    const q = Transactions.quantities(d);
    const priceOf = (a) => Series.price(a, on) ?? Number(a.price || 0);
    const held = d.assets.filter(a => q[a.id] > 0);
    const missing = held.filter(a => !(priceOf(a) > 0)).length;
    // my count of who can be asked about: a metal of the list (by its ticker), or any instrument with a symbol of the shape CODE.EXCHANGE in capitals
    const isMetal = (a) => a.category === "metals" && ["XAU", "XAG"].includes(String(a.ticker).trim().toUpperCase());
    const asked = (a) => isMetal(a) || /^[A-Z0-9-]{1,15}\.[A-Z0-9]{1,10}$/.test(a.price_symbol);
    const askable = held.filter(asked);
    const first = Object.keys(d.categories).find(c => askable.some(a => a.category === c)) ?? null;
    const worth = d.assets.reduce((sum, a) => sum + q[a.id] * Rates.toBase(d, priceOf(a), a.currency), 0);
    const got = Start.contents(d, on);
    const mine = { missing, askable: askable.length, first };
    const wrong = [
      JSON.stringify(got.prices) !== JSON.stringify(mine) && `${JSON.stringify(got.prices)} for my ${JSON.stringify(mine)}`,
      got.instruments !== d.assets.length && `instruments ${got.instruments} for my ${d.assets.length}`,
      !(Math.abs(got.net_worth - worth) <= 1e-6 * Math.max(1, Math.abs(worth))) && `net worth ${got.net_worth} for my ${worth} on ${on}`,
    ].filter(Boolean);
    if(wrong.length) off.push(`wallet ${r}, on ${on}: ${wrong.join("; ")}`);
    const rated = held.filter(a => Series.price(a, on) !== null);
    const categoriesAsked = new Set(askable.map(a => a.category)).size;
    const classes = {
      "something held has no price": missing > 0, "something held can be asked about": askable.length > 0, "nothing to ask: the category is null": first === null,
      "a bond held and counted from its rates": rated.length > 0, "a bond counted from its rates, its own price 0": rated.some(a => !(a.price > 0)),
      "a bond counted from its rates on a day which is not today": rated.length > 0 && on !== null && on !== today,
      "no longer held, with no price": d.assets.some(a => !(q[a.id] > 0) && !(priceOf(a) > 0)), "no longer held, to ask about": d.assets.some(a => !(q[a.id] > 0) && asked(a)),
      "held with no way to ask": held.some(a => !asked(a)), "held with a symbol of a space": held.some(a => a.price_symbol === "a b"),
      "the first to ask is not the wallet's first category": first !== null && first !== Object.keys(d.categories)[0], "two categories to ask about": categoriesAsked > 1,
      "a held metal of a known ticker": held.some(isMetal), "a quantity from a purchase": d.transactions.some(t => t.type === "buy" && q[t.asset_id] > 0),
    };
    for(const [k, v] of Object.entries(classes)) if(v) bump(seen, k);
  }
  console.log(`${RUNS} wallets of instruments, counted twice`); list(seen);
  const lacking = thin(seen, ["something held has no price", "something held can be asked about", "nothing to ask: the category is null", "a bond held and counted from its rates", "a bond counted from its rates, its own price 0",
    "a bond counted from its rates on a day which is not today", "no longer held, with no price", "no longer held, to ask about", "held with no way to ask", "held with a symbol of a space",
    "the first to ask is not the wallet's first category", "two categories to ask about", "a held metal of a known ticker", "a quantity from a purchase"], Math.max(1, Math.floor(RUNS / 50)));
  say(!off.length && !seen["an instrument refused"] && !lacking.length, `the prices of the last step are my count of what is held without a price, of what can be asked about, and of the category asked first, and the net worth on the day given is mine (${RUNS} wallets${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off));
}

/**
 * F. The newest close: made-up answers of the price service given to `PriceHistory.takeAll` over wallets of shares and metals,
 * and the rule written here: an instrument whose price is not above 0 takes the newest close of an answer and the day of it, a
 * price above 0 only when it has no day or the close is later than its day, and the history keeps every close the answer gave.
 * The days of the rows and of the prices are laid out from the last day the questions ask for.
 */
function newestCloseSection() {
  const seen = {}, off = [];
  const ROWS = [[-90, -60], [-30, -3], [-2, -1], [-1], [0], [-3, 0], [], [-500, -300], [1], [-60], [-1, 0, 1, 3], [-10, -5, -1], [-500, -200, 0]];
  const millionth = (x) => Math.round((x + Math.sign(x) * 1e-12) * 1e6) / 1e6;
  /** What a close of an answer is as the wallet keeps it (docs/prices.md): a metal's in cents, divided by the units of the quotation; null for none. */
  const closeOf = (text, metal, units) => {
    if(typeof text !== "string" || !/^\d+(\.\d+)?$/.test(text)) return null;
    const cents = metal ? Math.round(Number(text) * 100) / 100 : Number(text);
    const kept = units === 1 ? cents : millionth(cents / units);
    return kept > 0 && kept <= 1e12 ? kept : null;
  };
  /** The close an instrument has on a day in every answer which has a row for that day: the same one, so that a later answer written over an earlier one shows. */
  const closeText = (id, day) => String(10 + ([...(id + day)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % 400) / 4);
  for(let r = 0; r < RUNS; r++) {
    const d = Start.fresh("en", ["equities", "metals"], "EUR", Parts.usual);
    const bucketOf = (c) => Object.keys(d.buckets).find(b => d.buckets[b].category === c);
    for(let i = 1 + upTo(5); i > 0; i--) {
      const metal = rnd() < 0.4;
      Instruments.add(d, { name: `A${r}_${i}`, ticker: metal ? pick(["XAU", "XAG", "FOO"]) : "", bucket: bucketOf(metal ? "metals" : "equities"), currency: "EUR", opening_quantity: 1,
        price: pick([0, 0, 0, 12.5, 0.0001, 300]), unit: metal ? pick(["oz", "g"]) : "pcs", price_symbol: metal ? undefined : pick(["AAA.US", "BBB.WAR", "", "CCC.XETRA"]) });
    }
    const anchor = PriceHistory.gaps(d).list.find(x => !x.skip && x.kind !== "rates")?.until;
    if(!anchor) { bump(seen, "a wallet nothing is asked of"); continue; }
    for(const a of d.assets) a.price_updated = pick([null, -200, -40, -1, 0, 1, 30].map(n => n === null ? null : Dates.addDays(anchor, n)));
    // what each instrument should come to, and every close the answers gave it
    const mine = new Map(d.assets.map(a => [a.id, { price: a.price, day: a.price_updated, units: a.quote_units ?? 1, closes: {} }]));
    const answers = PriceHistory.gaps(d).list.filter(x => !x.skip && x.kind !== "rates").map(question => {
      const rows = pick(ROWS).map(n => {
        const day = Dates.addDays(anchor, n), text = closeText(question.asset_id, day);
        return [day, rnd() < 0.5 ? "" : text, rnd() < 0.85 ? text : pick(["", "n/a"])];
      }).sort(() => rnd() - 0.5);
      return { question, rows };
    });
    for(const { question, rows } of answers) {
      const s = mine.get(question.asset_id), metal = question.metal === true;
      // a row of a day of a weekend is left out, as no price of one is kept
      const weekday = (day) => { const n = new Date(day + "T00:00:00Z").getUTCDay(); return n >= 1 && n <= 5; };
      const sound = rows.filter(([day]) => day >= question.since && day <= question.until && weekday(day))
        .map(([day, , close]) => [day, closeOf(close, metal, s.units)]).filter(([, close]) => close !== null);
      const newest = sound.reduce((m, row) => !m || row[0] > m[0] ? row : m, null);
      for(const [day, close] of sound) s.closes[day] = close;
      if(!rows.length) bump(seen, "an answer with no rows");
      else if(!newest) bump(seen, "an answer with rows and no close of the period");
      bump(seen, metal ? "an answer about a metal" : "an answer about a share");
      if(metal && s.units !== 1) bump(seen, "an answer about a metal held in grams");
      if(rows.some(([day]) => day > question.until)) bump(seen, "an answer with a row after the last day asked");
      if(rows.some(([day]) => day < question.since)) bump(seen, "an answer with a row before the first day asked");
      if(!newest) continue;
      const [day, close] = newest;
      const has = s.price > 0;
      if(!has && !s.day) bump(seen, "no price, no day: takes the close");
      if(!has && s.day && day > s.day) bump(seen, "no price, a day before the close: takes the close");
      if(!has && s.day && day === s.day) bump(seen, "no price, the close on its day: takes the close");
      if(!has && s.day && day < s.day) bump(seen, "no price, a day after the close: takes the close");
      if(has && !s.day) bump(seen, "a price above 0 and no day: takes the close");
      if(has && s.day && day > s.day) bump(seen, "a price above 0, the close later than its day: takes the close");
      if(has && s.day && day === s.day) bump(seen, "a price above 0, the close on its day: keeps the price");
      if(has && s.day && day < s.day) bump(seen, "a price above 0, the close before its day: keeps the price");
      if(!has || !s.day || day > s.day) { s.price = close; s.day = day; }
    }
    const back = PriceHistory.takeAll(d, answers);
    if(back.results.some(x => x.used === false)) { off.push(`wallet ${r}: an answer was not used though no purchase is paid`); continue; }
    bump(seen, "a wallet taken");
    for(const a of d.assets) {
      const s = mine.get(a.id), stored = d.prices[a.id] ?? {};
      if(a.price !== s.price || (a.price_updated ?? null) !== (s.day ?? null)) off.push(`wallet ${r}, ${a.name}: price ${a.price} of ${a.price_updated}, mine ${s.price} of ${s.day}`);
      const days = Object.keys(stored).sort();
      if(days.join() !== Object.keys(s.closes).sort().join() || days.some(day => stored[day][1] !== s.closes[day])) off.push(`wallet ${r}, ${a.name}: the closes kept are ${days.length} (${days.slice(0, 3)}), mine ${Object.keys(s.closes).length}`);
    }
  }
  console.log(`${RUNS} wallets of shares and metals given made-up answers`); list(seen);
  const need = ["a wallet taken", "an answer with no rows", "an answer with rows and no close of the period", "an answer about a metal", "an answer about a share", "an answer about a metal held in grams",
    "an answer with a row after the last day asked", "an answer with a row before the first day asked", "no price, no day: takes the close", "no price, a day before the close: takes the close",
    "no price, the close on its day: takes the close", "no price, a day after the close: takes the close", "a price above 0 and no day: takes the close",
    "a price above 0, the close later than its day: takes the close", "a price above 0, the close on its day: keeps the price", "a price above 0, the close before its day: keeps the price"];
  const lacking = thin(seen, need, Math.max(1, Math.floor(RUNS / 50)));
  say(!off.length && !lacking.length, `the newest close of an answer is the price of an instrument with no price (and the day of the close), and of one with a price only when it is later than its day; the history keeps every close given (${seen["a wallet taken"] || 0} wallets${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off));
}

freshSection();
keepSection();
accountSection();
currencySection();
buildSection();
pricesSection();
newestCloseSection();
storeSection().then(done);
