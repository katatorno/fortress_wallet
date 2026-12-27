// scripts/Loan.jsx
//
// The panels of the home and the mortgage, shared by the tab "Mortgage & home" and by the step of a new project which asks
// for the loan: parameters, booking payments, prepayments with a preview of their effect, the schedule charts and a
// yearly-prepayment simulator. Every change of the loan and every number of it comes from `Mortgage`. Each part is a panel
// of its own; `change`, which they share, is given to them.

/** The ways a prepayment may go, as [id, name] for a choice. */
const _mortgageModes = (data) => Mortgage.MODES.map(x => [x, Texts.modeLabel(data, x)]);

/** The headline numbers of the loan, as `Mortgage.report` gives them. */
function _mortgageMetrics(app, info) {
  const { T, money } = app;
  // a loan with a fixed period shows the rate now, the payments left of the period and the payment which follows it
  const periods = info.fixed_until === null ? [] : [
    <Metric label={T("loan_rate_now")} value={I18N.percent(app.L, info.rate_pct, 2)} />,
    <Metric label={T("loan_fixed_remaining")} value={String(info.fixed_remaining)}
      help={T("loan_fixed_remaining_help", { date: Dates.dayMonthYear(info.fixed_until) })} />,
    info.payment_after === null ? null
      : <Metric label={T("loan_payment_after")} value={money(info.payment_after, 2)}
        help={T("loan_payment_after_help", { rate: I18N.number(app.L, app.data.mortgage.variable_rate_pct, 2) })} />,
  ];
  return (
    <div class="metrics">
      <Metric label={T("mortgage_balance")} value={money(info.balance)} />
      <Metric label={T("current_payment")} value={money(info.payment, 2)} />
      <Metric label={T("payments_made")} value={String(info.paid_count)} />
      <Metric label={T("end_forecast")} value={Dates.monthYear(info.end_date)}
        help={T("end_without_prepayments", { date: Dates.monthYear(info.baseline_end) })} />
      <Metric label={T("future_interest")} value={money(info.future_interest)} />
      <Metric label={T("prepayment_gain")} value={money(info.net_saved)}
        help={T("prepayment_gain_help", { saved: money(info.interest_saved), fees: money(info.total_fees) })} />
      {periods}
    </div>
  );
}

