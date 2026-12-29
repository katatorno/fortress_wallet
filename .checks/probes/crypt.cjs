// .checks/probes/crypt.cjs
//
// Random texts and passwords through the sealing of a wallet file (`Crypt`), held to a count of their own which uses Node's crypto
// alone, written here from the description in the module's header: a sealed text is read by that count (the password and the
// recovery code both), an envelope written by that count is read by the module, the text is the very text again after each save,
// a change of the password and a second opening, nothing of a name in the wallet can be found in the envelope, no iv, salt or
// code is met twice in the whole run, one changed bit anywhere (any field, either wrapper) ends in a refusal and never in a text,
// the recovery code is read however it is typed, a password is judged by the rules as I count them (the length of 16 characters
// after NFKC, one group repeated, a run of consecutive characters or digits, the name of the file), and no refusal holds a secret.
// Passwords, codes and texts are made up here; the cost of a password is made small by the module's inner argument, but for the
// first run, which uses the real one.
// usage: node .checks/probes/crypt.cjs [--runs N] [--seed S] [--app <tree>]

"use strict";
const nodeCrypto = require("node:crypto");
const P = require("../probe.cjs").start({ runs: 400, seed: 230923 });
const { core, rnd, pick, say, show, thin, done } = P;
const RUNS = P.runs;
const { Crypt, Rules } = core;
const upTo = (k) => P.int(k);
const bump = (t, k, by = 1) => { t[k] = (t[k] || 0) + by; };
/** The tally of the cases met, a line each. */
const list = (tally) => { for(const [k, c] of Object.entries(tally).sort()) console.log(`       ${String(c).padStart(7)} x ${k}`); };

const off = { open: [], written: [], saves: [], change: [], tamper: [], window: [], unique: [], code: [], rules: [], secret: [], shape: [] };
const seen = {};
const NEED = ["text: soup", "text: a wallet", "text: empty", "text: long", "password: plain", "password: unicode", "password: composed", "password: spaces",
  "open: password", "open: code as printed", "open: code lower case", "open: code without dashes", "open: code with O and I", "tamper: data", "tamper: password wrapper",
  "tamper: recovery wrapper", "tamper: iterations", "tamper: iv", "rule: short", "rule: repeated", "rule: sequence", "rule: name", "rule: good"];

// ---------------------------------------------------------------- what is made up

const POOLS = {
  ascii: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,;:!?-_/()[]{}\"'\\\n\t".split(""),
  polish: [..."ąćęłńóśźżĄĆĘŁŃÓŚŹŻçãõéêíúàâüß"],
  cjk: [..."日本語中文字한국어あいうえおカタカナ"],
  emoji: ["😀", "🏰", "🔐", "🧮", "👩🏽‍💻", "🇵🇹", "💶"],
  // characters which NFKC changes: fullwidth, ligatures, superscripts, a letter and a combining mark, a ring of a letter
  kompat: ["Ａ", "ｂ", "１", "ﬁ", "ﬂ", "²", "ｱ", "Å", "é", "ǆ", "㎏", "ⅳ"],
};
/** A string of `n` characters (code points) from some of the pools. */
function soup(n, names) {
  const own = names.map(k => POOLS[k]), out = [];
  for(let i = 0; i < n; i++) out.push(pick(pick(own)));
  return out.join("");
}
const WORDS = ["fortress", "wallet", "nest", "bonds", "gold", "shares", "reserve", "savings", "cellar", "tower"];

