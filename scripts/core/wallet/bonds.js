// scripts/core/wallet/bonds.js
//
// Bonds, the instruments of the category "bonds", in the currency they are held in: what
// the name of a retail treasury series tells (its maturity, the day it was bought, the
// price paid), what is known of each bond, what the held ones cost, are worth and gained,
// those sums by currency, the save of their table, and what bonds earned in each year.

const Bonds = (() => {
  /** The retail treasury series: months from the sale to the maturity. */
  const MONTHS = { OTS: 3, ROR: 12, DOR: 24, TOS: 36, COI: 48, EDO: 120, ROS: 72, ROD: 144 };
  /** A series and the month and year of its maturity, not inside a run of letters and digits. */
  const SERIES = /(?<![A-Za-z0-9])(OTS|ROR|DOR|TOS|COI|EDO|ROS|ROD)(\d{2})(\d{2})(?![A-Za-z0-9])/gi;
  const PRICE = 100;       // what a unit of a series is sold for, in zlotys
  const FIRST_YEAR = 1990; // the earliest year what bonds earned may be entered for

  /**
   * What the name of a bond tells: the first series in its name, else in its ticker, with a
   * month from 01 to 12. The maturity is the first day of that month, the purchase the first
   * day of the month the series' months before it, the price paid 100, but for an instrument
   * in zlotys only.
   * @returns {{maturity:string, bought:string, paid:?number}|null}
   */
  function _series(asset) {
    for(const text of [asset.name, asset.ticker]) {
      for(const [, series, month, year] of String(text ?? "").matchAll(SERIES)) {
        if(Number(month) < 1 || Number(month) > 12) continue;
        const maturity = Dates.iso(2000 + Number(year), Number(month), 1);
        return { maturity, bought: Dates.addMonths(maturity, -MONTHS[series.toUpperCase()]),
          paid: asset.currency === "PLN" ? PRICE : null };
      }
    }
    return null;
  }

  /**
   * What is known of a bond: the maturity, the day of the purchase and the price paid
   * which the file holds, and where it holds none, those of the series in the name.
   * @returns {{maturity:?string, bought:?string, paid:?number, named:string[]}} `named` the
   *   fields which came from the name
   */
  function _known(asset) {
    const series = _series(asset);
    const named = [];
    const field = (name, file, own) => {
      if(!Base.isBlank(file)) return own(file);
      if(series?.[name] == null) return null;
      named.push(name);
      return series[name];
    };
    const day = (v) => Dates.parse(v);
    const maturity = field("maturity", asset.maturity, day);
    const bought = field("bought", asset.bought, day);
    const paid = field("paid", asset.paid, Number);
    return { maturity, bought, paid, named };
  }

  /** The maturity of a bond: the file's, else the series' in its name, else null. */
  const maturity = (asset) => _known(asset).maturity;

  /**
   * What the units of a bond which are held cost, in its currency. The opening quantity at
   * the price paid; then its transactions by date, those of a day with the sales last: a
   * purchase adds its quantity at its price, without a fee; what takes units away (a sale, an
   * adjustment below 0) takes the share of the cost they are of the units held, the whole of
   * it when they are all; an adjustment up adds none. With nothing held the cost is 0.
   * @returns {?number} null while it is not known: units from the opening quantity without a price paid
   */
  function _cost(data, asset, paid) {
    let held = Number(asset.opening_quantity || 0);
    let cost = held ? (paid === null ? null : held * paid) : 0;
    const moves = data.transactions.filter(t => t.asset_id === asset.id)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.type === "sell" ? 1 : 0) - (b.type === "sell" ? 1 : 0));
    for(const t of moves) {
      const q = Transactions.change(t);
      if(cost !== null) {
        if(q < 0) cost -= cost * (held > 0 ? Math.min(-q / held, 1) : 1);
        else if(t.type === "buy") cost += q * Number(t.price || 0);
      }
      held = Transactions.settled(held + q);
      if(held === 0) cost = 0;
    }
    return cost;
  }

  /**
   * The bonds which are not sold out, in the wallet's order, each one's units and what is
   * known of it, in its own currency.
   * @returns {Array<{id:string, name:string, currency:string, units:number, fixed:boolean, maturity:?string,
   *   bought:?string, paid:?number, named:string[], price:number, cost:?number, value:number, gain:?number,
   *   value_eur:number}>}  `fixed` when it has transactions, `named` the fields taken from its name,
   *   `cost` and `gain` null while the cost is not known, `value_eur` through the exchange rates
   */
  function rows(data) {
    return Valuation.positions(data).filter(p => p.category === "bonds" && !Instruments.soldOut(data, p)).map(p => {
      const { maturity, bought, paid, named } = _known(p);
      const price = Number(p.price || 0);
      const value = p.quantity * price;
      const cost = _cost(data, p, paid);
      return { id: p.id, name: p.name, currency: p.currency, units: p.quantity,
        fixed: data.transactions.some(t => t.asset_id === p.id), maturity, bought, paid, named, price, cost, value,
        gain: cost === null ? null : value - cost, value_eur: p.value_eur };
    });
  }

  /** The rows summed by currency, in the order each is first met. */
  function _totals(list) {
    const out = [];
    for(const r of list) {
      let sum = out.find(t => t.currency === r.currency);
      if(!sum) out.push(sum = { currency: r.currency, value: 0, value_eur: 0, cost: 0, gain: 0, unknown: 0 });
      sum.value += r.value;
      sum.value_eur += r.value_eur;
      if(r.cost === null) sum.unknown += 1;
      else { sum.cost += r.cost; sum.gain += r.gain; }
    }
    return out;
  }

  /**
   * What the bonds of each currency are worth, in it and in EUR, and cost and gained: the
   * sums of the rows, `cost` and `gain` of those whose cost is known, `unknown` the number
   * of those whose cost is not.
   * @returns {Array<{currency:string, value:number, value_eur:number, cost:number, gain:number, unknown:number}>}
   */
  const totals = (data) => _totals(rows(data));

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
   * Saves the table of bonds. Every row is checked before any is saved: `id` names a bond;
   * `units` (0 or more, empty is 0) is the opening quantity, of a bond without transactions
   * only, and of another it is not read; `paid` is empty or 0 or more; `price` is 0 or more,
   * empty is 0, and a changed one dates the price `on`; `bought` and `maturity` are empty
   * or days of the calendar, the maturity not before the purchase. Bonds not among the rows
   * stay as they are. Throws Rules.RuleError and leaves the data as it was.
   * @param {Array<{id:string, units:any, paid:any, bought:any, maturity:any, price:any}>} rows
   * @param {?string} [on]  the day of a changed price, today by default
   */
  function save(data, rows, on = null) {
    const date = Rules.date(data, on, "field_date") || Dates.today();
    const bonds = new Map(data.assets.filter(a => a.category === "bonds").map(a => [a.id, a]));
    const fixed = new Set(data.transactions.map(t => t.asset_id));
    const checked = rows.map(r => {
      const a = bonds.get(r.id);
      if(!a) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
      const row = String(a.name ?? "").trim();
      const number = (v, key, fallback) => Base.isBlank(v) ? fallback : Rules.number(data, v, key, 0, Infinity, row);
      const units = fixed.has(a.id) ? null : number(r.units, "col_quantity", 0);
      const paid = number(r.paid, "col_paid", null);
      const price = number(r.price, "col_price", 0);
      const bought = _day(data, r.bought, "col_bought", row);
      const until = _day(data, r.maturity, "col_maturity", row);
      if(bought && until && until < bought) {
        throw new Rules.RuleError("err_bond_maturity", { name: row, bought: Dates.dayMonthYear(bought), maturity: Dates.dayMonthYear(until) });
      }
      return { a, units, paid, price, bought, maturity: until };
    });
    for(const { a, units, paid, price, bought, maturity: until } of checked) {
      if(units !== null) a.opening_quantity = units;
      if(Math.abs(price - Number(a.price)) > 1e-9) a.price_updated = date;
      Object.assign(a, { price, paid, bought, maturity: until });
    }
  }

  /** The year of a day written "YYYY-MM-DD" as a number. */
  const _year = (day) => Number(day.slice(0, 4));

  /**
   * Replays a bond's opening quantity and transactions to the end of `day`, as `_cost` does: the units held, what
   * they cost, and the profit its sales took out, what they brought in less the cost of the units sold. The opening
   * quantity enters on the day it was bought, or on that of the bond's first transaction where that is earlier;
   * one with no known day is there from the start.
   * @param {?string} bought  the day it was bought, as `_known` tells it
   * @param {?number} paid  the price paid, as `_known` tells it: null only for a bond which is not counted
   * @returns {{units:number, cost:number, profit:number}}
   */
  function _held(data, asset, bought, paid, day) {
    const moves = data.transactions.filter(t => t.asset_id === asset.id)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.type === "sell" ? 1 : 0) - (b.type === "sell" ? 1 : 0));
    const enters = bought && moves.length && moves[0].date.slice(0, 10) < bought ? moves[0].date.slice(0, 10) : bought;
    if(enters && enters > day) return { units: 0, cost: 0, profit: 0 };
    let units = Number(asset.opening_quantity || 0), cost = units * (paid ?? 0), profit = 0;
    for(const t of moves) {
      if(t.date.slice(0, 10) > day) break;
      const q = Transactions.change(t);
      if(q < 0) {
        const taken = cost * (units > 0 ? Math.min(-q / units, 1) : 1);
        cost -= taken;
        if(t.type === "sell") profit += -q * Number(t.price || 0) - taken;
      }
      else if(t.type === "buy") cost += q * Number(t.price || 0);
      units = Transactions.settled(units + q);
      if(units === 0) cost = 0;
    }
    return { units, cost, profit };
  }

  /**
   * The points of the chart of what the bonds of a currency cost and are worth, in it: the end of each year from
   * `first` to last year and `on`. A bond whose cost is not known, one with an opening quantity and no price
   * paid, is left out of all of them. `value` of a year over is what is invested plus the entries of the years
   * from `first` to it, less the profit the sales took out; null where one of those years has no entry. That
   * of `on` is the worth of the bonds at today's prices.
   * @param {Map<number, number>} entries  what the bonds earned, by year
   * @returns {Array<{date:string, invested:number, value:?number}>}
   */
  function _points(data, currency, first, now, on, entries) {
    if(first === null) return [];
    const counted = data.assets.filter(a => a.category === "bonds" && a.currency === currency).map(a => ({ a, ..._known(a) }))
      .filter(b => !(Number(b.a.opening_quantity || 0) > 0 && b.paid === null));
    let earned = 0, complete = true;
    return Array.from({ length: Math.max(now - first + 1, 0) }, (_, i) => {
      const year = first + i, date = year === now ? on : `${year}-12-31`;
      const held = counted.map(b => ({ price: Number(b.a.price || 0), ..._held(data, b.a, b.bought, b.paid, date) }));
      const invested = held.reduce((sum, h) => sum + h.cost, 0);
      if(year === now) return { date, invested, value: held.reduce((sum, h) => sum + h.units * h.price, 0) };
      if(entries.has(year)) earned += entries.get(year); else complete = false;
      return { date, invested, value: complete ? invested + earned - held.reduce((sum, h) => sum + h.profit, 0) : null };
    });
  }

  /**
   * What the bonds earned, year by year, in each currency in which a bond is held or a year is
   * entered. `first` is the earliest year of purchase of the bonds held, by the day they were
   * bought (see `rows`) or, where that is not known, by their first purchase among the
   * transactions, null when no year is known. `rows` are the years from `first` to last year,
   * those with an entry and this one, in order, `earned` the entry or null; `missing` the years
   * which are over, from `first`, without an entry; `entered` the sum of the entries; `gain` that of
   * the bonds' prices (see `totals`), `unentered` what it is above `entered`, `unknown` the
   * number of bonds whose cost is not known; `points` what the bonds cost and were worth at the end
   * of each year from `first` and on the day `on` (see `_points`), none while `first` is null.
   * @param {?string} [on]  the day which says what year it is, today by default
   * @returns {Array<{currency:string, first:?number, rows:Array<{year:number, earned:?number}>, missing:number[],
   *   entered:number, gain:number, unentered:number, unknown:number,
   *   points:Array<{date:string, invested:number, value:?number}>}>}
   */
  function years(data, on = null) {
    const today = Dates.parse(on) || Dates.today();
    const now = _year(today);
    const list = rows(data);
    const sums = _totals(list);
    const bought = (r) => {
      if(r.bought) return _year(r.bought);
      const buys = data.transactions.filter(t => t.asset_id === r.id && t.type === "buy").map(t => t.date).sort();
      return buys.length ? _year(buys[0]) : null;
    };
    const currencies = [...new Set([...sums.map(t => t.currency), ...Object.keys(data.bond_years)])];
    return currencies.map(currency => {
      const sum = sums.find(t => t.currency === currency);
      const entries = new Map(Object.entries(data.bond_years[currency] ?? {}).map(([year, earned]) => [Number(year), Number(earned)]));
      const known = list.filter(r => r.currency === currency).map(bought).filter(y => y !== null);
      const first = known.length ? Math.min(...known) : null;
      const over = first === null ? [] : Array.from({ length: Math.max(now - first, 0) }, (_, i) => first + i);
      const all = [...new Set([...over, ...entries.keys(), now])].sort((a, b) => a - b);
      const entered = [...entries.values()].reduce((a, b) => a + b, 0);
      const gain = sum ? sum.gain : 0;
      return { currency, first, rows: all.map(year => ({ year, earned: entries.has(year) ? entries.get(year) : null })),
        missing: over.filter(year => !entries.has(year)), entered, gain, unentered: gain - entered, unknown: sum ? sum.unknown : 0,
        points: _points(data, currency, first, now, today, entries) };
    });
  }

  /**
   * Saves what the bonds of a currency earned in the years given. The currency is one of the
   * wallet's; a year is a whole number from 1990 to this one (`on`); an empty `earned` takes
   * the year's entry away, any other is a number. Years not among the rows stay, and a currency
   * left without an entry goes. Throws Rules.RuleError and leaves the data as it was.
   * @param {string} currency
   * @param {Array<{year:any, earned:any}>} rows
   * @param {?string} [on]  the day which says what year it is, today by default
   */
  function saveYears(data, currency, rows, on = null) {
    if(!Rates.currencies(data).includes(currency)) {
      throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_currency") });
    }
    const now = _year(Rules.date(data, on, "field_date") || Dates.today());
    const checked = rows.map(r => {
      const year = Number(r.year);
      if(!Base.isNumeric(r.year) || !Number.isInteger(year) || year < FIRST_YEAR || year > now) {
        throw new Rules.RuleError("err_bond_year", { min: FIRST_YEAR, max: now });
      }
      return [String(year), Base.isBlank(r.earned) ? null : Rules.number(data, r.earned, "col_earned", -Infinity, Infinity, String(year))];
    });
    const own = { ...(Object.hasOwn(data.bond_years, currency) ? data.bond_years[currency] : {}) };
    for(const [year, earned] of checked) {
      if(earned === null) delete own[year];
      else own[year] = earned;
    }
    if(Object.keys(own).length) data.bond_years[currency] = own;
    else delete data.bond_years[currency];
  }

  return { maturity, rows, totals, save, years, saveYears };
})();
