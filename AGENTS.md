# 🤖 LLM brief: Fortress Wallet

Written for a language model working in this folder, after the workspace's brief one level up.
Kept short on purpose: what a change has to keep, and what holds it.

**Map** is `docs/structure.md`: its tree names every file but the kit's copies.

**Docs**: the README is for a person who has never seen the code, at most 200 lines; every detail lives in a file of `docs/`, one subject a file, linked from the README. `.tests/docs.test.cjs` holds the length, the links and the table of suites.

**Layers** of `scripts/core`, each reaching only downwards: plain helpers (`base`, `browser`, `dates`, `chart-math`, `i18n`, `links`, `xlsx`, `config`), the wallet logic in `wallet/`, which runs in Node (`Crypt`, which seals the text of a file with a password, too), and what reaches outside the wallet (`store`, `local-file`, `remember`, `online`). The views are `scripts/*.jsx`; `scripts/ui/` is the kit's copy.

**Modules**: a file of `scripts/core` is one `const Name = (() => { … })();` named after it (`i18n.js` makes `I18N`), listed in `.tests/core.test.cjs` with what it reaches, giving only what another file reads. No function in it is over 100 lines, a function it gives has a comment above it, and a shape is described once, where it is made.

**Changes** of the wallet are functions of the logic (a wallet begun in the page, `Start.fresh` and `Store.openNew`, the categories it keeps, `Start.keep`, the currency it counts in, `Start.base`, an account, `Cash.open` and `Cash.close`, a currency, `Rates.add` and `Rates.remove`, a bond (of a Polish series, `Bonds.add`, of a general type, `Bonds.addGeneric`), and its rates, `Bonds.saveRates`, the one table of a category, `Holdings.save`, a purchase in one step, `Purchases.record` and `Purchases.hold`, the plan of investing, `Settings.savePlan`, too; and the sealing of the file with a password, `Store.sealWith` and `Store.unseal` with the ring `Crypt` makes, which `Password.jsx` calls and whose refusals it writes beside its own field, as `docs/encryption.md` says): each checks first, refuses with `Rules.RuleError(key, vars)` and then has changed nothing. A view collects the fields, calls through `app.attempt` and shows what comes back; the numbers it shows come from `Valuation`, `Plan` and `Bonds` (what a bond is worth on a day is `Series`'), not from its own sums. The page and the tools share one reader and one import (`Xlsx`, `Xtb`): a tool is the file, the arguments and what is printed, nothing of the logic.

**Views**: `XView` lives in `X.jsx`, what views share in a file without a view (the steps of a new project are put together of the panels the tabs use, never copies of them); a top-level name only its file reads starts with `_`. A function at the top of a view's file is no longer than 100 lines: a view is put together from panels. `.tests/views.test.cjs` holds this.

**Browser**: the first script of `app.html` checks what the browser has, from one list (`docs/browsers.md`): a browser without the core gets a message in place of the app, one without an extra gets that feature drawn without it, through `Browser.can`. A thing the code starts to need goes into that list, and `.tests/browser.test.cjs` fails until it does.

**Categories**: what the app knows of each is in `Categories` and in one table of the views; `.tests/core.test.cjs` lists the files which name one. `docs/structure.md` says what a new one takes.

**Texts** are keys of `locales/translations.toml`, in three languages with the same `{placeholders}`, written whole wherever the code names one. The prefix `warn_` of a key is behaviour: a refusal with such a key is shown as a warning, any other as an error (`Rules.level`).

**Format**: a new key of the wallet file goes by "Changing the format" in `docs/format.md`. A file sealed with a password is an envelope and no wallet: its shape is in `docs/encryption.md` and it has no number of the format.

**Style**: English; a file opens with its path, an empty comment line and what it holds; a test's name is a sentence.

**Checks** are `tonka test fortress_wallet` from one level up, one suite `node .tests/<name>.test.cjs`. A suite is named after the module it tests (the table in `docs/tests.md`), takes `ok` from `.tests/check.cjs` (a made-up zip, .xlsx or XTB export from `.tests/export.cjs`), and a rule about the text of the code is a function of sources, shown to find a breach made up for it. Only `prices` and `tools` write temporary files; the rest run in memory. No check is removed or weakened. The views run in no suite, only what can be read off their text is checked there; what they show is held by the walks of the slow checks, and a change of it needs a look in the browser too.

**Slow checks** are `node tools/checks.cjs all` from this folder ("The slow checks" in `docs/tests.md`): the walks of the page in a headless browser, random probes, deliberate breakages, in `.checks/`; no part of `tonka test`. A tranche which changes a view changes its walk in `.checks/walks`; one which adds logic adds its breakages to `.checks/breakages` (and a probe where the rule is a count). The whole layer took 3 hours 14 minutes on 16 cores the last time it was measured: it is run at the very end of a series of tranches, or when the owner asks, not after each one; a tranche runs only the walk or the breakages it touched, by name. The layer reads nothing of `data/` but the example. On GitHub a push gets the tests and one walk (`.github/workflows/ci.yml`), a pull request the whole layer (`.github/workflows/slow.yml`, `docs/tests.md`), and the job `slow` is the one check to require: it lives in `slow.yml` alone, because a job a push skips counts as passed.

**Plan** is `ROADMAP.md`, kept by whoever builds a tranche: it moves the tranche to Done with the commit of the one before and brings the rest up to date; a map of the tranches, not an instruction; what a tranche builds is what its prompt says.

**Place** is this folder. What the work of building makes (plans, prompts, reports, notes, screenshots and the copies a check is tried on) lies in `work/`: git keeps it out, and so do the map and the copies of the slow checks, so it is never published. A model writes nothing outside the folder; what the tools write elsewhere is theirs (the temporary folder, the session's scratchpad and memory). Beyond the folder it reads only the workspace's brief one level up, the `tonka` CLI and the kit there, and the browser of the walks. A copy of the tree is `git ls-files -co --exclude-standard`, never the folder whole (it holds `data/` and `work/`).

**Private** is everything in `data/` but `wallet.example.json`; `work/` is kept out of git as well.
