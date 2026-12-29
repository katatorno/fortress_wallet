// .checks/walks/plan.cjs
//
// The panel "My plan" of the dashboard: what it shows (the sentence of how much of the net worth the plan holds, the bars of its items, the 🔒 of what is
// not bought, what is outside it and the home), the table which "Change" opens (the box and the target of each item, the box of buying, today's share, the
// sum as it is typed, no scrolling on a phone and a real mouse on every field), ticking an account, unticking gold, the number typed which comes back when a
// box is ticked again, the levelling to 100, the refusal of a sum which is not 100, the save read back from the file, the focus going to the first field and
// back to "Change", an empty plan, and a project with no accounts and no home; and what the rest of the page says of the plan: the map of the portfolio
// and its legend (the accounts in the plan as one group of cash in a colour of their own, nothing outside the plan), the plan of the money to put in and the
// chart of the calculator with the account, the buying switched in the table, and the way from the settings, by the button "Set the plan", to the panel open as the table.

"use strict";

module.exports = async function walk(h) {
  const { js, send, quiet, check, see, state, net, errors, bare, clear, wallet, shot, resize, mouseClick } = h;
  // A wallet made for the walk: equities worth 600 (target 50, bought), bonds worth 100 (20, bought), gold worth 200 (30, not bought: 🔒), an account Savings with 150
  // outside the plan, and the home, which the project keeps (worth 0). The net worth is 1050, the plan holds 900 of it: 85.7%.
  state.phase = "plan";
  const q = JSON.stringify;
  await js(`window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title) || null;
    window.lang = () => Texts.lang(Store.get());
    window.sh = (v) => I18N.percent(lang(), v, Math.round(v * 10) % 10 ? 1 : 0);
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.planP = () => panelOf(t('plan_title'));
    window.planBtn = (key) => [...planP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t(key))) || null;
    window.rowEls = () => [...planP().querySelectorAll('.plan-edit-row')].filter(r => !r.classList.contains('plan-edit-head') && !r.classList.contains('plan-edit-home'));
    window.rowOf = (name) => rowEls().find(r => r.querySelector('.checkbox-label')?.textContent.trim() === name) || null;
    window.tableOf = () => rowEls().map(r => { const [on, buy] = r.querySelectorAll('input[type=checkbox]'), n = r.querySelector('input[type=number]');
      return { name: r.querySelector('.checkbox-label').textContent.trim(), on: on.checked, target: n.value, off: n.disabled, buy: buy ? buy.checked : null, today: r.querySelector('.plan-today').textContent.trim() }; });
    window.labelsOf = () => rowEls().map(r => { const [on, buy] = r.querySelectorAll('input[type=checkbox]'), n = r.querySelector('input[type=number]');
      return [r.querySelector('.checkbox-label').textContent.trim(), on.getAttribute('aria-label'), n.getAttribute('aria-label'), buy ? buy.getAttribute('aria-label') : null]; });
    window.homeRow = () => { const r = planP().querySelector('.plan-edit-home'); return r ? { name: r.querySelector('.plan-edit-name').textContent.trim(), today: r.querySelector('.plan-today').textContent.trim(), fields: r.querySelectorAll('input').length } : null; };
    window.sumText = () => planP().querySelector('.plan-sum')?.textContent.trim() ?? null;
    window.sumOff = () => planP().querySelector('.plan-sum')?.classList.contains('plan-sum-off') ?? null;
    window.saveBtn = () => planBtn('btn_save');
    window.typeTarget = (name, v) => { const i = rowOf(name).querySelector('input[type=number]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return i.value; };
    window.seen = () => { const p = planP(); return { editing: !!p.querySelector('.plan-edit'), worth: p.querySelector('.plan-worth')?.textContent.trim() ?? null,
      bars: [...p.querySelectorAll('.tbar')].map(b => ({ label: b.querySelector('.tbar-label').textContent.trim(), now: b.querySelector('.tbar-nums strong')?.textContent.trim() ?? null, nums: b.querySelector('.tbar-nums').firstElementChild.textContent.trim(), full: b.querySelector('.tbar-nums').textContent.replace(/\\s+/g, ' ').trim(), cls: [...b.querySelector('.tbar-plot').classList].find(c => /^c[0-9n]$/.test(c)) || null })),
      out: [...p.querySelectorAll('.plan-out-row')].map(r => [...r.children].map(c => c.textContent.trim())), outTitle: p.querySelector('.plan-out strong')?.textContent.trim() ?? null,
      lock: [...p.querySelectorAll('small')].some(s => s.textContent.trim() === t('plan_lock_help')), empty: p.querySelector('.empty')?.textContent.trim() ?? null,
      change: !!planBtn('plan_change'), changeInEmpty: !!p.querySelector('.empty') && [...p.querySelectorAll('.empty button')].some(b => b.textContent.trim().endsWith(t('plan_change'))) }; };
    window.focusOn = () => { const a = document.activeElement; return a ? (a.getAttribute('aria-label') || a.textContent.trim() || a.tagName) : null; };
    window.focusIsChange = () => document.activeElement === planBtn('plan_change');
    window.spill = () => { const p = planP(), box = p.getBoundingClientRect(), c = document.querySelector('.content'), pr = p.querySelector('.plan-edit');
      const out = [...p.querySelectorAll('input, label, button, .plan-today, .plan-sum, small')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1); }).map(e => e.outerHTML.slice(0, 60));
      const nums = [...p.querySelectorAll('input[type=number]')].map(i => i.getBoundingClientRect());
      return { fieldW: nums.length ? Math.round(Math.min(...nums.map(r => r.width))) : null, fieldH: nums.length ? Math.round(Math.min(...nums.map(r => r.height))) : null, page: document.documentElement.scrollWidth - innerWidth, content: c.scrollWidth - c.clientWidth, panel: p.scrollWidth - p.clientWidth, table: pr ? pr.scrollWidth - pr.clientWidth : null, out }; };
    window.toastsOf = (color) => toasts(color);
    window.legendOf = (p) => [...p.querySelectorAll('.chart-legend > *')].map(it => ({ text: it.textContent.trim(), cls: [...it.querySelectorAll('svg *')].map(s => s.getAttribute('class')).join(' ') }));
    window.compOf = () => { const p = panelOf(t('chart_composition')); return { empty: !!p.querySelector('.empty'), legend: legendOf(p), tiles: [...p.querySelectorAll('svg.chart-treemap g > g')].map(g => { const r = g.querySelector('rect');
      return { tip: g.querySelector('title')?.textContent ?? null, cls: r ? r.getAttribute('class').split(' ')[0] : null, fill: r ? getComputedStyle(r).fill : null }; }) }; };
    window.barColour = (name) => { const b = [...planP().querySelectorAll('.tbar')].find(x => x.querySelector('.tbar-label').textContent.replace(' 🔒', '').trim() === name); return b ? getComputedStyle(b.querySelector('.tbar-current')).backgroundColor : null; };
    window.investRows = () => [...panelOf(t('dash_invest_title')).querySelectorAll('table tbody tr')].map(r => [...r.children].map(c => c.textContent.trim()));
    window.calcChart = () => { const p = panelOf(t('chart_before_after')), svg = p.querySelector('svg.chart'); const labels = [...svg.querySelectorAll('text.chart-label')].map(x => ({ text: x.textContent.trim(), x: Number(x.getAttribute('x')) }));
      return { labels, bands: [...svg.querySelectorAll('rect.chart-band')].map(r => ({ cls: r.getAttribute('class'), middle: Number(r.getAttribute('x')) + Number(r.getAttribute('width')) / 2 })), legend: legendOf(p) }; };
    true`);
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const sh = (v) => js(`sh(${v})`);
  const money0 = (v) => js(`I18N.money(lang(), ${v}, 0, Rates.base(Store.get()))`);
  const money2 = (v) => js(`I18N.money(lang(), ${v}, 2, Rates.base(Store.get()))`);
  const spaced = async (v) => (await money0(v)).replace(/\s+/g, " "); // the page's text has its non-breaking spaces made plain by the walk's own reading
  const tab = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const open = async (text, name) => { await js("(async () => { LocalFile.open = async () => ({ text: " + q(text) + ", name: " + q(name) + " }); const ok = await Store.openLocal(); mountApp(); return ok; })()"); await quiet(); await clear(); };
  const file = async () => JSON.parse(await wallet());
  const LG = await js("lang()");
  const DASH = await T("tab_dashboard");
  const click = async (code) => { const ok = await mouseClick(code); await quiet(); return ok; };
  const clickBox = (name, which = 0) => click(`rowOf(${q(name)}).querySelectorAll('label.checkbox')[${which}]`);
  const label = (id) => js(`Texts.categoryLabel(Store.get(), ${q(id)})`);

  // ---------------------------------------------------------------- 0. the wallet of the walk
  const own = await js(`(() => { const d = Start.fresh(lang(), ["equities", "bonds", "metals"], "EUR", ["cash", "loan"]);
    for(const b of Object.values(d.buckets)) b.target_pct_in_category = 100;
    const put = (id, category, quantity) => d.assets.push(WalletFile.instrument({ id, name: id.toUpperCase(), category, bucket: Buckets.of(d, category)[0], currency: "EUR", price: 10, opening_quantity: quantity, target_in_bucket: 100 }));
    put("world", "equities", 60); put("bondfund", "bonds", 10); put("gold", "metals", 20);
    d.cash.push({ id: "savings", name: "Savings", role: "other", currency: "EUR", amount: 150, in_plan: false, target_pct: 0 });
    Settings.savePlan(d, [{ kind: "category", id: "equities", in_plan: true, target_pct: 50, buy: true }, { kind: "category", id: "bonds", in_plan: true, target_pct: 20, buy: true },
      { kind: "category", id: "metals", in_plan: true, target_pct: 30, buy: false }, { kind: "account", id: "savings", in_plan: false, target_pct: 0 }]);
    return WalletFile.serialize(d); })()`);
  await open(own, "plan-walk.json");
  await tab(DASH);
  const [EQ, BO, ME] = [await label("equities"), await label("bonds"), await label("metals")];
  const [TITLE, CHANGE] = [await T("plan_title"), await T("plan_change")];

  // ---------------------------------------------------------------- 1. the panel as it is seen
  const s1 = await js("seen()");
  see("1. the panel seen", s1);
  const bar = (name) => s1.bars.find(b => b.label.replace(" 🔒", "") === name);
  check("1. the panel is called 'My plan' and stands where the allocation did: the third panel of the dashboard, between the history and the composition and the money to put in",
    JSON.stringify(await js("[...document.querySelectorAll('.view .panel-title')].map(x => x.textContent.trim())")) === JSON.stringify([await T("chart_history"), TITLE, await T("chart_composition"), await T("dash_invest_title")]));
  check("1. it says how much of the net worth the plan holds: 900 of 1050, 85.7%", s1.worth === await T("plan_worth", { percent: await sh(900 / 1050 * 100) }), s1.worth);
  check("1. it has a bar for each of the three categories of the plan and none for the account which is outside it", s1.bars.length === 3 && !!bar(EQ) && !!bar(BO) && !!bar(ME) && !s1.bars.some(b => b.label === "Savings"), s1.bars);
  check("1. each bar says the share of the plan the item holds (600, 100 and 200 of 900) and its target (50, 20 and 30)",
    bar(EQ).now === await sh(600 / 900 * 100) && bar(BO).now === await sh(100 / 900 * 100) && bar(ME).now === await sh(200 / 900 * 100)
    && bar(EQ).nums.includes(await sh(50)) && bar(BO).nums.includes(await sh(20)) && bar(ME).nums.includes(await sh(30)), s1.bars);
  check("1. the bars write what each lacks or has over, of the worth of the plan and not of the net worth: 150 over for the equities, 80 short for the bonds, 70 short for the gold (of 900)",
    bar(EQ).full.includes(await spaced(150)) && bar(BO).full.includes(await spaced(80)) && bar(ME).full.includes(await spaced(70)), s1.bars.map(b => b.full));
  check("1. each category has its colour in the bars, the one the composition gives it", await js(`(() => { const want = (c) => [...(catCls(c).split(' '))].find(x => /^c[0-9n]$/.test(x)); return [${q("equities")}, 'bonds', 'metals'].map(want); })()`).then(w => JSON.stringify(w) === JSON.stringify([bar(EQ).cls, bar(BO).cls, bar(ME).cls])), s1.bars.map(b => b.cls));
  check("1. the lock is on the gold, which is not bought, and on nothing else, and a line says what it means", s1.bars.filter(b => b.label.endsWith("🔒")).map(b => b.label.replace(" 🔒", "")).join() === ME && s1.lock, s1.bars.map(b => b.label));
  check("1. under it, 'Outside the plan': the account and the home, one in a row, each with its name, its worth and its share of the whole net worth (150 and 0 of 1050)",
    s1.outTitle === await T("plan_out_title") && JSON.stringify(s1.out) === JSON.stringify([["Savings", await money0(150), await sh(150 / 1050 * 100)], [await T("legend_home"), await money0(0), await sh(0)]]), s1.out);
  check("1. the button 'Change' is there, and no table", s1.change && !s1.editing && s1.empty === null, s1);
  await shot("plan-seen-" + LG + ".png");
  const comp1 = await js("compOf()");
  const per1 = async (v) => js(`I18N.percent(lang(), ${v})`);
  see("1. the map of the portfolio", comp1);
  check("1. the map of the portfolio has a group for each category of the plan, equities, gold and bonds (600, 200 and 100), its legend names each with its share of the three, and nothing which is outside the plan: no account, no home",
    JSON.stringify(comp1.legend.map(l => l.text)) === JSON.stringify([EQ + " " + await per1(600 / 900 * 100), ME + " " + await per1(200 / 900 * 100), BO + " " + await per1(100 / 900 * 100)])
    && comp1.tiles.length === 3 && !comp1.tiles.some(x => /Savings|Home|loan/.test(x.tip)), [comp1.legend, comp1.tiles.map(x => x.tip)]);

  // ---------------------------------------------------------------- 2. the table
  check("2. a click of the mouse on 'Change' opens the table in the same panel, and the focus is in its first field", await click("planBtn('plan_change')") && (await js("seen()")).editing && (await js("focusOn()")) === `${await T("col_in_plan")}: ${EQ}`, await js("focusOn()"));
  const t2 = await js("tableOf()");
  see("2. the table", [t2, await js("homeRow()"), await js("sumText()")]);
  check("2. it has a row for each category and for the account, in the order the plan keeps, with the box of the plan, the target (empty and off where the box is not ticked) and the box of buying (the categories' only)",
    JSON.stringify(t2.map(r => [r.name, r.on, r.target, r.off, r.buy])) === JSON.stringify([[EQ, true, "50", false, true], [ME, true, "30", false, false], [BO, true, "20", false, true], ["Savings", false, "", true, null]]), t2);
  const wide2 = await js("spill()");
  check("2. each target field is wide enough to write 100.5 in (56 px at least) and tall enough for a finger's tip (28 px at least)", wide2.fieldW >= 56 && wide2.fieldH >= 28, wide2);
  check("2. 'Today' is the share of the plan each ticked item holds and a dash for the one which is not ticked", JSON.stringify(t2.map(r => r.today)) === JSON.stringify([await sh(600 / 900 * 100), await sh(200 / 900 * 100), await sh(100 / 900 * 100), "–"]), t2);
  const [cIn, cTarget, cBuy] = [await T("col_in_plan"), await T("col_target_pct"), await T("col_buy")];
  check("2. each box and each field of a row says which item it is of (a reader of the screen has more than the same word in every row): 'In the plan: Equities', 'Target %: Equities', 'Buying: Equities', and no 'Buying' for an account",
    JSON.stringify(await js("labelsOf()")) === JSON.stringify([EQ, ME, BO, "Savings"].map((n, i) => [n, `${cIn}: ${n}`, `${cTarget}: ${n}`, i < 3 ? `${cBuy}: ${n}` : null])), await js("labelsOf()"));
  const home2 = await js("homeRow()");
  check("2. the home has its share of the net worth and no box and no field", home2 && home2.name === await T("legend_home") && home2.today === await sh(0) && home2.fields === 0, home2);
  check("2. the sum of the targets is told as it is typed: 100, and Save and 'Level to 100%' are there", (await js("sumText()")) === await T("plan_sum_ok", { sum: "100" }) && !(await js("sumOff()")) && !(await js("saveBtn().disabled")) && !!(await js("planBtn('plan_level')")) && !!(await js("planBtn('btn_cancel')")));
  await shot("plan-edit-" + LG + ".png");

  // ---------------------------------------------------------------- 3. an account ticked, the gold not, the sum as it is typed
  const before3 = await wallet();
  check("3. a click on the box of the account ticks it: its target is a field again, with 0 in it, and Today counts it in at once (the shares of the four of them: 600, 100, 200 and 150 of 1050)",
    await clickBox("Savings") && JSON.stringify((await js("tableOf()")).map(r => [r.on, r.target, r.off, r.today])) === JSON.stringify([[true, "50", false, await sh(600 / 1050 * 100)], [true, "30", false, await sh(200 / 1050 * 100)], [true, "20", false, await sh(100 / 1050 * 100)], [true, "0", false, await sh(150 / 1050 * 100)]]), await js("tableOf()"));
  await js(`typeTarget('Savings', '20')`); await quiet();
  check("3. 20 typed for it: the sum says 120, 20 over, and Save is off", (await js("sumText()")) === await T("plan_sum_over", { sum: "120", over: "20" }) && (await js("sumOff()")) && await js("saveBtn().disabled"), [await js("sumText()"), await js("saveBtn().disabled")]);
  check("3. a click on the box of the gold unticks it: its target is emptied and off, Today gives it a dash, and the sum says 90, 10 short",
    await clickBox(ME) && JSON.stringify((await js("tableOf()")).find(r => r.name === ME)) === JSON.stringify({ name: ME, on: false, target: "", off: true, buy: false, today: "–" })
    && (await js("sumText()")) === await T("plan_sum_short", { sum: "90", missing: "10" }) && await js("saveBtn().disabled"), [await js("tableOf()"), await js("sumText()")]);
  check("3. Today is of what is ticked: 600, 100 and 150 of 850", JSON.stringify((await js("tableOf()")).map(r => r.today)) === JSON.stringify([await sh(600 / 850 * 100), "–", await sh(100 / 850 * 100), await sh(150 / 850 * 100)]), await js("tableOf()"));
  check("3. a click on the box of the gold again gives back the 30 which was typed there, a third time off empties it again", await clickBox(ME) && (await js("tableOf()")).find(r => r.name === ME).target === "30" && !(await js("tableOf()")).find(r => r.name === ME).off
    && await clickBox(ME) && (await js("tableOf()")).find(r => r.name === ME).target === "" && (await js("tableOf()")).find(r => r.name === ME).off, await js("tableOf()"));
  check("3. so does the account: off and on again it has the 20 back", await clickBox("Savings") && (await js("tableOf()")).find(r => r.name === "Savings").target === "" && await clickBox("Savings") && (await js("tableOf()")).find(r => r.name === "Savings").target === "20", await js("tableOf()"));
  check("3. nothing of it is in the file: the table is a draft", await wallet() === before3);
  check("3. a click on the box of buying changes it in the draft only", await clickBox(BO, 1) && (await js("tableOf()")).find(r => r.name === BO).buy === false && await wallet() === before3, await js("tableOf()"));
  await clickBox(BO, 1);

  // ---------------------------------------------------------------- 4. the levelling, the refusal of a sum which is not 100
  check("4. 'Level to 100%' makes the three ticked targets, 50, 20 and 20, into 56, 22 and 22 (whole percents which give 100, the biggest share keeping the odd one), leaves the gold's field empty and the sum says 100",
    await click("planBtn('plan_level')") && JSON.stringify((await js("tableOf()")).map(r => r.target)) === JSON.stringify(["56", "", "22", "22"]) && (await js("sumText()")) === await T("plan_sum_ok", { sum: "100" }) && !(await js("saveBtn().disabled")), [await js("tableOf()"), await js("sumText()")]);
  await js(`typeTarget(${q(BO)}, '17')`); await quiet();
  check("4. 17 for the bonds: the sum is 95, 5 short, in the colour of a warning, and Save is off", (await js("sumText()")) === await T("plan_sum_short", { sum: "95", missing: "5" }) && await js("sumOff()") && await js("saveBtn().disabled"), [await js("sumText()")]);
  await mouseClick("saveBtn()"); await quiet();
  check("4. a click on a Save which is off changes nothing: the file is as it was and the table is open", await wallet() === before3 && (await js("seen()")).editing);
  await js("saveBtn().disabled = false; saveBtn().click(); true"); await quiet();
  const refused = await js("toastsOf('err')");
  check("4. were Save to go through (the button forced on), the logic refuses the sum and the page says so, naming 95: nothing of it is in the file, the table stays open with what was typed",
    refused.length === 1 && refused[0] === await T("err_category_sum", { sum: "95" }) && await wallet() === before3 && (await js("seen()")).editing && (await js("tableOf()")).find(r => r.name === BO).target === "17", [refused, await js("tableOf()")]);
  await clear();
  await js(`typeTarget(${q(BO)}, '22')`); await quiet();
  check("4. 22 again: the sum is 100 and Save is on", (await js("sumText()")) === await T("plan_sum_ok", { sum: "100" }) && !(await js("sumOff()")) && !(await js("saveBtn().disabled")));

  // ---------------------------------------------------------------- 5. the save, read back
  check("5. a click on Save puts the plan into the file: equities 56 and bonds 22, bought; the gold out of the plan; the account in it at 22", await click("saveBtn()"), null);
  const f5 = await file();
  const acc5 = f5.cash.find(a => a.id === "savings");
  see("5. the file", [f5.categories.equities, f5.categories.bonds, f5.categories.metals, acc5]);
  check("5. the file has them: the categories' targets, the boxes of buying and of the plan, the account's target and box",
    f5.categories.equities.in_plan === true && f5.categories.equities.target_pct === 56 && f5.categories.equities.buy === true && f5.categories.bonds.in_plan === true && f5.categories.bonds.target_pct === 22 && f5.categories.bonds.buy === true
    && f5.categories.metals.in_plan === false && f5.categories.metals.target_pct === 0 && f5.categories.metals.buy === false && acc5.in_plan === true && acc5.target_pct === 22);
  check("5. the panel is seen again, not the table, the message says the plan is saved, and the focus is on 'Change'", !(await js("seen()")).editing && (await js("toastsOf('ok')")).includes(await T("flash_plan_saved")) && await js("focusIsChange()"), [await js("focusOn()"), await js("toastsOf('ok')")]);
  const s5 = await js("seen()");
  see("5. the panel after the save", s5);
  const bar5 = (name) => s5.bars.find(b => b.label.replace(" 🔒", "") === name);
  check("5. it says what the plan holds now: 850 of 1050, 81%", s5.worth === await T("plan_worth", { percent: await sh(850 / 1050 * 100) }), s5.worth);
  check("5. the bars are the equities (600 of 850, target 56), the bonds (100, target 22) and the account (150, target 22), without a lock: all three are bought",
    s5.bars.length === 3 && bar5(EQ).now === await sh(600 / 850 * 100) && bar5(BO).now === await sh(100 / 850 * 100) && bar5("Savings").now === await sh(150 / 850 * 100)
    && bar5(EQ).nums.includes(await sh(56)) && bar5(BO).nums.includes(await sh(22)) && bar5("Savings").nums.includes(await sh(22)) && !s5.bars.some(b => b.label.includes("🔒")) && !s5.lock, s5.bars);
  check("5. the bar of the account has the colour of the accounts, c7, which no category has", bar5("Savings").cls === "c7" && !s5.bars.filter(b => b.label !== "Savings").some(b => b.cls === "c7"), s5.bars.map(b => [b.label, b.cls]));
  // the map of the portfolio, its legend, the plan of a sum to put in and the chart of the calculator follow the plan which was just saved
  const comp5 = await js("compOf()"), cash5 = await T("cash");
  see("5. the map of the portfolio after the save", comp5);
  check("5. the map follows the plan: the gold, now outside it, has no tile, and the account in it is the one tile of a group of cash, which the legend names with its share (150 of 850) after the equities and the bonds",
    JSON.stringify(comp5.legend.map(l => l.text)) === JSON.stringify([EQ + " " + await per1(600 / 850 * 100), BO + " " + await per1(100 / 850 * 100), cash5 + " " + await per1(150 / 850 * 100)])
    && comp5.tiles.length === 3 && !comp5.tiles.some(x => x.tip.includes(ME)) && comp5.tiles.at(-1).tip === `${cash5} · Savings: ${await money0(150)} (${await per1(150 / 850 * 100)})`, [comp5.legend, comp5.tiles.map(x => x.tip)]);
  const cashColour = comp5.tiles.at(-1).fill;
  check("5. the group of cash has a colour of its own, the account's c7: in its tile and in its legend, not one of the equities, the bonds or the metals, and it is the colour of the account's bar in the plan",
    comp5.tiles.at(-1).cls === "c7" && comp5.legend.at(-1).cls.split(" ").includes("c7") && comp5.tiles.slice(0, -1).every(x => x.cls !== "c7" && x.fill !== cashColour) && comp5.legend.slice(0, -1).every(l => !l.cls.split(" ").includes("c7"))
    && await js("barColour('Savings')") === cashColour && await js(`barColour(${q(BO)})`) !== cashColour, [comp5.tiles.map(x => [x.cls, x.fill]), cashColour, await js("barColour('Savings')")]);
  const swatch = (theme) => js(`(() => { const was = Theme.choice(); Theme.set(${q(theme)}); const out = {}; for(const c of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'cn']) { const s = document.createElement('span'); s.className = 'chart-key ' + c; document.body.appendChild(s); out[c] = getComputedStyle(s).backgroundColor; s.remove(); } Theme.set(was); return out; })()`);
  const sw = { light: await swatch("light"), dark: await swatch("dark") };
  check("5. the colour of the accounts, c7, is none of the colours of the categories or of their lines and not the neutral grey, in the light theme and in the dark one",
    ["light", "dark"].every(m => { const { c7, ...rest } = sw[m]; return !!c7 && c7 !== "rgba(0, 0, 0, 0)" && Object.values(rest).every(x => x !== c7); }), sw);
  // 500 to put in: the plan at the levels of its targets, 56, 22 and 22: the money of the three, 600, 100 and 150, and 500 more, 1350 in all, at 13.5 a point: the equities 756, the bonds 297, the account 297
  const rows5 = await js("investRows()");
  const [kindCash, kindBuy] = [await T("plan_kind_cash"), await T("plan_kind_buy")];
  see("5. the plan of 500 on the dashboard", rows5);
  check("5. the panel 'I have money to put in' has a line for the account, set aside 147 for Savings, and the purchases of the equities (156) and of the bonds (197): 500 to the level of the targets, the account counted as what it holds",
    rows5.length === 3 && rows5[0][0] === kindCash && rows5[0][1] === "Savings" && rows5[0][3] === await money2(147) && rows5.filter(r => r[0] === kindBuy).map(r => [r[1], r[3]]).sort().join() === [["BONDFUND", await money2(197)], ["WORLD", await money2(156)]].join(), rows5);
  await tab(await T("tab_calculator")); await js("setAmount = (p, v) => { const i = p.querySelector('input[type=number]'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return i.value; }; setAmount(panelOf(t('calc_title')), 500)"); await quiet();
  const chart5 = await js("calcChart()");
  see("5. the chart of the calculator", chart5);
  const where = chart5.labels.find(l => l.text === "Savings");
  check("5. the chart of the shares before and after draws the account beside the categories, its group on a pale band in the colour of the accounts (and no other group on one), and its legend names that colour 'Cash'",
    chart5.labels.map(l => l.text).join() === [EQ, BO, "Savings"].join() && chart5.bands.length === 1 && chart5.bands[0].cls.split(" ").includes("c7") && Math.abs(chart5.bands[0].middle - where.x) < 1
    && chart5.legend.at(-1).text === cash5 && chart5.legend.at(-1).cls.split(" ").includes("c7") && chart5.legend.length === 4, chart5);
  check("5. the chart of the calculator is named for the plan, not for an allocation: its title holds the name of the panel My plan",
    (await js("panelOf(t('chart_before_after')).querySelector('.panel-title').textContent.trim()")).includes(await T("plan_title")), await js("panelOf(t('chart_before_after')).querySelector('.panel-title').textContent.trim()"));
  await shot("plan-calculator-" + LG + ".png");
  await tab(DASH);
  check("5. the gold is outside the plan now, with its 200 and 19% of the net worth, before the home", JSON.stringify(s5.out) === JSON.stringify([[ME, await money0(200), await sh(200 / 1050 * 100)], [await T("legend_home"), await money0(0), await sh(0)]]), s5.out);
  check("5. the plan of the money to put in follows the plan: the account is a line of it (a plan of 500 sets money aside for Savings)",
    await js(`(() => { const d = Store.get(), p = Plan.contribution(d, 500, false, 0); return p.lines.some(l => l.kind === 'cash' && l.account_id === 'savings') && !p.lines.some(l => l.asset_id === 'gold'); })()`));
  await shot("plan-saved-" + LG + ".png");

  // ---------------------------------------------------------------- 6. giving up
  const before6 = await wallet();
  await click("planBtn('plan_change')");
  check("6. the table opened again has what is in the file: 56, empty for the gold, 22 and 22", JSON.stringify((await js("tableOf()")).map(r => r.target)) === JSON.stringify(["56", "", "22", "22"]), await js("tableOf()"));
  await js(`typeTarget(${q(EQ)}, '60')`); await quiet();
  check("6. a click on Cancel closes the table, the file is as it was, the focus is on 'Change'", await click("planBtn('btn_cancel')") && !(await js("seen()")).editing && await wallet() === before6 && await js("focusIsChange()"), [await js("focusOn()")]);
  await click("planBtn('plan_change')");
  check("6. and the table opened once more has the 56 of the file, not the 60 given up", (await js("tableOf()")).find(r => r.name === EQ).target === "56", await js("tableOf()"));
  await click("planBtn('btn_cancel')");

  // ---------------------------------------------------------------- 6b. buying, switched in the table (it was a column of the table of targets in the settings)
  await click("planBtn('plan_change')");
  const bonds6 = (await file()).categories.bonds;
  check("6b. the box of buying of the bonds is switched off in the table and saved: the file has it, the targets stay (56, 22 and 22), and the bar of the bonds has the lock",
    await clickBox(BO, 1) && await click("saveBtn()") && (await file()).categories.bonds.buy === false && bonds6.buy === true && (await file()).categories.equities.target_pct === 56 && (await file()).categories.bonds.target_pct === 22
    && (await file()).cash.find(a => a.id === "savings").target_pct === 22 && (await js("seen()")).bars.find(b => b.label.startsWith(BO)).label.endsWith("🔒"), (await file()).categories);
  await click("planBtn('plan_change')");
  check("6b. and on again: the file has it bought, the lock is gone", await clickBox(BO, 1) && await click("saveBtn()") && (await file()).categories.bonds.buy === true && !(await js("seen()")).bars.some(b => b.label.includes("🔒")));

  // ---------------------------------------------------------------- 6c. from the settings to the panel, open
  await tab(await T("tab_settings"));
  const set6 = await js(`(() => { const p = panelOf(t('settings_categories_title')); return p ? { sentence: [...p.querySelectorAll('small')].some(s => s.textContent.trim() === t('settings_plan_help', { plan: t('plan_title') })), button: !!button(t('settings_plan_button'), p), grid: [...p.querySelectorAll('.edit-grid thead th')].map(h => h.textContent.trim()), numbers: p.querySelectorAll('input[type=number]').length } : null; })()`);
  see("6c. the panel of the categories in the settings", set6);
  check("6c. the settings have a table of the categories with no targets (the category and whether the wallet has it), one sentence which says the plan is set in the panel 'My plan', and the button 'Set the plan'",
    set6 && set6.sentence && set6.button && set6.numbers === 0 && JSON.stringify(set6.grid) === JSON.stringify([await T("col_category"), await T("col_held")]), set6);
  const before6c = await wallet();
  check("6c. a click of the mouse on 'Set the plan' takes the page to the dashboard, with the panel 'My plan' open as the table, and the focus in its first field", await click("[...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('settings_plan_button')))")
    && await js("document.querySelector('.view-title').textContent") === DASH && (await js("seen()")).editing && (await js("focusOn()")) === `${await T("col_in_plan")}: ${EQ}`, [await js("document.querySelector('.view-title').textContent"), await js("focusOn()")]);
  const frame6c = await h.frame();
  check("6c. the page did not jump on the way (the top bar and the footer stay at the edges of the window), and nothing was changed in the file", frame6c.kept && await wallet() === before6c, frame6c);
  await click("planBtn('btn_cancel')");
  await tab(await T("tab_settings")); await tab(DASH);
  check("6c. the table is not left open for the next time: the dashboard drawn again shows the panel as it is seen", !(await js("seen()")).editing);

  // ---------------------------------------------------------------- 7. a phone: the table in 390 px, no scrolling, every field to a real mouse
  await resize(390, 900); await quiet();
  const view7 = await js("spill()");
  check("7. at 390 px the panel seen runs out of nothing: no scrolling of the page, of the content or of the panel", view7.page <= 0 && view7.content <= 0 && view7.panel <= 0 && view7.out.length === 0, view7);
  await shot("plan-seen-narrow-" + LG + ".png");
  await click("planBtn('plan_change')");
  const edit7 = await js("spill()");
  see("7. the table at 390 px", edit7);
  check("7. and so does the table: its four columns and its buttons are inside the panel, nothing scrolls sideways, and a field is 56 px wide and 36 px tall at least", edit7.fieldW >= 56 && edit7.fieldH >= 36 && edit7.page <= 0 && edit7.content <= 0 && edit7.panel <= 0 && edit7.table <= 0 && edit7.out.length === 0, edit7);
  await shot("plan-edit-narrow-" + LG + ".png");
  const names = (await js("tableOf()")).map(r => r.name);
  const hits = [];
  for(const name of names) {
    const row = (await js("tableOf()")).find(r => r.name === name);
    const was = row.on;
    const toggled = await clickBox(name) && (await js("tableOf()")).find(r => r.name === name).on === !was;      // a mouse on the box of the plan
    const back = await clickBox(name) && (await js("tableOf()")).find(r => r.name === name).on === was;
    let focused = null, typed = null;
    if(was) {                                                                                                     // a mouse on the target, then a keyboard
      await click(`rowOf(${q(name)}).querySelector('input[type=number]')`);
      focused = await js(`document.activeElement === rowOf(${q(name)}).querySelector('input[type=number]')`);
      await js("document.activeElement.select(); true");
      await send("Input.insertText", { text: "7" }); await quiet();
      typed = (await js("tableOf()")).find(r => r.name === name).target === "7";
      await js(`typeTarget(${q(name)}, ${q(row.target)})`);
    }
    let buy = null;
    if(row.buy !== null) buy = await clickBox(name, 1) && (await js("tableOf()")).find(r => r.name === name).buy === !row.buy && await clickBox(name, 1) && (await js("tableOf()")).find(r => r.name === name).buy === row.buy;
    hits.push([name, toggled, back, focused, typed, buy]);
  }
  await quiet();
  see("7. a mouse on every field", hits);
  check("7. a real mouse reaches every field at 390 px: the box of the plan of each row (on and back), the target of each ticked one (focus, then 7 typed), the box of buying of each category (on and back)",
    hits.length === 4 && hits.every(([n, a, b, f, ty, bu]) => a && b && (f === null || f === true) && (ty === null || ty === true) && (bu === null || bu === true)) && hits.filter(x => x[3] === true).length === 3 && hits.filter(x => x[5] === true).length === 3, hits);
  check("7. and nothing of it changed the file (it is a draft), the table is as it was, and a mouse on 'Level to 100%' and on Cancel reach their buttons",
    await wallet() === before6 && JSON.stringify((await js("tableOf()")).map(r => r.target)) === JSON.stringify(["56", "", "22", "22"]) && await click("planBtn('plan_level')") && await click("planBtn('btn_cancel')") && !(await js("seen()")).editing && await js("focusIsChange()"));
  await resize(1300, 1050); await quiet();

  // ---------------------------------------------------------------- 8. an empty plan: nothing ticked
  await click("planBtn('plan_change')");
  for(const name of [EQ, BO, "Savings"]) await clickBox(name);
  const none8 = await js("tableOf()");
  check("8. with nothing ticked the table says so, and the plan may be saved empty", none8.every(r => !r.on && r.target === "" && r.off) && (await js("sumText()")) === await T("plan_sum_none") && !(await js("sumOff()")) && !(await js("saveBtn().disabled")), [none8, await js("sumText()")]);
  await click("saveBtn()");
  const s8 = await js("seen()");
  see("8. the panel of an empty plan", s8);
  check("8. an empty plan is said in one sentence (not also that it holds 0%), with the button 'Change' in it, and no bar; everything is outside the plan, the three categories, the account and the home",
    s8.empty !== null && s8.empty.includes(await T("plan_empty")) && s8.changeInEmpty && s8.bars.length === 0 && s8.worth === null && s8.out.length === 5 && s8.out.map(r => r[0]).includes("Savings"), s8);
  check("8. a click on that button opens the table, and the focus is in its first field", await click("[...planP().querySelectorAll('.empty button')].find(b => b.textContent.trim().endsWith(t('plan_change')))") && (await js("seen()")).editing && (await js("focusOn()")) === `${await T("col_in_plan")}: ${EQ}`);
  await click("planBtn('btn_cancel')");

  // ---------------------------------------------------------------- 9. a project with no accounts and no home
  const bare9 = await js(`(() => { const d = Start.fresh(lang(), ["equities", "bonds"], "EUR", []);
    for(const b of Object.values(d.buckets)) b.target_pct_in_category = 100;
    const put = (id, category, quantity) => d.assets.push(WalletFile.instrument({ id, name: id.toUpperCase(), category, bucket: Buckets.of(d, category)[0], currency: "EUR", price: 10, opening_quantity: quantity, target_in_bucket: 100 }));
    put("world", "equities", 70); put("bondfund", "bonds", 30);
    Settings.savePlan(d, [{ kind: "category", id: "equities", in_plan: true, target_pct: 60, buy: true }, { kind: "category", id: "bonds", in_plan: true, target_pct: 40, buy: true }]);
    return WalletFile.serialize(d); })()`);
  await open(bare9, "plan-bare.json");
  await tab(DASH);
  const s9 = await js("seen()");
  see("9. a project with no accounts and no home", s9);
  check("9. the panel shows the two categories, all of the net worth in the plan (100%), nothing outside it, no heading 'Outside the plan'", s9.bars.length === 2 && s9.worth === await T("plan_worth", { percent: await sh(100) }) && s9.out.length === 0 && s9.outTitle === null && s9.change, s9);
  await click("planBtn('plan_change')");
  const t9 = await js("tableOf()");
  check("9. its table has two rows, the categories, and no row of an account, no home; the sum is 100", t9.length === 2 && (await js("homeRow()")) === null && (await js("planP().querySelectorAll('input[type=checkbox]').length")) === 4 && (await js("sumText()")) === await T("plan_sum_ok", { sum: "100" }), [t9, await js("sumText()")]);
  await js(`typeTarget(${q(EQ)}, '70')`); await quiet();
  check("9. 70 and 40 are 110, 10 over: Save is off; a click on 'Level to 100%' makes them 64 and 36", (await js("sumText()")) === await T("plan_sum_over", { sum: "110", over: "10" }) && await js("saveBtn().disabled")
    && await click("planBtn('plan_level')") && JSON.stringify((await js("tableOf()")).map(r => r.target)) === JSON.stringify(["64", "36"]), await js("tableOf()"));
  check("9. and Save puts them into the file", await click("saveBtn()") && (await file()).categories.equities.target_pct === 64 && (await file()).categories.bonds.target_pct === 36 && !(await js("seen()")).editing, await file().then(f => f.categories));

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));
};