/** A text to seal: a wallet-like JSON with names of its own, a soup of characters, nothing, or a long text. Also the names in it. */
function aText() {
  const t = rnd();
  if(t < 0.04) { bump(seen, "text: empty"); return { text: "", names: [] }; }
  if(t < 0.1) { bump(seen, "text: long"); return { text: soup(20000 + upTo(30000), ["ascii", "polish", "cjk", "emoji"]), names: [] }; }
  if(t < 0.35) { bump(seen, "text: soup"); const text = soup(1 + upTo(900), ["ascii", "polish", "cjk", "emoji"]); return { text, names: [text] }; }
  bump(seen, "text: a wallet");
  const names = Array.from({ length: 1 + upTo(6) }, () => `${pick(WORDS)} ${soup(12 + upTo(18), ["ascii", "polish", "cjk", "emoji"]).replace(/[\\"\n\t]/g, "x")} ${pick(WORDS)}`);
  const wallet = { version: 20, settings: { language: pick(["en", "pl", "pt"]) }, assets: names.map((name, i) => ({ id: `a${i}`, name, price: upTo(1000) / 10, opening_quantity: upTo(50) })) };
  return { text: JSON.stringify(wallet, null, 2) + "\n", names };
}
/** A password (made up) as a person may type it: plain, in Unicode, in a composed form NFKC changes, with spaces. */
function aPassword() {
  const t = rnd(), n = 16 + upTo(24);
  if(t < 0.35) { bump(seen, "password: plain"); return soup(n, ["ascii"]) + "x7"; }
  if(t < 0.65) { bump(seen, "password: unicode"); return soup(n, ["ascii", "polish", "cjk", "emoji"]) + "q3"; }
  if(t < 0.85) { bump(seen, "password: composed"); return soup(n, ["ascii", "kompat"]) + "z9"; }
  bump(seen, "password: spaces");
  return Array.from({ length: 3 + upTo(5) }, () => pick(WORDS) + soup(upTo(3), ["polish"])).join(" ") + " 42";
}

// ---------------------------------------------------------------- a count of my own: Node's crypto alone

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** A recovery code of 20 bytes: 32 characters of the alphabet in eight groups, by the big number written in base 32. */
function codeOf(bytes) {
  let n = BigInt("0x" + Buffer.from(bytes).toString("hex")), out = "";
  for(let i = 0; i < 32; i++) { out = ALPHABET[Number(n % 32n)] + out; n /= 32n; }
  return out.match(/.{4}/g).join("-");
}
/** The 20 bytes of a code, any way it was typed here. */
function bytesOfCode(code) {
  const clean = code.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  let n = 0n;
  for(const c of clean) n = n * 32n + BigInt(ALPHABET.indexOf(c));
  return Buffer.from(n.toString(16).padStart(40, "0"), "hex");
}
const b64 = (s) => Buffer.from(s, "base64");
const toB64 = (b) => Buffer.from(b).toString("base64");
const INFO = "fortress-wallet-sealed recovery v1";
const aadOfWrapper = (e, w) => Buffer.from(JSON.stringify(["wrapper", e.format, e.version, e.cipher, w.kind, w.kdf, w.iterations ?? null, w.salt, w.iv]));
const aadOfData = (e) => Buffer.from(JSON.stringify(["content", e.format, e.version, e.cipher, e.keys.map(k => [k.kind, k.kdf, k.iterations ?? null, k.salt, k.iv, k.key]), e.iv]));
const wrapperKey = (w, secret) => w.kind === "password"
  ? nodeCrypto.pbkdf2Sync(Buffer.from(secret.normalize("NFKC"), "utf8"), b64(w.salt), w.iterations, 32, "sha512")
  : Buffer.from(nodeCrypto.hkdfSync("sha512", bytesOfCode(secret), b64(w.salt), INFO, 32));
function gcmOpen(key, iv, aad, data) {
  const d = nodeCrypto.createDecipheriv("aes-256-gcm", key, iv);
  d.setAAD(aad);
  d.setAuthTag(data.subarray(data.length - 16));
  return Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
}
function gcmSeal(key, iv, aad, data) {
  const c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(aad);
  return Buffer.concat([c.update(data), c.final(), c.getAuthTag()]);
}
/** The text of a sealed file by my count: the key of the data out of one wrapper, then the data. Throws where a bit is wrong. */
function mineOpens(sealed, kind, secret) {
  const e = JSON.parse(sealed), w = e.keys.find(k => k.kind === kind);
  const dek = gcmOpen(wrapperKey(w, secret), b64(w.iv), aadOfWrapper(e, w), b64(w.key));
  return gcmOpen(dek, b64(e.iv), aadOfData(e), b64(e.data)).toString("utf8");
}
/** A sealed file by my count, from the description. */
function mineSeals(text, password, code, rounds) {
  const e = { format: "fortress-wallet-sealed", version: 1, cipher: "aes-256-gcm" }, dek = nodeCrypto.randomBytes(32);
  const wrapper = (kind, extra, secret) => {
    const w = { kind, kdf: kind === "password" ? "pbkdf2-sha512" : "hkdf-sha512", ...extra, salt: toB64(nodeCrypto.randomBytes(16)), iv: toB64(nodeCrypto.randomBytes(12)) };
    return { ...w, key: toB64(gcmSeal(wrapperKey(w, secret), b64(w.iv), aadOfWrapper(e, w), dek)) };
  };
  e.keys = [wrapper("password", { iterations: rounds }, password), wrapper("recovery", {}, code)];
  e.iv = toB64(nodeCrypto.randomBytes(12));
  e.data = toB64(gcmSeal(dek, b64(e.iv), aadOfData(e), Buffer.from(text, "utf8")));
  return JSON.stringify(e);
}

