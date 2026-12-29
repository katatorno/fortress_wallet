// scripts/Charts.jsx
//
// Small charts, no library: horizontal bars with targets (HTML), and in SVG grouped
// and stacked bars, lines with a hover read-out, and a treemap. Colours come from CSS
// classes (`c1` `c2` `c3` `c4` `c5` `c6` `cn`, the same for a series and for a category), so
// light and dark themes both work. Every SVG mark has a native tooltip (<title>); line
// charts also follow the pointer.

const _SVG_W = 640;
const _SVG_NS = "http://www.w3.org/2000/svg";

/** Native SVG tooltip, made in the SVG namespace whatever the JSX runtime does with <title>. */
function _svgTip(text) {
  const el = document.createElementNS(_SVG_NS, "title");
  el.textContent = text;
  return el;
}

/**
 * Draws a chart at the real width of its box, so text stays the same size on a phone
 * and on a wide screen; redraws when the box changes width.
 * @param {(width:number) => Element} draw
 */
function _responsiveChart(draw) {
  const box = <div class="chart-box"></div>;
  let last = 0;
  function paint(w) {
    w = Math.max(300, Math.round(w || _SVG_W));
    if(Math.abs(w - last) < 8) return;
    last = w;
    box.replaceChildren(draw(w));
  }
  paint(_SVG_W);
  // every redraw of a view makes new charts: one that has left the page stops watching
  let shown = false;
  const watch = new ResizeObserver((entries) => {
    if(box.isConnected) shown = true;
    else if(shown) { watch.disconnect(); return; }
    paint(entries[0].contentRect.width);
  });
  watch.observe(box);
  return box;
}

/** 123456 → "123k €" (in the base currency, with its sign): a short amount for a tip, where an axis writes its ticks by `_tickWriter`. */
function _compactMoney(lang, v, currency) {
  const a = Math.abs(v), sign = " " + I18N.sign(lang, currency);
  if(a >= 1e6) return I18N.number(lang, v / 1e6, 1) + "M" + sign;
  if(a >= 1e3) return I18N.number(lang, v / 1e3, 0) + "k" + sign;
  return I18N.number(lang, v, 0) + sign;
}

/**
 * How the ticks of a value axis are written: all in the unit (nothing, k or M) and with the decimals `ChartMath.tickLabels`
 * gives them, so that each is exact and no two are alike; with the sign of a currency (the base currency's: "€", "$", "zł"), or as
 * numbers for a chart which writes its amounts another way.
 * @param {string} lang
 * @param {number[]} ticks
 * @param {?string} currency  the currency the amounts are in, none for numbers alone
 * @returns {(v:number) => string}
 */
function _tickWriter(lang, ticks, currency) {
  const { unit, decimals } = ChartMath.tickLabels(ticks);
  const mark = unit === 1e6 ? "M" : unit === 1e3 ? "k" : "";
  return (v) => I18N.number(lang, v / unit, decimals) + mark + (currency ? " " + I18N.sign(lang, currency) : "");
}

/** Cuts a label to about `px` pixels of 12px text. */
const _fit = (text, px) => {
  const max = Math.max(3, Math.floor(px / 6.6));
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
};

const _ts = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };

/** The sign of a series in a legend: `shape` "bar" | "line" | "dash" | "diamond". */
const _ChartSwatch = ({ shape, cls }) => (
  <svg viewBox="0 0 14 14" width="14" height="14" class="chart-swatch">
    {shape === "diamond" ? <path d="M7 1 L13 7 L7 13 L1 7 Z" class="chart-target" />
      : shape === "line" || shape === "dash"
        ? <line x1="1" y1="7" x2="13" y2="7" class={["chart-line", "s-" + cls, shape === "dash" && "chart-dash"]} />
        : <rect x="1" y="2" width="12" height="10" rx="2" class={cls} />}
  </svg>
);

