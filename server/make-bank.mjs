// Makes the sample bank: every file in bank/original/, the keys in bank/keys/,
// and four files to try in bank/try-me/. Sample data, real keys and real locks.
// bank/ is never committed (.gitignore): even fake private keys in a security
// project's repository look careless.
//
// Run by the server at start-up if bank/original/ is missing, or by hand with
// `npm run make-bank`.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generate } from "selfsigned";
import { loadKeys, newLockKeys, seal } from "./relock-crypto.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BANK = path.join(ROOT, "bank");
/** Bumped whenever the bank's files change shape; an older bank/ is made again. 2: the backup's key is locked with RSA-2048. */
export const BANK_VERSION = "2";

/** The six customers on the statements (sample people). */
export const CUSTOMERS = [
  { name: "R. Iyer", account: "savings account", rows: [["Groceries", 3240], ["Rent", 18000], ["Electricity", 1615], ["Train pass", 960]], closing: 48210 },
  { name: "A. Mehta", account: "current account", rows: [["Salary", -92000], ["Rent", 24000], ["Phone", 799], ["School fees", 15500]], closing: 131420.5 },
  { name: "S. Fernandes", account: "savings account", rows: [["Pharmacy", 1280], ["Groceries", 4415], ["Water", 340]], closing: 22960 },
  { name: "K. Rao", account: "savings account", rows: [["Fuel", 3600], ["Insurance", 2150], ["Groceries", 2980]], closing: 67305.25 },
  { name: "N. Das", account: "current account", rows: [["Supplier payment", 41000], ["Electricity", 3920], ["Internet", 1199]], closing: 205118 },
  { name: "P. Kulkarni", account: "savings account", rows: [["Rent", 15000], ["Groceries", 3870], ["Gym", 1500], ["Books", 640]], closing: 39775 },
];

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const statementText = (c) =>
  JSON.stringify({ bank: "Sample Bank", statement: "November", customer: c.name, account: c.account, rows: c.rows.map(([label, amount]) => ({ label, amount })), closingBalance: c.closing }, null, 2);

