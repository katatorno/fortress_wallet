// .checks/probes/plan.cjs
//
// Random wallets with a plan of investing (categories and cash accounts in it or outside it, with their targets, a home with a loan or
// none, accounts with a negative balance, an instrument of a category the wallet lacks), held to a count of their own: the rows of the plan
// and what is outside it (`Valuation.planRows`, `Valuation.outsidePlan`), the targets brought to 100 (`Settings.levelTargets`), the save of
// the plan (`Settings.savePlan`: which rows refuse it, the wallet an accepted one leaves, a refusal changes nothing), the closing of an
// account of the plan (the targets of the rest come back to 100), a file of version 19 (a wallet with no plan), which must give after
// its step to version 20 the very numbers it gave before it, and the split of an amount (`Plan.contribution`, `Plan.purchases`): the
// fund and the pot, then the items of the plan which take part (a bought category in it, an account in it with a target, the accounts in
// several currencies) raised to a common level, counted here by sorting them by what each stands at per part of the level and not by
// narrowing the level down as the code does; the whole amount placed, nothing to what is outside the plan, nobody above the level served
// before someone below it, the shares before and after by the key of the item, and one category bought whole.
// usage: node .checks/probes/plan.cjs [--runs N] [--seed S] [--app <tree>] [--before <tree of the tranche before>]
// `--before` runs every wallet of version 19 through that tree too and holds its summary, allocation, hints, plans for 500 and for 120.5,
// the plan of each category with a target (250 into it) and history to the new tree's: no difference may be (the layer runs without it, as the old tree is a checkout of the commit before).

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

// ---------------------------------------------------------------- the split of an amount, by my count
/** The wallet of a shape as the contribution is asked of it: every bucket and instrument with a target of its own, a fund, a share for the pot. */
function forContribution(c, w, target, share) {
  const d = c.WalletFile.normalize(wallet(c, w));
  for(const b of Object.values(d.buckets)) b.target_pct_in_category = 100;
  for(const a of d.assets) a.target_in_bucket = 100;
  d.settings.emergency_target = target; d.settings.prepay_share_pct = share;
  return d;
}
/**
 * The amount shared between the items which take part, by the level they are raised to: each item `k` of target `t` stands at `t / sum`
 * of a level L, and gets what lifts it from where it stands to its part of L, no one gets less than 0 and the whole is the amount. Found
 * by the order of the items by what they stand at per part of the level, not by narrowing L down: the first `n` of them take the
 * amount when L, which `n` of them make, is not above where the next one stands.
 */
