// .tests/store.test.cjs
//
// Saving the open wallet (scripts/core/store.js): the autosave, a change made
// while a save runs, saves one after another, a refused permission, a file changed
// on the disk by something else, downloads, the example, changes refused as the
// wallet would not open with them, one change of every place in a wallet: what
// is accepted opens again, and a wallet made in the page which is in no file yet
// (Store.openNew), and a file sealed with a password: opened, read again, saved,
// switched on and off, what happens meanwhile, and a file opened while the page writes
// it. The disk, the browser's permission, the file picker and the timers are stood in
// for, the WebCrypto is the real one.
//
// In detail, what it holds: Saving: the autosave, changes during a save, a file changed elsewhere, downloads; a change
// the wallet would not open with, or one that throws, is refused and undone; a project made in the page, in no file yet
// (unsaved from the start, its own copy, saved as a file by the picker or by a download, which is a file of that name
// the page cannot write, or given up). A sealed file: asked for by name and tried while the wallet stays open; given up,
// wrong, unsupported or in a browser without WebCrypto it changes nothing; read again with the ring held; every way out
// is an envelope, a refusal of the sealing leaves the file as it was, and a late answer or a late write never reaches another wallet.
// An opening of the file being written waits for the write and reads it again; one of another file waits for nothing.
// Run: tonka test fortress_wallet   (or: node .tests/store.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");

const EXAMPLE = readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8");

const { ok, done } = require("./check.cjs");


/** A disk holding a file and a second one, a browser that may refuse, and timers run by hand. */
function world({ withHandle = true } = {}) {
  const file = { text: EXAMPLE, modified: 1 }, other = { text: EXAMPLE, modified: 1 };
  const otherHandle = { name: "x.json" };
  const diskOf = (h) => h === otherHandle ? other : file;
  /** A handle of the first file: the picker gives a new one for a file it gave before. */
  const handleOfFile = () => ({ name: "w.json", isSameEntry: async (o) => !!o && diskOf(o) === file });
  const stampOf = (f) => ({ modified: f.modified, size: f.text.length });
  const stampNow = () => stampOf(file);
  const handle = withHandle ? handleOfFile() : null;
  const readAs = (h) => ({ name: h?.name || "w.json", text: diskOf(h).text, handle: h, stamp: h ? stampOf(diskOf(h)) : null });
  const w = { file, other, otherHandle, twin: handleOfFile, picks: null, writes: [], downloads: [], permitted: true, hold: null, timers: new Map(), picker: "file", saved: [], logged: [],
    holdPermit: null, holdStamp: null, holdSaving: null, looks: 0, restless: false };
  /** Waits where a check holds the next step of this kind, and that one only. */
  const pause = async (name) => {
    const held = w[name];
    w[name] = null;
    if(held) await held;
  };
  let id = 0;
  const LocalFile = {
    sameStamp: (a, b) => !!a && !!b && a.modified === b.modified && a.size === b.size,
    open: async () => { const h = w.picks || handle; w.picks = null; return readAs(h); }, // `picks`: the handle the picker gives next
    reopen: async (h) => { await w.onRead?.(); return readAs(h?.name ? h : handle); },
    permit: async () => { await pause("holdPermit"); return w.permitted; },
    stamp: async (h) => {
      const now = stampOf(diskOf(h)); // what was seen when the look began
      await pause("holdStamp");
      if(w.restless && ++w.looks > 30) throw new Error("looked at for ever");
      return w.restless ? { ...now, modified: now.modified + w.looks } : now;
    },
    write: async (h, text) => {
      await pause("hold");
      if(!w.permitted) return null;
      w.writes.push(text);
      diskOf(h).text = text;
      diskOf(h).modified += 1;
      return stampOf(diskOf(h));
    },
    download: (text) => w.downloads.push(text),
    // "Save as": the picker makes a file ("file"), is closed with no choice ("cancel") or is none, so that a download is made ("download");
    // with "same" the person chooses the file which is there
    saveAs: async (text, suggested) => {
      await pause("holdSaving");
      w.saved.push({ text, suggested });
      if(w.picker === "cancel") return null;
      if(w.picker === "download") return { name: suggested || "fortress-wallet.json", handle: null, stamp: null };
      file.text = text;
      file.modified += 1;
      if(w.picker === "same") return { name: "w.json", handle: handleOfFile(), stamp: stampNow() };
      return { name: "chosen.json", handle: { name: "chosen.json" }, stamp: stampNow() };
    },
  };
  // the WebCrypto, which a check can stall (the sealing takes a moment) or break (what reads back is not what was written)
  w.holdEncrypt = null;
  w.corrupt = false;
  const real = globalThis.crypto.subtle;
  const crypto = {
    getRandomValues: (a) => globalThis.crypto.getRandomValues(a),
    subtle: {
      importKey: (...a) => real.importKey(...a),
      deriveKey: (...a) => real.deriveKey(...a),
      encrypt: async (...a) => {
        const held = w.holdEncrypt;
        w.holdEncrypt = null; // only the next one waits
        if(held) await held;
        return real.encrypt(...a);
      },
      decrypt: async (...a) => {
        const out = await real.decrypt(...a);
        if(!w.corrupt) return out;
        const bytes = new Uint8Array(out.slice(0));
        bytes[bytes.length - 1] ^= 1;
        return bytes.buffer;
      },
    },
  };
  const globals = {
    LocalFile,
    window: {},
    crypto,
    console: Object.fromEntries(["log", "info", "warn", "error"].map(k => [k, (...a) => w.logged.push(a.map(String).join(" "))])),
    setTimeout: (fn) => { w.timers.set(++id, fn); return id; },
    clearTimeout: (t) => w.timers.delete(t),
    fetch: async () => ({ text: async () => EXAMPLE }),
  };
  const { ctx, run, ...modules } = loadCore(["browser.js", "store.js"], globals);
  Object.assign(w, modules); // by name, from the context the store runs in
  w.Store = run("Store");
  w.can = ctx.window; // what the browser can do, as app.html's check would leave it (`FortressCaps`)
  w.run = run;
  /** Runs the timers due, as the time passing would, and waits for what they started. */
  w.tick = async () => {
    const due = [...w.timers.values()];
    w.timers.clear();
    await Promise.all(due.map(fn => fn()));
  };
  /** Holds the next write, and that one only, until `release()`. */
  w.holdWrites = () => { let release; w.hold = new Promise(r => { release = r; }); return () => release(); };
  /** Holds the next sealing, and that one only, until `release()`. */
  w.holdSealing = () => { let release; w.holdEncrypt = new Promise(r => { release = r; }); return () => release(); };
  /** Holds the next asking for the permission to write, or the next look at a file's stamp, until `release()`. */
  w.holdPermission = () => { let release; w.holdPermit = new Promise(r => { release = r; }); return () => release(); };
  w.holdLooking = () => { let release; w.holdStamp = new Promise(r => { release = r; }); return () => release(); };
  /** Holds the next "Save as" in its picker until `release()`. */
  w.holdSaveAs = () => { let release; w.holdSaving = new Promise(r => { release = r; }); return () => release(); };
  return w;
}
/** Waits until `done()` holds, for what takes real time (a key being made); false where it never does. */
const until = async (done) => {
  for(let i = 0; i < 1000 && !done(); i++) await new Promise(r => setTimeout(r, 5));
  return !!done();
};
const moment = () => new Promise(r => setTimeout(r, 30));
const notes = (text) => JSON.parse(text).strategy_notes;
const change = (w, note) => { w.Store.get().strategy_notes = note; return w.Store.changed(); };

