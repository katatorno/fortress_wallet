// .checks/probes/papers.cjs
//
// Random wallets and random choices of their instruments, held to a count of their own written apart from the logic (each
// instrument replayed for each day): the sum, what was put in, the worth before a day's moves, the estimate and the line of
// each instrument ticked (`WalletHistory.portfolio` with a list), that the lines add up to the sum on every day, that with
// everything ticked the days are those with no choice made, and the change of each price in per cent (`priceChanges`).
// usage: node .checks/probes/papers.cjs [--runs N] [--seed S] [--app <tree>] [--before <tree of the tranche before>]
// `--before` holds what the history, the costs and the money put in were in that tree to what they are in this one (the
// layer runs without it, as the old tree is a checkout of the commit before).

"use strict";
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 530530 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const beforeAt = process.argv.indexOf("--before");
const OLD = beforeAt >= 0 ? require(path.resolve(process.argv[beforeAt + 1], "tools", "wallet.cjs")).loadCore() : null;
const TODAY = core.Dates.today();
const bump = (t, k) => { t[k] = (t[k] || 0) + 1; };
const blank = (v) => v === null || v === undefined || v === "";
const day10 = (v) => String(v).slice(0, 10);
const plusDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 864e5).toISOString().slice(0, 10);
const DAYS = ["2019-05-05", "2020-02-29", "2021-09-14", "2022-12-31", "2023-01-01", "2023-10-17", "2024-03-01", "2024-03-02", "2025-06-15", "2025-12-31", "2026-02-02", plusDays(TODAY, -4), plusDays(TODAY, -3), TODAY];
const PAST = DAYS.slice(0, -1);

/** A wallet as plain data; `timed` writes times after some days. */
function shape(timed) {
  const cats = ["equities", "metals", ...(rnd() < 0.3 ? ["gems"] : [])];
  const categories = {}, buckets = {};
  for(const c of cats) { categories[c] = { target_pct: pick([10, 20, 70]), buy: rnd() < 0.6 }; buckets[`b-${c}`] = { category: c, target_pct_in_category: 100 }; }
  const assets = [], transactions = [], prices = {};
  const n = pick([1, 2, 3, 4, 5, 6]);
  for(let i = 0; i < n; i++) {
    const id = `a${i}`, category = rnd() < 0.75 ? "equities" : pick(cats);
    const a = { id, name: `I ${i}`, ticker: `T${i}`, category, bucket: `b-${category}`, currency: pick(["EUR", "USD", "USD", "PLN"]),
      opening_quantity: pick([0, 0, 1, 2.5, 3, 10, 40]), price: pick([0, 50, 101.37, 3000, 115.6, 33.333]), target_in_bucket: 0, price_updated: "2026-11-25" };
    if(rnd() < 0.55) a.bought = pick([...PAST, ...PAST, plusDays(TODAY, 40), ...(timed ? ["2024-03-01T08:30"] : [])]);
    if(rnd() < 0.5) a.paid = pick([0, 100, 99.9, "100", 2500, 40.25]);
    if(rnd() < 0.3) a.paid_currency = pick(["EUR", "USD", "PLN"]);
    assets.push(a);
    for(let k = rnd() < 0.55 ? 1 + P.int(5) : 0; k > 0; k--) {
      const type = pick(["buy", "buy", "buy", "sell", "sell", "adjust"]);
      const date = pick(rnd() < 0.05 ? [plusDays(TODAY, 3)] : DAYS) + (timed && rnd() < 0.2 ? "T10:15" : "");
      const t = { id: `${id}-${k}`, date, asset_id: id, type, quantity: type === "adjust" ? pick([-3, 2, 5]) : pick([1, 2, 3, 5, 10, 40]),
        price: pick([98.5, 100, 104.2, 0, 2900, 7.77]), fee: pick([0, 0, 1.5]) };
      if(type === "buy" && rnd() < 0.2) t.currency = pick(["EUR", "USD", "PLN"]);
      transactions.push(t);
    }
    if(rnd() < 0.7) {
      prices[id] = {};
      for(const d of DAYS.filter(() => rnd() < 0.35)) prices[id][d] = pick([[null, pick([49.5, 100.5, 2950, 110, 12.34])], [null, pick([49.5, 100.5, 2950])], [48, pick([100.5, 110])]]); // a stored close is above 0
      if(!Object.keys(prices[id]).length) delete prices[id];
    }
  }
  const fx_history = {};
  if(rnd() < 0.6) for(const d of PAST.filter(() => rnd() < 0.3)) fx_history[d] = pick([{ USD: 1.05, PLN: 4.6 }, { USD: 1.2, PLN: 4.2 }, { USD: 1.15, PLN: 4.3 }, { USD: 3, PLN: 4.45 }]);
  return { version: core.WalletFile.FORMAT, settings: { language: pick(["en", "pl", "pt"]), fx: { USD: 1.1, PLN: 4.3 } }, categories, buckets, assets, transactions, prices, fx_history,
    cash: [{ id: "em", name: "Emergency", role: "emergency", amount: 500 }] };
}

