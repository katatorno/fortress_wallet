// .checks/walks/base.cjs
//
// The example counted in the dollar and in the zloty, as the owner of a wallet in either would have it (every amount he typed is
// the euro one times the rate of that currency): every tab draws; its amounts, headings and the axes and labels of its charts carry the
// sign of the base currency and no other (the euro example, counted as before, shows the euro's: the control of that); the net worth,
// the calculator's plan and the loan are written as the logic counts them, in the language of the page; the settings say the currency
// is chosen once and offer no choice of it.

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const BASES = ["USD", "PLN"];
const OTHER_SIGNS = { EUR: ["$", "zł"], USD: ["€", "zł"], PLN: ["€", "$"] }; // what a wallet in the currency must never show: the signs of the others (the dollar is "USD" in Polish and Portuguese, which stays the name of an instrument's currency)
/** Whether a text writes an amount with the sign: the zloty's "zł" only after a figure and not as the start of a word (Polish for gold is "złoto"), the others wherever they stand. */
const shows = (text, sign) => sign === "zł" ? /[0-9][\s ]*zł(?!\p{L})/u.test(text) : text.includes(sign);
// the headings which name the currency a wallet counts in: what the tabs show of them is what is looked for
const HEADINGS = ["col_value_base", "field_fee_base", "calc_amount", "col_amount_base", "field_purchase_price", "field_house_value", "field_deposit", "field_loan_amount",
  "field_bank_payment", "field_payment_base", "field_interest_part", "field_principal_part", "field_prepayment_amount", "sim_amount", "set_emergency_target",
  "set_monthly_expenses", "set_net_income", "set_min_prepayment", "bonds_total_base", "col_paid_base", "set_alt_yield_help", "holdings_paid_help", "set_base_fixed"];
const round2 = (x) => Math.round(x * 100) / 100;

/** The example as its owner would have it counted in `base`: every amount typed in the base currency is the euro one times the rate of `base`; the rest as it is. */
function counted(example, base, language) {
  const w = JSON.parse(JSON.stringify(example)), k = w.settings.fx[base];
  w.settings.base_currency = base;
  w.settings.language = language;
  w.strategy_notes = "The notes of the owner."; // the example's own notes say "in EUR" in their author's words: the text of a person, which no heading is to be told from
  for(const key of ["emergency_target", "monthly_expenses", "net_income", "min_prepayment"]) w.settings[key] = round2(w.settings[key] * k);
  for(const key of ["purchase_price", "value", "deposit_paid"]) w.house[key] = round2(w.house[key] * k);
  w.mortgage.amount = round2(w.mortgage.amount * k);
  w.cash = w.cash.map(c => c.currency === "EUR" ? { ...c, currency: base, amount: round2(c.amount * k) } : c);
  w.history = w.history.map(row => Object.fromEntries(Object.entries(row).map(([key, v]) => [key, typeof v === "number" ? round2(v * k) : v])));
  return w;
}

