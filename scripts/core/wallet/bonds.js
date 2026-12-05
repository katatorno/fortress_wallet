// scripts/core/wallet/bonds.js
//
// Bonds, the instruments of the category "bonds", in the currency they are held in: what is known of
// each (the kind of its series, the maturity, the day it was bought, the price paid), what a unit is
// worth on a day, counted from the rates entered for its periods or the price entered, what the held ones cost,
// are worth and gained, those sums by currency, the periods of each, the types of bond a new one is of (general ones, whose price
// is typed, and the Polish retail series), a new bond of either, the saves of their table and of their rates, and what the bonds
// of a currency cost and were worth, day by day.

const Bonds = (() => {
  /** The maturity of a bond: the file's, else the series' in its name, else null. */
  const maturity = (asset) => Series.known(asset).maturity;

  /**
   * Starts the replay of a bond's opening quantity and transactions, the one count of what its units cost, in its
   * currency: the opening quantity at the price paid; then the transactions by date, those of a day with the sales
   * last. A purchase adds its quantity at its price (counted into the bond's currency at the rate of its day where the
   * transaction names another currency), without a fee; what takes units away (a sale, an adjustment
   * below 0) takes the share of the cost they are of the units held, the whole of it when they are all, and a sale's
   * profit is what it brought in less the cost it took out; an adjustment up adds none. With nothing held the
   * cost is 0. While units of the opening quantity with no price paid are held the cost is not known (null), and
   * neither is the profit of what is sold meanwhile: it is not counted, and the cost is known again at 0 once
   * nothing is held. A bond is not held before the day it enters: its opening quantity enters on the day it was
   * bought, or on that of its first transaction where that is earlier, one with no known day is there from the start.
   * @param {?string} bought  the day it was bought, as `Series.known` tells it
   * @param {?number} paid  the price paid, as `Series.known` tells it
   * @returns {(day:?string) => {units:number, cost:?number, profit:number}} the state at the end of `day`, or at the
   *   end of the transactions where `day` is null; it is asked for days which do not go back
   */
  function _walk(data, asset, bought, paid) {
    const moves = data.transactions.filter(t => t.asset_id === asset.id)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.type === "sell" ? 1 : 0) - (b.type === "sell" ? 1 : 0));
    const enters = bought && moves.length && moves[0].date.slice(0, 10) < bought ? moves[0].date.slice(0, 10) : bought;
    let units = Number(asset.opening_quantity || 0), profit = 0, next = 0;
    let cost = units ? (paid === null ? null : units * paid) : 0;
    // the price of a transaction in the bond's currency: as it is, or counted from the currency the transaction names at the rate of its day
    const priced = (t) => {
      const price = Number(t.price || 0);
      return Base.isBlank(t.currency) || t.currency === asset.currency ? price
        : price * WalletHistory.rateOn(data, asset.currency, t.date.slice(0, 10)) / WalletHistory.rateOn(data, t.currency, t.date.slice(0, 10));
    };
    return (day) => {
      if(day !== null && enters && enters > day) return { units: 0, cost: 0, profit: 0 };
      for(; next < moves.length; next++) {
        const t = moves[next];
        if(day !== null && t.date.slice(0, 10) > day) break;
        const q = Transactions.change(t);
        if(cost !== null) {
          if(q < 0) {
            const taken = cost * (units > 0 ? Math.min(-q / units, 1) : 1);
            cost -= taken;
            if(t.type === "sell") profit += -q * priced(t) - taken;
          }
          else if(t.type === "buy") cost += q * priced(t);
        }
        units = Transactions.settled(units + q);
        if(units === 0) cost = 0;
      }
      return { units, cost, profit };
    };
  }

  /**
   * The state of a bond's units and cost at the end of `day` (see `_walk`), or at the end of its transactions where
   * `day` is null.
   * @returns {{units:number, cost:?number, profit:number}}
   */
  const _replay = (data, asset, bought, paid, day = null) => _walk(data, asset, bought, paid)(day);

  /**
   * What one period of a bond's rates gave and is worth, for the units held (`Series.periods` for one unit).
   * @typedef {object} BondPeriod
   * @property {number} n  from 1
   * @property {string} from  the day the period begins
   * @property {string} to  the first day after it
   * @property {?number} rate  percent a year, null where none is entered
   * @property {boolean} running  whether the day asked about is in it
   * @property {?number} earned  what the units gave in it up to that day, null without a rate
   * @property {number} value  what the units are worth at its end, in the running one on the day
   */

  /**
   * The bonds which are not sold out, in the wallet's order, each one's units and what is known of it, in its own
   * currency, on `on` (today by default): `price` is the one which holds that day, counted from the rates (`counted`)
   * or entered, and `value`, `gain` and `value_base` go with it.
   * @param {?string} [on]
   * @returns {Array<{id:string, name:string, currency:string, units:number, fixed:boolean, kind:?string,
   *   maturity:?string, bought:?string, paid:?number, named:string[], counted:boolean, rates:number[],
   *   periods:BondPeriod[], missing:number[], price:number, cost:?number, value:number, gain:?number,
   *   value_base:number}>}  `fixed` when it has transactions, `kind` one of `Series.KINDS` or null, `named` the fields
   *   taken from its name, `rates` those the file holds, `periods` those begun by `on` for the units held, `missing`
   *   the numbers of those which have no rate, `cost` and `gain` null while the cost is not known, `value_base`
   *   through the exchange rates
   */
  function rows(data, on = null) {
    const day = Dates.parse(on) || Dates.today();
    return Valuation.positions(data, day).filter(p => p.category === "bonds" && !Instruments.soldOut(data, p)).map(p => {
      const { kind, maturity, bought, paid, named } = Series.known(p);
      const value = p.quantity * p.price;
      const cost = _replay(data, p, bought, paid).cost;
      const periods = Series.periods(p, day).map(x => ({ n: x.n, from: x.from, to: x.to, rate: x.rate, running: x.running,
        earned: x.interest === null ? null : x.interest * p.quantity, value: x.price * p.quantity }));
      return { id: p.id, name: p.name, currency: p.currency, units: p.quantity,
        fixed: data.transactions.some(t => t.asset_id === p.id), kind, maturity, bought, paid, named, counted: p.counted,
        rates: Series.rates(p), periods, missing: periods.filter(x => x.rate === null).map(x => x.n),
        price: p.price, cost, value, gain: cost === null ? null : value - cost, value_base: p.value_base };
    });
  }

  /** The rows summed by currency, in the order each is first met. */
  function _totals(list) {
    const out = [];
    for(const r of list) {
      let sum = out.find(t => t.currency === r.currency);
      if(!sum) out.push(sum = { currency: r.currency, value: 0, value_base: 0, cost: 0, gain: 0, unknown: 0 });
      sum.value += r.value;
      sum.value_base += r.value_base;
      if(r.cost === null) sum.unknown += 1;
      else { sum.cost += r.cost; sum.gain += r.gain; }
    }
    return out;
  }

  /**
   * What the bonds of each currency are worth on `on` (today by default), in it and in the base currency, and cost and gained: the
   * sums of the rows, `cost` and `gain` of those whose cost is known, `unknown` the number of those whose cost is not.
   * @param {?string} [on]
   * @returns {Array<{currency:string, value:number, value_base:number, cost:number, gain:number, unknown:number}>}
   */
  const totals = (data, on = null) => _totals(rows(data, on));

  /**
   * A day written as a date, or null for an empty one; throws Rules.RuleError which names
   * the bond too.
   */
  function _day(data, value, key, row) {
    try { return Rules.date(data, value, key); }
    catch(e) {
      if(e instanceof Rules.RuleError) throw new Rules.RuleError(e.key, { field: `${row} · ${Texts.tr(data, key)}` });
      throw e;
    }
  }

  /**
   * The kind a row of the table gives a bond: undefined where it has none (the kind stays), null for an empty one, else
   * one of the kinds, for a bond in zlotys only. Throws Rules.RuleError.
   */
  function _kind(data, asset, value, row) {
    if(value === undefined) return undefined;
    if(Base.isBlank(value)) return null;
    if(!Object.keys(Series.KINDS).includes(value)) {
      throw new Rules.RuleError("err_value_choice", { field: `${row} · ${Texts.tr(data, "col_kind")}` });
    }
    if(asset.currency !== "PLN") throw new Rules.RuleError("err_bond_kind_currency", { name: row });
    return value;
  }

  /** The name a row gives a bond, trimmed: the bond's own where the row has none. Throws Rules.RuleError for an empty one. */
  function _name(value, asset) {
    if(value === undefined || value === asset.name) return asset.name;
    if(typeof value !== "string" || value.trim() === "") throw new Rules.RuleError("warn_name_required");
    return value.trim();
  }

  /**
   * The bucket a row puts a bond in: its own where the row has none, else one of the buckets of the bonds. Throws
   * Rules.RuleError for one there is none of and for one of another category.
   */
  function _bucket(data, value, buckets, asset) {
    if(value === undefined || value === asset.bucket) return asset.bucket;
    if(typeof value !== "string" || !Object.hasOwn(data.buckets, value)) throw new Rules.RuleError("warn_bucket_required");
    if(!buckets.includes(value)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_bucket") });
    return value;
  }

  /**
   * Saves the table of bonds. Every row is checked before any is saved: `id` names a bond; a row with `delete` takes
   * the bond away as the instruments' table does (`Instruments.save`: its transactions and its prices go too, the
   * percentages of its bucket are brought back to 100) and is looked at no further; `name` is a text, not empty once
   * trimmed, and is saved trimmed; `bucket` is one of the buckets of the bonds, and a bond moved to it starts there at 0
   * as in the instruments' table, with the percentages of both buckets brought back to 100 (a row without either leaves
   * it as it is); `units` (0 or more, empty is 0, and whole where it changes: a number the bond holds already is not asked to be) is
   * the opening quantity, of a bond without transactions only, and of another it is not read; `paid` is empty or 0 or more, in the currency of the bond (a bond has no other currency of
   * its purchase: its `paid_currency` is saved as null); `bought` and `maturity` are empty
   * or days of the calendar, the maturity not before the purchase; `kind` is empty or one of the kinds, for a bond in
   * zlotys only, and a row without it leaves the kind as it is; a bond whose kind changes keeps as many of its rates as
   * the new kind has (an empty kind keeps them all); `price` is 0 or more, empty is 0, and a changed one dates the price
   * `on`, but of a bond counted from its rates (`Series.price`, as the save finds it) it is not read. Bonds not among
   * the rows stay as they are. Throws Rules.RuleError and leaves the data as it was.
   * @param {Array<{id:string, delete?:boolean, name?:any, bucket?:any, units:any, paid:any, bought:any, maturity:any, kind?:any,
   *   price:any}>} rows
   * @param {?string} [on]  the day of a changed price, today by default
   * @returns {{buckets:string[]}} the buckets whose percentages were brought back to 100 by a deletion or a move
   */
  function save(data, rows, on = null) {
    const date = Rules.date(data, on, "field_date") || Dates.today();
    const bonds = new Map(data.assets.filter(a => a.category === "bonds").map(a => [a.id, a]));
    const buckets = Buckets.of(data, "bonds");
    const fixed = new Set(data.transactions.map(t => t.asset_id));
    const checked = rows.map(r => {
      const a = bonds.get(r.id);
      if(!a) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
      if(r.delete) return { a, gone: true };
      const row = String(a.name ?? "").trim();
      const number = (v, key, fallback) => Base.isBlank(v) ? fallback : Rules.number(data, v, key, 0, Infinity, row);
      const units = fixed.has(a.id) ? null : number(r.units, "col_quantity", 0);
      // units are whole where they change: a fraction a file holds is left as it is
      if(units !== null && units !== Number(a.opening_quantity) && !Number.isInteger(units)) {
        throw new Rules.RuleError("err_bond_units_whole", { field: `${row} · ${Texts.tr(data, "col_units")}` });
      }
      const paid = number(r.paid, "col_paid", null);
      const price = Series.price(a, date) === null ? number(r.price, "col_price", 0) : null;
      const bought = _day(data, r.bought, "col_bought", row);
      const until = _day(data, r.maturity, "col_maturity", row);
      if(bought && until && until < bought) {
        throw new Rules.RuleError("err_bond_maturity", { name: row, bought: Dates.dayMonthYear(bought), maturity: Dates.dayMonthYear(until) });
      }
      return { a, units, paid, price, bought, maturity: until, kind: _kind(data, a, r.kind, row),
        name: _name(r.name, a), bucket: _bucket(data, r.bucket, buckets, a) };
    });
    const sent = [];
    for(const { a, gone, units, paid, price, bought, maturity: until, kind, name, bucket } of checked) {
      if(gone) { sent.push({ id: a.id, delete: true }); continue; }
      if(units !== null) a.opening_quantity = units;
      if(price !== null) {
        if(Math.abs(price - Number(a.price)) > 1e-9) a.price_updated = date;
        a.price = price;
      }
      Object.assign(a, { paid, bought, maturity: until, paid_currency: null, name });
      if(kind !== undefined) {
        if(kind !== null && kind !== Series.known(a).kind) a.bond_rates = Series.rates(a).slice(0, Series.count(kind));
        a.bond_kind = kind;
      }
      // moved as the instruments' table moves one: it starts at 0 in the new bucket, and the buckets are brought back to 100
      if(bucket !== a.bucket) sent.push({ ...a, bucket, delete: false });
    }
    return { buckets: sent.length ? Instruments.save(data, sent, date).buckets : [] };
  }

  /**
   * Saves the rates of a bond whose kind is known (`Series.known`): the percent a year of each period in turn, each a
   * number from 0 to 100 or empty; an empty one only at the end, where it is left out, and no more than
   * `Series.count` of its kind (one where the first holds to the end). Throws Rules.RuleError and leaves the data as
   * it was.
   * @param {string} id  of a bond
   * @param {Array<any>} rates
   */
  function saveRates(data, id, rates) {
    const a = data.assets.find(x => x.id === id && x.category === "bonds");
    if(!a) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
    const name = String(a.name ?? "").trim();
    const { kind } = Series.known(a);
    if(!kind) throw new Rules.RuleError("err_bond_kind_none", { name });
    if(!Array.isArray(rates)) throw new Rules.RuleError("err_value_number", { field: `${name} · ${Texts.tr(data, "col_rate")}` });
    const list = [];
    let ended = false;
    for(const v of rates) {
      if(Base.isBlank(v)) { ended = true; continue; }
      if(ended) throw new Rules.RuleError("err_bond_rates_gap", { name });
      list.push(Rules.number(data, v, "col_rate", 0, 100, name));
    }
    if(list.length > Series.count(kind)) {
      throw new Rules.RuleError("err_bond_rates_count", { name, kind, count: Series.count(kind) });
    }
    a.bond_rates = list;
  }

  // the fields a type of bond asks for, in the order the form shows them: a Polish series is its own kind, so it is not asked for
  const _GENERIC_FIELDS = Object.freeze(["name", "currency", "bought", "units", "price", "maturity", "bucket"]);
  const _POLISH_FIELDS = Object.freeze(["bought", "units", "bucket"]);

  // the key of the name and of the description of each series of `Series.KINDS`, written whole (a text key is never put together)
  const _POLISH_TEXTS = {
    OTS: ["bond_kind_ots", "bond_kind_ots_help"],
    ROR: ["bond_kind_ror", "bond_kind_ror_help"],
    DOR: ["bond_kind_dor", "bond_kind_dor_help"],
    TOS: ["bond_kind_tos", "bond_kind_tos_help"],
    COI: ["bond_kind_coi", "bond_kind_coi_help"],
    EDO: ["bond_kind_edo", "bond_kind_edo_help"],
    ROS: ["bond_kind_ros", "bond_kind_ros_help"],
    ROD: ["bond_kind_rod", "bond_kind_rod_help"],
  };

  // the general types, in the order the form lists them: the id, the key of the name, of the description
  const _GENERIC_TYPES = [
    ["government", "bond_type_government", "bond_type_government_help"],
    ["bill", "bond_type_bill", "bond_type_bill_help"],
    ["linked", "bond_type_linked", "bond_type_linked_help"],
    ["savings", "bond_type_savings", "bond_type_savings_help"],
    ["corporate", "bond_type_corporate", "bond_type_corporate_help"],
    ["municipal", "bond_type_municipal", "bond_type_municipal_help"],
    ["other", "bond_type_other", "bond_type_other_help"],
  ];

  /**
   * The types of bond the form of a new bond lists, the one table of them: the general types first (a bond of any country,
   * whose price is typed and from which nothing is counted), then the eight Polish retail series of `Series.KINDS`, in
   * its order. Each is `{ id, group, name, help, note, label, fields, nominal }`: the `id` (a general type's own, a
   * Polish one's series), the `group` (`generic` or `polish`), the keys of its `name` and of its `help` (one sentence on what
   * it is), the key of a further `note` to say under them, the key of a `label` with `{name}` for the list (null: the
   * name is the label), the `fields` the form asks for, in order (`name`, `currency`, `bought`, `units`, `price`, `maturity`,
   * `bucket`), and the `nominal` zlotys of a unit of it (`Series.NOMINAL`, null where a unit has none).
   * @returns {Array<{id:string, group:string, name:string, help:string, note:string, label:?string, fields:string[], nominal:?number}>} a new copy each time
   */
  function types() {
    return [
      ..._GENERIC_TYPES.map(([id, name, help]) => ({ id, group: "generic", name, help, note: "add_bond_generic_help", label: null,
        fields: [..._GENERIC_FIELDS], nominal: null })),
      ...Object.keys(Series.KINDS).map(kind => ({ id: kind, group: "polish", name: _POLISH_TEXTS[kind][0], help: _POLISH_TEXTS[kind][1],
        note: "add_bond_polish_help", label: "bond_polish_option", fields: [..._POLISH_FIELDS], nominal: Series.NOMINAL })),
    ];
  }

  /** A number of units: a number above 0 (`err_bond_positive`), whole (`err_bond_units_whole`), as a bond is bought in whole units. */
  function _wholeUnits(data, value) {
    const field = Texts.tr(data, "col_units");
    const typed = Rules.number(data, value, "col_units");
    if(!(typed > 0)) throw new Rules.RuleError("err_bond_positive", { field });
    if(!Number.isInteger(typed)) throw new Rules.RuleError("err_bond_units_whole", { field });
    return typed;
  }

  /** A day of purchase: the one given, a day of the calendar (empty is `today`), not after `today`. */
  function _bought(data, value, today) {
    const day = Rules.date(data, value, "col_bought") || today;
    if(day > today) throw new Rules.RuleError("err_day_future", { field: Texts.tr(data, "col_bought") });
    return day;
  }

  /** The bucket of the bonds a new bond goes into: the one given (empty is the last). Throws Rules.RuleError for a wallet with none and for a bucket not among them. */
  function _bucketOfNew(data, value) {
    const own = Buckets.of(data, "bonds");
    if(!own.length) throw new Rules.RuleError("err_bond_needs_bucket");
    const into = Base.isBlank(value) ? own[own.length - 1] : value;
    if(!own.includes(into)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_bucket") });
    return into;
  }

  /** `name`, or with the next number in brackets after it where an instrument has that name already. */
  function _free(data, name) {
    let free = name;
    for(let n = 2; data.assets.some(a => a.name === free); n++) free = `${name} (${n})`;
    return free;
  }

  /**
   * A bond of a Polish retail series bought on a day, named as its series is (the kind, the month and the year of the
   * maturity, as EDO1033 for one bought on the 12th of October 2023; a name taken has the next number in brackets after
   * it), in zlotys, bought at 100 a unit, with the maturity the kind's months after the purchase, a price of 100 and no
   * rates. Every field is checked before anything is added: `kind` is one of `Series.KINDS`; `bought` a day of the
   * calendar not after `on` (empty is `on`); `units` a whole number above 0 (a bond is bought in whole units; an
   * `amount` is not a field: it is not read); `bucket` one of the bonds' buckets (empty is the last). The wallet
   * needs the currency PLN and a bucket of the bonds. Throws Rules.RuleError and leaves the data as it was.
   * @param {{kind:string, bought?:any, units?:any, bucket?:any}} fields
   * @param {?string} [on]  today by default
   * @returns {{id:string, name:string, buckets:string[]}} the bond made, and the buckets whose percentages were brought back to 100
   */
  function add(data, { kind, bought, units, bucket } = {}, on = null) {
    const today = Rules.date(data, on, "field_date") || Dates.today();
    if(!Object.keys(Series.KINDS).includes(kind)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_kind") });
    const day = _bought(data, bought, today);
    const count = _wholeUnits(data, units);
    if(!Rates.currencies(data).includes("PLN")) throw new Rules.RuleError("err_bond_needs_pln");
    const into = _bucketOfNew(data, bucket);

    const due = Dates.addMonths(day, Series.KINDS[kind].months);
    const name = _free(data, `${kind}${due.slice(5, 7)}${due.slice(2, 4)}`);
    const buckets = Instruments.add(data, { name, bucket: into, currency: "PLN", opening_quantity: count, price: Series.NOMINAL }, today);
    const made = data.assets[data.assets.length - 1];
    Object.assign(made, { bought: day, paid: Series.NOMINAL, maturity: due, bond_kind: kind });
    return { id: made.id, name, buckets };
  }

  /**
   * A bond of a general type (`types()`, group `generic`), in any currency of the wallet: an instrument of the bonds with
   * the name given (trimmed, and with the next number in brackets after it where an instrument has it), the currency, the
   * units, the price of a unit, which is also the price paid, the day it was bought and its maturity. It has no kind
   * of series and no rates: nothing is counted from an interest rate, its price is the one typed. Every field is checked
   * before anything is added: `type` is a general type; `name` is a text, not empty once trimmed; `currency` one of
   * the wallet's; `bought` a day of the calendar not after `on` (empty is `on`); `units` a whole number above 0;
   * `price` a number of 0 or more (empty is 0); `maturity` empty or a day of the calendar, not before the day bought;
   * `bucket` one of the bonds' buckets (empty is the last). Throws Rules.RuleError and leaves the data as it was.
   * @param {{type:string, name:string, currency:string, bought?:any, units:any, price?:any, maturity?:any, bucket?:any}} fields
   * @param {?string} [on]  today by default
   * @returns {{id:string, name:string, buckets:string[]}} the bond made, and the buckets whose percentages were brought back to 100
   */
  function addGeneric(data, { type, name, currency, bought, units, price, maturity, bucket } = {}, on = null) {
    const today = Rules.date(data, on, "field_date") || Dates.today();
    if(!types().some(t => t.group === "generic" && t.id === type)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_kind") });
    if(typeof name !== "string" || name.trim() === "") throw new Rules.RuleError("warn_name_required");
    if(!Rates.currencies(data).includes(currency)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_currency") });
    const day = _bought(data, bought, today);
    const count = _wholeUnits(data, units);
    const each = Rules.number(data, price || 0, "field_unit_price", 0);
    const due = Rules.date(data, maturity, "col_maturity");
    if(due && due < day) throw new Rules.RuleError("err_bond_maturity", { name: name.trim(), bought: Dates.dayMonthYear(day), maturity: Dates.dayMonthYear(due) });
    const into = _bucketOfNew(data, bucket);

    const own = _free(data, name.trim());
    const buckets = Instruments.add(data, { name: own, bucket: into, currency, opening_quantity: count, price: each }, today);
    const made = data.assets[data.assets.length - 1];
    Object.assign(made, { bought: day, paid: each, maturity: due });
    return { id: made.id, name: own, buckets };
  }

  /**
   * What the bonds of a currency cost and were worth, in it, on each day from the first they were held to `to` (today
   * by default): `invested` the cost of what was held at the end of the day and `value` what it was worth at the price
   * of the day, both to the grosz. Of every bond of the currency, one sold out too, those whose cost is known on the day
   * are counted (see `_walk`). The price of a day is what the rates give (`Series.price`), else the price stored for it
   * (`WalletHistory.closes`), else the price entered, which is the price of the last day as well. A day on which a bond which
   * has stored prices and whose price the rates do not give is held, and none of them is from that day or before, has no
   * `value` (null), as in `WalletHistory.portfolio`; `invested` is a number on every day. The first day is that
   * of the earliest purchase of any, by the day it was bought or, where that is not known, by its first purchase among
   * the transactions; with none known, or after `to`, there is nothing. The last day is what the table shows.
   * @param {string} currency
   * @param {?string} [to]
   * @returns {Array<{date:string, invested:number, value:?number}>}
   */
  function history(data, currency, to = null) {
    const last = Dates.parse(to) || Dates.today();
    const bonds = data.assets.filter(a => a.category === "bonds" && a.currency === currency).map(a => {
      const { bought, paid } = Series.known(a);
      const buys = data.transactions.filter(t => t.asset_id === a.id && t.type === "buy").map(t => t.date.slice(0, 10)).sort();
      const moves = data.transactions.filter(t => t.asset_id === a.id).map(t => t.date.slice(0, 10)).sort();
      const from = bought ? (moves.length && moves[0] < bought ? moves[0] : bought) : (buys[0] ?? null);
      return { a, from, walk: _walk(data, a, bought, paid), quoted: Object.keys(data.prices[a.id] || {}).sort()[0] ?? null };
    });
    const first = bonds.map(b => b.from).filter(Boolean).sort()[0];
    if(!first || first > last) return [];
    const stored = WalletHistory.closes(data);
    const out = [];
    for(let day = first; day <= last; day = Dates.addDays(day, 1)) {
      let invested = 0, value = 0, unknown = false;
      for(const { a, walk, quoted } of bonds) {
        const held = walk(day);
        if(held.cost === null) continue;
        invested += held.cost;
        const counted = Series.price(a, day);
        // the first price stored is of a later day: what the bond was worth on this one is not known
        if(held.units !== 0 && counted === null && day < last && quoted !== null && quoted.slice(0, 10) > day) unknown = true;
        value += held.units * (counted ?? (day < last ? stored(a.id, day) : null) ?? Number(a.price || 0));
      }
      out.push({ date: day, invested: Base.round2(invested), value: unknown ? null : Base.round2(value) });
    }
    return out;
  }

  return { maturity, rows, totals, save, saveRates, types, add, addGeneric, history };
})();
