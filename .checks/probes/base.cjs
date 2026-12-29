// .checks/probes/base.cjs
//
// Random wallets counted in the euro and the same wallets counted in the dollar or the zloty: every amount typed in the base
// currency is the euro one times the rate of the new base, every amount in a currency of its own is the same, so that what the
// wallet is worth, how it divides, what a plan buys and what the hints say must come out the euro wallet's times that rate, and
// the wallet in the new base must also equal a second count of mine (the rates and the sums done again here, not by the logic).
// Besides: the amounts written in each language and currency, the rate of a day as the cross rate, the conversions, and the
// change of the base currency (`Start.base`) which only a wallet holding nothing allows, whatever it holds.
// usage: node .checks/probes/base.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const P = require("../probe.cjs").start({ runs: 600, seed: 343434 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
/** The tally of the cases met, a line each. */
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const cents = (x) => Math.round(x * 100) / 100;
const four = (x) => Math.round(x * 10000) / 10000;
/** Whether two numbers are the same but for the last digits (relative), or by a stated amount (absolute). */
const near = (a, b, rel = 1e-9, abs = 1e-9) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= abs + rel * Math.max(Math.abs(a), Math.abs(b));

const DAY = "2026-06-15"; // the day of every count: no run of this probe depends on the day it is run
const CUR = ["EUR", "USD", "PLN"], LANGS = ["en", "pl", "pt"], KNOWN = ["equities", "metals", "bonds"];
const TYPED = ["emergency_target", "monthly_expenses", "net_income", "min_prepayment"]; // the settings in the base currency

// ---------------------------------------------------------------- a wallet as plain data, and the wallet of it in a base

/** A wallet's content in the euro: the categories, buckets, instruments (each in a currency of its own), accounts, a home and a loan. */
function shape() {
  const s = { lang: pick(LANGS), base: pick(["USD", "PLN"]), fx: { USD: four(0.5 + rnd() * 1.5), PLN: four(2 + rnd() * 5) },
    categories: {}, buckets: {}, assets: [], transactions: [], cash: [] };
  const chosen = KNOWN.filter(() => rnd() < 0.7);
  if(!chosen.length) chosen.push(pick(KNOWN));
  for(const c of chosen) {
    s.categories[c] = { target_pct: 1 + upTo(100), buy: rnd() < 0.65 };
    const buckets = pick([0, 1, 1, 2]);
    for(let i = 0; i < buckets; i++) {
      const name = `${c}-${i}`, aimed = rnd() < 0.8;
      s.buckets[name] = { category: c, ...(buckets === 2 ? { target_pct_in_category: i ? 40 : 60 } : rnd() < 0.5 ? { target_pct_in_category: 100 } : {}),
        ...(rnd() < 0.2 ? { max_pct_in_category: 20 + upTo(70) } : {}) };
      for(let j = pick([0, 1, 2, 3]); j > 0; j--) {
        const id = `a${s.assets.length}`;
        s.assets.push({ id, name: `Instrument ${id}`, category: c, bucket: name, currency: pick(CUR), opening_quantity: pick([0, 1, 2.5, 10, 37]),
          price: cents(1 + rnd() * 400), price_updated: pick([DAY, "2026-01-01"]), ...(aimed ? { target_in_bucket: 1 + upTo(100) } : {}) });
      }
    }
  }
  for(const a of s.assets) {
    if(rnd() < 0.4) s.transactions.push({ id: `${a.id}-b`, date: "2026-03-01", asset_id: a.id, type: "buy", quantity: 1 + upTo(5), price: cents(1 + rnd() * 100), currency: null, fee: cents(rnd() * 10), note: "" });
    if(rnd() < 0.2) s.transactions.push({ id: `${a.id}-s`, date: "2026-04-01", asset_id: a.id, type: "sell", quantity: 1, price: cents(1 + rnd() * 100), currency: null, fee: cents(rnd() * 10), note: "" });
  }
  for(let i = pick([0, 1, 2, 3, 4]), roles = ["emergency", "prepay", "home", "other"]; i > 0; i--) {
    s.cash.push({ id: `c${i}`, name: `Account ${i}`, role: rnd() < 0.5 ? roles[i % 4] : pick(roles), currency: pick(CUR), amount: cents(rnd() * 4000) });
  }
  s.settings = { emergency_target: cents(rnd() * 6000), monthly_expenses: cents(rnd() * 3000), net_income: cents(500 + rnd() * 6000),
    min_prepayment: cents(rnd() * 3000), prepay_share_pct: pick([0, 20, 30, 50]), drift_alert_pp: pick([1, 2, 5]), stale_days: 14 };
  const kind = pick(["none", "deposit", "owned", "owned"]);
  s.house = kind === "none" ? { purchase_price: 0, value: 0, deposit_paid: 0, deed_date: null }
    : { purchase_price: cents(100000 + rnd() * 400000), value: cents(100000 + rnd() * 400000), deposit_paid: cents(1000 + rnd() * 50000), deed_date: kind === "owned" ? "2025-01-10" : null };
  s.loan = rnd() < 0.6 ? { amount: cents(50000 + rnd() * 300000), rate_pct: pick([0.5, 3.5, 5.25]), term_months: 240 + upTo(181) } : null;
  s.kind = kind;
  // the rates stored for past days, for the cross rate of a day: some days lack a currency
  s.history = {};
  for(const day of ["2026-01-10", "2026-02-10", "2026-03-10"].filter(() => rnd() < 0.7)) {
    s.history[day] = {};
    for(const c of ["USD", "PLN"]) if(rnd() < 0.8) s.history[day][c] = four(s.fx[c] * (0.8 + rnd() * 0.4));
  }
  return s;
}

