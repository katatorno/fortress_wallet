// scripts/Transactions.jsx
//
// Buy / sell / adjust, with the price in the currency it was paid in (the instrument's by default) and, for a sale, where the money goes
// (an account of the project, or nowhere: out of the wealth), for a purchase where the money comes from (an account, or from outside
// the app, which touches none: `sourceSelect` of Buy.jsx, in the place the sale's row has), cash deposits and
// withdrawals, and both histories (the form of a cash movement where the project keeps the cash accounts or the emergency fund,
// `Parts.kept`, the log of them where there is a movement). Deleting a transaction undoes it: quantity = opening quantity +
// transactions.

/**
 * Where the money of a sale goes, for the form of a new transaction: the accounts the project can book on (`Parts.allows`: the parts their
 * role needs are kept, which no role has without the cash accounts or the emergency fund, as for the form of a cash movement), one option for
 * each, the first chosen, and last "out of the wealth", the one which books nothing. Null where there is no account to book on: the sale
 * leaves the wealth, as ever.
 */
function _proceedsSelect(app) {
  const { data, T } = app;
  const accounts = data.cash.filter(c => Parts.allows(data, c.role));
  if(!accounts.length) return null;
  return (
    <Select value={accounts[0].id} class="select-fit">
      {options([...accounts.map(c => [c.id, T("proceeds_to_account", { name: c.name, currency: c.currency || "EUR" })]), ["", T("proceeds_outside")]])}
    </Select>
  );
}

/** The form of a new transaction. */
function _transactionForm(app, pos, byId) {
  const { data, T } = app;
  const first = pos[0];
  const price = <NumberInput value={first ? Number(first.price) : 0} min="0" step="any" />;
  const currency = <Select value={first?.currency || app.base}>{options(Rates.currencies(data).map(c => [c, c]))}</Select>;
  const instrument = (
    <Select onChange={(id) => {
      price.value = Number(byId[id].price);
      currency.value = byId[id].currency;
    }}>
      {options(pos.map(p => [p.id, `${p.name} (${p.currency})`]))}
    </Select>
  );
  const proceeds = _proceedsSelect(app);
  // the row of the money of a sale, there for a sale only
  const proceedsRows = proceeds && (
    <stack gap="sm" hidden>
      {formRow(T("field_proceeds"), proceeds)}
      {formNote(<small tone="note">{T("proceeds_help")}</small>)}
    </stack>
  );
  const source = sourceSelect(app);
  // the row of the money of a purchase, in the same place, for a purchase only
  const sourceRows = source && (
    <stack gap="sm">
      {formRow(T("field_source"), source)}
      {formNote(<small tone="note">{T("source_help")}</small>)}
    </stack>
  );
  const type = (
    <Toggle value="buy" onChange={(kind) => {
      if(proceedsRows) proceedsRows.hidden = kind !== "sell";
      if(sourceRows) sourceRows.hidden = kind !== "buy";
    }}>
      {Transactions.TYPES.map(t => <ToggleBtn value={t} label={Texts.txLabel(data, t)} />)}
    </Toggle>
  );
  const date = <DatePicker format="%Y-%m-%d" value={Dates.today()} />;
  const qty = <NumberInput step="any" />;
  const fee = <NumberInput value={0} min="0" step="0.01" />;
  const updatePrice = <Checkbox checked label={T("field_update_price")} />;
  const note = <Input />;

  return (
    <Panel title={T("new_transaction_title")} icon="add_shopping_cart" flex="1">
      <stack gap="sm">
        {formRow(T("field_instrument"), instrument)}
        {formRow(T("field_type"), type)}
        {formRow(T("field_date"), date)}
        {formRow(T("field_quantity_tx"), qty)}
        {formRow(T("field_unit_price"), price, currency)}
        {formRow(T("field_fee_base"), fee)}
        {proceedsRows}
        {sourceRows}
        {formRow("", updatePrice)}
        {formRow(T("field_note"), note)}
        <row><Button variant="primary" icon="add" onClick={() => {
          const aid = instrument.value;
          const q = qty.value;
          const to = proceeds && type.value === "sell" ? proceeds.value : null; // the account of the sale's money; none: nowhere
          const from = source && type.value === "buy" ? source.value || null : null; // the account a purchase is paid from; none: from outside the app
          let booked = 0;
          if(!app.attempt(() => {
            booked = Transactions.record(data, { assetId: aid, type: type.value, quantity: q, price: price.value, fee: fee.value, date: date.value,
              note: note.value, updatePrice: updatePrice.checked, currency: currency.value, proceeds: to, source: from });
          })) return;
          const said = T("flash_transaction", { type: Texts.txLabel(data, type.value), name: byId[aid].name, quantity: String(q) });
          const account = booked ? data.cash.find(c => c.id === (to ?? from)) : null;
          const paid = account && from ? T("flash_buy_from", { account: account.name, taken: Texts.amount(data, -booked, account.currency || "EUR"),
            left: Texts.amount(data, account.amount, account.currency || "EUR") }) : null;
          app.commit(account ? `${said}. ${paid ?? T("flash_transaction_proceeds", { account: account.name, amount: Texts.amount(data, booked, account.currency || "EUR") })}` : said);
        }}>{T("btn_add_transaction")}</Button></row>
      </stack>
    </Panel>
  );
}

