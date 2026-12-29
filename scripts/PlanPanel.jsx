// scripts/PlanPanel.jsx
//
// The panel "My plan" of the dashboard, where the plan of investing is seen and changed. Seen: how much of the net worth it holds, the bars
// of its items (the categories in it and the accounts in it) against their targets, what is outside it (the home too, where the project
// keeps it) and the button "Change". Changed: the same panel becomes the table of the plan: a box for each item, its target, which of
// the categories are bought and what each is worth today, the sum of the targets as it is typed, the levelling to 100 and the save. What
// it counts is `Valuation`'s and `Settings`'s; the save is `Settings.savePlan`, which refuses a sum which is not 100.

/** Whether the focus is to return to the button "Change" once the panel is drawn again: a save draws the whole view anew. */
let _planFocusBack = false;

/** Whether the panel is to be drawn as the table at once, which `openPlanEditor` asks for: the dashboard is drawn anew and the panel reads it. */
let _planOpenNow = false;

/** Goes to the dashboard and has its panel "My plan" open as the table of the plan (the way to it from the settings). */
function openPlanEditor(app) {
  _planOpenNow = true;
  app.openView("dashboard");
}

/** A share as the panel writes it: a decimal only where there is one (75%, 66.7%). */
const _planShare = (app, v) => I18N.percent(app.L, v, Math.round(v * 10) % 10 ? 1 : 0);

/** A sum of targets: up to two decimals, none where it is whole. */
const _planNum = (app, v) => I18N.number(app.L, v, Math.round(v * 100) % 100 ? (Math.round(v * 100) % 10 ? 2 : 1) : 0);

/** What an item of the plan is called: a category by its name, an account by its own, the home. */
const _planName = (app, item) => item.kind === "account" ? Texts.accountLabel(app.data, item.id)
  : item.kind === "house" ? app.T("legend_home") : Texts.categoryLabel(app.data, item.id);

/** What lies outside the plan, one item in a row: its name, what it is worth and its part of the whole net worth. */
function _planOutside(app, outside) {
  if(!outside.length) return null;
  return (
    <stack gap="xs" class="plan-out">
      <strong>{app.T("plan_out_title")}</strong>
      {outside.map(r => (
        <div class="plan-out-row">
          <span class="plan-out-name">{_planName(app, r)}</span>
          <span class="plan-out-sum">{app.money(r.value)}</span>
          <span class="plan-out-share">{r.share === null ? "–" : _planShare(app, r.share)}</span>
        </div>
      ))}
    </stack>
  );
}

/**
 * The panel as it is seen: the sentence of how much of the net worth the plan holds, the bars (or the one sentence of an empty plan, with
 * the button), what is outside it and the button which opens the table.
 * @returns {{el:Element, change:Element}}  `change` is the button "Change"
 */
function _planShown(app, edit) {
  const { data, T } = app;
  const summ = Valuation.summary(data), rows = Valuation.planRows(data, summ.categories);
  const worth = Valuation.planWorth(data, summ);
  const change = <Button icon="edit" onClick={edit}>{T("plan_change")}</Button>;
  const bars = rows.length
    ? <TargetBars lang={app.L} currency={app.base} currentName={T("legend_current")} targetName={T("legend_target")} total={worth.value}
      rows={rows.map(r => ({ label: _planName(app, r) + (r.kind === "category" && !r.buy ? " 🔒" : ""), value: r.share, target: r.target,
        cls: planCls(r) }))} />
    : <Empty icon="donut_large" description={T("plan_empty")}>{change}</Empty>;
  const el = (
    <stack gap="md">
      {worth.share === null || !rows.length ? null : <strong class="plan-worth">{T("plan_worth", { percent: _planShare(app, worth.share) })}</strong>}
      {bars}
      {rows.some(r => r.kind === "category" && !r.buy) ? <small tone="note">{T("plan_lock_help")}</small> : null}
      {_planOutside(app, Valuation.outsidePlan(data, summ))}
      {rows.length ? <row>{change}</row> : null}
    </stack>
  );
  return { el, change };
}

/**
 * A row of the table of the plan: the box with the name of the item, its target (a field which is empty and off where the item is not
 * ticked, and has the number typed in it again when it is ticked in the same opening), the box of buying (a category's) and the share
 * the item has today.
 * @param {() => void} changed  what to do after any change of the row
 */
function _planRow(app, item, changed) {
  const { T } = app;
  const row = { item, key: Valuation.planKey(item), memory: item.in_plan ? "" : "0" };
  row.on = <Checkbox label={_planName(app, item)} checked={item.in_plan} onChange={(on) => {
    if(on) { row.target.disabled = false; row.target.value = row.memory; }
    else { row.memory = row.target.value; row.target.value = ""; row.target.disabled = true; }
    changed();
  }} />;
  row.target = <input class="cell-input cell-num" type="number" min="0" max="100" step="any" inputmode="decimal" aria-label={`${T("col_target_pct")}: ${_planName(app, item)}`} />;
  row.target.value = item.in_plan ? String(item.target_pct) : "";
  row.target.disabled = !item.in_plan;
  row.target.addEventListener("input", changed);
  row.buy = item.kind === "category" ? <Checkbox checked={item.buy} title={T("col_buy")} onChange={changed} /> : <span></span>;
  if(item.kind === "category") row.buy.input.setAttribute("aria-label", `${T("col_buy")}: ${_planName(app, item)}`);
  row.on.input.setAttribute("aria-label", `${T("col_in_plan")}: ${_planName(app, item)}`);
  row.today = <span class="plan-today"></span>;
  row.el = <div class="plan-edit-row">{row.on}{row.target}{row.buy}{row.today}</div>;
  return row;
}

