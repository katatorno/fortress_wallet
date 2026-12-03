// scripts/Category.jsx
//
// The view of a category other than equities: under the way to the price window what was put in vs what
// it is worth (Portfolio.jsx, not for bonds), its buckets which hold something, for bonds their table and
// the years (Bonds.jsx), for the others the opening stock, its instruments and the form adding one
// (Instruments.jsx), between the way to the price window and the exchange rates.

/**
 * @param {object} app
 * @param {string} category
 */
const CategoryView = (app, category) => {
  const pos = Valuation.positions(app.data);
  const bonds = category === "bonds";
  return (
    <stack gap="md">
      {pricesButton(app)}
      {bonds ? null : portfolioPanel(app, category)}
      {Buckets.of(app.data, category)
        .filter(b => pos.some(p => p.bucket === b))
        .map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />)}
      {bonds ? [bondsPanel(app), ...bondYearsPanels(app)] : openingPanel(app, category)}
      {instrumentPanels(app, [category])}
      {ratesPanel(app)}
    </stack>
  );
};
