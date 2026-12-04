// .tests/series.test.cjs
//
// The retail treasury series (scripts/core/wallet/series.js): the table of the eight kinds and how many rates each has, what
// is known of a bond (its kind from the file or from the name, only for one in zlotys), the rates the file holds, the
// periods of a bond's rates day by day and the value of a unit counted from them: every kind by hand, no rate, before the
// purchase and after the redemption, and against a count made another way on thousands of random bonds.
// The numbers below are counted by hand, with a pencil and a calendar: none is taken from the code.
//
// In detail, what it holds: The retail treasury series: the table of the eight kinds and how many rates each has, what
// is known of a bond (its kind from the file or the name, for a bond in zlotys only), its rates, its periods and what a
// unit is worth on a day, by hand for every kind, with no rate, before the purchase and after the redemption, and
// against a count made another way on thousands of random bonds.
// Run: tonka test fortress_wallet   (or: node .tests/series.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");

const { Dates, Series } = loadCore();
const { ok, done, near } = require("./check.cjs");

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A bond of a kind, bought on a day, with rates: in zlotys, in the category of the bonds, named by nothing. */
const bond = (kind, bought, rates, more = {}) => ({ id: "b", name: "Bond", category: "bonds", currency: "PLN", bond_kind: kind, bought,
  bond_rates: rates, ...more });
/** What a unit of a bond is worth on a day. */
const price = (kind, bought, rates, on, more = {}) => Series.price(bond(kind, bought, rates, more), on);

// ---------------------------------------------------------------- the kinds
{
  ok("a unit is sold for 100 zlotys", Series.NOMINAL === 100);
  ok("the kinds are those of the table, in its order: how long they run, how long a rate holds, whether the interest is added, whether the first rate holds to the end, and how often it is paid",
    same(Series.KINDS, {
      OTS: { months: 3, period: 3, adds: false, fixed: true, pays: 3 }, ROR: { months: 12, period: 12, adds: false, fixed: false, pays: 1 },
      DOR: { months: 24, period: 12, adds: false, fixed: false, pays: 1 }, TOS: { months: 36, period: 12, adds: true, fixed: true, pays: 0 },
      COI: { months: 48, period: 12, adds: false, fixed: false, pays: 12 }, EDO: { months: 120, period: 12, adds: true, fixed: false, pays: 0 },
      ROS: { months: 72, period: 12, adds: true, fixed: false, pays: 0 }, ROD: { months: 144, period: 12, adds: true, fixed: false, pays: 0 },
    }) && Object.keys(Series.KINDS).join() === "OTS,ROR,DOR,TOS,COI,EDO,ROS,ROD", JSON.stringify(Series.KINDS));
  ok("a kind has one rate where the first holds to the end, else one for each period: EDO 10, ROD 12, ROS 6, COI 4, DOR 2, ROR 1, TOS 1, OTS 1",
    same(Object.keys(Series.KINDS).map(Series.count), [1, 1, 2, 1, 4, 10, 6, 12]), Object.keys(Series.KINDS).map(Series.count).join());
  ok("what is no kind has no rates: another text, a name of an object's own, no value", ["edo", "XYZ", "constructor", "toString", "", null, undefined, 5, ["EDO"]]
    .every(k => Series.count(k) === 0));
}

