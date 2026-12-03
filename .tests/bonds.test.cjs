// .tests/bonds.test.cjs
//
// Bonds in their own currency: the series a name tells (its eight kinds, where it is looked
// for and where it is not), what is known of a bond (the file first, the name where the
// file holds none), what the bonds held cost (the opening quantity, purchases, sales, adjustments),
// the rows and the sums by currency, the save of the table, what the bonds earned year by year
// and its save, and the hint of a maturity within a year for any series.
// Run: tonka test fortress_wallet   (or: node .tests/bonds.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");

const { Advice, Bonds, Dates, I18N, Instruments, Rules, Valuation, WalletFile } = loadCore();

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
  ok("the price paid comes from the name for an instrument in zlotys only, the days for any", row(euro, "e").paid === null
    && row(euro, "e").maturity === "2034-01-01" && row(euro, "e").bought === "2024-01-01" && row(euro, "e").named.join() === "maturity,bought"
    && row(euro, "u").paid === null && row(euro, "u").bought === "2025-06-01", JSON.stringify([row(euro, "e"), row(euro, "u")]));
  const none = wallet([bond("n", { opening_quantity: 1 })]);
  ok("a name without a series tells nothing", row(none, "n").maturity === null && row(none, "n").bought === null
    && row(none, "n").paid === null && row(none, "n").named.length === 0);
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
    && a.price === 110 && a.cost === 1000 && a.value === 1100 && a.gain === 100 && near(a.value_eur, 1100 / 4.5) && a.paid === 100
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
    && near(pln.value_eur, (1100 + 450 + 100) / 4.5) && usd.value === 120 && usd.cost === 100 && usd.gain === 20 && usd.unknown === 0
    && near(usd.value_eur, 120 / 1.1), JSON.stringify(sums));
  ok("cost and gain never meet the rates: the euro value is the one thing which does", near(Valuation.summary(d).categories.bonds,
    sums.reduce((x, s) => x + s.value_eur, 0)));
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
  Bonds.save(d, [{ id: "a", units: "12.5", paid: "99", bought: "2024-01-01", maturity: "2034-01-01", price: 120 },
    { id: "t", units: 999, paid: 90, bought: null, maturity: null, price: 100 }], "2026-12-01");
  const a = d.assets.find(x => x.id === "a"), t = d.assets.find(x => x.id === "t"), b = d.assets.find(x => x.id === "b");
  ok("the units, price paid, days and price of a bond are saved, as numbers", a.opening_quantity === 12.5 && a.paid === 99 && a.price === 120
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

// ---------------------------------------------------------------- what the bonds earned
{
  const ON = "2026-12-01";
  const book = (assets, more = {}) => wallet(assets, more);
  const one = (d, currency = "PLN") => Bonds.years(d, ON).find(y => y.currency === currency);
  const years = (y) => y.rows.map(r => `${r.year}:${r.earned}`).join(" ");

  const named = book([bond("a", { name: "EDO0134", opening_quantity: 10, price: 110 })]);
  const y = one(named);
  ok("the first year is that of the purchase the name tells, the years then run to this one", y.first === 2024
    && years(y) === "2024:null 2025:null 2026:null" && y.missing.join() === "2024,2025", years(y));
  const filed = book([bond("a", { name: "EDO0134", bought: "2022-06-30", paid: 100, opening_quantity: 10 })]);
  ok("or that of the day the file says", one(filed).first === 2022 && one(filed).missing.join() === "2022,2023,2024,2025");
  const moved = book([bond("a", { name: "Plain", opening_quantity: 0 })], { transactions: [move("a", "buy", 5, 100, "2023-05-05"), move("a", "buy", 5, 100, "2021-02-02"),
    move("a", "sell", 1, 100, "2020-01-01")] });
  ok("or that of its first purchase among the transactions, where there is neither", one(moved).first === 2021
    && one(moved).missing.join() === "2021,2022,2023,2024,2025");
  const both = book([bond("a", { name: "Plain", opening_quantity: 1, bought: "2025-03-03" })], { transactions: [move("a", "buy", 5, 100, "2020-01-01")] });
  ok("a day of purchase comes before the transactions", one(both).first === 2025);
  const no = book([bond("a", { name: "Plain", opening_quantity: 1 })]);
  ok("with no year known there is none, and this year alone is listed", one(no).first === null && years(one(no)) === "2026:null"
    && !one(no).missing.length);
  const early = book([bond("a", { name: "EDO0134", opening_quantity: 1 }), bond("b", { name: "OTS0830", opening_quantity: 1 })]);
  ok("of several bonds the earliest year counts", one(early).first === 2024);
  ok("a purchase this year has no year of its own over", one(book([bond("a", { bought: "2026-02-02", opening_quantity: 1, paid: 1 })])).missing.length === 0
    && years(one(book([bond("a", { bought: "2026-02-02", opening_quantity: 1, paid: 1 })]))) === "2026:null");

  const entered = book([bond("a", { name: "EDO0134", opening_quantity: 10, price: 110 })],
    { bond_years: { PLN: { 2024: 0, 2026: 12.5, 2019: 3 }, EUR: { 2025: 7 } } });
  const e = one(entered);
  ok("the years of an entry are listed too, an entry of 0 is an entry, and this year is no missing one", years(e) === "2019:3 2024:0 2025:null 2026:12.5"
    && e.missing.join() === "2025", years(e));
  ok("the entries add up, and the gain of the prices is that of the bonds", near(e.entered, 15.5) && near(e.gain, 1100 - 1000)
    && near(e.unentered, 100 - 15.5) && e.unknown === 0, JSON.stringify(e));
  const eur = one(entered, "EUR");
  ok("a currency with an entry and no bond is listed, with no gain", eur && eur.first === null && years(eur) === "2025:7 2026:null"
    && eur.entered === 7 && eur.gain === 0 && eur.unentered === -7 && eur.unknown === 0 && eur.missing.length === 0, JSON.stringify(eur));
  ok("currencies come in the order of the bonds, then of the entries", Bonds.years(entered, ON).map(x => x.currency).join() === "PLN,EUR");
  // the entries are written in another order than the bonds are met in: the currencies of the bonds held go first
  const crossed = book([bond("a", { currency: "USD", opening_quantity: 1 }), bond("b", { opening_quantity: 1 })],
    { bond_years: { EUR: { 2025: 1 }, PLN: { 2025: 2 }, CHF: { 2025: 3 } } });
  ok("the currencies of the bonds held come first, whatever the order of the entries, then those of entries alone",
    Bonds.years(crossed, ON).map(x => x.currency).join() === "USD,PLN,EUR,CHF", Bonds.years(crossed, ON).map(x => x.currency).join());
  const dim = book([bond("a", { name: "EDO0134", currency: "EUR", opening_quantity: 10, price: 110 }), bond("b", { opening_quantity: 2, price: 100, paid: 50 }), bond("c", { opening_quantity: 4, price: 100 })]);
  ok("bonds with a cost not known are counted, and out of the gain", one(dim, "PLN").unknown === 1 && one(dim, "PLN").gain === 100
    && one(dim, "EUR").unknown === 1 && one(dim, "EUR").gain === 0);
  ok("a bond sold out holds no currency", !Bonds.years(book([bond("s", { opening_quantity: 0, bought: "2020-01-01" })],
    { transactions: [move("s", "buy", 2, 1, "2020-01-01"), move("s", "sell", 2, 1, "2020-02-01")] }), ON).length);
  ok("which year is this one is said by the day given", Bonds.years(named, "2028-01-01").find(x => x.currency === "PLN").rows.at(-1).year === 2028
    && Bonds.years(named, "2025-06-01").find(x => x.currency === "PLN").missing.join() === "2024");

  // -------------------------------------------------------------- saving them
  const key = (fn, start = () => entered) => {
    const d = start();
    const before = JSON.stringify(d);
    try { fn(d); }
    catch(x) {
      if(!(x instanceof Rules.RuleError)) return `not a rule: ${x.message}`;
      return JSON.stringify(d) === before ? x.key : "data changed";
    }
    return null;
  };
  const d = book([bond("a", { name: "EDO0134", opening_quantity: 10 })], { bond_years: { PLN: { 2024: 1, 2025: 2 }, EUR: { 2025: 7 } } });
  Bonds.saveYears(d, "PLN", [{ year: 2026, earned: "5.5" }, { year: "2024", earned: -2 }, { year: 2025, earned: "" }], ON);
  ok("a year is written, one is changed, an empty one takes the entry away, as numbers", same(d.bond_years.PLN, { 2024: -2, 2026: 5.5 }),
    JSON.stringify(d.bond_years));
  ok("the other currency stays", same(d.bond_years.EUR, { 2025: 7 }) && opens(d));
  Bonds.saveYears(d, "EUR", [{ year: 2025, earned: null }], ON);
  ok("a currency left with no entry is gone", !("EUR" in d.bond_years) && Object.keys(d.bond_years).join() === "PLN");
  Bonds.saveYears(d, "USD", [{ year: 1990, earned: 0 }], ON);
  ok("a year of 1990 is taken, and 0 is an entry; a currency is added", same(d.bond_years.USD, { 1990: 0 }) && Object.keys(d.bond_years).join() === "PLN,USD");
  ok("what is written opens and is read back as it is", opens(d) && JSON.stringify(WalletFile.parse(WalletFile.serialize(d)).bond_years)
    === JSON.stringify(d.bond_years));
  Bonds.saveYears(d, "PLN", [], ON);
  ok("no rows change nothing", same(d.bond_years.PLN, { 2024: -2, 2026: 5.5 }));
  const prices = JSON.stringify(Valuation.summary(d).net_worth) + JSON.stringify(d.assets);
  Bonds.saveYears(d, "PLN", [{ year: 2025, earned: 1e6 }], ON);
  ok("an entry changes neither prices nor the wallet's worth", JSON.stringify(Valuation.summary(d).net_worth) + JSON.stringify(d.assets) === prices);

  ok("a currency the wallet has no rate for is refused", key(d => Bonds.saveYears(d, "CHF", [{ year: 2025, earned: 1 }], ON)) === "err_value_choice"
    && key(d => Bonds.saveYears(d, "pln", [], ON)) === "err_value_choice" && key(d => Bonds.saveYears(d, undefined, [], ON)) === "err_value_choice");
  ok("EUR, which has none, is the wallet's currency", key(d => Bonds.saveYears(d, "EUR", [{ year: 2025, earned: 1 }], ON)) === null);
  ok("a year before 1990 or after this one is refused, with a text of its own", key(d => Bonds.saveYears(d, "PLN", [{ year: 1989, earned: 1 }], ON)) === "err_bond_year"
    && key(d => Bonds.saveYears(d, "PLN", [{ year: 2027, earned: 1 }], ON)) === "err_bond_year");
  ok("so is one which is not whole, or no number, or empty", key(d => Bonds.saveYears(d, "PLN", [{ year: 2025.5, earned: 1 }], ON)) === "err_bond_year"
    && key(d => Bonds.saveYears(d, "PLN", [{ year: "last", earned: 1 }], ON)) === "err_bond_year"
    && key(d => Bonds.saveYears(d, "PLN", [{ year: "", earned: 1 }], ON)) === "err_bond_year"
    && key(d => Bonds.saveYears(d, "PLN", [{ year: null, earned: 1 }], ON)) === "err_bond_year");
  ok("what a year earned which is no number is refused", key(d => Bonds.saveYears(d, "PLN", [{ year: 2025, earned: "lots" }], ON)) === "err_value_number"
    && key(d => Bonds.saveYears(d, "PLN", [{ year: 2025, earned: {} }], ON)) === "err_value_number");
  ok("one fault keeps every row from being saved", key(d => Bonds.saveYears(d, "PLN", [{ year: 2025, earned: 9 }, { year: 3000, earned: 1 }], ON)) === "err_bond_year");
  ok("the day which says what year it is must be one of the calendar, and sets the last year", key(d => Bonds.saveYears(d, "PLN", [], "2026-02-30")) === "err_date"
    && key(d => Bonds.saveYears(d, "PLN", [{ year: 2027, earned: 1 }], "2027-03-03")) === null);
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
// ---------------------------------------------------------------- what the bonds cost and were worth, year by year
{
  const AT = "2026-02-15";
  /** A wallet of the bonds given, their transactions and what they earned in zlotys, year by year. */
  const held = (assets, moves = [], earned = { 2023: 12, 2024: 30 }, more = {}) => wallet(assets, { transactions: moves, bond_years: { PLN: earned }, ...more });
  const a = bond("a", { opening_quantity: 10, bought: "2023-03-10", paid: 100, price: 110 });
  const b = bond("b", { opening_quantity: 0, price: 105 });
  const c = bond("c", { opening_quantity: 5 }); // no price paid: its cost is not known
  const points = (d, on = AT, currency = "PLN") => Bonds.years(d, on).find(y => y.currency === currency).points;
  const shown = (list) => list.map(p => [p.date, p.invested === null ? null : Math.round(p.invested * 1e6) / 1e6, p.value === null ? null : Math.round(p.value * 1e6) / 1e6]);

  const d = held([a, b, c], [move("b", "buy", 5, 105, "2024-06-01")]);
  ok("a point at the end of each year from that of the first purchase, and one for the day given: what the bonds cost, what they were worth",
    same(shown(points(d)), [["2023-12-31", 1000, 1012], ["2024-12-31", 1525, 1567], ["2025-12-31", 1525, null], [AT, 1525, 1625]])
    && Bonds.years(d, AT)[0].first === 2023);
  ok("a bond whose cost is not known, one with an opening quantity and no price paid, is in none of them", row(d, "c").cost === null
    && same(shown(points(d)).map(p => p[1]), [1000, 1525, 1525, 1525]));
  const sold = held([a, b, c], [move("b", "buy", 5, 105, "2024-06-01"), move("a", "sell", 5, 120, "2025-06-01")], { 2023: 12, 2024: 30, 2025: 20 });
  ok("a sale takes its share of the cost out, and the profit it took out is not in the worth of a year, whose entries are",
    same(shown(points(sold)), [["2023-12-31", 1000, 1012], ["2024-12-31", 1525, 1567], ["2025-12-31", 1025, 987], [AT, 1025, 1075]]));
  const gone = held([a, bond("d", { opening_quantity: 2, bought: "2023-05-01", paid: 50, price: 90 })],
    [move("d", "sell", 2, 80, "2024-09-01")], { 2023: 0, 2024: 0 });
  ok("a bond sold out is in the years it was held, and its profit in those after", !Bonds.rows(gone).some(r => r.id === "d")
    && same(shown(points(gone)), [["2023-12-31", 1100, 1100], ["2024-12-31", 1000, 940], ["2025-12-31", 1000, null], [AT, 1000, 1100]]));
  const adjusted = held([a], [move("a", "adjust", -4, 0, "2024-02-01")], { 2023: 0, 2024: 0 });
  ok("an adjustment below 0 takes its share of the cost out, and no profit", same(shown(points(adjusted)).slice(0, 2), [["2023-12-31", 1000, 1000], ["2024-12-31", 600, 600]]));
  const before = held([bond("x", { opening_quantity: 1, bought: "2023-02-01", paid: 50, price: 100 }),
    bond("y", { opening_quantity: 10, bought: "2024-03-01", paid: 100, price: 110 })], [move("y", "buy", 2, 105, "2023-06-01")], { 2023: 0, 2024: 0 });
  ok("a transaction before the day a bond was bought brings its opening quantity in on the day of that transaction",
    same(shown(points(before)).map(p => p[1]), [1260, 1260, 1260, 1260]) && same(shown(points(before)).map(p => p[2]).slice(0, 2), [1260, 1260]));
  const early = held([a, bond("f", { opening_quantity: 2, paid: 50, price: 100 })]);
  ok("a bond with no known day is there from the first point", same(shown(points(early)).map(p => p[1]), [1100, 1100, 1100, 1100]));
  const series = held([bond("e", { name: "EDO0134", opening_quantity: 3 })], [], { 2024: 5, 2025: 6 });
  ok("the day and the price are known as the rows know them: the file's, else the name's", same(shown(points(series)), [["2024-12-31", 300, 305],
    ["2025-12-31", 300, 311], [AT, 300, 300]]) && row(series, "e").bought === "2024-01-01");
  ok("a day bought and a price paid of the file come before those of the name", same(shown(points(held([bond("e", { name: "EDO0134", opening_quantity: 3,
    bought: "2025-03-01", paid: 90 })], [], { 2025: 6 }), "2026-01-10")), [["2025-12-31", 270, 276], ["2026-01-10", 270, 300]]));
  const first = held([a], [], {}, {});
  ok("a missing entry leaves the worth of its year null, and of each year after it", same(shown(points(first)).map(p => p[2]), [null, null, null, 1100])
    && same(shown(points(held([a], [], { 2023: 1, 2025: 3 }))).map(p => p[2]), [1001, null, null, 1100]));
  ok("an entry of 0 is an entry", same(shown(points(held([a], [], { 2023: 0, 2024: 0, 2025: 0 }))).map(p => p[2]), [1000, 1000, 1000, 1100]));
  const year = Bonds.years(held([a], [], { 2023: 12 }), "2023-06-01")[0];
  ok("with the first purchase in the year it is of, there is one point: that of the day given", same(shown(year.points), [["2023-06-01", 1000, 1100]]));
  ok("the day given is the last point, the last day of the year too", same(shown(points(d, "2026-12-31")).at(-1), ["2026-12-31", 1525, 1625])
    && points(d, "2026-12-31").length === 4);
  ok("a bond bought after the day of a point is not in it", same(shown(points(held([a, bond("g", { opening_quantity: 1, bought: "2025-02-01", paid: 100, price: 100 })],
    [], { 2023: 0, 2024: 0 }))).map(p => p[1]), [1000, 1000, 1100, 1100]));
  const none = Bonds.years(held([bond("h", { opening_quantity: 2, paid: 50 })], [], { 2024: 1 }), AT);
  ok("there are no points while no year of purchase is known, nor for a currency of entries alone",
    same(none.map(y => [y.currency, y.points]), [["PLN", []]]) && same(Bonds.years(wallet([], { bond_years: { EUR: { 2024: 3 } } }), AT).map(y => y.points), [[]]));
  const dollars = wallet([a, bond("u", { currency: "USD", opening_quantity: 4, bought: "2024-01-05", paid: 20, price: 22 })],
    { bond_years: { PLN: { 2023: 0, 2024: 0, 2025: 0 }, USD: { 2024: 1, 2025: 2 } } });
  ok("each currency has its own, in its own currency, the rates of none used", same(shown(points(dollars, AT, "USD")), [["2024-12-31", 80, 81], ["2025-12-31", 80, 83], [AT, 80, 88]])
    && same(shown(points(dollars)).map(p => p[1]), [1000, 1000, 1000, 1000]));

  // ---- the worth of a year over counts the entries of every year up to it
  const values = (list) => shown(list).map(p => p[2]);
  ok("an entry of a year before the first one counts in the worth of every year from it on, and a missing one there makes none null",
    same(values(points(held([a], [], { 2022: 7, 2023: 12, 2024: 30, 2025: 0 }))), [1019, 1049, 1049, 1100])
    && same(values(points(held([a], [], { 2019: 100, 2023: 1, 2024: 2, 2025: 3 }))), [1101, 1103, 1106, 1100])
    && same(values(points(held([a], [], { 2023: 1, 2024: 2, 2025: 3 }))), [1001, 1003, 1006, 1100]));
  ok("the entries of a year after one are not in it, and a missing entry before the first year is no gap",
    same(values(points(held([a], [], { 2023: 12, 2024: 30, 2025: 50 }))), [1012, 1042, 1092, 1100])
    && same(values(points(held([a], [], { 2022: 7, 2024: 30 }))), [null, null, null, 1100]));

  // ---- one count of the cost: the table's and the points'
  const total = (d, field) => Bonds.rows(d).filter(r => r.currency === "PLN" && r.cost !== null).reduce((sum, r) => sum + r[field], 0);
  const zero = held([a, bond("c", { opening_quantity: 5 })], [move("c", "sell", 5, 120, "2024-03-01"), move("c", "buy", 4, 100, "2025-02-01")], { 2023: 0, 2024: 0, 2025: 0 });
  ok("a bond with no price paid, sold to nothing and bought again, is counted from the day its cost is known, at 0 then and at what it cost after",
    row(zero, "c").cost === 400 && same(shown(points(zero)), [["2023-12-31", 1000, 1000], ["2024-12-31", 1000, 1000], ["2025-12-31", 1400, 1400], [AT, 1400, 1500]]));
  const part = held([a, bond("c", { opening_quantity: 5 })], [move("c", "sell", 2, 120, "2024-03-01")], { 2023: 0, 2024: 0, 2025: 0 });
  ok("one sold in part keeps its cost unknown, and stays out of every point", row(part, "c").cost === null && Bonds.totals(part)[0].unknown === 1
    && same(shown(points(part)), [["2023-12-31", 1000, 1000], ["2024-12-31", 1000, 1000], ["2025-12-31", 1000, 1000], [AT, 1000, 1100]]));
  const mixed = held([a, bond("c", { opening_quantity: 5 })], [move("c", "buy", 3, 100, "2024-02-01"), move("c", "sell", 8, 120, "2024-09-01"),
    move("c", "buy", 2, 110, "2025-03-01")], { 2023: 0, 2024: 0, 2025: 0 });
  ok("what was bought while the cost was unknown does not make it known: only holding nothing does",
    row(mixed, "c").cost === 220 && same(shown(points(mixed)), [["2023-12-31", 1000, 1000], ["2024-12-31", 1000, 1000], ["2025-12-31", 1220, 1220], [AT, 1220, 1300]]));
  const wallets = [d, sold, gone, adjusted, early, series, zero, part, mixed, held([a, b], [move("b", "buy", 5, 105, "2024-06-01", 3)])];
  ok("the last point is what the table shows of the bonds whose cost is known: their cost and their worth, in every wallet above",
    wallets.every(w => near(points(w).at(-1).invested, total(w, "cost"), 1e-6) && near(points(w).at(-1).value, total(w, "value"), 1e-6)));

  // ---- a bond bought on the day of a point is in it; the table counts the transactions of every day
  const edge = held([a, bond("k", { opening_quantity: 2, bought: "2024-12-31", paid: 50, price: 60 }),
    bond("l", { opening_quantity: 1, bought: "2025-01-01", paid: 70, price: 80 }), bond("m", { opening_quantity: 3, bought: AT, paid: 10, price: 20 })],
  [], { 2023: 0, 2024: 0, 2025: 0 });
  ok("a bond bought on the very day of a point is in it, and one bought the day after is not: the last day of a year and the day given alike",
    same(shown(points(edge)), [["2023-12-31", 1000, 1000], ["2024-12-31", 1100, 1100], ["2025-12-31", 1170, 1170], [AT, 1200, 1360]]),
    JSON.stringify(shown(points(edge))));
  const onDay = held([a], [move("a", "buy", 1, 100, "2024-12-31"), move("a", "sell", 1, 100, AT)], { 2023: 0, 2024: 0, 2025: 0 });
  ok("a transaction of the very day of a point is in it too: a purchase on the last day of a year, a sale on the day given",
    same(shown(points(onDay)), [["2023-12-31", 1000, 1000], ["2024-12-31", 1100, 1100], ["2025-12-31", 1100, 1100], [AT, 1000, 1100]]),
    JSON.stringify(shown(points(onDay))));
  const later = held([a], [move("a", "buy", 5, 200, "2999-01-01")], { 2023: 0, 2024: 0, 2025: 0 });
  ok("the cost in the table counts a transaction dated after today, and the points, which end on the day given, do not reach it",
    row(later, "a").cost === 2000 && row(later, "a").units === 15 && points(later).at(-1).invested === 1000 && points(later).at(-1).value === 1100,
    JSON.stringify([row(later, "a").cost, shown(points(later))]));

  // ---- what is counted, and what is not
  const fees = held([a, b], [move("b", "buy", 5, 105, "2024-06-01", 3), move("a", "sell", 5, 120, "2025-06-01", 4)], { 2023: 12, 2024: 30, 2025: 20 });
  ok("a fee of a purchase is no part of the cost, nor a fee of a sale of the profit: the table's and the points' agree",
    row(fees, "b").cost === 525 && same(shown(points(fees)), [["2023-12-31", 1000, 1012], ["2024-12-31", 1525, 1567], ["2025-12-31", 1025, 987], [AT, 1025, 1075]]));
  const stock = held([a, equity("q", { currency: "PLN", opening_quantity: 7, bought: "2023-01-01", paid: 40, price: 50 })], [], { 2023: 12, 2024: 30, 2025: 0 });
  ok("an instrument of another category in the currency of the bonds is not among them", same(shown(points(stock)),
    [["2023-12-31", 1000, 1012], ["2024-12-31", 1000, 1042], ["2025-12-31", 1000, 1042], [AT, 1000, 1100]]) && Bonds.years(stock, AT)[0].first === 2023);

  const own = Bonds.years(d, AT);
  ok("the points are the only new field of a currency's years: the rest is what it was", same(Object.keys(own[0]),
    ["currency", "first", "rows", "missing", "entered", "gain", "unentered", "unknown", "points"]));
}

done();
