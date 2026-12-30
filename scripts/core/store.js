// scripts/core/store.js
//
// The open wallet: its data, where it came from and whether it is saved.
// Sources: "example" (built-in demo data), "local" (a file on this device) and "new" (a wallet
// made in the page which is in no file yet: unsaved from the start, until it is saved as a file).
// Every change is saved back automatically where the browser lets a page write
// into the file (Chrome / Edge on a computer); otherwise the app asks you to
// download the updated file.
//
// Every change passes through `changed`, which holds it to the check an opened
// file gets (`WalletFile.check`). One after which the wallet would not open, or which
// cannot be checked or written, is undone: the wallet goes back to how it was last
// accepted, on opening or by `changed`.
//
// Each change raises a counter, and the file holds the counter of its last save:
// whatever changed while a save was running is still unsaved. Saves run one after
// another. Before writing, the file's stamp is compared with the one read or
// written last: a file changed by something else (a tool, another tab) is not
// overwritten but reported as a conflict, which you resolve.
//
// A file may be sealed with a password (`Crypt`, docs/encryption.md). The store then
// holds the ring which seals: every way out (a save, "Save as", a download) goes
// through it, and opening such a file asks for the password by the function the app
// gave (`unlockWith`), with the wallet open till then staying open. Sealing takes a
// moment, so a way out takes the text, the ring, the handle and the stamp of one
// moment, and what has become of the wallet meanwhile is looked at before writing.
// The password may stand on the screen for long while the page goes on saving, so an
// opening of the file the page is writing waits for the write, and a file which is not
// as it was read is read once more, with the ring already held.
//
// Nothing of the wallet is kept in the browser: it lives in this page's memory
// and in your file. What may be remembered between visits is in remember.js.

