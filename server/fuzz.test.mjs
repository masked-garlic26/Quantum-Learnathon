// V9 Tier 3: fuzz the wiretap's TLS parsers. Whatever bytes arrive, they
// must return a result (never throw, never loop), and a group they report must
// be a real two-byte code taken from the bytes.
import { describe, expect, it } from "vitest";
import { findKeyShare, readServerHello } from "./live.mjs";

/** A TLS 1.3 ServerHello record with a key_share extension for `group`. */
function serverHello(group, { hrr = false } = {}) {
  const random = hrr ? Buffer.from("cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c", "hex") : Buffer.alloc(32, 7);
  const keyShare = Buffer.concat([Buffer.from([0x00, 0x33]), u16(4 + 32), u16(group), u16(32), Buffer.alloc(32, 9)]);
  const versions = Buffer.from([0x00, 0x2b, 0x00, 0x02, 0x03, 0x04]);
  const exts = Buffer.concat([versions, keyShare]);
  const body = Buffer.concat([Buffer.from([0x03, 0x03]), random, Buffer.from([0x00]), Buffer.from([0x13, 0x01, 0x00]), u16(exts.length), exts]);
  const hs = Buffer.concat([Buffer.from([0x02]), u24(body.length), body]);
  return Buffer.concat([Buffer.from([0x16, 0x03, 0x03]), u16(hs.length), hs]);
}
const u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
const u24 = (n) => Buffer.from([(n >> 16) & 255, (n >> 8) & 255, n & 255]);

/** Small seeded random numbers. */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0), s / 4294967296);
}

const ok = (r) => r === null || r === undefined || r.group === null || (Number.isInteger(r.group) && r.group >= 0 && r.group <= 0xffff);

describe("the wiretap's parsers (fuzzed)", () => {
  it("read the group from a well-formed hello, and skip a HelloRetryRequest", () => {
    expect(readServerHello(serverHello(0x11ec))).toEqual({ done: true, group: 0x11ec });
    expect(findKeyShare(serverHello(0x001d))?.group).toBe(0x001d);
    const both = Buffer.concat([serverHello(0x11ec, { hrr: true }), serverHello(0x001d)]);
    expect(readServerHello(both)).toEqual({ done: true, group: 0x001d });
  });

  it("never throw on 20,000 mutated hellos (flipped, cut, stretched)", () => {
    const rand = rng(20261214);
    const base = serverHello(0x11ec);
    for (let i = 0; i < 20000; i++) {
      let b = Buffer.from(base);
      const kind = i % 4;
      if (kind === 0) for (let k = 0; k < 1 + Math.floor(rand() * 4); k++) b[Math.floor(rand() * b.length)] = Math.floor(rand() * 256);
      if (kind === 1) b = b.subarray(0, Math.floor(rand() * b.length));
      if (kind === 2) b = Buffer.concat([b, Buffer.from(Array.from({ length: Math.floor(rand() * 40) }, () => Math.floor(rand() * 256)))]);
      if (kind === 3) {
        // lengths set to their largest values
        const at = [3, 4, 6, 7, 8, 44, 45, 46, 47, 48][Math.floor(rand() * 10)];
        if (at < b.length) b[at] = 0xff;
      }
      let r1, r2;
      expect(() => (r1 = readServerHello(b)), `case ${i}`).not.toThrow();
      expect(() => (r2 = findKeyShare(b)), `case ${i}`).not.toThrow();
      expect(ok(r1) && ok(r2), `case ${i}`).toBe(true);
    }
  });

  it("never throw on 5,000 buffers of pure noise, empty or tiny", () => {
    const rand = rng(7);
    for (let i = 0; i < 5000; i++) {
      const b = Buffer.from(Array.from({ length: Math.floor(rand() * 300) }, () => Math.floor(rand() * 256)));
      if (i % 3 === 0) b[0] = 0x16; // looks like a handshake
      if (i % 5 === 0 && b.length > 5) b[5] = 0x02; // looks like a ServerHello
      expect(() => readServerHello(b)).not.toThrow();
      expect(() => findKeyShare(b)).not.toThrow();
    }
    for (const b of [Buffer.alloc(0), Buffer.from([0x16]), Buffer.from([0x16, 3, 3, 0, 0])]) {
      expect(() => readServerHello(b)).not.toThrow();
      expect(() => findKeyShare(b)).not.toThrow();
    }
  });
});

// ---- V9 Tier 3.3: fragmented records, HelloRetryRequest, other versions ----

/** The handshake bytes inside one record made by serverHello(). */
const hsOf = (record) => record.subarray(5);
/** Puts handshake bytes into records, cut at the given offsets. */
function records(hs, cuts, type = 0x16) {
  const out = [];
  let from = 0;
  for (const c of [...cuts, hs.length]) {
    out.push(Buffer.concat([Buffer.from([type, 0x03, 0x03]), u16(c - from), hs.subarray(from, c)]));
    from = c;
  }
  return Buffer.concat(out);
}
/** A ServerHello with a chosen supported_versions value (or none). */
function helloWithVersion(group, version) {
  const keyShare = Buffer.concat([Buffer.from([0x00, 0x33]), u16(4 + 32), u16(group), u16(32), Buffer.alloc(32, 9)]);
  const versions = version === null ? Buffer.alloc(0) : Buffer.concat([Buffer.from([0x00, 0x2b, 0x00, 0x02]), u16(version)]);
  const exts = Buffer.concat([versions, keyShare]);
  const body = Buffer.concat([Buffer.from([0x03, 0x03]), Buffer.alloc(32, 7), Buffer.from([0x00]), Buffer.from([0x13, 0x01, 0x00]), u16(exts.length), exts]);
  return Buffer.concat([Buffer.from([0x16, 0x03, 0x03]), u16(body.length + 4), Buffer.from([0x02]), u24(body.length), body]);
}
const CCS = Buffer.from([0x14, 0x03, 0x03, 0x00, 0x01, 0x01]);
const ALERT = Buffer.from([0x15, 0x03, 0x03, 0x00, 0x02, 0x02, 0x28]);

