// scripts/App.jsx
//
// The shell: a rail of views on the left (the steps of a new project first, while the project is in no
// file), one of them for each category of the wallet and for each part the project keeps, and at the bottom of it
// the plus, which brings in what the project lacks; the file status and actions on top, the view in the
// middle and net worth in the footer. Views are plain functions of the app context; after every change
// the current one is drawn again.

let _appUnsub = null;
let _appRoot = null;        // the app standing on the page
let _appView = "dashboard"; // the open view, kept over a rebuild
let _appSource = null;      // the source of the wallet the open view was last chosen for: a new one starts a new project at its steps
let _appCurrent = null;     // the context of the app built last, for what opens once the page holds it
const _STEPS_VIEW = "new";  // the key of the view of a new project's steps

/**
 * Builds the whole app again (after opening another wallet, changing language or a
 * refused change). Only the app is replaced: the messages and tooltips, which the
 * kit adds to the page once and goes on using, stay on it. The first build takes
 * the page over; an app no longer on the page leaves the rest of it as it is. With `projectWindow` the window of a first visit
 * opens on the app once it is on the page (the start of a page which remembers no project: it shows the example): the "Project"
 * window with, on top, what the page is, in two sentences (`openFileDialog` with `first`).
 * @param {{projectWindow?: boolean}} [options]
 */
function mountApp(options = {}) {
  _appUnsub?.();
  const root = <App />;
  if(!_appRoot) document.body.replaceChildren(root); // over the start-up spinner
  else if(_appRoot.isConnected) _appRoot.replaceWith(root);
  else document.body.prepend(root);
  _appRoot = root;
  if(options.projectWindow === true) openFileDialog(_appCurrent, { first: true });
}

/** The context of the app on the page, for what is not a part of it: the button of a message which stays over its views. */
const mountedApp = () => _appCurrent;

// ---------------------------------------------------------------- the views

/** A category's view: the equities' is the market, any other goes by its name. */
function _categoryTab(app, c) {
  const icon = Object.hasOwn(CATEGORY_LOOKS, c) ? CATEGORY_LOOKS[c].icon : "category";
  return c === "equities"
    ? { key: "market", icon, title: app.T("tab_market"), render: MarketView }
    : { key: `category:${c}`, icon, title: Texts.categoryLabel(app.data, c), render: () => CategoryView(app, c) };
}

/**
 * The views of the rail in order: the steps of a new project while the wallet is in no file, the dashboard, one for each
 * category the wallet has, the cash accounts, the emergency fund and the home with its loan where the project keeps them
 * (`Parts.kept`), and the rest.
 */
function _appViews(app, recBadge) {
  const { data, T } = app;
  const kept = (id, view) => Parts.kept(data, id) ? [view] : [];
  return [
    ...(Store.state().source.kind === "new" ? [{ key: _STEPS_VIEW, icon: "rocket_launch", title: T("tab_new_project"), render: NewProjectView }] : []),
    { key: "dashboard", icon: "dashboard", title: T("tab_dashboard"), render: DashboardView },
    ...Object.keys(data.categories).map(c => _categoryTab(app, c)),
    ...kept("cash", { key: "cash", icon: "account_balance_wallet", title: T("tab_cash"), render: CashView }),
    ...kept("emergency", { key: "emergency", icon: "health_and_safety", title: T("tab_emergency"), render: EmergencyView }),
    { key: "transactions", icon: "receipt_long", title: T("tab_transactions"), render: TransactionsView },
    { key: "calculator", icon: "calculate", title: T("tab_calculator"), render: CalculatorView },
    ...kept("loan", { key: "mortgage", icon: "home", title: T("tab_mortgage"), render: MortgageView }),
    { key: "recommendations", icon: "lightbulb", title: T("tab_recommendations"), render: RecommendationsView, badge: recBadge },
    { key: "settings", icon: "settings", title: T("tab_settings"), render: SettingsView },
    { key: "privacy", icon: "shield", title: T("tab_privacy"), render: PrivacyView },
  ];
}

/**
 * The plus at the bottom of the rail: it opens the window which brings in a kind of assets or a part the project lacks. It is not
 * there when the project keeps everything the app knows (`Start.lacks`).
 * @returns {Element[]} the spacer which pushes it down and the button, or none
 */
function _appPlus(app) {
  const lacks = Start.lacks(app.data);
  if(!lacks.categories.length && !lacks.parts.length) return [];
  return [<spacer />, <SidebarBtn icon="add" title={app.T("add_part_title")} onClick={() => openAddToProject(app)} />];
}

