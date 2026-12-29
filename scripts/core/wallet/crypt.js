// scripts/core/wallet/crypt.js
//
// A wallet file sealed with a password: the envelope, the keys, the password and the recovery code. It holds no wallet
// and no view; the open wallet's state (is it sealed, what ring it holds) is the Store's, the questions are the views'.
// The same in the page and in Node (`crypto.subtle` and `crypto.getRandomValues`, nothing else, no library).
//
// THE ENVELOPE. A sealed file is JSON, and it is no wallet: nothing but the envelope can be read from it.
//
//   { "format": "fortress-wallet-sealed", "version": 1, "cipher": "aes-256-gcm",
//     "keys": [ { "kind": "password", "kdf": "pbkdf2-sha512", "iterations": N, "salt": S, "iv": V, "key": K },
//               { "kind": "recovery", "kdf": "hkdf-sha512", "salt": S, "iv": V, "key": K } ],
//     "iv": V, "data": D }
//
// Every byte string (S, V, K, D) is canonical base64. The text of the wallet is encrypted once, with the key of the data
// (DEK: 256 random bits, made when the sealing is switched on), and `iv` is 12 new random bytes at every save, so no `iv`
// is used twice with one DEK. The DEK is put in the file twice, each time encrypted ("wrapped") with AES-256-GCM
// under a key of its own: the one made of the password by PBKDF2-HMAC-SHA-512 (`iterations` rounds, 16 bytes of `salt`),
// and the one made of the recovery code (160 random bits, written as 32 characters of Crockford's base32 in eight groups of
// four) by HKDF-SHA-512. Either opens the file; the file has no other way in.
//
// What is authenticated (the AAD of AES-GCM), so that one changed bit anywhere ends in a refusal and never in a wrong text:
// each wrapper's own fields, and `format`, `version` and `cipher`; and the data, everything of the envelope but `data`, in one
// fixed form (the values in the order of the shape above, as a JSON array). The password is put through NFKC before it is
// counted and used, and nothing is cut from it. A file is read as it says: its number of rounds, kinds and names decide;
// a name, a version, a number of rounds below the least or above the most (or a field more or less than the shape has) which this
// code does not know is the refusal "newer"; a text which is no JSON, or a field which is no canonical base64 of its length (all that is
// seen with no password) is "damaged"; a tag which does not hold, a wrong password or code or a bit changed in a field which still reads
// as base64 is "wrong", one sentence for them all, for none can tell which. `docs/encryption.md` says why.
//
// THE RING. What a person holds after opening or sealing is a ring: the DEK as a WebCrypto key which cannot be exported,
// and the two wrappers as the file had them. It is an empty frozen object here and its contents live in a table of this
// module alone: nobody else reads them, and a ring is passed back to `seal`, `change`, `prove` and `reopen`. Buffers which
// held a password, a code or the raw DEK are zeroed after use (JavaScript promises no more than that).
//
// The cost of a password (`iterations`) is chosen for about a second on a computer; a file carries its own number, so it
// can be raised later without breaking an old file. A last, optional argument `inner` of `create`, `open`, `reopen` and `change`
// (`{ iterations }`) is for the tests, which make the cost small; the page and the tools never give it.

