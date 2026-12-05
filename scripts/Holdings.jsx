// scripts/Holdings.jsx
//
// The one table of a category's instruments, for a category which has no view of its own (the metals, any other): first what
// is read (the name, what is held and how it began: the quantity, the unit where the category has one, the day it was bought, what was paid for it in the
// currency the owner paid in, and that in the base currency at the rate of that day; its price, its currency and what it is worth), then
// what is changed seldom (the bucket, the ticker, the price symbol, the sell alert where the category is sold, the day of the
// price) and deleting it. Under it a note says that the unit of a metal is chosen when it is added. What it shows and saves is `Holdings`'.

/**
 * The text of the quantity of a row: for an instrument with transactions what is held, with how much of it was there at the
 * start where that is something else; for one without them the field is its opening quantity, so this is not asked.
 * @param {object} app
 * @param {object} row  a row of `Holdings.rows`
 * @returns {string}
 */
function _heldText(app, row) {
  const held = I18N.number(app.L, row.quantity, 4);
  return row.units > 0 && row.units !== row.quantity ? app.T("holdings_at_start", { quantity: held, units: I18N.number(app.L, row.units, 4) }) : held;
}

/** A gain as a signed amount in the base currency with its share of the cost beside it. */
function _holdingGain(app, gain, cost) {
  const sign = gain > 0 ? "+" : "";
  return sign + app.money(gain, 2) + (cost > 0 ? ` (${sign}${I18N.percent(app.L, gain / cost * 100)})` : "");
}

/**
 * The table of the instruments of a category (`Holdings.rows`) with its save (`Holdings.save`). The quantity is a field for an
 * instrument without transactions, its opening quantity; one with transactions has the quantity it holds to read, and, where
 * it has no opening quantity, dashes in the columns of the day, the amount and the currency of its purchase. The amount is what
 * was paid in all, in the currency chosen next to it; the next column says what that is in the base currency. Deleting needs the confirmation
 * under the table. Under it a button, and what the day and the amount are of and how the amount is converted.
 * @param {object} app
 * @param {string} category
 * @returns {Element}
 */
function holdingsPanel(app, category) {
  const { data, T, money } = app;
  const list = Holdings.rows(data, category);
  if(!list.length) return <Panel title={T("instruments_title")} icon="table_rows"><Empty icon="table_rows" description={T("bucket_empty")} /></Panel>;
  const currencies = Rates.currencies(data).map(c => [c, c]);
  const buckets = Buckets.of(data, category);
  const alerts = Categories.sells(category); // what is only bought has no sell alerts
  const withUnit = Categories.hasUnit(category); // a category counted in pieces has no column of the unit
  // the day, the amount and the currency of the purchase are of what there was at the start: none where there was nothing
  const began = (row) => !row.fixed || row.units > 0;
  const dash = () => "–";
  const grid = (
    <EditGrid rows={list.map(r => ({ ...r, delete: false }))} columns={[
      { key: "name", label: T("col_name"), width: "9rem" },
      { key: "units", label: T("col_quantity"), type: (row) => row.fixed ? "readonly" : "number", min: 0, step: "any", width: "5rem",
        align: "right", wrap: "7rem", fmt: (v, row) => _heldText(app, row) },
      ...(withUnit ? [{ key: "unit", label: T("col_unit"), width: "3rem" }] : []),
      { key: "bought", label: T("col_bought"), type: (row) => began(row) ? "date" : "readonly", fmt: dash },
      { key: "paid", label: T("col_paid_amount"), type: (row) => began(row) ? "number" : "readonly", min: 0, step: "any", width: "5.5rem", align: "right", fmt: dash },
      { key: "paid_currency", label: T("col_paid_currency"), type: (row) => began(row) ? "select" : "readonly", options: currencies, width: "5rem", fmt: dash },
      { key: "paid_base", label: T("col_paid_base"), type: "readonly", align: "right", fmt: (v) => v == null ? "–" : money(v, 2) },
      { key: "price", label: T("col_price"), type: "number", step: "0.0001", min: 0, width: "5.5rem" },
      { key: "currency", label: T("col_currency"), type: "select", options: currencies, width: "5rem" },
      { key: "value_base", label: T("col_value_base"), type: "readonly", align: "right", fmt: (v) => money(v, 2) },
      { key: "cost_base", label: T("col_cost"), type: "readonly", align: "right", fmt: (v, row) => row.cost_known ? money(v, 2) : "–" },
      { key: "gain_base", label: T("col_gain"), type: "readonly", align: "right", wrap: "6.5rem", fmt: (v, row) => row.cost_known ? _holdingGain(app, v, row.cost_base) : "–" },
      ...(buckets.length > 1 ? [{ key: "bucket", label: T("col_bucket"), type: "select", options: buckets.map(b => [b, b]) }] : []),
      { key: "ticker", label: T("col_ticker"), width: "7rem" },
      { key: "price_symbol", label: T("col_price_symbol"), width: "7rem" },
      ...(alerts ? [{ key: "alert_price", label: T("col_alert"), type: "number", width: "6rem" }] : []),
      { key: "price_updated", label: T("col_price_date"), type: "readonly", fmt: (v) => v ? Dates.dayMonthYear(v) : "–" },
      { key: "delete", label: T("col_delete"), type: "check" },
    ]} />
  );
  const confirm = <Checkbox label={T("confirm_delete_instruments")} />;
  return (
    <Panel title={T("instruments_title")} icon="table_rows">
      <stack gap="sm">
        <small tone="note">{T("holdings_start_help")}</small>
        <small tone="note">{T("holdings_paid_help")}</small>
        {grid}
        {confirm}
        <row><Button variant="primary" icon="save" onClick={() => {
          if(grid.rows.some(r => r.delete) && !confirm.checked) { app.say("warn_confirm_delete"); return; }
          instrumentChange(app, () => Holdings.save(data, category, grid.rows), T("flash_instruments_saved"));
        }}>{T("btn_save_instruments")}</Button></row>
        {alerts ? <small tone="note">{T("alert_help")}</small> : null}
        {buckets.length > 1 ? <small tone="note">{T("move_help")}</small> : null}
        <small tone="note">{T("price_symbol_help")}</small>
        {Categories.metalList(category).length ? <small tone="note">{T("metal_unit_help")}</small> : null}
      </stack>
    </Panel>
  );
}
