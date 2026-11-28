// scripts/core/wallet/price-history.js
//
// Prices and exchange rates from outside, taken into the wallet: which held instruments
// are asked about and under what symbol, the questions of a period, what the wallet
// lacks and the questions which would bring it, the rows and rates of an answer, each
// checked before it is kept, and the history rebuilt at the end. It asks nothing itself:
// the answers are handed to it (see scripts/core/online.js).

const PriceHistory = (() => {
  // the metals the price service knows, by the instrument's ticker
  const METALS = { XAU: "GOLD", XAG: "SILVER" };
  const MAX_GAP_PCT = 8;  // a series further from the prices paid is another instrument's
  const MIN_TRADES = 3;   // fewer prove nothing: shares brought over from a broker carry an old cost
  const CLOSE_DAYS = 6;   // a close longer than this after a trade says nothing of the price paid
  const MAX_PRICE = 1e12; // a larger number is no price
  const SESSIONS = 100;   // how many sessions back the daily series reaches
  const WEEKDAYS = [1, 2, 3, 4, 5]; // Monday to Friday: the app knows no holidays
  const FRIDAY = 5;
  const BASE = "EUR";     // rates are units per euro: no answer holds one of the euro itself

  /** Whether a value may be sent as a symbol: 1 to 20 letters, digits, dots and dashes. */
  const isSymbol = (v) => typeof v === "string" && /^[A-Za-z0-9.-]{1,20}$/.test(v);

  const _isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const _isPrice = (v) => Number.isFinite(v) && v > 0 && v <= MAX_PRICE;
  /** The wallet's currencies which have a code. */
  const _codes = (data) => Object.keys(data.settings.fx).filter(Rates.isCode);

  /**
   * The first day of a download which names none: that of the first transaction, else a
   * year back from `today`.
   */
  const startDay = (data, today = Dates.today()) =>
    Dates.parse(data.transactions.map(t => t.date).sort()[0]) ?? Dates.addMonths(today, -12);

  /** Every instrument held, in the file's order: the symbol it is asked about under, or why it is not. */
  const _held = (data) => Valuation.positions(data).filter(p => p.quantity > 1e-6).map(p => {
    const asset = { asset_id: p.id, name: p.name };
    const metal = p.category === "metals" && Object.hasOwn(METALS, p.ticker) ? METALS[p.ticker] : null;
    if(metal) return { ...asset, metal: true, symbol: metal };
    if(!p.price_symbol) return { ...asset, skip: "none" };
    return isSymbol(p.price_symbol) ? { ...asset, symbol: p.price_symbol } : { ...asset, skip: "symbol" };
  });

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
    const prices = _held(data).flatMap(({ metal, symbol, ...asset }) => {
      if(asset.skip) return [asset];
      const kinds = metal ? ["metal"] : daily ? ["weekly", "daily"] : ["weekly"];
      return kinds.map(kind => ({ ...asset, kind, symbol, since }));
    });
    const currencies = _codes(data);
    return currencies.length ? [...prices, { kind: "rates", currencies, since }] : prices;
  }

  // ---------------------------------------------------------------- what is missing

  const _newest = (days) => days.sort().at(-1);
  /** The first day still to be had: the one after `had`, but no day before `from`. */
  const _after = (had, from) => had !== undefined && had >= from ? Dates.addDays(had, 1) : from;
  const _isWeekday = (day) => Dates.countDays(day, day, WEEKDAYS) === 1;

  /** The day itself when it is a weekday, else the next one; with a step of -1 the one before. */
  function _weekday(day, step = 1) {
    while(!_isWeekday(day)) day = Dates.addDays(day, step);
    return day;
  }

  /** An instrument's stored days, each with whether its price has an opening. */
  const _stored = (data, assetId) => Object.entries(Object.hasOwn(data.prices, assetId) ? data.prices[assetId] : {})
    .map(([day, [open]]) => ({ day: day.slice(0, 10), opened: !Base.isBlank(open) }));

  /** What a metal lacks: a price for every weekday after the last one stored. */
  function _metalGap(stored, { start, last }) {
    const from = _after(_newest(stored.map(p => p.day)), start);
    return { daily: Dates.countDays(from, last, WEEKDAYS), older: 0, from };
  }

  /**
   * What an instrument asked about by its symbol lacks. Only the daily series brings
   * openings, so the last day stored with one says how far it has been had. Of the
   * weekdays after it, each one the daily series reaches lacks an opening and a close,
   * and each Friday before those lacks the close of its week.
   */
  function _seriesGap(stored, { start, last, reach }) {
    const had = _newest(stored.filter(p => p.opened).map(p => p.day));
    const olderFrom = _after(had, start);
    const from = _after(had, start > reach ? start : reach);
    const weekdays = Dates.countDays(from, last, WEEKDAYS);
    // a day stored without an opening lacks the opening alone
    const closed = !weekdays ? 0
      : new Set(stored.map(p => p.day).filter(day => day >= from && day <= last && _isWeekday(day))).size;
    const older = Dates.countDays(olderFrom, Dates.addDays(reach, -1), [FRIDAY]);
    return { daily: 2 * weekdays - closed, older, olderFrom, from };
  }

  /**
   * What the rates lack: every weekday after the last day stored, or every one of the
   * period when that day lacks one of the currencies.
   */
  function _ratesGap(data, currencies, { start, last }) {
    const keys = Object.keys(data.fx_history);
    const newest = _newest(keys.map(key => key.slice(0, 10)));
    const there = keys.filter(key => key.slice(0, 10) === newest).flatMap(key => Object.keys(data.fx_history[key]));
    const from = currencies.every(c => there.includes(c)) ? _after(newest, start) : start;
    return { daily: Dates.countDays(from, last, WEEKDAYS), older: 0, from };
  }

  /**
   * What the wallet lacks of prices and rates as of `today`, and the questions which
   * would bring it. The last session is the last weekday before `today`; the daily
   * series reaches the 100 weekdays which end with it; the period begins on `startDay`.
   * A stored day written with a time counts as that day. Changes nothing.
   *
   * `missing` has an entry for each instrument held which can be asked about, in the
   * file's order, then one for the rates when a currency other than the euro has a
   * code:
   * - `daily`: of an instrument asked by its symbol, the openings and closes lacking in
   *   the daily series' reach; of a metal and of the rates, the weekdays lacking;
   * - `older`: the weekly closes lacking before that reach, one a Friday; 0 for a metal
   *   and for the rates.
   *
   * `list` is a list like that of `questions`, each question with a first day of its
   * own: an instrument's weekly one before its daily one, the rates last. Who lacks
   * nothing is listed with `skip: "complete"`, so with nothing lacking every entry has
   * a `skip`. `requests` counts the questions of the price service.
   * @param {object} data
   * @param {string} [today]  "YYYY-MM-DD"
   * @returns {{missing: Array<{asset_id?:string, name?:string, kind?:"rates", daily:number, older:number}>,
   *   list: object[], requests: number}}
   */
  function gaps(data, today = Dates.today()) {
    const last = _weekday(Dates.addDays(today, -1), -1);
    let reach = last;
    for(let n = 1; n < SESSIONS; n++) reach = _weekday(Dates.addDays(reach, -1), -1);
    const period = { start: startDay(data, today), last, reach };

    const missing = [];
    const list = _held(data).flatMap(({ metal, symbol, ...asset }) => {
      if(asset.skip) return [asset];
      const gap = (metal ? _metalGap : _seriesGap)(_stored(data, asset.asset_id), period);
      missing.push({ ...asset, daily: gap.daily, older: gap.older });
      const ask = (kind, since) => ({ ...asset, kind, symbol, since });
      const asked = [
        ...(gap.older ? [ask("weekly", gap.olderFrom)] : []),
        ...(gap.daily ? [ask(metal ? "metal" : "daily", _weekday(gap.from))] : []),
      ];
      return asked.length ? asked : [{ ...asset, skip: "complete" }];
    });
    const currencies = _codes(data);
    const wanted = currencies.filter(c => c !== BASE);
    if(wanted.length) {
      const { daily, older, from } = _ratesGap(data, wanted, period);
      missing.push({ kind: "rates", daily, older });
      list.push(daily ? { kind: "rates", currencies, since: from } : { kind: "rates", skip: "complete" });
    }
    return { missing, list, requests: list.filter(q => !q.skip && q.kind !== "rates").length };
  }

  // ---------------------------------------------------------------- what the wallet takes

  /**
   * A row as it is kept, `[day, opening or null, close]`; null for one with a value which
   * cannot be, a day after `latest` among them.
   */
  function _row([day, open, close], metal, latest) {
    // a metal's price is kept in cents
    const price = (v) => !Base.isNumeric(v) ? NaN : metal ? Base.round2(Number(v)) : Number(v);
    const opening = Base.isBlank(open) ? null : price(open);
    const closing = price(close);
    return Dates.isDay(day) && day <= latest && (opening === null || _isPrice(opening)) && _isPrice(closing)
      ? [day, opening, closing] : null;
  }

  /**
   * How far the prices paid in an instrument's XTB transactions lie from the closes of
   * those days or weeks, in %: the middle one, or null with too few of them to tell. A
   * trade is held to the first close on its day or at most six days after it; one
   * without such a close tells nothing.
   */
  function _gap(data, assetId, closes) {
    const days = Object.keys(closes).sort();
    const off = data.transactions.filter(t => t.asset_id === assetId && t.note === "XTB" && t.price >= 0.01).map(t => {
      const paid = t.date.slice(0, 10);
      const day = days.find(d => d >= paid);
      return day && day <= Dates.addDays(paid, CLOSE_DAYS) ? Math.abs(t.price / closes[day] - 1) * 100 : null;
    }).filter(x => x !== null).sort((a, b) => a - b);
    return off.length >= MIN_TRADES ? off[Math.floor(off.length / 2)] : null;
  }

  /**
   * Takes the rows of the answer to a price question: those of the period, by day, each
   * with a day of the calendar no later than tomorrow, a close above 0 and at most
   * 1e12, and an opening which is empty or such a price; any other is left out and
   * counted. The newest close becomes the instrument's price when it is newer than that,
   * and a metal gets the symbol it was asked under. A series too far from the prices
   * paid is another instrument's: nothing of it is kept. Nor is anything for an
   * instrument the wallet no longer has, which `gone` says.
   * @param {object} data
   * @param {object} question  a price question of `questions` or of `gaps`
   * @param {Array<Array<*>>} rows  `[day, opening or nothing, close]`, as the answer gives them
   * @returns {{taken:number, newest:(string|undefined), bad:number, gap:?number, used:boolean, gone?:true}}
   *   `taken` rows of the period, the last of them on `newest`; `gap` to the prices paid in %
   */
  function takePrices(data, question, rows) {
    const asset = data.assets.find(a => a.id === question.asset_id);
    // removed while its answer was on the way
    if(!asset) return { taken: 0, newest: undefined, bad: 0, gap: null, used: false, gone: true };
    const metal = question.kind === "metal";
    // tomorrow too: where the market is, it may be a day later than here
    const latest = Dates.addDays(Dates.today(), 1);
    let bad = 0;
    const good = [];
    for(const raw of rows) {
      // a day before the period is not looked into
      if(Dates.isDay(raw[0]) && raw[0] < question.since) continue;
      const row = _row(raw, metal, latest);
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
   * day, and those of the newest day into `settings.fx`, each as a number. A rate is
   * kept when its day is one of the calendar, its currency one asked about and the value
   * a rate (`Rates.isRate`); any other is left out and counted, and what the history held
   * for it stays. A day which brings no rate to keep is not touched, nor counted in
   * `days`.
   * @param {object} data
   * @param {object} question  a rates question of `questions` or of `gaps`
   * @param {Object<string, Object<string, *>>} rates  day → currency → units per 1 EUR
   * @returns {{days:number, newest:(string|undefined), bad:number}}
   */
  function takeRates(data, question, rates) {
    let bad = 0;
    const days = [];
    for(const [day, of] of Object.entries(rates)) {
      const all = _isMap(of) ? Object.entries(of) : null;
      if(!Dates.isDay(day) || !all) { bad += all?.length || 1; continue; }
      const good = all.filter(([currency, rate]) => question.currencies.includes(currency) && Rates.isRate(rate))
        .map(([currency, rate]) => [currency, Number(rate)]);
      bad += all.length - good.length;
      if(!good.length) continue;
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

  /**
   * Takes the answers of a run, in their order, and ends it: the history rebuilt from
   * the earliest first day among the questions which brought something, and today's
   * snapshot. When none brought anything, the wallet is not touched.
   * @param {object} data
   * @param {Array<{question:object, rows?:Array, rates?:object}>} answers
   * @returns {{results: object[], changed: boolean}}  what `takePrices` or `takeRates`
   *   gives for each answer, and whether the wallet is another than it was
   */
  function takeAll(data, answers) {
    const taken = (into) => answers.map(({ question, rows, rates }) =>
      rows ? takePrices(into, question, rows) : takeRates(into, question, rates));
    const before = JSON.stringify(data);
    // tried on a copy first, so that a wallet which would get nothing stays as it is
    const tried = taken(JSON.parse(before));
    const brought = (result) => result.days > 0 || (result.used && result.taken > 0);
    const first = answers.filter((answer, i) => brought(tried[i])).map(a => a.question.since).sort()[0];
    if(first === undefined) return { results: tried, changed: false };
    const results = taken(data);
    finish(data, first);
    return { results, changed: JSON.stringify(data) !== before };
  }

  return { isSymbol, startDay, questions, gaps, takePrices, takeRates, takeAll, finish };
})();
