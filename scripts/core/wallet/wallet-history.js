// scripts/core/wallet/wallet-history.js
//
// The wallet's history: net-worth snapshots, stored prices, the history rebuilt from
// them, what the instruments held cost against what they are worth, and the money put into the wallet from outside.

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
   *   With `only`, a list of instrument ids, the numbers are of the ones named alone (of the category; an id of none is left out): a choice changes what is summed, never
   *   how an instrument is counted, so each counts as in the whole, an opening quantity with no day of its own entering on the first day of the category's history. The
   *   history of a choice begins with its own first day (none where it has nothing), and `before` is of the days on which one of them moves. Every day then has `each`,
   *   the worth of every one of them held at the end of the day, `value` as the day's is (in the base currency, rounded to the grosz, null where not known), so that the
   *   lines add up to the `value` within that rounding; one whose holding the day's moves changed has `before` too, the worth before them, and one sold out on the day
   *   is there with `value` 0.
   * @returns {Array<{date:string, invested:number, value:?number, before?:?number, estimate?:number, each?:Object<string, {value:?number, before?:?number}>}>} from the
   *   first transaction or the first day an opening quantity was bought, whichever is earlier, to `to`; the last day uses the current prices and rates, and
   *   has a value
   */
  function portfolio(data, category, to = Dates.today(), only = null) {
    return _replay(data, category, to, null, only && new Set(only)).days;
  }

  /**
   * The price of each instrument named as its change in per cent since the first day from `from` on (null: since the first of all) on which it has a price above 0, in
   * its own currency; nothing of what was paid or held is in it, and there is no sum. The days are those with a stored price, and the last day `to`; each price is the
   * one `portfolio` values the instrument at on that day (the last day at the current price). One with no price stored from `from` to `to` has no line and is named in
   * `missing`. A split of shares is not told apart: the prices are as they are stored.
   * @returns {{lines: Array<{id:string, points: Array<[string, number]>}>, missing: string[]}} in the order the ids are given in, an id of no instrument left out
   */
  function priceChanges(data, ids, from = null, to = Dates.today()) {
    const assets = ids.map(id => data.assets.find(a => a.id === id)).filter(Boolean);
    const { known, price } = _pricing(data, assets, to);
    const lines = [], missing = [];
    for(const a of assets) {
      const stored = known[a.id].filter(d => d.slice(0, 10) <= to && (!from || d.slice(0, 10) >= from));
      const priced = (stored.length ? [...stored.filter(d => d.slice(0, 10) < to), to] : []).map(d => [d, price(a, d)]).filter(([, p]) => p > 0);
      if(!priced.length) { missing.push(a.id); continue; }
      const first = priced[0][1];
      lines.push({ id: a.id, points: priced.map(([d, p]) => [d, Base.round2((p / first - 1) * 100)]) });
    }
    return { lines, missing };
  }

  /**
   * How instruments are valued on the days up to `to`: the days each has a price stored (`known`), the price of one on a day, in its own currency (`price`: what its
   * rates give; else the last day the current price, and before it the one stored for the day or the last before it), the rate of a currency on a day (`rate`), and
   * whether the worth of one on a day is not known (`blind`: it has stored prices, none of them from that day or before, and no rates give its price).
   */
  function _pricing(data, assets, to) {
    const known = Object.fromEntries(assets.map(a => [a.id, Object.keys(data.prices[a.id] || {}).sort()]));
    const stored = closes(data);
    const blind = (a, date) => date < to && known[a.id].length > 0 && known[a.id][0].slice(0, 10) > date.slice(0, 10) && Series.price(a, date) === null;
    const rater = Rates.rater(data);
    const rate = (currency, date) => rater(currency, date, to);
    const price = (a, date) => {
      const counted = Series.price(a, date);
      if(counted !== null) return counted;
      return date >= to ? Number(a.price || 0) : (stored(a.id, date) ?? Number(a.price || 0));
    };
    return { known, blind, price, rate };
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

  /**
   * The replay behind `portfolio`, `costs` and `contributed`: the days, what each instrument held at the end of the last, and `put`, for each
   * day, what the moves of the instruments had put in from outside by the end of it (`_flow`). With a `from` day the history begins on it
   * at the latest, so that an opening quantity with no day of its own enters on it, as it is in the worth from the first snapshot on.
   */
  function _replay(data, category, to, from = null, only = null) {
    const assets = category === null ? data.assets : data.assets.filter(a => a.category === category);
    const byId = Object.fromEntries(assets.map(a => [a.id, a]));
    const moves = data.transactions.filter(t => Object.hasOwn(byId, t.asset_id) && t.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.type === "sell" ? 1 : 0) - (b.type === "sell" ? 1 : 0));
    // the day each opening quantity above 0 was bought, where the file says
    const bought = Object.fromEntries(assets.filter(a => Number(a.opening_quantity || 0) > 0 && Dates.isDate(a.bought))
      .map(a => [a.id, Dates.parse(a.bought)]));
    // with no day to begin on, or one after `to`, no day is left below: an opening quantity bought after `to` is not in the history
    const start = [moves[0]?.date, ...Object.values(bought), from].filter(Boolean).sort()[0];
    const { known, blind, price, rate } = _pricing(data, assets, to);

    const held = Object.fromEntries(assets.map(a => [a.id, { quantity: 0, cost: 0 }]));
    // each opening quantity enters on its day: the day it was bought or that of the first transaction, whichever is
    // earlier; one bought after `to` and with no transaction by then is not in the history at all
    const first = {};
    for(const t of moves) if(!Object.hasOwn(first, t.asset_id)) first[t.asset_id] = t.date;
    const entering = assets.filter(a => Number(a.opening_quantity || 0) !== 0).map(a => ({
      a, day: Object.hasOwn(bought, a.id) ? (first[a.id] < bought[a.id] ? first[a.id] : bought[a.id]) : start, entered: false,
    }));
    // the instruments the days sum, and the days on which one of them moves: all of them unless a choice is made, whose history begins with the first such day
    const summed = only ? assets.filter(a => only.has(a.id)) : assets;
    const counts = new Set(summed.map(a => a.id));
    const moved = [...moves.filter(t => counts.has(t.asset_id)).map(t => t.date), ...entering.filter(x => counts.has(x.a.id)).map(x => x.day)];
    const begins = only ? [...moved].sort()[0] : start, moving = new Set(moved);
    const dates = [...new Set([...Object.values(known).flat(), ...moves.map(t => t.date), ...Object.values(bought), ...(from ? [from] : []), to])]
      .filter(d => d >= begins && d <= to).sort();

    let next = 0, put = 0;
    const puts = [];
    const days = dates.map((date, i) => {
      // what the portfolio was worth just before the moves of this day (a transaction, an opening quantity entering), at the
      // prices and rates of the day: the first day has nothing before it, and a day with no move has no such figure
      const before = i && moving.has(date) ? _worth(summed, held, date, blind, price, rate) : undefined;
      const worth = (a) => blind(a, date) ? null : Base.round2(held[a.id].quantity * price(a, date) / rate(a.currency, date));
      const had = only && before !== undefined ? summed.map(a => ({ quantity: held[a.id].quantity, worth: held[a.id].quantity ? worth(a) : null })) : null;
      for(const e of entering.filter(x => !x.entered && x.day <= date)) {
        const quantity = Number(e.a.opening_quantity), h = held[e.a.id];
        const priced = !Base.isBlank(e.a.paid);
        const paid = priced ? Number(e.a.paid) : price(e.a, e.day);
        e.entered = true;
        h.quantity = quantity;
        // a price paid is in the currency it was paid in, at the rate of the day; a price known on the day is the instrument's
        h.cost = quantity * paid / rate(priced ? (e.a.paid_currency ?? e.a.currency) : e.a.currency, e.day);
        put += h.cost;
      }
      for(; next < moves.length && moves[next].date <= date; next++) {
        const t = moves[next], a = byId[t.asset_id], h = held[t.asset_id];
        const q = Transactions.change(t);
        const share = q < 0 ? h.cost * (h.quantity > 0 ? Math.min(-q / h.quantity, 1) : 1) : 0;
        put += _flow(t, a, share, price, rate);
        if(q < 0) h.cost -= share;
        else if(t.type === "buy") h.cost += q * Number(t.price || 0) / rate(t.currency ?? a.currency, t.date) + Number(t.fee || 0);
        h.quantity = Transactions.settled(h.quantity + q);
        if(h.quantity === 0) h.cost = 0;
      }
      let invested = 0, value = 0, estimate = 0, unknown = false;
      for(const a of summed) {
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
      if(only) day.each = _each(summed, held, had, worth);
      puts.push(put);
      return day;
    });
    return { days, held, put: puts };
  }

  /**
   * The worth of each instrument summed at the end of a day (`worth`: null where not known), of those held then; and of those whose holding the day's moves changed
   * (`had`: what each held and was worth before them, null on a day with no `before`) the worth before them too, also of one sold out, at 0.
   */
  function _each(assets, held, had, worth) {
    const out = {};
    assets.forEach((a, k) => {
      const quantity = held[a.id].quantity, old = had?.[k];
      const changed = !!old?.quantity && old.quantity !== quantity;
      if(!quantity && !changed) return;
      out[a.id] = { value: quantity ? worth(a) : 0 };
      if(changed) out[a.id].before = old.worth;
    });
    return out;
  }

  /**
   * What a transaction put into the wallet from outside, in the base currency (below 0: took out), at the rate of its own day: a purchase
   * its quantity at its price and its fee; a sale the quantity at its price (the instrument's price of the day where it has none) less its
   * fee, as money which left; a downward adjustment `share`, the cost it takes out, an upward one nothing. What a broker's import keeps
   * inside the account (`Transactions.inside`) puts in nothing: the account's cash operations say what came in.
   */
  function _flow(t, a, share, price, rate) {
    if(Transactions.inside(t)) return 0;
    const quantity = Number(t.quantity || 0), fee = Number(t.fee || 0);
    if(t.type === "buy") return quantity * Number(t.price || 0) / rate(t.currency ?? a.currency, t.date) + fee;
    if(t.type === "sell") {
      const each = t.price ? Number(t.price) / rate(t.currency ?? a.currency, t.date) : price(a, t.date) / rate(a.currency, t.date);
      return fee - quantity * each;
    }
    return -share;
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

  /** The money the home has taken from outside on a day: the deposit from the day it was paid, then, once the deed is signed, the price less the loan left. */
  function _homePut(data, day) {
    if(!Parts.kept(data, "loan")) return 0;
    const house = Valuation.houseState(data, day), h = data.house;
    return house.status === "owned" ? Number(h.purchase_price || h.value || 0) - house.mortgage : house.asset;
  }

  /**
   * The money from outside the wallet on each day of a snapshot, in the base currency, each amount at the rate of its own day: what the
   * moves of the instruments put in (`_flow`: purchases, less sales; an opening quantity at the price paid, on the day it entered), the
   * movements of the cash log which are money from outside (`own`, in the currency of their account), the opening balances of the
   * accounts (the balance less its movements, from the first day, at its rate), and the home (`_homePut`). A move between the places of the wallet
   * (a sale whose money is put on an account, a purchase paid from one, a transfer between accounts) is in two of these with signs
   * which cancel, so it changes nothing; what the wallet earns (a price, interest, a dividend noted `own: false`) is in none, so
   * what the wallet is worth less this is what it gained.
   * @returns {Array<{date:string, contributed:number}>} one for each snapshot of the history
   */
  function contributed(data) {
    if(!data.history.length) return [];
    const first = data.history[0].date.slice(0, 10), rate = Rates.rater(data), today = Dates.today();
    const { days, put } = _replay(data, null, today, first);
    const currency = Object.fromEntries(data.cash.map(c => [c.id, c.currency || "EUR"]));
    let opening = 0;
    for(const c of data.cash) {
      opening += (Number(c.amount) - data.cash_log.filter(l => l.account_id === c.id).reduce((x, l) => x + Number(l.amount), 0)) / rate(currency[c.id], first, today);
    }
    const moved = data.cash_log.filter(l => l.own !== false && Object.hasOwn(currency, l.account_id))
      .map(l => ({ day: l.date.slice(0, 10), amount: Number(l.amount) / rate(currency[l.account_id], l.date, today) }))
      .sort((a, b) => a.day.localeCompare(b.day));
    let m = 0, cash = opening, d = 0, invested = 0;
    return data.history.map(h => {
      const day = h.date.slice(0, 10);
      for(; m < moved.length && moved[m].day <= day; m++) cash += moved[m].amount;
      for(; d < days.length && days[d].date.slice(0, 10) <= day; d++) invested = put[d];
      return { date: h.date, contributed: Base.round2(invested + cash + _homePut(data, day)) };
    });
  }

  return { upsertSnapshot, addPrice, closes, rateOn, rebuild, portfolio, priceChanges, costs, contributed };
})();
