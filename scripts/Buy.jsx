// scripts/Buy.jsx
//
// The form which adds a paper to the wallet, for the tabs of the equities and of the categories counted in units and for the steps of a new
// project: "I bought" (a purchase, `Purchases.record`: what, when, how many, for how much and where the money came from, in one step) and
// "I have held for long" (what is held today, `Purchases.hold`: what and how many; the day and the amount are for him to give or not). The paper is
// found by a search (Search.jsx), or taken from those the wallet holds, or typed by hand, or, for metals, chosen from the list the app knows
// (`Categories.metalList`, in the units the list gives); a paper found carries its symbol, its ticker for the broker's records and its currency,
// so none of those is a field here. Nothing is asked of the network but at the click of "Search", "Get the price of that day" or "Get the rate";
// what a click asks is `Online`'s, what is counted is `Purchases`', what is booked is the logic's, and a refusal is shown by `app.attempt`. A browser which cannot
// give a request a time limit (`Browser.can("rates")`) has neither the button of the price of a day nor that of the rate: a sentence says so, and the price and the rate are typed.

/** The names of the days of the week, from Sunday, as the keys of their texts. */
const _WEEKDAYS = ["weekday_sun", "weekday_mon", "weekday_tue", "weekday_wed", "weekday_thu", "weekday_fri", "weekday_sat"];

/**
 * Where the money of a purchase comes from, for a form: "from outside the app" (the first, chosen) and each account of the project which
 * the wallet can book on (`Parts.allows`) and which holds something, with its balance. Null where there is no such account: the money
 * of a purchase can only come from outside, and the form does not ask.
 * @param {object} app
 * @returns {?Element}
 */
function sourceSelect(app) {
  const { data, T } = app;
  const accounts = data.cash.filter(c => Parts.allows(data, c.role) && Number(c.amount) > 0);
  if(!accounts.length) return null;
  const named = accounts.map(c => [c.id, T("source_account", { name: c.name, balance: Texts.amount(data, c.amount, c.currency || "EUR") })]);
  return <Select value="" class="select-fit">{options([["", T("source_outside")], ...named])}</Select>;
}

/** The instruments of `categories` held (not sold out), as the options of a choice, with the one which asks for none first. */
function _heldOptions(app, categories) {
  const { data, T } = app;
  const held = Valuation.positions(data).filter(p => categories.includes(p.category) && !Instruments.soldOut(data, p));
  return held.length ? [["", T("buy_held_none")], ...held.map(p => [p.id, `${p.name} (${p.currency})`])] : null;
}

/** A paper in a few words, for the line which stays when it is chosen: "Orlen SA · Warsaw · PLN". */
function _paperLine(app, paper) {
  const place = Listings.exchangeOf(paper.symbol);
  return [paper.name, place ? Texts.tr(app.data, place.name) : null, paper.currency].filter(Boolean).join(" · ");
}

/** What the close of a day of a paper is asked with (`PriceHistory.closeQuestion`), or null for one with no quotes: a paper typed by hand has none. */
const _paperQuote = (paper) => PriceHistory.closeQuestion({ category: paper.category, ticker: paper.ticker, unit: paper.unit, price_symbol: paper.symbol });

/** The paper as `Purchases` reads it before a bucket is chosen: the id of one the wallet holds, else the fields of a new one. */
const _paperFields = (paper) => paper.kind === "held" ? paper.id
  : { name: paper.name, ticker: paper.ticker, symbol: paper.symbol, currency: paper.currency, unit: paper.unit };

/** The paper as `Purchases` takes it: the id of one the wallet holds, else the fields of a new one, in the bucket chosen. */
function _paperSpec(b) {
  const fields = _paperFields(b.paper);
  return typeof fields === "string" ? fields : { ...fields, bucket: b.bucket.value };
}

/** The unit a paper is counted in where it is not the piece ("g", "oz"), else null. */
const _unitOf = (paper) => paper?.unit && paper.unit !== "pcs" ? paper.unit : null;

