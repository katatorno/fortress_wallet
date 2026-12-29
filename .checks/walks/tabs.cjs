// .checks/walks/tabs.cjs
//
// The tabs of the categories and the settings which take a category in or out: what each tab holds, on the example and on wallets made of it with every set of its categories,
// and a click of the mouse on every box of every tab, on and off, in a low window and a narrow one, after which the page (the top bar, the footer) has not moved.

"use strict";

const { BUY_PAGE } = require("../buy-page.cjs");

module.exports = async function walk(h) {
  const { js, quiet, shot, check, see, state, errors, inPhase, bare, clear, wallet } = h;
  // The tabs of the categories and the settings which take a category in or out, on the example and on wallets made of
  // it with every set of its categories. Texts are asked of the page by their keys, so the walk runs in every language.
  state.phase = "tabs";
  const KEYS = { inWallet: "col_held", inUse: "err_category_in_use" };
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.heading = () => document.querySelector('.view-title').textContent;
    window.panels = () => [...document.querySelectorAll('.view .panel-title, .view details > summary')].map(e => e.textContent.trim());
    window.viewText = () => document.querySelector('.view').innerText;
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title);
    window.instrumentNames = () => { const p = panelOf(t('instruments_title')); return p ? [...p.querySelectorAll('.edit-grid tbody tr')].map(r => r.querySelector('input').value) : null; };
    window.buyRow = (label) => { const p = panelOf(t('buy_title')); return p ? [...p.querySelectorAll('row')].find(x => buyLabelIs(x.querySelector(':scope > strong')?.textContent.trim() ?? '', label)) || null : null; };
    window.buyBuckets = () => { const r = buyRow(t('col_bucket')); return r ? [...r.querySelectorAll('select')[0].options].map(o => o.textContent) : null; };
    window.setIn = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.columnOf = (grid, label) => [...grid.querySelectorAll('thead th')].findIndex(h => h.textContent.trim() === label);
    window.catGrid = () => panelOf(t('settings_categories_title')).querySelector('.edit-grid');
    window.catRow = (label) => [...catGrid().querySelectorAll('tbody tr')].find(r => r.children[columnOf(catGrid(), t('col_category'))].textContent.trim() === label);
    window.catRows = () => [...catGrid().querySelectorAll('tbody tr')].map(r => [r.children[columnOf(catGrid(), t('col_category'))].textContent.trim(), r.children[columnOf(catGrid(), t('${KEYS.inWallet}'))].querySelector('input').checked]);
    window.setHeld = (label, on) => { const box = catRow(label).children[columnOf(catGrid(), t('${KEYS.inWallet}'))].querySelector('input'); if(box.checked !== on) box.click(); return box.checked; };
    window.saveSettings = () => button(t('btn_save_settings')).click();
    window.saveInstruments = () => [...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('btn_save_instruments'))).click();
    window.deleteInstruments = (names) => { const p = panelOf(t('instruments_title')); for(const r of p.querySelectorAll('.edit-grid tbody tr')) if(names.includes(r.querySelector('input').value)) { const boxes = r.querySelectorAll('input[type=checkbox]'); boxes[boxes.length - 1].click(); }
      p.querySelector('.checkbox-input').click(); saveInstruments(); };
    true`);
  const TXT = await js(`({ dashboard: t('tab_dashboard'), market: t('tab_market'), metals: t('cat_metals'), bonds: t('cat_bonds'), equities: t('cat_equities'), cash: t('tab_cash'), emergency: t('tab_emergency'), fundStatus: t('fund_status_title'), fundBudget: t('fund_budget_title'), fundAccounts: t('fund_accounts_title'), cashTitle: t('cash_title'), addAccount: t('add_account_title'), transactions: t('tab_transactions'),
    calculator: t('tab_calculator'), mortgage: t('tab_mortgage'), recommendations: t('tab_recommendations'), settings: t('tab_settings'), privacy: t('tab_privacy'), errView: t('err_view'),
    fx: t('fx_title'), prices: t('btn_prices'), instruments: t('instruments_title'), other: t('tab_other'), saved: t('flash_settings_saved'), plus: t('add_part_title') })`);
  const fixed = [TXT.cash, TXT.emergency, TXT.transactions, TXT.calculator, TXT.mortgage, TXT.recommendations, TXT.settings, TXT.privacy];
  // the plus ends the rail while the wallet lacks a category the app knows: Add to the project
  const plusFor = (set) => set.length < 3 ? [TXT.plus] : [];
  const tabOf = { equities: TXT.market, metals: TXT.metals, bonds: TXT.bonds };
  const toastsNow = async (color) => await js(`toasts('${color}')`);
  /** Every tab opened in turn: its heading, what it holds, and whether it drew. */
  async function visited() {
    const out = [];
    for(const label of (await js("rail()")).filter(l => l !== TXT.plus)) { // the plus is no view: a click on it opens a window
      await js(`openTab(${JSON.stringify(label)})`); await quiet();
      out.push({ label, heading: await js("heading()"), panels: await js("panels()"), broke: (await js("viewText()")).includes(TXT.errView), instruments: await js("instrumentNames()"),
        hasPrices: await js("!!button(t('btn_prices'), document.querySelector('.view'))"), hasRates: (await js("panels()")).includes(TXT.fx) });
    }
    return out;
  }

  // ---- A. the example: three categories
  const example = JSON.parse(await wallet());
  const railA = await js("rail()");
  see("A. the rail of the example", railA);
  const allA = await visited();
  for(const v of allA) see(`A. ${v.label}`, { panels: v.panels, instruments: v.instruments, prices: v.hasPrices, rates: v.hasRates });
  await js(`openTab(${JSON.stringify(TXT.metals)})`); await quiet(); await shot("tabs-metals.png"); await js(`openTab(${JSON.stringify(TXT.bonds)})`); await quiet(); await shot("tabs-bonds.png");
  check("every tab of the example draws, under its own heading, and no error is logged", allA.every(v => !v.broke && v.heading === v.label) && !errors.length, [allA.filter(v => v.broke || v.heading !== v.label).map(v => v.label), errors]);
  check("the rail: the dashboard, a tab for each category in the wallet's order (equities on the market), then the others", JSON.stringify(railA) === JSON.stringify([TXT.dashboard, TXT.market, TXT.metals, TXT.bonds, ...fixed]), railA);
  // the accounts of the example lie in the tab of their part: the emergency fund's in its own, the others in the cash tab, none in both
  const emergencyA = allA.find(v => v.label === TXT.emergency), cashA = allA.find(v => v.label === TXT.cash);
  const accountsIn = async (label, title) => { await js(`openTab(${JSON.stringify(label)})`); await quiet(); return js(`(() => { const p = panelOf(t(${JSON.stringify(title)})); return p ? [...p.querySelectorAll('.edit-grid tbody tr')].map(r => r.children[0].querySelector('input').value) : null; })()`); };
  const fundNames = await accountsIn(TXT.emergency, "fund_accounts_title"), cashNames = await accountsIn(TXT.cash, "cash_title");
  check("the tab of the emergency fund holds, in order, where the fund stands, its budget, the table of its accounts (the example's emergency account) and the form of a new one; the cash tab holds the table of the other accounts and the form of a new one, and nothing of the fund",
    !!emergencyA && !!cashA && JSON.stringify(emergencyA.panels.slice(0, 3)) === JSON.stringify([TXT.fundStatus, TXT.fundBudget, TXT.fundAccounts]) && emergencyA.panels.length === 4 && emergencyA.panels[3].endsWith(TXT.addAccount)
    && cashA.panels[0] === TXT.cashTitle && cashA.panels.length === 2 && cashA.panels[1].endsWith(TXT.addAccount)
    && JSON.stringify(fundNames) === JSON.stringify(example.cash.filter(a => a.role === "emergency").map(a => a.name))
    && JSON.stringify(cashNames) === JSON.stringify(example.cash.filter(a => a.role !== "emergency").map(a => a.name)) && fundNames.length > 0 && cashNames.length > 0,
    [emergencyA?.panels, cashA?.panels, fundNames, cashNames]);
  const names = (c) => example.assets.filter(a => a.category === c).map(a => a.name);
  const tab = (label) => allA.find(v => v.label === label) || {};
  check("each category's tab lists that category's instruments and no other", JSON.stringify(tab(TXT.metals).instruments) === JSON.stringify(names("metals")) && JSON.stringify(tab(TXT.bonds).instruments) === "[]"
    && JSON.stringify(tab(TXT.market).instruments) === JSON.stringify(names("equities")) && names("metals").length === 2 && names("bonds").length === 1,
    [tab(TXT.metals).instruments, tab(TXT.bonds).instruments]);
  check("each category's tab has the way to the price window and the exchange rates; no other tab has them", allA.every(v => [TXT.market, TXT.metals, TXT.bonds].includes(v.label) === (v.hasPrices && v.hasRates)
    && (v.hasPrices === v.hasRates)), allA.map(v => [v.label, v.hasPrices, v.hasRates]));
  // no name of a row of a form is cut, at the width of a screen: the kit cuts a text of a share of a row with "…", the app lets such a name wrap
  const cut = [];
  let names7 = 0;
  for(const label of (await js("rail()")).filter(l => l !== TXT.plus)) {
    await js(`openTab(${JSON.stringify(label)})`); await quiet();
    const found = await js(`(() => { document.querySelectorAll('.view details').forEach(d => { d.open = true; });
      return [...document.querySelectorAll('.view row > strong[flex]')].filter(el => el.offsetParent).map(el => { const r = document.createRange(); r.selectNodeContents(el);
        return [el.textContent.trim(), r.getBoundingClientRect().width > el.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1]; }); })()`);
    names7 += found.length;
    cut.push(...found.filter(x => x[1]).map(x => `${label}: ${x[0]}`));
  }
  check("no name of a row of a form is cut in any tab of the example, the folds open: a name too long for its column wraps", names7 > 30 && cut.length === 0, { names: names7, cut });
  await js(BUY_PAGE);
  await js(`openTab(${JSON.stringify(TXT.market)})`); await quiet();
  await js("buyManual('Probe paper', 'EUR')"); await quiet();
  check("a category's tab offers only its own buckets for a new paper (the shares' tab: the buckets of the equities)", JSON.stringify(await js("buyBuckets()")) === JSON.stringify(Object.keys(example.buckets).filter(b => example.buckets[b].category === "equities")), await js("buyBuckets()"));
  await js(`openTab(${JSON.stringify(TXT.bonds)})`); await quiet();
  check("the bonds' tab has no form of a purchase (its bonds are added by its own form)", await js("!panelOf(t('buy_title'))"));
  await js("button(t('btn_prices'), document.querySelector('.view')).click()"); await quiet();
  check("the price window opens from there, and opening it sends nothing", !!(await js("dlg() && dlgText().length > 50")) && inPhase("tabs").length === 0, inPhase("tabs").map(bare));
  await js("button(t('btn_close'), dlg()).click()"); await quiet();

  // ---- A2. a click of the mouse on every box of every tab: the page does not jump
  // The kit hides the input of a box with position: absolute and no offset, so where .content has no position of its own it lies where the page first laid it out, far below a long tab;
  // a click which gives it the focus makes the browser scroll .shell (fixed, overflow hidden) to it, and the top bar goes up and the footer lands in the middle of the window.
  // click() from the code gives no focus, so each box is clicked with the mouse, on, and again off, in a low window (the tabs scroll) and in a narrow one.
  let clicks = 0;
  const jumped = [];
  for(const [width, height] of [[1300, 700], [390, 700]]) {
    await h.resize(width, height); await quiet();
    for(const label of (await js("rail()")).filter(l => l !== TXT.plus)) {
      await js(`openTab(${JSON.stringify(label)})`); await quiet();
      const count = await js("document.querySelectorAll('.view label.checkbox').length");
      for(let i = 0; i < count; i++) {
        for(const second of [false, true]) {
          const hit = await h.mouseClick(`document.querySelectorAll('.view label.checkbox')[${i}]`);
          const f = await h.frame();
          clicks++;
          if(!hit || !f.kept) jumped.push({ width, tab: label, box: i, second, hit, f });
        }
      }
    }
  }
  await h.resize(1300, 1050); await quiet();
  see("A2. the mouse on every box of every tab", { clicks, jumped: jumped.length });
  check(`a click of the mouse on each of the boxes of every tab, on and off, in windows 1300 and 390 px wide (${clicks} clicks): .shell does not scroll, the top bar stays at the top edge and the footer at the bottom edge of the window`, clicks >= 40 && jumped.length === 0, jumped.slice(0, 3));
  await js(`openTab(${JSON.stringify(TXT.dashboard)})`); await quiet();

  // ---- B. a category which holds an instrument cannot be taken out
  state.phase = "settings";
  await js(`openTab(${JSON.stringify(TXT.settings)})`); await quiet();
  see("B. the table of categories", await js("catRows()"));
  await shot("20-settings.png");
  await js(`setHeld(${JSON.stringify(TXT.bonds)}, false); saveSettings()`); await quiet();
  const refusedB = await toastsNow("err");
  see("B. refused with", refusedB);
  check("taking out a category which holds an instrument is refused, in words which name it, and nothing changes", refusedB.length === 1 && refusedB[0].includes(TXT.bonds) && refusedB[0] !== KEYS.inUse
    && JSON.stringify(await js("rail()")) === JSON.stringify(railA) && await wallet() === JSON.stringify(example, null, 2) + "\n", [refusedB, await js("rail()")]);
  await clear();

  // ---- C. its instrument deleted, it goes, with its bucket and its tab
  await js(`openTab(${JSON.stringify(TXT.bonds)})`); await quiet();
  // tranche 24: a bond with a kind of series is in the bonds' own table alone, and is deleted there
  await js(`(() => { const p = [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('bonds_title'));
    for(const r of p.querySelectorAll('.edit-grid tbody tr')) r.querySelector('input[type=checkbox]').click(); p.querySelector('label.checkbox input').click(); button(t('btn_save_bonds'), p).click(); })()`); await quiet(); await clear();
  await js(`openTab(${JSON.stringify(TXT.settings)})`); await quiet();
  await js(`setHeld(${JSON.stringify(TXT.bonds)}, false); saveSettings()`); await quiet();
  const afterC = JSON.parse(await wallet());
  see("C. said", await toastsNow("ok"));
  see("C. the rail", await js("rail()"));
  check("taken out: its tab is gone, the settings stay open, and the wallet has neither the category nor its bucket", JSON.stringify(await js("rail()")) === JSON.stringify([TXT.dashboard, TXT.market, TXT.metals, ...fixed, ...plusFor([1, 2])])
    && await js("heading()") === TXT.settings && JSON.stringify(Object.keys(afterC.categories)) === JSON.stringify(["equities", "metals"]) && !Object.values(afterC.buckets).some(b => b.category === "bonds")
    && afterC.categories.equities.target_pct === 83 && afterC.categories.metals.target_pct === 17 && (await toastsNow("ok")).includes(TXT.saved), [await js("rail()"), afterC.categories, afterC.buckets]); // the targets of the two left, 75 and 15, brought back to 100: 83 and 17 by the largest remainder
  check("the table offers it again, not ticked", JSON.stringify((await js("catRows()")).map(r => [r[0], r[1]])) === JSON.stringify([[TXT.equities, true], [TXT.metals, true], [TXT.bonds, false]]), await js("catRows()"));
  await clear();
  // the targets and the buying of a category are no longer set here: the table is the category and whether the wallet has it, and the plan is set in the panel "My plan" (walk `plan`)
  check("the table of the categories in the settings has two columns, the category and whether it is in the wallet, and no field to type a number in: the targets are set in the plan", await js(`(() => { const g = catGrid(); return JSON.stringify([...g.querySelectorAll('thead th')].map(h => h.textContent.trim())) === JSON.stringify([t('col_category'), t('${KEYS.inWallet}')]) && !g.querySelector('input[type=number]'); })()`), await js("[...catGrid().querySelectorAll('thead th')].map(h => h.textContent.trim())"));
  await clear();

  // ---- D. the metals go and the bonds come in one save; then the metals come back, last
  await js(`openTab(${JSON.stringify(TXT.metals)})`); await quiet();
  await js(`deleteInstruments(${JSON.stringify(example.assets.filter(a => a.category === "metals").map(a => a.name))})`); await quiet(); await clear();
  await js(`openTab(${JSON.stringify(TXT.settings)})`); await quiet();
  await js(`setHeld(${JSON.stringify(TXT.metals)}, false); setHeld(${JSON.stringify(TXT.bonds)}, true); saveSettings()`); await quiet(); await clear();
  const afterD1 = JSON.parse(await wallet());
  await js(`setHeld(${JSON.stringify(TXT.metals)}, true); saveSettings()`); await quiet(); await clear();
  const afterD = JSON.parse(await wallet());
  see("D. the rail", await js("rail()"));
  see("D. the categories and the buckets", [afterD.categories, afterD.buckets]);
  check("one save takes a category out and another in; a category taken in comes last, in the wallet and on the rail", JSON.stringify(Object.keys(afterD1.categories)) === JSON.stringify(["equities", "bonds"])
    && JSON.stringify(Object.keys(afterD.categories)) === JSON.stringify(["equities", "bonds", "metals"]) && JSON.stringify(await js("rail()")) === JSON.stringify([TXT.dashboard, TXT.market, TXT.bonds, TXT.metals, ...fixed]),
    [afterD1.categories, afterD.categories, await js("rail()")]);
  check("each comes with one bucket of its name, which holds nothing but its category", JSON.stringify(afterD.buckets[TXT.bonds]) === JSON.stringify({ category: "bonds" }) && JSON.stringify(afterD.buckets[TXT.metals]) === JSON.stringify({ category: "metals" })
    && Object.values(afterD.buckets).filter(b => b.category !== "equities").length === 2, afterD.buckets);
  await js(`openTab(${JSON.stringify(TXT.bonds)})`); await quiet();
  const emptyTab = { instruments: await js("instrumentNames()"), broke: (await js("viewText()")).includes(TXT.errView) };
  // the tab of the metals, taken in again, holds the form of a purchase: one bucket, so no choice of it, and a purchase of a metal of the list lands in it
  await js(`openTab(${JSON.stringify(TXT.metals)})`); await quiet();
  const emptyMetals = { instruments: await js("instrumentNames()"), buckets: await js("buyBuckets()"), broke: (await js("viewText()")).includes(TXT.errView), form: !!(await js("panelOf(t('buy_title'))")) };
  await js(`(() => { const r = buyRow(t('buy_how_many')); setIn(r.querySelector('input'), '2'); setIn(buyRow(t('buy_how_much')).querySelector('input[type=number]'), '100'); button(t('btn_buy_add'), panelOf(t('buy_title'))).click(); })()`); await quiet();
  const added = JSON.parse(await wallet()).assets.find(a => a.category === "metals");
  see("D. the metal bought in the new tab", added ? { name: added.name, category: added.category, bucket: added.bucket, bought: added.bought, paid: added.paid } : (await toastsNow("err")).concat(await toastsNow("wrn")));
  check("the tab of a category just taken in draws empty, holds the form of a purchase with no choice of a bucket (there is one), and takes a purchase", !emptyTab.broke && !emptyMetals.broke && JSON.stringify(emptyTab.instruments) === "[]" && JSON.stringify(emptyMetals.instruments) === "[]"
    && emptyMetals.form && emptyMetals.buckets === null && added?.category === "metals" && added?.bucket === TXT.metals && JSON.stringify(await js("instrumentNames()")) === JSON.stringify([added.name]), [emptyTab, emptyMetals, added]);
  await clear();
  check("nothing of all this was sent to either service", inPhase("settings").length === 0, inPhase("settings").map(bare));

  // ---- E. wallets with every set of the example's categories
  state.phase = "subsets";
  const sets = [["equities"], ["metals"], ["bonds"], ["equities", "metals"], ["equities", "bonds"], ["metals", "bonds"], ["bonds", "equities", "metals"], []];
  const drawn = [];
  const wasOpen = await js("heading()");
  for(const set of sets) {
    const w = JSON.parse(JSON.stringify(example));
    w.categories = Object.fromEntries(set.map(c => [c, { ...example.categories[c], target_pct: Math.round(100 / set.length) }]));
    w.buckets = Object.fromEntries(Object.entries(example.buckets).filter(([, b]) => set.includes(b.category)));
    w.assets = example.assets.filter(a => set.includes(a.category));
    w.history = [];
    const opened = await js("(async () => { LocalFile.open = async () => ({ text: " + JSON.stringify(JSON.stringify(w)) + ", name: 'set.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
    await quiet(); await clear();
    if(set === sets[0]) check("a wallet opened while the tab of a category it lacks was open shows the dashboard", wasOpen === TXT.metals && await js("heading()") === TXT.dashboard, [wasOpen, await js("heading()")]);
    const railE = await js("rail()");
    // the plus, where the rail has it, opens the window of what the wallet lacks; what it offers is read and the window is closed
    const plusThere = await js(`(() => { const p = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === t('add_part_title')); if(p) p.click(); return !!p; })()`);
    await quiet();
    const offered = plusThere ? await js(`(() => { const d = [...document.querySelectorAll('.modal')].find(m => !m.hidden && m.isConnected); if(!d) return null;
      const rows = [...d.querySelectorAll('row')].filter(r => [...r.querySelectorAll('button')].some(b => b.textContent.trim().endsWith(t('btn_add')))).map(r => r.querySelector('strong')?.textContent.trim()); d.querySelector('button').click(); return rows; })()`) : [];
    await quiet();
    const all = await visited();
    if(!set.length) {
      await js(`openTab(${JSON.stringify(TXT.dashboard)})`); await quiet();
      const dash = await js("(() => { const p = panelOf(t('plan_title')); return p ? { empty: !!p.querySelector('.empty'), chart: !!p.querySelector('.tbar, svg, .chart-legend') } : null; })()");
      await js(`openTab(${JSON.stringify(TXT.calculator)})`); await quiet();
      const calc = await js("(() => { const p = panelOf(t('chart_before_after')); return p ? { empty: !!p.querySelector('.empty'), chart: !!p.querySelector('.tbar, svg, .chart-legend') } : null; })()");
      check("without a category the plan panel of the dashboard and the allocation panel of the calculator show the placeholder, no chart", dash?.empty && !dash.chart && calc?.empty && !calc.chart, [dash, calc]);
    }
    if(!set.length) for(const [label, file] of [[TXT.dashboard, "20-none-dashboard.png"], [TXT.calculator, "20-none-calculator.png"], [TXT.settings, "20-none-settings.png"], [TXT.cash, "20-none-cash.png"]]) {
      await js(`openTab(${JSON.stringify(label)})`); await quiet(); await shot(file);
    }
    drawn.push({ set, opened, rail: railE, offered, broke: all.filter(v => v.broke || v.heading !== v.label).map(v => v.label), rates: all.filter(v => v.hasRates).map(v => v.label), prices: all.filter(v => v.hasPrices).map(v => v.label),
      cash: all.find(v => v.label === TXT.cash)?.panels, dashboard: all.find(v => v.label === TXT.dashboard)?.panels, calculator: all.find(v => v.label === TXT.calculator)?.panels,
      settingsRows: (await js(`openTab(${JSON.stringify(TXT.settings)})`), await quiet(), await js("catRows().map(r => [r[0], r[1]])")) });
    see(`E. ${JSON.stringify(set)}`, { rail: railE.slice(0, railE.indexOf(TXT.cash) + 1), broke: drawn.at(-1).broke, rates: drawn.at(-1).rates, prices: drawn.at(-1).prices, table: drawn.at(-1).settingsRows });
  }
  check("every tab of every such wallet draws, under its own heading, and no error is logged", drawn.every(x => x.opened && !x.broke.length) && !errors.length, [drawn.filter(x => x.broke.length).map(x => [x.set, x.broke]), errors.slice(0, 4)]);
  check("the rail of each: the dashboard, a tab for each of its categories in its order, then the others, and the plus while a category is lacking", drawn.every(x => JSON.stringify(x.rail) === JSON.stringify([TXT.dashboard, ...x.set.map(c => tabOf[c]), ...fixed, ...plusFor(x.set)])), drawn.map(x => x.rail.slice(0, 5)));
  check("the plus of the rail offers exactly the categories the wallet lacks, in the app's order, under their names and nothing besides (the parts are both kept); the wallet which lacks none has no plus",
    drawn.every(x => JSON.stringify(x.offered) === JSON.stringify(["equities", "metals", "bonds"].filter(c => !x.set.includes(c)).map(c => TXT[c]))), drawn.map(x => [x.set, x.offered]));
  check("the rates stand in each category's tab; a wallet without a category has them in the cash tab, and nowhere the way to the price window", drawn.every(x => JSON.stringify(x.rates) === JSON.stringify(x.set.length ? x.set.map(c => tabOf[c]) : [TXT.cash])
    && JSON.stringify(x.prices) === JSON.stringify(x.set.map(c => tabOf[c]))), drawn.map(x => [x.set, x.rates, x.prices]));
  check("the settings list the wallet's categories ticked, in its order, then the others it may take in", drawn.every(x => JSON.stringify(x.settingsRows) === JSON.stringify([...x.set.map(c => [TXT[c], true]),
    ...["equities", "metals", "bonds"].filter(c => !x.set.includes(c)).map(c => [TXT[c], false])])), drawn.map(x => x.settingsRows));
  // a wallet without a category takes one in
  await js(`setHeld(${JSON.stringify(TXT.metals)}, true); saveSettings()`); await quiet();
  const last = JSON.parse(await wallet());
  check("a wallet without a category takes one in: its tab is there, with a bucket of its name, in the plan with the whole 100 as its target (no other item has one)", JSON.stringify(Object.keys(last.categories)) === JSON.stringify(["metals"]) && last.categories.metals.target_pct === 100 && last.categories.metals.in_plan === true && JSON.stringify(last.buckets) === JSON.stringify({ [TXT.metals]: { category: "metals" } })
    && JSON.stringify(await js("rail()")) === JSON.stringify([TXT.dashboard, TXT.metals, ...fixed, ...plusFor([1])]), [last.categories, last.buckets, await js("rail()")]);
  await clear();
  check("none of it was sent to either service", inPhase("subsets").length === 0, inPhase("subsets").map(bare));

};
