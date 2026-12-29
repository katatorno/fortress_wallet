// .tests/settings.test.cjs
//
// The settings view's save (Settings.save): its numbers and the plan of its category targets, the categories of a wallet (taken
// out and brought in, the rows of their table, a wallet with any set of them), the plan of investing (Settings.savePlan, the
// button which levels its targets to 100, Settings.levelTargets, what takes an item of it away or brings one in), and the price
// service key (Settings.saveKey).
//
// In detail, what it holds: The settings' save, the categories of a wallet (taken out only when no instrument is in
// them, brought in with a bucket of their name, a wallet with any set of them), the plan of investing (its items, what is
// checked before anything is saved, the whole 100, the levelling of the targets in whole percents with the largest remainders,
// the targets of what stays after an item went, a category brought in), the price service key.
// The plan of investing: the items it holds, the targets brought to 100 (whole percents, the largest remainders), its save as a set which
// adds up to 100 and what refuses it, and what leaving it or being brought into it does to the targets.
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

/**
 * What the settings view sends for its category table (the rows of `Settings.categoryRows`, changed) with the rest of the form: one
 * call of `Settings.save`, the table's rows saying which categories the wallet has and the plan of the rows which are held, as the
 * view puts it.
 */
const send = (d, rows, more = {}) => Settings.save(d, { ...more, categories: rows.map(({ category, held }) => ({ category, held })),
  plan: rows.filter(r => r.held !== false && typeof r.in_plan === "boolean").map(r => ({ kind: "category", id: r.category, in_plan: r.in_plan, target_pct: r.target_pct, buy: r.buy })) });

// ---------------------------------------------------------------- settings
{
  const cats = (d, change = {}) => Settings.categoryRows(d).map(r => ({ ...r, ...(change[r.category] || {}) }));
  const d = example();
  send(d, cats(d), { settings: { emergency_target: "5000", stale_days: 7.6 } });
  ok("settings are saved, as numbers", d.settings.emergency_target === 5000 && d.settings.stale_days === 8);
  ok("a negative amount is refused", refusal(d => Settings.save(d, { settings: { emergency_target: -1 } })) === "err_value_min");
  ok("a share above 100% is refused", refusal(d => Settings.save(d, { settings: { prepay_share_pct: 150 } })) === "err_value_range");
  ok("text where a number belongs is refused", refusal(d => Settings.save(d, { settings: { net_income: "abc" } })) === "err_value_number");
  ok("category targets must add up to 100%", refusal(d => send(d, cats(d, { bonds: { target_pct: 0 } }))) === "err_category_sum");
  ok("a later refusal keeps the earlier values from being saved", refusal(d => send(d, cats(d, { bonds: { target_pct: 0 } }), {
    settings: { emergency_target: 1 } })) === "err_category_sum");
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
  const save = (d, categories, buckets = null) => send(d, categories, { buckets });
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
    && JSON.stringify(e.categories.bonds) === '{"target_pct":10,"buy":true,"in_plan":true}', JSON.stringify(e.categories));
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

