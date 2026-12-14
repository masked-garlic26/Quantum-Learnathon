// The report (one clean page to print or save as PDF) and the inventory
// (a CycloneDX 1.6 CBOM). Both are made from the latest scan, in the browser.

import type { Item } from "../scenes/bank/api";
import { classifyGroup } from "../core/tlsgroups.mjs";
import type { Migration, Migrations } from "./migrations";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const n = (x: number) => x.toLocaleString("en-US");
const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/**
 * V9 2.4: "before → after" for one migrated asset, written from its migration
 * record only: the algorithm names stored in the files, the byte counts, and,
 * for the website, the group codes the wiretap read on the wire.
 */
export function beforeAfter(m: Migration): string {
  if (m.id === "website") {
    const r = m.results[0];
    const setting = r ? `${r.before} → ${r.after} (setting${r.lineBefore && r.lineAfter ? `: ${r.lineBefore} → ${r.lineAfter}` : ""})` : "no record";
    const w = m.wire;
    const g = (code: number | null | undefined) => (code === null || code === undefined ? null : classifyGroup(code));
    const before = g(w?.before), after = g(w?.after);
    const wire = after
      ? `As observed on the wire: ${before ? `${before.name} (${before.hex}) before, ` : ""}${after.name} (${after.hex}) after.`
      : "Not yet observed on the wire: no visit has been read since the change.";
    return `${setting}. ${wire}`;
  }
  const changed = m.results.filter((r) => !r.unchanged);
  const algs = uniq(changed.map((r) => (r.algBefore && r.algBefore !== r.before ? `${r.algBefore} (${r.before})` : r.before)));
  const afters = uniq(changed.map((r) => r.after));
  const wrapB = uniq(changed.map((r) => (r.wrapBefore !== undefined ? n(r.wrapBefore) : undefined)));
  const wrapA = uniq(changed.map((r) => (r.wrapAfter !== undefined ? n(r.wrapAfter) : undefined)));
  const same = changed.every((r) => r.sameData === true);
  const files = `${n(changed.length)} ${changed.length === 1 ? "file" : "files"}`;
  const skipped = m.results.length - changed.length;
  if (!changed.length) return `${n(m.results.length)} already on the new lock; nothing written.`;
  return (
    `${algs.join(", ")} → ${afters.join(", ")}: ${files}` +
    (wrapB.length && wrapA.length ? `; the data key is now locked by ${wrapA.join(", ")} bytes instead of ${wrapB.join(", ")}` : "") +
    (same ? "; the locked data itself is unchanged, and each file reopened to the same contents" : "; each file reopened to the same contents") +
    (skipped ? `; ${n(skipped)} already on the new lock` : "") +
    "."
  );
}

/** Who acts on a row, or what it became. */
function outcome(it: Item, migrations: Migrations) {
  const m = migrations[it.id as keyof Migrations];
  if (m && it.state === "pq") return it.id === "website" ? "Relocked to X25519MLKEM768 (TLS 1.3 hybrid group, RFC 10024), live" : "Relocked to X-Wing (ML-KEM-768 + X25519)";
  if (it.state === "weak") return it.fix === "team" ? "Needs your team" : "Not changed yet";
  if (it.state === "pq") return "Already on the new lock";
  if (it.state === "safe") return "Nothing to change";
  return "No lock found";
}

/** "14 December 2026 at 10:00 GMT+5:30 (2026-12-14T04:30:00.000Z)": local time with its zone, and UTC. */
export function scanTime(at: Date): string {
  const local = at.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  return `${local} (${at.toISOString()})`;
}

/** What the scanner cannot see. Said on every report. */
export const SCANNER_LIMITS = [
  "It reads the files and settings in this sample bank's folder, and the website's key sharing as the wiretap sees it on 127.0.0.1. Nothing else.",
  "It recognises the locks it has rules for. A lock it has no rule for, or code it can't read, is not listed.",
  "It cannot see keys held in hardware, in other companies' systems, or in services this folder doesn't contain.",
  "Relocking protects what is stored and sent from now on. Copies already collected are not protected.",
];

