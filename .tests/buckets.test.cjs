// .tests/buckets.test.cjs
//
// The buckets: percentages inside a bucket (100% or all 0%), bucket shares (100%), the table of buckets of the
// settings (names, limits, categories), and one save of the buckets for both views.
// Run: tonka test fortress_wallet   (or: node .tests/buckets.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Base, Buckets, Rules, Settings } = core;
const { example, asset, refusal } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);
/** Percentages for every instrument of a bucket: the given ones, 0 for the others. */
const targets = (d, bucket, given) => Object.fromEntries(
  d.assets.filter(a => a.bucket === bucket).map(a => [a.id, given[a.id] || 0]));

// ---------------------------------------------------------------- the example
{
  const d = example();
  ok("the example adds up everywhere", !Buckets.badTargets(d.buckets, d.assets).length && !Buckets.badShares(d.buckets).length);
  ok("its aggressive bucket is all at 0%", d.assets.filter(a => a.bucket === "sandbox").every(a => a.target_in_bucket === 0));
  ok("its buckets are 90% and 10%",
    d.buckets.fortress.target_pct_in_category === 90 && d.buckets.sandbox.target_pct_in_category === 10);
}

// ---------------------------------------------------------------- percentages inside a bucket
{
  /** Tries to save; true when accepted. A refusal must leave the wallet untouched. */
  function save(given) {
    const d = example();
    const before = JSON.stringify(d);
    try { Buckets.saveTargets(d, "sandbox", targets(d, "sandbox", given)); }
    catch(e) {
      if(!(e instanceof Rules.RuleError) || e.key !== "targets_wrong") throw e;
      if(JSON.stringify(d) !== before) throw new Error("a refused save changed the data");
      return false;
    }
    return true;
  }
  ok("exactly 100% is saved", save({ nke: 90, gpc: 10 }));
  ok("one instrument at 100% is saved", save({ nke: 100 }));
  ok("all at 0% is saved", save({}));
  ok("thirds that give 100% are saved", save({ nke: 33.33, gpc: 33.33, galp: 33.34 }));
  ok("above 100% is refused", !save({ nke: 90, gpc: 20 }));
  ok("a single value above 100% is refused", !save({ nke: 101 }));
  ok("barely above 100% is refused", !save({ nke: 90, gpc: 10.01 }));
  ok("below 100% is refused", !save({ nke: 50, gpc: 40 }));
  ok("barely below 100% is refused", !save({ nke: 99.99 }));
  ok("a single percent is refused", !save({ nke: 1 }));
  ok("a negative value is refused", !save({ nke: -1 }));
  ok("a negative value making up 100% is refused", !save({ nke: 101, gpc: -1 }));
  ok("negative values cancelling to 0% are refused", !save({ nke: 1, gpc: -1 }));

  const d = example();
  Buckets.saveTargets(d, "sandbox", targets(d, "sandbox", { nke: 90, gpc: 10 }));
  ok("saved values land on the instruments", asset(d, "nke").target_in_bucket === 90 && asset(d, "gpc").target_in_bucket === 10);
  ok("other buckets stay as they were", sum(d, "fortress") === 100 && asset(d, "webg").target_in_bucket === 70);
  ok("a typed value is held between 0 and 100",
    Base.clamp(-1, 0, 100) === 0 && Base.clamp(150, 0, 100) === 100 && Base.clamp(42.5, 0, 100) === 42.5);
  ok("a column without limits keeps the value", Base.clamp(-5) === -5);
}

// ---------------------------------------------------------------- bucket shares
{
  const row = (old, name, share, extra = {}) => ({ old, name, share, ...extra });
  const pair = (a, b) => [row("fortress", "fortress", a), row("sandbox", "sandbox", b)];
  /** The refusal's key, or null when saved. A refusal must leave the wallet untouched. */
  function refused(rows) {
    const d = example();
    const before = JSON.stringify(d);
    try { Buckets.save(d, "equities", rows); }
    catch(e) { return JSON.stringify(d) === before ? e.key : "data changed"; }
    return null;
  }
  ok("shares of 100% are saved", refused(pair(90, 10)) === null);
  ok("one bucket may take it all", refused(pair(100, 0)) === null);
  ok("shares above 100% are refused", refused(pair(90, 20)) === "err_share_sum");
  ok("shares below 100% are refused", refused(pair(80, 10)) === "err_share_sum");
  ok("shares all at 0% are refused", refused(pair(0, 0)) === "err_share_sum");
  ok("a negative share is refused", refused(pair(110, -10)) === "err_value_range");
  ok("a name is used once, also across categories",
    refused([row("fortress", "metals", 90), row("sandbox", "sandbox", 10)]) === "err_bucket_duplicate");
  ok("a bucket needs a name", refused([row("fortress", "", 90), row("sandbox", "sandbox", 10)]) === "err_bucket_name");
  ok("a bucket with instruments cannot be removed",
    refused([row("fortress", "fortress", 100), row("sandbox", "sandbox", 0, { delete: true })]) === "err_bucket_in_use");

  const d = example();
  Buckets.save(d, "equities", [row("fortress", "fortress", 70), row("sandbox", "bold", 20), row(null, "new", 10)]);
  ok("rename, add and keep the other categories",
    Object.keys(d.buckets).join() === "fortress,bold,metals,bonds,new" && d.buckets.new.target_pct_in_category === 10);
  ok("a renamed bucket keeps its instruments", asset(d, "nke").bucket === "bold" && !d.assets.some(a => a.bucket === "sandbox"));
  d.buckets.bold.target_pct_in_category = 90;
  ok("the settings check finds shares that do not add up",
    Buckets.badShares(d.buckets).map(c => c.name).join() === "equities");
}

