// .tests/valuation.test.cjs
//
// Valuation in the base currency: the net worth, and the sums of an instrument whose category or bucket is called like
// something every object has, or of a category or bucket with nothing in it.
//
// In detail, what it holds: Valuation in the base currency and net worth (a wallet in zloty counted by hand too), on a day (a bond counted from its rates is worth what they
// give that day); how the investments divide: the categories, the buckets of a category and the instruments of a bucket
// against their targets (brought to 100, an instrument counted to the bucket it is in whatever its category, a bucket
// with no targets, a target sum of 0); an instrument whose category or bucket is called like something every object has,
// and a category or a bucket with nothing in it in the sums.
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
  const all = Valuation.allocation(d);
  ok("the allocation lists the wallet's categories in its order, with value, share of the investments, target and whether bought",
    same(all.map(a => a.category), ["equities", "metals", "bonds"]) && same(all.map(a => a.buy), [true, false, false])
    && same(all.map(a => a.value), [50, 40, 0]) && near(all[0].share, 50 / 90 * 100, 1e-9) && near(all[1].share, 40 / 90 * 100, 1e-9)
    && all[2].share === 0 && same(all.map(a => a.target), [60, 40, 0]));
  const odd = wallet({ categories: { equities: { target_pct: 3, buy: true }, metals: { target_pct: 1, buy: true } } });
  ok("the targets of the allocation are brought to 100 over their sum",
    same(Valuation.allocation(odd).map(a => a.target), [75, 25]) && Valuation.allocation(odd).every(a => a.buy));
  const flat = wallet({ categories: { equities: { target_pct: 0, buy: true }, metals: { target_pct: 0, buy: false } } });
  ok("and are 0 where they add up to 0, while the shares stay what they are",
    same(Valuation.allocation(flat).map(a => a.target), [0, 0]) && near(Valuation.allocation(flat)[0].share, 50 / 90 * 100, 1e-9));
  const bare = wallet({ categories: { equities: { target_pct: 100, buy: true } }, assets: [] });
  ok("a wallet with no instruments divides nothing: every value and share is 0, and one with no categories lists none",
    same(Valuation.allocation(bare), [{ category: "equities", value: 0, share: 0, target: 100, buy: true }])
    && !Valuation.allocation(wallet({ categories: {} })).length);
  const given = { equities: 10, metals: 30, bonds: 0 };
  ok("sums given as the last argument stand in for the wallet's own",
    same(Valuation.allocation(d, given).map(a => [a.value, a.share]), [[10, 25], [30, 75], [0, 0]]));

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
    const rows = Valuation.allocation(strange), byName = Valuation.bucketShares(strange, name), members = Valuation.bucketMembers(strange, name);
    // sums of an object with a prototype which lack the name: it is no value there, as it is none in the wallet's own
    const lacking = [Valuation.allocation(strange, {}).map(r => r.value), Valuation.bucketShares(strange, name, {}).rows.map(r => r.value)];
    ok(`a category and a bucket called ${name} are divided like any other`,
      same(rows.map(r => [r.category, r.value, r.target]), [["equities", 20, 50], [name, 30, 50]]) && near(rows[1].share, 60, 1e-9)
      && same(lacking, [[0, 0], [0]])
      && same(byName, { total: 30, rows: [{ bucket: name, value: 30, share: 100, target: 100 }] })
      && same(members, { targeted: true, total: 30, rows: [{ id: "x", name: "X", value: 30, share: 100, target: 100 }] }));
  }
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

done();
