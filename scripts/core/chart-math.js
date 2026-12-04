// scripts/core/chart-math.js
//
// The numbers behind the charts: the ranges of a history chart, the points a range
// shows, the limits of an axis, from zero or close around the values, and how its ticks are written.

const ChartMath = (() => {
  /** How far back a history chart looks. */
  const RANGES = ["all", "year", "quarter", "month", "week"];

  /** The first day of a range ending on `to`; null for the whole history. */
  function rangeStart(range, to = Dates.today()) {
    const months = { year: 12, quarter: 3, month: 1 }[range];
    if(months) return Dates.addMonths(to, -months);
    if(range !== "week") return null;
    const [y, m, d] = to.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10);
  }

  /**
   * The points of a series from `from` on. The value that stood on the first day
   * opens the line, carried from the last point before it.
   * @param {Array<[string, number]>} points  by date, oldest first
   */
  function clipPoints(points, from) {
    if(!from) return points;
    const inside = points.filter(p => p[0] >= from);
    const before = points.filter(p => p[0] < from).pop();
    return before && inside[0]?.[0] !== from ? [[from, before[1]], ...inside] : inside;
  }

  /** A round upper limit of an axis which starts at zero; 1 for nothing above it. */
  function niceMax(v) {
    if(!(v > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for(const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if(m * p >= v) return m * p;
    return 10 * p;
  }

  /**
   * An axis close around the values: round limits and four or so even steps, none below a grosz (the ticks are kept to two
   * decimals, so that no two of them are alike): a range narrower than four of them gets fewer.
   */
  function axisRange(min, max) {
    const raw = Math.max((max - min) / 4 || Math.max(Math.abs(max) / 100, 1), 0.01);
    const unit = Math.pow(10, Math.floor(Math.log10(raw)));
    // a step of 2.5 units is a step of two decimals only from a unit of a tenth
    const step = [1, 2, 2.5, 5, 10].filter(m => m !== 2.5 || unit >= 0.1).map(m => m * unit).find(s => s >= raw);
    const lo = Math.floor(min / step) * step;
    const hi = Math.max(Math.ceil(max / step) * step, lo + step);
    const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => Base.round2(lo + i * step));
    return { lo, hi, step, ticks };
  }

  /**
   * How the ticks of a value axis are written, all alike and each exactly: in one `unit`, a million where the largest tick
   * is a million or more and every tick a whole number of hundreds of thousands, a thousand where the largest is a thousand
   * or more and every tick a whole number of thousands, else 1; and with the fewest `decimals` (0, 1 or 2) with which every
   * tick over the unit is written as it is (two where none does). Two ticks are therefore never written alike.
   * @param {number[]} ticks
   * @returns {{unit:number, decimals:number}}
   */
  function tickLabels(ticks) {
    const top = Math.max(...ticks.map(Math.abs));
    const whole = (t, step) => Math.abs(t / step - Math.round(t / step)) < 1e-9;
    const unit = top >= 1e6 && ticks.every(t => whole(t, 1e5)) ? 1e6 : top >= 1e3 && ticks.every(t => whole(t, 1e3)) ? 1e3 : 1;
    const decimals = [0, 1, 2].find(d => ticks.every(t => Math.abs(t / unit - Number((t / unit).toFixed(d))) < 1e-9)) ?? 2;
    return { unit, decimals };
  }

  return { RANGES, rangeStart, clipPoints, niceMax, axisRange, tickLabels };
})();