// ---------------------------------------------------------------- what is known of a bond
{
  const zl = (more) => ({ category: "bonds", currency: "PLN", name: "Plain", ...more });
  ok("the kind is the file's, or the series of the name where the file has none", Series.known(zl({ bond_kind: "COI", name: "EDO0134" })).kind === "COI"
    && Series.known(zl({ name: "EDO0134" })).kind === "EDO" && Series.known(zl({ bond_kind: null, name: "ror0127" })).kind === "ROR"
    && Series.known(zl({ bond_kind: "", name: "Treasury", ticker: "OTS0127" })).kind === "OTS" && Series.known(zl({})).kind === null);
  ok("only an instrument in zlotys has a kind, the file's or the name's: any other currency has none", ["EUR", "USD"].every(currency =>
    Series.known(zl({ currency, bond_kind: "EDO" })).kind === null && Series.known(zl({ currency, name: "EDO0134" })).kind === null));
  ok("a kind which is none gives none, and the name is not asked then", Series.known(zl({ bond_kind: "XYZ", name: "EDO0134" })).kind === null
    && Series.known(zl({ bond_kind: "constructor", name: "EDO0134" })).kind === null && Series.known(zl({ bond_kind: ["EDO"] })).kind === null);
  const named = Series.known(zl({ name: "EDO0134" }));
  ok("the maturity, the day of purchase and the price paid are the file's, else the name's, and the kind is never among those named", named.maturity === "2034-01-01"
    && named.bought === "2024-01-01" && named.paid === 100 && same(named.named, ["maturity", "bought", "paid"])
    && same(Series.known(zl({ bond_kind: "EDO", maturity: "2040-05-05", bought: "2030-01-02", paid: 95, name: "EDO0134" })),
      { kind: "EDO", maturity: "2040-05-05", bought: "2030-01-02", paid: 95, named: [] }));
  ok("a price paid of 0 is a price, a day with a time is a day, a price paid as text is a number", Series.known(zl({ name: "EDO0134", paid: 0 })).paid === 0
    && Series.known(zl({ bought: "2024-05-06T10:11:12", maturity: "2034-05-06 23:59" })).bought === "2024-05-06"
    && Series.known(zl({ bought: "2024-05-06", maturity: "2034-05-06 23:59" })).maturity === "2034-05-06" && Series.known(zl({ paid: "99.5" })).paid === 99.5);
  ok("a name without a series tells nothing", same(Series.known(zl({})), { kind: null, maturity: null, bought: null, paid: null, named: [] }));
  ok("the price paid comes from the name for an instrument in zlotys only, the days and the series for any which has one", same(Series.known({ currency: "EUR", name: "EDO0134" }),
    { kind: null, maturity: "2034-01-01", bought: "2024-01-01", paid: null, named: ["maturity", "bought"] }));

  ok("the rates are the file's, as numbers, in order; none where the file has none or holds no list", same(Series.rates({ bond_rates: [7, "5.5", 0] }), [7, 5.5, 0])
    && same(Series.rates({}), []) && same(Series.rates({ bond_rates: null }), []) && same(Series.rates({ bond_rates: "7" }), []) && same(Series.rates({ bond_rates: {} }), []));
}

