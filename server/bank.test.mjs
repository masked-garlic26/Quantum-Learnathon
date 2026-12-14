// The sample bank, end to end: made from scratch in a temporary folder, with
// real keys. Scan, relock with the real new lock, and the wiretap reading the
// lock from the bytes on the wire.
import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import tls from "node:tls";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generate } from "selfsigned";
import { scanFile } from "../src/core/scan.mjs";
import { bankFiles, bankKeys, groupFiles, relockFile, relockWebsite, resetBank, scan } from "./bank-server.mjs";
import { makeBank } from "./make-bank.mjs";
import { bankPage } from "./bank-page.mjs";
import { findKeyShare, readCopies, startLive, readServerHello } from "./live.mjs";
import { open } from "./relock-crypto.mjs";

let root;
beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "relock-bank-"));
  await makeBank(root);
  resetBank(root);
}, 60000);
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

const byId = (items) => Object.fromEntries(items.map((i) => [i.id, i]));

describe("the sample bank", () => {
  it("has eleven rows: eight weak, two green, one grey", () => {
    const rows = byId(scan(root).items);
    expect(Object.keys(rows)).toHaveLength(11);
    expect(Object.values(rows).filter((r) => r.state === "weak")).toHaveLength(8);
    expect(rows.statements.name).toBe("Customer statements (6 files)");
    expect(rows.statements.lock).toBe("AES key locked with RSA-2048");
    expect(rows.backup.lock).toBe("AES key locked with RSA-2048");
    expect(rows.backup.plain).toBe("Looks safe. It isn't.");
    expect(rows.website.lock).toBe("Key sharing: X25519 only");
    expect(rows.website.line).toBe(5);
    expect(rows.certificate.lock).toBe("RSA-2048");
    expect([rows.payments.lock, rows.payments.line]).toEqual(["RSA", 5]);
    expect([rows.login.lock, rows.login.line]).toEqual(["ECDH", 5]);
    expect([rows.tokens.lock, rows.tokens.line]).toEqual(["RS256", 4]);
    expect(rows.vendor.lock).toBe("RSA-1024");
    expect(rows.vendor.plain).toBe("Weak even today");
    expect(rows.vault.state).toBe("safe");
    expect(rows.notes.state).toBe("none"); // mentions RSA only in a comment and a variable name
    expect(rows.newVault.state).toBe("pq");
  });

  it("relocks the statements and the backup for real, and they open to the same contents", () => {
    const keys = bankKeys(root);
    const before = Object.fromEntries(bankFiles(root).map((f) => [f.path, f.text]));
    const files = groupFiles("statements", root);
    expect(files).toHaveLength(6);
    for (const f of [...files, "backup/backup-november.json"]) {
      const plain = open(JSON.parse(before[f]), keys).toString("utf8");
      const r = relockFile(f, keys, root);
      expect(r.before).toBe("RSA-2048");
      expect(r.after).toBe("X-Wing (ML-KEM-768 + X25519)");
      expect(r.inside).toBe(plain);
      // the real sizes of the lock on the key: 256 bytes of RSA-2048, then a 1,120-byte hybrid ciphertext
      expect([r.wrapBefore, r.wrapAfter]).toEqual([256, 1120]);
      // the data itself is not touched
      expect(r.sameData).toBe(true);
    }
    const w = relockWebsite(root);
    expect([w.lineBefore, w.lineAfter]).toEqual(['"keyShare": "X25519"', '"keyShare": "X25519MLKEM768"']);
    const rows = byId(scan(root).items);
    expect(["statements", "backup", "website"].map((id) => rows[id].state)).toEqual(["pq", "pq", "pq"]);
    expect(Object.values(rows).filter((r) => r.state === "weak")).toHaveLength(5);
    // The old RSA private key can no longer open a relocked statement's key.
    const env = JSON.parse(fs.readFileSync(path.join(root, "live", files[0]), "utf8"));
    expect(env.keyLock.alg).toBe("X25519+ML-KEM-768");
    expect(env.keyLock.wrappedKey).not.toBe(JSON.parse(before[files[0]]).keyLock.wrappedKey);
  });

  it("reset puts every file back", () => {
    resetBank(root);
    expect(byId(scan(root).items).statements.state).toBe("weak");
  });

  it("makes try-me files: three weak, one clean", () => {
    const dir = path.join(root, "try-me");
    const res = Object.fromEntries(fs.readdirSync(dir).map((f) => [f, scanFile(f, fs.readFileSync(path.join(dir, f), "utf8"))]));
    expect(res["checkout.java"][0].lock).toBe("RSA");
    expect(res["server.conf"][0].lock).toBe("ECDHE-RSA key exchange");
    expect(res["partner-key.pem"][0].lock).toBe("RSA-2048");
    expect(res["checksums.py"]).toEqual([]);
  });
});

