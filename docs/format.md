# The file format

What a wallet file holds, key by key, and the steps of changing the format.

## The wallet file

Plain JSON that you can read, diff and back up. Keep your own file outside the project folder (see [Security](privacy.md#security)).

A file whose values the app cannot use (text where a number belongs, a negative price, an exchange rate of 0, a date the calendar does not have, an id such as `__proto__`) is refused, with the places to correct named; nothing in it is repaired without you. A date is written `YYYY-MM-DD`; a time after it is allowed.

Instruments, transactions, cash accounts and their movements, and events of the mortgage are told apart by their `id`. A transaction, account, movement or event with none, or an empty one, gets it when the file is opened, as an instrument without the key does.

A change made in the app passes the same check of its values: one after which the wallet would not open, or which cannot be checked or written, is undone, with the reasons named, and nothing of it is saved.

The main keys:

| Key | Contents |
|---|---|
| `version` | the version of this format (now 19; a file without it is 1) |
| `settings.price_api_key` | your own [EODHD](https://eodhd.com/register) key, saved from the price window. It is private: keep it in your file only, never in the example. A file of a version before 19 has it emptied on opening: the key of the old service is another company's and goes nowhere else |
| `settings` | language, the base currency (`base_currency`: `EUR`, `USD` or `PLN`, the currency every amount you typed and every worth is in; chosen once when a project is begun, and a file which names none counts in euros), exchange rates (`fx`: units per 1 EUR; one for the base currency where it is not the euro), emergency fund target (`emergency_target`) and monthly expenses (`monthly_expenses`; a file which lacks them gets 10000 and 1650 where the project keeps the emergency fund, and 0 where it does not), income, % for prepayment, thresholds |
| `categories` | any of `equities`, `metals`, `bonds`, or none (a file without the key gets all three): target % and `buy` (false = frozen: never bought, never sold). **Settings** brings one in, as the last one and with a bucket named after it in the wallet's language (none when it has a bucket already or the name is taken), and takes one out with its buckets, only when no instrument is of it or in its buckets, sold-out ones counted; the history keeps its `cat_<id>`. A category other than the three, which a file may hold, can be taken out and not brought in |
| `parts` | the parts the project keeps besides its categories, a list in the app's order: `cash` (the cash accounts, with their movements), `emergency` (the emergency fund: its accounts, their movements, its target and the monthly expenses) and `loan` (the home with its loan). A file without the key keeps all three, and so does every file of a version before 13; the list may be empty. **A part which is not in the list holds nothing** (what each holds is in [the accounts and the parts](#the-accounts-and-the-parts)); a file which breaks that is refused, with the places named and the part each belongs to, and so is a change in the page which would leave a wallet like it. The page brings a part in with the + at the bottom of the rail (and a new project chooses its parts at its first step) and takes one out in **Settings**, only while it holds nothing; an XTB import brings `cash` in, as the broker's account is cash. A part taken out gives its fields back what a new wallet has |
| `buckets` | groups inside a category, each with its share (`target_pct_in_category`) and an optional `max_pct_in_category` limit. Shares in a category must add up to 100% (a category with one bucket may have none). Instrument targets in a bucket must add up to 100%, or be all 0 (you pick the instrument yourself). The calculator splits money by both |
| `assets` | instruments: currency, opening quantity, price, target within bucket, sell alert. `bought` (the day the opening quantity was bought, or null) and `paid` (the price of one unit of it, 0 or more, or null, in the currency `paid_currency` names, in the instrument's own where that is null) say what it cost, and are typed in the one table of the instrument's tab (the opening stock table of the equities' tab, the bonds' own table for a bond); a bond may also have `maturity` (a day). Where a bond's file has none of the three, its series tells them (see [How it calculates](calculations.md#how-it-calculates)) |
| `quote_units` of an instrument | how many of the instrument's own units the price service's price covers: a number above 0 and at most a million, 1 by default. Gold and silver held in grams have 31.1034768 (the service gives the price of a troy ounce); every other instrument has 1. It is set once, when the instrument is added (`Instruments.add`), and no table changes it; the only place which reads it is the one which takes a downloaded price in (see [Held in other units than the price is of](prices.md#held-in-other-units-than-the-price-is-of)) |
| `paid_currency` of an instrument | the currency `paid` is in: `null` (the instrument's own) or one of the wallet's currencies, the euro or one with a rate. The one table of a category saves it, as a code only where it is another than the instrument's own |
| `bond_kind`, `bond_rates` of an instrument | what a bond is: `bond_kind` is `null` or the kind of its series (`OTS`, `ROR`, `DOR`, `TOS`, `COI`, `EDO`, `ROS`, `ROD`), `bond_rates` the list of the percent a year of each of its periods, in order, each a number from 0 to 100, empty by default. Typed in the bonds' tab; with a kind, a day of purchase and a rate the bond is worth what they give, and its `price` is then read by no one |
| `transactions` | buy / sell / adjust; quantity = opening quantity + transactions. `currency` of a transaction: the currency its `price` is in: `null` (the instrument's own) or one of the wallet's currencies; a file of version 10 opens with `null` in each, a currency equal to the instrument's own is saved as `null`, and the import writes `null`. The `fee` stays in euros, the currency of a price (kept, none and the instrument's own saved as none, a currency the wallet has not refused, the instrument's price brought up to a price in another currency at today's rates) |
| `cash`, `cash_log` | cash accounts with a role (`emergency`, `prepay`, `home`, `other`: the role says which parts the project must keep for the account to be in it) and their movements, each amount in its account's currency. The emergency fund's accounts lie here, as the accounts of the role `emergency`. A movement has `own` (true or false): true is money from outside the wallet (every movement made by hand, a sale's money put on an account), false one inside it, which only the import of the XTB export makes, for each operation of its account but a deposit (a purchase, a sale, a dividend, interest, a tax); the line of what was put in counts the first only. A file of version 16 opens with `own` true for every movement but the imported ones (ids `xtb-`) whose type, the note's text before its colon, is not `Deposit` |
| `house`, `mortgage` | the home (price, value, deposit, deed date) and the loan (amount, rate, payments, fee, events) |
| `fixed_months`, `variable_rate_pct`, `variable_fee_pct` of the loan | a rate fixed for a period, then another (version 18; a file of version 17 opens with `null` in each, which is one rate to the end). `fixed_months` is a whole number from 1 to `term_months`, counted from the first payment, or `null`; `variable_rate_pct` is the rate of the payments after it, from 0 to 100, and needs a fixed period; `variable_fee_pct` is the fee of a prepayment made in that time, from 0 to 100, `null` meaning `prepayment_fee_pct`. The period `term_months` long is no change, nor is an equal rate |
| `deposit_date` of the home | the day the deposit was paid, or `null`: the history counts the deposit from that day only, `null` from always (a file of version 15 opens with `null`). Not after today, like `deed_date`, which is refused in the future by the save (a file which has one opens, and counts the home as not yet bought until that day) |
| `history` | stored prices (and what each was on a day), the history built from them (the bonds counted at the prices of each day), the purchase cost against what it is worth, and the money put in from outside (the day and the price of an opening stock, an opening quantity bought after the last day, every instrument, the purchase cost on each day of the history, a bond counted from its rates), the ranges and axes of the charts, a purchase priced in the currency it was paid in (the rate of the day, the last before it, the first after it, none; the fee in euros, a sale, the costs `WalletHistory.costs` gives) |
| `prices`, `fx_history` | stored prices (instrument → date → [opening or null, close], in its currency) and exchange rates by date |
| `price_asked` of an instrument, `fx_asked` | what the page has asked the services about and had an answer to: for an instrument, by the kind of question (only `days` since version 19: one series of every day), a first and a last day (`["2026-01-05", "2026-03-10"]`; days without a time, in order); for the rates `null` or `{ "from": …, "to": …, "currencies": ["USD"] }` (see [The download in the page](prices.md#the-download-in-the-page)) |

Older files, including those of the earlier Python version (with Polish category ids), are migrated automatically when opened; a file of version 8 or older loses the years of bonds it holds (`bond_years`), which no price followed, and every instrument gets a kind of series and rates, empty, so that it is worth what it was. A file of version 12 or older opens with all three parts (`parts`: `cash`, `emergency` and `loan`), as it kept everything before. A file of version 13 opens with `emergency` added to its `parts`, between the two it had (its accounts, target and expenses were always there, so it keeps the fund as it was); where it holds an account of the prepayment pot or of the home fund and does not keep the loan, which such an account now needs, it keeps the loan too, empty, rather than lose the role of the account (the page takes the loan out again once those accounts are given another role). Nothing else of it changes. A file of version 14 or older opens with a `quote_units` of 1 for every instrument (its prices were always of the units it is held in), and is worth what it was. A file of version 18 or older gets the prices of the new service when it opens (version 19: the prices come from EODHD, which knows an instrument by `CODE.EXCHANGE`): a `price_symbol` without an ending is of the United States (`NKE` becomes `NKE.US`), `.DEX` becomes `.XETRA`, `.LIS` `.LS` and `.FRK` `.F`, gold and silver of the list get `XAUUSD.FOREX` and `XAGUSD.FOREX`, and any other symbol is emptied, as a wrong one is a question refused; what was asked about (`price_asked`) and the key of the old service are emptied, so the first download asks for a new key. The prices, rates, history and the price of each instrument stay as they were: the same numbers before and after. A file of a newer version than the app knows is refused rather than guessed at.

## The accounts and the parts

An account has a role and belongs to every part its role needs: the one table `Parts.roleNeeds` says which, and what a part holds, which roles a project can give an account (`Cash.roles`) and which entries are refused all follow from it.

| Role of an account | The project must keep |
|---|---|
| `emergency` (the emergency fund) | `emergency` |
| `prepay` (the prepayment pot) | `cash` and `loan` |
| `home` (the home fund) | `cash` and `loan` |
| `other` | `cash` |

A part **holds something** when it has at least one of these, and then it cannot be taken out (the refusal says which):

| Part | What it holds |
|---|---|
| `cash` | an account whose role needs it (any but `emergency`) and a movement on one; a movement of an account which is not there |
| `emergency` | an account of the role `emergency` and a movement on one, a target or monthly expenses above 0 |
| `loan` | a price, value or deposit of the home above 0, an amount of the loan above 0, a payment of the contract, an event of the loan, an account of the role `prepay` or `home` and a movement on one |

The income and the thresholds which have a value of their own (the share for the prepayment, the least prepayment, the yield of the alternative, the drift, the days of a stale price) hold nothing. An entry which would put something into a part the project does not keep is refused first: a new account, a movement on one, a save of the cash table which gives an account a role, and a target or monthly expenses above 0 (0 is always allowed). Closing an account is never refused.

**Changing the format** (a key added, removed or given a new meaning):

1. Raise `FORMAT` in `scripts/core/wallet/wallet-file.js`.
2. Add a step to `MIGRATIONS` that turns the previous version into the new one.
3. Give the key its default where `normalize` fills in what a file lacks (for a key of an instrument, `_completeAsset`), so that a wallet which has none gets it.
4. Check its value: `_shapeProblems` holds the parts of a file to their kind, `problems` the values in them. Add a case of a wrong value to the refusals of `.tests/format.test.cjs`.
5. Update `SHAPE` and `VERSION` in `.tests/format.test.cjs`, and `version` in `data/wallet.example.json`, which holds the key too. The sentence of the table above which names the current version (`now N`) is held to `WalletFile.FORMAT` by the same suite.
6. A step which touches the list of the parts writes its own list of them, never reading `Parts.ids` (migration 14 does): a later change of that list must not change what an old step gives. `format.test` shows it with a core whose list is another.

A key which a view lets the user edit asks for more than the file:

- its save, in the logic: a function of the module of what it belongs to, which checks first, refuses with `Rules.RuleError` and changes nothing when it does (`Instruments.save` for the instruments' table, `Bonds.save` for the bonds'), and its tests in the suite of that module;
- its column or field in the view, and the key `col_…` or `field_…` of its text in `locales/translations.toml`, in the three languages;
- the places which make such an object besides `normalize`: a new instrument (`WalletFile.instrument`, which `Instruments.add` and `Xtb.apply` call), and an example wallet, which holds every key of the version;
- the sentences of these docs which give the version or name the key, and the suites which list the keys (`SHAPE` of `format.test`, the suite of its module).
