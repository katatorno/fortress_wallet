// .checks/walks/project-steps.cjs
//
// A part of the walk `project` (a new project): a new project led through its steps as a person would (the first one's
// frames and its theme, what is kept, the broker's export, an instrument, a bond, an account, a currency, the emergency
// fund, the loan and the home with the income), the last step, back to the first one, a copy downloaded, and saved as a
// file (the browser's file functions stood in), after which the file is written by itself.

"use strict";

const { projectPage } = require("../project-page.cjs");

module.exports = async function walk(h) {
  const { lang, core, js, shot, waitFor, quiet, check, see, net, bare, wallet, TODAY } = h;
  const page = await projectPage(h);
  const { LG, q, T, N, tab, toasts, press, addPaper, view, next, back, step, stepIs, give, openProject, closeProject, inProject, goodBytes, fGood, tNew, labels, EQ, ME, BO, CASH, EMERGENCY, LOAN, tEmergency, tInstruments, eq, bform, acc, cur, restOf, lastStep } = page;
  await openProject(); // section 2 begins a new project from the window Project, open over the example

  // ---------------------------------------------------------------- 2. a new project
  const exampleText = await wallet();
  check("2. the example asks nothing before it is left: it has no unsaved change", await js("!Store.unsaved() && !leaving()"));
  await js("Theme.set('dark')"); // a theme other than the default is chosen on the page before the project is begun: the new wallet keeps it
  await inProject("btn_new_project");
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
  const s8 = await lastStep();
  const symbols8 = await js("Valuation.positions(Store.get()).filter(p => p.quantity > 0).map(p => [p.name, p.price, p.price_symbol])");
  see("8. the last step", { rows: s8.rows, worth: s8.worth, metrics: s8.metrics, panels: s8.panels, prices: s8.prices, symbols: symbols8 });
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

  await page.end();
};