// ---------------------------------------------------------------- my count
const change = (t) => ({ buy: 1, sell: -1, adjust: 1 }[t.type] || 0) * Number(t.quantity || 0);
const settled = (q) => Math.abs(q) < 0.000001 ? 0 : q;
/** The transactions of an instrument up to `to`, by date, those of a date with the sales last. */
function movesOf(d, id, to) {
  const own = d.transactions.filter(t => t.asset_id === id && t.date <= to), out = [];
  for(const date of [...new Set(own.map(t => t.date))].sort()) out.push(...own.filter(t => t.date === date && t.type !== "sell"), ...own.filter(t => t.date === date && t.type === "sell"));
  return out;
}
const asOf = (record, date) => { const days = Object.keys(record).sort(), before = days.filter(x => x <= date); return record[before.length ? before.at(-1) : days[0]]; };
function counting(d, to) {
  const rateAt = (currency, date) => {
    if(currency === "EUR") return 1;
    const now = Number(d.settings.fx[currency]);
    return date < to && Object.keys(d.fx_history).length ? Number(asOf(d.fx_history, date)?.[currency]) || now : now;
  };
  const priceAt = (a, date) => {
    const own = d.prices[a.id] || {};
    if(date >= to || !Object.keys(own).length) return Number(a.price || 0);
    const [open, close] = asOf(own, date);
    return close ?? open;
  };
  const blind = (a, date) => date < to && Object.keys(d.prices[a.id] || {}).length > 0 && day10(Object.keys(d.prices[a.id]).sort()[0]) > day10(date);
  return { rateAt, priceAt, blind };
}
/** My history of the instruments ticked (`ids`) of a category (all of the wallet where it is null): every day with the unrounded figures. */
function myChoice(d, category, ids, to, seen) {
  const all = d.assets.filter(a => category === null || a.category === category), ticked = all.filter(a => ids.includes(a.id));
  const { rateAt, priceAt, blind } = counting(d, to);
  const dayBought = new Map(all.filter(a => Number(a.opening_quantity || 0) > 0 && !blank(a.bought)).map(a => [a.id, day10(a.bought)]));
  const moves = new Map(all.map(a => [a.id, movesOf(d, a.id, to)]));
  const start = [...all.flatMap(a => moves.get(a.id).map(t => t.date)), ...dayBought.values()].sort()[0];
  const enters = (a) => Number(a.opening_quantity || 0) === 0 ? null
    : dayBought.has(a.id) ? (moves.get(a.id).length && moves.get(a.id)[0].date < dayBought.get(a.id) ? moves.get(a.id)[0].date : dayBought.get(a.id)) : start;
  const moveDays = new Set(ticked.flatMap(a => [...moves.get(a.id).map(t => t.date), ...(enters(a) ? [enters(a)] : [])]));
  const begins = [...moveDays].sort()[0];
  if(begins === undefined) return [];
  if(ticked.some(a => enters(a) === start && !dayBought.has(a.id) && Number(a.opening_quantity) && !moves.get(a.id).length) && ticked.length < all.length) bump(seen, "an undated opening ticked without others");
  if(begins > start) bump(seen, "a choice which begins later than the category");
  const dates = [...new Set([...all.flatMap(a => Object.keys(d.prices[a.id] || {})), ...all.flatMap(a => moves.get(a.id).map(t => t.date)), ...dayBought.values(), to])]
    .filter(x => x >= begins && x <= to).sort();
  // what an instrument held and cost at the end of a day, or (`strict`) before the moves of that day
  const stateOf = (a, date, strict) => {
    const early = (x) => strict ? x < date : x <= date;
    let quantity = 0, cost = 0;
    const day = enters(a);
    if(day !== null && day !== undefined && early(day)) {
      quantity = Number(a.opening_quantity);
      cost = blank(a.paid) ? quantity * priceAt(a, day) / rateAt(a.currency, day) : quantity * Number(a.paid) / rateAt(a.paid_currency ?? a.currency, day);
    }
    for(const t of moves.get(a.id).filter(x => early(x.date))) {
      const q = change(t);
      if(q < 0) cost = quantity > 0 ? cost * (1 - Math.min(-q / quantity, 1)) : 0;
      else if(t.type === "buy") cost += q * Number(t.price || 0) / rateAt(t.currency ?? a.currency, t.date) + Number(t.fee || 0);
      quantity = settled(quantity + q);
      if(quantity === 0) cost = 0;
    }
    return { quantity, cost };
  };
  const worthAt = (a, quantity, date) => quantity * priceAt(a, date) / rateAt(a.currency, date);
  return dates.map((date, i) => {
    const moving = i > 0 && moveDays.has(date);
    let invested = 0, value = 0, estimate = 0, unknown = false, before = 0, blindBefore = false;
    const each = {};
    for(const a of ticked) {
      const now = stateOf(a, date, false), was = moving ? stateOf(a, date, true) : null;
      if(now.quantity) {
        const worth = worthAt(a, now.quantity, date);
        invested += now.cost;
        value += worth;
        if(blind(a, date)) { unknown = true; estimate += now.cost; } else estimate += worth;
      }
      if(was?.quantity) { if(blind(a, date)) blindBefore = true; before += worthAt(a, was.quantity, date); }
      const changed = !!was?.quantity && was.quantity !== now.quantity;
      if(now.quantity || changed) each[a.id] = { value: !now.quantity ? 0 : blind(a, date) ? null : worthAt(a, now.quantity, date) };
      if(changed) { each[a.id].before = blind(a, date) ? null : worthAt(a, was.quantity, date); bump(seen, now.quantity ? "a line with a worth before a move" : "a line which ends on a sale"); }
    }
    return { date, invested, value: unknown ? null : value, ...(moving ? { before: blindBefore ? null : before } : {}), ...(unknown ? { estimate } : {}), each };
  });
}
/** My change of each price in per cent since its first one from `from` on. */
function myChanges(d, ids, from, to) {
  const { priceAt } = counting(d, to);
  const lines = [], missing = [];
  for(const id of ids) {
    const a = d.assets.find(x => x.id === id);
    if(!a) continue;
    const stored = Object.keys(d.prices[id] || {}).sort().filter(x => day10(x) <= to && (from === null || day10(x) >= from));
    const days = stored.length ? [...stored.filter(x => day10(x) < to), to] : [];
    const points = days.map(x => [x, priceAt(a, x)]).filter(p => p[1] > 0);
    if(!points.length) missing.push(id);
    else lines.push({ id, points: points.map(([x, p]) => [x, (p / points[0][1] - 1) * 100]) });
  }
  return { lines, missing };
}

