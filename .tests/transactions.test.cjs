// .tests/transactions.test.cjs
//
// Transactions: recording one (Transactions.record), the money of a sale booked on an account (proceeds), what a transaction does to a
// the money of a purchase taken from an account (source), what a transaction does to a quantity, what is left of a quantity below a millionth of a unit, and removing transactions.
// Run: tonka test fortress_wallet   (or: node .tests/transactions.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");

const core = loadCore();
const { Cash, Dates, Instruments, PriceHistory, Transactions, Valuation } = core;
const { example, asset, opens, refusal } = helpers(core);

const sum = (d, bucket) => Buckets.targetSum(d.assets, bucket);
const total = (lines) => lines.reduce((s, l) => s + l.base, 0);

// ---------------------------------------------------------------- transactions
{
  const tx = (d, t) => Transactions.record(d, { assetId: "webg", type: "buy", quantity: 1, price: 13, date: "2026-11-20", ...t });
  const d = example();
  const held = Transactions.heldOn(d, "webg");
  tx(d, { quantity: 2, date: "2026-11-27" });
  ok("a purchase is recorded, its price the newest", Transactions.heldOn(d, "webg") === held + 2 && asset(d, "webg").price === 13);
  tx(d, { type: "sell", quantity: 1, date: "2026-11-21" });
  ok("a sale of what is held is recorded", Transactions.heldOn(d, "webg") === held + 1);
  ok("an unknown instrument is refused", refusal(d => tx(d, { assetId: "nope" })) === "warn_add_instrument_first");
  ok("a quantity of 0 is refused", refusal(d => tx(d, { quantity: 0 })) === "warn_quantity_zero");
  ok("a negative purchase is refused", refusal(d => tx(d, { quantity: -1 })) === "warn_quantity_positive");
  ok("an adjustment may be negative", refusal(d => tx(d, { type: "adjust", quantity: -1 })) === null);
  ok("a negative price is refused", refusal(d => tx(d, { price: -1 })) === "err_value_min");
  ok("selling more than held is refused", refusal(d => tx(d, { type: "sell", quantity: held + 1 })) === "warn_sell_more");
  ok("so is selling, the day before a purchase, what that purchase brings", refusal(
    d => tx(d, { type: "sell", quantity: held + 1, date: "2026-11-19" }),
    () => { const e = example(); tx(e, { quantity: 5, date: "2026-11-20" }); return e; }) === "warn_sell_more");
  ok("or a sale that a later sale would overdraw", refusal(d => {
    tx(d, { type: "sell", quantity: held, date: "2026-11-25" });
  }, () => { const e = example(); tx(e, { type: "sell", quantity: 1, date: "2026-11-26" }); return e; }) === "warn_sell_more");
  ok("a date that is none is refused", refusal(d => tx(d, { date: "soon" })) === "err_date");
  ok("a transaction without a date is today's", (() => {
    const e = example();
    tx(e, { date: null });
    return e.transactions.at(-1).date === Dates.today();
  })());
  ok("added as it comes, one of an unknown instrument is refused",
    refusal(d => Transactions.add(d, "nope", "buy", 1, 1)) === "warn_add_instrument_first");
  ok("and so is one with a date that is none",
    refusal(d => Transactions.add(d, "webg", "buy", 1, 1, 0, "soon")) === "err_date");
}

// ---------------------------------------------------------------- what a transaction does to the quantity
{
  const change = (type, quantity) => Transactions.change({ type, quantity });
  ok("a purchase adds", change("buy", 2) === 2 && change("buy", "2.5") === 2.5);
  ok("a sale takes away", change("sell", 2) === -2);
  ok("an adjustment adds its quantity, which may be below 0", change("adjust", 3) === 3 && change("adjust", -3) === -3);
}