// ---------------------------------------------------------------- what a unit is worth, counted by hand
{
  // the examples of the table of the series, from a purchase on the tenth of January 2024
  ok("EDO with 7 and 5: 100 the day before, 107 at the end of the first year, 109.67 on 2025-07-11 (182 days of 365: 107 × (1 + 0.05 × 182/365)), 112.35 at the end of the second",
    price("EDO", "2024-01-10", [7, 5], "2024-01-09") === 100 && price("EDO", "2024-01-10", [7, 5], "2025-01-10") === 107
    && price("EDO", "2024-01-10", [7, 5], "2025-07-11") === 109.67 && price("EDO", "2024-01-10", [7, 5], "2026-01-10") === 112.35);
  ok("a period with no rate leaves the value where it was, and so does every one after it", price("EDO", "2024-01-10", [7], "2026-06-01") === 107
    && price("EDO", "2024-01-10", [7], "2030-06-01") === 107 && price("EDO", "2024-01-10", [7], "2025-01-10") === 107);
  ok("COI with 6 and 4: 102.98 half a year in (182 days of 366), 100 on the day of the first payment", price("COI", "2024-01-10", [6, 4], "2024-07-10") === 102.98
    && price("COI", "2024-01-10", [6, 4], "2025-01-10") === 100);
  ok("ROR with 6: 100 on the day of a payment, 100.25 on 2024-04-30 (15 of 30 days of a payment of 0.50)", price("ROR", "2024-03-15", [6], "2024-04-15") === 100
    && price("ROR", "2024-03-15", [6], "2024-04-30") === 100.25);
  ok("OTS with 3: 100.37 on 2024-02-24 (45 of 91 days of a payment of 0.75), 100 on the day it is paid", price("OTS", "2024-01-10", [3], "2024-02-24") === 100.37
    && price("OTS", "2024-01-10", [3], "2024-04-10") === 100);
  ok("TOS with 6: 112.36 after two years, and 119.1 after three and for ever after", price("TOS", "2024-01-10", [6], "2026-01-10") === 112.36
    && price("TOS", "2024-01-10", [6], "2027-01-10") === 119.1 && price("TOS", "2024-01-10", [6], "2040-01-10") === 119.1);

  // more of each, by hand
  ok("EDO with 6, 5 and 4: 115.75 after three years (100 × 1.06 × 1.05 × 1.04), and the same on to the end for the seven periods with no rate",
    price("EDO", "2024-01-10", [6, 5, 4], "2027-01-10") === 115.75 && price("EDO", "2024-01-10", [6, 5, 4], "2034-01-10") === 115.75
    && price("EDO", "2024-01-10", [6, 5, 4], "2050-01-01") === 115.75);
  ok("EDO bought on 2023-10-12 with 7: half way through the first year (183 of 366 days) a unit is worth 103.50", price("EDO", "2023-10-12", [7], "2024-04-12") === 103.5);
  ok("COI in the second year: payments of the first are out (100 on 2025-01-10), 101.99 on 2025-07-11 (4 × 182/365 gathered)",
    price("COI", "2024-01-10", [6, 4], "2025-07-11") === 101.99 && price("COI", "2024-01-10", [6, 4], "2026-01-10") === 100);
  ok("ROR: 100.08 on 2024-07-20 (4 payments of 0.50 are out; 5 of 31 days gathered since 07-15), and 100 from its end on",
    price("ROR", "2024-03-15", [6], "2024-07-20") === 100.08 && price("ROR", "2024-03-15", [6], "2025-03-15") === 100 && price("ROR", "2024-03-15", [6], "2030-01-01") === 100);
  ok("DOR: payments are due on the day of the purchase's month, clamped to its last day: bought 2024-01-31, 100.24 on 2024-03-15 (15 of 31 days since 02-29), and in the second year 100.22 on 2025-02-15 (15 of 28 days since 01-31)",
    price("DOR", "2024-01-31", [6, 5], "2024-03-15") === 100.24 && price("DOR", "2024-01-31", [6, 5], "2025-02-15") === 100.22);
  ok("OTS on 2024-04-09, a day before it is paid: 100.74 (90 of 91 days)", price("OTS", "2024-01-10", [3], "2024-04-09") === 100.74);
  ok("TOS running in the second year: 108.47 on 2025-06-01 (106 × (1 + 0.06 × 142/365)); a second rate is no rate of a fixed kind",
    price("TOS", "2024-01-10", [6], "2025-06-01") === 108.47 && price("TOS", "2024-01-10", [6, 9], "2026-01-10") === 112.36 && price("TOS", "2024-01-10", [6, 9, 3], "2027-01-10") === 119.1);
  ok("ROS and ROD: 134.01 after six years of 5 (100 × 1.05^6), 160.10 after twelve of 4 (100 × 1.04^12); a rate beyond the last period is read by no one",
    price("ROS", "2024-01-10", [5, 5, 5, 5, 5, 5], "2030-01-10") === 134.01 && price("ROS", "2024-01-10", [5, 5, 5, 5, 5, 5, 99], "2030-01-10") === 134.01
    && price("ROD", "2024-01-10", Array(12).fill(4), "2036-01-10") === 160.1 && price("ROD", "2024-01-10", Array(12).fill(4), "2036-01-09") < 160.1);
  ok("a rate of 0 is a rate: the value stays 100 and is counted from rates", price("EDO", "2024-01-10", [0], "2025-06-01") === 100 && price("COI", "2024-01-10", [0], "2025-06-01") === 100);
  ok("the interest of a rate is added to the whole of what the bond is worth, not only to its 100: a 7.3 is 107.30", price("EDO", "2024-01-10", [7.3], "2025-01-10") === 107.3);

  // before the purchase, after the redemption, and where nothing is counted
  ok("before the day of purchase a unit is worth 100", ["EDO", "COI", "ROR", "TOS"].every(k => price(k, "2024-01-10", [9], "2023-12-31") === 100 && price(k, "2024-01-10", [9], "1999-01-01") === 100));
  ok("on the day of purchase it is worth 100 too", ["EDO", "COI", "ROR", "TOS", "OTS", "DOR", "ROS", "ROD"].every(k => price(k, "2024-01-10", [9], "2024-01-10") === 100));
  ok("after the redemption it is worth what it was on that day", price("EDO", "2024-01-10", [7, 5], "2034-01-09") === price("EDO", "2024-01-10", [7, 5], "2034-01-10")
    && price("EDO", "2024-01-10", [7, 5], "2099-01-01") === 112.35 && price("TOS", "2024-01-10", [6], "2027-01-09") === 119.08 && price("OTS", "2024-01-10", [3], "2030-01-01") === 100);
  ok("no price is counted for what is no bond (another category), has no kind, no day of purchase or no rate at all: the price entered holds", [
    Series.price(bond("EDO", "2024-01-10", [7], { category: "equities" }), "2025-01-10"), Series.price(bond(null, "2024-01-10", [7]), "2025-01-10"),
    Series.price(bond("EDO", null, [7]), "2025-01-10"), Series.price(bond("EDO", "2024-01-10", []), "2025-01-10"),
    Series.price({ category: "bonds", currency: "PLN", name: "Plain" }, "2025-01-10"), Series.price(bond("EDO", "2024-01-10", [7], { currency: "EUR" }), "2025-01-10"),
    Series.price(bond("EDO", "2024-01-10", [7], { bond_rates: "7" }), "2025-01-10"),
  ].every(v => v === null));
  ok("the kind of the name counts as the file's, with a day of purchase and a rate in the file", Series.price({ category: "bonds", currency: "PLN", name: "EDO0134",
    bought: "2024-01-10", bond_rates: [7, 5] }, "2025-07-11") === 109.67 && Series.price({ category: "bonds", currency: "PLN", name: "EDO0134", bond_rates: [7] }, "2025-01-01") === 107);
  ok("without a day the day is today: a bond bought a year ago and no rate counted from tomorrow is worth what the first rate gives", (() => {
    const bought = Dates.addMonths(Dates.today(), -12);
    return price("EDO", bought, [10]) === 110 && price("EDO", bought, [10], Dates.today()) === 110 && price("EDO", Dates.addMonths(Dates.today(), 3), [10]) === 100;
  })());
}

