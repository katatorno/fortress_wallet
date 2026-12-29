// .tests/docs.test.cjs
//
// The README and the files of docs/: the README is short enough to be read in a minute (at most 200 lines, none over 300
// characters); every relative link of the README and of docs/ leads to a file which is there, and every anchor to a heading
// of that file, written as GitHub writes it; every file of docs/ opens with a title and one sentence, and the README links
// to each; the table of suites in docs/tests.md has a row of at most 200 characters for every suite of .tests; and every
// suite opens with its path, an empty comment line, what it holds and how to run it; and the button of the price of a day
// is called in the docs and the views what the page calls it. Each rule is a function of sources, shown to find a breach
// made up for it.
// Run: tonka test fortress_wallet   (or: node .tests/docs.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const { APP, loadScripts } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");

const MAX_LINES = 200, MAX_WIDTH = 300, MAX_ROW = 200;
const has = (list, ...parts) => parts.every(part => list.some(line => line.includes(part)));
const web = (target) => /^[a-z][a-z0-9+.-]*:|^\/\//i.test(target);

// ---------------------------------------------------------------- the rules, each a function of sources

/** What stays of a Markdown text when its comments and its blocks of code are taken out. */
const prose = (text) => text.replace(/<!--[\s\S]*?-->/g, "").replace(/^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*$/gm, "");

/** How a README is too long: more lines than allowed, a line wider than allowed. */
function tooLong(text) {
  const lines = text.replace(/\n$/, "").split("\n");
  return [...(lines.length > MAX_LINES ? [`${lines.length} lines, more than ${MAX_LINES}`] : []),
    ...lines.flatMap((line, i) => line.length > MAX_WIDTH ? [`line ${i + 1} is ${line.length} characters, more than ${MAX_WIDTH}`] : [])];
}

/**
 * The anchors of the headings of a text as GitHub writes them: the heading without its marks of code, emphasis and links,
 * in lower case, what is no letter, number, hyphen or underscore taken out, a hyphen for each space, and `-1`, `-2` for
 * a heading which says the same again. A heading in a block of code is none.
 */
function anchors(text) {
  const seen = new Map();
  return [...prose(text).matchAll(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)].map(([, heading]) => {
    const base = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/`([^`]*)`/g, "$1").replace(/\*/g, "")
      .toLowerCase().replace(/[^\p{L}\p{N}\p{M}\p{Pc} -]/gu, "").replace(/ /g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}-${n}` : base;
  });
}

/** The targets of the links of a text, in what is read as text (not in a comment, a block of code or a span of code). */
const links = (text) => [...prose(text).replace(/`[^`\n]*`/g, "").matchAll(/\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map(m => m[1]);

/** The file a target of a link in `from` leads to, as a path from the project; `from` itself for an anchor alone. */
const resolve = (from, target) => {
  const where = target.split("#")[0];
  return where ? path.posix.normalize(path.posix.join(path.posix.dirname(from), decodeURIComponent(where))) : from;
};

/** The relative links of `sources` (`{ file: text }`) which lead to no file (`exists` says what is there) or to no heading of it. */
const broken = (sources, exists) => Object.entries(sources).flatMap(([file, text]) => links(text).flatMap(target => {
  if(web(target)) return [];
  const to = resolve(file, target), anchor = target.split("#")[1];
  if(!(to in sources) && !exists(to)) return [`${file}: ${target} leads to no file`];
  if(anchor && to in sources && !anchors(sources[to]).includes(anchor)) return [`${file}: ${target} leads to no heading of ${to}`];
  return [];
}));

/** The files of docs/ among `sources` which do not open with a title of the first level and one sentence of its own. */
const opening = (sources) => Object.entries(sources).flatMap(([file, text]) => {
  const lines = text.split("\n");
  const first = lines.findIndex(line => line.trim());
  if(!/^# \S/.test(lines[first] ?? "")) return [`${file}: does not open with a title of the first level`];
  const next = lines.findIndex((line, i) => i > first && line.trim());
  const sentence = lines[next] ?? "";
  const one = next > 0 && !/^([#|>*+-]|\d+\.|```|<)/.test(sentence) && /[.!?]$/.test(sentence) && !/[.!?] \S/.test(sentence) && !(lines[next + 1] ?? "").trim();
  return one ? [] : [`${file}: has no sentence of its own under its title`];
});

/** The files of `files` which the links of the README do not lead to. */
const unlinked = (readme, files) => {
  const to = new Set(links(readme).filter(target => !web(target)).map(target => resolve("README.md", target)));
  return files.filter(f => !to.has(f)).map(f => `README.md: has no link to ${f}`);
};

