# Fortress Wallet: roadmap

What comes next, in short and then in detail, and what the earlier tranches did. Whoever builds a tranche keeps this file: the tranche moves to Done, with the commit of the one before it, and what comes next is brought up to date. It is a map, not an instruction: what a tranche builds is what its prompt says. Nothing of anybody's own wallet stands here.

## Next, in short

| # | Tranche | What you get |
|---|---|---|
| – | No tranche is written yet; tranche 30 mended what the whole slow layer showed after tranches 26 to 29. | The reviewer runs the whole layer once more after it, to end the series with a clean run. |

Later, in no order yet: the slow checks run by the continuous integration (they need a browser on the machine); the prices of an instrument asked from its own first day, not from the wallet's (the download's logic: to be done with a review); the tax on a bond's interest and the fee of an early redemption (the owner does not want them); a rate for every month of the bonds which pay by the month (the owner agreed to one a year); whether the XTB import in the page should be allowed on an empty project only.

The order is the owner's to change.

## How the work goes

Three take part. The **owner** says what he wants and commits. The **reviewer** (a model session), when there is one, writes the prompt of each tranche and tries its definitions first on a prototype outside the repository. The **implementer** (another model session) builds the tranche in the working tree, accepts it itself and reports. Its acceptance is `tonka test fortress_wallet`, the walk or the breakages it touched from the slow checks (`node tools/checks.cjs walks <name>`: the page in a headless browser in the three languages; `breakages <name>`: the code broken on purpose to see whether a suite or a walk notices), the name of every check against the last commit, and the old tree against the new one on random wallets, which stays outside the repository. The whole slow layer takes about 40 minutes, so it is run at the very end of a series of tranches, or when the owner asks. The implementer keeps this file too. A reviewer who measures the result afterwards does it outside the repository and says what the numbers are.

## The plan in detail

There is no tranche to write up here yet.

### For the owner to decide

- Whether the XTB import in the page should be allowed on an empty project only (his question of 3 December 2026). The reviewer advised against: a project which holds shares already could never take a newer export in the page, and importing a newer export over an earlier import is what the import was built for and is tested.
- Whether what was paid for a metal is typed as the amount for the whole lot (tranche 25 as built) or as the price of one unit, as in the shares' table of the opening stock.

## Done

Tranches are numbered here from 11, where the reviewer's notes are firm; the first ten are told with what came before them.

