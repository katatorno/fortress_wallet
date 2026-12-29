// scripts/Market.jsx
//
// Equities only: what was put in vs what it is worth over time (Portfolio.jsx), the buckets'
// shares vs the plan (edited there), each bucket with its targets, what to buy for an amount,
// and the opening stock and the instruments (Instruments.jsx), then the import of an XTB export
// (Import.jsx), between the way to the price window (PriceDialog.jsx) and the exchange rates
// (Rates.jsx), as in every category's view.

const MarketView = (app) => {
  const { data, T, money } = app;
  const pos = Valuation.positions(data);

  // ---------------------------------------------------------- shares vs targets
  const buckets = Buckets.of(data, "equities");
  const shares = [
    portfolioPanel(app, "equities"),
    <BucketShares app={app} category="equities" title={T("bucket_shares_title")}
      footer={bucketEditor(app, "equities")} />,
    ...buckets.map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />),
  ];

  // ---------------------------------------------------------- what to buy
  // the whole amount goes into purchases: no emergency fund, no prepayment pot
  const result = <stack gap="md"></stack>;
  let plan = null;
  const amount = <NumberInput value={500} min="0" step="100" onChange={() => update()} />;
  const date = <DatePicker format="%Y-%m-%d" value={Dates.today()} />;
  const record = (
    <Button variant="primary" icon="check" onClick={() => {
      if(!app.attempt(() => Plan.apply(data, plan, date.value))) return;
      app.commit(T("flash_purchases_recorded", { amount: money(Plan.spent(plan), 2) }));
    }}>{T("btn_record_purchases")}</Button>
  );

  function update() {
    plan = Plan.purchases(data, "equities", amount.value || 0);
    record.disabled = !plan.lines.some(l => l.kind === "buy");
    result.replaceChildren(
      planTable(app, plan),
      ...plan.notes.map(n => <Note level="info">{n}</Note>),
    );
  }
  update();

  const buy = (
    <Panel title={T("calc_title")} icon="calculate">
      <stack gap="sm">
        <small tone="note">{T("market_buy_help")}</small>
        {formRow(T("calc_amount"), amount)}
        {result}
        <sep />
        <small tone="note">{T("market_record_help")}</small>
        <row gap="sm" align="center">{date}{record}</row>
      </stack>
    </Panel>
  );

  return <stack gap="md">{pricesButton(app, "equities")}{buyPanel(app, ["equities"])}{shares}{buy}{openingPanel(app, "equities")}{instrumentTable(app, ["equities"])}{importPanel(app)}{ratesPanel(app)}</stack>;
};
