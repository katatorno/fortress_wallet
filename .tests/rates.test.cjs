// .tests/rates.test.cjs
//
// Exchange rates: the save of the rates (Rates.save), a new currency (Rates.add) and what is converted with them.
//
// In detail, what it holds: The exchange rates: their save, a new currency (its code in capitals, its refusals, what the
// wallet does with it after), a currency removed (every refusal and the holders it names, what goes with it and what
// stays, the next download which does not ask for it and one added again which is asked about from the start, 500 random
// wallets against a count of its own), EUR and back, a currency a transaction's price is in, which holds it.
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

done();