/** The units of a currency for 1 euro. */
const per = (s, c) => c === "EUR" ? 1 : s.fx[c];

/** The wallet of that content counted in `base`: what is typed in the base currency times the rate of the base, the rest as it is. */
function wallet(s, base) {
  const k = base === "EUR" ? 1 : s.fx[base], loan = s.loan;
  const settings = { language: s.lang, base_currency: base, fx: { ...s.fx }, ...Object.fromEntries(Object.entries(s.settings).map(([key, v]) => [key, TYPED.includes(key) ? v * k : v])) };
  return core.WalletFile.normalize(clone({ version: core.WalletFile.FORMAT, settings, categories: s.categories, buckets: s.buckets, assets: s.assets,
    transactions: s.transactions.map(t => ({ ...t, fee: t.fee * k })), cash: s.cash, fx_history: s.history,
    house: { ...s.house, purchase_price: s.house.purchase_price * k, value: s.house.value * k, deposit_paid: s.house.deposit_paid * k },
    mortgage: loan ? { amount: loan.amount * k, rate_pct: loan.rate_pct, term_months: loan.term_months, first_payment_date: "2099-03-01", prepayment_fee_pct: 1,
      default_mode: "reduce_term", events: [], bank_payment: null } : undefined }));
}

// ---------------------------------------------------------------- my own count of what a wallet is worth in a base

/** Worth in `base` of an amount in `currency`, by my own rates. */
const worth = (s, base, amount, currency) => amount * (per(s, base) / per(s, currency));

/** What the content is worth in `base`: investments, cash by role and in all, the home's equity, net worth, the emergency fund. */
function counted(s, base) {
  const held = Object.fromEntries(s.assets.map(a => [a.id, a.opening_quantity]));
  for(const t of s.transactions) held[t.asset_id] += t.type === "buy" ? t.quantity : -t.quantity;
  const k = base === "EUR" ? 1 : s.fx[base];
  const investments = s.assets.reduce((sum, a) => sum + held[a.id] * worth(s, base, a.price, a.currency), 0);
  const cash = s.cash.reduce((sum, c) => sum + worth(s, base, c.amount, c.currency), 0);
  const emergency = s.cash.filter(c => c.role === "emergency").reduce((sum, c) => sum + worth(s, base, c.amount, c.currency), 0);
  const prepay = s.cash.filter(c => c.role === "prepay").reduce((sum, c) => sum + worth(s, base, c.amount, c.currency), 0);
  const equity = s.kind === "owned" ? (s.house.value || s.house.purchase_price) * k - (s.loan ? s.loan.amount * k : 0) : s.house.deposit_paid * k;
  return { investments, cash, emergency, prepay, equity, net_worth: investments + cash + equity };
}

// ---------------------------------------------------------------- the sections

