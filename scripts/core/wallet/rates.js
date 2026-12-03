// scripts/core/wallet/rates.js
//
// Exchange rates, in units of currency per 1 EUR (USD: 1.0943, PLN: 4.48): what counts
// as one and which may be taken from outside, their save, the currencies they give the
// wallet and which of them have a code, and an amount from a currency into EUR and back.

const Rates = (() => {
  // what the rate service may say a rate is: beyond these no currency is worth a euro's like
  const LEAST_QUOTE = 0.000001, MOST_QUOTE = 1000000;

  /** The wallet's currencies: the euro, and those with a rate. */
  const currencies = (data) => ["EUR", ...Object.keys(data.settings.fx)];

  /** Whether a currency's name is a three-letter code, the only name a rate is asked for under. */
  const isCode = (name) => /^[A-Z]{3}$/.test(name);

  /** Whether a value is an exchange rate: a number above 0, one written as text too. */
  const isRate = (v) => Base.isNumeric(v) && Number(v) > 0;

  /**
   * Whether a value may be taken as a rate from the rate service: a rate from 0.000001
   * to 1000000. One near 0 would make an amount in its currency worth more than any number.
   */
  const isQuote = (v) => isRate(v) && Number(v) >= LEAST_QUOTE && Number(v) <= MOST_QUOTE;

  /** How many units of a currency a euro buys; an error for a currency with no rate. */
  function of(data, currency) {
    if(currency === "EUR") return 1;
    const rate = data.settings.fx[currency];
    if(!rate) throw new Error(Texts.tr(data, "err_fx_missing", { currency }));
    return Number(rate);
  }

  /** An amount in a currency as an amount in EUR. */
  const toEur = (data, amount, currency) => Number(amount) / of(data, currency);

  /** An amount in EUR as an amount of a currency. */
  const fromEur = (data, amount, currency) => Number(amount) * of(data, currency);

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

  return { currencies, isCode, isRate, isQuote, of, toEur, fromEur, save };
})();
