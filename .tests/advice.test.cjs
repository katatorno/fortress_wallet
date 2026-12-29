// .tests/advice.test.cjs
//
// The hints (Advice.recommendations): their texts in every language, the rules one by one, the order of the
// hints against advice.golden.json, no sell alerts for equities, and a hint of an instrument in a bucket of
// another category.
//
// In detail, what it holds: The hints in every language, the rules one by one, their order against `advice.golden.json`,
// no sell alerts for equities, the hint of an instrument in a bucket of another category, the hint of a bond past its
// day of maturity (on the day, the day after, sold, with no day), the hint of purchases with no stored rate near their
// day (the seven days, the currency of an opening quantity with a price paid, a transaction, the oldest day and the
// count).
// The hints of the targets speak of the items of the plan only: a category (bought, or frozen above its target), an account in it
// (in the words of an account, once it stands beyond the drift from its target), none of one outside it; the drift inside a bucket only
// for a category in the plan which is bought.
// Run: tonka test fortress_wallet   (or: node .tests/advice.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Advice, Bonds, I18N, Texts, Valuation, WalletFile } = core;
const { example, asset } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);

// ---------------------------------------------------------------- recommendations
{
  const d = example();
  d.house.deed_date = "2026-12-20";
  const titles = () => Advice.recommendations(d, "2026-11-25").map(r => r.title).join(" | ");
  ok("English recommendations", /Emergency fund/.test(titles()) && /Precious metals/.test(titles()) && /net income/.test(titles()));
  d.settings.language = "pl";
  ok("Polish recommendations", /Poduszka/.test(titles()) && /Kruszce/.test(titles()));
  d.settings.language = "pt";
  ok("Portuguese recommendations", /Fundo de emergência/.test(titles()) && /Metais preciosos/.test(titles()));
  d.settings.language = "en";
  d.assets.find(a => a.id === "gold").alert_price = 1;
  ok("sell alert fires at the threshold", /threshold/.test(titles()));
  ok("EDO maturity from the series name", Bonds.maturity({ name: "EDO1033" }) === "2033-10-01");
}