const seen = {};
const off = { worth: [], second: [], share: [], plan: [], count: [], hints: [], text: [], rates: [], held: [], valid: [] };
const NEED = ["USD wallet", "PLN wallet", "an instrument in the base currency", "an account in the base currency", "a home owned", "a home with a deposit only",
  "a loan", "a plan with a fund line", "a plan with a prepayment line", "a plan with purchases", "a plan with an unassigned line", "a plan which skips an instrument",
  "a warning among the hints", "the rate of a day stored", "the rate of a day before the stored ones", "the rate of a day after the stored ones", "a rate missing on the day found", "the hint of the purchases with no rate", "the hint of the rates differs from the euro wallet's"];

const { Valuation, Plan, Advice, Rates, Texts, Start, Rules } = core;
const FIGURES = ["investments", "cash_total", "net_worth"];

/** The summary of the wallet against the euro one times `k`, and against my own count. */
function compareWorth(s, E, W, base, k, tag) {
  const sE = Valuation.summary(E, DAY), sW = Valuation.summary(W, DAY), mine = counted(s, base);
  const slack = s.loan && s.kind === "owned" ? 0.02 : 1e-9; // the loan's balance is worked out to the cent
  for(const f of FIGURES) if(!near(sW[f], sE[f] * k, 1e-9, f === "net_worth" ? slack : 1e-9)) off.worth.push(`${tag} ${f}: ${sW[f]} against ${sE[f]} x ${k}`);
  if(!near(sW.house.equity, sE.house.equity * k, 1e-9, slack)) off.worth.push(`${tag} home equity: ${sW.house.equity} against ${sE.house.equity} x ${k}`);
  for(const c of Object.keys(sE.categories)) if(!near(sW.categories[c], sE.categories[c] * k)) off.worth.push(`${tag} category ${c}`);
  for(const [i, p] of sE.positions.entries()) {
    if(!near(sW.positions[i].value_base, p.value_base * k) || !near(sW.positions[i].unit_base, p.unit_base * k)) off.worth.push(`${tag} instrument ${p.id}: ${sW.positions[i].value_base} against ${p.value_base} x ${k}`);
  }
  if(!near(sW.cash.emergency, mine.emergency) || !near(sW.cash.prepay, mine.prepay)) off.second.push(`${tag} the funds: ${sW.cash.emergency}, ${sW.cash.prepay} against ${mine.emergency}, ${mine.prepay}`);
  if(!near(sW.investments, mine.investments) || !near(sW.cash_total, mine.cash)) off.second.push(`${tag} investments ${sW.investments} / cash ${sW.cash_total} against ${mine.investments} / ${mine.cash}`);
  if(!near(sW.net_worth, mine.net_worth, 1e-9, slack)) off.second.push(`${tag} net worth ${sW.net_worth} against ${mine.net_worth}`);
  // the shares do not depend on the unit
  const aE = Valuation.planRows(E), aW = Valuation.planRows(W);
  for(const [i, row] of aE.entries()) if(aW[i].id !== row.id || !near(aW[i].share, row.share, 1e-9, 1e-9) || !near(aW[i].target, row.target) || !near(aW[i].value, row.value * k)) off.share.push(`${tag} ${row.id}`);
  for(const b of Object.keys(E.buckets)) {
    const bE = Valuation.bucketShares(E, E.buckets[b].category), bW = Valuation.bucketShares(W, W.buckets[b].category);
    bE.rows.forEach((row, i) => { if(!near(bW.rows[i].share, row.share, 1e-9, 1e-9) || !near(bW.rows[i].value, row.value * k)) off.share.push(`${tag} bucket ${row.bucket}`); });
  }
  if(s.assets.some(a => a.currency === base)) bump(seen, "an instrument in the base currency");
  if(s.cash.some(c => c.currency === base)) bump(seen, "an account in the base currency");
  bump(seen, s.kind === "owned" ? "a home owned" : s.kind === "deposit" ? "a home with a deposit only" : "no home");
  if(s.loan) bump(seen, "a loan");
}

