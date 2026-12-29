// scripts/Portfolio.jsx
//
// What was put into the instruments of a category against what they are worth, over time, for the instruments chosen with a button
// each: today's three numbers, the sum and its purchase cost, and a line for the worth of each instrument; or, at a click, the change
// of each one's price in per cent. A dashed line of the sum runs only where the worth is not known (an estimate). In the market's view
// (the equities') and in that of every other category but the bonds', which draws its own chart year by year (Bonds.jsx).

// what the chart of each category shows, "worth" or "change", for as long as the page is open
const _chartKinds = {};

/**
 * The instruments of a category as the chart draws them: each with the colour and the dash which are its own, whatever is chosen
 * (ten colours, then the same ten dashed, in the order the wallet keeps them), and whether it is held today, as the last day has it.
 */
function _papers(data, category, days) {
  const held = days[days.length - 1].each;
  return data.assets.filter(a => a.category === category)
    .map((a, k) => ({ id: a.id, name: a.name, cls: `i${k % 10 + 1}`, dash: k >= 10, held: Object.hasOwn(held, a.id) }));
}

/** The buttons of the chart: in the chart of the worth the sum and its purchase cost, then the instruments held, and last, dimmed, those not held today. */
function _paperButtons(app, papers, kind) {
  const { T } = app;
  return [
    ...(kind === "worth" ? [{ key: "=total", name: T("legend_sum"), cls: "ct", shape: "line" }, { key: "=cost", name: T("legend_cost"), cls: "cn", shape: "dash" }] : []),
    ...[...papers.filter(p => p.held), ...papers.filter(p => !p.held)]
      .map(p => ({ key: p.id, name: p.name, cls: p.cls, shape: p.dash ? "dash" : "line", dim: !p.held, title: p.held ? undefined : T("paper_not_held") })),
  ];
}

/**
 * The points of the line of one instrument: its worth on the days it is held, none on the others (no zero is drawn there). On the day it
 * is sold out the line goes straight down to 0 and ends.
 */
const _paperPoints = (days, id) => days.flatMap((d, i) => {
  const e = d.each[id];
  if(!e) return [[d.date, null]];
  const point = [d.date, e.value, e.before];
  return e.value === 0 && !days[i + 1]?.each[id] ? [point, [d.date, null]] : [point];
});

/** The lines of the chart of the worth: the sum of those chosen (dashed where it is only an estimate), what their purchase cost, and the worth of each. */
function _worthLines(app, days, papers) {
  const { T } = app;
  return [
    { name: T("legend_sum"), cls: "ct", key: "=total", points: days.map(d => [d.date, d.value, d.before]) },
    { name: T("legend_cost"), cls: "cn", key: "=cost", dash: true, steps: true, points: days.map(d => [d.date, d.invested]) },
    ...(days.some(d => d.estimate !== undefined)
      ? [{ name: T("legend_estimate"), cls: "ct", key: "=total", dash: true, note: true, points: days.map(d => [d.date, d.estimate ?? null]) }] : []),
    ...papers.filter(p => days.some(d => d.each[p.id])).map(p => ({ key: p.id, name: p.name, cls: p.cls, dash: p.dash, points: _paperPoints(days, p.id) })),
  ];
}

/** The three numbers of the last day of what is chosen (dashes where nothing of it has a day), and of how many instruments they are. */
function _chosenNumbers(app, days, count, total) {
  const { T, money } = app;
  const last = days[days.length - 1];
  const gain = last ? last.value - last.invested : 0;
  const percent = last?.invested ? ` (${gain >= 0 ? "+" : ""}${I18N.percent(app.L, gain / last.invested * 100)})` : "";
  return (
    <stack gap="xs">
      <div class="metrics">
        <Metric label={T("legend_cost")} value={last ? money(last.invested) : "–"} help={T("market_history_help")} />
        <Metric label={T("legend_value")} value={last ? money(last.value) : "–"} />
        <Metric label={T("market_gain")} value={last ? `${gain >= 0 ? "+" : ""}${money(gain)}${percent}` : "–"} />
      </div>
      <small tone="note">{T("paper_chosen", { count, total })}</small>
    </stack>
  );
}

/** Under the chart of the price change: those chosen with no price stored in the range, and, for what is counted in pieces (shares), that a split shows as a drop. */
function _changeNotes(app, category, lines, missing) {
  return (
    <stack gap="xs">
      {lines && missing ? <small tone="note">{app.T("paper_no_price", { names: missing })}</small> : null}
      {Categories.hasUnit(category) ? null : <small tone="note">{app.T("paper_split_note")}</small>}
    </stack>
  );
}

