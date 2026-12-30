// scripts/Unlock.jsx
//
// The window which asks for the password of a sealed file: what the store is given by `Store.unlockWith` (docs/encryption.md). The
// file's name in its title, one field, the button Open, and under it the link which puts the field of the recovery code in the place
// of the password's and back. Enter opens, Escape and the close button give up; a click beside the window does neither, so that a
// stray one does not lose what was typed. The password and the code live in their fields alone, which are emptied when the window
// closes. One window at a time: a later asking takes the place of an earlier one, which is answered as given up.

let _unlockWindow = null;   // the window standing, null when there is none
let _unlockTell = null;     // what stops the waiting for the wallet of a file opened with the recovery code, null when none waits

/** The text of a key in the language of the open wallet, and of the browser where no wallet is open (the start of the page). */
const _unlockText = (language) => (key, vars) => Store.get() ? Texts.tr(Store.get(), key, vars) : I18N.t(language, key, vars);

/**
 * Enter is the field's own. The recovery code opens a file in a few milliseconds: the window is closed and the focus back on the
 * button which was clicked before the key is done, and Enter would click that button again.
 */
const _keepEnter = (e) => { if(e.key === "Enter") e.preventDefault(); };

/** The field of the password, its eye told in the page's language. */
function _passwordField(T, onEnter) {
  const field = <PasswordInput onEnter={onEnter} onKeyDown={_keepEnter} />;
  translateEye(T, field);
  field.input.setAttribute("aria-label", T("unlock_password"));
  return field;
}

/** The field of the recovery code: typed or pasted, never filled, corrected or checked for spelling by the browser. */
function _codeField(T, onEnter) {
  const field = <Input onEnter={onEnter} onKeyDown={_keepEnter} />;
  for(const [name, value] of [["autocomplete", "off"], ["autocapitalize", "off"], ["spellcheck", "false"], ["aria-label", T("unlock_code")]]) {
    field.input.setAttribute(name, value);
  }
  return field;
}

/**
 * After a file was opened with the recovery code, and once the page holds it: the password may be lost, and where a new one is set.
 * The store opens the file a while after the answer (it looks at the file once more, and may wait for a write of the page), so the
 * message waits for the next wallet of the page; the next asking takes it back where the file was not opened after all.
 */
function _tellOfCode(T, name) {
  const before = Store.get();
  _unlockTell = Store.onChange((st) => {
    if(st.data === before) return; // the wallet open till now
    _forgetTold();
    if(st.sealed && st.source.name === name) setTimeout(() => _sayOfCode(T), 0); // after the app is built again
  });
}

/**
 * The message of a file opened with the recovery code, with the button which opens the window that sets a new password. It stands until
 * it is dismissed, and is taken away when another wallet is open or this one has no password any more.
 */
function _sayOfCode(T) {
  const { source } = Store.state();
  const button = <Button size="sm" icon="key" onClick={() => { take(); openPasswordChange(mountedApp(), { withCode: true }); }}>{T("unlock_new_password")}</Button>;
  const stop = Store.onChange((st) => { if(st.source !== source || !st.sealed) take(); });
  function take() {
    stop();
    button.closest(".alert")?.querySelector(".alert-close").click(); // a message has no other way to be taken away
  }
  Alert.inf(<stack gap="xs"><span>{T("unlock_opened_code")}</span><row>{button}</row></stack>, 0);
}

/** Takes back a message of the recovery code which is still waiting for its wallet. */
function _forgetTold() {
  _unlockTell?.();
  _unlockTell = null;
}

/** Builds the window; `serve({ name, attempt })` asks for a password with it and answers whether the file was opened. */
function _buildUnlock(T) {
  const now = { asking: null, turn: 0, busy: false, code: false };
  const password = _passwordField(T, () => submit()), code = _codeField(T, () => submit());
  const label = <small tone="meta"></small>;
  const wrong = <small class="unlock-error" role="alert" hidden></small>;
  const opening = <small tone="note" role="status" hidden>{T("unlock_opening")}</small>;
  const openBtn = <Button variant="primary" onClick={() => submit()}>{T("unlock_open")}</Button>;
  const swap = <Button variant="ghost" size="sm" onClick={() => show(!now.code)}>{T("unlock_use_code")}</Button>;
  const field = () => now.code ? code : password;
  const modal = (
    <Modal title="…" size="sm" class="unlock" once noClickAway onChange={(opened) => opened ? requestAnimationFrame(() => field().focus()) : finish(false)}>
      <stack gap="sm">{label}{password}{code}{wrong}{opening}{openBtn}{swap}</stack>
    </Modal>
  );

  function say(text) {
    wrong.textContent = text;
    wrong.hidden = !text;
  }
  function wait(on) {
    now.busy = on;
    openBtn.loading = on;
    swap.disabled = on;
    opening.hidden = !on;
  }
  function show(withCode) {
    now.code = withCode;
    password.value = code.value = "";
    password.hidden = withCode;
    code.hidden = !withCode;
    label.textContent = T(withCode ? "unlock_code" : "unlock_password");
    swap.label = T(withCode ? "unlock_use_password" : "unlock_use_code");
    say("");
    field().focus();
  }
  async function submit() {
    const input = field(), value = input.value;
    if(!now.asking || now.busy) return;
    if(!value) { input.focus(); return; }
    const mine = ++now.turn;
    say("");
    wait(true);
    try { await now.asking.attempt(now.code ? { recovery: value } : { password: value }); }
    catch(e) {
      if(mine !== now.turn) return; // given up, or another asking took its place
      wait(false);
      say(problemText(T, e));
      input.focus();
      input.input.select();
      return;
    }
    if(mine === now.turn) finish(true);
  }
  function finish(opened) {
    const asking = now.asking;
    if(!asking) return;
    now.asking = null;
    now.turn++;
    password.value = code.value = "";
    _unlockWindow = null;
    modal.close();
    if(opened && now.code) _tellOfCode(T, asking.name);
    asking.answer(opened);
  }
  function serve({ name, attempt }) {
    return new Promise((answer) => {
      _forgetTold();
      now.asking?.answer(false);
      now.asking = { name, attempt, answer };
      now.turn++;
      wait(false);
      modal.querySelector(".modal-title").textContent = T("unlock_title", { name });
      show(false);
      modal.open();
    });
  }
  return { serve };
}

/**
 * Asks for the password of a sealed file and tries it: what the store is given (`Store.unlockWith`). True when the file was opened,
 * false when the person gave up. `language` is the browser's, for the window of the start of the page, where no wallet is open yet.
 * @param {{name: string, attempt: (proof: {password?: string, recovery?: string}) => Promise<void>}} request
 * @param {string} language
 * @returns {Promise<boolean>}
 */
function askPassword(request, language) {
  if(!_unlockWindow) _unlockWindow = _buildUnlock(_unlockText(language));
  return _unlockWindow.serve(request);
}