/** A plan of an amount of the euro against the plan of that amount times `k` in the base, and my count of its lines of cash. */
function comparePlan(s, E, W, base, k, tag) {
  const amount = rnd() < 0.08 ? 0 : cents(1 + rnd() * 6000), fill = rnd() < 0.8, share = pick([null, null, 0, 25, 60]);
  const pE = Plan.contribution(E, amount, fill, share), pW = Plan.contribution(W, amount * k, fill, share);
  const grey = [...pE.lines, ...pW.lines].some(l => { const b = Math.abs(l.base); return b > 0.0003 && b < 0.05 * Math.max(1, k); }); // a line near the half cent the plan drops is cut at another place
  if(grey) { bump(seen, "a plan with a line near the half cent, not compared"); return; }
  const same = pE.lines.length === pW.lines.length && pE.lines.every((l, i) => { const w = pW.lines[i];
    return l.kind === w.kind && l.asset_id === w.asset_id && l.account_id === w.account_id && l.bucket === w.bucket && l.label === w.label
      && near(w.base, l.base * k, 1e-9, 1e-9) && (l.units === undefined ? w.units === undefined : near(w.units, l.units)) && (l.price === undefined || near(w.price, l.price)); });
  if(!same || pE.notes.length !== pW.notes.length || !near(pW.amount, amount * k)) off.plan.push(`${tag} amount ${amount} fill ${fill} share ${share}: ${pE.lines.length} lines against ${pW.lines.length}`);
  for(const key of ["before_pct", "after_pct"]) for(const c of Object.keys(pE[key])) if(!near(pW[key][c], pE[key][c], 1e-9, 1e-9)) off.plan.push(`${tag} ${key} ${c}`);
  // the lines of cash by my count: the fund up to its target, then a share of the rest to the pot of the loan
  const mine = counted(s, base), target = s.settings.emergency_target * (base === "EUR" ? 1 : s.fx[base]), want = [];
  let left = amount * k, fund = false, pot = false;
  if(fill) { const e = Math.min(Math.max(0, target - mine.emergency), left); if(e > 0.005) { want.push(e); left -= e; fund = true; } }
  const pct = share ?? s.settings.prepay_share_pct;
  if(left > 0.005 && pct > 0 && s.loan) { want.push(left * pct / 100); pot = true; }
  const got = pW.lines.filter(l => l.kind === "cash").map(l => l.base);
  if(got.length !== want.length || got.some((b, i) => !near(b, want[i], 1e-9, 1e-9))) off.count.push(`${tag} the lines of cash ${got} against my ${want}`);
  const total = pW.lines.reduce((sum, l) => sum + l.base, 0);
  if(!(total <= amount * k * (1 + 1e-9) + 1e-9)) off.count.push(`${tag} the lines add up to ${total} of ${amount * k}`);
  if(fund) bump(seen, "a plan with a fund line");
  if(pot) bump(seen, "a plan with a prepayment line");
  if(pW.lines.some(l => l.kind === "buy")) bump(seen, "a plan with purchases");
  if(pW.lines.some(l => l.kind === "unassigned")) bump(seen, "a plan with an unassigned line");
  if(pW.lines.some(l => l.kind === "skip")) bump(seen, "a plan which skips an instrument");
  const category = Object.keys(E.categories)[0];
  const aE = Plan.purchases(E, category, amount), aW = Plan.purchases(W, category, amount * k);
  if(aE.lines.length !== aW.lines.length || !aE.lines.every((l, i) => aW.lines[i].kind === l.kind && aW.lines[i].asset_id === l.asset_id && near(aW.lines[i].base, l.base * k, 1e-9, 1e-9))) {
    if(!aE.lines.some(l => Math.abs(l.base) > 0.0003 && Math.abs(l.base) < 0.05 * Math.max(1, k))) off.plan.push(`${tag} the purchases of ${category} for ${amount}`);
  }
}

const NOT_THE_BASE = (base) => new RegExp(`€|\\bEUR\\b|\\beuros?\\b|${base === "USD" ? "zł|\\bPLN\\b" : "\\$|\\bUSD\\b"}`, "i");
/** The text of a hint with the numbers and the signs of money taken out, to be told from another wallet's only by its words. */
const words = (t) => t.replace(/[\d.,\s  €$-]|zł|\bUSD\b|\bPLN\b|\bEUR\b/g, "");

/**
 * The hints of the wallet against those of the euro wallet, in the same order and words, with no mention of another currency. The
 * hint of the purchases with no rate near their day is the one which differs by design (the cross rate needs the rate of the base
 * too, so a purchase in the euro in a wallet in dollars lacks one), so it is held to my own count of those purchases.
 */
