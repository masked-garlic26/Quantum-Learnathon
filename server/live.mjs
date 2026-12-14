// The live sample bank: its HTTPS website (8543), the wiretap in front of it
// (8544), and the visitors. Everything on 127.0.0.1 only.
//
// The wiretap is the Collector. It passes bytes through untouched, keeps a
// copy of every visit, and reads the lock in use from the server's TLS hello:
// the key_share group, in plain bytes on the wire. Nothing else tells the
// screen what colour a sheet is.

import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";
import { bankResponse } from "./bank-page.mjs";
import { NEW_TLS, OLD_TLS } from "./bank-server.mjs";
import { CATEGORY, classifyGroup, isHybridPq } from "../src/core/tlsgroups.mjs";

export const HOST = "127.0.0.1";
export const BANK_PORT = 8543;
export const TAP_PORT = 8544;
export const VISIT_EVERY = 700;

const HRR_RANDOM = "cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c";

/**
 * Reads one ServerHello body (after its 4-byte handshake header), checking
 * every length against the bytes really there (V9 Tier 3, fuzzed in
 * fuzz.test.mjs). Returns { hrr, group, groupAt } with groupAt relative to
 * the body, or null if the body is malformed. Never throws.
 * @param {Buffer} body
 */
export function parseServerHello(body) {
  const u16 = (at) => (at + 2 <= body.length ? body.readUInt16BE(at) : -1);
  if (body.length < 35) return null;
  let version = u16(0); // legacy_version; supported_versions below overrides it
  const hrr = body.subarray(2, 34).toString("hex") === HRR_RANDOM;
  let p = 34;
  p += 1 + body[p]; // session id
  p += 3; // cipher suite + compression
  const extLen = u16(p);
  if (extLen < 0) return null;
  const extEnd = p + 2 + extLen;
  if (extEnd > body.length) return null;
  p += 2;
  let group = null, groupAt = null;
  while (p + 4 <= extEnd) {
    const et = u16(p);
    const el = u16(p + 2);
    if (p + 4 + el > extEnd) return null;
    if (et === 0x0033) {
      if (el < 2) return null;
      group = u16(p + 4);
      groupAt = p + 4;
    }
    if (et === 0x002b) {
      if (el !== 2) return null;
      version = u16(p + 4);
    }
    p += 4 + el;
  }
  return { hrr, group, groupAt, version };
}

const TLS13 = 0x0304;
/** Handshake bytes kept while reassembling one connection: far more than any hello needs. */
const MAX_HANDSHAKE = 1 << 16;

/**
 * Walks TLS records from the start of `buf`, reassembling handshake messages
 * that are split across records (or several in one record). Calls
 * `visit(type, body, at, record)` for each whole message; `at(i)` maps an
 * offset in `body` back to `buf`, and `record` is where the record holding
 * the message's first byte starts. ChangeCipherSpec records (sent after a
 * HelloRetryRequest in compatibility mode) are skipped. Stops at the first
 * other record type. Returns { stop: "found", value } when `visit` returns a
 * value, "other" for a non-handshake record or too much handshake, "more"
 * when it needs more bytes. Every length is checked; never throws.
 */
function walkHandshake(buf, visit) {
  const hs = [];
  const map = [];
  const rec = [];
  let off = 0;
  let h = 0;
  while (off + 5 <= buf.length) {
    const type = buf[off];
    const len = buf.readUInt16BE(off + 3);
    if (off + 5 + len > buf.length) return { stop: "more" };
    if (type === 0x16) {
      if (hs.length + len > MAX_HANDSHAKE) return { stop: "other" };
      for (let i = off + 5; i < off + 5 + len; i++) {
        hs.push(buf[i]);
        map.push(i);
        rec.push(off);
      }
    } else if (type !== 0x14) return { stop: "other" };
    off += 5 + len;
    while (h + 4 <= hs.length) {
      const mlen = (hs[h + 1] << 16) | (hs[h + 2] << 8) | hs[h + 3];
      if (h + 4 + mlen > hs.length) break;
      const base = h + 4;
      const value = visit(hs[h], Buffer.from(hs.slice(base, base + mlen)), (i) => map[base + i], rec[h]);
      if (value !== undefined) return { stop: "found", value };
      h = base + mlen;
    }
  }
  return { stop: "more" };
}

