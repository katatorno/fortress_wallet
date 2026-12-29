// .checks/project-page.cjs
//
// What the parts of the walk of a new project (`walks/project-*.cjs`) stand on, written once: the functions of the page they
// call by name, the file functions of the browser stood in, the export of the broker's made here, the moves through the steps,
// and the names more than one part reads. A part calls `projectPage(h)` once the page is loaded as it will stay (a page
// loaded again has lost these) and `end()` at its end.

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
// the repo's export maker (.tests/export.cjs), in the shape the walk is written in
const { zip, workbook: book, xtbSheets } = require("../.tests/export.cjs");
const { BUY_PAGE } = require("./buy-page.cjs");
const exportOf = (spec) => xtbSheets({ day: spec.report,
  names: Object.fromEntries(spec.lots.map(l => [l.ticker, l.name])),
  lots: spec.lots.map(l => ({ id: l.id, ticker: l.ticker, volume: l.volume, openPrice: l.open, openDay: l.day, price: l.price, side: l.side })),
  closed: spec.closed.map(c => ({ name: c.name, ticker: c.ticker, volume: c.volume, openPrice: c.open, openDay: c.day, closePrice: c.close, closeDay: c.closed, id: c.id, comment: c.comment })),
  cash: spec.cash.map(c => ({ type: c.type, ticker: c.ticker, day: c.day, amount: c.amount, id: c.id })) });

/** Installs the helpers on the page of `h` (a loaded one) and gives the Node side of them. */
async function projectPage(h) {
  const { lang, core, js, send, sleep, waitFor, quiet, check, state, net, errors, bare } = h;
  const LG = lang;
  const q = JSON.stringify;
  state.phase = "new24"; // the requests made before section 24, which has a phase of its own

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
  await js(`window.plusButton = () => [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === t('add_part_title')) || null;
    window.lackRows = () => dlg() ? [...dlg().querySelectorAll('row')].filter(r => button(t('btn_add'), r)).map(r => r.querySelector('strong')?.textContent.trim()) : null;
    window.lackHeads = () => dlg() ? [...dlg().querySelectorAll('.modal-body > * > strong')].map(x => x.textContent.trim()) : null;
    window.lackAdd = (name) => { const r = dlg() && [...dlg().querySelectorAll('row')].find(r => r.querySelector('strong')?.textContent.trim() === name && button(t('btn_add'), r)); if(!r) return false; button(t('btn_add'), r).click(); return true; };
    window.metricsText = () => document.querySelector('.view .metrics')?.textContent ?? null;
    window.tickIn = (key) => [...panel(key).querySelectorAll('label.checkbox')].map(l => [l.querySelector('.checkbox-label')?.textContent.trim(), l.querySelector('input').checked]);
    window.untickIn = (key, label, on) => { const l = [...panel(key).querySelectorAll('label.checkbox')].find(l => l.querySelector('.checkbox-label')?.textContent.trim() === label); if(!l) return 'no box'; const i = l.querySelector('input'); if(i.checked !== on) i.click(); return i.checked; };
    true`);

  const tNew = await T("tab_new_project");
  const labels = await js("Categories.ids.map(c => Texts.categoryLabel(Store.get(), c))");
  const [EQ, ME, BO] = labels;
  const [CASH, EMERGENCY, LOAN] = await js("Parts.ids.map(id => t(Parts.nameKey(id)))");
  const tEmergency = await T("tab_emergency");
  const tInstruments = await T("new_done_instruments");
  const [tPlus, tSettings, tPlan, tDash] = [await T("add_part_title"), await T("tab_settings"), await T("plan_title"), await T("tab_dashboard")];
  const eq = { select: EQ, options: [EQ] }; // the choice of a bucket in the preview of an import: the shares' alone
  const bform = "fold('add_bond_title')";
  const acc = "fold('add_account_title')";
  const cur = "fold('add_currency_title')";
  const restOf = (text) => { const w = JSON.parse(text); delete w.categories; delete w.buckets; delete w.history; return JSON.stringify(w); };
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
  /** The checks every part ends with. */
  const end = async () => {
    // what a part sends itself is the downloads of section 24, in a phase of their own; everything else asked nothing of either service
    check("nothing of this but the downloads of the price window in the steps (24) was sent to either service", net.filter(x => x.phase !== "probe" && x.phase !== "steps41").length === 0, net.filter(x => x.phase !== "probe" && x.phase !== "steps41").map(bare));
    check("no error was logged", !errors.length, errors.slice(0, 5));
  };

  return { LG, q, T, N, tab, toasts, press, addPaper, addMetal, view, next, back, step, stepIs, give, openProject, closeProject, inProject, goodBytes, fGood, fFranc, tNew, labels, EQ, ME, BO, CASH, EMERGENCY, LOAN, tEmergency, tInstruments, tPlus, tSettings, tPlan, tDash, eq, bform, acc, cur, restOf, lastStep, end };
}

module.exports = { projectPage };
