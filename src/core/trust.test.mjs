// V9 2.1: Scene 8's trust anchor, canonical manifest, readable keys and
// tamper tests. Every bad file must fail safely: a reason, never an exception.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FORMAT, SAMPLE, b64, joinXWingPublic, lockNew, lockToday, makeBankIdentity, manifest, spkiKey, statementText, strictB64, unb64, verifyFile } from "./lockyourown.mjs";

const rsaBank = await makeBankIdentity("rsa-pss");
const dsaBank = await makeBankIdentity("ml-dsa-65");
const today = await lockToday(SAMPLE, rsaBank);
const fresh = await lockNew(SAMPLE, dsaBank);
const copy = (f) => JSON.parse(JSON.stringify(f));
const flip = (s, i = 0) => {
  const u = unb64(s);
  u[i] ^= 1;
  return b64(u);
};
const pemOf = (der) => `-----BEGIN PUBLIC KEY-----\n${b64(der).match(/.{1,64}/g).join("\n")}\n-----END PUBLIC KEY-----\n`;
const check = (f, which = fresh) => verifyFile(f, which.trust, which.secrets);
const all = (r) => [r.integrity.ok, r.authenticity.ok, r.decryption.ok];

describe("valid files pass all three checks", () => {
  it("RSA-PSS (today's file)", async () => {
    const r = await check(today.file, today);
    expect(all(r)).toEqual([true, true, true]);
    expect(r.decryption.text).toBe(statementText(SAMPLE));
  });
  it("ML-DSA-65 (the relocked file)", async () => {
    const r = await check(fresh.file);
    expect(all(r)).toEqual([true, true, true]);
    expect(r.decryption.text).toBe(statementText(SAMPLE));
  });
  it("integrity, authenticity and decryption are reported separately, each with words", async () => {
    const r = await verifyFile(fresh.file, fresh.trust); // no secrets: nothing to open with
    expect([r.integrity.ok, r.authenticity.ok, r.decryption.ok]).toEqual([true, true, false]);
    for (const k of ["integrity", "authenticity", "decryption"]) expect(r[k].why.length).toBeGreaterThan(8);
  });
});

