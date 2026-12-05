// .checks/walks/transactions.cjs
//
// A transaction priced in the currency it was paid in, in the page: the form of a new transaction (the currency beside the price, the instrument's by
// default and following the instrument), a purchase of dollar gold for zlotys saved and shown in the table with its currency, what was put in counted at
// the rate of the day (stored, or today's), the instrument's price brought up in its own currency, the refusal of a currency the wallet has not, the hint
// of a purchase with no stored rate near its day, and a currency a transaction's price is in which cannot be removed until the transaction goes.

"use strict";

module.exports = async function walk(h) {
  const { js, quiet, waitFor, check, see, state, net, bare, wallet, TODAY } = h;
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
  const shownStored = await js(`metric(${q(await T("legend_invested"))})`);
  see("3. what was put in, rates stored", { shownStored, mine: stored });
  check("3. with the rates of the day stored (the zloty at 4, the dollar at 2) what was put in into the metals is the amount my own count gives: 132 and 359.955 for what the wallet held, 1000 for the zlotys, 500 for the dollars",
    Math.abs(stored - 1991.955) < 1e-9 && shownStored === await js(`I18N.money(lang(), ${Math.round(stored)}, 0)`), [shownStored, stored]);
  await set({});
  await tab(TRANSACTIONS); await tab(METALS);
  const today = euros(fx.USD, fx.PLN);
  const shownToday = await js(`metric(${q(await T("legend_invested"))})`);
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

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
};
