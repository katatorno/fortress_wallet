// scripts/core/online.js
//
// What is asked of outside services, and their addresses, written in this file only.
// Frankfurter (the European Central Bank's rates: free, no key, CORS open, so the
// browser can ask it directly) gives today's rates when you click, and those of a
// period: it is sent the three-letter codes of the wallet's currencies, for a period
// also its first day, and nothing else of the wallet; a name that is not such a code is
// not sent. Alpha Vantage gives the history of prices: it is sent a symbol, what is
// asked about it and your key. The page's policy lets the page ask Frankfurter only:
// prices are entered in the market view, or filled in from your computer by
// tools/fetch-prices.cjs.

const Online = (() => {
  const FX_URL = "https://api.frankfurter.dev/v1";
  const PRICE_URL = "https://www.alphavantage.co/query";
  const PAUSE_MS = 13000; // the free key allows only a few requests a minute
  const TIMEOUT_MS = 30000;
  const LIMIT = /rate limit|requests per day/i;
  // a price question: what the service calls it, and the part of its answer with the rows
  const PRICES = {
    weekly: ["TIME_SERIES_WEEKLY", "Weekly Time Series"],
    daily: ["TIME_SERIES_DAILY", "Time Series (Daily)"],
    metal: ["GOLD_SILVER_HISTORY", "data"],
  };

  /**
   * Updates `settings.fx` for every currency the wallet uses with the rates of the
   * answer which are rates (`Rates.isRate`). They go into `data` only while it is still
   * the open wallet: one put in its place meanwhile gets nothing, nor does `data`.
   * @param {object} data
   * @param {() => object} [current]  the open wallet, asked once the answer is in
   * @returns {Promise<{updated:string[], skipped:string[], date:string, replaced?:boolean}>}
   */
  async function fetchFx(data, current = () => data) {
    const names = Object.keys(data.settings.fx || {});
    const currencies = names.filter(c => Rates.isCode(c) && c !== "EUR");
    const skipped = names.filter(c => !currencies.includes(c));
    if(!currencies.length) return { updated: [], skipped, date: Dates.today() };
    const query = new URLSearchParams({ base: "EUR", symbols: currencies.join(",") });
    const res = await fetch(`${FX_URL}/latest?${query}`);
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    // a day of the calendar, written as the service writes one; else today's
    const date = Dates.isDay(body?.date) ? body.date : Dates.today();
    if(current() !== data) return { updated: [], skipped, date, replaced: true };
    const taken = currencies.map(c => [c, body?.rates?.[c]]).filter(([, rate]) => Rates.isRate(rate));
    Rates.save(data, Object.fromEntries(taken));
    return { updated: taken.map(([c]) => `EUR/${c}`), skipped, date };
  }

  /**
   * A text with the key blanked out, as it is written, as an address carries it and as
   * JSON writes it.
   */
  function _hide(text, key) {
    if(!key) return String(text);
    const forms = [key, new URLSearchParams({ k: key }).toString().slice(2), encodeURIComponent(key),
      JSON.stringify(key).slice(1, -1)];
    return forms.sort((a, b) => b.length - a.length).reduce((s, form) => s.split(form).join("***"), String(text));
  }

  /** A part of an answer with the key blanked out of every text in it, the names included. */
  function _clean(v, key) {
    if(typeof v === "string") return _hide(v, key);
    if(Array.isArray(v)) return v.map(x => _clean(x, key));
    if(!v || typeof v !== "object") return v;
    return Object.fromEntries(Object.entries(v).map(([name, x]) => [_hide(name, key), _clean(x, key)]));
  }

  /** Runs a request and the reading of its answer; an error of it is passed on as its text alone, short. */
  async function _guarded(key, work) {
    try { return await work(); }
    catch(e) { throw new Error(_hide(e?.message ?? e, key).slice(0, 160)); }
  }

  /** The rows of a price answer, `[day, opening or null, close]` as they come; null when it holds none. */
  function _rows(kind, body, key) {
    const part = body?.[PRICES[kind][1]];
    if(!part || typeof part !== "object" || Array.isArray(part) !== (kind === "metal")) return null;
    const rows = kind === "metal" ? part.map(r => [r?.date, null, r?.price])
      : Object.entries(part).map(([day, v]) => [day, kind === "daily" ? v?.["1. open"] : null, v?.["4. close"]]);
    return _clean(rows, key);
  }

  /** What comes of one price question: answered by what is stored or by the service, or left unasked. */
  async function _askPrice(question, run) {
    const { key, cache, pause } = run;
    const { kind, symbol } = question;
    // the rule of what may be sent holds here too, whoever made the list
    if(!PriceHistory.isSymbol(symbol)) return { unsent: true };
    const params = { function: PRICES[kind][0], symbol, ...(kind === "metal" ? { interval: "daily" } : {}) };
    const stored = cache?.get(params);
    if(stored != null) {
      // one which holds no rows is as good as none: the service is asked
      const rows = await _guarded(key, () => _rows(kind, JSON.parse(stored), key));
      if(rows) return { rows };
    }
    if(run.limited) return { limited: true };
    if(run.requests) await pause(PAUSE_MS);
    run.requests++;
    const [status, body] = await _guarded(key, async () => {
      const res = await fetch(`${PRICE_URL}?${new URLSearchParams({ ...params, apikey: key })}`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) });
      return [res.status, await res.json()];
    });
    const rows = _rows(kind, body, key);
    if(!rows) {
      const said = body?.Information || body?.Note || body?.["Error Message"];
      const message = _hide(typeof said === "string" ? said : `HTTP ${status}`, key);
      if(LIMIT.test(message)) run.limited = true;
      return { refused: message.slice(0, 160) };
    }
    // text by text before it is written, so that no escaping hides the key, then once more as a whole
    cache?.put(params, _hide(JSON.stringify(_clean(body, key)), key));
    return { rows };
  }

  /** The rates question: every rate from its first day on. */
  async function _askRates({ currencies, since }, { key }) {
    const codes = currencies.filter(Rates.isCode);
    // nothing to ask about, or no day to ask from: an empty list would bring every currency
    if(!codes.length || !Dates.isDay(since)) return { unsent: true };
    const query = new URLSearchParams({ base: "EUR", symbols: codes.join(",") });
    return _guarded(key, async () => {
      const res = await fetch(`${FX_URL}/${since}..?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const rates = res.ok ? (await res.json())?.rates : null;
      // this service is never given the key; what it answers is blanked all the same
      return rates && typeof rates === "object" && !Array.isArray(rates) ? { rates: _clean(rates, key) }
        : { refused: `HTTP ${res.status}` };
    });
  }

  /**
   * Asks the questions of a list one after another (see `PriceHistory.questions`) and
   * tells the caller about each, in the list's order:
   * - `{question, rows}` or `{question, rates}` with an answer;
   * - `{question, refused}` with what the service said, at most 160 characters of it, or
   *   its HTTP status; the others go on;
   * - `{question, limited: true}` for a price question left unasked, as the service has
   *   said its limit is reached: from then on only stored answers are used;
   * - `{question, unsent: true}` for one holding what may not be sent;
   * - `{question}` alone for an entry with `skip`, which asks nothing.
   *
   * Between two requests to the price service it pauses. No row, rate, message or answer
   * to store which comes out of here holds the key. An answer which cannot be had or
   * read ends the run with an Error, and so does an error the caller's `onStep` throws;
   * what was told before stays with the caller.
   * @param {object[]} list
   * @param {object} options
   * @param {string} options.key     of the price service
   * @param {(step: object) => any} options.onStep  waited for before the next question
   * @param {{get: (params: object) => ?string, put: (params: object, text: string) => void}} [options.cache]
   *   answers kept by the question's parameters, the key not among them
   * @param {(ms: number) => Promise<void>} [options.pause]  how to wait
   * @returns {Promise<{requests:number, limited:boolean}>} requests sent to the price service
   */
  async function download(list, { key, onStep, cache = null, pause = (ms) => new Promise(r => setTimeout(r, ms)) }) {
    const run = { key, cache, pause, requests: 0, limited: false };
    for(const question of list) {
      if(question.skip) { await onStep({ question }); continue; }
      const answer = question.kind === "rates" ? await _askRates(question, run) : await _askPrice(question, run);
      await onStep({ question, ...answer });
    }
    return { requests: run.requests, limited: run.limited };
  }

  return { fetchFx, download };
})();
