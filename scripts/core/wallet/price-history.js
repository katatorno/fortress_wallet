// scripts/core/wallet/price-history.js
//
// Prices and exchange rates from outside, taken into the wallet: which held instruments
// are asked about and under what symbol, the questions of a period, what the wallet
// lacks and the questions which would bring it, with about how long asking them takes,
// the rows and rates of an answer, each checked before it is kept, a series held to the
// prices paid, what the wallet remembers as asked and answered, and the history rebuilt
// at the end. It asks nothing itself: the answers are handed to it (see
// scripts/core/online.js).

const PriceHistory = (() => {
  // the markets of the United States: a ticker written with one of them has the ticker alone for its symbol
  const US_MARKETS = ["NYSE", "NASDAQ", "NYSEARCA", "AMEX", "BATS"];
  // the endings a broker writes after a ticker and the ending the price service has instead (none for the United States)
  const ENDINGS = { US: "", DE: ".DEX", PT: ".LIS" };
  const MAX_GAP_PCT = 8;  // a series further from the prices paid is another instrument's
  const MIN_TRADES = 3;   // fewer prove nothing: shares brought over from a broker carry an old cost
  const CLOSE_DAYS = 6;   // a close longer than this after a trade says nothing of the price paid
  const MAX_PRICE = 1e12; // a larger number is no price
  const SESSIONS = 100;   // how many sessions back the daily series reaches
  const WEEKDAYS = [1, 2, 3, 4, 5]; // Monday to Friday: the app knows no holidays
  // the calendar's first day, a Saturday, and its first Monday: weekdays and weeks are numbered from there
  const FIRST_DAY = "0000-01-01", FIRST_MONDAY = "0000-01-03";
  const BASE = "EUR";     // rates are units per euro: no answer holds one of the euro itself
  // the free key allows only a few requests a minute: the wait between two to the price service
  const PAUSE_SECONDS = 13;
  const ANSWER_SECONDS = 1; // about what a question takes to be answered, for the time of a run

  /** Whether a value may be sent as a symbol: 1 to 20 letters, digits, dots and dashes. */
  const isSymbol = (v) => typeof v === "string" && /^[A-Za-z0-9.-]{1,20}$/.test(v);

  /**
   * The symbol the price service knows a ticker by, for a ticker typed by hand; an empty text where that is not sure (a wrong
   * symbol is a question the service refuses, so none is better). The ticker is trimmed and the symbol is in capitals: a ticker
   * the import's table lists (`Xtb.symbolOf`) has the symbol of the table; otherwise `NKE`, a ticker with no market and no dot,
   * is its own symbol, `NYSE:NKE` (a market of the United States before it: `NYSE`, `NASDAQ`, `NYSEARCA`, `AMEX`, `BATS`) gives
   * `NKE`, and a broker's `NKE.US`, `WEBN.DE` and `GALP.PT` give `NKE`, `WEBN.DEX` and `GALP.LIS`. Anything else gives an
   * empty text: another market (`SWX:WEBG`), another ending, more than one colon, a text with a space or a sign a symbol lacks,
   * something which is no text. The result is empty or passes `isSymbol`.
   * @param {*} ticker
   * @returns {string}
   */
  function symbolFor(ticker) {
    if(typeof ticker !== "string") return "";
    const known = Xtb.symbolOf(ticker.trim().toUpperCase());
    if(known) return known;
    // judged as typed (a letter which has capitals of its own, such as ß, is no letter of a symbol), given in capitals
    const plain = (x) => /^[A-Za-z0-9-]+$/.test(x) && isSymbol(x);
    const parts = ticker.split(":").map(p => p.trim());
    if(parts.length > 2) return "";
    const code = parts[parts.length - 1];
    const symbol = (() => {
      if(parts.length === 2) return US_MARKETS.includes(parts[0].toUpperCase()) && plain(code) ? code : "";
      if(plain(code)) return code;
      const dot = code.lastIndexOf(".");
      const base = code.slice(0, dot), ending = code.slice(dot + 1).toUpperCase();
      return dot < 1 || !plain(base) || !Object.hasOwn(ENDINGS, ending) ? "" : base + ENDINGS[ending];
    })();
    return isSymbol(symbol) ? symbol.toUpperCase() : "";
  }

  /**
   * The series an instrument's prices are asked from: that of a metal, by the name the
   * service knows its ticker's metal by (`Categories.metal`), else that of its symbol when
   * it may be sent; null with neither. A metal and a symbol of the same name are two series.
   * @returns {?{symbol:string, metal:boolean}}
   */
  function series(asset) {
    const metal = asset.category === "metals" ? Categories.metal(asset.ticker) : undefined;
    if(metal) return { symbol: metal.service, metal: true };
    return isSymbol(asset.price_symbol) ? { symbol: asset.price_symbol, metal: false } : null;
  }

  const _isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const _isPrice = (v) => Number.isFinite(v) && v > 0 && v <= MAX_PRICE;
  /** The wallet's currencies which have a code. */
  const _codes = (data) => Object.keys(data.settings.fx).filter(Rates.isCode);

  /**
   * The first day of a download which names none: the earliest of the first transaction and the day an
   * opening quantity above 0 was bought (`bought`); a year back from `today` when there is neither.
   */
  function startDay(data, today = Dates.today()) {
    const bought = data.assets.filter(a => Number(a.opening_quantity || 0) > 0 && Dates.isDate(a.bought)).map(a => a.bought);
    return Dates.parse([...data.transactions.map(t => t.date), ...bought].sort()[0]) ?? Dates.addMonths(today, -12);
  }

  /** Every instrument held, in the file's order: the symbol it is asked about under, or why it is not. */
  const _held = (data) => Valuation.positions(data).filter(p => p.quantity > 0).map(p => {
    const asset = { asset_id: p.id, name: p.name };
    const asked = series(p);
    return asked ? { ...asset, ...asked } : { ...asset, skip: p.price_symbol ? "symbol" : "none" };
  });

  /**
   * The instruments of `held` (each with an `asset_id`) with those of the category `first` ahead of the others, each part
   * in the order it had; with none, or with a category no instrument held is of, as they were.
   */
  function _lead(data, first, held) {
    if(first === null) return held;
    const own = new Set(data.assets.filter(a => a.category === first).map(a => a.id));
    return [...held.filter(x => own.has(x.asset_id)), ...held.filter(x => !own.has(x.asset_id))];
  }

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

  // A series is counted in units, each with a number, so that those of a long period are
  // counted at once: the weekly series in weeks, Monday to Sunday, the others in
  // weekdays. A day's weekday number is the count of the weekdays up to it, so a day of
  // a weekend has the Friday's; five of them make a week.
  const _weekdayNumber = (day) => Dates.countDays(FIRST_DAY, day, WEEKDAYS);
  /** The number of the week a day lies in. */
  const _week = (day) => Math.ceil(_weekdayNumber(day) / 5);
  /** The number of the last week whose Friday is the day given or lies before it. */
  const _weeksOver = (day) => Math.floor(_weekdayNumber(day) / 5);
  /** The first day of a unit: a week's Monday, or the weekday itself. */
  const _unitDay = (kind, n) => Dates.addDays(FIRST_MONDAY,
    kind === "weekly" ? 7 * (n - 1) : 7 * Math.floor((n - 1) / 5) + (n - 1) % 5);

  /** The numbers of the first and the last weekday from `from` to `to`; with none the first is above the last. */
  function _weekdays(from, to) {
    const last = _weekdayNumber(to);
    return [last - Dates.countDays(from, to, WEEKDAYS) + 1, last];
  }

  /** An instrument's stored days, each with whether its price has an opening. */
  const _stored = (data, assetId) => Object.entries(Object.hasOwn(data.prices, assetId) ? data.prices[assetId] : {})
    .map(([day, [open]]) => ({ day: day.slice(0, 10), opened: !Base.isBlank(open) }));

  /** The days of the stored rates, each with the currencies which have one; a day written with a time is that day. */
  function _storedRates(data) {
    const days = new Map();
    for(const [key, rates] of Object.entries(data.fx_history)) {
      const day = key.slice(0, 10);
      days.set(day, [...(days.get(day) || []), ...Object.keys(rates)]);
    }
    return [...days];
  }

  /**
   * What the wallet holds of a series: `days`, those on which it has something stored (a
   * price, for the daily series one with an opening; of the rates, any rate), and
   * `units`, the numbers of the units which are stored. A week is stored with a price on
   * any of its days; a weekday with a price (of the daily series one with an opening), of
   * the rates with a rate for each of the `currencies`. `priced` are the weekdays of the
   * daily series with any price: their close is there.
   */
  function _holds(data, kind, { asset_id, currencies }) {
    // a day of a weekend is no weekday, though it has the number of one
    const units = (days) => new Set(kind === "weekly" ? days.map(_week) : days.filter(_isWeekday).map(_weekdayNumber));
    if(kind === "rates") {
      const stored = _storedRates(data);
      const full = stored.filter(([, there]) => currencies.every(c => there.includes(c)));
      return { days: stored.filter(([, there]) => there.length).map(([day]) => day), units: units(full.map(([day]) => day)) };
    }
    const stored = _stored(data, asset_id);
    const days = stored.filter(p => kind !== "daily" || p.opened).map(p => p.day);
    const held = units(days);
    const closed = kind === "daily" ? units(stored.filter(p => !p.opened).map(p => p.day)) : null;
    return { days, units: held, priced: closed && new Set([...held, ...closed]) };
  }

  /**
   * The period a series has been asked about and answered for, `[from, to]`, as the
   * wallet remembers it; undefined with none. That of the rates counts only when it was
   * asked for every one of the `currencies`.
   */
  function _remembered(data, kind, { asset_id, currencies }) {
    if(kind !== "rates") return data.assets.find(a => a.id === asset_id)?.price_asked?.[kind];
    const had = data.fx_asked;
    return had && currencies.every(c => had.currencies.includes(c)) ? [had.from, had.to] : undefined;
  }

  /**
   * The numbers of the first and the last unit lying in a remembered period: a weekday
   * from its first day to its last; a week when its weekdays from `start` on lie there,
   * so the period begins no later than the later of the week's Monday and `start`, and
   * ends no earlier than its Friday.
   */
  function _covered(kind, [from, to], start) {
    if(kind !== "weekly") return _weekdays(from, to);
    return [from > start ? _week(Dates.addDays(from, -1)) + 1 : 0, _weeksOver(to)];
  }

  /**
   * The units numbered `first` to `last` which are neither among the stored `units` nor
   * among those from `covered[0]` to `covered[1]`: how many, and the number of the first.
   */
  function _lacking([first, last], units, [from, to] = [1, 0]) {
    const asked = (n) => n >= from && n <= to;
    const length = (a, b) => Math.max(b - a + 1, 0);
    const count = length(first, last) - length(Math.max(first, from), Math.min(last, to))
      - [...units].filter(n => n >= first && n <= last && !asked(n)).length;
    if(!count) return { count };
    let n = first;
    while(units.has(n) || asked(n)) n = asked(n) ? to + 1 : n + 1;
    return { count, first: n };
  }

  /**
   * What a series lacks of its period, whose units are `units` and whose first day is
   * `start`: `entries`, the units neither stored nor remembered (of the daily series two
   * a day, the opening and the close, but one where the close is stored), and `since`,
   * the day after the last one before the first unit lacking on which the series has
   * something stored, no day before `start`; null with nothing lacking. A session the
   * service did not have when asked lies after that day, so it is asked for again.
   */
  function _missingOf(data, kind, ids, { start, units }) {
    const holds = _holds(data, kind, ids);
    const had = _remembered(data, kind, ids);
    const covered = had && _covered(kind, had, start);
    const { count, first } = _lacking(units, holds.units, covered);
    if(!count) return { entries: 0, since: null };
    const before = _unitDay(kind, first);
    return {
      entries: kind === "daily" ? count + _lacking(units, holds.priced, covered).count : count,
      since: _after(_newest(holds.days.filter(day => day < before)), start),
    };
  }

  /** The currencies of a list a rate is waited for: those with a code, the euro apart. */
  const _wanted = (currencies) => currencies.filter(c => Rates.isCode(c) && c !== BASE);

  /**
   * What the wallet lacks of prices and rates as of `today`, and the questions which
   * would bring it. The last session is the last weekday before `today`; the daily
   * series reaches the 100 weekdays which end with it; the period begins on `startDay`.
   * Changes nothing.
   *
   * A series lacks the units of its period which are neither stored nor remembered as
   * asked about and answered (`price_asked` of an instrument, `fx_asked`). A stored day
   * written with a time counts as that day.
   * - the weekly series of an instrument asked by its symbol: the weeks, Monday to
   *   Sunday, whose Friday lies from the period's first day to before the daily series'
   *   reach; one is stored with a price on any of its days;
   * - its daily series: the weekdays from the later of the first day and that reach to
   *   the last session; one is stored with a price which has an opening;
   * - a metal's: the weekdays of the period; one is stored with a price;
   * - the rates: the weekdays of the period; one is stored with a rate of every
   *   currency asked about, those with a code but the euro.
   * A weekday is remembered when it lies in the series' remembered period, a week when
   * its weekdays from the first day on do (`_covered`); that of the rates counts only
   * when it was asked for every currency asked about now.
   *
   * A series lacking a unit is asked from the day after the last one before the first
   * unit lacking on which it has something stored, and no day before the first of its
   * period; with none, from that first day (`_missingOf`). The daily and the metal question,
   * and `dailyFrom` of the rates, take the first weekday from there.
   *
   * `missing` has an entry for each instrument held which can be asked about, in the
   * file's order, then one for the rates when a currency other than the euro has a
   * code:
   * - `symbol`: what the instrument is asked about as (not for the rates);
   * - `daily`: of an instrument asked by its symbol, the openings and closes lacking in
   *   its daily series; of a metal and of the rates, the weekdays lacking;
   * - `dailyFrom`: the first weekday its daily, metal or rates question asks about;
   *   null with nothing of it lacking;
   * - `older`: the weeks lacking of the weekly series; 0 for a metal and for the rates;
   * - `olderFrom`: the day its weekly question asks from; null with none lacking;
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
   *
   * With a category in `first` the instruments of that category stand ahead of the others, in `list` (their questions) and
   * in `missing` (their entries), each part in the order it had: a download goes through the list in order, and the price
   * service answers a limited number of questions a day, so what stands first is asked first. The rates stay last, and
   * nothing else of the result changes. With none, or with a category no instrument held is of, the result is the same.
   * @param {object} data
   * @param {string} [today]  "YYYY-MM-DD"
   * @param {?string} [first]  the id of the category whose instruments are asked first
   * @returns {{missing: Array<{asset_id?:string, name?:string, symbol?:string, kind?:"rates", daily:number,
   *   dailyFrom:?string, older:number, olderFrom:?string, requests?:number}>, list: object[], entries: number,
   *   requests: number, seconds: number}}
   */
  function gaps(data, today = Dates.today(), first = null) {
    const last = _weekday(Dates.addDays(today, -1), -1);
    let reach = last;
    for(let n = 1; n < SESSIONS; n++) reach = _weekday(Dates.addDays(reach, -1), -1);
    const start = startDay(data, today);
    const recent = start > reach ? start : reach;
    const sessions = { start, units: _weekdays(start, last) };
    // of each kind of series: its period's first day, and the numbers of its first and last unit
    const periods = {
      // two days after the first day and five before the reach lie in the first and the last week with a Friday between
      weekly: { start, units: [_week(Dates.addDays(start, 2)), _week(Dates.addDays(reach, -5))] },
      daily: { start: recent, units: _weekdays(recent, last) },
      metal: sessions,
      rates: sessions,
    };
    const gap = (kind, ids) => _missingOf(data, kind, ids, periods[kind]);
    /** The days lacking of a series counted in weekdays, and the first weekday asked about. */
    const daysOf = ({ entries, since }) => ({ daily: entries, dailyFrom: entries ? _weekday(since) : null });

    const missing = [];
    const list = _lead(data, first, _held(data)).flatMap(({ metal, symbol, ...asset }) => {
      if(asset.skip) return [asset];
      const days = daysOf(gap(metal ? "metal" : "daily", asset));
      const weeks = metal ? { entries: 0, since: null } : gap("weekly", asset);
      const ask = (kind, since) => ({ ...asset, kind, symbol, since, until: last });
      const asked = [
        ...(weeks.entries ? [ask("weekly", weeks.since)] : []),
        ...(days.daily ? [ask(metal ? "metal" : "daily", days.dailyFrom)] : []),
      ];
      missing.push({ ...asset, symbol, ...days, older: weeks.entries, olderFrom: weeks.since, requests: asked.length });
      return asked.length ? asked : [{ ...asset, skip: "complete" }];
    });
    const currencies = _codes(data);
    const wanted = _wanted(currencies);
    if(wanted.length) {
      const rates = gap("rates", { currencies: wanted });
      missing.push({ kind: "rates", ...daysOf(rates), older: 0, olderFrom: null });
      list.push(rates.entries ? { kind: "rates", currencies, since: rates.since, until: last }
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

  /** A number rounded to the millionth, a half away from 0: what a price divided by the units of its quotation is kept as. */
  const _millionth = (x) => Math.round((x + Math.sign(x) * 1e-12) * 1e6) / 1e6;

  /**
   * A row as it is kept, `[day, opening or null, close]`; null for one with a value which
   * cannot be, a day after `latest` among them. A metal's price is first kept in cents. Then every price is divided by
   * the `units` of the instrument's quotation (`quote_units`: 31.1034768 for gold held in grams, where the
   * service gives the price of an ounce) and rounded to the millionth; with 1 it is not touched. This is the one place which
   * knows the quotation is of other units than the instrument's.
   */
  function _row([day, open, close], metal, latest, units = 1) {
    const price = (v) => {
      if(!Base.isNumeric(v)) return NaN;
      const kept = metal ? Base.round2(Number(v)) : Number(v);
      return units === 1 ? kept : _millionth(kept / units);
    };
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
    const off = data.transactions.filter(t => t.asset_id === assetId && t.note === Xtb.NOTE && t.price >= 0.01).map(t => {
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
   * instrument's price when the instrument has none (a price not above 0, whatever day it
   * carries: one added today with no price takes it) or when the close is newer than the day
   * its price was set, so that a price above 0 typed as late as the close stays; and a metal
   * gets the symbol it was asked under. Every price of the answer is divided by the instrument's `quote_units`
   * on its way in, and only there (`_row`): what is stored is in the units the instrument is held in. A series too far from the prices paid is another instrument's: nothing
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
    const units = asset.quote_units ?? 1;
    let bad = 0;
    const good = [];
    const closes = {}; // of every sound row, what the prices paid are held to
    for(const raw of rows) {
      const day = Dates.isDay(raw[0]) ? raw[0] : null;
      if(day && question.until && day > question.until) continue;
      const row = _row(raw, metal, latest, units);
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
      if(last && (!(asset.price > 0) || !asset.price_updated || last[0] > asset.price_updated)) {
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
    const absent = _wanted(question.currencies).filter(c => !days.some(([, taken]) => Object.hasOwn(taken, c)));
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

  // ---------------------------------------------------------------- what was asked and answered

  /**
   * Whether the wallet remembers an answered question, by what was taken of it
   * (`result`): a rates question when a rate was taken; a price question when the series
   * is the instrument's own and used, and the answer has a sound row of a day no later
   * than the question's `until`, one before its `since` too, a row as the wallet takes it
   * (an instrument's `quote_units` too). Only a question with both days, in order, has a
   * period to remember.
   */
  function _tells(data, { question: { kind, since, until, asset_id }, rows }, result) {
    if(!Dates.isDay(since) || !Dates.isDay(until) || since > until) return false;
    if(!rows) return result.days > 0;
    const latest = _latest();
    const units = data.assets.find(a => a.id === asset_id)?.quote_units ?? 1;
    return result.used && rows.some(raw => {
      const row = _row(raw, kind === "metal", latest, units);
      return row !== null && row[0] <= until;
    });
  }

  /**
   * The period a series is remembered as asked about once a question about it is
   * answered: the one answered, `since` to `until` as `_remember` gives them, made one
   * with the period remembered before (`had`) when the question passed nothing over, as
   * the wallet was before the answers (`was`):
   * - it reaches that period: `until` is not before its first day;
   * - every unit strictly between that period and `since` is stored (a week lies there
   *   when its Friday does);
   * - but for the weekly series, no weekday of that period before `since` lies after
   *   the last day of it on which the series has something stored; with no such day,
   *   none of its weekdays lies before `since`.
   * Else the one answered replaces it. So no day stays remembered which was never
   * asked about, nor a session which had not come and is passed over now.
   */
  function _joined(was, ids, { kind, since, until }, had) {
    const own = [since, until];
    if(!had) return own;
    const [from, to] = had;
    if(until < from) return own;
    const holds = _holds(was, kind, ids);
    if(since > to) {
      const before = Dates.addDays(since, -1);
      const between = kind === "weekly" ? [_weeksOver(to) + 1, _weeksOver(before)] : _weekdays(Dates.addDays(to, 1), before);
      if(_lacking(between, holds.units).count) return own;
    }
    if(kind !== "weekly" && since > from) {
      const stored = _newest(holds.days.filter(day => day >= from && day <= to));
      const passed = since > to ? to : Dates.addDays(since, -1); // the last day of the period before `since`
      if(Dates.countDays(stored === undefined ? from : Dates.addDays(stored, 1), passed, WEEKDAYS)) return own;
    }
    return [since < from ? since : from, until > to ? until : to];
  }

  /**
   * Writes into `data` that a question was answered (`_joined`, told by the wallet as it
   * was): an instrument's into its `price_asked` under the question's kind, the rates'
   * into `fx_asked`, with the currencies it asked about. A rates answer has every day
   * from the first asked on, today's too once it is out, so the period answered ends on
   * the `newest` day a rate was taken from, when that is after the question's `until`.
   */
  function _remember(data, was, question, newest) {
    const { kind, asset_id } = question;
    const currencies = kind === "rates" ? _wanted(question.currencies) : undefined;
    const ids = { asset_id, currencies };
    // no price of a day after `until` is taken, so only the rates' can be later
    const answered = newest > question.until ? { ...question, until: newest } : question;
    const [from, to] = _joined(was, ids, answered, _remembered(data, kind, ids));
    if(kind === "rates") data.fx_asked = { from, to, currencies };
    else {
      const asset = data.assets.find(a => a.id === asset_id);
      asset.price_asked = { ...asset.price_asked, [kind]: [from, to] };
    }
  }

  /**
   * Takes the answers of a run, in their order, and ends it: the history rebuilt from
   * the earliest first day among the questions which brought something, and today's
   * snapshot. When a series of an instrument is another instrument's (`takePrices`), no
   * series of that instrument is taken, whatever its place among the answers. Each
   * answered question the wallet can remember (`_tells`) is remembered as asked, up to
   * the last day answered (`_remember`) and joined with what was remembered before
   * (`_joined`); that changes the wallet too, when nothing of the period came, and then
   * no history is rebuilt. When none brought anything and none is to be remembered, the
   * wallet is not touched.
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
    const outcomes = answers.map((answer, i) => held[i] || tried[i]);
    const brought = (result) => result.days > 0 || (result.used && result.taken > 0);
    const first = answers.filter((answer, i) => brought(outcomes[i])).map(a => a.question.since).sort()[0];
    const told = answers.flatMap((answer, i) => _tells(data, answer, outcomes[i]) ? [i] : []);
    if(first === undefined && !told.length) return { results: outcomes, changed: false };
    const results = answers.map((answer, i) => held[i] || take(data, answer));
    if(first !== undefined) finish(data, first);
    // what is remembered is judged by the wallet as it was before the answers
    const was = JSON.parse(before);
    for(const i of told) _remember(data, was, answers[i].question, outcomes[i].newest);
    return { results, changed: JSON.stringify(data) !== before };
  }

  return { PAUSE_SECONDS, isSymbol, symbolFor, series, startDay, questions, gaps, takePrices, takeRates, takeAll, finish };
})();
