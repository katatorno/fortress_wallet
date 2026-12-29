// .tests/valuation.test.cjs
//
// Valuation in the base currency: the net worth, and the sums of an instrument whose category or bucket is called like
// something every object has, or of a category or bucket with nothing in it, and the plan of investing: its items (the categories
// and the cash accounts in it), what stays outside it, and the plan as the allocation was before the plan could hold an account.
//
// In detail, what it holds: Valuation in the base currency and net worth (a wallet in zloty counted by hand too), on a day (a bond counted from its rates is worth what they
// give that day); how the investments divide: the categories, the buckets of a category and the instruments of a bucket
// against their targets (brought to 100, an instrument counted to the bucket it is in whatever its category, a bucket
// with no targets, a target sum of 0); an instrument whose category or bucket is called like something every object has,
// and a category or a bucket with nothing in it in the sums.
// The plan of investing: its rows (the categories in it, then the accounts in it, each with value, share, target and buying), the same as the
// allocation of old where no account is in it, and what is outside it (categories, accounts, the home) against the net worth; what a
// contribution puts on an account counted as held there, the key of an item in a map of shares and the shares by key.
// Run: tonka test fortress_wallet   (or: node .tests/valuation.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, near, helpers } = require("./check.cjs");

const core = loadCore();
const { Advice, Dates, Valuation, WalletFile, WalletHistory } = core;
const { example } = helpers(core);

// ---------------------------------------------------------------- valuation
{
  const d = example();
  const s = Valuation.summary(d);
  const edo = d.assets.find(a => a.category === "bonds");
  ok("bonds valued in EUR through the PLN rate", near(s.categories.bonds, edo.opening_quantity * edo.price / d.settings.fx.PLN));
  const cash = d.cash.reduce((a, c) => a + c.amount, 0);
  ok("net worth = investments + cash + deposit before the deed", near(s.net_worth, s.investments + cash + d.house.deposit_paid));
  d.house.deed_date = "2026-12-20";
  const owned = Valuation.summary(d);
  ok("after the deed: home value minus mortgage", near(owned.house.equity, d.house.value - d.mortgage.amount));
}

{
  // a category or a bucket an instrument names may be called like something every object has
  const NAMES = ["toString", "valueOf", "hasOwnProperty", "constructor", "__proto__", "prototype"];
  const wrong = [];
  for(const name of NAMES) {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 100, buy: true } }, buckets: { b: { category: "equities", target_pct_in_category: 100 } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 },
        { id: "c", name: "C", category: name, bucket: "b", opening_quantity: 3, price: 10 },
        { id: "k", name: "K", category: "equities", bucket: name, opening_quantity: 4, price: 10 },
        { id: "o", name: "O", category: name, bucket: name, opening_quantity: 5, price: 10 }] });
    const pos = Valuation.positions(d);
    const worth = pos.reduce((a, p) => a + p.value_base, 0);
    const s = Valuation.summary(d);
    WalletHistory.upsertSnapshot(d, "2026-11-25");
    const shot = d.history.at(-1);
    const sums = [Object.values(s.categories), Object.values(Valuation.bucketValues(d, pos))];
    if(!(s.investments === worth && worth === 140) || sums.some(v => !v.every(Number.isFinite) || v.reduce((a, b) => a + b, 0) !== worth)
      || !Object.values(shot).every(v => typeof v === "string" || Number.isFinite(v)) || WalletFile.check(d).length) {
      wrong.push(`${name}: ${s.investments} ${JSON.stringify(shot)} ${WalletFile.check(d).join("; ")}`);
    }
  }
  ok("an instrument whose category or bucket is called like something every object has counts like any other", !wrong.length, wrong.join("\n       "));

  // a bucket which an instrument names and the wallet has none of may be called so too
  const hinted = [];
  for(const name of NAMES) {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 50, buy: true }, metals: { target_pct: 50, buy: false } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 },
        { id: "k", name: "K", category: "equities", bucket: name, opening_quantity: 4, price: 10 },
        { id: "x", name: "X", category: "metals", bucket: "b", opening_quantity: 1, price: 10 }] });
    const titles = Advice.recommendations(d, "2026-11-25").map(h => h.title).filter(title => /another category/.test(title));
    if(titles.join() !== "X is in a bucket of another category") hinted.push(`${name}: ${titles.join(" | ") || "no hint at all"}`);
  }
  ok("an instrument in a bucket called like something every object has, which is no bucket of the wallet, gets no hint of another category's"
    + ", one in a bucket of another category does", !hinted.length, hinted.join("\n       "));

  // a category and a bucket with no instrument in them are in the sums, at 0
  const empty = [];
  for(const name of [...NAMES, "metals"]) {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 50, buy: true }, [name]: { target_pct: 50, buy: false } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 }, [name]: { category: name } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 }] });
    const categories = Valuation.categoryValues(d), buckets = Valuation.bucketValues(d);
    const at = (sums, key) => Object.hasOwn(sums, key) ? sums[key] : "missing";
    if(at(categories, "equities") !== 20 || at(categories, name) !== 0 || at(buckets, "b") !== 20 || at(buckets, name) !== 0
      || Object.keys(categories).length !== 2 || Object.keys(buckets).length !== 2) {
      empty.push(`${name}: ${JSON.stringify(Object.entries(categories))} ${JSON.stringify(Object.entries(buckets))}`);
    }
  }
  ok("a category and a bucket with no instrument in them stand in the sums of the categories and of the buckets, with a value of 0",
    !empty.length, empty.join("\n       "));
}

