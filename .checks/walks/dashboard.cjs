// .checks/walks/dashboard.cjs
//
// The dashboard: the order of its panels (the numbers, the history of the net worth, the allocation beside the composition, the money to put in), the line of the
// home in the history where the project keeps the loan and not where it does not, the legend of the composition, the last panel, "I have money to put in", and the
// buckets' panels which are no longer on it: what the panel shows for an amount (the plan of the calculator, the same rows), the box "emergency fund first", the record
// of the plan, the way to the calculator, a project with no emergency fund and no loan, and every bucket the dashboard used to show found in the tab of its category.

"use strict";

module.exports = async function walk(h) {
  const { js, quiet, check, see, state, net, errors, bare, clear, wallet, shot, resize, mouseClick } = h;
  // On the example (an emergency fund of 800 against a target of 1000, a share of 30% for the prepayment pot) and on a project begun in the page with the cash
  // accounts only. Every text is asked of the page by its key, so the walk runs in each language; the numbers are counted here: of 500, the 200 the
  // fund lacks, then 30% of the remaining 300 for the pot, which are 90, and the rest into the purchases.
  state.phase = "dashboard";
  const q = JSON.stringify;
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title) || null;
    window.titles = () => [...document.querySelectorAll('.view .panel-title')].map(x => x.textContent.trim());
    window.invest = () => panelOf(t('dash_invest_title'));
    window.rowsOf = (p) => [...p.querySelectorAll('table tbody tr')].map(r => [...r.children].map(c => c.textContent.trim()).join(' | '));
    window.setAmount = (p, v) => { const i = p.querySelector('input[type=number]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return i.value; };
    window.notesOf = (p) => [...p.querySelectorAll('.alert, [role=note]')].map(n => n.textContent.trim());
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.cleanTx = (d) => d.transactions.map(x => [x.date, x.asset_id, x.type, x.quantity, x.price, x.fee].join('|'));
    window.cleanLog = (d) => d.cash_log.map(x => [x.date, x.account_id, x.amount].join('|'));
    window.cleanCash = (d) => d.cash.map(a => a.id + ':' + a.amount);
    window.lang = () => Texts.lang(Store.get());
    window.legendOf = (p) => [...p.querySelectorAll('.chart-legend > *')].map(it => ({ text: it.textContent.trim(), cls: [...it.querySelectorAll('svg *')].map(s => s.getAttribute('class')).join(' ') }));
    window.hoverAt = (root, fraction) => { const svg = root.querySelector('svg.chart'), vb = svg.viewBox.baseVal, box = svg.getBoundingClientRect();
      const sx = 56 + fraction * (vb.width - 56 - 12);
      svg.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + sx / vb.width * box.width, clientY: box.top + 40, bubbles: true }));
      const tip = svg.parentElement.querySelector('.chart-tip');
      return tip.hidden ? null : [...tip.querySelectorAll('inline')].map(x => x.textContent.trim()); };
    true`);
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const tab = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const toasts = async () => { await quiet(300); const list = await js("shownToasts()"); await clear(); return list; };
  const near = (a, b) => Math.abs(a - b) <= 0.011;
  const [DASH, CALC, MARKET] = [await T("tab_dashboard"), await T("tab_calculator"), await T("tab_market")];
  const money2 = (v) => js(`I18N.money(lang(), ${v}, 2, Rates.base(Store.get()))`);

  // ---------------------------------------------------------------- 1. the dashboard of the example
  await tab(DASH);
  const titles = await js("titles()");
  const want = [await T("chart_history"), await T("chart_allocation"), await T("chart_composition"), await T("dash_invest_title")];
  see("1. the panels of the dashboard", titles);
  check("1. the dashboard has the history, the allocation, the composition and, last, the panel of the money to put in: no panel of a bucket", JSON.stringify(titles) === JSON.stringify(want), titles);
  const place = await js(`(() => { const m = document.querySelector('.view .metrics'), h = panelOf(t('chart_history')), a = panelOf(t('chart_allocation')), c = panelOf(t('chart_composition')), i = invest();
    const after = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING), top = (x) => x.getBoundingClientRect().top, bottom = (x) => x.getBoundingClientRect().bottom;
    return { metrics: !!m, metricsFirst: after(m, h), historyAbove: bottom(h) <= top(a) + 1 && bottom(h) <= top(c) + 1, investLast: after(a, i) && after(c, i) && after(h, i) }; })()`);
  check("1. the numbers come first, then the history of the net worth above the row of the allocation and the composition, then the money to put in", place.metrics && place.metricsFirst && place.historyAbove && place.investLast, place);
  await shot("dashboard-invest-" + (await js("lang()")) + ".png");

  // every bucket the dashboard showed (one of a category which is bought, with a target above 0 and a worth above 0: counted here from the file) is in a tab of its category
  const buckets = await js(`(() => { const d = Store.get(), pos = Valuation.positions(d);
    return Object.entries(d.buckets).filter(([b, c]) => d.categories[c.category]?.buy && pos.some(p => p.bucket === b && Number(p.target_in_bucket || 0) > 0 && p.value_base > 0)).map(([b, c]) => [b, c.category]); })()`);
  const seenIn = {};
  for(const label of (await js("rail()"))) { await tab(label); for(const title of await js("titles()")) seenIn[title] = (seenIn[title] || []).concat(label); }
  const lost = [];
  for(const [b] of buckets) { const title = await T("chart_bucket", { bucket: b }); if(!seenIn[title]) lost.push(b); }
  see("1. the buckets the dashboard used to show, and where each is now", buckets.map(([b]) => b));
  check("1. every bucket the dashboard used to show is a panel of its category's tab (the market's for the equities)", buckets.length >= 1 && !lost.length, [buckets, lost]);
  await tab(DASH);
  const own1 = await js("titles()"), bucketTitles = [];
  for(const b of await js("Object.keys(Store.get().buckets)")) bucketTitles.push(await T("chart_bucket", { bucket: b }), await T("chart_bucket_composition", { bucket: b }));
  check("1. and no panel of a bucket, of either title, is on the dashboard", !own1.some(x => bucketTitles.includes(x)), own1);

  // ---------------------------------------------------------------- 1b. the line of the home in the history, the legend of the composition
  // The example keeps the loan and has one day of history: four days are put in its place (invented numbers: the home less the loan 0, 20000, 31000.5 and 42222.25, a loan
  // which is another number each day, so that the line of the loan is not taken for it) and the dashboard drawn again.
  const [tHome, tHistory] = [await T("legend_home"), await T("chart_history")];
  const rowsOf1 = (days) => days.map(([date, house, loan], i) => ({ date, investments: 3000 + i * 100, cash: 1000, house_equity: house, mortgage: loan, net_worth: 4000 + i * 100 + house }));
  const days1 = [["2026-09-01", 0, 0], ["2026-10-01", 20000, 180000], ["2026-11-01", 31000.5, 170000], ["2026-12-01", 42222.25, 160000]];
  const history0 = await js("JSON.stringify(Store.get().history)");
  await js(`(() => { Store.get().history = ${q(rowsOf1(days1))}; return true; })()`);
  await tab(CALC); await tab(DASH);
  const home = await js(`(() => { const p = panelOf(t('chart_history')), d = Store.get();
    const probe = document.createElement('i'); document.body.append(probe);
    const colour = (n) => { probe.style.color = 'var(--' + n + ')'; return getComputedStyle(probe).color; };
    const colours = Object.fromEntries(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'cn'].map(n => [n, colour(n)])); probe.remove();
    const line = p.querySelector('svg path.chart-line.s-c6');
    return { kept: Parts.kept(d, 'loan'), legend: legendOf(p), line: !!line, stroke: line ? getComputedStyle(line).stroke : null, colours, tip: hoverAt(p, 1), money: I18N.money(lang(), ${days1.at(-1)[1]}, 0, Rates.base(d)) }; })()`);
  see("1b. the history of the example with four days of a home", home);
  const entry = home.legend.find(l => l.text === tHome);
  check("1b. a project which keeps the loan, whose history has a home, has the line of the home in the legend of the history, named by its text, drawn in the class of its own (c6) and a line of that class in the chart",
    home.kept === true && !!entry && entry.cls.includes("s-c6") && home.line, home);
  check("1b. its colour is one of its own: not none, and not that of any of the six other classes",
    !!home.stroke && home.stroke !== "none" && home.stroke === home.colours.c6 && ["c1", "c2", "c3", "c4", "c5", "cn"].every(n => home.colours[n] !== home.colours.c6), home.colours);
  check("1b. the last value of the line is the home less the loan of the last day of the history, not its loan: the read-out at the right end of the chart names it",
    !!home.tip && home.tip.includes(tHome + ": " + home.money) && !home.tip.some(x => x.startsWith(tHome) && !x.endsWith(home.money)), [home.tip, home.money]);
  // the history of the home, drawn: the first day of 0 is a point of the line, as it was kept
  const homeDays = await js(`(() => { const p = panelOf(t('chart_history')); const el = p.querySelector('svg path.chart-line.s-c6'); return el ? el.getAttribute('d').split(/[ML]/).filter(Boolean).length : 0; })()`);
  check("1b. the line has a point for each of the four days", homeDays === 4, homeDays);
  await shot("dashboard-home-" + (await js("lang()")) + ".png");
  // the same project, the days of its history all with no home (0): there is nothing to draw, so no line and no entry of it in the legend
  await js(`(() => { Store.get().history = ${q(rowsOf1(days1.map(([date]) => [date, 0, 0])))}; return true; })()`);
  await tab(CALC); await tab(DASH);
  const zero = await js(`(() => { const p = panelOf(t('chart_history')); return { kept: Parts.kept(Store.get(), 'loan'), legend: legendOf(p), line: !!p.querySelector('svg path.chart-line.s-c6') }; })()`);
  check("1b. where the project keeps the loan but no day of the history has a home, the line of it is not drawn and the legend has no entry of it, while it has the other lines",
    zero.kept === true && zero.legend.length >= 3 && !zero.line && !zero.legend.some(l => l.text === tHome), zero);

  // the legend of the composition: an entry for each category worth more than 0, in the order and the colour of its tiles, with its share; one worth nothing has none
  await js("(() => { const d = Store.get(); d.categories.empty_cat = { target_pct: 0, buy: false }; return true; })()");
  await tab(CALC); await tab(DASH);
  const values = await js("Valuation.categoryValues(Store.get())");
  const comp = await js(`(() => { const p = panelOf(t('chart_composition')), d = Store.get();
    return { legend: legendOf(p), tiles: [...p.querySelectorAll('svg.chart-treemap rect.chart-tile')].map(r => r.getAttribute('class').split(' ')[0]),
      labels: Object.fromEntries(Object.keys(d.categories).map(c => [c, Texts.categoryLabel(d, c)])), classes: Object.fromEntries(Object.keys(d.categories).map(c => [c, catCls(c)])),
      percents: Object.fromEntries(Object.keys(d.categories).map(c => [c, null])), under: (() => { const l = p.querySelector('.chart-legend'), s = p.querySelector('svg.chart-treemap'); return !!l && !!s && !!(s.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING); })() }; })()`);
  const live = Object.entries(values).filter(([, v]) => v > 0), liveTotal = live.reduce((s, [, v]) => s + v, 0);
  const wantLegend = [];
  for(const [c, v] of live) wantLegend.push({ text: comp.labels[c] + " " + await js(`I18N.percent(lang(), ${v / liveTotal * 100})`), cls: comp.classes[c] });
  see("1b. the legend of the composition", [comp.legend, wantLegend, values]);
  check("1b. the legend of the composition has an entry for each category worth more than 0, no more (one with no value has none, though the wallet has it), in the order of the categories, each with its name and its share of the whole, counted here from the sums of the categories",
    Object.keys(values).includes("empty_cat") && values.empty_cat === 0 && live.length >= 2 && comp.legend.length === live.length && comp.legend.every((l, i) => l.text === wantLegend[i].text), [comp.legend, wantLegend]);
  check("1b. each entry is drawn in the class of its category, the one of its tiles in the chart, and the legend stands under the chart",
    comp.legend.every((l, i) => l.cls.split(' ').includes(wantLegend[i].cls)) && JSON.stringify([...new Set(comp.tiles)]) === JSON.stringify(wantLegend.map(l => l.cls)) && comp.under, [comp.legend, comp.tiles, wantLegend, comp.under]);
  await shot("dashboard-composition-" + (await js("lang()")) + ".png");
  await js("(() => { const d = Store.get(); delete d.categories.empty_cat; d.history = JSON.parse(" + q(history0) + "); return true; })()");
  await tab(CALC); await tab(DASH);

  // ---------------------------------------------------------------- 2. the plan for 500
  await tab(DASH);
  const box = "invest().querySelector('label.checkbox')", boxInput = "invest().querySelector('label.checkbox input')";
  const first = await js("(() => { const p = invest(); return { amount: p.querySelector('input[type=number]').value, ticked: !!p.querySelector('label.checkbox input')?.checked, rows: rowsOf(p) }; })()");
  see("2. the panel as it opens", first);
  check("2. it opens with 500 in the amount and the box of the emergency fund ticked", first.amount === "500" && first.ticked === true, first);
  const plan500 = await js("(() => { const d = Store.get(), p = Plan.contribution(d, 500, true, Number(d.settings.prepay_share_pct)); return { sum: p.lines.reduce((s, l) => s + l.base, 0), lines: p.lines.map(l => [l.kind, l.label, l.base]) }; })()");
  check("2. the table has a row for every line of the plan, the emergency fund first with the 200 it lacks and then the pot with 90 (30% of the 300 left), and the lines add up to the 500",
    first.rows.length === plan500.lines.length && near(plan500.sum, 500) && near(plan500.lines[0][2], 200) && plan500.lines[0][0] === "cash" && near(plan500.lines[1][2], 90)
    && first.rows[0].includes(await money2(200)) && first.rows[1].includes(await money2(90)), [first.rows, plan500]);
  // the same rows as the calculator's for the same amount, the same box and the share of the settings
  await tab(CALC);
  await js("(() => { const p = panelOf(t('calc_title')); const i = p.querySelector('input[type=number]'); i.value = 500; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await quiet();
  const calc = await js("(() => [...document.querySelectorAll('.view table tbody tr')].map(r => [...r.children].map(c => c.textContent.trim()).join(' | ')))()");
  see("2. the calculator's rows for 500", calc);
  check("2. the calculator, for the same 500 and the same data, shows the rows of the panel, cell for cell (the tab of the calculator draws as before: its slider, its chart and its record)",
    JSON.stringify(calc.slice(0, first.rows.length)) === JSON.stringify(first.rows)
    && await js(`!!panelOf(t('chart_before_after')) && !!panelOf(t('calc_record_title')) && panelOf(t('calc_title')).textContent.includes(t('calc_prepay_share'))`), [calc, first.rows]);

  // ---------------------------------------------------------------- 3. the box, with the mouse
  await tab(DASH);
  const clicked = await mouseClick(box);
  const off = await js("(() => { const p = invest(); return { ticked: p.querySelector('label.checkbox input').checked, rows: rowsOf(p) }; })()");
  const planOff = await js("(() => { const d = Store.get(), p = Plan.contribution(d, 500, false, Number(d.settings.prepay_share_pct)); return p.lines.map(l => l.label); })()");
  see("3. the rows without the fund first", off);
  check("3. a click with the mouse on the box takes it off, and the plan is the one with no emergency fund: the pot gets 30% of the 500, 150, and no row of the fund",
    clicked && off.ticked === false && off.rows.length === planOff.length && !planOff.includes("Emergency fund") && off.rows[0].includes(await money2(150)), [clicked, off, planOff]);
  await mouseClick(box);
  check("3. and a second click puts it back: the rows of the first look", JSON.stringify(await js("rowsOf(invest())")) === JSON.stringify(first.rows));
  // the amount: 300 are the 200 of the fund and 100 of which 30 go to the pot
  await js("setAmount(invest(), 300)"); await quiet();
  const rows300 = await js("rowsOf(invest())");
  check("3. an amount typed changes the plan: for 300 the fund gets its 200 and the pot 30", rows300[0].includes(await money2(200)) && rows300[1].includes(await money2(30)), rows300);
  // 100 do not fill the fund (it lacks 200): the plan says so in a note, which the panel shows under the table
  await js("setAmount(invest(), 100)"); await quiet();
  const notes100 = await js("(() => { const d = Store.get(); return Plan.contribution(d, 100, true, Number(d.settings.prepay_share_pct)).notes; })()");
  check("3. for 100, which do not fill the fund, the plan has a note that it is short and the panel shows it under the table", notes100.length === 1 && await js(`invest().textContent.includes(${q(notes100[0])})`) && notes100[0].includes("100"), notes100);
  await js("setAmount(invest(), 500)"); await quiet();

  // ---------------------------------------------------------------- 4. the record
  // the plan recorded is the one of the moment of the click: first for 300 with the box taken off (not what the panel drew at first), then for the 500 it opens with
  const date = await js("Dates.today()");
  const snap = "(() => { const d = Store.get(); return { tx: cleanTx(d), log: cleanLog(d), cash: cleanCash(d) }; })()";
  const record = async (amount, fill) => {
    await js(`setAmount(invest(), ${amount})`); await quiet();
    if(!fill) await mouseClick(box);
    const ticked = await js("invest().querySelector('label.checkbox input').checked");
    const expected = await js(`(() => { const d = WalletFile.parse(WalletFile.serialize(Store.get())), p = Plan.contribution(d, ${amount}, ${fill}, Number(d.settings.prepay_share_pct)); Plan.apply(d, p, ${q(date)});
      return { tx: cleanTx(d), log: cleanLog(d), cash: cleanCash(d), count: d.transactions.length }; })()`);
    const was = await js(snap);
    const pressed = await js(`(() => { const b = [...invest().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_apply_plan'))); if(!b) return 'no button'; b.click(); return 'pressed'; })()`);
    const said = await toasts();
    const now = await js(snap);
    const named = await js(`I18N.money(lang(), ${amount}, 0, Rates.base(Store.get()))`);
    see("4. the record of " + amount + (fill ? "" : " without the fund"), [pressed, said, expected.count, now.tx.length]);
    return { ok: ticked === fill && pressed === "pressed" && JSON.stringify(now) === JSON.stringify({ tx: expected.tx, log: expected.log, cash: expected.cash }) && now.tx.length > was.tx.length
      && said.length === 1 && said[0] === "ok | " + await T("flash_plan_applied", { amount: named }), detail: [ticked, pressed, said, was, now, expected] };
  };
  const r300 = await record(300, false);
  check("4. the button records the plan of the moment of the click, not of the first drawing: after 300 typed and the box taken off with the mouse, the transactions, the movements of the cash and the balances are those Plan.apply gives for that, and the message names the 300", r300.ok, r300.detail);
  check("4. the dashboard is drawn again after it, with the panel at its end, opening again with 500 and the box ticked",
    (await js("titles()")).at(-1) === await T("dash_invest_title") && await js("invest().querySelector('input[type=number]').value === '500' && invest().querySelector('label.checkbox input').checked"));
  const r500 = await record(500, true);
  check("4. and the plan the panel opens with, 500 with the fund first, is recorded as Plan.apply gives it too, the message naming the 500", r500.ok, r500.detail);
  check("4. the dashboard is drawn again after it, with the panel at its end", (await js("titles()")).at(-1) === await T("dash_invest_title"));

  // ---------------------------------------------------------------- 5. the way to the calculator
  const wentTo = await mouseClick(`[...invest().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('dash_invest_more')))`);
  const heading = await js("document.querySelector('.view-title').textContent");
  check("5. the button 'Full calculator' opens the calculator's tab", wentTo && heading === CALC, [wentTo, heading]);

  // ---------------------------------------------------------------- 6. a project with the cash accounts only
  const own = await js(`WalletFile.serialize(Start.fresh(lang(), ["equities"], "EUR", ["cash"]))`);
  await js("(async () => { LocalFile.open = async () => ({ text: " + q(own) + ", name: 'cash-only.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
  await quiet(); await clear();
  await tab(DASH);
  const bare6 = await js("(() => { const p = invest(); return p ? { box: !!p.querySelector('label.checkbox'), rows: rowsOf(p), rail: rail(), titles: titles() } : null; })()");
  see("6. a project with the cash accounts only", bare6);
  check("6. with no emergency fund and no loan the panel is there, with no box of the fund, the plan of 500 with its one line (nothing to buy where the bucket has no instrument: a line to choose one) and no tab of the loan",
    !!bare6 && bare6.box === false && bare6.rows.length === 1 && !bare6.rail.includes(await T("tab_mortgage")) && !bare6.rail.includes(await T("tab_emergency"))
    && bare6.titles.at(-1) === await T("dash_invest_title"), bare6);
  const before6 = await js("JSON.stringify([Store.get().transactions, Store.get().cash])");
  await js(`(() => { const b = [...invest().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_apply_plan'))); b.click(); })()`);
  await toasts();
  check("6. its record, the plan having no purchase to make, adds no transaction and moves no money", await js("JSON.stringify([Store.get().transactions, Store.get().cash])") === before6);
  await clear();
  // the same four days of a home in a project which keeps no loan: the line of the home is not drawn, the legend has what the project keeps; the composition has no category
  // worth anything, so it has no chart and no legend
  await js(`(() => { Store.get().history = ${q(rowsOf1(days1))}; return true; })()`);
  const away6 = (await js("rail()")).find(l => l !== DASH);
  await tab(away6); await tab(DASH);
  const none6 = await js(`(() => { const p = panelOf(t('chart_history')), c = panelOf(t('chart_composition')); return { kept: Parts.kept(Store.get(), 'loan'), legend: legendOf(p), line: !!p.querySelector('svg path.chart-line.s-c6'),
    lines: [...p.querySelectorAll('svg path.chart-line')].length, composition: { empty: !!c.querySelector('.empty'), legend: !!c.querySelector('.chart-legend'), svg: !!c.querySelector('svg.chart') } }; })()`);
  see("6. the history and the composition of a project with no loan", none6);
  check("6. a project which keeps no loan has no line of the home in its history, though the days of the history hold a home: the legend has the net worth, the investments and the cash and no home",
    none6.kept === false && !none6.line && !none6.legend.some(l => l.text === tHome) && none6.legend.length >= 3 && none6.lines === none6.legend.length, none6);
  check("6. and its composition, with no category worth anything, shows the placeholder: no chart and no legend", none6.composition.empty && !none6.composition.legend && !none6.composition.svg, none6.composition);

  // ---------------------------------------------------------------- 7. an account in the plan of investing
  // Equities worth 600 (target 50), bonds worth 100 (30), an account Savings with 100 (20): by hand, of 400 the account gets 140 and the bonds 260, and the account stands
  // at 12.5% of the plan against 20%, which the hints say, 7.5 points below.
  const own7 = await js(`(() => { const d = Start.fresh(lang(), ["equities", "bonds"], "EUR", ["cash"]);
    for(const b of Object.values(d.buckets)) b.target_pct_in_category = 100;
    const put = (id, category, quantity) => d.assets.push(WalletFile.instrument({ id, name: id.toUpperCase(), category, bucket: Buckets.of(d, category)[0], currency: "EUR", price: 10, opening_quantity: quantity, target_in_bucket: 100 }));
    put("world", "equities", 60); put("bondfund", "bonds", 10);
    d.cash.push({ id: "savings", name: "Savings", role: "other", currency: "EUR", amount: 100, in_plan: true, target_pct: 0 });
    Settings.savePlan(d, [{ kind: "category", id: "equities", in_plan: true, target_pct: 50, buy: true }, { kind: "category", id: "bonds", in_plan: true, target_pct: 30, buy: true },
      { kind: "account", id: "savings", in_plan: true, target_pct: 20 }]);
    return WalletFile.serialize(d); })()`);
  await js("(async () => { LocalFile.open = async () => ({ text: " + q(own7) + ", name: 'plan-account.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
  await quiet(); await clear();
  await tab(CALC);
  await js("setAmount(panelOf(t('calc_title')), 400)"); await quiet();
  const calc7 = await js(`(() => ({ rows: [...document.querySelectorAll('.view table tbody tr')].map(r => [...r.children].map(c => c.textContent.trim())),
    chart: [...document.querySelectorAll('.view svg.chart text')].map(x => x.textContent.trim()),
    tips: [...document.querySelectorAll('.view svg.chart title')].map(x => x.textContent.trim()),
    want: ['legend_before', 'legend_after', 'legend_target'].map((k, i) => 'Savings · ' + t(k) + ': ' + I18N.percent(lang(), [12.5, 20, 20][i])) }))()`);
  see("7. the calculator of a wallet with an account in the plan", calc7);
  await shot("dashboard-account-calculator-" + (await js("lang()")) + ".png");
  await resize(390, 900); await quiet();
  await shot("dashboard-account-calculator-narrow-" + (await js("lang()")) + ".png");
  await resize(1300, 1050); await quiet();
  const [kindCash, kindBuy] = [await T("plan_kind_cash"), await T("plan_kind_buy")];
  check("7. the plan of 400 has a line for the account (set aside, Savings, 140), then the purchase of the bonds (260), and no line for the equities, which are on their target",
    calc7.rows.length === 2 && calc7.rows[0][0] === kindCash && calc7.rows[0][1] === "Savings" && calc7.rows[0][3] === await money2(140) && calc7.rows[1][0] === kindBuy && calc7.rows[1][1] === "BONDFUND"
    && calc7.rows[1][3] === await money2(260), calc7.rows);
  check("7. and its chart of the shares before and after names the account beside the two categories", calc7.chart.includes("Savings") && calc7.chart.includes(await js("Texts.categoryLabel(Store.get(), 'bonds')")), calc7.chart);
  check("7. the bars of the account say what it holds before, after and as its target: 12.5% of the plan, then 20%, the target of 20%", calc7.want.every(w => calc7.tips.includes(w)), [calc7.want, calc7.tips]);
  await tab(await T("tab_recommendations"));
  const hint7 = await js(`(() => { const d = Store.get(), vars = { name: 'Savings', current: Texts.num(d, 12.5, 1), diff: Texts.num(d, 7.5, 1) };
    return { title: Texts.tr(d, 'rec_acc_below_t', vars), text: Texts.tr(d, 'rec_acc_drift_x', vars), above: Texts.tr(d, 'rec_acc_above_t', vars),
      notes: [...document.querySelectorAll('.view .note')].map(n => ({ title: n.querySelector('strong')?.textContent.trim() ?? null, text: n.querySelector('span:not(.icon)')?.textContent.trim() ?? null })) }; })()`);
  see("7. the hints", hint7);
  await shot("dashboard-account-hints-" + (await js("lang()")) + ".png");
  check("7. the hints say, once, that the account stands 7.5 points below its target in the plan, in the words of an account, and never that it stands above it",
    hint7.notes.filter(n => n.title === hint7.title && n.text === hint7.text).length === 1 && hint7.notes.every(n => n.title !== hint7.above), hint7);

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));
};
