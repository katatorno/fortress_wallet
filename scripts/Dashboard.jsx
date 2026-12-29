// scripts/Dashboard.jsx
//
// Net worth at a glance, in this order: the headline numbers, the net worth history (with a line for the metals, one for the bonds, one for the
// home less its loan and a dashed one for what was put in), a row of the allocation against its target and of what the portfolio is made of
// (with a legend of the colours of its categories) and, last, the panel "I have money to put in" (what an amount would do, the plan of the
// calculator, with the way to it). The buckets' panels are in the tabs of their categories, not here. What belongs to a part the project does
// not keep (`Parts.kept`) is not shown: the emergency fund, the home and the loan (with its line in the history), the other cash; the line of
// the cash stays where the project keeps the cash accounts or the emergency fund, as the sum of both is what it draws.

/** The headline numbers: net worth, the investments, and what the parts the project keeps add (the emergency fund, the home and the loan, the other cash). */
function _dashboardMetrics(app, summ) {
  const { data, T, money } = app;
  const house = summ.house, owned = house.status === "owned";
  const home = !Parts.kept(data, "loan") ? []
    : owned ? [<Metric label={T("home_equity")} value={money(house.equity)} />, <Metric label={T("mortgage_balance")} value={money(house.mortgage)} />]
      : [<Metric label={T("house_deposit")} value={money(house.equity)} />];
  const other = Parts.kept(data, "cash") && !owned
    ? [<Metric label={T("other_cash")} value={money(summ.cash_total - (summ.cash.emergency || 0))} />] : [];
  const fund = Valuation.emergencyFund(data);
  const emergency = !Parts.kept(data, "emergency") ? []
    : [<Metric label={Texts.roleLabel(data, "emergency")} value={money(fund.have)} help={T("target_value", { value: money(fund.target) })} />];
  return (
    <div class="metrics">
      <Metric label={T("net_worth")} value={money(summ.net_worth)} />
      <Metric label={T("investments")} value={money(summ.investments)} />
      {emergency}{home}{other}
    </div>
  );
}

/**
 * "I have money to put in": an amount (500 to begin with), the box "emergency fund first" where the project keeps one, the plan
 * `Plan.contribution` makes of it with the share of the prepayment pot of the settings, its table and notes, the day and the button which
 * record it, and the button to the calculator (the tab which has the slider of that share and the chart of before and after).
 */
function _investPanel(app) {
  const { data, T } = app;
  const result = <stack gap="md"></stack>;
  let plan = null;
  const amount = <NumberInput value={500} min="0" step="100" onChange={() => update()} />;
  const fill = planFillBox(app, () => update());
  function update() {
    plan = Plan.contribution(data, amount.value || 0, fill ? fill.checked : false, Number(data.settings.prepay_share_pct));
    result.replaceChildren(...planResult(app, plan));
  }
  update();
  return (
    <Panel title={T("dash_invest_title")} icon="savings">
      <stack gap="sm">
        {formRow(T("calc_amount"), amount)}
        {fill ? formRow("", fill) : null}
        {result}
        <small tone="note">{T("calc_apply_help")}</small>
        {planRecordRow(app, () => plan, <Button icon="calculate" onClick={() => app.openView("calculator")}>{T("dash_invest_more")}</Button>)}
      </stack>
    </Panel>
  );
}

const DashboardView = (app) => {
  const { data, T } = app;
  const summ = Valuation.summary(data);
  const alloc = Valuation.planRows(data, summ.categories).filter(r => r.kind === "category"); // the categories of the plan: its accounts have no view yet
  const metrics = _dashboardMetrics(app, summ);

  const allocation = (
    <Panel title={T("chart_allocation")} icon="donut_large" flex="1">
      {alloc.length
        ? <TargetBars lang={app.L} currency={app.base} currentName={T("legend_current")} targetName={T("legend_target")}
          total={summ.investments} rows={alloc.map(a => ({
            label: Texts.categoryLabel(data, a.id) + (a.buy ? "" : " 🔒"),
            value: a.share, target: a.target, cls: catCls(a.id),
          }))} />
        : <Empty icon="donut_large" />}
    </Panel>
  );

  const composition = (
    <Panel title={T("chart_composition")} icon="grid_view" flex="1">
      <Treemap lang={app.L} currency={app.base} groups={Object.keys(data.categories).map(c => ({
        label: Texts.categoryLabel(data, c), cls: catCls(c),
        items: summ.positions.filter(p => p.category === c).map(p => ({ label: p.name, value: p.value_base })),
      }))} />
    </Panel>
  );

  // a day whose value could not be worked out (null) is left out of the lines
  const line = (key) => data.history.filter(h => h[key] != null).map(h => [h.date, h[key]]);
  const hist = data.history;
  const contributed = WalletHistory.contributed(data); // the money put into the wallet from outside, day by day
  const home = hist.map(h => [h.date, h.house_equity]).filter(([, v]) => v != null); // the home less its loan, as each day of the history kept it (the deposit before the deed)
  const history = (
    <Panel title={T("chart_history")} icon="show_chart">
      {hist.length >= 2
        ? <RangeChart app={app} id="worth" series={[
          { name: T("net_worth"), cls: "c1", points: line("net_worth") },
          { name: T("investments"), cls: "c2", points: line("investments") },
          ...(contributed.some(d => d.contributed !== 0)
            ? [{ name: T("legend_contributed"), cls: "cn", dash: true, steps: true, points: contributed.map(d => [d.date, d.contributed]) }] : []),
          ...(Parts.kept(data, "cash") || Parts.kept(data, "emergency") ? [{ name: T("cash"), cls: "c3", points: line("cash") }] : []),
          ...(Parts.kept(data, "loan") && hist.some(h => h.house_equity)
            ? [{ name: T("legend_home"), cls: "c6", points: home }] : []),
          ...Object.entries(CATEGORY_LOOKS).filter(([c, look]) => look.line && hist.some(h => h[`cat_${c}`]))
            .map(([c, look]) => ({ name: Texts.categoryLabel(data, c), cls: look.line, points: line(`cat_${c}`) })),
        ]} />
        : <Empty icon="show_chart" description={T("history_empty")} />}
      {hist.length >= 2 && contributed.some(d => d.contributed !== 0) ? <small tone="note">{T("contributed_help")}</small> : null}
    </Panel>
  );

  return (
    <stack gap="md">
      {metrics}
      {history}
      <row gap="md" align="stretch">{allocation}{composition}</row>
      {_investPanel(app)}
    </stack>
  );
};