/** Legend: a swatch and a name per series. */
const _ChartLegend = ({ items }) => (
  <row gap="md" class="chart-legend">
    {items.map(it => (
      <inline gap="xs">
        <_ChartSwatch shape={it.shape} cls={it.cls} />
        <span tone="meta">{it.name}</span>
      </inline>
    ))}
  </row>
);

/**
 * The legend of a chart as buttons, one a line: a click (Enter and the space too) hides its line and shows it again, `aria-pressed`
 * says whether it is shown. A button keeps its place and its focus, `onChange(key, shown)` draws the chart anew. A `dim` one is
 * faded and says why in its `title`; with `onAll` two more buttons follow, which show and hide together.
 * @param {{items:Array<{key:string, name:string, cls:string, shape:string, dim?:boolean, title?:string}>, hidden:Set<string>,
 *   onChange:(key:string, shown:boolean) => void, onAll?:(shown:boolean) => void, names?:string[]}} props  `names` of the buttons "all" and "none"
 */
const _ChartToggles = ({ items, hidden, onChange, onAll, names }) => {
  const buttons = items.map(it => (
    <ActiveBtn size="sm" class={it.dim ? "chart-dim" : null} title={it.title} active={!hidden.has(it.key)} onChange={(shown) => onChange(it.key, shown)}>
      <_ChartSwatch shape={it.shape} cls={it.cls} />
      <span>{it.name}</span>
    </ActiveBtn>
  ));
  const all = (shown) => { onAll(shown); buttons.forEach((b, i) => { b.active = !hidden.has(items[i].key); }); };
  return (
    <row gap="xs" class="chart-legend chart-toggles">
      {buttons}
      {onAll ? [true, false].map((shown, i) => <Button size="sm" variant="ghost" class="chart-all" onClick={() => all(shown)}>{names[i]}</Button>) : null}
    </row>
  );
};

/**
 * Horizontal bars: the current share drawn over a taller, paler bar for the target,
 * with the numbers written above: share, target, difference and its worth.
 * Plain HTML, so the numbers wrap on a narrow screen.
 * @param {{rows: Array<{label:string, value:number, target:number|null, cls:string}>, total:number,
 *   lang:string, currency?:string, currentName:string, targetName:string}} props
 *   `value` and `target` are percentages of `total` (in `currency`, the euro unless it says another, the wallet's base currency); a row whose target is
 *   null shows its share and worth only
 */
const TargetBars = ({ rows, total, lang, currency, currentName, targetName }) => {
  const max = Math.max(10, ...rows.map(r => Math.max(r.value, r.target || 0)));
  const planned = rows.some(r => r.target != null);
  const width = (v) => ({ width: v / max * 100 + "%" });
  // one decimal, dropped for whole numbers: 75% but 67.7%
  const share = (v) => I18N.percent(lang, v, Math.round(v * 10) % 10 ? 1 : 0);

  function gap(r) {
    const diff = Math.round((r.value - r.target) * 10) / 10;
    if(!diff) return <span>{I18N.t(lang, "bar_on_target")}</span>;
    const pp = (diff > 0 ? "+" : "−") + I18N.number(lang, Math.abs(diff), 1);
    const worth = (r.value - r.target) / 100 * total;
    const amount = I18N.money(lang, Math.abs(worth), 0, currency);
    return [
      <span>{I18N.t(lang, "bar_diff", { diff: pp })}</span>,
      Math.abs(worth) >= 0.5
        ? <span>{worth > 0 ? I18N.t(lang, "bar_surplus", { amount }) : I18N.t(lang, "bar_missing", { amount })}</span>
        : null,
    ];
  }

  return (
    <stack gap="sm">
      <_ChartLegend items={[{ name: currentName, cls: rows[0]?.cls || "c1" },
        ...(planned ? [{ name: targetName, cls: [rows[0]?.cls || "c1", "pale"] }] : [])]} />
      {rows.map(r => (
        <div class="tbar">
          <div class="tbar-head">
            <span class="tbar-label">{r.label}</span>
            <span class="tbar-nums">
              {r.target == null
                ? [<strong>{share(r.value)}</strong>, <span>{I18N.money(lang, r.value / 100 * total, 0, currency)}</span>]
                : [<span><strong>{share(r.value)}</strong> {I18N.t(lang, "bar_of_target", { target: share(r.target) })}</span>, gap(r)]}
            </span>
          </div>
          <div class={["tbar-plot", r.cls]}>
            {r.target == null ? null : <div class="tbar-target" style={width(r.target)}></div>}
            {r.value > 0 ? <div class="tbar-current" style={width(r.value)}></div> : null}
          </div>
        </div>
      ))}
    </stack>
  );
};

