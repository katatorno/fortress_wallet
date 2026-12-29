// .checks/walks/refusals.cjs
//
// The colour of a refusal at every place which saves: a warning (yellow) for a key which begins warn_, an error (red) for any other.

"use strict";

module.exports = async function walk(h) {
  const { js, waitFor, quiet, check, see, state, net, errors, bare, clear, wallet } = h;
  // Part A: refusals made the way a person makes them, by a wrong value typed into a form. One line each: where, the
  // colour of the message the page shows, and its words; each is refused, shown once, and leaves the wallet as it was.
  // Part B: every place of the views which shows a refusal, with the logic's function stood in for by one which refuses
  // with a key of the walk's choice: a key which starts with warn_, then one which does not. The colour must follow the
  // key in every place.
  state.phase = "levels";
  const q = JSON.stringify;
  await js(`window.rail = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title);
    window.chooseManual = (name = 'Test paper') => { const d = fold(t('buy_manual_title')); d.open = true; type(d.querySelector('input[type=text]'), name); button(t('btn_use_paper'), d).click(); return 'chosen'; };
    window.fold = (title) => [...document.querySelectorAll('.view details')].find(d => d.querySelector('summary').textContent.trim().endsWith(title));
    window.numbers = (root) => [...root.querySelectorAll('input[type=number]')];
    window.type = (input, value) => { if(!input) return 'no input'; input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); return input.value; };
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.press = (label, root) => { const b = button(label, root || document.querySelector('.view')); if(!b) return 'no button'; if(b.disabled) return 'off'; b.click(); return 'pressed'; };
    window.gridOf = (title) => panelOf(title)?.querySelector('.edit-grid') || null;
    window.heads = (grid) => [...grid.querySelectorAll('thead th')].map(h => h.textContent.trim());
    window.setCell = (title, row, label, value) => { const g = gridOf(title); const i = g.querySelectorAll('tbody tr')[row].children[heads(g).indexOf(label)].querySelector('input'); return type(i, value); };
    window.bondsTab = () => Texts.categoryLabel(Store.get(), 'bonds');
    window.removeCurrency = async (code) => { const p = panelOf(t('fx_title')); const b = p && [...p.querySelectorAll('button')].find(b => b.dataset.tooltip === t('btn_remove_currency', { currency: code })); if(!b) return 'no button'; b.click();
      const asking = () => [...document.querySelectorAll('.alert')].find(a => a.querySelector('.alert-confirm')); for(let i = 0; i < 100 && !asking(); i++) await new Promise(r => setTimeout(r, 50));
      const a = asking(); if(!a) return 'no question'; a.querySelector('.alert-confirm').click(); return 'pressed'; };
    window.tickClose = (name) => { const p = panelOf(t('cash_title')) || panelOf(t('fund_accounts_title')); const row = [...p.querySelectorAll('.edit-grid tbody tr')].find(r => r.children[0].querySelector('input')?.value === name); row.querySelector('input[type=checkbox]').click(); };
    window.tickConfirmClose = () => [...(panelOf(t('cash_title')) || panelOf(t('fund_accounts_title'))).querySelectorAll('label.checkbox')].find(l => l.querySelector('.checkbox-label')?.textContent.trim() === t('confirm_close_accounts')).querySelector('input').click();
    true`);
  const tab = async (code) => { const label = await js(code); const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const levels = [];
  let last = await wallet();
  /** What the page says after an action, printed; whether the wallet changed with it. The messages are then taken away. */
  async function said(part, name, pressed) {
    await quiet(300);
    const toasts = await js("shownToasts()");
    const now = await wallet();
    const changed = now !== last;
    last = now;
    console.log(`  LEVEL ${part} | ${name}: ${pressed === "pressed" ? "" : "(" + pressed + ") "}${toasts.join(" || ") || "nothing shown"}${changed ? "  [THE WALLET CHANGED]" : ""}`);
    levels.push({ part, name, toasts, changed, pressed });
    await clear();
    return toasts;
  }

  // ---------------------------------------------------------------- A. refusals as a person makes them
  const TX = "panelOf(t('new_transaction_title'))", OP = "panelOf(t('cash_op_title'))";
  await tab("t('tab_transactions')");
  await said("A", "transactions, the quantity left empty", await js(`press(t('btn_add_transaction'), ${TX})`));
  await js(`type(numbers(${TX})[0], '0')`);
  await said("A", "transactions, a quantity of 0", await js(`press(t('btn_add_transaction'), ${TX})`));
  await js(`type(numbers(${TX})[0], '1'); type(numbers(${TX})[1], '-5')`);
  await said("A", "transactions, a price below 0", await js(`press(t('btn_add_transaction'), ${TX})`));
  await js(`type(numbers(${TX})[1], '10'); type(numbers(${TX})[2], '-1')`);
  await said("A", "transactions, a fee below 0", await js(`press(t('btn_add_transaction'), ${TX})`));
  await js(`type(numbers(${TX})[2], '0'); type(numbers(${TX})[0], '99999999'); button(Texts.txLabel(Store.get(), 'sell'), ${TX}).click()`);
  await said("A", "transactions, a sale of more than is held", await js(`press(t('btn_add_transaction'), ${TX})`));
  await said("A", "transactions, a cash movement with no amount", await js(`press(t('btn_save'), ${OP})`));
  await js(`type(numbers(${OP})[0], '0')`);
  await said("A", "transactions, a cash movement of 0", await js(`press(t('btn_save'), ${OP})`));

  await tab("t('tab_market')");
  await said("A", "market, a bucket added with no name", await js("press(t('btn_add'), fold(t('add_bucket_title')))"));
  await said("A", "market, a paper typed in with no name", await js("press(t('btn_use_paper'), panelOf(t('buy_title')))"));
  await js("gridOf(t('instruments_title')).querySelector('tbody tr input[type=checkbox]').click()");
  await said("A", "market, an instrument marked for deletion and not confirmed", await js("press(t('btn_save_instruments'))"));
  await js("gridOf(t('instruments_title')).querySelector('tbody tr input[type=checkbox]').click()");
  await js("type(numbers(panelOf(t('fx_title')))[0], '0')");
  await said("A", "market, an exchange rate of 0", await js("press(t('btn_save_fx'))"));
  await said("A", "market, a currency something is in, removed and confirmed", await js("removeCurrency('USD')"));
  await js("button(t('btn_prices')).click()"); await waitFor("!!dlg()"); await quiet();
  await js("typeKey('x y')");
  await said("A", "price window, a key with a space in it", await js("press(t('btn_save_key'), dlg())"));
  await js("(() => { const b = dlg() && button(t('btn_close'), dlg()); if(b) b.click(); })()"); await quiet();

  await tab("t('tab_emergency')");
  const emergency = await js("Store.get().cash.find(a => a.role === 'emergency').name");
  await js(`tickClose(${q(emergency)})`);
  await said("A", "cash, an account which holds money ticked and not confirmed", await js("press(t('btn_save_accounts'))"));
  await js("tickConfirmClose()");
  await said("A", "cash, an account which holds money ticked and confirmed", await js("press(t('btn_save_accounts'))"));

  await tab("bondsTab()");
  await js("setCell(t('bonds_title'), 0, t('col_maturity'), '2020-05-05')");
  await said("A", "bonds, a maturity before the purchase", await js("press(t('btn_save_bonds'), panelOf(t('bonds_title')))"));

  await tab("t('tab_mortgage')");
  await js("type(numbers(panelOf(t('prepayment_title')))[0], '999999999')");
  await said("A", "mortgage, a prepayment of more than is owed", await js("press(t('btn_book_prepayment'))"));

  await tab("t('tab_settings')");
  await js("type(numbers(gridOf(t('settings_buckets_title')))[0], '500')");
  await said("A", "settings, a bucket's share of 500", await js("press(t('btn_save_settings'))"));
  const madeA = levels.length;
  const closing = levels.filter(l => /^cash, an account|^market, a currency something/.test(l.name));
  const lost = Object.fromEntries((await js("Store.get().cash.map(a => [a.role, [a.name, a.amount, a.currency]])")));
  const usd = await js("Store.get().assets.filter(a => a.currency === 'USD' || a.paid_currency === 'USD').map(a => a.name)");
  const named = usd.slice(0, 4).join(", ") + (usd.length > 4 ? ` (+${usd.length - 4})` : "");
  const wantWords = [
    ["err", "err_currency_in_use", { currency: "USD", holders: named }],
    ["wrn", "warn_confirm_close_accounts"],
    ["err", "err_account_balance", { name: lost.emergency[0], balance: await js(`Texts.amount(Store.get(), ${lost.emergency[1]}, ${q(lost.emergency[2])})`) }],
  ];
  const sentence = async ([colour, key, vars]) => `${colour} | ${await js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`)}`;
  const wanted = [];
  for(const w of wantWords) wanted.push(await sentence(w));
  check("A. a currency something is in is refused in red (naming what holds it), the account which holds money ticked in yellow without the confirmation (its words) and in red with it (its name and balance); each once, the wallet as it was",
    closing.length === 3 && closing.every((l, i) => l.toasts.length === 1 && l.toasts[0] === wanted[i]) && closing.every(l => !l.changed),
    closing.map(l => l.toasts.join(" || ")));
  check("A. each of these wrong values is refused: a message is shown and the wallet is as it was", levels.every(l => l.toasts.length === 1 && !l.changed && l.pressed === "pressed"),
    levels.filter(l => l.toasts.length !== 1 || l.changed || l.pressed !== "pressed").map(l => `${l.name}: ${l.pressed}, ${l.toasts.length} messages${l.changed ? ", changed" : ""}`));

  // ---------------------------------------------------------------- B. every place, the refusal the probe's
  // a transaction of the probe's own first, so that there is one to mark for deletion
  await tab("t('tab_transactions')");
  await js(`type(numbers(${TX})[0], '1'); press(t('btn_add_transaction'), ${TX})`); await quiet();
  see("B. a transaction of the probe's own is there to delete", await js("Store.get().transactions.length"));
  await clear();
  await js("mountApp()"); await quiet(); await clear();
  const stood = await js(`(() => { window.refuse = null; const out = [];
    for(const [name, mod, fn] of [['Bonds', Bonds, 'save'], ['Bonds', Bonds, 'add'], ['Bonds', Bonds, 'addGeneric'], ['Holdings', Holdings, 'save'], ['Buckets', Buckets, 'saveTargets'], ['Buckets', Buckets, 'save'], ['Plan', Plan, 'apply'],
      ['Cash', Cash, 'save'], ['Cash', Cash, 'record'], ['Cash', Cash, 'open'], ['Instruments', Instruments, 'save'], ['Purchases', Purchases, 'record'], ['Purchases', Purchases, 'hold'], ['Instruments', Instruments, 'saveOpening'], ['Rates', Rates, 'add'], ['Rates', Rates, 'remove'], ['Mortgage', Mortgage, 'save'],
      ['Mortgage', Mortgage, 'bookPayment'], ['Mortgage', Mortgage, 'bookPrepayment'], ['Settings', Settings, 'saveKey'], ['Settings', Settings, 'save'], ['Settings', Settings, 'savePlan'], ['Rates', Rates, 'save'],
      ['Transactions', Transactions, 'record'], ['Transactions', Transactions, 'remove']]) {
      const real = mod[fn];
      if(typeof real !== 'function') { out.push('no ' + name + '.' + fn); continue; }
      mod[fn] = (...args) => { if(window.refuse) { window.refused = name + '.' + fn; throw new Rules.RuleError(window.refuse, { field: 'X', name: 'X', bucket: 'X', sum: 'X', count: 1 }); } return real(...args); };
    }
    return out; })()`);
  check("B. the functions of the logic which the views call for a change can be stood in for", stood.length === 0, stood);
  const KEYS = ["warn_confirm_delete", "err_bucket_name"];
  const PLACES = [
    ["bondsTab()", "the bonds' table", "Bonds.save", "press(t('btn_save_bonds'), panelOf(t('bonds_title')))"],
    ["bondsTab()", "the form of a new bond of a general type", "Bonds.addGeneric", "(() => { const s = fold(t('add_bond_title')).querySelector('select'); s.value = 'government'; s.dispatchEvent(new Event('change', { bubbles: true })); return press(t('btn_add'), fold(t('add_bond_title'))); })()"],
    ["bondsTab()", "the form of a new bond of a Polish series", "Bonds.add", "(() => { const s = fold(t('add_bond_title')).querySelector('select'); s.value = 'EDO'; s.dispatchEvent(new Event('change', { bubbles: true })); return press(t('btn_add'), fold(t('add_bond_title'))); })()"],
    ["Texts.categoryLabel(Store.get(), 'metals')", "the one table of a category", "Holdings.save", "press(t('btn_save_instruments'), panelOf(t('instruments_title')))"],
    ["t('tab_market')", "the targets of a bucket's instruments", "Buckets.saveTargets", "press(t('btn_save_targets'))"],
    ["t('tab_market')", "the table of buckets", "Buckets.save", "press(t('btn_save_buckets'))"],
    ["t('tab_market')", "the purchases of the market", "Plan.apply", "press(t('btn_record_purchases'))"],
    ["t('tab_market')", "the table of instruments", "Instruments.save", "press(t('btn_save_instruments'))"],
    ["t('tab_market')", "the exchange rates", "Rates.save", "press(t('btn_save_fx'))"],
    ["t('tab_market')", "the form of a new currency", "Rates.add", "press(t('btn_add'), fold(t('add_currency_title')))"],
    ["t('tab_market')", "the removal of a currency", "Rates.remove", "removeCurrency('USD')"],
    ["t('tab_market')", "the form of a purchase", "Purchases.record", "(() => { chooseManual(); return press(t('btn_buy_add'), panelOf(t('buy_title'))); })()"],
    ["t('tab_market')", "the form of what is held for long", "Purchases.hold", "(() => { button(t('buy_mode_held'), panelOf(t('buy_title'))).click(); chooseManual(); return press(t('btn_add'), panelOf(t('buy_title'))); })()"],
    ["t('tab_market')", "the opening stock", "Instruments.saveOpening", "press(t('btn_save'), panelOf(t('stock_title')))"],
    ["t('tab_market')", "the key of the price window", "Settings.saveKey", "(() => { button(t('btn_prices')).click(); return 'opened'; })()", "(() => { typeKey('ABCDEFGH12345678'); return press(t('btn_save_key'), dlg()); })()"],
    ["t('tab_cash')", "the table of cash accounts", "Cash.save", "press(t('btn_save_accounts'))"],
    ["t('tab_cash')", "the form of a new account", "Cash.open", "press(t('btn_add'), fold(t('add_account_title')))"],
    ["t('tab_transactions')", "a new transaction", "Transactions.record", "press(t('btn_add_transaction'))"],
    ["t('tab_transactions')", "a cash movement", "Cash.record", "press(t('btn_save'), panelOf(t('cash_op_title')))"],
    ["t('tab_transactions')", "transactions deleted", "Transactions.remove", "(() => { const box = document.querySelector('.view .edit-grid tbody tr input[type=checkbox]'); if(!box) return 'no transaction'; if(!box.checked) box.click(); return press(t('btn_delete_transactions')); })()"],
    ["t('tab_calculator')", "the plan of the calculator", "Plan.apply", "press(t('btn_apply_plan'))"],
    ["t('tab_dashboard')", "the plan of the dashboard", "Plan.apply", "press(t('btn_apply_plan'))"],
    ["t('tab_mortgage')", "a payment booked", "Mortgage.bookPayment", "press(t('btn_book_payment'))"],
    ["t('tab_mortgage')", "the parameters of the loan", "Mortgage.save", "press(t('btn_save_params'), fold(t('mortgage_params_title')))"],
    ["t('tab_settings')", "the settings", "Settings.save", "press(t('btn_save_settings'))"],
    ["t('tab_dashboard')", "the plan of investing, in the panel My plan", "Settings.savePlan", "(() => { button(t('plan_change'), panelOf(t('plan_title'))).click(); return press(t('btn_save'), panelOf(t('plan_title'))); })()"],
  ];
  const startB = await wallet();
  last = startB;
  const rows = [];
  for(const [tabCode, name, fn, first, second] of PLACES) {
    for(const key of KEYS) {
      await tab(tabCode);
      let pressed;
      await js(`window.refused = null; true`);
      if(second) { await js(first); await waitFor("!!dlg()"); await quiet(); await js(`window.refuse = ${q(key)}; true`); pressed = await js(second); }
      else { await js(`window.refuse = ${q(key)}; true`); pressed = await js(first); }
      const toasts = await said("B", `${name} (${fn}) refusing with ${key}`, pressed);
      const by = await js("window.refused");
      await js("window.refuse = null; (() => { const b = dlg() && button(t('btn_close'), dlg()); if(b) b.click(); })(); true"); if(second) await quiet();
      rows.push({ name, fn, key, colour: toasts.length === 1 ? toasts[0].split(" | ")[0] : `${toasts.length} messages`, by, pressed });
    }
  }
  const made = levels.slice(madeA);
  check("B. in each of the places the stood-in function was the one called, one message was shown and the wallet stayed as it was",
    rows.length === PLACES.length * KEYS.length && rows.every(r => r.by === r.fn && r.pressed === "pressed") && made.every(l => l.toasts.length === 1 && !l.changed) && await wallet() === startB,
    rows.filter(r => r.by !== r.fn || r.pressed !== "pressed").map(r => `${r.name}: called ${r.by}, ${r.pressed}`).concat(made.filter(l => l.toasts.length !== 1 || l.changed).map(l => l.name)));
  const follows = rows.filter(r => r.colour === (r.key.startsWith("warn_") ? "wrn" : "err"));
  see("B. places and keys in which the colour follows the key", `${follows.length} of ${rows.length}`);
  see("B. those in which it does not", rows.filter(r => !follows.includes(r)).map(r => `${r.name}: ${r.key} shown as ${r.colour}`));
  check("B. the colour of a refusal follows its key in every place: a warning for a key which starts with warn_, an error for any other", follows.length === rows.length && rows.length === PLACES.length * KEYS.length,
    rows.filter(r => !follows.includes(r)).map(r => `${r.name}: ${r.key} shown as ${r.colour}`));
  check("none of it was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));
};
