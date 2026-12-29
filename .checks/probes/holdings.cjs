// .checks/probes/holdings.cjs
//
// Random wallets with a category's one table and a price paid in another currency, held to a count of their own: the
// ticks of a chart's axis written exactly (`ChartMath.tickLabels`), `Bonds.save` with a name and a bucket, the file (a
// version 9 opens as the current one, what a file may hold of a currency of purchase), the rate of a day
// (`WalletHistory.rateOn`) against my own lookup, what was put in (`WalletHistory.portfolio`) with an opening quantity
// paid in another currency by hand and by a wallet counted over, the rows of the table (`Holdings.rows`), the table
// saved (`Holdings.save`) against my own reading of the forms, a table saved as it was shown, the euros of a row against
// the history's, and the instrument's own currency named as that of its purchase.
// usage: node .checks/probes/holdings.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 1000, seed: 250025 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const { Holdings, Bonds, Valuation, WalletHistory, WalletFile, Start, Rules, I18N, Instruments, ChartMath, Buckets, Transactions } = core;

const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
/** The tally of the cases met, a line each. */
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const refused = (fn) => { try { return { value: fn() }; } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; return { error: e }; } };
const whole = (e) => ["en", "pl", "pt"].every(l => { const t = I18N.t(l, e.key, e.vars); return t && t !== e.key && !/\{[a-z_]+\}/.test(t); });
const J = JSON.stringify;
const clone = (v) => JSON.parse(JSON.stringify(v));
/** A value as text with the keys of every object in order: two shapes with the same fields are the same text. */
const C = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x));
const r2 = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
const blank = (v) => v === null || v === undefined || v === "";
const TODAY = core.Dates.today();
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const plusDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);
const DAYS = ["2019-06-03", "2021-08-10", "2023-11-07", "2024-06-04", "2025-02-03", plusDays(TODAY, -40), plusDays(TODAY, -1)];
const CURRENCIES = ["EUR", "USD", "PLN", "GBP"];

// ---------------------------------------------------------------- my own lookup of the rate of a day
function myRate(w, currency, day = null, today = TODAY) {
  if(currency === "EUR") return 1;
  const stored = Object.keys(w.fx_history).sort();
  let record = null;
  if(day && day < today && stored.length) { const before = stored.filter(d => d <= day); record = w.fx_history[before.length ? before[before.length - 1] : stored[0]]; }
  const there = record ? Number(record[currency]) : NaN;
  return there > 0 ? there : w.settings.fx[currency];
}

// ---------------------------------------------------------------- wallets of the probe
/** A wallet with the three known categories, three currencies beside the euro, and stored rates of some days (some of them without a currency). */
function freshWallet() {
  const w = Start.fresh(pick(["en", "pl", "pt"]));
  w.settings.fx = { USD: 1.1, PLN: 4.3, GBP: 0.85 };
  const how = upTo(4); // no stored rates; all of the days; some; only after the purchases
  for(const d of how === 0 ? [] : how === 3 ? ["2025-06-02", plusDays(TODAY, -3)] : [...DAYS, "2020-01-02", "2022-05-05"].filter(() => how === 1 || rnd() < 0.5)) {
    w.fx_history[d] = Object.fromEntries([["USD", pick([1.05, 1.18, 1.22])], ["PLN", pick([4.2, 4.5559, 4.71])], ["GBP", pick([0.83, 0.9])]].filter(() => rnd() < 0.85));
  }
  return w;
}
const bucketOf = (w, category) => Buckets.of(w, category)[0];
/** An instrument of a category with an opening quantity, what was paid for it and when, as a file may hold them. */
function randomAsset(w, id, category, more = {}) {
  const units = pick([0, 1, 2.5, 10, 11]);
  return WalletFile.instrument({ id, name: `${category} ${id}`, ticker: category === "metals" ? pick(["XAU", "XAG", ""]) : "", category, bucket: bucketOf(w, category), currency: pick(["USD", "USD", "EUR", "PLN"]),
    opening_quantity: units, unit: category === "metals" ? "oz" : "pcs", price: pick([0, 66, 101.5, 3789]), price_updated: pick([null, TODAY, "2026-11-25"]),
    bought: pick([null, ...DAYS]), paid: pick([null, null, 0, 12.34, 133.33333333333334, 1900.125]), paid_currency: null, target_in_bucket: 0, ...more });
}
/** A wallet whose instruments may be paid in another currency, with transactions of some of them. */
function randomWallet(i, { paidIn = true, afterBought = false } = {}) {
  const w = freshWallet();
  for(const category of ["metals", "metals", "equities", "bonds"]) {
    for(let k = upTo(3); k > 0; k--) w.assets.push(randomAsset(w, `${category[0]}${i}_${w.assets.length}`, category));
  }
  // as the app writes it: no currency named where it is the instrument's own
  if(paidIn) for(const a of w.assets) if(a.category !== "bonds" && rnd() < 0.6) { const c = pick(CURRENCIES); a.paid_currency = c === a.currency ? null : c; }
  for(const a of w.assets) if(rnd() < 0.3) {
    const first = a.bought ?? pick(DAYS);
    for(let k = 1 + upTo(2); k > 0; k--) w.transactions.push({ id: `t${a.id}${k}`, date: plusDays(first, pick(afterBought ? [0, 30, 400] : [-20, 0, 30, 400])), asset_id: a.id, type: pick(["buy", "buy", "sell"]), quantity: pick([1, 2, 5]), price: pick([100, 101.5]), currency: null, fee: pick([0, 1]), note: "" });
  }
  w.transactions = w.transactions.filter(t => t.date <= TODAY);
  for(const a of w.assets) if(rnd() < 0.3) w.prices[a.id] = { "2021-08-10": [null, 60], "2024-06-04": [61, 62.5], [plusDays(TODAY, -2)]: [null, 64] };
  return w;
}

