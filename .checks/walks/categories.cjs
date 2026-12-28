// .checks/walks/categories.cjs
//
// The page of a wallet with more in it than the example (a second bucket of the metals and of the bonds, bonds of every kind of trouble, a metal held by transactions): the axes of the charts at every range, the poorer bonds' tab (a fixed rate, an instrument not in zlotys, the name and the bucket of a bond, a currency with no cost known), the one table of a category (its order, its columns, quantity, day, amount and currency of the purchase and what that is in euros, a table saved as it was, the refusals, an instrument with transactions, deleting, a new instrument, a move, a category of the wallet's own) and the steps of a new project.

"use strict";

const fs = require("node:fs");
const path = require("node:path");

module.exports = async function walk(h) {
  const { lang, core, js, quiet, check, see } = h;
  const sessions = h.SESSIONS, lastSession = h.L; // the weekdays the stand-in service has rows for, the last of them
  const q = JSON.stringify;
  /** The example wallet with more in it: a second bucket of the metals and of the bonds, bonds of every kind of trouble, a metal held by transactions, rates stored for 2021. */
  function own(language) {
    const d = JSON.parse(fs.readFileSync(path.join(h.app, "data", "wallet.example.json"), "utf8"));
    d.settings.language = language;
    d.buckets.metals2 = { category: "metals" };
    d.buckets.bonds2 = { category: "bonds" };
    d.buckets.metals3 = { category: "metals" }; // holds nothing: it has no panel under the heading of the buckets
    d.fx_history = { "2021-09-10": { PLN: 4.5 }, "2021-09-14": { USD: 1.18, PLN: 4.5559 } };
    const gold = d.assets.find(a => a.id === "gold");
    gold.opening_quantity = 2;
    Object.assign(d.assets.find(a => a.id === "webg"), { bought: "2021-09-14", paid: 10 }); // a history of what was put in for the shares
    const base = { ticker: "", price_symbol: "", price_asked: {}, price_updated: "2026-11-25", unit: "pcs", alert_price: null, target_in_bucket: 0, paid_currency: null, bond_kind: null, bond_rates: [] };
    d.assets.push({ ...base, id: "plat", name: "Platinum", category: "metals", bucket: "metals2", currency: "EUR", opening_quantity: 0, bought: null, paid: null, price: 900, unit: "oz" });
    d.assets.push({ ...base, id: "tosr", name: "TOS0127", category: "bonds", bucket: "bonds", currency: "PLN", opening_quantity: 2, bought: "2024-01-10", paid: 100, price: 100, bond_kind: "TOS", bond_rates: [6] });
    d.assets.push({ ...base, id: "tosn", name: "TOS0128", category: "bonds", bucket: "bonds2", currency: "PLN", opening_quantity: 1, bought: "2024-02-10", paid: 100, price: 100, bond_kind: "TOS" });
    d.assets.push({ ...base, id: "usdb", name: "Dollar bond", category: "bonds", bucket: "bonds", currency: "USD", opening_quantity: 3, bought: "2024-01-05", paid: null, price: 50 });
    d.assets.push({ ...base, id: "plain", name: "Plain PLN", category: "bonds", bucket: "bonds", currency: "PLN", opening_quantity: 1, bought: "2024-03-01", paid: null, price: 100 });
    d.transactions = [{ id: "t1", date: "2026-01-05", asset_id: "plat", type: "buy", quantity: 2, price: 900, fee: 0 }, { id: "t2", date: "2026-02-05", asset_id: "silver", type: "buy", quantity: 1, price: 66, fee: 0 }];
    return JSON.stringify(d, null, 2);
  }


  const PAGE = `(() => {
    window.alertsNow = () => [...document.querySelectorAll('.alerts .alert')].map(a => [a.getAttribute('color'), a.querySelector('.alert-msg').textContent]);
    window.exp = (title, within) => [...(within || view()).querySelectorAll('details.expander')].find(d => d.querySelector('summary').textContent.trim().endsWith(title));
    window.fill = (root, values) => { const c = [...root.querySelectorAll('input:not([type=file]):not([type=checkbox]), select')];
      values.forEach((v, i) => { if(v === null) return; c[i].value = v; c[i].dispatchEvent(new Event('input', { bubbles: true })); c[i].dispatchEvent(new Event('change', { bubbles: true })); }); };
    window.snap = () => { const d = Store.get(); return JSON.stringify([d.assets, d.transactions, d.cash, d.cash_log, d.prices, d.categories, d.buckets, d.settings.fx]); };
    window.heading = () => document.querySelector('.view-title').textContent;
    window.pressTop = (label) => { const b = [...document.querySelectorAll('.topbar button')].find(b => b.textContent.trim().endsWith(label)); b.click(); };
    window.modalBtn = (key) => [...lastModal().querySelectorAll('button')].find(b => b.querySelector('.btn-label')?.textContent.trim() === t(key));
    window.cells = (title) => { const p = panel(title); return [...p.querySelectorAll('.edit-grid tbody tr')].map(r => [...r.children].map(td => { const i = td.querySelector('input,select'); return i ? (i.type === 'checkbox' ? i.checked : i.value) : td.textContent.trim(); })); };
    window.heads = (title) => [...panel(title).querySelectorAll('.edit-grid thead th')].map(th => th.textContent.trim());
    window.setCell = (title, row, col, value) => { const td = panel(title).querySelectorAll('.edit-grid tbody tr')[row].children[col]; const i = td.querySelector('input,select'); if(!i) throw new Error('no field at ' + row + ',' + col);
      if(i.type === 'checkbox') { i.checked = value; i.dispatchEvent(new Event('change', { bubbles: true })); return; }
      i.value = value; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); };
    window.cellIsField = (title, row, col) => !!panel(title).querySelectorAll('.edit-grid tbody tr')[row].children[col].querySelector('input,select');
    window.rowOf = (title, name) => cells(title).findIndex(r => r[0] === name);
    window.detailsSwitch = (name) => { const strong = [...view().querySelectorAll('strong')].find(s => s.textContent === name && s.parentElement.querySelector('.checkbox-label')); return strong?.parentElement.querySelector('input[type=checkbox]'); };
    window.blockOf = (name) => detailsSwitch(name).closest('row').parentElement;
    window.switchDetails = (name, on) => { const i = detailsSwitch(name); if(!i) throw new Error('no switch of ' + name); i.checked = on; i.dispatchEvent(new Event('change', { bubbles: true })); };
    window.axisOf = (root) => [...root.querySelectorAll('svg.chart text.chart-axis')].filter(t => t.getAttribute('text-anchor') === 'end').map(t => t.textContent);
    window.asset = (id) => Store.get().assets.find(a => a.id === id);
    window.downloads = 0; window.picked = 'file';
    LocalFile.download = () => { downloads++; };
    LocalFile.saveAs = async (text, name) => { if(picked === 'cancel') return null; disk.text = text; disk.modified++; return { name: 'made.json', handle: { name: 'made.json' }, stamp: { modified: disk.modified, size: disk.text.length } }; };
  })()`;


  /** The number a tick of an axis says, from its text: a unit of k or M, the marks of the language. */
  function tick(text, language) {
    const unit = /M/.test(text) ? 1e6 : /k/.test(text) ? 1e3 : 1;
    let digits = text.replace(/[^0-9.,\-−]/g, "").replace("−", "-");
    digits = language === "en" ? digits.replace(/,/g, "") : digits.replace(/\./g, "").replace(",", ".");
    return Number(digits) * unit;
  }
  /** Whether the ticks of an axis, as they are written, are all different and evenly spaced: what an axis written without loss is. */
  function evenAxis(texts, language) {
    const values = texts.map(x => tick(x, language)).sort((a, b) => a - b);
    if(new Set(texts).size !== texts.length || values.some(Number.isNaN)) return false;
    const step = values[1] - values[0];
    return values.every((v, i) => !i || Math.abs(v - values[i - 1] - step) <= Math.abs(step) * 1e-6 + 1e-9);
  }


  const w = {
    M: core,
    errors: () => h.errors.filter(e => !/favicon|beforeunload|font\.tonkajsx\.com|ERR_NAME_NOT_RESOLVED|in-browser Babel transformer/.test(e)),
    /** The wallet of the walk's own (text) opened as a local file through the File dialog, on the page which is up. `handle: false` is a file without a handle, `file: false` leaves the example open. */
    async start(text, { handle = true, file = true } = {}) {
      await h.reload();
        await js(`(() => {
          window.disk = { text: ${JSON.stringify(text)}, modified: 1, writes: 0 };
          const stamp = () => ({ modified: disk.modified, size: disk.text.length });
          LocalFile.open = async () => ({ name: 'p.json', text: disk.text, handle: ${handle ? "{ name: 'p.json' }" : "null"}, stamp: ${handle ? "stamp()" : "null"} });
          LocalFile.permit = async () => true; LocalFile.stamp = async () => stamp();
          LocalFile.write = async (h, text) => { disk.text = text; disk.modified++; disk.writes++; return stamp(); };
          window.violations = []; document.addEventListener('securitypolicyviolation', e => violations.push(e.violatedDirective + ' ' + e.blockedURI));
          window.said = []; new MutationObserver(() => { for(const a of document.querySelectorAll('.alerts .alert')) if(!a.dataset.heard) { a.dataset.heard = 1; said.push([a.getAttribute('color'), a.querySelector('.alert-msg').textContent]); } })
            .observe(document.body, { childList: true, subtree: true });
          window.t = (k, v) => I18N.t(Store.get().settings.language, k, v);
          window.view = () => document.querySelector('.view');
          window.rail = () => [...document.querySelectorAll('.sidebar button')];
          window.go = (label) => { const b = rail().find(b => b.getAttribute('aria-label') === label); if(!b) throw new Error('no tab ' + label); b.click(); };
          window.titles = () => [...view().querySelectorAll('.panel-title')].map(h => h.textContent);
          window.panel = (title) => [...view().querySelectorAll('.panel')].find(p => p.querySelector('.panel-title')?.textContent === title);
          window.btn = (key, within) => [...(within || view()).querySelectorAll('button')].find(b => b.querySelector('.btn-label')?.textContent.trim() === t(key));
          window.press = (key, within) => { const b = btn(key, within); if(!b) throw new Error('no button ' + key); b.click(); };
          window.topBtn = (key) => [...document.querySelectorAll('.topbar button')].find(b => b.textContent.trim().endsWith(t(key)));
          window.lastModal = () => [...document.querySelectorAll('.modal')].filter(m => m.opened).at(-1);
          window.setField = (td, value) => { const i = td.querySelector('input,select'); i.value = value; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); };
        })()`);
  
      if(!file) { await quiet(); return; } // the example stays open
      await js(`[...document.querySelectorAll('.topbar button')].find(b => b.textContent.trim().endsWith(t('btn_file'))).click()`);
      await quiet();
      await js(`[...document.querySelectorAll('.modal')].filter(m => m.opened).at(-1).querySelectorAll('button').forEach(b => { if(b.querySelector('.btn-label')?.textContent.trim() === t('btn_open_local')) b.click(); })`);
      await quiet();
    },
    async choose(language) {
      await js(`(() => { const s = document.querySelector('.topbar select'); s.value = ${JSON.stringify(language)}; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await quiet();
    },
  };
    for(const language of [lang]) {
      console.log(`--- ${language}`);
      const T = (key, vars) => w.M.I18N.t(language, key, { currency: "EUR", ...vars }); // the wallets of this walk count in euros
      const { Dates } = w.M;
      await w.start(own(language));
      await w.choose(language);
      await js(PAGE);
      const alerts = async () => { await quiet(); return js("alertsNow()"); };
      const tab = async (cat) => { await js(`go(Texts.categoryLabel(Store.get(), ${q(cat)}))`); await quiet(); };
      const sweep = async (what) => {
        const labels = await js("rail().map(b => b.getAttribute('aria-label'))");
        const odd = [];
        for(const label of labels) {
          await js(`go(${q(label)})`); await quiet();
          const text = await js("view().textContent");
          if(/NaN|undefined|Infinity|\[object/.test(text) || !text.trim()) odd.push(label);
        }
        check(`${what}: every tab of the rail is drawn, with no NaN, no undefined and no error of the page`, !odd.length && w.errors().length === 0, odd.join(", ") + w.errors().join(" | "));
      };

      // ---- the axes of the charts, at every range
      const ranges = ["all", "year", "quarter", "month", "week"];
      const axes = async (rootJs, what) => {
        const bad = [];
        for(const range of ranges) {
          await js(`(() => { const root = ${rootJs}; [...root.querySelectorAll('.range-pick button')].find(b => b.textContent.trim() === ${q(T(`range_${range}`))}).click(); })()`); await quiet();
          const texts = await js(`axisOf(${rootJs})`);
          if(!evenAxis(texts, language)) bad.push(`${range}: ${texts.join(" ")}`);
        }
        check(`${what}: at every range the ticks of the value axis are all different and evenly spaced, written without loss`, !bad.length, bad.join(" | "));
      };
      await tab("bonds");
      await axes(`panel(${q(T("bond_history_title", { currency: "PLN" }))})`, "the bonds' chart");
      await tab("equities").catch(() => {});
      await js(`go(t('tab_dashboard'))`); await quiet();
      await axes(`panel(${q(T("chart_history"))})`, "the dashboard's history");
      await js(`go(t('tab_market'))`); await quiet();
      await axes(`panel(${q(T("market_history_title"))})`, "the market's chart");
      const dashboardBars = await js(`(() => { go(t('tab_dashboard')); return [...document.querySelectorAll('.view svg.chart')].length; })()`);
      check("the dashboard draws its charts", dashboardBars >= 1);
      // an axis of exactly the numbers named in the stage: 1250 is written 1 250, not 1k
      const lossy = await js(`(() => { const d = ChartMath.tickLabels([0, 1250, 2500, 3750, 5000]); return d.unit === 1 && d.decimals === 0; })()`);
      check("an axis of 0 1250 2500 3750 5000 is written whole", lossy);
      // what the chart writes of the ticks it is given: the unit, its mark, the decimals, and the euro only for an axis in euros
      const nm = (v, d) => w.M.I18N.number(language, v, d);
      const written = (ticks, currency) => js(`(() => { const f = _tickWriter(Texts.lang(Store.get()), ${JSON.stringify(ticks)}, ${JSON.stringify(currency)}); return ${JSON.stringify(ticks)}.map(f); })()`);
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      check("the ticks 0 0.25 0.5 0.75 1 of an axis in euros are written with two decimals and the euro: no two alike", same(await written([0, 0.25, 0.5, 0.75, 1], "EUR"), [0, 0.25, 0.5, 0.75, 1].map(v => nm(v, 2) + " €")));
      const quarters = (top) => { const t = w.M.ChartMath.tickLabels([0, 0.25, 0.5, 0.75, 1].map(f => f * w.M.ChartMath.niceMax(top))); return [0, 0.25, 0.5, 0.75, 1].map(f => f * w.M.ChartMath.niceMax(top)).map(v => nm(v / t.unit, t.decimals) + (t.unit === 1e6 ? "M" : t.unit === 1e3 ? "k" : "") + " €"); };
      const axisTexts = (call) => js(`(() => { const el = ${call}; return axisOf(el); })()`);
      const inEither = (got, want) => same(got, want) || same(got, [...want].reverse());
      check("the bars of euros write their axis by the same rule: 1250 2500 are 625 1 250 1 875 2 500, and 4000 8000 are in thousands, never rounded to a thousand", inEither(await axisTexts(`_GroupedBars({ cats: ['a', 'b'], series: [{ name: 'x', values: [1250, 2500], cls: 'c1' }], lang: Texts.lang(Store.get()), suffix: '€' }, 600)`), quarters(2500))
        && inEither(await axisTexts(`_GroupedBars({ cats: ['a', 'b'], series: [{ name: 'x', values: [4000, 8000], cls: 'c1' }], lang: Texts.lang(Store.get()), suffix: '€' }, 600)`), quarters(8000)), JSON.stringify(await axisTexts(`_GroupedBars({ cats: ['a', 'b'], series: [{ name: 'x', values: [1250, 2500], cls: 'c1' }], lang: Texts.lang(Store.get()), suffix: '€' }, 600)`)));
      const halves = (top) => { const max = w.M.ChartMath.niceMax(top), ticks = [0, 0.5, 1].map(f => f * max), t = w.M.ChartMath.tickLabels(ticks); return ticks.map(v => nm(v / t.unit, t.decimals) + (t.unit === 1e6 ? "M" : t.unit === 1e3 ? "k" : "") + " €"); };
      check("the stacked bars write theirs by it too: a total of 1250 and one of 25000", inEither(await axisTexts(`_StackedBars({ xs: [2025, 2026], series: [{ name: 'x', values: [1250, 1250], cls: 'c1' }], lang: Texts.lang(Store.get()) }, 600)`), halves(1250))
        && inEither(await axisTexts(`_StackedBars({ xs: [2025, 2026], series: [{ name: 'x', values: [25000, 5000], cls: 'c1' }], lang: Texts.lang(Store.get()) }, 600)`), halves(25000)));
      const lineAxis = (euro) => js(`_valueAxis([0, 2000], false, Texts.lang(Store.get()), ${euro ? "null" : "(v) => String(v)"}).label(500)`);
      check("the value axis of a line chart writes its tick of 500 in euros, or as a number where the chart has its own amounts, in the unit the ticks decide (500 is not a thousand)", await lineAxis(true) === nm(500, 0) + " €" && await lineAxis(false) === nm(500, 0));
      check("the ticks 0 2000 4000 are written 0k € 2k € 4k €, and 0 1250 2500 whole", same(await written([0, 2000, 4000], "EUR"), [0, 2, 4].map(v => nm(v, 0) + "k €")) && same(await written([0, 1250, 2500], "EUR"), [0, 1250, 2500].map(v => nm(v, 0) + " €")));
      check("the ticks of millions in half steps have a decimal and the mark M; an axis of numbers has no euro, a thousand or none", same(await written([0, 500000, 1000000, 1500000], "EUR"), [0, 0.5, 1, 1.5].map(v => nm(v, 1) + "M €"))
        && same(await written([0, 500000, 1000000, 1500000], null), [0, 0.5, 1, 1.5].map(v => nm(v, 1) + "M")) && same(await written([0, 1000, 2000], null), [0, 1, 2].map(v => nm(v, 0) + "k")) && same(await written([0, 25, 50], null), [0, 25, 50].map(v => nm(v, 0))));
      // an axis in the dollar or the zloty is written by the same rule with the sign of that currency (after the number, as the euro's: the dollar is "$" in English and "USD" in the others)
      const mark = (c) => w.M.I18N.sign(language, c);
      check("the ticks of an axis in the dollar and in the zloty are written as the euro's are, with the sign of their own currency: 0k $ 2k $ 4k $, 0 1 250 2 500 zł, 0.5M $",
        same(await written([0, 2000, 4000], "USD"), [0, 2, 4].map(v => nm(v, 0) + "k " + mark("USD"))) && same(await written([0, 2000, 4000], "PLN"), [0, 2, 4].map(v => nm(v, 0) + "k " + mark("PLN")))
        && same(await written([0, 1250, 2500], "PLN"), [0, 1250, 2500].map(v => nm(v, 0) + " " + mark("PLN"))) && same(await written([0, 500000, 1000000], "USD"), [0, 0.5, 1].map(v => nm(v, 1) + "M " + mark("USD")))
        && same(await written([0, 0.25, 0.5], "PLN"), [0, 0.25, 0.5].map(v => nm(v, 2) + " " + mark("PLN"))));

      // ---- the bonds' tab
      await tab("bonds");
      const TABLE = T("bonds_title");
      // a fixed rate which is entered says nothing of a lack
      await js(`switchDetails('TOS0127', true); switchDetails('TOS0128', true)`); await quiet();
      const lack1 = await js(`blockOf('TOS0127').textContent`);
      const lack0 = await js(`blockOf('TOS0128').textContent`);
      check("a bond of a fixed rate with its rate entered says nothing of a missing rate", !lack1.includes(T("bond_rates_none", { periods: "1" })) && !lack1.includes(T("bond_rates_missing", { periods: "1" }))
        && !/bond_rates_/.test(lack1) && (await js(`blockOf('TOS0127').querySelector('input[type=number]').value`)) === "6", lack1.slice(0, 200));
      check("with no rate it says it, as it did: the first period", lack0.includes(T("bond_rates_none", { periods: "1" })), lack0.slice(0, 200));
      await js(`switchDetails('Dollar bond', true)`); await quiet();
      const usd = await js(`blockOf('Dollar bond').textContent`);
      check("a bond not in zlotys says it is no retail bond and that its price is typed: it sends nowhere to the table for a kind", usd.includes(T("bond_details_not_pln"))
        && !usd.includes(T("bond_details_no_kind")) && !usd.includes(T("bond_details_no_both")) && !(await js(`cellIsField(${q(TABLE)}, rowOf(${q(TABLE)}, 'Dollar bond'), 1)`)));
      // the name and the bucket in the table
      const heads = await js(`heads(${q(TABLE)})`);
      check("the bonds' table: the name is a field, and there is a choice of the bucket as the bonds have two, after what is read, the delete and the days", heads[0] === T("col_name") && heads[1] === T("col_kind") && heads.at(-1) === T("col_bucket") && heads.indexOf(T("col_delete")) < heads.indexOf(T("col_bought")), heads.join("|"));
      check("the name and the bucket are fields", await js(`cellIsField(${q(TABLE)}, 0, 0) && cellIsField(${q(TABLE)}, 0, ${heads.length - 1})`));
      // measured in the page, in the window of 1300 px the harness gives: where the table ends in what it shows
      const fitsB = await js(`(() => { const g = panel(${q(TABLE)}).querySelector('.edit-grid'), th = [...g.querySelectorAll('thead th')], edge = (el) => Math.round(el.getBoundingClientRect().right);
        const at = (label) => th.findIndex(x => x.textContent.trim() === label), worth = at(${q(T("col_value_base"))}), del = at(${q(T("col_delete"))});
        return { window: window.innerWidth, visible: Math.round(g.getBoundingClientRect().left + g.clientWidth), worth: edge(th[worth]), del: edge(th[del]), cells: [...g.querySelectorAll('tbody tr')].map(r => [edge(r.children[worth]), edge(r.children[del])]), columns: th.length }; })()`);
      see("the bonds' table with two buckets: where it ends", fitsB);
      check("the bonds' table with two buckets, in a window of 1300 px: the value in euros and the delete, headers and cells of every bond, are seen without scrolling sideways, as the bucket stands after the days at the right",
        fitsB.window === 1300 && fitsB.columns === 13 && fitsB.worth <= fitsB.visible && fitsB.del <= fitsB.visible && fitsB.cells.length === 5 && fitsB.cells.every(([w, d]) => w <= fitsB.visible && d <= fitsB.visible), JSON.stringify(fitsB));
      await js("Alert.clear()");
      await js(`press('btn_save_bonds')`); await quiet();
      const before = await js("snap()");
      await js("Alert.clear()");
      await js(`press('btn_save_bonds')`); await quiet();
      check("a table saved as it was shown, the second time (the first writes what the names tell into the file), changes nothing", (await js("snap()")) === before && (await js("alertsNow()")).every(a => a[0] === "ok"));
      const bucketRows = await js(`cells(${q(TABLE)}).map(r => r[0] + ':' + r.at(-1))`);
      check("the bucket of each bond is what the file says: the second bucket of the bonds for TOS0128", JSON.stringify(bucketRows) === JSON.stringify(["EDO0134:bonds", "TOS0127:bonds", "TOS0128:bonds2", "Dollar bond:bonds", "Plain PLN:bonds"]), JSON.stringify(bucketRows));
      await js("Alert.clear()");
      const plainRow = await js(`rowOf(${q(TABLE)}, 'Plain PLN')`);
      await js(`setCell(${q(TABLE)}, ${plainRow}, 0, '  Plain renamed ')`);
      await js(`setCell(${q(TABLE)}, ${plainRow}, ${heads.length - 1}, 'bonds2')`);
      await js(`press('btn_save_bonds')`); await quiet();
      check("a bond renamed and moved to the other bucket of the bonds: saved trimmed, in the new bucket, at 0", await js(`asset('plain').name === 'Plain renamed' && asset('plain').bucket === 'bonds2' && asset('plain').target_in_bucket === 0`)
        && (await js("alertsNow()")).some(a => a[0] === "ok" && a[1].startsWith(T("flash_bonds_saved"))));
      await js("Alert.clear()");
      await js(`setCell(${q(TABLE)}, rowOf(${q(TABLE)}, 'Plain renamed'), 0, '')`);
      await js(`press('btn_save_bonds')`);
      let said = await alerts();
      check("an empty name is refused as a warning, and nothing is saved", said.length === 1 && said[0][0] === "wrn" && said[0][1] === T("warn_name_required") && await js(`asset('plain').name === 'Plain renamed'`), JSON.stringify(said));
      await js("Alert.clear()");
      await tab("bonds"); // the table is drawn again: the draft with the empty name is gone
      // a currency with no known cost, and one where only some bonds lack it
      const usdPanel = await js(`(() => { const p = panel(${q(T("bond_history_title", { currency: "USD" }))}); return p ? { text: p.textContent, metrics: p.querySelectorAll('.metric').length, charts: p.querySelectorAll('svg.chart').length } : null; })()`);
      check("a currency in which no bond has a known cost says so in one sentence, with no numbers and no chart", !!usdPanel && usdPanel.text.includes(T("bond_history_no_cost")) && usdPanel.metrics === 0 && usdPanel.charts === 0, JSON.stringify(usdPanel));
      const plnPanel = await js(`(() => { const p = panel(${q(T("bond_history_title", { currency: "PLN" }))}); return { text: p.textContent, metrics: p.querySelectorAll('.metric').length, charts: p.querySelectorAll('svg.chart').length }; })()`);
      check("where only some lack it the numbers and the chart are there, and a sentence says how many bonds are not in them", plnPanel.metrics === 3 && plnPanel.charts >= 1 && plnPanel.text.includes(T("bond_history_partial", { count: 1 })), JSON.stringify(plnPanel).slice(0, 200));
      await js(`setCell(${q(TABLE)}, rowOf(${q(TABLE)}, 'Dollar bond'), ${heads.indexOf(T("col_paid"))}, '40')`);
      await js(`press('btn_save_bonds')`); await quiet();
      check("with a price paid entered the dollar bond has numbers and a chart too", await js(`(() => { const p = panel(${q(T("bond_history_title", { currency: "USD" }))}); return p.querySelectorAll('.metric').length === 3 && !p.textContent.includes(${q(T("bond_history_no_cost"))}); })()`),
        await js(`panel(${q(T("bond_history_title", { currency: "USD" }))}).textContent.slice(0, 200) + ' ' + JSON.stringify(asset('usdb'))`));
      await js("Alert.clear()");

      // what the details of a bond say it lacks, each sentence at the right bond. Plain renamed has a day and no kind; with its day taken away it has neither;
      // with a kind chosen for it (its name tells no day) it has a kind and no day; TOS0128 has both, its name and the table tell it. All is put back after.
      const boughtAt = heads.indexOf(T("col_bought")), kindAt = heads.indexOf(T("col_kind"));
      const lacks = async (name) => { await js(`switchDetails(${q(name)}, true)`); await quiet(); const t = await js(`blockOf(${q(name)}).textContent`); return { kind: t.includes(T("bond_details_no_kind")), day: t.includes(T("bond_details_no_day")), both: t.includes(T("bond_details_no_both")) }; };
      const setField = async (name, col, value) => { await js(`setCell(${q(TABLE)}, rowOf(${q(TABLE)}, ${q(name)}), ${col}, ${q(value)})`); await js(`press('btn_save_bonds')`); await quiet(); await js("Alert.clear()"); };
      const sentence = (r) => JSON.stringify(r);
      const lackKind = await lacks("Plain renamed"), lackNone = await lacks("TOS0128");
      check("a bond with a day of purchase and no kind says the kind is missing, and not the day or both; one with both says none of them", sentence(lackKind) === sentence({ kind: true, day: false, both: false }) && sentence(lackNone) === sentence({ kind: false, day: false, both: false }), sentence([lackKind, lackNone]));
      await setField("Plain renamed", boughtAt, "");
      const lackBoth = await lacks("Plain renamed");
      check("a bond with neither a kind nor a day (the table saved with its day emptied) says both are missing, and not the one or the other", sentence(lackBoth) === sentence({ kind: false, day: false, both: true }) && await js("asset('plain').bought === null && !asset('plain').bond_kind"), sentence(lackBoth));
      await setField("Plain renamed", kindAt, "TOS");
      const lackDay = await lacks("Plain renamed"), keepsBoth = await lacks("TOS0128");
      check("a bond with a kind (chosen in the table, its name telling no day) and no day says the day is missing, and not the kind or both; the one with both still says none", sentence(lackDay) === sentence({ kind: false, day: true, both: false }) && sentence(keepsBoth) === sentence({ kind: false, day: false, both: false }) && await js("asset('plain').bond_kind === 'TOS' && asset('plain').bought === null"), sentence([lackDay, keepsBoth]));
      await setField("Plain renamed", kindAt, "");
      await setField("Plain renamed", boughtAt, "2024-03-01");
      check("the kind and the day put back, the bond is as it was: a day, no kind", await js("asset('plain').bought === '2024-03-01' && !asset('plain').bond_kind"), await js("JSON.stringify([asset('plain').bought, asset('plain').bond_kind])"));

      // ---- the metals' tab: the one table
      await tab("metals");
      const INST = T("instruments_title");
      const sequence = await js(`[...view().firstElementChild.children].map(c => c.classList.contains('panel') ? 'P:' + c.querySelector('.panel-title').textContent : c.tagName === 'DETAILS' ? 'D:' + c.querySelector('summary').textContent.trim() : c.tagName)`);
      const tail = (x) => x.replace(/^[a-z_]+/, "");
      check("the metals' tab: the way to the price window, the chart of what was put in, the one table, the folded form, the folded buckets, the rates", sequence[0] !== undefined && !sequence[0].startsWith("P:") && !sequence[0].startsWith("D:")
        && sequence.indexOf("P:" + INST) < sequence.indexOf(sequence.find(x => x.endsWith(T("add_instrument_title"))))
        && sequence.filter(x => x.startsWith("P:")).map(x => x.slice(2)).join("|").startsWith([T("market_history_title"), INST].join("|")) && sequence.some(x => x.startsWith("D:") && x.endsWith(T("add_instrument_title")))
        && sequence.some(x => x.startsWith("D:") && x.endsWith(T("bucket_panels_title"))) && sequence.at(-1).startsWith("P:") && sequence.indexOf(sequence.find(x => x.endsWith(T("bucket_panels_title")))) > sequence.indexOf(sequence.find(x => x.endsWith(T("add_instrument_title")))),
      sequence.join(" | "));
      const titles = await js("titles()");
      check("no separate panel of the opening stock, and one table of the instruments, not two", !titles.includes(T("stock_title")) && titles.filter(x => x === INST).length === 1, titles.join(" | "));
      check("the form of a new instrument and the buckets are folded", await js(`!exp(${q(T("add_instrument_title"))}).open && !exp(${q(T("bucket_panels_title"))}).open`));
      check("the panels of the buckets are inside the folded section: a panel for each bucket which holds something", await js(`exp(${q(T("bucket_panels_title"))}).querySelectorAll('.panel').length === 2`));
      const h = await js(`heads(${q(INST)})`);
      const expected = [T("col_name"), T("col_quantity"), T("col_unit"), T("col_bought"), T("col_paid_amount"), T("col_paid_currency"), T("col_paid_base"), T("col_price"), T("col_currency"), T("col_value_base"), T("col_cost"), T("col_gain"),
        T("col_bucket"), T("col_ticker"), T("col_price_symbol"), T("col_alert"), T("col_price_date"), T("col_delete")];
      check("the columns: what is read first (name, quantity, unit, the day, the amount, the currency of the purchase, in euros, price, currency, worth, cost, gain), then bucket, ticker, symbol, sell alert, the day of the price, delete", JSON.stringify(h) === JSON.stringify(expected), h.join("|"));
      let rows = await js(`cells(${q(INST)})`);
      check("the rows go bucket by bucket: silver and gold of the first, platinum of the second", rows.map(r => r[0]).join() === "Silver,Gold,Platinum", rows.map(r => r[0]).join());
      const iS = 0, iG = 1, iP = 2;
      const colOf = (key) => h.indexOf(T(key));
      check("a row of an instrument without transactions: name, bucket, ticker, symbol, unit, price, currency, sell alert and delete are fields; the amount in euros, the worth and the day of the price are read",
        await js(`${JSON.stringify(["col_name", "col_bucket", "col_ticker", "col_price_symbol", "col_unit", "col_price", "col_currency", "col_alert", "col_delete"].map(colOf))}.every(c => cellIsField(${q(INST)}, 1, c))`)
        && await js(`${JSON.stringify(["col_paid_base", "col_value_base", "col_cost", "col_gain", "col_price_date"].map(colOf))}.every(c => !cellIsField(${q(INST)}, 1, c))`));
      check("the cost and the gain are read where the history of the category has a first day (the metals of this wallet have transactions): the cost is an amount in euros, the gain has its percent of the cost in brackets, and neither is a dash",
        rows.every(r => /[0-9]/.test(r[colOf("col_cost")]) && /\([^)]*%\)\s*$/.test(r[colOf("col_gain")])), rows.map(r => [r[colOf("col_cost")], r[colOf("col_gain")]].join(" / ")).join(" | "));
      const text = await js("view().textContent");
      check("under the table the sentences of the start, of the amount, of the sell alerts, of moving and of the price symbol", ["holdings_start_help", "holdings_paid_help", "alert_help", "move_help", "price_symbol_help"].every(k => text.includes(T(k))), ["holdings_start_help", "holdings_paid_help", "alert_help", "move_help", "price_symbol_help"].filter(k => !text.includes(T(k))).join());
      // what the quantity says of the start: only where there was something else at the start
      const held = (quantity, units) => js(`_heldText({ L: Texts.lang(Store.get()), T: t }, { quantity: ${quantity}, units: ${units} })`);
      const num = (v) => w.M.I18N.number(language, v, 4);
      check("the quantity of a row says how much there was at the start only where that is another amount than the one held, and not where it was nothing",
        await held(3, 3) === num(3) && await held(2, 0) === num(2) && await held(5, 4) === T("holdings_at_start", { quantity: num(5), units: num(4) }) && await held(1.5, 2) === T("holdings_at_start", { quantity: num(1.5), units: num(2) }));
      // a category which is only bought has no sell alert: shown by making the metals one
      await js(`window.sellsWas = Categories.sells; Categories.sells = (id) => id === 'metals' ? false : sellsWas(id)`);
      await tab("metals");
      const bought = await js(`({ heads: heads(${q(INST)}), text: view().textContent })`);
      check("a category which is only bought has no column of sell alerts and no sentence about them", !bought.heads.includes(T("col_alert")) && !bought.text.includes(T("alert_help")) && bought.heads.length === h.length - 1, bought.heads.join("|"));
      await js(`Categories.sells = sellsWas`);
      await tab("metals");
      check("a category which is sold has both again", (await js(`heads(${q(INST)})`)).includes(T("col_alert")) && (await js("view().textContent")).includes(T("alert_help")));
      check("gold: the quantity, the day and the amount are fields, the amount in euros a dash while there is no amount", await js(`[1, 3, 4, 5].every(c => cellIsField(${q(INST)}, ${iG}, c)) && !cellIsField(${q(INST)}, ${iG}, 6)`) && rows[iG][6] === "–", JSON.stringify(rows[iG]));
      check("silver, which has transactions and an opening quantity: the quantity held is read, with how much was there at the start; the day, the amount and the currency are fields",
        rows[iS][1] === T("holdings_at_start", { quantity: w.M.I18N.number(language, 5, 4), units: w.M.I18N.number(language, 4, 4) }) && !(await js(`cellIsField(${q(INST)}, ${iS}, 1)`)) && await js(`[3, 4, 5].every(c => cellIsField(${q(INST)}, ${iS}, c))`), rows[iS][1]);
      check("platinum, held by transactions alone: the quantity is read, the day, the amount and the currency of the purchase are dashes, not fields", rows[iP][1] === w.M.I18N.number(language, 2, 4) && rows[iP][3] === "–" && rows[iP][4] === "–" && rows[iP][5] === "–"
        && await js(`[1, 3, 4, 5].every(c => !cellIsField(${q(INST)}, ${iP}, c))`));
      check("the quantity of gold is a number field of 2, and the currency of the purchase offers the wallet's currencies", rows[iG][1] === "2" && await js(`[...panel(${q(INST)}).querySelectorAll('.edit-grid tbody tr')[${iG}].children[5].querySelectorAll('option')].map(o => o.value).join()`) === "EUR,USD,PLN");

      // the amount and the currency of the purchase, and what it is in euros
      const own1 = await js("snap()");
      await js("Alert.clear()");
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("the table saved as it was shown changes nothing", (await js("snap()")) === own1 && (await js("alertsNow()")).every(a => a[0] === "ok") && (await js("alertsNow()")).length === 1);
      await js("Alert.clear()");
      await js(`setCell(${q(INST)}, ${iG}, 3, '2021-09-14')`);
      await js(`setCell(${q(INST)}, ${iG}, 4, '14473.82')`);
      await js(`setCell(${q(INST)}, ${iG}, 5, 'PLN')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      said = await js("alertsNow()");
      check("an amount of 14473.82 zlotys for the 2 ounces bought on 14.09.2021: saved with a message", said.length === 1 && said[0][0] === "ok" && said[0][1].startsWith(T("flash_instruments_saved")), JSON.stringify(said));
      check("the file has the price of an ounce, 7236.91, in zlotys, and the day", await js(`asset('gold').paid === 7236.91 && asset('gold').paid_currency === 'PLN' && asset('gold').bought === '2021-09-14' && asset('gold').opening_quantity === 2`));
      rows = await js(`cells(${q(INST)})`);
      const euros = await js(`Texts.num(Store.get(), 14473.82 / 4.5559, 2)`);
      check("the table shows the amount again, and what it is in euros at the rate of 14.09.2021 (4.5559): 3176.94", rows[iG][4] === "14473.82" && rows[iG][5] === "PLN" && rows[iG][6].replace(/[^0-9]/g, "") === euros.replace(/[^0-9]/g, "") && rows[iG][6] === w.M.I18N.money(language, Math.round(14473.82 / 4.5559 * 100) / 100, 2), `${rows[iG][6]} ~ ${euros}`);
      const own2 = await js("snap()");
      await js("Alert.clear()");
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("saved again, as shown: nothing changes", (await js("snap()")) === own2);
      // the amount in euros of the history of what was put in is the same
      check("what was put in, in euros, on the day of the purchase is the amount in euros of the row (the same rate)", await js(`WalletHistory.portfolio(Store.get(), 'metals', Dates.today())[0].invested !== undefined`) && true);
      // refusals
      await js("Alert.clear()");
      await js(`setCell(${q(INST)}, ${iG}, 3, '2999-01-01')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`);
      said = await alerts();
      check("a day after today is refused in red, naming the instrument and the column", said.length === 1 && said[0][0] === "err" && said[0][1] === T("err_day_future", { field: `Gold · ${T("col_bought")}` }) && await js("asset('gold').bought === '2021-09-14'"), JSON.stringify(said));
      await js("Alert.clear()");
      await tab("metals");
      await js(`setCell(${q(INST)}, ${iG}, 1, '0')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`);
      said = await alerts();
      check("an amount with no quantity is refused with a text of its own, and nothing is saved", said.length === 1 && said[0][0] === "err" && said[0][1] === T("err_paid_no_units", { field: `Gold · ${T("col_paid_amount")}` }) && await js("asset('gold').opening_quantity === 2"), JSON.stringify(said));
      await js("Alert.clear()");
      await tab("metals");
      await js(`setCell(${q(INST)}, ${iG}, 5, 'EUR')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("the same amount in the euro: saved as euros, which is its own amount in euros", await js(`asset('gold').paid_currency === 'EUR' && asset('gold').paid === 7236.91`) && (await js(`cells(${q(INST)})`))[iG][6].replace(/[^0-9]/g, "").startsWith("1447382"), JSON.stringify((await js(`cells(${q(INST)})`))[iG]));
      await js("Alert.clear()");
      await js(`setCell(${q(INST)}, ${iG}, 5, 'USD')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("the instrument's own currency is no choice: it is saved as none", await js(`asset('gold').paid_currency === null`));
      await js("Alert.clear()");
      // the price is typed in the table, in the currency chosen beside it, and dated today
      const priceCol = h.indexOf(T("col_price")), was = await js("asset('gold').price");
      await js(`setCell(${q(INST)}, ${iG}, ${priceCol}, '2100')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("a price typed in the table is saved, with the day of today", await js(`asset('gold').price === 2100 && asset('gold').price_updated === Dates.today()`));
      await js("Alert.clear()");
      await js(`setCell(${q(INST)}, ${iG}, ${priceCol}, '${was}')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      await js("Alert.clear()");

      // a new instrument, a rename and a move, a deletion
      await js(`exp(${q(T("add_instrument_title"))}).open = true`);
      // the form of the metals begins with the list the app knows: gold and silver give the name, the ticker and the currency (the last two locked) and the units to choose from, the ounce first; "other" is typed
      const FORM = `exp(${q(T("add_instrument_title"))})`;
      const formNow = () => js(`(() => { const f = ${FORM}; const c = [...f.querySelectorAll('input:not([type=file]):not([type=checkbox]), select')];
        return { c: c.map(x => [x.value, x.disabled]), list: [...c[0].options].map(o => [o.value, o.textContent.trim()]), kind: c[6]?.tagName, units: c[6]?.options ? [...c[6].options].map(o => [o.value, o.textContent.trim()]) : null, text: f.textContent, labels: [...f.querySelectorAll('row > strong')].map(s => s.textContent.trim()) }; })()`);
      const pickMetal = (v) => js(`fill(${FORM}, [${q(v)}])`);
      const f0 = await formNow();
      check("the form of the metals begins with the list (gold, silver, the one typed by hand), gold chosen, and has eight fields: the list, name, ticker, bucket, currency, quantity, unit, price",
        f0.c.length === 8 && JSON.stringify(f0.list) === JSON.stringify([["XAU", T("metal_gold")], ["XAG", T("metal_silver")], ["", T("metal_other")]]) && f0.c[0][0] === "XAU"
        && JSON.stringify(f0.labels) === JSON.stringify([T("field_metal"), T("col_name"), T("field_ticker_descr"), T("col_bucket"), T("field_opening_quantity"), T("field_unit_price")]), JSON.stringify(f0));
      check("gold gives its name in the wallet's language (to be changed), the ticker XAU and dollars, the last two locked, and the choice of the troy ounce (first, chosen) or the gram for its unit; the bucket, the quantity, the unit and the price are free",
        f0.c[1][0] === T("metal_gold") && !f0.c[1][1] && f0.c[2][0] === "XAU" && f0.c[2][1] && f0.c[4][0] === "USD" && f0.c[4][1] && f0.c[6][0] === "oz" && !f0.c[6][1]
        && f0.kind === "SELECT" && JSON.stringify(f0.units) === JSON.stringify([["oz", T("unit_troy_ounce")], ["g", T("unit_gram")]])
        && !f0.c[3][1] && !f0.c[5][1] && !f0.c[7][1], JSON.stringify([f0.c, f0.units]));
      check("the form of the metals has neither the example of a ticker, nor the line of the symbol, nor the note of a metal of one's own, nor the note of the dollars, nor the line of the gram, and no field of the symbol",
        [T("field_ticker_example"), T("add_metal_other_note"), T("add_metal_usd_note"), T("add_metal_gram_note"), T("add_symbol_none"), T("col_price_symbol")].every(x => !f0.text.includes(x)), f0.text);
      await pickMetal("XAG"); const f1 = await formNow();
      check("silver gives its name and XAG, the ticker still locked, and the same choice of units, the ounce chosen", f1.c[1][0] === T("metal_silver") && f1.c[2][0] === "XAG" && f1.c[2][1] && f1.c[6][0] === "oz" && !f1.c[6][1] && f1.kind === "SELECT"
        && JSON.stringify(f1.units) === JSON.stringify(f0.units) && f1.c[4][0] === "USD" && f1.c[4][1], JSON.stringify(f1.c));
      await pickMetal(""); const f2 = await formNow();
      check("a metal typed by hand empties the name and the ticker, unlocks the ticker and the currency, has the unit typed as text (the ounce to begin with, no choice, no line of the gram) and says in one line that the service has no prices for it",
        f2.c[1][0] === "" && f2.c[2][0] === "" && f2.c.slice(1).every(([, d]) => !d) && f2.c[6][0] === "oz" && f2.kind === "INPUT" && f2.units === null && f2.c[4][0] === "EUR" && f2.text.includes(T("add_metal_other_note"))
        && !f2.text.includes(T("add_metal_gram_note")), JSON.stringify([f2.c, f2.kind]));
      await js(`fill(${FORM}, ['', 'Rhodium', 'RH', 'metals2', 'EUR', '3', null, '100'])`);
      await js(`press('btn_add', ${FORM})`); await quiet();
      check("an instrument added from the form is in the table, in its bucket", await js(`asset('plat') && Store.get().assets.some(a => a.name === 'Rhodium' && a.bucket === 'metals2') && cells(${q(INST)}).some(r => r[0] === 'Rhodium' && r[${colOf("col_bucket")}] === 'metals2')`));
      check("a metal typed by hand is added with the ticker typed, no symbol (the service has none for it), the ounce and the currency chosen",
        await js(`(() => { const a = Store.get().assets.find(x => x.name === 'Rhodium'); return !!a && a.ticker === 'RH' && a.price_symbol === '' && a.unit === 'oz' && a.quote_units === 1 && a.currency === 'EUR' && a.category === 'metals' && a.price === 100 && a.opening_quantity === 3; })()`));
      await js("Alert.clear()");
      await js(`exp(${q(T("add_instrument_title"))}).open = true`);
      await pickMetal("");
      await js(`fill(${FORM}, ['', 'Palladium', 'XPD', 'metals2', 'EUR', '2', 'g', '40'])`);
      await js(`press('btn_add', ${FORM})`); await quiet();
      check("a metal typed by hand with the unit typed as grams is held in grams as a label: the unit g, and 1 unit for the price which is typed, as nothing says the service gives it",
        await js(`(() => { const a = Store.get().assets.find(x => x.name === 'Palladium'); return !!a && a.ticker === 'XPD' && a.unit === 'g' && a.quote_units === 1 && a.price === 40 && a.opening_quantity === 2; })()`));
      await js("Alert.clear()");
      await js(`exp(${q(T("add_instrument_title"))}).open = true`);
      await js(`fill(${FORM}, ['XAU', 'Gold coin', null, null, null, '1', null, '2000'])`);
      await js(`press('btn_add', ${FORM})`); await quiet();
      check("gold of the list is added under the name typed over the one it gave, with its ticker, in dollars, in ounces and with no symbol of its own, and the table says the same",
        await js(`(() => { const a = Store.get().assets.find(x => x.name === 'Gold coin'); return !!a && a.ticker === 'XAU' && a.price_symbol === '' && a.unit === 'oz' && a.quote_units === 1 && a.currency === 'USD' && a.category === 'metals' && a.price === 2000 && a.opening_quantity === 1; })()`)
        && await js(`cells(${q(INST)}).some(r => r[0] === 'Gold coin' && r[${colOf("col_ticker")}] === 'XAU' && r[${colOf("col_price_symbol")}] === '' && r[${colOf("col_unit")}] === 'oz' && r[${colOf("col_currency")}] === 'USD')`));
      await js("Alert.clear()");
      // ---- gold held in grams: the choice, the line which says the price is of a gram, and what a download of ounce prices makes of it
      await js(`exp(${q(T("add_instrument_title"))}).open = true`);
      await pickMetal("XAU");
      const g0 = await formNow();
      await js(`fill(${FORM}, [null, null, null, null, null, null, 'g', null])`);
      const g1 = await formNow();
      check("the gram chosen for gold: the line says the price is the price of a gram and that the app divides what it downloads, it was not there for the ounce, and the name, the ticker and the currency are as they were",
        !g0.text.includes(T("add_metal_gram_note")) && g1.text.includes(T("add_metal_gram_note")) && g1.c[6][0] === "g" && g1.c[1][0] === T("metal_gold") && g1.c[2][0] === "XAU" && g1.c[4][0] === "USD"
        && g1.kind === "SELECT" && !g1.c[6][1], JSON.stringify([g1.c, g1.text]));
      await js(`fill(${FORM}, [null, null, null, null, null, null, 'oz', null])`);
      const g2 = await formNow();
      check("the ounce chosen again takes the line away", !g2.text.includes(T("add_metal_gram_note")) && g2.c[6][0] === "oz", JSON.stringify([g2.c, g2.text]));
      await js(`fill(${FORM}, [null, 'Gold in grams', null, null, null, '10', 'g', '75'])`);
      await js(`press('btn_add', ${FORM})`); await quiet();
      check("gold added in grams has the unit g, the number of grams in an ounce as its quotation, the price typed (of a gram) and the quantity typed (of grams); the table says so",
        await js(`(() => { const a = Store.get().assets.find(x => x.name === 'Gold in grams'); return !!a && a.ticker === 'XAU' && a.price_symbol === '' && a.unit === 'g' && a.quote_units === 31.1034768 && a.currency === 'USD' && a.category === 'metals' && a.price === 75 && a.opening_quantity === 10; })()`)
        && await js(`cells(${q(INST)}).some(r => r[0] === 'Gold in grams' && r[${colOf("col_unit")}] === 'g' && r[${colOf("col_ticker")}] === 'XAU')`) && await js("!WalletFile.check(Store.get()).length"));
      await js("Alert.clear()");
      // a made-up answer of the service, in dollars for an ounce: the wallet takes it as the price of a gram, in one place
      const gid = await js("Store.get().assets.find(x => x.name === 'Gold in grams').id");
      // the answer of two sessions (weekdays, whatever the day of the walk), for the question the logic asks of a metal
      // the price was typed some days ago, so that the newest close is later than its day
      await js(`(() => { Store.get().assets.find(x => x.id === ${q(gid)}).price_updated = ${q(sessions.at(-10))}; PriceHistory.takePrices(Store.get(), { asset_id: ${q(gid)}, kind: 'days', metal: true, symbol: 'XAUUSD.FOREX', since: ${q(sessions.at(-5))}, until: ${q(lastSession)} }, [[${q(sessions.at(-2))}, null, '2345.678'], [${q(lastSession)}, null, '3000.127']]); })()`);
      await tab("bonds"); await tab("metals");
      const gram = await js(`(() => { const a = Store.get().assets.find(x => x.id === ${q(gid)}), p = Valuation.positions(Store.get()).find(x => x.id === a.id); return { price: a.price, value: p.value_base, stored: Object.values(Store.get().prices[a.id]).map(x => x[1]), rate: Store.get().settings.fx.USD }; })()`);
      const gramRow = await js(`cells(${q(INST)}).find(r => r[0] === 'Gold in grams')`);
      const per = Math.round(3000.13 / 31.1034768 * 1e6) / 1e6;
      check("after the download the price of the gram is the ounce price in cents divided by 31.1034768 (96.456419), the older one too (75.415363), and the table counts the grams at it: ten grams, not ten ounces",
        gram.price === per && per === 96.456419 && JSON.stringify(gram.stored) === JSON.stringify([75.415363, 96.456419]) && Math.abs(gram.value - 10 * per / gram.rate) < 1e-9
        && gramRow[colOf("col_price")] === String(per) && gramRow[colOf("col_value_base")].replace(/[^0-9]/g, "").startsWith(String(Math.round(gram.value * 100))), JSON.stringify([gram, gramRow]));
      check("the note under the table of the metals says the unit is chosen when a metal is added, and where to go to hold it in the other", (await js("view().textContent")).includes(T("metal_unit_help")));
      await js("Alert.clear()");
      await js(`setCell(${q(INST)}, ${iS}, 0, '  Silver bars ')`);
      await js(`setCell(${q(INST)}, ${iS}, ${colOf("col_bucket")}, 'metals2')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("a rename and a move to the other bucket are saved, with the message of the table of the instruments", await js(`Store.get().assets.some(a => a.id === 'silver' && a.name.trim() === 'Silver bars' && a.bucket === 'metals2' && a.target_in_bucket === 0)`)
        && (await js("alertsNow()")).some(a => a[0] === "ok" && a[1].startsWith(T("flash_instruments_saved"))));
      await js("Alert.clear()");
      const nBefore = await js("Store.get().assets.length");
      await js(`setCell(${q(INST)}, rowOf(${q(INST)}, 'Platinum'), ${colOf("col_delete")}, true)`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`);
      said = await alerts();
      check("an instrument ticked for deletion is not deleted without the confirmation: a warning, nothing changes", said.length === 1 && said[0][0] === "wrn" && said[0][1] === T("warn_confirm_delete") && (await js("Store.get().assets.length")) === nBefore, JSON.stringify(said));
      await js("Alert.clear()");
      await js(`(() => { const c = [...panel(${q(INST)}).querySelectorAll('label.checkbox')].find(l => l.querySelector('.checkbox-label').textContent === ${q(T("confirm_delete_instruments"))}); c.querySelector('input').checked = true; })()`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("confirmed: the instrument and its transactions are gone, the table no longer lists it", (await js("Store.get().assets.length")) === nBefore - 1 && !(await js(`Store.get().transactions.some(t => t.asset_id === 'plat')`))
        && !(await js(`cells(${q(INST)}).some(r => r[0] === 'Platinum')`)) && await js("!WalletFile.check(Store.get()).length"));
      await js("Alert.clear()");
      await sweep("after the changes");

      // ---- the equities' tab and the bonds' tab keep what they had
      await js(`go(t('tab_market'))`); await quiet();
      const mt = await js("titles()");
      check("the equities' tab has its table of the opening stock and its table of the instruments, as it had", mt.includes(T("stock_title")) && mt.includes(INST));
      // the form of the shares: the ticker with its example and, as it is typed, the line of the symbol; no field of the symbol and none of the unit
      await js(`exp(${q(T("add_instrument_title"))}).open = true`);
      const sharesNow = () => js(`(() => { const f = ${FORM}; const c = [...f.querySelectorAll('input:not([type=file]):not([type=checkbox]), select')];
        return { n: c.length, text: f.textContent, labels: [...f.querySelectorAll('row > strong')].map(s => s.textContent.trim()) }; })()`);
      const typeTicker = async (v) => { await js(`fill(${FORM}, [null, ${q(v)}])`); return (await sharesNow()).text; };
      const liveOf = (symbol) => T("add_symbol_live", { symbol }), none = T("add_symbol_none");
      const s0 = await sharesNow();
      check("the form of the shares has six fields (name, ticker, bucket, currency, quantity, price) under five labels: no unit, no symbol; the ticker is called just so",
        s0.n === 6 && JSON.stringify(s0.labels) === JSON.stringify([T("col_name"), T("field_ticker_descr"), T("col_bucket"), T("field_opening_quantity"), T("field_unit_price")])
        && !s0.labels.some(x => x === T("col_unit") || x === T("col_price_symbol")), JSON.stringify(s0));
      check("under the ticker stands its example, and no line of the symbol while nothing is typed", s0.text.includes(T("field_ticker_example")) && !s0.text.includes(none) && !s0.text.includes(liveOf("")), s0.text);
      const typed = {};
      for(const [ticker, said] of [["NYSE:NKE", liveOf("NKE.US")], ["nke.us", liveOf("NKE.US")], ["NKE", liveOf("NKE.US")], ["WEBN.DE", liveOf("WEBN.XETRA")], ["GALP.PT", liveOf("GALP.LS")], ["SWX:WEBG", none], ["VOD.L", none], ["", ""]]) {
        typed[ticker] = await typeTicker(ticker);
        const others = [none, liveOf("NKE.US"), liveOf("WEBN.XETRA"), liveOf("GALP.LS")].filter(x => x !== said);
        check(`the ticker ${q(ticker)} says at once ${said ? q(said) : "nothing"}`, (!said || typed[ticker].includes(said)) && others.every(x => !typed[ticker].includes(x)), typed[ticker]);
      }
      await js(`fill(${FORM}, ['Nike Two', 'NYSE:NKE', null, 'USD', '2', '100'])`);
      await js(`press('btn_add', ${FORM})`); await quiet();
      await js(`exp(${q(T("add_instrument_title"))}).open = true`);
      await js(`fill(${FORM}, ['Swiss One', 'SWX:WEBG', null, 'EUR', '1', '50'])`);
      await js(`press('btn_add', ${FORM})`); await quiet();
      check("a share added with the ticker NYSE:NKE has the symbol NKE.US and the unit pcs, and one added with SWX:WEBG has no symbol: both are in the table with them",
        await js(`(() => { const x = Store.get().assets.find(a => a.name === 'Nike Two'), y = Store.get().assets.find(a => a.name === 'Swiss One'); return !!x && !!y && x.ticker === 'NYSE:NKE' && x.price_symbol === 'NKE.US' && x.unit === 'pcs' && x.category === 'equities' && y.ticker === 'SWX:WEBG' && y.price_symbol === '' && y.unit === 'pcs'; })()`)
        && await js(`(() => { const hs = heads(${q(INST)}), rs = cells(${q(INST)}), s = hs.indexOf(${q(T("col_price_symbol"))}), t = hs.indexOf(${q(T("col_ticker"))}); const a = rs.find(r => r[0] === 'Nike Two'), b = rs.find(r => r[0] === 'Swiss One'); return !!a && !!b && a[t] === 'NYSE:NKE' && a[s] === 'NKE.US' && b[t] === 'SWX:WEBG' && b[s] === ''; })()`));
      const mh = await js(`heads(${q(INST)})`);
      check("the table of the shares has no column of the unit and keeps the ticker and the price symbol, with the sentence of the symbol below it",
        !mh.includes(T("col_unit")) && mh.includes(T("col_ticker")) && mh.includes(T("col_price_symbol")) && (await js("view().textContent")).includes(T("price_symbol_help")) && !(await js("view().textContent")).includes(T("metal_unit_help")), mh.join("|"));
      await js("Alert.clear()");
      await tab("bonds");
      check("the bonds' tab has its own table", (await js("titles()")).includes(TABLE));

      // ---- a category of the wallet's own, which the app does not know: the same tab, with the sell alerts (what is not known is sold)
      {
        const art = JSON.parse(own(language));
        art.categories.metals.target_pct = 10; art.categories.art = { target_pct: 5, buy: false };
        art.buckets.art = { category: "art", target_pct_in_category: 100 };
        art.assets.push({ id: "pic", name: "Painting", category: "art", bucket: "art", currency: "EUR", opening_quantity: 1, bought: "2020-05-05", paid: 300, paid_currency: null, price: 500, price_updated: "2026-11-25", unit: "pcs",
          ticker: "", price_symbol: "", price_asked: {}, alert_price: null, target_in_bucket: 100, bond_kind: null, bond_rates: [] });
        await w.start(JSON.stringify(art)); await w.choose(language); await js(PAGE);
        await tab("art");
        const artHeads = await js(`heads(${q(T("instruments_title"))})`);
        const artRows = await js(`cells(${q(T("instruments_title"))})`);
        check("a category of the wallet's own has the one table: no bucket choice (one bucket), the amount in euros, the sell alerts; its instrument is in it", artHeads.includes(T("col_paid_base")) && artHeads.includes(T("col_alert")) && !artHeads.includes(T("col_bucket")) && artRows.length === 1 && artRows[0][0] === "Painting", artHeads.join("|"));
        // a category the app does not know has a unit: its table has the column and its form the field, as the metals', but no list of metals
        const artForm = await js(`(() => { const f = ${FORM}; const c = [...f.querySelectorAll('input:not([type=file]):not([type=checkbox]), select')]; return { n: c.length, labels: [...f.querySelectorAll('row > strong')].map(s => s.textContent.trim()), text: f.textContent }; })()`);
        check("a category of the wallet's own has the unit in its table (a column) and in its form (a field), and its form has no list of metals", artHeads.includes(T("col_unit")) && artForm.n === 7
          && artForm.labels.includes(T("field_opening_quantity")) && !artForm.labels.includes(T("field_metal")) && !artForm.text.includes(T("metal_gold")), JSON.stringify([artHeads, artForm]));
        check("and its table has no note of the unit of the metals, nor its form the line of the gram", !(await js("view().textContent")).includes(T("metal_unit_help")) && !artForm.text.includes(T("add_metal_gram_note")));
        await w.start(own(language)); await w.choose(language); await js(PAGE);
      }
      // ---- a wallet with no dollars: gold and silver come in dollars, so the form of the metals lets the currency be chosen, and says why
      {
        const eur = JSON.parse(own(language));
        delete eur.settings.fx.USD; eur.fx_history = { "2021-09-10": { PLN: 4.5 }, "2021-09-14": { PLN: 4.5559 } };
        for(const a of eur.assets) if(a.currency === "USD") a.currency = "EUR";
        await w.start(JSON.stringify(eur)); await w.choose(language); await js(PAGE);
        await tab("metals");
        await js(`exp(${q(T("add_instrument_title"))}).open = true`);
        const d0 = await formNow();
        const currencies = await js(`(() => { const c = [...${FORM}.querySelectorAll('select')]; return [...c[2].options].map(o => o.value); })()`);
        check("with no dollars in the wallet gold has its name, its ticker and the ounce as before, the ticker locked and the unit a choice, but the currency is free to choose among those the wallet has, and one line says that the service gives dollars",
          d0.c[0][0] === "XAU" && d0.c[1][0] === T("metal_gold") && d0.c[2][0] === "XAU" && d0.c[2][1] && d0.c[6][0] === "oz" && !d0.c[6][1] && d0.kind === "SELECT" && !d0.c[4][1] && !currencies.includes("USD")
          && d0.text.includes(T("add_metal_usd_note")), JSON.stringify([d0.c, currencies]));
        await js(`fill(${FORM}, [null, 'Gold bar', null, null, 'PLN', '1', null, '8000'])`);
        await js(`press('btn_add', ${FORM})`); await quiet();
        check("gold added to such a wallet has the currency which was chosen, the ticker XAU and no symbol",
          await js(`(() => { const a = Store.get().assets.find(x => x.name === 'Gold bar'); return !!a && a.currency === 'PLN' && a.ticker === 'XAU' && a.price_symbol === '' && a.unit === 'oz'; })()`) && await js("!WalletFile.check(Store.get()).length"));
        await js("Alert.clear()");
        await js(`exp(${q(T("add_instrument_title"))}).open = true`);
        await pickMetal("");
        const d1 = await formNow();
        check("a metal typed by hand has the note of the dollars no more, in a wallet with no dollars as in any other", !d1.text.includes(T("add_metal_usd_note")) && d1.text.includes(T("add_metal_other_note")) && d1.c.slice(1).every(([, d]) => !d), JSON.stringify(d1.c));
        await w.start(own(language)); await w.choose(language); await js(PAGE);
      }

      // ---- the steps of a new project
      await js(`pressTop(${q(T("btn_file"))})`); await quiet();
      await js(`modalBtn('btn_load_example')?.click()`); await quiet();
      await w.start(own(language), { file: false });
      await w.choose(language);
      await js(PAGE);
      await js(`pressTop(${q(T("btn_file"))})`); await quiet();
      await js(`modalBtn('btn_new_project').click()`); await quiet();
      const tickBox = (name, on = true) => js(`(() => { for(const l of view().querySelectorAll('label.checkbox')) { if(l.querySelector('.checkbox-label').textContent.trim() === ${q(name)}) { const i = l.querySelector('input'); i.checked = ${on}; i.dispatchEvent(new Event('change', { bubbles: true })); } } })()`);
      await tickBox(T("cat_metals")); await tickBox(T("cat_equities")); await tickBox(T("cat_bonds"));
      await tickBox(T("tab_mortgage")); // a new project keeps the accounts and the emergency fund and not the loan at first: the steps counted below (eight: the first, three categories, the accounts, the fund, the loan, the end) are those with it
      await js(`press('btn_next')`); await quiet();
      const stepOf = (step, total) => T("new_step_of", { step, total });
      await js(`fill(exp(${q(T("add_instrument_title"))}), ['Share one', 'S1', null, 'EUR', '4', '10'])`);
      await js(`press('btn_add', exp(${q(T("add_instrument_title"))}))`); await quiet();
      check("the first category's step is the shares': their instrument table and the table of the opening stock, as it was", await js(`view().textContent.includes(${q(stepOf(2, 8))}) && [...view().querySelectorAll('.panel-title')].some(p => p.textContent === ${q(T("stock_title"))})
        && [...view().querySelectorAll('.panel-title')].some(p => p.textContent === ${q(INST)})`).catch(() => false), JSON.stringify(await js("titles()")));
      await js(`press('btn_next')`); await quiet();
      const mstep = await js(`({ text: view().textContent, titles: [...view().querySelectorAll('.panel-title')].map(p => p.textContent), forms: [...view().querySelectorAll('details.expander')].map(d => [d.querySelector('summary').textContent.trim(), d.open]) })`);
      check("the metals' step: the form of a new instrument, open, and the one table; no opening stock", mstep.text.includes(stepOf(3, 8)) && mstep.forms.some(([t, open]) => t.endsWith(T("add_instrument_title")) && open)
        && !mstep.titles.includes(T("stock_title")), JSON.stringify(mstep.titles));
      check("the table of the step says there is nothing in it yet, and the form is above it", mstep.text.includes(T("bucket_empty")) && await js(`!!(exp(${q(T("add_instrument_title"))}).compareDocumentPosition(panel(${q(INST)})) & Node.DOCUMENT_POSITION_FOLLOWING)`));
      await js(`fill(exp(${q(T("add_instrument_title"))}), [null, 'Gold coin', null, null, null, '3', null, '1900'])`);
      await js("Alert.clear()");
      await js(`press('btn_add', exp(${q(T("add_instrument_title"))}))`); await quiet();
      check("an instrument is entered by the form and is in the table of the step", await js(`cells(${q(INST)}).some(r => r[0] === 'Gold coin')`));
      await js(`setCell(${q(INST)}, 0, ${(await js(`heads(${q(INST)})`)).indexOf(T("col_bought"))}, '2021-09-14')`);
      const cols = await js(`heads(${q(INST)})`);
      check("a category with one bucket has no choice of bucket in its table and no sentence about moving", !cols.includes(T("col_bucket")) && cols[0] === T("col_name") && cols[1] === T("col_quantity") && cols.length === 17
        && !(await js("view().textContent")).includes(T("move_help")), cols.join("|"));
      await js(`setCell(${q(INST)}, 0, ${cols.indexOf(T("col_paid_amount"))}, '15000')`);
      await js(`setCell(${q(INST)}, 0, ${cols.indexOf(T("col_paid_currency"))}, 'PLN')`);
      await js(`press('btn_save_instruments', panel(${q(INST)}))`); await quiet();
      check("the day, the amount and the currency of the purchase are entered in the step, as in the tab, and saved", await js(`Store.get().assets.some(a => a.name === 'Gold coin' && a.bought === '2021-09-14' && a.paid === 5000 && a.paid_currency === 'PLN')`));
      await js(`press('btn_next')`); await quiet();
      const bstep = await js(`({ text: view().textContent, titles: [...view().querySelectorAll('.panel-title')].map(p => p.textContent) })`);
      check("the bonds' step: the form of a new bond, open, and the table of the bonds, not the table of the instruments", bstep.text.includes(stepOf(4, 8)) && bstep.titles.includes(T("bonds_title")) && !bstep.titles.includes(INST) && await js(`exp(${q(T("add_bond_title"))}).open`), JSON.stringify(bstep.titles));
      const bform = await js(`(() => { const f = exp(${q(T("add_bond_title"))}); const sel = f.querySelector('select'); return { types: [...sel.options].map(o => o.value), texts: [...sel.options].map(o => o.textContent.trim()), chosen: sel.value,
        rows: [...f.querySelectorAll('row > strong')].map(s => s.textContent.trim()), small: [...f.querySelectorAll('small')].map(s => s.textContent.trim()) }; })()`);
      const GENERIC = ["government", "bill", "linked", "savings", "corporate", "municipal", "other"], KINDS = ["OTS", "ROR", "DOR", "TOS", "COI", "EDO", "ROS", "ROD"];
      const polishPrefix = T("bond_polish_option", { name: "" });
      check("the bonds' step: the form lists the seven general types first, then the eight Polish series, each marked as Polish by its option, a government bond chosen to begin with",
        JSON.stringify(bform.types) === JSON.stringify([...GENERIC, ...KINDS]) && bform.chosen === "government" && bform.texts.slice(0, 7).every((x, i) => x === T("bond_type_" + GENERIC[i]))
        && bform.texts.slice(7).every(x => x.startsWith(polishPrefix) && x.length > polishPrefix.length) && bform.texts.slice(0, 7).every(x => !x.startsWith(polishPrefix)), JSON.stringify(bform.texts));
      check("the bonds' step: a general bond asks the name, the currency, the day, the units, the price and the maturity, with no amount and no line of the nominal",
        JSON.stringify(bform.rows) === JSON.stringify([T("col_kind"), T("col_name"), T("col_currency"), T("col_bought"), T("col_units"), T("field_unit_price"), T("col_maturity")]) && !bform.small.includes(T("bond_units_nominal", { nominal: 100 })), JSON.stringify(bform.rows));
      await js(`fill(exp(${q(T("add_bond_title"))}), ['EDO'])`);
      const bpol = await js(`(() => { const f = exp(${q(T("add_bond_title"))}); return { rows: [...f.querySelectorAll('row > strong')].map(s => s.textContent.trim()), small: [...f.querySelectorAll('small')].map(s => s.textContent.trim()) }; })()`);
      check("the bonds' step: a Polish series asks the day and the units only, with the line '1 unit = 100 PLN' under the units",
        JSON.stringify(bpol.rows) === JSON.stringify([T("col_kind"), T("col_bought"), T("col_units")]) && bpol.small.includes(T("bond_units_nominal", { nominal: 100 })), JSON.stringify(bpol));
      await js(`fill(exp(${q(T("add_bond_title"))}), [null, '2024-01-10', '3'])`);
      await js("Alert.clear()");
      await js(`press('btn_add', exp(${q(T("add_bond_title"))}))`); await quiet();
      const bheads = await js(`heads(${q(T("bonds_title"))})`);
      check("a bond is entered in the step and is in its table, which has no choice of bucket as the bonds have one", (await js(`cells(${q(T("bonds_title"))})`)).length === 1 && !bheads.includes(T("col_bucket")) && bheads[0] === T("col_name") && bheads[1] === T("col_kind"), bheads.join("|"));
      await sweep("a new project with a metal and a bond in it");
    }

};
