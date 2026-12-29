// .checks/walks/project-prices.cjs
//
// A part of the walk `project` (a new project): the price window opened from the steps, what the download brings to their
// tables, the last step and what its prices say, and no bar over the steps.

"use strict";

const { projectPage } = require("../project-page.cjs");

module.exports = async function walk(h) {
  const { lang, core, js, shot, waitFor, quiet, check, see, state, net, bare, wallet } = h;
  const page = await projectPage(h);
  const { LG, q, T, tab, toasts, press, addPaper, addMetal, view, next, back, step, stepIs, openProject, inProject, tNew, EQ, ME, BO, CASH, EMERGENCY, tInstruments, bform, lastStep } = page;
  // ---------------------------------------------------------------- 24. the price window from the steps, the last step and what its prices say, no bar over the steps
  // A project of the shares, the metals and the bonds, with shares entered with and without a price, with and without a symbol: the steps
  // of the shares and the metals open with the button of the price window (the bonds' step has none), a download made from a step shows in
  // its table, the last step counts what the prices lack and offers the window, and the bar which says the changes are only in this tab is
  // over no step, as it is over the tabs. Then a project of shares alone, for the states of the Prices panel and of the numbers above it.
  // The service is the walk's stand-in; the page's own questions go to it in a phase of their own.
  state.phase = "steps41";
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`window.cellOf = (name, key) => { const r = gridRow(panel('instruments_title'), name); if(!r) return null; const g = r.closest('.edit-grid');
      const i = [...g.querySelectorAll('thead th')].findIndex(x => x.textContent.trim() === t(key)); const c = r.children[i]; const inp = c.querySelector('input'); return inp ? inp.value : c.textContent.trim(); };
    window.setCell = (name, key, v) => { const r = gridRow(panel('instruments_title'), name); const g = r.closest('.edit-grid');
      const i = [...g.querySelectorAll('thead th')].findIndex(x => x.textContent.trim() === t(key)); const inp = r.children[i].querySelector('input'); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); return inp.value; };
    window.saveTable = () => [...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('btn_save_instruments'))).click();
    true`);
  const bannerNow = () => js("document.querySelector('.banner-slot').textContent");
  // the step's own button; the form of a purchase has one more of its own where the wallet has no key (it stands in place of the search)
  const priceButtons = () => js(`[...${view}.querySelectorAll('button')].filter(b => !b.closest('.buy') && b.textContent.trim().endsWith(t('btn_prices'))).length`);
  const openPrices = async (code) => { await press(code); await waitFor("!!dlg()"); await quiet(); };
  const downloadAll = async () => {
    await js("button(t('btn_prices_download'), dlg()).click()");
    await waitFor("!_pricesRunning && !!dlg() && dlg().innerText.includes(t('prices_result_title'))", 120000, 100);
    await quiet();
  };
  const closeWin = async () => { await js("dlg() && button(t('btn_close'), dlg()) && button(t('btn_close'), dlg()).click()"); await quiet(); };
  // a share as the old form added it: the name, a ticker of the broker's from which the symbol of its quotes followed (typed now in the window of the quotes), how many and the price
  const SYMBOL_OF = { "NYSE:NKE": "NKE.US", "NYSE:GPC": "GPC.US" };
  const addShare = (name, ticker, quantity, price) => addPaper(name, { quantity, price, symbol: SYMBOL_OF[ticker] || "" });
  /** The wallet as `text` is, with the answers of the stand-in (those which `only` lets through) taken as the logic takes them. */
  function logicOf24(text, only = () => true) {
    const d = core.WalletFile.parse(text);
    const answers = core.PriceHistory.gaps(d).list.filter(x => !x.skip).filter(only).map(x => {
      if(x.kind === "rates") return { question: x, rates: h.ratesBody(x.currencies.filter(c => /^[A-Z]{3}$/.test(c)), x.since).rates };
      return { question: x, rows: h.rowsOf(x.symbol, x.since) };
    });
    if(answers.length) core.PriceHistory.takeAll(d, answers);
    return d;
  }
  const priced = (d) => JSON.stringify([d.prices, d.fx_history, d.fx_asked ?? null, d.assets.map(a => [a.id, a.price_asked ?? null, a.price, a.price_updated])]);
  /** Where two texts first differ, with a little of each around it: what a failing comparison shows. */
  const apart = (a, b) => { let i = 0; while(i < a.length && a[i] === b[i]) i++; return [i, a.slice(Math.max(0, i - 80), i + 120), b.slice(Math.max(0, i - 80), i + 120)]; };
  const sentences = (s) => s.prices === null ? null : s.prices.sentences;
  const tMissing = (count) => T("new_prices_missing", { count }), tAsk = (count) => T("new_prices_ask", { count });
  const tBtnPrices = await T("btn_prices");

  // ---- the project: the shares, the metals and the bonds, the accounts and the emergency fund (seven steps)
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(ME)}, true)`); await js(`tick(${q(BO)}, true)`);
  const bannerFirst = await bannerNow();
  await next();
  const banners24 = [bannerFirst, await bannerNow()];
  const text24a = await js(`${view}.innerText`);
  check("24. the step of the shares opens with one button to the price window, above the sentence of what to enter and above the question about an account at XTB",
    await stepIs(2, 7, EQ) && await priceButtons() === 1 && text24a.indexOf(tBtnPrices) >= 0 && text24a.indexOf(tBtnPrices) < text24a.indexOf(await T("new_category_help", { category: EQ }))
    && text24a.indexOf(tBtnPrices) < text24a.indexOf(await T("new_xtb_question")), text24a.slice(0, 300));
  const shares24 = [await addShare("Priced Co", "NYSE:NKE", "3", "10"), await addShare("Free Co", "NYSE:GPC", "2", ""), await addShare("Plain Co", "SWX:WEBG", "5", "")];
  check("24. three shares are added in the step: one with a symbol and a price, one with a symbol and no price, one with neither, and the step stays",
    shares24.every(x => x.length === 1 && x[0].startsWith("ok | ")) && await stepIs(2, 7, EQ)
    && JSON.stringify(await js("gridNames(panel('instruments_title'))")) === q(["Priced Co", "Free Co", "Plain Co"]) && await js("Store.get().assets.map(a => [a.name, a.price, a.price_symbol].join('|')).join()") === "Priced Co|10|NKE.US,Free Co|0|GPC.US,Plain Co|0|", shares24);
  await next();
  banners24.push(await bannerNow());
  const text24b = await js(`${view}.innerText`);
  check("24. the step of the metals opens with the same button, one, above its sentence", await stepIs(3, 7, ME) && await priceButtons() === 1 && text24b.indexOf(tBtnPrices) < text24b.indexOf(await T("new_category_help", { category: ME })), text24b.slice(0, 300));
  const gold24 = await addMetal("XAU", "2");
  const gold24Name = await js("Store.get().assets.find(a => a.ticker === 'XAU').name");
  check("24. gold is added in the metals' step with no price", gold24.length === 1 && gold24[0].startsWith("ok | ") && await js("Store.get().assets.filter(a => a.category === 'metals').map(a => [a.ticker, a.opening_quantity, a.price].join('|')).join()") === "XAU|2|0", gold24);
  await next();
  banners24.push(await bannerNow());
  const text24c = await js(`${view}.innerText`);
  check("24. the step of the bonds has no button to the price window: its prices are counted from the rates", await stepIs(4, 7, BO) && await priceButtons() === 0 && !text24c.includes(tBtnPrices), text24c.slice(0, 300));
  await js(`setVal(${bform}.querySelector('select'), 'EDO')`); await js(`fill(${bform}, t('col_bought'), ['2024-01-12'])`); await js(`fill(${bform}, t('col_units'), ['10'])`);
  await press(`button(t('btn_add'), ${bform}).click()`);
  const edo24 = await toasts();
  await js(`setVal(${bform}.querySelector('select'), 'government')`); await js(`fill(${bform}, t('col_name'), ['Free Bond'])`); await js(`fill(${bform}, t('col_currency'), ['EUR'])`);
  await js(`fill(${bform}, t('col_bought'), ['2025-01-10'])`); await js(`fill(${bform}, t('col_units'), ['2'])`); await js(`fill(${bform}, t('field_unit_price'), [''])`);
  await press(`button(t('btn_add'), ${bform}).click()`);
  const free24 = await toasts();
  check("24. a Polish bond (at 100 a unit, as a new one is) and a general bond at no price are added in the step of the bonds",
    edo24.length === 1 && edo24[0].startsWith("ok | ") && free24.length === 1 && free24[0].startsWith("ok | ")
    && await js("Store.get().assets.filter(a => a.category === 'bonds').map(a => [a.name, a.price].join('|')).join()") === "EDO0134|100,Free Bond|0", [edo24, free24]);
  await next(); banners24.push(await bannerNow());
  await next(); banners24.push(await bannerNow());
  await next(); banners24.push(await bannerNow());
  const before24 = await lastStep();
  see("24. the last step before a download", { metrics: before24.metrics, prices: before24.prices, panels: before24.panels });
  check("24. over none of the seven steps was the bar which says the changes are only in this tab drawn (the slot of the banners was empty at each), though the project holds unsaved changes the top bar says",
    banners24.length === 7 && banners24.every(b => b === "") && (await js("said()")).badge.includes(await T("status_dirty")), banners24);
  check("24. the last step before any download: 6 instruments (3 shares, the gold, 2 bonds), no accounts, and the net worth the footer shows", await stepIs(7, 7, await T("new_done_title"))
    && JSON.stringify(before24.metrics) === q([[tInstruments, "6"], [await T("new_accounts_title"), "0"], [await T("net_worth"), before24.worth]]) && before24.footer.includes(before24.worth), before24);
  check("24. its Prices panel says 4 instruments have no price (Free Co, Plain Co, the gold, Free Bond: by my count) and that prices can be downloaded for 3 (Priced Co, Free Co, the gold: the ones with a symbol or a known metal), and has one button to the window",
    JSON.stringify(sentences(before24)) === q([await tMissing(4), await tAsk(3)]) && before24.prices.buttons.length === 1 && before24.prices.buttons[0].endsWith(tBtnPrices), before24.prices);
  // the bar is over the tabs as it was, and goes again over the steps
  await tab(await T("tab_dashboard"));
  const barDash = await bannerNow();
  const barButtons = await js("[...document.querySelector('.banner-slot').querySelectorAll('button')].map(x => x.textContent.trim())");
  await tab(await T("tab_market"));
  const barMarket = await bannerNow();
  await tab(tNew);
  const barBack = await bannerNow();
  check("24. the bar is over the tabs of a project not saved in a file (the dashboard, the market) as it was, with its two buttons, and it is gone when the steps are open again, at the step they were left at",
    barDash.includes(await T("banner_download_needed")) && barMarket.includes(await T("banner_download_needed")) && barButtons.length === 2 && barButtons[0].endsWith(await T("btn_download_copy"))
    && barButtons[1].endsWith(await T("btn_file")) && barBack === "" && await stepIs(7, 7, await T("new_done_title")), [barDash, barButtons, barMarket, barBack]);

  // ---- the window from the last step: it asks about the first category which has an instrument to ask about (the shares)
  await openPrices("panel('new_prices_title').querySelector('button').click()");
  const winText24 = await js("dlgText()");
  check("24. the button of the Prices panel opens the price window, which says that the prices of the shares are asked first (the first category with an instrument to ask about)", winText24.includes(await T("prices_title")) && winText24.includes(await T("prices_first", { category: EQ })), winText24.slice(0, 300));
  await closeWin();

  // ---- the window from the step of the shares: the key, the questions, a download; the gold is refused, the rest comes
  // The shares and the gold were typed today, so the day their price holds for is today and every close is older: the download still gives
  // a price to those which have none (Free Co, the gold), and leaves the one typed with a price (Priced Co, at 10) as it was typed.
  for(let k = 0; k < 5; k++) await back();
  check("24. back at the step of the shares", await stepIs(2, 7, EQ));
  await openPrices(`button(t('btn_prices'), ${view}).click()`);
  await js(`typeKey('${h.KEY}')`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await h.clear();
  const afterKey24 = await wallet();
  const dlg24 = await js("dlgText()");
  check("24. the window opened from the step of the shares takes the key as it does from a tab, and says the prices of the shares go first; the step behind it is the same step",
    dlg24.includes(await T("prices_first", { category: EQ })) && await js("!!Settings.shownKey(Store.get())") && await stepIs(2, 7, EQ), dlg24.slice(0, 300));
  let mended24 = false;
  state.respond = (u) => !mended24 && u.pathname === "/eod/XAUUSD.FOREX" ? { status: 404, body: { error: "symbol" } } : {};
  const logic1 = logicOf24(afterKey24, x => x.symbol !== "XAUUSD.FOREX");
  await downloadAll();
  const got1 = JSON.parse(await wallet());
  await closeWin();
  const sent1 = h.inPhase("steps41").map(h.symbolOf);
  see("24. what the download from the step sent", sent1);
  check("24. the download from the step of the shares asks about the shares' symbols (NKE, then GPC) first, then the gold, then the rates, and never about the share which has no symbol",
    sent1[0] === "NKE.US" && sent1.includes("GPC.US") && sent1.includes("XAUUSD.FOREX") && sent1.includes("rates") && !sent1.some(s => s.startsWith("WEBG")) && sent1.indexOf("XAUUSD.FOREX") > sent1.indexOf("GPC.US") && sent1.indexOf("rates") > sent1.indexOf("XAUUSD.FOREX"), sent1);
  check("24. the wallet after it is what the logic makes of the same answers (the gold refused): the share typed today with no price has the newest close, the one typed with a price (10) keeps it, the one with no symbol and the gold have none",
    priced(got1) === priced(logic1) && logic1.assets.find(a => a.name === "Free Co").price > 0 && logic1.assets.find(a => a.name === "Priced Co").price === 10 && got1.assets.find(a => a.name === "Priced Co").price === 10
    && got1.assets.find(a => a.name === "Plain Co").price === 0 && logic1.assets.find(a => a.ticker === "XAU").price === 0, apart(priced(got1), priced(logic1)));
  const cells1 = await js("['Priced Co', 'Free Co', 'Plain Co'].map(n => [n, cellOf(n, 'col_price'), cellOf(n, 'col_price_date')])");
  const want1 = ["Priced Co", "Free Co", "Plain Co"].map(n => logic1.assets.find(a => a.name === n));
  const days1 = await js(`${q(want1.map(a => a.price_updated))}.map(d => Dates.dayMonthYear(d))`);
  check("24. the step drawn again shows what came in its table: the price of each share and the day it holds for (the one typed with a price as it was, 10 and today; the one typed with no price the newest close and the day of it; the one with no symbol 0)",
    await stepIs(2, 7, EQ) && cells1.every(([, price, day], i) => Number(price) === want1[i].price && day === days1[i]) && Number(cells1[0][1]) === 10 && Number(cells1[1][1]) > 0 && Number(cells1[2][1]) === 0 && cells1[1][2] !== cells1[0][2] && cells1[0][2] === cells1[2][2],
    [cells1, want1.map(a => [a.name, a.price, a.price_updated])]);
  const keyHeader = (x) => Object.entries(x.headers || {}).find(([k]) => k.toLowerCase() === "x-price-key")?.[1];
  check("24. every question of the price service which the window sent carried the key typed in it, in a header and in no address (the rates, which need none, apart)", h.inPhase("steps41").every(x => x.host === "api.frankfurter.dev" ? keyHeader(x) === undefined : keyHeader(x) === h.KEY && !x.url.includes(h.KEY)), h.inPhase("steps41").map(bare));

  // ---- the metals' step: the window from there asks about the metals first; the gold, mended, comes, and the table shows it
  await next();
  check("24. the gold has no price in the metals' table: the download refused it", await stepIs(3, 7, ME) && Number(await js(`cellOf(${q(gold24Name)}, 'col_price')`)) === 0, await js(`cellOf(${q(gold24Name)}, 'col_price')`));
  await openPrices(`button(t('btn_prices'), ${view}).click()`);
  const dlgM = await js("dlgText()");
  check("24. the window opened from the metals' step says that the prices of the metals go first", dlgM.includes(await T("prices_first", { category: ME })) && !dlgM.includes(await T("prices_first", { category: EQ })), dlgM.slice(0, 300));
  mended24 = true;
  const beforeGold = await wallet();
  const logic2 = logicOf24(beforeGold);
  await downloadAll();
  const got2 = JSON.parse(await wallet());
  await closeWin();
  check("24. the wallet after the second download is what the logic makes of the same answers, the gold's price in", priced(got2) === priced(logic2) && logic2.assets.find(a => a.ticker === "XAU").price > 0, apart(priced(got2), priced(logic2)));
  check("24. the metals' step shows the gold's price, and the step is still the metals'", await stepIs(3, 7, ME) && Number(await js(`cellOf(${q(gold24Name)}, 'col_price')`)) === logic2.assets.find(a => a.ticker === "XAU").price, [await js(`cellOf(${q(gold24Name)}, 'col_price')`), logic2.assets.find(a => a.ticker === "XAU").price]);

  // ---- the last step again: the numbers and the net worth follow the prices which came
  await next(); await next(); await next(); await next();
  const after24 = await lastStep();
  see("24. the last step after the downloads", { metrics: after24.metrics, prices: after24.prices });
  check("24. the last step after the downloads says 2 instruments have no price (Plain Co, which has no symbol, and Free Bond) and that prices can be downloaded for 3; its net worth is more than before and is the footer's",
    await stepIs(7, 7, await T("new_done_title")) && JSON.stringify(sentences(after24)) === q([await tMissing(2), await tAsk(3)]) && after24.metrics[2][1] === after24.worth && after24.footer.includes(after24.worth) && after24.worth !== before24.worth
    && after24.metrics[0][1] === "6" && after24.banner === "", after24);
  check("24. nothing of the window changed the file: the project is still new, unsaved, and the page asked nothing", JSON.stringify(await js("st()")) === q({ kind: "new", name: "", status: "dirty", unsaved: true, inPlace: false }) && await js("!question()"));
  await shot(`new41-done-${LG}.png`);

  // ---- a project of shares alone: no part (no accounts), the states of the Prices panel
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(CASH)}, false)`); await js(`tick(${q(EMERGENCY)}, false)`);
  await next();
  check("24. a project of the shares alone, with no part kept, has three steps", await stepIs(2, 3, EQ) && await priceButtons() === 1);
  await next();
  const none24 = await lastStep();
  check("24. nothing entered: the last step has two numbers, the instruments (0) and the net worth, and no number of accounts as the project keeps none; no Prices panel; the panels are what the project holds and the one which keeps it",
    await stepIs(3, 3, await T("new_done_title")) && JSON.stringify(none24.metrics) === q([[tInstruments, "0"], [await T("net_worth"), none24.worth]]) && none24.prices === null
    && JSON.stringify(none24.panels) === q([await T("new_done_title"), await T("new_save_title")]) && none24.saves === 2 && none24.banner === "" && none24.notes === 0, none24);
  await back();
  await addShare("Plain", "SWX:WEBG", "4", "5");
  await next();
  const plain24 = await lastStep();
  check("24. one share held, at a price and with no symbol: nothing lacks a price and nothing can be asked, so no Prices panel",
    JSON.stringify(plain24.metrics) === q([[tInstruments, "1"], [await T("net_worth"), plain24.worth]]) && plain24.prices === null && plain24.worth === await js("I18N.money(lang(), 20)"), plain24);
  await back();
  await addShare("Free", "SWX:WEBG", "1", "");
  await next();
  const free24b = await lastStep();
  check("24. one more at no price and no symbol: the panel says 1 instrument has no price, says nothing of downloading, and has no button of the window",
    JSON.stringify(sentences(free24b)) === q([await tMissing(1)]) && free24b.prices.buttons.length === 0 && free24b.metrics[0][1] === "2", free24b.prices);
  await back();
  await addShare("Sym", "NYSE:NKE", "1", "4");
  await next();
  const sym24 = await lastStep();
  check("24. one with a symbol and a price: the panel says 1 has no price and that prices can be downloaded for 1, with the button", JSON.stringify(sentences(sym24)) === q([await tMissing(1), await tAsk(1)]) && sym24.prices.buttons.length === 1, sym24.prices);
  await back();
  await js("setCell('Free', 'col_price', '3')"); await js("saveTable()"); await quiet(); await toasts();
  await next();
  const ask24 = await lastStep();
  check("24. the price of the one lacking it typed in the step's table: the panel no longer says anything is missing, and says prices can be downloaded for 1, with the button; the net worth follows",
    JSON.stringify(sentences(ask24)) === q([await tAsk(1)]) && ask24.prices.buttons.length === 1 && ask24.worth === await js("I18N.money(lang(), 20 + 3 + 4)") && ask24.metrics[1][1] === ask24.worth, ask24);
  await shot(`new41-done-small-${LG}.png`);

  // ---- the category of the Prices panel's button: the first which has an instrument to ask about, here the metals (the share has no symbol)
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(ME)}, true)`); await js(`tick(${q(CASH)}, false)`); await js(`tick(${q(EMERGENCY)}, false)`);
  await next();
  await addShare("Bare", "SWX:WEBG", "2", "");
  await next();
  await addMetal("XAU", "1");
  await next();
  const metals24 = await lastStep();
  await openPrices("panel('new_prices_title').querySelector('button').click()");
  const winMetals24 = await js("dlgText()");
  check("24. the share has no symbol and the gold none to type: the panel says 2 have no price and that prices can be downloaded for 1, and its button opens the window asking about the metals first, not the shares",
    await stepIs(4, 4, await T("new_done_title")) && JSON.stringify(sentences(metals24)) === q([await tMissing(2), await tAsk(1)]) && winMetals24.includes(await T("prices_first", { category: ME })) && !winMetals24.includes(await T("prices_first", { category: EQ })), [sentences(metals24), winMetals24.slice(0, 300)]);
  await closeWin();

  await page.end();
};
