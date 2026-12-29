// scripts/Settings.jsx
//
// The budget and the thresholds (the fields of the emergency fund and of the loan only where the project keeps them), what the project keeps
// (the panel of Kept.jsx, with a save of its own), which categories the wallet has (the plan of investing, its targets and what is bought, is
// set in the panel "My plan" of the dashboard, which a button here opens), buckets and language (the language and the budget's fields are Basics.jsx's, which the steps of
// a new project show too). The rules of a save are in Settings.save: everything is checked
// first, and a refused save changes nothing. A save which changed the set of categories
// builds the app again, as each of them has a view.

/** The table of the categories the wallet can have: which it has. */
function _categoryTable(app) {
  const { data, T } = app;
  return (
    <EditGrid rows={Settings.categoryRows(data).map(r => ({ category: r.category, held: r.held, label: Texts.categoryLabel(data, r.category) }))} columns={[
      { key: "label", label: T("col_category"), type: "readonly" },
      { key: "held", label: T("col_held"), type: "check" },
    ]} />
  );
}

/**
 * The table of the buckets of every category: a bucket is renamed here (its instruments follow),
 * added, or removed when empty; one that holds instruments keeps its category.
 */
function _bucketTable(app) {
  const { data, T } = app;
  return (
    <EditGrid addLabel={T("btn_add_bucket")}
      newRow={() => ({ old: null, bucket: "", category: Object.keys(data.categories)[0], target: null, limit: null, delete: false })}
      rows={Object.entries(data.buckets).map(([b, cfg]) => ({
        old: b, bucket: b, category: cfg.category,
        target: cfg.target_pct_in_category ?? null, limit: cfg.max_pct_in_category ?? null, delete: false,
      }))} columns={[
        { key: "bucket", label: T("col_bucket"), width: "9rem" },
        { key: "category", label: T("col_category"), type: "select", options: Object.keys(data.categories).map(c => [c, Texts.categoryLabel(data, c)]) },
        { key: "target", label: T("col_target_in_category"), type: "number", min: 0, max: 100, width: "5rem" },
        { key: "limit", label: T("col_limit_in_category"), type: "number", min: 0, max: 100, width: "5rem" },
        { key: "delete", label: T("col_delete"), type: "check" },
      ]} />
  );
}

/** Saves the fields and both tables through `Settings.save`; one which changed the categories builds the app again. */
function _saveSettings(app, f, categoryTable, buckets) {
  const { data, T } = app;
  const categories = () => JSON.stringify(Object.keys(data.categories));
  const had = categories();
  const saved = app.attempt(() => {
    Settings.save(data, {
      settings: budgetSettings(app, f),
      categories: categoryTable.rows.map(r => ({ category: r.category, held: r.held })),
      buckets: buckets.rows.map(r => ({ old: r.old, name: r.bucket, category: r.category, share: r.target, limit: r.limit, delete: r.delete })),
    });
  });
  if(saved) app.commit(T("flash_settings_saved"), { rebuild: categories() !== had });
}

const SettingsView = (app) => {
  const { T } = app;
  const f = settingsFields(app);
  const categoryTable = _categoryTable(app);
  const buckets = _bucketTable(app);
  return (
    <stack gap="md">
      <Panel title={T("settings_general_title")} icon="language">
        <stack gap="sm">
          {formRow(T("set_language"), languageSelect(app))}
          <small tone="note">{T("set_base_fixed")}</small>
        </stack>
      </Panel>
      {budgetPanel(app, f)}
      {partsPanel(app)}
      <Panel title={T("settings_categories_title")} icon="pie_chart">
        <stack gap="sm">
          {categoryTable}
          <small tone="note">{T("settings_categories_help")}</small>
          <small tone="note">{T("settings_plan_help", { plan: T("plan_title") })}</small>
          <row><Button icon="donut_large" onClick={() => openPlanEditor(app)}>{T("settings_plan_button")}</Button></row>
        </stack>
      </Panel>
      <Panel title={T("settings_buckets_title")} icon="category">
        <stack gap="sm">
          {buckets}
          <small tone="note">{T("settings_buckets_help")}</small>
          <small tone="note">{T("settings_buckets_rename_help")}</small>
        </stack>
      </Panel>
      <row><Button variant="primary" icon="save" onClick={() => _saveSettings(app, f, categoryTable, buckets)}>{T("btn_save_settings")}</Button></row>
    </stack>
  );
};
