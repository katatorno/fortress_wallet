// .checks/walks/browser.cjs
//
// The check of the browser (docs/browsers.md) in a browser which lacks things. Before the page's scripts run, a script made
// by DevTools (`Page.addScriptToEvaluateOnNewDocument`) takes a thing away and gives the browser the walk's language; then
// the page is read. A browser which has everything: no message, the app runs, every row of the table in Data & privacy says
// yes, the import has its field, the price window its button and the ECB rates theirs. Without `Object.hasOwn` (the core):
// the message of the check in the browser's language, no app, nothing the app logs. Without `DecompressionStream` the import
// panel has a note in place of its field; without `AbortSignal.any` the price window says so and its button is off while the
// ECB rates work; without `AbortSignal.timeout` the ECB rates are off as well; without `showOpenFilePicker` the file is not
// saved in place and not remembered; without `crypto.subtle` a sealed file is refused. Without a thing of CSS (`CSS.supports` saying no to `light-dark(`, no `CSSLayerBlockRule`), or of the
// core which Babel does not need (`Blob.text`), the message is there too and `app.jsx`, which runs, starts nothing. The message is in the script of app.html, not a key of the texts, so its title is
// written here in the three languages.

"use strict";

const { BUY_PAGE } = require("../buy-page.cjs");
const { loadCore } = require("../../tools/wallet.cjs");

