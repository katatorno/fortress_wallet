// scripts/Plan.jsx
//
// The lines of a contribution plan as a table, which the calculator, the market view and the dashboard's panel
// show, and what the calculator and that panel share: the result of a plan, the box "emergency fund first" and the date with the
// button which records the plan.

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

/** The table of a plan and the notes it gives (what cannot be bought, what is left over): what the calculator and the dashboard's panel show of a plan. */
function planResult(app, plan) {
  return [planTable(app, plan), ...plan.notes.map(n => <Note level="info">{n}</Note>)];
}

/**
 * The box "emergency fund first", ticked, where the project keeps an emergency fund (`Parts.kept`); none where it does not.
 * @param {object} app
 * @param {() => void} onChange
 * @returns {?Element}
 */
function planFillBox(app, onChange) {
  return Parts.kept(app.data, "emergency") ? <Checkbox checked label={app.T("calc_fill_emergency")} onChange={onChange} /> : null;
}

/**
 * The day and the button which record a contribution plan: `Plan.apply` through `app.attempt` (a refusal is shown and nothing is
 * recorded), then the message `flash_plan_applied`. A plan with no lines is not recorded.
 * @param {object} app
 * @param {() => ?object} plan  the plan as it is when the button is pressed
 * @param {...Element} more  what stands beside the button
 * @returns {Element}
 */
function planRecordRow(app, plan, ...more) {
  const { data, T, money } = app;
  const date = <DatePicker format="%Y-%m-%d" value={Dates.today()} />;
  return (
    <row gap="sm" align="center">
      {date}
      <Button variant="primary" icon="check" onClick={() => {
        const made = plan();
        if(!made?.lines.length) return;
        if(!app.attempt(() => Plan.apply(data, made, date.value))) return;
        app.commit(T("flash_plan_applied", { amount: money(made.amount) }));
      }}>{T("btn_apply_plan")}</Button>
      {more}
    </row>
  );
}