/**
 * The chart of the instruments chosen, in one of its two kinds. It is built anew when the kind changes; its range and its choice are kept for
 * the category, `slots` are where the numbers above it and the notes under it are written as the choice changes, and `kept` holds what was
 * counted for a choice, so that neither kind counts it twice.
 */
function _choiceChart(app, category, kind, papers, slots, kept) {
  const { data, T } = app;
  const chosen = (hidden) => papers.filter(p => !hidden.has(p.id));
  const once = (key, make) => kept.has(key) ? kept.get(key) : kept.set(key, make()).get(key);
  const daysOf = (hidden) => {
    const ids = chosen(hidden).map(p => p.id);
    return once(`days ${ids.join()}`, () => ids.length ? WalletHistory.portfolio(data, category, Dates.today(), ids) : []);
  };
  const changesOf = (hidden, from) => once(`change ${from} ${chosen(hidden).map(p => p.id).join()}`, () => WalletHistory.priceChanges(data, chosen(hidden).map(p => p.id), from));
  const named = (ids) => ids.map(id => papers.find(p => p.id === id).name).join(", ");
  const none = (hidden, from) => {
    const sentence = !chosen(hidden).length ? T("paper_none_chosen")
      : kind === "worth" ? T("paper_no_history") : T("paper_no_price", { names: named(changesOf(hidden, from).missing) });
    return <Empty icon="show_chart" description={sentence} />;
  };
  const lines = (hidden, from) => {
    if(kind === "change") return changesOf(hidden, from).lines.map(l => ({ ...papers.find(p => p.id === l.id), key: l.id, points: l.points }));
    const days = daysOf(hidden);
    return days.length ? _worthLines(app, days, chosen(hidden)).filter(s => !hidden.has(s.key)) : [];
  };
  const written = (hidden, from) => {
    const days = daysOf(hidden);
    slots.numbers.replaceChildren(_chosenNumbers(app, days, chosen(hidden).length, papers.length));
    if(kind === "worth") slots.notes.replaceChildren(<stack gap="xs">
      {missingQuotesNote(app, category, days)}
      <small tone="note">{T("market_history_help")}</small>
    </stack>);
    else slots.notes.replaceChildren(_changeNotes(app, category, changesOf(hidden, from).lines.length, named(changesOf(hidden, from).missing)));
  };
  return <RangeChart app={app} id={`portfolio:${category}`} series={lines} percent={kind === "change"} empty={none} onDraw={written}
    toggles={{ items: _paperButtons(app, papers, kind), all: papers.map(p => p.id) }} />;
}

/**
 * Invested vs worth: the three numbers of today, the choice of the instruments and their lines over time, of what `WalletHistory.portfolio`
 * gives for those chosen: the line of a worth jumps straight on the day of a transaction (the `before` of the day), and where some days have
 * no worth a dashed line of the estimate runs through them alone. The other kind of the chart is `WalletHistory.priceChanges`. The range, the
 * choice and the kind are kept for each category alone.
 * @param {object} app
 * @param {string} category
 * @returns {Element}
 */
function portfolioPanel(app, category) {
  const { data, T } = app;
  const ids = data.assets.filter(a => a.category === category).map(a => a.id);
  const days = WalletHistory.portfolio(data, category, Dates.today(), ids);
  if(days.length < 2) {
    return <Panel title={T("market_history_title")} icon="show_chart"><Empty icon="show_chart" description={T("market_history_empty")} /></Panel>;
  }
  const papers = _papers(data, category, days);
  const slots = { numbers: <div></div>, notes: <div></div> };
  const chart = <div></div>;
  const kept = new Map([[`days ${ids.join()}`, days]]); // all of them chosen, as they are to begin with
  const show = () => chart.replaceChildren(_choiceChart(app, category, _chartKinds[category] || "worth", papers, slots, kept));
  const kinds = (
    <Toggle size="sm" value={_chartKinds[category] || "worth"} onChange={(kind) => { _chartKinds[category] = kind; show(); }}>
      <ToggleBtn value="worth" label={T("legend_value")} />
      <ToggleBtn value="change" label={T("chart_price_change")} />
    </Toggle>
  );
  show();
  return (
    <Panel title={T("market_history_title")} icon="show_chart">
      <stack gap="sm">
        {slots.numbers}
        <div class="chart-kind">{kinds}</div>
        {chart}
        {slots.notes}
      </stack>
    </Panel>
  );
}
