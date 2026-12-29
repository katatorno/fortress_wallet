// scripts/PriceDialog.jsx
//
// The price window, opened by the button at the top of a category's view (`pricesButton`), which gives it its category:
// what that category's instruments lack is asked first, and the window says so. The same way is given under a history
// chart which has days with no worth, for want of quotes (`missingQuotesNote`).
// Without a key: what one is for, where
// it is had, and the field which saves it. With one: what a download would send and to
// whom, and the button which starts it. Under either, what the wallet lacks, instrument
// by instrument (the days, and since when), and a note where the price download is off for want
// of an address the key may be sent to. While a download runs, the state of each question and a button which
// stops it; after it, what came of each question. Under way and after, a question
// asked once more after a refusal says so. Opening the window sends nothing; closing
// it stops a download, and so does opening another wallet. What is missing, asked,
// sent and taken is the logic's (PriceHistory, Online, Settings): this file shows it
// and calls it.

let _pricesRunning = false; // one download at a time, whichever window started it

/** A question in two cells: whose it is, and what it asks. */
function _priceQuestion(app, q) {
  const { T } = app;
  const from = { date: Dates.dayMonthYear(q.since) };
  return q.kind === "rates"
    ? [T("prices_rates_name"), T("prices_series_rates", from)]
    : [q.name, `${T("prices_series_daily", from)} · ${q.symbol}`];
}

/** A refusal of the go-between by its word, as a sentence which says what to do; a word it has none for is the service's failing. */
function _priceRefusal(app, word) {
  const { T } = app;
  return {
    key: T("prices_refused_key"), limit: T("prices_refused_limit"), symbol: T("prices_refused_symbol"), plan: T("prices_refused_plan"),
    service: T("prices_refused_service"), origin: T("prices_refused_origin"), pace: T("prices_refused_pace"),
  }[word] ?? T("prices_refused_service");
}

/** What came of a question without a result, by the reason the run gives. */
function _priceReason(app, question, reason, message) {
  const { T } = app;
  return {
    answered: T("prices_state_answered"),
    refused: question.kind === "rates" ? T("prices_reason_refused", { message }) : _priceRefusal(app, message),
    limited: T("prices_reason_limited"),
    wrong_key: T("prices_reason_wrong_key"),
    unsent: T("prices_reason_unsent"),
    no_key: T("prices_reason_no_key"),
    stopped: T("prices_reason_stopped"),
    failed: T("prices_reason_failed", { message }),
    unasked: T("prices_reason_unasked"),
    replaced: T("prices_reason_replaced"),
  }[reason];
}

/** What came of one question of a run, in a sentence or a few. */
function _priceCame(app, { question, result, reason, message }) {
  const { T, L } = app;
  if(!result) return _priceReason(app, question, reason, message);
  // the days which came, and from when to when; one day alone is said by its date, not as a span from it to itself
  const came = (count) => {
    if(!count) return T("prices_came_none");
    const [first, date] = [result.oldest, result.newest].map(day => Dates.dayMonthYear(day));
    return result.oldest === result.newest ? T("prices_came_day", { count, date }) : T("prices_came_days", { count, first, date });
  };
  const skipped = (text) => result.bad ? text : null;
  if(question.kind === "rates") {
    return [
      came(result.days),
      skipped(T("prices_came_bad_rates", { count: result.bad })),
      result.absent.length ? T("prices_came_absent", { codes: result.absent.join(", ") }) : null,
    ].filter(Boolean).join(" ");
  }
  if(result.gone) return T("prices_came_gone");
  const bad = skipped(T("prices_came_bad_rows", { count: result.bad }));
  const gap = (x) => ({ gap: I18N.percent(L, x) });
  if(!result.used) return [T("prices_came_foreign", gap(result.gap)), bad].filter(Boolean).join(" ");
  return [
    came(result.taken),
    result.gap !== null ? T("prices_came_gap", gap(result.gap)) : null,
    bad,
  ].filter(Boolean).join(" ");
}

/** A translated text with the values of its `{placeholders}` in bold; each part is set as text, never as HTML. */
const _priceBold = (text, values) => text.split(/\{(\w+)\}/).map((part, i) => i % 2 ? <strong>{values[part]}</strong> : part);

/** What a download would send, and to whom (`Online.outline`): a service nothing would go to is not named, and the rates say why they go. */
function _priceSent(app, sent) {
  const { T } = app;
  return (
    <Panel stripe color="wrn" icon="outbound" title={T("prices_sent_title")}>
      <stack gap="sm">
        {sent.prices || sent.rates
          ? [
            sent.prices ? <span>{_priceBold(T("prices_sent_prices"), { host: sent.prices.host, via: sent.prices.via,
              symbols: sent.prices.symbols.join(", "), date: Dates.dayMonthYear(sent.prices.since) })}</span> : null,
            sent.rates ? <span>{_priceBold(T("prices_sent_rates"), { host: sent.rates.host, codes: sent.rates.currencies.join(", "),
              date: Dates.dayMonthYear(sent.rates.since) })}</span> : null,
            <span>{T("prices_sent_seen")}</span>,
          ].filter(Boolean)
          : <span>{T("prices_sent_nothing")}</span>}
        <strong>{T("prices_not_sent")}</strong>
      </stack>
    </Panel>
  );
}

