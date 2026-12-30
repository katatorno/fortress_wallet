// scripts/NewProject.jsx
//
// The view "New project", first in the rail while the project is in no file. It leads through the questions: a
// first step of four frames (what a project is, the basics: the language, the theme and the currency the wallet counts in, the privacy
// of the data, and what is kept: the kinds of assets and the parts); a step for each category kept (the shares and ETFs with the import of
// an XTB export, the metals, the bonds), where what is held is entered; a step for each part the project keeps: the accounts, the
// emergency fund (its target and monthly expenses, and the accounts it lies in) and the loan and the home (with the income); and the
// end, where what the project holds is read off (the number of instruments and accounts, net worth, the categories, what the prices of
// the instruments held lack, with the way to the price window) and the project is saved as a file. A category's step opens with the way
// to the price window, the same button as its tab has (`pricesButton`), except the bonds', whose prices are counted from their rates.
// A step is put together of the panels the tabs use, none is a copy, and it changes the wallet only through the functions of the
// logic. After every change (a download of prices too) the step is drawn again, with the wallet as it is. The bar which says the changes
// are only in this tab is not drawn over the steps (`_fileBanner`): the top bar and the last step say where the project is.
// What is kept, the categories and the parts, is changed in place (`Start.keep`): what was entered stays. The ticks of the first step
// are not the wallet until "Next", and follow what the wallet gains or loses meanwhile (the plus, the settings: `_syncTicks`). The base
// currency is chosen once (`Start.base`): the first step changes it while the wallet holds nothing, and once it holds something the
// choice is shown, not offered.

let _newSource = null;   // the source of the project the steps are for: another one starts at the first step
let _newStep = "hello";  // the step open: "hello" (the first one), a category's id, "accounts", "emergency", "loan" or "done"
let _newKept = null;     // the categories ticked at the first step, until "Next" brings the wallet to them
let _newParts = null;    // the parts ticked at the first step, until "Next" brings the wallet to them
let _newSeen = null;     // the categories and the parts the wallet had when the ticks were last matched to it (`_syncTicks`)
let _newBase = null;     // the base currency chosen at the first step, until "Next" brings the wallet to it

// What the step of a known category shows besides the common panels (the form which adds an instrument, open, and the one
// table of the category's instruments): `before` the panels which come first (the import of the broker's export, for the
// equities); `panels` the panels which take the place of the common ones (the equities' tab has its instrument table and the
// table of its opening stock, the bonds their own: the form of a new bond, the table of the bonds and their periods); `help`
// the key of a sentence under the first one; `prices: false` leaves out the button which opens the price window, at the top of the step
// of every other category (the one place which does: a bond's price is counted from its rates, and the service is asked about no bond).
// A category with no entry shows the common panels alone.
const _STEP_EXTRAS = {
  equities: {
    before: (app) => [
      <stack gap="xs"><strong>{app.T("new_xtb_question")}</strong><small tone="note">{app.T("new_xtb_help")}</small></stack>,
      importPanel(app, true),
      <strong>{app.T("new_by_hand")}</strong>,
    ],
    panels: (app, category) => [buyPanel(app, [category], "held"), instrumentTable(app, [category]), openingPanel(app, category)],
  },
  bonds: { panels: (app, category) => [addBondPanel(app, category, true), bondsPanel(app, category), bondDetailsPanel(app)], help: "new_bonds_help", prices: false },
};

/**
 * The steps of a project in order: the greeting, a step for each known category the wallet has, a step for each part the project
 * keeps (`Parts.kept`: the accounts, the emergency fund, the loan and the home), the end.
 */
const _newSteps = (data) => ["hello", ...Categories.ids.filter(c => Object.hasOwn(data.categories, c)),
  ...(Parts.kept(data, "cash") ? ["accounts"] : []), ...(Parts.kept(data, "emergency") ? ["emergency"] : []),
  ...(Parts.kept(data, "loan") ? ["loan"] : []), "done"];

/** The first frame of the first step: what a project is, and the two tabs to read on in (named by their own titles). */
function _helloAbout(app) {
  const { T } = app;
  return (
    <Panel title={T("new_about_title")} icon="description">
      <stack gap="xs">
        <span>{T("new_about_text")}</span>
        <small tone="note">{T("new_about_more", { settings: T("tab_settings"), privacy: T("tab_privacy") })}</small>
      </stack>
    </Panel>
  );
}

