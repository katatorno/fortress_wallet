// scripts/core/wallet/purchases.js
//
// A purchase in one step: the paper (one the wallet holds, or a new one, which comes with its symbol and its currency from a
// search), the currency it is quoted in where the wallet has no rate for it yet, the transaction, and the account the money
// comes from, all together or none. The steps are those of `Rates.add`, `Instruments.add` and `Transactions.record` (which
// books the account, `Cash.add`): what each refuses is refused here, and the first refusal of any leaves the wallet as it was, to
// the byte.

const Purchases = (() => {
  /** The paper's name as a refusal names it: a held one's, or the name typed of a new one. */
  const _named = (data, paper) => typeof paper === "string"
    ? String(data.assets.find(a => a.id === paper)?.name ?? "") : String(paper?.name ?? "").trim();

  /**
   * The unit price the purchase is made at, in the currency it is given in: the price given, or the amount paid over the quantity
   * (to twelve significant digits, so that a third is not a long tail), exactly one of the two and above 0.
   * @returns {number}
   */
  function _price(data, { quantity, price, amount }) {
    const priced = !Base.isBlank(price), paid = !Base.isBlank(amount);
    if(priced === paid) throw new Rules.RuleError("warn_purchase_price_or_amount");
    const given = Rules.number(data, priced ? price : amount, priced ? "field_unit_price" : "col_amount");
    if(!(given > 0)) throw new Rules.RuleError("warn_purchase_above_zero");
    if(priced) return given;
    // the quantity is the transaction's to refuse, but an amount cannot be divided by one which is none
    if(!Base.isNumeric(quantity) || !Number(quantity)) throw new Rules.RuleError("warn_quantity_zero");
    if(Number(quantity) < 0) throw new Rules.RuleError("warn_quantity_positive");
    return Number((given / Number(quantity)).toPrecision(12));
  }

  /**
   * The instrument of a new paper which the wallet has already (a paper is not held twice): of a metal of the list, the one
   * instrument of its category with its ticker, its unit and its currency (gold held in grams and gold held in ounces are two,
   * of one symbol; no unit is `pcs`, as `Instruments.add` keeps it); of any other paper, the one with its symbol and its currency,
   * where the paper has a symbol. Else undefined, also where there are two.
   */
  function _held(data, category, paper, symbol, currency) {
    const ticker = String(paper.ticker ?? "");
    const same = Categories.metalList(category).some(m => m.ticker === ticker)
      ? data.assets.filter(a => a.category === category && a.ticker === ticker && a.unit === String(paper.unit || "pcs") && a.currency === currency)
      : symbol ? data.assets.filter(a => a.category === category && a.price_symbol === symbol && a.currency === currency) : [];
    return same.length === 1 ? same[0] : undefined;
  }

  /**
   * The paper the purchase is of, in `data`: a held one by its id; or a new one `{name, ticker, symbol, currency, bucket, unit}`, which is
   * the instrument the wallet holds already where there is exactly one of its category with its symbol and currency (a metal of the
   * list: with its ticker, unit and currency), else a new instrument
   * (`Instruments.add`, priced at the day of the purchase), in a currency the wallet lacks only with a `rate`, which adds the currency
   * first (`Rates.add`), else refused, saying which currency lacks.
   * @returns {{asset: object, added: boolean, currency: ?string, buckets: string[]}}
   */
  function _paper(data, paper, rate, day) {
    if(typeof paper === "string") {
      const asset = data.assets.find(a => a.id === paper);
      if(!asset) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
      return { asset, added: false, currency: null, buckets: [] };
    }
    if(!paper || typeof paper !== "object") throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "field_instrument") });
    const category = data.buckets[paper.bucket]?.category;
    if(!category) throw new Rules.RuleError("warn_bucket_required");
    const symbol = paper.symbol === undefined ? undefined : paper.symbol === null ? "" : String(paper.symbol).trim().toUpperCase();
    const currency = typeof paper.currency === "string" ? paper.currency.trim().toUpperCase() : paper.currency;
    const same = _held(data, category, paper, symbol ?? PriceHistory.symbolFor(paper.ticker), currency);
    if(same) return { asset: same, added: false, currency: null, buckets: [] };
    let made = null;
    if(!Rates.currencies(data).includes(currency)) {
      if(!Rates.isCode(currency)) throw new Rules.RuleError("err_value_choice", { field: Texts.tr(data, "col_currency") });
      if(Base.isBlank(rate)) throw new Rules.RuleError("err_purchase_rate_needed", { currency: String(paper.currency ?? "") });
      made = Rates.add(data, currency, rate);
    }
    const buckets = Instruments.add(data, { name: paper.name, ticker: paper.ticker, bucket: paper.bucket, currency: made ?? currency,
      unit: paper.unit, price_symbol: symbol }, day);
    return { asset: data.assets.at(-1), added: true, currency: made, buckets };
  }

  /** The steps, on the wallet they are given: what `record` runs once on a copy, to refuse, and once on the wallet. */
  function _steps(data, spec, today) {
    const { paper, quantity, fee, from, rate, note = "" } = spec;
    const day = Rules.pastDay(data, spec.date, "field_date", today, _named(data, paper)) || today;
    const unit = _paper(data, paper, rate, day);
    const price = _price(data, spec);
    const booked = Transactions.record(data, { assetId: unit.asset.id, type: "buy", quantity, price, fee: Base.isBlank(fee) ? 0 : fee,
      date: day, note, currency: spec.currency, source: from });
    return { assetId: unit.asset.id, name: unit.asset.name, added: unit.added, currency: unit.currency, buckets: unit.buckets, booked, price, day };
  }

  /**
   * Records a purchase. `paper` is the id of an instrument the wallet holds, or a new one, `{name, ticker, symbol, currency, bucket, unit}`
   * (`symbol`, `ticker` and `unit` as `Instruments.add` takes them: the symbol given wins, even an empty one; none given is the ticker's; a unit
   * matters for a metal, gold held in grams is counted in the ounces of its quotation, and is another instrument than gold held in ounces). Of
   * a new paper the wallet already holds (one instrument of the bucket's category with its symbol and currency) no second instrument
   * is made. A new paper in a currency the wallet has no rate for needs `rate` (units per 1 EUR), which adds the currency; a `rate` for
   * one the wallet has is not read. `date` is a day no later than `on` (today by default), empty is that day; `quantity` is above 0;
   * exactly one of `price` (of one unit) and `amount` (paid for the quantity, the fee not in it) is given and above 0, in `currency`
   * (one of the wallet's, empty is the instrument's own); `fee` is 0 or more in the base currency, empty is 0; `from` is the id of the
   * account the money comes from, or none for money from outside the app: the account loses the quantity times the price plus the fee,
   * at the rates of the day (`Transactions.record`). A refusal is a `Rules.RuleError`; the steps are run on a copy first, so that
   * whichever step refuses, the wallet is left as it was: no instrument, currency, transaction, movement or changed share of a bucket.
   * @param {object} data
   * @param {{paper:(string|object), date?:string, quantity:any, price?:any, amount?:any, currency?:string, fee?:any, from?:?string,
   *   rate?:any, note?:string}} spec
   * @param {?string} [on]  the day which is today
   * @returns {{assetId:string, name:string, added:boolean, currency:?string, buckets:string[], booked:number, price:number, day:string}}
   *   `added` when a new instrument was made, `currency` the code of the one added, `buckets` those whose shares were recalculated,
   *   `booked` the movement of the account in its currency (below 0), `price` of one unit in `currency`
   */
  function record(data, spec, on = null) {
    const today = Rules.date(data, on, "field_date") || Dates.today();
    _steps(JSON.parse(JSON.stringify(data)), spec, today);
    return _steps(data, spec, today);
  }

  return { record };
})();
