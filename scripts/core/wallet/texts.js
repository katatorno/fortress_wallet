// scripts/core/wallet/texts.js
//
// Texts, numbers and amounts of money in the wallet's language (the amounts in its base currency), and the names there of
// categories, roles, repayment modes and transaction types.

const Texts = (() => {
  /** The language of a wallet. */
  const lang = (data) => data?.settings?.language || I18N.DEFAULT;
  /** The currency a wallet counts in, its base currency: the euro for a wallet which does not name one (`Rates.BASES` lists the three). */
  const base = (data) => data?.settings?.base_currency || "EUR";
  /** The text of a key in the wallet's language, its `{placeholders}` filled from `vars`; `{currency}` is the base currency unless `vars` name another. */
  const tr = (data, key, vars) => I18N.t(lang(data), key, { currency: base(data), ...vars });
  /** An amount in the wallet's base currency as written in its language. */
  const money = (data, x, dec = 0) => I18N.money(lang(data), x, dec, base(data));
  /** A number as written in the wallet's language. */
  const num = (data, x, dec = 0) => I18N.number(lang(data), x, dec);

  /** An amount in a currency, as a cash account holds it: the base currency as `money`, others with their code. */
  function amount(data, x, currency = base(data), dec = 2) {
    if(currency === base(data)) return money(data, x, dec);
    const text = num(data, x, dec);
    return text === "–" ? text : `${text} ${currency}`;
  }

  /** The price of one unit in a currency: two places, more only where the price has them (up to four): "25,00 €", "0,1234 €". */
  const price = (data, x, currency = base(data)) => amount(data, x, currency, I18N.places(x, 2, 4));
  /** A quantity with no zero at the end it does not need (up to four places): "2", "0,5", "2,25". */
  const count = (data, x) => num(data, x, I18N.places(x, 0, 4));
  /** A quantity as a message writes it: `count`, and after it the unit where the paper is counted in another than the piece ("10 g"). */
  const quantity = (data, x, unit) => count(data, x) + (unit && unit !== "pcs" ? " " + unit : "");

  // the key of the text of each role, repayment mode and transaction type
  const ROLES = { emergency: "role_emergency", prepay: "role_prepay", home: "role_home", other: "role_other" };
  const MODES = { reduce_term: "mode_reduce_term", reduce_payment: "mode_reduce_payment" };
  const TYPES = { buy: "tx_buy", sell: "tx_sell", adjust: "tx_adjust" };
  /** The text a table gives for `id`, the id itself where it has none. */
  const _named = (data, table, id) => Object.hasOwn(table, id) ? tr(data, table[id]) : id;

  /** The name of a category: a known one in the wallet's language, any other by its id. */
  function categoryLabel(data, cat) {
    const key = Categories.nameKey(cat);
    return key ? tr(data, key) : cat;
  }
  /** The name of a cash account: its own, its id where it has none (or where the wallet has no such account). */
  const accountLabel = (data, id) => String(data.cash.find(a => a.id === id)?.name || id);
  /** The name of a cash account's role in the wallet's language. */
  const roleLabel = (data, role) => _named(data, ROLES, role);
  /** The name of a way of prepaying in the wallet's language. */
  const modeLabel = (data, mode) => _named(data, MODES, mode);
  /** The name of a type of transaction in the wallet's language. */
  const txLabel = (data, tx) => _named(data, TYPES, tx);

  return { lang, base, tr, money, num, amount, price, count, quantity, categoryLabel, accountLabel, roleLabel, modeLabel, txLabel };
})();
