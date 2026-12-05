// scripts/Basics.jsx
//
// What the settings view and the first steps of a new project both show: the choice of the language, the choice of the
// theme and the fields of the budget. Their saves are `Settings`' and the language's own: it is kept in the wallet, and the
// app is built again; the theme is shown at once and kept in the wallet, by the one function the theme button of the top bar uses.

/**
 * The choice of the language, which is kept in the wallet and builds the app again.
 * @param {object} app
 * @returns {Element}
 */
function languageSelect(app) {
  const { data } = app;
  return (
    <Select value={app.L} onChange={(v) => { data.settings.language = v; app.commit(I18N.t(v, "flash_settings_saved"), { rebuild: true }); }}>
      {options(Object.entries(I18N.languages()))}
    </Select>
  );
}

/**
 * Shows a theme on the page and keeps it in the wallet: the one way the theme button of the top bar and the list of themes both
 * choose. A theme click alone never asks for a download: the wallet is checked and saved only where it can save in place.
 * @param {object} app
 * @param {"system"|"light"|"dark"} choice
 */
function chooseTheme(app, choice) {
  Theme.set(choice);
  app.data.settings.theme = Theme.choice();
  if(Store.state().canSaveInPlace) app.accept();
}

/**
 * The list of themes (the system's, light, dark), showing the one the page has now; the button of the top bar changes it too, and the
 * list follows (it stops following once it is off the page).
 * @param {object} app
 * @returns {Element}
 */
function themeSelect(app) {
  const list = (
    <Select value={Theme.choice()} onChange={(v) => chooseTheme(app, v)}>
      {options([["system", app.T("theme_choice_system")], ["light", app.T("theme_choice_light")], ["dark", app.T("theme_choice_dark")]])}
    </Select>
  );
  const stop = Theme.onChange(() => { if(list.isConnected) list.value = Theme.choice(); else stop(); });
  return list;
}

/**
 * The one table of the fields of the budget and the thresholds: the `name` of the field (`settingsFields`), the `key` of the
 * setting it holds, the `label` (the key of its text) and the `part` the project must keep for it to make sense (`null`: every
 * project). The settings view shows the fields of the parts the project keeps; the emergency fund's tab, the step of the loan and
 * the one of the emergency fund show the fields they name (`budgetPanel` with `only`).
 */
const _BUDGET = [
  { name: "emergency", key: "emergency_target", label: "set_emergency_target", part: "emergency" },
  { name: "expenses", key: "monthly_expenses", label: "set_monthly_expenses", part: "emergency" },
  { name: "income", key: "net_income", label: "set_net_income", part: "loan" },
  { name: "share", key: "prepay_share_pct", label: "set_prepay_share", part: "loan" },
  { name: "minPrepay", key: "min_prepayment", label: "set_min_prepayment", part: "loan" },
  { name: "alt", key: "alt_safe_yield_pct", label: "set_alt_yield", part: "loan" },
  { name: "drift", key: "drift_alert_pp", label: "set_drift", part: null },
  { name: "stale", key: "stale_days", label: "set_stale_days", part: null },
];

/**
 * The fields of the budget and the thresholds, each with the setting it holds (the names of `_BUDGET`): `emergency`,
 * `expenses`, `income`, `share`, `minPrepay`, `alt`, `drift` and `stale`.
 * @param {object} app
 * @returns {Object<string, Element>}
 */
function settingsFields(app) {
  const { data, T } = app;
  const s = data.settings;
  return {
    emergency: <NumberInput value={Number(s.emergency_target)} min="0" step="500" />,
    expenses: <NumberInput value={Number(s.monthly_expenses)} min="0" step="50" />,
    income: <NumberInput value={Number(s.net_income)} min="0" step="50" />,
    share: <NumberInput value={Number(s.prepay_share_pct)} min="0" max="100" step="5" />,
    minPrepay: <NumberInput value={Number(s.min_prepayment)} min="0" step="100" />,
    alt: <NumberInput value={Number(s.alt_safe_yield_pct)} min="0" step="0.1" title={T("set_alt_yield_help")} />,
    drift: <NumberInput value={Number(s.drift_alert_pp)} min="0" step="0.5" />,
    stale: <NumberInput value={Number(s.stale_days)} min="1" step="1" />,
  };
}

/**
 * What the fields hold, as the settings `Settings.save` takes: an empty field leaves its setting as it is.
 * @param {object} app
 * @param {Object<string, Element>} f  the fields of `settingsFields`
 * @returns {object}
 */
function budgetSettings(app, f) {
  const s = app.data.settings;
  return Object.fromEntries(_BUDGET.map(({ name, key }) => [key, f[name].value ?? s[key]]));
}

/**
 * The panel of the budget. A field is shown only where the project keeps the part it belongs to (`_BUDGET`, `Parts.kept`). Without
 * `only` it holds all such fields, which the settings view saves with its other tables; with `only` (the names of some of the fields)
 * it holds those of them, under `title` (the key of a text, the settings' by default), and a save of its own, which saves just them
 * through `Settings.save`.
 * @param {object} app
 * @param {Object<string, Element>} f  the fields of `settingsFields`
 * @param {string[]} [only]
 * @param {string} [title]
 * @returns {Element}
 */
function budgetPanel(app, f, only = null, title = "settings_budget_title") {
  const { data, T } = app;
  const rows = _BUDGET.filter(({ name, part }) => (!only || only.includes(name)) && (part === null || Parts.kept(data, part)));
  const save = () => {
    const all = budgetSettings(app, f);
    const settings = Object.fromEntries(rows.map(({ key }) => [key, all[key]]));
    if(app.attempt(() => Settings.save(data, { settings }))) app.commit(T("flash_settings_saved"));
  };
  return (
    <Panel title={T(title)} icon="account_balance">
      <stack gap="sm">
        {rows.flatMap(({ name, label }) => [
          formRow(T(label), f[name]),
          ...(name === "alt" ? [formNote(<small tone="note">{T("set_alt_yield_help")}</small>)] : []),
        ])}
        {only ? <row><Button variant="primary" icon="save" onClick={save}>{T("btn_save")}</Button></row> : null}
      </stack>
    </Panel>
  );
}
