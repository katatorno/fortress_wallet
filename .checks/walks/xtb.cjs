// .checks/walks/xtb.cjs
//
// The import of an XTB export in the page (the market's tab): where the panel is, a file chosen and its preview against a
// count made here, the bucket of a new instrument, the import against `Xtb.apply` on a copy, the same export again and
// as a zip dropped on the field, every refusal the panel shows, a wallet which keeps the account in another currency.

"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
// the repo's export maker (.tests/export.cjs), in the shape this walk is written in
const { zip, workbook: book, xtbSheets } = require("../../.tests/export.cjs");
const exportOf = (spec) => xtbSheets({ day: spec.report,
  names: Object.fromEntries(spec.lots.map(l => [l.ticker, l.name])),
  lots: spec.lots.map(l => ({ id: l.id, ticker: l.ticker, volume: l.volume, openPrice: l.open, openDay: l.day, price: l.price, side: l.side })),
  closed: spec.closed.map(c => ({ name: c.name, ticker: c.ticker, volume: c.volume, openPrice: c.open, openDay: c.day, closePrice: c.close, closeDay: c.closed, id: c.id, comment: c.comment })),
  cash: spec.cash.map(c => ({ type: c.type, ticker: c.ticker, day: c.day, amount: c.amount, id: c.id })) });

