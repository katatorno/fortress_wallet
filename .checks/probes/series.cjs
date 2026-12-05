// .checks/probes/series.cjs
//
// Random bonds and wallets with bonds held to a count of their own: the eight kinds of retail bonds and the price of a
// unit on any day (compounded, paid by the month, past the maturity, with a rate missing), the periods of the rates, the
// worth a position, the summary, the snapshot and the history rebuilt give, the rows and the sums of the bonds' table,
// the table saved (a kind, a deletion, a name, a bucket), the rates of a bond saved, a bond added by its kind, the history
// of the bonds of a currency day by day, and what a file may hold of a kind and of rates.
// usage: node .checks/probes/series.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const P = require("../probe.cjs").start({ runs: 1000, seed: 240024 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const { Series, Bonds, Valuation, WalletHistory, WalletFile, Rules, I18N, Texts, Transactions, Instruments, Advice, Start } = core;

const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
/** The tally of the cases met, a line each. */
const tally = (seen) => { for(const [k, c] of Object.entries(seen).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const refused = (fn) => { try { return { value: fn() }; } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; return { error: e }; } };
const whole = (e) => ["en", "pl", "pt"].every(l => { const t = I18N.t(l, e.key, e.vars); return t && t !== e.key && !/\{[a-z_]+\}/.test(t); });
const J = JSON.stringify;
/** A value as text with the keys of every object in order: two shapes with the same fields are the same text. */
const C = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x));

