// .checks/walks/bonds.cjs
//
// The bonds' tab: the history at the top, one table, the details of each bond to unfold (clicked with the mouse at three widths of the window: the page
// stays where it is), its rates typed and what the page then says of its worth, a bond added by the form (the list of types, general ones first and the Polish series marked as
// Polish, a Polish bond by its whole units, a second lot, a general bond in euros and one in dollars), a kind with a fixed rate and one which pays by
// the month, an instrument with no kind, a deletion, the choice of dates, the kind changed in the table, a fraction typed in the table; what was put in is
// drawn in steps, and where some days have no worth (a bond whose prices stored begin after the day it is held) the line of the worth is broken.

"use strict";

module.exports = async function walk(h) {
  const { lang, js, shot, quiet, check, see, state, net, errors, bare, wallet, ms, TODAY, TOMORROW, resize, mouseClick, frame } = h;
  // The example's bond as the tab opens (the history at the very top, one table, the details to unfold), its rates
  // typed in the details and what the page then says of its worth, a bond added by the form (the types, by the
  // units, a second lot, a general bond), a kind with a fixed rate and one which pays by the month, an instrument with no kind, a
  // deletion, the choice of dates, the kind changed in the table. Every number is counted here, apart from the app.
  state.phase = "bonds24";
  const LG = lang;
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
    window.gridRow = (within, name) => within ? [...within.querySelectorAll('.edit-grid tbody tr')].find(r => r.children[0].textContent.trim() === name || r.children[0].querySelector('input')?.value === name) || null : null;
    window.gridNames = (within) => within ? [...within.querySelectorAll('.edit-grid tbody tr')].map(r => r.children[0].querySelector('input')?.value ?? r.children[0].textContent.trim()) : null;
    window.cellsOf = (r) => [...r.children].map(c => { const s = c.querySelector('select'), i = c.querySelector('input'); return s ? { select: s.value, options: [...s.options].map(o => o.value) } : i ? (i.type === 'checkbox' ? { check: i.checked } : { input: i.value }) : c.textContent.trim(); });
    window.rowState = (name) => { const r = gridRow(panel('bonds_title'), name); return r ? cellsOf(r) : null; };
    window.block = (name) => { const p = panel('bond_details_title'); if(!p) return null; const r = [...p.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === name); return r ? r.parentElement : null; };
    window.blocks = () => { const p = panel('bond_details_title'); return p ? [...p.querySelectorAll('row > strong')].filter(s => s.parentElement.querySelector('label.checkbox')).map(s => s.textContent.trim()) : null; };
    window.blockState = (name) => { const b = block(name); if(!b) return null; const body = b.querySelector(':scope > div');
      return { on: b.querySelector('label.checkbox input').checked, label: b.querySelector('.checkbox-label').textContent.trim(), notes: [...body.querySelectorAll('.note')].map(n => n.querySelector('.panel-main')?.textContent.trim()),
        small: [...body.querySelectorAll('small')].map(s => s.textContent.trim()), rows: [...body.querySelectorAll('.edit-grid tbody tr')].map(cellsOf),
        fixed: (() => { const r = rowIn(body, t('field_bond_rate_fixed')); return r ? r.querySelector('input').value : null; })(), save: !!button(t('btn_save_rates'), body) }; };
    window.showBlock = (name, on) => { const i = block(name).querySelector('label.checkbox input'); if(i.checked !== on) i.click(); return i.checked; };
    window.rateInputs = (name) => [...block(name).querySelectorAll('.edit-grid tbody tr')].map(r => r.querySelector('input[type=number]'));
    window.hist = (currency) => { const p = panel('bond_history_title', { currency }); if(!p) return null; const svg = p.querySelector('svg.chart');
      return { metrics: [...p.querySelectorAll('.metric-value')].map(x => x.textContent.trim()), empty: !svg && !p.querySelector('.metric-value') ? p.querySelector('.panel-body').innerText.trim() : null,
        paths: svg ? [...svg.querySelectorAll('path.chart-line')].map(x => { const runs = x.getAttribute('d').split('M').filter(Boolean).map(seg => seg.split('L').map(p => p.trim().split(' ').map(Number))); const flat = (a, b) => Math.abs(a - b) < 0.06; let level = 0, rise = 0, slanted = 0; for(const run of runs) run.forEach((p, k) => { if(!k) return; const o = run[k - 1]; if(flat(p[1], o[1])) level++; else if(flat(p[0], o[0])) rise++; else slanted++; }); return { dash: x.classList.contains('chart-dash'), points: runs.flat().length, runs: runs.length, lone: runs.filter(r => r.length === 1).length, level, rise, slanted }; }) : null,
        legend: [...p.querySelectorAll('.chart-swatch line')].map(l => ({ dash: l.classList.contains('chart-dash'), drawn: getComputedStyle(l).strokeDasharray })),
        names: [...p.querySelectorAll('.chart-legend span[tone]')].map(s => s.textContent.trim()),
        ranges: [...p.querySelectorAll('.range-pick button')].map(b => b.dataset.value), range: p.querySelector('.range-pick button.active')?.dataset.value ?? null }; };
    window.amt = (x, c) => Texts.amount(Store.get(), x, c, 2);
    window.gainText = (g, cost, c) => { const s = g > 0 ? '+' : ''; return s + amt(g, c) + (cost > 0 ? ' (' + s + I18N.percent(lang(), g / cost * 100) + ')' : ''); };
    window.bond = (name) => { const a = Store.get().assets.find(x => x.name === name); return a ? { category: a.category, bucket: a.bucket, currency: a.currency, opening: a.opening_quantity, price: a.price, bought: a.bought, paid: a.paid, maturity: a.maturity, kind: a.bond_kind, rates: a.bond_rates } : null; };
    true`);
  const T = async (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const tab = async (label) => { const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const toasts = async () => { await quiet(); const list = await js("shownToasts()"); await js("(() => { for(const a of [...document.querySelectorAll('.alert')]) if(!a.querySelector('.alert-confirm')) a.querySelector('.alert-close')?.click(); })()"); await quiet(); return list; };
  const press = async (code) => { const r = await js(code); await quiet(); return r; };
  const amt = (x, c = "PLN") => js(`amt(${x}, ${q(c)})`);
  const gainText = (g, cost, c = "PLN") => js(`gainText(${g}, ${cost}, ${q(c)})`);
  // ---- my own count
  const r2 = (x) => Math.round((x + Math.sign(x) * 1e-9) * 100) / 100;
  const days = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
  /** A day some months after another one, for days of the month up to the 28th. */
  const months = (day, n) => { const m = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + n; return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, "0")}-${day.slice(8, 10)}`; };
  const dmy = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
  /** A unit of a bond which adds its interest every year, on a day: the price and what each year begun gave. */
  function adding(bought, rates, on, fixed = false, years = 10) {
    let base = 100; const out = [];
    for(let n = 1; n <= years; n++) {
      const from = months(bought, 12 * (n - 1)), to = months(bought, 12 * n);
      if(from > on) break;
      const rate = (fixed ? rates[0] : rates[n - 1]) ?? null, running = on < to;
      const end = rate === null ? base : base * (1 + rate / 100 * (running ? days(from, on) / days(from, to) : 1));
      out.push({ n, from, to, running, rate, interest: rate === null ? null : r2(r2(end) - r2(base)), price: r2(end) });
      base = end;
    }
    return out;
  }
  const save = "button(t('btn_save_bonds'), panel('bonds_title'))";
  const PLN = { currency: "PLN" };
  const BO = await js("Texts.categoryLabel(Store.get(), 'bonds')");
  const BUCKET = await js("Buckets.of(Store.get(), 'bonds')[0]");
  const E = "EDO0134";
  const start = await wallet();

  // ---------------------------------------------------------------- 1. the tab as it opens
  await tab(BO);
  const tHist = await T("bond_history_title", PLN);
  const o1 = await js("order()");
  const first = await js("(() => { const v = document.querySelector('.view'); const all = [...v.querySelectorAll('.panel, button, details')]; return all[0] === panel('bond_history_title', { currency: 'PLN' }); })()");
  see("1. the tab", o1);
  const want1 = [tHist, null, await T("bonds_title"), await T("bond_details_title"), `${await T("add_bond_title")} (folded)`, `${await T("bond_other_title")} (folded)`, await T("instruments_title"), `${await T("add_instrument_title")} (folded)`, await T("fx_title"), `${await T("add_currency_title")} (folded)`];
  check("1. the tab is, from the top: what was put in and the worth (above everything, the way to the prices too), the bucket, one table of the bonds, their periods, the form of a new bond folded, and folded under their own heading the instruments which are no retail bonds, then the rates",
    first && o1.length === want1.length && want1.every((w, i) => w === null || w === o1[i]), [first, o1, want1]);
  const text1 = await js("document.querySelector('.view').innerText");
  check("1. nothing of the years is left: no panel 'Earned year by year', no button which saves years", !/year by year|rok po roku|ano a ano/i.test(text1) && await js("!button('Save the years') && !button('Zapisz lata') && !button('Guardar os anos')"));

  // ---------------------------------------------------------------- 2. what was put in and the worth
  const h2 = await js("hist('PLN')");
  const list2 = await js("Bonds.history(Store.get(), 'PLN')");
  see("2. the history's panel", { metrics: h2.metrics, paths: h2.paths, legend: h2.legend, names: h2.names, ranges: h2.ranges, range: h2.range, days: list2.length, from: list2[0]?.date });
  check("2. three numbers of today: 1 000 put in (10 units bought for 100), worth 1 100 at the typed price of 110, gain +100 (+10%), in zlotys",
    q(h2.metrics) === q([await amt(1000), await amt(1100), await gainText(100, 1000)]), h2.metrics);
  const labels2 = await js("[...panel('bond_history_title', { currency: 'PLN' }).querySelectorAll('.metric')].map(m => m.querySelector('small')?.textContent.trim())");
  check("2. the three numbers are named the purchase cost, the worth and the gain, not what was put in", labels2.length === 3 && [await T("legend_cost"), await T("legend_value"), await T("market_gain")].every((w, i) => labels2[i].startsWith(w)), labels2);
  check("2. a chart of two lines, the worth drawn through and what was put in dashed, a point for every day from the day the name of the series tells (1 January 2024) to today (the dashed line, in steps, has two for each day but the first)",
    h2.paths.length === 2 && !h2.paths[0].dash && h2.paths[1].dash && list2.length === days("2024-01-01", TODAY) + 1 && list2[0].date === "2024-01-01" && list2[list2.length - 1].date === TODAY && h2.paths[0].points === list2.length && h2.paths[1].points === 2 * list2.length - 1
    && q(h2.names) === q([await T("legend_value"), await T("legend_cost")]), [h2.paths, list2.length]);
  check("2. what was put in is drawn in steps (all level, with no slanting stretch: one purchase, 1000 all along), both lines in one run of points with no single day set apart",
    h2.paths[1].slanted === 0 && h2.paths[1].level === h2.paths[1].points - 1 && h2.paths[1].runs === 1 && h2.paths[0].runs === 1 && h2.paths.every(p => p.lone === 0), h2.paths);
  check("2. with a worth on every day (the bond is counted from its rates) there is no sentence of missing quotes and no button of the prices in the panel", await js("!button(t('btn_prices'), panel('bond_history_title', { currency: 'PLN' }))"));
  check("2. the legend's mark of the dashed line is dashed (3 2), the other's is not", h2.legend.length === 2 && !h2.legend[0].dash && h2.legend[0].drawn === "none" && h2.legend[1].dash && h2.legend[1].drawn.replace(/px/g, "").replace(/,\s*/g, " ") === "3 2", h2.legend);
  check("2. the chart's axis writes no euro: the amounts are zlotys", await js("!panel('bond_history_title', { currency: 'PLN' }).querySelector('svg.chart').textContent.includes('€')"));
  check("2. with the choice of dates the shares have, the seven in order: all (chosen), five years, three years, a year, three months, a month, a week", q(h2.ranges) === q(["all", "five_years", "three_years", "year", "quarter", "month", "week"]) && h2.range === "all", [h2.ranges, h2.range]);

  // ---------------------------------------------------------------- 3. the table
  const KINDS = ["OTS", "ROR", "DOR", "TOS", "COI", "EDO", "ROS", "ROD"];
  const row3 = await js(`rowState(${q(E)})`);
  const head3 = await js("[...panel('bonds_title').querySelectorAll('.edit-grid thead th')].map(x => x.textContent.trim())");
  see("3. the bond's row", row3);
  check("3. one table: name, kind, units, price paid, price, cost, value, gain, value in EUR, delete, then the days of purchase and maturity",
    q(head3) === q([await T("col_name"), await T("col_kind"), await T("col_units"), await T("col_paid"), await T("col_price"), await T("col_cost"), await T("col_value"), await T("col_gain"), await T("col_value_base"), await T("col_delete"), await T("col_bought"), await T("col_maturity")]), head3);
  check("3. the example's bond: its kind chosen from the eight (EDO, as its name says), 10 units, bought for 100 on 1 January 2024, due in 2034, a price to type (110), cost 1 000, worth 1 100, gain +100",
    !!row3 && row3[0].input === E && row3[1].select === "EDO" && q(row3[1].options) === q(["", ...KINDS]) && Number(row3[2].input) === 10 && Number(row3[3].input) === 100 && row3[10].input === "2024-01-01" && row3[11].input === "2034-01-01"
    && Number(row3[4].input) === 110 && row3[5] === await amt(1000) && row3[6] === await amt(1100) && row3[7] === await gainText(100, 1000) && row3[9].check === false, row3);
  // where the table ends in what it shows: measured in the page, in the window of 1300 px the harness gives
  const fitsB = await js(`(() => { const g = panel('bonds_title').querySelector('.edit-grid'), th = [...g.querySelectorAll('thead th')], edge = (el) => Math.round(el.getBoundingClientRect().right);
    const at = (label) => th.findIndex(x => x.textContent.trim() === label), worth = at(t('col_value_base')), del = at(t('col_delete'));
    return { window: window.innerWidth, visible: Math.round(g.getBoundingClientRect().left + g.clientWidth), worth: edge(th[worth]), del: edge(th[del]), cells: [...g.querySelectorAll('tbody tr')].map(r => [edge(r.children[worth]), edge(r.children[del])]), columns: th.length }; })()`);
  see("3. where the bonds' table ends", fitsB);
  check("3. in a window of 1300 px the value in euros and the delete, their headers and the cells of the bond, are seen in the table without scrolling sideways",
    fitsB.window === 1300 && fitsB.columns === 12 && fitsB.worth > 0 && fitsB.worth <= fitsB.visible && fitsB.del <= fitsB.visible && fitsB.cells.every(([w, d]) => w <= fitsB.visible && d <= fitsB.visible), fitsB);

  // ---------------------------------------------------------------- 4. the details, before any rate
  const b4 = await js(`({ names: blocks(), state: blockState(${q(E)}) })`);
  check("4. under the table each bond has a switch 'Show details' (the owner's words in Polish), off, and nothing shown",
    q(b4.names) === q([E]) && b4.state.on === false && b4.state.rows.length === 0 && !b4.state.save && b4.state.label === await T("btn_show_details") && b4.state.label === { en: "Show details", pl: "Pokaż szczegóły", pt: "Mostrar detalhes" }[LG], b4);
  // a click of the mouse on 'Show details' low on a long page: the page does not jump. The kit hides the box of a switch with position: absolute and no offset; where nothing but .shell
  // (fixed, overflow hidden) has a position the box stays where the page first laid it out, and a click which gives it the focus makes the browser scroll .shell to it: the top bar goes
  // up and the footer lands in the middle of the window. A click() from the code gives no such focus, so this clicks with the mouse, at three widths of the window.
  const jumps = [];
  for(const [width, height] of [[1300, 700], [800, 700], [390, 700]]) {
    await resize(width, height); await quiet();
    for(const want of [true, false]) {
      const before = await frame();
      const clicked = await mouseClick(`block(${q(E)}).querySelector('label.checkbox')`);
      jumps.push({ width, want, clicked, on: await js(`blockState(${q(E)}).on`), before, after: await frame() });
    }
  }
  await resize(1300, 1050); await quiet();
  see("4. the mouse on 'Show details'", jumps.map(j => [j.width, j.want, j.on, j.before.shellTop, j.after.shellTop, j.after.content, j.after.topbar, j.after.footer, j.after.height]));
  check("4. a click of the mouse on 'Show details', low on the page, at 1300, 800 and 390 px: the switch goes on and off, the content is scrolled and the page is not: .shell stays at 0, the top bar at the top edge of the window and the footer at its bottom edge",
    jumps.length === 6 && jumps.every(j => j.clicked && j.on === j.want && j.before.kept && j.after.kept && j.before.room > 0 && j.after.content > 0), jumps);

  await press(`showBlock(${q(E)}, true)`, 400);
  const mineE0 = adding("2024-01-01", [], TODAY);
  const begun = mineE0.map(p => p.n).join(", ");
  const s4 = await js(`blockState(${q(E)})`);
  see("4. the details shown", s4);
  const wantRows = async (list, units, typed) => Promise.all(list.map(async (p, i) => [String(p.n), dmy(p.from), dmy(p.to) + (p.running ? " ·" : ""), typed === null ? await js(`I18N.number(lang(), ${p.rate}, 2)`).then(x => p.rate === null ? "–" : x) : { input: typed[i] ?? "" }, p.interest === null ? "–" : await amt(r2(p.interest * units)), await amt(r2(p.price * units))]));
  check(`4. switched on, it lists the periods begun by today (${begun}): from when to when (the running one marked), a field for the rate, nothing earned yet, the worth standing at the nominal; and says that no period has a rate, so the typed price holds`,
    s4.on && q(s4.notes) === q([await T("bond_rates_none", { periods: begun })]) && q(s4.rows) === q(await wantRows(mineE0, 10, [])) && s4.save && s4.fixed === null && s4.small.includes(await T("bond_period_running_help")) && !s4.small.includes(await T("bond_pays_note")), [s4, await wantRows(mineE0, 10, [])]);

  // ---------------------------------------------------------------- 5. two rates typed
  await js(`(() => { const i = rateInputs(${q(E)}); setVal(i[0], '7'); setVal(i[1], '6.5'); })()`);
  await press(`button(t('btn_save_rates'), block(${q(E)})).click()`);
  const said5 = await toasts();
  const mineE = adding("2024-01-01", [7, 6.5], TODAY);
  const priceE = mineE[mineE.length - 1].price, worthE = r2(10 * priceE);
  const s5 = await js(`({ bond: bond(${q(E)}), state: blockState(${q(E)}), row: rowState(${q(E)}), hist: hist('PLN'), opens: WalletFile.check(Store.get()).length, counted: panel('bonds_title').innerText.includes(t('bonds_counted', { count: 1 })), pos: Valuation.positions(Store.get()).find(p => p.name === ${q(E)}).price })`);
  see("5. after two rates", { said5, price: priceE, bond: s5.bond, row: s5.row, metrics: s5.hist.metrics });
  check("5. the rates of the first two years (7 and 6.5) are saved, said in green, and the details stay shown", said5.length === 1 && said5[0] === "ok | " + await T("flash_rates_saved", { name: E }) && q(s5.bond.rates) === "[7,6.5]" && s5.opens === 0 && s5.state.on && s5.state.rows.length === mineE.length, [said5, s5.bond]);
  check(`5. the bond is now counted: a unit is worth 100 x 1.07 x 1.065 = ${priceE} (the third year adds nothing while it has no rate), and the table shows that price to read, not to type, with the worth ${worthE} and the gain after it`,
    priceE === 113.96 && s5.pos === priceE && s5.row[4] === await amt(priceE) && s5.row[6] === await amt(worthE) && s5.row[7] === await gainText(r2(worthE - 1000), 1000) && s5.counted, [s5.row, s5.pos]);
  check("5. the periods say what each year gave for the 10 units (70, then 69.60) and what they were worth at its end; the sentence now names the period which lacks a rate and says the worth is counted only up to it",
    q(s5.state.rows) === q(await wantRows(mineE, 10, ["7", "6.5"])) && q(s5.state.notes) === q([await T("bond_rates_missing", { periods: mineE.filter(p => p.rate === null).map(p => p.n).join(", ") })]), [s5.state, await wantRows(mineE, 10, ["7", "6.5"])]);
  check("5. the three numbers at the top follow: the same 1 000 put in, the new worth and gain", q(s5.hist.metrics) === q([await amt(1000), await amt(worthE), await gainText(r2(worthE - 1000), 1000)]), s5.hist.metrics);
  const list5 = await js("Bonds.history(Store.get(), 'PLN')");
  const at = (list, day) => list.find(p => p.date === day);
  check("5. and the line of the worth is no longer flat: 1 000 on the first day, 1 070 a year later, 1 139.60 at the end of the second year",
    at(list5, "2024-01-01").value === 1000 && at(list5, "2025-01-01").value === 1070 && at(list5, "2026-01-01").value === 1139.6 && at(list5, "2024-07-01").value === r2(10 * r2(100 * (1 + 0.07 * days("2024-01-01", "2024-07-01") / 366))) && list5.every(p => p.invested === 1000),
    [at(list5, "2024-01-01"), at(list5, "2024-07-01"), at(list5, "2025-01-01"), at(list5, "2026-01-01")]);
  await js("document.querySelector('.view').scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`bonds24-top-${LG}.png`);
  await js("panel('bonds_title').scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`bonds24-table-${LG}.png`);

  // ---------------------------------------------------------------- 6. the third rate, and what is refused
  if(mineE.length >= 3) {
    await js(`setVal(rateInputs(${q(E)})[2], '5')`);
    await press(`button(t('btn_save_rates'), block(${q(E)})).click()`);
    const said6 = await toasts();
    const mine3 = adding("2024-01-01", [7, 6.5, 5], TODAY);
    const p3 = mine3[mine3.length - 1].price;
    const s6 = await js(`({ bond: bond(${q(E)}), state: blockState(${q(E)}), row: rowState(${q(E)}) })`);
    see("6. with the third rate", { p3, row: s6.row[4], notes: s6.state.notes });
    check(`6. with the rate of the running year (5) the worth grows by the days of it gone: a unit is ${p3}; no sentence about a missing rate is left`,
      said6.length === 1 && said6[0].startsWith("ok | ") && q(s6.bond.rates) === "[7,6.5,5]" && s6.row[4] === await amt(p3) && s6.row[6] === await amt(r2(10 * p3)) && s6.state.notes.length === 0 && q(s6.state.rows) === q(await wantRows(mine3, 10, ["7", "6.5", "5"])), [s6, await wantRows(mine3, 10, ["7", "6.5", "5"])]);
    const before6 = await wallet();
    await js(`setVal(rateInputs(${q(E)})[0], '')`);
    await press(`button(t('btn_save_rates'), block(${q(E)})).click()`);
    const gap = await toasts();
    // the app's grid brings a number past a column's limit back to the limit as it is typed: 101 cannot be saved from it
    const high = await js(`(() => { const i = rateInputs(${q(E)}); setVal(i[0], '7'); setVal(i[2], '101'); return i[2].value; })()`);
    see("6. refused", [gap, high]);
    check("6. a rate left out before one which is typed is refused in red, naming the bond, and the wallet stays as it was; a rate above 100 typed in the table is brought to 100 as it is typed",
      gap.length === 1 && gap[0] === "err | " + await T("err_bond_rates_gap", { name: E }) && Number(high) === 100 && await wallet() === before6, [gap, high]);
    await js(`setVal(rateInputs(${q(E)})[2], '')`);
    await press(`button(t('btn_save_rates'), block(${q(E)})).click()`); await toasts();
    check("6. the last rate taken out again is saved: an empty one at the end is left out", q(await js(`bond(${q(E)}).rates`)) === "[7,6.5]");
  }

  // the rates of periods which have not begun: put into the wallet past the page, then the begun ones saved from the page
  if(mineE.length === 3) {
    await js(`(() => { const w = Store.get(); Bonds.saveRates(w, w.assets.find(a => a.name === ${q(E)}).id, [7, 6.5, 5, 4.5]); mountApp(); })()`); await quiet();
    await tab(BO);
    const shownStill = await js(`blockState(${q(E)})`);
    await js(`setVal(rateInputs(${q(E)})[2], '5.5')`);
    await press(`button(t('btn_save_rates'), block(${q(E)})).click()`);
    const said6b = await toasts();
    const kept6 = await js(`bond(${q(E)}).rates`);
    see("6. a rate of a period to come", [shownStill.rows.length, said6b, kept6]);
    check("6. a rate the file holds for a period which has not begun (the fourth) has no field yet, and stays when the rates of the periods begun are saved", shownStill.on && shownStill.rows.length === 3 && said6b.length === 1 && said6b[0].startsWith("ok | ") && q(kept6) === "[7,6.5,5.5,4.5]", [shownStill.rows.length, said6b, kept6]);
    await js(`(() => { const w = Store.get(); Bonds.saveRates(w, w.assets.find(a => a.name === ${q(E)}).id, [7, 6.5]); mountApp(); })()`); await quiet();
    await tab(BO);
  }

  // ---------------------------------------------------------------- 7. the form of a new bond
  const form = "fold('add_bond_title')";
  await press(`${form}.querySelector('summary').click()`, 300);
  const GENERIC = ["government", "bill", "linked", "savings", "corporate", "municipal", "other"];
  const typeNames = await js(`(${q(GENERIC)}).map(g => t('bond_type_' + g))`);
  const kindNames = await js("Object.keys(Series.KINDS).map(k => t('bond_kind_' + k.toLowerCase()))");
  const labels = await Promise.all(kindNames.map(name => T("bond_polish_option", { name })));
  const f7 = await js(`(() => { const f = ${form}; const sel = f.querySelector('select'), units = ctrls(f, t('col_units'))[0]; return { open: f.open, types: [...sel.options].map(o => [o.value, o.textContent.trim()]), chosen: sel.value, help: [...f.querySelectorAll('small')].map(s => s.textContent.trim()),
    rows: [...f.querySelectorAll('row > strong')].map(s => s.textContent.trim()), day: ctrls(f, t('col_bought'))[0]?.value, name: ctrls(f, t('col_name'))[0]?.value, currency: ctrls(f, t('col_currency'))[0]?.value, base: Rates.base(Store.get()),
    currencies: [...ctrls(f, t('col_currency'))[0].options].map(o => o.value), units: units ? { step: units.step, min: units.min } : null }; })()`);
  see("7. the form", f7);
  check("7. 'Add a bond' lists the seven general types first, then the eight Polish series, each of them marked as Polish by its option ('Polish bonds: EDO ...'), a general type chosen to begin with",
    f7.open && q(f7.types) === q([...GENERIC.map((g, i) => [g, typeNames[i]]), ...KINDS.map((k, i) => [k, labels[i]])]) && f7.chosen === "government" && f7.types.slice(7).every(([, text]) => text.startsWith({ en: "Polish bonds: ", pl: "Polskie obligacje: ", pt: "Obrigações polacas: " }[LG])) && f7.types.slice(0, 7).every(([, text]) => !/Polish|Polskie|polacas/.test(text)), f7.types);
  check("7. under the choice it says what the type is and, for a general bond, that its price is the one typed; it asks the name (the type's own to begin with), the currency (the wallet's, first), the day of purchase (today), the units (whole, from 1, in steps of 1), the price of a unit and the maturity; no amount, no bucket to choose while there is one, no line of the nominal",
    f7.help.includes(await T("bond_type_government_help")) && f7.help.includes(await T("add_bond_help")) && f7.help.includes(await T("add_bond_generic_help")) && !f7.help.includes(await T("bond_units_nominal", { nominal: 100 }))
    && q(f7.rows) === q([await T("col_kind"), await T("col_name"), await T("col_currency"), await T("col_bought"), await T("col_units"), await T("field_unit_price"), await T("col_maturity")])
    && f7.name === typeNames[0] && f7.currency === f7.base && f7.currencies[0] === f7.base && f7.day === TODAY && f7.units?.step === "1" && f7.units?.min === "1", f7);
  check("7. the sentence of adding does not mention an amount", !f7.help.some(x => /amount|kwot|montante/i.test(x)), f7.help);
  check("7. no row of the form is written as the text null: a row which is none (the line of the nominal of a general type, the bucket where there is one) is left out", !(await js(`${form}.innerText`)).includes("null"), await js(`${form}.innerText`));
  await press(`setVal(${form}.querySelector('select'), 'TOS')`, 250);
  const f7b = await js(`({ help: [...${form}.querySelectorAll('small')].map(s => s.textContent.trim()), rows: [...${form}.querySelectorAll('row > strong')].map(s => s.textContent.trim()), units: ctrls(${form}, t('col_units'))[0].step })`);
  check("7. another type chosen, the sentences under it are that type's (TOS: a fixed rate, the interest added; Polish: counted from its rates); it asks only the day and the units, with the line '1 unit = 100 PLN' (the nominal of the series, from the logic) under the units",
    f7b.help.includes(await T("bond_kind_tos_help")) && !f7b.help.includes(await T("bond_kind_edo_help")) && !f7b.help.includes(await T("bond_type_government_help")) && f7b.help.includes(await T("add_bond_polish_help", { nominal: 100 }))
    && !f7b.help.includes(await T("add_bond_generic_help")) && f7b.help.includes(await T("bond_units_nominal", { nominal: 100 })) && q(f7b.rows) === q([await T("col_kind"), await T("col_bought"), await T("col_units")]) && f7b.units === "1", f7b);
  check("7. nor is any row of the form of a Polish series", !(await js(`${form}.innerText`)).includes("null"), await js(`${form}.innerText`));
  check("7. the line of the nominal reads as the owner's words in each language: 1 unit = 100 PLN, 1 jednostka = 100 zł, 1 unidade = 100 PLN",
    f7b.help.includes({ en: "1 unit = 100 PLN", pl: "1 jednostka = 100 zł", pt: "1 unidade = 100 PLN" }[LG]), f7b.help);

  // ---------------------------------------------------------------- 8. a bond by its units
  const TB = "2023-10-12", TOS = "TOS1026";
  const before8 = await wallet();
  const refuse = async (day, units) => { await js(`fill(${form}, t('col_bought'), [${q(day)}])`); await js(`fill(${form}, t('col_units'), [${q(units)}])`); await press(`button(t('btn_add'), ${form}).click()`); return toasts(); };
  const fraction = await refuse(TB, "2.5"), little = await refuse(TB, "0.5"), none = await refuse(TB, ""), zero = await refuse(TB, "0"), future = await refuse(TOMORROW, "5");
  see("8. refused", [fraction, little, none, zero, future]);
  const field = await T("col_units");
  check("8. units which are a fraction (2.5, 0.5), none, 0, and a day after today are refused in red with their own words; the wallet stays",
    fraction.length === 1 && fraction[0] === "err | " + await T("err_bond_units_whole", { field }) && little.length === 1 && little[0] === fraction[0] && none.length === 1 && none[0].startsWith("err | ") && none[0].includes(field)
    && zero.length === 1 && zero[0] === "err | " + await T("err_bond_positive", { field }) && future.length === 1 && future[0] === "err | " + await T("err_day_future", { field: await T("col_bought") }) && await wallet() === before8, [fraction, little, none, zero, future]);
  await js(`fill(${form}, t('col_bought'), [${q(TB)}])`); await js(`fill(${form}, t('col_units'), ['25'])`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said8 = await toasts();
  const s8 = await js(`({ bond: bond(${q(TOS)}), names: gridNames(panel('bonds_title')), blocks: blocks(), row: rowState(${q(TOS)}), hist: hist('PLN'), first: Bonds.history(Store.get(), 'PLN')[0], opens: WalletFile.check(Store.get()).length, shown: blockState(${q(E)}).on })`);
  see("8. a bond added by its units", [said8, s8.bond, s8.row]);
  check("8. a three-year bond bought on 12 October 2023, 25 units, is added, said in green by its name: TOS1026, after the month and the year it is due; 25 units at 100, in zlotys, in the bonds' bucket, due 12 October 2026, with a price of 100 and no rate",
    said8.length === 1 && said8[0].startsWith("ok | " + await T("flash_bond_added", { name: TOS })) && q(s8.bond) === q({ category: "bonds", bucket: BUCKET, currency: "PLN", opening: 25, price: 100, bought: TB, paid: 100, maturity: "2026-10-12", kind: "TOS", rates: [] }) && s8.opens === 0, [said8, s8.bond]);
  check("8. it stands in the table and among the details (not shown by itself; the first bond's stay shown), worth what was paid; the history now begins on its day and counts 3 500 put in",
    q(s8.names) === q([E, TOS]) && q(s8.blocks) === q([E, TOS]) && s8.shown && s8.row[1].select === "TOS" && Number(s8.row[4].input) === 100 && s8.row[5] === await amt(2500) && s8.row[6] === await amt(2500)
    && s8.first.date === TB && s8.hist.metrics[0] === await amt(3500) && s8.hist.metrics[1] === await amt(r2(worthE + 2500)), [s8.names, s8.blocks, s8.row, s8.first, s8.hist.metrics]);

  // ---------------------------------------------------------------- 9. a kind whose first rate holds to the end
  await press(`showBlock(${q(TOS)}, true)`, 400);
  const mineT0 = adding(TB, [], TODAY, true, 3);
  const s9 = await js(`blockState(${q(TOS)})`);
  see("9. the details of the fixed one", s9);
  check("9. its details have one field, 'Rate for the whole life', and its three years to read; while there is no rate the typed price holds",
    s9.on && s9.fixed === "" && s9.rows.length === mineT0.length && s9.rows.every(r => typeof r[3] === "string") && s9.notes.length === 1 && s9.notes[0] === await T("bond_rates_none", { periods: "1" }) && s9.save, s9);
  const before9 = await wallet();
  await js(`setVal(rowIn(block(${q(TOS)}), t('field_bond_rate_fixed')).querySelector('input'), '101')`);
  await press(`button(t('btn_save_rates'), block(${q(TOS)})).click()`);
  const high9 = await toasts();
  check("9. a rate above 100 in that field is refused in red, naming the bond, and the wallet stays", high9.length === 1 && high9[0].startsWith("err | ") && high9[0].includes(TOS) && await wallet() === before9, high9);
  await js(`setVal(rowIn(block(${q(TOS)}), t('field_bond_rate_fixed')).querySelector('input'), '6')`);
  await press(`button(t('btn_save_rates'), block(${q(TOS)})).click()`);
  const said9 = await toasts();
  const mineT = adding(TB, [6], TODAY, true, 3);
  const priceT = mineT[mineT.length - 1].price;
  const s9b = await js(`({ bond: bond(${q(TOS)}), state: blockState(${q(TOS)}), row: rowState(${q(TOS)}) })`);
  see("9. with its rate", { said9, priceT, state: s9b.state, row: s9b.row });
  check(`9. the one rate (6) is saved and holds in every year: a unit is worth ${priceT}${TODAY >= "2026-10-12" ? " (100 x 1.06 x 1.06 x 1.06, as it is past its maturity)" : ""}, the 25 units ${r2(25 * priceT)}; the years show what each gave`,
    said9.length === 1 && said9[0] === "ok | " + await T("flash_rates_saved", { name: TOS }) && q(s9b.bond.rates) === "[6]" && s9b.state.fixed === "6" && s9b.row[4] === await amt(priceT) && s9b.row[6] === await amt(r2(25 * priceT))
    && q(s9b.state.rows) === q(await wantRows(mineT, 25, null)) && (TODAY < "2026-10-12" || priceT === 119.1), [s9b, await wantRows(mineT, 25, null)]);
  check("9. with its rate entered, the details say nothing of a missing rate", s9b.state.notes.length === 0, s9b.state.notes);

  // ---------------------------------------------------------------- 10. a second lot of the same series
  await press(`${form}.open || ${form}.querySelector('summary').click()`, 300);
  await js(`setVal(${form}.querySelector('select'), 'TOS')`); await js(`fill(${form}, t('col_bought'), [${q(TB)}])`); await js(`fill(${form}, t('col_units'), ['3'])`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said10 = await toasts();
  const TOS2 = `${TOS} (2)`;
  const s10 = await js(`({ bond: bond(${q(TOS2)}), names: gridNames(panel('bonds_title')) })`);
  check("10. the same bond added once more, by its units, is a second lot of its own under a numbered name, TOS1026 (2)", said10.length === 1 && said10[0].startsWith("ok | " + await T("flash_bond_added", { name: TOS2 })) && s10.bond?.opening === 3 && s10.bond.kind === "TOS" && q(s10.names) === q([E, TOS, TOS2]), [said10, s10]);

  // ---------------------------------------------------------------- 11. a kind which pays by the month
  const RB = months(TODAY.slice(0, 8) + "15", -8), ROR = `ROR${months(RB, 12).slice(5, 7)}${months(RB, 12).slice(2, 4)}`;
  await press(`${form}.open || ${form}.querySelector('summary').click()`, 300);
  await js(`setVal(${form}.querySelector('select'), 'ROR')`); await js(`fill(${form}, t('col_bought'), [${q(RB)}])`); await js(`fill(${form}, t('col_units'), ['5'])`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said11 = await toasts();
  await press(`showBlock(${q(ROR)}, true)`, 400);
  const s11 = await js(`blockState(${q(ROR)})`);
  await js(`setVal(rateInputs(${q(ROR)})[0], '6')`);
  await press(`button(t('btn_save_rates'), block(${q(ROR)})).click()`);
  const said11b = await toasts();
  let done = 0; while(months(RB, done + 1) <= TODAY) done++;
  const since = months(RB, done), nextPay = months(RB, done + 1);
  const gathered = r2(0.5 * days(since, TODAY) / days(since, nextPay)), priceR = r2(100 + gathered), earnedR = r2(done * 0.5 + gathered);
  const s11b = await js(`({ bond: bond(${q(ROR)}), state: blockState(${q(ROR)}), row: rowState(${q(ROR)}) })`);
  see("11. the monthly payer", { ROR, RB, done, since, gathered, priceR, earnedR, said11, said11b, state: s11b.state, row: s11b.row });
  check(`11. a one-year bond bought on the 15th eight months ago is named ${ROR}; its details say that the interest is paid to the account and is not in the worth`,
    said11.length === 1 && said11[0].startsWith("ok | " + await T("flash_bond_added", { name: ROR })) && s11.small.includes(await T("bond_pays_note")) && s11.rows.length === 1 && s11.fixed === null, [said11, s11]);
  check(`11. with a rate of 6 a unit pays 0.50 a month: ${done} payments so far, and ${gathered} gathered since the last one (${since}), so a unit is worth ${priceR} and gave ${earnedR}; the 5 units ${r2(5 * priceR)} and ${r2(5 * earnedR)}`,
    said11b.length === 1 && said11b[0].startsWith("ok | ") && q(s11b.bond.rates) === "[6]" && s11b.row[4] === await amt(priceR) && s11b.row[6] === await amt(r2(5 * priceR))
    && q(s11b.state.rows) === q([["1", dmy(RB), dmy(months(RB, 12)) + " ·", { input: "6" }, await amt(r2(5 * earnedR)), await amt(r2(5 * priceR))]]) && s11b.state.notes.length === 0, [s11b.state, s11b.row]);

  // ---------------------------------------------------------------- 12. what is no retail bond
  const other = "fold('bond_other_title')", add = "fold('add_instrument_title')";
  await press(`${other}.querySelector(':scope > summary').click()`, 300);
  const o12 = await js(`({ open: ${other}.open, text: ${other}.innerText.includes(t('bond_other_help', { category: Texts.categoryLabel(Store.get(), 'equities'), tab: t('tab_market') })), listed: gridNames(${other}.querySelector('.panel')), form: !!${add} && ${other}.contains(${add}) })`);
  check("12. the folded part says what it is for and holds the instruments' table and form; none of the bonds with a kind is listed in it", o12.open && o12.text && o12.form && q(o12.listed) === "[]", o12);
  await press(`${add}.querySelector(':scope > summary').click()`, 300);
  await js(`fill(${add}, t('col_name'), ['Bond Fund'])`); await js(`fill(${add}, t('col_bucket'), [${q(BUCKET)}, 'EUR'])`); await js(`fill(${add}, t('field_opening_quantity'), ['4'])`); await js(`fill(${add}, t('field_unit_price'), ['50'])`);
  await press(`button(t('btn_add'), ${add}).click()`);
  const said12 = await toasts();
  const s12 = await js(`({ bond: bond('Bond Fund'), row: rowState('Bond Fund'), blocks: blocks(), listed: gridNames(${other}.querySelector('.panel')), eur: hist('EUR'), tabOrder: order().slice(0, 2) })`);
  await press(`showBlock('Bond Fund', true)`, 400);
  const d12 = await js("blockState('Bond Fund')");
  see("12. an instrument with no kind", [said12, s12, d12]);
  check("12. a bond fund in euros added by that form is among the bonds with no kind to choose (a dash: a kind is of a bond in zlotys), a price to type, and it is the one instrument the folded table lists",
    said12.length === 1 && said12[0].startsWith("ok | ") && s12.bond?.kind === null && s12.row[1] === "–" && Number(s12.row[4].input) === 50 && q(s12.listed) === q(["Bond Fund"]) && s12.blocks.includes("Bond Fund"), [said12, s12]);
  check("12. its details are one sentence: there are none, the kind and the day of purchase are missing; no field, no button", d12.on && q(d12.notes) === q([await T("bond_details_not_pln")]) && d12.rows.length === 0 && !d12.save, d12);
  check("12. its currency has a panel of its own at the top, which says there is no history yet as no day of purchase is known", !!s12.eur && s12.eur.empty !== null && s12.eur.empty.includes(await T("bond_history_empty")) && s12.tabOrder[0] === tHist && s12.tabOrder[1] === await T("bond_history_title", { currency: "EUR" }), [s12.eur, s12.tabOrder]);
  // a day of purchase and no price paid: the cost is not known, and the panel says so in place of zeros
  await js(`(() => { const r = gridRow(panel('bonds_title'), 'Bond Fund'); setVal(r.querySelectorAll('input[type=date]')[0], '2025-02-03'); })()`);
  await press(`${save}.click()`); await toasts();
  const noCost = await js("(() => { const p = panel('bond_history_title', { currency: 'EUR' }); return p ? { metrics: p.querySelectorAll('.metric-value').length, chart: !!p.querySelector('svg.chart'), text: p.innerText } : null; })()");
  see("12. a day and no price paid", noCost);
  check("12. with a day of purchase and no price paid its currency says at the top that no price paid is known, in place of numbers and a chart at zero", !!noCost && noCost.metrics === 0 && !noCost.chart && noCost.text.includes(await T("bond_history_no_cost")), noCost);
  await js(`(() => { const r = gridRow(panel('bonds_title'), 'Bond Fund'); const d = r.querySelectorAll('input[type=date]'); setVal(d[0], '2025-02-03'); setVal(r.querySelectorAll('input[type=number]')[1], '48'); })()`);
  await press(`${save}.click()`);
  const said12b = await toasts();
  const s12b = await js("({ bond: bond('Bond Fund'), state: blockState('Bond Fund'), eur: hist('EUR') })");
  see("12. with its day and price paid", [said12b, s12b.bond, s12b.state.notes, s12b.eur.metrics]);
  check("12. with the day and the price of its purchase typed in the table (saved in green) the sentence says only the kind is missing, and its currency has its three numbers and its chart: 192 put in, worth 200",
    said12b.length === 1 && said12b[0].startsWith("ok | " + await T("flash_bonds_saved")) && s12b.bond.bought === "2025-02-03" && s12b.bond.paid === 48 && q(s12b.state.notes) === q([await T("bond_details_not_pln")])
    && q(s12b.eur.metrics) === q([await amt(192, "EUR"), await amt(200, "EUR"), await gainText(8, 192, "EUR")]) && s12b.eur.paths?.length === 2, [said12b, s12b]);

  // ---------------------------------------------------------------- 13. a bond deleted
  const before13 = await wallet();
  await js(`gridRow(panel('bonds_title'), ${q(TOS2)}).querySelector('input[type=checkbox]').click()`);
  await press(`${save}.click()`);
  const said13 = await toasts();
  check("13. a bond ticked for deletion is not deleted without the confirmation: a warning in yellow, the wallet as it was", said13.length === 1 && said13[0] === "wrn | " + await T("warn_confirm_delete") && await wallet() === before13, said13);
  await js(`(() => { const r = gridRow(panel('bonds_title'), ${q(TOS2)}).querySelector('input[type=checkbox]'); if(!r.checked) r.click(); panel('bonds_title').querySelector('label.checkbox input').click(); })()`);
  await press(`${save}.click()`);
  const said13b = await toasts();
  const s13 = await js(`({ gone: !bond(${q(TOS2)}), names: gridNames(panel('bonds_title')), blocks: blocks(), opens: WalletFile.check(Store.get()).length, shown: [blockState(${q(E)}).on, blockState(${q(TOS)}).on], invested: hist('PLN').metrics[0] })`);
  see("13. after the deletion", [said13b, s13]);
  check("13. confirmed, it is deleted (said in green): gone from the table, the details and what was put in; the others stay, their details shown as they were",
    said13b.length === 1 && said13b[0].startsWith("ok | " + await T("flash_bonds_saved")) && s13.gone && q(s13.names) === q([E, TOS, ROR, "Bond Fund"]) && q(s13.blocks) === q([E, TOS, ROR, "Bond Fund"]) && s13.opens === 0 && s13.shown.every(Boolean) && s13.invested === await amt(4000), [said13b, s13]);

  const sums13 = await js("[...panel('bonds_title').querySelectorAll('.table:not(.edit-grid) tbody tr')].map(r => [...r.children].map(c => c.textContent.trim()))");
  const worth13 = r2(worthE + r2(25 * priceT) + r2(5 * priceR));
  see("13. the sums under the table", [worth13, sums13]);
  check("13. under the table the sums of each currency: the zlotys' cost of 4 000 and their worth by my count, the euros' 192 and 200, and a line of both in EUR",
    sums13.length === 3 && sums13[0][0] === "PLN" && sums13[0][1] === await amt(4000) && sums13[0][2] === await amt(worth13) && sums13[0][3] === await gainText(r2(worth13 - 4000), 4000)
    && sums13[1][0] === "EUR" && sums13[1][1] === await amt(192, "EUR") && sums13[1][2] === await amt(200, "EUR") && sums13[2][0] === await T("bonds_total_base"), sums13);

  // ---------------------------------------------------------------- 13b. a bond of a general type, a Polish one by its units, and a fraction typed in the table
  const GOV = await T("bond_type_government"), MUNI = "Muni USD", EDO10 = `EDO${months(TODAY, 120).slice(5, 7)}${months(TODAY, 120).slice(2, 4)}`;
  const BASEC = await js("Rates.base(Store.get())");
  const DUE5 = months(TODAY.slice(0, 8) + "15", 60);
  await press(`${form}.open || ${form}.querySelector('summary').click()`, 300);
  await js(`setVal(${form}.querySelector('select'), 'government')`);
  await js(`fill(${form}, t('col_currency'), ['EUR'])`); await js(`fill(${form}, t('col_units'), ['3'])`); await js(`fill(${form}, t('field_unit_price'), ['1000'])`); await js(`fill(${form}, t('col_maturity'), [${q(DUE5)}])`);
  const name13 = await js(`ctrls(${form}, t('col_name'))[0].value`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said13g = await toasts();
  const s13g = await js(`({ bond: bond(${q(GOV)}), row: rowState(${q(GOV)}), blocks: blocks(), opens: WalletFile.check(Store.get()).length, eur: hist('EUR'), sums: Bonds.totals(Store.get()).find(s => s.currency === 'EUR') })`);
  see("13b. a general bond", [said13g, s13g.bond, s13g.row, s13g.sums]);
  check("13b. a government bond in euros, 3 units at 1000, due in five years, is added with the name the type gave (said in green): in the bonds' bucket, bought today for the price typed, no kind and no rate",
    BASEC === "EUR" && name13 === GOV && said13g.length === 1 && said13g[0].startsWith("ok | " + await T("flash_bond_added", { name: GOV })) && q(s13g.bond) === q({ category: "bonds", bucket: BUCKET, currency: "EUR", opening: 3, price: 1000, bought: TODAY, paid: 1000, maturity: DUE5, kind: null, rates: [] }) && s13g.opens === 0, [name13, said13g, s13g.bond]);
  check("13b. it is a row of the table (no kind: a dash; a price to type, 1000; cost and worth 3 000), among the details, and in the euros' history: 3 192 put in, 3 200 worth",
    q(s13g.row[1]) === q("–") && Number(s13g.row[4].input) === 1000 && s13g.row[5] === await amt(3000, "EUR") && s13g.row[6] === await amt(3000, "EUR") && s13g.blocks.includes(GOV)
    && q(s13g.eur.metrics) === q([await amt(3192, "EUR"), await amt(3200, "EUR"), await gainText(8, 3192, "EUR")]) && s13g.sums.value === 3200 && s13g.sums.cost === 3192, [s13g.row, s13g.eur.metrics, s13g.sums]);
  await js(`setVal(${form}.querySelector('select'), 'municipal')`);
  await js(`fill(${form}, t('col_name'), [${q(MUNI)}])`); await js(`fill(${form}, t('col_currency'), ['USD'])`); await js(`fill(${form}, t('col_units'), ['2'])`); await js(`fill(${form}, t('field_unit_price'), ['500'])`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said13m = await toasts();
  const s13m = await js(`({ bond: bond(${q(MUNI)}), usd: hist('USD'), sums: Bonds.totals(Store.get()).find(s => s.currency === 'USD'), opens: WalletFile.check(Store.get()).length })`);
  check("13b. a municipal bond in dollars with a name of its own, no maturity, is added and has a currency of its own among the sums and the histories: 2 units at 500 are 1 000 dollars, put in and worth",
    said13m.length === 1 && said13m[0].startsWith("ok | " + await T("flash_bond_added", { name: MUNI })) && q(s13m.bond) === q({ category: "bonds", bucket: BUCKET, currency: "USD", opening: 2, price: 500, bought: TODAY, paid: 500, maturity: null, kind: null, rates: [] })
    && !!s13m.usd && s13m.sums.value === 1000 && s13m.sums.cost === 1000 && s13m.opens === 0, [said13m, s13m.bond, s13m.sums]);
  await js(`setVal(${form}.querySelector('select'), 'EDO')`);
  const f13 = await js(`({ rows: [...${form}.querySelectorAll('row > strong')].map(s => s.textContent.trim()), small: [...${form}.querySelectorAll('small')].map(s => s.textContent.trim()) })`);
  await js(`fill(${form}, t('col_units'), ['10'])`);
  await press(`button(t('btn_add'), ${form}).click()`);
  const said13e = await toasts();
  const s13e = await js(`({ bond: bond(${q(EDO10)}), opens: WalletFile.check(Store.get()).length })`);
  check("13b. a Polish EDO of 10 units, bought today, is added by its units alone, named as its series, with no field of an amount and the line of the nominal under the units; in zlotys at 100, ten years on",
    q(f13.rows) === q([await T("col_kind"), await T("col_bought"), await T("col_units")]) && f13.small.includes(await T("bond_units_nominal", { nominal: 100 })) && said13e.length === 1 && said13e[0].startsWith("ok | " + await T("flash_bond_added", { name: EDO10 }))
    && s13e.bond?.currency === "PLN" && s13e.bond.opening === 10 && s13e.bond.price === 100 && s13e.bond.paid === 100 && s13e.bond.bought === TODAY && s13e.bond.kind === "EDO" && q(s13e.bond.rates) === "[]" && s13e.bond.maturity.slice(0, 7) === months(TODAY, 120).slice(0, 7) && s13e.opens === 0, [f13, said13e, s13e.bond]);
  const before13f = await wallet();
  const step13 = await js(`gridRow(panel('bonds_title'), ${q(E)}).querySelectorAll('input[type=number]')[0].step`);
  await js(`setVal(gridRow(panel('bonds_title'), ${q(E)}).querySelectorAll('input[type=number]')[0], '10.5')`);
  await press(`${save}.click()`);
  const said13f = await toasts();
  const kept13f = await wallet();
  await js(`setVal(gridRow(panel('bonds_title'), ${q(E)}).querySelectorAll('input[type=number]')[0], '10')`);
  check("13b. the units of the table go in steps of 1, and a fraction typed there is refused in red, naming the bond and the column; the wallet stays",
    step13 === "1" && said13f.length === 1 && said13f[0] === "err | " + await T("err_bond_units_whole", { field: `${E} · ${await T("col_units")}` }) && kept13f === before13f, [step13, said13f]);

  // ---------------------------------------------------------------- 14. the choice of dates
  const all14 = await js("hist('PLN')");
  await press("panel('bond_history_title', { currency: 'PLN' }).querySelector('.range-pick button[data-value=year]').click()", 400);
  const year14 = await js("hist('PLN')");
  const axis14 = await js("[...panel('bond_history_title', { currency: 'PLN' }).querySelectorAll('svg.chart text.chart-axis')].filter(x => x.getAttribute('text-anchor') === 'end').map(x => x.textContent.trim())");
  check("14. the ticks of the value axis of a chosen range are written each its own way: no two alike", new Set(axis14).size === axis14.length, axis14);
  await js("document.querySelector('.view').scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`bonds24-year-${LG}.png`);
  await press(`${save}.click()`); await toasts();
  const kept14 = await js("hist('PLN')");
  see("14. the ranges", { all: all14.paths, year: year14.paths, kept: kept14.range });
  check("14. 'a year' chosen draws the last year alone (a point a day, from the whole history's " + all14.paths[0].points + "), and stays chosen when the page is drawn again after a save",
    all14.range === "all" && all14.paths[0].points === days(TB, TODAY) + 1 && year14.range === "year" && year14.paths[0].points >= 365 && year14.paths[0].points <= 368 && year14.paths[1].points === 2 * year14.paths[0].points - 1 && kept14.range === "year" && kept14.paths[0].points === year14.paths[0].points, [all14.paths, year14.paths, kept14.range]);
  await press("panel('bond_history_title', { currency: 'PLN' }).querySelector('.range-pick button[data-value=all]').click()", 400);

  // ---------------------------------------------------------------- 15. the kind changed in the table
  await js(`setVal(gridRow(panel('bonds_title'), ${q(E)}).querySelector('select'), 'COI')`);
  await press(`${save}.click()`);
  const said15 = await toasts();
  const s15 = await js(`({ bond: bond(${q(E)}), row: rowState(${q(E)}), state: blockState(${q(E)}) })`);
  // a yearly payer with the rates 7 and 6.5: the years over are paid out, the running one has no rate: a unit is worth 100
  check("15. the first bond's kind changed to COI in the table keeps its rates (a COI has four) and is counted as one which pays its interest out: a unit is worth 100 again, and the details say the interest is not in the worth",
    said15.length === 1 && said15[0].startsWith("ok | ") && s15.bond.kind === "COI" && q(s15.bond.rates) === "[7,6.5]" && s15.row[1].select === "COI" && s15.row[4] === await amt(100) && s15.state.small.includes(await T("bond_pays_note")), [said15, s15]);
  await js(`setVal(gridRow(panel('bonds_title'), ${q(E)}).querySelector('select'), 'OTS')`);
  await press(`${save}.click()`); await toasts();
  const s15b = await js(`({ bond: bond(${q(E)}), state: blockState(${q(E)}) })`);
  check("15. changed to OTS, which has one rate, it keeps the first alone", s15b.bond.kind === "OTS" && q(s15b.bond.rates) === "[7]" && s15b.state.fixed === "7", s15b);
  await js(`setVal(gridRow(panel('bonds_title'), ${q(E)}).querySelector('select'), 'EDO')`);
  await press(`${save}.click()`); await toasts();
  const s15c = await js(`({ bond: bond(${q(E)}), row: rowState(${q(E)}) })`);
  check("15. and back to EDO it is counted from the one rate left: a unit is worth 107", s15c.bond.kind === "EDO" && q(s15c.bond.rates) === "[7]" && s15c.row[4] === await amt(107), s15c);
  // a bond's name is a field of the table
  await js(`setVal(gridRow(panel('bonds_title'), ${q(TOS)}).children[0].querySelector('input'), '  Trzylatka ')`);
  await press(`${save}.click()`);
  const said17 = await toasts();
  const s17 = await js(`({ old: bond(${q(TOS)}), now: bond('Trzylatka'), names: gridNames(panel('bonds_title')), blocks: blocks(), shown: blockState('Trzylatka')?.on })`);
  see("15. a bond renamed", [said17, s17]);
  check("15. a bond's name is a field of the table: renamed (the spaces at its ends dropped) it is the same bond under the new name in the table and among the details, which stay shown",
    said17.length === 1 && said17[0].startsWith("ok | ") && s17.old === null && s17.now?.kind === "TOS" && s17.names.includes("Trzylatka") && s17.blocks.includes("Trzylatka") && s17.shown === true, [said17, s17]);
  await js("document.querySelector('.view').scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`bonds24-end-${LG}.png`);
  await js("panel('bond_details_title').scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`bonds24-details-${LG}.png`);

  // ---------------------------------------------------------------- 15a. days with no worth: bonds with no rates whose stored prices begin later
  // a bond Plain pa bought on 1.2.2024 whose first price stored is of 1.4.2024, and Plain pb bought on 2.4.2024 whose first is of 20.4.2024: the days from
  // 1 February to 31 March and from 2 to 19 April have no worth (78 of them); 1 April is a day with one between the two, a run of one day
  const gap = JSON.parse(await wallet());
  const plain = (id, bought) => ({ id, name: "Plain " + id, ticker: "", category: "bonds", bucket: BUCKET, currency: "PLN", opening_quantity: 4, bought, paid: 100, price: 105, price_updated: "2026-11-25", target_in_bucket: 0 });
  gap.assets.push(plain("pa", "2024-02-01"), plain("pb", "2024-04-02"));
  gap.prices = { ...gap.prices, pa: { "2024-04-01": [null, 102], "2024-05-01": [null, 103] }, pb: { "2024-04-20": [null, 104] } };
  await js("(async () => { LocalFile.open = async () => ({ text: " + q(JSON.stringify(gap)) + ", name: 'gap.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
  await quiet();
  await tab(BO);
  const days15 = await js("Bonds.history(Store.get(), 'PLN')");
  const blind15 = days15.filter(d => d.value === null).map(d => d.date);
  see("15a. the days of the zlotys with no worth", [days15.length, blind15.length, blind15[0], blind15[blind15.length - 1], days15.find(d => d.date === "2024-04-01"), days15[days15.length - 1]]);
  check("15a. 78 days have no worth, from 1 February to 31 March and from 2 to 19 April 2024; 1 April has one (a price stored of that day), so has the last day, and what was put in is a number on every day",
    blind15.length === 78 && blind15[0] === "2024-02-01" && blind15[blind15.length - 1] === "2024-04-19" && blind15.includes("2024-03-31") && !blind15.includes("2024-04-01") && !blind15.includes("2024-04-20")
    && days15.find(d => d.date === "2024-04-01").value > 0 && days15[days15.length - 1].value > 0 && days15.every(d => typeof d.invested === "number"), [blind15.length, blind15[0], blind15[blind15.length - 1]]);
  const h15 = await js("hist('PLN')");
  see("15a. the chart of the zlotys with days of no worth", h15.paths);
  check("15a. the line of the worth is in three runs, the middle one a single day (1 April), which is drawn as a dot of its own; what was put in is one run in steps, rising on the day of each of the two purchases",
    h15.paths.length === 2 && h15.paths[0].runs === 3 && h15.paths[0].lone === 1 && h15.paths[0].points === days15.length - 78 && h15.paths[1].dash && h15.paths[1].runs === 1 && h15.paths[1].points === 2 * days15.length - 1
    && h15.paths[1].slanted === 0 && h15.paths[1].rise >= 2 && await js("panel('bond_history_title', { currency: 'PLN' }).querySelectorAll('svg.chart circle.chart-dot[r=\"2.5\"]').length") === 1, h15.paths);
  const text15 = await T("gap_quotes", { from: dmy("2024-02-01"), to: dmy("2024-04-19") });
  const note15 = await js("(() => { const p = panel('bond_history_title', { currency: 'PLN' }), n = [...p.querySelectorAll('small')].find(x => x.textContent.trim() === " + q(text15) + "); if(!n) return null; return { below: !!(p.querySelector('svg.chart').compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING), button: [...n.parentElement.querySelectorAll('button')].map(b => b.textContent.trim()), metrics: [...p.querySelectorAll('.metric-value')].map(x => x.textContent.trim()) }; })()");
  see("15a. the sentence under the chart", [text15, note15]);
  check("15a. under the chart the sentence says from 1 February to 19 April 2024 the wallet has no quotes, and that they are downloaded in the price window, with the button of it; the numbers above are those of the last day",
    !!note15 && note15.below && note15.button.length === 1 && note15.button[0].endsWith(await T("btn_prices")) && note15.metrics.length === 3 && note15.metrics.every(x => /[0-9]/.test(x) && !/null|NaN|undefined/.test(x)), note15);
  await js("(() => { const n = [...panel('bond_history_title', { currency: 'PLN' }).querySelectorAll('small')].find(x => x.textContent.trim() === " + q(text15) + "); button(t('btn_prices'), n.parentElement).click(); })()");
  await quiet();
  const window15 = await js("dlg() ? dlgText() : null");
  check("15a. its button opens the price window, and nothing is sent until it is confirmed there", !!window15 && window15.includes(await T("prices_title")) && net.filter(x => x.phase !== "probe").length === 0, window15 && window15.slice(0, 200));
  await js("dlg() && button(t('btn_close'), dlg()) && button(t('btn_close'), dlg()).click()"); await quiet();

  // ---------------------------------------------------------------- 15b. an instrument with no kind of series moved to the shares
  // the wallet is the one of 15a, in which "Bond Fund" (4 units at 50 euros, bought on 3.2.2025 for 48) has no kind of series; its bucket is moved in the folded table
  await tab(BO);
  const EQC = await js("Texts.categoryLabel(Store.get(), 'equities')");
  const EQB = await js("Buckets.of(Store.get(), 'equities')"), BOB = await js("Buckets.of(Store.get(), 'bonds')");
  const hidden = "fold('bond_other_title')", hiddenGrid = `${hidden}.querySelector('.panel')`, fundRow = `gridRow(${hiddenGrid}, 'Bond Fund')`;
  const bucketSelect = (row) => `[...${row}.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === ${q(BUCKET)}))`;
  await press(`${hidden}.querySelector(':scope > summary').click()`, 300);
  const col15b = await js(`(() => { const s = ${bucketSelect(fundRow)}; return s ? { value: s.value, options: [...s.options].map(o => [o.value, o.textContent.trim()]) } : null; })()`);
  const wantOptions = [...BOB.map(b => [b, `${b} (${BO})`]), ...EQB.map(b => [b, `${b} (${EQC})`])];
  const formOptions = await js(`[...ctrls(fold('add_instrument_title'), t('col_bucket'))[0].options].map(o => [o.value, o.textContent.trim()])`);
  see("15b. the Bucket column of the folded table and the bucket of its form", [col15b, formOptions]);
  check("15b. in the folded table the Bucket column lists the buckets of the bonds and then those of the equities, each with its category in brackets, the instrument's own chosen",
    EQB.length >= 2 && !!col15b && col15b.value === BUCKET && q(col15b.options) === q(wantOptions), [col15b, wantOptions]);
  check("15b. the form of a new instrument in the same folded part offers the buckets of the bonds alone, with no category named", q(formOptions) === q(BOB.map(b => [b, b])), formOptions);
  const sum15b = await js("(() => { const s = Valuation.summary(Store.get()); return { eq: s.categories.equities, bo: s.categories.bonds, net: s.net_worth }; })()");
  const target = EQB[EQB.length - 1];
  await js(`setVal(${bucketSelect(fundRow)}, ${q(target)})`);
  await press(`button(t('btn_save_instruments'), ${hiddenGrid}).click()`);
  const said15b = await toasts();
  const movedText = await T("flash_instrument_moved", { name: "Bond Fund", category: EQC }), savedText = await T("flash_instruments_saved");
  const mv15 = await js(`(() => { const a = Store.get().assets.find(x => x.name === 'Bond Fund'), s = Valuation.summary(Store.get());
    return { asset: a ? [a.category, a.bucket, a.target_in_bucket, a.currency, a.opening_quantity, a.price, a.bought, a.paid] : null, eq: s.categories.equities, bo: s.categories.bonds, net: s.net_worth,
      inBonds: gridNames(panel('bonds_title')).includes('Bond Fund'), inHidden: gridNames(${hiddenGrid}).includes('Bond Fund'), blocks: blocks(), eur: hist('EUR'), opens: WalletFile.check(Store.get()).length }; })()`);
  see("15b. after the move", [said15b, mv15]);
  check("15b. one choice and one save moves it: said in green, the save's words and then that it moved to the equities, by name",
    said15b.length === 1 && said15b[0].startsWith("ok | " + savedText) && said15b[0].includes(movedText) && said15b[0].indexOf(savedText) < said15b[0].indexOf(movedText) && mv15.opens === 0, said15b);
  check("15b. it is an instrument of the equities now, in the bucket chosen at 0% of it, with its currency, units, price, day and price paid as they were",
    q(mv15.asset) === q(["equities", target, 0, "EUR", 4, 50, "2025-02-03", 48]), mv15.asset);
  check("15b. it is gone from the bonds' table, from the folded one and from the details; the euros' bonds have 3 000 put in and worth 3 000 (the government bond alone), by my count",
    !mv15.inBonds && !mv15.inHidden && !mv15.blocks.includes("Bond Fund") && q(mv15.eur.metrics) === q([await amt(3000, "EUR"), await amt(3000, "EUR"), await gainText(0, 3000, "EUR")]), [mv15.inBonds, mv15.inHidden, mv15.blocks, mv15.eur.metrics]);
  check("15b. its 200 euros are in the shares now: the equities are worth 200 more, the bonds 200 less, and the net worth is what it was",
    r2(mv15.eq - sum15b.eq) === 200 && r2(sum15b.bo - mv15.bo) === 200 && r2(mv15.net - sum15b.net) === 0, [sum15b, mv15.eq, mv15.bo, mv15.net]);
  await tab(await T("tab_market"));
  const m15b = await js(`(() => { const rows = [...document.querySelectorAll('.view .edit-grid tbody tr')].filter(r => r.children[0].querySelector('input')?.value === 'Bond Fund');
    const s = rows[0] && [...rows[0].querySelectorAll('select')].find(x => [...x.options].some(o => o.value === ${q(target)}));
    return { rows: rows.length, bucket: s ? { value: s.value, options: [...s.options].map(o => [o.value, o.textContent.trim()]) } : null }; })()`);
  see("15b. the instrument in the market's tab", m15b);
  check("15b. the market's tab lists it, in the bucket chosen, and its Bucket column offers the buckets of the equities alone, with no category named (the table of the market moves nothing to another category)",
    m15b.rows === 1 && !!m15b.bucket && m15b.bucket.value === target && q(m15b.bucket.options) === q(EQB.map(b => [b, b])), m15b);
  // a project which keeps no shares: nothing to move to
  const bonly = JSON.parse(await wallet());
  bonly.assets = bonly.assets.filter(a => a.category !== "equities");
  for(const b of Object.keys(bonly.buckets)) if(bonly.buckets[b].category === "equities") delete bonly.buckets[b];
  delete bonly.categories.equities;
  bonly.transactions = bonly.transactions.filter(t => bonly.assets.some(a => a.id === t.asset_id));
  await js("(async () => { LocalFile.open = async () => ({ text: " + q(JSON.stringify(bonly)) + ", name: 'bonly.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
  await quiet();
  await tab(BO);
  await press(`${hidden}.querySelector(':scope > summary').click()`, 300);
  const o15c = await js(`(() => { const r = gridRow(${hiddenGrid}, 'Plain pa'); const s = r && [...r.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === ${q(BUCKET)})); return { names: gridNames(${hiddenGrid}), options: s ? [...s.options].map(o => [o.value, o.textContent.trim()]) : null,
    form: [...ctrls(fold('add_instrument_title'), t('col_bucket'))[0].options].map(o => [o.value, o.textContent.trim()]) }; })()`);
  see("15b. a project with no shares: the folded table", o15c);
  check("15b. in a project which keeps no shares the Bucket column of the folded table lists the buckets of the bonds alone with no category named, and so does the form: no way to move an instrument out of the bonds",
    o15c.names.includes("Plain pa") && q(o15c.options) === q(BOB.map(b => [b, b])) && q(o15c.form) === q(BOB.map(b => [b, b])), o15c);
  await js(`${hidden}.scrollIntoView({ block: 'start' })`); await quiet();
  await shot(`bonds40b-no-shares-${LG}.png`);

  // ---------------------------------------------------------------- 16. elsewhere
  const marks = [];
  for(const label of await js("rail()")) {
    if(label === BO) continue;
    await tab(label);
    for(const m of await js("[...document.querySelectorAll('.view .chart-swatch line')].map(l => ({ dash: l.classList.contains('chart-dash'), drawn: getComputedStyle(l).strokeDasharray }))")) marks.push({ tab: label, ...m });
  }
  see("16. the legends' line marks of the other tabs", marks);
  check("16. in the other tabs too the legend's mark of a dashed line is dashed, and of no other line (" + marks.filter(m => m.dash).length + " dashed marks of " + marks.length + ")",
    marks.some(m => m.dash) && marks.every(m => m.dash ? m.drawn.replace(/px/g, "").replace(/,\s*/g, " ") === "3 2" : m.drawn === "none"), marks);
  await tab(await T("tab_dashboard"));
  const dash = await js("({ errors: document.querySelector('.view').innerText.length > 0, worth: Valuation.summary(Store.get()).categories ? null : null, footer: document.querySelector('footer, .footer')?.textContent ?? '', net: I18N.money(lang(), Valuation.summary(Store.get()).net_worth) })");
  check("16. the dashboard draws, and the footer's net worth is the logic's of the wallet as it now is", dash.errors && dash.footer.includes(dash.net), dash);
  check("the wallet at the end would open, and differs from the one at the start", await js("WalletFile.check(Store.get()).length === 0") && await wallet() !== start);
  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));

};