/** The instrument the paper chosen is in the wallet already (`Purchases.existing`: the one a purchase takes, no second made), or undefined. */
const _have = (b) => b.paper ? Purchases.existing(b.data, _paperFields(b.paper), b.categories) : undefined;

/** The papers of the list of metals, in the units it gives: the paper of the metal chosen and the unit chosen. */
function _metalPaper(b) {
  const m = b.list.find(x => x.ticker === b.metal.value);
  return { kind: "metal", name: Texts.tr(b.data, m.name), ticker: m.ticker, symbol: "", currency: m.currency, unit: b.units.value || m.unit, category: b.category };
}

/** The fields of the form, with the values they begin with. */
function _buyFields(b) {
  const { app, data, T } = b;
  const again = () => { b.token++; if(b.paper) _settle(b); _draw(b); };
  Object.assign(b, {
    date: <DatePicker format="%Y-%m-%d" value={Dates.today()} onChange={() => { b.token++; _dropTaken(b); }} />,
    since: <DatePicker format="%Y-%m-%d" />,
    qty: <NumberInput step="any" min="0" onChange={() => _refresh(b)} />,
    amount: <NumberInput step="any" min="0" onChange={() => { b.fetched = null; _edited(b); }} />,
    currency: <Select onChange={() => { _dropOtherCurrency(b); _edited(b); }}>{options(Rates.currencies(data).map(c => [c, c]))}</Select>,
    second: <small tone="note"></small>, dayLine: <small tone="note"></small>, rateLine: <small tone="note"></small>,
    // `taken` while the price of a day stands as it came; `fetched`, its currency, while its figure has not been typed over
    taken: null, fetched: null,
    source: sourceSelect(app), fee: <NumberInput value={0} min="0" step="0.01" />,
    rate: <NumberInput step="any" min="0" />,
    bucket: <Select>{options(bucketOptions(app, b.categories))}</Select>,
  });
  b.per = _perToggle(b, "all");
  b.dayButton = <Button icon="event" onClick={() => _takeDayPrice(b)}>{T("btn_price_of_day")}</Button>;
  b.rateButton = <Button icon="currency_exchange" onClick={() => _takeRate(b)}>{T("btn_rate_fetch")}</Button>;
  b.modeToggle = <Toggle value={b.mode} onChange={(mode) => { b.mode = mode; again(); }}>
    <ToggleBtn value="bought" label={T("buy_mode_bought")} /><ToggleBtn value="held" label={T("buy_mode_held")} />
  </Toggle>;
}

/** The toggle between the price for all and the price for one unit, the unit named where the paper is counted in one which is not the piece. */
function _perToggle(b, value) {
  const { T } = b;
  const unit = _unitOf(b.paper);
  return (
    <Toggle value={value} onChange={() => _edited(b)}>
      <ToggleBtn value="all" label={T("buy_for_all")} /><ToggleBtn value="each" label={unit ? T("buy_per_unit_of", { unit }) : T("buy_per_unit")} />
    </Toggle>
  );
}

/** The line next to the button of the price of a day, as it is before a price is taken: what a question costs. */
function _costLine(b) {
  b.dayLine.textContent = b.T("search_cost", { perDay: Online.services.prices.perDay });
}

/** The figure was changed by the person: it is theirs from now on, no price taken, and the line of the day it was taken for goes. */
function _edited(b) {
  b.taken = null;
  _costLine(b);
  _refresh(b);
}

/**
 * What a change of the day or of the paper takes away: a price taken for the day before (the field is empty again and the toggle as it was) with the
 * line of its day, which gives its place back to the cost of a question. An amount the person typed stays, and so does a quantity.
 */
function _dropTaken(b) {
  if(b.taken) {
    b.amount.value = "";
    b.per.value = b.taken.per;
    b.taken = b.fetched = null;
    _refresh(b);
  }
  _costLine(b);
}

/**
 * A price fetched is one in the currency of its paper, so where the purchase is counted in another the figure goes: it is not to be read as a price
 * in that one. The toggle goes back where it still stands as the price left it. A figure typed stays.
 */