/**
 * The report as one clean HTML page, from the scan and the migration records.
 * @param items the latest scan's rows
 * @param migrations what each relock really did (src/report/migrations.ts)
 * @param at the scan's time
 */
export function reportHtml(items: Item[], migrations: Migrations, at = new Date()): string {
  const checked = items.length;
  const isChanged = (i: Item) => !!migrations[i.id as keyof Migrations] && i.state === "pq";
  const changed = items.filter(isChanged);
  const stillWeak = items.filter((i) => i.state === "weak");
  const team = stillWeak.filter((i) => i.fix === "team");
  const unchanged = items.filter((i) => !isChanged(i) && i.state !== "weak");
  const wasWeak = changed.length + stillWeak.length;
  const when = scanTime(at);
  const fileCount = new Set(items.flatMap((i) => i.files)).size;

  const rows = items
    .map((it) => {
      const m = migrations[it.id as keyof Migrations];
      const wrong = isChanged(it) ? wrongOf(it.id) : it.state === "weak" ? it.plain : "Nothing wrong found";
      const before = it.lock || "none";
      const after = m && isChanged(it) ? beforeAfter(m) : outcome(it, migrations);
      return `<tr><td>${esc(it.name)}</td><td>${esc(wrong)}</td><td class="m">${esc(isChanged(it) ? "see the next column" : before)}${!isChanged(it) && it.line ? `, line ${it.line}` : ""}</td><td>${esc(isChanged(it) ? `${outcome(it, migrations)}. ${after}` : after)}</td></tr>`;
    })
    .join("");
  const list = (xs: Item[]) => (xs.length ? xs.map((i) => esc(i.name)).join(", ") : "none");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Relock report: Sample Bank</title>
<style>
@page { margin: 18mm; }
body { font: 11pt/1.5 "Instrument Sans Variable", system-ui, sans-serif; color: #2b2b2a; max-width: 760px; margin: 40px auto; padding: 0 24px; }
h1 { font-size: 22pt; font-weight: 500; margin: 0 0 4px; }
h2 { font-size: 13pt; margin: 28px 0 8px; }
.sub { color: #4a4947; margin: 0 0 24px; }
table { width: 100%; border-collapse: collapse; font-size: 10pt; }
th, td { text-align: left; vertical-align: top; padding: 7px 8px 7px 0; border-top: 1px solid #afada8; }
th { font-weight: 600; }
.m { font-family: "IBM Plex Mono", ui-monospace, monospace; font-size: 9pt; }
ol, ul { padding-left: 20px; }
.foot { margin-top: 28px; color: #4a4947; font-size: 10pt; }
</style></head><body>
<h1>Relock report: Sample Bank</h1>
<p class="sub">Scan of ${esc(when)}</p>
<p>Relock checked ${checked} parts of the bank's systems for locks that a quantum computer could break. ${wasWeak} had a weak lock. ${changed.length} ${changed.length === 1 ? "was" : "were"} relocked to a new lock (files: X-Wing, ML-KEM-768 + X25519; the website: the TLS group X25519MLKEM768) while the bank stayed open, and each was checked to open to the same contents afterwards. ${stillWeak.length} still ${stillWeak.length === 1 ? "needs" : "need"} your team, because someone outside this system holds the other half of the lock.</p>
<h2>Scope</h2>
<p>This sample bank's folder (${fileCount} files in the rows below) and its website's key sharing on 127.0.0.1, scanned at ${esc(when)}.</p>
<h2>Changed, unchanged, needs your team</h2>
<ul>
<li><strong>Changed (${changed.length}):</strong> ${changed.length ? changed.map((i) => `${esc(i.name)}: ${esc(beforeAfter(migrations[i.id as keyof Migrations]!))}`).join("</li><li>") : "none"}</li>
<li><strong>Unchanged (${unchanged.length}):</strong> ${list(unchanged)}</li>
<li><strong>Needs your team (${team.length}):</strong> ${list(team)}</li>
</ul>
<h2>What we found</h2>
<table><thead><tr><th>Item</th><th>What was wrong</th><th>Lock found</th><th>After, or who needs to act</th></tr></thead><tbody>${rows}</tbody></table>
<h2>What the scanner can't see</h2>
<ul>${SCANNER_LIMITS.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
<h2>What's next</h2>
<ol><li>Share keys with ML-KEM first: data copied today can be opened later.</li><li>Then move signatures to ML-DSA: certificates, tokens and code signing.</li><li>Ask every vendor for their list of locks.</li></ol>
<p class="foot">Copies stolen before today can't be protected.<br>This is sample data.<br>Scan: ${esc(when)}.</p>
</body></html>`;
}

/**
 * Prints the report from a hidden frame in this page, so no popup blocker can
 * stop it. The browser's print dialog offers Save as PDF.
 */
export function printReport(items: Item[], migrations: Migrations, scanAt?: string) {
  document.querySelector("iframe.report-frame")?.remove();
  const frame = document.createElement("iframe");
  frame.className = "report-frame";
  frame.title = "Relock report";
  Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
  frame.srcdoc = reportHtml(items, migrations, scanAt ? new Date(scanAt) : new Date());
  frame.onload = () => {
    const w = frame.contentWindow;
    if (!w) return;
    w.onafterprint = () => setTimeout(() => frame.remove(), 500);
    w.focus();
    w.print();
  };
  document.body.appendChild(frame);
}

const wrongOf = (id: string) => (id === "statements" ? "Could be read in the future" : id === "backup" ? "Looks safe. It isn't." : "Visits could be recorded and read later");

// ---------------- CBOM ----------------

/** What kind of cryptographic primitive a lock name is, for CycloneDX. */
function primitive(lock: string): string {
  if (/ML-KEM/i.test(lock)) return "kem";
  if (/RS256|PS256|ES256|EdDSA|certificate|ECDSA/i.test(lock)) return "signature";
  if (/X25519|ECDH|key sharing|key exchange/i.test(lock)) return "key-agree";
  if (/RSA/i.test(lock)) return "pke";
  if (/AES/i.test(lock)) return "ae";
  return "unknown";
}

/** A simple CycloneDX 1.6 CBOM: one cryptographic-asset component per row. */
export function makeCbom(items: Item[], at = new Date()) {
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.6",
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: at.toISOString(),
      tools: { components: [{ type: "application", name: "Relock" }] },
      component: { type: "application", name: "Sample Bank", description: "Sample data" },
    },
    components: items.map((it) => {
      const lock = it.state === "weak" ? it.lock : it.findings.map((f) => f.lock).join(", ") || "none";
      const pq = it.state === "pq";
      return {
        type: "cryptographic-asset",
        "bom-ref": `relock:${it.id}`,
        name: it.name,
        description: it.plain,
        cryptoProperties: {
          assetType: "algorithm",
          algorithmProperties: {
            primitive: primitive(lock),
            parameterSetIdentifier: lock,
            nistQuantumSecurityLevel: pq ? 3 : it.state === "safe" ? 5 : 0,
          },
        },
        evidence: {
          occurrences: (it.findings.length ? it.findings : it.files.map((p) => ({ path: p, line: undefined }))).map((f) => ({
            location: f.path ?? it.files[0],
            ...(f.line ? { line: f.line } : {}),
          })),
        },
        properties: [
          { name: "relock:state", value: it.state },
          { name: "relock:action", value: it.fix },
        ],
      };
    }),
  };
}

export function downloadCbom(items: Item[]) {
  const blob = new Blob([JSON.stringify(makeCbom(items), null, 2)], { type: "application/vnd.cyclonedx+json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "sample-bank-cbom.cdx.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
