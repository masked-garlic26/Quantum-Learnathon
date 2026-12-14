// The scanner. Runs in the browser (dropped files) and in Node (the sample bank).
//
// It looks for locks the way a reviewer would: the algorithm inside a key or
// certificate (read from its DER bytes), the shape of an encrypted file's
// key wrapping, the API calls that make keys, and the settings that choose
// them. A word in a comment or a variable name is not a lock. Team notes and
// the vaults in the sample bank are there to prove that.

/** What each lock means for the future. */
export const KIND = Object.freeze({
  weak: "weak", // breaks with a large quantum computer (or today)
  safe: "safe", // symmetric or hash only: fine
  pq: "pq", // already on the new lock
});

// ---------- small helpers ----------

function b64(s) {
  const bin = atob(String(s).replace(/[\s-]/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");

/** Malformed DER: thrown by tlv() and caught by the callers, never shown raw. */
export class BadDer extends Error {}

/**
 * Reads one DER tag-length-value at `off`, inside `limit` (default: the
 * whole buffer). Every length is checked: nothing reads past the end.
 */
function tlv(buf, off, limit = buf.length) {
  if (!Number.isInteger(off) || off < 0 || off + 2 > limit) throw new BadDer("DER: cut short");
  const tag = buf[off];
  let len = buf[off + 1];
  let start = off + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || start + n > limit) throw new BadDer("DER: bad length");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[start + i];
    start += n;
  }
  if (start + len > limit) throw new BadDer("DER: value runs past its end");
  return { tag, start, end: start + len };
}
/** The children of a constructed DER value. */
function children(buf, node) {
  const out = [];
  for (let off = node.start; off < node.end; ) {
    const c = tlv(buf, off, node.end);
    out.push(c);
    off = c.end;
  }
  return out;
}
/** Bit length of a DER INTEGER (ignoring a leading zero byte). */
function intBits(buf, node) {
  if (node.end <= node.start) throw new BadDer("DER: empty integer");
  let s = node.start;
  while (s < node.end - 1 && buf[s] === 0) s++;
  let bits = (node.end - s) * 8;
  for (let b = buf[s]; b < 0x80 && bits > 0; b <<= 1) bits--;
  return bits;
}

const OID = {
  "2a864886f70d010101": "rsa",
  "2a8648ce3d0201": "ec",
  "2b656e": "x25519",
  "2b6570": "ed25519",
  "608648016503040401": "ml-kem-512",
  "608648016503040402": "ml-kem-768",
  "608648016503040403": "ml-kem-1024",
  "608648016503040311": "ml-dsa-44",
  "608648016503040312": "ml-dsa-65",
  "608648016503040313": "ml-dsa-87",
};
const CURVE = { "2a8648ce3d030107": "P-256", "2b81040022": "P-384", "2b81040023": "P-521" };

/** Reads an AlgorithmIdentifier + key bits, as found in a certificate or SPKI. */
function describeKey(buf, algId, keyNode) {
  const [oidNode, param] = children(buf, algId);
  if (!oidNode || !keyNode) throw new BadDer("DER: missing algorithm or key");
  const alg = OID[hex(buf.subarray(oidNode.start, oidNode.end))] ?? "unknown";
  if (alg === "rsa") {
    // BIT STRING: one byte of unused bits, then RSAPublicKey SEQUENCE { n, e }
    const seq = tlv(buf, keyNode.start + 1, keyNode.end);
    const [n] = children(buf, seq);
    if (!n) throw new BadDer("DER: RSA key without a modulus");
    return { alg, bits: intBits(buf, n) };
  }
  if (alg === "ec" && param) return { alg, curve: CURVE[hex(buf.subarray(param.start, param.end))] ?? "unknown curve" };
  return { alg };
}

/** Reads a PEM block's real algorithm from its bytes. */
export function readPem(label, body) {
  const buf = b64(body);
  const top = tlv(buf, 0);
  const parts = children(buf, top);
  const need = (...xs) => {
    if (xs.some((x) => !x)) throw new BadDer("DER: a required part is missing");
  };
  need(parts[0]);
  if (label === "CERTIFICATE") {
    const tbs = children(buf, parts[0]);
    need(tbs[0]);
    const i = tbs[0].tag === 0xa0 ? 1 : 0; // optional [0] version
    need(tbs[i + 5]);
    const spki = children(buf, tbs[i + 5]);
    return { what: "certificate", ...describeKey(buf, spki[0], spki[1]) };
  }
  if (label === "PUBLIC KEY") return { what: "public key", ...describeKey(buf, parts[0], parts[1]) };
  if (label === "RSA PUBLIC KEY") return { what: "public key", alg: "rsa", bits: intBits(buf, parts[0]) };
  if (label === "RSA PRIVATE KEY") need(parts[1]);
  if (label === "RSA PRIVATE KEY") return { what: "private key", alg: "rsa", bits: intBits(buf, parts[1]) };
  if (label === "PRIVATE KEY") {
    need(parts[1]);
    const [oidNode] = children(buf, parts[1]);
    need(oidNode);
    const alg = OID[hex(buf.subarray(oidNode.start, oidNode.end))] ?? "unknown";
    if (alg === "rsa") {
      need(parts[2]);
      const inner = tlv(buf, parts[2].start, parts[2].end);
      return { what: "private key", alg, bits: intBits(buf, children(buf, inner)[1]) };
    }
    return { what: "private key", alg };
  }
  return { what: label.toLowerCase(), alg: "unknown" };
}

function keyLock(k) {
  if (k.alg === "rsa") return { lock: `RSA-${k.bits}`, kind: KIND.weak, today: k.bits < 2048 };
  if (k.alg === "ec") return { lock: `ECDSA/ECDH ${k.curve}`, kind: KIND.weak };
  if (k.alg === "x25519") return { lock: "X25519", kind: KIND.weak };
  if (k.alg === "ed25519") return { lock: "Ed25519", kind: KIND.weak };
  if (k.alg.startsWith("ml-")) return { lock: k.alg.toUpperCase(), kind: KIND.pq };
  return { lock: "unknown key", kind: KIND.weak, unknown: true };
}

// ---------- comments: blank them, keep the line numbers ----------

const LANG = {
  js: "c", mjs: "c", cjs: "c", ts: "c", java: "c", kt: "c", go: "c", cs: "c",
  py: "hash", yaml: "hash", yml: "hash", conf: "hash", sh: "hash", rb: "hash", toml: "hash",
};

/** Replaces comments with spaces, keeping strings and line numbers. */
export function stripComments(text, style) {
  let out = "";
  let i = 0;
  let quote = null;
  while (i < text.length) {
    const c = text[i];
    if (quote) {
      out += c;
      if (c === "\\") {
        out += text[i + 1] ?? "";
        i += 2;
        continue;
      }
      if (c === quote || c === "\n") quote = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || (c === "`" && style === "c")) {
      quote = c;
      out += c;
      i++;
      continue;
    }
    if (style === "c" && c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") (out += " "), i++;
      continue;
    }
    if (style === "c" && c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      for (; i < stop; i++) out += text[i] === "\n" ? "\n" : " ";
      continue;
    }
    if (style === "hash" && c === "#") {
      while (i < text.length && text[i] !== "\n") (out += " "), i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// ---------- rules for code and settings ----------

// Each rule is an API call or a setting, never a bare word.
const CODE_RULES = [
  // JavaScript / Node
  { re: /generateKeyPair(?:Sync)?\(\s*["'`]rsa(?:-pss)?["'`]/, lock: "RSA", detail: "crypto.generateKeyPair('rsa')" },
  { re: /\b(?:publicEncrypt|privateDecrypt)\s*\(/, lock: "RSA", detail: "crypto.publicEncrypt / privateDecrypt (RSA encryption)" },
  { re: /createECDH\s*\(/, lock: "ECDH", detail: "crypto.createECDH (elliptic-curve key sharing)" },
  { re: /generateKeyPair(?:Sync)?\(\s*["'`](ec|x25519|x448|ed25519|dsa|dh)["'`]/, lock: (m) => m[1].toUpperCase(), detail: (m) => `crypto.generateKeyPair('${m[1]}')` },
  { re: /\bdiffieHellman\s*\(/, lock: "ECDH", detail: "crypto.diffieHellman (classical key sharing)" },
  // Python (cryptography, PyJWT)
  { re: /\brsa\.generate_private_key\s*\(/, lock: "RSA", detail: "rsa.generate_private_key()" },
  { re: /\bec\.ECDH\s*\(\s*\)/, lock: "ECDH", detail: "private_key.exchange(ec.ECDH(), …)" },
  { re: /\bec\.generate_private_key\s*\(/, lock: "ECDH", detail: "ec.generate_private_key()" },
  { re: /\bX25519PrivateKey\.generate\s*\(/, lock: "X25519", detail: "X25519PrivateKey.generate()" },
  { re: /\bpadding\.OAEP\s*\(/, lock: "RSA", detail: "RSA-OAEP encryption" },
  // Java
  { re: /KeyPairGenerator\.getInstance\(\s*"(RSA|EC|DSA|DH)"/, lock: (m) => m[1], detail: (m) => `KeyPairGenerator.getInstance("${m[1]}")` },
  { re: /Cipher\.getInstance\(\s*"RSA/, lock: "RSA", detail: 'Cipher.getInstance("RSA/…")' },
  { re: /KeyAgreement\.getInstance\(\s*"(ECDH|DH|X25519)"/, lock: (m) => m[1], detail: (m) => `KeyAgreement.getInstance("${m[1]}")` },
  // Tokens and signatures, in code or settings: algorithm: RS256 and friends
  { re: /\balg(?:orithm)?s?["']?\s*[:=]\s*\[?\s*["']?((?:RS|PS|ES)(?:256|384|512)|EdDSA)\b/, lock: (m) => m[1], detail: (m) => `token signing algorithm ${m[1]}` },
  // TLS settings
  { re: /\bssl_ciphers\s+["']?[^;\n]*?\b(ECDHE-RSA|RSA|DHE)\b/, lock: (m) => `${m[1]} key exchange`, detail: "ssl_ciphers allows classical key exchange" },
  { re: /\b(?:keyShare|ecdhCurve|ecdh_curve|ssl_ecdh_curve|groups|curves)["']?\s*[:=\s]\s*["']?([A-Za-z0-9:_+-]+)/, group: true },
  { re: /\bssl_certificate_key\b|\bssl_certificate\b/, ignore: true },
];

/** A key-sharing setting: weak unless it names an ML-KEM group. */
function groupFinding(value) {
  const v = value.toUpperCase();
  // A TLS setting names a TLS group: X25519MLKEM768 (RFC 10024), not the file envelopes' X-Wing.
  if (/X25519MLKEM768/.test(v.replace(/[^A-Z0-9]/g, ""))) return { lock: TLS_HYBRID, kind: KIND.pq };
  if (/MLKEM|ML-KEM|KYBER/.test(v)) return { lock: `Key sharing: ${value} (not the standard hybrid group)`, kind: KIND.weak };
  const only = v.split(/[:,]/).filter(Boolean).join(", ");
  return { lock: `Key sharing: ${only} only`, kind: KIND.weak };
}

function scanCode(text, style) {
  const clean = style ? stripComments(text, style) : text;
  const lines = clean.split("\n");
  const found = [];
  lines.forEach((line, i) => {
    for (const rule of CODE_RULES) {
      const m = line.match(rule.re);
      if (!m || rule.ignore) continue;
      if (rule.group) {
        const g = groupFinding(m[1]);
        found.push({ ...g, line: i + 1, detail: `key-sharing setting "${m[1]}"` });
        continue;
      }
      const lock = typeof rule.lock === "function" ? rule.lock(m) : rule.lock;
      const detail = typeof rule.detail === "function" ? rule.detail(m) : rule.detail;
      found.push({ lock, kind: KIND.weak, line: i + 1, detail });
    }
  });
  // One finding per lock per line is plenty.
  const seen = new Set();
  return found.filter((f) => {
    const k = `${f.line}:${f.lock}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------- encrypted files (the sample bank's envelope format) ----------

/** The file envelopes' hybrid KEM: X-Wing, from @noble/post-quantum's ml_kem768_x25519. */
export const XWING = "X-Wing (ML-KEM-768 + X25519)";
/** The TLS 1.3 hybrid group, read from a ServerHello or named in a TLS setting. */
export const TLS_HYBRID = "X25519MLKEM768";

/** Byte sizes that prove what a wrapped key really is. */
export const XWING_CT = 1120; // X-Wing ciphertext: ML-KEM-768 ciphertext (1088) + X25519 ephemeral public key (32)

function scanEnvelope(env) {
  const data = env.cipher ? `${env.cipher}` : "unknown cipher";
  const k = env.keyLock ?? {};
  if (k.alg === "RSA-OAEP") {
    const bits = b64(k.wrappedKey).length * 8;
    return [{ lock: `AES key locked with RSA-${bits}`, kind: KIND.weak, detail: `${data}, but its key is locked with RSA-${bits} (the wrapped key is ${bits / 8} bytes)`, today: bits < 2048 }];
  }
  if (k.alg === "X25519") {
    const ok = b64(k.ephemeralPublicKey).length === 32;
    return [{ lock: "Key sharing: X25519 only", kind: KIND.weak, detail: `${data}; its key is shared with X25519 alone${ok ? " (32-byte ephemeral key)" : ""}. Safe from today's computers, not from a quantum one.` }];
  }
  if (k.alg === "X25519+ML-KEM-768") {
    const n = b64(k.kemCiphertext).length;
    if (n === XWING_CT) return [{ lock: XWING, kind: KIND.pq, detail: `${data}; its key is wrapped with X-Wing, the ML-KEM-768 + X25519 hybrid KEM (${n}-byte ciphertext)` }];
    return [{ lock: "unrecognised key wrap", kind: KIND.weak, detail: `Says ML-KEM, but the ciphertext is ${n} bytes, not ${XWING_CT}` }];
  }
  if (k.alg === "scrypt") return [{ lock: "AES-256", kind: KIND.safe, detail: `${data}, key from a passphrase (scrypt). No public-key lock to break.` }];
  return [{ lock: "unknown key lock", kind: KIND.weak, unknown: true, detail: `keyLock.alg = ${k.alg}` }];
}

// ---------- a statement locked in Scene 8 ("lock-your-own/1" or "/2") ----------

const spaced = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join(" ");
const ML_DSA_65_SIG = 3309;

/** Reads one SPKI PEM: its algorithm OID (as DER bytes) and its key's length. */
function readSpki(pemText) {
  const body = String(pemText).replace(/-----[A-Z ]+-----/g, "");
  const buf = b64(body);
  const [alg, key] = children(buf, tlv(buf, 0));
  if (!alg || !key) throw new BadDer("DER: not a public key");
  const [oid] = children(buf, alg);
  if (!oid) throw new BadDer("DER: no algorithm");
  const k = describeKey(buf, alg, key);
  return { ...k, oidDer: buf.subarray(oid.start - 2, oid.end), keyBytes: key.end - key.start - 1 };
}

/**
 * Scans a "lock-your-own/1" file by its bytes. The labels are ignored: a file
 * whose label says ML-KEM but whose keys are X25519 is weak.
 * Each finding says which bytes it read (`read`, spaced hex) and what they are (`readWhat`).
 */
function scanLockYourOwn(f) {
  const out = [];
  const label = f.label ?? {};
  // 1. How the key was shared.
  const ks = f.keyShare ?? {};
  if (ks.kemCiphertext) {
    const ct = b64(ks.kemCiphertext);
    if (ct.length === XWING_CT)
      out.push({ part: "keyShare", lock: XWING, kind: KIND.pq, detail: "Key shared with X-Wing (ML-KEM-768 + X25519) → no known practical quantum attack on the ML-KEM part.", read: `${spaced(ct.subarray(0, 8))} …`, readWhat: `a ${ct.length.toLocaleString("en-US")}-byte X-Wing ciphertext` });
    else out.push({ part: "keyShare", lock: "unrecognised key sharing", kind: KIND.weak, detail: `Says ML-KEM, but the ciphertext is ${ct.length} bytes, not ${XWING_CT}.`, read: spaced(ct.subarray(0, 8)), readWhat: `${ct.length} bytes` });
  } else {
    const keys = [ks.yourPublicKey, ks.bankPublicKey].filter(Boolean).map(readSpki);
    const k = keys[0];
    if (k && keys.every((x) => x.alg === "x25519")) {
      const lie = /ML-KEM/i.test(label.keyShare ?? "") ? ` The label says "${label.keyShare}"; the bytes say X25519.` : "";
      out.push({ part: "keyShare", lock: "X25519", kind: KIND.weak, detail: `Key shared with X25519 → Shor can recover the key.${lie}`, read: spaced(k.oidDer), readWhat: "the X25519 OID, 1.3.101.110" });
    } else out.push({ part: "keyShare", lock: "unknown key sharing", kind: KIND.weak, detail: "No key the scanner can read.", read: "", readWhat: "" });
  }
  // 2. The stamp.
  const st = f.stamp ?? {};
  try {
    const k = readSpki(st.publicKey);
    const sig = b64(st.signature ?? "");
    if (k.alg === "rsa") out.push({ part: "stamp", lock: `RSA-${k.bits}`, kind: KIND.weak, today: k.bits < 2048, detail: `Stamp made with RSA-${k.bits} → Shor can forge it.`, read: spaced(k.oidDer), readWhat: `the RSA OID, 1.2.840.113549.1.1.1 (and a ${sig.length}-byte stamp)` });
    else if (k.alg === "ml-dsa-65" && sig.length === ML_DSA_65_SIG)
      out.push({ part: "stamp", lock: "ML-DSA-65", kind: KIND.pq, detail: "Stamp made with ML-DSA-65 → Shor doesn't apply; no known practical quantum attack on it.", read: spaced(k.oidDer), readWhat: `the ML-DSA-65 OID, 2.16.840.1.101.3.4.3.18 (a ${k.keyBytes.toLocaleString("en-US")}-byte key, a ${sig.length.toLocaleString("en-US")}-byte stamp)` });
    else out.push({ part: "stamp", lock: k.alg, kind: keyLock(k).kind === KIND.pq ? KIND.weak : keyLock(k).kind, detail: `A ${k.alg} key with a ${sig.length}-byte stamp: not a combination the scanner trusts.`, read: spaced(k.oidDer), readWhat: k.alg });
  } catch {
    out.push({ part: "stamp", lock: "unreadable stamp", kind: KIND.weak, detail: "The stamp's key could not be read.", read: "", readWhat: "" });
  }
  // 3. The data.
  const d = f.data ?? {};
  const iv = b64(d.iv ?? ""), tag = b64(d.tag ?? "");
  if (d.cipher === "AES-256-GCM" && iv.length === 12 && tag.length === 16)
    out.push({ part: "data", lock: "AES-256", kind: KIND.safe, detail: "Data locked with AES-256 → Shor doesn't apply. Grover only weakens it, and AES-256 keeps a large margin.", read: `${spaced(tag.subarray(0, 8))} …`, readWhat: "the 16-byte tamper seal (GCM tag)" });
  else out.push({ part: "data", lock: "unknown data lock", kind: KIND.weak, detail: "The data's lock could not be confirmed.", read: "", readWhat: "" });
  return out;
}

// ---------- one file ----------

export const ACCEPTED = [".py", ".js", ".java", ".yaml", ".conf", ".json", ".pem"];
export const MAX_BYTES = 1024 * 1024;

/**
 * Scans one file. Returns its findings: { lock, kind, line?, detail, today? }.
 * Nothing found is not the same as safe: it means no lock was found.
 */
export function scanFile(path, text) {
  try {
    return scanFileInner(path, String(text ?? ""));
  } catch {
    // Malformed input (bad DER, bad base64, odd JSON): reported, never thrown.
    return [{ lock: "unreadable file", kind: KIND.weak, unknown: true, detail: "Part of this file could not be read, so the scanner cannot say what lock it uses." }];
  }
}

function scanFileInner(path, text) {
  const ext = (path.match(/\.[^./\\]+$/)?.[0] ?? "").slice(1).toLowerCase();
  const findings = [];

  // A statement locked in Scene 8 carries its keys inside JSON strings: read it whole, first.
  if (ext === "json" && /"lock-your-own\/[12]"/.test(text)) {
    try {
      const obj = JSON.parse(text);
      // The scanner reads both versions' bytes; only verification (lockyourown.mjs) refuses version 1.
      if (obj?.format === "lock-your-own/1" || obj?.format === "lock-your-own/2") return scanLockYourOwn(obj);
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      /* not that format after all */
    }
  }

  // Keys and certificates, by their bytes.
  const pemRe = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/g;
  for (let m; (m = pemRe.exec(text)); ) {
    const line = text.slice(0, m.index).split("\n").length;
    try {
      const k = readPem(m[1], m[2]);
      const l = keyLock(k);
      const size = k.bits ? `, ${k.bits}-bit` : k.curve ? `, ${k.curve}` : "";
      findings.push({ ...l, ...(line > 1 ? { line } : {}), detail: `${k.what}: ${k.alg}${size} (read from its bytes)` });
    } catch {
      findings.push({ lock: "unreadable key", kind: KIND.weak, unknown: true, line, detail: `A ${m[1].toLowerCase()} block that could not be read` });
    }
  }
  if (findings.length) return findings;

  if (ext === "json") {
    try {
      const obj = JSON.parse(text);
      if (obj && obj.format === "sample-bank-envelope/1") return scanEnvelope(obj);
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      /* not JSON after all: scan it as text */
    }
    return scanCode(text, null);
  }
  return scanCode(text, LANG[ext] ?? null);
}

// ---------- scope: what the scanner reads, and what each result means ----------

/** The formats the scanner reads. Anything else is "unsupported", never "safe". */
export const SUPPORTED_FORMATS = Object.freeze([
  { ext: ".pem", reads: "PEM certificates, public keys and private keys: the algorithm and size from the DER bytes" },
  { ext: ".json", reads: 'The sample bank\'s envelopes ("sample-bank-envelope/1"), Scene 8 files ("lock-your-own/1" and "/2"), PEM blocks inside JSON, and key settings' },
  { ext: ".js", reads: "Node crypto calls (generateKeyPair, publicEncrypt, createECDH, diffieHellman) and key settings; comments are ignored" },
  { ext: ".py", reads: "cryptography and PyJWT calls (rsa/ec key generation, OAEP, X25519) and token algorithms; comments are ignored" },
  { ext: ".java", reads: "KeyPairGenerator, Cipher and KeyAgreement calls; comments are ignored" },
  { ext: ".yaml", reads: "Token signing algorithms (RS256, ES256, …) and TLS key-sharing groups" },
  { ext: ".conf", reads: "TLS settings: ssl_ciphers and key-sharing groups" },
]);

/** The states a scanned file can be in. */
export const STATE = Object.freeze({
  notFound: "not found", // read, and no lock of a supported kind was found
  notScanned: "not scanned", // too large, or empty
  unsupported: "unsupported", // a format the scanner does not read
  safe: "safe under the rule checked", // symmetric or hash only, under this scanner's rules
  classical: "classical-vulnerable", // RSA, elliptic curves, X25519: Shor applies
  pq: "PQ-capable", // ML-KEM, ML-DSA, X-Wing, X25519MLKEM768
  unknown: "unknown", // something lock-like that could not be read
});

/** Plain words for each state. "Not found" is never "safe". */
export const STATE_WORDS = Object.freeze({
  [STATE.notFound]: NOT_FOUND_WORDS(),
  [STATE.notScanned]: "Not scanned",
  [STATE.unsupported]: "Not a format this scanner reads",
  [STATE.safe]: "Safe under the rule checked (symmetric only)",
  [STATE.classical]: "Uses a classical public-key lock",
  [STATE.pq]: "Uses a post-quantum lock",
  [STATE.unknown]: "Could not be read",
});
function NOT_FOUND_WORDS() {
  return "No lock found in this file (only supported formats are checked)";
}

/**
 * One file's state, with the reason. Checks the format and the size before
 * reading anything. `size`: the file's byte size, if known (defaults to the text's).
 */
export function fileStatus(path, text, size) {
  const ext = (String(path).match(/\.[^./\\]+$/)?.[0] ?? "").toLowerCase();
  if (!SUPPORTED_FORMATS.some((f) => f.ext === ext))
    return { state: STATE.unsupported, why: `${ext || "no extension"}: supported formats are ${SUPPORTED_FORMATS.map((f) => f.ext).join(" ")}`, findings: [] };
  const bytes = size ?? new TextEncoder().encode(String(text ?? "")).length;
  if (bytes > MAX_BYTES) return { state: STATE.notScanned, why: `${bytes.toLocaleString("en-US")} bytes, over the ${MAX_BYTES.toLocaleString("en-US")}-byte limit`, findings: [] };
  if (bytes === 0) return { state: STATE.notScanned, why: "The file is empty", findings: [] };
  const findings = scanFile(path, text);
  const known = findings.filter((f) => !f.unknown);
  let state;
  if (known.some((f) => f.kind === KIND.weak)) state = STATE.classical;
  else if (findings.some((f) => f.unknown)) state = STATE.unknown;
  else if (known.some((f) => f.kind === KIND.pq)) state = STATE.pq;
  else if (known.some((f) => f.kind === KIND.safe)) state = STATE.safe;
  else state = STATE.notFound;
  return { state, why: STATE_WORDS[state], findings };
}

// ---------- the sample bank: eleven rows ----------

/** The bank's eleven rows, in order. `what`: what it is, in plain words. `fix`: relocked by the app, or left to the team. */
export const ROWS = Object.freeze([
  { id: "statements", name: "Customer statements", what: "6 customer statements: monthly statements, stored as locked files", files: (p) => p.startsWith("statements/"), weak: "Could be read in the future", fix: "relock", scene: "collector" },
  { id: "backup", name: "November backup", what: "November backup: a copy of every balance", files: (p) => p === "backup/backup-november.json", weak: "Looks safe. It isn't.", fix: "relock", scene: "listener" },
  { id: "website", name: "Website connection", what: "Website: what customers connect to", files: (p) => p === "website/settings.json", weak: "Visits could be recorded and read later", fix: "relock", scene: "collector" },
  { id: "certificate", name: "Website certificate", what: "Website certificate: proves the website is the bank's", files: (p) => p === "website/certificate.pem", weak: "Could be faked in the future", fix: "team", scene: "listener" },
  { id: "payments", name: "Payment code", what: "Payment code: sends card payments to the processor", files: (p) => p === "code/payments.js", weak: "Payment code uses a weak lock", fix: "team", scene: "lock" },
  { id: "login", name: "Login code", what: "Login code: signs customers in from the mobile app", files: (p) => p === "code/login.py", weak: "Login sessions use a weak lock", fix: "team", scene: "listener" },
  { id: "tokens", name: "Login tokens", what: "Login tokens: tell the bank's other services who is signed in", files: (p) => p === "config/login-tokens.yaml", weak: "Logins could be faked in the future", fix: "team", scene: "listener" },
  { id: "vendor", name: "Vendor's key", what: "Vendor's key: a key another company gave the bank", files: (p) => p === "vendor/vendor-key.pem", weak: "Weak even today", fix: "team", scene: "lock" },
  { id: "vault", name: "Vault archive", what: "Vault archive: old records, locked with a password", files: (p) => p === "vault/vault-archive.json", fix: "none", scene: null },
  { id: "notes", name: "Team notes", what: "Team notes: the developers' notes and comments", files: (p) => p === "notes/team-notes.js", fix: "none", scene: null },
  { id: "newVault", name: "New vault", what: "New vault: records already on the new lock", files: (p) => p === "vault/new-vault.json", fix: "none", scene: "noise" },
]);

/** The relock groups the app may change, in order (section 9). */
export const RELOCK_GROUPS = Object.freeze(["statements", "backup/backup-november.json", "website/settings.json"]);

/** A row's state from its findings: weak, safe, pq (already new), or none (no lock found). */
export function rowState(findings) {
  if (findings.some((f) => f.kind === KIND.weak)) return "weak";
  if (findings.some((f) => f.kind === KIND.pq)) return "pq";
  if (findings.some((f) => f.kind === KIND.safe)) return "safe";
  return "none";
}

/** What "nothing found" means. Never "safe": the scanner only reads the formats it supports. */
export const NOT_FOUND = "No lock found in this file (only supported formats are checked)";

/** Plain words for a row, from its state. */
export function plainWords(row, state) {
  if (state === "weak") return row.weak;
  if (state === "pq") return "Already on the new lock";
  if (state === "safe") return "No public-key lock (symmetric only)";
  return NOT_FOUND;
}

/**
 * Scans the whole bank. `files`: [{ path, text }] with paths relative to the
 * bank (forward slashes). Returns { items } in row order.
 */
export function scanBank(files) {
  const items = ROWS.map((row) => {
    const mine = files.filter((f) => row.files(f.path));
    const perFile = mine.map((f) => ({ path: f.path, findings: scanFile(f.path, f.text) }));
    const findings = perFile.flatMap((f) => f.findings.map((x) => ({ ...x, path: f.path })));
    const state = rowState(findings);
    const weakOnes = findings.filter((f) => f.kind === KIND.weak);
    const shown = weakOnes.length ? weakOnes : findings;
    const locks = [...new Set(shown.map((f) => f.lock))];
    return {
      id: row.id,
      name: mine.length > 1 ? `${row.name} (${mine.length} files)` : row.name,
      files: mine.map((f) => f.path),
      state,
      lock: locks.join(", ") || (state === "none" ? "none" : ""),
      line: shown.length === 1 ? shown[0].line ?? null : null,
      plain: plainWords(row, state),
      fix: row.fix,
      scene: row.scene,
      findings,
    };
  });
  return { items };
}