function levelSplit(items, amount) {
  const out = new Map(items.map(i => [i.key, 0]));
  const live = items.filter(i => i.target > 0);
  if(!(amount > 0) || !live.length) return out;
  const weight = live.reduce((a, i) => a + i.target, 0);
  const order = live.map(i => ({ key: i.key, part: i.target / weight, at: Math.max(0, i.value) })).sort((a, b) => a.at / a.part - b.at / b.part);
  let held = 0, parts = 0, level = 0;
  for(let n = 0; n < order.length; n++) {
    held += order[n].at; parts += order[n].part;
    level = (amount + held) / parts;
    if(n === order.length - 1 || level <= order[n + 1].at / order[n + 1].part) break;
  }
  for(const o of order) out.set(o.key, Math.max(0, o.part * level - o.at));
  return out;
}
/** What the plan does with an amount by my count: the fund, the pot, and what each item taking part gets of the rest. */
function mineSplit(w, amount, fill, share, target) {
  const vals = catValues(w), have = w.cash.filter(a => a.role === "emergency").reduce((a, c) => a + accountBase(c), 0);
  let left = amount;
  const out = { fund: null, pot: null, split: new Map(), takers: [], left: 0, placed: 0 };
  const deficit = Math.max(0, target - have);
  if(fill && deficit > 0) { const e = Math.min(deficit, left); if(e > 0.005) { out.fund = { account: w.cash.find(a => a.role === "emergency")?.id ?? null, base: e }; left -= e; } }
  if(left > 0.005 && share > 0 && w.mortgage.amount > 0) {
    out.pot = { account: w.cash.find(a => a.role === "prepay")?.id ?? null, base: left * share / 100 };
    left -= out.pot.base;
  }
  const put = (id) => (out.fund && out.fund.account === id ? out.fund.base : 0) + (out.pot && out.pot.account === id ? out.pot.base : 0);
  const items = [
    ...Object.keys(w.categories).filter(c => w.categories[c].in_plan !== false && w.categories[c].buy).map(c => ({ key: c, kind: "category", target: Number(w.categories[c].target_pct || 0), value: vals[c] })),
    ...w.cash.filter(a => a.in_plan === true && Number(a.target_pct) > 0).map(a => ({ key: `account:${a.id}`, kind: "account", target: Number(a.target_pct), value: Math.max(0, accountBase(a) + put(a.id)) }))];
  out.takers = items;
  out.left = left;
  out.split = levelSplit(items, left > 0.005 ? left : 0);
  out.placed = (out.fund ? out.fund.base : 0) + (out.pot ? out.pot.base : 0) + (items.some(i => i.target > 0) && left > 0.005 ? left : 0);
  out.put = put;
  return out;
}
/** What the lines of a plan give each item of the plan (a category by the purchases, the unplaced and the skipped under it; an account by its cash line). */
function fromLines(w, lines) {
  const category = Object.fromEntries(w.assets.map(a => [a.id, a.category])), bucket = Object.fromEntries(Object.entries(w.buckets).map(([b, x]) => [b, x.category]));
  const got = new Map(), stray = [];
  const add = (k, x) => got.set(k, (got.get(k) || 0) + x);
  for(const l of lines) {
    if(l.kind === "buy" || l.kind === "skip") add(category[l.asset_id], l.base);
    else if(l.kind === "unassigned") { if(l.bucket && bucket[l.bucket]) add(bucket[l.bucket], l.base); else stray.push(l); }
  }
  return { got, stray };
}
/** The shares of the plan by key after the lines are booked, by my count: the purchases added to their categories, what the cash lines put on an account added to it. */
function sharesAfter(w, lines) {
  const vals = catValues(w), category = Object.fromEntries(w.assets.map(a => [a.id, a.category]));
  for(const l of lines) if(l.kind === "buy") vals[category[l.asset_id]] += l.base;
  const keyed = [...Object.keys(vals).filter(c => !has(w.categories, c) || w.categories[c].in_plan !== false).map(c => [c, vals[c]]),
    ...w.cash.filter(a => a.in_plan === true).map(a => [`account:${a.id}`, Math.max(0, accountBase(a) + lines.filter(l => l.kind === "cash" && l.account_id === a.id).reduce((s, l) => s + l.base, 0))])];
  const sum = keyed.reduce((a, [, v]) => a + v, 0);
  return Object.fromEntries(keyed.map(([k, v]) => [k, sum ? v / sum * 100 : 0]));
}

