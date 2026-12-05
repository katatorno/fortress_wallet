// scripts/Dashboard.jsx
//
// Net worth at a glance: headline numbers, allocation vs target, what the portfolio is
// made of, net worth history (with a line for the metals, one for the bonds and a dashed
// one for what was put in) and each bought bucket vs its targets. What belongs to a part the project does not keep
// (`Parts.kept`) is not shown: the emergency fund, the home and the loan, the other cash; the line of the cash stays where the
// project keeps the cash accounts or the emergency fund, as the sum of both is what it draws.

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

const DashboardView = (app) => {
  const { data, T } = app;
  const summ = Valuation.summary(data);
  const alloc = Valuation.allocation(data, summ.categories);
  const metrics = _dashboardMetrics(app, summ);

  const allocation = (
    <Panel title={T("chart_allocation")} icon="donut_large" flex="1">
      {alloc.length
        ? <TargetBars lang={app.L} currency={app.base} currentName={T("legend_current")} targetName={T("legend_target")}
          total={summ.investments} rows={alloc.map(a => ({
            label: Texts.categoryLabel(data, a.category) + (a.buy ? "" : " 🔒"),
            value: a.share, target: a.target, cls: catCls(a.category),
          }))} />
        : <Empty icon="donut_large" />}
    </Panel>
  );

  const composition = (
    <Panel title={T("chart_composition")} icon="grid_view" flex="1">
      <Treemap lang={app.L} currency={app.base} groups={alloc.map(({ category: c }) => ({
        label: Texts.categoryLabel(data, c), cls: catCls(c),
        items: summ.positions.filter(p => p.category === c).map(p => ({ label: p.name, value: p.value_base })),
      }))} />
    </Panel>
  );

  // a day whose value could not be worked out (null) is left out of the lines
  const line = (key) => data.history.filter(h => h[key] != null).map(h => [h.date, h[key]]);
  const hist = data.history;
  const invested = WalletHistory.invested(data); // what of one's own was in the investments, day by day
  const history = (
    <Panel title={T("chart_history")} icon="show_chart">
      {hist.length >= 2
        ? <RangeChart app={app} id="worth" series={[
          { name: T("net_worth"), cls: "c1", points: line("net_worth") },
          { name: T("investments"), cls: "c2", points: line("investments") },
          ...(invested.some(d => d.invested > 0)
            ? [{ name: T("legend_invested"), cls: "cn", dash: true, steps: true, points: invested.map(d => [d.date, d.invested]) }] : []),
          ...(Parts.kept(data, "cash") || Parts.kept(data, "emergency") ? [{ name: T("cash"), cls: "c3", points: line("cash") }] : []),
          ...Object.entries(CATEGORY_LOOKS).filter(([c, look]) => look.line && hist.some(h => h[`cat_${c}`]))
            .map(([c, look]) => ({ name: Texts.categoryLabel(data, c), cls: look.line, points: line(`cat_${c}`) })),
        ]} />
        : <Empty icon="show_chart" description={T("history_empty")} />}
    </Panel>
  );

  // buckets being bought that have targets and hold something
  const buckets = Object.entries(data.buckets)
    .filter(([b, cfg]) => data.categories[cfg.category]?.buy && summ.positions.some(p =>
      p.bucket === b && Number(p.target_in_bucket || 0) > 0 && p.value_base > 0))
    .map(([b]) => <BucketPanel app={app} positions={summ.positions} bucket={b} />);

  return (
    <stack gap="md">
      {metrics}
      <row gap="md" align="stretch">{allocation}{composition}</row>
      {history}
      {buckets}
    </stack>
  );
};
