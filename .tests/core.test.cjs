// .tests/core.test.cjs
//
// The wallet logic of scripts/core as the page loads it (plain scripts, one global scope):
// the rules its modules keep, valuation in EUR, the contribution calculator, the
// mortgage with prepayments, recommendations in every language, the JSON file and the
// migration of old files.
// Run: tonka test fortress_wallet   (or: node .tests/core.test.cjs)

const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { APP, CORE_FILES, moduleName, loadCore } = require("../tools/wallet.cjs");

const loaded = loadCore();
const { Advice, Bonds, Cash, Dates, Mortgage, Plan, Rules, Texts, Transactions, Valuation, WalletFile, WalletHistory, I18N } = loaded;
const example = () => WalletFile.parse(readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));

let pass = 0, fail = 0;
function ok(name, cond) {
  if(cond) pass++; else fail++;
  console.log(`  ${cond ? "ok  " : "FAIL"} ${name}`);
}
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

// ---------------------------------------------------------------- the modules
{
  // the files of scripts/core the wallet logic is made of, and where each reaches
  const REACHES = {
    "base.js": [],
    "dates.js": ["Base"],
    "chart-math.js": ["Base", "Dates"],
    "wallet/texts.js": ["I18N"],
    "wallet/rules.js": ["Base", "Dates", "Texts"],
    "wallet/rates.js": ["Base", "Rules", "Texts"],
    "wallet/cash.js": ["Base", "Dates", "Rates", "Rules", "Texts"],
    "wallet/transactions.js": ["Base", "Dates", "Rules", "Texts"],
    "wallet/buckets.js": ["Base", "Texts", "Rules"],
    "wallet/mortgage.js": ["Base", "Cash", "Dates", "Rates", "Rules", "Texts"],
    "wallet/instruments.js": ["Dates", "Buckets", "Transactions", "PriceHistory", "Rates", "Rules", "Texts", "WalletFile"],
    "wallet/valuation.js": ["Dates", "Rates", "Cash", "Transactions", "Mortgage"],
    "wallet/plan.js": ["Base", "Dates", "Rates", "Rules", "Texts", "Valuation", "Cash"],
    "wallet/settings.js": ["Texts", "Rules", "Buckets"],
    "wallet/wallet-history.js": ["Base", "Dates", "Rates", "Transactions", "Valuation"],
    "wallet/price-history.js": ["Base", "Dates", "Rates", "Valuation", "WalletHistory"],
    "wallet/advice.js": ["Base", "Bonds", "Dates", "Texts", "Mortgage", "Valuation"],
    "wallet/bonds.js": ["Base", "Dates", "Instruments", "Rates", "Rules", "Texts", "Transactions", "Valuation"],
    // I18N: the language of a wallet that names none
    "wallet/wallet-file.js": ["Base", "Dates", "Texts", "Cash", "Mortgage", "Rates", "Transactions", "Valuation", "I18N"],
  };
  const files = CORE_FILES.filter(f => f !== "i18n.js");
  const names = CORE_FILES.map(moduleName);
  const text = (f) => readFileSync(path.join(APP, "scripts", "core", f), "utf8");
  /** A source without its comments and spreads; a "//" right after a letter or a colon (an address) stays. */
  const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n").map(line => line.replace(/(^|\s)\/\/.*$/, "$1")).join("\n").replaceAll("...", " ");
  const check = (name, wrong) => {
    ok(name, !wrong.length);
    if(wrong.length) console.log("       " + wrong.join("\n       "));
  };

  const alone = [];
  if([...files].sort().join() !== Object.keys(REACHES).sort().join()) alone.push("the list of this test names other files");
  for(const f of files) {
    const name = moduleName(f);
    // one declaration: whatever stands between its first and its last line is indented
    const lines = code(text(f)).split("\n").filter(line => line.trim());
    if(lines[0] !== `const ${name} = (() => {` || lines.at(-1) !== "})();" || lines.slice(1, -1).some(line => !/^\s/.test(line))) {
      alone.push(`${f}: more at the top level than \`const ${name} = (() => { … })();\``);
    }
    try {
      const empty = vm.createContext({});
      const globals = () => vm.runInContext("Object.getOwnPropertyNames(globalThis).join()", empty);
      const before = globals();
      vm.runInContext(text(f), empty, { filename: f });
      if(globals() !== before || vm.runInContext(`typeof ${name}`, empty) !== "object") alone.push(`${f}: not the one global ${name}`);
    }
    catch(e) { alone.push(`${f}: ${e.message}`); }
  }
  check("each module file loads alone and makes one global, named after it", alone);

  const astray = [];
  const reached = (f) => names.filter(n => n !== moduleName(f) && new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(code(text(f))));
  const list = Object.fromEntries(Object.entries(REACHES).map(([f, to]) => [moduleName(f), to]));
  const cycle = (name, way = []) => way.includes(name) ? [...way, name].join(" → ")
    : (list[name] || []).map(next => cycle(next, [...way, name])).find(Boolean);
  const loop = Object.keys(list).map(name => cycle(name)).find(Boolean);
  if(loop) astray.push(`a cycle in the list: ${loop}`);
  const wallet = files.filter(f => f.startsWith("wallet/")).map(moduleName);
  for(const f of files) {
    const found = reached(f), allowed = REACHES[f] || [];
    astray.push(...found.filter(n => !allowed.includes(n)).map(n => `${f}: reaches ${n}`));
    if(!f.startsWith("wallet/")) {
      astray.push(...[...found, ...allowed].filter(n => wallet.includes(n)).map(n => `${f}: reaches into wallet/ (${n})`));
    }
  }
  check("modules reach only where the list lets them, without a cycle, the plain ones never into wallet/", astray);

  // the other way round: the list says what is, so it holds nothing a source does not take
  const unused = files.flatMap(f => {
    const found = reached(f);
    return (REACHES[f] || []).filter(n => !found.includes(n)).map(n => `${f}: lists ${n}, reaches it nowhere`);
  });
  check("every module the list names for a file is one its source reaches", unused);

  // the views run in no test: this is what catches a name no module gives
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (e.name === "ui" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
  const written = [...walk(path.join(APP, "scripts")), path.join(APP, "app.jsx"), ...walk(path.join(APP, "tools"))]
    .filter(f => /\.(jsx?|cjs)$/.test(f));
  const reference = new RegExp(`(?<![\\w$.])(${names.join("|")})\\??\\.([A-Za-z_$][\\w$]*)`, "g");
  const references = written.flatMap(f => [...code(readFileSync(f, "utf8")).matchAll(reference)]
    .map(([, module, key]) => ({ file: path.relative(APP, f), module, key })));
  const unknown = references.filter(r => !Object.hasOwn(loaded[r.module], r.key)).map(r => `${r.file}: ${r.module}.${r.key}`);
  const seen = (end) => references.some(r => r.file.endsWith(end));
  if(!seen(".jsx") || !seen(".cjs")) unknown.push("no reference found in the views or in the tools: the search misses them");
  check("every Module.name the app and the tools write is one the module gives", unknown);

  // and what a module gives, someone else reads: a name only its own file reads is not public
  const readers = [...written, ...walk(path.join(APP, ".tests")).filter(f => f.endsWith(".cjs"))]
    .map(f => [f, code(readFileSync(f, "utf8")).replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""')]);
  /** Whether a source reads a name of a module: as `Module.name`, or taken out of the module in braces. */
  const reads = (source, module, key) => new RegExp(`(?<![\\w$])${module}\\??\\.${key}(?![\\w$])`).test(source)
    || [...source.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*=\\s*${module}\\b`, "g"))]
      .some(m => m[1].split(",").some(part => part.split(":")[0].trim() === key));
  const modules = walk(path.join(APP, "scripts", "core")).filter(f => f.endsWith(".js"));
  const unread = modules.flatMap(f => {
    const source = readFileSync(f, "utf8"), name = source.match(/^const (\w+) = /m)[1];
    const alone = vm.createContext({});
    vm.runInContext(source, alone, { filename: f });
    return vm.runInContext(`Object.keys(${name})`, alone)
      .filter(key => !readers.some(([file, s]) => file !== f && reads(s, name, key)))
      .map(key => `${path.relative(APP, f)}: ${name}.${key}`);
  });
  check("every public name of a module is one something outside its file reads", unread);
}

// ---------------------------------------------------------------- valuation
{
  const d = example();
  const s = Valuation.summary(d);
  const edo = d.assets.find(a => a.category === "bonds");
  ok("bonds valued in EUR through the PLN rate", near(s.categories.bonds, edo.opening_quantity * edo.price / d.settings.fx.PLN));
  const cash = d.cash.reduce((a, c) => a + c.amount, 0);
  ok("net worth = investments + cash + deposit before the deed", near(s.net_worth, s.investments + cash + d.house.deposit_paid));
  d.house.deed_date = "2026-12-20";
  const owned = Valuation.summary(d);
  ok("after the deed: home value minus mortgage", near(owned.house.equity, d.house.value - d.mortgage.amount));
}

{
  // a category or a bucket an instrument names may be called like something every object has
  const NAMES = ["toString", "valueOf", "hasOwnProperty", "constructor", "__proto__", "prototype"];
  const wrong = [];
  for(const name of NAMES) {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 100, buy: true } }, buckets: { b: { category: "equities", target_pct_in_category: 100 } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 },
        { id: "c", name: "C", category: name, bucket: "b", opening_quantity: 3, price: 10 },
        { id: "k", name: "K", category: "equities", bucket: name, opening_quantity: 4, price: 10 },
        { id: "o", name: "O", category: name, bucket: name, opening_quantity: 5, price: 10 }] });
    const pos = Valuation.positions(d);
    const worth = pos.reduce((a, p) => a + p.value_eur, 0);
    const s = Valuation.summary(d);
    WalletHistory.upsertSnapshot(d, "2026-11-25");
    const shot = d.history.at(-1);
    const sums = [Object.values(s.categories), Object.values(Valuation.bucketValues(d, pos))];
    if(!(s.investments === worth && worth === 140) || sums.some(v => !v.every(Number.isFinite) || v.reduce((a, b) => a + b, 0) !== worth)
      || !Object.values(shot).every(v => typeof v === "string" || Number.isFinite(v)) || WalletFile.check(d).length) {
      wrong.push(`${name}: ${s.investments} ${JSON.stringify(shot)} ${WalletFile.check(d).join("; ")}`);
    }
  }
  ok("an instrument whose category or bucket is called like something every object has counts like any other", !wrong.length, wrong.join("\n       "));
}

// ---------------------------------------------------------------- calculator
{
  const a = Plan.waterfill({ a: 50, b: 0 }, { a: 50, b: 50 }, 20);
  ok("waterfill tops up the most underweight first", near(a.b, 20) && near(a.a, 0));
  const b = Plan.waterfill({ x: 3, y: 1, z: 9 }, { x: 1, y: 2, z: 3 }, 77);
  ok("waterfill hands out exactly the amount", near(b.x + b.y + b.z, 77, 1e-6));

  const d = example();
  const deficit = d.settings.emergency_target - Valuation.cashByRole(d).emergency;
  const p1 = Plan.contribution(d, deficit);
  ok("emergency fund comes first", p1.lines.length === 1 && p1.lines[0].kind === "cash" && near(p1.lines[0].eur, deficit));

  Cash.add(d, "emergency", d.settings.emergency_target);
  const p2 = Plan.contribution(d, 1000);
  const cash = p2.lines.filter(l => l.kind === "cash");
  const buys = p2.lines.filter(l => l.kind === "buy");
  ok("30% of the rest goes to the prepayment pot", cash.length === 1 && near(cash[0].eur, 300));
  ok("the bucket at 0% is left to pick by hand, the rest is bought", buys.every(l => d.assets.find(a => a.id === l.asset_id).bucket === "fortress"));
  const open = p2.lines.filter(l => l.kind === "unassigned");
  ok("purchases and the hand-picked amount add up to the rest",
    near([...buys, ...open].reduce((s, l) => s + l.eur, 0), 700, 0.02));
  const before = Transactions.quantities(d).cnya;
  Plan.apply(d, p2, "2026-11-25");
  ok("recording the plan adds transactions", Transactions.quantities(d).cnya >= before && d.transactions.length === buys.length);
}

// ---------------------------------------------------------------- mortgage
{
  const m = { amount: 229500, rate_pct: 3.70, term_months: 444, first_payment_date: "2027-02-01",
    bank_payment: 950, prepayment_fee_pct: 1, default_mode: "reduce_term", events: [] };
  const base = Mortgage.run(m).info;
  ok("schedule ends after 444 payments", base.end_date === Dates.addMonths("2027-02-01", 443));
  ok("total interest in the expected range", base.total_interest > 180000 && base.total_interest < 200000);
  ok("implied rate from the payment", near(Mortgage.impliedRate(229500, 950, 444), 3.70, 0.01));
  for(let i = 0; i < 12; i++) m.events.push(Mortgage.nextPaymentEvent(m));
  const bal = Mortgage.state(m).balance;
  ok("balance after 12 payments", bal > 226000 && bal < 227000);
  m.events.push({ id: "x", date: "2028-01-15", type: "prepayment", amount: 10000, fee_pct: 1, mode: "reduce_term" });
  const r = Mortgage.report(m).info;
  ok("prepayment fee 1%", near(r.total_fees, 100));
  ok("prepayment saves interest and ends earlier", r.interest_saved > 15000 && r.end_date < base.end_date);
  const m2 = JSON.parse(JSON.stringify(m));
  m2.events[m2.events.length - 1].mode = "reduce_payment";
  ok("lower-payment mode keeps the end, lowers the payment",
    Mortgage.state(m2).payment < 950 && Mortgage.run(m2).info.end_date === base.end_date);
  const st2 = Mortgage.state(m2);
  ok("the lower payment spreads the balance over the payments left",
    near(st2.payment, Mortgage.annuity(st2.balance, 3.70, 444 - st2.paid_count), 0.005));
  let threw = false, thrown = null;
  try { Mortgage.run({ ...m, bank_payment: 1, events: [] }); } catch(e) { thrown = e; threw = e.key === "err_payment_too_low"; }
  ok("a payment below the interest is reported", threw);
  ok("as a refusal like any other, a RuleError", thrown instanceof Rules.RuleError);
}

// ---------------------------------------------------------------- recommendations
{
  const d = example();
  d.house.deed_date = "2026-12-20";
  const titles = () => Advice.recommendations(d, "2026-11-25").map(r => r.title).join(" | ");
  ok("English recommendations", /Emergency fund/.test(titles()) && /Precious metals/.test(titles()) && /net income/.test(titles()));
  d.settings.language = "pl";
  ok("Polish recommendations", /Poduszka/.test(titles()) && /Kruszce/.test(titles()));
  d.settings.language = "pt";
  ok("Portuguese recommendations", /Fundo de emergência/.test(titles()) && /Metais preciosos/.test(titles()));
  d.settings.language = "en";
  d.assets.find(a => a.id === "gold").alert_price = 1;
  ok("sell alert fires at the threshold", /threshold/.test(titles()));
  ok("EDO maturity from the series name", Bonds.maturity({ name: "EDO1033" }) === "2033-10-01");
}
{
  // one wallet per hint, every other hint kept quiet
  const wallet = (assets, categories) => WalletFile.normalize({
    version: WalletFile.FORMAT,
    settings: { emergency_target: 0, drift_alert_pp: 2, stale_days: 14 },
    categories, buckets: { b: { category: "equities", target_pct_in_category: 100 }, o: { category: "bonds" } },
    assets: assets.map(a => ({ currency: "EUR", unit: "pcs", price_updated: "2026-11-20", ...a })),
  });
  const titles = (d, on = "2026-11-25") => Advice.recommendations(d, on).map(r => r.title);
  const t = (key, vars) => I18N.t("en", key, vars);
  /** Whether a title is the text of `key`, the placeholders not given standing for anything. */
  const has = (list, key, vars) => {
    const re = new RegExp("^" + t(key, vars).replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".*") + "$");
    return list.some(x => re.test(x));
  };
  const both = { equities: { target_pct: 50, buy: true }, bonds: { target_pct: 50, buy: true } };
  const d = wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 100 }], both);
  ok("a category above its target is said to be above", has(titles(d), "rec_drift_above_t", { name: Texts.categoryLabel(d, "equities") })
    && !has(titles(d), "rec_drift_below_t", { name: Texts.categoryLabel(d, "equities") }));
  ok("one below its target is said to be below", has(titles(d), "rec_drift_below_t", { name: Texts.categoryLabel(d, "bonds") }));

  const old = wallet([{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 1, price: 1, price_updated: "2026-10-01" }], both);
  ok("a price older than the limit is named", titles(old).includes(t("rec_stale_t", { count: 1 })));
  ok("a fresh price is not", !titles(d).includes(t("rec_stale_t", { count: 1 })));

  const bond = wallet([{ id: "x", name: "EDO0127", category: "bonds", bucket: "o", opening_quantity: 1, price: 100 }], both);
  ok("a bond due within a year is announced", has(titles(bond), "rec_bond_t", { name: "EDO0127", date: "01.2027" }));
  ok("not earlier than a year before", !has(titles(bond, "2025-06-01"), "rec_bond_t", { name: "EDO0127" }));

  /** Gives a wallet the purchases (above 0) and sales (below 0) of the instruments named, a day each. */
  const traded = (d, moves) => {
    d.transactions = Object.entries(moves).flatMap(([id, quantities]) => quantities.map((q, i) => ({ id: `${id}${i}`,
      date: `2026-11-0${i + 1}`, asset_id: id, type: q > 0 ? "buy" : "sell", quantity: Math.abs(q), price: 1, fee: 0, note: "" })));
    return d;
  };
  const SOLD = [0.1, 0.2, -0.3]; // all of it sold: the sum of the three is 5.6e-17, not 0

  const aged = { category: "equities", bucket: "b", price: 1, price_updated: "2026-10-01" };
  const sold = traded(wallet([{ id: "e", name: "Held", ...aged, opening_quantity: 1 }, { id: "f", name: "Sold", ...aged }], both),
    { f: SOLD });
  const stale = Advice.recommendations(sold, "2026-11-25").find(r => r.title === t("rec_stale_t", { count: 1 }));
  ok("an instrument sold in full is not named among the prices to update", stale?.text === "Held");

  const matured = traded(wallet([{ id: "x", name: "EDO0127", category: "bonds", bucket: "o", price: 100 }], both), { x: SOLD });
  ok("a bond sold in full is not announced as falling due", !has(titles(matured), "rec_bond_t", { name: "EDO0127" }));

  const metal = { category: "metals", bucket: "m", price: 100, alert_price: 50 };
  const metals = traded(wallet([{ id: "g", name: "Gold", ...metal }, { id: "s", name: "Silver", ...metal, opening_quantity: 1 }],
    { ...both, metals: { target_pct: 0, buy: false } }), { g: SOLD });
  ok("a metal sold in full has no sell alert", !has(titles(metals), "rec_alert_t", { name: "Gold" }));
  ok("one held at its threshold has", has(titles(metals), "rec_alert_t", { name: "Silver" }));

  const three = { equities: { target_pct: 75, buy: true }, metals: { target_pct: 15, buy: false },
    bonds: { target_pct: 10, buy: false } };
  const lot = (id, category, bucket, price, more = {}) => ({ id, name: id, category, bucket, price, ...more });
  // each sold in full; what the sums leave is above 0, or below it
  for(const [what, moves] of [
    ["above 0", { e: SOLD, g: [1.2345684, -1.234568] }],
    ["on both sides of 0", { e: [0.3, -0.1, -0.2], f: SOLD, g: [1.2345684, -1.234568], x: [1.2345676, -1.234568] }]]) {
    const empty = traded(wallet([lot("e", "equities", "b", 100, { target_in_bucket: 60 }),
      lot("f", "equities", "b", 40, { target_in_bucket: 40 }), lot("g", "metals", "m", 3000, { alert_price: 1 }),
      lot("x", "bonds", "o", 100)], three), moves);
    empty.buckets.m = { category: "metals", max_pct_in_category: 50 };
    const shares = Object.values(Valuation.allocationPct(Valuation.summary(empty).categories));
    ok(`everything sold, the remainders ${what}: every category's share is 0%`, shares.length === 3 && shares.every(s => s === 0));
    const said = Advice.recommendations(empty, "2026-11-25").map(r => `${r.title} ${r.text}`);
    ok(`everything sold, the remainders ${what}: no hint speaks of 100% or of a share below 0`,
      said.length > 0 && !said.some(s => /(?<![\d.])100(\.0)?%|-[\d.]+%/.test(s)));
  }
}

{
  // the hints, their texts and their order as the app showed them before the rules were split
  const golden = JSON.parse(readFileSync(path.join(APP, ".tests", "advice.golden.json"), "utf8"));
  /** The example where every rule has something to say. */
  const hinted = (d) => {
    d.house.deed_date = "2026-03-15";
    d.cash.find(c => c.id === "prepay").amount = 5000;
    d.buckets.sandbox.max_pct_in_category = 3;
    d.buckets.fortress.max_pct_in_category = 100;
    const of = (id) => d.assets.find(a => a.id === id);
    of("gold").alert_price = 10;
    of("edo0134").maturity = "2027-05-01";
    of("gpc").category = "bonds";
    of("webg").price_updated = "2026-01-02";
    of("emxc").opening_quantity = 100;
    return d;
  };
  /** Little to say: a full emergency fund, a payment of a third of the income, safe yields above the loan's rate. */
  const calm = (d) => {
    d.cash.find(c => c.id === "emergency").amount = 50000;
    Object.assign(d.settings, { net_income: 3381, alt_safe_yield_pct: 9, stale_days: 4000 });
    return d;
  };
  /** Much wrong: no emergency fund, a payment of half the income, a frozen category without a target, old prices. */
  const strained = (d) => {
    d.cash.find(c => c.id === "emergency").amount = 0;
    d.settings.net_income = 2480;
    d.categories.metals.target_pct = 0;
    d.assets.push(...["a", "b"].map(id => ({ ...d.assets[0], id, name: `Copy ${id}` })));
    for(const a of d.assets) a.price_updated = null;
    d.assets.find(a => a.id === "edo0134").name = "EDO0127";
    return d;
  };
  for(const [name, make] of [["example", (d) => d], ["hinted", hinted], ["calm", calm], ["strained", strained]]) {
    for(const language of ["en", "pl", "pt"]) {
      const d = make(example());
      d.settings.language = language;
      const hints = Advice.recommendations(d, "2026-11-27").map(h => [h.level, h.title, h.text]);
      ok(`the hints of the ${name} wallet in ${language}: the same texts, warnings first`,
        JSON.stringify(hints) === JSON.stringify(golden[`${name} ${language}`]));
    }
  }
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
