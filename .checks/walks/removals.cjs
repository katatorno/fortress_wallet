// .checks/walks/removals.cjs
//
// Closing an account and removing a currency, in the page: the tick and the confirmation under the table of the accounts, an account
// which holds money refused, one brought to 0 closed with its movements and the page drawing without it, the remove button of each
// currency with its question, a currency something is in refused with what holds it, one nothing is in removed, and added again.

"use strict";

module.exports = async function walk(h) {
  const { js, quiet, waitFor, check, see, state, net, bare, wallet } = h;
  // On the example: the table of the accounts (the cash tab), the rates panel (the bottom of the market's tab). Every text is asked of
  // the page by its key; what an account holds and what holds a currency is counted here from the file the page holds, apart from the logic.
  state.phase = "removals";
  const q = JSON.stringify;
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.asks = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => a.querySelector('.alert-confirm'));
    window.question = () => { const a = asks()[0]; return a ? a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent : null; };
    window.answer = (yes) => { const a = asks()[0]; if(!a) return false; a.querySelector(yes ? '.alert-confirm' : '.alert-close').click(); return true; };
    window.headOf = (d) => [...d.querySelectorAll('summary span')].filter(s => !s.classList.contains('icon')).map(s => s.textContent.trim()).join('');
    window.fold = (key) => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t(key)) || null;
    window.panel = (key) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t(key)) || null;
    window.rowIn = (within, label) => [...within.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === label) || null;
    window.ctrls = (within, label) => { const r = rowIn(within, label); return r ? [...r.querySelectorAll('input, select')] : []; };
    window.setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; };
    window.fill = (within, label, values) => { if(!within) return 'no such part'; const c = ctrls(within, label); if(c.length !== values.length) return c.length + ' controls under ' + label; values.forEach((v, i) => { if(v !== null) setVal(c[i], v); }); return c.map(x => x.value); };
    window.cashRows = () => [...panel('cash_title').querySelectorAll('.edit-grid tbody tr')];
    window.cashRow = (name) => cashRows().find(r => r.children[0].querySelector('input')?.value === name) || null;
    window.cashNames = () => cashRows().map(r => r.children[0].querySelector('input').value);
    window.heads = (within) => [...within.querySelectorAll('.edit-grid thead th')].map(x => x.textContent.trim());
    window.removeButton = (code) => [...panel('fx_title').querySelectorAll('button')].find(b => b.dataset.tooltip === t('btn_remove_currency', { currency: code })) || null;
    window.offered = (select) => [...select.options].map(o => o.value);
    window.cashCurrencies = () => cashRows().map(r => offered(r.children[2].querySelector('select')));
    true`);
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const tab = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const toasts = async () => {
    await quiet(300);
    const list = await js("shownToasts()");
    await js("(() => { for(const a of [...document.querySelectorAll('.alert')]) if(!a.querySelector('.alert-confirm')) a.querySelector('.alert-close')?.click(); })()");
    await quiet(300);
    return list;
  };
  const press = async (code) => { const r = await js(code); await quiet(); return r; };
  /** The question a button of the page asks (an `Alert.ask`), answered yes or no; its words are returned. */
  const asked = async (yes) => { await waitFor("asks().length > 0"); const said = await js("question()"); await js(`answer(${yes})`); await quiet(); return said; };
  const file = async () => JSON.parse(await wallet());
  const MARKET = await T("tab_market"), CASH = await T("tab_cash");
  const save = "button(t('btn_save_accounts'), panel('cash_title'))";
  const confirmBox = "[...panel('cash_title').querySelectorAll('label.checkbox')].find(l => l.querySelector('.checkbox-label')?.textContent.trim() === t('confirm_close_accounts')).querySelector('input')";
  const tickDelete = (name) => js(`cashRow(${q(name)}).querySelector('input[type=checkbox]').click()`);
  const sweep = async (what) => {
    const odd = [];
    for(const label of await js("rail()")) {
      await tab(label);
      const text = await js("document.querySelector('.view').textContent");
      if(/NaN|undefined|Infinity|\[object/.test(text) || !text.trim()) odd.push(label);
    }
    check(`${what}: every tab of the rail is drawn, with no NaN, no undefined and no error of the page`, !odd.length, odd.join(", "));
  };

  // ---------------------------------------------------------------- 1. the table of the accounts
  const start = await file();
  const EMERGENCY = start.cash.find(a => a.id === "emergency"), HOME = start.cash.find(a => a.id === "home"), POT = start.cash.find(a => a.id === "prepay");
  const IN_CASH = start.cash.filter(a => a.role !== "emergency"); // the Cash tab lists the accounts of the cash part (by my reading: every role but the emergency fund's, which lies in its own tab)
  await tab(CASH);
  const heads = await js("heads(panel('cash_title'))");
  const text1 = await js("panel('cash_title').innerText");
  const boxAt = await js(`(() => { const p = panel('cash_title'), box = ${confirmBox}, grid = p.querySelector('.edit-grid'); return { grid: grid.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before', button: box.compareDocumentPosition(${save}) & Node.DOCUMENT_POSITION_FOLLOWING ? 'before' : 'after' }; })()`);
  see("1. the table of the accounts", { heads, boxAt });
  check("1. the table of the accounts has a column to tick, Delete, after the balance; under the table stands the confirmation, before the button which saves, and the sentence on how an account is closed",
    heads.at(-1) === await T("col_delete") && heads.length === 5 && boxAt.grid === "after" && boxAt.button === "before" && text1.includes(await T("close_account_help")) && text1.includes(await T("confirm_close_accounts")), [heads, boxAt]);
  check("1. its rows are the accounts of the cash part of the file, in its order, none of them ticked, and the confirmation is not ticked",
    JSON.stringify(await js("cashNames()")) === q(IN_CASH.map(a => a.name)) && await js("cashRows().every(r => !r.querySelector('input[type=checkbox]').checked)") && await js(`!${confirmBox}.checked`));

  // ---------------------------------------------------------------- 2. an account which holds money
  const before2 = await wallet();
  await tickDelete(POT.name);
  await press(`${save}.click()`);
  const said2a = await toasts();
  check("2. an account ticked and saved without the confirmation is refused in yellow, with the words of the confirmation; nothing is saved",
    said2a.length === 1 && said2a[0] === "wrn | " + await T("warn_confirm_close_accounts") && await wallet() === before2, said2a);
  await js(`${confirmBox}.click()`);
  await press(`${save}.click()`);
  const said2b = await toasts();
  const balance = await js(`Texts.amount(Store.get(), ${POT.amount}, ${q(POT.currency)})`);
  see("2. confirmed", said2b);
  check("2. with the confirmation an account which holds money is refused in red, naming it and its balance and saying to bring it to 0 first; nothing is saved, the account is still there",
    said2b.length === 1 && said2b[0] === "err | " + await T("err_account_balance", { name: POT.name, balance }) && await wallet() === before2 && (await js("cashNames()")).includes(POT.name), said2b);
  await tab(await T("tab_dashboard")); await tab(CASH);
  // a table with other rows changed and a ticked account which holds money: nothing of it is saved
  await tickDelete(POT.name);
  await js(`${confirmBox}.click()`);
  await js(`setVal(cashRow(${q(HOME.name)}).children[3].querySelector('input'), '999')`);
  await press(`${save}.click()`);
  const said2c = await toasts();
  check("2. the other rows of that table are not saved either: the home fund typed as 999 is still what it was in the file", said2c.length === 1 && said2c[0].startsWith("err | ") && await wallet() === before2, said2c);

  // ---------------------------------------------------------------- 3. an account brought to 0, then closed
  await tab(await T("tab_dashboard")); await tab(CASH);
  await js(`setVal(cashRow(${q(HOME.name)}).children[3].querySelector('input'), '0')`);
  await press(`${save}.click()`);
  const said3a = await toasts();
  const zero = await file();
  check("3. the balance of an account typed as 0 and saved is saved (said in green), as a correction in the cash log; the account is still there",
    said3a.length === 1 && said3a[0] === "ok | " + await T("flash_accounts_saved") && zero.cash.find(a => a.id === "home")?.amount === 0
    && zero.cash_log.filter(l => l.account_id === "home").length === 1 && zero.cash_log.find(l => l.account_id === "home").amount === -HOME.amount, [said3a, zero.cash_log]);
  const worth0 = await js("Valuation.summary(Store.get()).net_worth");
  await tickDelete(HOME.name);
  await js(`${confirmBox}.click()`);
  await press(`${save}.click()`);
  const said3b = await toasts();
  const closed = await file();
  see("3. the account closed", { said3b, names: await js("cashNames()") });
  check("3. the account which holds 0, ticked and confirmed, is closed: said in green, gone from the file and from the table, the other accounts as they were",
    said3b.length === 1 && said3b[0] === "ok | " + await T("flash_accounts_saved") + " " + await T("flash_accounts_closed", { names: HOME.name })
    && JSON.stringify(closed.cash.map(a => a.id)) === q(start.cash.map(a => a.id).filter(id => id !== "home"))
    && JSON.stringify(await js("cashNames()")) === q(IN_CASH.filter(a => a.id !== "home").map(a => a.name))
    && closed.cash.find(a => a.id === "emergency").amount === EMERGENCY.amount && closed.cash.find(a => a.id === "prepay").amount === POT.amount, [said3b, closed.cash.map(a => a.id)]);
  check("3. its movements went with it: the cash log holds none of its", closed.cash_log.every(l => l.account_id !== "home") && closed.cash_log.length === 0, closed.cash_log);
  check("3. the wallet opens, and closing it changed no number: the net worth is what it was with the account at 0", await js("WalletFile.check(Store.get()).length === 0") && await js("Valuation.summary(Store.get()).net_worth") === worth0);
  await sweep("3. with the account gone");
  await tab(CASH);
  check("3. the confirmation is not ticked again after it: the table is drawn anew, no row ticked", await js(`!${confirmBox}.checked`) && await js("cashRows().every(r => !r.querySelector('input[type=checkbox]').checked)"));

  // ---------------------------------------------------------------- 4. the currencies
  await tab(MARKET);
  const codes = Object.keys(start.settings.fx);
  const btn = await js(`({ present: ${q(codes)}.map(c => !!removeButton(c)), euro: !!removeButton('EUR'), names: ${q(codes)}.map(c => removeButton(c)?.dataset.tooltip) })`);
  see("4. the buttons of the rates", btn);
  check("4. every currency of the wallet has a button which removes it, named by its code, and the euro has none", btn.present.every(Boolean) && !btn.euro && btn.names.every((t0, i) => (t0 || "").includes(codes[i])), btn);
  const before4 = await wallet();
  await press("removeButton('USD').click()");
  const asked4 = await asked(false);
  check("4. a button of the rates asks first, in yellow, with the code in the question; answered no it changes nothing", asked4 === "wrn | " + await T("ask_remove_currency", { currency: "USD" }) && await wallet() === before4, asked4);
  await press("removeButton('USD').click()");
  await asked(true);
  const said4 = await toasts();
  const holders = start.assets.filter(a => a.currency === "USD" || a.paid_currency === "USD").map(a => a.name);
  const named = holders.slice(0, 4).join(", ") + (holders.length > 4 ? ` (+${holders.length - 4})` : "");
  see("4. USD, which the wallet holds things in", said4);
  check("4. a currency something is in, removed and confirmed, is refused in red, naming what holds it (the instruments in the file's order); nothing changes",
    said4.length === 1 && said4[0] === "err | " + await T("err_currency_in_use", { currency: "USD", holders: named }) && await wallet() === before4 && holders.length >= 2, [said4, named]);

  // a new currency, which nothing is in, goes again
  const cur = "fold('add_currency_title')";
  await press(`${cur}.querySelector('summary').click()`);
  await js(`fill(${cur}, t('field_currency_code'), ['chf'])`); await js(`fill(${cur}, t('field_currency_rate'), ['0.95'])`);
  await press(`button(t('btn_add'), ${cur}).click()`);
  const said5 = await toasts();
  const withChf = await file();
  check("5. a currency added (chf, 0.95) is CHF among the rates, said in green, with a button of its own", said5.length === 1 && said5[0] === "ok | " + await T("flash_currency_added", { currency: "CHF" }) && withChf.settings.fx.CHF === 0.95 && await js("!!removeButton('CHF')"), said5);
  await tab(CASH);
  const offeredIn = await js("cashCurrencies()");
  check("5. the accounts' table offers it as a currency", offeredIn.length === IN_CASH.filter(a => a.id !== "home").length && offeredIn.length > 0 && offeredIn.every(o => o.includes("CHF")), offeredIn);
  await tab(await T("tab_emergency"));
  const offeredFund = await js("[...panel('fund_accounts_title').querySelectorAll('.edit-grid tbody tr')].map(r => offered(r.children[2].querySelector('select')))");
  check("5. and so does the table of the emergency fund's accounts", offeredFund.length === start.cash.filter(a => a.role === "emergency").length && offeredFund.length > 0 && offeredFund.every(o => o.includes("CHF")), offeredFund);
  await tab(MARKET);
  const instrumentsOffer = await js(`(() => { const p = panel('instruments_title'); const head = heads(p), at = head.indexOf(t('col_currency')); return [...p.querySelectorAll('.edit-grid tbody tr')].map(r => offered(r.children[at].querySelector('select'))); })()`);
  check("5. and so does the table of the instruments", instrumentsOffer.length > 0 && instrumentsOffer.every(o => o.includes("CHF")), instrumentsOffer.length);
  await press("removeButton('CHF').click()");
  const asked5 = await asked(true);
  const said6 = await toasts();
  const gone = await file();
  const restOf = (text) => { const w = JSON.parse(text); delete w.history; return JSON.stringify(w); };
  const afterCash = restOf(await wallet());
  see("5. CHF removed", [asked5, said6]);
  check("5. removed with the question answered yes, it is gone: said in green, not among the rates, not in the file",
    asked5 === "wrn | " + await T("ask_remove_currency", { currency: "CHF" }) && said6.length === 1 && said6[0] === "ok | " + await T("flash_currency_removed", { currency: "CHF" })
    && !Object.hasOwn(gone.settings.fx, "CHF") && await js("!removeButton('CHF') && !panel('fx_title').innerText.includes('CHF')") && await js("WalletFile.check(Store.get()).length === 0"), [asked5, said6]);
  check("5. what is left of the wallet is what it was before the currency was added (but for the history the changes write)", afterCash === restOf(JSON.stringify(closed)), "");
  await tab(CASH);
  const offeredOut = await js("cashCurrencies()");
  await tab(MARKET);
  const instrumentsOut = await js(`(() => { const p = panel('instruments_title'); const head = heads(p), at = head.indexOf(t('col_currency')); return [...p.querySelectorAll('.edit-grid tbody tr')].map(r => offered(r.children[at].querySelector('select'))); })()`);
  check("5. the accounts' table and the instruments' no longer offer it", offeredOut.every(o => !o.includes("CHF")) && instrumentsOut.every(o => !o.includes("CHF")) && instrumentsOut.length > 0, [offeredOut, instrumentsOut.length]);
  // and the same again: it works as a currency never had
  await press(`${cur}.querySelector('summary').click()`);
  await js(`fill(${cur}, t('field_currency_code'), ['CHF'])`); await js(`fill(${cur}, t('field_currency_rate'), ['0.96'])`);
  await press(`button(t('btn_add'), ${cur}).click()`);
  const said7 = await toasts();
  await tab(CASH);
  check("5. added again it works as before: said in green, among the rates with its button, and the accounts' table offers it again",
    said7.length === 1 && said7[0] === "ok | " + await T("flash_currency_added", { currency: "CHF" }) && (await file()).settings.fx.CHF === 0.96 && (await js("cashCurrencies()")).every(o => o.includes("CHF")), said7);
  await sweep("5. at the end");

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
};
