// scripts/core/wallet/start.js
//
// A wallet which holds nothing yet, for a project begun in the page: the language, the categories chosen
// (each with one bucket of its name, their targets brought to 100) and a budget of 0, as the categories are
// brought into a wallet by the settings; the change of that set of categories in place; and what such a
// wallet holds as it is filled in.

const Start = (() => {
  /** The wallet's budget a new one begins at: nothing to cover, nothing earned, no fund aimed at. */
  const BUDGET = { emergency_target: 0, monthly_expenses: 0, net_income: 0 };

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
   * The known categories of a list in the app's order, whatever the order of the list. Throws Rules.RuleError for
   * anything but a list, for a category the app does not know and for one given twice; the texts are in the language
   * of `data`.
   * @param {object} data
   * @param {any} categories
   * @returns {string[]}
   */
  function _chosen(data, categories) {
    const field = Texts.tr(data, "col_category");
    if(!Array.isArray(categories)) throw new Rules.RuleError("err_value_choice", { field });
    for(const [i, id] of categories.entries()) {
      if(!Categories.ids.includes(id)) throw new Rules.RuleError("err_value_choice", { field });
      if(categories.indexOf(id) !== i) throw new Rules.RuleError("err_start_twice", { category: Texts.categoryLabel(data, id) });
    }
    return Categories.ids.filter(id => categories.includes(id));
  }

  /**
   * Makes the known categories of the wallet those of `categories` (known ones, any order; all of them without a
   * list, none with an empty one), in place, as the settings do it (`Settings.save`): one the wallet lacks comes in,
   * as the last, with a bucket of its name, bought or not as the app knows it, and one the list lacks goes out with
   * its buckets, only where no instrument is of it or stands in them. Afterwards the known categories stand in the app's
   * order, before any other, and their targets are the app's known ones brought to 100 over them in whole percents (the
   * first gets what the rounding leaves over); a category which stays is bought or not as it was. Everything else is
   * as it was: instruments, accounts, transactions, the budget, the currencies, the buckets which stay. The set the wallet
   * has already changes nothing, the targets neither. Throws Rules.RuleError for anything but a list, a category the app
   * does not know, one given twice and a category which cannot go, and then leaves the wallet as it was.
   * @param {object} data
   * @param {string[]} [categories]  ids of known categories
   * @returns {boolean} whether the wallet changed
   */
  function keep(data, categories = Categories.ids) {
    const chosen = _chosen(data, categories);
    const held = Categories.ids.filter(id => Object.hasOwn(data.categories, id));
    if(chosen.join() === held.join()) return false;
    const known = Categories.defaults(), shares = _shares(chosen);
    Settings.save(data, { categories: [
      ...held.filter(id => !chosen.includes(id)).map(category => ({ category, held: false })),
      ...chosen.map((category, i) => ({ category, held: true, target_pct: shares[i],
        buy: Object.hasOwn(data.categories, category) ? data.categories[category].buy : known[category].buy })),
    ] });
    const own = data.categories;
    data.categories = Object.fromEntries([...chosen.map(id => [id, own[id]]),
      ...Object.entries(own).filter(([id]) => !Categories.ids.includes(id))]);
    return true;
  }

  /**
   * A wallet which holds nothing: in `language`, with the categories of `categories` (those the app knows, in the
   * app's order whatever the order of the list; all of them without a list, none with an empty one), each bought or
   * not as the app knows it and with a bucket of its name in that language, its target the app's known one brought
   * to 100 over the chosen ones in whole percents (the first gets what the rounding leaves over), no instrument,
   * account, transaction or loan, a budget of 0, and every other setting as a wallet of the format has it. It is a
   * wallet of the format with no category, to which the budget is saved and the categories are brought as `keep` does:
   * there is one rule for it. Throws Rules.RuleError for a language the app does not know or which is no text, for a
   * category the app does not know, for one given twice, and for anything but a list.
   * @param {string} language
   * @param {string[]} [categories]  ids of known categories
   * @returns {object} a new wallet
   */
  function fresh(language, categories = Categories.ids) {
    if(typeof language !== "string" || !Object.hasOwn(I18N.languages(), language)) {
      throw new Rules.RuleError("err_value_choice", { field: Texts.tr({ settings: { language: I18N.DEFAULT } }, "set_language") });
    }
    const data = WalletFile.normalize({ version: WalletFile.FORMAT });
    data.categories = {};
    data.settings.language = language;
    Settings.save(data, { settings: BUDGET });
    keep(data, categories);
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

  return { fresh, keep, contents };
})();
