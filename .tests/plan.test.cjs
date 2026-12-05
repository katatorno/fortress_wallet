// .tests/plan.test.cjs
//
// The contribution calculator (Plan): waterfill, the plan of an amount, recording it, the "what to buy" plan
// of the market view, and a bucket which waits.
//
// In detail, what it holds: The contribution calculator (waterfill, emergency fund, prepayment pot, purchases by target,
// recording the plan, every line checked), the purchases of one category (the market's "what to buy"), what a plan
// spends, and a bucket which waits.
// Run: tonka test fortress_wallet   (or: node .tests/plan.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, near, helpers } = require("./check.cjs");

const core = loadCore();
const { Base, Buckets, Cash, Dates, Plan, Rates, Texts, Transactions, Valuation } = core;
const { example, asset, opens, refusal } = helpers(core);

/** Percentages for every instrument of a bucket: the given ones, 0 for the others. */
const targets = (d, bucket, given) => Object.fromEntries(
  d.assets.filter(a => a.bucket === bucket).map(a => [a.id, given[a.id] || 0]));
/** What the market view's calculator proposes: equities only, no cash set aside. */
const buyPlan = (d, amount) => Plan.contribution(
  { ...d, categories: { equities: d.categories.equities } }, amount, false, 0);
const line = (plan, id) => plan.lines.find(l => l.asset_id === id);
const total = (lines) => lines.reduce((s, l) => s + l.base, 0);

// ---------------------------------------------------------------- calculator
{
  const a = Plan.waterfill({ a: 50, b: 0 }, { a: 50, b: 50 }, 20);
  ok("waterfill tops up the most underweight first", near(a.b, 20) && near(a.a, 0));
  const b = Plan.waterfill({ x: 3, y: 1, z: 9 }, { x: 1, y: 2, z: 3 }, 77);
  ok("waterfill hands out exactly the amount", near(b.x + b.y + b.z, 77, 1e-6));

  const d = example();
  const deficit = d.settings.emergency_target - Valuation.cashByRole(d).emergency;
  const p1 = Plan.contribution(d, deficit);
  ok("emergency fund comes first", p1.lines.length === 1 && p1.lines[0].kind === "cash" && near(p1.lines[0].base, deficit));

  Cash.add(d, "emergency", d.settings.emergency_target);
  const p2 = Plan.contribution(d, 1000);
  const cash = p2.lines.filter(l => l.kind === "cash");
  const buys = p2.lines.filter(l => l.kind === "buy");
  ok("30% of the rest goes to the prepayment pot", cash.length === 1 && near(cash[0].base, 300));
  ok("the bucket at 0% is left to pick by hand, the rest is bought", buys.every(l => d.assets.find(a => a.id === l.asset_id).bucket === "fortress"));
  const open = p2.lines.filter(l => l.kind === "unassigned");
  ok("purchases and the hand-picked amount add up to the rest",
    near([...buys, ...open].reduce((s, l) => s + l.base, 0), 700, 0.02));
  const before = Transactions.quantities(d).cnya;
  Plan.apply(d, p2, "2026-11-25");
  ok("recording the plan adds transactions", Transactions.quantities(d).cnya >= before && d.transactions.length === buys.length);
}

