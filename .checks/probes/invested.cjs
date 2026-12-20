// .checks/probes/invested.cjs
//
// Random wallets held to a count of their own written from scratch (each instrument replayed for each day, another shape
// than the code's): what was put in against the worth by the day (`WalletHistory.portfolio`, for each category, for one the
// wallet lacks and for all, with a price paid in another currency than the instrument's; and on a day of a move the worth of
// what was held at the end of the day before, at that day's prices and rates, and on a day of no worth the estimate with what has no quote at its cost), what was put in on the days of
// the snapshots (`WalletHistory.invested`), the first day of a download (`PriceHistory.startDay`), the opening stock
// (`Instruments.opening`) and its save (`Instruments.saveOpening`: every refusal with its key and changing nothing, every
// save opening and reading back the same).
// usage: node .checks/probes/invested.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 1000, seed: 222222 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
/** The tally of the cases met, a line each. */
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const has = (o, k) => Object.hasOwn(o, k);
const clone = (x) => JSON.parse(JSON.stringify(x));
const blank = (v) => v === null || v === undefined || v === "";
const isNumber = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v));
const isDay = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v).slice(0, 10)); if(!m) return false; const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3]; };
const day10 = (v) => String(v).slice(0, 10);
const round2 = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
const near = (a, b, abs = 0) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= Math.max(abs, 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))));

const NEW = core;
const TODAY = core.Dates.today();
const MONTHS = { OTS: 3, ROR: 12, DOR: 24, TOS: 36, COI: 48, EDO: 120, ROS: 72, ROD: 144 };
const pad = (n) => String(n).padStart(2, "0");
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const plusDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const DAYS = ["2019-05-05", "2020-02-29", "2021-09-14", "2022-12-31", "2023-01-01", "2023-10-17", "2024-03-01", "2024-03-02", "2025-06-15", "2025-12-31", "2026-02-02", plusDays(TODAY, -4), plusDays(TODAY, -3)];
/** A year back from a day, my own way: the same day of the year before, the last day of its month where it is not there. */
const yearBack = (d) => { const y = +d.slice(0, 4) - 1, m = +d.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return `${y}-${pad(m)}-${pad(Math.min(+d.slice(8, 10), last))}`; };

