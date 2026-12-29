// .tests/tools.test.cjs
//
// The tools in tools/: the copy kept before a wallet is written, the names git keeps out, the price
// cache's file names, the import tool run on a small export made here (what it prints, what it writes,
// how it refuses, in the wallet's language), and the day `fetch-prices` starts from. The reader and the
// import themselves are held by the suites of their modules (xlsx, xtb).
//
// In detail, what it holds: The copies the tools keep, what git ignores, the price cache's names, the import tool end to
// end on an export made up here (what it prints, what it writes, a refusal printed in the language of the wallet with
// exit code 1, a zip), a file sealed with a password (every tool says one sentence, ends with 1, writes and copies nothing),
// and the day `fetch-prices` starts from (the tool run on a wallet which holds nothing).
// Run: tonka test fortress_wallet   (or: node .tests/tools.test.cjs)

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { APP, Rules, Texts, WalletFile, Xtb, open, save, backupName } = require("../tools/wallet.cjs");
const { cachePath } = require("../tools/fetch-prices.cjs");

const { ok, done } = require("./check.cjs");
const { workbook, xtbSheets, zip } = require("./export.cjs");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fortress-tools-"));
const put = (name, content) => { const f = path.join(tmp, name); fs.writeFileSync(f, content); return f; };

try {
  // -------------------------------------------------------------- the copy before a write
  const example = fs.readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8");
  const wallet = put("my.json", example);
  const data = WalletFile.parse(example);
  data.strategy_notes = "changed";
  const backup = save(wallet, data);
  ok("the copy holds the file as it was", fs.readFileSync(backup, "utf8") === example);
  ok("the file holds the new version", JSON.parse(fs.readFileSync(wallet, "utf8")).strategy_notes === "changed");
  ok("no unfinished write is left behind", !fs.readdirSync(tmp).some(f => f.includes(".tmp-")));
  ok("a copy keeps the extension and its own name", /my\.backup-\d{8}T\d{6}\.json$/.test(backup));
  const plain = put("wallet", example);
  const plainCopy = save(plain, data);
  ok("a file without an extension gets a real copy", plainCopy !== plain && fs.readFileSync(plainCopy, "utf8") === example);
  ok("a copy's name never is the file's", backupName("a/b.json") !== "a/b.json" && backupName("a/b") !== "a/b");

  // -------------------------------------------------------------- what git keeps out
  const ignored = (p) => spawnSync("git", ["check-ignore", "-q", "--no-index", p], { cwd: APP }).status === 0;
  if(spawnSync("git", ["--version"]).status !== 0) console.log("  (skipped) git is not here: what it ignores is not checked");
  else {
    const kept = ["wallet.json", "my.wallet.json", "data/anything.json",
      path.basename(backupName("wallet.json")), path.basename(backupName("my.wallet.json")), path.basename(backupName("notes")),
      "wallet.json.tmp-123"].filter(p => !ignored(p));
    ok("wallet files and their copies stay out of git", !kept.length, kept.join(", "));
    ok("the example and the tools do not", !ignored("data/wallet.example.json") && !ignored("tools/wallet.cjs"));
  }

  // -------------------------------------------------------------- the price cache
  const dir = path.join(tmp, "cache");
  const name = cachePath({ symbol: "../../../x/notes", from: "2026-01-02" }, "2026-11-27", dir);
  ok("a symbol never leads out of the cache", path.dirname(name) === dir, name);
  ok("a plain symbol keeps its name", path.basename(cachePath({ symbol: "WEBN.XETRA", from: "2026-01-02" }, "2026-11-27", dir))
    === "2026-11-27_WEBN.XETRA_2026-01-02.json");

  // -------------------------------------------------------------- the import tool
  const records = { day: "2026-03-01", names: { "WEBN.DE": "World", "OLD.US": "Old Co" },
    lots: [{ id: 1, ticker: "WEBN.DE", volume: 3, openPrice: 10, openDay: "2026-01-05", price: 12 }],
    closed: [{ name: "Old Co", ticker: "OLD.US", volume: 5, openPrice: 20, openDay: "2026-01-06", closePrice: 25, closeDay: "2026-02-01", id: 2, comment: "STC Transfer IN" }],
    cash: [{ type: "Deposit", day: "2026-01-04", amount: 100, id: 9 }] };
  const exported = put("xtb.xlsx", workbook(xtbSheets(records)));
  const zipped = put("xtb.zip", zip({ "export.xlsx": workbook(xtbSheets(records)) }));
  const tool = path.join(APP, "tools", "import-xtb.cjs");
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: "utf8" });
  const own = (language) => {
    const d = WalletFile.parse(example);
    d.settings.language = language;
    return WalletFile.serialize(d);
  };
  const target = put("import.json", own("en"));
  const before = fs.readFileSync(target, "utf8");
  const dry = run(exported, target, "--dry-run");
  ok("a dry run says what the import would do and writes nothing", dry.status === 0 && fs.readFileSync(target, "utf8") === before
    && dry.stdout.includes("dry run: nothing written") && !fs.readdirSync(tmp).some(f => f.startsWith("import.backup")), dry.stdout + dry.stderr);
  const expected = (() => {
    const d = WalletFile.parse(before);
    return { d, done: Xtb.apply(d, Xtb.read(xtbSheets(records))) };
  })();
  ok("it prints the table of the instruments that are held or were, the sold out ones, and the counts",
    dry.stdout.split("\n").slice(0, 4).join("\n") === ["ticker     | id     | quantity before → now | price", "WEBN.DE    | webg   | 115.15 → 3 | 12",
      "sold out: OLD.US", `transactions ${expected.done.transactions}, cash operations 1, XTB cash 100, since 2026-01-04`].join("\n"), dry.stdout);
  const written = run(exported, target);
  ok("a run writes the wallet as the import leaves it, keeps the file as it was beside it and says where",
    written.status === 0 && WalletFile.serialize(WalletFile.parse(fs.readFileSync(target, "utf8"))) === WalletFile.serialize(expected.d)
    && /written, previous version kept in .*import\.backup-\d{8}T\d{6}\.json/.test(written.stdout)
    && fs.readdirSync(tmp).filter(f => f.startsWith("import.backup")).every(f => fs.readFileSync(path.join(tmp, f), "utf8") === before), written.stdout + written.stderr);
  ok("run again on what it wrote, the table says the quantity held before is the one the first run brought",
    run(exported, target, "--dry-run").stdout.split("\n")[1] === "WEBN.DE    | webg   | 3 → 3 | 12", run(exported, target, "--dry-run").stdout);
  const second = put("import-zip.json", own("en"));
  ok("an export which comes as a zip is imported the same", run(zipped, second).status === 0
    && WalletFile.serialize(WalletFile.parse(fs.readFileSync(second, "utf8"))) === WalletFile.serialize(expected.d));

  const refused = (file, language, ...more) => {
    const own1 = put(`refused-${language}.json`, own(language));
    const was = fs.readFileSync(own1, "utf8");
    const r = run(file, own1, ...more);
    return { r, same: fs.readFileSync(own1, "utf8") === was && !fs.readdirSync(tmp).some(f => f.startsWith(`refused-${language}.backup`)) };
  };
  const text = (language, key, vars) => Texts.tr({ settings: { language } }, key, vars);
  const london = put("london.xlsx", workbook(xtbSheets({ ...records, names: { "VOD.UK": "Vod" }, lots: [{ ...records.lots[0], ticker: "VOD.UK" }], closed: [] })));
  const notExport = put("notes.xlsx", workbook({ Notes: [{ A: "hello" }] }));
  const csv = put("data.csv", "a,b\n1,2\n");
  for(const language of ["en", "pl", "pt"]) {
    const l = refused(london, language), n = refused(notExport, language), c = refused(csv, language);
    ok(`a refusal of the import is printed in the wallet's language (${language}), the exit code is 1 and nothing is written`,
      l.r.status === 1 && l.r.stdout.trim() === text(language, "err_xtb_market", { ticker: "VOD.UK", market: "UK" }) && l.same
      && n.r.status === 1 && n.r.stdout.trim() === text(language, "err_xtb_sheets") && n.same
      && c.r.status === 1 && c.r.stdout.trim() === text(language, "err_xlsx_zip") && c.same, [l, n, c].map(x => x.r.stdout + x.r.stderr).join("|"));
  }
  ok("with no file or no wallet it says how to run it, and a wallet which is not there is no refusal of the import",
    run().status === 1 && run().stdout.startsWith("node tools/import-xtb.cjs") && run(exported).status === 1);

  // -------------------------------------------------------------- a file sealed with a password
  const sealedFile = put("sealed.json", JSON.stringify({ format: "fortress-wallet-sealed", version: 1, cipher: "aes-256-gcm", keys: [], iv: "AAAAAAAAAAAAAAAA", data: "AAAAAAAAAAAAAAAAAAAAAAAA" }, null, 2) + "\n");
  const sealedBytes = fs.readFileSync(sealedFile), inFolder = fs.readdirSync(tmp).sort().join();
  const sentence = text("en", "err_crypt_tool");
  const prices = spawnSync(process.execPath, [path.join(APP, "tools", "fetch-prices.cjs"), sealedFile], { encoding: "utf8" });
  const tried = [run(exported, sealedFile), run(exported, sealedFile, "--dry-run"), prices];
  ok("the import, its dry run and the download of prices, given a file sealed with a password, say the one sentence for tools, on one line, and end with 1",
    tried.every(r => r.status === 1 && r.stdout.trim() === sentence && !r.stderr.trim()) && sentence.split("\n").length === 1, tried.map(r => r.stdout + r.stderr).join("|"));
  ok("the sentence says the file is encrypted, that the tool does not read it, and to turn the encryption off in the app", /is encrypted/.test(sentence) && /does not read/.test(sentence) && /turn the encryption off in the app/.test(sentence));
  ok("none of them writes anything or makes a copy: the file is as it was and nothing new lies in its folder", fs.readFileSync(sealedFile).equals(sealedBytes) && fs.readdirSync(tmp).sort().join() === inFolder);
  const refusalKey = (fn) => { try { fn(); return null; } catch(e) { return e instanceof Rules.RuleError ? e.key : `not a refusal: ${e.message}`; } };
  ok("the shared reader refuses a sealed file with the same refusal, and the shared save does not copy it or write over it, though it is handed a wallet to write",
    refusalKey(() => open(sealedFile)) === "err_crypt_tool" && refusalKey(() => save(sealedFile, WalletFile.parse(example))) === "err_crypt_tool"
    && fs.readFileSync(sealedFile).equals(sealedBytes) && fs.readdirSync(tmp).sort().join() === inFolder);
  ok("a plain wallet is read as before by the same reader", WalletFile.serialize(open(target)) === WalletFile.serialize(WalletFile.parse(fs.readFileSync(target, "utf8"))));
}
finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------- the date a download starts from (--since)
{
  const { Dates } = require("../tools/wallet.cjs");
  const example = () => WalletFile.parse(fs.readFileSync(path.join(APP, "data", "wallet.example.json"), "utf8"));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fortress-since-"));
    try {
      // the tool without a network, on a wallet which holds nothing: it gets as far as the rates
      const offline = path.join(dir, "offline.cjs"), file = path.join(dir, "wallet.json");
      // what it asks for goes to the error output
      fs.writeFileSync(offline, 'globalThis.fetch = async (url) => { process.stderr.write(`${url}\\n`); '
        + 'throw new Error("no network in a test"); };\n');
      const d = example();
      d.settings.price_api_key = "stand-in";
      d.transactions = [];
      for(const a of d.assets) a.opening_quantity = 0;
      const text = WalletFile.serialize(d);
      fs.writeFileSync(file, text);
      // the tool keeps its answers here, never in the project's data/
      const env = { ...process.env, FORTRESS_PRICE_CACHE: path.join(dir, "cache") };
      const fetched = (on, ...args) => spawnSync(process.execPath,
        ["--require", offline, path.join(APP, "tools", "fetch-prices.cjs"), on, ...args], { encoding: "utf8", env });
      const since = (date) => fetched(file, `--since=${date}`).stdout.trim();
      for(const date of ["2026-02-30", "2026-13-45", "2027-02-29", "2026-1-2", "2026-01-02T10:00", ""]) {
        const said = since(date);
        ok(`--since=${date} is refused`, said === `--since takes a date YYYY-MM-DD, not ${date}`.trim(), said);
      }
      const said = since("2028-02-29");
      ok("--since with a day of the calendar goes on to the download", said === "ERROR no network in a test", said);
      ok("and the wallet is left as it was", fs.readFileSync(file, "utf8") === text);

      /** Whether the tool, without --since, asks for the rates from `day` on. */
      const from = (day, transactions) => {
        const other = path.join(dir, "traded.json");
        fs.writeFileSync(other, WalletFile.serialize({ ...d, transactions }));
        const run = fetched(other);
        return run.stdout.trim() === "ERROR no network in a test" && run.stderr.includes(`/v1/${day}..?`)
          ? true : (console.log(`       ${run.stdout.trim()} ${run.stderr.trim()}`), false);
      };
      // bought and sold again: nothing is held, so only the rates are asked for
      const traded = (...dates) => dates.map((date, i) => ({ id: `t${i}`, date, asset_id: "webg",
        type: date === [...dates].sort()[0] ? "buy" : "sell", quantity: 1 }));
      ok("without --since the history starts on the day of the first transaction, whatever time follows it",
        from("2026-01-05", traded("2026-03-02", "2026-01-05T10:00")));
      ok("a first transaction without a time starts it as before", from("2026-01-05", traded("2026-01-05", "2026-03-02T09:30")));
      ok("and without transactions it starts a year back", from(Dates.addMonths(Dates.today(), -12), []));
    }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

done();