/** Runs a call and says which refusal it gave: the key of a `Rules.RuleError`, or "text" where it gave an answer. */
async function outcome(fn) {
  try { const r = await fn(); return r && typeof r === "object" && "text" in r ? "text" : "answer"; }
  catch(e) { return e instanceof Rules.RuleError || e?.constructor?.name === "RuleError" ? e.key : `crash: ${e?.message}`; }
}
/** What a refusal gave away: its key and variables as text. */
async function sentOf(fn) {
  try { await fn(); return ""; } catch(e) { return JSON.stringify([e.key, e.vars, e.message, String(e)]); }
}
const EITHER = new Set(["err_crypt_wrong", "err_crypt_newer", "err_crypt_damaged"]);

// ---------------------------------------------------------------- the rules of a password, as I count them

/** What I say of a password: the key of its fault or null. A second count: strings joined and repeated, steps of the code points. */
function mineJudges(password, name) {
  const s = password.normalize("NFKC"), chars = Array.from(s);
  if(chars.length < 16) return "err_crypt_short";
  for(let u = 1; u * 2 <= chars.length; u++) if(chars.length % u === 0 && chars.slice(0, u).join("").repeat(chars.length / u) === s) return "err_crypt_repeat";
  const steps = chars.slice(1).map((c, i) => c.codePointAt(0) - chars[i].codePointAt(0));
  const up = steps.every(d => d === 1), down = steps.every(d => d === -1);
  const round = /^[0-9]+$/.test(s) && (steps.every(d => ((d % 10) + 10) % 10 === 1) || steps.every(d => ((d % 10) + 10) % 10 === 9));
  if(up || down || round) return "err_crypt_sequence";
  if(name) {
    const file = name.normalize("NFKC").split(/[\\/]/).pop().toLowerCase(), low = s.toLowerCase();
    if(low === file || low === file.replace(/\.[^.]*$/, "")) return "err_crypt_name";
  }
  return null;
}
/** A password for the rules: of the sort `kind` gives, with the file name it may be. */
function ruleCase() {
  const kind = pick(["short", "repeated", "sequence", "name", "good", "good", "edge"]);
  const name = pick(["wallet.json", "My Wallet 2026.json", "kasa_domowa.json", "C:\\Users\\x\\fortress-wallet.json", "a/b/portfel rodzinny na rok 2026.json"]);
  const base = name.split(/[\\/]/).pop();
  if(kind === "short") return { kind, name, password: soup(upTo(16), ["ascii", "polish"]) };
  if(kind === "repeated") { const unit = soup(1 + upTo(4), ["ascii", "cjk"]); return { kind, name, password: unit.repeat(Math.ceil(16 / [...unit].length) + upTo(3)) }; }
  if(kind === "sequence") {
    const start = pick([0x30, 0x41, 0x61, 0x4e00, 0x3b1]), len = 16 + upTo(8), down = rnd() < 0.3;
    if(rnd() < 0.3) { const d = Array.from({ length: len }, (_, i) => ((down ? 20 - i : i) % 10)); return { kind, name, password: d.join("") }; } // digits going round
    return { kind, name, password: Array.from({ length: len }, (_, i) => String.fromCodePoint(down ? start + len - i : start + i)).join("") };
  }
  if(kind === "name") { const own = rnd() < 0.5 ? base : base.replace(/\.[^.]*$/, ""); return { kind, name, password: rnd() < 0.5 ? own.toUpperCase() : own }; }
  if(kind === "edge") return { kind, name, password: pick(["abcdefghijklmnoq", "abababababababab", "aabbaabbaabbaabb", "1234567890123459", "0987654321098765", "abcdefghijklmno", "zzzzzzzzzzzzzzzz", "ﬁﬁﬁﬁﬁﬁﬁﬁ", "１２３４５６７８９０１２３４５６"]) };
  return { kind, name, password: aPassword() };
}

