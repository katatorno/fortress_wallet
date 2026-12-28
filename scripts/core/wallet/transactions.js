// scripts/core/wallet/transactions.js
//
// Transactions: their types, the quantities they give, recording one, as it comes or
// checked as the form sends it (a price in the currency it was paid in, for a sale the account its proceeds are booked on and for a
// purchase the account it is paid from, each as a cash movement of the same day), and removing them.

const Transactions = (() => {
  const TYPES = ["buy", "sell", "adjust"];
  const SIGN = { buy: 1, sell: -1, adjust: 1 };
  const LEAST_HELD = 0.000001; // units: less, in either direction, is none
  const IMPORTED = "xtb-";            // what the ids of every transaction and cash movement an import of the broker's export brought in begin with
  const TRANSFERRED = "XTB transfer"; // the note of a lot of such an import which came over from another broker

  /**
   * Whether a transaction is one the broker's import brought in and which is inside the broker's account: bought and sold with the
   * money the account holds, so that no money from outside came in with it. A lot which came over from another broker is not: it
   * came in, at its purchase price. What the history of the money put in leaves out of its sums.
   */
  const inside = (t) => String(t.id).startsWith(IMPORTED) && t.note !== TRANSFERRED;

  /**
   * What a transaction does to the quantity held: a purchase adds to it, a sale takes
   * from it, an adjustment adds its quantity, which may be below 0.
   */
  const change = (t) => (SIGN[t.type] || 0) * Number(t.quantity || 0);

  /**
   * A quantity as it counts: 0 when it is less than a millionth of a unit in either
   * direction, as what a sale of everything leaves over from adding fractions or from
   * rounding to six decimals.
   */
  const settled = (quantity) => Math.abs(quantity) < LEAST_HELD ? 0 : quantity;

  /** Quantity = opening quantity + transactions, so deleting a transaction undoes it; `settled`. */
  function quantities(data) {
    const q = {};
    for(const a of data.assets) q[a.id] = Number(a.opening_quantity || 0);
    for(const t of data.transactions) {
      if(t.asset_id in q) q[t.asset_id] += change(t);
    }
    for(const id in q) q[id] = settled(q[id]);
    return q;
  }

  /** Units of an instrument held at the end of a day (all of them without a day), `settled`. */
  function heldOn(data, assetId, date = null) {
    const a = data.assets.find(x => x.id === assetId);
    return settled(data.transactions.filter(t => t.asset_id === assetId && (!date || t.date <= date))
      .reduce((q, t) => q + change(t), Number(a?.opening_quantity || 0)));
  }

  /**
   * The least an instrument holds at the end of any day from `day` on: of `day` itself and of every later day on which one of its
   * transactions falls, the last of them included. A sale on `day` takes from all of those days, so it may not be more than this.
   * @param {string} day  "YYYY-MM-DD"
   * @returns {number} `settled`
   */
  function _leastHeldFrom(data, a, day) {
    const own = data.transactions.filter(t => t.asset_id === a.id).map(t => ({ day: Dates.parse(t.date), by: change(t) }))
      .sort((x, y) => x.day.localeCompare(y.day));
    let held = Number(a.opening_quantity || 0), least = Infinity;
    for(const [i, t] of own.entries()) {
      if(t.day > day && least === Infinity) least = held; // the end of `day` itself, before the first later day moves
      held += t.by;
      if(t.day > day && own[i + 1]?.day !== t.day) least = Math.min(least, held); // the end of a later day
    }
    return settled(least === Infinity ? held : least);
  }

  /**
   * The price of an instrument's unit that a price in another currency comes to, at the rates of the day of the transaction
   * (`Rates.on`, as every other reader of the price of a transaction counts it): the price as it is for the instrument's own
   * currency; null where either currency has no rate, which is no price to take.
   */
  function _priceIn(data, a, price, currency, day) {
    if(currency === null) return Number(price);
    const known = (c) => c === "EUR" || Object.hasOwn(data.settings.fx, c);
    if(!known(a.currency) || !known(currency)) return null;
    return Number((Number(price) * Rates.on(data, a.currency, day) / Rates.on(data, currency, day)).toPrecision(12));
  }

  /**
   * A transaction as it comes: only the instrument and the date are checked. `currency` is the one `price` is in: none, or the
   * instrument's own, is saved as null (the price is in the instrument's currency). A purchase or a sale with a price brings the
   * instrument's price up to it when it is the latest, and a price in another currency is first counted into the instrument's at
   * the rates of the day of the transaction (and is no price of the instrument where a rate is lacking).
   */
  function add(data, assetId, type, quantity, price, fee = 0, on = null, note = "", updatePrice = true, currency = null) {
    const a = data.assets.find(x => x.id === assetId);
    if(!a) throw new Rules.RuleError("warn_add_instrument_first");
    const date = Rules.date(data, on, "field_date") || Dates.today();
    const own = Base.isBlank(currency) || currency === a.currency ? null : currency;
    data.transactions.push({ id: Base.newId(), date, asset_id: assetId, type,
      quantity: Number(quantity), price: Number(price), currency: own, fee: Number(fee), note });
    if(updatePrice && price && (type === "buy" || type === "sell")) {
      const last = Dates.parse(a.price_updated);
      const counted = _priceIn(data, a, price, own, date);
      if((!last || date >= last) && counted !== null) { a.price = counted; a.price_updated = date; }
    }
  }

  /**
   * The cash account a sale's money goes to, or a purchase's comes from, checked, with nothing changed: the account
   * (`Cash.bookable`), a price above 0 (there is no amount to move without one; `needPrice` is the key of the refusal) and a rate
   * for each currency the amount passes through: that of the price (`currency`, the instrument's own where none is given), the
   * account's and the base currency's.
   * @returns {{account: object, paid: string, kept: string}}  `paid` the currency of the price, `kept` that of the account
   */
  function _accountFor(data, a, accountId, price, currency, needPrice) {
    const account = Cash.bookable(data, accountId);
    if(!price) throw new Rules.RuleError(needPrice);
    const paid = Base.isBlank(currency) ? a.currency : currency, kept = account.currency || "EUR";
    for(const c of [paid, kept, Rates.base(data)]) {
      if(c !== "EUR" && !Object.hasOwn(data.settings.fx, c)) throw new Rules.RuleError("err_fx_missing", { currency: c });
    }
    return { account, paid, kept };
  }

  /**
   * The cash account a sale's proceeds go to and what it gets, checked, with nothing changed (`_accountFor`), and an amount which
   * counts. The amount is in the account's currency, before the cents: the quantity times the price (in `currency`, the instrument's
   * own where none is given) less the fee (in the base currency), both at the rates of the day of the sale (`Rates.on`, as
   * `_priceIn` counts a price), so a sale of a day long gone is booked at the rates of that day.
   * @returns {{account: object, amount: number}}
   */
  function _proceedsOn(data, a, accountId, { quantity, price, fee, currency, day }) {
    const { account, paid, kept } = _accountFor(data, a, accountId, price, currency, "warn_proceeds_need_price");
    const amount = Rates.on(data, kept, day) * (quantity * price / Rates.on(data, paid, day) - fee);
    if(!Cash.countable(account.amount, amount)) throw new Rules.RuleError("err_value_number", { field: Texts.tr(data, "field_unit_price") });
    return { account, amount };
  }

  /**
   * The cash account a purchase is paid from and what it loses, checked, with nothing changed (`_accountFor`), an amount which
   * counts and a balance which holds it. The amount is in the account's currency, rounded to cents once: the quantity times the price (in `currency`,
   * the instrument's own where none is given) plus the fee (in the base currency), both at the rates of the day of the purchase
   * (`Rates.on`, as `_proceedsOn` counts a sale's), so that the money which leaves the account is what `WalletHistory` counts the
   * purchase as putting in, and the two cancel. A refusal says what the account holds and what the purchase needs: an account which
   * would be left below 0 and lower than it was does not pay.
   * @returns {{account: object, amount: number}}  `amount` the movement, below 0
   */
  function _sourceOn(data, a, accountId, { quantity, price, fee, currency, day }) {
    const { account, paid, kept } = _accountFor(data, a, accountId, price, currency, "warn_source_need_price");
    const moved = Base.round2(-Rates.on(data, kept, day) * (quantity * price / Rates.on(data, paid, day) + fee));
    if(!Cash.countable(account.amount, moved)) throw new Rules.RuleError("err_value_number", { field: Texts.tr(data, "field_unit_price") });
    if(moved < 0 && Base.round2(Number(account.amount) + moved) < 0) {
      throw new Rules.RuleError("err_source_short", { name: account.name || account.id,
        balance: Texts.amount(data, Number(account.amount), kept), needed: Texts.amount(data, -moved, kept) });
    }
    return { account, amount: moved };
  }

  /**
   * A new transaction from the form, checked: a known instrument, a quantity that
   * is not 0 (above 0 for a buy or a sale), a price and fee of 0 or more, the currency of the price (empty: the
   * instrument's own; else one of the wallet's, a refusal for another), and no sale of more than the least held at the end of any
   * day from the day of the sale on (the day itself and every later day of a transaction): a sale dated before a later one which
   * the instrument's stock could not bear is refused with that least in the message. A sale may name the account its money goes to
   * (`proceeds`, an id; none, as for every call which does not say, is money which goes nowhere: the sale takes the instrument
   * out of the wealth and nothing is booked): the account gets, as a movement of the day of the sale (`Cash.add`, noted
   * `note_sale_proceeds`), the quantity times the price less the fee, in its own currency, at the rates of that day (`_proceedsOn`).
   * Every check comes before the first write: a refusal leaves neither the transaction nor the movement. A purchase or an
   * adjustment which names an account is refused, and so is a sale which names one with no price. A removed sale does not take its
   * movement back (the balance is put right in the table of the accounts, as for any movement).
   * A purchase may name the account it is paid from (`source`, an id; none is money from outside the app, as for every call which does not
   * say): the account loses, as a movement of the day of the purchase (noted `note_purchase_paid`), the quantity times the price plus the
   * fee, in its own currency, at the rates of that day (`_sourceOn`); one which would be left below 0 and lower than it was is refused.
   * Another type, or a purchase with no price, which names one is refused. `WalletHistory.contributed` counts the purchase as money put in
   * and the movement as money taken out, so the two cancel and a purchase from an account changes nothing of what was put in.
   * @returns {number} the amount booked on the account, in its currency (below 0 for a purchase); 0 where nothing was booked
   */
  function record(data, { assetId, type, quantity, price = 0, fee = 0, date = null, note = "", updatePrice = true, currency = null, proceeds = null, source = null }) {
    const a = data.assets.find(x => x.id === assetId);
    if(!a) throw new Rules.RuleError("warn_add_instrument_first");
    if(!TYPES.includes(type)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_type") });
    if(!Base.isNumeric(quantity) || !Number(quantity)) throw new Rules.RuleError("warn_quantity_zero");
    const q = Number(quantity);
    if(type !== "adjust" && q < 0) throw new Rules.RuleError("warn_quantity_positive");
    const p = Rules.number(data, price ?? 0, "field_unit_price", 0);
    const f = Rules.number(data, fee ?? 0, "field_fee_base", 0);
    const day = Rules.date(data, date, "field_date") || Dates.today();
    if(!Base.isBlank(currency) && !Rates.currencies(data).includes(currency)) {
      throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_currency") });
    }
    if(!Base.isBlank(proceeds) && type !== "sell") throw new Rules.RuleError("warn_proceeds_only_sale");
    if(!Base.isBlank(source) && type !== "buy") throw new Rules.RuleError("warn_source_only_purchase");
    if(type === "sell") {
      const held = _leastHeldFrom(data, a, day);
      if(q > held + 1e-9) throw new Rules.RuleError("warn_sell_more", { name: a.name, held: Texts.num(data, held, 4) });
    }
    const paying = Base.isBlank(source) ? null : _sourceOn(data, a, source, { quantity: q, price: p, fee: f, currency, day });
    const booking = Base.isBlank(proceeds) ? null : _proceedsOn(data, a, proceeds, { quantity: q, price: p, fee: f, currency, day });
    add(data, assetId, type, q, p, f, day, note, updatePrice, currency);
    if(paying) return Cash.add(data, paying.account.id, paying.amount, Texts.tr(data, "note_purchase_paid", { name: a.name }), day);
    return booking ? Cash.add(data, booking.account.id, booking.amount, Texts.tr(data, "note_sale_proceeds", { name: a.name }), day) : 0;
  }

  /**
   * Removes the transactions of the ids given. Refused when, without them, an instrument
   * of theirs would at the end of some day be held in a quantity below 0 and lower than
   * with them: a removal which corrects what is held passes. The instrument's price
   * stays as it is. Throws Rules.RuleError and leaves the data as it was.
   */
  function remove(data, ids) {
    const gone = new Set(ids);
    const touched = new Set(data.transactions.filter(t => gone.has(t.id)).map(t => t.asset_id));
    for(const a of data.assets.filter(x => touched.has(x.id))) {
      const own = data.transactions.filter(t => t.asset_id === a.id)
        .map(t => ({ day: Dates.parse(t.date), by: change(t), stays: !gone.has(t.id) }))
        .sort((x, y) => x.day.localeCompare(y.day));
      let before = Number(a.opening_quantity || 0), after = before;
      for(const [i, t] of own.entries()) {
        before += t.by;
        if(t.stays) after += t.by;
        if(own[i + 1]?.day === t.day) continue; // only the end of a day counts
        if(after < -1e-9 && after < before - 1e-9) throw new Rules.RuleError("warn_delete_oversells", { name: a.name });
      }
    }
    data.transactions = data.transactions.filter(t => !gone.has(t.id));
  }

  return { TYPES, IMPORTED, TRANSFERRED, inside, change, settled, quantities, heldOn, add, record, remove };
})();