/** The form of the home and the loan's parameters, saved by `Mortgage.save`. */
function _mortgageParams(app) {
  const { data, T, money } = app;
  const h = data.house;
  const m = data.mortgage;
  const deed = Dates.parse(h.deed_date);
  const owned = Valuation.houseState(data).status === "owned"; // a deed dated after today, as a file may hold one, is no home owned yet
  const p = {
    purchase: <NumberInput value={Number(h.purchase_price)} min="0" step="1000" />,
    value: <NumberInput value={Number(h.value)} min="0" step="1000" title={T("field_house_value_help")} />,
    deposit: <NumberInput value={Number(h.deposit_paid)} min="0" step="500" />,
    depositDate: <DatePicker format="%Y-%m-%d" value={Dates.parse(h.deposit_date)} />,
    signed: <Checkbox checked={!!deed} label={T("field_deed_signed")} />,
    deedDate: <DatePicker format="%Y-%m-%d" value={deed || Dates.today()} />,
    amount: <NumberInput value={Number(m.amount)} min="0" step="500" onChange={() => implied()} />,
    rate: <NumberInput value={Number(m.rate_pct)} min="0" step="0.001" />,
    term: <NumberInput value={Number(m.term_months)} min="1" step="12" onChange={() => { implied(); periods(); }} />,
    first: <DatePicker format="%Y-%m-%d" value={Mortgage.firstPaymentDate(m)} onChange={() => periods()} />,
    bank: <NumberInput value={Number(m.bank_payment || 0)} min="0" step="0.01" onChange={() => implied()} />,
    fee: <NumberInput value={Number(m.prepayment_fee_pct)} min="0" step="0.01" />,
    fixed: <NumberInput value={m.fixed_months ?? undefined} min="1" step="12" onChange={() => periods()} />,
    variableRate: <NumberInput value={m.variable_rate_pct ?? undefined} min="0" step="0.001" />,
    variableFee: <NumberInput value={m.variable_fee_pct ?? undefined} min="0" step="0.01" />,
    mode: <Select value={m.default_mode || "reduce_term"}>{options(_mortgageModes(data))}</Select>,
  };
  const impliedNote = <small tone="note"></small>;
  const periodsNote = <small tone="note"></small>;
  /** The line under the fixed period: how long each period is and from when the rate after it holds, from the fields as typed. */
  function periods() {
    const term = p.term.value;
    const per = term ? Mortgage.periods({ ...m, term_months: term, fixed_months: p.fixed.value, first_payment_date: p.first.value || null }) : null;
    periodsNote.textContent = per && per.fixed <= term ? T(per.from ? "loan_periods" : "loan_periods_all_fixed", {
      fy: per.fixed_years, fm: per.fixed_rest, vy: per.variable_years, vm: per.variable_rest, date: per.from ? Dates.dayMonthYear(per.from) : "",
    }) : "";
  }
  function implied() {
    const pay = p.bank.value, amt = p.amount.value, term = p.term.value;
    impliedNote.textContent = pay && amt && term
      ? T("implied_rate", { payment: money(pay, 2), rate: I18N.number(app.L, Mortgage.impliedRate(amt, pay, term), 2) }) : "";
  }
  implied();
  periods();
  return (
    <Expander title={T("mortgage_params_title")} icon="tune" open={!owned}>
      <stack gap="sm">
        {formRow(T("field_purchase_price"), p.purchase)}
        {formRow(T("field_house_value"), p.value)}
        {formNote(<small tone="note">{T("field_house_value_help")}</small>)}
        {formRow(T("field_deposit"), p.deposit)}
        {formRow(T("field_deposit_date"), p.depositDate)}
        {formNote(<small tone="note">{T("field_deposit_date_help")}</small>)}
        {formRow(T("field_deed_date"), p.signed, p.deedDate)}
        <sep />
        {formRow(T("field_loan_amount"), p.amount)}
        {formRow(T("field_rate"), p.rate)}
        {formRow(T("field_term"), p.term)}
        {formRow(T("field_first_payment"), p.first)}
        {formRow(T("field_bank_payment"), p.bank)}
        {formNote(impliedNote)}
        {formRow(T("field_prepayment_fee"), p.fee)}
        {formRow(T("field_fixed_months"), p.fixed)}
        {formRow(T("field_variable_rate"), p.variableRate)}
        {formNote(<small tone="note">{T("field_variable_rate_help")}</small>)}
        {formRow(T("field_variable_fee"), p.variableFee)}
        {formNote(<small tone="note">{T("field_variable_fee_help")}</small>)}
        {formNote(periodsNote)}
        {formRow(T("field_default_mode"), p.mode)}
        <row><Button variant="primary" icon="save" onClick={() => {
          const saved = app.attempt(() => Mortgage.save(data, {
            purchase_price: p.purchase.value, value: p.value.value, deposit_paid: p.deposit.value, deposit_date: p.depositDate.value || null,
            deed_date: p.signed.checked ? (p.deedDate.value || Dates.today()) : null,
          }, {
            amount: p.amount.value, rate_pct: p.rate.value, term_months: p.term.value,
            first_payment_date: p.first.value || null, bank_payment: p.bank.value,
            prepayment_fee_pct: p.fee.value, default_mode: p.mode.value,
            fixed_months: p.fixed.value, variable_rate_pct: p.variableRate.value, variable_fee_pct: p.variableFee.value,
          }));
          if(saved) app.commit(T("flash_params_saved"));
        }}>{T("btn_save_params")}</Button></row>
      </stack>
    </Expander>
  );
}

/** The next payment, booked as the schedule has it or from a bank statement. */
function _mortgagePayments(app, change) {
  const { data, T, money } = app;
  const m = data.mortgage;
  const next = Mortgage.nextPaymentEvent(m);
  const s1 = {
    date: <DatePicker format="%Y-%m-%d" value={next.date} />,
    amount: <NumberInput value={next.amount} step="0.01" />,
    interest: <NumberInput value={next.interest} step="0.01" />,
    principal: <NumberInput value={next.principal} step="0.01" />,
  };
  return (
    <Panel title={T("payments_title")} icon="event_repeat">
      <stack gap="sm">
        <row gap="sm" align="center" justify="between">
          <span>{UI.markup(T("next_payment", {
            date: Dates.dayMonthYear(next.date), amount: money(next.amount, 2),
            interest: money(next.interest, 2), principal: money(next.principal, 2),
          }))}</span>
          <Button variant="primary" icon="check" disabled={Mortgage.paidOff(m)}
            onClick={() => change(() => Mortgage.bookPayment(data), T("flash_payment_booked"))}>{T("btn_book_payment")}</Button>
        </row>
        <Expander title={T("book_from_statement_title")} icon="receipt">
          <stack gap="sm">
            {formRow(T("field_date"), s1.date)}
            {formRow(T("field_payment_base"), s1.amount)}
            {formRow(T("field_interest_part"), s1.interest)}
            {formRow(T("field_principal_part"), s1.principal)}
            <row><Button icon="check" onClick={() => change(() => Mortgage.bookStatement(data, {
              date: s1.date.value, amount: s1.amount.value, interest: s1.interest.value, principal: s1.principal.value,
            }), T("flash_payment_booked"))}>{T("btn_book")}</Button></row>
          </stack>
        </Expander>
      </stack>
    </Panel>
  );
}