// ---------------------------------------------------------------- what is left of a quantity
{
  /** Transactions of an instrument: quantities above 0 bought, below 0 sold, a day each from 05.01.2026. */
  const moves = (id, quantities) => quantities.map((q, i) => ({ id: `${id}${i}`, date: Dates.addDays("2026-01-05", i),
    asset_id: id, type: q > 0 ? "buy" : "sell", quantity: Math.abs(q), price: 1, fee: 0, note: "" }));
  /** The example with "webg" held in what those leave of nothing. */
  const traded = (...quantities) => {
    const d = example();
    Object.assign(asset(d, "webg"), { opening_quantity: 0, target_in_bucket: 0, price_symbol: "WEBG.XETRA" });
    d.transactions = moves("webg", quantities);
    return d;
  };
  /** The quantity of "webg" by both functions which count it. */
  const both = (d) => [Transactions.quantities(d).webg, Transactions.heldOn(d, "webg")];
  const none = (d) => both(d).every(q => q === 0);

  ok("a sale of all that was bought in fractions leaves nothing", none(traded(0.1, 0.2, -0.3)), JSON.stringify(both(traded(0.1, 0.2, -0.3))));
  ok("so does one whose remainder is below 0", none(traded(0.3, -0.1, -0.2)), JSON.stringify(both(traded(0.3, -0.1, -0.2))));
  ok("and one rounded to 6 decimals, 0.0000004 units to either side", none(traded(1.2345684, -1.234568))
    && none(traded(1.2345676, -1.234568)), JSON.stringify([both(traded(1.2345684, -1.234568)), both(traded(1.2345676, -1.234568))]));
  ok("0.0001 units stays a quantity", both(traded(1, -0.9999)).every(q => Math.abs(q - 0.0001) < 1e-12),
    JSON.stringify(both(traded(1, -0.9999))));
  /** Whether each list of price questions asks about "webg". */
  const asked = (d) => [PriceHistory.questions(d, "2026-01-05"), PriceHistory.gaps(d, "2026-03-11").list]
    .map(list => list.some(q => q.asset_id === "webg" && !q.skip));
  // the threshold itself, by one purchase: a difference of two quantities would miss it
  const least = traded(0.000001), under = traded(0.0000009);
  ok("one purchase of exactly a millionth of a unit is that quantity: not sold out, and asked about its prices",
    both(least).every(q => q === 0.000001) && !Instruments.soldOut(least, asset(least, "webg")) && asked(least).every(Boolean),
    JSON.stringify([both(least), asked(least)]));
  ok("one purchase of 0.0000009 units is nothing: sold out, and nobody asks about its prices", none(under)
    && Instruments.soldOut(under, asset(under, "webg")) && !asked(under).some(Boolean), JSON.stringify([both(under), asked(under)]));
  // a file may hold less than nothing on a day: that is a quantity like any other
  const through = traded(2, -3, 1.5);
  ok("the quantity of a day in the middle is the sum up to it, one below 0 too",
    ["2026-01-04", "2026-01-05", "2026-01-06", "2026-01-07"].map(day => Transactions.heldOn(through, "webg", day)).join()
    === "0,2,-1,0.5");

  for(const [what, d] of [["above 0", traded(0.1, 0.2, -0.3)], ["below 0", traded(1.2345676, -1.234568)]]) {
    const webg = Valuation.positions(d).find(p => p.id === "webg");
    ok(`sold in full, the remainder ${what}: it is worth 0 and counts as sold out`, webg.value_base === 0
      && Instruments.soldOut(d, asset(d, "webg")), String(webg.value_base));
    ok(`sold in full, the remainder ${what}: nobody asks about its prices`, [PriceHistory.questions(d, "2026-01-05"),
      PriceHistory.gaps(d, "2026-03-11").list].every(list => !list.some(q => q.asset_id === "webg")));
  }

  let n = 20261201;
  const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
  const upTo = (k) => Math.floor(rnd() * k);
  const wrong = [];
  let gone = 0, left = 0, held = 0;
  for(let i = 0; i < 300; i++) {
    const d = example();
    d.transactions = [];
    const full = new Set();
    for(const a of d.assets) {
      Object.assign(a, { opening_quantity: 0, target_in_bucket: rnd() < 0.2 ? 50 : 0 });
      // bought in up to four lots of up to 8 decimals, sold in up to three, the last of them written with 6
      const bought = Array.from({ length: 1 + upTo(4) }, () => (1 + upTo(2e8)) / 10 ** (6 + upTo(3)));
      const total = bought.reduce((s, q) => s + q, 0);
      const part = Number((total * rnd() * 0.5).toFixed(6)), other = Number((total * rnd() * 0.4).toFixed(6));
      const kept = rnd() < 0.25 ? 0.0001 + upTo(1000) / 1000 : 0;
      const rest = Number((total - part - other - kept).toFixed(6));
      const sold = [part, other, rest].filter(q => q > 0);
      d.transactions.push(...moves(a.id, [...bought, ...sold.map(q => -q)]));
      if(!kept) full.add(a.id);
    }
    for(const p of Valuation.positions(d)) {
      const out = Instruments.soldOut(d, asset(d, p.id));
      const raw = d.transactions.filter(t => t.asset_id === p.id).reduce((q, t) => q + Transactions.change(t), 0);
      if(full.has(p.id)) {
        gone++;
        if(raw !== 0) left++;
        if(p.value_base !== 0 || out !== !Number(p.target_in_bucket)) wrong.push(`${i} ${p.id}: sold, ${p.quantity} ${out}`);
      }
      else {
        held++;
        if(!(p.value_base > 0) || out) wrong.push(`${i} ${p.id}: held, ${p.quantity} ${out}`);
      }
      if(out && p.value_base > 0) wrong.push(`${i} ${p.id}: sold out, worth ${p.value_base}`);
    }
  }
  ok("random wallets with sales of everything: no instrument sold out is worth anything, one held is",
    !wrong.length && gone > 2000 && left > 1000 && held > 500, wrong.slice(0, 5).join(" | ") || `${gone} ${left} ${held}`);
}

