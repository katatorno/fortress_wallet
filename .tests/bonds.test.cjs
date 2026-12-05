// .tests/bonds.test.cjs
//
// Bonds in their own currency: the series a name tells (its eight kinds, where it is looked
// for and where it is not), what is known of a bond (the file first, the name where the
// file holds none), what the bonds held cost (the opening quantity, purchases, sales, adjustments),
// the rows and the sums by currency, a bond's price and periods counted from its rates, the save of the table
// (the kind, a deletion, the price of a bond counted from rates) and of the rates, a new bond, what the bonds of
// a currency cost and were worth day by day, and the hint of a maturity within a year for any series.
//
// In detail, what it holds: The series of a name (its eight kinds, where it is searched and where not), what is known of
// a bond (the file before the name, a day with a time as a day), what the bonds held cost, the rows and the sums by
// currency, a bond's price and periods counted from its rates (what each gave and is worth, the periods without a rate),
// the save of the table and the words of its refusals (the name, the bucket and a move, the kind, the rates kept by a
// kind which changes, the price which a bond counted from rates is not read for, a deletion), the save of the rates, a
// new Polish bond (its name, its whole units, every refusal), the types of bond and a new bond of a general type (its template name,
// currency, price, every refusal, nothing left after one), what the bonds of a currency cost and were worth day by
// day (counted by hand, and against the table on random wallets), the hint of a maturity for any series and the one of
// an old price, which a bond counted from rates has none of, a purchase priced in another currency counted into the
// bond's own at the rate of its day.
// Run: tonka test fortress_wallet   (or: node .tests/bonds.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");

const { Advice, Bonds, Dates, I18N, Instruments, Rules, Series, Valuation, WalletFile, WalletHistory } = loadCore();

const { ok, done } = require("./check.cjs");
const near = (a, b, tol = 1e-9) => typeof a === "number" && Math.abs(a - b) <= tol;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A bond in zlotys; `more` says the rest. */
const bond = (id, more = {}) => ({ id, name: `Bond ${id}`, category: "bonds", bucket: "o", currency: "PLN", price: 100,
  price_updated: "2026-11-20", unit: "pcs", ...more });
const equity = (id, more = {}) => ({ id, name: `Share ${id}`, category: "equities", bucket: "b", currency: "EUR", price: 10,
  opening_quantity: 3, price_updated: "2026-11-20", unit: "pcs", ...more });
