// .tests/crypt.test.cjs
//
// The module Crypt (scripts/core/wallet/crypt.js): a wallet sealed with a password. Both ways of opening, an envelope opened by
// Node's own crypto and the reverse, a known vector of the function which turns a password into a key, a new iv at every save, a new
// salt and key at every switching on, every bit of the envelope changed in turn, the shapes an envelope may not have, the recovery
// code read as typed, the password's NFKC, the change of the password, the key a ring holds, a save which does not read back, the
// generator of passwords and its source, the password's rules, no secret in a refusal and the tool's one sentence.
//
// In detail, what it holds: Each check is a sentence. The cost of a password is made small by the module's own inner argument
// (1000 rounds) in all but one check, which runs the real one (2 million, never below the least OWASP gives); the independent checks
// derive the keys with `crypto.pbkdf2Sync` and `crypto.hkdfSync` and decrypt with `createDecipheriv`, written from the description in
// the module's header, not from its code. Passwords, codes and keys here are made up.
// Run: tonka test fortress_wallet   (or: node .tests/crypt.test.cjs)

const nodeCrypto = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { APP, loadCore } = require("../tools/wallet.cjs");
const { ok, done, helpers } = require("./check.cjs");
const { scan } = require("./source.cjs");

const core = loadCore();
const { Crypt, I18N, Rules, WalletFile } = core;
const { example } = helpers(core);

const FAST = { iterations: 1000 };
const PW = "made-up pass phrase 2026", PW2 = "another made-up phrase 77";
const TEXT = WalletFile.serialize(example());
const SHORT = '{"a":1}';
const b64 = (s) => Buffer.from(s, "base64");
const fromB64 = (bytes) => Buffer.from(bytes).toString("base64");
const LANGS = ["en", "pl", "pt"];

/** Whether something thrown is the refusal of a module, of this one or of another instance of it (as the class is named, which any instance's is). */
const isRule = (e) => e?.constructor?.name === "RuleError" && typeof e.key === "string";
/** The key of the refusal a function ends in, `null` when it does not, and a sentence for anything which is no refusal. */
function refusedNow(fn) {
  try { fn(); return null; }
  catch(e) { return isRule(e) ? e.key : `not a refusal: ${e && e.stack || e}`; }
}
/** The key of the refusal an async function ends in, `null` when it does not, and a sentence for anything which is no refusal. */
async function refused(fn) {
  try { await fn(); return null; }
  catch(e) { return isRule(e) ? e.key : `not a refusal: ${e && e.stack || e}`; }
}
const WRONG = "err_crypt_wrong", NEWER = "err_crypt_newer", DAMAGED = "err_crypt_damaged";