// ---------------------------------------------------------------- the periods
{
  const periods = (kind, bought, rates, on) => Series.periods(bond(kind, bought, rates), on);
  ok("a period: its number, the day it begins and the first day after it, its rate, whether it runs, what a unit gave and what it is worth: EDO with 7 and 5 on 2025-07-11",
    same(periods("EDO", "2024-01-10", [7, 5], "2025-07-11"), [
      { n: 1, from: "2024-01-10", to: "2025-01-10", rate: 7, running: false, interest: 7, price: 107 },
      { n: 2, from: "2025-01-10", to: "2026-01-10", rate: 5, running: true, interest: 2.67, price: 109.67 }]), JSON.stringify(periods("EDO", "2024-01-10", [7, 5], "2025-07-11")));
  ok("only the periods which have begun are there: one on the day of purchase, none before it, two on the day the second begins", periods("EDO", "2024-01-10", [7, 5], "2024-01-10").length === 1
    && periods("EDO", "2024-01-10", [7, 5], "2024-01-09").length === 0 && periods("EDO", "2024-01-10", [7, 5], "2025-01-09").length === 1
    && periods("EDO", "2024-01-10", [7, 5], "2025-01-10").length === 2);
  ok("a period runs while the day is before its end, and the first day of the next is a day on which it no longer does: on 2025-01-09 the first is worth 106.98 (365 of 366 days of 7), on 2025-01-10 it is worth 107 and the second begins", (() => {
    const [a, b] = periods("EDO", "2024-01-10", [7, 5], "2025-01-10");
    const [c] = periods("EDO", "2024-01-10", [7, 5], "2025-01-09");
    return a.running === false && a.price === 107 && b.running === true && b.interest === 0 && b.price === 107 && c.running === true && c.price === 106.98 && c.interest === 6.98;
  })());
  ok("a unit has given nothing on the day a period begins and the full rate on the day it ends", periods("EDO", "2024-01-10", [7, 5], "2025-01-10")[1].interest === 0
    && periods("EDO", "2024-01-10", [7, 5], "2025-01-10")[0].interest === 7 && periods("EDO", "2024-01-10", [7, 5], "2024-01-10")[0].interest === 0);
  const all = periods("EDO", "2024-01-10", [7], "2060-01-01");
  ok("after the redemption all ten periods are there, none running, the last ending on the day of purchase and the months of the kind after it", all.length === 10
    && all.every(p => !p.running) && all[0].from === "2024-01-10" && all[9].from === "2033-01-10" && all[9].to === "2034-01-10"
    && all.every((p, i) => p.n === i + 1 && (i === 0 || p.from === all[i - 1].to)));
  ok("the rate of a period which has none is null, and so is what it gave; its value stands", same(all.map(p => p.rate), [7, null, null, null, null, null, null, null, null, null])
    && all[1].interest === null && all[1].price === 107 && all[9].price === 107 && all[0].interest === 7);
  ok("a kind whose first rate holds to the end gives it to every period, and the periods of one which has no rate at all have none", periods("TOS", "2024-01-10", [6, 9], "2060-01-01").map(p => p.rate).join() === "6,6,6"
    && periods("TOS", "2024-01-10", [], "2060-01-01").map(p => p.rate).join() === ",," && periods("OTS", "2024-01-10", [3], "2060-01-01").length === 1);
  ok("the lengths: OTS 1 period of 3 months, ROR 1 of a year, DOR 2, TOS 3, COI 4, EDO 10, ROS 6, ROD 12", ["OTS", "ROR", "DOR", "TOS", "COI", "EDO", "ROS", "ROD"]
    .map(k => periods(k, "2024-01-10", [1], "2099-01-01").length).join() === "1,1,2,3,4,10,6,12");
  ok("the periods run from the day of purchase and are counted from it, not from the end of the last: bought on the 29th of February, the days clamped and come back in a leap year",
    periods("EDO", "2024-02-29", [1], "2028-03-01").map(p => p.from).join() === "2024-02-29,2025-02-28,2026-02-28,2027-02-28,2028-02-29"
    && periods("EDO", "2024-01-31", [1], "2026-02-01").map(p => p.from).join() === "2024-01-31,2025-01-31,2026-01-31");
  ok("OTS lasts three months from the purchase: bought on the 30th of November, it ends on the last day of February", periods("OTS", "2023-11-30", [3], "2024-12-31")[0].to === "2024-02-29");
  ok("a kind which pays: the periods give what was paid in them and what has gathered (COI of 6 and 4, the first year ended, the second 182 days in; ROR of 4.9: each payment rounded to the grosz, twelve of 0.41 are 4.92)",
    same(periods("COI", "2024-01-10", [6, 4], "2025-07-11").map(p => [p.interest, p.price]), [[6, 100], [1.99, 101.99]])
    && periods("ROR", "2024-03-15", [4.9], "2025-03-15")[0].interest === 4.92 && periods("ROR", "2024-03-15", [4.9], "2025-03-15")[0].price === 100);
  ok("ROR of 6 on 2024-04-30: the payment of 0.50 and 0.25 gathered make 0.75", periods("ROR", "2024-03-15", [6], "2024-04-30")[0].interest === 0.75
    && periods("ROR", "2024-03-15", [6], "2024-07-20")[0].interest === 2.08 && periods("ROR", "2024-03-15", [6], "2024-03-15")[0].interest === 0);
  ok("OTS of 3 on 2024-02-24: 0.37 gathered, the payment of 0.75 when it ends", periods("OTS", "2024-01-10", [3], "2024-02-24")[0].interest === 0.37
    && periods("OTS", "2024-01-10", [3], "2024-04-10")[0].interest === 0.75 && periods("OTS", "2024-01-10", [3], "2024-04-10")[0].running === false);
  ok("DOR of 6 and 5 on 2024-03-15: 0.50 paid on 02-29 and 0.24 gathered; and on 2025-02-15 the first year gave 6, the second 0.22",
    periods("DOR", "2024-01-31", [6, 5], "2024-03-15")[0].interest === 0.74 && same(periods("DOR", "2024-01-31", [6, 5], "2025-02-15").map(p => p.interest), [6, 0.22]));
  ok("a kind which pays with no rate is worth 100 and gave nothing known: null", same(periods("COI", "2024-01-10", [6], "2025-07-11").map(p => [p.rate, p.interest, p.price]), [[6, 6, 100], [null, null, 100]]));
  ok("TOS in the second year: the first period gave 6, the second 2.47 on 2025-06-01 and is worth 108.47", same(periods("TOS", "2024-01-10", [6], "2025-06-01").map(p => [p.interest, p.price]), [[6, 106], [2.47, 108.47]]));
  ok("nothing for what is no bond, has no kind, no day of purchase, or before the purchase: no period", [
    Series.periods(bond("EDO", "2024-01-10", [7], { category: "equities" }), "2025-01-10"), Series.periods(bond(null, "2024-01-10", [7]), "2025-01-10"),
    Series.periods(bond("EDO", null, [7]), "2025-01-10"), Series.periods(bond("EDO", "2024-01-10", [7], { currency: "EUR" }), "2025-01-10"),
    Series.periods(bond("EDO", "2024-01-10", [7]), "2023-01-10")].every(l => Array.isArray(l) && !l.length));
  ok("a bond with a kind and a day and no rate has its periods, with no rate in any", periods("EDO", "2024-01-10", [], "2025-06-01").map(p => [p.rate, p.interest, p.price]).join(";") === ",,100;,,100");
  ok("without a day the day is today", same(Series.periods(bond("EDO", Dates.addMonths(Dates.today(), -30), [7, 6, 5])), Series.periods(bond("EDO", Dates.addMonths(Dates.today(), -30), [7, 6, 5]), Dates.today()))
    && Series.periods(bond("EDO", Dates.addMonths(Dates.today(), -30), [7, 6, 5])).length === 3);
  ok("a day with a time is the day, and a day which is none is refused", same(periods("EDO", "2024-01-10", [7, 5], "2025-07-11T23:59:59"), periods("EDO", "2024-01-10", [7, 5], "2025-07-11"))
    && (() => { try { Series.price(bond("EDO", "2024-01-10", [7]), "2025-02-30"); return false; } catch { return true; } })());
}