/** A wallet as plain data. `dressed` says whether any instrument gets a day or a price of its purchase. */
function shape(dressed, timed) {
  const cats = ["equities", "metals", "bonds", ...(rnd() < 0.15 ? ["gems"] : [])].sort(() => rnd() - 0.5).slice(0, pick([1, 2, 3, 3, 3, 4]));
  const categories = {}, buckets = {};
  for(const c of cats) { categories[c] = { target_pct: pick([10, 20, 70]), buy: rnd() < 0.6 }; buckets[`b-${c}`] = { category: c, target_pct_in_category: 100 }; }
  const assets = [], transactions = [], prices = {};
  const n = pick([1, 2, 3, 4, 6]);
  for(let i = 0; i < n; i++) {
    const id = `a${i}`, category = pick(cats);
    const series = `${pick(Object.keys(MONTHS))}${pad(pick([1, 5, 10, 12]))}${pad(27 + upTo(10))}`;
    const a = { id, name: category === "bonds" ? pick([series, series, `Bond ${i}`]) : `I ${i}`, ticker: `T${i}`, category, bucket: `b-${category}`,
      currency: category === "bonds" ? pick(["PLN", "PLN", "PLN", "EUR"]) : pick(["EUR", "USD", "USD", "PLN"]),
      opening_quantity: pick([0, 0, 1, 2.5, 10, 10, 40, ...(rnd() < 0.05 ? [-2] : [])]), price: pick([0, 50, 101.37, 3000, 115.6]),
      target_in_bucket: pick([0, 0, 0, 50]), price_updated: "2026-11-25" };
    if(dressed) {
      if(rnd() < 0.55) a.bought = pick([...DAYS, ...DAYS, plusDays(TODAY, 40), ...(timed ? ["2024-03-01T08:30"] : [])]);
      if(rnd() < 0.5) a.paid = pick([0, 100, 99.9, "100", 2500, 40.25]);
      if(category !== "bonds" && rnd() < 0.4) a.paid_currency = pick(["EUR", "USD", "PLN"]); // the currency the price paid is in
    }
    assets.push(a);
    for(let k = rnd() < 0.55 ? 1 + upTo(5) : 0; k > 0; k--) {
      const type = pick(["buy", "buy", "buy", "sell", "sell", "adjust"]);
      const date = pick(DAYS) + (timed && rnd() < 0.2 ? "T10:15" : "");
      transactions.push({ id: `${id}-${k}`, date, asset_id: id, type, quantity: type === "adjust" ? pick([-3, 2, 5]) : pick([1, 2, 5, 10, 40]),
        price: pick([98.5, 100, 104.2, 0, 2900]), fee: pick([0, 0, 1.5]) });
    }
    if(rnd() < 0.6) {
      prices[id] = {};
      for(const d of DAYS.filter(() => rnd() < 0.35)) prices[id][d] = [pick([null, 48, 99]), pick([49.5, 100.5, 2950, 110])];
      if(!Object.keys(prices[id]).length) delete prices[id];
    }
  }
  const fx_history = {};
  if(rnd() < 0.6) for(const d of DAYS.filter(() => rnd() < 0.3)) fx_history[d] = pick([{ USD: 1.05, PLN: 4.6 }, { USD: 1.2, PLN: 4.2 }, { USD: 1.15 }, { PLN: 4.45 }]);
  return { version: core.WalletFile.FORMAT, settings: { language: pick(["en", "pl", "pt"]), fx: { USD: 1.1, PLN: 4.3 } }, categories, buckets, assets, transactions, prices, fx_history,
    cash: [{ id: "em", name: "Emergency", role: "emergency", amount: 500 }] };
}

