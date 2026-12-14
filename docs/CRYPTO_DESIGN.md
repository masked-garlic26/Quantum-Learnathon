# Crypto design

What each lock in Relock is, which library does it, and how the pieces fit. Written for V9; sections marked *planned* describe V9 Tier 2 and 3 items and say so until they are done.

## Two different hybrids. Never one name for both.

| Where | Name on screen | What it is | Specification | Code |
|---|---|---|---|---|
| Scene 7's files (statements, backup, new vault) and Scene 8's relocked file | **X-Wing (ML-KEM-768 + X25519)** | A hybrid KEM. Its shared secret is X-Wing's own output: SHA3-256 over the ML-KEM-768 shared secret, the X25519 shared secret, the X25519 ciphertext (ephemeral public key) and the X25519 recipient public key, with X-Wing's fixed label. | draft-connolly-cfrg-xwing-kem (the pinned library tests against `-10`). An IETF Internet-Draft, not an RFC. | `ml_kem768_x25519` from `@noble/post-quantum` **0.8.0** (exact version pinned in `package.json`), `hybrid.js`. The library's README: "implementing X-Wing under the descriptive `ml_kem768_x25519` export name". |
| The bank's live website (Scene 7) | **X25519MLKEM768, the TLS 1.3 hybrid group (RFC 10024)** | A TLS 1.3 key-share group, code 0x11ec. The two shares are concatenated in the key_share and both secrets feed TLS 1.3's own key schedule. | RFC 10024; IANA TLS Supported Groups registry. | Node's TLS (OpenSSL 3.5) with `ecdhCurve: "X25519MLKEM768"`. Shown only when the wiretap reads 0x11ec from a real ServerHello. |

Relock does not invent a combiner. It uses the library's X-Wing as it is.

The library has not been independently audited (its README says it was self-audited at 0.6.1). It implements FIPS 203 (ML-KEM) and FIPS 204 (ML-DSA); implementing a FIPS standard is not FIPS validation.

## TLS key-share groups

`src/core/tlsgroups.mjs`, from the IANA TLS Supported Groups registry and RFC 10024. These codes are only meaningful in the supported_groups / key_share extensions.

| Code | Name | Category |
|---|---|---|
| 0x001d | X25519 | classical |
| 0x0017, 0x0018 | P-256, P-384 | classical |
| 0x11ec | X25519MLKEM768 (RFC 10024) | standardised hybrid PQ |
| 0x0201 | MLKEM768 (standalone, draft-referenced) | standalone PQ, not hybrid |
| 0x6399 | X25519Kyber768Draft00 | obsolete pre-standard draft |
| anything else | | unknown, never counted as safe |

Only 0x11ec turns a sheet sage.

## The sample bank's envelopes (`server/relock-crypto.mjs`)

- Format `sample-bank-envelope/1`. Data: AES-256-GCM under a fresh 32-byte data key; AAD is the format string.
- The data key is wrapped with one of: RSA-OAEP (SHA-256) with the bank's RSA-2048 key; X25519 + HKDF-SHA-256 + AES-256-GCM; X-Wing + HKDF-SHA-256 (info `sample-bank key wrap: X25519+ML-KEM-768`) + AES-256-GCM; scrypt from a passphrase (the vault).
- Relocking re-wraps only the data key. The data ciphertext, IV and tag are kept, as real key rotation of envelope encryption does. `relockFile()` checks that the new file opens to the same bytes and that the scanner sees X-Wing, writes a temporary file and renames it over the old one.
- *Planned (Tier 3.2, CRIT-10):* bind the asset ID and fixed metadata into the data AAD and the wrap context into the wrapping AAD; verify the temporary file from disk, swap atomically, re-verify and roll back on any failure.

## Scene 8's files (`src/core/lockyourown.mjs`)

- Format `lock-your-own/1`. Today: X25519 → HKDF-SHA-256 (zero salt, info `lock-your-own/1`) → AES-256-GCM, stamped with RSA-PSS 2048 (SHA-256, 32-byte salt). New: X-Wing → the same HKDF → AES-256-GCM, stamped with ML-DSA-65.
- *Current limit (CRIT-05, Tier 2.1):* the stamp is checked with the public key inside the same file, and covers only IV, ciphertext and tag.

## Signature trust

*Planned (Tier 2.1).* See CRIT-05 above.

## Scene 8's trust and file format (V9 2.1)

- Format `lock-your-own/2`. Version 1 files and unknown versions are refused by `verifyFile()`; the scanner still reads their bytes.
- The bank's identity is made in the browser for the session (`makeBankIdentity("rsa-pss" | "ml-dsa-65")`). The private key stays in memory inside that object. The app pins the public key (SPKI), its SHA-256 fingerprint and a 16-hex-digit key ID. The key inside a file is only a claim and must equal the pinned one.
- The stamp covers a canonical manifest: a JSON array of the stored strings `[format, assetId, label.keyShare, label.data, label.stamp, iv, ciphertext, tag, <key-sharing material>, keyId]`, where the key-sharing material is `["xwing", kemCiphertext, ML-KEM PEM, X25519 PEM]` or `["x25519", your key PEM, bank key PEM]`.
- Three separate results: integrity, authenticity, decryption (see DECISIONS.md for their exact meaning).
- The relocked file stores the X-Wing public key as two standard PEM keys, ML-KEM-768 (OID 2.16.840.1.101.3.4.4.2, 1,184 bytes) then X25519 (OID 1.3.101.110, 32 bytes); joined, they are noble's 1,216-byte X-Wing key. `openssl pkey -pubin -text` names both.
- Exact lengths are checked: IV 12, tag 16, X-Wing ciphertext 1,120, ML-DSA-65 key 1,952 and stamp 3,309, RSA stamp 256, X25519 keys 32. Base64 must re-encode to itself.
- This is a teaching set-up, not a certificate system: there is no certificate chain, revocation or key rotation.
