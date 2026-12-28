// .checks/world.cjs
//
// The world the walks live in: today and the sessions before it, and the made-up answers of the two services (the
// go-between for the prices and the rates) which the harness stands in for. Every day is counted from today, so a
// walk does not depend on the day it runs; the numbers are made up and the same on every run.

/**
 * Days and the stand-in services' answers, counted from the app's own `today`.
 * @param {object} core  the wallet logic (`loadCore()` of the tree under test)
 */
function world(core) {
  const ms = (day) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  const add = (day, n) => new Date(ms(day) + n * 864e5).toISOString().slice(0, 10);
  const TODAY = core.Dates.today(), TOMORROW = add(TODAY, 1);
  const weekdayOf = (day) => new Date(ms(day)).getUTCDay();
  const isWeekday = (day) => weekdayOf(day) >= 1 && weekdayOf(day) <= 5;
  // the last session: the last weekday before today
  let L = add(TODAY, -1);
  while(!isWeekday(L)) L = add(L, -1);
  const SESSIONS = [];
  for(let d = add(TODAY, -800); d <= L; d = add(d, 1)) if(isWeekday(d)) SESSIONS.push(d);
  // what a free key reaches: the last year of quotes (an earlier day is no refusal, the rows just start later)
  const REACH = add(TODAY, -365);
  const LEVEL = { "NKE.US": 35.75, "GPC.US": 121.27, "GALP.LS": 21.53, "WEBN.XETRA": 41.2, "PKN.WAR": 62.4, "XAUUSD.FOREX": 3789, "XAGUSD.FOREX": 66 };
  const bar = (level, day) => {
    const c = level * (1 + 0.02 * Math.sin(ms(day) / 864e5 / 9));
    return { date: day, open: Number((c * 0.995).toFixed(4)), close: Number(c.toFixed(4)) };
  };
  // the last Saturday before the last session: a day with a row which is no session
  let SATURDAY = L;
  while(weekdayOf(SATURDAY) !== 6) SATURDAY = add(SATURDAY, -1);
  /**
   * What the go-between answers to `GET /eod/<symbol>?from=<day>`, the rows by day: one of every session from the day asked (or from
   * where a free key reaches) to the last one, and three which must not be taken, at 999: that Saturday, the day of today (a session
   * which has not closed, or no session) and tomorrow's.
   */
  const eodBody = (symbol, from) => {
    const first = from > REACH ? from : REACH;
    const days = [...SESSIONS.filter(d => d >= first), ...[SATURDAY, TODAY, TOMORROW].filter(d => d >= first)].sort();
    return days.map(d => bar(SESSIONS.includes(d) ? LEVEL[symbol] || 50 : 999, d));
  };
  const ratesBody = (codes, since) => {
    const days = SESSIONS.filter(d => d >= since);
    return { amount: 1.0, base: "EUR", start_date: days[0] || since, end_date: days.at(-1) || since,
      rates: Object.fromEntries(days.map(d => [d, Object.fromEntries(codes.map(c => [c, Number(((c === "USD" ? 1.08 : 4.3) * (1 + 0.01 * Math.sin(ms(d) / 864e5 / 20))).toFixed(4))]))])) };
  };
  let latestAsked = 0;
  /** The answer of a stand-in service to a request `u` (a URL): the newest rates differ each time they are asked, so a kept answer shows. */
  const bodyFor = (u) => {
    if(u.hostname === "api.frankfurter.dev") {
      if(u.pathname.endsWith("/latest")) {
        latestAsked++;
        return { amount: 1.0, base: "EUR", date: L, rates: Object.fromEntries(u.searchParams.get("symbols").split(",").map(c => [c, Number(((c === "USD" ? 1.08 : 4.3) + latestAsked / 1000).toFixed(4))])) };
      }
      return ratesBody(u.searchParams.get("symbols").split(","), u.pathname.split("/")[2].replace("..", ""));
    }
    return eodBody(u.pathname.split("/")[2], u.searchParams.get("from"));
  };
  /** The rows `[day, opening, close]` the logic takes (`PriceHistory.takeAll`) of what the go-between answers for a symbol from a day. */
  const rowsOf = (symbol, from) => eodBody(symbol, from).map(r => [r.date, r.open, r.close]);
  /** A request in a few words: the rates of a path, or the symbol of a price question. */
  const nameOf = (x) => {
    const u = new URL(x.url);
    return u.hostname === "api.frankfurter.dev" ? `rates ${u.pathname}` : `eod ${u.pathname.split("/")[2]}`;
  };
  /** The symbol a request asks of the go-between, or "rates" for a request to the rate service. */
  const symbolOf = (x) => { const u = new URL(x.url); return u.hostname === "api.frankfurter.dev" ? "rates" : u.pathname.split("/")[2]; };
  return { ms, add, TODAY, TOMORROW, weekdayOf, isWeekday, L, SESSIONS, REACH, LEVEL, bar, eodBody, ratesBody, bodyFor, rowsOf, nameOf, symbolOf };
}

module.exports = { world };
