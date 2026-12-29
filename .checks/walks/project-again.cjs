// .checks/walks/project-again.cjs
//
// A part of the walk `project` (a new project): a second project over a saved one (the metals alone, another choice taken,
// a refusal mended by a currency), New project and Open the example over unsaved changes, the folded forms in the tabs of
// the example, a project saved by a download, the form of a new account which follows its tab, and a sealed project: what goes out,
// what a refusal of the sealing says and what a remembered sealed file answers.

"use strict";

const { projectPage } = require("../project-page.cjs");

module.exports = async function walk(h) {
  const { js, sleep, quiet, check, see, bare, wallet } = h;
  const page = await projectPage(h);
  const { q, T, tab, toasts, press, addMetal, view, next, back, step, stepIs, give, openProject, closeProject, inProject, fGood, fFranc, tNew, labels, EQ, ME, CASH, EMERGENCY, LOAN, tEmergency, eq, acc, cur, restOf } = page;
  // what section 12 stands on: a project of its own, with choices at its first step, led to its last step and saved as a file
  await js("disk.mode = 'handle'");
  await openProject();
  await inProject("btn_new_project");
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(LOAN)}, true)`);
  for(let k = 0; k < 5; k++) await next();
  await press(`button(t('btn_save_as_file'), ${view}).click()`, 900);
  await toasts();

  // ---------------------------------------------------------------- 12. a second project: the metals, another choice taken, the refusal mended
  await openProject();
  await inProject("btn_new_project");
  const s14 = await js(`({ ask: question(), dlg: !!dlg(), st: st(), same: WalletFile.serialize(Store.get()) === freshText([], Parts.usual), rail0: rail()[0], ticks: ticks() })`);
  check("12. New project over the saved file asks nothing and begins a second project at its first step, with no switch set (not where the first one ended)",
    s14.ask === null && !s14.dlg && s14.same && s14.st.kind === "new" && s14.rail0 === tNew && await stepIs(1, 4, await T("new_hello_title")) && JSON.stringify(s14.ticks) === q([...labels.map(l => [l, false]), [CASH, true], [EMERGENCY, true], [LOAN, false]]), [s14, await step()]);
  await js(`tick(${q(ME)}, true)`); await js(`tick(${q(LOAN)}, true)`);
  await next();
  const s15 = await js(`({ order: order(), zone: !!zone(), bonds: !!panel('bonds_title'), same: bare(WalletFile.serialize(Store.get())) === bare(freshText(['metals'])) })`);
  const GOLD = await T("metal_gold"), SILVER = await T("metal_silver"), tChange = await T("btn_change_paper");
  check("12. with the metals alone the project has six steps, and the metals' has the form of a purchase and the instruments' table, and nothing of the shares or the bonds", await stepIs(2, 6, ME) && s15.same && JSON.stringify(s15.order) === q([await T("buy_title"), `${await T("buy_manual_title")} (folded)`, await T("instruments_title")]) && !s15.zone && !s15.bonds, [await step(), s15]);
  const metalForm = async () => js(`(() => { const c = buyCtrls(t('field_metal')); return { metals: [...c[0].options].map(o => [o.value, o.textContent.trim()]), metal: c[0].value, units: [...c[1].options].map(o => [o.value, o.textContent.trim()]), unit: c[1].value, state: buyState() }; })()`);
  const mf = await metalForm();
  check("12. the form of the metals in the step begins with the list of the metals (gold, silver), gold chosen, and the troy ounce or the gram to choose for its unit, the ounce chosen; the paper typed by hand is folded under it, and there is no search, no ticker, no symbol and no line of the gram",
    mf.state.mode === await T("buy_mode_held") && q(mf.metals) === q([["XAU", GOLD], ["XAG", SILVER]]) && mf.metal === "XAU" && q(mf.units) === q([["oz", await T("unit_troy_ounce")], ["g", await T("unit_gram")]]) && mf.unit === "oz"
    && ![await T("col_ticker"), await T("col_price_symbol"), await T("buy_gram_note"), await T("search_need_key"), await T("btn_search")].some(x => mf.state.text.includes(x)) && await js("buyP().querySelector('details')?.open === false"), mf);
  const handNote = await js("buyP().textContent.includes(t('buy_manual_help'))");
  await js("buyManual('Platinum bar', 'USD', 'oz')"); await quiet();
  const mo = await js("buyState()");
  check("12. a metal typed by hand, in the folded part, becomes the paper chosen: its name and currency in a line with the way to change it, no choice of a metal left, and the fold said before that such a paper has no quotes",
    handNote && !!mo.line && mo.line.includes("Platinum bar") && mo.line.includes("USD") && mo.buttons.some(b => b.endsWith(tChange)) && (await js("buyCtrls(t('field_metal')).length")) === 0, mo);
  await js(`[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(${q(tChange)})).click()`); await quiet();
  const ms = await metalForm();
  check("12. the way back from it gives the list of the metals again, gold chosen and the ounce", ms.metal === "XAU" && ms.unit === "oz" && ms.state.line === null, ms);
  await js("buyFill(t('field_metal'), ['XAG'])"); await quiet();
  const ms2 = await metalForm();
  check("12. silver chosen keeps the ounce as its unit and the form as it is, with no line of the gram", ms2.metal === "XAG" && ms2.unit === "oz" && !ms2.state.text.includes(await T("buy_gram_note")), ms2);
  // gold in grams: the gram chosen in the form says the price is the price of a gram; added, the instrument is held in grams, and a download of ounce prices becomes the price of a gram
  await js("buyFill(t('field_metal'), ['XAU', 'g'])"); await quiet();
  const gf = await metalForm();
  check("12. the gram chosen in the step's form for gold shows the line which says the price is the price of a gram, and the line was not there for the ounce", gf.state.text.includes(await T("buy_gram_note")) && gf.unit === "g" && gf.metal === "XAU", gf);
  await js("buyFill(t('buy_how_many'), ['10'])");
  await press("buyBtn(t('btn_add')).click()");
  const saidG = await toasts();
  await js(`setCell(${q(GOLD)}, 'col_price', '75')`); await press("saveTable()"); await toasts();
  check("12. gold added in grams is held in grams: the unit g, the number of grams in an ounce as the quotation, the quantity typed and the price typed in the table; the wallet opens",
    saidG.length === 1 && saidG[0].startsWith("ok | ") && await js("(() => { const a = Store.get().assets.find(x => x.ticker === 'XAU'); return !!a && a.name === " + q(GOLD) + " && a.unit === 'g' && a.quote_units === 31.1034768 && a.price === 75 && a.opening_quantity === 10 && a.currency === 'USD' && a.price_symbol === ''; })()")
    && await js("!WalletFile.check(Store.get()).length"), saidG);
  await js(`(() => { const a = Store.get().assets.find(x => x.ticker === 'XAU'); a.price_updated = ${JSON.stringify(h.SESSIONS.at(-10))}; PriceHistory.takePrices(Store.get(), { asset_id: a.id, kind: 'days', metal: true, symbol: 'XAUUSD.FOREX', since: ${JSON.stringify(h.SESSIONS.at(-5))}, until: ${JSON.stringify(h.L)} }, [[${JSON.stringify(h.SESSIONS.at(-2))}, null, '2345.678'], [${JSON.stringify(h.L)}, null, '3000.127']]); })()`);
  const gramed = await js("(() => { const a = Store.get().assets.find(x => x.ticker === 'XAU'), p = Valuation.positions(Store.get()).find(x => x.id === a.id); return { price: a.price, value: p.value_base, rate: Store.get().settings.fx.USD, stored: Object.values(Store.get().prices[a.id]).map(x => x[1]) }; })()");
  check("12. after a made-up download the price of the gram is the ounce's, in cents (3000.13), divided by 31.1034768, 96.456419, the older close 75.415363, and ten grams are worth ten times it",
    gramed.price === 96.456419 && JSON.stringify(gramed.stored) === q([75.415363, 96.456419]) && Math.abs(gramed.value - 10 * 96.456419 / gramed.rate) < 1e-9, gramed);
  check("12. the table of the step names the gold in grams", JSON.stringify(await js("gridNames(panel('instruments_title'))")) === q([GOLD]), await js("gridNames(panel('instruments_title'))"));
  // taken out again (by the logic, as a table would), and the step drawn anew: the rest of the walk is as it was
  await js("(() => { const d = Store.get(); Instruments.save(d, [{ id: d.assets.find(x => x.ticker === 'XAU').id, delete: true }]); })()");
  await back(); await next();
  check("12. the gold in grams is gone, the step is the metals' again with its form", await stepIs(2, 6, ME) && !(await js("Store.get().assets.length")), await step());
  const said15 = await addMetal("XAU", "2", { price: "3000" });
  check("12. a metal of the list is added, and the table of what is held appears with it", said15.length === 1 && said15[0].startsWith("ok | ") && JSON.stringify(await js("gridNames(panel('instruments_title'))")) === q([GOLD]) && !(await js("!!panel('stock_title')")) && await stepIs(2, 6, ME), said15);
  check("12. gold of the list is added under its own name, with the ticker XAU, dollars, the ounce, one unit of the quotation and no price symbol", await js("(() => { const a = Store.get().assets.find(x => x.ticker === 'XAU'); return !!a && a.name === " + q(GOLD) + " && a.price_symbol === '' && a.unit === 'oz' && a.quote_units === 1 && a.currency === 'USD'; })()"));
  const withGold = await wallet();
  await back();
  await js(`tick(${q(EQ)}, true)`);
  await next();
  const s16 = await js(`({ ask: question(), cats: Object.keys(Store.get().categories), st: st(), assets: Store.get().assets.map(a => a.name), rail: rail() })`);
  see("12. another choice taken", s16);
  check("12. the shares ticked beside the metals come into the project, which keeps its gold coin: no question, still new, at the step of the shares (2 of 7)",
    s16.ask === null && JSON.stringify(s16.cats) === q(["equities", "metals"]) && JSON.stringify(s16.assets) === q([GOLD]) && s16.st.kind === "new" && s16.st.unsaved && await stepIs(2, 7, EQ) && s16.rail.includes(await T("tab_market")) && s16.rail.includes(ME)
    && restOf(await wallet()) === restOf(withGold), [s16, await step()]);
  // the export with a bond fund, into a project which keeps no bonds: the fund is a share, so it is previewed in the shares' bucket and nothing is refused
  const before17 = await wallet();
  await give(fGood);
  const said17 = await toasts();
  const preview17 = await js("tableOf()");
  check("12. the export with a bond fund is previewed in a project which keeps no bonds, the fund in the shares' bucket like every instrument, with nothing said and the wallet as it was",
    said17.length === 0 && !!preview17 && preview17.length === 5 && preview17.every(r => JSON.stringify(r[3]) === JSON.stringify(eq)) && preview17[3][0] === "LYQ2.DE" && await wallet() === before17, [said17, preview17]);
  // the export with a share in francs: refused for the lack of a rate, mended by a currency added in the page
  await give(fFranc);
  const said18 = await toasts();
  const lead = (await T("err_xtb_result", { problems: "§" })).split("§")[0];
  check("12. an export with a share in francs is refused while the wallet has no rate for them, in red, saying so", said18.length === 1 && said18[0].startsWith("err | " + lead) && said18[0].includes("CHF") && await js("!tableOf()") && await wallet() === before17, said18);
  await next(); await next();
  await js(`fill(${cur}, t('field_currency_code'), ['chf'])`); await js(`fill(${cur}, t('field_currency_rate'), ['0.94'])`);
  await press(`button(t('btn_add'), ${cur}).click()`); await toasts();
  await back(); await back();
  await give(fFranc);
  const p19 = await js("tableOf()");
  await press("button(t('btn_import'), imp()).click()", 700);
  const said19 = await toasts();
  const s19 = await js("(() => { const w = Store.get(), a = w.assets.find(x => x.ticker === 'NOVN.CH'); return { franc: a ? [a.currency, Transactions.quantities(w)[a.id]] : null, assets: w.assets.length, opens: WalletFile.check(w).length }; })()");
  see("12. the same export after the currency was added", [p19?.map(r => r[0]), said19, s19]);
  check("12. with the franc added in the step of the accounts the same export is previewed and imported: the refusal is mended in the page",
    !!p19 && p19.length === 5 && said19.length === 1 && said19[0] === "ok | " + await T("flash_import_done", { instruments: 5, operations: 4 }) && JSON.stringify(s19.franc) === q(["CHF", 2]) && s19.assets === 6 && s19.opens === 0, [p19, said19, s19]);

  // ---------------------------------------------------------------- 13. out of the project
  const held13 = await wallet();
  await openProject();
  await inProject("btn_new_project");
  const asked0 = await js("question()");
  await press("answer(false)", 500);
  check("13. New project over the unsaved project asks about the changes which would be lost; answered no, the project stays as it is, at its step",
    asked0 === "wrn | " + await T("ask_discard") && await js("st().kind") === "new" && await wallet() === held13, [asked0, await js("st()")]);
  if(await js("!!dlg()")) await closeProject();
  check("13. and the step is the one it was at (the shares', 2 of 7)", await stepIs(2, 7, EQ), await step());
  await openProject();
  await inProject("btn_load_example");
  const asked3 = await js("question()");
  await press("answer(false)", 500);
  const stay = await js("({ st: st().kind, dlg: !!dlg() })");
  check("13. Open the example over the unsaved project asks about the changes which would be lost; answered no, the project stays", asked3 === "wrn | " + await T("ask_discard") && stay.st === "new", [asked3, stay]);
  if(!stay.dlg) await openProject();
  await inProject("btn_load_example");
  await press("answer(true)", 1100);
  const s20 = await js("({ st: st(), rail: rail(), heading: document.querySelector('.view-title').textContent, leaving: leaving() })");
  check("13. answered yes, the example opens: no view New project, the dashboard shown, nothing unsaved", s20.st.kind === "example" && !s20.rail.includes(tNew) && s20.heading === await T("tab_dashboard") && !s20.leaving && !s20.st.unsaved, s20);
  check("13. the example keeps all three parts and all three kinds, so its rail has the tab of the accounts, the tab of the emergency fund and the tab of the loan and no plus at the bottom", s20.rail.includes(await T("tab_cash")) && s20.rail.includes(await T("tab_emergency")) && s20.rail.includes(await T("tab_mortgage")) && !s20.rail.includes(await T("add_part_title")), s20.rail);

  // ---------------------------------------------------------------- 14. the folded forms in the tabs of the example
  await toasts();
  await tab(await T("tab_market"));
  const market = await js("order()");
  see("14. the market's tab", market);
  const tFx = await T("fx_title"), tCur = await T("add_currency_title");
  check("14. the panel of the rates ends with the form of a new currency, folded", market.indexOf(`${tCur} (folded)`) === market.indexOf(tFx) + 1 && market.indexOf(tFx) >= 0 && await js(`!!panel('fx_title').contains(${cur})`), market);
  await press(`${cur}.querySelector('summary').click()`, 300);
  await js(`fill(${cur}, t('field_currency_code'), ['sek'])`); await js(`fill(${cur}, t('field_currency_rate'), ['11.2'])`);
  await press(`button(t('btn_add'), ${cur}).click()`);
  const said21 = await toasts();
  const s21 = await js("({ fx: Store.get().settings.fx.SEK ?? null, shown: panel('fx_title').innerText.includes('SEK'), st: st() })");
  check("14. a currency added there is said in green and stands among the rates at once", said21.length === 1 && said21[0] === "ok | " + await T("flash_currency_added", { currency: "SEK" }) && s21.fx === 11.2 && s21.shown, [said21, s21]);

  // ---------------------------------------------------------------- 15. a new project saved as a file where the browser only downloads
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js("disk.mode = 'download'");
  const writes0 = await js("disk.writes.length");
  await next(); await next(); await next();
  const s22 = await js("({ step: stepLine(), st: st() })");
  await press(`button(t('btn_save_as_file'), ${view}).click()`, 900);
  const said22 = await toasts();
  const s23 = await js("({ st: st(), asked: disk.asked.at(-1), rail: rail(), heading: document.querySelector('.view-title').textContent, said: said(), leaving: leaving(), file: disk.file === WalletFile.serialize(Store.get()) })");
  see("15. saved as a file by a download", [s22, said22, s23.st, s23.asked, s23.rail[0]]);
  check("15. a new project saved as a file where the browser gives no handle is a file of this device from then on: named as the downloaded file, saved, not written in place; the view New project is gone and the dashboard shown",
    s22.st.kind === "new" && said22.length === 1 && said22[0].startsWith("ok | ") && s23.st.kind === "local" && s23.st.name === (s23.asked || "copy.json") && s23.st.status === "saved" && !s23.st.unsaved && !s23.st.inPlace && s23.file
    && !s23.rail.includes(tNew) && s23.heading === await T("tab_dashboard") && !s23.leaving, [said22, s23]);
  await tab(await T("tab_cash"));
  await press(`${acc}.querySelector('summary').click()`, 300);
  await js(`fill(${acc}, t('col_account'), ['Konto'])`); await js(`fill(${acc}, t('col_amount'), ['10'])`);
  await press(`button(t('btn_add'), ${acc}).click()`); await toasts();
  await sleep(2500);
  const s24 = await js("({ st: st(), writes: disk.writes.length, banner: said().banner, leaving: leaving() })");
  see("15. after a change", s24);
  check("15. a change after it is unsaved again and written nowhere by itself: the banner offers the download, as for any file the page cannot write",
    s24.st.kind === "local" && s24.st.status === "dirty" && s24.st.unsaved && s24.writes === writes0 && s24.banner.includes(await T("banner_download_needed")) && s24.leaving, s24);

  // ---------------------------------------------------------------- 23. the form of a new account follows its tab; the advice of a fund with no target
  // The form of the cash tab offers the roles whose accounts lie in it, and the form of the emergency fund none (its account has the one role), so
  // an account typed into either lies in the table of that tab, and the one message says it was added; the save of a table is "Save accounts" in both.
  await openProject();
  await inProject("btn_load_example");
  if(await js("!!question()")) await press("answer(true)", 1100);
  await tab(CASH);
  const cash23 = await js(`({ roles: [...ctrls(fold('add_account_title'), t('col_role'))[0].options].map(o => o.value), now: ctrls(fold('add_account_title'), t('col_role'))[0].value, save: button(t('btn_save_accounts'), panel('cash_title'))?.textContent.trim() ?? null })`);
  check("23. in the example the form of a new account in the cash tab lists the pot of the prepayment, the home fund and the plain one, begins at the plain one and has no emergency fund; the button which saves the table is Save accounts",
    JSON.stringify(cash23.roles) === q(["prepay", "home", "other"]) && cash23.now === "other" && (cash23.save ?? "").endsWith(await T("btn_save_accounts")), cash23);
  await press(`${acc}.querySelector('summary').click()`, 300);
  await js(`fill(${acc}, t('col_account'), ['Kieszonkowe'])`); await js(`fill(${acc}, t('col_amount'), ['40'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said23a = await toasts();
  const s23a = await js(`({ last: (() => { const a = Store.get().cash.at(-1); return [a.name, a.role, a.amount]; })(), cash: gridNames(panel('cash_title')), fund: Store.get().cash.filter(a => a.role === 'emergency').map(a => a.name) })`);
  check("23. an account typed there lies in the table of the cash tab, with the one message that it was added, and in no other",
    said23a.length === 1 && said23a[0] === "ok | " + await T("flash_account_added", { name: "Kieszonkowe" }) && JSON.stringify(s23a.last) === q(["Kieszonkowe", "other", 40]) && s23a.cash.includes("Kieszonkowe") && !s23a.fund.includes("Kieszonkowe"), [said23a, s23a]);
  await tab(EMERGENCY);
  const fund23 = await js(`({ roles: ctrls(fold('add_account_title'), t('col_role')).length, currency: rowIn(fold('add_account_title'), t('col_currency')) !== null, save: button(t('btn_save_accounts'), panel('fund_accounts_title'))?.textContent.trim() ?? null })`);
  check("23. in the example the form of a new account in the emergency fund's tab has no list of roles, and the button which saves the table is Save accounts as in the cash tab",
    fund23.roles === 0 && fund23.currency && (fund23.save ?? "").endsWith(await T("btn_save_accounts")), fund23);
  await press(`${acc}.querySelector('summary').click()`, 300);
  await js(`fill(${acc}, t('col_account'), ['Rezerwa'])`); await js(`fill(${acc}, t('col_amount'), ['25'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said23b = await toasts();
  const s23b = await js(`({ last: (() => { const a = Store.get().cash.at(-1); return [a.name, a.role, a.amount]; })(), fund: gridNames(panel('fund_accounts_title')) })`);
  await tab(CASH);
  const cash23b = await js("gridNames(panel('cash_title'))");
  check("23. an account typed there is the fund's: it lies in the table of the fund's tab, with the one message that it was added, and not in the table of the cash tab",
    said23b.length === 1 && said23b[0] === "ok | " + await T("flash_account_added", { name: "Rezerwa" }) && JSON.stringify(s23b.last) === q(["Rezerwa", "emergency", 25]) && s23b.fund.includes("Rezerwa") && !cash23b.includes("Rezerwa"), [said23b, s23b, cash23b]);
  // a new project has no target: its advice says where to set one, as information, and once there is a target the fund is told by its numbers
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`window.noteList = () => [...document.querySelectorAll('.view .note')].map(n => ({ title: n.querySelector('strong')?.textContent.trim() ?? null, text: n.querySelector('span:not(.icon)')?.textContent.trim() ?? null, color: n.getAttribute('color') })); true`);
  const tRecs = await T("tab_recommendations");
  await tab(tRecs);
  const notes23 = await js("({ notes: noteList(), info: LEVELS.info.color, warn: LEVELS.warn.color, have: Texts.money(Store.get(), 0), target: Valuation.emergencyFund(Store.get()).target })");
  const [tNone, tNoneText, tFull] = [await T("rec_ef_none_t"), await T("rec_ef_none_x", { have: notes23.have, tab: await T("tab_emergency") }), await T("rec_ef_full_t")];
  const none23 = notes23.notes.filter(n => n.title === tNone);
  check("23. the advice of a new project, whose fund has no target, has one note about the fund, as information: it says there is no target yet, how much is in the fund and where to set the target (the name of the fund's tab); no word of a full fund",
    notes23.target === 0 && none23.length === 1 && none23[0].color === notes23.info && notes23.info !== notes23.warn && none23[0].text === tNoneText && notes23.notes.every(n => n.title !== tFull), notes23);
  await tab(tEmergency);
  await js(`fill(panel('fund_budget_title'), t('set_emergency_target'), ['6000'])`);
  await press(`button(t('btn_save'), panel('fund_budget_title')).click()`);
  await toasts();
  await tab(tRecs);
  const notes23b = await js(`({ notes: noteList(), warn: LEVELS.warn.color, title: (() => { const d = Store.get(), m = (x) => Texts.money(d, x); return Texts.tr(d, 'rec_ef_t', { have: m(0), target: m(6000), pct: Texts.num(d, 0), missing: m(6000) }); })() })`);
  const ef23 = notes23b.notes.filter(n => n.title === notes23b.title);
  check("23. with a target the note of the fund is the one it always was, of a fund below half of it: a warning with its numbers, and no word of there being no target",
    ef23.length === 1 && ef23[0].color === notes23b.warn && notes23b.notes.every(n => n.title !== tNone && n.title !== tFull), notes23b);

  // ---------------------------------------------------------------- 30. a sealed project: every way out is an envelope, and a refusal of the sealing is said
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  const PASS = "made-up pass phrase of the walk";
  await js(`(async () => { window.walkRing = (await Crypt.create({ password: ${q(PASS)}, again: ${q(PASS)}, name: 'walk.json' }, { iterations: 220000 })).ring; Store.sealWith(walkRing); return true; })()`);
  await openProject();
  await inProject("btn_download_copy");
  const said30 = await toasts();
  const s30 = await js(`(async () => { const d = disk.downloads.at(-1); return { sealed: Crypt.isSealed(d.text), back: (await Crypt.open(d.text, { password: ${q(PASS)} })).text === WalletFile.serialize(Store.get()) }; })()`);
  check("30. the copy downloaded of a sealed project is an envelope which the password opens into the very wallet, and is said as any download", said30.length === 1 && said30[0] === "ok | " + await T("flash_downloaded") && s30.sealed && s30.back, [said30, s30]);
  await js("window.walkSeal = Crypt.seal; Crypt.seal = async () => { throw new Rules.RuleError('err_crypt_selfcheck'); }; true");
  const out31 = await js("disk.downloads.length + disk.asked.length");
  await inProject("btn_download_copy");
  const said31 = await toasts();
  await inProject("btn_save_as");
  const said31b = await toasts();
  const sentence = await T("err_crypt_selfcheck");
  check("31. where the sealing refuses, a download and \"Save as\" say why in the words of the page, and nothing is made of the wallet",
    said31.length === 1 && said31[0] === "err | " + sentence && said31b.length === 1 && said31b[0] === "err | " + sentence && await js("disk.downloads.length + disk.asked.length") === out31, [said31, said31b]);
  await js("Crypt.seal = walkSeal; disk.mode = 'handle'; true");
  await inProject("btn_save_as");
  await toasts();
  await js("Crypt.seal = async () => { throw new Rules.RuleError('err_crypt_selfcheck'); }; true");
  const writes32 = await js("disk.writes.length");
  await js("Store.get().strategy_notes = 'walk'; Store.changed(); true");
  await sleep(1600);
  const banner32 = await js("said().banner");
  check("32. the banner of a failed save of a sealed file says the sentence of the refusal, not its key, and nothing was written",
    banner32.includes(await T("banner_error", { error: sentence })) && !banner32.includes("err_crypt_selfcheck") && await js("disk.writes.length") === writes32, banner32);
  await js("Crypt.seal = walkSeal; true");
  await press(`button(t('btn_retry')).click()`, 900);
  await toasts();
  check("32. and Retry writes the envelope once the sealing works again", await js("disk.writes.length") === writes32 + 1 && await js("Crypt.isSealed(disk.writes.at(-1))") && await js("!Store.unsaved()"));
  await openProject();
  await inProject("btn_load_example");
  if(await js("!!question()")) await press("answer(true)", 1100);
  await toasts();
  await js(`(async () => { window.walkText = await walkSeal(walkRing, WalletFile.serialize(Store.get())); Remember.file = async () => ({ name: 'kept.json' });
    LocalFile.reopen = async () => ({ name: 'kept.json', text: walkText, handle: { name: 'kept.json' }, stamp: null }); LocalFile.permission = async () => 'granted'; Store.unlockWith(async () => false); mountApp(); return true; })()`);
  await quiet();
  const openKept = async () => { await press(`button(t('btn_open_remembered', { name: 'kept.json' })).click()`, 900); return toasts(); };
  const said33 = await openKept();
  check("33. a remembered sealed file whose password is given up is said nothing about, and the example stays", said33.length === 0 && await js("st().kind") === "example", [said33, await js("st()")]);
  await js("LocalFile.reopen = async () => null; LocalFile.permission = async () => 'prompt'; true");
  const said34 = await openKept();
  check("34. one the browser did not let the page into is said so", said34.length === 1 && said34[0] === "err | " + await T("err_remembered_denied", { name: "kept.json" }), said34);
  await js("LocalFile.reopen = async () => ({ name: 'kept.json', text: walkText, handle: { name: 'kept.json' }, stamp: null }); LocalFile.permission = async () => 'granted'; Store.unlockWith(undefined); true");
  const said35 = await openKept();
  check("35. and one which no password can be asked for is refused in the words of the page, naming the file, with the example still there",
    said35.length === 1 && said35[0] === "err | " + await T("err_remembered", { name: "kept.json", error: await T("err_file_locked") }) && await js("st().kind") === "example", said35);

  await page.end();
};
