// scripts/core/chart-math.js
//
// The numbers behind the charts: the ranges of a history chart, the points a range
// shows, the points of a line which runs in steps or jumps on a day, the runs of a series which has gaps, the
// limits of an axis, from zero or close around the values, how its ticks are written, and the months a time axis names.

const ChartMath = (() => {
  /** How far back a history chart looks. */
  const RANGES = ["all", "five_years", "three_years", "year", "quarter", "month", "week"];

  /** The first day of a range ending on `to`; null for the whole history. */
  function rangeStart(range, to = Dates.today()) {
    const months = { five_years: 60, three_years: 36, year: 12, quarter: 3, month: 1 }[range];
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

  /**
   * The points of a line which holds each value until the next point's day and then jumps: each point after the first is
   * preceded by one on its own day at the value before, so the line runs level and then straight up or down.
   * [[a, 1], [b, 3], [c, 2]] gives [[a, 1], [b, 1], [b, 3], [c, 3], [c, 2]].
   * @param {Array<[string, number]>} points  by date, oldest first
   * @returns {Array<[string, number]>}
   */
  function stepPoints(points) {
    return points.flatMap((p, i) => i ? [[p[0], points[i - 1][1]], p] : [p]);
  }

  /**
   * The points of a line which jumps on a day: a point which has a third item (the value just before the day's moves) is
   * preceded by one on its own day at that value, so the line runs to the day at the value it had and then goes straight up
   * or down to the value after it. The points of the series stay as they are: this is for drawing the path alone. A third
   * item of null (not known) or none inserts nothing.
   * [[a, 1], [b, 3, 2], [c, 4]] gives [[a, 1], [b, 2], [b, 3, 2], [c, 4]].
   * @param {Array<[string, number, ?number]>} points  by date, oldest first
   * @returns {Array<Array>}
   */
  function jumpPoints(points) {
    return points.flatMap(p => typeof p[2] === "number" ? [[p[0], p[2]], p] : [p]);
  }

  /**
   * The runs of points which have a value: a point with none (null) ends the run before it and the next begins a new one,
   * so that a line is drawn through each run and not across the gap between two.
   * @param {Array<[string, ?number]>} points  by date, oldest first
   * @returns {Array<Array<[string, number]>>}
   */
  function runs(points) {
    const out = [];
    let run = null;
    for(const p of points) {
      if(p[1] === null || p[1] === undefined) run = null;
      else { if(!run) out.push(run = []); run.push(p); }
    }
    return out;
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

  /**
   * The months a time axis names, where it can name them: the first of each month which is a multiple of `every` months (so
   * January is always one: 1, 2, 3, 6 or 12), `every` the smallest of those with which two labels are at least 70 pixels
   * apart in `width` pixels. A period of about six years at most (2200 days) and more than two months has them; any other,
   * and one on which even a year is too close, none (null): the axis then names years.
   * @param {number} x0  first time (ms)
   * @param {number} x1  last time (ms)
   * @param {number} width  pixels the period is drawn in
   * @returns {?{every:number, times:number[]}} the times (ms) of the first days of those months, within the period and at least 16 pixels
   *   from its end (a label is about 45 pixels wide and is centred on its day: one nearer would run off the chart)
   */
  function monthTicks(x0, x1, width) {
    const days = (x1 - x0) / 86400000;
    if(days <= 62 || days > 2200) return null;
    const every = [1, 2, 3, 6, 12].find(e => e * 30.44 / days * width >= 70);
    if(!every) return null;
    const times = [];
    const first = new Date(x0);
    for(let y = first.getUTCFullYear(), m = first.getUTCMonth(); Date.UTC(y, m, 1) <= x1; m++) {
      const t = Date.UTC(y, m, 1);
      if(t >= x0 && m % every === 0 && (x1 - t) / (x1 - x0) * width >= 16) times.push(t);
    }
    return { every, times };
  }

  return { RANGES, rangeStart, clipPoints, stepPoints, jumpPoints, monthTicks, runs, niceMax, axisRange, tickLabels };
})();