// ---------------------------------------------------------------- the currency of a price
{
  // the example's gold is held in dollars, the share Genuine Parts in dollars too, a world share (webg) in euros; the rates now 1.0943 dollars and 4.48 zlotys to the euro
  const buy = (d, more, id = "gold") => Transactions.record(d, { assetId: id, type: "buy", quantity: 1, price: 10000, date: "2026-11-25", ...more });
  const last = (d) => d.transactions.at(-1);
  {
    const d = example();
    buy(d, { currency: "PLN" });
    ok("the currency of a price is kept as the transaction's: a purchase of gold for 10000 zlotys has PLN", last(d).currency === "PLN" && last(d).price === 10000 && opens(d));
  }
  ok("none, an empty one, and the instrument's own are saved as none: the price is in the instrument's currency", [undefined, null, "", "USD"].every(currency => {
    const d = example();
    buy(d, { currency });
    return last(d).currency === null;
  }));
  ok("a currency of the wallet which is not the instrument's is kept, the euro too", (() => {
    const d = example();
    buy(d, { currency: "EUR" });
    return last(d).currency === "EUR" && opens(d);
  })());
  ok("a currency the wallet has no rate for, or one in small letters, or no text, is refused naming the field, and the wallet stays as it was",
    ["CHF", "pln", 5, ["PLN"]].every(currency => refusal(d => buy(d, { currency })) === "err_value_choice"));
  {
    let field = null;
    try { buy(example(), { currency: "CHF" }); } catch(e) { field = e.vars.field; }
    ok("and the refusal names the currency field", field === core.Texts.tr(example(), "col_currency"), field);
  }
  {
    const d = example();
    buy(d, { currency: "PLN" });
    // 10000 zlotys at 4.48 are 2232.14 euros, and in dollars at 1.0943 to the euro 2442.633928571...: 10000 * 1.0943 / 4.48
    ok("a purchase in another currency brings the price of the instrument up to it counted into the instrument's currency (with no stored rates, at the current ones)",
      Math.abs(asset(d, "gold").price - 2442.633928571) < 1e-6 && asset(d, "gold").price_updated === "2026-11-25", String(asset(d, "gold").price));
    const e = example();
    buy(e, { currency: "PLN", updatePrice: false });
    ok("and leaves it alone where the price is not to be taken", asset(e, "gold").price === 3789);
    const f = example();
    buy(f, { price: 2500 });
    ok("a purchase in the instrument's own currency sets the price as before", asset(f, "gold").price === 2500);
  }
  {
    // the rates of the day of the purchase, not today's (USD 1.0943, PLN 4.48): by hand, 10000 zlotys at 4 to the euro are 2500 euros, which at 1.2 dollars to the euro are 3000
    const rated = (history) => { const d = example(); d.fx_history = history; return d; };
    const d = rated({ "2026-11-20": { USD: 1.1, PLN: 4.5 }, "2026-11-25": { USD: 1.2, PLN: 4 } });
    buy(d, { currency: "PLN" });
    ok("a price in another currency is counted into the instrument's at the rates stored for the day of the purchase: 10000 * 1.2 / 4 = 3000, not today's 2442.63",
      asset(d, "gold").price === 3000 && asset(d, "gold").price_updated === "2026-11-25", String(asset(d, "gold").price));
    const e = rated({ "2026-11-20": { USD: 1.1, PLN: 4.5 }, "2026-11-25": { USD: 1.2, PLN: 4 } });
    asset(e, "gold").price_updated = null;
    buy(e, { currency: "PLN", date: "2026-11-23" });
    ok("on a day between two stored it is the rates of the last one before: 10000 * 1.1 / 4.5 = 2444.44444444", Math.abs(asset(e, "gold").price - 2444.44444444) < 1e-8, String(asset(e, "gold").price));
    const f = rated({ "2026-11-20": { USD: 1.1, PLN: 4.5 }, "2026-11-25": { USD: 1.2, PLN: 4 } });
    asset(f, "gold").price_updated = null;
    buy(f, { currency: "PLN", date: "2026-11-27" });
    ok("and on a day after them all the last stored: the same 3000", asset(f, "gold").price === 3000, String(asset(f, "gold").price));
    const g = rated({ "2026-11-20": { USD: 1.1, PLN: 4.5 } });
    asset(g, "gold").price_updated = null;
    buy(g, { currency: "PLN", date: "2026-11-10" });
    ok("and on a day before them all the first: 2444.44444444 again", Math.abs(asset(g, "gold").price - 2444.44444444) < 1e-8, String(asset(g, "gold").price));
    const h = rated({ "2026-11-25": { USD: 1.2 } });
    buy(h, { currency: "PLN" });
    ok("a day whose stored rates lack the currency of the price counts it at today's rate, as every other reader of a price does: 10000 * 1.2 / 4.48 = 2678.5714", Math.abs(asset(h, "gold").price - 2678.571428571) < 1e-6, String(asset(h, "gold").price));
    const today = Dates.today(), i = rated({ [today]: { USD: 1.3, PLN: 5 } });
    buy(i, { currency: "PLN", date: today });
    ok("a purchase of today counts at today's current rates, though a rate is stored for the day: 10000 * 1.0943 / 4.48", Math.abs(asset(i, "gold").price - 2442.633928571) < 1e-6, String(asset(i, "gold").price));
    const j = rated({ "2026-11-25": { USD: 1.2, PLN: 4 } });
    buy(j, { currency: "EUR" });
    ok("a price in euros counts at the rate of the instrument's currency on that day alone: 10000 * 1.2 = 12000", Math.abs(asset(j, "gold").price - 12000) < 1e-9, String(asset(j, "gold").price));
    const k = rated({ "2026-11-25": { USD: 1.2, PLN: 4 } });
    buy(k, { currency: "PLN", updatePrice: false });
    ok("a price not to be taken stays, whatever the rates", asset(k, "gold").price === 3789);
  }
  {
    const d = example();
    Transactions.add(d, "gold", "buy", 1, 100, 0, "2026-11-25", "", true, "CHF");
    ok("one added as it comes in a currency the wallet has no rate for is no price of the instrument: it is kept, the price is not changed", last(d).currency === "CHF" && asset(d, "gold").price === 3789);
  }
  ok("a transaction of a sale keeps its currency too, and the fee is what it was: euros", (() => {
    const d = example();
    buy(d, { type: "sell", quantity: 0.1, price: 12000, currency: "PLN", fee: 3, updatePrice: false });
    return last(d).currency === "PLN" && last(d).fee === 3;
  })());
}

