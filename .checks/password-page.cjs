// .checks/password-page.cjs
//
// What the walks of the password of the file (`password-enable`, `password-change`, `password-states`) stand on, written once: a made-up
// disk behind the stubs of `LocalFile` (the file, its stamp, a write which can fail, the downloads, the clipboard), the functions of the page
// they call (the windows of Password.jsx, the toasts which ask, what is left of a secret), and the moves a person makes, by the words of the
// page: open the panel, type in a field, press a button, answer a question, walk the window which switches the encryption on.
// Passwords and codes are made up.

"use strict";

const fs = require("node:fs");
const path = require("node:path");

/**
 * The kit of a walk of the password, on the page `h` (what `harness.open` gives).
 * @param {object} h
 * @returns {Promise<object>} the constants, the functions of the page and the moves, as the walks destructure them
 */
async function passwordKit(h) {
  const { lang, core, js, send, sleep, waitFor, quiet, reload } = h;
  const q = JSON.stringify;
  const { Crypt } = core;
  const NAME = "my-wallet-file-2026.json";
  const PW1 = "first made-up pass phrase 2026", PW2 = "second made-up pass phrase 2027", PW3 = "third made-up pass phrase 2028";

  /** The example wallet in the language of the walk, as the text of a file. */
  function plain() {
    const d = JSON.parse(fs.readFileSync(path.join(h.app, "data", "wallet.example.json"), "utf8"));
    d.settings.language = lang;
    return JSON.stringify(d, null, 2);
  }

  const PAGE = `(() => {
    window.stampOf = () => ({ modified: disk.modified, size: disk.text.length });
    LocalFile.permit = async () => true;
    LocalFile.stamp = async () => stampOf();
    LocalFile.write = async (h, text) => { if(disk.during) { const during = disk.during; disk.during = null; await during(); } if(disk.gate) { disk.waiting = true; await disk.gate; disk.waiting = false; } if(disk.fail) throw new Error('disk full'); disk.text = text; disk.modified++; disk.writes++; return stampOf(); };
    LocalFile.download = (text, name, type) => { if(disk.failDownload) throw new Error('the browser blocked the download'); disk.downloads.push({ text, name, type }); };
    window.clipFails = false; window.clip = null;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { if(clipFails) throw new Error('refused'); window.clip = text; } } });
    window.openFile = async (name, handle) => {
      LocalFile.open = async () => ({ name, text: disk.text, handle: handle ? { name } : null, stamp: handle ? stampOf() : null });
      const ok = await Store.openLocal(); mountApp(); return ok;
    };
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.panels = () => [...document.querySelectorAll('.view .panel')].map(p => p.querySelector('.panel-title')?.textContent.trim());
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title);
    window.fields = () => [...dlg().querySelectorAll('.modal-body input:not([type=checkbox])')];
    window.setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
    window.press = (label) => { const b = button(label, dlg()); if(!b) throw new Error('no button ' + label); b.click(); };
    window.cross = () => dlg().querySelector('.modal-head button');
    window.notesIn = (i) => [...dlg().querySelector('.modal-body > stack').children[i].querySelectorAll('.note')].map(n => (n.querySelector('stack') || n).textContent.trim());
    window.noteTexts = () => [...dlg().querySelectorAll('.note')].map(n => (n.querySelector('stack') || n).textContent.trim());
    window.codeNow = () => [...dlg().querySelectorAll('.seal-code span')].map(s => s.textContent).join('-');
    window.asking = () => [...document.querySelectorAll('.alert.show[role=alertdialog]')].map(a => a.querySelector('.alert-msg').textContent);
    window.answer = (yes) => { const a = document.querySelector('.alert.show[role=alertdialog]'); a.querySelector(yes ? '.alert-confirm' : '.alert-close').click(); };
    window.idle = () => { const d = dlg(); return !!d && ![...d.querySelectorAll('.modal-foot button, .modal-head button')].some(b => b.disabled); };
    window.gone = () => ![...document.querySelectorAll('.modal')].some(m => m.isConnected);
    window.eyes = () => [...dlg().querySelectorAll('.input-group-btn')].map(b => b.getAttribute('data-tooltip'));
    window.leaks = (secrets) => {
      const hay = [document.documentElement.outerHTML, ...[...document.querySelectorAll('input,textarea')].map(i => i.value), JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage }), document.cookie].join('\\n');
      return secrets.filter(s => s && hay.includes(s));
    };
    true;
  })()`;

  const open = async (text, { name = NAME, handle = true } = {}) => {
    await js("Store.unsaved = () => false; true"); // a project begun in the page is unsaved, and the page would ask before it was left
    await reload();
    await js(`window.disk = { text: ${q(text)}, modified: 1, writes: 0, fail: false, downloads: [] }; true`);
    await js(PAGE);
    if(name) await js(`openFile(${q(name)}, ${handle})`);
    await quiet();
  };
  const onPanel = (key) => js(`[...panelOf(t('seal_title')).querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t(${q(key)}))).click()`);
  const tab = async () => { if(!await js("openTab(t('tab_privacy'))")) throw new Error("no tab of data and privacy"); await quiet(); };
  const idle = async () => { await waitFor("idle()", 60000, 60); await quiet(150); };
  const press = async (label) => { await js(`press(${q(label)})`); await idle(); };
  const T = (key, vars) => js(`t(${q(key)}, ${q(vars || {})})`);
  const dlgOpen = () => waitFor("!!dlg() && dlg().contains(document.activeElement)", 8000, 50); // the window is open when the cursor is in it
  const notes = () => js("noteTexts()");
  const type = (index, value) => js(`setVal(fields()[${index}], ${q(value)}); true`);
  const state = () => js("({ sealed: !!Store.state().sealed, ring: !!Store.ring(), writes: disk.writes, size: disk.text.length })");
  const sealed = (text) => Crypt.isSealed(text);
  const diskText = () => js("disk.text");
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** What is said of a refusal key in the walk's language, with the minimum of the rules. */
  const R = (key) => T(key, { min: 16 });
  const closeAnswer = async (yes) => { await waitFor("asking().length > 0", 4000, 50); await js(`answer(${yes})`); await quiet(200); };
  const waitGone = () => waitFor("gone()", 8000, 60);
  const cuts = (code) => code.split("-");
  /** The end of a code, as the third step asks for it: the last two groups. */
  const FAILED = (await T("seal_failed", { reason: "" })).trim();
  const GENERATE = await T("seal_pw_generate");
  const tail = (code) => cuts(code).slice(-2).join("-");


  const panelText = () => js(`panelOf(t('seal_title')).textContent`);
  const panelButtons = () => js(`[...panelOf(t('seal_title')).querySelectorAll('button')].map(b => b.textContent.trim())`);
  const beware = () => js(`panelOf(t('privacy_beware_title')).textContent`);
  const change = () => onPanel("seal_btn_change");
  const off = () => onPanel("seal_btn_off");
  /** A file sealed by the page itself (the windows are not walked), and saved. */
  const sealNow = (password) => js(`(async () => { const made = await Crypt.create({ password: ${q(password)}, again: ${q(password)}, name: Store.state().source.name }); Store.sealWith(made.ring); return await Store.save(); })()`);
  /** Another wallet opened (a new project, in no file), as a person opens one under a window. */
  const another = () => js("Store.openNew(Start.fresh(Texts.lang(Store.get()), ['equities'], 'EUR', [])); mountApp(); true");
  /** A write which meets another wallet: during the next write a sealed wallet (made cheap) is opened in the Store, and the write fails. */
  const duringSave = (password) => js(`disk.during = async () => { Store.openNew(Start.fresh(Texts.lang(Store.get()), ['equities'], 'EUR', [])); const made = await Crypt.create({ password: ${q(password)}, again: ${q(password)}, name: 'other.json' }, { iterations: 220000 }); window.ringOther = made.ring; Store.sealWith(made.ring); mountApp(); }; disk.fail = true; true`);
  /** Whether the wallet opened during a write is as it was made: sealed with the ring it was given, which nothing took off or changed. */
  const otherIntact = () => js("!!window.ringOther && Store.ring() === window.ringOther && Store.state().sealed === true");
  /** A key pressed as the browser gets it, Enter and Escape, Tab. */
  const pressKey = async (key, code, vk, text) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) }); await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }); await sleep(60); };
  /** The window which switches the encryption on, walked through as a person does, and the recovery code it showed; `close` false leaves its last message open. */
  const enable = async (password, { close = true, atConfirm = null } = {}) => {
    await onPanel("seal_btn_on"); await dlgOpen();
    await type(0, password); await type(1, password);
    await press(await T("btn_next"));
    await waitFor("!!dlg()?.querySelector('.seal-code')", 30000, 100);
    const code = await js("codeNow()");
    await press(await T("btn_next"));
    await type(0, tail(code));
    if(atConfirm) await atConfirm();
    await press(await T("seal_btn_encrypt"));
    if(close) { await js("press(t('btn_close'))"); await waitGone(); }
    return code;
  };

  return { lang, q, Crypt, NAME, PW1, PW2, PW3, plain, PAGE, open, onPanel, tab, idle, press, T, dlgOpen, notes, type, state, sealed, diskText, same, R, closeAnswer, waitGone, FAILED, GENERATE, tail, panelText, panelButtons, beware, change, off, sealNow, another, duringSave, otherIntact, pressKey, enable };
}

module.exports = { passwordKit };
