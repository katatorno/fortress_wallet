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
// Nothing of the wallet is kept in the browser: it lives in this page's memory
// and in your file. What may be remembered between visits is in remember.js.

const Store = (() => {
  const AUTOSAVE_MS = 800;

  let data = null;
  let accepted = "";          // the wallet as last accepted, in the text of a file
  let source = { kind: "example", name: "" };
  let handle = null;          // local file handle (File System Access API)
  let stamp = null;           // the file as it was read or written last
  let status = "saved";       // saved | dirty | saving | conflict | error
  let error = null;
  let timer = null;
  let rev = 0, savedRev = 0;  // the count of changes; the count the file holds
  let queue = Promise.resolve();
  const subs = new Set();

  // ------------------------------------------------------------ state

  const canSaveInPlace = () => source.kind === "local" && !!handle;
  /** Whether leaving now would lose changes. */
  const unsaved = () => source.kind !== "example" && rev !== savedRev;
  /** The open wallet. */
  const get = () => data;
  /** The state of the open wallet: its `data` and `source`, `status` (saved, dirty, saving, conflict or error), the `error`, whether it `canSaveInPlace` and is `unsaved`. */
  const state = () => ({ data, source, status, error, canSaveInPlace: canSaveInPlace(), unsaved: unsaved() });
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

  function _open(newData, newSource, newHandle = null, newStamp = null, unsavedFirst = false) {
    clearTimeout(timer);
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

  const _openFile = (f) => _open(WalletFile.parse(f.text), { kind: "local", name: f.name }, f.handle, f.stamp || null);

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

  /** Lets the user choose a file and opens it; false when none is chosen. */
  async function openLocal() {
    const f = await LocalFile.open();
    if(!f) return false;
    _openFile(f);
    return true;
  }

  /** Opens a remembered file; false when the browser does not let us in (see `LocalFile.reopen`). */
  async function openRemembered(known, ask = false) {
    const f = await LocalFile.reopen(known, ask);
    if(!f) return false;
    _openFile(f);
    return true;
  }

  /** Reads the open file again from the disk, dropping the changes made here. */
  async function reloadFromDisk() {
    if(!handle) return false;
    return openRemembered(handle, true);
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
    rev += 1;
    if(status !== "conflict") status = "dirty";
    emit();
    _schedule();
    return found;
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

  async function _save({ force = false } = {}) {
    if(!canSaveInPlace()) { if(unsaved()) _setStatus("dirty"); return false; }
    if(!unsaved() && status === "saved") return true;
    if(status === "conflict" && !force) return false;
    const at = rev, text = WalletFile.serialize(data), h = handle;
    try {
      _setStatus("saving");
      if(!(await LocalFile.permit(h, "write"))) {
        _setStatus("error", new Error("No permission to write the file"));
        return false;
      }
      if(!force && stamp && !LocalFile.sameStamp(await LocalFile.stamp(h), stamp)) {
        if(h === handle) _setStatus("conflict");
        return false;
      }
      const written = await LocalFile.write(h, text);
      if(h !== handle) return false; // another file was opened meanwhile
      if(!written) { _setStatus("error", new Error("No permission to write the file")); return false; }
      stamp = written;
      savedRev = at;
      _setStatus(rev === at ? "saved" : "dirty");
      if(rev !== at) _schedule();
      return true;
    }
    catch(e) {
      if(h === handle) _setStatus("error", e);
      return false;
    }
  }

  /** Downloads the wallet as a file (the way to save on phones and for the example). */
  function download() {
    LocalFile.download(WalletFile.serialize(data), source.name);
    if(!canSaveInPlace()) {
      savedRev = rev;
      _setStatus("saved");
    }
  }

  /**
   * "Save as" a new local file: the browser's file picker writes it and the file is the open one from then on, which saves
   * itself; where the browser has no such picker the file is downloaded (see `LocalFile.saveAs`), which counts as saved. A
   * project which is in no file yet (source "new") is a local file after either, named as the file is, and one saved by a
   * download has no handle to write into: it is unsaved again at the next change, as a file the page cannot write is. A
   * "Save as" which is given up changes nothing.
   * @returns {Promise<boolean>} saved
   */
  async function saveAsLocal() {
    clearTimeout(timer);
    const at = rev;
    const res = await LocalFile.saveAs(WalletFile.serialize(data), source.name);
    if(!res) return false;
    if(res.handle) {
      source = { kind: "local", name: res.name };
      handle = res.handle;
      stamp = res.stamp || null;
    }
    else if(source.kind === "new") source = { kind: "local", name: res.name };
    if(res.handle || !canSaveInPlace()) savedRev = at;
    _setStatus(rev === savedRev ? "saved" : "dirty");
    if(rev !== savedRev) _schedule();
    return true;
  }

  return {
    get, state, onChange, unsaved,
    openExample, openNew, openLocal, openRemembered, reloadFromDisk, fileHandle,
    changed, save, download, saveAsLocal,
  };
})();