/**
 * What the wallet lacks (`PriceHistory.gaps`): who is asked about, who is not and why, and the totals; above them, with
 * a category which goes first and has something to ask, whose prices are asked first.
 */
function _priceMissing(app, found, first) {
  const { T, data } = app;
  const ahead = first !== null && found.list.some(q => !q.skip && q.kind !== "rates" && data.assets.find(a => a.id === q.asset_id)?.category === first);
  const asked = found.missing.filter(m => m.kind !== "rates" && m.days);
  const idle = found.list.filter(q => q.skip && q.kind !== "rates");
  const rates = found.missing.find(m => m.kind === "rates");
  const why = { none: T("prices_skip_none"), symbol: T("prices_skip_symbol"), complete: T("prices_skip_complete") };
  // what a free key does not give: days older than the year it reaches
  const old = asked.some(m => m.from < Dates.addMonths(Dates.today(), -Online.services.prices.months));
  return (
    <Panel title={T("prices_missing_title")} icon="rule">
      <stack gap="sm">
        {ahead ? <span>{T("prices_first", { category: Texts.categoryLabel(data, first) })}</span> : null}
        {asked.length
          ? <Table class="facts"
            columns={[T("col_name"), T("col_price_symbol"), T("prices_col_days"), T("prices_col_since")]}
            rows={asked.map(m => [m.name, m.symbol, m.days, Dates.dayMonthYear(m.from)])} />
          : null}
        {idle.length
          ? [<strong>{T("prices_not_asked")}</strong>,
            <ul class="facts-list">{idle.map(q => <li>{`${q.name}: ${why[q.skip]}`}</li>)}</ul>]
          : null}
        <span>{!rates ? T("prices_rates_none")
          : rates.days ? T("prices_rates_missing", { count: rates.days, date: Dates.dayMonthYear(rates.from) })
            : T("prices_rates_complete")}</span>
        <strong>{T("prices_totals", { requests: found.requests, perDay: Online.services.prices.perDay })}</strong>
        {old ? <span>{T("prices_old_days")}</span> : null}
        <small tone="note">{T("prices_effect")}</small>
      </stack>
    </Panel>
  );
}

/** The result of a run (`Online.fetchPrices`): how it went, and what came of each question. */
function _priceResult(app, res) {
  const { T } = app;
  const cell = (a) => !a.again ? _priceCame(app, a)
    : <span>{_priceCame(app, a)}<br /><small tone="note">{T("prices_came_twice")}</small></span>;
  return (
    <Panel title={T("prices_result_title")} icon="task_alt">
      <stack gap="sm">
        {res.replaced ? <Note level="warn">{T("prices_replaced")}</Note>
          : res.changed ? <Note level="ok">{T("prices_changed")}</Note>
            : <Note level="info">{T("prices_unchanged")}</Note>}
        {res.ended === "limit" && !res.replaced ? <Note level="warn">{T("prices_limit")}</Note> : null}
        {res.ended === "key" && !res.replaced ? <Note level="warn">{T("prices_wrong_key")}</Note> : null}
        {res.stopped && !res.replaced ? <Note level="warn">{T("prices_stopped")}</Note> : null}
        {res.failed !== null ? <Note level="err">{T("prices_failed", { message: res.failed })}</Note> : null}
        <Table class="facts" columns={[T("col_name"), T("prices_col_question"), T("prices_col_result")]}
          rows={res.answers.filter(a => !a.question.skip)
            .map(a => [..._priceQuestion(app, a.question), cell(a)])} />
        <small tone="note">{T("prices_requests", { count: res.requests })}</small>
      </stack>
    </Panel>
  );
}

/**
 * The questions of a run under way, each with its state, which follows what the run
 * tells: in line, waiting (with the seconds left of the wait for asking too fast), asked, or what came.
 * One whose request comes after what came of it is being asked again, and says so.
 * @returns {{element: Element, heard: (step:object) => void, halt: () => void}}
 *   `halt` ends the count of the seconds
 */
