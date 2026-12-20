// scripts/Portfolio.jsx
//
// What was put into the instruments of a category against what they are worth, over time: today's
// three numbers and both lines, a third, dashed, only where the worth is not known (an estimate). In the market's view (the equities') and in that of every other
// category but the bonds', which draws its own chart year by year (Bonds.jsx).

/**
 * Invested vs worth: the three numbers of today and both lines over time, of what `WalletHistory.portfolio`
 * gives for the category: the line of the worth jumps straight on the day of a transaction (the `before` of the day), and where
 * some days have no worth a dashed line of the estimate runs through them alone. The range of its chart is kept for each category alone.
 * @param {object} app
 * @param {string} category
 * @returns {Element}
 */
function portfolioPanel(app, category) {
  const { data, T, money } = app;
  const days = WalletHistory.portfolio(data, category);
  const last = days[days.length - 1];
  const gain = last ? last.value - last.invested : 0;
  const percent = last?.invested ? ` (${gain >= 0 ? "+" : ""}${I18N.percent(app.L, gain / last.invested * 100)})` : "";
  return (
    <Panel title={T("market_history_title")} icon="show_chart">
      {days.length >= 2
        ? <stack gap="sm">
          <div class="metrics">
            <Metric label={T("legend_invested")} value={money(last.invested)} help={T("market_history_help")} />
            <Metric label={T("legend_value")} value={money(last.value)} />
            <Metric label={T("market_gain")} value={`${gain >= 0 ? "+" : ""}${money(gain)}${percent}`} />
          </div>
          <RangeChart app={app} id={`portfolio:${category}`} series={[
            { name: T("legend_value"), cls: "c1", points: days.map(d => [d.date, d.value, d.before]) },
            { name: T("legend_invested"), cls: "cn", dash: true, steps: true, points: days.map(d => [d.date, d.invested]) },
            ...(days.some(d => d.estimate !== undefined)
              ? [{ name: T("legend_estimate"), cls: "c1", dash: true, points: days.map(d => [d.date, d.estimate ?? null]) }] : []),
          ]} />
          {missingQuotesNote(app, category, days)}
          <small tone="note">{T("market_history_help")}</small>
        </stack>
        : <Empty icon="show_chart" description={T("market_history_empty")} />}
    </Panel>
  );
}
