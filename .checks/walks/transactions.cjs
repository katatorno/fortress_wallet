// .checks/walks/transactions.cjs
//
// A transaction priced in the currency it was paid in, in the page: the form of a new transaction (the currency beside the price, the instrument's by
// default and following the instrument), a purchase of dollar gold for zlotys saved and shown in the table with its currency, what was put in counted at
// the rate of the day (stored, or today's), the instrument's price brought up in its own currency, the refusal of a currency the wallet has not, the hint
// of a purchase with no stored rate near its day, and a currency a transaction's price is in which cannot be removed until the transaction goes; the money of a
// sale (the row which is there for a sale only, its list of the accounts and the last option out of the wealth, a sale booked on an account of the euro and on one of
// the dollar at the rates of the day, a sale which books nothing, the refusal of a price of 0, a project with no accounts, which has no row).

"use strict";

module.exports = async function walk(h) {
  const { js, quiet, waitFor, check, see, state, net, bare, wallet, TODAY, mouseClick } = h;
  // On the example: gold and silver are held in dollars, the rates now are the file's. Every text is asked of the page by its key; what a purchase puts in is
  // counted here, from the rates this walk stores and from the file's, apart from the logic.
  state.phase = "transactions";
  const q = JSON.stringify;
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.lang = () => Texts.lang(Store.get());
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.asks = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => a.querySelector('.alert-confirm'));
    window.question = () => { const a = asks()[0]; return a ? a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent : null; };
    window.answer = (yes) => { const a = asks()[0]; if(!a) return false; a.querySelector(yes ? '.alert-confirm' : '.alert-close').click(); return true; };
    window.headOf = (d) => [...d.querySelectorAll('summary span')].filter(s => !s.classList.contains('icon')).map(s => s.textContent.trim()).join('');
    window.fold = (key) => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t(key)) || null;
    window.panel = (key) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t(key)) || null;
    window.rowIn = (within, label) => [...within.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === label) || null;
    window.ctrls = (within, label) => { const r = rowIn(within, label); return r ? [...r.querySelectorAll('input, select')] : []; };
    window.setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; };
    window.form = () => panel('new_transaction_title');
    window.offered = (select) => [...select.options].map(o => o.value);
    window.pick = (id) => { const s = ctrls(form(), t('field_instrument'))[0]; return setVal(s, id); };
    window.priceControls = () => ctrls(form(), t('field_unit_price'));
    window.historyRows = () => { const p = panel('tx_history_title'); return p ? [...p.querySelectorAll('.edit-grid tbody tr')] : []; };
    window.historyCells = () => historyRows().map(r => [...r.children].map(c => c.querySelector('input')?.type === 'checkbox' ? 'check' : c.textContent.trim()));
    window.removeButton = (code) => [...panel('fx_title').querySelectorAll('button')].find(b => b.dataset.tooltip === t('btn_remove_currency', { currency: code })) || null;
    window.hints = () => [...document.querySelectorAll('.view .note')].map(n => ({ title: n.querySelector('strong')?.textContent.trim() ?? null, text: n.querySelector('span:not(.icon)')?.textContent.trim() ?? null, color: n.getAttribute('color') }));
    window.metric = (label) => { const m = [...panel('market_history_title').querySelectorAll('.metric')].find(x => x.querySelector('small')?.textContent.trim().startsWith(label)); return m ? m.querySelector('.metric-value').textContent.trim() : null; };
    true`);
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const tab = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const toasts = async () => {
    await quiet(300);
    const list = await js("shownToasts()");
    await js("(() => { for(const a of [...document.querySelectorAll('.alert')]) if(!a.querySelector('.alert-confirm')) a.querySelector('.alert-close')?.click(); })()");
    await quiet(300);
    return list;
  };
  const press = async (code) => { const r = await js(code); await quiet(); return r; };
  const asked = async (yes) => { await waitFor("asks().length > 0"); const said = await js("question()"); await js(`answer(${yes})`); await quiet(); return said; };
  const file = async () => JSON.parse(await wallet());
  const set = (rates) => js(`(() => { Store.get().fx_history = ${q(rates)}; return true; })()`);
  const num = (x, dec) => js(`I18N.number(lang(), ${x}, ${dec})`);
  const dmy = (day) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;
  const TRANSACTIONS = await T("tab_transactions"), RECS = await T("tab_recommendations"), MARKET = await T("tab_market");
  const METALS = await js("Texts.categoryLabel(Store.get(), 'metals')");
  const add = `button(t('btn_add_transaction'), form())`;
  /** A purchase typed into the form and added: the instrument, the day (empty: the form's own, today), the quantity, the price and the currency of it. */
  async function buy(id, day, quantity, price, currency) {
    await js(`pick(${q(id)})`);
    if(day) await js(`setVal(ctrls(form(), t('field_date'))[0], ${q(day)})`);
    await js(`setVal(ctrls(form(), t('field_quantity_tx'))[0], ${q(String(quantity))})`);
    await js(`(() => { const [amount, select] = priceControls(); setVal(amount, ${q(String(price))}); setVal(select, ${q(currency)}); })()`);
    await press(`${add}.click()`);
    return toasts();
  }

  const DAY = "2022-03-14", start = await file(), fx = start.settings.fx;
  const GOLD = start.assets.find(a => a.id === "gold"), SILVER = start.assets.find(a => a.id === "silver");
  const levels = await js("({ info: LEVELS.info.color, warn: LEVELS.warn.color })");

  // ---------------------------------------------------------------- 1. the form
  await tab(TRANSACTIONS);
  const form = await js(`(() => { const rows = [...form().querySelectorAll('row')].filter(r => r.querySelector(':scope > strong')).map(r => r.querySelector(':scope > strong').textContent.trim());
    const [amount, select] = priceControls();
    return { rows, price: !!amount && amount.type === 'number', offers: select ? offered(select) : null, chosen: select ? select.value : null, beside: !!amount && !!select && amount.closest('row') === select.closest('row') }; })()`);
  see("1. the form", form);
  check("1. the price has its currency beside it: a select in the same row as the field of the price, offering the euro and every currency of the wallet",
    form.price && form.beside && JSON.stringify(form.offers) === q(["EUR", ...Object.keys(fx)]), form);
  // the fee is in the base currency, so its label names it (here EUR, the wallet's); every other label of the form is plain, the price's included
  const feeLabel = await T("field_fee_base");
  check("1. the label of the price is the plain one and names no currency: no label of the form but the fee's, which is in the base currency, puts a code in brackets", form.rows.includes(await T("field_unit_price"))
    && form.rows.includes(feeLabel) && feeLabel.includes("(EUR)") && form.rows.filter(r => r !== feeLabel).every(r => !/\((EUR|USD|PLN)\)/.test(r)), form.rows);
  check("1. its currency is that of the instrument which is chosen (the first of the list is in euros), and it follows a change of the instrument: gold is in dollars, the bond in zlotys, the world share in euros",
    form.chosen === "EUR" && (await js("pick('gold'), priceControls()[1].value")) === "USD" && (await js("pick('edo0134'), priceControls()[1].value")) === "PLN" && (await js("pick('webg'), priceControls()[1].value")) === "EUR");
  // a wallet whose first instrument is in dollars: the form begins with the dollar, not with the euro
  await js("(() => { const w = Store.get(); window.order1 = w.assets.map(x => x.id); const at = w.assets.findIndex(x => x.id === 'gold'); w.assets.unshift(...w.assets.splice(at, 1)); mountApp(); })()");
  await tab(TRANSACTIONS);
  check("1. with an instrument in dollars first in the list the form begins with the dollar", await js("priceControls()[1].value") === "USD");
  await js("(() => { const w = Store.get(); w.assets.sort((x, y) => order1.indexOf(x.id) - order1.indexOf(y.id)); mountApp(); })()");
  await tab(TRANSACTIONS);
  check("1. and the price of the instrument stays what it was: the field takes the price of the instrument chosen, in its own currency",
    Number(await js("(pick('gold'), priceControls()[0].value)")) === GOLD.price);

  // ---------------------------------------------------------------- 2. a purchase of dollar gold for zlotys, and one in dollars
  // the rates of the day, stored: 4 zlotys and 2 dollars to the euro
  await set({ [DAY]: { PLN: 4, USD: 2 } });
  const before = await file();
  const said1 = await buy("gold", DAY, 1, 4000, "PLN");
  const one = await file();
  const made1 = one.transactions.at(-1);
  see("2. a purchase in zlotys", { said1, made1 });
  check("2. one ounce of gold for 4000 zlotys, on a day of March 2022, is saved: said in green with the type, the instrument and the quantity, and the file has the transaction, its price 4000 and its currency PLN",
    said1.length === 1 && said1[0] === "ok | " + await T("flash_transaction", { type: await T("tx_buy"), name: GOLD.name, quantity: "1" })
    && one.transactions.length === before.transactions.length + 1 && made1.asset_id === "gold" && made1.type === "buy" && made1.date === DAY && made1.quantity === 1 && made1.price === 4000 && made1.currency === "PLN" && made1.fee === 0, [said1, made1]);
  const cells1 = await js("historyCells()");
  const typed = `${await num(4000, 4)} PLN`;
  check("2. the table of the transactions shows it with the price as typed and the currency it is in: the day, the instrument, the quantity, and 4000 with PLN",
    cells1.length === 1 && cells1[0][0] === dmy(DAY) && cells1[0][1] === GOLD.name && cells1[0][3] === await num(1, 4) && cells1[0][4] === typed, cells1);
  check("2. a purchase of an old day leaves the price of the instrument as it was", one.assets.find(a => a.id === "gold").price === GOLD.price && one.assets.find(a => a.id === "gold").price_updated === GOLD.price_updated);
  const said2 = await buy("gold", DAY, 1, 1000, "USD");
  const two = await file();
  const made2 = two.transactions.at(-1);
  const dollars = `${await num(1000, 4)} USD`;
  check("2. one in the currency of the instrument, chosen by name in the select, is saved with none: the file holds no currency of its own for it, and the table shows its price with the dollar",
    said2.length === 1 && said2[0].startsWith("ok | ") && made2.price === 1000 && made2.currency === null
    && (await js("historyCells()")).some(c => c[4] === dollars), [said2, made2]);

  // ---------------------------------------------------------------- 3. what was put in
  // my own count: silver 4 at 66 dollars and gold 0.19 at its price, both entering on the first day of the history; one ounce for 4000 zlotys and one for 1000 dollars
  const euros = (usd, pln) => 4 * SILVER.price / usd + 0.19 * GOLD.price / usd + 4000 / pln + 1000 / usd;
  const stored = euros(2, 4);
  await tab(METALS);
  const shownStored = await js(`metric(${q(await T("legend_cost"))})`);
  see("3. what was put in, rates stored", { shownStored, mine: stored });
  check("3. with the rates of the day stored (the zloty at 4, the dollar at 2) what was put in into the metals is the amount my own count gives: 132 and 359.955 for what the wallet held, 1000 for the zlotys, 500 for the dollars",
    Math.abs(stored - 1991.955) < 1e-9 && shownStored === await js(`I18N.money(lang(), ${Math.round(stored)}, 0)`), [shownStored, stored]);
  await set({});
  await tab(TRANSACTIONS); await tab(METALS);
  const today = euros(fx.USD, fx.PLN);
  const shownToday = await js(`metric(${q(await T("legend_cost"))})`);
  check("3. with no rate stored the rates of today are used, the file's: the same purchases are the amount my own count gives with them", shownToday === await js(`I18N.money(lang(), ${Math.round(today)}, 0)`) && shownToday !== shownStored, [shownToday, today]);

  // ---------------------------------------------------------------- 4. the hint of a purchase with no rate near its day
  const rates = async (history) => { await set(history); await tab(TRANSACTIONS); await tab(RECS); return js("hints()"); };
  const window0 = (await T("rec_rates_t", { count: "", date: "" })).split(":")[0];
  const found = (list) => list.filter(x => x.title !== null && x.title.startsWith(window0));
  const none = await rates({});
  const hint = found(none);
  see("4. no rate stored", hint);
  check("4. two purchases in a currency other than the euro (one in zlotys, one in the dollars of the instrument) and no rate stored: one hint says there are two, the oldest from 14.03.2022, as information, with the sentence that the rates come with the download",
    hint.length === 1 && hint[0].title === await T("rec_rates_t", { count: 2, date: dmy(DAY) }) && hint[0].text === await T("rec_rates_x") && hint[0].color === levels.info && levels.info !== levels.warn, hint);
  const seven = found(await rates({ "2022-03-09": { PLN: 4 }, "2022-03-07": { USD: 2 } }));
  check("4. a rate of the zloty five days before the day covers that purchase; a rate of the dollar seven days before is too far for the other: one purchase is left, from the same day",
    seven.length === 1 && seven[0].title === await T("rec_rates_t", { count: 1, date: dmy(DAY) }), seven);
  const six = found(await rates({ "2022-03-09": { PLN: 4 }, "2022-03-08": { USD: 2 } }));
  check("4. the dollar's rate six days before is near enough: both purchases are covered and there is no hint", six.length === 0, six);
  const sameDay = found(await rates({ [DAY]: { PLN: 4, USD: 2 } }));
  check("4. so are the rates of the day itself", sameDay.length === 0, sameDay);
  await set({ [DAY]: { PLN: 4, USD: 2 } });

  // ---------------------------------------------------------------- 5. a purchase of today, and the price of the instrument
  await tab(TRANSACTIONS);
  const TODAYS = await js("Dates.today()");
  check("5. the form's day is today's, and the page and this walk agree on which day it is", await js("ctrls(form(), t('field_date'))[0].value") === TODAYS && TODAYS === TODAY, [TODAYS, TODAY]);
  const said3 = await buy("gold", null, 1, 10000, "PLN");
  const three = await file();
  const made3 = three.transactions.at(-1);
  const counted = 10000 * fx.USD / fx.PLN;
  const goldNow = three.assets.find(a => a.id === "gold");
  see("5. a purchase of today in zlotys", { said3, made3, price: goldNow.price, counted });
  check("5. one ounce for 10000 zlotys bought today is saved with its day and its currency, and brings the price of the instrument up to it counted into dollars at today's rates (10000 times the dollar over the zloty), the day of the price today",
    said3.length === 1 && said3[0].startsWith("ok | ") && made3.date === TODAYS && made3.currency === "PLN" && Math.abs(goldNow.price - counted) < 1e-6 && goldNow.price_updated === TODAYS, [said3, goldNow.price, counted]);
  await tab(RECS);
  const todays = found(await js("hints()"));
  check("5. the purchase of today has no rate of the zloty stored near its day: one hint, from today, the two of March being covered", todays.length === 1 && todays[0].title === await T("rec_rates_t", { count: 1, date: dmy(TODAYS) }), todays);

  // ---------------------------------------------------------------- 6. a currency the wallet has not
  await tab(TRANSACTIONS);
  const before6 = await wallet();
  await js(`(() => { pick('webg'); const [amount, select] = priceControls(); select.add(new Option('XYZ', 'XYZ')); setVal(amount, '10'); setVal(select, 'XYZ'); setVal(ctrls(form(), t('field_quantity_tx'))[0], '1'); })()`);
  await press(`${add}.click()`);
  const said4 = await toasts();
  see("6. a currency the wallet has not", said4);
  check("6. a currency which is none of the wallet's (made up in the select, which does not offer it) is refused in red naming the currency field; nothing is saved",
    said4.length === 1 && said4[0] === "err | " + await T("err_value_choice", { field: await T("col_currency") }) && await wallet() === before6, said4);

  // ---------------------------------------------------------------- 7. a currency a transaction is in
  await tab(MARKET);
  await press("removeButton('PLN').click()");
  await asked(true);
  const said5 = await toasts();
  const file7 = await file();
  const holds = file7.assets.filter(a => a.currency === "PLN" || a.paid_currency === "PLN" || file7.transactions.some(t => t.asset_id === a.id && t.currency === "PLN")).map(a => a.name);
  check("7. the zloty, which the bond is in and the price of two transactions of the gold is in, is refused in red, naming them in the file's order, the gold once",
    holds.join() === `${GOLD.name},${start.assets.find(a => a.id === "edo0134").name}` && said5.length === 1 && said5[0] === "err | " + await T("err_currency_in_use", { currency: "PLN", holders: holds.join(", ") }), [said5, holds]);
  // a currency only a transaction is in: added in the rates, a purchase of the world share in it, removed, the transaction taken away, removed
  const cur = "fold('add_currency_title')";
  await press(`${cur}.querySelector('summary').click()`);
  await js(`(() => { const [code, rate] = [...${cur}.querySelectorAll('input')]; setVal(code, 'CHF'); setVal(rate, '0.95'); })()`);
  await press(`button(t('btn_add'), ${cur}).click()`);
  const saidChf = await toasts();
  check("7. a currency added through the rates (CHF at 0.95) is offered by the form of a transaction", saidChf.length === 1 && saidChf[0] === "ok | " + await T("flash_currency_added", { currency: "CHF" })
    && (await (async () => { await tab(TRANSACTIONS); return js("offered(priceControls()[1])"); })()).includes("CHF"));
  const said6 = await buy("webg", DAY, 1, 100, "CHF");
  const file8 = await file();
  check("7. a purchase of the world share for 100 francs is saved with CHF", said6.length === 1 && said6[0].startsWith("ok | ") && file8.transactions.at(-1).currency === "CHF" && file8.transactions.at(-1).asset_id === "webg", said6);
  await tab(MARKET);
  const before8 = await wallet();
  await press("removeButton('CHF').click()");
  await asked(true);
  const said7 = await toasts();
  const webg = file8.assets.find(a => a.id === "webg");
  check("7. the franc, which only the price of that transaction is in, is refused: it names the instrument of the transaction; nothing changes",
    said7.length === 1 && said7[0] === "err | " + await T("err_currency_in_use", { currency: "CHF", holders: webg.name }) && await wallet() === before8, said7);
  await tab(TRANSACTIONS);
  const at = (await js("historyCells()")).findIndex(c => c[4].endsWith(" CHF"));
  await js(`historyRows()[${at}].querySelector('input[type=checkbox]').click()`);
  await press("button(t('btn_delete_transactions'), panel('tx_history_title')).click()");
  const said8 = await toasts();
  check("7. the transaction in francs deleted in the table (said in green), the franc is not held by it any more", at >= 0 && said8.length === 1 && said8[0] === "ok | " + await T("flash_transactions_deleted", { count: 1 })
    && (await file()).transactions.every(t => t.currency !== "CHF"), [at, said8]);
  await tab(MARKET);
  await press("removeButton('CHF').click()");
  await asked(true);
  const said9 = await toasts();
  const end = await file();
  check("7. then it is removed: said in green, gone from the rates and from the file, which opens", said9.length === 1 && said9[0] === "ok | " + await T("flash_currency_removed", { currency: "CHF" })
    && !Object.hasOwn(end.settings.fx, "CHF") && await js("WalletFile.check(Store.get()).length === 0"), said9);

  // ---------------------------------------------------------------- 8. the money of a sale
  // The rates stored for DAY are 4 zlotys and 2 dollars to the euro. A sale of 3 units of the world share (in euros) at 20 dollars with a fee of 1 euro is, by my count,
  // 3 × 20 / 2 − 1 = 29 euros, 58 dollars into an account in dollars; the valuation of the share is its price in the file, 3 times that falls out of the net worth.
  await set({ [DAY]: { PLN: 4, USD: 2 } });
  await js(`(() => { Cash.open(Store.get(), { name: 'Dollar', role: 'other', currency: 'USD', amount: 0 }); mountApp(); })()`);
  await tab(TRANSACTIONS);
  await js(`window.proceedsRow = () => rowIn(form(), t('field_proceeds'));
    window.rowShown = (r) => !!r && !r.closest('[hidden]') && r.getClientRects().length > 0;
    window.kind = (v) => form().querySelector('.toggle [data-value="' + v + '"]');
    window.worth = () => Valuation.summary(Store.get()).net_worth;
    window.logRows = () => { const p = panel('cash_log_title'); return p ? [...p.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent.trim())) : []; };
    window.formText = () => form().innerText;
    true`);
  const WEBG = start.assets.find(a => a.id === "webg"), CASH = start.cash;
  const accountLabels = [...CASH.map(c => ({ name: c.name, currency: c.currency })), { name: "Dollar", currency: "USD" }];
  const shownRow = () => js("rowShown(proceedsRow())");
  check("8. the row 'Proceeds of the sale' is in the form and hidden while the type is a purchase (the form begins with it)", (await js("!!proceedsRow()")) && !await shownRow());
  await mouseClick("kind('sell')");
  check("8. a real click on the type Sale shows it at once, with the sentence which says what the choice does under the list", await shownRow() && (await js("formText()")).includes(await T("proceeds_help")));
  await mouseClick("kind('adjust')");
  const adjustHides = !await shownRow();
  await mouseClick("kind('buy')");
  check("8. the types Adjustment and Purchase hide it again, each at once", adjustHides && !await shownRow());
  await mouseClick("kind('sell')");
  const listed = await js("(() => { const s = proceedsRow().querySelector('select'); return { value: s.value, options: [...s.options].map(o => [o.value, o.textContent.trim()]) }; })()");
  see("8. the list", listed);
  check("8. it offers one place for each account, in the order of the table, 'To account: name (currency)', and last 'Out of net worth (e.g. spent)'; the first account is chosen",
    listed.options.length === accountLabels.length + 1 && listed.value === CASH[0].id
    && await (async () => { for(const [i, l] of accountLabels.entries()) { if(listed.options[i][1] !== await T("proceeds_to_account", l)) return false; } return listed.options.at(-1)[0] === "" && listed.options.at(-1)[1] === await T("proceeds_outside"); })()
    && JSON.stringify(listed.options.slice(0, CASH.length).map(o => o[0])) === q(CASH.map(c => c.id)), listed);

  /** A sale typed into the form (the type chosen by a real click) and added by a real click: the day, the quantity, the price in dollars, the fee, and where the money goes (empty: left as the form has it). */
  async function sell(day, quantity, price, fee, to) {
    await js("pick('webg')");
    await mouseClick("kind('sell')");
    await js(`setVal(ctrls(form(), t('field_date'))[0], ${q(day)})`);
    await js(`setVal(ctrls(form(), t('field_quantity_tx'))[0], ${q(String(quantity))})`);
    await js(`(() => { const [amount, select] = priceControls(); setVal(amount, ${q(String(price))}); setVal(select, 'USD'); })()`);
    await js(`setVal(ctrls(form(), t('field_fee_base'))[0], ${q(String(fee))})`);
    if(to !== undefined) await js(`setVal(proceedsRow().querySelector('select'), ${q(to)})`);
    await mouseClick(add);
    return toasts();
  }
  const worth0 = await js("worth()");
  // the money put in from outside on the day of the sales (a snapshot of that day alone, on a copy): a sale whose money stays in the wallet changes nothing
  const PUT = `WalletHistory.contributed({ ...Store.get(), history: [{ date: ${q(DAY)} }] })[0].contributed`;
  const put0 = await js(PUT);
  const said81 = await sell(DAY, 3, 20, 1);
  const f81 = await file();
  const moved = f81.cash_log.at(-1), eur = f81.cash.find(c => c.id === CASH[0].id);
  const worth1 = await js("worth()");
  see("8. a sale on the first account", { said81, moved });
  check("8. a sale of 3 units of the share at 20 dollars with a fee of 1 euro, the money on the account chosen by default: said in green (the sale, then 'booked on the account' with 29 euros, my count 3 × 20 / 2 − 1)",
    said81.length === 1 && said81[0] === "ok | " + await T("flash_transaction", { type: await T("tx_sell"), name: WEBG.name, quantity: "3" }) + ". " + await T("flash_transaction_proceeds", { account: CASH[0].name, amount: await js("Texts.amount(Store.get(), 29, 'EUR')") }), said81);
  check("8. the account holds 29 euros more, and the file has the sale and one movement of the day of the sale with the note of the sale; no other account moved",
    eur.amount === CASH[0].amount + 29 && f81.cash_log.length === 1 && moved.amount === 29 && moved.account_id === CASH[0].id && moved.date === DAY && moved.note === await T("note_sale_proceeds", { name: WEBG.name })
    && f81.transactions.at(-1).type === "sell" && f81.transactions.at(-1).date === DAY && f81.cash.slice(1).every((c, i) => c.amount === (CASH[i + 1] ?? { amount: 0 }).amount), [eur, moved]);
  check("8. the net worth fell by the three units at the share's price in the file and rose by the 29 euros: 29 − 3 × " + WEBG.price, Math.abs(worth1 - (worth0 - 3 * WEBG.price + 29)) < 1e-6, [worth0, worth1]);
  const put1 = await js(PUT);
  check("8. what was put in from outside is what it was: the sale took 29 euros out of the shares and the account got them back (the dashboard's line does not fall)", Math.abs(put1 - put0) < 0.005, [put0, put1]);
  const logged = await js("logRows()");
  check("8. the table of the cash movements shows it: the day, the account, the amount and the note", logged.length === 1 && logged[0][0] === dmy(DAY) && logged[0][1] === CASH[0].name && logged[0][2] === await js("Texts.amount(Store.get(), 29, 'EUR')") && logged[0][3] === moved.note, logged);
  check("8. after a sale the form is the form of a purchase again: the row is hidden until Sale is chosen", !await shownRow());

  const said82 = await sell(DAY, 3, 20, 1, f81.cash.at(-1).id);
  const f82 = await file();
  const dollar8 = f82.cash.find(c => c.currency === "USD");
  check("8. the same sale into the account in dollars (chosen in the list): 29 euros at 2 dollars to the euro is 58 dollars, said so, and the account holds them",
    said82.length === 1 && said82[0] === "ok | " + await T("flash_transaction", { type: await T("tx_sell"), name: WEBG.name, quantity: "3" }) + ". " + await T("flash_transaction_proceeds", { account: "Dollar", amount: await js("Texts.amount(Store.get(), 58, 'USD')") })
    && dollar8.amount === 58 && f82.cash_log.at(-1).amount === 58 && f82.cash_log.at(-1).account_id === dollar8.id && f82.cash_log.length === 2, [said82, dollar8]);

  const put2 = await js(PUT);
  check("8. the same sale into the account in dollars changes what was put in no more: 58 dollars are the 29 euros", Math.abs(put2 - put0) < 0.005, [put0, put2]);
  const worth2 = await js("worth()"), before83 = await file();
  const said83 = await sell(DAY, 3, 20, 1, "");
  const f83 = await file();
  const worth3 = await js("worth()");
  check("8. a sale out of the net worth, the last place of the list, is said in green with the sale only: no second sentence, no account moved, no movement in the log, the transaction in the file",
    said83.length === 1 && said83[0] === "ok | " + await T("flash_transaction", { type: await T("tx_sell"), name: WEBG.name, quantity: "3" })
    && JSON.stringify(f83.cash) === JSON.stringify(before83.cash) && f83.cash_log.length === before83.cash_log.length && f83.transactions.length === before83.transactions.length + 1, said83);
  const put3 = await js(PUT);
  check("8. and what was put in falls by the 29 euros the sale took out: the money left the wallet", Math.abs(put2 - put3 - 29) < 0.005, [put2, put3]);
  check("8. and the net worth falls by the three units at the share's price in the file, nothing coming back", Math.abs(worth2 - worth3 - 3 * WEBG.price) < 1e-6, [worth2, worth3]);

  const before84 = await wallet();
  const said84 = await sell(DAY, 3, 0, 1);
  check("8. an account chosen and a price of 0: a warning, in the level of a warning, with the sentence of the refusal; nothing is saved",
    said84.length === 1 && said84[0] === levels.warn + " | " + await T("warn_proceeds_need_price") && await wallet() === before84, said84);

  // a project which keeps the emergency fund only can book on the account of that part and no other: the list has it and the place out of the net worth, not the others
  const parts = await js("Store.get().parts.slice()");
  await js("(() => { Store.get().parts = ['emergency']; mountApp(); })()");
  await tab(TRANSACTIONS);
  await mouseClick("kind('sell')");
  const onlyEmergency = await js("[...proceedsRow().querySelector('select').options].map(o => o.value)");
  check("8. a project which keeps the emergency fund only offers the accounts it can book on: the emergency fund's, then the place out of the net worth (not the pots of the loan, not the account in dollars)",
    JSON.stringify(onlyEmergency) === q([CASH[0].id, ""]), onlyEmergency);
  await js(`(() => { Store.get().parts = ${q(parts)}; mountApp(); })()`);
  await tab(TRANSACTIONS);
  // a project which keeps no cash accounts and no emergency fund has no row, and no money of a sale goes anywhere
  await js("(() => { Store.get().parts = ['loan']; mountApp(); })()");
  await tab(TRANSACTIONS);
  await mouseClick("kind('sell')");
  const noRow = !await js("!!proceedsRow()");
  await js(`(() => { Store.get().parts = ${q(parts)}; mountApp(); })()`);
  await tab(TRANSACTIONS);
  check("8. a project which keeps neither the cash accounts nor the emergency fund has no such row, even for a sale; with its parts back it is there again", noRow && await js("!!proceedsRow()"));

  // ---------------------------------------------------------------- 9. the money of a purchase
  // 2 units of the world share bought at 10 dollars on DAY (2 dollars to the euro: 10 euros), paid from the first account: it holds 10 euros less, the log has the movement,
  // and the message says which account paid and what it has left
  await tab(TRANSACTIONS);
  const before9 = (await file()).cash.find(c => c.id === CASH[0].id).amount, log0_9 = (await file()).cash_log.length;
  await js("pick('webg')");
  await js(`setVal(ctrls(form(), t('field_date'))[0], ${q(DAY)})`);
  await js("setVal(ctrls(form(), t('field_quantity_tx'))[0], '2')");
  await js("(() => { const [amount, select] = priceControls(); setVal(amount, '10'); setVal(select, 'USD'); })()");
  await js(`setVal(rowIn(form(), t('field_source')).querySelector('select'), ${q(CASH[0].id)})`);
  await mouseClick(add);
  const msg9 = await toasts(), file9 = await file(), pay9 = file9.cash.find(c => c.id === CASH[0].id);
  see("9. a purchase from an account", { msg9, pay9: pay9.amount, was: before9 });
  check("9. a purchase from an account takes its amount from that account (2 at 10 dollars, at 2 dollars to the euro: 10 euros) and the log has the movement",
    pay9.amount === Math.round((before9 - 10) * 100) / 100 && file9.cash_log.length === log0_9 + 1 && file9.cash_log.at(-1).account_id === CASH[0].id && file9.cash_log.at(-1).amount === -10, [before9, pay9.amount, file9.cash_log.at(-1)]);
  check("9. the message says it was a purchase, which account paid, how much it took and what it has left",
    msg9.length === 1 && msg9[0] === "ok | " + await T("flash_transaction", { type: await T("tx_buy"), name: WEBG.name, quantity: "2" }) + ". "
      + await T("flash_buy_from", { account: CASH[0].name, taken: await js("Texts.amount(Store.get(), 10, 'EUR')"), left: await js(`Texts.amount(Store.get(), ${pay9.amount}, 'EUR')`) }), msg9);

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
};