/** A wallet of the instruments given, with the rates of USD and PLN. */
const wallet = (assets, more = {}) => WalletFile.normalize({ version: WalletFile.FORMAT,
  settings: { emergency_target: 0, fx: { USD: 1.1, PLN: 4.5 } },
  categories: { equities: { target_pct: 60, buy: true }, bonds: { target_pct: 40, buy: false } },
  buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" } }, assets, ...more });
const row = (d, id) => Bonds.rows(d).find(r => r.id === id);
const opens = (d) => !WalletFile.check(d).length;
/** A transaction of an instrument: `type` and `quantity`, the price, the day and a fee. */
const move = (id, type, quantity, price, date, fee = 0) => ({ id: `t${Math.random().toString(16).slice(2)}`, asset_id: id, type,
  quantity, price, date, fee });

// ---------------------------------------------------------------- the series in a name
{
  // from the eighth of July 2030: the months each series is sold before it falls due
  const KINDS = [["OTS", "2030-04-01"], ["ROR", "2029-07-01"], ["DOR", "2028-07-01"], ["TOS", "2027-07-01"],
    ["COI", "2026-07-01"], ["EDO", "2020-07-01"], ["ROS", "2024-07-01"], ["ROD", "2018-07-01"]];
  const wrong = KINDS.flatMap(([kind, bought]) => {
    const d = wallet([bond("x", { name: `${kind}0730`, opening_quantity: 1 })]);
    const r = row(d, "x");
    return r.maturity === "2030-07-01" && r.bought === bought && r.paid === 100 && r.named.join() === "maturity,bought,paid"
      && Bonds.maturity(d.assets[0]) === "2030-07-01" ? [] : [`${kind}: ${JSON.stringify(r)}`];
  });
  ok("each of the eight series gives its maturity, the day it was bought, and 100 as the price paid", !wrong.length, wrong.join("\n       "));
  const kinds = KINDS.flatMap(([kind]) => {
    const r = row(wallet([bond("x", { name: `${kind}0730`, opening_quantity: 1 })]), "x");
    return r.kind === kind && !r.named.includes("kind") ? [] : [`${kind}: ${r.kind} ${r.named}`];
  });
  ok("and its kind, which is not among the fields named, and where the file has a kind it is the file's", !kinds.length
    && row(wallet([bond("x", { name: "EDO0730", bond_kind: "COI", opening_quantity: 1 })]), "x").kind === "COI", kinds.join(", "));

  const found = (name, ticker = "") => Bonds.maturity({ name, ticker });
  ok("small letters do", found("edo0134") === "2034-01-01" && found("Edo0134") === "2034-01-01" && found("roD0100") === "2000-01-01");
  ok("a series is found in a sentence, between brackets and before a dash", found("Treasury bond EDO0227 (ten years)") === "2027-02-01"
    && found("(COI0629)") === "2029-06-01" && found("ROR0127-A") === "2027-01-01");
  ok("in the ticker, when the name has none", found("Bond", "COI0629") === "2029-06-01" && found("", "OTS1126") === "2026-11-01");
  ok("in the name before the ticker, when both have one", found("EDO0134", "COI0629") === "2034-01-01");
  const middle = ["XEDO0134", "EDO0134X", "5EDO0134", "EDO01345", "EDO 0134", "EDO134", "EDO013", "EDO_0134".replace("_", "é")];
  ok("not in the middle of a run of letters and digits, nor before a further digit", middle.every(n => found(n) === null),
    middle.map(n => `${n}: ${found(n)}`).join(", "));
  ok("a month of 13 or 00 is no month, and the search goes on, in the name, then in the ticker",
    found("EDO1334 EDO0134") === "2034-01-01" && found("EDO0034 ROR0227") === "2027-02-01" && found("EDO1334") === null
    && found("EDO1334", "ROR0227") === "2027-02-01" && found("ROR0027", "EDO0034") === null);
  ok("a name which is no text does not stop it", found(5) === null && found(undefined, "EDO0134") === "2034-01-01");

  const filed = wallet([bond("f", { name: "EDO0134", opening_quantity: 1, maturity: "2040-05-05", bought: "2030-01-02", paid: 95 }),
    bond("p", { name: "EDO0134", opening_quantity: 1, paid: 0 }), bond("m", { name: "EDO0134", opening_quantity: 1, maturity: "2035-03-03" })]);
  const f = row(filed, "f"), p = row(filed, "p"), m = row(filed, "m");
  ok("what the file holds comes before the name: all three fields", f.maturity === "2040-05-05" && f.bought === "2030-01-02"
    && f.paid === 95 && f.named.length === 0 && Bonds.maturity(filed.assets[0]) === "2040-05-05", JSON.stringify(f));
  ok("and a price paid of 0 is a price, the rest then coming from the name", p.paid === 0 && p.maturity === "2034-01-01"
    && p.bought === "2024-01-01" && p.named.join() === "maturity,bought", JSON.stringify(p));
  ok("each field is the file's or the name's by itself", m.maturity === "2035-03-03" && m.bought === "2024-01-01" && m.paid === 100
    && m.named.join() === "bought,paid", JSON.stringify(m));
  const texts = wallet([bond("t", { name: "Plain", opening_quantity: 2, paid: "99.5" })]);
  ok("a price paid which the file writes as text is a number", row(texts, "t").paid === 99.5 && row(texts, "t").cost === 199, JSON.stringify(row(texts, "t")));
  // a file may write a day with a time after it
  const timed = wallet([bond("z", { name: "Plain", opening_quantity: 1, paid: 100, bought: "2024-05-06T10:11:12", maturity: "2034-05-06 23:59" })]);
  ok("a day of purchase or of maturity which the file writes with a time is read as the day", row(timed, "z").bought === "2024-05-06"
    && row(timed, "z").maturity === "2034-05-06" && Bonds.maturity(timed.assets[0]) === "2034-05-06" && row(timed, "z").named.length === 0,
  JSON.stringify(row(timed, "z")));
  const euro = wallet([bond("e", { name: "EDO0134", currency: "EUR", opening_quantity: 1 }), bond("u", { name: "COI0629", currency: "USD", opening_quantity: 1 })]);
    ok("the price paid comes from the name for an instrument in zlotys only, the days for any, and a kind of series for none but one in zlotys", row(euro, "e").paid === null
    && row(euro, "e").maturity === "2034-01-01" && row(euro, "e").bought === "2024-01-01" && row(euro, "e").named.join() === "maturity,bought"
    && row(euro, "u").paid === null && row(euro, "u").bought === "2025-06-01" && row(euro, "e").kind === null && row(euro, "u").kind === null,
  JSON.stringify([row(euro, "e"), row(euro, "u")]));
  const none = wallet([bond("n", { opening_quantity: 1 })]);
  ok("a name without a series tells nothing", row(none, "n").maturity === null && row(none, "n").bought === null
    && row(none, "n").paid === null && row(none, "n").named.length === 0);
}

// ---------------------------------------------------------------- a purchase priced in another currency
{
  // 10 units paid 90 each (900 zlotys), the rates now 4.5 zlotys and 1.1 dollars to the euro; a purchase of 1.1.2026's fifth day
  const bought = (price, currency, quantity, history = {}) => {
    const d = wallet([bond("x", { opening_quantity: 10, paid: 90 })], { fx_history: history,
      transactions: [{ ...move("x", "buy", quantity, price, "2026-01-05"), currency }] });
    return row(d, "x");
  };
  ok("a purchase in euros costs its quantity at its price in zlotys at the rate of its day: 5 units at 20 euros, the euro at 4 zlotys, are 400; the cost is 1300 and the gain 200",
    near(bought(20, "EUR", 5, { "2026-01-05": { PLN: 4 } }).cost, 1300) && near(bought(20, "EUR", 5, { "2026-01-05": { PLN: 4 } }).gain, 200));
  ok("one in dollars goes through the euro: 8 units at 10 dollars, the dollar at 2 and the zloty at 4 to the euro, are 160, the cost 1060",
    near(bought(10, "USD", 8, { "2026-01-05": { PLN: 4, USD: 2 } }).cost, 1060));
  ok("with no rate stored the rates of today: 8 units at 10 dollars at 4.5 over 1.1 are 327.27, the cost 1227.27", near(bought(10, "USD", 8).cost, 900 + 8 * 10 * 4.5 / 1.1, 1e-6));
  ok("a rate the day lacks is the last before it: 5 zlotys on the 2nd, 5 units at 20 euros are 500, the cost 1400",
    near(bought(20, "EUR", 5, { "2026-01-02": { PLN: 5 } }).cost, 1400));
  ok("and where none is before, the first after it: 8 zlotys on the 9th, 5 units at 20 euros are 800, the cost 1700",
    near(bought(20, "EUR", 5, { "2026-01-09": { PLN: 8 } }).cost, 1700));
  ok("a price in the bond's own currency, named or not, is as it is: 5 units at 100 zlotys, the cost 1400",
    near(bought(100, null, 5).cost, 1400) && near(bought(100, "PLN", 5, { "2026-01-05": { PLN: 4 } }).cost, 1400));
  ok("a transaction made before the file had a currency, with no key, is in the bond's currency", (() => {
    const d = wallet([bond("x", { opening_quantity: 10, paid: 90 })], { transactions: [move("x", "buy", 5, 100, "2026-01-05")] });
    delete d.transactions[0].currency;
    return near(row(d, "x").cost, 1400);
  })());
}

// ---------------------------------------------------------------- what the bonds held cost
{
  const costed = (more, moves = []) => {
    const d = wallet([bond("x", { opening_quantity: 10, paid: 100, ...more })], { transactions: moves });
    return row(d, "x");
  };
  const c = costed({ paid: 90 });
  ok("the opening quantity costs its units at the price paid, and is worth its price", c.cost === 900 && c.value === 1000
    && c.gain === 100 && c.units === 10, JSON.stringify(c));
  ok("its cost is not known without a price paid", costed({ paid: null }).cost === null && costed({ paid: null }).gain === null);
  ok("an opening quantity of 0 costs 0, known", costed({ opening_quantity: 0, paid: null }).cost === 0 && costed({ opening_quantity: 0, paid: null }).gain === 0);
  const buys = [move("x", "buy", 5, 120, "2026-01-05"), move("x", "buy", 5, 130, "2026-02-05")];
  ok("purchases add their units at their prices", costed({}, buys).cost === 2250 && costed({}, buys).units === 20);
  ok("transactions are taken by date, whatever order they are in", costed({}, [...buys].reverse()).cost === 2250
    && costed({}, [move("x", "sell", 4, 1, "2026-03-05"), ...buys]).cost === 1800);
  ok("a sale of a part takes the same part of the cost", near(costed({}, [...buys, move("x", "sell", 4, 1, "2026-03-05")]).cost, 1800)
    && costed({}, [...buys, move("x", "sell", 4, 1, "2026-03-05")]).units === 16);
  const out = [move("x", "sell", 10, 1, "2026-01-05"), move("x", "buy", 4, 130, "2026-02-05")];
  ok("after a sale of everything a new purchase costs its own price alone", costed({}, out).cost === 520 && costed({}, out).units === 4);
  // an adjustment carries a price too, which is no purchase's
  const upDown = [move("x", "adjust", 2, 100, "2026-01-05")];
  ok("an adjustment up adds units and no cost", costed({}, upDown).cost === 1000 && costed({}, upDown).units === 12);
  ok("one below 0 takes its part of the cost", near(costed({}, [move("x", "adjust", -2, 100, "2026-01-05")]).cost, 800)
    && costed({}, [move("x", "adjust", -2, 100, "2026-01-05")]).units === 8);
  const over = costed({}, [move("x", "sell", 12, 1, "2026-01-05")]);
  ok("a sale of more than is held takes the whole cost, no more", over.cost === 0 && over.units === -2, JSON.stringify(over));
  // below 0 units are held no more: what takes more away takes the whole cost, none is added to it
  const under = costed({ opening_quantity: 0 }, [move("x", "adjust", -3, 0, "2026-01-05"), move("x", "buy", 2, 100, "2026-01-06"),
    move("x", "sell", 1, 100, "2026-01-07")]);
  ok("with units below 0 held a sale takes the whole cost too", under.cost === 0 && under.units === -2, JSON.stringify(under));
  // a sale which stands before the purchase in the list, of the same day, is counted after it
  const day = [move("x", "sell", 10, 1, "2026-01-05"), move("x", "buy", 5, 120, "2026-01-05")];
  ok("on one day the sales come after the rest", near(costed({}, day).cost, (1000 + 600) * (1 - 10 / 15)) && costed({}, day).units === 5,
    String(costed({}, day).cost));
  ok("a fee is not part of the cost", costed({ opening_quantity: 0 }, [move("x", "buy", 10, 100, "2026-01-05", 50)]).cost === 1000);
  const unknown = (moves) => costed({ currency: "EUR", paid: null, target_in_bucket: 100 }, moves);
  ok("a cost not known stays so through purchases and sales", unknown([move("x", "buy", 5, 100, "2026-01-05")]).cost === null
    && unknown([move("x", "buy", 5, 100, "2026-01-05"), move("x", "sell", 3, 100, "2026-01-06")]).cost === null);
  ok("and is 0, known, when nothing is held any more", unknown([move("x", "sell", 10, 100, "2026-01-05")]).cost === 0
    && unknown([move("x", "sell", 10, 100, "2026-01-05")]).gain === 0);
  const crumbs = costed({ opening_quantity: 0, target_in_bucket: 100 }, [move("x", "buy", 0.1, 100, "2026-01-05"),
    move("x", "buy", 0.2, 100, "2026-01-06"), move("x", "sell", 0.3, 100, "2026-01-07")]);
  ok("what is left of fractions after a sale of everything is nothing, and costs nothing", crumbs.units === 0 && crumbs.cost === 0,
    JSON.stringify(crumbs));
  const other = wallet([bond("x", { opening_quantity: 10, paid: 100 }), bond("y", { opening_quantity: 1, paid: 1 })],
    { transactions: [move("y", "buy", 100, 5, "2026-01-05")] });
  ok("the transactions of one bond do not touch another's cost", row(other, "x").cost === 1000 && row(other, "y").cost === 501);
}

// ---------------------------------------------------------------- rows and sums
{
  const d = wallet([bond("a", { opening_quantity: 10, paid: 100, price: 110 }), equity("e"),
    bond("b", { opening_quantity: 5, price: 90 }), bond("s", { opening_quantity: 4, paid: 100 }),
    bond("c", { currency: "USD", opening_quantity: 2, paid: 50, price: 60 }), bond("z", { opening_quantity: 1, paid: 1 })],
  { transactions: [move("s", "sell", 4, 100, "2026-01-05"), move("z", "adjust", 0, 0, "2026-01-05")] });
  const rows = Bonds.rows(d);
  ok("the bonds not sold out, in the wallet's order, and no other instrument", rows.map(r => r.id).join() === "a,b,c,z", rows.map(r => r.id).join());
  ok("a bond sold out is not among them", !rows.some(r => r.id === "s") && Instruments.soldOut(d, d.assets.find(a => a.id === "s")));
  const a = rows[0];
  ok("a row says what a bond is, in its currency, and what it is worth in euros", a.name === "Bond a" && a.currency === "PLN" && a.units === 10
    && a.price === 110 && a.cost === 1000 && a.value === 1100 && a.gain === 100 && near(a.value_base, 1100 / 4.5) && a.paid === 100
    && a.fixed === false && a.maturity === null && a.bought === null && same(a.named, []), JSON.stringify(a));
  ok("and whether it has transactions", rows.map(r => r.fixed).join() === "false,false,false,true");
  ok("a bond with a cost not known has none and no gain", rows[1].cost === null && rows[1].gain === null && rows[1].value === 450);
  const sums = Bonds.totals(d);
  ok("the sums are by currency, in the order each is first met", sums.map(s => s.currency).join() === "PLN,USD"
    && Bonds.totals(wallet([bond("u", { currency: "USD", opening_quantity: 1 }), bond("p", { opening_quantity: 1 }),
      bond("e", { currency: "EUR", opening_quantity: 1 })])).map(s => s.currency).join() === "USD,PLN,EUR");
  const [pln, usd] = sums;
  ok("a currency's value is that of all its bonds, its cost and gain those of the bonds whose cost is known, the others counted",
    pln.value === 1100 + 450 + 1 * 100 && pln.cost === 1000 + 1 && pln.gain === 100 + 99 && pln.unknown === 1
    && near(pln.value_base, (1100 + 450 + 100) / 4.5) && usd.value === 120 && usd.cost === 100 && usd.gain === 20 && usd.unknown === 0
    && near(usd.value_base, 120 / 1.1), JSON.stringify(sums));
  ok("cost and gain never meet the rates: the euro value is the one thing which does", near(Valuation.summary(d).categories.bonds,
    sums.reduce((x, s) => x + s.value_base, 0)));
  ok("a wallet without bonds has no rows and no sums", !Bonds.rows(wallet([equity("e")])).length && !Bonds.totals(wallet([equity("e")])).length);
}

// ---------------------------------------------------------------- the save of the table
{
  const base = () => wallet([bond("a", { name: "EDO0134", opening_quantity: 10, price: 110 }), bond("b", { opening_quantity: 5, price: 90 }),
    bond("t", { opening_quantity: 7, paid: 100, price: 100 }), equity("e")],
  { transactions: [move("t", "buy", 3, 100, "2026-01-05")] });
  const full = (id, more = {}) => ({ id, units: 1, paid: 100, bought: "2024-01-01", maturity: "2034-01-01", price: 110, ...more });
  const key = (fn, start = base) => {
    const d = start();
    const before = JSON.stringify(d);
    try { fn(d); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  };
  const save = (rows, on = "2026-12-01") => (d) => Bonds.save(d, rows, on);

  ok("a row of an instrument that is no bond is refused", key(save([full("e")])) === "err_value_choice");
  ok("so is one of an id there is none of", key(save([full("nope")])) === "err_value_choice");
  ok("units below 0 or no number are refused", key(save([full("b", { units: -1 })])) === "err_value_min"
    && key(save([full("b", { units: "abc" })])) === "err_value_number");
  // a bond is bought in whole units: a fraction is refused where it is typed, and left alone where a file already holds it
  const fraction = () => wallet([bond("f", { name: "Old", opening_quantity: 2.5, price: 100 }), bond("b", { opening_quantity: 5, price: 90 }), equity("e")]);
  ok("units which change to a fraction are refused, with a text of their own: 2.5 and 0.5 for a bond of 5, 5.0001 and a text of one", key(save([full("b", { units: 2.5 })])) === "err_bond_units_whole"
    && key(save([full("b", { units: "0.5" })])) === "err_bond_units_whole" && key(save([full("b", { units: 5.0001 })])) === "err_bond_units_whole"
    && key(save([full("b", { units: "1.5" })])) === "err_bond_units_whole");
  ok("units which change to another whole number, or to 0, or to a whole number written as a decimal, are saved", key(save([full("b", { units: 6 })])) === null
    && key(save([full("b", { units: "7" })])) === null && key(save([full("b", { units: 0 })])) === null && key(save([full("b", { units: "8.0" })])) === null);
  ok("units which stay a fraction a file holds are left alone, and the other fields of the row are saved", (() => {
    const d = fraction();
    Bonds.save(d, [full("f", { units: 2.5, price: 120, paid: 99 })], "2026-12-01");
    const f = d.assets.find(x => x.id === "f");
    return f.opening_quantity === 2.5 && f.price === 120 && f.paid === 99 && key(save([full("f", { units: "2.5" })]), fraction) === null;
  })());
  ok("a fraction a file holds is left alone however it is typed: 2.50, 2.500, 02.5 and 2.5 as a number are the number it is", ["2.50", "2.500", "02.5", " 2.5 ", 2.5].every(units => key(save([full("f", { units })]), fraction) === null));
  ok("such a fraction changed to another fraction, or to 2.4999, is refused, and changed to a whole number is saved", key(save([full("f", { units: 2.4 })]), fraction) === "err_bond_units_whole"
    && key(save([full("f", { units: "2.4999" })]), fraction) === "err_bond_units_whole" && key(save([full("f", { units: 3 })]), fraction) === null);
  ok("one row's fraction keeps every row from being saved, and a fraction a file holds in another row does not", key(save([full("f", { units: 2.5 }), full("b", { units: 1.5 })]), fraction) === "err_bond_units_whole"
    && key(save([full("b", { units: 1.5 }), full("f", { units: 2.5 })]), fraction) === "err_bond_units_whole" && key(save([full("f", { units: 2.5 }), full("b", { units: 1 })]), fraction) === null);
  ok("the refusal of a fraction names the bond and the column, in every language", ["en", "pl", "pt"].every(language => {
    const d = base();
    d.settings.language = language;
    try { Bonds.save(d, [full("a", { units: 2.5 })], "2026-12-01"); } catch(e) {
      const text = I18N.t(language, e.key, e.vars);
      return e.key === "err_bond_units_whole" && text.includes("EDO0134") && text.includes(I18N.t(language, "col_units")) && text !== e.key;
    }
    return false;
  }));
  ok("a bond with transactions has no units read, so no fraction of its row is refused", key(save([full("t", { units: 2.5 })])) === null);
  ok("a price paid below 0 or no number is refused", key(save([full("b", { paid: -0.5 })])) === "err_value_min"
    && key(save([full("b", { paid: "x" })])) === "err_value_number");
  ok("a price below 0 or no number is refused", key(save([full("b", { price: -1 })])) === "err_value_min"
    && key(save([full("b", { price: "x" })])) === "err_value_number");
  ok("a day which is not in the calendar, as a purchase or a maturity, is refused", key(save([full("b", { bought: "2026-02-30" })])) === "err_date"
    && key(save([full("b", { maturity: "2030-13-01" })])) === "err_date" && key(save([full("b", { bought: "soon" })])) === "err_date");
  ok("a maturity before the purchase is refused with a text of its own", key(save([full("b", { bought: "2030-01-02", maturity: "2030-01-01" })]))
    === "err_bond_maturity");
  ok("on the very day it is not", key(save([full("b", { bought: "2030-01-02", maturity: "2030-01-02" })])) === null);

  // the words of the refusals, in each language of the wallet: the bond is named, and each day is where it belongs
  const said = (language, rows) => {
    const d = base();
    d.settings.language = language;
    try { Bonds.save(d, rows, "2026-12-01"); } catch(e) { return I18N.t(language, e.key, e.vars); }
    return "accepted";
  };
  const early = [full("b", { bought: "2030-01-02", maturity: "2030-01-01" })];
  ok("a maturity before the purchase names the bond, the maturity and the purchase, each in its place", [
    said("en", early) === "Bond b: the maturity (01.01.2030) is before the purchase (02.01.2030).",
    said("pl", early) === "Bond b: wykup (01.01.2030) przypada przed zakupem (02.01.2030).",
    said("pt", early) === "Bond b: o vencimento (01.01.2030) é anterior à compra (02.01.2030).",
  ].every(Boolean), ["en", "pl", "pt"].map(l => said(l, early)).join(" | "));
  const wrongDay = (column, value) => [full("b", { [column]: value })];
  ok("a day the calendar does not have, in the table of bonds, names the bond and the column", [
    said("en", wrongDay("bought", "2026-02-30")) === "Bond b · Bought: enter a date the calendar has.",
    said("pl", wrongDay("bought", "2026-02-30")) === "Bond b · Zakup: wpisz datę, która jest w kalendarzu.",
    said("pt", wrongDay("bought", "2026-02-30")) === "Bond b · Compra: indique uma data que exista no calendário.",
    said("en", wrongDay("maturity", "2030-13-01")) === "Bond b · Maturity: enter a date the calendar has.",
    said("pl", wrongDay("maturity", "2030-13-01")) === "Bond b · Wykup: wpisz datę, która jest w kalendarzu.",
    said("pt", wrongDay("maturity", "2030-13-01")) === "Bond b · Vencimento: indique uma data que exista no calendário.",
  ].every(Boolean), ["en", "pl", "pt"].flatMap(l => ["bought", "maturity"].map(c => said(l, wrongDay(c, "2026-02-30")))).join(" | "));
  ok("the day a changed price is dated by must be one of the calendar", key(save([full("b")], "2026-02-30")) === "err_date");
  ok("a later row's fault keeps every row from being saved", key(save([full("b", { price: 77 }), full("a", { paid: -1 })])) === "err_value_min");
  ok("one of the rows of a bond with transactions has units which are read by no one: nothing refuses them",
    key(save([full("t", { units: "abc" })])) === null && key(save([full("t", { units: -5 })])) === null);

  const d = base();
  const quiet = JSON.stringify(d.assets.find(a => a.id === "e"));
  Bonds.save(d, [{ id: "a", units: "12", paid: "99", bought: "2024-01-01", maturity: "2034-01-01", price: 120 },
    { id: "t", units: 999, paid: 90, bought: null, maturity: null, price: 100 }], "2026-12-01");
  const a = d.assets.find(x => x.id === "a"), t = d.assets.find(x => x.id === "t"), b = d.assets.find(x => x.id === "b");
  ok("the units, price paid, days and price of a bond are saved, as numbers", a.opening_quantity === 12 && a.paid === 99 && a.price === 120
    && a.bought === "2024-01-01" && a.maturity === "2034-01-01", JSON.stringify(a));
  ok("the units of a bond with transactions stay, its other fields are saved", t.opening_quantity === 7 && t.paid === 90 && t.bought === null);
  ok("a changed price is dated, an unchanged one is not", a.price_updated === "2026-12-01" && t.price_updated === "2026-11-20", `${a.price_updated} ${t.price_updated}`);
  ok("bonds and instruments not among the rows stay as they are", JSON.stringify(d.assets.find(x => x.id === "e")) === quiet
    && b.opening_quantity === 5 && b.price === 90 && b.paid === null && b.price_updated === "2026-11-20");
  ok("the wallet opens and is read back as it is", opens(d) && JSON.stringify(WalletFile.parse(WalletFile.serialize(d))) === JSON.stringify(d));

  const named = base();
  const before = row(named, "a");
  ok("the data a name gives are marked as such", before.named.join() === "maturity,bought,paid" && before.paid === 100);
  Bonds.save(named, Bonds.rows(named).map(r => ({ id: r.id, units: r.units, paid: r.paid, bought: r.bought, maturity: r.maturity, price: r.price })),
    "2026-12-01");
  const after = row(named, "a");
  ok("saved as they stand, they are in the file and no longer marked", after.named.length === 0 && named.assets[0].maturity === "2034-01-01"
    && named.assets[0].bought === "2024-01-01" && named.assets[0].paid === 100 && after.cost === before.cost && after.value === before.value);
  ok("and a price which did not change is not dated again", named.assets[0].price_updated === "2026-11-20");

  const blank = base();
  Bonds.save(blank, [{ id: "a", units: "", paid: "", bought: "", maturity: null, price: null }], "2026-12-01");
  const z = blank.assets[0];
  ok("empty units and price are 0, an empty price paid and empty days none", z.opening_quantity === 0 && z.price === 0 && z.paid === null
    && z.bought === null && z.maturity === null && z.price_updated === "2026-12-01", JSON.stringify(z));
  ok("a bond saved with a price paid of nothing has its name's again", row(blank, "a").paid === 100 && row(blank, "a").named.length === 3);
  const todays = base();
  Bonds.save(todays, [full("a", { price: 5 })]);
  ok("a save without a day dates a changed price today", todays.assets[0].price_updated === Dates.today(), todays.assets[0].price_updated);
}

// ---------------------------------------------------------------- a price and periods counted from rates
{
  const AT = "2025-07-11";
  /** An EDO bought on 2024-01-10 at 100 a unit, ten units, with the rates given and a price entered of 90. */
  const edo = (rates, more = {}) => bond("e", { name: "EDO0134", opening_quantity: 10, bought: "2024-01-10", paid: 100, price: 90, bond_rates: rates, ...more });
  const d = wallet([edo([7, 5])]);
  const r = Bonds.rows(d, AT)[0];
  ok("a bond with a kind, a day of purchase and rates is worth what they give: the price of the day, and the value and the gain go with it",
    r.counted === true && r.kind === "EDO" && r.price === 109.67 && near(r.value, 1096.7) && near(r.gain, 96.7) && r.cost === 1000 && same(r.rates, [7, 5]), JSON.stringify(r));
  ok("its value in euros goes through the rate of zlotys, as the price of the day", near(r.value_base, 1096.7 / 4.5) && near(Valuation.summary(d, AT).categories.bonds, 1096.7 / 4.5));
  ok("its periods are for the units held: the days of each, its rate, what it gave and is worth, those which have begun, the running one on the day",
    same(r.periods.map(p => [p.n, p.from, p.to, p.rate, p.running]), [[1, "2024-01-10", "2025-01-10", 7, false], [2, "2025-01-10", "2026-01-10", 5, true]])
    && near(r.periods[0].earned, 70) && near(r.periods[1].earned, 26.7) && near(r.periods[0].value, 1070) && near(r.periods[1].value, 1096.7) && !r.missing.length,
  JSON.stringify(r.periods));
  ok("the fields of a period are the number, the days, the rate, whether it runs, what it earned and what it is worth", same(Object.keys(r.periods[0]), ["n", "from", "to", "rate", "running", "earned", "value"]));
  const three = Bonds.rows(wallet([edo([7, 5])]), "2026-06-01")[0];
  ok("a period which has begun and has no rate is missing, with no earnings, and the value stands from the first such one: 112.35 from the end of the second",
    three.periods.length === 3 && same(three.missing, [3]) && three.periods[2].rate === null && three.periods[2].earned === null && near(three.periods[2].value, 1123.5)
    && three.price === 112.35 && near(three.value, 1123.5));
  const bare = Bonds.rows(wallet([edo([])]), AT)[0];
  ok("with no rate nothing is counted and the price entered holds; the periods are there with no rate and are all missing", bare.counted === false && bare.price === 90 && near(bare.value, 900)
    && near(bare.gain, -100) && bare.periods.length === 2 && bare.periods.every(p => p.rate === null && p.earned === null) && same(bare.missing, [1, 2]), JSON.stringify(bare));
  const tos = Bonds.rows(wallet([bond("t", { name: "TOS0127", opening_quantity: 2, bought: "2024-01-10", paid: 100, bond_rates: [6, 9] })]), "2025-06-01")[0];
  ok("a kind whose first rate holds to the end has it in every period, and nothing missing", tos.periods.map(p => p.rate).join() === "6,6" && !tos.missing.length && tos.price === 108.47
    && near(tos.periods[0].earned, 12) && near(tos.periods[1].earned, 4.94));
  const plain = (more) => Bonds.rows(wallet([bond("p", { name: "Plain", opening_quantity: 2, paid: 100, bond_rates: [7], ...more })]), AT)[0];
  ok("a bond with no kind, or one with a kind and no day of purchase, counts no price, has no period and misses none",
    [plain({}), plain({ bond_kind: "EDO" }), plain({ bought: "2024-01-10" })].every(x => x.counted === false && !x.periods.length && !x.missing.length && x.price === 100));
  ok("a kind it has by the file for a bond not in zlotys is no kind: it counts nothing", plain({ bond_kind: "EDO", bought: "2024-01-10", currency: "EUR" }).counted === false
    && plain({ bond_kind: "EDO", bought: "2024-01-10", currency: "EUR" }).kind === null);
  const before = Bonds.rows(wallet([edo([7, 5])]), "2023-12-31")[0];
  ok("before the day of purchase a unit is worth 100 and no period has begun", before.counted && before.price === 100 && !before.periods.length && !before.missing.length && near(before.value, 1000));
  ok("the sums go with the prices of the day, and without a day with today's", near(Bonds.totals(d, AT)[0].value, 1096.7) && near(Bonds.totals(d, AT)[0].gain, 96.7)
    && Bonds.totals(d, AT)[0].cost === 1000 && Bonds.totals(d, "2024-01-09")[0].value === 1000 && Bonds.rows(d)[0].price === Series.price(d.assets[0], Dates.today())
    && Bonds.totals(d)[0].value === Bonds.totals(d, Dates.today())[0].value);
  ok("a bond counted from rates keeps its own price entered, which comes back into force when the rates go", d.assets[0].price === 90
    && Bonds.rows(wallet([edo([])]), AT)[0].price === 90);

  // a wallet in which no bond has a rate counts as it did: the price entered, the position and the sums
  const flat = wallet([bond("a", { name: "EDO0134", opening_quantity: 10, paid: 100, price: 110 }), bond("b", { opening_quantity: 5, price: 90 }), equity("e")]);
  ok("a wallet in which no bond has a rate counts every instrument at the price entered, and no position is counted from rates",
    Valuation.positions(flat).every(p => p.counted === false && p.price === Number(flat.assets.find(a => a.id === p.id).price))
    && near(Valuation.summary(flat).categories.bonds, (1100 + 450) / 4.5) && Bonds.rows(flat).every(x => x.counted === false && x.price === Number(flat.assets.find(a => a.id === x.id).price)));
  ok("and the rows say what the kind of the name is, with no rate", Bonds.rows(flat)[0].kind === "EDO" && Bonds.rows(flat)[0].rates.length === 0 && Bonds.rows(flat)[1].kind === null);
}

// ---------------------------------------------------------------- the save of the table: the kind, a deletion, the price of a bond counted from rates
{
  const base = () => wallet([
    bond("a", { name: "EDO0134", opening_quantity: 10, bought: "2024-01-10", paid: 100, price: 90, bond_kind: "EDO", bond_rates: [7, 5, 4, 3, 2], target_in_bucket: 60 }),
    bond("b", { name: "Plain", opening_quantity: 5, price: 90, target_in_bucket: 40 }), bond("u", { name: "In dollars", currency: "USD", opening_quantity: 1, price: 90 }),
    bond("x", { name: "EDO0134", opening_quantity: 1, bond_rates: [7, 5, 4, 3, 2] }), equity("e")],
  { transactions: [move("a", "buy", 1, 100, "2025-01-05"), move("b", "buy", 1, 100, "2025-01-05")] });
  const full = (id, more = {}) => ({ id, units: 1, paid: 100, bought: "2024-01-01", maturity: "2034-01-01", price: 77, ...more });
  const key = (fn) => {
    const d = base();
    const before = JSON.stringify(d);
    try { fn(d); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  };
  const ON = "2026-12-01";
  const saved = (rows, more) => { const d = base(); const result = Bonds.save(d, rows, ON); return { d, result, a: (id) => d.assets.find(x => x.id === id), ...more }; };

  ok("a kind is saved: of a bond in zlotys, any of the eight, and what the file held is replaced", saved([full("b", { kind: "COI" })]).a("b").bond_kind === "COI"
    && saved([full("a", { kind: "ROD" })]).a("a").bond_kind === "ROD" && Object.keys(Series.KINDS).every(k => saved([full("b", { kind: k })]).a("b").bond_kind === k));
  ok("a row with no kind leaves the kind as it is, and so does a row of a bond with a kind in the file", saved([full("a")]).a("a").bond_kind === "EDO" && saved([full("b")]).a("b").bond_kind === null
    && saved([full("a", { kind: undefined })]).a("a").bond_kind === "EDO");
  ok("an empty kind takes the kind away and keeps every rate; the series of the name is a kind again after it", (() => {
    const r = saved([full("a", { kind: "" }), full("x", { kind: null })]);
    return r.a("a").bond_kind === null && r.a("x").bond_kind === null && r.a("a").bond_rates.length === 5 && Series.known(r.a("x")).kind === "EDO";
  })());
  ok("a kind which is none is refused: another text, small letters, a number, a list, the name of a property of every object", ["edo", "XYZ", 5, ["EDO"], "constructor", "__proto__", {}]
    .every(kind => key(d => Bonds.save(d, [full("b", { kind })], ON)) === "err_value_choice"));
  ok("so is a kind for a bond not in zlotys, with a text of its own; an empty one is fine there", key(d => Bonds.save(d, [full("u", { kind: "EDO" })], ON)) === "err_bond_kind_currency"
    && key(d => Bonds.save(d, [full("u", { kind: "" })], ON)) === null && key(d => Bonds.save(d, [full("u", { kind: null })], ON)) === null
    && key(d => Bonds.save(d, [full("u")], ON)) === null);
  ok("a refusal of one row keeps every other from being saved", key(d => Bonds.save(d, [full("b", { kind: "COI", price: 55 }), full("u", { kind: "EDO" })], ON)) === "err_bond_kind_currency");

  // a changed kind keeps as many rates as the new kind has
  const rates = (id, kind) => saved([full(id, { kind })]).a(id).bond_rates;
  ok("a bond whose kind changes keeps as many rates as the new kind has: COI 4, TOS 1, ROR 1, DOR 2, OTS 1, ROD all 5", same(rates("a", "COI"), [7, 5, 4, 3]) && same(rates("a", "TOS"), [7])
    && same(rates("a", "ROR"), [7]) && same(rates("a", "DOR"), [7, 5]) && same(rates("a", "OTS"), [7]) && same(rates("a", "ROD"), [7, 5, 4, 3, 2]));
  ok("with the same kind it keeps them all, however many the file holds, and an empty kind keeps them too", same(rates("a", "EDO"), [7, 5, 4, 3, 2]) && same(rates("a", ""), [7, 5, 4, 3, 2])
    && same(rates("a", undefined), [7, 5, 4, 3, 2]));
  ok("a list a file holds which is longer than the kind has is left alone when the kind does not change, and cut when it does", (() => {
    const d = base();
    d.assets.find(x => x.id === "a").bond_rates = Array(11).fill(5);
    Bonds.save(d, [full("a", { kind: "EDO" })], ON);
    const same11 = d.assets.find(x => x.id === "a").bond_rates.length === 11;
    Bonds.save(d, [full("a", { kind: "ROS" })], ON);
    return same11 && d.assets.find(x => x.id === "a").bond_rates.length === 6;
  })());
  ok("a bond which has its kind from the name keeps its rates when the kind saved is that same one, and loses those the other kind has no period for", same(rates("x", "EDO"), [7, 5, 4, 3, 2])
    && same(rates("x", "TOS"), [7]) && saved([full("x", { kind: "EDO" })]).a("x").bond_kind === "EDO");
  ok("the rates of a bond that is not changed are not read: a row with no rates field of another bond leaves them", same(saved([full("b", { kind: "COI" })]).a("a").bond_rates, [7, 5, 4, 3, 2]));

  // the price of a bond counted from rates is not read
  const counted = saved([full("a", { price: "abc" })]);
  ok("the price of a bond counted from its rates is read by no one: nothing refuses it, and it is neither saved nor dated", counted.a("a").price === 90 && counted.a("a").price_updated === "2026-11-20"
    && key(d => Bonds.save(d, [full("a", { price: -5 })], ON)) === null && key(d => Bonds.save(d, [full("a", { price: null })], ON)) === null);
  ok("that of a bond which is not counted is: refused when it is no number, saved and dated when it changes, left where it is when it does not", key(d => Bonds.save(d, [full("b", { price: "abc" })], ON)) === "err_value_number"
    && key(d => Bonds.save(d, [full("b", { price: -1 })], ON)) === "err_value_min" && saved([full("b", { price: 120 })]).a("b").price === 120
    && saved([full("b", { price: 120 })]).a("b").price_updated === ON && saved([full("b", { price: 90 })]).a("b").price_updated === "2026-11-20");
  ok("a bond counted from the rates of the day the save is made on: a purchase after that day is counted from 100, a day before it from the rates", (() => {
    const d = base();
    d.assets.find(x => x.id === "a").bought = "2030-01-01"; // not begun, but counted (100 before the day of purchase)
    Bonds.save(d, [full("a", { bought: "2030-01-01", price: 5 })], ON);
    return d.assets.find(x => x.id === "a").price === 90;
  })());

  // a deletion
  const gone = saved([{ id: "a", delete: true }, full("b", { price: 91 })]);
  ok("a row with `delete` takes the bond away, with its transactions, and the percentages of the bucket are brought back to 100: the result says which bucket",
    !gone.d.assets.some(x => x.id === "a") && !gone.d.transactions.some(t => t.asset_id === "a") && gone.d.transactions.some(t => t.asset_id === "b")
    && same(gone.result, { buckets: ["o"] }) && gone.a("b").target_in_bucket === 100 && gone.a("b").price === 91 && opens(gone.d), JSON.stringify([gone.result, gone.a("b").target_in_bucket]));
  ok("the other rows are saved as ever, and a deleted row is looked at no further: its fields may be anything", (() => {
    const r = saved([{ id: "b", delete: true, units: "abc", paid: -9, bought: "never", maturity: 5, price: "x", kind: "nonsense" }]);
    return !r.d.assets.some(x => x.id === "b") && same(r.result, { buckets: ["o"] });
  })());
  ok("with no deletion the result says no bucket changed, and nothing but what the rows say changes", same(saved([full("b", { price: 91 })]).result, { buckets: [] })
    && same(saved([]).result, { buckets: [] }) && JSON.stringify(saved([]).d.assets) === JSON.stringify(base().assets));
  ok("deleting is refused for what is no bond and for an id there is none of, and keeps every other row of the save from being made", key(d => Bonds.save(d, [{ id: "e", delete: true }], ON)) === "err_value_choice"
    && key(d => Bonds.save(d, [{ id: "nope", delete: true }], ON)) === "err_value_choice"
    && key(d => Bonds.save(d, [{ id: "a", delete: true }, full("b", { price: "abc" })], ON)) === "err_value_number"
    && key(d => Bonds.save(d, [{ id: "a", delete: true }, full("b", { kind: "nonsense" })], ON)) === "err_value_choice");
  ok("a bond sold out can be deleted too, and the wallet it leaves opens and is read back as it is", (() => {
    const d = base();
    d.transactions.push(move("b", "sell", 6, 100, "2025-02-05"));
    d.assets.find(x => x.id === "b").target_in_bucket = 0;
    const r = Bonds.save(d, [{ id: "b", delete: true }], ON);
    return !d.assets.some(x => x.id === "b") && opens(d) && Array.isArray(r.buckets) && JSON.stringify(WalletFile.parse(WalletFile.serialize(d))) === JSON.stringify(d);
  })());
  ok("what is saved, kind and rates and all, opens and is read back as it is", (() => {
    const d = base();
    Bonds.save(d, [full("b", { kind: "OTS" }), full("a", { kind: "TOS" })], ON);
    return opens(d) && JSON.stringify(WalletFile.parse(WalletFile.serialize(d))) === JSON.stringify(d);
  })());
}

// ---------------------------------------------------------------- the rates of a bond
{
  const base = () => wallet([bond("a", { name: "EDO0134", opening_quantity: 10, bought: "2024-01-10", paid: 100 }), bond("n", { name: "Plain", opening_quantity: 1 }),
    bond("t", { name: "TOS0127", opening_quantity: 1, bought: "2024-01-10", bond_rates: [6] }), bond("u", { name: "EDO0134", currency: "USD", opening_quantity: 1 }), equity("e")]);
  const key = (fn) => {
    const d = base();
    const before = JSON.stringify(d);
    try { fn(d); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  };
  const rates = (id, list) => { const d = base(); Bonds.saveRates(d, id, list); return d.assets.find(a => a.id === id).bond_rates; };

  ok("the rates of a bond with a kind are saved in the order of the periods, as numbers: a rate of 0 is a rate, and so is one of 100, and a text which reads as a number is a number",
    same(rates("a", [7, 5]), [7, 5]) && same(rates("a", ["7.5", "0", 100]), [7.5, 0, 100]) && same(rates("a", [0]), [0]));
  ok("the kind of the name counts as a kind: the bond is saved rates for, and the file's `bond_kind` is not needed", same(rates("a", [7]), [7]) && base().assets[0].bond_kind === null);
  ok("an empty rate is left out at the end: nothing, null, a text of nothing, any number of them", same(rates("a", [7, "", null]), [7]) && same(rates("a", [7, 5, undefined, ""]), [7, 5])
    && same(rates("a", ["", null]), []) && same(rates("a", []), []));
  ok("an empty list takes the rates away", same(rates("t", []), []) && same(rates("t", [""]), []));
  ok("saving replaces what was there: what the new list lacks is gone", same(rates("t", [3]), [3]));
  ok("an empty rate in the middle is refused, with a text of its own", key(d => Bonds.saveRates(d, "a", [7, "", 5])) === "err_bond_rates_gap" && key(d => Bonds.saveRates(d, "a", ["", 5])) === "err_bond_rates_gap"
    && key(d => Bonds.saveRates(d, "a", [null, 5])) === "err_bond_rates_gap");
  ok("more rates than the kind has are refused: EDO 10, TOS 1, a trailing empty one is no rate", key(d => Bonds.saveRates(d, "a", Array(11).fill(5))) === "err_bond_rates_count"
    && key(d => Bonds.saveRates(d, "a", Array(10).fill(5))) === null && key(d => Bonds.saveRates(d, "t", [6, 6])) === "err_bond_rates_count"
    && key(d => Bonds.saveRates(d, "a", [...Array(10).fill(5), "", null])) === null);
  ok("a rate below 0 or above 100 is refused, and so is one which is no number", key(d => Bonds.saveRates(d, "a", [-0.01])) === "err_value_range" && key(d => Bonds.saveRates(d, "a", [100.01])) === "err_value_range"
    && key(d => Bonds.saveRates(d, "a", ["abc"])) === "err_value_number" && key(d => Bonds.saveRates(d, "a", [{}])) === "err_value_number" && key(d => Bonds.saveRates(d, "a", [[7]])) === "err_value_number"
    && key(d => Bonds.saveRates(d, "a", [NaN])) === "err_value_number" && key(d => Bonds.saveRates(d, "a", [Infinity])) === "err_value_number");
  ok("rates which are no list are refused", [null, undefined, "7", 7, {}].every(list => key(d => Bonds.saveRates(d, "a", list)) === "err_value_number"));
  ok("a bond with no kind has no rates to enter: refused with a text of its own, and so is one in another currency, as it has no kind", key(d => Bonds.saveRates(d, "n", [7])) === "err_bond_kind_none"
    && key(d => Bonds.saveRates(d, "u", [7])) === "err_bond_kind_none" && key(d => Bonds.saveRates(d, "n", [])) === "err_bond_kind_none");
  ok("an instrument which is no bond, and an id there is none of, are refused", key(d => Bonds.saveRates(d, "e", [7])) === "err_value_choice" && key(d => Bonds.saveRates(d, "nope", [7])) === "err_value_choice"
    && key(d => Bonds.saveRates(d, undefined, [7])) === "err_value_choice");
  ok("a refusal leaves the wallet as it was, even when a good rate came before the bad one", key(d => Bonds.saveRates(d, "a", [7, 5, "x"])) === "err_value_number");
  ok("the words of the refusals are in every language, and name the bond", ["en", "pl", "pt"].every(language => {
    const d = base();
    d.settings.language = language;
    return [[[7, "", 5], "a", /EDO0134/], [[7], "n", /Plain/], [Array(11).fill(1), "a", /EDO0134/]].every(([list, id, name]) => {
      try { Bonds.saveRates(d, id, list); return false; }
      catch(e) { const text = I18N.t(language, e.key, e.vars); return text !== e.key && name.test(text); }
    });
  }));
  const d = base();
  Bonds.saveRates(d, "a", [7, 5.5]);
  ok("the rates saved give a price: the bond is counted from them, at once", Series.price(d.assets[0], "2025-01-10") === 107 && Bonds.rows(d, "2025-01-10")[0].counted && opens(d)
    && JSON.stringify(WalletFile.parse(WalletFile.serialize(d))) === JSON.stringify(d));
  ok("they change no price entered, and no other bond", d.assets[0].price === 100 && d.assets.filter(a => a.id !== "a").every((a, i) => JSON.stringify(a) === JSON.stringify(base().assets.filter(x => x.id !== "a")[i])));
}

// ---------------------------------------------------------------- a new bond
{
  const base = () => wallet([equity("e")], { buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" }, p: { category: "bonds" } } });
  const ON = "2026-12-01";
  const key = (fields, on = ON, start = base) => {
    const d = start();
    const before = JSON.stringify(d);
    try { Bonds.add(d, fields, on); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  };
  const d = base();
  const made = Bonds.add(d, { kind: "EDO", bought: "2023-10-12", units: 3 }, ON);
  const { id, ...fields } = d.assets.at(-1);
  /** Whether two objects have the same keys with the same values, whatever the order of the keys. */
  const alike = (a, b) => Object.keys(a).sort().join() === Object.keys(b).sort().join() && Object.keys(a).every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  ok("a bond is added: named as its series (EDO1033 for one bought on 12.10.2023), in zlotys, bought that day at 100, with the maturity ten years on, a price of 100 and no rates",
    made.name === "EDO1033" && made.id === id && same(made.buckets, []) && alike(fields, { name: "EDO1033", ticker: "", category: "bonds", bucket: "p", currency: "PLN", opening_quantity: 3, bought: "2023-10-12", paid: 100,
      maturity: "2033-10-12", price: 100, price_updated: ON, unit: "pcs", target_in_bucket: 0, alert_price: null, price_symbol: "", quote_units: 1, price_asked: {}, paid_currency: null, bond_kind: "EDO", bond_rates: [] }),
  JSON.stringify([made, fields]));
  ok("the wallet with it opens, and it is a row of the table, counted from nothing: its price is the 100 entered", opens(d) && Bonds.rows(d, ON).some(r => r.id === id && r.units === 3 && r.price === 100 && r.counted === false
    && r.kind === "EDO" && r.maturity === "2033-10-12" && r.bought === "2023-10-12" && r.paid === 100 && r.cost === 300));
  ok("it goes into the last bucket of the bonds when none is given, and into the one named when one is", d.assets.at(-1).bucket === "p"
    && (() => { const e = base(); Bonds.add(e, { kind: "COI", bought: "2024-01-10", units: 1, bucket: "o" }, ON); return e.assets.at(-1).bucket === "o"; })()
    && (() => { const e = base(); Bonds.add(e, { kind: "COI", bought: "2024-01-10", units: 1, bucket: "" }, ON); return e.assets.at(-1).bucket === "p"; })());
  const units = (value, kind = "EDO") => { const e = base(); try { Bonds.add(e, { kind, bought: "2024-01-10", units: value }, ON); return e.assets.at(-1).opening_quantity; } catch(x) { return x.key; } };
  ok("units are whole: 1 and 10 are the units of the bond, and so is a whole number written as a text", units(1) === 1 && units(10) === 10 && units("3") === 3 && units("4.0") === 4 && units(1000000) === 1000000);
  ok("a fraction of a unit is refused, with a text of its own: 0.5, 2.5, 1.0001 and a text of 2.5", ["EDO", "COI", "OTS"].every(kind => units(0.5, kind) === "err_bond_units_whole" && units(2.5, kind) === "err_bond_units_whole")
    && units(1.0001) === "err_bond_units_whole" && units("2.5") === "err_bond_units_whole");
  ok("units of 0 or below are refused, as are those which are no number or none: the text for 0 is not the text for a fraction", units(0) === "err_bond_positive" && units(-1) === "err_bond_positive"
    && units(-2.5) === "err_bond_positive" && units("x") === "err_value_number" && units("abc") === "err_value_number" && units("0,5") === "err_value_number" && units("") === "err_value_number" && units(undefined) === "err_value_number"
    && units(null) === "err_value_number");
  ok("there is no amount: one given is not read, whatever it is, whether the units are given or not", (() => {
    const e = base();
    Bonds.add(e, { kind: "EDO", bought: "2024-01-10", units: 2, amount: 450 }, ON);
    const f = base();
    Bonds.add(f, { kind: "EDO", bought: "2024-01-10", units: 2, amount: "abc" }, ON);
    return e.assets.at(-1).opening_quantity === 2 && f.assets.at(-1).opening_quantity === 2 && key({ kind: "EDO", bought: "2024-01-10", amount: 450 }) === "err_value_number"
      && key({ kind: "EDO", bought: "2024-01-10", units: 0, amount: 450 }) === "err_bond_positive";
  })());
  ok("without a day it is bought today (the day given as today), and a day after today is refused, and so is a day the calendar does not have", (() => {
    const e = base();
    Bonds.add(e, { kind: "ROR", units: 1 }, ON);
    const f = base();
    Bonds.add(f, { kind: "ROR", bought: "", units: 1 }, ON);
    const g = base();
    Bonds.add(g, { kind: "ROR", bought: ON, units: 1 }, ON);
    const h = base();
    Bonds.add(h, { kind: "ROR", units: 1 });
    return e.assets.at(-1).bought === ON && e.assets.at(-1).maturity === "2027-12-01" && f.assets.at(-1).bought === ON && g.assets.at(-1).name === "ROR1227"
      && h.assets.at(-1).bought === Dates.today() && h.assets.at(-1).price_updated === Dates.today();
  })() && key({ kind: "EDO", bought: "2026-12-02", units: 1 }) === "err_day_future" && key({ kind: "EDO", bought: "2023-02-30", units: 1 }) === "err_date"
    && key({ kind: "EDO", bought: "soon", units: 1 }) === "err_date");
  ok("the day of the price is the day given as today, not the day of purchase", d.assets.at(-1).price_updated === ON && d.assets.at(-1).bought === "2023-10-12");
  ok("the kind is one of the eight: any other text, small letters, nothing, a list are refused", [undefined, null, "", "edo", "XYZ", "constructor", ["EDO"], 5]
    .every(kind => key({ kind, bought: "2024-01-10", units: 1 }) === "err_value_choice") && key({}) === "err_value_choice");
  ok("the name is the series, its month and its year of maturity, whatever the kind: OTS bought on 2024-11-30 is OTS0225, ROD on 2024-01-01 is ROD0136, TOS on 2024-06-15 is TOS0627, DOR on 2024-12-31 is DOR1226", [
    ["OTS", "2024-11-30", "OTS0225"], ["ROD", "2024-01-01", "ROD0136"], ["TOS", "2024-06-15", "TOS0627"], ["DOR", "2024-12-31", "DOR1226"], ["ROS", "2024-05-05", "ROS0530"],
    ["ROR", "2024-02-29", "ROR0225"], ["COI", "2024-12-01", "COI1228"]].every(([kind, bought, name]) => {
    const e = base();
    return Bonds.add(e, { kind, bought, units: 1 }, ON).name === name && e.assets.at(-1).name === name;
  }));
  ok("the maturity is the months of the kind after the day, clamped to the last day of the month", [["OTS", "2024-11-30", "2025-02-28"], ["EDO", "2024-02-29", "2034-02-28"], ["ROR", "2024-02-29", "2025-02-28"],
    ["COI", "2024-02-29", "2028-02-29"], ["EDO", "2023-10-12", "2033-10-12"]].every(([kind, bought, due]) => { const e = base(); Bonds.add(e, { kind, bought, units: 1 }, ON); return e.assets.at(-1).maturity === due; }));
  ok("a name which is taken has the next number in brackets after it: any instrument holds one, and what is added keeps counting", (() => {
    const e = base();
    const names = [1, 2, 3].map(() => Bonds.add(e, { kind: "EDO", bought: "2023-10-12", units: 1 }, ON).name);
    e.assets.push(WalletFile.instrument({ id: "own", name: "COI1027", category: "equities", bucket: "b", currency: "EUR" }));
    const other = Bonds.add(e, { kind: "COI", bought: "2023-10-12", units: 1 }, ON).name;
    return same(names, ["EDO1033", "EDO1033 (2)", "EDO1033 (3)"]) && other === "COI1027 (2)";
  })());
  ok("the bucket must be a bucket of the bonds: another one, one there is none of, are refused", key({ kind: "EDO", bought: "2024-01-10", units: 1, bucket: "b" }) === "err_value_choice"
    && key({ kind: "EDO", bought: "2024-01-10", units: 1, bucket: "nope" }) === "err_value_choice" && key({ kind: "EDO", bought: "2024-01-10", units: 1, bucket: ["o"] }) === "err_value_choice");
  const noBucket = () => wallet([equity("e")], { buckets: { b: { category: "equities", target_pct_in_category: 100 } } });
  ok("a wallet with no bucket of bonds is refused, with a text of its own, and so is one with no zloty", key({ kind: "EDO", bought: "2024-01-10", units: 1 }, ON, noBucket) === "err_bond_needs_bucket"
    && key({ kind: "EDO", bought: "2024-01-10", units: 1 }, ON, () => wallet([equity("e")], { settings: { emergency_target: 0, fx: { USD: 1.1 } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" } } })) === "err_bond_needs_pln");
  ok("the day given as today must be one of the calendar", key({ kind: "EDO", bought: "2024-01-10", units: 1 }, "2026-02-30") === "err_date");
  ok("a refusal leaves the wallet as it was, whatever is wrong with it: a good kind and a bad day change nothing", key({ kind: "EDO", bought: "2099-01-01", units: 1 }) === "err_day_future"
    && key({ kind: "EDO", bought: "2024-01-10", units: 0, bucket: "nope" }) === "err_bond_positive" && key({ kind: "EDO", bought: "2024-01-10", units: 1.5, bucket: "nope" }) === "err_bond_units_whole");
  ok("the percentages of the bucket are brought back to 100 when it needs it, and the result says which bucket", (() => {
    const e = wallet([equity("e"), bond("k", { opening_quantity: 1, target_in_bucket: 100, bucket: "o" })]);
    const r = Bonds.add(e, { kind: "EDO", bought: "2024-01-10", units: 1, bucket: "o" }, ON);
    return Array.isArray(r.buckets) && opens(e) && JSON.stringify(WalletFile.parse(WalletFile.serialize(e))) === JSON.stringify(e);
  })());
  ok("the words of the refusals are in every language", ["en", "pl", "pt"].every(language => [{ kind: "EDO", bought: "2024-01-10" }, { kind: "EDO", bought: "2024-01-10", units: 0 }, { kind: "EDO", bought: "2024-01-10", units: 2.5 }, { kind: "x" },
    { kind: "EDO", bought: "2099-01-01", units: 1 }].every(fields => {
    const e = base();
    e.settings.language = language;
    try { Bonds.add(e, fields, ON); return false; }
    catch(x) { const text = I18N.t(language, x.key, x.vars); return text !== x.key && text.length > 10; }
  })));
  const rated = base();
  Bonds.add(rated, { kind: "EDO", bought: "2023-10-12", units: 3 }, ON);
  Bonds.saveRates(rated, rated.assets.at(-1).id, [7]);
  ok("rates can be entered for it at once: it is counted from them", Bonds.rows(rated, "2024-10-12").at(-1).price === 107 && Bonds.rows(rated, "2024-10-12").at(-1).counted);
}

// ---------------------------------------------------------------- the types of bond, and a new bond of a general type
{
  const GENERIC = ["government", "bill", "linked", "savings", "corporate", "municipal", "other"];
  const list = Bonds.types();
  ok("the types are the seven general ones, in their order, and then the eight Polish series, in the order of `Series.KINDS`", list.length === 15
    && same(list.slice(0, 7).map(t => t.id), GENERIC) && same(list.slice(7).map(t => t.id), Object.keys(Series.KINDS)) && same(list.slice(7).map(t => t.id), ["OTS", "ROR", "DOR", "TOS", "COI", "EDO", "ROS", "ROD"]));
  ok("every general type comes before every Polish one, and the groups are the two", list.map(t => t.group).join() === `${"generic,".repeat(7)}${"polish,".repeat(7)}polish`
    && new Set(list.map(t => t.id)).size === list.length);
  const fieldsOf = (group) => list.filter(t => t.group === group).map(t => t.fields.join());
  ok("a general type asks for the name, the currency, the day, the units, the price, the maturity and the bucket, a Polish one for the day, the units and the bucket",
    fieldsOf("generic").every(f => f === "name,currency,bought,units,price,maturity,bucket") && fieldsOf("polish").every(f => f === "bought,units,bucket"));
  ok("the name, the description and the note of each type are texts in every language, and no two types share a name, nor two general types a description", ["en", "pl", "pt"].every(language => {
    const said = (key) => I18N.t(language, key, { nominal: 100, name: "x" });
    return list.every(t => [t.name, t.help, t.note].every(key => key && said(key) !== key && said(key).length > 5)
      && (t.label === null ? t.group === "generic" : said(t.label) !== t.label && said(t.label).includes("x")))
      && new Set(list.map(t => said(t.name))).size === 15 && new Set(list.slice(0, 7).map(t => said(t.help))).size === 7;
  }));
  ok("the Polish series are marked as Polish in every language, by the label of their option, and the general types are not", ["en", "pl", "pt"].every(language => {
    const marked = (t) => I18N.t(language, t.label, { name: I18N.t(language, t.name) }).includes(I18N.t(language, t.name));
    return list.filter(t => t.group === "polish").every(t => t.label === "bond_polish_option" && marked(t)
      && I18N.t(language, t.label, { name: "x" }) !== "x") && list.filter(t => t.group === "generic").every(t => t.label === null);
  }));
  ok("a Polish unit is worth the nominal of `Series.NOMINAL`, a general one has none", list.filter(t => t.group === "polish").every(t => t.nominal === Series.NOMINAL && Series.NOMINAL === 100)
    && list.filter(t => t.group === "generic").every(t => t.nominal === null));
  ok("the table is a copy: what is changed in one is not changed in the next", (() => {
    const a = Bonds.types();
    a[0].id = "x";
    a[0].fields.push("y");
    a.pop();
    return Bonds.types().length === 15 && Bonds.types()[0].id === "government" && Bonds.types()[0].fields.length === 7;
  })());

  const base = (more = {}) => wallet([equity("e")], { buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" }, p: { category: "bonds" } }, ...more });
  const ON = "2026-12-01";
  const full = { type: "government", name: "Gov", currency: "USD", bought: "2026-01-05", units: 3, price: 1000, maturity: "2031-01-05" };
  const key = (fields, start = base) => {
    const d = start();
    const before = JSON.stringify(d);
    try { Bonds.addGeneric(d, fields, ON); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  };

  const d = base();
  const made = Bonds.addGeneric(d, full, ON);
  const { id, ...fields } = d.assets.at(-1);
  const alike = (a, b) => Object.keys(a).sort().join() === Object.keys(b).sort().join() && Object.keys(a).every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  ok("a bond of a general type is added: the name, the currency, the day, the units, a price which is the price paid, the maturity, the last bucket of the bonds, no kind and no rates",
    made.id === id && made.name === "Gov" && same(made.buckets, []) && alike(fields, { name: "Gov", ticker: "", category: "bonds", bucket: "p", currency: "USD", opening_quantity: 3, bought: "2026-01-05",
      paid: 1000, maturity: "2031-01-05", price: 1000, price_updated: ON, unit: "pcs", target_in_bucket: 0, alert_price: null, price_symbol: "", quote_units: 1, price_asked: {},
      paid_currency: null, bond_kind: null, bond_rates: [] }), JSON.stringify([made, fields]));
  ok("the wallet with it opens, is read back as it is, and the bond is a row which is counted from nothing: its price is the one typed", opens(d)
    && JSON.stringify(WalletFile.parse(WalletFile.serialize(d))) === JSON.stringify(d) && Bonds.rows(d, ON).some(r => r.id === id && r.kind === null && r.counted === false && r.units === 3
      && r.price === 1000 && r.paid === 1000 && r.cost === 3000 && r.value === 3000 && r.maturity === "2031-01-05" && r.bought === "2026-01-05" && same(r.rates, []) && same(r.periods, [])));
  ok("every general type makes such a bond, whatever the type: no kind is set, and the name is the one typed, not the name of the type", Bonds.types().filter(t => t.group === "generic").every(t => {
    const e = base();
    const r = Bonds.addGeneric(e, { ...full, type: t.id, name: `Mine ${t.id}` }, ON);
    const a = e.assets.at(-1);
    return r.name === `Mine ${t.id}` && a.name === r.name && a.bond_kind === null && same(a.bond_rates, []) && a.currency === "USD" && a.price === 1000 && a.paid === 1000 && opens(e);
  }));
  ok("a bond in the currency of the wallet and in a currency it only knows the rate of are both added; the day and the maturity may be empty", ["EUR", "USD", "PLN"].every(currency => {
    const e = base();
    Bonds.addGeneric(e, { type: "bill", name: "B", currency, units: 1, price: 50, bought: "", maturity: "" }, ON);
    const a = e.assets.at(-1);
    return a.currency === currency && a.bought === ON && a.maturity === null && a.price_updated === ON && opens(e);
  }));
  ok("without a day it is bought on the day given as today, and without the day given as today, today", (() => {
    const e = base();
    Bonds.addGeneric(e, { ...full, bought: undefined }, ON);
    const f = base();
    Bonds.addGeneric(f, { ...full, bought: undefined, maturity: "" });
    return e.assets.at(-1).bought === ON && f.assets.at(-1).bought === Dates.today() && f.assets.at(-1).price_updated === Dates.today();
  })());
  ok("an empty price is 0, and a price may be typed as a text", (() => {
    const e = base();
    Bonds.addGeneric(e, { ...full, price: "" }, ON);
    const f = base();
    Bonds.addGeneric(f, { ...full, price: "99.5" }, ON);
    const g = base();
    Bonds.addGeneric(g, { ...full, price: undefined, units: "4" }, ON);
    return e.assets.at(-1).price === 0 && e.assets.at(-1).paid === 0 && f.assets.at(-1).price === 99.5 && f.assets.at(-1).paid === 99.5 && g.assets.at(-1).price === 0 && g.assets.at(-1).opening_quantity === 4;
  })());
  ok("a field of a Polish bond is not read: a kind given sets no kind, an amount is not an amount", (() => {
    const e = base();
    Bonds.addGeneric(e, { ...full, kind: "EDO", amount: 450, bond_kind: "COI", bond_rates: [5] }, ON);
    const a = e.assets.at(-1);
    return a.bond_kind === null && same(a.bond_rates, []) && a.opening_quantity === 3;
  })());

  ok("a type which is not a general one is refused: any other text, a Polish series, nothing, a list", [undefined, null, "", "Government", "EDO", "polish", "constructor", ["government"], 5]
    .every(type => key({ ...full, type }) === "err_value_choice"));
  ok("a name which is no text or is empty once trimmed is refused, with the warning of a name asked for", [undefined, null, "", "   ", 5, ["Gov"]].every(name => key({ ...full, name }) === "warn_name_required"));
  ok("a currency which is not one of the wallet's is refused: another one, small letters, nothing, a list", ["GBP", "usd", "", undefined, null, ["USD"], 5, "constructor"]
    .every(currency => key({ ...full, currency }) === "err_value_choice"));
  ok("a currency in small letters is refused for its currency first, whatever else is wrong with the fields after it", ["usd", "Usd", "eur"].every(currency => [{ bought: "soon" }, { units: "x" }, { units: 0.5 }, { price: -1 }, { maturity: "soon" }]
    .every(more => key({ ...full, currency, ...more }) === "err_value_choice")));
  ok("a day after today, and one the calendar does not have, are refused", key({ ...full, bought: "2026-12-02" }) === "err_day_future" && key({ ...full, bought: "2026-02-30" }) === "err_date"
    && key({ ...full, bought: "soon" }) === "err_date");
  ok("units of 0 or below, a fraction and no number are refused, each with its own text", key({ ...full, units: 0 }) === "err_bond_positive" && key({ ...full, units: -3 }) === "err_bond_positive"
    && key({ ...full, units: 0.5 }) === "err_bond_units_whole" && key({ ...full, units: "2.5" }) === "err_bond_units_whole" && key({ ...full, units: "x" }) === "err_value_number"
    && key({ ...full, units: "" }) === "err_value_number" && key({ ...full, units: undefined }) === "err_value_number");
  ok("a price below 0 and a price which is no number are refused", key({ ...full, price: -1 }) === "err_value_min" && key({ ...full, price: "x" }) === "err_value_number"
    && key({ ...full, price: -0.01 }) === "err_value_min" && key({ ...full, price: 0 }) === null);
  ok("a maturity which is not a day of the calendar, and one before the day bought, are refused; one on the day itself is not", key({ ...full, maturity: "2031-13-01" }) === "err_date"
    && key({ ...full, maturity: "later" }) === "err_date" && key({ ...full, maturity: "2026-01-04" }) === "err_bond_maturity" && key({ ...full, maturity: "2026-01-05" }) === null);
  ok("the bucket must be a bucket of the bonds: another one, one there is none of, and a list are refused", key({ ...full, bucket: "b" }) === "err_value_choice"
    && key({ ...full, bucket: "nope" }) === "err_value_choice" && key({ ...full, bucket: ["o"] }) === "err_value_choice" && key({ ...full, bucket: "o" }) === null);
  ok("a wallet with no bucket of bonds is refused, with a text of its own", key(full, () => wallet([equity("e")], { buckets: { b: { category: "equities", target_pct_in_category: 100 } } })) === "err_bond_needs_bucket");
  ok("a general bond: the day given as today must be one of the calendar", (() => { const e = base(); try { Bonds.addGeneric(e, full, "2026-02-30"); return false; } catch(x) { return x.key === "err_date"; } })());
  ok("a refusal leaves the wallet as it was, whatever else is wrong: a good type with a bad day, units and bucket change nothing, and the first fault named is the first checked",
    key({ ...full, bought: "2099-01-01", units: 0, bucket: "nope", currency: "GBP" }) === "err_value_choice" && key({ ...full, bought: "2099-01-01", units: 0, bucket: "nope" }) === "err_day_future"
    && key({ ...full, units: 0, bucket: "nope" }) === "err_bond_positive" && key({ ...full, units: 1.5, price: -1, bucket: "nope" }) === "err_bond_units_whole"
    && key({ ...full, price: -1, bucket: "nope" }) === "err_value_min" && key({ ...full, maturity: "2020-01-01", bucket: "nope" }) === "err_bond_maturity");
  ok("a general bond: the words of the refusals are in every language", ["en", "pl", "pt"].every(language => [{ ...full, type: "x" }, { ...full, name: "" }, { ...full, currency: "GBP" }, { ...full, units: 0 },
    { ...full, units: 2.5 }, { ...full, price: -1 }, { ...full, maturity: "2020-01-01" }, { ...full, bought: "2099-01-01" }].every(f => {
    const e = base();
    e.settings.language = language;
    try { Bonds.addGeneric(e, f, ON); return false; }
    catch(x) { const text = I18N.t(language, x.key, x.vars); return text !== x.key && text.length > 10 && !/\{/.test(text); }
  })));

  ok("a name which is taken has the next number in brackets after it, and what is added keeps counting: an instrument of any kind holds a name, a Polish bond too", (() => {
    const e = base();
    const names = [1, 2, 3].map(() => Bonds.addGeneric(e, full, ON).name);
    Bonds.add(e, { kind: "EDO", bought: "2023-10-12", units: 1 }, ON);
    const mine = Bonds.addGeneric(e, { ...full, name: "EDO1033" }, ON).name;
    const trimmed = Bonds.addGeneric(e, { ...full, name: "   Gov   " }, ON).name;
    return same(names, ["Gov", "Gov (2)", "Gov (3)"]) && mine === "EDO1033 (2)" && trimmed === "Gov (4)" && e.assets.filter(a => a.name === "Gov").length === 1 && opens(e);
  })());
  ok("a Polish bond whose name is taken by a general one is numbered in its turn", (() => {
    const e = base();
    Bonds.addGeneric(e, { ...full, name: "EDO1033" }, ON);
    return Bonds.add(e, { kind: "EDO", bought: "2023-10-12", units: 1 }, ON).name === "EDO1033 (2)";
  })());
  ok("a general bond: the percentages of the bucket are brought back to 100 when it needs it, and the result says which bucket", (() => {
    const e = wallet([equity("e"), bond("k", { opening_quantity: 1, target_in_bucket: 100, bucket: "o" })]);
    const r = Bonds.addGeneric(e, { ...full, bucket: "o" }, ON);
    return Array.isArray(r.buckets) && opens(e) && JSON.stringify(WalletFile.parse(WalletFile.serialize(e))) === JSON.stringify(e);
  })());

  // the money of such a bond is counted as every bond's is, in its own currency and in the base
  const money = base();
  Bonds.addGeneric(money, full, ON);
  Bonds.addGeneric(money, { ...full, name: "Euro", currency: "EUR", units: 2, price: 500, bought: "2026-06-01", maturity: null }, ON);
  const sums = Bonds.totals(money, ON);
  const usd = sums.find(s => s.currency === "USD"), eur = sums.find(s => s.currency === "EUR");
  ok("a general bond in dollars is among the totals: its value, its cost and its value in the base currency; one in the base currency is counted without a rate", !!usd && !!eur
    && usd.value === 3000 && usd.cost === 3000 && usd.gain === 0 && usd.unknown === 0 && near(usd.value_base, 3000 / 1.1) && eur.value === 1000 && eur.value_base === 1000 && eur.cost === 1000,
  JSON.stringify(sums));
  ok("and the net worth has it: the category of bonds is the two of them in the base currency", near(Valuation.summary(money).categories.bonds, 3000 / 1.1 + 1000));
  const days = Bonds.history(money, "USD", ON);
  ok("its history is there: from the day it was bought to the day asked, at the cost and at the price typed; and that of the base currency from its own day", days.length === 331 && days[0].date === "2026-01-05"
    && days[0].invested === 3000 && days.every(x => x.value === 3000 && x.invested === 3000) && days.at(-1).date === ON
    && Bonds.history(money, "EUR", ON)[0].date === "2026-06-01" && Bonds.history(money, "EUR", ON).every(x => x.value === 1000), `${days.length} ${JSON.stringify(days[0])}`);
  ok("a bond of no kind has no maturity hint of a series, and is counted from nothing: the price saved in the table is read and dated", (() => {
    const e = base();
    const { id: own } = Bonds.addGeneric(e, full, ON);
    Bonds.save(e, [{ id: own, units: 3, paid: 1000, bought: "2026-01-05", maturity: "2031-01-05", price: 1100 }], "2026-12-02");
    const a = e.assets.at(-1);
    return a.price === 1100 && a.price_updated === "2026-12-02" && a.bond_kind === null && a.opening_quantity === 3 && opens(e)
      && Bonds.rows(e, "2026-12-02").at(-1).counted === false && Bonds.rows(e, "2026-12-02").at(-1).value === 3300;
  })());
}

// ---------------------------------------------------------------- what the bonds cost and were worth, day by day
{
  const AT = "2025-01-12";
  /** An EDO of ten units, bought on 2024-01-10 at 100 a unit, with rates of 7 and 5. */
  const edo = (more = {}) => bond("a", { name: "Plain", bond_kind: "EDO", opening_quantity: 10, bought: "2024-01-10", paid: 100, price: 100, bond_rates: [7, 5], ...more });
  const days = Bonds.history(wallet([edo()]), "PLN", AT);
  const on = (list, date) => list.find(x => x.date === date);
  ok("every day from the first the bond is held to the last: 369 days from 2024-01-10 to 2025-01-12, each as { date, invested, value }", days.length === 369 && days[0].date === "2024-01-10"
    && days.at(-1).date === AT && days.every(x => same(Object.keys(x), ["date", "invested", "value"])));
  ok("the days are consecutive: no day is missing, none twice", days.every((x, i) => i === 0 || x.date === Dates.addDays(days[i - 1].date, 1)));
  ok("what was put in is the cost, 1000 each day; the worth is the price of the day from the rates, a unit at 100 on the day of purchase", days.every(x => x.invested === 1000) && days[0].value === 1000);
  ok("by hand: 1034.80 on 2024-07-10 (103.48 a unit, 182 of 366 days of 7), 1070 on 2025-01-10, 1070.10 and 1070.30 the next days (107.01 and 107.03)",
    on(days, "2024-07-10").value === 1034.8 && on(days, "2025-01-10").value === 1070 && on(days, "2025-01-11").value === 1070.1 && on(days, "2025-01-12").value === 1070.3);
  ok("every number is to the grosz", days.every(x => Math.abs(x.value * 100 - Math.round(x.value * 100)) < 1e-6 && Math.abs(x.invested * 100 - Math.round(x.invested * 100)) < 1e-6));
  const table = Bonds.rows(wallet([edo()]), AT)[0], sums = Bonds.totals(wallet([edo()]), AT)[0];
  ok("the last day is what the table shows: its cost and its value", days.at(-1).invested === table.cost && near(days.at(-1).value, table.value) && near(days.at(-1).value, sums.value) && days.at(-1).invested === sums.cost);

  // no rate: the price stored for the day, else the price entered, which is that of the last day
  const stocked = wallet([bond("s", { name: "Plain", opening_quantity: 5, bought: "2024-01-10", paid: 100, price: 120 })]);
  stocked.prices.s = { "2024-03-01": [null, 105], "2024-06-01": [null, 110] };
  const stored = Bonds.history(stocked, "PLN", "2024-07-01");
  ok("with no rate, the price stored for the day is the price of the day: the last one before it, and on the days before the first there is no worth (null), not the first one's; the price entered is the last day's",
    on(stored, "2024-01-10").value === null && on(stored, "2024-02-29").value === null && on(stored, "2024-03-01").value === 525 && on(stored, "2024-05-31").value === 525
    && on(stored, "2024-06-01").value === 550 && on(stored, "2024-06-30").value === 550 && on(stored, "2024-07-01").value === 600 && stored.length === 174);
  ok("with no price stored it is the price entered every day", Bonds.history(wallet([bond("s", { name: "Plain", opening_quantity: 5, bought: "2024-01-10", paid: 100, price: 120 })]), "PLN", "2024-01-12")
    .map(x => x.value).join() === "600,600,600");
  ok("a price stored does not count where the bond is counted from rates", (() => {
    const w = wallet([edo()]);
    w.prices.a = { "2024-03-01": [null, 50] };
    return same(Bonds.history(w, "PLN", AT), days);
  })());
  ok("a bond counted from rates has a worth on every day, whatever day the prices stored begin: it is counted from them", (() => {
    const w = wallet([edo()]);
    w.prices.a = { "2024-03-01": [null, 50] };
    return Bonds.history(w, "PLN", AT).every(x => typeof x.value === "number");
  })());
  ok("the history of the whole category is as that of the bonds of a currency: a bond counted from its rates has a worth on every day, one with prices stored of later days alone has none before them",
    (() => {
      const w = wallet([edo()]);
      w.prices.a = { "2024-03-01": [null, 50] };
      const counted = WalletHistory.portfolio(w, "bonds", AT);
      const v = wallet([bond("s", { name: "Plain", opening_quantity: 5, bought: "2024-01-10", paid: 100, price: 120 })]);
      v.prices.s = { "2024-03-01": [null, 105] };
      const plain = WalletHistory.portfolio(v, "bonds", "2024-07-01");
      // in euros at 4.5 zlotys to the euro: 5 units cost 500 zlotys (111.11), are worth 525 on the day of the first price stored (116.67) and 600 at the price entered on the last (133.33)
      return counted.length > 1 && counted.every(x => typeof x.value === "number") && plain[0].value === null && plain[0].invested === 111.11
        && plain.find(x => x.date === "2024-03-01").value === 116.67 && plain.at(-1).value === 133.33;
    })());
  ok("the days before the first price stored of a bond held with no rates have no worth, the cost being there: 5 units at 100 are 500 from the 10th of January, the worth null until the 29th of February, the last day has the price entered",
    on(stored, "2024-01-10").invested === 500 && on(stored, "2024-02-29").invested === 500 && on(stored, "2024-02-29").value === null
    && stored.filter(x => x.value === null).length === 51 && stored.at(-1).value === 600 && stored.at(-1).value !== null);
  ok("the last day has a worth though every price stored is of a later day: the price entered, 5 units at 120; the days before it have none", (() => {
    const early = Bonds.history(stocked, "PLN", "2024-02-15");
    return early.length === 37 && early.at(-1).date === "2024-02-15" && early.at(-1).value === 600 && early.slice(0, -1).every(x => x.value === null);
  })());
  ok("a bond sold out before the first price stored has a worth of 0 from its sale: null while it is held, and 0 after", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 0, bought: "2024-01-10", paid: 100, price: 100 })], { transactions: [move("s", "buy", 4, 100, "2024-01-10"), move("s", "sell", 4, 110, "2024-02-01")] });
    w.prices.s = { "2024-03-01": [null, 105] };
    const h = Bonds.history(w, "PLN", "2024-03-02");
    return on(h, "2024-01-31").invested === 400 && on(h, "2024-01-31").value === null && on(h, "2024-02-01").value === 0 && on(h, "2024-03-01").value === 0 && on(h, "2024-03-02").value === 0;
  })());
  ok("a bond with no price stored does not make a day null, and one with a price stored makes the days before it null: the sum of the worth is not known on them", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 5, bought: "2024-01-10", paid: 100, price: 120 }), bond("n", { name: "Plain", opening_quantity: 2, bought: "2024-01-10", paid: 50, price: 60 })]);
    w.prices.s = { "2024-03-01": [null, 105] };
    const h = Bonds.history(w, "PLN", "2024-03-02");
    // 5 * 105 + 2 * 60 = 645 on the first day with a price stored; on the last day the prices entered, 600 + 120
    return on(h, "2024-02-29").value === null && on(h, "2024-02-29").invested === 600 && on(h, "2024-03-01").value === 645 && on(h, "2024-03-02").value === 720;
  })());
  ok("the price stored of an instrument is read by its id, not by the one the bonds before it have", (() => {
    const w = wallet([bond("a", { name: "Plain", opening_quantity: 1, bought: "2024-01-10", paid: 100, price: 100 }), bond("b", { name: "Plain", opening_quantity: 1, bought: "2024-01-10", paid: 100, price: 100 })]);
    w.prices.b = { "2024-01-10": [null, 130], "2024-01-12": [null, 140] };
    // the first stored price is the one of the 10th, the second of the 12th, the last day is the price entered: 100 + 130, 100 + 130, 100 + 100
    return Bonds.history(w, "PLN", "2024-01-12").map(x => x.value).join() === "230,230,200";
  })());

  // which bonds are counted, and from which day
  const two = wallet([edo(), bond("b", { name: "Plain", opening_quantity: 2, bought: "2024-02-01", paid: 50, price: 60 })]);
  const both = Bonds.history(two, "PLN", "2024-02-02");
  ok("a bond is counted from the day it is held: the cost and the worth of the second come in on its day of purchase", on(both, "2024-01-31").invested === 1000 && on(both, "2024-02-01").invested === 1100
    && on(both, "2024-02-01").value === on(Bonds.history(wallet([edo()]), "PLN", "2024-02-02"), "2024-02-01").value + 120 && both.length === 24);
  ok("a bond whose cost is not known on a day is not counted that day: with no price paid it is out of the cost and out of the worth", (() => {
    const w = wallet([edo(), bond("c", { name: "Plain", opening_quantity: 3, bought: "2024-01-10", price: 50 })]);
    return same(Bonds.history(w, "PLN", "2024-01-12"), Bonds.history(wallet([edo()]), "PLN", "2024-01-12"));
  })());
  ok("a bond sold out is counted for the days it was held, and not after: 4 units bought on 2024-01-10 and sold on 2024-03-01", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 0, bought: "2024-01-10", paid: 100, price: 100 })], { transactions: [move("s", "buy", 4, 100, "2024-01-10"), move("s", "sell", 4, 110, "2024-03-01")] });
    const h = Bonds.history(w, "PLN", "2024-03-02");
    return on(h, "2024-02-29").invested === 400 && on(h, "2024-02-29").value === 400 && on(h, "2024-03-01").invested === 0 && on(h, "2024-03-01").value === 0 && on(h, "2024-03-02").value === 0 && h.length === 53;
  })());
  ok("a transaction counts on its day: a purchase of 2 units on 2024-02-10 at 120 adds 240 to the cost that day", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 5, bought: "2024-01-10", paid: 100, price: 100 })], { transactions: [move("s", "buy", 2, 120, "2024-02-10")] });
    const h = Bonds.history(w, "PLN", "2024-02-11");
    return on(h, "2024-02-09").invested === 500 && on(h, "2024-02-10").invested === 740 && on(h, "2024-02-10").value === 700;
  })());
  ok("a transaction after the last day is not counted: the table counts it, the history ends before it", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 5, bought: "2024-01-10", paid: 100, price: 100 })], { transactions: [move("s", "buy", 2, 120, "2999-01-01")] });
    return Bonds.history(w, "PLN", "2024-01-12").at(-1).invested === 500 && Bonds.rows(w)[0].cost === 740;
  })());
  ok("with no day of purchase the first day is that of the first purchase among the transactions", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 0, price: 100 })], { transactions: [move("s", "buy", 2, 100, "2024-05-01"), move("s", "buy", 1, 100, "2024-04-01")] });
    const h = Bonds.history(w, "PLN", "2024-05-02");
    return h[0].date === "2024-04-01" && h[0].invested === 100 && h.length === 32 && h.at(-1).invested === 300;
  })());
  ok("the first purchase is a purchase: a sale before it, of units the bond held from the start, does not begin the history", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 5, paid: 100, price: 100 })], { transactions: [move("s", "sell", 1, 100, "2024-03-01"), move("s", "buy", 2, 100, "2024-05-01")] });
    return Bonds.history(w, "PLN", "2024-05-02")[0].date === "2024-05-01";
  })());
  ok("a day of purchase after an earlier transaction moves the first day back to the transaction: the bond is held from it", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 1, bought: "2024-06-01", paid: 100, price: 100 })], { transactions: [move("s", "buy", 1, 100, "2024-05-30")] });
    return Bonds.history(w, "PLN", "2024-06-02")[0].date === "2024-05-30";
  })());
  ok("a currency has its own: the bonds in another currency are not in it, and its own history is in its own currency", (() => {
    const w = wallet([edo(), bond("u", { name: "Plain", currency: "USD", opening_quantity: 2, bought: "2024-01-10", paid: 20, price: 22 })]);
    const usd = Bonds.history(w, "USD", "2024-01-12");
    return same(Bonds.history(w, "PLN", AT), days) && usd.map(x => [x.invested, x.value]).join(";") === "40,44;40,44;40,44";
  })());
  ok("a currency with no bond, and the bonds of one with no day known, have no history", !Bonds.history(wallet([edo()]), "EUR", AT).length && !Bonds.history(wallet([]), "PLN", AT).length
    && !Bonds.history(wallet([bond("n", { name: "Plain", opening_quantity: 2, paid: 100, price: 100 })]), "PLN", AT).length
    && !Bonds.history(wallet([equity("e", { currency: "PLN", bought: "2024-01-10", paid: 3 })]), "PLN", AT).length);
  ok("nothing before the first day, and nothing for a last day which is before it", !Bonds.history(wallet([edo()]), "PLN", "2024-01-09").length && Bonds.history(wallet([edo()]), "PLN", "2024-01-10").length === 1);
  ok("without a last day it ends today", Bonds.history(wallet([edo()]), "PLN").at(-1).date === Dates.today() && Bonds.history(wallet([edo()]), "PLN", Dates.today()).length === Bonds.history(wallet([edo()]), "PLN").length);
  ok("a last day which is no day of the calendar is refused", (() => { try { Bonds.history(wallet([edo()]), "PLN", "2025-02-30"); return false; } catch { return true; } })());
  ok("after the redemption the value stays what it was on that day, and the cost too", (() => {
    const h = Bonds.history(wallet([edo({ bond_kind: "OTS", bond_rates: [3] })]), "PLN", "2024-05-01");
    return on(h, "2024-04-10").value === 1000 && on(h, "2024-05-01").value === 1000 && on(h, "2024-02-24").value === 1003.7 && h.every(x => x.invested === 1000);
  })());

  // the last day is the table, on many wallets and many days
  let seed = 7;
  const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = (n) => Math.floor(random() * n);
  const kinds = Object.keys(Series.KINDS);
  const wrong = [];
  let compared = 0;
  for(let i = 0; i < 400; i++) {
    const last = Dates.addDays("2024-01-01", pick(1400));
    const assets = Array.from({ length: 1 + pick(4) }, (_, k) => {
      const kind = kinds[pick(8)];
      return bond(`r${k}`, { name: pick(4) ? "Plain" : `${kind}0130`, currency: pick(6) ? "PLN" : "USD", bond_kind: pick(3) ? kind : null, opening_quantity: pick(3) ? 1 + pick(9) : 0,
        bought: pick(5) ? Dates.addDays(last, -pick(1500)) : null, paid: pick(5) ? 50 + pick(80) : null, price: 50 + pick(80),
        bond_rates: Array.from({ length: pick(4) ? pick(7) : 0 }, () => pick(120) / 10) });
    });
    const moves = assets.flatMap(a => pick(3) ? [] : [move(a.id, pick(2) ? "buy" : "sell", 1 + pick(3), 50 + pick(80), Dates.addDays(last, -pick(300)))]);
    const w = wallet(assets, { transactions: moves });
    // a day of purchase which the name tells and which is after the last day is a bond not bought yet: the table counts it, the history does not
    if(w.assets.some(a => (Series.known(a).bought ?? "") > last)) continue;
    for(const currency of ["PLN", "USD"]) {
      const h = Bonds.history(w, currency, last);
      if(!h.length) continue;
      const sum = Bonds.totals(w, last).find(s => s.currency === currency);
      const known = Bonds.rows(w, last).filter(r => r.currency === currency && r.cost !== null);
      const cost = known.reduce((s, r) => s + r.cost, 0), value = known.reduce((s, r) => s + r.value, 0);
      if(!sum) continue;
      compared += 1;
      if(Math.abs(h.at(-1).invested - cost) > 0.006 || Math.abs(h.at(-1).value - value) > 0.006 * Math.max(1, known.length) || h.at(-1).date !== last) wrong.push(`${i} ${currency} ${last}: ${JSON.stringify(h.at(-1))} against ${cost} ${value}`);
    }
  }
  ok(`on ${compared} random currencies of wallets and days: the last day of the history is the table's cost and worth of the bonds whose cost is known`, !wrong.length && compared > 150, wrong.slice(0, 4).join("; ") || String(compared));
}

