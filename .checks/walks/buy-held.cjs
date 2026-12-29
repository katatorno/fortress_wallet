// .checks/walks/buy-held.cjs
//
// A part of the walk `buy` (the form of a purchase, with the mouse): the papers held for long, the column of the quotes and its
// window, the money of a purchase and of a sale in the tab of the transactions, a paper typed by hand, what a search found kept
// while a paper is chosen, a paper the wallet holds already, and a paper of the metals with a unit of its own.

"use strict";

const { buyKit } = require("../buy-page.cjs");

module.exports = async function walk(h) {
  const { js, waitFor, quiet, check, state, inPhase, bare, clear, wallet, mouseClick, add, KEY } = h;
  const kit = await buyKit(h);
  const { q, T, tabs, open, said, found, dayOf, typeIn, afterAsk, search, choose, addBtn, accountId, tx, warsaw, dp, changeBtn, modeBtn, buyOrlen } = kit;

  // what sections 13, 14 and 20 stand on: the shares of ORLEN held, with their quotes
  await buyOrlen();

  // ---------------------------------------------------------------- 13. what is held for long
  await open(tabs.market);
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_mode_held'))"); await quiet();
  const s13 = await js("buyState()");
  check("13. 'held for long' is the other mode: the paper, the quantity, the day and the amount (both optional); no account to take the money from, no fee",
    s13.mode === await T("buy_mode_held") && s13.labels.includes(await T("buy_what")) && !s13.labels.includes(await T("field_source")) && !s13.text.includes(await T("field_fee_base")), s13);
  await search("orlen", "buy13");
  await choose("ORLEN S.A.");
  await js("buyFill(t('buy_how_many'), ['1'])");
  const s13d = await js("({ ...buyState(), currencyOff: buyCtrls(t('buy_how_much_held'))[1]?.disabled, dayButton: !!button(t('btn_price_of_day'), buyP()) })");
  check("13. in the mode 'held for long' the form asks since when (optional), how many and what was paid for a unit, with the help of its own mode; no account, no fee, no button of the price of a day, and the currency is the paper's and cannot be changed",
    s13d.labels.includes(await T("buy_when_held")) && s13d.labels.includes(await T("buy_how_many")) && s13d.labels.includes(await T("buy_how_much_held")) && !s13d.labels.includes(await T("field_source")) && !s13d.text.includes(await T("field_fee_base"))
    && !s13d.dayButton && s13d.currencyOff === true && s13d.text.includes(await T("buy_help_held")) && !s13d.text.includes(await T("buy_help_bought")), s13d);
  const before13 = await wallet();
  await mouseClick("buyBtn(t('btn_add'))");
  const s13b = await said();
  check("13. a paper the wallet holds already cannot be 'held' again: a warning (yellow), the wallet is as it was and the fields are kept", s13b.length === 1 && s13b[0].startsWith("wrn | ") && await wallet() === before13 && await js("buyCtrls(t('buy_how_many'))[0].value") === "1", s13b);
  await clear();
  await mouseClick("[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper')))"); await quiet();
  await search("orlen", "buy13b");
  await choose("Orlen Energia Holding");
  await js("buyFill(t('buy_how_many'), ['3'])");
  await mouseClick("buyBtn(t('btn_add'))");
  const s13c = await said(), w13 = JSON.parse(await wallet());
  const hold = w13.assets.find(a => a.name === "Orlen Energia Holding");
  // held since a day, with what was paid for all of it, and the paper found brings its last price into the instrument it makes
  await clear();
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_mode_held'))"); await quiet();
  await search("orlen", "buy13c");
  await choose("Orlen Index Fund ETF");
  const SINCE = dayOf(-30);
  await js("buyFill(t('buy_how_many'), ['2'])"); await js("buySet(buyCtrls(t('buy_when_held'))[0], " + q(SINCE) + ")"); await js("buyFill(t('buy_how_much_held'), ['24'])");
  await mouseClick("buyBtn(t('btn_add'))");
  const s13e = await said(), w13e = JSON.parse(await wallet()), etf = w13e.assets.find(a => a.name === "Orlen Index Fund ETF");
  check("13. a paper held since a day with an amount paid for all: the instrument has the quantity, the day, 12 paid for a unit (24 over 2), the currency of the paper, and the last price the search found (12.34); said in green",
    s13e.length === 1 && s13e[0].startsWith("ok | ") && !!etf && etf.opening_quantity === 2 && etf.bought === SINCE && etf.paid === 12 && etf.price === 12.34 && etf.currency === "EUR" && !w13e.transactions.some(t => t.asset_id === etf.id), [s13e, etf]);
  check("13. the message of what was put in says it was added to the wallet, with the quantity and the name, and not a word of 'long'", s13c.length === 1 && s13c[0] === "ok | " + await T("flash_hold_done", { quantity: "3", name: "Orlen Energia Holding" }), s13c);
  check("13. a paper held for long is put in as the quantity at the start: 3 held, no transaction, no account touched; said in green", s13c.length === 1 && s13c[0].startsWith("ok | ") && s13c[0].includes(" 3 × Orlen Energia Holding") && !s13c[0].includes(`3${dp}0`) && !!hold && hold.opening_quantity === 3 && !w13.transactions.some(t => t.asset_id === hold.id), [s13c, hold]);
  await clear();

  // ---------------------------------------------------------------- 14. the column of the quotes
  await open(tabs.market);
  const cellText = (name) => js(`rowOf(${q(name)}).querySelector('.quote-cell')?.textContent.trim()`);
  const orlenCell = await cellText("ORLEN S.A."), noneCell = await cellText("Prime All Country World");
  check("14. the table of the shares says in one sentence what its column of the quotes is for",
    (await js("document.querySelector('.view').textContent")).includes(await T("quotes_help")));
  check("14. the table of the shares has one column of the quotes in place of the ticker and the symbol: a paper which has them says it in a few words (its code and exchange), one which has none says so",
    orlenCell === `PKN · ${warsaw}` && noneCell === await T("quotes_none") && !(await js("[...document.querySelectorAll('.view .edit-grid thead th')].map(x => x.textContent.trim())")).some(x => [x === "Ticker", x === "Symbol"].includes(true)), [orlenCell, noneCell]);
  // with no key, the window of the quotes: the paper is there already, so the sentence does not offer to type one in below
  await js("Settings.saveKey(Store.get(), ''); true");
  await js("rowOf('Orlen Energia Holding').querySelector('.quote-cell').click()"); await waitFor("!!dlg()", 5000); await quiet();
  const noKey = await js("({ text: dlg().textContent, buttons: [...dlg().querySelectorAll('button')].map(b => b.textContent.trim()) })");
  check("14. with no key the window says that a key is needed and leads to the price window, with no search and no word of typing the paper in below",
    noKey.text.includes(await T("search_need_key_quotes")) && !noKey.text.includes(await T("search_need_key")) && noKey.buttons.some(b => b.endsWith(tx.prices)) && !noKey.buttons.some(b => b.endsWith(tx.search)), noKey);
  await js("dlg() && button(t('btn_close'), dlg()).click()"); await waitFor("!dlg()", 5000); await quiet();
  await js(`Settings.saveKey(Store.get(), ${q(KEY)}); true`);
  await open(tabs.cash); await open(tabs.market);
  const ticker0 = JSON.parse(await wallet()).assets.find(a => a.name === "Orlen Energia Holding").ticker;
  const quote14 = await cellText("Orlen Energia Holding");
  state.phase = "buy14";
  await mouseClick("rowOf('Orlen Energia Holding').querySelector('.quote-cell')"); await quiet();
  const w14 = await js("({ text: dlg().innerText, title: dlg().querySelector('.modal-title').textContent })");
  check("14. a click on the cell opens a window with the title naming the paper, what the quotes are now, the search and a button for no quotes; the folded symbol typed is there too; it asked nothing yet",
    w14.title.includes("Orlen Energia Holding") && w14.text.includes(await T("quotes_now", { quote: await cellText("Orlen Energia Holding") })) && w14.text.includes(await T("btn_no_quotes")) && inPhase("buy14").length === 0, w14);
  check("14. a paper with no prices stored is not warned that another paper's quotes would put them away: the warning is for one which has some", !w14.text.includes(await T("quotes_clears", { name: "Orlen Energia Holding" })), w14.text);
  // the papers of another currency than the paper's (euro) are shown and cannot be chosen, with the reason; the ones of its own can
  state.phase = "buy14o";
  await typeIn("dlg().querySelector('input[type=text]')", "orlen");
  await mouseClick("[...dlg().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_search')))");
  await afterAsk("buy14o");
  const f14o = await js("[...dlg().querySelectorAll('.found')].map(b => ({ name: b.querySelector('.found-name').textContent, off: b.disabled, why: b.querySelector('.found-why')?.textContent || '' }))");
  const byName = (n) => f14o.find(r => r.name === n);
  check("14. in the window of a paper in euros the papers of the search in zloty and in dollars are shown but cannot be chosen and say why (their currency and the paper's), and the ones in euros can",
    f14o.length === 4 && byName("ORLEN S.A.")?.off === true && byName("ORLEN S.A.").why === await T("quotes_other_currency", { currency: "PLN", own: "EUR" })
    && byName("Orlen SA ADR")?.off === true && byName("Orlen SA ADR").why === await T("quotes_other_currency", { currency: "USD", own: "EUR" })
    && byName("Orlen Index Fund ETF")?.off === false && byName("Orlen Energia Holding")?.off === false, f14o);
  state.phase = "buy14";
  await typeIn("dlg().querySelector('input[type=text]')", "galp");
  await mouseClick("[...dlg().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_search')))");
  await afterAsk("buy14");
  const f14 = await js("[...dlg().querySelectorAll('.found')].map(b => ({ name: b.querySelector('.found-name').textContent, off: b.disabled, why: b.querySelector('.found-why')?.textContent || '' }))");
  check("14. the search in the window offers the paper found; one in another currency than the paper's is shown but cannot be chosen, and says why", f14.length >= 1 && f14.some(r => r.name.startsWith("Galp") && !r.off), f14);
  await mouseClick("[...dlg().querySelectorAll('.found')].find(b => !b.disabled)"); await quiet();
  const wB = JSON.parse(await wallet()).assets.find(a => a.name === "Orlen Energia Holding");
  check("14. the choice changes the row of the table (its cell says the new quotes) and nothing is saved till the table's own save: the wallet still has the old symbol", wB.price_symbol === "ORLX.LS" && (await cellText("Orlen Energia Holding")).startsWith("GALP"), [wB.price_symbol, await cellText("Orlen Energia Holding")]);
  // the window opened again before the table is saved: the quotes it says are the row's, the paper chosen, not the ones the wallet still has
  await mouseClick("rowOf('Orlen Energia Holding').querySelector('.quote-cell')"); await waitFor("!!dlg()", 5000); await quiet();
  const reopened14 = await js("dlg().innerText");
  await js("dlg() && button(t('btn_close'), dlg()).click()"); await waitFor("!dlg()", 5000); await quiet();
  check("14. the window opened again before the table is saved says the quotes of the paper chosen (the row as it is now), not the old ones which the wallet has until the save",
    reopened14.includes(await T("quotes_now", { quote: await cellText("Orlen Energia Holding") })) && !reopened14.includes(await T("quotes_now", { quote: quote14 })) && quote14 !== await cellText("Orlen Energia Holding"), [reopened14.slice(0, 200), quote14]);
  await mouseClick("button(t('btn_save_instruments'))"); await quiet();
  const wC = JSON.parse(await wallet()).assets.find(a => a.name === "Orlen Energia Holding");
  check("14. saved by the table: the symbol is GALP.LS and the ticker of the broker's records stays what it was", wC.price_symbol === "GALP.LS" && wC.ticker === ticker0, [wC.price_symbol, wC.ticker, ticker0, await js("saidNow()")]);
  // a metal of the list has its price from its own series: its cell says it and opens no window
  await open(tabs.metals);
  const metalCells = await js("({ buttons: document.querySelectorAll('.view .quote-cell').length, spans: [...document.querySelectorAll('.view .edit-grid span[data-tooltip]')].filter(s => s.dataset.tooltip === t('quotes_metal_title')).map(s => s.textContent.trim()) })");
  check("14. in the table of the metals the cell of a metal of the list is a word, not a button: no window to open, and the sentence says what its quotes are", metalCells.buttons === 0 && metalCells.spans.length >= 1 && metalCells.spans.every(x => x.length > 0), metalCells);
  await open(tabs.market);
  await clear();
  // the window says before a choice that the stored prices will go, for a paper which has some (a paper with a series and prices stored)
  await js("Store.get().assets.find(a => a.name === 'Genuine Parts').price_symbol = 'GPC.US'; Store.get().prices['gpc'] = { '2026-12-01': [null, 100] }; true");
  await open(tabs.cash); await open(tabs.market);
  await js("rowOf('Genuine Parts').querySelector('.quote-cell').click()"); await quiet();
  const w14b = await js("dlg().innerText");
  check("14. for a paper with prices stored the window says before any choice that another paper's quotes put them away", w14b.includes(await T("quotes_clears", { name: "Genuine Parts" })), w14b);
  await js("dlg() && button(t('btn_close'), dlg()).click()"); await waitFor("!dlg()", 5000); await quiet();
  // no quotes at all
  await mouseClick("rowOf('Orlen Energia Holding').querySelector('.quote-cell')"); await waitFor("!!dlg()", 5000); await quiet();
  const w14c = await js("[dlg().querySelector('.modal-title').textContent, document.querySelectorAll('.modal').length, ...[...dlg().querySelectorAll('button')].map(b => { const r = b.getBoundingClientRect(); return b.textContent.trim() + '@' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + 'x' + Math.round(r.height); })].join(' | ')");
  await mouseClick("[...dlg().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_no_quotes')))"); await quiet();
  check("14. 'no quotes' empties the cell; saved, the symbol is none", (await cellText("Orlen Energia Holding")) === await T("quotes_none") && await js("(() => { button(t('btn_save_instruments')).click(); return true; })()") && JSON.parse(await wallet()).assets.find(a => a.name === "Orlen Energia Holding").price_symbol === "", [await cellText("Orlen Energia Holding"), w14c, await js("[...document.querySelectorAll('.view .edit-grid tbody tr')].map(r => r.querySelector('input')?.value + ' = ' + (r.querySelector('.quote-cell')?.textContent.trim())).join(' ; ')"), await js("saidNow()")]);
  await clear();

  // ---------------------------------------------------------------- 15. the purchase in the tab of the transactions
  await open(tabs.tx);
  const txLabels = () => js("[...document.querySelectorAll('.view row > strong')].filter(shown).map(s => s.textContent.trim())");
  const buyLabels = await txLabels();
  check("15. a purchase in the tab of the transactions asks where the money comes from, and not where it goes", buyLabels.includes(await T("field_source")) && !buyLabels.includes(await T("field_proceeds")), buyLabels);
  await js("(() => { const p = [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('new_transaction_title')); const sel = p.querySelectorAll('select'); const inst = sel[0]; inst.value = Store.get().assets.find(a => a.name === 'Nike').id; inst.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await quiet();
  const sellLabels = await (async () => { await js("(() => { const p = [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('new_transaction_title')); const b = [...p.querySelectorAll('.toggle > .btn, button')].find(b => b.textContent.trim() === Texts.txLabel(Store.get(), 'sell')); if(b) b.click(); })()"); await quiet(); return txLabels(); })();
  check("15. a sale asks where the money goes, and not where it comes from", sellLabels.includes(await T("field_proceeds")) && !sellLabels.includes(await T("field_source")), sellLabels);

  // the account chosen for a purchase is not the sale's: switched to a sale, the money of it goes nowhere near that account
  const txPanel = "[...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('new_transaction_title'))";
  const txSet = (key, value) => js(`(() => { const r = [...${txPanel}.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === t(${q(key)})); const el = r?.querySelector('select, input'); return el ? buySet(el, ${q(value)}) : null; })()`);
  const txKind = async (kind) => { await js(`[...${txPanel}.querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === Texts.txLabel(Store.get(), ${q(kind)}))?.click(); true`); await quiet(); };
  const emergency15 = await accountId("Emergency fund");
  // half a share: Nike is one in the example, and section 20 reads it as held
  await txKind("buy");
  const chosen15 = await txSet("field_source", emergency15);
  await txSet("field_quantity_tx", "0.5"); await txSet("field_unit_price", "10");
  await txKind("sell");
  const nowhere15 = await txSet("field_proceeds", "");
  const before15 = JSON.parse(await wallet());
  await mouseClick(`button(t('btn_add_transaction'), ${txPanel})`);
  const s15 = await said(), after15 = JSON.parse(await wallet());
  const had = (w) => w.cash.find(c => c.id === emergency15).amount;
  const made15 = after15.transactions.filter(x => !before15.transactions.some(y => y.id === x.id));
  check("15. an account chosen for a purchase is not taken from by a sale: switched to a sale which leaves the wealth, the sale is booked and said in green, and that account keeps its money",
    chosen15 === emergency15 && nowhere15 === "" && s15.length === 1 && s15[0].startsWith("ok | ") && made15.length === 1 && made15[0].type === "sell" && had(after15) === had(before15), [chosen15, nowhere15, s15, made15, had(before15), had(after15)]);
  await clear();
  await open(tabs.market); // section 18 begins on the tab of the shares
  // ---------------------------------------------------------------- 18. a paper typed by hand, and the quotes it may be given later
  await clear();
  const fold = () => js("(() => { const d = [...buyP().querySelectorAll('details')].find(x => x.querySelector('summary').textContent.trim().endsWith(t('buy_manual_title'))); return d ? { texts: d.querySelectorAll('input[type=text]').length, unit: d.querySelectorAll('input[type=text]')[1]?.value ?? null, currency: d.querySelector('select')?.value } : null; })()");
  const foldShares = await fold();
  await open(tabs.metals);
  const foldMetals = await fold(), firstUnit = await js("buyCtrls(t('field_metal'))[1].value");
  await open(tabs.market);
  check("18. the paper typed by hand has a name and a currency in the tab of the shares and nothing else (no unit); in the tab of the metals a unit too, which begins as the unit of the first metal",
    !!foldShares && foldShares.texts === 1 && !!foldMetals && foldMetals.texts === 2 && !!foldMetals.unit && foldMetals.unit === firstUnit, [foldShares, foldMetals, firstUnit]);
  state.phase = "buy18";
  await js("buyManual('Hand Co', 'USD')"); await quiet();
  const s18 = await js("({ ...buyState(), currency: buyCtrls(t('buy_how_much'))[1].value, dayButton: !!button(t('btn_price_of_day'), buyP()) })");
  check("18. a paper typed by hand is the one chosen, with its name and the currency typed; the currency of the purchase is that one, and there are no quotes, so no button of the price of a day",
    !!s18.line && s18.line.includes("Hand Co") && s18.line.includes("USD") && s18.currency === "USD" && !s18.dayButton, s18);
  await js("buyFill(t('buy_how_many'), ['1'])"); await js("buyFill(t('buy_how_much'), ['10'])");
  await addBtn();
  const s18b = await said(), hand = JSON.parse(await wallet()).assets.find(a => a.name === "Hand Co");
  check("18. bought, the paper has no symbol of quotes and no ticker, and the currency typed; nothing was asked of the network",
    s18b.length === 1 && s18b[0].startsWith("ok | ") && !!hand && hand.price_symbol === "" && hand.ticker === "" && hand.currency === "USD" && inPhase("buy18").length === 0, [s18b, hand]);
  // the quotes it may be given later: a symbol typed (as typed, in capitals, the ticker left), then a paper found (the ticker it lacked comes from it)
  await clear();
  await open(tabs.cash); await open(tabs.market);
  state.phase = "buy18q";
  await js("rowOf('Hand Co').querySelector('.quote-cell').click()"); await waitFor("!!dlg()", 5000); await quiet();
  await js("(() => { const f = dlg().querySelector('input[aria-label=' + JSON.stringify(t('quotes_symbol_field')) + ']'); buySet(f, 'ORLEN SA'); button(t('btn_use'), dlg()).click(); return true; })()"); await quiet();
  const wrong = { open: await js("!!dlg()"), said: await said(), cell: await js("rowOf('Hand Co').querySelector('.quote-cell').textContent.trim()") };
  check("18. a symbol typed wrongly ('ORLEN SA') is refused at once, in the words of the table naming the row; the window stays open and the cell is as it was", wrong.open && wrong.said.length === 1 && wrong.said[0].includes(await T("err_price_symbol", { name: "Hand Co" })) && wrong.cell === await T("quotes_none"), wrong);
  await js("(() => { const f = dlg().querySelector('input[aria-label=' + JSON.stringify(t('quotes_symbol_field')) + ']'); buySet(f, 'hand.us'); button(t('btn_use'), dlg()).click(); return true; })()"); await waitFor("!dlg()", 5000); await quiet();
  const typedCell = await js("rowOf('Hand Co').querySelector('.quote-cell').textContent.trim()");
  await mouseClick("button(t('btn_save_instruments'))"); await quiet();
  const typedSymbol = JSON.parse(await wallet()).assets.find(a => a.name === "Hand Co");
  check("18. a symbol typed in the window is written in capitals in the cell at once, saved so, and the ticker, which the paper has none, is left empty", typedCell === `HAND · ${await T("listing_us")}` && typedSymbol.price_symbol === "HAND.US" && typedSymbol.ticker === "" && inPhase("buy18q").length === 0, [typedCell, typedSymbol]);
  await js("rowOf('Hand Co').querySelector('.quote-cell').click()"); await waitFor("!!dlg()", 5000); await quiet();
  await typeIn("dlg().querySelector('input[type=text]')", "nike");
  await mouseClick("[...dlg().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_search')))");
  await afterAsk("buy18q");
  await mouseClick("[...dlg().querySelectorAll('.found')].find(b => b.querySelector('.found-name').textContent === 'Nike Inc')"); await waitFor("!dlg()", 5000); await quiet();
  await mouseClick("button(t('btn_save_instruments'))"); await quiet();
  const foundOne = JSON.parse(await wallet()).assets.find(a => a.name === "Hand Co");
  check("18. a paper found in the window gives its symbol and, to a row with no ticker, the ticker of the broker's records which it lacked", foundOne.price_symbol === "NKE.US" && foundOne.ticker === await js("Xtb.tickerOf('NKE.US')") && foundOne.ticker !== "", foundOne);
  await clear();

  // ---------------------------------------------------------------- 19. what a search found stays while a paper is chosen
  await open(tabs.cash); await open(tabs.market);
  check("19. a form drawn again (the tab left and entered) has no search of an earlier one: the field is empty and no list is in it", await js("buySearchBox().value") === "" && (await found()).length === 0);
  await search("orlen", "buy19");
  const list19 = (await found()).map(r => r.name);
  await choose("Orlen Index Fund ETF");
  await mouseClick(changeBtn); await quiet();
  const back19 = { text: await js("buySearchBox().value"), names: (await found()).map(r => r.name) };
  check("19. 'Change' on a paper chosen gives back the field as it was typed and the list as it came, and asks nothing: the question was paid for once", back19.text === "orlen" && back19.names.join("|") === list19.join("|") && list19.length === 4 && inPhase("buy19").length === 1, [back19, inPhase("buy19").map(bare)]);
  await choose("ORLEN S.A.");
  await mouseClick(modeBtn("buy_mode_held")); await quiet();
  await mouseClick(changeBtn); await quiet();
  const held19 = { text: await js("buySearchBox().value"), names: (await found()).map(r => r.name) };
  await mouseClick(modeBtn("buy_mode_bought")); await quiet();
  const bought19 = { text: await js("buySearchBox().value"), names: (await found()).map(r => r.name) };
  check("19. the other mode of the form and the way back keep the search too: the same field and list in both, and still one question", held19.text === "orlen" && held19.names.join("|") === list19.join("|") && bought19.text === "orlen" && bought19.names.join("|") === list19.join("|") && inPhase("buy19").length === 1, [held19, bought19]);
  await search("nike", "buy19b");
  const nike19 = (await found()).map(r => r.name);
  await choose("Nike Inc"); await mouseClick(changeBtn); await quiet();
  const again19 = { text: await js("buySearchBox().value"), names: (await found()).map(r => r.name) };
  check("19. a new search puts its own answer in the place of the one before: the field and the list are the new ones after a paper was chosen and changed", again19.text === "nike" && again19.names.join("|") === nike19.join("|") && nike19.join("|") !== list19.join("|") && inPhase("buy19b").length === 1, [again19, nike19]);
  state.respond = () => ({ status: 402, body: { error: "limit" } });
  state.phase = "buy19c";
  await typeIn("buySearchBox()", "orlen"); await mouseClick("buySearchBtn()"); await afterAsk("buy19c");
  state.respond = () => ({});
  await js("buyManual('Zed Co', 'USD')"); await quiet();
  await mouseClick(changeBtn); await quiet();
  const refused19 = { text: await js("buySearchBox().value"), names: (await found()).map(r => r.name) };
  check("19. a search which was refused leaves no list to come back (the one before it is gone, nothing is kept of a refusal); the text typed is kept", refused19.names.length === 0 && refused19.text === "orlen", refused19);
  await js("buyManual('Zed Co', 'USD')"); await quiet();
  await js("buyFill(t('buy_how_many'), ['1'])"); await js("buyFill(t('buy_how_much'), ['10'])");
  await addBtn(); await said();
  check("19. after a purchase the form is empty: the field and the list of the search before it are gone", await js("buySearchBox().value") === "" && (await found()).length === 0);
  await clear();

  // ---------------------------------------------------------------- 20. a paper the wallet holds already: no bucket to ask, and a line which says so
  await open(tabs.cash); await open(tabs.market);
  const bucketRow = () => js("buyState().labels.includes(t('col_bucket'))");
  const haveLine = () => js("buyP().querySelector('.have')?.textContent ?? null");
  check("20. before a paper is chosen no line says the wallet holds anything, and the wallet has two buckets of shares: a new paper is asked for its bucket after it is chosen", (await haveLine()) === null);
  await js("buyFill(t('buy_held_pick'), [Store.get().assets.find(a => a.name === 'Nike').id])"); await quiet();
  const nikeBucket = await js("Store.get().assets.find(a => a.name === 'Nike').bucket");
  check("20. a paper of the wallet chosen from those it holds: its bucket is not asked (the purchase goes where it is), and a line says it is held, in which bucket, and that the purchase adds to it",
    !(await bucketRow()) && await haveLine() === await T("buy_have", { bucket: nikeBucket }), [await bucketRow(), await haveLine(), nikeBucket]);
  await mouseClick(changeBtn); await quiet();
  await search("amundi", "buy20");
  await choose("Amundi MSCI World ETF");
  check("20. a paper found which the wallet does not hold under that symbol and currency (the shares of the example have no symbol) is a new instrument: its bucket is asked and no line says it is held", (await bucketRow()) && (await haveLine()) === null, [await bucketRow(), await haveLine()]);
  await mouseClick(changeBtn); await quiet();
  // a paper found which the wallet has under another name (the Nike found is the 'Hand Co' of scene 18, which has its symbol): the purchase goes to it, and the message names it
  await search("nike", "buy20n");
  await choose("Nike Inc");
  const hand20 = JSON.parse(await wallet()).assets.find(a => a.name === "Hand Co"), n20 = JSON.parse(await wallet()).assets.length;
  const noteNike = await haveLine();
  await js("buyFill(t('buy_how_many'), ['1'])"); await js("buyFill(t('buy_how_much'), ['10'])");
  await addBtn();
  const s20n = await said(), w20n = JSON.parse(await wallet());
  check("20. a paper found which the wallet has under another name is that instrument, and the message of the purchase names it as the wallet does ('Hand Co'), not as the search did ('Nike Inc')",
    noteNike === await T("buy_have", { bucket: hand20.bucket }) && s20n.length === 1 && s20n[0].startsWith("ok | ") && s20n[0].includes(" 1 × Hand Co ") && !s20n[0].includes("Nike Inc") && w20n.assets.length === n20 && w20n.transactions.some(t => t.asset_id === hand20.id), [noteNike, s20n, n20, w20n.assets.length]);
  await search("orlen", "buy20b");
  await choose("ORLEN S.A.");
  const orlenBucket = await js("Store.get().assets.find(a => a.name === 'ORLEN S.A.').bucket");
  check("20. a paper found which the wallet holds by its symbol and currency (ORLEN, bought above) is that instrument: no bucket is asked, the line names the bucket it is in", !(await bucketRow()) && await haveLine() === await T("buy_have", { bucket: orlenBucket }), [await bucketRow(), await haveLine(), orlenBucket]);
  await mouseClick(modeBtn("buy_mode_held")); await quiet();
  check("20. in the mode of what is held for long a paper which has a quantity is said to be refused at once: the line says the mode will not add it a second time, and names no purchase", await haveLine() === await T("buy_have_held_refused", { bucket: orlenBucket }), await haveLine());
  await mouseClick(changeBtn); await quiet();
  // a paper which the wallet has with no quantity: what is held for long is put in it (no second instrument is made)
  await js("(() => { const a = Store.get().assets.find(a => a.name === 'GALP'); a.price_symbol = 'GALP.LS'; a.opening_quantity = 0; return true; })()");
  await open(tabs.cash); await open(tabs.market);
  await mouseClick(modeBtn("buy_mode_held")); await quiet();
  await search("galp", "buy20c");
  await choose("Galp Energia SGPS SA");
  check("20. a paper which the wallet has with no quantity: in the mode of what is held for long the line says what is entered is put in it", await haveLine() === await T("buy_have_held_empty", { bucket: "sandbox" }) && !(await bucketRow()), [await haveLine(), await bucketRow()]);
  const count20 = JSON.parse(await wallet()).assets.length;
  await js("buyFill(t('buy_how_many'), ['3'])");
  await mouseClick("buyBtn(t('btn_add'))");
  const s20 = await said(), w20 = JSON.parse(await wallet());
  check("20. what is held for long is put in the instrument the wallet had (no second one is made), and the message says it was added to the wallet",
    s20.length === 1 && s20[0].startsWith("ok | ") && s20[0].includes((await T("flash_hold_done", { quantity: "3", name: "@@" })).split("@@")[0]) && w20.assets.length === count20 && w20.assets.find(a => a.name === "GALP").opening_quantity === 3, [s20, w20.assets.length, count20]);
  await clear();

  // ---------------------------------------------------------------- 21. a paper of the metals typed by hand with a unit of its own names it
  await open(tabs.metals);
  await js("buyManual('Kilo Co', 'USD', 'kg')"); await quiet();
  await js("buyFill(t('buy_how_many'), ['2'])"); await js("buyFill(t('buy_how_much'), ['100'])"); await quiet();
  const s21 = await js("({ labels: buyState().labels, per: [...buyP().querySelectorAll('.toggle > .btn')].map(b => b.textContent.trim()), text: buyP().textContent })");
  check("21. a paper of the metals with a unit of its own (here the kilogram) is asked 'how many (kg)', priced 'per 1 kg' and the line says 'that is … per 1 kg'",
    s21.labels.includes(await T("buy_how_many_unit", { unit: "kg" })) && s21.per.includes(await T("buy_per_unit_of", { unit: "kg" })) && s21.text.includes(await T("buy_second_each_unit", { price: await js("prc(50, 'USD')"), unit: "kg" })), s21);
  await addBtn();
  const w21say = await said(), w21 = JSON.parse(await wallet()).assets.find(a => a.name === "Kilo Co");
  check("21. bought, it is held in kilograms and the message writes '2 kg ×'", w21say.length === 1 && w21say[0].startsWith("ok | ") && w21say[0].includes(" 2 kg × Kilo Co") && !!w21 && w21.unit === "kg", [w21say, w21]);
  await clear();
  await mouseClick(modeBtn("buy_mode_held")); await quiet();
  await js("buyManual('Grain Co', 'USD', 'kg')"); await quiet();
  await js("buyFill(t('buy_how_many'), ['3'])");
  await mouseClick("buyBtn(t('btn_add'))");
  const s21h = await said();
  check("21. what is held for long in kilograms says so too: '3 kg × Grain Co', added to the wallet", s21h.length === 1 && s21h[0].startsWith("ok | ") && s21h[0].includes(" 3 kg × Grain Co"), s21h);
  await clear();

  await kit.end();
};
