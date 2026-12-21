// .tests/translations.test.cjs
//
// locales/translations.toml: every key has every language, placeholders match the
// English text, every key stands whole in the code, between quotes, and every text the
// code names as a key is one; the texts of the last step of a new project (the Prices panel, where the project is kept).
// Run: tonka test fortress_wallet   (or: node .tests/translations.test.cjs)

const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const { APP, loadScripts } = require("../tools/wallet.cjs");
const { scan } = require("./source.cjs");

const I18N = loadScripts(["i18n.js"]).run("I18N");
const strings = I18N.parseToml(readFileSync(path.join(APP, "locales", "translations.toml"), "utf8"));
I18N.use(strings);
const langs = Object.keys(strings[I18N.META] || {});

const { ok, done } = require("./check.cjs");

ok("languages are listed", langs.length >= 3, JSON.stringify(langs));

const missing = [], mismatched = [];
for(const [key, entry] of Object.entries(strings)) {
  if(key === I18N.META) continue;
  for(const lang of langs) {
    if(typeof entry[lang] !== "string" || !entry[lang].trim()) missing.push(`${key}.${lang}`);
    const want = [...I18N.placeholders(entry.en || "")].sort().join(",");
    const got = [...I18N.placeholders(entry[lang] || "")].sort().join(",");
    if(entry[lang] && want !== got) mismatched.push(`${key}.${lang}: {${got}} vs en {${want}}`);
  }
}
ok("every key has every language", !missing.length, missing.join(", "));
ok("placeholders match English", !mismatched.length, mismatched.join("\n       "));

// the texts of the last step of a new project: the sentences of the Prices panel say how many, the text which says where the project is kept
// is short, and what the step had before is gone
{
  const sentences = (text) => text.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  ok("the sentences of the Prices panel of the last step say how many, with {count}, in every language, and none has the prefix which makes a refusal a warning",
    ["new_prices_missing", "new_prices_ask"].every(key => langs.every(l => strings[key]?.[l]?.includes("{count}") && !key.startsWith("warn_"))));
  ok("the text which says where the project is kept, in the last step, is short in every language: two sentences and no more than 225 characters",
    langs.every(l => sentences(strings.new_save_help[l]) === 2 && strings.new_save_help[l].length <= 225) && langs.every(l => sentences(strings.new_done_help[l]) === 1));
  ok("what the last step said before is gone: the sentence of the prices button, the count of the accounts as a sentence and the second button's old text",
    ["new_done_next", "new_done_accounts", "btn_download_file"].every(key => !Object.hasOwn(strings, key)));
}

// the keys the code names, read off the text of the app's scripts
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (e.name === "ui" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]);
}
const sources = Object.fromEntries([...walk(path.join(APP, "scripts")), path.join(APP, "app.jsx")]
  .filter(f => /\.jsx?$/.test(f)).map(f => [path.relative(APP, f).split(path.sep).join("/"), readFileSync(f, "utf8")]));
const keys = new Set(Object.keys(strings).filter(k => k !== I18N.META));

// The words of the names of icons and of fields of the wallet file which a key starts with too
// (`bar_chart`, `price_symbol`): a text which begins with one is no key for that.
const NOT_KEYS = ["add", "alert", "bar", "bond", "cash", "event", "fx", "net", "prepayment", "price", "target"];

/** What stands up to the comma or the bracket which ends the argument that starts at `from`. */
function argument(code, from) {
  let depth = 0;
  for(let i = from; i < code.length; i++) {
    if("([{".includes(code[i])) depth++;
    else if(")]}".includes(code[i])) { if(!depth) return code.slice(from, i); depth--; }
    else if(code[i] === "," && !depth) return code.slice(from, i);
  }
  return code.slice(from);
}

/** Every quoted text of the sources, with the file. */
const quoted = (sources) => Object.entries(sources).flatMap(([file, source]) => scan(source).strings.map(text => ({ file, text })));

/** The keys which no source writes whole between quotes: one built from pieces, or not asked for at all. */
const unwritten = (sources, keys) => {
  const written = new Set(quoted(sources).map(s => s.text));
  return [...keys].filter(key => !written.has(key)).sort();
};

