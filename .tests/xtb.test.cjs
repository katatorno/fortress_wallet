// .tests/xtb.test.cjs
//
// The import of an XTB export (scripts/core/wallet/xtb.js): the records its sheets give, what an import does to a
// wallet and what a preview says of it, every refusal (made before anything changes, with a text in every
// language), the bucket of a new instrument, the currencies of the markets. The exports are made up here
// (.tests/export.cjs), never an account's.
// Run: tonka test fortress_wallet   (or: node .tests/xtb.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { workbook, xtbSheets, zip } = require("./export.cjs");

const core = loadCore();
const { I18N, Instruments, PriceHistory, Rules, Transactions, WalletFile, WalletHistory, Xlsx, Xtb } = core;
const { ok, done, helpers } = require("./check.cjs");
const { example } = helpers(core);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wallet = () => WalletFile.normalize({
  version: WalletFile.FORMAT,
  settings: { fx: { USD: 2 } },
  categories: { equities: { target_pct: 100, buy: true } },
  buckets: { core: { category: "equities", target_pct_in_category: 100 } },
  assets: [{ id: "webg", name: "World", category: "equities", bucket: "core", currency: "EUR", price: 99 }],
  cash: [{ id: "safe", name: "Safe", amount: 100 }],
});
const equities = () => WalletFile.normalize({ version: WalletFile.FORMAT,
  buckets: { first: { category: "equities" }, last: { category: "equities" } } });
const bought = (ticker, more = {}) => ({ date: "2026-03-01", names: { [ticker]: ticker }, closed: [], cash: [],
  lots: [{ id: "1", ticker, side: "BUY", volume: 1, openPrice: 10, openDate: "2026-01-05", price: 12 }], ...more });

/** What `fn` does to a wallet from `start`: the key and variables of the refusal, null when it did not refuse; "data changed" when a refusal changed the wallet. */
const refusal = (fn, start = equities) => {
  const d = start();
  const before = JSON.stringify(d);
  try { fn(d); }
  catch(e) {
    if(!(e instanceof Rules.RuleError)) return `not a rule: ${e?.message ?? e}`;
    return JSON.stringify(d) === before ? { key: e.key, vars: e.vars } : "data changed";
  }
  return null;
};
const key = (r) => r?.key ?? r;

