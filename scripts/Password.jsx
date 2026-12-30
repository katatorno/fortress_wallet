// scripts/Password.jsx
//
// The password of the wallet file, the panel of "Data & privacy" which follows "How it works": a sentence of the state of the
// file and the buttons which switch the encryption on (a window of three steps: the password, the recovery code, the last two
// groups of the code typed back), change the password and switch it off (a window each). What is checked and refused is `Crypt`'s
// (the rules of a password, the proofs, the code); how a save is written is the Store's (`Store.sealWith`, `Store.unseal`,
// `Store.ring`, then `Store.save`, or `Store.download` for a file the page cannot write into): this file collects the fields,
// calls them and shows what comes back, a refusal beside the field it belongs to, in the window.
//
// Nothing is changed before the last button of a window, and the window says "encrypted" only after the file is written (a file
// which could not be written leaves the Store as it was). The password, the recovery code and the ring live in the window: when it
// closes, by any way, its fields are emptied, its text taken out of the page and what it held let go.

const _CODE_FILE = "fortress-wallet-recovery-code.txt";

/** The key of the sentence of each state the file can be in. */
const _SEAL_STATES = {
  off: "seal_state_off", on: "seal_state_on", example: "seal_state_example", new: "seal_state_new", noCrypto: "seal_state_no_crypto",
};

/** Which state the open wallet is in, for the panel: a browser with no WebCrypto, the example, a project in no file yet, an encrypted file or a plain one. */
function _sealState(st) {
  if(!Browser.can("crypto")) return "noCrypto";
  if(st.source.kind === "example") return "example";
  if(st.source.kind === "new") return "new";
  return st.sealed ? "on" : "off";
}

/** Where the open wallet stands now: its source and its file's handle, so that a window knows if another wallet was opened under it. */
const _place = () => ({ source: Store.state().source, handle: Store.fileHandle() });
const _samePlace = (before) => { const now = _place(); return now.source === before.source && now.handle === before.handle; };

/** A field with its name over it. */
const _labelled = (label, field) => <stack gap="xs"><strong>{label}</strong>{field}</stack>;

/** A text in the colour of its level, in the place a window keeps for it beside a field. */
const _say = (slot, level, text) => slot.replaceChildren(<Note level={level}>{text}</Note>);

/**
 * What a call of the logic gives, or the refusal it made: `{ value }` or `{ refusal }` (a `Rules.RuleError`); any other error goes on.
 * @param {() => *} fn  may be asynchronous
 */
async function _attempt(fn) {
  try { return { value: await fn() }; }
  catch(e) {
    if(!(e instanceof Rules.RuleError)) throw e;
    return { refusal: e };
  }
}

/** A refusal written in the place beside its field. */
const _refused = (app, slot, refusal) => _say(slot, Rules.level(refusal.key), app.T(refusal.key, refusal.vars));

/** Puts a text into the clipboard, the button flashing, and takes it back after a minute; where the browser refuses, says so: the text can be selected. */
function _copy(app, button, text) {
  try { UI.copy(button, text, { clearAfter: 60 }).catch(() => Alert.wrn(app.T("seal_copy_failed"))); }
  catch { Alert.wrn(app.T("seal_copy_failed")); }
}

/** Why a write did not go through, in the words the page has for the state of the file (and the error's own, the one thrown or the one the Store holds). */
function _reason(app, thrown) {
  const st = Store.state();
  const said = [];
  if(st.status !== "saved" && Object.hasOwn(STATUS_KEYS, st.status)) said.push(app.T(STATUS_KEYS[st.status]));
  const own = thrown || st.error;
  if(own) said.push(problemText(app.T, own));
  return said.join(": ");
}

/**
 * Makes a change of the sealing in the Store and writes it: `change()` first (it may refuse), then the save into the file, or the
 * download of the file where the page cannot write into it. Where the write does not go through, `undo()` puts the Store back as it
 * was, and the file, which was not written, is as it was; but only where `here()` still says that it is the wallet of the window (a
 * save also fails when another file was opened during it, and what is held then is the other wallet, which no undo may touch).
 * @param {object} app
 * @param {() => boolean} here  whether the Store still holds the wallet the window was opened on
 * @param {() => void} change
 * @param {() => void} undo
 * @returns {Promise<{how: "saved"|"downloaded"|"failed"|"moved", reason?: string} | {refusal: object}>}  the `reason` is said before the Store is put back
 */