// ---------------------------------------------------------------- how the investments divide
{
  /** A wallet of hand-made numbers: equities worth 50 (core 40 + 10), metals 40 (one worth 20 sits in core), bonds none. */
  const wallet = (more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
    categories: { equities: { target_pct: 60, buy: true }, metals: { target_pct: 40, buy: false }, bonds: { target_pct: 0, buy: false } },
    buckets: { core: { category: "equities", target_pct_in_category: 75 }, side: { category: "equities", target_pct_in_category: 25 },
      gold: { category: "metals" }, none: { category: "bonds" } },
    assets: [
      { id: "a", name: "A", category: "equities", bucket: "core", opening_quantity: 3, price: 10, target_in_bucket: 60 },
      { id: "b", name: "B", category: "equities", bucket: "core", opening_quantity: 1, price: 10, target_in_bucket: 40 },
      { id: "c", name: "C", category: "equities", bucket: "side", opening_quantity: 2, price: 5 },
      { id: "g", name: "G", category: "metals", bucket: "core", opening_quantity: 1, price: 20 },
      { id: "m", name: "M", category: "metals", bucket: "gold", opening_quantity: 4, price: 5 },
    ], ...more });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const untargeted = (d) => d.assets.map(a => ({ ...a, target_in_bucket: 0 }));
  const d = wallet();
  const all = Valuation.planRows(d);
  ok("the plan lists the wallet's categories in its order, with value, share of the investments, target and whether bought",
    same(all.map(a => a.id), ["equities", "metals", "bonds"]) && all.every(a => a.kind === "category") && same(all.map(a => a.buy), [true, false, false])
    && same(all.map(a => a.value), [50, 40, 0]) && near(all[0].share, 50 / 90 * 100, 1e-9) && near(all[1].share, 40 / 90 * 100, 1e-9)
    && all[2].share === 0 && same(all.map(a => a.target), [60, 40, 0]));
  const odd = wallet({ categories: { equities: { target_pct: 3, buy: true }, metals: { target_pct: 1, buy: true } } });
  ok("the targets of the plan are brought to 100 over their sum",
    same(Valuation.planRows(odd).map(a => a.target), [75, 25]) && Valuation.planRows(odd).every(a => a.buy));
  const flat = wallet({ categories: { equities: { target_pct: 0, buy: true }, metals: { target_pct: 0, buy: false } } });
  ok("and are 0 where they add up to 0, while the shares stay what they are",
    same(Valuation.planRows(flat).map(a => a.target), [0, 0]) && near(Valuation.planRows(flat)[0].share, 50 / 90 * 100, 1e-9));
  const bare = wallet({ categories: { equities: { target_pct: 100, buy: true } }, assets: [] });
  ok("a wallet with no instruments divides nothing: every value and share is 0, and one with no categories lists none",
    same(Valuation.planRows(bare), [{ kind: "category", id: "equities", value: 0, share: 0, target: 100, buy: true }])
    && !Valuation.planRows(wallet({ categories: {} })).length);
  const given = { equities: 10, metals: 30, bonds: 0 };
  ok("sums given as the last argument stand in for the wallet's own",
    same(Valuation.planRows(d, given).map(a => [a.value, a.share]), [[10, 25], [30, 75], [0, 0]]));

  const shares = Valuation.bucketShares(d, "equities");
  ok("the buckets of a category come in the wallet's order, each with its value, its part of their total and its planned share",
    same(shares.rows.map(r => r.bucket), ["core", "side"]) && shares.total === 70 && same(shares.rows.map(r => r.value), [60, 10])
    && near(shares.rows[0].share, 60 / 70 * 100, 1e-9) && near(shares.rows[1].share, 10 / 70 * 100, 1e-9)
    && same(shares.rows.map(r => r.target), [75, 25]));
  ok("an instrument counts to the bucket it is in, whatever its category: a metal in a bucket of equities is in its value",
    shares.rows[0].value === 60 && Valuation.bucketShares(d, "metals").rows[0].value === 20 && Valuation.bucketValues(d).core === 60);
  const planned = wallet({ buckets: { core: { category: "equities", target_pct_in_category: 1 },
    side: { category: "equities", target_pct_in_category: 3 }, gold: { category: "metals" }, none: { category: "bonds" } } });
  ok("the planned shares are brought to 100 over their sum", same(Valuation.bucketShares(planned, "equities").rows.map(r => r.target), [25, 75]));
  ok("a bucket with nothing in it has a value, share and target of 0; a category with no bucket has no rows and a total of 0",
    same(Valuation.bucketShares(d, "bonds"), { total: 0, rows: [{ bucket: "none", value: 0, share: 0, target: 0 }] })
    && same(Valuation.bucketShares(d, "gems"), { total: 0, rows: [] }) && same(Valuation.bucketShares(d, "toString"), { total: 0, rows: [] }));
  ok("the sums of the buckets given as the last argument stand in for the wallet's own",
    same(Valuation.bucketShares(d, "equities", { core: 10, side: 30 }).rows.map(r => [r.value, r.share]), [[10, 25], [30, 75]])
    && same(Valuation.bucketShares(d, "equities", {}).rows.map(r => [r.value, r.share]), [[0, 0], [0, 0]]));

  const core = Valuation.bucketMembers(d, "core");
  ok("a bucket where some instrument has a target lists those which have, with their parts of their sum and their targets brought to 100",
    core.targeted && same(core.rows.map(r => r.id), ["a", "b"]) && core.total === 40 && same(core.rows.map(r => r.name), ["A", "B"])
    && same(core.rows.map(r => r.value), [30, 10]) && same(core.rows.map(r => r.share), [75, 25]) && same(core.rows.map(r => r.target), [60, 40]));
  const thirds = wallet({ assets: d.assets.map(a => a.id === "a" ? { ...a, target_in_bucket: 3 } : a.id === "b" ? { ...a, target_in_bucket: 1 } : a) });
  ok("the targets of the instruments are brought to 100 over their sum too",
    same(Valuation.bucketMembers(thirds, "core").rows.map(r => r.target), [75, 25]));
  const mixed = Valuation.bucketMembers(wallet({ assets: untargeted(d) }), "core");
  ok("a bucket where none has a target lists the instruments worth more than 0, of whatever category, with no target",
    !mixed.targeted && same(mixed.rows.map(r => r.id), ["a", "b", "g"]) && mixed.total === 60 && same(mixed.rows.map(r => r.target), [null, null, null])
    && mixed.rows.every((r, i) => near(r.share, [50, 100 / 6, 100 / 3][i], 1e-9)));
  const free = wallet({ assets: untargeted(d).map(a => a.id === "b" ? { ...a, price: 0 } : a) });
  ok("one worth nothing is not listed there", same(Valuation.bucketMembers(free, "core").rows.map(r => r.id), ["a", "g"]));
  ok("a bucket which holds nothing, or is none, lists nothing, and has a total of 0",
    same(Valuation.bucketMembers(d, "none"), { targeted: false, total: 0, rows: [] })
    && same(Valuation.bucketMembers(d, "nowhere"), { targeted: false, total: 0, rows: [] }));
  ok("the positions given as the last argument stand in for the wallet's own",
    same(Valuation.bucketMembers(d, "core", Valuation.positions(d).map(p => ({ ...p, value_base: 1 }))).rows.map(r => r.share), [50, 50]));

  for(const name of ["toString", "__proto__", "constructor"]) {
    const strange = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 50, buy: true }, [name]: { target_pct: 50, buy: false } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 }, [name]: { category: name, target_pct_in_category: 100 } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10, target_in_bucket: 100 },
        { id: "x", name: "X", category: name, bucket: name, opening_quantity: 3, price: 10, target_in_bucket: 100 }] });
    const rows = Valuation.planRows(strange), byName = Valuation.bucketShares(strange, name), members = Valuation.bucketMembers(strange, name);
    // sums of an object with a prototype which lack the name: it is no value there, as it is none in the wallet's own
    const lacking = [Valuation.planRows(strange, {}).map(r => r.value), Valuation.bucketShares(strange, name, {}).rows.map(r => r.value)];
    ok(`a category and a bucket called ${name} are divided like any other`,
      same(rows.map(r => [r.id, r.value, r.target]), [["equities", 20, 50], [name, 30, 50]]) && near(rows[1].share, 60, 1e-9)
      && same(lacking, [[0, 0], [0]])
      && same(byName, { total: 30, rows: [{ bucket: name, value: 30, share: 100, target: 100 }] })
      && same(members, { targeted: true, total: 30, rows: [{ id: "x", name: "X", value: 30, share: 100, target: 100 }] }));
  }
}