/**
 * The second frame: the basics of the project, the language, the theme and the base currency. The base currency is a list while the
 * wallet holds nothing; where it holds something (a step was left and came back to) the list is inactive and says the currency is chosen.
 */
function _helloBasics(app) {
  const { data, T } = app;
  const free = Start.contents(data).empty, chosen = free ? _newBase ?? app.base : app.base;
  const baseList = (
    <Select value={chosen} disabled={!free} onChange={(v) => { _newBase = v; app.refresh(); }}>
      {options(Rates.BASES.map(c => [c, c]))}
    </Select>
  );
  return (
    <Panel title={T("new_basics_title")} icon="tune">
      <stack gap="sm">
        {formRow(T("set_language"), languageSelect(app))}
        {formRow(T("set_theme"), themeSelect(app))}
        {formRow(T("set_base_currency"), baseList)}
        <small tone="note">{free ? T("new_base_help") : T("new_base_chosen", { currency: app.base })}</small>
        {free && chosen !== "EUR" ? <Note level="info">{T("new_base_note", { currency: chosen })}</Note> : null}
      </stack>
    </Panel>
  );
}

/** The third frame, a frame of its own: where the data lies, what leaves the device and when, and that the file is not encrypted until a password is set for it. */
function _helloPrivacy(app) {
  const { T } = app;
  return (
    <Panel title={T("new_privacy_title")} icon="shield">
      <stack gap="xs">
        <span>{T("new_privacy_where")}</span>
        <span>{T("new_privacy_out")}</span>
        <span>{T("new_privacy_open")}</span>
      </stack>
    </Panel>
  );
}

/**
 * Matches the ticks of the first step to the wallet, the one place which does: what the wallet gained since the ticks were last matched
 * to it (a kind or a part brought in by the plus, or by the settings, whatever else is open) is ticked, what it lost is not, and every
 * other tick stays as the user left it, one not yet applied too. Without ticks yet they are the wallet's. Draws and "Next" both ask it
 * first, so neither works from ticks the wallet has left behind. A list which is there is changed in place: the boxes already drawn
 * hold it (`partTicks`), and a copy would leave them ticking a list nobody reads.
 * @param {object} data
 */
function _syncTicks(data) {
  const have = { categories: Object.keys(data.categories), parts: Parts.list(data) };
  const was = _newSeen ?? have;
  const follow = (ticked, before, now) => {
    const next = [...new Set([...(ticked ?? now).filter(x => !before.includes(x) || now.includes(x)), ...now.filter(x => !before.includes(x))])];
    if(!ticked) return next;
    ticked.splice(0, ticked.length, ...next);
    return ticked;
  };
  _newKept = follow(_newKept, was.categories, have.categories);
  _newParts = follow(_newParts, was.parts, have.parts);
  _newSeen = have;
}

/**
 * The last frame of the first step, under the three: what the project covers, in two groups, a tick for each known category and,
 * below, a tick for each part (`Parts`) with a line of what it gives. The ticks stand until "Next",
 * and follow what the wallet gains or loses meanwhile (`_syncTicks`).
 */
function _helloKeep(app) {
  const { data, T } = app;
  _syncTicks(data);
  const boxes = Categories.ids.map(c => (
    <Checkbox label={Texts.categoryLabel(data, c)} checked={_newKept.includes(c)}
      onChange={(on) => { _newKept = on ? [...new Set([..._newKept, c])] : _newKept.filter(x => x !== c); }} />
  ));
  return (
    <Panel title={T("new_keep_title")} icon="inventory_2">
      <stack gap="sm">
        <small tone="note">{T("new_keep_help")}</small>
        <strong>{T("new_kinds_heading")}</strong>
        <stack gap="xs">{boxes}</stack>
        <strong>{T("new_parts_heading")}</strong>
        <stack gap="sm">{partTicks(app, _newParts)}</stack>
      </stack>
    </Panel>
  );
}

/** The first step, four frames in this order: what a project is, the basics, the privacy of the data, and what the project covers. */
function _helloStep(app) {
  return (
    <stack gap="md">
      {_helloAbout(app)}
      {_helloBasics(app)}
      {_helloPrivacy(app)}
      {_helloKeep(app)}
    </stack>
  );
}

