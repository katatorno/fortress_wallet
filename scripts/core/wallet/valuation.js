// scripts/core/wallet/valuation.js
//
// What the wallet is worth in its base currency (the euro, the dollar or the zloty): positions, categories, buckets, cash, the emergency
// fund against its target, the home and net worth, and how the investments divide into categories, buckets and instruments
// against their targets; the plan of investing, its items (categories and cash accounts) against their targets, and what stays
// outside it.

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

  /** What a cash account holds in the base currency: its balance, a negative one as it is (what the wallet is worth counts it so). */
  const _held = (data, a) => Rates.toBase(data, a.amount, a.currency || "EUR");

  /** What each role of the cash accounts holds, in the base currency. */
  function cashByRole(data) {
    const out = Object.fromEntries(Cash.ROLES.map(r => [r, 0]));
    for(const c of data.cash) {
      const role = c.role || "other";
      out[role] = (out[role] || 0) + _held(data, c);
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

  /** The share of each of a list of values in the sum of them all, in percent; 0 where the sum is 0. The one rule of a share. */
  function _percents(values) {
    const total = values.reduce((a, b) => a + b, 0);
    return values.map(v => total ? v / total * 100 : 0);
  }

  /** The share of each value in the sum of them all, in percent; 0 where the sum is 0. */
  function allocationPct(values) {
    const names = Object.keys(values), pct = _percents(names.map(k => values[k]));
    return Object.fromEntries(names.map((k, i) => [k, pct[i]]));
  }

  /** What a name is worth in sums (0 for a name they lack: `toString` is no value). */
  const _at = (sums, name) => Object.hasOwn(sums, name) ? sums[name] || 0 : 0;

  /** The targets brought to 100: each over their sum, over 1 when that is 0. */
  function _toHundred(targets) {
    const sum = targets.reduce((a, b) => a + b, 0) || 1;
    return targets.map(t => t / sum * 100);
  }

  /**
   * One item of the plan of investing, a category or a cash account.
   * @typedef {object} PlanRow
   * @property {"category"|"account"} kind
   * @property {string} id  the category's id or the account's
   * @property {number} value  what it is worth in the base currency; an account with a negative balance counts as 0
   * @property {number} share  its part of the sum of what the plan holds, in percent (0 where that sum is 0)
   * @property {number} target  its target brought to 100 over the targets of the items of the plan (0 where they are all 0)
   * @property {boolean} buy  whether it is bought: a category as it is marked, an account never
   */

  /** The items of the plan (`Settings.planItems`), the accounts among them each with the account it is: they stand in the order of the list. */
  function _entries(data) {
    const items = Settings.planItems(data), accounts = [...data.cash];
    return items.map(item => ({ item, account: item.kind === "account" ? accounts.shift() : null }));
  }

  /**
   * The items of the plan of investing, the one place they are counted (the dashboard, the calculator and the advice read them): the
   * categories the wallet has which belong to the plan (`in_plan` not false) in its order, then the cash accounts which belong to it
   * (`in_plan` true) in the order of the list. What is outside the plan has no row (see `outsidePlan`). The sum the shares are of is the
   * value of the rows and of any category an instrument names which the wallet lacks, as the investments always were counted. The
   * investments (`summary`) are every category, whatever the plan says.
   * @param {Object<string, number>} [values]  the sums by category, see `categoryValues`
   * @param {Object<string, number>} [booked]  what is to be put on accounts, by account id, in the base currency: the plan as it stands
   *   once a contribution is booked (the balance counts with it, and an account which is negative still counts as at least 0)
   * @returns {PlanRow[]}
   */
  function planRows(data, values = categoryValues(data), booked = {}) {
    return _plan(data, values, booked).rows;
  }

  /** The key of an item of the plan in a map of shares: a category's id, an account's id after `account:`. */
  const planKey = (item) => item.kind === "account" ? `account:${item.id}` : item.id;

  /**
   * The share of every item of the plan in the sum of the plan, in percent, by `planKey`, the categories only an instrument names too
   * (by their ids: they count in the sum and have no row); the same shares as `planRows` gives.
   * @param {Object<string, number>} [values]  the sums by category, see `categoryValues`
   * @param {Object<string, number>} [booked]  see `planRows`
   * @returns {Object<string, number>}
   */
  function planShares(data, values = categoryValues(data), booked = {}) {
    const { rows, strange } = _plan(data, values, booked);
    return Object.fromEntries([...rows.map(r => [planKey(r), r.share]), ...strange.map(c => [c.id, c.share])]);
  }

  /**
   * The rows of the plan, the shares of the categories only an instrument names and the sum they are all of: the one count `planRows`,
   * `planShares`, `planWorth` and `planPreview` give. `entries` are the items it holds, those which are in the plan by default.
   */
  function _plan(data, values, booked, entries = _entries(data).filter(e => e.item.in_plan)) {
    const cats = entries.filter(e => e.item.kind === "category"), accounts = entries.filter(e => e.item.kind === "account");
    const strange = Object.keys(values).filter(c => !Object.hasOwn(data.categories, c));
    const worth = [...cats.map(e => _at(values, e.item.id)), ...strange.map(c => _at(values, c)), ...accounts.map(e => Math.max(0, _held(data, e.account) + (Object.hasOwn(booked, e.item.id) ? Number(booked[e.item.id]) : 0)))];
    const pct = _percents(worth);
    const targets = _toHundred(entries.map(e => e.item.target_pct));
    const first = cats.length + strange.length; // where the accounts begin among the values
    return {
      total: worth.reduce((a, b) => a + b, 0),
      rows: [
        ...cats.map(({ item }, k) => ({ kind: "category", id: item.id, value: worth[k], share: pct[k], target: targets[k], buy: item.buy })),
        ...accounts.map(({ item }, k) => ({ kind: "account", id: item.id, value: worth[first + k], share: pct[first + k], target: targets[cats.length + k], buy: false })),
      ],
      strange: strange.map((id, k) => ({ id, share: pct[cats.length + k] })),
    };
  }

  /**
   * What the plan holds: the sum its shares are of (its rows and any category only an instrument names, an account with a negative balance
   * as 0) and that sum's part of the net worth, in percent (null where the net worth is 0 or less).
   * @param {Summary} [sum]  `summary` of the day
   * @returns {{value:number, share:?number}}
   */
  function planWorth(data, sum = summary(data)) {
    const { total } = _plan(data, sum.categories, {});
    return { value: total, share: sum.net_worth > 0 ? total / sum.net_worth * 100 : null };
  }

  /**
   * The shares the items would have in the plan if exactly `ticked` were in it, whatever the wallet says of them (the plan of a table
   * with its boxes as they are ticked, not saved yet): each item's part of the sum of those, and of any category only an instrument names,
   * in percent, by `planKey`; an item which is not ticked has none.
   * @param {Iterable<string>} ticked  `planKey` of the items
   * @returns {Object<string, number>}
   */
  function planPreview(data, ticked) {
    const want = new Set(ticked);
    const { rows } = _plan(data, categoryValues(data), {}, _entries(data).filter(e => want.has(planKey(e.item))));
    return Object.fromEntries(rows.map(r => [planKey(r), r.share]));
  }

  /**
   * What is outside the plan of investing and stays in the net worth: the categories the wallet has which are not in the plan, the cash
   * accounts which are not (each with the balance it has, a negative one too), and the home, whose value is what it is worth to its owner
   * (`house.equity`), where the project keeps it (the part `loan`). In that order, the categories and the accounts as the wallet lists them.
   * @param {Summary} [sum]  `summary` of the day
   * @returns {Array<{kind:"category"|"account"|"house", id:string, value:number, share:?number}>}
   *   `value` in the base currency, `share` its part of the net worth in percent, null where the net worth is 0 or less
   */
  function outsidePlan(data, sum = summary(data)) {
    const items = [
      ..._entries(data).filter(e => !e.item.in_plan).map(({ item, account }) =>
        ({ kind: item.kind, id: item.id, value: account ? _held(data, account) : _at(sum.categories, item.id) })),
      ...(Parts.kept(data, "loan") ? [{ kind: "house", id: "house", value: sum.house.equity }] : []),
    ];
    return items.map(row => ({ ...row, share: sum.net_worth > 0 ? row.value / sum.net_worth * 100 : null }));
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

  return { positions, categoryValues, bucketValues, cashByRole, emergencyFund, houseState, summary, allocationPct, planRows, planKey, planShares, planWorth, planPreview, outsidePlan, bucketShares, bucketMembers };
})();
