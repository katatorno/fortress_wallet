// .tests/export.cjs
//
// How the suites make a file to read: a zip of given files, an .xlsx of given sheets, and an XTB
// export of given records, all made up here (never an account's). Not a suite: `tonka test` runs
// the `*.test.cjs` files only.

const zlib = require("node:zlib");

/**
 * A zip of the given files, each deflated (or stored, for a name in `stored`); `claim` overrides the
 * unpacked size the directory states of a name, and `lie` the method (`lie.method`) and the packed size
 * (`lie.packed`) it states, by name.
 * @param {Object<string, string|Buffer>} entries
 * @returns {Buffer}
 */
function zip(entries, claim = {}, stored = [], lie = {}) {
  const parts = [], central = [];
  let offset = 0;
  for(const [name, content] of Object.entries(entries)) {
    const data = Buffer.from(content), keep = stored.includes(name), packed = keep ? data : zlib.deflateRawSync(data), n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(keep ? 0 : 8, 8);
    local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(lie.method?.[name] ?? (keep ? 0 : 8), 10); head.writeUInt32LE(lie.packed?.[name] ?? packed.length, 20);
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

const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const column = (i) => String.fromCharCode(65 + i);

/**
 * The files of an .xlsx of the given sheets: each a name and rows, a row being a record of cell values by column
 * letter; a string is kept as shared text, a number as a number.
 * @param {Object<string, Array<Object<string, string|number>>>} sheets
 * @returns {Object<string, string>}
 */
function parts(sheets) {
  const shared = [];
  const names = Object.keys(sheets);
  const files = {
    "xl/workbook.xml": `<workbook><sheets>${names.map((n, i) => `<sheet name="${escape(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${names.map((n, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
  };
  names.forEach((name, i) => {
    const rows = sheets[name].map((row, r) => `<row r="${r + 1}">${Object.entries(row).map(([c, v]) => typeof v === "number"
      ? `<c r="${c}${r + 1}"><v>${v}</v></c>`
      : `<c r="${c}${r + 1}" t="s"><v>${shared.push(v) - 1}</v></c>`).join("")}</row>`).join("");
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData>${rows}</sheetData></worksheet>`;
  });
  files["xl/sharedStrings.xml"] = `<sst>${shared.map(s => `<si><t>${escape(s)}</t></si>`).join("")}</sst>`;
  return files;
}

/** An .xlsx of the given sheets (see `parts`). */
const workbook = (sheets) => zip(parts(sheets));

/** The serial a sheet holds a day as: days since 1899-12-30. */
const serial = (day) => Date.parse(`${day}T00:00:00Z`) / 864e5 + 25569;

/**
 * The sheets of an XTB export made of records: `lots` (`id`, `ticker`, `volume`, `openPrice`, `openDay`, `price`, `side`),
 * `closed` (`name`, `ticker`, `volume`, `openPrice`, `openDay`, `closePrice`, `closeDay`, `id`, `comment`, `side`), `cash`
 * (`type`, `ticker`, `day`, `amount`, `id`, `comment`), `names` of the tickers and the `day` of the report.
 * @returns {Object<string, Array<Object<string, string|number>>>}
 */
function xtbSheets({ lots = [], closed = [], cash = [], names = {}, day }) {
  return {
    "Open Positions": [
      { A: "Product" }, { B: "Position", C: "Ticker" },
      ...Object.entries(names).map(([ticker, name]) => ({ B: name, C: ticker })),
      ...lots.map(l => ({ A: "x", B: Number(l.id), C: l.ticker, E: l.side ?? "BUY", F: l.volume, H: l.price, I: l.openPrice, J: serial(l.openDay) })),
      { A: "Data as of report generated", B: serial(day) },
    ],
    "Closed Positions": [
      { A: "Instrument" },
      ...closed.map(c => ({ A: c.name, B: c.ticker, D: c.side ?? "BUY", E: c.volume, F: c.openPrice, G: serial(c.openDay), H: c.closePrice,
        I: serial(c.closeDay), X: Number(c.id), ...(c.comment ? { Y: c.comment } : {}) })),
    ],
    "Cash Operations": [
      { A: "Type" },
      ...cash.map(c => ({ A: c.type, ...(c.ticker ? { C: c.ticker } : {}), E: serial(c.day), F: c.amount, G: Number(c.id), ...(c.comment ? { H: c.comment } : {}) })),
      { A: "Total", F: cash.reduce((s, c) => s + c.amount, 0) },
    ],
  };
}

module.exports = { zip, parts, workbook, serial, xtbSheets };
