// scripts/core/wallet/price-history.js
//
// Prices and exchange rates from outside, taken into the wallet: which held instruments
// are asked about and under what symbol, the questions of a period, the rows and rates
// of an answer, each checked before it is kept, and the history rebuilt at the end. It
// asks nothing itself: the answers are handed to it (see scripts/core/online.js).

const PriceHistory = (() => {
  // the metals the price service knows, by the instrument's ticker
  const METALS = { XAU: "GOLD", XAG: "SILVER" };
  const MAX_GAP_PCT = 8; // a series further from the prices paid is another instrument's
  const MIN_TRADES = 3;  // fewer prove nothing: shares brought over from a broker carry an old cost

  /** Whether a value may be sent as a symbol: 1 to 20 letters, digits, dots and dashes. */
  const isSymbol = (v) => typeof v === "string" && /^[A-Za-z0-9.-]{1,20}$/.test(v);

  const _isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const _isPrice = (v) => Number.isFinite(v) && v > 0;

  /** The first day of a download which names none: that of the first transaction, else a year back. */
  const startDay = (data) => Dates.parse(data.transactions.map(t => t.date).sort()[0]) ?? Dates.addMonths(Dates.today(), -12);

  /**
   * What there is to ask from `since` on, in the order it is asked: for every instrument
   * held its questions of the price service (a metal by its ticker, anything else by
   * its `price_symbol`), or why it has none (`skip`: "none" without a symbol, "symbol"
   * with a text which is no symbol); at last the exchange rates, when a currency of the
   * wallet has a code. Changes nothing.
   * @param {object} data
   * @param {string} since     the first day, "YYYY-MM-DD"
   * @param {boolean} [daily]  also the openings and closes of the last sessions
   * @returns {Array<{kind?:"weekly"|"daily"|"metal"|"rates", asset_id?:string, name?:string,
   *   symbol?:string, currencies?:string[], since?:string, skip?:"none"|"symbol"}>}
   */
  function questions(data, since, daily = false) {
    const held = Valuation.positions(data).filter(p => p.quantity > 1e-6);
    const prices = held.flatMap(p => {
      const asset = { asset_id: p.id, name: p.name };
      const metal = p.category === "metals" && Object.hasOwn(METALS, p.ticker) ? METALS[p.ticker] : null;
      if(metal) return [{ ...asset, kind: "metal", symbol: metal, since }];
      if(!p.price_symbol) return [{ ...asset, skip: "none" }];
      if(!isSymbol(p.price_symbol)) return [{ ...asset, skip: "symbol" }];
      return (daily ? ["weekly", "daily"] : ["weekly"]).map(kind => ({ ...asset, kind, symbol: p.price_symbol, since }));
    });
    const currencies = Object.keys(data.settings.fx).filter(Rates.isCode);
    return currencies.length ? [...prices, { kind: "rates", currencies, since }] : prices;
  }

  /** A row as it is kept, `[day, opening or null, close]`; null for one with a value which cannot be. */
  function _row([day, open, close], metal) {
    // a metal's price is kept in cents
    const price = (v) => !Base.isNumeric(v) ? NaN : metal ? Base.round2(Number(v)) : Number(v);
    const opening = Base.isBlank(open) ? null : price(open);
    const closing = price(close);
    return Dates.isDay(day) && (opening === null || _isPrice(opening)) && _isPrice(closing) ? [day, opening, closing] : null;
  }

  /**
   * How far the prices paid in an instrument's XTB transactions lie from the closes of
   * those days or weeks, in %: the middle one, or null with too few of them to tell.
   */
  function _gap(data, assetId, closes) {
    const days = Object.keys(closes).sort();
    const off = data.transactions.filter(t => t.asset_id === assetId && t.note === "XTB" && t.price >= 0.01).map(t => {
      const day = days.find(d => d >= t.date);
      return day ? Math.abs(t.price / closes[day] - 1) * 100 : null;
    }).filter(x => x !== null).sort((a, b) => a - b);
    return off.length >= MIN_TRADES ? off[Math.floor(off.length / 2)] : null;
  }

  /**
   * Takes the rows of the answer to a price question: those of the period, by day, each
   * with a day of the calendar, a close above 0 and an opening which is empty or above
   * 0; any other is left out and counted. The newest close becomes the instrument's
   * price when it is newer than that, and a metal gets the symbol it was asked under.
   * A series too far from the prices paid is another instrument's: nothing of it is kept.
   * @param {object} data
   * @param {object} question  one of `questions`, of an instrument the wallet still has
   * @param {Array<Array<*>>} rows  `[day, opening or nothing, close]`, as the answer gives them
   * @returns {{taken:number, newest:(string|undefined), bad:number, gap:?number, used:boolean}}
   *   `taken` rows of the period, the last of them on `newest`; `gap` to the prices paid in %
   */
  function takePrices(data, question, rows) {
    const asset = data.assets.find(a => a.id === question.asset_id);
    const metal = question.kind === "metal";
    let bad = 0;
    const good = [];
    for(const raw of rows) {
      // a day before the period is not looked into
      if(Dates.isDay(raw[0]) && raw[0] < question.since) continue;
      const row = _row(raw, metal);
      if(row) good.push(row); else bad++;
    }
    good.sort(([a], [b]) => a.localeCompare(b));
    if(metal) asset.price_symbol = question.symbol;
    const gap = metal ? null : _gap(data, asset.id, Object.fromEntries(good.map(([day, , close]) => [day, close])));
    const used = !(gap > MAX_GAP_PCT);
    const last = good.at(-1);
    if(used) {
      // a week's opening belongs to its first day, so a weekly row brings none
      for(const [day, open, close] of good) WalletHistory.addPrice(data, asset.id, day, open, close);
      if(last && (!asset.price_updated || last[0] > asset.price_updated)) {
        asset.price = last[2];
        asset.price_updated = last[0];
      }
    }
    return { taken: good.length, newest: last?.[0], bad, gap, used };
  }

  /**
   * Takes the exchange rates of the answer to a rates question: into `fx_history` day by
   * day, and those of the newest day into `settings.fx`. A rate is kept when its day is
   * one of the calendar, its currency one asked about and the value a rate
   * (`Rates.isRate`); any other is left out and counted, and what the history held for
   * it stays. A day with nothing to keep is not touched.
   * @param {object} data
   * @param {object} question  the rates question of `questions`
   * @param {Object<string, Object<string, *>>} rates  day → currency → units per 1 EUR
   * @returns {{days:number, newest:(string|undefined), bad:number}}
   */
  function takeRates(data, question, rates) {
    let bad = 0;
    const days = [];
    for(const [day, of] of Object.entries(rates)) {
      const all = _isMap(of) ? Object.entries(of) : null;
      if(!Dates.isDay(day) || !all) { bad += all?.length || 1; continue; }
      const good = all.filter(([currency, rate]) => question.currencies.includes(currency) && Rates.isRate(rate));
      bad += all.length - good.length;
      if(all.length && !good.length) continue;
      const taken = Object.fromEntries(good);
      const had = data.fx_history[day] || {};
      const stays = all.filter(([c]) => !Object.hasOwn(taken, c) && Object.hasOwn(had, c)).map(([c]) => [c, had[c]]);
      data.fx_history[day] = { ...taken, ...Object.fromEntries(stays) };
      days.push([day, taken]);
    }
    const [newest, latest] = days.sort(([a], [b]) => a.localeCompare(b)).at(-1) || [];
    Object.assign(data.settings.fx, latest);
    return { days: days.length, newest, bad };
  }

  /**
   * Ends a download: the history rebuilt from `since` on, and today's snapshot.
   * @returns {number} days rebuilt
   */
  function finish(data, since) {
    const days = WalletHistory.rebuild(data, since);
    WalletHistory.upsertSnapshot(data);
    return days;
  }

  return { isSymbol, startDay, questions, takePrices, takeRates, finish };
})();
