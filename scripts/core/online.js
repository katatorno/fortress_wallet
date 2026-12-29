// scripts/core/online.js
//
// What is asked of outside services, and their addresses and hosts, written in this
// file only (the page's policy in app.html names them too: it is what lets the page
// ask them). Frankfurter (the European Central Bank's rates: free, no key, CORS open,
// so the browser can ask it directly) gives today's rates when you click, and those of
// a period: it is sent the three-letter codes of the wallet's currencies, for a period
// also its first day, and nothing else of the wallet; a name that is not such a code is
// not sent. EODHD gives the history of prices, but sends no CORS header, so the page asks
// its go-between (proxy/prices.mjs, at the address `price_proxy` of app.ini gives, through
// `Config`), which asks EODHD: it is sent a symbol and a first day, and your key in a header
// (never in an address); a search for a paper (`search`: a name or a ticker, as typed after a
// click) and the price of a past day (`closeOn`: a symbol and a day) go the same road, each
// one question, one of the day's. A go-between whose address is not https (http only for the
// computer's own, localhost and 127.0.0.1) is none: the key would travel in the clear, and
// the price download is off. Every request to any of them goes past the browser's cache
// (`cache: "no-store"`): neither the request nor its answer is kept there, and nothing
// kept there answers it. A run over many questions is `download` for
// tools/fetch-prices.cjs and `fetchPrices` for the page, whose price window shows what
// `outline` says will be sent, and starts the run at a click. Prices can be entered by
// hand in the market view all the same.

