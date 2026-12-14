// Reset, read, open and relock the sample bank's files. The app only ever
// changes bank/live/; bank/original/ is the copy every reset starts from.

import fs from "node:fs";
import path from "node:path";
import { scanBank, scanFile, KIND } from "../src/core/scan.mjs";
import { BANK, BANK_VERSION, makeBank } from "./make-bank.mjs";
import { NEW_LOCK, loadKeys, open, rewrap } from "./relock-crypto.mjs";

export const NEW_TLS = "X25519MLKEM768";
export const OLD_TLS = "X25519";

const live = (root) => path.join(root, "live");

/** Makes the bank if it isn't there yet. */
export async function ensureBank(root = BANK) {
  const version = path.join(root, "version.txt");
  const current = fs.existsSync(version) && fs.readFileSync(version, "utf8").trim() === BANK_VERSION;
  if (!current || !fs.existsSync(path.join(root, "original")) || !fs.existsSync(path.join(root, "keys", "new-lock.json"))) await makeBank(root);
}

/** Copies bank/original/ to bank/live/, from scratch. */
export function resetBank(root = BANK) {
  fs.rmSync(live(root), { recursive: true, force: true });
  fs.cpSync(path.join(root, "original"), live(root), { recursive: true });
}

/** Every file in the live bank: [{ path, text }] with forward-slash paths. */
export function bankFiles(root = BANK) {
  const base = live(root);
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else out.push({ path: path.relative(base, full).split(path.sep).join("/"), text: fs.readFileSync(full, "utf8") });
    }
  };
  walk(base);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export const scan = (root = BANK) => scanBank(bankFiles(root));

export function bankKeys(root = BANK) {
  return loadKeys((f) => fs.readFileSync(path.join(root, "keys", f), "utf8"));
}

/** How many bytes lock the data key: the RSA-wrapped key, or the hybrid's ciphertext. */
export const wrapBytes = (env) => Buffer.from(env.keyLock.alg === NEW_LOCK ? env.keyLock.kemCiphertext : env.keyLock.wrappedKey, "base64").length;

const lockName = (env) => (env.keyLock.alg === NEW_LOCK ? "X-Wing (ML-KEM-768 + X25519)" : env.keyLock.alg === "RSA-OAEP" ? "RSA-2048" : env.keyLock.alg);

/**
 * Relocks one file in bank/live/. Backs out safely: the new file must open to
 * exactly the same contents before it replaces the old one.
 * Returns { path, before, after, inside }.
 */
export function relockFile(rel, keys, root = BANK) {
  const file = path.join(live(root), ...rel.split("/"));
  const env = JSON.parse(fs.readFileSync(file, "utf8"));
  const before = lockName(env);
  if (env.keyLock.alg === NEW_LOCK) {
    const inside = open(env, keys).toString("utf8");
    return { path: rel, before, after: before, algBefore: env.keyLock.alg, algAfter: env.keyLock.alg, inside, unchanged: true, wrapBefore: wrapBytes(env), wrapAfter: wrapBytes(env), dataBytes: Buffer.from(env.data.ciphertext, "base64").length };
  }
  const plain = open(env, keys);
  const next = rewrap(env, keys);
  const reopened = open(next, keys);
  if (!reopened.equals(plain)) throw new Error(`${rel}: the relocked file did not open to the same contents. Left as it was.`);
  // And the scanner must agree it is now on the new lock.
  const text = JSON.stringify(next, null, 2);
  if (!scanFile(rel, text).every((f) => f.kind === KIND.pq)) throw new Error(`${rel}: the scanner does not see the new lock. Left as it was.`);
  const tmp = file + ".relocking";
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
  return {
    path: rel,
    before,
    after: lockName(next),
    // the envelope's own algorithm names, as stored in the file (the report quotes these)
    algBefore: env.keyLock.alg,
    algAfter: next.keyLock.alg,
    inside: reopened.toString("utf8"),
    wrapBefore: wrapBytes(env),
    wrapAfter: wrapBytes(next),
    dataBytes: Buffer.from(env.data.ciphertext, "base64").length,
    sameData: next.data.ciphertext === env.data.ciphertext,
  };
}

/** Changes the website's key-sharing setting to the new lock. The live server is switched by the caller. */
export function relockWebsite(root = BANK) {
  const file = path.join(live(root), "website", "settings.json");
  const text = fs.readFileSync(file, "utf8");
  const next = text.replace(/"keyShare":\s*"[^"]*"/, `"keyShare": "${NEW_TLS}"`);
  if (next === text && !text.includes(NEW_TLS)) throw new Error("website/settings.json has no keyShare setting");
  fs.writeFileSync(file, next);
  const line = (t) => t.split("\n").find((l) => l.includes('"keyShare"'))?.trim().replace(/,$/, "") ?? "";
  return { path: "website/settings.json", before: "X25519", after: NEW_TLS, lineBefore: line(text), lineAfter: line(next) };
}

/** The website's lock as its settings file names it. */
export function websiteLock(root = BANK) {
  const s = JSON.parse(fs.readFileSync(path.join(live(root), "website", "settings.json"), "utf8"));
  return /MLKEM/i.test(s.keyShare) ? NEW_TLS : OLD_TLS;
}

/** The files in one relock group (section 9's order). */
export function groupFiles(group, root = BANK) {
  if (group === "statements") return bankFiles(root).filter((f) => f.path.startsWith("statements/")).map((f) => f.path);
  return [group];
}
