// .checks/probes/settings.cjs
//
// Random wallets with any of the categories and random forms of the settings view, held to a count of their own: the save
// which takes a category into the wallet or out of it and saves the plan of investing (`Settings.save`): which fault refuses a form
// and the wallet an accepted one leaves (a form with no plan, where a category which goes with a target brings the targets of the rest
// back to 100, by my own count of the largest remainders) (the pieces which did not change, the budget values and the bucket table, are counted by the logic's
// own `Settings.save`, `Rules.percent`, `Buckets.plan` and `Buckets.apply` on the wallet as the save leaves its
// categories), what holds whatever the form (a refusal changes nothing, an accepted save leaves a wallet which opens, with
// every instrument and bucket in a category it has, worth what it was worth), and `Settings.categoryRows` against my own listing.
// usage: node .checks/probes/settings.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 1000, seed: 181818 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const shuffle = (list) => { const a = [...list]; for(let i = a.length - 1; i > 0; i--) { const j = upTo(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
/** The tally of the cases met, a line each. */
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const has = (o, k) => Object.hasOwn(o, k);
const clone = (x) => JSON.parse(JSON.stringify(x));
const NEW = core;

const KNOWN = ["equities", "metals", "bonds"];
const DEFAULT_BUY = { equities: true, metals: false, bonds: false }; // what the app knows of each
const NAMES = ["fortress", "sandbox", "alpha", "beta", "gamma", "delta", "Bonds", "Obligacje", "Obrigações", "Precious metals", "Kruszce",
  "Metais preciosos", "Equities", "Akcje", "Ações", "metals", "bonds"];

/** A wallet as plain data: any of the categories in any order, buckets, instruments held and sold out. */
function shape() {
  const cats = shuffle(KNOWN).filter(() => rnd() < 0.7);
  if(rnd() < 0.1) cats.splice(upTo(cats.length + 1), 0, "crypto");
  const pool = shuffle(NAMES), flat = rnd() < 0.25; // a wallet in which no category has a target
  const s = { lang: pick(["en", "pl", "pt"]), categories: Object.fromEntries(cats.map(c => [c, { target_pct: flat ? 0 : upTo(101), buy: rnd() < 0.5 }])), buckets: {}, assets: [], transactions: [] };
  for(const c of cats) {
    const n = pick([0, 1, 1, 2]);
    for(let k = 0; k < n; k++) {
      const name = pool.pop();
      s.buckets[name] = { category: c, ...(n === 2 ? { target_pct_in_category: k ? 40 : 60 } : rnd() < 0.3 ? { target_pct_in_category: 100 } : {}) };
      for(let j = pick([0, 0, 1, 2]); j > 0; j--) {
        const id = `a${s.assets.length}`, sold = rnd() < 0.3;
        s.assets.push({ id, name: `Instrument ${id}`, category: c, bucket: name, currency: "EUR", opening_quantity: sold ? 0 : 1 + upTo(5), price: 10 + upTo(90) });
        if(rnd() < 0.08) s.assets.at(-1).category = pick(KNOWN.filter(x => x !== c)); // a file may hold an instrument in a bucket of another category
        if(sold) s.transactions.push({ id: `${id}-b`, date: "2026-01-05", asset_id: id, type: "buy", quantity: 2, price: 10 }, { id: `${id}-s`, date: "2026-02-05", asset_id: id, type: "sell", quantity: 2, price: 11 });
      }
    }
  }
  return s;
}
const wallet = (core, s) => core.WalletFile.normalize(clone({ version: core.WalletFile.FORMAT, settings: { language: s.lang, fx: { USD: 1.1, PLN: 4.3 } },
  categories: s.categories, buckets: s.buckets, assets: s.assets, transactions: s.transactions, cash: [{ id: "em", name: "Emergency", role: "emergency", amount: 500 }],
  history: [{ date: "2026-01-31", net_worth: 1000, investments: 500, cash: 500, cat_equities: 300, cat_metals: 100, cat_bonds: 100 }] }));

