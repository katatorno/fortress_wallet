// scripts/Instruments.jsx
//
// The instrument table and the add form, used by the market view for equities and by
// the view of every other category (Category.jsx; in the bonds' tab the table lists the instruments with no kind of
// series alone), both by the steps of a new project too (the form open there), and the table of the opening stock: the
// day and the price of the purchase of what each held to begin with. Prices and price symbols are
// edited here, and an instrument is moved to another bucket here; quantities change
// through transactions. Targets are set in the bucket itself and recalculated to 100%
// when its instruments change. An instrument's category is its bucket's: choosing the
// bucket chooses the category. Every change of an instrument is `Instruments`'.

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
 * Makes a change of the instruments (of the table, the form, and the one table of a category), commits it and says in which buckets the percentages were recalculated, and
 * whose stored prices were removed; a refusal is shown and nothing changes.
 * @param {object} app
 * @param {() => {buckets:string[], cleared?:string[]}} make
 * @param {string} message
 */
function instrumentChange(app, make, message) {
  const { T } = app;
  let done;
  if(!app.attempt(() => { done = make(); })) return;
  const { buckets, cleared = [] } = done;
  app.commit([
    message,
    buckets.length ? T("flash_rebalanced", { buckets: buckets.join(", ") }) : null,
    cleared.length ? T("flash_prices_removed", { names: cleared.join(", ") }) : null,
  ].filter(Boolean).join(" "));
}

/** The buckets of `categories` as the options of a select, in the buckets' order; with several categories each says its own. */
function _bucketOptions(app, categories) {
  const { data } = app;
  const several = categories.length > 1;
  return categories.flatMap(c => Buckets.of(data, c))
    .map(b => [b, several ? `${b} (${Texts.categoryLabel(data, data.buckets[b].category)})` : b]);
}

/**
 * The table of the instruments of `categories` which are not sold out, listed bucket by bucket, with its save. `only`
 * says which of them it lists (a position each), all by default.
 * @param {object} app
 * @param {string[]} categories
 * @param {(position:object) => boolean} [only]
 * @returns {Element}
 */
function instrumentTable(app, categories, only = () => true) {
  const { data, T, money } = app;
  const currencies = Rates.currencies(data);
  const bucketNames = categories.flatMap(c => Buckets.of(data, c));
  // listed bucket by bucket, in the buckets' order
  const pos = Valuation.positions(data).filter(p => categories.includes(p.category) && !Instruments.soldOut(data, p) && only(p))
    .sort((a, b) => bucketNames.indexOf(a.bucket) - bucketNames.indexOf(b.bucket));
  const alerts = categories.every(c => Categories.sells(c)); // what is only bought has no sell alerts
  const grid = (
    <EditGrid rows={pos.map(p => ({ ...p, delete: false }))} columns={[
      { key: "name", label: T("col_name"), width: "11rem" },
      { key: "bucket", label: T("col_bucket"), type: "select", options: _bucketOptions(app, categories) },
      { key: "ticker", label: T("col_ticker"), width: "7rem" },
      { key: "price_symbol", label: T("col_price_symbol"), width: "7rem" },
      { key: "currency", label: T("col_currency"), type: "select", options: currencies.map(c => [c, c]) },
      { key: "quantity", label: T("col_quantity"), type: "readonly", align: "right", fmt: (v) => I18N.number(app.L, v, 4) },
      { key: "unit", label: T("col_unit"), width: "3.5rem" },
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
        <small tone="note">{T("price_symbol_help")}</small>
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

/**
 * The form which adds an instrument to the buckets of `categories` (`Instruments.add`): a collapsed section, open where
 * `open` says so (the steps of a new project show it open). The tabs and the steps use this one.
 * @param {object} app
 * @param {string[]} categories
 * @param {boolean} [open]
 * @returns {Element}
 */
function addInstrumentPanel(app, categories, open = false) {
  const { data, T } = app;
  const currencies = Rates.currencies(data);
  const bucketOptions = _bucketOptions(app, categories);
  const f = {
    name: <Input />, ticker: <Input />,
    bucket: <Select>{options(bucketOptions)}</Select>,
    currency: <Select>{options(currencies.map(c => [c, c]))}</Select>,
    qty: <NumberInput value={0} min="0" step="any" />,
    price: <NumberInput value={0} min="0" step="any" />,
    unit: <Input value="pcs" />,
  };
  return (
    <Expander title={T("add_instrument_title")} icon="add_circle" open={open}>
      <stack gap="sm">
        {formRow(T("col_name"), f.name)}
        {formRow(T("field_ticker_descr"), f.ticker)}
        {formRow(T("col_bucket"), f.bucket, f.currency)}
        {formRow(T("field_opening_quantity"), f.qty, f.unit)}
        {formRow(T("field_unit_price"), f.price)}
        <row><Button variant="primary" icon="add" onClick={() => instrumentChange(app, () => ({ buckets: Instruments.add(data, {
          name: f.name.value, ticker: f.ticker.value, bucket: f.bucket.value, currency: f.currency.value,
          opening_quantity: f.qty.value, price: f.price.value, unit: f.unit.value,
        }) }), T("flash_instrument_added", { name: f.name.value.trim() }))}>{T("btn_add")}</Button></row>
      </stack>
    </Expander>
  );
}

/**
 * @param {object} app
 * @param {string[]} categories  whose instruments are listed and can be added
 * @param {(position:object) => boolean} [only]  which of them the table lists, all by default
 * @returns {Element[]} the table panel and the add form
 */
function instrumentPanels(app, categories, only) {
  return [instrumentTable(app, categories, only), addInstrumentPanel(app, categories)];
}