// ---------------------------------------------------------------- recording a plan
{
  ok("a plan recorded with a date that is none is refused",
    refusal(d => Plan.apply(d, Plan.contribution(d, 5000), "soon")) === "err_date");
  const d = example();
  Plan.apply(d, Plan.contribution(d, 5000), "2026-11-20");
  ok("a plan is recorded on its date", d.transactions.length > 0 && d.cash_log.length > 0
    && [...d.transactions, ...d.cash_log].every(x => x.date === "2026-11-20") && opens(d));
  ok("the purchases of a plan are in the instrument's own currency: each transaction has a currency of null", d.transactions.every(t => t.currency === null));
  const e = example();
  Plan.apply(e, Plan.contribution(e, 5000), "");
  ok("without a date it is today's", e.transactions.every(t => t.date === Dates.today()) && opens(e));

  /** A plan of the example as it was, applied to a wallet which has changed since. */
  const stale = (change) => {
    const plan = Plan.contribution(example(), 100000);
    return refusal(d => Plan.apply(d, plan), () => { const d = example(); change(d); return d; });
  };
  ok("a plan whose account has gone is refused, the movements before it unbooked",
    stale(d => { d.cash = d.cash.filter(c => c.role !== "prepay"); }) === "err_value_choice");
  ok("so is one whose instrument has gone", stale(d => { d.assets = d.assets.filter(a => a.id !== "webg"); }) === "err_value_choice");
  ok("a plan of an amount beyond counting is refused",
    refusal(d => Plan.apply(d, Plan.contribution(d, 1e308))) === "err_value_number");
  const lines = (...list) => refusal(d => Plan.apply(d, { lines: [{ kind: "cash", account_id: "home", base: 5 }, ...list] }));
  const buy = { kind: "buy", asset_id: "webg", base: 10, units: 1, price: 10 };
  for(const [what, line] of [["an amount that is none", { kind: "cash", account_id: "home", base: "x" }],
    ["units beyond any number", { ...buy, units: Infinity }], ["units no number can round", { ...buy, units: 1e308 }],
    ["a price that is none", { ...buy, price: NaN }], ["a price below 0", { ...buy, price: -1 }]]) {
    ok(`a plan with ${what} is refused whole`, lines(line) === "err_value_number");
  }
  ok("two movements which only together overflow an account are refused",
    lines(...[1, 2].map(() => ({ kind: "cash", account_id: "home", base: 1e306 }))) === "err_value_number");
  ok("a cash line without an account is passed over, as before",
    lines({ kind: "cash", account_id: null, base: 5 }, buy) === null);

  /** The example with the home account kept in zloty. */
  const zloty = () => {
    const d = example();
    Cash.account(d, "home").currency = "PLN";
    return d;
  };
  {
    const z = zloty();
    const held = Cash.account(z, "home").amount;
    Plan.apply(z, { lines: [{ kind: "cash", account_id: "home", base: 821.43 }] }, "2026-11-20");
    ok("a plan's euros go into a zloty account in zloty, the log telling what the balance gained",
      z.cash_log.at(-1).amount === 3680.01 && Cash.account(z, "home").amount === Base.round2(held + 3680.01) && opens(z),
      JSON.stringify(z.cash_log.at(-1)));
  }
  const large = (d) => Plan.apply(d, { lines: [{ kind: "cash", account_id: "home", base: 1e306 }] });
  ok("the balances of a plan are counted in each account's currency",
    refusal(large, zloty) === "err_value_number" && refusal(large) === null);
}

// ---------------------------------------------------------------- what to buy
{
  let d = example();
  let plan = buyPlan(d, 500);
  ok("the whole amount is accounted for", near(total(plan.lines), 500, 0.02));
  ok("a bucket at 0% shows its amount to pick by hand",
    plan.lines.some(l => l.kind === "unassigned" && l.bucket === "sandbox" && l.base > 0));
  ok("metals and bonds are never bought here", plan.lines.filter(l => l.asset_id)
    .every(l => asset(d, l.asset_id).category === "equities"));

  Buckets.saveTargets(d, "sandbox", targets(d, "sandbox", { nke: 90, aging: 10 }));
  plan = buyPlan(d, 500);
  ok("instruments appear as soon as they get a percentage",
    line(plan, "nke")?.kind === "buy" && !!line(plan, "aging"));
  ok("instruments at 0% are not listed", !line(plan, "gpc") && !line(plan, "galp"));
  ok("nothing is left to pick by hand", !plan.lines.some(l => l.kind === "unassigned"));
  ok("the amount still adds up", near(total(plan.lines), 500, 0.02));

  // one unit of Genuine Parts costs more than its half of the bucket's money
  Buckets.saveTargets(d, "sandbox", targets(d, "sandbox", { nke: 50, gpc: 50 }));
  plan = buyPlan(d, 500);
  const gpc = line(plan, "gpc");
  ok("a part of a unit is bought when a whole one costs more", gpc?.kind === "buy" && gpc.units > 0 && gpc.units < 1);
  ok("units times price give the amount",
    near(gpc.units * Rates.toBase(d, gpc.price, gpc.currency), gpc.base, 1e-9));
  ok("nothing is left over", plan.lines.every(l => l.kind === "buy") && near(total(plan.lines), 500, 0.02));

  d = example();
  asset(d, "emxc").opening_quantity = 1000;
  ok("an instrument above its share is listed as not now", line(buyPlan(d, 500), "emxc")?.kind === "skip");
  asset(d, "webg").price = 0;
  ok("an instrument without a price is listed", line(buyPlan(d, 500), "webg")?.kind === "skip");
  ok("and the amount still adds up", near(total(buyPlan(d, 500).lines), 500, 0.02));

  d = example();
  ok("no amount, nothing to buy", !buyPlan(d, 0).lines.length);
  Plan.apply(d, buyPlan(d, 500), "2026-11-27");
  ok("recording adds one transaction per purchase",
    d.transactions.length === buyPlan(example(), 500).lines.filter(l => l.kind === "buy").length);
  ok("recording leaves the cash alone", near(Valuation.summary(d).cash_total, Valuation.summary(example()).cash_total, 1e-9));
}

