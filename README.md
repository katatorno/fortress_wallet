# 🏰 Fortress Wallet

**Fortress Wallet** is a personal net-worth tracker that runs entirely in your browser. It covers an investment portfolio (ETFs, stocks, precious metals, bonds), cash, a home and a mortgage with prepayments.

Your wallet is one JSON file that lives **on your device** and never touches a server; you can encrypt it with a password. The interface is available in **English, Polish and Portuguese**.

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

- answers **"I have X to invest – what should I buy, and how many units?"** without ever selling anything,
- tracks **net worth** including the home and the outstanding mortgage,
- counts in **one currency you choose once** when you begin a project (the euro, the dollar or the zloty), with the others converted at the ECB's rates,
- shows **what a prepayment is really worth** after the fee, and compares shortening the term with lowering the payment,
- keeps **your data yours**: the page is static files, and the wallet is a file you open from your own device, which you can lock with a password.

## Features

| View | What it does |
|---|---|
| **New project** | Leads you through starting a wallet in the page: what a project is, the basics, where your data lies, what it covers, instruments with their prices, accounts, the emergency fund, the loan, and at the end what the project holds and saving it. |
| **Dashboard** | Shows net worth over time first (with your home and the money you put in from outside), then your plan of investing against its targets (*My plan*, which you change in place) beside what the portfolio is made of, and, at the bottom, what an amount you have to put in would do. |
| **Market** | The tab of the shares and ETFs: a form which adds a paper found by its name, the purchase cost against what it is worth, buckets, prices, what to buy for an amount, the XTB import. |
| **Precious metals** | The tab of every other category: one table of its instruments (gold and silver in troy ounces or in grams), the purchase cost against what it is worth, and exchange rates. |
| **Bonds** | Polish retail treasury bonds worth what the rates you enter give, and bonds of any other kind at the price you type, with cost, gain and the details of each period. |
| **Cash** | Cash accounts with their roles, currencies and balances, to open and to close. |
| **Emergency fund** | A target and the monthly expenses, how much the fund holds, how many months it covers, and the accounts it lies in. |
| **Transactions** | Buy, sell and adjust in any currency of the wallet (a purchase can be paid from an account, a sale can put its money on one), and cash deposits and withdrawals. |
| **Contribution calculator** | Turns an amount into an emergency fund, a prepayment pot, money for the accounts of your plan and purchases by target, and records the plan. |
| **Mortgage & home** | Payments, prepayments with a preview of their effect, a rate fixed for a period and another after it, charts of balance and interest, and a yearly prepayment simulator. |
| **Recommendations** | Automatic hints about the emergency fund, drift, old prices and bond maturities, and your own strategy notes. |
| **Settings** | Language, which categories and parts the project keeps, buckets and the budget (the targets are set in *My plan* on the dashboard). |
| **Project** | A window to open the example, begin a new project or open one, and to save a copy. |
| **Data & privacy** | How the app works in plain words, the password of the file, what the browser remembers, and whom the page talks to. |

Every view in full: [docs/features.md](docs/features.md).

## New in 2.3

- **The file can be encrypted with a password.** In **Data & privacy**, the panel *File password* takes three steps: a password (or one the page makes for you), a **recovery code** shown once, and its last two groups typed back. After that nobody reads the file without the password or the code.
- **An encrypted file opens in a small window** which asks for the password: from the *Project* window, from the remembered file and at the start of the page. A link in it takes the recovery code in place of the password. A padlock beside the name of the file says that it is encrypted.
- **The password can be changed and the encryption turned off**, in the same panel, by giving the password or the recovery code. After a file is opened with the code the page proposes a new password.
- **Keep an unencrypted copy until the encrypted file works.** Keep one before you first encrypt, open the encrypted file once with the password and once with the recovery code, and only then delete the old copies, which stay plain text. A lost password with a lost code is a lost file.
- **The tools in `tools/` refuse an encrypted file** with a sentence: turn the encryption off in the app first.
- **The file format is still 20.** The wallet inside is as before, and a version older than 2.3 cannot open an encrypted file. No library, no new server and no change of the page's security policy came with it. More in [docs/encryption.md](docs/encryption.md).

