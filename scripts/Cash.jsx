// scripts/Cash.jsx
//
// The cash accounts: names, roles, currencies and balances. A changed balance is
// written to the cash log as a manual correction, but for one saved together with a
// new currency, which only an account without movements may take. A wallet without a
// category has the exchange rates here.

const CashView = (app) => {
  const { data, T } = app;
  const currencies = Rates.currencies(data);
  const cashGrid = (
    <EditGrid rows={data.cash} columns={[
      { key: "name", label: T("col_account"), width: "14rem" },
      { key: "role", label: T("col_role"), type: "select", options: Cash.ROLES.map(r => [r, Texts.roleLabel(data, r)]) },
      { key: "currency", label: T("col_currency"), type: "select", options: currencies.map(c => [c, c]) },
      { key: "amount", label: T("col_amount"), type: "number", step: "0.01", width: "8rem" },
    ]} />
  );
  const accounts = (
    <Panel title={T("cash_title")} icon="savings">
      <stack gap="sm">
        {cashGrid}
        <row><Button variant="primary" icon="save" onClick={() => {
          try { Cash.save(data, cashGrid.rows, T("note_manual_correction")); }
          catch(e) {
            if(!(e instanceof Rules.RuleError)) throw e;
            Alert.err(T(e.key, e.vars));
            return;
          }
          app.commit(T("flash_cash_saved"));
        }}>{T("btn_save_cash")}</Button></row>
      </stack>
    </Panel>
  );
  // the rates stand under a category's view; an account may be in another currency without one
  return Object.keys(data.categories).length ? accounts : <stack gap="md">{accounts}{ratesPanel(app)}</stack>;
};
