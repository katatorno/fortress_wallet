// scripts/Instruments.jsx
//
// The instrument table, used by the market view for equities and by the view of every other category (Category.jsx; in the bonds' tab
// the table lists the instruments with no kind of series alone, and its bucket column offers the buckets of the equities too, as the way to
// move a fund there), by the steps of a new project too, and the table of the opening stock: the day and the price of the purchase of what each
// held to begin with. Prices are edited here, and the quotes through the column "Quotes" (Quotes.jsx), which stands in place of the ticker and the
// symbol; an instrument is moved to another bucket here (one of another category moves it there, and the message says so); quantities change
// through transactions. Targets are set in the bucket itself and recalculated to 100% when its instruments change. An instrument's category is
// its bucket's: choosing the bucket chooses the category. A paper is added by the form of Buy.jsx, not here. Every change of an instrument is
// `Instruments`'.

/**
 * The day and the price of the purchase of what each instrument of a category held to begin with, and the
 * quantity of one which has no transactions (`Instruments.opening`), saved by `Instruments.saveOpening`.
 * @param {object} app
 * @param {string} category
 * @returns {Element|null} null where the category has no such instrument
 */
function openingPanel(app, category) {
  const { data, T } = app;
  const list = Instruments.opening(data, category);
  if(!list.length) return null;
  const grid = (
    <EditGrid rows={list} columns={[
      { key: "name", label: T("col_name"), type: "readonly" },
      { key: "currency", label: T("col_currency"), type: "readonly" },
      { key: "units", label: T("col_quantity"), type: (row) => row.fixed ? "readonly" : "number", min: 0, width: "6rem",
        align: "right", fmt: (v) => I18N.number(app.L, v, 4) },
      { key: "bought", label: T("col_bought"), type: "date" },
      { key: "paid", label: T("col_paid"), type: "number", min: 0, step: "0.0001", width: "6rem" },
    ]} />
  );
  return (
    <Panel title={T("stock_title")} icon="inventory_2">
      <stack gap="sm">
        {grid}
        <small tone="note">{T("stock_help")}</small>
        <row><Button variant="primary" icon="save" onClick={() => {
          if(app.attempt(() => Instruments.saveOpening(data, category, grid.rows))) app.commit(T("flash_stock_saved"));
        }}>{T("btn_save")}</Button></row>
      </stack>
    </Panel>
  );
}

/**
 * Makes a change of the instruments (of the table, the form, and the one table of a category), commits it and says in which buckets the percentages were recalculated,
 * to which category each instrument went which the save moved (the result's `moved`), and whose stored prices were removed; a refusal is shown and nothing changes.
 * @param {object} app
 * @param {() => {buckets:string[], cleared?:string[], moved?:Array<{name:string, category:string}>}} make
 * @param {string} message
 */
function instrumentChange(app, make, message) {
  const { data, T } = app;
  let done;
  if(!app.attempt(() => { done = make(); })) return;
  const { buckets, cleared = [], moved = [] } = done;
  app.commit([
    message,
    buckets.length ? T("flash_rebalanced", { buckets: buckets.join(", ") }) : null,
    ...moved.map(m => T("flash_instrument_moved", { name: m.name, category: Texts.categoryLabel(data, m.category) })),
    cleared.length ? T("flash_prices_removed", { names: cleared.join(", ") }) : null,
  ].filter(Boolean).join(" "));
}

/**
 * The buckets of `categories` as the options of a select, in the buckets' order, and after them those of the categories of `more` which the wallet has
 * buckets of (what the table may move an instrument to); with several categories each says its own.
 */
function bucketOptions(app, categories, more = []) {
  const { data } = app;
  const all = [...categories, ...more.filter(c => !categories.includes(c) && Buckets.of(data, c).length)];
  const several = all.length > 1;
  return all.flatMap(c => Buckets.of(data, c))
    .map(b => [b, several ? `${b} (${Texts.categoryLabel(data, data.buckets[b].category)})` : b]);
}

/**
 * The table of the instruments of `categories` which are not sold out, listed bucket by bucket, with its save. `only`
 * says which of them it lists (a position each), all by default. `moveTo` are categories whose buckets the column of the bucket
 * offers besides those of `categories`, after them and each saying its category: choosing one and saving moves the instrument there
 * (`Instruments.save`), and the message says where it went. The rows are only those of `categories`.
 * @param {object} app
 * @param {string[]} categories
 * @param {(position:object) => boolean} [only]
 * @param {string[]} [moveTo]
 * @returns {Element}
 */
function instrumentTable(app, categories, only = () => true, moveTo = []) {
  const { data, T, money } = app;
  const currencies = Rates.currencies(data);
  const bucketNames = categories.flatMap(c => Buckets.of(data, c));
  // listed bucket by bucket, in the buckets' order
  const pos = Valuation.positions(data).filter(p => categories.includes(p.category) && !Instruments.soldOut(data, p) && only(p))
    .sort((a, b) => bucketNames.indexOf(a.bucket) - bucketNames.indexOf(b.bucket));
  const alerts = categories.every(c => Categories.sells(c)); // what is only bought has no sell alerts
  const withUnit = categories.some(c => Categories.hasUnit(c)); // shares and bonds are counted in pieces: no column of the unit
  const grid = (
    <EditGrid rows={pos.map(p => ({ ...p, delete: false }))} columns={[
      { key: "name", label: T("col_name"), width: "11rem" },
      { key: "bucket", label: T("col_bucket"), type: "select", options: bucketOptions(app, categories, moveTo) },
      quoteColumn(app),
      { key: "currency", label: T("col_currency"), type: "select", options: currencies.map(c => [c, c]) },
      { key: "quantity", label: T("col_quantity"), type: "readonly", align: "right", fmt: (v) => I18N.number(app.L, v, 4) },
      ...(withUnit ? [{ key: "unit", label: T("col_unit"), width: "3.5rem" }] : []),
      { key: "price", label: T("col_price"), type: "number", step: "0.0001", min: 0, width: "6.5rem" },
      { key: "value_base", label: T("col_value_base"), type: "readonly", align: "right", fmt: (v) => money(v, 2) },
      ...(alerts ? [{ key: "alert_price", label: T("col_alert"), type: "number", width: "6rem" }] : []),
      { key: "price_updated", label: T("col_price_date"), type: "readonly", fmt: (v) => v ? Dates.dayMonthYear(v) : "–" },
      { key: "delete", label: T("col_delete"), type: "check" },
    ]} />
  );
  const confirm = <Checkbox label={T("confirm_delete_instruments")} />;
  return (
    <Panel title={T("instruments_title")} icon="table_rows">
      <stack gap="sm">
        <small tone="note">{T("instruments_help")}</small>
        {alerts ? <small tone="note">{T("alert_help")}</small> : null}
        <small tone="note">{T("move_help")}</small>
        <small tone="note">{T("quotes_help")}</small>
        {grid}
        {confirm}
        <row><Button variant="primary" icon="save" onClick={() => {
          if(grid.rows.some(r => r.delete) && !confirm.checked) { app.say("warn_confirm_delete"); return; }
          instrumentChange(app, () => Instruments.save(data, grid.rows), T("flash_instruments_saved"));
        }}>{T("btn_save_instruments")}</Button></row>
      </stack>
    </Panel>
  );
}