## New in 2.2

- **Prices come from one service, EODHD**, which knows the Warsaw exchange too. Its key is free and each person has their own. A click on **Download prices** once a week brings in every missing day of each paper with a quote symbol. The old service is gone. More in [docs/prices.md](docs/prices.md).
- **A paper is added in one form**, *Add to the wallet*: type a name (*Orlen*), choose the paper, say the day, how many and for how much, and which account paid. The price of that day can be fetched. No ticker, no symbol to type.
- **A column *Quotes*** in the tables of papers says what the prices of each are asked for (*PKN · Warsaw*); a click on it changes that.
- **My plan** on the dashboard is the plan of your investing: which categories and cash accounts belong to it, a target for each, brought to 100%. The map of the portfolio, the calculator and the hints follow it. The Settings no longer hold the targets.
- **The legend of the net worth history is clickable**: a click hides a line and shows it again.
- **A chart of single papers** in the tabs of the shares and of the metals: each paper has a line of its own and a button which hides it, the sum and the numbers count those left, and a switch shows the change of their prices in per cent.
- **The file format is 20** (it was 18 in 2.1). An older file opens and is raised to it. A file saved by 2.2 can no longer be opened by 2.1, so keep a copy of your file before you save it with the new version.

## New in 2.1

- **The charts of the net worth draw what happened**: a purchase is a jump on its day, a dashed line estimates the days with no quotes, and there are ranges of 5 and 3 years.
- **The dashboard** has a panel at the bottom, *I have money to put in*: an amount, what it would buy and a button to record the plan.
- **A first visit opens a welcome window**, with the example as the suggested button.
- **The XTB import tells you how to download the file**, step by step, with the names of the buttons in your language.
- **The history counts by the day**: the home and the loan from the deed, the deposit from the day it was paid (a new field).
- **A sale asks where its money goes**: onto an account, or out of the net worth.
- **Put in** on the dashboard is money from outside, so a sale whose money stays in the wallet changes nothing; the cost of what you hold is called *Purchase cost*.
- **A loan with a rate fixed for a period** and another after it, with a fee of its own for a prepayment and a mark where the rate changes.
- **`tonka serve` answers on this computer only**; `--network` opens it to the network on purpose.

## Where your data lives

Your wallet is a `.json` file on your own device. Open it with **Project → Open a project**.

In Chrome and Edge on a computer the app saves back into that file after every change. In other browsers, such as Firefox, Safari and phones, you download the updated file.

The file holds everything: your money, your settings and the price service key. It is plain text, which anyone who gets the file can read, until you encrypt it with a password in **Data & privacy** (see *New in 2.3*).

If the file changes on the disk while it is open here, the app does not write over it. It tells you and lets you choose.

### What the browser remembers

**The app is cookie-free, and by default it keeps nothing in the browser.** Each visit starts with the example data.

One thing can be switched on in **Data & privacy**: remembering the file you opened. Only a link to the file is stored, never its content or its path. The same page lists everything the browser holds and removes it with one button.

More in [docs/privacy.md](docs/privacy.md).

## Security