/** What the rows of the table say, as `Settings.savePlan` takes it. */
const _planRowsOf = (rows) => rows.map(r => ({ kind: r.item.kind, id: r.item.id, in_plan: r.on.checked, target_pct: r.target.value,
  ...(r.item.kind === "category" ? { buy: r.buy.checked } : {}) }));

/**
 * The table of the plan: a row for every item the plan can hold, the home with its share of the net worth only, the sum of the targets
 * as it is typed, and the buttons which level the targets to 100, save, and give up.
 * @param {() => void} back  gives the panel back as it was seen
 * @returns {{el:Element, first:Element}}  `first` is the field the focus goes to
 */
function _planForm(app, back) {
  const { data, T } = app;
  const sumNote = <strong class="plan-sum"></strong>;
  const save = <Button variant="primary" icon="save">{T("btn_save")}</Button>;
  const rows = Settings.planItems(data).map(item => _planRow(app, item, () => refresh()));
  const house = Valuation.outsidePlan(data).find(r => r.kind === "house");

  function refresh() {
    const sum = Settings.planSum(_planRowsOf(rows));
    sumNote.textContent = !sum.count ? T("plan_sum_none") : sum.diff === 0 ? T("plan_sum_ok", { sum: _planNum(app, sum.sum) })
      : T(sum.diff < 0 ? "plan_sum_short" : "plan_sum_over", { sum: _planNum(app, sum.sum), missing: _planNum(app, -sum.diff), over: _planNum(app, sum.diff) });
    sumNote.classList.toggle("plan-sum-off", !sum.ok);
    save.disabled = !sum.ok;
    const shares = Valuation.planPreview(data, rows.filter(r => r.on.checked).map(r => r.key));
    for(const r of rows) r.today.textContent = r.on.checked ? _planShare(app, shares[r.key] ?? 0) : "–";
  }

  const level = <Button variant="ghost" icon="balance" onClick={() => {
    const leveled = Settings.levelTargets(_planRowsOf(rows));
    // a row outside the plan comes back as it was, empty
    rows.forEach((r, k) => { r.target.value = String(leveled[k].target_pct); });
    refresh();
  }}>{T("plan_level")}</Button>;
  save.addEventListener("click", () => {
    if(!app.attempt(() => Settings.savePlan(data, _planRowsOf(rows)))) return;
    _planFocusBack = true;
    app.commit(T("flash_plan_saved"));
  });
  const el = (
    <stack gap="sm" class="plan-edit">
      <small tone="note">{T("plan_edit_help")}</small>
      <small tone="note">{T("plan_buy_help")}</small>
      <div class="plan-edit-row plan-edit-head">
        <span>{T("col_in_plan")}</span><span>{T("col_target_pct")}</span><span>{T("col_buy")}</span><span title={T("plan_today_help")}>{T("col_today")}</span>
      </div>
      {rows.map(r => r.el)}
      {house ? <div class="plan-edit-row plan-edit-home"><span class="plan-edit-name">{_planName(app, house)}</span><span></span><span></span>
        <span class="plan-today">{house.share === null ? "–" : _planShare(app, house.share)}</span></div> : null}
      {sumNote}
      <row gap="sm" wrap>{level}{save}<Button onClick={back}>{T("btn_cancel")}</Button></row>
    </stack>
  );
  refresh();
  return { el, first: rows[0]?.on.input ?? level };
}

/**
 * The panel "My plan": seen, or the table of it after "Change"; "Save" draws the whole view again (the plan of the money to put in follows
 * the plan), and the focus goes back to "Change" then, as it does after "Cancel".
 */
function planPanel(app) {
  const body = <div class="plan-body"></div>;
  function show(focus) {
    const shown = _planShown(app, edit);
    body.replaceChildren(shown.el);
    if(focus) shown.change.focus();
    return shown;
  }
  function open(later) {
    const form = _planForm(app, () => show(true));
    body.replaceChildren(form.el);
    if(later) requestAnimationFrame(() => form.first.focus()); // the panel is not on the page yet
    else form.first.focus();
  }
  const edit = () => open(false);
  const shown = show(false);
  if(_planOpenNow) {
    _planOpenNow = false;
    open(true);
  }
  else if(_planFocusBack) {
    _planFocusBack = false;
    requestAnimationFrame(() => shown.change.focus());
  }
  return <Panel title={app.T("plan_title")} icon="donut_large" flex="1">{body}</Panel>;
}
