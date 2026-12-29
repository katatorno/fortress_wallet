// .tests/start.test.cjs
//
// A wallet which holds nothing (scripts/core/wallet/start.js): the one `Start.fresh` makes for every set of
// categories and every language (their order, their buckets, their targets brought to 100, the budget at 0), that it
// is the wallet the settings make by bringing the categories into an empty one, what it refuses, the change of the
// set of categories in place (`Start.keep`), and what `Start.contents` says a wallet holds as it is filled in, the prices of what it holds
// among it (how many instruments have none, how many the price service can be asked about, which category first). The parts the
// project keeps go with them: every list of parts for `fresh` and `keep`, what a part which holds something does and what
// each refusal leaves.
//
// In detail, what it holds: A wallet which holds nothing for every set of the known categories, in every language and
// both orders (the app's order, a bucket of the category's name, the targets brought to 100, a budget of 0), that it is
// the wallet the settings make by bringing the categories in, its refusals (a language which is no text too), the change
// of the set of categories in place (from any set to any other: what comes in, what cannot go, what stays, the targets
// and the order, nothing changed by the set the wallet has, and the same wallet as `fresh` made of none), what a
// wallet holds, and what the prices of the instruments held say (held, with a price, to be asked about; on a day made up).
// What a start keeps of the plan: a category which stays outside it stays outside, the targets of the chosen ones add up to 100.
// Run: tonka test fortress_wallet   (or: node .tests/start.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { APP, CORE_FILES, loadCore } = require("../tools/wallet.cjs");

const core = loadCore();
const { Bonds, Categories, I18N, Instruments, Parts, PriceHistory, Rules, Settings, Start, Texts, WalletFile } = core;
const { ok, done, helpers } = require("./check.cjs");
const { example, opens } = helpers(core);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LANGUAGES = Object.keys(I18N.languages());
const IDS = [...Categories.ids];

/** Every set of the known categories, each in the order of the app and in the reverse of it. */
const SETS = Array.from({ length: 1 << IDS.length }, (_, mask) => IDS.filter((_, i) => mask & (1 << i)));

/** Every list of the known parts, in the app's order: all eight, the empty one and the whole one among them. */
const LISTS = Array.from({ length: 1 << Parts.ids.length }, (_, mask) => Parts.ids.filter((_, i) => mask & (1 << i)));

/** The shares the known targets (75, 15, 10) give a set of categories, in whole percents: by hand, for the sets there are. */
const SHARES = { "": {}, equities: { equities: 100 }, metals: { metals: 100 }, bonds: { bonds: 100 }, "equities,metals": { equities: 83, metals: 17 },
  "equities,bonds": { equities: 88, bonds: 12 }, "metals,bonds": { metals: 60, bonds: 40 }, "equities,metals,bonds": { equities: 75, metals: 15, bonds: 10 } };
const BUY = { equities: true, metals: false, bonds: false };

/** The refusal of `fn`: its key and variables, "none" when it did not refuse, "not a rule" for any other error. */
const refused = (fn) => {
  try { fn(); return "none"; }
  catch(e) { return e instanceof Rules.RuleError ? { key: e.key, vars: e.vars } : "not a rule"; }
};

// ---------------------------------------------------------------- the wallet for every set of categories and language
{
  const whole = [];
  for(const language of LANGUAGES) for(const set of SETS) for(const given of [set, [...set].reverse()]) {
    const d = Start.fresh(language, given);
    const named = (c) => Texts.categoryLabel(d, c);
    const shares = SHARES[set.join()];
    const wrong = [];
    if(!same(Object.keys(d.categories), set)) wrong.push("order of the categories");
    if(!same(Object.fromEntries(Object.entries(d.categories).map(([c, v]) => [c, v.target_pct])), shares)) wrong.push("targets");
    if(!Object.entries(d.categories).every(([c, v]) => v.buy === BUY[c] && v.in_plan === true && Object.keys(v).join() === "target_pct,buy,in_plan")) wrong.push("which are bought and in the plan");
    if(!same(Object.keys(d.buckets), set.map(named)) || !Object.entries(d.buckets).every(([b, v]) => same(v, { category: set.find(c => named(c) === b) }))) wrong.push("buckets");
    if(set.length && Object.values(d.categories).reduce((s, v) => s + v.target_pct, 0) !== 100) wrong.push("targets do not add up to 100");
    if(d.settings.language !== language) wrong.push("language");
    if(!opens(d)) wrong.push("does not open");
    if(wrong.length) whole.push(`${language} ${given.join() || "none"}: ${wrong.join(", ")}`);
  }
  ok("for every set of the known categories, in every language and in both orders: the app's order, a bucket of the category's name, the known targets brought to 100, bought as the app knows them, and it opens",
    !whole.length, whole.slice(0, 5).join("\n       "));

  const d = Start.fresh("en", ["bonds", "equities"]);
  ok("the targets of shares and bonds are 88 and 12, of metals and bonds 60 and 40, of one category 100",
    same(Start.fresh("en", ["equities", "bonds"]).categories, { equities: { target_pct: 88, buy: true, in_plan: true }, bonds: { target_pct: 12, buy: false, in_plan: true } })
    && Start.fresh("en", ["bonds", "metals"]).categories.metals.target_pct === 60 && Start.fresh("en", ["bonds", "metals"]).categories.bonds.target_pct === 40
    && Start.fresh("en", ["metals"]).categories.metals.target_pct === 100 && same(d.categories.equities, { target_pct: 88, buy: true, in_plan: true }));
  ok("without a list every known category is chosen, with an empty one none", same(Object.keys(Start.fresh("pl").categories), IDS)
    && same(Start.fresh("pl").categories, WalletFile.normalize({ version: WalletFile.FORMAT }).categories) && same(Start.fresh("pl", []).categories, {})
    && same(Start.fresh("pl", []).buckets, {}));
  ok("the order of the list does not matter: the same set in any order is the same wallet", SETS.every(set => same(Start.fresh("pt", set), Start.fresh("pt", [...set].reverse()))));

  // what it holds, and what it does not
  const empty = Start.fresh("pt", IDS);
  const plain = WalletFile.normalize({ version: WalletFile.FORMAT });
  ok("it holds nothing: no instrument, account, transaction, price, history or loan, and a budget of 0",
    ["assets", "cash", "cash_log", "transactions", "history"].every(k => empty[k].length === 0) && same(empty.prices, {}) && same(empty.fx_history, {})
    && !("bond_years" in empty) && empty.mortgage.amount === 0 && empty.mortgage.events.length === 0 && empty.house.value === 0 && empty.house.purchase_price === 0
    && empty.settings.emergency_target === 0 && empty.settings.monthly_expenses === 0 && empty.settings.net_income === 0);
  ok("every other setting is what a wallet of the format has", same({ ...empty.settings, emergency_target: 0, monthly_expenses: 0, net_income: 0, language: "en" },
    { ...plain.settings, emergency_target: 0, monthly_expenses: 0, net_income: 0 }) && empty.version === WalletFile.FORMAT);
  ok("it is made again at every call: no object is shared between two wallets", (() => {
    const a = Start.fresh("en", IDS), b = Start.fresh("en", IDS);
    a.categories.equities.target_pct = 1;
    a.buckets.Equities.category = "x";
    a.settings.fx.USD = 9;
    return b.categories.equities.target_pct === 75 && b.buckets.Equities.category === "equities" && b.settings.fx.USD === plain.settings.fx.USD;
  })());

  // one rule for bringing a category in: the settings' own save, on an empty wallet of the format without categories
  const settled = (language, set) => {
    const w = WalletFile.normalize({ version: WalletFile.FORMAT });
    w.categories = {};
    w.settings.language = language;
    const targets = SHARES[set.join()];
    Settings.save(w, { settings: { emergency_target: 0, monthly_expenses: 0, net_income: 0 },
      categories: set.map(c => ({ category: c, held: true })),
      plan: set.map(c => ({ kind: "category", id: c, in_plan: true, target_pct: targets[c], buy: BUY[c] })) });
    return w;
  };
  ok("it is the wallet which the settings make of an empty one by bringing the categories in (the one rule for it), in every language",
    LANGUAGES.every(language => SETS.every(set => JSON.stringify(Start.fresh(language, set)) === JSON.stringify(settled(language, set)))));
  const taken = settled("en", ["metals"]);
  taken.categories = {};
  Settings.save(taken, { categories: [{ category: "bonds", held: true }], plan: [{ kind: "category", id: "bonds", in_plan: true, target_pct: 100, buy: false }] });
  ok("a category which comes in later by the settings comes in as it does here: the same bucket, the same shape", same(taken.buckets, { [I18N.t("en", "cat_metals")]: { category: "metals" }, Bonds: { category: "bonds" } })
    && same(Start.fresh("en", ["bonds"]).buckets, { Bonds: { category: "bonds" } }));
}