function compareHints(s, E, W, base, tag) {
  const all = (d) => Advice.recommendations(d, DAY), isRates = (d) => (h) => h.text === Texts.tr(d, "rec_rates_x");
  const hE = all(E).filter(h => !isRates(E)(h)), hW = all(W).filter(h => !isRates(W)(h));
  for(const [d, currency] of [[E, "EUR"], [W, base]]) {
    const lacking = s.transactions.filter(t => t.type === "buy" && s.assets.find(a => a.id === t.asset_id).currency !== currency).length;
    const told = all(d).filter(isRates(d));
    if(told.length !== (lacking ? 1 : 0) || (lacking && !told[0].title.includes(String(lacking)))) off.hints.push(`${tag}: ${lacking} purchases lack a rate in ${currency}, the hints say ${told.map(h => h.title)}`);
  }
  const mine = counted(s, base);
  if(hE.length !== hW.length || hE.some((h, i) => h.level !== hW[i].level || words(h.title) !== words(hW[i].title) || words(h.text) !== words(hW[i].text))) {
    off.hints.push(`${tag}: ${hE.map(h => h.level).join(",")} against ${hW.map(h => h.level).join(",")}`);
  }
  const foreign = hW.filter(h => NOT_THE_BASE(base).test(h.title + " " + h.text));
  if(foreign.length) off.hints.push(`${tag}: ${foreign[0].title} / ${foreign[0].text}`.slice(0, 200));
  // the fund's own hint says what the fund holds (in its title while it is short of the target, in its text once it is full), written in the base
  const have = expected(s.lang, mine.emergency, 0, base), target = expected(s.lang, s.settings.emergency_target * (base === "EUR" ? 1 : s.fx[base]), 0, base);
  const fundHint = hW.find(h => (h.title + " " + h.text).includes(have));
  if(!fundHint) off.hints.push(`${tag}: no hint says ${have} for the fund`);
  else if(mine.emergency < s.settings.emergency_target * (base === "EUR" ? 1 : s.fx[base]) && !fundHint.title.includes(target)) off.hints.push(`${tag}: the hint of the fund does not say the target ${target}: ${fundHint.title}`);
  if(hW.some(h => h.level === "warn")) bump(seen, "a warning among the hints");
  if(all(W).some(isRates(W))) bump(seen, "the hint of the purchases with no rate");
  if(all(W).some(isRates(W)) !== all(E).some(isRates(E))) bump(seen, "the hint of the rates differs from the euro wallet's");
}

// ---------------------------------------------------------------- the amounts written

const SIGN = { EUR: { en: "€", pl: "€", pt: "€" }, USD: { en: "$", pl: "USD", pt: "USD" }, PLN: { en: "zł", pl: "zł", pt: "zł" } };
const FRONT = { EUR: ["en"], USD: ["en"], PLN: [] };
/** An amount as the language writes it in a currency, by the table of signs here: the sign before the number in English for the euro and the dollar, else after it. */
function expected(lang, x, dec, base) {
  const n = core.I18N.number(lang, Math.abs(x), dec), minus = x < 0 && Number(Math.abs(x).toFixed(dec)) !== 0 ? "-" : "";
  return FRONT[base].includes(lang) ? `${minus}${SIGN[base][lang]}${n}` : `${minus}${n} ${SIGN[base][lang]}`;
}

/** The amount in each language and base, by the wallet (`Texts.money`, `Texts.amount`, `I18N.money`) and by the table. */
function compareTexts() {
  for(const lang of LANGS) for(const base of CUR) {
    const d = { settings: { language: lang, base_currency: base } };
    const x = pick([0, 0.004, 5, 1234.5, -7.25, 1234567.891, cents(rnd() * 100000) * (rnd() < 0.2 ? -1 : 1)]), dec = pick([0, 1, 2]);
    const money = Texts.money(d, x, dec), tag = `${lang} ${base} ${x}`;
    if(money !== expected(lang, x, dec, base) || core.I18N.money(lang, x, dec, base) !== money) off.text.push(`${tag}: ${JSON.stringify(money)} against ${JSON.stringify(expected(lang, x, dec, base))}`);
    for(const other of CUR.filter(c => c !== base)) if(money.includes(SIGN[other][lang])) off.text.push(`${tag}: ${money} has the sign of ${other}`);
    for(const c of CUR.filter(c => c !== base)) {
      const other = Texts.amount(d, x, c, dec);
      if(other !== `${core.I18N.number(lang, x, dec)} ${c}`) off.text.push(`${tag}: ${c} written ${JSON.stringify(other)}`);
    }
    if(Texts.amount(d, x, base, dec) !== money) off.text.push(`${tag}: the base currency in an account is written otherwise than as money`);
  }
  bump(seen, "an amount written");
}