function _dropOtherCurrency(b) {
  if(!b.fetched || b.fetched === b.currency.value) return;
  if(b.taken) b.per.value = b.taken.per;
  b.amount.value = "";
  b.taken = b.fetched = null;
}

/** What the other of the price and the amount is, written under them as the fields are filled: nothing till they make it. */
function _refresh(b) {
  const { data, T } = b;
  const all = b.per.value === "all";
  const made = Purchases.figures({ quantity: b.qty.value, ...(all ? { amount: b.amount.value } : { price: b.amount.value }) });
  const own = b.currency.value;
  const unit = _unitOf(b.paper);
  b.second.textContent = !made ? "" : all ? T(unit ? "buy_second_each_unit" : "buy_second_each", { price: Texts.price(data, made.price, own), unit })
    : T("buy_second_all", { amount: Texts.amount(data, made.amount, own, 2) });
}

/** The day, the amount and the currency the form says: a paper chosen sets the currency of the purchase to its own, and the rate it may need. */
function _settle(b) {
  const { data } = b;
  const own = b.paper.currency, wallet = Rates.currencies(data);
  b.currency.replaceChildren(...options((wallet.includes(own) ? wallet : [own, ...wallet]).map(c => [c, c])));
  b.currency.value = own;
  b.currency.disabled = b.mode === "held";
  _dropTaken(b);
  _dropOtherCurrency(b);
  b.rateLine.textContent = "";
  _refresh(b);
}

/** Makes `paper` the one chosen: the fields are set for it, answers of questions of the paper before it are dropped, the cursor goes to the day. */
function _choose(b, paper) {
  b.paper = paper;
  b.token++;
  _settle(b);
  _draw(b);
  (b.mode === "bought" ? b.date : b.qty).focus();
}

/** Takes back the choice of a paper: the search is there again. */
function _unchoose(b) {
  b.paper = b.list.length ? _metalPaper(b) : null;
  b.token++;
  if(b.paper) _settle(b);
  _draw(b);
}

/** The check a question of a click keeps for its answer: the paper and the day as they were, the wallet the same, the form still on the page. */
function _stamp(b) {
  const token = b.token;
  return () => b.token === token && Store.get() === b.data && b.root.isConnected;
}

/**
 * "Get the price of that day": one question of the day's, the close of the paper on the day of the purchase, or of the last session before it.
 * The price goes into the field as the price of one unit (in the paper's currency), and the line next to the button says which day it is of;
 * the toggle was as it was before it, and is given back (the field is emptied) when the price is taken away by a change of the day, the paper, its
 * unit or the currency.
 */
function _takeDayPrice(b) {
  const { app, data, T, paper } = b;
  const quote = _paperQuote(paper);
  if(!quote) return;
  const asked = b.date.value;
  askOnce(b.dayButton, () => _stamp(b),
    () => Online.closeOn(quote.symbol, asked, { key: Settings.keyOf(data), metal: quote.metal, units: quote.units }),
    (got) => {
      if(got.refused) { b.dayLine.textContent = askSaid(app, got); return; }
      b.taken ??= { per: b.per.value };
      b.per.value = "each";
      b.amount.value = got.close;
      b.currency.value = b.fetched = paper.currency;
      const day = { day: Dates.dayMonthYear(got.day), weekday: T(_WEEKDAYS[Dates.weekday(got.day)]) };
      const said = !got.why ? "buy_price_day" : got.why === "not_yet" ? "buy_price_pending" : "buy_price_earlier";
      b.dayLine.textContent = T(said, { ...day, asked: Dates.dayMonthYear(asked) });
      _refresh(b);
    });
}

/** "Get the rate": today's rate of the paper's currency, from the rate service, into the field; one question, no key, nothing of the 20 of the day. */
function _takeRate(b) {
  const { app, T, paper } = b;
  askOnce(b.rateButton, () => _stamp(b), () => Online.rateOf(paper.currency, {}), (got) => {
    if(got.refused) { b.rateLine.textContent = askSaid(app, got); return; }
    b.rate.value = got.rate;
    b.rateLine.textContent = T("buy_rate_from", { date: Dates.dayMonthYear(got.date), rate: I18N.number(app.L, got.rate, 4) });
  });
}