/** A prepayment, with the preview of what it would change or why it would be refused. */
function _mortgagePrepayment(app, change) {
  const { data, T, money } = app;
  const m = data.mortgage;
  const modeOptions = _mortgageModes(data);
  const pot = Mortgage.prepaymentPot(data); // in the base currency, whatever the account's currency
  let typed = false; // the fee follows the day chosen until one is typed
  const pp = {
    amount: <NumberInput value={1000} min="0" step="100" onChange={() => preview()} />,
    date: <DatePicker format="%Y-%m-%d" value={Dates.today()} onChange={() => { refit(); preview(); }} />,
    fee: <NumberInput value={Mortgage.feeOn(m, Dates.today()).pct} min="0" step="0.01" onChange={() => { typed = true; preview(); }} />,
    mode: <Toggle value={m.default_mode || "reduce_term"} onChange={() => preview()}>
      {modeOptions.map(([v, label]) => <ToggleBtn value={v} label={label} />)}
    </Toggle>,
    fromPot: <Checkbox label={pot ? T("take_from_pot", { amount: money(pot.base) }) : T("take_from_pot_none")}
      checked={!!pot && pot.base >= 1000} disabled={!pot} />,
  };
  const effect = <span></span>;
  const feeNote = <small tone="note"></small>;
  /** The fee of the day chosen goes into the field until one is typed, and the note says which period the day falls in. */
  function refit() {
    const fee = Mortgage.feeOn(m, pp.date.value || Dates.today());
    if(!typed) pp.fee.value = fee.pct;
    feeNote.textContent = fee.period ? T(fee.period === "fixed" ? "loan_fee_in_fixed" : "loan_fee_after_fixed", { pct: I18N.number(app.L, fee.pct, 2) }) : "";
  }
  /** The fields of the prepayment form, as `Mortgage` takes them. */
  const prepayment = () => ({ amount: pp.amount.value, date: pp.date.value, feePct: pp.fee.value, mode: pp.mode.value });
  /** What the prepayment typed would change, or why it would be refused. */
  function preview() {
    const mode = pp.mode.value;
    let gain;
    try { gain = Mortgage.prepaymentEffect(data, prepayment()); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) throw e;
      effect.textContent = T(e.key, e.vars);
      return;
    }
    const what = mode === "reduce_term"
      ? T("effect_term", { new: Dates.monthYear(gain.end_date), old: Dates.monthYear(gain.old_end_date) })
      : T("effect_payment", { new: money(gain.payment, 2), old: money(gain.old_payment, 2) });
    effect.replaceChildren(...UI.markup(T("prepayment_effect", { effect: what, saved: money(gain.saved), fee: money(gain.fee, 2), net: money(gain.net) })));
  }
  refit();
  preview();
  return (
    <Panel title={T("prepayment_title")} icon="trending_down">
      <stack gap="sm">
        {formRow(T("field_prepayment_amount"), pp.amount)}
        {formRow(T("field_date"), pp.date)}
        {formRow(T("field_fee_pct"), pp.fee)}
        {formNote(feeNote)}
        {formRow(T("field_mode"), pp.mode)}
        {formNote(effect)}
        {formRow("", pp.fromPot)}
        <row><Button variant="primary" icon="check" onClick={() => {
          const form = { ...prepayment(), fromPot: pp.fromPot.checked };
          change(() => Mortgage.bookPrepayment(data, form), T("flash_prepayment_booked", { amount: money(form.amount) }));
        }}>{T("btn_book_prepayment")}</Button></row>
      </stack>
    </Panel>
  );
}

