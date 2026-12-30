# Structure

The files of the project, the rules their code keeps, and what a new known category takes.

## Project structure

A standard TonkaJSX project: `.js` files load before `.jsx`, deeper folders first, everything is a global.

```
fortress_wallet/
├── AGENTS.md                 # the brief for a language model working in this folder
├── README.md                 # the page a person reads first: what the app is, how to start it, where the rest is
├── ROADMAP.md                # the plan of the tranches, kept by whoever builds a tranche: a map, not an instruction
├── docs/                     # what the README leaves out, a file a subject; the first sentence of each says what it holds
│   ├── features.md           #   every view of the app and what it does
│   ├── privacy.md            #   where the wallet lives, what the browser remembers, how the page is kept safe
│   ├── encryption.md         #   the wallet file sealed with a password: switching it on, opening it and changing the password as one clicks them, what it protects, the envelope, the algorithms and why, the recovery code
│   ├── browsers.md           #   what the page needs of a browser, the check which finds it out, and what is drawn without an extra
│   ├── new-project.md        #   a project begun in the page, step by step, and the logic under it
│   ├── prices.md             #   the XTB import and the prices: in the page and from the command line
│   ├── calculations.md       #   how the app counts
│   ├── format.md             #   the keys of the wallet file and how the format is changed
│   ├── translations.md       #   where the texts live and how a language is added
│   ├── structure.md          #   this file: the tree, the rules of the modules and the views, a new known category
│   └── tests.md              #   the suites, the slow checks, what to look at by hand
├── .gitignore                # keeps out of git the built page, your own wallet files, the tools' copies, all of data/ but the example, and work/
├── .gitattributes            # line endings
├── .github/
│   ├── workflows/
│   │   ├── ci.yml            #   the checks on GitHub which a push gets: the tests and a smoke walk (no job `slow` is here: a job a push skips counts as passed; see tests.md)
│   │   └── slow.yml          #   the checks on GitHub which a pull request to main and a run by hand get: the tests, the whole slow layer and the job `slow` which waits for it (see tests.md)
│   └── actions/
│       └── workspace/
│           └── action.yml    #   the workspace a job of the slow layer stands on: TonkaJSX with the app in it, the library, Node, the packages and the libraries of the walks
├── app.html                  # entry for `tonka serve`, with the page's security policy and, as its first script, the check of the browser
├── app.jsx                   # start-up: texts, wallet, app
├── app.ini                   # title, version, the address of the go-between for the prices (`price_proxy`), deploy target
├── jsconfig.json             # the editor's reading of the scripts
├── fortress.svg              # icon
├── locales/
│   └── translations.toml     # every text in the app, EN / PL / PT side by side
├── data/
│   └── wallet.example.json   # example wallet (made-up numbers)
├── work/                     # not in git, not in this map: the plans, prompts, reports and notes of whoever builds, and the copies a check is tried on (see AGENTS.md)
├── scripts/
│   ├── core/                 # plain JS, no JSX – the part that never depends on the views
│   │   ├── wallet/           # the wallet logic, a module a file; touches no DOM
│   │   │   ├── texts.js      #   texts, numbers and amounts in the wallet's language
│   │   │   ├── rules.js      #   the refusal of a change and its level, checks of typed numbers and dates
│   │   │   ├── crypt.js      #   a wallet file sealed with a password: the envelope, the keys (AES-256-GCM, PBKDF2-HMAC-SHA-512, HKDF), the recovery code, the rules for a password, the ring a person holds, the refusals
│   │   │   ├── categories.js #   the categories the app knows: their order, the key of their names and of a line of what each is, the targets of a new file, which are sold, which have a unit, the metals it knows (gold, silver) with the units each is held in and their number in a troy ounce
│   │   │   ├── parts.js      #   the parts a project keeps besides its categories, the cash accounts, the emergency fund and the home with its loan: the list, the one table of the parts
│   │   │   │                 #     an account's role needs, what a part holds, adding one, taking one out only while it holds nothing, the refusal of an entry into one the project does not keep
│   │   │   ├── rates.js      #   exchange rates and their save, the rate of a day (the cross rate of the base currency), the currencies, the base currency and an amount into it and back
│   │   │   ├── cash.js       #   cash accounts, their movements in cents and their table
│   │   │   ├── transactions.js #  buy (and the account its money comes from), sell (and where its money goes), adjust, remove; quantities
│   │   │   ├── purchases.js  #   a purchase in one step: a paper held or a new one, the currency it needs, the price or the amount paid, the account, all or nothing
│   │   │   ├── listings.js   #   the one table of exchanges: the code of the price service, the name, the broker's ending, the markets, the currency; a symbol as a broker's ticker and back
│   │   │   ├── buckets.js    #   a category's buckets, their percentages and saves
│   │   │   ├── series.js     #   the retail treasury series: the eight kinds, what a bond's name tells, its periods and what a unit is
│   │   │   │                 #     worth on any day, counted from the rates entered for them
│   │   │   ├── bonds.js      #   what bonds cost, are worth and gained in their own currency, their periods, the saves of their
│   │   │   │                 #     table and of their rates, the types of bond and a new bond (a Polish series or a general type), and what the bonds of a currency cost and were worth, day by day
│   │   │   ├── holdings.js   #   the one table of a category's instruments: what is held, what the opening quantity cost in the currency it was paid in
│   │   │   │                 #     and in euros at the rate of the day, its save
│   │   │   ├── instruments.js #   adding one (its symbol from its ticker), their table's save (a changed price series drops its prices and what was
│   │   │   │                 #     asked about it), sold out ones, the day and the price of the purchase of the opening stock
│   │   │   ├── mortgage.js   #   the schedule, what prepaying is worth, changes of the loan checked against it
│   │   │   ├── valuation.js  #   positions, worth in the base currency, net worth, and the plan of investing counted: its rows, what is outside it, what it holds
│   │   │   ├── plan.js       #   contribution calculator (the fund, the pot, the accounts and the categories of the plan of investing), recording its plan, every line checked
│   │   │   ├── settings.js   #   the settings view's save, categories taken out and brought in (one alone, with the target it is given), the plan of investing (what belongs to it, its targets, its sum typed, their levelling), the price service key
│   │   │   ├── wallet-history.js # snapshots, stored prices (and what each was on a day), the rate of a day, the history, the purchase cost against what it is worth (of everything or of a choice, with a line for each), the change of prices in per cent, the money put in from outside
│   │   │   ├── price-history.js #  what is missing of prices and rates, what to ask, what is taken of answers (a price divided by the units of its quotation) and
│   │   │   │                 #     remembered as asked, the symbol a ticker comes to
│   │   │   ├── xtb.js        #   the records of an XTB export, its import into a wallet (a paper found by its symbol too) and the preview of it; a symbol as the broker's ticker
│   │   │   ├── start.js      #   a wallet which holds nothing, for a project begun in the page, the change of what it keeps (the categories and the parts) in place,
│   │   │   │                 #     what a wallet holds, and what the project lacks of what the app knows
│   │   │   ├── advice.js     #   recommendations, a rule a subject
│   │   │   └── wallet-file.js #   format version, migrations, a new instrument, checks, JSON
│   │   ├── base.js           # small helpers: rounding, blanks, numbers, ids, the entry of a record on a day
│   │   ├── browser.js        # what this browser can do, as the check in app.html found out (`Browser.can`)
│   │   ├── dates.js          # ISO dates of the calendar
│   │   ├── chart-math.js     # ranges of the history charts, steps, jumps and runs of a line, axes of the charts, months of a time axis
│   │   ├── i18n.js           # translations + number formats
│   │   ├── links.js          # where a link in the wallet's notes may lead
│   │   ├── xlsx.js           # the .xlsx reader (a zip by hand, DecompressionStream), the same in the page and in Node
│   │   ├── config.js         # values from app.ini: the version and the go-between's address
│   │   ├── store.js          # the open wallet: source, checked changes, saving, a file changed elsewhere, a file sealed with a password (asked for, saved, read again)
│   │   ├── local-file.js     # local files (File System Access API / download)
│   │   ├── remember.js       # the only place that keeps anything in the browser
│   │   └── online.js         # the outside services and their addresses: ECB rates, the downloads of the tool and the page, a search for a paper, the close of a day
│   ├── ui/                   # TonkaUI kit (copy, never edited here)
│   ├── App.jsx               # shell, navigation (a tab for each part the project keeps, and the plus at the bottom), file status, banners, the context a view is given (`commit`, `say`, `attempt`)
│   ├── Dashboard.jsx         # the view of the dashboard: the map of the portfolio (what the plan of investing holds, the accounts in a group of cash) and its panel of the money to put in
│   ├── PlanPanel.jsx         # the panel *My plan* of the dashboard: the plan of investing seen against its targets, and the table which changes it (the settings open it through `openPlanEditor`)
│   ├── Market.jsx            # the view of the equities
│   ├── Category.jsx          # the view of any other category
│   ├── Cash.jsx              # the view of the cash accounts (a tab only where the project keeps them)
│   ├── Emergency.jsx         # the view of the emergency fund (a tab only where the project keeps it), put together of the panels of Fund.jsx
│   ├── NewProject.jsx        # the view of a new project: its steps (one for each part the project keeps), put together of the panels the tabs use
│   ├── Transactions.jsx      # the view of buying, selling (and where the money of a sale goes) and cash movements
│   ├── Calculator.jsx        # the view of the contribution calculator (the accounts of the plan among its lines and in its chart)
│   ├── Mortgage.jsx          # the view of the home and the mortgage (a tab only where the project keeps them): the panels of Loan.jsx one under another
│   ├── Loan.jsx              # the panels of the home and the mortgage, shared by that view and by the step of a new project
│   ├── Recommendations.jsx   # the view of the hints and the notes
│   ├── Settings.jsx          # the view of the settings: the categories of the project, its parts, the buckets and the budget, and the way to the plan
│   ├── Privacy.jsx           # the view of data & privacy
│   ├── Password.jsx          # the panel of it which says if the file is encrypted, and the windows which switch the encryption on, change the password and switch it off
│   ├── Holdings.jsx          # the one table of the instruments of a category with no view of its own, and its save
│   ├── Instruments.jsx       # the instrument table of the equities' and bonds' tabs and of the steps (it lists the buckets of other categories too where a tab says an instrument may move there), and the table of the equities' opening stock
│   ├── Buy.jsx               # the form which adds a paper: "I bought" (a purchase in one step) and "Held for long" (the opening stock), in the tabs and in the steps, and the choice of where the money of a purchase comes from
│   ├── Search.jsx            # the search of a paper at a click, the list of what it found, a quote in a few words and the sentence of each refusal of a question
│   ├── Quotes.jsx            # the column "Quotes" of the tables of instruments, and the window in which an instrument's quotes are changed
│   ├── Buckets.jsx           # a category's buckets: their shares and the instruments' targets, and the editors of both
│   ├── Bonds.jsx             # the panels of the bonds' tab: what they cost and are worth, their table, their periods, the form of a new bond (its types from the logic)
│   ├── Portfolio.jsx         # what the instruments of a category cost against what they are worth, over time: the choice of those drawn, the line of each in its colour, and the change of their prices
│   ├── Import.jsx            # the import of an XTB export: the steps of the download, the field for the file, the preview, the button
│   ├── Rates.jsx             # the exchange rates panel, at the bottom of every category's tab, with the way to remove a currency, and the form of a new currency
│   ├── Fund.jsx              # the panels of the emergency fund (where it stands, its target and monthly expenses with a save of their own, its accounts and the form of a new one): of its tab and of its step
│   ├── Accounts.jsx          # the accounts' table (with the tick which closes one) and the form of a new account, of the accounts of one part: of the cash view, the emergency fund's view and the steps
│   ├── Basics.jsx            # the choices of the language and of the theme and the fields of the budget, each linked to its part by one table: of the settings view and of the steps
│   ├── Kept.jsx              # what the project keeps: the tick of each part (of the first step and of the settings), the settings' panel for it, and the window of the plus
│   ├── Plan.jsx              # a contribution plan as a table, its notes, the box of the emergency fund and the record, which the calculator and the dashboard share
│   ├── FileDialog.jsx        # the Project window and the window of a first visit (with its welcome): example, new, open; save as, download a copy
│   ├── Unlock.jsx            # the window which asks for the password of a sealed file, or its recovery code (what the store is given by unlockWith)
│   ├── PriceDialog.jsx       # the download of prices: the key, what is sent, the run, its result, the button which opens it, and the note under a chart with days of no quotes
│   ├── Charts.jsx            # SVG charts, no library; the line chart writes amounts in the wallet's base currency, or as it is told, draws steps and breaks a line where a day has no value; the grouped bars can put a pale band of a colour behind a group; a chart of a history has its ranges, where asked a legend of buttons which hide its lines (with *All* and *None*, and a dimmed one for what is no longer held), and an axis in per cent
│   └── Widgets.jsx           # metric, editable table, expander, note, slider; how the known categories look, and the colour of the accounts of the plan
├── styles/
│   ├── face/ ui/             # TonkaUI kit styles
│   └── app.css               # app styles and chart colours
├── tools/                    # Node scripts, run on your computer
│   ├── wallet.cjs            #   the app's scripts loaded into Node (with what the browser gives them: the text decoder and
│   │                         #     the unpacking of a zip), reading and writing a wallet file
│   ├── import-xtb.cjs        #   the XTB import from the command line: the file, the arguments, what is printed
│   ├── fetch-prices.cjs      #   the daily prices (EODHD, by the go-between's own code) and the exchange rates
│   └── checks.cjs            #   the slow checks from the command line: the arguments, what is printed, the exit code (see tests.md)
├── proxy/                    # the go-between for the prices, a Cloudflare Worker the owner deploys; the page knows its address only (see prices.md)
│   ├── prices.mjs            #   the Worker: the two questions it takes, the pages it answers, what it asks of EODHD and what it gives back
│   └── wrangler.toml         #   its name, its custom domain and `ORIGINS`; no secret, no storage, no log
├── .checks/                  # the slow checks beside `tonka test` (see tests.md): walks of the page, random probes, deliberate breakages
│   ├── .cache/               #   Babel and `jsx.js`, which the page takes from the network in development mode (`--fetch-libs` fetches them; git ignores it)
│   ├── harness.cjs           #   what a walk stands on: the page served on 127.0.0.1, a headless Edge or Chrome over the DevTools protocol, both services stood in for
│   ├── world.cjs             #   the world of the walks: today, the sessions before it, the made-up answers of the two services
│   ├── buy-page.cjs          #   what the walks of the form of a purchase ask of the page, written once: its panel, its rows by their labels, its toggle, its search, the papers found; and what the parts of `buy` stand on
│   ├── password-page.cjs     #   what the parts of the walk of the password of the file stand on, written once: a made-up disk behind the stubs of `LocalFile`, the functions of the page, the moves of a person, the window which switches the encryption on walked through
│   ├── project-page.cjs      #   what the parts of the walk of a new project stand on, written once: the functions of the page, the browser's files stood in, the broker's export, the moves through the steps
│   ├── walk.cjs              #   one walk in one language, in a process of its own
│   ├── probe.cjs             #   what a random probe stands on: its options, a generator with a seed, the lines it prints
│   ├── layer.cjs             #   runs the walks, the probes and the breakages (or a part of them, `--shard K/N`), several at a time, and says what came of each
│   ├── walks/                #   one walk a feature, each run in English, Polish and Portuguese
│   │   ├── prices.cjs        #     the download of prices and rates, and the category which goes first in the price window
│   │   ├── tabs.cjs          #     the tabs of the categories and the settings (a table of categories with no targets) which take a category in or out, and the plus of the rail with what it offers, and a click of the mouse on every box of every tab
│   │   ├── invested.cjs      #     the purchase cost against the worth in every category, in steps, the money put in from outside on the dashboard, and the days with no worth
│   │   ├── xtb.cjs           #     the XTB import in the page
│   │   ├── sealed.cjs        #     a sealed file opened in the page: the password window, wrong and right, the recovery code, giving up, the start of the page, the padlock, saving after
│   │   ├── project-start.cjs #     a new project (part): the window of a first visit, the window Project, the base currency chosen once (the zloty) and its list inactive after, the emergency fund alone
│   │   ├── project-steps.cjs #     a new project (part): the first step and its theme, the steps to the end, back to the first, a copy downloaded, saved as a file and written by itself after
│   │   ├── project-again.cjs #     a new project (part): a second project over a saved one, New project and Open the example over unsaved changes, the folded forms in the tabs, saved by a download, a sealed project
│   │   ├── project-parts.cjs #     a new project (part): what a project keeps, the plus and its window, the settings which take a part out, the import which brings the accounts in
│   │   ├── project-fund.cjs  #     a new project (part): the plus and the settings while the first step is open, the loan filled and emptied, the emergency fund taken out and brought in
│   │   ├── project-prices.cjs #    a new project (part): the price window from the steps, what a download brings to their tables, the last step and its prices, no bar over the steps
│   │   ├── base.cjs          #     the example counted in dollars: the sign of the dollar in the amounts and on the axes of the charts, none of the euro, the settings' line
│   │   ├── bonds.cjs         #     the bonds' tab: kinds, rates, the form, the chart (steps, days with no worth), a click of the mouse on Show details
│   │   ├── dashboard.cjs     #     the order of the dashboard's panels, the line of the home in its history, the legend of the composition, the panel of the money to put in, the buckets no longer on it, the record and the way to the calculator
│   │   ├── legend.cjs        #     the legend of the history of the net worth: a line hidden with the mouse and with the keys, every line hidden, the choice kept over a range, a tab and a language and not over a reload, the narrow screen in both themes
│   │   ├── papers.cjs        #     the choice of the instruments in the shares' and the metals' tabs: the buttons and their colours, the lines and the numbers of those chosen, one sold, days with no quote, the change of the prices, the keys, both widths and themes
│   │   ├── holdings.cjs      #     the one table of a category
│   │   ├── categories.cjs    #     a wallet with more in it: the axes of the charts, the poorer bonds' tab (and what the details of a bond lack), the one table in all its cases, the steps of a new project
│   │   ├── removals.cjs      #     an account closed and a currency removed, with the refusals
│   │   ├── browser.cjs       #     a browser which lacks a thing: the message in place of the app, the panels drawn without an extra, a sealed file refused, the table of Data & privacy
│   │   ├── transactions.cjs  #     a transaction in another currency: the form, the table, what was put in, the hint, the currency held, the money of a sale
│   │   ├── buy-form.cjs      #     the form of a purchase with the mouse (part): the search, the choice, the figures, a purchase from an account, a refusal, the price of a day, a currency the wallet lacks, a metal in grams, no account
│   │   ├── buy-answers.cjs   #     the form of a purchase (part): no key, every refusal in words, a late answer and a thrown one, the form on a phone in both themes, the figures' places, what it offers and sends
│   │   ├── buy-held.cjs      #     the form of a purchase (part): what is held for long, the column of the quotes and its window, a purchase and a sale in the transactions, a paper typed by hand, one held already
│   │   ├── buykeys.cjs       #     the same purchase with the keyboard alone: Enter searches, the papers found are buttons, the cursor on the day, the arrows choose a currency and an account, Enter adds; the window of the quotes by keys, Escape
│   │   ├── plan.cjs          #     the panel *My plan* of the dashboard and what follows it: what it shows, its table (an account ticked, the gold not, the sum as typed, the levelling, the refusal, the buying, the names of its fields, the save read back, the focus), an empty plan, a project with no accounts and no home, a phone of 390 px, the map of the portfolio with the group of cash, the lines and the chart of an amount to put in, the way from the settings
│   │   ├── loan.cjs          #     the loan with a fixed period: the line of the periods, the new figures, the refusals, the mark and the note in the chart, the fee which follows the day, the simulator, a narrow screen
│   │   ├── password-enable.cjs #   the password of the file (part): the panel, the three steps which switch the encryption on, the refusals at the field, the generated password, closing at each step, a wrong code, a save which fails, another wallet opened under the window, the file read by Node's own copy of the logic
│   │   ├── password-change.cjs #   the password of the file (part): the change by the password and by the code, switching off, the refusals each beside its field, a save which fails keeps the ring, another wallet opened under either window
│   │   ├── password-states.cjs #   the password of the file (part): the example, a project in no file, a browser without WebCrypto, a file the page cannot write into, both widths and themes, the keys, no secret left in the page
│   │   └── refusals.cjs      #     the colour of a refusal at every place which saves
│   ├── probes/               #   random wallets from a seeded generator held to a second count written apart from the logic
│   │   ├── series.cjs        #     the retail bonds: the kinds, the price of a day, the table, the history
│   │   ├── holdings.cjs      #     the one table, the rate of a day, what was put in, the axes of the charts
│   │   ├── project.cjs       #     a wallet begun from nothing: the categories, an account, a currency, the store, the prices of the last step, the newest close of an answer
│   │   ├── base.cjs          #     a wallet in euros and the same amounts in another base currency: what it is worth, what it plans, what it advises, counted a second way
│   │   ├── invested.cjs      #     the purchase cost against the worth, the opening stock, the days with no worth
│   │   ├── papers.cjs        #     random choices of instruments: the sum and the line of each against a count apart, the lines adding up, the change of the prices; a tree before it gives the same history
│   │   ├── contributed.cjs   #     the money put in from outside: a count of the moves of money, equal to the net worth where nothing is gained, and unmoved by prices and interest
│   │   ├── home.cjs          #     the history day by day: the home on each day, the days written, the deed moved, the sale dated back
│   │   ├── parts.cjs         #     the parts a project keeps: add, remove and keep in random sequences, what a part holds, the numbers which stay, a file of version 12
│   │   ├── loan.cjs          #     the loan with a fixed period and another rate after it: the balance and the payment against closed formulas, a booked or planned prepayment either side of the change counted a second way, to the cent
│   │   ├── proceeds.cjs      #     the money of a sale booked on an account: the amount at the rates of the day, the movement, the refusals, the net worth
│   │   ├── purchases.cjs     #     purchases in one step in random wallets: the account, the quantity, the currencies, what was put in before and after, a refusal changing nothing
│   │   ├── settings.cjs      #     the settings which take a category in or out
│   │   ├── crypt.cjs         #     random texts and passwords (Unicode too) through the sealing, the codes and the changes of the password: the text always the same, no piece of the wallet in the envelope, a count of the keys apart
│   │   └── plan.cjs          #     the plan of investing: its rows and what is outside it, the targets brought to 100, its save, the closing of an account, the split of an amount among its items, what the plan holds and the sum typed, a file of version 19 against the tree before
│   └── breakages/            #   faults made on purpose, `[what is broken, file, from, to, options]`
│       ├── places.cjs        #     the shape of an entry and the reading of its places, shared by the tool and by `checks.test.cjs`
│       ├── logic.cjs         #     faults of the wallet logic and of the rules about the code, each run against every suite
│       └── views.cjs         #     faults of the views, each run against the walk or the suite which is to notice it
└── .tests/                   # `tonka test fortress_wallet`: a suite is a `.test.cjs` file here (see tests.md)
    ├── .gitignore            #   the scratch folder of a test run
    ├── check.cjs             #   what every suite shares: `ok`, the summary line, the guard, a few helpers (no suite)
    ├── source.cjs            #   how the suites read the scripts as text (no suite)
    ├── export.cjs            #   how the suites make a made-up zip, .xlsx and XTB export to read (no suite)
    ├── page.cjs              #   how the suites read a page: the scripts of its head in their order, and its policy whole (no suite)
    ├── needs.cjs             #   what the page's code and styles need of a browser as patterns, one for each thing of the check, the cosmetic CSS, and the newer things watched for (no suite)
    ├── advice.golden.json    #   the hints as the app gave them, for advice.test
    ├── core.test.cjs         #   the module rules, the files which name a category, the known categories
    ├── checks.test.cjs       #   the quick rules of the slow checks: every place of every breakage in its file once, no private file named
    ├── docs.test.cjs         #   the README and `docs/`: the length of the README, the links, the opening of each file, the table of suites
    ├── browser.test.cjs      #   the check of the browser in app.html run in made-up browsers, and the sources held to its list
    ├── ci.test.cjs           #   the two workflows and the action of the checks on GitHub, read by a reader of YAML made here, the parts the breakages are run in, how the harness loads the page, and the faults a run does not try
    ├── valuation.test.cjs    #   valuation in the base currency (and in zloty, by hand), how the investments divide against their targets
    ├── plan.test.cjs         #   the contribution calculator, the purchases of one category
    ├── mortgage.test.cjs     #   the loan: its schedule, the saves and bookings, what the view shows
    ├── advice.test.cjs       #   the hints, their texts and order
    ├── cash.test.cjs         #   the cash accounts and their movements
    ├── transactions.test.cjs #   buying (and from which account), selling, adjusting, removing, quantities
    ├── listings.test.cjs     #   the table of exchanges against one written by hand, a symbol as a broker's ticker and back, the other places which write an exchange down
    ├── purchases.test.cjs    #   a purchase in one step: the paper, the currency, the price or the amount, the account, what was put in, every refusal changing nothing
    ├── holdings.test.cjs     #   the one table of a category's instruments: its rows (the cost of each from the replay of its own category, not of the whole wallet), its save, the amount and the currency of the purchase
    ├── instruments.test.cjs  #   adding an instrument, the save of their table
    ├── buckets.test.cjs      #   the buckets, their shares and the targets inside them
    ├── settings.test.cjs     #   the settings' save, the categories of a wallet, the price service key
    ├── rates.test.cjs        #   the exchange rates and their save
    ├── dates.test.cjs        #   the dates of the calendar, and those the services answer
    ├── rules.test.cjs        #   the level a refusal is shown at
    ├── format.test.cjs       #   the file's version, keys, migrations and refusals
    ├── series.test.cjs       #   the kinds of series, what is known of a bond, its periods and what a unit is worth on a day, by hand
    ├── bonds.test.cjs        #   the series of a name, cost, gain, the periods, the saves, the types and a new bond, the history day by day
    ├── history.test.cjs      #   stored prices, the history, the purchase cost against what it is worth, the money put in from outside, the charts' ranges
    ├── xlsx.test.cjs         #   the .xlsx reader: a zip, one in a zip, broken and oversized files
    ├── xtb.test.cjs          #   the XTB export's records, its import, the preview, the refusals
    ├── start.test.cjs        #   a wallet which holds nothing: every set of categories and of parts, the change of the set in place, its refusals, what a wallet holds and what it lacks
    ├── parts.test.cjs        #   the parts a project keeps: the list, what a part holds, adding, removing, keeping, the entries which refuse a part not kept, a category by the plus, the XTB import bringing cash in
    ├── store.test.cjs        #   saving the open wallet
    ├── online.test.cjs       #   the exchange rates, asked of the service
    ├── proxy.test.cjs        #   the go-between for the prices, run in Node with EODHD stood in for: what it takes, whom it answers, the key, what it asks, what it gives, its two files
    ├── prices.test.cjs       #   the download of prices and rates, a search and the close of a day, the whole way to an import, the services stood in for
    ├── gaps.test.cjs         #   what the wallet lacks, and what a run leaves remembered
    ├── download.test.cjs     #   the page's download
    ├── links.test.cjs        #   which links in the notes keep their address
    ├── remember.test.cjs     #   what the app keeps in the browser
    ├── crypt.test.cjs        #   the sealing of the file: both ways in, Node's own crypto both ways, every bit changed, the shapes refused, the recovery code, the password's rules, no secret in a refusal
    ├── privacy.test.cjs      #   a lint of the sources, and the page's policy
    ├── tools.test.cjs        #   the copies the tools keep, the import tool end to end, a sealed file refused by every tool, the date `fetch-prices` starts from
    ├── translations.test.cjs #   the keys, their languages, and their use in the code
    ├── views.test.cjs        #   what can be read off the text of the views, and the ten colours of the lines of single papers off the styles
    └── build.test.cjs        #   the built index.html
```