/** Whether a number of the logic is mine rounded to two places. */
const cents = (got, exact) => exact === null ? got === null : typeof got === "number" && Math.abs(got * 100 - Math.round(got * 100)) < 1e-6 && Math.abs(got - exact) <= 0.005 + 1e-9;
/** The first difference of a history of the logic from mine, or "". */
function differs(got, mine) {
  if(got.length !== mine.length) return `${got.length} days against my ${mine.length}: ${got.map(x => x.date).slice(0, 6)} / ${mine.map(x => x.date).slice(0, 6)}`;
  for(let i = 0; i < got.length; i++) {
    const g = got[i], m = mine[i], at = `day ${m.date}`;
    if(g.date !== m.date) return `${at}: the date is ${g.date}`;
    for(const k of ["invested", "value"]) if(!cents(g[k], m[k])) return `${at}: ${k} ${g[k]} against ${m[k]}`;
    for(const k of ["before", "estimate"]) {
      if(Object.hasOwn(g, k) !== Object.hasOwn(m, k)) return `${at}: ${k} is ${Object.hasOwn(g, k) ? "there" : "not there"}, by my count not so`;
      if(Object.hasOwn(m, k) && !cents(g[k], m[k])) return `${at}: ${k} ${g[k]} against ${m[k]}`;
    }
    if(Object.keys(g.each || {}).join() !== Object.keys(m.each).join()) return `${at}: the lines are of ${Object.keys(g.each || {})}, by my count of ${Object.keys(m.each)}`;
    for(const [id, line] of Object.entries(m.each)) {
      const l = g.each[id];
      if(!cents(l.value, line.value)) return `${at}: the line of ${id} is ${l.value} against ${line.value}`;
      if(Object.hasOwn(l, "before") !== Object.hasOwn(line, "before") || (Object.hasOwn(line, "before") && !cents(l.before, line.before))) return `${at}: the line of ${id} has before ${l.before} against ${line.before}`;
    }
    const values = Object.values(g.each).map(l => l.value);
    if((g.value === null) !== values.includes(null)) return `${at}: the sum is ${g.value} with lines ${values}`;
    if(g.value !== null && Math.abs(values.reduce((s, v) => s + v, 0) - g.value) > 0.005 * (values.length + 1) + 1e-9) return `${at}: the lines ${values} do not add up to ${g.value}`;
  }
  return "";
}