/** The faults of a table of suites: a row over the width, a suite of `suites` with no row, a row of no suite. */
function tableProblems(text, suites) {
  const rows = [...text.matchAll(/^\| `([a-z]+)` \| .*\|$/gm)].map(m => ({ suite: m[1], width: m[0].length }));
  return [...rows.filter(r => r.width > MAX_ROW).map(r => `${r.suite}: its row is ${r.width} characters, more than ${MAX_ROW}`),
    ...suites.filter(s => !rows.some(r => r.suite === s)).map(s => `${s}: has no row`),
    ...rows.filter(r => !suites.includes(r.suite)).map(r => `${r.suite}: has a row and is no suite`)];
}

/** The suites among `sources` which do not open with their path, an empty comment line, what they hold and how to run them. */
const suiteOpening = (sources) => Object.entries(sources).flatMap(([file, text]) => {
  const lines = text.split("\n");
  const header = lines.slice(0, lines.findIndex(line => !line.startsWith("//")));
  const good = header[0] === `// ${file}` && header[1] === "//" && /^\/\/ \S/.test(header[2] ?? "")
    && header.some(line => line.startsWith("// Run: tonka test fortress_wallet"));
  return good ? [] : [`${file}: does not open with its path, an empty comment line, what it holds and how to run it`];
});

/** The places which call the button of the price of a day by another name than `name` (the one the page writes), as "Take the price of that day". */
const misnamed = (sources, name) => Object.entries(sources).flatMap(([file, text]) => [...text.matchAll(/\b(?:Take|Get|Use|Fetch|Download) the price of (?:that|a|the) day\b/g)]
  .filter(m => m[0] !== name).map(m => `${file}: "${m[0]}" is not "${name}"`));

// ---------------------------------------------------------------- the project's own files

const read = (file) => fs.readFileSync(path.join(APP, file), "utf8");
const exists = (file) => fs.existsSync(path.join(APP, file));
const docsFiles = fs.readdirSync(path.join(APP, "docs")).filter(f => f.endsWith(".md")).sort().map(f => `docs/${f}`);
const sources = Object.fromEntries(["README.md", ...docsFiles].map(f => [f, read(f)]));
const suites = fs.readdirSync(path.join(APP, ".tests")).filter(f => f.endsWith(".test.cjs")).sort();
const suiteTexts = Object.fromEntries(suites.map(f => [`.tests/${f}`, read(`.tests/${f}`)]));

const I18N = loadScripts(["i18n.js"]).run("I18N");
const buttonName = I18N.parseToml(read("locales/translations.toml")).btn_price_of_day.en;
const viewTexts = Object.fromEntries(fs.readdirSync(path.join(APP, "scripts")).filter(f => f.endsWith(".jsx")).sort().map(f => [`scripts/${f}`, read(`scripts/${f}`)]));

// ---- the README is short
ok("the README is at most 200 lines, none of them over 300 characters", !tooLong(sources["README.md"]).length, tooLong(sources["README.md"]).slice(0, 5).join(" | "));
ok("the search for a README which is too long finds 201 lines and a line of 301 characters, and lets 200 lines of 300 characters be",
  has(tooLong("a\n".repeat(201)), "201 lines, more than 200") && has(tooLong(`${"x".repeat(301)}\n`), "line 1 is 301 characters")
  && !tooLong(`${"x".repeat(300)}\n`.repeat(200)).length);

// ---- the links lead where they say
ok("every relative link of the README and of docs/ leads to a file which is there, and every anchor to a heading of that file",
  docsFiles.length > 5 && !broken(sources, exists).length, broken(sources, exists).slice(0, 5).join(" | "));
const pages = {
  "README.md": "# T\n\n## Top!\n\n[a](docs/a.md#one-two) [b](docs/a.md) [c](#top) `[d](gone.md)` [e](https://example.com/x#y) [f](mailto:a@b.c)\n\n"
    + "<!-- [g](gone.md) -->\n\n```\n[h](gone.md)\n```\n",
  "docs/a.md": "# One two\n\nThe first.\n\n## Top?\n\n[back](../README.md#t) [up](../README.md) [here](#top) [folder](../docs/)\n",
};
const found = broken({ ...pages, "docs/b.md": "# B\n\nThe other.\n\n[no file](gone.md) [no heading](a.md#nope) [none here](#nope) [no folder](../gone/)\n" },
  (f) => f === "docs/");
ok("the search for a broken link finds a file which is not there, an anchor which is not in its file and one which is not in the same file, and takes web addresses, code, comments and good links for none",
  has(found, "docs/b.md: gone.md leads to no file", "docs/b.md: a.md#nope leads to no heading of docs/a.md", "docs/b.md: #nope leads to no heading of docs/b.md",
    "docs/b.md: ../gone/ leads to no file") && found.length === 4 && !broken(pages, (f) => f === "docs/").length);