/**
 * Vertical grouped bars (e.g. before/after) with optional target diamonds, and a pale band behind each group which has a class in `tints`
 * (one with none has no band), the legend naming that class once by `tintName`.
 * @param {{cats:string[], series:Array<{name:string, values:number[], cls:string}>,
 *   targets?:number[], targetName?:string, tints?:Array<string|null>, tintName?:string, lang:string, currency?:string, suffix?:string}} props
 */
const GroupedBars = (props) => _responsiveChart((W) => _GroupedBars(props, W));
const _GroupedBars = ({ cats, series, targets, targetName, tints, tintName, lang, currency, suffix = "%" }, W) => {
  const h = 240, left = 44, bottom = 28, top = 10, right = 8;
  const all = series.flatMap(s => s.values).concat(targets || []);
  const max = ChartMath.niceMax(Math.max(...all, 1));
  const y = (v) => top + (1 - v / max) * (h - top - bottom);
  const groupW = (W - left - right) / cats.length;
  const barW = Math.min(46, (groupW - 24) / series.length);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * max);
  const fmt = (v) => suffix === "%" ? I18N.percent(lang, v) : _compactMoney(lang, v, currency);
  const axis = suffix === "%" ? fmt : _tickWriter(lang, ticks, currency ?? "EUR");
  return (
    <stack gap="sm">
      <_ChartLegend items={[...series.map(s => ({ name: s.name, cls: s.cls })),
        ...(targets ? [{ name: targetName, shape: "diamond" }] : []),
        ...(tints?.some(Boolean) ? [{ name: tintName, cls: [tints.find(Boolean), "pale"] }] : [])]} />
      <svg viewBox={`0 0 ${W} ${h}`} class="chart" role="img">
        {ticks.map(t => <g>
          <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} class="chart-grid" />
          <text x={left - 6} y={y(t) + 4} text-anchor="end" class="chart-axis">{axis(t)}</text>
        </g>)}
        {cats.map((c, ci) => {
          const gx = left + ci * groupW + (groupW - barW * series.length - 4 * (series.length - 1)) / 2;
          return (
            <g>
              {tints?.[ci] ? <rect x={left + ci * groupW + 2} y={top} width={groupW - 4} height={h - top - bottom} rx="6" class={["chart-band", tints[ci]]} /> : null}
              {series.map((s, si) => (
                <rect x={gx + si * (barW + 4)} y={y(s.values[ci])} width={barW}
                  height={Math.max(1, y(0) - y(s.values[ci]))} rx="4" class={s.cls}>
                  {_svgTip(`${c} · ${s.name}: ${fmt(s.values[ci])}`)}
                </rect>
              ))}
              {targets ? <path d={`M${left + ci * groupW + groupW / 2} ${y(targets[ci]) - 8} l7 8 l-7 8 l-7 -8 Z`} class="chart-target">
                {_svgTip(`${c} · ${targetName}: ${fmt(targets[ci])}`)}
              </path> : null}
              <text x={left + ci * groupW + groupW / 2} y={h - 8} text-anchor="middle" class="chart-label">{c}</text>
            </g>
          );
        })}
      </svg>
    </stack>
  );
};

