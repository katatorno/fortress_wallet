// .checks/walks/password-change.cjs
//
// A part of the walk `password`: the change of the password (by the old one and by the recovery code, the same code after it, each refusal beside
// its own field, a save which fails keeps the old ring), switching the encryption off (by the password and by the code, the file a readable wallet
// again, a save which fails keeps it sealed), and another wallet opened under the window of either: nothing of it is sealed or written.
// Passwords and codes are made up. What the parts stand on is `.checks/password-page.cjs`.

"use strict";

const { passwordKit } = require("../password-page.cjs");

module.exports = async function walk(h) {
  const { js, send, waitFor, quiet, check, see, shot, resize, reload } = h;
  const { Crypt } = h.core;
  const q = JSON.stringify;
  const kit = await passwordKit(h);
  const { lang, NAME, PW1, PW2, PW3, plain, PAGE, open, onPanel, tab, idle, press, T, dlgOpen, notes, type, state, sealed, diskText, same, R, closeAnswer, waitGone, FAILED, GENERATE, tail, panelText, panelButtons, beware, change, off, sealNow, another, duringSave, otherIntact, pressKey, enable } = kit;

  await open(plain());
  await tab();
  const code3 = await enable(PW1);
  const expected = await js("WalletFile.serialize(Store.get())");
  const onDisk = await diskText();
  const writesAfterOn = (await state()).writes;

  // ---------------------------------------------------------------- 7. changing the password
  await change(); await dlgOpen();
  check("7. the window of the change has the old password and the new one twice, and a box for the recovery code", await js("fields().length") === 3 && (await js("dlgText()")).includes(await T("seal_use_code")));
  check("7. the eye of each of the three fields is told in the page's language", same(await js("eyes()"), [await T("eye_show"), await T("eye_show"), await T("eye_show")]), await js("eyes()"));
  await shot(`password-${lang}-7-change.png`);
  await js("window.ringBefore = Store.ring(); true");
  await type(0, PW3 + "?"); await type(1, PW2); await type(2, PW2);
  await press(await T("seal_btn_change"));
  await shot(`password-${lang}-7b-change-refused.png`);
  check("7. a wrong old password is told beside the old field, in the one sentence of the logic, and nothing is written", (await js("notesIn(0)")).includes((await R("err_crypt_wrong")).trim()) && (await js("notesIn(2)")).length === 0
    && (await state()).writes === writesAfterOn);
  await type(0, PW1); await type(1, "short"); await type(2, "short");
  await press(await T("seal_btn_change"));
  check("7. a new password which is too short is told beside the new fields, and the old field says nothing", (await js("notesIn(2)")).includes((await R("err_crypt_short")).trim()) && (await js("notesIn(0)")).length === 0
    && (await state()).writes === writesAfterOn);
  await type(1, NAME); await type(2, NAME);
  await press(await T("seal_btn_change"));
  check("7. a new password which is the name of the file is refused beside the new fields too", (await js("notesIn(2)")).includes((await R("err_crypt_name")).trim()) && (await state()).writes === writesAfterOn, await notes());
  await type(1, PW2); await type(2, PW2);
  await js("disk.fail = true; true");
  await press(await T("seal_btn_change"));
  check("7. a save which fails leaves the file as it was and the old password the right one", (await notes()).some(n => n.startsWith(FAILED)) && await diskText() === onDisk
    && await Crypt.open(await diskText(), { password: PW1 }).then(() => true, () => false));
  check("7. and the Store holds the ring it held before, not the new one, so that what it saves next is sealed as the file is", await js("Store.ring() === ringBefore"));
  await js("disk.fail = false; true");
  await press(await T("seal_btn_change"));
  const changed = await diskText();
  check("7. the change by the old password is written: the new password and the old recovery code open the file, the old password does not, and the text is the same",
    sealed(changed) && changed !== onDisk && await Crypt.open(changed, { password: PW2 }).then(r => r.text === expected, () => false)
    && await Crypt.open(changed, { recovery: code3 }).then(r => r.text === expected, () => false)
    && await Crypt.open(changed, { password: PW1 }).then(() => false, () => true));
  check("7. the window says the password is changed and that the code stays the same", (await js("dlgText()")).includes(await T("seal_changed")) && await js("Store.ring() !== ringBefore && Store.state().status === 'saved'"));
  await js("press(t('btn_close'))"); await waitGone();
  // by the code
  await change(); await dlgOpen();
  await js("dlg().querySelector('.checkbox input, input[type=checkbox]').click()"); await quiet(200);
  check("7. with the box ticked the first field is asked for the recovery code, and is named so to a screen reader too",
    (await js("dlgText()")).includes(await T("seal_code_title")) && await js("fields()[0].getAttribute('aria-label')") === await T("seal_code_title"), await js("fields()[0].getAttribute('aria-label')"));
  await type(0, "AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA"); await type(1, PW3); await type(2, PW3);
  await press(await T("seal_btn_change"));
  check("7. a wrong code is refused beside its field in the one sentence", (await notes()).includes((await R("err_crypt_wrong")).trim()));
  await type(0, code3.toLowerCase().replace(/-/g, " "));
  await press(await T("seal_btn_change"));
  const changed2 = await diskText();
  check("7. the recovery code, typed in lower case with spaces, proves it and the password is changed again; the code is still the same", await Crypt.open(changed2, { password: PW3 }).then(r => r.text === expected, () => false)
    && await Crypt.open(changed2, { recovery: code3 }).then(r => r.text === expected, () => false));
  await js("press(t('btn_close'))"); await waitGone();
  check("7. no password and no code are left in the page after the changes", (await js(`leaks(${q([PW1, PW2, PW3, code3, code3.replace(/-/g, "")])}).length`)) === 0);

  // ---------------------------------------------------------------- 8. switching off
  await off(); await dlgOpen();
  check("8. the window of switching off says in one sentence that the file will be plain text again", (await js("dlgText()")).includes(await T("seal_off_help")) && await js("fields().length") === 1);
  await shot(`password-${lang}-8-off.png`);
  await type(0, PW2);
  await press(await T("seal_btn_off"));
  check("8. a wrong password is refused beside the field, and the file stays encrypted", (await notes()).includes((await R("err_crypt_wrong")).trim()) && sealed(await diskText()) && (await state()).sealed);
  await type(0, PW3);
  await js("window.ringBefore = Store.ring(); disk.fail = true; true");
  await press(await T("seal_btn_off"));
  check("8. a save which fails leaves the file encrypted and the Store sealed with the ring it had", sealed(await diskText()) && (await state()).sealed && (await state()).ring && (await notes()).some(n => n.startsWith(FAILED)) && await js("Store.ring() === ringBefore"));
  await js("disk.fail = false; true");
  await press(await T("seal_btn_off"));
  const plainAgain = await diskText();
  const normal = (text) => { const d = JSON.parse(text); delete d.history; delete d.last_saved; return d; };
  check("8. the right password writes the wallet as a readable text again, the same wallet as before the encryption but for the day's snapshot",
    !sealed(plainAgain) && same(normal(plainAgain), normal(expected)) && !(await state()).sealed && !(await state()).ring, (await state()));
  check("8. the window says that the encryption is off", (await js("dlgText()")).includes(await T("seal_off_done")));
  await js("press(t('btn_close'))"); await waitGone();
  check("8. the panel offers to encrypt again, and 'Good to know' is that of a plain file", (await panelText()).includes(await T("seal_state_off")) && (await beware()).includes(await T("privacy_beware_plain")));
  // switched off with the recovery code
  const code4 = await enable(PW1);
  await off(); await dlgOpen();
  await js("dlg().querySelector('.checkbox input, input[type=checkbox]').click()"); await quiet(200);
  await type(0, code4.replace(/-/g, "").toLowerCase());
  await press(await T("seal_btn_off"));
  check("8. the recovery code switches the encryption off too, and the file is a readable wallet again", !sealed(await diskText()) && !(await state()).sealed);
  await js("press(t('btn_close'))"); await waitGone();


  check("8. a file sealed by the page itself, for the two windows which follow", await sealNow(PW1) === true && sealed(await diskText()));
  await js("mountApp(); true"); await quiet(300); await tab();
  await change(); await dlgOpen();
  await type(0, PW1); await type(1, PW2); await type(2, PW2);
  await another(); await quiet(300);
  const downloadsBefore = (await js("disk.downloads.length"));
  await press(await T("seal_btn_change"));
  check("8. with another wallet opened under the window of the change, the button changes nothing: said so, the new wallet is not sealed, nothing is downloaded or written",
    (await js("notesIn(2)")).includes(await T("seal_moved")) && !(await state()).sealed && await js("disk.downloads.length") === downloadsBefore, await notes());
  await h.mouseClick("cross()"); await waitGone();
  await js("Store.unsaved = () => false; true");
  await open(plain()); await tab();
  await sealNow(PW1); await js("mountApp(); true"); await quiet(300); await tab();
  await off(); await dlgOpen();
  await type(0, PW1);
  await another(); await quiet(300);
  const writesBefore = (await state()).writes, loadsBefore = await js("disk.downloads.length");
  await press(await T("seal_btn_off"));
  check("8. with another wallet opened under the window of switching off, the button changes nothing either: said so, and the window does not say that the encryption is off",
    (await notes()).includes(await T("seal_moved")) && !(await js("dlgText()")).includes(await T("seal_off_done")) && (await state()).writes === writesBefore && await js("disk.downloads.length") === loadsBefore, await notes());
  await h.mouseClick("cross()"); await waitGone();
  await js("Store.unsaved = () => false; true");
  await open(plain()); await tab();

  // a save which fails because another wallet was opened during it: the undoing of the window does not reach that wallet
  await sealNow(PW1); await js("mountApp(); true"); await quiet(300); await tab();
  await change(); await dlgOpen();
  await type(0, PW1); await type(1, PW2); await type(2, PW2);
  await duringSave(PW3);
  await press(await T("seal_btn_change"));
  check("8. a save of the change which fails while another wallet is opened says so, and that wallet keeps its own ring (the old key is not put on it)",
    (await js("notesIn(2)")).includes(await T("seal_moved_late")) && await otherIntact(), await notes());
  await h.mouseClick("cross()"); await waitGone();
  await js("Store.unsaved = () => false; true");
  await open(plain()); await tab();
  await sealNow(PW1); await js("mountApp(); true"); await quiet(300); await tab();
  await off(); await dlgOpen();
  await type(0, PW1);
  await duringSave(PW3);
  await press(await T("seal_btn_off"));
  check("8. a save of switching off which fails while another wallet is opened says so, and that wallet stays sealed with its own ring (it is not unsealed, nor sealed with the old key)",
    (await notes()).includes(await T("seal_moved_late")) && await otherIntact(), await notes());
  await h.mouseClick("cross()"); await waitGone();
  await js("Store.unsaved = () => false; true");
  await open(plain()); await tab();
};
