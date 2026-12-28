// .tests/online.test.cjs
//
// The exchange rates (scripts/core/online.js) with the service stood in for: what
// is sent (the currency codes only), what of the answer is taken, and which wallet
// takes it; and the address of the go-between for the prices, the only one the key
// may be sent to: which is one, and that app.ini, app.html and config.js agree on it.
// Run: tonka test fortress_wallet   (or: node .tests/online.test.cjs)

const { readFileSync } = require("node:fs");
const path = require("node:path");
const { loadCore } = require("../tools/wallet.cjs");

const { ok, done } = require("./check.cjs");


/** The rates code with a service answering `answer`; `asked` collects the addresses. */
function service(answer, status = 200) {
  const asked = [];
  const fetch = async (url, opts) => { asked.push({ url, opts }); return { ok: status === 200, status, json: async () => answer }; };
  const { run, Dates, WalletFile } = loadCore(["online.js"], { Config: { priceProxy: "" }, fetch });
  return { Online: run("Online"), Dates, WalletFile, asked };
}
const read = (name) => readFileSync(path.join(__dirname, "..", name), "utf8");
/** What the code makes of the address `Config` holds for the go-between. */
const proxyOf = (priceProxy) => loadCore(["online.js"], { Config: { priceProxy }, fetch: async () => { throw new Error("no request"); } }).run("Online").proxy();
const wallet = (WalletFile, fx) => WalletFile.normalize({ version: WalletFile.FORMAT, settings: { fx } });