// ---------------------------------------------------------------- removing transactions
{
  /** The example with the transactions given as [id, day of November, type, quantity, instrument] and 0 of it before. */
  const traded = (...list) => () => {
    const d = example();
    asset(d, "galp").opening_quantity = 0;
    for(const [id, day, type, quantity, assetId = "galp"] of list) {
      d.transactions.push({ id, date: `2026-11-${day}`, asset_id: assetId, type, quantity, price: 20, fee: 0 });
    }
    return d;
  };
  const why = (ids, start) => refusal(d => Transactions.remove(d, ids), start);
  const sold = traded(["buy", "01", "buy", 5], ["sell", "10", "sell", 4], ["more", "20", "buy", 9], ["other", "05", "buy", 1, "webg"]);
  ok("a purchase a later sale needs is not removed, though more is bought after it",
    why(["buy"], sold) === "warn_delete_oversells");
  let named = null;
  try { Transactions.remove(sold(), ["buy"]); } catch(e) { named = e.vars.name; }
  ok("and the refusal names the instrument", named === asset(example(), "galp").name, named);
  ok("one instrument refused holds the whole removal back", why(["other", "buy"], sold) === "warn_delete_oversells");
  {
    const d = sold();
    Transactions.remove(d, new Set(["buy", "sell"]));
    ok("the purchase goes together with that sale", d.transactions.map(t => t.id).join() === "more,other"
      && Transactions.heldOn(d, "galp") === 9 && opens(d));
  }
  ok("the sale alone goes", why(["sell"], sold) === null);
  ok("so does a purchase nothing draws on", why(["other", "more"], sold) === null);
  ok("a positive adjustment a sale needs is not removed",
    why(["adj"], traded(["adj", "01", "adjust", 2], ["sell", "10", "sell", 2])) === "warn_delete_oversells");
  ok("a negative one is", why(["adj"], traded(["buy", "01", "buy", 2], ["adj", "10", "adjust", -2])) === null);
  ok("only the end of a day counts", why(["early"],
    traded(["early", "01", "buy", 1], ["sell", "20", "sell", 2], ["buy", "20", "buy", 2])) === null);
  ok("fractions which add up to 0 are not below it", why(["early"],
    traded(["early", "01", "buy", 1], ["a", "02", "buy", 0.3], ["b", "03", "sell", 0.1], ["c", "04", "sell", 0.2])) === null);
  ok("a removal which corrects a quantity below 0 passes", why(["sell"], traded(["sell", "10", "sell", 6])) === null);
  const short = traded(["sell", "01", "sell", 1], ["buy", "05", "buy", 5], ["last", "10", "buy", 1]);
  ok("a day already below 0 which the removal does not lower does not stop it", why(["last"], short) === null);
  ok("a quantity already below 0 is not taken lower",
    why(["buy"], traded(["buy", "01", "buy", 1], ["sell", "05", "sell", 3])) === "warn_delete_oversells");
  {
    const d = traded(["lost", "01", "sell", 3, "gone"], ["buy", "02", "buy", 1])();
    const price = asset(d, "galp").price;
    Transactions.remove(d, ["nope"]);
    ok("an id that is none removes nothing", d.transactions.length === 2);
    Transactions.remove(d, ["lost", "buy"]);
    ok("a transaction of an instrument that is gone goes too, and no price changes",
      !d.transactions.length && asset(d, "galp").price === price && opens(d));
  }
}