// ---------------------------------------------------------------- my count
const change = (t) => ({ buy: 1, sell: -1, adjust: 1 }[t.type] || 0) * Number(t.quantity || 0);
const settled = (q) => Math.abs(q) < 0.000001 ? 0 : q;
/** The transactions of an instrument, by date, those of a date with the sales last, in the file's order otherwise. */
function movesOf(d, id) {
  const own = d.transactions.filter(t => t.asset_id === id);
  const out = [];
  for(const date of [...new Set(own.map(t => t.date))].sort()) {
    const ofDay = own.filter(t => t.date === date);
    out.push(...ofDay.filter(t => t.type !== "sell"), ...ofDay.filter(t => t.type === "sell"));
  }
  return out;
}
/** The entry of a record of days on a day or the last before it, else the first after. */
function asOf(record, date) {
  const days = Object.keys(record).sort();
  const before = days.filter(x => x <= date);
  return record[before.length ? before[before.length - 1] : days[0]];
}
/** My portfolio: what the instruments counted cost and are worth on each day, each one replayed from scratch. */
function myPortfolio(d, category, to) {
  const assets = d.assets.filter(a => category === null || a.category === category);
  const ids = new Set(assets.map(a => a.id));
  const moves = d.transactions.filter(t => ids.has(t.asset_id) && t.date <= to);
  const B = new Map();
  // the day each opening quantity was bought; one bought after the last day, with no transaction of it by then, is not in the history at all
  for(const a of assets) if(Number(a.opening_quantity || 0) > 0 && !blank(a.bought) && isDay(a.bought)) B.set(a.id, day10(a.bought));
  const start = [...moves.map(t => t.date), ...[...B.values()].filter(x => x <= to)].sort()[0];
  if(start === undefined) return [];
  const stored = assets.flatMap(a => Object.keys(d.prices[a.id] || {}));
  const dates = [...new Set([...stored, ...moves.map(t => t.date), ...B.values(), to])].filter(x => x >= start && x <= to).sort();
  const fxDays = Object.keys(d.fx_history);
  const rateAt = (currency, date) => {
    if(currency === "EUR") return 1;
    const now = Number(d.settings.fx[currency]);
    if(!(date < to) || !fxDays.length) return now;
    return Number(asOf(d.fx_history, date)?.[currency]) || now;
  };
  const priceAt = (a, date) => {
    const own = d.prices[a.id] || {};
    if(date >= to || !Object.keys(own).length) return Number(a.price || 0);
    const [open, close] = asOf(own, date);
    return close ?? open;
  };
  // what an instrument held and cost at the end of a day, or (`strict`) at the end of the day before it: its moves and its entry only
  // from days before that day
  const stateOf = (a, date, strict) => {
    const own = movesOf(d, a.id).filter(t => t.date <= to);
    const opening = Number(a.opening_quantity || 0);
    const early = (x) => strict ? x < date : x <= date;
    let quantity = 0, cost = 0;
    if(opening !== 0) {
      const enters = B.has(a.id) ? (own.length && own[0].date < B.get(a.id) ? own[0].date : B.get(a.id)) : start;
      if(early(enters)) {
        quantity = opening;
        cost = blank(a.paid) ? opening * priceAt(a, enters) / rateAt(a.currency, enters) : opening * Number(a.paid) / rateAt(a.paid_currency ?? a.currency, enters);
      }
    }
    for(const t of own.filter(x => early(x.date))) {
      const q = change(t);
      if(q < 0) cost = quantity > 0 ? cost * (1 - Math.min(-q / quantity, 1)) : 0;
      else if(t.type === "buy") cost += q * Number(t.price || 0) / rateAt(a.currency, t.date) + Number(t.fee || 0);
      quantity = settled(quantity + q);
      if(quantity === 0) cost = 0;
    }
    return { quantity, cost };
  };
  // held with stored prices none of which is of that day or before: what it was worth that day is not known
  const blindAt = (a, date) => { const quoted = Object.keys(d.prices[a.id] || {}).sort(); return date < to && quoted.length > 0 && quoted[0].slice(0, 10) > date.slice(0, 10); };
  // whether some instrument moves on a day: a transaction of it, or its opening quantity entering
  const moves0 = (date) => assets.some(a => movesOf(d, a.id).some(t => t.date <= to && t.date === date)
    || (Number(a.opening_quantity || 0) !== 0 && (B.has(a.id) ? (movesOf(d, a.id).filter(t => t.date <= to)[0]?.date < B.get(a.id) ? movesOf(d, a.id).filter(t => t.date <= to)[0].date : B.get(a.id)) : start) === date));
  return dates.map((date, k) => {
    let invested = 0, value = 0, estimate = 0, unknown = false;
    for(const a of assets) {
      const { quantity, cost } = stateOf(a, date, false);
      if(!quantity) continue;
      invested += cost;
      const worth = quantity * priceAt(a, date) / rateAt(a.currency, date);
      if(blindAt(a, date)) { unknown = true; estimate += cost; } else estimate += worth;
      value += worth;
    }
    const out = { date, invested: round2(invested), value: unknown ? null : round2(value) };
    if(k && moves0(date)) {
      // the quantities of the end of the day before, at the price and rate of this day; none of them with a worth not known, or null
      let before = 0, none = false;
      for(const a of assets) {
        const { quantity } = stateOf(a, date, true);
        if(!quantity) continue;
        if(blindAt(a, date)) none = true;
        before += quantity * priceAt(a, date) / rateAt(a.currency, date);
      }
      out.before = none ? null : round2(before);
    }
    if(unknown) out.estimate = round2(estimate);
    return out;
  });
}
/** Two histories: null when the same (money within a cent, for a sum taken in another order), else where they part. */
function historyDiff(got, mine) {
  if(got.length !== mine.length) return `${got.length} days against my ${mine.length} (${got.map(x => x.date).join(",").slice(0, 80)} | ${mine.map(x => x.date).join(",").slice(0, 80)})`;
  for(let k = 0; k < mine.length; k++) {
    if(got[k].date !== mine[k].date) return `day ${k}: ${got[k].date} against my ${mine[k].date}`;
    for(const f of ["invested", "value", "before", "estimate"]) {
      // a field is on the days I say and on no other; a day of no worth (null) is one in both
      if(has(got[k], f) !== has(mine[k], f)) return `${mine[k].date}.${f}: ${has(got[k], f) ? "there" : "not there"} against my ${has(mine[k], f) ? "there" : "not there"}`;
      if(!has(mine[k], f)) continue;
      const a = got[k][f], b = mine[k][f];
      if(a === null || b === null ? a !== b : !near(a, b, 0.011)) return `${mine[k].date}.${f}: ${a} against my ${b}`;
    }
  }
  return null;
}
function myStartDay(d, today) {
  const days = [...d.transactions.map(t => day10(t.date)), ...d.assets.filter(a => Number(a.opening_quantity || 0) > 0 && !blank(a.bought) && isDay(a.bought)).map(a => day10(a.bought))].sort();
  if(days.length) return days[0];
  return yearBack(today);
}
const quantityOf = (d, a) => settled(d.transactions.filter(t => t.asset_id === a.id).reduce((s, t) => s + change(t), Number(a.opening_quantity || 0)));
/** The opening stock by the prompt's words; `withTarget` leaves an instrument sold to nothing in while it has a target (Instruments.soldOut). */
function myOpening(d, category, withTarget) {
  return d.assets.filter(a => {
    if(a.category !== category) return false;
    const traded = d.transactions.some(t => t.asset_id === a.id);
    if(!(Number(a.opening_quantity || 0) > 0 || !traded)) return false;
    const gone = traded && quantityOf(d, a) === 0 && (!withTarget || !Number(a.target_in_bucket || 0));
    return !gone;
  }).map(a => ({ id: a.id, name: a.name, currency: a.currency, units: Number(a.opening_quantity || 0), fixed: d.transactions.some(t => t.asset_id === a.id), bought: a.bought ?? null, paid: a.paid ?? null }));
}

