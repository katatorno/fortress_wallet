// .checks/walks/papers.cjs
//
// The chart of single papers in the tabs of the equities and of the metals: a button for each instrument with its colour, the sum
// and its purchase cost, "all" and "none"; the numbers of those chosen, a paper sold out, days with no quotes, the change of the
// price in per cent; the choice kept while the page is open and for each category alone; the keys and a narrow screen. On a wallet
// of the walk's own with eleven shares and two metals, whose numbers are counted here from the plain figures.

"use strict";

module.exports = async function walk(h) {
  const { js, send, sleep, quiet, clear, check, state, wallet, shot, resize, mouseClick, reload, TODAY: today } = h;
  state.phase = "papers";
  const q = JSON.stringify;
  const PAGE = `
    window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.box = () => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t('market_history_title'));
    window.keys = () => [...box().querySelectorAll('.chart-toggles button[aria-pressed]')];
    window.key = (name) => keys().find(b => b.textContent.trim() === name) || null;
    window.pressed = () => Object.fromEntries(keys().map(b => [b.textContent.trim(), b.getAttribute('aria-pressed')]));
    window.named = (sel) => [...box().querySelectorAll(sel)].find(b => b.textContent.trim() === t(sel === '.chart-all' ? 'btn_show_all' : 'btn_show_none'));
    window.all = (i) => box().querySelectorAll('.chart-all')[i];
    // the sign of each button: the class of its colour and whether it is dashed; and the same of each line drawn
    window.signs = () => keys().map(b => { const l = b.querySelector('.chart-swatch line'); return [[...l.classList].find(c => c.startsWith('s-')), l.classList.contains('chart-dash')]; });
    window.lines = () => [...box().querySelectorAll('svg.chart path.chart-line')].map(el => ({ cls: [...el.classList].find(c => c.startsWith('s-')), dash: el.classList.contains('chart-dash'),
      runs: el.getAttribute('d').split('M').filter(Boolean).map(s => s.split('L').map(p => p.trim().split(' ').map(Number))) }));
    window.shownNumbers = () => [...box().querySelectorAll('.metric-value')].map(x => x.textContent.trim());
    window.notes = () => [...box().querySelectorAll('small')].map(x => x.textContent.trim());
    window.sentence = () => box().querySelector('.empty .empty-desc')?.textContent.trim() ?? null;
    window.ticks = (anchor) => [...box().querySelectorAll('svg.chart text.chart-axis')].filter(x => x.getAttribute('text-anchor') === anchor).map(x => x.textContent.trim());
    window.readOut = (fraction) => { const svg = box().querySelector('svg.chart'), vb = svg.viewBox.baseVal, at = svg.getBoundingClientRect();
      const sx = 56 + fraction * (vb.width - 56 - 12);
      svg.dispatchEvent(new PointerEvent('pointermove', { clientX: at.left + sx / vb.width * at.width, clientY: at.top + 40, bubbles: true }));
      const tip = svg.parentElement.querySelector('.chart-tip');
      return tip.hidden ? null : [...tip.querySelectorAll('inline')].map(x => x.textContent.trim()); };
    window.range = (key) => [...box().querySelectorAll('.range-pick button')].find(b => b.textContent.trim() === t(key));
    window.kind = (value) => box().querySelector('.chart-kind [data-value=' + value + ']');
    window.lang = () => Texts.lang(Store.get());
    true`;
  await js(PAGE);
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const money = (x) => js(`I18N.money(lang(), ${x})`);
  const pct = (x) => js(`(${x} > 0 ? '+' : '') + I18N.percent(lang(), ${x})`);
  const ago = (n) => new Date(Date.parse(today + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);

  // ---------------------------------------------------------------- the wallet of the walk, all in euros
  const own = JSON.parse(await wallet());
  const bucket = own.assets.find(a => a.category === "equities").bucket, metal = own.assets.find(a => a.category === "metals").bucket;
  const share = (id, name, more) => ({ id, name, ticker: "", category: "equities", bucket, currency: "EUR", opening_quantity: 0, price: 10, price_updated: today, target_in_bucket: 0, ...more });
  own.assets = [
    share("alpha", "Alpha", { opening_quantity: 10, bought: ago(900), paid: 20, price: 50 }),
    share("beta", "Beta", { price: 150 }),
    share("gamma", "Gamma", { opening_quantity: 5, bought: ago(800), paid: 10, price: 25 }),
    share("delta", "Delta", { price: 5 }),
    share("epsilon", "Epsilon", { opening_quantity: 2, bought: ago(700), paid: 30, price: 35 }),
    ...[6, 7, 8, 9, 10, 11].map(n => share(`p${n}`, `Paper ${n}`, { opening_quantity: 1, bought: ago(700), paid: 5 })),
    share("gold", "Gold", { category: "metals", bucket: metal, opening_quantity: 1, bought: ago(500), paid: 1000, price: 1500 }),
    share("silver", "Silver", { category: "metals", bucket: metal, opening_quantity: 10, bought: ago(600), paid: 20, price: 30 }),
  ];
  const day = (n, price) => [ago(n), [null, price]];
  own.prices = {
    alpha: Object.fromEntries([day(900, 20), day(500, 30), day(200, 40), day(20, 45)]),
    beta: Object.fromEntries([day(250, 110), day(100, 120)]),
    gamma: Object.fromEntries([day(800, 10), day(400, 16)]),
    delta: Object.fromEntries([day(600, 6), day(100, 12), day(10, 11)]),
    gold: Object.fromEntries([day(600, 1000), day(300, 1200)]),
  };
  own.transactions = [{ id: "b", date: ago(300), asset_id: "beta", type: "buy", quantity: 4, price: 100, fee: 0 },
    { id: "s", date: ago(95), asset_id: "gamma", type: "sell", quantity: 5, price: 18, fee: 0 }];
  Object.assign(own, { fx_history: {}, history: [] });
  await js(`(async () => { LocalFile.open = async () => ({ text: ${q(JSON.stringify(own))}, name: 'papers.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()`);
  await quiet(); await clear();
  const [MARKET, METALS, CALC] = [await T("tab_market"), await js("Texts.categoryLabel(Store.get(), 'metals')"), await T("tab_calculator")];
  const tab = async (label) => { if(!await js(`openTab(${q(label)})`)) throw new Error("no tab " + label); await quiet(); };
  const click = async (code) => { await mouseClick(code); await quiet(); };
  const press = (name) => click(`key(${q(name)})`);
  await tab(MARKET);
  const written = await wallet();
  const [SUM, COST] = [await T("legend_sum"), await T("legend_cost")];
  const HELD = ["Alpha", "Beta", "Epsilon", "Paper 6", "Paper 7", "Paper 8", "Paper 9", "Paper 10", "Paper 11"];
  const GONE = ["Gamma", "Delta"];
  // today: Alpha 10 at 50, Beta 4 at 150, Epsilon 2 at 35, six papers of 10; paid: 200, 400, 60 and six of 5
  const TOTAL = [690, 1230, 540];
  const numbers = async ([cost, worth, gain]) => [await money(cost), await money(worth), `+${await money(gain)} (+${await js(`I18N.percent(lang(), ${gain / cost * 100})`)})`];

  // ---------------------------------------------------------------- 1. everything chosen
  const first = await js("(() => ({ names: keys().map(b => b.textContent.trim()), pressed: pressed(), signs: signs(), lines: lines().map(l => [l.cls, l.dash]), numbers: shownNumbers(), notes: notes() }))()");
  check("1. a button for the sum, one for its purchase cost and one for each of the eleven shares, all pressed: those held first, then the one sold out and the one never held",
    first.names.join() === [SUM, COST, ...HELD, ...GONE].join() && Object.values(first.pressed).every(x => x === "true"), first);
  check("1. the three numbers are of all of them, counted here from the plain figures, and a line under them says that all eleven are chosen",
    first.numbers.join("|") === (await numbers(TOTAL)).join("|") && first.notes.includes(await T("paper_chosen", { count: 11, total: 11 })), [first.numbers, await numbers(TOTAL), first.notes]);
  const signOf = Object.fromEntries(first.names.map((n, i) => [n, first.signs[i]]));
  const lineOf = (n) => [signOf[n][0], signOf[n][1]];
  const has = (lines, n) => lines.some(l => q(l) === q(lineOf(n)));
  check("1. each button has the sign of its own line: its colour, and dashed where the line is dashed; every share which was ever held has a line, the one never held none",
    [SUM, COST, ...HELD, "Gamma"].every(n => has(first.lines, n)) && !has(first.lines, "Delta") && first.lines.length === 3 + HELD.length + 1, [first.signs, first.lines]);
  check("1. the ten colours of the first ten are all different, the eleventh has the first colour again, dashed, and the sum and the purchase cost are none of them",
    new Set(["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Paper 6", "Paper 7", "Paper 8", "Paper 9", "Paper 10"].map(n => signOf[n][0])).size === 10
    && signOf["Paper 11"][0] === signOf.Alpha[0] && signOf["Paper 11"][1] === true && signOf.Alpha[1] === false && signOf[SUM][0] === "s-ct" && signOf[COST][0] === "s-cn" && signOf[COST][1] === true, signOf);
  const colours = await js("keys().map(b => getComputedStyle(b.querySelector('.chart-swatch line')).stroke)");
  check("1. and the page draws them in as many colours: ten for the shares, one for the sum and one for the purchase cost", new Set(colours).size === 12 && colours.every(c => c && c !== "none"), colours);
  const widths = await js("[...box().querySelectorAll('svg.chart path.chart-line')].map(el => [el.classList.contains('s-ct'), parseFloat(getComputedStyle(el).strokeWidth)])");
  const [ofSum, ofOthers] = [true, false].map(sum => widths.filter(w => w[0] === sum).map(w => w[1]));
  check("1. the line of the sum and of its estimate is drawn thicker than every other line of the chart", ofSum.length === 2 && ofOthers.length > 2 && Math.min(...ofSum) > Math.max(...ofOthers), widths);
  const dim = await js(`keys().map(b => [b.textContent.trim(), b.classList.contains('chart-dim'), b.dataset.tooltip ?? b.title ?? '', Number(getComputedStyle(b).opacity)])`);
  const tNot = await T("paper_not_held");
  check("1. the two which are not held are faded and say so, the others are not", dim.every(([name, faded, tip, opacity]) => GONE.includes(name) ? faded && tip === tNot && opacity < 1 : !faded && opacity === 1), dim);
  await shot(`papers-all-${h.lang}.png`);

  // ---------------------------------------------------------------- 2. one left out
  await press("Alpha");
  const less = await js("(() => ({ pressed: pressed(), signs: signs(), lines: lines().map(l => [l.cls, l.dash]), numbers: shownNumbers(), notes: notes(), focused: document.activeElement === key('Alpha') }))()");
  check("2. a click on Alpha's button takes its line out, and it alone; the button keeps its place and the focus", less.pressed.Alpha === "false" && less.lines.length === first.lines.length - 1 && !has(less.lines, "Alpha") && less.focused === true, less);
  check("2. the sum, its cost and the gain are less by Alpha's: 200 paid and 500 of worth, and ten of the eleven are said to be chosen",
    less.numbers.join("|") === (await numbers([490, 730, 240])).join("|") && less.notes.includes(await T("paper_chosen", { count: 10, total: 11 })), [less.numbers, less.notes]);
  check("2. every colour is where it was: a colour is the instrument's, not its place among those drawn", q(less.signs) === q(first.signs), [less.signs, first.signs]);
  await press("Alpha");

  // ---------------------------------------------------------------- 3. the one sold out, and days with no quotes
  const lines3 = await js("lines()");
  const gamma = lines3.find(l => l.cls === signOf.Gamma[0]);
  const run = gamma.runs.at(-1), [a, b] = run.slice(-2), width = await js("box().querySelector('svg.chart').viewBox.baseVal.width");
  check("3. the line of the share sold out goes straight down to 0 on the day of the sale and ends there, well before today",
    gamma.runs.length === 1 && Math.abs(a[0] - b[0]) < 0.06 && Math.abs(b[1] - 234) < 0.06 && a[1] < 230 && b[0] < width - 12 - 40, [gamma.runs, width]);
  const at = (n) => (900 - n) / 900;
  const before = await js(`readOut(${at(400)})`), after = await js(`readOut(1)`);
  check("3. before the sale the read-out names Gamma with its 80 and the sum holds it: 510 of Alpha, Gamma, Epsilon and the six papers; today it names it no more",
    before.includes(`Gamma: ${await money(80)}`) && before.includes(`${SUM}: ${await money(510)}`) && !after.some(x => x.startsWith("Gamma")) && after.includes(`${SUM}: ${await money(1230)}`), [before, after]);
  await press("Gamma");
  const without = await js(`readOut(${at(400)})`);
  check("3. without it the sum of that day is 430: the share sold out is what made the past add up", without.includes(`${SUM}: ${await money(430)}`), without);
  await press("Gamma");
  await click("range('range_quarter')");
  const gone = await js(`(() => ({ path: lines().filter(l => l.cls === ${q(signOf.Gamma[0])}).flatMap(l => l.runs.flat()).length, dots: box().querySelectorAll('svg.chart circle.chart-dot.' + ${q(signOf.Gamma[0])} + ':not([visibility])').length }))()`);
  check("3. in three months, begun a few days after the sale, the share sold out draws nothing: no point at 0 is carried into the range", gone.path === 0 && gone.dots === 0, gone);
  await click("range('range_all')");
  const dmy = (d) => d.slice(8, 10) + "." + d.slice(5, 7) + "." + d.slice(0, 4);
  const gap = await T("gap_quotes_day", { date: dmy(ago(300)) });
  const holed = await js("(() => ({ sum: lines().filter(l => l.cls === 's-ct').map(l => [l.dash, l.runs.length]), notes: notes(), legend: [...box().querySelectorAll('.chart-legend:not(.chart-toggles) > *')].map(x => x.textContent.trim()) }))()");
  check("3. where Beta was held with no quote yet, the sum is broken, its estimate is drawn dashed and named over the chart, and a sentence says which day lacks quotes",
    q(holed.sum) === q([[false, 2], [true, 1]]) && holed.legend.join() === await T("legend_estimate") && holed.notes.includes(gap), holed);
  const span = await T("gap_quotes", { from: dmy(ago(300)), to: dmy(ago(300)) });
  check("3. one day without quotes is said once, by its date, and not as a span from that day to itself",
    holed.notes.filter(n => n.includes(dmy(ago(300)))).length === 1 && holed.notes.find(n => n.includes(dmy(ago(300)))).split(dmy(ago(300))).length === 2 && !holed.notes.includes(span), holed.notes);
  await press("Beta");
  const whole = await js("(() => ({ sum: lines().filter(l => l.cls === 's-ct').map(l => [l.dash, l.runs.length]), notes: notes(), legend: box().querySelectorAll('.chart-legend:not(.chart-toggles)').length }))()");
  check("3. without Beta the sum is whole, with no estimate and no word of quotes: what is lacking is of those chosen", q(whole.sum) === q([[false, 1]]) && whole.legend === 0 && !whole.notes.includes(gap), whole);
  await press("Beta");
  const drawn = "(() => ({ sum: lines().filter(l => l.cls === 's-ct').map(l => l.dash), others: lines().filter(l => l.cls !== 's-ct').length, legend: box().querySelectorAll('.chart-legend:not(.chart-toggles)').length }))()";
  const withSum = await js(drawn);
  await press(SUM);
  const noSum = await js(drawn);
  await press(SUM);
  const again = await js(drawn);
  check("3. with the sum left out its estimate goes with it, no dashed line of it and no name of it over the chart, and both come back with the sum",
    q(withSum.sum) === q([false, true]) && withSum.legend === 1 && noSum.sum.length === 0 && noSum.legend === 0 && noSum.others === withSum.others && q(again) === q(withSum), [withSum, noSum, again]);

  // ---------------------------------------------------------------- 4. none, one, all
  await click("all(1)");
  const none = await js("(() => ({ pressed: pressed(), sentence: sentence(), chart: !!box().querySelector('svg.chart'), numbers: shownNumbers(), notes: notes() }))()");
  check("4. 'None' leaves out every share, not the sum's buttons: no chart but a sentence which says so, dashes for the numbers, none of eleven chosen",
    Object.entries(none.pressed).every(([n, v]) => v === ([SUM, COST].includes(n) ? "true" : "false")) && !none.chart && none.sentence === await T("paper_none_chosen")
    && none.numbers.join() === "–,–,–" && none.notes.includes(await T("paper_chosen", { count: 0, total: 11 })), none);
  await press("Delta");
  const unheld = await js("(() => ({ sentence: sentence(), numbers: shownNumbers() }))()");
  check("4. of a share never held alone there is no worth to draw, and a sentence says so", unheld.sentence === await T("paper_no_history") && unheld.numbers.join() === "–,–,–", unheld);
  await press("Delta");
  await press("Beta");
  const one = await js("(() => ({ lines: lines().map(l => [l.cls, l.dash]), numbers: shownNumbers(), today: readOut(1) }))()");
  check("4. one share alone: its line in its own colour under the sum and the cost of it, which are 600 and 400",
    has(one.lines, "Beta") && has(one.lines, SUM) && has(one.lines, COST) && one.numbers.join("|") === (await numbers([400, 600, 200])).join("|") && one.today.includes(`Beta: ${await money(600)}`), one);
  await click("all(0)");
  const back = await js("(() => ({ pressed: pressed(), numbers: shownNumbers() }))()");
  check("4. 'All' chooses every share again, each button saying so", Object.values(back.pressed).every(x => x === "true") && back.numbers.join("|") === (await numbers(TOTAL)).join("|"), back);

  // ---------------------------------------------------------------- 5. the choice kept, for this category alone
  await press("Alpha");
  await press(SUM);
  await click("range('range_year')");
  const year = await js("(() => ({ pressed: pressed(), lines: lines().map(l => [l.cls, l.dash]), numbers: shownNumbers() }))()");
  check("5. another range keeps the choice: Alpha and the sum stay out, and the numbers stay those of today of the chosen", year.pressed.Alpha === "false" && year.pressed[SUM] === "false"
    && !has(year.lines, "Alpha") && !has(year.lines, SUM) && year.numbers.join("|") === (await numbers([490, 730, 240])).join("|"), year);
  await click("range('range_all')");
  await tab(METALS);
  const metals = await js("(() => ({ pressed: pressed(), lines: lines().map(l => l.cls), numbers: shownNumbers() }))()");
  check("5. the metals' chart has its own choice: the sum hidden in the equities' is drawn here, with both metals", Object.values(metals.pressed).every(x => x === "true") && metals.lines.includes("s-ct") && metals.lines.length === 4
    && Object.keys(metals.pressed).join() === [SUM, COST, "Gold", "Silver"].join() && metals.numbers[1] === await money(1800), metals);
  await tab(MARKET);
  const kept = await js("pressed()");
  check("5. and the equities' has its choice still after another tab", kept.Alpha === "false" && kept[SUM] === "false" && kept.Beta === "true", kept);
  check("5. nothing of any choice is in the wallet: it would be written as it was opened", await wallet() === written);
  await press(SUM);
  await press("Alpha");

  // ---------------------------------------------------------------- 6. the change of the price
  await press("Paper 6");
  await click("kind('change')");
  const change = await js("(() => ({ names: keys().map(b => b.textContent.trim()), pressed: pressed(), lines: lines().map(l => [l.cls, l.dash]), notes: notes(), ticks: ticks('end'), today: readOut(1), numbers: shownNumbers() }))()");
  check("6. the change of the price has a button for each share and none for a sum or a cost, and the choice made in the other chart", change.names.join() === [...HELD, ...GONE].join()
    && change.pressed["Paper 6"] === "false" && change.pressed.Alpha === "true", change);
  check("6. a line for each chosen share which has a stored price: Alpha, Beta, Gamma and Delta", change.lines.length === 4 && ["Alpha", "Beta", "Gamma", "Delta"].every(n => has(change.lines, n)), change.lines);
  check("6. the values are per cents of the first stored price, on the axis and in the read-out: Alpha from 20 to 50, Beta from 110 to 150, Delta from 6 to 5, and the axis goes below 0 for it",
    change.ticks.length >= 2 && change.ticks.every(x => x.endsWith("%")) && change.ticks.some(x => x.startsWith("-")) && change.today.includes(`Alpha: ${await pct(150)}`) && change.today.includes(`Beta: ${await pct(36.36)}`)
    && change.today.includes(`Delta: ${await pct(-16.67)}`), [change.ticks, change.today]);
  const lacking = ["Epsilon", "Paper 7", "Paper 8", "Paper 9", "Paper 10", "Paper 11"].join(", ");
  check("6. under it the chosen shares with no stored price are named, the one left out not, and a sentence says how a split shows", change.notes.includes(await T("paper_no_price", { names: lacking }))
    && change.notes.includes(await T("paper_split_note")) && !change.notes.includes(await T("market_history_help")), change.notes);
  await shot(`papers-change-${h.lang}.png`);
  await click("range('range_year')");
  const fallen = await js("(() => ({ lines: lines().map(l => [l.cls, l.dash]), ticks: ticks('end'), today: readOut(1) }))()");
  check("6. in the range of a year the change is counted from the first price of the year: Delta from 12 to 5, Alpha from 40 to 50, and Gamma has no line",
    fallen.today.includes(`Delta: ${await pct(-58.33)}`) && fallen.today.includes(`Alpha: ${await pct(25)}`) && !has(fallen.lines, "Gamma") && fallen.ticks.some(x => x.startsWith("-")), fallen);
  await click("range('range_month')");
  const month = await js("ticks('middle')");
  check("6. in a month the days named under the chart are those of every line, not of the first alone: the day of Delta's price among them",
    month.includes(dmy(ago(10)).slice(0, 5)) && month.includes(dmy(ago(20)).slice(0, 5)), [month, dmy(ago(10))]);
  await click("range('range_all')");
  await click("all(1)");
  const empty = await js("sentence()");
  await click("key('Epsilon')");
  const unpriced = await js("(() => ({ sentence: sentence(), chart: !!box().querySelector('svg.chart') }))()");
  check("6. with none chosen the chart says so, and of a share with no stored price it says that", empty === await T("paper_none_chosen") && !unpriced.chart && unpriced.sentence === await T("paper_no_price", { names: "Epsilon" }), [empty, unpriced]);
  await click("all(0)");
  await tab(METALS);
  const metalKind = await js("(() => ({ worth: kind('worth').classList.contains('active') || kind('worth').hasAttribute('active'), split: notes().includes(t('paper_split_note')) }))()");
  await click("kind('change')");
  const metalSplit = await js("notes().includes(t('paper_split_note'))");
  await click("kind('worth')");
  await tab(MARKET);
  const kindKept = await js("(() => ({ buttons: keys().length, split: notes().includes(t('paper_split_note')) }))()");
  check("6. the kind of the chart is each category's own and stays over the tabs, and the sentence of a split is of shares only", metalKind.worth && !metalKind.split && !metalSplit && kindKept.buttons === 11 && kindKept.split, [metalKind, metalSplit, kindKept]);
  await click("kind('worth')");

  // ---------------------------------------------------------------- 7. with the keys
  const hit = async (name) => {
    const event = { key: name === "Space" ? " " : name, code: name, windowsVirtualKeyCode: name === "Space" ? 32 : name === "Enter" ? 13 : 9 };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...event, ...(name === "Tab" ? {} : { text: name === "Space" ? " " : "\r" }) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
    await sleep(60);
    await quiet(150);
  };
  await js("key('Alpha').focus(); true");
  await hit("Space");
  const spaced = await js("pressed()");
  await hit("Tab");
  await hit("Enter");
  const entered = await js("pressed()");
  await js("all(1).focus(); true");
  await hit("Enter");
  const keyedNone = await js("pressed()");
  await js("all(0).focus(); true");
  await hit("Space");
  const keyedAll = await js("pressed()");
  check("7. with the keys alone: Space leaves Alpha out, Tab goes to Beta's button and Enter leaves it out too, and 'None' and 'All' are pressed as the others are",
    spaced.Alpha === "false" && entered.Beta === "false" && keyedNone.Alpha === "false" && keyedNone.Gamma === "false" && Object.values(keyedAll).every(x => x === "true"), [spaced, entered, keyedNone, keyedAll]);

  // ---------------------------------------------------------------- 8. a narrow screen, both themes
  await press("Paper 7");
  for(const theme of ["light", "dark"]) for(const wide of [1300, 390]) {
    await js(`Theme.set(${q(theme)}); true`); await resize(wide, wide < 700 ? 900 : 1050); await tab(CALC); await tab(MARKET);
    const fit = await js(`(() => { const p = box(), at = p.getBoundingClientRect(), bs = [...p.querySelectorAll('.chart-toggles button, .range-pick button, .chart-kind button')].map(b => b.getBoundingClientRect());
      const c = document.querySelector('.content');
      return { buttons: bs.length, rows: new Set([...p.querySelectorAll('.chart-toggles button')].map(b => Math.round(b.getBoundingClientRect().top))).size, out: bs.filter(r => r.left < at.left - 0.5 || r.right > at.right + 0.5).length, wide: c.scrollWidth - c.clientWidth }; })()`);
    check(`8. at ${wide} px in the ${theme} theme every button of the chart stands inside its panel and nothing is wider than the page`, fit.out === 0 && fit.wide <= 0 && fit.rows > (wide < 700 ? 3 : 0), fit);
    await js("box().scrollIntoView(); true"); await quiet(200);
    await shot(`papers-${h.lang}-${theme}-${wide}.png`);
  }
  await js("Theme.set('system'); true"); await resize(1300);

  // ---------------------------------------------------------------- 9. a reload forgets
  await reload();
  await js(PAGE);
  await js(`(async () => { LocalFile.open = async () => ({ text: ${q(JSON.stringify(own))}, name: 'papers.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()`);
  await quiet(); await clear();
  await tab(MARKET);
  const fresh = await js("(() => ({ pressed: pressed(), buttons: keys().length }))()");
  check("9. after a reload of the page everything is chosen again and the chart is the one of the worth", Object.values(fresh.pressed).every(x => x === "true") && fresh.buttons === 13, fresh);
};