// ---------------------------------------------------------------- a bucket that waits
{
  // equities: 2155 in fortress against 200 in sandbox, which should hold 20%
  const d = example();
  d.buckets.fortress.target_pct_in_category = 80;
  d.buckets.sandbox.target_pct_in_category = 20;
  const held = Valuation.bucketValues(d);
  const from = held.fortress / 0.8 - held.fortress - held.sandbox;
  const toFortress = (amount) => total(buyPlan(d, amount).lines.filter(l => l.kind === "buy"));

  const plan = buyPlan(d, from / 2);
  const webg = line(plan, "webg");
  ok("its instruments say the bucket gets nothing", webg.kind === "skip" && /fortress/.test(webg.label));
  ok("a note explains it and names the amount", plan.notes.some(n => /fortress/.test(n) && /80%/.test(n)
    && n.includes(Texts.money(d, from))));
  ok("below that amount it gets nothing", toFortress(from - 1) === 0);
  ok("above that amount it is bought again", toFortress(from + 10) > 0);
  ok("then there is no note about it", !buyPlan(d, from + 10).notes.some(n => /fortress/.test(n)));
}
// ---------------------------------------------------------------- the purchases of one category
{
  const d = example();
  const before = JSON.stringify(d);
  const alone = (category, amount) => Plan.contribution({ ...d, categories: { [category]: d.categories[category] } }, amount, false, 0);
  const plan = Plan.purchases(d, "equities", 500);
  ok("the purchases of a category are the plan of the amount for a wallet with that category alone: no emergency fund, no pot",
    JSON.stringify(plan) === JSON.stringify(alone("equities", 500)) && plan.lines.every(l => l.kind !== "cash") && plan.amount === 500
    && JSON.stringify(d) === before);
  d.categories.metals.buy = true;
  d.buckets.metals.target_pct_in_category = 100;
  const metals = Plan.purchases(d, "metals", 300);
  ok("a category which is bought is bought whole, whichever it is, and no other",
    metals.lines.some(l => l.kind === "buy") && metals.lines.filter(l => l.asset_id).every(l => asset(d, l.asset_id).category === "metals")
    && near(metals.lines.reduce((s, l) => s + l.base, 0), 300, 0.02) && JSON.stringify(metals) === JSON.stringify(alone("metals", 300)));
  d.categories.metals.buy = false;
  const frozen = Plan.purchases(d, "metals", 300);
  ok("a frozen category is bought nothing of, and the plan says no category is bought",
    !frozen.lines.length && frozen.notes.join() === Texts.tr(d, "note_no_buy_categories"));
  ok("so is one the wallet does not have, one called like something every object has among them",
    ["gems", "toString", "__proto__", "constructor"].every(c => !Plan.purchases(d, c, 300).lines.length));
  ok("an amount of 0 or less buys nothing", !Plan.purchases(d, "equities", 0).lines.length && !Plan.purchases(d, "equities", -5).lines.length);
  const spent = Plan.spent(plan), unassigned = plan.lines.filter(l => l.kind === "unassigned").reduce((s, l) => s + l.base, 0);
  ok("what a plan spends is the euros of its purchases: the rest of the amount is left to place by hand",
    spent > 0 && unassigned > 0 && near(spent + unassigned, 500, 0.02)
    && spent === plan.lines.filter(l => l.kind === "buy").reduce((s, l) => s + l.base, 0));
  const full = Plan.contribution(d, 1000);
  ok("and what a plan of the calculator spends leaves out its cash lines and the amounts to place by hand",
    near(Plan.spent(full), full.lines.filter(l => l.kind === "buy").reduce((s, l) => s + l.base, 0), 1e-9)
    && Plan.spent(full) < full.amount && Plan.spent({ lines: [] }) === 0);
}

