// .tests/format.test.cjs
//
// The data file's format: its version, the migration of older files, the ids given on
// opening, the values a file is refused for, and a record of every key the current
// version knows. A new or removed key fails here until WalletFile.FORMAT is raised, a
// migration added and SHAPE updated.
//
// In detail, what it holds: The file's version and keys, a new instrument's keys, ids given on opening, migrations (a
// file of version 7 gets the bonds' keys, empty; one of version 8 loses its years of bonds and gets a kind of series and
// rates, empty, one of version 9 gets a currency of the purchase, none, and each is worth what it was), files refused
// for values the app cannot use, dates the calendar does not have, remembered periods, the kind of series and the rates
// of a bond, the currency of the purchase, a rate which is none refused in the words of a share, the version
// docs/format.md names is the current one, the file with its numbers and text kept by a round trip, old category ids
// migrated, a file of version 10 which gets a currency of null for each transaction, the refusals of a currency of a
// price, the parts of a project (a file of version 12 gets all three, one of version 13 gets the emergency fund between the two
// parts it had, with a list of its own, the loan too where an account of the prepayment pot or the home fund needs it; a list of
// them is refused for what is no list, no known part or a part twice, and a part out of the list may hold nothing: an account of a
// role which needs it, the target and the expenses of the emergency fund too, each refusal naming the place and the part, in every
// language; the budget a file lacks is given to a project which keeps the emergency fund and is 0 for one which does not).
// The plan of investing in a file: a file of version 19 opens with every category in the plan and no account, and is worth what it was; the keys
// `in_plan` and `target_pct` given on opening and refused for a value which is none or for a target outside the plan.
// Run: tonka test fortress_wallet   (or: node .tests/format.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { Buckets, Cash, I18N, Instruments, Mortgage, Parts, Plan, Transactions, Valuation, WalletFile, WalletHistory } = loadCore();
const text = readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8");
const example = () => WalletFile.parse(text);

const { ok, done, near } = require("./check.cjs");

// ---------------------------------------------------------------- the current format
const VERSION = 20;
const words = (s) => s.split(" ");
const SHAPE = {
  file: words("version settings categories parts buckets assets transactions cash cash_log house mortgage history strategy_notes "
    + "prices fx_history fx_asked"),
  settings: words("language theme price_api_key base_currency fx emergency_target monthly_expenses net_income "
    + "prepay_share_pct min_prepayment alt_safe_yield_pct drift_alert_pp stale_days"),
  category: words("target_pct buy in_plan"),
  bucket: words("category target_pct_in_category max_pct_in_category"),
  asset: words("id name ticker price_symbol price_asked category bucket currency opening_quantity bought paid price "
    + "target_in_bucket price_updated unit alert_price maturity bond_kind bond_rates paid_currency quote_units"),
  price_asked: words("days"),
  fx_asked: words("from to currencies"),
  transaction: words("id date asset_id type quantity price currency fee note"),
  cash: words("id name role currency amount in_plan target_pct"),
  cash_log: words("id date account_id amount note own"),
  house: words("purchase_price value deposit_paid deposit_date deed_date"),
  mortgage: words("amount rate_pct term_months first_payment_date bank_payment prepayment_fee_pct fixed_months variable_rate_pct variable_fee_pct default_mode events"),
  event: words("id date type amount interest principal fee_pct mode note"),
  snapshot: words("date investments cash house_equity mortgage net_worth cat_equities cat_metals cat_bonds"),
};

/** Every key of the wallet that its part of the format does not know. */
function unknown(d) {
  const parts = [
    ["file", [d]], ["settings", [d.settings]], ["category", Object.values(d.categories)],
    ["bucket", Object.values(d.buckets)], ["asset", d.assets], ["transaction", d.transactions], ["cash", d.cash],
    ["cash_log", d.cash_log], ["house", [d.house]], ["mortgage", [d.mortgage]], ["event", d.mortgage.events],
    ["snapshot", d.history], ["price_asked", d.assets.map(a => a.price_asked)], ["fx_asked", d.fx_asked ? [d.fx_asked] : []],
  ];
  return [...new Set(parts.flatMap(([part, items]) =>
    items.flatMap(item => Object.keys(item).filter(k => !SHAPE[part].includes(k)).map(k => `${part}.${k}`))))];
}

const HOW = "the format changed: raise WalletFile.FORMAT, add a migration, update SHAPE";
const PARTS = ["cash", "emergency", "loan"];
const LISTS = [0, 1, 2, 3, 4, 5, 6, 7].map(mask => PARTS.filter((id, i) => mask >> i & 1)); // every list of parts, in the app's order
/** What a list of parts of version 13 becomes in version 14: the emergency fund joins, between the two. */
const PARTS_OF = { "": ["emergency"], cash: ["cash", "emergency"], loan: ["emergency", "loan"], "cash,loan": ["cash", "emergency", "loan"] };
ok("this test describes the current version", WalletFile.FORMAT === VERSION, HOW);
ok("the example declares the current version", JSON.parse(text).version === VERSION);
/** The version of the format a document (docs/format.md) says is the current one: the number after "now" in the row of `version`. */
const docVersion = (doc) => Number(/\| `version` \|[^|\n]*\(now (\d+)[;)]/.exec(doc)?.[1]);
ok("docs/format.md names the current version", docVersion(readFileSync(path.join(APP, "docs", "format.md"), "utf8")) === WalletFile.FORMAT, HOW);
ok("the search for the version docs/format.md names reads the number of the row of `version`, and finds a stale one",
  docVersion("| `version` | the version of this format (now 7; a file without it is 1) |\n| `settings` | (now 9) |") === 7
  && docVersion("| `version` | no number |") !== 8);
// the example is public: a real key must never reach it
ok("the example carries no price service key", JSON.parse(text).settings.price_api_key === "");
{
  const raw = JSON.parse(text);
  ok("the example holds only known keys", !unknown(raw).length, `${unknown(raw).join(", ")} – ${HOW}`);
  const d = example();
  Cash.add(d, "emergency", 10);
  Transactions.add(d, "webg", "buy", 1, 13);
  Plan.apply(d, Plan.contribution(d, 5000));
  d.mortgage.events.push(Mortgage.nextPaymentEvent(d.mortgage));
  Cash.add(d, "prepay", 2000);
  Mortgage.bookPayment(d);
  Mortgage.bookStatement(d, { amount: 1000, interest: 700, principal: 300 });
  Mortgage.bookPrepayment(d, { amount: 1000, feePct: 1, mode: "reduce_term", fromPot: true });
  Mortgage.deleteEvents(d, [d.mortgage.events[0].id]);
  Instruments.add(d, { name: "New", bucket: "fortress", currency: "EUR" });
  Instruments.save(d, d.assets.map(a => ({ ...a, delete: false })));
  Cash.record(d, { accountId: "home", amount: 5 });
  Transactions.remove(d, [d.transactions.at(-1).id]);
  Buckets.save(d, "equities", [{ old: "fortress", name: "fortress", share: 90 }, { old: "sandbox", name: "sandbox", share: 10 }]);
  WalletHistory.upsertSnapshot(d);
  ok("saving adds only known keys", !unknown(d).length, `${unknown(d).join(", ")} – ${HOW}`);
  const fresh = WalletFile.normalize({});
  ok("a new wallet holds only known keys", !unknown(fresh).length, `${unknown(fresh).join(", ")} – ${HOW}`);
  const missing = SHAPE.asset.filter(k => k !== "maturity" && d.assets.some(a => !(k in a)));
  ok("every instrument has every key of the format", !missing.length, missing.join(", "));
  const made = WalletFile.instrument({ name: "New", category: "equities", bucket: "fortress" });
  const keys = SHAPE.asset.filter(k => k !== "maturity");
  ok("a new instrument is made with every key of the format and no other",
    Object.keys(made).sort().join() === keys.sort().join(), Object.keys(made).join(", "));
  const another = WalletFile.instrument({ name: "Other", category: "equities", bucket: "fortress" });
  ok("a new instrument has the day and the price of its purchase, neither known, no currency of the purchase, no kind of series and no rates, and a new wallet no years of bonds",
    made.bought === null && made.paid === null && made.paid_currency === null && made.bond_kind === null && JSON.stringify(made.bond_rates) === "[]"
    && made.bond_rates !== another.bond_rates && !("bond_years" in fresh), JSON.stringify([made.bought, made.paid, made.paid_currency, made.bond_kind, made.bond_rates, fresh.bond_years]));
  ok("a new instrument has a quotation of 1 unit: its prices are in the units it is held in", made.quote_units === 1 && another.quote_units === 1 && fresh.assets.every(a => a.quote_units === 1));
  ok("with nothing remembered as asked about, each in a place of its own", JSON.stringify(made.price_asked) === "{}"
    && JSON.stringify(another.price_asked) === "{}" && made.price_asked !== another.price_asked,
    JSON.stringify([made.price_asked, another.price_asked]));
  const added = example();
  Instruments.add(added, { name: "New", bucket: "fortress", currency: "EUR" });
  ok("so is one added to a wallet, and a new wallet remembers no rates asked about",
    JSON.stringify(added.assets.at(-1).price_asked) === "{}" && fresh.fx_asked === null, JSON.stringify(added.assets.at(-1)));
}

// ---------------------------------------------------------------- ids of what is deleted by them
{
  const raw = JSON.parse(text);
  const paid = (amount, id) => ({ ...(id === undefined ? {} : { id }), date: "2027-03-01", type: "payment", amount });
  raw.mortgage.events = [paid(1), paid(2), paid(3, null), paid(4, ""), paid(5, "kept")];
  const moved = { date: "2026-11-01", account_id: "home", amount: 1 };
  raw.cash_log = [moved, { ...moved, id: "mine" }, moved];
  const d = WalletFile.parse(JSON.stringify(raw));
  const ids = [...d.mortgage.events, ...d.cash_log].map(x => x.id);
  ok("an event of the loan or a cash movement without an id gets one on opening",
    ids.every(id => typeof id === "string" && id) && new Set(ids).size === ids.length, JSON.stringify(ids));
  ok("the ids a file has stay", d.mortgage.events[4].id === "kept" && d.cash_log[1].id === "mine");
  ok("and stay through saving and opening",
    WalletFile.serialize(WalletFile.parse(WalletFile.serialize(d))) === WalletFile.serialize(d));
  Mortgage.deleteEvents(d, [d.mortgage.events[0].id]);
  ok("deleting one such event deletes it alone", d.mortgage.events.map(e => e.amount).join() === "2,3,4,5",
    d.mortgage.events.map(e => e.amount).join());
}
{
  const raw = JSON.parse(text);
  const bought = (quantity, id) => ({ ...(id === undefined ? {} : { id }), date: "2026-11-01", asset_id: "webg", type: "buy",
    quantity, price: 1 });
  raw.transactions = [bought(1, ""), bought(2, null), bought(3), bought(4, "twice"), bought(5, "twice")];
  raw.cash.push({ name: "none" }, { id: "", name: "empty" }, { id: null, name: "null" }, { id: "emergency", name: "twice" });
  const d = WalletFile.parse(JSON.stringify(raw));
  const ids = [...d.transactions.slice(0, 3), ...d.cash.slice(3, 6)].map(x => x.id);
  ok("a transaction with an empty id and a cash account without one get one on opening",
    ids.every(id => typeof id === "string" && id) && new Set(ids).size === ids.length, JSON.stringify(ids));
  ok("ids which are there twice stay as they are", d.transactions[3].id === "twice" && d.transactions[4].id === "twice"
    && d.cash[0].id === "emergency" && d.cash[6].id === "emergency");
  Transactions.remove(d, [d.transactions[0].id]);
  ok("removing one such transaction removes it alone", d.transactions.map(t => t.quantity).join() === "2,3,4,5",
    d.transactions.map(t => t.quantity).join());
}

