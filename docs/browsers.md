# Browsers

What the page needs of a browser, how it finds out before anything else runs, and what a person sees where something is missing.

## The check

The first script of the page, in `app.html`, looks at the browser before Babel, the kit or the app load. It is written in ES5, so that it parses in the very browser it checks, and it sends nothing and keeps nothing. Its list is the one list of what the page needs: every other place reads it.

- **The core** is what the page cannot start without: the syntax and the objects the code stands on, and the CSS it is drawn with. A browser which lacks any of it gets a message in place of the app, in its own language (English, Polish or Portuguese; English for any other), saying what it lacks, the lowest versions of the three big browsers and that the data in the person's file is untouched. The check sets `window.FortressBlocked`, and `app.jsx` then starts nothing.
- **The extras** are what one feature needs: the page runs, and that feature is drawn without it. The check leaves the answers in `window.FortressCaps` (`key` → `true` or `false`), and `Browser.can(key)` reads them. Where nothing was checked, in Node, in the tools and in the tests, `Browser.can` says yes.
- **A piece of syntax** is found out by making a script of its own which holds it, and seeing whether it ran: a script which a browser cannot parse stops nothing else, and the page's policy allows a script written in the page. The piece stands in a function, so that it leaves no name on the page: the built page has short names of its own, and a second declaration of one stops the whole app. Objects and methods are asked with `typeof` and `in`.
- **A thing of CSS** is asked with `CSS.supports` (the layers, with the object `CSSLayerBlockRule`). A browser with no `CSS`, or none with `supports`, lacks it: that is no exception. Without these the scripts run and the page has no colours, or no styles at all.
- **The message** is in the script and not in `locales/translations.toml`, because a page which did not start has no texts to read. This is the one text of the page outside that file. The rows of the table in **Data & privacy** and the sentences of the panels which are drawn without an extra are in the file as every text is.

The lowest versions which the core asks for are Chrome or Edge 123 (for `light-dark()`), Firefox 121 (for `:has()`) and Safari 17.5 (for `light-dark()`): the highest of each column of the table below. The check is made of the text of the code, not of this table: `.tests/needs.cjs` holds a pattern for each thing, `browser.test` finds the code's uses of them in `scripts/`, `scripts/ui/` and `app.jsx` and the styles' in `styles/`, holds the list to them in both directions, and holds this table, the README's sentence and this paragraph to the list.

## What the page needs

The versions are the lowest which have the thing, from the compatibility data of MDN (browser-compat-data 8.1.12, of 3 December 2026); `none` means the browser has not got it. The numbers are Chrome's; Edge has them from version 79 at the earliest, as it was another engine before. A piece of syntax is a thing whose line is code which a browser runs only if it parses it; the five of CSS, from `light-dark()` to `@layer`, are asked with `CSS.supports`; the others are questions put to objects.

| Key | What | Level | Chrome and Edge | Firefox | Safari |
|---|---|---|---|---|---|
| `chain` | optional chaining, `?.` | core | 80 | 74 | 13.1 |
| `nullish` | nullish coalescing, `??` | core | 80 | 72 | 13.1 |
| `logicalAssign` | logical assignment, `??=` and the two others | core | 85 | 79 | 14 |
| `spread` | object spread and rest, `{ ...x }` | core | 60 | 55 | 11.1 |
| `catchBare` | `catch` with no variable | core | 66 | 58 | 11.1 |
| `lookbehind` | look-behind in regular expressions | core | 62 | 78 | 16.4 |
| `namedGroups` | named groups in regular expressions | core | 64 | 78 | 11.1 |
| `dFlag` | the `d` flag of regular expressions | core | 90 | 88 | 15 |
| `finally` | `Promise.prototype.finally` | core | 63 | 58 | 11.1 |
| `hasOwn` | `Object.hasOwn` | core | 93 | 92 | 15.4 |
| `at` | `.at()` of arrays and strings | core | 92 | 90 | 15.4 |
| `replaceChildren` | `replaceChildren()` of an element | core | 86 | 78 | 14 |
| `lists` | `flat`, `flatMap`, `fromEntries`, `matchAll` and `trimStart` | core | 73 | 67 | 13 |
| `resize` | `ResizeObserver` | core | 64 | 69 | 13.1 |
| `blob` | `Blob.text()` and `Blob.arrayBuffer()` | core | 76 | 69 | 14 |
| `lightDark` | `light-dark()` colours, one value for each theme | core | 123 | 120 | 17.5 |
| `colorMix` | `color-mix()` colours, the tints of the kit | core | 111 | 113 | 16.2 |
| `hasSelector` | the `:has()` selector | core | 105 | 121 | 15.4 |
| `container` | `@container` queries (`container-type`) | core | 105 | 110 | 16 |
| `layers` | `@layer`, the cascade layers the kit's rules lie in | core | 99 | 97 | 15.4 |
| `files` | saving into the file opened (`showOpenFilePicker`) | extra | 86 | none | none |
| `xtb` | unpacking an XTB export (`DecompressionStream` and its `deflate-raw` format) | extra | 103 | 113 | 16.4 |
| `rates` | a request with a time limit (`AbortSignal.timeout`) | extra | 103 | 100 | 16 |
| `prices` | a download which can be stopped (`AbortSignal.any`, and the limit) | extra | 116 | 124 | 17.4 |
| `remember` | remembering the file (`indexedDB`, and the picker which gives the file) | extra | 86 | none | none |
| `crypto` | a file sealed with a password (the WebCrypto: `crypto.subtle` with keys derived by PBKDF2 and HKDF) | extra | 41 | 34 | 11 |