const Online = (() => {
  const FX_URL = "https://api.frankfurter.dev/v1";
  const PRICE_HOST = "eodhd.com";
  const KEY_URL = "https://eodhd.com/register"; // the page where a key is had: free, no card
  const FREE_PER_DAY = 20; // price questions a day the service answers for a free key
  const FREE_MONTHS = 12;  // how far back a free key reaches
  const PACE_SECONDS = 60; // how long a refusal for asking too fast is waited out when it says nothing of it,
  const PACE_MAX_SECONDS = 120; // and at most this long when it does
  const TIMEOUT_MS = 30000;
  const CLOSE_LOOKBACK = 10; // days before a day asked about which `closeOn` asks from, so that a day with no session has the one before it
  const NAME_MAX = 80;       // characters of a paper's name a search keeps
  // what a search keeps of a paper: the types of EODHD's own words which are one share or one fund
  const TYPES = ["Common Stock", "Preferred Stock", "ETF"];
  // a name which says the paper is a receipt for shares of a foreign firm (ADR, ADS, ADRS, GDR), by a whole word
  const RECEIPT = /\b(?:ADR|ADS|ADRS|GDR)\b/;
  // the text of a search, as the go-between takes it (proxy/prices.mjs holds the same rule, and a test holds the two to each other)
  const TEXT = /^[\p{L}\p{Nd} .&-]{1,40}$/u;
  const WORD = /[\p{L}\p{Nd}]/u;
  // the go-between's address: a host with https, or the computer's own (localhost, 127.0.0.1) with either; what is not one is no address
  const ADDRESS = /^(https:\/\/[A-Za-z0-9.-]+|https?:\/\/(localhost|127\.0\.0\.1))(:\d{1,5})?$/;
  // an option of every request: no answer is to be an old one
  const PAST_CACHE = { cache: "no-store" };
  // what the go-between says of a refusal, in a word; a refusal in any other word, or in none, is the service's failing
  const WORDS = ["key", "limit", "symbol", "plan", "service", "origin", "pace"];
  const _host = (url) => url.split("/")[2];
  /** Whom the price window and "Data & privacy" name: each service's host, and what a key takes. */
  const services = {
    prices: { host: PRICE_HOST, keyPage: KEY_URL, perDay: FREE_PER_DAY, months: FREE_MONTHS },
    rates: { host: _host(FX_URL) },
  };

  /**
   * The go-between for the prices, as `Config` holds its address: the address and its host, both empty where it is none (an address
   * the key may not be sent to, or none at all); then the price download is off.
   * @returns {{address:string, host:string}}
   */
  function proxy() {
    const address = typeof Config.priceProxy === "string" && ADDRESS.test(Config.priceProxy) ? Config.priceProxy : "";
    return { address, host: address && _host(address) };
  }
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

  /**
   * Today's rate of one currency, units of it for 1 EUR, asked once of the rate service at a click: what a purchase of a paper in a
   * currency the wallet lacks adds the currency with (`Purchases.record`'s `rate`). Nothing is kept or written to a wallet. A refusal is
   * `{refused}`: `code` (the text is no currency code, or the euro), `stopped`, `service` (it answered with no rate it may be taken for,
   * `Rates.isQuote`) or `failed`.
   * @param {string} code
   * @param {{signal?: AbortSignal}} [options]  `signal` gives the question up
   * @returns {Promise<{rate:number, date:string} | {refused:string}>}
   */
  async function rateOf(code, { signal } = {}) {
    if(!Rates.isCode(code) || code === "EUR") return { refused: "code" };
    try {
      const res = await fetch(`${FX_URL}/latest?${new URLSearchParams({ base: "EUR", symbols: code })}`, _options(signal));
      if(!res.ok) return { refused: "service" };
      const body = await res.json().catch(() => null);
      const rate = body?.rates?.[code];
      return Rates.isQuote(rate) ? { rate: Number(rate), date: Dates.isDay(body?.date) ? body.date : Dates.today() } : { refused: "service" };
    }
    catch(e) { return { refused: signal?.aborted ? "stopped" : "failed" }; }
  }

  /**
   * The rows of a price answer, `[day, opening or null, close]` as they come: the `date`, the `open` and the `close` of each row
   * of the list the go-between gives, and nothing else of it (an adjusted close is not the price of the day); null when it is no list.
   */
  function _rows(body, key) {
    if(!Array.isArray(body)) return null;
    return _clean(body.map(r => [r?.date, r?.open, r?.close]), key);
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

  /** Whether a text holds the key, in any case: a key pasted into a place which goes into an address must not be sent there. */
  const _holds = (text, key) => { const k = typeof key === "string" ? key.trim().toLowerCase() : ""; return k !== "" && String(text).toLowerCase().includes(k); };

  /**
   * Whether a price question may be sent: there is a go-between, its symbol is one (`PriceHistory.isSymbol`) which is not the key (a key
   * typed into the symbol of an instrument would go into the address) and it has a day to ask from.
   */
  const _sendable = (question, key = "") => proxy().address !== "" && PriceHistory.isSymbol(question.symbol) && !_holds(question.symbol, key) && Dates.isDay(question.since);

  /** The codes a rates question sends; none without a code, or without a day to ask from. */
  const _sent = ({ currencies, since }) => Dates.isDay(since) ? currencies.filter(Rates.isCode) : [];

  /**
   * What a run over a list would send, and to whom: of its price questions the symbols,
   * each once and in their order, and the first day asked from, to EODHD through the go-between, with
   * the key beside them; of its rates question the currency codes and the first day. What a run would not
   * send is not here, and a service which would be asked nothing is null.
   * @param {object[]} list  of `PriceHistory.gaps` or `questions`
   * @param {string} [key]  the key of the price service, whose symbols which hold it are not among those sent
   * @returns {{prices: ?{host:string, via:string, symbols:string[], since:string},
   *   rates: ?{host:string, currencies:string[], since:string}}}
   */
  function outline(list, key = "") {
    const asked = list.filter(q => !q.skip);
    const prices = asked.filter(q => q.kind !== "rates" && _sendable(q, key));
    const rates = asked.find(q => q.kind === "rates" && _sent(q).length);
    return {
      prices: prices.length ? { host: services.prices.host, via: proxy().host,
        symbols: [...new Set(prices.map(q => q.symbol))], since: prices.map(q => q.since).sort()[0] } : null,
      rates: rates ? { host: services.rates.host, currencies: _sent(rates), since: rates.since } : null,
    };
  }

  /**
   * The seconds a refusal for asking too fast is waited out: what the go-between's `Retry-After` says (a whole number of
   * seconds), at most two minutes; a minute without a number.
   */
  function _pace(header) {
    const seconds = /^\d{1,6}$/.test(header ?? "") ? Number(header) : PACE_SECONDS;
    return Math.min(seconds, PACE_MAX_SECONDS);
  }

  /**
   * One request of a price question to the go-between: its status, the word it refuses in (a refusal in a word which is not
   * one of `WORDS` is the service's failing, whatever it says) and the seconds it asks to wait, or the rows. Nothing of what the
   * go-between says in words goes on.
   */
  async function _send(question, run) {
    const url = `${proxy().address}/eod/${question.symbol}?${new URLSearchParams({ from: question.since })}`;
    return _ask(url, run);
  }

  /** One request of a search to the go-between, as `_send` makes one. */
  const _sendSearch = (question, run) => _ask(`${proxy().address}/search/${encodeURIComponent(question.text)}`, run);

  /** The request of `_send` once its address is made: the key in a header, no redirect, past the cache. */
  async function _ask(url, { key, stop }) {
    const res = await fetch(url, { ..._options(stop), redirect: "error", headers: { "X-Price-Key": key } });
    const body = await res.json().catch(() => null);
    if(res.ok) return { status: res.status, body };
    const said = typeof body?.error === "string" ? body.error : "";
    return { status: res.status, word: WORDS.includes(said) ? said : "service", wait: _pace(res.headers?.get("Retry-After")) };
  }

  /**
   * What comes of one price question: answered by what is stored or by the service, or
   * left unasked. `run.ready` hears of a request before it and, with a refusal for asking too
   * fast, of the wait before the same question is asked once more. Once `run.stop` aborts
   * none goes out, and one under way is given up and not counted. The limit and the key refused
   * end the price questions of the run: those after them go unasked (`ended`).
   */
  async function _askPrice(question, run) {
    const { key, cache } = run;
    // the rule of what may be sent holds here too, whoever made the list
    if(!_sendable(question, key)) return { unsent: true };
    const params = { symbol: question.symbol, from: question.since };
    const stored = cache?.get(params);
    if(stored != null) {
      // one which holds no list is as good as none: the service is asked
      const rows = await _guarded(key, () => _rows(JSON.parse(stored), key));
      if(rows) return { rows };
    }
    if(run.ended) return { ended: run.ended };
    const answered = await _roundTrip(question, run, _send);
    if(answered === STOPPED || answered.refused) return answered;
    const rows = _rows(answered.body, key);
    if(!rows) return { refused: "service" };
    // text by text before it is written, so that no escaping hides the key, then once more as a whole
    cache?.put(params, _hide(JSON.stringify(_clean(answered.body, key)), key));
    return { rows };
  }

  /**
   * One question to the go-between, sent by `send` and, for a refusal for asking too fast, once more after the wait: the body
   * of the answer, `STOPPED`, or `{refused}` with the go-between's word. The limit and the key refused set `run.ended`.
   * Every question of the app goes this road, a search and a close of a day too.
   */
  async function _roundTrip(question, run, send) {
    const { key, pause, stop, ready } = run;
    for(let waited = false; ; waited = true) {
      await ready?.(question, 0);
      if(stop?.aborted) return STOPPED;
      run.requests++;
      const answered = await _unless(stop, _guarded(key, () => send(question, run)));
      if(answered === STOPPED) { run.requests--; return STOPPED; }
      if(answered.word === "pace" && !waited) {
        await ready?.(question, answered.wait * 1000);
        await _unless(stop, pause(answered.wait * 1000, stop));
        if(stop?.aborted) return STOPPED;
        continue;
      }
      if(answered.word) {
        if(answered.word === "limit" || answered.word === "key") run.ended = answered.word;
        return { refused: answered.word };
      }
      return { body: answered.body };
    }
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
   * - `{question, refused}` with what the service said, for a price question a word of the
   *   go-between (`key`, `limit`, `symbol`, `plan`, `service`, `origin`, `pace`), for the rates its HTTP
   *   status; the others go on;
   * - `{question, ended}` for a price question left unasked, as the limit (`"limit"`) or the key (`"key"`)
   *   was refused: from then on only stored answers are used;
   * - `{question, unsent: true}` for one holding what may not be sent, or asked with no go-between;
   * - `{question}` alone for an entry with `skip`, which asks nothing.
   *
   * There is no pause between two requests; a refusal of the go-between for asking too fast (`pace`) is
   * waited out (`_pace`) and the question asked once more, once. No row, rate, message or answer
   * to store which comes out of here holds the key. An answer which cannot be had or
   * read ends the run with an Error, and so does an error the caller's `onStep` throws;
   * what was told before stays with the caller.
   * @param {object[]} list
   * @param {object} options
   * @param {string} options.key     of the price service
   * @param {(step: object) => any} options.onStep  waited for before the next question
   * @param {{get: (params: object) => ?string, put: (params: object, text: string) => void}} [options.cache]
   *   answers kept by the question's parameters (the symbol and the first day), the key not among them
   * @param {(ms: number) => Promise<void>} [options.pause]  how to wait
   * @returns {Promise<{requests:number, ended:?string}>} requests sent to the price service
   */
  async function download(list, { key, onStep, cache = null, pause = (ms) => new Promise(r => setTimeout(r, ms)) }) {
    const run = { key, cache, pause, requests: 0, ended: null };
    for(const question of list) {
      if(question.skip) { await onStep({ question }); continue; }
      const answer = question.kind === "rates" ? await _askRates(question, run) : await _askPrice(question, run);
      await onStep({ question, ...answer });
    }
    return { requests: run.requests, ended: run.ended };
  }

  /** A wait of the page's run, which `stop` ends early, its timer put away. */
  const _wait = (ms, stop) => new Promise(done => {
    const end = () => { clearTimeout(timer); stop?.removeEventListener("abort", end); done(); };
    const timer = setTimeout(end, ms);
    stop?.addEventListener("abort", end);
  });

  /** An answer as the page's run keeps it: the rows or the rates, or why there are none. */
  function _kept({ rows, rates, refused, ended, unsent }) {
    if(rows) return { rows };
    if(rates) return { rates };
    if(refused !== undefined) return { reason: "refused", message: refused };
    if(ended) return { reason: ended === "limit" ? "limited" : "wrong_key" };
    return { reason: unsent ? "unsent" : "stopped" };
  }

  /**
   * Whether a refusal is asked once more at the end of a run: that of the rates, and of a price question the service's failing
   * (`service`) while the run goes on. The others stand: an unknown symbol and a plan which does not reach it are refused
   * again, and each question asked uses one of the day's; the limit and the key end the run; a refusal for asking too fast was waited
   * out and asked once already.
   */
  const _again = ({ question, message }, run) =>
    question.kind === "rates" || (message === "service" && !run.ended);

  /**
   * The page's run over a list of `PriceHistory.gaps`: the questions go out as in
   * `download`, with the wallet's key and no stored answers, while the wallet stays as
   * it is. After the list, each question which was refused and may be (`_again`) is asked
   * once more, in the list's order; a stop or a failure ends the asking, this second round too.
   * The answer or the refusal which comes then takes the first one's place; without either, the first
   * refusal stays. At the end, once, also after a stop, the limit, the key refused or a question which
   * failed, all that came goes into `data` (`PriceHistory.takeAll`), but only while it
   * is still the open wallet. Nothing is saved: that is the caller's.
   *
   * `onStep` is waited for, and told of the list's entries in their order, then of those
   * asked once more:
   * - `{question, wait}` before a request goes out, `wait` the milliseconds to wait before the question
   *   is asked once more (a refusal for asking too fast), 0 for none;
   * - `{question, outcome, message?}` once for every entry, and once more after each
   *   `wait` of the second round: "answered", or the reason why there is no answer, as
   *   the question stands then.
   * An error `onStep` throws ends the asking as a question which fails does.
   *
   * The reasons: "skipped" (an entry with `skip`), "refused" (`message`: the go-between's word, a rates
   * refusal's HTTP status), "limited" and "wrong_key" (not asked, as the limit or the key was refused), "unsent"
   * (it holds what may not be sent), "no_key", "stopped" (given up or not asked, as `signal`
   * aborted), "failed" (`message`: why), "unasked" (after a failure); in the result also "replaced"
   * (answered, but another wallet is open).
   * @param {object} data      the open wallet
   * @param {object[]} list    `PriceHistory.gaps(data).list`
   * @param {object} [options]
   * @param {() => object} [options.current]  the open wallet, asked at the end
   * @param {(step: object) => any} [options.onStep]
   * @param {AbortSignal} [options.signal]  stops the run
   * @param {(ms: number, signal?: AbortSignal) => Promise<void>} [options.pause]  how to wait
   * @returns {Promise<{answers: Array<{question:object, result?:object, reason?:string, message?:string, again?:true}>,
   *   requests:number, ended:?string, stopped:boolean, failed:?string, replaced:boolean, changed:boolean}>}
   *   `answers` an entry of the list each, `result` that of `takePrices` or `takeRates`,
   *   `again` when what it holds came of asking once more; `requests` those sent to the
   *   price service; `ended` `"limit"` or `"key"` when that was refused; `changed` whether `data` is another
   */
  async function fetchPrices(data, list, { current = () => data, onStep = () => {}, signal, pause = _wait } = {}) {
    const key = data.settings.price_api_key;
    const run = { key, pause, stop: signal, requests: 0, ended: null,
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
    // the second round: what was refused and may be goes out once more, as a failing may pass in a while
    for(const [i, { question, reason, message }] of came.entries()) {
      if(signal?.aborted || failed !== null) break;
      if(reason !== "refused" || !_again({ question, message }, run)) continue;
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
    return { answers, requests: run.requests, ended: run.ended, stopped: !!signal?.aborted, failed, replaced, changed };
  }

  // ---------------------------------------------------------------- one question at a click

  /** The text of a search as it goes: in one normal form and trimmed, when the go-between would take it, else null. */
  function _searchText(text) {
    if(typeof text !== "string") return null;
    const s = text.normalize("NFC").trim();
    return TEXT.test(s) && WORD.test(s) && !s.includes("..") ? s : null;
  }

  /** What a click's question gives when it fails before an answer: the run's words, with the stop and a failure among them. */
  const _outcome = (got) => got === STOPPED ? { refused: "stopped" } : got;

  /**
   * A one-question run of a click: the go-between's refusals as words, a stop and a failure (`{refused: "failed", message}`,
   * the key blanked out of it) as `{refused}` too. Nothing is thrown, nothing is kept, nothing is written to a wallet.
   */
  async function _once(question, send, { key, signal, pause = _wait, onWait }) {
    const run = { key, pause, stop: signal, requests: 0, ended: null, ready: (_, wait) => wait ? onWait?.(wait) : undefined };
    try { return _outcome(await _roundTrip(question, run, send)); }
    catch(e) { return { refused: "failed", message: _hide(e?.message ?? e, key).slice(0, 160) }; }
  }

  /** A paper's name as it is shown: no control or invisible character, spaces collapsed, at most `NAME_MAX` characters. */
  const _name = (v) => [...(typeof v === "string" ? v : "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim()]
    .slice(0, NAME_MAX).join("").trim();

  /**
   * The rows of a search worth showing, of an answer's body: those of a share or a fund on an exchange of `Listings` which quotes in
   * that exchange's currency, with a symbol which may be sent and a name; EODHD's order, a symbol once. `skipped` counts the rows of
   * a share or a fund on an exchange the table lacks. Null where the body is no list.
   */
  function _found(body, key) {
    const list = Array.isArray(body) ? _clean(body, key) : null;
    if(!list) return null;
    const rows = [];
    let skipped = 0;
    for(const r of list) {
      if(!r || typeof r !== "object" || !TYPES.includes(r.type)) continue;
      const exchange = Listings.byCode(r.exchange);
      if(!exchange) { skipped++; continue; }
      const symbol = typeof r.code === "string" ? `${r.code}.${exchange.code}` : "";
      const name = _name(r.name);
      if(r.currency !== exchange.currency || !PriceHistory.isSymbol(symbol) || !name || rows.some(x => x.symbol === symbol)) continue;
      // a close is told with its day or not at all
      const close = PriceHistory.isPrice(r.close) && Dates.isDay(r.day);
      rows.push({ symbol, ticker: Xtb.tickerOf(symbol), name, exchange: exchange.code, currency: exchange.currency,
        etf: r.type === "ETF", receipt: RECEIPT.test(name), close: close ? r.close : null, day: close ? r.day : null });
    }
    return { rows, skipped };
  }

  /**
   * A search for a paper: the text (a name or a ticker, 1 to 40 letters, digits, spaces, dots, ampersands and hyphens) goes to
   * EODHD through the go-between with the key, one question of the day's, and what comes back is cut down to what the app can
   * hold (`_found`). A refusal is `{refused}` with the go-between's word (`key`, `limit`, `symbol`, `plan`, `service`, `origin`,
   * `pace`), or `text` (the text is none: nothing is asked), `unsent` (there is no go-between: nothing is asked), `stopped` or
   * `failed` (with `message`). A refusal for asking too fast is waited out once, as in a run of prices.
   * @param {string} text
   * @param {object} options
   * @param {string} options.key  of the price service
   * @param {AbortSignal} [options.signal]  gives the question up
   * @param {(ms: number) => Promise<void>} [options.pause]  how to wait
   * @param {(ms: number) => any} [options.onWait]  told of a wait before it begins
   * @returns {Promise<{rows: Array<{symbol:string, ticker:string, name:string, exchange:string, currency:string, etf:boolean,
   *   receipt:boolean, close:?number, day:?string}>, skipped:number} | {refused:string, message?:string}>}
   */
  async function search(text, { key, signal, pause, onWait } = {}) {
    const asked = _searchText(text);
    if(asked === null) return { refused: "text" };
    if(proxy().address === "") return { refused: "unsent" };
    if(!key) return { refused: "key" };
    if(_holds(asked, key)) return { refused: "text" };
    const got = await _once({ text: asked }, _sendSearch, { key, signal, pause, onWait });
    if(got.refused) return got;
    return _found(got.body, key) ?? { refused: "service" };
  }

  /**
   * Why the last close is of an earlier day than the one asked: a Saturday or a Sunday had no session; today and yesterday, a weekday, may
   * not be closed yet where the service has its close later; any earlier weekday had no session (a holiday of the exchange).
   * @returns {"weekend"|"not_yet"|"no_session"}
   */
  function _gap(asked, today) {
    if([0, 6].includes(Dates.weekday(asked))) return "weekend";
    return asked >= Dates.addDays(today, -1) ? "not_yet" : "no_session";
  }

  /**
   * The close of a paper on a day, for a purchase on a day past: of that day, else of the last session before it (the day
   * itself may have had none), with the day it is from. One question, one of the day's, asking from `CLOSE_LOOKBACK` days
   * before. A metal's close goes through `PriceHistory.keptPrice` as every price does: in cents first, then divided by `units`.
   * Nothing is kept or written to a wallet. A refusal is `{refused}` as in `search`, with `unsent` for a symbol or a day which may
   * not be sent, and `none` where the service has no close up to that day (`first`: the first day it has one from, or null
   * for none at all): a free key reaches a year back only.
   * @param {string} symbol
   * @param {string} day
   * @param {object} options  as `search`'s, and:
   * @param {boolean} [options.metal]
   * @param {number} [options.units]  the instrument's `quote_units`
   * @param {string} [options.on]  the day which is today (the real one by default)
   * @returns {Promise<{close:number, day:string, why?:string} | {refused:string, first?:?string, message?:string}>}
   *   of the day asked, or `why` it is not: `weekend`, `not_yet` (today or yesterday, a weekday) or `no_session` (see `_gap`)
   */
  async function closeOn(symbol, day, { key, signal, pause, onWait, metal = false, units = 1, on = null } = {}) {
    const question = { symbol, since: Dates.isDay(day) ? Dates.addDays(day, -CLOSE_LOOKBACK) : "" };
    if(!_sendable(question, key)) return { refused: "unsent" };
    if(!key) return { refused: "key" };
    const got = await _once(question, _send, { key, signal, pause, onWait });
    if(got.refused) return got;
    const rows = _rows(got.body, key);
    if(!rows) return { refused: "service" };
    const closes = rows.map(([d, , c]) => [d, PriceHistory.keptPrice(c, metal, units)])
      .filter(([d, c]) => Dates.isDay(d) && ![0, 6].includes(Dates.weekday(d)) && PriceHistory.isPrice(c)).sort((a, b) => a[0] < b[0] ? -1 : 1);
    const last = closes.filter(([d]) => d <= day).at(-1);
    if(!last) return { refused: "none", first: closes[0]?.[0] ?? null };
    return last[0] === day ? { close: last[1], day: last[0] } : { close: last[1], day: last[0], why: _gap(day, on ?? Dates.today()) };
  }

  return { services, proxy, outline, fetchFx, rateOf, download, fetchPrices, search, closeOn };
})();
