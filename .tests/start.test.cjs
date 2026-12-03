// .tests/start.test.cjs
//
// A wallet which holds nothing (scripts/core/wallet/start.js): the one `Start.fresh` makes for every set of
// categories and every language (their order, their buckets, their targets brought to 100, the budget at 0), that it
// is the wallet the settings make by bringing the categories into an empty one, what it refuses, and what
// `Start.contents` says a wallet holds as it is filled in.
// Run: tonka test fortress_wallet   (or: node .tests/start.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { APP, CORE_FILES, loadCore } = require("../tools/wallet.cjs");

const core = loadCore();
const { Categories, I18N, Rules, Settings, Start, Texts, WalletFile } = core;
const { ok, done, helpers } = require("./check.cjs");
const { example, opens } = helpers(core);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LANGUAGES = Object.keys(I18N.languages());
const IDS = [...Categories.ids];

/** Every set of the known categories, each in the order of the app and in the reverse of it. */
const SETS = Array.from({ length: 1 << IDS.length }, (_, mask) => IDS.filter((_, i) => mask & (1 << i)));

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
    if(!Object.entries(d.categories).every(([c, v]) => v.buy === BUY[c] && Object.keys(v).join() === "target_pct,buy")) wrong.push("which are bought");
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
    same(Start.fresh("en", ["equities", "bonds"]).categories, { equities: { target_pct: 88, buy: true }, bonds: { target_pct: 12, buy: false } })
    && Start.fresh("en", ["bonds", "metals"]).categories.metals.target_pct === 60 && Start.fresh("en", ["bonds", "metals"]).categories.bonds.target_pct === 40
    && Start.fresh("en", ["metals"]).categories.metals.target_pct === 100 && same(d.categories.equities, { target_pct: 88, buy: true }));
  ok("without a list every known category is chosen, with an empty one none", same(Object.keys(Start.fresh("pl").categories), IDS)
    && same(Start.fresh("pl").categories, WalletFile.normalize({ version: WalletFile.FORMAT }).categories) && same(Start.fresh("pl", []).categories, {})
    && same(Start.fresh("pl", []).buckets, {}));
  ok("the order of the list does not matter: the same set in any order is the same wallet", SETS.every(set => same(Start.fresh("pt", set), Start.fresh("pt", [...set].reverse()))));

  // what it holds, and what it does not
  const empty = Start.fresh("pt", IDS);
  const plain = WalletFile.normalize({ version: WalletFile.FORMAT });
  ok("it holds nothing: no instrument, account, transaction, price, history or loan, and a budget of 0",
    ["assets", "cash", "cash_log", "transactions", "history"].every(k => empty[k].length === 0) && same(empty.prices, {}) && same(empty.fx_history, {})
    && same(empty.bond_years, {}) && empty.mortgage.amount === 0 && empty.mortgage.events.length === 0 && empty.house.value === 0 && empty.house.purchase_price === 0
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
      categories: set.map(c => ({ category: c, held: true, target_pct: targets[c], buy: BUY[c] })) });
    return w;
  };
  ok("it is the wallet which the settings make of an empty one by bringing the categories in (the one rule for it), in every language",
    LANGUAGES.every(language => SETS.every(set => JSON.stringify(Start.fresh(language, set)) === JSON.stringify(settled(language, set)))));
  const taken = settled("en", ["metals"]);
  taken.categories = {};
  Settings.save(taken, { categories: [{ category: "bonds", held: true, target_pct: 100, buy: false }] });
  ok("a category which comes in later by the settings comes in as it does here: the same bucket, the same shape", same(taken.buckets, { [I18N.t("en", "cat_metals")]: { category: "metals" }, Bonds: { category: "bonds" } })
    && same(Start.fresh("en", ["bonds"]).buckets, { Bonds: { category: "bonds" } }));
}

// the known targets (75, 15, 10) never leave anything over when rounded, so the rule for what the rounding leaves is shown on a copy of
// the logic in which the known targets are others
/** The shares `Start.fresh` gives the three categories where the app's known targets are `targets` (equities, metals, bonds). */
function sharesOf(targets, chosen = IDS) {
  const ctx = vm.createContext({ console, URL, URLSearchParams, TextDecoder, DecompressionStream });
  for(const f of CORE_FILES) {
    let text = fs.readFileSync(path.join(APP, "scripts", "core", f), "utf8");
    if(f === "wallet/categories.js") IDS.forEach((id, i) => { text = text.replace(new RegExp(`(id: "${id}", name: "cat_${id}", target_pct: )[0-9]+`), `$1${targets[i]}`); });
    vm.runInContext(text, ctx, { filename: f });
  }
  const I18N2 = vm.runInContext("I18N", ctx);
  I18N2.use(I18N2.parseToml(fs.readFileSync(path.join(APP, "locales", "translations.toml"), "utf8")));
  const made = vm.runInContext("Start", ctx).fresh("en", chosen);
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

// ---------------------------------------------------------------- what a wallet holds
{
  const d = Start.fresh("en", IDS);
  const held = Start.contents(d);
  ok("a wallet of nothing holds nothing: each category with no instrument, no account, no transaction, a net worth of 0, and is empty",
    same(held, { categories: [{ category: "equities", instruments: 0 }, { category: "metals", instruments: 0 }, { category: "bonds", instruments: 0 }],
      accounts: 0, transactions: 0, empty: true, net_worth: 0 }) && same(Start.contents(Start.fresh("en", [])), { categories: [], accounts: 0, transactions: 0, empty: true, net_worth: 0 }));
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

done();
