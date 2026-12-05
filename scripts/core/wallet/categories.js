// scripts/core/wallet/categories.js
//
// The categories the app knows: which they are and in what order, the key of each one's
// name, the target and the purchase flag a wallet file with no `categories` key is given,
// and whether instruments of it are sold (equities are only bought). A category a file
// holds beyond these is the wallet's own: its name is its id and its instruments are sold.

const Categories = (() => {
  const KNOWN = [
    { id: "equities", name: "cat_equities", target_pct: 75, buy: true, sold: false, help: "cat_help_equities" },
    { id: "metals", name: "cat_metals", target_pct: 15, buy: false, sold: true, help: "cat_help_metals" },
    { id: "bonds", name: "cat_bonds", target_pct: 10, buy: false, sold: true, help: "cat_help_bonds" },
  ];
  /** The known one with this id, or undefined; an id such as `toString` is not one. */
  const _known = (id) => KNOWN.find(c => c.id === id);

  /** The ids of the known categories, in their order. */
  const ids = Object.freeze(KNOWN.map(c => c.id));

  /** The key of the text which names a category, null for one the app does not know. */
  const nameKey = (id) => _known(id)?.name ?? null;

  /** The key of the sentence which says what a category is, null for one the app does not know. */
  const helpKey = (id) => _known(id)?.help ?? null;

  /** The `categories` of a wallet file which has none: every known category, with its target and `buy`. */
  const defaults = () => Object.fromEntries(KNOWN.map(c => [c.id, { target_pct: c.target_pct, buy: c.buy }]));

  /** Whether instruments of a category are sold: of every category but those only bought. */
  const sells = (id) => _known(id)?.sold ?? true;

  return { ids, nameKey, helpKey, defaults, sells };
})();
