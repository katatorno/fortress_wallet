// .tests/instruments.test.cjs
//
// Instruments: adding one, the save of their table (a move, a deletion, a price symbol, a changed series
// removing its prices), and the category an instrument takes from its bucket.
//
// In detail, what it holds: An instrument added, the save of the table (price symbols, a move, a deletion, a changed
// series removing its prices and what was asked about it), the category an instrument takes from its bucket, the opening
// stock (the equities' table): what is listed (a price paid of 0 is a price) and what is refused of its save.
// Run: tonka test fortress_wallet   (or: node .tests/instruments.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, near, helpers } = require("./check.cjs");

const core = loadCore();
const { Advice, Buckets, I18N, Instruments, Rates, Rules, Texts, WalletFile } = core;
const { example, asset, opens, refusal } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);
/** Percentages for every instrument of a bucket: the given ones, 0 for the others. */
const targets = (d, bucket, given) => Object.fromEntries(
  d.assets.filter(a => a.bucket === bucket).map(a => [a.id, given[a.id] || 0]));

// ---------------------------------------------------------------- a new instrument
{
  const fields = { name: " Platinum ", ticker: "XPT", bucket: "metals", currency: "USD", opening_quantity: "2", price: 31.5,
    unit: "oz" };
  const add = (d, change) => Instruments.add(d, { ...fields, ...change }, "2026-11-27");
  const why = (change) => refusal(d => add(d, change));
  {
    const d = example();
    const redone = add(d);
    const { id, ...rest } = d.assets.at(-1);
    ok("an instrument is added complete, in its bucket's category, at 0%", !!id && !redone.length
      && JSON.stringify(rest) === JSON.stringify({ name: "Platinum", ticker: "XPT", category: "metals", bucket: "metals",
        currency: "USD", opening_quantity: 2, price: 31.5, unit: "oz", price_updated: "2026-11-27", price_symbol: "XPT.US",
        quote_units: 1, price_asked: {}, bought: null, paid: null, paid_currency: null, bond_kind: null, bond_rates: [], target_in_bucket: 0, alert_price: null }), JSON.stringify(rest));
    ok("the wallet with it opens", opens(d), WalletFile.check(d).join("; "));
  }
  {
    const d = example();
    add(d, { ticker: undefined, opening_quantity: null, price: null, unit: "", currency: "EUR" });
    const a = d.assets.at(-1);
    ok("empty numbers are 0, an empty unit pcs", a.opening_quantity === 0 && a.price === 0 && a.unit === "pcs"
      && a.ticker === "" && opens(d), JSON.stringify(a));
  }
  {
    const d = example();
    asset(d, "gold").target_in_bucket = 70;
    const redone = add(d);
    ok("a bucket whose targets do not add up is recalculated, and named", redone.join() === "metals"
      && Buckets.isWhole(Buckets.targetSum(d.assets, "metals")) && opens(d), redone.join());
  }
  for(const [what, name] of [["without a name", ""], ["with a name of spaces", "  "], ["with no name given", null]]) {
    ok(`an instrument ${what} is refused`, why({ name }) === "warn_name_required");
  }
  for(const [what, bucket] of [["without a bucket", ""], ["of a bucket that is none", "nope"],
    ["of a bucket named like an object's own part", "constructor"]]) {
    ok(`an instrument ${what} is refused`, why({ bucket }) === "warn_bucket_required");
  }
  ok("a currency the wallet has no rate for is refused", why({ currency: "GBP" }) === "err_value_choice");
  ok("a price of -5 is refused by the form", why({ price: -5 }) === "err_value_min");
  ok("so is an opening quantity below 0", why({ opening_quantity: -1 }) === "err_value_min");
  ok("a price that is no number is refused", why({ price: "x" }) === "err_value_number");
  ok("so is an opening quantity that is none", why({ opening_quantity: "x" }) === "err_value_number");
  ok("a new instrument with a date that is none is refused",
    refusal(d => Instruments.add(d, fields, "soon")) === "err_date");
  ok("the wallet's currencies are the euro and those with a rate", Rates.currencies(example()).join() === "EUR,USD,PLN");
  ok("a category's buckets come in their order", Buckets.of(example(), "equities").join() === "fortress,sandbox"
    && !Buckets.of(example(), "nope").length);
}

