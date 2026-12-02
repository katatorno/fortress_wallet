// scripts/Rates.jsx
//
// The exchange rates, typed and saved, or today's fetched from the ECB: the panel at the
// bottom of every category's view, and of the cash view in a wallet without a category.

/** The exchange rates: typed and saved, or today's fetched from the ECB. */
function ratesPanel(app) {
  const { data, T } = app;
  const fxInputs = Object.entries(data.settings.fx)
    .map(([cur, rate]) => [cur, <NumberInput value={rate} step="0.0001" min="0.0001" />]);
  return (
    <Panel title={T("fx_title")} icon="currency_exchange"
      actions={<Button size="sm" icon="cloud_download" title={T("btn_update_fx_help")} onClick={async (e) => {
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
        <row gap="md">
          {fxInputs.map(([cur, input]) => <inline gap="sm"><strong>EUR/{cur}</strong>{input}</inline>)}
        </row>
        <row><Button variant="primary" icon="save" onClick={() => {
          const rates = Object.fromEntries(fxInputs.map(([cur, input]) => [cur, input.value]));
          if(app.attempt(() => Rates.save(data, rates))) app.commit(T("flash_fx_saved"));
        }}>{T("btn_save_fx")}</Button></row>
      </stack>
    </Panel>
  );
}