// the known targets (75, 15, 10) never leave anything over when rounded, so the rule for what the rounding leaves is shown on a copy of
// the logic in which the known targets are others
/** The shares `Start.fresh` gives the three categories where the app's known targets are `targets` (equities, metals, bonds), or `Start.keep` gives a wallet of those in `from`. */
function sharesOf(targets, chosen = IDS, from = null) {
  const ctx = vm.createContext({ console, URL, URLSearchParams, TextDecoder, DecompressionStream });
  for(const f of CORE_FILES) {
    let text = fs.readFileSync(path.join(APP, "scripts", "core", f), "utf8");
    if(f === "wallet/categories.js") IDS.forEach((id, i) => { text = text.replace(new RegExp(`(id: "${id}", name: "cat_${id}", target_pct: )[0-9]+`), `$1${targets[i]}`); });
    vm.runInContext(text, ctx, { filename: f });
  }
  const I18N2 = vm.runInContext("I18N", ctx);
  I18N2.use(I18N2.parseToml(fs.readFileSync(path.join(APP, "locales", "translations.toml"), "utf8")));
  const start = vm.runInContext("Start", ctx);
  const made = from ? (() => { const w = start.fresh("en", from); start.keep(w, chosen); return w; })() : start.fresh("en", chosen);
  return Object.values(made.categories).map(c => c.target_pct);
}
{
  ok("what the rounding leaves over goes to the first, whatever the targets: 1, 1, 1 give 34, 33, 33 and 1, 1, 4 give 16, 17, 67, and each adds up to 100",
    same(sharesOf([1, 1, 1]), [34, 33, 33]) && same(sharesOf([1, 1, 4]), [16, 17, 67]) && same(sharesOf([75, 15, 10]), [75, 15, 10]) && same(sharesOf([2, 1, 1]), [50, 25, 25])
    && same(sharesOf([1, 1, 1], ["metals", "bonds"]), [50, 50]) && same(sharesOf([7, 1, 1], ["metals", "bonds"]), [50, 50]) && same(sharesOf([1, 2, 4], ["equities", "bonds"]), [20, 80]),
    JSON.stringify([sharesOf([1, 1, 1]), sharesOf([1, 1, 4])]));
  ok("the sum of the shares is 100 for any targets, and the first never goes below 0", [[1, 1, 1], [1, 1, 4], [3, 3, 1], [5, 5, 5], [1, 99, 1], [13, 7, 11], [100, 1, 1], [9, 9, 2]]
    .every(t => { const s = sharesOf(t); return s.reduce((a, b) => a + b, 0) === 100 && s[0] > 0; }));
}

// ---------------------------------------------------------------- what it refuses
{
  const key = (...args) => refused(() => Start.fresh(...args));
  const choice = (r, field) => r.key === "err_value_choice" && r.vars.field === field;
  ok("a language the app does not have is refused, and so is none", ["de", "", null, undefined, "EN", "__proto__", "toString", 5].every(l => choice(key(l, IDS), I18N.t("en", "set_language")))
    && key("pl", IDS) === "none");
  ok("so is a language which is no text, though a text of it would be one the app has: a list, an object, a text made of a name",
    [["en"], ["pl", "pt"], { toString: () => "en" }, new String("en"), [["en"]], { 0: "en", length: 1 }].every(l => choice(key(l, IDS), I18N.t("en", "set_language")))
    && key("pt", []) === "none");
  ok("a category it does not know is refused, whatever it is called", ["gems", "toString", "__proto__", "Equities", "", null, 5, {}, ["equities"]].every(c => choice(key("en", [c]), I18N.t("en", "col_category")))
    && choice(key("en", ["equities", "gems"]), I18N.t("en", "col_category")));
  ok("so is a category given twice, naming it, wherever the two stand", IDS.every(c => {
    const [a, b] = IDS.filter(x => x !== c);
    return [[c, c], [c, a, c], [a, c, b, c]].every(list => { const r = key("pl", list); return r.key === "err_start_twice" && r.vars.category === I18N.t("pl", `cat_${c}`); });
  }));
  ok("and anything but a list in the place of one: null, a text, a number, an object", [null, "equities", 3, {}, { 0: "equities", length: 1 }, true].every(c => choice(key("en", c), I18N.t("en", "col_category"))));
  ok("the refusal names its field in the language given where the app has it, and every one has a text in every language",
    LANGUAGES.every(l => choice(key(l, ["gems"]), I18N.t(l, "col_category")) && I18N.t(l, "err_start_twice") !== "err_start_twice" && I18N.t(l, "err_start_twice").length > 15
      && [...I18N.placeholders(I18N.t(l, "err_start_twice"))].join() === "category"));
}

