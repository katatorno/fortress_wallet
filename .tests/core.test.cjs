// .tests/core.test.cjs
//
// The wallet logic of scripts/core as the page loads it (plain scripts, one global scope): the rules its modules
// keep, and the files which write the id of a known category, with the known categories themselves. What each
// module does is held by the suite of its module (see the table of suites in docs/tests.md).
//
// In detail, what it holds: The module rules for every file of `scripts/core` (each loads alone, reaches exactly what is
// listed and only downwards through the layers, no function longer than 100 lines, every `Module.name` exists, every
// public name has a reader and a public function a comment; a module is reached by its code, not by a name in a text),
// the names of the browser's stores and of a wallet's file written in one file each, the files which write the id of a
// known category, and the known categories themselves (their order, targets, which are sold, their names); and that the
// tree of docs/structure.md names every file of the project but the copies of the kit and no file which is not there.
// Run: tonka test fortress_wallet   (or: node .tests/core.test.cjs)

const { existsSync, readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { APP, moduleName, loadCore } = require("../tools/wallet.cjs");
const { functions, scan } = require("./source.cjs");
const { ok, done, helpers } = require("./check.cjs");

const loaded = loadCore();
const { Dates, Rules, Texts, Transactions, WalletFile, I18N } = loaded;
const { example } = helpers(loaded);

// ---------------------------------------------------------------- the modules
{
  // each file of scripts/core with the modules it reaches: what stands here is what the source takes
  const REACHES = {
    "base.js": [],
    "browser.js": [],
    "chart-math.js": ["Base", "Dates"],
    "config.js": [],
    "dates.js": ["Base"],
    "i18n.js": [],
    "links.js": [],
    "xlsx.js": [],
    "wallet/advice.js": ["Base", "Bonds", "Categories", "Dates", "Parts", "Rates", "Texts", "Mortgage", "Valuation"],
    "wallet/bonds.js": ["Base", "Buckets", "Dates", "Instruments", "Rates", "Rules", "Series", "Texts", "Transactions", "Valuation", "WalletHistory"],
    "wallet/buckets.js": ["Base", "Texts", "Rules"],
    "wallet/cash.js": ["Base", "Dates", "Parts", "Rates", "Rules", "Settings", "Texts"],
    "wallet/categories.js": [],
    "wallet/crypt.js": ["Rules"],
    "wallet/holdings.js": ["Base", "Buckets", "Dates", "Instruments", "Rates", "Rules", "Series", "Texts", "Valuation", "WalletHistory"],
    "wallet/listings.js": [],
    "wallet/instruments.js": ["Base", "Dates", "Buckets", "Categories", "Transactions", "PriceHistory", "Rates", "Rules", "Texts", "WalletFile"],
    "wallet/mortgage.js": ["Base", "Cash", "Dates", "Parts", "Rates", "Rules", "Texts"],
    "wallet/parts.js": ["Base", "Rules", "Texts"],
    "wallet/plan.js": ["Base", "Dates", "Parts", "Rates", "Rules", "Texts", "Valuation", "Cash", "Settings"],
    "wallet/price-history.js": ["Base", "Categories", "Dates", "Listings", "Rates", "Valuation", "WalletHistory", "Xtb"],
    "wallet/purchases.js": ["Base", "Categories", "Dates", "Instruments", "PriceHistory", "Rates", "Rules", "Texts", "Transactions"],
    "wallet/rates.js": ["Base", "Dates", "Rules", "Texts"],
    "wallet/rules.js": ["Base", "Dates", "Texts"],
    "wallet/series.js": ["Base", "Dates"],
    "wallet/settings.js": ["Buckets", "Categories", "Parts", "Rules", "Texts"],
    // I18N: the languages the app has, for the language of a new wallet
    "wallet/start.js": ["Categories", "I18N", "Parts", "PriceHistory", "Rates", "Rules", "Settings", "Texts", "Valuation", "WalletFile"],
    "wallet/texts.js": ["Categories", "I18N"],
    "wallet/transactions.js": ["Base", "Cash", "Dates", "Rates", "Rules", "Texts"],
    "wallet/valuation.js": ["Dates", "Rates", "Cash", "Series", "Transactions", "Mortgage", "Buckets", "Parts", "Settings"],
    // I18N: the language of a wallet that names none
    "wallet/wallet-file.js": ["Base", "Categories", "Dates", "Texts", "Cash", "Mortgage", "Parts", "Rates", "Series", "Transactions", "Valuation", "I18N"],
    "wallet/wallet-history.js": ["Base", "Dates", "Parts", "Rates", "Series", "Transactions", "Valuation"],
    "wallet/xtb.js": ["Base", "Buckets", "Listings", "Parts", "Rules", "Texts", "Transactions", "WalletFile", "WalletHistory"],
    "local-file.js": [],
    "online.js": ["Config", "Dates", "Listings", "PriceHistory", "Rates", "Xtb"],
    "remember.js": [],
    "store.js": ["Browser", "Crypt", "LocalFile", "Rules", "WalletFile", "WalletHistory"],
  };
  // three layers, each reaching its own and the ones below: the plain ones, the wallet logic
  // (wallet/), and what reaches outside the wallet: the browser's files and storage, the services
  const PLAIN = ["base.js", "browser.js", "chart-math.js", "config.js", "dates.js", "i18n.js", "links.js", "xlsx.js"];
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

  /**
   * The modules a source reaches: the global of each other file, written in its code, not in a comment or a text
   * (a sheet called "Cash Operations" reaches no `Cash`), and not after a dot. A name written right after a spread
   * (`[...Dates.today()]`) is read as any other: its three dots are no dot of a property.
   */
  const reached = (f, source, names) => names.filter(n => n !== moduleName(f)
    && new RegExp(`(?<![\\w$.])${n}(?![\\w$])`).test(scan(source).code.replaceAll("...", "   ")));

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

  /** The functions declared directly in a module which are longer than `limit` lines, from the line which declares one to the line which closes it. */
  const tooLong = (sources, limit = 100) => Object.entries(sources).flatMap(([file, source]) => functions(source, 2)
    .filter(fn => fn.lines > limit).map(fn => `${file}: ${fn.name} is ${fn.lines} lines, from line ${fn.from}`));

  /** The public functions of the modules (`gave`: file → { name, callable }) with no comment right above their declaration. */
  const uncommented = (sources, gave) => Object.entries(gave).flatMap(([file, { name, callable }]) => {
    const lines = sources[file.replace("scripts/core/", "")].split("\n");
    return callable.flatMap(key => {
      const declares = new RegExp(`^  (?:async\\s+)?(?:function\\s*\\*?\\s*|class\\s+|(?:const|let|var)\\s+)${key}\\b`);
      const at = lines.findIndex(line => declares.test(line));
      if(at < 0) return [`${file}: ${name}.${key} is declared nowhere at the top of the module`];
      return /^\s*\/\/|\*\/\s*$/.test(lines[at - 1] ?? "") ? [] : [`${file}: ${name}.${key} has no comment`];
    });
  });

  // ---- the sources, and what each module gives

  const core = path.join(APP, "scripts", "core");
  const files = walk(core).filter(f => f.endsWith(".js")).map(f => path.relative(core, f).split(path.sep).join("/")).sort();
  const sources = Object.fromEntries(files.map(f => [f, readFileSync(path.join(core, f), "utf8")]));
  const gave = Object.fromEntries(files.map(f => {
    const alone = vm.createContext({});
    vm.runInContext(sources[f], alone, { filename: f });
    const name = moduleName(f);
    return [`scripts/core/${f}`, { name, keys: vm.runInContext(`Object.keys(${name})`, alone),
      callable: vm.runInContext(`Object.keys(${name}).filter(k => typeof ${name}[k] === "function")`, alone) }];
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
  check("no function declared directly in a module is longer than 100 lines", tooLong(sources));
  check("every public function of a module has a comment right above its declaration", uncommented(sources, gave));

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
    ...astray({ "a.js": made("const t = `${B.g()}`;", "A"), "b.js": made("", "B") }, { "a.js": [], "b.js": [] }, () => 0),
  ], "a.js: reaches B", "a.js (the plain ones): reaches up into the wallet logic (B)", "a cycle in the list: A → B → A",
  "a.js: in no layer", "the list names other files than there are")
    && !astray({ "a.js": made('const t = "B and B.g()"; // B.g()\n  const u = `B ${1}`;', "A"), "b.js": made("", "B") },
      { "a.js": [], "b.js": [] }, () => 0).length);
  const spread = (body) => astray({ "a.js": made(body, "A"), "b.js": made("", "B") }, { "a.js": [], "b.js": [] }, () => 0);
  ok("the search for reaches sees a module written right after a spread, in an array, a call and an object, and not a property named like one",
    ["const f = () => [...B.g()];", "const f = () => k(...B.g);", "const f = () => ({ ...B.g });"].every(body => has(spread(body), "a.js: reaches B"))
    && !spread("const f = (x) => [...x.B, x.B];").length);
  ok("the search for what the list names beyond the source finds it", has(unused(pair, { "a.js": ["B", "C"], "b.js": ["A"] }),
    "a.js: lists C, reaches it nowhere") && !unused(pair, { "a.js": ["B"], "b.js": ["A"] }).length);
  ok("the search for a name no module gives finds it, and one which is given or only looks like one it does not", has(unknown({
    "view.jsx": "Dates.nothing(); Dates.today(); Texts.tr(); Other.thing(); x.Dates.nope(); // Dates.said\n",
  }, { Dates: ["today"], Texts: ["tr"] }), "view.jsx: Dates.nothing") && unknown({
    "view.jsx": "Dates.today(); Texts.tr(); Other.thing(); x.Dates.nope(); // Dates.said\n",
  }, { Dates: ["today"], Texts: ["tr"] }).length === 0);
  /** A module with one function of `lines` lines, as a declaration or as an arrow. */
  const lengthy = (lines, arrow = false) => made(arrow
    ? `const f = () => {\n${"    x();\n".repeat(lines - 2)}  };`
    : `function f() {\n${"    x();\n".repeat(lines - 2)}  }`);
  ok("the search for a long function finds one of 101 lines, declared or an arrow, and not one of 100, nor a short one beside a long value", has(
    tooLong({ "a.js": lengthy(101), "b.js": lengthy(102, true) }), "a.js: f is 101 lines", "b.js: f is 102 lines")
    && !tooLong({ "a.js": lengthy(100), "b.js": lengthy(100, true),
      "c.js": made(`const table = [\n${"    1,\n".repeat(150)}  ];\n  const g = () => 1;`) }).length);
  const own = { "wallet/m.js": made("// about a\n  const a = () => 1;\n  const b = () => 2;\n  /** c */\n  function c() {}", "M") };
  ok("the search for a function with no comment finds it, and takes a line comment or a block comment above for one", has(
    uncommented(own, { "scripts/core/wallet/m.js": { name: "M", callable: ["a", "b", "c", "d"] } }), "M.b has no comment", "M.d is declared nowhere")
    && !uncommented(own, { "scripts/core/wallet/m.js": { name: "M", callable: ["a", "c"] } }).length);
  ok("the search for a name nobody outside the file reads finds it, and takes a read in braces for one", has(unread(
    { "m.js": { name: "M", keys: ["used", "own", "braced", "idle"] } },
    { "m.js": "M.idle(); M.own();", "view.jsx": "M.used(); const { braced } = M;" }), "m.js: M.idle", "m.js: M.own")
    && unread({ "m.js": { name: "M", keys: ["used", "braced"] } }, { "view.jsx": "M.used(); const { braced } = M;" }).length === 0);

  // ---- the files which name a category

  // The known categories are named in one place (`Categories`, and the table of their looks in the views):
  // a file which writes the id of one says why here. Any other is one more place to change when a category comes.
  const NAMING = [
    "scripts/App.jsx",                      // which view a category's tab has: the market for the equities
    "scripts/Category.jsx",                 // the bonds' tab holds the table of the bonds and the years, and names the equities its folded table moves an instrument to
    "scripts/Market.jsx",                   // the market is the view of the equities alone
    "scripts/NewProject.jsx",               // what the step of a known category shows beyond the common panels: the import for the equities, the bonds' own table for the bonds
    "scripts/Widgets.jsx",                  // how the known categories look: the one table of the views
    "scripts/core/wallet/advice.js",        // the hint of a bond's maturity
    "scripts/core/wallet/bonds.js",         // bonds are the instruments of one category
    "scripts/core/wallet/categories.js",    // the one table of the categories the app knows
    "scripts/core/wallet/price-history.js", // the price series of a metal, which the service has by its name
    "scripts/core/wallet/series.js",        // the retail treasury series are those of the bonds' category alone
    "scripts/core/wallet/wallet-file.js",   // the old Polish names of the three, which a migration renames
    "scripts/core/wallet/xtb.js",           // an import puts every instrument it adds among the equities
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

  // ---- no list of funds

  // An ETF which holds bonds is a share: the import puts every instrument it adds among the equities, and the app knows no fund of bonds by
  // its ticker. A file which writes such a list, or the ticker of one the import used to know, is a place which would put it back.
  /** The files among `sources` which write a list of bond funds, or LYQ2, the ticker of the one the import once put among the bonds, outside a comment. */
  const fundLists = (sources) => Object.entries(sources).filter(([, source]) => /\bBOND_FUNDS\b|\bbondFunds?\b|\bLYQ2\b/i.test(code(source))).map(([f]) => f).sort();
  check("no file of the app, of the kit or of the tools writes a list of bond funds or the ticker of one: the import puts every instrument it adds among the equities", fundLists(written)
    .map(f => `${f}: writes a list of bond funds or the ticker of one`));
  ok("the search for a list of bond funds finds one under any name, and the ticker of the old one, and not a mention in a comment or another ticker",
    fundLists({ "a.js": 'const BOND_FUNDS = ["X"];', "b.js": 'const bondFunds = [];', "c.js": 'if(ticker === "LYQ2.DE") return "bonds";', "d.js": '// LYQ2.DE and BOND_FUNDS were here\nconst x = 1;',
      "e.js": 'const t = "WEBN.DE", u = "LYQ3.DE";', "f.js": 'const f = { bondFund: 1 };' }).join() === "a.js,b.js,c.js,f.js");

  // ---- the quotation's units: where they are known

  // How many units of an instrument the price service's price covers (`quote_units`) is known to the files which give it, keep it and
  // divide by it, and to the table of the metals which says it; the rest of the logic counts in the units an instrument is held in and
  // never reads it. The number of grams in a troy ounce is written once.
  const QUOTING = [
    "scripts/core/wallet/categories.js",    // the table of the metals: the number of each unit in a troy ounce, and how many an instrument added has
    "scripts/core/wallet/instruments.js",   // adding an instrument gives it that number
    "scripts/core/wallet/price-history.js", // the one place which divides: a price on its way in
    "scripts/core/wallet/wallet-file.js",   // the key of the format: its default, its migration, its check
  ];
  /** The files among `sources` which write `quote_units` (or `quoteUnits`) in their code, not in a comment. */
  const quoting = (sources) => Object.entries(sources).filter(([, source]) => /quote_?units/i.test(code(source))).map(([f]) => f).sort();
  check("the quotation's units are named in the files of the list only, each with its reason", [
    ...quoting(written).filter(f => !QUOTING.includes(f)).map(f => `${f}: writes quote_units and is not in the list`),
    ...QUOTING.filter(f => !quoting(written).includes(f)).map(f => `${f}: is in the list and writes none`)]);
  ok("the search for the quotation's units finds the key and the function, in any case, and not a comment or a part of another name",
    quoting({ "a.js": "const x = asset.quote_units;", "b.js": "// quote_units here\n/* quoteUnits */", "c.js": "const q = Categories.quoteUnits(c, t, u);",
      "d.jsx": "const QUOTE_UNITS = 1;", "e.js": "const quote = 1, units = 2;" }).join() === "a.js,c.js,d.jsx");

  /** The places which write a number of the grams in a troy ounce, or its inverse, in the code of `sources`: a figure of 31.103… or 0.0321…, whole or cut. */
  const ounces = (sources) => Object.entries(sources).flatMap(([f, source]) => (code(source).match(/(?<![\w.])(?:31\.103\d*|0\.0321\d*)/g) || []).map(m => `${f}: ${m}`));
  check("the number of grams in a troy ounce is written once, in the table of the metals, and no cut of it or its inverse anywhere", (() => {
    const found = ounces(written);
    return found.length === 1 && found[0] === "scripts/core/wallet/categories.js: 31.1034768" ? [] : [found.length ? found.join(", ") : "not written at all"];
  })());
  ok("the search for the grams in a troy ounce finds the number, a cut of it and its inverse in code, and not a comment, a longer number or another",
    ounces({ "a.js": "x * 31.1034768;", "b.js": "x / 31.1035; y = 0.03215;", "c.js": "// 31.1034768\nconst a = 131.1034768, b = 1.031, c = 2031.10;", "d.js": "const p = 31.1034768, q = 31.1034768;" }).join()
      === "a.js: 31.1034768,b.js: 31.1035,b.js: 0.03215,d.js: 31.1034768,d.js: 31.1034768");

  // ---- the map of docs/structure.md: its tree names every file of the project

  /**
   * The paths the tree of docs/structure.md names (its first block after "Project structure"): a line `├── name` or `└── name`, placed
   * by how deep it stands. Folders end with a slash; a line which names two folders (`face/ ui/`) names both.
   */
  const treeNames = (doc) => {
    const block = /## Project structure[\s\S]*?```\n([\s\S]*?)\n```/.exec(doc)?.[1] ?? "";
    const folders = [], named = [];
    for(const line of block.split("\n")) {
      const m = /^((?:│   |    )*)(?:├── |└── )(\S+(?: [^\s#]+\/)?)(?:\s+#.*)?\s*$/.exec(line);
      if(!m) continue;
      const depth = m[1].length / 4, where = folders.slice(0, depth).join("");
      for(const name of m[2].split(/\s+/)) named.push(where + name);
      if(m[2].endsWith("/") && !/\s/.test(m[2])) folders[depth] = m[2];
    }
    return named;
  };

  /**
   * Whether the map leaves a path out (a path with slashes, from the project's folder): the copies of the kit, what git keeps out (the built
   * page, the scratch of the tests, the libraries the slow checks keep, the copies of the tools, an editor's folder), the state of the tools
   * which work in the folder (`.claude/`, git's folder: nothing of the project lies there), the work folder `work/` (plans, prompts, reports and the
   * copies a check is tried on, kept out of git), the state wrangler keeps beside the go-between (`proxy/.wrangler`) and the private data: of
   * `data/` the folder is not read at all, only the example is looked for.
   */
  const skipped = (p) => ["scripts/ui", "styles/ui", "styles/face", ".git", ".claude", "node_modules", "work", "proxy/.wrangler", "data", ".tests/.run", ".checks/.cache", ".vscode", ".idea", ".env"].includes(p)
    || /^index\.html(\.gz|\.br)?$/.test(p) || /\.(backup|tmp)-/.test(p) || p.endsWith(".DS_Store");
  /** The files below `dir` as paths with slashes, the entries of a folder given by `entries(dir)` (name and isDirectory), but those `skipped` leaves out. */
  const filesBelow = (entries, dir = "") => entries(dir).flatMap(e => {
    const p = dir ? `${dir}/${e.name}` : e.name;
    return skipped(p) ? [] : e.isDirectory() ? filesBelow(entries, p) : [p];
  });
  /** The files of the project folder, as the map names them: those of the disk but the skipped ones, and the example of the data where it is. */
  const projectFiles = () => [...filesBelow((dir) => readdirSync(path.join(APP, dir), { withFileTypes: true })),
    ...(existsSync(path.join(APP, "data", "wallet.example.json")) ? ["data/wallet.example.json"] : [])].sort();

  /** The files of `files` the tree of a document has no line for, and the files its tree names which are not among them. */
  const untreed = (doc, files) => {
    const named = new Set(treeNames(doc));
    return [...files.filter(f => !named.has(f)).map(f => `${f}: is no line of the tree`),
      ...[...named].filter(n => !n.endsWith("/") && !files.includes(n)).map(n => `${n}: is a line of the tree and no file`)];
  };
  check("the tree of docs/structure.md names every file of the project but the copies of the kit, and no file which is not there",
    untreed(readFileSync(path.join(APP, "docs", "structure.md"), "utf8"), projectFiles()));
  const tree = ["## Project structure", "", "```", "proj/", "├── A.md       # a", "├── src/", "│   ├── a.js   # a", "│   │              #   more of a",
    "│   ├── face/ ui/ # kit", "│   └── in/", "│       └── b.js # b", "└── t/", "    └── x.cjs  # t", "```", "", "```", "other/", "└── z.js", "```", ""].join("\n");
  const there = ["A.md", "src/a.js", "src/in/b.js", "t/x.cjs"];
  ok("the search for the files the tree lacks reads folders by their depth and two on a line, and finds a file with no line and a line which is no file",
    treeNames(tree).join() === "A.md,src/,src/a.js,src/face/,src/ui/,src/in/,src/in/b.js,t/,t/x.cjs" && !untreed(tree, there).length
    && has(untreed(tree.replace("│       └── b.js # b\n", ""), there), "src/in/b.js: is no line of the tree")
    && has(untreed(tree, [...there, "src/b.js"]), "src/b.js: is no line of the tree") && has(untreed(tree, there.slice(1)), "A.md: is a line of the tree and no file")
    && !has(untreed(tree, there), "z.js") && untreed("no tree here", there).length === there.length);

  // the same rule on a made-up folder: the lock of a session of Claude Code in `.claude/` is no file of the project, a stranger beside the tree is one,
  // and a line of the tree with no file is found
  const madeFolder = { "": ["README.md", "docs/", "scripts/", ".claude/", ".git/", "work/", "notes.txt"], docs: ["structure.md"], scripts: ["app.js", "notes.txt", "ui/"],
    ".claude": ["scheduled_tasks.lock"], ".git": ["HEAD"], work: ["plan.txt"], "scripts/ui": ["kit.js"] };
  const madeUp = filesBelow((dir) => (madeFolder[dir] ?? []).map(name => ({ name: name.replace(/\/$/, ""), isDirectory: () => name.endsWith("/") })));
  const mapOf = (lines) => ["## Project structure", "", "```", "proj/", ...lines, "```", ""].join("\n");
  const drawn = mapOf(["├── README.md", "├── docs/", "│   └── structure.md", "└── scripts/", "    └── app.js"]);
  ok("the tree of docs/structure.md leaves out the state of the tools in the folder (.claude/, git's folder, the kit's copy) and still finds a stranger file, in the root and in a folder, and a line which is no file",
    madeUp.slice().sort().join() === "README.md,docs/structure.md,notes.txt,scripts/app.js,scripts/notes.txt"
    && untreed(drawn, madeUp).sort().join("|") === "notes.txt: is no line of the tree|scripts/notes.txt: is no line of the tree"
    && !has(untreed(drawn, madeUp), ".claude") && !untreed(mapOf(["├── README.md", "├── docs/", "│   └── structure.md", "├── notes.txt", "└── scripts/", "    ├── app.js", "    └── notes.txt"]), madeUp).length
    && has(untreed(mapOf(["├── README.md", "├── docs/", "│   └── structure.md", "├── notes.txt", "└── scripts/", "    ├── app.js", "    ├── ghost.js", "    └── notes.txt"]), madeUp), "scripts/ghost.js: is a line of the tree and no file"));

  // the work folder is one name in three places: git's ignore file, the skipped paths of the map and the copies the slow checks make of the tree
  const ignoresWork = (text) => text.split(/\r?\n/).some(line => line.trim() === "/work/");
  const copiesLeaveWorkOut = (text) => /const copied = \(rel\) => !\[[^\]]*"work"[^\]]*\]/.test(text);
  ok("the work folder is kept out in all three places: git's ignore file, the map of the tree and the copies the slow checks make of it",
    ignoresWork(readFileSync(path.join(APP, ".gitignore"), "utf8")) && skipped("work") && copiesLeaveWorkOut(readFileSync(path.join(APP, ".checks", "layer.cjs"), "utf8")));
  ok("the search for the places which keep the work folder out finds an ignore file which names data alone and a list of copies which has no work in it, and takes the right ones for none",
    ignoresWork("data/*\n/work/\n") && !ignoresWork("data/*\n!data/wallet.example.json\n") && !ignoresWork("work-notes/\n")
    && copiesLeaveWorkOut('const copied = (rel) => ![".git", "work", "data"].includes(rel);') && !copiesLeaveWorkOut('const copied = (rel) => ![".git", "data"].includes(rel);'));

  // the state wrangler keeps beside the go-between is one name in the same three places
  const ignoresWrangler = (text) => text.split(/\r?\n/).some(line => line.trim() === "/proxy/.wrangler/");
  const copiesLeaveWranglerOut = (text) => /const copied = \(rel\) => !\[[^\]]*"proxy\/\.wrangler"[^\]]*\]/.test(text);
  ok("the state of wrangler is kept out in all three places too: git's ignore file, the map of the tree and the copies the slow checks make of it",
    ignoresWrangler(readFileSync(path.join(APP, ".gitignore"), "utf8")) && skipped("proxy/.wrangler")
    && copiesLeaveWranglerOut(readFileSync(path.join(APP, ".checks", "layer.cjs"), "utf8")));
  ok("the search for the places which keep the state of wrangler out finds an ignore file without it (the folder of the work is not it) and a list of copies without it, and takes the right ones for none; the go-between itself is on the map",
    ignoresWrangler("/work/\n/proxy/.wrangler/\n") && !ignoresWrangler("/work/\n") && !ignoresWrangler("/proxy/\n") && !ignoresWrangler(".wrangler/\n")
    && copiesLeaveWranglerOut('const copied = (rel) => !["work", "proxy/.wrangler", "data"].includes(rel);')
    && !copiesLeaveWranglerOut('const copied = (rel) => !["work", "data"].includes(rel);') && !skipped("proxy") && !skipped("proxy/prices.mjs"));

  // ---- what the browser's stores and a wallet's file are called

  /** The files of `sources` which hold `name` alone between quotes, as a string of its own. */
  const quotedIn = (sources, name) => Object.entries(sources).filter(([, source]) =>
    new RegExp(`(["'\`])${name.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}\\1`).test(code(source))).map(([f]) => f);
  const stores = vm.createContext({});
  vm.runInContext(sources["remember.js"], stores);
  const OWNED = [
    ...vm.runInContext("Object.values(Remember.names)", stores).map(name => [name, "scripts/core/remember.js"]),
    [/DEFAULT_NAME = "([^"]+)"/.exec(sources["local-file.js"])?.[1] ?? "(the default name is not written as DEFAULT_NAME)", "scripts/core/local-file.js"],
  ];
  check("the names of the browser's stores and the default name of a wallet's file stand between quotes in one file each, the file which owns it",
    OWNED.flatMap(([name, owner]) => {
      const where = quotedIn(written, name);
      return where.length === 1 && where[0] === owner ? [] : [`"${name}" stands in ${where.join(", ") || "no file"}, not in ${owner} alone`];
    }));
  ok("the search for a name between quotes finds it in quotes of either kind and in a template, and not as part of a longer text or in a comment",
    quotedIn({ "a.js": 'const x = "fortress-files";', "b.js": "const y = `fortress-files`;", "c.js": "const z = 'fortress-files';",
      "d.js": 'const w = "fortress-files-old"; const v = "a fortress-files b"; // "fortress-files"' }, "fortress-files").join() === "a.js,b.js,c.js");
}

