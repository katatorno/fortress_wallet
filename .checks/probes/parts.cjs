// .checks/probes/parts.cjs
//
// The parts of a project (the cash accounts, the emergency fund, the home with its loan), held to a count of their own: random wallets
// filled by the app's own changes (accounts of every role and their movements, the target and the monthly expenses, the home and the
// loan, events), then random sequences of `Parts.add`, `Parts.remove`, `Parts.keep`, `Start.keep`, `Settings.addCategory`, a new account
// and a change of the role of one, with each part filled and emptied between them. After every step the file opens and a round trip
// keeps it; a part leaves exactly when my own reading of the file says it holds nothing (and the refusal names it, in every language,
// and changes nothing); every account counts in exactly the parts its role needs, in my own table of the roles and not the app's; an
// account is made, or a role given, exactly when the project keeps every part the role needs (the roles `Cash.roles` offers); a
// change of the parts alone leaves the numbers (`Valuation.summary`, the plan) as they were; a category brought in by the plus has
// the target my own rule gives; a file of version 12, which names no part, opens as a project which keeps all three; and a file of
// version 13, which knows the cash accounts and the loan, opens with the emergency fund brought in (and the loan, where an account
// of the prepayment pot or the home fund is in it), as the same wallet to the last digit.
// usage: node .checks/probes/parts.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 370037 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const { Start, Cash, Mortgage, Settings, WalletFile, Rules, I18N, Valuation, Plan, Parts, Categories, Texts } = core;
const J = JSON.stringify;
const canon = (v) => J(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
const bump = (t, k) => { t[k] = (t[k] || 0) + 1; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const refused = (fn) => { try { return { value: fn() }; } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; return { error: e }; } };
const LANGS = ["en", "pl", "pt"], KNOWN = [...Categories.ids], PARTS = [...Parts.ids];
const SUBSETS = Array.from({ length: 8 }, (_, m) => KNOWN.filter((_, i) => m & (1 << i)));
const PART_LISTS = Array.from({ length: 1 << PARTS.length }, (_, m) => PARTS.filter((_, i) => m & (1 << i)));
const whole = (e) => LANGS.every(l => { const t = I18N.t(l, e.key, e.vars); return t && t !== e.key && !/{[a-z_]+}/.test(t); });

/** My own table of the roles of an account and the parts each needs: not `Parts.roleNeeds`, which it is held against. */
const ROLE_IDS = ["emergency", "prepay", "home", "other"];
const NEEDS = { emergency: ["emergency"], prepay: ["cash", "loan"], home: ["cash", "loan"], other: ["cash"] };
const needsOf = (role) => NEEDS[role] ?? NEEDS.other;
/** Whether the wallet's own list of parts keeps every part a role needs, and the first it lacks (how the refusal names it). */
const allowed = (w, role) => needsOf(role).every(id => w.parts.includes(id));
const lackedBy = (w, role) => needsOf(role).find(id => !w.parts.includes(id));
const labelOf = (w, id) => Texts.tr(w, Parts.nameKey(id));
/** Whether a refusal is the one of a project which lacks a part: `err_part_off`, naming the first part which is missing, whole in every language. */
const isOff = (e, w, id) => !!e && e.key === "err_part_off" && e.vars.part === labelOf(w, id) && whole(e);

/** My own reading of the file: what a part holds, not asking `Parts.holds`. */
function holds(w, id) {
  const mine = w.cash.filter(c => needsOf(c.role).includes(id)).map(c => c.id);
  if(mine.length || w.cash_log.some(l => mine.includes(l.account_id) || (id === "cash" && !w.cash.some(c => c.id === l.account_id)))) return true;
  if(id === "cash") return false;
  if(id === "emergency") return !!(Number(w.settings.emergency_target) || Number(w.settings.monthly_expenses));
  const h = w.house, m = w.mortgage, blank = m.bank_payment === null || m.bank_payment === undefined || String(m.bank_payment).trim() === "";
  return !!(Number(h.purchase_price) || Number(h.value) || Number(h.deposit_paid) || Number(m.amount) || !blank || m.events.length);
}
const LOAN_FIELDS = { rate_pct: 3.2, term_months: 120, first_payment_date: "2027-01-01", prepayment_fee_pct: 1, default_mode: "reduce_term" };
/** The home and the loan filled by the app's own change, and sometimes a statement of the bank. */
function fillLoan(w) {
  const price = 50000 + P.int(250000), deposit = Math.floor(price * rnd() / 2);
  refused(() => Mortgage.save(w, { purchase_price: price, value: price, deposit_paid: deposit, deed_date: null },
    { amount: Math.floor((price - deposit) * (0.5 + rnd() / 2)), bank_payment: rnd() < 0.5 ? "" : 500 + P.int(500), ...LOAN_FIELDS }));
  if(rnd() < 0.5) refused(() => Mortgage.bookStatement(w, { date: "2027-02-01", amount: 900, interest: 200, principal: 700 }));
}
/** The target and the monthly expenses of the emergency fund, typed the way the page saves them. */
const fillBudget = (w, expenses) => refused(() => Settings.save(w, { settings: { emergency_target: 1000 + P.int(9000), monthly_expenses: expenses } }));
/** A project filled by the app's own changes: accounts of every role the project can give, with movements, the budget, the home and the loan, an event. */
function filled(lang, set, parts, faults) {
  const w = Start.fresh(lang, set, "EUR", parts);
  for(let k = 0, n = P.int(5); k < n; k++) {
    const role = pick(ROLE_IDS);
    const made = refused(() => Cash.open(w, { name: `Acc ${k}`, role, currency: "EUR", amount: P.int(500) }));
    if(!!made.value !== allowed(w, role)) faults.push(`${lang} [${parts}] a new account of the role ${role} ${made.value ? "was made" : `was refused: ${made.error?.key}`}`);
    if(made.value && rnd() < 0.6) refused(() => Cash.add(w, made.value.id, P.int(200) - 50));
  }
  if(w.parts.includes("emergency") && rnd() < 0.6) fillBudget(w, rnd() < 0.5 ? 0 : 500 + P.int(1500));
  if(w.parts.includes("loan") && rnd() < 0.7) fillLoan(w);
  return w;
}
/** Closes the accounts at 0: the balance brought to 0 by a movement, then the account, as the page does. */
const closeAll = (w, accounts) => { for(const a of accounts) refused(() => { Cash.add(w, a.id, -a.amount); Cash.close(w, a.id); }); };
/** Empties a part the way the page does: the accounts which belong to it closed at 0, the budget saved with 0, the loan saved with 0 and its events deleted. */
function empty(w, id) {
  closeAll(w, w.cash.filter(a => needsOf(a.role).includes(id)));
  if(id === "emergency") refused(() => Settings.save(w, { settings: { emergency_target: 0, monthly_expenses: 0 } }));
  if(id === "loan") {
    refused(() => Mortgage.deleteEvents(w, w.mortgage.events.map(e => e.id)));
    refused(() => Mortgage.save(w, { purchase_price: 0, value: 0, deposit_paid: 0, deed_date: null }, { amount: 0, bank_payment: "", ...LOAN_FIELDS }));
  }
}
const numbers = (w) => J([Valuation.summary(w), Plan.contribution(w, 500, true)]);
/** The wallet without the list of parts and without the keys given in `also`: what a change of the parts must leave as it was. */
const without = (w, also = []) => { const o = JSON.parse(J(w)); for(const key of ["parts", ...also]) delete o[key]; return canon(o); };
/** Every row of the table of the accounts as the page sends it, the role of one account given. */
const rowsOf = (w, id, role) => w.cash.map(c => ({ id: c.id, name: c.name, role: c.id === id ? role : c.role, currency: c.currency || "EUR", amount: c.amount }));

/** A. Sequences of changes of the parts, the accounts and the categories on filled projects. */
function sequenceSection() {
  const off = [], seen = {}, faults = [];
  let steps = 0;
  const bad = (i, k, what) => off.push(`run ${i} step ${k}: ${what}`);
  for(let i = 0; i < Math.ceil(RUNS / 4); i++) {
    const lang = pick(LANGS), w = filled(lang, pick(SUBSETS), pick(PART_LISTS), faults);
    for(let k = 0; k < 8; k++) {
      steps++;
      const before = J(w), was = JSON.parse(before), nums = numbers(w);
      const act = pick(["add", "add", "remove", "remove", "keep", "keep", "plus", "empty", "empty", "fill", "fill", "open", "open", "role", "startkeep"]);
      const id = pick(PARTS), had = Parts.list(w);
      let tag = act, partsOnly = false;
      if(act === "add") {
        const r = refused(() => Parts.add(w, id)); partsOnly = true;
        if(r.error) bad(i, k, `add ${id} refused with ${r.error.key}`);
        else if(r.value !== !had.includes(id) || J(Parts.list(w)) !== J(PARTS.filter(x => x === id || had.includes(x)))) bad(i, k, `add ${id} to [${had}] gave [${Parts.list(w)}] (${r.value})`);
        else if(had.includes(id) && J(w) !== before) bad(i, k, `add of a part which is kept already changed the wallet`);
        else if(!had.includes(id) && (holds(w, id) !== holds(was, id))) bad(i, k, `a part came in holding something`);
        else if(without(w) !== without(was)) bad(i, k, `add ${id} changed something besides the list of parts`);
        tag = had.includes(id) ? "add: kept already" : `add: ${id} brought in`;
      } else if(act === "remove") {
        const r = refused(() => Parts.remove(w, id)); partsOnly = true;
        if(!had.includes(id)) { if(r.error || r.value !== false || J(w) !== before) bad(i, k, `remove of ${id} which is not kept changed something`); tag = "remove: not kept"; }
        else if(holds(w, id)) {
          tag = `remove: refused, ${id} holds something`;
          if(!r.error || r.error.key !== "err_part_holds" || !whole(r.error) || r.error.vars.part !== labelOf(w, id) || J(w) !== before) bad(i, k, `${id} holds something and was not refused as it should be (${r.error?.key}), or the wallet changed`);
        } else {
          tag = `remove: the empty ${id} left`;
          const also = id === "loan" ? ["house", "mortgage"] : [];
          if(r.error || r.value !== true || J(Parts.list(w)) !== J(had.filter(x => x !== id))) bad(i, k, `${id} holds nothing and did not leave: ${r.error?.key}`);
          else if(without(w, also) !== without(was, also)) bad(i, k, `remove ${id} changed something besides the list of parts`);
          if(id === "loan" && (J(w.house) !== J(Start.fresh(lang, []).house) || J(w.mortgage) !== J(Start.fresh(lang, []).mortgage))) bad(i, k, "the loan left and the home or the loan is not what a new wallet has");
        }
      } else if(act === "keep") {
        const wanted = rnd() < 0.15 ? pick([[id, id], ["xx"], "cash", null, [...had, "gems"]]) : [...pick(PART_LISTS)].sort(() => rnd() - 0.5);
        const r = refused(() => Parts.keep(w, wanted)); partsOnly = true;
        const valid = Array.isArray(wanted) && wanted.every(x => PARTS.includes(x)) && new Set(wanted).size === wanted.length;
        const leavingHeld = valid && had.some(x => !wanted.includes(x) && holds(w, x));
        if(!valid || leavingHeld) {
          tag = valid ? "keep: refused, a part which goes holds something" : "keep: refused, not a list of known parts";
          if(!r.error || !whole(r.error) || J(w) !== before) bad(i, k, `keep ${J(wanted)} over [${had}] should be refused: ${r.error?.key}`);
        } else {
          tag = J(PARTS.filter(x => wanted.includes(x))) === J(had) ? "keep: the same list" : "keep: changed";
          if(r.error || r.value !== (tag === "keep: changed") || J(Parts.list(w)) !== J(PARTS.filter(x => wanted.includes(x)))) bad(i, k, `keep ${J(wanted)} over [${had}] gave [${Parts.list(w)}], ${r.error?.key} (${r.value})`);
        }
      } else if(act === "plus") {
        const lacks = Start.lacks(w), c = pick(KNOWN);
        const target = Object.values(w.categories).some(x => Number(x.target_pct) > 0) ? 0 : 100;
        const r = refused(() => Settings.addCategory(w, c));
        if(Object.hasOwn(was.categories, c)) {
          tag = "plus: a category it has";
          if(!r.error || r.error.key !== "err_category_present" || J(w) !== before) bad(i, k, `${c} is there and was not refused`);
        } else {
          tag = target ? "plus: the first target, 100" : "plus: a target of 0 beside the others";
          const rest = (x) => { const o = JSON.parse(J(x)); for(const key of ["categories", "buckets"]) delete o[key]; return J(o); };
          if(r.error || r.value !== target || J(Object.keys(w.categories)) !== J([...Object.keys(was.categories), c]) || w.categories[c].target_pct !== target) bad(i, k, `${c} came in with ${w.categories[c]?.target_pct}, not ${target}`);
          else if(Object.keys(was.categories).some(x => J(w.categories[x]) !== J(was.categories[x])) || rest(w) !== rest(was)) bad(i, k, `${c} brought in changed something else`);
          else if(!lacks.categories.includes(c)) bad(i, k, `${c} was not among what the project lacks`);
          if(J(lacks.parts) !== J(PARTS.filter(x => !had.includes(x)))) bad(i, k, `Start.lacks says [${lacks.parts}] of the parts, the project lacks [${PARTS.filter(x => !had.includes(x))}]`);
        }
      } else if(act === "empty") {
        empty(w, id); tag = `empty: ${id}`;
        if(holds(w, id)) bad(i, k, `${id} still holds something after it was emptied the way the page does: ${J(Parts.places(w, id))}`);
      } else if(act === "fill") {
        const role = pick(ROLE_IDS.filter(r => needsOf(r).includes(id)));
        if(had.includes(id)) {
          tag = `fill: ${id}`;
          const r = refused(() => Cash.open(w, { name: "Fill", role, currency: "EUR", amount: 1 + P.int(300) }));
          if(!!r.value !== allowed(w, role)) bad(i, k, `a new account of the role ${role} (${id}) ${r.value ? "was made" : `was refused: ${r.error?.key}`}`);
          if(r.value && rnd() < 0.5) refused(() => Cash.add(w, r.value.id, 20));
          if(id === "emergency") fillBudget(w, 500 + P.int(1500));
          if(id === "loan" && rnd() < 0.5) fillLoan(w);
        } else {
          tag = `fill: ${id} which is not kept`;
          const r = refused(() => Cash.open(w, { name: "Fill", role, currency: "EUR", amount: 5 }));
          if(!isOff(r.error, w, lackedBy(w, role)) || J(w) !== before) bad(i, k, `a new account of the role ${role} in a project without ${id}: ${r.error?.key ?? "made"}, or the wallet changed`);
          const put = id === "emergency" ? () => Settings.save(w, { settings: { emergency_target: 900 } })
            : id === "loan" ? () => Mortgage.save(w, { purchase_price: 10, value: 10, deposit_paid: 0, deed_date: null }, { amount: 5, bank_payment: "", ...LOAN_FIELDS }) : null;
          const b = put ? refused(put) : null;
          if(b && (!isOff(b.error, w, id) || J(w) !== before)) bad(i, k, `something put into ${id}, which is not kept, was not refused: ${b.error?.key ?? "taken"}, or the wallet changed`);
        }
      } else if(act === "open") {
        const role = pick(ROLE_IDS), ok = allowed(w, role);
        const r = refused(() => Cash.open(w, { name: "New", role, currency: "EUR", amount: P.int(50) }));
        tag = ok ? `open: ${role} made` : "open: refused, the project lacks a part of the role";
        if(J(Cash.roles(w)) !== J(ROLE_IDS.filter(x => allowed(w, x)))) bad(i, k, `Cash.roles is [${Cash.roles(w)}] for [${had}]`);
        if(ok ? (r.error || w.cash.at(-1) !== r.value || r.value.role !== role) : (!isOff(r.error, w, lackedBy(w, role)) || J(w) !== before)) bad(i, k, `a new account of the role ${role} in [${had}] ${ok ? `was refused: ${r.error?.key}` : `gave ${r.error?.key ?? "an account"}, or the wallet changed`}`);
      } else if(act === "role") {
        const acc = w.cash.length ? pick(w.cash) : null, role = pick(ROLE_IDS);
        if(!acc) tag = "role: no account";
        else {
          const ok = role === acc.role || allowed(w, role), was_ = acc.role;
          const r = refused(() => Cash.save(w, rowsOf(w, acc.id, role)));
          tag = ok ? "role: changed" : "role: refused, the project lacks a part of the new role";
          if(ok ? (r.error || acc.role !== role) : (!isOff(r.error, w, lackedBy(w, role)) || J(w) !== before)) bad(i, k, `the role ${was_} → ${role} in [${had}] ${ok ? `was refused: ${r.error?.key}` : `gave ${r.error?.key ?? "a change"}, or the wallet changed`}`);
        }
      } else {
        const want = pick(SUBSETS), wantParts = pick(PART_LISTS), r = refused(() => Start.keep(w, want, wantParts)); partsOnly = false;
        const leavingHeld = had.some(x => !wantParts.includes(x) && holds(w, x));
        const goingCats = KNOWN.filter(c => Object.hasOwn(was.categories, c) && !want.includes(c));
        const inUse = goingCats.some(c => was.assets.some(x => x.category === c || was.buckets[x.bucket]?.category === c));
        if(leavingHeld || inUse) { tag = "Start.keep: refused"; if(!r.error || !whole(r.error) || J(w) !== before) bad(i, k, `Start.keep should be refused (${leavingHeld ? "a part holds" : "a category in use"}): ${r.error?.key}`); }
        else { tag = "Start.keep: made"; if(r.error || J(Parts.list(w)) !== J(PARTS.filter(x => wantParts.includes(x)))) bad(i, k, `Start.keep [${want}] [${wantParts}] gave [${Parts.list(w)}], ${r.error?.key}`); }
      }
      bump(seen, tag.replace(/^open: \w+ made$/, "open: made"));
      if(WalletFile.check(w).length) { bad(i, k, `${tag}: the file would not open: ${WalletFile.check(w)[0]}`); break; }
      if(canon(WalletFile.parse(WalletFile.serialize(w))) !== canon(w)) bad(i, k, `${tag}: not kept by a round trip through the file`);
      if(J(w.parts) !== J(Parts.list(w))) bad(i, k, `${tag}: parts is [${w.parts}], the list is [${Parts.list(w)}]`);
      if(partsOnly && numbers(w) !== nums) bad(i, k, `${tag}: a change of the parts alone changed the numbers`);
      for(const x of PARTS) {
        if(!w.parts.includes(x) && holds(w, x)) bad(i, k, `${tag}: ${x}, which is not kept, holds something`);
        if(Parts.holds(w, x) !== holds(w, x)) bad(i, k, `${tag}: Parts.holds(${x}) is ${Parts.holds(w, x)}, my reading says ${holds(w, x)}`);
        for(const a of w.cash) if(Parts.inPart(a, x) !== needsOf(a.role).includes(x)) bad(i, k, `${tag}: an account of the role ${a.role} is ${Parts.inPart(a, x) ? "" : "not "}in ${x}, my table says otherwise`);
      }
      if(w.cash.some(a => !allowed(w, a.role))) bad(i, k, `${tag}: an account of a role whose parts the project lacks`);
    }
  }
  off.push(...faults);
  console.log(`${steps} steps on filled projects`); list(seen);
  const need = ["add: emergency brought in", "add: loan brought in", "remove: refused, emergency holds something", "remove: refused, cash holds something", "remove: refused, loan holds something", "remove: the empty emergency left", "remove: the empty loan left", "keep: changed",
    "keep: refused, a part which goes holds something", "plus: a target of 0 beside the others", "plus: the first target, 100", "Start.keep: made", "open: made", "open: refused, the project lacks a part of the role", "role: changed",
    "role: refused, the project lacks a part of the new role", "fill: emergency which is not kept", "fill: loan which is not kept", "empty: emergency", "empty: loan", "empty: cash"];
  const lacking = thin(seen, need, Math.max(1, Math.floor(RUNS / 100)));
  say(!off.length && !lacking.length, `random sequences of add, remove, keep, Start.keep, the plus, a new account and a change of its role on filled projects of every list of parts: the file opens and a round trip keeps it, a part leaves exactly when my reading says it holds nothing (a refusal naming it, whole in every language, the wallet as it was), every account is in the parts its role needs by my own table, an account or a role is given exactly when the project keeps what the role needs, the parts alone leave the numbers, the plus gives the target my rule gives (${steps} steps)` + show(off) + (lacking.length ? `\n       too few of: ${lacking.join(", ")}` : ""));
}

/** B. A file of version 12 (no part named) opens as a project which keeps all three parts and counts as the same wallet in version 14. */
function migrationSection() {
  const off = [];
  let made = 0;
  const old = (w) => { const o = JSON.parse(WalletFile.serialize(w)); delete o.parts; o.version = 12; return o; };
  for(let i = 0; i < Math.ceil(RUNS / 5); i++) {
    const w = filled(pick(LANGS), pick(SUBSETS), PARTS, []);
    const parsed = WalletFile.parse(J(old(w)));
    made++;
    if(WalletFile.check(parsed).length) off.push(`run ${i}: a file of version 12 would not open: ${WalletFile.check(parsed)[0]}`);
    if(J(Parts.list(parsed)) !== J(PARTS) || J(parsed.parts) !== J(PARTS)) off.push(`run ${i}: it keeps [${parsed.parts}], not every part`);
    if(canon(parsed) !== canon(w)) off.push(`run ${i}: it is not the wallet of version ${WalletFile.FORMAT} it was made from`);
    if(numbers(parsed) !== numbers(w)) off.push(`run ${i}: it counts otherwise than the wallet of version ${WalletFile.FORMAT}`);
    if(J(Start.contents(parsed).parts ?? PARTS) !== J(PARTS)) off.push(`run ${i}: Start.contents does not say every part`);
  }
  const example = JSON.parse(fs.readFileSync(path.join(P.app, "data", "wallet.example.json"), "utf8"));
  const asOld = { ...example, version: 12 }; delete asOld.parts;
  const opened = WalletFile.parse(J(asOld));
  if(canon(opened) !== canon(example) || WalletFile.check(opened).length) off.push("the example as a file of version 12 does not open as the example");
  say(!off.length && made > 0, `a file of version 12, which names no part, opens as a project which keeps all three parts and is the wallet of version ${WalletFile.FORMAT} it was made from, counting to the last digit the same (${made} wallets and the example)` + show(off));
}

/**
 * C. A file of version 13 lists the parts `cash` and `loan` (the emergency fund was no part, its accounts were cash accounts of a role and
 * its target a setting): it opens with the emergency fund brought in, before the loan, and the loan brought in where the file has an account of
 * the prepayment pot or the home fund without it; the same wallet, to the last digit, and nothing else changed.
 */
function migration13Section() {
  const off = [], seen = {};
  let made = 0;
  for(let i = 0; i < Math.ceil(RUNS / 4); i++) {
    const lang = pick(LANGS), noList = rnd() < 0.12, l13 = noList ? null : PARTS.filter(x => x !== "emergency" && rnd() < 0.6);
    const cashKept = noList || l13.includes("cash");
    const roles = cashKept ? Array.from({ length: P.int(5) }, () => pick(ROLE_IDS)) : [];
    const needsLoan = roles.some(r => needsOf(r).includes("loan"));
    const expected = noList ? PARTS : PARTS.filter(x => x === "emergency" || l13.includes(x) || (x === "loan" && needsLoan));
    const w = Start.fresh(lang, pick(SUBSETS), "EUR", expected);
    roles.forEach((role, k) => {
      const a = refused(() => Cash.open(w, { name: `Acc ${k}`, role, currency: "EUR", amount: P.int(500) })).value;
      if(a && rnd() < 0.6) refused(() => Cash.add(w, a.id, P.int(200) - 50));
    });
    if(rnd() < 0.7) fillBudget(w, rnd() < 0.5 ? 0 : 500 + P.int(1500));
    if((noList || l13.includes("loan")) && rnd() < 0.7) fillLoan(w);
    const o = JSON.parse(WalletFile.serialize(w)); o.version = 13;
    if(noList) delete o.parts; else o.parts = l13;
    const parsed = WalletFile.parse(J(o));
    made++;
    bump(seen, noList ? "a file of version 13 without a list of parts" : `listing ${J(l13)}${!noList && needsLoan && !l13.includes("loan") ? ", the loan brought in by an account" : ""}`);
    if(WalletFile.check(parsed).length) off.push(`run ${i}: a file of version 13 listing ${J(l13)} would not open: ${WalletFile.check(parsed)[0]}`);
    if(J(parsed.parts) !== J(expected) || J(Parts.list(parsed)) !== J(expected)) off.push(`run ${i}: a file of version 13 listing ${J(l13)} with the roles [${roles}] keeps [${parsed.parts}], not [${expected}]`);
    if(canon(parsed) !== canon(w)) off.push(`run ${i}: a file of version 13 listing ${J(l13)} is not the wallet it was made from`);
    if(numbers(parsed) !== numbers(w)) off.push(`run ${i}: a file of version 13 listing ${J(l13)} counts otherwise than the wallet it was made from`);
    if(J(Start.contents(parsed).parts) !== J(expected)) off.push(`run ${i}: Start.contents says [${Start.contents(parsed).parts}] of a file which keeps [${expected}]`);
  }
  const example = JSON.parse(fs.readFileSync(path.join(P.app, "data", "wallet.example.json"), "utf8"));
  const as13 = { ...example, version: 13, parts: example.parts.filter(x => x !== "emergency") };
  const opened = WalletFile.parse(J(as13));
  if(canon(opened) !== canon(example) || WalletFile.check(opened).length) off.push("the example as a file of version 13 does not open as the example");
  list(seen);
  const lacking = thin(seen, [`listing ["cash"]`, `listing ["loan"]`, `listing []`, `listing ["cash","loan"]`, "a file of version 13 without a list of parts"], Math.max(1, Math.floor(RUNS / 100)));
  say(!off.length && !lacking.length && made > 0, `a file of version 13, which lists the cash accounts and the loan only, opens with the emergency fund brought in before the loan, and the loan brought in beside an account of the prepayment pot or the home fund; it is the wallet it was made from and counts to the last digit the same (${made} wallets and the example)` + show(off) + (lacking.length ? `\n       too few of: ${lacking.join(", ")}` : ""));
}

/** D. The entries into a part refuse when the project does not keep what they put in, and name the part which is missing. */
function entrySection() {
  const off = [], seen = {};
  let calls = 0;
  for(let i = 0; i < Math.ceil(RUNS / 5); i++) {
    const lang = pick(LANGS), kept = pick(PART_LISTS), w = filled(lang, pick(SUBSETS), kept, []);
    const check = (what, part, call) => {
      const ok = part === null, before = J(w), r = refused(call);
      calls++;
      if(ok ? r.error : (!isOff(r.error, w, part) || J(w) !== before)) off.push(`${lang} [${kept}] ${what}: ${r.error?.key ?? "taken"}${ok ? "" : ` (part ${r.error?.vars?.part}, wanted ${labelOf(w, part)})`}`);
      else bump(seen, `${ok ? "taken" : "refused"}: ${what.replace(/ of the role \w+/, "")}`);
    };
    for(const role of ROLE_IDS) check(`a new account of the role ${role}`, allowed(w, role) ? null : lackedBy(w, role), () => Cash.open(w, { name: "X", role, amount: 1 }));
    // an account the file holds in a role the project cannot give (a file the check refuses): what is put on it is refused as well
    for(const role of ROLE_IDS.filter(r => !allowed(w, r)).slice(0, 1)) {
      w.cash.push({ id: "stray", name: "Stray", role, currency: "EUR", amount: 10 });
      check(`a movement on an account of the role ${role}`, lackedBy(w, role), () => Cash.add(w, "stray", 5));
      check(`a deposit on an account of the role ${role}`, lackedBy(w, role), () => Cash.record(w, { accountId: "stray", amount: 5 }));
      w.cash.pop();
    }
    for(const acc of w.cash.slice(0, 2)) {
      const orig = acc.role;
      for(const role of ROLE_IDS) if(role !== orig) {
        check(`the role of an account changed to ${role}`, allowed(w, role) ? null : lackedBy(w, role), () => Cash.save(w, rowsOf(w, acc.id, role)));
        if(allowed(w, role)) refused(() => Cash.save(w, rowsOf(w, acc.id, orig))); // and back, to try the next role on the account as it was
      }
    }
    check("a target of the emergency fund", w.parts.includes("emergency") ? null : "emergency", () => Settings.save(w, { settings: { emergency_target: 500 } }));
    check("the monthly expenses", w.parts.includes("emergency") ? null : "emergency", () => Settings.save(w, { settings: { monthly_expenses: 500 } }));
    check("a target and monthly expenses of 0", null, () => Settings.save(w, { settings: { emergency_target: 0, monthly_expenses: 0 } }));
    if(!w.parts.includes("loan")) {
      check("the save of the loan", "loan", () => Mortgage.save(w, { purchase_price: 10, value: 10, deposit_paid: 0, deed_date: null }, { amount: 5, bank_payment: "", ...LOAN_FIELDS }));
      check("a statement of the bank", "loan", () => Mortgage.bookStatement(w, { date: "2027-03-01", amount: 900, interest: 200, principal: 700 }));
    }
  }
  const lacking = thin(seen, ["refused: a new account", "taken: a new account", "refused: the role of an account changed to prepay", "taken: the role of an account changed to emergency", "refused: a target of the emergency fund", "taken: a target and monthly expenses of 0", "refused: the save of the loan"], Math.max(1, Math.floor(RUNS / 100)));
  list(seen);
  say(!off.length && !lacking.length && calls > 0, `an entry into a part the project does not keep (a new account of a role, the role of an account changed, a movement or a deposit on an account of a role it cannot give, a target or monthly expenses above 0, the save of the loan, a statement) is refused with err_part_off, naming the first part the role or the entry needs and the project lacks, a whole text in every language, and changes nothing; the same entries are taken where the project keeps what they need (${calls} calls)` + show(off) + (lacking.length ? `\n       too few of: ${lacking.join(", ")}` : ""));
}

sequenceSection();
migrationSection();
migration13Section();
entrySection();
done();