ok("the anchor of a heading is written as GitHub writes it: in lower case, a hyphen for a space, no punctuation, a number for a heading said again, and none for a line in a block of code",
  anchors("# 🏰 Fortress Wallet\n## What is asked, and what is taken\n### Why?\n## `Start.fresh` & more\n## Why?\n```\n# not a heading\n```\n").join()
  === "-fortress-wallet,what-is-asked-and-what-is-taken,why,startfresh--more,why-1");

// ---- each file of docs/ opens with a title and a sentence, and the README links to it
ok("every file of docs/ opens with a title of the first level and one sentence", !opening(Object.fromEntries(docsFiles.map(f => [f, sources[f]]))).length,
  opening(Object.fromEntries(docsFiles.map(f => [f, sources[f]]))).slice(0, 5).join(" | "));
const closed = opening({ "good.md": "# T\n\nOne sentence here.\n\n## S\n", "notitle.md": "One sentence.\n\n# T\n", "second.md": "## T\n\nOne sentence.\n",
  "heading.md": "# T\n\n## S\n\nOne sentence.\n", "open.md": "# T\n\nNo full stop\n", "two.md": "# T\n\nOne. Two.\n", "notalone.md": "# T\n\nOne sentence.\nmore text\n",
  "table.md": "# T\n\n| a | b |\n" });
ok("the search for a file which opens otherwise finds one with no title, a title of the second level, a heading or a table for a sentence, a sentence which does not end, two sentences and a sentence not alone",
  has(closed, "notitle.md", "second.md", "heading.md", "open.md", "two.md", "notalone.md", "table.md") && closed.length === 7);
ok("the README links to every file of docs/", !unlinked(sources["README.md"], docsFiles).length, unlinked(sources["README.md"], docsFiles).join(" | "));
ok("the search for a file of docs/ the README does not link to finds it, and takes a link with an anchor and one in a table for a link",
  unlinked("[a](docs/a.md#x)\n\n| [b](docs/b.md) | text |\n\n<!-- [c](docs/c.md) -->\n", ["docs/a.md", "docs/b.md", "docs/c.md"]).join() === "README.md: has no link to docs/c.md");

// ---- the table of suites
ok("the table of suites in docs/tests.md has a row of at most 200 characters for every suite of .tests, and none for a name which is no suite",
  !tableProblems(read("docs/tests.md"), suites.map(f => f.slice(0, -9))).length, tableProblems(read("docs/tests.md"), suites.map(f => f.slice(0, -9))).slice(0, 5).join(" | "));
const rows = tableProblems(`| Suite | What it holds |\n|---|---|\n| \`a\` | text |\n| \`b\` | ${"x".repeat(200)} |\n| \`ghost\` | text |\n| \`Cap\` | text |\n`, ["a", "b", "c"]);
ok("the search for the faults of the table finds a row which is too long, a suite with no row and a row of no suite, and takes the header and a name in capitals for none",
  has(rows, "b: its row is 210 characters, more than 200", "c: has no row", "ghost: has a row and is no suite") && rows.length === 3
  && !tableProblems("| `a` | text |\n", ["a"]).length);

// ---- each suite says what it holds
ok("every suite opens with its path, an empty comment line, what it holds and how to run it", suites.length > 30 && !suiteOpening(suiteTexts).length, suiteOpening(suiteTexts).slice(0, 5).join(" | "));
const run = "// Run: tonka test fortress_wallet   (or: node .tests/a.test.cjs)";
const opened = suiteOpening({ ".tests/a.test.cjs": `// .tests/a.test.cjs\n//\n// What it holds.\n${run}\n\ncode`, ".tests/b.test.cjs": `// .tests/c.test.cjs\n//\n// held\n${run}\n`,
  ".tests/c.test.cjs": `// .tests/c.test.cjs\n// held\n${run}\n`, ".tests/d.test.cjs": `// .tests/d.test.cjs\n//\n//\n${run}\n`, ".tests/e.test.cjs": "// .tests/e.test.cjs\n//\n// held\n\ncode" });
ok("the search for a suite which opens otherwise finds one with another path, one with no empty line, one with nothing said and one with no way to run it",
  has(opened, ".tests/b.test.cjs", ".tests/c.test.cjs", ".tests/d.test.cjs", ".tests/e.test.cjs") && opened.length === 4);

// ---- the button of the price of a day is called what the page calls it
ok("the docs and the views call the button of the price of a day by the name the page gives it", buttonName === "Get the price of that day" && !misnamed({ ...sources, ...viewTexts }, buttonName).length, misnamed({ ...sources, ...viewTexts }, buttonName).slice(0, 5).join(" | "));
const named = misnamed({ "a.md": "Click **Take the price of that day**, or Get the price of that day.", "b.jsx": "// Use the price of a day: fetch", "c.md": "Get the price of that day only." }, "Get the price of that day");
ok("the search for another name of the button finds one in a text and one in a comment, and lets the name of the page be", has(named, "a.md: \"Take the price of that day\"", "b.jsx: \"Use the price of a day\"") && named.length === 2);

done();