// ---------------------------------------------------------------- a sale dated back: no day below what is held
{
  const D = (n) => Dates.addDays("2026-01-01", n - 1); // the day n of January
  /** The example with "webg" held only by the purchases and sales given: [day, "buy"|"sell"|"adjust", quantity]. */
  const book = (opening, ...list) => {
    const d = example();
    Object.assign(asset(d, "webg"), { opening_quantity: opening, target_in_bucket: 0 });
    d.transactions = list.map(([day, type, quantity], i) => ({ id: "m" + i, date: D(day), asset_id: "webg", type, quantity, price: 1, fee: 0, note: "" }));
    return d;
  };
  /** What recording a sale or a purchase on a day does: the refusal (key and the least held it names) or null, and whether the wallet is as it was after a refusal. */
  const sell = (d, day, quantity, type = "sell") => {
    const before = JSON.stringify(d);
    try { Transactions.record(d, { assetId: "webg", type, quantity, price: 1, date: D(day), updatePrice: false }); }
    catch(e) { return { key: e.key, held: Number(e.vars.held), same: JSON.stringify(d) === before }; }
    return null;
  };
  // the one of the owner's example: 10 bought on the 1st, 8 sold on the 5th, 5 bought on the 10th: from the 3rd the stock falls to 2
  const owner = () => book(0, [1, "buy", 10], [5, "sell", 8], [10, "buy", 5]);
  const six = sell(owner(), 3, 6);
  ok("a sale dated back which a later sale would overdraw is refused, with the least held from that day on in the message: 6 on the 3rd, where the stock falls to 2 on the 5th",
    six?.key === "warn_sell_more" && six.held === 2 && six.same, JSON.stringify(six));
  ok("a sale of exactly that least goes through: 2 on the 3rd", sell(owner(), 3, 2) === null);
  const over = sell(owner(), 3, 2.01);
  ok("and one which is more by a hundredth of a unit is refused", over?.key === "warn_sell_more" && over.held === 2 && over.same, JSON.stringify(over));
  ok("a sale takes from the end of its own day too: where 10 are held on the 2nd and more are bought later, 10 may be sold and 10.5 may not",
    sell(book(0, [1, "buy", 10], [5, "buy", 5]), 2, 10) === null && sell(book(0, [1, "buy", 10], [5, "buy", 5]), 2, 10.5)?.held === 10);
  ok("a sale dated after every transaction is limited by what is held then, as it was", sell(owner(), 11, 7) === null && sell(owner(), 11, 7.5)?.held === 7);
  ok("a sale dated the day of a later sale counts the end of that day: on the 5th 2 are left at its end, so 3 are refused and 2 go",
    sell(owner(), 5, 3)?.held === 2 && sell(owner(), 5, 2) === null);
  // two sales on one day: the second counts the first
  {
    const d = owner();
    ok("two sales of one day count one another: 1.5 of the 2 which the stock keeps from the 3rd, then 0.6 is more than the 0.5 left, and 0.5 is not",
      sell(d, 3, 1.5) === null && sell(d, 3, 0.6)?.held === 0.5 && sell(d, 3, 0.5) === null);
  }
  // a purchase and a sale of the same day
  {
    const d = book(0, [1, "buy", 4], [9, "buy", 1]);
    ok("a purchase and a sale of the same day: 3 and 7 bought on the 4th, on top of 4 held, and then 7 sold on that day (the end of the day holds 14, then 7 is taken)",
      sell(d, 4, 3, "buy") === null && sell(d, 4, 7, "buy") === null && sell(d, 4, 7) === null);
    ok("but not more than the end of that day: 14 are held at the end of the 4th and 15 on the 9th, so 14.01 is refused, with 14 in the message, and 14 goes", (() => {
      const e = book(0, [1, "buy", 4], [4, "buy", 10], [9, "buy", 1]);
      const r = sell(e, 4, 14.01);
      return r?.key === "warn_sell_more" && r.held === 14 && sell(e, 4, 14) === null;
    })());
  }
  ok("an opening quantity is held from before the first day: 4 held, a sale of 4 on the 2nd goes where only a later purchase follows, 4.01 does not",
    sell(book(4, [5, "buy", 2]), 2, 4) === null && sell(book(4, [5, "buy", 2]), 2, 4.01)?.held === 4);
  ok("an adjustment which takes units away counts like a sale: 2 held and 1 taken on the 8th leave 1, so a sale of 2 on the 6th is refused and of 1 goes",
    sell(book(2, [8, "adjust", -1]), 6, 2)?.held === 1 && sell(book(2, [8, "adjust", -1]), 6, 1) === null);
  ok("only the end of a day counts: a sale and a purchase of a later day, the sale listed first, do not lower the least below what the day ends with (5 held, 4 sold and 4 bought on the 3rd: the 3rd ends at 5)",
    sell(book(0, [1, "buy", 5], [3, "sell", 4], [3, "buy", 4]), 2, 5) === null && sell(book(0, [1, "buy", 5], [3, "sell", 4], [3, "buy", 4]), 2, 5.25)?.held === 5);
  ok("a purchase is never refused by this: it adds to every day it reaches", sell(owner(), 3, 100, "buy") === null);
  ok("a sale on a day which holds nothing, because everything was sold out the day before, is refused with 0 in the message",
    sell(book(0, [1, "buy", 2], [3, "sell", 2]), 4, 0.5)?.held === 0);
  ok("the quantity compares with a tolerance of a billionth: the least, written with an error of 1e-10, is still sold", sell(owner(), 3, 2 + 1e-10) === null && sell(owner(), 3, 2 + 1e-6)?.key === "warn_sell_more");
  ok("the import of the broker's file and the calculator record nothing through here: Transactions.add takes any date, as it did", (() => {
    const d = owner();
    Transactions.add(d, "webg", "sell", 6, 1, 0, D(3), "", false);
    return d.transactions.length === 4;
  })());
}

