// scripts/core/wallet/price-history.js
//
// Prices and exchange rates from outside, taken into the wallet: which held instruments
// are asked about and under what symbol, the questions of a period, what the wallet
// lacks and the questions which would bring it, with about how long asking them takes,
// the rows and rates of an answer, each checked before it is kept, a series held to the
// prices paid, and the history rebuilt at the end. It asks nothing itself: the answers
// are handed to it (see scripts/core/online.js).

const PriceHistory = (() => {
  // the metals the price service knows, by the instrument's ticker
  const METALS = { XAU: "GOLD", XAG: "SILVER" };
  const MAX_GAP_PCT = 8;  // a series further from the prices paid is another instrument's
  const MIN_TRADES = 3;   // fewer prove nothing: shares brought over from a broker carry an old cost
  const CLOSE_DAYS = 6;   // a close longer than this after a trade says nothing of the price paid
  const MAX_PRICE = 1e12; // a larger number is no price
  const SESSIONS = 100;   // how many sessions back the daily series reaches
  const WEEKDAYS = [1, 2, 3, 4, 5]; // Monday to Friday: the app knows no holidays
  const MONDAY = 1;
  const FIRST_DAY = "0000-01-01"; // the calendar's, from which the weeks are counted
  const BASE = "EUR";     // rates are units per euro: no answer holds one of the euro itself
  // the free key allows only a few requests a minute: the wait between two to the price service
  const PAUSE_SECONDS = 13;
  const ANSWER_SECONDS = 1; // about what a question takes to be answered, for the time of a run

  /** Whether a value may be sent as a symbol: 1 to 20 letters, digits, dots and dashes. */
  const isSymbol = (v) => typeof v === "string" && /^[A-Za-z0-9.-]{1,20}$/.test(v);

  /**
   * The series an instrument's prices are asked from: that of a metal, by the name the
   * service knows its ticker's metal by, else that of its symbol when it may be sent;
   * null with neither. A metal and a symbol of the same name are two series.
   * @returns {?{symbol:string, metal:boolean}}
   */
  function series(asset) {
    if(asset.category === "metals" && Object.hasOwn(METALS, asset.ticker)) {
      return { symbol: METALS[asset.ticker], metal: true };
    }
    return isSymbol(asset.price_symbol) ? { symbol: asset.price_symbol, metal: false } : null;
  }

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
    const asked = series(p);
    return asked ? { ...asset, ...asked } : { ...asset, skip: p.price_symbol ? "symbol" : "none" };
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

  /** The week a day lies in, Monday to Sunday, as a number: the Mondays of the calendar up to the day. */
  const _week = (day) => Dates.countDays(FIRST_DAY, day, [MONDAY]);

  /**
   * The history an instrument lacks from before the daily series' reach, told by what is
   * stored, with an opening or without. Of the weeks whose Friday lies from the period's
   * first day to before that reach, one lacks when no day of it, Monday to Sunday, has a
   * stored price; but a single such week between two which have one is a week without a
   * session. `olderFrom` is the day after the last one stored before the first week
   * lacking, and no day before the period's first.
   */
  function _olderGap(stored, { start, reach }) {
    // two days after the first day and five before the reach lie in the first and the last of those weeks
    const first = _week(Dates.addDays(start, 2)), last = _week(Dates.addDays(reach, -5));
    const priced = new Set(stored.map(p => _week(p.day)));
    const lacking = [];
    for(let week = first; week <= last; week++) {
      if(!priced.has(week) && !(priced.has(week - 1) && priced.has(week + 1))) lacking.push(week);
    }
    const before = stored.map(p => p.day).filter(day => _week(day) < lacking[0]);
    return { older: lacking.length, olderFrom: _after(_newest(before), start) };
  }

  /**
   * What an instrument asked about by its symbol lacks. Only the daily series brings
   * openings, so the last day stored with one says how far it has been had: of the
   * weekdays after it, each one that series reaches lacks an opening and a close. The
   * history before its reach is counted by the week (`_olderGap`).
   */
  function _seriesGap(stored, period) {
    const { start, last, reach } = period;
    const had = _newest(stored.filter(p => p.opened).map(p => p.day));
    const from = _after(had, start > reach ? start : reach);
    const weekdays = Dates.countDays(from, last, WEEKDAYS);
    // a day stored without an opening lacks the opening alone
    const closed = !weekdays ? 0
      : new Set(stored.map(p => p.day).filter(day => day >= from && day <= last && _isWeekday(day))).size;
    return { daily: 2 * weekdays - closed, ..._olderGap(stored, period), from };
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
   * - `symbol`: what the instrument is asked about as (not for the rates);
   * - `daily`: of an instrument asked by its symbol, the openings and closes lacking in
   *   the daily series' reach; of a metal and of the rates, the weekdays lacking;
   * - `dailyFrom`: the first weekday those are of; null with none;
   * - `older`: the weeks lacking before that reach (`_olderGap`): those, of the weeks
   *   with a Friday in the period before it, without a stored price on any day, a single
   *   one between two with a price apart; 0 for a metal and for the rates;
   * - `olderFrom`: the day its weekly question asks from: the one after the last stored
   *   before the first week lacking, no day before the period's first; null with none;
   * - `requests`: its questions of the price service (not for the rates).
   *
   * `list` is a list like that of `questions`, each question with a first day of its
   * own, `since`, and with the last session, `until`: of an answer to it no price of a
   * later day is taken (`takePrices`). An instrument's weekly question comes before its
   * daily one, the rates last. Who lacks nothing is listed with `skip: "complete"`, so
   * with nothing lacking every entry has a `skip`.
   *
   * `entries` is the sum of every `daily` and `older`; `requests` counts the questions
   * of the price service; `seconds` is about how long a run over the list takes: the
   * pauses between those, and a second a question.
   * @param {object} data
   * @param {string} [today]  "YYYY-MM-DD"
   * @returns {{missing: Array<{asset_id?:string, name?:string, symbol?:string, kind?:"rates", daily:number,
   *   dailyFrom:?string, older:number, olderFrom:?string, requests?:number}>, list: object[], entries: number,
   *   requests: number, seconds: number}}
   */
  function gaps(data, today = Dates.today()) {
    const last = _weekday(Dates.addDays(today, -1), -1);
    let reach = last;
    for(let n = 1; n < SESSIONS; n++) reach = _weekday(Dates.addDays(reach, -1), -1);
    const period = { start: startDay(data, today), last, reach };
    /** What a gap lacks, with the first day of each part which lacks something. */
    const lacking = ({ daily, older, from, olderFrom }) => ({
      daily, dailyFrom: daily ? _weekday(from) : null, older, olderFrom: older ? olderFrom : null,
    });

    const missing = [];
    const list = _held(data).flatMap(({ metal, symbol, ...asset }) => {
      if(asset.skip) return [asset];
      const gap = lacking((metal ? _metalGap : _seriesGap)(_stored(data, asset.asset_id), period));
      const ask = (kind, since) => ({ ...asset, kind, symbol, since, until: last });
      const asked = [
        ...(gap.older ? [ask("weekly", gap.olderFrom)] : []),
        ...(gap.daily ? [ask(metal ? "metal" : "daily", gap.dailyFrom)] : []),
      ];
      missing.push({ ...asset, symbol, ...gap, requests: asked.length });
      return asked.length ? asked : [{ ...asset, skip: "complete" }];
    });
    const currencies = _codes(data);
    const wanted = currencies.filter(c => c !== BASE);
    if(wanted.length) {
      const gap = _ratesGap(data, wanted, period);
      missing.push({ kind: "rates", ...lacking(gap) });
      list.push(gap.daily ? { kind: "rates", currencies, since: gap.from, until: last }
        : { kind: "rates", skip: "complete" });
    }
    const asked = list.filter(q => !q.skip);
    const requests = asked.filter(q => q.kind !== "rates").length;
    return {
      missing, list, requests,
      entries: missing.reduce((n, m) => n + m.daily + m.older, 0),
      seconds: Math.max(requests - 1, 0) * PAUSE_SECONDS + asked.length * ANSWER_SECONDS,
    };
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

  /** The newest day a price or a rate may be of: tomorrow, as where the market is it may be a day later. */
  const _latest = () => Dates.addDays(Dates.today(), 1);

  /**
   * Takes the rows of the answer to a price question: those of the period, by day, each
   * with a day of the calendar no later than tomorrow, a close above 0 and at most
   * 1e12, and an opening which is empty or such a price; any other is left out and
   * counted. A row of a day after the question's `until`, a session not closed yet, is
   * neither taken nor counted, nor looked into. The newest close becomes the
   * instrument's price when it is newer than that, and a metal gets the symbol it was
   * asked under. A series too far from the prices paid is another instrument's: nothing
   * of it is kept; it is held to them with every sound row of the answer, those before
   * the period too, which are taken and counted nowhere else. Nothing is kept either
   * for an instrument the wallet no longer has, which `gone` says.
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
    const latest = _latest();
    let bad = 0;
    const good = [];
    const closes = {}; // of every sound row, what the prices paid are held to
    for(const raw of rows) {
      const day = Dates.isDay(raw[0]) ? raw[0] : null;
      if(day && question.until && day > question.until) continue;
      const row = _row(raw, metal, latest);
      if(row) closes[row[0]] = row[2];
      if(day && day < question.since) continue;
      if(row) good.push(row); else bad++;
    }
    good.sort(([a], [b]) => a.localeCompare(b));
    if(metal) asset.price_symbol = question.symbol;
    const gap = metal ? null : _gap(data, asset.id, closes);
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
   * kept when its day is one of the calendar no later than tomorrow, its currency one
   * asked about and the value one to take (`Rates.isQuote`); any other is left out and
   * counted, and what the history held for it stays. A day which brings no rate to keep
   * is not touched, nor counted in `days`.
   * @param {object} data
   * @param {object} question  a rates question of `questions` or of `gaps`
   * @param {Object<string, Object<string, *>>} rates  day → currency → units per 1 EUR
   * @returns {{days:number, newest:(string|undefined), bad:number, absent:string[]}}
   *   `absent`: the currencies asked about, the euro apart, of which no day brought a rate kept
   */
  function takeRates(data, question, rates) {
    const latest = _latest();
    let bad = 0;
    const days = [];
    for(const [day, of] of Object.entries(rates)) {
      const all = _isMap(of) ? Object.entries(of) : null;
      if(!Dates.isDay(day) || day > latest || !all) { bad += all?.length || 1; continue; }
      const good = all.filter(([currency, rate]) => question.currencies.includes(currency) && Rates.isQuote(rate))
        .map(([currency, rate]) => [currency, Number(rate)]);
      bad += all.length - good.length;
      if(!good.length) continue;
      const taken = Object.fromEntries(good);
      const had = data.fx_history[day] || {};
      const stays = all.filter(([c]) => !Object.hasOwn(taken, c) && Object.hasOwn(had, c)).map(([c]) => [c, had[c]]);
      data.fx_history[day] = { ...taken, ...Object.fromEntries(stays) };
      days.push([day, taken]);
    }
    const [newest, last] = days.sort(([a], [b]) => a.localeCompare(b)).at(-1) || [];
    Object.assign(data.settings.fx, last);
    const absent = question.currencies.filter(c => Rates.isCode(c) && c !== BASE
      && !days.some(([, taken]) => Object.hasOwn(taken, c)));
    return { days: days.length, newest, bad, absent };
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
   * snapshot. When a series of an instrument is another instrument's (`takePrices`), no
   * series of that instrument is taken, whatever its place among the answers. When none
   * brought anything, the wallet is not touched.
   * @param {object} data
   * @param {Array<{question:object, rows?:Array, rates?:object}>} answers
   * @returns {{results: object[], changed: boolean}}  what `takePrices` or `takeRates`
   *   gives for each answer, and whether the wallet is another than it was; a series not
   *   taken for another's sake has `used: false` and `withheld: {kind, gap}`, those of
   *   the instrument's first series which is not its own
   */
  function takeAll(data, answers) {
    const take = (into, { question, rows, rates }) =>
      rows ? takePrices(into, question, rows) : takeRates(into, question, rates);
    const before = JSON.stringify(data);
    // tried on a copy first: which series are foreign, and whether anything would come
    const copy = JSON.parse(before);
    const tried = answers.map(answer => take(copy, answer));
    const foreign = new Map(); // by instrument
    answers.forEach(({ question: { asset_id, kind } }, i) => {
      const { used, gone, gap } = tried[i];
      if(used === false && !gone && !foreign.has(asset_id)) foreign.set(asset_id, { kind, gap });
    });
    const held = answers.map(({ question }, i) => tried[i].used && foreign.has(question.asset_id)
      ? { ...tried[i], used: false, withheld: foreign.get(question.asset_id) } : null);
    const brought = (result) => result.days > 0 || (result.used && result.taken > 0);
    const first = answers.filter((answer, i) => brought(held[i] || tried[i])).map(a => a.question.since).sort()[0];
    if(first === undefined) return { results: answers.map((answer, i) => held[i] || tried[i]), changed: false };
    const results = answers.map((answer, i) => held[i] || take(data, answer));
    finish(data, first);
    return { results, changed: JSON.stringify(data) !== before };
  }

  return { PAUSE_SECONDS, isSymbol, series, startDay, questions, gaps, takePrices, takeRates, takeAll, finish };
})();
