// scripts/core/wallet/cash.js
//
// Cash accounts: their roles, the roles a project can give, a new account, their movements in cents, each in its account's
// currency and noted in the cash log (as they come, or checked as the form sends one; `bookable`, the account one may be put on), the
// save of the cash table, which changes a currency only where the log holds nothing and takes out
// the accounts ticked, and the closing of an account whose balance is 0. A new account is outside the plan of investing (`in_plan`
// false, a target of 0); one in the plan which closes brings the targets of the rest back to 100. An account belongs to the parts its role needs
// (`Parts.roleNeeds`: the cash accounts, the emergency fund, the loan): a project which does not keep them refuses what puts an
// account of that role or a movement on it in, and gives no such role.

const Cash = (() => {
  const ROLES = ["emergency", "prepay", "home", "other"];

  /**
   * The roles the project can give an account now: those whose parts it keeps (`Parts.allows`), in the order of `ROLES`. With a `part`
   * only those whose accounts lie in that part's tab (`Parts.inPart`), which are the roles the form of a new account of the part
   * offers; a part the app does not know has none. A list of its own at each call, never a refusal.
   * @param {object} data
   * @param {string|null} [part]  `cash`, `emergency` or `loan`; none for the roles of every part
   * @returns {string[]}
   */
  const roles = (data, part = null) => ROLES.filter(role => Parts.allows(data, role) && (part === null || Parts.inPart({ role }, part)));

  /** The first account of a role, or null. */
  const account = (data, role) => data.cash.find(c => c.role === role) || null;

  /** Refuses an entry on the account of an id where the project lacks a part its role needs; one the list lacks is the cash accounts'. */
  function _needAccount(data, id) {
    Parts.needRole(data, data.cash.find(c => c.id === id)?.role ?? "other");
  }

  /** The account of an id; a refusal when there is none. */
  function _existing(data, id) {
    const acc = data.cash.find(c => c.id === id);
    if(!acc) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_account") });
    return acc;
  }

  /**
   * The account an id names, when it may be closed: its balance is 0 in cents. A refusal names the account and its balance,
   * which is to be brought to 0 first, as a money in an account which goes is money which is no longer in the wallet.
   */
  function _closable(data, id) {
    const acc = _existing(data, id);
    if(Base.round2(Number(acc.amount)) !== 0) {
      throw new Rules.RuleError("err_account_balance", { name: acc.name || acc.id, balance: Texts.amount(data, Number(acc.amount), acc.currency || "EUR") });
    }
    return acc;
  }

  /**
   * Takes accounts out of the list, and the movements of the cash log which are their own: nothing else, and nothing of one the list
   * lacks. An account which was in the plan with a target above 0 takes its share of the plan with it: the targets of the rest are
   * brought back to 100 (`Settings.levelPlan`), once, after all of them went.
   */
  function _drop(data, accounts) {
    const aimed = (acc) => Settings.planItems(data).some(i => i.kind === "account" && i.id === acc.id && i.in_plan && i.target_pct > 0);
    const leaves = accounts.some(aimed);
    for(const acc of accounts) {
      const at = data.cash.indexOf(acc);
      if(at < 0) continue;
      data.cash.splice(at, 1);
      data.cash_log = data.cash_log.filter(l => l.account_id !== acc.id);
    }
    if(leaves) Settings.levelPlan(data);
  }

  /** A balance after a movement in cents: in cents too, and what a file holds beyond them is kept. */
  const _after = (held, moved) => held === Base.round2(held) ? Base.round2(held + moved)
    : Number((held + moved).toFixed(10)); // only the noise of the addition goes

  /**
   * The account of an id, when a movement may be put on it: the project keeps the parts its role needs and the account is there. The
   * refusal is the one `add` makes, so a caller which is to book after other checks asks this first and changes nothing.
   * @param {string} id
   * @returns {{id:string, name:string, role:string, currency:string, amount:number}}
   */
  function bookable(data, id) {
    _needAccount(data, id);
    return _existing(data, id);
  }

  /**
   * A movement on an account: rounded to cents once, the balance changed by just that
   * and the log told the same. One which in cents is nothing changes and logs nothing. A movement made here is money from outside the
   * wallet (`own: true` in the log: a deposit, a withdrawal, the money of a sale which stays on the account, a correction of the
   * balance); only the import of a broker's export notes one which is not (`own: false`, what the account earns), and what was put
   * in (`WalletHistory.contributed`) is counted from the first.
   * @returns {number} the movement booked
   */
  function add(data, accountId, amount, note = "", on = null) {
    const acc = bookable(data, accountId);
    const date = Rules.date(data, on, "field_date") || Dates.today();
    const moved = Base.round2(Number(amount));
    if(moved === 0) return 0;
    acc.amount = _after(Number(acc.amount), moved);
    data.cash_log.push({ id: Base.newId(), date, account_id: accountId, amount: moved, note, own: true });
    return moved;
  }

  /** Whether `add` of an amount on a balance gives numbers: in cents, one so large gives none. */
  const countable = (balance, amount) =>
    [Number(amount), Number(balance) + Number(amount)].every(x => Number.isFinite(Base.round2(x)));

  /**
   * A deposit or, below 0, a withdrawal from the form, checked: an amount which in cents
   * is not 0, and the account and the date as `add` checks them. Throws Rules.RuleError
   * and leaves the data as it was.
   * @param {{accountId:string, amount:any, date?:string, note?:string}} movement  an empty date is today
   * @returns {number} the movement booked, in the account's currency
   */
  function record(data, { accountId, amount, date = null, note = "" }) {
    _needAccount(data, accountId);
    if(!Base.isNumeric(amount) || !Base.round2(Number(amount))) throw new Rules.RuleError("warn_amount_zero");
    if(!countable(data.cash.find(c => c.id === accountId)?.amount || 0, amount)) {
      throw new Rules.RuleError("err_value_number", { field: Texts.tr(data, "field_amount_signed") });
    }
    return add(data, accountId, amount, note, date);
  }

  /**
   * The cash table: names, roles, currencies and balances. A changed balance goes to the
   * cash log as a correction with `note`. The log's amounts are in their account's
   * currency, so an account with a movement keeps it; one without may change it, and the
   * balance saved with that is not logged, as no money moved. A role a row gives is one the project can give (`roles`), a row
   * which keeps its role is not asked. A row with `delete` closes its
   * account as `close` does and is read no further: its balance has to be 0 as the wallet holds
   * it, not as the row says. A table names each account once: one which names an account twice
   * (a row to close it and another to change it, or two to change it) is refused, as it says two
   * things of one account. Every row is checked before any is saved. Throws Rules.RuleError and
   * leaves the data as it was.
   * @param {Array<{id:string, name:string, role:string, currency:string, amount:any, delete?:boolean}>} rows
   */
  function save(data, rows, note = "", on = null) {
    const date = Rules.date(data, on, "field_date");
    const currencies = Rates.currencies(data);
    const named = new Set();
    for(const r of rows) {
      if(named.has(r.id)) throw new Rules.RuleError("err_account_twice", { name: data.cash.find(c => c.id === r.id)?.name || String(r.id) });
      named.add(r.id);
    }
    const next = rows.map(r => {
      if(r.delete) return { gone: _closable(data, r.id) };
      const acc = _existing(data, r.id);
      const name = String(r.name ?? "").trim();
      const field = (key) => `${name || acc.id} · ${Texts.tr(data, key)}`;
      if(!ROLES.includes(r.role)) throw new Rules.RuleError("err_value_choice", { field: field("col_role") });
      if(r.role !== acc.role) Parts.needRole(data, r.role);
      if(!currencies.includes(r.currency)) throw new Rules.RuleError("err_value_choice", { field: field("col_currency") });
      const switched = r.currency !== (acc.currency || "EUR");
      if(switched && data.cash_log.some(l => l.account_id === acc.id)) {
        throw new Rules.RuleError("err_currency_logged", { name: name || acc.id });
      }
      if(!Base.isNumeric(r.amount ?? 0)) throw new Rules.RuleError("err_value_number", { field: field("col_amount") });
      const amount = Number(r.amount ?? 0), change = amount - Number(acc.amount);
      // in a new currency the balance is set, not moved to: only it has to be countable
      if(change && !(switched ? countable(0, amount) : countable(acc.amount, change))) {
        throw new Rules.RuleError("err_value_number", { field: field("col_amount") });
      }
      return { acc, name, role: r.role, currency: r.currency, amount, switched };
    });
    _drop(data, next.filter(r => r.gone).map(r => r.gone));
    for(const r of next) {
      if(r.gone) continue;
      const diff = r.amount - Number(r.acc.amount);
      Object.assign(r.acc, { name: r.name, role: r.role, currency: r.currency });
      if(r.switched) { if(diff) r.acc.amount = Base.round2(r.amount); }
      else if(Math.abs(diff) > 0.001) add(data, r.acc.id, diff, note, date);
    }
  }

  /**
   * A new account, the last of the list, with an id of its own. `name` is a text, not empty once its spaces are cut (a
   * number is no name); `role` one of the roles (`other` where none is given); `currency` one of the wallet's (the base currency where
   * none is given); `amount` a number, below 0 too, kept in cents, an empty one is 0. The opening balance is no
   * movement: nothing is noted in the cash log, as no money moved. The project must keep the parts the role needs. Throws
   * Rules.RuleError and leaves the data as it was.
   * @param {{name:any, role?:string, currency?:string, amount?:any}} fields
   * @returns {{id:string, name:string, role:string, currency:string, amount:number, in_plan:boolean, target_pct:number}} the account made,
   *   outside the plan of investing
   */
  function open(data, { name, role = "other", currency = Rates.base(data), amount = 0 }) {
    Parts.needRole(data, role);
    if(typeof name !== "string" || !name.trim()) throw new Rules.RuleError("warn_name_required");
    if(!ROLES.includes(role)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_role") });
    if(!Rates.currencies(data).includes(currency)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_currency") });
    const balance = Base.isBlank(amount) ? 0 : amount;
    if(!Base.isNumeric(balance) || !countable(0, balance)) throw new Rules.RuleError("err_value_number", { field: Texts.tr(data, "col_amount") });
    let id = Base.newId();
    while(data.cash.some(c => c.id === id)) id = Base.newId();
    const made = { id, name: name.trim(), role, currency, amount: Base.round2(Number(balance)), in_plan: false, target_pct: 0 };
    data.cash.push(made);
    return made;
  }

  /**
   * Closes an account: it leaves the list and the movements of the cash log which are its own go with it. Refused when there
   * is no such account and when its balance is not 0 in cents (the refusal says to bring it to 0 first). A wallet which
   * closes an account counts as one which never had it: what each role of the accounts holds is the sum of the accounts left,
   * and what asks for the account of a role (the plan, the prepayment pot) finds none. Throws Rules.RuleError and leaves the
   * data as it was.
   * @param {string} id
   */
  function close(data, id) {
    _drop(data, [_closable(data, id)]);
  }

  return { ROLES, roles, account, bookable, add, countable, record, save, open, close };
})();