// ---------------------------------------------------------------- against a count made another way
{
  // the table of the series as the owner gave it, and the days counted with the native Date: nothing of `Series` or `Dates` is used
  const TABLE = { OTS: { m: 3, p: 3, add: false, fixed: true, pays: 3 }, ROR: { m: 12, p: 12, add: false, fixed: false, pays: 1 },
    DOR: { m: 24, p: 12, add: false, fixed: false, pays: 1 }, TOS: { m: 36, p: 12, add: true, fixed: true, pays: 0 },
    COI: { m: 48, p: 12, add: false, fixed: false, pays: 12 }, EDO: { m: 120, p: 12, add: true, fixed: false, pays: 0 },
    ROS: { m: 72, p: 12, add: true, fixed: false, pays: 0 }, ROD: { m: 144, p: 12, add: true, fixed: false, pays: 0 } };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const plus = (day, n) => {
    const [y, m, d] = day.split("-").map(Number);
    const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
    return iso(Date.UTC(y, m - 1 + n, Math.min(d, last)));
  };
  const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const gathered = (rate, pays, from, on, next) => Math.round(100 * rate / 100 * pays / 12 * between(from, on) / between(from, next) * 100) / 100;

  /** What a unit is worth: periods one after the other, each with its own count of days. */
  function reference(kind, bought, rates, on) {
    const t = TABLE[kind];
    if(!rates.length) return null;
    if(on < bought) return 100;
    let value = 100, shown = 100;
    for(let i = 0; i < t.m / t.p; i++) {
      const from = plus(bought, i * t.p), to = plus(bought, (i + 1) * t.p);
      if(from > on) break;
      const rate = t.fixed ? rates[0] : rates[i];
      const running = on < to;
      if(t.add) {
        if(rate !== undefined) value *= 1 + rate / 100 * (running ? between(from, on) / between(from, to) : 1);
        shown = value;
      }
      else if(rate === undefined || !running) shown = 100;
      else {
        let k = 0;
        while(plus(bought, (k + 1) * t.pays) <= on) k += 1;
        shown = 100 + gathered(rate, t.pays, plus(bought, k * t.pays), on, plus(bought, (k + 1) * t.pays));
      }
    }
    return Math.round((shown + 1e-9) * 100) / 100;
  }

  let seed = 20260103;
  const random = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = (n) => Math.floor(random() * n);
  const kinds = Object.keys(TABLE);
  const wrong = [];
  let counted = 0;
  for(let i = 0; i < 6000; i++) {
    const kind = kinds[pick(kinds.length)];
    const bought = iso(Date.UTC(2012 + pick(14), pick(12), 1 + pick(31)));
    if(!Dates.isDate(bought)) continue;
    const t = TABLE[kind];
    const have = pick(t.fixed ? 3 : t.m / t.p + 3);
    const rates = Array.from({ length: have }, () => Math.round(random() * 130) / 10);
    const on = iso(Date.parse(bought) + (pick(t.m * 31 + 200) - 60) * 864e5);
    const want = reference(kind, bought, rates, on);
    const got = price(kind, bought, rates, on);
    counted += 1;
    if(want === null ? got !== null : got === null || Math.abs(got - want) > 0.0101) wrong.push(`${kind} ${bought} [${rates}] ${on}: ${got} instead of ${want}`);
  }
  ok(`${counted} random bonds of every kind, at random days before, during and after: the price is what a count made another way gives, to the grosz`, !wrong.length && counted > 5000,
    wrong.slice(0, 5).join("\n       "));
  const short = [];
  for(let i = 0; i < 1500; i++) {
    const kind = kinds[pick(kinds.length)];
    const bought = iso(Date.UTC(2015 + pick(10), pick(12), 1 + pick(28)));
    const rates = Array.from({ length: 1 + pick(12) }, () => Math.round(random() * 100) / 10);
    const on = iso(Date.parse(bought) + pick(TABLE[kind].m * 31 + 100) * 864e5);
    const list = Series.periods(bond(kind, bought, rates), on);
    if(!list.length || list.at(-1).price !== Series.price(bond(kind, bought, rates), on)) short.push(`${kind} ${bought} ${on}: the last period's price is not the price`);
    if(list.some((p, j) => p.n !== j + 1 || (j && p.from !== list[j - 1].to) || (p.running && !(on < p.to)) || (!p.running && !(on >= p.to)) || p.from > on)) short.push(`${kind} ${bought} ${on}: periods are not as they should`);
    if(list.filter(p => p.running).length > 1 || list.slice(0, -1).some(p => p.running)) short.push(`${kind} ${bought} ${on}: more than the last one runs`);
    if(list.some(p => p.interest !== null && (p.interest < -0.011 || !Number.isFinite(p.interest)))) short.push(`${kind} ${bought} ${on}: interest below 0`);
  }
  ok("1500 more: the price is that of the last period which has begun, the periods follow each other from the day of purchase, only the last one runs, and none gave less than nothing", !short.length,
    short.slice(0, 5).join("\n       "));
}

done();