// ---------------------------------------------------------------- the set of categories changed in place
{
  const PAIRS = SETS.flatMap(from => SETS.map(to => [from, to]));
  const text = (d) => JSON.stringify(d);
  const keepKey = (d, list) => refused(() => Start.keep(d, list));
  /** A wallet of the set `from` which holds an instrument in each of its categories, a budget, an account and a transaction. */
  const filled = (language, from) => {
    const d = Start.fresh(language, from);
    d.settings.monthly_expenses = 1234;
    d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 3 });
    for(const c of from) d.assets.push(WalletFile.instrument({ id: `i-${c}`, name: `I ${c}`, category: c, bucket: Texts.categoryLabel(d, c), currency: "EUR", opening_quantity: 1, price: 5 }));
    if(from.length) d.transactions.push({ id: "t", date: "2026-01-01", asset_id: `i-${from[0]}`, type: "buy", quantity: 1, price: 5, fee: 0, note: "" });
    return d;
  };

  const wrong = [];
  for(const language of LANGUAGES) for(const set of SETS) for(const given of [set, [...set].reverse()]) {
    const d = Start.fresh(language, []);
    const changed = Start.keep(d, given);
    if(text(d) !== text(Start.fresh(language, set))) wrong.push(`${language} ${given.join() || "none"}: not what fresh makes`);
    if(changed !== (set.length > 0)) wrong.push(`${language} ${given.join() || "none"}: says ${changed}`);
  }
  ok("for every set of the known categories, in every language and in both orders: what keeps them on a wallet of none is the wallet fresh makes of them, to the character, and says it changed one only where a category came in",
    !wrong.length, wrong.slice(0, 5).join("\n       "));

  const moved = [];
  for(const language of LANGUAGES) for(const [from, to] of PAIRS) {
    const d = filled(language, from), before = JSON.parse(text(d));
    const held = (id) => d.assets.some(a => a.category === id);
    const trapped = from.filter(c => !to.includes(c));
    const r = refused(() => Start.keep(d, to));
    const label = `${language} ${from.join() || "none"} -> ${to.join() || "none"}`;
    if(trapped.length) {
      // a category which holds an instrument does not go, and the refusal leaves the wallet as it was
      if(!(r.key === "err_category_in_use") || text(d) !== text(before)) moved.push(`${label}: ${r.key ?? r} / ${text(d) === text(before) ? "kept" : "changed"}`);
      continue;
    }
    if(r !== "none") { moved.push(`${label}: refused ${r.key ?? r}`); continue; }
    const ids = Object.keys(d.categories);
    if(!same(ids, to)) moved.push(`${label}: order ${ids}`);
    const shares = SHARES[to.join()];
    if(!same(Object.fromEntries(Object.entries(d.categories).map(([c, v]) => [c, v.target_pct])), shares)) moved.push(`${label}: targets`);
    if(!to.every(c => d.categories[c].buy === (from.includes(c) ? before.categories[c].buy : BUY[c]))) moved.push(`${label}: bought`);
    const { categories, buckets, ...rest } = d, { categories: c0, buckets: b0, ...rest0 } = before;
    if(text(rest) !== text(rest0)) moved.push(`${label}: something else changed`);
    if(!from.every(c => same(d.buckets[Texts.categoryLabel(d, c)], before.buckets[Texts.categoryLabel(d, c)]))) moved.push(`${label}: a bucket which stays`);
    if(!same(Object.keys(d.buckets).filter(b => !(b in before.buckets)), to.filter(c => !from.includes(c)).map(c => Texts.categoryLabel(d, c)))) moved.push(`${label}: buckets which came`);
    if(!opens(d)) moved.push(`${label}: does not open`);
  }
  ok("from any set to any other, in every language, with an instrument, an account, a transaction and a budget in it: a category which comes in comes with a bucket of its name, one which holds an instrument does not go (the refusal is the settings', and the wallet stays as it was), the rest is as it was to the character, and the known categories stand in the app's order with the targets brought to 100",
    !moved.length, moved.slice(0, 5).join("\n       "));

  // what the settings say of a category which cannot go: the same key, the same words
  const w = filled("en", ["equities", "metals"]);
  ok("a category which holds an instrument is refused with the key and the words of the settings", (() => {
    const mine = refused(() => Start.keep(w, ["equities", "bonds"]));
    const theirs = refused(() => Settings.save(JSON.parse(text(w)), { categories: [{ category: "metals", held: false }] }));
    return mine.key === "err_category_in_use" && same(mine, theirs) && mine.vars.count === 1 && mine.vars.category === Texts.categoryLabel(w, "metals");
  })());
  const bucketed = filled("en", ["equities", "metals"]);
  bucketed.assets.find(a => a.category === "metals").category = "equities"; // in a bucket of metals, of another category
  bucketed.assets = bucketed.assets.filter(a => a.id !== "i-equities");
  bucketed.assets.find(a => a.id === "i-metals").bucket = Texts.categoryLabel(bucketed, "metals");
  ok("one which holds none of its own but stands in a bucket of it is not taken out either: an instrument of another category in its bucket", (() => {
    const before = text(bucketed);
    const r = refused(() => Start.keep(bucketed, ["equities"]));
    return r.key === "err_category_in_use" && text(bucketed) === before;
  })());
  const sold = filled("en", ["metals"]);
  sold.transactions.push({ id: "s", date: "2026-02-01", asset_id: "i-metals", type: "sell", quantity: 1, price: 5, fee: 0, note: "" });
  sold.assets[0].target_in_bucket = 0;
  ok("a category whose instrument is sold out is not taken out either, and one with none goes with its bucket", keepKey(sold, []).key === "err_category_in_use"
    && (() => { const d = Start.fresh("en", IDS); const c = Start.keep(d, ["equities", "bonds"]); return c && same(Object.keys(d.categories), ["equities", "bonds"]) && !(("Metals") in d.buckets); })());

  // nothing changes with the set the wallet has: the targets, the order, the buckets
  const own = filled("en", IDS);
  own.categories.equities.target_pct = 50;
  own.categories.metals.target_pct = 30;
  own.categories.bonds.target_pct = 20;
  own.categories.metals.buy = true;
  const kept = text(own);
  ok("the set the wallet already has changes nothing, whatever the order of the list: not the targets, the bought, the order, and it says it did not change",
    [IDS, [...IDS].reverse(), ["metals", "bonds", "equities"]].every(list => Start.keep(own, list) === false && text(own) === kept));
  const odd = filled("en", IDS);
  odd.categories = { bonds: odd.categories.bonds, equities: odd.categories.equities, metals: odd.categories.metals };
  const oddText = text(odd);
  ok("a wallet which holds the categories in another order than the app's is not put in order by a call which changes nothing", Start.keep(odd, IDS) === false && text(odd) === oddText
    && Object.keys(odd.categories).join() === "bonds,equities,metals");
  ok("with nothing held and nothing asked it changes nothing and says so", Start.keep(Start.fresh("en", []), []) === false);

  // the targets are brought to 100 over the categories there are, the bought stays as the wallet has it
  const bought = filled("en", IDS);
  bought.categories.metals.buy = true;
  bought.categories.equities.buy = false;
  bought.assets = [], bought.transactions = [];
  Start.keep(bought, ["equities", "metals"]);
  ok("a category which stays keeps its flag of buying as the wallet has it, and the targets of the rest are the known ones brought to 100 (83 and 17)",
    same(bought.categories, { equities: { target_pct: 83, buy: false, in_plan: true }, metals: { target_pct: 17, buy: true, in_plan: true } }));
  Start.keep(bought, ["equities", "metals", "bonds"]);
  ok("a category which comes in is bought as the app knows it, and all targets are the known ones again", same(bought.categories, { equities: { target_pct: 75, buy: false, in_plan: true },
    metals: { target_pct: 15, buy: true, in_plan: true }, bonds: { target_pct: 10, buy: false, in_plan: true } }));

  // the other categories a file may hold stay where they are: after the known ones, as they were, with their targets
  const extra = Start.fresh("en", ["metals"]);
  extra.categories.gems = { target_pct: 7, buy: false };
  extra.buckets.Gems = { category: "gems" };
  Start.keep(extra, ["bonds", "equities"]);
  ok("a category the app does not know stays after the known ones, with its target and its bucket, and is not counted in theirs",
    same(Object.keys(extra.categories), ["equities", "bonds", "gems"]) && same(extra.categories.gems, { target_pct: 7, buy: false }) && same(extra.buckets.Gems, { category: "gems" })
    && extra.categories.equities.target_pct === 88 && extra.categories.bonds.target_pct === 12 && opens(extra));
  ok("and the call which keeps the set it has leaves its order alone", (() => {
    const d = Start.fresh("en", ["metals"]);
    d.categories = { gems: { target_pct: 7, buy: false }, ...d.categories };
    const before = text(d);
    return Start.keep(d, ["metals"]) === false && text(d) === before;
  })());

  // the plan of investing: what stays outside it stays outside, an account of it is no part of the sum, what comes in is in the plan
  const aim = (id, target, more = {}) => ({ kind: "category", id, in_plan: true, target_pct: target, ...more });
  const inPlan = (d) => Settings.planItems(d).filter(i => i.in_plan).map(i => `${i.id}:${i.target_pct}`).join();
  ok("a category which stays outside the plan stays outside it with a target of 0, and the known targets are brought to 100 over the categories in it: equities and bonds come back in as 88 and 12, the metals kept out", (() => {
    const d = Start.fresh("en");
    Settings.savePlan(d, [aim("equities", 90), aim("metals", 0, { in_plan: false }), aim("bonds", 10)]);
    const before = JSON.stringify(d);
    const unchanged = Start.keep(d, ["equities", "metals", "bonds"]) === false && JSON.stringify(d) === before; // the set the wallet has changes nothing
    Start.keep(d, ["equities", "metals"]); // the bonds leave
    const two = inPlan(d);
    Start.keep(d, ["equities", "metals", "bonds"]); // and come back
    return unchanged && two === "equities:100" && d.categories.metals.in_plan === false && d.categories.metals.target_pct === 0
      && inPlan(d) === "equities:88,bonds:12" && opens(d);
  })());
  ok("an account in the plan stays as it is when the set of categories changes, and its target is no part of the sum of the categories' shares", (() => {
    const d = Start.fresh("en", ["equities", "bonds"]);
    d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 0, in_plan: true, target_pct: 30 });
    Start.keep(d, ["equities", "metals", "bonds"]);
    return inPlan(d) === "equities:75,metals:15,bonds:10,a:30" && opens(d);
  })());

  // a wallet the settings left with a bucket of the category's name taken, or with a bucket already, brings no second one
  const taken = Start.fresh("pl", ["equities"]);
  taken.buckets.Kruszce = { category: "equities" };
  taken.buckets.Obligacje = { category: "equities" };
  Start.keep(taken, ["equities", "metals", "bonds"]);
  ok("a bucket of the category's name which is taken by another is no reason for a second one, as in the settings: the category has none then", !Object.values(taken.buckets).some(b => b.category === "metals")
    && !Object.values(taken.buckets).some(b => b.category === "bonds") && Object.keys(taken.categories).join() === "equities,metals,bonds");

  // the refusals of the list, those of `fresh`, and nothing is changed by one
  const fixed = filled("pl", ["equities"]);
  const fixedText = text(fixed);
  const choice = (r, language, key) => r.key === "err_value_choice" && r.vars.field === I18N.t(language, key);
  ok("a category it does not know, any text or number in its place and one given twice are refused as fresh refuses them, in the words of the wallet's language, and change nothing",
    ["gems", "toString", "__proto__", "Equities", "", null, 5, {}, ["equities"]].every(c => choice(keepKey(fixed, [c]), "pl", "col_category"))
    && choice(keepKey(fixed, ["equities", "gems"]), "pl", "col_category")
    && IDS.every(c => { const r = keepKey(fixed, [c, c]); return r.key === "err_start_twice" && r.vars.category === I18N.t("pl", `cat_${c}`); })
    && text(fixed) === fixedText);
  ok("anything but a list in the place of one is refused: null, a text, a number, an object", [null, "equities", 3, {}, { 0: "equities", length: 1 }, true]
    .every(c => choice(keepKey(fixed, c), "pl", "col_category")) && text(fixed) === fixedText);
  ok("a refusal for a category it does not know comes before any change: a good category in the same list does not come in", (() => {
    const d = Start.fresh("en", ["equities"]);
    const before = text(d);
    return keepKey(d, ["equities", "metals", "gems"]).key === "err_value_choice" && text(d) === before;
  })());
  ok("a list which is left out is all the known categories", (() => { const d = Start.fresh("en", ["metals"]); return Start.keep(d) === true && same(Object.keys(d.categories), IDS) && Start.keep(d) === false; })());

  // the rounding is the one of fresh, on the targets which leave something over
  ok("what the rounding leaves over goes to the first in a change too: 1, 1, 1 give 34, 33, 33 from one category, and 1, 1, 4 give 16, 17, 67",
    same(sharesOf([1, 1, 1], IDS, ["metals"]), [34, 33, 33]) && same(sharesOf([1, 1, 4], IDS, ["bonds"]), [16, 17, 67]) && same(sharesOf([1, 1, 1], ["equities", "bonds"], ["metals"]), [50, 50]));
}

