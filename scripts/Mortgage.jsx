// scripts/Mortgage.jsx
//
// The view "Mortgage & home": the panels of the loan and the home (`loanPanels`, which the step of a new project shows too),
// one under another.

const MortgageView = (app) => <stack gap="md">{loanPanels(app)}</stack>;
