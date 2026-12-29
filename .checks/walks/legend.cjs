// .checks/walks/legend.cjs
//
// The legend of the history of the net worth on the dashboard, which is buttons: a line hidden and shown again with the
// mouse and with the keys, gone from the chart, from the read-out under the pointer and from the scale of the axis; every line
// hidden; the choice kept over another range and another tab, not kept over a reload and not written into the wallet; the
// other charts as they were; the buttons on a narrow screen. A made-up history is put in place of the example's one day.

"use strict";

module.exports = async function walk(h) {
  const { js, send, sleep, quiet, check, state, wallet, shot, resize, mouseClick, reload } = h;
  state.phase = "legend";
  const q = JSON.stringify;
  const PAGE = `
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.panelOf = (title) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === title) || null;
    window.hist = () => panelOf(t('chart_history'));
    window.toggle = (name) => [...hist().querySelectorAll('.chart-toggles button')].find(b => b.textContent.trim() === name) || null;
    window.pressed = () => Object.fromEntries([...hist().querySelectorAll('.chart-toggles button')].map(b => [b.textContent.trim(), b.getAttribute('aria-pressed')]));
    // what the chart draws: the classes of its lines, the texts of the ticks of its value axis, the sentence in place of a chart
    window.drawn = () => { const p = hist(); const svg = p.querySelector('svg.chart');
      return { chart: !!svg, lines: svg ? [...svg.querySelectorAll('path.chart-line')].map(x => [...x.classList].find(c => c.startsWith('s-'))) : [],
        ticks: svg ? [...svg.querySelectorAll('text.chart-axis')].filter(x => x.getAttribute('text-anchor') === 'end').map(x => x.textContent) : [],
        dates: svg ? [...svg.querySelectorAll('text.chart-axis')].filter(x => x.getAttribute('text-anchor') === 'middle').map(x => x.textContent) : [],
        empty: p.querySelector('.empty .empty-desc')?.textContent.trim() ?? null }; };
    window.hoverAt = (fraction) => { const svg = hist().querySelector('svg.chart'), vb = svg.viewBox.baseVal, box = svg.getBoundingClientRect();
      const sx = 56 + fraction * (vb.width - 56 - 12);
      svg.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + sx / vb.width * box.width, clientY: box.top + 40, bubbles: true }));
      const tip = svg.parentElement.querySelector('.chart-tip');
      return tip.hidden ? null : [...tip.querySelectorAll('inline')].map(x => x.textContent.split(':')[0].trim()); };
    // a history of 30 months, a day a month: the net worth far above the rest, so that hiding it lowers the axis
    window.fillHistory = () => { const d = Store.get(), days = [];
      for(let i = 30; i >= 1; i--) { const day = Dates.addMonths(Dates.today(), -i);
        days.push({ date: day, investments: 3000 + i * 10, cash: 1000 + (i % 3) * 50, house_equity: 500, mortgage: 0, net_worth: 90000 + i * 700, cat_equities: 2000 + i * 5, cat_metals: 800, cat_bonds: 200 }); }
      d.history = days; return days.length; };
    true`;
  await js(PAGE);
  const T = (key) => js(`t(${q(key)})`);
  const [DASH, CALC, BONDS] = [await T("tab_dashboard"), await T("tab_calculator"), await T("cat_bonds")];
  const tab = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const redraw = async () => { await tab(CALC); await tab(DASH); };
  const names = { worth: await T("net_worth"), investments: await T("investments"), put: await T("legend_contributed"), cash: await T("cash") };

  await js("fillHistory()");
  await redraw();
  const written = await wallet();

  // ---------------------------------------------------------------- 1. the legend as buttons
  const start = await js(`(() => ({ pressed: pressed(), drawn: drawn(), plain: hist().querySelectorAll('.chart-legend > inline').length }))()`);
  const count = Object.keys(start.pressed).length;
  check("1. the legend of the history is buttons, one a line, each pressed and named as the line was, every line drawn, and there is no other legend in the panel",
    count >= 5 && start.plain === 0 && Object.values(start.pressed).every(x => x === "true") && start.drawn.lines.length === count && [names.worth, names.investments, names.cash].every(n => n in start.pressed), start);
  const signs = await js(`(() => ({ buttons: [...hist().querySelectorAll('.chart-toggles button .chart-swatch line')].map(l => [...l.classList].find(c => c.startsWith('s-')) + (l.classList.contains('chart-dash') ? ' dashed' : '')),
    lines: [...hist().querySelectorAll('svg.chart path.chart-line')].map(l => [...l.classList].find(c => c.startsWith('s-')) + (l.classList.contains('chart-dash') ? ' dashed' : '')) }))()`);
  check("1. each button has the sign of its own line, in the order of the lines: its colour, and dashed for the dashed line of what was put in",
    q(signs.buttons) === q(signs.lines) && new Set(signs.lines).size === count && signs.lines.filter(x => x.endsWith(" dashed")).length === 1, signs);
  await shot(`legend-all-${h.lang}.png`);

  // ---------------------------------------------------------------- 2. a line hidden with the mouse, and shown again
  await mouseClick(`toggle(${q(names.worth)})`);
  const without = await js(`(() => ({ pressed: pressed(), drawn: drawn(), tip: hoverAt(1), focused: document.activeElement === toggle(${q(names.worth)}),
    struck: getComputedStyle(toggle(${q(names.worth)})).textDecorationLine, other: getComputedStyle(toggle(${q(names.cash)})).textDecorationLine }))()`);
  check("2. a click on the net worth's button hides its line: the button is not pressed and struck through, and the line is no part of the chart",
    without.pressed[names.worth] === "false" && without.struck === "line-through" && without.other !== "line-through" && without.drawn.lines.length === count - 1 && !without.drawn.lines.includes("s-c1"), without);
  check("2. a hidden line is no part of the read-out under the pointer, which names the others still", !!without.tip && !without.tip.includes(names.worth) && without.tip.includes(names.investments), without.tip);
  check("2. a hidden line is no part of the scale: without the net worth the axis ends far lower", without.drawn.ticks.at(-1) !== start.drawn.ticks.at(-1), [without.drawn.ticks, start.drawn.ticks]);
  check("2. the button keeps the focus, the chart alone being drawn anew", without.focused === true, without);
  await shot(`legend-hidden-${h.lang}.png`);
  await mouseClick(`toggle(${q(names.worth)})`);
  const again = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("2. a second click shows it again, with the axis as it was", again.pressed[names.worth] === "true" && again.drawn.lines.length === count && q(again.drawn.ticks) === q(start.drawn.ticks), again);

  // ---------------------------------------------------------------- 3. with the keys alone
  const key = async (name) => {
    const event = { key: name === "Space" ? " " : name, code: name, windowsVirtualKeyCode: name === "Space" ? 32 : name === "Enter" ? 13 : 9 };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...event, ...(name === "Tab" ? {} : { text: name === "Space" ? " " : "\r" }) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
    await sleep(60);
    await quiet(150);
  };
  await js(`toggle(${q(names.worth)}).focus(); true`);
  await key("Tab");
  const reached = await js(`document.activeElement === toggle(${q(names.investments)})`);
  await key("Space");
  const spaced = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  await key("Enter");
  const entered = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("3. Tab goes from one button to the next, Space hides the line of the one in focus and Enter shows it again",
    reached === true && spaced.pressed[names.investments] === "false" && spaced.drawn.lines.length === count - 1 && entered.pressed[names.investments] === "true" && entered.drawn.lines.length === count, { reached, spaced, entered });

  // ---------------------------------------------------------------- 4. the choice kept: another range, another tab
  await mouseClick(`toggle(${q(names.investments)})`);
  const range = async (name) => mouseClick(`[...hist().querySelectorAll('.range-pick button')].find(b => b.textContent.trim() === ${q(await T(name))})`);
  await range("range_year");
  const year = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("4. another range keeps the line hidden, and draws the others over its own days", year.pressed[names.investments] === "false" && year.drawn.lines.length === count - 1 && q(year.drawn.dates) !== q(start.drawn.dates), year);
  await range("range_all");
  await redraw();
  const back = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("4. after another tab and back the line is hidden still", back.pressed[names.investments] === "false" && back.drawn.lines.length === count - 1 && !back.drawn.lines.includes("s-c2"), back);
  await mouseClick(`toggle(${q(names.investments)})`);

  // ---------------------------------------------------------------- 5. every line hidden
  for(const name of Object.keys(start.pressed)) await mouseClick(`toggle(${q(name)})`);
  const none = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("5. with every line hidden there is no chart but one sentence which says so, and the buttons stay",
    Object.values(none.pressed).every(x => x === "false") && Object.keys(none.pressed).length === count && !none.drawn.chart && none.drawn.empty === await T("chart_all_hidden"), none);
  await redraw();
  const stillNone = await js("(() => drawn())()");
  check("5. drawn anew the panel says the same: nothing is shown that was hidden", !stillNone.chart && stillNone.empty === await T("chart_all_hidden"), stillNone);
  await mouseClick(`toggle(${q(names.cash)})`);
  const one = await js("(() => drawn())()");
  check("5. one button brings its line back alone", one.chart && one.lines.length === 1 && one.lines[0] === "s-c3", one);
  check("5. and nothing of the choice is in the wallet: it would be written as before", await wallet() === written);
  // another language names every button anew: the choice is of the lines, not of their names
  const speak = async (code) => {
    await js(`(() => { const s = [...document.querySelectorAll('select')].find(x => ['en', 'pl', 'pt'].every(c => [...x.options].some(o => o.value === c)));
      s.value = ${q(code)}; s.dispatchEvent(new Event('change')); return true; })()`);
    await sleep(900);
    await js("Alert.clear()");
    await quiet();
  };
  await speak(h.lang === "pl" ? "pt" : "pl");
  const spoken = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("5. another language names the buttons anew and keeps the same line the only one drawn", !(names.cash in spoken.pressed) && Object.values(spoken.pressed).filter(x => x === "true").length === 1 && spoken.drawn.lines.length === 1 && spoken.drawn.lines[0] === "s-c3", spoken);
  await speak(h.lang);

  // ---------------------------------------------------------------- 6. the other charts
  await tab(BONDS);
  const other = await js(`(() => ({ charts: document.querySelectorAll('.view svg.chart').length, buttons: document.querySelectorAll('.view .chart-toggles').length, plain: document.querySelectorAll('.view .chart-legend > inline').length }))()`);
  check("6. the history of the bonds has its legend as it had it, with no button", other.charts > 0 && other.buttons === 0 && other.plain > 0, other);
  await tab(DASH);

  // ---------------------------------------------------------------- 7. a narrow screen, both themes
  // every line back but the net worth's, so that the pictures show a button of both states
  for(const name of Object.keys(start.pressed)) if(name !== names.worth && name !== names.cash) await mouseClick(`toggle(${q(name)})`);
  for(const theme of ["light", "dark"]) for(const width of [1300, 390]) {
    await js(`Theme.set(${q(theme)}); true`); await resize(width, width < 700 ? 900 : 1050); await redraw();
    const fit = await js(`(() => { const p = hist(), box = p.getBoundingClientRect(), bs = [...p.querySelectorAll('.chart-toggles button')].map(b => b.getBoundingClientRect());
      const c = document.querySelector('.content');
      return { buttons: bs.length, rows: new Set(bs.map(r => Math.round(r.top))).size, out: bs.filter(r => r.left < box.left - 0.5 || r.right > box.right + 0.5).length, wide: c.scrollWidth - c.clientWidth, height: Math.round(Math.min(...bs.map(r => r.height))) }; })()`);
    check(`7. at ${width} px in the ${theme} theme every button of the legend stands inside its panel and nothing is wider than the page${width < 700 ? ", the buttons wrapping onto more rows" : ""}`,
      fit.buttons === count && fit.out === 0 && fit.wide <= 0 && (width >= 700 || fit.rows > 1), fit);
    await js(`hist().scrollIntoView(); true`); await quiet(200);
    await shot(`legend-${h.lang}-${theme}-${width}.png`);
  }
  await js("Theme.set('system'); true"); await resize(1300);

  // ---------------------------------------------------------------- 8. a reload forgets the choice
  await reload();
  await js(PAGE);
  await js("fillHistory()");
  await redraw();
  const fresh = await js("(() => ({ pressed: pressed(), drawn: drawn() }))()");
  check("8. after a reload of the page every line is shown again", Object.values(fresh.pressed).every(x => x === "true") && fresh.drawn.lines.length === count, fresh);
};
