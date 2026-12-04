// .tests/checks.test.cjs
//
// The quick rules of the slow checks (tools/checks.cjs and .checks/), which need no browser: every place of every list of
// deliberate breakages is in its file exactly once, so that the lists follow the code, and every entry has the shape of
// its list (a name, a walk or a suite which exists to notice a fault of a view, a reason for a fault which changes
// nothing); no file of the layer names a file of data/ but the example; each file of the layer opens as the project's
// files do. Each rule is a function of sources, shown to find a breach made up for it.
//
// In detail, what it holds: The quick rules of the slow checks (`tools/checks.cjs`, `.checks/`): every place of every
// list of deliberate breakages is in its file exactly once, each entry has the shape of its list, no file of the layer
// names a file of `data/` but the example, each opens as the project's files do.
// Run: tonka test fortress_wallet   (or: node .tests/checks.test.cjs)

const fs = require("node:fs");
const path = require("node:path");
const { APP } = require("../tools/wallet.cjs");
const { ok, done } = require("./check.cjs");
const places = require(path.join(APP, ".checks", "breakages", "places.cjs"));

const read = (file) => { const f = path.join(APP, file); return fs.existsSync(f) ? fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n") : null; };
const has = (list, ...parts) => parts.every(p => list.some(line => line.includes(p)));

/** The files under `dir` of the project, as paths with slashes, the libraries' cache left out. */
const filesUnder = (dir) => fs.readdirSync(path.join(APP, dir), { withFileTypes: true }).flatMap(e => {
  const p = `${dir}/${e.name}`;
  return p === ".checks/.cache" ? [] : e.isDirectory() ? filesUnder(p) : [p];
});

/**
 * The faults of the shape of a list: a name twice, a fault of a view which names no walk and no suite to notice it, a walk or a
 * suite which does not exist, a fault of the logic which names a walk, a fault said to change nothing with no reason given,
 * a place which replaces a text by itself.
 */
function shaped(list, kind, { walks, suites }) {
  const problems = [], names = new Set();
  for(const raw of list) {
    const e = places.normalize(raw);
    if(names.has(e.name)) problems.push(`${e.name}: is listed twice`);
    names.add(e.name);
    if(kind === "views" && !e.walk && !e.suite) problems.push(`${e.name}: names no walk and no suite to notice it`);
    if(kind === "logic" && e.walk) problems.push(`${e.name}: a fault of the logic names a walk`);
    if(e.walk && !walks.includes(e.walk)) problems.push(`${e.name}: there is no walk ${e.walk}`);
    if(e.suite && !suites.includes(e.suite)) problems.push(`${e.name}: there is no suite ${e.suite}`);
    if(!["en", "pl", "pt"].includes(e.lang)) problems.push(`${e.name}: there is no language ${e.lang}`);
    if(raw[4] && "equivalent" in raw[4] && !(typeof raw[4].equivalent === "string" && raw[4].equivalent.trim().split(/\s+/).length >= 3)) {
      problems.push(`${e.name}: is said to change nothing, and gives no reason`);
    }
    if(e.places.some(p => typeof p.from === "string" && p.from === p.to)) problems.push(`${e.name}: replaces a text by itself`);
  }
  return problems;
}

/** The files among `sources` which name a file of data/ other than the example: after a slash, or as the next part of a path joined. */
function privateNames(sources) {
  const found = [];
  for(const [file, text] of Object.entries(sources)) {
    for(const m of text.matchAll(/\bdata[\/\\]+([^\s"'`)\]},;]+)/g)) if(m[1] !== "wallet.example.json") found.push(`${file}: names data/${m[1]}`);
    for(const m of text.matchAll(/["']data["']\s*,\s*["']([^"']+)["']/g)) if(m[1] !== "wallet.example.json") found.push(`${file}: names data/${m[1]}`);
  }
  return found;
}

/** The files among `sources` which do not open with their path, an empty comment line and what they hold. */
function opening(sources) {
  return Object.entries(sources).filter(([file, text]) => {
    const [first, second, third] = text.split("\n");
    return first !== `// ${file}` || second !== "//" || !/^\/\/ \S/.test(third ?? "");
  }).map(([file]) => `${file}: does not open with its path, an empty comment line and what it holds`);
}

const lists = { logic: require(path.join(APP, ".checks", "breakages", "logic.cjs")), views: require(path.join(APP, ".checks", "breakages", "views.cjs")) };
const walks = fs.readdirSync(path.join(APP, ".checks", "walks")).filter(f => f.endsWith(".cjs")).map(f => f.slice(0, -4));
const suites = fs.readdirSync(path.join(APP, ".tests")).filter(f => f.endsWith(".test.cjs")).map(f => f.slice(0, -9));

// ---------------------------------------------------------------- the lists of breakages follow the code
for(const kind of ["logic", "views"]) {
  ok(`every place of every breakage of the ${kind} is in its file exactly once, so the list follows the code`,
    lists[kind].length > 0 && !places.misplaced(lists[kind], read).length, places.misplaced(lists[kind], read).slice(0, 6).join(" | "));
  ok(`every entry of the list of the ${kind} has the shape of its list`, !shaped(lists[kind], kind, { walks, suites }).length,
    shaped(lists[kind], kind, { walks, suites }).slice(0, 6).join(" | "));
}
{
  const source = { "a.js": "one two two three" };
  const found = places.misplaced([["gone", "a.js", "four", "x"], ["twice", "a.js", "two", "x"], ["once", "a.js", "one", "x"], ["pattern", "a.js", /t(wo|hree)/, "x"],
    ["no file", "b.js", "one", "x"], ["append", "b.js", null, "x"], ["both", "a.js", "one", "x", { also: [["a.js", "five", "y"]] }]], (f) => source[f] ?? null);
  ok("the search for a place not in its file exactly once finds one missing, one twice (a regular expression too), a missing file and a second place of a breakage, and takes an append for none",
    has(found, "gone: 0 places in a.js", "twice: 2 places in a.js", "pattern: 3 places in a.js", "no file: no file b.js", "both: 0 places in a.js")
    && found.length === 5);
  const fine = { walks: ["w"], suites: ["s"] };
  const bad = shaped([["twice", "f", "a", "b", { walk: "w" }], ["twice", "f", "a", "b", { walk: "w" }], ["none", "f", "a", "b"], ["ghost", "f", "a", "b", { walk: "x" }],
    ["suite", "f", "a", "b", { suite: "t" }], ["silent", "f", "a", "b", { walk: "w", equivalent: "" }], ["same", "f", "a", "a", { walk: "w" }], ["tongue", "f", "a", "b", { walk: "w", lang: "de" }]], "views", fine);
  ok("the search for a fault of the shape finds a name twice, a fault of a view with nothing to notice it, a walk or a suite which is not there, a reason not given, a text replaced by itself and a language there is not",
    has(bad, "twice: is listed twice", "none: names no walk", "ghost: there is no walk x", "suite: there is no suite t", "silent: is said to change nothing", "same: replaces a text by itself", "tongue: there is no language de") && bad.length === 7
    && !shaped([["a", "f", "a", "b", { walk: "w" }], ["b", "f", "c", "d", { suite: "s", equivalent: "it changes no value which is read" }]], "views", fine).length
    && has(shaped([["a", "f", "a", "b", { walk: "w" }]], "logic", fine), "a fault of the logic names a walk"));
}

// ---------------------------------------------------------------- nothing of the owner's data, and the files open as the project's do
const layer = [...filesUnder(".checks"), "tools/checks.cjs"].filter(f => /\.(cjs|js)$/.test(f));
const sources = Object.fromEntries(layer.map(f => [f, read(f)]));
ok("no file of the slow checks names a file of data/ but the example", layer.length > 8 && !privateNames(sources).length, privateNames(sources).slice(0, 5).join(" | "));
ok("the search for a name of a file of data/ finds one after a slash and one joined as a path, and lets the example and a bare mention of the folder be",
  has(privateNames({ "a.cjs": "read('data/my.wallet.json'); path.join(root, \"data\", \"other.json\");" }), "a.cjs: names data/my.wallet.json", "a.cjs: names data/other.json")
  && !privateNames({ "a.cjs": "// of data/ nothing but the example\nread('data/wallet.example.json'); path.join(root, \"data\", \"wallet.example.json\");" }).length);
ok("each file of the slow checks opens with its path, an empty comment line and what it holds", !opening(sources).length, opening(sources).slice(0, 5).join(" | "));
ok("the search for a file which opens otherwise finds one with another path, one with no empty line and one with nothing said",
  opening({ "a.cjs": "// a.cjs\n//\n// what it holds\n", "b.cjs": "// c.cjs\n//\n// held\n", "c.cjs": "// c.cjs\n// held\n", "d.cjs": "// d.cjs\n//\n\ncode" }).join("|")
  === "b.cjs: does not open with its path, an empty comment line and what it holds|c.cjs: does not open with its path, an empty comment line and what it holds|d.cjs: does not open with its path, an empty comment line and what it holds");

done();
