// .checks/walks/prices.cjs
//
// The download of prices and rates in the price window, through the go-between: the questions asked in the list's order with the key in a header, the days which are taken and those which are not, the limit halfway, the key refused, a symbol the service does not know, asking too fast (the wait, and a stop during it), a refusal of the service asked once more at the end, a wallet of format 18 asking for a new key, and the window opened from a tab.

"use strict";

module.exports = async function walk(h) {
  const { js, waitFor, quiet, shot, check, see, state, core, inPhase, bare, KEY, clear, wallet, rowsOf, ratesBody, symbolOf, proxy, L, LEVEL } = h;
  // The price service of this walk is the go-between of app.ini, whose answers are made up (`world.cjs`): a row of every session from the day
  // asked, and three days which are not to be taken (a Saturday, today, tomorrow). It refuses in the words the real one uses
  // (`key`, `limit`, `symbol`, `service`, `pace`, with `Retry-After` for the last). Every text is asked of the page by its key, so the walk
  // runs in any of the languages. The states each question shows are taken by an observer in the page, so no state is lost to a slow poll.
  const PROXY_HOST = new URL(proxy).hostname;
  const KEY2 = "SECONDKEY5678ABCD";
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.rowOf = (name) => [...document.querySelectorAll('.view .edit-grid tbody tr')].find(r => r.querySelector('input')?.value === name);
    window.typeSymbol = (name, text) => { const r = rowOf(name); if(!r) return 'no row ' + name; r.querySelector('.quote-cell').click(); const d = dlg(); if(!d) return 'no window';
      const i = d.querySelector('input[aria-label="' + t('quotes_symbol_field') + '"]'); if(!i) return 'no field'; i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); button(t('btn_use'), d).click(); return 'typed'; };
    window.saveInstruments = () => [...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('btn_save_instruments'))).click();
    true`);
  const MARKET = await js("t('tab_market')");
  const tab = async (label) => { if(!await js(`openTab(${JSON.stringify(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const openWindow = async (label = MARKET) => { await tab(label); await js("button(t('btn_prices'), document.querySelector('.view')).click()"); await waitFor("!!dlg()"); await quiet(); };
  const closeWindow = async () => { await js("dlg() && button(t('btn_close'), dlg()) && button(t('btn_close'), dlg()).click()"); await quiet(); };
  const askedNow = () => js("asked()");
  const q = JSON.stringify;
  /** What this tree's logic gives for the same wallet and the same answers (those which `only` lets through). */
  function logicOf(text, { only = () => true } = {}) {
    const d = core.WalletFile.parse(text);
    const plan = core.PriceHistory.gaps(d);
    const answers = plan.list.filter(x => !x.skip).filter(only).map(x => x.kind === "rates"
      ? { question: x, rates: ratesBody(x.currencies.filter(c => /^[A-Z]{3}$/.test(c)), x.since).rates }
      : { question: x, rows: rowsOf(x.symbol, x.since) });
    const res = answers.length ? core.PriceHistory.takeAll(d, answers) : { results: [], changed: false };
    return { plan, d, res, text: core.WalletFile.serialize(d) };
  }
  /** What a wallet holds of what a download changes. */
  const told = (w) => JSON.stringify([w.prices, w.fx_history, w.fx_asked ?? null, w.settings.fx, w.assets.map(a => [a.id, a.price_symbol, a.price_asked ?? null, a.price, a.price_updated])]);
  /** The wallet opened again as a person opens a file: what a walk of this file starts each of its parts from. */
  const open = async (text) => {
    await js(`(async () => { LocalFile.open = async () => ({ text: ${q(text)}, name: 'first.json' }); await Store.openLocal(); mountApp(); })()`);
    await waitFor("!!document.querySelector('.shell')"); await quiet(); await clear();
  };
  const keyOf = (x) => Object.entries(x.headers || {}).find(([k]) => k.toLowerCase() === "x-price-key")?.[1];
  const rowsNow = "[...dlg().querySelectorAll('table tbody tr')].map(r => [...r.children].map(c => c.innerText.replace(/\\s+/g, ' ').trim()))";
  /**
   * A click on Download, watched to its end: the states each question showed, one after another, as an observer in the page
   * took them (`stopAt`: the observer presses Stop the moment the question whose row holds `key` shows the state `state`).
   */
  async function watched(name, stopAt = null) {
    state.phase = name;
    await js(`(() => {
      window.__log = {}; window.__stopped = null; window.__stop = ${q(stopAt)};
      const take = () => {
        const d = dlg();
        if(!d || !_pricesRunning) return;
        for(const r of d.querySelectorAll('table tbody tr')) {
          const c = [...r.children].map(x => x.innerText.replace(/\\s+/g, ' ').trim());
          if(c.length !== 3) continue;
          const k = c[0] + ' | ' + c[1], s = c[2].replace(/[0-9]+ s/, 'N s'), list = (window.__log[k] ||= []);
          if(list.at(-1) !== s) list.push(s);
          if(window.__stop && !window.__stopped && k.includes(window.__stop.key) && s === window.__stop.state) { window.__stopped = c[2]; button(t('btn_prices_stop'), d).click(); }
        }
      };
      window.__watch?.disconnect();
      window.__watch = new MutationObserver(take);
      window.__watch.observe(dlg(), { subtree: true, childList: true, characterData: true });
      take();
    })()`);
    await js("button(t('btn_prices_download'), dlg()).click()");
    await waitFor("!_pricesRunning && !!dlg() && dlg().innerText.includes(t('prices_result_title'))", 120000, 100);
    await quiet();
    await js("window.__watch.disconnect(); true");
    return { states: await js("window.__log"), stoppedAt: await js("window.__stopped"), sent: inPhase(name), text: await js("dlgText()"), rows: (await js(rowsNow)).filter(r => r.length === 3) };
  }
  const stateOf = (states, ...parts) => Object.entries(states).find(([k]) => parts.every(p => k.includes(p)))?.[1] || [];
  const rowOfRun = (run, part) => run.rows.find(r => r[1].includes(part)) || [];
  const texts = await js(`({ lang: Texts.lang(Store.get()), queued: t('prices_state_queued'), asking: t('prices_state_asking'), askingAgain: t('prices_state_asking_again'),
    waiting: t('prices_state_waiting', { seconds: 'N' }), answered: t('prices_state_answered'), twice: t('prices_came_twice'), rates: t('prices_rates_name'), stopped: t('prices_stopped'),
    title: t('prices_result_title'), limitNote: t('prices_limit'), keyNote: t('prices_wrong_key'), limited: t('prices_reason_limited'), wrongKey: t('prices_reason_wrong_key'),
    stoppedReason: t('prices_reason_stopped'), refused: { key: t('prices_refused_key'), limit: t('prices_refused_limit'), symbol: t('prices_refused_symbol'),
    service: t('prices_refused_service'), pace: t('prices_refused_pace') } })`);
  see("the language of the page and its texts of this walk", texts);
  check("the texts of the states and of the refusals are there in this language, each its own, and none is a key", Object.entries({ ...texts, ...texts.refused }).filter(([k]) => k !== "lang" && k !== "refused").map(([, x]) => x).every(x => typeof x === "string" && x.length > 2 && !/^prices_/.test(x))
    && new Set([texts.queued, texts.asking, texts.askingAgain, texts.waiting, texts.answered]).size === 5 && new Set(Object.values(texts.refused)).size === 5, texts);
  /** The words of what came of a question, of the logic's result for it. */
  const cameOf = async (r) => js(`t('prices_came_days', { count: ${r.taken}, first: Dates.dayMonthYear(${q(r.oldest)}), date: Dates.dayMonthYear(${q(r.newest)}) })`);

  let typed = [];
  /** The key and three symbols into the example, through the window and the table. */
  async function setup() {
    await tab(MARKET); await clear();
    await js("button(t('btn_prices'), document.querySelector('.view')).click()"); await waitFor("!!dlg()"); await quiet();
    await js(`typeKey('${KEY}')`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await clear();
    await js("button(t('btn_close'), dlg()).click()"); await quiet();
    // one window after the other: the window of the one before has closed (a click in the one which is closing is no click of a person)
    typed = [];
    for(const [name, symbol] of [["Nike", "nke.us"], ["Genuine Parts", "GPC.US"], ["GALP", "GALP.LS"]]) { typed.push(await js(`typeSymbol(${q(name)}, ${q(symbol)})`)); await quiet(); }
    await js("saveInstruments()"); await quiet(); await clear();
  }

  // ---- 0. every host name leads to the stand-in
  state.phase = "probe";
  const probe = await js(`Promise.all([fetch("https://api.frankfurter.dev/__probe"), fetch(${q(proxy + "/__probe")})].map(p => p.then(r => r.status, e => "failed: " + e.message)))`);
  await quiet();
  check("a request of the page to the host of the rates and to the go-between of app.ini reaches the stand-in of this walk, and nothing else", probe.every(p => p === 404) && inPhase("probe").length === 2, [probe, inPhase("probe").map(bare)]);
  if(!probe.every(p => p === 404) || inPhase("probe").length !== 2) throw new Error("the stand-in is not where the browser asks: the walk stops here");

  // ---- 1. the key and the symbols
  state.phase = "setup";
  await setup();
  check("saving the key and the symbols sent nothing to either service", inPhase("setup").length === 0, inPhase("setup").map(bare));
  const text1 = await wallet();
  const w1 = JSON.parse(text1);
  check("the symbols typed are kept as the service knows them: in capitals, one with its exchange", ["Nike", "Genuine Parts", "GALP"].map(n => w1.assets.find(a => a.name === n).price_symbol).join() === "NKE.US,GPC.US,GALP.LS" && w1.settings.price_api_key === KEY, [typed, ["Nike", "Genuine Parts", "GALP"].map(n => w1.assets.find(a => a.name === n).price_symbol)]);

  // ---- 2. the first download: every question, one after another, the key in a header
  await openWindow();
  const list1 = await askedNow();
  const before = await js("dlgText()");
  see("2. asked before the download", list1);
  const names1 = list1.filter(x => x !== "rates").map(x => x.split(" ")[1]);
  check("before the download the window says to whom the symbols go: the price service and the go-between, whose host is that of app.ini", before.includes("eodhd.com") && before.includes(PROXY_HOST) && before.includes("NKE.US") && before.includes("GALP.LS"), before.slice(0, 400));
  check("the questions are one for each instrument with a symbol (the shares and the two metals), then the rates, and each of them from the first day", names1.length === 5 && list1.at(-1) === "rates"
    && new Set(names1).size === 5 && ["NKE.US", "GPC.US", "GALP.LS", "XAUUSD.FOREX", "XAGUSD.FOREX"].every(s => names1.includes(s)), list1);
  const run1 = await watched("run1");
  await shot(`19-1-after-${texts.lang}.png`);
  const sent1 = run1.sent.map(symbolOf);
  see("2. requests of the download", sent1);
  see("2. the states of the first question", Object.entries(run1.states).slice(0, 2));
  see("2. the result's rows", run1.rows);
  check("the questions go out in the list's order, once each, the rates last", JSON.stringify(sent1) === JSON.stringify([...names1, "rates"]), sent1);
  const price1 = run1.sent.filter(x => x.host === PROXY_HOST), rate1 = run1.sent.filter(x => x.host === "api.frankfurter.dev");
  check("every question of prices went to the go-between of app.ini alone, as a GET of /eod/<symbol> with the first day as its one parameter", price1.length === 5 && rate1.length === 1
    && price1.every((x, i) => { const u = new URL(x.url); return x.method === "GET" && u.origin === proxy && u.pathname === `/eod/${names1[i]}` && [...u.searchParams.keys()].join() === "from" && /^\d{4}-\d{2}-\d{2}$/.test(u.searchParams.get("from")); }), price1.map(bare));
  check("the key went in the header X-Price-Key of each, and in no address; the rates went without it", price1.every(x => keyOf(x) === KEY && !x.url.includes(KEY)) && rate1.every(x => keyOf(x) === undefined && !x.url.includes(KEY)), price1.map(x => [keyOf(x), x.url]));
  const at = price1.map(x => x.at), gaps = at.slice(1).map((t0, k) => t0 - at[k]);
  check("no pause stands between two questions: each went out right after the answer to the one before", gaps.length === 4 && gaps.every(g => g < 3000), gaps);
  const after1 = JSON.parse(await wallet());
  const left1 = await askedNow();
  const want = logicOf(text1);
  see("2. asked after the download", left1.length ? left1 : "nothing");
  check("the wallet holds what this tree's logic gives for the answers, and the logic changed it", told(after1) === told(JSON.parse(want.text)) && want.res.changed);
  check("nothing is left to ask after it", left1.length === 0, left1);
  const days1 = Object.values(after1.prices).flatMap(p => Object.keys(p).map(k => k.slice(0, 10)));
  check("of the days the service answered with, none of a weekend, none of today or later is kept (those rows were not to be taken), and the prices are the sessions' own, not the 999 of the rows which were not to be taken",
    days1.length > 1000 && days1.every(d => ![0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) && d <= L) && after1.assets.filter(a => LEVEL[a.price_symbol]).every(a => a.price <= LEVEL[a.price_symbol] * 1.03 && a.price_updated <= L), [days1.length, L]);
  const rowOf1 = (part) => rowOfRun(run1, part);
  check("the result gives of each question the days which came, from the first to the last, and says of none that it was asked twice",
    (await Promise.all(want.res.results.slice(0, 5).map((r, i) => cameOf(r).then(c => rowOf1(names1[i])[2]?.startsWith(c))))).every(Boolean) && run1.rows.length === 6 && !run1.rows.some(r => r[2].includes(texts.twice)), run1.rows);
  const counted = await js("t('prices_requests', { count: 5 })");
  check("and counts the requests to the price service", run1.text.includes(counted), counted);
  check("a question is queued, then asked, then answered; none asked again", run1.states && Object.entries(run1.states).every(([k, list]) => k.startsWith(texts.rates) || (list.at(-1) === texts.answered && !list.includes(texts.askingAgain) && !list.includes(texts.waiting))), run1.states);

  // ---- 3. the window again: nothing to ask, nothing to send
  await closeWindow();
  await openWindow();
  const buttons3 = await js("dlgButtons()"), download = await js("t('btn_prices_download')");
  check("with nothing left to ask the Download button of the window is off", (await askedNow()).length === 0 && buttons3.some(b => b.endsWith(download + " (off)")), buttons3);
  await closeWindow();

  // ---- 4. the limit of the day, reached halfway: what came stays, the rest is not asked, the rates are
  await open(text1);
  let nth = 0;
  state.respond = (u) => { if(u.hostname === PROXY_HOST && ++nth >= 2) return { status: 402, body: { error: "limit" } }; return {}; };
  await openWindow();
  const run4 = await watched("limit");
  const sent4 = run4.sent.map(symbolOf);
  see("4. requests", sent4);
  see("4. rows", run4.rows);
  check("the second question is refused with the limit: only two go out, and then the rates, which the limit does not touch", JSON.stringify(sent4) === JSON.stringify([names1[0], names1[1], "rates"]), sent4);
  check("the result says it: the first answered, the second refused in the words of the limit, the others not asked as the limit was refused, the rates answered; and the note of the limit stands",
    rowOfRun(run4, names1[0])[2].length > 0 && !rowOfRun(run4, names1[0])[2].startsWith(texts.refused.limit.slice(0, 8)) && rowOfRun(run4, names1[1])[2] === texts.refused.limit
    && names1.slice(2).every(n => rowOfRun(run4, n)[2] === texts.limited) && run4.text.includes(texts.limitNote) && !run4.rows.some(r => r[2].includes(texts.twice)), [run4.rows, texts.limitNote]);
  check("the limit refused is not asked a second time at the end", sent4.filter(s => s === names1[1]).length === 1, sent4);
  const after4 = JSON.parse(await wallet());
  const want4 = logicOf(text1, { only: (x) => x.kind === "rates" || x.symbol === names1[0] });
  check("the wallet holds the first answer and the rates, as this tree's logic takes them, and nothing of the others", told(after4) === told(JSON.parse(want4.text)));
  const left4 = await askedNow();
  check("what is left to ask is the four the limit stopped, and the day's window says how many went out", JSON.stringify(left4.map(x => x.split(" ")[1])) === JSON.stringify(names1.slice(1)), left4);
  // the next day: the rest is asked, the first is not
  state.respond = () => ({});
  const runB = await watched("limit-next");
  const sentB = runB.sent.map(symbolOf);
  check("the day after, only the four are asked, in the list's order, and nothing asked is asked again", JSON.stringify(sentB) === JSON.stringify(names1.slice(1)), sentB);
  check("the wallet then is what the logic gives for all the answers at once", told(JSON.parse(await wallet())) === told(JSON.parse(want.text)));
  await closeWindow();

  // ---- 5. the key refused: no further question, and a new key asks the days again
  await open(text1);
  state.respond = (u) => u.hostname === PROXY_HOST ? { status: 401, body: { error: "key" } } : {};
  await openWindow();
  const run5 = await watched("wrong-key");
  const sent5 = run5.sent.map(symbolOf);
  see("5. requests", sent5);
  check("the first question is refused for the key and no other price question goes out; the rates do", JSON.stringify(sent5) === JSON.stringify([names1[0], "rates"]), sent5);
  check("the result says the key was wrong, once in the row and once above it, and of the others that they were not asked as the key was refused",
    rowOfRun(run5, names1[0])[2] === texts.refused.key && names1.slice(1).every(n => rowOfRun(run5, n)[2] === texts.wrongKey) && run5.text.includes(texts.keyNote), run5.rows);
  const w5 = JSON.parse(await wallet());
  check("nothing of the prices was kept for the answers which did not come", Object.keys(w5.prices).length === 0 && w5.assets.every(a => Object.keys(a.price_asked || {}).length === 0));
  // a new key, typed in the window: the days asked about are forgotten, and the questions go out with it
  await js("button(t('btn_change_key'), dlg()).click()"); await quiet();
  await js(`typeKey('${KEY2}')`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await clear();
  check("a new key is saved in the wallet, and the window offers the download again", (await js("Store.get().settings.price_api_key")) === KEY2 && (await js("dlgButtons()")).some(b => b.endsWith(" (off)") === false), await js("dlgButtons()"));
  state.respond = () => ({});
  const run5b = await watched("new-key");
  const price5 = run5b.sent.filter(x => x.host === PROXY_HOST);
  check("it is the new key which goes with every question now, and the old one with none", price5.length === 5 && price5.every(x => keyOf(x) === KEY2 && !x.url.includes(KEY2) && !x.url.includes(KEY)), price5.map(x => keyOf(x)));
  await closeWindow();

  // ---- 6. a symbol the service does not know: refused in words, and not asked again
  await open(text1);
  state.respond = (u) => u.pathname === "/eod/GPC.US" ? { status: 404, body: { error: "symbol" } } : {};
  await openWindow();
  const run6 = await watched("symbol");
  const sent6 = run6.sent.map(symbolOf);
  check("the symbol which is unknown is asked once, whatever the run does at its end, and every other question is asked", sent6.filter(s => s === "GPC.US").length === 1 && sent6.length === 6, sent6);
  check("its row says the service does not know it, in words which tell what to do, and says of no row that it was asked twice", rowOfRun(run6, "GPC.US")[2] === texts.refused.symbol && !run6.rows.some(r => r[2].includes(texts.twice)), run6.rows);
  const left6 = await askedNow();
  check("it stays among what is to ask, and nothing else does", JSON.stringify(left6) === JSON.stringify([left6.find(x => x.includes("GPC.US"))]) && left6.length === 1, left6);
  await closeWindow();

  // ---- 7. asking too fast: the wait the service asks for, then the same question again
  await open(text1);
  const times = {};
  state.respond = (u) => { const s = u.pathname.split("/")[2]; times[s] = (times[s] || 0) + 1; return u.hostname === PROXY_HOST && s === names1[0] && times[s] === 1 ? { status: 429, headers: { "Retry-After": "2" }, body: { error: "pace" } } : {}; };
  await openWindow();
  const run7 = await watched("pace");
  const sent7 = run7.sent.map(symbolOf);
  const first7 = stateOf(run7.states, names1[0]);
  see("7. the states of the first question", first7);
  check("the first question is asked, found too fast and asked again after the wait: it goes out twice, the others once", JSON.stringify(sent7) === JSON.stringify([names1[0], names1[0], ...names1.slice(1), "rates"]), sent7);
  const gap7 = run7.sent[1].at - run7.sent[0].at;
  check("the second asking came after the two seconds the service asked for, and not much later", gap7 >= 1900 && gap7 < 6000, gap7);
  const k7 = first7.indexOf(texts.waiting);
  check("the question shows that it waits (with the seconds left), then that it is asked, then its answer: no refusal is shown for it, nor any 'asked again' of the second round",
    k7 > 0 && first7[k7 - 1] === texts.asking && first7.slice(k7 + 1).includes(texts.asking) && first7.at(-1) === texts.answered && !first7.includes(texts.askingAgain) && !first7.some(s => s === texts.refused.pace), first7);
  check("the result counts the question once, as answered, and the requests with the second asking", run7.text.includes(await js("t('prices_requests', { count: 6 })")) && rowOfRun(run7, names1[0])[2] !== texts.refused.pace && !run7.rows.some(r => r[2].includes(texts.twice)), run7.rows);
  await closeWindow();

  // ---- 8. stopped during that wait: no further question, and what had come stays
  await open(text1);
  state.respond = (u) => u.hostname === PROXY_HOST && u.pathname === `/eod/${names1[1]}` ? { status: 429, headers: { "Retry-After": "30" }, body: { error: "pace" } } : {};
  await openWindow();
  const run8 = await watched("stopped", { key: names1[1], state: texts.waiting });
  const sent8 = run8.sent.map(symbolOf);
  see("8. stopped at the state", run8.stoppedAt);
  see("8. requests", sent8);
  await shot(`19-4-stopped-${texts.lang}.png`);
  check("stopped during the wait: the first question was answered, the second asked once and not again, the others not asked, and the window says it was stopped", !!run8.stoppedAt && JSON.stringify(sent8) === JSON.stringify([names1[0], names1[1]]) && run8.text.includes(texts.stopped), [sent8, run8.stoppedAt]);
  check("what had come stays in the wallet, and the rest is told as stopped", rowOfRun(run8, names1[1])[2] === texts.stoppedReason && names1.slice(2).every(n => rowOfRun(run8, n)[2] === texts.stoppedReason)
    && told(JSON.parse(await wallet())) === told(JSON.parse(logicOf(text1, { only: (x) => x.symbol === names1[0] }).text)), run8.rows);
  await closeWindow();

  // ---- 9. the service failing: asked once more at the end of the run
  await open(text1);
  const times9 = {};
  state.respond = (u) => { const s = u.pathname.split("/")[2]; times9[s] = (times9[s] || 0) + 1; return u.hostname === PROXY_HOST && s === names1[2] && times9[s] === 1 ? { status: 503, body: { error: "service" } } : {}; };
  await openWindow();
  const run9 = await watched("service");
  const sent9 = run9.sent.map(symbolOf);
  const third9 = stateOf(run9.states, names1[2]);
  see("9. the states of the question refused", third9);
  check("a question which the service failed is asked again after the others, once, before the rates are over: it goes out twice, at the end of the list", JSON.stringify(sent9) === JSON.stringify([...names1, "rates", names1[2]]) || JSON.stringify(sent9) === JSON.stringify([...names1, names1[2], "rates"]), sent9);
  check("its states: asked, refused in the words of the service, then asked again and answered; and the result says it was asked twice, of it alone", third9.includes(texts.refused.service) && third9.indexOf(texts.askingAgain) > third9.indexOf(texts.refused.service)
    && rowOfRun(run9, names1[2])[2].endsWith(texts.twice) && run9.rows.filter(r => r[2].includes(texts.twice)).length === 1, [third9, run9.rows]);
  check("the wallet holds all the answers at last, as the logic gives them", told(JSON.parse(await wallet())) === told(JSON.parse(want.text)));
  await closeWindow();

  // ---- an answer of one day is said by its date, not as a span from it to itself
  await open(text1);
  state.respond = (u) => u.hostname === PROXY_HOST ? { body: [{ date: L, open: LEVEL[u.pathname.split("/")[2]], close: LEVEL[u.pathname.split("/")[2]] }] } : { body: ratesBody(u.searchParams.get("symbols").split(","), L) };
  await openWindow();
  const runDay = await watched("one-day");
  const last = await js(`Dates.dayMonthYear(${q(L)})`), oneDay = await js(`t('prices_came_day', { count: 1, date: ${q(last)} })`);
  see("one day: rows", runDay.rows);
  check("of an answer which brought one day the result says that day once, for each instrument and for the rates",
    runDay.rows.length === 6 && runDay.rows.every(r => r[2].startsWith(oneDay) && r[2].split(last).length === 2), [oneDay, runDay.rows]);
  state.respond = () => ({});
  await closeWindow();

  // ---- 10. a wallet of format 18: the key of the old service is gone with it, and a new one is asked for
  {
    const old = JSON.parse(text1);
    old.version = 18;
    old.settings.price_api_key = "OLDSERVICEKEY123";
    for(const a of old.assets) { a.price_asked = { daily: ["2026-01-05", "2026-02-02"], weekly: ["2025-06-02", "2026-02-02"] }; }
    old.assets.find(a => a.name === "Nike").price_symbol = "NKE";
    old.assets.find(a => a.name === "GALP").price_symbol = "GALP.LIS";
    old.assets.find(a => a.name === "Genuine Parts").price_symbol = "SWX.XYZ";
    old.assets.find(a => a.name === "Gold").price_symbol = "GOLD";
    old.assets.find(a => a.name === "Silver").price_symbol = "SILVER";
    await open(JSON.stringify(old));
    const w10 = JSON.parse(await wallet());
    const symbols10 = Object.fromEntries(w10.assets.map(a => [a.name, a.price_symbol]));
    see("10. symbols after the file of format 18 was opened", symbols10);
    check("a file of format 18 opens as 20: the symbols are the new service's (NKE is NKE.US, GALP.LIS is GALP.LS, a symbol of no ending the app knows is emptied, the metals have those of their metal), nothing is remembered as asked, and the key is gone",
      w10.version === 20 && symbols10.Nike === "NKE.US" && symbols10.GALP === "GALP.LS" && symbols10["Genuine Parts"] === "" && symbols10.Gold === "XAUUSD.FOREX" && symbols10.Silver === "XAGUSD.FOREX"
      && w10.assets.every(a => JSON.stringify(a.price_asked) === "{}") && w10.settings.price_api_key === "", [w10.version, symbols10, w10.settings.price_api_key]);
    await openWindow();
    const text10 = await js("dlgText()"), buttons10 = await js("dlgButtons()");
    check("the window asks for a new key, and offers no download", text10.includes(await js("t('prices_key_title')")) && !(await js("!!button(t('btn_prices_download'), dlg())")), [text10.slice(0, 200), buttons10]);
    await js(`typeKey('${KEY2}')`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await clear();
    check("with the new key the download is offered, and the questions it holds are those of the symbols which stayed", (await js("!!button(t('btn_prices_download'), dlg())")) && (await askedNow()).map(x => x === "rates" ? x : x.split(" ")[1]).sort().join() === ["GALP.LS", "NKE.US", "XAGUSD.FOREX", "XAUUSD.FOREX", "rates"].sort().join(), await askedNow());
    await closeWindow();
  }

  // ---- the window opened from a category's tab asks about that category's instruments first
  // Opened from the metals' tab the window lists, asks and sends the metals first, opened from the market the shares first;
  // the sentence says whose prices go first when that category has something to ask, and not when it has none (the bonds of
  // the example have no price series). The order is counted here from the file's order of the instruments, apart from the logic.
  {
    state.respond = () => ({});
    await js(`window.windowRows = () => { const p = [...dlg().querySelectorAll('.panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('prices_missing_title'));
      return p ? [...p.querySelectorAll('table tbody tr')].map(r => r.children[0].innerText.trim()) : []; }; true`);
    const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
    const labelOf = (category) => js(`Texts.categoryLabel(Store.get(), ${q(category)})`);
    await open(text1);
    const SHARES = await labelOf("equities"), METALS = await labelOf("metals"), BONDS = await labelOf("bonds");
    const symbols = { Nike: "NKE.US", "Genuine Parts": "GPC.US", GALP: "GALP.LS" };
    const names = await js("Store.get().assets.map(a => [a.name, a.category])");
    // my own count of who is asked about and in which order: the shares which have a symbol, in the file's order, and the metals (asked by ticker)
    const ofShares = names.filter(([n, c]) => c === "equities" && symbols[n]).map(([n]) => n);
    const ofMetals = names.filter(([, c]) => c === "metals").map(([n]) => n);
    see("the instruments asked about", { ofShares, ofMetals });
    const said = (label) => T("prices_first", { category: label });
    const runOf = async (name) => {
      state.phase = name;
      await js("button(t('btn_prices_download'), dlg()).click()");
      await waitFor("!_pricesRunning && !!dlg() && dlg().innerText.includes(t('prices_result_title'))", 90000);
      await quiet();
      return inPhase(name).map(symbolOf);
    };
    const bySymbol = { XAGUSD_FOREX: "Silver", "XAGUSD.FOREX": "Silver", "XAUUSD.FOREX": "Gold", "NKE.US": "Nike", "GPC.US": "Genuine Parts", "GALP.LS": "GALP", "BNDX.US": "BNDX" };
    const order = (sent) => sent.filter(s => s !== "rates").map(s => bySymbol[s]);

    await openWindow(METALS);
    const rowsM = await js("windowRows()"), textM = await js("dlgText()");
    see("from the metals' tab: the rows of what is missing", rowsM);
    check("the window opened from the metals' tab lists what is missing of the metals first, then of the shares, each in the file's order", q(rowsM) === q([...ofMetals, ...ofShares]), rowsM);
    check("it says that the prices of that category are asked first, in the category's name", textM.includes(await said(METALS)), textM.slice(0, 300));
    const sentM = await runOf("first-metals");
    see("from the metals' tab: the symbols asked, in the order they reached the service", sentM);
    check("the download from the metals' tab sends the metals' questions first, then each share's, the rates last",
      q(order(sentM)) === q([...ofMetals, ...ofShares]) && sentM.at(-1) === "rates" && sentM.length === ofMetals.length + ofShares.length + 1, sentM);
    await closeWindow();

    await open(text1);
    await openWindow(MARKET);
    const rowsS = await js("windowRows()"), textS = await js("dlgText()");
    check("opened from the market the same wallet lists the shares first, then the metals", q(rowsS) === q([...ofShares, ...ofMetals]), rowsS);
    check("and says that the prices of the equities are asked first, and not of the metals", textS.includes(await said(SHARES)) && !textS.includes(await said(METALS)), textS.slice(0, 300));
    const sentS = await runOf("first-shares");
    see("from the market: the symbols asked, in the order they reached the service", sentS);
    check("the download from the market sends the shares' questions first, then the metals', the rates last",
      q(order(sentS)) === q([...ofShares, ...ofMetals]) && sentS.at(-1) === "rates" && bySymbol[sentS[0]] === ofShares[0], sentS);
    check("the two downloads send the same questions: the same number, the same symbols, in another order", sentS.length === sentM.length && q([...sentS].sort()) === q([...sentM].sort()), [sentS, sentM]);
    await closeWindow();

    // a category with nothing to ask, and a window opened after everything came
    await open(text1);
    await openWindow(BONDS);
    const textB = await js("dlgText()"), rowsB = await js("windowRows()");
    await closeWindow();
    await openWindow(MARKET);
    const rowsPlain = await js("windowRows()");
    check("from the bonds' tab, whose instruments have no price series, no sentence says whose prices go first, and the order is the market's",
      !textB.includes(await said(BONDS)) && q(rowsB) === q([...ofShares, ...ofMetals]) && q(rowsPlain) === q(rowsB), [rowsB, rowsPlain]);
    const sentAfter = await runOf("first-after");
    await closeWindow();
    await openWindow(METALS);
    const textDone = await js("dlgText()");
    check("with everything downloaded and nothing left to ask, the window from the metals' tab has no sentence about whose prices go first", sentAfter.length > 0 && !textDone.includes(await said(METALS)), textDone.slice(0, 300));
    await closeWindow();

    // a bond which has a price symbol is asked about too: from the bonds' tab it goes first, and the sentence says the bonds'
    const wallet2 = JSON.parse(text1);
    wallet2.assets.find(a => a.category === "bonds").price_symbol = "BNDX.US";
    const bondName = wallet2.assets.find(a => a.category === "bonds").name;
    await open(JSON.stringify(wallet2));
    await openWindow(BONDS);
    const rowsBonds = await js("windowRows()"), textBonds = await js("dlgText()");
    check("a bond with a price symbol, from the bonds' tab, is listed first, then the shares and the metals, and the window says that the prices of the bonds are asked first",
      q(rowsBonds) === q([bondName, ...ofShares, ...ofMetals]) && textBonds.includes(await said(BONDS)), [rowsBonds, textBonds.slice(0, 200)]);
    await closeWindow();
    await openWindow(MARKET);
    const rowsMarket = await js("windowRows()");
    check("from the market the same wallet lists the shares, then the metals, then the bond, the file's order", q(rowsMarket) === q([...ofShares, ...ofMetals, bondName]), rowsMarket);
    await closeWindow();

    // a download which leaves a metal and a share unanswered: the window, which counts again after it, keeps the category first
    await open(text1);
    state.respond = (u) => ["XAUUSD.FOREX", "GPC.US"].includes(u.pathname.split("/")[2]) ? { status: 404, body: { error: "symbol" } } : {};
    await openWindow(METALS);
    await runOf("first-refused");
    const rowsLeft = await js("windowRows()"), textLeft = await js("dlgText()");
    check("after a download which left the gold and a share unanswered, the window lists the gold first, and still says whose prices go first",
      q(rowsLeft) === q(["Gold", "Genuine Parts"]) && textLeft.includes(await said(METALS)), [rowsLeft, textLeft.slice(0, 200)]);
    await closeWindow();
  }

  // ---- the panel "what will be sent, and where" names only a service something goes to; the rates say why they go; a key typed into a symbol is not counted
  {
    await open(text1);
    const norm = (s) => s.replace(/\s+/g, " ");
    const sentPanel = () => js("(() => { const p = [...dlg().querySelectorAll('.panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('prices_sent_title')); return p ? p.innerText : null; })()").then(x => x && norm(x));
    const outlined = async (value) => {
      await js(`window.__outline ||= Online.outline; Online.outline = () => (${q(value)}); true`);
      await openWindow(); const text = await sentPanel(); await closeWindow();
      await js("Online.outline = window.__outline; true");
      return text;
    };
    const PRICES = { host: "eodhd.com", via: PROXY_HOST, symbols: ["NKE.US", "GALP.LS"], since: "2026-11-02" };
    const RATES = { host: "api.frankfurter.dev", currencies: ["USD", "PLN"], since: "2026-11-02" };
    const onlyPrices = await outlined({ prices: PRICES, rates: null }), onlyRates = await outlined({ prices: null, rates: RATES }), nothing = await outlined({ prices: null, rates: null });
    const dmy = (day) => js(`Dates.dayMonthYear(${q(day)})`);
    const nothingSaid = await js("t('prices_sent_nothing')");
    const ratesSaid = await js(`t('prices_sent_rates', { host: 'api.frankfurter.dev', codes: 'USD, PLN', date: Dates.dayMonthYear('2026-11-02') })`);
    const pricesSaid = await js(`t('prices_sent_prices', { host: 'eodhd.com', via: ${q(PROXY_HOST)}, symbols: 'NKE.US, GALP.LS', date: Dates.dayMonthYear('2026-11-02') })`);
    check("where only prices would go the panel names the price service and its go-between and no other: not the rate service, and not a sentence that something is not sent",
      onlyPrices.includes(norm(pricesSaid)) && !onlyPrices.includes("frankfurter") && !onlyPrices.includes(norm(ratesSaid)) && !onlyPrices.includes(norm(nothingSaid)), onlyPrices);
    check("where only rates would go the panel says so in the words of the rates (to convert currencies, the codes and the first day) and names no price service",
      onlyRates.includes(norm(ratesSaid)) && !onlyRates.includes("eodhd") && !onlyRates.includes(PROXY_HOST) && !onlyRates.includes(norm(nothingSaid)) && onlyRates.includes(await dmy("2026-11-02")), onlyRates);
    check("where nothing would go the panel is one sentence which says so, and names no service", nothing.includes(norm(nothingSaid)) && !nothing.includes("eodhd") && !nothing.includes("frankfurter"), nothing);
    // a key typed into the symbol of an instrument by mistake is not one of the symbols to be sent
    // (a key which is a symbol itself, CODE.EXCHANGE, so that the rule of the symbols alone would let it through)
    const KEY3 = "NKEKEY.US";
    await js(`Settings.saveKey(Store.get(), ${q(KEY3)}); Store.get().assets.find(a => a.name === 'Nike').price_symbol = ${q(KEY3)}; true`);
    await openWindow(); const keyed = await sentPanel(); await closeWindow();
    check("a key typed into the symbol of an instrument is not among the symbols the panel says are sent, and the symbols which are sent are still there", !!keyed && keyed.includes("GALP.LS") && !keyed.includes(KEY3), keyed);
    await js(`Settings.saveKey(Store.get(), ${q(KEY2)}); Store.get().assets.find(a => a.name === 'Nike').price_symbol = 'NKE.US'; true`);
  }

  // ---- Data & privacy names the go-between of app.ini as the one the page asks for prices, and the price service as the one it asks
  {
    const host = new URL(proxy).host;
    await tab(await js("t('tab_privacy')"));
    const row = await js(`(() => { const r = [...document.querySelectorAll('tr')].find(r => r.children[1]?.textContent.trim() === t('privacy_net_when_prices'));
      return r ? [...r.children].map(c => c.textContent.trim()) : null; })()`);
    check("the table of whom the page asks has a row for the prices whose who is the go-between of app.ini, and whose text names the price service and no placeholder",
      !!row && row[0] === host && row[2] === await js("t('privacy_net_prices', { eodhd: Online.services.prices.host })") && row[2].includes("eodhd.com") && !row[2].includes("{"), row);
    const policy = await js(`document.body.innerText.includes(t('privacy_beware_policy', { rates: 'api.frankfurter.dev', prices: ${q(host)} }))`);
    check("the sentence of the page's policy names the host of the rates and the go-between of app.ini", policy);
  }
};
