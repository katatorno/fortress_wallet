// .tests/rates.test.cjs
//
// Exchange rates: the save of the rates (Rates.save), a new currency (Rates.add) and what is converted with them.
//
// In detail, what it holds: The exchange rates: their save, a new currency (its code in capitals, its refusals, what the
// wallet does with it after), a currency removed (every refusal and the holders it names, what goes with it and what
// stays, the next download which does not ask for it and one added again which is asked about from the start, 500 random
// wallets against a count of its own), EUR and back, a currency a transaction's price is in, which holds it, the base
// currency (the euro, the dollar or the zloty: an amount into it and out of it worked by hand, the cross rate of a day,
// a rate stored under the euro in the history which is not read, the one currency not taken out nor added).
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
  ok("an amount goes from EUR into a currency and back", near(Rates.fromBase(example(), 100, "PLN"), 448)
    && near(Rates.toBase(example(), 448, "PLN"), 100) && Rates.fromBase(example(), 5, "EUR") === 5);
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
    return a.currency === "CHF" && Rates.toBase(e, 95, "CHF") === 100 && opens(e);
  })());
  ok("an instrument may be held in it, a rate of it saved, and the rate counts in what the instrument is worth", (() => {
    const bucket = Object.keys(e.buckets)[0];
    Instruments.add(e, { name: "Swiss share", bucket, currency: "CHF", opening_quantity: 2, price: 95 });
    Rates.save(e, { CHF: 0.5 });
    return e.assets.at(-1).currency === "CHF" && e.settings.fx.CHF === 0.5 && Rates.toBase(e, 190, "CHF") === 380 && opens(e);
  })());
  ok("what a wallet without the currency refuses, a wallet with it does not", refusal(x => Cash.open(x, { name: "Swiss", currency: "CHF" })) === "err_value_choice"
    && refusal(x => Instruments.add(x, { name: "Swiss", bucket: Object.keys(x.buckets)[0], currency: "CHF" })) === "err_value_choice");
}

