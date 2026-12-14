// The inventory is CycloneDX 1.6: one cryptographic-asset per row, with its
// algorithm and file locations, made from a real scan of the sample bank.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { makeBank } from "../../server/make-bank.mjs";
import { bankKeys, groupFiles, relockFile, relockWebsite, resetBank, scan } from "../../server/bank-server.mjs";
import type { Item } from "../scenes/bank/api";
import { SCANNER_LIMITS, beforeAfter, makeCbom, reportHtml, scanTime } from "./report";
import type { Migrations } from "./migrations";

let items: Item[];
let afterItems: Item[];
/** V9 2.4: real migration records, from really relocking a temporary sample bank. */
let migrations: Migrations;
beforeAll(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "relock-cbom-"));
  await makeBank(root);
  resetBank(root);
  items = scan(root).items as Item[];
  const keys = bankKeys(root);
  const at = new Date().toISOString();
  migrations = {
    statements: { id: "statements", at, results: groupFiles("statements", root).map((f: string) => relockFile(f, keys, root)) },
    backup: { id: "backup", at, results: [relockFile("backup/backup-november.json", keys, root)] },
    // the group codes are what the wiretap reads from the bank's hello (0x001d before, 0x11ec after; see TEST_EVIDENCE_V9.md)
    website: { id: "website", at, results: [relockWebsite(root)], wire: { before: 0x001d, after: 0x11ec } },
  };
  afterItems = scan(root).items as Item[];
  fs.rmSync(root, { recursive: true, force: true });
}, 60000);

describe("the inventory (CBOM)", () => {
  it("is CycloneDX 1.6 with one cryptographic asset per row", () => {
    const bom = makeCbom(items);
    expect(bom.bomFormat).toBe("CycloneDX");
    expect(bom.specVersion).toBe("1.6");
    expect(bom.components).toHaveLength(11);
    expect(bom.components.every((c) => c.type === "cryptographic-asset")).toBe(true);
  });
  it("names the algorithm and where it was found", () => {
    const byName = Object.fromEntries(makeCbom(items).components.map((c) => [c.name, c]));
    const pay = byName["Payment code"];
    expect(pay.cryptoProperties.algorithmProperties.parameterSetIdentifier).toBe("RSA");
    expect(pay.evidence.occurrences).toEqual([{ location: "code/payments.js", line: 5 }]);
    expect(byName["Customer statements (6 files)"].evidence.occurrences).toHaveLength(6);
    expect(byName["New vault"].cryptoProperties.algorithmProperties.nistQuantumSecurityLevel).toBe(3);
    expect(byName["Vendor's key"].cryptoProperties.algorithmProperties.nistQuantumSecurityLevel).toBe(0);
  });
});

describe("the report", () => {
  it("says what was checked, what was weak and what changed, after the relock", () => {
    // V9 2.4: the real rescan after real relocks, and the real migration records
    const html = reportHtml(afterItems, migrations, new Date("2026-12-11T10:00:00Z"));
    expect(html).toContain("Relock checked 11 parts");
    expect(html).toContain("8 had a weak lock. 3 were relocked");
    expect(html).toContain("5 still need your team");
    expect(html).toContain("Copies stolen before today can't be protected.");
    expect(html).toContain("This is sample data.");
    expect(html).not.toContain("<script");
  });
});

describe("the report: before → after from the migration records (V9 2.4)", () => {
  const html = () => reportHtml(afterItems, migrations, new Date("2026-12-11T10:00:00Z"));
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  it("statements: RSA-OAEP → X-Wing, all six files, same contents", () => {
    const t = beforeAfter(migrations.statements!);
    expect(t).toMatch(/^RSA-OAEP \(RSA-2048\) → X-Wing \(ML-KEM-768 \+ X25519\): 6 files/);
    expect(t).toContain("1,120 bytes instead of 256");
    expect(t).toContain("reopened to the same contents");
    expect(html()).toContain("Customer statements (6 files): " + esc(t));
  });
  it("backup: RSA-OAEP → X-Wing, one file", () => {
    const t = beforeAfter(migrations.backup!);
    expect(t).toMatch(/^RSA-OAEP \(RSA-2048\) → X-Wing \(ML-KEM-768 \+ X25519\): 1 file;/);
    expect(html()).toContain("November backup: " + esc(t));
  });
  it("website: X25519 → X25519MLKEM768, as observed on the wire", () => {
    const t = beforeAfter(migrations.website!);
    expect(t).toContain("X25519 → X25519MLKEM768 (setting");
    expect(t).toContain("As observed on the wire: X25519 (0x001d) before, X25519MLKEM768 (0x11ec) after.");
    expect(html()).toContain("Website connection: " + esc(t));
    const unseen = beforeAfter({ ...migrations.website!, wire: { before: 0x001d, after: null } });
    expect(unseen).toContain("Not yet observed on the wire");
  });
  it("states the scan time with its time zone, the scope, the three groups and the scanner's limits", () => {
    const h = html();
    expect(scanTime(new Date("2026-12-11T10:00:00Z"))).toMatch(/2026-12-11T10:00:00\.000Z\)$/);
    expect(h).toMatch(/Scan of \d+ December 2026 at \d\d:\d\d (GMT|UTC)[+\-0-9:]* \(2026-12-11T10:00:00\.000Z\)/);
    expect(h).toContain("<h2>Scope</h2>");
    expect(h).toMatch(/Changed \(3\)/);
    expect(h).toMatch(/Unchanged \(3\)/);
    expect(h).toMatch(/Needs your team \(5\)/);
    for (const l of SCANNER_LIMITS) expect(h).toContain(l.replace(/'/g, "&#39;").replace(/&#39;/g, "'"));
    expect(h).toContain("Copies already collected are not protected.");
  });
  it("with no migration records, nothing is reported as relocked", () => {
    const h = reportHtml(afterItems, {}, new Date("2026-12-11T10:00:00Z"));
    expect(h).toContain("Changed (0):</strong> none");
    expect(h).not.toContain("Relocked to X-Wing");
  });
});