/** The form of a cash deposit or withdrawal. */
function _cashMovementForm(app) {
  const { data, T } = app;
  const account = <Select>{options(data.cash.map(c => [c.id, c.name]))}</Select>;
  const amount = <NumberInput step="0.01" />;
  const date = <DatePicker format="%Y-%m-%d" value={Dates.today()} />;
  const note = <Input />;
  return (
    <Panel title={T("cash_op_title")} icon="payments" flex="1">
      <stack gap="sm">
        {formRow(T("col_account"), account)}
        {formRow(T("field_amount_signed"), amount)}
        {formRow(T("field_date"), date)}
        {formRow(T("field_note"), note)}
        <row><Button variant="primary" icon="save" onClick={() => {
          let booked;
          if(!app.attempt(() => {
            booked = Cash.record(data, { accountId: account.value, amount: amount.value, date: date.value, note: note.value });
          })) return;
          const currency = data.cash.find(c => c.id === account.value).currency;
          app.commit(T("flash_cash_op", { amount: Texts.amount(data, booked, currency) }));
        }}>{T("btn_save")}</Button></row>
      </stack>
    </Panel>
  );
}

/** The transactions, newest first, with the deletion of some of them. */
function _transactionHistory(app, byId) {
  const { data, T, money } = app;
  if(!data.transactions.length) return <Empty icon="receipt_long" description={T("tx_empty")} />;
  const rows = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date)).map(t => ({
    ...t, instrument: byId[t.asset_id]?.name || t.asset_id, priced: t.currency ?? byId[t.asset_id]?.currency ?? "EUR", delete: false,
  }));
  const grid = (
    <EditGrid rows={rows} columns={[
      { key: "date", label: T("field_date"), type: "readonly", fmt: Dates.dayMonthYear },
      { key: "instrument", label: T("field_instrument"), type: "readonly" },
      { key: "type", label: T("field_type"), type: "readonly", fmt: (v) => Texts.txLabel(data, v) },
      { key: "quantity", label: T("col_quantity"), type: "readonly", align: "right", fmt: (v) => I18N.number(app.L, v, 4) },
      { key: "price", label: T("col_price"), type: "readonly", align: "right", fmt: (v, row) => Texts.amount(data, v, row.priced, 4) },
      { key: "fee", label: T("field_fee_base"), type: "readonly", align: "right", fmt: (v) => money(v || 0, 2) },
      { key: "note", label: T("field_note"), type: "readonly" },
      { key: "delete", label: T("col_delete"), type: "check" },
    ]} />
  );
  return (
    <stack gap="sm">
      {grid}
      <row><Button variant="danger" icon="delete" onClick={() => {
        const gone = new Set(grid.rows.filter(r => r.delete).map(r => r.id));
        if(!gone.size) return;
        if(!app.attempt(() => Transactions.remove(data, gone))) return;
        app.commit(T("flash_transactions_deleted", { count: gone.size }));
      }}>{T("btn_delete_transactions")}</Button></row>
    </stack>
  );
}

/** The cash movements, newest first; null when there are none (a project which keeps no account has none). */
function _cashMovements(app) {
  const { data, T } = app;
  if(!data.cash_log.length) return null;
  const accounts = Object.fromEntries(data.cash.map(c => [c.id, c]));
  /** A movement as the log shows it, in its account's currency (the euro, the file's default, once the account is gone). */
  const movement = (c) => {
    const of = accounts[c.account_id];
    return [Dates.dayMonthYear(c.date), of?.name || c.account_id, Texts.amount(data, c.amount, of?.currency ?? "EUR"), c.note || ""];
  };
  return (
    <Panel title={T("cash_log_title")} icon="history">
      <Table columns={[T("field_date"), T("col_account"), T("col_amount"), T("field_note")]}
        rows={[...data.cash_log].reverse().map(movement)} />
    </Panel>
  );
}

const TransactionsView = (app) => {
  const { T } = app;
  const pos = Valuation.positions(app.data);
  const byId = Object.fromEntries(pos.map(p => [p.id, p]));
  return (
    <stack gap="md">
      <row gap="md" align="start">{_transactionForm(app, pos, byId)}{Parts.kept(app.data, "cash") || Parts.kept(app.data, "emergency") ? _cashMovementForm(app) : null}</row>
      <Panel title={T("tx_history_title")} icon="receipt_long">{_transactionHistory(app, byId)}</Panel>
      {_cashMovements(app)}
    </stack>
  );
};