// ---------------------------------------------------------------- the symbol which follows the ticker, the unit where there is one
{
  const base = { name: "New", ticker: "NYSE:NKE", currency: "EUR", opening_quantity: 1, price: 10, unit: "kg" };
  const gems = () => { const d = example(); d.categories.gems = { target_pct: 0, buy: false }; d.buckets.gems = { category: "gems", target_pct_in_category: 100 }; return d; };
  /** The instrument which `add` puts last into a wallet (the example, else `start`), with the wallet. */
  const added = (change, bucket = "fortress", start = example) => { const d = start(); Instruments.add(d, { ...base, bucket, ...change }, "2026-11-27"); return { d, a: d.assets.at(-1) }; };
  const symbols = [["NYSE:NKE", "NKE.US"], ["NKE", "NKE.US"], ["nke.us", "NKE.US"], ["WEBN.DE", "WEBN.XETRA"], ["GALP.PT", "GALP.LS"], ["WSE:PKN", "PKN.WAR"], ["PKN.PL", "PKN.WAR"], ["SWX:WEBG", ""], ["", ""], ["BRK.B", ""], [12, ""], [undefined, ""]];
  ok("an instrument added with no symbol given has the one its ticker gives: the ticker with the exchange, NKE.US of NYSE:NKE, WEBN.XETRA of WEBN.DE, none for a market or a ticker which is not sure",
    symbols.every(([ticker, symbol]) => { const { a } = added({ ticker }); return a.price_symbol === symbol && a.ticker === String(ticker ?? "") && opens(added({ ticker }).d); }));
  ok("a symbol given wins over the ticker: the one given, the empty one and none (null) too",
    added({ price_symbol: "ABC.XETRA" }).a.price_symbol === "ABC.XETRA" && added({ price_symbol: "" }).a.price_symbol === "" && added({ price_symbol: null }).a.price_symbol === ""
    && added({ ticker: "SWX:WEBG", price_symbol: "WEBN.XETRA" }).a.price_symbol === "WEBN.XETRA" && added({ price_symbol: " abc.us " }).a.price_symbol === "ABC.US");
  ok("a symbol given which the price service may not be sent is refused, naming the instrument, and the wallet is as it was",
    ["A B", "ĄB", "A".repeat(21), "A/B", 12, "NKE", "NKE.", ".US", "NKE.US.X", "A".repeat(16) + ".US", "NKE.USXXXXXXXXX"].every(price_symbol => { const key = refusal(d => Instruments.add(d, { ...base, bucket: "fortress", price_symbol }, "2026-11-27")); return key === "err_price_symbol"; })
    && (() => { try { Instruments.add(example(), { ...base, bucket: "fortress", price_symbol: "A B" }); } catch(e) { return e.vars.name === "New"; } return false; })());
  ok("the shares and the bonds have the unit pcs whatever unit is given, the metals the one given and a category the app does not know too",
    ["", "kg", undefined, "oz"].every(unit => added({ unit }, "fortress").a.unit === "pcs" && added({ unit }, "bonds").a.unit === "pcs")
    && added({ unit: "g" }, "metals").a.unit === "g" && added({ unit: "" }, "metals").a.unit === "pcs" && added({ unit: "g" }, "gems", gems).a.unit === "g");
  // the quotation's units: how many units of an instrument the price service's price covers, which `add` works out and nobody else sets
  const G = 31.1034768;
  const grams = (more = {}, category = "metals") => added({ ticker: "XAU", unit: "g", ...more }, category).a;
  ok("gold and silver added in grams have the grams in a troy ounce as their quotation, in ounces 1 and with no unit given 1 too",
    grams().quote_units === G && grams({ ticker: "XAG" }).quote_units === G && grams({ unit: "oz" }).quote_units === 1 && grams({ ticker: "XAG", unit: "oz" }).quote_units === 1
    && grams({ unit: "" }).quote_units === 1 && grams({ unit: undefined }).quote_units === 1 && grams().unit === "g" && grams({ unit: "oz" }).unit === "oz");
  ok("any other instrument has 1: a unit the list has not (kilograms, pieces, another case, a space), a metal which is not on the list in grams too, one of one's own, a share whose ticker is gold's",
    ["kg", "pcs", "G", " g", "gram", "t", "toString"].every(unit => grams({ unit }).quote_units === 1)
    && grams({ ticker: "XPT" }).quote_units === 1 && grams({ ticker: "xau" }).quote_units === 1 && grams({ ticker: "" }).quote_units === 1 && grams({ ticker: "toString" }).quote_units === 1
    && grams({}, "fortress").quote_units === 1 && grams({}, "bonds").quote_units === 1 && added({ ticker: "XAU", unit: "g" }, "gems", gems).a.quote_units === 1 && added({ ticker: "NYSE:NKE" }).a.quote_units === 1);
  ok("the quotation is not a field of the form: what a caller passes as one is not read, for gold in grams and in ounces and for a share",
    [5, 1, 0, -3, "abc", null, Infinity, NaN, 1e9].every(quote_units => grams({ quote_units }).quote_units === G && grams({ unit: "oz", quote_units }).quote_units === 1
      && added({ quote_units }, "fortress").a.quote_units === 1));
  ok("an instrument added in grams opens, is saved and read back as it was, its quotation of a number of the key's own, written after the price symbol",
    (() => {
      const { d, a } = added({ ticker: "XAU", unit: "g", price: 75.415363, opening_quantity: 62.2069536 }, "metals");
      const back = core.WalletFile.parse(core.WalletFile.serialize(d));
      return opens(d) && back.assets.at(-1).quote_units === G && JSON.stringify(back.assets.at(-1)) === JSON.stringify(a) && Object.keys(a).indexOf("quote_units") === Object.keys(a).indexOf("price_symbol") + 1;
    })());
  ok("an addition in grams which is refused changes nothing, whatever it is refused for",
    [{ name: "" }, { bucket: "nope" }, { currency: "GBP" }, { price: -5 }, { opening_quantity: "x" }, { price_symbol: "A B" }, { name: " " }]
      .every(change => { const key = refusal(d => Instruments.add(d, { name: "Gold", ticker: "XAU", unit: "g", currency: "USD", bucket: "metals", price: 70, ...change }, "2026-11-27")); return key !== null && key !== "data changed" && !key.startsWith("not a rule"); }));
  {
    // the table saves neither changes it nor loses it, whatever else a row says; and the unit text is a label
    const d = example();
    Instruments.add(d, { name: "Gold in grams", ticker: "XAU", unit: "g", bucket: "metals", currency: "USD", price: 75, opening_quantity: 10 }, "2026-11-27");
    const id = d.assets.at(-1).id;
    const rows = (change) => d.assets.map(a => ({ ...Object.fromEntries(Object.entries(a).filter(([k]) => k !== "quote_units")), delete: false, ...(a.id === id ? change : {}) }));
    Instruments.save(d, rows({ unit: "kg", price: 80, name: "Renamed", alert_price: 90 }), "2026-11-27");
    ok("a row of the table which says nothing of the quotation leaves it as it was: the unit text, the name, the price and the alert change, the quotation does not",
      asset(d, id).unit === "kg" && asset(d, id).price === 80 && asset(d, id).name === "Renamed" && asset(d, id).quote_units === G && opens(d));
    Instruments.save(d, rows({ ticker: "XAG", currency: "EUR" }), "2026-11-27");
    ok("and so does a row with another ticker or currency of the same instrument", asset(d, id).ticker === "XAG" && asset(d, id).quote_units === G);
    Instruments.save(d, rows({ quote_units: 1 }), "2026-11-27");
    ok("a row which names a quotation is not read for it", asset(d, id).quote_units === G);
    const before = JSON.stringify(d);
    ok("a refused table keeps it, with all the rest", refusal(x => Instruments.save(x, rows({ name: "" })), () => JSON.parse(before)) !== null && JSON.stringify(d) === before);
    Instruments.save(d, rows({ delete: true }), "2026-11-27");
    ok("an instrument deleted is gone with its quotation and the wallet opens", !d.assets.some(a => a.id === id) && opens(d));
  }
  ok("an instrument refused by the form changes nothing, whatever the symbol and the unit it came with",
    [{ name: "" }, { bucket: "nope" }, { currency: "GBP" }, { price: -5 }, { price_symbol: "A B" }, { name: " ", price_symbol: "ABC", unit: "kg" }]
      .every(change => { const key = refusal(d => Instruments.add(d, { ...base, bucket: "fortress", ...change }, "2026-11-27")); return key !== null && key !== "data changed" && !key.startsWith("not a rule"); }));
  {
    // the save of the table does not follow the ticker: changing a ticker leaves the symbol as it was, the unit stays as the row has it
    const d = example();
    const rows = d.assets.map(a => ({ ...a, delete: false }));
    const nke = rows.find(r => r.id === "nke"); nke.ticker = "NYSE:NKE2"; nke.price_symbol = "NKE.US";
    const gpc = rows.find(r => r.id === "gpc"); gpc.ticker = "AMEX:GPC";
    Instruments.save(d, rows, "2026-11-27");
    ok("the save of the table gives a changed ticker no symbol of its own: the symbol of a row is the one it holds, and the unit is the row's",
      asset(d, "nke").price_symbol === "NKE.US" && asset(d, "gpc").price_symbol === "" && asset(d, "gpc").ticker === "AMEX:GPC"
      && d.assets.every(a => a.unit === example().assets.find(x => x.id === a.id).unit) && opens(d));
  }
}