/** The line the paper stays as once chosen, with the way back. */
function _summary(b) {
  const { app, T } = b;
  return (
    <row gap="sm" align="center">
      <strong class="paper-line">{_paperLine(app, b.paper)}</strong>
      <Button size="sm" icon="edit" onClick={() => _unchoose(b)}>{T("btn_change_paper")}</Button>
    </row>
  );
}

/** A paper of the wallet's own, chosen from those it holds. */
function _heldChoice(b) {
  const { app, T } = b;
  const list = _heldOptions(app, b.categories);
  if(!list) return null;
  const pick = (id) => {
    const a = id && b.data.assets.find(x => x.id === id);
    if(a) _choose(b, { kind: "held", id: a.id, name: a.name, ticker: a.ticker, symbol: a.price_symbol, currency: a.currency, unit: a.unit, category: a.category });
  };
  const select = <Select onChange={pick} aria-label={T("buy_held_pick")}>{options(list)}</Select>;
  return formRow(T("buy_held_pick"), select);
}

/** A paper typed by hand, folded: a name, its currency and, where the category has units, its unit; it has no quotes. */
function _manualChoice(b) {
  const { data, T } = b;
  const name = <Input aria-label={T("buy_manual_name")} placeholder={T("buy_manual_name")} />;
  const currency = <Select>{options(Rates.currencies(data).map(c => [c, c]))}</Select>;
  const unit = b.categories.some(c => Categories.hasUnit(c)) ? <Input value={b.list[0]?.unit ?? "pcs"} aria-label={T("col_unit")} /> : null;
  const use = (
    <Button icon="check" onClick={() => {
      if(!name.value.trim()) { b.app.say("warn_name_required"); return; }
      _choose(b, { kind: "manual", name: name.value.trim(), ticker: "", symbol: "", currency: currency.value, unit: unit ? unit.value : "pcs", category: b.category });
    }}>{T("btn_use_paper")}</Button>
  );
  return (
    <Expander title={T("buy_manual_title")} icon="edit_note">
      <stack gap="sm">
        <small tone="note">{T("buy_manual_help")}</small>
        <row gap="sm" align="center">{name}{currency}{unit}{use}</row>
      </stack>
    </Expander>
  );
}

/** The choice of a metal of the list and the unit it is held in, which follows it. */
function _metalChoice(b) {
  const { data, T } = b;
  const settle = () => {
    const m = b.list.find(x => x.ticker === b.metal.value);
    b.units.replaceChildren(...options(m.units.map(u => [u.unit, Texts.tr(data, u.name)])));
    b.units.value = m.unit;
    b.paper = _metalPaper(b);
    b.token++;
    _settle(b);
    _draw(b);
  };
  b.metal ??= <Select onChange={settle}>{options(b.list.map(m => [m.ticker, Texts.tr(data, m.name)]))}</Select>;
  b.units ??= <Select onChange={() => { b.paper = _metalPaper(b); b.token++; _dropTaken(b); _refresh(b); _draw(b); }}></Select>;
  if(!b.units.children.length) {
    const m = b.list[0];
    b.units.replaceChildren(...options(m.units.map(u => [u.unit, Texts.tr(data, u.name)])));
    b.units.value = m.unit;
  }
  return formRow(T("field_metal"), b.metal, b.units);
}

/**
 * The line under the paper chosen which says the wallet holds it already (`_have`): in which bucket (so none is asked), and that a purchase adds
 * to it, or, in the mode of what is held for long, that a paper with a quantity is refused (`Purchases.holds`) before the fields are filled.
 */
function _haveNote(b) {
  const have = _have(b);
  if(!have) return null;
  const key = b.mode === "bought" ? "buy_have" : Purchases.holds(b.data, have) ? "buy_have_held_refused" : "buy_have_held_empty";
  return formNote(<small tone="note" class="have">{b.T(key, { bucket: have.bucket })}</small>);
}

