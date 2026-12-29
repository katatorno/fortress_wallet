// scripts/core/wallet/start.js
//
// A wallet which holds nothing yet, for a project begun in the page: the language, the currency it counts in, the categories chosen
// (each with one bucket of its name, their targets brought to 100), the parts it keeps (the cash accounts, the home and the loan) and a
// budget of 0, as the categories are brought into a wallet by the settings; the change of that set of categories and parts in place,
// and of the base currency, which is chosen once, before the wallet holds anything; what such a wallet holds as it is filled in, with what
// the prices of its instruments say (how many have none, how many the price service can be asked about); and what the project lacks of
// what the app knows.

const Start = (() => {
  /** The wallet's budget a new one begins at: nothing to cover, nothing earned, no fund aimed at. */
  const BUDGET = { emergency_target: 0, monthly_expenses: 0, net_income: 0 };

  /**
   * The rate a wallet is given for a base currency other than the euro until the rates are downloaded (units per 1 EUR): near
   * the real one, so that the file opens, and no more than a substitute, which a download of the rates replaces.
   */
  const SUBSTITUTE_RATES = { USD: 1.1, PLN: 4.3 };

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
   * The plan a wallet has once its categories are `chosen`, as the rows `Settings.savePlan` takes: the chosen categories in the plan
   * (one which stays and is outside the plan stays outside it, with a target of 0) have the known shares of 100, bought as they were or,
   * for one which comes in, as the app knows it. What else is in the plan (a category of the wallet's own, an account) is not in the rows:
   * it stays as it is and is no part of the sum.
   * @param {object} data
   * @param {string[]} chosen  known categories in the app's order
   * @returns {object[]}
   */
  function _plan(data, chosen) {
    const known = Categories.defaults(), has = (id) => Object.hasOwn(data.categories, id);
    const aimed = chosen.filter(id => !has(id) || data.categories[id].in_plan !== false);
    const shares = _shares(aimed);
    return chosen.map(id => ({ kind: "category", id, in_plan: aimed.includes(id), target_pct: aimed.includes(id) ? shares[aimed.indexOf(id)] : 0,
      buy: has(id) ? data.categories[id].buy : known[id].buy }));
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
   * first gets what the rounding leaves over); a category which stays is bought or not as it was. The parts the project
   * keeps (`Parts.keep`: one rule for both) become those of `parts` (all of them without a list, none with an empty one): one which
   * leaves must hold nothing. Everything else is as it was: instruments, accounts, transactions, the budget, the currencies, the buckets
   * which stay. The set the wallet has already changes nothing, the targets neither. Throws Rules.RuleError for anything but a list, a
   * category the app does not know, one given twice and a category which cannot go, for the same of the parts and for a part which holds
   * something, and then leaves the wallet as it was.
   * @param {object} data
   * @param {string[]} [categories]  ids of known categories
   * @param {string[]} [parts]  ids of known parts
   * @returns {boolean} whether the wallet changed
   */
  function keep(data, categories = Categories.ids, parts = Parts.ids) {
    const chosen = _chosen(data, categories);
    const wanted = Parts.chosen(data, parts); // every refusal is met before anything changes
    const held = Categories.ids.filter(id => Object.hasOwn(data.categories, id));
    if(chosen.join() === held.join()) return Parts.keep(data, wanted);
    Settings.save(data, {
      categories: [
        ...held.filter(id => !chosen.includes(id)).map(category => ({ category, held: false })),
        ...chosen.map(category => ({ category, held: true })),
      ],
      plan: _plan(data, chosen),
    });
    const own = data.categories;
    data.categories = Object.fromEntries([...chosen.map(id => [id, own[id]]),
      ...Object.entries(own).filter(([id]) => !Categories.ids.includes(id))]);
    Parts.keep(data, wanted);
    return true;
  }

  /**
   * A wallet which holds nothing: in `language`, with the categories of `categories` (those the app knows, in the
   * app's order whatever the order of the list; all of them without a list, none with an empty one), each bought or
   * not as the app knows it and with a bucket of its name in that language, its target the app's known one brought
   * to 100 over the chosen ones in whole percents (the first gets what the rounding leaves over), no instrument,
   * account, transaction or loan, a budget of 0, and every other setting as a wallet of the format has it. It is a
   * wallet of the format with no category, to which the budget is saved and the categories are brought as `keep` does:
   * there is one rule for it. It keeps the parts of `parts` (the cash accounts, the home and the loan: both without a list, none with
   * an empty one). The base currency is `base`, one of `Rates.BASES` (the euro without one): another than the euro
   * has a substitute rate (`base` gives it, as it does to a wallet it changes). Throws Rules.RuleError for a language the app
   * does not know or which is no text, for a base currency which is none of the three, for a category the app does not know,
   * for one given twice, for anything but a list, and the same of the parts.
   * @param {string} language
   * @param {string[]} [categories]  ids of known categories
   * @param {string} [currency]  the base currency, "EUR", "USD" or "PLN"
   * @param {string[]} [parts]  ids of known parts
   * @returns {object} a new wallet
   */
  function fresh(language, categories = Categories.ids, currency = "EUR", parts = Parts.ids) {
    if(typeof language !== "string" || !Object.hasOwn(I18N.languages(), language)) {
      throw new Rules.RuleError("err_value_choice", { field: Texts.tr({ settings: { language: I18N.DEFAULT } }, "set_language") });
    }
    const data = WalletFile.normalize({ version: WalletFile.FORMAT });
    data.categories = {};
    data.settings.language = language;
    Settings.save(data, { settings: BUDGET });
    base(data, currency);
    keep(data, categories, parts);
    return data;
  }

  /**
   * Whether a wallet holds nothing yet which is counted in its base currency: no instrument or transaction, no number of the budget,
   * and no part holds anything (`Parts.holds`: an account or a movement, an amount of the home or of the loan, the payment of the
   * contract, an event).
   */
  function _holdsNothing(data) {
    return !data.assets.length && !data.transactions.length && Object.keys(BUDGET).every(k => !Number(data.settings[k]))
      && Parts.ids.every(id => !Parts.holds(data, id));
  }

  /**
   * Changes the base currency, the one the wallet counts in, in place: only while the wallet holds nothing (`contents` says
   * `empty`), as every amount in it is in that currency and none is converted. It is checked before anything is changed. A base
   * currency other than the euro needs a rate in `settings.fx`: it is given the substitute (`SUBSTITUTE_RATES`) unless it has a rate
   * which is not the default of a new wallet (one the rates of the service gave); the rate the base currency before it had, if
   * still the substitute, goes back to the default. The same currency changes nothing. Throws Rules.RuleError (`err_value_choice`)
   * for a currency which is none of `Rates.BASES`, and `err_base_held` for a wallet which holds something, and then changes nothing.
   * @param {string} currency  "EUR", "USD" or "PLN"
   * @returns {boolean} whether the wallet changed
   */
  function base(data, currency) {
    if(typeof currency !== "string" || !Rates.BASES.includes(currency)) {
      throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "set_base_currency") });
    }
    const was = Rates.base(data);
    if(currency === was) return false;
    if(!_holdsNothing(data)) throw new Rules.RuleError("err_base_held");
    const fx = data.settings.fx, usual = WalletFile.normalize({ version: WalletFile.FORMAT }).settings.fx;
    if(was !== "EUR" && fx[was] === SUBSTITUTE_RATES[was]) {
      if(Object.hasOwn(usual, was)) fx[was] = usual[was];
      else delete fx[was];
    }
    if(currency !== "EUR" && (!Object.hasOwn(fx, currency) || fx[currency] === usual[currency])) fx[currency] = SUBSTITUTE_RATES[currency];
    data.settings.base_currency = currency;
    return true;
  }

  /**
   * What the prices of the instruments held say, read from the positions (`Valuation.positions`), not from the instruments' own
   * `price`: an instrument is held when its quantity is above 0, and has a price when the position's is (a bond counted from its
   * rates has one, whatever the `price` it was entered with; a general bond entered at 0 has none). `first` is the first category
   * of the wallet which has an instrument the service can be asked about, the one the price window asks about first.
   * @param {Array<object>} positions  `Valuation.positions` as of one day
   * @param {object} data
   * @returns {{missing:number, askable:number, first:?string}}
   */
  function _prices(positions, data) {
    const held = positions.filter(p => p.quantity > 0);
    const askable = held.filter(p => PriceHistory.series(p) !== null);
    return { missing: held.filter(p => !(p.price > 0)).length, askable: askable.length,
      first: Object.keys(data.categories).find(c => askable.some(p => p.category === c)) ?? null };
  }

  /**
   * What a wallet holds: `categories` its categories in order, each with the number of its `instruments` (sold out ones too),
   * `instruments` the number of all of them, `parts` the parts the project keeps, `accounts`, `transactions`, `empty` when it holds
   * no instrument, no account, no transaction, no number of the budget, no amount of a home and none of a loan (the base currency
   * may then be changed), `net_worth` in the base currency, and `prices`, what the prices of the instruments held say as of `on`
   * (the shape is `_prices`').
   * @param {object} data
   * @param {?string} [on]  the day the prices hold on (today by default)
   * @returns {{categories:Array<{category:string, instruments:number}>, instruments:number, parts:string[], accounts:number,
   *   transactions:number, empty:boolean, net_worth:number, prices:object}}
   */
  function contents(data, on = null) {
    const categories = Object.keys(data.categories).map(category => ({ category, instruments: data.assets.filter(a => a.category === category).length }));
    const summary = Valuation.summary(data, on);
    return { categories, instruments: data.assets.length, parts: Parts.list(data), accounts: data.cash.length,
      transactions: data.transactions.length, empty: _holdsNothing(data), net_worth: summary.net_worth, prices: _prices(summary.positions, data) };
  }

  /**
   * What the project could still keep: the known categories the wallet lacks and the known parts it does not keep, each in the app's
   * order. It is the list the plus of the app offers, and an empty one when the project keeps everything the app knows.
   * @returns {{categories:string[], parts:string[]}}
   */
  function lacks(data) {
    return { categories: Categories.ids.filter(id => !Object.hasOwn(data.categories, id)), parts: Parts.ids.filter(id => !Parts.kept(data, id)) };
  }

  return { fresh, keep, base, contents, lacks };
})();
