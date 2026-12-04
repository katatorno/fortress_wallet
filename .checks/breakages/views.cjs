// .checks/breakages/views.cjs
//
// Deliberate faults of the views, each made in a copy of the tree and run against the walk (`.checks/walks/<walk>.cjs`, in English
// unless `lang` says another) or the suite of `.tests` which is to notice it: noticed means that walk or suite fails. The shape is
// that of `logic.cjs`; `walk` or `suite` is required, and a fault which changes nothing is marked `equivalent` (its walk then
// has to pass). A fault which writes the id of a category in quotes into a file the naming rule does not list is the rule's, so
// its `suite` is `core`.

"use strict";

const ACCOUNTS_JSX = "scripts/Accounts.jsx";
const APP_JSX = "scripts/App.jsx";
const BONDS = "scripts/core/wallet/bonds.js";
const BONDS_JSX = "scripts/Bonds.jsx";
const CASH = "scripts/core/wallet/cash.js";
const CASH_JSX = "scripts/Cash.jsx";
const CATEGORIES = "scripts/core/wallet/categories.js";
const CATEGORY_JSX = "scripts/Category.jsx";
const CHART_MATH = "scripts/core/chart-math.js";
const CHARTS_JSX = "scripts/Charts.jsx";
const DASHBOARD_JSX = "scripts/Dashboard.jsx";
const FILEDIALOG_JSX = "scripts/FileDialog.jsx";
const HOLDINGS = "scripts/core/wallet/holdings.js";
const HOLDINGS_JSX = "scripts/Holdings.jsx";
const NEWPROJECT_JSX = "scripts/NewProject.jsx";
const PRICE_HISTORY = "scripts/core/wallet/price-history.js";
const PRICEDIALOG_JSX = "scripts/PriceDialog.jsx";
const RATES = "scripts/core/wallet/rates.js";
const RATES_JSX = "scripts/Rates.jsx";
const README = "README.md";
const RULES = "scripts/core/wallet/rules.js";
const SERIES = "scripts/core/wallet/series.js";
const START = "scripts/core/wallet/start.js";
const STORE = "scripts/core/store.js";
const TRANSLATIONS = "locales/translations.toml";
const VALUATION = "scripts/core/wallet/valuation.js";
const WALLET_FILE = "scripts/core/wallet/wallet-file.js";
const WALLET_HISTORY = "scripts/core/wallet/wallet-history.js";
const XTB = "scripts/core/wallet/xtb.js";