// ---------------------------------------------------------------- the money of a sale
// Every amount below is counted here by hand, from the numbers of the test: not from the rates of the module, which the sale reads.
{
  const DAY = "2026-11-20";
  /** The example with stored rates for two past days (units per euro): 1.25 dollars and 5 zlotys on the 20th, 2 and 4 on the 25th; today's are the file's. */
  const rated = () => { const d = example(); d.fx_history = { "2026-11-20": { USD: 1.25, PLN: 5 }, "2026-11-25": { USD: 2, PLN: 4 } }; return d; };
  const sale = (d, t = {}) => Transactions.record(d, { assetId: "webg", type: "sell", quantity: 2, price: 14, fee: 0.5, date: DAY, proceeds: "emergency", ...t });
  const balance = (d, id) => d.cash.find(c => c.id === id).amount;
  /** The data with the ids which differ at each run made equal: a sale made twice has the same shape, not the same ids. */
  const shape = (d) => { const e = JSON.parse(JSON.stringify(d)); for(const t of e.transactions) t.id = "t"; for(const l of e.cash_log) l.id = "l"; return JSON.stringify(e); };

  {
    const d = example();
    const booked = sale(d);
    const moved = d.cash_log.at(-1), made = d.transactions.at(-1);
    ok("a sale which names an account is recorded with one movement on it: the balance rises by quantity times price less the fee (2 × 14 − 0.5 = 27.5), the log holds that one movement, of the day of the sale and noted with the instrument's name, and the amount booked is what the call gives back",
      booked === 27.5 && balance(d, "emergency") === 827.5 && d.cash_log.length === 1 && moved.amount === 27.5 && moved.account_id === "emergency" && moved.date === DAY
      && moved.note === "Sale: " + asset(d, "webg").name && made.type === "sell" && made.date === DAY && made.quantity === 2 && made.price === 14 && made.fee === 0.5);
    ok("the other accounts are as they were: the money goes to the account named and to no other", balance(d, "prepay") === 70 && balance(d, "home") === 130);
    ok("the movement of the money of a sale is money from outside the wallet (own), so that it cancels the sale in what was put in", moved.own === true);
  }
  {
    // 4 units of the bond (in zlotys) at 50 dollars, the fee 2 euros, on a day with 1.25 dollars and 5 zlotys to the euro: 4 × 50 / 1.25 = 160 euros, less 2 = 158
    const sell4 = { assetId: "edo0134", quantity: 4, price: 50, currency: "USD", fee: 2, date: DAY };
    /** The rated example with two accounts more, one in zlotys holding 100 and one in dollars: a wallet for each sale, as the bond holds 10 only. */
    const kept = () => { const d = rated(); d.cash.push({ id: "zl", name: "Zloty", role: "other", currency: "PLN", amount: 100 }, { id: "usd", name: "Dollar", role: "other", currency: "USD", amount: 0 }); return d; };
    const d = kept();
    ok("the price in dollars of a bond in zlotys, a fee in euros: into an account in euros the amount is 158, at the rates of the day of the sale (the day's, not today's: 4 × 50 / 1.0943 − 2 would be 180.8)",
      sale(d, sell4) === 158 && balance(d, "emergency") === 958);
    const zl = kept(), usd = kept();
    ok("into an account in zlotys it is those 158 euros at 5 zlotys to the euro, 790", sale(zl, { ...sell4, proceeds: "zl" }) === 790 && balance(zl, "zl") === 890);
    ok("into an account in dollars it is 158 euros at 1.25, 197.5", sale(usd, { ...sell4, proceeds: "usd" }) === 197.5 && balance(usd, "usd") === 197.5);
    ok("another day of the stored rates (2 dollars and 4 zlotys): 4 × 50 / 2 − 2 = 98 euros",
      sale(rated(), { ...sell4, date: "2026-11-25" }) === 98);
    ok("a price without a currency is in the instrument's own, the zloty: 4 units at 200 zlotys, at 5 zlotys to the euro, less 2 euros is 158 again",
      sale(rated(), { assetId: "edo0134", quantity: 4, price: 200, fee: 2, date: DAY }) === 158);
    const e = example();
    e.cash.push({ id: "usd", name: "Dollar", role: "other", currency: "USD", amount: 0 });
    ok("with no stored rates the rates of today (the file's: 1.0943 dollars to the euro) count: 2 × 14 − 0.5 = 27.5 euros is 30.09 dollars in the cents",
      sale(e, { proceeds: "usd" }) === 30.09 && balance(e, "usd") === 30.09);
  }
  {
    // a wallet which counts in zlotys: the fee is in zlotys, 10 of them, 2.5 euros at 4 zlotys to the euro; 20 euros less 2.5 is 17.5
    const d = example();
    d.settings.base_currency = "PLN";
    d.fx_history = { [DAY]: { PLN: 4, USD: 2 } };
    ok("in a wallet which counts in zlotys the fee is in zlotys: a euro share at 20 euros, a fee of 10 zlotys (2.5 euros at 4), booked in euros is 17.5",
      sale(d, { quantity: 1, price: 20, fee: 10 }) === 17.5 && balance(d, "emergency") === 817.5);
  }
  {
    const d = example(), base = shape(d);
    const rows = (e) => JSON.stringify([e.cash, e.cash_log]);
    const same = example();
    ok("a sale which names no account takes the instrument out and books nothing: none given, null, and an empty text, every one leaves the accounts and the log as they were, gives 0 back, and records the transaction",
      [undefined, null, ""].every(none => { const e = example(); const r = sale(e, { proceeds: none }); return r === 0 && rows(e) === rows(same) && e.transactions.length === 1 && e.transactions[0].type === "sell"; }));
    const without = example(), nothing = example();
    Transactions.record(without, { assetId: "webg", type: "sell", quantity: 2, price: 14, fee: 0.5, date: DAY });
    Transactions.record(nothing, { assetId: "webg", type: "sell", quantity: 2, price: 14, fee: 0.5, date: DAY, proceeds: null });
    ok("a call without proceeds gives the data a call with null does, and they are what a sale was before: the instrument's quantity down, the transaction in, nothing else (the shape of the file is the example's with that one transaction)",
      shape(without) === shape(nothing) && without.cash_log.length === 0 && without.transactions.length === 1 && rows(without) === rows(example()) && base !== shape(without));
  }
  {
    const d = example();
    ok("an amount which rounds to nothing in cents books nothing: no movement in the log, the transaction recorded, 0 given back", sale(d, { price: 0.001, quantity: 1, fee: 0 }) === 0 && d.cash_log.length === 0 && d.transactions.length === 1);
    const e = example();
    ok("a fee above the sale makes the movement a withdrawal, as the arithmetic says: 1 × 1 − 3 = −2 on 800", sale(e, { quantity: 1, price: 1, fee: 3 }) === -2 && balance(e, "emergency") === 798 && e.cash_log.at(-1).amount === -2);
    const f = example();
    sale(f);
    Transactions.remove(f, [f.transactions[0].id]);
    ok("removing the sale does not take the movement back: the transaction is gone, the balance and the log keep it (as with any movement, the balance is put right in the table of the accounts)",
      f.transactions.length === 0 && balance(f, "emergency") === 827.5 && f.cash_log.length === 1);
  }
  // each refusal leaves the data as it was (`refusal` says "data changed" if it did not), with the key of its own
  {
    const bare = () => { const e = example(); e.parts = ["cash"]; return e; };
    const lacking = () => { const e = example(); e.cash.push({ id: "x", name: "X", role: "other", currency: "XYZ", amount: 0 }); return e; };
    const huge = () => { const e = example(); asset(e, "webg").opening_quantity = 1e308; return e; };
    ok("an account which is not there is refused, and nothing is recorded: not the transaction, not a movement", refusal(d => sale(d, { proceeds: "nope" })) === "err_value_choice");
    const cannot = refusal(d => Cash.add(d, "emergency", 1), bare);
    ok("an account the project cannot book on (its part is not kept) is refused with the refusal which a movement on it makes, and nothing is recorded", cannot !== null && cannot !== "data changed" && refusal(d => sale(d), bare) === cannot);
    ok("an account with a price of 0 is refused: there is no amount to book, a fee alone is none", refusal(d => sale(d, { price: 0 })) === "warn_proceeds_need_price" && refusal(d => sale(d, { price: 0, fee: 5 })) === "warn_proceeds_need_price");
    ok("an account named for a purchase or an adjustment is refused: the money of a sale only", refusal(d => sale(d, { type: "buy" })) === "warn_proceeds_only_sale" && refusal(d => sale(d, { type: "adjust" })) === "warn_proceeds_only_sale");
    ok("a sale of more than is held, with an account, is refused as ever and leaves no movement", refusal(d => sale(d, { quantity: 1e6 })) === "warn_sell_more");
    ok("an account in a currency with no rate is refused, naming a missing rate, and nothing is recorded", refusal(d => sale(d, { proceeds: "x" }), lacking) === "err_fx_missing");
    ok("an amount which is no number (a quantity so large that the sale comes to infinity) is refused, and nothing is recorded", refusal(d => sale(d, { quantity: 1e308, price: 1e5, fee: 0 }), huge) === "err_value_number");
    ok("an empty name for the account is no account: a purchase with proceeds \"\" goes through as it always did", refusal(d => sale(d, { type: "buy", proceeds: "" })) === null);
  }
  // the net worth: a sale at the valuation, in one currency and with no fee, moves nothing when the money goes to an account, and takes just the sale out when it goes nowhere
  {
    const priced = () => { const e = example(); asset(e, "webg").price = 13; return e; };
    const worth = (e) => Valuation.summary(e).net_worth;
    const start = worth(priced());
    const to = priced(), outside = priced();
    sale(to, { price: 13, fee: 0 });
    sale(outside, { price: 13, fee: 0, proceeds: null });
    ok("a sale at the valuation, with no fee, in euros: the net worth is what it was when the money goes to an account", Math.abs(worth(to) - start) < 1e-9, [worth(to), start]);
    ok("and when it goes nowhere it falls by exactly the amount of the sale, 2 × 13 = 26", Math.abs(start - worth(outside) - 26) < 1e-9, [worth(outside), start]);
  }
}

