// scripts/Accounts.jsx
//
// The panels of the cash accounts, used by the cash view, by the emergency fund's view and by the steps of a new project which
// ask for the accounts: the table of the accounts with its save, and the form which opens a new one. Both are of one part: the
// accounts a part's tab shows are those whose role needs the part (`Parts.inPart`), so the cash accounts and the emergency fund's
// each have a table and a form, and no account is in two. The table offers every role the project can give (`Cash.roles`), which is how
// an account is moved to the other tab; the form of a part offers the roles whose accounts lie in its tab (`Cash.roles(data, part)`), so
// an account made there stays there; a list of one role is not drawn, as the role is that one. What they show and save is `Cash`'s: a
// changed balance is written to the cash log as a manual correction, but for one saved together with a new currency, which only an
// account without movements may take; a new account's opening balance is no movement; an account which holds 0 is closed by ticking it
// in the table, with the confirmation under it; an account whose role moves it to the other table lies there from the next draw, and
// the save says in which tab.

/** The options of the role of an account: the roles the project can give now (those of a part's tab, with a part), each with its label. */
const _roleOptions = (data, part = null) => Cash.roles(data, part).map(r => [r, Texts.roleLabel(data, r)]);

/**
 * The table of the accounts of a part: names, roles, currencies and balances, and a tick to close the account, saved by `Cash.save`.
 * Closing needs the confirmation under the table, and takes the account with its movements. An account whose role was changed to
 * one of the other part's table is named in the message of the save, with the tab it lies in now.
 * @param {object} app
 * @param {string} part  the part whose accounts it shows, `cash` or `emergency`
 * @param {string} [title]  the key of the text of its title
 * @returns {Element}
 */
function accountsPanel(app, part, title = "cash_title") {
  const { data, T } = app;
  const currencies = Rates.currencies(data);
  const roles = _roleOptions(data);
  const cashGrid = (
    <EditGrid rows={data.cash.filter(c => Parts.inPart(c, part)).map(c => ({ ...c, delete: false }))} columns={[
      { key: "name", label: T("col_account"), width: "14rem" },
      ...(roles.length > 1 ? [{ key: "role", label: T("col_role"), type: "select", options: roles }] : []),
      { key: "currency", label: T("col_currency"), type: "select", options: currencies.map(c => [c, c]) },
      { key: "amount", label: T("col_amount"), type: "number", step: "0.01", width: "8rem" },
      { key: "delete", label: T("col_delete"), type: "check" },
    ]} />
  );
  const confirm = <Checkbox label={T("confirm_close_accounts")} />;
  /** What a save which went through says of the accounts which lie in the other part's tab now. */
  const moved = () => cashGrid.rows.filter(r => !r.delete && !Parts.inPart(r, part))
    .map(r => T("flash_account_moved", { name: String(r.name ?? "").trim() || r.id, tab: T(Parts.nameKey(Parts.roleNeeds[r.role][0])) }));
  return (
    <Panel title={T(title)} icon="savings">
      <stack gap="sm">
        {cashGrid}
        {confirm}
        <row><Button variant="primary" icon="save" onClick={() => {
          const closing = cashGrid.rows.filter(r => r.delete).map(r => String(r.name ?? "").trim() || r.id);
          if(closing.length && !confirm.checked) { app.say("warn_confirm_close_accounts"); return; }
          if(!app.attempt(() => Cash.save(data, cashGrid.rows, T("note_manual_correction")))) return;
          app.commit([T("flash_accounts_saved"), closing.length ? T("flash_accounts_closed", { names: closing.join(", ") }) : null, ...moved()]
            .filter(Boolean).join(" "));
        }}>{T("btn_save_accounts")}</Button></row>
        <small tone="note">{T("close_account_help")}</small>
      </stack>
    </Panel>
  );
}

/**
 * The form of a new account of a part (`Cash.open`): a collapsed section, open where `open` says so. Its fields are the name, the
 * role (from the roles whose accounts lie in the part's tab; not drawn where there is one only: the account has that one), the currency
 * and the balance. The list begins at the plain role where the part has it.
 * @param {object} app
 * @param {string} part  the part whose tab the account is to lie in, `cash` or `emergency`
 * @param {boolean} [open]  whether the section is open (the steps of a new project open it)
 * @returns {Element}
 */
function addAccountPanel(app, part, open = false) {
  const { data, T } = app;
  const roles = _roleOptions(data, part);
  const f = {
    name: <Input />,
    role: roles.length > 1 ? <Select value={(roles.find(([r]) => r === "other") ?? roles[0])[0]}>{options(roles)}</Select> : null,
    currency: <Select value={app.base}>{options(Rates.currencies(data).map(c => [c, c]))}</Select>,
    amount: <NumberInput value={0} step="0.01" />,
  };
  return (
    <Expander title={T("add_account_title")} icon="add_circle" open={open}>
      <stack gap="sm">
        {formRow(T("col_account"), f.name)}
        {f.role ? formRow(T("col_role"), f.role, f.currency) : formRow(T("col_currency"), f.currency)}
        {formRow(T("col_amount"), f.amount)}
        <small tone="note">{T("add_account_help")}</small>
        <row><Button variant="primary" icon="add" onClick={() => {
          const name = String(f.name.value ?? "").trim();
          if(app.attempt(() => Cash.open(data, { name: f.name.value, role: f.role ? f.role.value : roles[0]?.[0], currency: f.currency.value, amount: f.amount.value }))) {
            app.commit(T("flash_account_added", { name }));
          }
        }}>{T("btn_add")}</Button></row>
      </stack>
    </Expander>
  );
}