// ---------------------------------------------------------------- a plan in zloty
{
  const { Start, WalletFile } = core;
  // by hand: 1 EUR = 4.8 PLN = 1.2 USD, so 1 USD = 4 PLN. An emergency fund of 600 PLN in a USD account, two shares at half each:
  // one in USD at 5 (20 PLN a unit), one in PLN at 2.
  const zloty = () => {
    const d = Start.fresh("en", ["equities"], "PLN");
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    d.settings.emergency_target = 600;
    d.settings.prepay_share_pct = 0;
    d.buckets.Equities.target_pct_in_category = 100;
    d.cash.push({ id: "ef", name: "EF", role: "emergency", currency: "USD", amount: 0 });
    d.assets.push(WalletFile.instrument({ id: "u", name: "U", category: "equities", bucket: "Equities", currency: "USD", price: 5, target_in_bucket: 50 }),
      WalletFile.instrument({ id: "p", name: "P", category: "equities", bucket: "Equities", currency: "PLN", price: 2, target_in_bucket: 50 }));
    return d;
  };
  const d = zloty(), plan = Plan.contribution(d, 1000);
  const cash = plan.lines.find(l => l.kind === "cash"), buy = (id) => plan.lines.find(l => l.asset_id === id);
  ok("a plan of 1000 PLN puts 600 into the emergency fund first and splits the rest 200 and 200 between the shares, each line in the base currency under `base`",
    plan.amount === 1000 && near(cash.base, 600, 1e-9) && cash.account_id === "ef" && near(buy("u").base, 200, 1e-9) && near(buy("p").base, 200, 1e-9) && plan.lines.length === 3
    && near(Plan.spent(plan), 400, 1e-9), JSON.stringify(plan.lines));
  ok("a purchase is the units its amount buys at the instrument's price in its own currency: 10 shares at 5 USD for 200 PLN, 100 at 2 PLN",
    near(buy("u").units, 10, 1e-9) && buy("u").price === 5 && buy("u").currency === "USD" && near(buy("p").units, 100, 1e-9) && buy("p").price === 2 && buy("p").currency === "PLN");
  Plan.apply(d, plan, "2026-03-02");
  const s = Valuation.summary(d);
  ok("recorded, the cash goes on the account in its own currency, 600 PLN being 150 USD, and the purchases are 10 and 100 units: the wallet then holds the 600 PLN of the fund and 400 of shares",
    near(Number(d.cash[0].amount), 150, 1e-9) && near(d.cash_log[0].amount, 150, 1e-9) && d.transactions.length === 2 && d.transactions.find(t => t.asset_id === "u").quantity === 10
    && d.transactions.find(t => t.asset_id === "p").quantity === 100 && near(s.cash.emergency, 600, 1e-9) && near(s.investments, 400, 1e-9) && opens(d));
  const small = Plan.contribution(zloty(), 100);
  ok("a fund still short says by how much in the base currency, in the wallet's language: 500 zł", small.lines.length === 1 && near(small.lines[0].base, 100, 1e-9)
    && small.notes.some(n => n.includes("500 zł")), small.notes.join(" | "));
  ok("what a plan of the dollar says is in dollars: the same amounts' numbers, the sign $ in English", (() => {
    const x = zloty();
    x.settings.base_currency = "USD";
    return Plan.contribution(x, 100).notes.some(n => n.includes("$") && !n.includes("zł") && !n.includes("€"));
  })());
}

done();