/** A form of the settings view for that wallet: the budget values, the rows of categories, the bucket table. */
function form(s) {
  const present = Object.keys(s.categories), lacking = KNOWN.filter(c => !present.includes(c));
  const f = { old: rnd() < 0.25, noPlan: rnd() < 0.35 }; // `noPlan`: the rows say which categories stay or go, and nothing of targets
  const b = rnd();
  if(b < 0.08) f.settings = { emergency_target: 1234, stale_days: 7.6 };
  else if(b < 0.13) f.settings = { emergency_target: -1 };
  let rows;
  if(f.old) {
    rows = present.filter(() => rnd() < 0.92).map(c => ({ category: c, target_pct: 0, buy: rnd() < 0.5 }));
    if(rnd() < 0.1) rows.splice(upTo(rows.length + 1), 0, { category: pick([...lacking, "nft"]), target_pct: 10, buy: false });
  }
  else {
    rows = [...present.map(c => ({ category: c, held: rnd() < 0.72, target_pct: 0, buy: rnd() < 0.5 })),
      ...lacking.map(c => ({ category: c, held: rnd() < 0.45, target_pct: 0, buy: rnd() < 0.5 }))];
    if(rnd() < 0.05) rows.push({ category: "nft", held: rnd() < 0.5, target_pct: 0, buy: false });
    if(rnd() < 0.1) rows = rows.filter(() => rnd() < 0.7); // a list of some of them
    if(rnd() < 0.15) rows = shuffle(rows);
  }
  const staying = rows.filter(r => r.held !== false);
  if(rnd() < 0.75 && staying.length) { // the targets of those which stay add up to 100
    let rest = 100;
    staying.forEach((r, i) => { r.target_pct = i === staying.length - 1 ? rest : upTo(rest + 1); rest -= r.target_pct; });
  }
  else for(const r of rows) r.target_pct = pick([0, 10, 25, 50, 100, 33.3]);
  if(rnd() < 0.06 && rows.length) pick(rows).target_pct = pick([150, "abc", -5]);
  if(rnd() < 0.85) f.categories = rows;
  if(rnd() < 0.45) {
    const table = Object.keys(s.buckets).filter(() => rnd() < 0.92).map(name => ({ old: name, name, category: s.buckets[name].category,
      share: s.buckets[name].target_pct_in_category ?? null, limit: null, delete: false }));
    for(const r of table) {
      const x = rnd();
      if(x < 0.1) r.delete = true;
      else if(x < 0.2) r.name = pick(["renamed", "Bonds", "Obligacje", "Kruszce", "Precious metals", "Akcje", "Obrigações", r.name + " 2"]);
      else if(x < 0.28) r.category = pick([...KNOWN, "crypto"]);
      else if(x < 0.34) r.share = pick([0, 50, 100, null]);
    }
    if(rnd() < 0.4) table.push({ old: null, name: pick(["new one", "Bonds", "Obligacje", "Kruszce", "Metais preciosos", "Equities", ""]), category: pick([...KNOWN, "crypto"]),
      share: pick([null, 0, 100]), limit: null, delete: false });
    f.buckets = table;
  }
  // a category taken in by this form, with a bucket of it in the same form's table
  const taken = (f.categories || []).filter(r => r.held === true && lacking.includes(r.category));
  if(taken.length && rnd() < 0.35) {
    f.buckets = f.buckets || Object.keys(s.buckets).map(name => ({ old: name, name, category: s.buckets[name].category, share: s.buckets[name].target_pct_in_category ?? null, limit: null, delete: false }));
    f.buckets.push({ old: null, name: pick(["new one", "second", "third"]), category: pick(taken).category, share: pick([null, 100]), limit: null, delete: false });
  }
  return f;
}
// what the view sends: the category rows say who is held, and the plan rows the targets and the buying of the categories held
const given = (f) => ({ ...(f.settings ? { settings: clone(f.settings) } : {}),
  ...(f.categories ? { categories: f.categories.map(({ category, held }) => (held === undefined ? { category } : { category, held })) } : {}),
  ...(f.categories && !f.noPlan ? { plan: f.categories.filter(r => r.held !== false).map(r => ({ kind: "category", id: r.category, in_plan: true, target_pct: clone(r.target_pct), buy: r.buy })) } : {}),
  ...(f.buckets ? { buckets: clone(f.buckets) } : {}) });

/** What a save did: the refusal, or nothing thrown. */
function saved(core, d, f) {
  try { core.Settings.save(d, given(f)); return null; }
  catch(e) { if(!(e instanceof core.Rules.RuleError)) throw e; return { key: e.key, vars: e.vars }; }
}

