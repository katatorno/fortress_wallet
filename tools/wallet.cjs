// tools/wallet.cjs
//
// Shared by the data tools and the tests: the app's own scripts loaded into Node,
// and reading and writing a wallet file with a copy of the previous version kept
// beside it. A file sealed with a password is read and written by none of them: a tool
// does not ask for the password (`Crypt.requirePlain`, one sentence and the exit code 1).

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const APP = path.join(__dirname, "..");
const CORE = path.join(APP, "scripts", "core");

/**
 * The scripts of scripts/core the tools load: the wallet logic, in the order the page
 * loads it (those of scripts/core/wallet sorted by name), then the plain ones beside
 * that folder which it needs. The others (store, local-file, remember, links, online,
 * config) are the page's: a tool or a test names one it wants (`loadCore(["online.js"])`).
 */
const CORE_FILES = [...fs.readdirSync(path.join(CORE, "wallet")).filter(f => f.endsWith(".js")).sort()
  .map(f => `wallet/${f}`), "base.js", "chart-math.js", "dates.js", "i18n.js", "xlsx.js"];

/** The global a script of scripts/core makes, named after its file: wallet-file.js → WalletFile. */
const moduleName = (file) => {
  const name = path.basename(file, ".js");
  return name === "i18n" ? "I18N" : name.replace(/(^|-)([a-z])/g, (m, dash, letter) => letter.toUpperCase());
};

/**
 * Runs scripts of scripts/core in one fresh context, as the page does: plain
 * scripts sharing one global scope. `globals` stand in for what the browser gives.
 * @param {string[]} files  names inside scripts/core
 * @param {object} [globals]
 * @returns {{ctx: object, run: (code:string) => any}}
 */
function loadScripts(files, globals = {}) {
  // what the browser gives besides the language: the URL, the text coder and decoder, the unpacking of a zip, the WebCrypto and base64
  const ctx = vm.createContext({ console, URL, URLSearchParams, TextDecoder, TextEncoder, DecompressionStream, crypto: globalThis.crypto, btoa, atob, ...globals });
  for(const f of files) vm.runInContext(fs.readFileSync(path.join(CORE, f), "utf8"), ctx, { filename: f });
  return { ctx, run: (code) => vm.runInContext(code, ctx) };
}

/**
 * The wallet logic with the app's texts, plus any further scripts of scripts/core.
 * @param {string[]} [more]  further scripts, loaded after the core ones
 * @param {object} [globals]
 * @returns {{ctx: object, run: (code:string) => any}} and every module of CORE_FILES, by its name
 */
function loadCore(more = [], globals = {}) {
  const loaded = loadScripts([...CORE_FILES, ...more], globals);
  const modules = Object.fromEntries(CORE_FILES.map(moduleName).map(name => [name, loaded.run(name)]));
  const { I18N } = modules;
  I18N.use(I18N.parseToml(fs.readFileSync(path.join(APP, "locales", "translations.toml"), "utf8")));
  return { ...loaded, ...modules };
}

const { ctx, run, ...modules } = loadCore(); // the tools' and the tests' own copy
const { Crypt, I18N, Rules, WalletFile } = modules;

/** The wallet in a file. A file sealed with a password is refused (`Crypt.requirePlain`): a tool does not ask for the password. */
const open = (file) => WalletFile.parse(Crypt.requirePlain(fs.readFileSync(file, "utf8")));

/**
 * `open` for the main of a tool: a refusal of the logic (a sealed file) is one sentence, in the default language (what a sealed
 * file says of itself is nothing, its language included), and the exit code 1, where any other error goes on as it did.
 */
function openOrStop(file) {
  try { return open(file); }
  catch(e) {
    if(!(e instanceof Rules.RuleError)) throw e;
    console.log(I18N.t(I18N.DEFAULT, e.key, e.vars));
    return process.exit(1);
  }
}

/** The name of a copy of `file` made now: "<name>.backup-<time><extension>", never the file itself. */
function backupName(file, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15);
  const ext = path.extname(file);
  const base = ext ? file.slice(0, -ext.length) : file;
  return `${base}.backup-${stamp}${ext}`;
}

/**
 * Writes the wallet: first a copy of the file as it is, then the new text into a
 * temporary file that takes the file's place, so a broken write never leaves
 * half a file behind.
 * @returns {string} where the copy is
 */
function save(file, data) {
  Crypt.requirePlain(fs.readFileSync(file, "utf8")); // a sealed file is neither copied nor written over
  const backup = backupName(file);
  if(path.resolve(backup) === path.resolve(file)) throw new Error(`No name for a copy of ${file}`);
  fs.copyFileSync(file, backup);
  const temp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(temp, WalletFile.serialize(data));
  fs.renameSync(temp, file);
  return backup;
}

module.exports = { APP, CORE_FILES, moduleName, loadScripts, loadCore, ...modules, open, openOrStop, save, backupName };
