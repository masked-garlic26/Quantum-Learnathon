// The sample bank's own website: one quiet page with a customer's statement,
// in the same grey style as the film. Served over HTTPS by live.mjs. Fonts
// come from node_modules, so the page works with Wi-Fi off.

import fs from "node:fs";
import path from "node:path";
import { ROOT, CUSTOMERS } from "./make-bank.mjs";

const FONTS = {
  "/fonts/sans.woff2": "node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2",
  "/fonts/mono.woff2": "node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2",
};
const cache = new Map();

const money = (n) => "₹ " + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Returns { type, body } for a path on the bank's website. */
export function bankResponse(url) {
  const p = url.split("?")[0];
  if (FONTS[p]) {
    if (!cache.has(p)) cache.set(p, fs.readFileSync(path.join(ROOT, FONTS[p])));
    return { type: "font/woff2", body: cache.get(p) };
  }
  return { type: "text/html; charset=utf-8", body: bankPage() };
}

export function bankPage() {
  const c = CUSTOMERS[0];
  const rows = c.rows.map(([label, amount]) => `<tr><td>${label}</td><td class="n">${amount < 0 ? "+ " : ""}${money(amount)}</td></tr>`).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sample Bank</title>
<style>
@font-face { font-family: "Sans"; src: url(/fonts/sans.woff2) format("woff2"); font-weight: 400 700; }
@font-face { font-family: "Mono"; src: url(/fonts/mono.woff2) format("woff2"); }
:root { --bg:#d9d8d4; --raised:#e4e3df; --line:#afada8; --text:#2b2b2a; --text-2:#4a4947; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 20px/1.45 "Sans", system-ui, sans-serif; }
header { display: flex; justify-content: space-between; align-items: baseline; padding: 48px 96px 0; }
.brand { font-size: 28px; font-weight: 600; letter-spacing: -0.01em; }
.who { color: var(--text-2); }
main { display: grid; grid-template-columns: 1fr minmax(360px, 520px); gap: 96px; padding: 96px; }
h1 { font-size: 56px; line-height: 1.08; font-weight: 500; letter-spacing: -0.02em; margin: 0 0 24px; max-width: 12ch; }
p { margin: 0 0 12px; color: var(--text-2); max-width: 36ch; }
.sheet { background: var(--raised); border: 1px solid var(--line); border-radius: 2px; padding: 36px 40px; box-shadow: 0 1px 0 rgba(43,43,42,.06), 0 18px 40px -24px rgba(43,43,42,.35); }
.sheet h2 { margin: 0; font-size: 24px; font-weight: 600; }
.sub { color: var(--text-2); margin-bottom: 20px; }
table { width: 100%; border-collapse: collapse; }
td { padding: 10px 0; border-top: 1px solid var(--line); }
.n { text-align: right; font-family: "Mono", ui-monospace, monospace; }
.total td { padding-top: 18px; font-weight: 600; }
.total .n { font-size: 28px; }
.banner { display: block; padding: 12px 96px; background: var(--raised); border-bottom: 1px solid var(--line); font-size: 18px; }
footer { padding: 0 96px 48px; color: var(--text-2); font-size: 18px; }
</style>
</head>
<body>
<div class="banner" role="note">Sample Bank: made-up data, running on this laptop</div>
<header><span class="brand">Sample Bank</span><span class="who">${c.name} · ${c.account}</span></header>
<main>
  <section>
    <h1>Your November statement</h1>
    <p>Everything you spent and received this month, in one place.</p>
    <p>This page is served from this laptop, over HTTPS. Sample bank, sample data.</p>
  </section>
  <section class="sheet" aria-label="Statement">
    <h2>Sample Bank</h2>
    <div class="sub">Statement · November</div>
    <table>${rows}<tr class="total"><td>Closing balance</td><td class="n">${money(c.closing)}</td></tr></table>
  </section>
</main>
<footer>Sample bank. Not a real bank, and not real customers.</footer>
</body>
</html>`;
}