// ---------------------------------------------------------------- older and newer files
{
  const old = () => ({
    categories: { equities: { target_pct: 100, buy: true } },
    buckets: {
      core: { category: "equities", auto: true, target_pct_in_category: 100 },
      hand: { category: "equities", auto: false, target_pct_in_category: 40, max_pct_in_category: 10 },
    },
    assets: [
      { id: "a", name: "A", category: "equities", bucket: "core", currency: "EUR", opening_quantity: 2, price: 10,
        target_in_bucket: 100, fractional: false },
      { id: "b", name: "B", category: "equities", bucket: "hand", currency: "EUR", opening_quantity: 1, price: 5,
        target_in_bucket: 0, fractional: true },
    ],
  });
  const d = WalletFile.parse(JSON.stringify(old()));
  ok("a file without a version is brought to the current one", d.version === VERSION);
  ok("the automatic and fractional settings are dropped",
    Object.values(d.buckets).every(b => !("auto" in b)) && d.assets.every(a => !("fractional" in a)));
  ok("a manual bucket's unused share is dropped, its limit kept",
    !("target_pct_in_category" in d.buckets.hand) && d.buckets.hand.max_pct_in_category === 10);
  ok("the migrated shares add up", !Buckets.badShares(d.buckets).length);
  ok("quantities, prices and percentages stay", Valuation.summary(d).investments === 25 && d.assets[0].target_in_bucket === 100);
  const again = WalletFile.parse(WalletFile.serialize(d));
  ok("opening a migrated file changes nothing more", WalletFile.serialize(again) === WalletFile.serialize(d));
  ok("the version is written first", WalletFile.serialize(d).startsWith(`{\n  "version": ${VERSION},`));
  ok("an older file gets an empty place for the key", d.settings.price_api_key === "");
  ok("an older file follows the system's theme", d.settings.theme === "system");
  const dark = WalletFile.parse(JSON.stringify({ ...old(), version: 4, settings: { theme: "dark" } }));
  ok("a chosen theme survives opening and saving", WalletFile.parse(WalletFile.serialize(dark)).settings.theme === "dark");
  const keyed = WalletFile.parse(JSON.stringify({ ...old(), version: VERSION, settings: { price_api_key: "abc" } }));
  ok("a key survives opening and saving", WalletFile.parse(WalletFile.serialize(keyed)).settings.price_api_key === "abc");
  ok("the key of a file older than version 19 does not: it is the old service's, whatever the version", [2, 9, 18].every(version =>
    WalletFile.parse(JSON.stringify({ ...old(), version, settings: { price_api_key: "abc" } })).settings.price_api_key === ""));
  const five = old();
  five.version = 5;
  five.settings = { fx: { USD: 1.1 }, fx_yahoo: { USD: "EURUSD=X" }, salaries_per_year: 14, prepay_share_pct: 30 };
  five.assets[0].yahoo = "A.DE";
  const six = WalletFile.parse(JSON.stringify(five));
  ok("version 6 drops the Yahoo symbols and the salaries a year", !("yahoo" in six.assets[0])
    && !("fx_yahoo" in six.settings) && !("salaries_per_year" in six.settings));
  ok("and keeps everything else as it was", six.settings.fx.USD === 1.1 && six.settings.prepay_share_pct === 30
    && six.assets[0].target_in_bucket === 100 && six.buckets.hand.target_pct_in_category === 40);
  ok("version 7 adds the places for what was asked about, empty", six.version === VERSION && six.fx_asked === null
    && six.assets.every(a => JSON.stringify(a.price_asked) === "{}"), JSON.stringify([six.fx_asked, six.assets]));
  const before = JSON.parse(text);
  before.version = 6;
  delete before.fx_asked;
  before.bond_years = { PLN: { 2025: 3 } };
  for(const a of before.assets) { delete a.price_asked; delete a.bought; delete a.paid; delete a.paid_currency; delete a.bond_kind; delete a.bond_rates; }
  before.prices = { webg: { "2026-01-02": [null, 13] } };
  before.fx_history = { "2026-01-02": { USD: 1.1 } };
  const opened = WalletFile.parse(JSON.stringify(before));
  const { version, fx_asked, assets, ...rest } = opened;
  const { version: was, assets: instruments, ...others } = before;
  ok("a file of version 6 opens with them, and with those of the later versions, and is otherwise what it was, but for the years of bonds, which go",
    version === VERSION && was === 6 && fx_asked === null && assets.every(a => JSON.stringify(a.price_asked) === "{}")
    && assets.every(a => a.bought === null && a.paid === null && a.paid_currency === null && a.bond_kind === null && JSON.stringify(a.bond_rates) === "[]") && !("bond_years" in rest)
    && JSON.stringify(assets.map(({ price_asked, bought, paid, paid_currency, bond_kind, bond_rates, ...a }) => a)) === JSON.stringify(instruments)
    && Object.keys(others).filter(k => k !== "bond_years").every(k => JSON.stringify(rest[k]) === JSON.stringify(others[k])),
    JSON.stringify([fx_asked, assets[0]]));
  // version 8 gives the bonds' keys, empty, and changes nothing else
  const seven = JSON.parse(text);
  seven.version = 7;
  delete seven.bond_years;
  for(const a of seven.assets) { delete a.bought; delete a.paid; delete a.paid_currency; delete a.bond_kind; delete a.bond_rates; }
  const eight = WalletFile.parse(JSON.stringify(seven));
  const { version: now, assets: grown, ...kept } = eight;
  const { version: then, assets: plain, ...same } = seven;
  ok("a file of version 7 opens in the current version with no year of bonds, a purchase unknown for every instrument and no currency of it, kind of series or rates, and is otherwise "
    + "what it was", now === VERSION && then === 7 && !("bond_years" in kept)
    && grown.every(a => a.bought === null && a.paid === null && a.paid_currency === null && a.bond_kind === null && JSON.stringify(a.bond_rates) === "[]")
    && JSON.stringify(grown.map(({ bought, paid, paid_currency, bond_kind, bond_rates, ...a }) => a)) === JSON.stringify(plain)
    && JSON.stringify(kept) === JSON.stringify(same), JSON.stringify([now, grown[0]]));
  // a file of version 8: the years of bonds go, the kind of series and the rates are there, empty; it is worth what it was
  const eightFile = JSON.parse(text);
  eightFile.version = 8;
  eightFile.bond_years = { PLN: { 2024: 5, 2025: -2 }, EUR: {} };
  for(const a of eightFile.assets) { delete a.paid_currency; delete a.bond_kind; delete a.bond_rates; delete a.quote_units; }
  eightFile.assets.push({ id: "edo", name: "EDO0134", ticker: "", price_symbol: "", price_asked: {}, category: "bonds", bucket: "bonds", currency: "PLN",
    opening_quantity: 10, bought: "2024-01-01", paid: 100, price: 108, target_in_bucket: 0, price_updated: "2026-11-25", unit: "pcs", alert_price: null });
  const nine = WalletFile.parse(JSON.stringify(eightFile));
  const { version: v9, assets: grown9, ...kept9 } = nine;
  const { version: v8, assets: plain9, bond_years: gone8, ...same9 } = eightFile;
  ok("a file of version 8 opens in the current version without its years of bonds, with a kind of series, rates and a currency of the purchase for every instrument, empty, and is otherwise what it was",
    v9 === VERSION && v8 === 8 && !("bond_years" in nine) && grown9.length === plain9.length && grown9.every(a => a.bond_kind === null && a.paid_currency === null && JSON.stringify(a.bond_rates) === "[]" && a.quote_units === 1)
    && JSON.stringify(grown9.map(({ paid_currency, bond_kind, bond_rates, quote_units, ...a }) => a)) === JSON.stringify(plain9) && JSON.stringify(kept9) === JSON.stringify(same9),
    JSON.stringify([v9, grown9.at(-1)]));
  const worth8 = Valuation.summary(WalletFile.parse(JSON.stringify({ ...eightFile, bond_years: {} })));
  ok("and is worth what it was: no rate, so the price entered holds for every bond, the one with a series in its name too, and no hint about it is new",
    JSON.stringify(Valuation.summary(nine)) === JSON.stringify(worth8) && Valuation.summary(nine).positions.every(p => p.counted === false && p.price === Number(nine.assets.find(a => a.id === p.id).price))
    && nine.assets.find(a => a.id === "edo").bond_kind === null);
  // a file of version 9: every instrument gets a currency of its purchase, null (the instrument's own), and is worth what it was
  const nineFile = JSON.parse(text);
  nineFile.version = 9;
  for(const a of nineFile.assets) delete a.paid_currency;
  const ten = WalletFile.parse(JSON.stringify(nineFile));
  const { version: v10, assets: grown10, ...kept10 } = ten;
  const { version: v9b, assets: plain10, ...same10 } = nineFile;
  ok("a file of version 9 opens in the current version with a currency of the purchase of null for every instrument, and is otherwise what it was",
    v10 === VERSION && v9b === 9 && grown10.length === plain10.length && grown10.every(a => a.paid_currency === null)
    && JSON.stringify(grown10.map(({ paid_currency, ...a }) => a)) === JSON.stringify(plain10) && JSON.stringify(kept10) === JSON.stringify(same10), JSON.stringify(grown10[0]));
  const worth = (d) => JSON.stringify([Valuation.summary(d).net_worth, Valuation.summary(d).categories, Valuation.summary(d).positions.map(p => [p.id, p.price, p.quantity, p.value_base])]);
  ok("and is worth what it was, and writing it and reading it again changes nothing", worth(ten) === worth(example())
    && WalletFile.serialize(WalletFile.parse(WalletFile.serialize(ten))) === WalletFile.serialize(ten));
  // a file of version 10: every transaction gets a currency of its price, null (the instrument's own), and is worth what it was
  const withTrades = JSON.parse(text);
  withTrades.transactions = [{ id: "t1", date: "2026-01-02", asset_id: "gpc", type: "buy", quantity: 1, price: 100, fee: 1, note: "" },
    { id: "t2", date: "2026-02-03", asset_id: "nke", type: "sell", quantity: 1, price: 90, fee: 0, note: "x" }];
  const tenFile = structuredClone(withTrades);
  tenFile.version = 10;
  const eleven = WalletFile.parse(JSON.stringify(tenFile));
  const { version: v11, transactions: grown11, ...kept11 } = eleven;
  const { version: v10b, transactions: plain11, ...same11 } = tenFile;
  ok("a file of version 10 opens in the current version with a currency of null for every transaction, and is otherwise what it was",
    v11 === VERSION && v10b === 10 && grown11.length === 2 && grown11.every(t => t.currency === null)
    && JSON.stringify(grown11.map(({ currency, ...t }) => t)) === JSON.stringify(plain11) && JSON.stringify(kept11) === JSON.stringify(same11), JSON.stringify(grown11[0]));
  ok("a file of version 10 is worth what it was after opening, and writing it and reading it again changes nothing", JSON.stringify(Valuation.summary(eleven)) === JSON.stringify(Valuation.summary(WalletFile.parse(JSON.stringify({ ...withTrades, transactions: plain11 }))))
    && WalletFile.serialize(WalletFile.parse(WalletFile.serialize(eleven))) === WalletFile.serialize(eleven));
  // a file of version 11: the currency the wallet counts in is the euro, as it was, and it is worth what it was
  const elevenFile = JSON.parse(text);
  elevenFile.version = 11;
  delete elevenFile.settings.base_currency;
  const twelve = WalletFile.parse(JSON.stringify(elevenFile));
  const { version: v12, settings: grown12, ...kept12 } = twelve;
  const { version: v11b, settings: plain12, ...same12 } = elevenFile;
  ok("a file of version 11 opens in the current version with the euro as its base currency, and is otherwise what it was",
    v12 === VERSION && v11b === 11 && grown12.base_currency === "EUR"
    && JSON.stringify(Object.fromEntries(Object.entries(grown12).filter(([key]) => key !== "base_currency"))) === JSON.stringify(plain12)
    && JSON.stringify(kept12) === JSON.stringify(same12), JSON.stringify(grown12));
  ok("a file of version 11 is worth what it was after opening, in every figure, and writing it and reading it again changes nothing",
    worth(twelve) === worth(example()) && JSON.stringify(Valuation.summary(twelve)) === JSON.stringify(Valuation.summary(example()))
    && WalletFile.serialize(WalletFile.parse(WalletFile.serialize(twelve))) === WalletFile.serialize(twelve));
  // a file of version 12: it keeps both parts of a project, as it was one whole, and is worth what it was
  const twelveFile = JSON.parse(text);
  twelveFile.version = 12;
  delete twelveFile.parts;
  const thirteen = WalletFile.parse(JSON.stringify(twelveFile));
  const { version: v13, parts: grown13, ...kept13 } = thirteen;
  const { version: v12b, ...same13 } = twelveFile;
  ok("a file of version 12 opens in the current version keeping all three parts, cash, emergency and loan, and is otherwise what it was",
    v13 === VERSION && v12b === 12 && JSON.stringify(grown13) === '["cash","emergency","loan"]' && JSON.stringify(kept13) === JSON.stringify(same13),
    JSON.stringify(grown13));
  ok("a file of version 12 holding no account and no home still gets all three parts: the migration asks nothing", (() => {
    const bare = JSON.parse(text);
    bare.version = 12;
    delete bare.parts;
    bare.cash = [];
    bare.cash_log = [];
    bare.house = { purchase_price: 0, value: 0, deposit_paid: 0, deed_date: null };
    bare.mortgage = { amount: 0, rate_pct: 0, term_months: 360, first_payment_date: null, bank_payment: null, prepayment_fee_pct: 1, default_mode: "reduce_term", events: [] };
    return JSON.stringify(WalletFile.parse(JSON.stringify(bare)).parts) === '["cash","emergency","loan"]';
  })());
  ok("a file of version 12 is worth what it was after opening, in every figure, and writing it and reading it again changes nothing",
    JSON.stringify(Valuation.summary(thirteen)) === JSON.stringify(Valuation.summary(example())) && worth(thirteen) === worth(example())
    && WalletFile.serialize(WalletFile.parse(WalletFile.serialize(thirteen))) === WalletFile.serialize(thirteen));
  ok("a file of the current version without the key opens keeping all three parts, and a new wallet keeps all three", (() => {
    const raw = JSON.parse(text);
    delete raw.parts;
    return raw.version === VERSION && JSON.stringify(WalletFile.parse(JSON.stringify(raw)).parts) === '["cash","emergency","loan"]'
      && JSON.stringify(WalletFile.normalize({ version: VERSION }).parts) === '["cash","emergency","loan"]';
  })());
  ok("an empty list of parts is a project of none, kept through writing and reading", (() => {
    const d = WalletFile.normalize({ version: VERSION, parts: [], cash: [] });
    return JSON.stringify(WalletFile.parse(WalletFile.serialize(d)).parts) === "[]" && !WalletFile.check(d).length;
  })());
  ok("each list of parts, in the order of the app, is kept through writing and reading", LISTS.every(list => {
    const d = WalletFile.normalize({ version: VERSION, parts: list, cash: [
      ...(list.includes("cash") ? [{ id: "a", name: "A", role: "other", currency: "EUR", amount: 1 }] : []),
      ...(list.includes("emergency") ? [{ id: "e", name: "E", role: "emergency", currency: "EUR", amount: 1 }] : [])] });
    return JSON.stringify(WalletFile.parse(WalletFile.serialize(d)).parts) === JSON.stringify(list);
  }));

  // a file of version 13: it keeps the emergency fund, as it kept it before, and is worth what it was
  const lists13 = [[], ["cash"], ["loan"], ["cash", "loan"]];
  /** A file of version 13 of the example which keeps the parts of `list` and holds nothing of the others (made by hand, as the example's accounts are of all three roles). */
  const file13 = (list, withLoanAccounts = false) => {
    const raw = JSON.parse(text);
    raw.version = 13;
    raw.parts = list;
    raw.cash = list.includes("cash") ? raw.cash.filter(c => withLoanAccounts || (c.role !== "prepay" && c.role !== "home")) : [];
    raw.cash_log = [];
    if(!list.includes("loan")) {
      raw.house = { purchase_price: 0, value: 0, deposit_paid: 0, deed_date: null };
      raw.mortgage = { amount: 0, rate_pct: 0, term_months: 360, first_payment_date: null, bank_payment: null, prepayment_fee_pct: 1, default_mode: "reduce_term", events: [] };
    }
    return raw;
  };
  // the day of the deposit is what version 16 gives a home, empty, whatever the file: not a change of what the file said
  const without = (raw) => {
    const { version, parts, house, mortgage, ...rest } = raw;
    const { deposit_date, ...home } = house;
    const { fixed_months, variable_rate_pct, variable_fee_pct, ...loan } = mortgage; // what versions 16 and 18 give a home and a loan
    return JSON.stringify({ ...rest, house: home, mortgage: loan });
  };
  ok("a file of version 13 opens keeping the emergency fund, in the app's order between the parts it had, whatever the list it had: none, cash, loan or both, and is otherwise what it was", lists13.every(list => {
    const raw = file13(list), opened = WalletFile.parse(JSON.stringify(raw));
    return opened.version === VERSION && JSON.stringify(opened.parts) === JSON.stringify(PARTS_OF[list.join()]) && without(opened) === without(raw);
  }));
  ok("a file of version 13 which lists its parts in another order, or twice-named ones, is not tidied up by the migration: the emergency fund goes before the loan where there is one, and the refusal of a part twice stands", (() => {
    const raw = file13(["cash", "loan"]);
    raw.parts = ["loan", "cash"];
    const opened = WalletFile.parse(JSON.stringify(raw));
    const twice = file13(["cash", "loan"]);
    twice.parts = ["cash", "cash", "loan"];
    let said = "";
    try { WalletFile.parse(JSON.stringify(twice)); } catch(e) { said = e.message; }
    return JSON.stringify(opened.parts) === '["emergency","loan","cash"]' && said.includes("parts[1]");
  })());
  ok("a file of version 13 which names the emergency fund already is not given it twice", (() => {
    const raw = file13(["cash", "loan"]);
    raw.parts = ["cash", "emergency", "loan"];
    return JSON.stringify(WalletFile.parse(JSON.stringify(raw)).parts) === '["cash","emergency","loan"]';
  })());
  ok("a file of version 13 without the list keeps all three parts, and with an account of the prepayment pot or of the home fund and no loan keeps the loan too, empty, so that the account is where it was: nothing else of the file changes", (() => {
    const raw = file13(["cash", "loan"]);
    delete raw.parts;
    const lacking = file13(["cash"], true);
    const opened = WalletFile.parse(JSON.stringify(lacking));
    const plain = file13(["cash"]);
    return JSON.stringify(WalletFile.parse(JSON.stringify(raw)).parts) === '["cash","emergency","loan"]'
      && JSON.stringify(opened.parts) === '["cash","emergency","loan"]' && without(opened) === without(lacking) && !opened.mortgage.amount && !Parts.holds(opened, "loan") === false
      && JSON.stringify(WalletFile.parse(JSON.stringify(plain)).parts) === '["cash","emergency"]';
  })());
  ok("a file of version 13 is worth what it was after opening, in every figure, for every list of parts it could have, and writing it and reading it again changes nothing", lists13.every(list => {
    const raw = file13(list, true), opened = WalletFile.parse(JSON.stringify(raw)), back = WalletFile.parse(WalletFile.serialize(opened));
    const asNow = JSON.parse(JSON.stringify(raw)); asNow.version = VERSION; asNow.parts = opened.parts;
    return JSON.stringify(Valuation.summary(opened)) === JSON.stringify(Valuation.summary(WalletFile.parse(JSON.stringify(asNow)))) && WalletFile.serialize(back) === WalletFile.serialize(opened);
  }));
  ok("the migration of version 13 has a list of its own: where the list of the parts the app knows has changed since, it still gives what it gave, the emergency fund and, for an account which needs it, the loan", (() => {
    const later = loadCore();
    later.Parts.ids = Object.freeze(["cash", "loan", "garden"]);
    const a = later.WalletFile.normalize(file13(["cash", "loan"])), b = later.WalletFile.normalize(file13(["cash"], true));
    return JSON.stringify(a.parts) === '["cash","emergency","loan"]' && JSON.stringify(b.parts) === '["cash","emergency","loan"]';
  })());
  // a file of version 14: every instrument gets how many units a quotation covers, 1 (its prices were always in the units it is held in), and is worth what it was
  const fourteen = JSON.parse(text);
  fourteen.version = 14;
  for(const a of fourteen.assets) delete a.quote_units;
  const fifteen = WalletFile.parse(JSON.stringify(fourteen));
  {
    const { version: v15, assets: grown15, ...kept15 } = fifteen;
    const { version: v14, assets: plain15, ...same15 } = fourteen;
    ok("a file of version 14 opens in the current version with a quotation of 1 unit for every instrument, and is otherwise what it was",
      v15 === VERSION && v14 === 14 && grown15.length > 0 && grown15.length === plain15.length && grown15.every(a => a.quote_units === 1)
      && JSON.stringify(grown15.map(({ quote_units, ...a }) => a)) === JSON.stringify(plain15) && JSON.stringify(kept15) === JSON.stringify(same15), JSON.stringify(grown15[0]));
    const summed = (d) => JSON.stringify([Valuation.summary(d).net_worth, Valuation.summary(d).categories, Valuation.summary(d).positions.map(p => [p.id, p.price, p.quantity, p.value_base])]);
    ok("a file of version 14 is worth what it was after opening, and writing it and reading it again changes nothing", summed(fifteen) === summed(example())
      && WalletFile.serialize(WalletFile.parse(WalletFile.serialize(fifteen))) === WalletFile.serialize(fifteen));
    ok("a file of any older version gets the quotation of 1 unit too, whatever step it begins at", [1, 5, 9, 12, 13, 14].every(version => {
      const raw = JSON.parse(text);
      raw.version = version;
      for(const a of raw.assets) delete a.quote_units;
      return WalletFile.parse(JSON.stringify(raw)).assets.every(a => a.quote_units === 1);
    }));
    ok("a file which has a quotation of its own keeps it: the migration gives the default and takes nothing back", (() => {
      const raw = JSON.parse(text);
      raw.version = 14;
      raw.assets[0].quote_units = 31.1034768;
      const opened = WalletFile.parse(JSON.stringify(raw));
      return opened.assets[0].quote_units === 31.1034768 && opened.assets.slice(1).every(a => a.quote_units === 1);
    })());
  }
  // a file of version 15: the home gets the day its deposit was paid, null (counted from always, as it was)
  {
    const raw15 = JSON.parse(text);
    raw15.version = 15;
    delete raw15.house.deposit_date;
    const opened = WalletFile.parse(JSON.stringify(raw15));
    const { version: v16, house: home16, ...kept16 } = opened;
    const { version: v15, house: home15, ...same16 } = raw15;
    ok("a file of version 15 opens in the current version with the day of the deposit empty, and is otherwise what it was",
      v16 === VERSION && v15 === 15 && home16.deposit_date === null && JSON.stringify({ ...home16, deposit_date: undefined }) === JSON.stringify({ ...home15, deposit_date: undefined })
      && JSON.stringify(kept16) === JSON.stringify(same16), JSON.stringify(home16));
    ok("a file of version 15 is worth what it was after opening, today and on every day of its history",
      JSON.stringify(Valuation.summary(opened)) === JSON.stringify(Valuation.summary(example()))
      && ["2026-01-01", "2026-06-15", "2026-11-25"].every(day => JSON.stringify(Valuation.houseState(opened, day)) === JSON.stringify(Valuation.houseState(example(), day))));
    ok("a file of any older version gets the day of the deposit empty too, whatever step it begins at, a file with no home included", [1, 5, 9, 12, 13, 14, 15].every(version => {
      const raw = JSON.parse(text);
      raw.version = version;
      delete raw.house.deposit_date;
      for(const a of raw.assets) delete a.quote_units;
      const bare = JSON.parse(JSON.stringify(raw));
      delete bare.house;
      return WalletFile.parse(JSON.stringify(raw)).house.deposit_date === null && WalletFile.parse(JSON.stringify(bare)).house.deposit_date === null;
    }));
    ok("a file which has a day of the deposit keeps it: the migration gives the default and takes nothing back", (() => {
      const raw = JSON.parse(text);
      raw.version = 15;
      raw.house.deposit_date = "2026-03-02";
      return WalletFile.parse(JSON.stringify(raw)).house.deposit_date === "2026-03-02";
    })());
  }
  // a file of version 16: every movement of the cash log says whether it is money from outside (`own`); the import of the XTB export's
  // movements are, but for the deposits, inside the broker's account
  {
    const raw16 = JSON.parse(text);
    raw16.version = 16;
    const mine = { date: "2026-01-02", account_id: "emergency", amount: 5, note: "gift" };
    raw16.cash_log = [
      { id: "m1", ...mine }, { id: "xtb-1", ...mine, note: "Deposit" }, { id: "xtb-2", ...mine, note: "Stock purchase: NKE.US" },
      { id: "xtb-3", ...mine, note: "Dividend: NKE.US" }, { id: "xtb-4", ...mine, note: "Free funds interest" }, { id: "xtb-5", ...mine, note: "Deposit: x" },
      { id: "m2", ...mine, note: "Dividend: mine" }, { id: "mine-xtb-6", ...mine, note: "Stock purchase" },
    ];
    const opened = WalletFile.parse(JSON.stringify(raw16));
    const own = Object.fromEntries(opened.cash_log.map(l => [l.id, l.own]));
    ok("a file of version 16 opens with the movements of the cash log as money from outside, but those an XTB import brought in whose type is no deposit",
      opened.version === VERSION && JSON.stringify(own) === JSON.stringify({ m1: true, "xtb-1": true, "xtb-2": false, "xtb-3": false, "xtb-4": false, "xtb-5": true, m2: true, "mine-xtb-6": true }), JSON.stringify(own));
    const { version: v17, cash_log: log17, ...kept17 } = opened;
    const { version: v16, cash_log: log16, ...same17 } = raw16;
    ok("and is otherwise what it was: the movements keep every key they had, and the file is worth what it was",
      v17 === VERSION && v16 === 16 && JSON.stringify(log17.map(({ own, ...l }) => l)) === JSON.stringify(log16) && JSON.stringify(kept17) === JSON.stringify(same17)
      && Valuation.summary(opened).net_worth === Valuation.summary(example()).net_worth);
    ok("a file of any older version gets the movements' `own` too, a movement which has it keeps it, and a file with no cash log opens", [1, 9, 15, 16].every(version => {
      const raw = JSON.parse(JSON.stringify(raw16));
      raw.version = version;
      raw.cash_log[0].own = false;
      const d = WalletFile.parse(JSON.stringify(raw));
      const bare = JSON.parse(text);
      bare.version = version;
      delete bare.cash_log;
      return d.cash_log.every(l => typeof l.own === "boolean") && d.cash_log[0].own === false && WalletFile.parse(JSON.stringify(bare)).cash_log.length === 0;
    }));
    ok("a file of the current version whose movements lack `own` opens with it true: the key is filled in where a file lacks it", (() => {
      const raw = JSON.parse(JSON.stringify(raw16));
      raw.version = VERSION;
      const d = WalletFile.parse(JSON.stringify(raw));
      return d.cash_log.length === 8 && d.cash_log.every(l => l.own === true);
    })());
    ok("the step is its own: a later list of the import's types does not change what a file of version 16 gives", (() => {
      const d = WalletFile.parse(JSON.stringify(raw16));
      return d.cash_log.find(l => l.id === "xtb-1").own === true && d.cash_log.find(l => l.id === "xtb-2").own === false;
    })());
  }
  // a file of version 17: the loan has its fixed period, the rate after it and the fee after it, none for a loan a file had
  {
    const NEW = ["fixed_months", "variable_rate_pct", "variable_fee_pct"];
    const raw17 = JSON.parse(text);
    raw17.version = 17;
    for(const k of NEW) delete raw17.mortgage[k];
    const opened = WalletFile.parse(JSON.stringify(raw17));
    ok("a file of version 17 opens with the fixed period, the rate after it and the fee after it empty: one rate and one fee to the end, as the loan had",
      opened.version === VERSION && NEW.every(k => opened.mortgage[k] === null), JSON.stringify(opened.mortgage));
    ok("and is otherwise what it was: every other key of the loan, the schedule it gives to the grosz and the file's worth", (() => {
      const { fixed_months, variable_rate_pct, variable_fee_pct, ...rest } = opened.mortgage;
      return JSON.stringify(rest) === JSON.stringify(raw17.mortgage) && JSON.stringify(Mortgage.run(opened.mortgage).rows.map(({ rate_pct, ...r }) => r))
        === JSON.stringify(Mortgage.run(raw17.mortgage).rows.map(({ rate_pct, ...r }) => r)) && Valuation.summary(opened).net_worth === Valuation.summary(example()).net_worth;
    })());
    ok("a file of any older version gets the three too, one which has them keeps them, and one with the loan an empty object opens with them empty", [1, 9, 16, 17].every(version => {
      const raw = JSON.parse(JSON.stringify(raw17));
      raw.version = version;
      raw.mortgage.fixed_months = 60;
      raw.mortgage.variable_rate_pct = 4.5;
      const d = WalletFile.parse(JSON.stringify(raw));
      const bare = JSON.parse(JSON.stringify(raw17));
      bare.version = version;
      bare.mortgage = {};
      const e = WalletFile.parse(JSON.stringify(bare));
      return d.mortgage.fixed_months === 60 && d.mortgage.variable_rate_pct === 4.5 && d.mortgage.variable_fee_pct === null && NEW.every(k => e.mortgage[k] === null);
    }));
    ok("a file of the current version without the three opens with them empty: the keys are filled in where a file lacks them", (() => {
      const raw = JSON.parse(JSON.stringify(raw17));
      raw.version = VERSION;
      const d = WalletFile.parse(JSON.stringify(raw));
      return NEW.every(k => d.mortgage[k] === null);
    })());
    ok("a file with a fixed period, opened and written again, is the same file: the three keys are written", (() => {
      const raw = JSON.parse(text);
      Object.assign(raw.mortgage, { fixed_months: 60, variable_rate_pct: 4.5, variable_fee_pct: 2 });
      const once = WalletFile.serialize(WalletFile.parse(JSON.stringify(raw)));
      return once === WalletFile.serialize(WalletFile.parse(once)) && JSON.parse(once).mortgage.fixed_months === 60 && JSON.parse(once).mortgage.variable_fee_pct === 2;
    })());
  }
  // a file of version 18: the symbols are those of the price service EODHD (CODE.EXCHANGE), what was asked about is forgotten, and so is the old service's key
  {
    const NOW = { "NKE": "NKE.US", "BRK-B": "BRK-B.US", "nke": "NKE.US", "WEBN.DEX": "WEBN.XETRA", "webn.dex": "WEBN.XETRA", "GALP.LIS": "GALP.LS",
      "ABC.FRK": "ABC.F", "VOD.LON": "", "NKE.US": "", "A.B.DEX": "", "TOOLONGSYMBOLNAME": "", "": "" };
    const raw18 = JSON.parse(text);
    raw18.version = 18;
    raw18.settings.price_api_key = "OLDSERVICEKEY1";
    // made-up stored prices, rates and an instrument's own price: they must come out as they went in
    raw18.prices = { webg: { "2026-03-02": [10.5, 11.25], "2026-03-03": [null, 11.5] }, gold: { "2026-03-02": [null, 2345.68] } };
    raw18.fx_history = { "2026-03-02": { USD: 1.08, PLN: 4.31 } };
    const equities = raw18.assets.filter(a => a.category === "equities");
    const symbols = Object.keys(NOW);
    equities.forEach((a, i) => { a.price_symbol = symbols[i % symbols.length]; a.price_asked = { weekly: ["2025-01-06", "2026-03-10"], daily: ["2026-03-02", "2026-03-10"] }; });
    const asset = (r, id) => r.assets.find(a => a.id === id);
    asset(raw18, "gold").price_symbol = "GOLD";
    asset(raw18, "gold").price_asked = { metal: ["2025-01-06", "2026-03-10"] };
    asset(raw18, "silver").price_symbol = "";
    const opened = WalletFile.parse(JSON.stringify(raw18));
    // the same file as one of the current version which has nothing to turn: no old key, nothing remembered
    const current = JSON.parse(JSON.stringify(raw18));
    current.version = VERSION;
    current.settings.price_api_key = "";
    for(const a of current.assets) a.price_asked = {};
    ok("a file of version 18 opens with the symbol of each instrument turned into one of EODHD: none with an ending is of the United States, .DEX is .XETRA, .LIS is .LS, .FRK is .F, in capitals, and any other empty",
      equities.every((a, i) => asset(opened, a.id).price_symbol === NOW[symbols[i % symbols.length]]) && opened.version === VERSION,
      JSON.stringify(equities.map(a => [a.price_symbol, asset(opened, a.id).price_symbol])));
    ok("a metal of the list has the symbol of its metal, whatever it was, none included; a metal of one's own is an instrument like another",
      asset(opened, "gold").price_symbol === "XAUUSD.FOREX" && asset(opened, "silver").price_symbol === "XAGUSD.FOREX" && (() => {
        const own = JSON.parse(JSON.stringify(raw18));
        Object.assign(asset(own, "gold"), { ticker: "XPT", price_symbol: "PLAT" });
        return asset(WalletFile.parse(JSON.stringify(own)), "gold").price_symbol === "PLAT.US";
      })());
    ok("what was asked about is forgotten, for every instrument, whatever kinds it had", opened.assets.every(a => JSON.stringify(a.price_asked) === "{}"));
    ok("the key of the old service is gone: it is another company's, and goes to no other", opened.settings.price_api_key === "");
    ok("a file of version 18 with no key, an empty one or none at all, forgets what was asked about all the same", [undefined, ""].every(key => {
      const raw = JSON.parse(JSON.stringify(raw18));
      if(key === undefined) delete raw.settings.price_api_key;
      else raw.settings.price_api_key = key;
      const d = WalletFile.parse(JSON.stringify(raw));
      return d.assets.every(a => JSON.stringify(a.price_asked) === "{}") && d.settings.price_api_key === "";
    }));
    ok("every other key is as it was, to the byte: the stored prices, the rates, the history, the price of every instrument, the transactions", (() => {
      const strip = (d) => { const c = JSON.parse(JSON.stringify(d)); delete c.version; delete c.settings.price_api_key; for(const a of c.assets) { delete a.price_symbol; delete a.price_asked; } return JSON.stringify(c); };
      return strip(opened) === strip(WalletFile.parse(JSON.stringify(current)))
        && JSON.stringify(opened.prices) === JSON.stringify(raw18.prices) && JSON.stringify(opened.fx_history) === JSON.stringify(raw18.fx_history)
        && JSON.stringify(opened.history) === JSON.stringify(raw18.history)
        && JSON.stringify(opened.assets.map(a => [a.price, a.price_updated])) === JSON.stringify(raw18.assets.map(a => [a.price, a.price_updated]));
    })());
    ok("and it is worth what it was in everything it counts: the summary, with each position, and the history rebuilt from the stored prices", (() => {
      const before = WalletFile.parse(JSON.stringify(current));
      // every figure of the summary and of each position, the symbol and what was asked left out: they are what the step changes
      const numbers = (d) => {
        const c = JSON.parse(JSON.stringify(d));
        WalletHistory.rebuild(c, "2026-03-01");
        const { positions, ...totals } = Valuation.summary(d);
        return JSON.stringify([totals, positions.map(({ price_symbol, price_asked, ...p }) => p), c.history]);
      };
      return numbers(opened) === numbers(before) && Valuation.summary(opened).net_worth > 0;
    })());
    ok("a file of any older version goes through the step too, the Polish id of the metals included", [1, 9, 17, 18].every(version => {
      const raw = JSON.parse(JSON.stringify(raw18));
      raw.version = version;
      if(version < 17) delete raw.cash_log;
      for(const a of raw.assets) if(a.category === "metals") a.category = "kruszce";
      raw.categories = { akcje: raw.categories.equities, kruszce: raw.categories.metals, bonds: raw.categories.bonds };
      for(const a of raw.assets) if(a.category === "equities") a.category = "akcje";
      for(const b of Object.values(raw.buckets)) b.category = { equities: "akcje", metals: "kruszce" }[b.category] ?? b.category;
      const d = WalletFile.parse(JSON.stringify(raw));
      return asset(d, "gold").price_symbol === "XAUUSD.FOREX" && asset(d, "silver").price_symbol === "XAGUSD.FOREX" && d.settings.price_api_key === "";
    }));
    ok("a file of the current version is not turned again: its key, its symbols and what it remembers stay", (() => {
      const raw = JSON.parse(text);
      raw.settings.price_api_key = "MYOWNKEY12345";
      Object.assign(asset(raw, "webg"), { price_symbol: "WEBN.XETRA", price_asked: { days: ["2026-03-02", "2026-03-10"] } });
      Object.assign(asset(raw, "wosc"), { price_symbol: "NKE" }); // no longer a symbol, but the file's own
      const d = WalletFile.parse(JSON.stringify(raw));
      return d.settings.price_api_key === "MYOWNKEY12345" && asset(d, "webg").price_symbol === "WEBN.XETRA" && asset(d, "wosc").price_symbol === "NKE"
        && JSON.stringify(asset(d, "webg").price_asked) === JSON.stringify({ days: ["2026-03-02", "2026-03-10"] });
    })());
    ok("a file of version 18 whose symbol is no text is refused as before, naming the place, and a file with no assets or settings opens", (() => {
      const raw = JSON.parse(JSON.stringify(raw18));
      raw.assets[0].price_symbol = 5;
      let message = "";
      try { WalletFile.parse(JSON.stringify(raw)); } catch(e) { message = e.message; }
      const bare = { version: 18 };
      return message.includes("assets[0].price_symbol") && WalletFile.parse(JSON.stringify(bare)).version === VERSION
        && WalletFile.parse(JSON.stringify({ version: 18, settings: {}, assets: [] })).settings.price_api_key === "";
    })());
  }
  // a file of version 19: every category is in the plan of investing, no cash account is, and it is worth what it was
  {
    const raw19 = JSON.parse(text);
    raw19.version = 19;
    for(const cat of Object.values(raw19.categories)) delete cat.in_plan;
    for(const acc of raw19.cash) { delete acc.in_plan; delete acc.target_pct; }
    raw19.categories.metals.target_pct = 12.5; // targets which do not add up to 100 stay as they are
    const opened = WalletFile.parse(JSON.stringify(raw19)), now = JSON.parse(text);
    ok("a file of version 19 opens with every category in the plan and no cash account in it, with a target of 0 for each account, and the targets as they were",
      opened.version === VERSION && Object.values(opened.categories).every(c => c.in_plan === true)
      && opened.cash.length === 3 && opened.cash.every(a => a.in_plan === false && a.target_pct === 0)
      && Object.entries(opened.categories).every(([k, c]) => c.target_pct === raw19.categories[k].target_pct && c.buy === raw19.categories[k].buy));
    ok("and is otherwise what it was: nothing else changes, the investments and the net worth are the same, and the plan holds the three categories, no account",
      (() => {
        const same = WalletFile.parse(JSON.stringify(now));
        const strip = (d) => { const c = JSON.parse(JSON.stringify(d)); for(const x of Object.values(c.categories)) delete x.in_plan; for(const a of c.cash) { delete a.in_plan; delete a.target_pct; } c.categories.metals.target_pct = 12.5; return JSON.stringify(c); };
        const worth = (d) => { const s = Valuation.summary(d); return [s.investments, s.cash_total, s.net_worth]; };
        return strip(opened) === strip(same) && JSON.stringify(worth(opened)) === JSON.stringify(worth(same))
          && Valuation.planRows(opened).map(r => r.kind + ":" + r.id).join() === "category:equities,category:metals,category:bonds";
      })());
    ok("a file of version 19 which holds a category or an account of an odd kind is refused as it was, naming the place, and a file with no categories or accounts opens", (() => {
      const odd = JSON.parse(JSON.stringify(raw19));
      odd.categories.metals = 5;
      let message = "";
      try { WalletFile.parse(JSON.stringify(odd)); } catch(e) { message = e.message; }
      const bare = WalletFile.parse(JSON.stringify({ version: 19 }));
      return message.includes("categories.metals") && Object.values(bare.categories).every(c => c.in_plan === true) && bare.cash.length === 0;
    })());
    ok("a file of any older version goes through the step too: its categories come into the plan and its accounts stay out", [1, 9, 18, 19].every(version => {
      const raw = JSON.parse(JSON.stringify(raw19));
      raw.version = version;
      const d = WalletFile.parse(JSON.stringify(raw));
      return Object.values(d.categories).every(c => c.in_plan === true) && d.cash.every(a => a.in_plan === false && a.target_pct === 0);
    }));
    ok("a file with the keys of the plan is read as it stands: one category outside the plan with a target of 0 and an account in it with a target, and written back the same", (() => {
      const raw = JSON.parse(text);
      raw.categories.metals.in_plan = false;
      raw.categories.metals.target_pct = 0;
      raw.categories.equities.target_pct = 60;
      raw.cash[0].in_plan = true;
      raw.cash[0].target_pct = 25;
      const d = WalletFile.parse(JSON.stringify(raw));
      return d.categories.metals.in_plan === false && d.categories.metals.target_pct === 0 && d.cash[0].in_plan === true && d.cash[0].target_pct === 25
        && JSON.parse(WalletFile.serialize(d)).cash[0].target_pct === 25 && JSON.parse(WalletFile.serialize(d)).categories.metals.in_plan === false;
    })());
    ok("a category whose id begins with account: is refused naming it, as the key of an account in the plan begins so; one which only holds the word, or begins with accounts, opens", (() => {
      const ask = (id) => { const raw = JSON.parse(text); raw.categories[id] = { target_pct: 0, buy: false, in_plan: true }; try { WalletFile.parse(JSON.stringify(raw)); return ""; } catch(e) { return e.message; } };
      return ask("account:savings").includes("categories.account:savings") && ask("account:").includes("categories.account:")
        && ask("accounts").length === 0 && ask("my-account:x").length === 0 && ask("Account:x").length === 0;
    })());
    ok("a file without the keys of the plan, of the current version, gets the defaults: a category is in the plan, an account is not, with a target of 0", (() => {
      const raw = JSON.parse(text);
      for(const cat of Object.values(raw.categories)) delete cat.in_plan;
      for(const acc of raw.cash) { delete acc.in_plan; delete acc.target_pct; }
      const d = WalletFile.parse(JSON.stringify(raw));
      return Object.values(d.categories).every(c => c.in_plan === true) && d.cash.every(a => a.in_plan === false && a.target_pct === 0);
    })());
  }
  ok("a file of version 12 or older goes through both steps: the list of cash and loan, then the emergency fund between them", [1, 6, 11, 12].every(version => {
    const raw = file13(["cash", "loan"], true);
    raw.version = version;
    delete raw.parts;
    if(version < 12) delete raw.settings.base_currency;
    return JSON.stringify(WalletFile.parse(JSON.stringify(raw)).parts) === '["cash","emergency","loan"]';
  }));

  // the budget a file lacks is for the project which keeps the emergency fund
  ok("a file which lacks the target and the monthly expenses is given 10000 and 1650 where the project keeps the emergency fund, and 0 and 0 where it does not, and opens either way", LISTS.every(list => {
    const raw = { version: VERSION, parts: list, cash: [] };
    const d = WalletFile.parse(JSON.stringify(raw)), kept = list.includes("emergency");
    return d.settings.emergency_target === (kept ? 10000 : 0) && d.settings.monthly_expenses === (kept ? 1650 : 0) && d.settings.net_income === 2600 && !WalletFile.check(d).length;
  }));
  ok("a file with no list of parts and no budget keeps all three parts and is given the budget; the budget a file has stays, whatever the project keeps", (() => {
    const d = WalletFile.normalize({ version: VERSION });
    const own = WalletFile.normalize({ version: VERSION, parts: ["cash"], settings: { emergency_target: 0, monthly_expenses: 0 } });
    const dear = WalletFile.normalize({ version: VERSION, parts: ["loan"], settings: { emergency_target: 7, monthly_expenses: 3 } });
    return d.settings.emergency_target === 10000 && d.settings.monthly_expenses === 1650 && own.settings.emergency_target === 0 && dear.settings.emergency_target === 7 && dear.settings.monthly_expenses === 3;
  })());
  ok("the base currency of the wallet, each of the three, is kept through writing and reading", ["EUR", "USD", "PLN"].every(currency => {
    const d = example();
    d.settings.base_currency = currency;
    return WalletFile.parse(WalletFile.serialize(d)).settings.base_currency === currency;
  }));
  ok("a file of the current version without the key opens in euros, and a new wallet counts in euros", (() => {
    const raw = JSON.parse(text);
    delete raw.settings.base_currency;
    return raw.version === VERSION && WalletFile.parse(JSON.stringify(raw)).settings.base_currency === "EUR" && WalletFile.normalize({ version: VERSION }).settings.base_currency === "EUR";
  })());
  ok("a transaction made without the key in memory counts as one with none: the file opens", (() => {
    const d = WalletFile.parse(JSON.stringify(withTrades));
    delete d.transactions[0].currency;
    return !WalletFile.check(d).length;
  })());
  ok("a transaction of the current version keeps a currency of the wallet through writing and reading, and one of its own currency is no key of its own", (() => {
    const d = WalletFile.parse(JSON.stringify(withTrades));
    d.transactions[0].currency = "PLN";
    const back = WalletFile.parse(WalletFile.serialize(d));
    return back.transactions[0].currency === "PLN" && back.transactions[1].currency === null;
  })());
  ok("a file of version 9 which still holds the years of bonds is not migrated again, and the years are not read", (() => {
    const kept = JSON.parse(text);
    kept.bond_years = { PLN: { 2025: 1 } };
    const opened = WalletFile.parse(JSON.stringify(kept));
    return opened.version === VERSION && JSON.stringify(Valuation.summary(opened)) === JSON.stringify(Valuation.summary(example()));
  })());
  const again8 = WalletFile.parse(WalletFile.serialize(eight));
  ok("and writing it and reading it again changes nothing", WalletFile.serialize(again8) === WalletFile.serialize(eight)
    && WalletFile.serialize(WalletFile.parse(WalletFile.serialize(nine))) === WalletFile.serialize(nine));
  const asking = JSON.parse(text);
  asking.assets[0].price_asked = { days: ["2025-01-06", "2026-03-10"] };
  asking.assets[1].price_asked = { days: ["0001-01-01", "2028-02-29"] };
  delete asking.assets[2].price_asked;
  asking.fx_asked = { from: "2026-03-10", to: "2026-03-10", currencies: ["USD", "PLN"] };
  const read = WalletFile.parse(JSON.stringify(asking));
  const written = WalletFile.parse(WalletFile.serialize(read));
  ok("what a file remembers as asked about opens and survives saving; an instrument without the key remembers nothing",
    JSON.stringify(written.assets.slice(0, 3).map(a => a.price_asked))
      === JSON.stringify([asking.assets[0].price_asked, asking.assets[1].price_asked, {}])
    && JSON.stringify(written.fx_asked) === JSON.stringify(asking.fx_asked), JSON.stringify(written.fx_asked));
  const unsaid = JSON.parse(text);
  delete unsaid.fx_asked;
  let filled;
  try { filled = WalletFile.parse(JSON.stringify(unsaid)).fx_asked; } catch(e) { filled = e.message; }
  ok("a file of the current version without fx_asked opens with it empty",
    unsaid.version === VERSION && filled === null, String(filled));
  const current = { ...old(), version: VERSION };
  ok("a current file is not migrated again", "target_pct_in_category" in WalletFile.normalize(current).buckets.hand);
  for(const [name, version] of [["a newer", VERSION + 1], ["a broken", "two"], ["a zero", 0]]) {
    let refused = false;
    try { WalletFile.parse(JSON.stringify({ ...old(), version })); } catch(e) { refused = /version|format/i.test(e.message); }
    ok(`${name} version is refused`, refused);
  }
}

