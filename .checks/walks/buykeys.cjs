// .checks/walks/buykeys.cjs
//
// The same purchase as the mouse walk (`buy`), made with the keyboard alone: the real keys of the browser (Tab, Shift+Tab, Enter, Space, the arrows)
// and typed text, never a click and never a value put into a field by the page. From the first control of the form to the button which adds: the
// search by Enter, the papers found as buttons reached by Tab, the day with the cursor on it after a choice, the quantity, the amount, the other form of
// the price by Space on the toggle, the currency and the account chosen by the arrows, the purchase by Enter on its button; then the window of the quotes
// of a row opened by Enter, its search and its choice by keys, and the table saved by Enter. The number of Tabs between two controls is counted, and
// a limit on it says the order of the form is not lost. A made-up service answers; nothing leaves the machine.

"use strict";

const { BUY_PAGE } = require("../buy-page.cjs");

module.exports = async function walk(h) {
  const { lang, js, sleep, send, shot, waitFor, quiet, check, state, errors, inPhase, bare, KEY, clear, wallet, nameOf } = h;
  const q = JSON.stringify;
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  await js(BUY_PAGE);
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.saidNow = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.rowOf = (name) => [...document.querySelectorAll('.view .edit-grid tbody tr')].find(r => r.querySelector('input')?.value === name) || null;
    window.amt = (v, c, d = 2) => Texts.amount(Store.get(), v, c, d);
    true`);
  const tabs = { market: await T("tab_market") };
  const open = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };

  // ---- the keys: a real key event, then a short wait for what it does
  const CODES = { Tab: 9, Enter: 13, Escape: 27, " ": 32, ArrowUp: 38, ArrowDown: 40 };
  const press = async (key, shift = false) => {
    const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
    const event = { key, code: key === " " ? "Space" : key, windowsVirtualKeyCode: CODES[key], modifiers: shift ? 8 : 0 };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...event, ...(text ? { text } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
    await sleep(40);
  };
  const typeText = async (text) => { await send("Input.insertText", { text }); await sleep(40); };
  const is = (code) => js(`document.activeElement === (${code})`);
  /** Tabs forward until the control is the one in focus; how many it took, or -1 when `max` presses did not reach it. */
  const tabTo = async (code, max = 14) => { for(let n = 0; n <= max; n++) { if(await is(code)) return n; await press("Tab"); } return -1; };
  /** Shift+Tab backwards, the same. */
  const backTo = async (code, max = 14) => { for(let n = 0; n <= max; n++) { if(await is(code)) return n; await press("Tab", true); } return -1; };
  /** The arrows on a select in focus, down and then up, until it has the value. */
  const pick = async (code, value) => { for(const arrow of ["ArrowDown", "ArrowUp"]) for(let n = 0; n < 14; n++) { if(await js(`(${code}).value`) === value) return true; await press(arrow); } return await js(`(${code}).value`) === value; };
  const afterAsk = async (phase) => { for(let i = 0; i < 100 && inPhase(phase).length < 1; i++) await sleep(100); await sleep(200); await quiet(300); };
  const said = async () => { await quiet(); return js("saidNow()"); };
  const dateBox = "buyCtrls(t('buy_when'))[0]", qtyBox = "buyCtrls(t('buy_how_many'))[0]", amountBox = "buyCtrls(t('buy_how_much'))[0]", currencyBox = "buyCtrls(t('buy_how_much'))[1]", sourceBox = "buyCtrls(t('field_source'))[0]";
  const toggleBtn = (key) => `[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t(${q(key)}))`;
  await js(`Settings.saveKey(Store.get(), ${q(KEY)}); true`);

  // ---------------------------------------------------------------- 1. the search, by keys
  state.phase = "keys1";
  await open(tabs.market);
  await js("buyP().querySelector('.toggle > .btn').focus(); true");
  const n1 = await tabTo("buySearchBox()");
  check("1. from the first control of the form a few Tabs reach the field of the search (the mode, the choice of a paper held, the field)", n1 >= 1 && n1 <= 4, n1);
  await typeText("orlen");
  // the answer is slow, and Enter is pressed twice while it is on its way: the second sends nothing (the key does not go through the button, which cannot be clicked while it spins)
  state.respond = (u) => u.pathname.startsWith("/search/") ? { wait: 1200 } : {};
  await press("Enter"); await press("Enter");
  await afterAsk("keys1"); await sleep(1500); await quiet();
  state.respond = () => ({});
  const f1 = await js("buyFound().map(r => r.name)");
  check("1. Enter pressed twice while the answer is on its way sends one question, not two (the key goes round the button, which cannot be clicked while it spins)", inPhase("keys1").length === 1, inPhase("keys1").map(bare));
  check("1. Enter in the field is the search: one question, the papers found are listed, and nothing was clicked", inPhase("keys1").length === 1 && nameOf(inPhase("keys1")[0]) === "search orlen" && f1.join("|") === "ORLEN S.A.|Orlen SA ADR|Orlen Index Fund ETF|Orlen Energia Holding", [inPhase("keys1").map(bare), f1]);
  const n1b = await tabTo("buyP().querySelector('.found')");
  check("1. the papers found are buttons reached by Tab, in a few presses from the field", n1b >= 1 && n1b <= 4 && await js("buyP().querySelector('.found').tagName") === "BUTTON", n1b);

  // ---------------------------------------------------------------- 2. the choice, by Enter; the cursor on the day
  await press("Enter"); await quiet();
  const s2 = await js("buyState()");
  check("2. Enter on a paper chooses it: the line of the paper stays, the list is gone, and the cursor is on the day", s2.line?.startsWith("ORLEN S.A. · ") && s2.found.length === 0 && await is(dateBox), [s2.line, await js("document.activeElement?.tagName + ' ' + document.activeElement?.type")]);

  // ---------------------------------------------------------------- 3. the quantity, the amount, the currency, the other form of the price
  const n3a = await tabTo(qtyBox, 8);
  await typeText("2");
  // the button of the price of a day stands between the quantity and the amount: Tab reaches it, Enter takes the price (one question)
  const dayBtn = "buyBtn(t('btn_price_of_day'))";
  const n3p = await tabTo(dayBtn, 3);
  state.phase = "keys3";
  await press("Enter");
  await afterAsk("keys3");
  const taken3 = await js(`({ amount: ${amountBox}.value, currency: ${currencyBox}.value, each: ${toggleBtn("buy_per_unit")}.classList.contains('active'), line: buyP().querySelector('.day-price small').textContent })`);
  check("3. Tab from the quantity reaches the button of the price of a day, and Enter on it asks once and takes the price: in the amount, as the price of a share, in the currency of the paper, with the day it is of said beside the button",
    n3p === 1 && inPhase("keys3").length === 1 && Number(taken3.amount) > 0 && taken3.each && taken3.currency === "PLN" && taken3.line.includes(await js("Dates.dayMonthYear(Dates.today())")), [n3p, taken3, inPhase("keys3").map(bare)]);
  const n3b = await tabTo(amountBox, 3);
  await typeText("50");
  const typed3 = await js("buyP().querySelector('.day-price small').textContent");
  check("3. Tab from the button reaches the amount, and what is typed over the price taken is an amount typed: the line beside the button tells the cost of a question again", n3b === 1 && typed3 === await T("search_cost", { perDay: 20 }), [n3b, typed3]);
  const n3c = await tabTo(currencyBox, 3);
  const eur = await pick(currencyBox, "EUR");
  await quiet();
  check("3. Tab goes from the day to the quantity (the day is three parts, so a few presses), from it to the amount, from it to the currency; the arrows choose the euro", n3a >= 1 && n3a <= 8 && n3b === 1 && n3c === 1 && eur && await js(`${currencyBox}.value`) === "EUR", [n3a, n3b, n3c, eur]);
  await tabTo(toggleBtn("buy_for_all"), 4);
  await press(" "); await quiet();
  const each = await js(`Texts.price(Store.get(), 25, 'EUR')`), all = await js(`amt(50, 'EUR', 2)`);
  check("3. the line under says 25 euros a share for 2 shares and 50 euros in all", (await js("buyP().textContent")).includes(await T("buy_second_each", { price: each })), await js("buyP().textContent"));
  const n3d = await tabTo(toggleBtn("buy_per_unit"), 4);
  await press(" "); await quiet();
  check("3. Space on 'per share' chooses it (Tab from the currency reaches the toggle)", n3d >= 1 && await js(`${toggleBtn("buy_per_unit")}.classList.contains('active')`), n3d);
  await backTo(amountBox, 6);
  await js("document.activeElement.select(); true");
  await typeText("25"); await quiet();
  check("3. the amount typed again as the price of a share: the line under says 50 euros in all", (await js("buyP().textContent")).includes(await T("buy_second_all", { amount: all })), await js("buyP().textContent"));

  // ---------------------------------------------------------------- 4. the account, the purchase
  const n4a = await tabTo(sourceBox, 8);
  const emergency = await js("Store.get().cash.find(c => c.name === 'Emergency fund').id");
  const chosen = await pick(sourceBox, emergency);
  await quiet();
  check("4. the account which pays is reached by Tab and chosen with the arrows", n4a >= 1 && chosen && await js(`${sourceBox}.value`) === emergency, [n4a, chosen]);
  await shot(`buykeys-filled-${lang}.png`);
  state.phase = "keys4";
  const before = JSON.parse(await wallet());
  const n4b = await tabTo("buyBtn(t('btn_buy_add'))", 10);
  check("4. the button which adds the purchase is reached by Tab (the fee is folded, so it is not in the way)", n4b >= 1 && n4b <= 6, n4b);
  await press("Enter");
  const s4 = await said(), w4 = JSON.parse(await wallet());
  const orlen = w4.assets.find(a => a.name === "ORLEN S.A."), tx = w4.transactions.find(t => orlen && t.asset_id === orlen.id);
  check("4. Enter on the button makes the same purchase as the mouse made: the paper with its quotes, 2 shares, and 50 euros less in the account which paid; said in green",
    !!orlen && orlen.price_symbol === "PKN.WAR" && orlen.currency === "PLN" && !!tx && tx.type === "buy" && tx.quantity === 2
    && w4.cash.find(c => c.name === "Emergency fund").amount === before.cash.find(c => c.name === "Emergency fund").amount - 50 && s4.length === 1 && s4[0].startsWith("ok | "), [s4, orlen && orlen.price_symbol, tx]);
  const s4b = await js("buyState()");
  check("4. the form is empty again, ready for the next purchase: no paper chosen, the search empty", !s4b.line && await js("buySearchBox().value") === "" && inPhase("keys4").length === 0, s4b);
  await clear();

  // ---------------------------------------------------------------- 5. the window of the quotes of a row, by keys
  state.phase = "keys5";
  await js("rowOf('Genuine Parts').querySelector('.quote-cell').focus(); true");
  await press("Enter");
  await waitFor("!!dlg()", 5000); await quiet();
  const opened = await js("({ inside: dlg().contains(document.activeElement), title: dlg().querySelector('.modal-title').textContent, active: document.activeElement.tagName + ' ' + document.activeElement.textContent.trim() })");
  check("5. Enter on the quotes of a row opens the window, with the cursor inside it", opened.inside && opened.title.includes("Genuine Parts"), opened);
  const field = "dlg().querySelector('input[type=text]')";
  const n5a = await tabTo(field, 6);
  await typeText("nike");
  await press("Enter");
  await afterAsk("keys5");
  const f5 = await js("[...dlg().querySelectorAll('.found')].map(b => b.querySelector('.found-name').textContent + (b.disabled ? ' (off)' : ''))");
  check("5. Tab reaches the field of the search in the window, and Enter in it searches: one question, the paper found", n5a >= 0 && n5a <= 6 && inPhase("keys5").length === 1 && f5.includes("Nike Inc"), [n5a, inPhase("keys5").map(bare), f5]);
  const n5b = await tabTo("[...dlg().querySelectorAll('.found')].find(b => !b.disabled)", 6);
  await press("Enter");
  await waitFor("!dlg()", 5000); await quiet();
  check("5. Enter on the paper found chooses it, the window closes and the row says the new quotes", n5b >= 1 && await js("rowOf('Genuine Parts').querySelector('.quote-cell').textContent.trim()").then(x => x.startsWith("NKE")), [n5b, await js("rowOf('Genuine Parts').querySelector('.quote-cell').textContent.trim()")]);
  await js("button(t('btn_save_instruments')).focus(); true");
  await press("Enter"); await quiet();
  const saved = JSON.parse(await wallet()).assets.find(a => a.name === "Genuine Parts");
  check("5. Enter on the table's save keeps the choice: the symbol of the quotes is NKE.US, and the ticker of the broker's records is what it was", saved.price_symbol === "NKE.US" && saved.ticker === "NYSE:GPC", [saved.price_symbol, saved.ticker]);
  await clear();

  // ---------------------------------------------------------------- 6. Escape closes the window and changes nothing
  await js("rowOf('Genuine Parts').querySelector('.quote-cell').focus(); true");
  await press("Enter"); await waitFor("!!dlg()", 5000); await quiet();
  const wasSaved = await wallet();
  await press("Escape"); await waitFor("!dlg()", 5000); await quiet();
  check("6. Escape closes the window of the quotes and the wallet is as it was", !(await js("!!dlg()")) && await wallet() === wasSaved);
  check("no error was logged in the walk", errors.length === 0, errors.slice(0, 4));
};