// ---------------------------------------------------------------- the rates

/** The rate of a day as the cross rate and the conversions, against the rates and days here. */
function compareRates(s, W, base) {
  const day = pick([null, "2025-12-01", "2026-01-10", "2026-02-10", "2026-02-20", "2026-03-10", "2026-04-01", DAY, "2027-01-01"]);
  const stored = Object.keys(s.history).sort(), today = DAY;
  const perEuro = (c) => {
    if(c === "EUR") return 1;
    if(day && day < today && stored.length) {
      const key = stored.filter(d => d <= day).pop() ?? stored[0];
      if(s.history[key][c]) return s.history[key][c];
      bump(seen, "a rate missing on the day found");
    }
    return s.fx[c];
  };
  for(const c of CUR) {
    const want = c === base ? 1 : perEuro(c) / perEuro(base), got = Rates.on(W, c, day, today);
    if(!near(got, want)) off.rates.push(`${c} on ${day}: ${got} against ${want}`);
    if(c === base && got !== 1) off.rates.push(`the base currency on ${day} is ${got}, not 1`);
    const a = pick([0, 1, 12.5, 999.99, 250000]), inBase = Rates.toBase(W, a, c);
    if(!near(inBase, worth(s, base, a, c))) off.rates.push(`${a} ${c} in ${base}: ${inBase} against ${worth(s, base, a, c)}`);
    if(c === base && inBase !== a) off.rates.push(`${a} ${base} in ${base} is ${inBase}`);
    if(!near(Rates.fromBase(W, inBase, c), a)) off.rates.push(`${a} ${c} through ${base} and back: ${Rates.fromBase(W, inBase, c)}`);
  }
  if(day && stored.includes(day) && day < today) bump(seen, "the rate of a day stored");
  if(day && stored.length && day < stored[0]) bump(seen, "the rate of a day before the stored ones");
  if(day && stored.length && day > stored.at(-1) && day < today) bump(seen, "the rate of a day after the stored ones");
}

// ---------------------------------------------------------------- the base currency changed

/** What a wallet holding something may not change the base currency for, one thing each. */
const HOLDING = [
  ["an instrument", (d) => d.assets.push({ id: "x", name: "X", category: "equities", bucket: "equities", currency: "EUR", opening_quantity: 0, price: 0 })],
  ["an account", (d) => d.cash.push({ id: "x", name: "X", role: "other", currency: "EUR", amount: 0 })],
  ["a transaction", (d) => d.transactions.push({ id: "x", date: "2026-01-01", asset_id: "x", type: "buy", quantity: 1, price: 1 })],
  ["an emergency target", (d) => { d.settings.emergency_target = 5; }],
  ["monthly expenses", (d) => { d.settings.monthly_expenses = 5; }],
  ["a net income", (d) => { d.settings.net_income = 5; }],
  ["the price of a home", (d) => { d.house.purchase_price = 5; }],
  ["the value of a home", (d) => { d.house.value = 5; }],
  ["a deposit", (d) => { d.house.deposit_paid = 5; }],
  ["the amount of a loan", (d) => { d.mortgage.amount = 5; }],
  ["the payment of the contract", (d) => { d.mortgage.bank_payment = 5; }],
  ["an event of a loan", (d) => { d.mortgage.events.push({ id: "x", type: "payment", date: "2026-01-01" }); }],
];

