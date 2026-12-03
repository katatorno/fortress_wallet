// scripts/core/wallet/start.js
//
// A wallet which holds nothing yet, for a project begun in the page: the language, the categories chosen
// (each with one bucket of its name, their targets brought to 100) and a budget of 0, as the categories are
// brought into a wallet by the settings; and what such a wallet holds as it is filled in.

const Start = (() => {
  /** The wallet's budget a new one begins at: nothing to cover, nothing earned, no fund aimed at. */
  const BUDGET = { emergency_target: 0, monthly_expenses: 0, net_income: 0 };

  /** The text of a key in `language`, the default one where the app has no such language. */
  const _text = (language, key) => Texts.tr({ settings: { language: Object.hasOwn(I18N.languages(), language) ? language : I18N.DEFAULT } }, key);

  /**
   * The share each of the categories gets of 100: their known targets over their sum, in whole percents, and what
   * the rounding leaves over (or takes) on the first.
   * @param {string[]} ids  known categories
   * @returns {number[]}
   */
  function _shares(ids) {
    const known = Categories.defaults();
    const total = ids.reduce((sum, id) => sum + known[id].target_pct, 0);
    const shares = ids.map(id => Math.round(known[id].target_pct / total * 100));
    if(shares.length) shares[0] += 100 - shares.reduce((sum, x) => sum + x, 0);
    return shares;
  }

  /**
   * A wallet which holds nothing: in `language`, with the categories of `categories` (those the app knows, in the
   * app's order whatever the order of the list; all of them without a list, none with an empty one), each bought or
   * not as the app knows it and with a bucket of its name in that language, its target the app's known one brought
   * to 100 over the chosen ones in whole percents (the first gets what the rounding leaves over), no instrument,
   * account, transaction or loan, a budget of 0, and every other setting as a wallet of the format has it. The
   * categories come in as the settings bring a category in (`Settings.save`): there is one rule for it. Throws
   * Rules.RuleError for a language or a category the app does not know, one given twice, and anything but a list.
   * @param {string} language
   * @param {string[]} [categories]  ids of known categories
   * @returns {object} a new wallet
   */
  function fresh(language, categories = Categories.ids) {
    if(!Object.hasOwn(I18N.languages(), language)) {
      throw new Rules.RuleError("err_value_choice", { field: _text(language, "set_language") });
    }
    const field = _text(language, "col_category");
    if(!Array.isArray(categories)) throw new Rules.RuleError("err_value_choice", { field });
    const chosen = Categories.ids.filter(id => categories.includes(id));
    for(const [i, id] of categories.entries()) {
      if(!Categories.ids.includes(id)) throw new Rules.RuleError("err_value_choice", { field });
      if(categories.indexOf(id) !== i) throw new Rules.RuleError("err_start_twice", { category: _text(language, Categories.nameKey(id)) });
    }
    const data = WalletFile.normalize({ version: WalletFile.FORMAT });
    data.categories = {};
    data.settings.language = language;
    const known = Categories.defaults(), shares = _shares(chosen);
    Settings.save(data, { settings: BUDGET, categories: chosen.map((id, i) => ({ category: id, held: true, target_pct: shares[i], buy: known[id].buy })) });
    return data;
  }

  /**
   * What a wallet holds: `categories` its categories in order, each with the number of its `instruments` (sold out
   * ones too), `accounts`, `transactions`, `empty` when it holds no instrument, no account and no transaction, and
   * `net_worth` in EUR.
   * @returns {{categories:Array<{category:string, instruments:number}>, accounts:number, transactions:number, empty:boolean, net_worth:number}}
   */
  function contents(data) {
    const categories = Object.keys(data.categories).map(category => ({ category, instruments: data.assets.filter(a => a.category === category).length }));
    return { categories, accounts: data.cash.length, transactions: data.transactions.length,
      empty: !data.assets.length && !data.cash.length && !data.transactions.length, net_worth: Valuation.summary(data).net_worth };
  }

  return { fresh, contents };
})();
