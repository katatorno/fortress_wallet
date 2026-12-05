// scripts/Accounts.jsx
//
// The panels of the cash accounts, used by the cash view and by the step of a new project which asks for the
// accounts: the table of the accounts with its save, and the form which opens a new one. What they show and save is
// `Cash`'s: a changed balance is written to the cash log as a manual correction, but for one saved together with a
// new currency, which only an account without movements may take; a new account's opening balance is no movement; an
// account which holds 0 is closed by ticking it in the table, with the confirmation under it.

/**
 * The table of the accounts: names, roles, currencies and balances, and a tick to close the account, saved by `Cash.save`.
 * Closing needs the confirmation under the table, and takes the account with its movements.
 * @param {object} app
 * @returns {Element}
 */
function accountsPanel(app) {
  const { data, T } = app;
  const currencies = Rates.currencies(data);
  const cashGrid = (
    <EditGrid rows={data.cash.map(c => ({ ...c, delete: false }))} columns={[
      { key: "name", label: T("col_account"), width: "14rem" },
      { key: "role", label: T("col_role"), type: "select", options: Cash.ROLES.map(r => [r, Texts.roleLabel(data, r)]) },
      { key: "currency", label: T("col_currency"), type: "select", options: currencies.map(c => [c, c]) },
      { key: "amount", label: T("col_amount"), type: "number", step: "0.01", width: "8rem" },
      { key: "delete", label: T("col_delete"), type: "check" },
    ]} />
  );
  const confirm = <Checkbox label={T("confirm_close_accounts")} />;
  return (
    <Panel title={T("cash_title")} icon="savings">
      <stack gap="sm">
        {cashGrid}
        {confirm}
        <row><Button variant="primary" icon="save" onClick={() => {
          const closing = cashGrid.rows.filter(r => r.delete).map(r => String(r.name ?? "").trim() || r.id);
          if(closing.length && !confirm.checked) { app.say("warn_confirm_close_accounts"); return; }
          if(app.attempt(() => Cash.save(data, cashGrid.rows, T("note_manual_correction")))) {
            app.commit([T("flash_cash_saved"), closing.length ? T("flash_accounts_closed", { names: closing.join(", ") }) : null].filter(Boolean).join(" "));
          }
        }}>{T("btn_save_cash")}</Button></row>
        <small tone="note">{T("close_account_help")}</small>
      </stack>
    </Panel>
  );
}

/**
 * The form of a new account (`Cash.open`): a collapsed section, open where `open` says so. Its fields are the name, the
 * role, the currency and the balance.
 * @param {object} app
 * @param {boolean} [open]
 * @returns {Element}
 */
function addAccountPanel(app, open = false) {
  const { data, T } = app;
  const f = {
    name: <Input />,
    role: <Select value="other">{options(Cash.ROLES.map(r => [r, Texts.roleLabel(data, r)]))}</Select>,
    currency: <Select value={app.base}>{options(Rates.currencies(data).map(c => [c, c]))}</Select>,
    amount: <NumberInput value={0} step="0.01" />,
  };
  return (
    <Expander title={T("add_account_title")} icon="add_circle" open={open}>
      <stack gap="sm">
        {formRow(T("col_account"), f.name)}
        {formRow(T("col_role"), f.role, f.currency)}
        {formRow(T("col_amount"), f.amount)}
        <small tone="note">{T("add_account_help")}</small>
        <row><Button variant="primary" icon="add" onClick={() => {
          const name = String(f.name.value ?? "").trim();
          if(app.attempt(() => Cash.open(data, { name: f.name.value, role: f.role.value, currency: f.currency.value, amount: f.amount.value }))) {
            app.commit(T("flash_account_added", { name }));
          }
        }}>{T("btn_add")}</Button></row>
      </stack>
    </Expander>
  );
}
