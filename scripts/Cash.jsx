// scripts/Cash.jsx
//
// The cash accounts: the table (names, roles, currencies and balances) and the folded form of a new account,
// both of Accounts.jsx, which the steps of a new project use too. A wallet without a category has the exchange
// rates here.

const CashView = (app) => {
  const { data } = app;
  const accounts = [accountsPanel(app), addAccountPanel(app)];
  // the rates stand under a category's view; an account may be in another currency without one
  return <stack gap="md">{accounts}{Object.keys(data.categories).length ? null : ratesPanel(app)}</stack>;
};
