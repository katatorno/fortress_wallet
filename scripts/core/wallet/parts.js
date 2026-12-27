// scripts/core/wallet/parts.js
//
// The parts a project keeps besides its categories: the cash accounts (`cash`: their movements too), the emergency fund
// (`emergency`: its accounts and their movements, its target and the monthly expenses) and the home with its loan (`loan`). A
// wallet file lists the ones it keeps in `parts`, in the app's order; a part which is not kept holds nothing, and what puts
// something into it is refused. Here are the parts the app knows, the one table which says which parts an account of a role needs,
// what a part holds (the one place every rule asks), the changes of the list, the home and the loan as a wallet which keeps none
// has them, and the refusal of a change while a part holds something.

const Parts = (() => {
  const KNOWN = [
    { id: "cash", name: "tab_cash", help: "part_cash_help", usual: true },
    { id: "emergency", name: "tab_emergency", help: "part_emergency_help", usual: true },
    { id: "loan", name: "tab_mortgage", help: "part_loan_help", usual: false },
  ];
  /** The known part with this id, or undefined; an id such as `toString` is not one. */
  const _known = (id) => KNOWN.find(p => p.id === id);

  /** The ids of the known parts, in the app's order. */
  const ids = Object.freeze(KNOWN.map(p => p.id));

  /**
   * The parts a project begun in the page keeps at first: the cash accounts and the emergency fund, and not the home and the loan,
   * which the first step offers as an option. A wallet made by `Start.fresh` without a list keeps all of them; this is what the page
   * begins with.
   */
  const usual = Object.freeze(KNOWN.filter(p => p.usual).map(p => p.id));

  /** The key of the text which names a part (the title of its tab), null for one the app does not know. */
  const nameKey = (id) => _known(id)?.name ?? null;

  /** The key of the sentence which says what a part gives, null for one the app does not know. */
  const helpKey = (id) => _known(id)?.help ?? null;

  /**
   * The one table of the roles of an account (`Cash.ROLES`) and the parts a project must keep for an account of the role to be in it,
   * in the app's order: the emergency fund's account needs the emergency fund, the prepayment pot and the home fund need the cash
   * accounts and the loan, any other account the cash accounts. An account belongs to every part its role needs: what a part holds,
   * which roles a project can give and which entries are refused all follow from it.
   */
  const roleNeeds = Object.freeze({
    emergency: Object.freeze(["emergency"]),
    prepay: Object.freeze(["cash", "loan"]),
    home: Object.freeze(["cash", "loan"]),
    other: Object.freeze(["cash"]),
  });

  /** The parts an account of a role needs; a role the table lacks (a file's, which the check of a file refuses) counts as the cash accounts'. */
  const _needsOf = (role) => Object.hasOwn(roleNeeds, role) ? roleNeeds[role] : roleNeeds.other;

  /** Whether an account belongs to a part: its role needs the part (`roleNeeds`). The accounts a part's tab shows are these. */
  const inPart = (account, id) => _needsOf(account.role).includes(id);

  /**
   * What a part holds, as `[place of the file, key of the text which says it, how many]`: one entry for each thing in the wallet which
   * belongs to the part and is not nothing. The one predicate for "holds something": the file check, `Start` and the refusals all read it.
   * An account belongs to the parts its role needs (`roleNeeds`) and so do its movements; a movement of an account the list lacks goes
   * with the cash accounts, as it always did.
   * @returns {Array<[string, string, number]>}
   */
  function _found(data, id) {
    const h = data.house, m = data.mortgage, s = data.settings;
    const amount = (value) => Number(value) ? 1 : 0;
    const mine = data.cash.filter(c => inPart(c, id)).map(c => c.id);
    const lost = (log) => !data.cash.some(c => c.id === log.account_id);
    const moved = data.cash_log.filter(l => mine.includes(l.account_id) || (id === "cash" && lost(l))).length;
    const all = {
      cash: [["cash", "part_found_accounts", mine.length], ["cash_log", "part_found_movements", moved]],
      emergency: [
        ["cash", "part_found_emergency", mine.length], ["cash_log", "part_found_movements", moved],
        ["settings.emergency_target", "part_found_target", amount(s.emergency_target)],
        ["settings.monthly_expenses", "part_found_expenses", amount(s.monthly_expenses)],
      ],
      loan: [
        ["cash", "part_found_saving", mine.length], ["cash_log", "part_found_movements", moved],
        ["house.purchase_price", "part_found_home", amount(h.purchase_price)], ["house.value", "part_found_home", amount(h.value)],
        ["house.deposit_paid", "part_found_home", amount(h.deposit_paid)],
        ["mortgage.amount", "part_found_loan", amount(m.amount)], ["mortgage.bank_payment", "part_found_loan", Base.isBlank(m.bank_payment) ? 0 : 1],
        ["mortgage.events", "part_found_events", m.events.length],
      ],
    };
    return (all[id] || []).filter(([, , count]) => count > 0);
  }

  /** The parts the project keeps, in the app's order. A wallet which names none keeps all. */
  const list = (data) => Array.isArray(data.parts) ? ids.filter(id => data.parts.includes(id)) : [...ids];

  /** Whether the project keeps a part. */
  const kept = (data, id) => list(data).includes(id);

  /**
   * Whether a part holds something: an account of a role which needs it or a movement of one, the emergency fund's target or the
   * monthly expenses, an amount of the home or of the loan, a payment of the contract, an event.
   */
  const holds = (data, id) => _found(data, id).length > 0;

  /** The places of the file where a part holds something, e.g. `cash`, `settings.emergency_target` or `mortgage.events`: what the check of a file names. */
  const places = (data, id) => _found(data, id).map(([place]) => place);

  /** The refusal of a part the app does not know. */
  const _unknown = (data) => new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_part") });

  /** The title of a part's tab, in the wallet's language: how a refusal names it. */
  const _label = (data, id) => Texts.tr(data, nameKey(id));

  /**
   * Refuses a change which puts something into a part the project does not keep (`err_part_off`, naming the part): the one check of
   * every entry into a part. Throws Rules.RuleError (`err_value_choice` for a part the app does not know) and changes nothing.
   * @param {object} data
   * @param {string} id
   */
  function need(data, id) {
    if(!ids.includes(id)) throw _unknown(data);
    if(!kept(data, id)) throw new Rules.RuleError("err_part_off", { part: _label(data, id) });
  }

  /**
   * Refuses an account of a role the project cannot have: the first part the role needs (`roleNeeds`) which the project does not
   * keep is named, as `need` does. Throws Rules.RuleError and changes nothing.
   * @param {object} data
   * @param {string} role  one of `Cash.ROLES`
   */
  function needRole(data, role) {
    for(const id of _needsOf(role)) need(data, id);
  }

  /** Whether the project keeps every part an account of the role needs: a role it can give. */
  const allows = (data, role) => _needsOf(role).every(id => kept(data, id));

  /** The refusal of a part which holds something and so cannot go: it names the part and what it holds, each kind of thing once. */
  function _holding(data, id) {
    const texts = new Map(_found(data, id).map(([, text, count]) => [text, count]));
    const what = [...texts].map(([text, count]) => Texts.tr(data, text, { count })).join(", ");
    return new Rules.RuleError("err_part_holds", { part: _label(data, id), what });
  }

  /**
   * The parts of a list in the app's order, whatever the order of the list, after the checks of a change which keeps exactly them:
   * a list, known parts, none twice, and none which leaves while it holds something. Throws Rules.RuleError and changes nothing.
   * @param {object} data
   * @param {any} wanted
   * @returns {string[]}
   */
  function chosen(data, wanted) {
    if(!Array.isArray(wanted)) throw _unknown(data);
    for(const [i, id] of wanted.entries()) {
      if(!ids.includes(id)) throw _unknown(data);
      if(wanted.indexOf(id) !== i) throw new Rules.RuleError("err_part_twice", { part: _label(data, id) });
    }
    for(const id of list(data)) if(!wanted.includes(id) && holds(data, id)) throw _holding(data, id);
    return ids.filter(id => wanted.includes(id));
  }

  /**
   * The home and the loan as a wallet which keeps no loan has them (and as a file which lacks the keys is given them), and the
   * list of parts a file which has none keeps: all. Fills in what is missing and changes nothing which is there; the home's value
   * is its price where a file gives none.
   * @param {object} data
   */
  function complete(data) {
    Base.setDefault(data, "parts", [...ids]);
    const h = Base.setDefault(data, "house", {});
    Base.setDefault(h, "purchase_price", 0);
    Base.setDefault(h, "value", h.purchase_price);
    Base.setDefault(h, "deposit_paid", 0);
    Base.setDefault(h, "deposit_date", null);
    Base.setDefault(h, "deed_date", null);
    const m = Base.setDefault(data, "mortgage", {});
    Base.setDefault(m, "amount", 0);
    Base.setDefault(m, "rate_pct", 0);
    Base.setDefault(m, "term_months", 360);
    Base.setDefault(m, "first_payment_date", null);
    Base.setDefault(m, "bank_payment", null);
    Base.setDefault(m, "prepayment_fee_pct", 1);
    Base.setDefault(m, "fixed_months", null);
    Base.setDefault(m, "variable_rate_pct", null);
    Base.setDefault(m, "variable_fee_pct", null);
    Base.setDefault(m, "default_mode", "reduce_term");
    Base.setDefault(m, "events", []);
  }

  /** Makes the list of the parts kept `next` (checked, in the app's order); a loan which leaves gives the home and the loan back to what a new wallet has. */
  function _apply(data, next) {
    const leaving = list(data).filter(id => !next.includes(id));
    data.parts = next;
    if(leaving.includes("loan")) {
      data.house = {};
      data.mortgage = {};
      complete(data);
    }
  }

  /**
   * Brings a part into the project, as the last of the parts the project keeps in the app's order. A part which is kept already
   * changes nothing. Throws Rules.RuleError (`err_value_choice`) for a part the app does not know and changes nothing.
   * @param {object} data
   * @param {string} id
   * @returns {boolean} whether the wallet changed
   */
  function add(data, id) {
    if(!ids.includes(id)) throw _unknown(data);
    if(kept(data, id)) return false;
    _apply(data, ids.filter(x => x === id || kept(data, x)));
    return true;
  }

  /**
   * Takes a part out of the project, only while it holds nothing: the refusal (`err_part_holds`) names the part and what it holds. A
   * loan which leaves gives the home and the loan back to what a new wallet has: the fields which hold nothing go with it. A part
   * which is not kept changes nothing. Throws Rules.RuleError (`err_value_choice` for one the app does not know) and changes nothing.
   * @param {object} data
   * @param {string} id
   * @returns {boolean} whether the wallet changed
   */
  function remove(data, id) {
    if(!ids.includes(id)) throw _unknown(data);
    if(!kept(data, id)) return false;
    _apply(data, chosen(data, list(data).filter(x => x !== id)));
    return true;
  }

  /**
   * Makes the parts the project keeps exactly those of a list (known ones, any order, none twice; all of them without a list, none
   * with an empty one). A part which leaves must hold nothing. The list the wallet has already changes nothing. Throws Rules.RuleError
   * (`err_value_choice` for anything but a list and a part the app does not know, `err_part_twice`, `err_part_holds`) and changes nothing.
   * @param {object} data
   * @param {string[]} [wanted]
   * @returns {boolean} whether the wallet changed
   */
  function keep(data, wanted = ids) {
    const next = chosen(data, wanted);
    if(next.join() === list(data).join()) return false;
    _apply(data, next);
    return true;
  }

  return { ids, usual, nameKey, helpKey, roleNeeds, inPart, list, kept, holds, places, need, needRole, allows, chosen, complete, add, remove, keep };
})();
