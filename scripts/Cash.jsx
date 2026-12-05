// scripts/Cash.jsx
//
// The cash accounts: the table (names, roles, currencies and balances) and the folded form of a new account,
// both of Accounts.jsx, which the steps of a new project use too. The emergency fund's accounts lie in their own tab
// (Emergency.jsx), so the table here is of the accounts of the cash part (`Parts.inPart`). A wallet without a category has the
// exchange rates here.

const CashView = (app) => {
  const { data } = app;
  const accounts = [accountsPanel(app, "cash"), addAccountPanel(app, "cash")];
  // the rates stand under a category's view; an account may be in another currency without one
  return <stack gap="md">{accounts}{Object.keys(data.categories).length ? null : ratesPanel(app)}</stack>;
};