// ---------------------------------------------------------------- what a wallet holds
{
  const d = Start.fresh("en", IDS);
  const held = Start.contents(d);
  ok("a wallet of nothing holds nothing: each category with no instrument, no account, no transaction, a net worth of 0, and is empty",
    same(held, { categories: [{ category: "equities", instruments: 0 }, { category: "metals", instruments: 0 }, { category: "bonds", instruments: 0 }],
      instruments: 0, parts: ["cash", "emergency", "loan"], accounts: 0, transactions: 0, empty: true, net_worth: 0, prices: { missing: 0, askable: 0, first: null } })
    && same(Start.contents(Start.fresh("en", [])), { categories: [], instruments: 0, parts: ["cash", "emergency", "loan"], accounts: 0, transactions: 0, empty: true, net_worth: 0,
      prices: { missing: 0, askable: 0, first: null } }));
  const e = Start.fresh("en", IDS);
  e.assets.push(WalletFile.instrument({ id: "w", name: "W", category: "equities", bucket: "Equities", currency: "EUR", opening_quantity: 2, price: 10 }),
    WalletFile.instrument({ id: "m", name: "M", category: "metals", bucket: "Metals", currency: "EUR", opening_quantity: 1, price: 5 }),
    WalletFile.instrument({ id: "n", name: "N", category: "metals", bucket: "Metals", currency: "EUR" }));
  const some = Start.contents(e);
  ok("an instrument is counted in its category, sold out or not, and is a wallet no longer empty", same(some.categories.map(c => c.instruments), [1, 2, 0]) && some.empty === false
    && some.net_worth === 25);
  const f = Start.fresh("en", IDS);
  f.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 3 });
  const g = Start.fresh("en", IDS);
  g.transactions.push({ id: "t", date: "2026-01-01", asset_id: "none", type: "buy", quantity: 1, price: 1, fee: 0, note: "" });
  ok("an account alone, or a transaction alone, is something too", Start.contents(f).empty === false && Start.contents(f).accounts === 1 && Start.contents(f).net_worth === 3
    && Start.contents(g).empty === false && Start.contents(g).transactions === 1);
  const ex = Start.contents(example());
  ok("the example holds what it holds: its categories in order, its accounts and transactions", same(ex.categories.map(c => c.category), ["equities", "metals", "bonds"])
    && ex.accounts === example().cash.length && ex.transactions === example().transactions.length && ex.empty === false && ex.categories.every(c => c.instruments >= 0)
    && ex.categories.reduce((s, c) => s + c.instruments, 0) === example().assets.length);
}

