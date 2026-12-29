// scripts/core/wallet/wallet-file.js
//
// The wallet file: its format version and the migrations of older files, the keys
// filled in (those of a new instrument too), the checks of its values, and reading and
// writing it as JSON.

const WalletFile = (() => {
  const CATEGORY_RENAME = { akcje: "equities", kruszce: "metals", obligacje: "bonds" };
  const ASKED_KINDS = ["days"]; // the price questions an instrument remembers asking: its daily series
  const ASKED_RATES = ["from", "to", "currencies"]; // what is remembered of the rates asked
  const MAX_QUOTE_UNITS = 1e6; // a quotation covers more than this many units of an instrument: a mistake, not a unit

  // ---------------------------------------------------------------- data file

  /**
   * The version of the data file's format, kept in the file as `version`.
   * Whenever the format changes: raise it, add the step to MIGRATIONS and update
   * .tests/format.test.cjs. A file without a version is version 1.
   */
  const FORMAT = 20;

  /** MIGRATIONS[n] turns a file of version n into version n + 1. */
  const MIGRATIONS = {
    // 2: instruments are always bought fractionally, buckets are no longer automatic or manual
    1(data) {
      for(const b of Object.values(data.buckets || {})) {
        if(b.auto === false) delete b.target_pct_in_category; // never counted for a manual bucket
        delete b.auto;
      }
      for(const a of data.assets || []) delete a.fractional;
    },
    // 3: the wallet carries the key of the price service (Alpha Vantage)
    2(data) {
      Base.setDefault(Base.setDefault(data, "settings", {}), "price_api_key", "");
    },
    // 4: price and exchange rate history, and each instrument's symbol at the price service
    3(data) {
      Base.setDefault(data, "prices", {});
      Base.setDefault(data, "fx_history", {});
      for(const a of data.assets || []) Base.setDefault(a, "price_symbol", "");
    },
    // 5: the chosen theme travels with the wallet, like the language
    4(data) {
      Base.setDefault(Base.setDefault(data, "settings", {}), "theme", "system");
    },
    // 6: what nothing reads any more goes: Yahoo symbols (prices now come through
    // price_symbol) and the number of salaries a year (no calculation used it)
    5(data) {
      const s = data.settings || {};
      delete s.fx_yahoo;
      delete s.salaries_per_year;
      for(const a of data.assets || []) delete a.yahoo;
    },
    // 7: the periods of prices and rates the page has asked about and had an answer to
    6(data) {
      Base.setDefault(data, "fx_asked", null);
      for(const a of data.assets || []) Base.setDefault(a, "price_asked", {});
    },
    // 8: what a bond cost (the day of its purchase and the price paid for each of its units),
    // and what bonds earned in each year, by currency
    7(data) {
      Base.setDefault(data, "bond_years", {});
      for(const a of data.assets || []) {
        Base.setDefault(a, "bought", null);
        Base.setDefault(a, "paid", null);
      }
    },
    // 9: a bond's value is counted from the rates of its periods: each instrument has the kind of its series and its
    // rates; what the bonds earned in each year, which no price followed, goes
    8(data) {
      delete data.bond_years;
      for(const a of data.assets || []) {
        Base.setDefault(a, "bond_kind", null);
        Base.setDefault(a, "bond_rates", []);
      }
    },
    // 10: the currency a price paid is in: null is the instrument's own, as it was
    9(data) {
      for(const a of data.assets || []) Base.setDefault(a, "paid_currency", null);
    },
    // 11: the currency a transaction's price is in: null is the instrument's own, as it was
    10(data) {
      for(const t of data.transactions || []) Base.setDefault(t, "currency", null);
    },
    // 12: the currency the wallet counts in (every amount it holds of its own and every worth), the euro, as it was
    11(data) {
      Base.setDefault(Base.setDefault(data, "settings", {}), "base_currency", "EUR");
    },
    // 13: the parts a project keeps, the cash accounts and the home with its loan: a file which was made before keeps both
    12(data) {
      Base.setDefault(data, "parts", ["cash", "loan"]);
    },
    // 14: the emergency fund is a part too, between the two: a file which was made before keeps it (its accounts, target and
    // expenses were always there). An account of the prepayment pot or of the home fund now needs the loan, which a project of version
    // 13 could lack: such a file keeps the loan too, empty, rather than lose the accounts' roles (it is taken out in the settings once
    // they are given another role). The parts and the roles are this step's own, not `Parts.ids`: a later change of that list does
    // not change this step.
    13(data) {
      if(!Array.isArray(data.parts)) return; // no list: every part is kept, as `Parts.complete` gives it
      const at = data.parts.indexOf("loan");
      if(!data.parts.includes("emergency")) data.parts.splice(at < 0 ? data.parts.length : at, 0, "emergency");
      if(!data.parts.includes("loan") && (data.cash || []).some(c => c.role === "prepay" || c.role === "home")) data.parts.push("loan");
    },
    // 15: how many units of an instrument the price service's price covers (an ounce of gold for gold held in grams): 1 for every
    // instrument a file had, whose prices were always in the units it is held in
    14(data) {
      for(const a of data.assets || []) Base.setDefault(a, "quote_units", 1);
    },
    // 16: the day the deposit of the home was paid (`house.deposit_date`): null for every file made before, which counts it from always, as
    // it did. A file with no home leaves it to `Parts.complete`, which gives the home its keys
    15(data) {
      if(data.house && typeof data.house === "object") Base.setDefault(data.house, "deposit_date", null);
    },
    // 17: whether a movement of the cash log is money from outside the wallet (`own`): true for every movement a file had, but those
    // an import of the XTB export brought in (ids `xtb-`), which are money from outside only where their type, the note's text before
    // its colon, is a deposit. The prefix and the types are this step's own, not the import's: a later change of its list does not
    // change what an old file gives.
    16(data) {
      for(const l of Array.isArray(data.cash_log) ? data.cash_log : []) {
        if(!l || typeof l !== "object") continue;
        const imported = String(l.id ?? "").startsWith("xtb-");
        Base.setDefault(l, "own", !imported || String(l.note ?? "").split(":")[0] === "Deposit");
      }
    },
    // 18: the fixed period of the loan (`mortgage.fixed_months`), the rate after it (`variable_rate_pct`) and the fee of a prepayment
    // after it (`variable_fee_pct`): none for every loan a file had, which has one rate and one fee to the end, as it did. A file
    // with no loan leaves them to `Parts.complete`
    17(data) {
      if(!data.mortgage || typeof data.mortgage !== "object") return;
      for(const k of ["fixed_months", "variable_rate_pct", "variable_fee_pct"]) Base.setDefault(data.mortgage, k, null);
    },
    // 19: the prices come from EODHD, which knows an instrument by `CODE.EXCHANGE`: a symbol of the old service without an ending is
    // of the United States (`.US`), `.DEX` is `.XETRA`, `.LIS` is `.LS`, `.FRK` is `.F`, a metal of the list has the symbol of its
    // metal, and any other symbol is emptied, as a wrong one is a question refused. What was asked about (`price_asked`, whose kinds
    // are one now) and the key of the old service are emptied: the key is another company's and goes nowhere else. The prices, rates,
    // history and prices of the instruments are not touched. The tables are this step's own, not `PriceHistory`'s and not
    // `Categories`': a later change of those does not change what an old file gives.
    18(data) {
      const endings = { DEX: "XETRA", LIS: "LS", FRK: "F" };
      const metals = { XAU: "XAUUSD.FOREX", XAG: "XAGUSD.FOREX" };
      const shape = /^[A-Z0-9-]{1,15}\.[A-Z0-9]{1,10}$/;
      for(const a of data.assets || []) {
        if(!a || typeof a !== "object") continue;
        a.price_asked = {};
        if(typeof a.price_symbol !== "string") continue; // a wrong kind is refused by the check, as it was
        if((a.category === "metals" || a.category === "kruszce") && Object.hasOwn(metals, a.ticker)) {
          a.price_symbol = metals[a.ticker];
          continue;
        }
        const text = a.price_symbol.trim().toUpperCase();
        const dot = text.lastIndexOf(".");
        const ending = dot < 0 ? "US" : Object.hasOwn(endings, text.slice(dot + 1)) ? endings[text.slice(dot + 1)] : null;
        const symbol = ending === null ? "" : `${dot < 0 ? text : text.slice(0, dot)}.${ending}`;
        a.price_symbol = shape.test(symbol) ? symbol : "";
      }
      if(data.settings && typeof data.settings === "object") data.settings.price_api_key = "";
    },
    // 20: what belongs to the plan of investing: every category (`in_plan`: true), as each had a target and was counted, and no cash account
    // (`in_plan`: false, with a target of 0), as none was. The step's own, not `Categories`' or `Cash`': a later change of those does not
    // change what an old file gives. The numbers of a wallet are what they were
    19(data) {
      for(const cat of Object.values(data.categories || {})) if(cat && typeof cat === "object") Base.setDefault(cat, "in_plan", true);
      for(const acc of Array.isArray(data.cash) ? data.cash : []) {
        if(!acc || typeof acc !== "object") continue;
        Base.setDefault(acc, "in_plan", false);
        Base.setDefault(acc, "target_pct", 0);
      }
    },
  };

  /** The version a wallet is of, without one 1; throws for one the app does not know. */
  function _version(data) {
    const from = Number(data.version ?? 1);
    if(!Number.isInteger(from) || from < 1 || from > FORMAT) {
      throw new Error(Texts.tr(data, "err_file_version", { version: String(data.version), supported: FORMAT }));
    }
    return from;
  }

  function migrate(data) {
    for(let v = _version(data); v < FORMAT; v++) MIGRATIONS[v](data);
    data.version = FORMAT;
  }

  /** Fills in what an instrument lacks, an id too; its name, category and bucket have no default. */
  function _completeAsset(a) {
    Base.setDefault(a, "id", Base.newId());
    Base.setDefault(a, "ticker", "");
    Base.setDefault(a, "price_symbol", "");
    Base.setDefault(a, "price_asked", {});   // kind of price question (`days`) → [first, last] day asked about
    Base.setDefault(a, "bought", null);      // the day the opening quantity was bought
    Base.setDefault(a, "paid", null);        // the price of one unit of it, in the currency below
    Base.setDefault(a, "paid_currency", null); // the currency of `paid`: one of the wallet's, or null for the instrument's own
    Base.setDefault(a, "bond_kind", null);   // the kind of the series of a bond (`Series.KINDS`), or null
    Base.setDefault(a, "bond_rates", []);    // the percent a year of each period of a bond, in order (`Series.rates`)
    Base.setDefault(a, "opening_quantity", 0);
    Base.setDefault(a, "price", 0);
    Base.setDefault(a, "currency", "EUR");
    Base.setDefault(a, "target_in_bucket", 0);
    Base.setDefault(a, "alert_price", null);
    Base.setDefault(a, "price_updated", null);
    Base.setDefault(a, "unit", "pcs");
    Base.setDefault(a, "quote_units", 1);    // how many of its units the price service's price covers (`PriceHistory.takePrices` divides by it)
    return a;
  }

  /**
   * A complete instrument made of the fields given, with a new id unless they bring one.
   * It checks nothing: see `Instruments.add` and `problems`.
   * @returns {object} a new object, the id its first key
   */
  const instrument = (fields) => _completeAsset({ id: Base.newId(), ...fields });

  /** Migrate an older file (see MIGRATIONS, old Polish category ids) and fill in missing keys. */
  function normalize(data) {
    data = data || {};
    const shape = _shapeProblems(data);
    if(shape.length) throw new Error(_fileError(data, shape));
    migrate(data);
    const s = Base.setDefault(data, "settings", {});
    Base.setDefault(s, "language", I18N.DEFAULT);
    Base.setDefault(s, "theme", "system"); // "system", "light" or "dark"
    Base.setDefault(s, "price_api_key", ""); // private: it lives in your file, never in the repository
    Base.setDefault(s, "base_currency", "EUR"); // one of `Rates.BASES`: the currency of the amounts the owner types and of every worth; a base other than the euro has a rate in `fx`
    Base.setDefault(s, "fx", { USD: 1.09, PLN: 4.3 });
    Base.setDefault(s, "emergency_target", Parts.kept(data, "emergency") ? 10000 : 0); // a project without the fund has none to aim at (a file with no list keeps every part)
    Base.setDefault(s, "monthly_expenses", Parts.kept(data, "emergency") ? 1650 : 0);
    Base.setDefault(s, "net_income", 2600);
    Base.setDefault(s, "prepay_share_pct", 30);
    Base.setDefault(s, "min_prepayment", 1000);
    Base.setDefault(s, "alt_safe_yield_pct", 2.5);
    Base.setDefault(s, "drift_alert_pp", 2);
    Base.setDefault(s, "stale_days", 14);
    Base.setDefault(data, "categories", Categories.defaults());
    for(const cat of Object.values(data.categories)) Base.setDefault(cat, "in_plan", true); // whether the category belongs to the plan of investing
    Base.setDefault(data, "buckets", {});
    Base.setDefault(data, "assets", []);
    Base.setDefault(data, "transactions", []);
    Base.setDefault(data, "cash", []);
    Base.setDefault(data, "cash_log", []);
    Parts.complete(data); // the parts kept, the home and the loan
    Base.setDefault(data, "history", []);
    Base.setDefault(data, "prices", {});     // asset id → date → [open or null, close]
    Base.setDefault(data, "fx_history", {}); // date → units per 1 EUR, like settings.fx
    Base.setDefault(data, "fx_asked", null); // { from, to, currencies } of the rates asked about
    Base.setDefault(data, "strategy_notes", "");
    for(const a of data.assets) _completeAsset(a);
    for(const t of data.transactions) Base.setDefault(t, "currency", null); // the currency of `price`: one of the wallet's, or null for the instrument's own
    for(const l of data.cash_log) Base.setDefault(l, "own", true); // whether the movement is money from outside the wallet (false: what a broker's account earns)
    for(const c of data.cash) {
      Base.setDefault(c, "role", "other");
      Base.setDefault(c, "currency", "EUR");
      Base.setDefault(c, "amount", 0);
      Base.setDefault(c, "in_plan", false); // whether the account belongs to the plan of investing
      Base.setDefault(c, "target_pct", 0);  // its target in the plan: 0 outside it
    }
    // deleting and booking go by id: without one, an item could not be told from the others
    for(const x of [...data.transactions, ...data.cash, ...data.cash_log, ...data.mortgage.events]) {
      if(Base.isBlank(x.id)) x.id = Base.newId();
    }
    _migrateCategories(data);
    return data;
  }

  function _migrateCategories(data) {
    const old = (k) => Object.hasOwn(CATEGORY_RENAME, k);
    if(!Object.keys(data.categories).some(old)) return;
    const ren = (k) => old(k) ? CATEGORY_RENAME[k] : k;
    data.categories = Object.fromEntries(Object.entries(data.categories).map(([k, v]) => [ren(k), v]));
    for(const b of Object.values(data.buckets)) b.category = ren(b.category);
    for(const a of data.assets) a.category = ren(a.category);
    for(const snap of data.history) {
      for(const [oldId, newKey] of Object.entries(CATEGORY_RENAME)) {
        if(`cat_${oldId}` in snap) { snap[`cat_${newKey}`] = snap[`cat_${oldId}`]; delete snap[`cat_${oldId}`]; }
      }
    }
  }

  // ---------------------------------------------------------------- checking a wallet

  const _isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

  /** The places to correct as one text: the first ten of them. */
  const problemList = (found) => found.slice(0, 10).join("; ")
    + (found.length > 10 ? ` … (+${found.length - 10})` : "");

  /** The refusal of a file, naming the places to correct. */
  function _fileError(data, found) {
    return Texts.tr(data, "err_file_invalid", { problems: problemList(found) });
  }

  /**
   * The checks of one value each: `kind(where, value)` notes a problem in `out`
   * and answers whether the value is fine. `maybe(kind)` lets an empty value pass.
   */
  function _checker(data, out) {
    const bad = (where, key) => { out.push(`${where}: ${Texts.tr(data, key)}`); return false; };
    const c = {
      object: (w, v) => _isObj(v) || bad(w, "val_object"),
      list: (w, v) => Array.isArray(v) || bad(w, "val_list"),
      text: (w, v) => typeof v === "string" || bad(w, "val_text"),
      // NaN and Infinity are no labels: a file would hold them as null
      label: (w, v) => typeof v === "string" || Number.isFinite(v) || bad(w, "val_text"),
      name: (w, v) => (typeof v === "string" && v.trim() !== "" && !Base.isReserved(v)) || bad(w, "val_name"),
      number: (w, v) => Base.isNumeric(v) || bad(w, "val_number"),
      positive: (w, v) => (Base.isNumeric(v) && Number(v) >= 0) || bad(w, "val_positive"),
      // a number above 0 and at most a million, as a number: how many units a quotation covers
      factor: (w, v) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= MAX_QUOTE_UNITS) || bad(w, "val_factor"),
      rate: (w, v) => Rates.isRate(v) || bad(w, "val_rate"),
      // a share: a number from 0 to 100
      share: (w, v) => (Base.isNumeric(v) && Number(v) >= 0 && Number(v) <= 100) || bad(w, "val_share"),
      date: (w, v) => (typeof v === "string" && Dates.isDate(v)) || bad(w, "val_date"),
      // an item of the plan outside it: its target is 0 (or none), as nothing outside the plan is aimed at
      aimless: (w, item) => item.in_plan !== false || !Number(item.target_pct) || bad(`${w}.target_pct`, "val_plan_off"),
      // two days written alone, without a time, the first no later than the second
      period: (w, v) => (Array.isArray(v) && v.length === 2 && Dates.isDay(v[0]) && Dates.isDay(v[1]) && v[0] <= v[1])
        || bad(w, "val_period"),
      code: (w, v) => (typeof v === "string" && Rates.isCode(v)) || bad(w, "val_code"),
      choice: (list) => (w, v) => list.includes(v) || bad(w, "val_choice"),
      maybe: (kind) => (w, v) => Base.isBlank(v) || kind(w, v),
      /** A map's keys: none reserved. */
      keys: (w, v) => Object.keys(v).every(k => !Base.isReserved(k) || bad(`${w}.${k}`, "val_name")),
      /** The ids of the categories: none begins with `account:`, as the key of an account in the plan does (`Valuation.planKey`). */
      categoryIds: (w, v) => Object.keys(v).every(k => !k.startsWith("account:") || bad(`${w}.${k}`, "val_category_id")),
      // the fixed period of the loan: a whole number of payments from 1 to its term
      fixed: (term) => (w, v) => (Number.isInteger(v) && v >= 1 && v <= term) || bad(w, "val_fixed"),
      // a value which needs another one, given
      needs: (other) => (w) => !Base.isBlank(other) || bad(w, "val_needs_fixed"),
    };
    return c;
  }

  /** Where the parts of a file are of the wrong kind: an object, a list, items that are objects. */
  function _shapeProblems(data) {
    if(!_isObj(data)) return [`(file): ${Texts.tr(null, "val_object")}`];
    const out = [];
    const c = _checker(data, out);
    const part = (name, kind, items) => {
      const v = data[name];
      if(v === undefined || !c[kind](name, v) || !items) return;
      // a list is walked with its holes, which a file would hold as null
      if(kind === "list") for(const [i, item] of v.entries()) c.object(`${name}[${i}]`, item);
      else for(const [k, item] of Object.entries(v)) c.object(`${name}.${k}`, item);
    };
    part("settings", "object");
    part("categories", "object", true);
    part("buckets", "object", true);
    part("assets", "list", true);
    part("transactions", "list", true);
    part("cash", "list", true);
    part("cash_log", "list", true);
    part("parts", "list");
    part("house", "object");
    part("mortgage", "object");
    part("history", "list", true);
    part("prices", "object", true);
    part("fx_history", "object", true);
    if(_isObj(data.settings) && data.settings.fx !== undefined) c.object("settings.fx", data.settings.fx);
    if(_isObj(data.mortgage) && data.mortgage.events !== undefined && c.list("mortgage.events", data.mortgage.events)) {
      for(const [i, e] of data.mortgage.events.entries()) c.object(`mortgage.events[${i}]`, e);
    }
    return out;
  }

  const _each = (list, name, fn) => list.forEach((item, i) => fn(`${name}[${i}]`, item));

  /** The values of the settings, the strategy notes, the categories and the buckets. */
  function _settingsProblems(data, c) {
    const s = data.settings;
    c.text("settings.language", s.language);
    c.text("settings.theme", s.theme);
    c.text("settings.price_api_key", s.price_api_key);
    c.keys("settings.fx", s.fx);
    for(const [cur, rate] of Object.entries(s.fx)) c.rate(`settings.fx.${cur}`, rate);
    // the base currency is one of three, and a base other than the euro is a currency with a rate: nothing else could be counted in it
    if(c.choice(Rates.BASES)("settings.base_currency", s.base_currency) && s.base_currency !== "EUR" && !Object.hasOwn(s.fx, s.base_currency)) {
      c.rate(`settings.fx.${s.base_currency}`, undefined);
    }
    for(const k of ["emergency_target", "monthly_expenses", "net_income", "prepay_share_pct",
      "min_prepayment", "drift_alert_pp", "stale_days"]) c.maybe(c.positive)(`settings.${k}`, s[k]);
    c.maybe(c.number)("settings.alt_safe_yield_pct", s.alt_safe_yield_pct);
    c.text("strategy_notes", data.strategy_notes);

    c.keys("categories", data.categories);
    c.categoryIds("categories", data.categories);
    for(const [k, cat] of Object.entries(data.categories)) {
      c.maybe(c.positive)(`categories.${k}.target_pct`, cat.target_pct);
      c.maybe(c.choice([true, false]))(`categories.${k}.in_plan`, cat.in_plan); // a wallet in memory may lack the key: a category is then in the plan
      c.aimless(`categories.${k}`, cat);
    }
    c.keys("buckets", data.buckets);
    for(const [k, b] of Object.entries(data.buckets)) {
      c.text(`buckets.${k}.category`, b.category);
      c.maybe(c.positive)(`buckets.${k}.target_pct_in_category`, b.target_pct_in_category);
      c.maybe(c.positive)(`buckets.${k}.max_pct_in_category`, b.max_pct_in_category);
    }
  }

  /** The values of the instruments, each id once, and of what was asked about each. */
  function _assetProblems(data, c, out) {
    const ids = new Set();
    _each(data.assets, "assets", (w, a) => {
      if(c.name(`${w}.id`, a.id) && ids.has(a.id)) out.push(`${w}.id: ${Texts.tr(data, "val_unique")}`);
      ids.add(a.id);
      c.label(`${w}.name`, a.name ?? "");
      for(const k of ["ticker", "price_symbol", "currency", "unit"]) c.text(`${w}.${k}`, a[k]);
      for(const k of ["category", "bucket"]) c.label(`${w}.${k}`, a[k] ?? "");
      c.maybe(c.number)(`${w}.opening_quantity`, a.opening_quantity);
      c.maybe(c.positive)(`${w}.price`, a.price);
      c.maybe(c.positive)(`${w}.target_in_bucket`, a.target_in_bucket);
      c.maybe(c.number)(`${w}.alert_price`, a.alert_price);
      c.maybe(c.date)(`${w}.price_updated`, a.price_updated);
      c.maybe(c.date)(`${w}.maturity`, a.maturity);
      c.maybe(c.date)(`${w}.bought`, a.bought);
      c.maybe(c.positive)(`${w}.paid`, a.paid);
      c.factor(`${w}.quote_units`, a.quote_units);
      if(a.paid_currency !== null) c.choice(Rates.currencies(data))(`${w}.paid_currency`, a.paid_currency); // none, or a currency of the wallet
      if(a.bond_kind !== null) c.choice(Object.keys(Series.KINDS))(`${w}.bond_kind`, a.bond_kind); // none or a kind of the series: no empty text
      // a list is walked with its holes, which a file would hold as null
      if(c.list(`${w}.bond_rates`, a.bond_rates)) for(const [i, rate] of a.bond_rates.entries()) c.share(`${w}.bond_rates[${i}]`, rate);
      if(c.object(`${w}.price_asked`, a.price_asked)) {
        for(const [kind, period] of Object.entries(a.price_asked)) {
          const at = `${w}.price_asked.${kind}`;
          if(c.choice(ASKED_KINDS)(at, kind)) c.period(at, period);
        }
      }
    });
  }

  /** The values of the transactions, the cash accounts and their movements. */
  function _moneyProblems(data, c) {
    _each(data.transactions, "transactions", (w, t) => {
      c.label(`${w}.id`, t.id);
      c.label(`${w}.asset_id`, t.asset_id);
      c.date(`${w}.date`, t.date);
      c.choice(Transactions.TYPES)(`${w}.type`, t.type);
      c.number(`${w}.quantity`, t.quantity);
      c.maybe(c.positive)(`${w}.price`, t.price);
      if(t.currency !== null && t.currency !== undefined) c.choice(Rates.currencies(data))(`${w}.currency`, t.currency); // none (a transaction made without the key too), or a currency of the wallet
      c.maybe(c.number)(`${w}.fee`, t.fee);
    });
    _each(data.cash, "cash", (w, a) => {
      c.label(`${w}.id`, a.id ?? "");
      c.label(`${w}.name`, a.name ?? "");
      c.choice(Cash.ROLES)(`${w}.role`, a.role);
      c.text(`${w}.currency`, a.currency);
      c.maybe(c.number)(`${w}.amount`, a.amount);
      c.maybe(c.choice([true, false]))(`${w}.in_plan`, a.in_plan); // a wallet in memory may lack both keys: an account is then outside the plan
      c.maybe(c.share)(`${w}.target_pct`, a.target_pct);
      c.aimless(w, a);
    });
    _each(data.cash_log, "cash_log", (w, l) => {
      c.date(`${w}.date`, l.date);
      c.label(`${w}.account_id`, l.account_id ?? "");
      c.number(`${w}.amount`, l.amount);
      c.choice([true, false])(`${w}.own`, l.own);
    });
  }

  /**
   * The parts a project keeps: known ones, each once; and a part which is not kept holds nothing, which every place that holds
   * something is named for, with the part (the emergency fund's accounts and the cash accounts lie in one list, `cash`).
   */
  function _partProblems(data, c, out) {
    const listed = Array.isArray(data.parts) ? data.parts : [];
    for(const [i, id] of listed.entries()) {
      if(c.choice(Parts.ids)(`parts[${i}]`, id) && listed.indexOf(id) !== i) out.push(`parts[${i}]: ${Texts.tr(data, "val_unique")}`);
    }
    for(const id of Parts.ids) {
      if(Parts.kept(data, id)) continue;
      const part = Texts.tr(data, Parts.nameKey(id));
      for(const place of Parts.places(data, id)) out.push(`${place}: ${Texts.tr(data, "val_part_off", { part })}`);
    }
  }

  /** The values of the home and the loan with its events. */
  function _homeProblems(data, c) {
    const h = data.house, m = data.mortgage;
    for(const k of ["purchase_price", "value", "deposit_paid"]) c.maybe(c.positive)(`house.${k}`, h[k]);
    c.maybe(c.date)("house.deed_date", h.deed_date);
    c.maybe(c.date)("house.deposit_date", h.deposit_date);
    for(const k of ["amount", "term_months", "prepayment_fee_pct"]) c.maybe(c.positive)(`mortgage.${k}`, m[k]);
    c.maybe(c.number)("mortgage.rate_pct", m.rate_pct);
    c.maybe(c.date)("mortgage.first_payment_date", m.first_payment_date);
    c.maybe(c.number)("mortgage.bank_payment", m.bank_payment);
    c.maybe(c.choice(Mortgage.MODES))("mortgage.default_mode", m.default_mode);
    c.maybe(c.fixed(Number(m.term_months)))("mortgage.fixed_months", m.fixed_months);
    c.maybe(c.share)("mortgage.variable_rate_pct", m.variable_rate_pct);
    if(!Base.isBlank(m.variable_rate_pct)) c.needs(m.fixed_months)("mortgage.variable_rate_pct");
    c.maybe(c.share)("mortgage.variable_fee_pct", m.variable_fee_pct);
    _each(m.events, "mortgage.events", (w, e) => {
      c.date(`${w}.date`, e.date);
      c.choice(["payment", "prepayment"])(`${w}.type`, e.type);
      c.number(`${w}.amount`, e.amount);
      for(const k of ["interest", "principal", "fee_pct"]) c.maybe(c.number)(`${w}.${k}`, e[k]);
      c.maybe(c.choice(Mortgage.MODES))(`${w}.mode`, e.mode);
    });
  }

  /** The values of the history, the stored prices and rates and what was asked of the rate service. */
  function _recordProblems(data, c, out) {
    _each(data.history, "history", (w, snap) => {
      c.date(`${w}.date`, snap.date);
      for(const [k, v] of Object.entries(snap)) if(k !== "date") c.maybe(c.number)(`${w}.${k}`, v);
    });
    c.keys("prices", data.prices);
    for(const [id, days] of Object.entries(data.prices)) {
      for(const [day, p] of Object.entries(days)) {
        const w = `prices.${id}.${day}`;
        if(!c.date(w, day)) continue;
        if(!Array.isArray(p) || p.length !== 2) { out.push(`${w}: ${Texts.tr(data, "val_price_day")}`); continue; }
        c.maybe(c.positive)(`${w}[0]`, p[0]);
        c.positive(`${w}[1]`, p[1]);
      }
    }
    for(const [day, rates] of Object.entries(data.fx_history)) {
      c.date(`fx_history.${day}`, day);
      c.keys(`fx_history.${day}`, rates);
      for(const [cur, rate] of Object.entries(rates)) c.rate(`fx_history.${day}.${cur}`, rate);
    }
    const asked = data.fx_asked;
    if(asked !== null && c.object("fx_asked", asked)) {
      for(const k of Object.keys(asked)) c.choice(ASKED_RATES)(`fx_asked.${k}`, k);
      c.period("fx_asked", [asked.from, asked.to]);
      if(c.list("fx_asked.currencies", asked.currencies)) {
        for(const [i, code] of asked.currencies.entries()) c.code(`fx_asked.currencies[${i}]`, code);
      }
    }
  }

  /**
   * What is wrong with the values of a wallet after `normalize`, as "where: what was
   * expected". Nothing is repaired: a file with a wrong value is refused, so nothing
   * in it changes without you. The parts of the file are held to their kind one after the other.
   * @returns {string[]}
   */
  function problems(data) {
    const out = [];
    const c = _checker(data, out);
    for(const part of [_settingsProblems, _assetProblems, _moneyProblems, _partProblems, _homeProblems, _recordProblems]) part(data, c, out);
    return out;
  }

  /** The places `problems` names; a wallet with none has to add up too, or this throws. */
  function _inspect(data) {
    const found = problems(data);
    if(!found.length) Valuation.summary(data); // throws on what the values cannot give, e.g. a currency without a rate
    return found;
  }

  /**
   * Why a wallet, as it stands, would not open: its shape and version, which
   * `normalize` holds a file to, then the places of `problems`, else what
   * `Valuation.summary` cannot work out. Changes nothing. `Store.changed` holds a
   * change to this.
   * @returns {string[]} empty for a wallet that is fine
   */
  function check(data) {
    try {
      const shape = _shapeProblems(data);
      if(shape.length) return shape; // the values of a misshapen wallet are not looked into
      _version(data);
      return _inspect(data);
    }
    catch(e) { return [e.message]; }
  }

  /** The text written to a data file: pretty JSON, stable order, the version first. */
  const serialize = ({ version = FORMAT, ...rest }) => JSON.stringify({ version, ...rest }, null, 2) + "\n";

  /** Parses a data file (JSON). */
  function parse(text) {
    let raw;
    try { raw = JSON.parse(text); }
    catch(e) { throw new Error(`Not a valid wallet file (JSON): ${e.message}`); }
    if(!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Not a valid wallet file");
    const data = normalize(raw);
    const found = _inspect(data);
    if(found.length) throw new Error(_fileError(data, found));
    return data;
  }

  return { FORMAT, instrument, normalize, check, problemList, serialize, parse };
})();
