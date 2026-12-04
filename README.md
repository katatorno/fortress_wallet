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
| **New project** | In the rail first while the project is in no file yet: a greeting with the language and a switch for each category you keep, a step for each category you kept (the shares and ETFs with the import of an XTB export, the metals, the bonds), the accounts with the budget and a new currency, the loan and the home, and the end, where the project is saved as a file |
| **Dashboard** | Net worth, allocation vs target, portfolio treemap, net worth history (with a line for each of the metals and the bonds, and a dashed one, drawn in steps, for what you put into the investments), drift of each ETF from its target |
| **Market** | The equities' tab, there while the wallet has the category: what you put in against what it is worth, over time, buckets vs their planned shares (editable, add your own), each bucket's instruments and their percentages, what to buy for an amount, the opening stock (the day and the price of the purchase of what you held to begin with), instruments moved between buckets, prices and price symbols edited in a table, exchange rates (one click for today's ECB rates), new instruments, the import of an XTB export (the file is read on your device, a preview first), and a download of the missing prices and rates, which first shows what it sends and where |
| **Precious metals** | A tab for each other category the wallet has, under its name: the way to the download of prices, what you put in against what it is worth, over time, **one table** of its instruments (first what is read: name, quantity, unit, the day it was bought, what you paid in the currency you paid in and that in euros, price, currency, worth in euros, what it cost and what it gained (the gain with its share of the cost); then the bucket, ticker, price symbol, sell alert, the day of the price and deleting), the form of a new instrument, its buckets (share and target of each instrument) folded under one heading, and the exchange rates |
| **Bonds** | The retail treasury bonds, counted from the rates you enter. At the very top, for each currency, what the bonds put in and are worth, day by day, in that currency (three numbers and a chart of two lines with the choice of how far back it looks); then the buckets which hold something, one table of the bonds in the currency each is held in (kind of series, units, the price paid, the price, what they cost, are worth and gained, the worth in euros, deleting one, then the days of purchase and maturity and the bucket) with its sums by currency and in EUR, for each bond a **Show details** switch with its periods and the rate of each, a folded form of a new bond, and, folded, the instruments of the category which are no retail bonds (a bond fund from the import), with the exchange rates last |
| **Cash** | Cash accounts: roles, currencies and balances, a tick to close an account which holds 0 (with the confirmation under the table), and a folded form of a new account; in a wallet without any category, the exchange rates too |
| **Transactions** | Buy / sell / adjust, with the price in the currency you paid in (the instrument's by default, any currency of the wallet to choose), cash deposits and withdrawals; deleting a transaction undoes it |
| **Contribution calculator** | Amount → emergency fund → prepayment pot → purchases by target; record the whole plan with one click |
| **Mortgage & home** | Payments (from the schedule or a bank statement), prepayments with a preview of their effect, balance and interest charts, yearly prepayment simulator |
| **Recommendations** | Automatic hints (emergency fund, limits, drift, stale prices, bond maturities, price alerts, purchases without a stored rate) + your strategy notes in Markdown |
| **Settings** | Language, which categories the wallet has and their allocation targets, buckets, budget |
| **Project** (the button at the top, a window) | Open a project (a file on this device), begin a new one or open the example, side by side; under them the state of the save, **Save as** and the download of a copy |
| **Data & privacy** | How the app works in plain words, remembering the wallet file (off by default), what the browser holds now with a button that removes it, and whom the page talks to |

Also:
- 🌐 English / Polish / Portuguese, switchable at any time, remembered in your wallet file,
- 🌗 light and dark theme, remembered in your wallet file too,
- 📱 works on a phone (the layout adapts; you download the changed file),
- 📸 a net-worth snapshot on every change, which feeds the history chart.

## Where your data lives

A **project** is the .json file with your wallet, in one place: on your device. **Project → Open a project.** In Chrome and Edge on a computer the app saves straight back into that file after every change. In other browsers (phones, Firefox, Safari) you **download** the updated file. The file holds everything: money, settings, theme, language and the price service key. It is not encrypted.

If the file changes on the disk while it is open here (a tool from `tools/`, another tab), the app does not write over it: it says so and lets you read the file again or write your version over it.

Nothing of it is sent to the server that hosts the page. Two outside services are asked after a click, and get only what [Security](#security) names.

### What the browser remembers

**The app is cookie-free, and by default it keeps nothing in the browser.** A visit starts with the example data, in the browser's language and the system's theme, and the **Project** window opens over it by itself, once for each load of the page, to choose a project: closed, it leaves the example with its banner, and nothing is kept in the browser for it.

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

The app opens with example data (made-up numbers) and, over it, the **Project** window (where nothing is remembered). Use **Project** to open your own, to begin a new one (see [A new project](#a-new-project)) or to save what you edit.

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
├── ROADMAP.md                # the plan of the tranches, kept by the reviewer: a map, not an instruction
├── .gitignore                # keeps out of git the built page, your own wallet files, the tools' copies, all of data/ but the example
├── .gitattributes            # line endings
├── .github/
│   └── workflows/ci.yml      # the tests on every push, by the workspace's workflow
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
│   │   │   ├── rates.js      #   exchange rates and their save, the rate of a day, the currencies, EUR and back
│   │   │   ├── cash.js       #   cash accounts, their movements in cents and their table
│   │   │   ├── transactions.js #  buy, sell, adjust, remove; quantities
│   │   │   ├── buckets.js    #   a category's buckets, their percentages and saves
│   │   │   ├── series.js     #   the retail treasury series: the eight kinds, what a bond's name tells, its periods and what a unit is
│   │   │   │                 #     worth on any day, counted from the rates entered for them
│   │   │   ├── bonds.js      #   what bonds cost, are worth and gained in their own currency, their periods, the saves of their
│   │   │   │                 #     table and of their rates, a new bond, and what the bonds of a currency cost and were worth, day by day
│   │   │   ├── holdings.js   #   the one table of a category's instruments: what is held, what the opening quantity cost in the currency it was paid in
│   │   │   │                 #     and in euros at the rate of the day, its save
│   │   │   ├── instruments.js #   adding one, their table's save (a changed price series drops its prices and what was
│   │   │   │                 #     asked about it), sold out ones, the day and the price of the purchase of the opening stock
│   │   │   ├── mortgage.js   #   the schedule, what prepaying is worth, changes of the loan checked against it
│   │   │   ├── valuation.js  #   positions, worth in EUR, net worth
│   │   │   ├── plan.js       #   contribution calculator, recording its plan, every line checked
│   │   │   ├── settings.js   #   the settings view's save, categories taken out and brought in, the price service key
│   │   │   ├── wallet-history.js # snapshots, stored prices (and what each was on a day), the rate of a day, the history, what was put in against what it is worth
│   │   │   ├── price-history.js #  what is missing of prices and rates, what to ask, what is taken of answers and
│   │   │   │                 #     remembered as asked
│   │   │   ├── xtb.js        #   the records of an XTB export, its import into a wallet and the preview of it
│   │   │   ├── start.js      #   a wallet which holds nothing, for a project begun in the page, the change of what it keeps in place,
│   │   │   │                 #     and what a wallet holds
│   │   │   ├── advice.js     #   recommendations, a rule a subject
│   │   │   └── wallet-file.js #   format version, migrations, a new instrument, checks, JSON
│   │   ├── base.js           # small helpers: rounding, blanks, numbers, ids, the entry of a record on a day
│   │   ├── dates.js          # ISO dates of the calendar
│   │   ├── chart-math.js     # ranges of the history charts, steps and runs of a line, axes of the charts
│   │   ├── i18n.js           # translations + number formats
│   │   ├── links.js          # where a link in the wallet's notes may lead
│   │   ├── xlsx.js           # the .xlsx reader (a zip by hand, DecompressionStream), the same in the page and in Node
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
│   ├── NewProject.jsx        # the view of a new project: its steps, put together of the panels the tabs use
│   ├── Transactions.jsx      # the view of buying, selling and cash movements
│   ├── Calculator.jsx        # the view of the contribution calculator
│   ├── Mortgage.jsx          # the view of the home and the mortgage: the panels of Loan.jsx one under another
│   ├── Loan.jsx              # the panels of the home and the mortgage, shared by that view and by the step of a new project
│   ├── Recommendations.jsx   # the view of the hints and the notes
│   ├── Settings.jsx          # the view of the settings
│   ├── Privacy.jsx           # the view of data & privacy
│   ├── Holdings.jsx          # the one table of the instruments of a category with no view of its own, and its save
│   ├── Instruments.jsx       # the instrument table and the add form of the equities' and bonds' tabs (the form of the others too, and of the steps), and the table of the equities' opening stock
│   ├── Buckets.jsx           # a category's buckets: their shares and the instruments' targets, and the editors of both
│   ├── Bonds.jsx             # the panels of the bonds' tab: what they put in and are worth, their table, their periods, the form of a new bond
│   ├── Portfolio.jsx         # what was put into a category's instruments against what they are worth, over time
│   ├── Import.jsx            # the import of an XTB export: the field for the file, the preview, the button
│   ├── Rates.jsx             # the exchange rates panel, at the bottom of every category's tab, with the way to remove a currency, and the form of a new currency
│   ├── Accounts.jsx          # the accounts' table (with the tick which closes one) and the form of a new account: of the cash view and of the steps
│   ├── Basics.jsx            # the choice of the language and the fields of the budget: of the settings view and of the steps
│   ├── Plan.jsx              # a contribution plan as a table
│   ├── FileDialog.jsx        # the Project window: open, new, example; save as, download a copy
│   ├── PriceDialog.jsx       # the download of prices: the key, what is sent, the run, its result, the button which opens it, and the note under a chart with days of no quotes
│   ├── Charts.jsx            # SVG charts, no library; the line chart writes amounts in euros, or as it is told, draws steps and breaks a line where a day has no value
│   └── Widgets.jsx           # metric, editable table, expander, note, slider; how the known categories look
├── styles/
│   ├── face/ ui/             # TonkaUI kit styles
│   └── app.css               # app styles and chart colours
├── tools/                    # Node scripts, run on your computer
│   ├── wallet.cjs            #   the app's scripts loaded into Node (with what the browser gives them: the text decoder and
│   │                         #     the unpacking of a zip), reading and writing a wallet file
│   ├── import-xtb.cjs        #   the XTB import from the command line: the file, the arguments, what is printed
│   ├── fetch-prices.cjs      #   price history and exchange rates
│   └── checks.cjs            #   the slow checks from the command line: the arguments, what is printed, the exit code (see Tests)
├── .checks/                  # the slow checks beside `tonka test` (see Tests): walks of the page, random probes, deliberate breakages
│   ├── .cache/               #   Babel and `jsx.js`, which the page takes from the network in development mode (`--fetch-libs` fetches them; git ignores it)
│   ├── harness.cjs           #   what a walk stands on: the page served on 127.0.0.1, a headless Edge or Chrome over the DevTools protocol, both services stood in for
│   ├── world.cjs             #   the world of the walks: today, the sessions before it, the made-up answers of the two services
│   ├── walk.cjs              #   one walk in one language, in a process of its own
│   ├── probe.cjs             #   what a random probe stands on: its options, a generator with a seed, the lines it prints
│   ├── layer.cjs             #   runs the walks, the probes and the breakages, several at a time, and says what came of each
│   ├── walks/                #   one walk a feature, each run in English, Polish and Portuguese
│   │   ├── prices.cjs        #     the download of prices and rates, and the category which goes first in the price window
│   │   ├── tabs.cjs          #     the tabs of the categories and the settings which take a category in or out
│   │   ├── invested.cjs      #     what was put in against the worth in every category, in steps, and the days with no worth
│   │   ├── xtb.cjs           #     the XTB import in the page
│   │   ├── project.cjs       #     a new project: the window, the steps, the save, the theme it keeps
│   │   ├── bonds.cjs         #     the bonds' tab: kinds, rates, the form, the chart (steps, days with no worth)
│   │   ├── holdings.cjs      #     the one table of a category
│   │   ├── categories.cjs    #     a wallet with more in it: the axes of the charts, the poorer bonds' tab (and what the details of a bond lack), the one table in all its cases, the steps of a new project
│   │   ├── removals.cjs      #     an account closed and a currency removed, with the refusals
│   │   ├── transactions.cjs  #     a transaction in another currency: the form, the table, what was put in, the hint, the currency held
│   │   └── refusals.cjs      #     the colour of a refusal at every place which saves
│   ├── probes/               #   random wallets from a seeded generator held to a second count written apart from the logic
│   │   ├── series.cjs        #     the retail bonds: the kinds, the price of a day, the table, the history
│   │   ├── holdings.cjs      #     the one table, the rate of a day, what was put in, the axes of the charts
│   │   ├── project.cjs       #     a wallet begun from nothing: the categories, an account, a currency, the store
│   │   ├── invested.cjs      #     what was put in against the worth, the opening stock, the days with no worth
│   │   └── settings.cjs      #     the settings which take a category in or out
│   └── breakages/            #   faults made on purpose, `[what is broken, file, from, to, options]`
│       ├── places.cjs        #     the shape of an entry and the reading of its places, shared by the tool and by `checks.test.cjs`
│       ├── logic.cjs         #     faults of the wallet logic and of the rules about the code, each run against every suite
│       └── views.cjs         #     faults of the views, each run against the walk or the suite which is to notice it
└── .tests/                   # `tonka test fortress_wallet`: a suite is a `.test.cjs` file here (see Tests)
    ├── .gitignore            #   the scratch folder of a test run
    ├── check.cjs             #   what every suite shares: `ok`, the summary line, the guard, a few helpers (no suite)
    ├── source.cjs            #   how the suites read the scripts as text (no suite)
    ├── export.cjs            #   how the suites make a made-up zip, .xlsx and XTB export to read (no suite)
    ├── advice.golden.json    #   the hints as the app gave them, for advice.test
    ├── core.test.cjs         #   the module rules, the files which name a category, the known categories
    ├── checks.test.cjs       #   the quick rules of the slow checks: every place of every breakage in its file once, no private file named
    ├── valuation.test.cjs    #   valuation in EUR, how the investments divide against their targets
    ├── plan.test.cjs         #   the contribution calculator, the purchases of one category
    ├── mortgage.test.cjs     #   the loan: its schedule, the saves and bookings, what the view shows
    ├── advice.test.cjs       #   the hints, their texts and order
    ├── cash.test.cjs         #   the cash accounts and their movements
    ├── transactions.test.cjs #   buying, selling, adjusting, removing, quantities
    ├── holdings.test.cjs     #   the one table of a category's instruments: its rows (the cost of each from the replay of its own category, not of the whole wallet), its save, the amount and the currency of the purchase
    ├── instruments.test.cjs  #   adding an instrument, the save of their table
    ├── buckets.test.cjs      #   the buckets, their shares and the targets inside them
    ├── settings.test.cjs     #   the settings' save, the categories of a wallet, the price service key
    ├── rates.test.cjs        #   the exchange rates and their save
    ├── dates.test.cjs        #   the dates of the calendar, and those the services answer
    ├── rules.test.cjs        #   the level a refusal is shown at
    ├── format.test.cjs       #   the file's version, keys, migrations and refusals
    ├── series.test.cjs       #   the kinds of series, what is known of a bond, its periods and what a unit is worth on a day, by hand
    ├── bonds.test.cjs        #   the series of a name, cost, gain, the periods, the saves, a new bond, the history day by day
    ├── history.test.cjs      #   stored prices, the history, what was put in against what it is worth, the charts' ranges
    ├── xlsx.test.cjs         #   the .xlsx reader: a zip, one in a zip, broken and oversized files
    ├── xtb.test.cjs          #   the XTB export's records, its import, the preview, the refusals
    ├── start.test.cjs        #   a wallet which holds nothing: every set of categories, the change of the set in place, its refusals, what a wallet holds
    ├── store.test.cjs        #   saving the open wallet
    ├── online.test.cjs       #   the exchange rates, asked of the service
    ├── prices.test.cjs       #   the download of prices and rates, the services stood in for
    ├── gaps.test.cjs         #   what the wallet lacks, and what a run leaves remembered
    ├── download.test.cjs     #   the page's download
    ├── links.test.cjs        #   which links in the notes keep their address
    ├── remember.test.cjs     #   what the app keeps in the browser
    ├── privacy.test.cjs      #   a lint of the sources, and the page's policy
    ├── tools.test.cjs        #   the copies the tools keep, the import tool end to end, the date `fetch-prices` starts from
    ├── translations.test.cjs #   the keys, their languages, and their use in the code
    ├── views.test.cjs        #   what can be read off the text of the views
    └── build.test.cjs        #   the built index.html
```

`scripts/core` has no JSX, and its files lie in three layers, each reaching only its own and the ones below: the plain files (`base.js`, `dates.js`, `chart-math.js`, `i18n.js`, `links.js`, `xlsx.js`, `config.js`) know nothing of the wallet; `wallet/` is the wallet logic, which touches no DOM; the rest (`store.js`, `local-file.js`, `remember.js`, `online.js`) reaches outside the wallet: files, the browser's storage, the services. The wallet logic with the plain files it needs runs in Node too (the tools and the tests load it, `CORE_FILES` in `tools/wallet.cjs` lists them), and would move to another framework with the `I18N` texts.

Each of those files is one **module**:

- After its header comment a file is a single declaration, `const Name = (() => { … return { … }; })();`, and the global is named after the file: `wallet-file.js` makes `WalletFile`, `local-file.js` makes `LocalFile`, `config.js` makes `Config` (`i18n.js` makes `I18N`).
- A module names another one, `I18N` included, only inside a function. Every file therefore loads on its own, and the order of loading does not matter.
- No local aliases of another module's functions: a call shows where it goes, as in `Dates.parse(x)`.
- A module reaches only its own layer and those below, and there is no cycle among them: the plain files reach no module of `wallet/`, and `wallet/` none of the outer layer.
- A module gives only what something outside its file reads: the app, the tools or the tests.
- A function declared directly in a module is no longer than 100 lines, and every function a module gives has a comment right above its declaration. The shape of a value which many places pass on (a position, the summary, a contribution plan, a row of the schedule) is described once, where it is made, as a `@typedef` or in an `@returns` with its fields; any other comment names it and does not repeat them.

A new module goes into the layer it belongs to (`wallet/` for the wallet logic, beside it for the others; `CORE_FILES` in `tools/wallet.cjs` too, if the tools need it) and into `.tests/core.test.cjs` with the modules it reaches. The suite holds every file of `scripts/core` to these rules, the list and the sources to each other, every `Module.name` written in the app and the tools to a name the module gives, and every name a module gives to a reader; the length of the functions and the comments of the ones a module gives; and that the names of the browser's stores and the default name of a wallet's file stand between quotes in one file each (`remember.js`, `local-file.js`). It also lists the files in which the id of a known category (`equities`, `metals`, `bonds`) stands between quotes, as a key or after a dot, each with its reason: what the app knows of the categories is in `Categories` and in the table of their looks (`CATEGORY_LOOKS` in `Widgets.jsx`), and a file which names one of them besides is a place more to change.

A view changes the wallet through a function of the logic: it collects the fields and calls it through `app.attempt`, which shows a refusal and tells the view whether the change was made. The function checks everything first; refusing, it throws `Rules.RuleError(key, vars)` and leaves the wallet as it was. `Rules.level` says how the refusal is shown, as a warning for a key which starts with `warn_`, as an error for any other. Only the language, the theme and the strategy notes are assigned by their views. Two places of `Loan.jsx` show a refusal otherwise, by writing its text into the page: the note which says a loan has no schedule, and the preview of a prepayment; `views.test` lists them, and a view which catches a refusal anywhere else fails it. What a view shows of the numbers (the shares of the categories, of the buckets and of the instruments against their targets, what a plan spends) it takes from `Valuation` and `Plan`, which count them, and not from its own sums. A file which cannot be read is no refusal of a change: the import panel (`Import.jsx`) meets `Xlsx.Unreadable` itself and shows its text with `app.say`, while what the sheets say and what the import does are refused with `Rules.RuleError` and shown through `app.attempt`.

The views are the `.jsx` files of `scripts/` and `app.jsx`, loaded by name, so they share one global scope as the modules do. A view `XView` lives in `X.jsx`, and its file gives the other files nothing else. What several views use lies in a file with no view of its own. A name at the top level of a file which only that file reads begins with `_`, and one which another file reads does not; no view file needs another, not even round a circle. No function at the top level of a view's file is longer than 100 lines: a view is put together from panels, each a function of its own at the top of the file (`_xPanel(app, …)`), and what the panels share, such as `change` in the mortgage view, is given to them as an argument. One table in `Widgets.jsx` (`LEVELS`) says how each level of a message looks, its colour (a toast of the kit) and its icon; `Note` and `say` read it. The steps of a new project (`NewProject.jsx`) are put together of panels of other files, none of them a copy; the one table of what a known category's step shows beyond the common panels is there, and `core.test` lists that file with its reason. The views run in no suite, but `.tests/views.test.cjs` reads their text for these rules, for every component and function they use having a source, for every `Alert`, `Theme` and `UI` name they write being one the kit gives, and for the places where they meet a refusal.

### Adding a known category

A category the app knows is a row in `Categories` (`scripts/core/wallet/categories.js`: its id, the key of its name, the target and the buying of a new file, whether it is sold) and a row in `CATEGORY_LOOKS` (`scripts/Widgets.jsx`: the icon of its tab, its colour class and, if it has a line in the history of the net worth, the colour of that). Besides them:

- a key `cat_<id>` in `locales/translations.toml`, in three languages;
- the colour class in `styles/app.css`: its variable `--cN` and every rule the classes of the others have, the fill of a chart and the key of its legend (`.chart .cN, …`), the line of a series (`.s-cN`, and its place in the `.chart-line` rule) and the bar of the target chart (`.tbar-plot.cN`);
- the tests which list the categories: `core.test` (the list of known ones, which holds their order, targets and names) and every file `core.test` lists as naming one, which a new one may join with its reason.

A category the app does not know can be in a wallet file all the same: it is named by its id and drawn grey.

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
| `version` | the version of this format (now 11; a file without it is 1) |
| `settings.price_api_key` | your own [Alpha Vantage](https://www.alphavantage.co/support/#api-key) key, saved from the price window. It is private: keep it in your file only, never in the example |
| `settings` | language, exchange rates (`fx`: units per 1 EUR), emergency fund target, income, % for prepayment, thresholds |
| `categories` | any of `equities`, `metals`, `bonds`, or none (a file without the key gets all three): target % and `buy` (false = frozen: never bought, never sold). **Settings** brings one in, as the last one and with a bucket named after it in the wallet's language (none when it has a bucket already or the name is taken), and takes one out with its buckets, only when no instrument is of it or in its buckets, sold-out ones counted; the history keeps its `cat_<id>`. A category other than the three, which a file may hold, can be taken out and not brought in |
| `buckets` | groups inside a category, each with its share (`target_pct_in_category`) and an optional `max_pct_in_category` limit. Shares in a category must add up to 100% (a category with one bucket may have none). Instrument targets in a bucket must add up to 100%, or be all 0 (you pick the instrument yourself). The calculator splits money by both |
| `assets` | instruments: currency, opening quantity, price, target within bucket, sell alert. `bought` (the day the opening quantity was bought, or null) and `paid` (the price of one unit of it, 0 or more, or null, in the currency `paid_currency` names, in the instrument's own where that is null) say what it cost, and are typed in the one table of the instrument's tab (the opening stock table of the equities' tab, the bonds' own table for a bond); a bond may also have `maturity` (a day). Where a bond's file has none of the three, its series tells them (see [How it calculates](#how-it-calculates)) |
| `paid_currency` of an instrument | the currency `paid` is in: `null` (the instrument's own) or one of the wallet's currencies, the euro or one with a rate. The one table of a category saves it, as a code only where it is another than the instrument's own |
| `bond_kind`, `bond_rates` of an instrument | what a bond is: `bond_kind` is `null` or the kind of its series (`OTS`, `ROR`, `DOR`, `TOS`, `COI`, `EDO`, `ROS`, `ROD`), `bond_rates` the list of the percent a year of each of its periods, in order, each a number from 0 to 100, empty by default. Typed in the bonds' tab; with a kind, a day of purchase and a rate the bond is worth what they give, and its `price` is then read by no one |
| `transactions` | buy / sell / adjust; quantity = opening quantity + transactions. `currency` of a transaction: the currency its `price` is in: `null` (the instrument's own) or one of the wallet's currencies; a file of version 10 opens with `null` in each, a currency equal to the instrument's own is saved as `null`, and the import writes `null`. The `fee` stays in euros, the currency of a price (kept, none and the instrument's own saved as none, a currency the wallet has not refused, the instrument's price brought up to a price in another currency at today's rates) |
| `cash`, `cash_log` | cash accounts with a role (`emergency`, `prepay`, `home`, `other`) and their movements, each amount in its account's currency |
| `house`, `mortgage` | the home (price, value, deposit, deed date) and the loan (amount, rate, payments, fee, events) |
| `history` | stored prices (and what each was on a day), the history built from them (the bonds counted at the prices of each day), what was put in against what it is worth (the day and the price of an opening stock, an opening quantity bought after the last day, every instrument, what was put in on each day of the history, a bond counted from its rates), the ranges and axes of the charts, a purchase priced in the currency it was paid in (the rate of the day, the last before it, the first after it, none; the fee in euros, a sale, the costs `WalletHistory.costs` gives) |
| `prices`, `fx_history` | stored prices (instrument → date → [opening or null, close], in its currency) and exchange rates by date |
| `price_asked` of an instrument, `fx_asked` | what the page has asked the services about and had an answer to: for an instrument, by the kind of question (`weekly`, `daily`, `metal`), a first and a last day (`["2026-01-05", "2026-03-10"]`; days without a time, in order); for the rates `null` or `{ "from": …, "to": …, "currencies": ["USD"] }` (see [The download in the page](#the-download-in-the-page)) |

Older files, including those of the earlier Python version (with Polish category ids), are migrated automatically when opened; a file of version 8 or older loses the years of bonds it holds (`bond_years`), which no price followed, and every instrument gets a kind of series and rates, empty, so that it is worth what it was. A file of a newer version than the app knows is refused rather than guessed at.

**Changing the format** (a key added, removed or given a new meaning):

1. Raise `FORMAT` in `scripts/core/wallet/wallet-file.js`.
2. Add a step to `MIGRATIONS` that turns the previous version into the new one.
3. Give the key its default where `normalize` fills in what a file lacks (for a key of an instrument, `_completeAsset`), so that a wallet which has none gets it.
4. Check its value: `_shapeProblems` holds the parts of a file to their kind, `problems` the values in them. Add a case of a wrong value to the refusals of `.tests/format.test.cjs`.
5. Update `SHAPE` and `VERSION` in `.tests/format.test.cjs`, and `version` in `data/wallet.example.json`, which holds the key too. The sentence of the table above which names the current version (`now N`) is held to `WalletFile.FORMAT` by the same suite.

A key which a view lets the user edit asks for more than the file:

- its save, in the logic: a function of the module of what it belongs to, which checks first, refuses with `Rules.RuleError` and changes nothing when it does (`Instruments.save` for the instruments' table, `Bonds.save` for the bonds'), and its tests in the suite of that module;
- its column or field in the view, and the key `col_…` or `field_…` of its text in `locales/translations.toml`, in the three languages;
- the places which make such an object besides `normalize`: a new instrument (`WalletFile.instrument`, which `Instruments.add` and `Xtb.apply` call), and an example wallet, which holds every key of the version;
- the sentences of this README which give the version or name the key, and the suites which list the keys (`SHAPE` of `format.test`, the suite of its module).

## A new project

A project which is in no file yet is made in the page. **Project → New project** (the window asks first when there are unsaved changes, as every opening does) opens a wallet which holds nothing, in the language of the page and with no category, and the view **New project**, first in the rail for as long as the project is in no file. The project is **unsaved from the start**: the badge says *New project, not saved yet*, leaving the page asks, and nothing is saved by itself until it is saved as a file or downloaded. **Save as** makes it a file of this device whatever the browser: in Chrome and Edge on a computer the file is written by the page's picker and the page saves into it by itself from then on; elsewhere (Firefox, Safari, a phone) the file is downloaded, the project is a file of that name which counts as saved and which the page cannot write, so the next change asks for a new download as it does for any such file. Either way the steps go. A **Download** alone (the button of a copy) counts the project as saved and leaves it new, and a **Save as** which is given up changes nothing.

The view goes through steps, with **Back**, **Next** and the number of the step; a step of a category which was not kept does not exist, and after every change the step is drawn again with the wallet as it is.

1. **Hello:** what the app is (the wallet is a file on this device, the page sends it nowhere and asks for prices and rates only when you switch that on), the language, and a switch for each known category: what do you keep? **Next** makes the categories of the wallet those ticked, in place (`Start.keep`): what was entered stays, a category which comes in comes with a bucket of its name, and one which already holds an instrument cannot be taken out (the refusal is shown and the step stays). Nothing is asked and no new wallet is opened; the same choice changes nothing.
2. **A step for each category kept.** Shares and ETFs: *Do you have an account at XTB?*, with the import of the XTB export open (see [The XTB import](#the-xtb-import)), and *or enter by hand*; the form which adds an instrument, open, and the table of the instruments the category holds: for the shares the instrument table and the table of the opening stock of their tab, for the metals (and any other category with no tab of its own) the one table of their tab. The bonds have the panels of their tab instead: the form of a new bond, open, the table of the bonds and their periods, where the rates are entered.
3. **Accounts and budget:** the table of the accounts with the form of a new account, three fields of the budget (the emergency fund, the monthly expenses, the income) and the form of a new currency.
4. **Loan and home:** the panels of the tab *Mortgage & home* (`loanPanels`, which the tab shows too): the numbers and the parameters of the loan and the home and, once an amount is entered, the payments, the prepayment, the events, the charts and the simulator. Nothing has to be entered: **Next** goes on with the loan left empty.
5. **Done:** what the project holds (the number of instruments of each category, the accounts, the net worth), **Save as a file** and **Download**, and where the prices are downloaded (the button at the top of a category's tab).

The panels of a step are the functions the tabs use (`importPanel`, `addInstrumentPanel`, `instrumentTable`, `openingPanel`, `holdingsPanel`, `addBondPanel`, `bondsPanel`, `bondDetailsPanel`, `accountsPanel`, `addAccountPanel`, `budgetPanel`, `addCurrencyPanel`, `loanPanels`): a tab which changes changes its step, and the view counts nothing and changes the wallet only through the logic.

The logic under it:

- `Start.fresh(language, categories)` makes the wallet: the categories of the list which the app knows, in the app's order whatever the order of the list (all without a list, none with an empty one), each bought or not as the app knows it and with one bucket named after it in that language, their targets the known ones (75, 15, 10) brought to 100 over the chosen ones in whole percents, the first one getting what the rounding leaves (shares and bonds: 88 and 12; metals and bonds: 60 and 40; one category: 100); no instrument, account, transaction or loan; the emergency fund, the monthly expenses and the income at 0; every other setting as a wallet of the format has it. It is a wallet of the format with no category, to which the budget is saved and the categories are brought by `Start.keep`. A language the app does not know or which is no text (a list is none), a category the app does not know, one given twice, and anything but a list are refused. `Start.contents` says what a wallet holds.
- `Start.keep(data, categories)` makes the known categories of a wallet those of the list, in place, as the settings do (`Settings.save`): one the wallet lacks comes in, as the last, with a bucket of its name and bought or not as the app knows it; one the list lacks goes out with its buckets, and cannot while an instrument is of it or stands in them (the refusal is the settings' own and the wallet stays as it was). After a change the known categories stand in the app's order before any other, their targets are the known ones brought to 100 as in `fresh`, and a category which stays is bought or not as it was; everything else (instruments, accounts, transactions, the budget, the currencies, the buckets which stay, the categories the app does not know) is as it was. The set the wallet has already changes nothing, the targets neither, and the answer is `false` (after a change `true`). `Start.keep(Start.fresh(language, []), list)` is `Start.fresh(language, list)`, to the character.
- `Cash.open` makes an account, the last of the list, with an id of its own: a name (a text, not empty once trimmed), a role (`other` without one), a currency of the wallet (EUR without one), a balance (a number, below 0 too, kept in cents; empty is 0). The balance it opens with is no movement: the cash log holds nothing of it.
- `Cash.close(data, id)` closes an account: it leaves the list and the movements of the cash log which are its own go with it. It is refused (`err_value_choice`) when there is no such account and (`err_account_balance`, naming the account and its balance) when the balance is not 0 in cents: the text says to bring it to 0 first. A wallet which closed an account is the wallet which never had it, to the letter, whatever its role: what each role holds is the sum of the accounts left; the plan has its line for the emergency fund or the prepayment with no account to book it on, as in a wallet which never had one; there is no prepayment pot (`Mortgage.prepaymentPot` is null), so a prepayment from it is refused (`warn_pot_too_small`); the role `home` and the role `other` are asked for by nothing. The movements of the log which are gone are not written back into the snapshots of the history already made: they keep what the account held on their day, and a history rebuilt from before leaves it out. The table of the accounts closes the accounts ticked in it by `Cash.save`, whose rows may carry `delete`: such a row is read no further, the whole table is checked before any row is saved, and the balance which counts is the wallet's, not the row's. A table names each account once: one which names an account twice (a row to close it and another to change it, or two to change it) is refused before anything changes (`err_account_twice`), as it says two things of one account.
- `Rates.remove(data, code)` takes a currency out of the wallet: its rate, the rates stored for it in `fx_history` and its code among the currencies `fx_asked` remembers asking about, so that the next download does not ask for it and a currency added again is asked about from the start of the period; a day which held only that currency stays, empty, so that the rates of the others are looked up as before. It is refused for the euro (`err_currency_euro`), for a currency the wallet has none of (`err_currency_none`) and for one something is in (`err_currency_in_use`): an instrument (its own currency, or the one its price was paid in) or an account, four of them named and the number of the rest. A wallet from which a currency was removed is the wallet which never had it, to the letter.
- `Rates.add` makes a currency: three letters, saved in capitals, not EUR and not one the wallet has, with a rate above 0. From then on it is a currency like any other: an account, an instrument, a saved rate and the import may use it, so the import's refusal for a currency with no rate (the one which names *Missing exchange rate for CHF*) can be mended in the page: add the currency, import again.
- `Store.openNew` opens a wallet which is in no file: the source is `{ kind: "new", name: "" }`, it is unsaved from the start, the store keeps a copy of its own, a wallet which would not open (`WalletFile.parse`'s check) is refused and the open one stays open. `Store.download()` counts it as saved and leaves it new, `Store.saveAsLocal()` turns it into a file of this device (`{ kind: "local", name }`) whether the browser gives a handle, which makes it save itself, or only downloads the file, which leaves it saved, with no handle and nothing to save by itself; a `Save as` which is given up leaves it new.

Left out: a new project offered by itself at the first start (the example still opens, with the **Project** window over it, which is where *New project* is chosen). That window opens by itself in `mountApp({ projectWindow })` from the start-up of the page, once, where no project is remembered (not where a remembered file could not be opened: its error is shown instead); the page keeps nothing for it.

## Broker history and prices

The history of a wallet comes in two ways: the XTB export, which the page or a script puts into it, and the prices, which a download brings in (the page's, or a script). The scripts run on your computer with Node and can be run again:

```bash
node tools/import-xtb.cjs ~/Documents/fortress/export.xlsx ~/Documents/fortress/wallet.json --dry-run   # XTB export: show, then run without --dry-run
node tools/fetch-prices.cjs ~/Documents/fortress/wallet.json            # weekly history + metals + exchange rates
node tools/fetch-prices.cjs ~/Documents/fortress/wallet.json --daily    # also openings and closes of the last 100 sessions
```

Before writing, each keeps the file as it was beside it, as `<name>.backup-<time>.json` (git ignores these; remove old ones yourself), and writes through a temporary file, so a broken run never leaves half a file.

### The XTB import

**In the page**, **Import an XTB export**, collapsed in the **Market** tab under the instruments. Its field takes one `.xlsx` file, or the zip XTB wraps the export in (a zip which holds exactly one `.xlsx` is read through that file), of at most 20 MB. The file is read on your device, by `scripts/core/xlsx.js` (the zip by hand, unpacked with the browser's `DecompressionStream`), and goes nowhere: the import sends nothing to any service, and the file is kept nowhere. The unpacking needs `DecompressionStream` (Chrome and Edge 103, Firefox 113, Safari 16.4 or newer); in an older browser a file is refused as one which cannot be read. A file which cannot be read (not a zip, cut or damaged, too big, no workbook in it) or sheets which are no XTB export are refused with a text of their own; the wallet stays as it was and the field is ready for the next file. A file which reads gets a preview: a row for each ticker (its name, whether the wallet has no such instrument yet, its bucket, the quantity before and after, the price), the number of cash operations, what the XTB account holds after the import and the first day. The bucket of an instrument which is new is chosen from those of its category (the last one is the first choice) and a choice draws the preview again. **Import** then changes the wallet, and the page draws itself again. The import brings the prices paid and the broker's current prices; the prices of the other days, and the history of the net worth with them, come with a download of prices.

**From the command line**, `tools/import-xtb.cjs` does the same: it reads the file, imports it (or, with `--dry-run`, only shows what it would do) and prints a table of the instruments and the counts. A refusal is printed in the language of the wallet, the exit code is 1, and nothing is written. The reader is `Xlsx` and the import is `Xtb`, the same modules the page uses.

What the import does, in the page and in the script:

- It replaces what an earlier import brought in (transactions and cash operations whose ids start with `xtb-`) and sets the opening quantity of every imported instrument to 0, as the export holds all of its lots. The quantity *before* in the preview and in the table the script prints is what the wallet holds before this import, whatever brought it (an opening quantity, its own transactions, an earlier import: importing the same export again shows the quantity it left), and *after* is what it holds with this one.
- An instrument new to the wallet goes into the bucket chosen for its ticker, or into the last bucket of its category; a category without a bucket stops the import, and so does a bucket of another category.
- A ticker of a market it does not know (London, for one, quotes in pence) is refused: add the market's currency to `MARKETS` in `scripts/core/wallet/xtb.js`. An instrument the wallet holds in another currency than its market's stops the import, and so does a quantity after the import which is not the export's (as when the wallet has transactions of its own in an instrument the export holds).
- The export's cash operations are in EUR, so a wallet which keeps its `xtb` account in another currency stops the import as well. A position which was not bought is refused too.
- Everything is checked before anything changes: a refusal leaves the wallet as it was, and the preview refuses what the import would.

### Prices

`fetch-prices` uses your [Alpha Vantage](https://www.alphavantage.co/support/#api-key) key from `settings.price_api_key` (free: 25 requests a day; answers are cached for the day in `data/price-cache/`, or the folder the environment variable `FORTRESS_PRICE_CACHE` names, with the key blanked out) and the ECB rates, then rebuilds the net-worth history, all from the day of the first transaction or of the purchase of an opening quantity, whichever is earlier (a year back without either), or from `--since`. Anything without a history, such as a home deposit or an instrument without a price symbol, counts as it is today. Unlike the page, it does not ask a refused question again in the same run: as it keeps the day's answers, running it again asks the price service only for what has none, such as what it refused.

Best close the wallet in the app before running the scripts. If it stays open, the app notices on its next save that the file has changed, writes nothing and asks which version to keep.

### What is asked, and what is taken

Both the tool and the page ask about the instruments held. A metal is asked about by its ticker (`XAU`, `XAG`), anything else by its `price_symbol`, which is sent only when it is 1 to 20 letters, digits, dots and dashes; an instrument left out is named. The rate service is sent the wallet's three-letter currency codes and the first day, and is not asked when there is no such code.

Of an answer the wallet takes what can be: a day of the calendar written `YYYY-MM-DD` and no later than tomorrow, a close above 0 and at most 1e12, an opening which is empty or such a price, a rate from 0.000001 to 1000000 of a currency asked about, kept as a number. Anything else is skipped and counted; a day which brings no rate leaves the stored one as it was. A series further than 8 % from the prices your XTB transactions were made at is taken for another instrument's and not used. Each of those prices is compared with the series' first close on its day or at most six days after it, wherever the answer has one, before the period asked for too; fewer than three such pairs judge nothing.

The price symbol is a column of the instrument table. What an instrument is asked about is its price series: the metal's name when it is asked about as a metal, else its symbol when that may be sent, else nothing; a metal and a symbol of the same name are two series. When a save of the table moves an instrument to another series or to none (another symbol, the symbol cleared, a metal's other ticker, a metal moved out of the metals, an instrument asked by its symbol made a metal), what was asked about it is forgotten and its stored prices are removed, as nothing else may go on from them, and with them the day of its price, unless the same save changes the price. The price itself stays, and having no day it gives way to the first close a download brings. The save names the instruments whose prices were removed. One which had no series before loses nothing: a first symbol keeps the price points an import brought, and so does a symbol put in place of a text which was none.

The questions and the requests are in `scripts/core/online.js`, what the wallet takes of the answers in `scripts/core/wallet/price-history.js`.

### The download in the page

**Download prices**, at the top of every category's tab (**Market** is the equities'), asks for what the wallet lacks, of every category, from the browser. The window opened from a category's tab asks about the instruments of that category first (`PriceHistory.gaps(data, today, first)` leads the questions and the entries of what is missing with that category's, each part in the order it had, the rates last, and nothing else of the result changes), and says whose prices go first, in the category's name, when that category has something to ask; the price service answers a limited number of questions a day and waits between two, so what stands first is what comes. Opening the window sends nothing. Without a key it says what one is for and where to get it, and saves it into the wallet (8 to 128 letters, digits, dots, dashes and underscores). With one it shows what a download would send and to whom, what is missing instrument by instrument, who is not asked about and why, how many questions go to the price service (a free key allows 25 a day) and about how long they take. A question a service refuses goes out once more at the end, so more may go out than that. **Download** is the one thing which sends them.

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
  - **The kinds** (`Series.KINDS`). Retail treasury bonds have a nominal of 100 zlotys, and their periods of interest run from the day of purchase, not from a month's first day. Each kind is a row of one table:

    | Kind | Runs | A rate holds for | Interest | Rate |
    |---|---|---|---|---|
    | OTS | 3 months | 3 months | paid at the end | fixed |
    | ROR | 12 months | a year | paid every month | variable |
    | DOR | 24 months | a year | paid every month | variable |
    | TOS | 36 months | a year | added every year | fixed (the first to the end) |
    | COI | 48 months | a year | paid every year | variable |
    | EDO | 120 months | a year | added every year | variable |
    | ROS | 72 months | a year | added every year | variable |
    | ROD | 144 months | a year | added every year | variable |

    A kind has one rate where the first holds to the end, else one for each period (`Series.count`: EDO 10, ROD 12, ROS 6, COI 4, DOR 2, ROR 1). ROR and DOR have one rate for each year held, not for each month. The page asks no service for the rates: you read the rate of each period at your bank and enter it. **The value is before tax and without the fee for redeeming early: nothing is taken off.**
  - **The series of a name.** The retail treasury series are three letters and the month and year of the maturity, `MMRR`, and are sold the months of their kind before it. The name is searched, then the ticker, in any case and not inside a run of letters and digits; the first with a month from 01 to 12 counts. It gives the maturity (the first of that month of 20RR), the day of purchase (the first of the month that many months before), the kind, and a price paid of 100, but for an instrument in zlotys only.
  - **What is known of a bond** is the `maturity`, `bought` and `paid` its file holds, each field alone, and where it holds none the series' value (a price paid of 0 is a price); and its kind, the file's `bond_kind` or, where it has none, the series of the name (a kind is for a bond in zlotys only). The table fills the fields with it and says how many bonds have such data; saving the table writes it into the file, the kind shown too.
  - **Periods and the value of a unit** (`Series.periods`, `Series.price`). Period *n* (from 1) begins on the day of purchase plus the months of the periods before it, always counted from the day of purchase (a 31st gives the last day of a shorter month), and ends where the next begins; the last ends on the day of purchase plus the months of the kind. A period has the rate of its number, `null` where none is entered; of a kind with a fixed rate every period has the first. On the day asked about only the periods which have begun are there, and the one which runs says so.
    - *Interest which is added* (TOS, EDO, ROS, ROD): a unit is worth 100 at the start of the first period, and a period with the rate *r* multiplies it by `1 + r / 100 × part`, where the part is 1 for a period which is over and, for the one which runs, the days from its start to the day over the days it lasts (calendar days). Nothing is rounded on the way: the value is rounded to the grosz when it is shown, and what a period gave is the rounded value at its end (or on the day) less the rounded value at its start. A period with no rate leaves the value where it was, and so does every one after it.
    - *Interest which is paid* (OTS, ROR, DOR, COI): a payment every `pays` months from the day of purchase, each `100 × r / 100 × pays / 12` rounded to the grosz. A unit is worth 100 and what has gathered since the last payment, `100 × r / 100 × pays / 12 × the days since it / the days between the payments`, rounded to the grosz; on the day of a payment it is 100 again. What a period gave is its payments and what has gathered. The interest is paid to your account, so it is not in the value. With no rate a unit is worth 100.
    - *The price.* A bond which has a kind, a day of purchase and at least one rate is worth the price of the last period which has begun on the day, 100 before the day of purchase and, after the redemption, what it was worth on that day; its price entered is then read by no one. Any other bond is worth the price entered. Hence a bond with no rate is worth what it was before kinds and rates existed. The positions, the summary, the history of the net worth (the snapshot of a day, the history rebuilt from the stored prices) and the chart of what was put in against what it is worth count a bond at the price of the day; the hint about old prices leaves such a bond out.
  - **Cost** of what is held: the opening quantity at the price paid, then the transactions by date, those of a day with the sales last. A purchase adds its units at its price (a fee is not part of it); what takes units away, a sale or an adjustment below 0, takes the share of the cost they are of the units held, the whole of it when they are all; an adjustment up adds none. With nothing held the cost is 0, and it is not known (and neither is the profit of a sale made meanwhile) while units of an opening quantity with no price paid are held, up to the day nothing is: the cost is then known again, at 0. The table and the history count the cost one way, by one replay of the bond's opening quantity and transactions (`_walk` in `bonds.js`): the table's cost is its end. **Gain** is the value less the cost; the sums by currency leave out the bonds whose cost is not known and say how many they are.
  - **A new bond** (`Bonds.add`) is named as its series (the kind and the month and year of its maturity: EDO1033 for one bought on 12 October 2023; a name taken has a number in brackets after it), is in zlotys, bought on the day at 100 a unit, with the maturity the months of the kind after it, a price of 100 and no rates. You give the units or the amount in zlotys (a unit is 100, to four places of a unit). **The rates** of a bond with a kind are saved with `Bonds.saveRates`: in the order of the periods, each from 0 to 100, one empty only at the end, no more than the kind has. Changing the kind of a bond in the table keeps as many of its rates as the new kind has.
  - **Put in and worth, day by day.** For each currency of a bond held, from the first day any was held (by the day it was bought, else by its first purchase among the transactions) to today, every day: what the bonds cost (the cost of what was held at the end of the day, of every bond of the currency, one sold out in earlier years too; one whose cost is not known on that day is left out of it) and what they were worth at the price of the day. The price of a day is what the rates give, else the price stored for it (the last before it, or the first after it), else the price entered, which is the price of the last day too; the last day is what the table shows. A currency with no day of purchase known has no history yet.
- **What was paid, in which currency.** An instrument's `paid` is the price of one unit of its opening quantity, in the currency `paid_currency` names (the instrument's own where that is null, so a file of before has no change). The one table of a category shows the amount for all the opening quantity (the units times the price, to the grosz) with the currency chosen beside it, and saves the amount you type as the price of a unit (the amount over the units, with the currency, null where it is the instrument's own); a table saved as it was shown changes nothing. The rate of the day bought (`WalletHistory.rateOn`) is the rate stored for that day (`fx_history`) or for the last day before it, or for the first after it where none comes before; the current rate where no day is known, where the day is today or later, and where that stored day has no such currency. It gives the amount in euros of the row and what the history of what was put in counts for an opening quantity (`quantity × paid ÷ rate`); with no price paid the price known on the day is counted, in the instrument's currency. The table of the equities' opening stock and the bonds' own table keep their price in the instrument's currency (the bonds' save names none).
- **A transaction's price, in which currency.** A transaction has a `currency` (version 11 of the file): `null` for the instrument's own, or one of the wallet's currencies; the form of a new transaction chooses it beside the price (the instrument's by default; the instrument's own is saved as `null`), the table of the transactions shows the price with it, and `Transactions.record` refuses a currency the wallet has not (`err_value_choice`, the field *Currency*). The fee stays in euros. Where a price is read as money it is counted in its currency at the rate of the day of the transaction (`Rates.on`, which `WalletHistory.rateOn` gives as well: the rate stored for that day, or the last day before it, or the first after it; today's where none is known): the cost of a purchase in what was put in (`WalletHistory.portfolio`); in the bonds' table and history, their cost (and the profit of a sale, which no view shows yet) counted into the bond's own currency; and the price of the instrument which a purchase or a sale brings up to it, which is counted into the instrument's currency at the rates of the day of the transaction too (`Transactions.add`; it is no price of the instrument where a rate is lacking). What reads a price and does not count it: the comparison of an XTB import's prices with the closes (`PriceHistory`), whose transactions the import writes with `null`. A currency a transaction's price is in cannot be removed (`Rates.remove` names the instrument).
- **The rate of a day.** `Rates.on(data, currency, day, today)` finds it, and `Rates.rater(data)` gives the lookup of many days of one wallet, the stored days put in order once; both search the stored rates by halves (`Base.asOf`: the entry of a record keyed by dates on that day or the last day before it, else the first after it, which the stored prices are read by too). The lookup lives in `Rates` and not in `WalletHistory`, which reaches `Transactions`, so that `Transactions` can count a price at the rate of its day without a cycle; `WalletHistory.rateOn` stays and gives the same answer.
- **What each instrument cost and gained.** `Holdings.rows` gives each row `cost_eur` (what what is held cost, in euros), `gain_eur` (the worth less it) and `cost_known`. The cost is the one `WalletHistory.portfolio` counts, from the same replay (`WalletHistory.costs`), so that the costs of the rows of a category add up, to the grosz, to `invested` of the last day of its history. An instrument no day of the history enters (an opening quantity with no day where nothing else gives the history a first day, or one bought after the last day) costs 0 and is not `cost_known`: the table shows dashes for it, not a gain of its whole worth. In a window of 1300 px the worth, the cost and the gain are seen without scrolling, the days and amounts of the purchase before them.
- **Put in vs worth.** For a category, or for all instruments, day by day in EUR: what the instruments held cost, with the fees of purchases and at the rate of the day, a sale taking its share of the cost out, and what they are worth, at the price of the day (the stored one of the day or the last before it, before the first the first after it; the last day at the current prices and rates). A day on which an instrument which has stored prices is held, and none of them is from that day or before, has no worth: its `value` is `null`, not the first price stored of a later day (an instrument with no stored price is worth the price entered, as before, a bond counted from its rates what they give, and the last day always has a worth, at the current price); `invested` is a number on every day, and is the same with those prices or without them. `Bonds.history` follows the same rule for a bond whose price the rates do not give. The history begins with the earliest of the first transaction and the day an opening quantity was bought; its days are those with a stored price, those of the transactions and of the purchases of opening quantities, and the last day. An opening quantity enters on the day it was bought, or on that of the instrument's first transaction where that is earlier, and costs its quantity at the price paid (in the instrument's currency, at the rate of that day) or, where none is known, at the price of that day; one with no day enters on the first day. One bought after the last day, with no transaction of the instrument by then, is not in the history up to it. Only what stands in the file is read: the day and the price a bond's name tells count once the bonds' table is saved; a bond counted from its rates is worth what they give on each day. On the dashboard the dashed line is what was put in on each day of the net-worth history, the last day of that history no later than it.
- **Charts of that history.** What was put in is drawn in steps (a series with `steps`: the value held until the next point's day, then straight up or down, `ChartMath.stepPoints`; its points, the read-out and the legend are as any line's); the line of the worth is drawn in runs of days which have a worth (`ChartMath.runs`), none across a day with none, a day on its own as a dot, and the read-out names no worth for such a day. The places which read the `value` of `WalletHistory.portfolio` or `Bonds.history` are the panel of a category (`portfolioPanel`) and the bonds' panels (`bondHistoryPanels`): the numbers above the chart are those of the last day, which has a worth, and under the chart `missingQuotesNote` says from which day to which the wallet has no quotes for some of what was held, that they are not in the wallet and that prices are downloaded in the price window (the service does not always reach so far back, so nothing is promised), with the button which opens it. `WalletHistory.invested` and the dashboard read `invested` alone, and the dashboard's net-worth history is that of the snapshots, which are as they were.
- **Recommendations** come from ten rules: the emergency fund, categories against their targets, bucket limits, drift inside the bought buckets, sell thresholds, stale prices (a bond counted from its rates has no price which gets old), the mortgage, instruments in a bucket of another category and bond maturities (of a bond held, by its file's maturity or the series of its name, of any of the eight kinds: within a year before the day, and, once the day has passed, a hint with its name and the day which says that the redemption is to be recorded as a sale or the day corrected; a bond sold in full and one with no day of maturity have none), and purchases in another currency than the euro (an opening quantity with its day, a buying transaction) for which no rate of that currency is stored in the seven days up to the day of the purchase, the day among them: one hint says how many they are and from which day, as information, and that the rates come with the download of prices. Warnings come first.

Prices of stocks, ETFs and metals are entered by hand in the app, or downloaded: in the page, or by `tools/fetch-prices.cjs` from your computer (see [Broker history and prices](#broker-history-and-prices)). Exchange rates come from the ECB via the free [Frankfurter API](https://frankfurter.dev).

## Tests

```bash
tonka test fortress_wallet          # or one suite: node .tests/<name>.test.cjs
```

| Suite | What it holds |
|---|---|
| `core` | the module rules for every file of `scripts/core` (each loads alone, reaches exactly what is listed and only downwards through the layers, no function longer than 100 lines, every `Module.name` exists, every public name has a reader and a public function a comment; a module is reached by its code, not by a name in a text), the names of the browser's stores and of a wallet's file written in one file each, the files which write the id of a known category, and the known categories themselves (their order, targets, which are sold, their names); and that the README's tree names every file of the project but the copies of the kit and no file which is not there |
| `valuation` | valuation in EUR and net worth, on a day (a bond counted from its rates is worth what they give that day); how the investments divide: the categories, the buckets of a category and the instruments of a bucket against their targets (brought to 100, an instrument counted to the bucket it is in whatever its category, a bucket with no targets, a target sum of 0); an instrument whose category or bucket is called like something every object has, and a category or a bucket with nothing in it in the sums |
| `plan` | the contribution calculator (waterfill, emergency fund, prepayment pot, purchases by target, recording the plan, every line checked), the purchases of one category (the market's "what to buy"), what a plan spends, and a bucket which waits |
| `mortgage` | the loan: the schedule with prepayments, the changes of it (payments and prepayments booked and deleted, the saves of the parameters), the schedule counting every event booked in full whatever is saved or deleted, no booking, save or deletion cutting more off an event a file already cuts, no capital part below 0 booked, the pot paying its cost in its currency, the numbers the view shows |
| `advice` | the hints in every language, the rules one by one, their order against `advice.golden.json`, no sell alerts for equities, the hint of an instrument in a bucket of another category, the hint of a bond past its day of maturity (on the day, the day after, sold, with no day), the hint of purchases with no stored rate near their day (the seven days, the currency of an opening quantity with a price paid, a transaction, the oldest day and the count) |
| `cash` | the cash accounts: the save of the table, a new account (its place, its id, its balance in cents and no entry in the log, its refusals), a movement of the form, every balance moving by what its log says, an account with a movement keeping its currency, an account closed (every refusal, the table's ticked rows, the wallet which is the one which never had it for each role, the plan and the pot without it, 400 random wallets against a count of its own), a table which names an account twice (refused whole, on 500 random tables against a count of its own) |
| `transactions` | a transaction recorded, what it does to a quantity, what is left of a quantity below a millionth of a unit, transactions removed |
| `holdings` | the one table of a category's instruments: its rows (the order of the buckets, what is held, what the opening quantity cost in all, in the currency it was paid in and in euros at the rate of the day bought, counted by hand and another way on random wallets), its save (every field and every refusal, the amount which becomes the price of a unit, the currency of the purchase and the instrument's own, the table saved as it was shown which changes nothing, a deletion, a move, a bond counted from rates whose price is not read), what each instrument cost and gained (counted by hand, with a price in another currency, a sale, an instrument no day enters, and on 500 random wallets against a replay of its own, with the costs of a category adding up to the invested of its last day) |
| `instruments` | an instrument added, the save of the table (price symbols, a move, a deletion, a changed series removing its prices and what was asked about it), the category an instrument takes from its bucket, the opening stock (the equities' table): what is listed (a price paid of 0 is a price) and what is refused of its save |
| `buckets` | percentages inside a bucket (100% or all 0%), bucket shares (100%), moves and deletions keeping that, the bucket table of the settings, one save of the buckets for both views |
| `settings` | the settings' save, the categories of a wallet (taken out only when no instrument is in them, brought in with a bucket of their name, a wallet with any set of them), the price service key |
| `rates` | the exchange rates: their save, a new currency (its code in capitals, its refusals, what the wallet does with it after), a currency removed (every refusal and the holders it names, what goes with it and what stays, the next download which does not ask for it and one added again which is asked about from the start, 500 random wallets against a count of its own), EUR and back, a currency a transaction's price is in, which holds it |
| `dates` | dates the calendar has and has not, in every form which takes one, and the rate service's date |
| `rules` | the level a refusal is shown at |
| `format` | the file's version and keys, a new instrument's keys, ids given on opening, migrations (a file of version 7 gets the bonds' keys, empty; one of version 8 loses its years of bonds and gets a kind of series and rates, empty, one of version 9 gets a currency of the purchase, none, and each is worth what it was), files refused for values the app cannot use, dates the calendar does not have, remembered periods, the kind of series and the rates of a bond, the currency of the purchase, a rate which is none refused in the words of a share, the version the README names is the current one, the file with its numbers and text kept by a round trip, old category ids migrated, a file of version 10 which gets a currency of null for each transaction, the refusals of a currency of a price |
| `series` | the retail treasury series: the table of the eight kinds and how many rates each has, what is known of a bond (its kind from the file or the name, for a bond in zlotys only), its rates, its periods and what a unit is worth on a day, by hand for every kind, with no rate, before the purchase and after the redemption, and against a count made another way on thousands of random bonds |
| `bonds` | the series of a name (its eight kinds, where it is searched and where not), what is known of a bond (the file before the name, a day with a time as a day), what the bonds held cost, the rows and the sums by currency, a bond's price and periods counted from its rates (what each gave and is worth, the periods without a rate), the save of the table and the words of its refusals (the name, the bucket and a move, the kind, the rates kept by a kind which changes, the price which a bond counted from rates is not read for, a deletion), the save of the rates, a new bond (its name, its units or its amount, every refusal), what the bonds of a currency cost and were worth day by day (counted by hand, and against the table on random wallets), the hint of a maturity for any series and the one of an old price, which a bond counted from rates has none of, a purchase priced in another currency counted into the bond's own at the rate of its day |
| `history` | stored prices, the history built from them, what was put in against what it is worth (the day and the price of an opening stock, an opening quantity bought after the last day, every instrument, what was put in on each day of the history, a price paid in another currency counted at the rate of the day bought), the rate of a day (the day, before, after, no currency stored, no day, today), the ranges and axes of the charts and how the ticks of an axis are written, by hand and on thousands of axes: each exact, no two alike |
| `xlsx` | the .xlsx reader on a small export made up here: a sheet, a zip with the export in it, a part stored or deflated, broken, cut and oversized files, every cut and every changed byte of a file, noise: all of them end in a reader's refusal (`Xlsx.Unreadable`) and in nothing else, and each reason has a text in every language |
| `xtb` | the records of an XTB export made up here, from its sheets and through the reader (also as a zip), the import (what it hands back, importing again, what an earlier import brought in), the preview (changes nothing, says what the import does), every refusal (made before anything changes, with a text in every language), the bucket of a new instrument and its choice, the currencies of the markets, the notes the price history reads |
| `start` | a wallet which holds nothing for every set of the known categories, in every language and both orders (the app's order, a bucket of the category's name, the targets brought to 100, a budget of 0), that it is the wallet the settings make by bringing the categories in, its refusals (a language which is no text too), the change of the set of categories in place (from any set to any other: what comes in, what cannot go, what stays, the targets and the order, nothing changed by the set the wallet has, and the same wallet as `fresh` made of none), and what a wallet holds |
| `store` | saving: the autosave, changes during a save, a file changed elsewhere, downloads; a change the wallet would not open with, or one that throws, is refused and undone; a project made in the page, in no file yet (unsaved from the start, its own copy, saved as a file by the picker or by a download, which is a file of that name the page cannot write, or given up) |
| `online` | the exchange rates: what is sent, past the browser's cache, what of the answer is taken, and that a wallet replaced meanwhile gets nothing |
| `prices` | the download of prices and rates with the services stood in for: what is asked and sent, past the cache, when it waits, stored answers, the limit and refusals, the key in nothing which comes back, bad rows and rates left out, a session not closed, what a series is compared with, the day a download starts from (the first transaction, or the day an opening quantity was bought), and `fetch-prices` from end to end |
| `gaps` | what a wallet lacks as of a day, by what is stored and remembered, the questions which would bring it and what the price window shows of both, on chosen cases and on random wallets held to a count made day by day, and the category which goes first (its questions and entries ahead of the others, each part in its order, the rates last, the totals as they were); what a run's answers leave remembered, and one period made of two; what a service does not have is asked about once, and full answers leave nothing to ask |
| `download` | the page's download with the services stood in for: what is said it would send and what goes out, what the caller hears, a stop, a question's time limit, the service's limit, a failure, a refused question asked once more, what the next list asks after a series which was not had, a series of another instrument, another wallet opened meanwhile, no key, one change of the wallet, at the end, what it remembers as asked, and runs over many days |
| `links` | which links in the notes keep their address |
| `remember` | what the app keeps in the browser |
| `privacy` | a lint of the sources, the services' addresses and hosts in `online.js` alone and no HTML written from text in the app's own files among them, and the page's policy |
| `tools` | the copies the tools keep, what git ignores, the price cache's names, the import tool end to end on an export made up here (what it prints, what it writes, a refusal printed in the language of the wallet with exit code 1, a zip), and the day `fetch-prices` starts from (the tool run on a wallet which holds nothing) |
| `translations` | every key in every language, placeholders, every key written whole in the code and every text the code names as a key a key, number formats |
| `views` | what can be read off the text of the views: every component and function they use has a source, a name only its file reads begins with `_`, a view `XView` is in `X.jsx` and gives nothing else, no view file needs another, not round a circle either, no function longer than 100 lines, a refusal caught only where the list says, every `Alert`, `Theme` and `UI` name one the kit gives, the table of levels |
| `build` | the built `index.html`, when there is one |
| `checks` | the quick rules of the slow checks (`tools/checks.cjs`, `.checks/`): every place of every list of deliberate breakages is in its file exactly once, each entry has the shape of its list, no file of the layer names a file of `data/` but the example, each opens as the project's files do |

Where the tests of a module are:

| Module | Suite |
|---|---|
| `Valuation` | `valuation` (the sums, the price of a day), `plan`, `advice` and `history` through the wallets they build |
| `Plan` | `plan` |
| `Mortgage` | `mortgage` |
| `Advice` | `advice` |
| `Cash`, `Transactions`, `Instruments`, `Buckets`, `Settings`, `Rates`, `Dates`, `Rules`, `Series`, `Holdings` | the suite of the same name |
| `Categories`, and the module rules of all | `core` |
| `Bonds` | `bonds` (and `advice` through its hint of a maturity) |
| `WalletFile` | `format` |
| `WalletHistory`, `ChartMath` | `history` |
| `Xlsx` | `xlsx` |
| `Xtb` | `xtb` (and `tools` for the script) |
| `Start` | `start` |
| `PriceHistory` | `prices`, `gaps` and `download` |
| `Online` | `online`, `prices`, `download` |
| `Store`, `LocalFile` | `store` (`Store.openNew` too) |
| `Remember` | `remember` |
| `Links` | `links` |
| `Texts`, `I18N` | `translations` (and every suite which reads a text) |
| `tools/checks.cjs`, `.checks/` | `checks` (the rules which need no browser); the rest is the slow layer below |
| `Base`, `Config` | through the others |

Two suites write temporary files, always in the system's folder for them, and run the tools: `prices` (`fetch-prices` from end to end, with the services stood in for) and `tools`. Every other suite runs in memory, and none of them reaches a network.

### The slow checks

Beside `tonka test` stands a second, slower layer, which the suites cannot be: the views run in no suite, and what a person sees is held by walks of the page in a browser. It is no part of `tonka test` (it needs a browser and a long time, and CI does not run it). The whole of it is run at the very end of a series of tranches, or when the owner asks, not after each one; a tranche runs only what it touched (the walk of a view it changed, by name: about a minute; the breakages it added, by name) and adds to the layer: a tranche which changes a view changes its walk, one which adds logic adds the breakages of it.

```bash
node tools/checks.cjs <walks|probes|breakages|all> [name] [--lang en|pl|pt] [--runs N] [--jobs N]
node tools/checks.cjs --fetch-libs      # once: the page's libraries into .checks/.cache
```

A line a check (`  ok   name` or `  FAIL name`, a failed one with what failed under it), a summary of each layer with its time, and an exit code: 0 when everything passed, 1 when anything failed or broke off (a walk which stops is a failure, not silence), 2 when it cannot run (no browser, no libraries). `name` picks one walk or probe, or the breakages whose name holds the text, or one of several texts parted by `|` (`logic` and `views` pick a list); `--lang` one language of the walks.

- **Walks** (`.checks/walks/`, one a feature, each run in English, Polish and Portuguese): the page is served on 127.0.0.1 as `tonka serve` gives it and driven in a headless Edge or Chrome over the DevTools protocol (Node's WebSocket, nothing installed). Both services, the prices and the rates, are stood in for with made-up answers, and every other request is answered in the browser or refused: a walk fails when the console logged an error, when a request tried to leave the machine or when a host nobody gave leave to was asked. Texts are asked of the page by their key, so one walk serves all three languages; days and expected numbers are counted from today, apart from the logic; a walk waits for the page to be still, never for a time; the "Project" window which the page opens by itself at its start is closed by the harness, as a person closes it, except in the walk which is about it (`project`). Walks: the download of prices and rates (`prices`), the tabs of the categories and the settings (`tabs`), what was put in against the worth (`invested`), the XTB import (`xtb`), a new project (`project`), the bonds (`bonds`), the one table of a category (`holdings`), the colour of a refusal (`refusals`), an account closed and a currency removed (`removals`), a transaction in another currency (`transactions`), and the cases of the last tranches on a wallet with more in it than the example: the axes of the charts, the poorer bonds' tab, the one table of a category in every case, the steps of a new project (`categories`).
- **Probes** (`.checks/probes/`): random wallets from a generator with a seed (the same run for the same seed; 1000 runs by default, `--runs` changes it), held to a second count written apart from the logic, with a table of the cases each met so that it shows what it measures.
- **Breakages** (`.checks/breakages/`): lists of faults made on purpose, `[name, file, from, to, options]`. The tool copies the tree to the system's temporary folder (of `data/` the example alone), first sees that the copy without a fault passes, then makes one fault at a time: a fault of the logic must fail some suite of `.tests`, a fault of a view the walk or the suite its entry names. A fault nothing notices fails the list, unless it is listed as equivalent, with the reason; a place which is not in its file exactly once fails it too, so the lists follow the code (`checks.test.cjs` holds that quickly).

What it needs: Node with a WebSocket (22 or newer), Edge or Chrome (the usual places, or the path in `FORTRESS_BROWSER`; none found: one sentence and exit code 2), and the two libraries the page takes from the network in its development mode, Babel and `jsx.js`, from `.checks/.cache/` (git ignores it). `--fetch-libs` fetches what is missing from the addresses `app.html` names: the one moment this layer touches the network; the walks never do. Everything it writes (the browser's profiles, the copies of the tree) goes to the system's temporary folder. It reads nothing of `data/` but the example. The comparison of two trees, an old and a new, is no part of it. Time on the machine it was written on (16 cores, `--jobs` 4): the walks 3 to 4 minutes (each of the eleven in three languages), the probes 8 seconds, the breakages of the logic 11 minutes and those of the views 24 minutes, so `all` takes about 40.

### Manual checks

What the suites cannot reach, as they run in Node: worth a look before a release, in Chrome or Edge and in Firefox.

1. **Permission:** open your file, remember it in **Data & privacy**, reload the page, click **Open …**: the browser asks once or on every visit; both open the file.
2. **Two tabs:** open the same file in two tabs, change something in one, then in the other: the second shows *Changed on disk* and writes nothing until you choose.
3. **A tool meanwhile:** with the file open, run `fetch-prices` on it, then change something in the app: the same.
4. **Firefox:** change something, download, cancel the download: the message says nothing was saved; download again.
5. **Notes:** a note with `[x](javascript:alert(1))` shows *x* as plain text, and a note with `[x](https://example.com)` as a link.
6. **Built page:** after `tonka build … -i -f`, `tonka test` checks `index.html`; open it from the server and look in **Data & privacy** at the servers fetched from: this page's own and nothing else.
7. **Prices:** with your own key and one price symbol, **Download prices** at the top of a category's tab (the window says that this category's prices are asked first: open it from the metals' tab and from the market, and look at the order of the questions in **What is missing**): **Stop** during the first pause and look in the network panel that nothing goes out after it. Download again: the browser reaches both services and shows what came (no suite asks a real service), and asks only for what had no answer. After that the window has nothing to send that day. Click **ECB rates** at the bottom of that tab twice: both requests reach the service, neither is answered from the cache.
8. **What was put in:** in the market's tab enter in **Opening stock**, in the metals' tab in the one table, the day and the price (the amount) of a purchase and save: the chart of what was put in against what it is worth begins on that day, and a day after today is refused with the instrument and the column named. In the bonds' tab, the chart at the top has two lines in the bonds' currency, and on the dashboard the net-worth history has a line for the metals, one for the bonds and a dashed one for what was put in; the dashed sign of a legend is dashed; what was put in is a staircase, not a slope. Where an instrument was bought on a day before its first stored price, the line of the worth begins at that price (or is broken between two) and a sentence with the button of the price window stands under the chart. Look at each in the three languages and in the dark theme; the suites read none of the views.
9. **The import:** in the market's tab open **Import an XTB export** and drop a real export in it (the zip as XTB gives it, then its .xlsx): the preview lists the tickers, a new instrument has a bucket to choose, **Import** changes the wallet, and the network panel shows that nothing goes out. Drop a file which is no export, and a text file: each is refused in the language of the wallet. Look in the three languages and in the dark theme; the suites read none of the views.
10. **A new project:** open the page with nothing remembered (the **Project** window opens over the example by itself; close it and the example stays; reload the page and it opens again), choose **New project**, tick a category, go through the steps, import an export in the first step of the shares, enter an instrument, an account and a currency by hand, enter the loan in its step (or go on with it empty), go back to the first step and change the choice (what you entered stays; a category which holds an instrument cannot be unticked), then **Save as a file**: the steps go and the dashboard shows. In Firefox the same ends in a download, and the steps go too. Look in the three languages and in the dark theme; the network panel shows that nothing goes out. The suites read none of the views.
11. **The bonds:** in the bonds' tab add a bond from the folded form (each kind, by units and by amount), switch on **Show details**, enter the rate of each period and save: the price, the value and the chart at the top follow, and the switch stays on after the save. Choose another kind in the table (the rates it has no period for go), delete a bond (it asks to be confirmed), look at a bond with no rate and one with no kind. Look in the three languages and in the dark theme; the network panel shows that nothing goes out. The suites read none of the views.
12. **The one table:** in the metals' tab (and in the metals' step of a new project) type the quantity, the day and the amount of what you held at the start, and choose the currency you paid in; save, and the amount in euros appears, at the rate of that day (stored rates come with a download of prices; look at an amount paid in zlotys before and after one). Save again with nothing changed: nothing changes. Change the quantity of an instrument which has transactions: it is read, not typed, and says how much was there at the start. Delete an instrument (it asks to be confirmed), add one from the form, rename and move one to another bucket. Look at every axis of the charts: no tick is written alike with another, and 1 250 is not 1k. Look in the three languages and in the dark theme; the network panel shows that nothing goes out. The suites read none of the views.
13. **Closing an account, removing a currency:** in the cash view bring an account to 0, tick it, tick the confirmation under the table and save: it is gone, with its movements, and the dashboard, the calculator and the loan still draw; ticked with money in it it is refused and says how much. In the rates panel (the bottom of a category's tab) remove a currency nothing is in: it asks first; one an instrument or an account is in is refused and names them. Add it again: it works, and the next download of prices asks about its rates from the start. Look in the three languages. **The loan in a new project:** the step after the accounts shows the same panels as the tab *Mortgage & home*; go on with it empty.
14. **A purchase in another currency:** in the Transactions tab buy an instrument for a price in a currency other than its own (the select beside the price): the table shows the price as typed with its currency, the chart of what was put in in the instrument's tab counts it in euros at the rate of that day (stored rates come with a download of prices; look at the figure before and after one), and until a rate of that day is stored the Recommendations tab says how many purchases lack one and from which day. In the one table of a category the columns **Cost** and **Gain** follow the worth and are seen without scrolling in a window of 1300 px; an instrument with no day of purchase shows dashes there. A currency a transaction is in cannot be removed from the rates. Look in the three languages.

## Disclaimer

This is a tool for your own record-keeping and calculations, not investment or tax advice. The mortgage schedule is an approximation; your bank's figures are binding.
