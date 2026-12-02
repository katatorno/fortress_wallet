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
const { APP, moduleName, loadCore } = require("../tools/wallet.cjs");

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
  // each file of scripts/core with the modules it reaches: what stands here is what the source takes
  const REACHES = {
    "base.js": [],
    "chart-math.js": ["Base", "Dates"],
    "config.js": [],
    "dates.js": ["Base"],
    "i18n.js": [],
    "links.js": [],
    "wallet/advice.js": ["Base", "Bonds", "Categories", "Dates", "Texts", "Mortgage", "Valuation"],
    "wallet/bonds.js": ["Base", "Dates", "Instruments", "Rates", "Rules", "Texts", "Transactions", "Valuation"],
    "wallet/buckets.js": ["Base", "Texts", "Rules"],
    "wallet/cash.js": ["Base", "Dates", "Rates", "Rules", "Texts"],
    "wallet/categories.js": [],
    "wallet/instruments.js": ["Dates", "Buckets", "Transactions", "PriceHistory", "Rates", "Rules", "Texts", "WalletFile"],
    "wallet/mortgage.js": ["Base", "Cash", "Dates", "Rates", "Rules", "Texts"],
    "wallet/plan.js": ["Base", "Dates", "Rates", "Rules", "Texts", "Valuation", "Cash"],
    "wallet/price-history.js": ["Base", "Dates", "Rates", "Valuation", "WalletHistory"],
    "wallet/rates.js": ["Base", "Rules", "Texts"],
    "wallet/rules.js": ["Base", "Dates", "Texts"],
    "wallet/settings.js": ["Buckets", "Categories", "Rules", "Texts"],
    "wallet/texts.js": ["Categories", "I18N"],
    "wallet/transactions.js": ["Base", "Dates", "Rules", "Texts"],
    "wallet/valuation.js": ["Dates", "Rates", "Cash", "Transactions", "Mortgage"],
    // I18N: the language of a wallet that names none
    "wallet/wallet-file.js": ["Base", "Categories", "Dates", "Texts", "Cash", "Mortgage", "Rates", "Transactions", "Valuation", "I18N"],
    "wallet/wallet-history.js": ["Base", "Dates", "Rates", "Transactions", "Valuation"],
    "local-file.js": [],
    "online.js": ["Dates", "PriceHistory", "Rates"],
    "remember.js": [],
    "store.js": ["LocalFile", "WalletFile", "WalletHistory"],
  };
  // three layers, each reaching its own and the ones below: the plain ones, the wallet logic
  // (wallet/), and what reaches outside the wallet: the browser's files and storage, the services
  const PLAIN = ["base.js", "chart-math.js", "config.js", "dates.js", "i18n.js", "links.js"];
  const OUTER = ["local-file.js", "online.js", "remember.js", "store.js"];
  const LAYERS = ["the plain ones", "the wallet logic", "what reaches outside the wallet"];
  /** The layer of a file of scripts/core, 0 for the lowest; -1 for one in none. */
  const layerOf = (f) => PLAIN.includes(f) ? 0 : f.startsWith("wallet/") ? 1 : OUTER.includes(f) ? 2 : -1;

  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (e.name === "ui" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
  const rel = (f) => path.relative(APP, f).split(path.sep).join("/");
  /** A source without its comments and spreads; a "//" right after a letter or a colon (an address) stays. */
  const code = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n").map(line => line.replace(/(^|\s)\/\/.*$/, "$1")).join("\n").replaceAll("...", " ");
  const check = (name, wrong) => {
    ok(name, !wrong.length);
    if(wrong.length) console.log("       " + wrong.join("\n       "));
  };

  // ---- the rules, each a function of sources `{ file: text }` which answers the places that break it

  /** The files which are not just `const Name = (() => { … })();`, named after the file, or which, run alone, do not make that one global. */
  const notAlone = (sources) => Object.entries(sources).flatMap(([f, source]) => {
    const name = moduleName(f);
    const lines = code(source).split("\n").filter(line => line.trim());
    if(lines[0] !== `const ${name} = (() => {` || lines.at(-1) !== "})();" || lines.slice(1, -1).some(line => !/^\s/.test(line))) {
      return [`${f}: more at the top level than \`const ${name} = (() => { … })();\``];
    }
    try {
      const empty = vm.createContext({});
      const globals = () => vm.runInContext("Object.getOwnPropertyNames(globalThis).join()", empty);
      const before = globals();
      vm.runInContext(source, empty, { filename: f });
      if(globals() !== before || vm.runInContext(`typeof ${name}`, empty) !== "object") return [`${f}: not the one global ${name}`];
    }
    catch(e) { return [`${f}: ${e.message}`]; }
    return [];
  });

  /** The modules a source reaches: the global of each other file, written outside a comment and not after a dot. */
  const reached = (f, source, names) => names.filter(n => n !== moduleName(f)
    && new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(code(source)));

  /**
   * What is wrong between the sources and the list `reaches`: other files than the list names, a reach
   * beyond the list, a cycle in it, a file in no layer, and a reach up into a layer above the file's own.
   */
  const astray = (sources, reaches, layerOf) => {
    const wrong = [];
    const names = Object.keys(sources).map(moduleName);
    if(Object.keys(sources).sort().join() !== Object.keys(reaches).sort().join()) wrong.push("the list names other files than there are");
    const list = Object.fromEntries(Object.entries(reaches).map(([f, to]) => [moduleName(f), to]));
    const cycle = (name, way = []) => way.includes(name) ? [...way, name].join(" → ")
      : (list[name] || []).map(next => cycle(next, [...way, name])).find(Boolean);
    const loop = Object.keys(list).map(name => cycle(name)).find(Boolean);
    if(loop) wrong.push(`a cycle in the list: ${loop}`);
    const layers = Object.fromEntries(Object.keys(sources).map(f => [moduleName(f), layerOf(f)]));
    for(const [f, source] of Object.entries(sources)) {
      const own = layers[moduleName(f)];
      if(own < 0) wrong.push(`${f}: in no layer`);
      const found = reached(f, source, names), allowed = reaches[f] || [];
      wrong.push(...found.filter(n => !allowed.includes(n)).map(n => `${f}: reaches ${n}`));
      wrong.push(...[...found, ...allowed].filter(n => layers[n] > own)
        .map(n => `${f} (${LAYERS[own]}): reaches up into ${LAYERS[layers[n]]} (${n})`));
    }
    return wrong;
  };

  /** What the list names for a file and its source does not reach. */
  const unused = (sources, reaches) => Object.entries(sources).flatMap(([f, source]) => {
    const found = reached(f, source, Object.keys(sources).map(moduleName));
    return (reaches[f] || []).filter(n => !found.includes(n)).map(n => `${f}: lists ${n}, reaches it nowhere`);
  });

  /** Every `Module.name` of the modules `names` which the sources write. */
  const references = (written, names) => {
    const reference = new RegExp(`(?<![\\w$.])(${names.join("|")})\\??\\.([A-Za-z_$][\\w$]*)`, "g");
    return Object.entries(written).flatMap(([file, source]) => [...code(source).matchAll(reference)]
      .map(([, module, key]) => ({ file, module, key })));
  };
  /** The `Module.name` the sources write which the module does not give (`gives`: module → the names it gives). */
  const unknown = (written, gives) => references(written, Object.keys(gives))
    .filter(r => !gives[r.module].includes(r.key)).map(r => `${r.file}: ${r.module}.${r.key}`);

  /** Whether a source reads a name of a module: as `Module.name`, or taken out of the module in braces. */
  const reads = (source, module, key) => new RegExp(`(?<![\\w$])${module}\\??\\.${key}(?![\\w$])`).test(source)
    || [...source.matchAll(new RegExp(`\\{([^{}]*)\\}\\s*=\\s*${module}\\b`, "g"))]
      .some(m => m[1].split(",").some(part => part.split(":")[0].trim() === key));

  /** What the modules give (`gave`: file → { name, keys }) and no other file of `readers` (`{ file: text }`) reads. */
  const unread = (gave, readers) => {
    const stripped = Object.entries(readers).map(([f, source]) =>
      [f, code(source).replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""')]);
    return Object.entries(gave).flatMap(([f, { name, keys }]) => keys
      .filter(key => !stripped.some(([file, s]) => file !== f && reads(s, name, key))).map(key => `${f}: ${name}.${key}`));
  };

  // ---- the sources, and what each module gives

  const core = path.join(APP, "scripts", "core");
  const files = walk(core).filter(f => f.endsWith(".js")).map(f => path.relative(core, f).split(path.sep).join("/")).sort();
  const sources = Object.fromEntries(files.map(f => [f, readFileSync(path.join(core, f), "utf8")]));
  const gave = Object.fromEntries(files.map(f => {
    const alone = vm.createContext({});
    vm.runInContext(sources[f], alone, { filename: f });
    const name = moduleName(f);
    return [`scripts/core/${f}`, { name, keys: vm.runInContext(`Object.keys(${name})`, alone) }];
  }));
  const gives = Object.fromEntries(Object.values(gave).map(({ name, keys }) => [name, keys]));
  const textsOf = (list) => Object.fromEntries(list.filter(f => /\.(jsx?|cjs)$/.test(f)).map(f => [rel(f), readFileSync(f, "utf8")]));
  // what the app and the tools write; the views run in no test, so this is what finds a name no module gives
  const written = textsOf([...walk(path.join(APP, "scripts")), path.join(APP, "app.jsx"), ...walk(path.join(APP, "tools"))]);
  const readers = { ...written, ...textsOf(walk(path.join(APP, ".tests"))) };

  // ---- the checks

  check("each module file loads alone and makes one global, named after it", notAlone(sources));
  check("modules reach only where the list lets them, without a cycle, each layer only downwards", astray(sources, REACHES, layerOf));
  check("every module the list names for a file is one its source reaches", unused(sources, REACHES));
  const found = references(written, Object.keys(gives));
  check("every Module.name the app and the tools write is one the module gives", [...unknown(written, gives),
    ...(found.some(r => r.file.endsWith(".jsx")) && found.some(r => r.file.endsWith(".cjs")) && files.length > 20 ? []
      : ["no reference found in the views or in the tools: the search misses them"])]);
  check("every public name of a module is one something outside its file reads", unread(gave, readers));

  // each search is shown to find a breach made up for it: one which finds nothing anywhere proves nothing
  const made = (body, name = "Made") => `const ${name} = (() => {\n  ${body}\n  return {};\n})();`;
  const has = (found, ...parts) => parts.every(part => found.some(line => line.includes(part)));
  ok("the search for a file which is not one module finds a loose line, a wrong name, a global made and a reach", has([
    ...notAlone({ "made.js": `let loose = 1;\n${made("")}` }), ...notAlone({ "other.js": made("") }),
    ...notAlone({ "made.js": made("globalThis.leak = 1;") }), ...notAlone({ "made.js": made("Missing.f();") }),
  ], "made.js: more at the top level", "other.js: more at the top level", "made.js: not the one global", "made.js: Missing is not defined"));
  const pair = { "a.js": made("const f = () => B.g();", "A"), "b.js": made("const g = () => A.f();", "B") };
  const low = (f) => f === "a.js" ? 0 : 1;
  ok("the search for reaches finds one beyond the list, one upwards, a cycle, a file in no layer and a file the list lacks", has([
    ...astray(pair, { "a.js": [], "b.js": ["A"] }, low), ...astray(pair, { "a.js": ["B"], "b.js": ["A"] }, () => 0),
    ...astray(pair, { "a.js": ["B"], "b.js": ["A"] }, (f) => f === "a.js" ? -1 : 0), ...astray(pair, { "a.js": [] }, low),
  ], "a.js: reaches B", "a.js (the plain ones): reaches up into the wallet logic (B)", "a cycle in the list: A → B → A",
  "a.js: in no layer", "the list names other files than there are"));
  ok("the search for what the list names beyond the source finds it", has(unused(pair, { "a.js": ["B", "C"], "b.js": ["A"] }),
    "a.js: lists C, reaches it nowhere") && !unused(pair, { "a.js": ["B"], "b.js": ["A"] }).length);
  ok("the search for a name no module gives finds it, and one which is given or only looks like one it does not", has(unknown({
    "view.jsx": "Dates.nothing(); Dates.today(); Texts.tr(); Other.thing(); x.Dates.nope(); // Dates.said\n",
  }, { Dates: ["today"], Texts: ["tr"] }), "view.jsx: Dates.nothing") && unknown({
    "view.jsx": "Dates.today(); Texts.tr(); Other.thing(); x.Dates.nope(); // Dates.said\n",
  }, { Dates: ["today"], Texts: ["tr"] }).length === 0);
  ok("the search for a name nobody outside the file reads finds it, and takes a read in braces for one", has(unread(
    { "m.js": { name: "M", keys: ["used", "own", "braced", "idle"] } },
    { "m.js": "M.idle(); M.own();", "view.jsx": "M.used(); const { braced } = M;" }), "m.js: M.idle", "m.js: M.own")
    && unread({ "m.js": { name: "M", keys: ["used", "braced"] } }, { "view.jsx": "M.used(); const { braced } = M;" }).length === 0);

  // ---- the files which name a category

  // The known categories are named in one place (`Categories`, and the table of their looks in the views):
  // a file which writes the id of one says why here. Any other is one more place to change when a category comes.
  const NAMING = [
    "scripts/App.jsx",                      // which view a category's tab has: the market for the equities
    "scripts/Category.jsx",                 // the bonds' tab holds the table of the bonds and the years
    "scripts/Market.jsx",                   // the market is the view of the equities alone
    "scripts/Widgets.jsx",                  // how the known categories look: the one table of the views
    "scripts/core/wallet/advice.js",        // the hint of a bond's maturity
    "scripts/core/wallet/bonds.js",         // bonds are the instruments of one category
    "scripts/core/wallet/categories.js",    // the one table of the categories the app knows
    "scripts/core/wallet/price-history.js", // the price series of a metal, which the service has by its name
    "scripts/core/wallet/wallet-file.js",   // the old Polish names of the three, which a migration renames
    "tools/import-xtb.cjs",                 // an import puts a bond fund among the bonds and the rest among the equities
  ];
  /** The files among `sources` which write the id of a known category: quoted, as the key of an object, or after a dot. */
  const naming = (sources, ids) => Object.entries(sources)
    .filter(([, source]) => ids.some(id => new RegExp(`(["'\`])${id}\\1|(?<![\\w$.])${id}\\s*:(?!:)|\\.${id}(?![\\w$])`)
      .test(code(source))))
    .map(([f]) => f).sort();
  const named = naming(written, loaded.Categories.ids);
  check("a known category's id stands in the files of the list only, each with its reason", [
    ...named.filter(f => !NAMING.includes(f)).map(f => `${f}: writes the id of a category and is not in the list`),
    ...NAMING.filter(f => !named.includes(f)).map(f => `${f}: is in the list and writes none`)]);
  const probe = { "quoted.jsx": 'const c = "metals";', "key.jsx": "const o = { bonds: 1 };", "dot.jsx": "x.categories.equities;",
    "word.jsx": 'const w = "equities_x"; const bondsOf = 1; // "metals"' };
  ok("the search for a known category's id finds it quoted, as a key and after a dot, and not as part of a word or in a comment",
    naming(probe, loaded.Categories.ids).join() === "dot.jsx,key.jsx,quoted.jsx");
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

  // a bucket which an instrument names and the wallet has none of may be called so too
  const hinted = [];
  for(const name of NAMES) {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 50, buy: true }, metals: { target_pct: 50, buy: false } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 },
        { id: "k", name: "K", category: "equities", bucket: name, opening_quantity: 4, price: 10 },
        { id: "x", name: "X", category: "metals", bucket: "b", opening_quantity: 1, price: 10 }] });
    const titles = Advice.recommendations(d, "2026-11-25").map(h => h.title).filter(title => /another category/.test(title));
    if(titles.join() !== "X is in a bucket of another category") hinted.push(`${name}: ${titles.join(" | ") || "no hint at all"}`);
  }
  ok("an instrument in a bucket called like something every object has, which is no bucket of the wallet, gets no hint of another category's"
    + ", one in a bucket of another category does", !hinted.length, hinted.join("\n       "));

  // a category and a bucket with no instrument in them are in the sums, at 0
  const empty = [];
  for(const name of [...NAMES, "metals"]) {
    const d = WalletFile.normalize({ version: WalletFile.FORMAT, settings: { emergency_target: 0 },
      categories: { equities: { target_pct: 50, buy: true }, [name]: { target_pct: 50, buy: false } },
      buckets: { b: { category: "equities", target_pct_in_category: 100 }, [name]: { category: name } },
      assets: [{ id: "e", name: "E", category: "equities", bucket: "b", opening_quantity: 2, price: 10 }] });
    const categories = Valuation.categoryValues(d), buckets = Valuation.bucketValues(d);
    const at = (sums, key) => Object.hasOwn(sums, key) ? sums[key] : "missing";
    if(at(categories, "equities") !== 20 || at(categories, name) !== 0 || at(buckets, "b") !== 20 || at(buckets, name) !== 0
      || Object.keys(categories).length !== 2 || Object.keys(buckets).length !== 2) {
      empty.push(`${name}: ${JSON.stringify(Object.entries(categories))} ${JSON.stringify(Object.entries(buckets))}`);
    }
  }
  ok("a category and a bucket with no instrument in them stand in the sums of the categories and of the buckets, with a value of 0",
    !empty.length, empty.join("\n       "));
}