// ---------------------------------------------------------------- the records of an export
(async () => {
  const records = {
    day: "2026-03-01", names: { "WEBN.DE": "World", "NKE.US": "Nike" },
    lots: [{ id: 1, ticker: "WEBN.DE", volume: 3, openPrice: 10, openDay: "2026-01-05", price: 12 },
      { id: 2, ticker: "NKE.US", volume: 1.5, openPrice: 70.5, openDay: "2026-02-02", price: 75 }],
    closed: [{ name: "Old Co", ticker: "OLD.US", volume: 5, openPrice: 20, openDay: "2026-01-06", closePrice: 25, closeDay: "2026-02-01", id: 3, comment: "STC Transfer IN" }],
    cash: [{ type: "Deposit", day: "2026-01-04", amount: 100, id: 9 }, { type: "Stock purchase", ticker: "WEBN.DE", day: "2026-01-05", amount: -30, id: 10, comment: "x" }],
  };
  const sheets = xtbSheets(records);
  const read = Xtb.read(sheets);
  ok("the records of the export are those it was made of: lots, closed positions, cash operations, names and the day of the report",
    same(read, { lots: [{ id: "1", ticker: "WEBN.DE", side: "BUY", volume: 3, openPrice: 10, openDate: "2026-01-05", price: 12 },
      { id: "2", ticker: "NKE.US", side: "BUY", volume: 1.5, openPrice: 70.5, openDate: "2026-02-02", price: 75 }],
    closed: [{ id: "3-0", name: "Old Co", ticker: "OLD.US", side: "BUY", volume: 5, openPrice: 20, openDate: "2026-01-06", closePrice: 25, closeDate: "2026-02-01", comment: "STC Transfer IN" }],
    cash: [{ type: "Deposit", ticker: "", date: "2026-01-04", amount: 100, id: "9", comment: "" },
      { type: "Stock purchase", ticker: "WEBN.DE", date: "2026-01-05", amount: -30, id: "10", comment: "x" }],
    names: { "WEBN.DE": "World", "NKE.US": "Nike", "OLD.US": "Old Co" }, date: "2026-03-01" }), JSON.stringify(read));
  const file = workbook(sheets);
  const throughFile = Xtb.read(await Xlsx.read(new Uint8Array(file)));
  ok("read through the file reader they are the same, and so when the export comes as a zip with the .xlsx in it",
    same(throughFile, read) && same(Xtb.read(await Xlsx.read(new Uint8Array(zip({ "export.xlsx": file })))), read));

  const noDay = { ...sheets, "Open Positions": sheets["Open Positions"].filter(r => r.A !== "Data as of report generated") };
  const silly = { ...sheets, "Cash Operations": [{ A: "Type" }, { A: "Deposit", E: "no day", F: 1, G: 1 }] };
  const sheetCases = [["a workbook of other sheets", { Sheet1: [{ A: "x" }] }], ["no sheets at all", {}], ["nothing", null], ["one sheet of the three", { "Open Positions": sheets["Open Positions"] }],
    ["a sheet which is no list of rows", { ...sheets, "Closed Positions": "x" }], ["an export without the day of its report", noDay],
    ["a cash operation of a day which is none", silly]];
  for(const [what, input] of sheetCases) {
    const r = (() => { try { Xtb.read(input); return null; } catch(e) { return e instanceof Rules.RuleError ? e.key : `not a rule: ${e?.message}`; } })();
    ok(`${what} is no XTB export: refused with a text of its own`, r === "err_xtb_sheets", String(r));
  }
  const sold = xtbSheets({ ...records, lots: [{ ...records.lots[0], side: "SELL" }] });
  const short = xtbSheets({ ...records, closed: [{ ...records.closed[0], side: "SELL" }, { ...records.closed[0], side: "BUY_STOP" }] });
  const sides = (s) => { try { Xtb.read(s); return null; } catch(e) { return [e.key, e.vars.sides]; } };
  ok("a position which was not bought is refused, naming what was found, each once", same(sides(sold), ["err_xtb_side", "SELL"])
    && same(sides(short), ["err_xtb_side", "SELL, BUY_STOP"]));

  // ---------------------------------------------------------------- the import
  {
    const d = wallet();
    const x = {
      date: "2026-03-01",
      names: { "WEBN.DE": "World", "OLD.US": "Old Co" },
      lots: [{ id: "1", ticker: "WEBN.DE", side: "BUY", volume: 3, openPrice: 10, openDate: "2026-01-05", price: 12 }],
      closed: [{ id: "2-0", ticker: "OLD.US", side: "BUY", volume: 5, openPrice: 20, openDate: "2026-01-06",
        closePrice: 25, closeDate: "2026-02-01", comment: "STC Transfer IN" }],
      cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 100, comment: "" },
        { id: "10", type: "Stock purchase", ticker: "WEBN.DE", date: "2026-01-05", amount: -30, comment: "" }],
    };
    Xtb.apply(d, x);
    const q = Transactions.quantities(d);
    ok("quantities match the broker", q.webg === 3 && q.oldus === 0);
    const old = d.assets.find(a => a.id === "oldus");
    ok("a sold instrument is added, in its currency", old.currency === "USD" && old.price === 25);
    ok("it counts as sold out", Instruments.soldOut(d, old) && !Instruments.soldOut(d, d.assets[0]));
    ok("the broker's price is the current one", d.assets[0].price === 12 && d.assets[0].price_updated === "2026-03-01");
    ok("a transferred share's old cost is no price point", !d.prices.oldus["2026-01-06"] && d.prices.oldus["2026-02-01"][1] === 25);
    ok("the account's cash is the sum of its operations", d.cash.find(c => c.id === "xtb").amount === 70);
    ok("an import remembers nothing as asked about", d.fx_asked === null
      && d.assets.every(a => JSON.stringify(a.price_asked) === "{}"), JSON.stringify(d.assets.map(a => a.price_asked)));
    const once = WalletFile.serialize(d);
    Xtb.apply(d, x);
    ok("importing again changes nothing", WalletFile.serialize(d) === once);
    WalletHistory.rebuild(d, "2026-01-04", "2026-12-31");
    ok("other money is left alone", d.cash.find(c => c.id === "safe").amount === 100
      && d.history.every(h => h.cash >= 100));

    // what it hands back, and what the transactions look like
    const e = wallet();
    const given = Xtb.apply(e, x);
    ok("what an import hands back: a row for each ticker, the first day, the cash, the operations and the transactions of the wallet",
      same(given.rows.map(r => [r.ticker, r.id, r.name, r.added, r.category, r.bucket, r.currency, r.before, r.now, r.price]),
        [["WEBN.DE", "webg", "World", false, "equities", "core", "EUR", 0, 3, 12], ["OLD.US", "oldus", "Old Co", true, "equities", "core", "USD", 0, 0, 25]])
      && given.first === "2026-01-04" && given.cash === 70 && given.operations === 2 && given.transactions === 3 && e.transactions.length === 3, JSON.stringify(given));
    const own = wallet();
    own.cash_log.push({ id: "mine", date: "2025-12-01", account_id: "safe", amount: 7, note: "" }, { id: "mine2", date: "2025-12-02", account_id: "safe", amount: 8, note: "" });
    ok("the operations are those of the export, not those of the wallet's log", Xtb.preview(own, x).operations === 2 && Xtb.apply(own, x).operations === 2 && own.cash_log.length === 4);
    ok("what is held before an import is the opening quantity and the wallet's own transactions, not what an earlier import brought in",
      (() => {
        const f = wallet();
        f.assets[0].opening_quantity = 2;
        const first = Xtb.apply(f, x).rows[0], second = Xtb.preview(f, x).rows[0];
        return first.before === 2 && first.now === 3 && second.before === 0 && second.now === 3 && f.assets[0].opening_quantity === 0;
      })());
    ok("every transaction it brings is its own, by id and by note, and a lot from another broker is told apart", e.transactions.every(t => t.id.startsWith("xtb-")
      && [Xtb.NOTE, "XTB transfer"].includes(t.note)) && e.transactions.find(t => t.id === "xtb-2-0-buy").note === "XTB transfer"
      && e.transactions.find(t => t.id === "xtb-1-buy").note === Xtb.NOTE && Xtb.NOTE === "XTB");
  }

  // ---------------------------------------------------------------- the same through a file
  {
    const viaFile = async (buffer, buckets) => {
      const d = example();
      const x = Xtb.read(await Xlsx.read(new Uint8Array(buffer)));
      return { d, done: Xtb.apply(d, x, buckets) };
    };
    const direct = example();
    const r1 = Xtb.apply(direct, read);
    const r2 = await viaFile(file);
    ok("an export read from its file and one given as records leave the same wallet, and say the same", WalletFile.serialize(direct) === WalletFile.serialize(r2.d)
      && same(r1, r2.done));
    const r3 = await viaFile(zip({ "export.xlsx": file }));
    ok("and so does one wrapped in a zip", WalletFile.serialize(direct) === WalletFile.serialize(r3.d));
    ok("a ticker the wallet knows by id is its instrument, with its symbol; one of a bond fund among the bonds, one it does not know among the equities, by its market",
      r1.rows.find(r => r.ticker === "NKE.US").id === "nke" && !r1.rows.find(r => r.ticker === "NKE.US").added && r1.rows.find(r => r.ticker === "NKE.US").currency === "USD"
      && r1.rows.find(r => r.ticker === "OLD.US").added && r1.rows.find(r => r.ticker === "OLD.US").bucket === "sandbox");
    const fund = example();
    const fundRows = Xtb.apply(fund, Xtb.read(xtbSheets({ day: "2026-03-01", names: { "LYQ2.DE": "Lyxor Bond" },
      lots: [{ id: 1, ticker: "LYQ2.DE", volume: 2, openPrice: 100, openDay: "2026-01-05", price: 101 }] }))).rows;
    ok("a bond fund goes among the bonds", fundRows[0].category === "bonds" && fundRows[0].bucket === "bonds" && fundRows[0].added);
  }

  // ---------------------------------------------------------------- a refusal changes nothing
  {
    const eur = (more) => (d) => { d.cash.push({ id: "xtb", name: "XTB", role: "other", currency: "EUR", amount: 100, ...more }); };
    const inCurrency = (currency) => () => { const d = equities(); eur({ currency })(d); return d; };
    const traded = () => {
      const d = equities();
      Xtb.apply(d, bought("NEW.DE"));
      d.transactions.push({ id: "mine", date: "2026-01-02", asset_id: "newde", type: "buy", quantity: 2, price: 1, fee: 0, note: "" });
      return d;
    };
    const dollars = () => {
      const d = equities();
      Xtb.apply(d, bought("NEW.DE"));
      d.assets[0].currency = "USD";
      return d;
    };
    const paid = { ...bought("NEW.DE"), cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 50, comment: "" }] };
    const cases = [
      ["an unknown market", () => bought("VOD.UK"), equities, "err_xtb_market", { ticker: "VOD.UK", market: "UK" }],
      ["a bond fund and no bucket of bonds", () => bought("LYQ2.DE"), equities, "err_xtb_no_bucket", { ticker: "LYQ2.DE" }],
      ["an account kept in another currency than euros", () => paid, inCurrency("PLN"), "err_xtb_account_currency", { currency: "PLN" }],
      ["an export without cash operations into such an account", () => bought("NEW.DE"), inCurrency("USD"), "err_xtb_account_currency", { currency: "USD" }],
      ["an instrument held in another currency than its market's", () => bought("NEW.DE"), dollars, "err_xtb_instrument_currency", { ticker: "NEW.DE", currency: "USD" }],
      ["a quantity which is not the export's after the import", () => bought("NEW.DE"), traded, "err_xtb_quantity", { ticker: "NEW.DE" }],
      ["a bucket of another category", () => bought("NEW.DE"), () => { const d = example(); return d; }, "err_xtb_bucket", { ticker: "NEW.DE", bucket: "metals" }, { "NEW.DE": "metals" }],
      ["a bucket which is none", () => bought("NEW.DE"), equities, "err_xtb_bucket", { ticker: "NEW.DE", bucket: "nowhere" }, { "NEW.DE": "nowhere" }],
      ["a bucket called like something every object has", () => bought("NEW.DE"), equities, "err_xtb_bucket", { ticker: "NEW.DE", bucket: "toString" }, { "NEW.DE": "toString" }],
    ];
    for(const [what, make, start, wanted, vars, buckets] of cases) {
      const r = refusal(d => Xtb.apply(d, make(), buckets), start), p = refusal(d => Xtb.preview(d, make(), buckets), start);
      ok(`${what} is refused with ${wanted}, and the wallet is left as it was`, r?.key === wanted && Object.entries(vars).every(([k, v]) => r.vars[k] === v), JSON.stringify(r));
      ok(`a preview of it refuses the same`, same(p, r), JSON.stringify([p, r]));
      const texts = ["en", "pl", "pt"].map(lang => I18N.t(lang, r.key, r.vars));
      ok(`and says so in every language, its variables filled`, texts.every(t => t && t !== r.key && !/[{}]/.test(t)) && texts.every((t, i) => i === 0 || t !== texts[0]), texts.join(" | "));
    }
    const swiss = refusal(d => Xtb.apply(d, bought("BAR.CH")), example);
    const swissPreview = refusal(d => Xtb.preview(d, bought("BAR.CH")), example);
    ok("an import which would leave a wallet that does not open (an instrument in a currency with no rate) is refused, naming what to correct, and the wallet stays",
      swiss?.key === "err_xtb_result" && swiss.vars.problems.includes("CHF") && same(swissPreview, swiss), JSON.stringify(swiss));
    ok("and says so in every language", ["en", "pl", "pt"].every(lang => I18N.t(lang, swiss.key, swiss.vars).includes(swiss.vars.problems)));
    ok("a wallet with the rate takes it", refusal(d => { d.settings.fx.CHF = 0.95; Xtb.apply(d, bought("BAR.CH")); }, example) === null);
    ok("a quantity which is wrong is told with what the wallet would hold and what the export holds",
      (() => { const r = refusal(d => Xtb.apply(d, bought("NEW.DE")), traded); return r.vars.now === "3" && r.vars.expected === "1"; })());
    // the first refusal of an export is made before the second ticker is read: no instrument of the first stays
    const two = { ...bought("OK.DE"), names: { "OK.DE": "Ok", "VOD.UK": "Vod" },
      lots: [...bought("OK.DE").lots, { id: "2", ticker: "VOD.UK", side: "BUY", volume: 1, openPrice: 10, openDate: "2026-01-05", price: 12 }] };
    ok("an export with a good ticker and a bad one imports nothing of either", key(refusal(d => Xtb.apply(d, two))) === "err_xtb_market");
  }

  // ---------------------------------------------------------------- the preview
  {
    const x = bought("NEW.DE", { cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 50, comment: "" }] });
    const d = example();
    const before = JSON.stringify(d);
    const seen = Xtb.preview(d, read);
    ok("a preview changes nothing of the wallet", JSON.stringify(d) === before && refusal(dd => Xtb.preview(dd, x), example) === null);
    const done = Xtb.apply(d, read);
    ok("and says what the import then does: the same rows, first day, cash, operations and transactions", same(seen, done), JSON.stringify([seen, done]));
    const again = example();
    Xtb.apply(again, read);
    const after = JSON.stringify(again);
    ok("a preview of an import over an import changes nothing, and says what a second import gives", JSON.stringify(Xtb.preview(again, read)) === JSON.stringify(Xtb.apply(again, read)) && JSON.stringify(again) === after);
    ok("a preview takes the choice of a bucket as the import does", Xtb.preview(example(), x, { "NEW.DE": "fortress" }).rows[0].bucket === "fortress"
      && Xtb.preview(example(), x).rows[0].bucket === "sandbox");
  }

  // ---------------------------------------------------------------- the bucket of a new instrument
  {
    const taken = equities();
    Xtb.apply(taken, bought("NEW.DE"));
    ok("a new instrument goes into the last bucket of its category", taken.assets[0].bucket === "last");
    const noBonds = refusal(d => Xtb.apply(d, bought("LYQ2.DE")));
    ok("one of a category without a bucket is refused, saying so", noBonds?.key === "err_xtb_no_bucket" && noBonds.vars.ticker === "LYQ2.DE"
      && noBonds.vars.category === I18N.t("en", "cat_bonds") && I18N.t("en", noBonds.key, noBonds.vars).includes("LYQ2.DE"), JSON.stringify(noBonds));
    const chosen = equities();
    const rows = Xtb.apply(chosen, bought("NEW.DE"), { "NEW.DE": "first" }).rows;
    ok("or into the bucket chosen for its ticker, which is among those of its category", chosen.assets[0].bucket === "first" && rows[0].bucket === "first");
    ok("a choice for a ticker the wallet has already is not read: the instrument stays where it is", (() => {
      const d = example();
      const row = Xtb.apply(d, bought("NKE.US"), { "NKE.US": "fortress" }).rows[0];
      return !row.added && row.bucket === "sandbox" && d.assets.find(a => a.id === "nke").bucket === "sandbox";
    })());
    ok("a choice for a ticker the export does not hold is not read either, and an empty one is none", (() => {
      const d = equities();
      Xtb.apply(d, bought("NEW.DE"), { "OTHER.DE": "first", "NEW.DE": "" });
      const none = equities();
      Xtb.apply(none, bought("NEW.DE"), null);
      return d.assets[0].bucket === "last" && none.assets[0].bucket === "last";
    })());
  }

  // ---------------------------------------------------------------- the account's currency
  {
    /** The wallet with an `xtb` account of 100 in `currency`, and an export which pays 50 in. */
    const kept = (currency) => {
      const d = equities();
      d.cash.push({ id: "xtb", name: "XTB", role: "other", currency, amount: 100 });
      return d;
    };
    const paid = { ...bought("NEW.DE"), cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 50, comment: "" }] };
    const zloty = kept("PLN"), before = JSON.stringify(zloty);
    const refused = refusal(d => Xtb.apply(d, paid), () => kept("PLN"));
    ok("an import into an account kept in another currency than euros is refused, saying so", refused?.key === "err_xtb_account_currency"
      && refused.vars.currency === "PLN" && /PLN.*EUR/.test(I18N.t("en", refused.key, refused.vars)), JSON.stringify(refused));
    let thrown = null;
    try { Xtb.apply(zloty, paid); } catch(e) { thrown = e; }
    ok("and the wallet is left as it was", thrown instanceof Rules.RuleError && JSON.stringify(zloty) === before);
    const dollars = refusal(d => Xtb.apply(d, bought("NEW.DE")), () => kept("USD"));
    ok("so is one of an export without cash operations", dollars?.key === "err_xtb_account_currency" && dollars.vars.currency === "USD", JSON.stringify(dollars));
    const euros = kept("EUR");
    Xtb.apply(euros, paid);
    ok("an account kept in euros takes the import", euros.cash.at(-1).amount === 50 && euros.cash_log.length === 1);
  }

  // ---------------------------------------------------------------- the markets
  {
    const kinds = (ticker) => { try { return Xtb.currencyOf(ticker); } catch(e) { return e instanceof Rules.RuleError ? [e.key, e.vars.ticker, e.vars.market] : `not a rule: ${e.message}`; } };
    ok("a market's currency comes from the ticker", Xtb.currencyOf("NKE.US") === "USD" && Xtb.currencyOf("WEBN.DE") === "EUR"
      && Xtb.currencyOf("CDR.PL") === "PLN");
    ok("an unknown market is refused, not taken for euros", same(kinds("VOD.UK"), ["err_xtb_market", "VOD.UK", "UK"]));
    ok("a ticker with no market, or one called like something every object has, is no market either", same(kinds("VOD"), ["err_xtb_market", "VOD", "VOD"])
      && same(kinds("A.toString"), ["err_xtb_market", "A.toString", "toString"]) && same(kinds("A.__proto__"), ["err_xtb_market", "A.__proto__", "__proto__"]));
  }

  // ---------------------------------------------------------------- the prices paid are the broker's by their note
  {
    const lots = (price) => Array.from({ length: 3 }, (_, i) => ({ id: String(i + 1), ticker: "WEBN.DE", side: "BUY", volume: 1, openPrice: price,
      openDate: `2026-01-0${5 + i}`, price: 100 }));
    const closes = [["2026-01-05", null, "100"], ["2026-01-12", null, "100"]];
    const gap = (price) => {
      const d = equities();
      Xtb.apply(d, { date: "2026-03-01", names: { "WEBN.DE": "World" }, closed: [], cash: [], lots: lots(price) });
      return PriceHistory.takePrices(d, PriceHistory.questions(d, "2026-01-01")[0], closes);
    };
    const far = gap(130), near = gap(101);
    ok("what an import brings counts as the broker's prices paid: a series far from them is not used, one near them is",
      !far.used && far.gap > 8 && near.used && near.gap < 8, JSON.stringify([far, near]));
  }
})().then(() => done(), (e) => { console.log(`  FAIL the suite broke: ${e?.stack ?? e}`); process.exit(1); });