// ---------------------------------------------------------------- the runs

/** The variants of a code as a person may type it (the same bits). */
function typedOf(code) {
  const bare = code.replace(/-/g, "");
  return [["code as printed", code], ["code lower case", code.toLowerCase()], ["code without dashes", bare], ["code with O and I", code.replace(/0/g, "O").replace(/1/g, pick(["I", "l", "L"]))],
    ["code with spaces", code.replace(/-/g, " ")]];
}
const metIv = new Set(), metSalt = new Set(), metCode = new Set();
const FIELDS = [["keys", 0, "salt"], ["keys", 0, "iv"], ["keys", 0, "key"], ["keys", 1, "salt"], ["keys", 1, "iv"], ["keys", 1, "key"], ["iv"], ["data"], ["keys", 0, "iterations"]];
/** The envelope with one bit changed in the field of FIELDS the number `k` is (the number of rounds is changed by one or doubled). */
function flipped(sealed, k) {
  const e = JSON.parse(sealed), f = FIELDS[k];
  const holder = f.length === 3 ? e[f[0]][f[1]] : e, name = f.at(-1);
  if(name === "iterations") holder.iterations = rnd() < 0.5 ? holder.iterations + 1 : holder.iterations * 2;
  else {
    const bytes = Buffer.from(b64(holder[name]));
    if(!bytes.length) return null;
    bytes[upTo(bytes.length)] ^= 1 << upTo(8);
    holder[name] = toB64(bytes);
  }
  const where = name === "iterations" ? "iterations" : f.length === 3 ? (f[1] === 0 ? "password wrapper" : "recovery wrapper") : name;
  return { text: JSON.stringify(e, null, 2), where };
}

