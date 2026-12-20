// .checks/walks/dashboard.cjs
//
// The dashboard's last panel, "I have money to put in", and the buckets' panels which are no longer on it: what the panel shows for an amount (the
// plan of the calculator, the same rows), the box "emergency fund first", the record of the plan, the way to the calculator, a project with no emergency fund and no
// loan, and every bucket the dashboard used to show found in the tab of its category.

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
  const want = [await T("chart_allocation"), await T("chart_composition"), await T("chart_history"), await T("dash_invest_title")];
  see("1. the panels of the dashboard", titles);
  check("1. the dashboard has the allocation, the composition, the history and, last, the panel of the money to put in: no panel of a bucket", JSON.stringify(titles) === JSON.stringify(want), titles);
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

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));
};