/** The rows of the first line of the form, "what": the paper chosen, or how it is chosen. */
function _whatRows(b) {
  const { app, T } = b;
  if(b.paper && b.paper.kind !== "metal") return [formRow(T("buy_what"), _summary(b)), _haveNote(b)].filter(Boolean);
  if(b.list.length) return [_metalChoice(b), _haveNote(b), formNote(_manualChoice(b))].filter(Boolean);
  const search = paperSearch(app, { category: b.category, onPick: (row) => _choose(b, {
    kind: "found", name: row.name, ticker: row.ticker, symbol: row.symbol, currency: row.currency, unit: "pcs", category: b.category, close: row.close }),
  stamp: () => _stamp(b), memo: (b.memo ??= {}) });
  return [formRow(T("buy_what"), search), _heldChoice(b), formNote(_manualChoice(b))].filter(Boolean);
}

/** The line under the quantity of a metal held in grams: what the price is of, and why what is downloaded is divided. */
const _gramNote = (b) => {
  const m = b.paper?.kind === "metal" ? b.list.find(x => x.ticker === b.paper.ticker) : null;
  const per = m && m.units.find(u => u.unit === b.paper.unit)?.in_ounce;
  return m && per !== undefined && per !== 1 ? formNote(<small tone="note">{b.T("buy_gram_note")}</small>) : null;
};

/** The rows of the figures: when, how many, the price of the day (its button), for how much (with its second form) and, where the wallet lacks the currency, the rate. */
function _figureRows(b) {
  const { data, T, paper } = b;
  const held = b.mode === "held";
  const quoted = !held && paper ? _paperQuote(paper) : null;
  const asks = Browser.can("rates"); // a browser which cannot give a request a time limit asks nothing here: the price and the rate are typed
  const unit = _unitOf(paper);
  const lacking = paper && !Rates.currencies(data).includes(paper.currency);
  return [
    formRow(T(held ? "buy_when_held" : "buy_when"), held ? b.since : b.date),
    formRow(unit ? T("buy_how_many_unit", { unit }) : T("buy_how_many"), b.qty),
    _gramNote(b),
    quoted ? formNote(asks ? <row class="day-price" gap="sm" align="center">{b.dayButton}{b.dayLine}</row> : <small tone="note">{T("buy_price_by_hand")}</small>) : null,
    formRow(T(held ? "buy_how_much_held" : "buy_how_much"), b.amount, b.currency, b.per),
    formNote(b.second),
    lacking ? formRow(T("buy_rate_field", { currency: paper.currency }), b.rate, asks ? b.rateButton : null) : null,
    lacking ? formNote(<small tone="note">{[asks ? T("buy_rate_help", { currency: paper.currency }) : T("buy_rate_by_hand", { currency: paper.currency }),
      asks ? null : T("browser_rates_unsupported"), b.source && !held ? T("buy_rate_account") : null].filter(Boolean).join(" ")}</small>, b.rateLine) : null,
  ].filter(Boolean);
}

/** What the form asks after the figures: where the money comes from, the bucket where there are several, and the fee, folded. */
function _moreRows(b) {
  const { T } = b;
  const bought = b.mode === "bought";
  return [
    bought && b.source ? formRow(T("field_source"), b.source) : null,
    bucketOptions(b.app, b.categories).length > 1 && !_have(b) ? formRow(T("col_bucket"), b.bucket) : null,
    bought ? <Expander title={T("buy_more")} icon="tune">{formRow(T("field_fee_base"), b.fee)}</Expander> : null,
  ].filter(Boolean);
}

/** Draws the form again for the state it is in: the mode, the paper, the currency the wallet lacks. The fields keep what was typed in them. */
function _draw(b) {
  const { T } = b;
  b.per = _perToggle(b, b.per.value); // it names the unit of the paper
  b.body.replaceChildren(
    <row>{b.modeToggle}</row>,
    <small tone="note">{T(b.mode === "bought" ? "buy_help_bought" : "buy_help_held")}</small>,
    ..._whatRows(b),
    ...(b.paper ? [..._figureRows(b), ..._moreRows(b), <row><Button variant="primary" icon="add" onClick={() => _submit(b)}>
      {T(b.mode === "bought" ? "btn_buy_add" : "btn_add")}</Button></row>] : []),
  );
}