`scripts/core` has no JSX, and its files lie in three layers, each reaching only its own and the ones below: the plain files (`base.js`, `browser.js`, `dates.js`, `chart-math.js`, `i18n.js`, `links.js`, `xlsx.js`, `config.js`) know nothing of the wallet; `wallet/` is the wallet logic, which touches no DOM; the rest (`store.js`, `local-file.js`, `remember.js`, `online.js`) reaches outside the wallet: files, the browser's storage, the services. The wallet logic with the plain files it needs runs in Node too (the tools and the tests load it, `CORE_FILES` in `tools/wallet.cjs` lists them), and would move to another framework with the `I18N` texts.

Each of those files is one **module**:

- After its header comment a file is a single declaration, `const Name = (() => { … return { … }; })();`, and the global is named after the file: `wallet-file.js` makes `WalletFile`, `local-file.js` makes `LocalFile`, `config.js` makes `Config` (`i18n.js` makes `I18N`).
- A module names another one, `I18N` included, only inside a function. Every file therefore loads on its own, and the order of loading does not matter.
- No local aliases of another module's functions: a call shows where it goes, as in `Dates.parse(x)`.
- A module reaches only its own layer and those below, and there is no cycle among them: the plain files reach no module of `wallet/`, and `wallet/` none of the outer layer.
- A module gives only what something outside its file reads: the app, the tools or the tests.
- A function declared directly in a module is no longer than 100 lines, and every function a module gives has a comment right above its declaration. The shape of a value which many places pass on (a position, the summary, a contribution plan, a row of the schedule) is described once, where it is made, as a `@typedef` or in an `@returns` with its fields; any other comment names it and does not repeat them.

