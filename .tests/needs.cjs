// .tests/needs.cjs
//
// What the page's own code and styles need of a browser, as patterns over their text: one entry for each thing the check of the
// browser in app.html lists (`NEEDS`, by the key of the list, with the reason it is there, a line which uses it and the sources it
// is looked for in: the scripts, or the styles with `css`), the newer things which the styles use and which are no matter of
// life or death (`COSMETIC`, with the lowest versions, which docs/browsers.md has to give), and the newer things which nothing
// uses and the check does not list (`WATCHED`). browser.test holds the sources to all three: what comes into the code or the
// styles has to come into the check, what leaves them leaves it, and a cosmetic thing is given in the docs with its versions. A pattern
// has to find what it names where it is written; a stray hit in a string or a regular expression can only keep an entry which the
// code no longer needs, and the next reader of this list sees it. Not a suite: `tonka test` runs the `*.test.cjs` files only.

/** What the page needs and the check lists: `key`, the `pattern` of its use, `why` it is there, a `sample` line the pattern must find, `css` for a thing of the styles. */
const NEEDS = [
  { key: "chain", pattern: /\?\.(?![0-9])/, why: "optional chaining is written all through the code", sample: "const a = b?.c;" },
  { key: "nullish", pattern: /\?\?(?!=)/, why: "`??` is how a default is written for a value which may be 0 or empty text", sample: "const a = b ?? 1;" },
  { key: "logicalAssign", pattern: /(\?\?|\|\||&&)=/, why: "`??=` and `||=` fill in a record's entry", sample: "a.b ??= [];" },
  { key: "spread", pattern: /[{,]\s*\.\.\.[A-Za-z_$]/, why: "an object is copied or taken apart with `...` all through the code", sample: "const a = { ...b, c: 1 };" },
  { key: "catchBare", pattern: /\bcatch\s*\{/, why: "a `catch` which does not need the error is written without a variable", sample: "try { f(); } catch { g(); }" },
  { key: "lookbehind", pattern: /\(\?<[=!]/, why: "a series' name is found not inside a run of letters (series.js), and the kit's text marks look behind", sample: "const r = /(?<!a)b/;" },
  { key: "namedGroups", pattern: /\(\?<[A-Za-z_$]/, why: "the kit's text marks (ui.js) are one regular expression with named groups", sample: "const r = new RegExp(\"(?<code>a)\");" },
  { key: "dFlag", pattern: /\/(?:[^\/\n\\]|\\.)+\/[gimsuvy]*d[gimsuvy]*(?![\w$])/, why: "the kit's Markdown reads the places of a link in a line with the `d` flag", sample: "const r = /a(b)/dg;" },
  { key: "finally", pattern: /\.finally\(/, why: "a run which is stopped takes its listener off however the work ends (online.js)", sample: "work.finally(() => done());" },
  { key: "hasOwn", pattern: /\bObject\.hasOwn\b/, why: "a name which every object has is asked about without the prototype", sample: "Object.hasOwn(a, \"b\");" },
  { key: "at", pattern: /\.at\(/, why: "the last of a list is `.at(-1)`", sample: "const last = list.at(-1);" },
  { key: "replaceChildren", pattern: /\.replaceChildren\(/, why: "a view is drawn again by replacing what an element holds", sample: "box.replaceChildren(a, b);" },
  { key: "lists", pattern: /\.(flat|flatMap|matchAll|trimStart|trimEnd)\(|\bObject\.fromEntries\b/, why: "lists, pairs and lines are put together and taken apart with these", sample: "Object.fromEntries(rows);" },
  { key: "resize", pattern: /\bResizeObserver\b/, why: "a chart and the kit's columns follow the size of their box", sample: "new ResizeObserver(draw);" },
  { key: "blob", pattern: /\.(text|arrayBuffer)\(\)/, why: "a file chosen is read as text or as bytes", sample: "const text = await file.text();" },
  { key: "lightDark", css: true, pattern: /light-dark\(/, why: "every colour of the theme is one value for the light theme and one for the dark (brand.css, app.css)", sample: ".a { color: light-dark(red, blue); }" },
  { key: "colorMix", css: true, pattern: /color-mix\(/, why: "the kit's buttons, badges, panels and windows are tints mixed from the theme's colours", sample: ".a { color: color-mix(in srgb, red 50%, blue); }" },
  { key: "hasSelector", css: true, pattern: /:has\(/, why: "a panel, an alert, a control and the layout are drawn by what they hold", sample: ".a:has(.b) { color: red; }" },
  { key: "container", css: true, pattern: /@container\b|container-type\s*:/, why: "the footer is laid out by the width of its own box", sample: ".a { container-type: inline-size; }" },
  { key: "layers", css: true, pattern: /@layer\b/, why: "the kit's rules lie in layers, and without them none of them applies", sample: "@layer base { .a { color: red; } }" },
  { key: "files", pattern: /\bshowOpenFilePicker\b/, why: "a file is opened once and saved back into in place (local-file.js)", sample: "await window.showOpenFilePicker();" },
  { key: "xtb", pattern: /\bDecompressionStream\b/, why: "an XTB export is a zip, and a deflated part of it is unpacked with this (xlsx.js)", sample: "new DecompressionStream(\"deflate-raw\");" },
  { key: "rates", pattern: /\bAbortSignal\.timeout\b/, why: "every request to a service is given up after a while (online.js)", sample: "AbortSignal.timeout(30000);" },
  { key: "prices", pattern: /\bAbortSignal\.any\b/, why: "a download of prices ends on its time limit or when it is stopped (online.js)", sample: "AbortSignal.any([a, b]);" },
  { key: "remember", pattern: /\bindexedDB\b/, why: "the link to the file is kept in IndexedDB when it is asked for (remember.js)", sample: "indexedDB.open(\"x\", 1);" },
  { key: "crypto", pattern: /\.subtle\b/, why: "a file is sealed with a password, and opened, with the WebCrypto (crypt.js)", sample: "crypto.subtle.deriveKey(a, b, c, false, []);" },
];

/**
 * The newer CSS which the styles use and the check does not list, because the page works without it: `name`, the `pattern`,
 * `why` it is there, a `sample`, and the lowest versions `v` (Chrome and Edge, Firefox, Safari: the data of MDN) which
 * docs/browsers.md gives. Every one is older than the lowest versions the core asks for, but in Safari: the three which are not
 * are the reason this list is kept.
 */
const COSMETIC = [
  { name: "dvh", pattern: /\d(dvh|svh|lvh)\b/, v: [108, 101, 15.4], why: "a window, a menu and a picture are capped to the height of the screen (the page's own height has a fallback)", sample: ".a { max-height: 80dvh; }" },
  { name: "scrollbar-gutter", pattern: /scrollbar-gutter/, v: [94, 97, 18.2], why: "the place of a scrollbar is kept so that the page does not shift when one comes", sample: ".a { scrollbar-gutter: stable; }" },
  { name: "backdrop-filter", pattern: /backdrop-filter/, v: [76, 103, 18], why: "what lies behind a window is blurred a little", sample: ".a { backdrop-filter: blur(2px); }" },
  { name: "accent-color", pattern: /accent-color/, v: [93, 92, 26.2], why: "a checkbox and a slider have the colour of the theme", sample: ".a { accent-color: red; }" },
  { name: ":is()", pattern: /:is\(/, v: [88, 78, 14], why: "one rule for several selectors", sample: ":is(.a, .b) { color: red; }" },
  { name: "inset", pattern: /(^|[\s;{])inset\s*:/, v: [87, 66, 14.1], why: "the four sides of a positioned box in one line", sample: ".a { inset: 0; }" },
  { name: ":focus-visible", pattern: /:focus-visible/, v: [86, 85, 15.4], why: "a ring on what the keyboard focuses", sample: ".a:focus-visible { outline: 0; }" },
  { name: "translate", pattern: /(^|[\s;{])translate\s*:/, v: [104, 72, 14.1], why: "a box is moved by the property of its own, not by a transform", sample: ".a { translate: 0 1px; }" },
];

/** What nothing uses, and the check does not list: `name`, the `pattern`, a `sample`, `css` for the styles. A use of one is for the check to learn. */
const WATCHED = [
  { name: "String.replaceAll", pattern: /\.replaceAll\(/, sample: "text.replaceAll(\"a\", \"b\");" },
  { name: "structuredClone", pattern: /\bstructuredClone\b/, sample: "structuredClone(a);" },
  { name: "findLast", pattern: /\.findLast(Index)?\(/, sample: "list.findLast(x => x);" },
  { name: "toSorted, toReversed, toSpliced", pattern: /\.(toSorted|toReversed|toSpliced)\(/, sample: "list.toSorted();" },
  { name: "Object.groupBy, Map.groupBy", pattern: /\b(Object|Map)\.groupBy\b/, sample: "Object.groupBy(a, f);" },
  { name: "Promise.any, allSettled, withResolvers", pattern: /\bPromise\.(any|allSettled|withResolvers)\b/, sample: "Promise.allSettled(a);" },
  { name: "Array.fromAsync", pattern: /\bArray\.fromAsync\b/, sample: "Array.fromAsync(a);" },
  { name: "a static block or a private name in a class", pattern: /\bstatic\s*\{|^\s+#[A-Za-z_]\w*\s*(=|\(|;)/m, sample: "class A {\n  #b = 1;\n}" },
  { name: "BigInt", pattern: /\bBigInt\b|\b\d+n\b/, sample: "const a = 10n;" },
  { name: "Intl", pattern: /\bIntl\.\w+/, sample: "new Intl.NumberFormat();" },
  { name: "WeakRef, FinalizationRegistry, AggregateError", pattern: /\b(WeakRef|FinalizationRegistry|AggregateError)\b/, sample: "new WeakRef(a);" },
  { name: "crypto.randomUUID", pattern: /\brandomUUID\b/, sample: "crypto.randomUUID();" },
  { name: "CSS nesting", css: true, pattern: /(^|[\s{;])&\s*[.:\[#>+~\s{]/m, sample: ".a { &:hover { color: red; } }" },
  { name: "@scope", css: true, pattern: /@scope\b/, sample: "@scope (.a) { .b { color: red; } }" },
  { name: "@starting-style", css: true, pattern: /@starting-style\b/, sample: "@starting-style { .a { opacity: 0; } }" },
  { name: "@property", css: true, pattern: /@property\b/, sample: "@property --a { syntax: \"<color>\"; }" },
  { name: "text-wrap", css: true, pattern: /(^|[\s;{])text-wrap(-style|-mode)?\s*:/, sample: ".a { text-wrap: balance; }" },
  { name: "field-sizing", css: true, pattern: /field-sizing/, sample: ".a { field-sizing: content; }" },
  { name: "anchor positioning", css: true, pattern: /anchor-name|position-anchor|\banchor\(/, sample: ".a { anchor-name: --a; }" },
  { name: "relative colours", css: true, pattern: /\b(rgb|hsl|oklch|hwb)\(\s*from\b/, sample: ".a { color: rgb(from red r g b); }" },
  { name: "interpolate-size", css: true, pattern: /interpolate-size/, sample: ".a { interpolate-size: allow-keywords; }" },
  { name: "view transitions", css: true, pattern: /view-transition/, sample: ".a { view-transition-name: a; }" },
  { name: ":popover-open", css: true, pattern: /:popover-open/, sample: ".a:popover-open { color: red; }" },
  { name: "a range in a media query", css: true, pattern: /@media[^{]*\(\s*[a-z-]+\s*[<>]=?\s*[\d.]/, sample: "@media (width >= 600px) { .a { color: red; } }" },
];

/** The text of a script without its comments: a block comment, and a line comment which starts a line or follows a space. */
const uncommented = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(line => line.replace(/(^|\s)\/\/.*$/, "$1")).join("\n");
/** The text of a style sheet without its comments. */
const uncommentedCss = (source) => source.replace(/\/\*[\s\S]*?\*\//g, "");

/**
 * The entries of `list` (`{ pattern, css?, … }`) which find something in the sources `{ js: { file: text }, css: { file: text } }`
 * (an entry with `css` is looked for in the styles, any other in the scripts), each with the files which hold it.
 */
const found = (sources, list) => list.map(entry => {
  const own = sources[entry.css ? "css" : "js"] || {}, read = entry.css ? uncommentedCss : uncommented;
  return { entry, files: Object.entries(own).filter(([, text]) => entry.pattern.test(read(text))).map(([file]) => file) };
}).filter(hit => hit.files.length);

module.exports = { NEEDS, COSMETIC, WATCHED, uncommented, uncommentedCss, found };
