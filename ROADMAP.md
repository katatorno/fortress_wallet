# Fortress Wallet: roadmap

What comes next, in short and then in detail, and what the earlier tranches did. The reviewer keeps this file: it is brought up to date when a tranche is accepted. It is a map, not an instruction: what a tranche builds is what its prompt says. Nothing of anybody's own wallet stands here.

## Next, in short

| # | Tranche | What you get |
|---|---|---|
| 23 | **New project** (prompt written 3 Dec 2026) | A **Project** window in place of **File**: open a project (a `.json` file), make a new one, open the example. A new project is built in the page from nothing: a view which asks what you keep and leads through shares (with the XTB import), metals, bonds, accounts. A currency and an account can be added in the page. |
| 24 | **Bonds by their own rules** | For each bond the percent it earned in each of its own years, typed once; its worth counted from that day by day. Giving only what was paid is enough. The chart of put in against worth at the top of the tab, with the same choice of dates as the shares have. One table of the bonds, each with its details to unfold; a form to add a bond by its kind. The table "Earned year by year" goes. |
| 25 | **Metals in one table** | One table in the metals' tab in place of three: what you hold, when it was bought and for how much, and its price. |
| 26 | **The checks in the open** | The browser walks and the random probes the reviewer runs become part of the repository: a second, slower layer beside `tonka test`. |

Later, in no order yet: taking an account or a currency out, the loan among the steps of a new project, a new project offered at the first start, the tax on a bond's interest.

The order is the owner's to change.

## How the work goes

Three take part. The **owner** says what he wants and commits. The **reviewer** (a model session) writes the prompt of each tranche and tries its definitions first on a prototype outside the repository. The **implementer** (another model session) builds the tranche in the working tree and reports. The reviewer then measures the result itself, without taking the report's word: the suites, the name of every check against the last commit, random probes against a count of its own, walks through the page in a headless browser in the three languages, and the code broken on purpose to see whether a suite notices. The answer is a verdict with those numbers, a commit message, and the next prompt.

The reviewer changes no file of the repository but this one.

## The plan in detail

### 23. New project

*Stage I, after tranche 22.* The search for what a module reaches sees a name right after `...` again. *Before* in the import's preview is what the wallet holds before this import, whatever brought it in (today a second import shows 0 for every instrument). The README names the right browsers for the unpacking of a zip. The checks the deliberate breakages showed missing. The README's tree names this file.

*Stage II, the logic and the page's state, tried on a prototype.*

- `Start.fresh(language, categories)`: a wallet which holds nothing, with the categories chosen, each with one bucket of its name, their targets the known ones brought to 100, and the budget at 0.
- `Cash.open`: a new account. `Rates.add`: a new currency. Neither can be done in the page today, so the import's refusal for a missing rate cannot be mended there.
- `Store.openNew`: a wallet which is in no file yet, unsaved from the start, until it is saved as a file or downloaded.
- The window **Project**: open a project, new project, open the example; save as, download a copy. A folded form of a new account in the cash tab, one of a new currency in the rates' panel.

*Stage III, the view "New project"*, first in the rail while the project is in no file:

1. a greeting, what the app is, the language, and three switches: which of the categories you keep;
2. shares and ETFs: the XTB import, or the form of a new instrument and the opening stock;
3. precious metals: the form and the opening stock;
4. bonds: the form and the bonds' table;
5. accounts and the budget, a new currency;
6. done: what the project holds, save as a file or download.

The panels of the steps are the functions the tabs use, so a tab which changes changes its step.

Left out: taking an account or a currency out, the loan among the steps, a new project offered at the first start.

### 24. Bonds by their own rules

What the owner asked for on 3 December 2026: to mark what percent each year earned; a choice among the kinds of bonds there are; for one who will not type more, the amount paid alone; the missing percents asked for each bond and not for a year of all of them, as each bond counts its years from its own month; the chart of put in against worth with the choice of dates the shares have, with its line of worth drawn, at the very top; per bond a switch "show details" which unfolds its years, or says that there are none; the table "Earned year by year" gone; one table in the tab in place of the bonds' table beside the general instruments' table and form.

How the retail treasury bonds work (from the pages of the Ministry of Finance and of the bank which sells them, read in December 2026). All have a nominal of 100 PLN, and their interest periods run from the day of purchase.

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

Each series has its own first rate and margin, and the inflation which sets a later year is the one announced before that year of the bond begins. The app asks no service for it: the holder reads each period's rate in his account and types it.

*Stage I, the logic and the file.*

- The kinds as one table of `Bonds`: the term, what happens to the interest, how the rate is set. The series of a name already gives the kind and the month of purchase.
- A rate for each interest period of each bond, kept with the bond. A year a period; for the kinds paid by the month the plan is one rate for a year of holding, as nobody types twenty-four of them.
- The worth of a bond on a day, counted from what was paid and its rates: the years over compounded where the interest is added to the bond, the running one in proportion to its days. What a paying kind paid out is earned, and not in the bond's worth.
- With no rate the bond is worth what was paid, and the tab says which details are missing. The amount paid alone is a whole entry: the units are the amount by the nominal.
- A new version of the file: the rates of a bond come in, the yearly entries of all bonds of a currency go.
- A typed price stays for what is in the category and is no retail series, such as a bond fund the import brings.

*Stage II, the tab.*

- At the top the chart of what was put in against the worth, in the bonds' currency, by day, with the choice of dates.
- One table of the bonds: the series, units, the day and the price of the purchase, the maturity, the worth and the gain. A switch on a row unfolds that bond's years: the period, its rate, what it earned, the worth at its end; with no rates, a sentence that there are no details.
- "Add a bond": its kind from the list, the month and the year, the amount paid or the units.
- The general instruments' table and its form stay, folded, only for what is no retail series.

For the owner to decide: whether one rate a year is enough for the kinds paid by the month; whether the worth is shown before tax only, or also after the tax on interest and the fee of an early redemption.

### 25. Metals in one table

The metals' tab shows three tables: its buckets, the opening stock, the instruments. One takes their place: the name, the price series, the currency, the quantity, the day it was bought and the price paid, the price. The form of a new one stays folded under it; a category with one bucket shows no panel of buckets. The shares' tab stays as it is.

For the owner to decide: a price paid in another currency than the instrument's, counted at the rate of that day (metals priced in dollars and bought for another currency).

### 26. The checks in the open

Today the views run in no suite, and what holds them is the reviewer's walks, kept outside the repository. The plan:

- a harness in the repository which opens the page in a headless browser with the two services stood in for, and walks written for it, one a feature, each in the three languages; run by a command of its own, as it needs a browser;
- the random probes which count the logic a second way, as a slow layer beside the suites;
- the lists of deliberate breakages, with the tool which runs every suite on each.

What stays with the reviewer: the comparisons with the tree of the commit before, which are of use once, and the probes written before a tranche is built. A check the implementer has not seen says more.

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
| 22 | accepted 3 Dec 2026 | The XTB export imported in the page: one reader of `.xlsx` and one import for the page and the tool, a preview, the bucket of a new instrument chosen; the bonds' chart counts every year's entry. |