| # | Commit | What it did |
|---|---|---|
| up to 10 | `9a94318` to `0f002f9` | 25 to 28 Nov 2026. The first version on TonkaJSX: the tabs, the wallet's file with a version, the XTB import and the price history as tools, nothing kept in the browser. Then the first ten tranches: the file made safe (one changed elsewhere is not written over, values the app cannot use are refused), every change checked in the logic first and undone when the wallet would not open with it, the logic as modules of one file each, the changes of the loan, the price download as shared code. |
| 11 | `40d56d7` | Counts the prices a wallet lacks; a download the page can stop. |
| 12 | `1836fb2` | The missing prices downloaded in the page, after it shows what is sent and where. |
| 13 | `6efd21a` | The older history by the week; every question past the browser's cache. |
| 14 | `5ba11a4` | What was asked is remembered: missing is what was never asked. |
| 15 | `8dfd004` | The rates remembered up to the newest day an answer brought. |
| 16 | `e36e533` | What a sale of everything leaves, under a millionth of a unit, counts as none. |
| 17 | `43309f6` | A refused price question is asked once more at the end of a download. |
| 18 | `97df008` | A tab for each category; the settings take a category in or out. |
| 19 | `13b7aeb` | Bonds in their own currency: cost, value, gain, what each year earned; version 8 of the file. |
| 20 | `deb4456` | All of the code held to rules a test checks, and one place for each thing. |
| 21 | `1bc5c93` | What was put in against the worth in every category, from the day bought; the opening stock; a suite a module. |
| 22 | `f3e695f` | The XTB export imported in the page: one reader of `.xlsx` and one import for the page and the tool, a preview, the bucket of a new instrument chosen; the bonds' chart counts every year's entry. |
| 23 | `80b39f7` | A project begun in the page: the window **Project** (open a project, new project, open the example), the view **New project** which leads through what is kept, the shares with the XTB import, the metals, the bonds, the accounts and the budget, and ends with the save as a file; a new account and a new currency added in the page; "before" in the import's preview is what the wallet holds. |
| 24 | `720c3b7` | Bonds by their own rules: the eight kinds of retail treasury bonds, the rate of each period of a bond typed in its details, and its worth counted from them day by day (before tax, nothing taken off; the typed price holds while a bond has no rate); at the top of the bonds' tab what was put in against the worth, by the day, with the choice of dates; one table of the bonds and a form which adds a bond by its kind; version 9 of the file, the yearly entries gone. The first step of a new project changes what is kept in place, and a new project saved by a download is a file. |
| 25 | `5eb2986` | One table in the tab of a category other than the shares and the bonds, in place of three: each instrument with what is held, the day it was bought, what was paid as an amount in the currency it was paid in, that amount in euros by the rate of the day, its price and its worth; version 10 of the file. The follow-ups of tranche 24: the ticks of a chart's axis written exactly, the sentence of a bond with a fixed rate, a bond's name a field again, a currency with no known cost saying so. |
| 26 | `8149f4c` | The slow checks in the repository: `tools/checks.cjs` runs the walks of the page in a headless browser (each in English, Polish and Portuguese), the random probes and the lists of faults made on purpose, beside `tonka test`; `tonka test` holds that every place of every list is still in its file. One change of behaviour for the owner: the price window opened from a category's tab (the market's too) asks about that category's instruments first, and says so. |
| 27 | `9b7aa2a` | What is read comes first in the wide tables: the one table of a category has its worth in euros in a window of 1300 px, the bonds' table its worth in euros and the way to delete one (the days of purchase and maturity and the bucket stand after them). An account which holds 0 is closed by a tick in the table of the accounts (`Cash.close`, with its movements), a currency which nothing is in is removed from the rates panel (`Rates.remove`, with its stored rates and its place in what was asked). A new project has a step for the loan and the home, made of the panels of the tab (`loanPanels`, in `Loan.jsx`). The Project window opens by itself over the example, once for each load of a page which remembers no project. A bond held past its day of maturity gets a hint with its name and the day. |
| 28 | `d92fd7d` | A transaction names the currency its price is in (version 11 of the file; the instrument's own where it names none), chosen beside the price in the form of a new transaction and shown with it in the table; what was put in, the bonds' cost and a purchase's bringing up the instrument's price count it in that currency at the rate of the day (`WalletHistory.rateOn`). `Holdings.rows` gives each instrument its `cost_eur`, `gain_eur` and `cost_known` from the replay which gives what was put in its `invested`, and the one table of a category has columns of the cost and the gain after the worth, seen without scrolling at 1300 px. A hint says how many purchases in another currency have no stored rate within a week up to their day. A currency a transaction's price is in cannot be removed. A table of the accounts which names an account twice is refused whole. |
| 29 | `4fe8070` | Charts which tell the truth about the prices. What was put in is drawn as steps (on the category's chart, the bonds' and the dashboard's dashed line), the line of the worth is broken over the days on which an instrument which has stored prices is held and none of them is from that day or before (`WalletHistory.portfolio` and `Bonds.history` give `value: null` there; `invested` is as it was), and a sentence under the chart says from which day to which the quotes are missing, that they are not in the wallet and that prices are downloaded in the price window, with its button. The rate of a day moved to `Rates.on` (with `Base.asOf`), so that a purchase in another currency brings the instrument's price up at the rate of its own day, not today's (the fault of tranche 28). |
| 30 | built 4 Dec 2026, not committed when this was written | What the whole slow layer showed, once, after tranches 26 to 29 (50 minutes): the walks 33 of 33, the probes 5 of 5, the faults 818 of 822. No walk or probe failed and nothing showed a fault of the app: the four faults nothing noticed and the one marked equivalent which was not were lists and checks, and this tranche mended them. Two faults of the rules of the modules (a reach into a module the list does not name) injected `Dates` into `rates.js`, which has reached it since tranche 29: they inject `Buckets` now. The walk `categories` reads the sentence of what a bond's details lack (the kind, the day, both), each at the right bond, and the walk `project` the theme of a new project (a dark theme chosen on the page is the new wallet's). The fault which made `Holdings.rows` read the costs of the whole wallet's replay in place of its category's was called equivalent; a wallet of two categories shows it (an opening quantity with no day enters on the first day of its own category's history, and a category with no day of its own has no history while the shares' has), and `holdings.test` now counts it by hand. |