/**
 * Reads the key-sharing group from the server's side of a TLS 1.3 handshake.
 * Returns { done, group } where group is the wire code, or null if not seen.
 * Skips a HelloRetryRequest and waits for the real ServerHello.
 */
export function readServerHello(buf) {
  const r = walkHandshake(buf, (type, body) => {
    if (type !== 2) return undefined;
    const hello = parseServerHello(body);
    if (!hello) return { group: null }; // malformed: give up on this visit, never crash
    if (hello.hrr) return undefined; // a HelloRetryRequest: wait for the real ServerHello
    return { group: hello.version === TLS13 ? hello.group : null }; // TLS 1.2 or unknown versions have no group here
  });
  if (r.stop === "found") return { done: true, group: r.value.group };
  if (r.stop === "other") return { done: true, group: null }; // past the hello without one
  return { done: false, group: null };
}

/**
 * Only X25519MLKEM768 (0x11ec, RFC 10024) counts as the new lock. Standalone
 * ML-KEM (0x0201) and the old Kyber draft (0x6399) are their own categories;
 * an unknown code is never counted as safe. See src/core/tlsgroups.mjs.
 */
export const isNewGroup = isHybridPq;

/** Zero counts for every category. */
export const emptyCounts = () => Object.fromEntries(Object.values(CATEGORY).map((c) => [c, 0]));

/**
 * Finds the server's hello in a whole captured visit (the client's bytes come
 * first, then the server's) and the two key-share bytes inside it.
 * Returns { group, serverAt, groupAt } with byte offsets, or null.
 */
export function findKeyShare(buf) {
  const r = walkHandshake(buf, (type, body, at, record) => {
    if (type !== 2) return undefined;
    const hello = parseServerHello(body);
    if (!hello) return null;
    if (hello.hrr) return undefined;
    if (hello.version !== TLS13 || hello.group === null) return null;
    return { group: hello.group, serverAt: record, groupAt: at(hello.groupAt) };
  });
  return r.stop === "found" ? r.value : null;
}

/** Bytes shown of one copy, opened up: 64, ending a little after the key share. */
const DUMP = 64;

/**
 * The Collector's copies, read from the real files: the newest few, and the
 * newest one opened up. Sizes and locks come from the bytes, nothing else.
 */
export function readCopies(dir, latest = 5) {
  if (!fs.existsSync(dir)) return { latest: [], newest: null };
  const names = fs.readdirSync(dir).filter((f) => /^visit-\d+\.bin$/.test(f)).sort().reverse();
  const out = [];
  let newest = null;
  for (const name of names) {
    if (out.length >= latest) break;
    const file = path.join(dir, name);
    let buf;
    try {
      buf = fs.readFileSync(file);
    } catch {
      continue; // removed while reading
    }
    const ks = findKeyShare(buf);
    if (!ks) continue; // still being written, or not a TLS 1.3 visit
    const id = Number(name.match(/\d+/)[0]);
    out.push({ id, bytes: buf.length, at: fs.statSync(file).mtimeMs, group: ks.group, lock: groupName(ks.group), category: classifyGroup(ks.group).category });
    if (!newest) {
      const start = Math.max(ks.serverAt, ks.groupAt + 18 - DUMP);
      const bytes = buf.subarray(start, start + DUMP);
      newest = { id, bytes: buf.length, lock: groupName(ks.group), group: ks.group, category: classifyGroup(ks.group).category, start, hex: bytes.toString("hex"), groupIndex: ks.groupAt - start, rest: buf.length - start - bytes.length };
    }
  }
  return { latest: out, newest };
}

export const groupName = (code) => classifyGroup(code).name;

/** Can this Node offer the new lock in TLS? */
export function supportsNewLock() {
  try {
    tls.createSecureContext({ ecdhCurve: NEW_TLS, minVersion: "TLSv1.3" });
    return true;
  } catch {
    return false;
  }
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, HOST, () => {
      server.off("error", reject);
      resolve();
    });
  });
}

/**
 * Starts the bank, the wiretap and (on demand) the visitors.
 * `copies`: folder for the Collector's copies.
 */
