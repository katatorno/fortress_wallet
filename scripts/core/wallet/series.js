// scripts/core/wallet/series.js
//
// The retail treasury series of Poland (OTS, ROR, DOR, TOS, COI, EDO, ROS, ROD): what each is (how long it runs, how
// long a rate holds, whether its interest is added to it or paid out), what the name of a bond tells of it, and what a
// unit of it is worth on any day, counted from the rates its holder enters for its interest periods, day by day. The
// value is before tax and without the fee for redeeming it early: nothing is taken off.

const Series = (() => {
  /** What a unit of a series is sold for and is worth at the start, in zlotys. */
  const NOMINAL = 100;

  /**
   * The kinds, in the order of the table of the series. `months` the months from the purchase to the redemption,
   * `period` the months one rate holds for, `adds` whether the interest of a period is added to the bond, `fixed`
   * whether the first rate holds to the end, `pays` the months between two payments of interest (0 where it is added).
   */
  const KINDS = {
    OTS: { months: 3, period: 3, adds: false, fixed: true, pays: 3 },
    ROR: { months: 12, period: 12, adds: false, fixed: false, pays: 1 },
    DOR: { months: 24, period: 12, adds: false, fixed: false, pays: 1 },
    TOS: { months: 36, period: 12, adds: true, fixed: true, pays: 0 },
    COI: { months: 48, period: 12, adds: false, fixed: false, pays: 12 },
    EDO: { months: 120, period: 12, adds: true, fixed: false, pays: 0 },
    ROS: { months: 72, period: 12, adds: true, fixed: false, pays: 0 },
    ROD: { months: 144, period: 12, adds: true, fixed: false, pays: 0 },
  };

  /** A series and the month and year of its maturity, not inside a run of letters and digits. */
  const SERIES = /(?<![A-Za-z0-9])(OTS|ROR|DOR|TOS|COI|EDO|ROS|ROD)(\d{2})(\d{2})(?![A-Za-z0-9])/gi;

  /** Whether `kind` is one of the kinds (a text which is the name of one, no other value). */
  const _isKind = (kind) => typeof kind === "string" && Object.hasOwn(KINDS, kind);

  /**
   * How many rates a kind has: one where the first holds to the end, else one for each period of it.
   * @param {string} kind
   * @returns {number} 0 for what is no kind
   */
  function count(kind) {
    if(!_isKind(kind)) return 0;
    const { months, period, fixed } = KINDS[kind];
    return fixed ? 1 : months / period;
  }

  /**
   * What the name of a bond tells: the first series in its name, else in its ticker, with a month from 01 to 12. The
   * maturity is the first day of that month, the purchase the first day of the month the series' months before it, the
   * price paid 100, but for an instrument in zlotys only.
   * @returns {{kind:string, maturity:string, bought:string, paid:?number}|null}
   */
  function _named(asset) {
    for(const text of [asset.name, asset.ticker]) {
      for(const [, series, month, year] of String(text ?? "").matchAll(SERIES)) {
        if(Number(month) < 1 || Number(month) > 12) continue;
        const kind = series.toUpperCase();
        const maturity = Dates.iso(2000 + Number(year), Number(month), 1);
        return { kind, maturity, bought: Dates.addMonths(maturity, -KINDS[kind].months), paid: asset.currency === "PLN" ? NOMINAL : null };
      }
    }
    return null;
  }

  /**
   * What is known of a bond: the maturity, the day of the purchase and the price paid which the file holds, and where
   * it holds none, those of the series in the name; and its kind, the file's `bond_kind` or, where it has none, the
   * series of the name. Only an instrument in zlotys has a kind (and a price paid from the name).
   * @param {object} asset
   * @returns {{kind:?string, maturity:?string, bought:?string, paid:?number, named:string[]}} `named` the fields among
   *   the maturity, the purchase and the price paid which came from the name (the kind is not named)
   */
  function known(asset) {
    const blank = (v) => Base.isBlank(v);
    const wanted = blank(asset.maturity) || blank(asset.bought) || blank(asset.paid) || blank(asset.bond_kind);
    const series = wanted ? _named(asset) : null;
    const named = [];
    const field = (name, file, own) => {
      if(!blank(file)) return own(file);
      if(series?.[name] == null) return null;
      named.push(name);
      return series[name];
    };
    const day = (v) => Dates.parse(v);
    const maturity = field("maturity", asset.maturity, day);
    const bought = field("bought", asset.bought, day);
    const paid = field("paid", asset.paid, Number);
    const own = blank(asset.bond_kind) ? (series?.kind ?? null) : (_isKind(asset.bond_kind) ? asset.bond_kind : null);
    return { kind: asset.currency === "PLN" ? own : null, maturity, bought, paid, named };
  }

  /** The rates the file holds for a bond (`bond_rates`), as numbers, in the order of the periods; none where it has none. */
  const rates = (asset) => Array.isArray(asset.bond_rates) ? asset.bond_rates.map(Number) : [];

  // What a kind bought on a day is made of: its periods and the days its interest is paid. It does not change with the
  // rates or the day asked about, and is looked at for every day of a chart, so it is made once for each.
  const _plans = new Map();

  /** The periods (`n`, `from`, `to`, and the days they last) and the days of payment of a kind bought on `bought`. */
  function _plan(kind, bought) {
    const key = `${kind} ${bought}`;
    if(_plans.has(key)) return _plans.get(key);
    const { months, period, pays } = KINDS[kind];
    const plan = {
      periods: Array.from({ length: months / period }, (_, i) => {
        const from = Dates.addMonths(bought, i * period), to = Dates.addMonths(bought, (i + 1) * period);
        return { n: i + 1, from, to, days: Dates.daysBetween(from, to) };
      }),
      paid: pays ? Array.from({ length: months / pays + 1 }, (_, k) => Dates.addMonths(bought, k * pays)) : [],
    };
    if(_plans.size > 500) _plans.clear();
    _plans.set(key, plan);
    return plan;
  }

  /**
   * The period of an interest which is added: the value of a unit at its start grows by the rate over the part of the
   * period which has passed. Nothing is rounded on the way: only what is given is, to the grosz.
   * @returns {{end:number, interest:?number, price:number}} `end` the unrounded value at the end (or on the day)
   */
  function _added(start, rate, part) {
    const end = rate === null ? start : start * (1 + rate / 100 * part);
    return { end, interest: rate === null ? null : Base.round2(Base.round2(end) - Base.round2(start)), price: Base.round2(end) };
  }

  /**
   * The period of an interest which is paid: a payment every `pays` months from the day of the purchase, each of the
   * rate over those months, rounded to the grosz; a unit is worth 100 and what has gathered since the last payment.
   * `interest` is the payments of the period up to `day`, and what has gathered.
   */
  function _paid(plan, kind, p, rate, day, running) {
    const { pays, period } = KINDS[kind];
    if(rate === null) return { interest: null, price: NOMINAL };
    const gathers = NOMINAL * rate / 100 * pays / 12;
    const before = (p.n - 1) * period / pays;                       // the payments before this period
    let done = before;                                              // the payments up to `day`, those before it too
    while(done < before + period / pays && plan.paid[done + 1] <= day) done += 1;
    const sum = (done - before) * Base.round2(gathers);
    if(!running) return { interest: Base.round2(sum), price: NOMINAL };
    const since = plan.paid[done];
    const gathered = Base.round2(gathers * Dates.daysBetween(since, day) / Dates.daysBetween(since, plan.paid[done + 1]));
    return { interest: Base.round2(sum + gathered), price: Base.round2(NOMINAL + gathered) };
  }

  /**
   * The periods of a bond's rates which have begun by `on` (today by default), for one unit: `n` from 1, `from` the
   * day it begins (the day of the purchase plus the months of the periods before it) and `to` the first day after it,
   * `rate` the percent a year which holds in it (the first of the file's for a kind with a fixed rate), null where none is
   * entered, `running` while `on` is before `to`, `interest` what a unit gave in it up to `on` and `price` what a unit is
   * worth at its end, or on `on` in one running (see docs/calculations.md for how). Empty for an instrument which is no bond, has
   * no kind or no day of purchase, and before the day of purchase.
   * @param {object} asset
   * @param {?string} [on]
   * @returns {Array<{n:number, from:string, to:string, rate:?number, running:boolean, interest:?number, price:number}>}
   */
  function periods(asset, on = null) {
    const day = Dates.parse(on) || Dates.today();
    const { kind, bought } = asset.category === "bonds" ? known(asset) : {};
    if(!kind || !bought || day < bought) return [];
    const plan = _plan(kind, bought), file = rates(asset), { adds, fixed } = KINDS[kind];
    const out = [];
    let value = NOMINAL; // of a unit at the start of the period, an interest which is added
    for(const p of plan.periods) {
      if(p.from > day) break;
      const given = fixed ? file[0] : file[p.n - 1];
      const rate = Number.isFinite(given) ? given : null;
      const running = day < p.to;
      const gave = adds
        ? _added(value, rate, running ? Dates.daysBetween(p.from, day) / p.days : 1)
        : _paid(plan, kind, p, rate, day, running);
      if(adds) value = gave.end;
      out.push({ n: p.n, from: p.from, to: p.to, rate, running, interest: gave.interest, price: gave.price });
    }
    return out;
  }

  /**
   * What a unit of a bond is worth on `on` (today by default), counted from its rates: that of the last period begun,
   * 100 before the day of purchase, and after the redemption what it was worth on that day. Null where the rates do not
   * give it: the instrument is no bond, has no kind, no day of purchase or no rate at all; the price entered holds then.
   * @param {object} asset
   * @param {?string} [on]
   * @returns {?number}
   */
  function price(asset, on = null) {
    if(asset.category !== "bonds" || !rates(asset).length) return null;
    const { kind, bought } = known(asset);
    if(!kind || !bought) return null;
    const day = Dates.parse(on) || Dates.today();
    return day < bought ? NOMINAL : periods(asset, day).at(-1).price;
  }

  return { NOMINAL, KINDS, count, known, rates, periods, price };
})();