/** Makes the whole bank. Overwrites bank/original, bank/keys and bank/try-me. */
export async function makeBank(root = BANK) {
  const keysDir = path.join(root, "keys");
  const orig = path.join(root, "original");
  fs.rmSync(orig, { recursive: true, force: true });
  fs.rmSync(path.join(root, "try-me"), { recursive: true, force: true });

  // --- keys (the bank's own; never shown) ---
  const pem = (k, type) => k.export({ format: "pem", type });
  const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  write(path.join(keysDir, "statements-rsa-key.pem"), pem(rsa.privateKey, "pkcs8"));
  const x = crypto.generateKeyPairSync("x25519");
  write(path.join(keysDir, "backup-x25519-key.pem"), pem(x.privateKey, "pkcs8"));
  write(path.join(keysDir, "new-lock.json"), JSON.stringify(newLockKeys(), null, 2));
  write(path.join(keysDir, "vault-passphrase.txt"), crypto.randomBytes(18).toString("base64"));
  const keys = loadKeys((f) => fs.readFileSync(path.join(keysDir, f), "utf8"));

  // --- the website: an RSA-2048 certificate for 127.0.0.1, made at home ---
  const cert = await generate([{ name: "commonName", value: "127.0.0.1" }, { name: "organizationName", value: "Sample Bank" }], {
    keySize: 2048,
    algorithm: "sha256",
    days: 365,
    extensions: [{ name: "subjectAltName", altNames: [{ type: 7, ip: "127.0.0.1" }] }],
  });
  write(path.join(keysDir, "website-key.pem"), cert.private);
  write(path.join(orig, "website", "certificate.pem"), cert.cert);
  write(
    path.join(orig, "website", "settings.json"),
    `{
  "site": "Sample Bank",
  "address": "https://127.0.0.1:8543",
  "certificate": "certificate.pem",
  "keyShare": "X25519",
  "minVersion": "TLSv1.3"
}
`,
  );

  // --- six customer statements: AES-256, data key locked with RSA-2048 ---
  CUSTOMERS.forEach((c, i) => {
    const env = seal(statementText(c), "RSA-OAEP", keys, { name: `statement-${i + 1}` });
    write(path.join(orig, "statements", `statement-${String(i + 1).padStart(2, "0")}.json`), JSON.stringify(env, null, 2));
  });

  // --- the November backup: AES-256, its key locked with RSA-2048 (like the statements) ---
  const backup = JSON.stringify({ backup: "November", customers: CUSTOMERS.map((c) => ({ name: c.name, closingBalance: c.closing })) }, null, 2);
  write(path.join(orig, "backup", "backup-november.json"), JSON.stringify(seal(backup, "RSA-OAEP", keys, { name: "backup-november" }), null, 2));

  // --- payment code: RSA on line 5 ---
  write(
    path.join(orig, "code", "payments.js"),
    `// Sends card payments to the processor.
import crypto from "node:crypto";

export function lockPayment(processorPublicKey, payment) {
  return crypto.publicEncrypt({ key: processorPublicKey, oaepHash: "sha256" }, Buffer.from(JSON.stringify(payment)));
}
`,
  );

  // --- login code: ECDH on line 5 ---
  write(
    path.join(orig, "code", "login.py"),
    `# Agrees a session key with the mobile app.
from cryptography.hazmat.primitives.asymmetric import ec

def session_key(app_public_key):
    shared = ec.generate_private_key(ec.SECP256R1()).exchange(ec.ECDH(), app_public_key)
    return shared[:32]
`,
  );

  // --- login tokens: RS256 on line 4 ---
  write(
    path.join(orig, "config", "login-tokens.yaml"),
    `# Login tokens for the app and the website.
tokens:
  issuer: sample-bank
  algorithm: RS256
  lifetime_minutes: 30
`,
  );

  // --- the vendor's key: RSA-1024, weak even today ---
  const vendor = crypto.generateKeyPairSync("rsa", { modulusLength: 1024 });
  write(path.join(orig, "vendor", "vendor-key.pem"), pem(vendor.publicKey, "spki"));

  // --- the vault archive: AES-256 with a passphrase key. Safe. ---
  const archive = JSON.stringify({ archive: "2019 to 2024", note: "Closed accounts" }, null, 2);
  write(path.join(orig, "vault", "vault-archive.json"), JSON.stringify(seal(archive, "scrypt", keys, { name: "vault-archive" }), null, 2));

  // --- the new vault: already on the new lock ---
  const newVault = JSON.stringify({ vault: "2025 onwards", note: "Opened on the new lock" }, null, 2);
  write(path.join(orig, "vault", "new-vault.json"), JSON.stringify(seal(newVault, "X25519+ML-KEM-768", keys, { name: "new-vault" }), null, 2));

  // --- team notes: mentions RSA only in a comment and a variable name ---
  write(
    path.join(orig, "notes", "team-notes.js"),
    `// Team notes. TODO: we still use RSA somewhere, find out where before March.
// Ask the vendor whether their RSA-1024 key is still in use.
export const rsaMigrationOwner = "Security team";
export const rsaReviewDue = "2027-03-01";
`,
  );

  // --- try-me: three weak files and one clean one, for the drop zone ---
  const t = path.join(root, "try-me");
  write(path.join(t, "checkout.java"), `import java.security.KeyPairGenerator;\n\nclass Checkout {\n  KeyPairGenerator gen() throws Exception {\n    return KeyPairGenerator.getInstance("RSA");\n  }\n}\n`);
  write(path.join(t, "server.conf"), `server {\n  listen 443 ssl;\n  ssl_protocols TLSv1.2;\n  ssl_ciphers ECDHE-RSA-AES256-GCM-SHA384;\n}\n`);
  write(path.join(t, "partner-key.pem"), pem(crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey, "spki"));
  write(path.join(t, "checksums.py"), `# Checks file integrity. No public-key locks here.\nimport hashlib\n\ndef checksum(data):\n    return hashlib.sha256(data).hexdigest()\n`);

  write(path.join(root, "version.txt"), BANK_VERSION);
}

// Run by hand: npm run make-bank
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await makeBank();
  console.log(`Sample bank made in ${BANK}`);
}
