// .tests/xlsx.test.cjs
//
// The .xlsx reader (scripts/core/xlsx.js) on a small export made here, on one wrapped in a zip as XTB wraps it,
// and on broken, cut and oversized ones: a file which cannot be read ends in Xlsx.Unreadable and in nothing else.
//
// In detail, what it holds: The .xlsx reader on a small export made up here: a sheet, a zip with the export in it, a
// part stored or deflated, broken, cut and oversized files, every cut and every changed byte of a file, noise: all of
// them end in a reader's refusal (`Xlsx.Unreadable`) and in nothing else, and each reason has a text in every language.
// Run: tonka test fortress_wallet   (or: node .tests/xlsx.test.cjs)

const { loadCore, loadScripts } = require("../tools/wallet.cjs");
const { zip, parts, workbook } = require("./export.cjs");

const { I18N, Xlsx } = loadCore();
const { ok, done } = require("./check.cjs");

/** How `fn`, which gives a promise, ends: the `why` of an Xlsx.Unreadable, "not a refusal: …" for any other error, "read" when it did not throw. */
const refused = async (fn) => {
  try { await fn(); return "read"; }
  catch(e) { return e instanceof Xlsx.Unreadable && e.name === "Unreadable" ? e.why : `not a refusal: ${e?.message ?? e}`; }
};
const bytes = (buffer) => new Uint8Array(buffer);