// ---------------------------------------------------------------- changes

/**
 * How a change of the wallet is made and shown. `commit` hands it to `Store.changed` and draws the view
 * again (`app.refresh`), `say` shows the text of a key as a warning or an error as `Rules.level` says of
 * the key, `attempt` makes a change which refuses with `Rules.RuleError` and shows the refusal, `accept`
 * is what `commit` begins with, and a theme click too.
 */
function _appChanges(app) {
  const { T } = app;

  /**
   * Hands a change to `Store.changed`. A refused one is undone there: here it is
   * named, and the app built again around the wallet put back.
   * @returns {boolean} accepted
   */
  function accept() {
    const found = Store.changed();
    if(!found.length) return true;
    Store.get().settings.theme = Theme.choice(); // a theme click that asked for no save stays
    mountApp();
    Alert.err(T("err_change_refused", { problems: WalletFile.problemList(found) }));
    return false;
  }

  /** After a change: snapshot and save (where possible), message, redraw. */
  function commit(msg, opts = {}) {
    if(!accept()) return;
    if(msg) Alert.ok(msg);
    if(opts.rebuild) mountApp();
    else app.refresh();
  }

  /** Shows the text of a key as a warning or an error, whichever `Rules.level` says of the key. */
  function say(key, vars) {
    Alert[LEVELS[Rules.level(key)].color](T(key, vars));
  }

  /**
   * Makes a change of the wallet, which refuses with `Rules.RuleError` before it changes
   * anything: the refusal is shown (`say`), any other error goes on.
   * @param {() => void} change
   * @returns {boolean} whether it was made
   */
  function attempt(change) {
    try { change(); }
    catch(e) {
      if(!(e instanceof Rules.RuleError)) throw e;
      say(e.key, e.vars);
      return false;
    }
    return true;
  }

  return { accept, commit, say, attempt };
}

// ---------------------------------------------------------------- the file

/** Saves the wallet in place, or opens the Project window where that is not possible. */
async function _saveNow(app) {
  const st = Store.state();
  if(!st.canSaveInPlace) { openFileDialog(app); return; }
  if(await Store.save()) Alert.ok(app.T("flash_saved"));
}

/** After a file was not opened: says that the browser did not let the page in, and nothing where a person gave up its password. */
async function _refusedAccess(T, handle, name) {
  if(handle && (await LocalFile.permission(handle)) === "granted") return;
  Alert.err(T("err_remembered_denied", { name }));
}

/** The file changed on the disk since it was read: reads it again, after asking. */
async function _reloadFromDisk(app) {
  const { T } = app;
  if(!(await Alert.ask("wrn", T("ask_reload_disk")))) return;
  try {
    if(await Store.reloadFromDisk()) { Alert.ok(T("flash_reloaded")); mountApp(); }
    else await _refusedAccess(T, Store.fileHandle(), Store.state().source.name);
  }
  catch(e) { Alert.err(problemText(T, e)); }
}

/** The file changed on the disk since it was read: writes the wallet over it, after asking. */
async function _overwrite(app) {
  if(!(await Alert.ask("wrn", app.T("ask_overwrite")))) return;
  if(await Store.save({ force: true })) Alert.ok(app.T("flash_saved"));
}

/** Opens the file the browser remembers; a click is what lets it ask for access. */
async function _openRemembered(app, handle) {
  const { T } = app;
  try {
    if(await Store.openRemembered(handle, true)) mountApp();
    else await _refusedAccess(T, handle, handle.name);
  }
  catch(e) { Alert.err(T("err_remembered", { name: handle.name, error: problemText(T, e) })); }
}

/** The padlock beside the name of a file sealed with a password. */
const _padlock = (T) => <Icon name="lock" class="sealed-lock" role="img" aria-label={T("sealed_badge")} title={T("sealed_badge")} />;

/**
 * The banner above the view for the state of the file `st`: a conflict, a failure, the example, a download to make; or null. The
 * download to make is not said over the steps of a new project (the open view, `_appView`, is theirs while the project is in no file): the
 * top bar and the last step say where the project is and how to keep it.
 */