async function oneRun(run) {
  const real = run === 0; // one run at the real cost
  const inner = real ? undefined : { iterations: 1000 + upTo(4000) };
  const rounds = real ? 2000000 : inner.iterations;
  const { text, names } = aText();
  const password = aPassword(), name = "wallet.json";
  const tag = `run ${run} (${[...text].length} characters, ${[...password].length} in the password${real ? ", real cost" : ""})`;
  if(mineJudges(password, name) !== null) { off.rules.push(`${tag}: my own password is not good by my rules`); return; }

  // the switching on, a first save, and every way of reading it
  const made = await Crypt.create({ password, again: password, name }, inner);
  const code = made.recovery;
  if(!/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(code) || metCode.has(code)) off.unique.push(`${tag}: the code ${metCode.has(code) ? "was met before" : "is not 32 characters of the alphabet in eight groups"}`);
  metCode.add(code);
  const first = await Crypt.seal(made.ring, text);
  const env = JSON.parse(first);
  if(Object.keys(env).join() !== "format,version,cipher,keys,iv,data" || env.keys.length !== 2 || env.keys[0].iterations !== rounds || b64(env.iv).length !== 12
    || b64(env.keys[0].salt).length !== 16 || b64(env.keys[1].salt).length !== 16 || b64(env.keys[0].key).length !== 48 || b64(env.data).length !== Buffer.byteLength(text) + 16) {
    off.shape.push(`${tag}: the envelope has not the shape of its description`);
  }
  for(const w of [env.keys[0].salt, env.keys[1].salt]) { if(metSalt.has(w)) off.unique.push(`${tag}: a salt was met twice`); metSalt.add(w); }
  if(metIv.has(env.iv)) off.unique.push(`${tag}: an iv of the data was met twice`);
  metIv.add(env.iv);
  for(const n of names) {
    const piece = [...n].slice(0, 12).join("");
    if([...piece].length === 12 && /[^A-Za-z0-9+/=]/.test(piece) && first.includes(piece)) off.window.push(`${tag}: twelve characters of the wallet are in the envelope`);
  }
  // opened by Node's crypto alone, with the password and with the code; and by the module
  try {
    if(mineOpens(first, "password", password) !== text || mineOpens(first, "recovery", code) !== text) off.open.push(`${tag}: my count reads another text`);
  } catch(e) { off.open.push(`${tag}: my count cannot read the file (${e.message})`); }
  const byPassword = await Crypt.open(first, { password }, inner);
  if(byPassword.text !== text) off.open.push(`${tag}: opened with the password it is another text`);
  bump(seen, "open: password");
  for(const [how, typed] of typedOf(code)) {
    const r = await outcome(() => Crypt.open(first, { recovery: typed }, inner));
    bump(seen, `open: ${how}`);
    if(r !== "text") off.code.push(`${tag}: ${how} (${how === "code as printed" ? "the same" : typed.slice(0, 8)}…) gave ${r}`);
    else if((await Crypt.open(first, { recovery: typed }, inner)).text !== text) off.code.push(`${tag}: ${how} gave another text`);
  }
  // a password typed in another form of Unicode is the same password
  const forms = [password.normalize("NFC"), password.normalize("NFD"), password.normalize("NFKD")];
  for(const form of forms) if((await outcome(() => Crypt.open(first, { password: form }, inner))) !== "text") off.open.push(`${tag}: the password in another form of Unicode does not open it`);
  // a wrong password and a wrong code: one refusal, and none gives anything away
  const other = password.slice(0, -1) + (password.endsWith("x") ? "y" : "x");
  const wrongs = [await outcome(() => Crypt.open(first, { password: other }, inner)), await outcome(() => Crypt.open(first, { recovery: codeOf(nodeCrypto.randomBytes(20)) }, inner)),
    await outcome(() => Crypt.open(first, { password: "" }, inner))];
  if(wrongs.some(r => r !== "err_crypt_wrong")) off.open.push(`${tag}: a wrong password or code, or none, gave ${wrongs.join(", ")}`);
  for(const fn of [() => Crypt.open(first, { password: other }, inner), () => Crypt.open(first, { recovery: code.replace(/.$/, code.endsWith("0") ? "1" : "0") }, inner)]) {
    const said = await sentOf(fn);
    if(said.includes(password) || said.includes(other) || said.includes(code.replace(/-/g, "")) || said.includes(code)) off.secret.push(`${tag}: a refusal holds a secret`);
  }
  // the save again, the ring after a second opening, an independent writer
  const second = await Crypt.seal(byPassword.ring, text), third = await Crypt.seal(made.ring, text);
  const ivs = [JSON.parse(second).iv, JSON.parse(third).iv, env.iv];
  if(new Set(ivs).size !== 3) off.saves.push(`${tag}: a new save has an iv met before`);
  for(const s of ivs.slice(0, 2)) { if(metIv.has(s)) off.unique.push(`${tag}: an iv of a save was met twice`); metIv.add(s); }
  for(const s of [second, third]) {
    try { if(mineOpens(s, "password", password) !== text || mineOpens(s, "recovery", code) !== text) off.saves.push(`${tag}: a later save is read by my count as another text`); }
    catch(e) { off.saves.push(`${tag}: my count cannot read a later save (${e.message})`); }
  }
  const sameKeys = (a, b) => JSON.stringify(JSON.parse(a).keys) === JSON.stringify(JSON.parse(b).keys);
  if(!sameKeys(first, second) || !sameKeys(first, third)) off.saves.push(`${tag}: a save changed the wrappers`);
  const back = await Crypt.reopen(made.ring, second, inner);
  if(!back || back.text !== text) off.saves.push(`${tag}: a file saved with the ring does not come back by the ring`);

  // the change of the password: the new one opens, the old one no longer, the code still does, the key of the data is the same
  const fresh = aPassword();
  if(mineJudges(fresh, name) === null && fresh !== password) {
    const proof = rnd() < 0.5 ? { password } : { recovery: code };
    const changed = await Crypt.change(made.ring, proof, { password: fresh, again: fresh, name }, inner);
    const afterChange = await Crypt.seal(changed, text);
    try {
      if(mineOpens(afterChange, "password", fresh) !== text || mineOpens(afterChange, "recovery", code) !== text) off.change.push(`${tag}: after a change my count does not read it with the new password and the old code`);
    } catch(e) { off.change.push(`${tag}: after a change my count cannot read the file (${e.message})`); }
    if((await outcome(() => Crypt.open(afterChange, { password }, inner))) !== "err_crypt_wrong") off.change.push(`${tag}: the old password still opens it, or is refused otherwise`);
    if((await Crypt.open(afterChange, { password: fresh }, inner)).text !== text || (await Crypt.open(afterChange, { recovery: code }, inner)).text !== text) off.change.push(`${tag}: after a change the module does not open it`);
    if(JSON.parse(afterChange).keys[1].key !== env.keys[1].key) off.change.push(`${tag}: the recovery wrapper changed with the password`);
    const reread = await Crypt.reopen(made.ring, afterChange, inner);
    if(!reread || reread.text !== text) off.change.push(`${tag}: the ring from before a change does not read the file after it`);
    if((await outcome(() => Crypt.prove(changed, { password }))) !== "err_crypt_wrong" || (await Crypt.prove(changed, { password: fresh })) !== true || (await Crypt.prove(changed, { recovery: code })) !== true) {
      off.change.push(`${tag}: the proof of the new ring is not what it should be`);
    }
  }

  // one bit changed anywhere: a refusal, never a text, whichever way it is opened
  for(let t = 0; t < (real ? 1 : 4); t++) {
    const k = upTo(FIELDS.length), bad = flipped(second, k);
    if(!bad) continue;
    bump(seen, `tamper: ${bad.where}`);
    for(const proof of [{ password }, { recovery: code }]) {
      const r = await outcome(() => Crypt.open(bad.text, proof, inner));
      if(!EITHER.has(r)) off.tamper.push(`${tag}: a changed ${bad.where} opened with ${Object.keys(proof)[0]} gave ${r}`);
      const said = await sentOf(() => Crypt.open(bad.text, proof, inner));
      if(said.includes(password) || said.includes(code)) off.secret.push(`${tag}: a refusal of a changed ${bad.where} holds a secret`);
    }
    try { mineOpens(bad.text, "password", password); off.tamper.push(`${tag}: my count reads a file with a changed ${bad.where}`); } catch { /* it must fail */ }
  }
  const cut = second.slice(0, upTo(second.length - 1));
  if(await outcome(() => Crypt.open(cut, { password }, inner)) !== "err_crypt_damaged") off.tamper.push(`${tag}: a file cut short opens, or is not said to be damaged`);

  // an envelope written by my count is opened by the module
  const mine = nodeCrypto.randomBytes(20), mineCode = codeOf(mine), pass2 = aPassword();
  const written = mineSeals(text, pass2, mineCode, rounds);
  const viaPassword = await outcome(() => Crypt.open(written, { password: pass2 }, inner)), viaCode = await outcome(() => Crypt.open(written, { recovery: mineCode.toLowerCase().replace(/-/g, "") }, inner));
  if(viaPassword !== "text" || viaCode !== "text" || (await Crypt.open(written, { password: pass2 }, inner)).text !== text) off.written.push(`${tag}: a file written by my count: with the password ${viaPassword}, with the code ${viaCode}`);
  else {
    const ring = (await Crypt.open(written, { recovery: mineCode }, inner)).ring, again = await Crypt.seal(ring, text);
    try { if(mineOpens(again, "password", pass2) !== text) off.written.push(`${tag}: a file of mine saved by the module is read by my count as another text`); }
    catch(e) { off.written.push(`${tag}: a file of mine saved by the module cannot be read by my count (${e.message})`); }
  }
  bump(seen, real ? "runs at the real cost" : "runs at a small cost");
}

