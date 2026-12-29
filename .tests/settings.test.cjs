// .tests/settings.test.cjs
//
// The settings view's save (Settings.save): its numbers and category targets, the categories of a wallet (taken
// out and brought in, the rows of their table, a wallet with any set of them), and the price service key
// (Settings.saveKey).
//
// In detail, what it holds: The settings' save, the categories of a wallet (taken out only when no instrument is in
// them, brought in with a bucket of their name, a wallet with any set of them), the price service key.
// Run: tonka test fortress_wallet   (or: node .tests/settings.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Advice, Bonds, Buckets, Categories, Instruments, Plan, PriceHistory, Settings, Transactions, Valuation, WalletFile, WalletHistory } = core;
const { example, asset, opens, refusal } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);
/** Percentages for every instrument of a bucket: the given ones, 0 for the others. */
const targets = (d, bucket, given) => Object.fromEntries(
  d.assets.filter(a => a.bucket === bucket).map(a => [a.id, given[a.id] || 0]));

// ---------------------------------------------------------------- settings
{
  const cats = (d, change = {}) => Object.entries(d.categories).map(([c, cfg]) => ({ category: c, target_pct: cfg.target_pct, buy: cfg.buy, ...(change[c] || {}) }));
  const d = example();
  Settings.save(d, { settings: { emergency_target: "5000", stale_days: 7.6 }, categories: cats(d) });
  ok("settings are saved, as numbers", d.settings.emergency_target === 5000 && d.settings.stale_days === 8);
  ok("a negative amount is refused", refusal(d => Settings.save(d, { settings: { emergency_target: -1 } })) === "err_value_min");
  ok("a share above 100% is refused", refusal(d => Settings.save(d, { settings: { prepay_share_pct: 150 } })) === "err_value_range");
  ok("text where a number belongs is refused", refusal(d => Settings.save(d, { settings: { net_income: "abc" } })) === "err_value_number");
  ok("category targets must add up to 100%", refusal(d => Settings.save(d, { categories: cats(d, { bonds: { target_pct: 0 } }) }))
    === "err_category_sum");
  ok("a later refusal keeps the earlier values from being saved", refusal(d => Settings.save(d, {
    settings: { emergency_target: 1 }, categories: cats(d, { bonds: { target_pct: 0 } }) })) === "err_category_sum");
}