describe("the wiretap's parsers: records and versions (V9 3.3)", () => {
  it("reassemble a hello split across records, cut at every possible point", () => {
    const hs = hsOf(serverHello(0x11ec));
    for (let c = 1; c < hs.length; c++) {
      const b = records(hs, [c]);
      expect(readServerHello(b), `cut ${c}`).toEqual({ done: true, group: 0x11ec });
      const ks = findKeyShare(b);
      expect(ks?.group, `cut ${c}`).toBe(0x11ec);
      expect(ks.serverAt).toBe(0);
      // groupAt points at the group's first byte in the captured bytes
      expect(b[ks.groupAt], `cut ${c}`).toBe(0x11);
    }
    // one byte per record
    const tiny = records(hs, Array.from({ length: hs.length - 1 }, (_, i) => i + 1));
    expect(readServerHello(tiny)).toEqual({ done: true, group: 0x11ec });
    expect(findKeyShare(tiny)?.group).toBe(0x11ec);
  });

  it("wait while a split hello is still arriving, at every byte", () => {
    const b = records(hsOf(serverHello(0x001d)), [20, 60]);
    for (let n = 0; n < b.length; n++) expect(readServerHello(b.subarray(0, n)), `prefix ${n}`).toEqual({ done: false, group: null });
    expect(readServerHello(b)).toEqual({ done: true, group: 0x001d });
  });

  it("skip a HelloRetryRequest and the ChangeCipherSpec after it, then read the real hello", () => {
    const flight = Buffer.concat([serverHello(0x11ec, { hrr: true }), CCS, serverHello(0x001d)]);
    expect(readServerHello(flight)).toEqual({ done: true, group: 0x001d });
    expect(findKeyShare(flight)?.group).toBe(0x001d);
    // the HRR alone: still waiting
    expect(readServerHello(Buffer.concat([serverHello(0x11ec, { hrr: true }), CCS]))).toEqual({ done: false, group: null });
    // with the real hello split as well
    const split = Buffer.concat([serverHello(0x11ec, { hrr: true }), CCS, records(hsOf(serverHello(0x11ec)), [7])]);
    expect(readServerHello(split)).toEqual({ done: true, group: 0x11ec });
  });

  it("two handshake messages in one record: the hello is found either way", () => {
    const other = Buffer.from([0x08, 0x00, 0x00, 0x02, 0x00, 0x00]); // a small handshake message first
    const both = records(Buffer.concat([other, hsOf(serverHello(0x11ec))]), []);
    expect(readServerHello(both)).toEqual({ done: true, group: 0x11ec });
    expect(findKeyShare(both)?.group).toBe(0x11ec);
  });

  it("report no group for TLS 1.2 or an unknown version, and stop at an alert", () => {
    expect(readServerHello(helloWithVersion(0x11ec, 0x0304))).toEqual({ done: true, group: 0x11ec });
    expect(readServerHello(helloWithVersion(0x001d, null))).toEqual({ done: true, group: null }); // TLS 1.2: no supported_versions
    expect(findKeyShare(helloWithVersion(0x001d, null))).toBeNull();
    expect(readServerHello(helloWithVersion(0x11ec, 0x7f1c))).toEqual({ done: true, group: null }); // a draft version
    expect(findKeyShare(helloWithVersion(0x11ec, 0x7f1c))).toBeNull();
    expect(readServerHello(ALERT)).toEqual({ done: true, group: null });
    expect(readServerHello(Buffer.concat([CCS, ALERT]))).toEqual({ done: true, group: null });
  });

  it("never throw on 10,000 mutated fragmented flights", () => {
    const rand = rng(33);
    const hs = hsOf(serverHello(0x11ec));
    for (let i = 0; i < 10000; i++) {
      const cuts = [...new Set(Array.from({ length: 1 + Math.floor(rand() * 4) }, () => 1 + Math.floor(rand() * (hs.length - 1))))].sort((a, b) => a - b);
      let b = Buffer.concat([i % 3 === 0 ? Buffer.concat([serverHello(0x001d, { hrr: true }), CCS]) : Buffer.alloc(0), records(hs, cuts)]);
      const k = i % 3;
      if (k === 0) for (let j = 0; j < 3; j++) b[Math.floor(rand() * b.length)] = Math.floor(rand() * 256);
      if (k === 1) b = b.subarray(0, Math.floor(rand() * b.length));
      let r1, r2;
      expect(() => (r1 = readServerHello(b)), `case ${i}`).not.toThrow();
      expect(() => (r2 = findKeyShare(b)), `case ${i}`).not.toThrow();
      expect(ok(r1) && ok(r2), `case ${i}`).toBe(true);
      if (r2) expect(b.readUInt16BE(r2.groupAt) === r2.group || b[r2.groupAt] === r2.group >> 8, `case ${i}`).toBe(true);
    }
  });
});
