// scripts/Search.jsx
//
// What the form of a purchase (Buy.jsx) and the window of a quote (Quotes.jsx) share: the search of a paper, which is one question to the
// price service (`Online.search`) asked at a click, the list of what it found, a quote in a few words ("PKN · Warsaw", from `Listings.parts`),
// and the sentence each refusal comes to. Nothing is asked while a text is typed or when a form opens, only at a click of "Search"
// (or Enter in its field), and the button spins while the question is out and sends nothing a second time; an answer which comes
// when the form is gone (another paper, another wallet, another tab) is dropped (`alive`). What is found, refused or counted is the
// logic's (`Online`, `Listings`, `Settings.keyOf`); this file shows it and calls it.

/**
 * A quote in a few words: the code of the paper and the exchange as a word ("PKN · Warsaw"; the ending itself where the table of exchanges
 * lacks it, "XAUUSD · FOREX"), and a sentence which says there are none for an empty one.
 * @param {object} app
 * @param {string} symbol
 * @returns {string}
 */
function quoteLabel(app, symbol) {
  const parts = Listings.parts(symbol);
  if(!parts) return String(symbol || "") || app.T("quotes_none");
  return `${parts.code} · ${parts.exchange ? Texts.tr(app.data, parts.exchange.name) : parts.ending}`;
}

/**
 * Asks one question at a click: while it is out the button spins and a second click sends nothing; the answer, or the failure of the
 * question as a refusal, goes to `show` only if what `stamp` gave at the click, `alive`, still says the form which asked is as it was
 * (the same paper, the same day, the same wallet, still on the page).
 * @param {Element} button
 * @param {() => (() => boolean)} stamp  called at the click: notes how the form is, and gives the check which tells later if it still is
 * @param {() => Promise<object>} ask  gives what the logic gives: a result or `{refused}`
 * @param {(got:object) => void} show
 */
async function askOnce(button, stamp, ask, show) {
  if(button.loading) return;
  const alive = stamp();
  button.loading = true;
  let got;
  try { got = await ask(); }
  catch(e) { got = { refused: "failed" }; }
  button.loading = false;
  if(alive()) show(got);
}

/**
 * What a refusal of a click's question says, by its word (`Online.search`, `Online.closeOn`, `Online.rateOf`): what happened and what to do
 * about it. A word which cannot come from this page, `stopped` (no question here is given up) and `code` (the currency is chosen from the
 * wallet's, never typed), is said as the question failing, as is any word the logic may add.
 * @param {object} app
 * @param {{refused:string, first?:?string}} got
 * @returns {string}
 */
function askSaid(app, got) {
  const { T } = app;
  const first = got.first ? T("ask_refused_none_first", { first: Dates.dayMonthYear(got.first) }) : T("ask_refused_none");
  return {
    text: T("ask_refused_text"), unsent: T("ask_refused_unsent"), key: T("ask_refused_key"), none: first,
    limit: T("ask_refused_limit", { perDay: Online.services.prices.perDay }), plan: T("ask_refused_plan"), service: T("ask_refused_service"),
    origin: T("ask_refused_origin"), pace: T("ask_refused_pace"), symbol: T("ask_refused_symbol"),
  }[got.refused] ?? T("ask_refused_failed");
}

/** A found paper as a button of the list: its name, its exchange as a word, its currency, its last price with the day, and what kind of paper it is. */
function _foundRow(app, row, pick, why) {
  const { T, data } = app;
  const place = Listings.byCode(row.exchange);
  const last = row.close === null ? null
    : T("search_last", { price: Texts.amount(data, row.close, row.currency, 2), day: Dates.dayMonthYear(row.day) });
  return (
    <li>
      <button type="button" class="found" disabled={!!why} onClick={() => pick(row)}>
        <strong class="found-name">{row.name}</strong>
        <span class="found-meta">{[place ? Texts.tr(data, place.name) : row.exchange, row.currency, last].filter(Boolean).join(" · ")}</span>
        {row.etf || row.receipt ? <span class="found-kind">
          {row.etf ? <Badge size="sm" variant="tint">{T("search_etf")}</Badge> : null}
          {row.receipt ? <Badge size="sm" variant="tint" color="wrn">{T("search_receipt")}</Badge> : null}
        </span> : null}
        {why ? <small tone="note" class="found-why">{why}</small> : null}
      </button>
    </li>
  );
}