// ---------------------------------------------------------------- the categories of a wallet
{
  const keys = (o) => Object.keys(o).join();
  /** The category table as the view sends it, with changes by category. */
  const table = (d, change = {}) => Settings.categoryRows(d).map(r => ({ ...r, ...(change[r.category] || {}) }));
  /** The bucket table as the view sends it, with changes by bucket. */
  const bucketRows = (d, change = {}) => Object.entries(d.buckets).map(([b, cfg]) => ({ old: b, name: b,
    category: cfg.category, share: cfg.target_pct_in_category ?? null, limit: cfg.max_pct_in_category ?? null,
    ...(change[b] || {}) }));
  const added = (name, category) => ({ old: null, name, category, share: null, limit: null });
  const save = (d, categories, buckets = null) => Settings.save(d, { categories, buckets });
  /** The bonds go, and the targets of the others add up again. */
  const noBonds = { bonds: { held: false }, equities: { target_pct: 85 } };
  /** The example with a purchase and a day of history, then without the instruments of a category. */
  const emptied = (category = "bonds") => {
    const d = example();
    Transactions.add(d, "webg", "buy", 1, 13, 0, "2026-01-05");
    WalletHistory.upsertSnapshot(d, "2026-01-05");
    d.assets = d.assets.filter(a => a.category !== category);
    return d;
  };

  const d = emptied();
  d.buckets.bonds.target_pct_in_category = 100;
  d.buckets.spare = { category: "bonds", target_pct_in_category: 0 };
  const record = () => JSON.stringify([d.assets, d.transactions, d.history]);
  const before = record();
  save(d, table(d, noBonds));
  ok("an empty category leaves the wallet, its buckets with it", keys(d.categories) === "equities,metals"
    && keys(d.buckets) === "fortress,sandbox,metals" && d.categories.equities.target_pct === 85,
    JSON.stringify([d.categories, d.buckets]));
  ok("the instruments, the transactions and the history stay as they were, that category's value in it too",
    record() === before && d.history[0].cat_bonds > 0);
  ok("and the wallet opens once written and read", opens(d)
    && keys(WalletFile.parse(WalletFile.serialize(d)).categories) === "equities,metals");

  const out = (d) => save(d, table(d, noBonds));
  const why = (start) => {
    try { out(start()); }
    catch(e) { return JSON.stringify(e.vars); }
  };
  /** The example with its bonds bought and sold again, nothing of them left. */
  const sold = () => {
    const e = example();
    Object.assign(asset(e, "edo0134"), { opening_quantity: 0, target_in_bucket: 0 });
    Transactions.record(e, { assetId: "edo0134", type: "buy", quantity: 10, price: 100, date: "2026-01-05" });
    Transactions.record(e, { assetId: "edo0134", type: "sell", quantity: 10, price: 100, date: "2026-02-05" });
    return e;
  };
  /** A wallet whose instrument of bonds stands in a bucket of another category. */
  const abroad = (start) => () => {
    const e = start();
    asset(e, "edo0134").bucket = "metals";
    return e;
  };
  const guest = () => {
    const e = emptied();
    asset(e, "webg").bucket = "bonds"; // an instrument of equities in a bucket of bonds
    return e;
  };
  ok("a category with an instrument held does not leave, named with how many there are", [example, abroad(example)]
    .every(start => refusal(out, start) === "err_category_in_use" && why(start) === '{"category":"Bonds","count":1}'),
    why(example));
  ok("nor one with an instrument sold out", Instruments.soldOut(sold(), asset(sold(), "edo0134"))
    && [sold, abroad(sold)].every(start => refusal(out, start) === "err_category_in_use"));
  ok("nor one with another category's instrument in its bucket", refusal(out, guest) === "err_category_in_use"
    && why(guest) === '{"category":"Bonds","count":1}', why(guest));

  /** The example without its bonds: no category, bucket or instrument of them. */
  const two = () => {
    const e = emptied();
    out(e);
    return e;
  };
  const bring = { bonds: { held: true, target_pct: 10, buy: true }, equities: { target_pct: 75 } };
  const e = two();
  e.settings.language = "pl";
  e.categories = { metals: e.categories.metals, equities: e.categories.equities };
  save(e, table(e, bring));
  ok("a known category comes in as the last one, with the row's target and buying", keys(e.categories) === "metals,equities,bonds"
    && JSON.stringify(e.categories.bonds) === '{"target_pct":10,"buy":true}', JSON.stringify(e.categories));
  ok("and with a bucket named after it in the wallet's language", keys(e.buckets) === "fortress,sandbox,metals,Obligacje"
    && JSON.stringify(e.buckets.Obligacje) === '{"category":"bonds"}' && opens(e), JSON.stringify(e.buckets));
  const taken = two();
  save(taken, [], bucketRows(taken, { sandbox: { name: "Bonds" } }));
  save(taken, table(taken, bring));
  ok("where a bucket of that name stands, it comes in without a bucket", keys(taken.categories) === Categories.ids.join()
    && keys(taken.buckets) === "fortress,Bonds,metals" && taken.buckets.Bonds.category === "equities", JSON.stringify(taken.buckets));
  const given = two();
  save(given, table(given, bring), [...bucketRows(given), added("treasuries", "bonds")]);
  ok("a new bucket in a category coming in is taken", given.buckets.treasuries?.category === "bonds" && opens(given));
  ok("and the category gets no second one", Buckets.of(given, "bonds").join() === "treasuries", JSON.stringify(given.buckets));

  ok("the targets of the categories which stay add up to 100%, that of one going does not count",
    refusal(d => save(d, table(d, { bonds: { held: false } })), emptied) === "err_category_sum" && refusal(out, emptied) === null);
  ok("and so do the targets of those which come", refusal(d => save(d, table(d, { bonds: bring.bonds })), two) === "err_category_sum");
  const bare = example();
  bare.assets = [];
  save(bare, table(bare, { equities: { held: false }, metals: { held: false }, bonds: { held: false } }));
  ok("with every category going there is no sum to hold", keys(bare.categories) === "" && keys(bare.buckets) === "" && opens(bare),
    JSON.stringify([bare.categories, bare.buckets]));

  const extra = (row) => (d) => save(d, [...table(d).filter(r => r.category !== row.category), row]);
  ok("a category the app does not know does not come in", refusal(extra({ category: "gems", held: true, target_pct: 0 }), two)
    === "err_value_choice");
  ok("a row without a word on holding, of a category the wallet lacks, is refused",
    refusal(extra({ category: "bonds", target_pct: 0, buy: false }), two) === "err_value_choice");
  // a file may hold a bucket and an instrument of a category it lacks: the row leaves them be
  const passed = two();
  passed.buckets.stray = { category: "bonds" };
  passed.assets.push({ ...asset(example(), "edo0134"), bucket: "stray" });
  extra({ category: "bonds", held: false, target_pct: 50, buy: true })(passed);
  ok("one which says the category is not held is passed over", keys(passed.categories) === "equities,metals"
    && keys(passed.buckets) === "fortress,sandbox,metals,stray");

  const skipped = emptied();
  save(skipped, table(skipped, noBonds), bucketRows(skipped, { bonds: { name: "other", share: 500 }, sandbox: { limit: 10 } }));
  ok("the bucket table's row of a bucket going with its category is passed over", keys(skipped.buckets) === "fortress,sandbox,metals"
    && skipped.buckets.sandbox.max_pct_in_category === 10, JSON.stringify(skipped.buckets));
  const spare = () => {
    const x = emptied();
    x.buckets.metals.target_pct_in_category = 100;
    x.buckets.spare = { category: "metals", target_pct_in_category: 0 };
    return x;
  };
  ok("a bucket moved into a category going is refused",
    refusal(d => save(d, table(d, noBonds), bucketRows(d, { spare: { category: "bonds" } })), spare) === "err_value_choice");

  const shown = (d) => JSON.stringify(Settings.categoryRows(d).map(r => [r.category, r.held, r.target_pct, r.buy]));
  ok("the category table of the example: its three categories, held, with their targets and buying",
    shown(example()) === '[["equities",true,75,true],["metals",true,15,false],["bonds",true,10,false]]', shown(example()));
  const turned = { ...example(), categories: { bonds: { target_pct: "40", buy: false }, equities: { target_pct: 60, buy: true } } };
  ok("the wallet's categories stand in its order, one it lacks after them, not held, with 0 and not bought",
    shown(turned) === '[["bonds",true,40,false],["equities",true,60,true],["metals",false,0,false]]', shown(turned));
  const none = { ...example(), categories: {} };
  ok("a wallet without a category is shown the three known ones, in their order",
    shown(none) === '[["equities",false,0,false],["metals",false,0,false],["bonds",false,0,false]]', shown(none));

  const sets = Array.from({ length: 2 ** Categories.ids.length }, (_, bits) => Categories.ids.filter((_, i) => bits >> i & 1));
  /** The example holding these categories alone, all bought, every instrument with a price symbol. */
  const only = (set) => {
    const x = example();
    x.categories = Object.fromEntries(set.map(c => [c, { target_pct: 100 / set.length, buy: true }]));
    x.buckets = Object.fromEntries(Object.entries(x.buckets).filter(([, b]) => set.includes(b.category)));
    x.assets = x.assets.filter(a => set.includes(a.category))
      .map(a => ({ ...a, price_symbol: a.category === "metals" ? "" : a.id.toUpperCase() + ".US" }));
    return x;
  };
  const broken = sets.flatMap(set => {
    try {
      const x = WalletFile.parse(WalletFile.serialize(only(set)));
      const sum = Valuation.summary(x);
      Advice.recommendations(x, "2026-03-11");
      const plan = Plan.contribution(x, 1000, false, 0);
      const questions = [PriceHistory.questions(x, "2026-01-05"), PriceHistory.gaps(x, "2026-03-11").list]
        .map(list => new Set(list.filter(q => q.asset_id && !q.skip).map(q => q.asset_id)));
      WalletHistory.upsertSnapshot(x, "2026-03-11");
      const day = x.history.find(h => h.date === "2026-03-11");
      const snapshot = Object.keys(day).filter(k => k.startsWith("cat_")).map(k => k.slice(4));
      // what the plan splits among the categories: all of the amount where there is one
      const planned = plan.lines.reduce((a, l) => a + l.base, 0);
      const fine = Object.keys(sum.categories).join() === set.join() && Number.isFinite(sum.net_worth)
        && snapshot.join() === set.join() && Math.abs(planned - (set.length ? 1000 : 0)) < 0.01 && opens(x)
        && questions.every(asked => asked.size === x.assets.length);
      return fine ? [] : [`${set.join("+") || "none"}: ${JSON.stringify([sum.categories, snapshot, planned])}`];
    }
    catch(e) { return [`${set.join("+") || "none"}: ${e.message}`]; }
  });
  ok("a wallet with any set of the three categories, none too, opens, is valued, advised and planned, asks about its "
    + "prices and takes a snapshot", sets.length === 8 && !broken.length, broken.join("; "));
}

