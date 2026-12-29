// scripts/FileDialog.jsx
//
// The "Project" window: a project is the .json file which holds a wallet. At the top the three ways in, side by
// side: open the example, begin a new project, open a project (a file on this device); under them the state of the
// save, "Save as" and the download of a copy. The window of a first visit, which a page that remembers no project opens
// over the example, is the same window with the page's name for its title, a welcome on top (a line to lead, four short rows each
// with its emoji, an encouragement), the example as the suggested button and nothing of the save under the buttons (there is nothing
// to save: the example is open). And the two things the
// steps of a new project share with it: saving the project as a file, and downloading a copy of it.

const _SITE_NAME = "Fortress Wallet";

/**
 * "Save as" for the open project: a file chosen on this device, or a download where the browser has no picker. A
 * project which became a file of this device (a new one saved) builds the app again: the steps of a new project are
 * gone and the page shows the dashboard. A refusal of the browser, or of the sealing, is shown.
 * @param {object} app
 * @returns {Promise<boolean>} whether it was saved
 */
async function saveProjectAs(app) {
  const was = Store.state().source.kind;
  try {
    if(!(await Store.saveAsLocal())) return false;
  }
  catch(e) { Alert.err(problemText(app.T, e)); return false; }
  Alert.ok(app.T("flash_saved"));
  if(Store.state().source.kind !== was) app.reload();
  return true;
}

/** Downloads a copy of the project, and says that a cancelled download saved nothing; a refusal of the sealing is shown. */
async function downloadProject(app) {
  try { await Store.download(); }
  catch(e) { Alert.err(problemText(app.T, e)); return; }
  Alert.ok(app.T("flash_downloaded"));
}

/**
 * What the window of a first visit says above the three ways in: a line to lead, four short rows (what it holds, what it plans, where the
 * data lives, when it goes online), each with the emoji it begins with, and the encouragement to begin with the example.
 * @param {function} T the texts of the page
 * @returns {Element}
 */
function _welcome(T) {
  return (
    <div class="welcome">
      <strong class="welcome-lead">{T("welcome_lead")}</strong>
      <div class="welcome-rows">
        <span>{T("welcome_assets")}</span>
        <span>{T("welcome_plan")}</span>
        <span>{T("welcome_private")}</span>
        <span>{T("welcome_online")}</span>
      </div>
      <span class="welcome-start">{T("welcome_start")}</span>
    </div>
  );
}

/**
 * The "Project" window. With `first` it is the window of a first visit: the page's name for a title, the welcome (`_welcome`) on top of
 * the three ways in, the example as the suggested one, nothing of the save, and the focus on the example.
 * @param {object} app
 * @param {{first?: boolean}} [options]
 */
function openFileDialog(app, { first = false } = {}) {
  const { T } = app;
  const body = <stack gap="md"></stack>;
  const modal = <Modal title={first ? _SITE_NAME : T("file_title")} size="lg" once>{body}</Modal>;

  // opening another wallet would drop unsaved changes: ask first
  async function guarded(fn) {
    if(Store.unsaved() && !(await Alert.ask("wrn", T("ask_discard")))) return;
    try {
      if(await fn() !== false) { modal.close(); app.reload(); }
    }
    catch(e) { Alert.err(problemText(T, e)); }
  }

  /**
   * A new project: a wallet which holds nothing, in the language of the page and its theme, which keeps the parts a project begun in the
   * page keeps at first (`Parts.usual`) and which the steps of a new project fill in.
   */
  function newProject() {
    let fresh = null;
    if(!app.attempt(() => { fresh = Start.fresh(app.L, [], "EUR", Parts.usual); })) return false;
    fresh.settings.theme = Theme.choice();
    Store.openNew(fresh);
  }

  /** The three ways in, in one order for both windows: the example (nothing to lose), a new project, a project of this device. */
  function entries() {
    return (
      <row gap="sm">
        <Button icon="science" variant={first ? "primary" : undefined} onClick={() => guarded(() => Store.openExample(app.L))}>{T("btn_load_example")}</Button>
        <Button icon="create_new_folder" onClick={() => guarded(newProject)}>{T("btn_new_project")}</Button>
        <Button icon="folder_open" onClick={() => guarded(() => Store.openLocal())}>{T("btn_open_local")}</Button>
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
            <Button icon="download" onClick={async () => { await downloadProject(app); render(); }}>{T("btn_download_copy")}</Button>
          </row>
        </stack>
      </Panel>
    );
  }

  function render() {
    if(first) { body.replaceChildren(_welcome(T), entries()); return; }
    const st = Store.state();
    body.replaceChildren(
      entries(),
      <Note level={st.status === "saved" ? "ok" : "warn"} title={app.sourceText(st)}>{T(STATUS_KEYS[st.status])}</Note>,
      localPanel(),
    );
  }

  render();
  modal.open();
  // the dialog puts the focus on its first control, the close button, in the next frame: the example is the one a keyboard reaches first
  if(first) requestAnimationFrame(() => body.querySelector("button")?.focus());
}
