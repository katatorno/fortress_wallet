// scripts/core/wallet/categories.js
//
// The categories the app knows: which they are and in what order, the key of each one's
// name, the target, the purchase flag and the place in the plan of investing a wallet file with no `categories` key is given,
// whether instruments of it are sold (equities are only bought) and whether they have a unit
// (the metals do: shares and bonds are counted in pieces), and the metals the app knows, with
// the name the price service has each by and the units each can be held in (the one place which
// says how many of each go into the troy ounce the service gives the price of). A category a file
// holds beyond these is the wallet's own: its name is its id, its instruments are sold and have a unit.

const Categories = (() => {
  const KNOWN = [
    { id: "equities", name: "cat_equities", target_pct: 75, buy: true, sold: false, unit: false, help: "cat_help_equities" },
    { id: "metals", name: "cat_metals", target_pct: 15, buy: false, sold: true, unit: true, help: "cat_help_metals", list: true },
    { id: "bonds", name: "cat_bonds", target_pct: 10, buy: false, sold: true, unit: false, help: "cat_help_bonds" },
  ];
  // the units a metal can be held in: the unit, the key of its name and how many of it go into a troy ounce, which the price service
  // gives the price of. A gram is a troy ounce of 31.1034768 of them (480 grains of 0.06479891 g): the number is written here, once.
  const OUNCE_UNITS = Object.freeze([
    Object.freeze({ unit: "oz", name: "unit_troy_ounce", in_ounce: 1 }),
    Object.freeze({ unit: "g", name: "unit_gram", in_ounce: 31.1034768 }),
  ]);
  // the metals the app knows: the ticker, the key of the name, the currency and the unit of the price the service gives (dollars
  // for a troy ounce, the unit a metal is held in unless one chooses another), `service`, the name the price service knows the
  // metal by, and the units it can be held in
  const METALS = Object.freeze([
    Object.freeze({ ticker: "XAU", name: "metal_gold", currency: "USD", unit: "oz", service: "XAUUSD.FOREX", units: OUNCE_UNITS }),
    Object.freeze({ ticker: "XAG", name: "metal_silver", currency: "USD", unit: "oz", service: "XAGUSD.FOREX", units: OUNCE_UNITS }),
  ]);
  /** A metal as the app gives it out: a copy, with a copy of each unit. */
  const _copy = (m) => ({ ...m, units: m.units.map(u => ({ ...u })) });
  /** The known one with this id, or undefined; an id such as `toString` is not one. */
  const _known = (id) => KNOWN.find(c => c.id === id);

  /** The ids of the known categories, in their order. */
  const ids = Object.freeze(KNOWN.map(c => c.id));

  /** The key of the text which names a category, null for one the app does not know. */
  const nameKey = (id) => _known(id)?.name ?? null;

  /** The key of the sentence which says what a category is, null for one the app does not know. */
  const helpKey = (id) => _known(id)?.help ?? null;

  /** The `categories` of a wallet file which has none: every known category, with its target and `buy`, in the plan of investing. */
  const defaults = () => Object.fromEntries(KNOWN.map(c => [c.id, { target_pct: c.target_pct, buy: c.buy, in_plan: true }]));

  /** Whether instruments of a category are sold: of every category but those only bought. */
  const sells = (id) => _known(id)?.sold ?? true;

  /** Whether instruments of a category have a unit: of every category but those counted in pieces (the shares and the bonds). */
  const hasUnit = (id) => _known(id)?.unit ?? true;

  /** The metals the app knows for a category, each a new copy: those of the metals, none for another category. */
  const metalList = (id) => _known(id)?.list ? METALS.map(_copy) : [];

  /** The known metal with this ticker, a new copy, or undefined. */
  function metal(ticker) {
    const m = METALS.find(x => x.ticker === ticker);
    return m ? _copy(m) : undefined;
  }

  /**
   * How many units of an instrument go into what the price service gives the price of, the `quote_units` of an instrument which
   * is added: a metal of the list held in one of the units it has gives that unit's number in a troy ounce (31.1034768 for a
   * gram, 1 for the ounce), any other instrument, a metal of one's own or a unit the metal has not, 1.
   * @param {string} category
   * @param {string} ticker
   * @param {string} unit
   * @returns {number}
   */
  function quoteUnits(category, ticker, unit) {
    const m = _known(category)?.list ? METALS.find(x => x.ticker === ticker) : undefined;
    return m?.units.find(u => u.unit === unit)?.in_ounce ?? 1;
  }

  return { ids, nameKey, helpKey, defaults, sells, hasUnit, metalList, metal, quoteUnits };
})();