/** The whole numbers which add up to 100 and come nearest to the weights in proportion (the largest remainders, the earlier first); equal where all are 0. */
function hundred(weights) {
  const n = weights.length, total = weights.reduce((a, b) => a + b, 0);
  const quota = weights.map(w => (total > 0 ? w * 100 : 100) / (total > 0 ? total : n));
  const whole = quota.map(Math.floor);
  let spare = 100 - whole.reduce((a, b) => a + b, 0);
  const order = quota.map((q, i) => i).sort((a, b) => (quota[b] - whole[b]) - (quota[a] - whole[a]) || a - b);
  for(const i of order) if(spare-- > 0) whole[i]++;
  return whole;
}

/**
 * My count, with the pieces of the logic which the save leaves as they are:
 * the faults which may refuse the form, or the wallet it leaves.
 */
function counted(core, s, f) {
  const d = wallet(core, s), was = clone(d.categories);
  const faults = [];
  const budget = saved(core, wallet(core, s), { settings: f.settings });
  if(budget) faults.push(budget.key);
  const targets = [], gone = [];
  // with no plan in the form, the first category taken in has the whole 100 where nothing in the wallet's plan has a target (a category in the plan is one with `in_plan` not false)
  let nobody = !Object.values(was).some(c => c.in_plan !== false && Number(c.target_pct || 0) > 0);
  for(const r of f.categories || []) {
    const there = has(d.categories, r.category);
    if(!there && r.held === false) continue;                                             // offered, not taken
    if(!there && !(r.held === true && KNOWN.includes(r.category))) { faults.push("err_value_choice"); continue; }
    if(there && r.held === false) {                                                      // taken out, when nothing is of it
      if(d.assets.some(a => a.category === r.category || d.buckets[a.bucket]?.category === r.category)) faults.push("err_category_in_use"); else gone.push(r.category);
      continue;
    }
    if(f.noPlan) { targets.push({ category: r.category, added: !there }); continue; }
    try { targets.push({ category: r.category, buy: !!r.buy, target_pct: core.Rules.percent(r.target_pct, "x") ?? 0, added: !there }); }
    catch(e) { faults.push(e.key); }
  }
  if(faults.length) return { refused: faults, stage: "a value or a row" };
  const total = targets.reduce((a, t) => a + (t.target_pct ?? 0), 0);
  if(!f.noPlan && targets.length && !core.Buckets.isWhole(total)) return { refused: ["err_category_sum"], stage: "the sum of the targets" };
  // the bucket table against the wallet as the save leaves its categories
  const next = Object.fromEntries(Object.entries(d.categories).filter(([c]) => !gone.includes(c)));
  for(const t of targets) if(t.added) next[t.category] = {};
  const left = Object.fromEntries(Object.entries(d.buckets).filter(([, b]) => !gone.includes(b.category)));
  let plan = null;
  if(f.buckets) {
    const rows = clone(f.buckets).filter(r => !(r.old && has(d.buckets, r.old) && gone.includes(d.buckets[r.old].category)));
    try { plan = core.Buckets.plan({ ...d, categories: next, buckets: left }, rows); }
    catch(e) { if(!(e instanceof core.Rules.RuleError)) throw e; return { refused: [e.key], stage: "the bucket table" }; }
  }
  if(f.settings) core.Settings.save(d, { settings: clone(f.settings) });
  for(const c of gone) delete d.categories[c];
  for(const t of targets) {
    if(!f.noPlan) d.categories[t.category] = { in_plan: true, ...(d.categories[t.category] || {}), target_pct: t.target_pct, buy: t.buy };
    else if(t.added) { d.categories[t.category] = { in_plan: true, target_pct: nobody ? 100 : 0, buy: DEFAULT_BUY[t.category] }; nobody = false; }
  }
  // with no plan in the form, a category which goes with a target brings the rest back to 100
  if(f.noPlan && gone.some(c => Number(was[c].target_pct) > 0) && Object.keys(d.categories).length) {
    const names = Object.keys(d.categories), shares = hundred(names.map(c => Number(d.categories[c].target_pct || 0)));
    names.forEach((c, i) => { d.categories[c].target_pct = shares[i]; });
  }
  if(plan) core.Buckets.apply(d, plan); else d.buckets = left;
  const made = [];
  for(const t of targets.filter(x => x.added)) {
    const name = core.Texts.categoryLabel(d, t.category);
    if(core.Buckets.of(d, t.category).length) made.push("it has a bucket of the same save's table");
    else if(has(d.buckets, name)) made.push("no bucket: its name is taken");
    else { d.buckets[name] = { category: t.category }; made.push("a bucket of its name"); }
  }
  return { d, gone, added: targets.filter(t => t.added).map(t => t.category), made };
}

