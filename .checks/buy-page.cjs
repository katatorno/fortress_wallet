// .checks/buy-page.cjs
//
// What the walks which touch the form of a purchase ask of the page: its panel, its rows by their labels, its toggle, its search and
// the papers found, and the manual choice, each as a function of the page (`window.buy…`), written once. A walk runs `js(BUY_PAGE)` after
// `PAGE_HELPERS`, which it needs (`t`, `shown`, `button`). `buyKit(h)` is what the parts of the walk `buy` stand on: those functions
// installed, the reading of the form, the search and the choice of a paper, one purchase to start from, and the check of the end.

"use strict";

const BUY_PAGE = `
  window.buyP = () => document.querySelector('.view .panel.buy') || null;
  // the label of the quantity names its unit where a paper is counted in one which is not the piece ("How many (g)"): asked for by the plain one it is found too
  window.buyLabelIs = (text, label) => { if(text === label) return true; if(label !== t('buy_how_many')) return false; const [a, b] = t('buy_how_many_unit', { unit: '\u0001' }).split('\u0001'); return text.length > a.length + b.length && text.startsWith(a) && text.endsWith(b); };
  window.buyRowOf = (label) => { const p = buyP(); return p ? [...p.querySelectorAll('row')].find(r => buyLabelIs(r.querySelector(':scope > strong')?.textContent.trim() ?? '', label)) || null : null; };
  window.buyCtrls = (label) => { const r = buyRowOf(label); return r ? [...r.querySelectorAll('input, select')] : []; };
  window.buySet = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; };
  window.buyFill = (label, values) => { const c = buyCtrls(label); if(c.length < values.length) return 'only ' + c.length + ' controls under ' + label; values.forEach((v, i) => { if(v !== null) buySet(c[i], v); }); return 'filled'; };
  window.buyMode = (key) => { const b = [...buyP().querySelectorAll('.toggle > .btn')].find(x => x.textContent.trim() === t(key)); if(!b) return 'no toggle'; b.click(); return 'ok'; };
  window.buyBtn = (label) => button(label, buyP());
  window.buyManual = (name, currency = null, unit = null) => { const d = [...buyP().querySelectorAll('details')].find(x => x.querySelector('summary').textContent.trim().endsWith(t('buy_manual_title'))); if(!d) return 'no fold';
    d.open = true; const texts = [...d.querySelectorAll('input[type=text]')], sel = d.querySelector('select'); buySet(texts[0], name); if(currency) buySet(sel, currency); if(unit && texts[1]) buySet(texts[1], unit);
    const b = button(t('btn_use_paper'), d); b.click(); return 'chosen'; };
  window.buySearchBox = () => { const r = buyRowOf(t('buy_what')); return r ? r.querySelector('input[type=text]') : null; };
  window.buySearchBtn = () => { const r = buyRowOf(t('buy_what')); return r ? button(t('btn_search'), r) : null; };
  window.buyFound = () => [...buyP().querySelectorAll('.found')].map(b => ({ name: b.querySelector('.found-name').textContent, meta: b.querySelector('.found-meta').textContent, kind: b.querySelector('.found-kind')?.textContent || '', why: b.querySelector('.found-why')?.textContent || '', off: b.disabled }));
  window.buyState = () => { const p = buyP(); if(!p) return null; return { mode: [...p.querySelectorAll('.toggle > .btn')].find(b => b.classList.contains('active'))?.textContent.trim() ?? null,
    labels: [...p.querySelectorAll('row > strong')].filter(shown).map(s => s.textContent.trim()), line: p.querySelector('.paper-line')?.textContent ?? null, found: buyFound(), text: p.innerText,
    buttons: [...p.querySelectorAll('button')].filter(shown).map(b => b.textContent.trim()), notes: [...p.querySelectorAll('small')].filter(shown).map(s => s.textContent.trim()) }; };
  true`;

/**
 * What the parts of the walk `buy` (`walks/buy-*.cjs`) stand on, written once: the functions above installed on the page of `h`,
 * the tabs, the search and the choice of a paper, the fields a part reads, the purchase of ORLEN which a part may stand on, and the
 * check every part ends with.
 */
