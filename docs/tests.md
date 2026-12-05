# Tests and checks

The suites of `tonka test`, the slow checks of the page in a browser, and what to look at by hand.

## Tests

```bash
tonka test fortress_wallet          # or one suite: node .tests/<name>.test.cjs
```

| Suite | What it holds |
|---|---|
| `core` | the rules of the modules of `scripts/core`, the files which name a known category, the known categories, no list of funds in the code, and that the tree of `structure.md` names every file |
| `valuation` | valuation in the base currency and net worth, how the investments divide against their targets, and that a wallet in grams counts as the same one in ounces |
| `plan` | the contribution calculator: waterfill, the emergency fund, the prepayment pot, purchases by target, recording a plan, the purchases of one category |
| `mortgage` | the loan: its schedule, payments and prepayments booked and deleted, the saves of its parameters, what the view shows |
| `advice` | the hints in every language, each rule one by one, and their order against `advice.golden.json` |
| `cash` | cash accounts: the save of the table, a new account, closing one, a movement, every balance moving by what its log says, the roles a project can give |
| `transactions` | a transaction recorded, what it does to a quantity, what is left of a quantity below a millionth of a unit, transactions removed |
| `holdings` | the one table of a category's instruments: its rows, what each cost and gained, its save, and the amount and the currency of a purchase |
| `instruments` | adding an instrument (its symbol, a unit only where there is one, its quotation), the save of their table, its category from its bucket (and what it moved), the opening stock |
| `buckets` | percentages inside a bucket (100% or all 0%), bucket shares (100%), moves and deletions keeping that, the bucket table of the settings, one save of the buckets for both views |
| `settings` | the settings' save, the categories of a wallet taken out and brought in, and the price service key |
| `rates` | exchange rates: their save, a new currency, a currency removed, the base currency (the euro, the dollar or the zloty) and an amount into it and back, the cross rate of a day |
| `dates` | dates the calendar has and has not, in every form which takes one, and the rate service's date |
| `rules` | the level a refusal is shown at |
| `format` | the file's version and keys, the migrations, and the files refused for values the app cannot use |
| `series` | the retail treasury series: the eight kinds, what is known of a bond, its periods and what a unit is worth on a day |
| `bonds` | cost, gain and rows of the bonds, the save of their table and rates, the types of bond, a new bond (Polish or of a general type) in whole units, and their history day by day |
| `history` | stored prices, the history built from them, what was put in against what it is worth, the rate of a day, and the ranges and axes of the charts |
| `xlsx` | the .xlsx reader on a small export made up here: a zip, broken, cut and oversized files, all of which end in a refusal of the reader |
| `xtb` | the records of an XTB export, its import, the preview of it, every refusal, the bucket of a new instrument (the equities', a bond ETF too), and the symbols of its tickers |
| `start` | a wallet which holds nothing, for every set of known categories and of parts, the change of the set in place, its refusals, what a wallet holds, what its prices say, what it lacks |
| `parts` | the parts a project keeps: the list, the roles and the parts each needs, the roles of a part's tab, what a part holds, adding and removing, the entries refused, the plus, the XTB import |
| `store` | saving the open wallet: autosave, a file changed elsewhere, downloads, a refused change undone, and a project made in the page |
| `online` | the exchange rates: what is sent, past the browser's cache, what of the answer is taken, and that a wallet replaced meanwhile gets nothing |
| `prices` | the download with the services stood in for, which close is an instrument's price (one with none takes the newest), the quotation units, a typed ticker's symbol, `fetch-prices` |
| `gaps` | what a wallet lacks as of a day, the questions which would bring it, the category which goes first, and what a run leaves remembered |
| `download` | the page's download with the services stood in for: what is sent, a stop, a limit, a failure, a refused question asked again, what it remembers |
| `links` | which links in the notes keep their address |
| `remember` | what the app keeps in the browser |
| `privacy` | a lint of the sources, the services' addresses and hosts in `online.js` alone and no HTML written from text in the app's own files among them, and the page's policy |
| `tools` | the copies the tools keep, the import tool end to end, and the day `fetch-prices` starts from |
| `translations` | every key in every language, placeholders, every key written whole in the code and every text the code names as a key a key, number formats |
| `views` | the text of the views: sources, names, function size, where a refusal is caught, the forms of an instrument and a bond, its move, `.content`, the kit's names, the steps' prices |
| `build` | the built `index.html`, when there is one, and the reader of a page's policy |
| `checks` | the quick rules of the slow checks: every place of every breakage is in its file once, the shape of each entry, no private file named |
| `browser` | the check of the browser in `app.html` run in made-up browsers, and the page's code and styles held to its list of what a browser must have |
| `ci` | the workflow and the action of the checks on GitHub, read by a reader of YAML made here, the parts (`--shard K/N`) of the breakages, and the copy of the tree they are made in |
| `docs` | the README and `docs/`: the length of the README, every link and anchor, the opening of each file and of each suite, the table of suites |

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
| `Parts` | `parts` (`format` for the file, `start` for a project begun) |
| `PriceHistory` | `prices`, `gaps` and `download` |
| `Online` | `online`, `prices`, `download` |
| `Store`, `LocalFile` | `store` (`Store.openNew` too) |
| `Remember` | `remember` |
| `Links` | `links` |
| `Texts`, `I18N` | `translations` (and every suite which reads a text) |
| `tools/checks.cjs`, `.checks/` | `checks` (the rules which need no browser); the rest is the slow layer below |
| `README.md`, `docs/` | `docs` |
| `.github/` (the workflow and the action), `--shard` of the slow layer, the copy of the tree for a breakage | `ci` |
| `Browser`, and the check of the browser in `app.html` | `core` (`Browser.can`) and `browser` (the check itself) |
| `Base`, `Config` | through the others |

Two suites write temporary files, always in the system's folder for them, and run the tools: `prices` (`fetch-prices` from end to end, with the services stood in for) and `tools`. Every other suite runs in memory, and none of them reaches a network.

### The slow checks

Beside `tonka test` stands a second, slower layer, which the suites cannot be: the views run in no suite, and what a person sees is held by walks of the page in a browser. It is no part of `tonka test` (it needs a browser and a long time, and CI does not run it). The whole of it is run at the very end of a series of tranches, or when the owner asks, not after each one; a tranche runs only what it touched (the walk of a view it changed, by name: about a minute; the breakages it added, by name) and adds to the layer: a tranche which changes a view changes its walk, one which adds logic adds the breakages of it.

```bash
node tools/checks.cjs <walks|probes|breakages|all> [name] [--lang en|pl|pt] [--runs N] [--jobs N]
node tools/checks.cjs --fetch-libs      # once: the page's libraries into .checks/.cache
```

A line a check (`  ok   name` or `  FAIL name`, a failed one with what failed under it), a summary of each layer with its time, and an exit code: 0 when everything passed, 1 when anything failed or broke off (a walk which stops is a failure, not silence), 2 when it cannot run (no browser, no libraries). `name` picks one walk or probe, or the breakages whose name holds the text, or one of several texts parted by `|` (`logic` and `views` pick a list); `--lang` one language of the walks.

- **Walks** (`.checks/walks/`, one a feature, each run in English, Polish and Portuguese): the page is served on 127.0.0.1 as `tonka serve` gives it and driven in a headless Edge or Chrome over the DevTools protocol (Node's WebSocket, nothing installed). Both services, the prices and the rates, are stood in for with made-up answers, and every other request is answered in the browser or refused: a walk fails when the console logged an error, when a request tried to leave the machine or when a host nobody gave leave to was asked. Texts are asked of the page by their key, so one walk serves all three languages; days and expected numbers are counted from today, apart from the logic; a walk waits for the page to be still, never for a time; the "Project" window which the page opens by itself at its start is closed by the harness, as a person closes it, except in the walk which is about it (`project`). Walks: the download of prices and rates (`prices`), the tabs of the categories and the settings, with a click of the mouse on every box of every tab (`tabs`), what was put in against the worth (`invested`), the XTB import (`xtb`), a new project, with the base currency chosen once, the prices downloaded from its steps, its last step and the bar which is not over the steps (`project`), the example counted in dollars (`base`), the bonds, with a click of the mouse on **Show details** low on the page at three widths of the window (`bonds`), the one table of a category (`holdings`), the colour of a refusal (`refusals`), an account closed and a currency removed (`removals`), a transaction in another currency (`transactions`), a browser which lacks a thing the page needs, of its code or of its CSS: the message in place of the app, the panels drawn without an extra, the table of what the browser can do (`browser`), and the cases of the last tranches on a wallet with more in it than the example: the axes of the charts, the poorer bonds' tab, the one table of a category in every case, the steps of a new project (`categories`).
- **Probes** (`.checks/probes/`): random wallets from a generator with a seed (the same run for the same seed; 1000 runs by default, `--runs` changes it), held to a second count written apart from the logic, with a table of the cases each met so that it shows what it measures.
- **Breakages** (`.checks/breakages/`): lists of faults made on purpose, `[name, file, from, to, options]`. The tool copies the tree to the system's temporary folder (of `data/` the example alone), first sees that the copy without a fault passes, then makes one fault at a time: a fault of the logic must fail some suite of `.tests`, a fault of a view the walk or the suite its entry names. A fault nothing notices fails the list, unless it is listed as equivalent, with the reason; a place which is not in its file exactly once fails it too, so the lists follow the code (`checks.test.cjs` holds that quickly).

What it needs: Node with a WebSocket (22 or newer), Edge or Chrome (the usual places, or the path in `FORTRESS_BROWSER`; none found: one sentence and exit code 2), and the two libraries the page takes from the network in its development mode, Babel and `jsx.js`, from `.checks/.cache/` (git ignores it). `--fetch-libs` fetches what is missing from the addresses `app.html` names: the one moment this layer touches the network; the walks never do. Everything it writes (the browser's profiles, the copies of the tree) goes to the system's temporary folder. It reads nothing of `data/` but the example. The comparison of two trees, an old and a new, is no part of it. Time on the machine it was written on (16 cores, `--jobs` 4): the walks 3 to 4 minutes (each of the twelve in three languages), the probes 8 seconds, the breakages of the logic 11 minutes and those of the views 24 minutes, so `all` takes about 40.

### Checks in continuous integration

What GitHub runs is in `.github/workflows/ci.yml`:

| When | What runs |
|---|---|
| a push to any branch | `test` (`tonka test`, by the workspace's workflow, as before) and `smoke` (the walk `project` in English: a few minutes) |
| a pull request to `main` | `test`, `walks` (a job for each language), `probes`, `breakages` (four jobs, a quarter of the faults each) and `slow`, which waits for all of them |
| a run by hand (**Actions**, **CI**, **Run workflow**) | what a pull request gets, on the branch chosen |

The job `slow` is the check a pull request has to pass. Its name is fixed, and however many jobs the layer holds it passes when the tests and every job of the layer passed: a job which failed, was cancelled or was skipped fails it. The owner makes it a required check by hand, in the repository's settings on GitHub (a rule for `main`, require status checks, `slow`). No file of the project does that, and none can. A newer push, or a newer run on the same pull request, takes the place of an older one. The workflow may read the repository and nothing more, has no secrets, reads nothing of `data/` and sends nothing.

Every job but `test` checks out `.github/actions` of the app into `.ci`, and uses the action `.github/actions/workspace/action.yml`, which makes the workspace the workspace's own workflow makes (TonkaJSX and the app checked out, the library of `lib.tonkajsx.com`, Node 24 with the cache of npm, `npm ci`) and fetches the libraries of the walks (`--fetch-libs`, the one use of the network of the layer). It differs in one thing: TonkaJSX lies in the folder `tonka` and the app in it, because a checkout of TonkaJSX at the root of the job would delete the first checkout, the one which holds the action. The jobs run what they run in `tonka/<the app's name>`, on `windows-latest`, where Edge is, and where the harness finds it. A job which fails shows it in the log of its step: a failed `node tools/checks.cjs ...` names the walk, the probe or the fault.

One part of the faults by hand: `node tools/checks.cjs breakages --shard 2/4` runs every fourth fault from the second; the parts 1 to 4 together are all the faults, each once. `--list` says which faults a part holds and runs none (`breakages --shard 2/4 --list`), and a name goes with both (`breakages "browser:" --shard 1/3`). A part is a fault list's own order cut in turns, so every part has both the faults of the logic and those of the views; the control (every suite passes on a copy with no fault) runs in each part.

The times, measured on the machine the layer was written on (16 cores) with the two jobs at a time which a runner of four processors runs by default: `smoke` 52 seconds; one part of four of the breakages (224 of the 894 faults) 22 minutes 40 seconds, of which the control of the tree is about 5 and the faults of the logic another 5 (the faults of the views, a walk each, are the rest). A runner is taken to be twice as slow, so a part takes about 45 minutes and its job is given 90; the walks of a language and the probes are far shorter (limits of 45 and 30 minutes, and of 20 for `smoke`). Where the parts outgrow their limit, raise N in the matrix of `breakages` and in its command together (the suite `ci` holds them to each other): twice the parts, half the time of each.

The suite `ci` reads the workflow and the action with a small reader of the subset of YAML they are written in (there is no package of YAML in the workspace), shows that it reads made-up files well and badly, and holds them to rules, each shown to find the faults made up for it: the triggers (a push to any branch, a pull request to `main`, a run by hand, nothing else), nothing of a safety kind (no `pull_request_target`, no secrets, only the right to read, nothing of `data/`), a time limit for every job which runs steps, which jobs run on a push and which do not, the job `slow` (the only job which waits, for the tests and every job of the layer and for nothing else), the script of `slow` (it reads `join(needs.*.result, …)`, fails for every result which is not `success` and for a list of another length than the jobs it waits for, and swallows nothing: no `|| true`, `exit 0`, `set +e`), a job or a step which goes on after a failure (no `continue-on-error` in the workflow or the action, no step of the layer run `if: always()` or after a failure; only `slow` runs whatever came before it), the one command of each job of the layer (`smoke`, `walks`, `probes` and `breakages` run exactly their command and no other, no `echo`, no `|| true`), the languages of the walks and the parts of the breakages in their matrices, every `uses` pinned to a version (only the workspace's workflow is at `main`) and the local action there, and the steps of the action as the workspace's workflow has them, in its versions. Besides the text, the suite runs the script of `slow` in a bash, for the 256 lists of four results and for lists of other lengths, the empty one too, and shows that only four successes end with 0, and that the scripts spoiled the ways the text rules name end with 0 for other lists too (two ways, `|| true` after the loop and `set +e`, change nothing in a run, and only the text rule holds them). The bash is looked for in the usual places (Git for Windows of the user or of the machine, the path, `/bin`); where none is found the checks of the run fail and say so, they are not skipped, and the text rules stand alone either way. The faults the suite is shown to find are in `.checks/breakages/logic.cjs`, the entries `ci:`. It runs nothing on GitHub: whether `windows-latest` has Edge for the harness, whether `--fetch-libs` works from a runner and whether the jobs fit their time limits are not held here, and are seen in the first runs.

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
9. **The import:** in the market's tab open **Import an XTB export** and drop a real export in it (the zip as XTB gives it, then its .xlsx): the preview lists the tickers, a new instrument has a bucket of the equities to choose (an ETF of bonds, such as LYQ2.DE, too), **Import** changes the wallet, and the network panel shows that nothing goes out. Drop a file which is no export, and a text file: each is refused in the language of the wallet. Look in the three languages and in the dark theme; the suites read none of the views.
10. **A new project:** open the page with nothing remembered (the **Project** window opens over the example by itself; close it and the example stays; reload the page and it opens again), choose **New project**, tick a category, go through the steps, import an export in the first step of the shares, enter an instrument, an account and a currency by hand, enter the loan in its step (or go on with it empty), go back to the first step and change the choice (what you entered stays; a category which holds an instrument cannot be unticked), then **Save as a file**: the steps go and the dashboard shows. Look at the steps of the shares and of the metals, which open with **Download prices** (the bonds' step has none), and at the last step: three numbers, the table, the panel *Prices* (only where an instrument has no price or can be asked about) and one panel which keeps the project; no yellow bar over a step, and the bar over the other tabs. Open the window from a step with your key, close it, and look that the step shows what came. In Firefox the same ends in a download, and the steps go too. Look in the three languages and in the dark theme; the network panel shows that nothing goes out. The suites read none of the views.
11. **The bonds:** in the bonds' tab add a bond from the folded form (a general type with its name, currency, price and maturity, and each Polish series by its whole units; a fraction is refused), switch on **Show details** with a click, low on the page, and look that the top bar and the footer stay where they are (the same for any box low on a long tab, in a narrow window too), enter the rate of each period and save: the price, the value and the chart at the top follow, and the switch stays on after the save. Choose another kind in the table (the rates it has no period for go), delete a bond (it asks to be confirmed), look at a bond with no rate and one with no kind. In the folded table of the instruments with no kind of series choose a bucket of the equities for one and save: the page says it moved, it is gone from the bonds, and the Market tab has it at 0% of its bucket. Look in the three languages and in the dark theme; the network panel shows that nothing goes out. The suites read none of the views.
12. **The one table:** in the metals' tab (and in the metals' step of a new project) type the quantity, the day and the amount of what you held at the start, and choose the currency you paid in; save, and the amount in the base currency appears, at the rate of that day (stored rates come with a download of prices; look at an amount paid in zlotys before and after one). Save again with nothing changed: nothing changes. Change the quantity of an instrument which has transactions: it is read, not typed, and says how much was there at the start. Delete an instrument (it asks to be confirmed), add one from the form, rename and move one to another bucket. Look at every axis of the charts: no tick is written alike with another, and 1 250 is not 1k. Look in the three languages and in the dark theme; the network panel shows that nothing goes out. The suites read none of the views.
13. **Closing an account, removing a currency:** in the cash view bring an account to 0, tick it, tick the confirmation under the table and save: it is gone, with its movements, and the dashboard, the calculator and the loan still draw; ticked with money in it it is refused and says how much. In the rates panel (the bottom of a category's tab) remove a currency nothing is in: it asks first; one an instrument or an account is in is refused and names them. Add it again: it works, and the next download of prices asks about its rates from the start. Look in the three languages. **The loan in a new project:** the step after the accounts shows the same panels as the tab *Mortgage & home*; go on with it empty.
14. **A purchase in another currency:** in the Transactions tab buy an instrument for a price in a currency other than its own (the select beside the price): the table shows the price as typed with its currency, the chart of what was put in in the instrument's tab counts it in the base currency at the rate of that day (stored rates come with a download of prices; look at the figure before and after one), and until a rate of that day is stored the Recommendations tab says how many purchases lack one and from which day. In the one table of a category the columns **Cost** and **Gain** follow the worth and are seen without scrolling in a window of 1300 px; an instrument with no day of purchase shows dashes there. A currency a transaction is in cannot be removed from the rates. Look in the three languages.
15. **The base currency:** in **New project** the first step has the list of currencies (the euro, the dollar, the zloty): choose the zloty, read the information about its rate, **Next**, and enter an instrument in dollars, an account and the budget: every amount is written with *zł* and the headings say *PLN*; go back to the first step: the list is inactive and says the currency is chosen. Open the example (**Project → Open example** or a reload): it counts in euros and the settings say so.
16. **An old browser:** open the page in a real browser which lacks something of the core (Safari before 16.4 cannot parse look-behind) and read the message: it is in the browser's language, names what is lacking and the lowest versions of the three browsers, and nothing else of the page is shown. In a browser which has the core and lacks an extra (Firefox has no file picker; a browser before Chrome 116 or Firefox 124 cannot stop a download) look at **Data & privacy**: the row says no, and the panel of that feature says so too. The walk `browser` takes a thing away from a current browser; it cannot tell that an old engine fails to parse a piece of syntax as the check holds. Look in the three languages.
