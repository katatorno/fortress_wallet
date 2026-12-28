// scripts/core/config.js
//
// Values filled in from app.ini by `tonka serve` / `tonka build` (double-brace placeholders): the version, and `price_proxy`, the
// address of the go-between for the prices (proxy/prices.mjs), which app.html names in its policy too. What is no address
// `Online` takes for none: the price download is off.

const Config = (() => {
  return { version: "{{version}}", priceProxy: "{{price_proxy}}" };
})();