/**
 * The step of a category: the way to the price window (`pricesButton`, asking about this category first), its help, what the
 * category has besides (see `_STEP_EXTRAS`, which leaves the button out for the bonds), the form which adds an instrument and the one
 * table of the instruments it holds (the one of the tab); the equities have the tables of their tab and the bonds their own panels.
 */
function _categoryStep(app, category) {
  const { data, T } = app;
  const extra = Object.hasOwn(_STEP_EXTRAS, category) ? _STEP_EXTRAS[category] : {};
  const label = Texts.categoryLabel(data, category);
  return (
    <stack gap="md">
      {extra.prices === false ? null : pricesButton(app, category)}
      <small tone="note">{T("new_category_help", { category: label })}</small>
      {extra.help ? <small tone="note">{T(extra.help)}</small> : null}
      {extra.before ? extra.before(app) : null}
      {extra.panels ? extra.panels(app, category)
        : [buyPanel(app, [category], "held"), holdingsPanel(app, category)]}
    </stack>
  );
}

/** The sentence and the form of a new currency, which the step of the accounts and the step of the emergency fund without the accounts end with. */
const _currencyForm = (app) => [<small tone="note">{app.T("new_currency_help")}</small>, addCurrencyPanel(app, true)];

/** The step of the accounts: the table of the accounts and the form of a new one (where the project keeps the cash accounts), the form of a new currency. */
function _accountsStep(app) {
  return (
    <stack gap="md">
      <small tone="note">{app.T("new_accounts_help")}</small>
      {accountsPanel(app, "cash")}
      {addAccountPanel(app, "cash", true)}
      {_currencyForm(app)}
    </stack>
  );
}

/**
 * The step of the emergency fund: the panels of the tab (`emergencyPanels`, none a copy), and the form of a new currency where the
 * project keeps no cash accounts, which have no step, as an account of the fund may be in another currency.
 */
function _emergencyStep(app) {
  return (
    <stack gap="md">
      <small tone="note">{app.T("new_fund_help")}</small>
      {emergencyPanels(app, true)}
      {Parts.kept(app.data, "cash") ? null : _currencyForm(app)}
    </stack>
  );
}

/** The step of the loan and the home: the income, and the panels of the tab "Mortgage & home" (`loanPanels`, none a copy); nothing has to be entered. */
function _loanStep(app) {
  return (
    <stack gap="md">
      <small tone="note">{app.T("new_loan_help")}</small>
      {budgetPanel(app, settingsFields(app), ["income"], "new_income_title")}
      {loanPanels(app)}
    </stack>
  );
}

/**
 * What the prices of the instruments held say, as `Start.contents` counts it: how many have no price (net worth counts each as 0,
 * and the tab of their category is where one is entered) and how many the price service can be asked about, with the button which
 * opens the price window asking about the first category which has one of them; nothing where neither number is above 0.
 * @param {object} app
 * @param {{missing:number, askable:number, first:?string}} prices  `Start.contents(data).prices`
 * @returns {?Element}
 */
function _pricesPanel(app, prices) {
  const { T } = app;
  if(!prices.missing && !prices.askable) return null;
  return (
    <Panel title={T("new_prices_title")} icon="sell">
      <stack gap="sm">
        {prices.missing ? <span>{T("new_prices_missing", { count: prices.missing })}</span> : null}
        {prices.askable ? <small tone="note">{T("new_prices_ask", { count: prices.askable })}</small> : null}
        {prices.askable ? pricesButton(app, prices.first) : null}
      </stack>
    </Panel>
  );
}

/** The one place of the last step which keeps the project: two sentences on where it lies, and the two buttons, to save it as a file or to download a copy. */
const _keepPanel = (app) => (
  <Panel title={app.T("new_save_title")} icon="save">
    <stack gap="sm">
      <small tone="note">{app.T("new_save_help")}</small>
      <row gap="sm">
        <Button variant="primary" icon="save_as" onClick={() => saveProjectAs(app)}>{app.T("btn_save_as_file")}</Button>
        <Button icon="download" onClick={() => downloadProject(app)}>{app.T("btn_download_copy")}</Button>
      </row>
    </stack>
  </Panel>
);

