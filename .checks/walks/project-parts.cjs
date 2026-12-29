// .checks/walks/project-parts.cjs
//
// A part of the walk `project` (a new project): the parts a project keeps, the plus which brings in what is lacking, the
// settings which take a part out only while it holds nothing, and the broker's export which brings the accounts in.

"use strict";

const { projectPage } = require("../project-page.cjs");

module.exports = async function walk(h) {
  const { js, check, see, bare, wallet } = h;
  const page = await projectPage(h);
  const { q, T, tab, toasts, press, view, next, back, step, stepIs, give, openProject, inProject, goodBytes, fGood, tNew, labels, EQ, ME, BO, CASH, EMERGENCY, LOAN, tPlus, tSettings, tPlan, tDash, acc } = page;
  // ---------------------------------------------------------------- 17. the parts of a project: what it keeps, and the plus which brings in the rest
  // A project begun in the page keeps the cash accounts and the emergency fund and not the home and the loan, and its rail says so: no tab of the loan, no home among the
  // numbers of the dashboard. The plus at the bottom of the rail opens a window which lists only what the project lacks, the kinds of assets and the
  // parts, each with a line of what it gives; "Add" brings one in with a tab of its own, builds the app again, and the plus goes when nothing is lacking.
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  const s34 = await js(`({ parts: Store.get().parts, rail: rail(), plus: (() => { const p = plusButton(); if(!p) return null; const top = p.getBoundingClientRect().top;
    const others = [...document.querySelectorAll('.sidebar button')].filter(b => b !== p);
    return { lowest: others.every(b => b.getBoundingClientRect().top < top), apart: top - Math.max(...others.map(b => b.getBoundingClientRect().bottom)) > 24 }; })() })`);
  see("17. a new project: its parts and its rail", s34);
  check("17. a new project begun in the page keeps the accounts and the emergency fund and not the home and the loan: its parts are those two, the rail has their tabs and none of the loan, and at the bottom of it, under the others and apart from them, the plus, named Add to the project",
    JSON.stringify(s34.parts) === q(["cash", "emergency"]) && s34.rail.includes(CASH) && s34.rail.includes(EMERGENCY) && !s34.rail.includes(LOAN) && s34.rail.at(-1) === tPlus && !!s34.plus && s34.plus.lowest && s34.plus.apart, s34);
  await tab(await T("tab_dashboard"));
  const m34 = await js("metricsText()");
  await tab(await T("tab_transactions"));
  const x34 = await js("({ form: !!panel('cash_op_title'), history: !!panel('tx_history_title') })");
  await tab(tNew);
  check("17. without the loan the dashboard shows no home (no deposit, no equity, no balance of a loan) and keeps the other cash and shows the emergency fund, and the tab of the transactions has the form of a cash movement, as the project keeps the accounts",
    [await T("home_equity"), await T("mortgage_balance"), await T("house_deposit")].every(x => !m34.includes(x)) && m34.includes(await T("other_cash")) && m34.includes(await js("Texts.roleLabel(Store.get(), 'emergency')")) && m34.includes(await T("net_worth")) && x34.form && x34.history, [m34, x34]);
  // no category: the exchange rates are in the tab of the accounts, and the tab of the fund, which keeps them where the accounts are not kept, has none
  await tab(EMERGENCY);
  const fund34 = await js("order()");
  await tab(CASH);
  const cash34 = await js("order()");
  await tab(tNew);
  const [tFx34, tCur34, tAdd34] = [await T("fx_title"), await T("add_currency_title"), await T("add_account_title")];
  check("17. a project with the accounts and the emergency fund and no category has the exchange rates once, in the tab of the accounts after the form of a new account, and the tab of the fund has its own panels and no rates",
    JSON.stringify(cash34) === q([await T("cash_title"), `${tAdd34} (folded)`, tFx34, `${tCur34} (folded)`])
    && JSON.stringify(fund34) === q([await T("fund_status_title"), await T("fund_budget_title"), await T("fund_accounts_title"), `${tAdd34} (folded)`]), [cash34, fund34]);
  check("17. at the first step the accounts and the emergency fund are ticked and the home and the loan are not, each with a line of what it gives, and the two groups have their headings",
    JSON.stringify(await js("ticks()")) === q([...labels.map(l => [l, false]), [CASH, true], [EMERGENCY, true], [LOAN, false]])
    && await js(`(() => { const t0 = ${view}.innerText; return [t('new_kinds_heading'), t('new_parts_heading'), t('part_cash_help'), t('part_emergency_help'), t('part_loan_help')].every(x => t0.includes(x)); })()`), await js("ticks()"));
  await js(`tick(${q(EQ)}, true)`);
  await next();
  const s35 = await js(`({ same: bare(WalletFile.serialize(Store.get())) === bare(freshText(['equities'], ['cash', 'emergency'])), rail: rail() })`);
  check("17. Next with the shares ticked and the loan not makes the wallet Start.fresh makes for them with the accounts and the emergency fund, to the letter: five steps (the first, the shares, the accounts, the emergency fund, the end), no tab of the loan, the plus still at the bottom",
    s35.same && await stepIs(2, 5, EQ) && !s35.rail.includes(LOAN) && s35.rail.at(-1) === tPlus, [s35, await step()]);
  await next();
  check("17. the step after the shares is the accounts (3 of 5), as the project keeps them", await stepIs(3, 5, await T("new_accounts_title")), await step());
  const form17 = await js(`({ roles: ctrls(fold('add_account_title'), t('col_role')).length, currency: rowIn(fold('add_account_title'), t('col_currency')) !== null, offered: Cash.roles(Store.get(), 'cash') })`);
  check("17. the form of a new account in that step has no list of roles where the project has no loan: the one role it can give is the plain one, and its row is the currency's alone",
    form17.roles === 0 && form17.currency && JSON.stringify(form17.offered) === q(["other"]), form17);
  // the window of the plus
  await press("plusButton().click()", 800);
  const w1 = await js(`({ title: dlg()?.querySelector('.modal-title, .modal-head, header')?.textContent.trim() ?? '', rows: lackRows(), heads: lackHeads(), text: dlg()?.textContent ?? '' })`);
  see("17. the window of the plus", { rows: w1.rows, heads: w1.heads });
  check("17. the plus opens the window Add to the project, which lists only what the project lacks, the metals and the bonds under the heading of the kinds, the home and the loan under that of the rest, each with its line, the shares and the accounts, which it keeps, not among them; and it says beforehand with what target a kind comes in",
    w1.title.includes(tPlus) && JSON.stringify(w1.rows) === q([ME, BO, LOAN]) && JSON.stringify(w1.heads) === q([await T("new_kinds_heading"), await T("new_parts_heading")])
    && [await T("add_part_help"), await T("cat_help_metals"), await T("cat_help_bonds"), await T("part_loan_help"), await T("add_category_note", { target: 0, plan: tPlan, dashboard: tDash })].every(x => w1.text.includes(x)), w1);
  await press(`lackAdd(${q(LOAN)})`, 1300);
  const said36 = await toasts();
  const s36 = await js(`({ parts: Store.get().parts, rail: rail(), win: !!dlg(), kind: st().kind })`);
  await tab(await T("tab_dashboard"));
  const m36 = await js("metricsText()");
  await tab(tNew);
  check("17. Add on the loan closes the window, says in green that its tab is in the bar, and builds the app again: all three parts are kept, the rail has the tab of the loan, the new project is still at the same step (3 of 6, the loan's step has come in), and the dashboard shows the home",
    said36.length === 1 && said36[0] === "ok | " + await T("flash_part_added", { part: LOAN }) && JSON.stringify(s36.parts) === q(["cash", "emergency", "loan"]) && s36.rail.includes(LOAN) && !s36.win && s36.kind === "new"
    && await stepIs(3, 6, await T("new_accounts_title")) && m36.includes(await T("house_deposit")), [said36, s36, m36]);
  const form36 = await js(`({ roles: [...ctrls(fold('add_account_title'), t('col_role'))[0].options].map(o => o.value), now: ctrls(fold('add_account_title'), t('col_role'))[0].value })`);
  check("17. with the loan in, the form of a new account in the step of the accounts lists the roles of the cash accounts' tab, the prepayment pot, the home fund and the plain one, which it begins at: not the emergency fund's",
    JSON.stringify(form36.roles) === q(["prepay", "home", "other"]) && form36.now === "other", form36);
  // a kind of assets: it comes in last, with the target the window said
  await press("plusButton().click()", 800);
  const w2 = await js("({ rows: lackRows(), heads: lackHeads() })");
  check("17. the window now lists the two kinds alone, under their heading: the home and the loan are in the project", JSON.stringify(w2.rows) === q([ME, BO]) && JSON.stringify(w2.heads) === q([await T("new_kinds_heading")]), w2);
  await press(`lackAdd(${q(ME)})`, 1300);
  const said37 = await toasts();
  const s37 = await js(`({ cats: Object.keys(Store.get().categories), targets: Object.values(Store.get().categories).map(c => c.target_pct), buckets: Object.keys(Store.get().buckets), rail: rail(), opens: WalletFile.check(Store.get()).length })`);
  check("17. Add on the metals brings them in last, said in green with the target: the shares keep their 100 %, the metals come with 0 %, a bucket of their name and a tab of their own; the plus stays, for the bonds; the file opens",
    said37.length === 1 && said37[0] === "ok | " + await T("flash_category_added", { category: ME, target: 0, plan: tPlan, dashboard: tDash }) && JSON.stringify(s37.cats) === q(["equities", "metals"]) && JSON.stringify(s37.targets) === "[100,0]"
    && s37.buckets.includes(ME) && s37.rail.includes(ME) && s37.rail.at(-1) === tPlus && s37.opens === 0 && await stepIs(4, 7, await T("new_accounts_title")), [said37, s37]);
  await press("plusButton().click()", 800);
  await press(`lackAdd(${q(BO)})`, 1300);
  const said38 = await toasts();
  const s38 = await js(`({ cats: Object.keys(Store.get().categories), targets: Object.values(Store.get().categories).map(c => c.target_pct), rail: rail(), plus: !!plusButton(), lacks: Start.lacks(Store.get()) })`);
  check("17. Add on the bonds brings in the last of what the app knows, and the plus goes: the project lacks nothing, the rail ends with the privacy and the targets are 100, 0 and 0",
    said38.length === 1 && said38[0] === "ok | " + await T("flash_category_added", { category: BO, target: 0, plan: tPlan, dashboard: tDash }) && JSON.stringify(s38.cats) === q(["equities", "metals", "bonds"]) && JSON.stringify(s38.targets) === "[100,0,0]"
    && !s38.plus && s38.rail.at(-1) === await T("tab_privacy") && s38.lacks.categories.length === 0 && s38.lacks.parts.length === 0 && await stepIs(5, 8, await T("new_accounts_title")), [said38, s38]);

  // ---------------------------------------------------------------- 18. the parts in the settings: a part goes only while it holds nothing
  await tab(tSettings);
  const s39 = await js(`({ ticks: tickIn('settings_parts_title'), text: panel('settings_parts_title').textContent, loan: [t('set_prepay_share'), t('set_min_prepayment'), t('set_alt_yield')].map(x => ${view}.textContent.includes(x)), other: [t('set_drift'), t('set_stale_days')].map(x => ${view}.textContent.includes(x)), fund: [t('set_emergency_target'), t('set_monthly_expenses')].map(x => ${view}.textContent.includes(x)) })`);
  check("18. the settings have a panel What the project keeps with a tick for each part, all set, and a line of what each gives; the fields of the budget about the emergency fund and about the loan are there, as the project keeps them",
    JSON.stringify(s39.ticks) === q([[CASH, true], [EMERGENCY, true], [LOAN, true]]) && [await T("settings_parts_help"), await T("part_cash_help"), await T("part_emergency_help"), await T("part_loan_help")].every(x => s39.text.includes(x)) && s39.loan.every(Boolean) && s39.fund.every(Boolean) && s39.other.every(Boolean), s39);
  // an account which holds nothing is still an account: the part holds it
  await tab(CASH);
  await press(`${acc}.querySelector('summary').click()`, 300);
  await js(`fill(${acc}, t('col_account'), ['Konto'])`); await js(`fill(${acc}, t('col_amount'), ['0'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said40 = await toasts();
  check("18. an account with nothing in it is opened", said40.length === 1 && said40[0] === "ok | " + await T("flash_account_added", { name: "Konto" }), said40);
  await tab(tSettings);
  const held40 = await wallet();
  await js(`fill(panel('settings_budget_title'), t('set_emergency_target'), ['4321'])`); // typed in another panel, not saved: the refusal must leave it
  await js(`untickIn('settings_parts_title', ${q(CASH)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`);
  const refused40 = await toasts();
  const hold40 = await js("Store.get().cash.length");
  check("18. the accounts unticked and saved are refused in red while an account is there, the words naming the part and what it holds; the wallet is as it was and the rail has the tab still",
    refused40.length === 1 && refused40[0] === "err | " + await T("err_part_holds", { part: CASH, what: await T("part_found_accounts", { count: hold40 }) }) && await wallet() === held40 && (await js("rail()")).includes(CASH), [refused40, hold40]);
  const after40 = await js(`({ ticks: tickIn('settings_parts_title'), typed: ctrls(panel('settings_budget_title'), t('set_emergency_target')).map(x => x.value) })`);
  check("18. after the refusal the panel shows what the project keeps, the accounts ticked again, and the number typed in another panel of the settings is still there: only the ticks were drawn again",
    JSON.stringify(after40.ticks) === q([[CASH, true], [EMERGENCY, true], [LOAN, true]]) && JSON.stringify(after40.typed) === q(["4321"]), after40);
  // the account is closed in the table of the accounts (what the page has for it), and then the part goes
  await tab(CASH);
  await js(`gridRow(panel('cash_title'), 'Konto').querySelector('input[type=checkbox]').click()`);
  await js(`tick(${q(await T("confirm_close_accounts"))}, true)`);
  await press(`button(t('btn_save_accounts'), panel('cash_title')).click()`);
  const said41 = await toasts();
  await tab(tSettings);
  await js(`untickIn('settings_parts_title', ${q(CASH)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`, 900);
  const said42 = await toasts();
  const s42 = await js(`({ parts: Store.get().parts, rail: rail(), view: document.querySelector('.view-title').textContent, ticks: tickIn('settings_parts_title'), cash: Store.get().cash.length })`);
  check("18. with the account closed the same save is made: said in green, the app is built again, the accounts are gone from the project (parts: the emergency fund and the loan), the rail has no tab of them, and the settings stay open with the accounts unticked",
    said41.length === 1 && said42.length === 1 && said42[0] === "ok | " + await T("flash_settings_saved") && JSON.stringify(s42.parts) === q(["emergency", "loan"]) && !s42.rail.includes(CASH) && s42.view === tSettings
    && JSON.stringify(s42.ticks) === q([[CASH, false], [EMERGENCY, true], [LOAN, true]]) && s42.cash === 0, [said41, said42, s42]);
  await tab(await T("tab_dashboard"));
  const m42 = await js("metricsText()");
  await tab(await T("tab_transactions"));
  const x42 = await js("({ form: !!panel('cash_op_title'), history: !!panel('tx_history_title') })");
  check("18. without the accounts the dashboard has no other cash, and the tab of the transactions keeps the form of a cash movement, as the emergency fund is kept", !m42.includes(await T("other_cash")) && x42.form && x42.history, [m42, x42]);
  await tab(tNew);
  const s43 = await js(`({ text: ${view}.innerText })`);
  check("18. the step of the accounts is gone with the part and the project is back at the first step, seven steps now (the first, the three kinds, the emergency fund, the loan, the end), with no step of the budget",
    await stepIs(1, 7, await T("new_hello_title")) && !s43.text.includes(await T("new_accounts_title")), [await step(), s43.text.slice(0, 200)]);
  for(let k = 0; k < 6; k++) await next();
  const done43 = await js(`({ text: ${view}.innerText, metrics: [...${view}.querySelectorAll('.metrics .metric')].map(m => [m.innerText.split('\\n')[0].trim(), m.querySelector('.metric-value').textContent.trim()]) })`);
  check("18. the last step (7 of 7) shows the accounts, none, among its three numbers, as the emergency fund is kept and may hold them", await stepIs(7, 7, await T("new_done_title")) && JSON.stringify(done43.metrics.map(m => m[0])) === q([await T("new_done_instruments"), await T("new_accounts_title"), await T("net_worth")]) && done43.metrics[1][1] === "0", done43.text.slice(0, 300));
  await back(); await back();
  // the emergency fund holds its accounts and its target: it goes only when it holds neither
  await js(`fill(${acc}, t('col_account'), ['Poduszka'])`); await js(`fill(${acc}, t('col_amount'), ['0'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said60 = await toasts();
  const s60 = await js(`({ fund: gridNames(panel('fund_accounts_title')), role: Store.get().cash.at(-1).role, holds: Parts.holds(Store.get(), 'emergency'), cash: Parts.holds(Store.get(), 'cash') })`);
  check("18. an account of the emergency fund opened in its step with nothing in it stands in the fund's table, and the fund holds it, the cash does not",
    said60.length === 1 && said60[0] === "ok | " + await T("flash_account_added", { name: "Poduszka" }) && JSON.stringify(s60.fund) === q(["Poduszka"]) && s60.role === "emergency" && s60.holds === true && s60.cash === false, [said60, s60]);
  await tab(tSettings);
  const held60 = await wallet();
  await js(`untickIn('settings_parts_title', ${q(EMERGENCY)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`);
  const refused60 = await toasts();
  check("18. the emergency fund unticked and saved is refused in red while its account is there, the words naming the part and what it holds; the wallet as it was and its tab still in the rail",
    refused60.length === 1 && refused60[0] === "err | " + await T("err_part_holds", { part: EMERGENCY, what: await T("part_found_emergency", { count: 1 }) }) && await wallet() === held60 && (await js("rail()")).includes(EMERGENCY), [refused60]);
  await tab(EMERGENCY);
  await js(`gridRow(panel('fund_accounts_title'), 'Poduszka').querySelector('input[type=checkbox]').click()`);
  await js(`tick(${q(await T("confirm_close_accounts"))}, true)`);
  await press(`button(t('btn_save_accounts'), panel('fund_accounts_title')).click()`);
  const said61 = await toasts();
  await js(`fill(panel('fund_budget_title'), t('set_emergency_target'), ['500'])`);
  await press(`button(t('btn_save'), panel('fund_budget_title')).click()`);
  const said62 = await toasts();
  await tab(tSettings);
  const held62 = await wallet();
  await js(`untickIn('settings_parts_title', ${q(EMERGENCY)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`);
  const refused62 = await toasts();
  check("18. with the account closed a target of 500 holds the fund as well: refused in red, the words naming the part and the target; the wallet as it was",
    said61.length === 1 && said62.length === 1 && said62[0] === "ok | " + await T("flash_settings_saved") && refused62.length === 1 && refused62[0] === "err | " + await T("err_part_holds", { part: EMERGENCY, what: await T("part_found_target") }) && await wallet() === held62, [said61, said62, refused62]);
  await tab(EMERGENCY);
  await js(`fill(panel('fund_budget_title'), t('set_emergency_target'), ['0'])`);
  await press(`button(t('btn_save'), panel('fund_budget_title')).click()`);
  await toasts();
  // the fund holds nothing now and the loan never held anything: both go in one save
  await tab(tSettings);
  await js(`untickIn('settings_parts_title', ${q(EMERGENCY)}, false)`);
  await js(`untickIn('settings_parts_title', ${q(LOAN)}, false)`);
  await press(`button(t('btn_save'), panel('settings_parts_title')).click()`, 900);
  const said44 = await toasts();
  const s44 = await js(`({ parts: Store.get().parts, rail: rail(), loan: [t('set_prepay_share'), t('set_min_prepayment'), t('set_alt_yield')].map(x => ${view}.textContent.includes(x)), fund: [t('set_emergency_target'), t('set_monthly_expenses')].map(x => ${view}.textContent.includes(x)), other: [t('set_drift'), t('set_stale_days')].map(x => ${view}.textContent.includes(x)), opens: WalletFile.check(Store.get()).length })`);
  check("18. the emergency fund holds nothing now and the loan never held anything, so both go: a project with no part at all, its rail with no tab of a part, the fields of the budget about them gone from the settings and the others kept; the file opens",
    said44.length === 1 && said44[0] === "ok | " + await T("flash_settings_saved") && JSON.stringify(s44.parts) === "[]" && !s44.rail.includes(CASH) && !s44.rail.includes(EMERGENCY) && !s44.rail.includes(LOAN)
    && s44.loan.every(x => !x) && s44.fund.every(x => !x) && s44.other.every(Boolean) && s44.opens === 0, [said44, s44]);
  await press("plusButton().click()", 800);
  const w3 = await js("({ rows: lackRows(), heads: lackHeads() })");
  await press("dlg().querySelector('button')?.click()", 500);
  check("18. the window of the plus lists the three parts again, and no kind of assets: the project keeps all three", JSON.stringify(w3.rows) === q([CASH, EMERGENCY, LOAN]) && JSON.stringify(w3.heads) === q([await T("new_parts_heading")]), w3);

  // ---------------------------------------------------------------- 19. the broker's export in a project without accounts
  await tab(tNew);
  const toStep = async (n, total, title) => { for(let k = 0; k < 12 && !(await stepIs(n, total, title)); k++) { const s = await step(); await (Number(s[0].match(/\d+/)[0]) < n ? next() : back()); } return stepIs(n, total, title); };
  check("19. at the step of the shares (2 of 5): hello, the three kinds and the end", await toStep(2, 5, EQ), await step());
  await give(fGood);
  const p45 = await js("tableOf()");
  const noted = await js(`imp().textContent.includes(t('import_part_added', { part: t('tab_cash') }))`);
  check("19. an export given to a project without the accounts is previewed with the note that the import brings the accounts in, for the XTB account", !!p45 && p45.length === 5 && noted, [p45?.length, noted]);
  const expected45 = await js(`(async () => { const copy = WalletFile.parse(WalletFile.serialize(Store.get()));
    const x = Xtb.read(await Xlsx.read(bytesOf(${q(goodBytes.toString("base64"))}))); Xtb.apply(copy, x); return WalletFile.serialize(copy); })()`);
  await press("button(t('btn_import'), imp()).click()", 1300);
  const said45 = await toasts();
  const s45 = await js(`({ parts: Store.get().parts, accounts: Store.get().cash.map(a => a.name), rail: rail(), opens: WalletFile.check(Store.get()).length })`);
  check("19. the import is made and the accounts are in the project: said in green (5 instruments, 4 operations), the wallet is what Xtb.apply leaves of a copy, the part is kept, the XTB account is there, the rail has the tab of the accounts, the file opens",
    said45.length === 1 && said45[0] === "ok | " + await T("flash_import_done", { instruments: 5, operations: 4 }) && await js(`bare(${q(await wallet())}) === bare(${q(expected45)})`) && JSON.stringify(s45.parts) === q(["cash"])
    && s45.accounts.includes("XTB") && s45.rail.includes(CASH) && s45.opens === 0 && await stepIs(2, 6, EQ), [said45, s45]);

  await page.end();
};
