// .checks/probes/plan.cjs
//
// Random wallets with a plan of investing (categories and cash accounts in it or outside it, with their targets, a home with a loan or
// none, accounts with a negative balance, an instrument of a category the wallet lacks), held to a count of their own: the rows of the plan
// and what is outside it (`Valuation.planRows`, `Valuation.outsidePlan`), the targets brought to 100 (`Settings.levelTargets`), the save of
// the plan (`Settings.savePlan`: which rows refuse it, the wallet an accepted one leaves, a refusal changes nothing), the closing of an
// account of the plan (the targets of the rest come back to 100), and a file of version 19 (a wallet with no plan), which must give after
// its step to version 20 the very numbers it gave before it.
// usage: node .checks/probes/plan.cjs [--runs N] [--seed S] [--app <tree>] [--before <tree of the tranche before>]
// `--before` runs every wallet of version 19 through that tree too and holds its summary, allocation, hints, plan for 500 and history to
// the new tree's: no difference may be (the layer runs without it, as the old tree is a checkout of the commit before).

"use strict";
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 600, seed: 505050 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs, upTo = (k) => P.int(k);
const args = process.argv.slice(2), beforeAt = args.indexOf("--before");
const OLD = beforeAt >= 0 ? require(path.resolve(args[beforeAt + 1], "tools", "wallet.cjs")).loadCore() : null;
const has = (o, k) => Object.hasOwn(o, k);
const clone = (x) => JSON.parse(JSON.stringify(x));
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const shuffle = (l) => { const a = [...l]; for(let i = a.length - 1; i > 0; i--) { const j = upTo(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const quarters = (lo, hi) => (lo * 4 + upTo((hi - lo) * 4 + 1)) / 4;

const KNOWN = ["equities", "metals", "bonds"];
const FX = { EUR: 1, USD: 2, PLN: 4 };           // the units of each in a euro: exact in binary, so every sum is
const TARGETS = [0, 5, 10, 20, 25, 30, 40, 50, 60, 75];
const OFFICIAL = core.Cash.ROLES;

// ---------------------------------------------------------------- the wallets
/** A wallet as plain data (the file's shape, not yet opened). `plain`: no category or account carries a mark of the plan. */
function shape() {
  const cats = shuffle(KNOWN).filter(() => rnd() < 0.75);
  const w = { lang: pick(["en", "pl", "pt"]), categories: {}, buckets: {}, assets: [], cash: [], strange: false };
  for(const c of cats) {
    const inPlan = rnd() < 0.72;
    w.categories[c] = { in_plan: inPlan, target_pct: inPlan ? pick(TARGETS) : 0, buy: rnd() < 0.5 };
    w.buckets[`b-${c}`] = { category: c };
    for(let k = pick([0, 1, 1, 2]); k > 0; k--) w.assets.push({ id: `a${w.assets.length}`, name: `I${w.assets.length}`, category: c, bucket: `b-${c}`,
      currency: pick(["EUR", "EUR", "USD", "PLN"]), opening_quantity: pick([0, 1, 2, 5, 10]), price: pick([0, 10, 25, 100, 250]) });
  }
  const lacking = KNOWN.filter(c => !cats.includes(c));
  if(lacking.length && rnd() < 0.1) { // an instrument of a category the wallet has not: it counts in the sum, and has no row
    const c = pick(lacking);
    w.buckets[`b-${c}`] = { category: c };
    w.assets.push({ id: `a${w.assets.length}`, name: "Stray", category: c, bucket: `b-${c}`, currency: "EUR", opening_quantity: 2, price: pick([10, 100]) });
    w.strange = true;
  }
  const loan = rnd() < 0.6, roles = loan ? OFFICIAL : OFFICIAL.filter(r => r === "emergency" || r === "other"); // a role of the home and the loan needs the part
  for(let i = upTo(5); i > 0; i--) {
    const inPlan = rnd() < 0.45;
    w.cash.push({ id: `c${w.cash.length}`, name: `Account ${w.cash.length}`, role: pick(roles), currency: pick(["EUR", "EUR", "USD", "PLN"]),
      amount: rnd() < 0.13 ? -quarters(1, 300) : quarters(0, 4000), in_plan: inPlan, target_pct: inPlan ? pick(TARGETS) : 0 });
  }
  w.parts = loan ? ["cash", "emergency", "loan"] : ["cash", "emergency"];
  const kind = loan ? pick(["none", "deposit", "owned", "owned"]) : "none";
  const value = pick([100000, 250000, 313000.5]), owed = pick([0, 50000, 120000.25, 400000]);
  w.home = { kind, value, owed };
  w.house = { purchase_price: kind === "none" ? 0 : value, value: kind === "none" ? 0 : value, deposit_paid: kind === "deposit" ? pick([1000, 24999.75]) : 0,
    deposit_date: null, deed_date: kind === "owned" ? "2025-01-01" : null };
  w.mortgage = { amount: loan && kind === "owned" ? owed : 0, rate_pct: 3, term_months: 360, first_payment_date: "2025-01-01", bank_payment: null,
    prepayment_fee_pct: 0, default_mode: "reduce_term", events: [] };
  return w;
}
/** The wallet of a shape, opened by the logic; `old` leaves every mark of the plan out, as a file of version 19 did. */
function wallet(c, w, old = false) {
  const x = clone({ version: c.WalletFile.FORMAT, settings: { language: w.lang, fx: { USD: FX.USD, PLN: FX.PLN } }, categories: w.categories, buckets: w.buckets,
    assets: w.assets, transactions: [], cash: w.cash, cash_log: [], parts: w.parts, house: w.house, mortgage: w.mortgage });
  if(old) {
    for(const cat of Object.values(x.categories)) { delete cat.in_plan; if(!w.categories) continue; }
    for(const a of x.cash) { delete a.in_plan; delete a.target_pct; }
  }
  return x;
}

// ---------------------------------------------------------------- my count
/** What an instrument is worth in the base currency (a quantity of the opening, no movements). */
const worth = (a) => a.opening_quantity * a.price / FX[a.currency];
/** The value of each category the instruments name, in the order the wallet lists them and then the others. */
function catValues(w) {
  const out = Object.fromEntries(Object.keys(w.categories).map(c => [c, 0]));
  for(const a of w.assets) out[a.category] = (out[a.category] || 0) + worth(a);
  return out;
}
const accountBase = (a) => a.amount / FX[a.currency];
const equityOf = (w) => w.home.kind === "owned" ? w.home.value - w.home.owed : w.home.kind === "deposit" ? w.house.deposit_paid : 0;
/** The plan of the wallet, by my count: the rows, what is outside, the investments and the net worth. */
function mine(w) {
  const vals = catValues(w), own = Object.keys(w.categories);
  const cats = own.filter(c => w.categories[c].in_plan !== false), accounts = w.cash.filter(a => a.in_plan === true);
  const strange = Object.keys(vals).filter(c => !own.includes(c));
  const values = [...cats.map(c => vals[c]), ...accounts.map(a => Math.max(0, accountBase(a)))];
  const sum = values.reduce((a, b) => a + b, 0) + strange.reduce((a, c) => a + vals[c], 0);
  const aims = [...cats.map(c => Number(w.categories[c].target_pct || 0)), ...accounts.map(a => Number(a.target_pct || 0))];
  const aimed = aims.reduce((a, b) => a + b, 0);
  const rows = [...cats.map(c => ["category", c]), ...accounts.map(a => ["account", a.id])].map(([kind, id], i) => ({
    kind, id, value: values[i], share: sum ? values[i] / sum * 100 : 0, target: aimed ? aims[i] / aimed * 100 : 0,
    buy: kind === "category" ? !!w.categories[id].buy : false }));
  const investments = Object.values(vals).reduce((a, b) => a + b, 0);
  const cash = w.cash.reduce((a, c) => a + accountBase(c), 0), net = investments + cash + equityOf(w);
  const outside = [...own.filter(c => w.categories[c].in_plan === false).map(c => ({ kind: "category", id: c, value: vals[c] })),
    ...w.cash.filter(a => a.in_plan !== true).map(a => ({ kind: "account", id: a.id, value: accountBase(a) })),
    ...(w.parts.includes("loan") ? [{ kind: "house", id: "house", value: equityOf(w) }] : [])]
    .map(r => ({ ...r, share: net > 0 ? r.value / net * 100 : null }));
  return { rows, outside, investments, net };
}
/**
 * The whole numbers which add up to 100 and come nearest to the weights in proportion (the largest remainders, the earlier first where
 * they are equal); equal where all are 0. In integers: the weights are tenths, so no remainder is a matter of a rounding.
 */
function hundred(weights) {
  const w = weights.map(x => Math.round(x * 10)), total = w.reduce((a, b) => a + b, 0);
  const num = total > 0 ? w.map(x => x * 100) : w.map(() => 100), den = total > 0 ? total : w.length;
  const whole = num.map(x => Math.floor(x / den)), rest = num.map((x, i) => x - whole[i] * den);
  let spare = 100 - whole.reduce((a, b) => a + b, 0);
  for(const i of rest.map((r, k) => k).sort((a, b) => rest[b] - rest[a] || a - b)) if(spare-- > 0) whole[i]++;
  return whole;
}

// ---------------------------------------------------------------- the plan rows of a save
const GARBAGE = ["abc", -5, 150, 100.5];
/** Rows for a save: the items in or out of the plan with targets; most add up to 100, a few are broken in a way my count knows. */
function rowsFor(d) {
  const items = core.Settings.planItems(d);
  const rows = items.filter(() => rnd() < 0.93).map(i => ({ kind: i.kind, id: i.id, in_plan: rnd() < 0.8 ? i.in_plan : !i.in_plan, target_pct: pick(TARGETS),
    ...(i.kind === "category" && rnd() < 0.7 ? { buy: rnd() < 0.5 } : {}) }));
  const aimed = rows.filter(r => r.in_plan);
  if(rnd() < 0.75 && aimed.length) { // the targets of those in the plan add up to 100
    let rest = 100;
    aimed.forEach((r, i) => { r.target_pct = i === aimed.length - 1 ? rest : upTo(rest + 1); rest -= r.target_pct; });
  }
  if(rnd() < 0.05 && rows.length) pick(rows).target_pct = pick(GARBAGE);
  if(rnd() < 0.04 && rows.length) rows.push({ ...pick(rows) });                                  // one twice
  if(rnd() < 0.04) rows.push({ kind: pick(["category", "account"]), id: "nothing-of-the-sort", in_plan: true, target_pct: 0 });
  if(rnd() < 0.04 && rows.length) pick(rows).in_plan = pick(["yes", 1, null]);
  if(rnd() < 0.04 && rows.length) pick(rows).target_pct = pick([null, ""]);
  return rnd() < 0.2 ? shuffle(rows) : rows;
}
/** What my count says of a plan save: the refusal key, or the items the wallet is to hold after it. */
function saveCount(d, rows) {
  const items = core.Settings.planItems(d).map(i => ({ ...i })), at = new Map(items.map(i => [`${i.kind}:${i.id}`, i]));
  const seen = new Set(), given = [];
  const faults = [];
  for(const r of rows) {
    const item = at.get(`${r.kind}:${r.id}`);
    if(!item) { faults.push("err_value_choice"); continue; }
    if(seen.has(`${r.kind}:${r.id}`)) { faults.push("err_plan_twice"); continue; }
    seen.add(`${r.kind}:${r.id}`);
    if(typeof r.in_plan !== "boolean") { faults.push("err_value_choice"); continue; }
    const t = r.target_pct === null || r.target_pct === "" ? 0 : r.target_pct;
    if(typeof t !== "number" || !(t >= 0 && t <= 100)) { faults.push("err_value_range"); continue; }
    Object.assign(item, { in_plan: r.in_plan, target_pct: r.in_plan ? t : 0 });
    if(item.kind === "category" && r.buy !== undefined) item.buy = !!r.buy;
    if(r.in_plan) given.push(item);
  }
  if(faults.length) return { refused: faults };
  const total = given.reduce((a, i) => a + i.target_pct, 0);
  if(given.length && Math.abs(total - 100) >= 0.001) return { refused: ["err_category_sum"] };
  return { items };
}
const attempt = (fn) => { try { fn(); return null; } catch(e) { if(!(e instanceof core.Rules.RuleError)) throw e; return e.key; } };
const brief = (rows) => JSON.stringify(rows).slice(0, 260);

// ---------------------------------------------------------------- the run
const off = { rows: [], outside: [], whole: [], level: [], save: [], kept: [], close: [], file: [], before: [] };
const seen = {};
let compared = 0, levelled = 0, saves = 0, closes = 0, files = 0, against = 0;
for(let i = 0; i < RUNS; i++) {
  const w = shape(), d = core.WalletFile.normalize(wallet(core, w)), m = mine(w);
  const sound = !w.strange && !core.WalletFile.check(d).length;
  bump(seen, `${Object.keys(w.categories).length} categories, ${w.cash.length} accounts`);
  if(m.rows.some(r => r.kind === "account")) bump(seen, "an account in the plan");
  if(w.cash.some(a => accountBase(a) < 0 && a.in_plan)) bump(seen, "an account in the plan with a negative balance");
  if(m.outside.some(r => r.kind === "category")) bump(seen, "a category outside the plan");
  if(m.outside.some(r => r.kind === "house")) bump(seen, "the home among what is outside");
  if(w.strange) bump(seen, "an instrument of a category the wallet lacks");
  if(m.net <= 0) bump(seen, "a net worth which is 0 or less");
  if(m.rows.length && m.rows.every(r => r.target === 0)) bump(seen, "a plan with no target");

  // the rows of the plan, and what is outside it
  const rows = core.Valuation.planRows(d), outside = core.Valuation.outsidePlan(d), sum = core.Valuation.summary(d);
  compared += rows.length + outside.length;
  if(rows.length !== m.rows.length || rows.some((r, k) => r.kind !== m.rows[k].kind || r.id !== m.rows[k].id || r.buy !== m.rows[k].buy
    || !near(r.value, m.rows[k].value) || !near(r.share, m.rows[k].share) || !near(r.target, m.rows[k].target))) off.rows.push(`run ${i}: ${brief(rows)} against my count ${brief(m.rows)}`);
  if(outside.length !== m.outside.length || outside.some((r, k) => r.kind !== m.outside[k].kind || r.id !== m.outside[k].id || !near(r.value, m.outside[k].value)
    || (r.share === null) !== (m.outside[k].share === null) || (r.share !== null && !near(r.share, m.outside[k].share)))) off.outside.push(`run ${i}: ${brief(outside)} against my count ${brief(m.outside)}`);
  if(!near(sum.investments, m.investments) || !near(sum.net_worth, m.net)) off.whole.push(`run ${i}: investments ${sum.investments}, net worth ${sum.net_worth} against ${m.investments}, ${m.net}`);
  const shares = rows.reduce((a, r) => a + r.share, 0), aims = rows.reduce((a, r) => a + r.target, 0);
  if(rows.length && !w.strange && !near(shares, 100) && shares !== 0 || rows.length && !near(aims, 100) && aims !== 0) off.whole.push(`run ${i}: the shares add up to ${shares}, the targets to ${aims}`);

  // the targets brought to 100
  const rr = core.Settings.planItems(d).map(r => ({ ...r, target_pct: pick([...TARGETS, 0, 0, 33.3, "abc", -4, null, Infinity]) }));
  const before = JSON.stringify(rr), got = core.Settings.levelTargets(rr);
  const inside = rr.map((r, k) => k).filter(k => rr[k].in_plan);
  const want = hundred(inside.map(k => Number(rr[k].target_pct) > 0 && Number.isFinite(Number(rr[k].target_pct)) ? Number(rr[k].target_pct) : 0));
  levelled++;
  if(JSON.stringify(rr) !== before) off.level.push(`run ${i}: the rows given were changed`);
  else if(got.length !== rr.length || inside.some((k, n) => got[k].target_pct !== want[n]) || rr.some((r, k) => !r.in_plan && JSON.stringify(got[k]) !== JSON.stringify(r))
    || got.some((r, k) => r.id !== rr[k].id || r.kind !== rr[k].kind)) off.level.push(`run ${i}: ${JSON.stringify(got.map(r => r.target_pct))} for ${JSON.stringify(rr.map(r => [r.in_plan, r.target_pct]))}, my count ${JSON.stringify(want)}`);

  // the save of the plan
  if(sound) {
    const given = rowsFor(d), text = core.WalletFile.serialize(d), count = saveCount(d, given);
    const key = attempt(() => core.Settings.savePlan(d, clone(given)));
    saves++;
    if(count.refused) {
      bump(seen, `a plan save refused: ${count.refused[0]}`);
      if(!key) off.save.push(`run ${i}: saved, though by my count it is refused (${count.refused}): ${brief(given)}`);
      else if(!count.refused.includes(key)) off.save.push(`run ${i}: refused with ${key}, by my count with one of ${count.refused}: ${brief(given)}`);
      if(core.WalletFile.serialize(d) !== text) off.kept.push(`run ${i}: refused with ${key} and the wallet changed`);
    }
    else {
      bump(seen, "a plan save accepted");
      if(key) off.save.push(`run ${i}: refused with ${key}, by my count it is saved: ${brief(given)}`);
      else {
        const now = core.Settings.planItems(d);
        if(JSON.stringify(now) !== JSON.stringify(count.items)) off.save.push(`run ${i}: the plan after the save is ${JSON.stringify(now)}, by my count ${JSON.stringify(count.items)}`);
        if(core.WalletFile.check(d).length) off.save.push(`run ${i}: the wallet does not open after the save: ${core.WalletFile.check(d)[0]}`);
        if(!near(core.Valuation.summary(d).net_worth, m.net)) off.save.push(`run ${i}: the save changed what the wallet is worth`);
      }
    }
  }

  // the closing of an account of the plan: the targets of the rest come back to 100
  const e = core.WalletFile.normalize(wallet(core, w));
  const plan = core.Settings.planItems(e), gone = e.cash.filter(a => a.in_plan === true);
  if(sound && gone.length) {
    const target = pick(gone), leaves = target.in_plan && Number(target.target_pct) > 0;
    for(const a of e.cash) if(a.id === target.id) a.amount = 0;
    const key = attempt(() => core.Cash.close(e, target.id));
    closes++;
    if(key) off.close.push(`run ${i}: closing ${target.id} with nothing in it is refused with ${key}`);
    else {
      const rest = plan.filter(it => !(it.kind === "account" && it.id === target.id));
      const inRest = rest.filter(it => it.in_plan), kept = core.Settings.planItems(e);
      const wantNow = leaves && inRest.length ? hundred(inRest.map(it => it.target_pct)) : inRest.map(it => it.target_pct);
      const gotNow = kept.filter(it => it.in_plan).map(it => it.target_pct);
      bump(seen, leaves ? "an account with a target closed" : "an account of the plan with no target closed");
      if(JSON.stringify(wantNow) !== JSON.stringify(gotNow) || kept.length !== rest.length || e.cash.some(a => a.id === target.id)) off.close.push(`run ${i}: after closing ${target.id} the targets are ${JSON.stringify(gotNow)}, by my count ${JSON.stringify(wantNow)}`);
    }
  }
  // closing one which is outside the plan changes no target
  const out = e.cash.filter(a => a.in_plan !== true);
  if(sound && out.length) {
    const target = pick(out), at = JSON.stringify(core.Settings.planItems(e).filter(it => !(it.kind === "account" && it.id === target.id)));
    target.amount = 0;
    const key = attempt(() => core.Cash.close(e, target.id));
    if(key || JSON.stringify(core.Settings.planItems(e)) !== at) off.close.push(`run ${i}: closing ${target.id}, which is outside the plan, ${key ? "is refused with " + key : "changes the plan"}`);
    else bump(seen, "an account outside the plan closed");
  }

  // a file of version 19: no plan in it, the numbers it gave
  const text19 = JSON.stringify({ ...wallet(core, w, true), version: 19 });
  const opened = core.WalletFile.parse(text19);
  files++;
  const rows19 = core.Valuation.planRows(opened), s19 = core.Valuation.summary(opened);
  const old = mineOld(w);
  if(opened.cash.some(a => a.in_plan !== false || a.target_pct !== 0) || Object.values(opened.categories).some(c => c.in_plan !== true)) off.file.push(`run ${i}: the step to 20 gave ${JSON.stringify(opened.cash)} ${JSON.stringify(opened.categories)}`);
  else if(rows19.length !== old.length || rows19.some((r, k) => r.kind !== "category" || r.id !== old[k].id || !near(r.value, old[k].value) || !near(r.share, old[k].share) || !near(r.target, old[k].target) || r.buy !== old[k].buy)
    || !near(s19.investments, old.reduce((a, r) => a + r.value, 0) + stray(w))) off.file.push(`run ${i}: a file of version 19 gives ${brief(rows19)}, the old rule ${brief(old)}`);
  if(core.Valuation.outsidePlan(opened).some(r => r.kind === "category")) off.file.push(`run ${i}: a file of version 19 has a category outside the plan`);

  // the tree before: the same file gives it the same numbers
  if(OLD) {
    const was = OLD.WalletFile.parse(text19), copy = (c, x) => ({
      summary: c.Valuation.summary(x), hints: c.Advice.recommendations(x, "2026-12-29"), plan: c.Plan.contribution(x, 500, true), again: c.Plan.contribution(x, 120.5, false, 30),
      portfolio: c.WalletHistory.portfolio(x, null) });
    const a = copy(OLD, was), b = copy(core, opened);
    const allocation = (was.categories && OLD.Valuation.allocation(was)).map(r => ({ id: r.category, value: r.value, share: r.share, target: r.target, buy: r.buy }));
    against++;
    if(JSON.stringify(a) !== JSON.stringify(b)) off.before.push(`run ${i}: ${Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join(", ")} differ`);
    if(JSON.stringify(allocation) !== JSON.stringify(rows19.map(r => ({ id: r.id, value: r.value, share: r.share, target: r.target, buy: r.buy })))) off.before.push(`run ${i}: the old allocation and the new rows differ`);
  }
}
/** The old rule of the allocation, by my count: every category the wallet has, its value, its share of their sum and its target over the sum of the targets. */
function mineOld(w) {
  const vals = catValues(w), own = Object.keys(w.categories), strange = Object.keys(vals).filter(c => !own.includes(c));
  const sum = Object.values(vals).reduce((a, b) => a + b, 0), aimed = own.reduce((a, c) => a + Number(w.categories[c].target_pct || 0), 0);
  void strange;
  return own.map(c => ({ id: c, value: vals[c], share: sum ? vals[c] / sum * 100 : 0, target: aimed ? w.categories[c].target_pct / aimed * 100 : 0, buy: !!w.categories[c].buy }));
}
/** The value of the instruments of categories the wallet lacks, which the investments count and the rows do not list. */
function stray(w) { const vals = catValues(w); return Object.keys(vals).filter(c => !has(w.categories, c)).reduce((a, c) => a + vals[c], 0); }

console.log(`${RUNS} wallets; ${compared} rows compared; ${saves} plan saves, ${closes} closings, ${files} files of version 19${OLD ? `, ${against} against the tree before` : ""}`);
console.log("   what came of them:"); list(seen);
const min = Math.max(1, Math.floor(RUNS / 100));
const lack = thin(seen, ["an account in the plan", "an account in the plan with a negative balance", "a category outside the plan", "the home among what is outside",
  "an instrument of a category the wallet lacks", "a plan with no target", "a plan save accepted", "a plan save refused: err_category_sum", "a plan save refused: err_value_choice",
  "an account with a target closed", "an account outside the plan closed"], min);
const too = lack.length ? "; TOO FEW: " + lack.join(", ") : "";
say(!off.rows.length && !off.outside.length && !off.whole.length, `the rows of the plan and what is outside it are as by my count: kinds, ids and order, values, shares, targets over their sum, buying, the home only where the loan is kept, no share where the net worth is 0 or less, and the investments of every category (${compared} lines)${too}` + show([...off.rows, ...off.outside, ...off.whole]));
say(!off.level.length && levelled > 0, `the targets brought to 100 are the whole numbers nearest in proportion, by the largest remainders, zeros stay, all zeros are shared equally, the rows outside the plan and those given are left alone (${levelled} lists)` + show(off.level));
say(!off.save.length && saves > 0, `a save of the plan is refused for an item the wallet lacks, one twice, a mark which is no boolean, a target outside 0 to 100 and a sum which is not 100, and otherwise leaves the plan my count says, a wallet which opens and as much worth (${saves} saves)` + show(off.save));
say(!off.kept.length && saves > 0, "a refused save of the plan changes nothing" + show(off.kept));
say(!off.close.length && closes > 0, `closing an account of the plan with a target brings the targets of the rest back to 100, and one with none or outside the plan changes no target (${closes} closings)` + show(off.close));
say(!off.file.length && files > 0, `a file of version 19 comes out with every category in the plan, no account, and the numbers the old rule gave (${files} files)` + show(off.file));
if(OLD) say(!off.before.length && against > 0, `the tree before and this one give a file of version 19 the same summary, hints, plans for an amount, history and allocation (${against} files)` + show(off.before));
done();
