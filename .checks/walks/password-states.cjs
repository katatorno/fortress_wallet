// .checks/walks/password-states.cjs
//
// A part of the walk `password`: the example, a project in no file yet, a browser without WebCrypto and a file the page cannot write into (the
// encrypted file is downloaded at once), the window at 1300 and at 390 px in both themes, the keys (the cursor, Tab, Enter, Escape), and no password
// and no code left in the page, the stores or the cookies.
// A download which the browser blocks is told as a failure.
// Passwords and codes are made up. What the parts stand on is `.checks/password-page.cjs`.

"use strict";

const { passwordKit } = require("../password-page.cjs");

module.exports = async function walk(h) {
  const { js, send, waitFor, quiet, check, see, shot, resize, reload } = h;
  const { Crypt } = h.core;
  const q = JSON.stringify;
  const kit = await passwordKit(h);
  const { lang, NAME, PW1, PW2, PW3, plain, PAGE, open, onPanel, tab, idle, press, T, dlgOpen, notes, type, state, sealed, diskText, same, R, closeAnswer, waitGone, FAILED, GENERATE, tail, panelText, panelButtons, beware, change, off, sealNow, another, duringSave, otherIntact, pressKey, enable } = kit;

  // ---------------------------------------------------------------- 9. the example, a project in no file, a browser without WebCrypto, a file the page cannot write into
  await js("Store.unsaved = () => false; true"); await reload(); await js(PAGE); await tab();
  check("9. the example is not encrypted: the sentence says so and there is no button", (await panelText()).includes(await T("seal_state_example")) && (await panelButtons()).length === 0);
  await shot(`password-${lang}-9a-example.png`);
  await js("Store.openNew(Start.fresh(Texts.lang(Store.get()), ['equities'], 'EUR', [])); mountApp(); true"); await quiet(300); await tab();
  check("9. a project which is in no file yet says to save it first, and has no button", (await panelText()).includes(await T("seal_state_new")) && (await panelButtons()).length === 0);
  await open(plain()); await js("window.FortressCaps = { ...(window.FortressCaps || {}), crypto: false }; mountApp(); true"); await quiet(300); await tab();
  check("9. a browser without WebCrypto gets the one sentence of it and no button", (await panelText()).includes(await T("seal_state_no_crypto")) && (await panelButtons()).length === 0);
  await shot(`password-${lang}-9b-no-crypto.png`);
  await open(plain(), { handle: false }); await tab();
  await js("disk.failDownload = true; true");
  await enable(PW1, { close: false });
  const blocked = { notes: await notes(), text: await js("dlgText()"), state: await state() };
  check("9. a download of the encrypted file which the browser blocks is said at the step, the window does not say that the file is encrypted, and the Store is plain again",
    blocked.notes.some(n => n.startsWith(FAILED)) && !blocked.text.includes(await T("seal_done_download")) && !blocked.state.sealed && !blocked.state.ring, blocked);
  await h.mouseClick("cross()"); await closeAnswer(true); await waitGone();
  await js("disk.failDownload = false; true");
  let at3 = null;
  await enable(PW1, { close: false, atConfirm: async () => { at3 = { text: await js("dlgText()"), copy: await js(`!!button(${q(await T("seal_btn_plain_copy"))}, dlg())`) }; } });
  check("9. for a file the page cannot write into the third step has no sentence of overwriting and no button of a plain copy: the old file stays where it is", !!at3 && !at3.text.includes(await T("seal_overwrite_help")) && at3.copy === false, at3);
  const got = (await js("disk.downloads")).filter(d => sealed(d.text)).at(-1);
  check("9. a file the page cannot write into is downloaded at once, encrypted, and the window says that this file is the right one now",
    !!got && sealed(got.text) && (await js("dlgText()")).includes(await T("seal_done_download")) && await Crypt.open(got.text, { password: PW1 }).then(() => true, () => false));
  await shot(`password-${lang}-9c-downloaded.png`);
  await js("press(t('btn_close'))"); await waitGone();

  // ---------------------------------------------------------------- 10. two widths, both themes, the keys
  await open(plain()); await tab();
  for(const theme of ["light", "dark"]) for(const width of [1300, 390]) {
    await js(`Theme.set(${q(theme)}); true`); await resize(width, width < 700 ? 900 : 1050); await quiet(300);
    await onPanel("seal_btn_on"); await dlgOpen();
    await type(0, PW1); await type(1, PW1);
    await js("press(t('seal_pw_generate'))"); await quiet(150);
    const box = () => js(`(() => { const d = dlg().querySelector('.modal-dialog'); const r = d.getBoundingClientRect(); const out = [...d.querySelectorAll('*')].filter(e => shown(e) && e.getBoundingClientRect().right > r.right + 1 && !e.closest('.modal-body[scroll]')).map(e => e.tagName + '.' + e.className).slice(0, 5);
      return { fits: r.left >= 0 && r.right <= window.innerWidth + 1, out, scroll: document.documentElement.scrollWidth <= window.innerWidth }; })()`);
    const one = await box();
    check(`10. the first step at ${width} px in the ${theme} theme stands inside the page and nothing in it is wider than the window`, one.fits && one.out.length === 0 && one.scroll, one);
    await shot(`password-${lang}-${theme}-${width}-first.png`);
    await js("press(t('btn_next'))");
    await waitFor("!!dlg()?.querySelector('.seal-code')", 30000, 100); await quiet(200);
    const two = await box();
    check(`10. the second step at ${width} px in the ${theme} theme: the eight groups of the code are all in sight and the window fits`, two.fits && two.out.length === 0 && two.scroll
      && await js("[...dlg().querySelectorAll('.seal-code span')].every(s => shown(s) && s.getBoundingClientRect().right <= window.innerWidth)"), two);
    await shot(`password-${lang}-${theme}-${width}-code.png`);
    await h.mouseClick("cross()"); await closeAnswer(true); await waitGone();
  }
  await js(`Theme.set('light'); true`); await resize(1300, 1050); await quiet(300);

  // the keys: the cursor in the first field, Enter in the last field goes on, Escape at the first step closes without a question, Enter at the third step encrypts
  await onPanel("seal_btn_on"); await dlgOpen();
  await waitFor("document.activeElement === fields()[0]", 3000, 50);
  check("10. the cursor is in the first field when the window opens", await js("document.activeElement === fields()[0]"));
  await send("Input.insertText", { text: PW2 }); await pressKey("Tab", "Tab", 9);
  check("10. Tab goes from the first field to the second", await js("document.activeElement === fields()[1]"));
  await send("Input.insertText", { text: PW2 });
  await pressKey("Enter", "Enter", 13, "\r");
  await waitFor("!!dlg()?.querySelector('.seal-code')", 30000, 100); await idle();
  const code6 = await js("codeNow()");
  check("10. Enter in the second field goes on to the code, as the button does", /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(code6));
  await press(await T("btn_next"));
  await waitFor("document.activeElement === fields()[0]", 3000, 50);
  await send("Input.insertText", { text: tail(code6) });
  await pressKey("Enter", "Enter", 13, "\r");
  await waitFor("!!dlg()?.textContent.includes(t('seal_done'))", 30000, 100); await idle();
  check("10. Enter at the third step encrypts, as the button does", sealed(await diskText()) && (await js("dlgText()")).includes(await T("seal_done")));
  await pressKey("Escape", "Escape", 27); await waitGone();
  check("10. Escape closes the finished window without a question", await js("gone()") && (await js("asking().length")) === 0);
  await off();
  check("10. the cursor is in the field of the window of switching off when it opens", await dlgOpen() && await waitFor("document.activeElement === fields()[0]", 3000, 50));
  await pressKey("Escape", "Escape", 27); await waitGone();
  check("10. Escape at the window of switching off closes it without a question, and the file stays encrypted", await js("gone()") && sealed(await diskText()));
  check("10. and no password and no code are left in the page, the stores or the cookies", (await js(`leaks(${q([PW1, PW2, PW3, code6, code6.replace(/-/g, "")])}).length`)) === 0);};
