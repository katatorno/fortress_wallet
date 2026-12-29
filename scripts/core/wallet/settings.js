// scripts/core/wallet/settings.js
//
// The save of the settings view: budget values, the wallet's categories and their
// targets, and the bucket table; and the rows of the category table. A known category
// brought in on its own (the plus of the app), with the target it is given. And the key of the
// price service: its save, and the form it may be shown in.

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
   * The rows of the category table: the wallet's categories in its order, then the known
   * ones it lacks, with a target of 0 and not bought.
   * @returns {Array<{category:string, held:boolean, target_pct:number, buy:boolean}>}
   */
  function categoryRows(data) {
    const row = (category, held, cfg = {}) =>
      ({ category, held, target_pct: Number(cfg.target_pct || 0), buy: !!cfg.buy });
    return [
      ...Object.entries(data.categories).map(([c, cfg]) => row(c, true, cfg)),
      ...Categories.ids.filter(c => !Object.hasOwn(data.categories, c)).map(c => row(c, false)),
    ];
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
   * The settings view: budget values, the category table and, when given, the bucket
   * table. A category row with `held: false` takes the wallet's category out, with its
   * buckets, when no instrument is of it or stands in them; of a category the wallet
   * lacks such a row says nothing. With `held: true` a row brings a known category the
   * wallet lacks, as its last one, with a bucket of the category's name in the wallet's
   * language unless it then has a bucket or the name is taken. The targets of the
   * categories which stay or come add up to 100. The bucket table is held to the wallet
   * the save leaves; its rows of the buckets going with a category are passed over. The
   * history stays as it is. A target or monthly expenses above 0 are refused (`err_part_off`) when the project does not keep the
   * emergency fund (0 is always allowed). Throws Rules.RuleError and leaves the data as it was.
   * @param {{settings?:object, categories?:Array<{category:string, target_pct:any, buy:boolean, held?:boolean}>,
   *   buckets?:object[]}} form
   */
  function save(data, { settings = {}, categories = [], buckets = null }) {
    const values = {};
    for(const [k, v] of Object.entries(settings)) {
      if(!Object.hasOwn(SETTING_LIMITS, k)) continue;
      const [key, min, max] = SETTING_LIMITS[k];
      const x = Rules.number(data, v, key, min, max);
      values[k] = k === "stale_days" ? Math.round(x) : x;
    }
    if(EMERGENCY_KEYS.some(k => values[k])) Parts.need(data, "emergency");
    const kept = [], added = [], gone = new Set(); // rows of categories staying and coming; those going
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
      const field = `${Texts.categoryLabel(data, r.category)} · ${Texts.tr(data, "col_target_pct")}`;
      (here ? kept : added).push({ category: r.category,
        cfg: { target_pct: Rules.percent(r.target_pct, field) ?? 0, buy: !!r.buy } });
    }
    const targets = [...kept, ...added];
    if(targets.length) {
      const total = targets.reduce((a, r) => a + r.cfg.target_pct, 0);
      if(!Buckets.isWhole(total)) throw new Rules.RuleError("err_category_sum", { sum: Texts.num(data, total, total % 1 ? 2 : 0) });
    }

    // the categories and buckets the save leaves, which the bucket table is held to
    const left = {
      ...data,
      categories: Object.fromEntries([
        ...Object.entries(data.categories).filter(([c]) => !gone.has(c)),
        ...added.map(r => [r.category, r.cfg]),
      ]),
      buckets: Object.fromEntries(Object.entries(data.buckets).filter(([, cfg]) => !gone.has(cfg.category))),
    };
    const goes = (name) => Object.hasOwn(data.buckets, name) && gone.has(data.buckets[name].category);
    const plan = buckets ? Buckets.plan(left, buckets.filter(r => !(r.old && goes(r.old)))) : null;
    const next = plan ? plan.buckets : left.buckets;
    for(const { category } of added) {
      const name = Texts.categoryLabel(data, category);
      if(!Object.hasOwn(next, name) && !Buckets.of({ buckets: next }, category).length) next[name] = { category };
    }

    Object.assign(data.settings, values);
    for(const r of kept) Object.assign(data.categories[r.category], r.cfg);
    for(const c of gone) delete data.categories[c];
    for(const r of added) data.categories[r.category] = r.cfg;
    Buckets.apply(data, { buckets: next, renamed: plan?.renamed ?? new Map() });
  }

  /**
   * The target a known category brought in by `addCategory` is given: 0, which leaves the targets of the wallet's categories as they are
   * and still adding up to 100, or the whole 100 in a wallet where none of its categories has a target (or it has no category), as the
   * targets must add up.
   * @returns {number} 0 or 100
   */
  function newTarget(data) {
    return categoryRows(data).some(r => r.held && r.target_pct > 0) ? 0 : 100;
  }

  /**
   * Brings a known category the wallet lacks into the project, as `save` brings one in: the last of them, with a bucket of its name
   * unless it then has one or the name is taken, bought or not as the app knows it, and with the target `newTarget` says (0, so that the
   * targets of the categories which are there stay as they are, or the whole 100 where none has one). It goes through `save`: its
   * refusals are met. Throws Rules.RuleError (`err_value_choice` for a category the app does not know, `err_category_present` for one
   * the wallet has) and changes nothing.
   * @param {string} category  the id of a known category
   * @returns {number} the target the category was given
   */
  function addCategory(data, category) {
    if(!Categories.ids.includes(category)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_category") });
    if(Object.hasOwn(data.categories, category)) throw new Rules.RuleError("err_category_present", { category: Texts.categoryLabel(data, category) });
    const rows = categoryRows(data).filter(r => r.held).map(r => ({ category: r.category, held: true, target_pct: r.target_pct, buy: r.buy }));
    const target = newTarget(data);
    save(data, { categories: [...rows, { category, held: true, target_pct: target, buy: Categories.defaults()[category].buy }] });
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

  return { save, addCategory, newTarget, categoryRows, saveKey, shownKey, keyOf };
})();