// ---------------------------------------------------------------- the money of a purchase
// Every amount below is counted here by hand, from the numbers of the test: not from the rates of the module, which the purchase reads.
{
  const DAY = "2026-11-20";
  /** The example with stored rates for two past days (units per euro): 1.25 dollars and 5 zlotys on the 20th, 2 and 4 on the 25th; today's are the file's. */
  const rated = () => { const d = example(); d.fx_history = { "2026-11-20": { USD: 1.25, PLN: 5 }, "2026-11-25": { USD: 2, PLN: 4 } }; return d; };
  const buy = (d, t = {}) => Transactions.record(d, { assetId: "webg", type: "buy", quantity: 2, price: 14, fee: 0.5, date: DAY, source: "emergency", ...t });
  const balance = (d, id) => d.cash.find(c => c.id === id).amount;
  /** The rated example with a zloty account holding 1000 and a dollar one holding 300. */
  const kept = () => { const d = rated(); d.cash.push({ id: "zl", name: "Zloty", role: "other", currency: "PLN", amount: 1000 }, { id: "usd", name: "Dollar", role: "other", currency: "USD", amount: 300 }); return d; };
  /** The data with the ids which differ at each run made equal. */
  const shape = (d) => { const e = JSON.parse(JSON.stringify(d)); for(const t of e.transactions) t.id = "t"; for(const l of e.cash_log) l.id = "l"; return JSON.stringify(e); };

  {
    const d = example();
    const booked = buy(d);
    const moved = d.cash_log.at(-1), made = d.transactions.at(-1);
    ok("a purchase which names an account is recorded with one movement on it: the balance falls by quantity times price plus the fee (2 × 14 + 0.5 = 28.5), the log holds that one movement, of the day of the purchase and noted with the instrument's name, and the amount booked, below 0, is what the call gives back",
      booked === -28.5 && balance(d, "emergency") === 771.5 && d.cash_log.length === 1 && moved.amount === -28.5 && moved.account_id === "emergency" && moved.date === DAY
      && moved.note === "Purchase: " + asset(d, "webg").name && made.type === "buy" && made.date === DAY && made.quantity === 2 && made.price === 14 && made.fee === 0.5);
    ok("the other accounts are as they were: the money comes from the account named and from no other", balance(d, "prepay") === 70 && balance(d, "home") === 130);
    ok("the movement of the money of a purchase is money from outside the wallet (own), so that it cancels the purchase in what was put in", moved.own === true);
  }
  {
    // 4 units at 50 dollars, the fee 2 euros, on a day with 1.25 dollars and 5 zlotys to the euro: 4 × 50 / 1.25 = 160 euros, plus 2 = 162
    const dollars = { quantity: 4, price: 50, currency: "USD", fee: 2 };
    const d = kept();
    ok("a price in dollars, a fee in euros: out of an account in euros the amount is 162, at the rates of the day of the purchase (the day's, not today's: 4 × 50 / 1.0943 + 2 would be 184.8)",
      buy(d, dollars) === -162 && balance(d, "emergency") === 638);
    const zl = kept(), usd = kept();
    ok("out of an account in zlotys it is those 162 euros at 5 zlotys to the euro, 810", buy(zl, { ...dollars, source: "zl" }) === -810 && balance(zl, "zl") === 190);
    ok("out of an account in dollars it is 162 euros at 1.25, 202.5", buy(usd, { ...dollars, source: "usd" }) === -202.5 && balance(usd, "usd") === 97.5);
    const later = kept();
    ok("on another day it is that day's rates: on the 25th, with 2 dollars and 4 zlotys to the euro, 4 × 50 / 2 + 2 = 102 euros, 408 zlotys", buy(later, { ...dollars, source: "zl", date: "2026-11-25" }) === -408 && balance(later, "zl") === 592);
    const same = kept();
    ok("a price in the instrument's own currency is counted as one: 2 × 14 + 0.5 = 28.5 euros whether the currency is named or not", buy(same, { currency: "EUR" }) === -28.5 && buy(kept()) === -28.5);
  }
  {
    // 3 units at 10 dollars on the day with 1.25 dollars to the euro: 24 euros, the fee 0.333, 24.333 euros, 30.41625 dollars: one rounding gives 30.42, two (24.33 euros first) 30.41
    const d = kept();
    ok("the amount is rounded once, to cents, in the account's own currency: 24.333 euros are 30.42 dollars, not 24.33 euros at 1.25 (30.41)", buy(d, { quantity: 3, price: 10, currency: "USD", fee: 0.333, source: "usd" }) === -30.42 && balance(d, "usd") === 269.58);
  }
  {
    const full = example(), over = example();
    ok("a purchase which takes the balance to 0 exactly is paid (2 × 399.75 + 0.5 = 800)", buy(full, { price: 399.75 }) === -800 && balance(full, "emergency") === 0);
    ok("one cent more is refused, saying what the account holds and what is needed, and nothing is recorded",
      refusal(d => buy(d, { price: 399.75, fee: 0.51 })) === "err_source_short");
    try { buy(over, { price: 399.75, fee: 0.51 }); } catch(e) {
      ok("the refusal names the account and gives both amounts, in its currency", e.key === "err_source_short" && e.vars.name === "Emergency fund" && /800/.test(e.vars.balance) && /800\.01/.test(e.vars.needed.replace(",", ".")), JSON.stringify(e.vars));
    }
    const owing = example();
    owing.cash.find(c => c.id === "emergency").amount = -5;
    ok("an account which is below 0 already pays nothing: the purchase would leave it lower", refusal(d => buy(d), () => owing) === "err_source_short");
    ok("but a purchase which comes to less than half a cent moves nothing, so it does not leave the account lower and is not refused (0.004 is no cent)", (() => { const e = JSON.parse(JSON.stringify(owing)); const r = buy(e, { quantity: 1, price: 0.004, fee: 0 }); return r === 0 && balance(e, "emergency") === -5; })());
  }
  {
    const lacking = () => { const d = example(); d.cash.push({ id: "x", name: "Franc", role: "other", currency: "CHF", amount: 500 }); return d; };
    ok("an account which is not there is refused, and nothing is recorded: not the transaction, not a movement", refusal(d => buy(d, { source: "nope" })) === "err_value_choice");
    ok("an account whose part the project does not keep is refused as it is for a sale", refusal(d => buy(d), () => { const d = example(); d.parts = ["cash"]; return d; }) === "err_part_off");
    ok("an account with a price of 0 is refused: there is no amount to take, a fee alone is none", refusal(d => buy(d, { price: 0 })) === "warn_source_need_price" && refusal(d => buy(d, { price: 0, fee: 5 })) === "warn_source_need_price");
    ok("an account named for a sale or an adjustment is refused: the money of a purchase only", refusal(d => buy(d, { type: "sell" })) === "warn_source_only_purchase" && refusal(d => buy(d, { type: "adjust" })) === "warn_source_only_purchase");
    ok("an account in a currency with no rate is refused, naming the missing rate, and nothing is recorded", refusal(d => buy(d, { source: "x" }), lacking) === "err_fx_missing");
    ok("a price in a currency the wallet does not hold is refused as a purchase refuses it with no account, and nothing is recorded", refusal(d => buy(d, { currency: "CHF" })) === "err_value_choice");
    ok("an empty name for the account is no account: a purchase with source \"\" or null goes through as it always did", refusal(d => buy(d, { source: "" })) === null && refusal(d => buy(d, { source: null })) === null);
    ok("a sale which names a source and its proceeds is refused for the source, and a purchase which names a source and proceeds for the proceeds: each account is for its own kind", refusal(d => buy(d, { type: "sell", proceeds: "emergency" })) === "warn_source_only_purchase" && refusal(d => buy(d, { proceeds: "emergency" })) === "warn_proceeds_only_sale");
  }
  {
    const nothing = example(), none = example();
    const rows = (d) => d.cash_log.length;
    Transactions.record(nothing, { assetId: "webg", type: "buy", quantity: 2, price: 14, fee: 0.5, date: DAY });
    buy(none, { source: null });
    ok("a purchase with no account is what it was before: the transaction in, no movement, the balances as they were, and null is the same as saying nothing", rows(none) === 0 && shape(none) === shape(nothing) && balance(none, "emergency") === 800);
  }
  // the net worth: a purchase at the valuation, in one currency and with no fee, moves nothing when the money comes from an account, and adds just the purchase when it comes from nowhere
  {
    const priced = () => { const e = example(); asset(e, "webg").price = 13; return e; };
    const worth = (e) => Valuation.summary(e).net_worth;
    const start = worth(priced());
    const from = priced(), outside = priced();
    buy(from, { price: 13, fee: 0 });
    buy(outside, { price: 13, fee: 0, source: null });
    ok("a purchase at the valuation, with no fee, in euros: the net worth is what it was when the money comes from an account", Math.abs(worth(from) - start) < 1e-9, [worth(from), start]);
    ok("and when it comes from nowhere it rises by exactly the amount of the purchase, 2 × 13 = 26", Math.abs(worth(outside) - start - 26) < 1e-9, [worth(outside), start]);
  }
}

done();
