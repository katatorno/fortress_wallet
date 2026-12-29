// scripts/core/dates.js
//
// Dates are ISO strings "YYYY-MM-DD" everywhere (they sort and compare as text): today,
// what counts as a date and as a day alone, reading a value as one, days and months
// added, days between and the weekdays among them, and how a date is shown.

const Dates = (() => {
  const pad = (n) => String(n).padStart(2, "0");
  /** A date from its year, month and day, written "YYYY-MM-DD". */
  const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

  /** Today's date by the clock of this device. */
  function today() {
    const now = new Date();
    return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  /** Whether a text begins with a date of the calendar, "YYYY-MM-DD"; a time may follow. */
  function isDate(text) {
    const parts = String(text).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(!parts) return false;
    const [y, m, d] = parts.slice(1).map(Number);
    // a day the calendar does not have rolls over into another one
    const day = new Date(0);
    day.setUTCFullYear(y, m - 1, d);
    return day.getUTCFullYear() === y && day.getUTCMonth() === m - 1 && day.getUTCDate() === d;
  }

  /** Whether a value is a date of the calendar written alone: a text "YYYY-MM-DD", nothing after it. */
  const isDay = (v) => typeof v === "string" && v.length === 10 && isDate(v);

  /** A value as a day "YYYY-MM-DD": a Date's day, or the first ten characters of a text, which must be a date of the calendar; null for a blank one. */
  function parse(v) {
    if(Base.isBlank(v)) return null;
    const s = v instanceof Date ? iso(v.getFullYear(), v.getMonth() + 1, v.getDate()) : String(v).slice(0, 10);
    if(!isDate(s)) throw new Error(`Invalid date: ${v}`);
    return s;
  }

  /** A day "YYYY-MM-DD" as days counted from 1970-01-01; a year below 100 stays what it says. */
  function _number(day) {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(0).setUTCFullYear(y, m - 1, d) / 86400000;
  }

  /** The day n days after a day "YYYY-MM-DD", before it when n is below 0. */
  function addDays(day, n) {
    const then = new Date((_number(day) + n) * 86400000);
    return `${String(then.getUTCFullYear()).padStart(4, "0")}-${pad(then.getUTCMonth() + 1)}-${pad(then.getUTCDate())}`;
  }

  /**
   * How many of the days from `from` to `to`, both counted, fall on one of the weekdays
   * given (0 Sunday … 6 Saturday); none when `to` is before `from`.
   * @param {string} from  "YYYY-MM-DD"
   * @param {string} to    "YYYY-MM-DD"
   * @param {number[]} weekdays
   */
  function countDays(from, to, weekdays) {
    const length = _number(to) - _number(from) + 1;
    if(length <= 0) return 0;
    const first = (((_number(from) + 4) % 7) + 7) % 7; // 1970-01-01 was a Thursday
    return weekdays.reduce((n, day) => n + Math.floor((length - 1 - (day - first + 7) % 7) / 7) + 1, 0);
  }

  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

  /** Same day n months later (clamped to the month's last day), as Python's add_months. */
  function addMonths(date, n) {
    const [y0, m0, d] = date.split("-").map(Number);
    const total = (m0 - 1) + n;
    const y = y0 + Math.floor(total / 12);
    const m = ((total % 12) + 12) % 12 + 1;
    return iso(y, m, Math.min(d, daysInMonth(y, m)));
  }

  /** The days from `a` to `b`, both "YYYY-MM-DD"; below 0 when `b` is the earlier. */
  function daysBetween(a, b) {
    const ms = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
    return Math.round((ms(b) - ms(a)) / 86400000);
  }

  /** The weekday of a day "YYYY-MM-DD": 0 for Sunday to 6 for Saturday; null for what is no day of the calendar. */
  const weekday = (day) => isDay(day) ? new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10))).getUTCDay() : null;

  /** A date as "MM.YYYY", a dash for none. */
  const monthYear = (date) => date ? `${date.slice(5, 7)}.${date.slice(0, 4)}` : "–";
  /** A date as "DD.MM.YYYY", a dash for none. */
  const dayMonthYear = (date) => date ? `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}` : "–";

  return { iso, today, isDate, isDay, parse, addDays, countDays, addMonths, daysBetween, weekday, monthYear, dayMonthYear };
})();