// ---------------------------------------------------------------- the categories the app knows
{
  const { Categories } = loaded;
  const fresh = WalletFile.normalize({ version: WalletFile.FORMAT }).categories;
  ok("a file with no categories gets the three known ones, in their order, with their targets and which are bought",
    JSON.stringify(fresh) === JSON.stringify({ equities: { target_pct: 75, buy: true }, metals: { target_pct: 15, buy: false },
      bonds: { target_pct: 10, buy: false } }) && Categories.ids.join() === "equities,metals,bonds", JSON.stringify(fresh));
  ok("each one gets its own copy of them", Categories.defaults().equities !== Categories.defaults().equities
    && JSON.stringify(Categories.defaults()) === JSON.stringify(fresh));
  ok("only the equities are never sold: every other category is, one the app does not know too",
    Categories.sells("equities") === false && ["metals", "bonds", "gems", "toString", "__proto__", undefined].every(c => Categories.sells(c) === true));
  const d = example();
  const named = (language, category) => { d.settings.language = language; return Texts.categoryLabel(d, category); };
  ok("a known category is named in the wallet's language, any other by its id",
    ["en", "pl", "pt"].every(l => Categories.ids.every(c => named(l, c) === I18N.t(l, `cat_${c}`) && named(l, c) !== c))
    && ["gems", "toString", "__proto__", "cat_metals"].every(c => named("pl", c) === c));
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
