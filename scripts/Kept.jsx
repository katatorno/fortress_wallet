// scripts/Kept.jsx
//
// What a project keeps besides what it holds: the parts (the cash accounts, the emergency fund, the home with its loan) and the
// kinds of assets the app knows. Three things of the views share it, none a view: the group of ticks of a part each (the first step of a new project
// and the settings both show it), the panel of the settings which changes the parts in place, and the window of the plus at the
// bottom of the rail, which brings in a kind of assets or a part the project lacks. Whatever there is to offer comes from the logic
// (`Start.lacks`); a change is `Parts.add`, `Parts.keep` and `Settings.addCategory`, made through `app.attempt`.

/**
 * A tick for each part the app knows, with a line of what the part gives under it. `ticked` is the list the ticks stand for: it is
 * changed in place as they are clicked, so the caller reads it where it saves.
 * @param {object} app
 * @param {string[]} ticked  the ids of the parts ticked
 * @returns {Element[]}
 */
function partTicks(app, ticked) {
  const { T } = app;
  return Parts.ids.map(id => (
    <stack gap="xs">
      <Checkbox label={T(Parts.nameKey(id))} checked={ticked.includes(id)}
        onChange={(on) => { const rest = ticked.filter(x => x !== id); ticked.splice(0, ticked.length, ...(on ? [...rest, id] : rest)); }} />
      <small tone="note">{T(Parts.helpKey(id))}</small>
    </stack>
  ));
}

/**
 * The panel of the settings for what the project keeps: a tick for each part, and a save of its own through `Parts.keep`. A part
 * which holds something stays: the refusal says what holds it, and the ticks go back to the parts the project keeps (only these
 * boxes are drawn again, so what was typed in the other panels of the view stays). After a changed list the whole app is built
 * again, as the rail has a tab for each part the project keeps.
 * @param {object} app
 * @returns {Element}
 */
function partsPanel(app) {
  const { data, T } = app;
  const ticked = [...Parts.list(data)];
  const boxes = <stack gap="sm"></stack>;
  const draw = () => boxes.replaceChildren(...partTicks(app, ticked));
  const save = () => {
    let changed = false;
    if(!app.attempt(() => { changed = Parts.keep(data, ticked); })) {
      ticked.splice(0, ticked.length, ...Parts.list(data));
      draw();
      return;
    }
    app.commit(T("flash_settings_saved"), { rebuild: changed });
  };
  draw();
  return (
    <Panel title={T("settings_parts_title")} icon="inventory_2">
      <stack gap="sm">
        <small tone="note">{T("settings_parts_help")}</small>
        {boxes}
        <row><Button variant="primary" icon="save" onClick={save}>{T("btn_save")}</Button></row>
      </stack>
    </Panel>
  );
}

/** One line of the window of the plus: the name and what it gives, and the button which brings it in. */
function _lackRow(app, name, help, add) {
  return (
    <row gap="md" align="center" nowrap>
      <stack gap="xs" align="start" grow><strong>{name}</strong><small tone="note">{help}</small></stack>
      <Button variant="primary" icon="add" onClick={add}>{app.T("btn_add")}</Button>
    </row>
  );
}

/**
 * The window of the plus: the kinds of assets the wallet lacks and the parts the project does not keep, each with a line of what it
 * gives and a button "Add". Nothing is taken out here. A kind of assets comes in with the target `Settings.newTarget` says (and the
 * window says so beforehand), a part as `Parts.add` brings it. Either closes the window and builds the app again, as the rail has a
 * tab for each; a refusal is shown and the window stays.
 * @param {object} app
 */
function openAddToProject(app) {
  const { data, T } = app;
  const lacks = Start.lacks(data);
  const body = <stack gap="md"></stack>;
  const modal = <Modal title={T("add_part_title")} size="lg" once>{body}</Modal>;
  const done = (message) => { modal.close(); app.commit(message, { rebuild: true }); };
  const addCategory = (category) => {
    let target = 0;
    if(app.attempt(() => { target = Settings.addCategory(data, category); })) {
      done(T("flash_category_added", { category: Texts.categoryLabel(data, category), target, plan: T("plan_title"), dashboard: T("tab_dashboard") }));
    }
  };
  const addPart = (id) => {
    if(app.attempt(() => { Parts.add(data, id); })) done(T("flash_part_added", { part: T(Parts.nameKey(id)) }));
  };
  const kinds = lacks.categories.map(c => _lackRow(app, Texts.categoryLabel(data, c), T(Categories.helpKey(c)), () => addCategory(c)));
  const parts = lacks.parts.map(id => _lackRow(app, T(Parts.nameKey(id)), T(Parts.helpKey(id)), () => addPart(id)));
  body.replaceChildren(
    <small tone="note">{T("add_part_help")}</small>,
    ...(kinds.length ? [<strong>{T("new_kinds_heading")}</strong>, ...kinds,
      <small tone="note">{T("add_category_note", { target: Settings.newTarget(data), plan: T("plan_title"), dashboard: T("tab_dashboard") })}</small>] : []),
    ...(parts.length ? [<strong>{T("new_parts_heading")}</strong>, ...parts] : []),
  );
  modal.open();
}