function _priceProgress(app, list) {
  const { T } = app;
  const asked = list.filter(q => !q.skip);
  const states = new Map(asked.map(q => [q, <strong>{T("prices_state_queued")}</strong>]));
  const ended = new Set(); // the questions of which an outcome was heard
  let timer = null;
  const halt = () => clearInterval(timer);

  /** A state before the outcome: `left` seconds of the wait for asking too fast, or asked, when none is left. */
  const pending = (again, left) => {
    if(left > 0) return T("prices_state_waiting", { seconds: left });
    return again ? T("prices_state_asking_again") : T("prices_state_asking");
  };

  function heard({ question, wait, outcome, message }) {
    const state = states.get(question);
    if(!state) return; // an entry which asks nothing
    halt();
    if(outcome) { ended.add(question); state.textContent = _priceReason(app, question, outcome, message); return; }
    const again = ended.has(question);
    const ends = Date.now() + wait;
    const show = () => {
      const left = Math.ceil((ends - Date.now()) / 1000);
      state.textContent = pending(again, left);
      if(left <= 0) halt();
    };
    timer = setInterval(show, 250);
    show();
  }

  const element = (
    <Panel title={T("prices_running_title")} icon="sync">
      <Table class="facts" columns={[T("col_name"), T("prices_col_question"), T("prices_col_state")]}
        rows={asked.map(q => [..._priceQuestion(app, q), states.get(q)])} />
    </Panel>
  );
  return { element, heard, halt };
}

// The price window being used is an object `w`: `app`, its `data`, the `modal` with its `body` and `foot`, `stop` (the
// controller of the download it runs, null when none), `result` (that of the last download of this window),
// `changingKey` (whether the field for a new key shows) and `render`, which draws it again.

/** The button which closes the window. */
const _priceClose = (w) => <Button onClick={() => w.modal.close()}>{w.app.T("btn_close")}</Button>;

/** Saves a change of the wallet the usual way. A refused one built the app anew: this window goes. */
function _priceCommit(w, message) {
  w.app.commit(message);
  if(Store.get() === w.data) return true;
  w.modal.close();
  return false;
}

/** Saves the key (an empty text removes it) and draws the window again. */
function _priceSaveKey(w, text, message) {
  if(!w.app.attempt(() => Settings.saveKey(w.data, text))) return;
  w.changingKey = false;
  if(_priceCommit(w, message)) w.render();
}

/** The field for a new key, which never shows the one saved. */
function _priceKeyForm(w, keyed) {
  const { T } = w.app;
  const { host, keyPage, perDay } = Online.services.prices;
  const { host: via } = Online.proxy();
  const save = (
    <Button variant="primary" icon="save" disabled
      onClick={() => _priceSaveKey(w, field.value, T("flash_price_key_saved"))}>{T("btn_save_key")}</Button>
  );
  const field = (
    <Input placeholder={T("prices_key_field")} onChange={(v) => { save.disabled = !v.trim(); }}
      onEnter={() => { if(!save.disabled) save.click(); }} />
  );
  // a text field, not a password's, which the browser neither suggests, keeps nor sends to be spelled
  for(const [name, value] of Object.entries({ autocomplete: "off", spellcheck: "false", autocapitalize: "off",
    autocorrect: "off", "aria-label": T("prices_key_field") })) field.input.setAttribute(name, value);
  return (
    <Panel title={T("prices_key_title")} icon="key">
      <stack gap="sm">
        <span>{T("prices_key_why", { perDay })}</span>
        <span>
          <a link href={keyPage} target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">
            {T("prices_key_get", { host })}</a>
        </span>
        {via ? <span>{T("prices_key_where", { via })}</span> : null}
        <row gap="sm" align="center">
          {field}
          {save}
          {keyed ? <Button onClick={() => { w.changingKey = false; w.render(); }}>{T("btn_cancel")}</Button> : null}
        </row>
      </stack>
    </Panel>
  );
}

/** The saved key, covered, with what changes or removes it. */
const _priceKeyPanel = (w) => (
  <Panel title={w.app.T("prices_key_title")} icon="key">
    <row gap="sm" align="center">
      <strong>{w.app.T("prices_key_shown", { key: Settings.shownKey(w.data) })}</strong>
      <Button size="sm" icon="edit" onClick={() => { w.changingKey = true; w.render(); }}>{w.app.T("btn_change_key")}</Button>
      <Button size="sm" icon="delete" onClick={async () => {
        if(!(await Alert.ask("wrn", w.app.T("ask_remove_price_key")))) return;
        if(w.modal.opened && !w.stop) _priceSaveKey(w, "", w.app.T("flash_price_key_removed"));
      }}>{w.app.T("btn_remove_key")}</Button>
    </row>
  </Panel>
);

