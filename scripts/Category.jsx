// scripts/Category.jsx
//
// The view of a category other than equities: its buckets which hold something, for bonds
// their table and the years (Bonds.jsx), its instruments and the form adding one
// (Instruments.jsx), between the way to the price window and the exchange rates.

/**
 * @param {object} app
 * @param {string} category
 */
const CategoryView = (app, category) => {
  const pos = Valuation.positions(app.data);
  return (
    <stack gap="md">
      {pricesButton(app)}
      {Buckets.of(app.data, category)
        .filter(b => pos.some(p => p.bucket === b))
        .map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />)}
      {category === "bonds" ? [bondsPanel(app), ...bondYearsPanels(app)] : null}
      {instrumentPanels(app, [category])}
      {ratesPanel(app)}
    </stack>
  );
};