(async () => {
  // -------------------------------------------------------------- the reader
  const BOOK = {
    "xl/workbook.xml": '<workbook><sheets><sheet name="Cash Operations" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>Deposit</t></si></sst>",
    "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>12.5</v></c>'
      + '<c r="C1" t="inlineStr"><is><t>a &amp; b</t></is></c></row></sheetData></worksheet>',
  };
  const rows = (await Xlsx.read(bytes(zip(BOOK))))["Cash Operations"];
  ok("a sheet is read: shared text, numbers, text in the cell", rows?.[0]?.A === "Deposit" && rows[0].B === "12.5" && rows[0].C === "a & b",
    JSON.stringify(rows));

  const big = Buffer.alloc(2 * 1024 * 1024);
  const small = { entries: 10, bytes: 1024 * 1024 };
  ok("a part within the limit unpacks", (await Xlsx.unzip(bytes(zip({ "x": big })))["x"]()).length === big.length);
  ok("a part that says it unpacks too big is refused", await refused(() => Xlsx.unzip(bytes(zip({ "x": big })), small)["x"]()) === "err_xlsx_size");
  ok("one that lies about its size is stopped all the same",
    await refused(() => Xlsx.unzip(bytes(zip({ "x": big }, { x: 10 })), small)["x"]()) === "err_xlsx_size");
  ok("one that claims more than the limit is refused before it is unpacked, though what it holds is small",
    await refused(() => Xlsx.unzip(bytes(zip({ "x": "short" }, { x: 5 * 1024 * 1024 })), small)["x"]()) === "err_xlsx_size"
    && (await Xlsx.unzip(bytes(zip({ "x": "short" }, { x: 10 })), small)["x"]()).length === 5);
  ok("a part packed in a way the reader does not know is refused when the archive is opened, not when it is read",
    await refused(async () => Xlsx.unzip(bytes(zip({ "x": "short" }, {}, [], { method: { x: 12 } })))) === "err_xlsx_zip");
  ok("a part which runs past the end of the file is refused when the archive is opened",
    await refused(async () => Xlsx.unzip(bytes(zip({ "x": "short" }, {}, [], { packed: { x: 5000 } })))) === "err_xlsx_zip"
    && await refused(async () => Xlsx.unzip(bytes(zip({ "x": "short" })))) === "read");
  const bare = loadScripts(["xlsx.js"], { DecompressionStream: undefined }).run("Xlsx");
  ok("in a browser which cannot unpack, a deflated file is refused by the reader and not by a crash", await (async () => {
    try { await bare.read(bytes(zip(BOOK))); return false; }
    catch(e) { return e instanceof bare.Unreadable && e.why === "err_xlsx_zip"; }
  })());
  const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`f${i}`, "x"]));
  ok("too many parts are refused", await refused(() => Xlsx.unzip(bytes(zip(many)), small)) === "err_xlsx_size"
    && await refused(() => Xlsx.read(bytes(zip(many)), small)) === "err_xlsx_size");
  const whole = zip(BOOK);
  ok("a cut file is refused, not read past its end", await refused(() => Xlsx.read(bytes(whole.subarray(0, whole.length - 30)))) === "err_xlsx_zip");
  ok("parts not asked for are not unpacked", await (async () => {
    const files = Xlsx.unzip(bytes(zip({ ...BOOK, "bomb": big }, { bomb: 10 })), small);
    return typeof files.bomb === "function" && (await files["xl/workbook.xml"]()).length > 0;
  })());
  ok("an export without a workbook is named as such", await refused(() => Xlsx.read(bytes(zip({ "a.txt": "x" })))) === "err_xlsx_book");

  // -------------------------------------------------------------- what else a file may be
  const sheets = { Cash: [{ A: "Deposit", B: 12.5 }, { A: "a & b <c>", B: 3 }], Other: [{ A: "x" }] };
  const book = workbook(sheets);
  const read = async (buffer, limits) => JSON.stringify(await Xlsx.read(bytes(buffer), limits));
  ok("a sheet made of a few rows is read back whole, every sheet by its name, text with its characters kept",
    await read(book) === JSON.stringify({ Cash: [{ A: "Deposit", B: "12.5" }, { A: "a & b <c>", B: "3" }], Other: [{ A: "x" }] }));
  ok("a zip which holds an .xlsx, and no workbook of its own, is read through that file",
    await read(zip({ "export.xlsx": book })) === await read(book) && await read(zip({ "report/EXPORT.XLSX": book, "readme.txt": "x" })) === await read(book));
  ok("one which holds no .xlsx, or more than one, is no export", await refused(() => Xlsx.read(bytes(zip({ "a.txt": "x" })))) === "err_xlsx_book"
    && await refused(() => Xlsx.read(bytes(zip({ "a.xlsx": book, "b.xlsx": book })))) === "err_xlsx_book");
  ok("the .xlsx inside is read with the same care: one which is cut or no zip is refused",
    await refused(() => Xlsx.read(bytes(zip({ "export.xlsx": book.subarray(0, book.length - 10) })))) === "err_xlsx_zip"
    && await refused(() => Xlsx.read(bytes(zip({ "export.xlsx": "not a zip" })))) === "err_xlsx_zip");
  ok("a workbook of its own is read before an .xlsx beside it", await read(zip({ ...parts(sheets), "other.xlsx": zip({ "a.txt": "x" }) })) === await read(book));
  ok("a part which is stored, not deflated, is read as it is", await read(zip(parts(sheets), {}, Object.keys(parts(sheets)))) === await read(book));
  const { "xl/worksheets/sheet1.xml": _, ...lacking } = parts(sheets);
  ok("a worksheet which the workbook names and the file lacks makes it no export", await refused(() => Xlsx.read(bytes(zip(lacking)))) === "err_xlsx_book");

  // -------------------------------------------------------------- what is no file to read
  ok("a file which is no zip is refused, an empty one too, and what is not bytes", await refused(() => Xlsx.read(bytes(Buffer.from("a,b,c\n1,2,3\n")))) === "err_xlsx_zip"
    && await refused(() => Xlsx.read(new Uint8Array(0))) === "err_xlsx_zip" && await refused(() => Xlsx.read("text")) === "err_xlsx_zip"
    && await refused(() => Xlsx.read(null)) === "err_xlsx_zip" && await refused(() => Xlsx.unzip(undefined)) === "err_xlsx_zip");
  ok("a refusal says why with the key of a text, and what was found in English", await (async () => {
    try { await Xlsx.read(bytes(whole.subarray(0, 40))); } catch(e) { return /^err_xlsx_/.test(e.why) && typeof e.detail === "string" && e.detail.length > 0 && e.message.includes(e.detail); }
    return false;
  })());
  ok("every reason has a text in every language", ["err_xlsx_zip", "err_xlsx_size", "err_xlsx_book"].every(key => ["en", "pl", "pt"]
    .every(lang => I18N.t(lang, key) !== key && I18N.t(lang, key).length > 20)));

  // every cut of a file, and every byte of it changed, ends in sheets or in a refusal of the reader: no other error, no waiting
  const cuts = [];
  for(let n = 0; n < whole.length; n++) cuts.push(await refused(() => Xlsx.read(bytes(whole.subarray(0, n)))));
  ok("a file cut at any place is refused", cuts.every(why => why === "err_xlsx_zip" || why === "err_xlsx_book"), [...new Set(cuts)].join(", "));
  const flipped = [];
  for(let at = 0; at < whole.length; at++) {
    const changed = Buffer.from(whole);
    changed[at] ^= 0xff;
    flipped.push(await refused(() => Xlsx.read(bytes(changed))));
  }
  ok("a file with any byte changed is read, or refused by the reader, and never ends in another error",
    flipped.every(why => !why.startsWith("not a refusal")), [...new Set(flipped)].join(", "));
  let state = 7;
  const next = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const noise = [];
  for(let i = 0; i < 300; i++) {
    const buffer = Buffer.alloc(Math.floor(next() * 400));
    for(let k = 0; k < buffer.length; k++) buffer[k] = Math.floor(next() * 256);
    if(i % 3 === 0 && buffer.length > 22) whole.copy(buffer, 0, 0, Math.min(whole.length, buffer.length)); // a zip's head, then noise
    noise.push(await refused(() => Xlsx.read(bytes(buffer))));
  }
  ok("bytes of every kind end in a refusal of the reader", noise.every(why => why === "err_xlsx_zip" || why === "err_xlsx_book" || why === "err_xlsx_size" || why === "read"),
    [...new Set(noise)].join(", "));
  ok("none of them is read as an export", noise.filter(why => why === "read").length === 0);

  // -------------------------------------------------------------- the text of a cell
  /** The rows of the one sheet of a workbook whose shared text and sheet are given as XML. */
  const cells = async (shared, sheet) => (await Xlsx.read(bytes(zip({ ...BOOK, "xl/sharedStrings.xml": `<sst>${shared}</sst>`,
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1">${sheet}</row></sheetData></worksheet>` }))))["Cash Operations"][0];
  const rich = await cells("<si><r><t>ab</t></r><r><t xml:space=\"preserve\"> cd</t></r><r><t>ef</t></r></si><si><t>x</t><t>y</t></si>",
    '<c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><r><t>1</t></r><r><t>2</t></r><t>3</t></is></c>');
  ok("the text of a cell made of several parts is put together as it is, without anything between them: shared text and inline text alike",
    rich.A === "ab cdef" && rich.B === "xy" && rich.C === "123", JSON.stringify(rich));
  const escaped = await cells("<si><t>&amp;lt; &amp;amp; &amp;gt;</t></si><si><t>&lt;a&gt; &quot;b&quot; &apos;c&apos; &amp;</t></si>",
    '<c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="str"><v>&amp;lt;</v></c><c r="D1" t="inlineStr"><is><t>&amp;quot;</t></is></c>');
  ok("an entity is read once: &amp;lt; is the text &lt; and not a <, and the five of XML are each what they stand for",
    escaped.A === "&lt; &amp; &gt;" && escaped.B === "<a> \"b\" 'c' &" && escaped.C === "&lt;" && escaped.D === "&quot;", JSON.stringify(escaped));
  const named = await Xlsx.read(bytes(zip({ ...BOOK, "xl/workbook.xml": '<workbook><sheets><sheet name="a &amp;lt; b" sheetId="1" r:id="rId1"/></sheets></workbook>' })));
  ok("so is the name of a sheet", Object.keys(named).join() === "a &lt; b");

  // -------------------------------------------------------------- the limits given in part leave the rest
  const entries = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}`, "x"]));
  const crowd = zip(entries(10001)), tidy = zip(entries(20));
  ok("limits given in part keep the others: the bytes alone leave the most parts, and the parts alone the most bytes",
    await refused(() => Xlsx.unzip(bytes(crowd), { bytes: 1024 })) === "err_xlsx_size" && await refused(() => Xlsx.read(bytes(crowd), { bytes: 1024 })) === "err_xlsx_size"
    && await refused(() => Xlsx.unzip(bytes(tidy), { bytes: 1024 })) === "read" && await refused(() => Xlsx.unzip(bytes(tidy), { entries: 5 })) === "err_xlsx_size"
    && await refused(() => Xlsx.unzip(bytes(tidy), {})) === "read" && await refused(() => Xlsx.unzip(bytes(tidy), { entries: 20 })) === "read");
  const huge = zip({ x: Buffer.alloc(70 * 1024 * 1024) });
  ok("the parts alone leave the most bytes a part may unpack to, which is above a few megabytes and below what a file of this size claims",
    await refused(() => Xlsx.unzip(bytes(huge), { entries: 5 })["x"]()) === "err_xlsx_size" && await refused(() => Xlsx.unzip(bytes(huge))["x"]()) === "err_xlsx_size"
    && await refused(() => Xlsx.unzip(bytes(zip({ x: big })), { entries: 5 })["x"]()) === "read");

  // -------------------------------------------------------------- what Xlsx.unzip alone refuses
  const direct = zip({ x: "some text", y: "more text" });
  /** The file with the number of `size` bytes at `at` past the first record of the kind `signature` written as `value`. */
  const patched = (signature, at, value, size = 4) => {
    const copy = Buffer.from(direct);
    const found = copy.lastIndexOf(Buffer.from(signature));
    if(size === 4) copy.writeUInt32LE(value, found + at); else copy.writeUInt16LE(value, found + at);
    return copy;
  };
  const CENTRAL = [0x50, 0x4b, 0x01, 0x02], END = [0x50, 0x4b, 0x05, 0x06], LOCAL = [0x50, 0x4b, 0x03, 0x04];
  ok("a part which cannot be unpacked is refused as an Unreadable by the one who unpacks it, as the unzip alone gives it",
    await refused(() => Xlsx.unzip(bytes(zip({ x: Buffer.alloc(40, 0xff) }, {}, ["x"], { method: { x: 8 } })))["x"]()) === "err_xlsx_zip"
    && await refused(() => Xlsx.unzip(bytes(zip({ x: "not deflated at all, but said to be" }, {}, ["x"], { method: { x: 8 } })))["x"]()) === "err_xlsx_zip"
    && await refused(() => Xlsx.unzip(bytes(direct))["x"]()) === "read");
  ok("an offset which lies past the end of the file is refused by the unzip alone: that of a part, that of the directory, a name and an entry",
    await refused(async () => Xlsx.unzip(bytes(patched(CENTRAL, 42, 0x7fffffff)))) === "err_xlsx_zip"
    && await refused(async () => Xlsx.unzip(bytes(patched(END, 16, 0x7fffffff)))) === "err_xlsx_zip"
    && await refused(async () => Xlsx.unzip(bytes(patched(CENTRAL, 28, 0xffff, 2)))) === "err_xlsx_zip"
    && await refused(async () => Xlsx.unzip(bytes(patched(END, 16, direct.length - 5)))) === "err_xlsx_zip"
    && await refused(async () => Xlsx.unzip(bytes(patched(LOCAL, 26, 0xffff, 2)))) === "err_xlsx_zip"
    && await refused(async () => Xlsx.unzip(bytes(direct))) === "read");

  const bomb = zip({ ...BOOK, "xl/worksheets/sheet1.xml": Buffer.alloc(3 * 1024 * 1024, "x") });
  ok("a sheet which unpacks to more than the limit is refused whatever it says of itself", await refused(() => Xlsx.read(bytes(bomb), small)) === "err_xlsx_size"
    && await refused(() => Xlsx.read(bytes(zip({ ...BOOK, "xl/worksheets/sheet1.xml": Buffer.alloc(3 * 1024 * 1024, "x") }, { "xl/worksheets/sheet1.xml": 5 })), small)) === "err_xlsx_size");
})().then(() => done(), (e) => { console.log(`  FAIL the suite broke: ${e?.stack ?? e}`); process.exit(1); });
