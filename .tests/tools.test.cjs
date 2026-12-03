// .tests/tools.test.cjs
//
// The tools in tools/: the .xlsx reader on a small export made here (and on broken
// and oversized ones), the copy kept before a wallet is written, the names git
// keeps out, the price cache's file names, the currencies of the markets, where an
// import puts a new instrument and which currency its account has to be in.
// Run: tonka test fortress_wallet   (or: node .tests/tools.test.cjs)

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const { spawnSync } = require("node:child_process");
const { APP, WalletFile, save, backupName } = require("../tools/wallet.cjs");
const { readXlsx, unzip } = require("../tools/xlsx.cjs");
const { cachePath } = require("../tools/fetch-prices.cjs");
const { currencyOf, importInto } = require("../tools/import-xtb.cjs");

const { ok, done } = require("./check.cjs");
const throws = (fn, pattern) => { try { fn(); return false; } catch(e) { return pattern.test(e.message); } };

/** A zip of the given files, each deflated; `claim` overrides the unpacked size the directory states. */
function zip(entries, claim = {}) {
  const parts = [], central = [];
  let offset = 0;
  for(const [name, content] of Object.entries(entries)) {
    const data = Buffer.from(content), packed = zlib.deflateRawSync(data), n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(8, 10); head.writeUInt32LE(packed.length, 20);
    head.writeUInt32LE(claim[name] ?? data.length, 24); head.writeUInt16LE(n.length, 28); head.writeUInt32LE(offset, 42);
    parts.push(local, n, packed);
    central.push(head, n);
    offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, dir, end]);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fortress-tools-"));
const put = (name, content) => { const f = path.join(tmp, name); fs.writeFileSync(f, content); return f; };

try {
  // -------------------------------------------------------------- the .xlsx reader
  const BOOK = {
    "xl/workbook.xml": '<workbook><sheets><sheet name="Cash Operations" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>Deposit</t></si></sst>",
    "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12.5</v></c>'
      + '<c r="C1" t="inlineStr"><is><t>a &amp; b</t></is></c></row></sheetData></worksheet>',
  };
  const rows = readXlsx(put("export.xlsx", zip(BOOK)))["Cash Operations"];
  ok("a sheet is read: shared text, numbers, text in the cell", rows?.[0]?.A === "Deposit" && rows[0].B === "12.5" && rows[0].C === "a & b",
    JSON.stringify(rows));

  const big = Buffer.alloc(2 * 1024 * 1024);
  const small = { entries: 10, bytes: 1024 * 1024 };
  ok("a part within the limit unpacks", unzip(zip({ "x": big }))["x"]().length === big.length);
  ok("a part that says it unpacks too big is refused", throws(() => unzip(zip({ "x": big }), small)["x"](), /unpacks to/));
  ok("one that lies about its size is stopped all the same",
    throws(() => unzip(zip({ "x": big }, { x: 10 }), small)["x"](), /./));
  ok("too many parts are refused", throws(() => unzip(zip(Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}`, "x"]))), small),
    /11 entries/));
  const whole = zip(BOOK);
  ok("a cut file is refused, not read past its end", throws(() => readXlsx(put("cut.xlsx", whole.subarray(0, whole.length - 30))), /zip/));
  ok("parts not asked for are not unpacked", (() => {
    const files = unzip(zip({ ...BOOK, "bomb": big }, { bomb: 10 }), small);
    return typeof files.bomb === "function" && !!files["xl/workbook.xml"]();
  })());
  ok("an export without a workbook is named as such", throws(() => readXlsx(put("empty.xlsx", zip({ "a.txt": "x" }))), /workbook/));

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
  const name = cachePath({ function: "TIME_SERIES_WEEKLY", symbol: "../../../x/notes" }, "2026-11-27", dir);
  ok("a symbol never leads out of the cache", path.dirname(name) === dir, name);
  ok("a plain symbol keeps its name", path.basename(cachePath({ function: "F", symbol: "WEBN.DEX" }, "2026-11-27", dir))
    === "2026-11-27_F_WEBN.DEX.json");

  // -------------------------------------------------------------- markets
  ok("a market's currency comes from the ticker", currencyOf("NKE.US") === "USD" && currencyOf("WEBN.DE") === "EUR"
    && currencyOf("CDR.PL") === "PLN");
  ok("an unknown market is refused, not taken for euros", throws(() => currencyOf("VOD.UK"), /\.UK/));

  // -------------------------------------------------------------- a new instrument's bucket
  const equities = () => WalletFile.normalize({ version: WalletFile.FORMAT,
    buckets: { first: { category: "equities" }, last: { category: "equities" } } });
  const bought = (ticker) => ({ date: "2026-03-01", names: { [ticker]: ticker }, closed: [], cash: [],
    lots: [{ id: "1", ticker, side: "BUY", volume: 1, openPrice: 10, openDate: "2026-01-05", price: 12 }] });
  const taken = equities();
  importInto(taken, bought("NEW.DE"));
  ok("a new instrument goes into the last bucket of its category", taken.assets[0].bucket === "last");
  ok("one of a category without a bucket is refused, saying so",
    throws(() => importInto(equities(), bought("LYQ2.DE")), /LYQ2\.DE.*no bucket of bonds/));

  // -------------------------------------------------------------- the account's currency
  /** The wallet with an `xtb` account of 100 in `currency`, and an export which pays 50 in. */
  const kept = (currency) => {
    const d = equities();
    d.cash.push({ id: "xtb", name: "XTB", role: "other", currency, amount: 100 });
    return d;
  };
  const paid = { ...bought("NEW.DE"), cash: [{ id: "9", type: "Deposit", ticker: "", date: "2026-01-04", amount: 50 }] };
  const zloty = kept("PLN"), before = JSON.stringify(zloty);
  ok("an import into an account kept in another currency than euros is refused, saying so",
    throws(() => importInto(zloty, paid), /xtb.*PLN.*EUR/));
  ok("and the wallet is left as it was", JSON.stringify(zloty) === before);
  ok("so is one of an export without cash operations", throws(() => importInto(kept("USD"), bought("NEW.DE")), /xtb.*USD/));
  const euros = kept("EUR");
  importInto(euros, paid);
  ok("an account kept in euros takes the import", euros.cash.at(-1).amount === 50 && euros.cash_log.length === 1);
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