/**
 * Stacked vertical bars per x (years), e.g. principal + interest.
 * @param {{xs:(string|number)[], series:Array<{name:string, values:number[], cls:string}>, lang:string, currency?:string}} props
 */
const StackedBars = (props) => _responsiveChart((W) => _StackedBars(props, W));
const _StackedBars = ({ xs, series, lang, currency }, W) => {
  const h = 240, left = 52, bottom = 26, top = 10, right = 8;
  const totals = xs.map((_, i) => series.reduce((a, s) => a + (s.values[i] || 0), 0));
  const max = ChartMath.niceMax(Math.max(...totals, 1));
  const y = (v) => top + (1 - v / max) * (h - top - bottom);
  const step = (W - left - right) / Math.max(1, xs.length);
  const barW = Math.max(2, step - 2);
  const every = Math.ceil(xs.length / 10);
  const axis = _tickWriter(lang, [0, 0.5, 1].map(f => f * max), currency ?? "EUR");
  return (
    <stack gap="sm">
      <_ChartLegend items={series.map(s => ({ name: s.name, cls: s.cls }))} />
      <svg viewBox={`0 0 ${W} ${h}`} class="chart" role="img">
        {[0, 0.5, 1].map(f => <g>
          <line x1={left} x2={W - right} y1={y(f * max)} y2={y(f * max)} class="chart-grid" />
          <text x={left - 6} y={y(f * max) + 4} text-anchor="end" class="chart-axis">{axis(f * max)}</text>
        </g>)}
        {xs.map((xv, i) => {
          let acc = 0;
          const tip = `${xv}: ` + series.map(s => `${s.name} ${I18N.money(lang, s.values[i] || 0, 0, currency)}`).join(" · ");
          return (
            <g>
              {_svgTip(tip)}
              {series.map(s => {
                const v = s.values[i] || 0;
                const el = <rect x={left + i * step + 1} y={y(acc + v)} width={barW}
                  height={Math.max(0, y(acc) - y(acc + v) - (acc ? 1 : 0))} class={s.cls} />;
                acc += v;
                return el;
              })}
              {i % every === 0 ? <text x={left + i * step + step / 2} y={h - 8} text-anchor="middle" class="chart-axis">{xv}</text> : null}
            </g>
          );
        })}
      </svg>
    </stack>
  );
};

/**
 * Lines over time with a crosshair read-out that follows the pointer.
 * @param {{series:Array<{name:string, cls:string, dash?:boolean, steps?:boolean, points:Array<[string, ?number]>}>,
 *   lang:string, currency?:string, marker?:string|string[], height?:number, markers?:boolean, zoom?:boolean, money?:(v:number) => string}} props
 *   points are [isoDate, value] or [isoDate, value, before]: the third item, where it is a number, is what was worth just before that
 *   day's moves, so the line runs to the day at it and goes straight to the value (the read-out, the dots and the legend are those of the
 *   point; the value axis takes it in), and a value of null for a day with none: the line is broken there, it is not drawn across
 *   the gap, and the read-out names no value for it; a series with `steps` holds each value until the next point's day
 *   and then jumps (a sum put in, which arrives on a day), its points, read-out and legend being those of any other;
 *   `marker` an ISO date drawn as a dotted line (today), or a list of them (today, the day a rate changes);
 *   `zoom` fits the value axis around the points instead of starting at zero; `money` writes an
 *   amount in the read-out, where it is not in `currency` (the euro unless it says another, the base currency), which the axis is then given without a sign;
 *   with `percent` the values are changes in per cent, written so on the axis and in the read-out
 */
const LineChart = (props) => _responsiveChart((W) => _LineChart(props, W));