/**
 * The last step: one sentence and what the project holds (the number of instruments, of accounts where the project keeps any, and net
 * worth, then the instruments of each category), what the prices of the instruments lack, and the one place to keep the project.
 */
function _doneStep(app) {
  const { data, T, money } = app;
  const held = Start.contents(data);
  const accounts = Parts.kept(data, "cash") || Parts.kept(data, "emergency");
  return (
    <stack gap="md">
      <Panel title={T("new_done_title")} icon="task_alt">
        <stack gap="sm">
          <small tone="note">{T("new_done_help")}</small>
          <div class="metrics">
            <Metric label={T("new_done_instruments")} value={String(held.instruments)} />
            {accounts ? <Metric label={T("new_accounts_title")} value={String(held.accounts)} /> : null}
            <Metric label={T("net_worth")} value={money(held.net_worth)} />
          </div>
          {held.categories.length
            ? <Table columns={[T("col_category"), T("new_done_instruments")]}
              rows={held.categories.map(c => [Texts.categoryLabel(data, c.category), String(c.instruments)])} />
            : null}
        </stack>
      </Panel>
      {_pricesPanel(app, held.prices)}
      {_keepPanel(app)}
    </stack>
  );
}

/**
 * Draws the step `step` of the project, scrolled to its top. After a change of the categories (`changed`) the whole app is built
 * again through `app.commit`, as the rail has a tab for each category the wallet has.
 */
function _newGo(app, step, changed = false) {
  _newStep = step;
  if(changed) app.commit(null, { rebuild: true });
  else app.refresh();
  document.querySelector(".view-title")?.scrollIntoView();
}

/**
 * "Next" of the first step: the base currency becomes the one chosen (`Start.base`), and the categories and the parts kept those
 * ticked, in place (`Start.keep`), by `app.attempt`: what was entered stays, and a refusal (a category which holds an instrument, or
 * a part which holds something, cannot be taken out) is shown, and the step stays with its ticks. The whole app is built again after a
 * change of any: it writes its amounts in the currency, and its rail has a tab for each category and part.
 */
function _helloNext(app) {
  const { data } = app;
  _syncTicks(data);
  const kept = Categories.ids.filter(c => _newKept.includes(c));
  const parts = _newParts;
  let changed = false;
  if(!app.attempt(() => { const rebased = Start.base(data, _newBase ?? app.base); changed = Start.keep(data, kept, parts) || rebased; })) return;
  _newKept = null;
  _newParts = null;
  _newSeen = null;
  _newBase = null;
  _newGo(app, _newSteps(data)[1], changed);
}

const NewProjectView = (app) => {
  const { data, T } = app;
  const source = Store.state().source;
  if(source !== _newSource) { _newSource = source; _newStep = "hello"; _newKept = null; _newParts = null; _newSeen = null; _newBase = null; } // a project begun: its first step
  const steps = _newSteps(data);
  if(!steps.includes(_newStep)) _newStep = "hello";
  const at = steps.indexOf(_newStep);
  const titles = { hello: T("new_hello_title"), accounts: T("new_accounts_title"), emergency: T("tab_emergency"), loan: T("tab_mortgage"), done: T("new_done_title") };
  const bodies = { hello: _helloStep, accounts: _accountsStep, emergency: _emergencyStep, loan: _loanStep, done: _doneStep };
  const title = Object.hasOwn(titles, _newStep) ? titles[_newStep] : Texts.categoryLabel(data, _newStep);
  const body = Object.hasOwn(bodies, _newStep) ? bodies[_newStep](app) : _categoryStep(app, _newStep);
  const next = _newStep === "hello" ? () => _helloNext(app) : () => _newGo(app, steps[at + 1]);
  return (
    <stack gap="md">
      <row gap="sm" align="center">
        <small tone="meta">{T("new_step_of", { step: at + 1, total: steps.length })}</small>
        <strong>{title}</strong>
      </row>
      {body}
      <row gap="sm">
        {at > 0 ? <Button icon="arrow_back" onClick={() => _newGo(app, steps[at - 1])}>{T("btn_back")}</Button> : null}
        {at < steps.length - 1 ? <Button variant="primary" icon="arrow_forward" onClick={next}>{T("btn_next")}</Button> : null}
      </row>
    </stack>
  );
};