(async () => {
  {
    const { Online, WalletFile, asked } = service({ date: "2026-11-27", rates: { USD: 1.1, PLN: 0 } });
    const d = wallet(WalletFile, { USD: 1, PLN: 4.3, "X&a=b": 2, "my savings": 3 });
    const before = JSON.stringify({ ...d, settings: { ...d.settings, fx: null } });
    const res = await Online.fetchFx(d);
    const url = new URL(asked[0].url);
    ok("one request to the rate service", asked.length === 1 && url.origin === "https://api.frankfurter.dev");
    ok("it carries the currency codes and nothing else", url.searchParams.get("symbols") === "USD,PLN"
      && [...url.searchParams.keys()].join() === "base,symbols", asked[0].url);
    ok("one option, which keeps the request and its answer out of the browser's cache, and none that would send more",
      JSON.stringify(asked[0].opts) === '{"cache":"no-store"}', JSON.stringify(asked[0].opts));
    ok("a name that is no code is not sent, and is named", res.skipped.join() === "X&a=b,my savings");
    ok("a sound rate is taken", d.settings.fx.USD === 1.1 && res.updated.join() === "EUR/USD");
    ok("a zero rate is not", d.settings.fx.PLN === 4.3);
    ok("nothing else of the wallet changes", JSON.stringify({ ...d, settings: { ...d.settings, fx: null } }) === before);
    ok("nothing is remembered as asked about, and no rate goes into the history", d.fx_asked === null
      && JSON.stringify(d.fx_history) === "{}", JSON.stringify([d.fx_asked, d.fx_history]));
    ok("the answer's date is used", res.date === "2026-11-27");
  }
  {
    const { Online, Dates, WalletFile } = service({ rates: { USD: "abc" }, date: "<b>" });
    const d = wallet(WalletFile, { USD: 1 });
    const res = await Online.fetchFx(d);
    ok("a rate that is no number is not taken, nor a date that is none", d.settings.fx.USD === 1 && res.date === Dates.today());
  }
  {
    const { Online, WalletFile } = service({}, 503);
    let message = "";
    try { await Online.fetchFx(wallet(WalletFile, { USD: 1 })); } catch(e) { message = e.message; }
    ok("a refusal is reported", message === "HTTP 503");
  }
  {
    const { Online, WalletFile, asked } = service({});
    await Online.fetchFx(wallet(WalletFile, {}));
    ok("a wallet in euros asks nothing", !asked.length);
  }
  for(const replaced of [true, false]) {
    const { Online, WalletFile } = service({ date: "2026-11-27", rates: { USD: 1.1 } });
    const d = wallet(WalletFile, { USD: 1 }), other = wallet(WalletFile, { USD: 2 });
    let open = d;
    const asked = Online.fetchFx(d, () => open);
    if(replaced) open = other; // while the answer is on its way
    const res = await asked;
    if(replaced) {
      ok("a wallet replaced while the rates were fetched gets none, nor does the one in its place",
        res.replaced === true && !res.updated.length && d.settings.fx.USD === 1 && other.settings.fx.USD === 2, JSON.stringify(res));
    }
    else ok("the wallet still open gets them", !res.replaced && d.settings.fx.USD === 1.1, JSON.stringify(res));
  }
  {
    const { Online, WalletFile } = service({ rates: { USD: "1.25", PLN: true, CHF: [2] } });
    const d = wallet(WalletFile, { USD: 1, PLN: 4, CHF: 1 });
    const res = await Online.fetchFx(d);
    ok("a rate is what the file takes for one: a number above 0, written as text too", d.settings.fx.USD === 1.25
      && d.settings.fx.PLN === 4 && d.settings.fx.CHF === 1 && res.updated.join() === "EUR/USD", JSON.stringify(d.settings.fx));
  }
  {
    const { Online, WalletFile } = service({ rates: { USD: 0.000001, PLN: 1000000, CHF: 9e-7, GBP: "1000000.5", SEK: 1e-300 } });
    const d = wallet(WalletFile, { USD: 1, PLN: 4, CHF: 1, GBP: 1, SEK: 1 });
    const res = await Online.fetchFx(d);
    ok("one from 0.000001 to 1000000, which alone is taken from the service", res.updated.join() === "EUR/USD,EUR/PLN"
      && d.settings.fx.USD === 0.000001 && d.settings.fx.PLN === 1000000 && d.settings.fx.CHF === 1 && d.settings.fx.GBP === 1
      && d.settings.fx.SEK === 1, JSON.stringify(d.settings.fx));
  }
  {
    // the key goes to this address: an address of https, or the computer's own over either; no other is one
    const FIT = ["https://fortress-prices.tomaszmeyer.com", "https://prices.example.org:8443", "https://localhost", "https://127.0.0.1:8787",
      "http://localhost", "http://localhost:8787", "http://127.0.0.1", "http://127.0.0.1:8787"];
    ok("an address of https, and the computer's own over http, is the go-between's, with its host",
      FIT.every(a => proxyOf(a).address === a && proxyOf(a).host === new URL(a).host), FIT.filter(a => proxyOf(a).address !== a).join(" "));
    const UNFIT = ["", "http://example.com", "http://fortress-prices.tomaszmeyer.com", "http://localhost.evil.com", "http://127.0.0.1.evil.com",
      "http://localhostx", "http://[::1]:8787", "https://", "https://host/", "https://host/path", "https://host?x=1", "https://host#x", "https://user@host",
      "https://user:pass@host", "https://ho st", "https://host:99999999", "https://host:", "ftp://host", "//host", "host", "{{price_proxy}}",
      " https://host", "https://host ", "https://host\n", "https://host\nhttps://other", "https://hôst.example", "HTTPS://host", "wss://host", "javascript:alert(1)"];
    ok("any other address is none: the host is empty too, so no price is asked", UNFIT.every(a => proxyOf(a).address === "" && !proxyOf(a).host),
      UNFIT.filter(a => proxyOf(a).address !== "" || proxyOf(a).host).join(" | "));
    ok("what is not text is none either", [undefined, null, 0, 8787, {}, [], ["https://host.example"], true].every(a => proxyOf(a).address === ""));
    const ini = read("app.ini").match(/^\s*price_proxy\s*=\s*(\S+)\s*$/m)?.[1];
    ok("the address of app.ini is one the code takes, and with its host", !!ini && proxyOf(ini).address === ini && proxyOf(ini).host === new URL(ini).host, String(ini));
    const policy = read("app.html").match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] || "";
    ok("app.html lets the page connect to what app.ini names, once, and to the rate service: the build puts the one in place of the other",
      policy.match(/connect-src ([^;]+)/)?.[1] === "'self' https://api.frankfurter.dev {{price_proxy}}", policy);
    ok("scripts/core/config.js hands the same name on to the code", /priceProxy:\s*"\{\{price_proxy\}\}"/.test(read("scripts/core/config.js")));
  }
  done();
})().catch((e) => { console.log(e); process.exit(1); });
