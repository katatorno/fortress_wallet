// scripts/Plan.jsx
//
// The lines of a contribution plan as a table, which the calculator and the market view
// both show.

/** The lines of a contribution plan as a table. */
function planTable(app, plan) {
  const { T, money } = app;
  const kind = { cash: "plan_kind_cash", buy: "plan_kind_buy", skip: "plan_kind_skip", unassigned: "plan_kind_unassigned" };
  const rows = plan.lines.map(ln => [
    T(kind[ln.kind]), ln.label, ln.ticker || "", money(ln.base, 2),
    ln.kind === "buy" ? I18N.number(app.L, ln.units, 4) : "",
    ln.kind === "buy" ? `${I18N.number(app.L, ln.price, 4)} ${ln.currency}` : "",
  ]);
  return rows.length
    ? <Table columns={[T("col_action"), T("col_where"), T("col_ticker"), T("col_amount_base"), T("col_quantity"), T("col_price")]} rows={rows} />
    : <Empty icon="calculate" />;
}
