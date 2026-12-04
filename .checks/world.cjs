// .checks/world.cjs
//
// The world the walks live in: today and the sessions before it, and the made-up answers of the two services (prices
// and rates) which the harness stands in for. Every day is counted from today, so a walk does not depend on the day it
// runs; the numbers are made up and the same on every run.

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
  const LEVEL = { NKE: 35.75, "NKE.DEX": 30.1, GPC: 121.27, "GALP.LIS": 21.53, GOLD: 3789, SILVER: 66 };
  const bar = (level, day) => {
    const c = level * (1 + 0.02 * Math.sin(ms(day) / 864e5 / 9));
    return { "1. open": (c * 0.995).toFixed(4), "2. high": (c * 1.01).toFixed(4), "3. low": (c * 0.98).toFixed(4), "4. close": c.toFixed(4), "5. volume": "1000" };
  };
  const weeklyBody = (symbol) => ({ "Meta Data": { "2. Symbol": symbol },
    "Weekly Time Series": Object.fromEntries([TODAY, ...SESSIONS.filter(d => weekdayOf(d) === 5).reverse()].map(d => [d, bar(LEVEL[symbol] || 50, d)])) });
  const dailyBody = (symbol) => ({ "Meta Data": { "2. Symbol": symbol },
    "Time Series (Daily)": Object.fromEntries([TOMORROW, TODAY, ...SESSIONS.slice(-100).reverse()].map(d => [d, bar(LEVEL[symbol] || 50, d)])) });
  const metalBody = (name) => ({ nominal: name,
    data: [TOMORROW, TODAY, ...SESSIONS.slice(-400).reverse()].map(d => ({ date: d, price: (Number(bar(LEVEL[name], d)["4. close"])).toFixed(3) })) });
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
    const fn = u.searchParams.get("function"), symbol = u.searchParams.get("symbol");
    return fn === "TIME_SERIES_WEEKLY" ? weeklyBody(symbol) : fn === "TIME_SERIES_DAILY" ? dailyBody(symbol) : metalBody(symbol);
  };
  /** The rows `[day, opening, close]` of a body of a kind of question: what the logic takes (`PriceHistory.takeAll`). */
  const rowsOf = (kind, body) => kind === "metal" ? body.data.map(r => [r.date, null, r.price])
    : Object.entries(body[kind === "weekly" ? "Weekly Time Series" : "Time Series (Daily)"]).map(([day, v]) => [day, kind === "daily" ? v["1. open"] : null, v["4. close"]]);
  const FUNCTIONS = { weekly: "TIME_SERIES_WEEKLY", daily: "TIME_SERIES_DAILY", metal: "GOLD_SILVER_HISTORY" };
  /** A request in a few words: the rates of a path, or the function and the symbol of a price question. */
  const nameOf = (x) => {
    const u = new URL(x.url);
    return u.hostname === "api.frankfurter.dev" ? `rates ${u.pathname}` : `${u.searchParams.get("function")} ${u.searchParams.get("symbol")}`;
  };
  return { ms, add, TODAY, TOMORROW, weekdayOf, isWeekday, L, SESSIONS, LEVEL, bar, weeklyBody, dailyBody, metalBody, ratesBody, bodyFor, rowsOf, FUNCTIONS, nameOf };
}

module.exports = { world };
