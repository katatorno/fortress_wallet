// .tests/listings.test.cjs
//
// The one table of the exchanges the app knows (scripts/core/wallet/listings.js): each row against a table written out by hand here, what
// a symbol comes to as a broker's ticker and back, and the agreement of the table with the other places which write an exchange down: the
// symbol of a ticker (`PriceHistory.symbolFor`), the currencies of the broker's markets (`Xtb.currencyOf`), the texts of the names.
// Run: tonka test fortress_wallet   (or: node .tests/listings.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { loadCore, APP } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");

const core = loadCore();
const { I18N, Listings, PriceHistory, Xtb } = core;

// code, the broker's ending (null for none), the currency: written out by hand, from the exchanges' own facts
const BY_HAND = [["US", "US", "USD"], ["WAR", "PL", "PLN"], ["XETRA", "DE", "EUR"], ["F", null, "EUR"], ["LS", "PT", "EUR"], ["PA", "FR", "EUR"], ["AS", "NL", "EUR"],
  ["MC", "ES", "EUR"], ["BR", "BE", "EUR"], ["SW", "CH", "CHF"], ["VI", "AT", "EUR"], ["HE", "FI", "EUR"], ["IR", "IE", "EUR"]];

// ---------------------------------------------------------------- the table
{
  const rows = Listings.rows;
  ok("the table holds the thirteen exchanges, each with its broker's ending and currency, as written out here, in that order",
    JSON.stringify(rows.map(r => [r.code, r.broker, r.currency])) === JSON.stringify(BY_HAND));
  ok("no code and no ending of a broker is in it twice", new Set(rows.map(r => r.code)).size === rows.length
    && new Set(rows.filter(r => r.broker).map(r => r.broker)).size === rows.filter(r => r.broker).length);
  ok("London, which quotes in pence, is not in it, and neither is a currency exchange or a crypto one", ["LSE", "L", "CC", "FOREX", "COMM", "INDX", "MONEY"].every(c => Listings.byCode(c) === null));
  ok("a row cannot be changed by the one who reads it", Object.isFrozen(rows) && (() => { try { rows.push({}); } catch { /* frozen */ } return rows.length === BY_HAND.length; })());
  ok("an exchange is found by its code, and by nothing which is not a text", Listings.byCode("WAR")?.currency === "PLN" && Listings.byCode("war") === null
    && [undefined, null, 5, {}, ""].every(v => Listings.byCode(v) === null));
  ok("by a broker's ending: PL is Warsaw, and an empty one or one which is none of the broker's is no exchange", Listings.byBroker("PL")?.code === "WAR" && Listings.byBroker("DE")?.code === "XETRA"
    && ["", "F", "XX", "WAR", null, 5].every(v => Listings.byBroker(v) === null));
  ok("by a market written before a ticker: NYSE and NASDAQ are the American, ETR Frankfurt's electronic one, and London is none", Listings.byMarket("NASDAQ")?.code === "US" && Listings.byMarket("ETR")?.code === "XETRA"
    && Listings.byMarket("WSE")?.code === "WAR" && Listings.byMarket("LSE") === null && Listings.byMarket("nyse") === null);
}