A new module goes into the layer it belongs to (`wallet/` for the wallet logic, beside it for the others; `CORE_FILES` in `tools/wallet.cjs` too, if the tools need it) and into `.tests/core.test.cjs` with the modules it reaches. The suite holds every file of `scripts/core` to these rules, the list and the sources to each other, every `Module.name` written in the app and the tools to a name the module gives, and every name a module gives to a reader; the length of the functions and the comments of the ones a module gives; and that the names of the browser's stores and the default name of a wallet's file stand between quotes in one file each (`remember.js`, `local-file.js`). It also lists the files in which the id of a known category (`equities`, `metals`, `bonds`) stands between quotes, as a key or after a dot, each with its reason: what the app knows of the categories is in `Categories` and in the table of their looks (`CATEGORY_LOOKS` in `Widgets.jsx`), and a file which names one of them besides is a place more to change.

A view changes the wallet through a function of the logic: it collects the fields and calls it through `app.attempt`, which shows a refusal and tells the view whether the change was made. The function checks everything first; refusing, it throws `Rules.RuleError(key, vars)` and leaves the wallet as it was. `Rules.level` says how the refusal is shown, as a warning for a key which starts with `warn_`, as an error for any other. Only the language, the theme and the strategy notes are assigned by their views. Two places of `Loan.jsx` show a refusal otherwise, by writing its text into the page: the note which says a loan has no schedule, and the preview of a prepayment; So does `Password.jsx`, whose calls of `Crypt` are asynchronous, where `app.attempt` is not: it writes a refusal in its window, beside the field it belongs to. `views.test` lists these places, and a view which catches a refusal anywhere else fails it. What a view shows of the numbers (the shares of the categories, of the buckets and of the instruments against their targets, what a plan spends) it takes from `Valuation` and `Plan`, which count them, and not from its own sums. A file which cannot be read is no refusal of a change: the import panel (`Import.jsx`) meets `Xlsx.Unreadable` itself and shows its text with `app.say`, while what the sheets say and what the import does are refused with `Rules.RuleError` and shown through `app.attempt`.