/** Runs the download of `list` (`PriceHistory.gaps`), showing its progress in the window, and its result after. */
async function _priceDownload(w, list) {
  const { app, data } = w;
  const { T } = app;
  if(!Browser.can("prices") || _pricesRunning) { if(_pricesRunning) app.say("warn_prices_running"); return; }
  _pricesRunning = true;
  const run = w.stop = new AbortController();
  const progress = _priceProgress(app, list);
  const stopButton = (
    <Button variant="danger" icon="stop" onClick={() => { stopButton.disabled = true; run.abort(); }}>
      {T("btn_prices_stop")}</Button>
  );
  w.body.replaceChildren(progress.element);
  w.foot.replaceChildren(stopButton, _priceClose(w));
  let done = null;
  try {
    done = await Online.fetchPrices(data, list, { current: Store.get, signal: run.signal, onStep: progress.heard });
  }
  catch(e) { Alert.err(e.message); }
  progress.halt();
  _pricesRunning = false;
  w.stop = null;
  // a wallet which got something is saved, with the window closed meanwhile too
  if(done?.changed && !_priceCommit(w, T("flash_prices_downloaded"))) return;
  w.result = done;
  if(w.modal.opened) w.render();
}

/** Draws the window: the key form or what would be sent, the result, what is missing, and the buttons. */
function _priceRender(w) {
  const { app, data } = w;
  // after a download another wallet replaced, its result is all there is to show
  if(Store.get() !== data) {
    w.body.replaceChildren(...(w.result ? [_priceResult(app, w.result)] : []));
    w.foot.replaceChildren(_priceClose(w));
    return;
  }
  const found = PriceHistory.gaps(data, Dates.today(), w.first);
  const sent = Online.outline(found.list, Settings.keyOf(data));
  const keyed = !!Settings.shownKey(data);
  const ready = keyed && !w.changingKey;
  const can = Browser.can("prices"); // a browser which cannot stop a download, or give a request a time limit, starts none
  w.body.replaceChildren(...[
    can ? null : <Note level="warn">{app.T("browser_prices_unsupported")}</Note>,
    Online.proxy().address ? null : <Note level="warn">{app.T("prices_off")}</Note>,
    ready ? _priceSent(app, sent) : _priceKeyForm(w, keyed),
    w.result ? _priceResult(app, w.result) : null,
    _priceMissing(app, found, w.first),
    ready ? _priceKeyPanel(w) : null,
  ].filter(Boolean));
  w.foot.replaceChildren(...[
    ready ? <Button variant="primary" icon="cloud_download" disabled={!can || (!sent.prices && !sent.rates)}
      onClick={() => _priceDownload(w, found.list)}>{app.T("btn_prices_download")}</Button> : null,
    _priceClose(w),
  ].filter(Boolean));
  if(w.body.parentElement) w.body.parentElement.scrollTop = 0;
}

function _openPriceDialog(app, first) {
  const { T, data } = app;
  const w = { app, data, first, body: <stack gap="md"></stack>, foot: <row gap="sm"></row>, stop: null, result: null, changingKey: false,
    modal: null, render: () => _priceRender(w) };
  w.modal = (
    <Modal title={T("prices_title")} size="lg" once noClickAway footer={w.foot}
      onChange={(opened) => { if(!opened) leave(); }}>{w.body}</Modal>
  );
  // another wallet opened: a download here ends and says so; else nothing here is its
  const unsubscribe = Store.onChange(() => {
    if(Store.get() === data) return;
    unsubscribe();
    if(w.stop) w.stop.abort();
    else w.modal.close();
  });
  function leave() {
    unsubscribe();
    w.stop?.abort();
  }
  w.render();
  w.modal.open();
}

/** The way to the price window, at the top of every category's view: the window asks about the instruments of `category` first. */
const pricesButton = (app, category) => (
  <row><Button icon="cloud_download" title={app.T("btn_prices_help")}
    onClick={() => _openPriceDialog(app, category)}>{app.T("btn_prices")}</Button></row>
);

/**
 * What a history chart says under it where some of its days have no worth (`value` null: an instrument held, none of whose
 * stored quotes is from that day or before): from which day to which quotes are missing, said as it is, that they are not in
 * the wallet and where they are downloaded (the service may not reach so far back: nothing is promised), and the way to the
 * price window; one day which lacks them is said by its date alone; nothing where no day lacks one.
 * @param {object} app
 * @param {string} category  the one the price window asks about first
 * @param {Array<{date:string, value:?number}>} days  what `WalletHistory.portfolio` or `Bonds.history` gives
 * @returns {?Element}
 */
function missingQuotesNote(app, category, days) {
  const lacking = days.filter(d => d.value === null);
  if(!lacking.length) return null;
  const [from, to] = [lacking[0].date, lacking[lacking.length - 1].date].map(day => Dates.dayMonthYear(day));
  const said = lacking.length === 1 ? app.T("gap_quotes_day", { date: from }) : app.T("gap_quotes", { from, to });
  return <stack gap="xs"><small tone="note">{said}</small>{pricesButton(app, category)}</stack>;
}