describe("tampering fails safely", () => {
  for (const [name, which] of [["RSA-PSS", today], ["ML-DSA-65", fresh]]) {
    it(`${name}: one changed ciphertext byte`, async () => {
      const f = copy(which.file);
      f.data.ciphertext = flip(f.data.ciphertext, 3);
      expect(all(await check(f, which))).toEqual([false, false, false]);
    });
    it(`${name}: a changed IV or tag`, async () => {
      for (const field of ["iv", "tag"]) {
        const f = copy(which.file);
        f.data[field] = flip(f.data[field]);
        const r = await check(f, which);
        expect([r.integrity.ok, r.authenticity.ok, r.decryption.ok], field).toEqual([false, false, false]);
      }
    });
    it(`${name}: a changed key ID`, async () => {
      const f = copy(which.file);
      f.stamp.keyId = f.stamp.keyId.replace(/^./, (c) => (c === "0" ? "1" : "0"));
      const r = await check(f, which);
      expect([r.integrity.ok, r.authenticity.ok]).toEqual([false, false]);
    });
    it(`${name}: a changed algorithm label`, async () => {
      const f = copy(which.file);
      f.label.stamp = name === "RSA-PSS" ? "ML-DSA-65" : "RSA-PSS 2048";
      const r = await check(f, which);
      expect([r.integrity.ok, r.authenticity.ok]).toEqual([false, false]);
      expect(r.integrity.why).toMatch(/labels/);
    });
    it(`${name}: a changed asset ID`, async () => {
      const f = copy(which.file);
      f.assetId = "statement/current/december";
      expect((await check(f, which)).integrity.ok).toBe(false);
    });
    it(`${name}: a replaced signature`, async () => {
      const f = copy(which.file);
      const sig = unb64(f.stamp.signature);
      globalThis.crypto.getRandomValues(sig.subarray(0, 64));
      f.stamp.signature = b64(sig);
      expect(all(await check(f, which)).slice(0, 2)).toEqual([false, false]);
    });
  }

  it("a changed KEM ciphertext: the stamp fails, and it doesn't open", async () => {
    const f = copy(fresh.file);
    f.keyShare.kemCiphertext = flip(f.keyShare.kemCiphertext, 10);
    expect(all(await check(f))).toEqual([false, false, false]);
  });
  it("a changed X25519 key in today's key sharing", async () => {
    const other = await lockToday(SAMPLE, rsaBank);
    const f = copy(today.file);
    f.keyShare.yourPublicKey = other.file.keyShare.yourPublicKey;
    expect(all(await check(f, today))).toEqual([false, false, false]);
  });
  it("a replaced public key: the bank's stamp, someone else's key in the file", async () => {
    const intruder = await makeBankIdentity("ml-dsa-65");
    const f = copy(fresh.file);
    f.stamp.publicKey = pemOf(intruder.trust.publicDer);
    const r = await check(f);
    expect([r.integrity.ok, r.authenticity.ok]).toEqual([false, false]);
  });
  it("an attacker's own key and a valid signature on the attacker's content", async () => {
    const attacker = await makeBankIdentity("ml-dsa-65");
    const forged = await lockNew({ ...SAMPLE, name: "M. Allory" }, attacker);
    const r = await verifyFile(forged.file, fresh.trust, fresh.secrets);
    expect(r.integrity.ok).toBe(true); // it hangs together...
    expect(r.authenticity.ok).toBe(false); // ...but it isn't from the pinned bank
    expect(r.authenticity.why).toMatch(/not the pinned bank's key/);
    expect(r.decryption.ok).toBe(false); // and the bank's secret doesn't open it
  });
  it("a valid signature from a different identity of the same kind", async () => {
    const other = await makeBankIdentity("rsa-pss");
    const f = copy(today.file);
    f.stamp.publicKey = pemOf(other.trust.publicDer);
    f.stamp.keyId = other.trust.keyId;
    f.stamp.signature = b64(await other.sign(manifest(f)));
    const r = await check(f, today);
    expect(r.integrity.ok).toBe(true);
    expect(r.authenticity.ok).toBe(false);
  });
  it("the wrong kind of trust anchor never authenticates", async () => {
    expect((await verifyFile(fresh.file, today.trust)).authenticity.ok).toBe(false);
  });
});

describe("strict reading: versions, lengths, base64", () => {
  it("refuses the older version and unknown versions", async () => {
    for (const fmt of ["lock-your-own/1", "lock-your-own/3", "", undefined]) {
      const f = copy(fresh.file);
      f.format = fmt;
      const r = await check(f);
      expect(r.format.ok, String(fmt)).toBe(false);
      expect(all(r)).toEqual([false, false, false]);
    }
    expect(FORMAT).toBe("lock-your-own/2");
  });
  it("refuses wrong lengths", async () => {
    const cases = [
      (f) => (f.data.iv = b64(new Uint8Array(11))),
      (f) => (f.data.tag = b64(new Uint8Array(15))),
      (f) => (f.keyShare.kemCiphertext = b64(new Uint8Array(1088))),
      (f) => (f.stamp.signature = b64(new Uint8Array(3308))),
      (f) => (f.data.ciphertext = ""),
    ];
    for (const [i, change] of cases.entries()) {
      const f = copy(fresh.file);
      change(f);
      expect((await check(f)).format.ok, `case ${i}`).toBe(false);
    }
  });
  it("refuses bad base64 and junk, without throwing", async () => {
    for (const bad of ["@@@@", "abc", "YWJj=", "YW Jj", "YWJj\n"]) expect(() => strictB64(bad), bad).toThrow();
    const f = copy(fresh.file);
    f.data.iv = "not base64!!";
    expect((await check(f)).format.ok).toBe(false);
    for (const junk of [null, 42, "a string", [], { format: FORMAT }]) expect((await verifyFile(junk, fresh.trust)).format.ok).toBe(false);
  });
});

describe("readable keys", () => {
  it("the X-Wing key is stored as two standard PEM keys that join back into the library's key", () => {
    const ks = fresh.file.keyShare.xwingPublicKey;
    const der = (p) => strictB64(p.replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s/g, ""));
    const mk = der(ks.mlKem768), xk = der(ks.x25519);
    // OIDs: ML-KEM-768 2.16.840.1.101.3.4.4.2 and X25519 1.3.101.110
    expect(Buffer.from(mk.subarray(6, 6 + 11)).toString("hex")).toBe("0609608648016503040402"); // after a 4-byte outer header (long length) and the 2-byte algorithm header
    expect(Buffer.from(xk.subarray(4, 4 + 5)).toString("hex")).toBe("06032b656e");
    expect(Buffer.from(joinXWingPublic(spkiKey(mk), spkiKey(xk)))).toEqual(Buffer.from(fresh.values.bankPublic));
    expect(ks.note).toMatch(/X-Wing/);
  });
  it("the system's OpenSSL 3.5 names every key, when it is installed", () => {
    let version = "";
    try {
      version = execFileSync("openssl", ["version"], { encoding: "utf8" });
    } catch {
      return; // no OpenSSL on this machine: recorded as needing a person in TEST_EVIDENCE_V9.md
    }
    if (!/OpenSSL 3\.[5-9]/.test(version)) return;
    const dir = mkdtempSync(join(tmpdir(), "lyo-"));
    try {
      const keys = {
        "ML-KEM-768": fresh.file.keyShare.xwingPublicKey.mlKem768,
        X25519: fresh.file.keyShare.xwingPublicKey.x25519,
        "ML-DSA-65": fresh.file.stamp.publicKey,
        RSA: today.file.stamp.publicKey,
      };
      for (const [name, pem] of Object.entries(keys)) {
        const p = join(dir, name + ".pem");
        writeFileSync(p, pem);
        const out = execFileSync("openssl", ["pkey", "-pubin", "-in", p, "-noout", "-text"], { encoding: "utf8" });
        expect(out, name).toContain(name === "RSA" ? "Public-Key: (2048 bit)" : name);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