const off = { choice: [], all: [], changes: [], before: [], crash: [] };
const seen = {};
let wallets = 0, choices = 0, days = 0, asked = 0, compared = 0;
for(let run = 0; run < RUNS; run++) {
  const plain = shape(run % 10 === 3);
  let d;
  try { d = core.WalletFile.parse(core.WalletFile.serialize(core.WalletFile.normalize(plain))); }
  catch(e) { bump(seen, `a file refused: ${String(e.message).slice(0, 60)}`); continue; }
  wallets++;
  try {
    for(const c of ["equities", pick(["metals", null])]) {
      const ofIt = d.assets.filter(a => c === null || a.category === c).map(a => a.id);
      const plainDays = core.WalletHistory.portfolio(d, c, TODAY);
      // everything ticked is what there was with no choice, to the grosz
      const whole = core.WalletHistory.portfolio(d, c, TODAY, ofIt).map(({ each, ...rest }) => rest);
      if(JSON.stringify(whole) !== JSON.stringify(plainDays)) off.all.push(`run ${run}: ${c}: with all ticked the days differ`);
      const some = () => ofIt.filter(() => rnd() < 0.5);
      for(const [kind, ids] of [["all", ofIt], ["some", some()], ["some", some()], ["one", ofIt.length ? [pick(ofIt)] : []], ["none", []], ["an id of none", [...some(), "nobody"]]]) {
        const got = core.WalletHistory.portfolio(d, c, TODAY, ids), mine = myChoice(d, c, ids, TODAY, seen);
        const diff = differs(got, mine);
        if(diff) off.choice.push(`run ${run}: ${c} [${ids}]: ${diff}`);
        choices++; days += mine.length;
        bump(seen, `choice: ${kind}`);
        if(mine.some(x => x.value === null)) bump(seen, "a day with no worth");
        if(mine.some(x => x.value === null && Object.values(x.each).some(l => l.value !== null))) bump(seen, "a day with no worth beside a line with one");
      }
      // the change of the prices, in a range and in none
      for(const from of [null, pick(DAYS), pick(DAYS)]) {
        const ids = [...ofIt.filter(() => rnd() < 0.8), ...(rnd() < 0.2 ? ["nobody"] : [])].sort(() => rnd() - 0.5);
        const got = core.WalletHistory.priceChanges(d, ids, from, TODAY), mine = myChanges(d, ids, from, TODAY);
        const bad = got.missing.join() !== mine.missing.join() || got.lines.map(l => l.id).join() !== mine.lines.map(l => l.id).join()
          || got.lines.some((l, i) => l.points.length !== mine.lines[i].points.length || l.points.some(([x, v], k) => x !== mine.lines[i].points[k][0] || !cents(v, mine.lines[i].points[k][1])));
        if(bad) off.changes.push(`run ${run}: from ${from} [${ids}]: ${JSON.stringify(got).slice(0, 200)} against ${JSON.stringify(mine).slice(0, 200)}`);
        asked++;
        if(mine.missing.length) bump(seen, "a price with none in the range");
        if(from !== null && mine.lines.length) bump(seen, "a price in a range");
        if(mine.lines.some(l => l.points.length > 2)) bump(seen, "a price line of three days or more");
      }
    }
    // the tree before: the same file gives it the same history, costs and money put in
    if(OLD) {
      const numbers = (x, data) => ({ all: x.WalletHistory.portfolio(data, null, TODAY), equities: x.WalletHistory.portfolio(data, "equities", TODAY),
        metals: x.WalletHistory.portfolio(data, "metals", TODAY), costs: x.WalletHistory.costs(data, null, TODAY),
        put: (x.WalletHistory.rebuild(data, "2019-01-01", TODAY), x.WalletHistory.contributed(data)), history: data.history });
      const a = numbers(OLD, JSON.parse(JSON.stringify(d))), b = numbers(core, JSON.parse(JSON.stringify(d)));
      if(JSON.stringify(a) !== JSON.stringify(b)) off.before.push(`run ${run}: ${Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]))} differ`);
      compared++;
    }
  } catch(e) { off.crash.push(`run ${run}: ${String(e.stack || e).slice(0, 300)}`); }
}