// ---------------------------------------------------------------- the plan of investing
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** Equities worth 50, metals 40, bonds 0; a euro account of 30, a zloty one of 90 (20 euros at 4.5) and one of -10 (a debt); the plan holds only the categories. */
  const make = (more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { PLN: 4.5 } },
    categories: { equities: { target_pct: 60, buy: true }, metals: { target_pct: 40, buy: false }, bonds: { target_pct: 0, buy: false } },
    buckets: { core: { category: "equities", target_pct_in_category: 100 }, gold: { category: "metals" }, none: { category: "bonds" } },
    assets: [{ id: "a", name: "A", category: "equities", bucket: "core", opening_quantity: 5, price: 10 },
      { id: "g", name: "G", category: "metals", bucket: "gold", opening_quantity: 2, price: 20 }],
    cash: [{ id: "eur", name: "Euro", role: "other", currency: "EUR", amount: 30 }, { id: "zl", name: "Zloty", role: "emergency", currency: "PLN", amount: 90 },
      { id: "dbt", name: "Debt", role: "other", currency: "EUR", amount: -10 }], ...more });
  /** The account of an id put in the plan with a target, or taken out of it. */
  const tick = (d, id, target) => { const a = d.cash.find(c => c.id === id); a.in_plan = target !== null; a.target_pct = target ?? 0; };
  const kinds = (rows) => rows.map(r => `${r.kind}:${r.id}`).join();

  const d = make();
  ok("an account in the plan is a row after the categories, in the order of the list, with its value in the base currency, its share of the sum of the plan, its target brought to 100 over the targets, and never bought", (() => {
    tick(d, "zl", 20); tick(d, "eur", 20); // listed as eur, zl, dbt: the order of the list, not of the ticks
    const rows = Valuation.planRows(d);
    return kinds(rows) === "category:equities,category:metals,category:bonds,account:eur,account:zl" && same(rows.map(r => r.value), [50, 40, 0, 30, 20])
      && rows.every((r, i) => near(r.share, [50, 40, 0, 30, 20][i] / 140 * 100, 1e-9) && near(r.target, [60, 40, 0, 20, 20][i] / 140 * 100, 1e-9))
      && same(rows.map(r => r.buy), [true, false, false, false, false]);
  })());
  ok("a category's share is of the sum of the plan, the accounts in it counted: 50 of 140, not of the 90 of the investments; the investments themselves are the same", (() => {
    const s = Valuation.summary(d);
    return near(Valuation.planRows(d)[0].share, 50 / 140 * 100, 1e-9) && s.investments === 90 && s.net_worth === 90 + 30 + 20 - 10;
  })());
  ok("an account with a negative balance counts as 0 in the plan, and takes nothing from the shares of the rest; outside the plan its balance is what it is", (() => {
    const e = make(); tick(e, "dbt", 10); tick(e, "eur", 10);
    const row = Valuation.planRows(e).find(r => r.id === "dbt");
    const out = Valuation.outsidePlan(make()).find(r => r.id === "dbt");
    return row.value === 0 && row.share === 0 && near(row.target, 10 / 120 * 100, 1e-9) && near(Valuation.planRows(e)[0].share, 50 / 120 * 100, 1e-9) && out.value === -10;
  })());
  ok("a category outside the plan has no row and is no part of the sum, and the investments still count it", (() => {
    const e = make(); e.categories.metals.in_plan = false; e.categories.metals.target_pct = 0;
    const rows = Valuation.planRows(e);
    return kinds(rows) === "category:equities,category:bonds" && same(rows.map(r => r.value), [50, 0]) && near(rows[0].share, 100, 1e-9) && same(rows.map(r => r.target), [100, 0])
      && Valuation.summary(e).investments === 90 && Valuation.summary(e).categories.metals === 40;
  })());
  ok("a plan with nothing in it has no row, and with no account the plan is what was counted for the categories; a wallet with no instrument in the plan shares 0", (() => {
    const e = make(); for(const c of Object.values(e.categories)) { c.in_plan = false; c.target_pct = 0; }
    const f = make({ assets: [] });
    tick(f, "eur", 100);
    return Valuation.planRows(e).length === 0 && same(Valuation.planRows(f).map(r => [r.kind, r.id, r.share]), [["category", "equities", 0], ["category", "metals", 0], ["category", "bonds", 0], ["account", "eur", 100]]);
  })());
  ok("sums given for the categories stand in for the wallet's own, and what an instrument names which the wallet lacks stands in the sum, in no row", (() => {
    const e = make(); tick(e, "eur", 0);
    const rows = Valuation.planRows(e, { equities: 10, metals: 30, bonds: 0, gems: 60 });
    return same(rows.map(r => r.value), [10, 30, 0, 30]) && near(rows[0].share, 10 / 130 * 100, 1e-9) && near(rows[3].share, 30 / 130 * 100, 1e-9);
  })());

  ok("what a contribution puts on an account is counted as held there: the plan as it stands once it is booked, in the base currency, and what is put on an account outside the plan, or on none, counts for nothing", (() => {
    const e = make(); tick(e, "eur", 20); tick(e, "zl", 20);
    const rows = Valuation.planRows(e, undefined, { eur: 70, dbt: 5, nowhere: 9 });
    return same(rows.filter(r => r.kind === "account").map(r => r.value), [100, 20]) && near(rows[0].share, 50 / 210 * 100, 1e-9) && near(rows[3].share, 100 / 210 * 100, 1e-9)
      && same(Valuation.planRows(e, undefined, {}).map(r => r.value), Valuation.planRows(e).map(r => r.value));
  })());
  ok("an account in the plan which is in debt counts as 0 at most, with what is put on it too: -10 and 4 are 0, -10 and 25 are 15", (() => {
    const e = make(); tick(e, "dbt", 10);
    const value = (booked) => Valuation.planRows(e, undefined, booked).find(r => r.id === "dbt").value;
    return value({ dbt: 4 }) === 0 && value({ dbt: 25 }) === 15 && value({}) === 0;
  })());
  ok("an account called as a thing every object has is held as any other: with no booking it has its own balance, and a booking is its own", (() => {
    return ["constructor", "toString", "__proto__"].every(name => {
      const e = make({ cash: [{ id: name, name: "Odd", role: "other", currency: "EUR", amount: 30, in_plan: true, target_pct: 50 }] });
      const none = Valuation.planRows(e).find(r => r.id === name), booked = Valuation.planRows(e, undefined, { [name]: 5 }).find(r => r.id === name);
      return none && none.value === 30 && booked.value === 35;
    });
  })());
  ok("an item of the plan has its key in a map of shares: a category's own id, an account's id after account: so that an account called as a category is another item", (() => {
    return Valuation.planKey({ kind: "category", id: "equities" }) === "equities" && Valuation.planKey({ kind: "account", id: "equities" }) === "account:equities"
      && Valuation.planKey({ kind: "account", id: "eur" }) === "account:eur";
  })());
  ok("the shares of the plan by key are those of its rows, with a category only an instrument names there by its id, and they make 100; given what is booked, they are the shares once it is put on the accounts", (() => {
    const e = make(); tick(e, "eur", 20);
    const sums = { equities: 10, metals: 30, bonds: 0, gems: 60 };
    const shares = Valuation.planShares(e, sums), rows = Valuation.planRows(e, sums);
    const booked = Valuation.planShares(e, sums, { eur: 70 });
    return same(Object.keys(shares), ["equities", "metals", "bonds", "account:eur", "gems"]) && rows.every(r => shares[Valuation.planKey(r)] === r.share)
      && near(shares.gems, 60 / 130 * 100, 1e-9) && near(Object.values(shares).reduce((a, b) => a + b, 0), 100, 1e-9)
      && near(booked["account:eur"], 100 / 200 * 100, 1e-9) && near(booked.gems, 60 / 200 * 100, 1e-9)
      && same(Valuation.planShares(e), Valuation.planShares(e, Valuation.categoryValues(e)));
  })());

  ok("what the plan holds is the sum of its rows and its share of the net worth: 90 of 130 (the debt takes 10 off the net worth, and counts 0 in the plan when it is in it), more with an account in it, a category only an instrument names in it too, and no share where the net worth is 0 or less", (() => {
    const e = make(), w0 = Valuation.planWorth(e);
    tick(e, "eur", 20); const w1 = Valuation.planWorth(e);
    tick(e, "dbt", 5); const w2 = Valuation.planWorth(e);
    const f = make({ assets: [{ id: "a", name: "A", category: "equities", bucket: "core", opening_quantity: 5, price: 10 }, { id: "x", name: "X", category: "gems", bucket: "core", opening_quantity: 1, price: 60 }] });
    const w3 = Valuation.planWorth(f);
    const g = make({ assets: [], cash: [{ id: "dbt", name: "Debt", role: "other", currency: "EUR", amount: -10 }] }), w4 = Valuation.planWorth(g);
    return near(w0.value, 90, 1e-9) && near(w0.share, 90 / 130 * 100, 1e-9) && near(w1.value, 120, 1e-9) && near(w1.share, 120 / 130 * 100, 1e-9)
      && w2.value === w1.value && near(w3.value, 110, 1e-9) && near(w3.share, 110 / (110 + 30 + 20 - 10) * 100, 1e-9) && w4.value === 0 && w4.share === null;
  })());
  ok("the plan as it would be with the boxes ticked: the shares of those only, of their own sum, by key, none for one not ticked, the same as the plan where the ticks are the wallet's own", (() => {
    const e = make(); tick(e, "eur", 20);
    const some = Valuation.planPreview(e, ["equities", "bonds", "account:eur"]), own = Valuation.planShares(e);
    const all = Valuation.planPreview(e, ["equities", "metals", "bonds", "account:eur"]);
    return same(Object.keys(some), ["equities", "bonds", "account:eur"]) && near(some.equities, 50 / 80 * 100, 1e-9) && near(some.bonds, 0, 1e-9) && near(some["account:eur"], 30 / 80 * 100, 1e-9)
      && same(Object.keys(all).sort(), Object.keys(own).sort()) && Object.keys(all).every(k => near(all[k], own[k], 1e-9))
      && same(Valuation.planPreview(e, []), {}) && same(Valuation.planPreview(e, ["account:nothing", "nothing"]), {}) && !Object.hasOwn(Valuation.planPreview(e, ["metals"]), "equities");
  })());
  ok("an account which is not in the plan but is ticked has the share it would have, a debt counting 0, and the wallet is not changed by asking", (() => {
    const e = make(), before = JSON.stringify(e);
    const p = Valuation.planPreview(e, ["equities", "account:zl", "account:dbt"]);
    return near(p.equities, 50 / 70 * 100, 1e-9) && near(p["account:zl"], 20 / 70 * 100, 1e-9) && p["account:dbt"] === 0 && JSON.stringify(e) === before;
  })());

  // the old rule as a model of its own: every category in the plan and no account in it is the allocation the app counted before the plan
  /** The rows the allocation gave: the wallet's categories in order, the share of the sum of every sum given, the target over the sum of the targets. */
  const oldAllocation = (w, values) => {
    const names = Object.keys(w.categories), total = Object.values(values).reduce((a, b) => a + b, 0);
    const sum = names.reduce((a, c) => a + Number(w.categories[c].target_pct || 0), 0) || 1;
    return names.map(c => ({ category: c, value: values[c] || 0, share: total ? (values[c] || 0) / total * 100 : 0, target: Number(w.categories[c].target_pct || 0) / sum * 100, buy: !!w.categories[c].buy }));
  };
  ok("with every category in the plan and no account in it the plan is the allocation as it was counted, to the last digit, on made-up wallets: any targets, any instruments, a category named by an instrument only, accounts out of the plan", (() => {
    let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const wrong = [];
    for(let n = 0; n < 300; n++) {
      const names = ["equities", "metals", "bonds"].filter(() => rnd() < 0.8);
      const categories = Object.fromEntries(names.map(c => [c, { target_pct: pick([0, 0, 10, 33.3, 25, 75, 100, Math.round(rnd() * 1000) / 10]), buy: rnd() < 0.5 }]));
      const assets = Array.from({ length: Math.floor(rnd() * 5) }, (_, i) => ({ id: `i${i}`, name: `I${i}`, category: pick([...names, "gems", "equities"]), bucket: "b",
        opening_quantity: Math.floor(rnd() * 9), price: Math.round(rnd() * 5000) / 100, currency: pick(["EUR", "USD", "PLN"]) }));
      const w = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 }, categories, buckets: { b: { category: names[0] || "equities" } }, assets,
        cash: [{ id: "x", name: "X", role: "other", currency: pick(["EUR", "PLN"]), amount: Math.round(rnd() * 100000) / 100 }] });
      const mine = Valuation.planRows(w).map(({ kind, id, ...r }) => ({ category: id, ...r }));
      if(!same(mine, oldAllocation(w, Valuation.categoryValues(w)))) wrong.push(JSON.stringify([categories, assets.map(a => a.category)]));
    }
    return !wrong.length;
  })());

  ok("what is outside the plan: the categories, the accounts and the home, in that order, each with its value in the base currency and its share of the whole net worth", (() => {
    const e = make({ house: { purchase_price: 100, value: 100, deposit_paid: 0, deposit_date: null, deed_date: "2020-01-01" }, mortgage: { amount: 0 } });
    e.categories.metals.in_plan = false; e.categories.metals.target_pct = 0; e.categories.equities.target_pct = 100;
    tick(e, "eur", 0);
    const out = Valuation.outsidePlan(e), net = Valuation.summary(e).net_worth;
    return net === 90 + 30 + 20 - 10 + 100 && kinds(out) === "category:metals,account:zl,account:dbt,house:house" && same(out.map(r => r.value), [40, 20, -10, 100])
      && out.every(r => near(r.share, r.value / net * 100, 1e-9));
  })());
  ok("the home is its equity, the value of the home less what is owed on it, and has a row where the project keeps the home (the loan), none where it does not", (() => {
    const e = make({ house: { purchase_price: 100, value: 100, deposit_paid: 0, deposit_date: null, deed_date: "2020-01-01" }, mortgage: { amount: 30, rate_pct: 0, term_months: 12, first_payment_date: "2099-01-01" } });
    const home = Valuation.outsidePlan(e).find(r => r.kind === "house");
    const without = make({ parts: ["cash", "emergency"] });
    return home.id === "house" && near(home.value, Valuation.summary(e).house.equity, 1e-9) && near(home.value, 70, 1e-9) && !Valuation.outsidePlan(without).some(r => r.kind === "house");
  })());
  ok("the share is not a number where the net worth is 0 or less: null for every row", [-10, 0].every(cash => {
    const e = make({ assets: [], cash: [{ id: "z", name: "Z", role: "other", currency: "EUR", amount: cash }] });
    const out = Valuation.outsidePlan(e);
    return out.length >= 2 && out.every(r => r.share === null) && Valuation.summary(e).net_worth <= 0;
  }));
  ok("the plan and what is outside it hold the whole net worth, whatever is ticked, where no account of the plan owes and no instrument names a category the wallet lacks", (() => {
    const bad = [];
    for(let mask = 0; mask < 64; mask++) {
      const e = make({ house: { purchase_price: 100, value: 100, deposit_paid: 0, deposit_date: null, deed_date: "2020-01-01" }, mortgage: { amount: 0 } });
      ["equities", "metals", "bonds"].forEach((c, i) => { if(mask >> i & 1) { e.categories[c].in_plan = false; e.categories[c].target_pct = 0; } });
      ["eur", "zl"].forEach((id, i) => { if(mask >> (3 + i) & 1) tick(e, id, 10); });
      const total = Valuation.planRows(e).reduce((a, r) => a + r.value, 0) + Valuation.outsidePlan(e).reduce((a, r) => a + r.value, 0);
      if(!near(total, Valuation.summary(e).net_worth, 1e-9)) bad.push(mask);
    }
    return !bad.length;
  })());
}