{
  // one wallet per hint, every other hint kept quiet
  const wallet = (assets, categories) => WalletFile.normalize({
    version: WalletFile.FORMAT,
    settings: { emergency_target: 0, drift_alert_pp: 2, stale_days: 14 },
    categories, buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" } },
    assets: assets.map(a => ({ currency: "EUR", unit: "pcs", price_updated: "2026-11-20", ...a })),
  });
  const titles = (d, on = "2026-11-25") => Advice.recommendations(d, on).map(r => r.title);
  const t = (key, vars) => I18N.t("en", key, vars);
  /** Whether a title is the text of `key`, the placeholders not given standing for anything. */
  const has = (list, key, vars) => {
    const re = new RegExp("^" + t(key, vars).replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".*") + "$");
    return list.some(x => re.test(x));
  };
  const both = { equities: { target_pct: 50, buy: true }, bonds: { target_pct: 50, buy: true } };
  const d = wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 100 }], both);
  ok("a category above its target is said to be above", has(titles(d), "rec_drift_above_t", { name: Texts.categoryLabel(d, "equities") })
    && !has(titles(d), "rec_drift_below_t", { name: Texts.categoryLabel(d, "equities") }));
  ok("one below its target is said to be below", has(titles(d), "rec_drift_below_t", { name: Texts.categoryLabel(d, "bonds") }));
  // the plan of investing: what is outside it is not spoken of, and an account in it is no category
  const spread = (planned) => wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 100 }, { id: "n", name: "N", category: "bonds", bucket: "o", opening_quantity: 3, price: 100 }],
    { equities: { target_pct: planned ? 50 : 100, buy: true }, bonds: planned ? { target_pct: 50, buy: true } : { target_pct: 0, buy: true, in_plan: false } });
  const bondsName = Texts.categoryLabel(d, "bonds");
  ok("a category outside the plan is not spoken of in the hints of the targets, however much it is worth: bonds worth three times the equities are above their target in the plan, and not mentioned outside it",
    has(titles(spread(true)), "rec_drift_above_t", { name: bondsName }) && !titles(spread(false)).some(x => x.includes(bondsName))
    && !has(titles(spread(false)), "rec_drift_below_t", { name: Texts.categoryLabel(d, "equities") }) && !has(titles(spread(false)), "rec_drift_above_t", { name: Texts.categoryLabel(d, "equities") }));
  // an account in the plan: bonds 300 and equities 100 at 50 and 50, and the account at 20, so that the targets over 120 are 41.7, 41.7 and 16.7
  const account = (x, amount, target, more = {}) => {
    x.cash.push({ id: "brokerage", name: "Brokerage", role: "other", currency: "EUR", amount, in_plan: true, target_pct: target, ...more });
    return x;
  };
  const brokerage = (x) => Advice.recommendations(x, "2026-11-25").filter(r => (r.title + r.text).includes("Brokerage"));
  ok("an account in the plan above its target is said to be above it, by its name and in the words of an account, never as a category, never as frozen",
    has(titles(account(spread(true), 100, 20)), "rec_acc_above_t", { name: "Brokerage" }) && brokerage(account(spread(true), 100, 20)).length === 1
    && !has(titles(account(spread(true), 100, 20)), "rec_drift_above_t", { name: "Brokerage" }) && !has(titles(account(spread(true), 100, 20)), "rec_frozen_t", { name: "Brokerage" }));
  ok("one below its target is said to be below it", has(titles(account(spread(true), 0, 20)), "rec_acc_below_t", { name: "Brokerage" })
    && !has(titles(account(spread(true), 0, 20)), "rec_acc_above_t", { name: "Brokerage" }));
  ok("the share of an account is of the plan, the accounts counted: 100 of 500 is 20%, not 100 of 400", brokerage(account(spread(true), 100, 20))[0].title === "Account Brokerage: 20.0% of the plan (3.3 pp above target)");
  ok("the distance of an account below its target is told without a sign: 0 of 500 against 16.7, 16.7 pp below", brokerage(account(spread(true), 0, 20))[0].title === "Account Brokerage: 0.0% of the plan (16.7 pp below target)");
  ok("an account within the drift of its target is not spoken of", brokerage(account(spread(true), 80, 20)).length === 0);
  ok("an account with no name is spoken of by its id", has(titles(account(spread(true), 100, 20, { name: "" })), "rec_acc_above_t", { name: "brokerage" }));
  ok("the text of an account's hint says that the calculator treats it like a category", brokerage(account(spread(true), 100, 20))[0].text === t("rec_acc_drift_x"));
  ok("an account outside the plan, however much it holds, is not spoken of", brokerage(account(spread(true), 9000, 0, { in_plan: false })).length === 0);
  ok("an account in the plan changes the shares of the categories: bonds are 60% of 500 against a target of 41.7, and not 75% of 400",
    has(titles(account(spread(true), 100, 20)), "rec_drift_above_t", { name: bondsName }) && titles(account(spread(true), 100, 20)).some(x => x.includes("60.0%")));
  // what is outside the plan, and what stays whatever the plan says
  const frozen = (planned) => wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 100 }, { id: "n", name: "N", category: "bonds", bucket: "o", opening_quantity: 3, price: 100 }],
    { equities: { target_pct: 50, buy: true }, bonds: { target_pct: planned ? 50 : 0, buy: false, ...(planned ? {} : { in_plan: false }) } });
  ok("a frozen category above its target is said to be frozen, and outside the plan it is not said to be anything",
    has(titles(frozen(true)), "rec_frozen_t", { name: bondsName }) && !titles(frozen(false)).some(x => x.includes(bondsName)));
  const drifting = (planned, bought = true) => {
    const x = wallet([{ id: "e", name: "E1", category: "equities", bucket: "b", opening_quantity: 1, price: 100, target_in_bucket: 50 },
      { id: "f", name: "E2", category: "equities", bucket: "b", opening_quantity: 3, price: 100, target_in_bucket: 50 }],
      { equities: { ...both.equities, buy: bought }, bonds: { ...both.bonds } });
    if(!planned) Object.assign(x.categories.equities, { in_plan: false, target_pct: 0 });
    return x;
  };
  ok("the drift inside the buckets of a bought category is said, and not where the category is outside the plan, which is not bought",
    has(titles(drifting(true)), "rec_bucket_drift_t", { name: "E2", bucket: "b" }) && !titles(drifting(false)).some(x => x.includes("“b”")));
  ok("a frozen category in the plan, with a drift inside one of its buckets, is not told of it: nothing is bought there, and the advice of the drift is of what is bought", (() => {
    return has(titles(drifting(true)), "rec_bucket_drift_t", { name: "E2", bucket: "b" }) && !titles(drifting(true, false)).some(y => y.includes("“b”"));
  })());
  ok("the limit of a bucket, a sell alert, an old price and a bond falling due are the owner's, whatever the plan says of the category", (() => {
    const x = wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 100, price_updated: "2026-10-01", alert_price: 50 },
      { id: "x", name: "EDO0127", category: "bonds", bucket: "o", opening_quantity: 1, price: 100 }], both);
    x.buckets.b.max_pct_in_category = 10;
    Object.assign(x.categories.equities, { in_plan: false, target_pct: 0 }); Object.assign(x.categories.bonds, { in_plan: false, target_pct: 0 });
    const said = titles(x);
    return has(said, "rec_limit_over_t", { bucket: "b" }) && said.includes(t("rec_stale_t", { count: 1 })) && has(said, "rec_bond_t", { name: "EDO0127", date: "01.2027" });
  })());

  const old = wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 1, price_updated: "2026-10-01" }], both);
  ok("a price older than the limit is named", titles(old).includes(t("rec_stale_t", { count: 1 })));
  ok("a fresh price is not", !titles(d).includes(t("rec_stale_t", { count: 1 })));

  const bond = wallet([{ id: "x", name: "EDO0127", category: "bonds", bucket: "o", opening_quantity: 1, price: 100 }], both);
  ok("a bond due within a year is announced", has(titles(bond), "rec_bond_t", { name: "EDO0127", date: "01.2027" }));
  ok("not earlier than a year before", !has(titles(bond, "2025-06-01"), "rec_bond_t", { name: "EDO0127" }));

  /** Gives a wallet the purchases (above 0) and sales (below 0) of the instruments named, a day each. */
  const traded = (d, moves) => {
    d.transactions = Object.entries(moves).flatMap(([id, quantities]) => quantities.map((q, i) => ({ id: `${id}${i}`,
      date: `2026-11-0${i + 1}`, asset_id: id, type: q > 0 ? "buy" : "sell", quantity: Math.abs(q), price: 1, fee: 0, note: "" })));
    return d;
  };
  const SOLD = [0.1, 0.2, -0.3]; // all of it sold: the sum of the three is 5.6e-17, not 0

  const aged = { category: "equities", bucket: "b", price: 1, price_updated: "2026-10-01" };
  const sold = traded(wallet([{ id: "e", name: "Held", ...aged, opening_quantity: 1 }, { id: "f", name: "Sold", ...aged }], both),
    { f: SOLD });
  const stale = Advice.recommendations(sold, "2026-11-25").find(r => r.title === t("rec_stale_t", { count: 1 }));
  ok("an instrument sold in full is not named among the prices to update", stale?.text === "Held");

  const matured = traded(wallet([{ id: "x", name: "EDO0127", category: "bonds", bucket: "o", price: 100 }], both), { x: SOLD });
  ok("a bond sold in full is not announced as falling due", !has(titles(matured), "rec_bond_t", { name: "EDO0127" }));

  // after the day of the maturity: the hint of a bond still held, with its name and the day
  const past = (d, on) => Advice.recommendations(d, on).find(r => has([r.title], "rec_bond_past_t", { name: "EDO0127" }));
  ok("on the day of the maturity the bond is announced as before, not as past it",
    has(titles(bond, "2027-01-01"), "rec_bond_t", { name: "EDO0127", date: "01.2027" }) && !past(bond, "2027-01-01"));
  ok("the day after it, a bond still held is told so with its name and the day, and no longer announced as falling due",
    past(bond, "2027-01-02")?.title === t("rec_bond_past_t", { name: "EDO0127", date: "01.01.2027" }) && !has(titles(bond, "2027-01-02"), "rec_bond_t", { name: "EDO0127" }));
  ok("years after it the bond held is told the same, as a warning which says to record the redemption as a sale or correct the day",
    past(bond, "2031-06-15")?.level === "warn" && past(bond, "2031-06-15")?.text === t("rec_bond_past_x"));
  ok("a bond sold in full is not told to be past its day", !past(matured, "2027-03-01"));
  const unknown = wallet([{ id: "y", name: "Plain", category: "bonds", bucket: "o", opening_quantity: 1, price: 100 }], both);
  ok("a bond with no day of maturity, in its name or its file, is told nothing, before it and after", !titles(unknown, "2027-01-02").some(x => /Plain/.test(x)));
  const dated = wallet([{ id: "z", name: "Plain", category: "bonds", bucket: "o", opening_quantity: 1, price: 100, maturity: "2026-11-24" }], both);
  ok("a day of maturity the file holds counts as the series' does: the day after it the bond held is told so",
    has(titles(dated, "2026-11-25"), "rec_bond_past_t", { name: "Plain", date: "24.11.2026" }) && !has(titles(dated, "2026-11-24"), "rec_bond_past_t", { name: "Plain" }));
  for(const language of ["pl", "pt"]) {
    const x = structuredClone(bond);
    x.settings.language = language;
    const hint = Advice.recommendations(x, "2027-01-02").find(r => r.text === I18N.t(language, "rec_bond_past_x"));
    ok(`the hint of a bond past its day is in ${language} too, the name and the day in it`, !!hint && hint.title === I18N.t(language, "rec_bond_past_t", { name: "EDO0127", date: "01.01.2027" }));
  }

  // purchases in another currency with no stored rate within the seven days up to their day (today here is 25.11.2026)
  const rated = (assets, history = {}, moves = []) => {
    const d = wallet(assets, both);
    d.settings.fx = { USD: 1.1, PLN: 4.5 };
    d.fx_history = history;
    d.transactions = moves;
    return d;
  };
  const dollar = (more = {}) => ({ id: "u", name: "Dollar share", category: "equities", bucket: "b", currency: "USD", opening_quantity: 1, price: 10, bought: "2026-03-10", ...more });
  const said = (d) => Advice.recommendations(d, "2026-11-25").find(r => r.title.startsWith(t("rec_rates_t", { count: "", date: "" }).split(":")[0]));
  const one = (d, count, date) => said(d)?.title === t("rec_rates_t", { count, date });
  ok("a purchase of an instrument in dollars with no rate stored is told: one purchase, from 10.03.2026, as information, and that the rates come with the download",
    one(rated([dollar()]), 1, "10.03.2026") && said(rated([dollar()])).level === "info" && said(rated([dollar()])).text === t("rec_rates_x"));
  ok("a rate of the dollar stored on the day itself, or on any of the six days before it, is enough", ["2026-03-10", "2026-03-04"].every(day => !said(rated([dollar()], { [day]: { USD: 1.2 } }))));
  ok("one stored seven days before is not, nor one the day after", one(rated([dollar()], { "2026-03-03": { USD: 1.2 } }), 1, "10.03.2026") && one(rated([dollar()], { "2026-03-11": { USD: 1.2 } }), 1, "10.03.2026"));
  ok("a rate of another currency is none of the dollar's", one(rated([dollar()], { "2026-03-10": { PLN: 4.4 } }), 1, "10.03.2026"));
  ok("a day stored with a time counts as the day", !said(rated([dollar()], { "2026-03-10 10:00": { USD: 1.2 } })));
  ok("a purchase in euros needs none, and an opening quantity with no day is no purchase", !said(rated([dollar({ currency: "EUR" })])) && !said(rated([dollar({ bought: null })])) && !said(rated([dollar({ opening_quantity: 0 })])));
  ok("the currency of an opening quantity with a price paid is the one the price is in: euros, none needed; zlotys, those of the zloty",
    !said(rated([dollar({ paid: 5, paid_currency: "EUR" })])) && one(rated([dollar({ paid: 5, paid_currency: "PLN" })], { "2026-03-10": { USD: 1.2 } }), 1, "10.03.2026")
    && !said(rated([dollar({ paid: 5, paid_currency: "PLN" })], { "2026-03-10": { PLN: 4.4 } })));
  const share = { id: "e", name: "Euro share", category: "equities", bucket: "b", currency: "EUR", opening_quantity: 0, price: 10 };
  const buy = (day, currency, type = "buy") => ({ id: `m${day}${currency}${type}`, date: day, asset_id: "e", type, quantity: 1, price: 5, currency, fee: 0, note: "" });
  ok("a buying transaction in zlotys of a share in euros is told: one purchase, from its day", one(rated([share], {}, [buy("2026-02-02", "PLN")]), 1, "02.02.2026"));
  ok("a sale, a transaction in the instrument's own currency and one in euros are told nothing", !said(rated([share], {}, [buy("2026-02-02", "PLN", "sell"), buy("2026-02-03", null), buy("2026-02-04", "EUR")])));
  ok("the purchases are counted, the oldest day named: an opening quantity of March and a transaction of February are two, from 02.02.2026",
    one(rated([dollar(), share], {}, [buy("2026-02-02", "PLN")]), 2, "02.02.2026"));
  ok("those with a rate near their day are not counted: the dollar's rate of the 10th leaves the zloty purchase alone", one(rated([dollar(), share], { "2026-03-10": { USD: 1.2 } }, [buy("2026-02-02", "PLN")]), 1, "02.02.2026"));
  ok("a transaction made before the file had a currency, with no key, is in the instrument's own: no hint for a euro share", (() => {
    const d = rated([share], {}, [buy("2026-02-02", null)]);
    delete d.transactions[0].currency;
    return !said(d);
  })());
  for(const language of ["pl", "pt"]) {
    const d = rated([dollar()]);
    d.settings.language = language;
    const hint = Advice.recommendations(d, "2026-11-25").find(r => r.text === I18N.t(language, "rec_rates_x"));
    ok(`the hint is in ${language} too, with the count and the day`, !!hint && hint.title === I18N.t(language, "rec_rates_t", { count: 1, date: "10.03.2026" }));
  }
  // in a wallet counted in zloty a purchase needs the rate of its currency and the zloty's (the cross rate is the one of both), the euro's being 1
  const zloty = (assets, history = {}, moves = []) => {
    const d = rated(assets, history, moves);
    d.settings.base_currency = "PLN";
    return d;
  };
  ok("a purchase in euros of a wallet in zloty is told where no rate of the zloty is stored near its day, and not where one is: the zloty's rate is the one it lacks",
    one(zloty([dollar({ currency: "EUR" })]), 1, "10.03.2026") && one(zloty([dollar({ currency: "EUR" })], { "2026-03-10": { USD: 1.2 } }), 1, "10.03.2026")
    && !said(zloty([dollar({ currency: "EUR" })], { "2026-03-10": { PLN: 4.4 } })) && !said(zloty([dollar({ currency: "EUR" })], { "2026-03-04": { PLN: 4.4 } })));
  ok("a purchase in zloty of that wallet needs no rate, it being the base currency: none told, with no rate stored at all", !said(zloty([dollar({ currency: "PLN" })]))
    && !said(zloty([dollar({ currency: "PLN" })], { "2026-03-10": { USD: 1.2 } })));
  ok("one in dollars needs both: the dollar's alone is not enough, the zloty's alone is not, both on the days up to it are",
    one(zloty([dollar()], { "2026-03-10": { USD: 1.2 } }), 1, "10.03.2026") && one(zloty([dollar()], { "2026-03-10": { PLN: 4.4 } }), 1, "10.03.2026")
    && !said(zloty([dollar()], { "2026-03-10": { USD: 1.2, PLN: 4.4 } })) && !said(zloty([dollar()], { "2026-03-10": { USD: 1.2 }, "2026-03-05": { PLN: 4.4 } })));
  ok("the same purchase in dollars in a wallet in euros needs the dollar's alone, and the one in zloty of a wallet in dollars the zloty's alone and the dollar's: the base is a currency of its own",
    !said(rated([dollar()], { "2026-03-10": { USD: 1.2 } })) && (() => {
      const d = rated([dollar({ currency: "PLN" })], { "2026-03-10": { PLN: 4.4 } });
      d.settings.base_currency = "USD";
      const lacking = said(d);
      d.fx_history["2026-03-10"].USD = 1.2;
      return !!lacking && !said(d);
    })());
  ok("a purchase in the base currency is not told for any base: dollars in a wallet in dollars, euros in a wallet in euros", (() => {
    const usd = rated([dollar()]);
    usd.settings.base_currency = "USD";
    return !said(usd) && !said(rated([dollar({ currency: "EUR" })]));
  })());
  {
    // the texts of the hints name the base currency: zloty with "zł" and no euro sign, dollars with "$" in English and "USD" after the number in the others
    const d = example();
    d.settings.base_currency = "PLN";
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    d.settings.emergency_target = 100000;
    const hint = (language, base) => {
      const x = structuredClone(d);
      x.settings.language = language;
      x.settings.base_currency = base;
      return Advice.recommendations(x, "2026-11-25").find(h => h.title.startsWith(I18N.t(language, "rec_ef_t").split(":")[0] + ":"));
    };
    const full = (language, base) => { const h = hint(language, base); return `${h.title} ${h.text}`; };
    ok("the hint of the emergency fund names the base currency in every language: zł for the zloty, $ or USD for the dollar, € for the euro, and no other sign",
      ["en", "pl", "pt"].every(l => /zł/.test(full(l, "PLN")) && !/[€$]|USD/.test(full(l, "PLN")) && /€/.test(full(l, "EUR")) && !/zł|\$|USD/.test(full(l, "EUR"))
        && (l === "en" ? /\$/.test(full(l, "USD")) : /USD/.test(full(l, "USD"))) && !/zł|€/.test(full(l, "USD"))), full("en", "PLN"));
  }

  const metal = { category: "metals", bucket: "m", price: 100, alert_price: 50 };
  const metals = traded(wallet([{ id: "g", name: "Gold", ...metal }, { id: "s", name: "Silver", ...metal, opening_quantity: 1 }],
    { ...both, metals: { target_pct: 0, buy: false } }), { g: SOLD });
  ok("a metal sold in full has no sell alert", !has(titles(metals), "rec_alert_t", { name: "Gold" }));
  ok("one held at its threshold has", has(titles(metals), "rec_alert_t", { name: "Silver" }));

  const three = { equities: { target_pct: 75, buy: true }, metals: { target_pct: 15, buy: false },
    bonds: { target_pct: 10, buy: false } };
  const lot = (id, category, bucket, price, more = {}) => ({ id, name: id, category, bucket, price, ...more });
  // each sold in full; what the sums leave is above 0, or below it
  for(const [what, moves] of [
    ["above 0", { e: SOLD, g: [1.2345684, -1.234568] }],
    ["on both sides of 0", { e: [0.3, -0.1, -0.2], f: SOLD, g: [1.2345684, -1.234568], x: [1.2345676, -1.234568] }]]) {
    const empty = traded(wallet([lot("e", "equities", "b", 100, { target_in_bucket: 60 }),
      lot("f", "equities", "b", 40, { target_in_bucket: 40 }), lot("g", "metals", "m", 3000, { alert_price: 1 }),
      lot("x", "bonds", "o", 100)], three), moves);
    empty.buckets.m = { category: "metals", max_pct_in_category: 50 };
    const shares = Object.values(Valuation.planShares(empty, Valuation.summary(empty).categories));
    ok(`everything sold, the remainders ${what}: every category's share is 0%`, shares.length === 3 && shares.every(s => s === 0));
    const said = Advice.recommendations(empty, "2026-11-25").map(r => `${r.title} ${r.text}`);
    ok(`everything sold, the remainders ${what}: no hint speaks of 100% or of a share below 0`,
      said.length > 0 && !said.some(s => /(?<![\d.])100(\.0)?%|-[\d.]+%/.test(s)));
  }
}