const Store = (() => {
  const AUTOSAVE_MS = 800;
  const READS = 5;            // the most readings of one file at an opening, where it is never as it was read

  let data = null;
  let accepted = "";          // the wallet as last accepted, in the text of a file
  let source = { kind: "example", name: "" };
  let handle = null;          // local file handle (File System Access API)
  let stamp = null;           // the file as it was read or written last
  let sealing = null;         // the ring which seals every way out (`Crypt`), null for a plain file
  let unlock = null;          // how the app asks for a password (`unlockWith`)
  let opens = 0, asked = 0;   // the wallets made open, and the openings begun: a late answer asks what came after its own
  let status = "saved";       // saved | dirty | saving | conflict | error
  let error = null;
  let timer = null;
  let rev = 0, savedRev = 0;  // the count of changes; the count the file holds
  let queue = Promise.resolve();
  let writes = 0, writing = null;  // the writes into a file begun, and the one under way (`{ handle, done }`)
  const subs = new Set();

  // ------------------------------------------------------------ state

  const canSaveInPlace = () => source.kind === "local" && !!handle;
  /** Whether leaving now would lose changes. */
  const unsaved = () => source.kind !== "example" && rev !== savedRev;
  /** The open wallet. */
  const get = () => data;
  /** The state of the open wallet: its `data` and `source`, `status` (saved, dirty, saving, conflict or error), the `error`, whether it `canSaveInPlace`, is `unsaved` and is `sealed`. */
  const state = () => ({ data, source, status, error, canSaveInPlace: canSaveInPlace(), unsaved: unsaved(), sealed: !!sealing });
  /** The ring which seals the open wallet, or null: what `Crypt` is given to prove a password, or to change it. */
  const ring = () => sealing;
  /** Calls `fn` with the state after every change of it; answers what stops that. */
  function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
  /** Tells the listeners; one that fails takes neither the change nor the save down with it. */
  function emit() {
    for(const fn of subs) {
      try { fn(state()); }
      catch(e) { console.error(e); }
    }
  }

  function _setStatus(next, err = null) {
    status = next;
    error = err;
    emit();
  }

  function _schedule() {
    clearTimeout(timer);
    timer = canSaveInPlace() && status !== "conflict" ? setTimeout(() => save(), AUTOSAVE_MS) : null;
  }

  function _open(newData, newSource, newHandle = null, newStamp = null, unsavedFirst = false, newRing = null) {
    clearTimeout(timer);
    opens += 1;
    asked += 1;
    sealing = newRing;
    data = newData;
    accepted = WalletFile.serialize(data);
    source = newSource;
    handle = newHandle;
    stamp = newStamp;
    rev = unsavedFirst ? 1 : 0;
    savedRev = 0;
    _setStatus(unsavedFirst ? "dirty" : "saved");
  }

  // ------------------------------------------------------------ open

  /** Opens the example wallet, in `lang` where one is given. */
  async function openExample(lang) {
    const res = await fetch("data/wallet.example.json", { cache: "no-cache" });
    const d = WalletFile.parse(await res.text());
    if(lang) d.settings.language = lang;
    _open(d, { kind: "example", name: "" });
  }

  /**
   * Gives the store the way to ask for a password: `fn({ name, attempt })` answers whether the person gave one which opened the
   * file, false for a person who gave up. `attempt(proof)` (`{ password }` or `{ recovery }`) tries a proof, and refuses with a
   * `Rules.RuleError` one which does not fit. Without it a sealed file is refused.
   */
  const unlockWith = (fn) => { unlock = fn; };

  /**
   * The text and the ring of a sealed file: by the ring the page holds where that still fits (a file read again), else by the
   * password the person gives; null when they give up. Nothing of the open wallet changes here.
   */
  async function _unseal(name, sealed, held) {
    if(!Browser.can("crypto")) throw new Rules.RuleError("err_crypt_unavailable");
    Crypt.check(sealed); // an envelope which no password could open is refused before anyone is asked for one
    const kept = held ? await Crypt.reopen(held, sealed) : null;
    if(kept) return kept;
    if(!unlock) throw new Rules.RuleError("err_file_locked");
    let opened = null;
    const given = await unlock({ name, attempt: async (proof) => { opened = await Crypt.open(sealed, proof); } });
    return given ? opened : null;
  }

  /** Whether two handles are of one file: the picker gives a new handle for a file it gave before. */
  const _sameFile = async (a, b) => !!a && !!b && (a === b || !!(await a.isSameEntry?.(b)));

  /**
   * The file read once more where it may not be as it was read: a write of the page into it, under way, is waited for, and then
   * its stamp is looked at. Null where what was read holds, or the browser does not let the file be read again.
   */
  async function _readAgain(f) {
    if(!f.handle) return null;
    if(writing && await _sameFile(writing.handle, f.handle)) await writing.done;
    return LocalFile.sameStamp(await LocalFile.stamp(f.handle), f.stamp) ? null : LocalFile.reopen(f.handle, false);
  }

  /**
   * Opens what was read of a file, sealed or plain. A refusal leaves the open wallet as it was, and so do a person who gives up
   * the password and an opening which another, begun after it, has overtaken. What is opened is what the file holds: it is
   * read again where it was written since, and looked at again where a write began while it was looked at.
   * @returns {Promise<boolean>} opened
   */
  async function _openFile(f, held = null) {
    const turn = ++asked;
    for(let read = 1; ; read++) {
      let text = f.text, next = null;
      if(Crypt.isSealed(text)) {
        const got = await _unseal(f.name, text, held);
        if(!got) return false;
        ({ text, ring: next } = got);
      }
      const wallet = WalletFile.parse(text), begun = writes;
      const again = read < READS ? await _readAgain(f) : null;
      if(turn !== asked) return false;
      if(!again && (writes === begun || read >= READS)) {
        _open(wallet, { kind: "local", name: f.name }, f.handle, f.stamp || null, false, next);
        return true;
      }
      [f, held] = [again || f, next];
    }
  }

  /**
   * Opens a wallet made in the page which is in no file yet (see `Start.fresh`): its source is `{ kind: "new", name: "" }`,
   * and it is unsaved from the start (status `dirty`) until it is saved as a file or downloaded; nothing saves itself. The
   * store keeps a copy of its own, so what happens to `wallet` afterwards changes nothing of the open one. The wallet passes
   * the check a file passes on opening (`WalletFile.parse`); one which would not open, or is no wallet, throws its problems, and the
   * wallet which was open stays open.
   * @param {object} wallet
   */
  function openNew(wallet) {
    if(!wallet || typeof wallet !== "object" || Array.isArray(wallet)) throw new Error("Not a valid wallet");
    const copy = WalletFile.parse(WalletFile.serialize(wallet));
    _open(copy, { kind: "new", name: "" }, null, null, true);
  }

  /** Lets the user choose a file and opens it; false when none is chosen, or its password is given up. */
  async function openLocal() {
    const f = await LocalFile.open();
    return f ? _openFile(f) : false;
  }

  /** Opens a remembered file; false when the browser does not let us in (see `LocalFile.reopen`), or its password is given up. */
  async function openRemembered(known, ask = false) {
    const f = await LocalFile.reopen(known, ask);
    return f ? _openFile(f) : false;
  }

  /** Reads the open file again from the disk, dropping the changes made here; a sealed one asks for a password only where the ring held does not open it. */
  async function reloadFromDisk() {
    if(!handle) return false;
    const held = sealing, f = await LocalFile.reopen(handle, true);
    return f ? _openFile(f, held) : false;
  }

  /** The open file's handle, where the browser gave one. */
  const fileHandle = () => handle;

  // ------------------------------------------------------------ change

  /**
   * Why the change cannot be taken. With nothing against it the day's snapshot is
   * made, and the wallet has to pass with that too: numbers out of all proportion
   * add up to no number.
   */
  function _against() {
    const found = WalletFile.check(data); // first: a broken wallet may have no snapshot to make
    if(found.length) return found;
    WalletHistory.upsertSnapshot(data);
    return WalletFile.check(data);
  }

  /**
   * The one way in for a change: call after every change of the data. A refused
   * change is undone and nothing is saved; `get()` then gives a new object. It does
   * not throw: whatever the check, the snapshot or the writing of the text throws
   * refuses the change.
   * @returns {string[]} why it was refused (see `WalletFile.check`, or the message of
   *   what was thrown); empty: accepted
   */
  function changed() {
    let found, text;
    try {
      found = _against();
      if(!found.length) text = WalletFile.serialize(data);
    }
    catch(e) { found = [e?.message ?? String(e)]; }
    if(found.length) {
      if(accepted) data = JSON.parse(accepted); // nothing to go back to before a wallet is open
      return found;
    }
    accepted = text;
    _touch();
    return found;
  }

  /** What the file has to hold has changed: it is unsaved, and is saved by itself where it can be. */
  function _touch() {
    rev += 1;
    if(status !== "conflict") status = "dirty";
    emit();
    _schedule();
  }

  // ------------------------------------------------------------ seal

  /**
   * From now on every way out of the wallet is sealed with `next` (a ring of `Crypt`): what the file holds changes, the wallet
   * does not. The example is refused: it is no one's data and is in no file.
   */
  function sealWith(next) {
    if(source.kind === "example") throw new Rules.RuleError("err_seal_example");
    sealing = next;
    _touch();
  }

  /** From now on the file is plain text again; whether it may be, the caller has asked (`Crypt.prove`). Nothing where it was plain. */
  function unseal() {
    if(!sealing) return;
    sealing = null;
    _touch();
  }

  // ------------------------------------------------------------ save

  /**
   * Saves into the file the wallet came from, after any save still running.
   * @param {{force?: boolean}} [opts]  force: write even over a file changed elsewhere
   * @returns {Promise<boolean>} saved
   */
  function save(opts = {}) {
    clearTimeout(timer);
    const run = queue.then(() => _save(opts));
    queue = run.catch(() => {});
    return run;
  }

  /** The open wallet as a way out takes it: everything it has to be of one moment with, the text, the ring and the file. */
  const _now = () => ({ at: rev, text: WalletFile.serialize(data), ring: sealing, handle, stamp, name: source.name, opens });
  /** What goes out for it: the text, sealed where the wallet is. A refusal of the sealing is thrown, and nothing has gone out. */
  const _out = async (now) => now.ring ? Crypt.seal(now.ring, now.text) : now.text;

  /** A write into a file, known to the store while it is under way: an opening of that very file waits for it. */
  async function _write(h, text) {
    writes += 1;
    const write = LocalFile.write(h, text);
    writing = { handle: h, done: write.then(() => {}, () => {}) };
    try { return await write; }
    finally { writing = null; }
  }

  async function _save({ force = false } = {}) {
    if(!canSaveInPlace()) { if(unsaved()) _setStatus("dirty"); return false; }
    if(!unsaved() && status === "saved") return true;
    if(status === "conflict" && !force) return false;
    const now = _now(), h = now.handle;
    try {
      _setStatus("saving");
      if(!(await LocalFile.permit(h, "write"))) {
        if(h === handle) _setStatus("error", new Error("No permission to write the file"));
        return false;
      }
      const text = await _out(now);
      const changed = !force && now.stamp && !LocalFile.sameStamp(await LocalFile.stamp(h), now.stamp);
      // the file was read again meanwhile (here, or by a handle the picker gave for it anew): the page holds what it has now
      if(opens !== now.opens && await _sameFile(h, handle)) return false;
      if(changed) {
        if(h === handle) _setStatus("conflict");
        return false;
      }
      const written = await _write(h, text);
      if(h !== handle || opens !== now.opens) return false; // another wallet was opened meanwhile
      if(!written) { _setStatus("error", new Error("No permission to write the file")); return false; }
      stamp = written;
      savedRev = now.at;
      _setStatus(rev === now.at ? "saved" : "dirty");
      if(rev !== now.at) _schedule();
      return true;
    }
    catch(e) {
      if(h === handle) _setStatus("error", e);
      return false;
    }
  }

  /**
   * Downloads the wallet as a file (the way to save on phones and for the example), sealed where the wallet is. A refusal of the
   * sealing is thrown, and nothing is downloaded.
   */
  async function download() {
    const now = _now();
    LocalFile.download(await _out(now), now.name);
    if(opens === now.opens && !canSaveInPlace()) {
      savedRev = now.at;
      _setStatus(rev === savedRev ? "saved" : "dirty");
    }
  }

  /**
   * "Save as" a new local file: the browser's file picker writes it and the file is the open one from then on, which saves
   * itself; where the browser has no such picker the file is downloaded (see `LocalFile.saveAs`), which counts as saved. A
   * project which is in no file yet (source "new") is a local file after either, named as the file is, and one saved by a
   * download has no handle to write into: it is unsaved again at the next change, as a file the page cannot write is. A
   * "Save as" which is given up changes nothing. The wallet is sealed, where it is, before the picker opens, so that a refusal
   * of the sealing leaves no file behind; sealing with a ring takes no password and far less than the moment a browser
   * gives after a click to open its picker.
   * @returns {Promise<boolean>} saved
   */
  async function saveAsLocal() {
    clearTimeout(timer);
    const now = _now();
    let res = null;
    try { res = await LocalFile.saveAs(await _out(now), now.name); }
    finally { if(!res && unsaved()) _schedule(); } // given up, or refused: what was to be saved is to be saved still
    if(!res) return false;
    if(res.handle) writes += 1; // a file written: an opening which looked at it just before looks again
    if(opens !== now.opens) { // another wallet was opened meanwhile: the file made is not its file
      // unless it is the very one it was read from: written over since, which the page has to say
      if(await _sameFile(res.handle, handle) && !LocalFile.sameStamp(res.stamp, stamp)) _setStatus("conflict");
      return true;
    }
    if(res.handle) {
      source = { kind: "local", name: res.name };
      handle = res.handle;
      stamp = res.stamp || null;
    }
    else if(source.kind === "new") source = { kind: "local", name: res.name };
    if(res.handle || !canSaveInPlace()) savedRev = now.at;
    _setStatus(rev === savedRev ? "saved" : "dirty");
    if(rev !== savedRev) _schedule();
    return true;
  }

  return {
    get, state, onChange, unsaved,
    openExample, openNew, openLocal, openRemembered, reloadFromDisk, fileHandle,
    unlockWith, sealWith, unseal, ring,
    changed, save, download, saveAsLocal,
  };
})();