console.log(`${RUNS} runs, today ${TODAY}`);

// ================================================================ 0. the ticks of an axis, and a bond's name and bucket
{
  const written = (ticks) => { const { unit, decimals } = ChartMath.tickLabels(ticks); return { unit, decimals, labels: ticks.map(t => (t / unit).toFixed(decimals)) }; };
  const exact = (ticks) => { const w = written(ticks); return [1, 1e3, 1e6].includes(w.unit) && [0, 1, 2].includes(w.decimals) && new Set(w.labels).size === new Set(ticks).size && ticks.every((t, k) => Math.abs(Number(w.labels[k]) * w.unit - t) < 1e-6 * Math.max(1, Math.abs(t))); };
  const hand = [[[0, 1250, 2500, 3750, 5000], 1, 0], [[0, 2000, 4000, 6000, 8000], 1e3, 0], [[4400, 4450, 4500, 4550, 4600], 1, 0], [[0, 250, 500, 750, 1000], 1, 0], [[0, 250000, 500000, 750000, 1000000], 1e3, 0],
    [[0, 500000, 1000000, 1500000, 2000000], 1e6, 1], [[0, 1e6, 2e6, 3e6, 4e6], 1e6, 0], [[99.5, 100, 100.5, 101], 1, 1], [[0, 0.25, 0.5, 0.75, 1], 1, 2], [[4000, 5000], 1e3, 0], [[0, 25000, 50000, 75000, 100000], 1e3, 0]];
  const offHand = hand.filter(([ticks, unit, decimals]) => { const w = ChartMath.tickLabels(ticks); return w.unit !== unit || w.decimals !== decimals; }).map(([ticks]) => `${J(ticks)}: ${J(ChartMath.tickLabels(ticks))}`);
  say(!offHand.length, `eleven axes by hand: thousands and millions only where every tick is a whole number of them (0, 1250, 2500 are written whole; 0, 2000, 4000 as 0, 2k, 4k)` + show(offHand));
  const off = [];
  let axes = 0, short = 0;
  for(let i = 0; i < RUNS * 2; i++) {
    const size = pick([10, 100, 1000, 5000, 20000, 150000, 3e6]);
    const ticks = rnd() < 0.5 ? [0, 0.25, 0.5, 0.75, 1].map(f => f * ChartMath.niceMax(10 + rnd() * size)) : ChartMath.axisRange(rnd() * size, rnd() * size + size * rnd()).ticks;
    axes++;
    if(ChartMath.tickLabels(ticks).unit > 1) short++;
    if(!exact(ticks)) off.push(`${J(ticks)}: ${J(written(ticks))}`);
  }
  say(!off.length && short > axes / 20, `on the axes the charts make (from zero in quarters of a round top, or close around the values) every tick is written with its unit and decimals exactly and no two alike (${axes} axes, ${short} of them written short)` + show(off));
}
{
  // Bonds.save takes a name and a bucket, saved as the instruments' table saves them
  const off = [], tally = {};
  let saves = 0;
  for(let i = 0; i < Math.ceil(RUNS / 3); i++) {
    const w = freshWallet();
    const second = "Other bonds";
    w.buckets[second] = { category: "bonds", target_pct_in_category: 0 };
    for(let k = 1 + upTo(3); k > 0; k--) w.assets.push(randomAsset(w, `b${i}_${k}`, "bonds", { currency: "PLN", bucket: pick([bucketOf(w, "bonds"), second]), target_in_bucket: pick([0, 50, 100]) }));
    // a paid currency which a file may name for a bond: the bonds' table, whose price paid is in the bond's own currency, saves none
    for(const a of w.assets) if(rnd() < 0.3) a.paid_currency = pick(["EUR", "USD"]);
    if(WalletFile.check(w).length) { off.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const rows = Bonds.rows(w, TODAY).map(r => ({ id: r.id, units: r.units, paid: r.paid, bought: r.bought, maturity: r.maturity, kind: r.kind, price: r.price }));
    if(!rows.length) continue;
    const target = pick(rows), what = pick(["name", "name", "bucket", "both", "empty name", "a bucket of another category", "a bucket which is none", "neither"]);
    const name = what === "empty name" ? pick(["", "   "]) : pick(["  Renamed bond ", "EDO1033 dzieci"]);
    const bucket = what === "a bucket of another category" ? bucketOf(w, "metals") : what === "a bucket which is none" ? "Nowhere" : pick([bucketOf(w, "bonds"), second]);
    const typed = rows.map(r => r !== target ? r : { ...r, ...(["name", "both", "empty name"].includes(what) ? { name } : {}), ...(["bucket", "both", "a bucket of another category", "a bucket which is none"].includes(what) ? { bucket } : {}) });
    const before = WalletFile.serialize(w);
    const want = clone(w);
    Bonds.save(want, clone(rows), TODAY);
    const a = want.assets.find(x => x.id === target.id);
    const bad = ["empty name", "a bucket of another category", "a bucket which is none"].includes(what);
    let wanted = [];
    if(!bad && what !== "neither") wanted = Instruments.save(want, [{ id: a.id, name: typed.find(r => r.id === a.id).name === undefined ? a.name : name.trim(), bucket: typed.find(r => r.id === a.id).bucket ?? a.bucket, ticker: a.ticker, currency: a.currency, unit: a.unit, price: a.price, alert_price: a.alert_price }], TODAY).buckets;
    const got = refused(() => Bonds.save(w, clone(typed), TODAY));
    saves++;
    bump(tally, `${what}: ${got.error ? "refused" : "saved"}`);
    if(bad) { if(!got.error) off.push(`wallet ${i}: ${what} was saved`); else if(!whole(got.error) || WalletFile.serialize(w) !== before) off.push(`wallet ${i}: ${what}: refused with ${got.error.key}, its text whole: ${whole(got.error)}, the wallet as it was: ${WalletFile.serialize(w) === before}`); }
    else if(got.error) off.push(`wallet ${i}: ${what} refused with ${got.error.key}`);
    else if(WalletFile.serialize(w) !== WalletFile.serialize(want) || C([...got.value.buckets].sort()) !== C([...wanted].sort())) off.push(`wallet ${i}: ${what}: the wallet after the save is not the one the bonds' save and then the instruments' save make`);
    else if(WalletFile.check(w).length) off.push(`wallet ${i}: ${what}: the wallet would not open: ${WalletFile.check(w)[0]}`);
    else if(w.assets.some(x => rows.some(r => r.id === x.id) && x.paid_currency !== null)) off.push(`wallet ${i}: a bond saved by the bonds' table keeps a paid currency`);
  }
  list(tally);
  const lackSave = thin(Object.fromEntries(Object.entries(tally).map(([k, c]) => [k.split(":")[0], c])), ["name", "bucket", "both", "empty name", "a bucket of another category", "a bucket which is none", "neither"], Math.max(1, Math.floor(RUNS / 100)));
  say(!off.length && saves > 0 && !lackSave.length, `Bonds.save takes a bond's name (trimmed, not empty) and its bucket (one of the bonds') and saves them as the instruments' table does, with the buckets brought back to 100; a row without them leaves them; a bond it saves names no paid currency, its price paid being in its own; a refusal has its text and leaves the wallet as it was (${saves} saves${lackSave.length ? "; TOO FEW: " + lackSave.join(", ") : ""})` + show(off));
}

// ================================================================ A. the file
{
  const off = [];
  let opened = 0;
  for(let i = 0; i < Math.ceil(RUNS / 10); i++) {
    const w = randomWallet(i, { paidIn: false });
    if(WalletFile.check(w).length) { off.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const nine = clone(w); nine.version = 9; for(const a of nine.assets) delete a.paid_currency;
    const now = WalletFile.parse(J(nine));
    opened++;
    // as it was, but for the step to 19, which gives a metal of the list the symbol of its metal (the prices come from EODHD, which knows it by that name)
    const symbols = { XAU: "XAUUSD.FOREX", XAG: "XAGUSD.FOREX" }, wanted = clone(w);
    for(const a of wanted.assets) if(a.category === "metals" && Object.hasOwn(symbols, a.ticker)) a.price_symbol = symbols[a.ticker];
    if(now.version !== WalletFile.FORMAT || now.assets.some(a => a.paid_currency !== null) || C(JSON.parse(WalletFile.serialize(now))) !== C(JSON.parse(WalletFile.serialize(WalletFile.parse(J(wanted)))))) off.push(`wallet ${i}: a file of version 9 does not open as the current version with no paid currency and otherwise as it was`);
    const full = randomWallet(i);
    if(WalletFile.serialize(WalletFile.parse(WalletFile.serialize(full))) !== WalletFile.serialize(full)) off.push(`wallet ${i}: written and read again, the wallet is another`);
  }
  const w = randomWallet(7);
  while(!w.assets.length) w.assets.push(randomAsset(w, "x1", "metals"));
  const bad = ["XYZ", "pln", 5, "", [], { code: "PLN" }, true].map(v => { const x = clone(w); x.assets[0].paid_currency = v; const p = WalletFile.check(x); return p.length === 1 && p[0].startsWith("assets[0].paid_currency") ? null : `${J(v)}: ${J(p)}`; }).filter(Boolean);
  const good = [null, "EUR", "USD", "PLN", "GBP"].map(v => { const x = clone(w); x.assets[0].paid_currency = v; return WalletFile.check(x).length ? `${J(v)} refused: ${WalletFile.check(x)[0]}` : null; }).filter(Boolean);
  // an instrument made by the app has the key, empty: added by the form, and by the bonds' form
  const made = Start.fresh("en");
  made.settings.fx = { USD: 1.1, PLN: 4.3 };
  Instruments.add(made, { name: "Coin", bucket: bucketOf(made, "metals"), currency: "USD", opening_quantity: 2, price: 10 }, TODAY);
  Bonds.add(made, { kind: "EDO", bought: "2024-01-12", units: 3 }, TODAY);
  if(made.assets.length !== 2 || made.assets.some(a => !Object.hasOwn(a, "paid_currency") || a.paid_currency !== null) || WalletFile.check(made).length) off.push(`an instrument added by the app: ${J(made.assets.map(a => a.paid_currency))}, the wallet ${WalletFile.check(made)[0] ?? "opens"}`);
  say(!off.length && opened > 0 && !bad.length && !good.length, `the file: version 9 opens as the current one with no paid currency on any instrument and otherwise as it was; a round trip keeps a wallet; a paid currency which is none of the wallet's is refused naming the place (7 of them), null and the wallet's four are taken; an instrument the app adds names none (${opened} files)` + show([...off, ...bad, ...good]));
}

// ================================================================ B. the rate of a day
{
  const off = [];
  let asked = 0, storedUsed = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = freshWallet();
    for(let k = 0; k < 6; k++) {
      const currency = pick(CURRENCIES), day = pick([null, "", ...DAYS, "2018-01-01", "2022-05-05", "2020-06-15", TODAY, plusDays(TODAY, 5)]);
      const mine = myRate(w, currency, day || null), got = WalletHistory.rateOn(w, currency, day);
      asked++;
      if(mine !== w.settings.fx[currency] && currency !== "EUR") storedUsed++;
      if(got !== mine) off.push(`${currency} on ${day} with rates stored for ${J(Object.keys(w.fx_history).sort())}: ${got}, mine ${mine}`);
    }
  }
  say(!off.length && storedUsed > asked / 10, `WalletHistory.rateOn is my lookup: 1 for the euro; the rate stored for the day or the last before it, the first after it where none is before; the current one where that day's rates name none of the currency, with no day, and for today or later (${asked} asked, ${storedUsed} answered from the stored rates)` + show(off));
}

// ================================================================ C. what was put in, paid in another currency
{
  // by hand, on made-up numbers: an ounce of gold held in dollars, bought on 12 March 2022 for 5 000 zlotys
  const gold = (history, more = {}) => { const w = Start.fresh("en", ["metals"]); w.settings.fx = { USD: 1.1, PLN: 4.3 }; w.fx_history = history;
    w.assets.push(WalletFile.instrument({ id: "g", name: "Gold", ticker: "XAU", category: "metals", bucket: bucketOf(w, "metals"), currency: "USD", opening_quantity: 1, unit: "oz", price: 3789, bought: "2022-03-12", paid: 5000, paid_currency: "PLN", ...more })); return w; };
  const first = (w) => WalletHistory.portfolio(w, "metals", TODAY)[0];
  const day = { "2022-03-12": { USD: 1.2, PLN: 4.0 } };
  const cases = [
    ["the rate of the day (4.0)", gold(day), 1250],
    ["no rate stored: today's (4.3)", gold({}), 1162.79],
    ["the last rate before the day (4.5)", gold({ "2022-03-08": { USD: 1.2, PLN: 4.5 }, "2022-03-18": { USD: 1.17, PLN: 4.6 } }), 1111.11],
    ["none before the day: the first after it (4.6)", gold({ "2023-01-03": { USD: 1.13, PLN: 4.6 } }), 1086.96],
    ["the day's rates name no zloty: today's (4.3)", gold({ "2022-03-12": { USD: 1.2 } }), 1162.79],
    ["paid in euros", gold(day, { paid: 1250, paid_currency: "EUR" }), 1250],
    ["paid in the instrument's own currency (none named): 1 500 dollars at 1.2", gold(day, { paid: 1500, paid_currency: null }), 1250],
    ["no price paid: the price known on the day, in the instrument's currency, whatever currency is named", gold(day, { paid: null, paid_currency: "PLN" }), r2(3789 / 1.2)],
  ];
  const offHand = cases.filter(([, w, want]) => first(w)?.date !== "2022-03-12" || first(w).invested !== want).map(([name, w, want]) => `${name}: ${J(first(w))}, by hand ${want}`);
  say(!offHand.length, `eight purchases of an ounce of gold by hand (made-up numbers): paid 5 000 zlotys on 12 March 2022, it cost 1 250 euros at that day's rate of 4.0, and the stored rate in force or today's where that day's is not there` + show(offHand));

  const off = [];
  let wallets = 0, daysSeen = 0, other = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = randomWallet(i, { afterBought: true });
    // each opening quantity enters on the day it was bought: no transaction before it, and a day for every one with a price paid
    for(const a of w.assets) if(Number(a.opening_quantity) > 0 && !blank(a.paid) && !a.bought) a.bought = pick(DAYS);
    w.transactions = w.transactions.filter(t => { const a = w.assets.find(x => x.id === t.asset_id); return !a.bought || t.date >= a.bought; });
    if(WalletFile.check(w).length) { off.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const over = clone(w);
    for(const a of over.assets) {
      if(a.paid_currency && a.paid_currency !== a.currency && !blank(a.paid)) { other++; a.paid = Number(a.paid) * myRate(w, a.currency, a.bought) / myRate(w, a.paid_currency, a.bought); }
      a.paid_currency = null;
    }
    for(const category of [null, "metals", "equities"]) {
      const got = WalletHistory.portfolio(w, category, TODAY), want = WalletHistory.portfolio(over, category, TODAY);
      wallets++;
      if(got.length !== want.length) { off.push(`wallet ${i}, ${category}: ${got.length} days against ${want.length}`); continue; }
      for(const [k, p] of got.entries()) {
        daysSeen++;
        if(p.date !== want[k].date || Math.abs(p.invested - want[k].invested) > 0.011 || p.value !== want[k].value) { off.push(`wallet ${i}, ${category} on ${p.date}: ${J([p.invested, p.value])}, with the price counted over by me ${J([want[k].invested, want[k].value])}`); break; }
      }
    }
  }
  say(!off.length && other > RUNS / 10, `what was put in counts an opening quantity paid in another currency at the rate of its day: the same wallet with every such price counted over into the instrument's currency by my lookup gives the same days, to the cent (${wallets} histories, ${daysSeen} days, ${other} prices in another currency)` + show(off));
}

// ================================================================ D. the rows of the one table
{
  const off = [];
  let rowsSeen = 0, amounts = 0, soldOut = 0, twoBuckets = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = randomWallet(i);
    const category = pick(["metals", "metals", "equities"]);
    if(rnd() < 0.2) { // an instrument of the category sold out: all of what it held sold today
      const a = w.assets.find(x => x.category === category && Number(x.opening_quantity) > 0);
      if(a) w.transactions.push({ id: `out${i}`, date: TODAY, asset_id: a.id, type: "sell", quantity: Transactions.quantities(w)[a.id], price: 100, currency: null, fee: 0, note: "" });
    }
    if(category === "equities" && rnd() < 0.5) { // a second bucket, which comes first in the wallet: the rows go bucket by bucket
      const second = "Sandbox", own = w.buckets;
      w.buckets = { [second]: { category: "equities", target_pct_in_category: 0 }, ...own };
      for(const a of w.assets) if(a.category === "equities" && rnd() < 0.5) a.bucket = second;
      twoBuckets++;
    }
    if(WalletFile.check(w).length) { off.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const held = Transactions.quantities(w), traded = new Set(w.transactions.map(t => t.asset_id));
    const order = Buckets.of(w, category);
    const mine = w.assets.filter(a => a.category === category).filter(a => { const out = !Number(a.target_in_bucket || 0) && traded.has(a.id) && held[a.id] === 0; if(out) soldOut++; return !out; })
      .map((a, k) => ({ a, k })).sort((x, y) => order.indexOf(x.a.bucket) - order.indexOf(y.a.bucket) || x.k - y.k).map(({ a }) => {
        const units = Number(a.opening_quantity || 0), one = blank(a.paid) || !units ? null : Number(a.paid), currency = a.paid_currency ?? a.currency;
        if(one !== null) amounts++;
        return { id: a.id, name: a.name, bucket: a.bucket, ticker: a.ticker, price_symbol: a.price_symbol, currency: a.currency, unit: a.unit, quantity: held[a.id], fixed: traded.has(a.id), units,
          bought: a.bought ?? null, paid: one === null ? null : r2(units * one), paid_currency: currency, paid_base: one === null ? null : r2(units * one / myRate(w, currency, a.bought)),
          price: Number(a.price || 0), value_base: held[a.id] * Number(a.price || 0) / (a.currency === "EUR" ? 1 : w.settings.fx[a.currency]), alert_price: a.alert_price ?? null, price_updated: a.price_updated ?? null };
      });
    const got = Holdings.rows(w, category);
    rowsSeen += mine.length;
    // the cost and the gain of a row are counted by the suites against a replay of their own: here the row's other fields, and the gain as the worth less the cost
    const bare = ({ cost_base, cost_known, gain_base, ...rest }) => rest;
    const same = got.length === mine.length && got.every((r, k) => C({ ...bare(r), value_base: 0 }) === C({ ...mine[k], value_base: 0 }) && Math.abs(r.value_base - mine[k].value_base) < 1e-9 && Math.abs(r.gain_base - (r.value_base - r.cost_base)) < 1e-9);
    if(!same) off.push(`wallet ${i}, ${category}: ${C(got).slice(0, 300)} against my ${C(mine).slice(0, 300)}`);
  }
  say(!off.length && amounts > RUNS / 4 && soldOut > 0 && twoBuckets > 0, `Holdings.rows says what I count: the instruments of the category which are not sold out, bucket by bucket; what each holds and its opening quantity; the amount paid for it (the units at the file's price, to the cent), its currency (the instrument's own where none is named) and the amount in euros at the rate of the day bought (${rowsSeen} rows, ${amounts} with an amount; ${soldOut} sold out left out, ${twoBuckets} wallets with two buckets)` + show(off));
}

// ================================================================ E. the save of the one table
{
  const off = { save: [], kept: [], same: [], text: [] };
  const tally = {};
  let forms = 0, saved = 0, untouched = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = randomWallet(i);
    const category = pick(["metals", "metals", "equities"]);
    if(WalletFile.check(w).length) { off.save.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const shown = Holdings.rows(w, category);
    const asForm = (r) => ({ id: r.id, name: r.name, bucket: r.bucket, ticker: r.ticker, price_symbol: r.price_symbol, currency: r.currency, unit: r.unit, price: r.price, alert_price: r.alert_price, units: r.units, bought: r.bought, paid: r.paid, paid_currency: r.paid_currency });
    // an untouched table saved changes nothing
    const text = WalletFile.serialize(w);
    const calm = refused(() => Holdings.save(w, category, shown.map(asForm), TODAY));
    untouched++;
    if(calm.error || WalletFile.serialize(w) !== text) { const was = JSON.parse(text).assets, k = w.assets.findIndex((x, n) => J(x) !== J(was[n]));
      off.same.push(`wallet ${i}, ${category}: the table saved as it was shown ${calm.error ? "is refused with " + calm.error.key : "changes the wallet: " + J(was[k]) + " became " + J(w.assets[k])}`); }
    if(!shown.length) continue;
    // one row changed at random, by my own reading saved or refused
    const typed = shown.map(asForm), k = upTo(typed.length), r = typed[k], a = w.assets.find(x => x.id === r.id);
    const traded = w.transactions.some(t => t.asset_id === a.id);
    const what = pick(["units", "units", "amount", "amount", "amount", "currency", "currency", "day", "day", "instrument", "instrument", "delete", "another's row", "several"]);
    const change = (kind) => {
      if(kind === "units") r.units = pick([0, 3, "7.5", "", -1, "x"]);
      if(kind === "amount") r.paid = pick(["", null, 0, 5000.5, "1234.56", 2468.1, -5, "abc"]);
      if(kind === "currency") { const v = pick(["", null, "PLN", "GBP", "EUR", "USD", "XYZ", "pln", undefined]); if(v === undefined) delete r.paid_currency; else r.paid_currency = v; }
      if(kind === "day") r.bought = pick(["", null, "2021-08-10", plusDays(TODAY, -1), TODAY, plusDays(TODAY, 1), "2025-02-30", "soon"]);
      if(kind === "instrument") Object.assign(r, pick([{ name: "" }, { name: "Renamed" }, { price: -1 }, { price: 55.5 }, { currency: "PLN" }, { currency: "XYZ" }, { alert_price: 4000 }, { ticker: "XAG" }, { unit: "g" }]));
    };
    if(what === "delete") r.delete = true;
    else if(what === "another's row") r.id = pick([w.assets.find(x => x.category !== category)?.id ?? "nobody", "nobody"]);
    else if(what === "several") for(const kind of ["units", "amount", "currency", "day"]) { if(rnd() < 0.7) change(kind); }
    else change(what);
    // ---- my reading
    let fault = null;
    const num = (v) => (blank(v) ? null : (typeof v === "number" || /^-?[0-9]+(\.[0-9]+)?$/.test(String(v))) ? Number(v) : NaN);
    const instrumentRows = typed.map(x => x.delete ? { id: x.id, delete: true } : { id: x.id, name: x.name, bucket: x.bucket, ticker: x.ticker, price_symbol: x.price_symbol, currency: x.currency, unit: x.unit, price: x.price, alert_price: x.alert_price });
    const want = clone(w);
    let wantOut = null;
    if(!w.assets.some(x => x.id === r.id && x.category === category)) fault = "a row which is no instrument of the category";
    else if(!r.delete) {
      const units = traded ? null : num(r.units), amount = num(r.paid), heldUnits = traded ? Number(a.opening_quantity || 0) : (units ?? 0);
      const day = blank(r.bought) ? null : (/^\d{4}-\d{2}-\d{2}$/.test(r.bought) && new Date(ms(r.bought)).toISOString().slice(0, 10) === r.bought ? r.bought : NaN);
      if(units !== null && !(units >= 0)) fault = "units";
      else if(amount !== null && !(amount >= 0)) fault = "amount";
      else if(amount !== null && !(heldUnits > 0)) fault = "an amount for no units";
      else if(r.paid_currency !== undefined && !blank(r.paid_currency) && !CURRENCIES.includes(r.paid_currency)) fault = "currency";
      else if(day !== null && (Number.isNaN(day) || day > TODAY)) fault = "day";
    }
    if(!fault) { const ins = refused(() => Instruments.save(want, clone(instrumentRows), TODAY)); if(ins.error) fault = "the instruments' part"; else wantOut = ins.value; }
    if(!fault) {
      for(const x of typed) {
        if(x.delete) continue;
        const b = want.assets.find(y => y.id === x.id), fixed = w.transactions.some(t => t.asset_id === x.id);
        if(!fixed) b.opening_quantity = num(x.units) ?? 0;
        b.bought = blank(x.bought) ? null : x.bought;
        const amount = num(x.paid), units = Number(b.opening_quantity || 0);
        if(x.paid_currency !== undefined) { const chosen = blank(x.paid_currency) ? b.currency : x.paid_currency; b.paid_currency = chosen === b.currency ? null : chosen; }
        if(!(units > 0)) continue; // the file's price paid stays where there is nothing it is of
        if(amount === null) b.paid = null;
        else if(blank(b.paid) || r2(units * Number(b.paid)) !== r2(amount)) b.paid = amount / units;
      }
    }
    // ---- the tree
    const before = WalletFile.serialize(w);
    const got = refused(() => Holdings.save(w, category, clone(typed), TODAY));
    forms++;
    bump(tally, `${what}: ${got.error ? "refused" : "saved"}`);
    if(!!got.error !== !!fault) { off.save.push(`wallet ${i}, ${category}, ${what} ${J(r).slice(0, 220)}: ${got.error ? "refused with " + got.error.key : "saved"}, by my reading ${fault ? "refused (" + fault + ")" : "saved"}`); continue; }
    if(got.error) {
      if(!whole(got.error)) off.text.push(`${got.error.key} ${J(got.error.vars)} has no whole text in every language`);
      if(WalletFile.serialize(w) !== before) off.kept.push(`wallet ${i}: refused with ${got.error.key}, yet the wallet changed`);
      continue;
    }
    saved++;
    if(WalletFile.serialize(w) !== WalletFile.serialize(want) || C(got.value) !== C(wantOut)) off.save.push(`wallet ${i}, ${category}, ${what} ${J(r).slice(0, 200)}: the wallet after the save is not my reading's: ${J(w.assets.find(x => x.id === r.id) ?? null).slice(0, 260)} against ${J(want.assets.find(x => x.id === r.id) ?? null).slice(0, 260)}`);
    else if(WalletFile.check(w).length) off.save.push(`wallet ${i}: after the save the wallet would not open: ${WalletFile.check(w)[0]}`);
    else {
      // what the table then shows is what was typed: the amount to the cent, in the currency chosen
      const again = Holdings.rows(w, category).find(x => x.id === r.id);
      if(again && !r.delete && !blank(r.paid) && (again.paid !== r2(Number(r.paid)) || (r.paid_currency !== undefined && again.paid_currency !== (blank(r.paid_currency) ? again.currency : r.paid_currency)))) off.save.push(`wallet ${i}: typed ${J([r.paid, r.paid_currency])}, the table then shows ${J([again.paid, again.paid_currency])}`);
    }
  }
  list(tally);
  const kinds = Object.fromEntries(Object.entries(tally).map(([k, c]) => [k.split(":")[0], 0]));
  for(const [k, c] of Object.entries(tally)) kinds[k.split(":")[0]] += c;
  const lackForms = thin(kinds, ["units", "amount", "currency", "day", "instrument", "delete", "another's row", "several"], Math.max(1, Math.floor(RUNS / 100)));
  say(!off.same.length && untouched > 0, `a table saved as it was shown changes nothing of the wallet, to the letter: no price of a unit is written again from its rounded amount (${untouched} tables)` + show(off.same));
  say(!off.save.length && !lackForms.length && saved > forms / 5 && forms - saved > forms / 5, `Holdings.save takes what I take and leaves my wallet: the instruments' part as the instruments' table saves it, the opening quantity of what has no transactions, the day, and the amount as the price of a unit in the currency chosen (none named for the instrument's own, none with no amount); what it then shows is what was typed (${forms} forms: ${saved} saved, ${forms - saved} refused${lackForms.length ? "; TOO FEW: " + lackForms.join(", ") : ""})` + show(off.save));
  say(!off.kept.length && !off.text.length, `a refusal leaves the wallet as it was and has its text in every language` + show([...off.kept, ...off.text]));
}

// ================================================================ G. a row's euros are the history's
{
  const off = [];
  let seen = 0;
  for(let i = 0; i < RUNS; i++) {
    const w = freshWallet();
    const a = randomAsset(w, `g${i}`, "metals", { opening_quantity: pick([1, 2.5, 10]), bought: pick(DAYS.filter(d => d < TODAY)), paid: pick([12.34, 1900.125, 500.5]), paid_currency: pick([null, ...CURRENCIES]) });
    w.assets = [a];
    w.transactions = [];
    const row = Holdings.rows(w, "metals")[0], first = WalletHistory.portfolio(w, "metals", TODAY)[0];
    seen++;
    if(!first || first.date !== a.bought || Math.abs(first.invested - row.paid_base) > 0.011) off.push(`wallet ${i}: the row says ${row.paid_base} euros, the history ${J(first)}`);
  }
  say(!off.length && seen > 0, `the euros a row shows for an amount are what the history of what was put in counts on the day the quantity enters (${seen} instruments)` + show(off));
}

// ================================================================ F. the instrument's own currency named as that of its purchase
{
  // a file may name it (the app writes none): every count is the same as with none named, to the letter
  const off = [];
  let wallets = 0, compared = 0, named = 0;
  const bare = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === "paid_currency" ? undefined : x))); // the field itself is what differs
  for(let i = 0; i < Math.ceil(RUNS / 2); i++) {
    const w = randomWallet(i, { paidIn: false });
    if(WalletFile.check(w).length) { off.push(`wallet ${i} would not open: ${WalletFile.check(w)[0]}`); continue; }
    const same = clone(w);
    for(const a of same.assets) if(a.category !== "bonds" && rnd() < 0.8) { a.paid_currency = a.currency; named++; }
    if(WalletFile.check(same).length) { off.push(`wallet ${i}: with the own currency named the wallet would not open: ${WalletFile.check(same)[0]}`); continue; }
    wallets++;
    const pairs = [
      ["positions", () => [Valuation.positions(w, TODAY), Valuation.positions(same, TODAY)]],
      ["summary", () => [Valuation.summary(w, TODAY), Valuation.summary(same, TODAY)]],
      ["what was put in, all", () => [WalletHistory.portfolio(w, null, TODAY), WalletHistory.portfolio(same, null, TODAY)]],
      ["what was put in, metals", () => [WalletHistory.portfolio(w, "metals", TODAY), WalletHistory.portfolio(same, "metals", TODAY)]],
      ["what was put in, equities", () => [WalletHistory.portfolio(w, "equities", TODAY), WalletHistory.portfolio(same, "equities", TODAY)]],
      ["the rows of the metals' table", () => [Holdings.rows(w, "metals"), Holdings.rows(same, "metals")]],
      ["the rows of the equities' table", () => [Holdings.rows(w, "equities"), Holdings.rows(same, "equities")]],
    ];
    for(const [name, both] of pairs) {
      const [none, own] = both();
      compared++;
      if(C(bare(none)) !== C(bare(own))) off.push(`wallet ${i}: ${name} differ: ${C(bare(none)).slice(0, 200)} against ${C(bare(own)).slice(0, 200)}`);
    }
  }
  say(!off.length && wallets > 0 && named > RUNS / 4, `naming the instrument's own currency as that of its purchase changes nothing counted, to the letter: positions, sums, what was put in against the worth, the rows of the tables (${wallets} wallets, ${compared} comparisons, ${named} instruments named)` + show(off));
}

done();
