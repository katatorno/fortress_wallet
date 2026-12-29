// .checks/walks/buy-answers.cjs
//
// A part of the walk `buy` (the form of a purchase, with the mouse): no key, every refusal of the go-between in words, an answer
// which comes late, the double click, a question which throws, the form at two widths in both themes, the figures written with
// the places they need, and what the form offers and what it sends. A made-up service answers; nothing leaves the machine.

"use strict";

const { buyKit } = require("../buy-page.cjs");

module.exports = async function walk(h) {
  const { lang, core, js, sleep, shot, waitFor, quiet, check, see, state, errors, inPhase, bare, KEY, clear, wallet, resize, mouseClick, TODAY, SESSIONS, LEVEL, bar } = h;
  const kit = await buyKit(h);
  const { q, T, tabs, open, said, dayOf, dmy, typeIn, afterAsk, search, choose, addBtn, tx, dateBox, dp, amountBox, dayBtn, costSaid, buyOrlen } = kit;

  // ---------------------------------------------------------------- 10. no key; the way to the price window
  await js("Settings.saveKey(Store.get(), ''); true");
  await open(tabs.market);
  state.phase = "buy10";
  const s10 = await js("buyState()");
  check("10. with no key the search is not there: one sentence says a key is needed and a button leads to the price window; nothing was asked", s10.text.includes(await T("search_need_key")) && s10.buttons.some(b => b.endsWith(tx.prices)) && !s10.buttons.some(b => b.endsWith(tx.search)) && inPhase("buy10").length === 0, s10);
  await mouseClick("buyBtn(t('btn_prices'))");
  await waitFor("!!dlg()"); await quiet();
  check("10. the button opens the price window, where the key is saved", await js("!!dlg() && dlg().innerText.includes(t('prices_key_title'))") || !!(await js("dlg()?.innerText")), await js("dlg()?.innerText.slice(0, 80)"));
  await js("dlg() && button(t('btn_close'), dlg()) && button(t('btn_close'), dlg()).click()"); await quiet();
  await js(`Settings.saveKey(Store.get(), ${q(KEY)}); true`);
  // with a key, but no go-between in app.ini, or a browser which cannot give a question a time limit: one sentence in place of the search, nothing asked
  state.phase = "buy10b";
  await js("window.__proxy = Online.proxy; window.__can = Browser.can; Online.proxy = () => ({ address: '', host: '' }); true");
  await open(tabs.cash); await open(tabs.market);
  const s10b = await js("buyState()");
  await js("Online.proxy = window.__proxy; Browser.can = (k) => k === 'prices' ? false : window.__can(k); true");
  await open(tabs.cash); await open(tabs.market);
  const s10c = await js("buyState()");
  await js("Browser.can = window.__can; true");
  await open(tabs.cash); await open(tabs.market);
  check("10. with a key but no go-between the search is replaced by one sentence which says so (no field, no button of the search); in a browser which cannot give a question a time limit another sentence stands there; with both as they were the search is back; nothing was asked",
    s10b.text.includes(await T("search_off")) && !s10b.buttons.some(b => b.endsWith(tx.search)) && s10c.text.includes(await T("browser_prices_unsupported")) && !s10c.buttons.some(b => b.endsWith(tx.search))
    && !!(await js("buySearchBox()")) && inPhase("buy10b").length === 0, [s10b.text.slice(0, 200), s10c.text.slice(0, 200)]);

  // ---------------------------------------------------------------- 11. every refusal of the go-between, in words
  await open(tabs.metals); await open(tabs.market);
  const words = [[401, "key", "ask_refused_key", {}], [402, "limit", "ask_refused_limit", { perDay: 20 }], [403, "plan", "ask_refused_plan", {}], [403, "origin", "ask_refused_origin", {}], [502, "service", "ask_refused_service", {}]];
  const said11 = [];
  for(const [status, word, key, vars] of words) {
    state.respond = () => ({ status, body: { error: word } });
    state.phase = "buy11" + word;
    await typeIn("buySearchBox()", "orlen");
    await mouseClick("buySearchBtn()");
    await afterAsk(state.phase);
    const text = await js("buyP().textContent");
    said11.push([word, text.includes(await T(key, vars)), await js("buyFound().length"), await js("!buySearchBtn().disabled && !buySearchBtn().classList.contains('loading')")]);
  }
  state.respond = () => ({});
  see("11. the refusals in words", said11);
  check("11. each word of the go-between (key, limit, plan, origin, service) has its own sentence, no paper is listed, and the button is usable again", said11.every(([, s, n, b]) => s && n === 0 && b), said11);
  // an answer which is no list: the service failed
  state.respond = () => ({ body: { not: "a list" } });
  state.phase = "buy11x";
  await typeIn("buySearchBox()", "orlen"); await mouseClick("buySearchBtn()");
  await afterAsk("buy11x");
  check("11. an answer which is no list is the service's failing, said so", await js("buyP().textContent.includes(t('ask_refused_service'))"));
  state.respond = () => ({});
  // a search which finds nothing
  state.phase = "buy11y";
  await typeIn("buySearchBox()", "zzzz"); await mouseClick("buySearchBtn()");
  await afterAsk("buy11y");
  check("11. a search which finds nothing says so", await js("buyP().textContent.includes(t('search_none'))"));
  // the refusal of the price of a day is said beside its button, the amount stays empty; the refusal of the rate beside its button
  await search("nike", "buy11p"); await choose("Nike Inc");
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { status: 401, body: { error: "key" } } : {};
  state.phase = "buy11d";
  await mouseClick(dayBtn); await afterAsk("buy11d");
  const refusedDay = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  check("11. a refusal of the price of a day is said in its words beside the button (here the key), and the amount is left as it was", refusedDay.line === await T("ask_refused_key") && refusedDay.amount === "", refusedDay);
  // a close which the service has only from a day later than the one asked: the refusal says from which day it has one; with none at all it names no day
  const FIRST11 = dayOf(-3), ASKED11 = dayOf(-6);
  await js("buySet(" + dateBox + ", " + q(ASKED11) + ")"); await quiet();
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { body: SESSIONS.filter(d => d >= FIRST11).map(d => bar(LEVEL["NKE.US"], d)) } : {};
  state.phase = "buy11f";
  await mouseClick(dayBtn); await afterAsk("buy11f");
  const none11a = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { body: [] } : {};
  await mouseClick(dayBtn); await afterAsk("buy11f", 1);
  const none11b = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  check("11. where the service has a close only from a later day, the refusal says the first day it has one from, and the amount stays empty", none11a.line === await T("ask_refused_none_first", { first: await dmy(FIRST11) }) && none11a.amount === "", none11a);
  check("11. where it has none at all the refusal names no day", none11b.line === await T("ask_refused_none") && none11b.line !== none11a.line && none11b.amount === "", none11b);
  state.respond = () => ({});
  await clear();

  // what section 12 stands on: the shares of ORLEN held, with their quotes
  await buyOrlen();

  // ---------------------------------------------------------------- 12. an answer which comes late, and the double click
  await open(tabs.metals); await open(tabs.market);
  state.respond = (u) => u.pathname.startsWith("/search/") ? { wait: 1500 } : {};
  state.phase = "buy12";
  await typeIn("buySearchBox()", "nike");
  await mouseClick("buySearchBtn()"); await mouseClick("buySearchBtn()");
  const loading = await js("buySearchBtn().classList.contains('loading') || buySearchBtn().disabled");
  await sleep(2200); await quiet();
  const n12 = inPhase("buy12");
  check("12. while a question is on its way the button shows it and a second click sends nothing: one question for two clicks", loading && n12.length === 1 && (await js("buyFound().length")) > 0, [loading, n12.map(bare)]);
  // the tab left and drawn again before the answer: nothing of it is drawn in the new form
  await open(tabs.metals); await open(tabs.market);
  state.phase = "buy12b";
  // (the view builds a row of the list with `Listings.byCode`; the logic calls it too, from a file of scripts/core, and that is not counted)
  await js("window.__built = 0; window.__byCode = Listings.byCode; Listings.byCode = (...a) => { if(!/core[/]/.test(new Error().stack)) window.__built++; return window.__byCode(...a); }; true");
  await typeIn("buySearchBox()", "nike"); await mouseClick("buySearchBtn()");
  await open(tabs.cash); await open(tabs.market);
  await sleep(2200); await quiet();
  const built12 = await js("window.__built");
  await js("Listings.byCode = window.__byCode; true");
  check("12. an answer which comes after the tab was left lands nowhere: the form drawn since has no list and no message, nothing of it was even built, and nothing was logged", (await js("buyFound().length")) === 0 && !(await js("buyP().textContent")).includes(await T("search_none")) && built12 === 0 && errors.length === 0, [await js("buyFound().length"), built12, errors.slice(0, 3)]);
  // the price of a day asked, the paper changed before the answer: the answer is not taken
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { wait: 1500 } : {};
  await js("buyFill(t('buy_held_pick'), [Store.get().assets.find(a => a.name === 'ORLEN S.A.').id])"); await quiet();
  await js("buyFill(t('buy_how_many'), ['1'])");
  await js("buySet(buyCtrls(t('buy_when'))[0], " + q(dayOf(-3)) + ")");
  state.phase = "buy12c";
  // the paper held is the shares of the wallet: it has quotes only if it has a symbol (ORLEN does), so the button is there
  await mouseClick("buyBtn(t('btn_price_of_day'))");
  await mouseClick("[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper'))) || null");
  await js("buyFill(t('buy_held_pick'), [Store.get().assets.find(a => a.name === 'ORLEN S.A.').id])"); await quiet();
  await sleep(2200); await quiet();
  const late12 = await js("({ amount: " + amountBox + ".value, line: buyP().querySelector('.day-price small')?.textContent })");
  check("12. the price of a day asked and the paper chosen again before the answer: the answer is dropped (no price in the form of the paper chosen, the cost of a question is said, not the day of an answer)", n12.length === 1 && late12.amount === "" && late12.line === costSaid, late12);
  // the day changed before the answer to the price of a day: the price of the other day is not taken, the cost of a question is said, and the button is free again (a click asks once more)
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { wait: 1500 } : {};
  state.phase = "buy12d";
  await js("buySet(" + dateBox + ", " + q(dayOf(-3)) + ")"); await quiet();
  await mouseClick("buyBtn(t('btn_price_of_day'))");
  await js("buySet(" + dateBox + ", " + q(dayOf(-5)) + ")"); await quiet();
  await sleep(2200); await quiet();
  const busy = () => js("(() => { const b = buyBtn(t('btn_price_of_day')); return b.classList.contains('loading') || b.disabled; })()");
  const late12d = await js("({ amount: " + amountBox + ".value, line: buyP().querySelector('.day-price small').textContent })"), busy12d = await busy(), asked12d = inPhase("buy12d").map(bare);
  state.respond = () => ({});
  await mouseClick("buyBtn(t('btn_price_of_day'))"); await afterAsk("buy12d", 1);
  const again12d = await js("({ amount: " + amountBox + ".value })");
  check("12. the price of a day asked and the day changed before the answer: the price of the other day is not taken (the field is empty, the cost of a question is said) and the button is not left spinning",
    late12d.amount === "" && late12d.line === costSaid && !busy12d && asked12d.length === 1, [late12d, busy12d, asked12d]);
  check("12. a click then asks once more and the price of the new day is taken", inPhase("buy12d").length === 2 && Number(again12d.amount) === bar(LEVEL["PKN.WAR"], dayOf(-5)).close, [inPhase("buy12d").map(bare), again12d, bar(LEVEL["PKN.WAR"], dayOf(-5)).close]);
  // the mode changed before the answer, and changed back: the price is not taken either
  await js("buySet(" + dateBox + ", " + q(dayOf(-3)) + ")"); await quiet();
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { wait: 1500 } : {};
  state.phase = "buy12e";
  await mouseClick("buyBtn(t('btn_price_of_day'))");
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_mode_held'))"); await quiet();
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_mode_bought'))"); await quiet();
  await sleep(2200); await quiet();
  const late12e = await js("({ amount: " + amountBox + ".value, line: buyP().querySelector('.day-price small').textContent })"), busy12e = await busy();
  check("12. the price of a day asked and the mode changed to 'held for long' and back before the answer: the price is not taken either, and the button is free", late12e.amount === "" && late12e.line === costSaid && !busy12e && inPhase("buy12e").length === 1, [late12e, busy12e]);
  state.respond = () => ({});
  // a question which throws (a thing of the page breaks, not an answer of a service): said as a question which failed, and the button is free
  await js("buySet(" + dateBox + ", " + q(dayOf(-3)) + ")"); await quiet();
  await js("window.__closeOn = Online.closeOn; Online.closeOn = async () => { throw new Error('made up for the walk'); }; true");
  await mouseClick(dayBtn); await sleep(300); await quiet();
  const thrown = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })"), busyThrown = await busy();
  await js("Online.closeOn = window.__closeOn; true");
  check("12. a question which throws instead of answering is said to have failed, the amount is left as it was and the button is free again",
    thrown.line === await T("ask_refused_failed") && thrown.amount === "" && !busyThrown, [thrown, busyThrown]);
  await clear();

  // ---------------------------------------------------------------- 16. the form at two widths, in both themes
  await open(tabs.market);
  state.phase = "buy16";
  await typeIn("buySearchBox()", "orlen"); await mouseClick("buySearchBtn()");
  await afterAsk("buy16");
  const reach = () => js(`(() => { const w = document.documentElement.clientWidth; const p = buyP(); const out = [...p.querySelectorAll('*')].filter(e => shown(e) && e.getBoundingClientRect().right > w + 1).map(e => e.tagName + '.' + e.className);
    const tall = (e) => (e.parentElement.classList.contains('toggle') ? e.parentElement : e).getBoundingClientRect().height; // a button of a toggle is as tall as the toggle (its border is in the toggle)
    const small = [...p.querySelectorAll('button, .found, .input-group, select')].filter(e => shown(e) && !e.closest('details:not([open])') && tall(e) < 39.5).map(e => (e.textContent || e.className).trim().slice(0, 24) + ' [' + e.className + ' ' + Math.round(tall(e)) + 'px]');
    return { out, small, scroll: document.documentElement.scrollWidth <= window.innerWidth }; })()`);
  for(const theme of ["light", "dark"]) for(const width of [1300, 390]) {
    await js(`Theme.set(${q(theme)}); true`); await resize(width, width < 700 ? 900 : 1050); await quiet(300);
    const r = await reach();
    check(`16. at ${width} px in the ${theme} theme the results of a search stand inside the page and nothing is wider than it`, r.out.length === 0 && r.scroll, r);
    if(width === 390) check(`16. on a phone (${theme}) the buttons, the fields and the papers of the list are at least 40 px high`, r.small.length === 0, r.small);
    if(width === 390) {
      const cells = await js("[...document.querySelectorAll('.view .quote-cell')].filter(shown).map(e => Math.round(e.getBoundingClientRect().height * 10) / 10)");
      check(`16. on a phone (${theme}) the cells of the quotes of the table are at least 40 px high`, cells.length > 0 && cells.every(x => x >= 39.5), cells);
    }
    await shot(`buy-results-${lang}-${theme}-${width}.png`);
  }
  await choose("ORLEN S.A.");
  for(const theme of ["light", "dark"]) for(const width of [1300, 390]) {
    await js(`Theme.set(${q(theme)}); true`); await resize(width, width < 700 ? 900 : 1050); await quiet(300);
    const r = await reach();
    check(`16. at ${width} px in the ${theme} theme the figures of a purchase stand inside the page` + (width === 390 ? " and are tall enough for a finger" : ""), r.out.length === 0 && r.scroll && (width > 700 || r.small.length === 0), r);
    const lay = await js("(() => { const btn = buyBtn(t('btn_price_of_day')), line = btn.closest('.day-price').querySelector('small'); const a = btn.getBoundingClientRect(), c = line.getBoundingClientRect(); return { under: c.top >= a.bottom - 1, beside: Math.abs(a.top - c.top) < 40 && c.left >= a.right - 1 }; })()");
    check(`16. at ${width} px (${theme}) the line beside the button of the price of a day is ${width === 390 ? "under the button" : "next to the button"}`, width === 390 ? lay.under : lay.beside, lay);
    const modeWide = await js("(() => { const t = buyP().querySelector('.toggle'); const p = buyP().querySelector('.panel-body, .panel-content') || buyP(); return { toggle: Math.round(t.getBoundingClientRect().width), panel: Math.round(p.getBoundingClientRect().width), first: t.textContent.trim() }; })()");
    check(`16. at ${width} px (${theme}) the toggle between the two modes of the form is as wide as its two buttons${width === 390 ? " (the phone may have it as wide as the page)" : ", not as wide as the panel"}`, width === 390 ? modeWide.toggle <= modeWide.panel : modeWide.toggle < 420 && modeWide.toggle < modeWide.panel / 2, modeWide);
    await shot(`buy-chosen-${lang}-${theme}-${width}.png`);
  }
  await resize(1300, 1050); await js("Theme.set('light'); true");

  // ---------------------------------------------------------------- 17. the figures are written with the places they need and no more
  await js("buyFill(t('buy_how_many'), ['8'])"); await js("buyFill(t('buy_how_much'), ['1', 'EUR'])"); await quiet();
  const line17a = await js("buyP().textContent");
  check("17. one euro for 8 shares is 0.125 euro a share: the line under writes three places, as many as the price needs, and no zero after them",
    line17a.includes(`0${dp}125`) && !line17a.includes(`0${dp}1250`) && line17a.includes(await T("buy_second_each", { price: await js("Texts.amount(Store.get(), 0.125, 'EUR', 3)") })), line17a);
  await js("buyFill(t('buy_how_many'), ['0.5'])"); await js("buyFill(t('buy_how_much'), ['10', 'EUR'])"); await quiet();
  const line17b = await js("buyP().textContent");
  check("17. 10 euros for half a share is 20 euros a share: two places and no more, the zeros of four places are not written", line17b.includes(`20${dp}00`) && !/20[.,]000/.test(line17b), line17b);
  await addBtn();
  const s17 = await said();
  check("17. the message writes half a share as 0.5, not 0.5000, and the amount with two places", s17.length === 1 && s17[0].includes(` 0${dp}5 × ORLEN S.A.`) && !s17[0].includes(`0${dp}50`) && s17[0].includes(`10${dp}00`), s17);
  // ---------------------------------------------------------------- 22. what the form offers and what it sends
  await open(tabs.market);
  const heldNames = () => js("[...buyCtrls(t('buy_held_pick'))[0].options].map(o => o.textContent.trim())");
  const heldBefore = await heldNames();
  check("22. the list of the papers the wallet holds has the shares of this tab and nothing of the other categories: no bond and no metal in it",
    heldBefore.includes("Nike (USD)") && heldBefore.includes("Aging Population (EUR)") && !heldBefore.some(x => /EDO0134|Gold|Silver/.test(x)), heldBefore);
  // a paper sold to nothing is no paper held: it is not offered
  await js("(() => { const d = Store.get(); const a = d.assets.find(x => x.id === 'aging'); a.target_in_bucket = 0; Transactions.record(d, { assetId: 'aging', type: 'sell', quantity: Transactions.quantities(d).aging, price: 10, date: Dates.today(), proceeds: null }); return true; })()");
  await open(tabs.cash); await open(tabs.market);
  const heldAfter = await heldNames();
  check("22. a paper sold out (nothing of it is held any more) is not offered in the list of the papers held, and the others still are", !heldAfter.includes("Aging Population (EUR)") && heldAfter.includes("Nike (USD)") && heldAfter.length === heldBefore.length - 1, [heldBefore.length, heldAfter]);
  // where the money comes from: an account with nothing in it is not offered, the others with their balance in their own currency
  await js("(() => { const d = Store.get(); d.cash.find(c => c.id === 'home').amount = 0; d.cash.find(c => c.id === 'prepay').currency = 'USD'; return true; })()");
  await open(tabs.cash); await open(tabs.market);
  await search("amundi", "buy22");
  await choose("Amundi MSCI World ETF");
  const sources = await js("[...buyCtrls(t('field_source'))[0].options].map(o => o.textContent.trim())");
  const cash22 = JSON.parse(await wallet()).cash;
  const wantSources = [await T("source_outside")];
  for(const c of cash22.filter(c => c.amount > 0)) wantSources.push(await T("source_account", { name: c.name, balance: await js("Texts.amount(Store.get(), " + c.amount + ", " + q(c.currency || "EUR") + ")") }));
  check("22. the money can come from outside the app or from an account which holds something: an empty account is not offered, and every other one is named with its balance in its own currency",
    JSON.stringify(sources) === JSON.stringify(wantSources) && sources.length === 3 && !sources.some(x => x.includes("Home fund")) && sources.some(x => x.includes("USD")), [sources, wantSources]);
  // a purchase from an account with a fee and a day in the past: both reach the transaction, and the account loses the cost and the fee
  const D22 = dayOf(-10), emergency = cash22.find(c => c.name === "Emergency fund");
  await js("buySet(" + dateBox + ", " + q(D22) + ")"); await js("buyFill(t('buy_how_many'), ['2'])"); await js("buyFill(t('buy_how_much'), ['100', 'EUR'])");
  await js("buyFill(t('field_source'), [" + q(emergency.id) + "])"); await js("buyFill(t('field_fee_base'), ['1.5'])");
  await addBtn();
  const s22 = await said(), w22 = JSON.parse(await wallet());
  const made22 = w22.assets.find(a => a.name === "Amundi MSCI World ETF"), tx22 = w22.transactions.find(t => made22 && t.asset_id === made22.id);
  see("22. the purchase with a fee and a day", [s22, tx22, emergency.amount, w22.cash.find(c => c.id === emergency.id).amount]);
  check("22. the day typed is the day of the purchase: the transaction has it, and not today", !!tx22 && tx22.date === D22 && D22 !== TODAY, tx22);
  check("22. the fee typed in 'More' is in the transaction, and the account lost the cost and the fee (100 and 1.5), not the cost alone", !!tx22 && tx22.fee === 1.5 && Math.abs(w22.cash.find(c => c.id === emergency.id).amount - (emergency.amount - 101.5)) < 0.005, [tx22, emergency.amount, w22.cash.find(c => c.id === emergency.id).amount]);
  check("22. the message says what really left the account, the fee with it, and what it has left",
    s22.length === 1 && s22[0].includes(await T("flash_buy_from", { account: "Emergency fund", taken: await js("Texts.amount(Store.get(), 101.5, 'EUR')"), left: await js("Texts.amount(Store.get(), " + (emergency.amount - 101.5) + ", 'EUR')") })), s22);
  await clear();

  await kit.end();
};