// ---------------------------------------------------------------- the key of the price service
{
  const keyed = () => {
    const d = example();
    d.settings.price_api_key = "KEPT-KEY.001";
    return d;
  };
  const d = keyed();
  Settings.saveKey(d, "  Ab12_cd-34.Ef \n");
  ok("a key is saved trimmed", d.settings.price_api_key === "Ab12_cd-34.Ef" && opens(d), d.settings.price_api_key);
  Settings.saveKey(d, "   ");
  ok("an empty one removes it", d.settings.price_api_key === "" && opens(d));
  const why = (text) => refusal(d => Settings.saveKey(d, text), keyed);
  ok("a key has 8 to 128 characters", why("a".repeat(7)) === "err_price_key" && why("a".repeat(129)) === "err_price_key"
    && why("a".repeat(8)) === null && why("a".repeat(128)) === null);
  ok("letters, digits, dots, dashes and underscores only", ["abcd efgh", "abcdefg&h", "abcdefg/h", "abcdefgh=", "abcdéfgh",
    "ąbcdefgh", "abcd\nefgh", "••••WXYZ"].every(text => why(text) === "err_price_key"));
  ok("what is no text is refused, and removes nothing", [null, undefined, 12345678, ["abcdefgh"]]
    .every(text => why(text) === "err_price_key"));
  {
    // what was asked of the service was asked with a key: another key (the removal too) asks it all again, the same one nothing
    const remembered = () => { const e = keyed(); e.assets.forEach(a => { a.price_asked = { days: ["2025-01-06", "2026-02-13"] }; }); return e; };
    const asked = (e) => e.assets.map(a => JSON.stringify(a.price_asked));
    const e = remembered();
    Settings.saveKey(e, "KEPT-KEY.001");
    ok("the key saved again as it is leaves what was asked about", asked(e).every(text => text === '{"days":["2025-01-06","2026-02-13"]}')
      && e.assets.length > 3 && JSON.stringify(e) === JSON.stringify(remembered()));
    Settings.saveKey(e, "  KEPT-KEY.001\n");
    ok("and so does the same one with spaces round it", asked(e).every(text => text.includes("2026-02-13")));
    Settings.saveKey(e, "ANOTHER-KEY.002");
    ok("another key makes every instrument forget what was asked about, so the next download asks it all again",
      asked(e).every(text => text === "{}") && e.settings.price_api_key === "ANOTHER-KEY.002" && opens(e), asked(e).join());
    const f = remembered();
    Settings.saveKey(f, "");
    ok("so does the removal of the key", asked(f).every(text => text === "{}") && f.settings.price_api_key === "" && opens(f));
    const g = remembered();
    const refusedBefore = JSON.stringify(g);
    let thrown = null;
    try { Settings.saveKey(g, "short"); } catch(error) { thrown = error.key; }
    ok("a key refused leaves what was asked about", thrown === "err_price_key" && JSON.stringify(g) === refusedBefore);
  }
  const shown = (key) => Settings.shownKey({ settings: { price_api_key: key } });
  ok("a key is shown covered but for its last four characters", shown("SECRET0123456789WXYZ") === "••••WXYZ"
    && shown("12345678") === "••••5678" && shown("a".repeat(124) + "WXYZ") === "••••WXYZ");
  ok("without a key nothing is shown, and one too short to be saved is covered whole", shown("") === ""
    && shown(undefined) === "" && shown("abc") === "••••" && shown("abcdefg") === "••••");
  ok("the key a click's question is sent with is the one saved, whole, and none where there is none", Settings.keyOf({ settings: { price_api_key: "SECRET0123456789WXYZ" } }) === "SECRET0123456789WXYZ"
    && Settings.keyOf({ settings: { price_api_key: "" } }) === "" && Settings.keyOf({ settings: { price_api_key: null } }) === "" && Settings.keyOf({ settings: {} }) === "");
  ok("showing it changes nothing", (() => {
    const e = keyed(), before = JSON.stringify(e);
    return Settings.shownKey(e) === "••••.001" && JSON.stringify(e) === before;
  })());
}

// ---------------------------------------------------------------- the base currency is no setting of the form
{
  const { Start } = core;
  ok("a save which names the base currency saves the rest and leaves the currency as it was: it is chosen once, with `Start.base`, not by the settings", ["EUR", "USD", "PLN"].every(base => {
    const d = Start.fresh("en", ["equities"], base);
    Settings.save(d, { settings: { base_currency: base === "PLN" ? "EUR" : "PLN", emergency_target: 123, fx: { USD: 9 }, language: "pl" } });
    return d.settings.base_currency === base && d.settings.emergency_target === 123 && d.settings.fx.USD !== 9 && d.settings.language !== "pl" && opens(d);
  }));
  ok("the settings a save may change are numbers: neither the currency nor the rates nor the language is among them", (() => {
    const d = example(), before = JSON.stringify(d.settings);
    Settings.save(d, { settings: { base_currency: "USD", fx: { USD: 9 }, language: "pl", theme: "dark", price_api_key: "x" } });
    return JSON.stringify(d.settings) === before;
  })());
}

done();
