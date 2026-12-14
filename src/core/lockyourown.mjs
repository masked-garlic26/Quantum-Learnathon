// Scene 8: lock your own statement, for real, in the browser (and in Node for
// the tests). Nothing is sent anywhere and nothing is stored.
//
//   today:  X25519 key sharing -> HKDF-SHA-256 -> AES-256-GCM, stamped with RSA-PSS 2048
//   new:    X-Wing, ML-KEM-768 + X25519 (noble's ml_kem768_x25519) -> HKDF-SHA-256 -> AES-256-GCM, stamped with ML-DSA-65
//
// WebCrypto does AES-256-GCM, HKDF-SHA-256 and RSA-PSS; @noble/curves does X25519;
// @noble/post-quantum does the hybrid key sharing and ML-DSA-65.
//
// The locked file's format is "lock-your-own/2". Its labels are for people;
// the scanner (scan.mjs) reads the bytes.

import { x25519 } from "@noble/curves/ed25519.js";
import { ml_kem768_x25519 } from "@noble/post-quantum/hybrid.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

/** Version 2 (V9 2.1): a canonical signed manifest, a key ID, X-Wing keys as two PEMs. Version 1 files are refused. */
export const FORMAT = "lock-your-own/2";
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- bytes ----------

export const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
/** "a1b2c3d4…9f0e": the first 8 and last 4 hex characters. */
export const short = (u8) => {
  const h = toHex(u8);
  return h.length <= 12 ? h : `${h.slice(0, 8)}…${h.slice(-4)}`;
};
export const b64 = (u8) => {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};

/** DER length bytes. */
const derLen = (n) => (n < 0x80 ? [n] : n < 0x100 ? [0x81, n] : [0x82, n >> 8, n & 0xff]);
const der = (tag, body) => concat(new Uint8Array([tag, ...derLen(body.length)]), body);

/** The OIDs as DER (tag, length, value): what the scanner looks for. */
export const OID_DER = {
  x25519: new Uint8Array([0x06, 0x03, 0x2b, 0x65, 0x6e]), // 1.3.101.110
  rsa: new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01]), // 1.2.840.113549.1.1.1
  mlDsa65: new Uint8Array([0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x03, 0x12]), // 2.16.840.1.101.3.4.3.18
  mlKem768: new Uint8Array([0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x04, 0x02]), // 2.16.840.1.101.3.4.4.2
};

/** SubjectPublicKeyInfo: SEQUENCE { SEQUENCE { OID }, BIT STRING (no unused bits) key }. */
export const spki = (oidDer, key) => der(0x30, concat(der(0x30, oidDer), der(0x03, concat(new Uint8Array([0]), key))));
export const pem = (derBytes) => `-----BEGIN PUBLIC KEY-----\n${b64(derBytes).match(/.{1,64}/g).join("\n")}\n-----END PUBLIC KEY-----\n`;

// ---------- the statement ----------

export const MAX_ROWS = 6;
export const LIMITS = { name: 40, label: 28, amount: 9_999_999 };

/** The prefilled statement: made-up details. */
export const SAMPLE = Object.freeze({
  name: "A. Customer",
  account: "savings",
  rows: [
    { label: "Groceries", amount: 3240 },
    { label: "Rent", amount: 18000 },
    { label: "Electricity", amount: 1615 },
  ],
  opening: 70000,
});

/** Cleans what was typed: capped lengths, at most six rows, whole amounts in range. */
export function clean(s) {
  const amount = (n) => Math.max(0, Math.min(LIMITS.amount, Math.round(Number(n) || 0)));
  return {
    name: String(s.name ?? "").slice(0, LIMITS.name),
    account: s.account === "current" ? "current" : "savings",
    rows: (s.rows ?? []).slice(0, MAX_ROWS).map((r) => ({ label: String(r.label ?? "").slice(0, LIMITS.label), amount: amount(r.amount) })),
    opening: amount(s.opening ?? SAMPLE.opening),
  };
}