(async () => {
  const made = await Crypt.create({ password: PW, again: PW, name: "wallet.json" }, FAST);
  const sealed = await Crypt.seal(made.ring, TEXT);
  const env = JSON.parse(sealed);

  // ---------------------------------------------------------------- the two ways in, and the envelope
  const byPassword = await Crypt.open(sealed, { password: PW }, FAST);
  const byCode = await Crypt.open(sealed, { recovery: made.recovery }, FAST);
  ok("a wallet sealed and opened with the password comes back as the very text, and opens as a wallet", byPassword.text === TEXT && !WalletFile.check(WalletFile.parse(byPassword.text)).length);
  ok("opened with the recovery code it is the same text", byCode.text === TEXT);
  ok("the recovery code is 32 characters of the alphabet without I, L, O and U, in eight groups of four", /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/.test(made.recovery));
  ok("the envelope has the shape of its description: format, version, cipher, a wrapper of each kind, iv and data, and nothing else",
    Object.keys(env).join() === "format,version,cipher,keys,iv,data" && env.format === "fortress-wallet-sealed" && env.version === 1 && env.cipher === "aes-256-gcm"
    && env.keys.map(k => `${k.kind}:${k.kdf}`).join() === "password:pbkdf2-sha512,recovery:hkdf-sha512" && env.keys[0].iterations === 1000
    && Object.keys(env.keys[1]).join() === "kind,kdf,salt,iv,key");
  ok("every byte string of it is base64 of its length: a salt of 16, an iv of 12, a wrapped key of 48 (32 and the tag), the data of the text and the tag",
    [env.keys[0].salt, env.keys[1].salt].every(s => b64(s).length === 16) && [env.keys[0].iv, env.keys[1].iv, env.iv].every(s => b64(s).length === 12)
    && [env.keys[0].key, env.keys[1].key].every(s => b64(s).length === 48) && b64(env.data).length === Buffer.byteLength(TEXT) + 16);
  const windows = [...TEXT.matchAll(/"name": "([^"]{12,})"/g)].map(m => m[1].slice(0, 12));
  ok("nothing of the wallet can be read in the envelope: no twelve characters of a name in it", windows.length > 3 && windows.every(w => !sealed.includes(w)));
  ok("the real cost is not below what OWASP recommends for PBKDF2 with SHA-512 (220,000), and a file made with it opens, in about a second", await (async () => {
    const real = await Crypt.create({ password: PW, again: PW });
    const text = await Crypt.seal(real.ring, SHORT);
    const started = Date.now();
    const back = await Crypt.open(text, { password: PW });
    const rounds = JSON.parse(text).keys[0].iterations;
    return rounds >= 220000 && rounds <= 5000000 && back.text === SHORT && Date.now() - started < 10000;
  })());

  // ---------------------------------------------------------------- an independent reader and writer: Node's own crypto
  /** The code as bytes, by a reading of Crockford's base32 written here with big numbers. */
  const codeBytes = (code) => {
    let n = 0n;
    for(const c of code.replace(/-/g, "")) n = (n << 5n) | BigInt("0123456789ABCDEFGHJKMNPQRSTVWXYZ".indexOf(c));
    return Buffer.from(n.toString(16).padStart(40, "0"), "hex");
  };
  const gcmOpen = (key, iv, aad, data) => {
    const d = nodeCrypto.createDecipheriv("aes-256-gcm", key, iv);
    d.setAAD(aad);
    d.setAuthTag(data.subarray(-16));
    return Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  };
  const gcmSeal = (key, iv, aad, data) => {
    const c = nodeCrypto.createCipheriv("aes-256-gcm", key, iv);
    c.setAAD(aad);
    return Buffer.concat([c.update(data), c.final(), c.getAuthTag()]);
  };
  const HKDF_INFO = "fortress-wallet-sealed recovery v1";
  const wrapAad = (head, w) => Buffer.from(JSON.stringify(["wrapper", head.format, head.version, head.cipher, w.kind, w.kdf, w.iterations ?? null, w.salt, w.iv]));
  const dataAad = (head, e) => Buffer.from(JSON.stringify(["content", head.format, head.version, head.cipher,
    e.keys.map(k => [k.kind, k.kdf, k.iterations ?? null, k.salt, k.iv, k.key]), e.iv]));
  const wrapKeyOf = (w, secret) => w.kind === "password"
    ? nodeCrypto.pbkdf2Sync(Buffer.from(secret.normalize("NFKC"), "utf8"), b64(w.salt), w.iterations, 32, "sha512")
    : Buffer.from(nodeCrypto.hkdfSync("sha512", codeBytes(secret), b64(w.salt), HKDF_INFO, 32));
  /** The key of the data (32 bytes) as Node's crypto alone takes it out of the wrapper of one kind, by the password or by the code. */
  function nodeDekOf(text, kind, secret) {
    const e = JSON.parse(text), head = { format: e.format, version: e.version, cipher: e.cipher };
    const w = e.keys.find(k => k.kind === kind);
    return gcmOpen(wrapKeyOf(w, secret), b64(w.iv), wrapAad(head, w), b64(w.key));
  }
  /** What Node's crypto alone reads out of an envelope: the text, by the password or by the code. */
  function nodeOpens(text, kind, secret) {
    const e = JSON.parse(text), head = { format: e.format, version: e.version, cipher: e.cipher };
    return gcmOpen(nodeDekOf(text, kind, secret), b64(e.iv), dataAad(head, e), b64(e.data)).toString("utf8");
  }
  ok("a file the module made is opened by Node's own crypto alone, with the password and with the code", (() => {
    try { return nodeOpens(sealed, "password", PW) === TEXT && nodeOpens(sealed, "recovery", made.recovery) === TEXT; }
    catch(e) { return e.message; }
  })() === true);
  /** An envelope written here, from the description, by Node's crypto alone; `own` may name the key of the data (`dek`) and the keys the two wrappers hold (`passwordDek`, `recoveryDek`, the key of the data by default). */
  function nodeSeals(text, password, code, iterations, own = {}) {
    const head = { format: "fortress-wallet-sealed", version: 1, cipher: "aes-256-gcm" };
    const dek = own.dek || nodeCrypto.randomBytes(32);
    const mk = (kind, secretKey, extra) => {
      const w = { kind, kdf: kind === "password" ? "pbkdf2-sha512" : "hkdf-sha512", ...extra, salt: fromB64(nodeCrypto.randomBytes(16)), iv: fromB64(nodeCrypto.randomBytes(12)) };
      const key = secretKey(w);
      return { ...w, key: fromB64(gcmSeal(key, b64(w.iv), wrapAad(head, w), (kind === "password" ? own.passwordDek : own.recoveryDek) || dek)) };
    };
    const keys = [mk("password", (w) => wrapKeyOf(w, password), { iterations }), mk("recovery", (w) => wrapKeyOf(w, code), {})];
    const e = { ...head, keys, iv: fromB64(nodeCrypto.randomBytes(12)) };
    e.data = fromB64(gcmSeal(dek, b64(e.iv), dataAad(head, e), Buffer.from(text, "utf8")));
    return JSON.stringify(e);
  }
  const written = nodeSeals(TEXT, PW, made.recovery, 1000);
  ok("an envelope written by Node's own crypto alone, from the description, opens in the module with the password and with the code",
    (await Crypt.open(written, { password: PW }, FAST)).text === TEXT && (await Crypt.open(written, { recovery: made.recovery }, FAST)).text === TEXT);
  ok("and it takes that file's saves on: sealed again with the ring it gave, it is still opened by Node's crypto", await (async () => {
    const back = await Crypt.open(written, { password: PW }, FAST);
    return nodeOpens(await Crypt.seal(back.ring, SHORT), "password", PW) === SHORT;
  })());
  const KNOWN = { 1: "867f70cf1ade02cff3752599a3a53dc4af34c7a669815ae5d513554e1c8cf252c02d470a285a0501bad999bfe943c08f050235d7d68b1da55e63f73b60a57fce",
    2: "e1d9c16aa681708a45f5c7c4e215ceb66e011a2e9f0040713f18aefdb866d53cf76cab2868a39b9f7840edce4fef5a82be67335c77a6068e04112754f27ccf4e",
    4096: "d197b1b33db0143e018b12f3d1d1479e6cdebdcc97c5c0f87f6902e072f457b5143f30602641b3d55cd335988cb36b84376060ecd532e039b742a239434af2d5" };
  ok("PBKDF2 with HMAC-SHA-512 gives, for the password 'password' and the salt 'salt', the values known for 1, 2 and 4096 rounds, in Node and in the WebCrypto the module stands on",
    await (async () => {
      for(const [rounds, hex] of Object.entries(KNOWN)) {
        const viaNode = nodeCrypto.pbkdf2Sync("password", "salt", Number(rounds), 64, "sha512").toString("hex");
        const base = await nodeCrypto.webcrypto.subtle.importKey("raw", Buffer.from("password"), "PBKDF2", false, ["deriveBits"]);
        const viaWeb = Buffer.from(await nodeCrypto.webcrypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-512", salt: Buffer.from("salt"), iterations: Number(rounds) }, base, 512)).toString("hex");
        if(viaNode !== hex || viaWeb !== hex) return false;
      }
      return true;
    })());

  // ---------------------------------------------------------------- a new iv at every save, a new salt and key at every switching on
  const ivs = new Set(), saves = [];
  for(let i = 0; i < 50; i++) { const s = await Crypt.seal(made.ring, SHORT); saves.push(s); ivs.add(JSON.parse(s).iv); }
  ok("fifty saves with one ring are fifty different ivs, and every one opens to the text", ivs.size === 50
    && (await Promise.all(saves.map(s => Crypt.reopen(made.ring, s, FAST)))).every(r => r && r.text === SHORT));
  ok("every save keeps the wrappers as they are: the same salts, ivs and wrapped keys", saves.every(s => JSON.stringify(JSON.parse(s).keys) === JSON.stringify(env.keys)));
  const other = await Crypt.create({ password: PW, again: PW, name: "wallet.json" }, FAST);
  const otherEnv = JSON.parse(await Crypt.seal(other.ring, TEXT));
  ok("two switchings on with the same password are different salts, wrapped keys and codes, and the data differ too",
    other.recovery !== made.recovery && otherEnv.keys.every((k, i) => k.salt !== env.keys[i].salt && k.iv !== env.keys[i].iv && k.key !== env.keys[i].key) && otherEnv.data !== env.data);
  ok("the file of one cannot be opened with the code of the other", await refused(() => Crypt.open(sealed, { recovery: other.recovery }, FAST)) === WRONG);

  // ---------------------------------------------------------------- every bit of the envelope, changed in turn
  const small = await Crypt.create({ password: PW, again: PW }, FAST);
  const smallText = await Crypt.seal(small.ring, SHORT);
  const smallEnv = JSON.parse(smallText);
  /** `env` with the value at `at` (a list of keys) put through `change`. */
  const mutated = (at, change) => {
    const copy = JSON.parse(smallText);
    const holder = at.slice(0, -1).reduce((o, k) => o[k], copy);
    holder[at.at(-1)] = change(holder[at.at(-1)]);
    return JSON.stringify(copy);
  };
  const flipBase64 = (text, bit) => { const bytes = Buffer.from(b64(text)); bytes[bit >> 3] ^= 1 << (bit & 7); return fromB64(bytes); };
  const FIELDS64 = [["keys", 0, "salt"], ["keys", 0, "iv"], ["keys", 0, "key"], ["keys", 1, "salt"], ["keys", 1, "iv"], ["keys", 1, "key"], ["iv"], ["data"]];
  const answers = new Map();
  let flips = 0;
  for(const at of FIELDS64) {
    const value = at.reduce((o, k) => o[k], smallEnv);
    for(let bit = 0; bit < b64(value).length * 8; bit++) {
      flips++;
      const text = mutated(at, (v) => flipBase64(v, bit));
      for(const proof of [{ password: PW }, { recovery: small.recovery }]) {
        const key = await refused(() => Crypt.open(text, proof, FAST));
        answers.set(key, (answers.get(key) || 0) + 1);
      }
    }
  }
  ok(`one bit changed in any byte string of the envelope, ${flips} changes tried with the password and with the code, is the one refusal of a wrong password or a damaged file, never an exception of another kind, never a text`,
    [...answers.keys()].join() === WRONG && flips > 1000, [...answers].join(" "));
  const labels = [[["format"], "fortress-wallet-sealed"], [["cipher"], "aes-256-gcm"], [["keys", 0, "kind"], "password"], [["keys", 0, "kdf"], "pbkdf2-sha512"],
    [["keys", 1, "kind"], "recovery"], [["keys", 1, "kdf"], "hkdf-sha512"]];
  const labelAnswers = new Set();
  for(const [at, label] of labels) {
    for(let i = 0; i < label.length; i++) {
      for(let bit = 0; bit < 8; bit++) {
        const text = mutated(at, (v) => v.slice(0, i) + String.fromCharCode(v.charCodeAt(i) ^ (1 << bit)) + v.slice(i + 1));
        labelAnswers.add(await refused(() => Crypt.open(text, { password: PW }, FAST)));
      }
    }
  }
  ok("one bit changed in a name of the envelope (the format, the cipher, a kind, a function) is a refusal of a kind the code does not know, always the same sentence", [...labelAnswers].join() === NEWER);
  const numberAnswers = new Set();
  for(let bit = 0; bit < 8; bit++) numberAnswers.add(await refused(() => Crypt.open(mutated(["version"], (v) => v ^ (1 << bit)), { password: PW }, FAST)));
  ok("one bit changed in the version is the refusal of a kind the code does not know", [...numberAnswers].join() === NEWER);
  const roundsAnswers = new Set();
  for(let bit = 0; bit < 14; bit++) roundsAnswers.add(await refused(() => Crypt.open(mutated(["keys", 0, "iterations"], (v) => v ^ (1 << bit)), { password: PW }, FAST)));
  ok("one bit changed in the number of rounds is a refusal, a wrong key (the sentence of a wrong password) or a number of a kind the code does not read, and never an opened file",
    [...roundsAnswers].every(a => a === WRONG || a === NEWER) && roundsAnswers.has(WRONG));
  ok("a text of the envelope with a letter outside base64, one cut short and one with something added to it is the sentence of a damaged file, said before any key is made", await (async () => {
    const field = ["keys", 0, "salt"];
    const texts = [mutated(field, (v) => "!" + v.slice(1)), mutated(field, (v) => v.slice(0, -4)), mutated(field, (v) => v + "AAAA"), mutated(["data"], (v) => v.slice(0, 8)),
      mutated(["iv"], (v) => v.replace(/.$/, "=")), mutated(["data"], () => 7), mutated(["keys", 0, "key"], () => null)];
    return (await Promise.all(texts.map(t => refused(() => Crypt.open(t, { password: PW }, FAST))))).every(a => a === DAMAGED) && texts.every(t => refusedNow(() => Crypt.check(t, FAST)) === DAMAGED);
  })());

  // ---------------------------------------------------------------- shapes an envelope may not have
  const without = (at) => { const copy = JSON.parse(smallText); const holder = at.slice(0, -1).reduce((o, k) => o[k], copy); delete holder[at.at(-1)]; return JSON.stringify(copy); };
  const withMore = (at) => { const copy = JSON.parse(smallText); const holder = at.reduce((o, k) => o[k], copy); holder.extra = "x"; return JSON.stringify(copy); };
  const shapes = {
    "a field missing from the envelope": ["format", "version", "cipher", "keys", "iv", "data"].map(k => without([k])),
    "a field missing from a wrapper": ["kind", "kdf", "iterations", "salt", "iv", "key"].map(k => without(["keys", 0, k])).concat(["kind", "kdf", "salt", "iv", "key"].map(k => without(["keys", 1, k]))),
    "a field the description does not have, in the envelope and in each wrapper": [withMore([]), withMore(["keys", 0]), withMore(["keys", 1])],
    "a field in the wrong wrapper": [mutated(["keys", 1], (w) => ({ ...w, iterations: 1000 }))],
    "no wrapper, one, three, and the two in the other order": [mutated(["keys"], () => []), mutated(["keys"], (k) => [k[0]]), mutated(["keys"], (k) => [...k, k[1]]), mutated(["keys"], (k) => [k[1], k[0]])],
    "a version of the future": [mutated(["version"], () => 2), mutated(["version"], () => "1"), mutated(["version"], () => 1.5)],
    "another cipher": [mutated(["cipher"], () => "chacha20-poly1305")],
    "another function for the password, and one for the code": [mutated(["keys", 0, "kdf"], () => "argon2id"), mutated(["keys", 0, "kdf"], () => "pbkdf2-sha256"), mutated(["keys", 1, "kdf"], () => "pbkdf2-sha512")],
    "a number of rounds below the least, above the most, not a whole number, not a number": [mutated(["keys", 0, "iterations"], () => 999), mutated(["keys", 0, "iterations"], () => 100000001),
      mutated(["keys", 0, "iterations"], () => 1000.5), mutated(["keys", 0, "iterations"], () => "1000"), mutated(["keys", 0, "iterations"], () => null), mutated(["keys", 0, "iterations"], () => -1000)],
    "an object which is some other format": ['{"format":"something-else"}', "{}", JSON.stringify(JSON.parse(TEXT))],
  };
  for(const [what, texts] of Object.entries(shapes)) {
    const answers = await Promise.all(texts.map(t => refused(() => Crypt.open(t, { password: PW }, FAST))));
    ok(`${what} is the refusal of a kind the code does not know, with no exception of another kind`, answers.every(a => a === NEWER), answers.join(" "));
    const asked = texts.map(t => refusedNow(() => Crypt.check(t, FAST)));
    ok(`${what} is the same refusal when the envelope is only checked, with no password asked`, asked.every(a => a === NEWER), asked.join(" "));
  }
  ok("a number of rounds below what OWASP recommends is that refusal too, in a page which gives no inner cost, and one above 100,000,000 before any derivation (no time spent)", await (async () => {
    const started = Date.now();
    const a = await refused(() => Crypt.open(smallText, { password: PW }));
    const b = await refused(() => Crypt.open(mutated(["keys", 0, "iterations"], () => 100000001), { password: PW }));
    return a === NEWER && b === NEWER && Date.now() - started < 1000;
  })());
  ok("something which is no JSON, no object, a file cut off in the middle and an empty text are the sentence of a damaged file", await (async () => {
    const texts = ["", "not json at all", "[]", "null", "7", "{", sealed.slice(0, 200), sealed.slice(0, sealed.length - 5)];
    return (await Promise.all(texts.map(t => refused(() => Crypt.open(t, { password: PW }, FAST))))).every(a => a === DAMAGED)
      && texts.every(t => refusedNow(() => Crypt.check(t, FAST)) === DAMAGED);
  })());
  ok("an envelope is checked with no password: a sealed file passes, a file with a bit changed in its data passes too (that is the password's to find), and a plain wallet is a kind the code does not know; a byte order mark in front is read as the opening reads it",
    Crypt.check(smallText, FAST) === true && Crypt.check(mutated(["data"], (v) => flipBase64(v, 3)), FAST) === true
    && refusedNow(() => Crypt.check(TEXT, FAST)) === NEWER && refusedNow(() => Crypt.check(smallText.replace(/^/, "\uFEFF"), FAST)) === null);
  ok("the check has the least number of rounds of the opening: a file of 1000 rounds passes the check of a test and is a kind the code does not know to a page which gives no inner cost, for both",
    refusedNow(() => Crypt.check(smallText)) === NEWER && await refused(() => Crypt.open(smallText, { password: PW })) === NEWER && refusedNow(() => Crypt.check(smallText, FAST)) === null);
  ok("base64 which is not exactly what the module writes (bits left over in the last letter, with one padding sign or two) is refused, though the bytes it holds are the right ones", await (async () => {
    const tried = [];
    for(const at of FIELDS64) {
      const value = at.reduce((o, k) => o[k], smallEnv), pad = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
      if(!pad) continue;
      const letter = value.length - pad - 1, alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
      for(let bits = 1; bits < (pad === 2 ? 16 : 4); bits++) {
        const alias = value.slice(0, letter) + alphabet[alphabet.indexOf(value[letter]) | bits] + value.slice(letter + 1);
        if(alias === value || !b64(alias).equals(b64(value))) continue; // Node reads the alias as the same bytes: only then is it the alias this is about
        const text = mutated(at, () => alias);
        tried.push(refusedNow(() => Crypt.check(text, FAST)) === DAMAGED && await refused(() => Crypt.open(text, { password: PW }, FAST)) === DAMAGED);
      }
    }
    return tried.length >= 4 && tried.every(Boolean);
  })());

  // ---------------------------------------------------------------- the wrong password and the wrong code, the code as typed, the password's NFKC
  ok("a wrong password, a wrong code, none and an empty password are one refusal", (await Promise.all([{ password: PW + "x" }, { password: "" }, { password: PW.toUpperCase() },
    { recovery: "0000-0000-0000-0000-0000-0000-0000-0000" }, { recovery: made.recovery.slice(0, -2) }, { recovery: 7 }, {}, null, "password"]
    .map(p => refused(() => Crypt.open(sealed, p, FAST))))).every(a => a === WRONG));
  let spare = null;
  for(let i = 0; i < 200 && !(spare && /0/.test(spare.recovery) && /1/.test(spare.recovery)); i++) spare = await Crypt.create({ password: PW, again: PW }, FAST);
  const spareText = await Crypt.seal(spare.ring, SHORT);
  const typed = [spare.recovery.toLowerCase(), spare.recovery.replace(/-/g, " "), spare.recovery.replace(/-/g, ""), `  ${spare.recovery.toLowerCase().replace(/-/g, " - ")}  `,
    spare.recovery.replace(/0/g, "O"), spare.recovery.replace(/0/g, "o"), spare.recovery.replace(/1/g, "I"), spare.recovery.replace(/1/g, "l"), spare.recovery.replace(/1/g, "L")];
  ok("a code typed in lower case, with spaces, with no dashes, and with O for 0 and I or L for 1 opens the file, and a letter of the other kind does not", (await Promise.all(typed
    .map(t => Crypt.open(spareText, { recovery: t }, FAST).then(r => r.text === SHORT, () => false)))).every(Boolean)
    && await refused(() => Crypt.open(spareText, { recovery: spare.recovery.replace(/[A-Z]/, "U") }, FAST)) === WRONG);
  const NFC = "za\u017C\u00F3\u0142\u0107 g\u0119\u015Bl\u0105 ja\u017A\u0144 2026", NFD = NFC.normalize("NFD");
  const unicode = await Crypt.create({ password: NFC, again: NFD }, FAST);
  const unicodeText = await Crypt.seal(unicode.ring, SHORT);
  ok("the same password typed with composed and with decomposed letters is one password (the two fields may differ in form), and so is its fullwidth form",
    NFC !== NFD && (await Crypt.open(unicodeText, { password: NFD }, FAST)).text === SHORT && (await Crypt.open(unicodeText, { password: NFC }, FAST)).text === SHORT
    && (await Crypt.open(unicodeText, { password: "\uFF5A" + NFC.slice(1).replace("2026", "\uFF12\uFF10\uFF12\uFF16") }, FAST)).text === SHORT);
  ok("a password with letters outside the Basic Multilingual Plane opens its file", await (async () => {
    const emoji = "\u{1F510}\u{1F511}pa\u00DFw\u00F6rt-\u{1F600}-ok-2026";
    const made2 = await Crypt.create({ password: emoji, again: emoji }, FAST);
    return (await Crypt.open(await Crypt.seal(made2.ring, TEXT), { password: emoji }, FAST)).text === TEXT;
  })());

  // ---------------------------------------------------------------- the password's rules
  const faults = (list, name) => list.map(p => Crypt.passwordFault(p, name));
  ok("a password of fewer than 16 characters is refused, one of 16 is not, and the characters are Unicode characters, not units of UTF-16",
    Crypt.passwordFault("abcdefghijklm45") === "err_crypt_short" && Crypt.passwordFault("pass-word-pass-w!") === null && Crypt.passwordFault("pass-word-pass-!") === null
    && Crypt.passwordFault("\u{1F600}\u{1F601}\u{1F602}\u{1F603}\u{1F604}\u{1F605}\u{1F606}\u{1F607}") === "err_crypt_short"
    && Crypt.passwordFault("\u{1F600}\u{1F601}\u{1F602}\u{1F603}\u{1F604}\u{1F605}\u{1F606}\u{1F607}a\u{1F609}b\u{1F60A}c\u{1F60B}d\u{1F60C}") === null && Crypt.passwordFault("") === "err_crypt_short" && Crypt.passwordFault(null) === "err_crypt_short");
  ok("the length is counted after NFKC: eight letters each written as a letter and an accent, with four more, are twelve characters and refused; sixteen letters with accents are not",
    Crypt.passwordFault("e\u0301".repeat(8) + "x".repeat(4)) === "err_crypt_short" && Crypt.passwordFault("a\u0301b\u0301c\u0301d\u0301e\u0301f\u0301g\u0301h\u0301i\u0301j\u0301k\u0301l\u0301m\u0301n\u0301o\u0301p\u0301") === null);
  ok("one character repeated, one short group repeated and a group which fills the password exactly twice are refused, a long one with a repeat inside is not",
    faults(["a".repeat(20), "abab".repeat(5), "abc".repeat(6), "xyz1".repeat(4), "correcthorsebattery".repeat(2)]).every(f => f === "err_crypt_repeat")
    && Crypt.passwordFault("abcabcabcabcabcabx") === null && Crypt.passwordFault("correcthorsebatterystaple") === null);
  ok("a run of consecutive characters or digits, up or down, and the digits going round, is refused; the same with one letter out of line is not",
    faults(["abcdefghijklmnop", "ABCDEFGHIJKLMNOPQ", "1234567890123456", "98765432109876543", "zyxwvutsrqponmlk", "0123456789012345"]).every(f => f === "err_crypt_sequence")
    && Crypt.passwordFault("abcdefghijklmnoq") === null && Crypt.passwordFault("1234567890123457") === null);
  ok("the name of the file as a password is refused with its extension and without, in any case; no name, or another one, lets it be",
    ["My-Wallet-File-2026.json", "my-wallet-file-2026", "MY-WALLET-FILE-2026.JSON"].every(p => Crypt.passwordFault(p, "My-Wallet-File-2026.json") === "err_crypt_name")
    && Crypt.passwordFault("My-Wallet-File-2026.json") === null && Crypt.passwordFault("My-Wallet-File-2026.json", "other.json") === null
    && Crypt.passwordFault("My-Wallet-File-2026.json", "C:\\Users\\me\\My-Wallet-File-2026.json") === "err_crypt_name");
  ok("no capital letter, digit or sign is asked for: sixteen lower-case letters of no pattern are a password", Crypt.passwordFault("tulipsandwindmills") === null);
  const refusals = {
    "two fields which differ": [{ password: PW, again: PW2 }, "err_crypt_differ"],
    "a short password": [{ password: "short", again: "short" }, "err_crypt_short"],
    "a password of one group": [{ password: "ab".repeat(10), again: "ab".repeat(10) }, "err_crypt_repeat"],
    "a run of characters": [{ password: "abcdefghijklmnopqrst", again: "abcdefghijklmnopqrst" }, "err_crypt_sequence"],
    "the name of the file": [{ password: "the-wallet-name.json", again: "the-wallet-name.json", name: "the-wallet-name.json" }, "err_crypt_name"],
    "no fields at all": [undefined, "err_crypt_short"],
  };
  for(const [what, [fresh, key]] of Object.entries(refusals)) {
    ok(`switching the sealing on with ${what} is the refusal ${key}, and changing a password with it is too`,
      await refused(() => Crypt.create(fresh, FAST)) === key && await refused(() => Crypt.change(made.ring, { password: PW }, fresh, FAST)) === key);
  }
  ok("the refusal of a short password names the least, 16, and the other refusals carry nothing a password could be read from", await (async () => {
    const e = await Crypt.create({ password: "short", again: "short" }, FAST).catch(x => x);
    return e.vars.min === 16 && JSON.stringify(e.vars) === '{"min":16}';
  })());
  ok("a new password is checked before the old one is proved: a wrong old password with a short new one says the new one is short", await refused(() => Crypt.change(made.ring, { password: "wrong" }, { password: "x", again: "x" }, FAST)) === "err_crypt_short");

  // ---------------------------------------------------------------- change of the password
  const changed = await Crypt.change(made.ring, { password: PW }, { password: PW2, again: PW2, name: "wallet.json" }, FAST);
  const changedText = await Crypt.seal(changed, TEXT);
  const changedEnv = JSON.parse(changedText);
  ok("after a change the file opens with the new password and with the code of before, not with the old password", (await Crypt.open(changedText, { password: PW2 }, FAST)).text === TEXT
    && (await Crypt.open(changedText, { recovery: made.recovery }, FAST)).text === TEXT && await refused(() => Crypt.open(changedText, { password: PW }, FAST)) === WRONG);
  ok("a change gives the password wrapper a new salt, iv and wrapped key, and leaves the recovery wrapper as it was; the version of the file is the same",
    ["salt", "iv", "key"].every(f => changedEnv.keys[0][f] !== env.keys[0][f]) && JSON.stringify(changedEnv.keys[1]) === JSON.stringify(env.keys[1]) && changedEnv.version === 1);
  ok("the key of the data is the same after a change: the file sealed before opens with the new ring's own key (a reopen), and the old file's data stand under the new wrappers", await (async () => {
    const back = await Crypt.reopen(changed, sealed, FAST);
    return back && back.text === TEXT;
  })());
  ok("the code is proof enough to change the password, and the new one then opens the file", await (async () => {
    const again = await Crypt.change(made.ring, { recovery: made.recovery }, { password: "third made-up phrase 31", again: "third made-up phrase 31" }, FAST);
    return (await Crypt.open(await Crypt.seal(again, SHORT), { password: "third made-up phrase 31" }, FAST)).text === SHORT;
  })());
  ok("a change with a wrong old password or a wrong code is the one refusal, and the ring is as it was (it still seals what opens with the old password)", await (async () => {
    const a = await refused(() => Crypt.change(made.ring, { password: PW2 }, { password: "fourth made-up phrase 4", again: "fourth made-up phrase 4" }, FAST));
    const b = await refused(() => Crypt.change(made.ring, { recovery: other.recovery }, { password: "fourth made-up phrase 4", again: "fourth made-up phrase 4" }, FAST));
    return a === WRONG && b === WRONG && (await Crypt.open(await Crypt.seal(made.ring, SHORT), { password: PW }, FAST)).text === SHORT;
  })());
  ok("a password changed twice leaves only the last one, and the code works all the time", await (async () => {
    const second = await Crypt.change(changed, { password: PW2 }, { password: "fifth made-up phrase 55", again: "fifth made-up phrase 55" }, FAST);
    const text = await Crypt.seal(second, SHORT);
    return (await Crypt.open(text, { password: "fifth made-up phrase 55" }, FAST)).text === SHORT && (await Crypt.open(text, { recovery: made.recovery }, FAST)).text === SHORT
      && await refused(() => Crypt.open(text, { password: PW2 }, FAST)) === WRONG && await refused(() => Crypt.open(text, { password: PW }, FAST)) === WRONG;
  })());

  // ---------------------------------------------------------------- reopen and prove
  ok("a file saved elsewhere with a new password reopens with the ring held, which then takes the wrappers of the file: its saves open with the new password", await (async () => {
    const back = await Crypt.reopen(made.ring, changedText, FAST);
    if(!back || back.text !== TEXT) return false;
    return (await Crypt.open(await Crypt.seal(back.ring, SHORT), { password: PW2 }, FAST)).text === SHORT;
  })());
  ok("a file sealed with another key reopens to null, a damaged one and one of a kind not known are refusals, not null", await Crypt.reopen(made.ring, await Crypt.seal(other.ring, TEXT), FAST) === null
    && await refused(() => Crypt.reopen(made.ring, "not json", FAST)) === DAMAGED && await refused(() => Crypt.reopen(made.ring, mutated(["version"], () => 9), FAST)) === NEWER
    && await Crypt.reopen(made.ring, mutated(["data"], (v) => flipBase64(v, 3)), FAST) === null);
  ok("a ring made by another module, or no ring, is no ring for any of the functions", (await Promise.all([{}, null, "ring", { key: 1 }].flatMap(r => [
    Crypt.seal(r, "x"), Crypt.reopen(r, sealed, FAST), Crypt.prove(r, { password: PW }), Crypt.change(r, { password: PW }, { password: PW2, again: PW2 }, FAST)]
    .map(p => p.then(() => "no", (e) => e?.name === "TypeError" ? "type" : "other"))))).every(r => r === "type"));
  ok("the proof of the password and of the code is true, and any other is the one refusal", await Crypt.prove(made.ring, { password: PW }) === true && await Crypt.prove(made.ring, { recovery: made.recovery }) === true
    && await refused(() => Crypt.prove(made.ring, { password: PW2 })) === WRONG && await refused(() => Crypt.prove(made.ring, { recovery: other.recovery })) === WRONG && await refused(() => Crypt.prove(made.ring, {})) === WRONG);
  ok("the proof of the ring which was changed is the new password and not the old one", await Crypt.prove(changed, { password: PW2 }) === true && await refused(() => Crypt.prove(changed, { password: PW })) === WRONG);

  // ---------------------------------------------------------------- what the module asks of the WebCrypto, and a save which does not read back
  const calls = { importKey: [], deriveKey: [], other: [], random: 0, keys: [], draws: [], drawRefs: [], raw: [] };
  const state = { breakEncrypt: false };
  const real = nodeCrypto.webcrypto;
  const watching = {
    getRandomValues: (a) => { calls.random++; const r = real.getRandomValues(a); calls.draws.push(Uint8Array.from(a)); calls.drawRefs.push(a); return r; },
    subtle: new Proxy(real.subtle, { get(subtle, name) {
      if(name === "importKey" || name === "deriveKey") return async (...a) => {
        if(name === "importKey" && a[0] === "raw") calls.raw.push({ buffer: a[1], at: Uint8Array.from(a[1]) }); // the module's own buffer and what it held when it was handed over
        const key = await subtle[name](...a);
        calls[name].push({ extractable: a[3], key });
        calls.keys.push(key);
        return key;
      };
      if(name === "encrypt") return async (...a) => { const r = await subtle.encrypt(...a); if(state.breakEncrypt) new Uint8Array(r)[0] ^= 1; return r; };
      if(name === "exportKey" || name === "wrapKey" || name === "generateKey") return async (...a) => { calls.other.push(name); return subtle[name](...a); };
      const v = subtle[name];
      return typeof v === "function" ? v.bind(subtle) : v;
    } }),
  };
  const watched = loadCore([], { crypto: watching });
  const W = watched.Crypt;
  const wMade = await W.create({ password: PW, again: PW }, FAST);
  const wText = await W.seal(wMade.ring, TEXT);
  const wOpened = await W.open(wText, { password: PW }, FAST);
  await W.reopen(wOpened.ring, wText, FAST);
  const wChanged = await W.change(wOpened.ring, { recovery: wMade.recovery }, { password: PW2, again: PW2 }, FAST);
  await W.prove(wChanged, { password: PW2 });
  const keysBefore = calls.deriveKey.length + calls.importKey.length;
  const early = [await refused(() => W.open("not json", { password: PW }, FAST)), await refused(() => W.open(mutated(["data"], () => "!!"), { password: PW }, FAST)),
    await refused(() => W.open(mutated(["version"], () => 9), { password: PW }, FAST)), await refused(() => W.open(mutated(["keys", 0, "salt"], (v) => v.slice(0, -4)), { recovery: wMade.recovery }, FAST))];
  ok("a file damaged where anyone can see it, or of a kind not known, is refused before any key is imported or derived: the password and the code are not touched",
    early.join() === [DAMAGED, DAMAGED, NEWER, DAMAGED].join() && calls.deriveKey.length + calls.importKey.length === keysBefore, early.join());
  ok("every key the module makes or imports is asked for as one which cannot be exported, and the keys it gets say so; nothing exports, wraps or generates a key",
    calls.importKey.length >= 8 && calls.deriveKey.length >= 5 && [...calls.importKey, ...calls.deriveKey].every(c => c.extractable === false)
    && calls.keys.every(k => k.extractable === false) && calls.other.length === 0);
  ok("a key of the ring cannot be exported even when asked for it by hand", await (async () => {
    const dek = calls.importKey.find(c => c.key.algorithm.name === "AES-GCM" && c.key.usages.includes("encrypt")).key;
    return await real.subtle.exportKey("raw", dek).then(() => false, () => true);
  })());
  state.breakEncrypt = true;
  ok("a save which does not read back as the text is refused, and no text comes out of it", await (async () => {
    let got = null;
    const key = await refused(async () => { got = await W.seal(wMade.ring, TEXT); });
    return key === "err_crypt_selfcheck" && got === null;
  })());
  state.breakEncrypt = false;
  ok("and when the encryption is right again, the same ring saves", (await W.open(await W.seal(wMade.ring, SHORT), { password: PW }, FAST)).text === SHORT);
  ok("a browser with no WebCrypto refuses to make a sealing, to open a file and to make a password: one sentence, not an exception", await (async () => {
    const bare = loadCore([], { crypto: undefined }).Crypt;
    const answers = [await refused(() => bare.create({ password: PW, again: PW })), await refused(() => bare.open(sealed, { password: PW }, FAST)), await refused(() => bare.newPassword())];
    return answers.every(a => a === "err_crypt_unavailable");
  })());

  // ---------------------------------------------------------------- the random bytes are the system's, whole; the buffers of secrets are zeroed
  const sameBytes = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  const ofSize = (list, n) => list.filter(d => d.length === n);
  const b64s = (list) => list.map(d => typeof d === "string" ? d : fromB64(d)).sort().join();
  const from0 = calls.draws.length;
  const dMade = await W.create({ password: PW, again: PW }, FAST);
  const created = calls.draws.slice(from0), createdRefs = calls.drawRefs.slice(from0, from0 + created.length);
  const dText = await W.seal(dMade.ring, TEXT);
  const saved = calls.draws.slice(from0 + created.length);
  const dEnv = JSON.parse(dText);
  ok("the key of the data is the 32 bytes the system gave, every one of them: the one draw of 32 bytes is what Node's crypto takes out of the file with the password, and with the code",
    ofSize(created, 32).length === 1 && sameBytes(ofSize(created, 32)[0], nodeDekOf(dText, "password", PW)) && sameBytes(ofSize(created, 32)[0], nodeDekOf(dText, "recovery", dMade.recovery)));
  ok("the recovery code is the 20 bytes the system gave, every one of them: the one draw of 20 bytes is what the code says",
    ofSize(created, 20).length === 1 && sameBytes(ofSize(created, 20)[0], codeBytes(dMade.recovery)));
  ok("the two salts and the two ivs of the wrappers are whole draws, 16 bytes and 12, and the iv of a save is a whole draw of 12 and the only one",
    b64s(ofSize(created, 16)) === b64s([dEnv.keys[0].salt, dEnv.keys[1].salt]) && ofSize(created, 16).length === 2 && b64s(ofSize(created, 12)) === b64s([dEnv.keys[0].iv, dEnv.keys[1].iv]) && ofSize(created, 12).length === 2
    && saved.length === 1 && saved[0].length === 12 && sameBytes(saved[0], b64(dEnv.iv)));
  ok("the buffers the system filled with the key of the data and with the code are zero again once the sealing is made",
    ofSize(createdRefs, 32).length === 1 && ofSize(createdRefs, 20).length === 1 && [...ofSize(createdRefs, 32), ...ofSize(createdRefs, 20)].every(r => r.every(b => b === 0)));
  /** The buffers which a call handed to the WebCrypto as the bytes of a key, and whether the call left every one of them zeroed (after a refusal too). */
  async function handed(fn) {
    const from = calls.raw.length;
    try { await fn(); } catch(e) { if(!isRule(e)) throw e; }
    const list = calls.raw.slice(from);
    return { count: list.length, held: list.every(r => r.at.some(b => b !== 0)), zeroed: list.every(r => r.buffer.every(b => b === 0)) };
  }
  const dBad = (() => { const e = JSON.parse(dText); e.data = flipBase64(e.data, 0); return JSON.stringify(e); })();
  const dOpened = await W.open(dText, { password: PW }, FAST);
  // two files which the ring reads but whose wrappers hold another key than the ring's: one wrapper of the two, and both
  const ringDek = nodeDekOf(dText, "password", PW), stray = nodeCrypto.randomBytes(32);
  const half = await W.reopen(dMade.ring, nodeSeals(TEXT, PW2, other.recovery, 1000, { dek: ringDek, recoveryDek: stray }), FAST);
  const all = await W.reopen(dMade.ring, nodeSeals(TEXT, PW2, other.recovery, 1000, { dek: ringDek, passwordDek: stray, recoveryDek: stray }), FAST);
  const zeroing = [["a new sealing", () => W.create({ password: PW2, again: PW2 }, FAST), 3], ["opening with the password", () => W.open(dText, { password: PW }, FAST), 2],
    ["opening with the code", () => W.open(dText, { recovery: dMade.recovery }, FAST), 2], ["a wrong password", () => W.open(dText, { password: PW2 }, FAST), 1],
    ["a wrong code", () => W.open(dText, { recovery: wMade.recovery }, FAST), 1], ["a file whose data was changed, opened with the right password", () => W.open(dBad, { password: PW }, FAST), 2],
    ["a change of the password", () => W.change(dOpened.ring, { password: PW }, { password: PW2, again: PW2 }, FAST), 3], ["the proof of a password", () => W.prove(dOpened.ring, { password: PW }), 2],
    ["the proof of a wrong password", () => W.prove(dOpened.ring, { password: PW2 }), 1], ["the proof of the code", () => W.prove(dOpened.ring, { recovery: dMade.recovery }), 2],
    ["a proof refused because the wrapper holds another key than the ring's", () => W.prove(all.ring, { password: PW2 }), 2],
    ["a change refused for the same reason", () => W.change(half.ring, { recovery: other.recovery }, { password: PW, again: PW }, FAST), 2]];
  const zeroedAfter = [];
  for(const [what, fn, least] of zeroing) {
    const h = await handed(fn);
    if(h.count < least || !h.held || !h.zeroed) zeroedAfter.push(`${what}: ${h.count} buffers handed over (at least ${least}), held bytes: ${h.held}, zeroed after: ${h.zeroed}`);
  }
  ok("no buffer which held a password, a code or the key of the data is left with its bytes in it after a sealing, an opening, a change or a proof, nor after a refusal", zeroedAfter.length === 0, zeroedAfter.join("; "));

  // ---------------------------------------------------------------- a ring whose wrappers hold another key of the data than the ring's own
  ok("a file whose wrappers wrap another key than the one its data is sealed with is read by the ring, but the wrapper of that other key proves nothing and changes nothing: the proof and the change are refused", await (async () => {
    return !!half && half.text === TEXT && !!all && await W.prove(half.ring, { password: PW2 }) === true
      && await refused(() => W.prove(half.ring, { recovery: other.recovery })) === WRONG
      && await refused(() => W.change(half.ring, { recovery: other.recovery }, { password: PW, again: PW }, FAST)) === WRONG
      && await refused(() => W.prove(all.ring, { password: PW2 })) === WRONG;
  })());

  // ---------------------------------------------------------------- the generator of passwords
  const sample = Array.from({ length: 500 }, () => Crypt.newPassword());
  ok("a generated password is 20 letters in four groups of five joined with dashes, of an alphabet of 32, all different, and every one of them is a good password for the module",
    sample.every(p => /^([0-9a-hj-km-np-qr-tv-z]{5}-){3}[0-9a-hj-km-np-qr-tv-z]{5}$/.test(p) && Crypt.passwordFault(p) === null) && new Set(sample).size === 500);
  const seen = new Set(sample.join("").replace(/-/g, ""));
  ok("every one of the 32 letters turns up in them, and none of the letters which are mistaken for others (I, L, O, U)", seen.size === 32 && !/[ilou]/.test([...seen].join("")));
  const places = Array.from({ length: 20 }, (_, i) => new Set(sample.map(p => p.replace(/-/g, "")[i])).size);
  ok("every one of the 20 places of a password takes nearly every letter in 500 of them (at least 30 of the 32), so none is fixed or short of letters", places.every(n => n >= 30), places.join());
  ok("a password is the letters of one draw of 20 bytes, the low five bits of each byte choosing the letter of its place: no place is the module's own", (() => {
    const from = calls.draws.length, password = W.newPassword(), drawn = calls.draws.slice(from);
    return drawn.length === 1 && drawn[0].length === 20 && password.replace(/-/g, "") === [...drawn[0]].map(b => "0123456789abcdefghjkmnpqrstvwxyz"[b & 31]).join("");
  })());
  ok("the password is made of the random numbers the system gives: a call asks for them, one call for one password", await (async () => {
    const before = calls.random;
    watched.Crypt.newPassword();
    return calls.random === before + 1;
  })());
  /** The places which write `Math.random` as code, not in a comment or a text. */
  const mathRandom = (sources) => Object.entries(sources).filter(([, text]) => /\bMath\s*\.\s*random\b/.test(scan(text).code)).map(([file]) => file);
  const crypt = readFileSync(path.join(APP, "scripts", "core", "wallet", "crypt.js"), "utf8");
  ok("the module never takes a number of its own from Math.random", !mathRandom({ "crypt.js": crypt }).length);
  ok("the search for Math.random finds it as code, with spaces in it, and takes a comment and a text for none",
    mathRandom({ "a.js": "const x = Math.random();", "b.js": "const y = Math . random() * 2;", "c.js": "// Math.random()\nconst s = 'Math.random';", "d.js": "const r = crypto.getRandomValues(a);" }).join() === "a.js,b.js");

  // ---------------------------------------------------------------- no secret in a refusal, the page's policy, what is sealed
  const SECRET = "secret-phrase-for-the-refusals-9876";
  const caught = [];
  const secretSealed = await Crypt.seal((await Crypt.create({ password: SECRET, again: SECRET }, FAST)).ring, SHORT);
  const CODE = made.recovery, CODE_FLAT = CODE.replace(/-/g, "");
  for(const run of [() => Crypt.open(secretSealed, { password: SECRET + "x" }, FAST), () => Crypt.open(secretSealed, { recovery: CODE }, FAST), () => Crypt.open(secretSealed, { recovery: CODE.slice(0, 10) }, FAST),
    () => Crypt.open(mutatedFrom(secretSealed), { password: SECRET }, FAST), () => Crypt.create({ password: SECRET, again: SECRET + "1" }), () => Crypt.create({ password: SECRET.slice(0, 10), again: SECRET.slice(0, 10) }),
    () => Crypt.create({ password: SECRET, again: SECRET, name: SECRET }), () => Crypt.change(made.ring, { password: SECRET }, { password: SECRET, again: SECRET }, FAST),
    () => Crypt.prove(made.ring, { password: SECRET }), () => Crypt.open(secretSealed, { recovery: CODE_FLAT.toLowerCase() }, FAST)]) {
    try { await run(); } catch(e) { caught.push(e); }
  }
  /** `text` with its data changed, so that it is a damaged file. */
  function mutatedFrom(text) { const e = JSON.parse(text); e.data = flipBase64(e.data, 0); return JSON.stringify(e); }
  const said = caught.flatMap(e => [e.message, e.key, JSON.stringify(e.vars), e.stack ?? "", ...LANGS.map(l => I18N.t(l, e.key, e.vars))]).join("\n");
  ok("there were refusals of every sort among these, and none of them nor any text of theirs in the three languages holds the password, the code, or a part of either",
    caught.length === 10 && caught.every(isRule) && ![SECRET, SECRET.slice(0, 10), CODE, CODE_FLAT, CODE.slice(0, 10), PW].some(s => said.includes(s)));
  ok("every refusal the module makes has its text in the three languages, none of them a warning, and its placeholders are the same in the three",
    ["err_crypt_wrong", "err_crypt_damaged", "err_crypt_newer", "err_crypt_short", "err_crypt_repeat", "err_crypt_sequence", "err_crypt_name", "err_crypt_differ", "err_crypt_selfcheck", "err_crypt_unavailable", "err_crypt_tool"]
      .every(key => LANGS.every(l => I18N.t(l, key, { min: 16 }).length > 10 && !I18N.t(l, key, { min: 16 }).includes("{")) && Rules.level(key) === "err"));
  ok("a wrong password or code, a file damaged where no one can tell, a file damaged where anyone can see it and a file of a kind not known are three sentences, and no two are the same in any language",
    LANGS.every(l => new Set([WRONG, DAMAGED, NEWER].map(k => I18N.t(l, k))).size === 3));
  const html = readFileSync(path.join(APP, "app.html"), "utf8");
  const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/)[1];
  ok("the page's policy has no 'wasm-unsafe-eval': the cost of a password is the WebCrypto's, not a library's", policy.includes("script-src 'self'") && !policy.includes("wasm-unsafe-eval"));
  ok("sealing leaves the version of the wallet file as it is: the envelope has a version of its own, 1, and the wallet inside is of the format the file has", WalletFile.FORMAT === 20 && env.version === 1 && JSON.parse(byPassword.text).version === WalletFile.FORMAT);

  // ---------------------------------------------------------------- what is a sealed file
  ok("a sealed file is sealed, of any version, of a kind not known, cut off, with a byte order mark and after blanks; a wallet is not, and nothing a caller could give throws", (() => {
    const yes = [sealed, mutated(["version"], () => 7), mutated(["cipher"], () => "x"), sealed.slice(0, 150), "\uFEFF" + sealed, "\n\n  " + sealed, '{"format":"fortress-wallet-sealed"}'];
    const no = [TEXT, "", "{}", '{"format":"other"}', "[]", "null", "not json", undefined, null, 7, {}, [], '{"version":20,"note":"fortress-wallet-sealed"}'];
    return yes.every(t => Crypt.isSealed(t) === true) && no.every(t => Crypt.isSealed(t) === false);
  })());
  ok("a tool is handed the text of a wallet and refused a sealed one with the sentence for tools, in the three languages", (() => {
    let key = null;
    try { Crypt.requirePlain(sealed); } catch(e) { key = e.key; }
    return Crypt.requirePlain(TEXT) === TEXT && key === "err_crypt_tool" && LANGS.every(l => /encrypt|szyfr|cifr/i.test(I18N.t(l, "err_crypt_tool")));
  })());
  done();
})().catch(e => { console.log("FAIL the suite broke:", e && e.stack || e); process.exit(1); });