// ---------------------------------------------------------------- the exchange of a symbol, the ticker of a broker and back
{
  ok("the exchange of a symbol is the code after its last dot, and a symbol of an exchange the table lacks, or of none, has none",
    Listings.exchangeOf("PKN.WAR")?.code === "WAR" && Listings.exchangeOf("A.B.US")?.code === "US" && Listings.exchangeOf("PKY.LSE") === null
    && ["PKN", "", ".", 5, null, undefined].every(v => Listings.exchangeOf(v) === null));
  ok("a symbol in its parts: the code before the last dot, the ending after it and the exchange which has it, none where the table lacks it", (() => {
    const a = Listings.parts("PKN.WAR"), b = Listings.parts("A.B.US"), c = Listings.parts("XAUUSD.FOREX");
    return a.code === "PKN" && a.ending === "WAR" && a.exchange.code === "WAR" && b.code === "A.B" && b.ending === "US" && b.exchange.code === "US"
      && c.code === "XAUUSD" && c.ending === "FOREX" && c.exchange === null;
  })());
  ok("a text with no dot, with nothing before it or after it, and what is no text, has no parts", ["PKN", "", ".", ".WAR", "PKN.", 5, null, undefined].every(v => Listings.parts(v) === null));
  const TICKERS = [["PKN.WAR", "PKN.PL"], ["WEBN.XETRA", "WEBN.DE"], ["NKE.US", "NKE.US"], ["GALP.LS", "GALP.PT"], ["PKY1.F", "PKY1.F"], ["NESN.SW", "NESN.CH"], ["OMV.VI", "OMV.AT"]];
  ok("a symbol is the ticker a broker writes: the code before the dot and the broker's ending", TICKERS.every(([symbol, ticker]) => Listings.brokerTicker(symbol) === ticker),
    TICKERS.map(([s]) => Listings.brokerTicker(s)).join());
  ok("one on an exchange the broker has no ending for stays as it is, and one on an exchange the table lacks, or no symbol, is none", Listings.brokerTicker("PKY1.F") === "PKY1.F"
    && ["PKY.LSE", "PKN", "", null, 5].every(v => Listings.brokerTicker(v) === ""));
  ok("a ticker of a broker is the symbol again, by its ending alone: PKN.PL is PKN.WAR; the case is not read", TICKERS.filter(([, t]) => t !== "PKY1.F").every(([symbol, ticker]) => Listings.symbolOfBroker(ticker) === symbol)
    && Listings.symbolOfBroker("pkn.pl") === "PKN.WAR");
  ok("a ticker of no broker's ending, with no code before it, with no ending, or no text is no symbol; the exchange which the broker has no ending for is not named by one",
    ["PKN.XX", ".PL", "PKN", "PKN.F", "PKN.WAR", "", null, 5].every(v => Listings.symbolOfBroker(v) === ""));
  ok("every exchange with an ending gives back what it was given: ticker to symbol to ticker, and symbol to ticker to symbol", Listings.rows.filter(r => r.broker).every(r => {
    const symbol = `ABC1.${r.code}`;
    return Listings.symbolOfBroker(Listings.brokerTicker(symbol)) === symbol && Listings.brokerTicker(Listings.symbolOfBroker(`ABC1.${r.broker}`)) === `ABC1.${r.broker}`;
  }));
}

// ---------------------------------------------------------------- the other places which write an exchange down
{
  ok("the broker's market of every exchange which has one is a currency the import knows, and the same", Listings.rows.filter(r => r.broker).every(r => Xtb.currencyOf(`ABC.${r.broker}`) === r.currency));
  ok("a ticker with the ending of the broker is the symbol of the exchange it names (the table of prices reads it)", Listings.rows.every(r => !r.broker || PriceHistory.symbolFor(`ABC.${r.broker}`) === `ABC.${r.code}`));
  ok("a ticker with the code of the price service itself is that symbol", Listings.rows.every(r => PriceHistory.symbolFor(`ABC.${r.code}`) === `ABC.${r.code}`));
  ok("a ticker with a market before it is the symbol of the exchange it names", Listings.rows.every(r => r.markets.every(m => PriceHistory.symbolFor(`${m}:ABC`) === `ABC.${r.code}`)));
  ok("the symbol of a ticker the table lacks is none (London, and a made up ending)", PriceHistory.symbolFor("LSE:ABC") === "" && PriceHistory.symbolFor("ABC.XX") === "");
  const strings = I18N.parseToml(readFileSync(path.join(APP, "locales", "translations.toml"), "utf8"));
  ok("the name of every exchange is a key of the texts, in three languages, and none is empty", Listings.rows.every(r => ["en", "pl", "pt"].every(l => typeof strings[r.name]?.[l] === "string" && strings[r.name][l].trim() !== "")));
}

done();