/** What the time axis of a line chart shows between two times: days for a couple of months, then months (`ChartMath.monthTicks`: up to about six years, where they fit), then years. */
function _timeTicks(x0, x1, W, left, right) {
  const y0 = new Date(x0).getUTCFullYear(), y1 = new Date(x1).getUTCFullYear();
  const span = y1 - y0;
  const yearStep = span > 30 ? 5 : span > 12 ? 2 : 1;
  const years = [];
  for(let y = y0 + 1; y <= y1; y++) if((y - y0) % yearStep === 0) years.push(y);
  const spanDays = (x1 - x0) / 86400000;
  const showDays = spanDays <= 62;
  // months every 1, 2, 3, 6 or 12, from January, as many as fit about 70 pixels apart
  const monthly = showDays ? null : ChartMath.monthTicks(x0, x1, W - left - right);
  return { years, months: monthly ? monthly.times : [], showDays, byMonth: !!monthly };
}

/**
 * The value axis of a line chart, from 0 up to a round number or, zoomed, around the values, and how a tick is written:
 * every tick exactly, in one unit (`ChartMath.tickLabels`), with the sign of the currency or, where the chart writes its amounts another way
 * (`money`), as numbers.
 */
function _valueAxis(values, zoom, lang, money, currency, percent) {
  const full = ChartMath.niceMax(Math.max(...values, 1));
  // a chart of per cents goes below 0, so its axis is always the one around the values
  const axis = zoom || percent ? ChartMath.axisRange(Math.min(...values), Math.max(...values))
    : { lo: 0, hi: full, ticks: [0, 0.25, 0.5, 0.75, 1].map(f => f * full) };
  if(percent) {
    const decimals = [0, 1].find(d => axis.ticks.every(t => Number(t.toFixed(d)) === t)) ?? 2;
    return { axis, label: (v) => I18N.percent(lang, v, decimals) };
  }
  return { axis, label: _tickWriter(lang, axis.ticks, money ? null : currency ?? "EUR") };
}

/**
 * Makes a line chart follow the pointer: a crosshair, a dot on each series at the point nearest it and
 * a read-out of those points.
 * @param {Element} svg
 * @param {{cursor:Element, dots:Element[], tip:Element}} parts  what is shown, hidden until the pointer comes
 * @param {object} g  what the chart is drawn in: `W`, `left`, `right`, `x0`, `x1`, `X`, `Y`, `series`, `lang`,
 *   `byDay` (whether the read-out names the day) and `amount` (how it writes an amount)
 */