// ---------------------------------------------------------------- my own count, written apart from the tree's
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const days = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
const plusDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const plusMonths = (d, n) => {
  const m = +d.slice(5, 7) - 1 + n, yy = +d.slice(0, 4) + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(+d.slice(8, 10), last)).padStart(2, "0")}`;
};
const r2 = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
// kind: [months to the maturity, months of a rate, months between the payments of interest (0: it is added), the first rate holds to the end]
const MINE = { OTS: [3, 3, 3, true], ROR: [12, 12, 1, false], DOR: [24, 12, 1, false], TOS: [36, 12, 0, true], COI: [48, 12, 12, false], EDO: [120, 12, 0, false], ROS: [72, 12, 0, false], ROD: [144, 12, 0, false] };
const KIND_IDS = Object.keys(MINE);
const rateOf = (kind, rates, n) => (MINE[kind][3] ? rates[0] : rates[n - 1]);
const periodsOf = (kind) => Math.ceil(MINE[kind][0] / MINE[kind][1]);
/** The first day of the n-th period of rates (from 1), the maturity for the one after the last. */
const begins = (kind, bought, n) => n > periodsOf(kind) ? plusMonths(bought, MINE[kind][0]) : plusMonths(bought, (n - 1) * MINE[kind][1]);
/** What a unit which adds its interest is worth as the n-th period begins, not rounded; null past a missing rate. */
function grownTo(kind, rates, n) {
  let v = 100;
  for(let i = 1; i < n; i++) { const r = rateOf(kind, rates, i); if(r === undefined) return null; v = v * (1 + r / 100); }
  return v;
}
/** The price of one unit on a day, by my count. */
function minePrice(kind, bought, rates, on) {
  const [months, , pays] = MINE[kind];
  if(on < bought) return 100;
  const end = plusMonths(bought, months), at = on > end ? end : on;
  let n = 1;
  while(n < periodsOf(kind) && begins(kind, bought, n + 1) <= at) n++; // the period `at` is in (the last one at the maturity)
  if(pays === 0) {
    let k = n, v = grownTo(kind, rates, k);
    while(v === null) v = grownTo(kind, rates, --k); // back to the last period all rates before which are there
    if(k < n || rateOf(kind, rates, n) === undefined) return r2(v);
    const s = begins(kind, bought, n), e = begins(kind, bought, n + 1);
    return r2(v * (1 + rateOf(kind, rates, n) / 100 * (at >= e ? 1 : days(s, at) / days(s, e))));
  }
  if(at >= end) return 100;
  const r = rateOf(kind, rates, n);
  if(r === undefined) return 100;
  const base = (n - 1) * MINE[kind][1];
  let j = 0;
  while(plusMonths(bought, base + (j + 1) * pays) <= at) j++;
  const s = plusMonths(bought, base + j * pays);
  const e = begins(kind, bought, n + 1) < plusMonths(bought, base + (j + 1) * pays) ? begins(kind, bought, n + 1) : plusMonths(bought, base + (j + 1) * pays);
  return r2(100 + r2(100 * r / 100 * pays / 12 * days(s, at) / days(s, e)));
}
/** The periods begun by a day, for one unit, by my count. */
function minePeriods(kind, bought, rates, on) {
  const out = [], pays = MINE[kind][2];
  for(let n = 1; n <= periodsOf(kind); n++) {
    const from = begins(kind, bought, n), to = begins(kind, bought, n + 1);
    if(from > on) break;
    const r = rateOf(kind, rates, n), running = on < to, at = running ? on : to;
    let interest = null;
    if(r !== undefined && pays === 0) { const v = grownTo(kind, rates, n); interest = v === null ? null : r2(minePrice(kind, bought, rates, at) - r2(v)); }
    else if(r !== undefined) {
      interest = 0;
      for(let j = 0; j < MINE[kind][1] / pays; j++) {
        const s = plusMonths(bought, (n - 1) * MINE[kind][1] + j * pays), e0 = plusMonths(bought, (n - 1) * MINE[kind][1] + (j + 1) * pays), e = e0 > to ? to : e0;
        if(s >= at) break;
        interest += e <= at ? r2(100 * r / 100 * pays / 12) : r2(100 * r / 100 * pays / 12 * days(s, at) / days(s, e));
      }
      interest = r2(interest);
    }
    out.push({ n, from, to, rate: r === undefined ? null : r, running, interest, price: minePrice(kind, bought, rates, at) });
  }
  return out;
}

// ---------------------------------------------------------------- wallets
const DAYS = ["2014-02-28", "2016-02-29", "2018-07-01", "2019-12-31", "2020-01-31", "2021-09-14", "2022-03-30", "2023-10-12", "2024-01-10", "2024-08-31", "2025-06-15", "2026-01-02"];
const TODAY = core.Dates.today();
const freshWallet = () => { const w = Start.fresh("en"); w.settings.fx = { USD: 1.1, PLN: 4.3 }; return w; };
const BO = Texts.categoryLabel(freshWallet(), "bonds"), EQ = Texts.categoryLabel(freshWallet(), "equities");
const someRates = (kind) => {
  const full = MINE[kind][3] ? 1 : periodsOf(kind), count = pick([0, 1, 1, 2, 3, full, full]);
  return Array.from({ length: Math.min(count, full) }, () => pick([0, 1.5, 4.4, 6.75, 7.25, 12.5, 16.1]));
};
/** A bond as a file may hold it: of a kind by its field or by its name, or of none. */
function randomBond(i, more = {}) {
  const kind = pick(KIND_IDS), bought = pick(DAYS), how = pick(["field", "field", "name", "both", "none", "nodate"]);
  const due = plusMonths(bought, MINE[kind][0]), series = `${kind}${due.slice(5, 7)}${due.slice(2, 4)}`;
  return WalletFile.instrument({ id: `b${i}`, name: how === "name" || how === "both" ? `${series} lot ${i}` : `Bond ${i}`, ticker: "", category: "bonds", bucket: BO, currency: "PLN",
    opening_quantity: pick([1, 10, 221, 2.5, 0]), price: pick([100, 104.5, 115.82]), price_updated: plusDays(TODAY, -200), bought: how === "name" || how === "nodate" ? null : bought, paid: pick([null, 100, 99.9]),
    bond_kind: how === "field" || how === "both" || how === "nodate" ? kind : null, bond_rates: how === "none" ? [] : someRates(kind), ...more });
}
/** What I know of a bond in a file: its kind, its day and its rates, or null where it is not counted. */
function mineKnown(a) {
  const m = /(?<![A-Za-z0-9])(OTS|ROR|DOR|TOS|COI|EDO|ROS|ROD)(\d{2})(\d{2})(?![A-Za-z0-9])/i.exec(`${a.name} | ${a.ticker}`);
  const named = m && +m[2] >= 1 && +m[2] <= 12 ? { kind: m[1].toUpperCase(), bought: plusMonths(`20${m[3]}-${m[2]}-01`, -MINE[m[1].toUpperCase()][0]) } : null;
  const kind = a.currency === "PLN" ? (a.bond_kind ?? named?.kind ?? null) : null, bought = a.bought ?? named?.bought ?? null;
  return { kind, bought, counted: a.category === "bonds" && !!kind && !!bought && a.bond_rates.length > 0 };
}
const minePriceOf = (a, on) => { const k = mineKnown(a); return k.counted ? minePrice(k.kind, k.bought, a.bond_rates, on) : null; };
/** A wallet with bonds of both sorts, a fund with stored prices, shares, and transactions of some of them. */
function randomWallet(i) {
  const w = freshWallet();
  for(let k = 1 + upTo(4); k > 0; k--) w.assets.push(randomBond(`${i}_${k}`));
  if(rnd() < 0.5) {
    w.assets.push(WalletFile.instrument({ id: `f${i}`, name: "Bond Fund", ticker: "LYQ2.DE", category: "bonds", bucket: BO, currency: pick(["EUR", "PLN"]), opening_quantity: pick([0, 5]), price: 101, bought: pick([null, "2024-07-19"]), paid: pick([null, 100]) }));
    w.prices[`f${i}`] = { "2024-07-19": [null, 100], "2025-02-03": [99, 100.5], "2026-11-28": [null, 101] };
  }
  if(rnd() < 0.5) w.assets.push(WalletFile.instrument({ id: `s${i}`, name: "Share", category: "equities", bucket: EQ, currency: "USD", opening_quantity: 3, price: 50, price_updated: TODAY }));
  for(const a of w.assets) {
    if(rnd() >= 0.35) continue;
    const first = a.bought ?? pick(DAYS);
    for(let k = upTo(3); k > 0; k--) w.transactions.push({ id: `t${a.id}${k}`, date: plusDays(first, pick([-20, 0, 30, 400, 800])), asset_id: a.id, type: pick(["buy", "buy", "sell"]), quantity: pick([1, 2, 5]), price: pick([100, 101.5]), fee: pick([0, 1]), note: "" });
  }
  return w;
}
const mineHeld = (w, a, day = null) => {
  let q = Number(a.opening_quantity || 0);
  for(const t of w.transactions) if(t.asset_id === a.id && (day === null || t.date.slice(0, 10) <= day)) q += t.type === "buy" ? t.quantity : t.type === "sell" ? -t.quantity : 0;
  return Math.abs(q) < 1e-6 ? 0 : q;
};
const toBase = (w, a, price) => (a.currency === "EUR" ? price : price / w.settings.fx[a.currency]);

/** A. The kinds and the price of a unit on a day, the periods of the rates. */
function seriesSection() {
  const K = Series.KINDS;
  const mine = Object.fromEntries(KIND_IDS.map(k => [k, { months: MINE[k][0], period: MINE[k][1], adds: MINE[k][2] === 0, fixed: MINE[k][3], pays: MINE[k][2] }]));
  say(J(K) === J(mine) && Series.NOMINAL === 100 && J(KIND_IDS.map(k => Series.count(k))) === J([1, 1, 2, 1, 4, 10, 6, 12]),
    `the eight kinds are my table (months, the months of a rate, which add, which keep the first rate, the months between payments), the nominal is 100, and each takes my number of rates (${J(KIND_IDS.map(k => Series.count(k)))})`);
  const bond = (kind, bought, rates, more = {}) => WalletFile.instrument({ id: "x", name: "A bond", category: "bonds", bucket: BO, currency: "PLN", opening_quantity: 1, price: 111, bought, bond_kind: kind, bond_rates: rates, ...more });
  // counted by hand
  const HAND = [
    ["EDO", "2024-01-10", [7, 5], "2025-01-10", 107], ["EDO", "2024-01-10", [7, 5], "2026-01-10", 112.35], ["EDO", "2024-01-10", [7, 5], "2025-07-11", 109.67],
    ["EDO", "2024-01-10", [7], "2026-06-01", 107], ["EDO", "2024-01-10", [7, 5], "2024-01-09", 100], ["EDO", "2024-01-10", [7, 5], "2024-01-10", 100],
    ["COI", "2024-01-10", [6, 4], "2024-07-10", 102.98], ["COI", "2024-01-10", [6, 4], "2025-01-10", 100], ["ROR", "2024-03-15", [6], "2024-04-15", 100], ["ROR", "2024-03-15", [6], "2024-04-30", 100.25],
    ["OTS", "2024-01-10", [3], "2024-02-24", 100.37], ["OTS", "2024-01-10", [3], "2024-04-10", 100], ["TOS", "2024-01-10", [6], "2026-01-10", 112.36], ["TOS", "2024-01-10", [6], "2027-01-10", 119.1], ["TOS", "2024-01-10", [6], "2030-05-05", 119.1],
  ];
  const offHand = HAND.filter(([kind, bought, rates, on, want]) => Series.price(bond(kind, bought, rates), on) !== want || minePrice(kind, bought, rates, on) !== want)
    .map(([kind, bought, rates, on, want]) => `${kind} of ${bought} at ${J(rates)} on ${on}: ${Series.price(bond(kind, bought, rates), on)}, mine ${minePrice(kind, bought, rates, on)}, by hand ${want}`);
  say(!offHand.length, "fifteen prices counted by hand (a bond which adds its interest in a year over, in a running one, with a rate missing, before its purchase; ones which pay by the year, by the month and at the end; a fixed one past its maturity)" + show(offHand));
  const handPeriods = Series.periods(bond("ROR", "2024-03-15", [6]), "2024-04-30"), coi = Series.periods(bond("COI", "2024-01-10", [6, 4]), "2025-03-01");
  const periodsGood = C(handPeriods) === C([{ n: 1, from: "2024-03-15", to: "2025-03-15", rate: 6, running: true, interest: 0.75, price: 100.25 }])
    && coi.length === 2 && coi[0].interest === 6 && coi[0].price === 100 && coi[0].running === false && coi[1].rate === 4;
  say(periodsGood, "and two lists of periods counted by hand (a monthly payer after a month and a half: 0.75 earned, a unit worth 100.25; a yearly payer in its second year)" + (periodsGood ? "" : " " + J([handPeriods, coi])));
  const off = { price: [], periods: [], none: [], shape: [] };
  const seen = {};
  let prices = 0, lists = 0, nones = 0;
  const bonds = RUNS * 4;
  for(let i = 0; i < bonds; i++) {
    const a = randomBond(i), k = mineKnown(a);
    const anchor = k.bought ?? pick(DAYS);
    const on = pick([plusDays(anchor, upTo(4600) - 40), plusMonths(anchor, upTo(150)), plusMonths(anchor, 12 * upTo(13)), plusDays(plusMonths(anchor, 12 * upTo(11)), pick([-1, 1]))]);
    const got = Series.price(a, on), want = minePriceOf(a, on);
    if(want === null) {
      nones++; bump(seen, `not counted: ${!k.kind ? "no kind" : !k.bought ? "no day" : "no rate"}`);
      if(got !== null) off.none.push(`bond ${i}: counted (${got}) with ${J({ kind: a.bond_kind, name: a.name, bought: a.bought, rates: a.bond_rates })}`);
    }
    else {
      prices++; bump(seen, `counted: kind ${k.kind}`);
      const before = on < k.bought, past = on >= plusMonths(k.bought, MINE[k.kind][0]), short = a.bond_rates.length < (MINE[k.kind][3] ? 1 : periodsOf(k.kind));
      bump(seen, before ? "counted: before its purchase" : past ? "counted: past its maturity" : short ? "counted: a rate missing" : "counted: running, all rates");
      if(got !== want) off.price.push(`bond ${i}: ${k.kind} of ${k.bought} at ${J(a.bond_rates)} on ${on}: ${got}, mine ${want}`);
    }
    const ps = Series.periods(a, on);
    if(!k.kind || !k.bought) { if(ps.length) off.periods.push(`bond ${i}: periods of a bond of no kind or day`); continue; }
    const mineList = minePeriods(k.kind, k.bought, a.bond_rates, on);
    lists++;
    if(C(ps) !== C(mineList)) off.periods.push(`bond ${i}: ${k.kind} of ${k.bought} at ${J(a.bond_rates)} on ${on}: ${J(ps).slice(0, 300)} // mine ${J(mineList).slice(0, 300)}`);
    if(ps.some((p, j) => Object.keys(p).sort().join() !== "from,interest,n,price,rate,running,to" || (j && p.from !== ps[j - 1].to)) || (ps.length && ps[0].from !== k.bought)) off.shape.push(`bond ${i}: the periods do not follow one another from the day of purchase, or have other fields`);
  }
  // what is not a bond in zlotys is not counted, whatever it is called
  const others = [bond("EDO", "2024-01-10", [7], { category: "equities" }), bond("EDO", "2024-01-10", [7], { currency: "EUR" }), bond(null, null, [7], { name: "EDO0134", currency: "EUR" }), bond(null, "2024-01-10", [7], { name: "Fund" }), bond("EDO", null, [7])];
  if(others.some(a => Series.price(a, "2025-06-01") !== null)) off.none.push("an instrument of another category, in another currency, of no kind or with no day is counted");
  const byName = bond(null, null, [7, 5], { name: "EDO0134" });
  say(Series.price(byName, "2025-07-01") === minePrice("EDO", "2024-01-01", [7, 5], "2025-07-01") && C(Series.known(byName)) === C({ kind: "EDO", maturity: "2034-01-01", bought: "2024-01-01", paid: 100, named: ["maturity", "bought", "paid"] }),
    `a bond called after its series is counted from the first day of its month of sale, and what its name tells is marked as before (${J(Series.known(byName))})`);
  console.log(`${bonds} random bonds: ${prices} prices counted, ${nones} not counted, ${lists} lists of periods`);
  tally(seen);
  const min = Math.max(1, Math.floor(bonds / 400));
  const lackPrice = thin(seen, [...KIND_IDS.map(k => `counted: kind ${k}`), "counted: before its purchase", "counted: past its maturity", "counted: a rate missing", "counted: running, all rates"], min);
  say(!off.price.length && !lackPrice.length, `the price of a unit on a day is my count: compounded over the years which are over, in proportion to the days of the running one, a payer's the nominal and what gathered since the last payment, flat from the first period without a rate, rounded to the cent at the end (${prices} prices, each kind, before the purchase, past the maturity and with a rate missing at least ${min} times${lackPrice.length ? "; TOO FEW: " + lackPrice.join(", ") : ""})` + show(off.price));
  say(!off.periods.length && !off.shape.length && lists > 0, `the periods of the rates begun by a day are mine: their days, the rate in force, what a unit earned in each and what it is worth at its end (${lists} lists)` + show([...off.periods, ...off.shape]));
  const lackNone = thin(seen, ["not counted: no kind", "not counted: no day", "not counted: no rate"], min);
  say(!off.none.length && !lackNone.length, `what has no kind, no day of purchase or no rate, is in another currency or of another category has no counted price (${nones} bonds and five made up${lackNone.length ? "; TOO FEW: " + lackNone.join(", ") : ""})` + show(off.none));
}