async function _write(app, here, change, undo) {
  const refused = await _attempt(change);
  if(refused.refusal) return refused;
  let error;
  try {
    if(Store.state().canSaveInPlace) { if(await Store.save()) return { how: "saved" }; }
    else { await Store.download(); return { how: "downloaded" }; }
  }
  catch(e) { error = e; }
  if(!here()) return { how: "moved" };
  const reason = _reason(app, error);
  undo();
  return { how: "failed", reason };
}

/** What a write which did not end in the file says: that another wallet was opened during it (and not touched), or why the write failed. */
const _failure = (app, result) => result.how === "moved" ? app.T("seal_moved_late") : app.T("seal_failed", { reason: result.reason });

// ---------------------------------------------------------------- the window

/**
 * A window of this file: a body and a row of buttons which a step fills, a way out which asks first where `ask()` says so (Escape, the
 * cross and the button of cancelling all come to it), and a way out which empties everything (`onEnd`). It is held open by clicks outside it.
 * @param {object} app
 * @param {string} title
 * @param {{ask?: () => boolean, onEnd?: () => void}} [way]
 */
function _window(app, title, { ask = () => false, onEnd = () => {} } = {}) {
  const { T } = app;
  const body = <stack gap="md"></stack>;
  const foot = <row gap="sm" justify="end"></row>;
  let asking = false, working = false;
  const cross = <IconBtn icon="close" title={T("btn_close")} onClick={() => win.leave()} />;
  const modal = <Modal title={title} size="lg" once noClose actions={cross} footer={foot}>{body}</Modal>;
  const win = {
    modal,
    /** Puts `parts` into the window; the field `focus` has the cursor, and where there is none the window itself, so that Escape is heard by it. */
    show: (parts, focus = null) => {
      body.replaceChildren(...parts);
      requestAnimationFrame(() => requestAnimationFrame(() => (focus || modal.querySelector(".modal-dialog"))?.focus()));
    },
    /** Puts the buttons of a step into the window. */
    buttons: (...list) => foot.replaceChildren(...list),
    /** A step which takes a while: the buttons are off, and `slot` says what is being done. */
    busy: (on, slot = null) => {
      working = on;
      for(const b of [...foot.querySelectorAll("button"), cross]) b.disabled = on;
      if(slot) { if(on) _say(slot, "info", T("seal_working")); else slot.replaceChildren(); }
    },
    isBusy: () => working,
    /** The way out which asks first where there is something to lose. */
    leave: async () => {
      if(working || asking) return;
      if(ask()) {
        asking = true;
        const yes = await Alert.ask("wrn", T("seal_ask_cancel"));
        asking = false;
        if(!yes) return;
      }
      win.end();
    },
    /** The way out which empties: what the window held, its text and its fields. */
    end: () => {
      onEnd();
      body.replaceChildren();
      foot.replaceChildren();
      modal.close();
    },
  };
  modal.addEventListener("keydown", (e) => { if(e.key === "Escape") { e.preventDefault(); win.leave(); } });
  // a click beside the window does not take the cursor out of it: Escape is heard where the cursor is
  modal.addEventListener("mousedown", (e) => { if(!e.target.closest(".modal-dialog")) e.preventDefault(); });
  modal.open();
  return win;
}

/** The button which leaves a window. */
const _leaveButton = (app, win, label) => <Button icon="close" onClick={() => win.leave()}>{label}</Button>;

// ---------------------------------------------------------------- the fields

/**
 * The two fields of a new password with the button which generates one and the place of a refusal. A generated password is written
 * into both fields and shown openly beneath them, with a button to copy it, until a field is typed in again.
 * @param {object} app
 * @param {{onEnter: () => void, label?: string}} how  what Enter in the last field does, and the name of the first field
 * @returns {{node: Element, slot: Element, focus: Element, password: () => string, again: () => string, drop: () => void}}
 */
