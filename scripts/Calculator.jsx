// scripts/Calculator.jsx
//
// "I have X to invest – what should I do with it?": emergency fund first, then the
// prepayment pot, then purchases by target, without selling anything.

const CalculatorView = (app) => {
  const { data, T } = app;
  const s = data.settings;
  const result = <stack gap="md"></stack>;
  let plan = null;

  const amount = <NumberInput value={1000} min="0" step="100" onChange={() => update()} />;
  const fill = planFillBox(app, () => update());
  const share = <Slider value={Number(s.prepay_share_pct)} suffix="%" onChange={() => update()} />;

  function update() {
    plan = Plan.contribution(data, amount.value || 0, fill ? fill.checked : false, share.value);
    const alloc = Valuation.planRows(data).filter(r => r.kind === "category"); // the categories of the plan: its accounts have no view yet
    const cats = alloc.map(a => a.id);
    result.replaceChildren(
      ...planResult(app, plan),
      <Panel title={T("chart_before_after")} icon="bar_chart">
        {cats.length
          ? <GroupedBars lang={app.L} currency={app.base} cats={cats.map(c => Texts.categoryLabel(data, c))} targetName={T("legend_target")}
            targets={alloc.map(a => a.target)}
            series={[
              { name: T("legend_before"), cls: "c1", values: cats.map(c => plan.before_pct[c] || 0) },
              { name: T("legend_after"), cls: "c2", values: cats.map(c => plan.after_pct[c] || 0) },
            ]} />
          : <Empty icon="bar_chart" />}
      </Panel>,
    );
  }
  update();

  return (
    <stack gap="md">
      <Panel title={T("calc_title")} icon="calculate">
        <stack gap="sm">
          {formRow(T("calc_amount"), amount)}
          {fill ? formRow("", fill) : null}
          {formRow(T("calc_prepay_share"), share)}
          {formNote(<small tone="note">{T("calc_prepay_share_help")}</small>)}
        </stack>
      </Panel>
      {result}
      <Panel icon="task_alt" title={T("calc_record_title")}>
        <stack gap="sm">
          <small tone="note">{T("calc_apply_help")}</small>
          {planRecordRow(app, () => plan)}
        </stack>
      </Panel>
    </stack>
  );
};
