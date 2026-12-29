// .checks/walks/project.cjs
//
// A project begun in the page: the window of a first visit which the page opens by itself at its start (once, and nothing kept for it: the name
// of the page, the welcome of a line to lead, four rows with their emoji and an encouragement, the three ways in with the example the suggested one and the focus on it, Escape), the window "Project" opened later, a new project led
// through its steps (the first one's four frames and its theme, what is kept, the broker's export, an instrument, a bond, an account,
// a currency, the emergency fund with its target and monthly expenses, the loan and the home with the income), back to the first step, a copy
// downloaded, saved as a file (the browser's file functions stood in) and written by itself after, the metals alone, the refusals, the parts
// of a project (the loan left out, the plus which brings in what is lacking, the settings which take a part out only while it holds nothing,
// the export which brings the accounts in, the emergency fund alone with its tab, its step and the movements on its accounts, an account
// which changes its role and goes to the other tab, the fund taken out and brought in again, no category and the fund alone).

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
// the repo's export maker (.tests/export.cjs), in the shape this walk is written in
const { zip, workbook: book, xtbSheets } = require("../../.tests/export.cjs");
const { BUY_PAGE } = require("../buy-page.cjs");
const exportOf = (spec) => xtbSheets({ day: spec.report,
  names: Object.fromEntries(spec.lots.map(l => [l.ticker, l.name])),
  lots: spec.lots.map(l => ({ id: l.id, ticker: l.ticker, volume: l.volume, openPrice: l.open, openDay: l.day, price: l.price, side: l.side })),
  closed: spec.closed.map(c => ({ name: c.name, ticker: c.ticker, volume: c.volume, openPrice: c.open, openDay: c.day, closePrice: c.close, closeDay: c.closed, id: c.id, comment: c.comment })),
  cash: spec.cash.map(c => ({ type: c.type, ticker: c.ticker, day: c.day, amount: c.amount, id: c.id })) });