// ---------------------------------------------------------------- the categories the app knows
{
  const { Categories } = loaded;
  const fresh = WalletFile.normalize({ version: WalletFile.FORMAT }).categories;
  ok("a file with no categories gets the three known ones, in their order, with their targets, which are bought and in the plan of investing",
    JSON.stringify(fresh) === JSON.stringify({ equities: { target_pct: 75, buy: true, in_plan: true }, metals: { target_pct: 15, buy: false, in_plan: true },
      bonds: { target_pct: 10, buy: false, in_plan: true } }) && Categories.ids.join() === "equities,metals,bonds", JSON.stringify(fresh));
  ok("each one gets its own copy of them", Categories.defaults().equities !== Categories.defaults().equities
    && JSON.stringify(Categories.defaults()) === JSON.stringify(fresh));
  ok("only the equities are never sold: every other category is, one the app does not know too",
    Categories.sells("equities") === false && ["metals", "bonds", "gems", "toString", "__proto__", undefined].every(c => Categories.sells(c) === true));
  ok("only the metals have a unit: the shares and the bonds are counted in pieces, a category the app does not know has one, as has what is no category",
    Categories.hasUnit("metals") === true && Categories.hasUnit("equities") === false && Categories.hasUnit("bonds") === false
    && ["gems", "toString", "__proto__", "", undefined, null].every(c => Categories.hasUnit(c) === true));
  const list = Categories.metalList("metals");
  const held = [{ unit: "oz", name: "unit_troy_ounce", in_ounce: 1 }, { unit: "g", name: "unit_gram", in_ounce: 31.1034768 }];
  ok("the metals the app knows are gold and silver, each with the key of its name, the currency and the unit of the price the service gives (dollars, the troy ounce), the name the service has it by and the units it can be held in, the ounce and the gram, each with its number in a troy ounce; no other category has a list",
    JSON.stringify(list) === JSON.stringify([{ ticker: "XAU", name: "metal_gold", currency: "USD", unit: "oz", service: "XAUUSD.FOREX", units: held },
      { ticker: "XAG", name: "metal_silver", currency: "USD", unit: "oz", service: "XAGUSD.FOREX", units: held }])
    && ["equities", "bonds", "gems", "toString", "__proto__", undefined].every(c => Categories.metalList(c).length === 0), JSON.stringify(list));
  list[0].ticker = "XPT"; list[1].units[1].in_ounce = 1; list.pop();
  ok("the list is a new copy each time, its units too: changing one changes nothing",
    Categories.metalList("metals").length === 2 && Categories.metalList("metals")[0].ticker === "XAU" && Categories.metalList("metals") !== Categories.metalList("metals")
    && Categories.metalList("metals")[0].units !== Categories.metalList("metals")[0].units && Categories.metalList("metals")[1].units[1].in_ounce === 31.1034768
    && Categories.metal("XAG").units[1].in_ounce === 31.1034768 && Categories.metal("XAG").units !== Categories.metal("XAG").units);
  ok("a gram is 480 grains of 0.06479891 g to a troy ounce, the number the table gives", Math.abs(480 * 0.06479891 - held[1].in_ounce) < 1e-9 && held[0].in_ounce === 1);
  ok("how many units of a price go into an instrument is the number of its unit in a troy ounce for a metal of the list held in a unit the list gives it, 1 for any other: the ounce, a metal of one's own, another unit, another case, another category",
    Categories.quoteUnits("metals", "XAU", "g") === 31.1034768 && Categories.quoteUnits("metals", "XAG", "g") === 31.1034768
    && Categories.quoteUnits("metals", "XAU", "oz") === 1 && Categories.quoteUnits("metals", "XAG", "oz") === 1
    && [["metals", "XAU", "kg"], ["metals", "XAU", "pcs"], ["metals", "XAU", "G"], ["metals", "XAU", " g"], ["metals", "XAU", ""], ["metals", "XAU", undefined],
      ["metals", "XPT", "g"], ["metals", "xau", "g"], ["metals", "", "g"], ["metals", undefined, "g"], ["metals", "toString", "g"], ["metals", "XAU", "toString"],
      ["equities", "XAU", "g"], ["bonds", "XAU", "g"], ["gems", "XAU", "g"], ["toString", "XAU", "g"], ["__proto__", "XAU", "g"], [undefined, "XAU", "g"]]
      .every(args => Categories.quoteUnits(...args) === 1));
  ok("the units of the metals are named in the three languages",
    [["en", "Troy ounce (oz)", "Gram (g)"], ["pl", "Uncja trojańska (oz)", "Gram (g)"], ["pt", "Onça troy (oz)", "Grama (g)"]]
      .every(([l, ounce, gram]) => I18N.t(l, "unit_troy_ounce") === ounce && I18N.t(l, "unit_gram") === gram));
  ok("a metal is found by its ticker as the list writes it, a copy, and none for another ticker or for the name of an object's part",
    Categories.metal("XAG").service === "XAGUSD.FOREX" && Categories.metal("XAG") !== Categories.metal("XAG")
    && ["XPT", "xau", "toString", "__proto__", "", undefined, null, 5].every(t => Categories.metal(t) === undefined));
  ok("the metals are named in the three languages",
    [["en", "Gold", "Silver"], ["pl", "Złoto", "Srebro"], ["pt", "Ouro", "Prata"]]
      .every(([l, gold, silver]) => I18N.t(l, "metal_gold") === gold && I18N.t(l, "metal_silver") === silver));
  const d = example();
  const named = (language, category) => { d.settings.language = language; return Texts.categoryLabel(d, category); };
  ok("a known category is named in the wallet's language, any other by its id",
    ["en", "pl", "pt"].every(l => Categories.ids.every(c => named(l, c) === I18N.t(l, `cat_${c}`) && named(l, c) !== c))
    && ["gems", "toString", "__proto__", "cat_metals"].every(c => named("pl", c) === c));
}

// ---------------------------------------------------------------- what the browser can do
{
  const source = readFileSync(path.join(APP, "scripts", "core", "browser.js"), "utf8");
  /** `Browser` made in a context whose `window` is `window` (none where it is undefined): what a page, or Node, gives it. */
  const browser = (window) => vm.runInContext(`${source}\nBrowser`, vm.createContext(window === undefined ? {} : { window }));
  ok("Browser.can says yes where nothing was checked: with no window, and with a window which was not checked",
    browser().can("xtb") && browser({}).can("xtb") && browser({ FortressCaps: null }).can("files"));
  const found = browser({ FortressCaps: { xtb: false, files: true } });
  ok("Browser.can says no to what the check found missing and yes to what it found, to what it did not name and to a key it does not know",
    !found.can("xtb") && found.can("files") && found.can("prices") && found.can("nothing"));
}

done();
