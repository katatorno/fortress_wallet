# Fortress Wallet: roadmap

What comes next, in short and then in detail, and what the earlier tranches did. The reviewer keeps this file: it is brought up to date when a tranche is accepted. It is a map, not an instruction: what a tranche builds is what its prompt says. Nothing of anybody's own wallet stands here.

## Next, in short

| # | Tranche | What you get |
|---|---|---|
| 24 | **Bonds by their own rules** (prompt written 3 Dec 2026) | For each bond the percent of each of its own years, typed once; its worth counted from that, day by day, and so the net worth. Giving only what was paid is enough. The chart of put in against worth at the top of the tab, by day, with the choice of dates the shares have. One table of the bonds, each with its details to unfold; a form to add a bond by its kind. The table "Earned year by year" goes. The first step of a new project no longer starts from nothing. |
| 25 | **Metals in one table** | One table in the metals' tab in place of three: what you hold, when it was bought and for how much, and its price. What was paid may be given in the currency it was paid in. |
| 26 | **The checks in the open** | The browser walks and the random probes the reviewer runs become part of the repository: a second, slower layer beside `tonka test`. |

Later, in no order yet: taking an account or a currency out; the loan among the steps of a new project; a new project offered at the first start; the tax on a bond's interest and the fee of an early redemption; a rate for every month of the bonds which pay by the month; a hint for a bond which is past its maturity and still held (today the hint comes in the year before it); in the charts of put in against worth, what was put in drawn as steps and no line of worth where the prices of that time are missing, with a hint to download them; the prices of an instrument asked from its own first day, not from the wallet's.

The order is the owner's to change.

## How the work goes

Three take part. The **owner** says what he wants and commits. The **reviewer** (a model session) writes the prompt of each tranche and tries its definitions first on a prototype outside the repository. The **implementer** (another model session) builds the tranche in the working tree and reports. The reviewer then measures the result itself, without taking the report's word: the suites, the name of every check against the last commit, random probes against a count of its own, walks through the page in a headless browser in the three languages, and the code broken on purpose to see whether a suite notices. The answer is a verdict with those numbers, a commit message, and the next prompt.

The reviewer changes no file of the repository but this one.

## The plan in detail

### 24. Bonds by their own rules

What the owner asked for on 3 December 2026: to mark what percent each year earned; a choice among the kinds of bonds there are; for one who will not type more, the amount paid alone; the missing percents asked for each bond and not for a year of all of them, as each bond counts its years from its own day; the chart of put in against worth with the choice of dates the shares have, with its line of worth drawn, at the very top; per bond a switch "show details" which unfolds its years, or says that there are none; the table "Earned year by year" gone; one table in the tab in place of the bonds' table beside the general instruments' table and form.

His decisions since: one rate for a year of holding is enough for the kinds which pay by the month; the worth is shown before tax and with nothing taken off, as the tax is paid at the end.