// ---------------------------------------------------------------- values the app cannot use
{
  /** The refusal's text for the example with one change made, or null when it opens. */
  function refusal(change) {
    const raw = JSON.parse(text);
    change(raw);
    try { WalletFile.parse(JSON.stringify(raw)); return null; }
    catch(e) { return e.message; }
  }
  /** A transaction of the example's Genuine Parts, with the keys of a file as it is written, some changed. */
  const trade = (more) => ({ id: "t1", date: "2026-01-02", asset_id: "gpc", type: "buy", quantity: 1, price: 100, currency: null, fee: 0, note: "", ...more });
  const cases = [
    ["a price that is no number", (r) => { r.assets[0].price = "abc"; }, "assets[0].price"],
    ["a negative price", (r) => { r.assets[0].price = -5; }, "assets[0].price"],
    ["a quantity beyond any number", (r) => { r.assets[1].opening_quantity = "1e999"; }, "assets[1].opening_quantity"],
    ["an exchange rate of 0", (r) => { r.settings.fx.USD = 0; }, "settings.fx.USD"],
    ["an exchange rate that is text", (r) => { r.settings.fx.USD = "x"; }, "settings.fx.USD"],
    ["instruments that are no list", (r) => { r.assets = {}; }, "assets"],
    ["an instrument that is no object", (r) => { r.assets[0] = 7; }, "assets[0]"],
    ["a name that is an object", (r) => { r.assets[0].name = { nodeType: 1 }; }, "assets[0].name"],
    ["notes that are no text", (r) => { r.strategy_notes = 42; }, "strategy_notes"],
    ["an id used twice", (r) => { r.assets[1].id = r.assets[0].id; }, "assets[1].id"],
    ["an instrument named __proto__", (r) => { r.assets[0].id = "__proto__"; }, "assets[0].id"],
    ["a bucket named constructor", (r) => { r.buckets.constructor = { category: "equities" }; }, "buckets.constructor"],
    ["prices kept under __proto__", (r) => { r.prices = JSON.parse('{"__proto__": {}}'); }, "prices.__proto__"],
    ["a transaction without a date", (r) => { r.transactions = [{ id: "t", asset_id: "webg", type: "buy", quantity: 1, price: 1, date: "yesterday" }]; }, "transactions[0].date"],
    ["an unknown transaction type", (r) => { r.transactions = [{ id: "t", asset_id: "webg", type: "gift", quantity: 1, date: "2026-01-01" }]; }, "transactions[0].type"],
    ["a stored price that is no pair", (r) => { r.prices = { webg: { "2026-01-02": 13 } }; }, "prices.webg.2026-01-02"],
    ["a mortgage event of no kind", (r) => { r.mortgage.events = [{ date: "2027-01-01", type: "gift", amount: 1 }]; }, "mortgage.events[0].type"],
    // dates of the pattern, but not of the calendar
    ["a transaction on 30 February", (r) => { r.transactions = [{ id: "t", asset_id: "webg", type: "buy", quantity: 1, date: "2026-02-30" }]; }, "transactions[0].date"],
    ["a cash movement in a 13th month", (r) => { r.cash_log = [{ date: "2026-13-45", account_id: "home", amount: 1 }]; }, "cash_log[0].date"],
    ["a cash movement whose own is no yes or no", (r) => { r.cash_log = [{ id: "m", date: "2026-01-02", account_id: "home", amount: 1, note: "", own: "yes" }]; }, "cash_log[0].own"],
    ["a category whose in_plan is no yes or no", (r) => { r.categories.metals.in_plan = "yes"; }, "categories.metals.in_plan"],
    ["a cash account whose in_plan is no yes or no", (r) => { r.cash[0].in_plan = 1; }, "cash[0].in_plan"],
    ["a category outside the plan with a target above 0", (r) => { r.categories.metals.in_plan = false; r.categories.metals.target_pct = 15; }, "categories.metals.target_pct"],
    ["a cash account outside the plan with a target above 0", (r) => { r.cash[1].in_plan = false; r.cash[1].target_pct = 5; }, "cash[1].target_pct"],
    ["a cash account with a target above 100", (r) => { r.cash[0].in_plan = true; r.cash[0].target_pct = 101; }, "cash[0].target_pct"],
    ["a cash account with a target below 0", (r) => { r.cash[0].in_plan = true; r.cash[0].target_pct = -1; }, "cash[0].target_pct"],
    ["a cash account with a target that is text", (r) => { r.cash[0].in_plan = true; r.cash[0].target_pct = "much"; }, "cash[0].target_pct"],
    ["a deed signed on 31 April", (r) => { r.house.deed_date = "2026-04-31"; }, "house.deed_date"],
    ["a fixed period which is no whole number of payments", (r) => { r.mortgage.fixed_months = 12.5; }, "mortgage.fixed_months"],
    ["a fixed period of 0 payments", (r) => { r.mortgage.fixed_months = 0; }, "mortgage.fixed_months"],
    ["a fixed period longer than the term", (r) => { r.mortgage.fixed_months = Number(r.mortgage.term_months) + 1; }, "mortgage.fixed_months"],
    ["a rate after the fixed period over 100", (r) => { r.mortgage.fixed_months = 12; r.mortgage.variable_rate_pct = 101; }, "mortgage.variable_rate_pct"],
    ["a rate after a fixed period which is not there", (r) => { r.mortgage.fixed_months = null; r.mortgage.variable_rate_pct = 4; }, "mortgage.variable_rate_pct"],
    ["a fee after the fixed period below 0", (r) => { r.mortgage.variable_fee_pct = -1; }, "mortgage.variable_fee_pct"],
    ["a deposit paid on 31 April", (r) => { r.house.deposit_date = "2026-04-31"; }, "house.deposit_date"],
    ["a deposit paid on a day that is text", (r) => { r.house.deposit_date = "last spring"; }, "house.deposit_date"],
    ["a first payment on day 0", (r) => { r.mortgage.first_payment_date = "2027-03-00"; }, "mortgage.first_payment_date"],
    ["a mortgage event on 29 February of a common year", (r) => { r.mortgage.events = [{ date: "2027-02-29", type: "payment", amount: 1 }]; }, "mortgage.events[0].date"],
    ["a price dated in month 0", (r) => { r.assets[0].price_updated = "2026-00-10"; }, "assets[0].price_updated"],
    ["a maturity on 32 January", (r) => { r.assets[0].maturity = "2030-01-32"; }, "assets[0].maturity"],
    // what bonds cost and earned
    ["a purchase on 30 February", (r) => { r.assets[0].bought = "2026-02-30"; }, "assets[0].bought"],
    ["a purchase on a day that is text", (r) => { r.assets[0].bought = "yesterday"; }, "assets[0].bought"],
    ["a purchase on a day that is a number", (r) => { r.assets[0].bought = 20260102; }, "assets[0].bought"],
    ["a price paid that is no number", (r) => { r.assets[0].paid = "abc"; }, "assets[0].paid"],
    ["a negative price paid", (r) => { r.assets[0].paid = -1; }, "assets[0].paid"],
    ["a price paid that is a list", (r) => { r.assets[0].paid = []; }, "assets[0].paid"],
    // how many units of an instrument the price service's price covers: a number above 0, at most a million
    ["a quotation of 0 units", (r) => { r.assets[0].quote_units = 0; }, "assets[0].quote_units"],
    ["a quotation of a negative number of units", (r) => { r.assets[0].quote_units = -31.1034768; }, "assets[0].quote_units"],
    ["a quotation of units which is text", (r) => { r.assets[0].quote_units = "abc"; }, "assets[0].quote_units"],
    ["a quotation of units written as a text", (r) => { r.assets[0].quote_units = "31.1034768"; }, "assets[0].quote_units"],
    ["a quotation of units which is an empty text", (r) => { r.assets[0].quote_units = ""; }, "assets[0].quote_units"],
    ["a quotation of units which is null, as a file holds NaN and Infinity", (r) => { r.assets[0].quote_units = null; }, "assets[0].quote_units"],
    ["a quotation of units which is a list", (r) => { r.assets[0].quote_units = [1]; }, "assets[0].quote_units"],
    ["a quotation of units which is an object", (r) => { r.assets[0].quote_units = { 1: 1 }; }, "assets[0].quote_units"],
    ["a quotation of units which is true", (r) => { r.assets[0].quote_units = true; }, "assets[0].quote_units"],
    ["a quotation of more than a million units", (r) => { r.assets[0].quote_units = 1000000.5; }, "assets[0].quote_units"],
    // what a bond is: the kind of its series and the rates of its periods
    ["a kind of series which is none", (r) => { r.assets[0].bond_kind = "XYZ"; }, "assets[0].bond_kind"],
    ["a kind in small letters", (r) => { r.assets[0].bond_kind = "edo"; }, "assets[0].bond_kind"],
    ["a kind which is an empty text", (r) => { r.assets[0].bond_kind = ""; }, "assets[0].bond_kind"],
    ["a kind that is a number", (r) => { r.assets[0].bond_kind = 5; }, "assets[0].bond_kind"],
    ["a kind that is a list", (r) => { r.assets[0].bond_kind = ["EDO"]; }, "assets[0].bond_kind"],
    ["a kind named after a property of every object", (r) => { r.assets[0].bond_kind = "constructor"; }, "assets[0].bond_kind"],
    ["a currency of the purchase which is none", (r) => { r.assets[0].paid_currency = "XYZ"; }, "assets[0].paid_currency"],
    ["a currency of the purchase of the wallet in small letters", (r) => { r.assets[0].paid_currency = "usd"; }, "assets[0].paid_currency"],
    ["a currency of the purchase which is an empty text", (r) => { r.assets[0].paid_currency = ""; }, "assets[0].paid_currency"],
    ["a currency of the purchase which is a number", (r) => { r.assets[0].paid_currency = 5; }, "assets[0].paid_currency"],
    ["a currency of the purchase which is a list", (r) => { r.assets[0].paid_currency = ["USD"]; }, "assets[0].paid_currency"],
    ["a currency of the purchase named after a property of every object", (r) => { r.assets[0].paid_currency = "constructor"; }, "assets[0].paid_currency"],
    ["a currency of the purchase the wallet has no rate for", (r) => { r.assets[0].paid_currency = "CHF"; }, "assets[0].paid_currency"],
    // the currency of a transaction's price: none, or one of the wallet's
    ["a currency of a price which is none", (r) => { r.transactions = [trade({ currency: "XYZ" })]; }, "transactions[0].currency"],
    ["a currency of a price of the wallet in small letters", (r) => { r.transactions = [trade({ currency: "usd" })]; }, "transactions[0].currency"],
    ["a currency of a price which is an empty text", (r) => { r.transactions = [trade({ currency: "" })]; }, "transactions[0].currency"],
    ["a currency of a price which is a number", (r) => { r.transactions = [trade({ currency: 5 })]; }, "transactions[0].currency"],
    ["a currency of a price which is a list", (r) => { r.transactions = [trade({ currency: ["USD"] })]; }, "transactions[0].currency"],
    ["a currency of a price named after a property of every object", (r) => { r.transactions = [trade({ currency: "constructor" })]; }, "transactions[0].currency"],
    ["a currency of a price the wallet has no rate for", (r) => { r.transactions = [trade({ currency: "CHF" })]; }, "transactions[0].currency"],
    // the currency the wallet counts in: the euro, the dollar or the zloty, and a rate of it where it is not the euro
    ["a base currency which is none of the three", (r) => { r.settings.base_currency = "GBP"; r.settings.fx.GBP = 0.85; }, "settings.base_currency"],
    ["a base currency in small letters", (r) => { r.settings.base_currency = "usd"; }, "settings.base_currency"],
    ["a base currency which is an empty text", (r) => { r.settings.base_currency = ""; }, "settings.base_currency"],
    ["a base currency which is a number", (r) => { r.settings.base_currency = 5; }, "settings.base_currency"],
    ["a base currency which is a list", (r) => { r.settings.base_currency = ["USD"]; }, "settings.base_currency"],
    ["a base currency which is null", (r) => { r.settings.base_currency = null; }, "settings.base_currency"],
    ["a base currency named after a property of every object", (r) => { r.settings.base_currency = "constructor"; }, "settings.base_currency"],
    ["a base currency of the dollar with no rate of it", (r) => { r.settings.base_currency = "USD"; delete r.settings.fx.USD; }, "settings.fx.USD"],
    ["a base currency of the zloty with no rate of it", (r) => { r.settings.base_currency = "PLN"; delete r.settings.fx.PLN; }, "settings.fx.PLN"],
    ["a base currency of the zloty whose rate is 0", (r) => { r.settings.base_currency = "PLN"; r.settings.fx.PLN = 0; }, "settings.fx.PLN"],
    // the parts a project keeps: a list of the known ones, each once, and a part which is out of it holds nothing
    ["parts that are no list", (r) => { r.parts = "cash"; }, "parts"],
    ["parts that are an object", (r) => { r.parts = { cash: true }; }, "parts"],
    ["parts that are null", (r) => { r.parts = null; }, "parts"],
    ["a part which is none of the known", (r) => { r.parts = ["cash", "garden"]; }, "parts[1]"],
    ["a part in capitals", (r) => { r.parts = ["Cash", "loan"]; }, "parts[0]"],
    ["a part which is a number", (r) => { r.parts = [1]; }, "parts[0]"],
    ["a part named after a property of every object", (r) => { r.parts = ["constructor"]; }, "parts[0]"],
    ["a part named twice", (r) => { r.parts = ["cash", "loan", "cash"]; }, "parts[2]"],
    ["accounts in a project which does not keep cash", (r) => { r.parts = ["loan"]; }, "cash"],
    ["a cash movement in a project which does not keep cash", (r) => { r.parts = ["loan"]; r.cash = []; r.cash_log = [{ id: "m", date: "2026-01-02", account_id: "home", amount: 5, note: "" }]; }, "cash_log"],
    ["a price of the home in a project which does not keep the loan", (r) => { r.parts = ["cash", "emergency"]; r.house.value = 0; r.house.deposit_paid = 0; r.mortgage = {}; }, "house.purchase_price"],
    ["a value of the home in a project which does not keep the loan", (r) => { r.parts = ["cash", "emergency"]; r.house.purchase_price = 0; r.house.deposit_paid = 0; r.mortgage = {}; }, "house.value"],
    ["a deposit in a project which does not keep the loan", (r) => { r.parts = ["cash", "emergency"]; r.house.purchase_price = 0; r.house.value = 0; r.mortgage = {}; }, "house.deposit_paid"],
    // the emergency fund's accounts, movements, target and expenses; the accounts of the prepayment pot and of the home fund need the loan too
    ["an account of the emergency fund in a project which does not keep it", (r) => { r.parts = ["cash", "loan"]; r.settings.emergency_target = 0; r.settings.monthly_expenses = 0; }, "cash"],
    ["a movement of an account of the emergency fund in a project which does not keep it", (r) => {
      r.parts = ["cash", "loan"]; r.cash = r.cash.filter(c => c.role !== "emergency"); r.settings.emergency_target = 0; r.settings.monthly_expenses = 0;
      r.cash.push({ id: "fund", name: "Fund", role: "emergency", currency: "EUR", amount: 0 }); r.cash_log = [{ id: "m", date: "2026-01-02", account_id: "fund", amount: 5, note: "" }];
    }, "cash_log"],
    ["a target of the emergency fund in a project which does not keep it", (r) => { r.parts = ["cash", "loan"]; r.cash = r.cash.filter(c => c.role !== "emergency"); r.settings.monthly_expenses = 0; }, "settings.emergency_target"],
    ["monthly expenses in a project which does not keep the emergency fund", (r) => { r.parts = ["cash", "loan"]; r.cash = r.cash.filter(c => c.role !== "emergency"); r.settings.emergency_target = 0; }, "settings.monthly_expenses"],
    ["an account of the prepayment pot in a project which does not keep the loan", (r) => { r.parts = ["cash", "emergency"]; r.house = {}; r.mortgage = { events: [] }; r.cash = r.cash.filter(c => c.role !== "home"); }, "cash"],
    ["an account of the home fund in a project which does not keep the loan", (r) => { r.parts = ["cash", "emergency"]; r.house = {}; r.mortgage = { events: [] }; r.cash = r.cash.filter(c => c.role !== "prepay"); }, "cash"],
    ["an account of the prepayment pot in a project which does not keep cash", (r) => { r.parts = ["emergency", "loan"]; r.cash = r.cash.filter(c => c.role === "prepay"); }, "cash"],
    ["an account of the emergency fund and of the home fund in a project which keeps neither part", (r) => { r.parts = ["cash"]; }, "settings.emergency_target"],
    ["an amount of the loan in a project which does not keep it", (r) => { r.parts = ["cash", "emergency"]; r.house = {}; r.mortgage.events = []; r.mortgage.bank_payment = null; }, "mortgage.amount"],
    ["a payment of the contract in a project which does not keep the loan", (r) => { r.parts = ["cash", "emergency"]; r.house = {}; r.mortgage.amount = 0; r.mortgage.events = []; r.mortgage.bank_payment = 900; }, "mortgage.bank_payment"],
    ["an event of the loan in a project which does not keep it", (r) => { r.parts = ["cash", "emergency"]; r.house = {}; r.mortgage.amount = 0; r.mortgage.bank_payment = null; r.mortgage.events = [{ id: "e", date: "2027-04-01", type: "payment", amount: 900, interest: 300, principal: 600, fee_pct: 0, mode: "reduce_term", note: "" }]; }, "mortgage.events"],
    ["rates that are no list", (r) => { r.assets[0].bond_rates = "7"; }, "assets[0].bond_rates"],
    ["rates that are null", (r) => { r.assets[0].bond_rates = null; }, "assets[0].bond_rates"],
    ["rates that are an object", (r) => { r.assets[0].bond_rates = { 0: 7 }; }, "assets[0].bond_rates"],
    ["a rate that is no number", (r) => { r.assets[0].bond_rates = [7, "x"]; }, "assets[0].bond_rates[1]"],
    ["a rate below 0", (r) => { r.assets[0].bond_rates = [-0.5]; }, "assets[0].bond_rates[0]"],
    ["a rate above 100", (r) => { r.assets[0].bond_rates = [7, 100.01]; }, "assets[0].bond_rates[1]"],
    ["a rate that is null", (r) => { r.assets[0].bond_rates = [7, null]; }, "assets[0].bond_rates[1]"],
    ["a rate that is a list", (r) => { r.assets[0].bond_rates = [[7]]; }, "assets[0].bond_rates[0]"],
    ["a day of history that is none", (r) => { r.history = [{ date: "2026-06-31" }]; }, "history[0].date"],
    ["a stored price on 30 February", (r) => { r.prices = { webg: { "2026-02-30": [null, 1] } }; }, "prices.webg.2026-02-30"],
    ["rates of a day that is none", (r) => { r.fx_history = { "2026-13-01": { USD: 1 } }; }, "fx_history.2026-13-01"],
  ];
  // what is remembered as asked about: an instrument's periods, each by the kind of its question, and the rates'
  const period = (value) => (r) => { r.assets[0].price_asked = { days: value }; };
  for(const [name, value] of [["that is no list", "2026-01-01"], ["of no days", []], ["of one day", ["2026-01-01"]],
    ["of three days", ["2026-01-01", "2026-01-02", "2026-01-03"]], ["from a day that is none", ["2026-02-30", "2026-03-02"]],
    ["to a day that is none", ["2026-01-01", "2026-13-01"]], ["from a day with a time", ["2026-01-01T10:00", "2026-01-02"]],
    ["to a day with a time", ["2026-01-01", "2026-01-02 10:00"]], ["which ends before it begins", ["2026-01-02", "2026-01-01"]],
    ["of numbers", [20260101, 20260102]], ["that is null", null], ["that is an object", { 0: "2026-01-01", 1: "2026-01-02" }]]) {
    cases.push([`a remembered period ${name}`, period(value), "assets[0].price_asked.days"]);
  }
  for(const kind of ["hourly", "rates", "constructor", "weekly", "daily", "metal"]) { // the three kinds of version 18 are no kinds of 19
    cases.push([`a remembered period of the kind ${kind}`, (r) => { r.assets[0].price_asked = { [kind]: ["2026-01-01", "2026-01-02"] }; },
      `assets[0].price_asked.${kind}`]);
  }
  for(const [name, value] of [["a list", []], ["text", "none"], ["null", null]]) {
    cases.push([`periods of an instrument that are ${name}`, (r) => { r.assets[0].price_asked = value; }, "assets[0].price_asked"]);
  }
  const rates = { from: "2026-01-01", to: "2026-01-02", currencies: ["USD"] };
  for(const [name, value, where] of [["that are a list", [], "fx_asked"], ["that are a number", 0, "fx_asked"],
    ["with a key of their own", { ...rates, until: "2026-01-02" }, "fx_asked.until"],
    ["without a first day", { to: rates.to, currencies: rates.currencies }, "fx_asked"],
    ["without a last day", { from: rates.from, currencies: rates.currencies }, "fx_asked"],
    ["from a day with a time", { ...rates, from: "2026-01-01T10:00" }, "fx_asked"],
    ["to a day that is none", { ...rates, to: "2026-02-30" }, "fx_asked"],
    ["which end before they begin", { ...rates, from: "2026-01-03" }, "fx_asked"],
    ["without currencies", { from: rates.from, to: rates.to }, "fx_asked.currencies"],
    ["whose currencies are no list", { ...rates, currencies: "USD" }, "fx_asked.currencies"],
    ["of a currency in small letters", { ...rates, currencies: ["usd"] }, "fx_asked.currencies[0]"],
    ["of a currency without a code", { ...rates, currencies: ["USD", "my savings"] }, "fx_asked.currencies[1]"],
    ["of a code in a list of its own", { ...rates, currencies: [["USD"]] }, "fx_asked.currencies[0]"],
    ["of a number for a code", { ...rates, currencies: [840] }, "fx_asked.currencies[0]"]]) {
    cases.push([`remembered rates ${name}`, (r) => { r.fx_asked = value; }, where]);
  }
  for(const [name, change, where] of cases) {
    const message = refusal(change);
    ok(`${name} is refused, naming where`, !!message && message.includes(where), message || "opened");
  }
  // the refusal of a place names the part which does not keep it, in the language of the file
  for(const language of ["en", "pl", "pt"]) {
    const name = (id) => I18N.t(language, Parts.nameKey(id));
    const said = (parts, change) => refusal((r) => { r.settings.language = language; r.parts = parts; change(r); });
    const noFund = said(["cash", "loan"], (r) => { r.settings.emergency_target = 0; r.settings.monthly_expenses = 0; });
    const noLoan = said(["cash", "emergency"], (r) => { r.house = {}; r.mortgage = { events: [] }; r.cash = r.cash.filter(c => c.role === "prepay"); });
    const noCash = said(["emergency", "loan"], (r) => { r.cash = r.cash.filter(c => c.role === "prepay"); });
    ok(`a part which is not kept is named where a place is refused for it, and the place, in ${language}`,
      !!noFund && noFund.includes("cash: ") && noFund.includes(name("emergency")) && !noFund.includes(name("loan"))
      && !!noLoan && noLoan.includes("cash: ") && noLoan.includes(name("loan")) && !noLoan.includes(name("emergency")) && !noLoan.includes(name("cash"))
      && !!noCash && noCash.includes("cash: ") && noCash.includes(name("cash")) && !noCash.includes(name("emergency")),
      `${noFund}\n       ${noLoan}\n       ${noCash}`);
  }
  // a rate which is none is refused in the words of a share, in each language of the file
  for(const [language, said] of [["en", "a number from 0 to 100 expected"], ["pl", "oczekiwano liczby od 0 do 100"],
    ["pt", "esperado um número de 0 a 100"]]) {
    const message = refusal((r) => { r.settings.language = language; r.assets[0].bond_rates = [101]; });
    ok(`a rate which is no share is refused in the words of one, in ${language}`,
      !!message && message.includes(`assets[0].bond_rates[0]: ${said}`), message || "opened");
  }
  // a quotation of units which JSON cannot hold, in memory: NaN, Infinity and a number beyond any
  ok("a quotation of units which is NaN, Infinity, 0 or beyond any number is a problem of a wallet in memory, naming where, and the wallet is not changed",
    [NaN, Infinity, -Infinity, 0, -1e-300, 1e999].every(units => {
      const d = example();
      d.assets[0].quote_units = units;
      const found = WalletFile.check(d);
      return found.length === 1 && found[0].startsWith("assets[0].quote_units: ") && Object.is(d.assets[0].quote_units, units);
    }) && WalletFile.check(example()).length === 0);
  {
    const raw = JSON.parse(text);
    raw.assets[1].quote_units = "huge";
    let message = "";
    try { WalletFile.parse(JSON.stringify(raw).replace('"huge"', "1e999")); } catch(e) { message = e.message; }
    ok("a quotation of units beyond any number written in a file is refused, naming where", message.includes("assets[1].quote_units"), message || "opened");
  }
  // the refusal of a quotation is in the words of the file's language
  for(const [language, said] of [["en", "a number above 0 and at most 1000000 expected"], ["pl", "oczekiwano liczby większej od 0 i nie większej niż 1000000"],
    ["pt", "esperado um número acima de 0 e não superior a 1000000"]]) {
    const message = refusal((r) => { r.settings.language = language; r.assets[0].quote_units = 0; });
    ok(`a quotation of 0 units is refused in the words of the file, in ${language}`, !!message && message.includes(`assets[0].quote_units: ${said}`), message || "opened");
  }
  // JSON.stringify writes a number beyond any as null, so it is put into the text
  for(const key of ["id", "asset_id"]) {
    const raw = JSON.parse(text);
    raw.transactions = [{ id: "t", asset_id: "webg", type: "buy", quantity: 1, price: 1, date: "2026-01-01", [key]: "huge" }];
    let message = "";
    try { WalletFile.parse(JSON.stringify(raw).replace('"huge"', "1e999")); } catch(e) { message = e.message; }
    ok(`a transaction's ${key} beyond any number is refused, naming where`, message.includes(`transactions[0].${key}`),
      message || "opened");
  }
  const kept = JSON.parse(text);
  const original = JSON.stringify(kept);
  refusal((r) => { r.assets[0].price = "abc"; });
  ok("a refusal changes nothing it was given", JSON.stringify(kept) === original);
  ok("a quotation of a number from just above 0 to a million is accepted, 31.1034768 and a very small one included",
    [0.000001, 0.5, 1, 31.1034768, 1000000].every(units => refusal((r) => { r.assets[0].quote_units = units; }) === null));
  ok("numbers written as text still open", refusal((r) => { r.assets[0].price = "13.5"; r.settings.fx.USD = "1.1"; }) === null);
  ok("a wallet in the dollar or the zloty opens where it has a rate of it, the rate as text too, and the euro needs none of its own",
    refusal((r) => { r.settings.base_currency = "USD"; }) === null && refusal((r) => { r.settings.base_currency = "PLN"; r.settings.fx.PLN = "4.5"; }) === null
    && refusal((r) => { r.settings.base_currency = "EUR"; }) === null && !("EUR" in JSON.parse(text).settings.fx));
  ok("so do a price paid of 0 or as text, a purchase with a time, and the rates of a bond of 0, 100 and as text, a kind of series and no rates at all",
    refusal((r) => {
      r.assets[0].paid = 0; r.assets[1].paid = "99.5"; r.assets[2].bought = "2024-01-02T10:00";
      r.assets[0].bond_kind = "EDO"; r.assets[0].bond_rates = [0, "7.5", 100]; r.assets[1].bond_kind = "COI"; r.assets[1].bond_rates = [];
      r.assets[2].paid_currency = "EUR"; r.assets[3].paid_currency = "PLN"; r.assets[4].paid_currency = null;
      r.settings.fx.CHF = 0.95; r.assets[5].paid_currency = "CHF";
    }) === null);
  ok("a date with a time still opens, and so does 29 February of a leap year", refusal((r) => {
    r.transactions = [{ id: "t", asset_id: "webg", type: "buy", quantity: 1, date: "2026-01-02T10:00" }];
    r.house.deed_date = "2028-02-29";
  }) === null);
  ok("a day of history without a value still opens", refusal((r) => {
    r.history = [{ date: "2026-01-01", investments: null, cash: 1, house_equity: 0, mortgage: 0, net_worth: null }];
  }) === null);
  ok("the refusal is in the wallet's language", /Popraw/.test(refusal((r) => { r.settings.language = "pl"; r.assets[0].price = "x"; })));
  let threw = false;
  try { WalletHistory.addPrice(example(), "__proto__", "2026-01-02", null, 1); } catch { threw = true; }
  ok("no price is kept under a reserved name", threw && !("2026-01-02" in {}));
}

// ---------------------------------------------------------------- file
{
  const d = example();
  d.strategy_notes = "line 1\nline \"2\"";
  const back = WalletFile.parse(WalletFile.serialize(d));
  ok("JSON round trip keeps the numbers", near(Valuation.summary(back).net_worth, Valuation.summary(d).net_worth, 1e-9));
  ok("JSON round trip keeps text", back.strategy_notes === d.strategy_notes);
  let bad = false;
  try { WalletFile.parse("{ not json"); } catch(e) { bad = true; }
  ok("a broken file is refused", bad);
  const old = WalletFile.normalize({
    categories: { akcje: { target_pct: 75, buy: true }, kruszce: { target_pct: 25, buy: false } },
    buckets: { forteca: { category: "akcje", auto: true, target_pct_in_category: 100 } },
    assets: [{ id: "x", name: "X", category: "akcje", bucket: "forteca", currency: "EUR", opening_quantity: 1, price: 10 }],
  });
  ok("old category ids are migrated", "equities" in old.categories && old.assets[0].category === "equities"
    && old.buckets.forteca.category === "equities");
}

done();
