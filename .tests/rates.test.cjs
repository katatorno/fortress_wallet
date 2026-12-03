// .tests/rates.test.cjs
//
// Exchange rates: the save of the rates (Rates.save), a new currency (Rates.add) and what is converted with them.
// Run: tonka test fortress_wallet   (or: node .tests/rates.test.cjs)

const { loadCore } = require("../tools/wallet.cjs");
const { ok, done, near, helpers } = require("./check.cjs");

const core = loadCore();
const { Cash, Instruments, Rates, Rules, Texts } = core;
const { example, opens, refusal } = helpers(core);

// ---------------------------------------------------------------- exchange rates
{
  const why = (rates) => refusal(d => Rates.save(d, rates));
  {
    const d = example();
    Rates.save(d, { USD: 1.2, PLN: "4.3" });
    ok("rates are saved as numbers, one written as text too", d.settings.fx.USD === 1.2 && d.settings.fx.PLN === 4.3 && opens(d));
  }
  for(const [what, rate] of [["of 0", 0], ["below 0", -1], ["that is text", "x"], ["left empty", ""], ["of no value", null],
    ["that is missing", undefined], ["that is yes", true], ["beyond any number", Infinity]]) {
    ok(`a rate ${what} is refused, the one before it unsaved too`, why({ USD: 1.5, PLN: rate }) === "err_rate");
  }
  let named = null;
  try { Rates.save(example(), { PLN: 0 }); } catch(e) { named = e.vars.currency; }
  ok("and the refusal names the currency", named === "PLN", named);
  ok("a currency the wallet has no rate for is refused", why({ USD: 1.5, GBP: 0.8 }) === "err_value_choice"
    && why(JSON.parse('{"__proto__": 2}')) === "err_value_choice");
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  ok("an amount goes from EUR into a currency and back", near(Rates.fromEur(example(), 100, "PLN"), 448)
    && near(Rates.toEur(example(), 448, "PLN"), 100) && Rates.fromEur(example(), 5, "EUR") === 5);
}

// ---------------------------------------------------------------- a new currency
{
  const d = example();
  const had = Rates.currencies(d);
  ok("a code in small letters is written in capitals: chf is CHF, handed back and saved with its rate as a number",
    Rates.add(d, "chf", 0.95) === "CHF" && d.settings.fx.CHF === 0.95 && !Object.hasOwn(d.settings.fx, "chf")
    && Rates.currencies(d).join() === [...had, "CHF"].join() && opens(d));
  ok("the rate may be text, and the code may be written in capitals or in any mix of cases", (() => {
    const x = example();
    return Rates.add(x, "sek", "11.5") === "SEK" && x.settings.fx.SEK === 11.5 && Rates.add(x, "NOK", 11) === "NOK" && x.settings.fx.NOK === 11
      && Rates.add(x, "gBp", 0.85) === "GBP" && Rates.currencies(x).slice(-3).join() === "SEK,NOK,GBP";
  })());
  const key = (code, ...rate) => refusal(x => Rates.add(x, code, rate.length ? rate[0] : 1.1)); // a rate left out is a good one
  ok("EUR is no new currency, nor any the wallet has, whatever the letters' case: the rate it has stays", ["EUR", "eur", "Eur", "USD", "usd", "PLN", "pLn"].every(code => key(code) === "err_currency_held")
    && (() => { const x = example(), rate = x.settings.fx.USD; try { Rates.add(x, "usd", 2); } catch { /* refused */ } return x.settings.fx.USD === rate; })());
  ok("a code which is not three letters is refused: shorter, longer, with a digit, a space inside, a letter of another alphabet, spaces round it", ["", "  ", "ab", "abcd", "ch1", "c h", " chf", "chf ", "ĄĆŹ", "ßßß", "ch-", "123", null, undefined, 5, {}, ["chf"]]
    .every(code => key(code) === "err_currency_code"));
  ok("a rate which is not a number above 0 is refused, naming the currency", ["x", "", null, undefined, 0, -1, "-3", NaN, Infinity, {}, true].every(rate => key("chf", rate) === "err_rate")
    && (() => { try { Rates.add(example(), "chf", 0); } catch(e) { return e.vars.currency === "CHF"; } return false; })());
  ok("the code is checked before the rate", key("c", 0) === "err_currency_code" && key("usd", 0) === "err_currency_held");
  ok("a refusal leaves the wallet as it was", ["ab", "usd", "chf"].every(code => (() => {
    const x = example(), was = JSON.stringify(x);
    try { Rates.add(x, code, code === "chf" ? 0 : 1); } catch(e) { return e instanceof Rules.RuleError && JSON.stringify(x) === was; }
    return false;
  })()));
  ok("the refusals have a text of their own in every language, with the code or the currency in it", ["en", "pl", "pt"].every(language => {
    const x = example();
    x.settings.language = language;
    const said = (fn) => { try { fn(); } catch(e) { return Texts.tr(x, e.key, e.vars); } return ""; };
    return said(() => Rates.add(x, "ab", 1)).includes("ab") && said(() => Rates.add(x, "usd", 1)).includes("USD") && said(() => Rates.add(x, "chf", 0)).includes("CHF");
  }));

  // from then on it is a currency like any other
  const e = example();
  Rates.add(e, "chf", 0.95);
  ok("an account may be opened in it, kept in it, and its balance counted in euros", (() => {
    const a = Cash.open(e, { name: "Swiss", currency: "CHF", amount: 95 });
    return a.currency === "CHF" && Rates.toEur(e, 95, "CHF") === 100 && opens(e);
  })());
  ok("an instrument may be held in it, a rate of it saved, and the rate counts in what the instrument is worth", (() => {
    const bucket = Object.keys(e.buckets)[0];
    Instruments.add(e, { name: "Swiss share", bucket, currency: "CHF", opening_quantity: 2, price: 95 });
    Rates.save(e, { CHF: 0.5 });
    return e.assets.at(-1).currency === "CHF" && e.settings.fx.CHF === 0.5 && Rates.toEur(e, 190, "CHF") === 380 && opens(e);
  })());
  ok("what a wallet without the currency refuses, a wallet with it does not", refusal(x => Cash.open(x, { name: "Swiss", currency: "CHF" })) === "err_value_choice"
    && refusal(x => Instruments.add(x, { name: "Swiss", bucket: Object.keys(x.buckets)[0], currency: "CHF" })) === "err_value_choice");
}

done();
