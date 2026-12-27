// .checks/walks/loan.cjs
//
// The fixed period of the loan and the rate after it, in the tab "Mortgage & home": the three fields and the line under them, their refusals and their save, the figures
// the loan shows once it has a period, the change of the rate in the chart of the balance, the fee of the prepayment's form which follows the day until one is typed
// (and the note which says which period the day is in), the simulator's fee, and the narrow screen.

"use strict";

module.exports = async function walk(h) {
  const { js, quiet, check, see, state, net, errors, bare, clear, wallet, resize } = h;
  // A loan of the walk's own, so that every figure is counted here from plain numbers, apart from the logic: 12000 over 24 months at no interest for the first 12
  // (500 a month, 6000 left), then 6% over the 12 months left; the fee of a prepayment 1% in the fixed period and 2% after it.
  state.phase = "loan";
  const q = JSON.stringify;
  await js(`window.openTab = (label) => { const b = [...document.querySelectorAll('.sidebar button')].find(b => b.getAttribute('aria-label') === label); if(!b) return false; b.click(); return true; };
    window.headOf = (d) => [...d.querySelectorAll('summary span')].filter(s => !s.classList.contains('icon')).map(s => s.textContent.trim()).join('');
    window.fold = (key) => [...document.querySelectorAll('.view details')].find(d => headOf(d) === t(key)) || null;
    window.panelOf = (key) => [...document.querySelectorAll('.view .panel')].find(p => p.querySelector('.panel-title')?.textContent.trim() === t(key)) || null;
    window.rowIn = (within, label) => [...within.querySelectorAll('row')].find(r => r.querySelector(':scope > strong')?.textContent.trim() === label) || null;
    window.ctrl = (within, key) => { const r = rowIn(within, t(key)); return r ? r.querySelector('input, select') : null; };
    window.setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return el.value; };
    window.put = (within, key, v) => { const c = ctrl(within, key); return c ? setVal(c, v) : 'no field ' + key; };
    window.press = (label, root) => { const b = button(label, root); if(!b) return 'no button'; if(b.disabled) return 'off'; b.click(); return 'pressed'; };
    window.shownToasts = () => [...document.querySelectorAll('.alert')].filter(shown).map(a => a.getAttribute('color') + ' | ' + a.querySelector('.alert-msg').textContent);
    window.lang = () => Texts.lang(Store.get());
    window.num = (v, d) => I18N.number(lang(), v, d);
    window.day = (iso) => Dates.dayMonthYear(iso);
    window.metrics = () => [...document.querySelectorAll('.view .metrics .metric')].map(m => ({ label: m.querySelector('small').childNodes[0].textContent.trim(), value: m.querySelector('.metric-value').textContent.trim(),
      help: [...m.querySelectorAll('*')].map(e => e.dataset.tooltip || e.title).find(Boolean) || '' }));
    window.notes = (root) => [...root.querySelectorAll('small')].map(s => s.textContent.trim()).filter(Boolean);
    true`);
  const tab = async (code) => { const label = await js(code); const ok = await js(`openTab(${q(label)})`); await quiet(); if(!ok) throw new Error("no tab " + label); };
  const T = (key, vars) => js(`t(${q(key)}${vars ? ", " + q(vars) : ""})`);
  const toasts = async () => { await quiet(300); const list = await js("shownToasts()"); await clear(); return list; };
  const annuity = (p, rate, n) => { const i = rate / 1200; return i === 0 ? p / n : p * i / (1 - Math.pow(1 + i, -n)); };
  const money = (v, d = 0) => js(`I18N.money(lang(), ${v}, ${d})`);
  const PARAMS = "fold('mortgage_params_title')";

  // ---------------------------------------------------------------- the wallet of the walk
  const own = JSON.parse(await wallet());
  Object.assign(own.mortgage, { amount: 12000, rate_pct: 0, term_months: 24, first_payment_date: "2027-03-01", bank_payment: null, prepayment_fee_pct: 1,
    default_mode: "reduce_term", events: [], fixed_months: null, variable_rate_pct: null, variable_fee_pct: null });
  Object.assign(own.house, { deed_date: null });
  const open = async (w) => {
    const ok = await js("(async () => { LocalFile.open = async () => ({ text: " + q(JSON.stringify(w)) + ", name: 'own.json' }); const ok = await Store.openLocal(); mountApp(); return ok; })()");
    await quiet(); await clear();
    return ok;
  };
  check("the wallet of the walk opens", await open(own) === true);
  await tab("t('tab_mortgage')");

  // ---------------------------------------------------------------- 1. a loan with no fixed period: nothing of it is shown
  const [tFixed, tVarRate, tVarFee] = [await T("field_fixed_months"), await T("field_variable_rate"), await T("field_variable_fee")];
  const labels1 = await js(`[...${PARAMS}.querySelectorAll('row > strong')].map(x => x.textContent.trim())`);
  const first1 = await js(`({ values: ['field_fixed_months', 'field_variable_rate', 'field_variable_fee'].map(k => ctrl(${PARAMS}, k).value), metrics: metrics().map(m => m.label),
    fee: ctrl(panelOf('prepayment_title'), 'field_fee_pct').value, prepayNotes: notes(panelOf('prepayment_title')), simFee: ctrl(panelOf('sim_title'), 'field_fee_pct').value, simNotes: notes(panelOf('sim_title')),
    chartNotes: notes(panelOf('chart_balance')) })`);
  see("1. the loan with no fixed period", [labels1, first1]);
  check("1. the form of the parameters has the three fields, in this order after the prepayment fee: the fixed period, the rate after it, the fee after it, each with its label in the language of the page",
    [tFixed, tVarRate, tVarFee].every(l => labels1.includes(l)) && labels1.indexOf(tFixed) < labels1.indexOf(tVarRate) && labels1.indexOf(tVarRate) < labels1.indexOf(tVarFee)
    && labels1.indexOf(await T("field_prepayment_fee")) < labels1.indexOf(tFixed), labels1);
  check("1. all three are empty, the numbers of the loan are the ones it had (no rate now, no payments of the period, no payment after it), the prepayment's fee is the loan's 1 and nothing says which period it is in, the simulator's is 1 too with no sentence of periods, and the chart of the balance has no note of a change of rate",
    first1.values.every(v => v === "") && !first1.metrics.includes(await T("loan_rate_now")) && !first1.metrics.includes(await T("loan_fixed_remaining")) && !first1.metrics.includes(await T("loan_payment_after"))
    && first1.fee === "1" && first1.prepayNotes.length === 0 && first1.simFee === "1" && first1.simNotes.length === 0 && first1.chartNotes.length === 0, first1);

  // ---------------------------------------------------------------- 2. typing the period: the line under the fields, its refusals, its save
  const lineOf = () => js(`notes(${PARAMS})`);
  const line = async (fy, fm, vy, vm, date) => T(date ? "loan_periods" : "loan_periods_all_fixed", { fy, fm, vy, vm, date: date ? await js(`day(${q(date)})`) : "" });
  await js(`put(${PARAMS}, 'field_fixed_months', '12')`);
  check("2. a period of 12 payments, with the loan of 24 under it, says 1 year 0 months fixed and 1 year 0 months variable, from the day of the 13th payment (2028-03-01)",
    (await lineOf()).includes(await line(1, 0, 1, 0, "2028-03-01")), await lineOf());
  await js(`put(${PARAMS}, 'field_term', '420')`); await js(`put(${PARAMS}, 'field_fixed_months', '300')`);
  check("2. with a term of 420 and 300 fixed it says 25 years 0 months fixed and 10 years 0 months variable, from 2052-03-01: the line follows the fields as they are typed, before the save",
    (await lineOf()).includes(await line(25, 0, 10, 0, "2052-03-01")), await lineOf());
  await js(`put(${PARAMS}, 'field_fixed_months', '425')`);
  const lead = (await T("loan_periods", { fy: 0, fm: 0, vy: 0, vm: 0, date: "" })).split(" ")[0];
  check("2. a period longer than the term has no line (the save refuses it)", !(await lineOf()).some(x => x.startsWith(lead)), await lineOf());
  await js(`put(${PARAMS}, 'field_term', '24')`); await js(`put(${PARAMS}, 'field_fixed_months', '12')`);
  // the term typed after the period, the period left alone: the line follows the term too
  await js(`put(${PARAMS}, 'field_term', '36')`);
  check("2. with the period of 12 left alone, a term changed to 36 says 1 year 0 months fixed and 2 years 0 months variable, from 2028-03-01",
    (await lineOf()).includes(await line(1, 0, 2, 0, "2028-03-01")), await lineOf());
  await js(`put(${PARAMS}, 'field_term', '10')`);
  check("2. a term changed to 10, less than the period, leaves no line", !(await lineOf()).some(x => x.startsWith(lead)), await lineOf());
  await js(`put(${PARAMS}, 'field_term', '24')`);
  check("2. and the term back at 24 brings the line back, with the period of 12 untouched", (await lineOf()).includes(await line(1, 0, 1, 0, "2028-03-01")), await lineOf());
  const before2 = await wallet();
  const refusal = async (what, set, key, vars) => {
    for(const [k, v] of set) await js(`put(${PARAMS}, ${q(k)}, ${q(v)})`);
    await js(`press(t('btn_save_params'), ${PARAMS})`);
    const said = await toasts();
    const want = (await T(key, vars));
    check(`2. ${what}: refused with its own message, and the wallet is as it was`, said.length === 1 && said[0].endsWith(want) && !said[0].startsWith("ok") && await wallet() === before2, [said, want]);
  };
  await refusal("a period of 12.5 payments", [["field_fixed_months", "12.5"]], "err_value_whole", { field: tFixed });
  await refusal("a period of 25 payments for a loan of 24", [["field_fixed_months", "25"]], "err_fixed_over_term", { fixed: await js("num(25, 0)"), term: await js("num(24, 0)") });
  await js(`put(${PARAMS}, 'field_fixed_months', '')`);
  await refusal("a rate after the period where there is no period", [["field_variable_rate", "6"]], "err_variable_needs_fixed");
  await js(`put(${PARAMS}, 'field_fixed_months', '12')`);
  await refusal("a rate after the period of 101", [["field_variable_rate", "101"]], "err_value_range", { field: tVarRate, min: await js("num(0)"), max: await js("num(100)") });
  await refusal("a fee after the period of -1", [["field_variable_rate", "6"], ["field_variable_fee", "-1"]], "err_value_range", { field: tVarFee, min: await js("num(0)"), max: await js("num(100)") });
  await js(`put(${PARAMS}, 'field_variable_fee', '2')`);
  await js(`press(t('btn_save_params'), ${PARAMS})`);
  const said2 = await toasts();
  const saved = JSON.parse(await wallet()).mortgage;
  check("2. the three typed (12, 6 and 2) are saved, said in green: they are in the wallet as numbers",
    said2.length === 1 && said2[0] === "ok | " + await T("flash_params_saved") && saved.fixed_months === 12 && saved.variable_rate_pct === 6 && saved.variable_fee_pct === 2, [said2, saved]);
  check("2. the fields keep what was saved, and the line under them is the one of the period", await js(`['field_fixed_months', 'field_variable_rate', 'field_variable_fee'].map(k => ctrl(${PARAMS}, k).value).join()`) === "12,6,2"
    && (await lineOf()).includes(await line(1, 0, 1, 0, "2028-03-01")), await lineOf());

  // ---------------------------------------------------------------- 3. the figures of the loan with a period
  const payAfter = annuity(6000, 6, 12);
  const m3 = await js("metrics()");
  const by3 = (key) => T(key).then(l => m3.find(m => m.label === l));
  const [rate3, left3, after3] = [await by3("loan_rate_now"), await by3("loan_fixed_remaining"), await by3("loan_payment_after")];
  see("3. the figures", m3);
  check("3. the loan shows the rate now (0%, the rate of the next payment), the 12 payments left of its fixed period with the day of the last, 2028-02-01, and the payment after it: 6000 at 6% over 12 months, counted here",
    !!rate3 && rate3.value === await js("I18N.percent(lang(), 0, 2)") && !!left3 && left3.value === "12" && left3.help.includes(await js("day('2028-02-01')"))
    && !!after3 && after3.value === await money(payAfter, 2) && after3.help.includes(await js("num(6, 2)")), [rate3, left3, after3, payAfter]);

  // a period with no rate after it, and one with the same rate: no payment after the period to show, the other two figures stay
  const save3 = async (fixed, rate, fee) => {
    await js(`put(${PARAMS}, 'field_fixed_months', ${q(fixed)})`); await js(`put(${PARAMS}, 'field_variable_rate', ${q(rate)})`); await js(`put(${PARAMS}, 'field_variable_fee', ${q(fee)})`);
    await js(`press(t('btn_save_params'), ${PARAMS})`);
    await toasts();
    return js("metrics().map(m => m.label)");
  };
  const [tRateNow, tLeft, tAfter] = [await T("loan_rate_now"), await T("loan_fixed_remaining"), await T("loan_payment_after")];
  for(const [what, rate] of [["no rate after it", ""], ["the same rate as the first, 0", "0"]]) {
    const labels3 = await save3("12", rate, "2");
    check(`3. a period of 12 with ${what}: the rate now and the payments left of the period are shown, the payment after the period is not (there is none to show)`,
      labels3.includes(tRateNow) && labels3.includes(tLeft) && !labels3.includes(tAfter), labels3);
  }
  await save3("12", "6", "2");

  // ---------------------------------------------------------------- 4. the change of the rate in the chart of the balance
  const chart4 = await js(`(() => { const p = panelOf('chart_balance'), svg = p.querySelector('svg.chart'), vb = svg.viewBox.baseVal;
    return { marks: [...svg.querySelectorAll('line.chart-marker')].map(l => Number(l.getAttribute('x1'))), width: vb.width, notes: notes(p) }; })()`);
  const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const X = (d) => 56 + (ms(d) - ms("2027-03-01")) / (ms("2029-02-01") - ms("2027-03-01")) * (chart4.width - 56 - 12);
  const note4 = await T("loan_rate_change_note", { date: await js("day('2028-03-01')"), from: await js("num(0, 2)"), to: await js("num(6, 2)") });
  see("4. the chart of the balance", chart4);
  check("4. a dotted line stands on the day of the first payment at the new rate, 2028-03-01, where the chart has it (the line of today is before the loan and is not drawn), and under the chart a note says the day, from 0 to 6",
    chart4.marks.length === 1 && Math.abs(chart4.marks[0] - X("2028-03-01")) < 1.5 && chart4.notes.includes(note4), [chart4, X("2028-03-01"), note4]);

  // ---------------------------------------------------------------- 5. the fee of a prepayment follows the day until one is typed
  const PRE = "panelOf('prepayment_title')";
  const pct = async (v) => js(`num(${v}, 2)`);
  const form = () => js(`({ fee: ctrl(${PRE}, 'field_fee_pct').value, notes: notes(${PRE}) })`);
  const first5 = await form();
  check("5. with today before the first payment the day is in the fixed period: the field has 1, the note says that fee falls in the fixed period",
    first5.fee === "1" && first5.notes.includes(await T("loan_fee_in_fixed", { pct: await pct(1) })), first5);
  await js(`put(${PRE}, 'field_date', '2028-06-15')`);
  const later5 = await form();
  check("5. a day after the 12 payments of the period (2028-06-15) puts the fee of the period after it, 2, in the field, and the note says so",
    later5.fee === "2" && later5.notes.includes(await T("loan_fee_after_fixed", { pct: await pct(2) })), later5);
  await js(`put(${PRE}, 'field_fee_pct', '3')`);
  await js(`put(${PRE}, 'field_date', '2027-06-15')`);
  const typed5 = await form();
  check("5. a fee typed stays where it is when the day changes (3 on a day of the fixed period), and the note still says which period the new day is in, with the fee of that day (1)",
    typed5.fee === "3" && typed5.notes.includes(await T("loan_fee_in_fixed", { pct: await pct(1) })), typed5);
  await js(`put(${PRE}, 'field_date', '2028-06-15')`);
  await js(`put(${PRE}, 'field_prepayment_amount', '1000')`);
  await js(`press(t('btn_book_prepayment'), ${PRE})`);
  const said5 = await toasts();
  const events5 = JSON.parse(await wallet()).mortgage.events;
  check("5. the prepayment booked with the fee typed has it: 3% on the 15th of June 2028, whatever period the day is in", said5.length === 1 && said5[0].startsWith("ok") && events5.length === 1 && events5[0].fee_pct === 3 && events5[0].date === "2028-06-15", [said5, events5]);
  await js(`put(${PRE}, 'field_date', '2028-07-20')`);
  const fresh5 = await form();
  check("5. the form after the booking is a new one: the fee is that of the day again (2 on a day after the period), not the 3 which was typed", fresh5.fee === "2", fresh5);
  await js(`put(${PRE}, 'field_prepayment_amount', '500')`);
  await js(`press(t('btn_book_prepayment'), ${PRE})`);
  await toasts();
  const events5b = JSON.parse(await wallet()).mortgage.events;
  check("5. a prepayment booked with no fee typed pays the fee of its day's period: 2% on the 20th of July 2028", events5b.length === 2 && events5b.some(e => e.date === "2028-07-20" && e.fee_pct === 2), events5b);

  // ---------------------------------------------------------------- 6. the simulator's fee: each prepayment pays the fee of its own period until one is typed
  // the events are deleted first, so that the simulator's loan is the one counted above: 6000 left after 12 payments, 3000 prepaid on 2028-02-01
  const own6 = JSON.parse(JSON.stringify(own));
  Object.assign(own6.mortgage, { fixed_months: 12, variable_rate_pct: 6, variable_fee_pct: 2 });
  await open(own6);
  await tab("t('tab_mortgage')");
  const SIM = "panelOf('sim_title')";
  const sim = () => js(`(() => { const p = ${SIM}, t0 = p.querySelector('table'); const heads = [...t0.querySelectorAll('thead th')].map(x => x.textContent.trim());
    return { fee: ctrl(p, 'field_fee_pct').value, notes: notes(p), heads, rows: [...t0.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent.trim())) }; })()`);
  const feesCol = (s, label) => s.heads.indexOf(label);
  const tFees = await T("sim_col_fees");
  const s6 = await sim();
  see("6. the simulator", s6);
  check("6. the simulator's field has the fee of the day of its first prepayment (2028-02-01, after the 12 payments: 2), and a sentence says that each prepayment pays the fee of its own period: 1% in the fixed period, 2% after it",
    s6.fee === "2" && s6.notes.includes(await T("sim_fee_by_period", { fixed: await pct(1), variable: await pct(2) })), s6);
  check("6. its prepayments of 3000 pay 2% each, the first being 60 in both ways of making them, counted here",
    s6.rows.length === 3 && [1, 2].every(r => s6.rows[r][feesCol(s6, tFees)].replace(/\D/g, "") === "60"), s6.rows);
  // a first prepayment on 2027-06-01 (in the fixed period) and the yearly ones after it: the first pays 1%, the second, on 2028-06-01, 2%
  await js(`put(${SIM}, 'sim_first', '2027-06-01')`);
  const s6c = await sim();
  see("6. the simulator, the first prepayment in the fixed period", s6c);
  check("6. a first prepayment in the fixed period puts the fee of that day, 1, in the field, and the sentence of the periods stays",
    s6c.fee === "1" && s6c.notes.includes(await T("sim_fee_by_period", { fixed: await pct(1), variable: await pct(2) })), s6c);
  check("6. each prepayment pays the fee of its own period while none is typed: 3000 at 1% is 30 and the 1010 left to prepay on 2028-06-01 at 2% is 20, 50 in all; where the payment is lowered 3000 at 1% and 2828 at 2% is 87 (all at 1% would be 40 and 58)",
    s6c.rows[1][feesCol(s6c, tFees)].replace(/\D/g, "") === "50" && s6c.rows[2][feesCol(s6c, tFees)].replace(/\D/g, "") === "87", s6c.rows);
  await js(`put(${SIM}, 'sim_first', '2028-02-01')`);
  await js(`put(${SIM}, 'field_fee_pct', '1')`);
  const s6b = await sim();
  check("6. a fee typed into it is the fee of every prepayment (1% of 3000 is 30) and the sentence of the periods is gone",
    s6b.fee === "1" && !s6b.notes.includes(await T("sim_fee_by_period", { fixed: await pct(1), variable: await pct(2) })) && [1, 2].every(r => s6b.rows[r][feesCol(s6b, tFees)].replace(/\D/g, "") === "30"), s6b);

  // ---------------------------------------------------------------- 6b. a loan which began before today: the line of today and the line of the change of the rate, both
  const began = await js("Dates.addMonths(Dates.today().slice(0, 8) + '01', -6)");
  const change6 = await js(`Dates.addMonths(${q(began)}, 12)`);
  const own6b = JSON.parse(JSON.stringify(own6));
  own6b.mortgage.first_payment_date = began;
  await open(own6b);
  await tab("t('tab_mortgage')");
  const chart6b = await js(`(() => { const p = panelOf('chart_balance'), svg = p.querySelector('svg.chart'), vb = svg.viewBox.baseVal;
    return { marks: [...svg.querySelectorAll('line.chart-marker')].map(l => Number(l.getAttribute('x1'))), width: vb.width }; })()`);
  const day = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const end6b = await js(`Dates.addMonths(${q(began)}, 23)`);
  const X6 = (d) => 56 + (day(d) - day(began)) / (day(end6b) - day(began)) * (chart6b.width - 56 - 12);
  const today6 = await js("Dates.today()");
  see("6b. the chart of a loan which began six months ago", { chart6b, began, change6, today6 });
  check("6b. a loan begun six months ago has two dotted lines, today's and the day of the first payment at the new rate (six months on), each where its day falls on the axis",
    chart6b.marks.length === 2 && chart6b.marks.some(x => Math.abs(x - X6(today6)) < 1.5) && chart6b.marks.some(x => Math.abs(x - X6(change6)) < 1.5), [chart6b, X6(today6), X6(change6)]);

  // ---------------------------------------------------------------- 6c. a loan past its fixed period: 13 payments booked of a period of 12
  const events6c = await js(`(() => { const x = ${JSON.stringify(own6.mortgage)}; x.events = []; for(let i = 0; i < 13; i++) x.events.push({ ...Mortgage.nextPaymentEvent(x), id: 'p' + i }); return x.events; })()`);
  const own6c = JSON.parse(JSON.stringify(own6));
  own6c.mortgage.events = events6c;
  await open(own6c);
  await tab("t('tab_mortgage')");
  const m6c = await js("metrics()");
  const caption6c = await js(`notes(panelOf('sim_title'))`);
  see("6c. past the fixed period", [m6c, caption6c]);
  const rate6c = m6c.find(x => x.label === tRateNow);
  check("6c. with 13 payments booked of a period of 12 the rate now is the rate after it, 6%, no payments are left of the period (0), and there is no payment after the period to show",
    events6c.length === 13 && !!rate6c && rate6c.value === await js("I18N.percent(lang(), 6, 2)") && m6c.find(x => x.label === tLeft)?.value === "0" && !m6c.some(x => x.label === tAfter), m6c);
  check("6c. the caption under the simulator gives the fee of a prepayment made now, 2% (the fee after the period), over the months of interest it pays for at the 6% of the next payment: 2 / (6 / 12) = 4.0 months",
    caption6c.includes(await T("sim_caption", { fee: await js("num(2, 2)"), months: await js("num(4, 1)") })), caption6c);

  // ---------------------------------------------------------------- 7. the labels at the width of the page, and the narrow screen
  const wideCut = await js(`(() => { const f = fold('mortgage_params_title'); return ['field_fixed_months', 'field_variable_rate', 'field_variable_fee'].filter(k => { const l = rowIn(f, t(k)).querySelector(':scope > strong'); return l.scrollWidth > l.clientWidth + 1; }); })()`);
  check("7. at 1300 px none of the three labels is cut short", wideCut.length === 0, wideCut);
  await resize(390, 1050); await quiet();
  const narrow = await js(`(() => { const f = fold('mortgage_params_title'); const boxes = ['field_fixed_months', 'field_variable_rate', 'field_variable_fee'].map(k => ctrl(f, k).getBoundingClientRect());
    const tops = boxes.map(b => Math.round(b.top));
    const cut = ['field_fixed_months', 'field_variable_rate', 'field_variable_fee'].filter(k => { const l = rowIn(f, t(k)).querySelector(':scope > strong'); return l.scrollWidth > l.clientWidth + 1; });
    return { cut, wide: document.documentElement.scrollWidth > window.innerWidth + 1, view: window.innerWidth,
      inside: boxes.every(b => b.left >= 0 && b.right <= window.innerWidth && b.width > 40), stacked: tops[0] < tops[1] && tops[1] < tops[2], scroll: document.documentElement.scrollWidth }; })()`);
  see("7. the narrow screen", narrow);
  check("7. at 390 px the three fields stand one above the other, each wholly on the screen, and the page does not scroll sideways", !narrow.wide && narrow.inside && narrow.stacked, narrow);
  check("7. at 390 px none of the three labels is cut short (no ellipsis: what the label holds fits in it)", narrow.cut.length === 0, narrow);
  await resize(1300, 1050); await quiet();

  check("nothing of this was sent to either service", net.filter(x => x.phase !== "probe").length === 0, net.filter(x => x.phase !== "probe").map(bare));
  check("no error was logged", !errors.length, errors.slice(0, 5));
};
