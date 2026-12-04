// .checks/breakages/places.cjs
//
// The shape of a list of deliberate breakages and the reading of its places, shared by the tool which runs a list and
// by the rule of `.tests/checks.test.cjs` which holds every place of every list in its file exactly once.
//
// An entry is `[name, file, from, to, options]`: in `file` (a path from the project) the text `from` (or a regular
// expression; null appends `to`) is replaced by `to`. `options`:
//   - `also`: further places made with it, `[[file, from, to], …]` (a breakage of two files)
//   - `walk`: (views) the walk of `.checks/walks` which is to notice it, run in English unless `lang` names another language
//   - `suite`: the suite of `.tests` which is to notice it (a breakage of a view the walk cannot see, or a suite tried first)
//   - `equivalent`: the reason why the breakage changes nothing, so that no check can notice it

"use strict";

/** An entry as an object: `{ name, places: [{ file, from, to }], walk, lang, suite, equivalent }`. */
function normalize([name, file, from, to, options = {}]) {
  return { name, places: [{ file, from, to }, ...(options.also || []).map(([f, a, b]) => ({ file: f, from: a, to: b }))],
    walk: options.walk ?? null, lang: options.lang ?? "en", suite: options.suite ?? null, equivalent: options.equivalent ?? null };
}

/** How many times a place's `from` stands in `source`: -1 for an append (`from` null), which stands nowhere. */
function count(source, from) {
  if(from === null) return -1;
  if(from instanceof RegExp) return (source.match(new RegExp(from.source, from.flags.includes("g") ? from.flags : from.flags + "g")) || []).length;
  return source.split(from).length - 1;
}

/** `source` with the place made: null where it is not there exactly once (an append is always made). */
function apply(source, { from, to }) {
  if(from === null) return source + to;
  if(count(source, from) !== 1) return null;
  return source.replace(from, () => to);
}

/**
 * The places of a list which are not in their files exactly once, as lines of words; none when the list follows the code.
 * @param {Array<Array>} list  entries of the shape above
 * @param {(file: string) => ?string} read  the text of a file of the project, null where there is none
 * @returns {string[]}
 */
function misplaced(list, read) {
  const lost = [];
  for(const entry of list.map(normalize)) {
    for(const { file, from } of entry.places) {
      const source = read(file);
      if(from === null) continue; // an append stands nowhere: it makes the file when there is none
      if(source === null) { lost.push(`${entry.name}: no file ${file}`); continue; }
      const n = count(source, from);
      if(n !== 1) lost.push(`${entry.name}: ${n} places in ${file}`);
    }
  }
  return lost;
}

module.exports = { normalize, count, apply, misplaced };
