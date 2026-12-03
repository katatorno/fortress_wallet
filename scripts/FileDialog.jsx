// scripts/FileDialog.jsx
//
// The "Project" window: a project is the .json file which holds a wallet. At the top the three ways in, side by
// side: open a project (a file on this device), begin a new one, open the example; under them the state of the
// save, "Save as" and the download of a copy. And the two things the steps of a new project share with it: saving
// the project as a file, and downloading a copy of it.

/**
 * "Save as" for the open project: a file chosen on this device, or a download where the browser has no picker. A
 * project which became a file of this device (a new one saved) builds the app again: the steps of a new project are
 * gone and the page shows the dashboard. A refusal of the browser is shown.
 * @param {object} app
 * @returns {Promise<boolean>} whether it was saved
 */
async function saveProjectAs(app) {
  const was = Store.state().source.kind;
  try {
    if(!(await Store.saveAsLocal())) return false;
  }
  catch(e) { Alert.err(e.message); return false; }
  Alert.ok(app.T("flash_saved"));
  if(Store.state().source.kind !== was) app.reload();
  return true;
}

/** Downloads a copy of the project, and says that a cancelled download saved nothing. */
function downloadProject(app) {
  Store.download();
  Alert.ok(app.T("flash_downloaded"));
}

function openFileDialog(app) {
  const { T } = app;
  const body = <stack gap="md"></stack>;
  const modal = <Modal title={T("file_title")} size="lg" once>{body}</Modal>;

  // opening another wallet would drop unsaved changes: ask first
  async function guarded(fn) {
    if(Store.unsaved() && !(await Alert.ask("wrn", T("ask_discard")))) return;
    try {
      if(await fn() !== false) { modal.close(); app.reload(); }
    }
    catch(e) { Alert.err(e.message); }
  }

  /** A new project: a wallet which holds nothing, in the language of the page and its theme, which the steps of a new project fill in. */
  function newProject() {
    let fresh = null;
    if(!app.attempt(() => { fresh = Start.fresh(app.L, []); })) return false;
    fresh.settings.theme = Theme.choice();
    Store.openNew(fresh);
  }

  function entries() {
    return (
      <row gap="sm">
        <Button icon="folder_open" onClick={() => guarded(() => Store.openLocal())}>{T("btn_open_local")}</Button>
        <Button icon="create_new_folder" onClick={() => guarded(newProject)}>{T("btn_new_project")}</Button>
        <Button icon="science" onClick={() => guarded(() => Store.openExample(app.L))}>{T("btn_load_example")}</Button>
      </row>
    );
  }

  function localPanel() {
    return (
      <Panel title={T("file_local_title")} icon="folder">
        <stack gap="sm">
          <small tone="note">{T(LocalFile.canWrite() ? "file_local_help_write" : "file_local_help_download")}</small>
          <row gap="sm">
            <Button icon="save_as" onClick={async () => { if(await saveProjectAs(app)) render(); }}>{T("btn_save_as")}</Button>
            <Button icon="download" onClick={() => { downloadProject(app); render(); }}>{T("btn_download_copy")}</Button>
          </row>
        </stack>
      </Panel>
    );
  }

  function render() {
    const st = Store.state();
    body.replaceChildren(
      entries(),
      <Note level={st.status === "saved" ? "ok" : "warn"} title={app.sourceText(st)}>{T(STATUS_KEYS[st.status])}</Note>,
      localPanel(),
    );
  }

  render();
  modal.open();
}