- **Who the page talks to.** Its own server, and two outside services after a click: the exchange rate service (`api.frankfurter.dev`) and a go-between which asks the price service (EODHD) for it (`fortress-prices.tomaszmeyer.com`). The security policy names these three; the browser enforces it.
- **What the policy cannot do.** It makes leaking harder. It cannot protect against someone who controls the server, because they control the page and its policy.
- **What the services get.** The rate service: your currencies' three-letter codes. The go-between: your key and a symbol per question (in a search, your text); it keeps nothing. Neither gets quantities, amounts, transactions or the file. The price window shows it before you click **Download**.
- **Your price service key** stays in your wallet file, which is plain text unless you encrypt it with a password. The page shows it covered but for its last four characters. It goes in a header of each price question, so the browser's developer tools show it while they are open.
- **The password of the file** is never stored, sent or logged: it lives in its field and in the memory of the tab while the file is open. The recovery code is shown once and kept nowhere.
- **Links in your notes** work only towards web pages and e-mail addresses.
- **Give the app an address of its own**, such as `wallet.example.com` and not `example.com/wallet`. Browser storage and file permissions belong to the whole address, so every page of a shared one has them.
- **Build with `-i -f`**, so that no code or font is fetched from elsewhere. **Data & privacy** lists every server the page has fetched from.
- **The whole policy is in `app.html`**, and the build carries it into `index.html`. What a page cannot set for itself, such as HTTPS only, is the server's. Most hosting does it already.
- **Keep your wallet outside the project folder**, for example in your documents. `tonka serve` answers on this computer only (`--network` opens it to your network, and then anyone there can fetch the folder's files).
- **Upload the built files only**, never the project folder.

The whole of it is in [docs/privacy.md](docs/privacy.md).

## Quick start

You need [Node.js](https://nodejs.org) and TonkaJSX:

```bash
git clone https://github.com/Xaeian/TonkaJSX.git
cd TonkaJSX
npm install
npm link                      # the `tonka` command works everywhere now

# put this project inside the TonkaJSX workspace
git clone https://github.com/katatorno/fortress_wallet.git

tonka serve fortress_wallet   # http://localhost:3000
```

The app opens with example data (made-up numbers). On a first visit a window stands over it: a short welcome (four rows with emoji) and three buttons in this order: open the example (the suggested one), begin a new project, open a project.

The same three buttons are at the top of the **Project** window, which opens from the top bar at any time and also saves what you edit.

A new project begins with a first step of four frames: what a project is, the basics (language, theme, currency), where your data lies, and what it covers. A **+** in the rail adds what is missing; the last step says what the project holds. More in [A new project](docs/new-project.md#a-new-project).

The page checks the browser before it starts. It needs at least Chrome or Edge 123, Firefox 121 or Safari 17.5. An older browser is told so in plain words, and the app does not start.

A few features need more: saving into the file opened, the XTB import, the ECB rates and downloading prices. Where one is missing, it is switched off with a sentence. The list is in [docs/browsers.md](docs/browsers.md).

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

## Documentation

| File | What it holds |
|---|---|
| [docs/features.md](docs/features.md) | Every view of the app and what it does, in full. |
| [docs/browsers.md](docs/browsers.md) | What the page needs of a browser, how it checks, and what it does where something is missing. |
| [docs/privacy.md](docs/privacy.md) | Where your data lives, what the browser remembers, and how the page is kept safe. |
| [docs/encryption.md](docs/encryption.md) | Encrypting the wallet file with a password: how to switch it on and open it, what it protects, the recovery code, the algorithms. |
| [docs/new-project.md](docs/new-project.md) | How a project is begun in the page, step by step, and the logic under it. |
| [docs/prices.md](docs/prices.md) | The XTB import and the prices: how they come into a wallet, in the page and from the command line. |
| [docs/calculations.md](docs/calculations.md) | How the app counts: cash, the calculator, the mortgage, bonds, costs and charts. |
| [docs/format.md](docs/format.md) | The keys of the wallet file, and the steps of changing the format. |
| [docs/translations.md](docs/translations.md) | Where the texts live and how a language is added. |
| [docs/structure.md](docs/structure.md) | The files of the project, the rules the code keeps, and what a new known category takes. |
| [docs/tests.md](docs/tests.md) | The suites of `tonka test`, the slow checks in a browser, and what to look at by hand. |

## Disclaimer

This is a tool for your own record-keeping and calculations, not investment or tax advice. The mortgage schedule is an approximation; your bank's figures are binding.
