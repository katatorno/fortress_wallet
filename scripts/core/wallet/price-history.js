// scripts/core/wallet/price-history.js
//
// Prices and exchange rates from outside, taken into the wallet: which held instruments
// are asked about and under what symbol, what the wallet lacks and the questions which
// would bring it, the rows and rates of an answer, each checked before it is kept, a
// series held to the prices paid, what the wallet remembers as asked and answered, and
// the history rebuilt at the end. It asks nothing itself: the answers are handed to it
// (see scripts/core/online.js).

const PriceHistory = (() => {
  const SYMBOL = /^[A-Z0-9-]{1,15}\.[A-Z0-9]{1,10}$/; // CODE.EXCHANGE, in capitals: what the go-between takes (proxy/prices.mjs)
  const MAX_GAP_PCT = 8;  // a series further from the prices paid is another instrument's
  const MIN_TRADES = 3;   // fewer prove nothing: shares brought over from a broker carry an old cost
  const CLOSE_DAYS = 6;   // a close longer than this after a trade says nothing of the price paid
  const MAX_PRICE = 1e12; // a larger number is no price
  const WEEKDAYS = [1, 2, 3, 4, 5]; // Monday to Friday: the app knows no holidays
  // the calendar's first day, a Saturday, and its first Monday: weekdays are numbered from there
  const FIRST_DAY = "0000-01-01", FIRST_MONDAY = "0000-01-03";
  const BASE = "EUR";     // rates are units per euro: no answer holds one of the euro itself

  /** Whether a value may be sent as a symbol: `CODE.EXCHANGE` in capitals (`NKE.US`, `PKN.WAR`, `XAUUSD.FOREX`). */
  const isSymbol = (v) => typeof v === "string" && SYMBOL.test(v);

  /**
   * The symbol the price service knows a ticker by, for a ticker typed by hand; an empty text where that is not sure (a wrong
   * symbol is a question the service refuses, so none is better). The ticker is trimmed and the symbol is in capitals: a ticker
   * the import's table lists (`Xtb.symbolOf`) has the symbol of the table; otherwise `NKE`, a ticker with no market and no dot,
   * is of the United States (`NKE.US`), a market written before it gives its exchange (`NYSE:NKE` is `NKE.US`, `WSE:PKN` is
   * `PKN.WAR`, `ETR:WEBN` is `WEBN.XETRA`), a broker's ending is turned into the exchange's (`WEBN.DE` is `WEBN.XETRA`, `GALP.PT`
   * is `GALP.LS`) and an exchange's own code stays (`PKN.WAR`), all of them by the table of `Listings`. Anything else gives an empty
   * text: another market (`SWX:WEBG`), another ending, more than one colon, a text with a space or a sign a symbol lacks, something
   * which is no text. The result is empty or passes `isSymbol`.
   * @param {*} ticker
   * @returns {string}
   */
  function symbolFor(ticker) {
    if(typeof ticker !== "string") return "";
    const known = Xtb.symbolOf(ticker.trim().toUpperCase());
    if(known) return known;
    // judged as typed (a letter which has capitals of its own, such as ß, is no letter of a symbol), given in capitals
    const plain = (x) => /^[A-Za-z0-9-]+$/.test(x);
    const parts = ticker.split(":").map(p => p.trim());
    if(parts.length > 2) return "";
    const code = parts[parts.length - 1];
    const dot = code.lastIndexOf(".");
    const [base, exchange] = (() => {
      if(parts.length === 2) return [code, Listings.byMarket(parts[0].toUpperCase())];
      if(!code.includes(".")) return [code, Listings.byCode("US")];
      const ending = code.slice(dot + 1).toUpperCase();
      return [code.slice(0, dot), Listings.byCode(ending) ?? Listings.byBroker(ending)];
    })();
    const symbol = `${base}.${exchange?.code}`.toUpperCase();
    return exchange && plain(base) && isSymbol(symbol) ? symbol : "";
  }

  /**
   * The series an instrument's prices are asked from: that of a metal, by the symbol the
   * service knows its ticker's metal by (`Categories.metal`), else that of its symbol when
   * it may be sent; null with neither. A metal and a symbol of the same name are two series.
   * @returns {?{symbol:string, metal:boolean}}
   */
  function series(asset) {
    const metal = asset.category === "metals" ? Categories.metal(asset.ticker) : undefined;
    if(metal) return { symbol: metal.service, metal: true };
    return isSymbol(asset.price_symbol) ? { symbol: asset.price_symbol, metal: false } : null;
  }

  /**
   * What the close of a day is asked with, of an instrument or a paper not yet one (`category`, `ticker`, `unit`, `price_symbol`): the
   * symbol, whether it is a metal's, and how many of its units the service's price covers, as `Online.closeOn` takes them (the price of a
   * gram is the ounce's over 31.1035). Null for one with no series.
   * @returns {?{symbol:string, metal:boolean, units:number}}
   */
  function closeQuestion(asset) {
    const found = series(asset);
    return found ? { ...found, units: Categories.quoteUnits(asset.category, asset.ticker, asset.unit) } : null;
  }

  const _isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const _isPrice = (v) => Number.isFinite(v) && v > 0 && v <= MAX_PRICE;
  /** Whether a value is a price: a number above 0 and at most 1e12 (a larger one is none). What `Online` takes of a search's and of a close's. */
  const isPrice = _isPrice;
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
   * The entries of `held` (each with `asset.asset_id` and `from`, the first day it lacks, null with none) in the order they are
   * asked: those of the category `first` ahead of the others, and in each part the instruments lacking something first, the one
   * which lacks from the earliest day before the others (so that, with more papers than a day's questions, the last ones are not
   * the ones left out every day), then those which lack nothing or cannot be asked, each in the order it had. With no category, or
   * with one no instrument held is of, all are one part.
   */
  function _order(data, first, held) {
    const own = new Set(first === null ? [] : data.assets.filter(a => a.category === first).map(a => a.id));
    const sorted = (part) => [...part.filter(e => e.from).sort((a, b) => a.from.localeCompare(b.from)), ...part.filter(e => !e.from)];
    return [...sorted(held.filter(e => own.has(e.asset.asset_id))), ...sorted(held.filter(e => !own.has(e.asset.asset_id)))];
  }

  /**
   * What there is to ask from `since` on, in the order it is asked: for every instrument
   * held its question of the price service (a metal by its ticker, anything else by
   * its `price_symbol`), or why it has none (`skip`: "none" without a symbol, "symbol"
   * with a text which is no symbol); at last the exchange rates, when a currency of the
   * wallet has a code. Changes nothing.
   * @param {object} data
   * @param {string} since     the first day, "YYYY-MM-DD"
   * @returns {Array<{kind?:"days"|"rates", asset_id?:string, name?:string, metal?:boolean,
   *   symbol?:string, currencies?:string[], since?:string, skip?:"none"|"symbol"}>}
   */
  function questions(data, since) {
    const prices = _held(data).map(({ metal, symbol, ...asset }) => asset.skip ? asset : { ...asset, kind: "days", metal, symbol, since });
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
  // counted at once: in weekdays. A day's weekday number is the count of the weekdays up
  // to it, so a day of a weekend has the Friday's.
  const _weekdayNumber = (day) => Dates.countDays(FIRST_DAY, day, WEEKDAYS);
  /** The first day of a unit: the weekday with that number. */
  const _unitDay = (n) => Dates.addDays(FIRST_MONDAY, 7 * Math.floor((n - 1) / 5) + (n - 1) % 5);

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
   * What the wallet holds of a series: `days`, those on which it has something stored (of
   * the prices one with an opening, so that what an import of the broker or an older series
   * left, a close alone, is asked about again; of the rates, any rate), and `units`, the numbers
   * of the weekdays which are stored: a weekday with such a price, of the rates with a rate for
   * each of the `currencies`.
   */
  function _holds(data, kind, { asset_id, currencies }) {
    // a day of a weekend is no weekday, though it has the number of one
    const units = (days) => new Set(days.filter(_isWeekday).map(_weekdayNumber));
    if(kind === "rates") {
      const stored = _storedRates(data);
      const full = stored.filter(([, there]) => currencies.every(c => there.includes(c)));
      return { days: stored.filter(([, there]) => there.length).map(([day]) => day), units: units(full.map(([day]) => day)) };
    }
    const days = _stored(data, asset_id).filter(p => p.opened).map(p => p.day);
    return { days, units: units(days) };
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
   * What a series lacks of its period, whose weekdays are `units` and whose first day is
   * `start`: `days`, the weekdays neither stored nor remembered, and `since`, the day after
   * the last one before the first weekday lacking on which the series has something stored,
   * no day before `start`; null with nothing lacking. A session the service did not have
   * when asked lies after that day, so it is asked for again.
   */
  function _missingOf(data, kind, ids, { start, units }) {
    const holds = _holds(data, kind, ids);
    const had = _remembered(data, kind, ids);
    const { count, first } = _lacking(units, holds.units, had && _weekdays(...had));
    if(!count) return { days: 0, since: null };
    const before = _unitDay(first);
    return { days: count, since: _after(_newest(holds.days.filter(day => day < before)), start) };
  }

  /** The currencies of a list a rate is waited for: those with a code, the euro apart. */
  const _wanted = (currencies) => currencies.filter(c => Rates.isCode(c) && c !== BASE);

  /**
   * What the wallet lacks of prices and rates as of `today`, and the questions which
   * would bring it. The last session is the last weekday before `today`; the period of
   * every series begins on `startDay` and ends with that session. Changes nothing.
   *
   * A series lacks the weekdays of its period which are neither stored nor remembered as
   * asked about and answered (`price_asked.days` of an instrument, `fx_asked`). A stored day
   * written with a time counts as that day.
   * - the series of an instrument (of a paper or a metal, by its symbol): a weekday is stored
   *   with a price which has an opening, so a close alone is asked about again; a day lacking
   *   is one lack, whatever it lacks of it;
   * - the rates: a weekday is stored with a rate of every currency asked about, those with
   *   a code but the euro.
   * A weekday is remembered when it lies in the series' remembered period; that of the
   * rates counts only when it was asked for every currency asked about now.
   *
   * A series lacking a weekday is asked from the day after the last one before the first
   * weekday lacking on which it has something stored, and no day before the first of its
   * period; with none, from that first day (`_missingOf`): the first weekday from there.
   *
   * `missing` has an entry for each instrument held which can be asked about, then one for
   * the rates when a currency other than the euro has a code:
   * - `symbol`: what the instrument is asked about as (not for the rates);
   * - `days`: the weekdays lacking;
   * - `from`: the first weekday its question asks about; null with nothing lacking.
   *
   * `list` is a list like that of `questions`, each question with a first day of its
   * own, `since`, and with the last session, `until`: of an answer to it no price of a
   * later day is taken (`takePrices`). Who lacks nothing is listed with `skip: "complete"`,
   * so with nothing lacking every entry has a `skip`.
   *
   * `days` is the sum of every `days` of `missing`; `requests` counts the questions of
   * the price service (none for the rates).
   *
   * The instruments are asked in an order (`_order`): those of the category `first` ahead of
   * the others and, in each part, the one lacking from the earliest day first, because the
   * price service answers a limited number of questions a day, so what stands first is
   * asked first. The rates stay last, and nothing else of the result changes.
   * @param {object} data
   * @param {string} [today]  "YYYY-MM-DD"
   * @param {?string} [first]  the id of the category whose instruments are asked first
   * @returns {{missing: Array<{asset_id?:string, name?:string, symbol?:string, kind?:"rates", days:number,
   *   from:?string}>, list: object[], days: number, requests: number}}
   */
  function gaps(data, today = Dates.today(), first = null) {
    const last = _weekday(Dates.addDays(today, -1), -1);
    const start = startDay(data, today);
    const period = { start, units: _weekdays(start, last) };
    /** The weekdays a series lacks, the day its question starts from and the first weekday of it. */
    const lack = (kind, ids) => {
      const { days, since } = _missingOf(data, kind, ids, period);
      return { days, since, from: days ? _weekday(since) : null };
    };
    const held = _held(data).map(({ metal, symbol, ...asset }) => asset.skip ? { asset, from: null } : { asset, metal, symbol, ...lack("days", asset) });
    const missing = [];
    const list = _order(data, first, held).map(({ asset, metal, symbol, days, from }) => {
      if(asset.skip) return asset;
      missing.push({ ...asset, symbol, days, from });
      return days ? { ...asset, kind: "days", metal, symbol, since: from, until: last } : { ...asset, skip: "complete" };
    });
    const currencies = _codes(data);
    const wanted = _wanted(currencies);
    if(wanted.length) {
      const rates = lack("rates", { currencies: wanted });
      missing.push({ kind: "rates", days: rates.days, from: rates.from });
      list.push(rates.days ? { kind: "rates", currencies, since: rates.since, until: last } : { kind: "rates", skip: "complete" });
    }
    return {
      missing, list, days: missing.reduce((n, m) => n + m.days, 0),
      requests: list.filter(q => !q.skip && q.kind !== "rates").length,
    };
  }

  // ---------------------------------------------------------------- what the wallet takes

  /** A number rounded to the millionth, a half away from 0: what a price divided by the units of its quotation is kept as. */
  const _millionth = (x) => Math.round((x + Math.sign(x) * 1e-12) * 1e6) / 1e6;

  /**
   * A price of an answer as it is kept: a metal's first in cents, then divided by the `units` of the instrument's quotation
   * (`quote_units`: 31.1034768 for gold held in grams, where the service gives the price of an ounce) and rounded to the millionth;
   * with 1 it is not divided. This is the one place which knows the quotation is of other units than the instrument's: a row
   * of an answer and a close asked for one day (`Online.closeOn`) both come through it. NaN for what is no number, not a check of
   * the price: `_isPrice` is that.
   * @param {*} v  as the service gives it
   * @param {boolean} metal
   * @param {number} [units]
   * @returns {number}
   */
  function keptPrice(v, metal, units = 1) {
    if(!Base.isNumeric(v)) return NaN;
    const kept = metal ? Base.round2(Number(v)) : Number(v);
    return units === 1 ? kept : _millionth(kept / units);
  }

  /**
   * A row as it is kept, `[day, opening or null, close]`; null for one with a value which
   * cannot be, a day after `latest` among them. An opening which is no price (empty, 0, a
   * text, too large) is none: the row stays without it. Every price goes through `keptPrice`.
   */
  function _row([day, open, close], metal, latest, units = 1) {
    const opening = keptPrice(open, metal, units);
    const closing = keptPrice(close, metal, units);
    return Dates.isDay(day) && day <= latest && _isPrice(closing) ? [day, _isPrice(opening) ? opening : null, closing] : null;
  }

  /** Whether a row is of a day of a weekend: the app keeps no price of one, and it is no bad row. */
  const _weekend = (raw) => Dates.isDay(raw[0]) && !_isWeekday(raw[0]);

  /**
   * How far the prices paid in an instrument's XTB transactions lie from the closes of
   * those days, in %: the middle one, or null with too few of them to tell. A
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
   * 1e12, and an opening which is empty or such a price; a row with an opening which is no price
   * stays without it, any other is left out and counted. A row of a day of a weekend is neither
   * taken nor counted, nor looked into, and nor is one of a day after the question's `until`, a
   * session not closed yet. The newest close becomes the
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
   * @returns {{taken:number, oldest:(string|undefined), newest:(string|undefined), bad:number, gap:?number, used:boolean, gone?:true}}
   *   `taken` rows of the period, the first of them on `oldest` and the last on `newest`; `gap` to the prices paid in %
   */
  function takePrices(data, question, rows) {
    const asset = data.assets.find(a => a.id === question.asset_id);
    // removed while its answer was on the way
    if(!asset) return { taken: 0, oldest: undefined, newest: undefined, bad: 0, gap: null, used: false, gone: true };
    const metal = question.metal === true;
    const latest = _latest();
    const units = asset.quote_units ?? 1;
    let bad = 0;
    const good = [];
    const closes = {}; // of every sound row, what the prices paid are held to
    for(const raw of rows) {
      const day = Dates.isDay(raw[0]) ? raw[0] : null;
      if(_weekend(raw) || (day && question.until && day > question.until)) continue;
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
      for(const [day, open, close] of good) WalletHistory.addPrice(data, asset.id, day, open, close);
      if(last && (!(asset.price > 0) || !asset.price_updated || last[0] > asset.price_updated)) {
        asset.price = last[2];
        asset.price_updated = last[0];
      }
    }
    return { taken: good.length, oldest: good[0]?.[0], newest: last?.[0], bad, gap, used };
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
   * @returns {{days:number, oldest:(string|undefined), newest:(string|undefined), bad:number, absent:string[]}}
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
    days.sort(([a], [b]) => a.localeCompare(b));
    const [newest, last] = days.at(-1) || [];
    Object.assign(data.settings.fx, last);
    const absent = _wanted(question.currencies).filter(c => !days.some(([, taken]) => Object.hasOwn(taken, c)));
    return { days: days.length, oldest: days[0]?.[0], newest, bad, absent };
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
   * is the instrument's own and used, and the answer has a sound row of a weekday no later
   * than the question's `until`, one before its `since` too, a row as the wallet takes it
   * (an instrument's `quote_units` too). Only a question with both days, in order, has a
   * period to remember.
   */
  function _tells(data, { question: { metal, since, until, asset_id }, rows }, result) {
    if(!Dates.isDay(since) || !Dates.isDay(until) || since > until) return false;
    if(!rows) return result.days > 0;
    const latest = _latest();
    const units = data.assets.find(a => a.id === asset_id)?.quote_units ?? 1;
    return result.used && rows.some(raw => {
      const row = _weekend(raw) ? null : _row(raw, metal === true, latest, units);
      return row !== null && row[0] <= until;
    });
  }

  /**
   * The period a series is remembered as asked about once a question about it is
   * answered: the one answered, `since` to `until` as `_remember` gives them, made one
   * with the period remembered before (`had`) when the question passed nothing over, as
   * the wallet was before the answers (`was`):
   * - it reaches that period: `until` is not before its first day;
   * - every weekday strictly between that period and `since` is stored;
   * - no weekday of that period before `since` lies after the last day of it on which the
   *   series has something stored; with no such day, none of its weekdays lies before `since`.
   * Else the one answered replaces it. So no day stays remembered which was never
   * asked about, nor a session which had not come and is passed over now.
   */
  function _joined(was, ids, { kind, since, until }, had) {
    const own = [since, until];
    if(!had) return own;
    const [from, to] = had;
    if(until < from) return own;
    const holds = _holds(was, kind, ids);
    if(since > to && _lacking(_weekdays(Dates.addDays(to, 1), Dates.addDays(since, -1)), holds.units).count) return own;
    if(since > from) {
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
   * snapshot. Each answered question the wallet can remember (`_tells`) is remembered as
   * asked, up to the last day answered (`_remember`) and joined with what was remembered
   * before (`_joined`); that changes the wallet too, when nothing of the period came, and
   * then no history is rebuilt. When none brought anything and none is to be remembered,
   * the wallet is not touched at all: the answers are tried on a copy of it first.
   * @param {object} data
   * @param {Array<{question:object, rows?:Array, rates?:object}>} answers
   * @returns {{results: object[], changed: boolean}}  what `takePrices` or `takeRates`
   *   gives for each answer, and whether the wallet is another than it was; a series
   *   too far from the prices paid has `used: false`
   */
  function takeAll(data, answers) {
    const take = (into, { question, rows, rates }) => rows ? takePrices(into, question, rows) : takeRates(into, question, rates);
    const before = JSON.stringify(data);
    const was = JSON.parse(before); // what is remembered is judged by the wallet as it was before the answers
    // tried on a copy first: whether anything would come or be remembered
    const copy = JSON.parse(before);
    const tried = answers.map(answer => take(copy, answer));
    const brought = (result) => result.days > 0 || (result.used && result.taken > 0);
    const first = answers.filter((answer, i) => brought(tried[i])).map(a => a.question.since).sort()[0];
    const told = answers.flatMap((answer, i) => _tells(was, answer, tried[i]) ? [i] : []);
    if(first === undefined && !told.length) return { results: tried, changed: false };
    const results = answers.map(answer => take(data, answer));
    if(first !== undefined) finish(data, first);
    for(const i of told) _remember(data, was, answers[i].question, results[i].newest);
    return { results, changed: JSON.stringify(data) !== before };
  }

  return { isSymbol, symbolFor, isPrice, keptPrice, series, closeQuestion, startDay, questions, gaps, takePrices, takeRates, takeAll, finish };
})();
