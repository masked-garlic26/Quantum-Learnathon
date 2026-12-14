// The real locks behind the sample bank's encrypted files.
//
// Every file is an envelope: the data is locked with AES-256-GCM under a
// fresh data key, and that data key is itself locked ("wrapped") with a
// public-key lock. Relocking changes only the wrapping, from RSA-OAEP or
// X25519 to X-Wing (ML-KEM-768 + X25519): @noble/post-quantum's
// ml_kem768_x25519, which implements draft-connolly-cfrg-xwing-kem. X-Wing is
// not the TLS group X25519MLKEM768 (RFC 10024); see docs/CRYPTO_DESIGN.md.
// The keyLock.alg value "X25519+ML-KEM-768" is the stored format's identifier.

import crypto from "node:crypto";
import { ml_kem768_x25519 } from "@noble/post-quantum/hybrid.js";

export const FORMAT = "sample-bank-envelope/1";
export const NEW_LOCK = "X25519+ML-KEM-768";

const b64 = (u8) => Buffer.from(u8).toString("base64");
const unb64 = (s) => Buffer.from(s, "base64");

function aesSeal(key, plain, aad = "") {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return { iv: b64(iv), tag: b64(c.getAuthTag()), ciphertext: b64(ct) };
}
function aesOpen(key, box, aad = "") {
  const d = crypto.createDecipheriv("aes-256-gcm", key, unb64(box.iv));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(unb64(box.tag));
  return Buffer.concat([d.update(unb64(box.ciphertext)), d.final()]);
}
const kek = (secret, label) => Buffer.from(crypto.hkdfSync("sha256", secret, Buffer.alloc(0), `sample-bank key wrap: ${label}`, 32));

// ---------- the three ways to lock a data key ----------

const WRAP = {
  "RSA-OAEP": {
    wrap(dek, keys) {
      const wrapped = crypto.publicEncrypt({ key: keys.rsaPublic, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, dek);
      return { alg: "RSA-OAEP", keyId: "statements-rsa", wrappedKey: b64(wrapped) };
    },
    unwrap(k, keys) {
      return crypto.privateDecrypt({ key: keys.rsaPrivate, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, unb64(k.wrappedKey));
    },
  },
  X25519: {
    wrap(dek, keys) {
      const eph = crypto.generateKeyPairSync("x25519");
      const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: keys.x25519Public });
      const box = aesSeal(kek(shared, "X25519"), dek);
      const ephemeralPublicKey = eph.publicKey.export({ format: "der", type: "spki" }).subarray(-32);
      return { alg: "X25519", keyId: "backup-x25519", ephemeralPublicKey: b64(ephemeralPublicKey), ...box, wrappedKey: box.ciphertext };
    },
    unwrap(k, keys) {
      const spki = Buffer.concat([Buffer.from("302a300506032b656e032100", "hex"), unb64(k.ephemeralPublicKey)]);
      const pub = crypto.createPublicKey({ key: spki, format: "der", type: "spki" });
      const shared = crypto.diffieHellman({ privateKey: keys.x25519Private, publicKey: pub });
      return aesOpen(kek(shared, "X25519"), { iv: k.iv, tag: k.tag, ciphertext: k.wrappedKey });
    },
  },
  [NEW_LOCK]: {
    wrap(dek, keys) {
      const { cipherText, sharedSecret } = ml_kem768_x25519.encapsulate(keys.hybridPublic);
      const box = aesSeal(kek(sharedSecret, NEW_LOCK), dek);
      return { alg: NEW_LOCK, keyId: "new-lock", kemCiphertext: b64(cipherText), iv: box.iv, tag: box.tag, wrappedKey: box.ciphertext };
    },
    unwrap(k, keys) {
      const shared = ml_kem768_x25519.decapsulate(unb64(k.kemCiphertext), keys.hybridSecret);
      return aesOpen(kek(shared, NEW_LOCK), { iv: k.iv, tag: k.tag, ciphertext: k.wrappedKey });
    },
  },
  scrypt: {
    wrap(dek, keys) {
      const salt = crypto.randomBytes(16);
      const box = aesSeal(crypto.scryptSync(keys.vaultPassphrase, salt, 32), dek);
      return { alg: "scrypt", salt: b64(salt), iv: box.iv, tag: box.tag, wrappedKey: box.ciphertext };
    },
    unwrap(k, keys) {
      return aesOpen(crypto.scryptSync(keys.vaultPassphrase, unb64(k.salt), 32), { iv: k.iv, tag: k.tag, ciphertext: k.wrappedKey });
    },
  },
};

/** Locks `plain` (Buffer or string) into an envelope whose data key is wrapped with `alg`. */
export function seal(plain, alg, keys, meta = {}) {
  const dek = crypto.randomBytes(32);
  const box = aesSeal(dek, Buffer.from(plain), FORMAT);
  return { format: FORMAT, ...meta, cipher: "AES-256-GCM", data: box, keyLock: WRAP[alg].wrap(dek, keys) };
}

/** Opens an envelope with the bank's keys. Throws if anything is wrong. */
export function open(env, keys) {
  if (env.format !== FORMAT) throw new Error("Not a sample bank envelope");
  const w = WRAP[env.keyLock?.alg];
  if (!w) throw new Error(`Unknown key lock: ${env.keyLock?.alg}`);
  return aesOpen(w.unwrap(env.keyLock, keys), env.data, FORMAT);
}

/**
 * Relocks an envelope: same data key, same locked data, new key wrapping.
 * The data itself is never re-encrypted, which is how real key rotation
 * of envelope encryption works.
 */
export function rewrap(env, keys, alg = NEW_LOCK) {
  const dek = WRAP[env.keyLock.alg].unwrap(env.keyLock, keys);
  return { ...env, keyLock: WRAP[alg].wrap(dek, keys) };
}

/** Makes the hybrid key pair for the new lock. */
export function newLockKeys() {
  const { publicKey, secretKey } = ml_kem768_x25519.keygen();
  return { publicKey: b64(publicKey), secretKey: b64(secretKey) };
}

/** Loads all the bank's keys from a folder of key files. */
export function loadKeys(read) {
  const hybrid = JSON.parse(read("new-lock.json"));
  return {
    rsaPublic: crypto.createPublicKey(read("statements-rsa-key.pem")),
    rsaPrivate: crypto.createPrivateKey(read("statements-rsa-key.pem")),
    x25519Public: crypto.createPublicKey(crypto.createPrivateKey(read("backup-x25519-key.pem"))),
    x25519Private: crypto.createPrivateKey(read("backup-x25519-key.pem")),
    hybridPublic: unb64(hybrid.publicKey),
    hybridSecret: unb64(hybrid.secretKey),
    vaultPassphrase: read("vault-passphrase.txt").trim(),
  };
}