module.exports = [
  // ---- the one table of a category and its tab (walk holdings)
  ["the quantity of an instrument with transactions is a field", HOLDINGS_JSX, "{ key: \"units\", label: T(\"col_quantity\"), type: (row) => row.fixed ? \"readonly\" : \"number\",", "{ key: \"units\", label: T(\"col_quantity\"), type: \"number\",", { walk: "holdings" }],
  ["the quantity read does not say what there was at the start", HOLDINGS_JSX, "return row.units > 0 && row.units !== row.quantity ?", "return false ?", { walk: "holdings" }],
  ["an instrument with nothing at the start has fields for its purchase", HOLDINGS_JSX, "const began = (row) => !row.fixed || row.units > 0;", "const began = () => true;", { walk: "holdings" }],
  ["the column of the euros shows the amount typed", HOLDINGS_JSX, "{ key: \"paid_eur\", label: T(\"col_paid_eur\"), type: \"readonly\", align: \"right\", fmt: (v) => v == null ? \"–\" : money(v, 2) },", "{ key: \"paid\", label: T(\"col_paid_eur\"), type: \"readonly\", align: \"right\", fmt: (v) => v == null ? \"–\" : money(v, 2) },", { walk: "holdings" }],
  ["the euros are written without their cents", HOLDINGS_JSX, "fmt: (v) => v == null ? \"–\" : money(v, 2) },", "fmt: (v) => v == null ? \"–\" : money(v, 0) },", { walk: "holdings" }],
  ["the currency paid in cannot be chosen", HOLDINGS_JSX, "{ key: \"paid_currency\", label: T(\"col_paid_currency\"), type: (row) => began(row) ? \"select\" : \"readonly\", options: currencies, fmt: dash },", "{ key: \"paid_currency\", label: T(\"col_paid_currency\"), type: \"readonly\", fmt: dash },", { walk: "holdings" }],
  ["the table has no column of the amount", HOLDINGS_JSX, "      { key: \"paid\", label: T(\"col_paid_amount\"), type: (row) => began(row) ? \"number\" : \"readonly\", min: 0, step: \"any\", width: \"7rem\", align: \"right\", fmt: dash },\n", "", { walk: "holdings" }],
  ["a metal is deleted without the confirmation", HOLDINGS_JSX, "          if(grid.rows.some(r => r.delete) && !confirm.checked) { app.say(\"warn_confirm_delete\"); return; }\n", "", { walk: "holdings" }],
  ["the table is saved by the instruments' save alone", HOLDINGS_JSX, "instrumentChange(app, () => Holdings.save(data, category, grid.rows), T(\"flash_instruments_saved\"));", "instrumentChange(app, () => Instruments.save(data, grid.rows), T(\"flash_instruments_saved\"));", { walk: "holdings" }],
  ["the sentence on the currency and the rate is gone", HOLDINGS_JSX, "        <small tone=\"note\">{T(\"holdings_paid_help\")}</small>\n", "", { walk: "holdings" }],
  ["the sentence on what the day and the amount are of is gone", HOLDINGS_JSX, "        <small tone=\"note\">{T(\"holdings_start_help\")}</small>\n", "", { walk: "holdings" }],
  ["the table has a column of the bucket with one bucket", HOLDINGS_JSX, "...(buckets.length > 1 ? [{ key: \"bucket\",", "...(buckets.length > 0 ? [{ key: \"bucket\",", { walk: "holdings" }],
  ["the price of the table is read only", HOLDINGS_JSX, "{ key: \"price\", label: T(\"col_price\"), type: \"number\", step: \"0.0001\", min: 0, width: \"6.5rem\" },", "{ key: \"price\", label: T(\"col_price\"), type: \"readonly\" },", { walk: "holdings" }],
  ["the table of the opening stock is back in the tab", CATEGORY_JSX, "      {holdingsPanel(app, category)}\n      {addInstrumentPanel(app, [category])}\n", "      {holdingsPanel(app, category)}\n      {openingPanel(app, category)}\n      {addInstrumentPanel(app, [category])}\n", { walk: "holdings" }],
  ["the panels of the buckets stand open", CATEGORY_JSX, "<Expander title={T(\"bucket_panels_title\")} icon=\"balance\">", "<Expander title={T(\"bucket_panels_title\")} icon=\"balance\" open={true}>", { walk: "holdings" }],
  ["the form of a new instrument stands open in the tab", CATEGORY_JSX, "      {holdingsPanel(app, category)}\n      {addInstrumentPanel(app, [category])}\n", "      {holdingsPanel(app, category)}\n      {addInstrumentPanel(app, [category], true)}\n", { walk: "holdings" }],
  ["the form of a new instrument stands above the table", CATEGORY_JSX, "      {holdingsPanel(app, category)}\n      {addInstrumentPanel(app, [category])}\n", "      {addInstrumentPanel(app, [category])}\n      {holdingsPanel(app, category)}\n", { walk: "holdings" }],
  ["table: the bucket is shown for one bucket as well", HOLDINGS_JSX, "...(buckets.length > 1 ? [{ key: \"bucket\"", "...(true ? [{ key: \"bucket\"", { walk: "holdings" }],
  ["table: no bucket choice", HOLDINGS_JSX, "...(buckets.length > 1 ? [{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }] : []),", "", { walk: "categories" }],
  ["table: the bucket is read only", HOLDINGS_JSX, "{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }", "{ key: \"bucket\", label: T(\"col_bucket\"), type: \"readonly\" }", { walk: "categories" }],
  ["table: no ticker", HOLDINGS_JSX, "      { key: \"ticker\", label: T(\"col_ticker\"), width: \"7rem\" },\n", "", { walk: "holdings" }],
  ["table: no price symbol", HOLDINGS_JSX, "      { key: \"price_symbol\", label: T(\"col_price_symbol\"), width: \"7rem\" },\n", "", { walk: "holdings" }],
  ["table: the quantity is never typed", HOLDINGS_JSX, "type: (row) => row.fixed ? \"readonly\" : \"number\", min: 0, step: \"any\", width: \"6rem\",", "type: \"readonly\", min: 0, step: \"any\", width: \"6rem\",", { walk: "holdings" }],
  ["table: the quantity says the start of everything", HOLDINGS_JSX, "return row.units > 0 && row.units !== row.quantity ? app.T(\"holdings_at_start\"", "return row.units > 0 ? app.T(\"holdings_at_start\"", { walk: "categories" }],
  ["table: the start of one with no opening quantity is said", HOLDINGS_JSX, "return row.units > 0 && row.units !== row.quantity ?", "return row.units !== row.quantity ?", { walk: "holdings" }],
  ["table: the unit is not shown", HOLDINGS_JSX, "      { key: \"unit\", label: T(\"col_unit\"), width: \"3.5rem\" },\n", "", { walk: "holdings" }],
  ["table: the day of a traded one is typed", HOLDINGS_JSX, "type: (row) => began(row) ? \"date\" : \"readonly\", fmt: dash },", "type: \"date\", fmt: dash },", { walk: "holdings" }],
  ["table: the day is never typed", HOLDINGS_JSX, "type: (row) => began(row) ? \"date\" : \"readonly\", fmt: dash },", "type: \"readonly\", fmt: dash },", { walk: "holdings" }],
  ["table: the amount of a traded one is typed", HOLDINGS_JSX, "type: (row) => began(row) ? \"number\" : \"readonly\", min: 0, step: \"any\", width: \"7rem\", align: \"right\", fmt: dash },", "type: \"number\", min: 0, step: \"any\", width: \"7rem\", align: \"right\", fmt: dash },", { walk: "holdings" }],
  ["table: the currency of a traded one is chosen", HOLDINGS_JSX, "type: (row) => began(row) ? \"select\" : \"readonly\", options: currencies, fmt: dash },", "type: \"select\", options: currencies, fmt: dash },", { walk: "holdings" }],
  ["table: the currency of the purchase is read only", HOLDINGS_JSX, "type: (row) => began(row) ? \"select\" : \"readonly\", options: currencies, fmt: dash },", "type: \"readonly\", options: currencies, fmt: dash },", { walk: "holdings" }],
  ["table: the currency of the purchase has no dash", HOLDINGS_JSX, "type: (row) => began(row) ? \"select\" : \"readonly\", options: currencies, fmt: dash },", "type: (row) => began(row) ? \"select\" : \"readonly\", options: currencies },", { walk: "holdings" }],
  ["table: began is when there are transactions", HOLDINGS_JSX, "const began = (row) => !row.fixed || row.units > 0;", "const began = (row) => !row.fixed;", { walk: "holdings" }],
  ["table: began is always", HOLDINGS_JSX, "const began = (row) => !row.fixed || row.units > 0;", "const began = (row) => true;", { walk: "holdings" }],
  ["table: the dash is a hyphen", HOLDINGS_JSX, "const dash = () => \"–\";", "const dash = () => \"-\";", { walk: "holdings" }],
  ["table: the amount in euros has no unit", HOLDINGS_JSX, "fmt: (v) => v == null ? \"–\" : money(v, 2) },", "fmt: (v) => v == null ? \"–\" : String(v) },", { walk: "holdings" }],
  ["table: the amount in euros is without a dash", HOLDINGS_JSX, "fmt: (v) => v == null ? \"–\" : money(v, 2) },", "fmt: (v) => money(v ?? 0, 2) },", { walk: "holdings" }],
  ["table: no amount in euros", HOLDINGS_JSX, "      { key: \"paid_eur\", label: T(\"col_paid_eur\"), type: \"readonly\", align: \"right\", fmt: (v) => v == null ? \"–\" : money(v, 2) },\n", "", { walk: "holdings" }],
  ["table: the price is read only", HOLDINGS_JSX, "{ key: \"price\", label: T(\"col_price\"), type: \"number\", step: \"0.0001\", min: 0, width: \"6.5rem\" },", "{ key: \"price\", label: T(\"col_price\"), type: \"readonly\", step: \"0.0001\", min: 0, width: \"6.5rem\" },", { walk: "holdings" }],
  ["table: the currency of the price is read only", HOLDINGS_JSX, "{ key: \"currency\", label: T(\"col_currency\"), type: \"select\", options: currencies },", "{ key: \"currency\", label: T(\"col_currency\"), type: \"readonly\", options: currencies },", { walk: "holdings" }],
  ["table: the worth is typed", HOLDINGS_JSX, "{ key: \"value_eur\", label: T(\"col_value_eur\"), type: \"readonly\", align: \"right\", fmt: (v) => money(v, 2) },", "{ key: \"value_eur\", label: T(\"col_value_eur\"), type: \"number\", align: \"right\", fmt: (v) => money(v, 2) },", { walk: "categories" }],
  ["table: the alert is shown of every category", HOLDINGS_JSX, "...(alerts ? [{ key: \"alert_price\"", "...(true ? [{ key: \"alert_price\"", { walk: "categories" }],
  ["table: the alert is never shown", HOLDINGS_JSX, "...(alerts ? [{ key: \"alert_price\"", "...(false ? [{ key: \"alert_price\"", { walk: "holdings" }],
  ["table: no day of the price", HOLDINGS_JSX, "      { key: \"price_updated\", label: T(\"col_price_date\"), type: \"readonly\", fmt: (v) => v ? Dates.dayMonthYear(v) : \"–\" },\n", "", { walk: "holdings" }],
  ["table: no deleting", HOLDINGS_JSX, "      { key: \"delete\", label: T(\"col_delete\"), type: \"check\" },\n", "", { walk: "holdings" }],
  ["table: deleting needs no confirmation", HOLDINGS_JSX, "if(grid.rows.some(r => r.delete) && !confirm.checked) { app.say(\"warn_confirm_delete\"); return; }", "", { walk: "holdings" }],
  ["table: the confirmation is not asked for", HOLDINGS_JSX, "        {confirm}\n", "", { walk: "holdings" }],
  ["table: the currency of the purchase is not sent", HOLDINGS_JSX, "Holdings.save(data, category, grid.rows)", "Holdings.save(data, category, grid.rows.map(r => ({ ...r, paid_currency: undefined })))", { walk: "holdings" }],
  ["table: the save is told nothing", HOLDINGS_JSX, "T(\"flash_instruments_saved\"))", "null)", { walk: "holdings" }],
  ["table: no sentence of the alert", HOLDINGS_JSX, "        {alerts ? <small tone=\"note\">{T(\"alert_help\")}</small> : null}\n", "", { walk: "categories" }],
  ["table: no sentence of the move", HOLDINGS_JSX, "        {buckets.length > 1 ? <small tone=\"note\">{T(\"move_help\")}</small> : null}\n", "", { walk: "categories" }],
  ["table: no sentence of the symbol", HOLDINGS_JSX, "        <small tone=\"note\">{T(\"price_symbol_help\")}</small>\n", "", { walk: "categories" }],
  ["table: the empty category says nothing", HOLDINGS_JSX, "<Empty icon=\"table_rows\" description={T(\"bucket_empty\")} />", "null", { walk: "categories" }],
  ["tab: the table is above the panel of what was put in", CATEGORY_JSX, "      {portfolioPanel(app, category)}\n      {holdingsPanel(app, category)}", "      {holdingsPanel(app, category)}\n      {portfolioPanel(app, category)}", { walk: "categories" }],
  ["tab: no panel of what was put in", CATEGORY_JSX, "      {portfolioPanel(app, category)}\n      {holdingsPanel(app, category)}", "      {holdingsPanel(app, category)}", { walk: "categories" }],
  ["tab: the panel of what was put in is above the button", CATEGORY_JSX, "      {pricesButton(app, category)}\n      {portfolioPanel(app, category)}", "      {portfolioPanel(app, category)}\n      {pricesButton(app, category)}", { walk: "categories" }],
  ["tab: the form of a new instrument is gone", CATEGORY_JSX, "      {addInstrumentPanel(app, [category])}\n", "", { walk: "holdings" }],
  ["tab: the buckets' panels are not under a heading", CATEGORY_JSX, "        ? <Expander title={T(\"bucket_panels_title\")} icon=\"balance\">\n          <stack gap=\"md\">{held.map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />)}</stack>\n        </Expander>", "        ? <stack gap=\"md\">{held.map(b => <BucketPanel app={app} positions={pos} bucket={b} footer={targetEditor(app, b)} />)}</stack>", { walk: "holdings" }],
  ["tab: the panels of the buckets with nothing in them", CATEGORY_JSX, "const held = Buckets.of(app.data, category).filter(b => pos.some(p => p.bucket === b));", "const held = Buckets.of(app.data, category);", { walk: "categories" }],
  ["tab: no panels of the buckets at all", CATEGORY_JSX, "      {held.length\n        ?", "      {false\n        ?", { walk: "holdings" }],
  ["tab: no rates", CATEGORY_JSX, "      {ratesPanel(app)}\n    </stack>\n  );\n};", "    </stack>\n  );\n};", { walk: "holdings" }],
  ["tab: no button of prices", CATEGORY_JSX, "    <stack gap=\"md\">\n      {pricesButton(app, category)}\n      {portfolioPanel", "    <stack gap=\"md\">\n      {portfolioPanel", { walk: "categories" }],
  ["tab: the tab of the bonds is the common one", CATEGORY_JSX, "if(category === \"bonds\") return _bondsTab(app, category);", "", { walk: "categories" }],

  // ---- the bonds' tab, and the axes of the charts (walk bonds)
  ["a bond with a fixed rate always says that period 1 lacks it", BONDS_JSX, "const lacks = fixed ? r.missing.slice(0, 1) : r.missing;", "const lacks = fixed ? [1] : r.missing;", { walk: "bonds" }],
  ["an instrument not in zlotys is sent for a kind again", BONDS_JSX, "  if(r.currency !== \"PLN\") return <Note level=\"info\">{T(\"bond_details_not_pln\")}</Note>; // no kind, no rates: its price is typed\n", "", { walk: "bonds" }],
  ["a currency with no known cost shows its zeros", BONDS_JSX, ": noCost ? <Empty icon=\"show_chart\" description={T(\"bond_history_no_cost\")} />", ": false ? <Empty icon=\"show_chart\" description={T(\"bond_history_no_cost\")} />", { walk: "bonds" }],
  ["a bond's name is read only", BONDS_JSX, "      { key: \"name\", label: T(\"col_name\"), width: \"11rem\" },\n      ...(buckets.length > 1 ? [{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }] : []),\n      { key: \"kind\"", "      { key: \"name\", label: T(\"col_name\"), type: \"readonly\" },\n      ...(buckets.length > 1 ? [{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }] : []),\n      { key: \"kind\"", { walk: "bonds" }],
  ["the ticks of an axis are written as whole thousands again", CHARTS_JSX, "return (v) => I18N.number(lang, v / unit, decimals) + mark + (euro ? \" €\" : \"\");", "return (v) => (Math.abs(v) >= 1e3 ? I18N.number(lang, v / 1e3, 0) + \"k\" : I18N.number(lang, v, 0)) + (euro ? \" €\" : \"\");", { walk: "bonds" }],
  ["the bonds' chart draws what was put in as a line drawn through", BONDS_JSX, "{ name: T(\"legend_invested\"), cls: \"cn\", dash: true, points: days.map(d => [d.date, d.invested]) },", "{ name: T(\"legend_invested\"), cls: \"cn\", points: days.map(d => [d.date, d.invested]) },", { walk: "bonds" }],
  ["the first number at the top is the worth", BONDS_JSX, "value={amount(last.invested)} help=", "value={amount(last.value)} help=", { walk: "bonds" }],
  ["the second number at the top is what was put in", BONDS_JSX, "<Metric label={T(\"legend_value\")} value={amount(last.value)} />", "<Metric label={T(\"legend_value\")} value={amount(last.invested)} />", { walk: "bonds" }],
  ["the gain at the top is a dash", BONDS_JSX, "value={_bondGain(app, sum.gain, sum.cost, sum.currency)}", "value={\"–\"}", { walk: "bonds" }],
  ["the bonds' chart has no choice of dates", BONDS_JSX, "<RangeChart app={app} id={`bond-history:${sum.currency}`} money={amount} series={[", "<LineChart lang={app.L} money={amount} series={[", { walk: "bonds" }],
  ["the bonds' chart writes its amounts as euros", BONDS_JSX, "id={`bond-history:${sum.currency}`} money={amount} series={[", "id={`bond-history:${sum.currency}`} series={[", { walk: "bonds" }],
  ["a currency with no history says nothing", BONDS_JSX, "{!last ? <Empty icon=\"show_chart\" description={T(\"bond_history_empty\")} />", "{!last ? null", { walk: "bonds" }],
  ["the range chart does not pass on how amounts are written", CHARTS_JSX, "zoom={range !== \"all\"} money={money}", "zoom={range !== \"all\"}", { walk: "bonds" }],
  ["the legend's mark of a dashed line is drawn through", "styles/app.css", /\.chart-swatch \.chart-dash \{ stroke-dasharray: 3 2; \}[^\n]*\n/, "", { walk: "bonds" }],
  ["the price of a counted bond is a field to type", BONDS_JSX, "{ key: \"price\", label: T(\"col_price\"), type: (row) => row.counted ? \"readonly\" : \"number\", min: 0,", "{ key: \"price\", label: T(\"col_price\"), type: \"number\", min: 0,", { walk: "bonds" }],
  ["the kind is to choose for a bond in any currency", BONDS_JSX, "type: (row) => row.currency === \"PLN\" ? \"select\" : \"readonly\", options: _kindOptions(app, true)", "type: \"select\", options: _kindOptions(app, true)", { walk: "bonds" }],
  ["the kind of a bond cannot be taken away", BONDS_JSX, "options: _kindOptions(app, true), fmt: () => \"–\" },", "options: _kindOptions(app, false), fmt: () => \"–\" },", { walk: "bonds" }],
  ["a bond is deleted without the confirmation", BONDS_JSX, "          if(grid.rows.some(r => r.delete) && !confirm.checked) { app.say(\"warn_confirm_delete\"); return; }\n", "", { walk: "bonds" }],
  ["the table has no way to delete", BONDS_JSX, "      { key: \"delete\", label: T(\"col_delete\"), type: \"check\" },\n", "", { walk: "bonds" }],
  ["the sums under the table are gone", BONDS_JSX, "        {totals}\n", "", { walk: "bonds" }],
  ["the sums show the worth for the cost", BONDS_JSX, "...sums.map(s => [s.currency, none(s) ? \"–\" : _bondAmount(data, s.cost, s.currency),", "...sums.map(s => [s.currency, none(s) ? \"–\" : _bondAmount(data, s.value, s.currency),", { walk: "bonds" }],
  ["nothing says how many bonds are counted", BONDS_JSX, "        {counted ? <small tone=\"note\">{T(\"bonds_counted\", { count: counted })}</small> : null}\n", "", { walk: "bonds" }],
  ["the table shows the cost in the column of the worth", BONDS_JSX, "{ key: \"value\", label: T(\"col_value\"), type: \"readonly\", align: \"right\", fmt: amount },\n      { key: \"gain\",", "{ key: \"cost\", label: T(\"col_value\"), type: \"readonly\", align: \"right\", fmt: amount },\n      { key: \"gain\",", { walk: "bonds" }],
  ["the details of every bond are shown from the start", BONDS_JSX, "show(_bondsShown.has(r.id));", "show(true);", { walk: "bonds" }],
  ["the details do not stay shown after a save", BONDS_JSX, "onChange={(on) => { if(on) _bondsShown.add(r.id); else _bondsShown.delete(r.id); show(on); }} />", "onChange={(on) => { show(on); }} />", { walk: "bonds" }],
  ["the switch is set from the start", BONDS_JSX, "<Checkbox label={T(\"btn_show_details\")} checked={_bondsShown.has(r.id)}", "<Checkbox label={T(\"btn_show_details\")} checked={true}", { walk: "bonds" }],
  ["saving the rates forgets those of the periods to come", BONDS_JSX, ": [...grid.rows.map(p => p.rate), ...r.rates.slice(r.periods.length)];", ": grid.rows.map(p => p.rate);", { walk: "bonds" }],
  ["no sentence about the periods which lack a rate", BONDS_JSX, "      {lacks.length ? <Note level=\"info\">{T(r.counted ? \"bond_rates_missing\" : \"bond_rates_none\", { periods: lacks.join(\", \") })}</Note> : null}\n", "", { walk: "bonds" }],
  ["the sentence about missing rates always says the typed price holds", BONDS_JSX, "T(r.counted ? \"bond_rates_missing\" : \"bond_rates_none\", {", "T(\"bond_rates_none\", {", { walk: "bonds" }],
  ["the sentence names every period begun as lacking a rate", BONDS_JSX, "{ periods: lacks.join(\", \") }", "{ periods: r.periods.map(p => p.n).join(\", \") }", { walk: "bonds" }],
  ["no sentence that the interest is paid out", BONDS_JSX, "      {pays ? <small tone=\"note\">{T(\"bond_pays_note\")}</small> : null}\n", "", { walk: "bonds" }],
  ["every kind is said to pay its interest out", BONDS_JSX, "{pays ? <small tone=\"note\">{T(\"bond_pays_note\")}</small> : null}", "{<small tone=\"note\">{T(\"bond_pays_note\")}</small>}", { walk: "bonds" }],
  ["the sentences of what is missing are swapped", BONDS_JSX, "T(r.kind ? \"bond_details_no_day\" : r.bought ? \"bond_details_no_kind\" : \"bond_details_no_both\")", "T(r.kind ? \"bond_details_no_kind\" : r.bought ? \"bond_details_no_day\" : \"bond_details_no_both\")", { walk: "categories" }],
  ["a kind with a fixed rate has a field in every period", BONDS_JSX, "type: fixed ? \"readonly\" : \"number\", min: 0, max: 100, step: \"0.01\"", "type: \"number\", min: 0, max: 100, step: \"0.01\"", { walk: "bonds" }],
  ["a kind with a fixed rate has no field for it", BONDS_JSX, "      {fixed ? formRow(T(\"field_bond_rate_fixed\"), one) : null}\n", "", { walk: "bonds" }],
  ["the running period is not marked", BONDS_JSX, "fmt: (v, p) => Dates.dayMonthYear(v) + (p.running ? \" ·\" : \"\") },", "fmt: (v) => Dates.dayMonthYear(v) },", { walk: "bonds" }],
  ["what a period earned shows its worth", BONDS_JSX, "{ key: \"earned\", label: T(\"col_earned\"), type: \"readonly\", align: \"right\", fmt: amount },", "{ key: \"value\", label: T(\"col_earned\"), type: \"readonly\", align: \"right\", fmt: amount },", { walk: "bonds" }],
  ["saving the rates says nothing", BONDS_JSX, "if(app.attempt(() => Bonds.saveRates(data, r.id, typed()))) app.commit(T(\"flash_rates_saved\", { name: r.name }));", "if(app.attempt(() => Bonds.saveRates(data, r.id, typed()))) app.commit(null);", { walk: "bonds" }],
  ["the rates of a fixed kind are read from the table, not from its field", BONDS_JSX, "const typed = () => fixed ? [one.value] :", "const typed = () => false ? [one.value] :", { walk: "bonds" }],
  ["the form takes the amount for the units", BONDS_JSX, "units: f.units.value,\n            amount: f.amount.value,", "units: f.amount.value,\n            amount: f.units.value,", { walk: "bonds" }],
  ["the form adds an EDO whatever is chosen", BONDS_JSX, "made = Bonds.add(data, { kind: f.kind.value,", "made = Bonds.add(data, { kind: \"EDO\",", { walk: "bonds" }],
  ["the form buys today whatever the day", BONDS_JSX, "bought: f.bought.value, units:", "bought: Dates.today(), units:", { walk: "bonds" }],
  ["the sentence under the kind does not follow the choice", BONDS_JSX, "onChange={(kind) => { help.textContent = T(_KIND_TEXTS[kind].help); }}", "onChange={() => {}}", { walk: "bonds" }],
  ["the kinds are offered by their letters alone", BONDS_JSX, ".map(kind => [kind, app.T(_KIND_TEXTS[kind].name)])];", ".map(kind => [kind, kind])];", { walk: "bonds" }],
  ["TOS is described as EDO", BONDS_JSX, "TOS: { name: \"bond_kind_tos\", help: \"bond_kind_tos_help\" },", "TOS: { name: \"bond_kind_tos\", help: \"bond_kind_edo_help\" },", { walk: "bonds" }],
  ["the form offers yesterday as the day", BONDS_JSX, "bought: <DatePicker format=\"%Y-%m-%d\" value={Dates.today()} />,", "bought: <DatePicker format=\"%Y-%m-%d\" value={Dates.addDays(Dates.today(), -1)} />,", { walk: "bonds" }],
  ["the form says another thing after adding", BONDS_JSX, "app.commit([T(\"flash_bond_added\", { name: made.name }),", "app.commit([T(\"flash_bonds_saved\"),", { walk: "bonds" }],
  ["the form offers TOS first", BONDS_JSX, "kind: <Select value=\"EDO\" onChange=", "kind: <Select value=\"TOS\" onChange=", { walk: "bonds" }],
  ["the way to the prices stands above the history", CATEGORY_JSX, "      {bondHistoryPanels(app)}\n      {pricesButton(app, category)}\n", "      {pricesButton(app, category)}\n      {bondHistoryPanels(app)}\n", { walk: "bonds" }],
  ["the folded table lists every instrument of the bonds", CATEGORY_JSX, "{instrumentPanels(app, [category], (p) => Series.known(p).kind === null)}", "{instrumentPanels(app, [category])}", { walk: "bonds" }],
  ["the instruments which are no retail bonds stand open", CATEGORY_JSX, "<Expander title={T(\"bond_other_title\")} icon=\"table_rows\">", "<Expander title={T(\"bond_other_title\")} icon=\"table_rows\" open={true}>", { walk: "bonds" }],
  ["the periods stand above the table", CATEGORY_JSX, "      {bondsPanel(app, category)}\n      {bondDetailsPanel(app)}\n", "      {bondDetailsPanel(app)}\n      {bondsPanel(app, category)}\n", { walk: "bonds" }],
  ["the tab has no form of a new bond", CATEGORY_JSX, "      {addBondPanel(app, category)}\n", "", { walk: "bonds" }],
  ["the form of a new bond stands open in the tab", CATEGORY_JSX, "{addBondPanel(app, category)}", "{addBondPanel(app, category, true)}", { walk: "bonds" }],
  ["bonds: the sentence of no known cost is gone", BONDS_JSX, "          : noCost ? <Empty icon=\"show_chart\" description={T(\"bond_history_no_cost\")} />\n", "", { walk: "bonds" }],
  ["bonds: no cost known shows the numbers", BONDS_JSX, "const noCost = sum.unknown === list.filter(r => r.currency === sum.currency).length;", "const noCost = false;", { walk: "bonds" }],
  ["bonds: no cost known when only some lack it", BONDS_JSX, "const noCost = sum.unknown === list.filter(r => r.currency === sum.currency).length;", "const noCost = sum.unknown > 0;", { walk: "categories" }],
  ["bonds: the sentence of the partial lack is gone", BONDS_JSX, "            {sum.unknown ? <small tone=\"note\">{T(\"bond_history_partial\", { count: sum.unknown })}</small> : null}\n", "", { walk: "categories" }],
  ["bonds: the sentence of the partial lack has no count", BONDS_JSX, "T(\"bond_history_partial\", { count: sum.unknown })", "T(\"bond_history_partial\", { count: 0 })", { walk: "categories" }],
  ["bonds: a fixed rate says it lacks the rest", BONDS_JSX, "const lacks = fixed ? r.missing.slice(0, 1) : r.missing;", "const lacks = r.missing;", { walk: "bonds" }],
  ["bonds: a fixed rate never lacks one", BONDS_JSX, "const lacks = fixed ? r.missing.slice(0, 1) : r.missing;", "const lacks = fixed ? [] : r.missing;", { walk: "bonds" }],
  ["bonds: the sentence of a bond not in zlotys is gone", BONDS_JSX, "if(r.currency !== \"PLN\") return <Note level=\"info\">{T(\"bond_details_not_pln\")}</Note>;", "if(false) return null;", { walk: "bonds" }],
  ["bonds: the name is read only", BONDS_JSX, "{ key: \"name\", label: T(\"col_name\"), width: \"11rem\" },", "{ key: \"name\", label: T(\"col_name\"), type: \"readonly\", width: \"11rem\" },", { walk: "bonds" }],
  ["bonds: the bucket is shown for one bucket", BONDS_JSX, "      ...(buckets.length > 1 ? [{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }] : []),\n      { key: \"kind\"", "      ...(true ? [{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }] : []),\n      { key: \"kind\"", { walk: "bonds" }],
  ["bonds: the bucket is not in the rows", BONDS_JSX, "rows={list.map(r => ({ ...r, bucket: bucketOf[r.id], delete: false }))}", "rows={list.map(r => ({ ...r, delete: false }))}", { walk: "categories" }],
  ["bonds: the bucket is read only", BONDS_JSX, "{ key: \"bucket\", label: T(\"col_bucket\"), type: \"select\", options: buckets.map(b => [b, b]) }] : []),\n      { key: \"kind\"", "{ key: \"bucket\", label: T(\"col_bucket\"), type: \"readonly\" }] : []),\n      { key: \"kind\"", { walk: "categories" }],

  // ---- the steps of a new project and the Project window (walk project)
  ["new project: the step of the metals alone has the table", NEWPROJECT_JSX, ": [addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]", ": [addInstrumentPanel(app, [category], true), category === \"metals\" ? holdingsPanel(app, category) : null]", { walk: "project", equivalent: "the only category whose step takes this branch is the metals (the equities and the bonds have panels of their own, and a category the app does not know has no step), so the condition is always true" }],
  ["the metals' step of a new project has the two old tables", NEWPROJECT_JSX, ": [addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]}", ": [addInstrumentPanel(app, [category], true), instrumentTable(app, [category]), openingPanel(app, category)]}", { walk: "project" }],
  ["the bonds' step has the general form and table again", NEWPROJECT_JSX, "bonds: { panels: (app, category) => [addBondPanel(app, category, true), bondsPanel(app, category), bondDetailsPanel(app)], help: \"new_bonds_help\" },", "bonds: { help: \"new_bonds_help\" },", { walk: "project" }],
  ["the equities' step does not list their instruments", NEWPROJECT_JSX, "panels: (app, category) => [addInstrumentPanel(app, [category], true), instrumentTable(app, [category]), openingPanel(app, category)],", "panels: (app, category) => [addInstrumentPanel(app, [category], true), openingPanel(app, category)],", { walk: "project" }],
  ["Next of the first step leaves the categories as they were", NEWPROJECT_JSX, "  if(!app.attempt(() => { changed = Start.keep(data, kept); })) return;\n", "", { walk: "project" }],
  ["a refused choice goes on to the next step", NEWPROJECT_JSX, "if(!app.attempt(() => { changed = Start.keep(data, kept); })) return;", "app.attempt(() => { changed = Start.keep(data, kept); });", { walk: "project" }],
  ["the page is not built again after the categories change", NEWPROJECT_JSX, "  if(changed) app.commit(null, { rebuild: true });\n  else app.refresh();", "  app.refresh();", { walk: "project" }],
  ["the form of a new bond is folded in the step", NEWPROJECT_JSX, "addBondPanel(app, category, true), bondsPanel(app, category)", "addBondPanel(app, category), bondsPanel(app, category)", { walk: "project" }],
  ["the bonds' step has no details", NEWPROJECT_JSX, ", bondsPanel(app, category), bondDetailsPanel(app)], help:", ", bondsPanel(app, category)], help:", { walk: "project" }],
  ["the choice of the first step is the wallet's whatever is ticked", NEWPROJECT_JSX, "const kept = Categories.ids.filter(c => (_newKept ?? Object.keys(data.categories)).includes(c));", "const kept = Categories.ids.filter(c => Object.keys(data.categories).includes(c));", { walk: "project" }],
  ["the step of the shares shows no import", NEWPROJECT_JSX, "      importPanel(app, true),\n", "", { walk: "project" }],
  ["the import in the step is folded", NEWPROJECT_JSX, "importPanel(app, true),", "importPanel(app),", { walk: "project" }],
  ["the steps list every known category, kept or not", NEWPROJECT_JSX, "[\"hello\", ...Categories.ids.filter(c => Object.hasOwn(data.categories, c)), \"accounts\", \"done\"]", "[\"hello\", ...Categories.ids, \"accounts\", \"done\"]", { walk: "project" }],
  ["the accounts come before the categories", NEWPROJECT_JSX, "[\"hello\", ...Categories.ids.filter(c => Object.hasOwn(data.categories, c)), \"accounts\", \"done\"]", "[\"hello\", \"accounts\", ...Categories.ids.filter(c => Object.hasOwn(data.categories, c)), \"done\"]", { walk: "project" }],
  ["the new wallet is in English whatever the page", FILEDIALOG_JSX, "fresh = Start.fresh(app.L, []);", "fresh = Start.fresh(\"en\", []);", { walk: "project", lang: "pl" }],
  ["a second project starts where the first ended", NEWPROJECT_JSX, "if(source !== _newSource) { _newSource = source; _newStep = \"hello\"; _newKept = null; }", "if(source !== _newSource) { _newSource = source; }", { walk: "project" }],
  ["Back is offered at the first step", NEWPROJECT_JSX, "{at > 0 ? <Button icon=\"arrow_back\"", "{at >= 0 ? <Button icon=\"arrow_back\"", { walk: "project" }],
  ["Next is offered at the last step", NEWPROJECT_JSX, "{at < steps.length - 1 ? <Button variant=\"primary\" icon=\"arrow_forward\"", "{at < steps.length ? <Button variant=\"primary\" icon=\"arrow_forward\"", { walk: "project" }],
  ["the step line counts from 0", NEWPROJECT_JSX, "T(\"new_step_of\", { step: at + 1, total: steps.length })", "T(\"new_step_of\", { step: at, total: steps.length })", { walk: "project" }],
  ["the budget of the step shows every setting and no save", NEWPROJECT_JSX, "budgetPanel(app, settingsFields(app), [\"emergency\", \"expenses\", \"income\"])", "budgetPanel(app, settingsFields(app))", { walk: "project" }],
  ["the step of the accounts has no form of a new currency", NEWPROJECT_JSX, "      {addCurrencyPanel(app, true)}\n", "", { walk: "project" }],
  ["the form of a new account in the step is folded", NEWPROJECT_JSX, "{addAccountPanel(app, true)}", "{addAccountPanel(app)}", { walk: "project" }],
  ["the step of the accounts has no table of the accounts", NEWPROJECT_JSX, "      {accountsPanel(app)}\n", "", { walk: "project" }],
  ["Done counts the transactions for the accounts", NEWPROJECT_JSX, "T(\"new_done_accounts\", { count: held.accounts })", "T(\"new_done_accounts\", { count: held.transactions })", { walk: "project" }],
  ["Done shows a net worth of 0", NEWPROJECT_JSX, "<strong>{money(held.net_worth)}</strong>", "<strong>{money(0)}</strong>", { walk: "project" }],
  ["Done lists no instruments by category", NEWPROJECT_JSX, "{held.categories.length\n", "{false\n", { walk: "project" }],
  ["Save as a file only downloads", NEWPROJECT_JSX, "onClick={() => saveProjectAs(app)}>{T(\"btn_save_as_file\")}", "onClick={() => downloadProject(app)}>{T(\"btn_save_as_file\")}", { walk: "project" }],
  ["Download saves as a file", NEWPROJECT_JSX, "onClick={() => downloadProject(app)}>{T(\"btn_download_file\")}", "onClick={() => saveProjectAs(app)}>{T(\"btn_download_file\")}", { walk: "project" }],
  ["the page's theme is not kept in the wallet of a new project", FILEDIALOG_JSX, "    fresh.settings.theme = Theme.choice();\n", "", { walk: "categories" }],
  ["the switches are labelled with the categories' ids", NEWPROJECT_JSX, "<Checkbox label={Texts.categoryLabel(data, c)}", "<Checkbox label={c}", { walk: "project" }],
  ["the switches are drawn set whatever was chosen", NEWPROJECT_JSX, "checked={_newKept.includes(c)}", "checked={true}", { walk: "project" }],
  ["a switch set is not remembered", NEWPROJECT_JSX, "onChange={(on) => { _newKept = on ? [...new Set([..._newKept, c])] : _newKept.filter(x => x !== c); }}", "onChange={() => {}}", { walk: "project" }],
  ["the first step has no choice of the language", NEWPROJECT_JSX, "          {formRow(T(\"set_language\"), languageSelect(app))}\n", "", { walk: "project" }],
  ["the view New project stays in the rail of a saved file", APP_JSX, "...(Store.state().source.kind === \"new\" ? [{ key: \"new\"", "...(Store.state().source.kind !== \"example\" ? [{ key: \"new\"", { walk: "project" }],
  ["a project just begun opens at the dashboard", APP_JSX, "  if(source.kind === \"new\" && source !== _appSource) current = \"new\"; // a project just begun starts at its steps\n", "", { walk: "project" }],
  ["a new project is called a file without a name", APP_JSX, ": st.source.kind === \"new\" ? T(\"source_new\") : T(\"source_local\", { name: st.source.name });", ": T(\"source_local\", { name: st.source.name });", { walk: "project" }],
  ["New project opens a wallet with every category", FILEDIALOG_JSX, "fresh = Start.fresh(app.L, []);", "fresh = Start.fresh(app.L);", { walk: "project" }],
  ["New project does not ask over unsaved changes", FILEDIALOG_JSX, "onClick={() => guarded(newProject)}", "onClick={() => { if(newProject() !== false) { modal.close(); app.reload(); } }}", { walk: "project" }],
  ["the ways in stand in another order", FILEDIALOG_JSX, "<Button icon=\"folder_open\" onClick={() => guarded(() => Store.openLocal())}>{T(\"btn_open_local\")}</Button>\n        <Button icon=\"create_new_folder\" onClick={() => guarded(newProject)}>{T(\"btn_new_project\")}</Button>", "<Button icon=\"create_new_folder\" onClick={() => guarded(newProject)}>{T(\"btn_new_project\")}</Button>\n        <Button icon=\"folder_open\" onClick={() => guarded(() => Store.openLocal())}>{T(\"btn_open_local\")}</Button>", { walk: "project" }],
  ["the ways in stand under the state of the save", FILEDIALOG_JSX, "      entries(),\n      <Note level={st.status === \"saved\" ? \"ok\" : \"warn\"} title={app.sourceText(st)}>{T(STATUS_KEYS[st.status])}</Note>,\n      localPanel(),\n", "      <Note level={st.status === \"saved\" ? \"ok\" : \"warn\"} title={app.sourceText(st)}>{T(STATUS_KEYS[st.status])}</Note>,\n      localPanel(),\n      entries(),\n", { walk: "project" }],
  ["the ways in stand one under another", FILEDIALOG_JSX, "      <row gap=\"sm\">\n        <Button icon=\"folder_open\"", "      <stack gap=\"sm\">\n        <Button icon=\"folder_open\"", { walk: "project" }],
  ["saved as a file, the page is not built again", FILEDIALOG_JSX, "  if(Store.state().source.kind !== was) app.reload();\n", "", { walk: "project" }],
  ["Save as a file says nothing", FILEDIALOG_JSX, "  Alert.ok(app.T(\"flash_saved\"));\n  if(Store.state()", "  if(Store.state()", { walk: "project" }],
  ["a save given up is said to be saved", FILEDIALOG_JSX, "    if(!(await Store.saveAsLocal())) return false;", "    await Store.saveAsLocal();", { walk: "project" }],
  ["the download says nothing", FILEDIALOG_JSX, "  Store.download();\n  Alert.ok(app.T(\"flash_downloaded\"));", "  Store.download();", { walk: "project" }],
  ["a new account is not committed", ACCOUNTS_JSX, "            app.commit(T(\"flash_account_added\", { name }));\n", "", { walk: "project" }],
  ["the form of an account ignores the currency chosen", ACCOUNTS_JSX, "currency: f.currency.value, amount: f.amount.value }", "amount: f.amount.value }", { walk: "project" }],
  ["the form of an account ignores the balance", ACCOUNTS_JSX, "currency: f.currency.value, amount: f.amount.value }", "currency: f.currency.value }", { walk: "project" }],
  ["the form of an account ignores the role", ACCOUNTS_JSX, "name: f.name.value, role: f.role.value,", "name: f.name.value,", { walk: "project" }],
  ["the word of a new account names it as typed, with its spaces", ACCOUNTS_JSX, "const name = String(f.name.value ?? \"\").trim();", "const name = String(f.name.value ?? \"\");", { walk: "project" }],
  ["a new account is made outside attempt", ACCOUNTS_JSX, "if(app.attempt(() => Cash.open(data, { name: f.name.value, role: f.role.value, currency: f.currency.value, amount: f.amount.value }))) {", "let made = null;\n          try { made = Cash.open(data, { name: f.name.value, role: f.role.value, currency: f.currency.value, amount: f.amount.value }); } catch(e) { made = null; }\n          if(made) {", { walk: "project" }],
  ["the form of an account in the cash tab is open", CASH_JSX, "const accounts = [accountsPanel(app), addAccountPanel(app)];", "const accounts = [accountsPanel(app), addAccountPanel(app, true)];", { walk: "project" }],
  ["the cash tab has no form of a new account", CASH_JSX, "const accounts = [accountsPanel(app), addAccountPanel(app)];", "const accounts = [accountsPanel(app)];", { walk: "project" }],
  ["the code typed for a currency is not trimmed", RATES_JSX, "Rates.add(data, String(f.code.value ?? \"\").trim(), f.rate.value)", "Rates.add(data, String(f.code.value ?? \"\"), f.rate.value)", { walk: "project" }],
  ["a new currency is not committed", RATES_JSX, "})) app.commit(T(\"flash_currency_added\", { currency: added }));", "})) app.refresh();", { walk: "project" }],
  ["the rates panel has no form of a new currency", RATES_JSX, "        {addCurrencyPanel(app)}\n", "", { walk: "project" }],
  ["the word of a new currency names the code as typed", RATES_JSX, "T(\"flash_currency_added\", { currency: added })", "T(\"flash_currency_added\", { currency: String(f.code.value) })", { walk: "project" }],
  ["the form of a currency in the rates panel is open", RATES_JSX, "        {addCurrencyPanel(app)}\n", "        {addCurrencyPanel(app, true)}\n", { walk: "project" }],
  ["the budget's own save saves nothing", "scripts/Basics.jsx", "if(app.attempt(() => Settings.save(app.data, { settings }))) app.commit(T(\"flash_settings_saved\"));", "app.commit(T(\"flash_settings_saved\"));", { walk: "project" }],
  ["the budget's own save writes the income into the expenses", "scripts/Basics.jsx", "income: \"net_income\" };", "income: \"monthly_expenses\" };", { walk: "project" }],
  ["the import panel is folded wherever it stands", "scripts/Import.jsx", "<Expander title={T(\"import_title\")} icon=\"upload_file\" open={open}>", "<Expander title={T(\"import_title\")} icon=\"upload_file\">", { walk: "project" }],
  ["new project: the step of a category has no form", NEWPROJECT_JSX, ": [addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]", ": [holdingsPanel(app, category)]", { walk: "project" }],
  ["new project: the step of a category has no table", NEWPROJECT_JSX, ": [addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]", ": [addInstrumentPanel(app, [category], true)]", { walk: "project" }],
  ["new project: the table is above the form", NEWPROJECT_JSX, ": [addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]", ": [holdingsPanel(app, category), addInstrumentPanel(app, [category], true)]", { walk: "project" }],
  ["new project: the form of a step is folded", NEWPROJECT_JSX, ": [addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]", ": [addInstrumentPanel(app, [category]), holdingsPanel(app, category)]", { walk: "project" }],
  ["new project: the step of the equities has no opening panel", NEWPROJECT_JSX, "[addInstrumentPanel(app, [category], true), instrumentTable(app, [category]), openingPanel(app, category)]", "[addInstrumentPanel(app, [category], true), instrumentTable(app, [category])]", { walk: "project" }],
  ["new project: the step of the equities has the one table", NEWPROJECT_JSX, "[addInstrumentPanel(app, [category], true), instrumentTable(app, [category]), openingPanel(app, category)]", "[addInstrumentPanel(app, [category], true), holdingsPanel(app, category)]", { walk: "project" }],
  ["new project: the step of the bonds has the one table", NEWPROJECT_JSX, "bonds: { panels: (app, category) => [addBondPanel(app, category, true), bondsPanel(app, category), bondDetailsPanel(app)], help: \"new_bonds_help\" },", "bonds: { panels: (app, category) => [addBondPanel(app, category, true), holdingsPanel(app, category), bondDetailsPanel(app)], help: \"new_bonds_help\" },", { walk: "project" }],

  // ---- what was put in against the worth (walk invested)
  ["axis: the ticks are written by the old rounding", CHARTS_JSX, "return (v) => I18N.number(lang, v / unit, decimals) + mark + (euro ? \" €\" : \"\");", "return (v) => I18N.number(lang, v / unit, 0) + mark + (euro ? \" €\" : \"\");", { walk: "categories" }],
  ["axis: the ticks have a decimal each", CHARTS_JSX, "return (v) => I18N.number(lang, v / unit, decimals) + mark + (euro ? \" €\" : \"\");", "return (v) => I18N.number(lang, v / unit, 1) + mark + (euro ? \" €\" : \"\");", { walk: "categories" }],
  ["axis: no mark of the unit", CHARTS_JSX, "return (v) => I18N.number(lang, v / unit, decimals) + mark + (euro ? \" €\" : \"\");", "return (v) => I18N.number(lang, v / unit, decimals) + (euro ? \" €\" : \"\");", { walk: "categories" }],
  ["axis: a euro sign on the numbers too", CHARTS_JSX, "return (v) => I18N.number(lang, v / unit, decimals) + mark + (euro ? \" €\" : \"\");", "return (v) => I18N.number(lang, v / unit, decimals) + mark + \" €\";", { walk: "invested" }],
  ["axis: never a euro sign", CHARTS_JSX, "return (v) => I18N.number(lang, v / unit, decimals) + mark + (euro ? \" €\" : \"\");", "return (v) => I18N.number(lang, v / unit, decimals) + mark;", { walk: "categories" }],
  ["axis: a chart with its own amounts has euros", CHARTS_JSX, "return { axis, label: _tickWriter(lang, axis.ticks, !money) };", "return { axis, label: _tickWriter(lang, axis.ticks, true) };", { walk: "invested" }],
  ["axis: a chart in euros has numbers", CHARTS_JSX, "return { axis, label: _tickWriter(lang, axis.ticks, !money) };", "return { axis, label: _tickWriter(lang, axis.ticks, false) };", { walk: "categories" }],
  ["axis: the axis is written of the values, not the ticks", CHARTS_JSX, "return { axis, label: _tickWriter(lang, axis.ticks, !money) };", "return { axis, label: _tickWriter(lang, values, !money) };", { walk: "categories" }],
  ["axis: the bars' axis is the compact one", CHARTS_JSX, "const axis = suffix === \"%\" ? fmt : _tickWriter(lang, ticks, true);", "const axis = suffix === \"%\" ? fmt : (v) => _compactMoney(lang, v);", { walk: "categories" }],
  ["axis: the stacked bars' axis is the compact one", CHARTS_JSX, "const axis = _tickWriter(lang, [0, 0.5, 1].map(f => f * max), true);", "const axis = (v) => _compactMoney(lang, v);", { walk: "categories" }],

  // ---- the price window: whose prices go first (tranche 26, walk prices)
  ["the bonds' tab opens the price window with no category", CATEGORY_JSX, "      {bondHistoryPanels(app)}\n      {pricesButton(app, category)}\n", "      {bondHistoryPanels(app)}\n      {pricesButton(app)}\n", { walk: "prices" }],
  ["the tab of a category opens the price window with no category", CATEGORY_JSX, "    <stack gap=\"md\">\n      {pricesButton(app, category)}\n      {portfolioPanel", "    <stack gap=\"md\">\n      {pricesButton(app)}\n      {portfolioPanel", { walk: "prices" }],
  ["the shares' tab opens the price window with no category", "scripts/Market.jsx", "{pricesButton(app, \"equities\")}", "{pricesButton(app)}", { walk: "prices" }],
  ["the shares' tab opens the price window with another category first", "scripts/Market.jsx", "{pricesButton(app, \"equities\")}", "{pricesButton(app, \"metals\")}", { walk: "prices" }],
  ["the price window counts what is missing without its category", PRICEDIALOG_JSX, "PriceHistory.gaps(data, Dates.today(), w.first)", "PriceHistory.gaps(data)", { walk: "prices" }],
  ["the price window forgets its category once a download has run", PRICEDIALOG_JSX, "  w.stop = null;\n  // a wallet which got something is saved", "  w.stop = null;\n  w.first = null;\n  // a wallet which got something is saved", { walk: "prices" }],
  ["the price window says whose prices go first for a category with nothing to ask", PRICEDIALOG_JSX, "const ahead = first !== null && found.list.some(q => !q.skip && q.kind !== \"rates\" && data.assets.find(a => a.id === q.asset_id)?.category === first);", "const ahead = first !== null;", { walk: "prices" }],
  ["the price window never says whose prices go first", PRICEDIALOG_JSX, "{ahead ? <span>", "{false ? <span>", { walk: "prices" }],
  ["the price window names another category as the first", PRICEDIALOG_JSX, "Texts.categoryLabel(data, first)", "Texts.categoryLabel(data, Categories.ids[0])", { walk: "prices" }],

  // ---- faults of a view which the rule about the code notices (suite core)
  ["table: the rows are the instruments' of another category", HOLDINGS_JSX, "const list = Holdings.rows(data, category);", "const list = Holdings.rows(data, \"metals\");", { suite: "core" }],
  ["table: the save is of another category", HOLDINGS_JSX, "Holdings.save(data, category, grid.rows)", "Holdings.save(data, \"metals\", grid.rows)", { suite: "core" }],
  ["table: only the metals sell", HOLDINGS_JSX, "const alerts = Categories.sells(category);", "const alerts = category === \"metals\";", { suite: "core" }],
  ["tab: the tab of a category is the metals' alone", CATEGORY_JSX, "{holdingsPanel(app, category)}", "{category === \"metals\" ? holdingsPanel(app, category) : null}", { walk: "categories" }],
  ["logic: the table's rows of metals alone", HOLDINGS, "p.category === category && !Instruments.soldOut(data, p))", "p.category === category && category === \"metals\" && !Instruments.soldOut(data, p))", { suite: "core" }],

  // ---- the refusal's colour and the look of the categories, which only the page shows
  ["the metals take the bonds' colour", "scripts/Widgets.jsx", "metals: { icon: \"diamond\", cls: \"c2\", line: \"c4\" }", "metals: { icon: \"diamond\", cls: \"c3\", line: \"c4\" }", { walk: "invested" }],
  ["attempt says a refused change was made", APP_JSX, "      say(e.key, e.vars);\n      return false;", "      say(e.key, e.vars);\n      return true;", { walk: "refusals" }],
  ["say shows a warning for an error and an error for a warning", APP_JSX, "Alert[LEVELS[Rules.level(key)].color](T(key, vars));", "Alert[LEVELS[Rules.level(key) === \"warn\" ? \"err\" : \"warn\"].color](T(key, vars));", { walk: "refusals" }],
];