module.exports = async function walk(h) {
  const { core, lang, js, quiet, shot, check, see, state, errors, inPhase, bare } = h;
  // The example in euros first (the control: it shows the euro's sign and no other), then in each base: every tab opened in turn.
  state.phase = "base";
  const q = JSON.stringify;
  const example = JSON.parse(fs.readFileSync(path.join(h.app, "data", "wallet.example.json"), "utf8"));
  await js(`window.tabs = () => [...document.querySelectorAll('.sidebar button')].map(b => b.getAttribute('aria-label'));
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.look = () => { const v = document.querySelector('.view'); return { heading: document.querySelector('.view-title').textContent, text: v.innerText,
      svg: [...v.querySelectorAll('svg text')].map(t => t.textContent), selects: [...(v.querySelector('.panel') || v).querySelectorAll('select')].map(s => [...s.options].map(o => o.value).join()) }; };
    true`);
  const errView = await js("t('err_view')");
  /** Every tab opened in turn: its label and heading, what it says and what its charts write. */
  async function visited() {
    const out = [];
    for(const label of await js("tabs()")) {
      await js(`openTab(${q(label)})`); await quiet();
      out.push({ label, ...await js("look()") });
    }
    return out;
  }
  const by = (tabs, label) => tabs.find(v => v.label === label) || { text: "", svg: [], selects: [] };
  const all = (tabs) => tabs.map(v => v.text + "\n" + v.svg.join("\n")).join("\n");
  const tab = async (key) => js(`t(${q(key)})`);

  // ---- A. the example in euros: the control
  const eur = await visited();
  const [dashboard, calculator, mortgage, settings] = [await tab("tab_dashboard"), await tab("tab_calculator"), await tab("tab_mortgage"), await tab("tab_settings")];
  const rail = eur.map(v => v.label);
  see("A. the rail of the example", rail);
  check("A. every tab of the example in euros draws under its own heading", eur.every(v => !v.text.includes(errView) && v.heading === v.label), eur.filter(v => v.text.includes(errView) || v.heading !== v.label).map(v => v.label));
  check("A. the example in euros writes its amounts with the sign of the euro on the dashboard and on the axes of the loan's charts, and with no sign of the dollar or the zloty anywhere",
    by(eur, dashboard).text.includes(core.I18N.sign(lang, "EUR")) && by(eur, mortgage).svg.some(s => s.includes(core.I18N.sign(lang, "EUR")))
    && !OTHER_SIGNS.EUR.some(sign => shows(all(eur), sign)), [OTHER_SIGNS.EUR.filter(sign => shows(all(eur), sign)), by(eur, mortgage).svg.slice(0, 8)]);

  // ---- B. the example counted in each base
  for(const base of BASES) {
    const w = counted(example, base, lang);
    const mine = core.WalletFile.parse(JSON.stringify(w)), sign = core.I18N.sign(lang, base), money = (x, dec = 0) => core.I18N.money(lang, x, dec, base);
    const opened = await js("(async () => { LocalFile.open = async () => ({ text: " + q(JSON.stringify(w)) + ", name: 'base.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
    await quiet();
    const tabs = await visited();
    const text = all(tabs).toLowerCase();
    const here = `${base}, ${lang}`;
    see(`B. ${here}`, { opened, base: await js("Store.get().settings.base_currency"), rail: tabs.map(v => v.label) });
    check(`B. the example counted in ${base} opens, and every tab of it draws under its own heading, the same tabs as the euro example`,
      opened === true && await js("Store.get().settings.base_currency") === base && tabs.every(v => !v.text.includes(errView) && v.heading === v.label) && JSON.stringify(tabs.map(v => v.label)) === JSON.stringify(rail),
      [opened, tabs.filter(v => v.text.includes(errView) || v.heading !== v.label).map(v => v.label)]);
    const foreign = OTHER_SIGNS[base].filter(s => shows(all(tabs), s));
    check(`B. in ${base} no tab shows the sign of another currency, in its text or in what its charts write (the euro's, ${OTHER_SIGNS[base].filter(s => s !== "€").join(", ")})`, foreign.length === 0, foreign);
    const net = core.Valuation.summary(mine);
    check(`B. the dashboard writes the net worth, the investments and the cash in ${base}, as ${money(net.net_worth)}, ${money(net.investments)}, ${money(net.cash.emergency)}`,
      [net.net_worth, net.investments, net.cash.emergency].every(x => by(tabs, dashboard).text.includes(money(x))), [by(tabs, dashboard).text.slice(0, 300)]);
    check(`B. the labels of the chart of the portfolio carry the sign of ${base} (${sign}), and the axes of the loan's charts write it after the number`,
      by(tabs, dashboard).svg.some(s => s.includes(sign) && /[0-9]/.test(s)) && by(tabs, mortgage).svg.filter(s => s.endsWith(" " + sign)).length >= 3, [by(tabs, dashboard).svg.slice(0, 6), by(tabs, mortgage).svg.slice(0, 8)]);
    // the calculator's plan for its amount of 1000 is the logic's, each line written in the base
    const plan = core.Plan.contribution(mine, 1000, true, mine.settings.prepay_share_pct);
    const lines = plan.lines.filter(l => l.base > 0.005);
    check(`B. the calculator's plan for 1 000 in ${base} is written line by line as the logic plans it (${lines.length} lines, each with ${sign})`,
      lines.length > 2 && lines.every(l => by(tabs, calculator).text.includes(money(l.base, 2))), [lines.map(l => money(l.base, 2)), by(tabs, calculator).text.slice(0, 400)]);
    const st = core.Mortgage.state(mine.mortgage);
    check(`B. the loan's tab writes its balance and its payment in ${base}, as ${money(st.balance)} and ${money(st.payment, 2)}`, by(tabs, mortgage).text.includes(money(st.balance)) && by(tabs, mortgage).text.includes(money(st.payment, 2)),
      [money(st.balance), money(st.payment, 2), by(tabs, mortgage).text.slice(0, 300)]);
    // the headings which count in the base currency name it, and none names the euro
    const said = (key, currency) => js(`t(${q(key)}, { currency: ${q(currency)} })`);
    const shown = [], wrong = [];
    for(const key of HEADINGS) {
      if(text.includes((await said(key, base)).toLowerCase())) shown.push(key);
      if(text.includes((await said(key, "EUR")).toLowerCase())) wrong.push(key);
    }
    see(`B. ${here}: headings shown with the base currency`, shown);
    check(`B. the headings of the tabs which count in the base currency name ${base} (at least eight are on show in the example) and none names the euro`, shown.length >= 8 && wrong.length === 0, { shown: shown.length, wrong });
    // the settings: the currency is said, once, read only
    await js(`openTab(${q(settings)})`); await quiet();
    const set = await js("look()");
    const fixed = await said("set_base_fixed", base);
    check(`B. the settings say the wallet counts in ${base}, chosen once and not changed after, and offer nothing to choose it by: the first panel holds the language alone`,
      set.text.includes(fixed) && set.selects.length === 1 && set.selects[0] === "en,pl,pt", [fixed, set.selects]);
    await shot(`base-${base}-${lang}.png`);
    await js(`openTab(${q(dashboard)})`); await quiet();
    await shot(`base-${base}-dashboard-${lang}.png`);
  }
  check("nothing of this was sent to either service", inPhase("base").length === 0, inPhase("base").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));
};