// ---------------------------------------------------------------- a bond counted from the rates entered
{
  /** A wallet of a bond in zlotys, ten units of an EDO bought on 2024-01-10 with rates of 7 and 5, and one share, at 4.5 zlotys to the euro. */
  const held = (rates = [7, 5]) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0, fx: { PLN: 4.5 } },
    categories: { equities: { target_pct: 60, buy: true }, bonds: { target_pct: 40, buy: false } },
    buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" } },
    assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 },
      { id: "x", name: "X", category: "bonds", bucket: "o", currency: "PLN", opening_quantity: 10, price: 90, bond_kind: "EDO", bought: "2024-01-10", paid: 100, bond_rates: rates }] });
  const AT = "2025-07-11";
  const at = (d, on) => Valuation.positions(d, on).find(p => p.id === "x");
  ok("a position has the price which holds on the day, counted from the rates of a bond which has them, and says it is counted: 109.67 on 2025-07-11, and the euros go with it",
    at(held(), AT).price === 109.67 && at(held(), AT).counted === true && near(at(held(), AT).unit_base, 109.67 / 4.5) && near(at(held(), AT).value_base, 1096.7 / 4.5) && at(held(), AT).quantity === 10);
  ok("on another day another price: 107 on 2025-01-10, 100 before the day of purchase", at(held(), "2025-01-10").price === 107 && at(held(), "2023-01-01").price === 100
    && at(held(), "2023-01-01").counted === true);
  ok("without rates the price entered holds, and it is not counted; so it does for any other instrument", at(held([]), AT).price === 90 && at(held([]), AT).counted === false
    && Valuation.positions(held(), AT).find(p => p.id === "e").price === 10 && Valuation.positions(held(), AT).find(p => p.id === "e").counted === false);
  ok("without a day the day is today", at(held()).price === Number(at(held(), Dates.today()).price) && Valuation.summary(held()).net_worth === Valuation.summary(held(), Dates.today()).net_worth);
  ok("the summary of a day counts the bonds at the prices of that day: the category, the investments and the net worth", (() => {
    const s = Valuation.summary(held(), AT);
    return near(s.categories.bonds, 1096.7 / 4.5) && near(s.investments, 20 + 1096.7 / 4.5) && near(s.net_worth, 20 + 1096.7 / 4.5) && s.positions.find(p => p.id === "x").counted;
  })());
  ok("the price entered is neither changed nor read where the rates count: the wallet is as it was", (() => {
    const d = held();
    const before = JSON.stringify(d);
    Valuation.summary(d, AT);
    return JSON.stringify(d) === before && d.assets[1].price === 90;
  })());
  ok("a wallet in which no bond has a rate is worth what it was worth: the price entered, every position", (() => {
    const d = held([]);
    return Valuation.positions(d, AT).every((p, i) => p.price === Number(d.assets[i].price)) && near(Valuation.summary(d, AT).net_worth, 20 + 900 / 4.5);
  })());
}

