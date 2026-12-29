// .checks/buy-page.cjs
//
// What the walks which touch the form of a purchase ask of the page: its panel, its rows by their labels, its toggle, its search and
// the papers found, and the manual choice, each as a function of the page (`window.buy…`), written once. A walk runs `js(BUY_PAGE)` after
// `PAGE_HELPERS`, which it needs (`t`, `shown`, `button`).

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

module.exports = { BUY_PAGE };