function _followPointer(svg, { cursor, dots, tip }, g) {
  const { W, left, right, x0, x1, X, Y, series, lang, byDay, amount } = g;
  // nearest point of each series to the pointer
  function nearest(points, t) {
    let best = null, bd = Infinity;
    for(const p of points) {
      const d = Math.abs(_ts(p[0]) - t);
      if(d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function move(e) {
    const box = svg.getBoundingClientRect();
    if(!box.width) return;
    const sx = (e.clientX - box.left) / box.width * W;
    const t = x0 + (sx - left) / (W - left - right) * (x1 - x0);
    const hits = series.map(s => nearest(s.points, t));
    const ref = hits.find(Boolean);
    if(!ref) return;
    const cx = X(_ts(ref[0]));
    cursor.setAttribute("x1", cx);
    cursor.setAttribute("x2", cx);
    cursor.setAttribute("visibility", "visible");
    hits.forEach((p, i) => {
      if(!p || p[1] === null) { dots[i].setAttribute("visibility", "hidden"); return; } // a day with no value has no dot
      dots[i].setAttribute("cx", X(_ts(p[0])));
      dots[i].setAttribute("cy", Y(p[1]));
      dots[i].setAttribute("visibility", "visible");
    });
    tip.replaceChildren(
      <strong>{byDay ? Dates.dayMonthYear(ref[0]) : Dates.monthYear(ref[0])}</strong>,
      ...series.map((s, i) => hits[i] && hits[i][1] !== null ? <inline gap="xs"><span class={["chart-key", s.cls]}></span>{s.name}: <b>{amount(hits[i][1])}</b></inline> : null).filter(Boolean),
    );
    tip.hidden = false;
    const px = cx / W * box.width;
    tip.style.left = Math.min(Math.max(px + 12, 0), box.width - 180) + "px";
  }
  function leave() {
    cursor.setAttribute("visibility", "hidden");
    dots.forEach(d => d.setAttribute("visibility", "hidden"));
    tip.hidden = true;
  }
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerleave", leave);
}

const _LineChart = ({ series, lang, currency, marker, height = 260, markers, zoom, money, percent, legend = true }, W) => {
  const h = height, left = 56, bottom = 26, top = 12, right = 12;
  const pts = series.flatMap(s => s.points);
  if(!pts.length) return <Empty icon="show_chart" />;
  const xs = pts.map(p => _ts(p[0]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 86400000);
  // a day with no value is no point of the axis; the value before a day's jump (a third item) is one
  const valued = pts.flatMap(p => [p[1], p[2]]).filter(v => v !== null && v !== undefined);
  const { axis, label } = _valueAxis(valued.length ? valued : [0], zoom, lang, money, currency, percent);
  const amount = percent ? (v) => (v > 0 ? "+" : "") + I18N.percent(lang, v) : money || ((v) => I18N.money(lang, v, 0, currency));
  const X = (t) => left + (t - x0) / (x1 - x0) * (W - left - right);
  const Y = (v) => top + (1 - (v - axis.lo) / (axis.hi - axis.lo)) * (h - top - bottom);
  const draw = (points) => points.map((p, i) => `${i ? "L" : "M"}${X(_ts(p[0])).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(" ");
  // a line through each run of days with a value, none across a gap; a series of steps holds each value until the next day
  // and a series whose points carry the value before the day's moves (a third item) runs level to the day and jumps there
  const path = (s) => ChartMath.runs(s.points).map(run => draw(s.steps ? ChartMath.stepPoints(run) : ChartMath.jumpPoints(run))).join(" ");
  const { years, months, showDays, byMonth } = _timeTicks(x0, x1, W, left, right);
  const monthLabel = (t) => Dates.monthYear(new Date(t).toISOString().slice(0, 10));

  const cursor = <line y1={top} y2={h - bottom} class="chart-cursor" visibility="hidden" />;
  const dots = series.map(s => <circle r="4" class={["chart-dot", "s-" + s.cls]} visibility="hidden" />);
  const tip = <div class="chart-tip" hidden></div>;
  const svg = (
    <svg viewBox={`0 0 ${W} ${h}`} class="chart" role="img">
      {axis.ticks.map(v => <g>
        <line x1={left} x2={W - right} y1={Y(v)} y2={Y(v)} class="chart-grid" />
        <text x={left - 6} y={Y(v) + 4} text-anchor="end" class="chart-axis">{label(v)}</text>
      </g>)}
      {showDays
        ? [...new Set(pts.map(p => p[0]))].sort().filter((d, i, all) => i % Math.ceil(all.length / 8) === 0)
          .map(d => <text x={X(_ts(d))} y={h - 8} text-anchor="middle" class="chart-axis">{Dates.dayMonthYear(d).slice(0, 5)}</text>)
        : byMonth
          ? months.map(t => <text x={X(t)} y={h - 8} text-anchor="middle" class="chart-axis">{monthLabel(t)}</text>)
          : years.map(y => <text x={X(Date.UTC(y, 0, 1))} y={h - 8} text-anchor="middle" class="chart-axis">{y}</text>)}
      {[].concat(marker || []).filter(day => _ts(day) >= x0 && _ts(day) <= x1)
        .map(day => <line x1={X(_ts(day))} x2={X(_ts(day))} y1={top} y2={h - bottom} class="chart-marker" />)}
      {series.map(s => <path d={path(s)} class={["chart-line", "s-" + s.cls, s.dash && "chart-dash"]} />)}
      {series.map(s => ChartMath.runs(s.points).filter(run => run.length === 1)
        .map(([p]) => <circle cx={X(_ts(p[0]))} cy={Y(p[1])} r="2.5" class={["chart-dot", "s-" + s.cls]} />))}
      {markers ? series.map(s => s.points.filter(p => p[1] !== null && p[1] !== undefined)
        .map(p => <circle cx={X(_ts(p[0]))} cy={Y(p[1])} r="4" class={["chart-dot", "s-" + s.cls]} />)) : null}
      {cursor}
      {dots}
      <rect x={left} y={top} width={W - left - right} height={h - top - bottom} class="chart-hit" />
    </svg>
  );
  _followPointer(svg, { cursor, dots, tip }, { W, left, right, x0, x1, X, Y, series, lang, byDay: showDays || byMonth, amount });

  return (
    <stack gap="sm">
      {legend ? <_ChartLegend items={series.map(s => ({ name: s.name, cls: s.cls, shape: s.dash ? "dash" : "line" }))} /> : null}
      <div class="chart-wrap">{svg}{tip}</div>
    </stack>
  );
};

// the range chosen for each history chart, and the lines hidden in one whose legend is clicked (by their keys), for as long as the page is open
const _chartRanges = {};
const _chartHidden = {};
// the key of the text of each range (`ChartMath.RANGES`)
const _RANGE_KEYS = { all: "range_all", five_years: "range_five_years", three_years: "range_three_years", year: "range_year", quarter: "range_quarter", month: "range_month", week: "range_week" };

/**
 * A history chart with the choice of how far back it looks: the whole history to
 * start with, or the last five years, three years, year, three months, month or week. Its amounts are in the wallet's base currency, or written as `money` says, or
 * with `percent` its values are changes in per cent.
 * With `toggles` its legend is buttons which hide a line and show it again: a hidden one is no part of the chart, of the read-out under the pointer or of the
 * scale of the axis, and a chart with every line hidden says so instead of drawing one. A line is known by its `key`, by its colour where it has none (its name changes with the language).
 * Where the lines are not one a button, `toggles` is `{items, all}`: the buttons, and the keys which "all" and "none" show and hide; `series` is then a function
 * which gives the lines for what is hidden and the first day of the range, `onDraw` hears both before each drawing and `empty` gives what stands where no line is left.
 * A series with `note` has no button: it is named over the chart while it is drawn.
 * @param {{app:object, id:string, series:Array<{key?:string, name:string, cls:string, dash?:boolean, steps?:boolean, note?:boolean,
 *   points:Array<[string, ?number]>}>|((hidden:Set<string>, from:?string) => Array), money?:(v:number) => string, percent?:boolean,
 *   toggles?:boolean|{items:Array, all:string[]}, onDraw?:(hidden:Set<string>, from:?string) => void, empty?:(hidden:Set<string>, from:?string) => Element}} props
 *   the series as `LineChart` takes them
 */
const RangeChart = ({ app, id, series, money, percent, toggles, onDraw, empty }) => {
  const slot = <div></div>;
  const hidden = _chartHidden[id] ??= new Set();
  const keyOf = (s) => s.key ?? s.cls;
  function draw() {
    const range = _chartRanges[id] || "all", from = ChartMath.rangeStart(range);
    onDraw?.(hidden, from);
    const lines = typeof series === "function" ? series(hidden, from) : series.filter(s => !toggles || !hidden.has(keyOf(s)));
    const shown = lines.map(s => ({ ...s, points: ChartMath.clipPoints(s.points, from) }));
    const notes = shown.filter(s => s.note).map(s => ({ name: s.name, cls: s.cls, shape: s.dash ? "dash" : "line" }));
    slot.replaceChildren(shown.length
      ? <stack gap="sm">
        {notes.length ? <_ChartLegend items={notes} /> : null}
        <LineChart lang={app.L} currency={app.base} series={shown} zoom={range !== "all"} money={money} percent={percent} legend={!toggles}
          markers={shown.every(s => s.points.length < 40)} />
      </stack>
      : empty ? empty(hidden, from) : <Empty icon="show_chart" description={app.T("chart_all_hidden")} />);
  }
  const pick = (
    <Toggle size="sm" value={_chartRanges[id] || "all"} onChange={(range) => { _chartRanges[id] = range; draw(); }}>
      {ChartMath.RANGES.map(r => <ToggleBtn value={r} label={app.T(_RANGE_KEYS[r])} />)}
    </Toggle>
  );
  const items = toggles && (toggles.items ?? series.map(s => ({ key: keyOf(s), name: s.name, cls: s.cls, shape: s.dash ? "dash" : "line" })));
  const onAll = toggles?.all && ((shown) => { for(const key of toggles.all) if(shown) hidden.delete(key); else hidden.add(key); draw(); });
  const legend = toggles
    ? <_ChartToggles items={items} hidden={hidden} onAll={onAll} names={[app.T("btn_show_all"), app.T("btn_show_none")]}
      onChange={(key, on) => { if(on) hidden.delete(key); else hidden.add(key); draw(); }} />
    : null;
  draw();
  return <stack gap="sm"><div class="range-pick">{pick}</div>{legend}{slot}</stack>;
};

/**
 * Treemap, slice and dice: a column per group (category) as wide as its value,
 * its items stacked inside it as tall as theirs, and under it a legend of the groups drawn (a swatch in the colour of the group, its
 * label and its share of the whole), the group whose items are worth nothing having none and an empty chart no legend.
 * @param {{groups:Array<{label:string, cls:string, items:Array<{label:string, value:number}>}>, lang:string, currency?:string}} props
 */
const Treemap = (props) => _responsiveChart((W) => _Treemap(props, W));
const _Treemap = ({ groups, lang, currency }, W) => {
  const H = 300, gap = 3;
  const live = groups.map(g => ({ ...g, items: g.items.filter(i => i.value > 0) }))
    .map(g => ({ ...g, value: g.items.reduce((a, i) => a + i.value, 0) }))
    .filter(g => g.value > 0);
  const total = live.reduce((a, g) => a + g.value, 0);
  if(!total) return <Empty icon="grid_view" />;
  let gx = 0;
  const svg = (
    <svg viewBox={`0 0 ${W} ${H}`} class="chart chart-treemap" role="img">
      {live.map(g => {
        const gw = g.value / total * W;
        const x = gx;
        gx += gw;
        let iy = 0;
        return (
          <g>
            {g.items.sort((a, b) => b.value - a.value).map(it => {
              const ih = it.value / g.value * H;
              const y = iy;
              iy += ih;
              const w = Math.max(0, gw - gap), hh = Math.max(0, ih - gap);
              const share = it.value / total * 100;
              const fits = w > 70 && hh > 30;
              return (
                <g>
                  {_svgTip(`${g.label} · ${it.label}: ${I18N.money(lang, it.value, 0, currency)} (${I18N.percent(lang, share)})`)}
                  <rect x={x} y={y} width={w} height={hh} rx="4" class={[g.cls, "chart-tile"]} />
                  {fits ? <text x={x + 8} y={y + 18} class="chart-tile-label">{_fit(it.label, w - 16)}</text> : null}
                  {fits && hh > 46 && w > 130 ? <text x={x + 8} y={y + 34} class="chart-tile-value">{`${I18N.money(lang, it.value, 0, currency)} · ${I18N.percent(lang, share)}`}</text> : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
  return (
    <stack gap="sm">
      {svg}
      <_ChartLegend items={live.map(g => ({ name: `${g.label} ${I18N.percent(lang, g.value / total * 100)}`, cls: g.cls }))} />
    </stack>
  );
};