/** The events booked, newest first, with the deletion of some of them; null when there are none. */
function _mortgageEvents(app, change) {
  const { data, T, money } = app;
  const m = data.mortgage;
  if(!m.events.length) return null;
  const grid = (
    <EditGrid rows={[...m.events].sort((a, b) => b.date.localeCompare(a.date)).map(e => ({ ...e, delete: false }))} columns={[
      { key: "date", label: T("field_date"), type: "readonly", fmt: Dates.dayMonthYear },
      { key: "type", label: T("field_type"), type: "readonly", fmt: (v) => T(v === "payment" ? "event_payment" : "event_prepayment") },
      { key: "amount", label: T("col_amount_base"), type: "readonly", align: "right", fmt: (v) => money(v, 2) },
      { key: "interest", label: T("field_interest_part"), type: "readonly", align: "right", fmt: (v) => v == null ? "" : money(v, 2) },
      { key: "principal", label: T("field_principal_part"), type: "readonly", align: "right", fmt: (v) => v == null ? "" : money(v, 2) },
      { key: "fee_pct", label: T("field_fee_pct"), type: "readonly", align: "right", fmt: (v) => v == null ? "" : I18N.percent(app.L, v, 2) },
      { key: "mode", label: T("field_mode"), type: "readonly", fmt: (v) => v ? Texts.modeLabel(data, v) : "" },
      { key: "delete", label: T("col_delete"), type: "check" },
    ]} />
  );
  return (
    <Expander title={T("events_title", { count: m.events.length })} icon="list">
      <stack gap="sm">
        {grid}
        <row><Button variant="danger" icon="delete" onClick={() => {
          const gone = new Set(grid.rows.filter(r => r.delete).map(r => r.id));
          if(!gone.size) return;
          change(() => Mortgage.deleteEvents(data, gone), T("flash_events_deleted", { count: gone.size }));
        }}>{T("btn_delete_events")}</Button></row>
      </stack>
    </Expander>
  );
}

/** The balance with and without prepayments, and the yearly principal and interest. */
function _mortgageCharts(app, report) {
  const { T } = app;
  const pays = report.rows.filter(r => r.kind.startsWith("payment"));
  const years = Mortgage.yearlyTotals(report.rows);
  const changes = Mortgage.rateChanges(report.rows); // where the rate changes: a dotted line and a note
  return (
    <row gap="md" align="stretch">
      <Panel title={T("chart_balance")} icon="show_chart" flex="1">
        <stack gap="sm">
          <LineChart lang={app.L} currency={app.base} marker={[Dates.today(), ...changes.map(c => c.date)]} series={[
            { name: T("legend_no_prepayments"), cls: "cn", dash: true, points: report.baseRows.map(r => [r.date, r.balance]) },
            { name: T("legend_your_mortgage"), cls: "c1", points: pays.map(r => [r.date, r.balance]) },
          ]} />
          {changes.map(c => <small tone="note">{T("loan_rate_change_note", {
            date: Dates.dayMonthYear(c.date), from: I18N.number(app.L, c.from, 2), to: I18N.number(app.L, c.to, 2) })}</small>)}
        </stack>
      </Panel>
      <Panel title={T("chart_yearly")} icon="bar_chart" flex="1">
        <StackedBars lang={app.L} currency={app.base} xs={years.map(y => y.year)} series={[
          { name: T("legend_principal"), cls: "c1", values: years.map(y => y.principal) },
          { name: T("legend_interest"), cls: "c2", values: years.map(y => y.interest) },
        ]} />
      </Panel>
    </row>
  );
}

