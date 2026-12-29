// scripts/core/browser.js
//
// What this browser can do, as the check in app.html found out before anything else ran (docs/browsers.md): the page
// asks it here, a view which depends on a feature of the browser is drawn without it, and the wallet logic never asks.
// Where nothing was checked, in Node, in the tools and in the tests, the browser has everything.

const Browser = (() => {
  /**
   * Whether the browser has what `key` names, one of the extras the check in app.html lists: `files` (saving into the
   * file opened), `xtb` (unpacking an XTB export), `rates` (a request with a time limit), `prices` (a download which can be
   * stopped), `remember` (remembering the file) and `crypto` (a file sealed with a password). True where no check was made, and
   * for a key the check does not know.
   * @param {string} key
   * @returns {boolean}
   */
  function can(key) {
    const caps = typeof window === "undefined" ? undefined : window.FortressCaps;
    return !caps || caps[key] !== false;
  }

  return { can };
})();