async function buyKit(h) {
  const { lang, js, sleep, waitFor, quiet, check, state, errors, inPhase, clear, mouseClick, weekdayOf, KEY, SESSIONS } = h;
  const q = JSON.stringify;
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  await js(BUY_PAGE);
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.saidNow = () => [...document.querySelectorAll('.alert')].filter(shown).filter(a => !a.querySelector('.alert-confirm')).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.rowOf = (name) => [...document.querySelectorAll('.view .edit-grid tbody tr')].find(r => r.querySelector('input')?.value === name) || null;
    window.dmy = (day) => Dates.dayMonthYear(day);
    window.amt = (v, c, d = 2) => Texts.amount(Store.get(), v, c, d);
    window.prc = (v, c) => Texts.price(Store.get(), v, c);
    window.focusIs = (el) => !!el && document.activeElement === el;
    true`);
  const tabs = { market: await T("tab_market"), metals: await js("Texts.categoryLabel(Store.get(), 'metals')"), tx: await T("tab_transactions"), cash: await T("tab_cash") };
  const open = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const said = async () => { await quiet(); return js("saidNow()"); };
  const found = () => js("buyFound()");
  const dayOf = (n) => SESSIONS.at(n);
  const dmy = (day) => js(`dmy(${q(day)})`);
  const typeIn = (code, text) => js(`buySet(${code}, ${q(text)})`);
  /** Waits for the question of a click to reach the stand-in (the ones counted in the given phase, more than had), and for the page to draw what came. */
  const afterAsk = async (phase, had = 0) => { for(let i = 0; i < 100 && inPhase(phase).length <= had; i++) await sleep(100); await sleep(200); await quiet(300); };
  const search = async (text, phase) => {
    state.phase = phase;
    await typeIn("buySearchBox()", text);
    await mouseClick("buySearchBtn()");
    await afterAsk(phase);
  };
  const choose = async (name) => { await mouseClick(`[...buyP().querySelectorAll('.found')].find(b => b.querySelector('.found-name').textContent === ${q(name)})`); await quiet(); };
  const addBtn = () => mouseClick("buyBtn(t('btn_buy_add'))");
  const accountId = (name) => js(`Store.get().cash.find(c => c.name === ${q(name)}).id`);
  await js(`Settings.saveKey(Store.get(), ${q(KEY)}); true`);
  const tx = { change: await T("btn_change_paper"), prices: await T("btn_prices"), search: await T("btn_search") };
  const warsaw = await T("listing_war");
  const dateBox = "buyCtrls(t('buy_when'))[0]";
  const dp = lang === "en" ? "." : ",";
  const amountBox = "buyCtrls(t('buy_how_much'))[0]", currencyBox = "buyCtrls(t('buy_how_much'))[1]";
  const dayBtn = "buyBtn(t('btn_price_of_day'))";
  const costSaid = await T("search_cost", { perDay: 20 });
  const weekdayKey = (day) => ["weekday_sun", "weekday_mon", "weekday_tue", "weekday_wed", "weekday_thu", "weekday_fri", "weekday_sat"][weekdayOf(day)];
  const changeBtn = "[...buyP().querySelectorAll('button')].find(b => b.textContent.trim().endsWith(t('btn_change_paper')))";
  const modeBtn = (key) => "[...buyP().querySelectorAll('.toggle > .btn')].find(b => b.textContent.trim() === t(" + q(key) + "))";
  // the purchase of section 5 with no check of it, for a part which stands on a paper the wallet holds by its quotes: 2 shares of
  // ORLEN for 50 euros from the emergency fund
  const buyOrlen = async () => {
    await open(tabs.market);
    await search("orlen", "orlen");
    await choose("ORLEN S.A.");
    await js("buyFill(t('buy_how_many'), ['2'])"); await js("buyFill(t('buy_how_much'), ['50', 'EUR'])");
    await js(`buyFill(t('field_source'), [${q(await accountId("Emergency fund"))}])`);
    await addBtn();
    await said(); await clear();
  };
  /** The check every part ends with. */
  const end = async () => check("no error was logged in the walk and nothing but the two services was asked", errors.length === 0, errors.slice(0, 4));

  return { q, T, tabs, open, said, found, dayOf, dmy, typeIn, afterAsk, search, choose, addBtn, accountId, tx, warsaw, dateBox, dp, amountBox, currencyBox, dayBtn, costSaid, weekdayKey, changeBtn, modeBtn, buyOrlen, end };
}

module.exports = { BUY_PAGE, buyKit };