function _fileBanner(app, st) {
  const { T } = app;
  const btn = (icon, label, fn, variant) => <Button size="sm" variant={variant} icon={icon} onClick={fn}>{label}</Button>;
  if(st.status === "conflict") {
    return <Note level="err" title={T("banner_conflict", { name: st.source.name })}>
      <row gap="sm">
        {st.sealed ? _padlock(T) : null}
        {btn("refresh", T("btn_reload_disk"), () => _reloadFromDisk(app), "primary")}
        {btn("save", T("btn_overwrite"), () => _overwrite(app))}
        {btn("save_as", T("btn_save_as"), () => openFileDialog(app))}
      </row>
    </Note>;
  }
  if(st.status === "error") {
    return <Note level="err" title={T("banner_error", { error: st.error ? problemText(T, st.error) : "" })}>
      {btn("refresh", T("btn_retry"), () => _saveNow(app))}
    </Note>;
  }
  if(st.source.kind === "example") {
    const choose = btn("folder_open", T("btn_file"), () => openFileDialog(app), "primary");
    const actions = <row gap="sm">{choose}</row>;
    Remember.file().then((handle) => {
      if(!handle) return;
      choose.classList.remove("btn-primary"); // one suggested action at a time
      actions.prepend(btn("history", T("btn_open_remembered", { name: handle.name }), () => _openRemembered(app, handle), "primary"));
    });
    return <Note level="info" title={T("banner_example")}>{actions}</Note>;
  }
  const inSteps = st.source.kind === "new" && _appView === _STEPS_VIEW;
  if(st.status === "dirty" && !st.canSaveInPlace && !inSteps) {
    return <Note level="warn" title={T("banner_download_needed")}>
      <row gap="sm">
        {btn("download", T("btn_download_copy"), () => downloadProject(app), "primary")}
        {btn("folder", T("btn_file"), () => openFileDialog(app))}
      </row>
    </Note>;
  }
  return null;
}

/**
 * The status of the file in the top bar and the footer, and its banner in `banner`.
 * @returns {{badge:Element, lock:Element, saveBtn:Element, update:(st:object) => void}} `update` shows the state `st`
 */
function _fileStatus(app, banner, footerSource) {
  const { T } = app;
  const badge = <Badge variant="tint" icon="description" class="status-badge" onClick={() => openFileDialog(app)}></Badge>;
  const lock = _padlock(T);
  const saveBtn = <Button variant="primary" icon="save" hidden onClick={() => _saveNow(app)}>{T("btn_save_now")}</Button>;
  function update(st) {
    const color = { saved: "ok", dirty: "wrn", saving: "inf", conflict: "err", error: "err" }[st.status];
    badge.color = color;
    badge.text = `${app.sourceText(st)} · ${T(STATUS_KEYS[st.status])}`;
    badge.title = T("btn_file");
    lock.hidden = !st.sealed;
    saveBtn.hidden = !st.unsaved || st.status === "saving" || st.status === "conflict";
    footerSource.textContent = app.sourceText(st);
    const b = _fileBanner(app, st);
    banner.replaceChildren(...(b ? [b] : []));
  }
  return { badge, lock, saveBtn, update };
}

// ---------------------------------------------------------------- language and theme

/** The choice of the language, kept in the wallet; the app is built again. */
function _languageSwitch(app) {
  return (
    <Select size="sm" value={app.L} title="Language · Język · Idioma" onChange={(v) => {
      app.data.settings.language = v;
      app.commit(null, { rebuild: true });
    }}>{options(Object.entries(I18N.languages()))}</Select>
  );
}

/**
 * The theme button. The choice is kept in the wallet file; a theme click alone never asks for a download (`chooseTheme`, which the
 * list of themes of the first step of a new project uses too).
 * @returns {{button:Element, show:() => void}} `show` shows the theme as it is now
 */
function _themeButton(app) {
  const { T } = app;
  // the icon names what is showing, the tooltip what a click brings
  const button = <IconBtn icon="light_mode" title={T("theme_dark")} onClick={() => chooseTheme(app, Theme.isDark() ? "light" : "dark")} />;
  function show() {
    const dark = Theme.isDark();
    button.icon = dark ? "dark_mode" : "light_mode";
    button.title = dark ? T("theme_light") : T("theme_dark");
  }
  return { button, show };
}

// ---------------------------------------------------------------- the app

/**
 * What a view is given.
 * @typedef {object} AppContext
 * @property {object} data  the open wallet
 * @property {string} L  its language
 * @property {(key:string, vars?:object) => string} T  a text in that language
 * @property {string} base  the currency the wallet counts in (`Rates.base`): "EUR", "USD" or "PLN"
 * @property {(x:number, decimals?:number) => string} money  an amount in the base currency, with its sign
 * @property {(message:?string, options?:{rebuild?:boolean}) => void} commit  after a change: has it saved and
 *   checked, shows `message`, draws the view again (`rebuild`: the whole app)
 * @property {() => boolean} accept  has the change handed to `Store.changed`, and the app built again around the wallet put back where it is refused
 * @property {() => void} refresh  draws the view again
 * @property {() => void} reload  builds the whole app again
 * @property {(st:object) => string} sourceText  where the wallet comes from, in words
 * @property {(key:string, vars?:object) => void} say  shows a text as a warning or an error
 * @property {(change:() => void) => boolean} attempt  makes a change, showing a refusal; whether it was made
 */

