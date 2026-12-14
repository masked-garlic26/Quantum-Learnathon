// Scene 8, for real: lock a statement today's way and the new way, open both,
// check both stamps, and scan both files by their bytes.
import { describe, expect, it } from "vitest";
import { SAMPLE, checkStamp, clean, closing, lockNew, lockToday, openFile, statementText, unb64, b64 } from "./lockyourown.mjs";
import { KIND, rowState, scanFile } from "./scan.mjs";

const today = await lockToday(SAMPLE);
const fresh = await lockNew(SAMPLE);
const asText = (f) => JSON.stringify(f, null, 2);
/** The same file with one byte of its ciphertext changed. */
const tampered = (f) => {
  const ct = unb64(f.data.ciphertext);
  ct[0] ^= 1;
  return { ...f, data: { ...f.data, ciphertext: b64(ct) } };
};

describe("lock your own statement", () => {
  it("works the closing balance out and caps what's typed", () => {
    expect(closing(clean(SAMPLE))).toBe(70000 - 3240 - 18000 - 1615);
    const c = clean({ name: "x".repeat(200), account: "nope", rows: Array.from({ length: 9 }, () => ({ label: "y".repeat(99), amount: -5 })) });
    expect([c.name.length, c.account, c.rows.length, c.rows[0].label.length, c.rows[0].amount]).toEqual([40, "savings", 6, 28, 0]);
  });

  it("today's lock: both sides get the same secret, and the file opens to the same statement", async () => {
    expect(today.values.match).toBe(true);
    expect(today.values.tag).toHaveLength(16);
    expect(await openFile(today.file, today.secrets)).toBe(statementText(SAMPLE));
  });

  it("the new lock: the real sizes, the same secret, the same statement", async () => {
    const v = fresh.values;
    expect([v.bankPublic.length, v.cipherText.length, v.dsaPublic.length, v.signature.length]).toEqual([1216, 1120, 1952, 3309]);
    expect(v.match).toBe(true);
    expect(await openFile(fresh.file, fresh.secrets)).toBe(statementText(SAMPLE));
  });

  it("both stamps verify, and a changed byte fails", async () => {
    expect(today.values.verified).toBe(true);
    expect(fresh.values.verified).toBe(true);
    // V9 2.1: checked against the pinned bank (the trust anchor), not the key inside the file
    expect(await checkStamp(today.file, today.trust)).toBe(true);
    expect(await checkStamp(fresh.file, fresh.trust)).toBe(true);
    expect(await checkStamp(tampered(today.file), today.trust)).toBe(false);
    expect(await checkStamp(tampered(fresh.file), fresh.trust)).toBe(false);
    await expect(openFile(tampered(today.file), today.secrets)).rejects.toThrow();
  });

  it("the scanner flags today's file: 2 weak, 1 safe, and shows the bytes it read", () => {
    const f = scanFile("my-statement.json", asText(today.file));
    expect(f.map((x) => [x.part, x.kind])).toEqual([["keyShare", KIND.weak], ["stamp", KIND.weak], ["data", KIND.safe]]);
    expect(f[0].read).toBe("06 03 2b 65 6e");
    expect(f[1].read).toBe("06 09 2a 86 48 86 f7 0d 01 01 01");
    expect(f[1].lock).toBe("RSA-2048");
    expect(rowState(f)).toBe("weak");
  });

  it("the scanner passes the new file: 3 safe or new", () => {
    const f = scanFile("my-statement-relocked.json", asText(fresh.file));
    expect(f.map((x) => [x.part, x.kind])).toEqual([["keyShare", KIND.pq], ["stamp", KIND.pq], ["data", KIND.safe]]);
    expect(f[1].read).toBe("06 09 60 86 48 01 65 03 04 03 12");
    expect(f[0].readWhat).toContain("1,120-byte");
    expect(rowState(f)).toBe("pq");
  });

  it("flags a file whose label says ML-KEM but whose bytes say X25519", () => {
    const liar = { ...today.file, label: { ...today.file.label, keyShare: "X25519 + ML-KEM-768", stamp: "ML-DSA-65" } };
    const f = scanFile("liar.json", asText(liar));
    expect(f[0].kind).toBe(KIND.weak);
    expect(f[0].detail).toContain("the bytes say X25519");
    expect(f[1].kind).toBe(KIND.weak);
  });

  it("a hybrid ciphertext of the wrong size is not trusted", () => {
    const short = { ...fresh.file, keyShare: { ...fresh.file.keyShare, kemCiphertext: b64(new Uint8Array(1088)) } };
    expect(scanFile("short.json", asText(short))[0].kind).toBe(KIND.weak);
  });
});
