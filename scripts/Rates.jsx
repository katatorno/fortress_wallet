// scripts/Rates.jsx
//
// The exchange rates, typed and saved, or today's fetched from the ECB, a way to remove a currency nothing is in, and the folded form of a new currency:
// the panel at the bottom of every category's view, and of the cash view in a wallet without a category. The form of
// a new currency is also the one the steps of a new project show.

/**
 * The form of a new currency of the wallet (`Rates.add`): a collapsed section, open where `open` says so. Its fields
 * are the code, three letters, and the rate, units of it for 1 EUR.
 * @param {object} app
 * @param {boolean} [open]
 * @returns {Element}
 */
function addCurrencyPanel(app, open = false) {
  const { data, T } = app;
  const f = { code: <Input />, rate: <NumberInput step="0.0001" min="0" /> };
  return (
    <Expander title={T("add_currency_title")} icon="add_circle" open={open}>
      <stack gap="sm">
        <small tone="note">{T("add_currency_help")}</small>
        {formRow(T("field_currency_code"), f.code)}
        {formRow(T("field_currency_rate"), f.rate)}
        <row><Button variant="primary" icon="add" onClick={() => {
          let added = null;
          if(app.attempt(() => { added = Rates.add(data, String(f.code.value ?? "").trim(), f.rate.value); })) app.commit(T("flash_currency_added", { currency: added }));
        }}>{T("btn_add")}</Button></row>
      </stack>
    </Expander>
  );
}

/** The exchange rates: typed and saved, or today's fetched from the ECB; under them the form of a new currency. */
function ratesPanel(app) {
  const { data, T } = app;
  const fxInputs = Object.entries(data.settings.fx)
    .map(([cur, rate]) => [cur, <NumberInput value={rate} step="0.0001" min="0.0001" />]);
  const asks = Browser.can("rates"); // a browser which cannot give a request a time limit cannot fetch the rates
  return (
    <Panel title={T("fx_title")} icon="currency_exchange"
      actions={<Button size="sm" icon="cloud_download" disabled={!asks} title={asks ? T("btn_update_fx_help") : T("browser_rates_unsupported")} onClick={async (e) => {
        const btn = e.currentTarget;
        btn.loading = true;
        try {
          const res = await Online.fetchFx(data, Store.get);
          if(res.replaced) return; // another wallet is open now: nothing was written
          app.commit(T("flash_fx_updated", { names: res.updated.join(", "), date: Dates.dayMonthYear(res.date) }));
          if(res.skipped.length) Alert.wrn(T("warn_fx_skipped", { names: res.skipped.join(", ") }));
        }
        catch(err) { Alert.err(T("err_fx_update", { error: err.message })); }
        finally { btn.loading = false; }
      }}>{T("btn_update_fx")}</Button>}>
      <stack gap="sm">
        {asks ? null : <small tone="note">{T("browser_rates_unsupported")}</small>}
        <row gap="md">
          {fxInputs.map(([cur, input]) => (
            <inline gap="sm"><strong>EUR/{cur}</strong>{input}
              <Button size="sm" icon="delete" title={T("btn_remove_currency", { currency: cur })} onClick={async () => {
                if(!(await Alert.ask("wrn", T("ask_remove_currency", { currency: cur })))) return;
                if(app.attempt(() => Rates.remove(data, cur))) app.commit(T("flash_currency_removed", { currency: cur }));
              }} />
            </inline>
          ))}
        </row>
        <row><Button variant="primary" icon="save" onClick={() => {
          const rates = Object.fromEntries(fxInputs.map(([cur, input]) => [cur, input.value]));
          if(app.attempt(() => Rates.save(data, rates))) app.commit(T("flash_fx_saved"));
        }}>{T("btn_save_fx")}</Button></row>
        {addCurrencyPanel(app)}
      </stack>
    </Panel>
  );
}