function _newPassword(app, { onEnter, label = app.T("seal_pw_label") }) {
  const { T } = app;
  const slot = <div aria-live="polite"></div>;
  const shown = <div hidden></div>;
  let generated = "";
  const field = (label, enter) => {
    const input = <PasswordInput placeholder={label} onChange={() => forget()} onEnter={enter} />;
    translateEye(T, input);
    input.input.setAttribute("aria-label", label);
    return input;
  };
  const one = field(label), two = field(T("seal_pw_again"), onEnter);
  const hide = () => { generated = ""; shown.replaceChildren(); shown.hidden = true; };
  const forget = () => { if(generated && (one.value !== generated || two.value !== generated)) hide(); };
  const generate = () => {
    generated = Crypt.newPassword();
    one.value = generated;
    two.value = generated;
    const copy = <Button icon="content_copy" size="sm" onClick={() => _copy(app, copy, generated)}>{T("seal_copy")}</Button>;
    shown.replaceChildren(<small tone="note">{T("seal_pw_generated")}</small>,
      <row gap="sm" align="center"><code class="seal-secret">{generated}</code>{copy}</row>);
    shown.hidden = false;
    slot.replaceChildren();
  };
  const node = (
    <stack gap="sm">
      {_labelled(label, one)}
      {_labelled(T("seal_pw_again"), two)}
      <row><Button icon="casino" onClick={generate}>{T("seal_pw_generate")}</Button></row>
      {shown}
      <small tone="note">{T("seal_pw_advice")}</small>
      {slot}
    </stack>
  );
  return { node, slot, focus: one, password: () => one.value, again: () => two.value, drop: () => { one.value = ""; two.value = ""; hide(); slot.replaceChildren(); } };
}

/**
 * The field which proves who asks: the password, or, with the box ticked, the recovery code.
 * @param {object} app
 * @param {string} label  the name of the field for the password
 * @param {() => void} onEnter
 * @param {boolean} [withCode]  the box ticked from the start
 * @returns {{node: Element, slot: Element, focus: Element, proof: () => object, drop: () => void}}  `proof` is `{ password }` or `{ recovery }`
 */
function _proof(app, label, onEnter, withCode = false) {
  const { T } = app;
  const slot = <div aria-live="polite"></div>;
  const name = <strong></strong>;
  const field = <PasswordInput onEnter={onEnter} />;
  translateEye(T, field);
  let code = withCode;
  const named = () => {
    name.textContent = code ? T("seal_code_title") : label;
    field.placeholder = name.textContent;
    field.input.setAttribute("aria-label", name.textContent);
  };
  named();
  const tick = <Checkbox checked={withCode} label={T("seal_use_code")} onChange={(on) => { code = on; named(); slot.replaceChildren(); }} />;
  const node = <stack gap="xs">{name}{field}{tick}{slot}</stack>;
  return { node, slot, focus: field, proof: () => code ? { recovery: field.value } : { password: field.value }, drop: () => { field.value = ""; slot.replaceChildren(); } };
}

// ---------------------------------------------------------------- switching the encryption on

/** The first step: the password twice, then the key and the code are made. */
function _enablePassword(ctx) {
  const { app, win, session, fields, opened } = ctx;
  const { T } = app;
  async function forward() {
    if(win.isBusy()) return;
    win.busy(true, fields.slot);
    const made = await _attempt(() => Crypt.create({ password: fields.password(), again: fields.again(), name: opened.source.name }));
    win.busy(false, fields.slot);
    if(made.refusal) { _refused(app, fields.slot, made.refusal); return; }
    session.ring = made.value.ring;
    session.recovery = made.value.recovery;
    fields.drop();
    _enableCode(ctx);
  }
  ctx.forward = forward;
  win.show([<small tone="note">{T("new_step_of", { step: 1, total: 3 })}</small>, fields.node], fields.focus);
  win.buttons(_leaveButton(app, win, T("btn_cancel")), <Button variant="primary" icon="arrow_forward" onClick={forward}>{T("btn_next")}</Button>);
}

/** The second step: the code in large groups, with the buttons which copy it and download it. It is shown once. */
function _enableCode(ctx) {
  const { app, win, session, opened } = ctx;
  const { T } = app;
  const code = session.recovery;
  const copy = <Button icon="content_copy" onClick={() => _copy(app, copy, code)}>{T("seal_copy")}</Button>;
  const file = (
    <Button icon="download" onClick={() => LocalFile.download(T("seal_code_filetext", { name: opened.source.name, code }), _CODE_FILE, "text/plain")}>
      {T("seal_code_download")}
    </Button>
  );
  win.show([<small tone="note">{T("new_step_of", { step: 2, total: 3 })}</small>, <strong>{T("seal_code_title")}</strong>,
    <code class="seal-code">{code.split("-").map(group => <span>{group}</span>)}</code>,
    <row gap="sm">{copy}{file}</row>, <Note level="warn">{T("seal_code_help")}</Note>]);
  win.buttons(_leaveButton(app, win, T("btn_cancel")), <Button variant="primary" icon="arrow_forward" onClick={() => _enableConfirm(ctx)}>{T("btn_next")}</Button>);
}