/** A wallet as text in which the order of the categories and of the buckets counts, and no other order of keys. */
function canon(d) {
  const sorted = (v) => Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
  const { categories, buckets, ...rest } = d;
  return JSON.stringify([Object.entries(categories).map(([k, v]) => [k, sorted(v)]), Object.entries(buckets).map(([k, v]) => [k, sorted(v)]), sorted(rest)]);
}

const off = { count: [], kept: [], sound: [], rows: [] };
const seen = {}, how = {};
let oldForms = 0, accepted = 0, refused = 0, rowsCompared = 0, worked = 0, sizes = {};
for(let i = 0; i < RUNS; i++) {
  const s = shape(), f = form(s);
  bump(sizes, `${Object.keys(s.categories).length} categories`);
  const d = wallet(NEW, s);
  const before = NEW.WalletFile.serialize(d), worth = NEW.Valuation.summary(d).net_worth;
  const sound = !NEW.WalletFile.check(d).length;
  const placed = Object.fromEntries(d.assets.map(a => [a.id, { bucket: has(d.buckets, a.bucket), category: has(d.categories, a.category) }]));
  const orderly = d.assets.every(a => d.buckets[a.bucket]?.category === a.category);
  bump(sizes, orderly ? "every instrument in a bucket of its own category" : "an instrument in a bucket of another category");
  if(f.old) oldForms++;

  // the table's rows, before the save
  const mine = [...Object.entries(d.categories).map(([c, cfg]) => [c, true, Number(cfg.target_pct || 0), !!cfg.buy]), ...KNOWN.filter(c => !has(d.categories, c)).map(c => [c, false, 0, false])];
  const theirs = NEW.Settings.categoryRows(d).map(r => [r.category, r.held, r.target_pct, r.buy]);
  rowsCompared += mine.length;
  if(JSON.stringify(mine) !== JSON.stringify(theirs)) off.rows.push(`run ${i}: ${JSON.stringify(theirs)} against my listing ${JSON.stringify(mine)}`);

  const out = saved(NEW, d, f);
  const after = NEW.WalletFile.serialize(d);

  // my count
  const want = counted(NEW, s, f);
  if(want.refused) {
    if(!out) off.count.push(`run ${i}: saved, though by my count ${want.stage} refuses it (${want.refused}): ${JSON.stringify(given(f)).slice(0, 300)}`);
    else if(!want.refused.includes(out.key)) off.count.push(`run ${i}: refused with ${out.key}, by my count with one of ${want.refused}`);
    else if(out.key === "err_category_in_use") {
      const text = NEW.Texts.tr(d, out.key, out.vars);
      if(text === out.key || /\{[a-z_]+\}/.test(text)) off.count.push(`run ${i}: the refusal has no text, or one with a gap: ${text}`);
    }
  }
  else if(out) off.count.push(`run ${i}: refused with ${out.key} ${JSON.stringify(out.vars)}, though by my count it saves: ${JSON.stringify(given(f)).slice(0, 300)}`);
  else if(canon(d) !== canon(want.d)) {
    off.count.push(`run ${i}: the wallet after the save is not my count's: categories ${JSON.stringify(d.categories)} against ${JSON.stringify(want.d.categories)}; buckets ${JSON.stringify(d.buckets)} against ${JSON.stringify(want.d.buckets)}`);
  }

  // what holds whatever the form
  if(out) {
    refused++;
    bump(seen, `refused: ${out.key}`);
    if(after !== before) off.kept.push(`run ${i}: refused with ${out.key}, yet the wallet changed`);
  }
  else {
    accepted++;
    const cats = Object.keys(d.categories);
    const orphan = [...d.assets.filter(a => placed[a.id].category && !cats.includes(a.category)).map(a => `instrument ${a.id} of ${a.category}`),
      ...Object.entries(d.buckets).filter(([, b]) => !cats.includes(b.category)).map(([n, b]) => `bucket ${n} of ${b.category}`),
      ...d.assets.filter(a => placed[a.id].bucket && !has(d.buckets, a.bucket)).map(a => `instrument ${a.id} in no bucket`)];
    try { NEW.Plan.contribution(d, 1000); NEW.Advice.recommendations(d); NEW.PriceHistory.gaps(d, "2026-03-11"); NEW.WalletHistory.upsertSnapshot(clone(d)); worked++; }
    catch(e) { off.sound.push(`run ${i}: the calculator, the hints, the price questions or the snapshot throw: ${String(e.message).slice(0, 120)}`); }
    if(orphan.length) off.sound.push(`run ${i}: left without its category or bucket: ${orphan.join(", ")}`);
    if(sound && NEW.WalletFile.check(d).length) off.sound.push(`run ${i}: the wallet would not open: ${NEW.WalletFile.check(d).slice(0, 2).join("; ")}`);
    if(sound && NEW.WalletFile.serialize(NEW.WalletFile.parse(after)) !== after) off.sound.push(`run ${i}: read back, the wallet is another`);
    if(NEW.Valuation.summary(d).net_worth !== worth) off.sound.push(`run ${i}: worth ${NEW.Valuation.summary(d).net_worth}, before the save ${worth}`);
    if(want.d) {
      bump(seen, `saved: ${want.gone.length ? "took out " + want.gone.length : "took out none"}, ${want.added.length ? "took in " + want.added.length : "took in none"}`);
      for(const m of want.made) bump(how, `a category taken in: ${m}`);
      if(f.noPlan && want.gone.some(c => Number(s.categories[c].target_pct) > 0)) bump(seen, "saved: with no plan, a category with a target went and the rest was levelled");
      if(f.noPlan && want.added.length) bump(seen, want.d.categories[want.added[0]].target_pct === 100 ? "saved: with no plan, the first category taken in took the whole 100" : "saved: with no plan, the first category taken in took 0");
    }
  }
}
console.log(`${RUNS} wallets and forms; ${accepted} saved, ${refused} refused; ${oldForms} forms without \`held\``);
console.log("   the wallets:"); list(sizes);
console.log("   what came of the forms:"); list(seen);
console.log("   the first bucket of a category taken in (by my count):"); list(how);
const min = Math.max(1, Math.floor(RUNS / 100));
const lackRefused = thin(seen, ["refused: err_category_in_use", "refused: err_value_choice", "refused: err_category_sum"], min);
const lackSaved = thin(seen, ["saved: took out none, took in none", "saved: took out 1, took in none", "saved: took out none, took in 1"], min);
const lackLevel = thin(seen, ["saved: with no plan, a category with a target went and the rest was levelled", "saved: with no plan, the first category taken in took the whole 100", "saved: with no plan, the first category taken in took 0"], min);
const lackHow = thin(how, ["a category taken in: a bucket of its name", "a category taken in: it has a bucket of the same save's table"], min);
const too = (lack) => (lack.length ? "; TOO FEW: " + lack.join(", ") : "");
say(!off.count.length && accepted > RUNS / 8 && refused > RUNS / 8 && oldForms > RUNS / 10 && !lackRefused.length && !lackSaved.length && !lackLevel.length && !lackHow.length, `every form comes out as by my count: the fault which refuses it, or the wallet it leaves, the order of its categories and buckets too (${RUNS} forms compared: ${accepted} saved, ${refused} refused, ${oldForms} of them saying nothing of \`held\`${too([...lackRefused, ...lackSaved, ...lackLevel, ...lackHow])})` + show(off.count));
say(!off.kept.length && refused > 0, `a refused save changes nothing (${refused} refusals looked at)` + show(off.kept));
say(!off.sound.length && accepted > 0 && worked === accepted, `a saved wallet opens, reads back as it is, leaves no instrument without the bucket or the category it had, no bucket without its category, is worth what it was, and its calculator, hints, price questions and snapshot still work (${accepted} saves looked at, ${worked} of them worked through)` + show(off.sound));
say(!off.rows.length && rowsCompared > RUNS, `Settings.categoryRows lists the wallet's categories in its order, then the known ones it lacks (${rowsCompared} rows compared)` + show(off.rows));
done();