// ---------------------------------------------------------------- a wallet in zloty
{
  const { Start } = core;
  // by hand, 1 EUR = 4.8 PLN = 1.2 USD, so 1 USD = 4 PLN: shares in USD (10 at 5 → 200), in EUR (2 at 30 → 288), in PLN (100 at 2 → 200)
  const zloty = (base = "PLN") => {
    const d = Start.fresh("en", ["equities"], base);
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    d.settings.emergency_target = 0;
    const share = (id, currency, quantity, price) => WalletFile.instrument({ id, name: id, category: "equities", bucket: "Equities", currency, opening_quantity: quantity, price });
    d.assets.push(share("usd", "USD", 10, 5), share("eur", "EUR", 2, 30), share("pln", "PLN", 100, 2));
    d.cash.push({ id: "z", name: "Z", role: "emergency", currency: "PLN", amount: 1000 }, { id: "u", name: "U", role: "other", currency: "USD", amount: 50 },
      { id: "e", name: "E", role: "other", currency: "EUR", amount: 10 });
    d.house.deposit_paid = 500;
    return d;
  };
  const d = zloty(), s = Valuation.summary(d), at = (id) => s.positions.find(p => p.id === id);
  ok("every instrument is worth its price times its quantity in the base currency: 10 shares at 5 USD are 200 PLN, 2 at 30 EUR are 288, 100 at 2 PLN are 200, and a unit of each 20, 144 and exactly 2",
    near(at("usd").value_base, 200, 1e-9) && near(at("eur").value_base, 288, 1e-9) && at("pln").value_base === 200
    && near(at("usd").unit_base, 20, 1e-9) && near(at("eur").unit_base, 144, 1e-9) && at("pln").unit_base === 2);
  ok("the investments are 688, the accounts 1248 (1000 PLN, 50 USD are 200, 10 EUR are 48), the deposit 500 and the net worth 2436 PLN",
    near(s.investments, 688, 1e-9) && near(s.categories.equities, 688, 1e-9) && near(s.cash_total, 1248, 1e-9) && s.cash.emergency === 1000 && near(s.cash.other, 248, 1e-9)
    && near(s.house.equity, 500, 1e-9) && near(s.net_worth, 2436, 1e-9), JSON.stringify([s.investments, s.cash_total, s.net_worth]));
  ok("the same amounts counted in the euro are worth what the rates make of them there: the share in USD 41.67 EUR, the one in EUR 60, the one in PLN 41.67",
    (() => { const e = Valuation.summary(zloty("EUR")); const pos = (id) => e.positions.find(p => p.id === id).value_base;
      return near(pos("usd"), 50 / 1.2, 1e-9) && near(pos("eur"), 60, 1e-9) && near(pos("pln"), 200 / 4.8, 1e-9); })());
  ok("a day with stored rates changes nothing of what a share is worth, as in a wallet in euros: it is counted at the current rates", (() => {
    const x = zloty();
    x.fx_history = { "2026-03-02": { USD: 1.1, PLN: 4.5 } };
    return JSON.stringify(Valuation.summary(x, "2026-03-02")) === JSON.stringify(Valuation.summary(zloty()));
  })());
  ok("the same wallet in the dollar: the share in USD is worth what it costs, 50, the one in EUR 60 EUR = 72 USD, the one in PLN 200 / 4 = 50", (() => {
    const x = zloty("USD"), t = Valuation.summary(x), p = (id) => t.positions.find(q => q.id === id).value_base;
    return p("usd") === 50 && near(p("eur"), 72, 1e-9) && near(p("pln"), 50, 1e-9) && near(t.investments, 172, 1e-9);
  })());
}