export async function startLive({ key, cert, lock = OLD_TLS, copies, bankPort = BANK_PORT, tapPort = TAP_PORT, every = VISIT_EVERY }) {
  const sockets = new Set();
  const listeners = new Set();
  let current = lock;
  let nextId = 1;
  let visitor = null;
  let stats = { visits: 0, byCategory: emptyCounts() };
  // What the visitors saw: an answer from a certificate they checked, or a refusal.
  const visitors = { answered: 0, refused: 0, lastError: null };

  const context = (l) => ({ key, cert, ecdhCurve: l, minVersion: "TLSv1.3" });

  // ---- the bank's own website ----
  const bank = https.createServer(context(current), (req, res) => {
    const { type, body } = bankResponse(req.url ?? "/");
    res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    res.end(body);
  });
  bank.on("secureConnection", (s) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });

  // ---- the wiretap: passes bytes through, copies them, reads the lock ----
  // A fresh start: his copies are this run's visits, numbered from 1, so the newest file is the newest visit.
  fs.rmSync(copies, { recursive: true, force: true });
  fs.mkdirSync(copies, { recursive: true });
  const tap = net.createServer((client) => {
    const id = nextId++;
    const upstream = net.connect(bankPort, HOST);
    const chunks = [];
    let fromServer = Buffer.alloc(0);
    let hello = { done: false, group: null };
    let bytes = 0;
    client.on("data", (d) => {
      bytes += d.length;
      chunks.push(d);
    });
    upstream.on("data", (d) => {
      bytes += d.length;
      chunks.push(d);
      if (!hello.done) {
        fromServer = Buffer.concat([fromServer, d]);
        hello = readServerHello(fromServer);
      }
    });
    client.pipe(upstream);
    upstream.pipe(client);
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      client.destroy();
      upstream.destroy();
      if (!hello.group || bytes === 0) return;
      const g = classifyGroup(hello.group);
      const visit = { id, lock: g.name, group: hello.group, category: g.category, bytes, at: Date.now() };
      stats.visits++;
      // Counted by category: only X25519MLKEM768 is the new lock; unknown groups are never counted as safe.
      stats.byCategory[g.category]++;
      // The Collector keeps a copy, as a real one would. The last 200 stay.
      fs.writeFile(path.join(copies, `visit-${String(id).padStart(6, "0")}.bin`), Buffer.concat(chunks), () => {});
      if (id > 200) fs.rm(path.join(copies, `visit-${String(id - 200).padStart(6, "0")}.bin`), { force: true }, () => {});
      listeners.forEach((l) => l(visit));
    };
    client.on("close", end);
    upstream.on("close", end);
    client.on("error", end);
    upstream.on("error", end);
  });

  await listen(bank, bankPort);
  await listen(tap, tapPort);

  // ---- the visitors: one visit every 700 ms while someone is watching ----
  const PAGES = ["/", "/statement", "/balance"];
  let n = 0;
  const visit = () => {
    // Validation stays on: the visitor trusts only the bank's own certificate, and
    // Node checks that its subjectAltName covers 127.0.0.1.
    const req = https.get({ host: HOST, port: tapPort, path: PAGES[n++ % PAGES.length], ca: cert, rejectUnauthorized: true, agent: false }, (res) => {
      visitors.answered++;
      res.resume();
    });
    req.on("error", (e) => {
      if (e.code === "ECONNRESET") return; // a lock change closes open connections on purpose
      visitors.refused++;
      visitors.lastError = e.code ?? e.message;
    });
    req.setTimeout(4000, () => req.destroy());
  };
  const runVisitors = () => {
    if (listeners.size > 0 && !visitor) {
      visit();
      visitor = setInterval(visit, every);
    } else if (listeners.size === 0 && visitor) {
      clearInterval(visitor);
      visitor = null;
    }
  };

  return {
    /** Changes the bank's lock and closes open connections, so none keep the old one. */
    setLock(l) {
      current = l;
      bank.setSecureContext(context(l));
      sockets.forEach((s) => s.destroy());
    },
    lock: () => current,
    stats: () => ({ visits: stats.visits, byCategory: { ...stats.byCategory } }),
    /** The visitors' side: answers over a validated connection, and refusals. */
    visitorResults: () => ({ ...visitors }),
    copies: () => readCopies(copies),
    /** Subscribe to visits. The visitors run only while someone is subscribed. */
    onVisit(fn) {
      listeners.add(fn);
      runVisitors();
      return () => {
        listeners.delete(fn);
        runVisitors();
      };
    },
    resetStats() {
      stats = { visits: 0, byCategory: emptyCounts() };
    },
    close() {
      if (visitor) clearInterval(visitor);
      sockets.forEach((s) => s.destroy());
      bank.close();
      tap.close();
    },
  };
}
