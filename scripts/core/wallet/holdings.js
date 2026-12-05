// scripts/core/wallet/holdings.js
//
// The one table of a category's instruments, for the categories which have no tab of their own (the metals, any other
// the app does not know): each instrument with what is held of it, what was paid for what it began with, in the currency
// the owner paid in and in the base currency at the rate of the day it was bought, its price and worth, and the save of all of it.

const Holdings = (() => {
  /**
   * One instrument of the table, in a bucket of the category.
   * @typedef {object} Holding
   * @property {string} id
   * @property {string} name
   * @property {string} bucket
   * @property {string} ticker
   * @property {string} price_symbol
   * @property {string} currency  the instrument's own, which its price is in
   * @property {string} unit
   * @property {number} quantity  what is held now: the opening quantity and the transactions
   * @property {boolean} fixed  whether the instrument has transactions
   * @property {number} units  the opening quantity
   * @property {?string} bought  the day the opening quantity was bought, as the file has it, or null
   * @property {?number} paid  what the opening quantity cost in all, in `paid_currency` (`units` times the price of a unit
   *   the file holds, to the grosz); null where the file has no price paid or there is no opening quantity
   * @property {string} paid_currency  the currency of `paid`: the file's, else the instrument's own, never null
   * @property {?number} paid_base  `paid` in the base currency at the rate of the day bought (`WalletHistory.rateOn`), to the grosz; null as `paid` is
   * @property {number} price  the price of a unit in the instrument's currency which holds today (`Valuation.positions`)
   * @property {number} value_base
   * @property {number} cost_base  what what is held cost, in the base currency, as `WalletHistory.costs` has it from the same replay which gives
   *   `WalletHistory.portfolio` its `invested`: the costs of the rows of a category add up, to the grosz, to the `invested` of the
   *   last day of its history; 0 where `cost_known` is false
   * @property {boolean} cost_known  whether the history enters the instrument, so that its cost is one (an opening quantity with no
   *   day, where nothing else gives the history a first day, is none)
   * @property {number} gain_base  `value_base` less `cost_base`
   * @property {?number} alert_price
   * @property {?string} price_updated
   */

  /**
   * The instruments of a category which are not sold out, bucket by bucket in the order of the buckets and, inside one,
   * in the wallet's order: what is held, what the opening quantity cost and in which currency, what each is worth, what what
   * is held cost and what it gained.
   * @param {string} category
   * @param {string} [to]  the last day of the replay which counts the costs, today by default
   * @returns {Holding[]}
   */
  function rows(data, category, to = Dates.today()) {
    const names = Buckets.of(data, category);
    const costs = WalletHistory.costs(data, category, to);
    const traded = new Set(data.transactions.map(t => t.asset_id));
    return Valuation.positions(data).filter(p => p.category === category && !Instruments.soldOut(data, p))
      .sort((a, b) => names.indexOf(a.bucket) - names.indexOf(b.bucket)).map(p => {
        const units = Number(p.opening_quantity || 0);
        const total = !Base.isBlank(p.paid) && units > 0 ? units * Number(p.paid) : null;
        const currency = Base.isBlank(p.paid_currency) ? p.currency : p.paid_currency;
        return { id: p.id, name: p.name, bucket: p.bucket, ticker: p.ticker, price_symbol: p.price_symbol, currency: p.currency,
          unit: p.unit, quantity: p.quantity, fixed: traded.has(p.id), units, bought: p.bought ?? null,
          paid: total === null ? null : Base.round2(total), paid_currency: currency,
          paid_base: total === null ? null : Base.round2(total / WalletHistory.rateOn(data, currency, p.bought)),
          price: p.price, value_base: p.value_base, cost_base: costs[p.id]?.cost ?? 0, cost_known: costs[p.id]?.known ?? false,
          gain_base: p.value_base - (costs[p.id]?.cost ?? 0), alert_price: p.alert_price ?? null, price_updated: p.price_updated ?? null };
      });
  }

  /**
   * What a row of the table gives an instrument besides what the instruments' table saves (`units`, `bought`, `paid` and
   * `paid_currency`), checked: `units` is a number from 0, empty is 0, of an instrument without transactions only (of one with
   * them its opening quantity stays); `bought` is empty or a day of the calendar not after `today`; `paid` is empty or a number
   * from 0, the amount paid for the opening quantity, refused where that is 0; `paid_currency` is left alone where the row has
   * no such field, empty is the instrument's own, else one of the wallet's currencies. Throws Rules.RuleError, naming the row and the column.
   * @returns {{units:number, bought:?string, paid:?number, currency:(?string|undefined)}} `currency` undefined: stays as the file has it
   */
  function _check(data, r, a, fixed, today) {
    const row = String(r.name ?? "").trim();
    const number = (v, key) => Rules.number(data, v, key, 0, Infinity, row);
    const units = fixed ? Number(a.opening_quantity || 0) : (Base.isBlank(r.units) ? 0 : number(r.units, "col_quantity"));
    const bought = Rules.pastDay(data, r.bought, "col_bought", today, row);
    const paid = Base.isBlank(r.paid) ? null : number(r.paid, "col_paid_amount");
    if(paid !== null && units === 0) throw new Rules.RuleError("err_paid_no_units", { field: `${row} · ${Texts.tr(data, "col_paid_amount")}` });
    let currency;
    if(r.paid_currency !== undefined) {
      if(Base.isBlank(r.paid_currency)) currency = null;
      else if(!Rates.currencies(data).includes(r.paid_currency)) {
        throw new Rules.RuleError("err_value_choice", { field: `${row} · ${Texts.tr(data, "col_paid_currency")}` });
      }
      else currency = r.paid_currency === (r.currency ?? a.currency) ? null : r.paid_currency; // the instrument's own is no choice
    }
    return { units, bought, paid, currency };
  }

  /** Writes what `_check` found into an instrument, changing what differs from the file and nothing else. */
  function _write(a, fixed, { units, bought, paid, currency }) {
    if(!fixed && units !== Number(a.opening_quantity || 0)) a.opening_quantity = units;
    if(bought !== (Base.isBlank(a.bought) ? null : Dates.parse(a.bought))) a.bought = bought;
    if(units > 0) { // with no opening quantity the price paid stays as it is
      if(paid === null) { if(!Base.isBlank(a.paid)) a.paid = null; }
      else if(Base.isBlank(a.paid) || Base.round2(units * Number(a.paid)) !== Base.round2(paid)) a.paid = paid / units; // the amount shown stays the price
    }
    if(currency !== undefined) a.paid_currency = currency;
  }

  /**
   * Saves the table. Every row is checked before any is saved. `id` is an instrument of the category; a row with `delete`
   * takes it away as the instruments' table does and is read no further. Otherwise `name`, `bucket`, `ticker`, `price_symbol`,
   * `currency`, `unit`, `price` and `alert_price` are what the instruments' table saves (`Instruments.save`, with its refusals and
   * what it does to stored prices: a counted bond's price is not read, as the table of the bonds does not read it) and the rest
   * is `_check`'s: `units`, `bought`, `paid` (what was paid for the opening quantity, in all) and `paid_currency`. The file is
   * given the price of a unit, `paid / units` (null for an empty amount), unless the amount is the one the table showed, which
   * leaves the price as it is; `paid_currency` is null where the instrument's own is chosen. Throws Rules.RuleError and leaves the data as it was.
   * @param {string} category
   * @param {Array<object>} rows  as `rows` gives them, changed
   * @param {?string} [on]  the day of a changed price and the last day of a purchase, today by default
   * @returns {{buckets:string[], cleared:string[], moved:Array<{name:string, category:string}>}} as `Instruments.save`
   */
  function save(data, category, rows, on = null) {
    const today = Rules.date(data, on, "field_date") || Dates.today();
    const own = new Map(data.assets.filter(a => a.category === category).map(a => [a.id, a]));
    const traded = new Set(data.transactions.map(t => t.asset_id));
    const checked = rows.map(r => {
      const a = own.get(r.id);
      if(!a) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
      if(r.delete) return { a, sent: { id: r.id, delete: true } };
      const price = Series.price(a, today) === null ? r.price : a.price;
      return { a, found: _check(data, r, a, traded.has(a.id), today), sent: { id: r.id, delete: false, name: r.name, bucket: r.bucket,
        ticker: r.ticker, price_symbol: r.price_symbol, currency: r.currency, unit: r.unit, price, alert_price: r.alert_price } };
    });
    const saved = Instruments.save(data, checked.map(c => c.sent), on);
    for(const c of checked) if(c.found) _write(c.a, traded.has(c.a.id), c.found);
    return saved;
  }

  return { rows, save };
})();
