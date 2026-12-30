// .checks/walks/password-enable.cjs
//
// A part of the walk `password` (the password of the wallet file in Data & privacy, Password.jsx): the panel and where it stands, the three
// steps which switch the encryption on, the refusals of the logic at the field they belong to, the generated password, the code shown once,
// closing the window at each step (a question at the second and the third, none at the first, nothing changed whichever way it closes, nothing
// left of a secret), a wrong code typed back, a save which fails (the wallet goes back to plain and the file is as it was), another wallet
// opened under the window, the clipboard cleared a minute after a copy, and the file written, read by Node's own copy of the logic
// with the password and with the code.
// Passwords and codes are made up. What the parts stand on is `.checks/password-page.cjs`.

"use strict";

const { passwordKit } = require("../password-page.cjs");

module.exports = async function walk(h) {
  const { js, send, waitFor, quiet, check, see, shot, resize, reload } = h;
  const { Crypt } = h.core;
  const q = JSON.stringify;
  const kit = await passwordKit(h);
  const { lang, NAME, PW1, PW2, PW3, plain, PAGE, open, onPanel, tab, idle, press, T, dlgOpen, notes, type, state, sealed, diskText, same, R, closeAnswer, waitGone, FAILED, GENERATE, tail, panelText, panelButtons, beware, change, off, sealNow, another, duringSave, otherIntact, pressKey, enable } = kit;

  /** From now on what the page sets to happen in a minute is held, not timed: the taking back of the clipboard is such a thing. */
  const holdTheMinute = () => js("window.realTimer = window.setTimeout; window.minute = []; window.setTimeout = (fn, ms, ...rest) => ms === 60000 ? minute.push(fn) : realTimer(fn, ms, ...rest); true");
  /** What was held is made to happen now, with the page said to have the focus (it takes nothing back without), and the clipboard is what is left. */
  const afterTheMinute = async () => {
    await js("(async () => { window.setTimeout = realTimer; document.hasFocus = () => true; for(const fn of minute) await fn(); delete document.hasFocus; return true; })()");
    await quiet(300);
    return js("window.clip");
  };

  // ---------------------------------------------------------------- 1. the panel: where it stands, what it says, in which states
  await open(plain());
  await tab();
  const titles = await js("panels()");
  const at = titles.indexOf(await T("seal_title"));
  check("1. the panel of the file password comes right after 'How it works'", at > 0 && titles[at - 1] === await T("privacy_how_title"), titles);
  check("1. a plain file says so in one sentence and offers one button, to encrypt it", (await panelText()).includes(await T("seal_state_off"))
    && (await panelButtons()).length === 1 && (await panelButtons())[0].endsWith(await T("seal_btn_on")), await panelButtons());
  check("1. what the page says of the file in 'Good to know' is true of a plain one: it is not encrypted unless the password is on", (await beware()).includes(await T("privacy_beware_plain")));
  await shot(`password-${lang}-0-panel.png`);

  // ---------------------------------------------------------------- 2. switching on: the refusals of the logic, at the field
  const before = await state();
  await onPanel("seal_btn_on");
  check("2. the button opens the window of the first step, with two fields for the password, the button which makes one, and the advice", await dlgOpen()
    && (await js("fields().length")) === 2 && (await js("dlgText()")).includes(await T("seal_pw_advice")) && (await js("dlgButtons()")).some(b => b.endsWith(GENERATE)), await js("dlgButtons()"));
  check("2. the eye of each password field is told in the page's language", same(await js("eyes()"), [await T("eye_show"), await T("eye_show")]), await js("eyes()"));
  check("2. the first field has the cursor, and nothing of the step is a field of a form a browser would offer to keep", await waitFor("document.activeElement === fields()[0]", 3000, 50)
    && await js("fields().every(f => f.getAttribute('autocomplete') === 'off')"));
  const refusals = [
    ["short", ["short12", "short12"], "err_crypt_short"],
    ["different", [PW1, PW1 + "x"], "err_crypt_differ"],
    ["repeated", ["abababababababab", "abababababababab"], "err_crypt_repeat"],
    ["a run", ["abcdefghijklmnop", "abcdefghijklmnop"], "err_crypt_sequence"],
    ["the name of the file", [NAME, NAME], "err_crypt_name"],
  ];
  for(const [what, [a, b], key] of refusals) {
    await type(0, a); await type(1, b);
    await press(await T("btn_next"));
    const said = await notes();
    const toast = await js("toasts('err').concat(toasts('wrn'))");
    check(`2. a password which is ${what} is refused at the field with the sentence of the logic, the window stays at its first step, and there is no toast of it`,
      said.includes((await R(key)).trim()) && toast.length === 0 && (await js("fields().length")) === 2 && !(await js("!!dlg().querySelector('.seal-code')")), { said, toast });
  }
  check("2. nothing was changed by those refusals: the file was not written, the Store is not encrypted and holds no ring", same(await state(), before));
  await shot(`password-${lang}-1-refused.png`);

  // ---------------------------------------------------------------- 3. the generated password
  await js("press(t('seal_pw_generate'))");
  const generated = await js("document.querySelector('.modal .seal-secret')?.textContent || ''");
  check("3. 'Generate' writes a password of 20 letters in groups of five into both fields and shows it openly, with the sentence which says where to keep it",
    /^([0-9a-hj-km-np-qr-tv-z]{5}-){3}[0-9a-hj-km-np-qr-tv-z]{5}$/.test(generated) && (await js("fields().every(f => f.value === document.querySelector('.modal .seal-secret').textContent)"))
      && (await js("dlgText()")).includes(await T("seal_pw_generated")) && await js("shown(document.querySelector('.modal .seal-secret'))"));
  await shot(`password-${lang}-1b-generated.png`);
  await holdTheMinute();
  await js("press(t('seal_copy'))"); await quiet(200);
  check("3. 'Copy' puts the generated password into the clipboard", await js("window.clip") === generated);
  check("3. and a minute later the page takes it back out of the clipboard", await afterTheMinute() === "");
  await js("window.clipFails = true; window.clip = null; press(t('seal_copy'))"); await quiet(300);
  check("3. where the browser refuses to copy a warning says so, and the password is there to be selected by hand", (await js("toasts('wrn')")).includes(await T("seal_copy_failed"))
    && await js("getComputedStyle(document.querySelector('.modal .seal-secret')).userSelect") === "all");
  await js("window.clipFails = false; Alert.clear(); true");
  await type(1, generated + "!");
  check("3. typing in a field again takes the generated password off the screen, and the fields hold what was typed", !(await js("!!document.querySelector('.modal .seal-secret') && !document.querySelector('.modal .seal-secret').closest('[hidden]')")));
  await type(0, PW1); await type(1, PW1);

  // ---------------------------------------------------------------- 4. step two: the code, and closing the window
  await js("window.firstFields = fields(); window.realCreate = Crypt.create; Crypt.create = (...a) => new Promise(r => { window.release = r; }).then(() => realCreate(...a)); fields()[1].focus(); true");
  await js(`press(${q(await T("btn_next"))})`);
  const working = await js("({ off: [...dlg().querySelectorAll('.modal-foot button, .modal-head button')].every(b => b.disabled), said: noteTexts() })");
  check("4. while the key is made the buttons of the window are off and it says that it is working", working.off && working.said.includes(await T("seal_working")), working);
  await pressKey("Escape", "Escape", 27); await quiet(300);
  check("4. Escape while the key is made neither closes the window nor asks anything", await js("!!dlg()") && (await js("asking().length")) === 0);
  const t0 = Date.now();
  await js("Crypt.create = window.realCreate; window.release(); true");
  await waitFor("!!dlg()?.querySelector('.seal-code')", 30000, 100);
  const code1 = await js("codeNow()");
  see("the first step took", `${Date.now() - t0} ms`);
  check("4. the second step shows the recovery code in eight groups of four, as large letters, with the sentence that this is the only way in without the password", /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(code1)
    && (await js("dlgText()")).includes(await T("seal_code_help")) && (await js("parseFloat(getComputedStyle(document.querySelector('.modal .seal-code')).fontSize)")) >= 18, code1.length);
  check("4. the password is not in the page any more at the second step: no field holds it, no text shows it, and the fields of the first step, taken out of the window, are empty", !(await js(`leaks(${q([PW1])}).length`))
    && await js("fields().length") === 0 && await js("firstFields.length === 2 && firstFields.every(f => f.value === '')"));
  check("4. the cursor is in the window at the second step, where there is no field (so that Escape is heard)", await waitFor("dlg().contains(document.activeElement)", 3000, 50));
  check("4. the file is still as it was: nothing written, nothing encrypted, no ring in the Store, while the code is shown", same(await state(), before));
  await shot(`password-${lang}-2-code.png`);
  await js("press(t('seal_code_download'))");
  const filed = await js("disk.downloads.at(-1)");
  check("4. 'Download as a text file' gives a text file of its own name with the code in it", filed?.name === "fortress-wallet-recovery-code.txt" && filed.type === "text/plain" && filed.text.includes(code1) && filed.text.includes(NAME));
  await holdTheMinute();
  await js("press(t('seal_copy'))"); await quiet(200);
  check("4. 'Copy' puts the code into the clipboard", await js("window.clip") === code1);
  check("4. and a minute later the page takes it back out of the clipboard too", await afterTheMinute() === "");

  // closing at the second step: the cross, Escape and Cancel each ask first; 'no' leaves the window; 'yes' closes it and drops everything
  await h.mouseClick("cross()");
  check("4. the cross at the second step asks whether to close, in the words of the page", (await (async () => { await waitFor("asking().length > 0", 4000, 50); return js("asking()"); })())[0] === await T("seal_ask_cancel"));
  await closeAnswer(false);
  check("4. the answer no leaves the window as it was, the code still shown", await js("!!dlg()") && await js("codeNow()") === code1);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 6, y: 120, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 6, y: 120, button: "left", clickCount: 1 });
  await quiet(300);
  check("4. a click outside the window leaves it open, with no question and the code still shown", await js("!!dlg()") && (await js("asking().length")) === 0 && await js("codeNow()") === code1);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor("asking().length > 0", 4000, 50);
  check("4. Escape asks the same, once", (await js("asking()")).length === 1);
  await js("window.heldModal = dlg(); true");
  await closeAnswer(true); await waitGone();
  check("4. 'yes' closes the window, and the page holds no code and no password: not in the text, the fields, the stores or the cookies", await js("gone()") && (await js(`leaks(${q([PW1, code1, code1.replace(/-/g, "")])}).length`)) === 0);
  check("4. the window taken out of the page holds no code either: what it showed is emptied when it closes", await js(`!heldModal.textContent.includes(${q(code1)}) && heldModal.querySelectorAll('.seal-code').length === 0`));
  check("4. and nothing was changed by it: not written, not encrypted, no ring", same(await state(), before));

  // ---------------------------------------------------------------- 5. step three: a wrong code, back, another wallet under the window, a save which fails
  // the first step is closed by Escape with no question (nothing is made yet), and what was typed goes with it
  await onPanel("seal_btn_on"); await dlgOpen();
  await type(0, PW1); await type(1, PW1);
  await js("window.heldModal = dlg(); window.firstFields = fields(); true");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitGone();
  check("5. Escape at the first step closes the window with no question, and the password typed is gone from the fields and from the page", await js("gone()") && (await js("asking().length")) === 0
    && await js("firstFields.every(f => f.value === '')") && (await js(`leaks(${q([PW1])}).length`)) === 0 && same(await state(), before));
  await onPanel("seal_btn_on"); await dlgOpen();
  await type(0, PW1); await type(1, PW1);
  await press(await T("btn_next"));
  await waitFor("!!dlg()?.querySelector('.seal-code')", 30000, 100);
  const code2 = await js("codeNow()");
  check("5. a window opened again makes a new key and a new code", code2 !== code1 && /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(code2));
  await press(await T("btn_next"));
  check("5. the third step asks for the last two groups of the code", (await js("dlgText()")).includes(await T("seal_confirm_help")) && await js("fields().length") === 1);
  await shot(`password-${lang}-3-confirm.png`);
  const plainLabel = await T("seal_btn_plain_copy");
  check("5. where the page writes into the file itself, the third step says that the file will be overwritten, and offers a plain copy", (await js("dlgText()")).includes(await T("seal_overwrite_help")) && await js(`!!button(${q(plainLabel)}, dlg())`));
  const downloadsAt3 = await js("disk.downloads.length");
  await press(plainLabel);
  await waitFor("noteTexts().length > 0", 4000, 50);
  const plainCopy = (await js("disk.downloads")).at(-1);
  check("5. the plain copy is the wallet as plain text, with the name of the file, and it says so; the file and the Store are as they were", await js("disk.downloads.length") === downloadsAt3 + 1 && !sealed(plainCopy.text) && plainCopy.name === NAME
    && JSON.parse(plainCopy.text).settings !== undefined && (await notes()).includes(await T("seal_plain_copy_done")) && same(await state(), before) && !sealed(await diskText()), await notes());
  await shot(`password-${lang}-3b-copy.png`);
  await js(`press(${q(await T("btn_cancel"))})`);
  check("5. the button Cancel at the third step asks the same question, and the answer no leaves the window with its step", await (async () => { await waitFor("asking().length > 0", 4000, 50); return (await js("asking()"))[0] === await T("seal_ask_cancel"); })());
  await closeAnswer(false);
  check("5. and after it the window is still at its third step", await js("fields().length") === 1 && (await js("dlgText()")).includes(await T("seal_confirm_help")));
  await type(0, "AAAA-AAAA");
  await press(await T("seal_btn_encrypt"));
  check("5. a wrong end of the code is told at the field, and changes nothing", (await notes()).includes(await T("seal_confirm_wrong")) && same(await state(), before));
  await press(await T("btn_back"));
  check("5. 'Back' shows the second step again with the same code", await js("codeNow()") === code2);
  await press(await T("btn_next"));
  await js("disk.fail = true; true");
  await type(0, tail(code2).toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l"));
  await press(await T("seal_btn_encrypt"));
  const failedNotes = await notes();
  check("5. a save which fails is said at the step ('the file is as it was' and why), and the window does not say that the file is encrypted", failedNotes.some(n => n.startsWith(FAILED))
    && !failedNotes.includes(await T("seal_done")), failedNotes);
  const afterFail = await state();
  check("5. after it the Store is plain again and has no ring, and the file is exactly the text it was", afterFail.sealed === false && afterFail.ring === false && !sealed(await diskText()) && afterFail.size === before.size && afterFail.writes === 0, afterFail);
  await shot(`password-${lang}-4-failed.png`);

  // a save which fails because another wallet was opened during it: that wallet is not touched by the undoing of this one
  await duringSave(PW2);
  await press(await T("seal_btn_encrypt"));
  check("5. a save which fails while another wallet is opened says so, and leaves that wallet sealed with its own ring (the undoing takes nothing off it)",
    (await notes()).includes(await T("seal_moved_late")) && !(await js("dlgText()")).includes(await T("seal_done")) && await otherIntact(), await notes());

  // another wallet opened under the window: nothing is encrypted
  await js("Store.openNew(Start.fresh(Texts.lang(Store.get()), ['equities'], 'EUR', [])); mountApp(); true"); await quiet(300);
  await js("disk.fail = false; true");
  await press(await T("seal_btn_encrypt"));
  check("5. with another wallet opened under the window the last button changes nothing and says so", (await notes()).includes(await T("seal_moved")) && !(await state()).sealed && !sealed(await diskText()), await notes());
  await h.mouseClick("cross()"); await closeAnswer(true); await waitGone();
  await open(plain());
  await tab();

  // ---------------------------------------------------------------- 6. the whole path, the file written, read by Node's own copy of the logic
  await onPanel("seal_btn_on"); await dlgOpen();
  await type(0, PW1); await type(1, PW1);
  await press(await T("btn_next"));
  await waitFor("!!dlg()?.querySelector('.seal-code')", 30000, 100);
  const code3 = await js("codeNow()");
  await press(await T("btn_next"));
  await type(0, tail(code3));
  await js("disk.gate = new Promise(r => { disk.release = r; }); true");
  await js(`press(${q(await T("seal_btn_encrypt"))})`);
  await waitFor("disk.waiting === true", 30000, 50);
  const downloadsMid = await js("disk.downloads.length");
  await js(`press(${q(plainLabel)})`); await quiet(300);
  check("6. while the file is being written the plain copy does nothing: the wallet is no longer plain, and the copy would be an encrypted one called plain", await js("disk.downloads.length") === downloadsMid && !(await notes()).includes(await T("seal_plain_copy_done")), await notes());
  await js("disk.gate = null; disk.release(); true");
  await idle();
  const done = await js("dlgText()");
  const onDisk = await diskText();
  check("6. the window says that the file is encrypted, with the sentence about the old copy, only once the file is written", done.includes(await T("seal_done")) && sealed(onDisk) && (await state()).sealed && (await state()).ring);
  await shot(`password-${lang}-5-done.png`);
  const done1 = await js("dlgText()");
  const opened = await Crypt.open(onDisk, { password: PW1 }).then(r => r.text, () => null);
  const viaCode = await Crypt.open(onDisk, { recovery: code3 }).then(r => r.text, () => null);
  const expected = await js("WalletFile.serialize(Store.get())");
  check("6. the file on the disk is an envelope which Node's own copy of the logic opens with the password and with the code, to the very text of the wallet", opened === expected && viaCode === expected && !onDisk.includes("\"assets\""));
  await h.mouseClick("cross()"); await quiet(300);
  check("6. the cross of the finished window closes it with no question: nothing is left to lose", (await js("asking().length")) === 0 && await waitGone() && done1 !== "");
  check("6. closing the finished window leaves no password and no code in the page, the stores or the cookies", (await js(`leaks(${q([PW1, code3, code3.replace(/-/g, "")])}).length`)) === 0);
  check("6. the panel now says that the file is encrypted and offers to change the password and to turn the encryption off, with the advice under the first", (await panelText()).includes(await T("seal_state_on"))
    && (await panelButtons()).length === 2 && (await panelButtons())[0].endsWith(await T("seal_btn_change")) && (await panelButtons())[1].endsWith(await T("seal_btn_off")) && (await panelText()).includes(await T("seal_change_note")), await panelButtons());
  check("6. and what the page says of the file in 'Good to know' is true of an encrypted one", (await beware()).includes(await T("privacy_beware_sealed")) && !(await beware()).includes(await T("privacy_beware_plain")));
  await shot(`password-${lang}-6-panel-on.png`);
  const writesAfterOn = (await state()).writes;
};
