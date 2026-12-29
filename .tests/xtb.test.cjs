// .tests/xtb.test.cjs
//
// The import of an XTB export (scripts/core/wallet/xtb.js): the records its sheets give, what an import does to a
// wallet and what a preview says of it, every refusal (made before anything changes, with a text in every
// language), the bucket of a new instrument, the currencies of the markets. The exports are made up here
// (.tests/export.cjs), never an account's.
//
// In detail, what it holds: The records of an XTB export made up here, from its sheets and through the reader (also as a
// zip), the import (what it hands back, importing again, what an earlier import brought in), the preview (changes
// nothing, says what the import does), every refusal (made before anything changes, with a text in every language), the
// bucket of a new instrument and its choice, the currencies of the markets, the notes the price history reads.
// The account of the broker, made outside the plan of investing and left as it is by another import.
// Run: tonka test fortress_wallet   (or: node .tests/xtb.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { workbook, xtbSheets, zip } = require("./export.cjs");

const core = loadCore();
const { I18N, Instruments, PriceHistory, Purchases, Rates, Rules, Transactions, WalletFile, WalletHistory, Xlsx, Xtb } = core;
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
/** A wallet with buckets of the bonds and none of the equities, and one with a bucket of each: the first and the last of the equities, and the bonds'. */
const bondsOnly = () => WalletFile.normalize({ version: WalletFile.FORMAT, buckets: { safe: { category: "bonds" } } });
const withBonds = () => WalletFile.normalize({ version: WalletFile.FORMAT, buckets: { safe: { category: "bonds" }, first: { category: "equities" }, last: { category: "equities" } } });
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
    ok("every transaction an import makes is in the instrument's own currency: a currency of null", e.transactions.length > 0 && e.transactions.every(t => t.currency === null));
    // what is money from outside: of the cash operations the deposits only; the shares bought and sold inside the account put nothing in
    {
      const op = (id, type, date, amount, ticker = "") => ({ type, ticker, date, amount, id, comment: "" });
      const y = { date: "2026-03-01", names: { "NKE.US": "Nike", "OLD.DE": "Old" }, closed: [{ id: "7-0", name: "Old", ticker: "OLD.DE", side: "BUY", volume: 5, openPrice: 20,
        openDate: "2026-01-06", closePrice: 30, closeDate: "2026-02-01", comment: "STC Transfer IN" }],
      lots: [{ id: "1", ticker: "NKE.US", side: "BUY", volume: 1, openPrice: 500, openDate: "2026-01-05", price: 500 }],
      cash: [op("1", "Deposit", "2026-01-04", 1000), op("2", "Stock purchase", "2026-01-05", -500, "NKE.US"), op("3", "Dividend", "2026-01-20", 10, "NKE.US"),
        op("4", "Free funds interest", "2026-01-21", 1), op("5", "Withholding tax", "2026-01-22", -2, "NKE.US"), op("6", "Stocks/ETF sale", "2026-02-01", 150, "OLD.DE"),
        op("7", "Free funds interest tax", "2026-02-02", -1), op("8", "Some other type", "2026-02-03", 5)] };
      const e = equities();
      Xtb.apply(e, y);
      e.history = ["2026-01-03", "2026-01-04", "2026-01-05", "2026-01-06", "2026-02-01", "2026-02-10"].map(date => ({ date, investments: 0, cash: 0, house_equity: 0, mortgage: 0, net_worth: 0 }));
      ok("each cash operation of an import is money from outside only where its type is a deposit",
        same(e.cash_log.map(l => l.own), [true, false, false, false, false, false, false, false]), JSON.stringify(e.cash_log));
      ok("a deposit of 1000, a purchase of 500 and a dividend of 10 have put in 1000; a lot which came over from another broker, 100 (5 at 20), whatever it was sold for",
        same(WalletHistory.contributed(e).map(x => x.contributed), [0, 1000, 1000, 1100, 1100, 1100]), JSON.stringify(WalletHistory.contributed(e)));
      const again = WalletFile.parse(WalletFile.serialize(e));
      ok("and a wallet written and read again has put in the same", same(WalletHistory.contributed(again), WalletHistory.contributed(e)) && again.cash_log.every(l => typeof l.own === "boolean"));
      Xtb.apply(e, y);
      ok("importing again keeps the same: what an earlier import brought in is replaced, with its own", same(WalletHistory.contributed(e).map(x => x.contributed), [0, 1000, 1000, 1100, 1100, 1100]) && e.cash_log.length === 8);
    }
    const own = wallet();
    own.cash_log.push({ id: "mine", date: "2025-12-01", account_id: "safe", amount: 7, note: "", own: true }, { id: "mine2", date: "2025-12-02", account_id: "safe", amount: 8, note: "", own: true });
    ok("the operations are those of the export, not those of the wallet's log", Xtb.preview(own, x).operations === 2 && Xtb.apply(own, x).operations === 2 && own.cash_log.length === 4);
    ok("what is held before an import is whatever holds the instrument: the opening quantity, the wallet's own transactions and an earlier import",
      (() => {
        const f = wallet();
        f.assets[0].opening_quantity = 2;
        // a purchase and a sale of its own, of one unit each: the export's quantity is still the one the wallet ends with
        f.transactions.push({ id: "mine-1", date: "2026-01-02", asset_id: "webg", type: "buy", quantity: 1, price: 9, fee: 0, note: "" },
          { id: "mine-2", date: "2026-01-03", asset_id: "webg", type: "sell", quantity: 1, price: 9, fee: 0, note: "" });
        const first = Xtb.apply(f, x).rows[0], second = Xtb.preview(f, x).rows[0], third = Xtb.apply(f, x).rows[0];
        return first.before === 2 && first.now === 3 && second.before === 3 && second.now === 3 && third.before === 3 && third.now === 3
          && f.assets[0].opening_quantity === 0 && f.transactions.length === 5;
      })());
    ok("an instrument the import adds was held as 0 before it, and a second import of the same export finds every instrument held as it ends",
      same(Xtb.apply(wallet(), x).rows.map(r => r.before), [0, 0]) && same((() => { const f = wallet(); Xtb.apply(f, x); return Xtb.preview(f, x).rows.map(r => [r.before, r.now]); })(), [[3, 3], [0, 0]]));
    // what it counts, what it keeps as a price, and how it finds the instrument of a ticker
    const trades = () => {
      const f = wallet();
      f.assets.push(WalletFile.instrument({ id: "other", name: "Other", category: "equities", bucket: "core", currency: "EUR" }));
      f.transactions.push({ id: "own-1", date: "2026-01-02", asset_id: "other", type: "buy", quantity: 2, price: 5, fee: 0, note: "" },
        { id: "own-2", date: "2026-01-03", asset_id: "other", type: "buy", quantity: 1, price: 6, fee: 0, note: "" });
      return f;
    };
    const counted = trades(), again = trades();
    ok("the transactions it counts are every one the wallet holds after the import, its own among them, and a second import counts the same",
      Xtb.preview(counted, x).transactions === 5 && Xtb.apply(counted, x).transactions === 5 && counted.transactions.length === 5
      && Xtb.apply(counted, x).transactions === 5 && Xtb.apply(again, x).transactions === counted.transactions.length);
    ok("the report's day gets the broker's current price as a price point", same(d.prices.webg["2026-03-01"], [null, 12]), JSON.stringify(d.prices.webg));
    const lot = (price, more = {}) => ({ id: "1", ticker: "TINY.DE", side: "BUY", volume: 1, openPrice: price, openDate: "2026-01-05", price: 12, ...more });
    const tiny = (price) => {
      const f = equities();
      const r = Xtb.apply(f, bought("TINY.DE", { lots: [lot(price)] })); // the prices of the wallet are replaced by it: read them after
      return f.prices[r.rows[0].id] ?? null;
    };
    ok("the price of a lot below a cent is no price point, and that of a cent is",
      !tiny(0.009)["2026-01-05"] && same(tiny(0.01)["2026-01-05"], [null, 0.01]) && same(tiny(0.0099)["2026-03-01"], [null, 12]), JSON.stringify([tiny(0.009), tiny(0.01)]));
    const shut = (price) => {
      const f = equities();
      const r = Xtb.apply(f, bought("TINY.DE", { lots: [], closed: [{ id: "5-0", name: "Tiny", ticker: "TINY.DE", side: "BUY", volume: 1, openPrice: price,
        openDate: "2026-01-05", closePrice: 3, closeDate: "2026-02-01", comment: "" }] }));
      return f.prices[r.rows[0].id];
    };
    ok("so is that of a lot which was sold: its close is a price point, its open only when it is a price",
      !shut(0.005)["2026-01-05"] && same(shut(0.005)["2026-02-01"], [null, 3]) && same(shut(7)["2026-01-05"], [null, 7]));
    const cents = (...amounts) => {
      const f = equities();
      const r = Xtb.apply(f, bought("A.DE", { cash: amounts.map((amount, i) => ({ id: String(i + 1), type: "Deposit", ticker: "", date: "2026-01-04", amount, comment: "" })) }));
      return [r.cash, f.cash.find(c => c.id === "xtb").amount];
    };
    ok("the balance of the account is in cents, the sum of operations which are not", same(cents(0.1, 0.2), [0.3, 0.3]) && same(cents(0.1, 0.7), [0.8, 0.8])
      && same(cents(10.005, 20.004), [30.01, 30.01]) && same(cents(0.1, 0.2, -0.3), [0, 0]), JSON.stringify([cents(0.1, 0.2), cents(0.1, 0.7), cents(0.1, 0.2, -0.3)]));
    const closed = (id, price, day) => ({ id, name: "Old", ticker: "OLD.US", side: "BUY", volume: 1, openPrice: 10, openDate: "2026-01-05", closePrice: price, closeDate: day, comment: "" });
    const sold = equities();
    const out = Xtb.apply(sold, bought("OLD.US", { lots: [], closed: [closed("1-0", 20, "2026-02-01"), closed("2-1", 30, "2026-03-01"), closed("3-2", 40, "2026-01-20")] }));
    const oldAsset = sold.assets.find(a => a.id === out.rows[0].id);
    ok("an instrument sold out takes the price and the day of its last sale, whatever the order of the export", oldAsset.price === 30 && oldAsset.price_updated === "2026-03-01"
      && out.rows[0].now === 0 && out.rows[0].price === 30, JSON.stringify([oldAsset.price, oldAsset.price_updated]));
    const mine = wallet();
    mine.assets.push(WalletFile.instrument({ id: "mine", name: "Mine", ticker: "ZZZ.DE", category: "equities", bucket: "core", currency: "EUR" }));
    const found = Xtb.apply(mine, bought("ZZZ.DE"));
    ok("the instrument of the wallet which has the ticker is the one imported into, when no table of tickers knows it: none is added",
      found.rows[0].id === "mine" && found.rows[0].added === false && mine.assets.length === 2 && mine.assets.find(a => a.id === "mine").opening_quantity === 0
      && Transactions.quantities(mine).mine === 1 && !Object.hasOwn(Transactions.quantities(mine), "zzzde"));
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
    ok("a ticker the wallet knows by id is its instrument, with its symbol; one it does not know is a new instrument among the equities, with the currency of its market",
      r1.rows.find(r => r.ticker === "NKE.US").id === "nke" && !r1.rows.find(r => r.ticker === "NKE.US").added && r1.rows.find(r => r.ticker === "NKE.US").currency === "USD"
      && r1.rows.find(r => r.ticker === "OLD.US").added && r1.rows.find(r => r.ticker === "OLD.US").bucket === "sandbox");
    const fund = example();
    const fundRows = Xtb.apply(fund, Xtb.read(xtbSheets({ day: "2026-03-01", names: { "LYQ2.DE": "Lyxor Bond" },
      lots: [{ id: 1, ticker: "LYQ2.DE", volume: 2, openPrice: 100, openDay: "2026-01-05", price: 101 }] }))).rows;
    ok("a bond fund, LYQ2.DE, goes among the equities like any new instrument, in the last bucket of them, though the wallet has a bucket of bonds",
      fundRows[0].category === "equities" && fundRows[0].bucket === "sandbox" && fundRows[0].added
      && fund.assets.find(a => a.ticker === "LYQ2.DE").category === "equities" && fund.assets.find(a => a.ticker === "LYQ2.DE").bucket === "sandbox");
  }

  // ---------------------------------------------------------------- the account of the broker and the plan of investing
  {
    const records = () => ({ ...bought("NEW.DE"), cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 50, comment: "" }] });
    const made = equities();
    Xtb.apply(made, records());
    const account = () => made.cash.find(c => c.id === "xtb");
    ok("the account an import makes is outside the plan of investing, with a target of 0, and the wallet opens", account().in_plan === false && account().target_pct === 0 && !WalletFile.check(made).length
      && !core.Valuation.planRows(made).some(r => r.kind === "account"));
    Object.assign(account(), { in_plan: true, target_pct: 100 });
    made.categories.equities.target_pct = 0;
    Xtb.apply(made, records());
    ok("an import over an import leaves the account where the owner put it: in the plan, with its target, and the money it holds is what the export says", account().in_plan === true && account().target_pct === 100
      && account().amount === 50 && made.cash.filter(c => c.id === "xtb").length === 1 && !WalletFile.check(made).length);
    const outside = equities();
    outside.cash.push({ id: "xtb", name: "XTB", role: "other", currency: "EUR", amount: 5, in_plan: false, target_pct: 0 });
    Xtb.apply(outside, records());
    ok("and one which the owner left outside stays outside it", outside.cash.find(c => c.id === "xtb").in_plan === false && outside.cash.find(c => c.id === "xtb").target_pct === 0);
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
      ["a bond fund and no bucket of the equities (the wallet has one of bonds)", () => bought("LYQ2.DE"), bondsOnly, "err_xtb_no_bucket", { ticker: "LYQ2.DE" }],
      ["a ticker of the table and no bucket of the equities (the wallet has one of bonds)", () => bought("NKE.US"), bondsOnly, "err_xtb_no_bucket", { ticker: "NKE.US" }],
      ["a ticker the import does not know and no bucket of the equities (the wallet has one of bonds)", () => bought("NEW.DE"), bondsOnly, "err_xtb_no_bucket", { ticker: "NEW.DE" }],
      ["a bond fund and no bucket at all", () => bought("LYQ2.DE"), () => WalletFile.normalize({ version: WalletFile.FORMAT }), "err_xtb_no_bucket", { ticker: "LYQ2.DE" }],
      ["a bucket of the bonds chosen for a bond fund", () => bought("LYQ2.DE"), withBonds, "err_xtb_bucket", { ticker: "LYQ2.DE", bucket: "safe" }, { "LYQ2.DE": "safe" }],
      ["a bucket of the bonds chosen for a new ticker", () => bought("NEW.DE"), withBonds, "err_xtb_bucket", { ticker: "NEW.DE", bucket: "safe" }, { "NEW.DE": "safe" }],
      ["an account kept in another currency than euros", () => paid, inCurrency("PLN"), "err_xtb_account_currency", { currency: "PLN" }],
      ["an export without cash operations into such an account", () => bought("NEW.DE"), inCurrency("USD"), "err_xtb_account_currency", { currency: "USD" }],
      ["an instrument held in another currency than its market's", () => bought("NEW.DE"), dollars, "err_xtb_instrument_currency", { ticker: "NEW.DE", currency: "USD" }],
      ["a quantity which is not the export's after the import", () => bought("NEW.DE"), traded, "err_xtb_quantity", { ticker: "NEW.DE", name: "NEW.DE" }],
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
    ok("so does one to which the currency is added, as the page adds it: the refusal for a missing rate is mended by adding the currency",
      refusal(d => { Rates.add(d, "chf", 0.95); Xtb.apply(d, bought("BAR.CH")); }, example) === null
      && refusal(d => { Rates.add(d, "chf", 0.95); Xtb.preview(d, bought("BAR.CH")); }, example) === null
      && (() => { const d = example(); Rates.add(d, "chf", 0.95); const r = Xtb.apply(d, bought("BAR.CH")); return r.rows[0].currency === "CHF" && d.assets.at(-1).currency === "CHF"; })());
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
    const noShares = refusal(d => Xtb.apply(d, bought("LYQ2.DE")), bondsOnly);
    ok("a new instrument with no bucket of the equities is refused, saying so, the equities named in the wallet's language", noShares?.key === "err_xtb_no_bucket" && noShares.vars.ticker === "LYQ2.DE"
      && noShares.vars.category === I18N.t("en", "cat_equities") && I18N.t("en", noShares.key, noShares.vars).includes("LYQ2.DE"), JSON.stringify(noShares));
    ok("and the equities are named in the wallet's language: in Polish and Portuguese the wallet's own word", ["pl", "pt"].every(language => {
      const r = refusal(dd => Xtb.apply(dd, bought("LYQ2.DE")), () => { const d = bondsOnly(); d.settings.language = language; return d; });
      return r?.key === "err_xtb_no_bucket" && r.vars.category === I18N.t(language, "cat_equities") && r.vars.category !== I18N.t("en", "cat_equities");
    }));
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

  // ---------------------------------------------------------------- an ETF of bonds is a share
  {
    const tickers = ["WEBN.DE", "NKE.US", "NEW.DE", "LYQ2.DE"]; // one of the table with an instrument the wallet lacks, one of the table, one it does not know, the fund
    const many = (extra = {}) => ({ ...bought("NEW.DE"), names: Object.fromEntries(tickers.map(t => [t, t])), ...extra,
      lots: tickers.map((ticker, i) => ({ id: String(i + 1), ticker, side: "BUY", volume: 1, openPrice: 10, openDate: "2026-01-05", price: 12 })) });
    ok("every new instrument of an import is of the equities, whatever its ticker: one of the table, one it does not know, and LYQ2.DE, with a bucket of bonds in the wallet and without",
      [withBonds, equities].every(start => {
        const d = start();
        const rows = Xtb.apply(d, many()).rows;
        return rows.length === 4 && rows.every(r => r.added && r.category === "equities" && r.bucket === "last")
          && tickers.every(t => d.assets.find(a => a.ticker === t)?.category === "equities" && d.assets.find(a => a.ticker === t).bucket === "last");
      }));
    ok("the bucket chosen for LYQ2.DE among the equities is the one it goes into, the last of them where none is chosen", (() => {
      const d = withBonds();
      const rows = Xtb.apply(d, many(), { "LYQ2.DE": "first" }).rows;
      return rows.find(r => r.ticker === "LYQ2.DE").bucket === "first" && rows.find(r => r.ticker === "NEW.DE").bucket === "last"
        && d.assets.find(a => a.ticker === "LYQ2.DE").bucket === "first";
    })());
    ok("a preview says the same categories and buckets as the import, with a bucket of bonds in the wallet and without", [withBonds, equities].every(start => {
      const seen = Xtb.preview(start(), many(), { "LYQ2.DE": "first" }).rows.map(r => [r.ticker, r.category, r.bucket]);
      const made = Xtb.apply(start(), many(), { "LYQ2.DE": "first" }).rows.map(r => [r.ticker, r.category, r.bucket]);
      return same(seen, made) && seen.every(([, category]) => category === "equities");
    }));
    // a wallet which has the fund among its bonds already (an earlier import put it there, or it was added by hand)
    const lying = (more = {}) => {
      const d = withBonds();
      d.assets.push(WalletFile.instrument({ id: "lyq2de", name: "Lyxor Bond", category: "bonds", bucket: "safe", currency: "EUR", ticker: "LYQ2.DE", ...more }));
      d.transactions.push({ id: "xtb-1-buy", date: "2025-12-01", asset_id: "lyq2de", type: "buy", quantity: 7, price: 90, currency: null, fee: 0, note: "XTB" });
      return d;
    };
    const fundOnly = { ...bought("LYQ2.DE"), lots: [{ id: "1", ticker: "LYQ2.DE", side: "BUY", volume: 2, openPrice: 100, openDate: "2026-01-05", price: 101 }] };
    ok("an instrument the wallet has already, LYQ2.DE among the bonds, stays in its bucket of the bonds: found by its ticker or by its id, whatever bucket is chosen", [{}, { ticker: "" }].every(more => {
      const d = lying(more);
      const row = Xtb.apply(d, fundOnly, { "LYQ2.DE": "last" }).rows[0];
      const a = d.assets.find(x => x.id === "lyq2de");
      return !row.added && row.category === "bonds" && row.bucket === "safe" && a.category === "bonds" && a.bucket === "safe" && d.assets.length === 1;
    }));
    ok("and what the import brings in replaces what an earlier one did, as always: the transactions of the earlier one are exchanged for the export's, and the price is the export's", (() => {
      const d = lying();
      Xtb.apply(d, fundOnly);
      const own = d.transactions.filter(t => t.asset_id === "lyq2de");
      return same(own.map(t => [t.id, t.date, t.quantity, t.price]), [["xtb-1-buy", "2026-01-05", 2, 100]]) && d.assets.find(a => a.id === "lyq2de").price === 101
        && d.assets.find(a => a.id === "lyq2de").opening_quantity === 0;
    })());
    ok("a preview of it says the same: the fund is no new instrument and lies in the bonds, and nothing of the wallet changes", (() => {
      const d = lying(), before = JSON.stringify(d);
      const seen = Xtb.preview(d, fundOnly).rows[0];
      return JSON.stringify(d) === before && !seen.added && seen.category === "bonds" && seen.bucket === "safe" && same(seen, Xtb.apply(lying(), fundOnly).rows[0]);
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

  // the account of the broker is in euros whatever currency the wallet counts in: its amounts are not converted, they are counted
  {
    const { Start, Valuation } = core;
    const zloty = () => Start.fresh("en", ["equities"], "PLN"); // 1 EUR = 4.3 PLN, 1 EUR = 1.09 USD
    const records = { date: "2026-03-01", names: { "WEBN.DE": "World", "NKE.US": "Nike" }, closed: [],
      cash: [{ type: "Deposit", ticker: "", date: "2026-01-04", amount: 100, id: "9", comment: "" }],
      lots: [{ id: "1", ticker: "WEBN.DE", side: "BUY", volume: 3, openPrice: 10, openDate: "2026-01-05", price: 12 },
        { id: "2", ticker: "NKE.US", side: "BUY", volume: 1, openPrice: 70, openDate: "2026-02-02", price: 75 }] };
    const d = zloty();
    const imported = Xtb.apply(d, records);
    ok("an import into a wallet in zloty makes the account of the broker in euros, holding the 100 euros of the deposit, and the instruments in the currency of their markets",
      same(d.cash, [{ id: "xtb", name: "XTB", role: "other", currency: "EUR", amount: 100, in_plan: false, target_pct: 0 }]) && d.assets.map(a => a.currency).join() === "EUR,USD" && imported.cash === 100
      && d.settings.base_currency === "PLN" && !WalletFile.check(d).length, JSON.stringify(d.cash));
    ok("what the import brings is counted in zloty by the rates: the account 100 EUR are 430 PLN, 3 shares at 12 EUR 154.80, one at 75 USD 75 / 1.09 * 4.3",
      (() => { const s = Valuation.summary(d); return Math.abs(s.cash_total - 430) < 1e-9 && Math.abs(s.investments - (36 * 4.3 + 75 / 1.09 * 4.3)) < 1e-9; })());
    ok("its purchases are in the instrument's own currency, with no fee of the broker's: nothing of the amounts is converted by the import",
      d.transactions.every(t => t.currency === null && t.fee === 0) && d.transactions.map(t => t.price).join() === "10,70");
    ok("an account of the broker in zloty is refused as one in dollars is: it is in euros, whatever the wallet counts in, and nothing changed", (() => {
      const x = zloty();
      x.cash.push({ id: "xtb", name: "XTB", role: "other", currency: "PLN", amount: 0 });
      const r = refusal(y => Xtb.apply(y, records), () => x);
      return r?.key === "err_xtb_account_currency" && r.vars.currency === "PLN";
    })());
    ok("a preview of an import into a wallet in zloty says what the import does, and changes nothing", (() => {
      const x = zloty(), before = JSON.stringify(x), said = Xtb.preview(x, records);
      return JSON.stringify(x) === before && said.cash === 100 && said.rows.length === 2;
    })());
  }
  // the symbols at the price service of the tickers the import knows, worked out by hand: what the import gives a new
  // instrument, what `Xtb.symbolOf` says and what the form's symbol of a ticker typed in a broker's way comes to
  {
    const TABLE = { "WEBN.DE": "WEBN.XETRA", "ZPRS.DE": "ZPRS.XETRA", "EMXC.DE": "EMXC.XETRA", "VWCG.DE": "VWCG.XETRA", "CNYA.DE": "36BZ.XETRA", "2B77.DE": "2B77.XETRA",
      "NKE.US": "NKE.US", "GPC.US": "GPC.US", "GALP.PT": "GALP.LS" };
    const imported = Object.fromEntries(Object.keys(TABLE).map(t => { const d = equities(); Xtb.apply(d, bought(t)); return [t, d.assets.find(a => a.ticker === t)?.price_symbol]; }));
    ok("the import gives each ticker of its table the symbol at the price service which the table has",
      same(imported, TABLE), JSON.stringify(imported));
    ok("the table's symbol of a ticker is what `Xtb.symbolOf` gives, an empty text for a ticker it does not list or for what is no ticker",
      Object.entries(TABLE).every(([t, s]) => Xtb.symbolOf(t) === s) && ["NEW.DE", "nke.us", "toString", "__proto__", "", 7, null, undefined].every(t => Xtb.symbolOf(t) === ""));
    ok("a ticker typed in a broker's way has the symbol the import gives it, and an instrument the import adds of a ticker the table lacks has none, as before",
      Object.entries(TABLE).every(([t, s]) => PriceHistory.symbolFor(t) === s)
      && (() => { const d = equities(); Xtb.apply(d, bought("NEW.DE")); return d.assets.find(a => a.ticker === "NEW.DE").price_symbol === ""; })());
  }
  // the ticker of a symbol in a broker's way, and an import which finds a paper by its symbol (a paper a search made, or one typed in another way)
  {
    const TABLE = { "WEBN.XETRA": "WEBN.DE", "36BZ.XETRA": "CNYA.DE", "NKE.US": "NKE.US", "GALP.LS": "GALP.PT", "PKN.WAR": "PKN.PL", "PKY1.F": "PKY1.F", "NESN.SW": "NESN.CH" };
    ok("a symbol is the ticker the broker writes: the table of the import first (the symbol 36BZ.XETRA is CNYA.DE), else the ending of the broker's of the exchange, and one the broker has no ending for stays",
      Object.entries(TABLE).every(([s, t]) => Xtb.tickerOf(s) === t), JSON.stringify(Object.keys(TABLE).map(s => Xtb.tickerOf(s))));
    ok("the ticker of a symbol of an exchange the table lacks, or of what is no symbol, is none", ["PKY.LSE", "PKN", "", null, 7, undefined].every(s => Xtb.tickerOf(s) === ""));
    ok("every symbol the import's table lists gives its own ticker back", ["WEBN.DE", "ZPRS.DE", "EMXC.DE", "VWCG.DE", "CNYA.DE", "2B77.DE", "NKE.US", "GPC.US", "GALP.PT"].every(t => Xtb.tickerOf(Xtb.symbolOf(t)) === t));

    const orlen = (more = {}) => { const d = equities(); d.assets.push(WalletFile.instrument({ id: "orlen", name: "Orlen", category: "equities", bucket: "last", currency: "PLN", price_symbol: "PKN.WAR", ticker: "WSE:PKN", ...more })); return d; };
    const lots = (ticker) => bought(ticker, { names: { [ticker]: "Orlen SA" } });
    const d = orlen();
    const r = Xtb.apply(d, lots("PKN.PL"));
    ok("an instrument which holds the symbol of the broker's ticker in the currency of its market is that one: the import adds none and puts its purchase there (PKN.PL is PKN.WAR, in zlotys)",
      d.assets.length === 1 && d.transactions.length === 1 && d.transactions[0].asset_id === "orlen" && d.assets[0].ticker === "PKN.PL", JSON.stringify(d.assets.map(a => a.id)));
    ok("and the preview says the same, as the import does", (() => { const e = orlen(); const said = Xtb.preview(e, lots("PKN.PL")); return said.rows.length === 1 && said.rows[0].added === false && e.assets.length === 1; })(), JSON.stringify(Xtb.preview(orlen(), lots("PKN.PL"))));
    ok("importing again is the same: still one instrument", (() => { Xtb.apply(d, lots("PKN.PL")); return d.assets.length === 1 && d.transactions.length === 1; })());
    const two = orlen();
    two.assets.push(WalletFile.instrument({ id: "orlen2", name: "Orlen again", category: "equities", bucket: "last", currency: "PLN", price_symbol: "PKN.WAR", ticker: "ORL2" }));
    Xtb.apply(two, lots("PKN.PL"));
    ok("with two instruments of that symbol it does not guess: a third is added", two.assets.length === 3 && two.assets.at(-1).ticker === "PKN.PL");
    const other = orlen({ currency: "EUR" });
    Xtb.apply(other, lots("PKN.PL"));
    ok("one with the symbol in another currency than the market's is not it, and neither is one with another symbol", other.assets.length === 2 && orlen({ price_symbol: "PKN.US" }).assets.length === 1
      && (() => { const e = orlen({ price_symbol: "PKO.WAR" }); Xtb.apply(e, lots("PKN.PL")); return e.assets.length === 2; })());
    const byTicker = orlen({ ticker: "PKN.PL", price_symbol: "" });
    byTicker.assets.push(WalletFile.instrument({ id: "twin", name: "Twin", category: "equities", bucket: "last", currency: "PLN", price_symbol: "PKN.WAR", ticker: "TWIN" }));
    Xtb.apply(byTicker, lots("PKN.PL"));
    ok("the ticker comes first: an instrument written with it is the one, though another holds the symbol", byTicker.assets.length === 2 && byTicker.transactions[0].asset_id === "orlen");
    ok("the import's own table comes first of all: WEBN.DE is its instrument `webg` even where another one holds the symbol", (() => {
      const e = equities(); e.assets.push(WalletFile.instrument({ id: "webg", name: "World", category: "equities", bucket: "last", currency: "EUR", price_symbol: "" }), WalletFile.instrument({ id: "mine", name: "Mine", category: "equities", bucket: "last", currency: "EUR", price_symbol: "WEBN.XETRA", ticker: "MINE" }));
      Xtb.apply(e, lots("WEBN.DE"));
      return e.assets.length === 2 && e.transactions[0].asset_id === "webg";
    })());
    ok("a symbol of an exchange the broker has no ending for (Frankfurt, `.F`) names no ticker, so it finds nothing by symbol and an import of a ticker of no market is refused as before", (() => {
      const e = equities(); e.assets.push(WalletFile.instrument({ id: "f", name: "F", category: "equities", bucket: "last", currency: "EUR", price_symbol: "PKY1.F", ticker: "PKY1.F" }));
      return key(refusal(x => Xtb.apply(x, lots("PKY1.F")), () => e)) === "err_xtb_market";
    })());
  }
  // a paper which a search made, whichever row of the import's table it is: the table's rows are gone through, none is written by hand
  {
    const table = Xtb.listed();
    /** The rows of the table for which `test` is not so. */
    const bad = (test) => table.filter(row => !test(row)).map(row => row.ticker);
    /** A wallet which has what a search and a purchase made of the row's symbol (under `ticker`), the purchase taken out again, and the import of the row's ticker made on it. */
    const bought_ = (row, ticker) => {
      const d = equities();
      const r = Purchases.record(d, { paper: { name: "Paper", ticker, symbol: row.symbol, currency: Xtb.currencyOf(row.ticker), bucket: "last" },
        quantity: 1, price: 10, date: "2026-01-05", rate: 1.1 }, "2026-03-02");
      Transactions.remove(d, [d.transactions.at(-1).id]);
      Xtb.apply(d, bought(row.ticker));
      return { d, id: r.assetId };
    };
    const rated = () => { const d = equities(); d.settings.fx.USD = 1.1; return d; };
    const one = ({ d, id }) => d.assets.length === 1 && d.assets[0].id === id && d.transactions.length === 1 && d.transactions[0].asset_id === id;
    ok("the import's table has its rows, each with a ticker, an id and a symbol of its own", table.length === 9 && table.every(r => r.ticker && r.id && r.symbol)
      && new Set(table.map(r => r.ticker)).size === 9 && new Set(table.map(r => r.id)).size === 9);
    ok("a paper bought by a search, with the ticker the broker writes for its symbol, is the one instrument of the import, whichever row of the import's table it is",
      bad(row => one(bought_(row, Xtb.tickerOf(row.symbol)))).length === 0, JSON.stringify(bad(row => one(bought_(row, Xtb.tickerOf(row.symbol))))));
    ok("a paper of the table's symbol which has a ticker of its own typed is the one instrument too, found by its symbol alone, whichever row it is: and it has the broker's ticker then",
      bad(row => { const b = bought_(row, "MINE"); return one(b) && b.d.assets[0].ticker === row.ticker; }).length === 0);
    ok("where the wallet has none of them, a row of the table is added with the id the table gives it and its symbol, as before",
      bad(row => { const d = rated(); Xtb.apply(d, bought(row.ticker)); return d.assets.length === 1 && d.assets[0].id === row.id && d.assets[0].price_symbol === row.symbol; }).length === 0);
    ok("and where the wallet has the instrument of that id, it is that one, whatever it holds of a symbol",
      bad(row => {
        const d = rated();
        d.assets.push(WalletFile.instrument({ id: row.id, name: "Mine", category: "equities", bucket: "last", currency: Xtb.currencyOf(row.ticker), price_symbol: "ZZZ.US" }));
        Xtb.apply(d, bought(row.ticker));
        return d.assets.length === 1 && d.transactions.length === 1 && d.transactions[0].asset_id === row.id;
      }).length === 0);
  }
  // two tickers of one export are two instruments, however the rows are ordered: an instrument is given to one ticker at most
  {
    const lotsOf = (tickers) => ({ date: "2026-03-01", names: Object.fromEntries(tickers.map(t => [t, t])), closed: [], cash: [],
      lots: tickers.map((ticker, i) => ({ id: String(i + 1), ticker, side: "BUY", volume: 1, openPrice: 10, openDate: "2026-01-05", price: 12 })) });
    /** What an import leaves, as a list which does not depend on the order things were added in: each instrument, its ticker, its symbol and the quantity of it. */
    const left = (d) => { const q = Transactions.quantities(d); return d.assets.map(a => [a.id, a.ticker, a.price_symbol, q[a.id] ?? 0].join(" ")).sort(); };
    const mine = (more) => { const d = equities(); d.assets.push(WalletFile.instrument({ id: "mine", name: "Mine", category: "equities", bucket: "last", currency: "EUR", ...more })); return d; };
    const crossed = (tickers) => { const d = mine({ ticker: "AAA.DE", price_symbol: "BBB.XETRA" }); const r = Xtb.apply(d, lotsOf(tickers)); return { d, r }; };
    const ab = crossed(["AAA.DE", "BBB.DE"]), ba = crossed(["BBB.DE", "AAA.DE"]);
    ok("an instrument with the ticker of one row and the symbol of another is the first row's alone: the other is a new instrument, and the import is not refused",
      ab.d.assets.length === 2 && ab.d.assets.find(a => a.id === "mine").ticker === "AAA.DE" && ab.d.assets.some(a => a.ticker === "BBB.DE" && a.id !== "mine"), JSON.stringify(left(ab.d)));
    ok("and it is so in the other order of the rows: the same instruments, with the same tickers and quantities", same(left(ab.d), left(ba.d)) && ba.d.assets.length === 2, JSON.stringify([left(ab.d), left(ba.d)]));
    ok("the preview says the same in both orders: one instrument kept, one added", [["AAA.DE", "BBB.DE"], ["BBB.DE", "AAA.DE"]].every(t => {
      const said = Xtb.preview(mine({ ticker: "AAA.DE", price_symbol: "BBB.XETRA" }), lotsOf(t));
      return said.rows.length === 2 && said.rows.filter(r => r.added).length === 1 && said.rows.find(r => r.ticker === "AAA.DE").added === false;
    }));
    // two tickers which stand for one symbol: the table's CNYA.DE is 36BZ.XETRA and so is a plain 36BZ.DE
    const both = (tickers) => { const d = mine({ ticker: "MINE", price_symbol: "36BZ.XETRA" }); Xtb.apply(d, lotsOf(tickers)); return d; };
    const cn = both(["CNYA.DE", "36BZ.DE"]), nc = both(["36BZ.DE", "CNYA.DE"]);
    ok("two tickers which stand for the same symbol do not both take its instrument, nor does either: it is left as it was and both are new, whichever comes first",
      cn.assets.length === 3 && same(left(cn), left(nc)) && cn.assets.find(a => a.id === "mine").ticker === "MINE", JSON.stringify([left(cn), left(nc)]));
    const alone = mine({ ticker: "MINE", price_symbol: "36BZ.XETRA" });
    Xtb.apply(alone, lotsOf(["CNYA.DE"]));
    ok("a ticker alone which stands for the symbol takes it, as before", alone.assets.length === 1 && alone.assets[0].ticker === "CNYA.DE");
    const taken = mine({ ticker: "CNYA.DE", price_symbol: "ZZZ.XETRA" });
    taken.assets.push(WalletFile.instrument({ id: "other", name: "Other", category: "equities", bucket: "last", currency: "EUR", ticker: "OTH", price_symbol: "36BZ.XETRA" }));
    Xtb.apply(taken, lotsOf(["CNYA.DE", "36BZ.DE"]));
    ok("an instrument which a ticker of the export has by its own ticker is kept from the symbols of the others, but one which none has is free: the other holds 36BZ.XETRA, and is taken by the one ticker left",
      taken.assets.length === 2 && taken.assets.find(a => a.id === "mine").ticker === "CNYA.DE" && taken.assets.find(a => a.id === "other").ticker === "36BZ.DE", JSON.stringify(left(taken)));
  }
})().then(() => done(), (e) => { console.log(`  FAIL the suite broke: ${e?.stack ?? e}`); process.exit(1); });