// ---------------------------------------------------------------- what the prices of a project say
{
  const ON = "2026-06-15"; // a day made up: nothing here depends on the real one
  const prices = (d) => Start.contents(d, ON).prices;
  let n = 0;
  /** An instrument of the shares, held (1 piece) and priced (1) unless the fields say otherwise. */
  const piece = (fields) => WalletFile.instrument({ id: `i${++n}`, name: `I${n}`, category: "equities", bucket: "Equities", currency: "EUR", opening_quantity: 1, price: 1, ...fields });
  const metal = (fields) => piece({ category: "metals", bucket: "Metals", ...fields });
  const wallet = (assets, ids = IDS) => { const d = Start.fresh("en", ids); d.assets.push(...assets); return d; };
  const nothing = { missing: 0, askable: 0, first: null };

  ok("a project with no instrument has no price missing and none to ask about, in any set of categories", SETS.every(set => same(prices(Start.fresh("en", set)), nothing)));
  ok("the shares without a price are counted: a held share at 0 has none, one at a price has, whatever its symbol", same(prices(wallet([piece({ price: 0 }), piece({ price: 0 }), piece({ price: 4 })])), { missing: 2, askable: 0, first: null }));
  ok("a share is asked about when it has a symbol, priced or not, and not when it has none",
    same(prices(wallet([piece({ price: 5, price_symbol: "AAA.US" }), piece({ price: 0, price_symbol: "BBB.US" }), piece({ price: 0 }), piece({ price: 5 })])), { missing: 2, askable: 2, first: "equities" }));
  ok("a text which is no symbol is not asked about", same(prices(wallet([piece({ price: 0, price_symbol: "no symbol!" })])), { missing: 1, askable: 0, first: null }));
  ok("a metal the service knows is asked about with no symbol (gold by its ticker), a metal of one's own is not", same(prices(wallet([metal({ ticker: "XAU", price: 0 }), metal({ ticker: "ZZZ", price: 0 })])), { missing: 2, askable: 1, first: "metals" })
    && same(prices(wallet([metal({ ticker: "XAG", price: 30 }), metal({ ticker: "ZZZ", price: 30 })])), { missing: 0, askable: 1, first: "metals" }));
  ok("an instrument which is not held is counted in neither: none bought, or all sold out",
    same(prices(wallet([piece({ opening_quantity: 0, price: 0, price_symbol: "AAA.US" }), piece({ opening_quantity: 0, price: 0 })])), nothing));
  {
    const d = wallet([piece({ id: "bought", opening_quantity: 0, price: 0, price_symbol: "AAA.US" }), piece({ id: "sold", opening_quantity: 3, price: 0, price_symbol: "BBB.US" })]);
    d.transactions.push({ id: "t1", date: "2026-01-01", asset_id: "bought", type: "buy", quantity: 2, price: 1, fee: 0, note: "" },
      { id: "t2", date: "2026-01-02", asset_id: "sold", type: "sell", quantity: 3, price: 1, fee: 0, note: "" });
    ok("held is what the transactions leave: an instrument bought by a transaction is counted, one sold out by a transaction is not", same(prices(d), { missing: 1, askable: 1, first: "equities" }));
  }
  ok("the category to ask first is the first of the wallet which has an instrument to ask about, not that of the first instrument",
    same(prices(wallet([piece({ price: 0 }), metal({ ticker: "XAU" })])), { missing: 1, askable: 1, first: "metals" })
    && same(prices(wallet([metal({ ticker: "XAU" }), piece({ price_symbol: "AAA.US" })])), { missing: 0, askable: 2, first: "equities" }));
  {
    const polish = Start.fresh("en", ["bonds"], "PLN");
    const kind = Bonds.add(polish, { kind: "EDO", bought: "2025-01-10", units: 10 }, ON), counted = polish.assets.find(a => a.id === kind.id);
    Bonds.saveRates(polish, kind.id, [5.5]);
    counted.price = 0;
    const bare = Bonds.add(polish, { kind: "EDO", bought: "2025-02-10", units: 5 }, ON), plain = polish.assets.find(a => a.id === bare.id);
    plain.price = 0;
    ok("a Polish bond counted from its rates has a price whatever the price field holds, one with no rates and a price of 0 has none",
      Start.contents(polish, ON).net_worth > 0 && same(Start.contents(Start.fresh("en", ["bonds"], "PLN"), ON).prices, nothing) && same(prices(polish), { missing: 1, askable: 0, first: null })
      && polish.assets.find(a => a.id === counted.id).price === 0 && polish.assets.find(a => a.id === plain.id).price === 0);
    plain.price = 100;
    ok("a Polish bond with no rates is priced by the price entered (a new one is entered at 100)", same(prices(polish), nothing));
  }
  ok("a general bond at a price of 0 has none, at a price it has, and neither is asked about unless it has a symbol", (() => {
    const d = Start.fresh("en", ["bonds"], "EUR");
    Bonds.addGeneric(d, { type: "government", name: "Free", currency: "EUR", bought: "2026-01-05", units: 4, price: 0 }, ON);
    Bonds.addGeneric(d, { type: "corporate", name: "Paid", currency: "EUR", bought: "2026-01-05", units: 4, price: 98 }, ON);
    const was = prices(d);
    d.assets[1].price_symbol = "BND.US";
    return same(was, { missing: 1, askable: 0, first: null }) && same(prices(d), { missing: 1, askable: 1, first: "bonds" });
  })());
  ok("the numbers follow a download: a price which arrives takes the instrument out of the missing, and the net worth follows it", (() => {
    const d = wallet([piece({ price: 0, price_symbol: "AAA.US", opening_quantity: 2 })]);
    const before = Start.contents(d, ON), shares = d.assets[0];
    shares.price = 7;
    const after = Start.contents(d, ON);
    return before.prices.missing === 1 && before.net_worth === 0 && after.prices.missing === 0 && after.prices.askable === 1 && after.net_worth === 14;
  })());
  ok("the numbers follow a real download: a share and a gold typed on the day with no price are missing (one in the shares, one in the metals), and once the answers are taken nothing is missing, the prices are the newest closes and the net worth is the quantities at them", (() => {
    const d = wallet([]);
    Instruments.add(d, { name: "Nike", bucket: "Equities", currency: "EUR", ticker: "NYSE:NKE", opening_quantity: 3 }, ON);
    Instruments.add(d, { name: "Gold", bucket: "Precious metals", currency: "EUR", ticker: "XAU", unit: "oz", opening_quantity: 2 }, ON);
    const before = Start.contents(d, ON);
    const asked = PriceHistory.gaps(d, ON).list.filter(x => !x.skip && x.kind !== "rates");
    const rows = (x) => x.metal ? [["2025-09-10", null, "1900"], ["2025-09-17", null, "2000"]] : [["2025-09-10", null, "12"], ["2025-09-17", null, "12.5"]];
    PriceHistory.takeAll(d, asked.map(question => ({ question, rows: rows(question) })));
    const after = Start.contents(d, ON), [nike, gold] = d.assets;
    return same(before.prices, { missing: 2, askable: 2, first: "equities" }) && before.net_worth === 0 && asked.some(x => x.metal) && asked.some(x => !x.metal)
      && same(after.prices, { missing: 0, askable: 2, first: "equities" }) && nike.price === 12.5 && nike.price_updated === "2025-09-17" && gold.price === 2000 && gold.price_updated === "2025-09-17" && after.net_worth === 3 * 12.5 + 2 * 2000;
  })());
  ok("the number of instruments is all of them, sold out or without a price too", Start.contents(wallet([piece({ opening_quantity: 0 }), piece({ price: 0 }), metal({ ticker: "XAU" })]), ON).instruments === 3);
  ok("the net worth is counted on the day given, as the prices of a bond counted from its rates are: 100 a unit before it was bought, 105 a year on", (() => {
    const polish = Start.fresh("en", ["bonds"], "PLN"), made = Bonds.add(polish, { kind: "EDO", bought: "2025-03-02", units: 1 }, ON);
    Bonds.saveRates(polish, made.id, [5]);
    polish.assets[0].price = 0;
    const worth = (day) => Start.contents(polish, day).net_worth;
    return worth("2025-03-01") === 100 && worth("2025-06-01") === 101.25 && worth("2026-06-15") === 105 && Start.contents(polish, "2025-03-01").prices.missing === 0;
  })());
  ok("the prices of a wallet do not change what the rest of its contents say: the wallet with its numbers has the same categories, parts, accounts and net worth as without them", (() => {
    const d = wallet([piece({ price: 3, price_symbol: "AAA.US" }), metal({ ticker: "XAU", price: 0 })]);
    const held = Start.contents(d, ON), { prices: _, instruments, ...rest } = held;
    return same(Object.keys(held), ["categories", "instruments", "parts", "accounts", "transactions", "empty", "net_worth", "prices"])
      && same(rest, { categories: [{ category: "equities", instruments: 1 }, { category: "metals", instruments: 1 }, { category: "bonds", instruments: 0 }], parts: ["cash", "emergency", "loan"],
        accounts: 0, transactions: 0, empty: false, net_worth: 3 }) && instruments === 2;
  })());
  ok("the example has every instrument priced, and the service can be asked about its two metals (gold and silver) alone: its shares carry no symbol, its bond has the price it was entered with",
    same(prices(example()), { missing: 0, askable: 2, first: "metals" }));
}

