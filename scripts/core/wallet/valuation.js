// scripts/core/wallet/valuation.js
//
// What the wallet is worth in its base currency (the euro, the dollar or the zloty): positions, categories, buckets, cash, the emergency
// fund against its target, the home and net worth, and how the investments divide into categories, buckets and instruments
// against their targets.

const Valuation = (() => {
  /**
   * An instrument as the wallet holds it (`id`, `name`, `category`, `bucket`, `currency`, …) with what it is worth.
   * Its `price` is the one which holds on the day: counted from the rates entered for a bond which has a kind, a day of
   * purchase and a rate (`Series.price`), else the price entered.
   * @typedef {object} Position
   * @property {number} price  the price of one unit in its own currency which holds on the day
   * @property {boolean} counted  whether `price` is counted from the bond's rates
   * @property {number} quantity  the opening quantity and the transactions, as `Transactions.quantities` gives it
   * @property {number} unit_base  `price` in the base currency
   * @property {number} value_base  `quantity` times `unit_base`
   */

  /**
   * The wallet's instruments, in its order, with what each is worth on `on` (today by default).
   * @param {?string} [on]
   * @returns {Position[]}
   */
  function positions(data, on = null) {
    const day = Dates.parse(on) || Dates.today();
    const q = Transactions.quantities(data);
    return data.assets.map(a => {
      const qty = q[a.id];
      const counted = Series.price(a, day);
      const price = counted ?? Number(a.price || 0);
      const unitBase = Rates.toBase(data, price, a.currency);
      return { ...a, price, counted: counted !== null, quantity: qty, unit_base: unitBase, value_base: qty * unitBase };
    });
  }

  /**
   * What each name is worth in sum, the names of `names` first, then those the positions
   * bring. Kept in an object without a prototype: a name such as `toString` or `__proto__`,
   * which an instrument's file may hold, is then a name like any other.
   */
  function _sums(names, pos, nameOf) {
    const vals = Object.create(null);
    for(const name of names) vals[name] = 0;
    for(const p of pos) vals[nameOf(p)] = (vals[nameOf(p)] || 0) + p.value_base;
    return vals;
  }

  /**
   * What each category is worth in the base currency: the wallet's categories in its order, then any other
   * an instrument names.
   * @param {Position[]} [pos]
   * @returns {Object<string, number>}
   */
  function categoryValues(data, pos = positions(data)) {
    return _sums(Object.keys(data.categories), pos, p => p.category);
  }

  /**
   * What each bucket is worth in the base currency, whatever the category of the instruments in it: the
   * wallet's buckets in its order, then any other an instrument names.
   * @param {Position[]} [pos]
   * @returns {Object<string, number>}
   */
  function bucketValues(data, pos = positions(data)) {
    return _sums(Object.keys(data.buckets), pos, p => p.bucket);
  }

  /** What each role of the cash accounts holds, in the base currency. */
  function cashByRole(data) {
    const out = Object.fromEntries(Cash.ROLES.map(r => [r, 0]));
    for(const c of data.cash) {
      const role = c.role || "other";
      out[role] = (out[role] || 0) + Rates.toBase(data, c.amount, c.currency || "EUR");
    }
    return out;
  }

  /**
   * The emergency fund in numbers, the one place they are counted (the rule of the advice, the dashboard, the tab and the plan read
   * it): `have` is what the accounts of the role `emergency` hold, `target` the setting, `pct` what part of the target that is (0
   * without a target), `months` how many months of the monthly expenses it covers (0 without expenses) and `missing` what is short
   * of the target (never below 0). It says nothing of whether the project keeps the emergency fund (`Parts`): the caller asks.
   * @returns {{have:number, target:number, pct:number, months:number, missing:number}}
   */
  function emergencyFund(data) {
    const have = cashByRole(data).emergency || 0;
    const target = Number(data.settings.emergency_target), expenses = Number(data.settings.monthly_expenses);
    return { have, target, pct: target ? have / target * 100 : 0, months: expenses ? have / expenses : 0, missing: Math.max(0, target - have) };
  }

  /**
   * The home as the wallet counts it on a day: once the deed is signed (`deed_date` is that day or before it) it is owned, its value
   * (its price where no value is given) less what was left of the loan that day (`Mortgage.balanceOn`: the events up to it); before
   * the deed, or with none, only the deposit counts, and only from the day it was paid (`deposit_date`; with none, from always). The
   * value of the home is the one entered, whatever the day: the wallet keeps no history of it. A deed dated after the day, as a
   * file may hold one, is a home not yet bought on that day.
   * @param {?string} [on]  the day, today by default
   * @returns {{status:"owned"|"deposit", asset:number, mortgage:number, equity:number}}
   */
  function houseState(data, on = null) {
    const h = data.house, day = Dates.parse(on) || Dates.today();
    const deed = Dates.parse(h.deed_date);
    if(deed && deed <= day) {
      const balance = Mortgage.balanceOn(data.mortgage, day);
      const value = Number(h.value || h.purchase_price || 0);
      return { status: "owned", asset: value, mortgage: balance, equity: value - balance };
    }
    const paid = Dates.parse(h.deposit_date);
    const deposit = !paid || paid <= day ? Number(h.deposit_paid || 0) : 0;
    return { status: "deposit", asset: deposit, mortgage: 0, equity: deposit };
  }

  /**
   * What the wallet is worth, in the base currency.
   * @typedef {object} Summary
   * @property {Position[]} positions
   * @property {Object<string, number>} categories  see `categoryValues`
   * @property {number} investments  the sum of the categories
   * @property {Object<string, number>} cash  by role, see `cashByRole`
   * @property {number} cash_total
   * @property {{status:string, asset:number, mortgage:number, equity:number}} house  on the day, see `houseState`
   * @property {number} net_worth  investments, cash and what the home is worth to its owner on the day
   */

  /**
   * What the wallet is worth on `on` (today by default).
   * @param {?string} [on]
   * @returns {Summary}
   */
  function summary(data, on = null) {
    const pos = positions(data, on);
    const cats = categoryValues(data, pos);
    const investments = Object.values(cats).reduce((a, b) => a + b, 0);
    const cash = cashByRole(data);
    const cashTotal = Object.values(cash).reduce((a, b) => a + b, 0);
    const house = houseState(data, on);
    return {
      positions: pos, categories: cats, investments, cash, cash_total: cashTotal, house,
      net_worth: investments + cashTotal + house.equity,
    };
  }

  /** The share of each value in the sum of them all, in percent; 0 where the sum is 0. */
  function allocationPct(values) {
    const total = Object.values(values).reduce((a, b) => a + b, 0);
    return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, total ? v / total * 100 : 0]));
  }

  /** What a name is worth in sums (0 for a name they lack: `toString` is no value). */
  const _at = (sums, name) => Object.hasOwn(sums, name) ? sums[name] || 0 : 0;

  /** The targets brought to 100: each over their sum, over 1 when that is 0. */
  function _toHundred(targets) {
    const sum = targets.reduce((a, b) => a + b, 0) || 1;
    return targets.map(t => t / sum * 100);
  }

  /**
   * The wallet's categories in its order, against their targets.
   * @param {Object<string, number>} [values]  the sums by category, see `categoryValues`
   * @returns {Array<{category:string, value:number, share:number, target:number, buy:boolean}>}
   *   `value` in the base currency, `share` of the investments in percent (see `allocationPct`), `target` the
   *   category's target brought to 100 over the sum of the targets, `buy` whether it is bought
   */
  function allocation(data, values = categoryValues(data)) {
    const categories = Object.keys(data.categories);
    const pct = allocationPct(values);
    const targets = _toHundred(categories.map(c => Number(data.categories[c].target_pct || 0)));
    return categories.map((category, i) => ({
      category, value: _at(values, category), share: _at(pct, category), target: targets[i], buy: !!data.categories[category].buy,
    }));
  }

  /**
   * The buckets of a category in the wallet's order, each against its planned share.
   * @param {Object<string, number>} [values]  the sums by bucket, see `bucketValues`
   * @returns {{total:number, rows:Array<{bucket:string, value:number, share:number, target:number}>}}
   *   `total` the sum of the buckets' values in the base currency, `share` a bucket's part of it in percent (0 where
   *   `total` is 0), `target` its planned share of the category brought to 100
   */
  function bucketShares(data, category, values = bucketValues(data)) {
    const names = Buckets.of(data, category);
    const held = names.map(b => _at(values, b));
    const total = held.reduce((a, b) => a + b, 0);
    const targets = _toHundred(names.map(b => Number(data.buckets[b].target_pct_in_category || 0)));
    return {
      total,
      rows: names.map((bucket, i) => ({ bucket, value: held[i], share: total ? held[i] / total * 100 : 0, target: targets[i] })),
    };
  }

  /**
   * The instruments of a bucket, whatever their category, against their targets: where any has a
   * target above 0, those which have, else those worth more than 0.
   * @param {Position[]} [pos]
   * @returns {{targeted:boolean, total:number, rows:Array<{id:string, name:string, value:number, share:number, target:?number}>}}
   *   `targeted` whether any has a target; `total` the sum of the rows' values in the base currency; `share` a row's
   *   part of it in percent (0 where `total` is 0); `target` the instrument's target brought to 100
   *   over those of the rows, null where none has one
   */
  function bucketMembers(data, bucket, pos = positions(data)) {
    const all = pos.filter(p => p.bucket === bucket);
    const aimed = all.filter(p => Number(p.target_in_bucket || 0) > 0);
    const members = aimed.length ? aimed : all.filter(p => p.value_base > 0);
    const total = members.reduce((a, p) => a + p.value_base, 0);
    const targets = aimed.length ? _toHundred(members.map(p => Number(p.target_in_bucket))) : null;
    return {
      targeted: aimed.length > 0, total,
      rows: members.map((p, i) => ({ id: p.id, name: p.name, value: p.value_base,
        share: total ? p.value_base / total * 100 : 0, target: targets ? targets[i] : null })),
    };
  }

  return { positions, categoryValues, bucketValues, cashByRole, emergencyFund, houseState, summary, allocationPct, allocation, bucketShares, bucketMembers };
})();
