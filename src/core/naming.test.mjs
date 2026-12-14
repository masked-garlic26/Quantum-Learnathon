// V9 1.3: the file envelopes use X-Wing; the website uses the TLS group X25519MLKEM768.
// One name is never used for the other.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TLS_HYBRID, XWING, scanFile } from "./scan.mjs";
import { makeBank } from "../../server/make-bank.mjs";
import { bankKeys, relockFile, relockWebsite, resetBank, scan } from "../../server/bank-server.mjs";
import { reportHtml } from "../report/report";

describe("naming the constructions", () => {
  it("TLS settings: only X25519MLKEM768 is the hybrid group; other ML-KEM spellings are not", () => {
    expect(scanFile("s.json", '{ "keyShare": "X25519MLKEM768" }')[0]).toMatchObject({ lock: TLS_HYBRID, kind: "pq" });
    expect(scanFile("s.conf", "ssl_ecdh_curve X25519MLKEM768;")[0]).toMatchObject({ lock: TLS_HYBRID, kind: "pq" });
    expect(scanFile("s.json", '{ "keyShare": "MLKEM768" }')[0].kind).toBe("weak");
    expect(scanFile("s.json", '{ "keyShare": "X25519Kyber768Draft00" }')[0].kind).toBe("weak");
    expect(scanFile("s.json", '{ "keyShare": "X25519" }')[0].kind).toBe("weak");
  });

  it("the bank: envelopes become X-Wing, the website becomes X25519MLKEM768, in the scanner and the report", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "relock-names-"));
    try {
      await makeBank(root);
      resetBank(root);
      const keys = bankKeys(root);
      const r = relockFile("backup/backup-november.json", keys, root);
      expect(r.after).toBe(XWING);
      const w = relockWebsite(root);
      expect(w.after).toBe(TLS_HYBRID);
      const items = scan(root).items;
      const byId = Object.fromEntries(items.map((i) => [i.id, i]));
      expect(byId.backup.lock).toBe(XWING);
      expect(byId.website.lock).toBe(TLS_HYBRID);
      expect(byId.newVault.lock).toBe(XWING);
      // V9 2.4: the report takes the real migration records, not true/false flags
      const at = new Date().toISOString();
      const html = reportHtml(items, { backup: { id: "backup", at, results: [r] }, website: { id: "website", at, results: [w] } });
      expect(html).toContain("Relocked to X-Wing (ML-KEM-768 + X25519)");
      expect(html).toContain("Relocked to X25519MLKEM768 (TLS 1.3 hybrid group, RFC 10024), live");
      expect(html).not.toContain("X25519 + ML-KEM-768");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60000);
});