// ---------------------------------------------------------------- a bond counted from rates and the hints
{
  const ON = "2026-11-25";
  /** A bond of EDO, in the file with its price entered on 2024-01-01 (old), named so that it can be found among the texts of the hints. */
  const old = (more = {}) => wallet([bond("a", { name: "Ancient bond", bond_kind: "EDO", opening_quantity: 10, bought: "2024-01-10", paid: 100, price: 100, price_updated: "2024-01-01", ...more })]);
  const named = (d) => Advice.recommendations(d, ON).filter(h => /prices?/i.test(h.title)).map(h => h.text).join(" | ");
  ok("a bond whose price entered is old is named among the old prices", /Ancient bond/.test(named(old())), named(old()));
  ok("one counted from its rates is not: it has no price which gets old", !/Ancient bond/.test(named(old({ bond_rates: [7, 5] }))), named(old({ bond_rates: [7, 5] })));
  ok("before its day of purchase a bond with rates is counted too (a price of 100), and not named", !/Ancient bond/.test(named(old({ bond_rates: [7], bought: "2030-01-01" }))));
  ok("a bond with rates but no kind or no day is not counted, and so is named", /Ancient bond/.test(named(old({ bond_rates: [7], bond_kind: null })))
    && /Ancient bond/.test(named(old({ bond_rates: [7], bought: null }))));
  ok("the hints are of the day asked: the worth of a bond counted from rates moves its category's share with the day", (() => {
    const w = wallet([bond("a", { name: "Plain", bond_kind: "EDO", opening_quantity: 10, bought: "2024-01-10", paid: 100, price: 100, bond_rates: [20, 20, 20] }), equity("e", { price: 100, opening_quantity: 10 })]);
    // the hints about the category of the bonds against its target: their numbers are of the value of the day
    const about = (on) => Advice.recommendations(w, on).filter(h => h.title.startsWith("Bonds")).map(h => h.title).join();
    return about("2024-01-10") !== about("2027-01-10") && about("2027-01-10").length > 0;
  })());
}

