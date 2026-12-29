// scripts/core/wallet/instruments.js
//
// Instruments: adding one (its price symbol from its ticker, its unit only where the category has one),
// the save of their table, which of them are sold out, and the day and the price of the purchase of what
// each held to begin with.

const Instruments = (() => {
  /** What the form and the table both give of an instrument; `row` names a row of the table. */
  function _checkFields(data, { name, bucket, currency }, row = "") {
    // text, or a number a file may hold: NaN and Infinity are no names
    const named = typeof name === "string" ? name.trim() !== "" : Number.isFinite(name);
    if(!named) throw new Rules.RuleError("warn_name_required");
    if(!Object.hasOwn(data.buckets, bucket)) throw new Rules.RuleError("warn_bucket_required");
    if(!Rates.currencies(data).includes(currency)) {
      const label = Texts.tr(data, "col_currency");
      throw new Rules.RuleError("err_value_choice", { field: row ? `${row} · ${label}` : label });
    }
  }

  /**
   * Adds an instrument: a name, a bucket (which gives the category), one of the wallet's
   * currencies, and an opening quantity and a price of 0 or more, empty ones 0. Its price symbol is the one
   * given (`price_symbol`, which wins even when it is empty: it is empty or a symbol, `PriceHistory.isSymbol`),
   * else the one its ticker gives (`PriceHistory.symbolFor`: none where that is not sure). Its unit is the
   * one given only where the category has one (`Categories.hasUnit`), else `pcs`. Its `quote_units`, how many of
   * its units the price service's price covers, is not given: it is the unit's number in a troy ounce for a metal of the
   * list held in a unit the list has (31.1034768 for a gram of gold), 1 for any other instrument
   * (`Categories.quoteUnits`). The
   * bucket's targets are brought back to 100 if needed. Throws Rules.RuleError and
   * leaves the data as it was.
   * @param {{name:string, ticker?:string, bucket:string, currency:string, opening_quantity?:any, price?:any,
   *   unit?:string, price_symbol?:?string}} fields
   * @returns {string[]} the buckets whose targets were recalculated
   */
  function add(data, { name, ticker = "", bucket, currency, opening_quantity = 0, price = 0, unit = "", price_symbol }, on = null) {
    const date = Rules.date(data, on, "field_date") || Dates.today();
    _checkFields(data, { name, bucket, currency });
    const category = data.buckets[bucket].category;
    const held = Categories.hasUnit(category) ? String(unit || "pcs") : "pcs";
    const asset = WalletFile.instrument({
      name: String(name).trim(), ticker: String(ticker || ""), category, bucket, currency,
      opening_quantity: Rules.number(data, opening_quantity || 0, "field_opening_quantity", 0),
      price: Rules.number(data, price || 0, "field_unit_price", 0), unit: held,
      price_updated: date,
      price_symbol: price_symbol === undefined ? PriceHistory.symbolFor(ticker) : _symbol(price_symbol, undefined, String(name).trim()),
      quote_units: Categories.quoteUnits(category, String(ticker || ""), held),
    });
    data.assets.push(asset);
    return [bucket].filter(b => Buckets.rebalance(data, b));
  }

  /**
   * A row's price symbol as it is saved: trimmed, in capitals, empty or a symbol
   * (`PriceHistory.isSymbol`). A text the instrument holds already, sent back as it is,
   * stays whatever it is: the file's own value refuses no save. `row` names the row.
   */
  function _symbol(value, held, row) {
    const text = value === null ? "" : typeof value === "string" ? value.trim().toUpperCase() : null;
    if(text !== null && (!text || PriceHistory.isSymbol(text))) return text;
    if(value === held) return held;
    throw new Rules.RuleError("err_price_symbol", { name: row });
  }

  /**
   * Whether an instrument asked about before a save (`PriceHistory.series`) is asked
   * from another series after it, or from none.
   */
  const _left = (had, now) => !!had && (had.symbol !== now?.symbol || had.metal !== now?.metal);

  /**
   * Saves the rows of an instrument table: edits, moves and deletions. A moved
   * instrument starts at 0 in its new bucket, and the buckets that lost or gained
   * one are brought back to 100. Every row is checked before any is saved: it names an
   * instrument and, unless it deletes it, passes the checks of `add`, its sell alert
   * empty or 0 or more, and its price symbol that of `_symbol`; a row without one
   * leaves it as it was. An instrument which leaves the series its prices were asked
   * from, for another one or for none (another symbol or none, a metal's other ticker,
   * a metal which stops being one or one which becomes one), loses what is remembered
   * as asked about it (`price_asked`) and its stored prices, which nothing else may go
   * on from, and with those the day of its price, unless the save changes the price;
   * the price stays. One asked about as nothing before loses nothing. A bucket of another category moves an
   * instrument to that category, and the result says so. Throws Rules.RuleError and leaves the data as it was.
   * @param {object[]} rows  an instrument each: id, delete and the editable fields
   * @returns {{buckets: string[], cleared: string[], moved: Array<{name:string, category:string}>}}  the buckets whose targets were
   *   recalculated, the names of the instruments whose stored prices were removed, and the instruments which changed
   *   their category (a move to a bucket of the category they are in, a row left as it is and a deletion are none of them):
   *   the `name` as saved and the id of the new `category`, in the order of the rows
   */
  function save(data, rows, on = null) {
    const date = Rules.date(data, on, "field_date") || Dates.today();
    const byId = Object.fromEntries(data.assets.map(a => [a.id, a]));
    const checked = rows.map(r => {
      if(!Object.hasOwn(byId, r.id)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
      if(r.delete) return { r, a: byId[r.id] };
      const row = String(r.name ?? "").trim();
      _checkFields(data, r, row);
      const price = Rules.number(data, r.price || 0, "col_price", 0, Infinity, row);
      if(r.alert_price) Rules.number(data, r.alert_price, "col_alert", 0, Infinity, row);
      const symbol = r.price_symbol === undefined ? {}
        : { price_symbol: _symbol(r.price_symbol, byId[r.id].price_symbol, row) };
      return { r, a: byId[r.id], price, symbol };
    });
    const gone = new Set(), changed = new Set(), cleared = [], moved = [];
    for(const { r, a, price, symbol } of checked) {
      if(r.delete) { gone.add(r.id); changed.add(a.bucket); continue; }
      const away = r.bucket !== a.bucket, was = a.category;
      if(away) changed.add(a.bucket).add(r.bucket);
      const repriced = Math.abs(price - Number(a.price)) > 1e-9;
      if(repriced) a.price_updated = date;
      const had = PriceHistory.series(a);
      Object.assign(a, {
        // the category is the bucket's: an instrument is never in a bucket of another one
        name: r.name, ticker: String(r.ticker || ""), category: data.buckets[r.bucket].category, bucket: r.bucket,
        currency: r.currency, unit: String(r.unit || "pcs"), price,
        target_in_bucket: away ? 0 : a.target_in_bucket, alert_price: r.alert_price || null,
        ...symbol,
      });
      if(a.category !== was) moved.push({ name: a.name, category: a.category });
      if(_left(had, PriceHistory.series(a))) {
        a.price_asked = {}; // what was asked about was the old series
        if(Object.hasOwn(data.prices, a.id) && Object.keys(data.prices[a.id]).length) {
          delete data.prices[a.id];
          // the day was the old series': with none, a close of the next one takes the price's place
          if(!repriced) a.price_updated = null;
          cleared.push(a.name);
        }
      }
    }
    data.assets = data.assets.filter(a => !gone.has(a.id));
    data.transactions = data.transactions.filter(t => !gone.has(t.asset_id));
    return { buckets: [...changed].filter(b => Buckets.rebalance(data, b)), cleared, moved };
  }

  /** Nothing is held any more, and no percentage points at it. */
  const soldOut = (data, asset) => !Number(asset.target_in_bucket || 0)
    && data.transactions.some(t => t.asset_id === asset.id) && Transactions.quantities(data)[asset.id] === 0;

  /**
   * The instruments of a category which have an opening quantity above 0 or no transaction, those sold out
   * left out, in the wallet's order: what the file says of that quantity, the day it was bought and what was
   * paid for a unit of it.
   * @returns {Array<{id:string, name:string, currency:string, units:number, fixed:boolean, bought:?string, paid:?number}>}
   *   `units` the opening quantity, `fixed` when the instrument has transactions, `bought` the day and `paid` the
   *   price of a unit in the instrument's currency, null where the file has none
   */
  function opening(data, category) {
    const traded = new Set(data.transactions.map(t => t.asset_id));
    return data.assets.filter(a => a.category === category && (Number(a.opening_quantity || 0) > 0 || !traded.has(a.id)) && !soldOut(data, a))
      .map(a => ({ id: a.id, name: a.name, currency: a.currency, units: Number(a.opening_quantity || 0), fixed: traded.has(a.id),
        bought: a.bought ?? null, paid: a.paid ?? null }));
  }

  /**
   * Saves the opening stock of a category's instruments. Every row is checked before any is saved: `id` is an
   * instrument of the category; `units` (0 or more, empty is 0) is the opening quantity, of an instrument
   * without transactions only, and of another it is not read; `paid` is empty or 0 or more, in the instrument's
   * currency; `bought` is empty or a day of the calendar, not after today (`on`). An empty `paid` or `bought` is
   * saved as null. Instruments not among the rows stay as they are. Throws Rules.RuleError, naming the
   * instrument and the column, and leaves the data as it was.
   * @param {Array<{id:string, units:any, bought:any, paid:any}>} rows
   * @param {?string} [on]  the day which is today, today by default
   */
  function saveOpening(data, category, rows, on = null) {
    const today = Rules.date(data, on, "field_date") || Dates.today();
    const own = new Map(data.assets.filter(a => a.category === category).map(a => [a.id, a]));
    const traded = new Set(data.transactions.map(t => t.asset_id));
    const checked = rows.map(r => {
      const a = own.get(r.id);
      if(!a) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
      const row = String(a.name ?? "").trim();
      const number = (v, key, fallback) => Base.isBlank(v) ? fallback : Rules.number(data, v, key, 0, Infinity, row);
      const units = traded.has(a.id) ? null : number(r.units, "col_quantity", 0);
      const paid = number(r.paid, "col_paid", null);
      return { a, units, paid, bought: Rules.pastDay(data, r.bought, "col_bought", today, row) };
    });
    for(const { a, units, paid, bought } of checked) {
      if(units !== null) a.opening_quantity = units;
      Object.assign(a, { paid, bought });
    }
  }

  /**
   * What a price symbol typed is as the table saves it (trimmed, in capitals), where it is empty or a symbol (`PriceHistory.isSymbol`): the
   * refusal of the save, `err_price_symbol` naming `row`, for a form which says it before the save.
   * @param {*} value
   * @param {string} row
   * @returns {string}
   */
  const checkSymbol = (value, row) => _symbol(value, undefined, row);

  return { add, save, soldOut, opening, saveOpening, checkSymbol };
})();
