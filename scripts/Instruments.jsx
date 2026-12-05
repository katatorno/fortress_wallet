// scripts/Instruments.jsx
//
// The instrument table and the add form, used by the market view for equities and by
// the view of every other category (Category.jsx; in the bonds' tab the table lists the instruments with no kind of
// series alone, and its bucket column offers the buckets of the equities too, as the way to move a fund there), both by the steps of a new project too (the form open there), and the table of the opening stock: the
// day and the price of the purchase of what each held to begin with. Prices and price symbols are
// edited here, and an instrument is moved to another bucket here (one of another category moves it there, and the message says so); quantities change
// through transactions. Targets are set in the bucket itself and recalculated to 100%
// when its instruments change. An instrument's category is its bucket's: choosing the
// bucket chooses the category. The form says less than the table: its ticker comes with an example and a line which says
// at once what the prices will be asked for (`PriceHistory.symbolFor`), the symbol is no field of it, the unit is a field
// only where the category has one (`Categories.hasUnit`) and the metals begin with the list the app knows
// (`Categories.metalList`): a metal of it is held in one of the units the list gives it (a choice, the ounce first), and in
// grams the price typed is the price of a gram. Every change of an instrument is `Instruments`'.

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
function _bucketOptions(app, categories, more = []) {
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
      { key: "bucket", label: T("col_bucket"), type: "select", options: _bucketOptions(app, categories, moveTo) },
      { key: "ticker", label: T("col_ticker"), width: "7rem" },
      { key: "price_symbol", label: T("col_price_symbol"), width: "7rem" },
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

/** A line of what the form means, in the controls' column. */
const _formLine = (text) => formNote(<small tone="note">{text}</small>);

/**
 * Says at once what the ticker typed comes to: the symbol the prices will be asked for under, or that none is downloaded
 * (`PriceHistory.symbolFor`); nothing while no ticker is typed.
 * @param {object} app
 * @param {Element} ticker  the field
 * @param {Element} line  the line which says it
 */
function _showSymbol(app, ticker, line) {
  const typed = String(ticker.value ?? "").trim();
  const symbol = PriceHistory.symbolFor(typed);
  line.textContent = !typed ? "" : symbol ? app.T("add_symbol_live", { symbol }) : app.T("add_symbol_none");
}

/** The metal chosen in the list of the form, null for the one which is typed. */
const _metalChosen = (f, metals) => metals.find(m => m.ticker === f.metal.value) ?? null;

/** How many of the unit chosen for the metal go into the troy ounce its price is of, as its list says (1 for the ounce itself). */
const _perOunce = (f, m) => m.units.find(u => u.unit === f.units.value)?.in_ounce ?? 1;

/**
 * Puts the choice made in the list of the metals into the fields: a metal of the list gives the name (in the wallet's language,
 * to be changed), the ticker, the units it can be held in (its own unit chosen) and, where the wallet has its currency, the
 * currency; the ticker and the currency are shown but not chosen; "other" empties the fields to be typed (the currency is the first
 * the wallet has, the unit the ounce).
 * @param {object} app
 * @param {object} f  the fields of the form
 * @param {object[]} metals  `Categories.metalList`
 */
function _settleMetal(app, f, metals) {
  const m = _metalChosen(f, metals);
  const usable = !!m && Rates.currencies(app.data).includes(m.currency);
  f.ticker.disabled = !!m;
  f.currency.disabled = usable;
  if(!m) { f.name.value = ""; f.ticker.value = ""; f.unit.value = metals[0].unit; f.currency.value = Rates.currencies(app.data)[0]; return; }
  f.name.value = Texts.tr(app.data, m.name);
  f.ticker.value = m.ticker;
  f.units.replaceChildren(...options(m.units.map(u => [u.unit, Texts.tr(app.data, u.name)])));
  f.units.value = m.unit;
  if(usable) f.currency.value = m.currency;
}

/**
 * The rows of the form for the choice made: the list of the metals with what it says where there is one, the name, the ticker with
 * its example and the line of the symbol where the ticker is typed to be priced, the bucket and the currency, a line where the
 * currency is the wallet's to choose though the service gives dollars, the quantity (with the unit where the category has one: the
 * choice of the units of a metal of the list, typed for any other), a line where the unit chosen is not the ounce the service's price is of,
 * and the price.
 * @returns {Element[]}
 */
function _instrumentRows(app, f, metals, live) {
  const { data, T } = app;
  const m = f.metal ? _metalChosen(f, metals) : null;
  const dollarless = !!m && !Rates.currencies(data).includes(m.currency);
  return [
    f.metal ? formRow(T("field_metal"), f.metal) : null,
    f.metal && !m ? _formLine(T("add_metal_other_note")) : null,
    formRow(T("col_name"), f.name),
    formRow(T("field_ticker_descr"), f.ticker),
    f.metal ? null : formNote(<small tone="note">{T("field_ticker_example")}</small>, live),
    formRow(T("col_bucket"), f.bucket, f.currency),
    dollarless ? _formLine(T("add_metal_usd_note")) : null,
    formRow(T("field_opening_quantity"), f.qty, m ? f.units : f.unit),
    m && _perOunce(f, m) !== 1 ? _formLine(T("add_metal_gram_note")) : null,
    formRow(T("field_unit_price"), f.price),
  ].filter(Boolean);
}

/**
 * The form which adds an instrument to the buckets of `categories` (`Instruments.add`): a collapsed section, open where
 * `open` says so (the steps of a new project show it open). The tabs and the steps use this one. The ticker has an example
 * and a line which says at once what the prices will be asked for; there is no field of the symbol (it follows the ticker, as
 * `Instruments.add` has it); the unit is a field only where the category has one; and the metals begin with the list of those
 * the app knows (the name, the ticker, the currency and the unit follow the choice) or "other", all typed, whose symbol is none.
 * @param {object} app
 * @param {string[]} categories
 * @param {boolean} [open]
 * @returns {Element}
 */
function addInstrumentPanel(app, categories, open = false) {
  const { data, T } = app;
  const metals = categories.length === 1 ? Categories.metalList(categories[0]) : [];
  const live = <small tone="note"></small>;
  const f = {
    metal: metals.length ? <Select value={metals[0].ticker} onChange={() => draw()}>
      {options([...metals.map(m => [m.ticker, Texts.tr(data, m.name)]), ["", T("metal_other")]])}</Select> : null,
    name: <Input />, ticker: <Input onChange={() => _showSymbol(app, f.ticker, live)} />,
    bucket: <Select>{options(_bucketOptions(app, categories))}</Select>,
    currency: <Select>{options(Rates.currencies(data).map(c => [c, c]))}</Select>,
    qty: <NumberInput value={0} min="0" step="any" />,
    price: <NumberInput value={0} min="0" step="any" />,
    unit: categories.some(c => Categories.hasUnit(c)) ? <Input value={metals[0]?.unit ?? "pcs"} /> : null,
    units: metals.length ? <Select onChange={() => redraw()}></Select> : null,
  };
  const metalNow = () => f.metal ? _metalChosen(f, metals) : null;
  const add = (
    <row><Button variant="primary" icon="add" onClick={() => instrumentChange(app, () => ({ buckets: Instruments.add(data, {
      name: f.name.value, ticker: f.ticker.value, bucket: f.bucket.value, currency: f.currency.value,
      opening_quantity: f.qty.value, price: f.price.value, ...(f.unit ? { unit: (metalNow() ? f.units : f.unit).value } : {}), ...(f.metal ? { price_symbol: "" } : {}),
    }) }), T("flash_instrument_added", { name: f.name.value.trim() }))}>{T("btn_add")}</Button></row>
  );
  const body = <stack gap="sm"></stack>;
  // the rows again, with the fields as they are: the line of the gram goes with the unit chosen
  function redraw() { body.replaceChildren(..._instrumentRows(app, f, metals, live), add); }
  function draw() {
    if(f.metal) _settleMetal(app, f, metals);
    redraw();
  }
  draw();
  return <Expander title={T("add_instrument_title")} icon="add_circle" open={open}>{body}</Expander>;
}

/**
 * @param {object} app
 * @param {string[]} categories  whose instruments are listed and can be added
 * @param {(position:object) => boolean} [only]  which of them the table lists, all by default
 * @param {string[]} [moveTo]  the categories whose buckets the table offers as the move of an instrument, the form not
 * @returns {Element[]} the table panel and the add form
 */
function instrumentPanels(app, categories, only, moveTo) {
  return [instrumentTable(app, categories, only, moveTo), addInstrumentPanel(app, categories)];
}