// ---------------------------------------------------------------- the same metals in other units
// The wallet counts in the units an instrument is held in and never reads how many of them the price service's price covers
// (`quote_units`), so a wallet which holds gold and silver in grams must count exactly as the same wallet held in troy ounces.
// This is the suite of the module which counts; the history, the table of a category, the plan and the advice are held to it here
// because each is only as good as the figures Valuation gives it.
{
  const { Holdings, Instruments, Plan, PriceHistory, Transactions } = core;
  const G = 31.1034768; // the grams in a troy ounce, as the table of the metals has it
  const ADDED = "2026-01-02", FIRST = "2026-01-05", TO = "2026-04-15", NOW = "2026-04-15";
  const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

  /** What a wallet of gold and silver is made of, in ounces: one random wallet of the generator `rnd` gives. */
  function spec(rnd) {
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const between = (lo, hi) => lo + rnd() * (hi - lo);
    const cents = (x) => Math.round(x * 100) / 100;
    const weekdays = [];
    for(let day = FIRST; day <= "2026-03-27"; day = Dates.addDays(day, 1)) if(Dates.countDays(day, day, [1, 2, 3, 4, 5])) weekdays.push(day);
    const day = (list) => pick(list);
    const make = (id, ticker, name, lo, hi) => {
      const base = between(lo, hi);
      const held = pick([0, 0.25, 0.5, 1, 1.75, 2, 3.5, 8]);
      const price = cents(base * between(0.9, 1.1));
      const moves = [];
      let have = held;
      for(let i = pick([0, 0, 1, 2, 3, 4]); i > 0; i--) {
        const type = pick(["buy", "buy", "sell", "adjust"]);
        const quantity = type === "sell" ? (have > 0 ? cents(have * pick([0.25, 0.5, 1])) : 0) : pick([0.25, 0.5, 1, 2.5]);
        if(!quantity) continue;
        have += type === "sell" ? -quantity : quantity;
        moves.push({ type, quantity, price: cents(base * between(0.85, 1.15)), fee: pick([0, 0, 1.5, 12]),
          date: Dates.addDays("2026-01-12", Math.floor(rnd() * 70)), currency: pick([null, null, null, "USD", "EUR", "PLN"]) });
      }
      const rows = weekdays.filter(() => rnd() < 0.8).map(d => [d, null, (base * between(0.9, 1.1)).toFixed(pick([2, 2, 3]))]);
      if(rnd() < 0.3) rows.push([day(weekdays), null, "0"], [day(weekdays), null, "abc"]);
      return { id, ticker, name, currency: pick(["USD", "EUR", "PLN"]), held, price, moves,
        bought: held && rnd() < 0.6 ? day(weekdays) : null, paid: held && rnd() < 0.6 ? cents(base * between(0.6, 1.3)) : null,
        alert: rnd() < 0.4 ? cents(price * between(0.9, 1.2)) : null, rows: rnd() < 0.9 ? rows : [] };
    };
    const both = rnd() < 0.7, goldFirst = rnd() < 0.5;
    const list = [make("gold", "XAU", "Gold", 1800, 4500), make("silver", "XAG", "Silver", 25, 110)];
    const kept = both ? list : [list[goldFirst ? 0 : 1]];
    return { kept, share: Math.floor(rnd() * 5) * 25, buy: rnd() < 0.7, amount: Math.round(between(100, 6000)) };
  }

  /** The wallet of a spec, held in ounces or in grams: every number which goes in is the ounce's, divided by the grams in one for the grams. */
  function build(one, grams) {
    const d = example();
    d.categories.metals.buy = one.buy;
    Instruments.save(d, [{ id: "gold", delete: true }, { id: "silver", delete: true }]);
    const per = grams ? G : 1;
    for(const m of one.kept) {
      Instruments.add(d, { name: m.name, ticker: m.ticker, bucket: "metals", currency: m.currency, opening_quantity: m.held * per, price: m.price / per,
        unit: grams ? "g" : "oz" }, ADDED);
      const a = d.assets.at(-1);
      a.id = m.id;
      Instruments.saveOpening(d, "metals", [{ id: m.id, units: m.held * per, bought: m.bought, paid: m.paid === null ? null : m.paid / per }], NOW);
      for(const t of m.moves) Transactions.add(d, m.id, t.type, t.quantity * per, t.price / per, t.fee, t.date, "", false, t.currency);
    }
    const shares = d.assets.filter(a => a.category === "metals");
    shares.forEach((a, i) => { a.target_in_bucket = shares.length === 1 ? 100 : i === 0 ? one.share || 50 : 100 - (one.share || 50); });
    Instruments.save(d, shares.map(a => ({ ...a, delete: false, alert_price: one.kept.find(m => m.id === a.id).alert === null ? null : one.kept.find(m => m.id === a.id).alert / per })));
    for(const m of one.kept) {
      PriceHistory.takePrices(d, { asset_id: m.id, kind: "days", metal: true, symbol: core.Categories.metal(m.ticker).service, since: FIRST }, m.rows);
    }
    WalletHistory.rebuild(d, FIRST, TO);
    return d;
  }

  /** Whether two numbers are the same to a millionth of them (`cents`: or to a cent, where the logic rounds to cents). */
  const alike = (x, y, cents = false) => Math.abs(x - y) <= Math.max(1e-9, 1e-6 * Math.max(Math.abs(x), Math.abs(y)), cents ? 0.0101 : 0);
  /** Every difference between two values of the logic, as a list: the same shape, the numbers alike. */
  function differ(a, b, where = "", cents = false) {
    if(typeof a === "number" && typeof b === "number") return alike(a, b, cents) ? [] : [`${where}: ${a} / ${b}`];
    if(a === null || b === null || typeof a !== "object" || typeof b !== "object") return a === b ? [] : [`${where}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`];
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return keys.flatMap(k => differ(a[k], b[k], `${where}.${k}`, cents));
  }

  /** Every difference between the wallet in ounces `a` and the one in grams `b`, what the owner can read in either. */
  function differences(a, b, one) {
    const found = [];
    const sa = Valuation.summary(a), sb = Valuation.summary(b);
    const { positions: pa, ...ra } = sa, { positions: pb, ...rb } = sb;
    found.push(...differ(ra, rb, "summary"));
    const metals = new Set(one.kept.map(m => m.id));
    for(const p of pa) {
      const q = pb.find(x => x.id === p.id);
      if(!q) { found.push(`position ${p.id}: lacking`); continue; }
      const own = metals.has(p.id) ? G : 1;
      found.push(...differ({ value_base: p.value_base, category: p.category, bucket: p.bucket, counted: p.counted },
        { value_base: q.value_base, category: q.category, bucket: q.bucket, counted: q.counted }, `position ${p.id}`));
      const ratio = (x, y, what) => alike(x * own, y) ? [] : [`position ${p.id} ${what}: ${x} × ${own} / ${y}`];
      found.push(...ratio(p.quantity, q.quantity, "quantity"));
      found.push(...(own === 1 ? differ(p.price, q.price, `position ${p.id} price`) : alike(p.price, q.price * own) ? [] : [`position ${p.id} price: ${p.price} / ${q.price} × ${own}`]));
      found.push(...(own === 1 ? differ(p.unit_base, q.unit_base, `position ${p.id} unit_base`) : alike(p.unit_base, q.unit_base * own) ? [] : [`position ${p.id} unit_base: ${p.unit_base} / ${q.unit_base} × ${own}`]));
    }
    for(const category of [null, "metals", "equities"]) {
      found.push(...differ(WalletHistory.portfolio(a, category, TO), WalletHistory.portfolio(b, category, TO), `portfolio ${category}`, true));
      found.push(...differ(WalletHistory.costs(a, category, TO), WalletHistory.costs(b, category, TO), `costs ${category}`));
    }
    found.push(...differ(WalletHistory.contributed(a), WalletHistory.contributed(b), "contributed", true));
    const ha = Holdings.rows(a, "metals", TO), hb = Holdings.rows(b, "metals", TO);
    if(ha.length !== hb.length) found.push("holdings: other rows");
    for(const [i, r] of ha.entries()) {
      const s = hb[i];
      if(!s) continue;
      const { units, quantity, price, paid, paid_base, alert_price, unit, price_symbol, gain_base, ...rest } = r;
      const { units: u2, quantity: q2, price: p2, paid: pd2, paid_base: pb2, alert_price: al2, unit: un2, price_symbol: ps2, gain_base: g2, ...rest2 } = s;
      found.push(...differ(rest, rest2, `holdings ${r.id}`));
      // a gain is a difference of two worths: it is as exact as they are, not as it is itself
      if(Math.abs(gain_base - g2) > 1e-6 * Math.max(Math.abs(r.value_base), Math.abs(r.cost_base)) + 1e-9) found.push(`holdings ${r.id}: gain ${gain_base}/${g2}`);
      found.push(...differ({ paid, paid_base }, { paid: pd2, paid_base: pb2 }, `holdings ${r.id}`, true));
      if(!alike(units * G, u2) || !alike(quantity * G, q2) || !alike(price, p2 * G)) found.push(`holdings ${r.id}: units ${units}/${u2}, quantity ${quantity}/${q2}, price ${price}/${p2}`);
      if(!(alert_price === null && al2 === null) && !alike(alert_price, al2 * G)) found.push(`holdings ${r.id}: alert ${alert_price}/${al2}`);
    }
    // the plan divides one amount: what it gives is as exact as that amount is, to a millionth of it (a share's units, in its currency's price)
    const ca = Plan.contribution(a, one.amount), cb = Plan.contribution(b, one.amount);
    const { lines: la, before_pct: bp1, after_pct: ap1, ...pa2 } = ca, { lines: lb, before_pct: bp2, after_pct: ap2, ...pb2 } = cb;
    const tol = 1e-6 * Math.max(one.amount, 1);
    found.push(...differ(pa2, pb2, "plan"));
    for(const [x, y, what] of [[bp1, bp2, "before"], [ap1, ap2, "after"]]) {
      for(const c of new Set([...Object.keys(x), ...Object.keys(y)])) if(Math.abs(x[c] - y[c]) > 1e-4) found.push(`plan ${what}_pct ${c}: ${x[c]} / ${y[c]}`);
    }
    if(la.length !== lb.length) found.push("plan: other lines");
    for(const [i, l] of la.entries()) {
      const k = lb[i];
      if(!k) continue;
      const { units, price, base, ...rest } = l, { units: u2, price: p2, base: b2, ...rest2 } = k;
      found.push(...differ(rest, rest2, `plan line ${i}`));
      if(Math.abs(base - b2) > tol) found.push(`plan line ${i}: base ${base}/${b2}`);
      if(units === undefined) continue;
      const own = metals.has(l.asset_id) ? G : 1;
      // an opening is rounded to a millionth of a unit, an ounce in the one wallet and a gram in the other
      if(Math.abs(units * own - u2) > tol / p2 + 0.6e-6 * own + 1e-9 || !alike(price, p2 * own)) found.push(`plan line ${i}: units ${units}/${u2}, price ${price}/${p2}`);
    }
    const ra2 = Advice.recommendations(a, NOW), rb2 = Advice.recommendations(b, NOW);
    const threshold = /^(.*): price ([\d,.]+) (\w+) ≥ your threshold ([\d,.]+)$/;
    if(ra2.length !== rb2.length) found.push(`advice: ${ra2.length} / ${rb2.length} hints`);
    for(const [i, h] of ra2.entries()) {
      const k = rb2[i];
      if(!k) continue;
      const x = threshold.exec(h.title), y = threshold.exec(k.title);
      if(!x || !y) { found.push(...differ(h, k, `advice ${i}`)); continue; }
      const n = (text) => Number(text.replaceAll(",", ""));
      if(x[1] !== y[1] || x[3] !== y[3] || h.text !== k.text || h.level !== k.level || Math.abs(n(x[2]) - n(y[2]) * G) > 0.0051 * G + 1e-6 * n(x[2])
        || Math.abs(n(x[4]) - n(y[4]) * G) > 0.0051 * G + 1e-6 * n(x[4])) found.push(`advice ${i}: ${h.title} / ${k.title}`);
    }
    if(WalletFile.check(a).length || WalletFile.check(b).length) found.push(`a wallet which does not open: ${[...WalletFile.check(a), ...WalletFile.check(b)].join("; ")}`);
    return found;
  }

  // by hand: 2 ounces of gold at 2345.68 dollars an ounce, and the same as 62.2069536 grams at the price of a gram
  {
    const one = { kept: [{ id: "gold", ticker: "XAU", name: "Gold", currency: "USD", held: 2, price: 2345.68, moves: [], bought: null, paid: null, alert: null,
      rows: [["2026-02-02", null, "2345.678"]] }], share: 0, buy: true, amount: 1000 };
    const a = build(one, false), b = build(one, true);
    const ga = a.assets.find(x => x.id === "gold"), gb = b.assets.find(x => x.id === "gold");
    ok("gold held in grams is added with the number of grams in an ounce as its quotation, in ounces with 1", gb.quote_units === G && ga.quote_units === 1 && gb.unit === "g" && ga.unit === "oz");
    ok("2 ounces at 2345.68 dollars are worth what 62.2069536 grams at 75.415363 are, 4691.36 dollars", near(Valuation.summary(a).positions.find(p => p.id === "gold").value_base * a.settings.fx.USD, 4691.36, 1e-6)
      && alike(Valuation.summary(a).net_worth, Valuation.summary(b).net_worth) && gb.price === 75.415363 && alike(gb.opening_quantity, 62.2069536) && ga.price === 2345.68,
      JSON.stringify([ga.price, gb.price, gb.opening_quantity, Valuation.summary(a).net_worth, Valuation.summary(b).net_worth]));
    ok("and everything else counts the same", !differences(a, b, one).length, differences(a, b, one).join("\n       "));
  }
  {
    const rnd = lcg(3901), wrong = [];
    let wallets = 0, grams = 0, held = 0, alerts = 0;
    for(let i = 0; i < 400; i++) {
      const one = spec(rnd), a = build(one, false), b = build(one, true);
      wallets++;
      grams += one.kept.length;
      held += Valuation.summary(b).positions.filter(p => p.category === "metals" && p.quantity > 0).length;
      alerts += Advice.recommendations(b, NOW).filter(h => /your threshold/.test(h.title)).length;
      const found = differences(a, b, one);
      if(found.length) wrong.push(`wallet ${i}: ${found.slice(0, 3).join("; ")}`);
    }
    ok(`on ${wallets} random wallets of gold and silver (${grams} instruments, ${held} held, ${alerts} sell alerts reached) the wallet in grams is worth, costs, gains, plans and advises what the same wallet in ounces does, to a millionth of the money`,
      !wrong.length && held > 300 && alerts > 20, `${wrong.length} wallets: ${wrong.slice(0, 3).join("\n       ")}`);
  }
}