The views are the `.jsx` files of `scripts/` and `app.jsx`, loaded by name, so they share one global scope as the modules do. A view `XView` lives in `X.jsx`, and its file gives the other files nothing else. What several views use lies in a file with no view of its own. A name at the top level of a file which only that file reads begins with `_`, and one which another file reads does not; no view file needs another, not even round a circle. No function at the top level of a view's file is longer than 100 lines: a view is put together from panels, each a function of its own at the top of the file (`_xPanel(app, …)`), and what the panels share, such as `change` in the mortgage view, is given to them as an argument. One table in `Widgets.jsx` (`LEVELS`) says how each level of a message looks, its colour (a toast of the kit) and its icon; `Note` and `say` read it. The steps of a new project (`NewProject.jsx`) are put together of panels of other files, none of them a copy; the one table of what a known category's step shows beyond the common panels is there, and `core.test` lists that file with its reason. The views run in no suite, but `.tests/views.test.cjs` reads their text for these rules, for every component and function they use having a source, for every `Alert`, `Theme` and `UI` name they write being one the kit gives, and for the places where they meet a refusal. What a view draws differently where the browser lacks a feature, it asks `Browser.can` (the extras of the check of the browser, see browsers.md); a missing feature is no refusal of a change, so it is no `Rules.RuleError`.