// ---------------------------------------------------------------- one save of the buckets, from both views
{
  const row = (old, name, share) => ({ old, name, share });
  /** The rows the settings table gives for the buckets named. */
  const table = (d, names) => names.map(b => ({ old: b, name: b, category: d.buckets[b].category,
    share: d.buckets[b].target_pct_in_category ?? null, limit: d.buckets[b].max_pct_in_category ?? null }));
  const names = (d) => Object.keys(d.buckets).join();

  let d = example();
  d.buckets.sandbox.max_pct_in_category = 10;
  Buckets.save(d, "equities", [row("fortress", "fortress", 80), row("sandbox", "bold", 20)]);
  ok("a bucket keeps its limit through the market editor, under a new name too",
    d.buckets.bold.max_pct_in_category === 10 && !("max_pct_in_category" in d.buckets.fortress));

  /** The example with a second bucket of metals between the two of equities. */
  const mixed = () => {
    const e = example();
    const { fortress, sandbox, metals, bonds } = e.buckets;
    e.buckets = { fortress, coins: { category: "metals", target_pct_in_category: 0 }, sandbox,
      metals: { ...metals, target_pct_in_category: 100 }, bonds };
    return e;
  };
  d = mixed();
  Buckets.save(d, "metals", [row("coins", "silver coins", 40), row("metals", "metals", 60), row(null, "bars", 0)]);
  ok("saving one category leaves the order of the others, the new bucket last",
    names(d) === "fortress,silver coins,sandbox,metals,bonds,bars", names(d));
  d = mixed();
  Buckets.apply(d, Buckets.plan(d, table(d, ["bonds", "sandbox", "fortress"])));
  ok("so do rows of the settings table given alone, in any order", names(d) === "fortress,coins,sandbox,metals,bonds", names(d));

  d = example();
  d.categories.cash = { target_pct: 0, buy: false };
  Buckets.save(d, "cash", [row(null, "reserve", 0)]);
  ok("the first bucket of a category may start with a share of 0", d.buckets.reserve?.category === "cash"
    && d.buckets.reserve.target_pct_in_category === 0 && !Buckets.badShares(d.buckets).length);

  d = example();
  d.buckets.metals.target_pct_in_category = 50;
  d.buckets.coins = { category: "metals", target_pct_in_category: 10 };
  Buckets.save(d, "equities", [row("fortress", "fortress", 60), row("sandbox", "sandbox", 40)]);
  ok("shares wrong in another category do not stop a save of this one", d.buckets.sandbox.target_pct_in_category === 40);
}

// ---------------------------------------------------------------- the bucket table
{
  const rows = (d, change = {}) => Object.entries(d.buckets).map(([b, cfg]) => ({
    old: b, name: b, category: cfg.category, share: cfg.target_pct_in_category ?? null, limit: cfg.max_pct_in_category ?? null,
    ...(change[b] || {}),
  }));
  const save = (d, list) => Settings.save(d, { buckets: list });

  const d = example();
  save(d, rows(d, { fortress: { name: "core" } }));
  ok("a renamed bucket takes its instruments along", "core" in d.buckets && !("fortress" in d.buckets)
    && asset(d, "webg").bucket === "core" && d.buckets.core.target_pct_in_category === 90);
  ok("a limit can be set and taken away", (() => {
    const e = example();
    save(e, rows(e, { sandbox: { limit: 10 } }));
    const set = e.buckets.sandbox.max_pct_in_category === 10;
    save(e, rows(e, { sandbox: { limit: null } }));
    return set && !("max_pct_in_category" in e.buckets.sandbox);
  })());
  ok("an empty new row is no bucket", (() => {
    const e = example();
    save(e, [...rows(e), { old: null, name: " ", category: "equities", share: null, limit: null }]);
    return Object.keys(e.buckets).join() === Object.keys(example().buckets).join();
  })());
  ok("buckets left out of the rows stay", (() => {
    const e = example();
    save(e, rows(e).filter(r => r.old !== "bonds"));
    return "bonds" in e.buckets;
  })());
  ok("two buckets of one name are refused", refusal(d => save(d, rows(d, { bonds: { name: "metals" } }))) === "err_bucket_duplicate");
  ok("a reserved name is refused", refusal(d => save(d, rows(d, { fortress: { name: "__proto__" } }))) === "err_name_reserved");
  ok("a bucket holding instruments is not removed", refusal(d => save(d, rows(d, { sandbox: { delete: true } }))) === "err_bucket_in_use");
  ok("nor moved to another category", refusal(d => save(d, rows(d, { sandbox: { category: "bonds" } }))) === "err_bucket_category_used");
  ok("shares that do not add up are refused", refusal(d => save(d, rows(d, { sandbox: { share: 20 } }))) === "err_share_sum");
  ok("a share above 100% is refused", refusal(d => save(d, rows(d, { sandbox: { share: 120 } }))) === "err_value_range");
  const e = example();
  save(e, [...rows(e, { bonds: { share: 100 } }), { old: null, name: "spare", category: "bonds", share: 0, limit: null }]);
  save(e, rows(e, { spare: { category: "metals" }, metals: { share: 100 }, bonds: { share: null } }));
  ok("an empty bucket may change category", e.buckets.spare.category === "metals");
  save(e, rows(e, { spare: { delete: true }, metals: { share: null } }));
  ok("and be removed", !("spare" in e.buckets) && !Buckets.badShares(e.buckets).length);
}

done();
