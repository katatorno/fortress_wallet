// scripts/Bonds.jsx
//
// The panels of the bonds' tab: for each currency what the bonds put in and are worth, over time; the table of
// the bonds in the currency each is held in (kind of series, units, price paid, the price, which is typed only where it is
// not counted from the rates; cost, value, gain and value in the base currency to read; deleting one, which stands where it is seen
// in a window of 1300 px; then the days of purchase and maturity and the bucket, typed once) with its sums by currency; for each bond a switch which shows its periods, where the rates are entered; and the
// form which adds a bond. What they show and save is `Bonds`' and `Series`'.

// the keys of the name and of the description of each kind of series, which the form and the table say
const _KIND_TEXTS = {
  OTS: { name: "bond_kind_ots", help: "bond_kind_ots_help" },
  ROR: { name: "bond_kind_ror", help: "bond_kind_ror_help" },
  DOR: { name: "bond_kind_dor", help: "bond_kind_dor_help" },
  TOS: { name: "bond_kind_tos", help: "bond_kind_tos_help" },
  COI: { name: "bond_kind_coi", help: "bond_kind_coi_help" },
  EDO: { name: "bond_kind_edo", help: "bond_kind_edo_help" },
  ROS: { name: "bond_kind_ros", help: "bond_kind_ros_help" },
  ROD: { name: "bond_kind_rod", help: "bond_kind_rod_help" },
};

// the bonds whose periods are shown, by id, for as long as the page is open: they stay shown after a save
const _bondsShown = new Set();

/** An amount in a currency, or a dash where it is not known. */
const _bondAmount = (data, x, currency) => x == null ? "–" : Texts.amount(data, x, currency, 2);

/** A gain as a signed amount with its share of the cost beside it, a dash where it is not known. */
function _bondGain(app, gain, cost, currency) {
  if(gain == null) return "–";
  const sign = gain > 0 ? "+" : "";
  const share = cost > 0 ? ` (${sign}${I18N.percent(app.L, gain / cost * 100)})` : "";
  return sign + Texts.amount(app.data, gain, currency, 2) + share;
}

/** The kinds as the options of a select, each by its name; `blank` puts a dash first, for a bond which has no kind. */
const _kindOptions = (app, blank) => [...(blank ? [["", "–"]] : []),
  ...Object.keys(Series.KINDS).map(kind => [kind, app.T(_KIND_TEXTS[kind].name)])];

/**
 * For each currency in which bonds are held, what they put in and are worth: the three numbers of the last day
 * (`Bonds.history`, and the gain `Bonds.totals` gives) and a chart of two lines, the worth and, dashed, what
 * was put in, in that currency, with the choice of how far back it looks. A currency with no day of purchase known
 * says there is no history yet, and one in which no bond has a known cost (no price paid) says so, in a sentence, with no
 * numbers and no chart; where only some bonds lack one, the numbers and the chart are theirs who have, and a sentence says how many do not.
 * @param {object} app
 * @returns {Element[]}
 */
function bondHistoryPanels(app, category) {
  const { data, T } = app;
  const list = Bonds.rows(data);
  return Bonds.totals(data).map(sum => {
    const days = Bonds.history(data, sum.currency);
    // a currency whose bonds all lack a price paid has no cost known
    const noCost = sum.unknown === list.filter(r => r.currency === sum.currency).length;
    const last = days[days.length - 1];
    const amount = (v) => _bondAmount(data, v, sum.currency);
    return (
      <Panel title={T("bond_history_title", { currency: sum.currency })} icon="show_chart">
        {!last ? <Empty icon="show_chart" description={T("bond_history_empty")} />
          : noCost ? <Empty icon="show_chart" description={T("bond_history_no_cost")} />
          : <stack gap="sm">
            <div class="metrics">
              <Metric label={T("legend_invested")} value={amount(last.invested)} help={T("market_history_help")} />
              <Metric label={T("legend_value")} value={amount(last.value)} />
              <Metric label={T("market_gain")} value={_bondGain(app, sum.gain, sum.cost, sum.currency)} />
            </div>
            {days.length >= 2
              ? <RangeChart app={app} id={`bond-history:${sum.currency}`} money={amount} series={[
                { name: T("legend_value"), cls: "c1", points: days.map(d => [d.date, d.value]) },
                { name: T("legend_invested"), cls: "cn", dash: true, steps: true, points: days.map(d => [d.date, d.invested]) },
              ]} />
              : null}
            {missingQuotesNote(app, category, days)}
            <small tone="note">{T("market_history_help")}</small>
            {sum.unknown ? <small tone="note">{T("bond_history_partial", { count: sum.unknown })}</small> : null}
          </stack>}
      </Panel>
    );
  });
}