const App = () => {
  const data = Store.get();
  const L = Texts.lang(data);
  document.documentElement.lang = L;
  Theme.set(data.settings.theme);
  const T = (key, vars) => Texts.tr(data, key, vars);
  const base = Rates.base(data);
  const money = (x, dec = 0) => I18N.money(L, x, dec, base);

  const sourceText = (st) => st.source.kind === "example" ? T("source_example")
    : st.source.kind === "new" ? T("source_new") : T("source_local", { name: st.source.name });

  const app = { data, L, T, base, money, refresh, reload: mountApp, sourceText };
  const changes = _appChanges(app);
  // `openView(key)` opens a tab of the rail by its key (the dashboard's panel opens the calculator)
  Object.assign(app, { accept: changes.accept, commit: changes.commit, say: changes.say, attempt: changes.attempt, openView: (key) => show(key) });
  _appCurrent = app;

  // ---------------------------------------------------------- views
  const recBadge = <Badge color="wrn" size="sm" pos="top-right" hidden></Badge>;
  const views = _appViews(app, recBadge);
  // the view open before the rebuild may be gone: a category taken out, another wallet
  let current = views.some(v => v.key === _appView) ? _appView : "dashboard";
  const source = Store.state().source;
  if(source.kind === "new" && source !== _appSource) current = _STEPS_VIEW; // a project just begun starts at its steps
  _appSource = source;
  for(const v of views) v.nav = <SidebarBtn icon={v.icon} title={v.title} badge={v.badge} onClick={() => show(v.key)} />;

  const heading = <h2 class="view-title"></h2>;
  const banner = <div class="banner-slot"></div>;
  const viewSlot = <div class="view"></div>;
  const content = <Content>{heading}{banner}{viewSlot}</Content>;
  const footerWorth = <span></span>;
  const footerSource = <span></span>;

  function show(key) {
    current = key;
    _appView = key;
    for(const v of views) v.nav.active = v.key === key;
    refresh();
    if(Store.state().source.kind === "new") status.update(Store.state()); // the banner of a new project depends on the view open
    content.scrollTop = 0;
  }

  function refresh() {
    const v = views.find(x => x.key === current);
    heading.textContent = v.title;
    try { viewSlot.replaceChildren(v.render(app)); }
    catch(e) {
      console.error(e);
      viewSlot.replaceChildren(<Note level="err" title={T("err_view")}>{e.message}</Note>);
    }
    footerWorth.textContent = `${T("net_worth")}: ${money(Valuation.summary(data).net_worth)}`;
    const warns = Advice.recommendations(data).filter(r => r.level === "warn").length;
    recBadge.text = warns;
    recBadge.hidden = !warns;
  }

  const status = _fileStatus(app, banner, footerSource);
  const theme = _themeButton(app);
  const shell = (
    <Shell
      sidebar={<Sidebar>{views.map(v => v.nav)}{_appPlus(app)}</Sidebar>}
      topbar={
        <Topbar>
          <TopbarLogo img="fortress.svg" alt="">Fortress Wallet</TopbarLogo>
          <spacer />
          {status.badge}
          {status.lock}
          {status.saveBtn}
          <Button icon="folder_open" onClick={() => openFileDialog(app)}>{T("btn_file")}</Button>
          <inline fold gap="xs">{_languageSwitch(app)}{theme.button}</inline>
        </Topbar>
      }
      footer={<Footer left={<inline><Icon name="savings" size="sm" />{footerWorth}</inline>}
        center={<inline><Icon name="description" size="sm" />{footerSource}</inline>}
        right={<span tone="meta">
          <span class="foot-name">Fortress Wallet {Config.version.includes("{{") ? "" : Config.version} · </span>
          Built with <a href="https://tonkajsx.com" target="_blank" rel="noopener noreferrer">TonkaJSX</a>
        </span>} />}>
      {content}
    </Shell>
  );

  const offStore = Store.onChange(status.update);
  const offTheme = Theme.onChange(theme.show);
  _appUnsub = () => { offStore(); offTheme(); };
  theme.show();
  show(current);
  status.update(Store.state());
  return shell;
};