async function rules() {
  for(let i = 0; i < RUNS * 3; i++) {
    const c = ruleCase(), mine = mineJudges(c.password, c.name), theirs = Crypt.passwordFault(c.password, c.name);
    if(mine !== theirs) off.rules.push(`${JSON.stringify(c.password).slice(0, 40)} with ${c.name}: the module says ${theirs}, I say ${mine}`);
    const fresh = await outcome(() => Crypt.create({ password: c.password, again: c.password, name: c.name }, { iterations: 1000 }));
    if((fresh === "text" || fresh === "answer") !== (mine === null) || (mine && fresh !== mine)) off.rules.push(`create with ${JSON.stringify(c.password).slice(0, 40)}: ${fresh}, but I say ${mine}`);
    if(mine && !(await sentOf(() => Crypt.create({ password: c.password, again: c.password, name: c.name }, { iterations: 1000 }))).length) off.rules.push(`a refused password gave no sentence`);
    if((await sentOf(() => Crypt.create({ password: c.password, again: c.password + "x", name: c.name }, { iterations: 1000 }))).indexOf("err_crypt_differ") < 0) off.rules.push(`two different fields were not told apart: ${JSON.stringify(c.password).slice(0, 30)}`);
    bump(seen, mine ? `rule: ${{ err_crypt_short: "short", err_crypt_repeat: "repeated", err_crypt_sequence: "sequence", err_crypt_name: "name" }[mine]}` : "rule: good");
  }
}