// ---------------------------------------------------------------- the run
const off = { note: [], worth: [], preview: [], typed: [], rows: [], outside: [], whole: [], level: [], save: [], kept: [], close: [], file: [], before: [], split: [], where: [], levels: [], outsideGot: [], shares: [], purchases: [] };
const seen = {};
let asked = 0, compared = 0, levelled = 0, saves = 0, closes = 0, files = 0, against = 0, splits = 0, buys = 0;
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

  // what the plan holds, the plan as a table would have it with its boxes ticked, and the sum of the targets typed
  {
    const held = m.rows.reduce((a, r) => a + r.value, 0) + stray(w), want = { value: held, share: m.net > 0 ? held / m.net * 100 : null };
    const got = core.Valuation.planWorth(d);
    if(!near(got.value, want.value) || (got.share === null) !== (want.share === null) || (got.share !== null && !near(got.share, want.share))) off.worth.push(`run ${i}: ${JSON.stringify(got)} against my count ${JSON.stringify(want)}`);
    const keys = [...Object.keys(w.categories), ...w.cash.map(a => `account:${a.id}`)], ticked = keys.filter(() => rnd() < 0.5);
    const vals = catValues(w), stray0 = stray(w);
    const worthOf = (k) => k.startsWith("account:") ? Math.max(0, accountBase(w.cash.find(a => a.id === k.slice(8)))) : vals[k];
    const sum = ticked.reduce((a, k) => a + worthOf(k), 0) + stray0;
    const mineShares = Object.fromEntries(keys.filter(k => ticked.includes(k)).map(k => [k, sum ? worthOf(k) / sum * 100 : 0]));
    const pre = core.Valuation.planPreview(d, ticked);
    asked++;
    if(Object.keys(pre).sort().join() !== Object.keys(mineShares).sort().join() || Object.keys(pre).some(k => !near(pre[k], mineShares[k]))) off.preview.push(`run ${i}: ${brief(pre)} against my count ${brief(mineShares)} for ${ticked}`);
    const typed = Array.from({ length: upTo(6) }, () => ({ in_plan: rnd() < 0.7, target_pct: pick([...TARGETS, 33.3, "12", " 7.5 ", "", null, "abc", -3, Infinity, 100]) }));
    const read = (t) => typeof t === "number" ? (Number.isFinite(t) && t > 0 ? t : 0) : typeof t === "string" ? (t.trim() !== "" && Number.isFinite(Number(t)) && Number(t) > 0 ? Number(t) : 0) : 0;
    const inside = typed.filter(r => r.in_plan), total = Math.round(inside.reduce((a, r) => a + read(r.target_pct), 0) * 1000) / 1000;
    const said = core.Settings.planSum(typed.map(r => ({ ...r })));
    if(said.count !== inside.length || !near(said.sum, total) || !near(said.diff, total - 100) || said.ok !== (!inside.length || Math.abs(total - 100) < 0.001)) off.typed.push(`run ${i}: ${JSON.stringify(said)} for ${JSON.stringify(typed)}, my count ${total}`);
    if(inside.length && Math.abs(total - 100) < 0.001) bump(seen, "a sum typed which is 100");
    if(inside.length && Math.abs(total - 100) >= 0.001) bump(seen, "a sum typed which is not 100");
  }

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

  // the split of an amount: by the level, nothing outside the plan, the whole amount placed, the shares before and after
  if(!core.WalletFile.check(d).length) {
    const amount = pick([0, 0.004, 0.4, 37.5, 100, 500, 1234.5, 5000, 20000]), fill = rnd() < 0.7, share = pick([0, 20, 30, 50]), goal = pick([0, 100, 800, 5000]);
    const dc = forContribution(core, w, goal, share), plan = core.Plan.contribution(dc, amount, fill, share), mi = mineSplit(w, amount, fill, share, goal);
    const cash = plan.lines.filter(l => l.kind === "cash");
    const labelOf = (role) => core.Texts.roleLabel(dc, role);
    const fundLine = cash.find(l => l.label === labelOf("emergency")), potLine = cash.find(l => l.label === labelOf("prepay"));
    const accountLines = cash.filter(l => l !== fundLine && l !== potLine), { got, stray } = fromLines(w, plan.lines);
    splits++;
    const tol = 0.005 * (mi.takers.length + Object.keys(w.buckets).length + 2) + 1e-6, spread = plan.lines.reduce((a, l) => a + l.base, 0);
    const why = [];
    if(Math.abs(spread - mi.placed) > tol) why.push(`the lines add up to ${spread}, by my count ${mi.placed} are placed`);
    if(!!fundLine !== !!mi.fund || (fundLine && (fundLine.account_id !== mi.fund.account || !near(fundLine.base, mi.fund.base)))) why.push(`the fund: ${JSON.stringify(fundLine)} against ${JSON.stringify(mi.fund)}`);
    if(!!potLine !== !!mi.pot || (potLine && (potLine.account_id !== mi.pot.account || !near(potLine.base, mi.pot.base)))) why.push(`the pot: ${JSON.stringify(potLine)} against ${JSON.stringify(mi.pot)}`);
    if(plan.lines.findIndex(l => l.kind !== "cash") >= 0 && plan.lines.slice(plan.lines.findIndex(l => l.kind !== "cash")).some(l => l.kind === "cash")) why.push("a cash line comes after a purchase");
    if(accountLines.some((l, k) => k > 0 && w.cash.findIndex(a => a.id === l.account_id) < w.cash.findIndex(a => a.id === accountLines[k - 1].account_id))) why.push("the lines of the accounts are not in the order of the list");
    for(const t of mi.takers) {
      const x = mi.split.get(t.key) || 0;
      const have = t.kind === "account" ? accountLines.filter(l => `account:${l.account_id}` === t.key).reduce((a, l) => a + l.base, 0) : got.get(t.key) || 0;
      if(Math.abs(have - x) > 0.006) why.push(`${t.key} gets ${have}, by my count ${x}`);
    }
    if(stray.length) why.push(`a line of no bucket and no category: ${JSON.stringify(stray[0])}`);
    if(why.length) off.split.push(`run ${i}: ${why.slice(0, 3).join("; ")}`);
    // whom the money goes to: only the items taking part, at their level: one which gets stands at the level, one which gets nothing stands at it or above
    const takes = new Set(mi.takers.filter(t => t.target > 0).map(t => t.key));
    const outsideGot = [...got.keys()].filter(c => !takes.has(c) && got.get(c) > 0.005).concat(accountLines.filter(l => !takes.has(`account:${l.account_id}`)).map(l => `account:${l.account_id}`));
    if(outsideGot.length) off.outsideGot.push(`run ${i}: ${outsideGot.join(", ")} get a line, and do not take part`);
    const total = [...takes].reduce((a, k) => a + mi.takers.find(t => t.key === k).target, 0);
    const standing = mi.takers.filter(t => takes.has(t.key)).map(t => {
      const own = t.kind === "account" ? accountLines.filter(l => `account:${l.account_id}` === t.key).reduce((a, l) => a + l.base, 0) : got.get(t.key) || 0;
      return { key: t.key, part: t.target / total, before: t.value, own };
    });
    const gets = standing.filter(s => s.own > 0.01), level = gets.length ? Math.max(...gets.map(s => (s.before + s.own) / s.part)) : null;
    if(level !== null && (gets.some(s => (s.before + s.own) / s.part < level - 0.03 / s.part) || standing.some(s => s.own <= 0.005 && s.before / s.part < level - 0.03 / s.part))) {
      off.levels.push(`run ${i}: ${JSON.stringify(standing.map(s => [s.key, s.part, s.before, s.own]))} at level ${level}`);
    }
    if(gets.length) bump(seen, "an amount which raises the lowest to a common level");
    if(accountLines.length) bump(seen, "a plan which puts money on an account");
    if(accountLines.some(l => w.cash.find(a => a.id === l.account_id).role === "emergency") && fundLine) bump(seen, "the fund account of the plan which takes the plan's money after the fund");
    if(standing.some(s => s.own <= 0.005) && gets.length) bump(seen, "an item of the plan which gets nothing, standing above the level");
    if(Object.keys(w.categories).some(c => w.categories[c].in_plan === false && w.categories[c].buy && (catValues(w)[c] || 0) > 0)) bump(seen, "a bought category outside the plan which holds something");
    if(mi.takers.every(t => !(t.target > 0)) && mi.left > 0.005) bump(seen, "an amount with no one to take it");
    if(fundLine && potLine) bump(seen, "an amount for the fund, the pot and the plan");
    // the shares before and after
    const was = sharesAfter(w, []), now = sharesAfter(w, plan.lines), differs = (a, b) => Object.keys(a).sort().join() !== Object.keys(b).sort().join() || Object.keys(a).some(k => !near(a[k], b[k]));
    if(differs(plan.before_pct, was) || differs(plan.after_pct, now)) off.shares.push(`run ${i}: before ${brief(plan.before_pct)} against ${brief(was)}, after ${brief(plan.after_pct)} against ${brief(now)}`);
    // the purchases of one category: the whole amount into it, no account, no fund, no pot
    const cat = pick([...Object.keys(w.categories), "gems"]), one = core.Plan.purchases(dc, cat, 500), bought = has(w.categories, cat) && w.categories[cat].buy;
    const here = new Set(w.assets.filter(a => a.category === cat).map(a => a.id)), put = one.lines.reduce((a, l) => a + l.base, 0);
    buys++;
    if(one.lines.some(l => l.kind === "cash" || ((l.kind === "buy" || l.kind === "skip") && !here.has(l.asset_id))) || Math.abs(put - (bought ? 500 : 0)) > 0.02) off.purchases.push(`run ${i}: ${cat} (bought: ${!!bought}) ${brief(one.lines)}`);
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
    // the one text which differs on purpose: the note that no category is bought sent the reader to the settings, and sends him to the panel "My plan" now;
    // it is named here and put to one marker in both trees, so that everything else is held to the sign
    const NOTE = "note_no_buy_categories", MARK = "<no category is bought>";
    const named = (c, x, p) => ({ ...p, notes: p.notes.map(n => n === c.Texts.tr(x, NOTE) ? MARK : n) });
    const was = OLD.WalletFile.parse(text19), copy = (c, x) => ({
      summary: c.Valuation.summary(x), hints: c.Advice.recommendations(x, "2026-12-29"), plan: named(c, x, c.Plan.contribution(x, 500, true)), again: named(c, x, c.Plan.contribution(x, 120.5, false, 30)),
      alone: Object.keys(x.categories).filter(k => Number(x.categories[k].target_pct) > 0).map(k => named(c, x, c.Plan.purchases(x, k, 250))),
      portfolio: c.WalletHistory.portfolio(x, null) });
    const a = copy(OLD, was), b = copy(core, opened);
    if(OLD.Texts.tr(was, NOTE) === core.Texts.tr(opened, NOTE) || !core.Texts.tr(opened, NOTE).includes(core.Texts.tr(opened, "plan_title"))) off.note.push(`run ${i}: the note of no category bought reads ${core.Texts.tr(opened, NOTE)}, before it ${OLD.Texts.tr(was, NOTE)}`);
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

console.log(`${RUNS} wallets; ${compared} rows compared; ${saves} plan saves, ${closes} closings, ${splits} amounts split, ${buys} purchases of one category, ${files} files of version 19${OLD ? `, ${against} against the tree before` : ""}`);
console.log("   what came of them:"); list(seen);
const min = Math.max(1, Math.floor(RUNS / 100));
const lack = thin(seen, ["an account in the plan", "an account in the plan with a negative balance", "a category outside the plan", "the home among what is outside",
  "an instrument of a category the wallet lacks", "a plan with no target", "a plan save accepted", "a plan save refused: err_category_sum", "a plan save refused: err_value_choice",
  "an account with a target closed", "an account outside the plan closed", "an amount which raises the lowest to a common level", "a plan which puts money on an account",
  "the fund account of the plan which takes the plan's money after the fund", "an item of the plan which gets nothing, standing above the level", "a bought category outside the plan which holds something",
  "an amount with no one to take it", "an amount for the fund, the pot and the plan", "a sum typed which is 100", "a sum typed which is not 100"], min);
const too = lack.length ? "; TOO FEW: " + lack.join(", ") : "";
say(!off.rows.length && !off.outside.length && !off.whole.length, `the rows of the plan and what is outside it are as by my count: kinds, ids and order, values, shares, targets over their sum, buying, the home only where the loan is kept, no share where the net worth is 0 or less, and the investments of every category (${compared} lines)${too}` + show([...off.rows, ...off.outside, ...off.whole]));
say(!off.worth.length && !off.preview.length && asked > 0, `what the plan holds is the sum of its rows and any category only an instrument names, and its part of the net worth (none where that is 0 or less), and the shares the items would have with the boxes ticked as they are, of their own sum (${asked} wallets)` + show([...off.worth, ...off.preview]));
say(!off.typed.length && asked > 0, "the sum of the targets typed counts the rows in the plan, a text as the number it reads as, what is none as 0, and is whole at 100 to a thousandth or where none is in the plan" + show(off.typed));
say(!off.level.length && levelled > 0, `the targets brought to 100 are the whole numbers nearest in proportion, by the largest remainders, zeros stay, all zeros are shared equally, the rows outside the plan and those given are left alone (${levelled} lists)` + show(off.level));
say(!off.save.length && saves > 0, `a save of the plan is refused for an item the wallet lacks, one twice, a mark which is no boolean, a target outside 0 to 100 and a sum which is not 100, and otherwise leaves the plan my count says, a wallet which opens and as much worth (${saves} saves)` + show(off.save));
say(!off.kept.length && saves > 0, "a refused save of the plan changes nothing" + show(off.kept));
say(!off.close.length && closes > 0, `closing an account of the plan with a target brings the targets of the rest back to 100, and one with none or outside the plan changes no target (${closes} closings)` + show(off.close));
say(!off.file.length && files > 0, `a file of version 19 comes out with every category in the plan, no account, and the numbers the old rule gave (${files} files)` + show(off.file));
say(!off.split.length && splits > 0, `an amount is split as by my count: the fund and the pot first, then each item of the plan which takes part (a bought category in it, an account in it with a target) gets what raises it to the common level, in an exact count by the order of what they stand at, the whole amount placed, the lines of the accounts after those of the fund and the pot and before the purchases (${splits} amounts)` + show(off.split));
say(!off.outsideGot.length && splits > 0, "nothing outside the plan gets anything: no category outside it, none which is not bought, no account outside it or with no target, in the purchases or the cash lines of the plan" + show(off.outsideGot));
say(!off.levels.length && splits > 0, "nobody above the level gets before someone below: every item which gets stands at one level in the end, and none which gets nothing stands below it, counted from the lines and what each held" + show(off.levels));
say(!off.shares.length && splits > 0, "the shares before and after are those of the plan by my count, by the key of the item: what the purchases add to the categories, what the cash lines put on the accounts, the categories only an instrument names in the sum" + show(off.shares));
say(!off.purchases.length && buys > 0, `the plan of one category puts the whole amount into it when it is bought, nothing when it is not or the wallet lacks it, and no line for an account, the fund or the pot (${buys} plans)` + show(off.purchases));
if(OLD) say(!off.note.length && against > 0, `the one text which differs from the tree before, the note that no category is bought, is another there (it sent to the settings) and names the panel "My plan" here (${against} files)` + show(off.note));
if(OLD) say(!off.before.length && against > 0, `the tree before and this one give a file of version 19 the same summary, hints, plans for an amount (but for the note named above), history and allocation (${against} files)` + show(off.before));
done();