/** An instrument put into the wallet past the rules of its form, and what `changed` answers. */
function addInstrument(w, fields) {
  const { Buckets, Dates, Store, WalletFile } = w;
  const data = Store.get();
  const bucket = Object.keys(data.buckets)[0];
  const asset = WalletFile.instrument({
    name: "New", ticker: "", category: data.buckets[bucket].category, bucket,
    currency: "EUR", opening_quantity: 0, price: 0, unit: "pcs", price_updated: Dates.today(), ...fields,
  });
  data.assets.push(asset);
  Buckets.rebalance(data, bucket);
  return Store.changed();
}
/** The message of opening a file with this text, "" when it opens. */
const refusal = (w, text) => { try { w.WalletFile.parse(text); return ""; } catch(e) { return e.message; } };

// the wallet's maps, by their paths: the rest of its objects are records
const MAPS = /^(categories|buckets|settings\.fx|prices(\.[^.]+)?|fx_history(\.[^.]+)?|assets\.\d+\.price_asked)$/;
/** The places in a wallet, as paths: every key of a record, the first element of a list or map. */
function places(value, at = []) {
  if(!value || typeof value !== "object") return [];
  const keys = Object.keys(value);
  const taken = Array.isArray(value) || MAPS.test(at.join(".")) ? keys.slice(0, 1) : keys;
  return taken.flatMap(k => [[...at, k], ...places(value[k], [...at, k])]);
}

