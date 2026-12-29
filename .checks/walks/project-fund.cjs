// .checks/walks/project-fund.cjs
//
// A part of the walk `project` (a new project): the plus and the settings changing the wallet while the first step is open,
// the loan filled and emptied by its own forms, and the emergency fund alone: its tab, the movements on its accounts, an
// account which changes its role and goes to the other tab, the fund taken out and brought in again.

"use strict";

const { projectPage } = require("../project-page.cjs");

module.exports = async function walk(h) {
  const { lang, js, check, wallet } = h;
  const page = await projectPage(h);
  const { q, T, tab, toasts, press, view, next, back, step, stepIs, give, openProject, inProject, tNew, EQ, ME, BO, CASH, EMERGENCY, LOAN, tSettings, tPlan, tDash, eq, acc } = page;
  // ---------------------------------------------------------------- 20. the plus and the settings change the wallet while the first step is open: its ticks follow; the loan is filled and emptied by its own forms
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await tab(tNew);
  await js(`window.foldWith = (key, vars) => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t(key, vars)) || null; true`);
  const HELLO = await T("new_hello_title");
  const tk = async () => JSON.stringify(await js("ticks()"));
  const ticks20 = (eq, me, bo, cash, emergency, loan) => q([[EQ, eq], [ME, me], [BO, bo], [CASH, cash], [EMERGENCY, emergency], [LOAN, loan]]);
  const kept20 = () => js("({ parts: Store.get().parts, cats: Object.keys(Store.get().categories), opens: WalletFile.check(Store.get()).length })");
  check("20. a new project is at its first step with the accounts and the emergency fund ticked and nothing else", await tk() === ticks20(false, false, false, true, true, false) && await stepIs(1, 4, HELLO), [await tk(), await step()]);
  await js(`tick(${q(EQ)}, true)`); // a tick of the person's own, not applied until Next
  await press("plusButton().click()", 800);
  await press(`lackAdd(${q(LOAN)})`, 1300);
  const said46 = await toasts();
  const s46 = await kept20(), t46 = await tk();
  check("20. the plus at the first step brings in the home and the loan, and the step ticks them at once, while the shares ticked and not yet applied stay ticked: the wallet has the three parts and no category",
    said46.length === 1 && said46[0] === "ok | " + await T("flash_part_added", { part: LOAN }) && JSON.stringify(s46.parts) === q(["cash", "emergency", "loan"]) && s46.cats.length === 0
    && t46 === ticks20(true, false, false, true, true, true) && await stepIs(1, 5, HELLO), [said46, s46, t46]);
  await press("plusButton().click()", 800);
  await press(`lackAdd(${q(ME)})`, 1300);
  const said47 = await toasts();
  const s47 = await kept20(), t47 = await tk();
  check("20. the metals the plus brings in next are ticked as well, and the shares still are: the wallet has the metals alone, with the target of a first kind, and the step is at its place",
    said47.length === 1 && said47[0] === "ok | " + await T("flash_category_added", { category: ME, target: 100, plan: tPlan, dashboard: tDash }) && JSON.stringify(s47.cats) === q(["metals"])
    && t47 === ticks20(true, true, false, true, true, true) && await stepIs(1, 6, HELLO), [said47, s47, t47, await step()]);
  await next();
  const s48 = await kept20();
  check("20. Next keeps what the plus brought in and brings in the shares ticked: all three parts, the shares and the metals, seven steps (the first, the shares, the metals, the accounts, the emergency fund, the loan, the end), and the file opens",
    JSON.stringify(s48.parts) === q(["cash", "emergency", "loan"]) && JSON.stringify(s48.cats) === q(["equities", "metals"]) && s48.opens === 0 && await stepIs(2, 7, EQ), [s48, await step()]);
  // the settings change the parts while the first step is open
  await back();
  check("20. back at the first step the ticks are the wallet's: the shares, the metals, the accounts, the emergency fund and the loan", await stepIs(1, 7, HELLO) && await tk() === ticks20(true, true, false, true, true, true), [await tk(), await step()]);
  await js(`tick(${q(BO)}, true)`); // another tick of the person's own, not applied
  await tab(tSettings);
  await js(`untickIn('settings_parts_title', ${q(CASH)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`, 900);
  const said49 = await toasts();
  await tab(tNew);
  const s49 = await kept20(), t49 = await tk();
  check("20. the accounts taken out in the settings meanwhile are unticked at the first step on return, and the bonds ticked and not yet applied are still ticked, with the others as they were",
    said49.length === 1 && said49[0] === "ok | " + await T("flash_settings_saved") && JSON.stringify(s49.parts) === q(["emergency", "loan"]) && t49 === ticks20(true, true, true, false, true, true) && await stepIs(1, 6, HELLO), [said49, s49, t49]);
  await next();
  const s50 = await kept20();
  check("20. Next leaves what the settings did and brings in the bonds: the emergency fund and the loan, the three kinds, seven steps; the change of the settings is not undone, and the file opens",
    JSON.stringify(s50.parts) === q(["emergency", "loan"]) && JSON.stringify(s50.cats) === q(["equities", "metals", "bonds"]) && s50.opens === 0 && await stepIs(2, 7, EQ), [s50, await step()]);

  // the loan filled by the forms of its tab: the price, the amount, the bank's payment and one payment booked
  await tab(LOAN);
  const PARAMS = "foldWith('mortgage_params_title')";
  const filled51 = await js(`[['field_purchase_price', '300000'], ['field_house_value', '310000'], ['field_deposit', '60000'], ['field_loan_amount', '240000'], ['field_rate', '3.5'], ['field_bank_payment', '1100']]
    .map(([key, v]) => fill(${PARAMS}, t(key), [v]))`);
  await press(`button(t('btn_save_params'), ${PARAMS}).click()`);
  const said51 = await toasts();
  await press(`button(t('btn_book_payment'), panel('payments_title')).click()`);
  const said52 = await toasts();
  const s51 = await js(`({ house: Store.get().house, loan: Store.get().mortgage, events: Store.get().mortgage.events.length, holds: Parts.holds(Store.get(), 'loan') })`);
  check("20. the home and the loan are filled by the forms of the tab, the parameters saved and one payment booked: the price, the value, the deposit, the amount and the bank's payment are in the wallet, one event, and the part holds something",
    JSON.stringify(filled51) === q([["300000"], ["310000"], ["60000"], ["240000"], ["3.5"], ["1100"]]) && said51.length === 1 && said51[0] === "ok | " + await T("flash_params_saved")
    && said52.length === 1 && said52[0] === "ok | " + await T("flash_payment_booked")
    && s51.house.purchase_price === 300000 && s51.house.value === 310000 && s51.house.deposit_paid === 60000 && s51.loan.amount === 240000 && s51.loan.bank_payment === 1100 && s51.events === 1 && s51.holds === true, [filled51, said51, said52, s51]);
  // the day the deposit was paid, under the deposit: typed and saved, refused when it lies after today, emptied; and the deed dated after today
  const paidOn = await js("Dates.addDays(Dates.today(), -40)"), soon = await js("Dates.addDays(Dates.today(), 10)");
  const DEPOSIT_DAY = "ctrls(" + PARAMS + ", t('field_deposit_date'))";
  const dep_shape57 = await js(`({ boxes: ${DEPOSIT_DAY}.map(x => x.type), now: ${DEPOSIT_DAY}.map(x => x.value), help: !!${PARAMS}.textContent.includes(t('field_deposit_date_help')) })`);
  check("20. the form of the home has, under the deposit, the field 'When it was paid': one date field, empty, with its help sentence under it", JSON.stringify(dep_shape57.boxes) === q(["date"]) && JSON.stringify(dep_shape57.now) === q([""]) && dep_shape57.help, dep_shape57);
  const dep_typed57 = await js(`fill(${PARAMS}, t('field_deposit_date'), [${q(paidOn)}])`);
  await press(`button(t('btn_save_params'), ${PARAMS}).click()`);
  const dep_said57 = await toasts();
  const dep_s57 = await js(`({ day: Store.get().house.deposit_date, on: Valuation.houseState(Store.get(), ${q(paidOn)}).asset, before: Valuation.houseState(Store.get(), Dates.addDays(${q(paidOn)}, -1)).asset, shown: ${DEPOSIT_DAY}.map(x => x.value) })`);
  check("20. a day typed in it is saved with the parameters, said in green: the wallet holds the day, the deposit of 60000 counts from that day and not on the day before, and the form shows the day again",
    JSON.stringify(dep_typed57) === q([paidOn]) && dep_said57.length === 1 && dep_said57[0] === "ok | " + await T("flash_params_saved") && dep_s57.day === paidOn && dep_s57.on === 60000 && dep_s57.before === 0 && JSON.stringify(dep_s57.shown) === q([paidOn]), [dep_typed57, dep_said57, dep_s57]);
  const dep_kept58 = await wallet();
  await js(`fill(${PARAMS}, t('field_deposit_date'), [${q(soon)}])`);
  await press(`button(t('btn_save_params'), ${PARAMS}).click()`);
  const dep_said58 = await toasts();
  check("20. a day after today is refused in yellow with its own sentence, and the wallet is as it was", dep_said58.length === 1 && dep_said58[0] === "wrn | " + await T("warn_deposit_future") && await wallet() === dep_kept58, [dep_said58]);
  await js(`fill(${PARAMS}, t('field_deposit_date'), [''])`);
  await press(`button(t('btn_save_params'), ${PARAMS}).click()`);
  const dep_said59 = await toasts();
  const dep_s59 = await js("({ day: Store.get().house.deposit_date, before: Valuation.houseState(Store.get(), '2001-01-01').asset })");
  check("20. emptied, the field saves no day, and the deposit counts from always again", dep_said59.length === 1 && dep_said59[0] === "ok | " + await T("flash_params_saved") && dep_s59.day === null && dep_s59.before === 60000, [dep_said59, dep_s59]);
  // the deed: ticked with a day after today it is refused, and the form is left as the wallet has it
  const DEED = "ctrls(" + PARAMS + ", t('field_deed_date'))";
  await js(`(() => { const c = ${DEED}; c[0].click(); setVal(c[1], ${q(soon)}); })()`);
  const dep_kept60 = await wallet();
  await press(`button(t('btn_save_params'), ${PARAMS}).click()`);
  const dep_said60 = await toasts();
  check("20. the deed ticked with a day after today is refused in yellow with its own sentence, and the wallet is as it was", dep_said60.length === 1 && dep_said60[0] === "wrn | " + await T("warn_deed_future") && await wallet() === dep_kept60, [dep_said60]);
  await js(`${DEED}[0].click()`); // unticked again: the next save keeps no deed
  // a file which holds a deed after today: the tab says the home is not bought yet, as with no deed
  await js(`Store.get().house.deed_date = ${q(soon)}`);
  await tab(tSettings); await tab(LOAN);
  const planning = await js(`({ note: document.querySelector('.view').textContent.includes(t('mortgage_planning_mode')), open: !!${PARAMS}?.open, state: Valuation.houseState(Store.get()).status })`);
  check("20. a deed dated after today, as a file may hold it, is shown as a home not bought yet: the note of the planning, the parameters open, the home counted as a deposit", planning.note && planning.open && planning.state === "deposit", planning);
  await js("Store.get().house.deed_date = null");
  await tab(tSettings); await tab(LOAN);
  // taking the loan out is refused while it holds that, and the ticks show what the project keeps
  await tab(tSettings);
  const held53 = await wallet();
  await js(`fill(panel('settings_budget_title'), t('set_emergency_target'), ['4321'])`);
  await js(`untickIn('settings_parts_title', ${q(LOAN)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`);
  const refused53 = await toasts();
  const what53 = [await T("part_found_home"), await T("part_found_loan"), await T("part_found_events", { count: 1 })].join(", ");
  const after53 = await js(`({ ticks: tickIn('settings_parts_title'), typed: ctrls(panel('settings_budget_title'), t('set_emergency_target')).map(x => x.value), rail: rail() })`);
  check("20. the loan unticked and saved is refused in red, the words naming the part and what it holds (the home, the loan, the events); the wallet is as it was, the tab is still in the rail, the loan is ticked again and the number typed in another panel is still there",
    refused53.length === 1 && refused53[0] === "err | " + await T("err_part_holds", { part: LOAN, what: what53 }) && await wallet() === held53 && after53.rail.includes(LOAN)
    && JSON.stringify(after53.ticks) === q([[CASH, false], [EMERGENCY, true], [LOAN, true]]) && JSON.stringify(after53.typed) === q(["4321"]), [refused53, what53, after53]);
  // the loan emptied by the same forms: the event deleted by the button of the tab, the amounts 0, the bank's payment cleared
  await tab(LOAN);
  const EVENTS = "foldWith('events_title', { count: 1 })";
  await press(`${EVENTS}.querySelector('summary').click()`, 300);
  await js(`${EVENTS}.querySelector('.edit-grid tbody tr input[type=checkbox]').click()`);
  await press(`button(t('btn_delete_events'), ${EVENTS}).click()`);
  const said54 = await toasts();
  const emptied55 = await js(`['field_purchase_price', 'field_house_value', 'field_deposit', 'field_loan_amount'].map(key => fill(${PARAMS}, t(key), ['0'])).concat([fill(${PARAMS}, t('field_bank_payment'), [''])])`);
  await press(`button(t('btn_save_params'), ${PARAMS}).click()`);
  const said55 = await toasts();
  const s55 = await js(`({ house: Store.get().house, loan: Store.get().mortgage, events: Store.get().mortgage.events.length, holds: Parts.holds(Store.get(), 'loan'), where: Parts.places(Store.get(), 'loan') })`);
  check("20. the event is deleted by the button of the tab and the loan emptied by its own form, the amounts 0 and the bank's payment cleared: said in green, and the part holds nothing now",
    said54.length === 1 && said54[0] === "ok | " + await T("flash_events_deleted", { count: 1 }) && said55.length === 1 && said55[0] === "ok | " + await T("flash_params_saved")
    && JSON.stringify(emptied55) === q([["0"], ["0"], ["0"], ["0"], [""]]) && s55.events === 0 && s55.house.purchase_price === 0 && s55.house.value === 0 && s55.house.deposit_paid === 0
    && s55.loan.amount === 0 && s55.loan.bank_payment === null && s55.holds === false && s55.where.length === 0, [said54, said55, emptied55, s55]);
  await tab(tSettings);
  await js(`untickIn('settings_parts_title', ${q(LOAN)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`, 900);
  const said56 = await toasts();
  const s56 = await js(`(() => { const w = Store.get(), f = Start.fresh(lang(), [], 'EUR', []); return { parts: w.parts, rail: rail(), view: document.querySelector('.view-title').textContent,
    same: JSON.stringify([w.house, w.mortgage]) === JSON.stringify([f.house, f.mortgage]), opens: WalletFile.check(w).length }; })()`);
  check("20. with the loan emptied the same save is made: said in green, the loan is gone from the project, its tab from the rail, the home and the loan are those of a new wallet, and the file opens",
    said56.length === 1 && said56[0] === "ok | " + await T("flash_settings_saved") && JSON.stringify(s56.parts) === q(["emergency"]) && !s56.rail.includes(LOAN) && !s56.rail.includes(CASH) && s56.view === tSettings && s56.same && s56.opens === 0, [said56, s56]);

  // ---------------------------------------------------------------- 21. the emergency fund
  // A project which keeps the emergency fund and not the cash accounts: its tab, its form of a new account with the one role it can give, a movement
  // on its account, what the fund holds, and the plus which brings the accounts in; an account which changes its role and goes to the other tab
  // with the words which say so; the fund taken out once it holds nothing, and what goes with it; then a new project which does not keep it.
  const fundLabel = await js("Texts.roleLabel(Store.get(), 'emergency')");
  const only21 = await js(`({ parts: Store.get().parts, rail: rail() })`);
  await press("plusButton().click()", 800);
  const w21 = await js("({ rows: lackRows(), heads: lackHeads() })");
  await press("dlg().querySelector('button')?.click()", 500);
  check("21. a project which keeps the emergency fund alone has its tab and neither the cash tab nor the loan's, and the plus offers the other two parts, the accounts and the loan",
    JSON.stringify(only21.parts) === q(["emergency"]) && only21.rail.includes(EMERGENCY) && !only21.rail.includes(CASH) && !only21.rail.includes(LOAN) && JSON.stringify(w21.rows) === q([CASH, LOAN]), [only21, w21]);
  await tab(EMERGENCY);
  const tab21 = await js(`({ order: order(), role: rowIn(fold('add_account_title'), t('col_role')) !== null, table: gridNames(panel('fund_accounts_title')) })`);
  check("21. its tab has where the fund stands, the budget of two fields, the table of its accounts (none yet) and the folded form of a new one, which offers no role: the one the project can give is the fund's",
    JSON.stringify(tab21.order) === q([await T("fund_status_title"), await T("fund_budget_title"), await T("fund_accounts_title"), `${await T("add_account_title")} (folded)`]) && !tab21.role && JSON.stringify(tab21.table) === "[]", tab21);
  await press(`${acc}.querySelector('summary').click()`, 300);
  await js(`fill(${acc}, t('col_account'), ['Fundusz'])`); await js(`fill(${acc}, t('col_amount'), ['800'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said71 = await toasts();
  const s71 = await js(`({ last: (() => { const a = Store.get().cash.at(-1); return [a.name, a.role, a.amount]; })(), table: gridNames(panel('fund_accounts_title')), status: panel('fund_status_title').innerText, fund: Valuation.emergencyFund(Store.get()).have })`);
  check("21. an account typed into that form has the role of the emergency fund and 800 in it: said in green, in the table of the fund, and the panel of where the fund stands counts it",
    said71.length === 1 && said71[0] === "ok | " + await T("flash_account_added", { name: "Fundusz" }) && JSON.stringify(s71.last) === q(["Fundusz", "emergency", 800]) && JSON.stringify(s71.table) === q(["Fundusz"])
    && s71.fund === 800 && s71.status.includes(await js("I18N.money(lang(), 800, 0, Rates.base(Store.get()))")), [said71, s71]);
  await tab(await T("tab_transactions"));
  const form21 = await js(`({ form: !!panel('cash_op_title'), accounts: panel('cash_op_title') ? [...panel('cash_op_title').querySelector('select').options].map(o => o.textContent.trim()) : null })`);
  await js(`fill(panel('cash_op_title'), t('field_amount_signed'), ['50'])`);
  await press(`button(t('btn_save'), panel('cash_op_title')).click()`);
  const said72 = await toasts();
  const s72 = await js(`({ balance: Store.get().cash.find(c => c.name === 'Fundusz').amount, log: Store.get().cash_log.length, holds: Parts.holds(Store.get(), 'emergency') })`);
  check("21. the tab of the transactions has the form of a cash movement where only the emergency fund is kept, listing its account; a deposit of 50 is booked on it, said in green",
    form21.form && JSON.stringify(form21.accounts) === q(["Fundusz"]) && said72.length === 1 && said72[0] === "ok | " + await T("flash_cash_op", { amount: await js("Texts.amount(Store.get(), 50, 'EUR')") })
    && s72.balance === 850 && s72.log === 1 && s72.holds === true, [form21, said72, s72]);
  await tab(await T("tab_dashboard"));
  const m73 = await js("metricsText()");
  await tab(await T("tab_calculator"));
  const calc73 = await js("ticks().map(x => x[0])");
  check("21. the dashboard shows the emergency fund and no other cash, and the calculator has the field which fills the fund first",
    m73.includes(fundLabel) && !m73.includes(await T("other_cash")) && calc73.includes(await T("calc_fill_emergency")), [m73, calc73]);
  await tab(tSettings);
  const held74 = await wallet();
  await js(`untickIn('settings_parts_title', ${q(EMERGENCY)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`);
  const refused74 = await toasts();
  const what74 = [await T("part_found_emergency", { count: 1 }), await T("part_found_movements", { count: 1 })].join(", ");
  check("21. the emergency fund unticked and saved is refused in red while its account and the movement on it are there, the words naming the part and both; the wallet as it was, the tab still in the rail",
    refused74.length === 1 && refused74[0] === "err | " + await T("err_part_holds", { part: EMERGENCY, what: what74 }) && await wallet() === held74 && (await js("rail()")).includes(EMERGENCY), [refused74, what74]);
  await press("plusButton().click()", 800);
  await press(`lackAdd(${q(CASH)})`, 1300);
  const said75 = await toasts();
  await tab(CASH);
  const s75 = await js(`({ parts: Store.get().parts, rail: rail(), cash: gridNames(panel('cash_title')), roles: ctrls(fold('add_account_title'), t('col_role')).length, offered: Cash.roles(Store.get(), 'cash'), shown: rowIn(fold('add_account_title'), t('col_currency')) !== null })`);
  check("21. the plus brings the accounts in beside the emergency fund: their tab comes before the fund's in the rail, their table is empty (the fund's account is the fund's) and their form has no list of roles, as the one it can give is the plain one (the fund's has its own tab)",
    said75.length === 1 && said75[0] === "ok | " + await T("flash_part_added", { part: CASH }) && JSON.stringify(s75.parts) === q(["cash", "emergency"]) && s75.rail.indexOf(CASH) >= 0 && s75.rail.indexOf(CASH) < s75.rail.indexOf(EMERGENCY)
    && JSON.stringify(s75.cash) === "[]" && s75.roles === 0 && s75.shown && JSON.stringify(s75.offered) === q(["other"]), [said75, s75]);
  await tab(EMERGENCY);
  await js(`(() => { const r = gridRow(panel('fund_accounts_title'), 'Fundusz'); const s = [...r.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'other')); setVal(s, 'other'); })()`);
  await press(`button(t('btn_save_accounts'), panel('fund_accounts_title')).click()`);
  const said76 = await toasts();
  const s76 = await js(`({ fund: gridNames(panel('fund_accounts_title')), role: Store.get().cash.find(c => c.name === 'Fundusz').role, log: Store.get().cash_log.length, balance: Store.get().cash.find(c => c.name === 'Fundusz').amount })`);
  await tab(CASH);
  const cash76 = await js("gridNames(panel('cash_title'))");
  check("21. the role of the fund's account changed to the plain one and saved: the table of the fund is empty, the table of the cash has the account, the balance and the movement are as they were, and the message says in which tab it lies now",
    said76.length === 1 && said76[0] === "ok | " + [await T("flash_accounts_saved"), await T("flash_account_moved", { name: "Fundusz", tab: CASH })].join(" ") && JSON.stringify(s76.fund) === "[]"
    && s76.role === "other" && s76.balance === 850 && s76.log === 1 && JSON.stringify(cash76) === q(["Fundusz"]), [said76, s76, cash76]);
  await tab(tSettings);
  await js(`untickIn('settings_parts_title', ${q(EMERGENCY)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`, 900);
  const said77 = await toasts();
  const s77 = await js(`({ parts: Store.get().parts, rail: rail(), fields: [t('set_emergency_target'), t('set_monthly_expenses')].map(x => ${view}.textContent.includes(x)), opens: WalletFile.check(Store.get()).length, acc: Store.get().cash.map(c => c.name) })`);
  await tab(await T("tab_dashboard"));
  const m77 = await js("metricsText()");
  await tab(await T("tab_calculator"));
  const calc77 = await js("ticks().map(x => x[0])");
  check("21. the fund holds nothing now and goes: said in green, the project keeps the accounts alone, the tab of the fund is gone from the rail and its two fields from the settings, the dashboard shows no fund, the calculator no field for it, and the account and its movement stay",
    said77.length === 1 && said77[0] === "ok | " + await T("flash_settings_saved") && JSON.stringify(s77.parts) === q(["cash"]) && !s77.rail.includes(EMERGENCY) && s77.fields.every(x => !x) && s77.opens === 0 && JSON.stringify(s77.acc) === q(["Fundusz"])
    && !m77.includes(fundLabel) && m77.includes(await T("other_cash")) && !calc77.includes(await T("calc_fill_emergency")), [said77, s77, m77, calc77]);
  await tab(CASH);
  const head77 = await js("[...panel('cash_title').querySelectorAll('.edit-grid thead th')].map(th => th.textContent.trim())");
  check("21. the table of the accounts of a project which can give one role only (the plain one) has no column of the role: account, currency, amount and the tick to close it",
    JSON.stringify(head77) === q([await T("col_account"), await T("col_currency"), await T("col_amount"), await T("col_delete")]), head77);
  await press("plusButton().click()", 800);
  const w77 = await js("({ rows: lackRows(), heads: lackHeads() })");
  await press("dlg().querySelector('button')?.click()", 500);
  check("21. the plus offers the emergency fund and the loan again", JSON.stringify(w77.rows) === q([EMERGENCY, LOAN]), w77);
  // a new project which does not keep the fund: the same things are absent from the start
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`tick(${q(EMERGENCY)}, false)`); await js(`tick(${q(EQ)}, true)`);
  await next();
  const s78 = await js(`({ parts: Store.get().parts, rail: rail(), opens: WalletFile.check(Store.get()).length })`);
  await tab(await T("tab_dashboard"));
  const m78 = await js("metricsText()");
  await tab(tSettings);
  const set78 = await js(`[t('set_emergency_target'), t('set_monthly_expenses')].map(x => ${view}.textContent.includes(x))`);
  await tab(await T("tab_calculator"));
  const calc78 = await js("ticks().map(x => x[0])");
  await tab(tNew);
  check("21. a new project with the emergency fund unticked at the first step keeps the accounts alone: no tab of the fund, none on the dashboard, no target or monthly expenses in the settings, no field for the fund in the calculator, four steps (the first, the shares, the accounts, the end), and the file opens",
    JSON.stringify(s78.parts) === q(["cash"]) && !s78.rail.includes(EMERGENCY) && !m78.includes(fundLabel) && set78.every(x => !x) && !calc78.includes(await T("calc_fill_emergency")) && await stepIs(2, 4, EQ) && s78.opens === 0, [s78, m78, set78, calc78, await step()]);
  await back();
  const t79 = await tk();
  await press("plusButton().click()", 800);
  const w79 = await js("({ rows: lackRows() })");
  await press(`lackAdd(${q(EMERGENCY)})`, 1300);
  const said79 = await toasts();
  const t79b = await tk(), s79 = await kept20();
  check("21. back at the first step the ticks are the wallet's (the shares and the accounts, not the fund); the plus offers the fund with the metals, the bonds and the loan, and what it brings in is ticked at once beside the others: the wallet keeps the accounts and the fund and the shares",
    t79 === ticks20(true, false, false, true, false, false) && JSON.stringify(w79.rows) === q([ME, BO, EMERGENCY, LOAN]) && said79.length === 1 && said79[0] === "ok | " + await T("flash_part_added", { part: EMERGENCY })
    && t79b === ticks20(true, false, false, true, true, false) && JSON.stringify(s79.parts) === q(["cash", "emergency"]) && s79.opens === 0 && await stepIs(1, 5, HELLO), [t79, w79, said79, t79b, s79, await step()]);

  await page.end();
};
