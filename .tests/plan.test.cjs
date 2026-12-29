// .tests/plan.test.cjs
//
// The contribution calculator (Plan): waterfill, the plan of an amount, recording it, the "what to buy" plan
// of the market view, and a bucket which waits.
//
// In detail, what it holds: The contribution calculator (waterfill, emergency fund, prepayment pot, purchases by target,
// recording the plan, every line checked), the purchases of one category (the market's "what to buy"), what a plan
// spends, and a bucket which waits, and the accounts of the plan of investing: they take part in the split by their targets
// as what they hold (the fund and the pot first put on them), a cash line each after the fund's and the pot's, nothing for an item
// outside the plan, the shares before and after by the key of the item, and the purchases of a category outside the plan.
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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const has = (o, k) => Object.hasOwn(o, k);
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1e6) / 1e6]));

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

// ---------------------------------------------------------------- the accounts of the plan of investing
{
  const { Start, WalletFile, Settings } = core;
  /**
   * The wallet of docs/calculations.md, in euros: equities worth 600 at a target of 50, bonds worth 100 at 30 (both bought), gold worth 300
   * outside the plan (bought, as far as it goes), and an account Savings with 100 in the plan at 20. Every instrument is the whole of
   * its category and of its bucket.
   */
  const made = () => {
    const d = Start.fresh("en", ["equities", "bonds", "metals"]);
    d.settings.prepay_share_pct = 0;
    d.settings.emergency_target = 0;
    const put = (id, category, quantity) => d.assets.push(WalletFile.instrument({ id, name: id.toUpperCase(), category, bucket: Buckets.of(d, category)[0], currency: "EUR",
      price: 10, opening_quantity: quantity, target_in_bucket: 100 }));
    for(const b of Object.values(d.buckets)) b.target_pct_in_category = 100;
    put("world", "equities", 60); put("bondfund", "bonds", 10); put("gold", "metals", 30);
    Object.assign(d.categories.equities, { target_pct: 50, buy: true });
    Object.assign(d.categories.bonds, { target_pct: 30, buy: true });
    Object.assign(d.categories.metals, { target_pct: 0, buy: true, in_plan: false });
    d.cash.push({ id: "savings", name: "Savings", role: "other", currency: "EUR", amount: 100, in_plan: true, target_pct: 20 });
    return d;
  };
  const d = made(), plan = Plan.contribution(d, 400, false, 0);
  const into = (p, id) => p.lines.filter(l => l.asset_id === id || l.account_id === id).reduce((s, l) => s + l.base, 0);
  ok("the example of the docs is a wallet which opens, and the plan holds three items: equities, bonds and the account", opens(d)
    && Settings.planItems(d).filter(i => i.in_plan).map(i => i.id).join() === "equities,bonds,savings");
  ok("an account in the plan takes part in the split on equal terms with the bought categories: of 400, bonds get 260, the account 140 and equities nothing, and each ends on its target",
    near(into(plan, "bondfund"), 260, 1e-6) && near(into(plan, "savings"), 140, 1e-6) && into(plan, "world") === 0, JSON.stringify(plan.lines));
  ok("the account's part is a cash line with its account and its name, before the purchases, and the lines add up to the amount",
    plan.lines.length === 2 && plan.lines[0].kind === "cash" && plan.lines[0].account_id === "savings" && plan.lines[0].label === "Savings" && plan.lines[1].kind === "buy"
    && near(total(plan.lines), 400, 1e-6));
  ok("gold, which is outside the plan, gets nothing though it is bought and has a target given to it in memory", (() => {
    const x = made();
    x.categories.metals.target_pct = 30;
    const p = Plan.contribution(x, 400, false, 0);
    return into(p, "gold") === 0 && JSON.stringify(p.lines) === JSON.stringify(plan.lines);
  })());
  ok("the shares before and after are of the plan, by the keys of its items: 75, 12.5 and 12.5 before, 50, 30 and 20 after; gold is not there",
    same(plan.before_pct, { equities: 75, bonds: 12.5, "account:savings": 12.5 }) && same(round(plan.after_pct), { equities: 50, bonds: 30, "account:savings": 20 }), JSON.stringify(plan));
  ok("an account outside the plan gets nothing, nor does one in it with no target",
    [{ in_plan: false, target_pct: 0 }, { in_plan: true, target_pct: 0 }].every(change => {
      const x = made(); Object.assign(x.cash[0], change);
      const p = Plan.contribution(x, 400, false, 0);
      return !p.lines.some(l => l.kind === "cash") && near(into(p, "bondfund") + into(p, "world"), 400, 1e-6) && into(p, "bondfund") > 260;
    }));
  ok("the account counts as much as it holds: one holding 300 gets nothing of 400 (the common level, 1375, is under its 1500), the bonds 312.5 and the equities 87.5",
    (() => { const x = made(); x.cash[0].amount = 300; const p = Plan.contribution(x, 400, false, 0);
      return into(p, "savings") === 0 && near(into(p, "bondfund"), 312.5, 1e-6) && near(into(p, "world"), 87.5, 1e-6) && near(total(p.lines), 400, 1e-6); })());
  ok("what is bought is the plan's items alone: with no bought category and no account the money has nowhere to go, and the note says no category is bought", (() => {
    const x = made(); x.categories.equities.buy = false; x.categories.bonds.buy = false; x.cash[0].in_plan = false;
    const p = Plan.contribution(x, 400, false, 0);
    return !p.lines.length && p.notes.join() === Texts.tr(x, "note_no_buy_categories");
  })());
  ok("an account with no target takes no part: with no bought category and only such an account in the plan the money has nowhere to go, and the note says that nothing in the plan takes part", (() => {
    const x = made(); x.categories.equities.buy = false; x.categories.bonds.buy = false; x.cash[0].target_pct = 0;
    const p = Plan.contribution(x, 400, false, 0);
    return !p.lines.length && p.notes.join() === Texts.tr(x, "note_plan_nobody") && Texts.tr(x, "note_plan_nobody") !== Texts.tr(x, "note_no_buy_categories");
  })());
  ok("the account alone is enough: with no bought category the account takes the whole amount, and there is no note", (() => {
    const x = made(); x.categories.equities.buy = false; x.categories.bonds.buy = false;
    const p = Plan.contribution(x, 400, false, 0);
    return p.lines.length === 1 && p.lines[0].kind === "cash" && near(p.lines[0].base, 400, 1e-6) && !p.notes.length;
  })());

  ok("a bucket with a limit has a note of the room it has left, counted once the purchases of this plan are made: 20% of the 1450 which equities are then, less the 100 in the bucket, is 190 (before them 40); a bucket with no limit has none", (() => {
    const x = made();
    x.buckets.sandbox = { category: "equities", target_pct_in_category: 0, max_pct_in_category: 20 };
    x.assets.push(WalletFile.instrument({ id: "toy", name: "TOY", category: "equities", bucket: "sandbox", currency: "EUR", price: 10, opening_quantity: 10, target_in_bucket: 0 }));
    const p = Plan.contribution(x, 2000, false, 0), room = (bucket, amount, limit) => Texts.tr(x, "note_bucket_room", { bucket, room: Texts.money(x, amount), limit: Texts.num(x, limit) });
    const bought = p.lines.filter(l => l.kind === "buy" && l.asset_id === "world").reduce((a, l) => a + l.base, 0);
    return near(bought, 750, 1e-6) && p.notes.length === 1 && p.notes[0] === room("sandbox", 190, 20)
      && Plan.contribution(x, 0, false, 0).notes.join() === room("sandbox", 40, 20);
  })());
  ok("two buckets with a limit have a note each, in the order of the buckets (the file's, not the sandbox's first), and the room is never below 0: a bucket over its limit says 0", (() => {
    const x = made();
    x.buckets.sandbox = { category: "equities", target_pct_in_category: 0, max_pct_in_category: 5 };
    x.assets.push(WalletFile.instrument({ id: "toy", name: "TOY", category: "equities", bucket: "sandbox", currency: "EUR", price: 10, opening_quantity: 10, target_in_bucket: 0 }));
    x.buckets[Buckets.of(x, "bonds")[0]].max_pct_in_category = 50;
    const notes = Plan.contribution(x, 400, false, 0).notes;
    const bucket = Buckets.of(x, "bonds")[0];
    const room = (name, amount, limit) => Texts.tr(x, "note_bucket_room", { bucket: name, room: Texts.money(x, amount), limit: Texts.num(x, limit) });
    return notes.length === 2 && notes[0] === room(bucket, 0, 50) && notes[1] === room("sandbox", 0, 5);
  })());
  ok("a bucket which gets purchases of this plan is counted after them too: of 400 put into a bucket at half of its category, the room of a limit of 50% is 50% of the 1000 which equities are then, less the 400, which is 100 (before the purchases it would be 500)", (() => {
    const x = made();
    x.categories.bonds.buy = false; x.cash[0].in_plan = false; // the whole 400 goes into the equities
    x.buckets[Buckets.of(x, "equities")[0]].target_pct_in_category = 50;
    x.buckets.fresh = { category: "equities", target_pct_in_category: 50, max_pct_in_category: 50 };
    x.assets.push(WalletFile.instrument({ id: "fresh", name: "FRESH", category: "equities", bucket: "fresh", currency: "EUR", price: 10, opening_quantity: 0, target_in_bucket: 100 }));
    const p = Plan.contribution(x, 400, false, 0);
    const into = p.lines.filter(l => l.kind === "buy" && l.asset_id === "fresh").reduce((a, l) => a + l.base, 0);
    const said = Texts.tr(x, "note_bucket_room", { bucket: "fresh", room: Texts.money(x, 100), limit: Texts.num(x, 50) });
    return near(into, 400, 1e-6) && p.notes.filter(n => n === said).length === 1 && p.notes.length === 2; // the other note says the first bucket waits
  })());

  ok("a bucket which holds something and gets the purchases of two of its instruments at once is counted with all of it: what it held and both purchases (80% of what equities are then, less the 100 it held and what went into it)", (() => {
    const x = made();
    x.categories.bonds.buy = false; x.cash[0].in_plan = false; // the whole 400 goes into the equities
    x.buckets[Buckets.of(x, "equities")[0]].target_pct_in_category = 50;
    x.buckets.mixed = { category: "equities", target_pct_in_category: 50, max_pct_in_category: 80 };
    for(const [id, units] of [["m1", 10], ["m2", 0]]) x.assets.push(WalletFile.instrument({ id, name: id.toUpperCase(), category: "equities", bucket: "mixed", currency: "EUR", price: 10, opening_quantity: units, target_in_bucket: 50 }));
    const p = Plan.contribution(x, 400, false, 0), buys = p.lines.filter(l => l.kind === "buy");
    const into = (ids) => buys.filter(l => ids.includes(l.asset_id)).reduce((a, l) => a + l.base, 0);
    const room = 0.8 * (Valuation.categoryValues(x).equities + into(["world", "m1", "m2"])) - (100 + into(["m1", "m2"]));
    const said = Texts.tr(x, "note_bucket_room", { bucket: "mixed", room: Texts.money(x, room), limit: Texts.num(x, 80) });
    return near(into(["world", "m1", "m2"]), 400, 1e-6) && into(["m1"]) > 0 && into(["m2"]) > 0 && room > 0 && p.notes.filter(n => n === said).length === 1;
  })());

  // the order: the emergency fund, the prepayment pot, then the plan
  {
    const x = made();
    x.settings.emergency_target = 300; x.settings.prepay_share_pct = 25;
    x.mortgage.amount = 100000;
    x.cash.push({ id: "ef", name: "Fund", role: "emergency", currency: "EUR", amount: 0, in_plan: false, target_pct: 0 },
      { id: "pot", name: "Pot", role: "prepay", currency: "EUR", amount: 0, in_plan: false, target_pct: 0 });
    const p = Plan.contribution(x, 1000, true);
    ok("the emergency fund comes first, then the prepayment pot from what is left, then the plan: the account of the plan, then the purchases",
      p.lines.map(l => l.kind === "cash" ? l.account_id : l.kind).join() === "ef,pot,savings,buy,buy" && near(p.lines[0].base, 300, 1e-6) && near(p.lines[1].base, 175, 1e-6)
      && near(total(p.lines), 1000, 1e-6), JSON.stringify(p.lines.map(l => [l.kind, l.account_id, l.base])));
  }
  {
    // the account of the fund is in the plan too: the plan sees it as the fund has filled it
    const x = Start.fresh("en", ["equities"]);
    x.settings.emergency_target = 300; x.settings.prepay_share_pct = 0;
    x.buckets.Equities.target_pct_in_category = 100;
    x.assets.push(WalletFile.instrument({ id: "w", name: "W", category: "equities", bucket: "Equities", currency: "EUR", price: 10, opening_quantity: 60, target_in_bucket: 100 }));
    Object.assign(x.categories.equities, { target_pct: 50, buy: true });
    x.cash.push({ id: "ef", name: "Fund", role: "emergency", currency: "EUR", amount: 0, in_plan: true, target_pct: 50 });
    const p = Plan.contribution(x, 700, true);
    ok("an emergency account which is in the plan too is seen after the fund has filled it: 300 into the fund, then 350 more on the account and 50 on equities, which end level (650 each)",
      p.lines.map(l => l.account_id ?? l.asset_id).join() === "ef,ef,w" && near(p.lines[0].base, 300, 1e-6) && near(p.lines[1].base, 350, 1e-6) && near(p.lines[2].base, 50, 1e-6)
      && near(p.after_pct["account:ef"], 50, 1e-6) && near(p.after_pct.equities, 50, 1e-6), JSON.stringify(p.lines.map(l => [l.kind, l.account_id ?? l.asset_id, l.base])));
  }

  // recording
  {
    const x = made();
    x.cash[0].currency = "PLN"; x.settings.fx = { PLN: 4 };
    x.cash[0].amount = 400; // 100 euros
    const p = Plan.contribution(x, 400, false, 0), line = p.lines.find(l => l.kind === "cash");
    Plan.apply(x, p, "2026-11-20");
    ok("recorded, the account's line goes on it in its own currency: 140 euros are 560 zloty, and the wallet opens",
      near(line.base, 140, 1e-6) && near(Number(x.cash[0].amount), 400 + 560, 1e-6) && x.cash_log.at(-1).amount === 560 && opens(x) && x.transactions.length === 1);
  }

  // the purchases of one category
  {
    const x = made();
    const p = Plan.purchases(x, "metals", 300);
    ok("the purchases of a category outside the plan are bought whole, as the market view asks: 300 into the gold, no account takes a part",
      p.lines.length === 1 && p.lines[0].kind === "buy" && p.lines[0].asset_id === "gold" && near(p.lines[0].base, 300, 1e-6) && !p.lines.some(l => l.kind === "cash"), JSON.stringify(p.lines));
    const e = Plan.purchases(x, "equities", 300);
    ok("and no account of the plan takes a part in the purchases of one which is in it either", e.lines.every(l => l.kind !== "cash") && near(total(e.lines), 300, 1e-6));
    x.categories.metals.buy = false;
    ok("a frozen category, in the plan or not, is bought nothing of", !Plan.purchases(x, "metals", 300).lines.length);
    ok("the shares of the purchases of a category are of the category alone in the plan: gold is 100% of itself and the rest stands outside, counted as before",
      Plan.purchases(made(), "metals", 300).before_pct.metals === 300 / 1000 * 100 && !has(Plan.purchases(made(), "metals", 300).before_pct, "account:savings"));
    const before = JSON.stringify(x);
    Plan.purchases(x, "equities", 100);
    ok("the purchases of a category change nothing in the wallet, the plan's accounts and categories included", JSON.stringify(x) === before);
  }
}

done();