/** The window after the file is written: one message, and the button which closes it. */
function _finished(ctx, notes) {
  const { app, win } = ctx;
  const close = <Button variant="primary" icon="check" onClick={() => win.end()}>{app.T("btn_close")}</Button>;
  win.show(notes.map(text => <Note level="ok">{text}</Note>), close);
  win.buttons(close);
  app.refresh();
}

/**
 * Where the page writes into the file itself, the encrypted file takes the place of the plain one, and nothing else holds the plain text:
 * a sentence says so, and a button downloads the plain copy while the wallet is still plain (it changes nothing in the file or the Store,
 * and it does nothing once the writing has begun, when the wallet is no longer plain).
 * @param {object} app
 * @param {object} win  the window of the step
 * @returns {Array<HTMLElement>}  the parts for the third step
 */
function _plainCopy(app, win) {
  const { T } = app;
  const said = <div aria-live="polite"></div>;
  const button = <Button icon="download" onClick={async () => {
    if(win.isBusy()) return;
    said.replaceChildren();
    try { await Store.download(); _say(said, "ok", T("seal_plain_copy_done")); }
    catch(e) { _say(said, "err", problemText(T, e)); }
  }}>{T("seal_btn_plain_copy")}</Button>;
  return [<small tone="note">{T("seal_overwrite_help")}</small>, button, said];
}

/** The third step: the last two groups typed back, and the one button which changes anything. */
function _enableConfirm(ctx) {
  const { app, win, session, opened } = ctx;
  const { T } = app;
  const slot = <div aria-live="polite"></div>;
  const typed = <Input placeholder="XXXX-XXXX" onEnter={() => go()} />;
  for(const [name, value] of Object.entries({ autocomplete: "off", spellcheck: "false", autocapitalize: "off", autocorrect: "off", "aria-label": T("seal_confirm_label") })) typed.input.setAttribute(name, value);
  async function go() {
    if(win.isBusy()) return;
    win.busy(true);
    slot.replaceChildren();
    try {
      const first = session.recovery.split("-").slice(0, 6).join("-");
      const matches = await _attempt(() => Crypt.prove(session.ring, { recovery: `${first}-${typed.value}` }));
      if(matches.refusal) { _say(slot, "err", T("seal_confirm_wrong")); return; }
      if(!_samePlace(opened)) { _say(slot, "err", T("seal_moved")); return; }
      win.busy(true, slot);
      const ring = session.ring;
      const result = await _write(app, () => _samePlace(opened), () => Store.sealWith(ring), () => Store.unseal());
      if(result.refusal) _refused(app, slot, result.refusal);
      else if(result.how === "failed" || result.how === "moved") _say(slot, "err", _failure(app, result));
      else {
        session.ring = null;
        session.recovery = "";
        typed.value = "";
        _finished(ctx, [T(result.how === "downloaded" ? "seal_done_download" : "seal_done")]);
      }
    }
    finally { win.busy(false); }
  }
  win.show([<small tone="note">{T("new_step_of", { step: 3, total: 3 })}</small>, <span>{T("seal_confirm_help")}</span>, _labelled(T("seal_confirm_label"), typed),
    ...(Store.state().canSaveInPlace ? _plainCopy(app, win) : []), slot], typed);
  win.buttons(_leaveButton(app, win, T("btn_cancel")), <Button icon="arrow_back" onClick={() => _enableCode(ctx)}>{T("btn_back")}</Button>,
    <Button variant="primary" icon="lock" onClick={go}>{T("seal_btn_encrypt")}</Button>);
}

/** The window which switches the encryption on. */
function _openEnable(app) {
  const ctx = { app, opened: _place(), session: { ring: null, recovery: "" }, forward: null, win: null, fields: null };
  ctx.fields = _newPassword(app, { onEnter: () => ctx.forward() });
  ctx.win = _window(app, app.T("seal_on_title"), {
    ask: () => !!ctx.session.ring, // the ring is let go once the file is written: nothing is left to lose then
    onEnd: () => { ctx.session.ring = null; ctx.session.recovery = ""; ctx.fields.drop(); },
  });
  _enablePassword(ctx);
}

// ---------------------------------------------------------------- changing the password, switching the encryption off

