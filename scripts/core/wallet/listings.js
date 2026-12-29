// scripts/core/wallet/listings.js
//
// The exchanges the app knows, in one table: the code the price service gives each (the end of a symbol, `NKE.US`), the
// key of its name for a person, the ending a broker writes after a ticker (XTB's `WEBN.DE`), the markets one writes before a
// ticker (`ETR:WEBN`) and the currency it quotes in. What turns a ticker into a symbol (`PriceHistory.symbolFor`), a symbol
// into the ticker of a broker's records (so that a paper found by a search and later imported from the broker is one
// instrument, `Xtb.tickerOf`), a search's rows into the ones worth showing (`Online.search`) and a name into a place to put an
// instrument in all read this table and no other. London is not in it: it quotes in pence, which the app cannot tell from pounds.

const Listings = (() => {
  // code, name (the key of its text), broker (the ending after a ticker, none where the broker has none), currency, markets
  const TABLE = Object.freeze([
    { code: "US", name: "listing_us", broker: "US", currency: "USD", markets: ["NYSE", "NASDAQ", "NYSEARCA", "AMEX", "BATS"] },
    { code: "WAR", name: "listing_war", broker: "PL", currency: "PLN", markets: ["WSE", "GPW"] },
    { code: "XETRA", name: "listing_xetra", broker: "DE", currency: "EUR", markets: ["ETR", "XETRA"] },
    { code: "F", name: "listing_f", broker: null, currency: "EUR", markets: [] },
    { code: "LS", name: "listing_ls", broker: "PT", currency: "EUR", markets: ["ELI"] },
    { code: "PA", name: "listing_pa", broker: "FR", currency: "EUR", markets: ["EPA"] },
    { code: "AS", name: "listing_as", broker: "NL", currency: "EUR", markets: ["AMS"] },
    { code: "MC", name: "listing_mc", broker: "ES", currency: "EUR", markets: [] },
    { code: "BR", name: "listing_br", broker: "BE", currency: "EUR", markets: [] },
    { code: "SW", name: "listing_sw", broker: "CH", currency: "CHF", markets: [] },
    { code: "VI", name: "listing_vi", broker: "AT", currency: "EUR", markets: [] },
    { code: "HE", name: "listing_he", broker: "FI", currency: "EUR", markets: [] },
    { code: "IR", name: "listing_ir", broker: "IE", currency: "EUR", markets: [] },
  ]);

  /** The exchanges, in the order of the table. */
  const rows = TABLE;

  /** The exchange of a code of the price service, or null. */
  const byCode = (code) => typeof code === "string" && TABLE.find(e => e.code === code) || null;

  /** The exchange a broker's ending after a ticker names, or null (an empty ending names none, and one with no ending of the broker's is no one's). */
  const byBroker = (ending) => typeof ending === "string" && ending !== "" && TABLE.find(e => e.broker === ending) || null;

  /** The exchange a market written before a ticker names, in capitals, or null. */
  const byMarket = (market) => typeof market === "string" && TABLE.find(e => e.markets.includes(market)) || null;

  /** The exchange of a symbol (the text after its last dot), or null for a text with none or one the table lacks. */
  function exchangeOf(symbol) {
    if(typeof symbol !== "string" || !symbol.includes(".")) return null;
    return byCode(symbol.slice(symbol.lastIndexOf(".") + 1));
  }

  /**
   * A symbol in its parts, for showing it: the code of the paper (before its last dot), the ending after it and the exchange of the table
   * which has that ending (null where the table lacks it); null for a text with no dot and for one with nothing on either side of it.
   * @param {*} symbol
   * @returns {?{code:string, ending:string, exchange:?object}}
   */
  function parts(symbol) {
    if(typeof symbol !== "string") return null;
    const dot = symbol.lastIndexOf(".");
    if(dot < 1 || dot === symbol.length - 1) return null;
    return { code: symbol.slice(0, dot), ending: symbol.slice(dot + 1), exchange: byCode(symbol.slice(dot + 1)) };
  }

  /**
   * The ticker as a broker writes it, of a symbol: the code before the dot and the exchange's ending of the broker (`PKN.WAR` is
   * `PKN.PL`, `WEBN.XETRA` is `WEBN.DE`, `NKE.US` is `NKE.US`); the symbol itself where the broker has no ending for the exchange
   * (`PKY1.F`); an empty text for a symbol of an exchange the table lacks, and for what is no symbol.
   * @param {*} symbol
   * @returns {string}
   */
  function brokerTicker(symbol) {
    const exchange = exchangeOf(symbol);
    if(!exchange) return "";
    return exchange.broker ? `${symbol.slice(0, symbol.lastIndexOf("."))}.${exchange.broker}` : symbol;
  }

  /**
   * The symbol of a ticker written as a broker writes it, by the ending alone (`PKN.PL` is `PKN.WAR`): what `brokerTicker` turns back
   * the other way; an empty text for a ticker with no dot, an empty code, an ending which is no broker's of the table, and what is no text.
   * @param {*} ticker
   * @returns {string}
   */
  function symbolOfBroker(ticker) {
    if(typeof ticker !== "string") return "";
    const dot = ticker.lastIndexOf(".");
    const exchange = dot > 0 ? byBroker(ticker.slice(dot + 1).toUpperCase()) : null;
    return exchange ? `${ticker.slice(0, dot).toUpperCase()}.${exchange.code}` : "";
  }

  return { rows, byCode, byBroker, byMarket, exchangeOf, parts, brokerTicker, symbolOfBroker };
})();
