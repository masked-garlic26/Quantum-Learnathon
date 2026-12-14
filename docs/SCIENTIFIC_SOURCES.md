# Scientific sources

Primary sources for what Relock says, with the claim each one supports. "Checked locally" means the fact was read from the installed software on this machine on the date given. Web sources were **not** re-read online during V9 (the project works offline); they are marked **NEEDS HUMAN VERIFICATION** and should be checked against their current versions before the demo.

| Source | Claim it supports | Where used | Checked |
|---|---|---|---|
| Installed `@noble/post-quantum` 0.8.0, `hybrid.js` (lines 56–64, 728–730) | `ml_kem768_x25519` is X-Wing: ML-KEM-768 + X25519, combined with SHA3-256 over both shared secrets, the X25519 ciphertext and public key, and the label `\.//^\` (draft-connolly-cfrg-xwing-kem) | File envelopes, Scene 8, `docs/CRYPTO_DESIGN.md` | Checked locally, 2026-12-13 |
| Installed Qiskit 2.6.3, qiskit-aer 0.18.4, numpy 2.5.5 (Python 3.12.10) | The circuit runs on `AerSimulator(method="statevector")`, a classical simulator; `QFTGate(m).inverse()`; measured bit strings are little-endian | `quantum/`, Scene 3 | Checked locally, 2026-12-13 (versions recorded in every artifact) |
| Node v24.14.0 bundled OpenSSL 3.5.5; system OpenSSL 3.5.7 | The bank's TLS 1.3 site can offer X25519MLKEM768 (0x11ec) | Scene 7, `server/live.mjs` | Checked locally, 2026-12-13 (the wiretap read 0x001d before and 0x11ec after the relock) |
| P. W. Shor, "Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer", SIAM J. Comput. 26(5), 1997 | Order finding plus the classical step (halfway, gcd) factors N; it also breaks discrete logarithms (elliptic curves) | Scene 3, `docs/SCIENTIFIC_MODEL.md` | Standard reference; NEEDS HUMAN VERIFICATION of citation details |
| Qiskit documentation: the Shor tutorial and phase estimation (quantum.cloud.ibm.com/docs); Qiskit Aer docs and release notes (qiskit.github.io/qiskit-aer) | QPE with a counting register, controlled-U^(2^j), inverse QFT; AerSimulator options and seeds | `quantum/README.md` | NEEDS HUMAN VERIFICATION (not re-read online) |
| NIST FIPS 203 (ML-KEM), August 2024 | ML-KEM-768 uses Module-LWE with k = 3, n = 256, q = 3,329; ciphertext 1,088 bytes, encapsulation key 1,184 bytes | Scenes 4–5 Go deeper, `docs/SCIENTIFIC_MODEL.md` | NEEDS HUMAN VERIFICATION (not re-read online); sizes match the installed library |
| NIST FIPS 204 (ML-DSA), August 2024 | ML-DSA-65 signatures (Scene 8's new stamp) | Scene 8 | NEEDS HUMAN VERIFICATION |
| NIST FIPS 205 (SLH-DSA) | Another standardised post-quantum signature, mentioned as an alternative | Go deeper | NEEDS HUMAN VERIFICATION |
| NIST SP 800-227 (recommendations for KEMs) | Hybrid KEM combiners; why the key shares are combined | `docs/CRYPTO_DESIGN.md` | NEEDS HUMAN VERIFICATION |
| NIST IR 8547 (transition to post-quantum cryptography) | RSA and elliptic-curve key establishment and signatures are to be phased out; "harvest now, decrypt later" motivates acting today | Scene 2, judge answers | NEEDS HUMAN VERIFICATION |
| RFC 10024 (TLS 1.3 PQ/T hybrid key exchange groups), rfc-editor.org/rfc/rfc10024 | X25519MLKEM768 is group 0x11EC, a hybrid of ML-KEM-768 and X25519 | `src/core/tlsgroups.mjs`, Scene 7 | NEEDS HUMAN VERIFICATION of the RFC number and text |
| IANA TLS Supported Groups registry (iana.org/assignments/tls-parameters) | 0x001D x25519, 0x0017 secp256r1, 0x0018 secp384r1, 0x11EC X25519MLKEM768, 0x0201 MLKEM768, 0x6399 X25519Kyber768Draft00 (obsolete) | `src/core/tlsgroups.mjs` | NEEDS HUMAN VERIFICATION |
| OpenSSL 3.5 release notes | OpenSSL 3.5 supports ML-KEM, ML-DSA and the hybrid TLS groups; the default TLS key-share list includes X25519MLKEM768 | Scene 7 | NEEDS HUMAN VERIFICATION |
| draft-connolly-cfrg-xwing-kem (IETF) | X-Wing's construction and its SHA3-256 combiner; X-Wing's shared secret is not the same as TLS's X25519MLKEM768 secret | `docs/CRYPTO_DESIGN.md` | Version named in the installed library; NEEDS HUMAN VERIFICATION of the current draft number |
| O. Regev, "On lattices, learning with errors, random linear codes, and cryptography", STOC 2005 | LWE: b = A·s + e (mod q); noise defeats Gaussian elimination | Scene 5 | NEEDS HUMAN VERIFICATION of citation details |
| Langlois and Stehlé, "Worst-case to average-case reductions for module lattices", 2015 | Module-LWE, the problem ML-KEM rests on; a hardness assumption, not a proof of security | Scene 5 sub line, judge answers | NEEDS HUMAN VERIFICATION |
| CycloneDX 1.6 schema and the OWASP CBOM guide | The inventory download's format | Scene 7 end screen | NEEDS HUMAN VERIFICATION; the schema is not vendored yet (Tier 3) |

## Claims Relock does not make

- That a current quantum computer can factor RSA-2048.
- That Aer is a quantum computer, or that Scene 3 shows a quantum speed-up.
- That the toy LWE instance is secure, or that a flat chart proves lattice security.
- That ML-KEM or ML-DSA is unbreakable, or that a library "is FIPS validated".
- That one quantum-safe handshake makes an organisation quantum-safe, or that relocking protects copies already stolen.

`src/notes/claims.test.ts` fails if any of these phrasings appear in `src/` or `docs/DEMO.md`.