// ---------------------------------------------------------------- the instrument table
{
  const rows = (d, change = {}) => d.assets.map(a => ({ ...a, delete: false, ...(change[a.id] || {}) }));
  /** The first row's price changes too: a refusal further down must leave it as well. */
  const why = (change) => refusal(d => Instruments.save(d, rows(d, { webg: { price: 20 }, ...change })));
  for(const id of ["nope", "__proto__", undefined]) {
    ok(`a row of an instrument that is none (${id}) refuses the table`, refusal(d => Instruments.save(d,
      [...rows(d, { webg: { price: 20 } }), { ...rows(d)[1], id }])) === "err_value_choice");
  }
  ok("so does such a row marked for deletion", refusal(d => Instruments.save(d,
    [...rows(d), { id: "nope", delete: true }])) === "err_value_choice");
  ok("a row without a name is refused", why({ gold: { name: " " } }) === "warn_name_required");
  ok("so is a row whose name is no text", why({ gold: { name: NaN } }) === "warn_name_required"
    && why({ gold: { name: {} } }) === "warn_name_required");
  ok("a row of a bucket that is none is refused", why({ gold: { bucket: "nope" } }) === "warn_bucket_required");
  ok("a row in a currency without a rate is refused", why({ gold: { currency: "GBP" } }) === "err_value_choice");
  ok("a negative price in the table is refused", why({ gold: { price: -1 } }) === "err_value_min");
  ok("so is a price that is no number", why({ gold: { price: "x" } }) === "err_value_number");
  ok("a negative sell alert is refused", why({ gold: { alert_price: -1 } }) === "err_value_min");
  ok("so is a sell alert that is no number", why({ gold: { alert_price: "x" } }) === "err_value_number");
  ok("a table saved with a date that is none is refused",
    refusal(d => Instruments.save(d, rows(d), "soon")) === "err_date");
  let field = null;
  try { Instruments.save(example(), rows(example(), { gold: { price: -1 } })); } catch(e) { field = e.vars.field; }
  ok("a refused number names its row and column", field === `${asset(example(), "gold").name} · Price`, field);
  {
    const d = example();
    Instruments.save(d, rows(d, { gold: { alert_price: 5000, price: null }, silver: { alert_price: 0 },
      edo0134: { alert_price: null } }));
    ok("a sell alert is empty or a price, an empty price 0", asset(d, "gold").alert_price === 5000
      && asset(d, "gold").price === 0 && asset(d, "silver").alert_price === null && opens(d));
  }
  {
    const d = example();
    Instruments.save(d, rows(d, { gold: { delete: true, name: "", price: -1, bucket: "nope" } }));
    ok("what a row marked for deletion holds is not looked at", !asset(d, "gold") && opens(d));
  }
  /** The example with the symbol `held` on one instrument. */
  const symbolled = (held) => () => {
    const d = example();
    asset(d, "webg").price_symbol = held;
    return d;
  };
  {
    const d = symbolled("OLD.US")();
    asset(d, "emxc").price_symbol = "EMXC.XETRA";
    Instruments.save(d, rows(d, { webg: { price_symbol: "  WEBG.XETRA " }, emxc: { price_symbol: "  " },
      nke: { price_symbol: "brk-b.us" }, galp: { price_symbol: null } }));
    ok("a price symbol is saved trimmed and in capitals, an empty one clears it", asset(d, "webg").price_symbol === "WEBG.XETRA"
      && asset(d, "emxc").price_symbol === "" && asset(d, "nke").price_symbol === "BRK-B.US" && asset(d, "galp").price_symbol === ""
      && opens(d));
  }
  ok("a text that is no symbol refuses the table", ["SWX:WEBG", "A B", "A".repeat(21), "A&apikey=x", "ĄB", 12, {}]
    .every(price_symbol => why({ webg: { price_symbol } }) === "err_price_symbol"));
  ok("a price symbol typed is checked before the table is saved as the save checks it: trimmed and in capitals, an empty one is none, a text which is no symbol is refused naming the row",
    Instruments.checkSymbol("  nke.us ", "Nike") === "NKE.US" && Instruments.checkSymbol("", "Nike") === "" && Instruments.checkSymbol(null, "Nike") === ""
    && ["ORLEN SA", "SWX:WEBG", "A&apikey=x", 12, {}].every(v => { try { Instruments.checkSymbol(v, "Nike"); return false; } catch(e) { return e.key === "err_price_symbol" && e.vars.name === "Nike"; } }));
  let named = null;
  try { Instruments.save(example(), rows(example(), { webg: { name: " First ", price_symbol: "A B" } })); }
  catch(e) { named = e.vars; }
  ok("and the refusal names the instrument", named?.name === "First", JSON.stringify(named));
  {
    const d = symbolled("KEEP.ME")();
    const without = rows(d).map(({ price_symbol, ...row }) => row);
    Instruments.save(d, without);
    ok("a row without the field leaves the symbol as it was", asset(d, "webg").price_symbol === "KEEP.ME" && opens(d));
  }
  {
    // the table's view sends every key of an instrument back, a symbol typed into the file too
    const d = symbolled("SWX:WEBG")();
    Instruments.save(d, rows(d, { webg: { price: 20 } }));
    ok("a text the file holds already, sent back as it is, refuses nothing and stays", asset(d, "webg").price_symbol === "SWX:WEBG"
      && asset(d, "webg").price === 20 && opens(d));
  }
  ok("changed into another which is no symbol, it is refused", refusal(d => Instruments.save(d,
    rows(d, { webg: { price_symbol: "SWX:WEB" } })), symbolled("SWX:WEBG")) === "err_price_symbol"
    && refusal(d => Instruments.save(d, rows(d, { emxc: { price_symbol: "SWX:WEBG" } })), symbolled("SWX:WEBG")) === "err_price_symbol");

  /** The example with two stored prices of each instrument named, and the symbols given. */
  const priced = (symbols) => () => {
    const d = example();
    for(const [id, symbol] of Object.entries(symbols)) {
      asset(d, id).price_symbol = symbol;
      d.prices[id] = { "2026-11-26": [null, 10], "2026-11-27": [9, 11] };
    }
    return d;
  };
  const kept = (d, ...ids) => ids.every(id => Object.keys(d.prices[id] || {}).length === 2);
  /** The day the example's prices are of. */
  const WAS = "2026-11-25";
  const untouched = (d, ...ids) => kept(d, ...ids) && ids.every(id => asset(d, id).price_updated === WAS);
  const namesOf = (d, ...ids) => ids.map(id => asset(d, id).name).join("|");
  {
    const d = priced({ webg: "OLD.US", emxc: "SWX:EMXC", nke: "NKE.US" })();
    const { price } = asset(d, "webg");
    const done = Instruments.save(d, rows(d, { webg: { price_symbol: "NEW.US" }, emxc: { price_symbol: "EMXC.XETRA" },
      nke: { price: 40 } }), "2026-11-28");
    ok("another symbol in a symbol's place removes the instrument's stored prices, whose are named", !d.prices.webg
      && kept(d, "emxc", "nke") && done.cleared.join("|") === namesOf(d, "webg") && opens(d),
      `${JSON.stringify(done)} ${Object.keys(d.prices)}`);
    ok("its price stays, and the day of that goes with the prices", asset(d, "webg").price === price
      && asset(d, "webg").price_updated === null, JSON.stringify(asset(d, "webg")));
    ok("under a text which was no symbol nothing was asked: a symbol in its place removes nothing", untouched(d, "emxc")
      && asset(d, "emxc").price_symbol === "EMXC.XETRA", JSON.stringify(asset(d, "emxc")));
    ok("another price alone removes nothing, and gets the day of the save", asset(d, "nke").price_updated === "2026-11-28");
  }
  {
    const d = priced({ webg: "OLD.US" })();
    const done = Instruments.save(d, rows(d, { webg: { price_symbol: "NEW.US", price: 40 } }), "2026-11-28");
    ok("a price changed in the save which changes the symbol keeps the day of that save", !d.prices.webg
      && asset(d, "webg").price === 40 && asset(d, "webg").price_updated === "2026-11-28" && done.cleared.length === 1 && opens(d),
      JSON.stringify(asset(d, "webg")));
  }
  {
    const d = priced({ webg: "WEBG.XETRA", emxc: "EMXC.XETRA" })();
    const prices = [asset(d, "webg").price, asset(d, "emxc").price];
    const done = Instruments.save(d, rows(d, { webg: { price_symbol: "" }, emxc: { price_symbol: null } }));
    ok("a symbol cleared removes the prices and their day, as nothing may go on from them", !d.prices.webg && !d.prices.emxc
      && done.cleared.join("|") === namesOf(d, "webg", "emxc") && asset(d, "webg").price_updated === null
      && asset(d, "webg").price === prices[0] && asset(d, "emxc").price === prices[1] && opens(d), JSON.stringify(done));
    const later = Instruments.save(d, rows(d, { webg: { price_symbol: "OTHER.US" } }));
    ok("another one entered by a later save finds nothing to go on from", !later.cleared.length && !d.prices.webg);
  }
  {
    const d = priced({ webg: " SAME.US ", emxc: "EMXC.XETRA", nke: "", galp: "GALP.LS", cnya: "CNYA.XETRA" })();
    d.prices.vwcg = { "2026-11-26": [null, 10], "2026-11-27": [null, 11] }; // points, as an import brings
    const unsent = rows(d, { galp: { price_symbol: undefined } });
    const done = Instruments.save(d, unsent.map(r => ({ ...r,
      ...({ webg: { price_symbol: "SAME.US" }, emxc: { price_symbol: "  EMXC.XETRA " }, nke: { price_symbol: "NKE.US" },
        vwcg: { price_symbol: "VWCG.XETRA" } }[r.id] || {}) })));
    ok("a trimmed symbol, a first one and a row without one remove nothing",
      untouched(d, "webg", "emxc", "nke", "galp", "cnya", "vwcg") && !done.cleared.length && asset(d, "webg").price_symbol === "SAME.US"
      && asset(d, "nke").price_symbol === "NKE.US" && asset(d, "vwcg").price_symbol === "VWCG.XETRA" && opens(d), JSON.stringify(done));
  }
  {
    const d = priced({ gold: "XAUUSD.FOREX", silver: "XAGUSD.FOREX" })();
    d.prices.webg = {};
    asset(d, "webg").price_symbol = "OLD.US";
    const done = Instruments.save(d, rows(d, { gold: { price_symbol: "XYZ.US" }, webg: { price_symbol: "NEW.US" },
      silver: { price_symbol: "SLV.US", bucket: "sandbox" } }));
    ok("a metal is asked by its ticker, so its symbol removes nothing", untouched(d, "gold") && asset(d, "gold").price_symbol === "XYZ.US");
    ok("one which leaves the metals with the new symbol is asked by that: its prices go", !d.prices.silver
      && done.cleared.join() === namesOf(d, "silver") && asset(d, "silver").price_updated === null, JSON.stringify(done));
    ok("an instrument without stored prices is not named, and keeps the day of its price",
      !done.cleared.includes(asset(d, "webg").name) && asset(d, "webg").price_updated === WAS);
  }
  {
    // the symbol a download gives a metal is the name it was asked about by
    const d = priced({ silver: "XAGUSD.FOREX", gold: "" })();
    const done = Instruments.save(d, rows(d, { silver: { bucket: "sandbox" }, gold: { bucket: "sandbox" } }));
    ok("a metal which stops being one loses its prices, with the metal's name for its symbol too, or with none",
      !d.prices.silver && !d.prices.gold && done.cleared.length === 2 && asset(d, "silver").price_updated === null
      && asset(d, "silver").price_symbol === "XAGUSD.FOREX" && opens(d), JSON.stringify(done));
  }
  {
    const d = priced({ gold: "XAUUSD.FOREX", silver: "XAGUSD.FOREX" })();
    const done = Instruments.save(d, rows(d, { gold: { ticker: "XAG" }, silver: { ticker: "XPT" } }));
    ok("so does one given another metal's ticker, or a ticker of none", !d.prices.gold && !d.prices.silver
      && done.cleared.join("|") === namesOf(d, "silver", "gold") && opens(d), JSON.stringify(done));
  }
  {
    const d = priced({ nke: "NKE.US", emxc: "", galp: "ELI:GALP", cnya: "XAUUSD.FOREX" })();
    const gold = { bucket: "metals", ticker: "XAU" };
    const done = Instruments.save(d, rows(d, { nke: gold, emxc: gold, galp: gold, cnya: gold }));
    ok("an instrument asked by a symbol which becomes a metal loses its prices, a symbol named as the metal too",
      !d.prices.nke && !d.prices.cnya && done.cleared.join("|") === namesOf(d, "cnya", "nke") && asset(d, "nke").price_updated === null
      && opens(d), `${JSON.stringify(done)} ${Object.keys(d.prices)}`);
    ok("one asked about as nothing before loses nothing", untouched(d, "emxc", "galp"));
  }
  {
    const d = priced({ gold: "XAUUSD.FOREX" })();
    const done = Instruments.save(d, rows(d, { gold: { name: "Bar", ticker: "XAU", price_symbol: "" } }));
    ok("a metal which stays the same one loses nothing, whatever else its row says", untouched(d, "gold") && !done.cleared.length);
  }
  for(const [what, change] of [["another symbol", { webg: { price_symbol: "NEW.US" } }], ["a cleared one", { webg: { price_symbol: "" } }],
    ["a metal moved out", { gold: { bucket: "sandbox" } }]]) {
    ok(`a refused table removes no price: ${what}`, refusal(d => Instruments.save(d, rows(d, { ...change, nke: { price: -1 } })),
      priced({ webg: "OLD.US", gold: "XAUUSD.FOREX" })) === "err_value_min");
  }

  // what is remembered as asked about goes with the series, with stored prices or without
  const MEMORY = { days: ["2025-01-06", "2026-11-27"] };
  /** The example with the symbols given and something remembered of each of those instruments, and no price. */
  const asked = (symbols) => () => {
    const d = example();
    for(const [id, symbol] of Object.entries(symbols)) {
      asset(d, id).price_symbol = symbol;
      asset(d, id).price_asked = structuredClone(MEMORY);
    }
    return d;
  };
  const remembers = (d, ...ids) => ids.every(id => JSON.stringify(asset(d, id).price_asked) === JSON.stringify(MEMORY));
  const forgot = (d, ...ids) => ids.every(id => JSON.stringify(asset(d, id).price_asked) === "{}");
  {
    const d = asked({ webg: "OLD.US", emxc: "EMXC.XETRA", gold: "", silver: "", nke: "NKE.US", cnya: "CNYA.XETRA" })();
    const done = Instruments.save(d, rows(d, { webg: { price_symbol: "NEW.US" }, emxc: { price_symbol: "" }, gold: { ticker: "XAG" },
      silver: { bucket: "sandbox" }, nke: { bucket: "metals", ticker: "XAU" } }));
    ok("an instrument which leaves its series forgets what was asked about it: another symbol or none, another metal, out of "
      + "the metals or into them", forgot(d, "webg", "emxc", "gold", "silver", "nke") && opens(d),
      JSON.stringify(d.assets.map(a => a.price_asked)));
    ok("with no stored price to remove none is named, and the day of its price stays", !done.cleared.length
      && ["webg", "emxc", "gold", "silver", "nke"].every(id => asset(d, id).price_updated === "2026-11-25"), JSON.stringify(done));
    ok("another instrument of the same table keeps its own", remembers(d, "cnya"), JSON.stringify(asset(d, "cnya").price_asked));
    const removed = priced({ webg: "OLD.US" })();
    asset(removed, "webg").price_asked = structuredClone(MEMORY);
    Instruments.save(removed, rows(removed, { webg: { price_symbol: "NEW.US" } }));
    ok("so it is when stored prices go too", forgot(removed, "webg") && !removed.prices.webg && opens(removed));
  }
  {
    const d = asked({ webg: " SAME.US ", emxc: "SWX:EMXC", nke: "", gold: "X", galp: "GALP.LS", cnya: "CNYA.XETRA" })();
    Instruments.save(d, rows(d, { webg: { price_symbol: "SAME.US" }, emxc: { price_symbol: "EMXC.XETRA" }, nke: { price_symbol: "NKE.US" },
      gold: { name: "Bar", price_symbol: "Y.US" }, galp: { price: 40, name: "Renamed" }, cnya: { price_symbol: undefined } }));
    ok("one which stays in its series, or had none, keeps it", remembers(d, "webg", "emxc", "nke", "gold", "galp", "cnya")
      && opens(d), JSON.stringify(d.assets.map(a => a.price_asked)));
  }
  for(const [what, change] of [["another symbol", { webg: { price_symbol: "NEW.US" } }], ["a cleared one", { webg: { price_symbol: "" } }],
    ["a metal moved out", { gold: { bucket: "sandbox" } }]]) {
    ok(`and forgets nothing: ${what}`, refusal(d => Instruments.save(d, rows(d, { ...change, nke: { price: -1 } })),
      asked({ webg: "OLD.US", gold: "XAUUSD.FOREX" })) === "err_value_min");
  }
}

