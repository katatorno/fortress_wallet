// scripts/Import.jsx
//
// The import of an XTB export on the page (`tools/import-xtb.cjs` does the same from the command line): a
// collapsed panel with the field for the file, the preview of what the import would do, and the button which
// does it. The file is read on this device (`Xlsx`) and what it holds is `Xtb`'s; nothing is sent to any
// service. The panel is shared: the market's view shows it collapsed, the step of a new project open. In it, folded,
// the steps of downloading the file from XTB (in the browser, up to the download), the names of the buttons as XTB has
// them in its three languages.

const _IMPORT_MAX = 20e6; // the biggest file the field takes, in bytes: an export is a few hundred kilobytes

/**
 * The records of an export file, or null with the reason shown: a file which cannot be read (`Xlsx.Unreadable`,
 * and a file the browser cannot read at all), or sheets which are no XTB export.
 * @param {object} app
 * @param {File} file
 * @returns {Promise<?object>}
 */
async function _importRead(app, file) {
  let sheets;
  try { sheets = await Xlsx.read(new Uint8Array(await file.arrayBuffer())); }
  catch(e) { app.say(e instanceof Xlsx.Unreadable ? e.why : "err_xlsx_zip"); return null; }
  let x = null;
  app.attempt(() => { x = Xtb.read(sheets); });
  return x;
}

/**
 * The table of the preview, a row for each ticker of the export. The bucket of an instrument which is new is chosen
 * from those of its category: a choice is kept in `choice`, by ticker, and draws the preview again (`again`).
 * @param {object} app
 * @param {object} result  what `Xtb.preview` gives
 * @param {Object<string,string>} choice
 * @param {() => void} again
 * @returns {Element}
 */
function _importTable(app, result, choice, again) {
  const { data, T } = app;
  const number = (v) => I18N.number(app.L, v, 4);
  const rows = result.rows.map(r => [
    r.ticker, r.name, r.added ? T("import_new") : "",
    r.added
      ? <Select value={r.bucket} onChange={(bucket) => { choice[r.ticker] = bucket; again(); }}>{options(Buckets.of(data, r.category).map(b => [b, b]))}</Select>
      : r.bucket,
    number(r.before), number(r.now), `${number(r.price)} ${r.currency}`,
  ]);
  return (
    <Table columns={[T("col_ticker"), T("col_name"), T("import_col_new"), T("col_bucket"), T("import_col_before"),
      T("import_col_after"), T("col_price")]} rows={rows} />
  );
}

/**
 * How to download the file from XTB: a folded section with the seven steps in the browser (xStation) and the two notes on a new report
 * and on the zip. Each name of an XTB button is quoted in the language of the page and followed by its names in the other two languages of XTB.
 * @param {function} T the texts of the page
 * @returns {Element}
 */
function _importSteps(T) {
  return (
    <Expander title={T("import_steps_title")} icon="help">
      <stack gap="sm">
        <ol class="facts-list">
          <li>{T("import_step_1")}</li>
          <li>{T("import_step_2")}</li>
          <li>{T("import_step_3")}</li>
          <li>{T("import_step_4")}</li>
          <li>{T("import_step_5")}</li>
          <li>{T("import_step_6")}</li>
          <li>{T("import_step_7")}</li>
        </ol>
        <small tone="note">{T("import_steps_new")}</small>
        <small tone="note">{T("import_steps_zip")}</small>
      </stack>
    </Expander>
  );
}

/**
 * The import of an XTB export: a collapsed panel. A file chosen is read, and the preview of the import shows
 * what the wallet would hold and where a new instrument would go; the button imports it, the wallet being changed
 * only by `Xtb.apply`. A file which cannot be read, or a refusal, is shown as every refusal is, the wallet stays
 * as it was and the field is ready for the next file.
 * @param {object} app
 * @param {boolean} [open]  whether the panel is open: it is collapsed by default
 * @returns {Element}
 */
function importPanel(app, open = false) {
  const { data, T, money } = app;
  const choice = {};        // the bucket chosen for the new instrument of a ticker
  let x = null;             // what the file read holds
  const preview = <div></div>;

  /** Draws the preview of the import of `x`; a refusal of it is shown and takes the file back. */
  function show() {
    let result = null;
    if(!app.attempt(() => { result = Xtb.preview(data, x, choice); })) { x = null; preview.replaceChildren(); return; }
    const first = result.first ? Dates.dayMonthYear(result.first) : "–";
    const go = (
      <Button variant="primary" icon="upload_file" onClick={() => {
        let done = null;
        if(app.attempt(() => { done = Xtb.apply(data, x, choice); })) {
          // a part the import brought in has a tab, which the rail is built again for
          app.commit(T("flash_import_done", { instruments: done.rows.length, operations: done.operations }), { rebuild: !!done.part });
        }
      }}>{T("btn_import")}</Button>
    );
    preview.replaceChildren(
      <stack gap="sm">
        {_importTable(app, result, choice, show)}
        <small tone="note">{T("import_preview_help")}</small>
        <span>{T("import_summary", { operations: result.operations, cash: Texts.amount(data, result.cash, "EUR", 2), first })}</span>
        {result.part ? <Note level="info">{T("import_part_added", { part: T(Parts.nameKey(result.part)) })}</Note> : null}
        <small tone="note">{T("import_prices_help")}</small>
        <row>{go}</row>
      </stack>,
    );
  }

  async function load(file) {
    drop.loading = true;
    x = null;
    for(const ticker of Object.keys(choice)) delete choice[ticker];
    preview.replaceChildren();
    try { x = await _importRead(app, file); }
    finally { drop.loading = false; }
    if(x) show();
  }

  const drop = (
    <FileDrop accept=".xlsx,.zip" maxSize={_IMPORT_MAX} icon="upload_file" title={T("import_drop_title")}
      description={T("import_drop_description")} onFiles={(files) => load(files[0])}
      onError={() => app.say("err_import_file", { size: Kind.sizeText(_IMPORT_MAX) })} />
  );
  // a browser which cannot unpack the files of an export has no field for one: a note says where the import works
  return (
    <Expander title={T("import_title")} icon="upload_file" open={open}>
      <stack gap="sm">
        <small tone="note">{T("import_help")}</small>
        {Browser.can("xtb")
          ? [<small tone="note">{T("import_again_help")}</small>, _importSteps(T), drop, preview]
          : <Note level="info">{T("browser_xtb_unsupported")}</Note>}
      </stack>
    </Expander>
  );
}