/**
 * The table of bonds, what is written in the file for them or what the name of their series tells, and under it the
 * sums of each currency and altogether in the base currency. Saving it is `Bonds.save`: the units of a bond with transactions are
 * only read, a price only where the bond is not counted from its rates, and a bond ticked and confirmed is deleted.
 * @param {object} app
 * @param {string} category  whose buckets the bonds may be moved between
 * @returns {Element}
 */
function bondsPanel(app, category) {
  const { data, T } = app;
  const list = Bonds.rows(data);
  const buckets = Buckets.of(data, category);
  const bucketOf = Object.fromEntries(data.assets.map(a => [a.id, a.bucket]));
  if(!list.length) {
    return <Panel title={T("bonds_title")} icon="request_quote"><Empty icon="request_quote" description={T("bucket_empty")} /></Panel>;
  }
  const amount = (v, row) => _bondAmount(data, v, row.currency);
  const grid = (
    <EditGrid rows={list.map(r => ({ ...r, bucket: bucketOf[r.id], delete: false }))} columns={[
      { key: "name", label: T("col_name"), width: "9rem" },
      { key: "kind", label: T("col_kind"), type: (row) => row.currency === "PLN" ? "select" : "readonly", options: _kindOptions(app, true), fmt: () => "–" },
      { key: "units", label: T("col_units"), type: (row) => row.fixed ? "readonly" : "number", min: 0, width: "4.5rem",
        align: "right", fmt: (v) => I18N.number(app.L, v, 4) },
      { key: "paid", label: T("col_paid"), type: "number", min: 0, step: "0.0001", width: "5.5rem" },
      { key: "price", label: T("col_price"), type: (row) => row.counted ? "readonly" : "number", min: 0, step: "0.0001", width: "5.5rem",
        align: "right", fmt: (v, row) => amount(v, row) },
      { key: "cost", label: T("col_cost"), type: "readonly", align: "right", fmt: amount },
      { key: "value", label: T("col_value"), type: "readonly", align: "right", fmt: amount },
      { key: "gain", label: T("col_gain"), type: "readonly", align: "right", fmt: (v, row) => _bondGain(app, v, row.cost, row.currency) },
      { key: "value_base", label: T("col_value_base"), type: "readonly", align: "right", fmt: (v) => app.money(v, 2) },
      { key: "delete", label: T("col_delete"), type: "check" },
      { key: "bought", label: T("col_bought"), type: "date" },
      { key: "maturity", label: T("col_maturity"), type: "date" },
      ...(buckets.length > 1 ? [{ key: "bucket", label: T("col_bucket"), type: "select", options: buckets.map(b => [b, b]) }] : []),
    ]} />
  );
  const confirm = <Checkbox label={T("confirm_delete_bonds")} />;
  const named = list.filter(r => r.named.length).length;
  const counted = list.filter(r => r.counted).length;

  const sums = Bonds.totals(data);
  // a currency whose bonds all lack a price paid has no cost, so no gain either
  const none = (s) => s.unknown === list.filter(r => r.currency === s.currency).length;
  const totals = (
    <Table columns={[T("col_currency"), T("col_cost"), T("col_value"), T("col_gain"), T("col_value_base")]} rows={[
      ...sums.map(s => [s.currency, none(s) ? "–" : _bondAmount(data, s.cost, s.currency), _bondAmount(data, s.value, s.currency),
        none(s) ? "–" : _bondGain(app, s.gain, s.cost, s.currency), app.money(s.value_base, 2)]),
      [T("bonds_total_base"), "", "", "", app.money(sums.reduce((a, s) => a + s.value_base, 0), 2)],
    ]} />
  );

  return (
    <Panel title={T("bonds_title")} icon="request_quote">
      <stack gap="sm">
        <small tone="note">{T("bonds_help")}</small>
        {named ? <Note level="info">{T("bonds_named", { count: named })}</Note> : null}
        {counted ? <small tone="note">{T("bonds_counted", { count: counted })}</small> : null}
        {grid}
        {confirm}
        <row><Button variant="primary" icon="save" onClick={() => {
          if(grid.rows.some(r => r.delete) && !confirm.checked) { app.say("warn_confirm_delete"); return; }
          let saved = null;
          if(!app.attempt(() => { saved = Bonds.save(data, grid.rows); })) return;
          app.commit([T("flash_bonds_saved"), saved.buckets.length ? T("flash_rebalanced", { buckets: saved.buckets.join(", ") }) : null]
            .filter(Boolean).join(" "));
        }}>{T("btn_save_bonds")}</Button></row>
        {totals}
        {sums.filter(s => s.unknown).map(s => <small tone="note">{T("bonds_unknown", { currency: s.currency, count: s.unknown })}</small>)}
      </stack>
    </Panel>
  );
}

