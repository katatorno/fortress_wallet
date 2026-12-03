// scripts/core/xlsx.js
//
// Just enough of .xlsx for a broker's export, in the browser as in Node: the zip is read by hand and
// unpacked with the `DecompressionStream` both have, each sheet becomes rows of { column letter: text }.
// No dependencies, no Node module, nothing of the wallet.
//
// The file comes from outside, so the zip is read with care: every offset is checked against the file, only
// the parts a sheet needs are unpacked, and none may unpack to more than a limit (a small zip can claim
// gigabytes, or lie about its size): the reading of a part stops when the limit is passed. A file which cannot
// be read ends in `Xlsx.Unreadable`, and in nothing else.

const Xlsx = (() => {
  const LIMITS = { entries: 10000, bytes: 64 * 1024 * 1024 };
  const END = 0x06054b50, CENTRAL = 0x02014b50, LOCAL = 0x04034b50; // the signatures of the zip's records

  /**
   * A file which cannot be read: not a zip archive, cut or damaged, too big, or no .xlsx export. `why` is the key
   * of the text which says so, `detail` what was found, in English, for a log.
   */
  class Unreadable extends Error {
    constructor(why, detail = "") {
      super(`Not a readable file (${why}): ${detail}`);
      this.name = "Unreadable";
      this.why = why;
      this.detail = detail;
    }
  }

  /**
   * The bytes of a deflated part, unpacked through `DecompressionStream`; reading stops, and the part is refused,
   * as soon as it is past `limit` bytes, whatever the archive says of its size.
   */
  async function _inflate(raw, limit, name) {
    const stream = new DecompressionStream("deflate-raw");
    const writer = stream.writable.getWriter();
    // what the writing side meets is met by the reading side too, and is handled there
    writer.write(raw).then(() => writer.close()).catch(() => {});
    const reader = stream.readable.getReader();
    const chunks = [];
    let total = 0;
    try {
      for(;;) {
        const { done, value } = await reader.read();
        if(done) break;
        total += value.length;
        if(total > limit) { await reader.cancel().catch(() => {}); throw new Unreadable("err_xlsx_size", `${name} unpacks to more than ${limit} bytes`); }
        chunks.push(value);
      }
    }
    catch(e) {
      if(e instanceof Unreadable) throw e;
      throw new Unreadable("err_xlsx_zip", `${name} cannot be unpacked: ${e?.message ?? e}`);
    }
    const out = new Uint8Array(total);
    let at = 0;
    for(const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
    return out;
  }

  /**
   * The files of a zip archive by name, each unpacked only when it is asked for.
   * @param {Uint8Array} bytes
   * @param {{entries?:number, bytes?:number}} [limits]  the most parts, and the most bytes a part may unpack to
   * @returns {Object<string, () => Promise<Uint8Array>>}
   */
  function unzip(bytes, limits = LIMITS) {
    const max = { ...LIMITS, ...limits };
    const broken = (detail, why = "err_xlsx_zip") => { throw new Unreadable(why, detail); };
    if(!ArrayBuffer.isView(bytes)) broken("not bytes");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const length = bytes.byteLength;
    const u16 = (at) => (at >= 0 && at + 2 <= length ? view.getUint16(at, true) : broken(`offset ${at}`));
    const u32 = (at) => (at >= 0 && at + 4 <= length ? view.getUint32(at, true) : broken(`offset ${at}`));
    let end = length - 22;
    while(end >= 0 && view.getUint32(end, true) !== END) end--;
    if(end < 0) broken("no end of the central directory");
    const count = u16(end + 10);
    if(count > max.entries) broken(`${count} entries`, "err_xlsx_size");
    const files = Object.create(null);
    let at = u32(end + 16);
    for(let i = 0; i < count; i++) {
      if(u32(at) !== CENTRAL) broken(`entry ${i}`);
      const method = u16(at + 10), packed = u32(at + 20), full = u32(at + 24);
      const nameLength = u16(at + 28), extra = u16(at + 30), comment = u16(at + 32);
      const local = u32(at + 42);
      if(at + 46 + nameLength > length) broken(`entry ${i} runs past the end`);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
      if(u32(local) !== LOCAL) broken(`local header of ${name}`);
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      if(start + packed > length) broken(`${name} runs past the end`);
      if(method !== 0 && method !== 8) broken(`${name} is packed in a way this reader does not know`);
      files[name] = async () => {
        if(full > max.bytes || packed > max.bytes) broken(`${name} unpacks to ${Math.max(full, packed)} bytes`, "err_xlsx_size");
        const raw = bytes.slice(start, start + packed);
        return method === 8 ? _inflate(raw, max.bytes, name) : raw;
      };
      at += 46 + nameLength + extra + comment;
    }
    return files;
  }

  const _decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const _textOf = (xml) => _decode([...xml.matchAll(/<t(?: [^>]*)?>([^<]*)<\/t>/g)].map(m => m[1]).join(""));

  /** The rows of a sheet's XML: each a record of the cells' text by column letter. */
  function _rows(xml, shared) {
    return [...xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map(r => {
      const row = {};
      for(const c of r[1].matchAll(/<c r="([A-Z]+)[0-9]+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const [, column, attributes, body = ""] = c;
        const value = (body.match(/<v>([^<]*)<\/v>/) || [])[1];
        row[column] = / t="s"/.test(attributes) ? shared[Number(value)] : value === undefined ? _textOf(body) : _decode(value);
      }
      return row;
    });
  }

  /**
   * The sheets of an .xlsx file: the name of each, and its rows, each a record of the cells' text by column
   * letter. A zip without a workbook which holds exactly one .xlsx file (as a broker's export may come) is read
   * through that file. Throws Xlsx.Unreadable for anything else, and for a file which is not a readable archive.
   * @param {Uint8Array} bytes
   * @param {{entries?:number, bytes?:number}} [limits]  as `unzip`
   * @returns {Promise<Object<string, Array<Object<string,string>>>>}
   */
  async function read(bytes, limits = LIMITS) {
    try {
      let files = unzip(bytes, limits);
      if(!files["xl/workbook.xml"]) {
        const inner = Object.keys(files).filter(name => /\.xlsx$/i.test(name));
        if(inner.length === 1) files = unzip(await files[inner[0]](), limits);
      }
      const part = async (name) => {
        if(!files[name]) throw new Unreadable("err_xlsx_book", `${name} is missing`);
        return new TextDecoder().decode(await files[name]());
      };
      const shared = files["xl/sharedStrings.xml"]
        ? [...(await part("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => _textOf(m[1])) : [];
      const relations = await part("xl/_rels/workbook.xml.rels");
      const targets = Object.fromEntries([...relations.matchAll(/<Relationship [^>]*>/g)]
        .map(m => [m[0].match(/ Id="([^"]*)"/)?.[1], m[0].match(/ Target="([^"]*)"/)?.[1]]));
      const sheets = Object.create(null);
      for(const m of (await part("xl/workbook.xml")).matchAll(/<sheet [^>]*>/g)) {
        const name = _decode(m[0].match(/ name="([^"]*)"/)?.[1] ?? "");
        const target = String(targets[m[0].match(/ r:id="([^"]*)"/)?.[1]] ?? "").replace(/^\/?(xl\/)?/, "xl/");
        sheets[name] = _rows(await part(target), shared);
      }
      return sheets;
    }
    catch(e) {
      if(e instanceof Unreadable) throw e;
      throw new Unreadable("err_xlsx_zip", String(e?.message ?? e));
    }
  }

  return { read, unzip, Unreadable };
})();