const refusal = (core, fn) => { try { fn(); return null; } catch(e) { if(!(e instanceof core.Rules.RuleError)) throw e; return e; } };

const off = { portfolio: [], all: [], invested: [], start: [], opening: [], save: [], kept: [], sound: [], named: [], crash: [] };
const seen = {};
let wallets = 0, refusedFiles = 0, histories = 0, days = 0, blindDays = 0, nullHistories = 0, investedDays = 0, startCompared = 0, paidElsewhere = 0;
let openingRows = 0, openingLetter = 0, openingOther = 0, saves = 0, saved = 0, refusals = 0, timedWallets = 0;

for(let i = 0; i < RUNS; i++) {
  const dressed = i % 4 !== 0, timed = i % 10 === 3;
  const plain = shape(dressed, timed);
  let d;
  try { d = NEW.WalletFile.parse(NEW.WalletFile.serialize(NEW.WalletFile.normalize(plain))); }
  catch(e) { refusedFiles++; bump(seen, `a file refused: ${String(e.message).slice(0, 60)}`); continue; }
  wallets++;
  if(timed) timedWallets++;
  const cats = Object.keys(d.categories);
  const anyDay = d.assets.some(a => !blank(a.bought)), anyPrice = d.assets.some(a => !blank(a.paid));
  bump(seen, anyDay || anyPrice ? "wallet: a day or a price of a purchase in it" : "wallet: no day and no price of a purchase");
  if(d.assets.some(a => a.paid_currency && a.paid_currency !== a.currency && !blank(a.paid) && Number(a.opening_quantity) > 0)) { paidElsewhere++; bump(seen, "wallet: a price paid in another currency"); }

  try {
    // ---- portfolio against my count: each category, one the wallet lacks, and all
    for(const c of [...cats, "nowhere", null]) {
      const got = NEW.WalletHistory.portfolio(d, c, TODAY), mine = myPortfolio(d, c, TODAY);
      const diff = historyDiff(got, mine);
      if(diff) (c === null ? off.all : off.portfolio).push(`run ${i}: portfolio(${c}): ${diff}`);
      histories++; days += mine.length;
      if(!mine.length) nullHistories++;
      else {
        // a day with no worth (null) is one the wallet's prices do not reach back to; the last day has a worth, and `invested` is a number on every day
        const blind = got.filter(x => x.value === null).length;
        blindDays += blind;
        if(blind) bump(seen, "history: a day with no worth");
        if(got.some(x => has(x, "estimate"))) bump(seen, "history: a day with an estimate");
        if(got.some(x => has(x, "before") && typeof x.before === "number")) bump(seen, "history: a move with a worth before it");
        if(got.some(x => has(x, "before") && x.before === null)) bump(seen, "history: a move with no worth before it");
        if(got.some(x => has(x, "before") && x.before === 0)) bump(seen, "history: a move with nothing held before it");
        if(got.at(-1).value === null || got.some(x => typeof x.invested !== "number")) off.portfolio.push(`run ${i}: portfolio(${c}): the last day has no worth, or a day no cost`);
        const counted = d.assets.filter(a => c === null || a.category === c);
        const hasMoves = d.transactions.some(t => counted.some(a => a.id === t.asset_id));
        bump(seen, `history: ${hasMoves ? "with transactions" : "from a day bought alone"}`);
        if(counted.some(a => Number(a.opening_quantity) > 0 && !blank(a.bought) && d.transactions.some(t => t.asset_id === a.id && t.date < day10(a.bought)))) bump(seen, "history: a transaction before the day bought");
        if(counted.some(a => Number(a.opening_quantity) > 0 && !blank(a.paid))) bump(seen, "history: an opening quantity with a price paid");
        if(counted.some(a => Number(a.opening_quantity) > 0 && !blank(a.paid) && a.paid_currency && a.paid_currency !== a.currency)) bump(seen, "history: a price paid in another currency");
        if(counted.some(a => Number(a.opening_quantity) > 0 && !blank(a.bought) && day10(a.bought) > TODAY)) bump(seen, "history: a day bought after the last day");
      }
    }
    // ---- invested: for each day of a snapshot, the invested of the last day of the whole portfolio no later
    NEW.WalletHistory.rebuild(d, "2019-01-01", TODAY);
    for(const extra of ["2018-03-03", "2022-06-30", TODAY].filter(() => rnd() < 0.5)) NEW.WalletHistory.upsertSnapshot(d, extra);
    const whole = myPortfolio(d, null, TODAY);
    const inv = NEW.WalletHistory.invested(d);
    if(inv.length !== d.history.length) off.invested.push(`run ${i}: ${inv.length} days for ${d.history.length} snapshots`);
    else d.history.forEach((h, k) => {
      const before = whole.filter(x => day10(x.date) <= day10(h.date));
      const want = before.length ? before[before.length - 1].invested : 0;
      if(inv[k].date !== h.date || !near(inv[k].invested, want, 0.011)) off.invested.push(`run ${i}: invested on ${h.date}: ${JSON.stringify(inv[k])} against my ${want}`);
      investedDays++;
      bump(seen, before.length ? "invested: a day inside the history" : "invested: a day before the history, or none");
    });
    // ---- the first day of a download
    const sd = NEW.PriceHistory.startDay(d, TODAY), mineSd = myStartDay(d, TODAY);
    if(sd !== mineSd) off.start.push(`run ${i}: startDay ${sd} against my ${mineSd}`);
    startCompared++;
    bump(seen, !d.transactions.length && sd === yearBack(TODAY) ? "start: a year back" : d.transactions.some(t => day10(t.date) === sd) ? "start: the first transaction" : "start: a day bought");
    NEW.PriceHistory.gaps(d, TODAY);

    // ---- the opening stock
    for(const c of [...cats, "nowhere", "toString"]) {
      const got = NEW.Instruments.opening(d, c), letter = myOpening(d, c, false), other = myOpening(d, c, true);
      openingRows += got.length;
      if(JSON.stringify(got) === JSON.stringify(letter)) openingLetter++;
      else if(JSON.stringify(got) === JSON.stringify(other)) openingOther++;
      else off.opening.push(`run ${i}: opening(${c}): ${JSON.stringify(got).slice(0, 200)} against my ${JSON.stringify(letter).slice(0, 200)}`);
    }
    // ---- the save of the opening stock
    for(const c of cats) {
      const base = NEW.Instruments.opening(d, c);
      const own = d.assets.filter(a => a.category === c);
      const form = base.map(r => ({ id: r.id, units: r.units, bought: r.bought ?? "", paid: r.paid ?? "" }));
      const kind = rnd();
      for(const r of form) {
        if(rnd() < 0.5) r.units = pick([r.units, "", 0, 5, "2.5", 7, ...(kind < 0.25 ? [-1, "abc", " "] : [])]);
        if(rnd() < 0.5) r.paid = pick(["", 0, 100, "99.9", 3210.5, ...(kind < 0.25 ? [-5, "x"] : [])]);
        if(rnd() < 0.5) r.bought = pick(["", "2024-02-29", "2021-09-14", TODAY, "2024-03-01T10:00", ...(kind < 0.25 ? ["2023-02-30", plusDays(TODAY, 1), "yesterday", 20240301] : [])]);
      }
      if(kind > 0.92) form.push({ id: pick([d.assets.find(a => a.category !== c)?.id ?? "nobody", "nobody", "toString"]), units: 1, bought: "", paid: "" });
      if(kind > 0.85 && kind <= 0.92) { const t = own.find(a => !base.some(r => r.id === a.id)); if(t) form.push({ id: t.id, units: 9, bought: "2021-09-14", paid: 12 }); }
      // my verdict
      const want = clone(d);
      let fault = null;
      for(const r of form) {
        const a = want.assets.find(x => x.id === r.id && x.category === c);
        if(!a) { fault = { key: "err_value_choice" }; break; }
        const traded = d.transactions.some(t => t.asset_id === a.id);
        const label = (k) => NEW.Texts.tr(d, k), name = String(a.name ?? "").trim();
        if(!traded) {
          if(blank(r.units)) a.opening_quantity = 0;
          else if(!isNumber(r.units)) { fault = { key: "err_value_number", name, column: label("col_quantity") }; break; }
          else if(Number(r.units) < 0) { fault = { key: "err_value_min", name, column: label("col_quantity") }; break; }
          else a.opening_quantity = Number(r.units);
        }
        if(blank(r.paid)) a.paid = null;
        else if(!isNumber(r.paid)) { fault = { key: "err_value_number", name, column: label("col_paid") }; break; }
        else if(Number(r.paid) < 0) { fault = { key: "err_value_min", name, column: label("col_paid") }; break; }
        else a.paid = Number(r.paid);
        if(blank(r.bought)) a.bought = null;
        else if(!isDay(r.bought)) { fault = { key: "err_date", name, column: label("col_bought") }; break; }
        else if(day10(r.bought) > TODAY) { fault = { key: "err_day_future", name, column: label("col_bought") }; break; }
        else a.bought = day10(r.bought);
      }
      const work = clone(d), beforeText = JSON.stringify(work);
      saves++;
      const e = refusal(NEW, () => NEW.Instruments.saveOpening(work, c, clone(form), TODAY));
      if(e) {
        refusals++;
        bump(seen, `save: refused, ${e.key}`);
        if(!fault) off.save.push(`run ${i}: refused with ${e.key}, though by my count it saves: ${JSON.stringify(form)}`);
        else {
          if(e.key !== fault.key) off.save.push(`run ${i}: refused with ${e.key}, by my count with ${fault.key}: ${JSON.stringify(form)}`);
          const text = NEW.Texts.tr(d, e.key, e.vars || {});
          if(fault.name !== undefined && (!String(e.vars?.field ?? "").includes(fault.name) || !String(e.vars?.field ?? "").includes(fault.column) || !text.includes(fault.column))) off.named.push(`run ${i}: the refusal ${e.key} does not name ${fault.name} and ${fault.column}: ${text}`);
        }
        if(JSON.stringify(work) !== beforeText) off.kept.push(`run ${i}: refused with ${e.key}, yet the wallet changed`);
      }
      else {
        saved++;
        bump(seen, "save: saved");
        if(fault) off.save.push(`run ${i}: saved, though by my count refused with ${fault.key}: ${JSON.stringify(form)}`);
        else if(JSON.stringify(work) !== JSON.stringify(want)) off.save.push(`run ${i}: saved another wallet than mine: ${JSON.stringify(form)}`);
        const faults = NEW.WalletFile.check(work);
        if(faults.length) off.sound.push(`run ${i}: after the save the wallet would not open: ${faults[0]}`);
        else if(NEW.WalletFile.serialize(NEW.WalletFile.parse(NEW.WalletFile.serialize(work))) !== NEW.WalletFile.serialize(work)) off.sound.push(`run ${i}: read back after the save, the wallet is another`);
      }
    }
  } catch(e) { off.crash.push(`run ${i}: ${String(e.stack || e).slice(0, 300)}`); }
}