/** The closing balance: the opening balance less every row. */
export const closing = (s) => s.opening - s.rows.reduce((n, r) => n + r.amount, 0);

/** The text that gets locked. */
export const statementText = (s) => {
  const c = clean(s);
  return JSON.stringify({ statement: "November", customer: c.name, account: `${c.account} account`, rows: c.rows, opening: c.opening, closingBalance: closing(c) });
};

// ---------- the shared pieces ----------

const INFO = enc.encode(FORMAT);
/** HKDF-SHA-256 from a shared secret to an AES-256-GCM key. */
async function aesKey(shared) {
  const base = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: INFO }, base, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

/** AES-256-GCM: the ciphertext, a fresh 12-byte IV, and the 16-byte tamper seal (tag). */
async function seal(key, text) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const out = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, tagLength: 128 }, key, enc.encode(text)));
  return { iv, ciphertext: out.subarray(0, out.length - 16), tag: out.subarray(out.length - 16) };
}

async function unseal(key, d) {
  const plain = await subtle.decrypt({ name: "AES-GCM", iv: d.iv, tagLength: 128 }, key, concat(d.ciphertext, d.tag));
  return dec.decode(plain);
}

const RSA_PSS = { name: "RSA-PSS", saltLength: 32 };

/** The algorithm labels each kind of file must carry. They are covered by the stamp. */
export const LABELS = Object.freeze({
  today: Object.freeze({ keyShare: "X25519", data: "AES-256-GCM", stamp: "RSA-PSS 2048" }),
  new: Object.freeze({ keyShare: "X-Wing (ML-KEM-768 + X25519)", data: "AES-256-GCM", stamp: "ML-DSA-65" }),
});

/** Exact sizes, in bytes. Anything else is rejected. */
export const SIZES = Object.freeze({ iv: 12, tag: 16, x25519: 32, mlKem768: 1184, xwingPublic: 1216, xwingCiphertext: 1120, rsaSig: 256, mlDsa65Sig: 3309, mlDsa65Public: 1952, keyId: 16, maxCiphertext: 64 * 1024 });

// ---------- the bank's identity (the trust anchor) ----------

/**
 * A "demo bank" signing identity for this browser session. The private key
 * stays inside the returned object (in memory only); `trust` is what the app
 * pins: the public key, its SHA-256 fingerprint and a short key ID. A teaching
 * set-up, not a real bank's certificate system.
 * @param {"rsa-pss" | "ml-dsa-65"} kind
 */