/**
 * The periods of one bond, for the units held: each with the days it runs, the rate to type (one field for a kind whose
 * first rate holds to the end), what it gave and what the units are worth at its end (in the running one, today), and
 * the button which saves the rates (`Bonds.saveRates`). Above them the sentence which says which periods have no rate and
 * that the value is counted only up to the first of them and, for a kind which pays its interest out, that it is not in
 * the value. A bond with no kind or no day of purchase has only the sentence which says what is missing, and one not in
 * zlotys, which is no retail bond, only the sentence which says its price is typed.
 * @param {object} app
 * @param {object} r  a row of `Bonds.rows`
 * @returns {Element}
 */
function _bondPeriods(app, r) {
  const { data, T } = app;
  if(r.currency !== "PLN") return <Note level="info">{T("bond_details_not_pln")}</Note>; // no kind, no rates: its price is typed
  if(!r.kind || !r.bought) {
    return <Note level="info">{T(r.kind ? "bond_details_no_day" : r.bought ? "bond_details_no_kind" : "bond_details_no_both")}</Note>;
  }
  if(!r.periods.length) return <Note level="info">{T("bond_periods_none")}</Note>;
  const { fixed, pays } = Series.KINDS[r.kind];
  const amount = (v) => _bondAmount(data, v, r.currency);
  const grid = (
    <EditGrid rows={r.periods.map(p => ({ ...p }))} columns={[
      { key: "n", label: T("col_period"), type: "readonly" },
      { key: "from", label: T("col_from"), type: "readonly", fmt: (v) => Dates.dayMonthYear(v) },
      { key: "to", label: T("col_to"), type: "readonly", fmt: (v, p) => Dates.dayMonthYear(v) + (p.running ? " ·" : "") },
      { key: "rate", label: T("col_rate"), type: fixed ? "readonly" : "number", min: 0, max: 100, step: "0.01", width: "6rem",
        align: "right", fmt: (v) => v === null ? "–" : I18N.number(app.L, v, 2) },
      { key: "earned", label: T("col_earned"), type: "readonly", align: "right", fmt: amount },
      { key: "value", label: T("col_value"), type: "readonly", align: "right", fmt: amount },
    ]} />
  );
  const one = <NumberInput value={r.rates[0] ?? null} min="0" max="100" step="any" />;
  // the rates of periods which have not begun and are in the file already stay as they are
  const typed = () => fixed ? [one.value] : [...grid.rows.map(p => p.rate), ...r.rates.slice(r.periods.length)];
  const lacks = fixed ? r.missing.slice(0, 1) : r.missing; // one field for a fixed rate: it is there or the first period lacks it
  return (
    <stack gap="sm">
      {lacks.length ? <Note level="info">{T(r.counted ? "bond_rates_missing" : "bond_rates_none", { periods: lacks.join(", ") })}</Note> : null}
      {pays ? <small tone="note">{T("bond_pays_note")}</small> : null}
      {fixed ? formRow(T("field_bond_rate_fixed"), one) : null}
      {grid}
      <small tone="note">{T("bond_period_running_help")}</small>
      <row><Button variant="primary" icon="save" onClick={() => {
        if(app.attempt(() => Bonds.saveRates(data, r.id, typed()))) app.commit(T("flash_rates_saved", { name: r.name }));
      }}>{T("btn_save_rates")}</Button></row>
    </stack>
  );
}

