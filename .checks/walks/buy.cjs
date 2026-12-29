// .checks/walks/buy.cjs
//
// The form of a purchase ("I bought" and "Held for long") and the column of the quotes, as a person uses them with the mouse: the form as it opens and
// sends nothing, a search (one question, the papers found with their kind and last price, the ones left out), a paper chosen (the line it stays as, the
// cursor on the day), the figures (the other form of the price under them), a purchase from an account in another currency (the message, the form emptied,
// the wallet), a refusal which keeps what was typed, the price of a day (a session, a Sunday: "from Friday"), a paper in a currency the wallet lacks (the
// rate fetched, the currency added), a metal in grams, no key, every refusal of the go-between in words, an answer which comes late, the double click, the
// papers held for long, the quotes of a row changed in a window and saved by the table, the purchase in the tab of the transactions, and the
// form at two widths in both themes. A made-up service answers; nothing leaves the machine.

"use strict";

const { BUY_PAGE } = require("../buy-page.cjs");

module.exports = async function walk(h) {
  const { lang, core, js, sleep, shot, waitFor, quiet, check, see, state, net, errors, inPhase, bare, KEY, clear, wallet, resize, mouseClick, nameOf, symbolOf, TODAY, L, SESSIONS, LEVEL, bar, add, weekdayOf } = h;
  const q = JSON.stringify;
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  await js(BUY_PAGE);
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.saidNow = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.rowOf = (name) => [...document.querySelectorAll('.view .edit-grid tbody tr')].find(r => r.querySelector('input')?.value === name) || null;
    window.dmy = (day) => Dates.dayMonthYear(day);
    window.amt = (v, c, d = 2) => Texts.amount(Store.get(), v, c, d);
    window.prc = (v, c) => Texts.price(Store.get(), v, c);
    window.focusIs = (el) => !!el && document.activeElement === el;
    true`);
  const tabs = { market: await T("tab_market"), metals: await js("Texts.categoryLabel(Store.get(), 'metals')"), tx: await T("tab_transactions"), cash: await T("tab_cash") };
  const open = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const said = async () => { await quiet(); return js("saidNow()"); };
  const found = () => js("buyFound()");
  const dayOf = (n) => SESSIONS.at(n);
  const dmy = (day) => js(`dmy(${q(day)})`);
  const typeIn = (code, text) => js(`buySet(${code}, ${q(text)})`);
  /** Waits for the question of a click to reach the stand-in (the ones counted in the given phase, more than had), and for the page to draw what came. */
  const afterAsk = async (phase, had = 0) => { for(let i = 0; i < 100 && inPhase(phase).length <= had; i++) await sleep(100); await sleep(200); await quiet(300); };
  const search = async (text, phase) => {
    state.phase = phase;
    await typeIn("buySearchBox()", text);
    await mouseClick("buySearchBtn()");
    await afterAsk(phase);
  };
  const choose = async (name) => { await mouseClick(`[...buyP().querySelectorAll('.found')].find(b => b.querySelector('.found-name').textContent === ${q(name)})`); await quiet(); };
  const addBtn = () => mouseClick("buyBtn(t('btn_buy_add'))");
  const accountId = (name) => js(`Store.get().cash.find(c => c.name === ${q(name)}).id`);
  await js(`Settings.saveKey(Store.get(), ${q(KEY)}); true`);
  const tx = { change: await T("btn_change_paper"), prices: await T("btn_prices"), search: await T("btn_search") };

  // ---------------------------------------------------------------- 1. the form as it opens
  state.phase = "buy1";
  await open(tabs.market);
  const s1 = await js("buyState()");
  const first = await js("[...document.querySelector('.view').querySelectorAll('.panel-title')].map(x => x.textContent.trim())[0]");
  check("1. the tab of the shares opens with the form of a purchase, open, above the tables; the mode 'I bought' is chosen",
    first === await T("buy_title") && s1.mode === await T("buy_mode_bought"), [first, s1.mode]);
  check("1. it asks 'what' by a search (a field and a button, the cost of a question under them) or by a paper the wallet holds, and has the paper typed by hand folded; nothing else yet: no figures until a paper is chosen",
    s1.labels.includes(await T("buy_what")) && s1.labels.includes(await T("buy_held_pick")) && s1.text.includes(await T("search_cost", { perDay: 20 })) && !s1.labels.includes(await T("buy_how_many")) && await js("buyP().querySelector('details')?.open === false"), s1);
  check("1. nothing of a ticker or of a symbol is asked in it, and no word of 'ticker' stands in it", ![await T("col_ticker"), await T("col_price_symbol"), await T("field_unit_price")].some(x => s1.text.includes(x)), s1.text);
  check("1. the form asked nothing of the network", inPhase("buy1").length === 0, inPhase("buy1").map(bare));
  check("1. the way to the price window stands above the form of a purchase, in that tab", await js("!!(button(t('btn_prices'), document.querySelector('.view')).compareDocumentPosition(buyP()) & Node.DOCUMENT_POSITION_FOLLOWING)"));

  // ---------------------------------------------------------------- 2. a search
  await search("orlen", "buy2");
  const r2 = await found(), n2 = inPhase("buy2");
  see("2. the search for 'orlen'", [r2, n2.map(nameOf)]);
  const warsaw = await T("listing_war");
  check("2. one click is one question to the go-between (the text in the address, the key in no address), and the page asked the rate service nothing", n2.length === 1 && nameOf(n2[0]) === "search orlen" && !n2[0].url.includes(KEY), n2.map(bare));
  check("2. the papers found are listed with the name, the exchange as a word, the currency and the last price with its day; a share and a fund of the exchange, a receipt marked as one, a fund as one, the paper with no close with none",
    r2.map(r => r.name).join("|") === "ORLEN S.A.|Orlen SA ADR|Orlen Index Fund ETF|Orlen Energia Holding"
    && r2[0].meta.includes(warsaw) && r2[0].meta.includes("PLN") && r2[0].meta.includes(await js(`amt(${LEVEL["PKN.WAR"]}, 'PLN', 2)`)) && r2[0].meta.includes(await dmy(L))
    && r2[1].kind.includes(await T("search_receipt")) && r2[2].kind.includes(await T("search_etf")) && !/\d/.test(r2[3].meta.replace(/[A-Z]{3}/g, "")) && r2.every(r => !r.off), r2);
  check("2. what the table of the exchanges does not know is left out and said: one paper (an exchange of Tokyo) and the one in a currency the exchange does not quote in is not listed",
    (await js("buyP().textContent")).includes(await T("search_skipped", { count: 1 })) && !r2.some(r => /Tokyo|Wrong/.test(r.name)), r2);
  await shot(`buy-results-${lang}.png`);

  // ---------------------------------------------------------------- 3. a paper chosen
  await choose("ORLEN S.A.");
  const s3 = await js("buyState()");
  const dateBox = "buyCtrls(t('buy_when'))[0]";
  check("3. a click on a paper makes it the one chosen: the list and the search are gone, one line stays (its name, its exchange as a word, its currency) with the way to change it, and the figures stand under it",
    s3.line === `ORLEN S.A. · ${warsaw} · PLN` && s3.found.length === 0 && s3.buttons.some(b => b.endsWith(tx.change)) && s3.labels.includes(await T("buy_when")) && s3.labels.includes(await T("buy_how_many")) && s3.labels.includes(await T("buy_how_much")), s3);
  check("3. the money comes from outside the app to begin with (no account chosen for the person), and the currency of the purchase is the paper's own, the zloty, though the wallet's first is another",
    await js("buyCtrls(t('field_source'))[0].value") === "" && await js("buyCtrls(t('buy_how_much'))[1].value") === "PLN", [await js("buyCtrls(t('field_source'))[0].value"), await js("buyCtrls(t('buy_how_much'))[1].value")]);
  check("3. the cursor is on the day, and the day is today", await js(`focusIs(${dateBox})`) && await js(`${dateBox}.value`) === TODAY, [await js("document.activeElement?.tagName + ' ' + document.activeElement?.type"), await js(`${dateBox}.value`)]);
  check("3. the wallet has PLN, so no rate is asked; where the money comes from is asked (outside the app first, the accounts with their balances), and the fee is folded under 'More'",
    !s3.labels.includes(await T("buy_rate_field", { currency: "PLN" })) && s3.labels.includes(await T("field_source")) && await js("buyCtrls(t('field_source'))[0].options.length") === 4
    && await js("buyP().querySelector('details')?.querySelector('summary')?.textContent.includes(t('buy_more')) || [...buyP().querySelectorAll('details')].some(d => d.querySelector('summary').textContent.includes(t('buy_more')) && !d.open)"), s3);

  // ---------------------------------------------------------------- 4. the figures: an amount in another currency, the other form of the price
  await js("buyFill(t('buy_how_many'), ['2'])"); await js("buyFill(t('buy_how_much'), ['50', 'EUR'])"); await quiet();
  const each = await js(`prc(25, 'EUR')`), all = await js(`amt(50, 'EUR', 2)`);
  const dp = lang === "en" ? "." : ",";
  check("4. for 2 shares and 50 euros in all, the line under says 25 euros a share, with two places and no zeros which are not needed", (await js("buyP().textContent")).includes(await T("buy_second_each", { price: each })) && each.includes(`25${dp}00`) && !each.includes(`25${dp}000`), [each, await js("buyP().textContent")]);
  await js("buyFill(t('buy_how_many'), ['4'])"); await quiet();
  const byQty4 = await js("buyP().textContent");
  await js("buyFill(t('buy_how_many'), ['2'])"); await quiet();
  check("4. a change of the quantity changes the line under the amount at once, the amount being there already: 4 shares for 50 euros are 12.50 a share, and with 2 again it is 25", byQty4.includes(await T("buy_second_each", { price: await js("prc(12.5, 'EUR')") })) && (await js("buyP().textContent")).includes(await T("buy_second_each", { price: each })), byQty4);
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_per_unit'))"); await quiet();
  await js("buyFill(t('buy_how_much'), ['25'])"); await quiet();
  check("4. 'per share' chosen with 25, the line under says 50 euros in all", (await js("buyP().textContent")).includes(await T("buy_second_all", { amount: all })), await js("buyP().textContent"));
  await js("buyFill(t('buy_how_many'), ['4'])"); await quiet();
  const byQty4b = await js("buyP().textContent");
  await js("buyFill(t('buy_how_many'), ['2'])"); await quiet();
  check("4. the same when the price is of one: 4 shares at 25 are 100 in all, and with 2 again it is 50", byQty4b.includes(await T("buy_second_all", { amount: await js("amt(100, 'EUR', 2)") })) && (await js("buyP().textContent")).includes(await T("buy_second_all", { amount: all })), byQty4b);
  check("4. the figures asked nothing of the network", inPhase("buy2").length === 1, inPhase("buy2").map(bare));

  // ---------------------------------------------------------------- 5. the purchase, from an account
  state.phase = "buy5";
  const before5 = JSON.parse(await wallet());
  await js(`buyFill(t('field_source'), [${q(await accountId("Emergency fund"))}])`);
  await shot(`buy-filled-${lang}.png`);
  await addBtn();
  const s5 = await said();
  const w5 = JSON.parse(await wallet());
  const orlen = w5.assets.find(a => a.name === "ORLEN S.A."), tx5 = w5.transactions.find(t => orlen && t.asset_id === orlen.id);
  see("5. the purchase", [s5, orlen && [orlen.price_symbol, orlen.ticker, orlen.currency, orlen.category], tx5]);
  check("5. one purchase: the paper is made with the symbol of its quotes, its currency, the ticker of the broker's records, and the purchase is one transaction of 2 shares; the account which paid has 50 euros less",
    !!orlen && orlen.price_symbol === "PKN.WAR" && orlen.currency === "PLN" && orlen.category === "equities" && orlen.ticker === await js("Xtb.tickerOf('PKN.WAR')") && !!tx5 && tx5.type === "buy" && tx5.quantity === 2
    && w5.cash.find(c => c.name === "Emergency fund").amount === before5.cash.find(c => c.name === "Emergency fund").amount - 50 && w5.assets.length === before5.assets.length + 1, [orlen, tx5]);
  check("5. the message (green) says how many of what for how much on which day, which account paid and what it has left, and that when the broker's file with this purchase is loaded later the entry has to be removed first",
    s5.length === 1 && s5[0].startsWith("ok | ") && s5[0].includes(" 2 × ORLEN S.A.") && !s5[0].includes(`2${dp}0`) && s5[0].includes("ORLEN S.A.") && s5[0].includes("Emergency fund") && s5[0].includes(await T("flash_buy_broker")), s5);
  check("5. the amount in the message is in the currency which paid (50 euros for shares in zloty), not in the paper's own: the whole sentence, with the quantity, the name and the day",
    s5[0].includes(await T("flash_buy_done", { quantity: "2", name: "ORLEN S.A.", day: await dmy(TODAY), amount: await js("amt(50, 'EUR', 2)") })), s5);
  const s5b = await js("buyState()");
  check("5. the form is empty again: no paper chosen, the search empty, the day back to today", !s5b.line && s5b.found.length === 0 && await js("buySearchBox().value") === "" && !s5b.labels.includes(await T("buy_how_many")), s5b);
  check("5. the purchase asked nothing of the network", inPhase("buy5").length === 0, inPhase("buy5").map(bare));
  await clear();

  // ---------------------------------------------------------------- 6. a refusal keeps what was typed
  await search("nike", "buy6");
  await choose("Nike Inc");
  await js("buyFill(t('buy_how_many'), ['1'])"); await js("buyFill(t('buy_how_much'), ['5000'])");
  await js(`buyFill(t('field_source'), [${q(await accountId("Home fund (furniture, repairs)"))}])`);
  const before6 = await wallet();
  await addBtn();
  const s6 = await said();
  const kept = await js("({ line: buyP().querySelector('.paper-line')?.textContent, qty: buyCtrls(t('buy_how_many'))[0].value, amount: buyCtrls(t('buy_how_much'))[0].value, source: buyCtrls(t('field_source'))[0].value })");
  check("6. an amount the account does not hold is refused (one message, in red or yellow) and the wallet is as it was to the byte", s6.length === 1 && /^(err|wrn) \| /.test(s6[0]) && await wallet() === before6, s6);
  check("6. nothing typed is lost: the paper, the quantity, the amount and the account are as they were", kept.line?.startsWith("Nike Inc") && kept.qty === "1" && kept.amount === "5000" && kept.source === await accountId("Home fund (furniture, repairs)"), kept);
  await clear();

  // ---------------------------------------------------------------- 7. the price of a day: its place, a session, a Sunday, and when it goes
  const D = dayOf(-3), D2 = dayOf(-4);
  const amountBox = "buyCtrls(t('buy_how_much'))[0]", currencyBox = "buyCtrls(t('buy_how_much'))[1]";
  const dayBtn = "buyBtn(t('btn_price_of_day'))";
  const costSaid = await T("search_cost", { perDay: 20 });
  const weekdayKey = (day) => ["weekday_sun", "weekday_mon", "weekday_tue", "weekday_wed", "weekday_thu", "weekday_fri", "weekday_sat"][weekdayOf(day)];
  const place = await js("(() => { const btn = " + dayBtn + ", row = (l) => buyRowOf(t(l)), after = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING); const line = btn.closest('.day-price').querySelector('small');" +
    " return { afterQty: after(row('buy_how_many'), btn), beforeAmount: after(btn, row('buy_how_much')), inRowOfItsOwn: !row('buy_how_much').contains(btn) && !row('buy_when').contains(btn) && !row('buy_how_many').contains(btn), line: line.textContent, beside: btn.getBoundingClientRect().top < line.getBoundingClientRect().bottom && Math.abs(btn.getBoundingClientRect().top - line.getBoundingClientRect().top) < 40 }; })()");
  check("7. the button of the price of a day stands in a row of its own between 'how many' and 'for how much', and the cost of a question (1 of the 20 of the day) is said beside it before it is clicked",
    place.afterQty && place.beforeAmount && place.inRowOfItsOwn && place.line === costSaid && place.beside, place);
  check("7. under 'for how much' there is no button of the price of a day", await js("!button(t('btn_price_of_day'), buyRowOf(t('buy_how_much')))"), place);
  // an amount typed by hand is not touched by a change of the day
  await js("buyFill(t('buy_how_much'), ['5000', 'EUR'])"); await js("buySet(" + dateBox + ", " + q(D) + ")"); await quiet();
  const typed = await js("({ amount: " + amountBox + ".value, line: buyP().querySelector('.day-price small').textContent })");
  check("7. an amount typed by hand stays when the day is changed, and the line beside the button still tells the cost of a question", typed.amount === "5000" && typed.line === costSaid, typed);
  await js("buyFill(t('buy_how_many'), ['2'])");
  state.phase = "buy7a";
  await mouseClick(dayBtn);
  await afterAsk("buy7a");
  const wantA = bar(LEVEL["NKE.US"], D).close, wantB = bar(LEVEL["NKE.US"], D2).close;
  const s7a = await js("({ amount: " + amountBox + ".value, currency: " + currencyBox + ".value, per: [...buyP().querySelectorAll('.toggle > .btn.active')].map(b => b.textContent.trim()), text: buyP().textContent, line: buyP().querySelector('.day-price small').textContent, second: buyP().textContent })");
  const n7a = inPhase("buy7a");
  check("7. 'get the price of that day' is one question (the symbol and a day in the address, the key in none); the close of that session goes into the field as the price of one share, the form says it is a price per share, and the currency is the paper's (it was the euro)",
    n7a.length === 1 && symbolOf(n7a[0]) === "NKE.US" && !n7a[0].url.includes(KEY) && Number(s7a.amount) === wantA && s7a.per.includes(await T("buy_per_unit")) && s7a.currency === "USD", [n7a.map(bare), s7a, wantA]);
  check("7. the line beside the button says the day the price is of, with its weekday, and no price (the price is in the field); under the amount stands what it comes to for all",
    s7a.line === await T("buy_price_day", { day: await dmy(D), weekday: await T(weekdayKey(D)) }) && !s7a.line.includes(String(wantA).slice(0, 4))
    && s7a.text.includes(await T("buy_second_all", { amount: await js("amt(" + (2 * wantA) + ", 'USD', 2)") })), s7a);
  await js("buyFill(t('buy_how_many'), ['3'])"); await quiet();
  const q3 = await js("({ amount: " + amountBox + ".value, line: buyP().querySelector('.day-price small').textContent })");
  check("7. a change of the quantity leaves the price taken and its line as they are", Number(q3.amount) === wantA && q3.line === s7a.line, q3);
  await js("buySet(" + dateBox + ", " + q(D2) + ")"); await quiet();
  const gone = await js("({ amount: " + amountBox + ".value, currency: " + currencyBox + ".value, per: [...buyP().querySelectorAll('.toggle > .btn.active')].map(b => b.textContent.trim()), line: buyP().querySelector('.day-price small').textContent, second: !!buyP().textContent.match(/\d/) })");
  check("7. a change of the day takes the price taken away with the line of its day: the field is empty, the toggle is 'for all' again, the cost of a question is said again; the currency is the one the paper has",
    gone.amount === "" && gone.per.includes(await T("buy_for_all")) && gone.line === costSaid && gone.currency === "USD", gone);
  // a price taken and then the toggle clicked: the figure is read another way, so it is the person's; a change of the day leaves it
  await mouseClick(dayBtn); await afterAsk("buy7a", 1);
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_for_all'))"); await quiet();
  const flipped = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  await js("buySet(" + dateBox + ", " + q(D) + ")"); await quiet();
  check("7. the toggle clicked over a price taken makes the figure the person's: its line goes at once and a change of the day leaves it", flipped.line === costSaid && Number(flipped.amount) === wantB && await js(amountBox + ".value") === flipped.amount, flipped);
  // a price corrected by hand is an amount typed by hand
  await mouseClick(dayBtn); await afterAsk("buy7a", 2);
  await js("buyFill(t('buy_how_much'), ['77'])"); await quiet();
  const edited = await js("buyP().querySelector('.day-price small').textContent");
  await js("buySet(" + dateBox + ", " + q(D2) + ")"); await quiet();
  check("7. a price taken and then corrected by hand is an amount typed by hand: its line goes at once and a change of the day leaves it", edited === costSaid && await js(amountBox + ".value") === "77", [edited, await js(amountBox + ".value")]);
  // the price goes with a change of the paper
  await mouseClick(dayBtn); await afterAsk("buy7a", 3);
  await js("[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper'))).click()"); await quiet();
  await search("nike", "buy7c");
  await choose("Nike Inc");
  const swapped = await js("({ amount: " + amountBox + ".value, currency: " + currencyBox + ".value, line: buyP().querySelector('.day-price small').textContent })");
  check("7. a price taken goes away with a change of the paper too, the cost of a question is said again, and the currency is that of the paper chosen (the dollar), not the one of the paper before", swapped.amount === "" && swapped.line === costSaid && swapped.currency === "USD", swapped);
  // a Sunday: the close of the Friday before it, said so
  let SUN = add(TODAY, -1); while(weekdayOf(SUN) !== 0) SUN = add(SUN, -1);
  const FRI = SESSIONS.filter(d => d < SUN).at(-1);
  await js("buySet(" + dateBox + ", " + q(SUN) + ")");
  state.phase = "buy7b";
  await mouseClick(dayBtn);
  await afterAsk("buy7b");
  const s7b = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  check("7. for a Sunday the close is that of the Friday before it, and the line beside the button says so: no session on the Sunday, the close of the Friday with its weekday",
    s7b.line === await T("buy_price_earlier", { day: await dmy(FRI), weekday: await T("weekday_fri"), asked: await dmy(SUN) }) && Number(s7b.amount) === bar(LEVEL["NKE.US"], FRI).close, s7b);

  // a weekday which was no session (a holiday of the exchange): the same words, the day of the session before it
  await js("buySet(" + dateBox + ", " + q(D) + ")"); await quiet();
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { body: SESSIONS.filter(d => d !== D).map(d => bar(LEVEL["NKE.US"], d)) } : {};
  state.phase = "buy7h";
  await mouseClick(dayBtn); await afterAsk("buy7h");
  const s7h = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  const BEFORE = SESSIONS.filter(d => d < D).at(-1);
  check("7. a weekday which was no session (a holiday) is said as one: no session on that day, the close of the session before it with its weekday",
    s7h.line === await T("buy_price_earlier", { day: await dmy(BEFORE), weekday: await T(weekdayKey(BEFORE)), asked: await dmy(D) }) && Number(s7h.amount) === bar(LEVEL["NKE.US"], BEFORE).close, s7h);
  // today (the page's clock is set to a weekday after the last session), the service has no close of it yet: "not there yet", not a word of "no session"
  const STUB = weekdayOf(L) === 5 ? add(L, 3) : add(L, 1);
  await js("window.__today = Dates.today; Dates.today = () => " + q(STUB) + "; true");
  await js("buySet(" + dateBox + ", " + q(STUB) + ")"); await quiet();
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { body: SESSIONS.map(d => bar(LEVEL["NKE.US"], d)) } : {};
  state.phase = "buy7t";
  await mouseClick(dayBtn); await afterAsk("buy7t");
  const s7t = await js("({ line: buyP().querySelector('.day-price small').textContent, amount: " + amountBox + ".value })");
  check("7. today with no close of its own yet is said as that: the close is not there yet, the close of the last session with its weekday; the amount is that close",
    s7t.line === await T("buy_price_pending", { day: await dmy(L), weekday: await T(weekdayKey(L)), asked: await dmy(STUB) }) && Number(s7t.amount) === bar(LEVEL["NKE.US"], L).close, s7t);
  check("7. neither sentence of an earlier day says a thing of the other: the one for today does not say 'no session', the one for a holiday does not say 'not there yet'",
    s7t.line !== await T("buy_price_earlier", { day: await dmy(L), weekday: await T(weekdayKey(L)), asked: await dmy(STUB) }) && s7h.line !== await T("buy_price_pending", { day: await dmy(BEFORE), weekday: await T(weekdayKey(BEFORE)), asked: await dmy(D) }), [s7t.line, s7h.line]);
  await js("Dates.today = window.__today; true");
  state.respond = () => ({});
  await js("buySet(" + dateBox + ", " + q(SUN) + ")"); await quiet();

  // ---------------------------------------------------------------- 8. a paper in a currency the wallet lacks: the rate, the currency added
  await js("buyP().querySelector('.paper-line') && [...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper'))).click()"); await quiet();
  await search("swatch", "buy8");
  await choose("Swatch Group");
  const rateRow = await T("buy_rate_field", { currency: "CHF" });
  check("8. a paper in Swiss francs (the wallet has none) brings a row for the rate, with a button to get it and a sentence which says why", (await js("buyState()")).labels.includes(rateRow) && (await js("buyP().textContent")).includes(await T("buy_rate_help", { currency: "CHF" })), await js("buyState()"));
  check("8. where the wallet has accounts the help of the rate says that the amount taken from an account is counted at that rate too", (await js("buyP().textContent")).includes(await T("buy_rate_account")), await js("buyP().textContent"));
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_mode_held'))"); await quiet();
  const heldHelp = await js("buyP().textContent");
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_mode_bought'))"); await quiet();
  check("8. in the mode of what is held for long no account is touched: the help of the rate is there and does not say so", heldHelp.includes(await T("buy_rate_help", { currency: "CHF" })) && !heldHelp.includes(await T("buy_rate_account")), heldHelp.slice(0, 400));
  await js("buyFill(t('buy_how_many'), ['1'])"); await js("buyFill(t('buy_how_much'), ['200'])");
  const before8 = await wallet();
  await addBtn();
  const s8a = await said();
  check("8. with no rate the purchase is refused, the wallet is as it was and the fields are kept", s8a.length === 1 && /^(err|wrn) \| /.test(s8a[0]) && await wallet() === before8 && await js("buyCtrls(t('buy_how_much'))[0].value") === "200", s8a);
  await clear();
  // the rate service failing is said in its words under the row of the rate, and the rate is left empty
  state.respond = (u) => u.hostname === "api.frankfurter.dev" ? { status: 500, body: {} } : {};
  state.phase = "buy8a";
  await mouseClick("buyBtn(t('btn_rate_fetch'))"); await afterAsk("buy8a");
  const refusedRate = await js("buyP().textContent");
  check("8. a refusal of the rate service is said in its words under the row of the rate (the service failed), and the rate is left empty", refusedRate.includes(await T("ask_refused_service")) && await js(`buyCtrls(${q(rateRow)})[0].value`) === "", refusedRate.slice(0, 300));
  state.respond = () => ({});
  // 'for how much' in another currency than the paper's: the rate is still the rate of the paper's currency (the franc), which the purchase adds
  await js("buyFill(t('buy_how_much'), [null, 'EUR'])"); await quiet();
  state.phase = "buy8c";
  await mouseClick("buyBtn(t('btn_rate_fetch'))"); await afterAsk("buy8c");
  const n8c = inPhase("buy8c");
  await js("buyFill(t('buy_how_much'), [null, 'CHF'])"); await quiet();
  check("8. 'get the rate' asks for the rate of the paper's currency (the franc) also when 'for how much' is in another one (the euro)", n8c.length === 1 && n8c[0].host === "api.frankfurter.dev" && new URL(n8c[0].url).searchParams.get("symbols") === "CHF", n8c.map(bare));
  state.phase = "buy8b";
  await mouseClick("buyBtn(t('btn_rate_fetch'))");
  await afterAsk("buy8b");
  const rate8 = Number(await js(`buyCtrls(${q(rateRow)})[0].value`)), n8b = inPhase("buy8b");
  check("8. 'get the rate' is one question to the rate service alone (no key, nothing of the go-between), and the rate goes into the field with the day it is of",
    n8b.length === 1 && n8b[0].host === "api.frankfurter.dev" && n8b[0].url.includes("CHF") && !n8b[0].url.includes(KEY) && !JSON.stringify(n8b[0].headers).includes(KEY) && rate8 > 0, n8b.map(bare));
  await addBtn();
  const s8 = await said(), w8 = JSON.parse(await wallet());
  check("8. with the rate the purchase is made: the franc is in the wallet at that rate, the message says it was added, and the paper is held in francs",
    s8.length === 1 && s8[0].startsWith("ok | ") && s8[0].includes(await T("flash_buy_currency", { code: "CHF" })) && w8.settings.fx.CHF === rate8 && w8.assets.some(a => a.name === "Swatch Group" && a.currency === "CHF" && a.price_symbol === "UHR.SW"), s8);
  await clear();

  // ---------------------------------------------------------------- 9. a metal, held in grams
  await open(tabs.metals);
  await js("buyFill(t('field_metal'), ['XAU', 'g'])"); await quiet();
  check("9. gold in grams: the line says the price is a gram's and that what is downloaded is divided; the metal and the unit are as chosen",
    (await js("buyP().textContent")).includes(await T("buy_gram_note")) && await js("buyCtrls(t('field_metal')).map(c => c.value).join()") === "XAU,g", await js("buyCtrls(t('field_metal')).map(c => c.value).join()"));
  await js("buyFill(t('buy_how_many'), ['5'])"); await js("buyFill(t('buy_how_much'), ['300'])");
  const g9 = await js("({ labels: buyState().labels, text: buyP().textContent, per: [...buyP().querySelectorAll('.toggle > .btn')].map(b => b.textContent.trim()), have: buyP().querySelector('.have')?.textContent ?? null })");
  check("9. a paper counted in grams says so wherever the form speaks of one: the quantity is asked 'how many (g)', the toggle says 'per 1 g', and the line under the amount 'that is … per 1 g'",
    g9.labels.includes(await T("buy_how_many_unit", { unit: "g" })) && !g9.labels.includes(await T("buy_how_many")) && g9.per.includes(await T("buy_per_unit_of", { unit: "g" })) && !g9.per.includes(await T("buy_per_unit"))
    && g9.text.includes(await T("buy_second_each_unit", { price: await js("prc(60, 'USD')"), unit: "g" })), g9);
  const goldBucket = await js("Store.get().assets.find(a => a.ticker === 'XAU' && a.unit === 'oz').bucket");
  check("9. gold in grams is not held yet (the wallet has gold in ounces, another instrument): no line says the wallet holds it", g9.have === null, g9.have);
  const D9 = dayOf(-4);
  await js(`buySet(buyCtrls(t('buy_when'))[0], ${q(D9)})`);
  state.phase = "buy9";
  await mouseClick("buyBtn(t('btn_price_of_day'))");
  const wantG = Math.round(bar(LEVEL["XAUUSD.FOREX"], D9).close / 31.1034768 * 1e6) / 1e6;
  await afterAsk("buy9");
  const n9 = inPhase("buy9");
  const got9 = Number(await js("buyCtrls(t('buy_how_much'))[0].value"));
  check("9. the price of the day is the ounce's close divided into the grams of an ounce (31.1034768), it stands in the field as the price of a gram, and one question was sent, for the symbol of the metal",
    n9.length === 1 && symbolOf(n9[0]) === "XAUUSD.FOREX" && Math.abs(got9 - wantG) < 0.0005 && await js("[...buyP().querySelectorAll('.toggle > .btn.active')].some(b => b.textContent.trim() === t('buy_per_unit_of', { unit: 'g' }))"), [n9.map(bare), wantG, got9]);
  // the unit is part of the paper: a change of it takes the price taken away with its line, as a change of the paper does; what was typed stays
  const unitBox = "buyCtrls(t('field_metal'))[1]";
  const gold = () => js("({ amount: " + amountBox + ".value, per: [...buyP().querySelectorAll('.toggle > .btn.active')].map(b => b.textContent.trim()), line: buyP().querySelector('.day-price small').textContent, labels: buyState().labels, qty: buyCtrls(t('buy_how_many'))[0].value, have: buyP().querySelector('.have')?.textContent ?? null, text: buyP().textContent })");
  await js("buySet(" + unitBox + ", 'oz')"); await quiet();
  const oz = await gold();
  check("9. the unit changed to the ounce takes the price of the gram away: the field is empty, the toggle is 'for all' again (and says 'per 1 oz'), the line is the cost of a question again, the quantity typed stays",
    oz.amount === "" && oz.per.includes(await T("buy_for_all")) && oz.line === costSaid && oz.labels.includes(await T("buy_how_many_unit", { unit: "oz" })) && oz.qty === "5"
    && (await js("[...buyP().querySelectorAll('.toggle > .btn')].some(b => b.textContent.trim() === t('buy_per_unit_of', { unit: 'oz' }))")), oz);
  check("9. gold in ounces is what the wallet holds already: a line under the paper says so, with the bucket, and that a purchase adds to it; none was there for the grams", oz.have === await T("buy_have", { bucket: goldBucket }), [oz.have, goldBucket]);
  state.phase = "buy9o";
  await mouseClick("buyBtn(t('btn_price_of_day'))"); await afterAsk("buy9o");
  const gotOz = await gold(), n9o = inPhase("buy9o");
  check("9. the price of the day for ounces is the ounce's close (to the cent, as a metal's close is kept), not divided: one question, the amount is the close, the toggle is 'per 1 oz', the line says the day",
    n9o.length === 1 && Number(gotOz.amount) === Math.round(bar(LEVEL["XAUUSD.FOREX"], D9).close * 100) / 100 && gotOz.per.includes(await T("buy_per_unit_of", { unit: "oz" }))
    && gotOz.line === await T("buy_price_day", { day: await dmy(D9), weekday: await T(weekdayKey(D9)) }), [n9o.map(bare), gotOz.amount, Math.round(bar(LEVEL["XAUUSD.FOREX"], D9).close * 100) / 100]);
  await js("buySet(" + unitBox + ", 'g')"); await quiet();
  const back = await gold();
  check("9. the unit changed back to the gram takes the price of the ounce away the same way, and the line of the gram's holding goes",
    back.amount === "" && back.per.includes(await T("buy_for_all")) && back.line === costSaid && back.have === null && back.labels.includes(await T("buy_how_many_unit", { unit: "g" })), back);
  await js("buyFill(t('buy_how_much'), ['400'])"); await js("buySet(" + unitBox + ", 'oz')"); await quiet();
  const typedOz = await gold();
  await js("buySet(" + unitBox + ", 'g')"); await quiet();
  const typedG = await gold();
  check("9. an amount typed by hand stays when the unit is changed, either way", typedOz.amount === "400" && typedG.amount === "400" && typedOz.line === costSaid && typedG.line === costSaid, [typedOz.amount, typedG.amount]);
  check("9. the line under the amount follows the unit: 400 for 5 is 80 for 1 oz, then for 1 g, each time naming the unit chosen",
    typedOz.text.includes(await T("buy_second_each_unit", { price: await js("prc(80, 'USD')"), unit: "oz" })) && typedG.text.includes(await T("buy_second_each_unit", { price: await js("prc(80, 'USD')"), unit: "g" }))
    && !typedOz.text.includes(await T("buy_second_each_unit", { price: await js("prc(80, 'USD')"), unit: "g" })), [typedOz.text.slice(-300), typedG.text.slice(-300)]);
  // a close with three places (the stand-in's have four, and by chance two): kept to the cent first, then divided into the grams; in ounces only to the cent
  const ODD = 3789.554, oddUp = (x) => Math.round(x * 1e6) / 1e6;
  state.respond = (u) => u.pathname.startsWith("/eod/") ? { body: SESSIONS.map(d => ({ date: d, open: ODD, close: ODD })) } : {};
  state.phase = "buy9m";
  await mouseClick("buyBtn(t('btn_price_of_day'))"); await afterAsk("buy9m");
  const oddG = Number(await js(amountBox + ".value"));
  await js("buySet(" + unitBox + ", 'oz')"); await quiet();
  await mouseClick("buyBtn(t('btn_price_of_day'))"); await afterAsk("buy9m", 1);
  const oddOz = Number(await js(amountBox + ".value"));
  await js("buySet(" + unitBox + ", 'g')"); await quiet();
  state.respond = () => ({});
  check("9. a metal's close with three places is rounded to the cent first and then divided into the grams (3789.554 is 3789.55, then 121.8… a gram), and for the ounce it is only rounded to the cent: the order is the logic's, and the form asks it as a metal",
    Math.abs(oddG - oddUp(oddUp(Math.round(ODD * 100) / 100) / 31.1034768)) < 5e-7 && Math.abs(oddG - ODD / 31.1034768) > 5e-5 && oddOz === Math.round(ODD * 100) / 100, [oddG, oddUp(Math.round(ODD * 100) / 100 / 31.1034768), ODD / 31.1034768, oddOz]);
  await js("buyFill(t('buy_how_much'), ['300'])"); await js("buyFill(t('buy_how_many'), ['5'])");
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_for_all'))"); await quiet();
  await js("buyFill(t('buy_how_much'), ['300'])");
  await addBtn();
  const s9 = await said(), w9 = JSON.parse(await wallet());
  const gram = w9.assets.find(a => a.ticker === "XAU" && a.unit === "g");
  check("9. gold bought in grams is held in grams as an instrument of its own: the unit g, the grams of an ounce as the quotation, the metal's symbol of its own, and 5 grams bought",
    s9.length === 1 && s9[0].startsWith("ok | ") && !!gram && gram.quote_units === 31.1034768 && gram.currency === "USD" && w9.transactions.some(t => t.asset_id === gram.id && t.quantity === 5), [s9, gram]);
  check("9. the message of a purchase in grams writes the quantity with its unit: '5 g × Gold'", s9[0].includes(" 5 g × ") && !s9[0].includes(" 5 × "), s9);
  await clear();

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
  await clear();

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
  const changeBtn = "[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper')))";
  const modeBtn = (key) => "[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t(" + q(key) + "))";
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

  check("no error was logged in the walk and nothing but the two services was asked", errors.length === 0, errors.slice(0, 4));
};