// ---------------------------------------------------------------- the parts of a project
{
  const PARTS = [...Parts.ids];
  const text = (d) => JSON.stringify(d);
  const keepKey = (d, categories, parts) => refused(() => Start.keep(d, categories, parts));
  const choice = (r, language) => r.key === "err_value_choice" && r.vars.field === I18N.t(language, "col_part");
  /** A wallet of the parts in `list` which holds, in each of them, the one thing named; nothing else. */
  const holding = (list, what) => {
    const d = Start.fresh("en", IDS, "EUR", list);
    ({
      account: () => d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 0 }),
      movement: () => d.cash_log.push({ id: "m", date: "2026-01-02", account_id: "a", amount: 1, note: "" }),
      fund: () => d.cash.push({ id: "a", name: "A", role: "emergency", currency: "EUR", amount: 0 }),
      fundMovement: () => { d.cash.push({ id: "a", name: "A", role: "emergency", currency: "EUR", amount: 0 }); d.cash_log.push({ id: "m", date: "2026-01-02", account_id: "a", amount: 1, note: "" }); },
      target: () => { d.settings.emergency_target = 1; },
      expenses: () => { d.settings.monthly_expenses = 1; },
      prepay: () => d.cash.push({ id: "a", name: "A", role: "prepay", currency: "EUR", amount: 0 }),
      home: () => d.cash.push({ id: "a", name: "A", role: "home", currency: "EUR", amount: 0 }),
      price: () => { d.house.purchase_price = 1; },
      value: () => { d.house.value = 1; },
      deposit: () => { d.house.deposit_paid = 1; },
      amount: () => { d.mortgage.amount = 1; },
      payment: () => { d.mortgage.bank_payment = 1; },
      event: () => d.mortgage.events.push({ id: "e", date: "2027-01-01", type: "payment", amount: 1 }),
    })[what]();
    return d;
  };
  const HELD = [["account", "cash"], ["movement", "cash"], ["fund", "emergency"], ["fundMovement", "emergency"], ["target", "emergency"], ["expenses", "emergency"],
    ["prepay", "cash"], ["prepay", "loan"], ["home", "cash"], ["home", "loan"], ["price", "loan"], ["value", "loan"], ["deposit", "loan"], ["amount", "loan"],
    ["payment", "loan"], ["event", "loan"]];

  // fresh
  const wrong = [];
  for(const language of LANGUAGES) for(const set of SETS) for(const list of LISTS) for(const given of [list, [...list].reverse()]) {
    const d = Start.fresh(language, set, "EUR", given), full = Start.fresh(language, set);
    const name = `${language} ${set.join() || "none"} ${list.join() || "none"}`;
    if(!same(d.parts, list)) wrong.push(`${name}: parts ${d.parts}`);
    if(text({ ...d, parts: 0 }) !== text({ ...full, parts: 0 })) wrong.push(`${name}: not the wallet of all parts but for the list`);
    if(!opens(d) || !Start.contents(d).empty || !same(Start.contents(d).parts, list)) wrong.push(`${name}: does not open empty`);
  }
  ok("for every set of categories, in every language and each list of parts, in both orders: the wallet is the one of all three parts but for the list, which stands in the app's order, and it opens and holds nothing",
    !wrong.length, wrong.slice(0, 5).join("\n       "));
  ok("without a list of parts a new wallet keeps all three, an empty list keeps none, and a base currency goes with either", same(Start.fresh("pt", IDS).parts, PARTS)
    && same(Start.fresh("pt", IDS, "PLN").parts, PARTS) && same(Start.fresh("pt", IDS, "USD", []).parts, []) && Start.fresh("pt", IDS, "USD", []).settings.base_currency === "USD"
    && same(Start.fresh("pt", IDS, "EUR", undefined).parts, PARTS) && text(Start.fresh("en", IDS)) === text(Start.fresh("en", IDS, "EUR", PARTS)));
  ok("a project which keeps no part holds no account and no home: nothing but the categories and the budget", (() => {
    const d = Start.fresh("en", IDS, "EUR", []);
    return d.cash.length === 0 && d.cash_log.length === 0 && d.house.purchase_price === 0 && d.mortgage.amount === 0 && d.mortgage.events.length === 0 && !WalletFile.check(d).length;
  })());

  // the refusals of the list of parts: those of the categories' kind, in the wallet's language
  const bad = [["garden"], ["Cash"], ["constructor"], ["__proto__"], [""], [null], [5], [{}], [["cash"]], ["cash", "garden"], ["garden", "cash"]];
  ok("a part the app does not know is refused, whatever it is called, by fresh and by keep, naming the field in the wallet's language, and nothing is changed",
    LANGUAGES.every(language => bad.every(list => {
      const d = Start.fresh(language, IDS), before = text(d);
      return choice(refused(() => Start.fresh(language, IDS, "EUR", list)), language) && choice(keepKey(d, IDS, list), language) && text(d) === before;
    })));
  ok("anything but a list of parts is refused: null, a text, a number, an object, true", [null, "cash", 3, {}, { 0: "cash", length: 1 }, true].every(list => {
    const d = Start.fresh("pl", IDS), before = text(d);
    return choice(refused(() => Start.fresh("pl", IDS, "EUR", list)), "pl") && choice(keepKey(d, IDS, list), "pl") && text(d) === before;
  }));
  ok("a part named twice is refused, naming it, wherever the two stand", PARTS.every(id => {
    const [other] = PARTS.filter(p => p !== id);
    return [[id, id], [id, other, id], [other, id, id]].every(list => {
      const d = Start.fresh("en", IDS), before = text(d);
      const r = keepKey(d, IDS, list);
      return r.key === "err_part_twice" && r.vars.part === I18N.t("en", Parts.nameKey(id)) && text(d) === before
        && refused(() => Start.fresh("en", IDS, "EUR", list)).key === "err_part_twice";
    });
  }));
  ok("every refusal of the parts has a text in every language with the same placeholders", LANGUAGES.every(l => ["err_part_twice", "err_part_holds", "err_part_off", "col_part"]
    .every(k => I18N.t(l, k) !== k && I18N.t(l, k).length > 6 && [...I18N.placeholders(I18N.t(l, k))].join() === [...I18N.placeholders(I18N.t("en", k))].join())));

  // keep: from any list to any other
  const moved = [];
  for(const language of LANGUAGES) for(const from of LISTS) for(const to of LISTS) for(const set of [IDS, ["metals"], []]) {
    const d = Start.fresh(language, set, "EUR", from), before = text(d);
    const changed = Start.keep(d, set, to);
    const name = `${language} ${set.join() || "none"} ${from.join() || "none"} -> ${to.join() || "none"}`;
    if(changed !== (from.join() !== to.join())) moved.push(`${name}: says ${changed}`);
    if(text(d) !== text(Start.fresh(language, set, "EUR", to))) moved.push(`${name}: not the wallet fresh makes`);
    if(from.join() === to.join() && text(d) !== before) moved.push(`${name}: changed what it keeps`);
  }
  ok("from any list of parts to any other, in every language, with any set of categories: the wallet is what fresh makes of the new list, and keep says it changed one only when the list did", !moved.length, moved.slice(0, 5).join("\n       "));
  ok("a list of parts which is left out is all the parts: a call without one brings back what was taken out", (() => {
    const d = Start.fresh("en", IDS, "EUR", ["cash"]);
    return Start.keep(d, IDS) === true && same(d.parts, PARTS) && Start.keep(d, IDS) === false;
  })());
  ok("a change of the categories and of the parts together is one call, and the wallet is that which fresh makes of both", (() => {
    const d = Start.fresh("en", ["metals"], "EUR", ["cash"]);
    return Start.keep(d, ["equities", "bonds"], ["emergency", "loan"]) === true && text(d) === text(Start.fresh("en", ["equities", "bonds"], "EUR", ["emergency", "loan"]));
  })());

  // a part which holds something does not go; the refusal names it and what holds it, and changes nothing, in a call which changes the categories too
  const held = [];
  for(const language of LANGUAGES) for(const [what, part] of HELD) {
    const d = holding(PARTS, what), before = text(d);
    const without = PARTS.filter(p => p !== part);
    const r = keepKey(d, IDS, without);
    const name = `${language} ${what}`;
    if(r.key !== "err_part_holds" || r.vars.part !== I18N.t("en", Parts.nameKey(part)) || !r.vars.what || text(d) !== before) held.push(`${name}: ${r.key ?? r}`);
    const both = keepKey(d, ["metals"], without);
    if(both.key !== "err_part_holds" || text(d) !== before) held.push(`${name}: with the categories, ${both.key ?? both}`);
    if(Start.contents(d).empty !== false) held.push(`${name}: still empty`);
    if(keepKey(d, IDS, PARTS) !== "none") held.push(`${name}: the list it has is refused`);
  }
  ok("a part which holds an account, a movement, a target, the monthly expenses, a prepayment or home account, a price, a value, a deposit, an amount, a payment or an event does not go: refused with err_part_holds naming the part and what holds it, in a call which changes the categories too, nothing changed",
    !held.length, held.slice(0, 5).join("\n       "));
  ok("what holds a part is named in the wallet's language", LANGUAGES.every(language => {
    const d = Start.fresh(language, IDS);
    d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 0 });
    const r = keepKey(d, IDS, ["emergency", "loan"]);
    return r.key === "err_part_holds" && r.vars.part === I18N.t(language, "tab_cash") && r.vars.what === `${I18N.t(language, "part_found_accounts").replace("{count}", "1")}`;
  }));
  ok("an account of the emergency fund holds the emergency part and not the cash: the cash goes while it is the only account, the emergency does not; an account of another role is the other way", (() => {
    const fund = holding(PARTS, "fund"), other = holding(PARTS, "account");
    const noCash = PARTS.filter(p => p !== "cash"), noFund = PARTS.filter(p => p !== "emergency");
    return keepKey(fund, IDS, noCash) === "none" && same(fund.parts, noCash)
      && keepKey(holding(PARTS, "fund"), IDS, noFund).key === "err_part_holds"
      && keepKey(other, IDS, noFund) === "none" && same(other.parts, noFund);
  })());
  ok("a prepayment or a home account holds the cash and the loan both, and no account of any role holds the part of a role it does not need", ["prepay", "home"].every(what => {
    const d = holding(PARTS, what);
    return keepKey(d, IDS, PARTS.filter(p => p !== "cash")).key === "err_part_holds" && keepKey(holding(PARTS, what), IDS, PARTS.filter(p => p !== "loan")).key === "err_part_holds"
      && keepKey(holding(PARTS, what), IDS, PARTS.filter(p => p !== "emergency")) === "none";
  }));
  ok("a part which held something goes once it holds nothing: an account removed, a payment back to 0", (() => {
    const d = holding(PARTS, "account"), e = holding(PARTS, "payment");
    d.cash.pop();
    e.mortgage.bank_payment = null;
    return Start.keep(d, IDS, ["emergency", "loan"]) === true && same(d.parts, ["emergency", "loan"]) && Start.keep(e, IDS, ["cash", "emergency"]) === true && same(e.parts, ["cash", "emergency"]);
  })());
  ok("a part which is not kept and a part which holds something cannot be told apart by the base currency: a wallet of no part is empty and may change it", (() => {
    const d = Start.fresh("en", IDS, "EUR", []);
    return Start.contents(d).empty === true && Start.base(d, "PLN") === true;
  })());
  ok("the part which leaves is taken out whole when it holds nothing: the home and the loan are what a new wallet has", (() => {
    const d = Start.fresh("en", IDS), plain = Start.fresh("en", IDS, "EUR", ["cash"]);
    d.house.deed_date = "2026-01-01";
    d.mortgage.rate_pct = 4;
    d.mortgage.term_months = 120;
    Start.keep(d, IDS, ["cash"]);
    return text(d) === text(plain);
  })());
}

