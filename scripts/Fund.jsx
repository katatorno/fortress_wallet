// scripts/Fund.jsx
//
// The panels of the emergency fund, which the tab (Emergency.jsx) and the step of a new project (NewProject.jsx) put together alike, a file
// without a view for it: where the fund stands (what its accounts hold, the target, what share of it that is, the months of the monthly
// expenses it covers and what is missing: the numbers of `Valuation.emergencyFund`, which the advice and the dashboard read too), the
// fields of the target and the monthly expenses with a save of their own, and the accounts of the fund, the table and the form of
// Accounts.jsx for the part. The panels are put together by `emergencyPanels`; none is a copy.

/** Where the fund stands: the balance of its accounts against the target, the share of it, the months of expenses it covers, what is missing. */
function _fundStatus(app) {
  const { data, T, money } = app;
  const fund = Valuation.emergencyFund(data);
  return (
    <Panel title={T("fund_status_title")} icon="health_and_safety">
      <div class="metrics">
        <Metric label={Texts.roleLabel(data, "emergency")} value={money(fund.have)} help={T("target_value", { value: money(fund.target) })} />
        <Metric label={T("fund_pct")} value={`${Texts.num(data, fund.pct, 0)} %`} />
        <Metric label={T("fund_months")} value={Texts.num(data, fund.months, 1)} />
        <Metric label={T("fund_missing")} value={money(fund.missing)} />
      </div>
    </Panel>
  );
}

/**
 * The panels of the emergency fund in their order: where it stands, its target and the monthly expenses (the budget panel with
 * these two fields and a save of their own), the table of its accounts and the form of a new one. The tab and the step of a new
 * project show these.
 * @param {object} app
 * @param {boolean} [open]  whether the form of a new account is open (the step opens it)
 * @returns {Element[]}
 */
function emergencyPanels(app, open = false) {
  return [
    _fundStatus(app),
    budgetPanel(app, settingsFields(app), ["emergency", "expenses"], "fund_budget_title"),
    <small tone="note">{app.T("fund_accounts_help")}</small>,
    accountsPanel(app, "emergency", "fund_accounts_title"),
    addAccountPanel(app, { role: "emergency", open }),
  ];
}
