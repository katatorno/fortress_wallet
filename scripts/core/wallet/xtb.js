// scripts/core/wallet/xtb.js
//
// The import of an XTB account export: the records its sheets hold (`Xlsx` reads the file), and what putting them
// into a wallet does: a transaction per lot bought and sold, the account's cash with its log, the prices paid as
// price points and the broker's current prices. Every instrument it adds goes among the equities, the ETF of a bond fund too;
// one the wallet has already stays where it lies. Of the account's cash operations only the deposits are money from outside
// (`own`): a purchase, a sale, a dividend, interest and a tax are inside the account and put nothing into the wallet. Importing
// again replaces what an earlier import brought in. A refusal is a `Rules.RuleError`, checked before anything of the wallet is changed.

const Xtb = (() => {
  /** The note of a transaction an import brought in; `PriceHistory` takes the prices paid in them for the broker's. */
  const NOTE = "XTB";
  const ACCOUNT = "xtb";           // the cash account of the broker
  // The types of the broker's cash operations which are money from outside: those of an export the owner's file showed that put money in or
  // take it out. A withdrawal's type is not among them, as no file has shown its name; a type not listed is a movement inside the account.
  const OUTSIDE = ["Deposit"];

  // XTB ticker → the instrument it is in the wallet, and its symbol at the price service
  const KNOWN = {
    "WEBN.DE": { id: "webg", symbol: "WEBN.XETRA" },
    "ZPRS.DE": { id: "wosc", symbol: "ZPRS.XETRA" },
    "EMXC.DE": { id: "emxc", symbol: "EMXC.XETRA" },
    "VWCG.DE": { id: "vwcg", symbol: "VWCG.XETRA" },
    "CNYA.DE": { id: "cnya", symbol: "36BZ.XETRA" },
    "2B77.DE": { id: "aging", symbol: "2B77.XETRA" },
    "NKE.US": { id: "nke", symbol: "NKE.US" },
    "GPC.US": { id: "gpc", symbol: "GPC.US" },
    "GALP.PT": { id: "galp", symbol: "GALP.LS" },
  };
  // the currency of a market, by the ticker's ending; a market not named here is refused rather than
  // guessed (London, for one, quotes in pence)
  const MARKETS = {
    US: "USD", PL: "PLN", CH: "CHF", DK: "DKK", SE: "SEK", NO: "NOK",
    DE: "EUR", FR: "EUR", NL: "EUR", BE: "EUR", PT: "EUR", ES: "EUR", IT: "EUR", FI: "EUR", IE: "EUR", AT: "EUR",
  };

  /** The symbol at the price service which the import's table gives a broker's ticker, or an empty text for one it does not list. */
  const symbolOf = (ticker) => typeof ticker === "string" && Object.hasOwn(KNOWN, ticker) ? KNOWN[ticker].symbol : "";

  /**
   * The rows of the import's table, each the broker's `ticker`, the `id` of the instrument of a wallet which has one and its `symbol`
   * at the price service: what a test goes through, so that it names none by hand.
   * @returns {Array<{ticker: string, id: string, symbol: string}>}
   */
  const listed = () => Object.entries(KNOWN).map(([ticker, k]) => ({ ticker, id: k.id, symbol: k.symbol }));

  /**
   * The ticker as the broker writes it, of a symbol at the price service: where the import's table lists the symbol, the ticker it
   * stands for (`36BZ.XETRA` is `CNYA.DE`), else the ending the broker writes for the symbol's exchange (`Listings.brokerTicker`:
   * `PKN.WAR` is `PKN.PL`). An empty text for a symbol of an exchange the table lacks, and for what is no symbol. A paper added by
   * a search is given this ticker, so that the broker's export finds it, the one instrument.
   * @param {*} symbol
   * @returns {string}
   */
  function tickerOf(symbol) {
    const listed = Object.entries(KNOWN).find(([, k]) => k.symbol === symbol);
    return listed ? listed[0] : Listings.brokerTicker(symbol);
  }

  /**
   * The one of `assets` which holds the symbol a broker's ticker stands for, in the currency of that market, when there is exactly
   * one: the broker's `PKN.PL` is the instrument whose symbol is `PKN.WAR` and whose currency is PLN, whatever ticker it was written
   * with; a ticker of the import's table stands for the symbol the table gives it (`CNYA.DE` for `36BZ.XETRA`). Undefined for a
   * ticker which stands for no symbol, and for none or more than one such instrument.
   */
  function _bySymbol(assets, ticker) {
    const symbol = symbolOf(ticker) || Listings.symbolOfBroker(ticker);
    if(!symbol) return undefined;
    const currency = Listings.exchangeOf(symbol).currency;
    const same = assets.filter(a => a.price_symbol === symbol && a.currency === currency);
    return same.length === 1 ? same[0].id : undefined;
  }

  /**
   * The instrument of the wallet each ticker of an export is, as a map from the ticker to the id, the same whatever order the
   * tickers come in: first the instrument the import's table names by its id (where the wallet has one of that id), else the one
   * with that ticker, then, among the instruments no ticker of the export has been given so far, the one which holds the symbol
   * the ticker stands for (`_bySymbol`), when no other ticker of the export stands for it too. A ticker with none is not in the map:
   * it is a new instrument.
   * @returns {Map<string, string>}
   */
  function _instrumentsOf(work, tickers) {
    const ids = new Map();
    for(const ticker of tickers) {
      const row = Object.hasOwn(KNOWN, ticker) ? KNOWN[ticker] : null;
      const id = work.assets.find(a => a.id === row?.id)?.id ?? work.assets.find(a => a.ticker === ticker)?.id;
      if(id) ids.set(ticker, id);
    }
    const free = work.assets.filter(a => ![...ids.values()].includes(a.id));
    const wanted = new Map();
    for(const ticker of tickers.filter(t => !ids.has(t))) {
      const id = _bySymbol(free, ticker);
      if(id) wanted.set(id, [...(wanted.get(id) ?? []), ticker]);
    }
    for(const [id, stand] of wanted) if(stand.length === 1) ids.set(stand[0], id);
    return ids;
  }

  /** A day from the number a sheet holds it as (days since 1899-12-30). */
  const _serial = (x) => new Date(Math.round((Number(x) - 25569) * 864e5)).toISOString().slice(0, 10);
  const _after = (rows, head) => rows.slice(rows.findIndex(r => r.A === head) + 1);

  /**
   * The currency a ticker is quoted in, by its market (the ending after the last dot). Throws Rules.RuleError for a
   * market it does not know.
   */
  function currencyOf(ticker) {
    const market = String(ticker).split(".").pop();
    if(!Object.hasOwn(MARKETS, market)) throw new Rules.RuleError("err_xtb_market", { ticker, market });
    return MARKETS[market];
  }

  /** A new instrument's id from its ticker: letters and digits, never empty nor a reserved name. */
  const _idOf = (ticker) => {
    const id = String(ticker).toLowerCase().replace(/[^a-z0-9]/g, "");
    return !id || Base.isReserved(id) ? `x${id}` : id;
  };

  /**
   * The export as plain records, from the sheets `Xlsx.read` gives. `lots` are the open positions (`id`, `ticker`,
   * `side`, `volume`, `openPrice`, `openDate`, the broker's current `price`), `closed` those which were closed
   * (`id`, `name`, `ticker`, `side`, `volume`, `openPrice`, `openDate`, `closePrice`, `closeDate`, `comment`), `cash`
   * the account's operations (`type`, `ticker`, `date`, `amount`, `id`, `comment`), `names` the name of each ticker
   * and `date` the day of the report. Throws Rules.RuleError for sheets which are no XTB export, and for a position
   * which was not bought.
   * @param {Object<string, Array<Object<string,string>>>} sheets
   * @returns {{lots:object[], closed:object[], cash:object[], names:Object<string,string>, date:string}}
   */
  function read(sheets) {
    const sheet = (name) => {
      const rows = sheets && Object.hasOwn(sheets, name) ? sheets[name] : null;
      if(!Array.isArray(rows)) throw new Rules.RuleError("err_xtb_sheets");
      return rows;
    };
    let x;
    try {
      const openRows = _after(sheet("Open Positions"), "Product");
      // a lot has a side; the summary row of a ticker has none (the sheet's two header rows are skipped)
      const lots = openRows.filter(r => r.E === "BUY" || r.E === "SELL").map(r => ({
        id: String(Number(r.B)), ticker: r.C, side: r.E, volume: Number(r.F), openPrice: Number(r.I), openDate: _serial(r.J),
        price: Number(r.H),
      }));
      const names = Object.fromEntries(openRows.filter(r => !r.E && r.C && r.C !== "Ticker").map(r => [r.C, r.B]));
      const closed = _after(sheet("Closed Positions"), "Instrument").filter(r => r.B).map((r, i) => ({
        id: `${Number(r.X)}-${i}`, name: r.A, ticker: r.B, side: r.D, volume: Number(r.E), openPrice: Number(r.F),
        openDate: _serial(r.G), closePrice: Number(r.H), closeDate: _serial(r.I), comment: r.Y || "",
      }));
      const cash = _after(sheet("Cash Operations"), "Type").filter(r => r.A && r.A !== "Total").map(r => ({
        type: r.A, ticker: r.C || "", date: _serial(r.E), amount: Number(r.F), id: String(Number(r.G)), comment: r.H || "",
      }));
      const report = sheet("Open Positions").find(r => r.A === "Data as of report generated");
      for(const c of closed) names[c.ticker] ??= c.name;
      x = { lots, closed, cash, names, date: _serial(report.B) };
    }
    catch(e) {
      // rows which are not an XTB export's make no records
      if(e instanceof Rules.RuleError) throw e;
      throw new Rules.RuleError("err_xtb_sheets");
    }
    const odd = [...x.lots, ...x.closed].filter(l => l.side !== "BUY");
    if(odd.length) throw new Rules.RuleError("err_xtb_side", { sides: [...new Set(odd.map(l => l.side))].join(", ") });
    return x;
  }

  /**
   * What an import does, or would do, to a wallet: `rows` one for each ticker of the export (`id` and `name` of its
   * instrument, `added` when the wallet had none, its `category`, `bucket` and `currency`, the quantity the wallet
   * holds `before` this import, whatever brought it (an opening quantity, its own transactions, an earlier import),
   * `now` the quantity after it, and the `price` the wallet has of it), `first` the
   * first day of the cash operations and transactions, `cash` the balance of the broker's account, `operations`
   * the number of cash operations of the export, `transactions` those of the wallet after the import, and `part` the part the import
   * brings into the project because the broker's account is cash (`"cash"`, where the project did not keep it), or null.
   * @typedef {{rows:Array<{ticker:string, id:string, name:string, added:boolean, category:string, bucket:string,
   *   currency:string, before:number, now:number, price:number}>, first:string, cash:number, operations:number,
   *   transactions:number, part:?string}} Imported
   */

  /**
   * Makes the import on a copy of what it changes, so that a refusal leaves the wallet as it was: the refusals are
   * all met on the way, the copy is what an import leaves.
   * @returns {{result:Imported, work:object}}
   */
  function _import(data, x, buckets) {
    // the export's amounts are in euros
    const currency = data.cash.find(c => c.id === ACCOUNT)?.currency || "EUR";
    if(currency !== "EUR") throw new Rules.RuleError("err_xtb_account_currency", { currency });
    const work = {
      ...data,
      assets: data.assets.map(a => ({ ...a })),
      transactions: data.transactions.filter(t => !t.id.startsWith(Transactions.IMPORTED)),
      cash: data.cash.map(c => ({ ...c })),
      cash_log: data.cash_log.filter(l => !l.id.startsWith(Transactions.IMPORTED)),
      prices: Object.fromEntries(Object.entries(data.prices).map(([id, days]) => [id, { ...days }])),
    };
    // shares brought over from another broker carry their old cost, a gift its token price:
    // neither says what the instrument was worth that day
    const marketPrice = (lot, price) => !/Transfer/i.test(lot.comment || "") && price >= 0.01;

    const holding = Transactions.quantities(data); // what the wallet holds before the import, whatever brought it
    const tickers = [...new Set([...x.lots, ...x.closed].map(l => l.ticker))];
    const rows = [], ids = _instrumentsOf(work, tickers);
    for(const ticker of tickers) {
      const known = KNOWN[ticker];
      const id = ids.get(ticker) ?? known?.id ?? _idOf(ticker);
      let asset = work.assets.find(a => a.id === id);
      const added = !asset;
      const held = x.lots.filter(l => l.ticker === ticker);
      const gone = x.closed.filter(l => l.ticker === ticker);
      if(added) {
        // every instrument an import adds is a share: an ETF which holds bonds is traded and priced as one, and the app keeps no list of such funds
        const category = "equities";
        const own = Buckets.of(work, category);
        if(!own.length) throw new Rules.RuleError("err_xtb_no_bucket", { ticker, category: Texts.categoryLabel(data, category) });
        const chosen = buckets && Object.hasOwn(buckets, ticker) ? buckets[ticker] : null;
        if(chosen && !own.includes(chosen)) {
          throw new Rules.RuleError("err_xtb_bucket", { ticker, bucket: chosen, category: Texts.categoryLabel(data, category) });
        }
        asset = WalletFile.instrument({ id, name: x.names[ticker], category, bucket: chosen || own[own.length - 1],
          currency: currencyOf(ticker), price_symbol: known?.symbol || "" });
        work.assets.push(asset);
      }
      if(asset.currency !== currencyOf(ticker)) throw new Rules.RuleError("err_xtb_instrument_currency", { ticker, currency: asset.currency });
      const before = added ? 0 : holding[id];
      Object.assign(asset, { ticker, opening_quantity: 0, price_symbol: asset.price_symbol || known?.symbol || "" });

      const trade = (lotId, type, date, quantity, price, note) =>
        work.transactions.push({ id: `${Transactions.IMPORTED}${lotId}-${type}`, date, asset_id: id, type, quantity, price, currency: null, fee: 0, note });
      for(const l of held) {
        trade(l.id, "buy", l.openDate, l.volume, l.openPrice, NOTE);
        if(marketPrice(l, l.openPrice)) WalletHistory.addPrice(work, id, l.openDate, null, l.openPrice, true);
      }
      for(const l of gone) {
        trade(l.id, "buy", l.openDate, l.volume, l.openPrice, /Transfer/i.test(l.comment) ? Transactions.TRANSFERRED : NOTE);
        trade(l.id, "sell", l.closeDate, l.volume, l.closePrice, NOTE);
        if(marketPrice(l, l.openPrice)) WalletHistory.addPrice(work, id, l.openDate, null, l.openPrice, true);
        WalletHistory.addPrice(work, id, l.closeDate, null, l.closePrice, true);
      }
      if(held.length) {
        asset.price = held[0].price;
        asset.price_updated = x.date;
        WalletHistory.addPrice(work, id, x.date, null, held[0].price, true);
      }
      else {
        const last = [...gone].sort((a, b) => a.closeDate.localeCompare(b.closeDate)).at(-1);
        asset.price = last.closePrice;
        asset.price_updated = last.closeDate;
      }
      const now = Transactions.quantities(work)[id];
      const expected = held.reduce((s, l) => s + l.volume, 0);
      if(Math.abs(now - expected) > 1e-6) {
        const units = (n) => Texts.num(data, n, Math.abs(n - Math.round(n)) < 5e-5 ? 0 : 4);
        throw new Rules.RuleError("err_xtb_quantity", { name: asset.name, ticker, now: units(now), expected: units(expected) });
      }
      rows.push({ ticker, id, name: asset.name, added, category: asset.category, bucket: asset.bucket, currency: asset.currency,
        before, now: Math.round(now * 1e4) / 1e4, price: asset.price });
    }

    // the account's money: the broker's account is cash, so a project which does not keep the cash accounts comes to keep them
    const brings = !Parts.kept(data, "cash");
    if(brings) Parts.add(work, "cash");
    let account = work.cash.find(c => c.id === ACCOUNT);
    if(!account) {
      account = { id: ACCOUNT, name: "XTB", role: "other", currency: "EUR", amount: 0, in_plan: false, target_pct: 0 }; // outside the plan of investing, as a new account is
      work.cash.push(account);
    }
    for(const c of x.cash) {
      work.cash_log.push({ id: `${Transactions.IMPORTED}${c.id}`, date: c.date, account_id: ACCOUNT, amount: c.amount,
        note: c.ticker ? `${c.type}: ${c.ticker}` : c.type, own: OUTSIDE.includes(c.type) });
    }
    work.cash_log.sort((a, b) => a.date.localeCompare(b.date));
    account.amount = Base.round2(x.cash.reduce((s, c) => s + c.amount, 0));
    work.transactions.sort((a, b) => a.date.localeCompare(b.date));
    const first = [...x.cash.map(c => c.date), ...work.transactions.map(t => t.date)].sort()[0];
    // what the import leaves must open: an instrument in a currency with no rate, for one, would not
    const found = WalletFile.check(work);
    if(found.length) throw new Rules.RuleError("err_xtb_result", { problems: WalletFile.problemList(found) });
    return { result: { rows, first, cash: account.amount, operations: x.cash.length, transactions: work.transactions.length, part: brings ? "cash" : null }, work };
  }

  /**
   * Puts an export into the wallet: replaces what an earlier import brought in (transactions and cash operations whose
   * ids start with `xtb-`), sets the opening quantity of every instrument of the export to 0, as it holds all of its
   * lots, adds the instruments the wallet lacks (each among the equities, whatever its ticker, in the bucket of the equities chosen for
   * it or the last; one the wallet has already, by id, by ticker or, where its ticker names none, by the one instrument which holds its symbol in the currency
   * of its market (`_bySymbol`), is left in its bucket, whatever its category), and puts the account's
   * cash and its log in (the account is cash: a project which does
   * not keep the cash accounts comes to keep them, and the result says so). Everything is checked
   * before anything is changed: it throws Rules.RuleError and leaves the wallet as it was when the account is
   * kept in another currency than euros, a ticker's market is not known, the wallet has no bucket of the equities for a new instrument
   * (or `buckets` gives it one which is not one of them), an instrument is held in another currency than its market's,
   * the quantity held after the import is not the export's, or the wallet it leaves would not open.
   * @param {object} data  the wallet
   * @param {object} x  `read`'s records
   * @param {Object<string,string>} [buckets]  the bucket of the equities of a ticker whose instrument the wallet does not have yet;
   *   the last bucket of the equities where a ticker has none
   * @returns {Imported}
   */
  function apply(data, x, buckets = {}) {
    const { result, work } = _import(data, x, buckets);
    Object.assign(data, { assets: work.assets, transactions: work.transactions, cash: work.cash, cash_log: work.cash_log,
      prices: work.prices, parts: work.parts });
    return result;
  }

  /**
   * What `apply` would give, and the refusal it would make, with the wallet left as it is.
   * @returns {Imported}
   */
  const preview = (data, x, buckets = {}) => _import(data, x, buckets).result;

  return { read, apply, preview, currencyOf, symbolOf, tickerOf, listed, NOTE };
})();
