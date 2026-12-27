# Privacy and security

Where the wallet lives, what the browser remembers and what the page asks of two outside services.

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
- **Keep your wallet outside the project folder**, for example in your documents. `tonka serve` answers on this computer only (127.0.0.1), so the folder's files, `data/` among them, are not handed to your network; with `--network` it listens on every interface, and then anyone who can reach your computer can fetch them. Git ignores `data/` (all but the example) and the tools' copies (`*.backup-*`) as a second line of defence, not as a place for the wallet.
- Upload the built files only, never the project folder.