/** The window which changes the password: the proof of the old one (or the code, the box ticked from the start with `withCode`), and the new one twice. */
function _openChange(app, withCode = false) {
  const { T } = app;
  const opened = _place(), old = Store.ring();
  let go = () => {};
  const proof = _proof(app, T("seal_old_label"), () => go(), withCode);
  const fields = _newPassword(app, { onEnter: () => go(), label: T("seal_new_label") });
  const win = _window(app, T("seal_change_title"), { onEnd: () => { proof.drop(); fields.drop(); } });
  go = async () => {
    if(win.isBusy()) return;
    win.busy(true);
    proof.slot.replaceChildren();
    fields.slot.replaceChildren();
    try {
      const made = await _attempt(() => Crypt.change(old, proof.proof(), { password: fields.password(), again: fields.again(), name: opened.source.name }));
      if(made.refusal) { _refused(app, made.refusal.key === "err_crypt_wrong" ? proof.slot : fields.slot, made.refusal); return; }
      if(!_samePlace(opened)) { _say(fields.slot, "err", T("seal_moved")); return; }
      const result = await _write(app, () => _samePlace(opened), () => Store.sealWith(made.value), () => Store.sealWith(old));
      if(result.refusal) _refused(app, fields.slot, result.refusal);
      else if(result.how === "failed" || result.how === "moved") _say(fields.slot, "err", _failure(app, result));
      else {
        proof.drop();
        fields.drop();
        _finished({ app, win }, [T("seal_changed"), ...(result.how === "downloaded" ? [T("seal_done_download")] : [])]);
      }
    }
    finally { win.busy(false); }
  };
  win.show([proof.node, <sep />, fields.node], proof.focus);
  win.buttons(_leaveButton(app, win, T("btn_cancel")), <Button variant="primary" icon="key" onClick={() => go()}>{T("seal_btn_change")}</Button>);
}

/** The window which switches the encryption off: the proof, one sentence of what follows, and the button. */
function _openOff(app) {
  const { T } = app;
  const opened = _place(), old = Store.ring();
  let go = () => {};
  const proof = _proof(app, T("seal_pw_label"), () => go());
  const win = _window(app, T("seal_off_title"), { onEnd: () => proof.drop() });
  go = async () => {
    if(win.isBusy()) return;
    win.busy(true);
    proof.slot.replaceChildren();
    try {
      const proved = await _attempt(() => Crypt.prove(old, proof.proof()));
      if(proved.refusal) { _refused(app, proof.slot, proved.refusal); return; }
      if(!_samePlace(opened)) { _say(proof.slot, "err", T("seal_moved")); return; }
      const result = await _write(app, () => _samePlace(opened), () => Store.unseal(), () => Store.sealWith(old));
      if(result.refusal) _refused(app, proof.slot, result.refusal);
      else if(result.how === "failed" || result.how === "moved") _say(proof.slot, "err", _failure(app, result));
      else { proof.drop(); _finished({ app, win }, [T("seal_off_done")]); }
    }
    finally { win.busy(false); }
  };
  win.show([<span>{T("seal_off_help")}</span>, proof.node], proof.focus);
  win.buttons(_leaveButton(app, win, T("btn_cancel")), <Button variant="danger" icon="lock_open" onClick={() => go()}>{T("seal_btn_off")}</Button>);
}

/**
 * The window which changes the password, for another view (the message of a file opened with its recovery code): it opens only
 * where the open file is sealed. With `withCode` the box of the recovery code is ticked.
 * @param {object} app
 * @param {{withCode?: boolean}} [how]
 */
function openPasswordChange(app, { withCode = false } = {}) {
  if(_sealState(Store.state()) === "on") _openChange(app, withCode);
}

// ---------------------------------------------------------------- the panel

/**
 * The panel "File password" of Data & privacy: the sentence of the state of the file and the buttons which fit it. The example, a project in
 * no file yet and a browser with no WebCrypto get the sentence alone.
 * @param {object} app
 * @returns {Element}
 */
function passwordPanel(app) {
  const { T } = app;
  const state = _sealState(Store.state());
  const buttons = {
    off: [<Button variant="primary" icon="lock" onClick={() => _openEnable(app)}>{T("seal_btn_on")}</Button>],
    on: [<Button icon="key" onClick={() => _openChange(app)}>{T("seal_btn_change")}</Button>,
      <Button variant="danger" icon="lock_open" onClick={() => _openOff(app)}>{T("seal_btn_off")}</Button>],
  }[state];
  return (
    <Panel title={T("seal_title")} icon="lock">
      <stack gap="sm">
        <strong>{T(_SEAL_STATES[state])}</strong>
        {buttons ? <row gap="sm">{buttons}</row> : null}
        {state === "on" ? <small tone="note">{T("seal_change_note")}</small> : null}
      </stack>
    </Panel>
  );
}