// ---------------------------------------------------------------- a currency taken out
{
  const { PriceHistory, Valuation, WalletHistory } = core;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** The example with CHF added, its rates stored for three days (one of them of nothing else) and remembered as asked about. */
  const swiss = () => {
    const d = example();
    Rates.add(d, "CHF", 0.95);
    d.fx_history = { "2026-03-02": { USD: 1.1, PLN: 4.5, CHF: 0.94 }, "2026-03-03": { CHF: 0.95 }, "2026-03-04": { USD: 1.12 } };
    d.fx_asked = { from: "2026-03-02", to: "2026-03-04", currencies: ["USD", "PLN", "CHF"] };
    return d;
  };
  const holders = (make) => { try { make(); } catch(e) { return e.vars?.holders ?? e.key; } return null; };
  ok("the euro is refused", refusal(d => Rates.remove(d, "EUR")) === "err_currency_euro");
  ok("a currency the wallet has none of is refused, whatever is given: another code, small letters, nothing, a number, a name every object has",
    ["GBP", "usd", "", null, undefined, 5, "__proto__", "toString"].every(c => refusal(d => Rates.remove(d, c)) === "err_currency_none"));
  ok("a currency an instrument is in is refused, and the refusal names the instruments in the file's order",
    refusal(d => Rates.remove(d, "USD")) === "err_currency_in_use" && holders(() => Rates.remove(example(), "USD")) === "Genuine Parts, Nike, Silver, Gold"
    && holders(() => Rates.remove(example(), "PLN")) === "EDO0134");
  {
    const d = example();
    Instruments.add(d, { name: "Fifth", bucket: Object.keys(d.buckets)[0], currency: "USD", opening_quantity: 1, price: 1 });
    ok("with more than four it names four and says how many more", holders(() => Rates.remove(d, "USD")) === "Genuine Parts, Nike, Silver, Gold (+1)");
  }
  {
    const d = example();
    d.assets.find(a => a.id === "webg").paid_currency = "PLN";
    ok("a currency a price was paid in holds it too", holders(() => Rates.remove(d, "PLN")) === "Prime All Country World, EDO0134");
  }
  {
    const d = swiss();
    const made = Cash.open(d, { name: "Swiss", currency: "CHF", amount: 0 });
    ok("a currency an account is in is refused, the account named, and removed once the account is closed",
      holders(() => Rates.remove(d, "CHF")) === "Swiss" && (Cash.close(d, made.id), Rates.remove(d, "CHF"), !Object.hasOwn(d.settings.fx, "CHF")));
  }
  {
    // the price of a transaction is in the currency, though the instrument and every account are not: the instrument is named
    const d = swiss();
    d.transactions.push({ id: "t1", date: "2026-03-02", asset_id: "webg", type: "buy", quantity: 1, price: 9, currency: "CHF", fee: 0, note: "" });
    ok("a currency the price of a transaction is in holds it: the instrument of the transaction is named, once, with the others in the file's order",
      holders(() => Rates.remove(d, "CHF")) === "Prime All Country World" && refusal(x => Rates.remove(x, "CHF"), () => d) === "err_currency_in_use");
    d.transactions.push({ id: "t2", date: "2026-03-03", asset_id: "webg", type: "sell", quantity: 1, price: 9, currency: "CHF", fee: 0, note: "" },
      { id: "t3", date: "2026-03-04", asset_id: "nke", type: "buy", quantity: 1, price: 9, currency: "CHF", fee: 0, note: "" });
    ok("and an instrument with two such transactions is named once, the next instrument with one after it", holders(() => Rates.remove(d, "CHF")) === "Prime All Country World, Nike");
    d.transactions = d.transactions.filter(t => t.currency !== "CHF");
    ok("with those transactions gone the currency goes", (() => { Rates.remove(d, "CHF"); return !Object.hasOwn(d.settings.fx, "CHF") && opens(d); })());
    const e = swiss();
    e.transactions.push({ id: "t1", date: "2026-03-02", asset_id: "webg", type: "buy", quantity: 1, price: 9, currency: "PLN", fee: 0, note: "" });
    ok("a transaction in another currency does not hold one it is not in", (() => { Rates.remove(e, "CHF"); return !Object.hasOwn(e.settings.fx, "CHF"); })());
  }
  ok("a refusal changes nothing", ["EUR", "GBP", "USD", "PLN"].every(c => refusal(d => Rates.remove(d, c)) !== "data changed"));
  {
    const d = swiss(), was = Valuation.summary(d);
    const lookups = (x) => ["USD", "PLN"].flatMap(c => ["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05"].map(day => WalletHistory.rateOn(x, c, day, "2026-12-04")));
    const before = lookups(d);
    Rates.remove(d, "CHF");
    ok("a currency nothing is in is taken out: its rate, its stored rates (the day which held only it stays, empty) and its code among those asked about; the wallet opens",
      !Object.hasOwn(d.settings.fx, "CHF") && same(d.fx_history, { "2026-03-02": { USD: 1.1, PLN: 4.5 }, "2026-03-03": {}, "2026-03-04": { USD: 1.12 } })
      && same(d.fx_asked, { from: "2026-03-02", to: "2026-03-04", currencies: ["USD", "PLN"] }) && opens(d));
    ok("what the wallet is worth is what it was, and the rates of the others are looked up on every day as before", same(Valuation.summary(d), was) && same(lookups(d), before));
  }
  {
    const none = example();
    none.fx_history = { "2026-03-02": { USD: 1.1, PLN: 4.5 }, "2026-03-03": {}, "2026-03-04": { USD: 1.12 } };
    none.fx_asked = { from: "2026-03-02", to: "2026-03-04", currencies: ["USD", "PLN"] };
    const asked = (x) => PriceHistory.gaps(x, "2026-12-04").list.find(q => q.kind === "rates");
    ok("the next download does not ask about it: the wallet which lost the currency is asked about what the one which never had it is",
      (() => { const lost = swiss(); Rates.remove(lost, "CHF"); return same(PriceHistory.gaps(lost, "2026-12-04"), PriceHistory.gaps(none, "2026-12-04")) && !asked(lost).currencies.includes("CHF"); })());
    const again = swiss(); Rates.remove(again, "CHF"); Rates.add(again, "CHF", 0.95);
    const never = structuredClone(none); Rates.add(never, "CHF", 0.95);
    ok("one added again is the wallet which never had it, to the letter, and the next download asks about it from the start of the period, not from where the rates stopped",
      same(again, never) && asked(again).currencies.includes("CHF") && asked(again).since < "2026-03-02" && opens(again), JSON.stringify(asked(again)));
  }
  // 500 wallets in any of five currencies, with stored rates and a memory of what was asked: what holds a currency by my own count, and what is left when it goes
  {
    let n = 5;
    const rnd = () => (n = n * 48271 % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const POOL = ["USD", "PLN", "CHF", "GBP", "SEK"];
    const wrong = [], seen = { held: 0, gone: 0, paid: 0, accounts: 0, empty: 0 };
    for(let i = 0; i < 500; i++) {
      const d = example();
      const codes = POOL.filter(() => rnd() < 0.6);
      d.settings.fx = Object.fromEntries(codes.map(c => [c, Math.round((0.5 + rnd() * 5) * 1e4) / 1e4]));
      const have = ["EUR", ...codes];
      for(const a of d.assets) { a.currency = rnd() < 0.5 ? "EUR" : pick(have); a.paid_currency = rnd() < 0.25 ? pick(have) : null; if(a.paid_currency === a.currency) a.paid_currency = null; }
      d.cash = d.cash.map(c => ({ ...c, currency: rnd() < 0.7 ? "EUR" : pick(have) }));
      d.fx_history = {};
      for(let k = 1 + Math.floor(rnd() * 4); k > 0; k--) d.fx_history[`2026-02-0${k}`] = Object.fromEntries(codes.filter(() => rnd() < 0.6).map(c => [c, 1 + rnd()]));
      d.fx_asked = rnd() < 0.7 ? { from: "2026-02-01", to: "2026-02-09", currencies: POOL.filter(() => rnd() < 0.6) } : null;
      if(!opens(d)) { wrong.push(`${i}: the made wallet does not open`); continue; }
      for(const code of codes) {
        const x = structuredClone(d), before = JSON.stringify(x);
        const mine = [...d.assets.filter(a => a.currency === code || a.paid_currency === code), ...d.cash.filter(c => c.currency === code)];
        let key = null;
        try { Rates.remove(x, code); } catch(e) { key = e.key; }
        if(mine.length) {
          seen.held++;
          if(d.assets.some(a => a.paid_currency === code)) seen.paid++;
          if(d.cash.some(c => c.currency === code)) seen.accounts++;
          if(key !== "err_currency_in_use" || JSON.stringify(x) !== before) wrong.push(`${i} ${code}: held, and ${key}`);
        }
        else {
          seen.gone++;
          const shadow = structuredClone(d);
          delete shadow.settings.fx[code];
          for(const day of Object.keys(shadow.fx_history)) delete shadow.fx_history[day][code];
          if(shadow.fx_asked) shadow.fx_asked.currencies = shadow.fx_asked.currencies.filter(c => c !== code);
          if(Object.values(shadow.fx_history).some(r => !Object.keys(r).length)) seen.empty++;
          if(key !== null || JSON.stringify(x) !== JSON.stringify(shadow) || !opens(x) || !same(Valuation.summary(x), Valuation.summary(d))) wrong.push(`${i} ${code}: not held, and ${key}`);
        }
      }
    }
    ok("on 500 random wallets a currency goes exactly when nothing is in it, by my own count, and what is left is the wallet less that currency's rate, stored rates and memory; the wallet opens and is worth what it was",
      !wrong.length && seen.held > 300 && seen.gone > 150 && seen.paid > 50 && seen.accounts > 50 && seen.empty > 20, JSON.stringify(seen) + " " + wrong.slice(0, 3).join(" | "));
  }
}

// ---------------------------------------------------------------- the rate of a day
{
  const { WalletHistory } = core;
  const wallet = () => {
    const d = example(); // the current rates: USD 1.0943, PLN 4.48
    d.fx_history = { "2026-03-02": { USD: 1.1, PLN: 4.5 }, "2026-03-04": { USD: 1.12 }, "2026-03-09": { USD: 1.2, PLN: 4 } };
    return d;
  };
  const d = wallet();
  const fails = (fn) => { try { fn(); return false; } catch(e) { return /CHF/.test(e.message); } }; // an error which names the currency
  ok("the current rate of a currency is what `Rates.of` says, 1 for the euro, an error for a currency with no rate",
    Rates.of(d, "PLN") === 4.48 && Rates.of(d, "EUR") === 1 && fails(() => Rates.of(d, "CHF")));
  ok("the rate stored for the day is the rate of it, that of the last day before it between two, that of the first day after it before them all",
    Rates.on(d, "PLN", "2026-03-09") === 4 && Rates.on(d, "PLN", "2026-03-02") === 4.5 && Rates.on(d, "PLN", "2026-03-03") === 4.5
    && Rates.on(d, "USD", "2026-03-06") === 1.12 && Rates.on(d, "PLN", "2026-02-01") === 4.5 && Rates.on(d, "USD", "2026-02-01") === 1.1);
  ok("a day whose stored rates lack the currency has the current one, the euro is 1 on every day, a day with a time is the day",
    Rates.on(d, "PLN", "2026-03-04") === 4.48 && Rates.on(d, "PLN", "2026-03-06") === 4.48 && Rates.on(d, "EUR", "2026-03-04") === 1
    && Rates.on(d, "USD", "2026-03-04T23:59:00") === 1.12 && Rates.on(d, "USD", "2026-03-03T10:00") === 1.1);
  ok("with no day, today and the days after it the rate is the current one, though a rate is stored for the day: `today` is the day given",
    Rates.on(d, "PLN", null) === 4.48 && Rates.on(d, "PLN", "2026-03-09", "2026-03-09") === 4.48 && Rates.on(d, "PLN", "2026-03-09", "2026-03-10") === 4
    && Rates.on(d, "PLN", "2999-01-01") === 4.48);
  ok("a currency with no rate at all is an error, even for a day", fails(() => Rates.on(d, "CHF", "2026-03-02")));
  {
    const rate = Rates.rater(d), days = ["2026-01-01", "2026-03-02", "2026-03-03", "2026-03-04", "2026-03-08", "2026-03-09", "2026-12-01", null];
    ok("the one a `Rates.rater` gives answers every day as `Rates.on` and `WalletHistory.rateOn` do, which is the same lookup",
      ["EUR", "USD", "PLN"].every(c => days.every(day => rate(c, day, "2026-12-04") === Rates.on(d, c, day, "2026-12-04") && rate(c, day, "2026-12-04") === WalletHistory.rateOn(d, c, day, "2026-12-04"))));
  }
  ok("a day is found among many: the stored days are put in order, whatever order they were stored in", (() => {
    const x = wallet();
    x.fx_history = { "2026-03-09": x.fx_history["2026-03-09"], "2026-03-02": x.fx_history["2026-03-02"], "2026-03-04": x.fx_history["2026-03-04"] };
    return ["2026-03-02", "2026-03-05", "2026-03-09", "2026-01-01"].every(day => Rates.on(x, "PLN", day) === Rates.on(d, "PLN", day));
  })());
}

// ---------------------------------------------------------------- the base currency
{
  const { Start, WalletHistory } = core;
  const close = (a, b) => Math.abs(a - b) < 1e-12;
  /** The example counted in `currency`, with the rates 1.2 for USD and 4.8 for PLN (units per 1 EUR), none stored for a day. */
  const counted = (currency) => {
    const d = example();
    d.settings.base_currency = currency;
    d.settings.fx = { USD: 1.2, PLN: 4.8 };
    return d;
  };
  /** The same, with rates stored for three days, one of which lacks the zloty. */
  const stored = (currency) => {
    const d = counted(currency);
    d.fx_history = { "2026-03-02": { USD: 1.1, PLN: 4.5 }, "2026-03-04": { USD: 1.12 }, "2026-03-09": { USD: 1.2, PLN: 4 } };
    return d;
  };
  ok("a wallet counts in the euro, the dollar or the zloty, the euro where it names none, and the example is in euros",
    Rates.BASES.join() === "EUR,USD,PLN" && Rates.base(example()) === "EUR" && Rates.base({ settings: {} }) === "EUR"
    && Rates.BASES.every(c => Rates.base(counted(c)) === c && opens(counted(c))));
  // by hand: 1 EUR is 1.2 USD and 4.8 PLN, so 1 USD is 4 PLN and 1 PLN is 0.25 USD
  ok("an amount goes into the euro as base and back as the rate says: 12 USD are 10 EUR, 4.8 PLN are 1",
    close(Rates.toBase(counted("EUR"), 12, "USD"), 10) && close(Rates.toBase(counted("EUR"), 4.8, "PLN"), 1) && close(Rates.fromBase(counted("EUR"), 10, "USD"), 12));
  ok("an amount goes into the zloty as base and back: 12 USD are 48 PLN, 4.8 EUR are 23.04, 48 PLN are 12 USD and 10 EUR",
    close(Rates.toBase(counted("PLN"), 12, "USD"), 48) && close(Rates.toBase(counted("PLN"), 4.8, "EUR"), 23.04)
    && close(Rates.fromBase(counted("PLN"), 48, "USD"), 12) && close(Rates.fromBase(counted("PLN"), 48, "EUR"), 10));
  ok("an amount goes into the dollar as base and back: 4.8 PLN are 1.2 USD, 5 EUR are 6, 6 USD are 5 EUR and 4.8 PLN is 1.2",
    close(Rates.toBase(counted("USD"), 4.8, "PLN"), 1.2) && close(Rates.toBase(counted("USD"), 5, "EUR"), 6)
    && close(Rates.fromBase(counted("USD"), 6, "EUR"), 5) && close(Rates.fromBase(counted("USD"), 1.2, "PLN"), 4.8));
  {
    const awkward = [123.456789012345, 0.1 + 0.2, 1e-7, 98765.4321, 7];
    ok("the base currency itself is not converted: the amount comes back as it was to the last digit, text too, though it would not come back from a division and a multiplication",
      Rates.BASES.every(c => awkward.every(x => Rates.toBase(counted(c), x, c) === x && Rates.fromBase(counted(c), x, c) === x
        && Rates.toBase(counted(c), String(x), c) === x)) && awkward.some(x => x / 4.8 * 4.8 !== x) && awkward.some(x => x / 1.2 * 1.2 !== x));
  }
  ok("from any currency to the base and back is the amount, in each of the three bases", Rates.BASES.every(b =>
    Rates.BASES.every(c => [0, 1, 17.35, 250000].every(x => Math.abs(Rates.fromBase(counted(b), Rates.toBase(counted(b), x, c), c) - x) < 1e-6))));
  ok("a currency with no rate is an error in any base, the euro is none", Rates.BASES.every(b => {
    const d = counted(b);
    const fails = (fn) => { try { fn(); return false; } catch(e) { return /CHF/.test(e.message); } };
    return fails(() => Rates.toBase(d, 1, "CHF")) && fails(() => Rates.fromBase(d, 1, "CHF")) && Rates.toBase(d, 5, "EUR") > 0;
  }));
  // the rate of a day is the units of a currency for 1 of the base: the stored rate of the currency over that of the base, of the same day
  ok("with the zloty as base the rate of a day is the cross rate of that day, 1 for the zloty: USD 1.1 / 4.5 on the 2nd, 1.2 / 4 on the 9th, the euro 1 / 4.5",
    (() => { const d = stored("PLN"); return Rates.on(d, "PLN", "2026-03-02") === 1 && close(Rates.on(d, "USD", "2026-03-02"), 1.1 / 4.5)
      && close(Rates.on(d, "USD", "2026-03-09"), 1.2 / 4) && close(Rates.on(d, "EUR", "2026-03-02"), 1 / 4.5) && close(Rates.on(d, "EUR", "2026-03-09"), 1 / 4); })());
  ok("and where the stored day lacks the zloty it is today's rate of it, the dollar the stored one: 1.12 / 4.8 on the 4th; with no day and on today the current rates: 1.2 / 4.8, 1 / 4.8",
    (() => { const d = stored("PLN"); return close(Rates.on(d, "USD", "2026-03-04"), 1.12 / 4.8) && close(Rates.on(d, "EUR", "2026-03-04"), 1 / 4.8)
      && close(Rates.on(d, "USD", null), 1.2 / 4.8) && close(Rates.on(d, "EUR", null), 1 / 4.8) && close(Rates.on(d, "EUR", "2026-03-09", "2026-03-09"), 1 / 4.8); })());
  ok("with the dollar as base: the zloty 4.5 / 1.1 on the 2nd, the euro 1 / 1.1, the dollar 1; the zloty 4.8 / 1.12 on the 4th",
    (() => { const d = stored("USD"); return Rates.on(d, "USD", "2026-03-02") === 1 && close(Rates.on(d, "PLN", "2026-03-02"), 4.5 / 1.1) && close(Rates.on(d, "EUR", "2026-03-02"), 1 / 1.1)
      && close(Rates.on(d, "PLN", "2026-03-04"), 4.8 / 1.12) && Rates.on(d, "USD", null) === 1; })());
  ok("with the euro as base the rate of a day is the stored one as before", (() => { const d = stored("EUR"); return Rates.on(d, "EUR", "2026-03-02") === 1
    && Rates.on(d, "PLN", "2026-03-02") === 4.5 && Rates.on(d, "USD", "2026-03-09") === 1.2 && Rates.on(d, "PLN", "2026-03-04") === 4.8; })());
  {
    const days = ["2026-01-01", "2026-03-02", "2026-03-04", "2026-03-09", "2026-12-01", null];
    ok("the cross rate is the one lookup of `Rates.on`, of a `Rates.rater` and of `WalletHistory.rateOn`, in each base", Rates.BASES.every(b => {
      const d = stored(b), rate = Rates.rater(d);
      return ["EUR", "USD", "PLN"].every(c => days.every(day => rate(c, day, "2026-12-04") === Rates.on(d, c, day, "2026-12-04") && rate(c, day, "2026-12-04") === WalletHistory.rateOn(d, c, day, "2026-12-04")));
    }));
  }
  {
    // the file's format takes a rate under any key of a day, `EUR` too (it holds only that the value is a rate); the euro is the axis of
    // every rate, so what is stored under it is not read: its rate is 1, and no cross rate is divided by it
    const days = ["2025-01-01", "2026-03-02", "2026-03-03", "2026-03-04", "2026-03-09", "2026-12-01", null];
    const withEuro = (currency) => {
      const d = stored(currency);
      for(const [day, rates] of Object.entries(d.fx_history)) rates.EUR = day === "2026-03-04" ? 0.5 : 2;
      return d;
    };
    ok("a rate stored under the euro in the history of rates is not read: in each base every rate of a day is what it is with no such entry, the euro against the euro is 1", Rates.BASES.every(b => {
      const d = withEuro(b), without = stored(b), rate = Rates.rater(d);
      return opens(d) && ["EUR", "USD", "PLN"].every(c => days.every(day => {
        const want = Rates.on(without, c, day, "2026-12-04");
        return Rates.on(d, c, day, "2026-12-04") === want && rate(c, day, "2026-12-04") === want && WalletHistory.rateOn(d, c, day, "2026-12-04") === want;
      }));
    }) && Rates.on(withEuro("EUR"), "EUR", "2026-03-02") === 1 && Rates.on(withEuro("EUR"), "EUR", "2026-03-04") === 1);
    ok("and by hand: with the euro as base the dollar of the 2nd is 1.1 and the zloty 4.5 (not 0.55 and 2.25), with the zloty as base the euro is 1 / 4.5, with the dollar as base the euro is 1 / 1.1 and the zloty 4.5 / 1.1", (() => {
      const e = withEuro("EUR"), p = withEuro("PLN"), u = withEuro("USD");
      return Rates.on(e, "USD", "2026-03-02") === 1.1 && Rates.on(e, "PLN", "2026-03-02") === 4.5 && close(Rates.on(p, "EUR", "2026-03-02"), 1 / 4.5)
        && close(Rates.on(u, "EUR", "2026-03-02"), 1 / 1.1) && close(Rates.on(u, "PLN", "2026-03-02"), 4.5 / 1.1);
    })());
  }
  // the base currency is not taken out, nor added again
  const bare = (currency) => Start.fresh("en", ["equities"], currency);
  ok("the base currency is not taken out, whichever it is, and the refusal names it; the euro is refused in every base",
    refusal(d => Rates.remove(d, "PLN"), () => counted("PLN")) === "err_currency_base" && refusal(d => Rates.remove(d, "USD"), () => counted("USD")) === "err_currency_base"
    && refusal(d => Rates.remove(d, "EUR"), () => counted("PLN")) === "err_currency_euro" && refusal(d => Rates.remove(d, "EUR"), () => counted("EUR")) === "err_currency_euro"
    && (() => { try { Rates.remove(counted("USD"), "USD"); } catch(e) { return e.vars.currency === "USD"; } return false; })());
  ok("the base currency stays held even where nothing is in it, a wallet which holds nothing too: its rate stays", (() => {
    const d = bare("PLN"), rate = d.settings.fx.PLN;
    try { Rates.remove(d, "PLN"); } catch(e) { return e.key === "err_currency_base" && d.settings.fx.PLN === rate && opens(d); }
    return false;
  })());
  ok("a currency which is not the base goes as it did, from a wallet in another base too", (() => {
    const d = bare("PLN");
    Rates.remove(d, "USD");
    return !Object.hasOwn(d.settings.fx, "USD") && Rates.base(d) === "PLN" && opens(d);
  })());
  ok("the base currency is held, so it is not a new currency, whichever the case of its letters", refusal(d => Rates.add(d, "pln", 4), () => counted("PLN")) === "err_currency_held"
    && refusal(d => Rates.add(d, "Usd", 1), () => counted("USD")) === "err_currency_held" && refusal(d => Rates.add(d, "eur", 1), () => counted("PLN")) === "err_currency_held");
  ok("a new currency in a wallet of another base counts in it: 95 CHF at 0.95 per euro are 500 PLN with the zloty at 4.8", (() => {
    const d = counted("PLN");
    Rates.add(d, "chf", 0.95);
    return close(Rates.toBase(d, 95, "CHF"), 95 / 0.95 * 4.8) && opens(d);
  })());
  ok("the refusal to take the base currency out has a text of its own in every language, with the currency in it", ["en", "pl", "pt"].every(language => {
    const d = counted("PLN");
    d.settings.language = language;
    try { Rates.remove(d, "PLN"); } catch(e) { return Texts.tr(d, e.key, e.vars).includes("PLN"); }
    return false;
  }));
}

done();
