// scripts/Quotes.jsx
//
// The column "Quotes" of the tables of instruments, which stands in place of the ticker and the symbol of the quotes: what the
// instrument's prices are asked for, in a few words ("PKN · Warsaw", or that there are none), and by a click on it the window in which it
// is changed: the same search as the form of a purchase (Search.jsx), a button for no quotes at all and, folded, the symbol typed. A
// choice changes the row of the table only; it is saved by the table's own save, like the rest of the row. A quote in another currency
// than the instrument's is shown but not to be chosen, and says why. The ticker of the broker's records is not changed by a choice, unless
// the row has none. What a change does to the prices stored is `Instruments.save`'s, and the window says so before a choice.

/**
 * The quotes an instrument's row has now, as the table says it: those of its series (`PriceHistory.series`: of a metal of the list its
 * own, whatever the symbol of the row), else none.
 * @param {object} app
 * @param {object} row  a row of a table of instruments
 * @param {?string} category  of the table, for a row which does not say
 * @returns {string}
 */
function _rowQuote(app, row, category) {
  const series = _rowSeries(row, category);
  return quoteLabel(app, series ? series.symbol : "");
}

/** The series the prices of a row are asked from now (`PriceHistory.series`), or null. */
const _rowSeries = (row, category) => PriceHistory.series({ category: row.category ?? category, ticker: row.ticker, price_symbol: row.price_symbol });

/** The note which says before a choice that another paper's quotes put the stored prices of the instrument away, where it has some. */
function _quoteClears(app, row) {
  const { data, T } = app;
  const kept = Object.hasOwn(data.prices, row.id) && Object.keys(data.prices[row.id]).length > 0;
  return kept ? <Note level="warn">{T("quotes_clears", { name: row.name })}</Note> : null;
}

/** The symbol typed by hand, folded: for a quote the search does not find. */
function _quoteTyped(app, row, choose) {
  const { T } = app;
  // a text which is no symbol is refused here as the save of the table refuses it (`Instruments.checkSymbol`), and the window stays open
  const use = <Button icon="check" onClick={() => {
    let symbol;
    if(app.attempt(() => { symbol = Instruments.checkSymbol(field.value, row.name); })) choose(symbol, null);
  }}>{T("btn_use")}</Button>;
  const field = <Input placeholder={T("quotes_symbol_field")} value={row.price_symbol || ""} onEnter={() => use.click()} />;
  field.input.setAttribute("aria-label", T("quotes_symbol_field"));
  return (
    <Expander title={T("quotes_symbol_title")} icon="edit">
      <stack gap="sm">
        <small tone="note">{T("quotes_symbol_help")}</small>
        <row gap="sm" align="center">{field}{use}</row>
      </stack>
    </Expander>
  );
}

/**
 * The window of the quotes of one row: what it is now, the note on the stored prices, the search, the button for none and the symbol
 * typed. A choice goes to `change` (the changes of the row) and closes the window.
 * @param {object} app
 * @param {object} row  the draft of the table's row
 * @param {string} category
 * @param {(changes:object) => void} change
 */
function _openQuoteWindow(app, row, category, change) {
  const { data, T } = app;
  const choose = (symbol, found) => {
    change({ price_symbol: String(symbol ?? "").trim().toUpperCase(), ...(found && !row.ticker ? { ticker: found.ticker } : {}) });
    modal.close();
  };
  const alive = () => modal.opened && Store.get() === data;
  const refuse = (found) => found.currency === row.currency ? null : T("quotes_other_currency", { currency: found.currency, own: row.currency });
  const modal = (
    <Modal title={T("quotes_title", { name: row.name })} size="lg" once noClickAway class="quote-window"
      footer={<Button onClick={() => modal.close()}>{T("btn_close")}</Button>}>
      <stack gap="md">
        <strong>{T("quotes_now", { quote: _rowQuote(app, row, category) })}</strong>
        {_quoteClears(app, row)}
        {paperSearch(app, { category, onPick: (found) => choose(found.symbol, found), stamp: () => alive, why: refuse, byHand: false })}
        <row><Button icon="block" onClick={() => choose("", null)}>{T("btn_no_quotes")}</Button></row>
        {_quoteTyped(app, row, choose)}
      </stack>
    </Modal>
  );
  modal.open();
}

/**
 * The column of the quotes of an `EditGrid`: a button with what the row's quotes are, which opens the window to change them. `category` is
 * that of the table, for rows which do not say theirs.
 * @param {object} app
 * @param {string} [category]
 * @returns {object}
 */
function quoteColumn(app, category = null) {
  const { T } = app;
  return {
    key: "price_symbol", label: T("col_quote"), type: "custom", help: T("col_quote_help"),
    render: (row, change) => _rowSeries(row, category)?.metal
      ? <span title={T("quotes_metal_title")}>{_rowQuote(app, row, category)}</span>
      : <button type="button" class="quote-cell" title={T("quotes_change_title")}
        onClick={() => _openQuoteWindow(app, row, row.category ?? category, change)}>{_rowQuote(app, row, category)}</button>,
  };
}
