// scripts/Category.jsx
//
// The view of a category other than equities: under the way to the price window what was put in vs what
// it is worth (Portfolio.jsx), its one table of instruments (Holdings.jsx), the form adding one (Instruments.jsx) and, folded
// under one heading, the panels of its buckets, then the exchange rates. The bonds' tab is
// another: first, above all, for each currency what the bonds put in and are worth, then the table of the bonds, their
// periods and the form of a new bond (Bonds.jsx); the instruments with no kind of series are folded under a heading of their own,
// with a table whose bucket column can move one to the equities (an ETF of bonds is a share).

/**
 * The tab of the bonds: the history of each currency, the way to the price window, the buckets which hold something,
 * the table of the bonds, their periods, the form of a new bond, and, folded, the instruments of the category which have
 * no kind of series: their table also offers the buckets of the equities, to move one there, and their form adds to the bonds alone.
 * @param {object} app
 * @param {string} category
 * @returns {Element}
 */
function _bondsTab(app, category) {
  const { data, T } = app;
  const shares = "equities";
  const pos = Valuation.positions(data);
  return (
    <stack gap="md">
      {bondHistoryPanels(app, category)}
      {pricesButton(app, category)}
      {Buckets.of(app.data, category)
        .filter(b => pos.some(p => p.bucket === b))
        .map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />)}
      {bondsPanel(app, category)}
      {bondDetailsPanel(app)}
      {addBondPanel(app, category)}
      <Expander title={T("bond_other_title")} icon="table_rows">
        <stack gap="md">
          <small tone="note">{T("bond_other_help", { category: Texts.categoryLabel(data, shares), tab: T("tab_market") })}</small>
          {instrumentPanels(app, [category], (p) => Series.known(p).kind === null, [shares])}
        </stack>
      </Expander>
      {ratesPanel(app)}
    </stack>
  );
}

/**
 * @param {object} app
 * @param {string} category
 */
const CategoryView = (app, category) => {
  if(category === "bonds") return _bondsTab(app, category);
  const { T } = app;
  const pos = Valuation.positions(app.data);
  const held = Buckets.of(app.data, category).filter(b => pos.some(p => p.bucket === b)); // the buckets which hold something
  return (
    <stack gap="md">
      {pricesButton(app, category)}
      {portfolioPanel(app, category)}
      {holdingsPanel(app, category)}
      {addInstrumentPanel(app, [category])}
      {held.length
        ? <Expander title={T("bucket_panels_title")} icon="balance">
          <stack gap="md">{held.map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />)}</stack>
        </Expander>
        : null}
      {ratesPanel(app)}
    </stack>
  );
};
