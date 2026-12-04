# Fortress Wallet: roadmap

What comes next, in short and then in detail, and what the earlier tranches did. The reviewer keeps this file: it is brought up to date when a tranche is accepted. It is a map, not an instruction: what a tranche builds is what its prompt says. Nothing of anybody's own wallet stands here.

## Next, in short

| # | Tranche | What you get |
|---|---|---|
| 26 | **The checks in the open** (prompt written 3 Dec 2026) | The browser walks, the random probes and the lists of deliberate breakages which the reviewer ran outside the repository become part of it: a second, slower layer beside `tonka test`, which every later tranche runs before its report and adds to. |
| 27 | **Housekeeping** (prompt written) | The one table of a category and the bonds' table show what is read without scrolling. An account and a currency can be taken out. A new project has a step for the loan and the home. The Project window opens by itself where no project is remembered. A hint for a bond held past its maturity. |
| 28 | **Any purchase in its own currency** (prompt written) | A transaction names the currency its price is in, as an opening quantity does since tranche 25. The one table says what each instrument cost and gained. A hint where the rate of the day of a purchase is not stored. |
| 29 | **Truer charts** (prompt written; the owner has not confirmed that he wants it) | What was put in drawn as steps, and no line of worth over the days for which an instrument's prices are missing, with the way to download them. |

Later, in no order yet: the prices of an instrument asked from its own first day, not from the wallet's (the download's logic: to be done with a review); the tax on a bond's interest and the fee of an early redemption (the owner does not want them); a rate for every month of the bonds which pay by the month (the owner agreed to one a year); whether the XTB import in the page should be allowed on an empty project only.

The order is the owner's to change.

## How the work goes

Three take part. The **owner** says what he wants and commits. The **reviewer** (a model session) writes the prompt of each tranche and tries its definitions first on a prototype outside the repository. The **implementer** (another model session) builds the tranche in the working tree and reports. The reviewer then measures the result itself, without taking the report's word: the suites, the name of every check against the last commit, random probes against a count of its own, walks through the page in a headless browser in the three languages, and the code broken on purpose to see whether a suite notices. The answer is a verdict with those numbers, a commit message, and the next prompt.

The reviewer changes no file of the repository but this one.

The prompts of tranches 26 to 29 were written ahead, on 3 December 2026, for a time without the reviewer, and are not tried on prototypes. They make the implementer accept its own work (the names of the checks against the last commit, the old tree against the new one on random wallets, deliberate breakages, walks in a browser) and keep this file. A tranche built that way says so in its commit message.

## The plan in detail

### 26. The checks in the open

Today the views run in no suite, and what holds them is the reviewer's walks, kept outside the repository. The plan:

- one tool, `tools/checks.cjs`, for walks, probes and breakages, with a line a check and an exit code; no part of `tonka test`, as it needs a browser and time;
- a harness which serves the page, drives a headless browser with nothing installed, stands both services in and lets nothing else out; walks written for it, one a feature, each in the three languages;
- the random probes which count the logic a second way;
- the lists of deliberate breakages of the logic (each against every suite) and of the views (each against its walk); a breakage whose place is gone fails its list, so the lists follow the code;
- quick rules in `tonka test`: every place of every breakage is there, and no file of the layer names a private file.

Nothing of the app's behaviour changes in this tranche.

### 27. Housekeeping

- The one table of a category has fifteen columns and the bonds' table twelve: in a window of 1300 px the worth in euros and the way to delete are reached by scrolling. What is read comes first; what is rarely changed comes after.
- `Cash.close` takes out an account whose balance is 0; `Rates.remove` a currency which nothing is in.
- A step for the loan and the home in a new project, put together of the tab's panels.
- The Project window by itself where the page starts with no project remembered; nothing more kept in the browser.
- A hint for a bond held past its maturity.

### 28. Any purchase in its own currency

- The next version of the file: a transaction names the currency its price is in (none for the instrument's own); every reader of a transaction's price counts it by the rate of its day.
- `Holdings.rows` says what each instrument cost and gained in euros, by the one replay which counts what was put in.
- A hint where a purchase in another currency has no stored rate near its day.

### 29. Truer charts

The reviewer's proposals after the owner's look at the charts on 3 December 2026; he has not said that he wants them.

- What was put in is drawn as steps.
- A day on which an instrument held has stored prices, none of them of that day or before it, has no worth: the line is left out there, and a sentence says from when to when the prices are missing.

### For the owner to decide

- Whether the XTB import in the page should be allowed on an empty project only (his question of 3 December 2026). The reviewer advised against: a project which holds shares already could never take a newer export in the page, and importing a newer export over an earlier import is what the import was built for and is tested.
- Whether what was paid for a metal is typed as the amount for the whole lot (tranche 25 as built) or as the price of one unit, as in the shares' table of the opening stock.
- Whether tranche 29 is wanted.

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
| 25 | accepted 4 Dec 2026 | One table in the tab of a category other than the shares and the bonds, in place of three: each instrument with what is held, the day it was bought, what was paid as an amount in the currency it was paid in, that amount in euros by the rate of the day, its price and its worth; version 10 of the file. The follow-ups of tranche 24: the ticks of a chart's axis written exactly, the sentence of a bond with a fixed rate, a bond's name a field again, a currency with no known cost saying so. |