export async function makeBankIdentity(kind) {
  let publicDer, sign;
  if (kind === "rsa-pss") {
    const k = await subtle.generateKey({ name: "RSA-PSS", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    publicDer = new Uint8Array(await subtle.exportKey("spki", k.publicKey));
    sign = async (msg) => new Uint8Array(await subtle.sign(RSA_PSS, k.privateKey, msg));
  } else if (kind === "ml-dsa-65") {
    const k = ml_dsa65.keygen();
    publicDer = spki(OID_DER.mlDsa65, k.publicKey);
    sign = async (msg) => ml_dsa65.sign(msg, k.secretKey);
  } else throw new Error(`unknown identity kind ${kind}`);
  const fingerprint = toHex(new Uint8Array(await subtle.digest("SHA-256", publicDer)));
  const trust = Object.freeze({ kind, publicDer, fingerprint, keyId: fingerprint.slice(0, SIZES.keyId) });
  return { trust, sign };
}

// ---------- the canonical manifest: exactly what the stamp covers ----------

/**
 * One fixed encoding of everything that matters in the file: the format and
 * version, the asset ID, the three algorithm labels, the IV, ciphertext and
 * tag, the key-sharing material, and the key ID. A JSON array, so the order
 * never depends on how an object was built. Fields are taken as the strings
 * stored in the file, so any change to any of them changes the manifest.
 */
export function manifest(file) {
  const ks = file.keyShare ?? {};
  const kem = ks.kemCiphertext ? ["xwing", ks.kemCiphertext, ks.xwingPublicKey?.mlKem768 ?? "", ks.xwingPublicKey?.x25519 ?? ""] : ["x25519", ks.yourPublicKey ?? "", ks.bankPublicKey ?? ""];
  const l = file.label ?? {};
  return enc.encode(JSON.stringify([file.format, file.assetId ?? "", l.keyShare ?? "", l.data ?? "", l.stamp ?? "", file.data?.iv ?? "", file.data?.ciphertext ?? "", file.data?.tag ?? "", ...kem, file.stamp?.keyId ?? ""]));
}

const assetIdFor = (s) => `statement/${clean(s).account}/november`;

// ---------- today's lock ----------

/**
 * Locks a statement the way banks do today. Returns every real value the
 * scene shows, the secrets (kept in memory only, to open it again) and the file.
 * @param {object} statement
 * @param {Awaited<ReturnType<typeof makeBankIdentity>>} [identity] the bank's RSA-PSS identity (made fresh if not given)
 */
export async function lockToday(statement, identity) {
  const id = identity ?? (await makeBankIdentity("rsa-pss"));
  if (id.trust.kind !== "rsa-pss") throw new Error("today's lock is stamped with RSA-PSS");
  const text = statementText(statement);
  // 1. ECDH (X25519): each side makes a secret and a public point.
  const you = x25519.utils.randomSecretKey();
  const bank = x25519.utils.randomSecretKey();
  const youPublic = x25519.getPublicKey(you);
  const bankPublic = x25519.getPublicKey(bank);
  const youShared = x25519.getSharedSecret(you, bankPublic);
  const bankShared = x25519.getSharedSecret(bank, youPublic);
  const key = await aesKey(youShared);
  const rawKey = new Uint8Array(await subtle.exportKey("raw", key));
  // 2. AES-256-GCM.
  const data = await seal(key, text);
  const file = {
    format: FORMAT,
    assetId: assetIdFor(statement),
    label: { ...LABELS.today },
    keyShare: { yourPublicKey: pem(spki(OID_DER.x25519, youPublic)), bankPublicKey: pem(spki(OID_DER.x25519, bankPublic)) },
    data: { cipher: "AES-256-GCM", iv: b64(data.iv), ciphertext: b64(data.ciphertext), tag: b64(data.tag) },
    stamp: { keyId: id.trust.keyId, publicKey: pem(id.trust.publicDer), signature: "" },
  };
  // 3. The bank's RSA-2048 stamp (RSA-PSS) over the canonical manifest.
  const signature = await id.sign(manifest(file));
  file.stamp.signature = b64(signature);
  const result = await verifyFile(file, id.trust);
  return {
    text,
    values: { youPublic, bankPublic, youShared, bankShared, match: toHex(youShared) === toHex(bankShared), aesKey: rawKey, ...data, signature, rsaSpki: id.trust.publicDer, verified: result.authenticity.ok },
    secrets: { you, bank },
    trust: id.trust,
    file,
  };
}

// ---------- the new lock ----------

/** The X-Wing public key is the ML-KEM-768 key followed by the X25519 key (noble's ml_kem768_x25519). */
export const splitXWingPublic = (pk) => ({ mlKem768: pk.subarray(0, SIZES.mlKem768), x25519: pk.subarray(SIZES.mlKem768) });
export const joinXWingPublic = (mlKem, x) => concat(mlKem, x);

/**
 * Relocks the same statement: X-Wing key sharing, AES-256-GCM again, an ML-DSA-65 stamp.
 * @param {object} statement
 * @param {Awaited<ReturnType<typeof makeBankIdentity>>} [identity] the bank's ML-DSA-65 identity (made fresh if not given)
 */
export async function lockNew(statement, identity) {
  const id = identity ?? (await makeBankIdentity("ml-dsa-65"));
  if (id.trust.kind !== "ml-dsa-65") throw new Error("the new lock is stamped with ML-DSA-65");
  const text = statementText(statement);
  // 1. X-Wing: the bank makes an X-Wing key; you encapsulate; the bank decapsulates. The shared secret is X-Wing's output.
  const bankKem = ml_kem768_x25519.keygen();
  const { cipherText, sharedSecret: youShared } = ml_kem768_x25519.encapsulate(bankKem.publicKey);
  const bankShared = ml_kem768_x25519.decapsulate(cipherText, bankKem.secretKey);
  const key = await aesKey(youShared);
  const rawKey = new Uint8Array(await subtle.exportKey("raw", key));
  // 2. AES-256-GCM stays.
  const data = await seal(key, text);
  const parts = splitXWingPublic(bankKem.publicKey);
  const file = {
    format: FORMAT,
    assetId: assetIdFor(statement),
    label: { ...LABELS.new },
    keyShare: {
      xwingPublicKey: {
        mlKem768: pem(spki(OID_DER.mlKem768, parts.mlKem768)),
        x25519: pem(spki(OID_DER.x25519, parts.x25519)),
        note: "Together these two keys are the bank's X-Wing key: the ML-KEM-768 key, then the X25519 key.",
      },
      kemCiphertext: b64(cipherText),
    },
    data: { cipher: "AES-256-GCM", iv: b64(data.iv), ciphertext: b64(data.ciphertext), tag: b64(data.tag) },
    stamp: { keyId: id.trust.keyId, publicKey: pem(id.trust.publicDer), signature: "" },
  };
  // 3. The bank's ML-DSA-65 stamp over the canonical manifest.
  const signature = await id.sign(manifest(file));
  file.stamp.signature = b64(signature);
  const result = await verifyFile(file, id.trust);
  return {
    text,
    values: {
      bankPublic: bankKem.publicKey,
      cipherText,
      youShared,
      bankShared,
      match: toHex(youShared) === toHex(bankShared),
      aesKey: rawKey,
      ...data,
      signature,
      dsaPublic: spkiKey(id.trust.publicDer),
      verified: result.authenticity.ok,
    },
    secrets: { bankKem: bankKem.secretKey },
    trust: id.trust,
    file,
  };
}

// ---------- reading a file strictly (never trusting labels) ----------

const pemBytes = (p) => strictB64(String(p).replace(/-----(BEGIN|END) PUBLIC KEY-----/g, "").replace(/\s/g, ""));
/** One DER header at off: where its content starts and ends. Throws on anything malformed. */
function tlvAt(der, off) {
  if (off + 2 > der.length) throw new Error("truncated DER");
  const l = der[off + 1];
  if (l < 0x80) return { start: off + 2, end: off + 2 + l };
  const n = l & 0x7f;
  if (n < 1 || n > 2) throw new Error("bad DER length");
  const len = [...der.subarray(off + 2, off + 2 + n)].reduce((x, y) => x * 256 + y, 0);
  const end = off + 2 + n + len;
  if (end > der.length) throw new Error("truncated DER");
  return { start: off + 2 + n, end };
}
/** SPKI: SEQUENCE { SEQUENCE { OID [, params] }, BIT STRING }. The OID (with its tag and length) and the key bytes. */
function readSpkiDer(der) {
  if (der[0] !== 0x30) throw new Error("not an SPKI");
  const outer = tlvAt(der, 0);
  if (outer.end !== der.length || der[outer.start] !== 0x30) throw new Error("not an SPKI");
  const alg = tlvAt(der, outer.start);
  if (der[alg.start] !== 0x06) throw new Error("no OID");
  const oid = tlvAt(der, alg.start);
  if (der[alg.end] !== 0x03) throw new Error("no BIT STRING");
  const bits = tlvAt(der, alg.end);
  if (bits.end !== outer.end || der[bits.start] !== 0) throw new Error("bad BIT STRING");
  return { oid: der.subarray(alg.start, oid.end), key: der.subarray(bits.start + 1, bits.end) };
}
/** The key bytes inside an SPKI. */
export const spkiKey = (der) => readSpkiDer(der).key;
const spkiOid = (der) => readSpkiDer(der).oid;
const sameBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Base64 that is exactly base64: the right alphabet, the right padding, nothing else. Throws otherwise. */
export function strictB64(s) {
  if (typeof s !== "string" || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error("bad base64");
  const out = unb64(s);
  if (b64(out) !== s) throw new Error("bad base64");
  return out;
}

class Reject extends Error {}
const need = (ok, why) => {
  if (!ok) throw new Reject(why);
};

/**
 * Reads a file into bytes, checking the version, every length and every key's
 * real algorithm. Labels must match the bytes. Throws Reject with a reason.
 */
function parse(file) {
  need(file && typeof file === "object", "not a locked file");
  need(file.format !== "lock-your-own/1", "an older version (lock-your-own/1): not accepted");
  need(file.format === FORMAT, `an unknown format: ${String(file.format).slice(0, 40)}`);
  need(typeof file.assetId === "string" && file.assetId.length > 0 && file.assetId.length <= 100, "no asset ID");
  const d = file.data ?? {};
  need(d.cipher === "AES-256-GCM", "the data's lock is not AES-256-GCM");
  const iv = strictB64(d.iv), ciphertext = strictB64(d.ciphertext), tag = strictB64(d.tag);
  need(iv.length === SIZES.iv, `the IV is ${iv.length} bytes, not ${SIZES.iv}`);
  need(tag.length === SIZES.tag, `the tag is ${tag.length} bytes, not ${SIZES.tag}`);
  need(ciphertext.length > 0 && ciphertext.length <= SIZES.maxCiphertext, "the ciphertext is empty or too long");
  const st = file.stamp ?? {};
  need(typeof st.keyId === "string" && /^[0-9a-f]{16}$/.test(st.keyId), "no key ID");
  const sig = strictB64(st.signature);
  const keyDer = pemBytes(st.publicKey);
  const ks = file.keyShare ?? {};
  let kind, kem;
  if (ks.kemCiphertext !== undefined) {
    kind = "new";
    need(file.label?.keyShare === LABELS.new.keyShare && file.label?.stamp === LABELS.new.stamp && file.label?.data === LABELS.new.data, "the labels don't match an X-Wing file");
    const ct = strictB64(ks.kemCiphertext);
    need(ct.length === SIZES.xwingCiphertext, `the X-Wing ciphertext is ${ct.length} bytes, not ${SIZES.xwingCiphertext}`);
    const mk = pemBytes(ks.xwingPublicKey?.mlKem768), xk = pemBytes(ks.xwingPublicKey?.x25519);
    need(sameBytes(spkiOid(mk), OID_DER.mlKem768), "the first X-Wing key is not ML-KEM-768");
    need(sameBytes(spkiOid(xk), OID_DER.x25519), "the second X-Wing key is not X25519");
    const mkKey = spkiKey(mk), xkKey = spkiKey(xk);
    need(mkKey.length === SIZES.mlKem768 && xkKey.length === SIZES.x25519, "an X-Wing key part has the wrong length");
    kem = { ct, publicKey: joinXWingPublic(mkKey, xkKey) };
    need(sameBytes(spkiOid(keyDer), OID_DER.mlDsa65) && spkiKey(keyDer).length === SIZES.mlDsa65Public, "the stamp's key is not an ML-DSA-65 key");
    need(sig.length === SIZES.mlDsa65Sig, `the stamp is ${sig.length} bytes, not ${SIZES.mlDsa65Sig}`);
  } else {
    kind = "today";
    need(file.label?.keyShare === LABELS.today.keyShare && file.label?.stamp === LABELS.today.stamp && file.label?.data === LABELS.today.data, "the labels don't match an X25519 file");
    const yk = pemBytes(ks.yourPublicKey), bk = pemBytes(ks.bankPublicKey);
    need(sameBytes(spkiOid(yk), OID_DER.x25519) && sameBytes(spkiOid(bk), OID_DER.x25519), "a key-sharing key is not X25519");
    need(spkiKey(yk).length === SIZES.x25519 && spkiKey(bk).length === SIZES.x25519, "an X25519 key has the wrong length");
    kem = { yourPublic: spkiKey(yk), bankPublic: spkiKey(bk) };
    need(sameBytes(spkiOid(keyDer), OID_DER.rsa), "the stamp's key is not an RSA key");
    need(sig.length === SIZES.rsaSig, `the stamp is ${sig.length} bytes, not ${SIZES.rsaSig}`);
  }
  return { kind, data: { iv, ciphertext, tag }, sig, keyDer, kem, keyId: st.keyId };
}

async function verifySig(kind, keyDer, sig, msg) {
  try {
    if (kind === "new") return ml_dsa65.verify(sig, msg, spkiKey(keyDer));
    const pub = await subtle.importKey("spki", keyDer, { name: "RSA-PSS", hash: "SHA-256" }, false, ["verify"]);
    return await subtle.verify(RSA_PSS, pub, sig, msg);
  } catch {
    return false;
  }
}

/**
 * Checks a file against the pinned bank (the trust anchor), and opens it if
 * the bank's secrets are given. Three separate answers, never an exception:
 *   integrity:     nothing changed since it was stamped (the stamp verifies over the manifest with the key in the file)
 *   authenticity:  stamped by the pinned bank (the key in the file is the pinned key, the key ID matches, the stamp verifies with the pinned key)
 *   decryption:    the statement opens (the key sharing gives the AES key back and the GCM seal checks)
 * @param {any} file
 * @param {{ kind: string, publicDer: Uint8Array, keyId: string }} trust
 * @param {any} [secrets]
 */
export async function verifyFile(file, trust, secrets) {
  const no = (why) => ({ ok: false, why });
  let p;
  try {
    p = parse(file);
  } catch (e) {
    const why = e instanceof Reject ? e.message : "the file could not be read";
    return { format: no(why), integrity: no(why), authenticity: no(why), decryption: no(why) };
  }
  const msg = manifest(file);
  const intact = await verifySig(p.kind, p.keyDer, p.sig, msg);
  const integrity = intact ? { ok: true, why: "nothing changed since it was stamped" } : no("the stamp doesn't match the file: something changed");
  let authenticity;
  const kindOk = trust && (p.kind === "new" ? trust.kind === "ml-dsa-65" : trust.kind === "rsa-pss");
  if (!kindOk) authenticity = no("the pinned bank uses a different kind of stamp");
  else if (!sameBytes(p.keyDer, trust.publicDer)) authenticity = no("the key in the file is not the pinned bank's key (only a claim)");
  else if (p.keyId !== trust.keyId) authenticity = no("the key ID is not the pinned bank's");
  else if (!(await verifySig(p.kind, trust.publicDer, p.sig, msg))) authenticity = no("the stamp doesn't verify with the pinned bank's key");
  else authenticity = { ok: true, why: "stamped by the pinned bank" };
  let decryption = no("not tried: the bank's secret key isn't available");
  if (secrets) {
    try {
      const shared = p.kind === "new" ? ml_kem768_x25519.decapsulate(p.kem.ct, secrets.bankKem) : x25519.getSharedSecret(secrets.bank, p.kem.yourPublic);
      const text = await unseal(await aesKey(shared), p.data);
      decryption = { ok: true, why: "the statement opens", text };
    } catch {
      decryption = no("it doesn't open: wrong key, or the locked data or its seal changed");
    }
  }
  return { format: { ok: true, why: `${FORMAT}, every length checked` }, integrity, authenticity, decryption };
}

/** Opens a locked file with the bank's secret (kept in memory from the locking). Throws if it can't. */
export async function openFile(file, secrets) {
  const p = parse(file);
  const shared = p.kind === "new" ? ml_kem768_x25519.decapsulate(p.kem.ct, secrets.bankKem) : x25519.getSharedSecret(secrets.bank, p.kem.yourPublic);
  return unseal(await aesKey(shared), p.data);
}

/** Checks the bank's stamp against the pinned bank (the trust anchor). The key inside the file is only a claim. */
export async function checkStamp(file, trust) {
  return (await verifyFile(file, trust)).authenticity.ok;
}
