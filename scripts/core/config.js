// scripts/core/config.js
//
// Values filled in from app.ini by `tonka serve` / `tonka build` (double-brace placeholders).

const Config = (() => {
  return { version: "{{version}}" };
})();
