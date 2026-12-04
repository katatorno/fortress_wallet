// scripts/core/wallet/rules.js
//
// A change of the wallet checks everything first and throws RuleError before changing
// anything. Here are that error and the checks of typed numbers and dates they share.

const Rules = (() => {
  /**
   * A refusal: `key` and `vars` are the message. A save that throws it has left the
   * data as it was.
   */
  class RuleError extends Error {
    constructor(key, vars = {}) { super(key); this.key = key; this.vars = vars; }
  }

  /** The level a refusal is shown at: "warn" for a key which starts with `warn_`, any other is an "err". */
  const level = (key) => /^warn_/.test(key) ? "warn" : "err";

  /** A number typed into a form, held between limits; `key` is the label's key, `row` names a table's row. */
  function number(data, v, key, min = -Infinity, max = Infinity, row = "") {
    const field = row ? `${row} · ${Texts.tr(data, key)}` : Texts.tr(data, key);
    if(!Base.isNumeric(v)) throw new RuleError("err_value_number", { field });
    const x = Number(v);
    if(x < min || x > max) {
      throw max === Infinity ? new RuleError("err_value_min", { field, min: Texts.num(data, min, min % 1 ? 2 : 0) })
        : new RuleError("err_value_range", { field, min: Texts.num(data, min), max: Texts.num(data, max) });
    }
    return x;
  }

  /** A percentage typed into a table: empty, or a number from 0 to 100. */
  const percent = (v, field) => {
    if(Base.isBlank(v)) return null;
    if(!Base.isNumeric(v) || Number(v) < 0 || Number(v) > 100) throw new RuleError("err_value_range", { field, min: 0, max: 100 });
    return Number(v);
  };

  /** A date typed into a form: empty (null), or one `Dates.parse` reads; `key` is the label's key. */
  function date(data, v, key) {
    if(Base.isBlank(v)) return null;
    try { return Dates.parse(v); }
    catch { throw new RuleError("err_date", { field: Texts.tr(data, key) }); }
  }

  /**
   * A day typed into a row of a table: empty (null), or a day of the calendar no later than `today`; a refusal names the
   * row and the column (`key` is the label's key).
   * @param {?string} today  "YYYY-MM-DD"
   * @param {string} row  the name of the row
   * @returns {?string}
   */
  function pastDay(data, v, key, today, row) {
    const field = `${row} · ${Texts.tr(data, key)}`;
    let day;
    try { day = date(data, v, key); }
    catch(e) {
      if(e instanceof RuleError) throw new RuleError(e.key, { field });
      throw e;
    }
    if(day && day > today) throw new RuleError("err_day_future", { field });
    return day;
  }

  return { RuleError, level, number, percent, date, pastDay };
})();