/**
 * The texts the sources name as keys: the quoted ones in the first argument of `T(`, of `tr(data,` and of
 * `I18N.t(language,` (both of a choice `condition ? "a" : "b"`, but not a text compared with `===`), and
 * every quoted text which starts as a key does, with the first word of one and an "_", the words of
 * `exempt` aside.
 * @returns {Array<{file:string, text:string}>}
 */
function named(sources, keys, exempt) {
  const first = new Set([...keys].map(key => key.split("_")[0]));
  return Object.entries(sources).flatMap(([file, source]) => {
    const { code, strings } = scan(source);
    const asked = [];
    for(const call of code.matchAll(/\bT\(|\btr\(\s*[\w.]+\s*,|\bI18N\.t\(\s*[^,()]+,/g)) {
      const from = call.index + call[0].length;
      for(const text of argument(code, from).matchAll(/(["'])(\d+)\1/g)) {
        const at = from + text.index;
        const compared = /(?:[=!]==?)\s*$/.test(code.slice(0, at)) || /^\s*[=!]==?/.test(code.slice(at + text[0].length));
        if(!compared) asked.push(strings[text[2]]);
      }
    }
    const like = strings.filter(text => /^[A-Za-z0-9]+_/.test(text) && first.has(text.split("_")[0]) && !exempt.includes(text.split("_")[0]));
    return [...new Set([...asked, ...like])].map(text => ({ file, text }));
  });
}
const strangers = (sources, keys, exempt) => named(sources, keys, exempt).filter(n => !keys.has(n.text))
  .map(n => `${n.file}: ${n.text}`);

ok("every key of the file is written whole in the code, between quotes", !unwritten(sources, keys).length, unwritten(sources, keys).join(", "));
ok("the code asks only for existing keys", !strangers(sources, keys, NOT_KEYS).length, strangers(sources, keys, NOT_KEYS).join("\n       "));
// the same searches, shown to find what is made up for them
const probe = {
  "view.jsx": 'T("tab_dashboard"); T(v === "payment" ? "tab_cash" : "tab_gone"); Texts.tr(data, "nope_missing"); I18N.t(L, "flash_one");\n'
    + 'const a = "tab_" + x; const b = "price_symbol"; const c = "cell-input"; // T("ghost_comment")\n',
};
const wanted = new Set(["tab_dashboard", "tab_cash", "flash_one", "price_one", "tab_unused"]);
ok("the search for a key which is not written whole finds one", unwritten(probe, wanted).join() === "price_one,tab_unused");
ok("the search for a text named as a key finds one which is none: asked for, in a choice, or only looking like one",
  strangers(probe, wanted, NOT_KEYS).join() === "view.jsx: tab_gone,view.jsx: nope_missing,view.jsx: tab_");

{
  // the first visit and the first step of a new project
  const WELCOME_ROWS = ["welcome_assets", "welcome_plan", "welcome_private", "welcome_online"];
  const FIRST = ["welcome_lead", ...WELCOME_ROWS, "welcome_start", "new_about_title", "new_about_text", "new_about_more", "new_basics_title", "set_theme", "theme_choice_system", "theme_choice_light",
    "theme_choice_dark", "new_privacy_title", "new_privacy_where", "new_privacy_out", "new_privacy_open", "new_keep_title", "new_keep_help"];
  const OLD = ["Here you say what you keep", "Tutaj mówisz, co trzymasz", "Aqui diz o que tem"];
  /** The sentences of a text: what the full stops, question marks and exclamation marks which are followed by a space or end it part. */
  const sentences = (text) => text.split(/(?<=[.!?])\s+/).filter(Boolean).length;
  ok("the count of sentences takes a full stop, a question mark and an exclamation mark for the end of one, and a colon or a semicolon for none", sentences("One. Two? Three!") === 3 && sentences("One: two; three, four") === 1 && sentences("A b.") === 1);
  ok("the texts of the first visit and of the first step are in the three languages, and none of them is a warning (no prefix warn_)",
    FIRST.every(key => Object.hasOwn(strings, key) && langs.every(l => typeof strings[key][l] === "string" && strings[key][l].trim()) && !key.startsWith("warn_")), FIRST.filter(key => !Object.hasOwn(strings, key)).join(", "));
  /** Whether a text begins with an emoji (a pictograph), and whether it holds a flag (two regional indicators, which Windows draws as two letters). */
  const startsWithEmoji = (text) => /^\p{Extended_Pictographic}/u.test(text);
  const hasFlag = (text) => /\p{Regional_Indicator}/u.test(text);
  ok("the rule for the welcome's emoji takes a text which begins with a pictograph, and finds one which begins with a letter, one with a flag and one with a flag in the middle",
    startsWithEmoji("🎯 Say") && !startsWithEmoji("Say 🎯") && !startsWithEmoji("") && hasFlag("🇵🇹 Portugal") && hasFlag("In 🇵🇱 it") && !hasFlag("🎯 Say 👇"));
  ok("the welcome of a first visit has, in every language, a line to lead of two short sentences and four rows, each beginning with an emoji, and the encouragement to begin with the example, ending with the pointing hand",
    langs.every(l => sentences(strings.welcome_lead[l]) === 2 && WELCOME_ROWS.every(key => startsWithEmoji(strings[key][l])) && strings.welcome_start[l].trim().endsWith("👇")),
    langs.map(l => `${l}: ${WELCOME_ROWS.map(key => startsWithEmoji(strings[key][l])).join("/")}`).join(", "));
  ok("no text of the welcome has a flag, in any language: Windows does not draw them",
    langs.every(l => ["welcome_lead", ...WELCOME_ROWS, "welcome_start"].every(key => !hasFlag(strings[key][l]))));
  ok("the texts of the welcome have no {placeholder}, so each is shown as it stands", langs.every(l => ["welcome_lead", ...WELCOME_ROWS, "welcome_start"].every(key => I18N.placeholders(strings[key][l]).size === 0)));
  ok("the two sentences of the old window are gone: neither key is a key", !Object.hasOwn(strings, "welcome_what") && !Object.hasOwn(strings, "welcome_data"));
  ok("the pointer to the two tabs in the first step has two places for their titles, settings and privacy, in every language", langs.every(l => [...I18N.placeholders(strings.new_about_more[l])].sort().join() === "privacy,settings"));
  ok("the sentence nobody understood is gone: its key is no key and no text of the file says it in any language",
    !Object.hasOwn(strings, "new_hello_text") && !Object.entries(strings).some(([key, entry]) => key !== I18N.META && langs.some(l => typeof entry[l] === "string" && OLD.some(old => entry[l].includes(old)))));
  // the plus at the bottom of the rail exists since tranche 36: of the texts of the first visit and of the first step only the help of what is
  // kept names it, in every language, and only while the shell draws that button (its tooltip is the key `add_part_title`)
  const plus = (key) => langs.map(l => /[+]|\bplus\b/i.test(strings[key][l]));
  ok("no text of the first visit and the first step but the help of what the project keeps promises a button (a plus to add a kind later)",
    !FIRST.filter(key => key !== "new_keep_help").some(key => plus(key).some(Boolean)));
  ok("the help of what the project keeps names the plus in every language, and the shell has the button it names, with the tooltip of that key",
    plus("new_keep_help").every(Boolean) && /\badd_part_title\b/.test(sources["scripts/App.jsx"]));
}

ok("number formats", I18N.money("en", 12345.6) === "€12,346" && I18N.money("pl", 12345.6) === "12 346 €"
  && I18N.money("pt", -1500.5, 2) === "-1 500,50 €");
{
  // the currencies a wallet counts in, written by hand in each language: the sign where the language has one, before the number in English
  // for the euro and the dollar, after it everywhere else; the number's own separators are those of the language (no-break spaces in the others)
  const N = " "; // the no-break space which separates the thousands and the sign
  const table = {
    EUR: { en: ["€1,234", "-€12,345.60"], pl: [`1${N}234${N}€`, `-12${N}345,60${N}€`], pt: [`1${N}234${N}€`, `-12${N}345,60${N}€`] },
    USD: { en: ["$1,234", "-$12,345.60"], pl: [`1${N}234${N}USD`, `-12${N}345,60${N}USD`], pt: [`1${N}234${N}USD`, `-12${N}345,60${N}USD`] },
    PLN: { en: [`1,234${N}zł`, `-12,345.60${N}zł`], pl: [`1${N}234${N}zł`, `-12${N}345,60${N}zł`], pt: [`1${N}234${N}zł`, `-12${N}345,60${N}zł`] },
  };
  const wrong = [];
  for(const [currency, languages] of Object.entries(table)) for(const [lang, [whole, cents]] of Object.entries(languages)) {
    const got = [I18N.money(lang, 1234, 0, currency), I18N.money(lang, -12345.6, 2, currency)];
    if(got[0] !== whole || got[1] !== cents) wrong.push(`${currency} ${lang}: ${JSON.stringify(got)}`);
  }
  ok("an amount is written in each of the three currencies in each language: the euro €1,234 and 1 234 €, the dollar $1,234 and 1 234 USD, the zloty 1,234 zł and 1 234 zł, with the minus before the whole",
    !wrong.length && langs.length === 3, wrong.join(" | "));
  ok("the euro is the currency of an amount which names none, in each language, as it was", langs.every(l => I18N.money(l, 5.5, 2) === I18N.money(l, 5.5, 2, "EUR") && I18N.money(l, 5.5, 2).includes("€")));
  ok("the sign of a currency in a language, the code where it has none: the dollar $ in English and USD in the others; any other currency by its code in all",
    I18N.sign("en", "USD") === "$" && I18N.sign("pl", "USD") === "USD" && I18N.sign("pt", "USD") === "USD" && langs.every(l => I18N.sign(l, "EUR") === "€" && I18N.sign(l, "PLN") === "zł"
      && I18N.sign(l, "GBP") === "GBP" && I18N.sign(l, "CHF") === "CHF" && I18N.sign(l) === "€"));
  ok("an amount of any other currency is the number and its code after it, in every language: 1,234 GBP and 1 234 GBP", I18N.money("en", 1234, 0, "GBP") === `1,234${N}GBP`
    && I18N.money("pl", 1234, 0, "GBP") === `1${N}234${N}GBP` && I18N.money("pt", -5, 2, "CHF") === `-5,00${N}CHF`);
  ok("a value which is no number is a dash in every currency, and one which rounds to nothing has no minus: -0.4 is $0 and 0 zł",
    ["EUR", "USD", "PLN"].every(c => langs.every(l => I18N.money(l, NaN, 0, c) === "–" && I18N.money(l, Infinity, 2, c) === "–"))
    && I18N.money("en", -0.4, 0, "USD") === "$0" && I18N.money("pl", -0.4, 0, "PLN") === `0${N}zł`);
}
// the texts of the move of an instrument to the equities, and of the import which puts everything there
{
  const places = (key) => langs.map(l => [...I18N.placeholders(strings[key][l])].sort().join());
  const same = (key, names) => places(key).every(p => p === [...names].sort().join());
  const moved = "flash_instrument_moved";
  ok("the sentence which says where an instrument went has its name and its category in every language, and is no warning (no prefix warn_)",
    langs.every(l => !!strings[moved]?.[l]) && same(moved, ["category", "name"]) && !moved.startsWith("warn_"));
  ok("its key stands beside flash_instrument_added and flash_instruments_saved, and is a prefix of no key of the file and has none for a prefix",
    ["flash_instrument_added", "flash_instruments_saved"].every(k => !!strings[k])
    && !Object.keys(strings).some(k => k !== moved && (k.startsWith(moved) || moved.startsWith(k))));
  ok("the help of the folded panel of the bonds' tab names the category and the tab an instrument moves to, in every language, and its title has no place to fill",
    same("bond_other_help", ["category", "tab"]) && same("bond_other_title", []));
  const old = /bond fund|fundusz obligacji|fundo de obriga/i;
  ok("no text of that panel and of the import's help says any more that a bond fund is among the bonds: the import puts everything among the equities, in every language",
    ["bond_other_title", "bond_other_help", "new_xtb_help", "import_help", "import_again_help", "import_preview_help"].every(k => !strings[k] || langs.every(l => !old.test(strings[k][l]))) && same("new_xtb_help", []));
  ok("the help of the folded panel says in every language that an ETF of bonds is a share, with the Bucket column to choose in",
    langs.every(l => strings.bond_other_help[l].includes(strings.col_bucket[l]) && /ETF/.test(strings.bond_other_help[l])));
}
ok("unknown language falls back to English", I18N.t("xx", "tab_dashboard") === strings.tab_dashboard.en);
ok("nothing given counts as 0, a value that is no number shows as –", I18N.number("en", undefined) === "0"
  && I18N.money("pl", null).replace(/\s/g, " ") === "0 €" && I18N.money("en", NaN) === "–" && I18N.number("pl", "abc", 2) === "–"
  && I18N.money("en", Infinity) === "–");

done();