(async () => {
  // ---------------------------------------------------------- the autosave
  {
    const w = world();
    await w.Store.openLocal();
    ok("an opened file is saved", w.Store.state().status === "saved" && !w.Store.unsaved());
    change(w, "one");
    ok("a change is unsaved and a save is due", w.Store.state().status === "dirty" && w.Store.unsaved() && w.timers.size === 1);
    await w.tick();
    ok("the autosave writes the change", w.writes.length === 1 && notes(w.file.text) === "one");
    ok("then everything is saved", w.Store.state().status === "saved" && !w.Store.unsaved());
  }

  // ---------------------------------------------------------- a change while saving
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    const release = w.holdWrites();
    const saving = w.tick();
    await new Promise(r => setImmediate(r));
    ok("the save is running", w.Store.state().status === "saving");
    change(w, "two");
    release();
    await saving;
    ok("a change made during the save stays unsaved", w.Store.unsaved() && w.Store.state().status === "dirty",
      JSON.stringify(w.Store.state().status));
    ok("the file holds what was there when the save began", notes(w.file.text) === "one");
    ok("another save is due", w.timers.size === 1);
    await w.tick();
    ok("which writes the later change", notes(w.file.text) === "two" && !w.Store.unsaved());
  }

  // ---------------------------------------------------------- saves one after another
  {
    const w = world();
    await w.Store.openLocal();
    const release = w.holdWrites();
    change(w, "one");
    const first = w.Store.save();
    await new Promise(r => setImmediate(r)); // the first save has begun and waits on the disk
    change(w, "two");
    const second = w.Store.save();
    await new Promise(r => setImmediate(r)); // time enough for a second save running beside the first to write
    release();
    await Promise.all([first, second]);
    ok("saves never overtake each other", w.writes.map(notes).join() === "one,two" && notes(w.file.text) === "two",
      w.writes.map(notes).join());
  }

  // ---------------------------------------------------------- no permission
  {
    const w = world();
    await w.Store.openLocal();
    w.permitted = false;
    change(w, "one");
    await w.tick();
    ok("a refused permission is an error, not a save", w.Store.state().status === "error" && w.Store.unsaved() && !w.writes.length);
  }

  // ---------------------------------------------------------- changed elsewhere
  {
    const w = world();
    await w.Store.openLocal();
    w.file.text = EXAMPLE.replace('"strategy_notes": "', '"strategy_notes": "tool ');
    w.file.modified += 1;
    change(w, "mine");
    await w.tick();
    ok("a file changed elsewhere is not written over", w.Store.state().status === "conflict" && !w.writes.length
      && notes(w.file.text).startsWith("tool "));
    change(w, "mine again");
    ok("a further change keeps the conflict and saves nothing", w.Store.state().status === "conflict" && !w.timers.size);
    ok("leaving would lose the changes", w.Store.unsaved());
    ok("writing this version is a choice", await w.Store.save({ force: true }) && notes(w.file.text) === "mine again"
      && w.Store.state().status === "saved");
  }
  {
    const w = world();
    await w.Store.openLocal();
    w.file.text = EXAMPLE.replace('"strategy_notes": "', '"strategy_notes": "tool ');
    w.file.modified += 1;
    change(w, "mine");
    await w.tick();
    await w.Store.reloadFromDisk();
    ok("reading the file again takes what is on the disk", notes(JSON.stringify(w.Store.get())).startsWith("tool ")
      && w.Store.state().status === "saved" && !w.Store.unsaved());
  }

  // ---------------------------------------------------------- download and the example
  {
    const w = world({ withHandle: false });
    await w.Store.openLocal();
    change(w, "one");
    ok("without writing in place nothing is scheduled", w.Store.state().status === "dirty" && !w.timers.size);
    await w.Store.download();
    ok("a download carries the changes and counts as saved", w.downloads.length === 1 && notes(w.downloads[0]) === "one"
      && !w.Store.unsaved());
  }
  {
    const w = world();
    await w.Store.openExample("pl");
    change(w, "one");
    ok("changes to the example never hold the page", !w.Store.unsaved() && !w.timers.size);
  }

  // ---------------------------------------------------------- a change the wallet would not open with
  {
    const w = world();
    await w.Store.openLocal();
    const before = w.WalletFile.serialize(w.Store.get());
    const at = w.Store.get().assets.length;
    const found = addInstrument(w, { price: -5 });
    ok("a negative price is refused, naming where", found.length === 1 && found[0].startsWith(`assets[${at}].price:`),
      JSON.stringify(found));
    ok("the wallet is as it was before the change", w.WalletFile.serialize(w.Store.get()) === before);
    ok("the status stays and no save is due", w.Store.state().status === "saved" && !w.Store.unsaved() && !w.timers.size);
    await w.tick();
    ok("nothing reaches the file", !w.writes.length && w.file.text === EXAMPLE);
    ok("after a refusal a good change is accepted", change(w, "one").length === 0);
    await w.tick();
    ok("and is saved as usual", w.writes.length === 1 && notes(w.file.text) === "one" && !w.Store.unsaved()
      && JSON.parse(w.file.text).assets.length === at, w.writes.length);
    ok("an accepted change takes the day's snapshot", JSON.parse(w.file.text).history.some(h => h.date === w.Dates.today()));
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    const before = w.WalletFile.serialize(w.Store.get());
    addInstrument(w, { price: -5 });
    ok("a refusal keeps the change accepted before it", w.WalletFile.serialize(w.Store.get()) === before);
    ok("which is still unsaved, its save still due", w.Store.state().status === "dirty" && w.Store.unsaved() && w.timers.size === 1);
    await w.tick();
    ok("and is saved without the refused one", w.writes.length === 1 && w.file.text === before, w.writes.length);
  }
  {
    const w = world();
    await w.Store.openExample("en");
    const before = w.WalletFile.serialize(w.Store.get());
    ok("the example is held to the same check", addInstrument(w, { price: -5 }).length === 1
      && w.WalletFile.serialize(w.Store.get()) === before);
    const found = addInstrument(w, { currency: "GBP" });
    ok("a change only the sums cannot take is refused too", found.length === 1 && found[0].includes("GBP")
      && w.WalletFile.serialize(w.Store.get()) === before, JSON.stringify(found));
    const huge = addInstrument(w, { price: 1e308, opening_quantity: 10 });
    ok("so is one whose numbers add up to no number", huge.some(p => /^history\[\d+\]\.net_worth:/.test(p))
      && w.WalletFile.serialize(w.Store.get()) === before, JSON.stringify(huge));
    ok("which leaves nothing that stops the next change", change(w, "one").length === 0);
  }

  // ---------------------------------------------------------- a change that throws
  {
    const w = world();
    await w.Store.openLocal();
    const before = w.WalletFile.serialize(w.Store.get());
    // what throws in each step: the check, the snapshot, the writing of the text
    const cases = [
      ["the check", (d) => Object.defineProperty(d, "strategy_notes", { get() { throw null; }, enumerable: true })],
      ["the snapshot", (d) => { d.history.constructor = 7; }],
      ["the writing of the text", (d) => { d.house.extra = 1n; }],
    ];
    for(const [step, break_] of cases) {
      break_(w.Store.get());
      let found, threw = "";
      try { found = w.Store.changed(); } catch(e) { threw = String(e); }
      ok(`what ${step} throws refuses the change, with its message`, !threw && found.length === 1 && !!found[0],
        threw || JSON.stringify(found));
      ok(`after ${step} threw the wallet is as it was, nothing to save`, w.WalletFile.serialize(w.Store.get()) === before
        && w.Store.state().status === "saved" && !w.timers.size);
    }
    ok("and the next good change is accepted", change(w, "one").length === 0);
    const off = w.Store.onChange(() => { throw new Error("a listener broke"); });
    const log = console.error;
    console.error = () => {}; // what the store says about the listener
    let threw = "";
    try { change(w, "two"); await w.tick(); } catch(e) { threw = e.message; }
    finally { console.error = log; off(); }
    ok("a listener that throws takes neither the change nor its save down", !threw && notes(w.file.text) === "two", threw);
  }

  // ---------------------------------------------------------- one change of every place
  {
    const w = world();
    await w.Store.openLocal();
    // an element in every list and map the example leaves empty
    const live = w.Store.get();
    const [asset] = live.assets, [account] = live.cash;
    w.Transactions.add(live, asset.id, "buy", 1, 10);
    w.Cash.add(live, account.id, 10);
    live.mortgage.events.push(w.Mortgage.nextPaymentEvent(live.mortgage));
    w.WalletHistory.addPrice(live, asset.id, "2026-01-02", null, 10);
    live.fx_history["2026-01-02"] = { USD: 1.1 };
    asset.price_asked = { days: ["2026-01-02", "2026-01-02"] };
    asset.bond_kind = "EDO";
    asset.bond_rates = [7];
    live.fx_asked = { from: "2026-01-02", to: "2026-01-02", currencies: ["USD"] };
    w.Store.changed();
    await w.tick();
    const start = w.file.text;
    const at = places(JSON.parse(start));
    const empty = at.filter(p => { const v = p.reduce((o, k) => o[k], JSON.parse(start));
      return v && typeof v === "object" && !Object.keys(v).length; });
    ok("every list and map has an element to change", !empty.length, empty.map(p => p.join(".")).join(", "));

    const values = [["a number", () => 7], ["NaN", () => NaN], ["Infinity", () => Infinity], ["text", () => "x"],
      ["null", () => null], ["{}", () => ({})], ["[]", () => []], ["removed", null]];
    const broken = [], kept = [];
    let accepted = 0, refused = 0;
    for(const place of at) {
      for(const [name, value] of values) {
        w.file.text = start;
        await w.Store.reloadFromDisk();
        const parent = place.slice(0, -1).reduce((o, k) => o[k], w.Store.get());
        if(value) parent[place.at(-1)] = value();
        else delete parent[place.at(-1)]; // in a list this leaves a hole
        const writes = w.writes.length;
        const found = w.Store.changed();
        await w.tick();
        const what = `${place.join(".")} = ${name}`;
        if(found.length) {
          refused += 1;
          if(w.writes.length !== writes || w.WalletFile.serialize(w.Store.get()) !== start) kept.push(what);
        }
        else {
          accepted += 1;
          const why = w.writes.length === writes + 1 ? refusal(w, w.file.text) : "nothing written";
          if(why) broken.push(`${what}: ${why}`);
        }
      }
    }
    ok("several hundred changes, some accepted and some refused", accepted + refused >= 300 && accepted > 0 && refused > 0,
      `${accepted} accepted, ${refused} refused`);
    ok("what an accepted change saves opens again", !broken.length, `${broken.length}: ${broken.slice(0, 8).join("\n       ")}`);
    ok("a refused change leaves the wallet as it was", !kept.length, `${kept.length}: ${kept.slice(0, 8).join(", ")}`);
  }

  // ---------------------------------------------------------- a wallet made in the page, in no file yet
  {
    const w = world();
    const fresh = () => w.Start.fresh("pl", ["equities", "bonds"]);
    const made = fresh();
    const was = w.WalletFile.serialize(made);
    w.Store.openNew(made);
    const st = w.Store.state();
    ok("it is a new project: its source says so, it is unsaved from the start and the status says it", JSON.stringify(st.source) === '{"kind":"new","name":""}'
      && w.Store.unsaved() && st.unsaved && st.status === "dirty" && !st.canSaveInPlace && w.Store.fileHandle() === null);
    ok("nothing is scheduled and nothing is written: it saves nothing by itself", !w.timers.size && !w.writes.length && !w.downloads.length && !w.saved.length);
    made.settings.language = "pt";
    made.categories.equities.target_pct = 1;
    made.buckets = {};
    ok("the store keeps a copy of its own: what becomes of the object given changes nothing of the open one", w.Store.get() !== made
      && w.WalletFile.serialize(w.Store.get()) === was && w.Store.get().settings.language === "pl");
    ok("a change keeps it unsaved, and still schedules nothing", change(w, "one").length === 0 && w.Store.state().status === "dirty" && w.Store.unsaved() && !w.timers.size);
    await w.tick();
    ok("and a tick of the timers writes nothing", !w.writes.length && w.Store.unsaved());
    ok("an accepted change takes the day's snapshot as in a file", w.Store.get().history.some(h => h.date === w.Dates.today()));
    ok("a refused change is undone as in a file, and the project stays unsaved", (() => {
      const kept = w.WalletFile.serialize(w.Store.get());
      const found = addInstrument(w, { price: -5 });
      return found.length === 1 && w.WalletFile.serialize(w.Store.get()) === kept && w.Store.state().status === "dirty" && w.Store.unsaved();
    })());
    ok("there is no file to read again", await w.Store.reloadFromDisk() === false);
  }
  {
    const w = world();
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    await w.Store.download();
    ok("a download counts it as saved, as it does a file the page cannot write", w.downloads.length === 1 && !w.Store.unsaved() && w.Store.state().status === "saved"
      && w.Store.state().source.kind === "new" && w.WalletFile.parse(w.downloads[0]).categories.metals.target_pct === 100);
    change(w, "later");
    ok("a change after it is unsaved again", w.Store.unsaved() && w.Store.state().status === "dirty");
  }
  {
    const w = world();
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    change(w, "one");
    ok("saving it as a file turns it into a local file", await w.Store.saveAsLocal() === true && w.saved.length === 1 && notes(w.saved[0].text) === "one"
      && JSON.stringify(w.Store.state().source) === '{"kind":"local","name":"chosen.json"}' && w.Store.state().canSaveInPlace && !w.Store.unsaved()
      && w.Store.state().status === "saved" && notes(w.file.text) === "one");
    change(w, "two");
    ok("which saves itself from then on", w.timers.size === 1 && w.Store.state().status === "dirty");
    await w.tick();
    ok("so the next change is written into it", w.writes.length === 1 && notes(w.file.text) === "two" && !w.Store.unsaved() && w.Store.state().status === "saved");
  }
  {
    const w = world();
    w.picker = "cancel";
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    change(w, "one");
    ok("a Save as which is given up leaves it new, unsaved and with no file", await w.Store.saveAsLocal() === false
      && JSON.stringify(w.Store.state().source) === '{"kind":"new","name":""}' && w.Store.unsaved() && w.Store.state().status === "dirty" && !w.Store.state().canSaveInPlace
      && !w.timers.size && !w.writes.length);
    ok("and it can be saved afterwards", (() => { w.picker = "file"; return true; })() && await w.Store.saveAsLocal() === true && w.Store.state().source.kind === "local");
  }
  {
    const w = world();
    w.picker = "download";
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    change(w, "one");
    const text = w.WalletFile.serialize(w.Store.get());
    ok("where the picker is a download, a project saved as a file is a local file all the same: named as the file downloaded, saved, with no handle, and nothing saves itself",
      await w.Store.saveAsLocal() === true && JSON.stringify(w.Store.state().source) === '{"kind":"local","name":"fortress-wallet.json"}'
      && !w.Store.unsaved() && w.Store.state().status === "saved" && !w.Store.state().canSaveInPlace && w.Store.fileHandle() === null
      && w.saved.length === 1 && w.saved[0].text === text && !w.timers.size && !w.writes.length);
    change(w, "two");
    ok("a change after it is unsaved, with no save due: it is a file the page cannot write, which the banner asks to download", w.Store.unsaved() && w.Store.state().status === "dirty"
      && !w.Store.state().canSaveInPlace && !w.timers.size);
    await w.tick();
    ok("and no tick writes it, while a download counts it as saved again, under the name it has", !w.writes.length && w.Store.unsaved()
      && (await w.Store.download(), !w.Store.unsaved() && w.Store.state().status === "saved" && w.Store.state().source.name === "fortress-wallet.json" && w.downloads.length === 1));
  }
  {
    const w = world();
    w.picker = "download";
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    await w.Store.download();
    ok("a download alone (the button of a copy) keeps it a new project, as it was: saved, but in no file", w.Store.state().source.kind === "new" && !w.Store.unsaved()
      && w.Store.state().status === "saved");
    await w.Store.saveAsLocal();
    ok("and a Save as after it makes it the local file", w.Store.state().source.kind === "local" && !w.Store.unsaved());
  }
  {
    const w = world();
    w.picker = "download";
    await w.Store.openExample("en");
    const was = w.Store.state().source;
    change(w, "one");
    ok("the example saved by a download is the example still: only a project in no file becomes a file by it", await w.Store.saveAsLocal() === true
      && w.Store.state().source === was && w.Store.state().source.kind === "example");
  }
  {
    const w = world({ withHandle: false });
    w.picker = "download";
    await w.Store.openLocal();
    change(w, "one");
    ok("a file opened where the browser gives no handle stays the file it is, under its own name, when it is saved by a download", await w.Store.saveAsLocal() === true
      && JSON.stringify(w.Store.state().source) === '{"kind":"local","name":"w.json"}' && !w.Store.unsaved());
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    const open = w.Store.get(), source = w.Store.state().source, text = w.WalletFile.serialize(open);
    const bad = w.Start.fresh("en", ["metals"]);
    bad.settings.fx.USD = 0;
    let thrown = null;
    try { w.Store.openNew(bad); } catch(e) { thrown = e; }
    ok("a wallet which would not open is not opened: it throws what opening a file throws, and the wallet which was open stays open", typeof thrown?.message === "string"
      && thrown.message === refusal(w, w.WalletFile.serialize(bad)) && w.Store.get() === open && w.Store.state().source === source && w.WalletFile.serialize(w.Store.get()) === text
      && w.Store.state().canSaveInPlace && w.Store.unsaved() && w.timers.size === 1);
    ok("so is one which cannot be written as a text, or is no wallet at all", (() => {
      const loop = w.Start.fresh("en", ["metals"]);
      loop.self = loop;
      return [loop, null, undefined, 5, "text"].every(x => { try { w.Store.openNew(x); return false; } catch { return w.Store.get() === open && w.Store.state().source === source; } });
    })());
    ok("the change which was made stays unsaved and is saved as before", (await w.tick(), w.writes.length === 1 && notes(w.file.text) === "one"));
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    ok("a save was due for the file", w.timers.size === 1);
    w.Store.openNew(w.Start.fresh("en", ["bonds"]));
    ok("opening a new project takes the place of a file: its save no longer due, no handle, its stamp forgotten", !w.timers.size && w.Store.fileHandle() === null
      && w.Store.state().source.kind === "new" && w.Store.unsaved());
    await w.tick();
    ok("and nothing of it reaches the file", !w.writes.length && notes(w.file.text) === notes(EXAMPLE));
    await w.Store.openExample("en");
    ok("another wallet opened after it takes its place: the example is no project, and never held the page", w.Store.state().source.kind === "example" && !w.Store.unsaved()
      && w.Store.state().status === "saved");
    w.Store.openNew(w.Start.fresh("en", []));
    ok("a project with no category at all opens too, and is as unsaved", w.Store.unsaved() && Object.keys(w.Store.get().categories).length === 0);
  }

  // ---------------------------------------------------------- a sealed file
  // Envelopes made once, at the least number of rounds a file is read with (the store gives no cost of its own to Crypt).
  const COST = { iterations: 220000 };
  const PW = "made-up pass phrase of the suite", PW2 = "another made-up phrase of the suite";
  const maker = loadCore(); // only to make the envelopes: a ring stays with the module which made it
  const withNote = (note) => { const d = maker.WalletFile.parse(EXAMPLE); d.strategy_notes = note; return maker.WalletFile.serialize(d); };
  const one = await maker.Crypt.create({ password: PW, again: PW, name: "w.json" }, COST);
  const other = await maker.Crypt.create({ password: PW2, again: PW2, name: "w.json" }, COST);
  const SEALED = await maker.Crypt.seal(one.ring, withNote("sealed one"));
  const SEALED_OTHER = await maker.Crypt.seal(other.ring, withNote("sealed two"));
  // the same wallet key, another password: as a change of the password in another page leaves the file
  const SEALED_REKEYED = await maker.Crypt.seal(await maker.Crypt.change(one.ring, { password: PW }, { password: PW2, again: PW2, name: "w.json" }, COST), withNote("sealed, password changed elsewhere"));
  const SEALED_NO_WALLET = await maker.Crypt.seal(one.ring, '{"assets": 5}');
  const SEALED_NEWER = SEALED.replace('"version": 1', '"version": 2');
  const isSealed = (text) => maker.Crypt.isSealed(text);
  /** The wallet inside an envelope, its note. */
  const inside = async (text, password = PW) => notes((await maker.Crypt.open(text, { password })).text);
  /** A person who gives the password, and what they were asked: the names of the files. */
  const types = (password, asked) => async ({ name, attempt }) => { asked.push(name); await attempt({ password }); return true; };
  /** A world with the plain example open, and the next file of the disk the sealed one. */
  const sealedOnDisk = async (text = SEALED) => {
    const w = world();
    await w.Store.openLocal();
    w.file.text = text;
    w.file.modified += 1;
    return w;
  };
  /** What an async call was refused with: the key of a rule, the message of anything else, "" when it was not. */
  const refusedBy = async (fn) => { try { await fn(); return ""; } catch(e) { return e.key || e.message; } };
  /** What is open: the wallet, where it is from, the status, whether it is sealed. */
  const openNow = (w) => { const s = w.Store.state(); return [w.Store.get(), JSON.stringify(s.source), s.status, s.sealed, w.Store.fileHandle()]; };
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  {
    const w = await sealedOnDisk();
    const asked = [], during = [];
    const before = openNow(w);
    w.Store.unlockWith(async ({ name, attempt }) => {
      asked.push(name);
      during.push(openNow(w));
      await attempt({ password: PW });
      during.push(openNow(w));
      return true;
    });
    const opened = await w.Store.openLocal();
    ok("a sealed file is opened by the password asked for by the name of the file, and its wallet is the open one, saved, with the file's handle",
      opened === true && asked.join() === "w.json" && notes(w.WalletFile.serialize(w.Store.get())) === "sealed one" && w.Store.state().sealed
      && w.Store.state().status === "saved" && !w.Store.unsaved() && w.Store.state().source.kind === "local" && !!w.Store.fileHandle());
    ok("while the password is asked for and tried, the wallet open till then stays open", during.length === 2 && during.every(d => same(d, before)));
    ok("the state says sealed and nothing of the ring, the password or the file's text", Object.keys(w.Store.state()).sort().join()
      === "canSaveInPlace,data,error,sealed,source,status,unsaved" && w.Store.state().sealed === true && typeof w.Store.ring() === "object" && !!w.Store.ring());
    w.file.text = EXAMPLE;
    w.file.modified += 1;
    ok("a plain file opened after a sealed one is not sealed", await w.Store.openLocal() === true && !w.Store.state().sealed && w.Store.ring() === null && asked.length === 1);
  }
  {
    const w = await sealedOnDisk();
    const before = openNow(w);
    w.Store.unlockWith(async () => false);
    ok("a password which is given up opens nothing and changes nothing: the answer is false", await w.Store.openLocal() === false && same(openNow(w), before));
    w.Store.unlockWith(async ({ attempt }) => { await attempt({ password: PW }); return false; });
    ok("so is one given up after a proof which fitted", await w.Store.openLocal() === false && same(openNow(w), before));
  }
  {
    const w = await sealedOnDisk();
    const tried = [];
    w.Store.unlockWith(async ({ attempt }) => {
      tried.push(await refusedBy(() => attempt({ password: PW2 })));
      tried.push(await refusedBy(() => attempt({ recovery: "0000-0000-0000-0000-0000-0000-0000-0000" })));
      await attempt({ recovery: one.recovery });
      return true;
    });
    ok("a wrong password and a wrong code are refused by the attempt, and the recovery code opens the file", await w.Store.openLocal() === true
      && tried.join() === "err_crypt_wrong,err_crypt_wrong" && w.Store.state().sealed);
  }
  {
    const w = await sealedOnDisk();
    const before = openNow(w);
    ok("with no way to ask for a password a sealed file is refused in words, and the wallet stays open", await refusedBy(() => w.Store.openLocal()) === "err_file_locked" && same(openNow(w), before));
    const asked = [];
    w.Store.unlockWith(types(PW, asked));
    w.can.FortressCaps = { crypto: false };
    ok("a browser which cannot decrypt says so and asks for nothing, and the wallet stays open", await refusedBy(() => w.Store.openLocal()) === "err_crypt_unavailable" && !asked.length && same(openNow(w), before));
    w.can.FortressCaps = undefined;
    w.file.text = SEALED_NEWER;
    ok("an envelope of a kind the page does not know is refused, and the wallet stays open", await refusedBy(() => w.Store.openLocal()) === "err_crypt_newer" && same(openNow(w), before));
    ok("and no password is asked for it", !asked.length);
    for(const [what, text] of [["with a field damaged", JSON.stringify({ ...JSON.parse(SEALED), data: "!!!!" }, null, 1)], ["cut short", SEALED.slice(0, SEALED.length - 40)]]) {
      w.file.text = text;
      ok(`a sealed file ${what} is refused as damaged with no password asked, and the wallet stays open`, await refusedBy(() => w.Store.openLocal()) === "err_crypt_damaged" && !asked.length && same(openNow(w), before));
    }
    w.file.text = SEALED_NO_WALLET;
    ok("a sealed text which is no wallet is refused as a plain file is, and the wallet stays open", (await refusedBy(() => w.Store.openLocal())).length > 0 && same(openNow(w), before));
  }
  {
    const w = await sealedOnDisk();
    const asked = [];
    w.Store.unlockWith(types(PW, asked));
    ok("a remembered sealed file asks for its password too", await w.Store.openRemembered({}, false) === true && asked.length === 1 && w.Store.state().sealed);
  }
  {
    const w = await sealedOnDisk();
    let answer, began;
    const waiting = new Promise(r => { began = r; });
    w.Store.unlockWith(async ({ attempt }) => { began(); await new Promise(r => { answer = r; }); await attempt({ password: PW }); return true; });
    const first = w.Store.openLocal();
    await waiting;
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    const before = openNow(w);
    answer();
    ok("a password given late, after another wallet was opened, changes nothing", await first === false && same(openNow(w), before) && w.Store.state().source.kind === "new");
  }

  // ---------------------------------------------------------- read again
  {
    const w = await sealedOnDisk();
    const asked = [];
    w.Store.unlockWith(types(PW, asked));
    await w.Store.openLocal();
    w.file.text = SEALED_REKEYED;
    w.file.modified += 1;
    ok("a file of the same key read again asks for no password, and takes what is in the file now", await w.Store.reloadFromDisk() === true && asked.length === 1
      && notes(w.WalletFile.serialize(w.Store.get())) === "sealed, password changed elsewhere" && w.Store.state().sealed);
    change(w, "written after it");
    await w.tick();
    ok("and the next save keeps the password the file has now, not the old one", await refusedBy(() => maker.Crypt.open(w.file.text, { password: PW })) === "err_crypt_wrong"
      && await inside(w.file.text, PW2) === "written after it");
    w.file.text = SEALED_OTHER;
    w.file.modified += 1;
    w.Store.unlockWith(types(PW2, asked));
    ok("a file sealed with another key asks for the password", await w.Store.reloadFromDisk() === true && asked.length === 2 && notes(w.WalletFile.serialize(w.Store.get())) === "sealed two");
    w.file.text = EXAMPLE;
    w.file.modified += 1;
    ok("a file made plain elsewhere is read as plain, asking nothing", await w.Store.reloadFromDisk() === true && asked.length === 2 && !w.Store.state().sealed);
  }

  // ---------------------------------------------------------- the ways out
  {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    change(w, "saved sealed");
    await w.tick();
    ok("the autosave of a sealed wallet writes an envelope with the change in it and nothing of the wallet readable", w.writes.length === 1 && isSealed(w.writes[0])
      && !w.writes[0].includes("saved sealed") && await inside(w.writes[0]) === "saved sealed" && w.Store.state().status === "saved");
    await w.Store.download();
    ok("a download of a sealed wallet is an envelope", w.downloads.length === 1 && isSealed(w.downloads[0]) && await inside(w.downloads[0]) === "saved sealed");
    ok("\"Save as\" writes an envelope too", await w.Store.saveAsLocal() === true && isSealed(w.saved.at(-1).text) && await inside(w.saved.at(-1).text) === "saved sealed");
  }
  {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    change(w, "not written");
    const text = w.file.text;
    w.corrupt = true; // what reads back is not what was written: the sealing refuses
    await w.tick();
    ok("when the sealing refuses, the file is untouched and the wallet says it is not saved", !w.writes.length && w.file.text === text
      && w.Store.state().status === "error" && w.Store.state().error.key === "err_crypt_selfcheck" && w.Store.unsaved());
    ok("so a download is refused and nothing goes out", await refusedBy(() => w.Store.download()) === "err_crypt_selfcheck" && !w.downloads.length && w.Store.unsaved());
    ok("so is \"Save as\", which makes no file", await refusedBy(() => w.Store.saveAsLocal()) === "err_crypt_selfcheck" && !w.saved.length);
    ok("and leaves the autosave due", w.timers.size === 1);
    w.corrupt = false;
    ok("and the next save writes it", await w.Store.save() === true && await inside(w.file.text) === "not written" && !w.Store.unsaved());
  }
  {
    const w = world();
    await w.Store.openLocal();
    const plain = w.WalletFile.serialize(w.Store.get());
    const mine = await w.Crypt.create({ password: PW, again: PW, name: "w.json" }, COST);
    w.Store.sealWith(mine.ring);
    ok("switching the sealing on changes nothing of the wallet, and is unsaved with a save due", w.WalletFile.serialize(w.Store.get()) === plain && w.Store.state().sealed
      && w.Store.state().status === "dirty" && w.Store.unsaved() && w.timers.size === 1);
    await w.tick();
    ok("which writes an envelope of the same wallet", w.writes.length === 1 && isSealed(w.file.text)
      && (await maker.Crypt.open(w.file.text, { password: PW })).text === plain && !w.Store.unsaved());
    w.Store.unseal();
    ok("switching it off is unsaved again, with a save due", !w.Store.state().sealed && w.Store.ring() === null && w.Store.state().status === "dirty" && w.timers.size === 1
      && w.WalletFile.serialize(w.Store.get()) === plain);
    await w.tick();
    ok("which writes plain text of the same wallet", w.writes.length === 2 && w.file.text === plain && !w.Store.unsaved());
    w.Store.unseal();
    ok("switching off what is off changes nothing", !w.Store.unsaved() && !w.timers.size && w.writes.length === 2);
    ok("nothing of the wallet, the password or the ring was said to the console", !w.logged.length, w.logged.join(" | "));
  }
  {
    const w = world();
    w.picker = "download";
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    const mine = await w.Crypt.create({ password: PW, again: PW, name: "fortress-wallet.json" }, COST);
    w.Store.sealWith(mine.ring);
    await w.Store.download();
    ok("a project in no file can be sealed: what is downloaded is an envelope", w.downloads.length === 1 && isSealed(w.downloads[0]));
    ok("and so is what \"Save as\" makes of it", await w.Store.saveAsLocal() === true && isSealed(w.saved.at(-1).text) && w.Store.state().sealed);
  }
  {
    const w = world();
    await w.Store.openExample("en");
    const mine = await w.Crypt.create({ password: PW, again: PW, name: "" }, COST);
    ok("the example cannot be sealed", await refusedBy(async () => w.Store.sealWith(mine.ring)) === "err_seal_example" && !w.Store.state().sealed && w.Store.ring() === null && !w.Store.unsaved());
  }
  {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    w.file.text = SEALED_OTHER; // changed by something else
    w.file.modified += 1;
    change(w, "mine");
    await w.tick();
    ok("a sealed file changed elsewhere is not written over", w.Store.state().status === "conflict" && !w.writes.length);
    ok("and writing this version is a choice, sealed as before", await w.Store.save({ force: true }) === true && await inside(w.file.text) === "mine");
  }

  // ---------------------------------------------------------- while the sealing takes its moment
  /** A sealed wallet open in a file, its change waiting to be saved, and the save held at the sealing. */
  const sealing = async () => {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    change(w, "one");
    const release = w.holdSealing();
    const saving = w.tick();
    await new Promise(r => setImmediate(r));
    return { w, release, saving };
  };
  {
    const { w, release, saving } = await sealing();
    change(w, "two");
    release();
    await saving;
    ok("a change made while the wallet is being sealed stays unsaved: the file holds what was there when the save began", await inside(w.file.text) === "one"
      && w.Store.unsaved() && w.Store.state().status === "dirty" && w.timers.size === 1);
    await w.tick();
    ok("and the next save writes it", await inside(w.file.text) === "two" && !w.Store.unsaved());
  }
  {
    const { w, release, saving } = await sealing();
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    release();
    await saving;
    ok("a wallet opened while the old one is being sealed stays as it is: the old one goes into its own file, and the new one is not taken for saved",
      await inside(w.file.text) === "one" && w.Store.state().source.kind === "new" && w.Store.unsaved() && w.Store.state().status === "dirty" && !w.Store.state().sealed);
  }
  {
    const { w, release, saving } = await sealing();
    const text = w.file.text;
    await w.Store.reloadFromDisk(); // the same file read again
    release();
    await saving;
    ok("a file read again while the old wallet is being sealed is not written over", !w.writes.length && w.file.text === text && !w.Store.unsaved() && w.Store.state().status === "saved");
  }
  {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    change(w, "one");
    const release = w.holdWrites(); // the sealing is done: the write itself waits
    const saving = w.tick();
    while(w.hold !== null) await new Promise(r => setImmediate(r));
    let back = false;
    const again = w.Store.reloadFromDisk().then((done) => { back = true; return done; });
    await moment();
    const early = back;
    release();
    ok("a file read again while the old wallet is being written waits for the write, and holds what was written, saved", await again === true && !early
      && notes(w.WalletFile.serialize(w.Store.get())) === "one" && !w.Store.unsaved() && w.Store.state().status === "saved");
    await saving;
  }
  {
    const { w, release, saving } = await sealing();
    w.Store.unseal();
    release();
    await saving;
    ok("the sealing switched off while the wallet is being sealed leaves it unsaved: the file got what was asked for then", isSealed(w.file.text) && w.Store.unsaved() && w.timers.size === 1);
    await w.tick();
    ok("and the next save writes it plain", !isSealed(w.file.text) && notes(w.file.text) === "one" && !w.Store.unsaved());
  }
  {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    change(w, "one");
    const release = w.holdSealing();
    const out = w.Store.download();
    await new Promise(r => setImmediate(r));
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    release();
    await out;
    ok("a wallet opened while the old one is being downloaded is not taken for saved", await inside(w.downloads[0]) === "one" && w.Store.state().source.kind === "new" && w.Store.unsaved());
  }
  {
    const w = await sealedOnDisk();
    w.Store.unlockWith(types(PW, []));
    await w.Store.openLocal();
    change(w, "one");
    const release = w.holdSealing();
    const out = w.Store.saveAsLocal();
    await new Promise(r => setImmediate(r));
    w.Store.openNew(w.Start.fresh("en", ["metals"]));
    release();
    ok("a wallet opened while the old one is being saved as a file does not become that file", await out === true && await inside(w.saved[0].text) === "one"
      && w.Store.state().source.kind === "new" && w.Store.unsaved() && !w.Store.state().sealed);
  }

  // ---------------------------------------------------------- opening what the page is writing
  /** The sealed wallet of the first file open, with what was asked for its password. */
  const openSealed = async () => {
    const w = await sealedOnDisk(), asked = [];
    w.Store.unlockWith(types(PW, asked));
    await w.Store.openLocal();
    return { w, asked };
  };
  const held = (w) => notes(w.WalletFile.serialize(w.Store.get()));
  {
    const { w, asked } = await openSealed();
    change(w, "one");
    const release = w.holdWrites();
    const saving = w.tick();
    await until(() => w.hold === null);
    w.picks = w.twin();
    let back = false;
    const opening = w.Store.openLocal().then((done) => { back = true; return done; });
    await until(() => asked.length === 2);
    await moment();
    const early = back;
    release();
    ok("a sealed file picked again while the page is writing it is waited for, and opened with what was written, with one question",
      await opening === true && !early && asked.length === 2 && held(w) === "one" && w.Store.state().status === "saved" && !w.Store.unsaved());
    await saving;
    change(w, "two");
    await w.tick();
    ok("and the next save writes into it, by the new handle", await inside(w.file.text) === "two" && w.Store.state().status === "saved");
  }
  {
    const { w, asked } = await openSealed();
    change(w, "one"); // a save is due, and runs while the password is asked for
    w.picks = w.twin();
    w.Store.unlockWith(async ({ name, attempt }) => { asked.push(name); await w.tick(); await attempt({ password: PW }); return true; });
    ok("a file the page saves while its password is asked for is read again before it is opened, with no second question",
      await w.Store.openLocal() === true && asked.length === 2 && w.writes.length === 1 && held(w) === "one" && !w.Store.unsaved() && w.Store.state().status === "saved");
  }
  {
    const { w } = await openSealed();
    w.picks = w.twin();
    const look = w.holdLooking();
    const opening = w.Store.openLocal();
    await until(() => w.holdStamp === null); // the opening looks at the file, and then a save begins to write it
    change(w, "one");
    const release = w.holdWrites();
    const saving = w.tick();
    await until(() => w.hold === null);
    look();
    await moment();
    release();
    ok("a write which begins while the file is looked at is waited for too", await opening === true && held(w) === "one" && w.Store.state().status === "saved");
    await saving;
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    const release = w.holdWrites();
    const saving = w.tick();
    await until(() => w.hold === null);
    w.other.text = withNote("the other file");
    w.picks = w.otherHandle;
    let back = false;
    w.Store.openLocal().then(() => { back = true; });
    ok("another file is opened at once while the one open is being written", await until(() => back) && held(w) === "the other file");
    release();
    await saving;
    ok("and the write goes into its own file, the page keeping the other", notes(w.file.text) === "one" && w.other.text === withNote("the other file")
      && w.Store.state().source.name === "x.json" && w.Store.state().status === "saved");
  }
  {
    const { w, release, saving } = await sealing();
    const text = w.file.text;
    w.picks = w.twin();
    const opened = await w.Store.openLocal();
    release();
    await saving;
    ok("a save still sealing when its file is picked again writes nothing, by the new handle as by the old: the page holds what the file does",
      opened === true && !w.writes.length && w.file.text === text && held(w) === "sealed one" && !w.Store.unsaved() && w.Store.state().status === "saved");
  }
  {
    const { w } = await openSealed();
    change(w, "one");
    const release = w.holdPermission();
    const saving = w.tick();
    await until(() => w.holdPermit === null);
    w.other.text = SEALED_OTHER;
    w.picks = w.otherHandle;
    w.Store.unlockWith(types(PW2, []));
    await w.Store.openLocal();
    release();
    await saving;
    ok("a save waiting for the permission writes its own file with its own password, not the one of the file opened meanwhile",
      await inside(w.file.text).catch((e) => e.key) === "one" && w.other.text === SEALED_OTHER && held(w) === "sealed two" && w.Store.state().status === "saved");
  }
  {
    const w = await sealedOnDisk(), asked = [];
    w.Store.unlockWith(types(PW, asked));
    w.restless = true; // the stamp is never the one which was read
    const opened = await w.Store.openLocal().catch((e) => e.message);
    ok("a file which is never as it was read is opened all the same after a few readings, with one question", opened === true && asked.length === 1 && w.looks < 10, `${opened} ${w.looks}`);
  }
  {
    const { w } = await openSealed();
    w.restless = true; // never as read: the last reading is opened as it is
    let calls = 0, release, saving;
    w.onRead = async () => {
      if(++calls !== 5) return; // the file read for the last time: a save of the page begins to write it
      w.restless = false;
      change(w, "one");
      release = w.holdWrites();
      saving = w.tick();
      await until(() => w.hold === null);
    };
    const opened = await w.Store.reloadFromDisk();
    release?.();
    await saving;
    ok("a write which begins during the last reading of a file which keeps changing is not counted for the wallet opened",
      opened === true && !!release && w.writes.length === 1 && !w.Store.unsaved() && w.Store.state().status === "saved", `${calls} ${w.Store.state().status}`);
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    w.picker = "same";
    const release = w.holdSaveAs();
    const out = w.Store.saveAsLocal();
    await w.Store.reloadFromDisk(); // the page reads the file again while the picker is open
    release();
    ok("a Save as which writes over the file the page has read again meanwhile is told as a change of the file, and nothing is called saved",
      await out === true && notes(w.file.text) === "one" && held(w) === notes(EXAMPLE) && w.Store.state().status === "conflict", w.Store.state().status);
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    w.picker = "same";
    w.picks = w.twin();
    const look = w.holdLooking();
    const opening = w.Store.openLocal();
    await until(() => w.holdStamp === null); // the opening has looked, and then "Save as" writes the file
    await w.Store.saveAsLocal();
    look();
    ok("a file written by \"Save as\" just after it was looked at is looked at again and opened with what is in it",
      await opening === true && held(w) === "one" && w.Store.state().status === "saved" && !w.Store.unsaved(), held(w));
  }
  {
    const w = world();
    await w.Store.openLocal();
    change(w, "one");
    w.picker = "cancel";
    ok("a Save as which is given up leaves the autosave due", await w.Store.saveAsLocal() === false && w.timers.size === 1);
    await w.tick();
    ok("which writes the change", notes(w.file.text) === "one" && !w.Store.unsaved());
  }

  // ---------------------------------------------------------- the check itself
  {
    const w = world();
    const data = w.WalletFile.parse(EXAMPLE);
    ok("the example has nothing to refuse", w.WalletFile.check(data).length === 0);
    data.assets[0].price = -5;
    const found = w.WalletFile.check(data);
    const message = refusal(w, w.WalletFile.serialize(data));
    ok("the check names the place that opening such a file names", found.length === 1
      && found[0].startsWith("assets[0].price:") && message.includes(found[0]), `${JSON.stringify(found)} | ${message}`);
    data.assets[0].price = 1;
    data.assets[0].currency = "GBP";
    const sums = w.WalletFile.check(data);
    ok("and gives the same reason when only the sums fail", sums.length === 1
      && sums[0] === refusal(w, w.WalletFile.serialize(data)), JSON.stringify(sums));
    const many = Array.from({ length: 12 }, (_, i) => `place${i}`);
    ok("a long list of places is cut after ten", w.WalletFile.problemList(many) === `${many.slice(0, 10).join("; ")} … (+2)`);
  }

  done();
})().catch((e) => { console.log(e); process.exit(1); });
