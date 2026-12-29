// scripts/core/wallet/advice.js
//
// Recommendations: the hints the app gives, a rule a subject, warnings first, in the
// wallet's language.

const Advice = (() => {
  /** A hint: its level, ok / info / warn, and its title and text in the wallet's language. */
  const _hint = (data, level, titleKey, textKey, vars = {}) =>
    ({ level, title: Texts.tr(data, titleKey, vars), text: Texts.tr(data, textKey, vars) });

  // ---------------------------------------------------------------- the rules
  // Each takes the wallet, its `Valuation.summary` and the day, and gives its hints.

  /**
   * The emergency fund against its target, from the numbers `Valuation.emergencyFund` gives; silent in a project which does not keep it,
   * and with no target (0) one note of level info which says where to set it, as a fund of 0 against 0 is not a full one.
   */
  function _emergencyFund({ data }) {
    if(!Parts.kept(data, "emergency")) return [];
    const { have, target, pct, months, missing } = Valuation.emergencyFund(data);
    if(target === 0) {
      return [_hint(data, "info", "rec_ef_none_t", "rec_ef_none_x", { have: Texts.money(data, have), tab: Texts.tr(data, "tab_emergency") })];
    }
    if(have >= target) {
      return [_hint(data, "ok", "rec_ef_full_t", "rec_ef_full_x", { have: Texts.money(data, have), months: Texts.num(data, months, 1) })];
    }
    return [_hint(data, have < target / 2 ? "warn" : "info", "rec_ef_t", "rec_ef_x", {
      have: Texts.money(data, have), target: Texts.money(data, target), pct: Texts.num(data, pct), missing: Texts.money(data, missing),
    })];
  }

  /**
   * The share of each item of the plan of investing against its target: a category's (a bought one, or a frozen one above its target),
   * an account's (one text of its own). What is outside the plan has no share to speak of.
   */
  function _planTargets({ data, summary }) {
    const s = data.settings;
    return Valuation.planRows(data, summary.categories).flatMap(({ kind, id: c, value, share, target: tgt, buy }) => {
      const diff = share - tgt;
      if(kind === "account") {
        if(!(Math.abs(diff) > Number(s.drift_alert_pp))) return [];
        return [_hint(data, "info", diff > 0 ? "rec_acc_above_t" : "rec_acc_below_t", "rec_acc_drift_x",
          { name: Texts.accountLabel(data, c), current: Texts.num(data, share, 1), diff: Texts.num(data, Math.abs(diff), 1) })];
      }
      const vars = { name: Texts.categoryLabel(data, c), current: Texts.num(data, share, 1), target: Texts.num(data, tgt) };
      if(!buy && diff > Number(s.drift_alert_pp)) {
        const needed = tgt > 0 ? value / (tgt / 100) : null;
        const extra = needed ? Texts.tr(data, "rec_frozen_extra", { needed: Texts.money(data, needed) }) : "";
        return [_hint(data, "info", "rec_frozen_t", "rec_frozen_x", { ...vars, extra })];
      }
      if(!(Math.abs(diff) > Number(s.drift_alert_pp))) return [];
      return [_hint(data, "info", diff > 0 ? "rec_drift_above_t" : "rec_drift_below_t", "rec_drift_x",
        { ...vars, diff: Texts.num(data, Math.abs(diff), 1) })];
    });
  }

  /** Limits of a bucket's share in its category (max_pct_in_category). */
  function _bucketLimits({ data, summary }) {
    const values = Valuation.bucketValues(data, summary.positions);
    return Object.entries(data.buckets).filter(([, cfg]) => cfg.max_pct_in_category).map(([b, cfg]) => {
      const lim = cfg.max_pct_in_category;
      const total = summary.categories[cfg.category] || 0;
      const share = total ? (values[b] || 0) / total * 100 : 0;
      const vars = { bucket: b, share: Texts.num(data, share, 1), limit: Texts.num(data, lim) };
      return share > Number(lim) ? _hint(data, "warn", "rec_limit_over_t", "rec_limit_over_x", vars)
        : _hint(data, "ok", "rec_limit_ok_t", "rec_limit_ok_x", vars);
    });
  }

  /** Drift inside the buckets that are being bought: those of a category which is bought and in the plan. */
  function _bucketDrift({ data, summary }) {
    const bought = (c) => data.categories[c]?.buy && data.categories[c].in_plan !== false;
    return Object.entries(data.buckets).filter(([, cfg]) => bought(cfg.category)).flatMap(([b]) => {
      const { targeted, rows } = Valuation.bucketMembers(data, b, summary.positions);
      return !targeted ? [] : rows.flatMap(({ name, share: cur, target: tgt }) => {
        if(!(Math.abs(cur - tgt) > Number(data.settings.drift_alert_pp))) return [];
        return [_hint(data, "info", "rec_bucket_drift_t", "rec_bucket_drift_x",
          { name, bucket: b, current: Texts.num(data, cur, 1), target: Texts.num(data, tgt) })];
      });
    });
  }

  /** Sell thresholds (e.g. precious metals) of what is held; equities are only bought. */
  function _sellThresholds({ data, summary }) {
    return summary.positions.filter(p => Categories.sells(p.category) && p.quantity > 0 && !Base.isBlank(p.alert_price)
      && Number(p.alert_price) !== 0 && Number(p.price) >= Number(p.alert_price))
      .map(p => _hint(data, "warn", "rec_alert_t", "rec_alert_x",
        { name: p.name, price: Texts.num(data, p.price, 2), currency: p.currency, alert: Texts.num(data, p.alert_price, 2) }));
  }

  /** Held instruments whose price is old, named together; a bond counted from its rates has no price which gets old. */
  function _stalePrices({ data, summary, now }) {
    const stale = summary.positions.filter(p => {
      const d = Dates.parse(p.price_updated);
      return p.quantity > 0 && !p.counted && (!d || Dates.daysBetween(d, now) > Number(data.settings.stale_days));
    }).map(p => p.name);
    if(!stale.length) return [];
    return [{ level: "info", title: Texts.tr(data, "rec_stale_t", { count: stale.length }),
      text: stale.slice(0, 12).join(", ") + (stale.length > 12 ? "…" : "") }];
  }

  /**
   * The payment against the income, what prepaying gives (at the rate of the next payment: a rate which changes ahead is said), a
   * prepayment pot that is full enough.
   */
  function _mortgage({ data, summary }) {
    const s = data.settings, m = data.mortgage;
    if(!Number(m.amount)) return [];
    const out = [];
    const st = Mortgage.state(m);
    const ratio = s.net_income ? st.payment / Number(s.net_income) * 100 : 0;
    out.push(_hint(data, ratio <= 35 ? "ok" : ratio <= 40 ? "info" : "warn", "rec_dsti_t", "rec_dsti_x",
      { ratio: Texts.num(data, ratio), payment: Texts.money(data, st.payment, 2), income: Texts.money(data, Number(s.net_income)) }));
    const be = Mortgage.prepaymentBreakEvenMonths(m);
    const rate = st.rate_pct, alt = Number(s.alt_safe_yield_pct);
    if(be !== null) {
      const verdict = Texts.tr(data, rate > alt ? "rec_prepay_wins" : "rec_prepay_loses");
      const hint = _hint(data, "info", "rec_prepay_t", "rec_prepay_x",
        { rate: Texts.num(data, rate, 2), months: Texts.num(data, be, 1), verdict, alt: Texts.num(data, alt, 1) });
      const change = Mortgage.rateChange(m);
      if(change) {
        hint.text += " " + Texts.tr(data, "rec_prepay_change", { date: Dates.dayMonthYear(change.date), rate: Texts.num(data, change.rate_pct, 2) });
      }
      out.push(hint);
    }
    const pot = summary.cash.prepay || 0;
    if(pot >= Number(s.min_prepayment) && st.balance > 0) {
      out.push(_hint(data, "warn", "rec_pot_t", "rec_pot_x", { pot: Texts.money(data, pot) }));
    }
    return out;
  }

  /** Instruments in a bucket of another category (from a file made before the category followed the bucket). */
  function _categoryMismatch({ data, summary }) {
    return summary.positions.filter(p => Object.hasOwn(data.buckets, p.bucket) && data.buckets[p.bucket].category !== p.category)
      .map(p => _hint(data, "warn", "rec_category_mismatch_t", "rec_category_mismatch_x", {
        name: p.name, bucket: p.bucket, category: Texts.categoryLabel(data, p.category),
        bucket_category: Texts.categoryLabel(data, data.buckets[p.bucket].category),
      }));
  }

  /**
   * Bonds held which fall due within a year (up to the day of the maturity), by the maturity the file holds or their series
   * tells, and those still held after the day: the redemption is to be recorded as a sale, or the day is wrong.
   */
  function _bondMaturities({ data, summary, now }) {
    return summary.positions.filter(p => p.category === "bonds" && !(p.quantity <= 0)).flatMap(p => {
      const maturity = Bonds.maturity(p);
      if(!maturity) return [];
      const days = Dates.daysBetween(now, maturity);
      if(days < 0) return [_hint(data, "warn", "rec_bond_past_t", "rec_bond_past_x", { name: p.name, date: Dates.dayMonthYear(maturity) })];
      if(!(days >= 0 && days <= 365)) return [];
      return [_hint(data, "warn", "rec_bond_t", "rec_bond_x", { name: p.name, date: Dates.monthYear(maturity) })];
    });
  }

  /**
   * Purchases (an opening quantity with its day, a buying transaction) in a currency other than the base currency for which no rate of
   * that currency, nor of the base currency where that is not the euro (the cross rate needs both), is stored in the seven days up to
   * the day of the purchase, the day among them: they are counted at the nearest stored rate, or today's. One hint says how many they are and from which day the oldest is; the rates come with the download
   * of prices. The currency of a purchase is the one its price is in: that of a transaction, that `paid` is in for an opening
   * quantity with a price paid, else the instrument's own.
   */
  function _purchaseRates({ data }) {
    const byId = new Map(data.assets.map(a => [a.id, a]));
    const purchases = [
      ...data.assets.filter(a => Number(a.opening_quantity || 0) > 0 && Dates.isDate(a.bought))
        .map(a => ({ currency: Base.isBlank(a.paid) ? a.currency : (a.paid_currency ?? a.currency), day: Dates.parse(a.bought) })),
      ...data.transactions.filter(t => t.type === "buy" && byId.has(t.asset_id))
        .map(t => ({ currency: t.currency ?? byId.get(t.asset_id).currency, day: Dates.parse(t.date) })),
    ].filter(p => p.currency !== Rates.base(data) && p.day);
    const stored = {}; // currency → the days a rate of it is stored for
    for(const [key, rates] of Object.entries(data.fx_history)) {
      const day = Dates.parse(key);
      for(const currency of Object.keys(rates)) (stored[currency] ||= new Set()).add(day);
    }
    const rateNear = (currency, day) => [0, 1, 2, 3, 4, 5, 6].some(back => stored[currency]?.has(Dates.addDays(day, -back)));
    // the euro is the axis of the rates: its rate is 1, and is never stored
    const lacking = purchases.filter(p => [p.currency, Rates.base(data)].some(currency => currency !== "EUR" && !rateNear(currency, p.day)));
    if(!lacking.length) return [];
    const since = lacking.map(p => p.day).sort()[0];
    return [_hint(data, "info", "rec_rates_t", "rec_rates_x", { count: lacking.length, date: Dates.dayMonthYear(since) })];
  }

  const RULES = [_emergencyFund, _planTargets, _bucketLimits, _bucketDrift, _sellThresholds, _stalePrices,
    _mortgage, _categoryMismatch, _bondMaturities, _purchaseRates];
  const ORDER = { warn: 0, info: 1, ok: 2 };

  /**
   * List of hints: level = ok / info / warn (texts already translated). Warnings come
   * first, then information, then what is in order; within a level, as the rules go.
   */
  function recommendations(data, on = null) {
    const now = Dates.parse(on) || Dates.today();
    const summary = Valuation.summary(data, now);
    return RULES.flatMap(rule => rule({ data, summary, now })).sort((a, b) => ORDER[a.level] - ORDER[b.level]);
  }

  return { recommendations };
})();