/** B. The worth of a position, the summary, the snapshot, the history rebuilt, the hints, the rows and their sums. */
function worthSection() {
  const off = { pos: [], sum: [], snap: [], hint: [], rows: [], totals: [] };
  let positions = 0, counted = 0, rowsSeen = 0, snaps = 0, periodsSeen = 0, missing = 0, stale = 0, portfolios = 0, rebuilt = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = randomWallet(i);
    if(WalletFile.check(w).length) { off.pos.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const on = pick([TODAY, "2025-03-01", "2024-02-29", "2030-01-01"]);
    const held = Transactions.quantities(w);
    for(const p of Valuation.positions(w, on)) {
      const a = w.assets.find(x => x.id === p.id), mine = minePriceOf(a, on);
      positions++;
      const price = mine ?? Number(a.price || 0), unit = toBase(w, a, price);
      if(mine !== null) counted++;
      if(p.price !== price || p.counted !== (mine !== null) || p.quantity !== held[a.id] || Math.abs(p.value_base - held[a.id] * unit) > 1e-9 || Math.abs(p.unit_base - unit) > 1e-12) off.pos.push(`wallet ${i}, ${a.name} on ${on}: ${J([p.price, p.counted, p.value_base])}, mine ${J([price, mine !== null, held[a.id] * unit])}`);
    }
    const s = Valuation.summary(w, on), bonds = w.assets.filter(a => a.category === "bonds");
    const mineBonds = bonds.reduce((t, a) => t + held[a.id] * toBase(w, a, minePriceOf(a, on) ?? Number(a.price || 0)), 0);
    if(Math.abs(s.categories.bonds - mineBonds) > 1e-6 || Math.abs(s.net_worth - s.investments - s.cash_total - s.house.equity) > 1e-6) off.sum.push(`wallet ${i} on ${on}: the bonds are worth ${s.categories.bonds}, mine ${mineBonds}`);
    // what was put in against the worth, to today: its last day counts each bond held at the price in force
    const pf = WalletHistory.portfolio(w, "bonds", TODAY);
    if(pf.length) {
      const worth = r2(bonds.reduce((t, a) => t + mineHeld(w, a, TODAY) * toBase(w, a, minePriceOf(a, TODAY) ?? Number(a.price || 0)), 0));
      portfolios++;
      if(Math.abs(pf[pf.length - 1].value - worth) > 0.011 || pf[pf.length - 1].date !== TODAY) off.sum.push(`wallet ${i}: the history of the bonds ends at ${J(pf[pf.length - 1])}, my worth of today ${worth}`);
    }
    if(Object.keys(w.prices).length) {
      const re = JSON.parse(J(w)); re.history = [];
      WalletHistory.rebuild(re, "2020-01-01", TODAY);
      for(const snap of re.history) {
        const want = r2(bonds.reduce((t, a) => {
          const stored = Object.keys(w.prices[a.id] || {}).sort(), asOf = stored.filter(d => d <= snap.date).pop() ?? stored[0];
          const price = minePriceOf(a, snap.date) ?? (asOf ? (w.prices[a.id][asOf][1] ?? w.prices[a.id][asOf][0]) : Number(a.price || 0));
          return t + mineHeld(w, a, snap.date) * toBase(w, a, price);
        }, 0));
        rebuilt++;
        if(Math.abs(snap.cat_bonds - want) > 0.011) off.snap.push(`wallet ${i}: the history rebuilt for ${snap.date} says ${snap.cat_bonds} for the bonds, mine ${want}`);
      }
    }
    const copy = JSON.parse(J(w));
    WalletHistory.upsertSnapshot(copy, on);
    snaps++;
    const snap = copy.history.find(h => h.date === on);
    if(!snap || Math.abs(snap.cat_bonds - r2(mineBonds)) > 0.011) off.snap.push(`wallet ${i} on ${on}: the snapshot says ${snap?.cat_bonds} for the bonds, mine ${r2(mineBonds)}`);
    // the hint of old prices: its title is the text of rec_stale_t for some count, its text the names
    const titles = new Set(Array.from({ length: 30 }, (_, k) => Texts.tr(w, "rec_stale_t", { count: k + 1 })));
    const old = Advice.recommendations(w).filter(h => titles.has(h.title)).flatMap(h => h.text.replace(/…$/, "").split(", "));
    for(const a of bonds.filter(x => held[x.id] > 0)) {
      const counts = minePriceOf(a, TODAY) !== null;
      if(counts && old.includes(a.name)) off.hint.push(`wallet ${i}: ${a.name}, counted from its rates, is named among the old prices`);
      if(!counts) { stale++; if(!old.includes(a.name) && old.length < 12) off.hint.push(`wallet ${i}: ${a.name}, with a typed price of long ago, is not named among the old prices`); }
    }
    // ---- the rows
    const rows = Bonds.rows(w, on);
    const wantIds = bonds.filter(a => !Instruments.soldOut(w, a)).map(a => a.id);
    if(J(rows.map(r => r.id)) !== J(wantIds)) { off.rows.push(`wallet ${i}: the rows are ${rows.map(r => r.id)}, the bonds not sold out ${wantIds}`); continue; }
    for(const r of rows) {
      const a = w.assets.find(x => x.id === r.id), k = mineKnown(a), mine = minePriceOf(a, on), price = mine ?? Number(a.price || 0);
      rowsSeen++;
      const list = k.kind && k.bought ? minePeriods(k.kind, k.bought, a.bond_rates, on) : [];
      const mineP = list.map(x => ({ n: x.n, from: x.from, to: x.to, rate: x.rate, running: x.running, earned: x.interest === null ? null : held[a.id] * x.interest, value: held[a.id] * x.price }));
      periodsSeen += list.length; missing += list.filter(x => x.rate === null).length;
      const want = { kind: k.kind, price, counted: mine !== null, value: held[a.id] * price, rates: a.bond_rates, periods: mineP, missing: list.filter(x => x.rate === null).map(x => x.n) };
      const got = { kind: r.kind, price: r.price, counted: r.counted, value: r.value, rates: r.rates, periods: r.periods, missing: r.missing };
      if(C(got) !== C(want)) off.rows.push(`wallet ${i}, ${a.name} on ${on}: ${J(got).slice(0, 260)} // mine ${J(want).slice(0, 260)}`);
      if((r.cost === null) !== (r.gain === null) || (r.cost !== null && Math.abs(r.gain - (r.value - r.cost)) > 1e-9) || r.units !== held[a.id]) off.rows.push(`wallet ${i}, ${a.name}: the gain is not the worth less the cost, or the units are not those held`);
      if(Object.keys(r).sort().join() !== "bought,cost,counted,currency,fixed,gain,id,kind,maturity,missing,name,named,paid,periods,price,rates,units,value,value_base") off.rows.push(`wallet ${i}: a row's fields are ${Object.keys(r)}`);
    }
    for(const t of Bonds.totals(w, on)) {
      const own = rows.filter(r => r.currency === t.currency);
      if(Math.abs(t.value - own.reduce((x, r) => x + r.value, 0)) > 1e-6 || Math.abs(t.cost - own.filter(r => r.cost !== null).reduce((x, r) => x + r.cost, 0)) > 1e-6 || t.unknown !== own.filter(r => r.cost === null).length) off.totals.push(`wallet ${i}: the sums of ${t.currency} are not those of its rows`);
    }
  }
  const min = Math.max(1, Math.floor(RUNS / 100));
  console.log(`${RUNS} wallets with bonds: ${positions} positions (${counted} counted), ${rowsSeen} rows, ${periodsSeen} periods (${missing} without a rate), ${snaps} snapshots, ${rebuilt} rebuilt days, ${portfolios} histories, ${stale} bonds with a typed price held`);
  say(!off.pos.length && counted >= min, `a position's price on a day is the one counted from the rates where the bond is counted, the typed one otherwise, and its worth follows (${positions} positions, ${counted} counted)` + show(off.pos));
  say(!off.sum.length && !off.snap.length && snaps > 0 && portfolios >= min && rebuilt >= min, `the summary of a day and the snapshot written for it count the bonds at that day's prices, and so do the days of a history rebuilt from stored prices and the last day of what was put in against the worth (${snaps} wallets, ${rebuilt} rebuilt days, ${portfolios} such histories)` + show([...off.sum, ...off.snap]));
  say(!off.hint.length && stale >= min, `a bond counted from its rates is not named among the instruments whose price is old, one with a typed price of long ago is (${stale} of those)` + show(off.hint));
  say(!off.rows.length && rowsSeen >= min && periodsSeen >= min && missing >= min, `the rows of the bonds say what I count: the kind, the price in force and whether it is counted, the worth, the periods for the units held, and the periods which lack a rate (${rowsSeen} rows, ${periodsSeen} periods, ${missing} without a rate)` + show(off.rows));
  say(!off.totals.length && rowsSeen > 0, "the sums by currency are those of the rows" + show(off.totals));
}