describe("the wiretap", () => {
  it("reads the lock from the server's hello, before and after the change", async () => {
    const live = await startLive({
      key: fs.readFileSync(path.join(root, "keys", "website-key.pem")),
      cert: fs.readFileSync(path.join(root, "original", "website", "certificate.pem")),
      copies: path.join(root, "collected"),
      bankPort: 18443,
      tapPort: 18444,
      every: 150,
    });
    const seen = [];
    const stop = live.onVisit((v) => seen.push(v));
    await new Promise((r) => setTimeout(r, 900));
    live.setLock("X25519MLKEM768");
    const cut = seen.length;
    await new Promise((r) => setTimeout(r, 900));
    stop();
    live.close();
    expect(cut).toBeGreaterThan(1);
    expect(seen.slice(0, cut).every((v) => v.lock === "X25519")).toBe(true);
    const after = seen.slice(cut + 1);
    expect(after.length).toBeGreaterThan(1);
    expect(after.every((v) => v.lock === "X25519MLKEM768" && v.category === "hybrid-pq")).toBe(true);
    expect(seen[0].bytes).toBeGreaterThan(1000);
    expect([seen[0].group, after[0].group]).toEqual([0x001d, 0x11ec]);
    // the counts: by category; only 0x11ec counts as the hybrid new lock
    const stats = live.stats();
    expect(Object.values(stats.byCategory).reduce((a, b) => a + b, 0)).toBe(stats.visits);
    expect(stats.byCategory["hybrid-pq"]).toBe(seen.filter((v) => v.group === 0x11ec).length);
    expect(stats.byCategory.classical).toBe(seen.filter((v) => v.group === 0x001d).length);
    expect(fs.readdirSync(path.join(root, "collected")).length).toBeGreaterThan(2);
    // the visitors checked the certificate and got answers, with none refused
    const vr = live.visitorResults();
    expect(vr.answered).toBeGreaterThan(2);
    expect(vr).toMatchObject({ refused: 0, lastError: null });

    // /api/copies reads the real files: sizes from the files, the lock from their bytes
    await new Promise((r) => setTimeout(r, 300));
    const dir = path.join(root, "collected");
    const c = readCopies(dir);
    expect(c.latest.length).toBe(5);
    for (const v of c.latest) {
      const buf = fs.readFileSync(path.join(dir, `visit-${String(v.id).padStart(6, "0")}.bin`));
      expect(v.bytes).toBe(buf.length);
      expect(v.group).toBe(findKeyShare(buf).group);
    }
    // after the relock, the newest copies read the new lock; the first ones still read the old
    expect(c.latest[0]).toMatchObject({ lock: "X25519MLKEM768", category: "hybrid-pq" });
    const first = fs.readFileSync(path.join(dir, "visit-000001.bin"));
    expect(findKeyShare(first).group).toBe(0x001d);
    // the opened-up copy shows the key-share bytes where the file has them
    const n = c.newest;
    expect(n.hex.length).toBe(128);
    expect(n.hex.slice(n.groupIndex * 2, n.groupIndex * 2 + 4)).toBe("11ec");
    // no plaintext: the page the visitors fetched is in none of the copies
    const page = bankPage();
    const probes = ["<!DOCTYPE html>", "Sample Bank", page.slice(200, 260)];
    for (const f of fs.readdirSync(dir)) {
      const buf = fs.readFileSync(path.join(dir, f));
      for (const p of probes) expect(buf.includes(Buffer.from(p)), `${f}: "${p.slice(0, 20)}"`).toBe(false);
    }
  }, 20000);

  it("visitors validate the certificate: trusted for 127.0.0.1 only, a stranger's certificate is refused", async () => {
    const key = fs.readFileSync(path.join(root, "keys", "website-key.pem"));
    const cert = fs.readFileSync(path.join(root, "original", "website", "certificate.pem"));
    const live = await startLive({ key, cert, copies: path.join(root, "collected"), bankPort: 18453, tapPort: 18454, every: 100000 });
    const connect = (opts) =>
      new Promise((resolve) => {
        const s = tls.connect({ host: "127.0.0.1", port: 18453, rejectUnauthorized: true, ...opts }, () => {
          resolve({ ok: s.authorized, error: null });
          s.destroy();
        });
        s.on("error", (e) => resolve({ ok: false, error: e.code }));
      });
    try {
      // the bank's own certificate, pinned: validation on, and it passes
      expect(await connect({ ca: cert })).toEqual({ ok: true, error: null });
      // with no trust anchor given, the home-made certificate is refused
      expect((await connect({})).ok).toBe(false);
      // a different self-signed certificate as the anchor: refused
      const other = await generate([{ name: "commonName", value: "127.0.0.1" }], {
        keySize: 2048,
        algorithm: "sha256",
        days: 1,
        extensions: [{ name: "subjectAltName", altNames: [{ type: 7, ip: "127.0.0.1" }] }],
      });
      expect((await connect({ ca: other.cert })).ok).toBe(false);
      // the subjectAltName covers 127.0.0.1 and nothing else
      const x = new crypto.X509Certificate(cert);
      expect(x.subjectAltName).toBe("IP Address:127.0.0.1");
      expect(x.checkIP("127.0.0.1")).toBe("127.0.0.1");
      expect(x.checkHost("localhost")).toBeUndefined();
      expect(tls.checkServerIdentity("127.0.0.1", { subjectaltname: x.subjectAltName, subject: {} })).toBeUndefined();
      expect(tls.checkServerIdentity("localhost", { subjectaltname: x.subjectAltName, subject: {} })).toBeInstanceOf(Error);
    } finally {
      live.close();
    }
  }, 20000);

  it("waits for a whole hello", () => {
    expect(readServerHello(Buffer.from([0x16, 3, 3, 0, 50]))).toEqual({ done: false, group: null });
  });
});