/** What a purchase says when it is made: how many of what, for how much, the account which paid and what it has left, the currency added, and the broker's. */
function _boughtSaid(b, r) {
  const { data, T } = b;
  const own = b.currency.value;
  const said = [T("flash_buy_done", { quantity: Texts.quantity(data, b.qty.value, b.paper.unit), name: r.name, day: Dates.dayMonthYear(r.day),
    amount: Texts.amount(data, Purchases.figures({ quantity: b.qty.value, price: r.price }).amount, own, 2) })];
  const account = b.source?.value ? data.cash.find(c => c.id === b.source.value) : null;
  if(account) said.push(T("flash_buy_from", { account: account.name, taken: Texts.amount(data, -r.booked, account.currency || "EUR"),
    left: Texts.amount(data, account.amount, account.currency || "EUR") }));
  if(r.currency) said.push(T("flash_buy_currency", { code: r.currency }));
  if(r.buckets.length) said.push(T("flash_rebalanced", { buckets: r.buckets.join(", ") }));
  const made = data.assets.find(a => a.id === r.assetId);
  if(Xtb.tickerOf(made.price_symbol)) said.push(T("flash_buy_broker"));
  return said.join(" ");
}

/** Records the purchase (`Purchases.record`); what the fields say is given as it is, the logic checks it. */
function _submitBought(b) {
  const { app, data } = b;
  const all = b.per.value === "all";
  let done;
  if(!app.attempt(() => {
    done = Purchases.record(data, { paper: _paperSpec(b), date: b.date.value, quantity: b.qty.value, currency: b.currency.value, fee: b.fee.value,
      from: b.source?.value || null, rate: b.rate.value, ...(all ? { amount: b.amount.value } : { price: b.amount.value }) });
  })) return;
  app.commit(_boughtSaid(b, done));
}

/** Records what is held for long (`Purchases.hold`): the day and the amount are given when they are, and only then. */
function _submitHeld(b) {
  const { app, data, T } = b;
  const all = b.per.value === "all";
  let done;
  if(!app.attempt(() => {
    done = Purchases.hold(data, { paper: _paperSpec(b), quantity: b.qty.value, bought: b.since.value, rate: b.rate.value, current: b.paper.close,
      ...(Base.isBlank(b.amount.value) ? {} : all ? { amount: b.amount.value } : { price: b.amount.value }) });
  })) return;
  app.commit([T("flash_hold_done", { quantity: Texts.quantity(data, done.quantity, b.paper.unit), name: done.name }),
    done.currency ? T("flash_buy_currency", { code: done.currency }) : null,
    done.buckets.length ? T("flash_rebalanced", { buckets: done.buckets.join(", ") }) : null].filter(Boolean).join(" "));
}

/** The click of the one button which saves, as the mode is. */
function _submit(b) {
  if(b.mode === "bought") _submitBought(b);
  else _submitHeld(b);
}

/**
 * The form which adds a paper to the wallet, for the buckets of `categories`, in a panel which is open (the tabs show it open, high above the
 * tables, and so do the steps of a new project). `mode` is the one it begins with: "bought" in a tab, "held" in the steps of a new project,
 * where what is held is what the owner begins with.
 * @param {object} app
 * @param {string[]} categories
 * @param {"bought"|"held"} [mode]
 * @returns {Element}
 */
function buyPanel(app, categories, mode = "bought") {
  const { data, T } = app;
  const category = categories[0];
  const b = { app, data, T, categories, category, mode, paper: null, token: 0, list: categories.length === 1 ? Categories.metalList(category) : [],
    body: <stack gap="sm"></stack> };
  _buyFields(b);
  b.root = <Panel title={T("buy_title")} icon="add_shopping_cart" class="buy">{b.body}</Panel>;
  if(b.list.length) { _metalChoice(b); b.paper = _metalPaper(b); _settle(b); }
  _draw(b);
  return b.root;
}