// ---------------------------------------------------------------- category from the bucket
{
  const d = example();
  Instruments.save(d, d.assets.map(a => ({ ...a, delete: false, ...(a.id === "nke" ? { bucket: "metals", category: "equities" } : {}) })));
  ok("a moved instrument takes its new bucket's category", asset(d, "nke").category === "metals");
  const e = example();
  asset(e, "gpc").category = "bonds"; // as a file made before could have it
  const titles = Advice.recommendations(e, "2026-11-27").map(r => r.title);
  ok("an instrument in a bucket of another category is pointed out", titles.some(t => t.includes(asset(e, "gpc").name)
    && /another category/.test(t)));
}

// ---------------------------------------------------------------- the instrument table
{
  const rows = (d, change) => d.assets.map(a => ({ ...a, delete: false, ...(change[a.id] || {}) }));

  let d = example();
  let redone = Instruments.save(d, rows(d, { webg: { price: 14 } }), "2026-11-27");
  ok("a new price is saved and dated", asset(d, "webg").price === 14 && asset(d, "webg").price_updated === "2026-11-27");
  ok("a price change leaves the percentages alone", !redone.buckets.length && asset(d, "webg").target_in_bucket === 70);

  d = example();
  redone = Instruments.save(d, rows(d, { cnya: { bucket: "sandbox" } }));
  ok("a moved instrument changes bucket and starts at 0%",
    asset(d, "cnya").bucket === "sandbox" && asset(d, "cnya").target_in_bucket === 0);
  ok("the bucket it left is scaled to 100%", redone.buckets.join() === "fortress" && near(sum(d, "fortress"), 100, 1e-9)
    && near(asset(d, "webg").target_in_bucket, 73.68));
  ok("a bucket at 0% stays at 0%", sum(d, "sandbox") === 0);

  d = example();
  Buckets.saveTargets(d, "sandbox", targets(d, "sandbox", { nke: 60, gpc: 40 }));
  Instruments.save(d, rows(d, { nke: { bucket: "fortress" } }));
  ok("moving between buckets with percentages keeps both at 100%",
    near(sum(d, "fortress"), 100, 1e-9) && near(sum(d, "sandbox"), 100, 1e-9) && asset(d, "nke").target_in_bucket === 0);

  d = example();
  d.transactions.push({ id: "t", date: "2026-11-01", asset_id: "cnya", type: "buy", quantity: 1, price: 4, fee: 0 });
  Instruments.save(d, rows(d, { cnya: { delete: true } }));
  ok("a deleted instrument takes its transactions along", !asset(d, "cnya") && !d.transactions.length);
  ok("after a deletion the bucket is back at 100%", near(sum(d, "fortress"), 100, 1e-9));
  ok("nothing is ever left out of balance", !Buckets.badTargets(d.buckets, d.assets).length);
}