/** What a yearly prepayment would do, either way it is made, against none. */
function _mortgageSimulator(app, report) {
  const { data, T, money } = app;
  const m = data.mortgage;
  const info = report.info;
  const start = Dates.addMonths(Mortgage.firstPaymentDate(m), 11);
  let typed = false; // until a fee is typed, each prepayment pays the fee of its own period
  const sim = {
    amount: <NumberInput value={3000} min="0" step="500" onChange={() => simulate()} />,
    start: <DatePicker format="%Y-%m-%d" value={start} onChange={() => { refit(); simulate(); }} />,
    fee: <NumberInput value={Mortgage.feeOn(m, start).pct} min="0" step="0.01" onChange={() => { typed = true; refit(); simulate(); }} />,
  };
  const feeNote = <small tone="note"></small>;
  /** The fee of the first prepayment goes into the field until one is typed; with a fixed period the note says each pays its own. */
  function refit() {
    if(!typed) sim.fee.value = Mortgage.feeOn(m, sim.start.value || Dates.today()).pct;
    feeNote.textContent = Mortgage.periods(m) && !typed ? T("sim_fee_by_period", {
      fixed: I18N.number(app.L, m.prepayment_fee_pct, 2), variable: I18N.number(app.L, m.variable_fee_pct ?? m.prepayment_fee_pct, 2) }) : "";
  }
  const simOut = <stack gap="sm"></stack>;
  function simulate() {
    const amt = sim.amount.value || 0;
    const first = sim.start.value || Dates.today();
    if(amt <= 0) { simOut.replaceChildren(); return; }
    const rows = [[T("sim_no_prepayments"), Dates.monthYear(info.baseline_end), money(Mortgage.initialPayment(m), 2),
      money(0), money(info.baseline_interest), money(0), money(0), money(0)]];
    const curves = [];
    for(const [mode, cls] of [["reduce_term", "c1"], ["reduce_payment", "c2"]]) {
      const r = Mortgage.report(m, Mortgage.yearlyPrepayments(first, amt, mode, typed ? sim.fee.value || 0 : null));
      rows.push([Texts.modeLabel(data, mode), Dates.monthYear(r.info.end_date), money(Mortgage.paymentOn(r.rows, Dates.addMonths(first, 48)), 2),
        money(r.info.total_prepaid), money(r.info.total_interest), money(r.info.interest_saved), money(r.info.total_fees), money(r.info.net_saved)]);
      curves.push({ name: Texts.modeLabel(data, mode), cls, points: r.rows.filter(x => x.kind.startsWith("payment")).map(x => [x.date, x.balance]) });
    }
    const be = Mortgage.prepaymentBreakEvenMonths(m);
    simOut.replaceChildren(
      <Table columns={[T("sim_col_variant"), T("sim_col_end"), T("sim_col_payment5"), T("sim_col_prepaid"),
        T("sim_col_interest"), T("sim_col_saved"), T("sim_col_fees"), T("sim_col_net")]} rows={rows} />,
      <strong>{T("chart_sim", { amount: money(amt) })}</strong>,
      <LineChart lang={app.L} currency={app.base} series={[
        { name: T("legend_no_prepayments"), cls: "cn", dash: true, points: report.baseRows.map(r => [r.date, r.balance]) },
        ...curves,
      ]} />,
      be ? <small tone="note">{T("sim_caption", { fee: I18N.number(app.L, Mortgage.feeNow(m), 2), months: I18N.number(app.L, be, 1) })}</small> : null,
    );
  }
  refit();
  simulate();
  return (
    <Panel title={T("sim_title")} icon="science">
      <stack gap="sm">
        {formRow(T("sim_amount"), sim.amount)}
        {formRow(T("sim_first"), sim.start)}
        {formRow(T("field_fee_pct"), sim.fee)}
        {formNote(feeNote)}
        {simOut}
      </stack>
    </Panel>
  );
}

/**
 * The panels of the loan and the home in their order: the notes (a deed not signed yet, no amount), the numbers and the
 * parameters, and, with a loan entered, the payments, the prepayment, the events, the charts and the simulator. The tab and the
 * step of a new project show these.
 * @param {object} app
 * @returns {Element[]}
 */
function loanPanels(app) {
  const { data, T } = app;
  const m = data.mortgage;
  const out = [];

  if(Valuation.houseState(data).status !== "owned") out.push(<Note level="info">{T("mortgage_planning_mode")}</Note>);
  if(!Number(m.amount)) out.push(<Note level="info">{T("mortgage_enter_amount")}</Note>);

  let report = null;
  try { report = Mortgage.report(m); }
  catch(e) {
    if(e instanceof Rules.RuleError) out.push(<Note level="err">{T(e.key, e.vars)}</Note>);
    else throw e;
  }
  const info = report?.info;

  /** Makes a change of the loan and commits it; a refusal is shown and nothing changes. */
  function change(make, message) {
    if(app.attempt(make)) app.commit(message);
  }

  if(info && Number(m.amount)) out.push(_mortgageMetrics(app, info));
  out.push(_mortgageParams(app));
  if(!info || !Number(m.amount)) return out;

  out.push(
    _mortgagePayments(app, change),
    _mortgagePrepayment(app, change),
    _mortgageEvents(app, change),
    _mortgageCharts(app, report),
    _mortgageSimulator(app, report),
  );
  return out.filter(Boolean);
}
