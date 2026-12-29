// .tests/translations.test.cjs
//
// locales/translations.toml: every key has every language, placeholders match the
// English text, every key stands whole in the code, between quotes, and every text the
// code names as a key is one; the texts of the last step of a new project (the Prices panel, where the project is kept); the steps
// of the download from XTB (every button of XTB named as the owner reads it, in the three languages of XTB).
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

ok("the places a number needs are its own between the least and the most asked, no zero at the end it can do without, and no number needs the least",
  [[2, 0, 4, 0], [0.5, 0, 4, 1], [2.25, 0, 4, 2], [0.1234, 0, 4, 4], [25, 2, 4, 2], [0.5, 2, 4, 2], [0.125, 2, 4, 3], [0.1234, 2, 4, 4], [12.34567, 2, 4, 4], [0.00004, 2, 4, 2], [-0.5, 0, 4, 1], ["3.50", 0, 4, 1], [16.6666666667, 2, 4, 4]]
    .every(([x, min, max, want]) => I18N.places(x, min, max) === want)
  && [NaN, "x", Infinity, undefined].every(x => I18N.places(x, 2, 4) === 2) && I18N.places(0.25) === 2 && I18N.places(1e21, 0, 4) === 0);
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
  ok("its key stands beside flash_instruments_saved, and is a prefix of no key of the file and has none for a prefix",
    ["flash_instruments_saved"].every(k => !!strings[k])
    && !Object.keys(strings).some(k => k !== moved && (k.startsWith(moved) || moved.startsWith(k))));
  ok("the help of the folded panel of the bonds' tab names the category and the tab an instrument moves to, in every language, and its title has no place to fill",
    same("bond_other_help", ["category", "tab"]) && same("bond_other_title", []));
  const old = /bond fund|fundusz obligacji|fundo de obriga/i;
  ok("no text of that panel and of the import's help says any more that a bond fund is among the bonds: the import puts everything among the equities, in every language",
    ["bond_other_title", "bond_other_help", "new_xtb_help", "import_help", "import_again_help", "import_preview_help"].every(k => !strings[k] || langs.every(l => !old.test(strings[k][l]))) && same("new_xtb_help", []));
  ok("the help of the folded panel says in every language that an ETF of bonds is a share, with the Bucket column to choose in",
    langs.every(l => strings.bond_other_help[l].includes(strings.col_bucket[l]) && /ETF/.test(strings.bond_other_help[l])));
}
// the steps of the download from XTB, in the import panel: seven steps of one list and two notes, in every language, without a place to fill; each step
// names the buttons of XTB it speaks of, in the language of the page between its quotes first and the other two names after it; the refusal of a file
// which is no export of XTB sends to the section by its title. The names are written out here, from the owner's own XTB (Polish, English, Portuguese).
{
  const NAMES = [[["Moje Transakcje", "My Trades", "As minhas transações"]], [["Historia konta", "Account history", "Histórico da conta"], ["Operacje gotówkowe", "Cash operations", "Operações em numerário"]],
    [["Eksport", "Export", "Exportar"]], [["Historia raportów", "History reports", "Relatórios de histórico"], ["Nowy raport", "New report", "Novo relatório"]],
    [["Wszystko", "All", "All"]], [], [["Wygeneruj", "Generate", "Gerar"], ["Pobierz raport", "Download report", "Baixar relatório"]]];
  const QUOTES = { pl: ["„", "”"], en: ["“", "”"], pt: ["«", "»"] };
  const COLUMN = { pl: 0, en: 1, pt: 2 };
  /** What the seven steps in language `l` lack: a name of an XTB button in the quotes of the language, or one of the other two names after it. */
  const lacking = (steps, l) => NAMES.flatMap((names, i) => names.flatMap(n => {
    const own = QUOTES[l][0] + n[COLUMN[l]] + QUOTES[l][1], at = (steps[i] || "").indexOf(own);
    if(at < 0) return [`step ${i + 1}: ${own}`];
    return n.flatMap((name, c) => c === COLUMN[l] || (steps[i] || "").indexOf(name, at) > at ? [] : [`step ${i + 1}: ${name} after ${own}`]);
  }));
  const stepKeys = [1, 2, 3, 4, 5, 6, 7].map(k => "import_step_" + k), noteKeys = ["import_steps_new", "import_steps_zip"];
  ok("the section of the steps of the download has a title, seven steps and two notes in every language, none with a place to fill, and none of its keys is the prefix of another key",
    ["import_steps_title", ...stepKeys, ...noteKeys].every(k => langs.every(l => !!strings[k]?.[l]) && !I18N.placeholders(strings[k].en).size)
    && stepKeys.every(k => !Object.keys(strings).some(o => o !== k && (o.startsWith(k) || k.startsWith(o)))));
  ok("every step names the buttons of XTB it speaks of: in the language of the page between its quotes, the names of the other two languages after it, in the order of the steps",
    langs.every(l => !lacking(stepKeys.map(k => strings[k][l]), l).length), langs.map(l => lacking(stepKeys.map(k => strings[k][l]), l).join("; ")).join(" | "));
  ok("the steps end at the download: the last one names the button of the download, and the sixth the account in EUR and the fifth the whole period",
    langs.every(l => strings.import_step_7[l].includes(NAMES[6][1][COLUMN[l]]) && strings.import_step_6[l].includes("EUR") && strings.import_step_5[l].includes("All")));
  ok("the first note names the window of the old reports, in the quotes of the language, and the second says the zip needs no unpacking, in every language",
    langs.every(l => strings.import_steps_new[l].includes(QUOTES[l][0] + NAMES[3][0][COLUMN[l]] + QUOTES[l][1]) && /zip/i.test(strings.import_steps_zip[l])));
  ok("the refusal of a file which is no export of XTB names the section of the steps by its title, in every language",
    langs.every(l => strings.err_xtb_sheets[l].includes(strings.import_steps_title[l])));
  // the two things the owner called a must, said in words written out here (not read from the file): the sixth step asks to tick ONE account in EUR and
  // the fifth says that the whole period is a must; `unsaid` is what the fifth and the sixth step in language `l` lack of them
  const PHRASES = { pl: { one: "JEDNO konto w EUR", must: "To obowiązkowe" }, en: { one: "ONE account in EUR", must: "This is a must" }, pt: { one: "UMA conta em EUR", must: "É obrigatório" } };
  const unsaid = (step5, step6, l) => [...(step6.includes(PHRASES[l].one) ? [] : ["step 6: " + PHRASES[l].one]), ...(step5.includes(PHRASES[l].must) ? [] : ["step 5: " + PHRASES[l].must])];
  ok("the sixth step says in every language that ONE account in EUR is ticked (not all of them, not another currency), and the fifth that the whole period is a must",
    langs.every(l => !unsaid(strings.import_step_5[l], strings.import_step_6[l], l).length), langs.map(l => unsaid(strings.import_step_5[l], strings.import_step_6[l], l).join("; ")).join(" | "));
  // the same searches, shown to find a breach made up for them
  const real = (l) => stepKeys.map(k => strings[k][l]);
  const allAccounts = strings.import_step_6.pl.replace("JEDNO konto w EUR", "wszystkie konta w EUR");
  const otherCurrency = strings.import_step_6.en.replace("ONE account in EUR", "ONE account in USD");
  const noMust = strings.import_step_5.pl.replace("To obowiązkowe: potrzebna", "Potrzebna");
  ok("the search for what the fifth and the sixth step must say finds a sixth step for all the accounts, one for another currency (its second sentence still names EUR) and a fifth without its sentence of a must, and lets the real texts be",
    unsaid(strings.import_step_5.pl, allAccounts, "pl").length === 1 && unsaid(strings.import_step_5.en, otherCurrency, "en").length === 1 && unsaid(noMust, strings.import_step_6.pl, "pl").length === 1
    && otherCurrency.includes("EUR") && allAccounts !== strings.import_step_6.pl && noMust !== strings.import_step_5.pl && langs.every(l => !unsaid(strings.import_step_5[l], strings.import_step_6[l], l).length));
  const swapped = real("en"); [swapped[1], swapped[2]] = [swapped[2], swapped[1]];
  const renamed = real("pl").map((s, i) => i === 2 ? s.replace("Eksport", "Eksportuj") : s);
  const bare = real("pt").map((s, i) => i === 3 ? s.replace("Novo relatório", "relatório novo") : s);
  const unquoted = real("en").map((s, i) => i === 0 ? s.replace(/[“”]/g, "") : s);
  const dropped = real("en").map((s, i) => i === 6 ? s.replace(/ \(Gerar[^)]*\)/, "").replace(/\(Wygeneruj[^)]*\)/, "").replace("Generate", "Make") : s);
  ok("the search for a name of an XTB button which is missing finds a steps' list which lacks one: a step out of its place, a name changed, a name only in another language, a missing quote",
    lacking(swapped, "en").length > 0 && lacking(renamed, "pl").length > 0 && lacking(bare, "pt").length > 0 && lacking(unquoted, "en").length > 0 && lacking(dropped, "en").length > 0
    && !lacking(real("en"), "en").length);
}
// the two lines of the worth against what was put in: the dashboard's is money from outside, the tabs' the purchase cost; the words are written out here
{
  const langs = ["en", "pl", "pt"];
  const NAMED = { legend_cost: { en: "Purchase cost", pl: "Koszt zakupu", pt: "Custo de compra" }, legend_contributed: { en: "Put in", pl: "Wpłacone", pt: "Entradas" } };
  ok("the tabs call the cost of what is held the purchase cost, and the dashboard calls the money from outside what was put in, in every language",
    Object.entries(NAMED).every(([k, by]) => langs.every(l => strings[k]?.[l] === by[l])));
  ok("no text of the cost of purchase calls it what was put in, or invested: not the legend, the title of the chart, nor its help",
    langs.every(l => ["legend_cost", "market_history_title", "bond_history_title", "market_history_help"].every(k => !/wpłacon|put in|invested|investido/i.test(strings[k][l]))
      && strings.market_history_help[l].includes(NAMED.legend_cost[l])));
  ok("the explanation under the chart of the dashboard says that money from outside is what counts and that a move inside the wallet changes nothing, in the words of the owner's sentence in Polish",
    strings.contributed_help.pl === "Pieniądze z zewnątrz: wpłaty na konta i zakupy, minus wypłaty. Przesunięcia wewnątrz portfela, np. sprzedaż obligacji na konto, nic tu nie zmieniają."
    && langs.every(l => !I18N.placeholders(strings.contributed_help[l]).size));
  ok("the help of the money of a sale says how to record a sale after which the money stays: with the type of a sale, and not the adjustment of a quantity, in every language",
    langs.every(l => strings.proceeds_help[l].includes(strings.tx_sell[l]) && strings.proceeds_help[l].includes(strings.tx_adjust[l])));
}
// the fixed period of the loan and the rate after it: the fields, the line under them, the notes of the fee and the refusals
{
  const langs = ["en", "pl", "pt"];
  const holds = (key, names) => langs.every(l => [...I18N.placeholders(strings[key][l])].sort().join() === names.sort().join());
  ok("the fields of the fixed period are named in every language, the rate after it says it is an assumption of the owner's and that the app does not fetch it, and the fee says it is the one after the period",
    langs.every(l => ["field_fixed_months", "field_variable_rate", "field_variable_fee"].every(k => strings[k][l] && !I18N.placeholders(strings[k][l]).size))
    && /Euribor/.test(strings.field_variable_rate_help.pl) && /nie pobiera/.test(strings.field_variable_rate_help.pl)
    && /does not fetch/.test(strings.field_variable_rate_help.en) && /Euribor/.test(strings.field_variable_rate_help.pt) && /não obtém/.test(strings.field_variable_rate_help.pt)
    && strings.field_variable_fee.pl.startsWith("Prowizja") && /after the fixed period/.test(strings.field_variable_fee.en) && /após taxa fixa/.test(strings.field_variable_fee.pt)
    && /nadpłat/.test(strings.field_variable_fee_help.pl) && /prepayment/.test(strings.field_variable_fee_help.en) && /amortização antecipada/.test(strings.field_variable_fee_help.pt));
  ok("the line of the periods has the years and the months of each and the day the second begins; the one of a loan fixed to the end has the first only",
    holds("loan_periods", ["fy", "fm", "vy", "vm", "date"]) && holds("loan_periods_all_fixed", ["fy", "fm"]));
  ok("the note of the fee of a day says its percent in both periods, in every language, and the note of the simulator both fees",
    holds("loan_fee_in_fixed", ["pct"]) && holds("loan_fee_after_fixed", ["pct"]) && holds("sim_fee_by_period", ["fixed", "variable"])
    && langs.every(l => strings.loan_fee_in_fixed[l] !== strings.loan_fee_after_fixed[l]));
  ok("the notes of the loan's numbers have their places: the day of the end of the period, the rate after it, the change of the rate in the chart, and the advice's",
    holds("loan_fixed_remaining_help", ["date"]) && holds("loan_payment_after_help", ["rate"]) && holds("loan_rate_change_note", ["date", "from", "to"])
    && holds("rec_prepay_change", ["date", "rate"]));
  ok("the refusals of the fixed period are errors with their places: the whole number, the term the period may not pass, and the rate which needs the period; none is a warning",
    holds("err_value_whole", ["field"]) && holds("err_fixed_over_term", ["fixed", "term"]) && holds("err_variable_needs_fixed", [])
    && ["err_value_whole", "err_fixed_over_term", "err_variable_needs_fixed", "val_fixed", "val_needs_fixed"].every(k => !/^warn_/.test(k)));
}
// the advice of a refusal of the go-between: the same words serve the search and the price of a day, so it says to type it in by hand, not to type a paper in
{
  const langs = ["en", "pl", "pt"];
  const KEYS = ["ask_refused_limit", "ask_refused_key", "ask_refused_plan", "ask_refused_symbol", "ask_refused_unsent"];
  const HAND = { en: "by hand", pl: "ręcznie", pt: "à mão" };
  const OLD = { en: /type (the|a) paper|paper (in )?by hand/i, pl: /papier ręcznie|wpisz papier/i, pt: /título à mão|escreva o título/i };
  const advice = (text, l) => text.includes(HAND[l]) && !OLD[l].test(text);
  ok("a refusal of the go-between advises to type it in by hand, in every language, and not to type a paper in: the same words serve the search and the price of a day",
    KEYS.every(k => langs.every(l => advice(strings[k][l], l))));
  ok("the search for the old advice finds one which tells to type the paper by hand in each language, and one with no advice at all",
    langs.every(l => !advice(l === "en" ? "Ask again tomorrow, or type the paper in by hand." : l === "pl" ? "Zapytaj jutro albo wpisz papier ręcznie." : "Pergunte amanhã, ou escreva o título à mão.", l)
      && !advice("Ask again tomorrow.", l)));
}
// the targets are set in the panel "My plan" of the dashboard, not in the settings: the texts which send somewhere say so, in every language
{
  const langs = ["en", "pl", "pt"];
  const LITERAL = ["note_no_buy_categories", "note_plan_nobody"]; // written out whole in the file: they name the panel as plan_title reads in the language
  const PLACEHOLDER = ["flash_category_added", "add_category_note"]; // take the name of the panel and of the tab as placeholders
  const SENDS_TO_SETTINGS = /(Settings|Ustawienia|Defini..es)\s*(→|->)/;
  const SENDS_TO_TARGETS = /(Settings|Ustawienia|Defini..es)\s*(→|->)\s*(targets|cele|objetivos)/i; // the buckets of the settings are still there to be sent to
  const sendsToPanel = (text, l) => text.includes(strings.plan_title[l]) && !SENDS_TO_SETTINGS.test(text);
  ok("the notes of a plan nobody takes part in name the panel My plan as it reads in their language, and none sends to the settings",
    LITERAL.every(k => langs.every(l => sendsToPanel(strings[k][l], l))), LITERAL.join(", "));
  ok("the texts of a category added take the name of the panel and of the dashboard tab, not of the settings tab",
    PLACEHOLDER.every(k => langs.every(l => strings[k][l].includes("{plan}") && strings[k][l].includes("{dashboard}") && !strings[k][l].includes("{settings}"))));
  ok("no text of the file sends to the targets of the settings, in any language",
    !Object.keys(strings).filter(k => k !== I18N.META).some(k => langs.some(l => SENDS_TO_TARGETS.test(strings[k][l] || ""))));
  ok("the chart of the calculator is named for the plan in every language: its title holds the name of the panel My plan", langs.every(l => strings.chart_before_after[l].includes(strings.plan_title[l])));
  ok("the search for a text which sends to the targets of the settings finds one in each language, and none which names the panel",
    langs.every(l => SENDS_TO_TARGETS.test(l === "en" ? "(Settings → targets)" : l === "pl" ? "(Ustawienia → cele)" : "(Definições → objetivos)")
      && sendsToPanel("(" + strings.plan_title[l] + ")", l)
      && !sendsToPanel("(" + strings.tab_settings[l] + " → x)", l)));
}
ok("unknown language falls back to English", I18N.t("xx", "tab_dashboard") === strings.tab_dashboard.en);
ok("nothing given counts as 0, a value that is no number shows as –", I18N.number("en", undefined) === "0"
  && I18N.money("pl", null).replace(/\s/g, " ") === "0 €" && I18N.money("en", NaN) === "–" && I18N.number("pl", "abc", 2) === "–"
  && I18N.money("en", Infinity) === "–");

done();
