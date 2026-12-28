// proxy/prices.mjs
//
// The go-between for the prices: a Cloudflare Worker which takes the page's questions about the prices of shares, checks each
// against a short list of what it allows, asks EODHD (eodhd.com) with the key the page sends, and hands back only what the app
// reads, in a shape of its own. The page cannot ask EODHD itself: EODHD sends no CORS header, so a browser may not read its
// answers. The Worker keeps nothing, no key, no storage, no log: the key lives in the request alone and goes on to EODHD as
// `api_token`. Whom it answers is `ORIGINS` of `wrangler.toml`. The questions it takes and what it gives are in docs/prices.md.

const EODHD = "https://eodhd.com/api/";
const TIMEOUT_MS = 25000;           // how long EODHD may take before the Worker gives up
const MAX_AGE = 3600;               // seconds a browser may keep the answer to a preflight

const ROUTE = /^\/(eod|search)\/([^/]+)$/;
const SYMBOL = /^[A-Z0-9-]{1,15}\.[A-Z0-9]{1,10}$/;     // CODE.EXCHANGE
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const KEY = /^[A-Za-z0-9._-]{8,128}$/;
const TEXT = /^[\p{L}\p{Nd} .&-]{1,40}$/u;
const WORD = /[\p{L}\p{Nd}]/u;                          // a text which is no letter and no digit is none
const ORIGIN = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/;

// what EODHD's refusals are called; every other answer which is not a 200 is the service's failing
const REFUSED = { 401: "key", 402: "limit", 403: "plan", 404: "symbol", 429: "pace" };

const str = (v) => typeof v === "string" ? v : null;
const num = (v) => typeof v === "number" ? v : null;           // a number too big to hold is written as null by JSON
const isRow = (r) => r !== null && typeof r === "object" && !Array.isArray(r);

// what each question gives back, row by row: nothing but these fields, each of its own type or null
const SHAPES = {
  eod: (r) => ({ date: str(r.date), open: num(r.open), close: num(r.close) }),
  search: (r) => ({ code: str(r.Code), exchange: str(r.Exchange), name: str(r.Name), type: str(r.Type), currency: str(r.Currency),
    close: num(r.previousClose), day: str(r.previousCloseDate) }),
};

/** The pages the Worker answers: the entries of `env.ORIGINS` (parted by commas) which are a scheme, a host and perhaps a port; anything else, `*` too, is left out. */
function allowed(env) {
  const list = typeof env?.ORIGINS === "string" ? env.ORIGINS.split(",") : [];
  return list.map(s => s.trim()).filter(s => ORIGIN.test(s));
}

/** A JSON answer which is never kept: `origin` is the page it is for (null for one which is not allowed: no CORS header then). */
function answer(status, body, origin, extra = {}) {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    Vary: "Origin", ...extra });
  if(origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Expose-Headers", "Retry-After");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

/** The Worker's own refusal: a word and a status, nothing of the request in it. */
const refuse = (status, word, origin, extra) => answer(status, { error: word }, origin, extra);

/** The answer to a preflight request of a page which is allowed. */
function preflight(origin) {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET",
    "Access-Control-Allow-Headers": "X-Price-Key", "Access-Control-Max-Age": String(MAX_AGE), "Cache-Control": "no-store", Vary: "Origin" } });
}

/** What a request asks for by its address alone, `{ kind, part, from }`; null when the path or a parameter is not one the Worker knows. */
function route(url) {
  const m = ROUTE.exec(url.pathname);
  if(!m) return null;
  const names = [...url.searchParams.keys()];
  const known = m[1] === "eod" ? ["from"] : [];
  if(names.length !== new Set(names).size || names.some(n => !known.includes(n))) return null;
  return { kind: m[1], part: m[2], from: url.searchParams.get("from") };
}

/** The day written `YYYY-MM-DD` when it is a day of the calendar, else null. */
function day(text) {
  const m = DAY.exec(text ?? "");
  if(!m) return null;
  const [y, mo, d] = m.slice(1).map(Number);
  const t = new Date(0);
  t.setUTCFullYear(y, mo - 1, d);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? text : null;
}

/** The text of a search as it is sent on (decoded, in one normal form, trimmed) when it is allowed, else null. */
function text(part) {
  let s;
  try { s = decodeURIComponent(part).normalize("NFC").trim(); } catch { return null; }
  return TEXT.test(s) && WORD.test(s) && !s.includes("..") ? s : null;
}

/** The question for EODHD as a function of the key, or null when the symbol, the day or the text is not allowed. */
function question({ kind, part, from }) {
  if(kind === "eod") {
    return SYMBOL.test(part) && day(from) ? (k) => `${EODHD}eod/${part}?api_token=${k}&fmt=json&from=${from}` : null;
  }
  const q = text(part);
  return q ? (k) => `${EODHD}search/${encodeURIComponent(q)}?api_token=${k}&fmt=json&limit=15` : null;
}

/**
 * Asks EODHD once, with no redirect followed and `cache: "no-store"`: Cloudflare's cache is neither read nor filled. No `cf` option stands
 * beside it, for the two together make every `fetch` throw, and `cache` needs a compatibility date of 2024-11-11 or later. Gives
 * `{ status, retry, data }` (`data` of a 200 only) or `{ failed }`, 502 or 504.
 */
async function ask(url) {
  try {
    const res = await fetch(url, { method: "GET", headers: { Accept: "application/json" }, redirect: "manual", cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS) });
    if(res.status !== 200) return { status: res.status, retry: res.headers.get("Retry-After") };
    return { status: 200, data: JSON.parse(await res.text()) };
  } catch(e) {
    return { failed: e && (e.name === "TimeoutError" || e.name === "AbortError") ? 504 : 502 };
  }
}

/** What the page gets for what EODHD said: its rows in the shape of the question, or a refusal in a word (the text EODHD refused with never goes on). */
function reply(got, kind, origin) {
  if(got.failed) return refuse(got.failed, "service", origin);
  if(got.status !== 200) {
    const word = REFUSED[got.status];
    if(!word) return refuse(502, "service", origin);
    const wait = got.status === 429 && /^\d{1,6}$/.test(got.retry ?? "") ? { "Retry-After": String(Number(got.retry)) } : {};
    return refuse(got.status, word, origin, wait);
  }
  if(!Array.isArray(got.data) || !got.data.every(isRow)) return refuse(502, "service", origin);
  return answer(200, got.data.map(SHAPES[kind]), origin);
}

export default {
  async fetch(request, env) {
    const sent = request.headers.get("Origin");
    const origin = sent !== null && allowed(env).includes(sent) ? sent : null;
    if(!origin) return refuse(403, "origin", null);
    if(request.method !== "GET" && request.method !== "OPTIONS") return refuse(405, "request", origin, { Allow: "GET, OPTIONS" });
    const where = route(new URL(request.url));
    if(!where) return refuse(404, "request", origin);
    if(request.method === "OPTIONS") return preflight(origin);
    const asked = question(where);
    if(!asked) return refuse(400, "request", origin);
    const key = request.headers.get("X-Price-Key");
    if(key === null || !KEY.test(key)) return refuse(401, "key", origin);
    return reply(await ask(asked(encodeURIComponent(key))), where.kind, origin);
  },
};