// ---------------------------------------------------------------- what the project lacks
{
  const PARTS = [...Parts.ids];
  ok("a project which keeps everything the app knows lacks nothing, the example too", same(Start.lacks(Start.fresh("en", IDS)), { categories: [], parts: [] })
    && same(Start.lacks(example()), { categories: [], parts: [] }));
  ok("a wallet of no category and no part lacks all of them, in the app's order", same(Start.lacks(Start.fresh("en", [], "EUR", [])), { categories: IDS, parts: PARTS }));
  const wrong = [];
  for(const set of SETS) for(const list of LISTS) {
    const lacks = Start.lacks(Start.fresh("pl", set, "EUR", list));
    if(!same(lacks.categories, IDS.filter(c => !set.includes(c)))) wrong.push(`${set.join() || "none"}: categories ${lacks.categories}`);
    if(!same(lacks.parts, PARTS.filter(p => !list.includes(p)))) wrong.push(`${list.join() || "none"}: parts ${lacks.parts}`);
  }
  ok("for every set of categories and list of parts what is lacking is exactly what is not there, each kind in the app's order", !wrong.length, wrong.slice(0, 5).join("\n       "));
  ok("what the project lacks changes nothing in it, and what is brought in is no longer lacking", (() => {
    const d = Start.fresh("en", ["metals"], "EUR", ["cash"]), before = JSON.stringify(d);
    const first = Start.lacks(d);
    Start.keep(d, IDS, PARTS);
    return JSON.stringify(first) === JSON.stringify({ categories: ["equities", "bonds"], parts: ["emergency", "loan"] }) && JSON.stringify(Start.lacks(d)) === JSON.stringify({ categories: [], parts: [] })
      && JSON.stringify(Start.fresh("en", ["metals"], "EUR", ["cash"])) === before;
  })());
  ok("a category the app does not know in the wallet is no lack and no one's: the lack is of the known ones", (() => {
    const d = Start.fresh("en", IDS);
    d.categories.gems = { target_pct: 0, buy: false };
    return same(Start.lacks(d), { categories: [], parts: [] });
  })());
}

