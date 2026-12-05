// .checks/walks/holdings.cjs
//
// The one table of a category (the metals' tab): what is held, the day bought, the amount paid in the currency it was paid in and its worth in euros by the rate of that day, an untouched save, the refusals, a deletion, a new instrument, an instrument with transactions.

"use strict";

module.exports = async function walk(h) {
  const { lang, core, js, send, sleep, shot, waitFor, quiet, check, see, seen, state, net, others, errors, loadFailed, inPhase, bare, KEY, clear, wallet, ms, add, TODAY, TOMORROW, weekdayOf, isWeekday, L, SESSIONS, LEVEL, bar, weeklyBody, dailyBody, metalBody, ratesBody, bodyFor, rowsOf, FUNCTIONS, nameOf } = h;
  // ================================================================ tranche 25, stage II: the one table of a category (the metals' tab)
  // The tab as it opens, the table's columns and rows, what was paid typed as an amount in another currency and what
  // the page then says of it in euros, an untouched save, the refusals, the currency back to the instrument's own, an
  // empty amount, the folded panels of the buckets, a deletion, a new instrument. Numbers are counted here.
  state.phase = "metals25";
  const LANG = lang === "en" ? undefined : lang;
    const LG = LANG || "en";
  const q = JSON.stringify;
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.lang = () => Texts.lang(Store.get());
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.headOf = (d) => [...d.querySelectorAll(':scope > summary span')].filter(s => !s.classList.contains('icon')).map(s => s.textContent.trim()).join('');
    window.fold = (key) => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t(key)) || null;
    window.panel = (key, vars) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t(key, vars)) || null;
    window.order = () => [...document.querySelector('.view').querySelectorAll('.panel-title, details')].map(x => x.matches('details') ? headOf(x) + (x.open ? ' (open)' : ' (folded)') : x.textContent.trim());
    window.rowIn = (within, label) => [...within.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === label) || null;
    window.ctrls = (within, label) => { const r = rowIn(within, label); return r ? [...r.querySelectorAll('input, select')] : []; };
    window.setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; };
    window.fill = (within, label, values) => { if(!within) return 'no such part'; const c = ctrls(within, label); if(c.length !== values.length) return c.length + ' controls under ' + label; values.forEach((v, i) => { if(v !== null) setVal(c[i], v); }); return c.map(x => x.value); };
    window.table = () => panel('instruments_title');
    window.gridRow = (name) => [...table().querySelectorAll('.edit-grid tbody tr')].find(r => r.children[0].querySelector('input')?.value === name || r.children[0].textContent.trim() === name) || null;
    window.names = () => table() ? [...table().querySelectorAll('.edit-grid tbody tr')].map(r => r.children[0].querySelector('input')?.value ?? r.children[0].textContent.trim()) : null;
    window.head = () => [...table().querySelectorAll('.edit-grid thead th')].map(x => x.textContent.trim());
    window.cellsOf = (r) => [...r.children].map(c => { const s = c.querySelector('select'), i = c.querySelector('input'); return s ? { select: s.value } : i ? (i.type === 'checkbox' ? { check: i.checked } : { input: i.value }) : c.textContent.trim(); });
    window.rowState = (name) => { const r = gridRow(name); return r ? cellsOf(r) : null; };
    window.cell = (name, k) => gridRow(name).children[k].querySelector('input, select');
    window.asset = (name) => { const a = Store.get().assets.find(x => x.name === name); return a ? { currency: a.currency, opening: a.opening_quantity, bought: a.bought, paid: a.paid, paid_currency: a.paid_currency, price: a.price, category: a.category } : null; };
    window.bare = (text) => { const w = JSON.parse(text); delete w.history; return JSON.stringify(w); };
    window.rates = () => ({ now: Store.get().settings.fx, stored: Store.get().fx_history });
    true`);
  const T = async (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const tab = async (label) => { const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const toasts = async () => { await quiet(); const list = await js("shownToasts()"); await js("(() => { for(const a of [...document.querySelectorAll('.alert')]) if(!a.querySelector('.alert-confirm')) a.querySelector('.alert-close')?.click(); })()"); await quiet(); return list; };
  const press = async (code) => { const r = await js(code); await quiet(); return r; };
  const money = (x) => js(`I18N.money(lang(), ${x}, 2)`);
  const r2 = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
  const save = "button(t('btn_save_instruments'), table())";
  /** The number in a text the page wrote, in its language: the groups and the sign of the minus as they are written there. */
  const numberIn = (text) => {
    const x = text.replace(/\u2212/g, "-");
    const plain = LG === "en" ? x.replace(/,/g, "") : x.replace(/[\s\u00a0\u202f.]/g, "").replace(",", ".");
    return Number(plain.replace(/[^0-9.\-]/g, ""));
  };
  /** A gain as the page writes it, an amount in euros and the percent of the cost in brackets: the two numbers, and whether it begins with a plus. */
  const gainIn = (text) => {
    const m = /^([^()]*)\(([^)]*)\)\s*$/.exec(text.trim());
    return m ? { amount: numberIn(m[1]), percent: numberIn(m[2]), plus: text.trim().startsWith("+") } : null;
  };
  /** Whether a gain cell says what it should: the amount to the cent and the percent of the cost to a tenth. */
  const gainIs = (text, worth, cost) => { const g = gainIn(text); return !!g && Math.abs(g.amount - (worth - cost)) <= 0.011 && Math.abs(g.percent - (worth - cost) / cost * 100) <= 0.051 && g.plus === (worth - cost > 0); };
  /** My own lookup of the rate of a day: stored for it or the last before it, the first after it where none is before; today's otherwise. */
  const rateOf = async (currency, day) => { if(currency === "EUR") return 1; const { now, stored } = await js("rates()"); const days = Object.keys(stored).sort();
    const before = days.filter(d => d <= day), rec = day < TODAY && days.length ? stored[before.length ? before[before.length - 1] : days[0]] : null;
    return rec && Number(rec[currency]) > 0 ? Number(rec[currency]) : now[currency]; };
  const ME = await js("Texts.categoryLabel(Store.get(), 'metals')");
  const metals = await js("Store.get().assets.filter(a => a.category === 'metals').map(a => ({ name: a.name, currency: a.currency, opening: a.opening_quantity, price: a.price, traded: Store.get().transactions.some(t => t.asset_id === a.id) }))");
  const start = await wallet();
  see("the example's metals", metals);
  const [M1, M2] = metals; // two metals without transactions, as the example has them

  // ---------------------------------------------------------------- 1. the tab
  await tab(ME);
  const o1 = await js("order()");
  const at = (text) => o1.indexOf(text);
  const tTable = await T("instruments_title"), tAdd = `${await T("add_instrument_title")} (folded)`, tBuckets = `${await T("bucket_panels_title")} (folded)`, tFx = await T("fx_title");
  const grids = await js("[...document.querySelector('.view').querySelectorAll('.edit-grid')].map(g => !!g.closest('details'))");
  see("1. the tab", [o1, grids]);
  check("1. the metals' tab has one table to be seen: under the chart of what was put in the table of the instruments, then folded the form of a new instrument and, under one heading, the panels of the buckets, then the rates; no table of the opening stock",
    metals.length === 2 && at(tTable) >= 0 && at(tAdd) > at(tTable) && at(tBuckets) > at(tAdd) && at(tFx) > at(tBuckets) && await js("!panel('stock_title')") && grids.filter(inFold => !inFold).length === 1 && grids.filter(Boolean).length >= 1, [o1, grids]);

  // ---------------------------------------------------------------- 2. the table
  const head = await js("head()");
  const wantHead = [await T("col_name"), await T("col_quantity"), await T("col_unit"), await T("col_bought"), await T("col_paid_amount"), await T("col_paid_currency"), await T("col_paid_base"),
    await T("col_price"), await T("col_currency"), await T("col_value_base"), await T("col_cost"), await T("col_gain"), await T("col_ticker"), await T("col_price_symbol"), await T("col_alert"), await T("col_price_date"), await T("col_delete")];
  see("2. the columns", head);
  check("2. its columns: what is read first (name, quantity, unit, the day bought, paid, paid in, in euros, price, currency, worth in euros, cost, gain), then ticker, price symbol, sell alert, the day of the price, delete (no bucket to choose while there is one)", q(head) === q(wantHead), [head, wantHead]);
  const K = { name: 0, units: 1, bought: 3, paid: 4, paidIn: 5, eur: 6, price: 7, currency: 8, worth: 9, cost: 10, gain: 11, del: head.length - 1 };
  const rows2 = [await js(`rowState(${q(M1.name)})`), await js(`rowState(${q(M2.name)})`)];
  see("2. the rows", rows2);
  check("2. each metal of the example is a row: its quantity a field (it has no transactions), no day and no amount yet, paid in its own currency, a dash for the euros, and a dash for the cost and the gain: with no day anywhere in the category the history has none, so no cost is known",
    rows2.every((r, i) => !!r && r[K.name].input === metals[i].name && Number(r[K.units].input) === metals[i].opening && r[K.bought].input === "" && r[K.paid].input === "" && r[K.paidIn].select === metals[i].currency && r[K.eur] === "–" && r[K.cost] === "–" && r[K.gain] === "–"
      && Number(r[K.price].input) === metals[i].price && r[K.currency].select === metals[i].currency && r[K.del].check === false), rows2);
  const texts2 = await js("table().innerText");
  check("2. under and over it the sentences say that the day and the amount are of what there was at the start, and that the amount is typed in the currency paid in and counted into euros by the rate of that day", texts2.includes(await T("holdings_start_help")) && texts2.includes(await T("holdings_paid_help")));
  // what is read stands where it is seen: measured in the page, in the window of 1300 px the harness gives
  const fits = await js(`(() => { const g = table().querySelector('.edit-grid'), th = [...g.querySelectorAll('thead th')], edge = (el) => Math.round(el.getBoundingClientRect().right);
    return { window: window.innerWidth, visible: Math.round(g.getBoundingClientRect().left + g.clientWidth), worth: edge(th[${K.worth}]), worthCells: [...g.querySelectorAll('tbody tr')].map(r => edge(r.children[${K.worth}])), names: th.slice(0, ${K.worth + 1}).map(x => x.textContent.trim()) }; })()`);
  see("2. the width of what is read", fits);
  check("2. in a window of 1300 px the ten columns which are read, the name to the worth in euros, are seen in the table without scrolling sideways: the right edge of the worth column, its header and its cells, is inside what the table shows",
    fits.window === 1300 && fits.names.length === 10 && fits.names[9] === await T("col_value_base") && fits.worth <= fits.visible && fits.worthCells.every(x => x <= fits.visible), fits);

  // ---------------------------------------------------------------- 3. an amount in another currency (made-up numbers)
  const DAY = "2022-03-12", AMOUNT = 5000;
  await js(`(() => { setVal(cell(${q(M2.name)}, ${K.bought}), ${q(DAY)}); setVal(cell(${q(M2.name)}, ${K.paid}), '${AMOUNT}'); setVal(cell(${q(M2.name)}, ${K.paidIn}), 'PLN'); })()`);
  await press(`${save}.click()`);
  const said3 = await toasts();
  const rate3 = await rateOf("PLN", DAY), eur3 = r2(AMOUNT / rate3);
  const s3 = await js(`({ a: asset(${q(M2.name)}), row: rowState(${q(M2.name)}), other: asset(${q(M1.name)}), first: WalletHistory.portfolio(Store.get(), 'metals')[0], opens: WalletFile.check(Store.get()).length })`);
  see("3. paid in zlotys", { said3, rate3, eur3, a: s3.a, row: s3.row, first: s3.first });
  check(`3. ${AMOUNT} zlotys typed for the ${M2.opening} ${M2.name} bought on ${DAY} are saved (said in green) as the price of a unit in zlotys: the file names the currency, the other metal is untouched, the wallet opens`,
    said3.length === 1 && said3[0].startsWith("ok | " + await T("flash_instruments_saved")) && s3.a.bought === DAY && s3.a.paid_currency === "PLN" && Math.abs(s3.a.paid * s3.a.opening - AMOUNT) < 1e-6 && s3.other.paid == null && s3.other.paid_currency === null && s3.opens === 0, [said3, s3.a, s3.other]);
  // the other metal has no day and no price paid: it enters on the first day of the history at the price known then, in its own currency
  const other3 = M1.opening * M1.price / await rateOf(M1.currency, DAY);
  check(`3. the table shows the amount as typed and the zloty chosen, and beside it the euros by the rate of that day by my lookup (${rate3}): ${eur3}; what was put in into the metals begins on that day with that much and what the other metal is worth (${r2(other3)})`,
    Number(s3.row[K.paid].input) === AMOUNT && s3.row[K.paidIn].select === "PLN" && s3.row[K.eur] === await money(eur3) && s3.first?.date === DAY && Math.abs(s3.first.invested - r2(eur3 + other3)) <= 0.011, [s3.row, s3.first, eur3, other3]);
  // the cost is the euros of the row; the other metal has no day or price paid of its own: its cost is its price known on the first day of the history; the gain is worth less cost, with the percent of the cost
  const fx3 = await js("Store.get().settings.fx.USD");
  const worthGold = M2.opening * M2.price / fx3, worthSilver = M1.opening * M1.price / fx3;
  const s3b = await js(`({ gold: rowState(${q(M2.name)}), silver: rowState(${q(M1.name)}) })`);
  see("3. cost and gain", { gold: [s3b.gold[K.worth], s3b.gold[K.cost], s3b.gold[K.gain]], silver: [s3b.silver[K.worth], s3b.silver[K.cost], s3b.silver[K.gain]] });
  check(`3. the cost of the gold is the amount in euros, ${eur3}, and its gain the worth less it with the percent of the cost; the silver, with no day of its own, costs what its price was on the first day (${r2(other3)}) and gained the rest; each worth is as it was`,
    s3b.gold[K.worth] === await money(r2(worthGold)) && s3b.gold[K.cost] === await money(eur3) && gainIs(s3b.gold[K.gain], worthGold, eur3)
    && s3b.silver[K.worth] === await money(r2(worthSilver)) && s3b.silver[K.cost] === await money(r2(other3)) && gainIs(s3b.silver[K.gain], worthSilver, other3), s3b);
  await js("document.querySelector('.view').scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`metals25-${LG}.png`);
  await js("table().scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`metals25-table-${LG}.png`);

  // ---------------------------------------------------------------- 4. saved as it is shown
  const before4 = await wallet();
  await press(`${save}.click()`);
  const said4 = await toasts();
  check("4. the table saved as it is shown changes nothing of the wallet: the price of a unit is not written again from its rounded amount", said4.length === 1 && said4[0].startsWith("ok | ") && await js(`bare(${q(await wallet())}) === bare(${q(before4)})`), said4);

  // ---------------------------------------------------------------- 5. refusals
  const before5 = await wallet();
  await js(`(() => { setVal(cell(${q(M1.name)}, ${K.units}), '0'); setVal(cell(${q(M1.name)}, ${K.paid}), '100'); })()`);
  await press(`${save}.click()`);
  const none5 = await toasts();
  await js(`(() => { setVal(cell(${q(M1.name)}, ${K.units}), '${M1.opening}'); setVal(cell(${q(M1.name)}, ${K.paid}), ''); setVal(cell(${q(M1.name)}, ${K.bought}), ${q(TOMORROW)}); })()`);
  await press(`${save}.click()`);
  const future5 = await toasts();
  see("5. refused", [none5, future5]);
  check("5. an amount for a quantity of 0 and a day after today are refused in red, naming the metal and the column; the wallet stays as it was",
    none5.length === 1 && none5[0].startsWith("err | ") && none5[0].includes(M1.name) && none5[0].includes(await T("col_paid_amount")) && future5.length === 1 && future5[0].startsWith("err | ") && future5[0].includes(M1.name) && future5[0].includes(await T("col_bought")) && await wallet() === before5, [none5, future5]);
  await js("mountApp()"); await quiet(); await tab(ME);

  // ---------------------------------------------------------------- 6. the currency back to the instrument's own, then no amount
  const unit6 = await js(`asset(${q(M2.name)}).paid`);
  await js(`setVal(cell(${q(M2.name)}, ${K.paidIn}), ${q(M2.currency)})`);
  await press(`${save}.click()`); await toasts();
  const rateOwn = await rateOf(M2.currency, DAY);
  const s6 = await js(`({ a: asset(${q(M2.name)}), row: rowState(${q(M2.name)}) })`);
  check(`6. the instrument's own currency chosen again: the file names none, the price of a unit is as it was, and the euros are now the same amount by the rate of ${M2.currency} of that day`,
    s6.a.paid_currency === null && s6.a.paid === unit6 && s6.row[K.paidIn].select === M2.currency && s6.row[K.eur] === await money(r2(AMOUNT / rateOwn)), [s6, rateOwn]);
  await js(`setVal(cell(${q(M2.name)}, ${K.paid}), '')`);
  await press(`${save}.click()`); await toasts();
  const s6b = await js(`({ a: asset(${q(M2.name)}), row: rowState(${q(M2.name)}) })`);
  check("6. the amount emptied: the file has no price paid, the day stays, and the euros are a dash again", s6b.a.paid === null && s6b.a.bought === DAY && s6b.row[K.paid].input === "" && s6b.row[K.eur] === "–", s6b);

  // ---------------------------------------------------------------- 7. the panels of the buckets, folded
  const f7 = await js("(() => { const f = fold('bucket_panels_title'); return f ? { open: f.open, panels: f.querySelectorAll('.panel').length, editors: f.querySelectorAll('.edit-grid').length, bars: f.querySelectorAll('svg, .bar, .target-bars, .chart').length } : null; })()");
  see("7. the folded panels", f7);
  check("7. the panels of the buckets (share against target, with the editor of the percentages) are there, folded under one heading", !!f7 && f7.open === false && f7.panels >= 1 && f7.editors >= 1, f7);

  // ---------------------------------------------------------------- 8. a deletion, a new instrument
  const before8 = await wallet();
  await js(`cell(${q(M1.name)}, ${K.del}).click()`);
  await press(`${save}.click()`);
  const said8 = await toasts();
  check("8. a metal ticked for deletion is not deleted without the confirmation: a warning in yellow, the wallet as it was", said8.length === 1 && said8[0] === "wrn | " + await T("warn_confirm_delete") && await wallet() === before8, said8);
  await js(`(() => { const c = cell(${q(M1.name)}, ${K.del}); if(!c.checked) c.click(); table().querySelector('label.checkbox input').click(); })()`);
  await press(`${save}.click()`);
  const said8b = await toasts();
  const s8 = await js(`({ gone: !asset(${q(M1.name)}), names: names(), opens: WalletFile.check(Store.get()).length })`);
  check("8. confirmed, it is deleted (said in green) and gone from the table; the wallet opens", said8b.length === 1 && said8b[0].startsWith("ok | ") && s8.gone && q(s8.names) === q([M2.name]) && s8.opens === 0, [said8b, s8]);
  const form = "fold('add_instrument_title')";
  await press(`${form}.querySelector(':scope > summary').click()`, 300);
  const bucket = await js("Buckets.of(Store.get(), 'metals')[0]");
  await js(`fill(${form}, t('field_metal'), [''])`); await js(`fill(${form}, t('field_ticker_descr'), ['XPT'])`); // a metal of one's own, not gold or silver of the list
  await js(`fill(${form}, t('col_name'), ['Platinum bar'])`); await js(`fill(${form}, t('col_bucket'), [${q(bucket)}, 'EUR'])`); await js(`fill(${form}, t('field_opening_quantity'), ['2', 'oz'])`); await js(`fill(${form}, t('field_unit_price'), ['900'])`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said8c = await toasts();
  const s8c = await js("({ names: names(), row: rowState('Platinum bar') })");
  check("8. an instrument added by the folded form stands in the table at once, its quantity a field and paid in its own currency", said8c.length === 1 && said8c[0].startsWith("ok | ") && s8c.names.includes("Platinum bar") && Number(s8c.row?.[K.units].input) === 2 && s8c.row[K.paidIn].select === "EUR", [said8c, s8c]);
  check("8. the metal typed by hand has the ticker typed, no price symbol and the ounce", await js("(() => { const a = Store.get().assets.find(x => x.name === 'Platinum bar'); return !!a && a.ticker === 'XPT' && a.price_symbol === '' && a.unit === 'oz' && a.category === 'metals'; })()"));

  // ---------------------------------------------------------------- 9. instruments with transactions (put into the wallet past the page)
  await js(`(() => { const w = Store.get(); const g = w.assets.find(a => a.name === ${q(M2.name)}), p = w.assets.find(a => a.name === 'Platinum bar');
    p.opening_quantity = 0;
    w.transactions.push({ id: 'walk1', date: '2024-05-06', asset_id: g.id, type: 'buy', quantity: 1, price: 2000, fee: 0, note: '' }, { id: 'walk2', date: '2024-05-07', asset_id: p.id, type: 'buy', quantity: 3, price: 900, fee: 0, note: '' });
    mountApp(); })()`); await quiet();
  await tab(ME);
  const s9 = await js(`({ gold: rowState(${q(M2.name)}), bar: rowState('Platinum bar'), text: t('holdings_at_start', { quantity: I18N.number(lang(), ${M2.opening} + 1, 4), units: I18N.number(lang(), ${M2.opening}, 4) }), three: I18N.number(lang(), 3, 4), opens: WalletFile.check(Store.get()).length })`);
  see("9. with transactions", s9);
  check("9. a metal with a purchase among the transactions has its quantity to read, what is held and how much of it was there at the start, and keeps the fields of the day and the amount of that start; one with transactions and nothing at the start has dashes there",
    s9.opens === 0 && s9.gold[K.units] === s9.text && typeof s9.gold[K.bought] === "object" && typeof s9.gold[K.paid] === "object" && s9.bar[K.units] === s9.three && s9.bar[K.bought] === "–" && s9.bar[K.paid] === "–" && s9.bar[K.paidIn] === "–", s9);

  // ---------------------------------------------------------------- 10. cost and gain with figures: a loss, a purchase in another currency, and where they stand
  // The example opened again in a world of its own: the rates of two days of 2023 are stored (zlotys 4 and 5 to the euro, dollars 1.25), 1.2 ounces of gold bought on the
  // first of them for 1000 dollars an ounce (960 euros), 4 ounces of silver bought on it for 100 dollars an ounce (320 euros) against a price of 66 (a loss), and then
  // 1 ounce of gold bought on the second for 4000 zlotys, which is 800 euros at the zloty of that day.
  await js(`(async () => { LocalFile.open = async () => ({ text: ${q(start)}, name: 'cost.json' }); await Store.openLocal(); mountApp(); })()`);
  await waitFor("!!document.querySelector('.shell')"); await quiet();
  const OZ = 1.2; // ounces of gold at the start: a gain of the size of a few thousand euros, as a table of a person holds
  const world = (withPurchase) => js(`(() => { const w = Store.get();
    w.fx_history = { '2023-05-02': { PLN: 4, USD: 1.25 }, '2023-05-10': { PLN: 5, USD: 1.25 } };
    const g = w.assets.find(a => a.name === ${q(M2.name)}), s = w.assets.find(a => a.name === ${q(M1.name)});
    Object.assign(g, { opening_quantity: ${OZ}, bought: '2023-05-02', paid: 1000, paid_currency: 'USD' });
    Object.assign(s, { opening_quantity: 4, bought: '2023-05-02', paid: 100, paid_currency: 'USD' });
    w.transactions = ${withPurchase} ? [{ id: 'cost1', date: '2023-05-10', asset_id: g.id, type: 'buy', quantity: 1, price: 4000, currency: 'PLN', fee: 0, note: '' }] : [];
    mountApp(); })()`);
  const rowsNow = async () => { await tab(ME); return js(`({ gold: rowState(${q(M2.name)}), silver: rowState(${q(M1.name)}), opens: WalletFile.check(Store.get()).length })`); };
  await world(false);
  const fx10 = await js("Store.get().settings.fx.USD");
  const costGold = OZ * 1000 / await rateOf("USD", "2023-05-02"), costSilver = 4 * 100 / await rateOf("USD", "2023-05-02");
  const w10 = await rowsNow();
  see("10. with figures", { gold: [w10.gold[K.worth], w10.gold[K.cost], w10.gold[K.gain]], silver: [w10.silver[K.worth], w10.silver[K.cost], w10.silver[K.gain]] });
  check(`10. a gain: ${OZ} ounces of gold bought for 1000 dollars at 1.25 cost ${r2(costGold)} euros and are worth ${r2(OZ * M2.price / fx10)}: the gain is the difference with its percent of the cost, with a plus`,
    w10.opens === 0 && w10.gold[K.cost] === await money(r2(costGold)) && w10.gold[K.worth] === await money(r2(OZ * M2.price / fx10)) && gainIs(w10.gold[K.gain], OZ * M2.price / fx10, costGold), w10.gold);
  check(`10. a loss: 4 ounces of silver bought for 100 dollars at 1.25 cost ${r2(costSilver)} euros and are worth ${r2(4 * M1.price / fx10)}: the gain is below 0, the amount and the percent with a minus and no plus`,
    w10.silver[K.cost] === await money(r2(costSilver)) && gainIs(w10.silver[K.gain], 4 * M1.price / fx10, costSilver) && !w10.silver[K.gain].startsWith("+") && /[-\u2212]/.test(w10.silver[K.gain]), w10.silver);
  // where they stand: the headers and the cells of the worth, the cost and the gain are inside what the table shows, in the window of 1300 px
  const edges = await js(`(() => { const g = table().querySelector('.edit-grid'), th = [...g.querySelectorAll('thead th')], edge = (el) => Math.round(el.getBoundingClientRect().right);
    const cols = [${K.worth}, ${K.cost}, ${K.gain}];
    return { window: window.innerWidth, visible: Math.round(g.getBoundingClientRect().left + g.clientWidth), heads: cols.map(c => th[c].textContent.trim()), th: cols.map(c => edge(th[c])),
      cells: cols.map(c => [...g.querySelectorAll('tbody tr')].map(r => edge(r.children[c]))).flat(), left: Math.round(g.getBoundingClientRect().left) }; })()`);
  see("10. where the worth, the cost and the gain end, and what the table shows", edges);
  check("10. in a window of 1300 px the worth, the cost and the gain, with figures in all three, are seen in the table without scrolling sideways: the right edge of each header and of each cell is inside what the table shows",
    edges.window === 1300 && q(edges.heads) === q([await T("col_value_base"), await T("col_cost"), await T("col_gain")]) && edges.th.every(x => x <= edges.visible) && edges.cells.every(x => x <= edges.visible), edges);
  // a purchase in another currency raises the cost by its price over the rate of its day: 1 ounce at 4000 zlotys, the zloty at 5 on the 10th, is 800 euros
  await world(true);
  const added = 4000 * 1 / await rateOf("PLN", "2023-05-10");
  const p10 = await rowsNow();
  const tx10 = await js("Store.get().transactions.map(t => [t.date, t.price, t.currency])");
  check(`10. a purchase of 1 ounce for 4000 zlotys on 10.05.2023 raises the cost of the gold by 4000 over the rate of that day (${r2(added)}) to ${r2(costGold + added)}, and its worth by an ounce; the gain is again the worth less the cost`,
    p10.opens === 0 && q(tx10) === q([["2023-05-10", 4000, "PLN"]]) && p10.gold[K.cost] === await money(r2(costGold + added)) && p10.gold[K.worth] === await money(r2((OZ + 1) * M2.price / fx10))
    && gainIs(p10.gold[K.gain], (OZ + 1) * M2.price / fx10, costGold + added) && p10.silver[K.cost] === w10.silver[K.cost], [p10.gold, tx10, added]);
  // with a purchase among the transactions the quantity of the gold says how much there was at the start, and the gain is the longest text of the table:
  // both break to lines, so that the table fits; measured in the page by the lines the text of a cell is set in (a row is as tall as its tallest cell)
  const broken = await js(`(() => { const g = table().querySelector('.edit-grid'), th = [...g.querySelectorAll('thead th')], edge = (el) => Math.round(el.getBoundingClientRect().right);
    const row = [...g.querySelectorAll('tbody tr')].find(r => r.children[0].querySelector('input')?.value === ${q(M2.name)}), h = (c) => { const r = document.createRange(); r.selectNodeContents(row.children[c]); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size; };
    const cols = [${K.worth}, ${K.cost}, ${K.gain}];
    return { quantity: h(${K.units}), cost: h(${K.cost}), gain: h(${K.gain}), visible: Math.round(g.getBoundingClientRect().left + g.clientWidth), ends: cols.map(c => edge(th[c])) }; })()`);
  see("10. the cells of the gold with a purchase: the lines of the quantity, the cost and the gain, and where the worth, the cost and the gain end", broken);
  check("10. the quantity which says how much there was at the start, and the gain with its percent, break to more than one line (the cost's is one), and the worth, the cost and the gain end inside what the table shows",
    broken.cost === 1 && broken.quantity >= 2 && broken.gain >= 2 && broken.ends.every(x => x <= broken.visible), broken);

  check("the wallet at the end would open, and differs from the one at the start", await js("WalletFile.check(Store.get()).length === 0") && await wallet() !== start);
  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));

};
