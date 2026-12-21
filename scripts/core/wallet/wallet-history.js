// scripts/core/wallet/wallet-history.js
//
// The wallet's history: net-worth snapshots, stored prices, the history rebuilt from
// them, and what was put in against what it is worth.

const WalletHistory = (() => {
  /** The numbers of one day's snapshot, as the wallet `data` stands, the bonds counted from their rates at the prices of that day. */
  function _snapshot(data, date) {
    const s = Valuation.summary(data, date);
    const snap = {
      date,
      investments: Base.round2(s.investments),
      cash: Base.round2(s.cash_total),
      house_equity: Base.round2(s.house.equity),
      mortgage: Base.round2(s.house.mortgage),
      net_worth: Base.round2(s.net_worth),
    };
    for(const [c, v] of Object.entries(s.categories)) snap[`cat_${c}`] = Base.round2(v);
    return snap;
  }

  /** Puts snapshots into the history, each replacing the one of its day; the history stays by date. */
  function _putSnapshots(data, snaps) {
    const days = new Set(snaps.map(s => s.date));
    data.history = [...data.history.filter(h => !days.has(h.date)), ...snaps].sort((a, b) => a.date.localeCompare(b.date));
  }

  /** Puts the snapshot of the wallet as it stands into the history, for the day `on` (today by default), replacing that day's. */
  function upsertSnapshot(data, on = null) {
    _putSnapshots(data, [_snapshot(data, Dates.parse(on) || Dates.today())]);
  }

  /**
   * Keeps one day's price of an instrument, in its own currency. A price with an
   * opening is never replaced by one without; `fill` writes only where there is none.
   */
  function addPrice(data, assetId, date, open, close, fill = false) {
    if(Base.isReserved(assetId) || Base.isReserved(date)) throw new Error(`Not a usable name: ${assetId} ${date}`);
    const days = Base.setDefault(data.prices, assetId, {});
    const old = days[date];
    if(old && (fill || (old[0] != null && open == null))) return;
    days[date] = [open ?? null, close];
  }

  /**
   * What the price of an instrument was on a day, as it is stored: that of the day or the last one before it, else the
   * first one after it, null for an instrument with no stored price. What a bond counted from its rates was worth is not
   * kept here (`Series.price`), nor is the price entered.
   * @returns {(id:string, day:string) => ?number} the close of the price, the opening where there is no close
   */
  function closes(data) {
    const days = new Map(); // an instrument's stored days, in order, found when first asked
    return (id, day) => {
      if(!Object.hasOwn(data.prices, id)) return null;
      if(!days.has(id)) days.set(id, Object.keys(data.prices[id]).sort());
      const known = days.get(id);
      if(!known.length) return null;
      const [open, close] = Base.asOf(data.prices[id], known, day);
      return close ?? open;
    };
  }

  /**
   * How many units of a currency one unit of the base currency cost on a day (the cross rate): 1 for the base currency; the rate stored (`fx_history`) for the day or for
   * the last day before it, and where none comes before, for the first after it; the current rate (`Rates.of`) where the
   * stored rates have no such currency, where no day is given, and for `today` (the day of today without one) and every
   * day after it. It is `Rates.on`, which the logic below this file reads as well.
   * @param {string} currency
   * @param {?string} day
   * @param {string} [today]
   * @returns {number}
   */
  const rateOn = (data, currency, day, today = Dates.today()) => Rates.on(data, currency, day, today);

  /**
   * Writes a snapshot for every day from `from` (to `to`) that has a stored price, a transaction or a movement of the cash:
   * quantities and cash as they were then (by the transactions and the cash log), prices and rates of that day or the last one
   * known, the bonds counted from their rates at the prices of that day, and the home as it was that day (`Valuation.houseState`: owned
   * from the deed, with the loan as the events up to the day left it; before the deed the deposit from the day it was paid). What has no
   * history (an account without a log, a price never stored, the value of the home, which is the one entered) counts as it is today.
   * @returns {number} days written
   */
  function rebuild(data, from, to = Dates.today()) {
    const known = Object.fromEntries(Object.entries(data.prices).map(([id, p]) => [id, Object.keys(p).sort()]));
    const fxDates = Object.keys(data.fx_history).sort();
    const moved = [...data.transactions, ...data.cash_log].map(x => Dates.parse(x.date));
    const dates = [...new Set([...Object.values(known).flat(), ...moved])].filter(d => d >= from && d <= to).sort();
    const snaps = dates.map(date => _snapshot({
      ...data,
      settings: { ...data.settings, fx: { ...data.settings.fx, ...(fxDates.length ? Base.asOf(data.fx_history, fxDates, date) : {}) } },
      transactions: data.transactions.filter(t => t.date <= date),
      assets: data.assets.map(a => {
        if(!known[a.id]?.length) return a;
        const [open, close] = Base.asOf(data.prices[a.id], known[a.id], date);
        return { ...a, price: close ?? open };
      }),
      cash: data.cash.map(c => ({ ...c, amount: Base.round2(Number(c.amount)
        - data.cash_log.filter(l => l.account_id === c.id && l.date > date).reduce((s, l) => s + Number(l.amount), 0)) })),
    }, date));
    _putSnapshots(data, snaps); // sorted once, not once a day
    return dates.length;
  }

  /**
   * What the instruments held cost and what they are worth, day by day, in the base currency: those of a category, or all of
   * them where `category` is null. `invested` is the purchase cost (with fees, at the day's rate) of what is still
   * held: a sale takes its share of the cost out, so realised gains are not in it. An opening quantity enters on
   * the day it was bought (`bought`), or on the day of the instrument's first transaction where that is earlier,
   * and costs its quantity at the price paid (`paid`, in the currency `paid_currency` names, the instrument's own where
   * it names none), at the rate of that day (`rateOn`), or, where none is known, at the price known on the day it
   * enters, in the instrument's currency; one with no such day enters on the first day of the history. A purchase costs its
   * quantity at its price (in the currency `currency` of the transaction names, the instrument's own where it names none)
   * at the rate of its day, and its fee. One bought after `to`, with no transaction of the instrument by then, is not in the
   * history up to `to`. A bond counted from its rates is worth what they give on each day (`Series.price`), not a price
   * stored or entered. A day on which an instrument which has stored prices is held but none of them is from that day or
   * before has no `value` (null: what the day was worth is not known), as the first price stored would be a price of a
   * day before it; an instrument with no stored price is worth the price entered, as before, and so is one whose price the
   * rates give. `invested` is a number on every day, those days too, and is the same with or without the prices stored.
   *   A day on which something moves (a transaction, an opening quantity entering) has `before` too, except the first day, which has
   *   nothing before it: the worth of what was held before those moves, at the prices and rates of that day, by the same rules (the
   *   last day at the current ones, null where it is not known), so that a chart can draw the jump of the day straight up or down;
   *   the other days have no such field. A day with no `value` has `estimate`: the worth with each instrument whose worth is not
   *   known (no quote from that day or before) counted at what it cost, the others at their price of the day; no other day has it.
   *   It changes neither `value`, `invested` nor `before`.
   * @returns {Array<{date:string, invested:number, value:?number, before?:?number, estimate?:number}>} from the first transaction or the first day an
   *   opening quantity was bought, whichever is earlier, to `to`; the last day uses the current prices and rates, and
   *   has a value
   */
  function portfolio(data, category, to = Dates.today()) {
    return _replay(data, category, to).days;
  }

  /**
   * What each instrument held cost, in the base currency, at the end of the last day of `portfolio`: the cost that replay holds for it, not a
   * second count beside it, so that the costs of the instruments of a category add up to the `invested` of the last day. An
   * instrument no day of the history enters (an opening quantity with no day when nothing else gives the history a first day,
   * or one bought after `to`) costs 0 and is not `known`.
   * @returns {Object<string, {cost:number, known:boolean}>} by instrument id, the instruments of the category (all where it is null)
   */
  function costs(data, category, to = Dates.today()) {
    const { held } = _replay(data, category, to);
    return Object.fromEntries(Object.entries(held).map(([id, h]) => [id, { cost: h.quantity ? h.cost : 0, known: !!h.quantity }]));
  }

  /** The replay behind `portfolio` and `costs`: the days, and what each instrument held at the end of the last. */
  function _replay(data, category, to) {
    const assets = category === null ? data.assets : data.assets.filter(a => a.category === category);
    const byId = Object.fromEntries(assets.map(a => [a.id, a]));
    const moves = data.transactions.filter(t => Object.hasOwn(byId, t.asset_id) && t.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.type === "sell" ? 1 : 0) - (b.type === "sell" ? 1 : 0));
    // the day each opening quantity above 0 was bought, where the file says
    const bought = Object.fromEntries(assets.filter(a => Number(a.opening_quantity || 0) > 0 && Dates.isDate(a.bought))
      .map(a => [a.id, Dates.parse(a.bought)]));
    // with no day to begin on, or one after `to`, no day is left below: an opening quantity bought after `to` is not in the history
    const start = [moves[0]?.date, ...Object.values(bought)].filter(Boolean).sort()[0];
    const known = Object.fromEntries(assets.map(a => [a.id, Object.keys(data.prices[a.id] || {}).sort()]));
    const stored = closes(data);
    const dates = [...new Set([...Object.values(known).flat(), ...moves.map(t => t.date), ...Object.values(bought), to])]
      .filter(d => d >= start && d <= to).sort();

    // whether the worth of an instrument on a day is not known: it has stored prices, none of them from that day or before,
    // and no rates give its price; the last day is worth the current price
    const blind = (a, date) => date < to && known[a.id].length > 0 && known[a.id][0].slice(0, 10) > date.slice(0, 10) && Series.price(a, date) === null;
    const rater = Rates.rater(data);
    const rate = (currency, date) => rater(currency, date, to);
    const price = (a, date) => {
      const counted = Series.price(a, date);
      if(counted !== null) return counted;
      return date >= to ? Number(a.price || 0) : (stored(a.id, date) ?? Number(a.price || 0));
    };

    const held = Object.fromEntries(assets.map(a => [a.id, { quantity: 0, cost: 0 }]));
    // each opening quantity enters on its day: the day it was bought or that of the first transaction, whichever is
    // earlier; one bought after `to` and with no transaction by then is not in the history at all
    const first = {};
    for(const t of moves) if(!Object.hasOwn(first, t.asset_id)) first[t.asset_id] = t.date;
    const entering = assets.filter(a => Number(a.opening_quantity || 0) !== 0).map(a => ({
      a, day: Object.hasOwn(bought, a.id) ? (first[a.id] < bought[a.id] ? first[a.id] : bought[a.id]) : start, entered: false,
    }));
    let next = 0;
    const days = dates.map((date, i) => {
      // what the portfolio was worth just before the moves of this day (a transaction, an opening quantity entering), at the
      // prices and rates of the day: the first day has nothing before it, and a day with no move has no such figure
      const moving = entering.some(x => !x.entered && x.day <= date) || (next < moves.length && moves[next].date <= date);
      const before = i && moving ? _worth(assets, held, date, blind, price, rate) : undefined;
      for(const e of entering.filter(x => !x.entered && x.day <= date)) {
        const quantity = Number(e.a.opening_quantity), h = held[e.a.id];
        const priced = !Base.isBlank(e.a.paid);
        const paid = priced ? Number(e.a.paid) : price(e.a, e.day);
        e.entered = true;
        h.quantity = quantity;
        // a price paid is in the currency it was paid in, at the rate of the day; a price known on the day is the instrument's
        h.cost = quantity * paid / rate(priced ? (e.a.paid_currency ?? e.a.currency) : e.a.currency, e.day);
      }
      for(; next < moves.length && moves[next].date <= date; next++) {
        const t = moves[next], a = byId[t.asset_id], h = held[t.asset_id];
        const q = Transactions.change(t);
        if(q < 0) h.cost -= h.cost * (h.quantity > 0 ? Math.min(-q / h.quantity, 1) : 1);
        else if(t.type === "buy") h.cost += q * Number(t.price || 0) / rate(t.currency ?? a.currency, t.date) + Number(t.fee || 0);
        h.quantity = Transactions.settled(h.quantity + q);
        if(h.quantity === 0) h.cost = 0;
      }
      let invested = 0, value = 0, estimate = 0, unknown = false;
      for(const a of assets) {
        const h = held[a.id];
        if(!h.quantity) continue;
        invested += h.cost;
        const worth = h.quantity * price(a, date) / rate(a.currency, date);
        if(blind(a, date)) { unknown = true; estimate += h.cost; } else estimate += worth;
        value += worth;
      }
      const day = { date, invested: Base.round2(invested), value: unknown ? null : Base.round2(value) };
      if(before !== undefined) day.before = before;
      if(unknown) day.estimate = Base.round2(estimate);
      return day;
    });
    return { days, held };
  }

  /**
   * What the instruments held were worth on a day, in the base currency, at the prices and rates of that day, by the same
   * rules as the `value` of a day: null where one of them has no worth known (`blind`).
   */
  function _worth(assets, held, date, blind, price, rate) {
    let value = 0;
    for(const a of assets) {
      if(!held[a.id].quantity) continue;
      if(blind(a, date)) return null;
      value += held[a.id].quantity * price(a, date) / rate(a.currency, date);
    }
    return Base.round2(value);
  }

  /**
   * How much of their own money was in the investments on each day of the history: for each day of a snapshot, the
   * `invested` of the last day of `portfolio(data, null)` which is no later than it, 0 before that history begins.
   * @returns {Array<{date:string, invested:number}>}
   */
  function invested(data) {
    const days = portfolio(data, null);
    return data.history.map(h => {
      let lo = 0, hi = days.length; // the first day after the snapshot's, the days being in order
      while(lo < hi) {
        const mid = (lo + hi) >> 1;
        if(days[mid].date.slice(0, 10) <= h.date.slice(0, 10)) lo = mid + 1; else hi = mid;
      }
      return { date: h.date, invested: lo ? days[lo - 1].invested : 0 };
    });
  }

  return { upsertSnapshot, addPrice, closes, rateOn, rebuild, portfolio, costs, invested };
})();