// ---------------------------------------------------------------- the hint of a maturity within a year
{
  const hints = (d) => Advice.recommendations(d, "2026-11-25").filter(h => h.level === "warn" && /matures/.test(h.title)).map(h => h.title);
  const wallet1 = (name, more = {}) => wallet([bond("x", { name, opening_quantity: 1, ...more })]);
  ok("a bond of a series other than EDO due within a year is announced", same(hints(wallet1("COI0127")), ["COI0127 matures 01.2027"])
    && same(hints(wallet1("ROR1226")), ["ROR1226 matures 12.2026"]) && same(hints(wallet1("TOS0627")), ["TOS0627 matures 06.2027"]));
  ok("one due later is not", !hints(wallet1("COI0129")).length && !hints(wallet1("EDO0134")).length);
  ok("a series in the ticker does as well", same(hints(wallet1("Treasury bond", { ticker: "OTS0127" })), ["Treasury bond matures 01.2027"]));
  ok("a series inside a word is no series", !hints(wallet1("XEDO0127")).length && !hints(wallet1("COI01270")).length);
  ok("the maturity the file holds is before the name's", same(hints(wallet1("EDO0134", { maturity: "2027-03-01" })), ["EDO0134 matures 03.2027"]));
  const other = (category, bucket) => wallet([{ ...equity("q", { name: "COI0127" }), category, bucket }],
    { categories: { equities: { target_pct: 60, buy: true }, bonds: { target_pct: 20, buy: false }, metals: { target_pct: 20, buy: false } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" }, m: { category: "metals" } } });
  ok("only a bond is announced: an instrument of another category with a series in its name is not",
    !hints(other("equities", "b")).length && !hints(other("metals", "m")).length && same(hints(other("bonds", "o")), ["COI0127 matures 01.2027"]),
    JSON.stringify([hints(other("equities", "b")), hints(other("metals", "m")), hints(other("bonds", "o"))]));
}
// ---------------------------------------------------------------- the name and the bucket of a bond in the table, and what was paid
{
  const base = () => wallet([bond("a", { name: "EDO0134", opening_quantity: 10, price: 100, target_in_bucket: 60, paid_currency: "PLN" }), bond("b", { name: "Plain", opening_quantity: 5, price: 90, target_in_bucket: 40 }),
    bond("c", { name: "In the other", bucket: "p", opening_quantity: 2, price: 50, target_in_bucket: 70 }), bond("d", { name: "Last", bucket: "p", opening_quantity: 1, price: 10, target_in_bucket: 30 }), equity("e")],
  { buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds", target_pct_in_category: 50 }, p: { category: "bonds", target_pct_in_category: 50 }, q: { category: "metals" } },
    categories: { equities: { target_pct: 50, buy: true }, bonds: { target_pct: 30, buy: false }, metals: { target_pct: 20, buy: false } },
    transactions: [move("a", "buy", 1, 100, "2025-01-05")] });
  const full = (id, more = {}) => ({ id, units: 1, paid: 100, bought: "2024-01-01", maturity: "2034-01-01", price: 77, ...more });
  const key = (fn) => {
    const d = base();
    const before = JSON.stringify(d);
    try { fn(d); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) return `not a rule: ${e.message}`;
      return JSON.stringify(d) === before ? e.key : "data changed";
    }
    return null;
  };
  const ON = "2026-12-01";
  const saved = (rows) => { const d = base(); const result = Bonds.save(d, rows, ON); return { d, result, a: (id) => d.assets.find(x => x.id === id) }; };

  ok("the name of a row is saved trimmed", saved([full("b", { name: "  Renamed  " })]).a("b").name === "Renamed" && saved([full("b", { name: "Renamed" })]).a("b").name === "Renamed");
  ok("a row without a name leaves the name as it is, and a name which is what it was changes nothing, spaces round it or not", saved([full("b")]).a("b").name === "Plain"
    && saved([full("b", { name: "Plain" })]).a("b").name === "Plain" && saved([full("b", { name: undefined })]).a("b").name === "Plain");
  ok("an empty name, one of spaces, and one which is no text are refused, with the text of the instruments' table: a warning", ["", "   ", null, 5, {}, ["x"]].every(name => key(d => Bonds.save(d, [full("b", { name })], ON)) === "warn_name_required"));
  ok("a name which the file holds as a number stays when the row says it", (() => { const d = base(); d.assets.find(a => a.id === "b").name = 5; Bonds.save(d, [full("b", { name: 5 })], ON); return d.assets.find(a => a.id === "b").name === 5; })());
  ok("a bond is moved to another bucket of the bonds: it starts there at 0, and the buckets are brought back to 100; the result names the buckets", (() => {
    const e = saved([full("b", { bucket: "p" })]);
    return e.a("b").bucket === "p" && e.a("b").target_in_bucket === 0 && e.a("a").target_in_bucket === 100 && e.a("b").category === "bonds" && same(e.result.buckets, ["o"]);
  })(), JSON.stringify(saved([full("b", { bucket: "p" })]).result));
  ok("a row without a bucket leaves it, and one which says the bucket the bond is in moves nothing", saved([full("b")]).a("b").bucket === "o" && saved([full("b", { bucket: "o" })]).a("b").target_in_bucket === 40
    && same(saved([full("b", { bucket: "o" })]).result, { buckets: [] }));
  ok("a bucket there is none of is refused as the instruments' table refuses it, one of another category too, with a text of its own", key(d => Bonds.save(d, [full("b", { bucket: "nope" })], ON)) === "warn_bucket_required"
    && key(d => Bonds.save(d, [full("b", { bucket: "q" })], ON)) === "err_value_choice" && key(d => Bonds.save(d, [full("b", { bucket: "b" })], ON)) === "err_value_choice"
    && key(d => Bonds.save(d, [full("b", { bucket: "" })], ON)) === "warn_bucket_required" && key(d => Bonds.save(d, [full("b", { bucket: null })], ON)) === "warn_bucket_required"
    && key(d => Bonds.save(d, [full("b", { bucket: ["p"] })], ON)) === "warn_bucket_required");
  ok("a bond which stands in a bucket of another category, which a file may hold, stays there when the row says so, and may be moved out", (() => {
    const d = base();
    d.assets.find(a => a.id === "b").bucket = "q";
    Bonds.save(d, [full("b", { bucket: "q" })], ON);
    const stays = d.assets.find(a => a.id === "b").bucket === "q";
    Bonds.save(d, [full("b", { bucket: "p" })], ON);
    return stays && d.assets.find(a => a.id === "b").bucket === "p";
  })());
  ok("a refusal of one row keeps every other from being saved: a name and a move before a bad bucket", key(d => Bonds.save(d, [full("a", { name: "X", bucket: "p" }), full("b", { bucket: "nope" })], ON)) === "warn_bucket_required"
    && key(d => Bonds.save(d, [full("a", { name: "X", bucket: "p" }), full("b", { name: " " })], ON)) === "warn_name_required"
    && key(d => Bonds.save(d, [full("a", { name: "X", bucket: "p" }), full("b", { price: "abc" })], ON)) === "err_value_number");
  ok("a deletion and a move in one save: the result names every bucket which was brought back to 100", (() => {
    const e = saved([{ id: "c", delete: true }, full("b", { bucket: "p" })]);
    return !e.d.assets.some(a => a.id === "c") && e.a("b").bucket === "p" && e.a("d").target_in_bucket === 100 && e.a("a").target_in_bucket === 100
      && same(e.result.buckets.sort(), ["o", "p"]) && !WalletFile.check(e.d).length;
  })());
  ok("the name and the bucket of a bond which is deleted are not read", saved([{ id: "b", delete: true, name: "", bucket: "nope" }]).d.assets.every(a => a.id !== "b"));
  ok("what is saved opens and is read back as it is", (() => { const e = saved([full("a", { name: " A ", bucket: "p" }), full("b", { name: "B" })]); return !WalletFile.check(e.d).length && JSON.stringify(WalletFile.parse(WalletFile.serialize(e.d))) === JSON.stringify(e.d); })());
  ok("a table saved as the rows show it changes nothing, with the name and the bucket as they stand", (() => {
    const d = base();
    const before = JSON.stringify(d);
    const bucket = Object.fromEntries(d.assets.map(a => [a.id, a.bucket]));
    const r = Bonds.save(d, Bonds.rows(d).map(x => ({ ...x, bucket: bucket[x.id], delete: false })), ON);
    return same(r, { buckets: [] }) && Object.keys(JSON.parse(before).assets[0]).every(k => k in d.assets[0]) && d.assets.every(a => a.name === JSON.parse(before).assets.find(x => x.id === a.id).name);
  })());
  ok("a bond is no longer bought in another currency than its own: saving the table makes the currency of the purchase none", saved([full("a")]).a("a").paid_currency === null && saved([full("b")]).a("b").paid_currency === null
    && base().assets.find(a => a.id === "a").paid_currency === "PLN");
  ok("a bond added is made with none, and a new bond counts its price paid in its own currency", (() => { const d = base(); Bonds.add(d, { kind: "EDO", bought: "2024-01-10", units: 2 }, ON); return d.assets.at(-1).paid_currency === null; })());
}

// ---------------------------------------------------------------- what the checks of tranche 24 did not hold
{
  const ON = "2026-12-01";
  const edo = (rates, more = {}) => bond("e", { name: "Plain", bond_kind: "EDO", opening_quantity: 10, bought: "2024-01-10", paid: 100, price: 90, bond_rates: rates, ...more });
  ok("what a period gave is the difference of the rounded values, not the rounded difference: EDO with 7.014 and 8, at the end of the second year the value is 115.58 (115.57512), the second period gave 8.57 (115.58 less 107.01), not 8.56",
    (() => {
      const [p1, p2] = Series.periods({ category: "bonds", currency: "PLN", bond_kind: "EDO", bought: "2024-01-10", bond_rates: [7.014, 8] }, "2026-01-10");
      return p1.interest === 7.01 && p1.price === 107.01 && p2.interest === 8.57 && p2.price === 115.58;
    })());
  ok("the same for the units held: 10 units gave 85.70 in the second period, not 85.60", (() => {
    const r = Bonds.rows(wallet([edo([7.014, 8])]), "2026-01-10")[0];
    return near(r.periods[1].earned, 85.7) && near(r.periods[1].value, 1155.8);
  })());
  ok("the rates of a row are all the file holds, those of periods which have not begun too: three rates, one period begun", (() => {
    const r = Bonds.rows(wallet([edo([7, 5, 4])]), "2024-06-01")[0];
    return same(r.rates, [7, 5, 4]) && r.periods.length === 1 && same(r.missing, []);
  })());
  ok("and a rate typed as text is a number in it", same(Bonds.rows(wallet([edo(["7", "5.5"])]), "2025-06-01")[0].rates, [7, 5.5]));
  ok("the opening quantity of a bond enters the history on the day of its first transaction where that is earlier than the day it was bought: its cost and its worth are there that day, with the purchase",
    (() => {
      const w = wallet([bond("s", { name: "Plain", opening_quantity: 1, bought: "2024-06-01", paid: 100, price: 100 })], { transactions: [move("s", "buy", 1, 100, "2024-05-30")] });
      const h = Bonds.history(w, "PLN", "2024-06-02");
      const at = (day) => h.find(x => x.date === day);
      return same([at("2024-05-30").invested, at("2024-05-30").value, at("2024-05-31").invested, at("2024-06-01").invested], [200, 200, 200, 200]) && h[0].date === "2024-05-30";
    })());
  ok("a bond bought before its first transaction is held from the day it was bought alone", (() => {
    const w = wallet([bond("s", { name: "Plain", opening_quantity: 1, bought: "2024-05-01", paid: 100, price: 100 })], { transactions: [move("s", "buy", 1, 100, "2024-05-30")] });
    const h = Bonds.history(w, "PLN", "2024-06-02");
    return h[0].date === "2024-05-01" && h.find(x => x.date === "2024-05-29").invested === 100 && h.find(x => x.date === "2024-05-30").invested === 200;
  })());
}

// ---------------------------------------------------------------- bonds in a wallet counted in zloty
{
  // by hand, with 1 EUR = 4.5 PLN = 1.1 USD: a bond in zloty is worth no more and no less in the base currency, one in dollars 120 USD are 120 / 1.1 * 4.5 PLN
  // and one in euros 100 EUR are 450 PLN; the wallet in euros is as before
  const own = (base) => wallet([bond("a", { opening_quantity: 10, paid: 100, price: 110 }), bond("c", { currency: "USD", opening_quantity: 2, paid: 50, price: 60 }),
    bond("e", { currency: "EUR", opening_quantity: 1, price: 100 })], { settings: { emergency_target: 0, base_currency: base, fx: { USD: 1.1, PLN: 4.5 } } });
  const zloty = own("PLN");
  ok("a bond in zloty is worth its value in the base currency to the last digit: 1100, and its sum is the one of the currency", row(zloty, "a").value_base === 1100
    && Bonds.totals(zloty).find(s => s.currency === "PLN").value_base === 1100 && opens(zloty));
  ok("one in dollars is worth what the rate makes of it, 240 / 1.1 * 4.5 = 981.82 PLN, one in euros 450", near(row(zloty, "c").value_base, 120 / 1.1 * 4.5)
    && near(row(zloty, "e").value_base, 450) && near(Bonds.totals(zloty).find(s => s.currency === "USD").value_base, 120 / 1.1 * 4.5));
  ok("the category of bonds is the sum of them in zloty, 1100 + 981.82 + 450, and the net worth has it", near(Valuation.summary(zloty).categories.bonds, 1100 + 120 / 1.1 * 4.5 + 450)
    && near(Valuation.summary(zloty).net_worth, 1100 + 120 / 1.1 * 4.5 + 450));
  ok("cost and gain are in the bond's own currency, as in a wallet in euros: they do not move with the base currency", ["EUR", "USD", "PLN"].every(base => {
    const d = own(base), a = row(d, "a"), c = row(d, "c");
    return a.cost === 1000 && a.gain === 100 && a.value === 1100 && c.cost === 100 && c.gain === 20 && c.value === 120;
  }));
  ok("the euro as the base is the wallet as it was: 1100 PLN are 244.44 EUR", near(row(own("EUR"), "a").value_base, 1100 / 4.5) && near(row(own("EUR"), "e").value_base, 100));
}

done();