{
  // the hints, their texts and their order as the app showed them before the rules were split
  const golden = JSON.parse(readFileSync(path.join(APP, ".tests", "advice.golden.json"), "utf8"));
  /** The example where every rule has something to say. */
  const hinted = (d) => {
    d.house.deed_date = "2026-03-15";
    d.cash.find(c => c.id === "prepay").amount = 5000;
    d.buckets.sandbox.max_pct_in_category = 3;
    d.buckets.fortress.max_pct_in_category = 100;
    const of = (id) => d.assets.find(a => a.id === id);
    of("gold").alert_price = 10;
    of("edo0134").maturity = "2027-05-01";
    of("gpc").category = "bonds";
    of("webg").price_updated = "2026-01-02";
    of("emxc").opening_quantity = 100;
    return d;
  };
  /** Little to say: a full emergency fund, a payment of a third of the income, safe yields above the loan's rate. */
  const calm = (d) => {
    d.cash.find(c => c.id === "emergency").amount = 50000;
    Object.assign(d.settings, { net_income: 3381, alt_safe_yield_pct: 9, stale_days: 4000 });
    return d;
  };
  /** Much wrong: no emergency fund, a payment of half the income, a frozen category without a target, old prices. */
  const strained = (d) => {
    d.cash.find(c => c.id === "emergency").amount = 0;
    d.settings.net_income = 2480;
    d.categories.metals.target_pct = 0;
    d.assets.push(...["a", "b"].map(id => ({ ...d.assets[0], id, name: `Copy ${id}` })));
    for(const a of d.assets) a.price_updated = null;
    d.assets.find(a => a.id === "edo0134").name = "EDO0127";
    return d;
  };
  for(const [name, make] of [["example", (d) => d], ["hinted", hinted], ["calm", calm], ["strained", strained]]) {
    for(const language of ["en", "pl", "pt"]) {
      const d = make(example());
      d.settings.language = language;
      const hints = Advice.recommendations(d, "2026-11-27").map(h => [h.level, h.title, h.text]);
      ok(`the hints of the ${name} wallet in ${language}: the same texts, warnings first`,
        JSON.stringify(hints) === JSON.stringify(golden[`${name} ${language}`]));
    }
  }
}

// ---------------------------------------------------------------- sell alerts
{
  const d = example();
  const alerts = () => Advice.recommendations(d, "2026-11-27").filter(r => /threshold/.test(r.title));
  asset(d, "nke").alert_price = 1;
  ok("equities never raise a sell alert", !alerts().length);
  asset(d, "gold").alert_price = 1;
  ok("metals still do", alerts().length === 1 && /Gold/.test(alerts()[0].title + alerts()[0].text));
}

done();