// ---------------------------------------------------------------- the home on a day
{
  // a loan of 100000 with the figures of its events given, so that every balance is counted here by hand:
  // 100000, less 400 on 2026-06-01, less 500 on 2026-07-01, less a prepayment of 2000 on 2026-09-01
  const home = (more = {}) => {
    const d = example();
    Object.assign(d.house, { purchase_price: 300000, value: 320000, deposit_paid: 5000, deposit_date: "2026-02-10", deed_date: "2026-05-20", ...more });
    Object.assign(d.mortgage, { amount: 100000, rate_pct: 3, term_months: 360, first_payment_date: "2026-06-01", events: [
      { id: "e1", date: "2026-06-01", type: "payment", amount: 1100, interest: 700, principal: 400, fee_pct: null, mode: null, note: "" },
      { id: "e2", date: "2026-07-01", type: "payment", amount: 1100, interest: 600, principal: 500, fee_pct: null, mode: null, note: "" },
      { id: "e3", date: "2026-09-01", type: "prepayment", amount: 2000, interest: null, principal: null, fee_pct: 0, mode: "reduce_term", note: "" },
    ] });
    return d;
  };
  const at = (d, day) => { const h = Valuation.houseState(d, day); return [h.status, h.asset, h.mortgage, h.equity].join("/"); };
  const d = home();
  ok("before the deposit was paid the home is worth nothing: the day before it, 0", at(d, "2026-02-09") === "deposit/0/0/0");
  ok("from the day the deposit was paid, that day included, the deposit counts: 5000, until the day before the deed", at(d, "2026-02-10") === "deposit/5000/0/5000" && at(d, "2026-05-19") === "deposit/5000/0/5000");
  ok("from the day of the deed, that day included, the home is owned: its value, 320000, less the whole loan, 100000, with no event yet", at(d, "2026-05-20") === "owned/320000/100000/220000");
  ok("the loan is what the events up to the day leave, those of the day included: 99600 on the 1st of June, 99100 on the 1st of July and until the end of August, 97100 on the 1st of September",
    at(d, "2026-05-31") === "owned/320000/100000/220000" && at(d, "2026-06-01") === "owned/320000/99600/220400" && at(d, "2026-06-30") === "owned/320000/99600/220400"
    && at(d, "2026-07-01") === "owned/320000/99100/220900" && at(d, "2026-08-31") === "owned/320000/99100/220900" && at(d, "2026-09-01") === "owned/320000/97100/222900" && at(d, "2030-01-01") === "owned/320000/97100/222900");
  ok("a home with no deposit date has the deposit from always: on a day long before everything", at(home({ deposit_date: null }), "2001-01-01") === "deposit/5000/0/5000");
  ok("a home with no deed is only a deposit, on any day, however late", at(home({ deed_date: null }), "2030-01-01") === "deposit/5000/0/5000" && at(home({ deed_date: null }), "2026-12-31") === "deposit/5000/0/5000");
  ok("a home with no value is worth its price", at(home({ value: 0 }), "2026-06-30") === "owned/300000/99600/200400");
  ok("a deed dated after the day is no home yet: on the day before it the deposit stands, and a file whose deed lies in the future counts the home as not yet bought today",
    at(d, "2026-05-19") === "deposit/5000/0/5000" && (() => {
      const f = home({ deed_date: Dates.addDays(Dates.today(), 30) });
      return at(f, null) === "deposit/5000/0/5000" && Valuation.houseState(f).status === "deposit" && Valuation.summary(f).house.status === "deposit";
    })());
  ok("without a day it is today: the same as the day written", at(d, null) === at(d, Dates.today()) && at(d, undefined) === at(d, Dates.today()));
  ok("the summary of a day has the home of that day, and the net worth with it: 5000 more from the day of the deposit, then 220000 and the loan of the day",
    (() => {
      const net = (day) => Valuation.summary(d, day).net_worth;
      const base = net("2026-02-09");
      return Valuation.summary(d, "2026-02-09").house.equity === 0 && near(net("2026-02-10") - base, 5000, 1e-6) && near(net("2026-05-20") - base, 220000, 1e-6)
        && near(net("2026-09-01") - base, 222900, 1e-6) && Valuation.summary(d, "2026-06-01").house.mortgage === 99600;
    })());
  ok("with the deed signed and a loan of no amount nothing is owed on any day: the home is its value; and the loan of the example amount is all owed on the day of the deed",
    at(home({ deposit_date: null }), "2026-05-20") === "owned/320000/100000/220000" && (() => {
      const e = home(); e.mortgage.amount = 0; e.mortgage.events = [];
      return at(e, "2026-06-01") === "owned/320000/0/320000";
    })());
}

done();
