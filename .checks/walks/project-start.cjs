// .checks/walks/project-start.cjs
//
// A part of the walk `project` (a new project): the window of a first visit which the page opens by itself at its start (once,
// nothing kept for it, the welcome, the three ways in with the example suggested and the focus on it, Escape), the window
// "Project" opened later, the base currency of a new project chosen once (the zloty) and its list inactive after, and a
// project of the emergency fund alone and no category, with the exchange rates on its tab.

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { projectPage } = require("../project-page.cjs");

module.exports = async function walk(h) {
  const { lang, core, js, send, waitFor, quiet, check, see, state, net, bare, wallet } = h;
  const LG = lang;
  const q = JSON.stringify;
  // ---------------------------------------------------------------- 0. the window "Project" at the start
  // The page remembers no project, so it shows the example and opens the window "Project" over it, once for each load of the
  // page. It is what the page did at its start, in the language of the browser (the page is chosen another by the harness after).
  const openModals = () => js("[...document.querySelectorAll('.modal')].filter(m => m.opened).map(m => ({ title: m.querySelector('.modal-title, .modal-head, header')?.textContent.trim() ?? '', buttons: [...m.querySelectorAll('.modal-body button')].map(b => b.textContent.trim()) }))");
  const inBrowser = () => js("(async () => ({ local: Object.keys(localStorage).sort(), session: Object.keys(sessionStorage).sort(), idb: ((await indexedDB.databases?.()) || []).map(d => d.name).sort(), cookie: document.cookie }))()");
  const startLang = await js("(() => { const l = (navigator.language || 'en').slice(0, 2); return ['en', 'pl', 'pt'].includes(l) ? l : 'en'; })()");
  const TS = (key) => core.I18N.t(startLang, key);
  const at0 = await openModals();
  const browser0 = await inBrowser();
  // the window of a first visit: what is in it, read from the page (the welcome: the line to lead, the four rows, the encouragement; which button
  // is the suggested one and which one has the focus, as the page has it, not as the code says)
  const winState = () => js(`(() => { const m = [...document.querySelectorAll('.modal')].find(x => x.opened); if(!m) return null;
    const body = m.querySelector('.modal-body'), kids = [...(body.firstElementChild?.children ?? [])], text = (el) => el ? el.textContent.trim() : null;
    const on = body.contains(document.activeElement) ? document.activeElement : null;
    return { title: m.querySelector('.modal-title')?.textContent.trim() ?? '', buttons: [...body.querySelectorAll('button')].map(b => b.textContent.trim()), kids: kids.map(k => k.tagName.toLowerCase() + (k.className ? '.' + k.className : '')),
      lead: text(body.querySelector('.welcome > .welcome-lead')), rows: [...body.querySelectorAll('.welcome > .welcome-rows > span')].map(text), start: text(body.querySelector('.welcome > .welcome-start')),
      primary: [...body.querySelectorAll('button.btn-primary')].map(text), panels: body.querySelectorAll('.panel').length, notes: body.querySelectorAll('.note, [level]').length, text: body.innerText,
      focus: on ? on.textContent.trim() : null, focusPrimary: !!on && on.classList.contains('btn-primary') && on.tagName === 'BUTTON' }; })()`);
  await waitFor("(() => { const m = [...document.querySelectorAll('.modal')].find(x => x.opened); return !!m && m.querySelector('.modal-body').contains(document.activeElement); })()", 3000);
  const first0 = await winState();
  const SITE = "Fortress Wallet";
  const ORDER0 = [TS("btn_load_example"), TS("btn_new_project"), TS("btn_open_local")];
  see("0. the window at the start", at0);
  see("0. the window of a first visit", { ...first0, text: undefined });
  check("0. a page which remembers no project has opened exactly one window by itself, offering the three ways in: open the example, new project, open a project, in that order",
    at0.length === 1 && first0.buttons.length === 3 && ORDER0.every((label, i) => first0.buttons[i].endsWith(label)), [at0, first0]);
  check("0. its title is the name of the page, not the title of the Project window", first0.title === SITE && first0.title !== TS("file_title"), first0.title);
  const ROWS = ["welcome_assets", "welcome_plan", "welcome_private", "welcome_online"].map(TS);
  check("0. on top of the three ways in stands the welcome: the line to lead, the four rows in their order (what it adds up, what it plans, where the data lives, when it goes online) and the encouragement, the six texts of the keys, and nothing else is above the buttons",
    first0.lead === TS("welcome_lead") && JSON.stringify(first0.rows) === q(ROWS) && first0.start === TS("welcome_start") && JSON.stringify(first0.kids) === q(["div.welcome", "row"]), first0);
  check("0. each of the four rows begins with an emoji and the whole window has no flag in it (Windows draws a flag as two letters), the encouragement ends with the pointing hand",
    first0.rows.length === 4 && first0.rows.every(r => /^\p{Extended_Pictographic}/u.test(r)) && !/\p{Regional_Indicator}/u.test(first0.text) && first0.start.endsWith("👇"), first0);
  check("0. the example is the suggested button, and the only one: the one with the primary look is the first of the three",
    first0.primary.length === 1 && first0.primary[0].endsWith(TS("btn_load_example")) && first0.buttons[0] === first0.primary[0], first0);
  check("0. in it nothing of the save is shown: no state of the save, no Save as, no download of a copy, no frame",
    first0.panels === 0 && first0.notes === 0 && !first0.text.includes(TS("source_example")) && !first0.buttons.some(b => b.endsWith(TS("btn_save_as")) || b.endsWith(TS("btn_download_copy"))), first0);
  check("0. the keyboard is at the example: the element of the page which has the focus (document.activeElement) is the button which opens it, the suggested one, not the close button", first0.focus !== null && first0.focus.endsWith(TS("btn_load_example")) && first0.focusPrimary, [first0.focus, first0.focusPrimary]);
  check("0. behind it the example is open, saved nowhere", await js("Store.state().source.kind") === "example" && (await js("document.querySelector('.banner-slot').textContent")).includes(core.I18N.t(LG, "banner_example")), await js("document.querySelector('.banner-slot').textContent"));
  await h.closeProjectWindow();
  const gone0 = await openModals();
  check("0. closed by its close button, the window leaves the example as it was, with its banner", gone0.length === 0 && await js("Store.state().source.kind") === "example" && (await js("document.querySelector('.banner-slot').textContent")).includes(core.I18N.t(LG, "banner_example")), gone0);
  await js("mountApp()"); // the app built again, as a change of the language does it
  await quiet(1500);
  check("0. and it does not come back: after a second and a half of quiet no window is open, though the app was built again meanwhile", (await openModals()).length === 0);
  const browser1 = await inBrowser();
  await h.reload();
  const again = await openModals();
  check("0. a page loaded again opens it again, once", again.length === 1 && again[0].title.includes(SITE), again);
  // Esc closes it, as the close button did: the example stays as it was, with its banner
  for(const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor("![...document.querySelectorAll('.modal')].some(m => m.opened)", 5000);
  await quiet();
  const banner0 = await js("document.querySelector('.banner-slot').textContent");
  check("0. Escape closes the window of a first visit and leaves the example open, as it was, with its banner", (await openModals()).length === 0 && await js("Store.state().source.kind") === "example" && banner0.includes(core.I18N.t(LG, "banner_example")), [await openModals(), banner0]);
  const browser2 = await inBrowser();
  see("0. what the page keeps in the browser", browser2);
  check("0. nothing is kept in the browser for it: the local and session storage, the cookies and the databases are the same with the window open, after it is closed and after a page loaded again",
    JSON.stringify(browser0) === JSON.stringify(browser1) && JSON.stringify(browser1) === JSON.stringify(browser2) && browser2.local.length === 0 && browser2.session.length === 0 && browser2.idb.length === 0 && browser2.cookie === "", [browser0, browser1, browser2]);
  // a page which remembers a project (the handle of its file, as the page keeps it, here one of the browser's private folder) opens it by itself
  // and no window; where the remembered file cannot be read the example is shown with the error, and no window either
  const seedText = fs.readFileSync(path.join(h.app, "data", "wallet.example.json"), "utf8");
  const keepProject = (text) => js(`(async () => { const root = await navigator.storage.getDirectory(); const fh = await root.getFileHandle("kept.json", { create: true });
    const w = await fh.createWritable(); await w.write(${JSON.stringify(text)}); await w.close(); await Remember.keepFile(fh); return !!(await Remember.file()); })()`);
  const startState = () => js(`({ source: Store.state().source, windows: [...document.querySelectorAll('.modal')].filter(m => m.opened).length,
    alerts: [...document.querySelectorAll('.alert')].filter(shown).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg')?.textContent) })`);
  check("0. a project is remembered: the page keeps the handle of a file", await keepProject(seedText) === true);
  await h.reload();
  await quiet(1500);
  const withProject = await startState();
  check("0. a page which remembers a project opens it by itself and opens no window, not after a second and a half of quiet either", withProject.source.kind === "local" && withProject.source.name === "kept.json" && withProject.windows === 0, withProject);
  await keepProject("{ not a wallet");
  await h.reload({ chooseLanguage: false }); // the language is not chosen, which would clear the message the start-up showed
  await quiet(1500);
  const withBroken = await startState();
  check("0. where the remembered file cannot be read the example is shown, the file named in a red message, and no window opens", withBroken.source.kind === "example" && withBroken.windows === 0
    && withBroken.alerts.some(a => a.startsWith("err | ") && a.includes("kept.json")), withBroken);
  await js("Remember.forgetFile()");
  await h.reload();
  await h.closeProjectWindow();
  check("0. nothing is remembered again: the page opens the window again, which is closed as before", await js("Store.state().source.kind") === "example" && (await js("Remember.file()")) === null);

  const page = await projectPage(h);
  const { T, tab, toasts, press, addPaper, view, next, back, step, stepIs, openProject, closeProject, inProject, tNew, EQ, CASH, EMERGENCY, LOAN, acc, cur } = page;
  // ---------------------------------------------------------------- 1. the window "Project"
  const WORDS = { en: ["Project", "Open a project", "New project", "Open the example"], pl: ["Projekt", "Otwórz projekt", "Nowy projekt", "Otwórz przykład"], pt: ["Projeto", "Abrir projeto", "Novo projeto", "Abrir o exemplo"] }[LG];
  const words = [await T("btn_file"), await T("btn_open_local"), await T("btn_new_project"), await T("btn_load_example")];
  see("1. the words of the window", words);
  check("1. the button of the top bar and the window are called Project, and the three ways in: open a project, new project, open the example (the owner's words in Polish)",
    JSON.stringify(words) === JSON.stringify(WORDS) && await T("file_title") === WORDS[0] && await js("!!button(t('btn_file'), document.querySelector('.topbar, header'))"), words);
  check("1. the window opens from the top bar", await openProject() === true);
  const win = await js(`(() => { const d = dlg(); const b = [...d.querySelectorAll('.modal-body button')]; const label = (x) => x.textContent.trim();
    const three = [t('btn_load_example'), t('btn_new_project'), t('btn_open_local')].map(l => b.find(x => label(x).endsWith(l)));
    const rest = [t('btn_save_as'), t('btn_download_copy')].map(l => b.find(x => label(x).endsWith(l)));
    const top = (x) => Math.round(x.getBoundingClientRect().top), left = (x) => Math.round(x.getBoundingClientRect().left);
    return { title: d.querySelector('.modal-title, .modal-head, header')?.textContent.trim() ?? '', all: b.map(label).length, three: three.map(x => !!x), sameLine: new Set(three.map(x => x && top(x))).size === 1,
      inOrder: three.every((x, i) => i === 0 || left(x) > left(three[i - 1])), sameParent: new Set(three.map(x => x?.parentElement)).size === 1,
      before: three.every(x => rest.every(r => r && x && (x.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING))),
      noteAfter: !!d.querySelector('.modal-body .note, .modal-body [level]') , text: d.querySelector('.modal-body').innerText }; })()`);
  see("1. the window", { ...win, text: win.text.replace(/\s+/g, " ").slice(0, 300) });
  check("1. at its top the three ways in stand side by side in the order of the window of a first visit (the example, a new project, a project of this device); under them the state of the save, Save as and the download of a copy",
    win.title.includes(WORDS[0]) && win.three.every(Boolean) && win.sameLine && win.inOrder && win.sameParent && win.before && win.all === 5
    && win.text.includes(await T("source_example")) && win.text.indexOf(await T("source_example")) > win.text.indexOf(WORDS[3]), win);
  const WELCOME = ["welcome_lead", "welcome_assets", "welcome_plan", "welcome_private", "welcome_online", "welcome_start"];
  const hasWelcome = await js(`(() => { const b = dlg().querySelector('.modal-body'); return !!b.querySelector('.welcome') || b.querySelectorAll('button.btn-primary').length > 0; })()`);
  const inLater = [];
  for(const key of WELCOME) if(win.text.includes(await T(key))) inLater.push(key);
  check("1. the window opened later is called Project, not by the name of the page, and has no welcome above the buttons and no suggested button: none of the six texts of a first visit is in it",
    win.title !== SITE && inLater.length === 0 && hasWelcome === false, [win.title, inLater, hasWelcome]);

  await closeProject();

  // ---------------------------------------------------------------- 16. the base currency, chosen once at the first step
  // The first step lists the currencies a wallet may count in. The one chosen there, the zloty here, is the wallet's from Next on: its headings and
  // amounts come in it through the other steps (an instrument in dollars is counted in zlotys), and once the wallet holds something the list is
  // inactive, says the currency is chosen, and a change forced into it is refused in red.
  await js(`window.baseSelect = () => [...document.querySelectorAll('.view select')].find(s => [...s.options].some(o => o.value === 'PLN')) || null;
    window.baseState = () => { const s = baseSelect(); return s ? { value: s.value, disabled: s.disabled, options: [...s.options].map(o => o.value).join() } : null; };
    window.freshIn = (cats, cur) => { const w = Start.fresh(lang(), cats, cur); w.settings.theme = Theme.choice(); return WalletFile.serialize(w); };
    true`);
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  const PLN = { currency: "PLN" }, zl = (x, dec = 0) => core.I18N.money(LG, x, dec, "PLN");
  const steps16 = []; // what each step shows, to be held against the sign of the euro
  const s25 = await js(`({ base: baseState(), text: ${view}.innerText, wallet: Store.get().settings.base_currency })`);
  steps16.push(s25.text);
  see("16. the first step with the list of currencies", s25.base);
  check("16. the first step of a project offers the base currencies, the euro, the dollar and the zloty and no other, the euro chosen and the list active, with the sentence on what it is and no note about a substitute rate",
    JSON.stringify(s25.base) === q({ value: "EUR", disabled: false, options: "EUR,USD,PLN" }) && s25.wallet === "EUR" && s25.text.includes(await T("new_base_help")) && !s25.text.includes(await T("new_base_note", PLN)) && !s25.text.includes(await T("new_base_chosen", { currency: "EUR" })), s25);
  await press(`setVal(baseSelect(), 'PLN')`, 600);
  const s26 = await js(`({ text: ${view}.innerText, base: baseState(), wallet: Store.get().settings.base_currency })`);
  check("16. the zloty chosen in the list says that its rate is a substitute until the rates are downloaded, and the wallet is not changed before Next: it still counts in euros, at the first step",
    s26.base.value === "PLN" && !s26.base.disabled && s26.text.includes(await T("new_base_note", PLN)) && s26.wallet === "EUR" && await stepIs(1, 4, await T("new_hello_title")), s26);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(LOAN)}, true)`);
  await next();
  const s27 = await js(`({ ask: question(), same: bare(WalletFile.serialize(Store.get())) === bare(freshIn(['equities'], 'PLN')), base: Store.get().settings.base_currency, fx: Store.get().settings.fx, opens: WalletFile.check(Store.get()).length, st: st().kind })`);
  see("16. after Next", s27);
  check("16. Next makes the project in zlotys with the shares kept, asking nothing: Start.fresh's wallet for the zloty, to the letter, with the substitute rate of the zloty (4.3 for a euro) and a file which opens",
    s27.ask === null && s27.same && s27.base === "PLN" && s27.fx.PLN === 4.3 && s27.opens === 0 && s27.st === "new" && await stepIs(2, 6, EQ), s27);
  steps16.push(await js(`${view}.innerText`));
  // an instrument in dollars is counted in zlotys: 4 of them at 25 dollars, over the rate of the dollar and times that of the zloty
  const added28 = await addPaper("Dollar Fund", { currency: "USD", quantity: "4", price: "25" });
  const said28 = added28;
  const fx28 = await js("Store.get().settings.fx");
  const worth28 = 4 * 25 / fx28.USD * fx28.PLN;
  const row28 = await js(`(() => { const p = panel('instruments_title'), r = p ? gridRow(p, 'Dollar Fund') : null; return { row: r ? r.innerText : null, heading: p ? p.querySelector('thead').innerText : null }; })()`);
  see("16. an instrument in dollars", [said28, row28]);
  check("16. an instrument in dollars is added, and the table says its worth in zlotys by the rates of the wallet (4 x 25 dollars) under a heading which names the zloty, in the sign of the zloty",
    said28.length === 1 && said28[0].startsWith("ok | ") && !!row28.row && row28.row.includes(zl(worth28, 2)) && row28.heading.toLowerCase().includes((await T("col_value_base", PLN)).toLowerCase()), [said28, row28, zl(worth28, 2)]);
  steps16.push(await js(`${view}.innerText`));
  await next();
  const s29 = await js(`({ text: ${view}.innerText, currency: ctrls(${acc}, t('col_role'))[1]?.value ?? null, offered: [...(ctrls(${acc}, t('col_role'))[1]?.options ?? [])].map(o => o.value) })`);
  steps16.push(s29.text);
  check("16. the step of the accounts has the zloty chosen as the currency of the form of a new account, the dollar and the euro offered beside it, and no budget (3 of 6)",
    await stepIs(3, 6, await T("new_accounts_title")) && s29.currency === "PLN" && ["EUR", "USD", "PLN"].every(c => s29.offered.includes(c)) && !s29.text.includes(await T("settings_budget_title")), s29);
  await js(`fill(${acc}, t('col_account'), ['Konto'])`); await js(`fill(${acc}, t('col_role'), [null, null])`); await js(`fill(${acc}, t('col_amount'), ['1500'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said30 = await toasts();
  const made30 = await js("(() => { const a = Store.get().cash.at(-1); return [a.name, a.role, a.currency, a.amount]; })()");
  check("16. an account typed with no other currency chosen is in zlotys", said30.length === 1 && said30[0].startsWith("ok | ") && JSON.stringify(made30) === q(["Konto", "other", "PLN", 1500]), [said30, made30]);
  await next();
  const s30e = await js(`({ text: ${view}.innerText, accounts: gridNames(panel('fund_accounts_title')) })`);
  steps16.push(s30e.text);
  check("16. the step of the emergency fund names the zloty in the headings of its target and its monthly expenses, and its table is empty (the account typed before is the cash accounts')",
    await stepIs(4, 6, await T("tab_emergency")) && [await T("set_emergency_target", PLN), await T("set_monthly_expenses", PLN)].every(x => s30e.text.includes(x)) && JSON.stringify(s30e.accounts) === "[]", s30e.text.slice(0, 300));
  await next();
  const s31 = await js(`({ text: ${view}.innerText })`);
  steps16.push(s31.text);
  check("16. the step of the loan names the zloty in the headings of the income and the amount of the loan", await stepIs(5, 6, await T("tab_mortgage")) && s31.text.includes(await T("field_loan_amount", PLN)) && s31.text.includes(await T("set_net_income", PLN)), s31.text.slice(0, 300));
  await next();
  const worth32 = 1500 + worth28;
  const s32 = await js(`({ text: ${view}.innerText, footer: document.querySelector('footer, .footer').textContent, metrics: [...${view}.querySelectorAll('.metrics .metric')].map(m => [m.innerText.split('\\n')[0].trim(), m.querySelector('.metric-value').textContent.trim()]) })`);
  const lWorth32 = await T("net_worth");
  steps16.push(s32.text, s32.footer);
  see("16. the last step", [zl(worth32), s32.footer.slice(0, 120)]);
  check("16. the last step says the net worth in zlotys, the account and the dollar fund counted by the rates of the wallet, and so does the footer",
    await stepIs(6, 6, await T("new_done_title")) && s32.metrics.some(([label, value]) => label === lWorth32 && value === zl(worth32)) && s32.footer.includes(zl(worth32)), [zl(worth32), s32.text.slice(0, 300), s32.footer.slice(0, 160)]);
  check("16. no step of the project in zlotys shows the sign of the euro", steps16.every(x => !x.includes("€")), steps16.filter(x => x.includes("€")).map(x => x.slice(0, 120)));
  // back to the first step: the wallet holds something, so the list is inactive and says the currency is chosen
  for(let k = 0; k < 5; k++) await back();
  const full16 = await wallet();
  const s33 = await js(`({ base: baseState(), text: ${view}.innerText })`);
  see("16. the first step again", s33.base);
  check("16. back at the first step the list is inactive with the zloty in it, and the page says the currency is chosen and the wallet already holds something, with no note about a substitute rate",
    await stepIs(1, 6, await T("new_hello_title")) && JSON.stringify(s33.base) === q({ value: "PLN", disabled: true, options: "EUR,USD,PLN" }) && s33.text.includes(await T("new_base_chosen", PLN))
    && !s33.text.includes(await T("new_base_help")) && !s33.text.includes(await T("new_base_note", PLN)), s33);
  await next();
  check("16. Next with the currency as it is asks nothing, changes nothing of the wallet and goes on to step 2", await js("question()") === null && await wallet() === full16 && await stepIs(2, 6, EQ), [await js("question()"), await step()]);
  await back();
  // a change forced into the inactive list (no person can make it): refused in red, with the page's words, the wallet and the step as they were
  await press(`setVal(baseSelect(), 'USD')`, 400);
  await next();
  const refused16 = await toasts();
  check("16. a change of the currency forced into the list is refused in red, as the wallet holds something, and nothing changes: the wallet, the step, the zloty in the list",
    refused16.length === 1 && refused16[0] === "err | " + await T("err_base_held") && await wallet() === full16 && await stepIs(1, 6, await T("new_hello_title")) && (await js("baseState()")).value === "PLN", [refused16, await step()]);
  await press(`setVal(baseSelect(), 'PLN')`, 400);
  await next();
  check("16. the list put back to the zloty, Next goes on as before", await wallet() === full16 && await stepIs(2, 6, EQ), await step());

  // ---------------------------------------------------------------- 22. the emergency fund alone and no category
  // Nothing else of the project has the exchange rates or the form of a new currency: the step has the form (the accounts step is not there)
  // and the tab has the panel of the rates after its own, as the cash tab has where no category is.
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`tick(${q(CASH)}, false)`);
  await next();
  const s80 = await js(`({ parts: Store.get().parts, cats: Object.keys(Store.get().categories), rail: rail(), order: order() })`);
  await tab(EMERGENCY);
  const tab80 = await js("order()");
  await tab(tNew);
  const [tStatus, tBudget, tFundAccounts, tAdd, tRates, tCurrency] = [await T("fund_status_title"), await T("fund_budget_title"), await T("fund_accounts_title"), await T("add_account_title"), await T("fx_title"), await T("add_currency_title")];
  check("22. a project which keeps the emergency fund alone and no category has its step, three in all, with the form of a new currency after the panels of the tab (no accounts step has it), and its tab, with the exchange rates after its own panels and no tab of the accounts in the rail",
    JSON.stringify(s80.parts) === q(["emergency"]) && s80.cats.length === 0 && s80.rail.includes(EMERGENCY) && !s80.rail.includes(CASH) && await stepIs(2, 3, EMERGENCY)
    && JSON.stringify(s80.order) === q([tStatus, tBudget, tFundAccounts, `${tAdd} (open)`, `${tCurrency} (open)`])
    && JSON.stringify(tab80) === q([tStatus, tBudget, tFundAccounts, `${tAdd} (folded)`, tRates, `${tCurrency} (folded)`]), [s80, tab80, await step()]);
  // two days of history: the chart of the net worth draws the line of the cash where only the fund is kept, as the sum of the accounts is the fund
  await js(`(() => { Store.get().history = [{ date: "2026-10-01", investments: 0, cash: 2000, house_equity: 0, mortgage: 0, net_worth: 2000 }, { date: "2026-11-01", investments: 0, cash: 2500, house_equity: 0, mortgage: 0, net_worth: 2500 }]; return true; })()`);
  await tab(await T("tab_dashboard"));
  const legend80 = await js("[...panel('chart_history').querySelectorAll('.chart-legend > *')].map(it => it.textContent.trim())");
  await tab(tNew);
  const [lWorth80, lInvested80, lCash80] = [await T("net_worth"), await T("investments"), await T("cash")];
  check("22. the history of the net worth of a project which keeps the emergency fund alone draws the line of the cash beside the net worth and the investments",
    legend80.length === 3 && [lWorth80, lInvested80, lCash80].every(l => legend80.some(x => x.startsWith(l))), legend80);

  await page.end();
};

// the window the page opens by itself at its start is what this part begins with: the harness leaves it open
module.exports.keepProjectWindow = true;