// ---------------------------------------------------------------- the instruments a save moves to another category
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** Shares a (50%) and b (50%) in the bucket "shares", bonds c (60%) and d (40%) in "safe", and an empty bucket of the bonds, "safe2". */
  const world = () => {
    const at = (id, name, category, bucket, target) => WalletFile.instrument({ id, name, category, bucket, currency: "EUR", price: 10, target_in_bucket: target });
    return WalletFile.normalize({ version: WalletFile.FORMAT,
      buckets: { shares: { category: "equities", target_pct_in_category: 100 }, safe: { category: "bonds", target_pct_in_category: 100 }, safe2: { category: "bonds" } },
      assets: [at("a", "Share A", "equities", "shares", 50), at("b", "Share B", "equities", "shares", 50), at("c", "Bond C", "bonds", "safe", 60), at("d", "Fund D", "bonds", "safe", 40)] });
  };
  const rows = (d, change = {}) => d.assets.map(a => ({ ...a, delete: false, ...(change[a.id] || {}) }));
  const at = (d, id) => d.assets.find(a => a.id === id);

  let d = world();
  let saved = Instruments.save(d, rows(d, { d: { bucket: "shares" } }), "2026-11-27");
  ok("an instrument moved from a bucket of the bonds to one of the equities is told as { name, category } with the id of the new category, and is of it",
    same(saved.moved, [{ name: "Fund D", category: "equities" }]) && at(d, "d").category === "equities" && at(d, "d").bucket === "shares");
  ok("it starts at 0% there, the bucket it left is back at 100% (Bond C 60% to 100%) and the one it came to stays at 100% (so only the first is named)",
    at(d, "d").target_in_bucket === 0 && at(d, "c").target_in_bucket === 100 && at(d, "a").target_in_bucket === 50 && at(d, "b").target_in_bucket === 50
    && same(saved.buckets, ["safe"]) && same(saved.cleared, []) && opens(d), JSON.stringify(saved));

  d = world();
  saved = Instruments.save(d, rows(d, { d: { bucket: "shares" }, b: { bucket: "safe" } }), "2026-11-27");
  ok("two instruments exchanged between a bucket of the bonds and one of the equities are both told, in the order of the rows (the wallet's), each with its new category",
    same(saved.moved, [{ name: "Share B", category: "bonds" }, { name: "Fund D", category: "equities" }]), JSON.stringify(saved.moved));
  ok("and both buckets are recalculated and named: the equities a 50% to 100%, the bonds c 60% to 100%, the two moved at 0%",
    same([...saved.buckets].sort(), ["safe", "shares"]) && at(d, "a").target_in_bucket === 100 && at(d, "c").target_in_bucket === 100
    && at(d, "d").target_in_bucket === 0 && at(d, "b").target_in_bucket === 0 && opens(d), JSON.stringify(saved.buckets));
  d = world();
  saved = Instruments.save(d, rows(d, { b: { bucket: "safe" }, d: { bucket: "shares" } }).reverse(), "2026-11-27");
  ok("the order of the rows is the order of the answer, the other way round too", same(saved.moved.map(m => m.name), ["Fund D", "Share B"]));

  d = world();
  saved = Instruments.save(d, rows(d, { c: { bucket: "safe2", name: "Bond C, renamed" }, d: { bucket: "shares" } }), "2026-11-27");
  ok("the name told is the name as saved, and a move to another bucket of the category it is in is no move of category", same(saved.moved, [{ name: "Fund D", category: "equities" }])
    && at(d, "c").bucket === "safe2" && at(d, "c").category === "bonds" && at(d, "c").name === "Bond C, renamed");

  d = world();
  const inside = Instruments.save(d, rows(d, { c: { bucket: "safe2" }, a: { bucket: "shares" } }), "2026-11-27");
  ok("a move inside a category, and a row left as it is, are told as no move: the list is empty", same(inside.moved, []) && at(d, "c").bucket === "safe2");
  d = world();
  ok("a table saved as it was shown tells none, and so does a price changed", same(Instruments.save(d, rows(d)).moved, []) && same(Instruments.save(d, rows(d, { c: { price: 11 } }), "2026-11-27").moved, []));
  d = world();
  ok("a deleted instrument is told as no move, its bucket recalculated", same(Instruments.save(d, rows(d, { d: { delete: true } })).moved, []) && !at(d, "d") && at(d, "c").target_in_bucket === 100);
  d = world();
  ok("a deleted one and a moved one in a table: only the moved one is told", same(Instruments.save(d, rows(d, { d: { delete: true }, c: { bucket: "shares" } })).moved, [{ name: "Bond C", category: "equities" }]));

  const refused = (change) => refusal(dd => Instruments.save(dd, rows(dd, change), "2026-11-27"), world);
  ok("a row which is refused changes nothing, whatever moves the other rows make, and no list of moves is made", refused({ d: { bucket: "shares" }, b: { price: -1 } }) === "err_value_min"
    && refused({ d: { bucket: "shares" }, a: { bucket: "nowhere" } }) === "warn_bucket_required" && refused({ d: { bucket: "shares" }, b: { name: "" } }) === "warn_name_required"
    && refused({ d: { bucket: "shares" }, c: { currency: "XXX" } }) === "err_value_choice");
}
// ---------------------------------------------------------------- the opening stock
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** The refusal `fn` makes on a fresh example (its key and variables), null when it saved. */
  const refused = (fn, start = example) => {
    const d = start();
    try { fn(d); } catch(e) { if(e instanceof Rules.RuleError) return { key: e.key, field: e.vars.field, d }; throw e; }
    return null;
  };
  const row = (id, more = {}) => ({ id, units: asset(example(), id).opening_quantity, bought: null, paid: null, ...more });
  const metals = (d) => Instruments.opening(d, "metals");

  const d = example();
  ok("the opening stock lists the instruments of a category in the wallet's order, with what the file says of each",
    same(metals(d), [{ id: "silver", name: "Silver", currency: "USD", units: 4, fixed: false, bought: null, paid: null },
      { id: "gold", name: "Gold", currency: "USD", units: 0.19, fixed: false, bought: null, paid: null }])
    && same(Instruments.opening(d, "bonds").map(r => r.id), ["edo0134"]) && Instruments.opening(d, "equities").length === 9);
  ok("none is listed for a category with no instrument, or one called like something every object has",
    ["gems", "toString", "__proto__", undefined].every(c => !Instruments.opening(d, c).length));

  const added = example();
  Instruments.add(added, { name: "Platinum", bucket: "metals", currency: "USD" });
  const platinum = metals(added).at(-1);
  ok("an instrument with no quantity and no transaction is listed, for its quantity to be typed",
    metals(added).length === 3 && platinum.name === "Platinum" && platinum.units === 0 && platinum.fixed === false);

  d.transactions.push({ id: "t1", date: "2026-11-01", asset_id: "gold", type: "buy", quantity: 1, price: 3000, fee: 0 });
  d.transactions.push({ id: "t2", date: "2026-11-02", asset_id: "silver", type: "sell", quantity: 4, price: 60, fee: 0 });
  asset(d, "silver").target_in_bucket = 0;
  d.transactions.push({ id: "t3", date: "2026-11-03", asset_id: "edo0134", type: "buy", quantity: 1, price: 100, fee: 0 });
  asset(d, "edo0134").opening_quantity = 0;
  ok("one with transactions is listed while it has an opening quantity, and says so; one sold out, or with none and transactions, is not",
    same(metals(d).map(r => [r.id, r.fixed]), [["gold", true]]) && !Instruments.opening(d, "bonds").length);

  const dated = example();
  Object.assign(asset(dated, "gold"), { bought: "2024-02-15", paid: 2400 });
  ok("the day and the price are those of the file", same(metals(dated).map(r => [r.id, r.bought, r.paid]),
    [["silver", null, null], ["gold", "2024-02-15", 2400]]));
  const free = example();
  Object.assign(asset(free, "silver"), { bought: "2023-01-02", paid: 0 });
  ok("a price paid of 0 is listed as 0, a price, and an empty one as none",
    same(metals(free).map(r => [r.id, r.bought, r.paid]), [["silver", "2023-01-02", 0], ["gold", null, null]])
    && metals(free)[0].paid === 0 && metals(free)[1].paid === null);

  // ---- the save
  const saved = example();
  Instruments.saveOpening(saved, "metals", [row("silver", { units: "5", bought: "2024-06-20", paid: "29.5" }),
    row("gold", { bought: "2024-02-15T10:00", paid: 0 })], "2026-12-02");
  ok("a save puts the quantity, the day and the price into the file, a time after the day dropped and a price of 0 a price",
    same([asset(saved, "silver").opening_quantity, asset(saved, "silver").bought, asset(saved, "silver").paid], [5, "2024-06-20", 29.5])
    && same([asset(saved, "gold").bought, asset(saved, "gold").paid], ["2024-02-15", 0]) && opens(saved));
  const emptied = example();
  Object.assign(asset(emptied, "gold"), { bought: "2024-02-15", paid: 2400 });
  Instruments.saveOpening(emptied, "metals", [row("gold", { bought: "", paid: null })]);
  ok("an empty day and an empty price are saved as null; an empty quantity is 0",
    same([asset(emptied, "gold").bought, asset(emptied, "gold").paid], [null, null])
    && (Instruments.saveOpening(emptied, "metals", [row("gold", { units: "" })]), asset(emptied, "gold").opening_quantity === 0));
  const others = example();
  Instruments.saveOpening(others, "metals", [row("gold", { paid: 1 })]);
  ok("an instrument which is not among the rows stays as it was, and so does any other category",
    same(asset(others, "silver"), asset(example(), "silver")) && same(asset(others, "edo0134"), asset(example(), "edo0134")));
  const fixed = example();
  fixed.transactions.push({ id: "t1", date: "2026-11-01", asset_id: "gold", type: "buy", quantity: 1, price: 3000, fee: 0 });
  Instruments.saveOpening(fixed, "metals", [row("gold", { units: "not a number", bought: "2024-02-15", paid: 2400 })]);
  ok("the quantity of an instrument with transactions is not read, whatever it is; its day and price are saved",
    asset(fixed, "gold").opening_quantity === 0.19 && asset(fixed, "gold").bought === "2024-02-15" && asset(fixed, "gold").paid === 2400);
  const today = example();
  Instruments.saveOpening(today, "metals", [row("gold", { bought: "2026-12-02" })], "2026-12-02");
  ok("the day may be today", asset(today, "gold").bought === "2026-12-02");

  // ---- the refusals
  const bad = (more, on = "2026-12-02") => refused(d => Instruments.saveOpening(d, "metals", [row("gold", more)], on));
  const cases = [
    ["a quantity which is none", { units: "abc" }, "err_value_number", "col_quantity"],
    ["a quantity below 0", { units: -1 }, "err_value_min", "col_quantity"],
    ["a price which is none", { paid: "abc" }, "err_value_number", "col_paid"],
    ["a price below 0", { paid: -0.01 }, "err_value_min", "col_paid"],
    ["a day the calendar does not have", { bought: "2026-02-30" }, "err_date", "col_bought"],
    ["a day which is no day", { bought: "soon" }, "err_date", "col_bought"],
    ["a day after today", { bought: "2026-12-03" }, "err_day_future", "col_bought"],
  ];
  for(const [what, more, key, column] of cases) {
    const r = bad(more);
    ok(`${what} is refused, naming the instrument and the column, and changes nothing`,
      r?.key === key && r.field === `Gold · ${Texts.tr(r.d, column)}` && same(r.d, example()), JSON.stringify(r && [r.key, r.field]));
  }
  const unknown = refused(d => Instruments.saveOpening(d, "metals", [row("edo0134")]));
  ok("an instrument of another category, or one which is none, is refused", unknown?.key === "err_value_choice"
    && refused(d => Instruments.saveOpening(d, "metals", [{ id: "nothing" }]))?.key === "err_value_choice"
    && refused(d => Instruments.saveOpening(d, "toString", [{ id: "gold" }]))?.key === "err_value_choice"
    && refused(d => Instruments.saveOpening(d, "metals", [{}]))?.key === "err_value_choice");
  const late = refused(d => Instruments.saveOpening(d, "metals", [row("silver", { units: 9, paid: 1 }), row("gold", { paid: "x" })]));
  ok("rows are all checked before any is saved: a good one before a bad one is not saved", late?.key === "err_value_number" && same(late.d, example()));
  ok("no rows is no change", !refused(d => Instruments.saveOpening(d, "metals", [])) && !refused(d => Instruments.saveOpening(d, "gems", [])));
  const text = (lang) => I18N.t(lang, "err_day_future", { field: "X" });
  ok("the refusal of a day after today has a text of its own in every language", ["en", "pl", "pt"].every(l =>
    text(l).startsWith("X: ") && text(l) !== I18N.t(l, "err_date", { field: "X" })));
}

done();
