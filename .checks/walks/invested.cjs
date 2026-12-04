// .checks/walks/invested.cjs
//
// What was put in against the worth in every category's tab, from the day bought: the opening stock, the chart and its figures, counted in the walk apart from the logic.

"use strict";

module.exports = async function walk(h) {
  const { js, quiet, check, see, state, net, errors, bare, clear, wallet } = h;
  // What was put in against the worth in every category: a wallet of the walk's own (the example with stored prices of its
  // metals, a second bond bought by a transaction, and a history of five days), walked as a person would: the one table of
  // the metals' tab (what was held to begin with: the day, the amount, its refusals and its save), the chart which then
  // appears, a later purchase typed into Transactions with its day, the market's tab (which keeps its opening stock), the
  // bonds' chart and the dashboard's lines. The numbers expected are counted here, apart from the logic.
  state.phase = "invested";
  const q = JSON.stringify;
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title);
    window.titles = () => [...document.querySelectorAll('.view .panel-title')].map(x => x.textContent.trim());
    window.numbers = (root) => [...root.querySelectorAll('input[type=number]')];
    window.type = (input, value) => { if(!input) return 'no input'; input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); return input.value; };
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.press = (label, root) => { const b = button(label, root || document.querySelector('.view')); if(!b) return 'no button'; if(b.disabled) return 'off'; b.click(); return 'pressed'; };
    window.gridOf = (title) => panelOf(title)?.querySelector('.edit-grid') || null;
    window.heads = (grid) => [...grid.querySelectorAll('thead th')].map(h => h.textContent.trim());
    window.cellOf = (title, row, label) => { const g = gridOf(title); return g.querySelectorAll('tbody tr')[row].children[heads(g).indexOf(label)]; };
    window.setCell = (title, row, label, value) => type(cellOf(title, row, label).querySelector('input'), value);
    window.rowsOf = (title) => [...gridOf(title).querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.querySelector('input') ? 'input:' + c.querySelector('input').type + ':' + c.querySelector('input').value : c.textContent.trim()));
    window.cat = (c) => Texts.categoryLabel(Store.get(), c);
    window.lang = () => Texts.lang(Store.get());
    window.asset = (id) => Store.get().assets.find(a => a.id === id);
    window.legendOf = (panel) => [...panel.querySelectorAll('.chart-legend > *')].map(it => it.textContent.trim() + ' [' + [...it.querySelectorAll('svg *')].map(s => s.getAttribute('class')).join(' ') + ']');
    window.rangeOf = (panel) => { const t = panel.querySelector('.toggle'); return t ? ([...t.children].find(b => b.active || b.hasAttribute('active') || b.classList.contains('active'))?.dataset.value ?? 'none marked') : 'no toggle'; };
    true`);
  const tab = async (code) => { const label = await js(code); const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const toasts = async () => { await quiet(300); const list = await js("shownToasts()"); await clear(); return list; };
  const near = (a, b) => Math.abs(a - b) <= 0.011;

  // ---------------------------------------------------------------- the wallet of the probe
  const start = JSON.parse(await wallet());
  const own = JSON.parse(JSON.stringify(start));
  own.settings.fx = { USD: 1.1, PLN: 4.3 };
  own.assets.find(a => a.id === "gold").opening_quantity = 1;
  own.assets.find(a => a.id === "silver").opening_quantity = 5;
  own.assets.push({ id: "coi", name: "COI0528", ticker: "", category: "bonds", bucket: "bonds", currency: "PLN", opening_quantity: 0, price: 104, price_updated: "2026-11-25", target_in_bucket: 0 });
  own.transactions = [{ id: "t1", date: "2024-05-10", asset_id: "coi", type: "buy", quantity: 5, price: 100, fee: 2 },
    { id: "t2", date: "2025-02-03", asset_id: "webg", type: "buy", quantity: 2, price: 12.5, fee: 1 }];
  own.prices = { gold: { "2021-09-14": [null, 1790], "2023-10-12": [null, 1870], "2025-06-02": [null, 3300] },
    silver: { "2019-06-03": [null, 15], "2021-09-14": [null, 23.8], "2023-10-12": [null, 21.9] } };
  own.fx_history = { "2019-06-03": { USD: 1.12, PLN: 4.28 }, "2021-09-14": { USD: 1.18, PLN: 4.55 }, "2023-10-12": { USD: 1.06, PLN: 4.5 } };
  const snap = (date, eq, me, bo, cash) => ({ date, investments: eq + me + bo, cash, house_equity: 500, mortgage: 0, net_worth: eq + me + bo + cash + 500, cat_equities: eq, cat_metals: me, cat_bonds: bo });
  own.history = [snap("2019-06-03", 1500, 67, 0, 400), snap("2021-09-14", 1800, 1620, 0, 600), snap("2023-10-12", 2000, 1870, 0, 800), snap("2024-06-03", 2100, 2300, 350, 900), snap("2026-11-25", 2355, 3700, 372, 1000)];
  const opened = await js("(async () => { LocalFile.open = async () => ({ text: " + q(JSON.stringify(own)) + ", name: 'own.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
  await quiet(); await clear();
  check("the wallet of the probe opens", opened === true, opened);
  const before = await wallet();

  // ---------------------------------------------------------------- 1. the metals' tab before anything is typed
  await tab("cat('metals')");
  let names = await js("titles()");
  const T = async (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const [tHistory, tStock, tInstruments, tEmpty, tHelp] = [await T("market_history_title"), await T("stock_title"), await T("instruments_title"), await T("market_history_empty"), await T("holdings_start_help")];
  see("1. the panels of the metals' tab", names);
  check("1. the metals' tab has the panel of what was put in vs the worth, then the one table of the instruments, and no table of the opening stock",
    names.includes(tHistory) && names.includes(tInstruments) && names.indexOf(tHistory) < names.indexOf(tInstruments) && !names.includes(tStock), names);
  check("1. with no day of a purchase and no transaction the chart's panel says when it appears, in words which name the purchase of the opening stock",
    await js(`panelOf(${q(tHistory)}).textContent.includes(${q(tEmpty)}) && !panelOf(${q(tHistory)}).querySelector('svg.chart, .chart svg')`), await js(`panelOf(${q(tHistory)}).textContent.slice(0, 300)`));
  const heads = await js(`heads(gridOf(${q(tInstruments)}))`);
  const [cName, cQty, cBought, cPaid, cPaidIn] = [await T("col_name"), await T("col_quantity"), await T("col_bought"), await T("col_paid_amount"), await T("col_paid_currency")];
  check("1. the one table has the columns of what was held to begin with: the name, the quantity, the day bought, the amount paid and the currency it was paid in", [cName, cQty, cBought, cPaid, cPaidIn].every(c => heads.includes(c)), heads);
  const iQty = heads.indexOf(cQty);
  const rows0 = await js(`rowsOf(${q(tInstruments)})`);
  see("1. its rows", rows0);
  check("1. it lists the metals held to begin with, the quantity of one without transactions to be typed", rows0.length === 2 && rows0[0][0] === "input:text:Silver" && rows0[1][0] === "input:text:Gold" && rows0.every(r => r[iQty].startsWith("input:number:")), rows0);
  check("1. under it one sentence says that the day, the amount and the quantity are those of the start, and that later purchases go into Transactions", await js(`panelOf(${q(tInstruments)}).textContent.includes(${q(tHelp)})`));

  // ---------------------------------------------------------------- 2. refusals
  const save = await T("btn_save_instruments");
  await js(`setCell(${q(tInstruments)}, 1, ${q(cBought)}, '2099-01-01')`);
  let pressed = await js(`press(${q(save)}, panelOf(${q(tInstruments)}))`);
  let said = await toasts();
  see("2. a day after today", said);
  check("2. a day after today is refused in red, in words which name the instrument and the column, and the wallet stays",
    pressed === "pressed" && said.length === 1 && said[0] === "err | " + await T("err_day_future", { field: `Gold · ${cBought}` }) && await wallet() === before, [pressed, said]);
  // a number below 0 cannot be typed into a table of the app: the cell pulls it back as it is typed (the logic's refusal is held by the suites and by my probe)
  const pulled = [await js(`setCell(${q(tInstruments)}, 1, ${q(cPaid)}, '-5')`), await js(`setCell(${q(tInstruments)}, 0, ${q(cQty)}, '-1')`)];
  see("2. a price and a quantity below 0, as the cells show them after typing", pulled);
  check("2. a price or a quantity below 0 cannot be typed: the table pulls it back to 0", pulled[0] === "0" && pulled[1] === "0" && await wallet() === before, pulled);

  // ---------------------------------------------------------------- 3. the save, and the chart it brings
  await js(`setCell(${q(tInstruments)}, 1, ${q(cBought)}, '2021-09-14'); setCell(${q(tInstruments)}, 1, ${q(cPaid)}, '1500'); setCell(${q(tInstruments)}, 0, ${q(cQty)}, '5'); setCell(${q(tInstruments)}, 0, ${q(cBought)}, '2019-06-03')`);
  pressed = await js(`press(${q(save)}, panelOf(${q(tInstruments)}))`);
  said = await toasts();
  see("3. the save", said);
  const gold = await js("asset('gold')"), silver = await js("asset('silver')");
  check("3. the save is said in green, and the wallet holds the day and the price of the gold and the day of the silver, its price left empty",
    pressed === "pressed" && said.length === 1 && said[0] === "ok | " + await T("flash_instruments_saved") && gold.bought === "2021-09-14" && gold.paid === 1500 && gold.opening_quantity === 1
    && silver.bought === "2019-06-03" && silver.paid === null && silver.opening_quantity === 5, [said, gold.bought, gold.paid, silver.bought, silver.paid]);
  check("3. nothing else of the wallet changed", await js(`(() => { const now = JSON.parse(WalletFile.serialize(Store.get())), was = ${before}; for(const w of [now, was]) { for(const a of w.assets) { delete a.bought; delete a.paid; } delete w.history; } return JSON.stringify(now) === JSON.stringify(was); })()`));
  // my own count: the gold at the price paid, the silver at the price known on its day, each at the rate of its day
  const mine3 = 1 * 1500 / 1.18 + 5 * 15 / 1.12;
  const days3 = await js("WalletHistory.portfolio(Store.get(), 'metals')");
  see("3. the metals' history", days3.map(d => `${d.date} ${d.invested} ${d.value}`));
  check("3. the history begins on the day the silver was bought, the gold joins on its day, and what was put in is my count",
    days3[0].date === "2019-06-03" && near(days3[0].invested, 5 * 15 / 1.12) && days3.some(d => d.date === "2021-09-14" && near(d.invested, mine3)) && near(days3[days3.length - 1].invested, mine3), [mine3, days3[0], days3[days3.length - 1]]);
  const shownMetrics = await js(`[...panelOf(${q(tHistory)}).querySelectorAll('.metric-value')].map(x => x.textContent.trim())`);
  const wantMetrics = await js("(() => { const d = WalletHistory.portfolio(Store.get(), 'metals'), last = d[d.length - 1]; return [I18N.money(lang(), last.invested), I18N.money(lang(), last.value)]; })()");
  see("3. the three numbers of the panel", shownMetrics);
  check("3. the panel now shows what was put in and the worth of today, and a chart of two lines, the one of what was put in dashed and grey",
    shownMetrics.length === 3 && shownMetrics[0] === wantMetrics[0] && shownMetrics[1] === wantMetrics[1]
    && await js(`(() => { const p = panelOf(${q(tHistory)}); return !!p.querySelector('path.chart-line.s-c1') && !!p.querySelector('path.chart-line.s-cn.chart-dash') && p.querySelectorAll('svg path.chart-line').length === 2; })()`), [shownMetrics, wantMetrics]);
  // the range of the chart, kept for each category alone
  await js(`panelOf(${q(tHistory)}).querySelector('.toggle [data-value=year]').click()`); await quiet();
  const rangeMetals = await js(`rangeOf(panelOf(${q(tHistory)}))`);
  await tab("t('tab_market')");
  const rangeMarket = await js(`panelOf(${q(tHistory)}) ? rangeOf(panelOf(${q(tHistory)})) : 'no panel'`);
  names = await js("titles()");
  see("3. the panels of the market's tab", names);
  check("3. the market's tab has the same two panels, the opening stock before the instruments",
    names.includes(tHistory) && names.includes(tStock) && names.indexOf(tStock) < names.indexOf(tInstruments) && names.indexOf(tHistory) < names.indexOf(tStock), names);
  await tab("cat('metals')");
  const rangeBack = await js(`rangeOf(panelOf(${q(tHistory)}))`);
  see("3. the ranges: metals, market, metals again", [rangeMetals, rangeMarket, rangeBack]);
  check("3. a range chosen in the metals' chart stays theirs: the market's chart keeps its own, and the metals' has it on coming back",
    rangeMetals === "year" && rangeBack === "year" && rangeMarket === "all", [rangeMetals, rangeMarket, rangeBack]);

  // ---------------------------------------------------------------- 4. a later purchase, typed into Transactions with its day
  await tab("t('tab_transactions')");
  const TX = "panelOf(t('new_transaction_title'))";
  const typed = await js(`(() => { const p = ${TX}; const s = p.querySelector('select'); s.value = 'gold'; s.dispatchEvent(new Event('change', { bubbles: true }));
    const d = p.querySelector('input[type=date]'); type(d, '2023-10-12'); type(numbers(p)[0], '1'); type(numbers(p)[1], '1870'); type(numbers(p)[2], '0'); return [s.value, d.value, numbers(p).map(n => n.value)]; })()`);
  pressed = await js(`press(t('btn_add_transaction'), ${TX})`);
  said = await toasts();
  see("4. the purchase typed", [typed, said]);
  const gold4 = await js("asset('gold')"), tx4 = await js("Store.get().transactions.filter(x => x.asset_id === 'gold')");
  check("4. a purchase of gold dated 12.10.2023 is taken, and the price of gold of today stays what it was",
    pressed === "pressed" && said.length === 1 && said[0].startsWith("ok | ") && tx4.length === 1 && tx4[0].date === "2023-10-12" && Number(tx4[0].quantity) === 1 && Number(tx4[0].price) === 1870
    && gold4.price === 3789 && gold4.price_updated === "2026-11-25", [said, tx4, gold4.price, gold4.price_updated]);
  const mine4 = mine3 + 1 * 1870 / 1.06;
  const days4 = await js("WalletHistory.portfolio(Store.get(), 'metals')");
  check("4. what was put into the metals grows by that purchase at the rate of its day, from its day on",
    near(days4[days4.length - 1].invested, mine4) && near(days4.find(d => d.date === "2021-09-14").invested, mine3) && near(days4.find(d => d.date === "2023-10-12").invested, mine4), [mine4, days4.map(d => `${d.date} ${d.invested}`)]);
  await tab("cat('metals')");
  const rows4 = await js(`rowsOf(${q(tInstruments)})`);
  check("4. in the table the gold's quantity is now read only, the silver's still typed", rows4.length === 2 && !rows4[1][iQty].startsWith("input:") && rows4[0][iQty].startsWith("input:number:"), rows4);

  // ---------------------------------------------------------------- 5. the bonds' tab
  await tab("cat('bonds')");
  names = await js("titles()");
  see("5. the panels of the bonds' tab", names);
  check("5. the bonds' tab has neither of the two panels: it has its own table", !names.includes(tHistory) && !names.includes(tStock), names);
  // the history of the zlotys, by the day, is held to my count
  const tChart = await T("bond_history_title", { currency: "PLN" });
  const points = await js("Bonds.history(Store.get(), 'PLN')");
  see("5. the days of the zlotys' history", [points.length, points[0], points.find(p => p.date === "2024-05-10"), points[points.length - 1]]);
  // my own count: 10 units of EDO0134 at 100 from 1.2024, 5 of COI0528 bought on 10.5.2024 at 100; today 10 at 110 and 5 at 104
  check("5. the days are my count: 1000 put in from January 2024, 1500 from the day of the second purchase, and today worth 1620",
    points.length > 700 && points[0].date === "2024-01-01" && near(points[0].invested, 1000) && near(points.find(p => p.date === "2024-05-09").invested, 1000) && near(points.find(p => p.date === "2024-05-10").invested, 1500)
    && near(points[points.length - 1].invested, 1500) && near(points[points.length - 1].value, 1620), [points[0], points[points.length - 1]]);
  const chart = await js(`(() => { const p = [...document.querySelectorAll('.view .panel')].find(x => x.textContent.includes(${q(tChart)})); if(!p) return null;
    const svg = [...p.querySelectorAll('svg')].find(s => s.querySelector('path.chart-line')); if(!svg) return { svg: false };
    return { svg: true, lines: [...svg.querySelectorAll('path.chart-line')].map(x => x.getAttribute('class')), text: svg.textContent, legend: legendOf(p) }; })()`);
  see("5. the chart of the zlotys", chart);
  const [lValue, lInvested] = [await T("legend_value"), await T("legend_invested")];
  check("5. the panel of the zlotys has a chart of two lines, and its axis writes no euro",
    !!chart && chart.svg && chart.lines.length === 2 && chart.lines.some(c => c.includes("s-c1")) && chart.lines.some(c => c.includes("s-cn") && c.includes("chart-dash"))
    && !chart.text.includes("€") && chart.legend.some(l => l.startsWith(lValue)) && chart.legend.some(l => l.startsWith(lInvested)), chart);

  // ---------------------------------------------------------------- 6. the dashboard
  await tab("t('tab_dashboard')"); // the dashboard
  const dash = await js(`(() => { const p = panelOf(t('chart_history')); if(!p) return null;
    const stroke = (cls) => { const el = p.querySelector('path.chart-line.' + cls); return el ? getComputedStyle(el).stroke : null; };
    return { legend: legendOf(p), lines: [...p.querySelectorAll('svg path.chart-line')].map(x => x.getAttribute('class')), c5: stroke('s-c5'), c4: stroke('s-c4'), c3: stroke('s-c3'), cn: stroke('s-cn'),
      dash: (() => { const el = p.querySelector('path.chart-line.s-cn'); return el ? getComputedStyle(el).strokeDasharray : null; })() }; })()`);
  see("6. the dashboard's history", dash);
  const [lMetals, lBonds] = [await js("cat('metals')"), await js("cat('bonds')")];
  check("6. the history of the net worth has a line of the bonds in a colour of its own, the line of the metals, and a dashed grey one of what was put in",
    !!dash && dash.legend.some(l => l.startsWith(lBonds) && l.includes("s-c5")) && dash.legend.some(l => l.startsWith(lMetals) && l.includes("s-c4")) && dash.legend.some(l => l.startsWith(lInvested) && l.includes("s-cn") && l.includes("chart-dash"))
    && !!dash.c5 && dash.c5 !== "none" && dash.c5 !== dash.c4 && dash.c5 !== dash.c3 && dash.c5 !== dash.cn && !!dash.dash && dash.dash !== "none", dash);
  const inv = await js("WalletHistory.invested(Store.get())");
  see("6. what was put in on the days of the history", inv);
  // my own count of the steps: on the first day everything held to begin with which has no day of its own; then the gold at
  // the price paid, the purchase of gold typed above, the bond bought in 2024 with its fee, the shares bought in 2025 with theirs
  const steps = [1500 / 1.18, 1870 / 1.06, 5 * 100 / 4.5 + 2, 2 * 12.5 + 1];
  const got = inv.slice(1, 5).map((d, k) => d.invested - inv[k].invested);
  see("6. the steps of what was put in, and my count of them", [got.map(x => Math.round(x * 100) / 100), steps.map(x => Math.round(x * 100) / 100)]);
  check("6. what was put in grows on each day of the history by what was bought since the day before it, at the price paid and the rate of its day",
    inv.length === 6 && inv[0].date === "2019-06-03" && inv[0].invested > 0 && steps.every((s, k) => near(got[k], s)) && near(inv[5].invested, inv[4].invested), [inv, steps]);

  // the colour of each category: the bars of the allocation and the tiles of the composition on the dashboard agree, and no two categories share one
  const looks = await js(`(() => { const cls = (el) => [...el.classList].find(c => /^c[0-9n]$/.test(c)) || null;
    const bars = Object.fromEntries([...document.querySelectorAll('.tbar')].map(b => [b.querySelector('.tbar-label').textContent.replace(' 🔒', '').trim(), cls(b.querySelector('.tbar-plot'))]));
    const tiles = {}; for(const g of document.querySelectorAll('svg.chart-treemap g > g')) { const who = g.querySelector('title')?.textContent.split(' · ')[0]; if(who) tiles[who] = cls(g.querySelector('rect')); }
    return { bars, tiles }; })()`);
  const kinds = [await js("cat('equities')"), lMetals, lBonds];
  see("6. the colours of the categories on the dashboard", looks);
  check("6. on the dashboard each category has a colour of its own, and the bars of the allocation and the tiles of the composition give it the same one",
    kinds.every(k => !!looks.bars[k] && looks.bars[k] === looks.tiles[k]) && new Set(kinds.map(k => looks.bars[k])).size === 3, looks);

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));

};