console.log(`${RUNS} wallets made, ${wallets} open`);
for(const [k, n] of Object.entries(seen).sort()) console.log(`       ${String(n).padStart(7)} x ${k}`);
const lack = thin(seen, ["choice: all", "choice: some", "choice: one", "choice: none", "a day with no worth", "a day with no worth beside a line with one", "a line with a worth before a move",
  "a line which ends on a sale", "an undated opening ticked without others", "a choice which begins later than the category", "a price with none in the range", "a price in a range",
  "a price line of three days or more"], Math.max(1, Math.floor(RUNS / 100)));
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.choice.length && days > 0 && !lack.length, `the history of a choice is my count, the sum, what was put in, before, the estimate and each line, and the lines add up to the sum (${choices} choices, ${days} days${lack.length ? "; TOO FEW: " + lack.join(", ") : ""})` + show(off.choice));
say(!off.all.length && wallets > 0, `with everything ticked the days are those with no choice made, to the grosz (${wallets} wallets)` + show(off.all));
say(!off.changes.length && asked > 0, `priceChanges is my change of each price in per cent, with those which have none named (${asked} askings)` + show(off.changes));
if(OLD) say(!off.before.length && compared > 0, `the history, the costs and the money put in are those of the tree before (${compared} wallets)` + show(off.before));
done();
