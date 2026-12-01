// scripts/core/online.js
//
// What is asked of outside services, and their addresses and hosts, written in this
// file only (the page's policy in app.html names them too: it is what lets the page
// ask them). Frankfurter (the European Central Bank's rates: free, no key, CORS open,
// so the browser can ask it directly) gives today's rates when you click, and those of
// a period: it is sent the three-letter codes of the wallet's currencies, for a period
// also its first day, and nothing else of the wallet; a name that is not such a code is
// not sent. Alpha Vantage gives the history of prices: it is sent a symbol, what is
// asked about it and your key. Every request to either goes past the browser's cache
// (`cache: "no-store"`): neither the request nor its answer is kept there, and nothing
// kept there answers it. A run over many questions is `download` for
// tools/fetch-prices.cjs and `fetchPrices` for the page, whose price window shows what
// `outline` says will be sent, and starts the run at a click. Prices can be entered by
// hand in the market view all the same.

const Online = (() => {
  const FX_URL = "https://api.frankfurter.dev/v1";
  const PRICE_URL = "https://www.alphavantage.co/query";
  const KEY_URL = "https://www.alphavantage.co/support/#api-key"; // the page where a key is had
  const FREE_PER_DAY = 25; // price questions a day the service answers for a free key
  const TIMEOUT_MS = 30000;
  // an option of every request: a price question's address holds the key, and no answer is to be an old one
  const PAST_CACHE = { cache: "no-store" };
  const _host = (url) => url.split("/")[2];
  /** Whom the price window and "Data & privacy" name: each service's host, and what a key takes. */
  const services = {
    prices: { host: _host(PRICE_URL), keyPage: KEY_URL, perDay: FREE_PER_DAY },
    rates: { host: _host(FX_URL) },
  };
  const LIMIT = /rate limit|requests per day/i;
  // a price question: what the service calls it, and the part of its answer with the rows
  const PRICES = {
    weekly: ["TIME_SERIES_WEEKLY", "Weekly Time Series"],
    daily: ["TIME_SERIES_DAILY", "Time Series (Daily)"],
    metal: ["GOLD_SILVER_HISTORY", "data"],
  };
  const STOPPED = { stopped: true }; // what comes of a question given up, or not sent, at a stop

  /**
   * Updates `settings.fx` for every currency the wallet uses with the rates of the
   * answer which may be taken (`Rates.isQuote`). They go into `data` only while it is
   * still the open wallet: one put in its place meanwhile gets nothing, nor does `data`.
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
    const res = await fetch(`${FX_URL}/latest?${query}`, PAST_CACHE);
    if(!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json();
    // a day of the calendar, written as the service writes one; else today's
    const date = Dates.isDay(body?.date) ? body.date : Dates.today();
    if(current() !== data) return { updated: [], skipped, date, replaced: true };
    const taken = currencies.map(c => [c, body?.rates?.[c]]).filter(([, rate]) => Rates.isQuote(rate));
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

  /** What `work` gives, or STOPPED as soon as `stop` aborts: what comes of the work after that is dropped. */
  function _unless(stop, work) {
    if(!stop) return work;
    return new Promise((resolve, reject) => {
      const give = () => resolve(STOPPED);
      stop.addEventListener("abort", give);
      if(stop.aborted) give();
      Promise.resolve(work).then(resolve, reject).finally(() => stop.removeEventListener("abort", give));
    });
  }

  /** The options of a request of a run: past the cache, given up after a while, and when `stop` aborts. */
  function _options(stop) {
    const late = AbortSignal.timeout(TIMEOUT_MS);
    return { ...PAST_CACHE, signal: stop ? AbortSignal.any([late, stop]) : late };
  }

  /** Whether a price question may be sent: its symbol is one (`PriceHistory.isSymbol`). */
  const _sendable = (question) => PriceHistory.isSymbol(question.symbol);

  /** The codes a rates question sends; none without a code, or without a day to ask from. */
  const _sent = ({ currencies, since }) => Dates.isDay(since) ? currencies.filter(Rates.isCode) : [];

  /**
   * What a run over a list would send, and to whom: of its price questions the symbols,
   * each once and in their order, one sent with each question beside the key; of its
   * rates question the currency codes and the first day. What a run would not send is
   * not here, and a service which would be asked nothing is null.
   * @param {object[]} list  of `PriceHistory.gaps` or `questions`
   * @returns {{prices: ?{host:string, symbols:string[]}, rates: ?{host:string, currencies:string[], since:string}}}
   */
  function outline(list) {
    const asked = list.filter(q => !q.skip);
    const symbols = [...new Set(asked.filter(q => q.kind !== "rates" && _sendable(q)).map(q => q.symbol))];
    const rates = asked.find(q => q.kind === "rates" && _sent(q).length);
    return {
      prices: symbols.length ? { host: services.prices.host, symbols } : null,
      rates: rates ? { host: services.rates.host, currencies: _sent(rates), since: rates.since } : null,
    };
  }

  /**
   * What comes of one price question: answered by what is stored or by the service, or
   * left unasked. `run.ready` hears of a request before it and its pause. Once
   * `run.stop` aborts none goes out, and one under way is given up and not counted.
   */
  async function _askPrice(question, run) {
    const { key, cache, pause, stop, ready } = run;
    const { kind, symbol } = question;
    // the rule of what may be sent holds here too, whoever made the list
    if(!_sendable(question)) return { unsent: true };
    const params = { function: PRICES[kind][0], symbol, ...(kind === "metal" ? { interval: "daily" } : {}) };
    const stored = cache?.get(params);
    if(stored != null) {
      // one which holds no rows is as good as none: the service is asked
      const rows = await _guarded(key, () => _rows(kind, JSON.parse(stored), key));
      if(rows) return { rows };
    }
    if(run.limited) return { limited: true };
    const wait = run.requests ? PriceHistory.PAUSE_SECONDS * 1000 : 0;
    await ready?.(question, wait);
    if(wait && !stop?.aborted) await _unless(stop, pause(wait, stop));
    if(stop?.aborted) return STOPPED;
    run.requests++;
    const answered = await _unless(stop, _guarded(key, async () => {
      const res = await fetch(`${PRICE_URL}?${new URLSearchParams({ ...params, apikey: key })}`, _options(stop));
      return [res.status, await res.json()];
    }));
    if(answered === STOPPED) { run.requests--; return STOPPED; }
    const [status, body] = answered;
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

  /** The rates question: every rate from its first day on; `run.ready` and `run.stop` as above. */
  async function _askRates(question, { key, stop, ready }) {
    const codes = _sent(question);
    // nothing to ask about, or no day to ask from: an empty list would bring every currency
    if(!codes.length) return { unsent: true };
    await ready?.(question, 0);
    if(stop?.aborted) return STOPPED;
    const query = new URLSearchParams({ base: "EUR", symbols: codes.join(",") });
    return _unless(stop, _guarded(key, async () => {
      const res = await fetch(`${FX_URL}/${question.since}..?${query}`, _options(stop));
      const rates = res.ok ? (await res.json())?.rates : null;
      // this service is never given the key; what it answers is blanked all the same
      return rates && typeof rates === "object" && !Array.isArray(rates) ? { rates: _clean(rates, key) }
        : { refused: `HTTP ${res.status}` };
    }));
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

  /** A wait of the page's run, which `stop` ends early, its timer put away. */
  const _wait = (ms, stop) => new Promise(done => {
    const end = () => { clearTimeout(timer); stop?.removeEventListener("abort", end); done(); };
    const timer = setTimeout(end, ms);
    stop?.addEventListener("abort", end);
  });

  /** An answer as the page's run keeps it: the rows or the rates, or why there are none. */
  function _kept({ rows, rates, refused, limited, unsent }) {
    if(rows) return { rows };
    if(rates) return { rates };
    if(refused !== undefined) return { reason: "refused", message: refused };
    return { reason: limited ? "limited" : unsent ? "unsent" : "stopped" };
  }

  /**
   * The page's run over a list of `PriceHistory.gaps`: the questions go out as in
   * `download`, with the wallet's key and no stored answers, while the wallet stays as
   * it is. After the list, each question which was refused is asked once more, in the
   * list's order and as any question is, but for a price question once the limit is
   * reached; a stop or a failure ends the asking, this second round too. The answer or
   * the refusal which comes then takes the first one's place; without either, the first
   * refusal stays. At the end, once, also after a stop, the limit or a question which
   * failed, all that came goes into `data` (`PriceHistory.takeAll`), but only while it
   * is still the open wallet. Nothing is saved: that is the caller's.
   *
   * `onStep` is waited for, and told of the list's entries in their order, then of those
   * asked once more:
   * - `{question, wait}` before a request goes out, `wait` the milliseconds of the pause
   *   before it, 0 for none;
   * - `{question, outcome, message?}` once for every entry, and once more after each
   *   `wait` of the second round: "answered", or the reason why there is no answer, as
   *   the question stands then.
   * An error `onStep` throws ends the asking as a question which fails does.
   *
   * The reasons: "skipped" (an entry with `skip`), "refused" (`message`: the service's
   * words or its HTTP status), "limited", "unsent" (it holds what may not be sent),
   * "no_key", "stopped" (given up or not asked, as `signal` aborted), "failed"
   * (`message`: why), "unasked" (after a failure); in the result also "replaced"
   * (answered, but another wallet is open).
   * @param {object} data      the open wallet
   * @param {object[]} list    `PriceHistory.gaps(data).list`
   * @param {object} [options]
   * @param {() => object} [options.current]  the open wallet, asked at the end
   * @param {(step: object) => any} [options.onStep]
   * @param {AbortSignal} [options.signal]  stops the run
   * @param {(ms: number, signal?: AbortSignal) => Promise<void>} [options.pause]  how to wait
   * @returns {Promise<{answers: Array<{question:object, result?:object, reason?:string, message?:string, again?:true}>,
   *   requests:number, limited:boolean, stopped:boolean, failed:?string, replaced:boolean, changed:boolean}>}
   *   `answers` an entry of the list each, `result` that of `takePrices` or `takeRates`,
   *   `again` when what it holds came of asking once more; `requests` those sent to the
   *   price service; `changed` whether `data` is another
   */
  async function fetchPrices(data, list, { current = () => data, onStep = () => {}, signal, pause = _wait } = {}) {
    const key = data.settings.price_api_key;
    const run = { key, pause, stop: signal, requests: 0, limited: false,
      ready: (question, wait) => onStep({ question, wait }) };
    let failed = null; // the first failure ends the asking
    const fail = (e) => { failed ??= _hide(e?.message ?? e, key).slice(0, 160); };
    const ask = async (question) => _kept(await (question.kind === "rates" ? _askRates : _askPrice)(question, run));
    /** Tells what stays of a question; an error of the receiver's is a failure like any. */
    const tell = async ({ question, reason: outcome = "answered", message }) => {
      try { await onStep({ question, outcome, ...(message === undefined ? {} : { message }) }); }
      catch(e) { fail(e); }
    };
    const came = [];
    for(const question of list) {
      let one;
      try {
        if(question.skip) one = { reason: "skipped" };
        else if(signal?.aborted) one = { reason: "stopped" };
        else if(failed !== null) one = { reason: "unasked" };
        else if(question.kind !== "rates" && !key) one = { reason: "no_key" };
        else one = await ask(question);
      }
      catch(e) { fail(e); one = { reason: "failed", message: failed }; }
      came.push({ question, ...one });
      await tell(came.at(-1));
    }
    // the second round: what was refused goes out once more, as a refusal may pass in a while
    for(const [i, { question, reason }] of came.entries()) {
      if(signal?.aborted || failed !== null) break;
      if(reason !== "refused" || (question.kind !== "rates" && run.limited)) continue;
      try {
        const one = await ask(question);
        // given up at a stop, the question keeps its first refusal
        if(one.reason !== "stopped") came[i] = { question, ...one, again: true };
      }
      catch(e) { fail(e); }
      await tell(came[i]);
    }
    const answered = came.filter(a => a.rows || a.rates);
    const replaced = current() !== data;
    const { results, changed } = replaced || !answered.length ? { results: [], changed: false }
      : PriceHistory.takeAll(data, answered);
    const answers = came.map(a => {
      if(!answered.includes(a)) return a;
      const { rows, rates, ...entry } = a;
      return replaced ? { ...entry, reason: "replaced" } : { ...entry, result: results[answered.indexOf(a)] };
    });
    return { answers, requests: run.requests, limited: run.limited, stopped: !!signal?.aborted, failed, replaced, changed };
  }

  return { services, outline, fetchFx, download, fetchPrices };
})();
