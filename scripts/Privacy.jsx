// scripts/Privacy.jsx
//
// "Data & privacy": how the app works in plain words, remembering the wallet file,
// the password of the file (`Password.jsx`), everything the browser holds right now with a button that removes it,
// what to be aware of and whom the page talks to. Written for the page as served by a server.

/** A ruled table of texts; the cells may be elements. */
const _factTable = (head, rows) => (
  <div class="table facts">
    <table>
      <thead><tr>{head.map(h => <th>{h}</th>)}</tr></thead>
      <tbody>{rows.map(cells => <tr>{cells.map(c => <td>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

const _list = (items, ordered) => {
  const lines = items.map(text => <li>{text}</li>);
  return ordered ? <ol class="facts-list">{lines}</ol> : <ul class="facts-list">{lines}</ul>;
};

/** A stored text as it is; a long one is cut, with its full length named. */
const _raw = (T, value) => (
  <code class="stored-value">
    {value.length > 300 ? `${value.slice(0, 300)}… ${T("privacy_cut", { count: value.length })}` : value}
  </code>
);

/** The servers this page has fetched something from since it was opened. */
const _contacted = () => [...new Set([location.host,
  ...performance.getEntriesByType("resource").map(e => new URL(e.name).host)])].filter(Boolean);

/** Runs a change of what is stored, says how it went and shows the new state. */
async function _storageChange(app, fn, message) {
  try {
    await fn();
    Alert.ok(message);
  }
  catch(e) { Alert.err(app.T("err_storage", { error: e.message })); }
  app.refresh();
}

/** The remembered file: what is known of it, and the buttons which keep and forget it. */
async function _filePanel(app, known) {
  const { T } = app;
  const change = (fn, message) => _storageChange(app, fn, message);
  const open = Store.fileHandle();
  const same = !!(known && open && await known.isSameEntry(open));
  let state = T("privacy_file_none");
  if(known) {
    state = (await LocalFile.permission(known)) === "granted"
      ? T("privacy_file_granted", { name: known.name }) : T("privacy_file_asks", { name: known.name });
  }
  const keep = (
    <Button variant="primary" icon="bookmark_add" disabled={!open || same}
      onClick={() => change(() => Remember.keepFile(open), T("flash_file_kept", { name: open.name }))}>
      {open && !same ? T("privacy_file_keep_named", { name: open.name }) : T("privacy_file_keep")}
    </Button>
  );
  return (
    <Panel title={T("privacy_file_title")} icon="draft">
      <stack gap="sm">
        <small tone="note">{T("privacy_file_path")}</small>
        {LocalFile.canWrite()
          ? [
            <strong>{state}</strong>,
            <row gap="sm">
              {keep}
              {known ? <Button icon="bookmark_remove"
                onClick={() => change(() => Remember.forgetFile(), T("flash_file_forgotten"))}>{T("privacy_file_forget")}</Button> : null}
            </row>,
            !open ? <small tone="note">{T("privacy_file_open_first")}</small> : null,
            <sep />,
            _list([T("privacy_file_step_1"), T("privacy_file_step_2"), T("privacy_file_step_3"), T("privacy_file_step_4")], true),
            <small tone="note">{T("privacy_file_revoke")}</small>,
          ]
          : <Note level="info">{T("privacy_file_unsupported")}</Note>}
      </stack>
    </Panel>
  );
}

/** Everything the browser holds now (`Remember.inventory`), with the button which removes it. */
function _storedPanel(app, inv) {
  const { T } = app;
  const about = (key) => key === Remember.names.oldCopy ? T("privacy_what_old_copy") : T("privacy_what_old");
  const rows = [
    ...[...inv.local, ...inv.session].map(e => [e.where, e.key, about(e.key), _raw(T, e.value)]),
    ...(inv.file ? [["IndexedDB", Remember.names.database, T("privacy_what_file"),
      _raw(T, T("privacy_file_value", { name: inv.file.name }))]] : []),
    ...(inv.oldDb ? [["IndexedDB", Remember.names.oldDatabase, T("privacy_what_old_db"), "–"]] : []),
  ];
  return (
    <Panel title={T("privacy_stored_title")} icon="database">
      <stack gap="sm">
        <small tone="note">{T("privacy_stored_address", { address: location.origin })}</small>
        {rows.length
          ? _factTable([T("privacy_col_where"), T("privacy_col_name"), T("privacy_col_what"), T("privacy_col_value")], rows)
          : <Note level="ok">{T("privacy_stored_nothing")}</Note>}
        {inv.others.length
          ? <small tone="note">{T("privacy_stored_others", { names: inv.others.join(", ") })}</small> : null}
        <row><Button variant="danger" icon="delete_forever" disabled={!rows.length} onClick={async () => {
          if(!(await Alert.ask("wrn", T("ask_clear_browser")))) return;
          _storageChange(app, () => Remember.clearAll(), T("flash_browser_cleared"));
        }}>{T("privacy_clear")}</Button></row>
        <small tone="note">{T("privacy_clear_help")}</small>
      </stack>
    </Panel>
  );
}

/** How the app works, in a few steps. */
const _howPanel = (T) => (
  <Panel title={T("privacy_how_title")} icon="lightbulb">
    {_list([T("privacy_how_1"), T("privacy_how_2"), T("privacy_how_3"), T("privacy_how_4"), T("privacy_how_5")], true)}
  </Panel>
);

/** The things a feature of the page needs of the browser (the extras of the check in app.html), each with the keys of its name and of what it means. */
const _CAPS = [
  { key: "files", name: "browser_files_name", means: "browser_files_means" },
  { key: "xtb", name: "browser_xtb_name", means: "browser_xtb_means" },
  { key: "rates", name: "browser_rates_name", means: "browser_rates_means" },
  { key: "prices", name: "browser_prices_name", means: "browser_prices_means" },
  { key: "remember", name: "browser_remember_name", means: "browser_remember_means" },
  { key: "crypto", name: "browser_crypto_name", means: "browser_crypto_means" },
];

/** What this browser can do (`Browser.can`): a row for each of those things, whether it can and what that means for the person. */
const _browserPanel = (T) => (
  <Panel title={T("browser_title")} icon="devices">
    <stack gap="sm">
      {_factTable([T("browser_col_what"), T("browser_col_can"), T("browser_col_means")],
        _CAPS.map(c => [T(c.name), T(Browser.can(c.key) ? "browser_yes" : "browser_no"), T(c.means)]))}
      <small tone="note">{T("browser_note")}</small>
    </stack>
  </Panel>
);

/** What to be aware of. */
const _bewarePanel = (T) => (
  <Panel title={T("privacy_beware_title")} icon="warning">
    {_list([T(Store.state().sealed ? "privacy_beware_sealed" : "privacy_beware_plain"), T("privacy_beware_server"), T("privacy_beware_permission"),
      T("privacy_beware_origin", { address: location.origin }),
      T("privacy_beware_policy", { rates: Online.services.rates.host, prices: Online.proxy().host || "-" }),
      T("privacy_beware_links"), T("privacy_beware_cookies"), T("privacy_beware_lost")])}
  </Panel>
);

/** Whom the page talks to, when and what they get, and whom it has talked to now. */
const _talksPanel = (T) => (
  <Panel title={T("privacy_net_title")} icon="public">
    <stack gap="sm">
      {_factTable([T("privacy_col_who"), T("privacy_col_when"), T("privacy_col_gets")], [
        [location.host, T("privacy_net_when_open"), T("privacy_net_server")],
        [Online.services.rates.host, T("privacy_net_when_fx"), T("privacy_net_fx")],
        [Online.proxy().host || "-", T("privacy_net_when_prices"), T("privacy_net_prices", { eodhd: Online.services.prices.host })],
      ])}
      <strong>{T("privacy_net_now", { hosts: _contacted().join(", ") })}</strong>
      <small tone="note">{T("privacy_net_note")}</small>
      <small tone="note">{T("privacy_net_uncached")}</small>
      <small tone="note">{T("privacy_net_dev")}</small>
    </stack>
  </Panel>
);

const PrivacyView = (app) => {
  const { T } = app;
  const live = <stack gap="md"><Spinner /></stack>;
  (async () => {
    const inv = await Remember.inventory();
    live.replaceChildren(await _filePanel(app, inv.file), _storedPanel(app, inv));
  })().catch(e => live.replaceChildren(<Note level="err">{T("err_storage", { error: e.message })}</Note>));
  return <stack gap="md">{_howPanel(T)}{passwordPanel(app)}{_browserPanel(T)}{live}{_bewarePanel(T)}{_talksPanel(T)}</stack>;
};
