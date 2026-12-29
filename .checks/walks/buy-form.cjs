// .checks/walks/buy-form.cjs
//
// A part of the walk `buy` (the form of a purchase, with the mouse): the form as it opens and sends nothing, a search, a paper
// chosen, the figures, a purchase from an account in another currency, a refusal which keeps what was typed, the price of a day,
// a paper in a currency the wallet lacks, a metal in grams, and a wallet with no account. A made-up service answers; nothing
// leaves the machine.

"use strict";

const { buyKit } = require("../buy-page.cjs");

module.exports = async function walk(h) {
  const { lang, js, shot, quiet, check, see, state, inPhase, bare, KEY, clear, wallet, mouseClick, nameOf, symbolOf, TODAY, L, SESSIONS, LEVEL, bar, add, weekdayOf } = h;
  const kit = await buyKit(h);
  const { q, T, tabs, open, said, found, dayOf, dmy, afterAsk, search, choose, addBtn, accountId, tx, warsaw, dateBox, dp, amountBox, currencyBox, dayBtn, costSaid, weekdayKey, modeBtn } = kit;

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
  // the price goes with a change of the currency too: it is a price in the paper's currency, and would be read as one in the other
  const form7 = () => js("({ amount: " + amountBox + ".value, currency: " + currencyBox + ".value, per: [...buyP().querySelectorAll('.toggle > .btn.active')].map(b => b.textContent.trim()), line: buyP().querySelector('.day-price small').textContent })");
  const inCurrency = async (code) => { await js("buySet(" + currencyBox + ", " + q(code) + ")"); await quiet(); return form7(); };
  state.phase = "buy7x";
  await mouseClick(modeBtn("buy_for_all")); await quiet();
  await mouseClick(dayBtn); await afterAsk("buy7x");
  const taken = await form7(), euro = await inCurrency("EUR");
  check("7. a change of the currency takes the price taken away, as a change of the day does: the field is empty, the toggle is 'for all' again, the cost of a question is said again, and the currency stays the one chosen",
    Number(taken.amount) > 0 && taken.currency === "USD" && euro.amount === "" && euro.per.includes(await T("buy_for_all")) && euro.line === costSaid && euro.currency === "EUR", [taken, euro]);
  await mouseClick(dayBtn); await afterAsk("buy7x", 1);
  await js("buyFill(t('buy_how_much'), ['77'])"); await quiet();
  const over = await inCurrency("EUR");
  check("7. a price taken and then corrected by hand stays when the currency is changed: the figure typed is read in the currency chosen", over.amount === "77" && over.currency === "EUR", over);
  await mouseClick(dayBtn); await afterAsk("buy7x", 2);
  await mouseClick(modeBtn("buy_for_all")); await quiet();
  const turned = await form7(), away = await inCurrency("EUR");
  check("7. a price taken and read another way by a click of the toggle goes with the currency too, and the toggle stays as the person left it",
    Number(turned.amount) > 0 && away.amount === "" && away.per.includes(await T("buy_for_all")) && away.currency === "EUR", [turned, away]);
  await mouseClick(dayBtn); await afterAsk("buy7x", 3);
  await mouseClick(modeBtn("buy_for_all")); await quiet();
  const ofNike = await form7();
  await js("[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper'))).click()"); await quiet();
  await js("buySet(buyCtrls(t('buy_held_pick'))[0], Store.get().assets.find(a => a.name === 'Prime All Country World').id)"); await quiet();
  const ofPrime = await js("({ amount: " + amountBox + ".value, currency: " + currencyBox + ".value })");
  check("7. and it goes with a paper of another currency chosen in place of its own", Number(ofNike.amount) > 0 && ofNike.currency === "USD" && ofPrime.amount === "" && ofPrime.currency === "EUR", [ofNike, ofPrime]);
  await js("[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper'))).click()"); await quiet();
  await search("nike", "buy7y");
  await choose("Nike Inc");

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
  // the toggle is the person's too: 'per 1 g' chosen and a figure typed, a change of the unit draws the form again and keeps the choice, so the figure is not read another way
  await mouseClick("[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t('buy_per_unit_of', { unit: 'g' }))"); await quiet();
  await js("buyFill(t('buy_how_much'), ['60'])"); await quiet();
  await js("buySet(" + unitBox + ", 'oz')"); await quiet();
  const eachOz = await gold();
  await js("buySet(" + unitBox + ", 'g')"); await quiet();
  const eachG = await gold();
  const all300 = await T("buy_second_all", { amount: await js("amt(300, 'USD', 2)") });
  check("9. with 'per 1 g' chosen and a price typed, a change of the unit keeps the toggle ('per 1 oz', then 'per 1 g' again) and the figure typed, which is still the price of one and not of all: 60 for one of 5 is 300 in all",
    eachOz.per.includes(await T("buy_per_unit_of", { unit: "oz" })) && eachG.per.includes(await T("buy_per_unit_of", { unit: "g" })) && eachOz.amount === "60" && eachG.amount === "60"
    && eachOz.text.includes(all300) && eachG.text.includes(all300), [eachOz.per, eachOz.amount, eachG.per, eachG.amount, eachOz.text.slice(-300)]);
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

  // ---------------------------------------------------------------- 23. a wallet with no account: the help of the rate says nothing of one
  await js("Store.openNew(Start.fresh(Texts.lang(Store.get()), ['equities'], 'EUR', [])); mountApp(); true"); await quiet(1000);
  await js(`Settings.saveKey(Store.get(), ${q(KEY)}); true`);
  await open(tabs.market);
  await search("swatch", "buy23");
  await choose("Swatch Group");
  const s23 = await js("buyState()"), text23 = await js("buyP().textContent");
  check("23. in a wallet with no account the row of the rate is there with its help, and the help says nothing of an account: there is none to take money from",
    await js("Store.get().cash.length") === 0 && s23.mode === await T("buy_mode_bought") && !s23.labels.includes(await T("field_source")) && s23.labels.includes(await T("buy_rate_field", { currency: "CHF" }))
    && text23.includes(await T("buy_rate_help", { currency: "CHF" })) && !text23.includes(await T("buy_rate_account")), [s23.labels, text23.slice(0, 400)]);
  await kit.end();
};