module.exports = async function walk(h) {
  const { lang, core, js, send, sleep, shot, waitFor, quiet, check, see, state, net, errors, bare, wallet, TODAY } = h;
  // The window "Project" and its three ways in; a new project led through its steps as a person would: what is kept,
  // the broker's export dropped into the step of the shares, an instrument, a bond, an account and a currency typed
  // by hand, the budget; back to the first step (the same choice, another one refused, another one taken); a copy
  // downloaded; saved as a file (the browser's file functions stood in), after which the file is written by itself.
  // Then the two folded forms in the old tabs, and the import's refusal for the lack of a rate mended in the page.
  state.phase = "new24";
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

  // the files given to the page are made here, in a folder of the system's, and taken away at the end
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "fw-project-"));
  process.once("exit", () => { try { fs.rmSync(scratch, { recursive: true, force: true }); } catch(e) { /* left behind */ } });
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.lang = () => Texts.lang(Store.get());
    window.asks = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => a.querySelector('.alert-confirm'));
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.question = () => { const a = asks()[0]; return a ? a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent : null; };
    window.answer = (yes) => { const a = asks()[0]; if(!a) return false; a.querySelector(yes ? '.alert-confirm' : '.alert-close').click(); return true; };
    window.headOf = (d) => [...d.querySelectorAll(':scope > summary span')].filter(s => !s.classList.contains('icon')).map(s => s.textContent.trim()).join('');
    window.fold = (key) => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t(key)) || null;
    window.panel = (key) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t(key)) || null;
    window.order = () => [...document.querySelector('.view').querySelectorAll('.panel-title, details')].map(x => x.matches('details') ? headOf(x) + (x.open ? ' (open)' : ' (folded)') : x.textContent.trim());
    window.stepLine = () => { const s = document.querySelector('.view small[tone="meta"]'); return s ? [s.textContent.trim(), s.parentElement.querySelector('strong')?.textContent.trim() ?? null] : null; };
    window.ticks = () => [...document.querySelectorAll('.view label.checkbox')].map(l => [l.querySelector('.checkbox-label')?.textContent.trim(), l.querySelector('input').checked]);
    window.tick = (label, on) => { const l = [...document.querySelectorAll('.view label.checkbox')].find(l => l.querySelector('.checkbox-label')?.textContent.trim() === label); if(!l) return 'no box'; const i = l.querySelector('input'); if(i.checked !== on) i.click(); return i.checked; };
    window.rowIn = (within, label) => [...within.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === label) || null;
    window.ctrls = (within, label) => { const r = rowIn(within, label); return r ? [...r.querySelectorAll('input, select')] : []; };
    window.setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; };
    window.fill = (within, label, values) => { if(!within) return 'no such part'; const c = ctrls(within, label); if(c.length !== values.length) return c.length + ' controls under ' + label; values.forEach((v, i) => { if(v !== null) setVal(c[i], v); }); return c.map(x => x.value); };
    window.gridRow = (within, name) => [...within.querySelectorAll('.edit-grid tbody tr')].find(r => r.children[0].textContent.trim() === name || r.querySelector('input')?.value === name) || null;
    window.gridNames = (within) => within ? [...within.querySelectorAll('.edit-grid tbody tr')].map(r => r.children[0].querySelector('input')?.value ?? r.children[0].textContent.trim()) : null;
    window.imp = () => fold('import_title');
    window.zone = () => imp()?.querySelector('.file-drop') || null;
    window.tableOf = () => { const tb = imp()?.querySelector('.table table'); if(!tb) return null;
      return [...tb.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => { const s = c.querySelector('select'); return s ? { select: s.value, options: [...s.options].map(o => o.value) } : c.textContent.trim(); })); };
    window.num = (v) => I18N.number(lang(), v, 4);
    window.bytesOf = (b64) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    window.bare = (text) => { const w = JSON.parse(text); delete w.history; return JSON.stringify(w); };
    window.freshText = (cats, parts) => { const w = Start.fresh(lang(), cats, 'EUR', parts); w.settings.theme = Theme.choice(); return WalletFile.serialize(w); };
    window.leaving = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    window.st = () => { const s = Store.state(); return { kind: s.source.kind, name: s.source.name, status: s.status, unsaved: s.unsaved, inPlace: s.canSaveInPlace }; };
    window.said = () => ({ badge: document.querySelector('.status-badge')?.textContent ?? '', footer: document.querySelector('footer, .footer')?.textContent ?? '', banner: document.querySelector('.banner-slot')?.textContent ?? '' });
    // the browser's file functions, stood in: what is asked, downloaded and written is kept here
    window.disk = { file: null, writes: [], downloads: [], asked: [], mode: 'none', modified: 0 };
    (() => { const stampNow = () => ({ modified: disk.modified, size: (disk.file || '').length });
      LocalFile.download = (text, name) => { disk.downloads.push({ text, name }); };
      LocalFile.saveAs = async (text, name) => { disk.asked.push(name); if(disk.mode === 'none') return null; disk.file = text; disk.modified++;
        return disk.mode === 'handle' ? { name: 'mine.json', handle: { name: 'mine.json' }, stamp: stampNow() } : { name: name || 'copy.json', handle: null, stamp: null }; };
      LocalFile.permit = async () => true;
      LocalFile.stamp = async () => stampNow();
      LocalFile.write = async (h, text) => { disk.writes.push(text); disk.file = text; disk.modified++; return stampNow(); }; })();
    true`);
  await js(BUY_PAGE);
  // the table of a category as the steps have it: a cell of a row typed, the symbol of the quotes typed in the window of the row, and the table saved
  await js(`window.setCell = (name, key, v) => { const r = gridRow(panel('instruments_title'), name); const g = r.closest('.edit-grid');
      const i = [...g.querySelectorAll('thead th')].findIndex(x => x.textContent.trim() === t(key)); const inp = r.children[i].querySelector('input'); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); return inp.value; };
    window.saveTable = () => [...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('btn_save_instruments'))).click();
    window.typeSymbol = (name, text) => { gridRow(panel('instruments_title'), name).querySelector('.quote-cell').click(); const d = dlg();
      const i = d.querySelector('input[aria-label="' + t('quotes_symbol_field') + '"]'); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); button(t('btn_use'), d).click(); };
    true`);
  const T = async (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const N = async (v) => js(`num(${v})`);
  const tab = async (label) => { const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const toasts = async () => { await quiet(); const list = await js("shownToasts()"); await js("(() => { for(const a of [...document.querySelectorAll('.alert')]) if(!a.querySelector('.alert-confirm')) a.querySelector('.alert-close')?.click(); })()"); await quiet(); return list; };
  const press = async (code) => { const r = await js(code); await quiet(); return r; };
  /**
   * A paper put in by the form of a purchase in its mode "held for long", typed in by hand (no search is asked): the name, the currency, how many; then, where given, the
   * price and the symbol of the quotes typed in the table of the category (the symbol in the window of the row), and the table saved. Gives what the form said.
   */
  const addPaper = async (name, { currency = "EUR", quantity = "1", price = "", symbol = "" } = {}) => {
    await js(`(() => { if(buyState().mode !== t('buy_mode_held')) buyMode('buy_mode_held'); return true; })()`);
    await js(`buyManual(${q(name)}, ${q(currency)})`);
    await js(`buyFill(t('buy_how_many'), [${q(quantity)}])`);
    await press("buyBtn(t('btn_add')).click()");
    const said = await toasts();
    if(price !== "" || symbol) {
      if(price !== "") await js(`setCell(${q(name)}, 'col_price', ${q(price)})`);
      if(symbol) await js(`typeSymbol(${q(name)}, ${q(symbol)})`);
      await press("saveTable()"); await toasts();
    }
    return said;
  };
  /** A metal of the list put in by the same form (held for long): the metal chosen by its ticker, the unit if given, how many; the price, where given, typed in the table. */
  const addMetal = async (ticker, quantity, { unit = null, price = "" } = {}) => {
    await js(`(() => { if(buyState().mode !== t('buy_mode_held')) buyMode('buy_mode_held'); return true; })()`);
    await js(`buyFill(t('field_metal'), [${q(ticker)}${unit ? ", " + q(unit) : ""}])`);
    await js(`buyFill(t('buy_how_many'), [${q(quantity)}])`);
    await press("buyBtn(t('btn_add')).click()");
    const said = await toasts();
    if(price !== "") { await js(`setCell(gridNames(panel('instruments_title'))[0], 'col_price', ${q(price)})`); await press("saveTable()"); await toasts(); }
    return said;
  };
  const view = "document.querySelector('.view')";
  const next = () => press(`(() => { const b = button(t('btn_next'), ${view}); if(!b) return false; b.click(); return true; })()`, 750);
  const back = () => press(`(() => { const b = button(t('btn_back'), ${view}); if(!b) return false; b.click(); return true; })()`, 600);
  const step = () => js("stepLine()");
  const stepIs = async (n, total, title) => { const s = await step(); return !!s && s[0] === await T("new_step_of", { step: n, total }) && s[1] === title; };
  const put = (name, bytes) => { const f = path.join(scratch, name); fs.writeFileSync(f, bytes); return f; };
  const give = async (file) => {
    const m = await send("Runtime.evaluate", { expression: "zone().querySelector('input[type=file]')" });
    const r = await send("DOM.setFileInputFiles", { files: [file], objectId: m.result.result.objectId });
    if(r.error) throw new Error("the file could not be given to the field: " + JSON.stringify(r.error));
    await waitFor("!!tableOf() || shownToasts().length > 0", 12000);
    await waitFor("!zone() || !zone().classList.contains('file-drop-loading')", 12000);
    await quiet();
  };
  const openProject = async () => { await press("button(t('btn_file'), document.querySelector('.topbar, header')).click()", 650); return js("!!dlg()"); };
  const closeProject = () => press("(() => { const b = dlg() && (button(t('btn_close'), dlg()) || dlg().querySelector('button')); if(b) b.click(); })()", 400);
  const inProject = (key) => press(`(() => { const b = dlg() && button(t(${q(key)}), dlg()); if(!b) return false; b.click(); return true; })()`, 800);

  const GOOD = { report: "2026-11-28",
    lots: [{ id: 1001, ticker: "WEBN.DE", name: "Prime All Country World", volume: 3, open: 10.5, day: "2024-03-01", price: 12.34 },
      { id: 1002, ticker: "WEBN.DE", name: "Prime All Country World", volume: 2, open: 11, day: "2025-02-03", price: 12.34 },
      { id: 1003, ticker: "NKE.US", name: "Nike Inc", volume: 4, open: 70, day: "2025-06-30", price: 75.5 },
      { id: 1004, ticker: "NEW.DE", name: "New Fund", volume: 10, open: 20, day: "2025-11-11", price: 21 },
      { id: 1005, ticker: "LYQ2.DE", name: "Euro Bond Fund", volume: 5, open: 100, day: "2024-07-19", price: 101 }],
    closed: [{ id: 900, ticker: "GALP.PT", name: "Galp Energia", volume: 6, open: 15, day: "2024-01-15", close: 16.5, closed: "2025-02-03" }],
    cash: [{ type: "Deposit", day: "2024-01-15", amount: 1000, id: 5001 }, { type: "Stock purchase", ticker: "WEBN.DE", day: "2024-03-01", amount: -31.5, id: 5002 },
      { type: "Dividend", ticker: "NKE.US", day: "2025-11-11", amount: 3.21, id: 5003 }, { type: "Withholding tax", ticker: "NKE.US", day: "2025-11-11", amount: -0.48, id: 5004 }] };
  const goodBytes = book(exportOf(GOOD));
  const fGood = put("export.xlsx", goodBytes);
  const sharesOnly = { ...GOOD, lots: GOOD.lots.filter(l => l.ticker !== "LYQ2.DE") };
  const francBytes = book(exportOf({ ...sharesOnly, lots: [...sharesOnly.lots, { id: 1012, ticker: "NOVN.CH", name: "Novartis", volume: 2, open: 90, day: "2025-07-01", price: 95 }] }));
  const fFranc = put("franc.xlsx", francBytes);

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

  // ---------------------------------------------------------------- 2. a new project
  const exampleText = await wallet();
  check("2. the example asks nothing before it is left: it has no unsaved change", await js("!Store.unsaved() && !leaving()"));
  await js("Theme.set('dark')"); // a theme other than the default is chosen on the page before the project is begun: the new wallet keeps it
  await inProject("btn_new_project");
  const tNew = await T("tab_new_project");
  const s2 = await js(`({ theme: Store.get().settings.theme, dlg: !!dlg(), ask: question(), rail: rail(), heading: document.querySelector('.view-title').textContent, st: st(), same: WalletFile.serialize(Store.get()) === freshText([], Parts.usual), cats: Object.keys(Store.get().categories), lang: lang() })`);
  see("2. after New project", s2);
  check("2. New project asks nothing over the saved example, closes the window and opens a wallet which holds nothing, in the page's language and with no category: Start.fresh's, to the letter",
    !s2.dlg && s2.ask === null && s2.same && s2.cats.length === 0 && s2.lang === LG && await wallet() !== exampleText, s2);
  check("2. the wallet of a new project holds the theme of the page, the dark one chosen before it (not the default, system)", s2.theme === "dark", s2.theme);
  check("2. its source is new, without a name; it is unsaved from the start and saved nowhere by itself", JSON.stringify(s2.st) === q({ kind: "new", name: "", status: "dirty", unsaved: true, inPlace: false }), s2.st);
  check("2. the view New project is the first of the rail and the one open, at step 1 of 4 (hello, the accounts, the emergency fund, done: the loan is not kept at first)", s2.rail[0] === tNew && s2.heading === tNew && await stepIs(1, 4, await T("new_hello_title")), [s2.rail, s2.heading, await step()]);
  const where = await js("said()");
  await openProject();
  const noteNew = await js("dlg().querySelector('.modal-body').innerText");
  await closeProject();
  see("2. where the page says where the wallet is from", where);
  check("2. the top bar, the footer and the window say it is a new project, not saved yet, the top bar adding that there are unsaved changes; leaving the page asks",
    where.badge.includes(await T("source_new")) && where.badge.includes(await T("status_dirty")) && where.footer.includes(await T("source_new")) && noteNew.includes(await T("source_new")) && await js("leaving()") === true, [where, noteNew.slice(0, 200)]);
  check("2. over the steps no bar says the changes are only in this tab (the top bar says where the project is): the slot of the banners is empty at the first step, and the top bar has the Save button",
    where.banner === "" && !where.banner.includes(await T("banner_download_needed")) && await js("!!button(t('btn_save_now'), document.querySelector('.topbar, header')) && !button(t('btn_save_now'), document.querySelector('.topbar, header')).hidden"), where);

  // ---------------------------------------------------------------- 3. the first step
  const labels = await js("Categories.ids.map(c => Texts.categoryLabel(Store.get(), c))");
  const [EQ, ME, BO] = labels;
  const [CASH, EMERGENCY, LOAN] = await js("Parts.ids.map(id => t(Parts.nameKey(id)))");
  const s3 = await js(`({ text: ${view}.innerText, ticks: ticks(), select: [...${view}.querySelectorAll('select')].map(s => [s.value, [...s.options].map(o => o.value).sort().join()]), back: !!button(t('btn_back'), ${view}), next: !!button(t('btn_next'), ${view}), order: order() })`);
  see("3. the first step", { ticks: s3.ticks, select: s3.select, order: s3.order });
  check("3. it says what a project is, offers the language (the page's is chosen), the theme (the page's, the dark one) and the currency the wallet counts in (the euro is chosen: the list is section 16's), a switch for each category the app knows, by its name, none set, and one for each part, the accounts and the emergency fund set and the home and the loan not; Next and no Back",
    s3.text.includes(await T("new_about_text")) && s3.text.includes(await T("new_keep_help")) && JSON.stringify(s3.ticks) === q([...labels.map(l => [l, false]), [CASH, true], [EMERGENCY, true], [LOAN, false]])
    && s3.select.length === 3 && s3.select[0][0] === LG && s3.select[0][1] === "en,pl,pt" && s3.select[1][0] === "dark" && s3.select[1][1] === "dark,light,system"
    && s3.select[2][0] === "EUR" && s3.select[2][1] === "EUR,PLN,USD" && !s3.back && s3.next, s3);
  const frames = await js(`(() => { const ps = [...${view}.querySelectorAll('.panel')]; return { titles: ps.map(p => p.querySelector('.panel-title')?.textContent.trim()), nested: ps.filter(p => p.parentElement.closest('.panel')).length,
    parents: new Set(ps.map(p => p.parentElement)).size, about: ps[0]?.innerText ?? '', privacy: ps[2]?.innerText ?? '', all: ${view}.innerText }; })()`);
  see("3. the frames of the first step", frames.titles);
  check("3. the first step is four separate frames side by side, in this order: what a project is, the basics, the privacy of the data, what the project covers; none is inside another",
    JSON.stringify(frames.titles) === q([await T("new_about_title"), await T("new_basics_title"), await T("new_privacy_title"), await T("new_keep_title")]) && frames.nested === 0 && frames.parents === 1, frames);
  const privacyTexts = [await T("new_privacy_where"), await T("new_privacy_out"), await T("new_privacy_open")];
  check("3. the first frame names the two tabs to read on in by their own titles, and the frame of the privacy holds its three sentences, the file's not being encrypted among them",
    frames.about.includes(await T("new_about_more", { settings: await T("tab_settings"), privacy: await T("tab_privacy") })) && privacyTexts.every(x => frames.privacy.includes(x)), frames);
  check("3. the sentence nobody understood is gone, in every language: nothing of 'Here you say what you keep' stands in the step",
    ["Here you say what you keep", "Tutaj mówisz, co trzymasz", "Aqui diz o que tem"].every(old => !frames.all.includes(old)), frames.all.slice(0, 200));
  // the language chosen in the step: the page is built again in it, the step and what was ticked stay
  await js(`tick(${q(EQ)}, true)`);
  const other = { en: "pl", pl: "pt", pt: "en" }[LG];
  await press(`setVal(${view}.querySelector('select'), ${q(other)})`, 900); await toasts();
  const inOther = await js(`({ lang: lang(), step: stepLine(), ticks: ticks().map(x => x[1]), heading: document.querySelector('.view-title').textContent, rail0: rail()[0], st: st().kind })`);
  await press(`setVal(${view}.querySelector('select'), ${q(LG)})`, 900); await toasts();
  const backIn = await js(`({ lang: lang(), ticks: ticks().map(x => x[1]) })`);
  see("3. with another language chosen in the step", inOther);
  check("3. another language chosen in the step builds the page again in it, at the same step and with the switch which was set; chosen back, the same",
    inOther.lang === other && inOther.st === "new" && inOther.step[0] === core.I18N.t(other, "new_step_of", { step: 1, total: 4 }) && inOther.rail0 === core.I18N.t(other, "tab_new_project")
    && JSON.stringify(inOther.ticks) === "[true,false,false,true,true,false]" && backIn.lang === LG && JSON.stringify(backIn.ticks) === "[true,false,false,true,true,false]", [inOther, backIn]);

  // ---------------------------------------------------------------- 3b. the theme in the first step
  // The list of themes, the theme button of the top bar, the page's theme and the wallet's `settings.theme` always say the same: a choice in the
  // list shows at once and is kept in the wallet by the one function the button uses; the button changes the list too. No download is asked for.
  await js(`window.themeList = () => [...document.querySelectorAll('.view select')].find(s => [...s.options].some(o => o.value === 'system')) || null;
    window.themeButton = () => [...(document.querySelector('.topbar, header') || document).querySelectorAll('button')].find(b => [t('theme_light'), t('theme_dark')].includes(b.getAttribute('aria-label'))) || null;
    window.themeState = () => { const list = themeList(), btn = themeButton(); return { list: list ? list.value : null, options: list ? [...list.options].map(o => o.value).join() : null, attr: document.documentElement.dataset.theme ?? null,
      wallet: Store.get().settings.theme, dark: Theme.isDark(), button: btn ? btn.getAttribute('aria-label') : null, icon: btn?.querySelector('.icon')?.textContent.trim() ?? null }; };
    true`);
  // what the page says of a theme in each place: the list and the wallet name the choice, the page and the button what is showing and what a click brings
  const themeIs = async (choice, showing) => {
    const s = await js("themeState()");
    const click = await T(showing === "dark" ? "theme_light" : "theme_dark"); // the tooltip of the button names what a click brings
    return s.list === choice && s.wallet === choice && s.attr === (choice === "system" ? null : choice) && s.dark === (showing === "dark")
      && s.button === click && s.icon === (showing === "dark" ? "dark_mode" : "light_mode") ? true : s;
  };
  const unsaved3 = await js("st()");
  check("3. the list of themes shows the theme the page has, the dark one chosen before the project was begun, and the button of the top bar says the same: dark showing, light on a click",
    await themeIs("dark", "dark") === true && (await js("themeState()")).options === "system,light,dark", await js("themeState()"));
  await press("setVal(themeList(), 'light')", 400);
  check("3. light chosen in the list shows at once: the page, the wallet's setting, the icon and the tooltip of the button of the top bar are all light", await themeIs("light", "light") === true, await js("themeState()"));
  await press("setVal(themeList(), 'system')", 400);
  const systemShows = await js("Theme.isDark() ? 'dark' : 'light'");
  check("3. the system's theme chosen in the list takes the page's theme back (no theme of its own on the page), the wallet keeps 'system', and the button shows what the system shows", await themeIs("system", systemShows) === true, await js("themeState()"));
  await press("themeButton().click()", 400);
  const afterClick = systemShows === "dark" ? "light" : "dark";
  check("3. the button of the top bar changes the theme the other way and the list follows it, with the wallet's setting: a click on the system's light gives dark", await themeIs(afterClick, afterClick) === true, await js("themeState()"));
  await press("themeButton().click()", 400);
  const afterTwo = afterClick === "dark" ? "light" : "dark";
  check("3. a second click gives the other one again, the list again following", await themeIs(afterTwo, afterTwo) === true, await js("themeState()"));
  await press("setVal(themeList(), 'dark')", 400);
  check("3. dark chosen in the list again: all four say dark, and none of it asked for a download or opened a message: the project is as unsaved as before, its source new",
    await themeIs("dark", "dark") === true && JSON.stringify(await js("st()")) === JSON.stringify(unsaved3) && (await toasts()).length === 0, [await js("themeState()"), await js("st()"), unsaved3]);

  // ---------------------------------------------------------------- 4. what is kept: shares and bonds
  await js(`tick(${q(BO)}, true)`); await js(`tick(${q(LOAN)}, true)`);
  await next();
  const s4 = await js(`({ ask: question(), same: bare(WalletFile.serialize(Store.get())) === bare(freshText(['equities', 'bonds'])), cats: Object.keys(Store.get().categories), rail: rail(), st: st(), buckets: Object.keys(Store.get().buckets), targets: Object.values(Store.get().categories).map(c => c.target_pct) })`);
  see("4. after Next", s4);
  check("4. Next makes the project again with the two categories chosen (Start.fresh's wallet, to the letter: a bucket of each one's name, targets 88 and 12), asking nothing as it held nothing",
    s4.ask === null && s4.same && JSON.stringify(s4.cats) === q(["equities", "bonds"]) && JSON.stringify(s4.buckets) === q([EQ, BO]) && JSON.stringify(s4.targets) === "[88,12]" && s4.st.kind === "new" && s4.st.unsaved, s4);
  check("4. the page shows step 2 of 7, the shares', and each category has its tab", await stepIs(2, 7, EQ) && s4.rail[0] === tNew && s4.rail.includes(await T("tab_market")) && s4.rail.includes(BO) && !s4.rail.includes(ME), [await step(), s4.rail]);

  // ---------------------------------------------------------------- 5. the step of the shares
  const s5 = await js(`({ text: ${view}.innerText, order: order(), zone: !!zone(), stock: !!panel('stock_title') })`);
  see("5. the step of the shares", s5.order);
  check("5. it asks about an account at XTB, saying that all the export brings goes among the shares and ETFs, with the import panel open, then 'or enter by hand' with the form of a purchase open; no table of what is held while there is nothing",
    s5.text.includes(await T("new_xtb_question")) && s5.text.includes(await T("new_xtb_help")) && s5.text.includes(await T("new_by_hand")) && s5.text.indexOf(await T("new_xtb_question")) < s5.text.indexOf(await T("new_by_hand"))
    && JSON.stringify(s5.order) === q([`${await T("import_title")} (open)`, `${await T("import_steps_title")} (folded)`, await T("buy_title"), `${await T("buy_manual_title")} (folded)`, await T("instruments_title")]) && s5.zone && !s5.stock && JSON.stringify(await js("gridNames(panel('instruments_title'))")) === "[]", s5);
  // the steps of the download are in this step as in the market's tab: folded, above the field, seven steps in the order of the texts and two notes
  const dl_steps = await js(`(() => { const d = fold('import_steps_title'); if(!d) return null; const was = d.open; if(!was) d.querySelector('summary').click();
    const r = { was, inside: imp().contains(d), above: !!(d.compareDocumentPosition(zone()) & Node.DOCUMENT_POSITION_FOLLOWING), items: [...d.querySelectorAll('ol > li')].map(li => li.textContent.trim()), notes: [...d.querySelectorAll('small')].map(x => x.textContent.trim()) };
    d.querySelector('summary').click(); r.after = d.open; return r; })()`);
  check("5. the import panel of this step has the folded section 'How do I download the file from XTB?' above its field: seven steps in the order of the texts, then the two notes",
    !!dl_steps && dl_steps.was === false && dl_steps.after === false && dl_steps.inside && dl_steps.above
    && JSON.stringify(dl_steps.items) === q(await Promise.all([1, 2, 3, 4, 5, 6, 7].map(k => T("import_step_" + k)))) && JSON.stringify(dl_steps.notes) === q([await T("import_steps_new"), await T("import_steps_zip")]), dl_steps);
  await give(fGood);
  const preview = await js("tableOf()");
  const isNew = await T("import_new");
  const eq = { select: EQ, options: [EQ] };
  const rowsWanted = [
    ["WEBN.DE", "Prime All Country World", isNew, eq, await N(0), await N(5), `${await N(12.34)} EUR`],
    ["NKE.US", "Nike Inc", isNew, eq, await N(0), await N(4), `${await N(75.5)} USD`],
    ["NEW.DE", "New Fund", isNew, eq, await N(0), await N(10), `${await N(21)} EUR`],
    ["LYQ2.DE", "Euro Bond Fund", isNew, eq, await N(0), await N(5), `${await N(101)} EUR`],
    ["GALP.PT", "Galp Energia", isNew, eq, await N(0), await N(0), `${await N(16.5)} EUR`],
  ];
  see("5. the preview in the step", preview);
  check("5. an export given to the panel in the step is previewed: every instrument new and in the shares' bucket, the fund of bonds too (the bonds' bucket is not offered), before 0", JSON.stringify(preview) === JSON.stringify(rowsWanted) && (await toasts()).length === 0, [preview, rowsWanted]);
  check("5. a project which keeps the accounts has no note of a part in the preview: nothing is brought in but the instruments", !(await js(`imp().textContent.includes(t('import_part_added', { part: t('tab_cash') }))`)), await js("imp().textContent.slice(0, 200)"));
  const expected = await js(`(async () => { const copy = WalletFile.parse(WalletFile.serialize(Store.get()));
    const x = Xtb.read(await Xlsx.read(bytesOf(${q(goodBytes.toString("base64"))}))); Xtb.apply(copy, x); return WalletFile.serialize(copy); })()`);
  await press("button(t('btn_import'), imp()).click()", 700);
  const said5 = await toasts();
  const after5 = await wallet();
  check("5. the import is made and said in green (5 instruments, 4 cash operations); the wallet is what Xtb.apply leaves of a copy, the day's snapshot added",
    said5.length === 1 && said5[0] === "ok | " + await T("flash_import_done", { instruments: 5, operations: 4 }) && await js(`bare(${q(after5)}) === bare(${q(expected)})`), said5);
  const s5b = await js(`({ order: order(), stock: gridNames(panel('stock_title')), held: gridNames(panel('instruments_title')), st: st().kind, table: !!tableOf() })`);
  see("5. the step after the import", s5b);
  // the step lists what the category holds in the tab's own table, so what the import brought is seen
  check("5. the step is drawn again and stays the shares' (2 of 7): the panel open and empty, and under the form the instruments' table lists the four instruments the import brought which are held, the fund of bonds among them",
    await stepIs(2, 7, EQ) && s5b.st === "new" && !s5b.table && JSON.stringify(s5b.order) === q([`${await T("import_title")} (open)`, `${await T("import_steps_title")} (folded)`, await T("buy_title"), `${await T("buy_manual_title")} (folded)`, await T("instruments_title")])
    && s5b.stock === null && JSON.stringify([...(s5b.held || [])].sort()) === q(["Euro Bond Fund", "New Fund", "Nike Inc", "Prime All Country World"]), s5b);
  // an instrument by hand
  // an instrument by hand: the form of a purchase in its mode "held for long" (the steps begin so), the paper typed in the folded part
  const f5 = await js("buyState()"), tPrices0 = await T("btn_prices");
  check("5. the form of the shares in the step is the form of a purchase in its mode 'held for long' (that one chosen in the toggle), with no key and so no search: in its place the sentence which says a key is needed and the way to the price window, and the paper typed by hand folded; no ticker and no symbol to type",
    f5.mode === await T("buy_mode_held") && f5.labels.includes(await T("buy_what")) && f5.text.includes(await T("search_need_key")) && f5.buttons.some(b => b.endsWith(tPrices0)) && f5.found.length === 0
    && ![await T("col_ticker"), await T("col_price_symbol")].some(x => f5.text.includes(x)) && await js("buyP().querySelector('details')?.open === false"), f5);
  const said5c = await addPaper("Hand Fund", { quantity: "3", price: "10", symbol: "nke.us" });
  const hand = await js("(() => { const a = Store.get().assets.find(x => x.name === 'Hand Fund'); return a ? [a.category, a.bucket, a.currency, a.opening_quantity, a.price] : null; })()");
  see("5. an instrument typed by hand", [said5c, hand]);
  check("5. a paper typed into the form is added (said in green: how many of what are held) and the step stays; its price and its symbol are typed in the table of the shares afterwards",
    said5c.length === 1 && said5c[0].startsWith("ok | " + await T("flash_hold_done", { quantity: await js("Texts.count(Store.get(), 3)"), name: "Hand Fund" }))
    && said5c[0].includes(" 3 × Hand Fund")
    && JSON.stringify(hand) === q(["equities", EQ, "EUR", 3, 10]) && await stepIs(2, 7, EQ) && JSON.stringify(await js("gridNames(panel('stock_title'))")) === q(["Hand Fund"]), [said5c, hand]);
  check("5. the share typed by hand has no ticker, the symbol typed in the window of its quotes (NKE.US, in capitals) and the unit pcs; its cell of quotes names the paper", await js("(() => { const a = Store.get().assets.find(x => x.name === 'Hand Fund'); return !!a && a.ticker === '' && a.price_symbol === 'NKE.US' && a.unit === 'pcs'; })()")
    && !(await js("gridRow(panel('instruments_title'), 'Hand Fund').querySelector('.quote-cell').textContent")).includes(await T("quotes_none")));
  // its day and price, in the table of what is held
  const dayTyped = await js(`(() => { const r = gridRow(panel('stock_title'), 'Hand Fund'); if(!r) return 'no row'; const d = r.querySelector('input[type=date]'); const n = [...r.querySelectorAll('input[type=number]')]; setVal(d, '2025-03-03'); setVal(n[n.length - 1], '9.5'); return [d.value, n.length]; })()`);
  await press("button(t('btn_save'), panel('stock_title')).click()");
  const said5d = await toasts();
  const handDay = await js("(() => { const a = Store.get().assets.find(x => x.name === 'Hand Fund'); return [a.bought ?? null, a.paid ?? null]; })()");
  check("5. the day and the price of its purchase are saved from the table of what is held (the tab's own table)", said5d.length === 1 && said5d[0] === "ok | " + await T("flash_stock_saved") && JSON.stringify(handDay) === q(["2025-03-03", 9.5]) && await stepIs(2, 7, EQ), [dayTyped, said5d, handDay]);
  await js(`${view}.scrollIntoView({ block: 'start' })`); await quiet();
  await shot(`new23-shares-${LG}.png`);

  // ---------------------------------------------------------------- 6. the step of the bonds
  await next();
  const s6 = await js(`({ text: ${view}.innerText, order: order(), zone: !!zone(), bonds: gridNames(panel('bonds_title')), stock: !!panel('stock_title'), details: [...(panel('bond_details_title') || document.createElement('i')).querySelectorAll('row > strong')].map(x => x.textContent.trim()) })`);
  see("6. the step of the bonds", s6);
  // the step is put together of the bonds' own panels
  check("6. step 3 of 7 is the bonds': the form of a new bond open, the bonds' own table, with nothing in it and so no details of a bond (the fund the import brought is a share, held in the step before); no import, no form of an instrument, no opening stock",
    await stepIs(3, 7, BO) && s6.text.includes(await T("new_bonds_help")) && JSON.stringify(s6.order) === q([`${await T("add_bond_title")} (open)`, await T("bonds_title")]) && !s6.zone && !s6.stock
    && JSON.stringify(s6.bonds) === "[]" && JSON.stringify(s6.details) === "[]", s6);
  const bform = "fold('add_bond_title')";
  const KINDS6 = ["OTS", "ROR", "DOR", "TOS", "COI", "EDO", "ROS", "ROD"], GENERIC6 = ["government", "bill", "linked", "savings", "corporate", "municipal", "other"];
  const types6 = await js(`(() => { const sel = ${bform}.querySelector('select'); return { values: [...sel.options].map(o => o.value), texts: [...sel.options].map(o => o.textContent.trim()), rows: [...${bform}.querySelectorAll('row > strong')].map(x => x.textContent.trim()) }; })()`);
  const prefix6 = await T("bond_polish_option", { name: "" });
  check("6. the form of a new bond in the step lists the seven general types first and the eight Polish series below them, each marked as Polish; a general bond asks the name, the currency, the day, the units, the price and the maturity, with no amount",
    q(types6.values) === q([...GENERIC6, ...KINDS6]) && types6.texts.slice(7).every(x => x.startsWith(prefix6) && x.length > prefix6.length) && types6.texts.slice(0, 7).every(x => !x.startsWith(prefix6))
    && q(types6.rows) === q([await T("col_kind"), await T("col_name"), await T("col_currency"), await T("col_bought"), await T("col_units"), await T("field_unit_price"), await T("col_maturity")]), types6);
  await js(`setVal(${bform}.querySelector('select'), 'EDO')`);
  const rows6 = await js(`[...${bform}.querySelectorAll('row > strong')].map(x => x.textContent.trim())`);
  check("6. a Polish series chosen there asks the day and the units only", q(rows6) === q([await T("col_kind"), await T("col_bought"), await T("col_units")]), rows6);
  await js(`fill(${bform}, t('col_bought'), ['2024-01-12'])`); await js(`fill(${bform}, t('col_units'), ['10'])`);
  await press(`button(t('btn_add'), ${bform}).click()`);
  const said6 = await toasts();
  const bondRow = await js(`(() => { const r = gridRow(panel('bonds_title'), 'EDO0134'); return r ? [r.querySelector('select').value, ...[...r.querySelectorAll('input[type=date]')].map(i => i.value)] : null; })()`);
  see("6. a bond added by the form: its kind and days", [said6, bondRow]);
  check("6. a ten-year bond added by the form (EDO, 12 January 2024, 10 units) is named after its series, EDO0134, and stands in the bonds' table with its kind and its days; the form is open again and the step stays",
    said6.length === 1 && said6[0].startsWith("ok | " + await T("flash_bond_added", { name: "EDO0134" })) && JSON.stringify(bondRow) === q(["EDO", "2024-01-12", "2034-01-12"]) && await stepIs(3, 7, BO) && await js(`${bform}.open`), [said6, bondRow]);
  const details6 = await js(`(() => { const p = panel('bond_details_title'); if(!p) return null; const r = [...p.querySelectorAll('row')].find(x => x.querySelector(':scope > strong')?.textContent.trim() === 'EDO0134');
    const box = r && r.querySelector('label.checkbox'); return { names: [...p.querySelectorAll('row > strong')].map(x => x.textContent.trim()), on: box ? box.querySelector('input').checked : null, label: box ? box.querySelector('.checkbox-label').textContent.trim() : null }; })()`);
  check("6. with that bond in it the step has the panel of the bonds' details too, with one row for EDO0134 and its box \"Show details\" not ticked: the periods are there to be shown",
    details6 !== null && JSON.stringify(details6.names) === q(["EDO0134"]) && details6.on === false && details6.label === await T("btn_show_details") && await stepIs(3, 7, BO), details6);

  // ---------------------------------------------------------------- 7. accounts and a currency
  await next();
  const tAccounts = await T("new_accounts_title");
  const s7 = await js(`({ order: order(), accounts: gridNames(panel('cash_title')), budget: !!panel('settings_budget_title'), roles: [...ctrls(fold('add_account_title'), t('col_role'))[0].options].map(o => o.value), offered: Cash.roles(Store.get(), 'cash'), all: Cash.roles(Store.get()),
    table: (() => { const r = gridRow(panel('cash_title'), 'XTB'); const sel = [...r.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'other')); return [...sel.options].map(o => o.value); })() })`);
  see("7. the step of the accounts", s7);
  check("7. step 4 of 7: the table of the accounts (the broker's is there) with every role the project can give to choose from, the form of a new account open with the roles of the cash accounts' tab (the prepayment pot, the home fund and the plain one: not the emergency fund's), the form of a new currency open, and no budget: its numbers are in the steps of the emergency fund and the loan",
    await stepIs(4, 7, tAccounts) && JSON.stringify(s7.order) === q([await T("cash_title"), `${await T("add_account_title")} (open)`, `${await T("add_currency_title")} (open)`])
    && JSON.stringify(s7.accounts) === q(["XTB"]) && !s7.budget && JSON.stringify(s7.roles) === q(["prepay", "home", "other"]) && JSON.stringify(s7.offered) === q(s7.roles)
    && JSON.stringify(s7.table) === q(["emergency", "prepay", "home", "other"]) && JSON.stringify(s7.all) === q(s7.table), s7);
  const acc = "fold('add_account_title')";
  const before7 = await wallet();
  await js(`fill(${acc}, t('col_account'), [''])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said7a = await toasts();
  check("7. an account without a name is refused in yellow and the wallet stays", said7a.length === 1 && said7a[0] === "wrn | " + await T("warn_name_required") && await wallet() === before7, said7a);
  await js(`fill(${acc}, t('col_account'), ['  Konto '])`); await js(`fill(${acc}, t('col_role'), [null, 'PLN'])`); await js(`fill(${acc}, t('col_amount'), ['1500.129'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said7b = await toasts();
  const made7 = await js("(() => { const w = Store.get(), a = w.cash.at(-1); return { acc: [a.name, a.role, a.currency, a.amount], log: w.cash_log.filter(l => l.account_id === a.id).length, count: w.cash.length, names: gridNames(panel('cash_title')) }; })()");
  see("7. an account typed by hand", [said7b, made7]);
  check("7. an account typed into the form is opened: the last one, its name trimmed, its balance in cents, no movement logged; said in green; the form began at the plain role, and the account lies in the table of the cash accounts beside the broker's, with the one message that it was added; the step stays",
    said7b.length === 1 && said7b[0] === "ok | " + await T("flash_account_added", { name: "Konto" }) && JSON.stringify(made7.acc) === q(["Konto", "other", "PLN", 1500.13]) && made7.log === 0 && made7.count === 2
    && JSON.stringify(made7.names) === q(["XTB", "Konto"]) && await stepIs(4, 7, tAccounts), [said7b, made7]);
  const cur = "fold('add_currency_title')";
  const before7d = await wallet();
  const refusals = [];
  for(const [code, rate, text] of [["EUR", "1", await T("err_currency_held", { currency: "EUR" })], ["pln", "4", await T("err_currency_held", { currency: "PLN" })], ["C1", "1", await T("err_currency_code", { code: "C1" })], ["GBP", "0", await T("err_rate", { currency: "GBP" })]]) {
    await js(`fill(${cur}, t('field_currency_code'), [${q(code)}])`); await js(`fill(${cur}, t('field_currency_rate'), [${q(rate)}])`);
    await press(`button(t('btn_add'), ${cur}).click()`);
    const said = await toasts();
    refusals.push({ code, said, good: said.length === 1 && said[0] === "err | " + text && await wallet() === before7d });
  }
  see("7. currencies refused", refusals.map(r => r.said[0]));
  check("7. a currency the wallet has, a code which is none and a rate of 0 are refused in red with their own words, the wallet as it was", refusals.every(r => r.good), refusals);
  await js(`fill(${cur}, t('field_currency_code'), [' chf '])`); await js(`fill(${cur}, t('field_currency_rate'), ['0.94'])`);
  await press(`button(t('btn_add'), ${cur}).click()`);
  const said7e = await toasts();
  const s7e = await js(`({ fx: Store.get().settings.fx.CHF ?? null, offered: [...ctrls(${acc}, t('col_role'))[1].options].map(o => o.value) })`);
  check("7. a code typed in small letters with spaces is added in capitals with its rate (said in green), and the form of an account offers it at once",
    said7e.length === 1 && said7e[0] === "ok | " + await T("flash_currency_added", { currency: "CHF" }) && s7e.fx === 0.94 && s7e.offered.includes("CHF") && await stepIs(4, 7, tAccounts), [said7e, s7e]);

  // ---------------------------------------------------------------- 7a. the emergency fund
  // The step is the panels of the tab "Emergency fund" (`emergencyPanels`), not a copy: where the fund stands, the target and the monthly expenses
  // with a save of their own, the table of its accounts and the form of a new one (open in the step, folded in the tab).
  const tEmergency = await T("tab_emergency");
  const unfolded = (order) => order.map(x => x.replace(/ \((open|folded)\)$/, ""));
  const before7a = await wallet();
  await next();
  const s7a = await js(`({ text: ${view}.innerText, order: order(), accounts: gridNames(panel('fund_accounts_title')), cash: gridNames(panel('cash_title')),
    budget: panel('fund_budget_title') ? [...panel('fund_budget_title').querySelectorAll('row > strong')].map(x => x.textContent.trim()) : null,
    fields: panel('fund_budget_title')?.querySelectorAll('input').length, save: !!button(t('btn_save'), panel('fund_budget_title')),
    role: ctrls(fold('add_account_title'), t('col_role'))[0]?.value ?? null, back: !!button(t('btn_back'), ${view}), next: !!button(t('btn_next'), ${view}) })`);
  await tab(tEmergency);
  const tab7a = await js("order()");
  await tab(tNew);
  see("7a. the step of the emergency fund", { order: s7a.order, tab: tab7a });
  check("7a. step 5 of 7 is the emergency fund's, titled as the tab, with its help, Back and Next, and the wallet is as it was",
    await stepIs(5, 7, tEmergency) && s7a.text.includes(await T("new_fund_help")) && s7a.back && s7a.next && await wallet() === before7a, [await step(), s7a.text.slice(0, 200)]);
  check("7a. it shows the panels of the tab and no others: where the fund stands, the budget of two fields, the table of its accounts and the form of a new one, open in the step and folded in the tab",
    JSON.stringify(s7a.order) === q([await T("fund_status_title"), await T("fund_budget_title"), await T("fund_accounts_title"), `${await T("add_account_title")} (open)`])
    && JSON.stringify(unfolded(s7a.order)) === JSON.stringify(unfolded(tab7a)) && tab7a.at(-1) === `${await T("add_account_title")} (folded)`, [s7a.order, tab7a]);
  check("7a. the table of the fund is empty (the accounts typed in the step before are the cash accounts', and lie in their table); the form of a new account has no list of roles, the fund's account has the one; the budget has the target and the monthly expenses and a save of its own, no more",
    JSON.stringify(s7a.accounts) === "[]" && s7a.cash === null && s7a.role === null
    && JSON.stringify(s7a.budget) === q([await T("set_emergency_target"), await T("set_monthly_expenses")]) && s7a.fields === 2 && s7a.save, s7a);
  const bud = "panel('fund_budget_title')";
  const kept = await js("(() => { const s = Store.get().settings; return [s.net_income, s.prepay_share_pct, s.min_prepayment, s.alt_safe_yield_pct, s.drift_alert_pp, s.stale_days]; })()");
  await js(`fill(${bud}, t('set_emergency_target'), ['6000'])`); await js(`fill(${bud}, t('set_monthly_expenses'), ['1500'])`);
  await press(`button(t('btn_save'), ${bud}).click()`);
  const said7c = await toasts();
  const budget = await js("(() => { const s = Store.get().settings; return { two: [s.emergency_target, s.monthly_expenses], rest: [s.net_income, s.prepay_share_pct, s.min_prepayment, s.alt_safe_yield_pct, s.drift_alert_pp, s.stale_days], fund: Valuation.emergencyFund(Store.get()).target }; })()");
  const status7 = await js("(() => { const f = Valuation.emergencyFund(Store.get()); const m = (x) => I18N.money(lang(), x, 0, Rates.base(Store.get())); return { text: panel('fund_status_title').innerText, missing: m(f.missing), pct: Texts.num(Store.get(), f.pct, 0) + ' %', sums: Math.abs(f.have + f.missing - 6000) < 0.005 }; })()");
  check("7a. the two numbers are saved by the panel's own button, the other settings (the income too) as they were, the step stays, and the panel of where the fund stands counts to the target at once (what is missing is the target less what the accounts hold, and the share is shown)",
    said7c.length === 1 && said7c[0] === "ok | " + await T("flash_settings_saved") && JSON.stringify(budget.two) === "[6000,1500]" && JSON.stringify(budget.rest) === JSON.stringify(kept) && budget.fund === 6000
    && status7.sums && status7.text.includes(status7.missing) && status7.text.includes(status7.pct) && await stepIs(5, 7, tEmergency), [said7c, budget, status7]);
  await js(`fill(${acc}, t('col_account'), [' Poduszka '])`); await js(`fill(${acc}, t('col_amount'), ['2500'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said7f = await toasts();
  const s7f = await js(`({ last: (() => { const a = Store.get().cash.at(-1); return [a.name, a.role, a.currency, a.amount]; })(), fund: gridNames(panel('fund_accounts_title')), have: Valuation.emergencyFund(Store.get()).have, status: panel('fund_status_title').innerText })`);
  check("7a. an account typed into the form of the fund is the fund's: it has the role of the emergency fund with no role chosen, lies in the table of the fund (not in the cash accounts'), is said in green with the one message that it was added, and the panel of where the fund stands counts it; the step stays",
    said7f.length === 1 && said7f[0] === "ok | " + await T("flash_account_added", { name: "Poduszka" }) && JSON.stringify(s7f.last) === q(["Poduszka", "emergency", "EUR", 2500]) && JSON.stringify(s7f.fund) === q(["Poduszka"])
    && s7f.have === 2500 && s7f.status.includes(await js("I18N.money(lang(), 2500, 0, Rates.base(Store.get()))")) && await stepIs(5, 7, tEmergency), [said7f, s7f]);

  // ---------------------------------------------------------------- 7b. the loan and the home
  // The step is the panels of the tab "Mortgage & home" (`loanPanels`), not a copy: its panels and folded forms are those the tab
  // shows, before a loan is entered and after, and the step can be passed with nothing entered.
  const tLoan = await T("tab_mortgage");
  const loanOrder = () => js(`order()`);
  const tabOrder = async () => { await tab(tLoan); const o = await loanOrder(); await tab(tNew); return o; };
  const before7b = await wallet();
  await next();
  const s7b = await js(`({ text: ${view}.innerText, order: order(), back: !!button(t('btn_back'), ${view}), next: !!button(t('btn_next'), ${view}) })`);
  const stepOrder = s7b.order;
  const tabs7b = await tabOrder();
  see("7b. the step of the loan", { order: stepOrder, tab: tabs7b });
  check("7b. step 6 of 7 is the loan's, titled as the tab (Mortgage & home), with its help, Back and Next",
    await stepIs(6, 7, tLoan) && s7b.text.includes(await T("new_loan_help")) && s7b.back && s7b.next, [await step(), s7b.text.slice(0, 200)]);
  check("7b. it shows the income panel and then the panels of the tab and no others: with no loan entered the same panels and folded forms in the same order as the tab itself shows",
    stepOrder.length > 1 && stepOrder[0] === await T("new_income_title") && JSON.stringify(stepOrder.slice(1)) === JSON.stringify(tabs7b) && stepOrder.includes(`${await T("mortgage_params_title")} (open)`), [stepOrder, tabs7b]);
  check("7b. the tab of the loan opened beside the steps leaves the step where it was (the loan's)", await stepIs(6, 7, tLoan));
  await next();
  check("7b. the step is passed with nothing entered: Next goes to the last step and the wallet is as it was", await stepIs(7, 7, await T("new_done_title")) && await wallet() === before7b, await step());
  await back();
  // the income, in a panel of its own above those of the tab: saved by its own button, the other settings (the emergency fund's among them) as they were
  const inc = "panel('new_income_title')";
  const keptInc = await js("(() => { const s = Store.get().settings; return [s.emergency_target, s.monthly_expenses, s.prepay_share_pct, s.min_prepayment, s.alt_safe_yield_pct, s.drift_alert_pp, s.stale_days]; })()");
  const incFields = await js(`[...${inc}.querySelectorAll('row > strong')].map(x => x.textContent.trim())`);
  await js(`fill(${inc}, t('set_net_income'), ['2500'])`);
  await press(`button(t('btn_save'), ${inc}).click()`);
  const said7i = await toasts();
  const income7 = await js("(() => { const s = Store.get().settings; return { income: s.net_income, rest: [s.emergency_target, s.monthly_expenses, s.prepay_share_pct, s.min_prepayment, s.alt_safe_yield_pct, s.drift_alert_pp, s.stale_days] }; })()");
  check("7b. the income is the one number of the step besides the loan's panels, saved by its own button: the other settings, the emergency fund's among them, as they were, and the step stays",
    JSON.stringify(incFields) === q([await T("set_net_income")]) && said7i.length === 1 && said7i[0] === "ok | " + await T("flash_settings_saved") && income7.income === 2500
    && JSON.stringify(income7.rest) === JSON.stringify(keptInc) && await stepIs(6, 7, tLoan), [incFields, said7i, income7]);
  const params = "fold('mortgage_params_title')";
  const typed7b = [await js(`fill(${params}, t('field_loan_amount'), ['100000'])`), await js(`fill(${params}, t('field_rate'), ['3.5'])`), await js(`fill(${params}, t('field_term'), ['240'])`)];
  await press(`button(t('btn_save_params'), ${params}).click()`);
  const said7b2 = await toasts();
  const loan = await js("(() => { const m = Store.get().mortgage; return [m.amount, m.rate_pct, m.term_months, WalletFile.check(Store.get()).length]; })()");
  see("7b. a loan typed in the step", [typed7b, said7b2, loan]);
  check("7b. a loan typed into the step is saved (said in green): the amount, the rate and the term are in the wallet, which opens, and the step stays",
    said7b2.length === 1 && said7b2[0] === "ok | " + await T("flash_params_saved") && JSON.stringify(loan) === "[100000,3.5,240,0]" && await stepIs(6, 7, tLoan), [typed7b, said7b2, loan]);
  // the fixed period and the rate after it are typed into the step as into the tab: saved, and the line under the fields says the periods and the day the second begins
  const typed7p = [await js(`fill(${params}, t('field_fixed_months'), ['120'])`), await js(`fill(${params}, t('field_variable_rate'), ['4.5'])`)];
  const line7p = await js(`[...${params}.querySelectorAll('small')].map(x => x.textContent.trim())`);
  await press(`button(t('btn_save_params'), ${params}).click()`);
  const said7p = await toasts();
  const loan7p = await js("(() => { const m = Store.get().mortgage; return [m.fixed_months, m.variable_rate_pct, m.variable_fee_pct, m.term_months, WalletFile.check(Store.get()).length]; })()");
  // the first payment is the first day of the month two months on, and the second period begins 120 payments later (counted here, with no Dates)
  const now7p = new Date(Date.UTC(+TODAY.slice(0, 4), +TODAY.slice(5, 7) - 1 + 2 + 120, 1));
  const from7p = now7p.toISOString().slice(0, 10);
  const want7p = await T("loan_periods", { fy: 10, fm: 0, vy: 10, vm: 0, date: await js(`Dates.dayMonthYear(${q(from7p)})`) });
  check("7b. the fixed period (120) and the rate after it (4.5) typed into the step are saved as in the tab, said in green, and the line under the fields says 10 years fixed and 10 variable from the day of the 121st payment",
    said7p.length === 1 && said7p[0] === "ok | " + await T("flash_params_saved") && JSON.stringify(loan7p) === "[120,4.5,null,240,0]" && line7p.includes(want7p) && await stepIs(6, 7, tLoan), [typed7p, said7p, loan7p, line7p, want7p]);
  const stepAfter = await loanOrder();
  const tabAfter = await tabOrder();
  check("7b. with a loan entered the step shows the panels of the tab again, and there are more of them (payments, prepayment, events, charts, simulator): the same list in the same order as the tab's",
    stepAfter.length > stepOrder.length && JSON.stringify(stepAfter.slice(1)) === JSON.stringify(tabAfter) && await stepIs(6, 7, tLoan), [stepAfter, tabAfter]);

  // ---------------------------------------------------------------- 8. done
  await next();
  /** The last step as it shows: the three numbers (label, value), the panels in order, the table, the buttons of the Prices panel and of the one panel which keeps the project. */
  const lastStep = () => js(`(() => { const v = ${view}; const tb = v.querySelector('.table table'); const p = panel('new_prices_title'), k = panel('new_save_title');
    return { text: v.innerText, rows: tb ? [...tb.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent.trim())) : null,
      metrics: [...v.querySelectorAll('.metrics .metric')].map(m => [m.innerText.split('\\n')[0].trim(), m.querySelector('.metric-value').textContent.trim()]),
      panels: [...v.querySelectorAll('.panel-title')].map(x => x.textContent.trim()), prices: p ? { text: p.innerText, buttons: [...p.querySelectorAll('button')].map(b => b.textContent.trim()), sentences: [...p.querySelectorAll('stack > span, stack > small')].map(s => s.textContent.trim()) } : null,
      notes: v.querySelectorAll('.note, [level]').length,
      keep: k ? { text: k.innerText, sentences: [...k.querySelectorAll('stack > span, stack > small')].map(s => s.textContent.trim()), buttons: [...k.querySelectorAll('button')].map(b => b.textContent.trim()), primary: [...k.querySelectorAll('button')].map(b => b.classList.contains('btn-primary')) } : null,
      worth: I18N.money(lang(), Valuation.summary(Store.get()).net_worth), footer: document.querySelector('footer, .footer').textContent, banner: document.querySelector('.banner-slot').textContent,
      saves: [...v.querySelectorAll('button')].filter(b => [t('btn_save_as_file'), t('btn_download_copy')].some(x => b.textContent.trim().endsWith(x))).length,
      next: !!button(t('btn_next'), v), back: !!button(t('btn_back'), v) }; })()`);
  const s8 = await lastStep();
  const symbols8 = await js("Valuation.positions(Store.get()).filter(p => p.quantity > 0).map(p => [p.name, p.price, p.price_symbol])");
  see("8. the last step", { rows: s8.rows, worth: s8.worth, metrics: s8.metrics, panels: s8.panels, prices: s8.prices, symbols: symbols8 });
  const tInstruments = await T("new_done_instruments");
  check("8. step 7 of 7 says what the project holds in a row of three numbers above the table: the 7 instruments (6 shares, the five of the export with the one sold and the fund of bonds, and the one typed, and the 1 bond), the 3 accounts, and the net worth the footer shows",
    await stepIs(7, 7, await T("new_done_title")) && JSON.stringify(s8.metrics) === q([[tInstruments, "7"], [await T("new_accounts_title"), "3"], [await T("net_worth"), s8.worth]]) && s8.footer.includes(s8.worth), s8);
  check("8. under the numbers the table of the categories lists the instruments of each category by my count (6 shares, 1 bond)", JSON.stringify(s8.rows) === q([[EQ, "6"], [BO, "1"]]), s8);
  check("8. the panels come in this order: what the project holds, the prices, the one which keeps the project",
    JSON.stringify(s8.panels) === q([await T("new_done_title"), await T("new_prices_title"), await T("new_save_title")]), s8.panels);
  check("8. the one place which keeps the project has the buttons Save as a file (the main one) and Download a copy and the short text of where the project lies, and nowhere else in the step is a button to save or download; there are Back and no Next",
    s8.saves === 2 && s8.keep.buttons.length === 2 && s8.keep.buttons[0].endsWith(await T("btn_save_as_file")) && s8.keep.buttons[1].endsWith(await T("btn_download_copy")) && s8.keep.primary[0] && !s8.keep.primary[1]
    && JSON.stringify(s8.keep.sentences) === q([await T("new_save_help")]) && s8.back && !s8.next && !s8.text.includes(await T("tab_mortgage")), s8);
  check("8. the step says what the prices lack in a panel of its own, with one way to the price window; it is not a sentence under the net worth", s8.prices !== null && s8.prices.buttons.length === 1 && s8.prices.buttons[0].endsWith(await T("btn_prices")), s8.prices);
  check("8. every instrument held has a price (the export brought them, the one typed has its own), so the panel says nothing of a price missing, and says that prices can be downloaded for 3 of them: the three which have a symbol (Prime All Country World, Nike and the Hand Fund typed with the symbol NKE.US)",
    symbols8.length === 6 && symbols8.every(([, price]) => price > 0) && symbols8.filter(([, , symbol]) => symbol !== "").length === 3 && JSON.stringify(s8.prices.sentences) === q([await T("new_prices_ask", { count: 3 })]), [symbols8, s8.prices.sentences]);
  check("8. no bar over the last step says the changes are only in this tab, and no bar of information stands in it (the sentence which sent the reader to a tab for the prices is gone)", s8.banner === "" && !s8.text.includes(await T("banner_download_needed")) && s8.notes === 0, [s8.banner, s8.notes]);
  await shot(`new23-done-${LG}.png`);

  // ---------------------------------------------------------------- 9. back to the first step
  for(let k = 0; k < 6; k++) await back();
  const full = await wallet();
  const s9 = await js("({ ticks: ticks(), step: stepLine() })");
  check("9. Back six times is the first step again, with the switches of the project set: its two categories and its three parts", await stepIs(1, 7, await T("new_hello_title")) && JSON.stringify(s9.ticks) === q([[EQ, true], [ME, false], [BO, true], [CASH, true], [EMERGENCY, true], [LOAN, true]]), s9);
  const s9c = await js(`({ selects: [...${view}.querySelectorAll('select')].map(s => [s.value, s.disabled]) })`);
  check("9. at the first step again the other choices are as they were left too: the page's language, the dark theme (the list, the page, the wallet's setting and the button of the top bar say it) and the euro, its list inactive as the project holds something",
    s9c.selects.length === 3 && s9c.selects[0][0] === LG && s9c.selects[1][0] === "dark" && s9c.selects[2][0] === "EUR" && s9c.selects[2][1] === true && await themeIs("dark", "dark") === true, s9c);
  await next();
  check("9. Next with the same choice asks nothing, changes nothing of the wallet and goes on to step 2", await js("question()") === null && await wallet() === full && await stepIs(2, 7, EQ), [await js("question()"), await step()]);
  await back();
  // another choice changes the set of categories in place, asks nothing and loses nothing
  const restOf = (text) => { const w = JSON.parse(text); delete w.categories; delete w.buckets; delete w.history; return JSON.stringify(w); };
  await js(`tick(${q(ME)}, true)`);
  await next();
  const s9b = await js(`({ ask: question(), cats: Object.keys(Store.get().categories), targets: Object.values(Store.get().categories).map(c => c.target_pct), buckets: Object.keys(Store.get().buckets), rail: rail(), st: st().kind })`);
  see("9. with another choice, over a project which holds something", { ...s9b, step: await step() });
  check("9. Next with the metals ticked too asks nothing and brings the metals into the project as it is: three categories in the app's order with the known targets brought to 100 (75, 15, 10), a bucket of the metals' name, a tab for them, and everything entered so far as it was",
    s9b.ask === null && JSON.stringify(s9b.cats) === q(["equities", "metals", "bonds"]) && JSON.stringify(s9b.targets) === "[75,15,10]" && s9b.buckets.includes(ME) && s9b.rail.includes(ME) && s9b.st === "new"
    && restOf(await wallet()) === restOf(full) && await stepIs(2, 8, EQ), [s9b, await step()]);
  await back();
  await js(`tick(${q(EQ)}, false)`);
  const before9c = await wallet();
  await next();
  const refused9 = await toasts();
  see("9. the shares unticked", refused9);
  check("9. Next with the shares unticked is refused in red, as the shares hold instruments, in words which name them; the wallet stays, and so does the step",
    refused9.length === 1 && refused9[0].startsWith("err | ") && refused9[0].includes(EQ) && await wallet() === before9c && await stepIs(1, 8, await T("new_hello_title")), [refused9, await step()]);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(LOAN)}, false)`);
  const before9e = await wallet();
  await next();
  const refused9e = await toasts();
  check("9. Next with the loan unticked is refused in red, as the loan holds what was entered for it, in words which name the part and what it holds; the wallet stays, and so does the step",
    refused9e.length === 1 && refused9e[0].startsWith("err | ") && refused9e[0].includes(LOAN) && refused9e[0].includes(await T("part_found_loan")) && await wallet() === before9e && await stepIs(1, 8, await T("new_hello_title")), [refused9e, await step()]);
  await js(`tick(${q(LOAN)}, true)`); await js(`tick(${q(CASH)}, false)`);
  await next();
  const refused9f = await toasts();
  check("9. and with the accounts unticked, as they hold the accounts entered; the wallet stays",
    refused9f.length === 1 && refused9f[0].startsWith("err | ") && refused9f[0].includes(CASH) && refused9f[0].includes(await T("part_found_accounts", { count: await js("Store.get().cash.filter(c => Parts.inPart(c, 'cash')).length") })) && await wallet() === before9e && await stepIs(1, 8, await T("new_hello_title")), [refused9f, await step()]);
  await js(`tick(${q(CASH)}, true)`);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(ME)}, false)`);
  await next();
  const s9d = await js(`({ cats: Object.keys(Store.get().categories), targets: Object.values(Store.get().categories).map(c => c.target_pct), rail: rail() })`);
  check("9. the metals unticked again (they hold nothing) go out in place: the two categories with 88 and 12 as before, their tab gone, the rest of the wallet as it was",
    JSON.stringify(s9d.cats) === q(["equities", "bonds"]) && JSON.stringify(s9d.targets) === "[88,12]" && !s9d.rail.includes(ME) && restOf(await wallet()) === restOf(full) && await stepIs(2, 7, EQ), [s9d, await step()]);
  await back();

  // ---------------------------------------------------------------- 10. a copy downloaded
  for(let k = 0; k < 6; k++) await next();
  check("10. Next six times is the last step again, the wallet untouched", await stepIs(7, 7, await T("new_done_title")) && restOf(await wallet()) === restOf(full), await step());
  await press(`button(t('btn_download_copy'), ${view}).click()`);
  const said10 = await toasts();
  const s10 = await js("({ downloads: disk.downloads.length, same: disk.downloads[0]?.text === WalletFile.serialize(Store.get()), st: st(), rail0: rail()[0], leaving: leaving(), step: stepLine() })");
  see("10. after Download", [said10, s10]);
  check("10. Download hands the wallet over and it counts as saved, so leaving asks no more; it stays a new project at its last step",
    said10.length === 1 && said10[0] === "ok | " + await T("flash_downloaded") && s10.downloads === 1 && s10.same && JSON.stringify(s10.st) === q({ kind: "new", name: "", status: "saved", unsaved: false, inPlace: false }) && s10.rail0 === tNew && s10.leaving === false
    && await stepIs(7, 7, await T("new_done_title")), s10);
  await back(); await back(); await back();
  await js(`fill(${acc}, t('col_account'), ['Druga'])`); await js(`fill(${acc}, t('col_amount'), ['5'])`);
  await press(`button(t('btn_add'), ${acc}).click()`); await toasts();
  check("10. a change after it is unsaved again, and nothing is written by itself", JSON.stringify(await js("st()")) === q({ kind: "new", name: "", status: "dirty", unsaved: true, inPlace: false }) && await js("leaving() && disk.writes.length === 0"), await js("st()"));
  await next(); await next(); await next();

  // ---------------------------------------------------------------- 11. saved as a file
  await press(`button(t('btn_save_as_file'), ${view}).click()`);
  const said11 = await toasts();
  check("11. Save as a file given up (no file chosen) says nothing and leaves the project new and unsaved, at its last step",
    said11.length === 0 && await js("disk.asked.length") === 1 && JSON.stringify(await js("st()")) === q({ kind: "new", name: "", status: "dirty", unsaved: true, inPlace: false }) && await stepIs(7, 7, await T("new_done_title")), [said11, await js("st()")]);
  await js("disk.mode = 'handle'");
  await press(`button(t('btn_save_as_file'), ${view}).click()`, 900);
  const said12 = await toasts();
  const s12 = await js("({ st: st(), file: disk.file === WalletFile.serialize(Store.get()), rail: rail(), heading: document.querySelector('.view-title').textContent, said: said(), leaving: leaving() })");
  see("11. after Save as a file", [said12, s12.st, s12.rail, s12.heading]);
  check("11. Save as a file with a file chosen: said in green, the file holds the wallet, and the project is a file of this device, saved",
    said12.length === 1 && said12[0] === "ok | " + await T("flash_saved") && s12.file && JSON.stringify(s12.st) === q({ kind: "local", name: "mine.json", status: "saved", unsaved: false, inPlace: true }) && !s12.leaving, [said12, s12]);
  check("11. the view New project is gone from the rail and the page shows the dashboard; the top bar names the file",
    !s12.rail.includes(tNew) && s12.rail[0] === await T("tab_dashboard") && s12.heading === await T("tab_dashboard") && s12.said.badge.includes(await T("source_local", { name: "mine.json" })) && !s12.said.banner.trim(), s12);
  // from now on a change is written by itself: an account added in the cash tab, by the folded form there
  await tab(await T("tab_cash"));
  const cashTab = await js("order()");
  see("11. the cash tab", cashTab);
  check("11. the cash tab has the table of the accounts and under it the form of a new one, folded (and no rates: the wallet has categories)", JSON.stringify(cashTab) === q([await T("cash_title"), `${await T("add_account_title")} (folded)`]), cashTab);
  await press(`${acc}.querySelector('summary').click()`, 300);
  await js(`fill(${acc}, t('col_account'), ['Trzecie'])`); await js(`fill(${acc}, t('col_role'), ['other', 'CHF'])`); await js(`fill(${acc}, t('col_amount'), ['-20'])`);
  await press(`button(t('btn_add'), ${acc}).click()`);
  const said13 = await toasts();
  const savedSelf = await waitFor("Store.state().status === 'saved' && disk.writes.length > 0", 6000);
  const s13 = await js("({ writes: disk.writes.length, same: disk.writes.at(-1) === WalletFile.serialize(Store.get()), last: (() => { const a = Store.get().cash.at(-1); return [a.name, a.role, a.currency, a.amount]; })(), names: gridNames(panel('cash_title')), folded: fold('add_account_title').open === false })");
  check("11. an account added by that form (in the currency added before, with a balance below 0) is listed, and the file is written by itself with it",
    said13.length === 1 && said13[0] === "ok | " + await T("flash_account_added", { name: "Trzecie" }) && savedSelf && s13.same && JSON.stringify(s13.last) === q(["Trzecie", "other", "CHF", -20]) && s13.names.includes("Trzecie") && s13.folded, [said13, s13]);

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

  // ---------------------------------------------------------------- 17. the parts of a project: what it keeps, and the plus which brings in the rest
  // A project begun in the page keeps the cash accounts and the emergency fund and not the home and the loan, and its rail says so: no tab of the loan, no home among the
  // numbers of the dashboard. The plus at the bottom of the rail opens a window which lists only what the project lacks, the kinds of assets and the
  // parts, each with a line of what it gives; "Add" brings one in with a tab of its own, builds the app again, and the plus goes when nothing is lacking.
  await js(`window.plusButton = () => [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === t('add_part_title')) || null;
    window.lackRows = () => dlg() ? [...dlg().querySelectorAll('row')].filter(r => button(t('btn_add'), r)).map(r => r.querySelector('strong')?.textContent.trim()) : null;
    window.lackHeads = () => dlg() ? [...dlg().querySelectorAll('.modal-body > * > strong')].map(x => x.textContent.trim()) : null;
    window.lackAdd = (name) => { const r = dlg() && [...dlg().querySelectorAll('row')].find(r => r.querySelector('strong')?.textContent.trim() === name && button(t('btn_add'), r)); if(!r) return false; button(t('btn_add'), r).click(); return true; };
    window.metricsText = () => document.querySelector('.view .metrics')?.textContent ?? null;
    window.tickIn = (key) => [...panel(key).querySelectorAll('label.checkbox')].map(l => [l.querySelector('.checkbox-label')?.textContent.trim(), l.querySelector('input').checked]);
    window.untickIn = (key, label, on) => { const l = [...panel(key).querySelectorAll('label.checkbox')].find(l => l.querySelector('.checkbox-label')?.textContent.trim() === label); if(!l) return 'no box'; const i = l.querySelector('input'); if(i.checked !== on) i.click(); return i.checked; };
    true`);
  const [tPlus, tSettings, tPlan, tDash] = [await T("add_part_title"), await T("tab_settings"), await T("plan_title"), await T("tab_dashboard")];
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

  // ---------------------------------------------------------------- 24. the price window from the steps, the last step and what its prices say, no bar over the steps
  // A project of the shares, the metals and the bonds, with shares entered with and without a price, with and without a symbol: the steps
  // of the shares and the metals open with the button of the price window (the bonds' step has none), a download made from a step shows in
  // its table, the last step counts what the prices lack and offers the window, and the bar which says the changes are only in this tab is
  // over no step, as it is over the tabs. Then a project of shares alone, for the states of the Prices panel and of the numbers above it.
  // The service is the walk's stand-in; the page's own questions go to it in a phase of their own.
  state.phase = "steps41";
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`window.cellOf = (name, key) => { const r = gridRow(panel('instruments_title'), name); if(!r) return null; const g = r.closest('.edit-grid');
      const i = [...g.querySelectorAll('thead th')].findIndex(x => x.textContent.trim() === t(key)); const c = r.children[i]; const inp = c.querySelector('input'); return inp ? inp.value : c.textContent.trim(); };
    window.setCell = (name, key, v) => { const r = gridRow(panel('instruments_title'), name); const g = r.closest('.edit-grid');
      const i = [...g.querySelectorAll('thead th')].findIndex(x => x.textContent.trim() === t(key)); const inp = r.children[i].querySelector('input'); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); return inp.value; };
    window.saveTable = () => [...document.querySelectorAll('.view button')].find(b => b.textContent.trim().endsWith(t('btn_save_instruments'))).click();
    true`);
  const bannerNow = () => js("document.querySelector('.banner-slot').textContent");
  // the step's own button; the form of a purchase has one more of its own where the wallet has no key (it stands in place of the search)
  const priceButtons = () => js(`[...${view}.querySelectorAll('button')].filter(b => !b.closest('.buy') && b.textContent.trim().endsWith(t('btn_prices'))).length`);
  const openPrices = async (code) => { await press(code); await waitFor("!!dlg()"); await quiet(); };
  const downloadAll = async () => {
    await js("button(t('btn_prices_download'), dlg()).click()");
    await waitFor("!_pricesRunning && !!dlg() && dlg().innerText.includes(t('prices_result_title'))", 120000, 100);
    await quiet();
  };
  const closeWin = async () => { await js("dlg() && button(t('btn_close'), dlg()) && button(t('btn_close'), dlg()).click()"); await quiet(); };
  // a share as the old form added it: the name, a ticker of the broker's from which the symbol of its quotes followed (typed now in the window of the quotes), how many and the price
  const SYMBOL_OF = { "NYSE:NKE": "NKE.US", "NYSE:GPC": "GPC.US" };
  const addShare = (name, ticker, quantity, price) => addPaper(name, { quantity, price, symbol: SYMBOL_OF[ticker] || "" });
  /** The wallet as `text` is, with the answers of the stand-in (those which `only` lets through) taken as the logic takes them. */
  function logicOf24(text, only = () => true) {
    const d = core.WalletFile.parse(text);
    const answers = core.PriceHistory.gaps(d).list.filter(x => !x.skip).filter(only).map(x => {
      if(x.kind === "rates") return { question: x, rates: h.ratesBody(x.currencies.filter(c => /^[A-Z]{3}$/.test(c)), x.since).rates };
      return { question: x, rows: h.rowsOf(x.symbol, x.since) };
    });
    if(answers.length) core.PriceHistory.takeAll(d, answers);
    return d;
  }
  const priced = (d) => JSON.stringify([d.prices, d.fx_history, d.fx_asked ?? null, d.assets.map(a => [a.id, a.price_asked ?? null, a.price, a.price_updated])]);
  /** Where two texts first differ, with a little of each around it: what a failing comparison shows. */
  const apart = (a, b) => { let i = 0; while(i < a.length && a[i] === b[i]) i++; return [i, a.slice(Math.max(0, i - 80), i + 120), b.slice(Math.max(0, i - 80), i + 120)]; };
  const sentences = (s) => s.prices === null ? null : s.prices.sentences;
  const tMissing = (count) => T("new_prices_missing", { count }), tAsk = (count) => T("new_prices_ask", { count });
  const tBtnPrices = await T("btn_prices");

  // ---- the project: the shares, the metals and the bonds, the accounts and the emergency fund (seven steps)
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(ME)}, true)`); await js(`tick(${q(BO)}, true)`);
  const bannerFirst = await bannerNow();
  await next();
  const banners24 = [bannerFirst, await bannerNow()];
  const text24a = await js(`${view}.innerText`);
  check("24. the step of the shares opens with one button to the price window, above the sentence of what to enter and above the question about an account at XTB",
    await stepIs(2, 7, EQ) && await priceButtons() === 1 && text24a.indexOf(tBtnPrices) >= 0 && text24a.indexOf(tBtnPrices) < text24a.indexOf(await T("new_category_help", { category: EQ }))
    && text24a.indexOf(tBtnPrices) < text24a.indexOf(await T("new_xtb_question")), text24a.slice(0, 300));
  const shares24 = [await addShare("Priced Co", "NYSE:NKE", "3", "10"), await addShare("Free Co", "NYSE:GPC", "2", ""), await addShare("Plain Co", "SWX:WEBG", "5", "")];
  check("24. three shares are added in the step: one with a symbol and a price, one with a symbol and no price, one with neither, and the step stays",
    shares24.every(x => x.length === 1 && x[0].startsWith("ok | ")) && await stepIs(2, 7, EQ)
    && JSON.stringify(await js("gridNames(panel('instruments_title'))")) === q(["Priced Co", "Free Co", "Plain Co"]) && await js("Store.get().assets.map(a => [a.name, a.price, a.price_symbol].join('|')).join()") === "Priced Co|10|NKE.US,Free Co|0|GPC.US,Plain Co|0|", shares24);
  await next();
  banners24.push(await bannerNow());
  const text24b = await js(`${view}.innerText`);
  check("24. the step of the metals opens with the same button, one, above its sentence", await stepIs(3, 7, ME) && await priceButtons() === 1 && text24b.indexOf(tBtnPrices) < text24b.indexOf(await T("new_category_help", { category: ME })), text24b.slice(0, 300));
  const gold24 = await addMetal("XAU", "2");
  const gold24Name = await js("Store.get().assets.find(a => a.ticker === 'XAU').name");
  check("24. gold is added in the metals' step with no price", gold24.length === 1 && gold24[0].startsWith("ok | ") && await js("Store.get().assets.filter(a => a.category === 'metals').map(a => [a.ticker, a.opening_quantity, a.price].join('|')).join()") === "XAU|2|0", gold24);
  await next();
  banners24.push(await bannerNow());
  const text24c = await js(`${view}.innerText`);
  check("24. the step of the bonds has no button to the price window: its prices are counted from the rates", await stepIs(4, 7, BO) && await priceButtons() === 0 && !text24c.includes(tBtnPrices), text24c.slice(0, 300));
  await js(`setVal(${bform}.querySelector('select'), 'EDO')`); await js(`fill(${bform}, t('col_bought'), ['2024-01-12'])`); await js(`fill(${bform}, t('col_units'), ['10'])`);
  await press(`button(t('btn_add'), ${bform}).click()`);
  const edo24 = await toasts();
  await js(`setVal(${bform}.querySelector('select'), 'government')`); await js(`fill(${bform}, t('col_name'), ['Free Bond'])`); await js(`fill(${bform}, t('col_currency'), ['EUR'])`);
  await js(`fill(${bform}, t('col_bought'), ['2025-01-10'])`); await js(`fill(${bform}, t('col_units'), ['2'])`); await js(`fill(${bform}, t('field_unit_price'), [''])`);
  await press(`button(t('btn_add'), ${bform}).click()`);
  const free24 = await toasts();
  check("24. a Polish bond (at 100 a unit, as a new one is) and a general bond at no price are added in the step of the bonds",
    edo24.length === 1 && edo24[0].startsWith("ok | ") && free24.length === 1 && free24[0].startsWith("ok | ")
    && await js("Store.get().assets.filter(a => a.category === 'bonds').map(a => [a.name, a.price].join('|')).join()") === "EDO0134|100,Free Bond|0", [edo24, free24]);
  await next(); banners24.push(await bannerNow());
  await next(); banners24.push(await bannerNow());
  await next(); banners24.push(await bannerNow());
  const before24 = await lastStep();
  see("24. the last step before a download", { metrics: before24.metrics, prices: before24.prices, panels: before24.panels });
  check("24. over none of the seven steps was the bar which says the changes are only in this tab drawn (the slot of the banners was empty at each), though the project holds unsaved changes the top bar says",
    banners24.length === 7 && banners24.every(b => b === "") && (await js("said()")).badge.includes(await T("status_dirty")), banners24);
  check("24. the last step before any download: 6 instruments (3 shares, the gold, 2 bonds), no accounts, and the net worth the footer shows", await stepIs(7, 7, await T("new_done_title"))
    && JSON.stringify(before24.metrics) === q([[tInstruments, "6"], [await T("new_accounts_title"), "0"], [await T("net_worth"), before24.worth]]) && before24.footer.includes(before24.worth), before24);
  check("24. its Prices panel says 4 instruments have no price (Free Co, Plain Co, the gold, Free Bond: by my count) and that prices can be downloaded for 3 (Priced Co, Free Co, the gold: the ones with a symbol or a known metal), and has one button to the window",
    JSON.stringify(sentences(before24)) === q([await tMissing(4), await tAsk(3)]) && before24.prices.buttons.length === 1 && before24.prices.buttons[0].endsWith(tBtnPrices), before24.prices);
  // the bar is over the tabs as it was, and goes again over the steps
  await tab(await T("tab_dashboard"));
  const barDash = await bannerNow();
  const barButtons = await js("[...document.querySelector('.banner-slot').querySelectorAll('button')].map(x => x.textContent.trim())");
  await tab(await T("tab_market"));
  const barMarket = await bannerNow();
  await tab(tNew);
  const barBack = await bannerNow();
  check("24. the bar is over the tabs of a project not saved in a file (the dashboard, the market) as it was, with its two buttons, and it is gone when the steps are open again, at the step they were left at",
    barDash.includes(await T("banner_download_needed")) && barMarket.includes(await T("banner_download_needed")) && barButtons.length === 2 && barButtons[0].endsWith(await T("btn_download_copy"))
    && barButtons[1].endsWith(await T("btn_file")) && barBack === "" && await stepIs(7, 7, await T("new_done_title")), [barDash, barButtons, barMarket, barBack]);

  // ---- the window from the last step: it asks about the first category which has an instrument to ask about (the shares)
  await openPrices("panel('new_prices_title').querySelector('button').click()");
  const winText24 = await js("dlgText()");
  check("24. the button of the Prices panel opens the price window, which says that the prices of the shares are asked first (the first category with an instrument to ask about)", winText24.includes(await T("prices_title")) && winText24.includes(await T("prices_first", { category: EQ })), winText24.slice(0, 300));
  await closeWin();

  // ---- the window from the step of the shares: the key, the questions, a download; the gold is refused, the rest comes
  // The shares and the gold were typed today, so the day their price holds for is today and every close is older: the download still gives
  // a price to those which have none (Free Co, the gold), and leaves the one typed with a price (Priced Co, at 10) as it was typed.
  for(let k = 0; k < 5; k++) await back();
  check("24. back at the step of the shares", await stepIs(2, 7, EQ));
  await openPrices(`button(t('btn_prices'), ${view}).click()`);
  await js(`typeKey('${h.KEY}')`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await h.clear();
  const afterKey24 = await wallet();
  const dlg24 = await js("dlgText()");
  check("24. the window opened from the step of the shares takes the key as it does from a tab, and says the prices of the shares go first; the step behind it is the same step",
    dlg24.includes(await T("prices_first", { category: EQ })) && await js("!!Settings.shownKey(Store.get())") && await stepIs(2, 7, EQ), dlg24.slice(0, 300));
  let mended24 = false;
  state.respond = (u) => !mended24 && u.pathname === "/eod/XAUUSD.FOREX" ? { status: 404, body: { error: "symbol" } } : {};
  const logic1 = logicOf24(afterKey24, x => x.symbol !== "XAUUSD.FOREX");
  await downloadAll();
  const got1 = JSON.parse(await wallet());
  await closeWin();
  const sent1 = h.inPhase("steps41").map(h.symbolOf);
  see("24. what the download from the step sent", sent1);
  check("24. the download from the step of the shares asks about the shares' symbols (NKE, then GPC) first, then the gold, then the rates, and never about the share which has no symbol",
    sent1[0] === "NKE.US" && sent1.includes("GPC.US") && sent1.includes("XAUUSD.FOREX") && sent1.includes("rates") && !sent1.some(s => s.startsWith("WEBG")) && sent1.indexOf("XAUUSD.FOREX") > sent1.indexOf("GPC.US") && sent1.indexOf("rates") > sent1.indexOf("XAUUSD.FOREX"), sent1);
  check("24. the wallet after it is what the logic makes of the same answers (the gold refused): the share typed today with no price has the newest close, the one typed with a price (10) keeps it, the one with no symbol and the gold have none",
    priced(got1) === priced(logic1) && logic1.assets.find(a => a.name === "Free Co").price > 0 && logic1.assets.find(a => a.name === "Priced Co").price === 10 && got1.assets.find(a => a.name === "Priced Co").price === 10
    && got1.assets.find(a => a.name === "Plain Co").price === 0 && logic1.assets.find(a => a.ticker === "XAU").price === 0, apart(priced(got1), priced(logic1)));
  const cells1 = await js("['Priced Co', 'Free Co', 'Plain Co'].map(n => [n, cellOf(n, 'col_price'), cellOf(n, 'col_price_date')])");
  const want1 = ["Priced Co", "Free Co", "Plain Co"].map(n => logic1.assets.find(a => a.name === n));
  const days1 = await js(`${q(want1.map(a => a.price_updated))}.map(d => Dates.dayMonthYear(d))`);
  check("24. the step drawn again shows what came in its table: the price of each share and the day it holds for (the one typed with a price as it was, 10 and today; the one typed with no price the newest close and the day of it; the one with no symbol 0)",
    await stepIs(2, 7, EQ) && cells1.every(([, price, day], i) => Number(price) === want1[i].price && day === days1[i]) && Number(cells1[0][1]) === 10 && Number(cells1[1][1]) > 0 && Number(cells1[2][1]) === 0 && cells1[1][2] !== cells1[0][2] && cells1[0][2] === cells1[2][2],
    [cells1, want1.map(a => [a.name, a.price, a.price_updated])]);
  const keyHeader = (x) => Object.entries(x.headers || {}).find(([k]) => k.toLowerCase() === "x-price-key")?.[1];
  check("24. every question of the price service which the window sent carried the key typed in it, in a header and in no address (the rates, which need none, apart)", h.inPhase("steps41").every(x => x.host === "api.frankfurter.dev" ? keyHeader(x) === undefined : keyHeader(x) === h.KEY && !x.url.includes(h.KEY)), h.inPhase("steps41").map(bare));

  // ---- the metals' step: the window from there asks about the metals first; the gold, mended, comes, and the table shows it
  await next();
  check("24. the gold has no price in the metals' table: the download refused it", await stepIs(3, 7, ME) && Number(await js(`cellOf(${q(gold24Name)}, 'col_price')`)) === 0, await js(`cellOf(${q(gold24Name)}, 'col_price')`));
  await openPrices(`button(t('btn_prices'), ${view}).click()`);
  const dlgM = await js("dlgText()");
  check("24. the window opened from the metals' step says that the prices of the metals go first", dlgM.includes(await T("prices_first", { category: ME })) && !dlgM.includes(await T("prices_first", { category: EQ })), dlgM.slice(0, 300));
  mended24 = true;
  const beforeGold = await wallet();
  const logic2 = logicOf24(beforeGold);
  await downloadAll();
  const got2 = JSON.parse(await wallet());
  await closeWin();
  check("24. the wallet after the second download is what the logic makes of the same answers, the gold's price in", priced(got2) === priced(logic2) && logic2.assets.find(a => a.ticker === "XAU").price > 0, apart(priced(got2), priced(logic2)));
  check("24. the metals' step shows the gold's price, and the step is still the metals'", await stepIs(3, 7, ME) && Number(await js(`cellOf(${q(gold24Name)}, 'col_price')`)) === logic2.assets.find(a => a.ticker === "XAU").price, [await js(`cellOf(${q(gold24Name)}, 'col_price')`), logic2.assets.find(a => a.ticker === "XAU").price]);

  // ---- the last step again: the numbers and the net worth follow the prices which came
  await next(); await next(); await next(); await next();
  const after24 = await lastStep();
  see("24. the last step after the downloads", { metrics: after24.metrics, prices: after24.prices });
  check("24. the last step after the downloads says 2 instruments have no price (Plain Co, which has no symbol, and Free Bond) and that prices can be downloaded for 3; its net worth is more than before and is the footer's",
    await stepIs(7, 7, await T("new_done_title")) && JSON.stringify(sentences(after24)) === q([await tMissing(2), await tAsk(3)]) && after24.metrics[2][1] === after24.worth && after24.footer.includes(after24.worth) && after24.worth !== before24.worth
    && after24.metrics[0][1] === "6" && after24.banner === "", after24);
  check("24. nothing of the window changed the file: the project is still new, unsaved, and the page asked nothing", JSON.stringify(await js("st()")) === q({ kind: "new", name: "", status: "dirty", unsaved: true, inPlace: false }) && await js("!question()"));
  await shot(`new41-done-${LG}.png`);

  // ---- a project of shares alone: no part (no accounts), the states of the Prices panel
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(CASH)}, false)`); await js(`tick(${q(EMERGENCY)}, false)`);
  await next();
  check("24. a project of the shares alone, with no part kept, has three steps", await stepIs(2, 3, EQ) && await priceButtons() === 1);
  await next();
  const none24 = await lastStep();
  check("24. nothing entered: the last step has two numbers, the instruments (0) and the net worth, and no number of accounts as the project keeps none; no Prices panel; the panels are what the project holds and the one which keeps it",
    await stepIs(3, 3, await T("new_done_title")) && JSON.stringify(none24.metrics) === q([[tInstruments, "0"], [await T("net_worth"), none24.worth]]) && none24.prices === null
    && JSON.stringify(none24.panels) === q([await T("new_done_title"), await T("new_save_title")]) && none24.saves === 2 && none24.banner === "" && none24.notes === 0, none24);
  await back();
  await addShare("Plain", "SWX:WEBG", "4", "5");
  await next();
  const plain24 = await lastStep();
  check("24. one share held, at a price and with no symbol: nothing lacks a price and nothing can be asked, so no Prices panel",
    JSON.stringify(plain24.metrics) === q([[tInstruments, "1"], [await T("net_worth"), plain24.worth]]) && plain24.prices === null && plain24.worth === await js("I18N.money(lang(), 20)"), plain24);
  await back();
  await addShare("Free", "SWX:WEBG", "1", "");
  await next();
  const free24b = await lastStep();
  check("24. one more at no price and no symbol: the panel says 1 instrument has no price, says nothing of downloading, and has no button of the window",
    JSON.stringify(sentences(free24b)) === q([await tMissing(1)]) && free24b.prices.buttons.length === 0 && free24b.metrics[0][1] === "2", free24b.prices);
  await back();
  await addShare("Sym", "NYSE:NKE", "1", "4");
  await next();
  const sym24 = await lastStep();
  check("24. one with a symbol and a price: the panel says 1 has no price and that prices can be downloaded for 1, with the button", JSON.stringify(sentences(sym24)) === q([await tMissing(1), await tAsk(1)]) && sym24.prices.buttons.length === 1, sym24.prices);
  await back();
  await js("setCell('Free', 'col_price', '3')"); await js("saveTable()"); await quiet(); await toasts();
  await next();
  const ask24 = await lastStep();
  check("24. the price of the one lacking it typed in the step's table: the panel no longer says anything is missing, and says prices can be downloaded for 1, with the button; the net worth follows",
    JSON.stringify(sentences(ask24)) === q([await tAsk(1)]) && ask24.prices.buttons.length === 1 && ask24.worth === await js("I18N.money(lang(), 20 + 3 + 4)") && ask24.metrics[1][1] === ask24.worth, ask24);
  await shot(`new41-done-small-${LG}.png`);

  // ---- the category of the Prices panel's button: the first which has an instrument to ask about, here the metals (the share has no symbol)
  await openProject();
  await inProject("btn_new_project");
  if(await js("!!question()")) await press("answer(true)", 900);
  await js(`tick(${q(EQ)}, true)`); await js(`tick(${q(ME)}, true)`); await js(`tick(${q(CASH)}, false)`); await js(`tick(${q(EMERGENCY)}, false)`);
  await next();
  await addShare("Bare", "SWX:WEBG", "2", "");
  await next();
  await addMetal("XAU", "1");
  await next();
  const metals24 = await lastStep();
  await openPrices("panel('new_prices_title').querySelector('button').click()");
  const winMetals24 = await js("dlgText()");
  check("24. the share has no symbol and the gold none to type: the panel says 2 have no price and that prices can be downloaded for 1, and its button opens the window asking about the metals first, not the shares",
    await stepIs(4, 4, await T("new_done_title")) && JSON.stringify(sentences(metals24)) === q([await tMissing(2), await tAsk(1)]) && winMetals24.includes(await T("prices_first", { category: ME })) && !winMetals24.includes(await T("prices_first", { category: EQ })), [sentences(metals24), winMetals24.slice(0, 300)]);
  await closeWin();

  // what the walk itself sent is the downloads of section 24, in a phase of their own; everything else asked nothing of either service
  check("nothing of this but the downloads of the price window in the steps (24) was sent to either service", net.filter(x => x.phase !== "probe" && x.phase !== "steps41").length === 0, net.filter(x => x.phase !== "probe" && x.phase !== "steps41").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));

};

// the window the page opens by itself at its start is the walk's first subject: the harness leaves it open
module.exports.keepProjectWindow = true;