const Crypt = (() => {
  const FORMAT = "fortress-wallet-sealed", VERSION = 1, CIPHER = "aes-256-gcm";
  const PASSWORD_KDF = "pbkdf2-sha512", RECOVERY_KDF = "hkdf-sha512";
  // about a second here (docs/encryption.md); the least is OWASP's for PBKDF2-HMAC-SHA-512, the most keeps a file from asking the page for minutes
  const ITERATIONS = 2000000, LEAST_ITERATIONS = 220000, MOST_ITERATIONS = 100000000;
  const MIN_PASSWORD = 16;
  // bytes: a salt, an iv, the key of the data, the tag AES-GCM adds, the recovery code
  const SALT = 16, IV = 12, DEK = 32, TAG = 16, CODE = 20;
  const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const PIECE = 3 * 8192; // bytes made base64 at a time: few enough for `fromCharCode.apply`, a multiple of three
  const AES = { name: "AES-GCM", length: 256 };
  const HKDF_INFO = "fortress-wallet-sealed recovery v1";
  const NOTHING = new Uint8Array(0);
  /** What a ring holds, by the ring: the key of the data and the two wrappers. */
  const rings = new WeakMap();

  const rule = (key, vars) => new Rules.RuleError(key, vars);
  /** The refusal for a wrong password or code, and for a file which a bit has changed in: one sentence, so that it tells a guesser nothing. */
  const wrong = () => rule("err_crypt_wrong");
  /** The refusal for a file which is damaged where anyone can see it, with no password: no JSON, a letter or a length of a field which is not the shape's. */
  const damaged = () => rule("err_crypt_damaged");
  /** The refusal for an envelope of a kind this code does not know. */
  const newer = () => rule("err_crypt_newer");

  // ---------------------------------------------------------------- bytes and text

  /** The WebCrypto, or the refusal of a browser which has none (it exists only on a page served by https or from the computer itself). */
  function subtle() {
    const c = globalThis.crypto;
    if(!c?.subtle || typeof c.getRandomValues !== "function") throw rule("err_crypt_unavailable");
    return c.subtle;
  }
  /** `n` bytes from the system's random source. */
  function random(n) {
    subtle();
    return globalThis.crypto.getRandomValues(new Uint8Array(n));
  }
  const utf8 = (text) => new TextEncoder().encode(text);
  /** The text of bytes which were encrypted as text: a refusal if they are no UTF-8, which a file whose tag held cannot be. */
  function fromUtf8(bytes) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { throw wrong(); }
  }
  /** Bytes as canonical base64 with its padding: `btoa` of the bytes as characters, in pieces of a multiple of three so that only the last has padding. */
  function toBase64(bytes) {
    const parts = [];
    for(let i = 0; i < bytes.length; i += PIECE) parts.push(btoa(String.fromCharCode.apply(null, bytes.subarray(i, i + PIECE))));
    return parts.join("");
  }
  /**
   * The bytes of canonical base64, `null` for any text which is not exactly what `toBase64` makes: a wrong letter, a wrong length, padding
   * anywhere but at the end, or bits left over in the last letter (they have to be zero, the one thing a second encoding would have shown).
   */
  function fromBase64(text) {
    if(typeof text !== "string" || text.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
    const pad = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
    if(pad && BASE64.indexOf(text[text.length - pad - 1]) & (pad === 2 ? 15 : 3)) return null;
    const binary = atob(text);
    const out = new Uint8Array(binary.length);
    for(let i = 0; i < out.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }
  /** The bytes of a base64 field which has to be `size` long (`least` or more, with `size` negative), or the refusal of a damaged file. */
  function sized(text, size) {
    const bytes = fromBase64(text);
    if(!bytes || (size < 0 ? bytes.length < -size : bytes.length !== size)) throw damaged();
    return bytes;
  }
  /** The password as it is counted and used: NFKC, so the same letter from two keyboards makes the same key. */
  const normal = (password) => String(password).normalize("NFKC");

  // ---------------------------------------------------------------- the recovery code

  /** The 20 bytes of a code as 32 characters of Crockford's base32 in eight groups of four, joined with hyphens. */
  function codeText(bytes) {
    let bits = 0, value = 0, out = "";
    for(const b of bytes) {
      value = (value << 8) | b;
      bits += 8;
      while(bits >= 5) { out += CROCKFORD[(value >>> (bits - 5)) & 31]; bits -= 5; }
      value &= (1 << bits) - 1;
    }
    return out.match(/.{4}/g).join("-");
  }
  /** The bytes of a typed code: any case, with spaces and dashes, O read as 0 and I and L as 1; `null` for what is no code of 32 characters. */
  function codeBytes(text) {
    const chars = String(text).normalize("NFKC").toUpperCase().replace(/[\s\u2010-\u2015-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
    if(chars.length !== 32 || [...chars].some(c => !CROCKFORD.includes(c))) return null;
    const out = [];
    let bits = 0, value = 0;
    for(const c of chars) {
      value = (value << 5) | CROCKFORD.indexOf(c);
      bits += 5;
      if(bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; value &= (1 << bits) - 1; }
    }
    return Uint8Array.from(out);
  }

  // ---------------------------------------------------------------- the password

  /** Whether the whole password is one group repeated (a character, two, any group which fills it exactly at least twice). */
  function repeated(chars) {
    for(let unit = 1; unit <= chars.length / 2; unit++) {
      if(chars.length % unit === 0 && chars.every((c, i) => c === chars[i % unit])) return true;
    }
    return false;
  }
  /** Whether the whole password is a run of consecutive characters, up or down, or of digits going round (…8901…, …2109…). */
  function consecutive(chars) {
    const codes = chars.map(c => c.codePointAt(0));
    const steps = codes.slice(1).map((c, i) => c - codes[i]);
    if(steps.every(s => s === 1) || steps.every(s => s === -1)) return true;
    return chars.every(c => c >= "0" && c <= "9") && (steps.every(s => (s + 10) % 10 === 1) || steps.every(s => (s + 10) % 10 === 9));
  }
  /** Whether the password is the file's name, with its extension or without, in any case. */
  function isName(password, name) {
    if(typeof name !== "string" || !name) return false;
    const file = normal(name).split(/[\\/]/).pop().toLowerCase();
    const own = password.toLowerCase();
    return own === file || own === file.replace(/\.[^.]*$/, "");
  }

  /**
   * The key of the refusal a password earns, `null` if it is good: shorter than 16 characters (counted as Unicode characters, after
   * NFKC), one group repeated, a run of consecutive characters or digits, the name of the file. No capital, digit or sign is demanded.
   * @param {string} password
   * @param {?string} [name]  the name of the file
   * @returns {?string}
   */
  function passwordFault(password, name = null) {
    const chars = [...normal(password ?? "")];
    if(chars.length < MIN_PASSWORD) return "err_crypt_short";
    if(repeated(chars)) return "err_crypt_repeat";
    if(consecutive(chars)) return "err_crypt_sequence";
    if(isName(chars.join(""), name)) return "err_crypt_name";
    return null;
  }

  /** A new random password: 20 characters of a 32-letter alphabet (100 bits), in four groups of five joined with hyphens. */
  function newPassword() {
    const letters = [...random(20)].map(b => "0123456789abcdefghjkmnpqrstvwxyz"[b & 31]);
    return [0, 5, 10, 15].map(i => letters.slice(i, i + 5).join("")).join("-");
  }

  /** The two fields of a new password checked, as one refusal each: they differ, or the password is no good. */
  function checkNew({ password, again, name } = {}) {
    if(normal(password ?? "") !== normal(again ?? "")) throw rule("err_crypt_differ");
    const key = passwordFault(password, name);
    if(key) throw rule(key, { min: MIN_PASSWORD });
  }

  // ---------------------------------------------------------------- the keys

  /** What a proof (`{ password }` or `{ recovery }`) is as bytes to derive a key from, and of which kind; the refusal for any other. */
  function secretOf(proof) {
    if(typeof proof?.password === "string" && proof.password) return { kind: "password", bytes: utf8(normal(proof.password)) };
    if(typeof proof?.recovery === "string") {
      const bytes = codeBytes(proof.recovery);
      if(bytes) return { kind: "recovery", bytes };
    }
    throw wrong();
  }
  /** The key which wraps the DEK, from a secret's bytes (which are zeroed) as the wrapper `w` says: PBKDF2 or HKDF, never exportable. */
  async function wrapKey(w, bytes) {
    const s = subtle(), salt = fromBase64(w.salt);
    try {
      if(w.kind === "password") {
        const base = await s.importKey("raw", bytes, "PBKDF2", false, ["deriveKey"]);
        return await s.deriveKey({ name: "PBKDF2", hash: "SHA-512", salt, iterations: w.iterations }, base, AES, false, ["encrypt", "decrypt"]);
      }
      const base = await s.importKey("raw", bytes, "HKDF", false, ["deriveKey"]);
      return await s.deriveKey({ name: "HKDF", hash: "SHA-512", salt, info: utf8(HKDF_INFO) }, base, AES, false, ["encrypt", "decrypt"]);
    }
    finally { bytes.fill(0); }
  }
  const gcm = (iv, aad) => ({ name: "AES-GCM", iv, additionalData: aad, tagLength: 128 });
  /** `bytes` encrypted under `key`, the data `aad` authenticated with them. */
  async function lock(key, iv, aad, bytes) {
    return new Uint8Array(await subtle().encrypt(gcm(iv, aad), key, bytes));
  }
  /** `bytes` decrypted under `key`, or the refusal "wrong": a tag which does not hold is a wrong key or a changed bit, and no one can tell which. */
  async function unlock(key, iv, aad, bytes) {
    try { return new Uint8Array(await subtle().decrypt(gcm(iv, aad), key, bytes)); }
    catch { throw wrong(); }
  }
  /** What a wrapper authenticates: the head of the envelope and its own fields but the wrapped key. */
  const wrapperAad = (head, w) => utf8(JSON.stringify(["wrapper", head.format, head.version, head.cipher, w.kind, w.kdf, w.iterations ?? null, w.salt, w.iv]));
  /** What the data authenticates: the whole envelope but the data, the values in the order of the shape, as one array. */
  const contentAad = (head, keys, iv) => utf8(JSON.stringify(["content", head.format, head.version, head.cipher,
    keys.map(w => [w.kind, w.kdf, w.iterations ?? null, w.salt, w.iv, w.key]), iv]));
  const HEAD = { format: FORMAT, version: VERSION, cipher: CIPHER };

  /** A wrapper made: the fields `params` (kind, kdf, iterations for a password, salt, iv) and the DEK wrapped under the key of the secret. */
  async function wrap(params, bytes, dek) {
    const key = await wrapKey(params, bytes);
    const wrapped = await lock(key, fromBase64(params.iv), wrapperAad(HEAD, params), dek);
    return Object.freeze({ ...params, key: toBase64(wrapped) });
  }
  /** The raw DEK a wrapper holds, opened with the secret (whose bytes are zeroed): the refusal "wrong" if the secret does not fit. */
  async function unwrap(w, secret) {
    const dek = await unlock(await wrapKey(w, secret.bytes), fromBase64(w.iv), wrapperAad(HEAD, w), fromBase64(w.key));
    if(dek.length !== DEK) throw wrong();
    return dek;
  }
  /** A ring made of the raw DEK (imported as a key which cannot be exported) and the two wrappers. */
  async function makeRing(dek, wraps) {
    const key = await subtle().importKey("raw", dek, "AES-GCM", false, ["encrypt", "decrypt"]);
    const ring = Object.freeze({});
    rings.set(ring, { key, wraps: Object.freeze([...wraps]) });
    return ring;
  }
  /** What a ring holds; the refusal of a thing which is no ring of this module. */
  function stateOf(ring) {
    const state = rings.get(ring);
    if(!state) throw new TypeError("not a ring made by Crypt");
    return state;
  }
  /** The fresh parameters of a wrapper, of the number of rounds the cost is (the least a file is read with follows it). */
  const paramsOf = (kind, inner) => kind === "password"
    ? { kind, kdf: PASSWORD_KDF, iterations: inner?.iterations || ITERATIONS, salt: toBase64(random(SALT)), iv: toBase64(random(IV)) }
    : { kind, kdf: RECOVERY_KDF, salt: toBase64(random(SALT)), iv: toBase64(random(IV)) };
  /** The least number of rounds a file may ask for: the recommendation, or, in a test which made its cost small, that cost. */
  const floorOf = (inner) => inner?.iterations ? Math.min(inner.iterations, LEAST_ITERATIONS) : LEAST_ITERATIONS;

  // ---------------------------------------------------------------- reading an envelope

  const FIELDS = ["cipher", "data", "format", "iv", "keys", "version"];
  const SHAPES = { password: ["iterations", "iv", "kdf", "key", "kind", "salt"], recovery: ["iv", "kdf", "key", "kind", "salt"] };
  const KDFS = { password: PASSWORD_KDF, recovery: RECOVERY_KDF };
  const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const sameNames = (object, names) => Object.keys(object).sort().join() === names.join();

  /** One wrapper of an envelope read and checked, as a frozen object of its text fields in the order of the shape. */
  function readWrapper(w, kind, floor) {
    if(!isObject(w) || w.kind !== kind || w.kdf !== KDFS[kind] || !sameNames(w, SHAPES[kind])) throw newer();
    if(kind === "password" && !(Number.isInteger(w.iterations) && w.iterations >= floor && w.iterations <= MOST_ITERATIONS)) throw newer();
    sized(w.salt, SALT);
    sized(w.iv, IV);
    sized(w.key, DEK + TAG);
    return Object.freeze(kind === "password" ? { kind, kdf: w.kdf, iterations: w.iterations, salt: w.salt, iv: w.iv, key: w.key }
      : { kind, kdf: w.kdf, salt: w.salt, iv: w.iv, key: w.key });
  }
  /**
   * The text of an envelope read, and checked down to the length of each field, before anything is derived from it. A text
   * which is no JSON object, or a field which is no canonical base64 of its length, is the refusal "damaged"; a format, version,
   * cipher, field or name this code does not know, or a number of rounds outside `floor` and the most, "newer". All that is seen with
   * no password; what only the key can tell (a tag which does not hold) is "wrong", and comes later, from the opening.
   * @returns {{keys: object[], iv: string, data: string, bytes: {iv: Uint8Array, data: Uint8Array}}}  the fields as written, and the bytes of `iv` and `data` read once
   */
  function readEnvelope(text, floor) {
    let env;
    try { env = JSON.parse(String(text).replace(/^\uFEFF/, "")); }
    catch { throw damaged(); }
    if(!isObject(env)) throw damaged();
    if(env.format !== FORMAT || env.version !== VERSION || env.cipher !== CIPHER || !sameNames(env, FIELDS)) throw newer();
    if(!Array.isArray(env.keys) || env.keys.length !== 2) throw newer();
    const keys = [readWrapper(env.keys[0], "password", floor), readWrapper(env.keys[1], "recovery", floor)];
    const bytes = { iv: sized(env.iv, IV), data: sized(env.data, -TAG) };
    return { keys, iv: env.iv, data: env.data, bytes };
  }
  /** The text inside an envelope read, with the DEK `key` of a ring. */
  async function decryptData(env, key) {
    return fromUtf8(await unlock(key, env.bytes.iv, contentAad(HEAD, env.keys, env.iv), env.bytes.data));
  }

  // ---------------------------------------------------------------- what is given

  /**
   * Whether a text is a sealed file of any version, one this code cannot open too, and one cut off in the middle: it begins as an
   * envelope does. A wallet is not one. It never throws, whatever it is given.
   * @param {*} text
   * @returns {boolean}
   */
  function isSealed(text) {
    if(typeof text !== "string" || !text.slice(0, 4096).includes(FORMAT)) return false;
    try {
      const env = JSON.parse(text.replace(/^\uFEFF/, ""));
      return isObject(env) && env.format === FORMAT;
    }
    catch { return new RegExp(`^\\uFEFF?\\s*\\{\\s*"format"\\s*:\\s*"${FORMAT}"`).test(text); }
  }

  /**
   * Whether the envelope of a sealed file can be read by this code, before anyone is asked for a password: the reading `open` makes first
   * (the same least number of rounds), and its refusals, "newer" for an envelope of a kind this code does not know and "damaged" for a text
   * which is damaged. Nothing is derived or decrypted, so a file which passes can still be refused ("wrong") for a password which does not fit.
   * @param {string} sealed
   * @returns {true}
   */
  function check(sealed, inner) {
    readEnvelope(sealed, floorOf(inner));
    return true;
  }

  /**
   * What a tool does with a file it was given: hands the text back, or refuses with the sentence that a tool does not read a sealed file.
   * @param {string} text
   * @returns {string}
   */
  function requirePlain(text) {
    if(isSealed(text)) throw rule("err_crypt_tool");
    return text;
  }

  /**
   * Switches the sealing on: the checks of the new password first (the two fields the same, and `passwordFault`), then a new DEK, a new
   * recovery code, the two wrappers. Nothing is written anywhere; the code is in the answer and nowhere else.
   * @param {{password: string, again: string, name: ?string}} fresh
   * @returns {Promise<{ring: object, recovery: string}>}
   */
  async function create(fresh, inner) {
    checkNew(fresh);
    const dek = random(DEK), code = random(CODE);
    try {
      const recovery = codeText(code);
      const wraps = [await wrap(paramsOf("password", inner), utf8(normal(fresh.password)), dek),
        await wrap(paramsOf("recovery", inner), code.slice(), dek)];
      return { ring: await makeRing(dek, wraps), recovery };
    }
    finally { dek.fill(0); code.fill(0); }
  }

  /**
   * The text of a wallet sealed with the ring: a new `iv`, the same DEK, the wrappers the ring holds. Before it is handed out it is read
   * back, the way a file is read, and compared with `text`: a difference is a refusal, and nothing gets to be written.
   * @param {object} ring
   * @param {string} text  the text of the wallet
   * @returns {Promise<string>}
   */
  async function seal(ring, text) {
    const { key, wraps } = stateOf(ring);
    const iv = toBase64(random(IV));
    const data = await lock(key, fromBase64(iv), contentAad(HEAD, wraps, iv), utf8(text));
    const sealed = JSON.stringify({ ...HEAD, keys: wraps, iv, data: toBase64(data) }, null, 2) + "\n";
    let back = null;
    try { back = await decryptData(readEnvelope(sealed, 0), key); }
    catch { back = null; }
    if(back !== text) throw rule("err_crypt_selfcheck");
    return sealed;
  }

  /**
   * Opens a sealed file with a password or with the recovery code: the text of the wallet and a ring for the saves that follow. A wrong
   * password or code and a file changed in its data are one refusal ("wrong"); an envelope of a kind this code does not know is "newer",
   * and one which is damaged where anyone can see it (no JSON, a letter or a length of a field not the shape's), "damaged", before any key is made.
   * @param {string} sealed
   * @param {{password: string}|{recovery: string}} proof
   * @returns {Promise<{text: string, ring: object}>}
   */
  async function open(sealed, proof, inner) {
    const env = readEnvelope(sealed, floorOf(inner));
    const secret = secretOf(proof);
    const dek = await unwrap(env.keys.find(w => w.kind === secret.kind), secret);
    try {
      const ring = await makeRing(dek, env.keys);
      return { text: await decryptData(env, rings.get(ring).key), ring };
    }
    finally { dek.fill(0); }
  }

  /**
   * Reads a sealed file again with the key a ring already holds, which asks for no password: the text, and the ring with the wrappers the
   * file has now (the password may have been changed elsewhere); `null` when the file is sealed with another key.
   * @param {object} ring
   * @param {string} sealed
   * @returns {Promise<?{text: string, ring: object}>}
   */
  async function reopen(ring, sealed, inner) {
    const { key } = stateOf(ring);
    const env = readEnvelope(sealed, floorOf(inner));
    let text;
    try { text = await decryptData(env, key); }
    catch { return null; }
    const again = Object.freeze({});
    rings.set(again, { key, wraps: Object.freeze([...env.keys]) });
    return { text, ring: again };
  }

  /** The raw DEK, from the ring's wrapper of the kind the proof is, and shown to be the ring's own key (a probe encrypted by the ring opens with it). */
  async function dekOf(ring, proof) {
    const { key, wraps } = stateOf(ring);
    const secret = secretOf(proof);
    const dek = await unwrap(wraps.find(w => w.kind === secret.kind), secret);
    try {
      const probe = random(16), iv = random(IV);
      const test = await subtle().importKey("raw", dek, "AES-GCM", false, ["decrypt"]);
      await unlock(test, iv, NOTHING, await lock(key, iv, NOTHING, probe));
    }
    catch(e) { dek.fill(0); throw e; }
    return dek;
  }

  /**
   * Whether a proof fits the ring: `true`, or the refusal "wrong". The way to ask for the password again before switching the sealing off.
   * @param {object} ring
   * @param {{password: string}|{recovery: string}} proof
   * @returns {Promise<boolean>}
   */
  async function prove(ring, proof) {
    (await dekOf(ring, proof)).fill(0);
    return true;
  }

  /**
   * A new password for the same file, which is a new ring with the same DEK and the same recovery code: the new password is checked first,
   * then the proof of the old one (or of the code); the password wrapper gets a new salt and a new `iv`. Nothing is written; the next
   * `seal` is the save. The old password opens no file sealed with the new ring, but the DEK stays what it was (docs/encryption.md).
   * @param {object} ring
   * @param {{password: string}|{recovery: string}} proof
   * @param {{password: string, again: string, name: ?string}} fresh
   * @returns {Promise<object>}
   */
  async function change(ring, proof, fresh, inner) {
    checkNew(fresh);
    const dek = await dekOf(ring, proof);
    try {
      const password = await wrap(paramsOf("password", inner), utf8(normal(fresh.password)), dek);
      return await makeRing(dek, [password, stateOf(ring).wraps.find(w => w.kind === "recovery")]);
    }
    finally { dek.fill(0); }
  }

  return { isSealed, requirePlain, check, passwordFault, newPassword, create, seal, open, reopen, change, prove };
})();