// ---------------------------------------------------------------- the base currency
{
  const BASES = ["EUR", "USD", "PLN"];
  const text = (d) => JSON.stringify(d);
  const plain = WalletFile.normalize({ version: WalletFile.FORMAT });
  const SUBSTITUTE = { USD: 1.1, PLN: 4.3 }; // units per 1 EUR, by hand: near the real rates, and no more than a stand-in
  /** The wallet as one in euros with the rates of a new wallet: what a wallet begun in another currency differs by is its currency and its substitute rate. */
  const asEuro = (d) => { const c = structuredClone(d); c.settings.base_currency = "EUR"; c.settings.fx = { ...plain.settings.fx }; return c; };
  const baseKey = (fn) => refused(fn).key ?? refused(fn);
  /** What a wallet may hold which keeps its base currency from changing: each a way of making a wallet of nothing hold something. */
  const HELD = [
    ["an instrument", d => d.assets.push(WalletFile.instrument({ id: "i", name: "I", category: "equities", bucket: "Equities", currency: "EUR" }))],
    ["an account", d => d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 0 })],
    ["a transaction", d => d.transactions.push({ id: "t", date: "2026-01-01", asset_id: "none", type: "buy", quantity: 1, price: 1, fee: 0, note: "" })],
    ["an emergency target", d => { d.settings.emergency_target = 1; }],
    ["monthly expenses", d => { d.settings.monthly_expenses = 1; }],
    ["a net income", d => { d.settings.net_income = 1; }],
    ["the price of a home", d => { d.house.purchase_price = 1; }],
    ["the value of a home", d => { d.house.value = 1; }],
    ["a deposit paid", d => { d.house.deposit_paid = 1; }],
    ["the amount of a loan", d => { d.mortgage.amount = 1; }],
    ["the payment of the contract", d => { d.mortgage.bank_payment = 1; }],
    ["an event of the loan", d => { d.mortgage.events.push({ id: "e", date: "2027-01-01", type: "payment", amount: 1 }); }],
  ];
  const bad = ["GBP", "usd", "Usd", "", " ", null, 5, {}, ["USD"], "constructor", "__proto__", "toString", true];

  const wrong = [];
  for(const language of LANGUAGES) for(const set of SETS) for(const currency of BASES) {
    const d = Start.fresh(language, set, currency), euro = Start.fresh(language, set), name = `${language} ${set.join() || "none"} ${currency}`;
    if(d.settings.base_currency !== currency) wrong.push(`${name}: the currency`);
    if(text(asEuro(d)) !== text(euro)) wrong.push(`${name}: not the euro wallet but for the currency and the rate`);
    if(currency === "EUR" ? text(d) !== text(euro) : d.settings.fx[currency] !== SUBSTITUTE[currency]) wrong.push(`${name}: the rate`);
    if(!opens(d) || !Start.contents(d).empty || Start.contents(d).net_worth !== 0) wrong.push(`${name}: does not open empty`);
  }
  ok("for every set of the known categories, in every language and each of the three currencies: the wallet is the euro one but for its currency and the substitute rate of the dollar (1.1; the zloty's, 4.3, is the usual one), opens and holds nothing",
    !wrong.length, wrong.slice(0, 5).join("\n       "));
  ok("a wallet begun with no currency is in euros, as it was", text(Start.fresh("pl", IDS)) === text(Start.fresh("pl", IDS, "EUR")) && Start.fresh("pl").settings.base_currency === "EUR"
    && Start.fresh("pl", IDS, undefined).settings.base_currency === "EUR");

  const changes = [];
  for(const language of LANGUAGES) for(const set of SETS) for(const from of BASES) for(const to of BASES) {
    const d = Start.fresh(language, set, from);
    const said = Start.base(d, to);
    if(text(d) !== text(Start.fresh(language, set, to))) changes.push(`${language} ${set.join() || "none"} ${from}→${to}: not the wallet begun in it`);
    if(said !== (from !== to)) changes.push(`${language} ${set.join() || "none"} ${from}→${to}: says ${said}`);
  }
  ok("for every set, language and pair of currencies: the base currency of a wallet of nothing changed is the wallet begun in that currency, to the character, and it says whether it changed", !changes.length, changes.slice(0, 5).join("\n       "));
  ok("the same currency changes nothing, in a wallet which holds something too, and says so", BASES.every(c => {
    const d = example();
    d.settings.base_currency = c;
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    const was = text(d);
    return Start.base(d, c) === false && text(d) === was;
  }));
  ok("the rates the service gave come first: a rate which is not the usual one of a new wallet stays the rate of the currency, as base and after, and a currency of the wallet's own stays", (() => {
    const d = Start.fresh("en", IDS);
    d.settings.fx.USD = 1.0943;
    d.settings.fx.PLN = 4.48;
    d.settings.fx.CHF = 0.95;
    const kept = () => d.settings.fx.USD === 1.0943 && d.settings.fx.PLN === 4.48 && d.settings.fx.CHF === 0.95;
    const steps = ["USD", "PLN", "EUR", "PLN", "USD"].map(c => (Start.base(d, c), kept() && d.settings.base_currency === c && opens(d)));
    return steps.every(Boolean);
  })());
  ok("the stand-in of a currency which stops being the base goes back to the usual rate of a new wallet: the dollar's 1.1 to 1.09, the zloty's stays the usual 4.3", (() => {
    const d = Start.fresh("en", IDS, "USD");
    const was = d.settings.fx.USD;
    Start.base(d, "PLN");
    const then = { USD: d.settings.fx.USD, PLN: d.settings.fx.PLN };
    Start.base(d, "EUR");
    return was === 1.1 && then.USD === 1.09 && then.PLN === 4.3 && d.settings.fx.USD === 1.09 && d.settings.fx.PLN === 4.3 && opens(d);
  })());
  ok("a rate typed or downloaded for a currency which becomes the base stays, as base and after: the dollar at 1.2 stays at 1.2", (() => {
    const d = Start.fresh("en", IDS);
    d.settings.fx.USD = 1.2;
    Start.base(d, "USD");
    const as = d.settings.fx.USD;
    Start.base(d, "EUR");
    return as === 1.2 && d.settings.fx.USD === 1.2;
  })());

  // held: refused, nothing changed
  const heldWrong = [];
  for(const [what, make] of HELD) for(const to of ["USD", "PLN"]) {
    const d = Start.fresh("en", IDS);
    make(d);
    const before = text(d);
    if(baseKey(() => Start.base(d, to)) !== "err_base_held" || text(d) !== before) heldWrong.push(`${what} → ${to}`);
    if(Start.contents(d).empty !== false) heldWrong.push(`${what}: still empty`);
    if(Start.base(d, "EUR") !== false || text(d) !== before) heldWrong.push(`${what}: the same currency`);
  }
  ok("a wallet which holds an instrument, an account, a transaction, a number of the budget, an amount of a home or of the loan keeps its base currency: refused with err_base_held, nothing changed, and it does not count as empty",
    !heldWrong.length, heldWrong.slice(0, 5).join(" | "));
  ok("the refusal is the same from every currency and for the example", BASES.every(from => BASES.filter(to => to !== from).every(to => {
    const d = example();
    d.settings.base_currency = from;
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    const before = text(d);
    return baseKey(() => Start.base(d, to)) === "err_base_held" && text(d) === before;
  })));
  ok("what the wallet held and no longer holds can be given another base currency: an account closed, a number of the budget back at 0", (() => {
    const d = Start.fresh("en", IDS);
    d.cash.push({ id: "a", name: "A", role: "other", currency: "EUR", amount: 0 });
    d.settings.net_income = 5;
    const first = baseKey(() => Start.base(d, "PLN"));
    d.cash.pop();
    const second = baseKey(() => Start.base(d, "PLN"));
    d.settings.net_income = 0;
    return first === "err_base_held" && second === "err_base_held" && Start.base(d, "PLN") === true && d.settings.base_currency === "PLN";
  })());
  ok("an empty value of a number of the loan or of the home is nothing, as a 0: a wallet with a payment of the contract left empty is still free to change its currency", (() => {
    const d = Start.fresh("en", IDS);
    d.mortgage.bank_payment = "";
    d.house.value = "0";
    return Start.base(d, "USD") === true && d.settings.base_currency === "USD";
  })());

  // what it refuses
  ok("a currency which is none of the three is refused, whatever it is called, in a wallet of nothing and one which holds something, naming the field; nothing changed",
    bad.every(c => [Start.fresh("en", IDS), example()].every(d => {
      const before = text(d), r = refused(() => Start.base(d, c));
      return r.key === "err_value_choice" && r.vars.field === I18N.t("en", "set_base_currency") && text(d) === before;
    })) && bad.filter(c => c !== undefined).every(c => refused(() => Start.fresh("en", IDS, c)).key === "err_value_choice")
    && refused(() => Start.base(Start.fresh("en", IDS), undefined)).key === "err_value_choice");
  ok("the refusals of the base currency are in the wallet's language and name the field in it, and every language has a text of its own for them", LANGUAGES.every(l => {
    const d = Start.fresh(l, IDS);
    const field = refused(() => Start.base(d, "GBP")).vars.field;
    d.assets.push(WalletFile.instrument({ id: "i", name: "I", category: "equities", bucket: Texts.categoryLabel(d, "equities"), currency: "EUR" }));
    return field === I18N.t(l, "set_base_currency") && I18N.t(l, "err_base_held") !== "err_base_held" && I18N.t(l, "err_base_held").length > 30
      && Texts.tr(d, "err_base_held") === I18N.t(l, "err_base_held") && refused(() => Start.base(d, "PLN")).key === "err_base_held";
  }));
  ok("a language which is no text is refused before the currency is looked at, as it was", refused(() => Start.fresh(null, IDS, "GBP")).vars.field === I18N.t("en", "set_language"));
  // the headings which named the euro name the currency the wallet counts in, written by the one rule: `Texts.tr` fills `{currency}` with the base currency
  const HEADINGS = ["col_value_base", "field_fee_base", "calc_amount", "col_amount_base", "field_purchase_price", "field_house_value", "field_deposit", "field_loan_amount",
    "field_bank_payment", "field_payment_base", "field_interest_part", "field_principal_part", "field_prepayment_amount", "sim_amount", "set_emergency_target",
    "set_monthly_expenses", "set_net_income", "set_min_prepayment", "bonds_total_base", "col_paid_base", "rec_bond_x", "set_alt_yield_help", "holdings_paid_help", "set_base_fixed"];
  ok("every heading which counts in the base currency names it, in every language and each currency, and leaves no {currency} behind: PLN for the zloty, USD for the dollar, EUR for the euro",
    LANGUAGES.every(l => BASES.every(c => HEADINGS.every(key => {
      const said = Texts.tr(Start.fresh(l, ["equities"], c), key);
      return said.includes(c) && !said.includes("{") && !BASES.filter(o => o !== c).some(o => said.includes(o));
    }))) && HEADINGS.every(key => LANGUAGES.every(l => I18N.t(l, key).includes("{currency}"))));
  ok("a text which is given a currency of its own names that one, not the base: the refusal to take the base currency out names it", (() => {
    const d = Start.fresh("en", ["equities"], "PLN");
    return Texts.tr(d, "err_currency_base", { currency: "USD" }).includes("USD") && Texts.tr(d, "err_currency_base").includes("PLN");
  })());
  ok("a wallet which is not empty is the only one which cannot be given a base currency: a fresh one of any set and of any currency can, to any other",
    SETS.every(set => BASES.every(from => BASES.every(to => (() => { const d = Start.fresh("en", set, from); Start.base(d, to); return d.settings.base_currency === to; })()))));
}

done();