How the retail treasury bonds work (from the Ministry of Finance's letters of issue and the pages of the bank which sells them, read in December 2026). All have a nominal of 100 PLN, and their interest periods run from the day of purchase.

| Kind | Term | Rate | Interest |
|---|---|---|---|
| OTS | 3 months | fixed | paid at the end |
| ROR | 1 year | the central bank's reference rate and a margin | paid every month |
| DOR | 2 years | the reference rate and a margin | paid every month |
| TOS | 3 years | fixed | added to the bond every year, paid at the end |
| COI | 4 years | first year fixed, then inflation and a margin | paid every year |
| EDO | 10 years | first year fixed, then inflation and a margin | added to the bond every year, paid at the end |
| ROS | 6 years, family | first year fixed, then inflation and a margin | added every year, paid at the end |
| ROD | 12 years, family | first year fixed, then inflation and a margin | added every year, paid at the end |

Each series has its own first rate and margin, and the inflation which sets a later year is the one announced in the month before that year of the bond begins. A bond which adds its interest is worth at its end the nominal times one plus the rate of each of its years, rounded to the cent only then; on a day inside a year, that year counts in proportion to its days gone. The app asks no service for the rates: the holder reads each period's rate in his account and types it.

*Stage 0, after tranche 23.*

- The first step of a new project changes the set of categories in place (`Start.keep`) and loses nothing. Today another choice starts the project from nothing and asks only when it holds an instrument, an account or a transaction, so a budget or a currency typed in the steps goes without a word.
- A new project saved as a file is a file from then on, also in a browser which only downloads (today it stays "new" there, and its steps never go).
- A step of a category lists what the category holds: what an import brought is not in the opening stock.
- A language which is no text is refused by `Start.fresh`; the README calls the last step's button by its name; the mark of a dashed line in a chart's legend is dashed.

*Stage I, the logic and the file, tried on a prototype.*

- A module `Series`: the eight kinds as one table (months to the maturity, the months one rate is for, whether the interest is added or paid out, whether the first rate holds to the end), what the name of a series tells, the periods of a bond's rates, and the price of one unit on a day counted from them.
- A bond keeps its kind and the rates of its periods in the file. With at least its first rate its price is the counted one, on every day; without one the typed price stays in force, so a bond given by the amount paid alone is worth that amount. A period which lacks a rate adds nothing, and the tab says which periods those are, bond by bond.
- A position's price, the summary, the day's snapshot and the history take a day, so a bond is worth on each day what its rates make of it.
- `Bonds`: the rows with the periods for the units held, the save of a bond's rates, a bond added by its kind (named as its series, bought for the nominal on a day, by the units or by the amount), a bond deleted, and what the bonds of a currency cost and were worth on every day.
- Version 9 of the file: the kind and the rates come in, the yearly entries of all bonds of a currency go. A wallet none of whose bonds has a rate is counted as before, to the letter.

*Stage II, the tab.*

- At the very top the chart of what was put in against the worth, in the bonds' currency, by day, with the choice of dates.
- One table of the bonds: name, kind, units, the price and the day of the purchase, the maturity, the price (typed only where it is not counted), cost, worth, gain, and a way to delete one. A switch on a bond unfolds its periods: from when to when, a field for the rate, what the period earned, the worth at its end; and a sentence on the periods which lack a rate, or that there are no details.
- "Add a bond": its kind from the list, the day, the units or the amount paid.
- The general instruments' table and its form stay, folded, for what is no retail series, such as a bond fund the import brings.

### 25. Metals in one table

The metals' tab shows three tables: its buckets, the opening stock, the instruments. One takes their place: the name, the price series, the currency, the quantity, the day it was bought and what was paid, the price. The form of a new one stays folded under it; a category with one bucket shows no panel of buckets. The shares' tab stays as it is.

The owner's decision of 3 December 2026: beside what was paid stands a choice of the currency it was paid in, and the app counts it over by the rate of that day by itself, with no switch to set; everything ends in euros.

### 26. The checks in the open

Today the views run in no suite, and what holds them is the reviewer's walks, kept outside the repository. The plan:

- a harness in the repository which opens the page in a headless browser with the two services stood in for, and walks written for it, one a feature, each in the three languages; run by a command of its own, as it needs a browser;
- the random probes which count the logic a second way, as a slow layer beside the suites;
- the lists of deliberate breakages, with the tool which runs every suite on each.

What stays with the reviewer: the comparisons with the tree of the commit before, which are of use once, and the probes written before a tranche is built. A check the implementer has not seen says more.

### For the owner to decide

- Whether the XTB import in the page should be allowed on an empty project only (his question of 3 December 2026). The reviewer advised against: a project which holds shares already could never take a newer export in the page, and importing a newer export over an earlier import is what the import was built for and is tested.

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
| 23 | accepted 3 Dec 2026 | A project begun in the page: the window **Project** (open a project, new project, open the example), the view **New project** which leads through what is kept, the shares with the XTB import, the metals, the bonds, the accounts and the budget, and ends with the save as a file; a new account and a new currency added in the page; "before" in the import's preview is what the wallet holds. |
