// V9 Tier 3.5: the scanner's scope. Supported formats are listed, every file
// gets one of seven states, malformed DER is refused with bounds checks, and
// the scanner never throws.
import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { ACCEPTED, MAX_BYTES, STATE, SUPPORTED_FORMATS, fileStatus, readPem, scanFile } from "./scan.mjs";

const spki = (k) => k.publicKey.export({ type: "spki", format: "pem" });
const rsaPem = spki(crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }));
const mlkemPem = spki(crypto.generateKeyPairSync("ml-kem-768"));
const body = (pem) => pem.replace(/-----[A-Z ]+-----/g, "").replace(/\s/g, "");
const der = (pem) => Buffer.from(body(pem), "base64");
const pemOf = (buf) => `-----BEGIN PUBLIC KEY-----\n${buf.toString("base64")}\n-----END PUBLIC KEY-----\n`;

// a tiny seeded generator, so a failure can be replayed
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe("scanner scope", () => {
  it("lists its supported formats, and they match what the drop zone accepts", () => {
    expect(SUPPORTED_FORMATS.map((f) => f.ext).sort()).toEqual([...ACCEPTED].sort());
    for (const f of SUPPORTED_FORMATS) expect(f.reads.length).toBeGreaterThan(20);
  });

  it("gives each of the seven states, with a reason", () => {
    expect(fileStatus("photo.png", "x").state).toBe(STATE.unsupported);
    expect(fileStatus("Makefile", "x").state).toBe(STATE.unsupported);
    expect(fileStatus("big.js", "", MAX_BYTES + 1)).toMatchObject({ state: STATE.notScanned, why: expect.stringContaining("1,048,577 bytes") });
    expect(fileStatus("empty.js", "").state).toBe(STATE.notScanned);
    expect(fileStatus("app.js", "const a = 1; // RSA is mentioned here only\n").state).toBe(STATE.notFound);
    const vault = JSON.stringify({ format: "sample-bank-envelope/1", cipher: "AES-256-GCM", keyLock: { alg: "scrypt" } });
    expect(fileStatus("vault.json", vault).state).toBe(STATE.safe);
    expect(fileStatus("key.pem", rsaPem).state).toBe(STATE.classical);
    expect(fileStatus("kem.pem", mlkemPem).state).toBe(STATE.pq);
    const cut = der(rsaPem).subarray(0, 40);
    expect(fileStatus("bad.pem", pemOf(cut)).state).toBe(STATE.unknown);
    // "not found" never reads as safe
    expect(fileStatus("app.js", "let x = 2;\n").why).not.toMatch(/safe/i);
    for (const s of Object.values(STATE)) expect(typeof s).toBe("string");
  });

  it("a malformed envelope or Scene 8 file is unknown (before 3.5 it read as 'no lock found')", () => {
    const env = JSON.stringify({ format: "sample-bank-envelope/1", keyLock: { alg: "RSA-OAEP", wrappedKey: "%%" } });
    const own = JSON.stringify({ format: "lock-your-own/2", keyShare: { yourPublicKey: "@@" }, stamp: {}, data: {} });
    expect(fileStatus("e.json", env).state).toBe(STATE.unknown);
    expect(fileStatus("s.json", own).state).toBe(STATE.unknown);
  });

  it("an unknown algorithm OID is unknown, not classical and not safe", () => {
    const buf = Buffer.from(der(mlkemPem));
    const at = buf.indexOf(Buffer.from("608648016503040402", "hex"));
    buf[at + 8] = 0x7f; // an OID no one has assigned here
    expect(fileStatus("odd.pem", pemOf(buf)).state).toBe(STATE.unknown);
  });

  it("refuses malformed DER: lengths past the end, oversized length fields, empty input", () => {
    const good = der(rsaPem);
    const long = Buffer.from(good);
    long[1] = 0x84; // a four-byte length that claims far more than is there
    long.writeUInt32BE(0x7fffffff, 2);
    expect(() => readPem("PUBLIC KEY", long.toString("base64"))).toThrow(/DER/);
    const five = Buffer.from([0x30, 0x85, 1, 0, 0, 0, 0]);
    expect(() => readPem("PUBLIC KEY", five.toString("base64"))).toThrow(/DER/);
    expect(() => readPem("PUBLIC KEY", "")).toThrow(/DER/);
    expect(() => readPem("CERTIFICATE", Buffer.from([0x30, 0x00]).toString("base64"))).toThrow(/DER/);
  });

  it("never throws on mutated keys, envelopes and Scene 8 files (6,000 cases, seed 9)", () => {
    const r = rng(9);
    const bases = [der(rsaPem), der(mlkemPem)];
    let unknown = 0;
    for (let i = 0; i < 4000; i++) {
      const b = Buffer.from(bases[i % 2]);
      const kind = i % 4;
      let m = b;
      if (kind === 0) m = b.subarray(0, Math.floor(r() * b.length));
      else if (kind === 1) for (let j = 0; j < 4; j++) b[Math.floor(r() * b.length)] = Math.floor(r() * 256);
      else if (kind === 2) b[1 + Math.floor(r() * 4)] = 0x80 | Math.floor(r() * 8);
      else m = Buffer.concat([b, Buffer.from([Math.floor(r() * 256)])]);
      const st = fileStatus("k.pem", pemOf(m));
      expect(Object.values(STATE)).toContain(st.state);
      if (st.state === STATE.unknown) unknown++;
    }
    expect(unknown).toBeGreaterThan(500);
    const junk = () => Buffer.from(Array.from({ length: Math.floor(r() * 64) }, () => Math.floor(r() * 256))).toString("base64");
    for (let i = 0; i < 1000; i++) {
      const env = { format: "sample-bank-envelope/1", cipher: "AES-256-GCM", keyLock: { alg: ["RSA-OAEP", "X25519", "X25519+ML-KEM-768"][i % 3], wrappedKey: i % 5 ? junk() : "%%", ephemeralPublicKey: junk(), kemCiphertext: i % 7 ? junk() : 12 } };
      expect(() => scanFile("e.json", JSON.stringify(env))).not.toThrow();
    }
    for (let i = 0; i < 1000; i++) {
      const own = { format: "lock-your-own/2", keyShare: { yourPublicKey: i % 2 ? pemOf(Buffer.from(junk(), "base64")) : "@@", bankPublicKey: junk() }, stamp: { publicKey: junk(), signature: junk() }, data: { iv: junk(), tag: "!" } };
      expect(() => scanFile("s.json", JSON.stringify(own))).not.toThrow();
      expect(Array.isArray(scanFile("s.json", JSON.stringify(own)))).toBe(true);
    }
  });
});