### Adding a known part

A part the app knows is a row in `Parts` (`scripts/core/wallet/parts.js`: its id, the key of its name, which is the title of its tab, the key of the line which says what it gives, whether a project begun in the page keeps it at first), what it holds in `_found` of the same file (the one place which says that a part holds something; the file check, `Start` and the refusals all read it), and what a project without it leaves out in the views, each by asking `Parts.kept`. Besides them: the entries into the part which refuse with `Parts.need`, the keys of the texts (`part_<id>_help`, `part_found_…`), the migration of the file format (with a list of its own: it never reads `Parts.ids`), and the tests which list the parts (`parts.test`, `format.test`, `start.test`). A part which holds accounts also says which roles of an account need it, in the one table `Parts.roleNeeds` (the accounts of a role belong to every part the role needs: what a part holds, the roles `Cash.roles` gives and the entries refused all follow from it); `parts.test` holds its keys to `Cash.ROLES`. A part which has a tab of its own is a view (`Emergency.jsx`, `Mortgage.jsx`) built of panels its step of a new project shows too; a part whose panels the tab and the step put together alike has them in a file with no view (`Fund.jsx`).

### Adding a known category

A category the app knows is a row in `Categories` (`scripts/core/wallet/categories.js`: its id, the key of its name, the target and the buying of a new file, whether it is sold, whether it has a unit (only the metals do, and a list of the metals the app knows, each with the units it is held in)) and a row in `CATEGORY_LOOKS` (`scripts/Widgets.jsx`: the icon of its tab, its colour class and, if it has a line in the history of the net worth, the colour of that). Besides them:

- a key `cat_<id>` and a key `cat_help_<id>` (the line the plus and the first step say of it) in `locales/translations.toml`, in three languages;
- the colour class in `styles/app.css` (not one in use: `c7` is the colour of the cash accounts of the plan, `ACCOUNT_CLS` of `Widgets.jsx`): its variable `--cN` and every rule the classes of the others have, the fill of a chart and the key of its legend (`.chart .cN, …`), the line of a series (`.s-cN`, and its place in the `.chart-line` rule) and the bar of the target chart (`.tbar-plot.cN`);
- the tests which list the categories: `core.test` (the list of known ones, which holds their order, targets and names) and every file `core.test` lists as naming one, which a new one may join with its reason.

A category the app does not know can be in a wallet file all the same: it is named by its id and drawn grey.
