// scripts/Widgets.jsx
//
// Small building blocks shared by the views: a headline number, an editable table,
// a collapsible section, a coloured note and a slider, and what several views look up:
// how the known categories look, how each level of a message looks, the key of the
// text of each state of the file and the sentence of a failure with a file; and the
// eye of a password field told in the page's language.

/**
 * How the known categories look: the icon of their tab, their colour class in the charts
 * (blue, orange, aqua) and, for those with one, the colour of their line in the history
 * of the net worth (gold, purple). Any other category has the general icon, the grey class and no line.
 */
const CATEGORY_LOOKS = {
  equities: { icon: "candlestick_chart", cls: "c1" },
  metals: { icon: "diamond", cls: "c2", line: "c4" },
  bonds: { icon: "request_quote", cls: "c3", line: "c5" },
};
const catCls = (c) => Object.hasOwn(CATEGORY_LOOKS, c) ? CATEGORY_LOOKS[c].cls : "cn";

/** The colour class of the cash accounts of the plan: one of their own (olive), the same in the bars of the plan, the map of the portfolio and its legend, and the chart of the calculator. */
const ACCOUNT_CLS = "c7";

/** The colour class of a row of the plan (`Valuation.planRows`): an account's own, or its category's. */
const planCls = (row) => row.kind === "account" ? ACCOUNT_CLS : catCls(row.id);

/** The key of the text of each state of the open file (`Store.state().status`). */
const STATUS_KEYS = { saved: "status_saved", dirty: "status_dirty", saving: "status_saving", conflict: "status_conflict", error: "status_error" };

/** What a failure with a file says: a refusal of the logic in its own words, anything else as the browser put it. */
const problemText = (T, e) => e instanceof Rules.RuleError ? T(e.key, e.vars) : e.message;

/** One headline number. */
const Metric = ({ label, value, help }) => (
  <Panel compact class="metric">
    <stack gap="xs">
      <small tone="meta">{label}{help ? <Icon name="info" size="sm" title={help} /> : null}</small>
      <strong class="metric-value">{value}</strong>
    </stack>
  </Panel>
);

/** Collapsible section (native <details>). */
const Expander = ({ title, icon, open, children }) => {
  const el = (
    <details class="expander">
      <summary><inline gap="xs">{icon ? <Icon name={icon} /> : null}<span>{title}</span></inline></summary>
      <div class="expander-body">{children}</div>
    </details>
  );
  el.open = !!open;
  return el;
};

/**
 * How each level of a message looks: the colour the kit gives it, which is also the name of its toast
 * (`Alert.wrn`, `Alert.inf`, `Alert.ok`, `Alert.err`), and its icon. `Note` draws a hint in these, and
 * `say` shows a refusal in the colour of its level (`Rules.level` says `warn` or `err`).
 */
const LEVELS = {
  warn: { color: "wrn", icon: "warning" },
  info: { color: "inf", icon: "info" },
  ok: { color: "ok", icon: "check_circle" },
  err: { color: "err", icon: "error" },
};

/** A hint in the colour of its level: warn / info / ok / err. */
const Note = ({ level = "info", title, children }) => {
  const look = Object.hasOwn(LEVELS, level) ? LEVELS[level] : LEVELS.info;
  return (
    <Panel inline stripe color={look.color} icon={look.icon} class="note">
      <stack gap="xs">
        {title ? <strong>{title}</strong> : null}
        {children ? <span>{children}</span> : null}
      </stack>
    </Panel>
  );
};

/**
 * Editable table. Each row is edited as a draft copy; read the result from `.rows`.
 * Column types: text | number | date | select | check | readonly | custom; a column's type may be a
 * function of the row, for a cell which is read-only in one row and typed in another. A `custom`
 * cell is what the column's `render(draft, change)` gives: `change(changes)` puts values into the draft
 * and draws the cell again (a button which opens a window and takes its choice back into the row).
 *
 * @param {object} props
 * @param {Array<{key:string, label:string, type?:string|((row:object)=>string), options?:Array<[string,string]>,
 *   step?:string, min?:number, max?:number, fmt?:(v:any, row:object)=>string,
 *   width?:string, help?:string}>} props.columns
 * @param {object[]} props.rows
 * @param {() => object} [props.newRow]  when given, an "add row" button appends one
 * @param {string} [props.addLabel]
 */
