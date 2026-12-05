// scripts/Emergency.jsx
//
// The view "Emergency fund", a tab only where the project keeps the part (`Parts.kept`): the panels of the fund (Fund.jsx, which the step of
// a new project shows too), and the exchange rates where no other view has them, as an account of the fund may be in another currency.

const EmergencyView = (app) => {
  const { data } = app;
  // the rates stand under a category's view or in the cash tab; an account of the fund may be in another currency without either
  const rates = Object.keys(data.categories).length || Parts.kept(data, "cash") ? null : ratesPanel(app);
  return <stack gap="md">{emergencyPanels(app)}{rates}</stack>;
};
