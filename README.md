# 🏰 Fortress Wallet

**Fortress Wallet** is a personal net-worth tracker that runs entirely in your browser. It covers an investment portfolio (ETFs, stocks, precious metals, bonds), cash, a home and a mortgage with prepayments. Your wallet is one JSON file that lives **on your device** and never touches a server. The interface is available in **English, Polish and Portuguese**.

Built with [TonkaJSX](https://github.com/Xaeian/TonkaJSX) and its TonkaUI kit: no bundler, no modules, a single static `index.html` when built.

![TonkaJSX](https://img.shields.io/badge/TonkaJSX-1.2-d8a57f)
![Static](https://img.shields.io/badge/hosting-static%20files-success)
![Data](https://img.shields.io/badge/data-your%20file-blue)
![Languages](https://img.shields.io/badge/i18n-EN%20%7C%20PL%20%7C%20PT-blue)

<!-- Add screenshots to docs/ and uncomment:
![Dashboard](docs/dashboard.png)
![Mortgage](docs/mortgage.png)
-->

---

## Why?

A spreadsheet stopped being enough once a mortgage joined the portfolio. Fortress Wallet:

- answers **"I have X € – what should I buy, and how many units?"** without ever selling anything,
- tracks **net worth** including the home and the outstanding mortgage,
- shows **what a prepayment is really worth** after the fee, and compares shortening the term with lowering the payment,
- keeps **your data yours**: the page is static files, and the wallet is a file you open from your own device.

## Features

| View | What it does |
|---|---|
| **Dashboard** | Net worth, allocation vs target, portfolio treemap, net worth history, drift of each ETF from its target |
| **Market** | The equities' tab, there while the wallet has the category: buckets vs their planned shares (editable, add your own), each bucket's instruments and their percentages, what to buy for an amount, instruments moved between buckets, prices and price symbols edited in a table, exchange rates (one click for today's ECB rates), new instruments, and a download of the missing prices and rates, which first shows what it sends and where |
| **Precious metals**, **Bonds** | A tab for each other category the wallet has, under its name: its buckets which hold something, the same instrument table and add form for its instruments, the download of prices and the exchange rates. The bonds' tab has more: a table of the bonds in the currency each is held in (units, the price paid, the days of purchase and maturity, the price; what they cost, are worth and gained), its sums by currency and in EUR, and for each currency what the bonds earned, year by year |
| **Cash** | Cash accounts: roles, currencies and balances; in a wallet without any category, the exchange rates too |
| **Transactions** | Buy / sell / adjust, cash deposits and withdrawals; deleting a transaction undoes it |
| **Contribution calculator** | Amount → emergency fund → prepayment pot → purchases by target; record the whole plan with one click |
| **Mortgage & home** | Payments (from the schedule or a bank statement), prepayments with a preview of their effect, balance and interest charts, yearly prepayment simulator |
| **Recommendations** | Automatic hints (emergency fund, limits, drift, stale prices, bond maturities, price alerts) + your strategy notes in Markdown |
| **Settings** | Language, which categories the wallet has and their allocation targets, buckets, budget |
| **Data & privacy** | How the app works in plain words, remembering the wallet file (off by default), what the browser holds now with a button that removes it, and whom the page talks to |

Also:
- 🌐 English / Polish / Portuguese, switchable at any time, remembered in your wallet file,
- 🌗 light and dark theme, remembered in your wallet file too,
- 📱 works on a phone (the layout adapts; you download the changed file),
- 📸 a net-worth snapshot on every change, which feeds the history chart.

## Where your data lives

In one file on your device. **File → Open a file.** In Chrome and Edge on a computer the app saves straight back into that file after every change. In other browsers (phones, Firefox, Safari) you **download** the updated file. The file holds everything: money, settings, theme, language and the price service key. It is not encrypted.

If the file changes on the disk while it is open here (a tool from `tools/`, another tab), the app does not write over it: it says so and lets you read the file again or write your version over it.

Nothing of it is sent to the server that hosts the page. Two outside services are asked after a click, and get only what [Security](#security) names.

### What the browser remembers

**The app is cookie-free, and by default it keeps nothing in the browser.** A visit starts with the example data, in the browser's language and the system's theme.

One thing can be switched on in **Data & privacy**: remembering the open file. What is stored is a link to the file as the browser hands it out, with no content and no path, in IndexedDB (database `fortress-files`). The file is offered as **Open …** on the next visit. When the browser is told to allow it on every visit (Chrome 122 and newer), it opens by itself. The same page lists everything stored right now, including leftovers of older versions, and removes it with one button. It also explains in plain words how the app works and whom it talks to.

All of this is in `scripts/core/remember.js`. `privacy.test.cjs` reads every source, the UI kit's copy included, and finds browser storage in no other file; it reads the text, while what the browser enforces is the page's policy (below).

The browser's cache of web requests is another place, and the questions to the two outside services bypass it (`cache: "no-store"`, for the **ECB rates** button and a download of prices alike): neither a question nor its answer is kept there, and none is answered from what is there. So the address of a price question, which holds your key, is not left in it, and a second click gets the rates as the service has them then. The page's own files go through that cache like any page's.

## Security

- The page requests data from its own server, and from two outside services after a click: the exchange rate service (`api.frankfurter.dev`: the **ECB rates** button of the exchange rates panel, which stands at the bottom of every category's tab, or of **Cash** in a wallet without a category, and a download of prices) and the price service (`www.alphavantage.co`: a download of prices only). The Content Security Policy in `app.html` names these three and the browser enforces it. It makes leaking harder; it cannot protect against someone who controls the server, because they control the page and its policy. It covers requests, not leaving the page: a clicked link goes where it leads, so links in the notes of a wallet file work only towards web pages and e-mail addresses (`scripts/core/links.js`).
- **What the services get.** The rate service: your currencies' three-letter codes, in a download also the first day of the period. The price service: your key, and one symbol with each question (the `price_symbol` of an instrument held; `GOLD` or `SILVER` for a metal). No quantities, amounts, transactions, names or file go to either. Each sees your IP address, your browser and the address of the page. The price window says all of it, with the hosts, symbols, codes and day in bold, before you click **Download**. No question to either goes through the browser's cache (see [What the browser remembers](#what-the-browser-remembers)).
- **The price service key** is kept in your wallet file only, which is not encrypted. The page shows it covered but for its last four characters and sends it to the price service as the `apikey` parameter of each question about prices; what comes back is shown with the key blanked out. The key is part of such a question's address, so the browser's own developer tools show it while they are open: the network panel for every question, the console for one which fails.
- **Give the app an address of its own** (`wallet.example.com`, not `example.com/wallet`). Browser storage and file permissions belong to the whole address, so every page of a shared one has them.
- Build with `-i -f`, so that no code or font is fetched from elsewhere; `.tests/build.test.cjs` checks a built `index.html` for it. A file over the size limit stays linked, and **Data & privacy** lists every server the page has fetched from.
- **The whole policy is in `app.html`**, and the build carries it into `index.html`: the page brings its rules along, and the server needs no configuration for them. The same policy serves `tonka serve`, so it names the servers the libraries and fonts come from while developing (`unpkg.com`, `lib.tonkajsx.com`, `font.tonkajsx.com`); a page built with `-i -f` has them inside and fetches nothing from those servers. What a page cannot set for itself (refusing to be shown inside another site's frame, HTTPS only) is the server's: most hosting does it already.
- **Keep your wallet outside the project folder**, for example in your documents. `tonka serve` hands out the folder's files and may be reachable from your network. Git ignores `data/` (all but the example) and the tools' copies (`*.backup-*`) as a second line of defence, not as a place for the wallet.
- Upload the built files only, never the project folder.

## Quick start

You need [Node.js](https://nodejs.org) and TonkaJSX:

```bash
git clone https://github.com/Xaeian/TonkaJSX.git
cd TonkaJSX
npm install
npm link                      # the `tonka` command works everywhere now

# put this project inside the TonkaJSX workspace
git clone https://github.com/<your-username>/fortress_wallet.git

tonka serve fortress_wallet   # http://localhost:3000
```

The app opens with example data (made-up numbers). Use **File** to open your own wallet, or start editing and save it.

### Build and deploy

```bash
tonka build fortress_wallet -i -f -s -c   # one self-contained index.html (+ .gz/.br)
tonka test fortress_wallet                # build.test.cjs now checks the built page
tonka deploy fortress_wallet              # to the folder or Worker named in app.ini [deploy]
```

The built page needs these files next to it (already listed in `app.ini` → `include`):

```
index.html
fortress.svg
locales/translations.toml
data/wallet.example.json
```

Any static hosting works: your own server, Cloudflare, GitHub Pages. Serve it over **HTTPS**, because opening and saving the file in place requires it. See [Security](#security) before publishing.

## Project structure

A standard TonkaJSX project: `.js` files load before `.jsx`, deeper folders first, everything is a global.

```
fortress_wallet/
├── AGENTS.md                 # the brief for a language model working in this folder
├── README.md                 # this file
├── app.html                  # entry for `tonka serve`, with the page's security policy
├── app.jsx                   # start-up: texts, wallet, app
├── app.ini                   # title, version, deploy target
├── jsconfig.json             # the editor's reading of the scripts
├── fortress.svg              # icon
├── locales/
│   └── translations.toml     # every text in the app, EN / PL / PT side by side
├── data/
│   └── wallet.example.json   # example wallet (made-up numbers)
├── scripts/
│   ├── core/                 # plain JS, no JSX – the part that never depends on the views
│   │   ├── wallet/           # the wallet logic, a module a file; touches no DOM
│   │   │   ├── texts.js      #   texts, numbers and amounts in the wallet's language
│   │   │   ├── rules.js      #   the refusal of a change and its level, checks of typed numbers and dates
│   │   │   ├── categories.js #   the categories the app knows: their order, the key of their names, the targets of a new file, which are sold
│   │   │   ├── rates.js      #   exchange rates and their save, the currencies, EUR and back
│   │   │   ├── cash.js       #   cash accounts, their movements in cents and their table
│   │   │   ├── transactions.js #  buy, sell, adjust, remove; quantities
│   │   │   ├── buckets.js    #   a category's buckets, their percentages and saves
│   │   │   ├── bonds.js      #   the series a bond's name tells, what bonds cost and gained in their own currency, what they
│   │   │   │                 #     earned year by year, their saves
│   │   │   ├── instruments.js #   adding one, their table's save (a changed price series drops its prices and what was
│   │   │   │                 #     asked about it), sold out ones
│   │   │   ├── mortgage.js   #   the schedule, what prepaying is worth, changes of the loan checked against it
│   │   │   ├── valuation.js  #   positions, worth in EUR, net worth
│   │   │   ├── plan.js       #   contribution calculator, recording its plan, every line checked
│   │   │   ├── settings.js   #   the settings view's save, categories taken out and brought in, the price service key
│   │   │   ├── wallet-history.js # snapshots, stored prices, the history
│   │   │   ├── price-history.js #  what is missing of prices and rates, what to ask, what is taken of answers and
│   │   │   │                 #     remembered as asked
│   │   │   ├── advice.js     #   recommendations, a rule a subject
│   │   │   └── wallet-file.js #   format version, migrations, a new instrument, checks, JSON
│   │   ├── base.js           # small helpers: rounding, blanks, numbers, ids
│   │   ├── dates.js          # ISO dates of the calendar
│   │   ├── chart-math.js     # ranges of the history charts, axes of the charts
│   │   ├── i18n.js           # translations + number formats
│   │   ├── links.js          # where a link in the wallet's notes may lead
│   │   ├── config.js         # values from app.ini
│   │   ├── store.js          # the open wallet: source, checked changes, saving, a file changed elsewhere
│   │   ├── local-file.js     # local files (File System Access API / download)
│   │   ├── remember.js       # the only place that keeps anything in the browser
│   │   └── online.js         # the outside services and their addresses: ECB rates, the downloads of the tool and the page
│   ├── ui/                   # TonkaUI kit (copy, never edited here)
│   ├── App.jsx               # shell, navigation, file status, banners, the context a view is given (`commit`, `say`, `attempt`)
│   ├── Dashboard.jsx         # the view of the dashboard
│   ├── Market.jsx            # the view of the equities
│   ├── Category.jsx          # the view of any other category
│   ├── Cash.jsx              # the view of the cash accounts
│   ├── Transactions.jsx      # the view of buying, selling and cash movements
│   ├── Calculator.jsx        # the view of the contribution calculator
│   ├── Mortgage.jsx          # the view of the home and the mortgage
│   ├── Recommendations.jsx   # the view of the hints and the notes
│   ├── Settings.jsx          # the view of the settings
│   ├── Privacy.jsx           # the view of data & privacy
│   ├── Instruments.jsx       # the instrument table and the add form of a category's tab
│   ├── Buckets.jsx           # a category's buckets: their shares and the instruments' targets, and the editors of both
│   ├── Bonds.jsx             # the panels of the bonds' tab: their table and the years
│   ├── Rates.jsx             # the exchange rates panel, at the bottom of every category's tab
│   ├── Plan.jsx              # a contribution plan as a table
│   ├── FileDialog.jsx        # open / save
│   ├── PriceDialog.jsx       # the download of prices: the key, what is sent, the run, its result, and the button which opens it
│   ├── Charts.jsx            # SVG charts, no library
│   └── Widgets.jsx           # metric, editable table, expander, note, slider; how the known categories look
├── styles/
│   ├── face/ ui/             # TonkaUI kit styles
│   └── app.css               # app styles and chart colours
├── tools/                    # Node scripts, run on your computer
│   ├── wallet.cjs            #   the app's scripts loaded into Node, reading and writing a wallet file
│   ├── import-xtb.cjs        #   the XTB import
│   ├── fetch-prices.cjs      #   price history and exchange rates
│   └── xlsx.cjs              #   the .xlsx reader
└── .tests/                   # `tonka test fortress_wallet`: a suite is a `.test.cjs` file here (see Tests)
    ├── source.cjs            #   how the suites read the scripts as text (no suite)
    ├── advice.golden.json    #   the hints as the app gave them, for core.test
    ├── core.test.cjs         #   the module rules, valuation, the calculator, the mortgage, the hints
    ├── market.test.cjs       #   the market view's rules
    ├── rules.test.cjs        #   the saves of the views and what they refuse
    ├── format.test.cjs       #   the file's version, keys, migrations and refusals
    ├── bonds.test.cjs        #   the series of a name, cost, gain, the years
    ├── history.test.cjs      #   stored prices, the history, the charts' ranges, the XTB import
    ├── store.test.cjs        #   saving the open wallet
    ├── online.test.cjs       #   the exchange rates
    ├── prices.test.cjs       #   the download of prices and rates, the services stood in for
    ├── gaps.test.cjs         #   what the wallet lacks, and what a run leaves remembered
    ├── download.test.cjs     #   the page's download
    ├── links.test.cjs        #   which links in the notes keep their address
    ├── remember.test.cjs     #   what the app keeps in the browser
    ├── privacy.test.cjs      #   a lint of the sources, and the page's policy
    ├── tools.test.cjs        #   the .xlsx reader, the copies the tools keep, the import
    ├── translations.test.cjs #   the keys, their languages, and their use in the code
    ├── views.test.cjs        #   what can be read off the text of the views
    └── build.test.cjs        #   the built index.html
```

`scripts/core` has no JSX, and its files lie in three layers, each reaching only its own and the ones below: the plain files (`base.js`, `dates.js`, `chart-math.js`, `i18n.js`, `links.js`, `config.js`) know nothing of the wallet; `wallet/` is the wallet logic, which touches no DOM; the rest (`store.js`, `local-file.js`, `remember.js`, `online.js`) reaches outside the wallet: files, the browser's storage, the services. The wallet logic with the plain files it needs runs in Node too (the tools and the tests load it, `CORE_FILES` in `tools/wallet.cjs` lists them), and would move to another framework with the `I18N` texts.

Each of those files is one **module**:

- After its header comment a file is a single declaration, `const Name = (() => { … return { … }; })();`, and the global is named after the file: `wallet-file.js` makes `WalletFile`, `local-file.js` makes `LocalFile`, `config.js` makes `Config` (`i18n.js` makes `I18N`).
- A module names another one, `I18N` included, only inside a function. Every file therefore loads on its own, and the order of loading does not matter.
- No local aliases of another module's functions: a call shows where it goes, as in `Dates.parse(x)`.
- A module reaches only its own layer and those below, and there is no cycle among them: the plain files reach no module of `wallet/`, and `wallet/` none of the outer layer.
- A module gives only what something outside its file reads: the app, the tools or the tests.

A new module goes into the layer it belongs to (`wallet/` for the wallet logic, beside it for the others; `CORE_FILES` in `tools/wallet.cjs` too, if the tools need it) and into `.tests/core.test.cjs` with the modules it reaches. The suite holds every file of `scripts/core` to these rules, the list and the sources to each other, every `Module.name` written in the app and the tools to a name the module gives, and every name a module gives to a reader. It also lists the files in which the id of a known category (`equities`, `metals`, `bonds`) stands between quotes, as a key or after a dot, each with its reason: what the app knows of the categories is in `Categories` and in the table of their looks (`CATEGORY_LOOKS` in `Widgets.jsx`), and a file which names one of them besides is a place more to change.

A view changes the wallet through a function of the logic: it collects the fields and calls it through `app.attempt`, which shows a refusal and tells the view whether the change was made. The function checks everything first; refusing, it throws `Rules.RuleError(key, vars)` and leaves the wallet as it was. `Rules.level` says how the refusal is shown, as a warning for a key which starts with `warn_`, as an error for any other. Only the language, the theme and the strategy notes are assigned by their views.

The views are the `.jsx` files of `scripts/` and `app.jsx`, loaded by name, so they share one global scope as the modules do. A view `XView` lives in `X.jsx`, and its file gives the other files nothing else. What several views use lies in a file with no view of its own. A name at the top level of a file which only that file reads begins with `_`, and one which another file reads does not; no view file needs another, not even round a circle. The views run in no suite, but `.tests/views.test.cjs` reads their text for these rules and for every component and function they use having a source.

## Translations

Every text lives in **`locales/translations.toml`**, with all languages side by side:

```toml
[flash_prepayment_booked]
en = "Prepayment of {amount} recorded."
pl = "Zaksięgowano nadpłatę {amount}."
pt = "Amortização antecipada de {amount} registada."
```

- Edit a text and reload the page.
- Keep the `{placeholders}` identical in every language.
- **Adding a language:** add it under `[_languages]` (e.g. `de = "Deutsch"`) and add a `de = "..."` line to every key. Anything missing falls back to English.
- A text is asked for by its whole key between quotes, never put together from pieces (`"cat_" + id`): where a name is chosen by a value, a table of whole keys does it.
- `tonka test fortress_wallet` checks that every key has every language, that placeholders match, that every key stands whole in the code, and that every text the code names as a key is one.

## The wallet file

Plain JSON that you can read, diff and back up. Keep your own file outside the project folder (see [Security](#security)).

A file whose values the app cannot use (text where a number belongs, a negative price, an exchange rate of 0, a date the calendar does not have, an id such as `__proto__`) is refused, with the places to correct named; nothing in it is repaired without you. A date is written `YYYY-MM-DD`; a time after it is allowed.

Instruments, transactions, cash accounts and their movements, and events of the mortgage are told apart by their `id`. A transaction, account, movement or event with none, or an empty one, gets it when the file is opened, as an instrument without the key does.

A change made in the app passes the same check of its values: one after which the wallet would not open, or which cannot be checked or written, is undone, with the reasons named, and nothing of it is saved.

The main keys:

| Key | Contents |
|---|---|
| `version` | the version of this format (now 8; a file without it is 1) |
| `settings.price_api_key` | your own [Alpha Vantage](https://www.alphavantage.co/support/#api-key) key, saved from the price window. It is private: keep it in your file only, never in the example |
| `settings` | language, exchange rates (`fx`: units per 1 EUR), emergency fund target, income, % for prepayment, thresholds |
| `categories` | any of `equities`, `metals`, `bonds`, or none (a file without the key gets all three): target % and `buy` (false = frozen: never bought, never sold). **Settings** brings one in, as the last one and with a bucket named after it in the wallet's language (none when it has a bucket already or the name is taken), and takes one out with its buckets, only when no instrument is of it or in its buckets, sold-out ones counted; the history keeps its `cat_<id>`. A category other than the three, which a file may hold, can be taken out and not brought in |
| `buckets` | groups inside a category, each with its share (`target_pct_in_category`) and an optional `max_pct_in_category` limit. Shares in a category must add up to 100% (a category with one bucket may have none). Instrument targets in a bucket must add up to 100%, or be all 0 (you pick the instrument yourself). The calculator splits money by both |
| `assets` | instruments: currency, opening quantity, price, target within bucket, sell alert. `bought` (the day the opening quantity was bought, or null) and `paid` (the price of one unit of it, in the instrument's currency, 0 or more, or null) say what it cost; a bond may also have `maturity` (a day). Where a bond's file has none of the three, its series tells them (see [How it calculates](#how-it-calculates)) |
| `bond_years` | what the bonds of a currency earned in a year: currency (three capital letters) → year (four digits) → a number, which may be below 0. Typed in the bonds' tab, it changes no price and no value |
| `transactions` | buy / sell / adjust; quantity = opening quantity + transactions |
| `cash`, `cash_log` | cash accounts with a role (`emergency`, `prepay`, `home`, `other`) and their movements, each amount in its account's currency |
| `house`, `mortgage` | the home (price, value, deposit, deed date) and the loan (amount, rate, payments, fee, events) |
| `history` | net-worth snapshots: one for each day the wallet was changed, and one for each day with a stored price once a download of prices (the page's or `tools/fetch-prices.cjs`) rebuilds them |
| `prices`, `fx_history` | stored prices (instrument → date → [opening or null, close], in its currency) and exchange rates by date |
| `price_asked` of an instrument, `fx_asked` | what the page has asked the services about and had an answer to: for an instrument, by the kind of question (`weekly`, `daily`, `metal`), a first and a last day (`["2026-01-05", "2026-03-10"]`; days without a time, in order); for the rates `null` or `{ "from": …, "to": …, "currencies": ["USD"] }` (see [The download in the page](#the-download-in-the-page)) |

Older files, including those of the earlier Python version (with Polish category ids), are migrated automatically when opened. A file of a newer version than the app knows is refused rather than guessed at.

**Changing the format** (a key added, removed or given a new meaning):

1. Raise `FORMAT` in `scripts/core/wallet/wallet-file.js`.
2. Add a step to `MIGRATIONS` that turns the previous version into the new one.
3. Give the key its default where `normalize` fills in what a file lacks (for a key of an instrument, `_completeAsset`), so that a wallet which has none gets it.
4. Check its value: `_shapeProblems` holds the parts of a file to their kind, `problems` the values in them. Add a case of a wrong value to the refusals of `.tests/format.test.cjs`.
5. Update `SHAPE` and `VERSION` in `.tests/format.test.cjs`, and `version` in `data/wallet.example.json`, which holds the key too.

## Broker history and prices

Two scripts fill a wallet file with your history. They run on your computer with Node and can be run again:

```bash
node tools/import-xtb.cjs ~/Documents/fortress/export.xlsx ~/Documents/fortress/wallet.json --dry-run   # XTB export: show, then run without --dry-run
node tools/fetch-prices.cjs ~/Documents/fortress/wallet.json            # weekly history + metals + exchange rates
node tools/fetch-prices.cjs ~/Documents/fortress/wallet.json --daily    # also openings and closes of the last 100 sessions
```

Before writing, each keeps the file as it was beside it, as `<name>.backup-<time>.json` (git ignores these; remove old ones yourself), and writes through a temporary file, so a broken run never leaves half a file.

`import-xtb` replaces what an earlier import brought in (transactions and cash operations whose ids start with `xtb-`) and sets the opening quantity of every imported instrument to 0, as the export holds all of its lots. An instrument new to the wallet goes into the last bucket of its category; a category without a bucket stops the import. A ticker of a market it does not know (London, for one, quotes in pence) is refused: add the market's currency to `MARKETS` in the script. The export's cash operations are in EUR, so a wallet which keeps its `xtb` account in another currency stops the import as well.

`fetch-prices` uses your [Alpha Vantage](https://www.alphavantage.co/support/#api-key) key from `settings.price_api_key` (free: 25 requests a day; answers are cached for the day in `data/price-cache/`, or the folder the environment variable `FORTRESS_PRICE_CACHE` names, with the key blanked out) and the ECB rates, then rebuilds the net-worth history, all from the day of the first transaction (a year back without one) or from `--since`. Anything without a history, such as a home deposit or an instrument without a price symbol, counts as it is today. Unlike the page, it does not ask a refused question again in the same run: as it keeps the day's answers, running it again asks the price service only for what has none, such as what it refused.

Best close the wallet in the app before running them. If it stays open, the app notices on its next save that the file has changed, writes nothing and asks which version to keep.

### What is asked, and what is taken

Both the tool and the page ask about the instruments held. A metal is asked about by its ticker (`XAU`, `XAG`), anything else by its `price_symbol`, which is sent only when it is 1 to 20 letters, digits, dots and dashes; an instrument left out is named. The rate service is sent the wallet's three-letter currency codes and the first day, and is not asked when there is no such code.

Of an answer the wallet takes what can be: a day of the calendar written `YYYY-MM-DD` and no later than tomorrow, a close above 0 and at most 1e12, an opening which is empty or such a price, a rate from 0.000001 to 1000000 of a currency asked about, kept as a number. Anything else is skipped and counted; a day which brings no rate leaves the stored one as it was. A series further than 8 % from the prices your XTB transactions were made at is taken for another instrument's and not used. Each of those prices is compared with the series' first close on its day or at most six days after it, wherever the answer has one, before the period asked for too; fewer than three such pairs judge nothing.

The price symbol is a column of the instrument table. What an instrument is asked about is its price series: the metal's name when it is asked about as a metal, else its symbol when that may be sent, else nothing; a metal and a symbol of the same name are two series. When a save of the table moves an instrument to another series or to none (another symbol, the symbol cleared, a metal's other ticker, a metal moved out of the metals, an instrument asked by its symbol made a metal), what was asked about it is forgotten and its stored prices are removed, as nothing else may go on from them, and with them the day of its price, unless the same save changes the price. The price itself stays, and having no day it gives way to the first close a download brings. The save names the instruments whose prices were removed. One which had no series before loses nothing: a first symbol keeps the price points an import brought, and so does a symbol put in place of a text which was none.

The questions and the requests are in `scripts/core/online.js`, what the wallet takes of the answers in `scripts/core/wallet/price-history.js`.

### The download in the page

**Download prices**, at the top of every category's tab (**Market** is the equities'), asks for what the wallet lacks, of every category, from the browser. Opening the window sends nothing. Without a key it says what one is for and where to get it, and saves it into the wallet (8 to 128 letters, digits, dots, dashes and underscores). With one it shows what a download would send and to whom, what is missing instrument by instrument, who is not asked about and why, how many questions go to the price service (a free key allows 25 a day) and about how long they take. A question a service refuses goes out once more at the end, so more may go out than that. **Download** is the one thing which sends them.

- **What is missing** is counted as of today, from what is stored and what is remembered. The last session is the weekday before today (holidays are not known), and the daily series reaches 100 weekdays back. A series lacks a week or a day of its period which is neither stored nor remembered as asked about:

  | Series | Counted in | Period | Stored with |
  |---|---|---|---|
  | weekly, of a symbol | weeks, Monday to Sunday | those whose Friday lies from the period's first day to before the daily series' reach | a price on any of its days |
  | daily, of a symbol | weekdays | from the later of the first day and that reach to the last session | a price with an opening |
  | of a metal | weekdays | from the first day to the last session | a price |
  | exchange rates | weekdays | the same | a rate of every currency asked about: the wallet's three-letter codes but EUR |

  A day the daily series lacks counts two entries, the opening and the close, or one when its close is stored. A series which lacks something is asked from the day after the last one stored before the first it lacks, and no day before its period's first; the daily and metal questions, and the day the window shows for the rates, take the first weekday from there. So a session the service did not have is asked for again with the next question. Who lacks nothing is not asked about.
- **What is remembered.** For each series the wallet file keeps the period the page has asked about and had an answer to (`price_asked`, `fx_asked`), so what a service does not have is asked about once: weeks before a first quotation, holidays, a currency it does not publish. A day is remembered when it lies in that period, a week when its weekdays from the period's first day on do; the rates' period counts only when it was asked for every currency asked about now. A rates question is remembered when it brought a rate, a price question when its series is the instrument's own and the answer has a sound row of a day up to the last session, of before the period asked for too. The period answered ends on that session; a rates question's ends on the newest day its answer brought a rate for, when that is later, as today's is once it is out. A new period and the remembered one become one when the question passed nothing over: it reaches the remembered period, everything between the two is stored, and, but for weekly series, no weekday at the remembered period's end with nothing stored lies before the question's first day. Else the new one replaces it. A refusal, the limit, a stop, a failure or another wallet leaves nothing remembered, and neither `fetch-prices`, **ECB rates** nor the import remembers anything. A file of version 6 or older remembers nothing, so its first download may ask once about each series.
- **A day may be asked about once more** when a remembered period ends in days with nothing, and a later day is stored already, as when `fetch-prices` ran since. The question then passes those days over, its period replaces the remembered one, and what only that one held is asked about again. A wallet whose one currency besides the euro is not published is refused by the rate service, so it is asked at every download, twice.
- **While it runs** each question shows its state, with the seconds left of the pause of 13 s between two to the price service. After the last one, each question which was refused is asked once more, as a refusal may pass in a while: in the list's order and as any question is, a price question after the pause, and its state says it is asked again. Once the daily limit is reached, no price question is asked again, the one refused with those words neither; the rates are. No question goes out a third time. **Stop**, closing the window and opening another wallet end the run: no further question goes out. A question which fails ends the asking too. After either there is no second round, or no more of it, and a question which got nothing the second time keeps its first refusal. One download runs at a time.
- **The wallet** does not change while it runs. At the end it takes all that came, once, and only if it is still the open one, and remembers what was answered; the app then saves it like any change, and rebuilds the net-worth history from the first day of the questions which brought something. No price of a day after the last session is taken, as that session has not closed. When one series of an instrument is another instrument's, none of that instrument's series of the same run is taken (the tool takes a series at a time).
- **Then** the window says what came of each question, or why nothing did, and which were asked twice: for those it is what came the second time, an answer or another refusal. It says how many questions went to the price service, those asked again among them, names the daily limit when it is reached, and counts what is still missing.

Stopping a download needs `AbortSignal.any`: Chrome and Edge 116, Firefox 124, Safari 17.4 or newer. In an older browser a download fails at its first question.

## How it calculates

- **Base currency: EUR.** Every position is converted with `settings.fx`; a rate is a number above 0.
- **Cash** stays in its account's currency. What the calculator puts on an account, or a prepayment takes from the pot, is converted from EUR at the wallet's rate. Every movement is rounded to cents once, and the balance moves by just what the log says; a movement which rounds to nothing is not booked. As the log's amounts are in their account's currency, an account with a movement in the log keeps it. One without may change it; the balance saved with that is set, and not logged, as no money moved.
- **The contribution calculator** uses *water-filling*: it tops up the most underweight positions first until they reach a common level, then splits the rest by target. It never sells. Frozen categories are only diluted by new money.
- **Mortgage:** annuity, interest = balance × rate / 12. A prepayment either *shortens the term* (same payment, ends earlier) or *lowers the payment* (recalculated over the remaining term). It costs its amount plus the fee on it, taken from a prepayment pot in another currency at the wallet's rate. Of an event the schedule counts no more than is left to repay; the rest is cut off. A new payment or prepayment is refused when it would be cut itself (a prepayment larger than the balance on its day, after the events recorded up to that day; a capital part larger than what is left) or, dated back, would have more cut off a recorded event. So is a save of the parameters under which more would be cut off one, and a deletion after which more would be cut off an event which stays, such as a prepayment of debt the deleted event had added. A payment on a loan paid off is refused too, and so is the schedule's payment when it is less than the interest, as its capital part would be below 0. So is a prepayment from the pot when the pot, in EUR, does not cover the cost. A file which already cuts an event opens and is counted as it was; what it cuts already is no reason to refuse a change which cuts no more, such as a save of the home's value, or one which cuts less.
- **Net prepayment gain** = interest saved compared with no prepayments, minus fees.
- **Net worth** = investments + cash + (before the deed: deposit | after the deed: home value − mortgage balance).
- **Quantities** = opening quantity + transactions. Less than a millionth of a unit, in either direction, counts as none, such as what a sale of everything leaves over from adding fractions or from rounding to six decimals. A sale of more than is held that day or later is refused, and so is deleting transactions after which an instrument would be held below 0 (and lower than before) at the end of some day.
- **Bonds** are the instruments of the category `bonds`, counted in the currency they are held in: the rates of `settings.fx` give only the last column of the table, the value in EUR, so neither cost nor gain depends on them.
  - **The series of a name.** The retail treasury series are three letters and the month and year of the maturity, `MMRR`: OTS, ROR, DOR, TOS, COI, EDO, ROS and ROD, which are sold 3, 12, 24, 36, 48, 120, 72 and 144 months before it. The name is searched, then the ticker, in any case and not inside a run of letters and digits; the first with a month from 01 to 12 counts. It gives the maturity (the first of that month of 20RR), the day of purchase (the first of the month that many months before) and a price paid of 100, but for an instrument in zlotys only.
  - **What is known of a bond** is the `maturity`, `bought` and `paid` its file holds, each field alone, and where it holds none the series' value (a price paid of 0 is a price). The table fills the fields with it and says how many bonds have such data; saving the table writes it into the file.
  - **Cost** of what is held: the opening quantity at the price paid, then the transactions by date, those of a day with the sales last. A purchase adds its units at its price (a fee is not part of it); what takes units away, a sale or an adjustment below 0, takes the share of the cost they are of the units held, the whole of it when they are all; an adjustment up adds none. With nothing held the cost is 0, and it is not known while there is an opening quantity with no price paid. **Gain** is the value less the cost; the sums by currency leave out the bonds whose cost is not known and say how many they are.
  - **Years.** For each currency of a bond held or of an entry, the table lists the years from that of the earliest purchase (by the day it was bought, else by the first purchase among the transactions) to last year, those with an entry and this one, and asks for the years which are over without an entry. An entry of 0 is an entry. Under the table: the sum of the entries, the gain from prices and what no entry covers.
- **Recommendations** come from nine rules: the emergency fund, categories against their targets, bucket limits, drift inside the bought buckets, sell thresholds, stale prices, the mortgage, instruments in a bucket of another category and bond maturities (of a bond held, by its file's maturity or the series of its name, of any of the eight kinds). Warnings come first.

Prices of stocks, ETFs and metals are entered by hand in the app, or downloaded: in the page, or by `tools/fetch-prices.cjs` from your computer (see [Broker history and prices](#broker-history-and-prices)). Exchange rates come from the ECB via the free [Frankfurter API](https://frankfurter.dev).

## Tests

```bash
tonka test fortress_wallet          # or one suite: node .tests/<name>.test.cjs
```

| Suite | What it holds |
|---|---|
| `core` | the module rules for every file of `scripts/core` (each loads alone, reaches exactly what is listed and only downwards through the layers, every `Module.name` exists, every public name has a reader), the files which write the id of a known category, the known categories themselves (their order, targets, which are sold, their names), valuation, the contribution calculator, the mortgage, recommendations (their texts and order against `advice.golden.json`), the file, an instrument whose category or bucket is called like something every object has, and a category or a bucket with nothing in it in the sums |
| `market` | the market view's rules: percentages in a bucket are 100% or all 0%, bucket shares are 100%, moves and deletions keep that, one save of the buckets for both views, the "what to buy" calculator, no sell alerts for equities |
| `rules` | the saves of the settings, cash, mortgage and transactions views, of the price service key, the changes of the loan and of the instruments (price symbols among them, and what a changed series removes and forgets), transactions removed, a cash movement, a plan and exchange rates recorded: everything checked first, a refusal changes nothing, what is accepted leaves a wallet which opens; the loan's schedule counts every event booked in full, whatever the parameters saved or the events deleted, no booking, save or deletion cuts more off an event a file already cuts, no capital part below 0 is booked, and the pot pays its cost in its currency; every cash balance moves by what its log says, and an account with movements keeps its currency; dates the calendar does not have, the rate service's and the price tool's among them; what a transaction does to a quantity; the loan's yearly totals, payment on a day and prepayment preview; the wallet's categories: taken out only when no instrument is in them, brought in with a bucket of their name, whose targets add up, how the bucket table of the same save fares, the rows of their table, and a wallet with any set of the three; the level of a refusal |
| `format` | the file's version and keys, a new instrument's keys, ids given on opening, migrations (a file of version 7 gets the bonds' keys, empty), files refused for values the app cannot use, dates the calendar does not have, remembered periods and the keys of bonds among them, a year which is none refused in the words of a year |
| `bonds` | the series of a name (its eight kinds, where it is searched and where not), what is known of a bond (the file before the name, a day with a time as a day), what the bonds held cost, the rows and the sums by currency, the save of the table and the words of its refusals, what the bonds earned year by year (the currencies in their order) and its save, the hint of a maturity for any series, and for bonds alone |
| `history` | stored prices, the history built from them, the ranges and axes of the charts, the XTB import |
| `store` | saving: the autosave, changes during a save, a file changed elsewhere, downloads; a change the wallet would not open with, or one that throws, is refused and undone |
| `online` | the exchange rates: what is sent, past the browser's cache, what of the answer is taken, and that a wallet replaced meanwhile gets nothing |
| `prices` | the download of prices and rates with the services stood in for: what is asked and sent, past the cache, when it waits, stored answers, the limit and refusals, the key in nothing which comes back, bad rows and rates left out, a session not closed, what a series is compared with, and `fetch-prices` from end to end |
| `gaps` | what a wallet lacks as of a day, by what is stored and remembered, the questions which would bring it and what the price window shows of both, on chosen cases and on random wallets held to a count made day by day; what a run's answers leave remembered, and one period made of two; what a service does not have is asked about once, and full answers leave nothing to ask |
| `download` | the page's download with the services stood in for: what is said it would send and what goes out, what the caller hears, a stop, a question's time limit, the service's limit, a failure, a refused question asked once more, what the next list asks after a series which was not had, a series of another instrument, another wallet opened meanwhile, no key, one change of the wallet, at the end, what it remembers as asked, and runs over many days |
| `links` | which links in the notes keep their address |
| `remember` | what the app keeps in the browser |
| `privacy` | a lint of the sources, the services' addresses and hosts in `online.js` alone and no HTML written from text in the app's own files among them, and the page's policy |
| `tools` | the .xlsx reader, the copies the tools keep, what git ignores, the price cache's names, the markets, buckets and account currency of an import |
| `translations` | every key in every language, placeholders, every key written whole in the code and every text the code names as a key a key, number formats |
| `views` | what can be read off the text of the views: every component and function they use has a source, a name only its file reads begins with `_`, a view `XView` is in `X.jsx` and gives nothing else, no view file needs another, not round a circle either |
| `build` | the built `index.html`, when there is one |

### Manual checks

What the suites cannot reach, as they run in Node: worth a look before a release, in Chrome or Edge and in Firefox.

1. **Permission:** open your file, remember it in **Data & privacy**, reload the page, click **Open …**: the browser asks once or on every visit; both open the file.
2. **Two tabs:** open the same file in two tabs, change something in one, then in the other: the second shows *Changed on disk* and writes nothing until you choose.
3. **A tool meanwhile:** with the file open, run `fetch-prices` on it, then change something in the app: the same.
4. **Firefox:** change something, download, cancel the download: the message says nothing was saved; download again.
5. **Notes:** a note with `[x](javascript:alert(1))` shows *x* as plain text, and a note with `[x](https://example.com)` as a link.
6. **Built page:** after `tonka build … -i -f`, `tonka test` checks `index.html`; open it from the server and look in **Data & privacy** at the servers fetched from: this page's own and nothing else.
7. **Prices:** with your own key and one price symbol, **Download prices** at the top of a category's tab: **Stop** during the first pause and look in the network panel that nothing goes out after it. Download again: the browser reaches both services and shows what came (no suite asks a real service), and asks only for what had no answer. After that the window has nothing to send that day. Click **ECB rates** at the bottom of that tab twice: both requests reach the service, neither is answered from the cache.

## Disclaimer

This is a tool for your own record-keeping and calculations, not investment or tax advice. The mortgage schedule is an approximation; your bank's figures are binding.