const EditGrid = ({ columns, rows, newRow, addLabel = "+" }) => {
  const drafts = rows.map(r => ({ ...r }));
  const body = <tbody></tbody>;

  function cell(col, draft) {
    const v = draft[col.key];
    const type = (typeof col.type === "function" ? col.type(draft) : col.type) || "text";
    if(type === "custom") {
      const holder = <td></td>;
      const draw = () => holder.replaceChildren(col.render(draft, (changes) => { Object.assign(draft, changes); draw(); }));
      draw();
      return holder;
    }
    if(type === "readonly") {
      const cell = <td class="cell-ro" text={col.align}>{col.fmt ? col.fmt(v, draft) : (v ?? "")}</td>;
      if(col.wrap) { cell.style.whiteSpace = "normal"; cell.style.width = col.wrap; } // a text which may break to this width
      return cell;
    }
    if(type === "date") {
      // a day as the browser's date field gives it, "YYYY-MM-DD", or nothing
      const day = <input type="date" class="cell-input" />;
      day.value = v ?? "";
      day.addEventListener("input", () => { draft[col.key] = day.value; });
      return <td>{day}</td>;
    }
    if(type === "check") {
      const box = <input type="checkbox" class="cell-check" />;
      box.checked = !!v;
      box.addEventListener("change", () => { draft[col.key] = box.checked; });
      return <td class="cell-center">{box}</td>;
    }
    if(type === "select") {
      const sel = <select class="cell-input">{(col.options || []).map(([value, label]) => <option value={value}>{label}</option>)}</select>;
      sel.value = v ?? "";
      if(col.width) { sel.style.width = col.width; sel.style.minWidth = col.width; }
      sel.addEventListener("change", () => { draft[col.key] = sel.value; });
      return <td>{sel}</td>;
    }
    const input = <input class={["cell-input", type === "number" && "cell-num"]}
      type={type === "number" ? "number" : "text"} step={col.step || "any"} />;
    input.value = v ?? "";
    if(col.width) input.style.width = col.width;
    if(col.min !== undefined) input.min = col.min;
    if(col.max !== undefined) input.max = col.max;
    input.addEventListener("input", () => {
      if(type !== "number") { draft[col.key] = input.value; return; }
      if(input.value === "") { draft[col.key] = null; return; }
      // a value outside the column's limits is pulled back as it is typed
      const typed = Number(input.value);
      const kept = Base.clamp(typed, col.min, col.max);
      if(kept !== typed) input.value = kept;
      draft[col.key] = kept;
    });
    return <td>{input}</td>;
  }

  function render() {
    body.replaceChildren(...drafts.map(d => <tr>{columns.map(c => cell(c, d))}</tr>));
  }
  render();

  const el = (
    <stack gap="sm">
      <div class="table edit-grid">
        <table>
          <thead><tr>{columns.map(c => <th title={c.help}>{c.label}</th>)}</tr></thead>
          {body}
        </table>
      </div>
      {newRow ? <row><Button size="sm" variant="ghost" icon="add" onClick={() => { drafts.push(newRow()); render(); }}>{addLabel}</Button></row> : null}
    </stack>
  );
  el.rows = drafts;
  return el;
};

/**
 * A note under an `EditGrid` that follows its drafts as they are typed.
 * @param {Element} grid
 * @param {(rows:object[]) => string} text
 */
function liveNote(grid, text) {
  const note = <small tone="note"></small>;
  const show = () => { note.textContent = text(grid.rows); };
  grid.addEventListener("input", show);
  grid.addEventListener("change", show);
  show();
  return note;
}

/** `<option>`s from [value, label] pairs. */
const options = (pairs) => pairs.map(([value, label]) => <option value={value}>{label}</option>);

/** The eye of a password field told in the page's language: the kit writes "Show" and "Hide". */
function translateEye(T, field) {
  const eye = field.querySelector(".input-group-btn");
  const tip = () => { eye.title = T(eye.name === "visibility" ? "eye_hide" : "eye_show"); };
  eye.addEventListener("click", tip);
  tip();
}

/** A native range slider with its value shown beside it. */
const Slider = ({ min = 0, max = 100, step = 1, value, suffix = "", onChange }) => {
  const input = <input type="range" min={min} max={max} step={step} class="slider" />;
  input.value = value;
  const out = <strong class="slider-value">{value + suffix}</strong>;
  input.addEventListener("input", () => {
    out.textContent = input.value + suffix;
    onChange?.(Number(input.value));
  });
  const el = <inline gap="sm" class="slider-wrap">{input}{out}</inline>;
  Object.defineProperty(el, "value", { get: () => Number(input.value) });
  return el;
};