/** What the list of an answer says: the papers found, or that none were, with a word on the rows left out for an exchange the app does not know. */
function _foundList(app, got, pick, why) {
  const { T } = app;
  if(got.refused) return [<Note level="warn">{askSaid(app, got)}</Note>];
  return [
    got.rows.length ? <ul class="found-list" aria-label={T("search_results")}>{got.rows.map(r => _foundRow(app, r, pick, why(r)))}</ul>
      : <Note level="info">{T("search_none")}</Note>,
    got.skipped ? <small tone="note">{T("search_skipped", { count: got.skipped })}</small> : null,
  ].filter(Boolean);
}

/**
 * What stands in place of the search where it cannot be made: the page has no go-between, the browser cannot give a question a time limit, or
 * there is no key (then the way to the price window, where it is saved). Null where the search can be made.
 * @returns {?Element}
 */
function _searchOff(app, category, byHand) {
  const { T, data } = app;
  if(!Browser.can("prices")) return <small tone="note">{T("browser_prices_unsupported")}</small>;
  if(Online.proxy().address === "") return <small tone="note">{T("search_off")}</small>;
  if(Settings.keyOf(data)) return null;
  return <stack gap="xs"><small tone="note">{byHand ? T("search_need_key") : T("search_need_key_quotes")}</small>{pricesButton(app, category)}</stack>;
}

/**
 * The search of a paper: a field and the button "Search" (Enter in the field too), under them how many questions of the day it
 * uses, and what came of it, as buttons which choose a paper. What was typed and the answer are kept in `memo`, an object of the form which
 * asked, and given back when the search is drawn again (the way back from a paper chosen, the other mode of the form): an answer is paid for.
 * Without a key, a go-between or a browser which can ask, one sentence in place of all that (and the way to the price window where a key is lacking).
 * @param {object} app
 * @param {{category: string, onPick: (row:object) => void, stamp: () => (() => boolean), why?: (row:object) => ?string, memo?: object}} options
 *   `category` is the one the price window opens for; `stamp` is `askOnce`'s; `why` gives a row the reason it may not be chosen, or null;
 *   `memo` keeps the text and the answer for the form (none: not kept); `byHand` is false where no paper is typed below the search (the window of
 *   the quotes), and the sentence with no key does not offer it
 * @returns {Element}  `.focus()` puts the cursor in the field
 */
function paperSearch(app, { category, onPick, stamp, why = () => null, memo = {}, byHand = true }) {
  const { data, T } = app;
  const off = _searchOff(app, category, byHand);
  if(off) return off;
  const out = <stack gap="xs"></stack>;
  const field = <Input placeholder={T("search_placeholder")} onChange={() => { memo.text = field.value; }} onEnter={() => go()} />;
  field.input.setAttribute("aria-label", T("search_placeholder"));
  const button = <Button icon="search" onClick={() => go()}>{T("btn_search")}</Button>;
  const go = () => askOnce(button, stamp,
    () => Online.search(field.value, { key: Settings.keyOf(data) }), (got) => {
      memo.got = got.refused ? null : got;
      out.replaceChildren(..._foundList(app, got, onPick, why));
    });
  if(memo.text) field.value = memo.text;
  if(memo.got) out.replaceChildren(..._foundList(app, memo.got, onPick, why));
  const el = (
    <stack gap="xs">
      <row gap="sm" align="center">{field}{button}</row>
      <small tone="note">{T("search_cost", { perDay: Online.services.prices.perDay })}</small>
      {out}
    </stack>
  );
  el.focus = () => field.focus();
  return el;
}