(async () => {
  for(let run = 0; run < RUNS; run++) {
    try { await oneRun(run); }
    catch(e) { off.open.push(`run ${run}: crashed: ${e?.stack?.split("\n").slice(0, 2).join(" | ")}`); }
  }
  await rules();
  const good = (k) => off[k].length === 0;
  say(good("shape"), `a sealed text has the shape of its description: its fields in order, a salt of 16, an iv of 12, a wrapped key of 48, the data as long as the text and the tag, the rounds it was made with (${RUNS} of them)${show(off.shape)}`);
  say(good("open"), `Node's own crypto, written here from that description, reads what the module sealed, with the password and with the code, and the module opens it with the password in any form of Unicode, and refuses a wrong password or code with the one sentence${show(off.open)}`);
  say(good("code"), `the recovery code is read as printed, in lower case, without its dashes, with spaces, and with O for 0 and I or L for 1${show(off.code)}`);
  say(good("written"), `a file which my count wrote, from the description, opens in the module with the password and with the code, and the module's later save of it is read by my count${show(off.written)}`);
  say(good("saves"), `a new save has a new iv, keeps the wrappers, comes back as the very text by Node's crypto and by the ring${show(off.saves)}`);
  say(good("change"), `after a change of the password (proved by the old one or by the code) the new password and the old code open it, the old password does not, the recovery wrapper is the same, and the ring from before reads it${show(off.change)}`);
  say(good("tamper"), `one changed bit of any field (either wrapper, the iv, the data, the rounds) or a file cut short opens with neither, and Node's crypto reads none of them${show(off.tamper)}`);
  say(good("window"), `no twelve characters of a name of the wallet are to be found in the envelope${show(off.window)}`);
  say(good("unique"), `no recovery code, salt or iv of the whole run was met twice${show(off.unique)}`);
  say(good("rules"), `a password is judged as I count it (length after NFKC, one group repeated, a run of characters or digits, the file's name), by the module and by what create refuses, ${RUNS * 3} cases${show(off.rules)}`);
  say(good("secret"), `no refusal holds a password or a code${show(off.secret)}`);
  const missing = thin(seen, NEED, 5);
  say(missing.length === 0, `every kind of case came up at least 5 times${missing.length ? `: ${missing.join("; ")} (of ${RUNS} runs)` : ""}`);
  say(metIv.size >= RUNS * 3 && metCode.size >= RUNS - 2, `${metIv.size} ivs and ${metCode.size} codes met in the run (fewer is a failure)`);
  list(seen);
  done();
})().catch((e) => { console.log(`FAIL the probe broke: ${e?.stack || e}`); process.exit(1); });
