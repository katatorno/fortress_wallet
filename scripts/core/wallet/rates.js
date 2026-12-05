// scripts/core/wallet/rates.js
//
// Exchange rates, in units of currency per 1 EUR (USD: 1.0943, PLN: 4.48; the euro is the axis of every rate): what counts
// as one and which may be taken from outside, their save, a new currency, the currencies
// they give the wallet and which of them have a code, a currency taken out again, the rate
// of a day (the one stored for it, as units of a currency for 1 of the base currency) and an
// amount from a currency into the wallet's base currency and back.

const Rates = (() => {
  /** The currencies a wallet may count in, its base currency (`settings.base_currency`): the euro, the dollar and the zloty. */
  const BASES = ["EUR", "USD", "PLN"];
  // what the rate service may say a rate is: beyond these no currency is worth a euro's like
  const LEAST_QUOTE = 0.000001, MOST_QUOTE = 1000000;
  const HOLDERS_SHOWN = 4; // how many of what holds a currency a refusal to take it out names

  /** The wallet's currencies: the euro, and those with a rate. */
  const currencies = (data) => ["EUR", ...Object.keys(data.settings.fx)];

  /** The currency the wallet counts in, chosen when it was begun: one of `BASES`, the euro for a wallet which does not name one. */
  const base = (data) => Texts.base(data);

  /** Whether a currency's name is a three-letter code, the only name a rate is asked for under. */
  const isCode = (name) => /^[A-Z]{3}$/.test(name);

  /** Whether a value is an exchange rate: a number above 0, one written as text too. */
  const isRate = (v) => Base.isNumeric(v) && Number(v) > 0;

  /**
   * Whether a value may be taken as a rate from the rate service: a rate from 0.000001
   * to 1000000. One near 0 would make an amount in its currency worth more than any number.
   */
  const isQuote = (v) => isRate(v) && Number(v) >= LEAST_QUOTE && Number(v) <= MOST_QUOTE;

  /** How many units of a currency a euro buys (the rate of the wallet, the axis of which is the euro); an error for a currency with no rate. */
  function of(data, currency) {
    if(currency === "EUR") return 1;
    const rate = data.settings.fx[currency];
    if(!rate) throw new Error(Texts.tr(data, "err_fx_missing", { currency }));
    return Number(rate);
  }

  /**
   * How a currency's rate on a day is found, the days of the stored rates sorted once: the rate (units per 1 EUR) stored for
   * the day, or for the last day before it, or, where none comes before, for the first after it; the rate of today (`of`)
   * where the stored rates (those of the day found) lack the currency, where there is no day, and for `today` and any day
   * after it; 1 for the euro. What it gives is that rate over the rate of the base currency of the same day (the cross
   * rate: units of the currency for 1 unit of the base), and 1 for the base currency itself; with the euro as the base it is
   * the stored rate. Many days of one wallet are asked of the one it gives.
   * @returns {(currency:string, day:?string, today?:string) => number}
   */
  function rater(data) {
    const fxDates = Object.keys(data.fx_history).sort();
    const own = base(data);
    const perEuro = (currency, day, today) => {
      if(currency === "EUR") return 1;
      const on = Base.isBlank(day) ? null : Dates.parse(day);
      const stored = on !== null && on < today && fxDates.length ? Base.asOf(data.fx_history, fxDates, on) : null;
      return Number(stored?.[currency]) || of(data, currency);
    };
    return (currency, day, today = Dates.today()) => currency === own ? 1 : perEuro(currency, day, today) / perEuro(own, day, today);
  }

  /**
   * How many units of a currency one unit of the base currency cost on a day: 1 for the base currency; else the rate stored
   * (`fx_history`) for the day or for the last day before it, and where none comes before, for the first after it, over
   * that of the base currency (the euro's is 1), the current rate (`of`) for a currency whose stored rates have none, where
   * no day is given, and for `today` (the day of today without one) and every day after it. An error where a currency has
   * no rate at all, as `of`.
   * @param {string} currency
   * @param {?string} day
   * @param {string} [today]
   * @returns {number}
   */
  const on = (data, currency, day, today = Dates.today()) => rater(data)(currency, day, today);

  /** An amount in a currency as an amount in the wallet's base currency: itself for the base currency, no division. */
  function toBase(data, amount, currency) {
    const own = base(data);
    return currency === own ? Number(amount) : Number(amount) / of(data, currency) * of(data, own);
  }

  /** An amount in the wallet's base currency as an amount of a currency: itself for the base currency, no multiplication. */
  function fromBase(data, amount, currency) {
    const own = base(data);
    return currency === own ? Number(amount) : Number(amount) / of(data, own) * of(data, currency);
  }

  /**
   * Saves exchange rates, each of a currency the wallet has a rate for. All are checked
   * before any is written; throws Rules.RuleError, which names the currency, and leaves
   * the data as it was.
   * @param {Object<string, any>} rates  currency → units per 1 EUR
   */
  function save(data, rates) {
    const checked = Object.entries(rates).map(([currency, rate]) => {
      if(!Object.hasOwn(data.settings.fx, currency)) {
        throw new Rules.RuleError("err_value_choice", { field: `${currency} · ${Texts.tr(data, "col_currency")}` });
      }
      if(!isRate(rate)) throw new Rules.RuleError("err_rate", { currency });
      return [currency, Number(rate)];
    });
    for(const [currency, rate] of checked) data.settings.fx[currency] = rate;
  }

  /**
   * A new currency of the wallet, with its rate: `code` is three letters, written in capitals ("chf" is CHF), not EUR, not
   * the base currency and not a currency the wallet has (the base currency is always one: it is refused as held; what is typed is trimmed by the form, not here); `rate` is a number above 0, text too, as `save`
   * takes it. From then on it is a currency of the wallet like any other (an account, an instrument, a rate saved, an
   * import). Throws Rules.RuleError and leaves the data as it was.
   * @param {string} code
   * @param {any} rate  units per 1 EUR
   * @returns {string} the code the currency is saved under
   */
  function add(data, code, rate) {
    if(typeof code !== "string" || !/^[A-Za-z]{3}$/.test(code)) throw new Rules.RuleError("err_currency_code", { code: typeof code === "string" ? code : "" });
    const currency = code.toUpperCase();
    if(currencies(data).includes(currency)) throw new Rules.RuleError("err_currency_held", { currency });
    if(!isRate(rate)) throw new Rules.RuleError("err_rate", { currency });
    data.settings.fx[currency] = Number(rate);
    return currency;
  }

  /**
   * A currency taken out of the wallet: its rate, the rates of it stored for past days (`fx_history`), and its code among the
   * currencies `fx_asked` remembers asking about, so that the next download does not ask for it and one added again is asked
   * about from the start. A day of `fx_history` which held only that currency stays, empty: the rates of the others are
   * looked up as before. Refused for the euro, for the base currency, for a currency the wallet does not have, and for one something is in: an
   * instrument (its own currency, the one its price was paid in, or the one the price of one of its transactions is in) or an
   * account; the refusal names what holds it. Throws
   * Rules.RuleError and leaves the data as it was.
   * @param {string} code
   */
  function remove(data, code) {
    if(code === "EUR") throw new Rules.RuleError("err_currency_euro");
    if(code === base(data)) throw new Rules.RuleError("err_currency_base", { currency: code });
    if(typeof code !== "string" || !Object.hasOwn(data.settings.fx, code)) throw new Rules.RuleError("err_currency_none", { currency: String(code) });
    const holders = [...new Set([
      ...data.assets.filter(a => a.currency === code || a.paid_currency === code || data.transactions.some(t => t.asset_id === a.id && t.currency === code)).map(a => a.name),
      ...data.cash.filter(c => (c.currency || "EUR") === code).map(c => c.name),
    ])];
    if(holders.length) {
      const shown = holders.slice(0, HOLDERS_SHOWN).join(", ") + (holders.length > HOLDERS_SHOWN ? ` (+${holders.length - HOLDERS_SHOWN})` : "");
      throw new Rules.RuleError("err_currency_in_use", { currency: code, holders: shown });
    }
    delete data.settings.fx[code];
    for(const rates of Object.values(data.fx_history)) delete rates[code];
    if(data.fx_asked) data.fx_asked.currencies = data.fx_asked.currencies.filter(c => c !== code);
  }

  return { BASES, currencies, base, isCode, isRate, isQuote, of, rater, on, toBase, fromBase, save, add, remove };
})();