/**
 * For each bond a switch which shows its periods (`_bondPeriods`), where the rates are entered. What is shown stays
 * shown when the page is drawn again after a save.
 * @param {object} app
 * @returns {Element|null} null where there is no bond
 */
function bondDetailsPanel(app) {
  const { T } = app;
  const list = Bonds.rows(app.data);
  if(!list.length) return null;
  return (
    <Panel title={T("bond_details_title")} icon="timeline">
      <stack gap="md">
        <small tone="note">{T("bond_details_help")}</small>
        {list.map(r => {
          const body = <div></div>;
          const show = (on) => body.replaceChildren(...(on ? [_bondPeriods(app, r)] : []));
          show(_bondsShown.has(r.id));
          return (
            <stack gap="sm">
              <row gap="md" align="center">
                <strong>{r.name}</strong>
                <Checkbox label={T("btn_show_details")} checked={_bondsShown.has(r.id)}
                  onChange={(on) => { if(on) _bondsShown.add(r.id); else _bondsShown.delete(r.id); show(on); }} />
              </row>
              {body}
            </stack>
          );
        })}
      </stack>
    </Panel>
  );
}

/**
 * The form which adds a bond (`Bonds.add`): a collapsed section, open where `open` says so (the steps of a new project
 * show it open). The kind from a list, with what it is, the day of purchase, the units or the amount in zlotys, and the
 * bucket where the category has several.
 * @param {object} app
 * @param {string} category  whose buckets the bond may go into
 * @param {boolean} [open]
 * @returns {Element}
 */
function addBondPanel(app, category, open = false) {
  const { data, T } = app;
  const buckets = Buckets.of(data, category);
  const help = <small tone="note"></small>;
  const f = {
    kind: <Select value="EDO" onChange={(kind) => { help.textContent = T(_KIND_TEXTS[kind].help); }}>{options(_kindOptions(app, false))}</Select>,
    bought: <DatePicker format="%Y-%m-%d" value={Dates.today()} />,
    units: <NumberInput value={null} min="0" step="any" />,
    amount: <NumberInput value={null} min="0" step="any" />,
    bucket: <Select value={buckets[buckets.length - 1]}>{options(buckets.map(b => [b, b]))}</Select>,
  };
  help.textContent = T(_KIND_TEXTS.EDO.help);
  return (
    <Expander title={T("add_bond_title")} icon="add_circle" open={open}>
      <stack gap="sm">
        <small tone="note">{T("add_bond_help")}</small>
        {formRow(T("col_kind"), f.kind)}
        {help}
        {formRow(T("col_bought"), f.bought)}
        {formRow(T("col_units"), f.units)}
        {formRow(T("field_bond_amount"), f.amount)}
        {buckets.length > 1 ? formRow(T("col_bucket"), f.bucket) : null}
        <row><Button variant="primary" icon="add" onClick={() => {
          let made = null;
          if(!app.attempt(() => { made = Bonds.add(data, { kind: f.kind.value, bought: f.bought.value, units: f.units.value,
            amount: f.amount.value, bucket: f.bucket.value }); })) return;
          app.commit([T("flash_bond_added", { name: made.name }), made.buckets.length ? T("flash_rebalanced", { buckets: made.buckets.join(", ") }) : null]
            .filter(Boolean).join(" "));
        }}>{T("btn_add")}</Button></row>
      </stack>
    </Expander>
  );
}