/** D. The rates of a bond saved against my own reading of them. */
function ratesSection() {
  const off = { save: [], kept: [] }, seen = {};
  let saved = 0, refusedCount = 0;
  const VALUES = [7.25, "6.5", 0, 100, "", null, undefined, -1, 100.01, "abc", "5,5", NaN, 12];
  for(let i = 0; i < RUNS; i++) {
    const w = randomWallet(i), bonds = w.assets.filter(a => a.category === "bonds");
    const a = pick(bonds), id = rnd() < 0.05 ? "nobody" : rnd() < 0.05 && w.assets.some(x => x.category !== "bonds") ? w.assets.find(x => x.category !== "bonds").id : a.id;
    const k = mineKnown(a);
    // half of the lists are ones a person would send: rates in order for some of the kind's periods, empty fields after them
    const fits = k.kind ? (MINE[k.kind][3] ? 1 : periodsOf(k.kind)) : 3;
    const rates = rnd() < 0.03 ? "7" : rnd() < 0.5 ? [...Array.from({ length: upTo(fits + 1) }, () => pick([7.25, "6.5", 0, 12, 100])), ...Array.from({ length: upTo(3) }, () => pick(["", null]))]
      : Array.from({ length: upTo(14) }, () => (rnd() < 0.7 ? pick([7.25, "6.5", 0, 12]) : pick(VALUES)));
    const before = J(w);
    let why = null, numbers = null; // my own reading
    if(id !== a.id) why = "no bond";
    else if(!k.kind) why = "no kind";
    else if(!Array.isArray(rates)) why = "no list";
    else {
      let end = rates.length;
      while(end > 0 && (rates[end - 1] === "" || rates[end - 1] === null || rates[end - 1] === undefined)) end--;
      const given = rates.slice(0, end), full = MINE[k.kind][3] ? 1 : periodsOf(k.kind);
      const num = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 100;
      if(given.some(v => v === "" || v === null || v === undefined)) why = "a gap";
      else if(given.length > full) why = "too many";
      else if(!given.every(num)) why = "no number";
      else numbers = given.map(Number);
    }
    const r = (() => { try { return refused(() => Bonds.saveRates(w, id, rates)); } catch(e) { return { broke: e }; } })();
    if(r.broke) { off.save.push(`run ${i}: saveRates(${J(rates)}) ends in ${r.broke.message}`); continue; }
    if(why) {
      refusedCount++; bump(seen, `refused: ${why}`);
      if(!r.error || !whole(r.error)) off.save.push(`run ${i}: ${J(rates)} for ${k.kind} (${why}): ${r.error ? "refused without a whole text: " + r.error.key : "taken"}`);
      if(J(w) !== before) off.kept.push(`run ${i}: refused, yet the wallet changed`);
      continue;
    }
    saved++; bump(seen, `saved: ${numbers.length} rates`);
    if(r.error) { off.save.push(`run ${i}: ${J(rates)} for ${k.kind} refused with ${r.error.key}, I take it`); continue; }
    const want = JSON.parse(before); want.assets.find(x => x.id === a.id).bond_rates = numbers;
    if(J(w) !== J(want)) off.save.push(`run ${i}: ${J(rates)} left ${J(a.bond_rates)}, or changed something else`);
    if(WalletFile.check(w).length) off.save.push(`run ${i}: with the rates the wallet would not open`);
  }
  console.log(`${RUNS} lists of rates: ${saved} saved, ${refusedCount} refused`); tally(seen);
  const lacking = thin(seen, ["refused: no bond", "refused: no kind", "refused: a gap", "refused: too many", "refused: no number", "saved: 0 rates", "saved: 1 rates"], Math.max(1, Math.floor(RUNS / 200)));
  say(!off.save.length && saved > 0 && refusedCount > 0 && !lacking.length, `Bonds.saveRates takes what I take (numbers from 0 to 100 in order, the empty ones at the end left out, no more than the kind takes) and refuses the rest with a text of every language (${saved} saved, ${refusedCount} refused${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off.save));
  say(!off.kept.length, "a refusal leaves the wallet as it was" + show(off.kept));
}

/** E. The table saved: a kind, a deletion, a price, a name, a bucket. */
function saveSection() {
  const off = [], seen = {};
  let saves = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = randomWallet(i), before = J(w), was = JSON.parse(before);
    if(rnd() < 0.7) { w.buckets.Second = { category: "bonds", target_pct_in_category: 0 }; was.buckets.Second = JSON.parse(J(w.buckets.Second)); }
    const rows = Bonds.rows(w, TODAY).map(r => ({ id: r.id, units: r.units, paid: r.paid, bought: r.bought, maturity: r.maturity, price: r.price, kind: r.kind }));
    if(!rows.length) continue;
    const before2 = J(w);
    const row = pick(rows), a = was.assets.find(x => x.id === row.id), k = mineKnown(a);
    const what = pick(["kind", "kind", "delete", "price", "bad kind", "nothing", "rename", "rename", "move", "move"]);
    if(what === "kind") row.kind = pick([...KIND_IDS, "", null]);
    if(what === "bad kind") row.kind = pick(["XYZ", "edo", 5]);
    if(what === "delete") row.delete = true;
    if(what === "price") row.price = 123.45;
    if(what === "rename") row.name = pick(["  Renamed  ", "Plain", "", "   ", 5, null, a.name]);
    if(what === "move") row.bucket = pick(["Second", "Second", "Second", BO, EQ, "nowhere", "", 7]);
    const r = (() => { try { return refused(() => Bonds.save(w, rows, TODAY)); } catch(e) { return { broke: e }; } })();
    saves++;
    if(r.broke) { off.push(`run ${i} (${what}): ends in ${r.broke.message}`); continue; }
    const now = w.assets.find(x => x.id === row.id);
    if(what === "bad kind" || (what === "kind" && row.kind && a.currency !== "PLN")) {
      bump(seen, "refused: a kind which is none, or one for a bond not in zlotys");
      if(!r.error || !whole(r.error) || J(w) !== before2) off.push(`run ${i}: the kind ${J(row.kind)} for a bond in ${a.currency}: ${r.error ? "refused, but the wallet changed or no text" : "taken"}`);
      continue;
    }
    if(what === "rename") {
      const good = typeof row.name === "string" && row.name.trim() !== "";
      if(!good) { bump(seen, "refused: a name which is empty or no text"); if(!r.error || !whole(r.error) || J(w) !== before2) off.push(`run ${i}: the name ${J(row.name)}: ${r.error ? "refused, but the wallet changed or no text" : "taken"}`); continue; }
      bump(seen, "a bond renamed (trimmed)");
      if(r.error || now.name !== row.name.trim() || WalletFile.check(w).length) off.push(`run ${i}: the name ${J(row.name)} left ${J(now?.name)}${r.error ? ", refused with " + r.error.key : ""}`);
      continue;
    }
    if(what === "move") {
      const own = Object.keys(was.buckets).filter(b => was.buckets[b].category === "bonds");
      const ok = typeof row.bucket === "string" && own.includes(row.bucket);
      if(!ok) { bump(seen, "refused: a bucket which is none or not of the bonds"); if(!r.error || !whole(r.error) || J(w) !== before2) off.push(`run ${i}: the bucket ${J(row.bucket)}: ${r.error ? "refused, but the wallet changed or no text" : "taken"}`); continue; }
      bump(seen, row.bucket === a.bucket ? "a bucket as it was" : "a bond moved to another bucket");
      if(r.error || now.bucket !== row.bucket || WalletFile.check(w).length) off.push(`run ${i}: the bucket ${J(row.bucket)} left ${J(now?.bucket)}${r.error ? ", refused with " + r.error.key : ""}`);
      continue;
    }
    if(r.error) { off.push(`run ${i} (${what}): refused with ${r.error.key}`); continue; }
    if(what === "delete") {
      bump(seen, "a bond deleted");
      const ref = JSON.parse(before2); Instruments.save(ref, [{ id: row.id, delete: true }], TODAY);
      const others = rows.filter(x => x !== row).map(x => x.id);
      if(now || w.transactions.some(t => t.asset_id === row.id) || J(w.assets.map(x => x.id)) !== J(ref.assets.map(x => x.id)) || J(w.transactions) !== J(ref.transactions) || !Array.isArray(r.value?.buckets)) off.push(`run ${i}: a deletion left the bond or its transactions, or is not the instruments' table's`);
      if(others.some(id => !w.assets.some(x => x.id === id))) off.push(`run ${i}: a deletion took another bond`);
      continue;
    }
    const wantKind = what === "kind" ? (row.kind || null) : (k.kind ?? null);
    const full = wantKind ? (MINE[wantKind][3] ? 1 : periodsOf(wantKind)) : Infinity;
    const changedKind = wantKind !== (a.bond_kind ?? null);
    const wantRates = changedKind && wantKind ? a.bond_rates.slice(0, full) : a.bond_rates;
    bump(seen, what === "kind" ? (changedKind ? `the kind changed${wantRates.length < a.bond_rates.length ? ", rates cut" : ""}` : "the kind as it was") : what);
    if((now.bond_kind ?? null) !== wantKind || J(now.bond_rates) !== J(wantRates)) off.push(`run ${i} (${what}): kind ${J(a.bond_kind)} -> ${J(row.kind)} left ${J([now.bond_kind, now.bond_rates])}, mine ${J([wantKind, wantRates])}`);
    if(what === "price") { const counted = minePriceOf(a, TODAY) !== null; if(now.price !== (counted ? a.price : 123.45)) off.push(`run ${i}: a price typed for a bond which is ${counted ? "" : "not "}counted left ${now.price} (was ${a.price})`); }
    // nothing but the bonds listed is touched by a save, and a bond keeps no currency of its purchase
    if(J(w.assets.filter(x => !rows.some(q => q.id === x.id))) !== J(was.assets.filter(x => !rows.some(q => q.id === x.id))) || J(w.transactions) !== J(was.transactions)) off.push(`run ${i} (${what}): the save changed an instrument which is no row of it, or the transactions`);
    if(rows.some(q => w.assets.find(x => x.id === q.id)?.paid_currency !== null)) off.push(`run ${i} (${what}): a bond saved has a currency of its purchase`);
    if(WalletFile.check(w).length) off.push(`run ${i} (${what}): after the save the wallet would not open: ${WalletFile.check(w)[0]}`);
  }
  console.log(`${saves} saves of the bonds' table`); tally(seen);
  const lacking = thin(seen, ["a bond deleted", "a bond renamed (trimmed)", "a bond moved to another bucket", "refused: a name which is empty or no text", "refused: a bucket which is none or not of the bonds",
    "refused: a kind which is none, or one for a bond not in zlotys", "price", "nothing"], Math.max(1, Math.floor(RUNS / 200)));
  say(!off.length && saves > 0 && !lacking.length, `Bonds.save takes a kind (of a bond in zlotys; one which is none is refused with the wallet as it was), keeps of the rates as many as a new kind takes, does not read the price of a bond which is counted, takes a name trimmed and a bucket of the bonds, and deletes a bond as the instruments' table does (${saves} saves${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off));
}

/** F. A bond added by its kind, against my own reading of the form. */
function addSection() {
  const off = { add: [], kept: [], after: [] }, seen = {};
  let added = 0, refusedCount = 0, twice = 0;
  const NO_ZLOTY = () => { const x = freshWallet(); delete x.settings.fx.PLN; return x; };
  const SECOND = () => { const x = freshWallet(); x.buckets.Second = { category: "bonds" }; return x; };
  for(let i = 0; i < RUNS; i++) {
    const w = pick([() => freshWallet(), () => Start.fresh("pl", ["equities"]), NO_ZLOTY, () => randomWallet(i), SECOND])();
    const form = { kind: pick([...KIND_IDS, ...KIND_IDS, "XYZ", "edo", undefined, null]), bought: pick([...DAYS, ...DAYS, "", null, undefined, plusDays(TODAY, 30), plusDays(TODAY, 30), "2024-02-30", "soon", "soon"]),
      units: pick([10, "221", 2.5, "", null, undefined, 0, -1, "x"]), amount: pick([22100, "1000", 150, "", null, undefined, 0, -5]), bucket: pick([undefined, undefined, "", BO, "Second", EQ, "nowhere"]) };
    // more than half of the forms are ones a person would send: a kind, a day, the units or the amount
    if(rnd() < 0.6) {
      form.kind = pick(KIND_IDS); form.bought = pick([...DAYS, "", null]);
      if(rnd() < 0.5) { form.units = pick([10, "221", 2.5]); form.amount = pick(["", null]); } else { form.units = pick(["", null]); form.amount = pick([22100, "1000", 150]); }
      form.bucket = pick(["", BO, null]);
    }
    for(const key of Object.keys(form)) if(form[key] === undefined) delete form[key];
    const before = J(w), was = JSON.parse(before);
    const blank = (v) => v === "" || v === null || v === undefined;
    const num = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && Number.isFinite(Number(v));
    const own = Object.keys(was.buckets).filter(b => was.buckets[b].category === "bonds");
    const day = blank(form.bought) ? TODAY : form.bought;
    const size = blank(form.units) ? (num(form.amount) ? Math.round(Number(form.amount) / 100 * 1e4) / 1e4 : NaN) : Number(form.units);
    const why = typeof form.kind !== "string" || !KIND_IDS.includes(form.kind) ? "kind" : !Object.hasOwn(was.settings.fx, "PLN") ? "no zloty"
      : !/^\d{4}-\d{2}-\d{2}$/.test(day) || plusDays(day, 0) !== day ? "no day" : day > TODAY ? "a day to come" : blank(form.units) === blank(form.amount) ? "units and amount"
        : !(blank(form.units) ? num(form.amount) && Number(form.amount) >= 0 : num(form.units) && Number(form.units) >= 0) ? "no number"
          : !(size > 0) ? "nothing" : !own.length ? "no bucket" : !blank(form.bucket) && !own.includes(form.bucket) ? "another bucket" : null;
    const r = (() => { try { return refused(() => Bonds.add(w, form, TODAY)); } catch(e) { return { broke: e }; } })();
    if(r.broke) { off.add.push(`run ${i}: ${J(form)} ends in ${r.broke.message}`); continue; }
    if(why) {
      refusedCount++; bump(seen, `refused: ${why}`);
      if(!r.error || !whole(r.error)) off.add.push(`run ${i}: ${J(form)} (${why}): ${r.error ? "no whole text: " + r.error.key : "taken"}`);
      if(J(w) !== before) off.kept.push(`run ${i}: refused, yet the wallet changed`);
      continue;
    }
    added++; bump(seen, `added: ${blank(form.units) ? "by the amount" : "by the units"}`);
    if(r.error) { off.add.push(`run ${i}: ${J(form)} refused with ${r.error.key}, I take it`); continue; }
    const due = plusMonths(day, MINE[form.kind][0]), series = `${form.kind}${due.slice(5, 7)}${due.slice(2, 4)}`;
    let name = series;
    for(let k = 2; was.assets.some(x => String(x.name) === name); k++) name = `${series} (${k})`;
    const a = w.assets[w.assets.length - 1], into = blank(form.bucket) ? own[own.length - 1] : form.bucket;
    const told = { name: a.name, category: a.category, bucket: a.bucket, currency: a.currency, opening_quantity: a.opening_quantity, price: a.price, bought: a.bought, paid: a.paid, paid_currency: a.paid_currency, maturity: a.maturity, kind: a.bond_kind, rates: a.bond_rates };
    const want = { name, category: "bonds", bucket: into, currency: "PLN", opening_quantity: size, price: 100, bought: day, paid: 100, paid_currency: null, maturity: due, kind: form.kind, rates: [] };
    if(J(told) !== J(want) || r.value?.id !== a.id || r.value?.name !== name || !Array.isArray(r.value?.buckets)) off.add.push(`run ${i}: ${J(form)} made ${J(told)}, mine ${J(want)}`);
    if(w.assets.length !== was.assets.length + 1 || was.assets.some(x => x.id === a.id) || J(w.transactions) !== J(was.transactions) || J(w.cash) !== J(was.cash)) off.kept.push(`run ${i}: the bond is not the one new instrument, or something else changed`);
    if(WalletFile.check(w).length) off.after.push(`run ${i}: with the bond the wallet would not open: ${WalletFile.check(w)[0]}`);
    const row = Bonds.rows(w, TODAY).find(x => x.id === a.id);
    if(!row || row.counted || row.price !== 100 || Math.abs(row.value - size * 100) > 1e-9 || row.cost !== size * 100 || row.kind !== form.kind || J(row.missing) !== J(minePeriods(form.kind, day, [], TODAY).map(p => p.n))) off.after.push(`run ${i}: the row of the new bond: ${J(row).slice(0, 300)}`);
    if(i % 3 === 0) { // the same form once more: a second lot of the series, under a name of its own
      const names = w.assets.map(x => String(x.name));
      let next = series;
      for(let k = 2; names.includes(next); k++) next = `${series} (${k})`;
      const two = refused(() => Bonds.add(w, form, TODAY));
      twice++;
      if(two.error || two.value.name !== next || next === name || w.assets[w.assets.length - 1].name !== next || new Set(w.assets.map(x => String(x.name))).size !== names.length + 1) off.after.push(`run ${i}: the same bond added again is called ${J(two.value?.name)}, mine ${next}`);
      if(J(Series.known(w.assets[w.assets.length - 1])) !== J(Series.known(a))) off.after.push(`run ${i}: the second lot is not known as the first is`);
    }
    const one = refused(() => Bonds.saveRates(w, a.id, [7]));
    const again = Bonds.rows(w, TODAY).find(x => x.id === a.id);
    if(one.error || !again.counted || again.price !== minePrice(form.kind, day, [7], TODAY)) off.after.push(`run ${i}: with a first rate the new bond is not counted by it: ${J([one.error?.key, again?.price])}`);
  }
  console.log(`${RUNS} forms of a new bond: ${added} added, ${refusedCount} refused`); tally(seen);
  const lacking = thin(seen, ["refused: kind", "refused: no zloty", "refused: no day", "refused: a day to come", "refused: units and amount", "refused: no number", "refused: nothing", "refused: another bucket", "added: by the amount", "added: by the units"], Math.max(1, Math.floor(RUNS / 200)));
  say(!off.add.length && added > 0 && refusedCount > 0 && !lacking.length, `Bonds.add takes what I take and makes my bond: named as its series (numbered where the name is taken), in zlotys, in the last bucket of the bonds or the one chosen, bought on the day for 100 in its own currency, due the kind's months later, its units given or the amount by 100; it refuses the rest with a text of every language (${added} added, ${refusedCount} refused${lacking.length ? "; TOO FEW: " + lacking.join(", ") : ""})` + show(off.add));
  say(!off.kept.length, "a refusal leaves the wallet as it was, and an addition changes nothing but the list of instruments" + show(off.kept));
  say(!off.after.length && twice > 0, `the wallet then opens; the new bond is worth what was paid until it has a rate, lists its periods as lacking one, and is counted once the first is saved; the same bond added again is a second lot under a numbered name (${twice} of those)` + show(off.after));
}

/** G. The history of the bonds of a currency, day by day, against my replay. */
function historySection() {
  const off = { day: [], last: [], shape: [] };
  let histories = 0, daysSeen = 0, none = 0, lasts = 0, blind = 0;
  /** What the bonds of a currency cost and are worth on a day, by my replay. */
  function mineDay(w, currency, day, last) {
    let invested = 0, value = 0, unknown = false;
    for(const a of w.assets.filter(x => x.category === "bonds" && x.currency === currency)) {
      const known = Series.known(a); // the day and the price of the purchase as the tree tells them (held to my count in A)
      const moves = w.transactions.filter(t => t.asset_id === a.id).map(t => ({ ...t, day: t.date.slice(0, 10) })).sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0) || (x.type === "sell" ? 1 : 0) - (y.type === "sell" ? 1 : 0));
      const enters = known.bought && moves.length && moves[0].day < known.bought ? moves[0].day : known.bought;
      if(enters && enters > day) continue;
      let units = Number(a.opening_quantity || 0), cost = units ? (known.paid === null ? null : units * known.paid) : 0;
      for(const t of moves) {
        if(t.day > day) break;
        const q = t.type === "buy" ? t.quantity : t.type === "sell" ? -t.quantity : 0;
        if(cost !== null) { if(q < 0) cost -= cost * (units > 0 ? Math.min(-q / units, 1) : 1); else cost += q * t.price; }
        units = Math.abs(units + q) < 1e-6 ? 0 : units + q;
        if(units === 0) cost = 0;
      }
      if(cost === null || !units) continue;
      const stored = Object.keys(w.prices[a.id] || {}).sort();
      const asOf = stored.length ? (stored.filter(d => d <= day).pop() ?? stored[0]) : null;
      const counted = minePriceOf(a, day);
      // held, no rates to count it from, stored prices none of which is of that day or before: its worth that day is not known
      if(counted === null && day < last && stored.length && stored[0].slice(0, 10) > day) unknown = true;
      const price = counted ?? (day < last && asOf ? (w.prices[a.id][asOf][1] ?? w.prices[a.id][asOf][0]) : Number(a.price || 0));
      invested += cost; value += units * price;
    }
    return { invested: r2(invested), value: unknown ? null : r2(value) };
  }
  for(let i = 0; i < Math.ceil(RUNS / 3); i++) {
    const w = randomWallet(i), currency = pick(["PLN", "PLN", "EUR"]), to = pick([TODAY, "2025-03-01", "2021-01-01"]);
    const h = Bonds.history(w, currency, to);
    const bonds = w.assets.filter(a => a.category === "bonds" && a.currency === currency);
    // a bond with no day of purchase begins on the day of its first purchase among the transactions (a sale or an adjustment opens nothing)
    const firsts = bonds.map(a => {
      const b = Series.known(a).bought, own = w.transactions.filter(x => x.asset_id === a.id);
      const t = own.map(x => x.date.slice(0, 10)).sort()[0], buy = own.filter(x => x.type === "buy").map(x => x.date.slice(0, 10)).sort()[0];
      return b ? (t && t < b ? t : b) : buy ?? null;
    }).filter(Boolean).sort();
    if(!firsts.length || firsts[0] > to) { none++; if(h.length) off.shape.push(`wallet ${i}: a history of ${h.length} days with no day to begin on`); continue; }
    histories++;
    if(h.length !== days(firsts[0], to) + 1 || h[0].date !== firsts[0] || h[h.length - 1].date !== to || h.some((p, k) => k && p.date !== plusDays(h[k - 1].date, 1)) || h.some(p => Object.keys(p).sort().join() !== "date,invested,value")) {
      off.shape.push(`wallet ${i}: not a point a day from ${firsts[0]} to ${to}: ${h.length} points from ${h[0]?.date} to ${h[h.length - 1]?.date}`);
      continue;
    }
    for(const k of [0, h.length - 1, ...Array.from({ length: 12 }, () => upTo(h.length))]) {
      const mine = mineDay(w, currency, h[k].date, to);
      daysSeen++;
      if(mine.value === null) blind++;
      if(h[k].invested !== mine.invested || h[k].value !== mine.value) off.day.push(`wallet ${i}, ${currency} on ${h[k].date}: ${J([h[k].invested, h[k].value])}, mine ${J([mine.invested, mine.value])}`);
    }
    const rows = Bonds.rows(w, to).filter(r => r.currency === currency && r.cost !== null);
    const sum = { invested: r2(rows.reduce((t, r) => t + r.cost, 0)), value: r2(rows.reduce((t, r) => t + r.value, 0)) };
    // the rows replay to the end of the transactions and take every bond: comparable where nothing lies after the last day
    const moved = to !== TODAY || w.transactions.some(t => bonds.some(a => a.id === t.asset_id) && t.date.slice(0, 10) > to);
    if(!moved) lasts++;
    if(!moved && (h[h.length - 1].invested !== sum.invested || h[h.length - 1].value !== sum.value)) off.last.push(`wallet ${i}, ${currency} to ${to}: the last day ${J(h[h.length - 1])}, the rows ${J(sum)}`);
  }
  const min = Math.max(1, Math.floor(RUNS / 100));
  say(!off.shape.length && histories >= min && none >= min, `Bonds.history has a point for every day from the first day a bond of the currency is held to the last, and none where no such day is known (${histories} histories, ${none} without one)` + show(off.shape));
  say(!off.day.length && daysSeen >= min && blind >= min, `each day is my replay: the cost of what is held, and its worth at the price counted from the rates, or at the stored price of the day, or at the typed one, and none (null) where it is held with stored prices of later days alone (${daysSeen} days, ${blind} of them with no worth)` + show(off.day));
  say(!off.last.length && lasts >= min, `the last day is what the rows of that day say: their cost and their worth (${lasts} histories up to today)` + show(off.last));
}