// ---------------------------------------------------------------- the plan of investing
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** Rows of the plan as `savePlan` takes them: the in-plan categories and accounts of the example, a target each. */
  const cat = (id, target, more = {}) => ({ kind: "category", id, in_plan: true, target_pct: target, ...more });
  const acc = (id, target, more = {}) => ({ kind: "account", id, in_plan: true, target_pct: target, ...more });
  const plan = (d) => Settings.planItems(d).filter(i => i.in_plan).map(i => `${i.id}:${i.target_pct}`).join();
  const level = (...targets) => Settings.levelTargets(targets.map((t, i) => ({ kind: "category", id: `c${i}`, in_plan: true, target_pct: t }))).map(r => r.target_pct);

  // the items
  ok("the items of the plan are the wallet's categories in its order, then its accounts in the order of the list, each as stored: in the plan or not, its target, a category's buying", (() => {
    const d = example();
    d.categories.metals.in_plan = false; d.categories.metals.target_pct = 0;
    d.cash[1].in_plan = true; d.cash[1].target_pct = 5;
    return same(Settings.planItems(d), [
      { kind: "category", id: "equities", in_plan: true, target_pct: 75, buy: true }, { kind: "category", id: "metals", in_plan: false, target_pct: 0, buy: false },
      { kind: "category", id: "bonds", in_plan: true, target_pct: 10, buy: false },
      { kind: "account", id: "emergency", in_plan: false, target_pct: 0 }, { kind: "account", id: "prepay", in_plan: true, target_pct: 5 }, { kind: "account", id: "home", in_plan: false, target_pct: 0 }]);
  })());
  ok("an item with no key of the plan, as a wallet made in memory may hold it, is a category in the plan and an account outside it", (() => {
    const d = example();
    delete d.categories.metals.in_plan; delete d.cash[0].in_plan; delete d.cash[0].target_pct;
    return Settings.planItems(d).find(i => i.id === "metals").in_plan === true && Settings.planItems(d).find(i => i.id === "emergency").in_plan === false
      && Settings.planItems(d).find(i => i.id === "emergency").target_pct === 0;
  })());
  ok("the category table says which categories are in the plan: a category the wallet lacks is shown in it", same(Settings.categoryRows(example()).map(r => r.in_plan), [true, true, true])
    && same(Settings.categoryRows({ ...example(), categories: {} }).map(r => r.in_plan), [true, true, true])
    && (() => { const d = example(); d.categories.metals.in_plan = false; return same(Settings.categoryRows(d).map(r => r.in_plan), [true, false, true]); })());

  // levelling
  ok("targets are brought to 100 in proportion, in whole percents: 75, 15 and 10 stay as they are, 50 and 30 become 63 and 37, 1 and 2 become 33 and 67", same(level(75, 15, 10), [75, 15, 10])
    && same(level(50, 30), [63, 37]) && same(level(1, 2), [33, 67]) && same(level(5, 5), [50, 50]));
  ok("what the whole percents leave over goes to the largest remainders, the first of equal ones first: 10, 20 and 30 become 17, 33 and 50; 1, 1 and 1 become 34, 33 and 33; 1, 1, 1 and 1, 1, 1, 1 are 15 and 14 over seven",
    same(level(10, 20, 30), [17, 33, 50]) && same(level(1, 1, 1), [34, 33, 33]) && same(level(1, 1, 1, 1, 1, 1, 1), [15, 15, 14, 14, 14, 14, 14]) && same(level(2, 1, 1), [50, 25, 25]));
  ok("remainders which are equal in fact are equal whatever the noise of the division: 10, 25 and 25 become 17, 42 and 41, and 10, 40 and 25 become 14, 53 and 33", same(level(10, 25, 25), [17, 42, 41])
    && same(level(10, 40, 25), [14, 53, 33]) && same(level(5, 20, 50), [7, 27, 66]));
  ok("a target of 0 stays 0, and where they are all 0 the plan is divided equally", same(level(0, 5, 0, 5), [0, 50, 0, 50]) && same(level(0, 0, 0), [34, 33, 33]) && same(level(0), [100]) && same(level(7), [100]));
  ok("a target which is no number above 0 counts as 0: a negative one, a text, nothing, and one which is no finite number", same(level(-3, 5, 5), [0, 50, 50]) && same(level("abc", 5, 5), [0, 50, 50])
    && same(level(null, 5, 5), [0, 50, 50]) && same(level(Infinity, 5, 5), [0, 50, 50]) && same(level(NaN, 1), [0, 100]));
  ok("only the items in the plan are levelled: the rest are given back as they were, an empty plan is given back as it was, and the rows are new ones", (() => {
    const rows = [cat("a", 30), cat("b", 70, { in_plan: false }), acc("x", 30), cat("c", 0, { in_plan: false })];
    const frozen = JSON.stringify(rows);
    const out = Settings.levelTargets(rows);
    const none = Settings.levelTargets([cat("a", 5, { in_plan: false })]);
    return JSON.stringify(rows) === frozen && same(out.map(r => [r.id, r.in_plan, r.target_pct]), [["a", true, 50], ["b", false, 70], ["x", true, 50], ["c", false, 0]])
      && out.every((r, i) => r !== rows[i]) && same(none, [cat("a", 5, { in_plan: false })]) && same(Settings.levelTargets([]), []);
  })());
  ok("a target given as text counts as the number it reads as, one which is none or below 0 as 0", same(level("30", "70"), [30, 70]) && same(level(-5, 10), [0, 100]) && same(level("x", NaN, 4, null, undefined), [0, 0, 100, 0, 0]));
  ok("on 600 lists of targets the result adds up to exactly 100 in whole numbers, keeps a target of 0 at 0, is nowhere more than a percent from the exact share and keeps the order of the targets", (() => {
    let seed = 99; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for(let n = 0; n < 600; n++) {
      const t = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => rnd() < 0.25 ? 0 : Math.round(rnd() * 1000) / (rnd() < 0.5 ? 10 : 1));
      const r = level(...t), sum = t.reduce((a, b) => a + b, 0);
      if(r.reduce((a, b) => a + b, 0) !== 100 || !r.every(Number.isInteger)) return false;
      if(sum > 0 && !t.every((x, i) => (x !== 0 || r[i] === 0) && Math.abs(r[i] - x / sum * 100) < 1)) return false;
      if(t.some((x, i) => t.some((y, j) => x > y && r[i] < r[j]))) return false;
    }
    return true;
  })());

  // saving
  const hand = example;
  ok("a plan is saved: which items are in it, their targets, which categories are bought, categories and accounts together", (() => {
    const d = hand();
    Settings.savePlan(d, [cat("equities", 50, { buy: false }), cat("metals", 20, { buy: true }), cat("bonds", 0), acc("emergency", 30)]);
    return plan(d) === "equities:50,metals:20,bonds:0,emergency:30" && d.categories.equities.buy === false && d.categories.metals.buy === true && opens(d)
      && d.cash[0].in_plan === true && d.cash[0].target_pct === 30 && opens(WalletFile.parse(WalletFile.serialize(d)));
  })());
  ok("an item outside the plan is saved with a target of 0, whatever its row says, and stays in the wallet with its value", (() => {
    const d = hand(), worth = Valuation.summary(d).net_worth;
    Settings.savePlan(d, [cat("equities", 85), cat("metals", 40, { in_plan: false, buy: true }), cat("bonds", 15), acc("home", 9, { in_plan: false })]);
    return plan(d) === "equities:85,bonds:15" && d.categories.metals.in_plan === false && d.categories.metals.target_pct === 0 && d.categories.metals.buy === true
      && d.cash[2].in_plan === false && d.cash[2].target_pct === 0 && Valuation.summary(d).net_worth === worth && Valuation.summary(d).investments === Valuation.summary(hand()).investments;
  })());
  ok("nothing in the plan is a plan which is empty, and allowed: no sum is asked", (() => {
    const d = hand();
    Settings.savePlan(d, [cat("equities", 0, { in_plan: false }), cat("metals", 0, { in_plan: false }), cat("bonds", 0, { in_plan: false })]);
    return plan(d) === "" && opens(d) && Valuation.planRows(d).length === 0;
  })());
  ok("the targets of what is in the plan must add up to 100, the accounts' too: otherwise the plan is refused and nothing changes", refusal(d => Settings.savePlan(d, [cat("equities", 70), cat("metals", 15), cat("bonds", 10)])) === "err_category_sum"
    && refusal(d => Settings.savePlan(d, [acc("emergency", 10)])) === "err_category_sum" && refusal(d => Settings.savePlan(d, [cat("equities", 75), cat("metals", 15), cat("bonds", 10), acc("home", 1)])) === "err_category_sum"
    && refusal(d => Settings.savePlan(d, [cat("equities", 75), cat("metals", 15), cat("bonds", 10), acc("home", 10, { in_plan: false })])) === null);
  ok("a sum which is 100 to a thousandth is 100, one of 100.01 is not", refusal(d => Settings.savePlan(d, [cat("equities", 33.3), cat("metals", 33.3), cat("bonds", 33.4)])) === null
    && refusal(d => Settings.savePlan(d, [cat("equities", 33.3), cat("metals", 33.3), cat("bonds", 33.41)])) === "err_category_sum");
  ok("the sum says what it is: in every language the sentence says the plan and the sum", ["en", "pl", "pt"].every(l => {
    const text = core.I18N.t(l, "err_category_sum", { sum: "70" });
    return text.includes("70") && !/categor|kategori/i.test(text);
  }));
  const strange = [
    ["an item the wallet lacks", [cat("gems", 100)], "err_value_choice"],
    ["an account it lacks", [acc("nope", 100)], "err_value_choice"],
    ["a kind which is none", [{ kind: "house", id: "house", in_plan: true, target_pct: 100 }], "err_value_choice"],
    ["a row with no id", [{ kind: "category", in_plan: true, target_pct: 100 }], "err_value_choice"],
    ["a row which is no object", [null], "err_value_choice"],
    ["rows which are no list", { kind: "category" }, "err_value_choice"],
    ["a category named twice", [cat("equities", 50), cat("equities", 50), cat("metals", 0)], "err_plan_twice"],
    ["an account named twice", [acc("home", 50), acc("home", 50, { in_plan: false })], "err_plan_twice"],
    ["a target above 100", [cat("equities", 101)], "err_value_range"],
    ["a target below 0", [cat("equities", -1)], "err_value_range"],
    ["a target which is text", [cat("equities", "much")], "err_value_range"],
    ["a mark of the plan which is no yes or no", [{ ...cat("equities", 100), in_plan: "yes" }], "err_value_choice"],
    ["a mark of the plan which is missing", [{ kind: "category", id: "equities", target_pct: 100 }], "err_value_choice"],
  ];
  for(const [what, rows, key] of strange) ok(`${what} is refused with ${key}, and nothing changes`, refusal(d => Settings.savePlan(d, rows)) === key);
  ok("a refusal of a row after good ones changes none of them: the plan is saved whole or not at all", refusal(d => Settings.savePlan(d, [cat("equities", 100, { buy: false }), cat("metals", 0, { in_plan: false }), cat("gems", 0)])) === "err_value_choice"
    && refusal(d => Settings.savePlan(d, [cat("equities", 100), acc("home", 5), acc("home", 5)])) === "err_plan_twice");
  ok("the refusals name the item and the field in the wallet's language, in every language", ["en", "pl", "pt"].every(l => {
    const d = example(); d.settings.language = l;
    const said = (rows) => { try { Settings.savePlan(d, rows); } catch(e) { return core.I18N.t(l, e.key, e.vars); } return ""; };
    return said([cat("equities", 101)]).includes(core.Texts.categoryLabel(d, "equities")) && said([acc("home", 50), acc("home", 50)]).includes(d.cash[2].name)
      && said([{ ...cat("equities", 100), in_plan: "yes" }]).includes(core.I18N.t(l, "col_in_plan")) && said([cat("equities", 70)]).includes("70");
  }));
  ok("an item the rows leave out stays as it is and is no part of the sum, which is of the rows: two categories of 80 and 20 are a plan, a single row of 25 is not", (() => {
    const kept = hand();
    Settings.savePlan(kept, [cat("equities", 80), cat("metals", 20, { buy: true })]);
    return refusal(d => Settings.savePlan(d, [cat("metals", 25)])) === "err_category_sum"
      && plan(kept) === "equities:80,metals:20,bonds:10" && kept.categories.metals.buy === true && kept.categories.bonds.buy === false;
  })());
  ok("a row without buying leaves a category bought or not as it was, and an account's row says nothing of buying", (() => {
    const d = hand();
    Settings.savePlan(d, [{ kind: "category", id: "equities", in_plan: true, target_pct: 75 }, { kind: "category", id: "metals", in_plan: true, target_pct: 15 }, cat("bonds", 10), acc("home", 0, { buy: true })]);
    return d.categories.equities.buy === true && d.categories.metals.buy === false && !("buy" in d.cash[2]) && opens(d);
  })());
  ok("a target is read as a number: text which reads as one is one, and an empty one is 0", (() => {
    const d = hand();
    Settings.savePlan(d, [cat("equities", "60"), cat("metals", ""), cat("bonds", null), acc("emergency", "40")]);
    return plan(d) === "equities:60,metals:0,bonds:0,emergency:40";
  })());
  ok("saving the plan as it is changes nothing, to the byte, and says nothing of the other parts of the wallet", (() => {
    const d = hand(), before = JSON.stringify(d);
    Settings.savePlan(d, Settings.planItems(d));
    return JSON.stringify(d) === before;
  })());
  ok("the plan saved is the plan counted: the rows of the valuation follow it, with the targets over their sum and the accounts after the categories", (() => {
    const d = hand();
    Settings.savePlan(d, [cat("equities", 50), cat("metals", 0, { in_plan: false }), cat("bonds", 20), acc("emergency", 30)]);
    const rows = Valuation.planRows(d);
    return rows.map(r => r.id).join() === "equities,bonds,emergency" && same(rows.map(r => r.target), [50, 20, 30]);
  })());

  // the sum of a plan as it is typed
  const rowsOf = (...targets) => targets.map((t, i) => ({ kind: "category", id: `c${i}`, in_plan: true, target_pct: t }));
  ok("the sum of a plan typed is the targets of the rows in the plan: a text which reads as a number counts as it, nothing, a word and a negative one as 0, and a row outside the plan counts nothing", (() => {
    const s = Settings.planSum([...rowsOf("30", "abc", "", -5, 20, null, Infinity), { kind: "category", id: "out", in_plan: false, target_pct: 50 }]);
    return same(s, { count: 7, sum: 50, diff: -50, ok: false });
  })());
  ok("a plan is whole at 100 to a thousandth, as the save takes it: 33.3, 33.3 and 33.4 are, 100.01 and 99.99 are not, a sum which is 100 less the noise of adding is", (() => {
    const whole = (...t) => Settings.planSum(rowsOf(...t)).ok;
    return whole(33.3, 33.3, 33.4) && whole(0.1, 0.2, 99.7) && whole(99.9996) && !whole(100.01) && !whole(99.99) && !whole(0) && !whole(50, 49.9)
      && Settings.planSum(rowsOf(33.3, 33.3, 33.4)).sum === 100 && Settings.planSum(rowsOf(10, 10)).diff === -80 && Settings.planSum(rowsOf(60, 50)).diff === 10;
  })());
  ok("a plan with nothing in it is a sum which is allowed, as the save allows it: no row, or none ticked, is no one in the plan", (() => {
    const none = Settings.planSum([]), off = Settings.planSum([{ kind: "category", id: "a", in_plan: false, target_pct: 100 }]);
    return same(none, { count: 0, sum: 0, diff: -100, ok: true }) && same(off, { count: 0, sum: 0, diff: -100, ok: true });
  })());
  ok("the sum says what the save says: on 400 lists of targets of the example's items, the plan saves exactly where the sum is whole, and is refused with the sum where it is not", (() => {
    let seed = 99; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const wrong = [];
    for(let n = 0; n < 400; n++) {
      const d = example(), items = Settings.planItems(d);
      const rows = items.map(i => ({ kind: i.kind, id: i.id, in_plan: rnd() < 0.7, target_pct: [0, 10, 20, 25, 33.3, 40, 50, 100][Math.floor(rnd() * 8)],
        ...(i.kind === "category" ? { buy: i.buy } : {}) }));
      if(rnd() < 0.5) { // make it whole now and then
        const aimed = rows.filter(r => r.in_plan); let rest = 100;
        aimed.forEach((r, k) => { r.target_pct = k === aimed.length - 1 ? rest : Math.floor(rnd() * (rest + 1)); rest -= r.target_pct; });
      }
      const key = refusal(x => Settings.savePlan(x, rows.map(r => ({ ...r }))), () => d), said = Settings.planSum(rows);
      if(said.ok !== (key === null)) wrong.push(JSON.stringify([rows.map(r => [r.in_plan, r.target_pct]), key, said]));
      if(key !== null && key !== "err_category_sum") wrong.push("other refusal " + key);
    }
    return !wrong.length;
  })());

  // the form of the view: the set of categories and the plan are one save
  const rows = (d, change = {}) => Settings.categoryRows(d).map(r => ({ ...r, ...(change[r.category] || {}) }));
  ok("Settings.save no longer reads a target or buying from the rows of the categories: the plan is what the plan rows say", (() => {
    const d = hand(), before = JSON.stringify(d.categories);
    Settings.save(d, { categories: Settings.categoryRows(d).map(r => ({ ...r, target_pct: 1, buy: !r.buy })) });
    return JSON.stringify(d.categories) === before;
  })());
  const noBonds = () => { const d = hand(); d.assets = d.assets.filter(a => a.category !== "bonds"); return d; };
  ok("the plan rows of a save are held to the wallet it leaves: a category it takes out cannot be given a target", refusal(d => Settings.save(d,
    { categories: [{ category: "bonds", held: false }], plan: [cat("equities", 75), cat("metals", 15), cat("bonds", 10)] }), noBonds) === "err_value_choice");
  ok("and the plan of a save which takes a category out is one the targets of the rest add up to: 85 and 15 do, 75 and 15 do not", refusal(d => Settings.save(d,
    { categories: [{ category: "bonds", held: false }], plan: [cat("equities", 85), cat("metals", 15)] }), noBonds) === null
    && refusal(d => Settings.save(d, { categories: [{ category: "bonds", held: false }], plan: [cat("equities", 75), cat("metals", 15)] }), noBonds) === "err_category_sum");
  ok("a category brought in by a save is in the plan with a target of 0, bought as the app knows it, and is given a target by the plan rows of the same save", (() => {
    const d = hand(); d.assets = d.assets.filter(a => a.category !== "bonds"); delete d.buckets.bonds; delete d.categories.bonds; d.categories.equities.target_pct = 85; d.categories.metals.target_pct = 15;
    const e = JSON.parse(JSON.stringify(d)), f = JSON.parse(JSON.stringify(d));
    Settings.save(e, { categories: [{ category: "bonds", held: true, target_pct: 40, buy: true }] }); // a target and buying in the row are not read
    Settings.save(f, { categories: [{ category: "bonds", held: true }], plan: [cat("equities", 75), cat("metals", 15), cat("bonds", 10, { buy: true })] });
    return same(e.categories.bonds, { target_pct: 0, buy: false, in_plan: true }) && plan(e) === "equities:85,metals:15,bonds:0"
      && plan(f) === "equities:75,metals:15,bonds:10" && f.categories.bonds.buy === true;
  })());
  ok("a category brought in by a save which gives no plan takes the whole 100 where no item of the plan has a target, so that the plan still adds up, and only the first of two does", (() => {
    const bare = () => { const d = hand(); d.assets = d.assets.filter(a => a.category !== "bonds" && a.category !== "metals"); for(const c of ["bonds", "metals"]) { delete d.buckets[c]; delete d.categories[c]; } d.categories.equities.target_pct = 0; return d; };
    const one = bare(), two = bare(), has = bare();
    Settings.save(one, { categories: [{ category: "bonds", held: true }] });
    Settings.save(two, { categories: [{ category: "bonds", held: true }, { category: "metals", held: true }] });
    has.categories.equities.target_pct = 100;
    Settings.save(has, { categories: [{ category: "bonds", held: true }] });
    const given = bare();
    Settings.save(given, { categories: [{ category: "bonds", held: true }], plan: [cat("equities", 100)] }); // the rows say it all: an item they leave out stays with a target of 0
    return plan(one) === "equities:0,bonds:100" && plan(two) === "equities:0,bonds:100,metals:0" && plan(has) === "equities:100,bonds:0" && plan(given) === "equities:100,bonds:0";
  })());
  ok("the set and the plan are one save: a plan which does not add up refuses it all, the category which was to come in does not come", refusal(d => Settings.save(d,
    { categories: [{ category: "bonds", held: true }], plan: [cat("bonds", 30)] }), () => { const d = noBonds(); delete d.buckets.bonds; delete d.categories.bonds; d.categories.equities.target_pct = 85; return d; }) === "err_category_sum");

  // what leaves the plan
  const without = (start, plan) => { const d = start(); d.assets = d.assets.filter(a => a.category !== "bonds"); Settings.save(d, { categories: [{ category: "bonds", held: false }], ...(plan ? { plan } : {}) }); return d; };
  ok("a category which goes with a target above 0 brings the targets of what is left back to 100 in whole percents: 75 and 15 become 83 and 17", plan(without(hand)) === "equities:83,metals:17");
  ok("and what is left of an odd plan is as levelled: 5, 3 and 2 with one going become 63 and 37", (() => {
    const d = hand(); Object.assign(d.categories.equities, { target_pct: 50 }); d.categories.metals.target_pct = 30; d.categories.bonds.target_pct = 20;
    d.assets = d.assets.filter(a => a.category !== "bonds");
    Settings.save(d, { categories: [{ category: "bonds", held: false }] });
    return plan(d) === "equities:63,metals:37" && opens(d);
  })());
  ok("an account of the plan is levelled with the categories which stay", (() => {
    const d = hand(); Settings.savePlan(d, [cat("equities", 45), cat("metals", 15), cat("bonds", 20), acc("home", 20)]);
    d.assets = d.assets.filter(a => a.category !== "bonds");
    Settings.save(d, { categories: [{ category: "bonds", held: false }] });
    return plan(d) === "equities:56,metals:19,home:25" && opens(d);
  })());
  ok("a category which goes with a target of 0, or outside the plan, changes no target, a plan which does not add up included", (() => {
    const a = hand(); Settings.savePlan(a, [cat("equities", 100), cat("metals", 0), cat("bonds", 0)]);
    const b = hand(); Settings.savePlan(b, [cat("equities", 100), cat("metals", 0), cat("bonds", 0, { in_plan: false })]);
    const c = hand(); c.categories.equities.target_pct = 70; // 70, 15 and 10 do not add up to 100
    for(const x of [a, b, c]) x.assets = x.assets.filter(i => i.category !== "bonds");
    for(const x of [a, b]) Settings.save(x, { categories: [{ category: "bonds", held: false }] });
    c.categories.bonds.target_pct = 0;
    Settings.save(c, { categories: [{ category: "bonds", held: false }] });
    return plan(a) === "equities:100,metals:0" && plan(b) === "equities:100,metals:0" && plan(c) === "equities:70,metals:15";
  })());
  ok("where nothing else is in the plan nothing is levelled, and where the rest has no target the plan is divided equally", (() => {
    const a = hand(); Settings.savePlan(a, [cat("equities", 0, { in_plan: false }), cat("metals", 0, { in_plan: false }), cat("bonds", 100)]);
    const b = hand(); Settings.savePlan(b, [cat("equities", 0), cat("metals", 0), cat("bonds", 100)]);
    for(const x of [a, b]) x.assets = x.assets.filter(i => i.category !== "bonds");
    for(const x of [a, b]) Settings.save(x, { categories: [{ category: "bonds", held: false }] });
    return plan(a) === "" && plan(b) === "equities:50,metals:50";
  })());
  ok("a refused save does not level: a category in use stays, and so do the targets", (() => {
    const d = hand(), before = JSON.stringify(d);
    return refusal(e => Settings.save(e, { categories: [{ category: "bonds", held: false }] })) === "err_category_in_use" && JSON.stringify(d) === before;
  })());

  // a category brought in
  ok("a category brought in by addCategory is in the plan, bought as the app knows it, with a target of 0 where the plan adds up already, so that it does", (() => {
    const d = hand(); d.assets = d.assets.filter(a => a.category !== "bonds"); delete d.buckets.bonds;
    Settings.save(d, { categories: [{ category: "bonds", held: false }] }); // 83 and 17
    const target = Settings.addCategory(d, "bonds");
    return target === 0 && plan(d) === "equities:83,metals:17,bonds:0" && d.categories.bonds.in_plan === true && d.categories.bonds.buy === false && opens(d);
  })());
  ok("and with the whole 100 where nothing in the plan has a target: none in it, or all of them 0", (() => {
    const d = hand(); Settings.savePlan(d, [cat("equities", 0, { in_plan: false }), cat("metals", 0, { in_plan: false }), cat("bonds", 100)]);
    d.assets = d.assets.filter(a => a.category !== "bonds"); delete d.buckets.bonds; delete d.categories.bonds;
    const e = hand(); Settings.savePlan(e, [cat("equities", 100), cat("metals", 0), cat("bonds", 0)]);
    e.categories.equities.target_pct = 0; // an odd wallet: in the plan, with no target at all
    return Settings.newTarget(d) === 100 && Settings.newTarget(hand()) === 0 && Settings.newTarget(e) === 100 && Settings.addCategory(d, "bonds") === 100 && plan(d) === "bonds:100";
  })());
  ok("an account in the plan with a target counts: with no category target but an account's, a category comes in with 0", (() => {
    const d = { ...hand(), categories: {} }; // a wallet which has no category
    Settings.addCategory(d, "equities");
    Settings.savePlan(d, [cat("equities", 0), acc("home", 100)]);
    const target = Settings.newTarget(d);
    return target === 0 && Settings.addCategory(d, "metals") === 0 && plan(d) === "equities:0,metals:0,home:100";
  })());
  ok("a refusal of addCategory changes nothing: a category the app does not know, one the wallet has, a plan which does not add up", refusal(d => Settings.addCategory(d, "gems")) === "err_value_choice"
    && refusal(d => Settings.addCategory(d, "bonds")) === "err_category_present" && refusal(d => Settings.addCategory(d, "bonds"), () => { const d = hand(); d.categories.equities.target_pct = 70; delete d.categories.bonds; return d; }) === "err_category_sum");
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