/** The change of the base currency of a wallet begun in the page: only while nothing is in it, whatever the currency, and then a rate for it. */
function compareStart() {
  const from = pick(CUR), to = pick(CUR.filter(c => c !== from)), lang = pick(LANGS), cats = KNOWN.filter(() => rnd() < 0.6);
  const d = Start.fresh(lang, cats, from);
  if(d.settings.base_currency !== from || Rates.base(d) !== from || (from !== "EUR" && !(d.settings.fx[from] > 0)) || core.WalletFile.check(d).length) off.held.push(`a wallet begun in ${from}: ${d.settings.base_currency}, ${core.WalletFile.check(d)}`);
  const before = JSON.stringify(d);
  for(const bad of [null, undefined, 5, "GBP", "eur", "", ["USD"]]) {
    let key = null;
    try { Start.base(d, bad); } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; key = e.key; }
    if(key !== "err_value_choice" || JSON.stringify(d) !== before) off.held.push(`${JSON.stringify(bad)} as the base currency: ${key}`);
  }
  if(Start.base(d, from) !== false || JSON.stringify(d) !== before) off.held.push(`the same currency ${from} changed something`);
  const [name, hold] = pick(HOLDING);
  const held = clone(d);
  hold(held);
  const snapshot = JSON.stringify(held);
  let key = null;
  try { Start.base(held, to); } catch(e) { if(!(e instanceof Rules.RuleError)) throw e; key = e.key; }
  if(key !== "err_base_held" || JSON.stringify(held) !== snapshot) off.held.push(`a wallet with ${name} changed from ${from} to ${to}: ${key}`);
  if(Start.base(held, from) !== false || JSON.stringify(held) !== snapshot) off.held.push(`a wallet with ${name} is not as it was when asked for its own currency`);
  if(Start.contents(held).empty !== false) off.held.push(`a wallet with ${name} says it is empty`);
  if(Start.base(d, to) !== true || d.settings.base_currency !== to || Rates.base(d) !== to || (to !== "EUR" && !(d.settings.fx[to] > 0)) || core.WalletFile.check(d).length) {
    off.held.push(`a wallet holding nothing, from ${from} to ${to}: ${d.settings.base_currency}, ${core.WalletFile.check(d)}`);
  }
  bump(seen, `held: ${name}`);
  bump(seen, `changed: ${from} to ${to}`);
}

// ---------------------------------------------------------------- the runs

for(let run = 0; run < RUNS; run++) {
  const s = shape(), base = s.base, k = s.fx[base], tag = `run ${run} (${base}, ${s.lang}, ${s.kind})`;
  bump(seen, `${base} wallet`);
  const E = wallet(s, "EUR"), W = wallet(s, base);
  const bad = [...core.WalletFile.check(E), ...core.WalletFile.check(W)];
  if(bad.length) off.valid.push(`${tag}: ${bad[0]}`);
  compareWorth(s, E, W, base, k, tag);
  comparePlan(s, E, W, base, k, tag);
  compareHints(s, E, W, base, tag);
  compareRates(s, W, base);
  compareTexts();
  compareStart();
}

const good = (name) => off[name].length === 0;
say(good("valid"), `a wallet of the format counted in the euro, and the same in the dollar or the zloty, has nothing to correct (${RUNS} of each)${show(off.valid)}`);
say(good("worth"), `the wallet in the new base is worth what the euro one is, times the rate of the base: instruments, categories, funds, the home, net worth${show(off.worth)}`);
say(good("second"), `and what it is worth is what my own count gives from the rates and the sums, done again here${show(off.second)}`);
say(good("share"), `the shares of the categories and buckets and the targets are the same in both, in percent${show(off.share)}`);
say(good("plan"), `the plan of an amount is the euro one's with every sum times the rate, the units, the prices and the lines the same${show(off.plan)}`);
say(good("count"), `the lines of cash of a plan are the fund up to its target and a share of the rest for the loan, by my count, and no plan spends more than it was given${show(off.count)}`);
say(good("hints"), `the hints are in the same order and words, the euro wallet's but for the numbers, the fund is told in the amount of the base, and no hint names another currency${show(off.hints)}`);
say(good("text"), `an amount is written as the language and the base give it by the table here (sign before or after), never with the sign of another currency, and an account in another currency with its code${show(off.text)}`);
say(good("rates"), `the rate of a day is the cross rate of the stored rates, the base currency is 1 and is not converted, and the conversions go back${show(off.rates)}`);
say(good("held"), `the base currency is changed only for a wallet which holds nothing, whatever the currency it was and is, and a wallet which holds anything is refused and left as it was${show(off.held)}`);
const missing = thin(seen, NEED, 5);
say(missing.length === 0, `every kind of case came up at least 5 times${missing.length ? `: ${missing.join("; ")} (of ${RUNS} runs)` : ""}`);
const compared = (seen["USD wallet"] || 0) + (seen["PLN wallet"] || 0);
say(compared === RUNS && compared > 0, `${compared} wallets in the dollar or the zloty compared with the euro ones (none compared is a failure)`);
list(seen);
done();
