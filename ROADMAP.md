# Fortress Wallet: roadmap

What comes next, in short and then in detail, and what the earlier tranches did. The reviewer keeps this file: it is brought up to date when a tranche is accepted. It is a map, not an instruction: what a tranche builds is what its prompt says. Nothing of anybody's own wallet stands here.

## Next, in short

| # | Tranche | What you get |
|---|---|---|
| 25 | **Metals in one table** (prompt written 3 Dec 2026) | One table in the metals' tab in place of three: each metal with what you hold, the day it was bought and what was paid for it, its price and what it is worth. What was paid is typed as an amount in the currency it was paid in, and counted over into euros by the rate of that day. Before it the follow-ups of tranche 24: the axis of a chart writes every tick exactly, a bond with a fixed rate no longer says its rate is missing, a bond can be renamed again, and a currency whose bonds have no known cost says so. |
| 26 | **The checks in the open** | The browser walks and the random probes the reviewer runs become part of the repository: a second, slower layer beside `tonka test`. |

Later, in no order yet: taking an account or a currency out; the loan among the steps of a new project; a new project offered at the first start; the tax on a bond's interest and the fee of an early redemption; a rate for every month of the bonds which pay by the month; a hint for a bond which is past its maturity and still held (today the hint comes in the year before it); in the charts of put in against worth, what was put in drawn as steps and no line of worth where the prices of that time are missing, with a hint to download them; the prices of an instrument asked from its own first day, not from the wallet's; a later purchase (a transaction) paid in another currency than the instrument's; what each instrument of the one table cost and gained; a hint where the rate of the day of a purchase is not stored yet; a narrower table of the bonds.

The order is the owner's to change.

## How the work goes

Three take part. The **owner** says what he wants and commits. The **reviewer** (a model session) writes the prompt of each tranche and tries its definitions first on a prototype outside the repository. The **implementer** (another model session) builds the tranche in the working tree and reports. The reviewer then measures the result itself, without taking the report's word: the suites, the name of every check against the last commit, random probes against a count of its own, walks through the page in a headless browser in the three languages, and the code broken on purpose to see whether a suite notices. The answer is a verdict with those numbers, a commit message, and the next prompt.

The reviewer changes no file of the repository but this one.

## The plan in detail

### 25. Metals in one table

What the owner asked for on 3 December 2026. Of the metals' tab: are three tables needed, would one not be better? Of what was paid: a field for the currency he bought in; everything counted in euros in the end; no switch to set: he bought in zlotys, for so much, and the rest is to happen by itself.

*Stage 0, after tranche 24.*

- A bond with a fixed rate (OTS, TOS) which has its rate says nothing of a missing one. Today its details always say that period 1 lacks a rate.
- Every tick of a chart's value axis is written exactly and no two alike. Today a tick is cut to whole thousands (1 250 reads "1k"), and with a range of dates chosen the bonds' chart has an axis of "4k, 4k, 5k, 5k".
- An instrument of the bonds which is not in zlotys is told that it is no retail bond and that its price is typed; today it is sent to the table for a kind the table does not offer it.
- A bond's name is a field of the bonds' table again, and its bucket where there are several: since tranche 24 a bond with a kind could be renamed nowhere.
- A currency none of whose bonds has a known cost says so at the top of the tab, in place of "put in 0, worth 0" and a chart at zero.
- Checks for the three deliberate breakages of tranche 24's logic which no suite noticed.

*Stage I, the logic and the file, tried on a prototype.*

- Version 10 of the file: an instrument names the currency its price paid is in, or none for its own. A wallet which names none is counted as before, to the letter.
- The rate of a day: the one stored for it or for the last day before it, the first after it where none is before, today's where nothing is stored. What was put in counts an opening quantity paid in another currency by that rate.
- A module `Holdings`: the rows of the one table (what the instruments' table and the table of the opening stock say of an instrument, the amount paid for the opening quantity, its currency, and the amount in euros) and its save, which is their two saves in one. The amount typed comes back to the cent, and a table saved as it was shown changes nothing.
- The bonds keep their price paid in their own currency.

*Stage II, the tab.*

- A category other than the shares and the bonds has, under the chart of put in against worth, one table: name, ticker and price symbol, quantity and unit, the day bought, what was paid and in which currency, that amount in euros, the price and its currency, the worth in euros, the sell alert, and a way to delete. The opening stock's table and the instruments' table go from that tab; the panels of the buckets stay, folded.
- The step of such a category in a new project is the form of a new instrument and that table.
- The shares' tab and the bonds' tab stay as they are.

### 26. The checks in the open

Today the views run in no suite, and what holds them is the reviewer's walks, kept outside the repository. The plan:

- a harness in the repository which opens the page in a headless browser with the two services stood in for, and walks written for it, one a feature, each in the three languages; run by a command of its own, as it needs a browser;
- the random probes which count the logic a second way, as a slow layer beside the suites;
- the lists of deliberate breakages, with the tool which runs every suite on each.

What stays with the reviewer: the comparisons with the tree of the commit before, which are of use once, and the probes written before a tranche is built. A check the implementer has not seen says more.

### For the owner to decide

- Whether the XTB import in the page should be allowed on an empty project only (his question of 3 December 2026). The reviewer advised against: a project which holds shares already could never take a newer export in the page, and importing a newer export over an earlier import is what the import was built for and is tested.
- Whether what was paid for a metal is typed as the amount for the whole lot (tranche 25 as written) or as the price of one unit, as in the shares' table of the opening stock.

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
| 24 | accepted 3 Dec 2026 | Bonds by their own rules: the eight kinds of retail treasury bonds, the rate of each period of a bond typed in its details, and its worth counted from them day by day (before tax, nothing taken off; the typed price holds while a bond has no rate); at the top of the bonds' tab what was put in against the worth, by the day, with the choice of dates; one table of the bonds and a form which adds a bond by its kind; version 9 of the file, the yearly entries gone. The first step of a new project changes what is kept in place, and a new project saved by a download is a file. |
