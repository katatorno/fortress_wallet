// .checks/probes/parts.cjs
//
// The parts of a project, held to a count of their own: random wallets filled by the app's own changes (accounts and their movements,
// the home and the loan, events), then random sequences of `Parts.add`, `Parts.remove`, `Parts.keep`, `Start.keep` and `Settings.addCategory`
// with the cash and the loan filled and emptied between them. After every step the file opens and a round trip keeps it; a part leaves
// exactly when my own reading of the file says it holds nothing (and the refusal names it, in every language, and changes nothing); a
// change of the parts alone leaves the numbers (`Valuation.summary`, the plan) as they were; a category brought in by the plus has
// the target my own rule gives; and a file of version 12, which names no part, opens as a project which keeps both and counts, to the
// last digit, as the same wallet in version 13.
// usage: node .checks/probes/parts.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 360036 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const { Start, Cash, Mortgage, Settings, WalletFile, Rules, I18N, Valuation, Plan, Parts, Categories } = core;
const J = JSON.stringify;
const canon = (v) => J(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
const bump = (t, k) => { t[k] = (t[k] || 0) + 1; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const refused = (fn) => { try { return { value: fn() }; } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; return { error: e }; } };
const LANGS = ["en", "pl", "pt"], KNOWN = [...Categories.ids], PARTS = [...Parts.ids];
const SUBSETS = Array.from({ length: 8 }, (_, m) => KNOWN.filter((_, i) => m & (1 << i)));
const PART_LISTS = Array.from({ length: 4 }, (_, m) => PARTS.filter((_, i) => m & (1 << i)));
const whole = (e) => LANGS.every(l => { const t = I18N.t(l, e.key, e.vars); return t && t !== e.key && !/{[a-z_]+}/.test(t); });
/** My own reading of the file: what a part holds, not asking `Parts.holds`. */
function holds(w, id) {
  if(id === "cash") return w.cash.length > 0 || w.cash_log.length > 0;
  const h = w.house, m = w.mortgage, blank = m.bank_payment === null || m.bank_payment === undefined || String(m.bank_payment).trim() === "";
  return !!(Number(h.purchase_price) || Number(h.value) || Number(h.deposit_paid) || Number(m.amount) || !blank || m.events.length);
}
const LOAN_FIELDS = { rate_pct: 3.2, term_months: 120, first_payment_date: "2027-01-01", prepayment_fee_pct: 1, default_mode: "reduce_term" };
/** A project filled by the app's own changes: accounts with movements, the home and the loan, an event. */
function filled(lang, set, parts) {
  const w = Start.fresh(lang, set, "EUR", parts);
  if(Parts.kept(w, "cash")) for(let k = 0, n = P.int(3); k < n; k++) {
    const made = refused(() => Cash.open(w, { name: `Acc ${k}`, role: pick(["emergency", "prepay", "home", "other"]), currency: "EUR", amount: P.int(500) }));
    if(made.value && rnd() < 0.6) refused(() => Cash.add(w, made.value.id, P.int(200) - 50));
  }
  if(Parts.kept(w, "loan") && rnd() < 0.7) {
    const price = 50000 + P.int(250000), deposit = Math.floor(price * rnd() / 2);
    refused(() => Mortgage.save(w, { purchase_price: price, value: price, deposit_paid: deposit, deed_date: null },
      { amount: Math.floor((price - deposit) * (0.5 + rnd() / 2)), bank_payment: rnd() < 0.5 ? "" : 500 + P.int(500), ...LOAN_FIELDS }));
    if(rnd() < 0.5) refused(() => Mortgage.bookStatement(w, { date: "2027-02-01", amount: 900, interest: 200, principal: 700 }));
  }
  return w;
}
/** Empties a part the way the page does: the accounts closed at 0, the loan saved with 0 and its events deleted. */
function empty(w, id) {
  if(id === "cash") for(const a of [...w.cash]) refused(() => { Cash.add(w, a.id, -a.amount); Cash.close(w, a.id); });
  else {
    refused(() => Mortgage.deleteEvents(w, w.mortgage.events.map(e => e.id)));
    refused(() => Mortgage.save(w, { purchase_price: 0, value: 0, deposit_paid: 0, deed_date: null }, { amount: 0, bank_payment: "", ...LOAN_FIELDS }));
  }
}
const numbers = (w) => J([Valuation.summary(w), Plan.contribution(w, 500, true)]);
/** The wallet without the list of parts and without the keys given in `also`: what a change of the parts must leave as it was. */
const without = (w, also = []) => { const o = JSON.parse(J(w)); for(const key of ["parts", ...also]) delete o[key]; return canon(o); };

/** A. Sequences of changes of the parts and the categories on filled projects. */
function sequenceSection() {
  const off = [], seen = {};
  let steps = 0;
  const bad = (i, k, what) => off.push(`run ${i} step ${k}: ${what}`);
  for(let i = 0; i < Math.ceil(RUNS / 4); i++) {
    const lang = pick(LANGS), w = filled(lang, pick(SUBSETS), pick(PART_LISTS));
    for(let k = 0; k < 7; k++) {
      steps++;
      const before = J(w), was = JSON.parse(before), nums = numbers(w);
      const act = pick(["add", "add", "remove", "remove", "keep", "keep", "plus", "empty", "fill", "startkeep"]);
      const id = pick(PARTS), had = Parts.list(w);
      let tag = act, partsOnly = false;
      if(act === "add") {
        const r = refused(() => Parts.add(w, id)); partsOnly = true;
        if(r.error) bad(i, k, `add ${id} refused with ${r.error.key}`);
        else if(r.value !== !had.includes(id) || J(Parts.list(w)) !== J(PARTS.filter(x => x === id || had.includes(x)))) bad(i, k, `add ${id} to [${had}] gave [${Parts.list(w)}] (${r.value})`);
        else if(had.includes(id) && J(w) !== before) bad(i, k, `add of a part which is kept changed the wallet`);
        else if(!had.includes(id) && (holds(w, id) !== holds(was, id))) bad(i, k, `a part came in holding something`);
        else if(without(w) !== without(was)) bad(i, k, `add ${id} changed something besides the list of parts`);
        tag = had.includes(id) ? "add: kept already" : "add: brought in";
      } else if(act === "remove") {
        const r = refused(() => Parts.remove(w, id)); partsOnly = true;
        if(!had.includes(id)) { if(r.error || r.value !== false || J(w) !== before) bad(i, k, `remove of ${id} which is not kept changed something`); tag = "remove: not kept"; }
        else if(holds(w, id)) {
          tag = "remove: refused, it holds something";
          if(!r.error || r.error.key !== "err_part_holds" || !whole(r.error) || J(w) !== before) bad(i, k, `${id} holds something and was not refused as it should be (${r.error?.key}), or the wallet changed`);
        } else {
          tag = "remove: the empty part left";
          if(r.error || r.value !== true || J(Parts.list(w)) !== J(had.filter(x => x !== id))) bad(i, k, `${id} holds nothing and did not leave: ${r.error?.key}`);
          else if(without(w, id === "loan" ? ["house", "mortgage"] : []) !== without(was, id === "loan" ? ["house", "mortgage"] : [])) bad(i, k, `remove ${id} changed something besides the list of parts`);
          if(id === "loan" && J(w.house) !== J(Start.fresh(lang, []).house) || id === "loan" && J(w.mortgage) !== J(Start.fresh(lang, []).mortgage)) bad(i, k, "the loan left and the home or the loan is not what a new wallet has");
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
        }
      } else if(act === "empty") {
        empty(w, id); tag = `empty: ${id}`;
        if(holds(w, id) && id === "loan" && J(w.mortgage.events) !== "[]") bad(i, k, "the events of the loan are still there");
      } else if(act === "fill") {
        const f = filled(lang, [], [id]); // a part filled on a wallet of its own: only what the page can make is put in
        if(Parts.kept(w, id)) { for(const a of f.cash) refused(() => Cash.open(w, { name: a.name, role: a.role, currency: a.currency, amount: a.amount })); if(id === "loan" && Number(f.mortgage.amount)) w.mortgage = JSON.parse(J(f.mortgage)), w.house = JSON.parse(J(f.house)); }
        tag = Parts.kept(w, id) ? `fill: ${id}` : "fill: a part which is not kept";
      } else {
        const want = pick(SUBSETS), wantParts = pick(PART_LISTS), r = refused(() => Start.keep(w, want, wantParts)); partsOnly = false;
        const leavingHeld = had.some(x => !wantParts.includes(x) && holds(w, x));
        const goingCats = KNOWN.filter(c => Object.hasOwn(was.categories, c) && !want.includes(c));
        const inUse = goingCats.some(c => was.assets.some(x => x.category === c || was.buckets[x.bucket]?.category === c));
        if(leavingHeld || inUse) { tag = "Start.keep: refused"; if(!r.error || !whole(r.error) || J(w) !== before) bad(i, k, `Start.keep should be refused (${leavingHeld ? "a part holds" : "a category in use"}): ${r.error?.key}`); }
        else { tag = "Start.keep: made"; if(r.error || J(Parts.list(w)) !== J(PARTS.filter(x => wantParts.includes(x)))) bad(i, k, `Start.keep [${want}] [${wantParts}] gave [${Parts.list(w)}], ${r.error?.key}`); }
      }
      bump(seen, tag);
      if(WalletFile.check(w).length) { bad(i, k, `${tag}: the file would not open: ${WalletFile.check(w)[0]}`); break; }
      if(canon(WalletFile.parse(WalletFile.serialize(w))) !== canon(w)) bad(i, k, `${tag}: not kept by a round trip through the file`);
      if(J(w.parts) !== J(Parts.list(w))) bad(i, k, `${tag}: parts is [${w.parts}], the list is [${Parts.list(w)}]`);
      if(partsOnly && numbers(w) !== nums) bad(i, k, `${tag}: a change of the parts alone changed the numbers`);
      if(PARTS.some(x => !Parts.kept(w, x) && holds(w, x) && !(act === "fill"))) bad(i, k, `${tag}: a part which is not kept holds something`);
    }
  }
  console.log(`${steps} steps on filled projects`); list(seen);
  const need = ["add: brought in", "remove: refused, it holds something", "remove: the empty part left", "keep: changed", "keep: refused, a part which goes holds something", "plus: a target of 0 beside the others", "plus: the first target, 100", "Start.keep: made"];
  const lacking = thin(seen, need, Math.max(1, Math.floor(RUNS / 100)));
  say(!off.length && !lacking.length, `random sequences of add, remove, keep, Start.keep and the plus on filled projects: the file opens and a round trip keeps it, a part leaves exactly when my reading says it holds nothing (a refusal with a whole text in every language and the wallet as it was), the parts alone leave the numbers, the plus gives the target my rule gives (${steps} steps)` + show(off) + (lacking.length ? `\n       too few of: ${lacking.join(", ")}` : ""));
}

/** B. A file of version 12 opens as a project which keeps both parts and counts as the same wallet in version 13. */
function migrationSection() {
  const off = [];
  let made = 0;
  const old = (w) => { const o = JSON.parse(WalletFile.serialize(w)); delete o.parts; o.version = 12; return o; };
  for(let i = 0; i < Math.ceil(RUNS / 5); i++) {
    const w = filled(pick(LANGS), pick(SUBSETS), PARTS);
    const parsed = WalletFile.parse(J(old(w)));
    made++;
    if(WalletFile.check(parsed).length) off.push(`run ${i}: a file of version 12 would not open: ${WalletFile.check(parsed)[0]}`);
    if(J(Parts.list(parsed)) !== J(PARTS) || J(parsed.parts) !== J(PARTS)) off.push(`run ${i}: it keeps [${parsed.parts}], not every part`);
    if(canon(parsed) !== canon(w)) off.push(`run ${i}: it is not the wallet of version 13 it was made from`);
    if(numbers(parsed) !== numbers(w)) off.push(`run ${i}: it counts otherwise than the wallet of version 13`);
    if(J(Start.contents(parsed).parts ?? PARTS) !== J(PARTS)) off.push(`run ${i}: Start.contents does not say both parts`);
  }
  const example = JSON.parse(fs.readFileSync(path.join(P.app, "data", "wallet.example.json"), "utf8"));
  const asOld = { ...example, version: 12 }; delete asOld.parts;
  const opened = WalletFile.parse(J(asOld));
  if(canon(opened) !== canon(example) || WalletFile.check(opened).length) off.push("the example as a file of version 12 does not open as the example");
  say(!off.length && made > 0, `a file of version 12, which names no part, opens as a project which keeps both and is the wallet of version 13 it was made from, counting to the last digit the same (${made} wallets and the example)` + show(off));
}

/** C. The entries into a part refuse when the project does not keep it, and a list of parts which is none is refused. */
function entrySection() {
  const off = [], seen = {};
  let calls = 0;
  for(let i = 0; i < Math.ceil(RUNS / 5); i++) {
    const lang = pick(LANGS), kept = pick(PART_LISTS), w = filled(lang, pick(SUBSETS), kept);
    const entries = [
      ["cash", () => Cash.open(w, { name: "X", amount: 1 })], ["cash", () => Cash.save(w, [])],
      ["loan", () => Mortgage.save(w, { purchase_price: 10, value: 10, deposit_paid: 0, deed_date: null }, { amount: 5, bank_payment: "", ...LOAN_FIELDS })],
      ["loan", () => Mortgage.bookStatement(w, { date: "2027-03-01", amount: 900, interest: 200, principal: 700 })],
    ];
    for(const [part, call] of entries) {
      if(Parts.kept(w, part)) continue;
      const before = J(w), r = refused(call);
      calls++;
      if(!r.error || r.error.key !== "err_part_off" || !whole(r.error) || J(w) !== before) off.push(`${lang} [${kept}] ${part}: ${r.error?.key ?? "taken"}`);
      else bump(seen, `refused: ${part} is not kept`);
    }
  }
  say(!off.length && calls > 0, `an entry into a part the project does not keep (a new account, the table of the accounts, the save of the loan, a statement) is refused with err_part_off, a whole text in every language, and changes nothing (${calls} calls)` + show(off));
}

sequenceSection();
migrationSection();
entrySection();
done();
