// .tests/format.test.cjs
//
// The data file's format: its version, the migration of older files, the ids given on
// opening, the values a file is refused for, and a record of every key the current
// version knows. A new or removed key fails here until WalletFile.FORMAT is raised, a
// migration added and SHAPE updated.
// Run: tonka test fortress_wallet   (or: node .tests/format.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");

const { Buckets, Cash, Instruments, Mortgage, Plan, Transactions, Valuation, WalletFile, WalletHistory } = loadCore();
const text = readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8");
const example = () => WalletFile.parse(text);

const { ok, done, near } = require("./check.cjs");

// ---------------------------------------------------------------- the current format
const VERSION = 8;
const words = (s) => s.split(" ");
const SHAPE = {
  file: words("version settings categories buckets assets transactions cash cash_log house mortgage history strategy_notes "
    + "prices fx_history fx_asked bond_years"),
  settings: words("language theme price_api_key fx emergency_target monthly_expenses net_income "
    + "prepay_share_pct min_prepayment alt_safe_yield_pct drift_alert_pp stale_days"),
  category: words("target_pct buy"),
  bucket: words("category target_pct_in_category max_pct_in_category"),
  asset: words("id name ticker price_symbol price_asked category bucket currency opening_quantity bought paid price "
    + "target_in_bucket price_updated unit alert_price maturity"),
  price_asked: words("weekly daily metal"),
  fx_asked: words("from to currencies"),
  transaction: words("id date asset_id type quantity price fee note"),
  cash: words("id name role currency amount"),
  cash_log: words("id date account_id amount note"),
  house: words("purchase_price value deposit_paid deed_date"),
  mortgage: words("amount rate_pct term_months first_payment_date bank_payment prepayment_fee_pct default_mode events"),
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
ok("this test describes the current version", WalletFile.FORMAT === VERSION, HOW);
ok("the example declares the current version", JSON.parse(text).version === VERSION);
/** The version of the format a README says is the current one: the number after "now" in the row of `version`. */
const readmeVersion = (readme) => Number(/\| `version` \|[^|\n]*\(now (\d+)[;)]/.exec(readme)?.[1]);
ok("the README names the current version", readmeVersion(readFileSync(path.join(APP, "README.md"), "utf8")) === WalletFile.FORMAT, HOW);
ok("the search for the README's version reads the number of the row of `version`, and finds a stale one",
  readmeVersion("| `version` | the version of this format (now 7; a file without it is 1) |\n| `settings` | (now 9) |") === 7
  && readmeVersion("| `version` | no number |") !== 8);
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
  ok("a new instrument has the day and the price of its purchase, neither known", made.bought === null && made.paid === null
    && fresh.bond_years && JSON.stringify(fresh.bond_years) === "{}", JSON.stringify([made.bought, made.paid, fresh.bond_years]));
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
  const keyed = WalletFile.parse(JSON.stringify({ ...old(), version: 2, settings: { price_api_key: "abc" } }));
  ok("a key survives opening and saving", WalletFile.parse(WalletFile.serialize(keyed)).settings.price_api_key === "abc");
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
  delete before.bond_years;
  for(const a of before.assets) { delete a.price_asked; delete a.bought; delete a.paid; }
  before.prices = { webg: { "2026-01-02": [null, 13] } };
  before.fx_history = { "2026-01-02": { USD: 1.1 } };
  const opened = WalletFile.parse(JSON.stringify(before));
  const { version, fx_asked, assets, ...rest } = opened;
  const { version: was, assets: instruments, ...others } = before;
  ok("a file of version 6 opens with them, and with those of version 8, and is otherwise what it was",
    version === VERSION && was === 6 && fx_asked === null && assets.every(a => JSON.stringify(a.price_asked) === "{}")
    && assets.every(a => a.bought === null && a.paid === null) && JSON.stringify(rest.bond_years) === "{}"
    && JSON.stringify(assets.map(({ price_asked, bought, paid, ...a }) => a)) === JSON.stringify(instruments)
    && Object.keys(others).every(k => JSON.stringify(rest[k]) === JSON.stringify(others[k])),
    JSON.stringify([fx_asked, assets[0]]));
  // version 8 gives the bonds' keys, empty, and changes nothing else
  const seven = JSON.parse(text);
  seven.version = 7;
  delete seven.bond_years;
  for(const a of seven.assets) { delete a.bought; delete a.paid; }
  const eight = WalletFile.parse(JSON.stringify(seven));
  const { version: now, bond_years, assets: grown, ...kept } = eight;
  const { version: then, assets: plain, ...same } = seven;
  ok("a file of version 7 opens in version 8 with no year of bonds and a purchase unknown for every instrument, and is otherwise "
    + "what it was", now === VERSION && then === 7 && JSON.stringify(bond_years) === "{}"
    && grown.every(a => a.bought === null && a.paid === null)
    && JSON.stringify(grown.map(({ bought, paid, ...a }) => a)) === JSON.stringify(plain)
    && JSON.stringify(kept) === JSON.stringify(same), JSON.stringify([now, bond_years, grown[0]]));
  const again8 = WalletFile.parse(WalletFile.serialize(eight));
  ok("and writing it and reading it again changes nothing", WalletFile.serialize(again8) === WalletFile.serialize(eight));
  const asking = JSON.parse(text);
  asking.assets[0].price_asked = { weekly: ["2025-01-06", "2026-03-10"], daily: ["2026-03-10", "2026-03-10"] };
  asking.assets[1].price_asked = { metal: ["0001-01-01", "2028-02-29"] };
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
    ["a deed signed on 31 April", (r) => { r.house.deed_date = "2026-04-31"; }, "house.deed_date"],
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
    ["years of bonds that are a list", (r) => { r.bond_years = []; }, "bond_years"],
    ["years of bonds that are null", (r) => { r.bond_years = null; }, "bond_years"],
    ["the years of a currency that are a list", (r) => { r.bond_years = { PLN: [] }; }, "bond_years.PLN"],
    ["years of a currency in small letters", (r) => { r.bond_years = { pln: { 2025: 1 } }; }, "bond_years.pln"],
    ["years of a currency without a code", (r) => { r.bond_years = { "my bonds": { 2025: 1 } }; }, "bond_years.my bonds"],
    ["a year of two digits", (r) => { r.bond_years = { PLN: { 25: 1 } }; }, "bond_years.PLN.25"],
    ["a year of five digits", (r) => { r.bond_years = { PLN: { 20250: 1 } }; }, "bond_years.PLN.20250"],
    ["a year with a month", (r) => { r.bond_years = { PLN: { "2025-01": 1 } }; }, "bond_years.PLN.2025-01"],
    ["what a year earned that is no number", (r) => { r.bond_years = { PLN: { 2025: "x" } }; }, "bond_years.PLN.2025"],
    ["what a year earned that is null", (r) => { r.bond_years = { PLN: { 2025: null } }; }, "bond_years.PLN.2025"],
    ["a day of history that is none", (r) => { r.history = [{ date: "2026-06-31" }]; }, "history[0].date"],
    ["a stored price on 30 February", (r) => { r.prices = { webg: { "2026-02-30": [null, 1] } }; }, "prices.webg.2026-02-30"],
    ["rates of a day that is none", (r) => { r.fx_history = { "2026-13-01": { USD: 1 } }; }, "fx_history.2026-13-01"],
  ];
  // what is remembered as asked about: an instrument's periods, each by the kind of its question, and the rates'
  const period = (value) => (r) => { r.assets[0].price_asked = { daily: value }; };
  for(const [name, value] of [["that is no list", "2026-01-01"], ["of no days", []], ["of one day", ["2026-01-01"]],
    ["of three days", ["2026-01-01", "2026-01-02", "2026-01-03"]], ["from a day that is none", ["2026-02-30", "2026-03-02"]],
    ["to a day that is none", ["2026-01-01", "2026-13-01"]], ["from a day with a time", ["2026-01-01T10:00", "2026-01-02"]],
    ["to a day with a time", ["2026-01-01", "2026-01-02 10:00"]], ["which ends before it begins", ["2026-01-02", "2026-01-01"]],
    ["of numbers", [20260101, 20260102]], ["that is null", null], ["that is an object", { 0: "2026-01-01", 1: "2026-01-02" }]]) {
    cases.push([`a remembered period ${name}`, period(value), "assets[0].price_asked.daily"]);
  }
  for(const kind of ["hourly", "rates", "constructor"]) {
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
  // a year which is none is refused in the words of a year, in each language of the file
  for(const [language, said] of [["en", "a year of four digits expected"], ["pl", "oczekiwano roku z czterech cyfr"],
    ["pt", "esperado um ano de quatro dígitos"]]) {
    const message = refusal((r) => { r.settings.language = language; r.bond_years = { PLN: { 25: 1 } }; });
    ok(`a year which is no year is refused in the words of a year, in ${language}`,
      !!message && message.includes(`bond_years.PLN.25: ${said}`), message || "opened");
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
  ok("numbers written as text still open", refusal((r) => { r.assets[0].price = "13.5"; r.settings.fx.USD = "1.1"; }) === null);
  ok("so do a price paid of 0 or as text, a purchase with a time, and years of bonds earning less than nothing too",
    refusal((r) => {
      r.assets[0].paid = 0; r.assets[1].paid = "99.5"; r.assets[2].bought = "2024-01-02T10:00";
      r.bond_years = { PLN: { 2024: -3, 2025: "12.5" }, EUR: {} };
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