console.log(`${RUNS} wallets made, ${wallets} open (${refusedFiles} refused by the file's check); ${timedWallets} of them with times after some days`);
list(seen);
const min = Math.max(1, Math.floor(RUNS / 100));
const lackHistory = thin(seen, ["history: with transactions", "history: from a day bought alone", "history: a transaction before the day bought", "history: an opening quantity with a price paid", "history: a price paid in another currency", "history: a day bought after the last day", "history: a day with no worth", "history: a day with an estimate", "history: a move with a worth before it", "history: a move with no worth before it", "history: a move with nothing held before it"], min);
const lackInvested = thin(seen, ["invested: a day inside the history", "invested: a day before the history, or none"], min);
const lackStart = thin(seen, ["start: a year back", "start: the first transaction", "start: a day bought"], min);
const lackSave = thin(seen, ["save: saved", "save: refused, err_value_number", "save: refused, err_value_min", "save: refused, err_date", "save: refused, err_day_future", "save: refused, err_value_choice"], min);
const too = (lack) => (lack.length ? "; TOO FEW: " + lack.join(", ") : "");
say(!off.crash.length, "nothing threw" + show(off.crash));
say(!off.portfolio.length && !off.all.length && days > 0 && !lackHistory.length, `WalletHistory.portfolio is my count, before and estimate too, for each category and for all instruments (${histories} histories, ${nullHistories} of them empty, ${days} days, ${blindDays} of them with no worth; ${paidElsewhere} wallets with a price paid in another currency${too(lackHistory)})` + show([...off.portfolio, ...off.all]));
say(!off.invested.length && investedDays > 0 && !lackInvested.length, `WalletHistory.invested is my count (${investedDays} days of snapshots${too(lackInvested)})` + show(off.invested));
say(!off.start.length && startCompared > 0 && !lackStart.length, `PriceHistory.startDay is my count (${startCompared} wallets${too(lackStart)})` + show(off.start));
say(!off.opening.length && openingRows > 0, `Instruments.opening is my count (${openingLetter + openingOther} lists, ${openingRows} rows; ${openingOther} lists differ from the prompt's words only by an instrument sold to nothing which still has a target)` + show(off.opening));
say(!off.save.length && saves > 0 && !lackSave.length, `Instruments.saveOpening refuses what I refuse, with my key, and saves my wallet (${saves} saves: ${saved} saved, ${refusals} refused${too(lackSave)})` + show(off.save));
say(!off.kept.length && refusals > 0, `a refusal leaves the wallet as it was (${refusals} refusals)` + show(off.kept));
say(!off.named.length && refusals > 0, "a refusal of a value names the instrument and the column" + show(off.named));
say(!off.sound.length && saved > 0, `a saved wallet opens and reads back the same (${saved})` + show(off.sound));
done();
