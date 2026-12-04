// .checks/walks/prices.cjs
//
// The download of prices and rates in the price window: the questions asked in the list's order, a refusal asked once more at the end (the pause, the states each question shows, the result's words), a download stopped during the pause, and the window opened from a tab.

"use strict";

module.exports = async function walk(h) {
  const { js, waitFor, quiet, shot, check, see, state, core, inPhase, bare, KEY, clear, wallet, FUNCTIONS, bodyFor, rowsOf, ratesBody } = h;
  // The price service of this walk refuses the daily series of GPC the first time it is asked and the weekly history of
  // GALP.LIS every time (until `mended`), in the words the real one used on 30.11; the rate service answers its first
  // request with HTTP 503. Every text is asked of the page by its key, so the walk runs in any of the languages.
  // The pause of 13 s between two questions takes 1.2 s in this page (the timer is shortened there, the app's code is as it
  // is); the states each question shows are taken by an observer in the page, so no state is lost to a slow poll.
  await js("window.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 13000 ? 1200 : ms, ...rest); true");
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.rowOf = (name) => [...document.querySelectorAll('.view .edit-grid tbody tr')].find(r => r.querySelector('input')?.value === name);
    window.typeSymbol = (name, text) => { const r = rowOf(name), g = r.closest('.edit-grid');
      const i = r.children[[...g.querySelectorAll('thead th')].findIndex(x => x.textContent.trim() === t('col_price_symbol'))].querySelector('input'); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); };
    window.saveInstruments = () => [...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('btn_save_instruments'))).click();
    true`);
  const MARKET = await js("t('tab_market')");
  const tab = async (label) => { if(!await js(`openTab(${JSON.stringify(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const openWindow = async (label = MARKET) => { await tab(label); await js("button(t('btn_prices'), document.querySelector('.view')).click()"); await waitFor("!!dlg()"); await quiet(); };
  /** What this tree's logic gives for the same wallet and the same answers (those which `only` lets through). */
  function logicOf(text, { only = () => true } = {}) {
    const d = core.WalletFile.parse(text);
    const plan = core.PriceHistory.gaps(d);
    const answers = plan.list.filter(q => !q.skip).filter(only).map(q => {
      if(q.kind === "rates") return { question: q, rates: ratesBody(q.currencies.filter(c => /^[A-Z]{3}$/.test(c)), q.since).rates };
      const u = new URL(`https://www.alphavantage.co/query?function=${FUNCTIONS[q.kind]}&symbol=${q.symbol}`);
      return { question: q, rows: rowsOf(q.kind, bodyFor(u)) };
    });
    const res = answers.length ? core.PriceHistory.takeAll(d, answers) : { results: [], changed: false };
    return { plan, d, res, text: core.WalletFile.serialize(d) };
  }
  /** The key and three symbols into the example, through the window and the table. */
  async function setup() {
    await tab(MARKET); await clear();
    await js("button(t('btn_prices'), document.querySelector('.view')).click()"); await waitFor("!!dlg()"); await quiet();
    await js(`typeKey('${KEY}')`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await clear();
    await js("button(t('btn_close'), dlg()).click()"); await quiet();
    await js("typeSymbol('Nike', 'NKE')"); await js("typeSymbol('Genuine Parts', 'GPC')"); await js("typeSymbol('GALP', 'GALP.LIS')"); await js("saveInstruments()"); await quiet(); await clear();
  }

  // ---- 0. every host name leads to the stand-in
  state.phase = "probe";
  const probe = await js(`fetch("https://api.frankfurter.dev/__probe").then(r => r.status, e => "failed: " + e.message)`);
  await quiet();
  check("a request of the page to a service's host reaches the stand-in of this walk, and nothing else", probe === 404 && inPhase("probe").length === 1, [probe, inPhase("probe").map(bare)]);
  if(probe !== 404 || inPhase("probe").length !== 1) throw new Error("the stand-in is not where the browser asks: the walk stops here");

  // ---- 1. the key and the symbols
  state.phase = "setup";
  await setup();
  check("saving the key and the symbols sent nothing to either service", inPhase("setup").length === 0, inPhase("setup").map(bare));

  // ---- the walk of tranche 17
    const INVALID = (fn) => `Invalid API call. Please retry or visit the documentation (https://www.alphavantage.co/documentation/) for ${fn}.`;
  const times = {};
  let mended = false;
  state.respond = (u) => {
    const fn = u.searchParams.get("function"), symbol = u.searchParams.get("symbol");
    const name = u.hostname === "api.frankfurter.dev" ? "rates" : `${fn} ${symbol}`;
    const n = times[name] = (times[name] || 0) + 1;
    if(mended) return {};
    if(name === "TIME_SERIES_DAILY GPC" && n === 1) return { body: { "Error Message": INVALID(fn) } };
    if(name === "TIME_SERIES_WEEKLY GALP.LIS") return { body: { "Error Message": INVALID(fn) } };
    if(name === "rates" && n === 1) return { status: 503, body: {} };
    return {};
  };
  const short = (x) => { const u = new URL(x.url); return u.hostname === "api.frankfurter.dev" ? "rates" : `${u.searchParams.get("function")} ${u.searchParams.get("symbol")}`; };
  const told = (w) => JSON.stringify([w.prices, w.fx_history, w.fx_asked ?? null, w.assets.map(a => [a.id, a.price_asked ?? null, a.price, a.price_updated])]);
  const askedNow = async () => await js("asked()");
  const closeWindow = async () => { await js("dlg() && button(t('btn_close'), dlg()) && button(t('btn_close'), dlg()).click()"); await quiet(); };
  const rowsNow = "[...dlg().querySelectorAll('table tbody tr')].map(r => [...r.children].map(c => c.innerText.replace(/\\s+/g, ' ').trim()))";
  /**
   * A click on Download, watched to its end: the states each question showed, one after another, as an observer in the page
   * took them (`stopAt`: the observer presses Stop the moment the question whose row holds `key` shows the state `state`).
   */
  async function watched(name, stopAt = null) {
    state.phase = name;
    await js(`(() => {
      window.__log = {}; window.__stopped = null; window.__stop = ${JSON.stringify(stopAt)};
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
  const texts = await js(`({ lang: Texts.lang(Store.get()), note: t('prices_again'), askingAgain: t('prices_state_asking_again'), waitingAgain: t('prices_state_waiting_again', { seconds: 'N' }),
    asking: t('prices_state_asking'), waiting: t('prices_state_waiting', { seconds: 'N' }), queued: t('prices_state_queued'), answered: t('prices_state_answered'), twice: t('prices_came_twice'),
    daily: t('prices_series_daily'), weekly: t('prices_series_weekly'), rates: t('prices_rates_name'), stopped: t('prices_stopped'), title: t('prices_result_title') })`);
  const refusedWord = (await js("t('prices_reason_refused', { message: '' })")).trim();
  see("the language of the page and its texts of this tranche", texts);
  check("the four texts of the tranche are there in this language, and none is another's or its own key", [texts.note, texts.askingAgain, texts.waitingAgain, texts.twice].every(x => typeof x === "string" && x.length > 5 && !x.startsWith("prices_"))
    && new Set([texts.askingAgain, texts.waitingAgain, texts.asking, texts.waiting, texts.queued, texts.answered]).size === 6, texts);
  const again = (s) => s === texts.askingAgain || s === texts.waitingAgain;
  const first = (s) => s === texts.asking || s === texts.waiting;

  // ---- 2. the first download
  await openWindow();
  const text1 = await wallet();
  const list1 = await askedNow();
  const before = await js("dlgText()");
  see("2. asked before the download", list1);
  check("before the download the window says that a refused question is asked once more", before.includes(texts.note), texts.note);
  const run1 = await watched("run1");
  await shot(`19-1-after-${texts.lang}.png`);
  const sent1 = run1.sent.map(short);
  const firstRound = core.PriceHistory.gaps(core.WalletFile.parse(text1)).list.filter(q => !q.skip).map(q => q.kind === "rates" ? "rates" : `${FUNCTIONS[q.kind]} ${q.symbol}`);
  see("2. requests of the download", sent1);
  see("2. the states of GPC's series", Object.entries(run1.states).filter(([k]) => k.includes("GPC")));
  see("2. the states of GALP's series", Object.entries(run1.states).filter(([k]) => k.includes("GALP.LIS")));
  see("2. the states of the rates", stateOf(run1.states, texts.rates));
  see("2. the result's rows", run1.rows);
  const after1 = JSON.parse(await wallet());
  const left1 = await askedNow();
  see("2. asked after the download", left1.length ? left1 : "nothing");
  const second = ["TIME_SERIES_DAILY GPC", "TIME_SERIES_WEEKLY GALP.LIS", "rates"];
  check("the list's questions go out in its order, then the three refused once more, in the list's order", JSON.stringify(sent1) === JSON.stringify([...firstRound, ...second]), sent1);
  const priceTimes = run1.sent.filter(x => x.host === "www.alphavantage.co").map(x => x.at);
  const gaps = priceTimes.slice(1).map((at, k) => at - priceTimes[k]);
  check("a pause stands before every request to the price service but the first, those asked again too (13 s, shortened to 1.2 s in this page)", gaps.length === firstRound.length - 1 + 2 - 1 && gaps.every(g => g >= 1100), gaps);
  const ratesAt = run1.sent.filter(x => x.host === "api.frankfurter.dev").map(x => x.at), lastPrice = priceTimes.at(-1);
  check("the rates asked again go out without that pause", ratesAt.length === 2 && ratesAt[1] - lastPrice < 700, [ratesAt[1] - lastPrice]);
  const dailyGpc = stateOf(run1.states, "GPC", texts.daily);
  const k = dailyGpc.findIndex(s => s.startsWith(refusedWord));
  check("the daily series of GPC shows its refusal, then that it waits to be asked again, then its answer; before the refusal no state says again, after it none says the first asking",
    k >= 0 && dailyGpc.slice(k + 1).some(again) && dailyGpc.at(-1) === texts.answered && !dailyGpc.slice(0, k).some(again) && !dailyGpc.slice(k + 1).some(first), dailyGpc);
  const galp = stateOf(run1.states, "GALP.LIS", texts.weekly);
  // its second answer ends the run but for the rates, so the result takes the table's place before that state is read here: the result's row is checked below
  const g = galp.findIndex(s => s.startsWith(refusedWord));
  check("the weekly history of GALP shows its refusal, then that it waits to be asked again", g >= 0 && galp.slice(g + 1).some(again) && !galp.slice(0, g).some(again) && !galp.slice(g + 1).some(first), galp);
  const restOf = Object.entries(run1.states).filter(([key]) => !(key.includes("GPC") && key.includes(texts.daily)) && !(key.includes("GALP.LIS") && key.includes(texts.weekly)) && !key.startsWith(texts.rates));
  check("no other question's state ever says it is asked again", restOf.length === firstRound.length - 3 && restOf.every(([, list]) => !list.some(again)), restOf);
  const gpcRow = run1.rows.find(r => r[1].includes("GPC") && r[1].includes(texts.daily)) || [], galpRow = run1.rows.find(r => r[1].includes("GALP.LIS") && r[1].includes(texts.weekly)) || [], ratesRow = run1.rows.find(r => r[0] === texts.rates) || [];
  check("the result says of each of the three that it was asked twice, and of no other question", [gpcRow, galpRow, ratesRow].every(r => (r[2] || "").endsWith(texts.twice)) && run1.rows.filter(r => r[2].includes(texts.twice)).length === 3
    && run1.rows.length === firstRound.length && galpRow[2].startsWith(refusedWord) && !gpcRow[2].startsWith(refusedWord), [gpcRow, galpRow, ratesRow]);
  const counted = await js(`t('prices_requests', { count: ${firstRound.filter(n => n !== "rates").length + 2} })`);
  check("and counts the requests to the price service, those of the second asking among them", run1.text.includes(counted), counted);
  const want = logicOf(text1, { only: (q) => !(q.kind === "weekly" && q.symbol === "GALP.LIS") });
  check("the wallet holds what this tree's logic gives for the answers which came in the end", told(after1) === told(JSON.parse(want.text)) && want.res.changed);
  check("after it only the weekly history of GALP is left to ask", left1.length === 1 && left1[0].startsWith("weekly GALP.LIS"), left1);

  // ---- 3. the same window again: what was refused twice is asked, and refused, twice more
  const run2 = await watched("run2");
  const sent2 = run2.sent.map(short);
  see("3. requests of the second download", sent2);
  see("3. its rows", run2.rows);
  check("a second download asks about that history alone, twice, and leaves the wallet as it was", JSON.stringify(sent2) === JSON.stringify(["TIME_SERIES_WEEKLY GALP.LIS", "TIME_SERIES_WEEKLY GALP.LIS"])
    && told(JSON.parse(await wallet())) === told(after1), sent2);

  // ---- 4. stopped while the second asking waits
  await js("window.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 13000 ? 4000 : ms, ...rest); true");
  const run3 = await watched("run3", { key: "GALP.LIS", state: texts.waitingAgain });
  await js("window.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 13000 ? 1200 : ms, ...rest); true");
  const sent3 = run3.sent.map(short);
  const row3 = run3.rows.find(r => r[1].includes("GALP.LIS")) || [];
  see("4. stopped at the state", run3.stoppedAt);
  see("4. requests of the stopped download", sent3);
  see("4. its row in the result", row3);
  await shot(`19-4-stopped-${texts.lang}.png`);
  check("stopped during the pause before the second asking: one request went out, the refusal stands and is not said to be of a second asking, and the window says it was stopped",
    !!run3.stoppedAt && sent3.length === 1 && (row3[2] || "").startsWith(refusedWord) && !row3[2].includes(texts.twice) && run3.text.includes(texts.stopped), [sent3, row3]);

  // ---- 5. the service answers at last: nothing is left, and the window no longer speaks of a second asking
  mended = true;
  const run4 = await watched("run4");
  const sent4 = run4.sent.map(short);
  see("5. requests of the download answered at once", sent4);
  see("5. its rows", run4.rows);
  check("answered at once, the question goes out once and its result does not say twice", JSON.stringify(sent4) === JSON.stringify(["TIME_SERIES_WEEKLY GALP.LIS"]) && run4.rows.length === 1 && !run4.rows[0][2].includes(texts.twice), [sent4, run4.rows]);
  await closeWindow();
  await openWindow();
  const left4 = await askedNow();
  const nothing = await js("dlgText()");
  check("with nothing left to ask, the window does not say that a refused question is asked once more", left4.length === 0 && !nothing.includes(texts.note), [left4]);
  await shot(`19-5-nothing-${texts.lang}.png`);
  await closeWindow();

  // ---- the window opened from a category's tab asks about that category's instruments first
  // Opened from the metals' tab the window lists, asks and sends the metals first, opened from the market the shares first;
  // the sentence says whose prices go first when that category has something to ask, and not when it has none (the bonds of
  // the example have no price series). The order is counted here from the file's order of the instruments, apart from the logic.
  {
    const q = JSON.stringify;
    await js("window.setTimeout = (fn, ms, ...rest) => realSetTimeout(fn, ms >= 13000 ? 400 : ms, ...rest); true");
    state.respond = () => ({});
    await js(`window.windowRows = () => { const p = [...dlg().querySelectorAll('.panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('prices_missing_title'));
      return p ? [...p.querySelectorAll('table tbody tr')].map(r => r.children[0].innerText.trim()) : []; }; true`);
    const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
    const labelOf = (category) => js(`Texts.categoryLabel(Store.get(), ${q(category)})`);
    // the wallet as it was before the first download (the key and the symbols typed), opened again as a person opens a file
    const fresh = async () => {
      await js(`(async () => { LocalFile.open = async () => ({ text: ${q(text1)}, name: 'first.json' }); await Store.openLocal(); mountApp(); })()`);
      await waitFor("!!document.querySelector('.shell')"); await quiet();
    };
    await fresh();
    const SHARES = await labelOf("equities"), METALS = await labelOf("metals"), BONDS = await labelOf("bonds");
    const symbols = { Nike: "NKE", "Genuine Parts": "GPC", GALP: "GALP.LIS" };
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
      return inPhase(name).map(x => { const u = new URL(x.url); return u.hostname === "api.frankfurter.dev" ? "rates" : u.searchParams.get("symbol"); });
    };
    // the symbols GOLD and SILVER are the metals', the rest the shares'; one after another with each instrument once
    const bySymbol = { SILVER: "Silver", GOLD: "Gold", NKE: "Nike", GPC: "Genuine Parts", "GALP.LIS": "GALP" };
    const order = (sent) => sent.filter(s => s !== "rates").map(s => bySymbol[s]).filter((n, i, all) => n !== all[i - 1]);

    await openWindow(METALS);
    const rowsM = await js("windowRows()"), textM = await js("dlgText()");
    see("from the metals' tab: the rows of what is missing", rowsM);
    check("the window opened from the metals' tab lists what is missing of the metals first, then of the shares, each in the file's order", q(rowsM) === q([...ofMetals, ...ofShares]), rowsM);
    check("it says that the prices of that category are asked first, in the category's name", textM.includes(await said(METALS)), textM.slice(0, 300));
    const sentM = await runOf("first-metals");
    see("from the metals' tab: the symbols asked, in the order they reached the service", sentM);
    check("the download from the metals' tab sends the metals' questions first, then each share's (its weekly history before its daily one), the rates last",
      q(order(sentM)) === q([...ofMetals, ...ofShares]) && sentM.at(-1) === "rates" && sentM.findIndex(s => ofShares.includes(bySymbol[s])) === ofMetals.length && sentM.length > 5, sentM);
    await closeWindow();

    await fresh();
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
    await fresh();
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
    wallet2.assets.find(a => a.category === "bonds").price_symbol = "BNDX";
    const bondName = wallet2.assets.find(a => a.category === "bonds").name;
    await js(`(async () => { LocalFile.open = async () => ({ text: ${q(JSON.stringify(wallet2))}, name: 'first.json' }); await Store.openLocal(); mountApp(); })()`);
    await waitFor("!!document.querySelector('.shell')"); await quiet();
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
    await fresh();
    state.respond = (u) => ["GOLD", "GPC"].includes(u.searchParams.get("symbol")) ? { body: { "Error Message": INVALID(u.searchParams.get("function")) } } : {};
    await openWindow(METALS);
    await runOf("first-refused");
    const rowsLeft = await js("windowRows()"), textLeft = await js("dlgText()");
    check("after a download which left the gold and a share unanswered, the window lists the gold first, and still says whose prices go first",
      q(rowsLeft) === q(["Gold", "Genuine Parts"]) && textLeft.includes(await said(METALS)), [rowsLeft, textLeft.slice(0, 200)]);
    await closeWindow();
  }
};
