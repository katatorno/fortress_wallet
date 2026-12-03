// scripts/Bonds.jsx
//
// The panels of the bonds' tab: the table of the bonds in the currency each is held in (units,
// price paid, the days of purchase and maturity and the price to type; cost, value and gain
// to read) with its sums by currency, and for each currency the table of what the bonds
// earned, year by year. What they show and save is `Bonds`'.

/** An amount in a currency, or a dash where it is not known. */
const _bondAmount = (data, x, currency) => x == null ? "–" : Texts.amount(data, x, currency, 2);

/** A gain as a signed amount with its share of the cost beside it, a dash where it is not known. */
function _bondGain(app, gain, cost, currency) {
  if(gain == null) return "–";
  const sign = gain > 0 ? "+" : "";
  const share = cost > 0 ? ` (${sign}${I18N.percent(app.L, gain / cost * 100)})` : "";
  return sign + Texts.amount(app.data, gain, currency, 2) + share;
}

/**
 * The table of bonds, what is written in the file for them or what the name of their series
 * tells, and under it the sums of each currency and altogether in EUR. Saving it is
 * `Bonds.save`; the units of a bond with transactions are only read.
 * @param {object} app
 * @returns {Element}
 */
function bondsPanel(app) {
  const { data, T } = app;
  const list = Bonds.rows(data);
  if(!list.length) {
    return <Panel title={T("bonds_title")} icon="request_quote"><Empty icon="request_quote" description={T("bucket_empty")} /></Panel>;
  }
  const amount = (v, row) => _bondAmount(data, v, row.currency);
  const grid = (
    <EditGrid rows={list} columns={[
      { key: "name", label: T("col_name"), type: "readonly" },
      { key: "currency", label: T("col_currency"), type: "readonly" },
      { key: "units", label: T("col_quantity"), type: (row) => row.fixed ? "readonly" : "number", min: 0, width: "6rem",
        align: "right", fmt: (v) => I18N.number(app.L, v, 4) },
      { key: "paid", label: T("col_paid"), type: "number", min: 0, step: "0.0001", width: "6rem" },
      { key: "bought", label: T("col_bought"), type: "date" },
      { key: "maturity", label: T("col_maturity"), type: "date" },
      { key: "price", label: T("col_price"), type: "number", min: 0, step: "0.0001", width: "6rem" },
      { key: "cost", label: T("col_cost"), type: "readonly", align: "right", fmt: amount },
      { key: "value", label: T("col_value"), type: "readonly", align: "right", fmt: amount },
      { key: "gain", label: T("col_gain"), type: "readonly", align: "right", fmt: (v, row) => _bondGain(app, v, row.cost, row.currency) },
      { key: "value_eur", label: T("col_value_eur"), type: "readonly", align: "right", fmt: (v) => app.money(v, 2) },
    ]} />
  );
  const named = list.filter(r => r.named.length).length;

  const sums = Bonds.totals(data);
  // a currency whose bonds all lack a price paid has no cost, so no gain either
  const none = (s) => s.unknown === list.filter(r => r.currency === s.currency).length;
  const totals = (
    <Table columns={[T("col_currency"), T("col_cost"), T("col_value"), T("col_gain"), T("col_value_eur")]} rows={[
      ...sums.map(s => [s.currency, none(s) ? "–" : _bondAmount(data, s.cost, s.currency), _bondAmount(data, s.value, s.currency),
        none(s) ? "–" : _bondGain(app, s.gain, s.cost, s.currency), app.money(s.value_eur, 2)]),
      [T("bonds_total_eur"), "", "", "", app.money(sums.reduce((a, s) => a + s.value_eur, 0), 2)],
    ]} />
  );

  return (
    <Panel title={T("bonds_title")} icon="request_quote">
      <stack gap="sm">
        <small tone="note">{T("bonds_help")}</small>
        {named ? <Note level="info">{T("bonds_named", { count: named })}</Note> : null}
        {grid}
        <row><Button variant="primary" icon="save" onClick={() => {
          if(app.attempt(() => Bonds.save(data, grid.rows))) app.commit(T("flash_bonds_saved"));
        }}>{T("btn_save_bonds")}</Button></row>
        {totals}
        {sums.filter(s => s.unknown).map(s => <small tone="note">{T("bonds_unknown", { currency: s.currency, count: s.unknown })}</small>)}
      </stack>
    </Panel>
  );
}

/**
 * What the bonds of a currency cost and were worth at the end of each year and today, in that currency: two
 * lines, a year with no entry left out of the line of the worth. Null with fewer than two points.
 * @param {object} app
 * @param {{currency:string, points:Array<{date:string, invested:number, value:?number}>}} y  a year table of `Bonds.years`
 * @returns {Element|null}
 */
function _bondChart(app, y) {
  const { T } = app;
  if(y.points.length < 2) return null;
  return (
    <stack gap="sm">
      <strong>{T("bond_chart_title", { currency: y.currency })}</strong>
      <LineChart lang={app.L} markers money={(v) => _bondAmount(app.data, v, y.currency)} series={[
        { name: T("legend_value"), cls: "c1", points: y.points.filter(p => p.value !== null).map(p => [p.date, p.value]) },
        { name: T("legend_invested"), cls: "cn", dash: true, points: y.points.map(p => [p.date, p.invested]) },
      ]} />
    </stack>
  );
}

/**
 * For each currency in which bonds are held or years are entered, the table of what they
 * earned in each year, asking for the years which are over without an entry, with the sums
 * under it and the chart of what they cost and were worth. Saving the table is
 * `Bonds.saveYears`, of the years changed.
 * @param {object} app
 * @returns {Element[]}
 */
function bondYearsPanels(app) {
  const { data, T } = app;
  return Bonds.years(data).map(y => {
    const amount = (v) => _bondAmount(data, v, y.currency);
    const grid = (
      <EditGrid rows={y.rows} columns={[
        { key: "year", label: T("col_year"), type: "readonly" },
        { key: "earned", label: T("col_earned"), type: "number", step: "0.01", width: "10rem" },
      ]} />
    );
    // only what was changed is sent: an entry of a year the app does not take is left as it is
    const changed = () => grid.rows.filter((r, i) => r.earned !== y.rows[i].earned);
    return (
      <Panel title={T("bond_years_title", { currency: y.currency })} icon="calendar_month">
        <stack gap="sm">
          <small tone="note">{T("bond_years_help", { currency: y.currency })}</small>
          {y.missing.length ? <Note level="warn">{T("bond_years_missing", { years: y.missing.join(", ") })}</Note> : null}
          {grid}
          <row><Button variant="primary" icon="save" onClick={() => {
            if(app.attempt(() => Bonds.saveYears(data, y.currency, changed()))) {
              app.commit(T("flash_bond_years_saved", { currency: y.currency }));
            }
          }}>{T("btn_save_years")}</Button></row>
          <small tone="note">{T("bond_years_sums", { entered: amount(y.entered), gain: amount(y.gain) })}</small>
          {Base.round2(y.unentered) > 0 ? <small tone="note">{T("bond_years_unentered", { amount: amount(y.unentered) })}</small> : null}
          {y.unknown ? <small tone="note">{T("bonds_unknown", { currency: y.currency, count: y.unknown })}</small> : null}
          {_bondChart(app, y)}
        </stack>
      </Panel>
    );
  });
}