/** H. The file: a version 8 opens as the current one, and what a file may hold of kinds and rates. */
function fileSection() {
  const off = [];
  const example = JSON.parse(fs.readFileSync(path.join(P.app, "data", "wallet.example.json"), "utf8"));
  const tos = WalletFile.instrument({ id: "tos", name: "TOS0527", category: "bonds", bucket: "bonds", currency: "PLN", opening_quantity: 5, price: 104 });
  const now = JSON.parse(J(example)); now.assets.push(JSON.parse(J(tos)));
  // a file of version 8 as it was written: the yearly entries, no kind, no rates, no currency of the purchase
  const v8 = JSON.parse(J(now)); v8.version = 8; v8.bond_years = { PLN: { 2024: 55.5, 2025: 60 }, USD: { 2025: 1 } };
  for(const a of v8.assets) { delete a.bond_kind; delete a.bond_rates; delete a.paid_currency; }
  const parsed = WalletFile.parse(J(v8)), current = WalletFile.parse(J(now));
  const strip = (w) => { const c = JSON.parse(J(w)); delete c.bond_years; return C(c); };
  if(parsed.version !== WalletFile.FORMAT || Object.hasOwn(parsed, "bond_years")) off.push(`a file of version 8 opens as version ${parsed.version}${Object.hasOwn(parsed, "bond_years") ? ", still with its yearly entries" : ""}`);
  if(parsed.assets.some(a => a.bond_kind !== null || J(a.bond_rates) !== "[]" || a.paid_currency !== null)) off.push("an instrument of an older file does not get an empty kind, no rates and no currency of its purchase");
  if(strip(parsed) !== strip(current)) off.push("a file of version 8 is not otherwise what the current one is");
  if(J(Valuation.summary(parsed, TODAY).categories) !== J(Valuation.summary(current, TODAY).categories)) off.push("a file of version 8 is worth another sum once opened");
  const text = WalletFile.serialize(parsed);
  if(WalletFile.serialize(WalletFile.parse(text)) !== text || JSON.parse(text).version !== WalletFile.FORMAT || /bond_years/.test(text)) off.push("a file of the current version is not kept by a round trip, or still names the yearly entries");
  const bad = [["bond_kind", "XYZ"], ["bond_kind", 5], ["bond_rates", null], ["bond_rates", "7"], ["bond_rates", [7, "x"]], ["bond_rates", [-1]], ["bond_rates", [101]], ["bond_rates", [7, null]], ["bond_rates", { 0: 7 }]];
  for(const [key, value] of bad) {
    const w = JSON.parse(text); w.assets.find(a => a.id === "edo0134")[key] = value;
    let said = "";
    try { WalletFile.parse(J(w)); } catch(e) { said = e.message; }
    if(!new RegExp(`assets\\[\\d+\\]\\.${key}`).test(said)) off.push(`a file with ${key} ${J(value)} ${said ? "is refused without naming the place: " + said.slice(-80) : "opens"}`);
  }
  for(const [key, value] of [["bond_kind", null], ["bond_kind", "EDO"], ["bond_rates", []], ["bond_rates", [7.25, 0, 100]]]) {
    const w = JSON.parse(text); w.assets.find(a => a.id === "edo0134")[key] = value;
    try { WalletFile.parse(J(w)); } catch(e) { off.push(`a file with ${key} ${J(value)} is refused: ${e.message.slice(-80)}`); }
  }
  const made = WalletFile.instrument({ name: "X", category: "bonds", bucket: "bonds" });
  if(made.bond_kind !== null || J(made.bond_rates) !== "[]" || made.paid_currency !== null) off.push("a new instrument is not made with an empty kind, no rates and no currency of its purchase");
  say(!off.length, `the file: version 8 opens as the current one without the yearly entries and otherwise as the current one is, worth the same; a round trip keeps the current version; a kind which is none and rates which are no numbers from 0 to 100 are refused naming the place (${bad.length} of them), good ones taken` + show(off));
}

seriesSection();
worthSection();
ratesSection();
saveSection();
addSection();
historySection();
fileSection();
done();