module.exports = async function walk(h) {
  const { lang, js, send, waitFor, quiet, check, see, net, errors, errorWhere, state, clear, reload, base, KEY } = h;
  const q = JSON.stringify;
  // a file sealed with a made-up password, of the fewest rounds a file is read with, to be opened where the browser cannot
  const { Crypt } = loadCore();
  const password = "made-up pass phrase of the walk";
  const SEALED = await Crypt.seal((await Crypt.create({ password, again: password, name: "sealed.json" }, { iterations: 220000 })).ring, "{}");
  const TITLE = { en: "This browser is too old for Fortress Wallet", pl: "Ta przeglądarka jest za stara dla Fortress Wallet", pt: "Este navegador é demasiado antigo para o Fortress Wallet" };

  /** The helpers of the walk, put in the page (again after each load). */
  const helpers = () => js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title);
    window.fold = (title) => [...document.querySelectorAll('.view details')].find(d => d.querySelector('summary').textContent.trim().endsWith(title));
    true`);

  await helpers();

  // ---------------------------------------------------------------- a browser which lacks a thing
  let injected = null;
  /** The next load of the page is that of a browser which lacks what `code` takes away (none: a full one) and whose language is the walk's. */
  async function lacking(code) {
    if(injected) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: injected });
    injected = null;
    if(!code) return;
    const source = `${code}\nObject.defineProperty(Navigator.prototype, "language", { get: () => ${q(lang)}, configurable: true });`;
    injected = (await send("Page.addScriptToEvaluateOnNewDocument", { source })).result.identifier;
  }
  /** The page loaded as a browser which lacks what `code` takes away, the app running (a thing of the extras); the walk's helpers in it. */
  async function app(code) {
    await lacking(code);
    await reload();
    await helpers();
  }
  const tab = async (code) => { const label = await js(code); if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const caps = () => js("JSON.stringify(window.FortressCaps)").then(JSON.parse);
  const onMessage = () => js("document.getElementById('fortress-blocked') !== null");

  /** The rows of the table of what the browser can do (Data & privacy): `{ name: answer }` by the texts of the page. */
  async function table() {
    await tab("t('tab_privacy')");
    return js(`(() => { const p = panelOf(t('browser_title')); if(!p) return null;
      return Object.fromEntries([...p.querySelectorAll('tbody tr')].map(r => [r.children[0].textContent.trim(), r.children[1].textContent.trim()])); })()`);
  }
  /** What the table says of each extra, in the order of its rows: the names and the answers as the page's texts have them. */
  const ROWS = ["files", "xtb", "rates", "prices", "remember", "crypto"];
  const expected = async (answers) => js(`(() => { const out = {}; const names = ${q(ROWS.map(r => `browser_${r}_name`))};
    names.forEach((key, i) => { out[t(key)] = ${q(answers)}[i] ? t('browser_yes') : t('browser_no'); }); return out; })()`);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /** The import panel of the market's tab: whether it has its field for a file, and whether it holds the note. */
  async function importPanel() {
    await tab("t('tab_market')");
    return js(`(() => { const d = fold(t('import_title')); if(!d) return null;
      return { field: !!d.querySelector('.file-drop'), note: d.textContent.includes(t('browser_xtb_unsupported')) }; })()`);
  }
  /** Whether a list of buttons (`dlgButtons`: the icon's name, the text, and `(off)` for one which is off) holds the button named `label`, off or on. */
  const hasButton = (buttons, label, off) => buttons.some(b => off ? b.endsWith(`${label} (off)`) : b.endsWith(label));
  /** The price window opened, with a key saved in it so that the button shows; what it says and what its buttons are. */
  async function priceWindow() {
    await tab("t('tab_market')");
    await js("button(t('btn_prices')).click()");
    await waitFor("!!dlg()"); await quiet();
    if(await js("!button(t('btn_prices_download'), dlg())")) {
      await js(`typeKey(${q(KEY)})`); await js("button(t('btn_save_key'), dlg()).click()"); await quiet(); await clear();
    }
    const seen = await js(`({ says: dlgText().includes(t('browser_prices_unsupported')), buttons: dlgButtons(), asked: asked().length })`);
    await js("(() => { const b = button(t('btn_close'), dlg()); if(b) b.click(); })()"); await quiet();
    return seen;
  }
  /** The ECB rates button of the exchange rates panel: whether it is off, whether the panel says why, and what a press brings. */
  async function ecbRates(press) {
    await tab("t('tab_market')");
    const before = await js("Store.get().settings.fx.USD");
    const found = await js(`(() => { const p = panelOf(t('fx_title')); const b = p && button(t('btn_update_fx'), p);
      return b ? { off: b.disabled, says: p.textContent.includes(t('browser_rates_unsupported')) } : null; })()`);
    let after = before, asked = 0;
    if(press && found && !found.off) {
      state.phase = "browser-ecb";
      const mark = net.length;
      await js("button(t('btn_update_fx'), panelOf(t('fx_title'))).click()");
      await waitFor(`Store.get().settings.fx.USD !== ${q(before)}`, 15000);
      await quiet(); await clear();
      after = await js("Store.get().settings.fx.USD");
      asked = net.slice(mark).filter(x => /\/latest/.test(x.url)).length;
    }
    return { ...found, changed: after !== before, asked };
  }

  // ---------------------------------------------------------------- 1. a browser which has everything
  state.phase = "browser-full";
  await app(null);
  check("a browser which has everything is not blocked: no message, and FortressBlocked is false", !(await onMessage()) && (await js("window.FortressBlocked")) === false);
  const fullCaps = await caps();
  // the lowest versions the message gives: the highest of each column of the core, from the list the page itself holds
  const held = await js("window.FortressList");
  const floor = [0, 1, 2].map(i => Math.max(...held.filter(t => t.core).map(t => t.v[i])));
  see("the lowest versions of the list", floor);
  check("every extra is there, and no more are named than the table has", ROWS.every(r => fullCaps[r] === true) && Object.keys(fullCaps).length === ROWS.length, fullCaps);
  check("the table of Data & privacy says yes in every row", same(await table(), await expected([1, 1, 1, 1, 1, 1])), await table());
  const fullImport = await importPanel();
  check("the import has its field for a file and no note", fullImport?.field === true && fullImport.note === false, fullImport);
  const fullWindow = await priceWindow();
  check("the price window says nothing of the browser, and its button is not off where there is something to ask",
    fullWindow.says === false && hasButton(fullWindow.buttons, await js("t('btn_prices_download')"), false) === (fullWindow.asked > 0), fullWindow);
  const fullRates = await ecbRates(true);
  check("the ECB rates are on, say nothing of the browser, and a press brings the rates of the service", fullRates.off === false && fullRates.says === false && fullRates.changed && fullRates.asked === 1, fullRates);

  // ---------------------------------------------------------------- 2. without a thing the page stands on
  state.phase = "browser-core";
  await lacking("delete Object.hasOwn;");
  const mark = errors.length;
  await send("Page.navigate", { url: base });
  const blocked = await waitFor("document.getElementById('fortress-blocked') !== null", 25000, 100);
  await quiet();
  const message = blocked ? await js(`(() => { const b = document.getElementById('fortress-blocked'); return { title: b.querySelector('.fortress-title')?.textContent, text: b.textContent,
    parts: [...b.children].map(c => c.className), app: !!document.querySelector('.shell'), flag: window.FortressBlocked, caps: window.FortressCaps }; })()`) : null;
  // Babel, which the page takes from the network in development mode, uses Object.hasOwn itself: its errors there are the libraries', none may come from the page's own scripts
  const fresh = errors.slice(mark).map((text, i) => ({ text, where: errorWhere[mark + i] }));
  const own = fresh.filter(e => !e.where || e.where.startsWith(base));
  see("the console, from the libraries", fresh.filter(e => !own.includes(e)).map(e => `${e.text} (${e.where.split("/").slice(-1)[0]})`));
  check("nothing the page's own scripts logged: what the console holds comes from Babel and jsx.js", own.length === 0, own);
  for(let i = fresh.length - 1; i >= 0; i--) if(!own.includes(fresh[i])) { errors.splice(mark + i, 1); errorWhere.splice(mark + i, 1); }
  see("the message", message?.text ?? "none");
  check("without Object.hasOwn the message of the check is on the page, in the language of the browser", !!message && message.title === TITLE[lang], message?.title);
  check("the message names what is missing, the lowest versions, and that nothing was changed, in its four parts", !!message && message.parts.join() === "fortress-title,fortress-missing,fortress-needs,fortress-safe"
    && message.text.includes("Object.hasOwn") && floor.every(v => message.text.includes(String(v))), message?.text);
  check("the app did not start: no shell, FortressBlocked is true, and the extras are still told", !!message && message.app === false && message.flag === true && message.caps && message.caps.xtb === true);

  // ---------------------------------------------------------------- 2b. without a thing of the core which Babel does not need
  // Babel cannot compile app.jsx without Object.hasOwn, so the walk above never reaches the guard of app.jsx; here everything else works,
  // app.jsx runs, and it must start nothing
  /** A load as a browser which lacks what `code` takes away: app.jsx has run, and the page is as the check left it. */
  async function blockedBy(phase, code) {
    state.phase = phase;
    await lacking(code);
    await send("Page.navigate", { url: base });
    const ran = await waitFor("typeof boot === 'function'", 25000, 100);
    await quiet(600);
    return { ran, ...(await js(`({ message: !!document.getElementById('fortress-blocked'), app: !!document.querySelector('.shell'), flag: window.FortressBlocked,
      title: document.querySelector('.fortress-title')?.textContent ?? '', text: document.getElementById('fortress-blocked')?.textContent ?? '', caps: window.FortressCaps })`)) };
  }
  const stays = (r, label) => r.ran && r.message && !r.app && r.flag === true && r.title === TITLE[lang] && r.text.includes(label)
    && floor.every(v => r.text.includes(String(v))) && Object.values(r.caps).every(v => v === true);
  const noBlob = await blockedBy("browser-core-babel", "delete Blob.prototype.text;");
  check("without Blob.text, which Babel does not need, app.jsx runs and starts nothing: the message stays, names it, and there is no shell", stays(noBlob, "Blob.text()"), noBlob);
  const noLightDark = await blockedBy("browser-css-light-dark", "{ const supports = CSS.supports.bind(CSS); CSS.supports = (...args) => args.join(' ').includes('light-dark(') ? false : supports(...args); }");
  check("where CSS.supports says no to light-dark( the message is there, in the browser's language, naming it, and the app is not started", stays(noLightDark, "light-dark()"), noLightDark);
  const noLayers = await blockedBy("browser-css-layers", "delete window.CSSLayerBlockRule;");
  check("without CSSLayerBlockRule the message is there, naming @layer, and the app is not started", stays(noLayers, "@layer"), noLayers);

  // ---------------------------------------------------------------- 3. without what the import unpacks with
  state.phase = "browser-xtb";
  await app("delete window.DecompressionStream;");
  check("without DecompressionStream the page is not blocked, and says in its caps that the import is off", !(await onMessage()) && (await caps()).xtb === false && (await caps()).prices === true);
  const noImport = await importPanel();
  check("the import panel holds a note and no field for a file", noImport?.field === false && noImport.note === true, noImport);
  check("the table says no for the import and yes for the rest", same(await table(), await expected([1, 0, 1, 1, 1, 1])), await table());

  // ---------------------------------------------------------------- 4. without what stops a download
  state.phase = "browser-any";
  await app("delete AbortSignal.any;");
  check("without AbortSignal.any the page is not blocked, and says in its caps that the download is off and the rates are on", !(await onMessage())
    && (await caps()).prices === false && (await caps()).rates === true);
  const noStop = await priceWindow();
  check("the price window says at once that downloading needs a newer browser, and its button is off", noStop.says === true
    && hasButton(noStop.buttons, await js("t('btn_prices_download')"), true), noStop);
  const anyRates = await ecbRates(true);
  check("the ECB rates work all the same: on, no sentence, and a press brings the rates of the service", anyRates.off === false && anyRates.says === false && anyRates.changed && anyRates.asked === 1, anyRates);
  check("the table says no for the download and yes for the rest", same(await table(), await expected([1, 1, 1, 0, 1, 1])), await table());

  // ---------------------------------------------------------------- 5. without a time limit for a request
  state.phase = "browser-timeout";
  await app("delete AbortSignal.timeout;");
  check("without AbortSignal.timeout the caps say that the rates and the download are off", !(await onMessage()) && (await caps()).rates === false && (await caps()).prices === false);
  const noLimit = await ecbRates(true);
  check("the ECB rates are off, the panel says why, and nothing was asked of the service", noLimit.off === true && noLimit.says === true && !noLimit.changed && noLimit.asked === 0, noLimit);
  const noLimitWindow = await priceWindow();
  check("the price window is off too", noLimitWindow.says === true && hasButton(noLimitWindow.buttons, await js("t('btn_prices_download')"), true), noLimitWindow);
  check("the table says no for the rates and the download", same(await table(), await expected([1, 1, 0, 0, 1, 1])), await table());

  // ---------------------------------------------------------------- 5b. the form of a purchase in the same browser
  // gold in the tab of the metals is a paper with quotes: with a time limit its form has the button of the price of a day; without one a sentence stands there
  state.phase = "browser-buy";
  const loggedBefore = errors.length, netBefore = net.length;
  await js(BUY_PAGE);
  await tab("Texts.categoryLabel(Store.get(), 'metals')");
  const noDay = await js(`({ button: !!buyBtn(t('btn_price_of_day')), says: buyP().textContent.includes(t('buy_price_by_hand')), cost: buyP().textContent.includes(t('search_cost', { perDay: 20 })) })`);
  check("without AbortSignal.timeout the form of a purchase has no button of the price of a day: a sentence says the price is typed, and the cost of a question is not told", noDay.button === false && noDay.says === true && noDay.cost === false, noDay);
  // the currency of the paper which the wallet lacks, as a paper found would have (the search is off here): the row of the rate, with its sentence and no button
  await js("delete Store.get().settings.fx.USD; buyMode('buy_mode_held'); true"); await quiet();
  await js("buyMode('buy_mode_bought'); true"); await quiet();
  const noRate = await js(`({ row: buyState().labels.includes(t('buy_rate_field', { currency: 'USD' })), button: !!buyBtn(t('btn_rate_fetch')), text: buyP().textContent })`);
  check("a currency the wallet lacks has its row for the rate, but no button to get it: the help says the rate is given, and the sentence of the rates says why", noRate.row === true && noRate.button === false
    && noRate.text.includes(await js("t('buy_rate_by_hand', { currency: 'USD' })")) && noRate.text.includes(await js("t('browser_rates_unsupported')")) && !noRate.text.includes(await js("t('buy_rate_help', { currency: 'USD' })")), noRate);
  check("the form of a purchase asked nothing of the network, and logged nothing", net.length === netBefore && errors.length === loggedBefore, [net.length - netBefore, errors.slice(loggedBefore)]);
  // the price typed by hand: the purchase is made as ever (the wallet is read again, with the currency it has)
  await app("delete AbortSignal.timeout;");
  await js(BUY_PAGE);
  await tab("Texts.categoryLabel(Store.get(), 'metals')");
  const had = await js("Store.get().transactions.length");
  await js("buyFill(t('buy_how_many'), ['1']); buyFill(t('buy_how_much'), ['2000']); true"); await quiet();
  await js("buyBtn(t('btn_buy_add')).click()"); await quiet(); await clear();
  const made = await js(`(() => { const d = Store.get(), x = d.transactions.at(-1); return { count: d.transactions.length, type: x?.type, asset: d.assets.find(a => a.id === x?.asset_id)?.ticker, quantity: x?.quantity, price: x?.price }; })()`);
  check("a purchase with the price typed by hand is made all the same: one more transaction, one gold at 2000, and the form is empty again", made.count === had + 1 && made.type === "buy" && made.asset === "XAU" && made.quantity === 1 && made.price === 2000
    && (await js("buyCtrls(t('buy_how_much'))[0].value")) === "", made);
  check("that purchase asked nothing of the network either, and the console is clean", net.length === netBefore && errors.length === loggedBefore, [net.length - netBefore, errors.slice(loggedBefore)]);

  // ---------------------------------------------------------------- 6. without the file picker
  state.phase = "browser-files";
  await app("delete window.showOpenFilePicker;");
  check("without the file picker the caps say that saving in place and remembering are off", !(await onMessage()) && (await caps()).files === false && (await caps()).remember === false
    && (await caps()).xtb === true);
  check("the table says no for saving in the file and for remembering it", same(await table(), await expected([0, 1, 1, 1, 0, 1])), await table());

  // ---------------------------------------------------------------- 6b. without the WebCrypto
  state.phase = "browser-crypto";
  await app('Object.defineProperty(Crypto.prototype, "subtle", { get: () => undefined, configurable: true });');
  check("without crypto.subtle the page is not blocked, and says in its caps that a sealed file cannot be opened, while the rest stays",
    !(await onMessage()) && (await caps()).crypto === false && (await caps()).files === true && (await caps()).prices === true);
  check("the table says no for a sealed file and yes for the rest", same(await table(), await expected([1, 1, 1, 1, 1, 0])), await table());
  await js(`LocalFile.open = async () => ({ name: 'sealed.json', text: ${q(SEALED)}, handle: null, stamp: null }); true`);
  const heldBefore = await js("WalletFile.serialize(Store.get())");
  await js("button(t('btn_file'), document.querySelector('.topbar, header')).click()"); await waitFor("!!dlg()"); await quiet();
  await js("button(t('btn_open_local'), dlg()).click()"); await quiet();
  const refusedSealed = await js("[...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent)");
  check("a sealed file opened in it is refused in one sentence of the page, and the wallet which was shown stays", refusedSealed.length === 1 && refusedSealed[0] === "err | " + await js("t('err_crypt_unavailable')")
    && await js("WalletFile.serialize(Store.get())") === heldBefore && await js("Store.state().source.kind") === "example", refusedSealed);
  check("and no window asks for a password which the browser could not use", !(await js("!!document.querySelector('.modal.unlock')")));
  await clear();

  // ---------------------------------------------------------------- back to a full browser
  state.phase = "browser-back";
  await app(null);
  check("a browser which has everything again: no message, every extra there, the table says yes in every row", !(await onMessage()) && same(await caps(), fullCaps) && same(await table(), await expected([1, 1, 1, 1, 1, 1])));
  check("none of it was sent to a service but the ECB rates which were pressed for", net.filter(x => !/^browser-ecb$/.test(x.phase) && x.given !== "probe").length === 0,
    net.filter(x => !/^browser-ecb$/.test(x.phase) && x.given !== "probe").map(x => `${x.phase}: ${x.url}`));
};
