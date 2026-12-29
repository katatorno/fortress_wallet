// scripts/core/wallet/plan.js
//
// The contribution calculator: an amount split without selling (emergency fund,
// prepayment pot, then what is left by the plan of investing: the bought categories in it and the accounts in it,
// purchases by target), and recording it.

const Plan = (() => {
  /**
   * Splits an amount without selling: tops up the most underweight positions first
   * until they reach a common level; once everything is on target, splits by targets.
   */
  function waterfill(current, targets, amount) {
    const keys = Object.keys(targets).filter(k => (targets[k] || 0) > 0);
    const result = Object.fromEntries(Object.keys(targets).map(k => [k, 0]));
    if(amount <= 0 || !keys.length) return result;
    const tw = keys.reduce((s, k) => s + targets[k], 0);
    const w = Object.fromEntries(keys.map(k => [k, targets[k] / tw]));
    const cur = Object.fromEntries(keys.map(k => [k, Math.max(Number(current[k] || 0), 0)]));
    const need = (level) => keys.reduce((s, k) => s + Math.max(0, w[k] * level - cur[k]), 0);
    let lo = 0, hi = keys.reduce((s, k) => s + cur[k], 0) + amount;
    while(need(hi) < amount) hi *= 2;
    for(let it = 0; it < 200; it++) {
      const mid = (lo + hi) / 2;
      if(need(mid) < amount) lo = mid; else hi = mid;
    }
    const alloc = Object.fromEntries(keys.map(k => [k, Math.max(0, w[k] * hi - cur[k])]));
    const s = keys.reduce((acc, k) => acc + alloc[k], 0);
    for(const k of keys) result[k] = s ? alloc[k] * amount / s : 0;
    return result;
  }

  /** Why a bucket gets nothing of `sum`, and from which amount it would. */
  function _bucketWaits(data, values, shares, bucket, sum) {
    const keys = Object.keys(shares);
    const weight = keys.reduce((s, k) => s + shares[k], 0);
    const total = keys.reduce((s, k) => s + (values[k] || 0), 0);
    // waterfill reaches the bucket once the common level passes what it holds per share
    const level = (values[bucket] || 0) / (shares[bucket] / weight);
    const from = keys.reduce((s, k) => s + Math.max(0, shares[k] / weight * level - (values[k] || 0)), 0);
    return Texts.tr(data, "note_bucket_waits", {
      bucket, current: Texts.num(data, total ? (values[bucket] || 0) / total * 100 : 0, 1),
      target: Texts.num(data, shares[bucket] / weight * 100), amount: Texts.money(data, sum), from: Texts.money(data, from),
    });
  }

  /**
   * What to do with an amount: emergency fund → prepayment pot → purchases by target.
   * @typedef {object} Contribution
   * @property {number} amount  in the base currency
   * @property {Array<object>} lines  what to do, in order; each has a `kind` and its amount in the base currency in `base`:
   *   `cash` (`account_id`, `label`: an amount for an account), `buy` (`asset_id`, `label`, `ticker`, `units`,
   *   `price`, `currency`: a purchase), `skip` (`asset_id`, `ticker`, `label`: an instrument bought nothing of,
   *   and why) or `unassigned` (`label`, `bucket` if there is one: money left to place by hand)
   * @property {string[]} notes  what the lines do not say (an emergency fund still short, a bucket which waits, room left)
   * @property {Object<string, number>} before_pct  the share of each item of the plan in the sum of the plan before, in percent, by
   *   `Valuation.planKey` (a category's id, an account's id after `account:`)
   * @property {Object<string, number>} after_pct  and after the plan: the purchases, and the cash lines put on the accounts of the plan
   */

  /** What the cash lines put on each account, by account id, in the base currency (an object with no prototype: an id is any text). */
  function _booked(lines) {
    const out = Object.create(null);
    for(const ln of lines) if(ln.kind === "cash" && ln.account_id) out[ln.account_id] = (out[ln.account_id] || 0) + ln.base;
    return out;
  }

  /** What the categories and the buckets hold once the purchases among the lines are made, each by its name (the base currency). */
  function _afterPurchases(lines, byId, cats, buckets) {
    const catsAfter = { ...cats }, bucketsAfter = { ...buckets };
    for(const ln of lines) {
      if(ln.kind !== "buy") continue;
      const p = byId[ln.asset_id];
      catsAfter[p.category] = (catsAfter[p.category] || 0) + ln.base;
      bucketsAfter[p.bucket] = (bucketsAfter[p.bucket] || 0) + ln.base;
    }
    return { catsAfter, bucketsAfter };
  }

  /** What the buckets with a limit have room for once the purchases are made (the bucket and its category both counted after them): a note for each. */
  function _roomNotes(data, catsAfter, bucketsAfter) {
    return Object.entries(data.buckets).filter(([, cfg]) => cfg.max_pct_in_category).map(([b, cfg]) => {
      const room = Math.max(0, Number(cfg.max_pct_in_category) / 100 * (catsAfter[cfg.category] || 0) - (bucketsAfter[b] || 0));
      return Texts.tr(data, "note_bucket_room", { bucket: b, room: Texts.money(data, room), limit: Texts.num(data, cfg.max_pct_in_category) });
    });
  }

  /**
   * The plan of an amount of the base currency: `fillEmergency` puts the emergency fund first (a project which does not keep it
   * has none to fill, whatever the flag says), `prepaySharePct` (the settings' by default) is the part of the rest for the
   * prepayment pot. What is left is split by the plan of investing (`Settings.planItems`) among the categories in it which are
   * bought and the accounts in it which have a target above 0, each by its target and as much below it as it is (`waterfill`): an
   * account is a cash line, and counts with what the lines before put on it; a category outside the plan, and an account outside it,
   * get nothing.
   * @returns {Contribution}
   */
  function contribution(data, amount, fillEmergency = true, prepaySharePct = null) {
    const s = data.settings;
    const lines = [], notes = [];
    let left = Number(amount);

    if(fillEmergency && Parts.kept(data, "emergency")) {
      const deficit = Valuation.emergencyFund(data).missing;
      const e = Math.min(deficit, left);
      if(e > 0.005) {
        const acc = Cash.account(data, "emergency");
        lines.push({ kind: "cash", account_id: acc ? acc.id : null, label: Texts.roleLabel(data, "emergency"), base: e });
        left -= e;
      }
      if(deficit > e) {
        notes.push(Texts.tr(data, "note_emergency_short", { missing: Texts.money(data, deficit - e) }));
        left = Math.max(left, 0);
      }
    }

    const share = Number(prepaySharePct ?? s.prepay_share_pct);
    if(left > 0.005 && share > 0 && Number(data.mortgage.amount)) {
      const p = left * share / 100;
      const acc = Cash.account(data, "prepay");
      lines.push({ kind: "cash", account_id: acc ? acc.id : null, label: Texts.roleLabel(data, "prepay"), base: p });
      left -= p;
    }

    const pos = Valuation.positions(data);
    const byId = Object.fromEntries(pos.map(p => [p.id, p]));
    const cats = Valuation.categoryValues(data, pos);
    const buckets = Valuation.bucketValues(data, pos);
    // who takes part: the bought categories of the plan, and the accounts of the plan which have a target
    const items = Settings.planItems(data).filter(i => i.in_plan && (i.kind === "account" ? i.target_pct > 0 : i.buy));
    const targets = Object.fromEntries(items.map(i => [Valuation.planKey(i), i.target_pct]));
    const current = Object.fromEntries(Valuation.planRows(data, cats, _booked(lines)).map(r => [Valuation.planKey(r), r.value]));
    if(left > 0.005 && !items.length) { // an account in the plan is a taker too: the note says so only where there is one
      notes.push(Texts.tr(data, Settings.planItems(data).some(i => i.kind === "account" && i.in_plan) ? "note_plan_nobody" : "note_no_buy_categories"));
    }
    const alloc = left > 0.005 ? waterfill(current, targets, left) : {};

    for(const item of items.filter(i => i.kind === "account")) {
      const sum = alloc[Valuation.planKey(item)] || 0;
      if(sum > 0.005) lines.push({ kind: "cash", account_id: item.id, label: Texts.accountLabel(data, item.id), base: sum });
    }
    for(const { id: cat } of items.filter(i => i.kind === "category")) {
      const sum = alloc[cat] || 0;
      if(sum <= 0.005) continue;
      const shares = Object.fromEntries(Object.entries(data.buckets)
        .filter(([, cfg]) => cfg.category === cat && Number(cfg.target_pct_in_category || 0) > 0)
        .map(([b, cfg]) => [b, Number(cfg.target_pct_in_category)]));
      if(!Object.keys(shares).length) {
        lines.push({ kind: "unassigned", label: Texts.tr(data, "plan_choose_instrument", { category: Texts.categoryLabel(data, cat) }), base: sum });
        continue;
      }
      for(const [b, bucketSum] of Object.entries(waterfill(buckets, shares, sum))) {
        const waits = bucketSum <= 0.005; // the whole amount is catching up in other buckets
        if(waits) notes.push(_bucketWaits(data, buckets, shares, b, sum));
        const members = pos.filter(p => p.bucket === b && Number(p.target_in_bucket || 0) > 0);
        if(!members.length) {
          if(bucketSum > 0.005) {
            lines.push({ kind: "unassigned", bucket: b, label: Texts.tr(data, "plan_no_targets", { bucket: b }), base: bucketSum });
          }
          continue;
        }
        const aAlloc = waterfill(
          Object.fromEntries(members.map(p => [p.id, p.value_base])),
          Object.fromEntries(members.map(p => [p.id, Number(p.target_in_bucket)])), bucketSum);
        // every instrument with a percentage gets a line: a purchase (units may be
        // fractional), or why there is none
        for(const p of members) {
          const bought = aAlloc[p.id] || 0;
          const unit = p.unit_base;
          if(bought > 0.005 && unit > 0) {
            lines.push({ kind: "buy", asset_id: p.id, label: p.name, ticker: p.ticker || "",
              base: bought, units: bought / unit, price: Number(p.price), currency: p.currency });
          }
          else {
            const why = unit <= 0 ? "plan_skip_price" : waits ? "plan_skip_bucket" : "plan_skip_target";
            lines.push({ kind: "skip", asset_id: p.id, ticker: p.ticker || "", base: bought,
              label: Texts.tr(data, why, { name: p.name, bucket: b }) });
          }
        }
      }
    }

    const { catsAfter, bucketsAfter } = _afterPurchases(lines, byId, cats, buckets);
    notes.push(..._roomNotes(data, catsAfter, bucketsAfter));
    return { amount: Number(amount), lines, notes, before_pct: Valuation.planShares(data, cats), after_pct: Valuation.planShares(data, catsAfter, _booked(lines)) };
  }

  /**
   * The plan of an amount which goes whole into the purchases of one category: no emergency fund, no
   * prepayment pot, no other category bought and no account, as `contribution` plans it for the wallet with that category alone,
   * in the plan and with the whole 100 as its target, whatever the plan says of it (one outside the plan is bought too, if it is
   * bought at all).
   * @returns {Contribution}
   */
  function purchases(data, category, amount) {
    const own = Object.hasOwn(data.categories, category) ? { ...data.categories[category], in_plan: true, target_pct: 100 } : { buy: false };
    const alone = { ...data, cash: data.cash.map(a => ({ ...a, in_plan: false })), categories: { [category]: own } };
    return contribution(alone, amount, false, 0);
  }

  /** What the purchases of a plan cost in all, in the base currency. */
  const spent = (plan) => plan.lines.filter(l => l.kind === "buy").reduce((a, l) => a + l.base, 0);

  /** The quantity a purchase of a plan records. */
  const _quantity = (line) => Math.round(line.units * 1e6) / 1e6;

  /** The account of a cash line, and what the line puts on it: its amount in the base currency, in the account's currency. */
  function _booking(data, line) {
    const account = data.cash.find(c => c.id === line.account_id);
    return account && { account, amount: Rates.fromBase(data, line.base, account.currency || "EUR") };
  }

  /**
   * Every line of a plan, as `apply` would record it: the account of a cash line and the
   * instrument of a purchase are there, and every amount and quantity is a finite
   * number, the balances the cash lines lead to, each in its currency, too. Throws
   * Rules.RuleError.
   */
  function _checkLines(data, lines) {
    const refuse = (key, field) => { throw new Rules.RuleError(key, { field: Texts.tr(data, field) }); };
    const balances = new Map();
    for(const ln of lines) {
      if(!Number.isFinite(Number(ln.base))) refuse("err_value_number", "calc_amount");
      if(ln.kind === "cash" && ln.account_id) {
        const booking = _booking(data, ln);
        if(!booking) refuse("err_value_choice", "col_account");
        const { account, amount } = booking;
        const balance = balances.get(account) ?? Number(account.amount || 0);
        if(!Cash.countable(balance, amount)) refuse("err_value_number", "calc_amount");
        balances.set(account, balance + Base.round2(amount));
      }
      else if(ln.kind === "buy") {
        if(!data.assets.some(a => a.id === ln.asset_id)) refuse("err_value_choice", "field_instrument");
        if(!Number.isFinite(_quantity(ln))) refuse("err_value_number", "col_quantity");
        if(!Base.isNumeric(ln.price) || Number(ln.price) < 0) refuse("err_value_number", "col_price");
      }
    }
  }

  /**
   * Records a plan: its cash into the accounts, converted into each one's currency, its
   * purchases as transactions. The date and every line are checked first (see
   * `_checkLines`); throws Rules.RuleError and leaves the data as it was.
   * @param {string} [on]  an empty date is today
   */
  function apply(data, plan, on = null) {
    const date = Rules.date(data, on, "field_date") || Dates.today();
    _checkLines(data, plan.lines);
    const note = Texts.tr(data, "note_from_calculator");
    for(const ln of plan.lines) {
      if(ln.kind === "cash" && ln.account_id) Cash.add(data, ln.account_id, _booking(data, ln).amount, note, date);
      else if(ln.kind === "buy") {
        data.transactions.push({ id: Base.newId(), date, asset_id: ln.asset_id, type: "buy",
          quantity: _quantity(ln), price: ln.price, currency: null, fee: 0, note });
      }
    }
  }

  return { waterfill, contribution, purchases, spent, apply };
})();
