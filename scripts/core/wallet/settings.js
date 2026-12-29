// scripts/core/wallet/settings.js
//
// The save of the settings view: budget values, the wallet's categories, the plan of investing (which items belong to it, their
// targets and which categories are bought) and the bucket table; and the rows of the category table. A known category brought in on
// its own (the plus of the app), with the target it is given; the save of the plan on its own and the button which brings its targets
// to 100. And the key of the price service: its save, and the form it may be shown in.

const Settings = (() => {
  const SETTING_LIMITS = {
    emergency_target: ["set_emergency_target", 0], monthly_expenses: ["set_monthly_expenses", 0],
    net_income: ["set_net_income", 0], prepay_share_pct: ["set_prepay_share", 0, 100],
    min_prepayment: ["set_min_prepayment", 0], alt_safe_yield_pct: ["set_alt_yield", -100, 100],
    drift_alert_pp: ["set_drift", 0, 100], stale_days: ["set_stale_days", 1],
  };
  const KEY = /^[A-Za-z0-9._-]{8,128}$/; // what a key of the price service may be
  const COVER = "••••";                  // stands for what is not shown of it, however long
  const EMERGENCY_KEYS = ["emergency_target", "monthly_expenses"]; // the settings of the emergency fund: a project which does not keep it has none

  /**
   * An item the plan of investing can hold, as the wallet stores it: the one place which says whether it belongs to the plan (a category
   * does unless its `in_plan` is false, an account only where it is true) and what its target is.
   * @typedef {object} PlanItem
   * @property {"category"|"account"} kind
   * @property {string} id  the category's id or the account's
   * @property {boolean} in_plan
   * @property {number} target_pct  the target as stored (0 where it has none); 0 outside the plan
   * @property {boolean} [buy]  of a category: whether it is bought (an account has no such mark)
   */

  /**
   * Every item the plan can hold, as it stands in the wallet: the categories it has in its order, then its cash accounts in the order
   * of the list. What `savePlan` takes, and what `Valuation.planRows` counts.
   * @returns {PlanItem[]}
   */
  function planItems(data) {
    return [
      ...Object.entries(data.categories).map(([id, cfg]) =>
        ({ kind: "category", id, in_plan: cfg.in_plan !== false, target_pct: Number(cfg.target_pct || 0), buy: !!cfg.buy })),
      ...data.cash.map(a => ({ kind: "account", id: a.id, in_plan: a.in_plan === true, target_pct: Number(a.target_pct || 0) })),
    ];
  }

  /**
   * The rows of the category table: the wallet's categories in its order, then the known
   * ones it lacks, with a target of 0 and not bought, and in the plan (as a category is which comes in).
   * @returns {Array<{category:string, held:boolean, in_plan:boolean, target_pct:number, buy:boolean}>}
   */
  function categoryRows(data) {
    const items = new Map(planItems(data).filter(i => i.kind === "category").map(i => [i.id, i]));
    const row = (category, held, item = { in_plan: true, target_pct: 0, buy: false }) =>
      ({ category, held, in_plan: item.in_plan, target_pct: item.target_pct, buy: item.buy });
    return [
      ...Object.keys(data.categories).map(c => row(c, true, items.get(c))),
      ...Categories.ids.filter(c => !Object.hasOwn(data.categories, c)).map(c => row(c, false)),
    ];
  }

  /** What an item of the plan is called in a refusal: the label of a category, the name of an account. */
  const _label = (data, item) => item.kind === "account" ? Texts.accountLabel(data, item.id) : Texts.categoryLabel(data, item.id);

  /** A target as it is typed: the number it reads as where that is a finite one above 0, else 0. */
  const _typed = (target) => Number(target) > 0 && Number.isFinite(Number(target)) ? Number(target) : 0;

  /**
   * What the targets of the rows in the plan add up to, as a table of them is typed (the sum the save asks to be 100): `count` rows are in
   * the plan, `sum` their targets (one which is no number above 0 counts as 0), `diff` the sum less 100 (below 0: short, above 0: over;
   * both to a thousandth) and `ok` whether `savePlan` would take it as to the sum: it is 100 to a thousandth, or none is in the plan.
   * @param {Array<{in_plan:boolean, target_pct:any}>} rows  see `savePlan`
   * @returns {{count:number, sum:number, diff:number, ok:boolean}}
   */
  function planSum(rows) {
    const given = rows.filter(r => r.in_plan === true);
    const sum = Math.round(given.reduce((a, r) => a + _typed(r.target_pct), 0) * 1000) / 1000;
    return { count: given.length, sum, diff: Math.round((sum - 100) * 1000) / 1000, ok: !given.length || Buckets.isWhole(sum) };
  }

  /**
   * The whole numbers, as many as the rows which are in the plan, which come nearest to their targets brought to 100 in proportion, and
   * add up to 100 (what the rounding down leaves goes to the largest remainders; of equal ones, to the earlier row, the remainders being
   * taken to a billionth, so that no noise of the division decides); a target of 0 stays 0, and where they are all 0 the plan is divided
   * equally. A target which is no number above 0 counts as 0. Pure: the rows are not changed.
   * @param {Array<{kind:string, id:string, in_plan:boolean, target_pct:any, buy?:boolean}>} rows  see `savePlan`
   * @returns {Array<object>} new rows in the same order, the targets of the rows in the plan levelled and the rest as they were
   */
  function levelTargets(rows) {
    const aimed = rows.filter(r => r.in_plan);
    const wanted = aimed.map(r => _typed(r.target_pct));
    const sum = wanted.reduce((a, b) => a + b, 0);
    const exact = sum > 0 ? wanted.map(t => t / sum * 100) : wanted.map(() => 100 / aimed.length);
    const whole = exact.map(Math.floor), rest = exact.map((x, i) => Math.round((x - whole[i]) * 1e9));
    let spare = 100 - whole.reduce((a, b) => a + b, 0);
    for(const i of rest.map((r, k) => k).sort((a, b) => rest[b] - rest[a] || a - b)) {
      if(spare-- > 0) whole[i]++;
    }
    let next = 0;
    return rows.map(r => r.in_plan ? { ...r, target_pct: whole[next++] } : { ...r });
  }

  /**
   * The items the plan would hold after `rows`, every one checked before anything is changed: `rows` is a list of items, each a
   * category the wallet has or a cash account, once, with whether it is in the plan (true or false), its target (a number from 0 to 100,
   * empty is 0) and, of a category, whether it is bought (left as it is where the row gives none); an item the rows leave out stays as
   * it is, and is no part of the sum (a caller gives them all). What is outside the plan is given a target of 0, whatever its row says.
   * The targets of the rows which are in the plan must add up to 100, unless none is. Throws Rules.RuleError.
   * @param {Array<object>} items  what the plan holds now (`planItems`), changed by no one here
   */
  function _planned(data, items, rows) {
    if(!Array.isArray(rows)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_category") });
    const next = items.map(i => ({ ...i })), at = new Map(next.map(i => [`${i.kind}:${i.id}`, i])), seen = new Map();
    for(const r of rows) {
      const key = `${r?.kind}:${r?.id}`, item = Object.hasOwn(Object(r), "id") ? at.get(key) : undefined;
      if(!item) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, r?.kind === "account" ? "col_account" : "col_category") });
      const label = _label(data, item);
      if(seen.has(key)) throw new Rules.RuleError("err_plan_twice", { name: label });
      seen.set(key, item);
      if(typeof r.in_plan !== "boolean") throw new Rules.RuleError("err_value_choice", { field: `${label} · ${Texts.tr(data, "col_in_plan")}` });
      const target = Rules.percent(r.target_pct, `${label} · ${Texts.tr(data, "col_target_pct")}`) ?? 0;
      Object.assign(item, { in_plan: r.in_plan, target_pct: r.in_plan ? target : 0 });
      if(item.kind === "category" && r.buy !== undefined) item.buy = !!r.buy;
    }
    const given = [...seen.values()].filter(i => i.in_plan), total = given.reduce((a, i) => a + i.target_pct, 0);
    if(given.length && !Buckets.isWhole(total)) {
      throw new Rules.RuleError("err_category_sum", { sum: Texts.num(data, total, total % 1 ? 2 : 0) });
    }
    return next;
  }

  /** Writes the items into the wallet where they differ from what it holds: a category's `in_plan`, `target_pct` and `buy`, an account's `in_plan` and `target_pct`. */
  function _write(data, items) {
    const was = new Map(planItems(data).map(i => [`${i.kind}:${i.id}`, i]));
    for(const item of items) {
      const had = was.get(`${item.kind}:${item.id}`);
      const holder = item.kind === "account" ? data.cash.find(a => a.id === item.id) : data.categories[item.id];
      if(!had || !holder) continue;
      for(const key of item.kind === "account" ? ["in_plan", "target_pct"] : ["in_plan", "target_pct", "buy"]) {
        if(item[key] !== had[key]) holder[key] = item[key];
      }
    }
  }

  /**
   * Brings the targets of the items in the plan back to 100, as `levelTargets` does, in the wallet: after an item of the plan with a target
   * above 0 has left it (a category taken out, an account closed), so that what is left still adds up. With nothing in the plan nothing
   * changes. Changes only the targets.
   */
  function levelPlan(data) {
    _write(data, levelTargets(planItems(data)));
  }

  /**
   * Refuses to take a category out while an instrument is of it or stands in one of its
   * buckets, a sold out one too. Throws Rules.RuleError.
   */
  function _checkUnused(data, category) {
    const stands = (a) => Object.hasOwn(data.buckets, a.bucket) && data.buckets[a.bucket].category === category;
    const count = data.assets.filter(a => String(a.category) === category || stands(a)).length;
    if(count) throw new Rules.RuleError("err_category_in_use", { category: Texts.categoryLabel(data, category), count });
  }

  /**
   * The settings view: budget values, the category table, the plan of investing and, when given, the bucket table. A category row with
   * `held: false` takes the wallet's category out, with its buckets, when no instrument is of it or stands in them; of a category the
   * wallet lacks such a row says nothing. With `held: true` a row brings a known category the wallet lacks, as its last one, in the plan
   * with a target of 0 (the first of them, where `plan` is not given and no item of the plan has a target, the whole 100: `newTarget`) and bought as the app knows it, with a bucket of the category's name in the wallet's language unless it then has a
   * bucket or the name is taken. The rows say nothing of targets or of buying: `plan` does, as `savePlan` takes it, held to the wallet the
   * save leaves (a category it brings is an item of it, one it takes out is none), and then the targets of its rows in the plan add up to
   * 100. Without `plan` a category which goes with a target above 0 brings the targets of what is left back to 100 (`levelTargets`); with
   * it the rows say it all, and the items they leave out stay as they are. The bucket table is held to the wallet the save leaves; its
   * rows of the buckets going with a category are passed over. The history stays as it is. A target or monthly expenses above 0 are
   * refused (`err_part_off`) when the project does not keep the emergency fund (0 is always allowed). Throws Rules.RuleError and leaves
   * the data as it was.
   * @param {{settings?:object, categories?:Array<{category:string, held?:boolean}>, buckets?:object[], plan?:object[]}} form
   */
  function save(data, { settings = {}, categories = [], buckets = null, plan = null }) {
    const values = {};
    for(const [k, v] of Object.entries(settings)) {
      if(!Object.hasOwn(SETTING_LIMITS, k)) continue;
      const [key, min, max] = SETTING_LIMITS[k];
      const x = Rules.number(data, v, key, min, max);
      values[k] = k === "stale_days" ? Math.round(x) : x;
    }
    if(EMERGENCY_KEYS.some(k => values[k])) Parts.need(data, "emergency");
    const added = [], gone = new Set(); // the categories coming and those going
    for(const r of categories) {
      const here = Object.hasOwn(data.categories, r.category);
      if(r.held === false) {
        if(!here) continue;
        _checkUnused(data, r.category);
        gone.add(r.category);
        continue;
      }
      if(!here && !(r.held === true && Categories.ids.includes(r.category))) {
        throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_category") });
      }
      // with no plan given, the first to come takes the whole 100 where no item of the plan has a target (`newTarget`), so that the plan still adds up
      if(!here) added.push({ target_pct: plan === null && !added.length ? newTarget(data) : 0, buy: Categories.defaults()[r.category].buy, in_plan: true, category: r.category });
    }

    // the categories and buckets the save leaves, which the plan and the bucket table are held to
    const left = {
      ...data,
      categories: Object.fromEntries([
        ...Object.entries(data.categories).filter(([c]) => !gone.has(c)),
        ...added.map(({ category, ...cfg }) => [category, cfg]),
      ]),
      buckets: Object.fromEntries(Object.entries(data.buckets).filter(([, cfg]) => !gone.has(cfg.category))),
    };
    const leaves = planItems(data).some(i => i.kind === "category" && gone.has(i.id) && i.in_plan && i.target_pct > 0);
    const items = plan !== null ? _planned(left, planItems(left), plan) : leaves ? levelTargets(planItems(left)) : planItems(left);
    const goes = (name) => Object.hasOwn(data.buckets, name) && gone.has(data.buckets[name].category);
    const made = buckets ? Buckets.plan(left, buckets.filter(r => !(r.old && goes(r.old)))) : null;
    const next = made ? made.buckets : left.buckets;
    for(const { category } of added) {
      const name = Texts.categoryLabel(data, category);
      if(!Object.hasOwn(next, name) && !Buckets.of({ buckets: next }, category).length) next[name] = { category };
    }

    Object.assign(data.settings, values);
    for(const c of gone) delete data.categories[c];
    for(const { category, ...cfg } of added) data.categories[category] = cfg;
    _write(data, items);
    Buckets.apply(data, { buckets: next, renamed: made?.renamed ?? new Map() });
  }

  /**
   * Saves the plan of investing: what belongs to it, the targets and which categories are bought. `rows` are its items, each a
   * category the wallet has (`kind: "category"`) or a cash account (`"account"`) named by its `id`, once: `in_plan` (true or false),
   * `target_pct` (a number from 0 to 100; empty is 0) and, of a category, `buy` (as it is where the row gives none). An item the rows
   * leave out stays as it is and is no part of the sum, so a caller gives every item. What is outside the plan is saved with a target of
   * 0, whatever its row says. The targets of the rows in the plan must add up to 100 (`err_category_sum`); nothing in the plan is a plan
   * which is empty, and allowed. Everything is checked first: it throws Rules.RuleError for an item the wallet does not have, one named
   * twice, a value which is none and a sum which is not 100, and then leaves the data as it was. Goes through `save`, as the plan of that
   * save does.
   * @param {Array<{kind:"category"|"account", id:string, in_plan:boolean, target_pct:any, buy?:boolean}>} rows
   */
  const savePlan = (data, rows) => save(data, { plan: rows });

  /**
   * The target a known category brought in by `addCategory` is given: 0, which leaves the targets of the plan as they are and still
   * adding up to 100, or the whole 100 in a plan where none of its items has a target (or it has no item), as the targets must add up.
   * @returns {number} 0 or 100
   */
  function newTarget(data) {
    return planItems(data).some(i => i.in_plan && i.target_pct > 0) ? 0 : 100;
  }

  /**
   * Brings a known category the wallet lacks into the project, as `save` brings one in: the last of them, in the plan, with a bucket of its
   * name unless it then has one or the name is taken, bought or not as the app knows it, and with the target `newTarget` says (0, so
   * that the targets of the plan stay as they are, or the whole 100 where none has one). It goes through `save`: its refusals are met.
   * Throws Rules.RuleError (`err_value_choice` for a category the app does not know, `err_category_present` for one the wallet has,
   * `err_category_sum` where the targets of the plan do not add up to 100) and changes nothing.
   * @param {string} category  the id of a known category
   * @returns {number} the target the category was given
   */
  function addCategory(data, category) {
    if(!Categories.ids.includes(category)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_category") });
    if(Object.hasOwn(data.categories, category)) throw new Rules.RuleError("err_category_present", { category: Texts.categoryLabel(data, category) });
    const target = newTarget(data);
    save(data, { categories: [{ category, held: true }], plan: [...planItems(data),
      { kind: "category", id: category, in_plan: true, target_pct: target, buy: Categories.defaults()[category].buy }] });
    return target;
  }

  /**
   * Saves the key of the price service, trimmed: an empty text removes it, any other is
   * 8 to 128 letters, digits, dots, dashes and underscores. A key other than the one saved
   * (a removal too) clears what every instrument remembers as asked about (`price_asked`):
   * another key may reach days the first did not (a free key gives the last year only), which
   * are asked about again. The same key changes nothing. Throws Rules.RuleError and leaves the
   * data as it was.
   * @param {string} text  as typed
   */
  function saveKey(data, text) {
    const key = typeof text === "string" ? text.trim() : null;
    if(key === null || (key && !KEY.test(key))) throw new Rules.RuleError("err_price_key");
    if(key !== data.settings.price_api_key) for(const a of data.assets) a.price_asked = {};
    data.settings.price_api_key = key;
  }

  /**
   * The key as it may be shown: its last four characters behind a cover, "" without a
   * key. One shorter than a key can be saved is covered whole.
   */
  function shownKey(data) {
    const key = data.settings.price_api_key || "";
    return key && COVER + (key.length >= 8 ? key.slice(-4) : "");
  }

  /**
   * The key as a question of one click is sent with it (`Online.search`, `Online.closeOn`) and as the window of the prices asks
   * what would go out (`Online.outline`): the one saved, "" without one. Shown nowhere: `shownKey` is what is shown.
   * @returns {string}
   */
  const keyOf = (data) => typeof data.settings.price_api_key === "string" ? data.settings.price_api_key : "";

  return { save, savePlan, planItems, planSum, levelTargets, levelPlan, addCategory, newTarget, categoryRows, saveKey, shownKey, keyOf };
})();