module.exports = async function walk(h) {
  const { lang, js, send, shot, waitFor, quiet, check, see, net, errors, bare, clear, wallet } = h;
  // A wallet of the probe's own (the example with a purchase of gold of its own), and exports made up here
  // (t22/acc/mkexport.cjs) handed to the panel as a person would: a file chosen in the field of the kit (the
  // browser's own file input, through DevTools) and a file dropped on it. The preview against my own count of
  // what the export holds, the bucket of a new instrument chosen, the import against Xtb.apply on a copy and
  // against my own list of what it must leave, a second import, the zip, and every refusal the panel can show.
  h.state.phase = "imp22";
  const q = JSON.stringify;
  // the files given to the page are made here, in a folder of the system's, and taken away at the end
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "fw-xtb-"));
  process.once("exit", () => { try { fs.rmSync(scratch, { recursive: true, force: true }); } catch(e) { /* left behind */ } });
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.lang = () => Texts.lang(Store.get());
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    // the heading of a folded section without its icon, whose name is text too
    window.headOf = (d) => [...d.querySelectorAll(':scope > summary span')].filter(s => !s.classList.contains('icon')).map(s => s.textContent.trim()).join('');
    window.imp = () => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t('import_title')) || null;
    window.zone = () => imp()?.querySelector('.file-drop') || null;
    window.order = () => [...document.querySelector('.view').querySelectorAll('.panel-title, details')].map(x => x.matches('details') ? headOf(x) : x.textContent.trim());
    window.tableOf = () => { const tb = imp()?.querySelector('.table table'); if(!tb) return null;
      return { heads: [...tb.querySelectorAll('thead th')].map(h => h.textContent.trim()),
        rows: [...tb.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => { const s = c.querySelector('select'); return s ? { select: s.value, options: [...s.options].map(o => o.value) } : c.textContent.trim(); })) }; };
    window.pick = (row, value) => { const s = imp().querySelectorAll('.table tbody tr')[row].querySelector('select'); if(!s) return 'no select'; s.value = value; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; };
    window.num = (v) => I18N.number(lang(), v, 4);
    window.bytesOf = (b64) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    window.held = () => Transactions.quantities(Store.get());
    window.bare = (text) => { const w = JSON.parse(text); delete w.history; return JSON.stringify(w); };
    true`);
  const T = async (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const tab = async (label) => { const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const toasts = async () => { await quiet(); const list = await js("shownToasts()"); await clear(); return list; };
  const put = (name, bytes) => { const f = path.join(scratch, name); fs.writeFileSync(f, bytes); return f; };
  /** Chooses files in the field of the import panel, as the browser's own window for a file does. */
  const give = async (...files) => {
    const m = await send("Runtime.evaluate", { expression: "zone().querySelector('input[type=file]')" });
    const r = await send("DOM.setFileInputFiles", { files, objectId: m.result.result.objectId });
    if(r.error) throw new Error("the file could not be given to the field: " + JSON.stringify(r.error));
    await waitFor("!!tableOf() || shownToasts().length > 0", 12000);
    await waitFor("!zone() || !zone().classList.contains('file-drop-loading')", 12000);
    await quiet();
  };
  const unfold = async () => { await js("(() => { const d = imp(); if(d && !d.open) d.querySelector('summary').click(); })()"); await quiet(); };
  const fieldReady = () => js("!!zone() && !zone().classList.contains('file-drop-loading') && !zone().classList.contains('file-drop-selected')");

  // ---------------------------------------------------------------- the exports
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
  const zipBytes = zip({ "account_1234_en_xlsx_2005-12-31_2026-11-28.xlsx": goodBytes });
  const withLot = (lot) => book(exportOf({ ...GOOD, lots: [...GOOD.lots, lot] }));
  const files = {
    noZip: put("notes.xlsx", "this is a text, and no zip archive at all"),
    noBook: put("nobook.zip", zip({ "a.txt": "x" })),
    other: put("other.xlsx", book({ Sheet1: [{ A: "a table of something else" }, { A: 1, B: 2 }] })),
    sell: put("sell.xlsx", withLot({ id: 1010, ticker: "NKE.US", name: "Nike Inc", volume: 1, open: 60, day: "2025-07-01", price: 75.5, side: "SELL" })),
    market: put("market.xlsx", withLot({ id: 1011, ticker: "VOD.UK", name: "Vodafone", volume: 100, open: 70, day: "2025-07-01", price: 71 })),
    franc: put("franc.xlsx", withLot({ id: 1012, ticker: "NOVN.CH", name: "Novartis", volume: 2, open: 90, day: "2025-07-01", price: 95 })),
    text: put("notes.txt", "a text file"),
    big: put("big.zip", Buffer.alloc(21 * 1000 * 1000)),
  };

  // ---------------------------------------------------------------- the wallet of the probe
  const own = JSON.parse(await wallet());
  own.transactions = [{ id: "t1", date: "2025-03-03", asset_id: "gold", type: "buy", quantity: 0.5, price: 2900, fee: 3 }];
  const openOwn = async (w) => { const ok = await js("(async () => { LocalFile.open = async () => ({ text: " + q(JSON.stringify(w)) + ", name: 'own.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()"); await quiet(); await clear(); return ok; };
  check("the wallet of the probe opens", await openOwn(own) === true);
  const before = await wallet();
  const market = await T("tab_market"), title = await T("import_title");

  // ---------------------------------------------------------------- 1. where the panel is
  const where = [];
  for(const label of await js("rail()")) { await js(`openTab(${q(label)})`); await quiet(); if(await js("!!imp()")) where.push(label); }
  see("1. the tabs which have the import", where);
  check("1. the import is in the market's tab and in no other", JSON.stringify(where) === JSON.stringify([market]), where);
  await tab(market);
  const order = await js("order()");
  const [tInstruments, tAdd, tRates] = [await T("instruments_title"), await T("add_instrument_title"), await T("fx_title")];
  see("1. the panels and folded sections of the market's tab", order);
  // its own folded section of the steps is the next heading inside it, so the exchange rates are two places after it
  check("1. it stands under the instruments and the form of a new one, above the exchange rates, and is folded, with the section of the steps of the download as the first heading in it",
    order.indexOf(tInstruments) >= 0 && order.indexOf(tAdd) > order.indexOf(tInstruments) && order.indexOf(title) === order.indexOf(tAdd) + 1
    && order.indexOf(await T("import_steps_title")) === order.indexOf(title) + 1 && order.indexOf(tRates) === order.indexOf(title) + 2
    && await js("imp().open === false"), order);
  await unfold();
  const said1 = await js("({ text: imp().textContent, accept: zone().querySelector('input[type=file]').accept, many: zone().querySelector('input[type=file]').multiple, zone: zone().textContent, table: !!tableOf(), buttons: [...imp().querySelectorAll('button')].length })");
  check("1. unfolded it says what the file is, that it is read on this device and goes nowhere, and that a newer export replaces an earlier import",
    said1.text.includes(await T("import_help")) && said1.text.includes(await T("import_again_help")), said1.text.slice(0, 400));
  check("1. its field takes one .xlsx or .zip file, and says so in the page's language; before a file there is no preview and no button",
    said1.accept === ".xlsx,.zip" && said1.many === false && said1.zone.includes(await T("import_drop_title")) && said1.zone.includes(await T("import_drop_description")) && !said1.table && said1.buttons === 0, said1);

  // the section of the steps of the download: folded, above the field, the seven steps in order and the two notes, with the names of XTB's buttons
  // as the owner reads them in his three languages (written out here, not read from the texts): the page's own first, in its quotes, the others after it
  const NAMES = [[["Moje Transakcje", "My Trades", "As minhas transações"]], [["Historia konta", "Account history", "Histórico da conta"], ["Operacje gotówkowe", "Cash operations", "Operações em numerário"]],
    [["Eksport", "Export", "Exportar"]], [["Historia raportów", "History reports", "Relatórios de histórico"], ["Nowy raport", "New report", "Novo relatório"]],
    [["Wszystko", "All", "All"]], [], [["Wygeneruj", "Generate", "Gerar"], ["Pobierz raport", "Download report", "Baixar relatório"]]];
  const QUOTES = { pl: ["„", "”"], en: ["“", "”"], pt: ["«", "»"] };
  const column = { pl: 0, en: 1, pt: 2 }[lang];
  const stepsOf = (open) => js(`(() => { const d = [...imp().querySelectorAll('details')].find(x => headOf(x) === t('import_steps_title')); if(!d) return null;
    if(${open} && !d.open) d.querySelector('summary').click();
    return { open: d.open, items: [...d.querySelectorAll('ol > li')].map(li => li.textContent.trim()), ordered: !!d.querySelector('ol'), notes: [...d.querySelectorAll('small')].map(x => x.textContent.trim()),
      above: !!(d.compareDocumentPosition(zone()) & Node.DOCUMENT_POSITION_FOLLOWING), inside: imp().contains(d), buttons: d.querySelectorAll('button').length }; })()`);
  const folded = await stepsOf(false);
  check("1. in the panel stands a folded section 'How do I download the file from XTB?', above the field for the file", !!folded && folded.open === false && folded.above && folded.inside && folded.buttons === 0, folded);
  const steps = await stepsOf(true);
  await quiet();
  check("1. unfolded it has seven numbered steps, in the order of the owner's list, and two notes under them (a new report, the zip), each the text of its key",
    !!steps && steps.ordered && JSON.stringify(steps.items) === JSON.stringify(await Promise.all([1, 2, 3, 4, 5, 6, 7].map(k => T("import_step_" + k))))
    && JSON.stringify(steps.notes) === JSON.stringify([await T("import_steps_new"), await T("import_steps_zip")]), steps);
  check("1. every name of an XTB button is there as the owner sees it: in the page's language in its quotes, the names in the other two languages after it, in the order of the steps",
    !!steps && NAMES.every((names, i) => names.every(n => { const own = QUOTES[lang][0] + n[column] + QUOTES[lang][1]; const at = steps.items[i].indexOf(own);
      return at >= 0 && n.every((name, c) => c === column || steps.items[i].indexOf(name, at) > at); })), steps?.items);
  check("1. the steps end at the download: no step brings back to the app, and the two warnings are said (the whole period, the account in EUR, a new report)",
    !!steps && steps.items.length === 7 && steps.items[4].includes("All") && steps.items[5].includes("EUR") && steps.notes[0].includes(QUOTES[lang][0] + NAMES[3][0][column] + QUOTES[lang][1]), steps);
  // what the owner called a must, in words written out here: ONE account in EUR (step 6), the whole period (step 5)
  const PHRASES = { pl: { one: "JEDNO konto w EUR", must: "To obowiązkowe" }, en: { one: "ONE account in EUR", must: "This is a must" }, pt: { one: "UMA conta em EUR", must: "É obrigatório" } }[lang];
  check("1. the sixth step says to tick ONE account in EUR and the fifth that the whole period is a must, in the words of the page's language",
    !!steps && steps.items[5].includes(PHRASES.one) && steps.items[4].includes(PHRASES.must), [steps?.items[4], steps?.items[5]]);
  await js("(() => { const d = [...imp().querySelectorAll('details')].find(x => headOf(x) === t('import_steps_title')); if(d.open) d.querySelector('summary').click(); })()");
  await quiet();

  // ---------------------------------------------------------------- 2. a file chosen: the preview
  await give(fGood);
  let shownT = await js("tableOf()");
  const said2 = await toasts();
  see("2. the preview", shownT);
  const heads = [await T("col_ticker"), await T("col_name"), await T("import_col_new"), await T("col_bucket"), await T("import_col_before"), await T("import_col_after"), await T("col_price")];
  const isNew = await T("import_new");
  const N = async (v) => js(`num(${v})`);
  // my own count of what the export holds, against what the wallet has: the two the wallet knows by the table of
  // tickers (its names stay), two it lacks (a fund of shares, a fund of bonds: both new ones are shares, with the buckets
  // of the equities to choose from and the last one chosen, the wallet having a bucket of bonds which is never offered), and one sold in full
  const rowsWanted = async (newBucket, first) => [
    ["WEBN.DE", "Prime All Country World", "", "fortress", await N(first ? 115.15 : 5), await N(5), `${await N(12.34)} EUR`],
    ["NKE.US", "Nike", "", "sandbox", await N(first ? 1 : 4), await N(4), `${await N(75.5)} USD`],
    ["NEW.DE", "New Fund", first ? isNew : "", first ? { select: newBucket, options: ["fortress", "sandbox"] } : newBucket, await N(first ? 0 : 10), await N(10), `${await N(21)} EUR`],
    ["LYQ2.DE", "Euro Bond Fund", first ? isNew : "", first ? { select: "sandbox", options: ["fortress", "sandbox"] } : "sandbox", await N(first ? 0 : 5), await N(5), `${await N(101)} EUR`],
    ["GALP.PT", "GALP", "", "sandbox", await N(first ? 1 : 0), await N(0), `${await N(16.5)} EUR`],
  ];
  check("2. a chosen export is read and shown as a table: ticker, name, whether it is new, bucket, quantity before and after, price",
    !!shownT && JSON.stringify(shownT.heads) === JSON.stringify(heads), shownT?.heads);
  let wanted = await rowsWanted("sandbox", true);
  check("2. its rows are my count: the wallet's own instruments under their names and buckets, the two new ones marked (the fund of bonds too), each with the buckets of the equities to choose from, never the bucket of the bonds, and the last one chosen",
    !!shownT && JSON.stringify(shownT.rows) === JSON.stringify(wanted), [shownT?.rows, wanted]);
  const sum = await js(`t('import_summary', { operations: 4, cash: I18N.money(lang(), 971.23, 2), first: Dates.dayMonthYear('2024-01-15') })`);
  const body2 = await js("imp().textContent");
  see("2. the sentence under the table", sum);
  check("2. under it: the number of cash operations, what the account holds after the import and the first day, by my count (4, 971.23, 15.01.2024)", body2.includes(sum), body2.slice(-600));
  check("2. and what before means, and that prices of the other days come with a download; one button, the import's",
    body2.includes(await T("import_preview_help")) && body2.includes(await T("import_prices_help")) && await js(`[...imp().querySelectorAll('button')].map(b => b.textContent.trim()).filter(x => x.endsWith(t('btn_import'))).length === 1 && imp().querySelectorAll('button').length === 1`));
  check("2. the preview changed nothing of the wallet, said nothing, and the field is ready for another file", await wallet() === before && said2.length === 0 && await fieldReady(), said2);
  await js("imp().scrollIntoView({ block: 'start' })"); await quiet();
  await shot(`imp22-preview-${lang}.png`);

  // ---------------------------------------------------------------- 3. the bucket of a new instrument
  const picked = await js("pick(2, 'fortress')"); await quiet();
  shownT = await js("tableOf()");
  wanted = await rowsWanted("fortress", true);
  check("3. choosing another bucket for the new fund draws the preview again with that bucket, the rest as it was, the wallet untouched",
    picked === "fortress" && !!shownT && JSON.stringify(shownT.rows) === JSON.stringify(wanted) && await wallet() === before && (await toasts()).length === 0, [picked, shownT?.rows]);

  // a file chosen anew starts without the choice made for the one before
  await give(fGood);
  shownT = await js("tableOf()");
  check("3. a file chosen anew is previewed without the choice made before: the new fund is back in the last bucket",
    !!shownT && JSON.stringify(shownT.rows) === JSON.stringify(await rowsWanted("sandbox", true)) && (await toasts()).length === 0 && await wallet() === before, shownT?.rows);
  await js("pick(2, 'fortress')"); await quiet();

  // ---------------------------------------------------------------- 4. the import
  // what Xtb.apply leaves of a copy of the wallet, with the same choice, from the same file read in the page
  const expected = await js(`(async () => { const copy = WalletFile.parse(WalletFile.serialize(Store.get()));
    const x = Xtb.read(await Xlsx.read(bytesOf(${q(goodBytes.toString("base64"))}))); const done = Xtb.apply(copy, x, { 'NEW.DE': 'fortress' });
    return { text: WalletFile.serialize(copy), instruments: done.rows.length, operations: done.operations }; })()`);
  await js("button(t('btn_import'), imp()).click()");
  const said4 = await toasts();
  const after = await wallet();
  see("4. what the import says", said4);
  check("4. the import is said in green, with the numbers of instruments and cash operations (5 and 4)",
    said4.length === 1 && said4[0] === "ok | " + await T("flash_import_done", { instruments: 5, operations: 4 }) && expected.instruments === 5 && expected.operations === 4, said4);
  check("4. the wallet is what Xtb.apply leaves of a copy, with the bucket chosen; the page added only the day's snapshot", await js(`bare(${q(after)}) === bare(${q(expected.text)})`) && after !== before
    && await js("Store.get().history.at(-1).date === Dates.today()"));
  const facts = await js(`(() => { const w = Store.get(), by = Object.fromEntries(w.assets.map(a => [a.id, a])), h = held(), x = w.transactions.filter(t => t.id.startsWith('xtb-'));
    return { held: [h.webg, h.nke, h.newde, h.lyq2de, h.galp, h.gold], fresh: [by.newde?.category, by.newde?.bucket, by.newde?.currency, by.newde?.name, by.newde?.ticker, by.newde?.price, by.lyq2de?.category, by.lyq2de?.bucket, by.lyq2de?.currency],
      webg: [by.webg.name, by.webg.ticker, by.webg.opening_quantity, by.webg.price, by.webg.price_updated, by.webg.bucket], galp: [by.galp.opening_quantity, by.galp.price, by.galp.price_updated],
      trades: x.map(t => [t.id, t.date, t.asset_id, t.type, t.quantity, t.price].join(' ')).sort(), own: w.transactions.filter(t => !t.id.startsWith('xtb-')).map(t => t.id),
      cash: w.cash.filter(c => c.id === 'xtb').map(c => [c.currency, c.amount, c.role].join(' ')), log: w.cash_log.map(l => [l.id, l.date, l.account_id, l.amount, l.note].join(' ')).sort(),
      others: w.cash.filter(c => c.id !== 'xtb').map(c => c.amount), opens: WalletFile.check(w).length }; })()`);
  see("4. what the wallet holds after it", facts);
  const factsWanted = { held: [5, 4, 10, 5, 0, 0.69], fresh: ["equities", "fortress", "EUR", "New Fund", "NEW.DE", 21, "equities", "sandbox", "EUR"],
    webg: ["Prime All Country World", "WEBN.DE", 0, 12.34, "2026-11-28", "fortress"], galp: [0, 16.5, "2025-02-03"],
    trades: ["xtb-1001-buy 2024-03-01 webg buy 3 10.5", "xtb-1002-buy 2025-02-03 webg buy 2 11", "xtb-1003-buy 2025-06-30 nke buy 4 70", "xtb-1004-buy 2025-11-11 newde buy 10 20",
      "xtb-1005-buy 2024-07-19 lyq2de buy 5 100", "xtb-900-0-buy 2024-01-15 galp buy 6 15", "xtb-900-0-sell 2025-02-03 galp sell 6 16.5"].sort(), own: ["t1"],
    cash: ["EUR 971.23 other"], log: ["xtb-5001 2024-01-15 xtb 1000 Deposit", "xtb-5002 2024-03-01 xtb -31.5 Stock purchase: WEBN.DE", "xtb-5003 2025-11-11 xtb 3.21 Dividend: NKE.US", "xtb-5004 2025-11-11 xtb -0.48 Withholding tax: NKE.US"].sort(),
    others: [800, 70, 130], opens: 0 };
  check("4. and it is my own list: the quantities of the export, the lots as transactions, the new instruments in their buckets, the broker's prices, the account's cash and its log, the wallet's own purchase and accounts untouched",
    JSON.stringify(facts) === JSON.stringify(factsWanted), [facts, factsWanted]);
  const redrawn = await js(`({ folded: !!imp() && imp().open === false, table: !!tableOf(), listed: [...document.querySelectorAll('.view .edit-grid tbody tr')].some(r => [...r.querySelectorAll('input')].some(i => i.value === 'New Fund')),
    gone: [...document.querySelectorAll('.view .edit-grid tbody tr')].some(r => [...r.querySelectorAll('input')].some(i => i.value === 'GALP')) })`);
  check("4. the page is drawn again: the panel folded and empty, the new fund among the instruments, the one sold in full no longer", redrawn.folded && !redrawn.table && redrawn.listed && !redrawn.gone, redrawn);
  // the fund of bonds is a share: its row is in the market's table, with the bucket chosen for it, and no table of the bonds' tab has it
  const rowsOf = (name) => js(`[...document.querySelectorAll('.view .edit-grid tbody tr')].filter(r => ${name === null ? "true" : `[...r.querySelectorAll('input')].some(i => i.value === ${q(name)})`}).length`);
  const fundBucket = await js(`(() => { const r = [...document.querySelectorAll('.view .edit-grid tbody tr')].find(r => [...r.querySelectorAll('input')].some(i => i.value === 'Euro Bond Fund')); const s = r && r.querySelector('select'); return s ? s.value : null; })()`);
  const fundInMarket = await rowsOf("Euro Bond Fund");
  await tab(await js("Texts.categoryLabel(Store.get(), 'bonds')"));
  const [fundInBonds, rowsInBonds] = [await rowsOf("Euro Bond Fund"), await rowsOf(null)];
  await tab(market);
  see("4. the bond fund of the export: its rows in the market's tab, its bucket there, its rows in the bonds' tab and the rows of that tab", [fundInMarket, fundBucket, fundInBonds, rowsInBonds]);
  check("4. the fund of bonds of the export is a row of the market's table, in the bucket sandbox, and no row of the tables of the bonds' tab, which holds rows",
    fundInMarket === 1 && fundBucket === "sandbox" && fundInBonds === 0 && rowsInBonds > 0, [fundInMarket, fundBucket, fundInBonds, rowsInBonds]);

  // ---------------------------------------------------------------- 5. the same export once more, chosen and dropped
  await unfold();
  await give(fGood);
  shownT = await js("tableOf()");
  wanted = await rowsWanted("fortress", false);
  see("5. the preview of the same export over its own import", shownT?.rows);
  check("5. a second preview of the same export marks nothing as new, offers no bucket, and says before what the wallet holds since the first import (5, 4, 10, 5 and 0)",
    !!shownT && JSON.stringify(shownT.rows) === JSON.stringify(wanted), [shownT?.rows, wanted]);
  await js("button(t('btn_import'), imp()).click()");
  const said5 = await toasts();
  check("5. importing it again leaves the wallet as the first import left it, to the letter", said5.length === 1 && said5[0].startsWith("ok | ") && await wallet() === after, said5);
  await unfold();
  const dropped = await js(`(async () => { const dt = new DataTransfer(); dt.items.add(new File([bytesOf(${q(zipBytes.toString("base64"))})], 'account_1234_en_xlsx_2005-12-31_2026-11-28.zip', { type: 'application/zip' }));
    const z = zone(); z.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true })); const over = z.classList.contains('file-drop-over');
    z.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); return over; })()`);
  await waitFor("!!tableOf() || shownToasts().length > 0", 12000); await quiet();
  shownT = await js("tableOf()");
  check("5. the export dropped on the field as the zip it comes in gives the same preview", dropped === true && !!shownT && JSON.stringify(shownT.rows) === JSON.stringify(wanted) && (await toasts()).length === 0 && await wallet() === after, shownT?.rows);

  // ---------------------------------------------------------------- 6. what is refused
  const size = await js("Kind.sizeText(20e6)");
  const refusals = [
    ["a text under the name of an .xlsx", files.noZip, await T("err_xlsx_zip")],
    ["a zip with no workbook in it", files.noBook, await T("err_xlsx_book")],
    ["a workbook of other sheets", files.other, await T("err_xtb_sheets")],
    ["an export with a position which was sold short", files.sell, await T("err_xtb_side", { sides: "SELL" })],
    ["an export with a ticker of a market the import does not know", files.market, await T("err_xtb_market", { ticker: "VOD.UK", market: "UK" })],
    ["a file of another kind", files.text, await T("err_import_file", { size })],
    ["a file of 21 MB", files.big, await T("err_import_file", { size })],
  ];
  check("6. the refusal of a file which is no export of XTB sends to the section of the steps: its text names it, in the page's language, by its title", (await T("err_xtb_sheets")).includes(await T("import_steps_title")));
  for(const [what, file, text] of refusals) {
    await unfold();
    await give(file);
    const said = await toasts();
    const state = await js("({ table: !!tableOf(), buttons: imp().querySelectorAll('button').length })");
    see(`6. ${what}`, said);
    check(`6. ${what} is refused in red with its own text, shows no preview and no button, leaves the wallet, and the field is ready`,
      said.length === 1 && said[0] === "err | " + text && !state.table && state.buttons === 0 && await wallet() === after && await fieldReady(), [said, text, state]);
  }
  // an import after which the wallet would not open: an instrument in a currency the wallet has no rate for
  await unfold();
  await give(files.franc);
  const saidFranc = await toasts();
  see("6. an export with a share in francs, into a wallet with no rate for them", saidFranc);
  const lead = (await T("err_xtb_result", { problems: "§" })).split("§")[0];
  check("6. an import which would leave a wallet the app cannot open is refused before it is made, saying what to correct (the rate of the franc)",
    saidFranc.length === 1 && saidFranc[0].startsWith("err | " + lead) && saidFranc[0].includes("CHF") && saidFranc[0].length > lead.length + 12 && await js("!tableOf()") && await wallet() === after, saidFranc);
  await give(fGood);
  check("6. after all those refusals a good export is previewed at once", await js("!!tableOf()") && (await toasts()).length === 0 && await wallet() === after);

  // ---------------------------------------------------------------- 7. other wallets
  const zloty = JSON.parse(before);
  zloty.cash.push({ id: "xtb", name: "XTB", role: "other", currency: "PLN", amount: 100 });
  await openOwn(zloty);
  await tab(await T("tab_market")); await unfold();
  const beforeZloty = await wallet();
  await give(fGood);
  const saidZloty = await toasts();
  see("7. into a wallet which keeps the XTB account in zlotys", saidZloty);
  check("7. a wallet which keeps the broker's account in another currency refuses the export at the preview, in red, and stays as it was",
    saidZloty.length === 1 && saidZloty[0] === "err | " + await T("err_xtb_account_currency", { currency: "PLN" }) && await js("!tableOf()") && await wallet() === beforeZloty, saidZloty);
  const bare2 = JSON.parse(before);
  bare2.assets = bare2.assets.filter(a => a.category !== "equities");
  for(const b of Object.keys(bare2.buckets)) if(bare2.buckets[b].category === "equities") delete bare2.buckets[b];
  delete bare2.categories.equities;
  bare2.transactions = bare2.transactions.filter(t => bare2.assets.some(a => a.id === t.asset_id));
  const openedBare = await openOwn(bare2);
  const whereBare = [];
  for(const label of await js("rail()")) { await js(`openTab(${q(label)})`); await quiet(); if(await js("!!imp()")) whereBare.push(label); }
  see("7. a wallet without equities: its tabs, and those with the import", [await js("rail()"), whereBare]);
  check("7. a wallet without the equities has no market tab, and so no import anywhere (to tell the owner)", openedBare === true && !(await js("rail()")).includes(await T("tab_market")) && whereBare.length === 0, whereBare);

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));

};
