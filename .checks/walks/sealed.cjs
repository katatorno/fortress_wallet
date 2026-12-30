// .checks/walks/sealed.cjs
//
// A file sealed with a password, opened in the page (scripts/Unlock.jsx). The files are made here with Crypt, sealed with made-up
// passwords at the fewest rounds a file is read with, and put in the browser's private folder, so that the page reads, writes and
// remembers them by its own code; only the file picker is stood in. The window asks by the file's name, the field has the focus, a
// wrong password is said under it and leaves the field as typed and selected, "Opening…" stands while the key is made, the recovery
// code takes the place of the password by the link and back, Escape and the close button give up and leave the wallet as it was to
// the byte, a click beside the window does not, two askings are one window, the message of a file opened with the code stands with a
// button which opens the change of the password, the padlock stands beside the name of a sealed file, the
// next save is an envelope, a file read again asks only for another key, the start of a page which remembers a sealed file asks
// over the empty page (and giving up shows the example with the button of that file), and the passwords are nowhere once the window
// is closed. Real mouse clicks and keys; at 1300 px, and the window also at 390 px, in both themes.

"use strict";

const { loadCore } = require("../../tools/wallet.cjs");

module.exports = async function walk(h) {
  const { lang, core, js, send, sleep, waitFor, quiet, check, see, mouseClick, resize, shot, base } = h;
  const q = JSON.stringify;
  const TX = (key, vars) => core.I18N.t(lang, key, vars);

  // ---------------------------------------------------------------- the files of the walk
  const { Crypt, WalletFile } = loadCore();
  const COST = { iterations: 220000 };
  const PW = "made-up pass phrase of the walk", PW2 = "another made-up phrase of the walk", BAD = "not the password at all";
  const PW_NEW = "a phrase set after the recovery code";
  const example = require("node:fs").readFileSync(require("node:path").join(h.app, "data", "wallet.example.json"), "utf8");
  const wallet = (note) => { const d = WalletFile.parse(example); d.strategy_notes = note; d.settings.language = lang; return WalletFile.serialize(d); };
  const one = await Crypt.create({ password: PW, again: PW, name: "mine.json" }, COST);
  const other = await Crypt.create({ password: PW2, again: PW2, name: "mine.json" }, COST);
  const SEALED = await Crypt.seal(one.ring, wallet("sealed one"));
  const SEALED_OTHER = await Crypt.seal(other.ring, wallet("sealed with another key"));
  const SEALED_REKEYED = await Crypt.seal(await Crypt.change(one.ring, { password: PW }, { password: PW2, again: PW2, name: "mine.json" }, COST), wallet("the password changed elsewhere"));
  const SEALED_NO_WALLET = await Crypt.seal(one.ring, '{"assets": 5}');
  const CODE_TYPED = one.recovery.toLowerCase().replace(/-/g, " ");

  // ---------------------------------------------------------------- what stands in the page
  /** The helpers of the walk, put in the page (again after each load of it). */
  const helpers = () => js(`window.box = () => [...document.querySelectorAll('.modal.unlock')].filter(m => !m.hidden && m.isConnected && m.opened).at(-1) ?? null;
    window.boxes = () => [...document.querySelectorAll('.modal.unlock')].filter(m => m.opened).length;
    window.dlg ??= () => [...document.querySelectorAll('.modal')].find(m => !m.hidden && m.isConnected); // the harness's, after a load of the walk's own
    window.fields = () => box() ? [...box().querySelectorAll('input')].filter(i => i.getBoundingClientRect().height > 0) : [];
    window.within = (scope, text) => scope ? [...scope.querySelectorAll('button')].find(b => b.textContent.trim().endsWith(text)) : null;
    window.wrongLine = () => { const w = box()?.querySelector('.unlock-error'); return w && !w.hidden ? w.textContent : null; };
    window.toastList = () => [...document.querySelectorAll('.alert')].filter(a => a.getBoundingClientRect().height > 0 && !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.put = async (name, text) => { const root = await navigator.storage.getDirectory(); const fh = await root.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(text); await w.close(); return true; };
    window.fileText = async (name) => (await (await (await navigator.storage.getDirectory()).getFileHandle(name)).getFile()).text();
    window.pick = async (name) => { const fh = await (await navigator.storage.getDirectory()).getFileHandle(name); window.showOpenFilePicker = async () => [fh]; return true; };
    window.now = () => ({ kind: Store.state().source.kind, name: Store.state().source.name, note: Store.get().strategy_notes, sealed: Store.state().sealed, status: Store.state().status });
    window.locks = () => [...document.querySelectorAll('.sealed-lock')].filter(l => !l.hidden && l.getBoundingClientRect().height > 0).length;
    true`);
  await helpers();
  const key = async (name, code, vk) => {
    for(const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: name, code, windowsVirtualKeyCode: vk, ...(type === "keyDown" && name === "Enter" ? { text: "\r" } : {}) });
    await quiet(200);
  };
  const enter = () => key("Enter", "Enter", 13), escape = () => key("Escape", "Escape", 27);
  const type = async (text) => { await send("Input.insertText", { text }); await quiet(150); };
  const opened = () => waitFor("!box()", 30000);
  const asked = () => waitFor("!!box()", 30000);
  const topButton = `[...document.querySelectorAll('header button, .topbar button')].find(b => b.textContent.trim().endsWith(${q(TX("btn_file"))}))`;
  const projectButton = (label) => `within(dlg(), ${q(label)})`;
  const setNew = `within(document.querySelector('.alerts'), ${q(TX("unlock_new_password"))})`;
  /** Whether a line of `toastList` is the message of a file opened with the recovery code, its button in it. */
  const told = (line) => line.startsWith("inf | " + TX("unlock_opened_code")) && line.endsWith(TX("unlock_new_password"));
  /** The Project window opened and its "Open a project" clicked; with a sealed file picked the password window follows. */
  const openFile = async () => {
    await mouseClick(topButton); await waitFor("!!dlg()", 5000); await quiet(400);
    await mouseClick(projectButton(TX("btn_open_local")));
  };
  const closeProject = () => js("(() => { const d = dlg(); if(d) d.querySelector('.modal-head button')?.click(); return true; })()").then(() => quiet(500));

  // ---------------------------------------------------------------- 1. the window
  await js(`put('mine.json', ${q(SEALED)})`);
  await js("pick('mine.json')");
  const before = await js("WalletFile.serialize(Store.get())");
  await openFile(); await asked(); await quiet(500);
  const w1 = await js(`({ title: box().querySelector('.modal-title').textContent, fields: fields().length, buttons: [...box().querySelectorAll('button')].map(b => b.textContent.trim()),
    label: box().querySelector('[tone="meta"]')?.textContent, focus: document.activeElement === fields()[0], kind: fields()[0]?.getAttribute('autocomplete'), masked: fields()[0].type === 'password' || fields()[0].classList.contains('masked') })`);
  see("1. the window", w1);
  check("1. a sealed file asks by one window: the file's name in its title, one field of the password, the button Open and under it the link to the recovery code, and nothing else",
    w1.title === TX("unlock_title", { name: "mine.json" }) && w1.fields === 1 && w1.buttons.length === 3 && w1.buttons[1].endsWith(TX("unlock_open")) && w1.buttons[2].endsWith(TX("unlock_use_code")) && w1.label === TX("unlock_password"), w1);
  check("1. the field has the focus, is hidden as typed and the browser is not asked to fill or keep it", w1.focus && w1.masked && w1.kind === "off", w1);
  await shot(`sealed-window-${lang}.png`);

  // ---------------------------------------------------------------- 2. a wrong password
  await type(BAD);
  await enter();
  await waitFor("wrongLine() !== null", 30000);
  const w2 = await js(`({ says: wrongLine(), value: fields()[0].value, sel: [fields()[0].selectionStart, fields()[0].selectionEnd], focus: document.activeElement === fields()[0], same: WalletFile.serialize(Store.get()) === ${q(before)} })`);
  check("2. a wrong password is said in one sentence under the field, which keeps what was typed, selected and with the focus, and the wallet and the file are untouched",
    w2.says === TX("err_crypt_wrong") && w2.value === BAD && w2.sel[0] === 0 && w2.sel[1] === BAD.length && w2.focus && w2.same && await js("fileText('mine.json')") === SEALED, w2);
  await shot(`sealed-wrong-${lang}.png`);
  await type(`${BAD} again`);
  await mouseClick(`within(box(), ${q(TX("unlock_open"))})`);
  await waitFor("wrongLine() !== null", 30000);
  const w2b = await js("({ says: wrongLine(), value: fields()[0].value, sel: [fields()[0].selectionStart, fields()[0].selectionEnd], focus: document.activeElement === fields()[0] })");
  check("2. the button Open tries it too, and after it the field has the focus again, with what was typed selected",
    w2b.says === TX("err_crypt_wrong") && w2b.value === `${BAD} again` && w2b.focus && w2b.sel[0] === 0 && w2b.sel[1] === w2b.value.length, w2b);

  // ---------------------------------------------------------------- 3. while the key is made, and the right password
  await js("(() => { window.realOpen = Crypt.open; window.tries = 0; Crypt.open = (...a) => { window.tries++; return new Promise(r => { window.release = r; }).then(() => realOpen(...a)); }; return true; })()");
  await type(PW); // typed over the selection
  await enter();
  const w3 = await js(`(() => { const b = within(box(), ${q(TX("unlock_open"))}); const s = box().querySelector('[role="status"]'); return { busy: b.disabled, spin: b.classList.contains('loading') || !!b.querySelector('.spin, .icon.spinning, [class*="spin"]'), says: s && !s.hidden ? s.textContent : null,
    link: within(box(), ${q(TX("unlock_use_code"))}).disabled, wrong: wrongLine() }; })()`);
  await enter(); // a second Enter while the first is being made
  check("3. while the password is tried the button is busy and off, the window says \"Opening…\", the link is off and the last refusal is gone, and a second Enter starts nothing",
    w3.busy && w3.says === TX("unlock_opening") && w3.link && w3.wrong === null && await js("window.tries") === 1, [w3, await js("window.tries")]);
  await js("window.keptField = fields()[0]; window.release(); true");
  await opened(); await quiet(600);
  await js("Crypt.open = window.realOpen; true");
  const w4 = await js(`({ now: now(), locks: locks(), aria: document.querySelector('header .sealed-lock, .topbar .sealed-lock')?.getAttribute('aria-label'), tip: document.querySelector('header .sealed-lock, .topbar .sealed-lock')?.getAttribute('data-tooltip'),
    project: !!dlg(), field: window.keptField.value, inDom: document.documentElement.innerHTML.includes(${q(PW)}) || [...document.querySelectorAll('input, textarea')].some(i => i.value.includes(${q(PW)})),
    stored: JSON.stringify([localStorage, sessionStorage]).includes(${q(PW)}), buttons: window.boxes() })`);
  see("3. opened", w4);
  check("3. with the right password the window closes and the file of the window Project is the open one, saved and sealed, and the Project window is gone",
    w4.now.kind === "local" && w4.now.name === "mine.json" && w4.now.note === "sealed one" && w4.now.sealed && w4.now.status === "saved" && !w4.project && w4.buttons === 0, w4);
  check("3. a padlock stands beside the name in the top bar, and says in a tooltip and to a screen reader that the file is encrypted with a password",
    w4.locks === 1 && w4.aria === TX("sealed_badge") && w4.tip === TX("sealed_badge"), w4);
  check("3. the password is nowhere once the window is closed: the field is emptied, no element holds it and the browser's storage has nothing of it", w4.field === "" && !w4.inDom && !w4.stored, w4);
  await shot(`sealed-open-${lang}.png`);

  // ---------------------------------------------------------------- 4. the next save is an envelope
  await js("(() => { Store.get().strategy_notes = 'saved after'; Store.changed(); return true; })()");
  await waitFor("Store.state().status === 'saved'", 10000); await quiet(400);
  const w5 = await js(`(async () => { const text = await fileText('mine.json'); return { sealed: Crypt.isSealed(text), readable: text.includes('saved after'), back: (await Crypt.open(text, { password: ${q(PW)} })).text.includes('saved after') }; })()`);
  check("4. a change is saved by itself into the file as an envelope which the password opens to it, with nothing of the wallet readable", w5.sealed && !w5.readable && w5.back, w5);

  // ---------------------------------------------------------------- 5. the eye, the recovery code
  await js(`put('mine.json', ${q(SEALED)})`);
  await openFile(); await asked(); await quiet(400);
  const eye = "box().querySelector('.input-group-btn')";
  const tipAt = () => js(`({ tip: ${eye}.getAttribute('data-tooltip'), masked: fields()[0].classList.contains('masked') || fields()[0].type === 'password' })`);
  const eye0 = await tipAt();
  await mouseClick(eye); const eye1 = await tipAt();
  await mouseClick(eye); const eye2 = await tipAt();
  check("5. the eye of the field is told in the page's language, shows the password and hides it", eye0.tip === TX("eye_show") && eye0.masked && eye1.tip === TX("eye_hide") && !eye1.masked && eye2.tip === TX("eye_show") && eye2.masked, [eye0, eye1, eye2]);
  await type("half a password");
  await mouseClick(`within(box(), ${q(TX("unlock_use_code"))})`);
  const code = await js(`({ fields: fields().length, value: fields()[0].value, focus: document.activeElement === fields()[0], off: fields()[0].getAttribute('autocomplete'), spell: fields()[0].getAttribute('spellcheck'), label: box().querySelector('[tone="meta"]').textContent,
    link: !!within(box(), ${q(TX("unlock_use_password"))}), hiddenValue: [...box().querySelectorAll('input')].map(i => i.value).join('') })`);
  check("5. the link puts the field of the recovery code in the place of the password's, with the focus, not filled or checked for spelling by the browser, empty; the typed password is gone",
    code.fields === 1 && code.value === "" && code.focus && code.off === "off" && code.spell === "false" && code.label === TX("unlock_code") && code.link && code.hiddenValue === "", code);
  await shot(`sealed-code-${lang}.png`);
  await type("half a code");
  await mouseClick(`within(box(), ${q(TX("unlock_use_password"))})`);
  const back = await js(`({ label: box().querySelector('[tone="meta"]').textContent, values: [...box().querySelectorAll('input')].map(i => i.value).join(''), focus: document.activeElement === fields()[0] })`);
  check("5. and back: the field of the password again, both emptied, with the focus", back.label === TX("unlock_password") && back.values === "" && back.focus, back);
  await mouseClick(`within(box(), ${q(TX("unlock_use_code"))})`);
  await js("Alert.clear()"); await quiet(500);
  await type(CODE_TYPED);
  await enter();
  await opened(); await quiet(600);
  const byCode = await js("({ now: now(), toasts: toastList(), boxes: boxes(), project: !!dlg() })");
  see("5. opened with the code", byCode);
  check("5. the recovery code, typed in small letters with spaces, opens the file, and then a message says it was opened by the code and where a new password is set",
    byCode.now.note === "sealed one" && byCode.now.sealed && byCode.toasts.some(told), byCode);
  check("5. the Enter which sends the code goes to the window alone: no second window asks and the window Project is closed", byCode.boxes === 0 && !byCode.project, byCode);
  await shot(`sealed-told-${lang}.png`);
  await resize(390, 900); await quiet(500);
  const narrow = await js("(() => { const r = document.querySelector('.alerts .alert').getBoundingClientRect(); return { left: r.left, right: r.right, page: document.documentElement.scrollWidth }; })()");
  check("5. at 390 px the message with its button fits the width", narrow.left >= 0 && narrow.right <= 390 && narrow.page <= 390, narrow);
  await shot(`sealed-told-phone-${lang}.png`);
  await resize(1300); await quiet(500);
  await sleep(11000);
  check("5. the message stands with its button until it is dismissed: it is still there after eleven seconds", (await js("toastList()")).some(told), await js("toastList()"));
  await mouseClick(setNew); await waitFor("!!dlg()", 8000); await quiet(600);
  const change = await js(`(() => { const field = dlg().querySelector('input:not([type=checkbox])'); return { title: dlg().querySelector('.modal-title').textContent, ticked: dlg().querySelector('input[type=checkbox]').checked,
    label: field.getAttribute('aria-label'), focus: document.activeElement === field, toasts: toastList() }; })()`);
  check("5. its button takes the message away and opens the window which changes the password, the box of the recovery code ticked and the cursor in its field",
    change.title === TX("seal_change_title") && change.ticked && change.label === TX("seal_code_title") && change.focus && !change.toasts.some(told), change);
  await type(CODE_TYPED);
  await js(`(() => { for(const i of [...dlg().querySelectorAll('input:not([type=checkbox])')].slice(1)) { i.value = ${q(PW_NEW)}; i.dispatchEvent(new Event('input', { bubbles: true })); } return true; })()`);
  await mouseClick(`within(dlg(), ${q(TX("seal_btn_change"))})`);
  await waitFor(`dlg().textContent.includes(${q(TX("seal_changed"))})`, 30000); await quiet(500);
  check("5. and in it the code which opened the file sets a new password", await js(`(async () => (await Crypt.open(await fileText('mine.json'), { password: ${q(PW_NEW)} })).text.includes('sealed one'))()`));
  await mouseClick(`within(dlg(), ${q(TX("btn_close"))})`); await waitFor("!dlg()", 5000); await quiet(500);
  /** The file sealed as at first and opened with its recovery code, which leaves the message standing. */
  const openByCode = async () => {
    await js(`put('mine.json', ${q(SEALED)})`);
    await openFile(); await asked(); await quiet(300);
    await mouseClick(`within(box(), ${q(TX("unlock_use_code"))})`);
    await type(CODE_TYPED); await enter(); await opened(); await quiet(600);
  };
  await openByCode();
  const was = (await js("toastList()")).some(told);
  await js(`put('second.json', ${q(SEALED_OTHER)})`);
  await js("pick('second.json')");
  await openFile(); await asked(); await quiet(300); await type(PW2); await enter(); await opened(); await quiet(800);
  const elsewhere = await js("({ name: now().name, toasts: toastList() })");
  check("5. another wallet opened takes the message away, one with a password too: the message would not be true of it", was && elsewhere.name === "second.json" && !elsewhere.toasts.some(told), [was, elsewhere]);
  await js("pick('mine.json')");
  await openByCode();
  const standing = (await js("toastList()")).some(told);
  await js("(() => { Store.unseal(); mountApp(); return true; })()"); await quiet(500);
  check("5. and so does taking the password off the file", standing && !(await js("toastList()")).some(told), await js("toastList()"));
  await js("(() => { openPasswordChange(mountedApp(), { withCode: true }); return true; })()"); await quiet(500);
  check("5. on a file with no password the window of the change does not open", !(await js("!!dlg()")));
  await waitFor("Store.state().status === 'saved'", 10000); await quiet(500);
  await js("Alert.clear()"); await quiet(500);
  await js(`put('mine.json', ${q(SEALED_NO_WALLET)})`);
  await openFile(); await asked(); await quiet(300);
  await mouseClick(`within(box(), ${q(TX("unlock_use_code"))})`);
  await type(CODE_TYPED); await enter(); await opened(); await quiet(600);
  const noWallet = await js("toastList()");
  await js("Alert.clear()"); await closeProject();
  await js(`put('mine.json', ${q(SEALED)})`);
  await openFile(); await asked(); await quiet(300);
  await type(PW); await enter(); await opened(); await quiet(600);
  const afterIt = await js("({ note: now().note, toasts: toastList() })");
  check("5. a code which opens a file that is no wallet says nothing of the code, neither then nor at the next opening by the password",
    noWallet.length === 1 && noWallet[0].startsWith("err | ") && afterIt.note === "sealed one" && afterIt.toasts.length === 0, [noWallet, afterIt]);

  // ---------------------------------------------------------------- 6. giving up
  const held = await js("WalletFile.serialize(Store.get())");
  const onDisk = await js("fileText('mine.json')");
  await openFile(); await asked(); await quiet(400);
  await type(PW);
  await js("window.keptField = fields()[0]; true");
  await escape();
  await waitFor("!box()", 5000); await quiet(500);
  const esc = await js(`({ box: !!box(), project: !!dlg(), same: WalletFile.serialize(Store.get()) === ${q(held)}, toasts: toastList(), field: window.keptField.value })`);
  check("6. Escape gives up: the window closes, the wallet and the file are as they were to the byte, nothing is said, the field is emptied and the window Project stays",
    !esc.box && esc.project && esc.same && esc.toasts.length === 0 && esc.field === "" && await js("fileText('mine.json')") === onDisk, esc);
  await mouseClick(projectButton(TX("btn_open_local"))); await asked(); await quiet(400);
  await type(PW);
  await mouseClick("box().querySelector('.modal-head button')");
  await waitFor("!box()", 5000); await quiet(500);
  check("6. the close button gives up too", !(await js("!!box()")) && await js(`WalletFile.serialize(Store.get()) === ${q(held)}`) && await js("!!dlg()"));
  await mouseClick(projectButton(TX("btn_open_local"))); await asked(); await quiet(400);
  await type(PW);
  for(const t of ["mouseMoved", "mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type: t, x: 8, y: 500, button: "left", clickCount: 1 });
  await quiet(400);
  check("6. a click beside the window does not give up, and what was typed is kept", await js("!!box()") && await js("fields()[0].value") === PW);
  await escape(); await waitFor("!box()", 5000); await quiet(400);
  await closeProject();

  // ---------------------------------------------------------------- 7. two askings at once
  await js("(() => { window.results = []; Store.openLocal().then(r => results.push(['first', r]), e => results.push(['first', e.key])); Store.openLocal().then(r => results.push(['second', r]), e => results.push(['second', e.key])); return true; })()");
  await asked(); await quiet(600);
  const two = await js("({ boxes: boxes(), results: window.results })");
  await type(PW); await enter();
  await opened(); await quiet(500);
  const twoDone = await js("window.results");
  check("7. two askings at once are one window, which answers the later: the earlier is told it was given up and changes nothing",
    two.boxes === 1 && two.results.length === 1 && two.results[0][0] === "first" && two.results[0][1] === false && twoDone.length === 2 && twoDone[1][1] === true, [two, twoDone]);
  await js("(() => { window.realOpen = Crypt.open; Crypt.open = (...a) => new Promise(r => { window.release = r; }).then(() => realOpen(...a)).finally(() => { window.tried = true; }); window.results = []; Store.openLocal().then(r => results.push(['first', r])); return true; })()");
  await asked(); await quiet(400);
  await type(PW); await enter(); // the first is being tried when the second asking comes
  await js("(() => { Store.openLocal().then(r => results.push(['second', r])); return true; })()");
  await waitFor("results.length === 1", 10000); await quiet(300);
  await js("Crypt.open = window.realOpen; window.release(); true");
  await waitFor("window.tried === true", 60000); await quiet(600); // the answer itself, however long the key takes on a busy computer
  const late = await js("({ box: !!box(), results: window.results, value: fields()[0]?.value })");
  check("7. an answer to the earlier asking which comes after the later took its place neither closes nor answers that one",
    late.box && late.results.length === 1 && late.value === "", late);
  await escape(); await waitFor("!box()", 5000); await quiet(400);

  // ---------------------------------------------------------------- 8. read again
  await js(`put('mine.json', ${q(SEALED_REKEYED)})`);
  await js("(() => { Store.get().strategy_notes = 'mine'; Store.changed(); return true; })()");
  await waitFor("Store.state().status === 'conflict'", 10000); await quiet(500);
  const conflict = await js("({ lockInBanner: !!document.querySelector('.banner-slot .sealed-lock'), locks: locks() })");
  check("8. a sealed file changed elsewhere has the padlock in the banner of the conflict too", conflict.lockInBanner && conflict.locks === 2, conflict);
  const readAgain = async () => {
    await mouseClick(`within(document.querySelector('.banner-slot'), ${q(TX("btn_reload_disk"))})`); await quiet(500);
    await mouseClick("document.querySelector('.alert .alert-confirm')"); await quiet(700);
  };
  await readAgain();
  const again = await js("({ box: !!box(), now: now() })");
  check("8. read again, a file of the same key asks for nothing, even with its password changed elsewhere", !again.box && again.now.note === "the password changed elsewhere" && again.now.sealed, again);
  await js(`put('mine.json', ${q(SEALED_OTHER)})`);
  await js("(() => { Store.get().strategy_notes = 'mine again'; Store.changed(); return true; })()");
  await waitFor("Store.state().status === 'conflict'", 10000); await quiet(500);
  await js("Alert.clear()"); await quiet(400);
  await readAgain();
  await asked(); await quiet(400);
  await type(PW2);
  await mouseClick(`within(box(), ${q(TX("unlock_open"))})`);
  await opened(); await quiet(600);
  check("8. and one sealed with another key asks for its password, which the button Open takes", await js("now().note") === "sealed with another key");
  await js("Alert.clear()"); await quiet(400);
  await js(`put('plain.json', ${q(wallet("plain"))})`);
  await js("pick('plain.json')");
  await openFile(); await quiet(800);
  check("8. a plain file opened after a sealed one asks for nothing and has no padlock", !(await js("!!box()")) && await js("now().note") === "plain" && await js("locks()") === 0);
  await js(`put('new.json', ${q(SEALED.replace('"version": 1', '"version": 2'))})`);
  await js("pick('new.json')");
  await js("Alert.clear()"); await quiet(300);
  await openFile(); await quiet(800);
  const newer = await js("({ box: !!box(), note: now().note, toasts: toastList() })");
  check("8. a sealed file of a newer version is refused with its reason and no window asks for a password, the wallet staying",
    !newer.box && newer.note === "plain" && newer.toasts.length === 1 && newer.toasts[0] === "err | " + TX("err_crypt_newer"), newer);
  await js("Alert.clear()"); await closeProject();
  await js(`put('mine.json', ${q(SEALED)})`);
  await js("pick('mine.json')");
  await openFile(); await asked(); await quiet(300); await type(PW); await enter(); await opened(); await quiet(600);
  await js("(() => { window.realWrite = LocalFile.write; window.releaseWrite = null; LocalFile.write = async (...a) => { await new Promise(r => { window.releaseWrite = r; }); return realWrite(...a); }; return true; })()");
  await js("(() => { Store.get().strategy_notes = 'on its way'; Store.changed(); window.held = Store.get(); return true; })()");
  await waitFor("!!window.releaseWrite", 10000); // the autosave waits on the disk
  await js("pick('mine.json')"); // the picker gives a new handle of the same file
  await openFile(); await quiet(300);
  await mouseClick("document.querySelector('.alert .alert-confirm')"); // yes to what would be lost: the change is on its way
  await asked(); await quiet(300); await type(PW); await enter();
  await quiet(2500);
  const early = await js("Store.get() !== window.held");
  await js("LocalFile.write = window.realWrite; window.releaseWrite(); true");
  await waitFor("Store.get() !== window.held", 30000); await quiet(800);
  const after = await js("now()");
  check("8. the same file picked again while the page is writing it is waited for, and opened with what was written",
    !early && after.note === "on its way" && after.sealed && after.status === "saved" && await js(`(async () => (await Crypt.open(await fileText('mine.json'), { password: ${q(PW)} })).text.includes('on its way'))()`), [early, after]);
  await closeProject();
  await js(`put('mine.json', ${q(SEALED)})`);

  // ---------------------------------------------------------------- 9. the start of a page which remembers a sealed file
  const inBrowser = await send("Page.addScriptToEvaluateOnNewDocument", { source: `Object.defineProperty(Navigator.prototype, "language", { get: () => ${q(lang)}, configurable: true });` });
  await js("(async () => Remember.keepFile(await (await navigator.storage.getDirectory()).getFileHandle('mine.json')))()");
  /** The page loaded as a person loads it: what it asks at its start, the app not yet there. */
  const load = async () => {
    await send("Page.navigate", { url: base });
    await waitFor("!!document.querySelector('.modal.unlock')", 30000); await quiet(500);
    await helpers();
  };
  await load();
  const start = await js(`({ title: box().querySelector('.modal-title').textContent, app: !!document.querySelector('.shell'), spinner: !!document.querySelector('.boot .spinner, .boot > *'), focus: document.activeElement === fields()[0] })`);
  see("9. the start", start);
  check("9. at the start the window asks over the empty page, in the language of the browser, with the focus in the field", start.title === TX("unlock_title", { name: "mine.json" }) && !start.app && !start.spinner && start.focus, start);
  await shot(`sealed-start-${lang}.png`);
  await escape();
  await waitFor("!!document.querySelector('.shell')", 30000); await quiet(800);
  await helpers();
  const gaveUp = await js(`({ now: now(), box: !!box(), banner: !!within(document.querySelector('.banner-slot'), ${q(TX("btn_open_remembered", { name: "mine.json" }))}), toasts: toastList(), locks: locks() })`);
  check("9. given up at the start, the example is shown with the banner's button of that file, with no message and no padlock", gaveUp.now.kind === "example" && !gaveUp.box && gaveUp.banner && gaveUp.toasts.length === 0 && gaveUp.locks === 0, gaveUp);
  await mouseClick(`within(document.querySelector('.banner-slot'), ${q(TX("btn_open_remembered", { name: "mine.json" }))})`);
  await asked(); await quiet(400);
  await type(PW); await enter(); await opened(); await quiet(600);
  check("9. the button opens it by the same window", await js("now().note") === "sealed one" && await js("now().kind") === "local");
  await load();
  await mouseClick(`within(box(), ${q(TX("unlock_use_code"))})`);
  await type(CODE_TYPED); await enter();
  await waitFor("!!document.querySelector('.shell')", 30000); await quiet(1000);
  await helpers();
  const startCode = await js("({ now: now(), toasts: toastList(), locks: locks() })");
  check("9. with the recovery code at the start the file is opened and the app says so once it is up", startCode.now.note === "sealed one" && startCode.locks === 1 && startCode.toasts.some(told), startCode);
  await mouseClick(setNew); await waitFor("!!dlg()", 8000); await quiet(600);
  check("9. and the button of that message opens the change of the password there too, in the app which came up after it", await js("dlg()?.querySelector('input[type=checkbox]').checked === true"));
  await escape(); await waitFor("!dlg()", 5000); await quiet(400);
  await load();
  await type(PW); await enter();
  await waitFor("!!document.querySelector('.shell')", 30000); await quiet(1000);
  await helpers();
  check("9. and with the password, with no window left and no message", await js("now().note") === "sealed one" && !(await js("!!box()")) && (await js("toastList()")).length === 0);

  // ---------------------------------------------------------------- 10. a phone, both themes
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: inBrowser.result.identifier });
  await resize(390, 900);
  await js("pick('mine.json')");
  for(const theme of ["light", "dark"]) {
    await js(`Theme.set(${q(theme)}); true`);
    await js("(() => { window.results = []; Store.openLocal().then(r => results.push(r)); return true; })()");
    await asked(); await quiet(600);
    const fit = await js(`(() => { const d = box().querySelector('.modal-dialog').getBoundingClientRect(); return { left: d.left, right: d.right, page: document.documentElement.scrollWidth,
      seen: [...box().querySelectorAll('button, input')].filter(e => e.getBoundingClientRect().height > 0).every(e => { const r = e.getBoundingClientRect(); return r.left >= d.left && r.right <= d.right; }) }; })()`);
    check(`10. at 390 px in the ${theme} theme the window fits the width, with its field and buttons inside it, and the page does not scroll sideways`, fit.left >= 0 && fit.right <= 390 && fit.seen && fit.page <= 390, fit);
    await shot(`sealed-phone-${theme}-${lang}.png`);
    await escape(); await waitFor("!box()", 5000); await quiet(400);
  }
  await resize(1300);
  await js("Theme.set('system'); Remember.forgetFile()");
};