`AbortSignal.timeout` in Chrome and Edge 103 to 123 ends a request on time but names the wrong error (an abort, not a time out); the page does not read the name, so the version is 103. The format `deflate-raw` is what a zip's deflated parts are in, and the other formats of the decompression stream came to Chrome and Edge in 80, so `DecompressionStream` alone is no proof. The code asks `indexedDB` and the file picker together for `remember`, as a link to a file is given by the picker and kept in IndexedDB.

`crypto` is also a matter of where the page comes from: since Chrome 60, Firefox 75 and Safari 15 `crypto.subtle` exists only in a secure context, which a page served over HTTPS or from the computer itself is, and one served by plain HTTP from another computer is not (MDN's `SubtleCrypto` and `Crypto`, the same release of the data).

## What the page does without an extra

| Extra | What changes |
|---|---|
| `files` | the file is saved by downloading a copy, as in a phone's browser; the row of **Data & privacy** says no |
| `xtb` | the import panel (`Import.jsx`) has a note in place of the field for a file, and says where the import works: a newer browser, or `tools/import-xtb.cjs` |
| `rates` | the **ECB rates** button is off, with a sentence which says why; the rates are typed; the form of a purchase has no button of the price of a day or of the rate, a sentence says so, and both are typed |
| `prices` | the price window says at once that downloading needs a newer browser, and its **Download** button is off, and the search for a paper is replaced by a sentence; **ECB rates** and the buttons of the form of a purchase are a matter of `rates` alone |
| `remember` | **Data & privacy** says that the browser cannot remember a file |
| `crypto` | an encrypted file is refused with a sentence, and the wallet which was open stays open; the panel *File password* of **Data & privacy** says that this browser cannot encrypt a file and has no button, and the row *Encrypting the file* of its table says no |

No extra is asked for by the wallet logic: it runs in Node, which has them all. A view asks `Browser.can` for what it draws, and no path calls what the check found missing: each view which asks the network (the search, the close of a day, a rate, the ECB rates, a download) asks it for what the question needs, the time limit of a request (`rates`), and for a download the means to stop it (`prices`), and `browser.test` fails for a view which does not.

## What the check does not look at

- The rest of the CSS, which is a matter of looks. What the page cannot look right without is in the table above. What remains is older than the lowest versions of the core in Chrome, Edge and Firefox, and in Safari three things are newer, which are listed first; nothing stops working without any of them: `backdrop-filter` blurs what lies behind a window (Chrome and Edge 76, Firefox 103, Safari 18); `scrollbar-gutter` keeps the place of a scrollbar, so that the page does not shift when one comes (Chrome and Edge 94, Firefox 97, Safari 18.2); `accent-color` gives a checkbox and a slider the colour of the theme (Chrome and Edge 93, Firefox 92, Safari 26.2); `dvh` caps a window, a menu and a picture to the height of the screen, and the page's own height has a fallback (Chrome and Edge 108, Firefox 101, Safari 15.4); `:is()` is one rule for several selectors (Chrome and Edge 88, Firefox 78, Safari 14); `inset` is the four sides of a positioned box in one line (Chrome and Edge 87, Firefox 66, Safari 14.1); `:focus-visible` is the ring on what the keyboard focuses (Chrome and Edge 86, Firefox 85, Safari 15.4); `translate` moves a box by a property of its own (Chrome and Edge 104, Firefox 72, Safari 14.1). `.tests/needs.cjs` holds the styles to this paragraph, and watches for newer CSS (nesting, `@scope`, `@property`, `text-wrap` and others) which none of them uses: using one would have to be a decision.
- The libraries the page takes from the network in development mode, Babel and `jsx.js`. A page built with `-i -f` has no Babel in it, and carries what it needs inside.
- Helpers of the kit which the app does not call, such as the ones which copy to the clipboard.

The kit's copy in `scripts/ui/` is read like the app's own code, as it is what runs.

## Adding a thing

A thing which the code starts to need goes in five places, and `browser.test` fails until it does:

1. the list in `app.html`: its key, its name for the message, its three versions and its piece of syntax or its question;
2. its pattern in `.tests/needs.cjs`, with the reason and a line which uses it (a thing of the styles with `css`, and a cosmetic thing of the styles in the paragraph above with its versions instead of a place in the list);
3. the way the made-up browser lacks it, in `.tests/browser.test.cjs`;
4. its row in the table above;
5. for an extra, `Browser.can` where a view draws without it, and a row in the table of **Data & privacy** (`_CAPS` in `Privacy.jsx`), with its texts in the three languages.

A newer thing which the code does not use yet is a pattern of the watched list of `.tests/needs.cjs`: using it fails the suite and says to teach the check first.
