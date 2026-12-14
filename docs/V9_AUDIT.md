# V9 audit: starting state and issue register

Written before any V9 change, 2026-12-13.

## Starting state

- Fallback tag: `v7-working` on `d2f85a2` (branch `main`, HEAD `d2f85a259456be5f5005fb2f94d593edf750c3be`).
- `git status --short` at the start:
  - ` M package-lock.json` (npm dropped the `libc` fields from optional native packages on this Windows install; not a code change, left out of every V9 commit)
  - `?? RELOCK_CHANGES_V7.md.pdf`, `?? RELOCK_MASTER_PROMPT_V9.md.pdf` (the prompts)
- `git log --oneline -12`: d2f85a2 Round 2 groups E, F and G · ad7e3bd group D · 091b445 group C · f302b19 group B · b2ece05 group A · 0860e8f Scene 3 Qiskit column left out · 16d4133 short windows · af0126d smaller screens · 03501ea bank Back · 679f961 timing pass · 28b2aeb group 4 · d7985cc step 3.4.
- Node v24.14.0, Node's OpenSSL 3.5.5; system `openssl` 3.5.7. Python 3.12 (64-bit) via `py` (no `python` on PATH).
- `npm test`: **11 files, 80 tests, all pass** (7.5 s).
- `npm run build`: passes (`tsc -b` + Vite); one size warning for the 532 kB main chunk and the 540 kB three.js chunk.

## Issue register

| ID | Status | Where it was found |
|---|---|---|
| CRIT-01 | confirmed | `src/core/shor.mjs` `quantumSpectrum()` builds the chart from `remainders(a, N).length`, the known period. Scene 3's bars (`ListenerScene.tsx` `columns()`) and its Go deeper table use it. |
| CRIT-02 | confirmed | `periodFromSpikes()` reads the ideal spectrum; `shorAttack()` calls it on `quantumSpectrum()`. |
| CRIT-03 | confirmed | `server/relock-crypto.mjs` and `src/core/lockyourown.mjs` use `ml_kem768_x25519` (X-Wing). The scanner (`scan.mjs`), report, dashboard and Scene 8 call it "X25519 + ML-KEM-768", the same name `server/live.mjs` gives the TLS group 0x11ec. |
| CRIT-04 | confirmed | `server/live.mjs` `NEW_GROUPS = {0x11ec, 0x0201, 0x6399}`: 0x0201 (standalone ML-KEM-768) and 0x6399 (draft Kyber) both counted as the new hybrid lock. |
| CRIT-05 | confirmed | `src/core/lockyourown.mjs` `checkStamp(file)` verifies with `file.stamp.publicKey`, the key inside the same file. |
| CRIT-06 | confirmed | `src/core/lwe.mjs`, `src/scenes/noise/NoiseScene.tsx`: "the hacker", percentages with no counts or intervals; the sub line "No known attack … comes close" sits under a toy. |
| CRIT-07 | confirmed | `src/core/lattice.mjs` `guessesToTry(768)`; Scene 4 Go deeper "ML-KEM-768 works in more than a thousand"; Scene 5 Go deeper "hides 768 (256 × 3)" with no Module-LWE explanation. |
| CRIT-08 | confirmed | `src/report/report.ts` `makeCbom()`: `nistQuantumSecurityLevel: pq ? 3 : safe ? 5 : 0`, from the row's state. |
| CRIT-09 | confirmed | `src/report/report.ts` `beforeOf()`: "Key sharing: X25519 only" for every relocked row but statements; the backup is RSA-OAEP (bank version 2). |
| CRIT-10 | confirmed | `server/relock-crypto.mjs`: the data AAD is only the format string; the wrap has no AAD. `server/bank-server.mjs` `relockFile()` writes a temp file and renames, but does not verify from disk after the swap and has no rollback. |
| CRIT-11 | confirmed, fixed (Tier 3.4) | `server/live.mjs` visitors: was `rejectUnauthorized: false`; now pin the bank certificate with validation on. |
| CRIT-12 | confirmed, fixed (Tier 2 wording, Tier 3.5 states) | `src/core/scan.mjs` `plainWords()`: "Safe" and "No weak lock found"; the report says "Nothing wrong found" with no scope. |
| CRIT-13 | partly | `.gitignore` already excludes `/bank/`, `node_modules/`, `dist/`; it does not name `.venv*`, Python caches, Qiskit temporary files, editor files, or keys and captures outside `bank/`. No release-archive script. |
| CRIT-14 | ongoing | Docs report 80 tests (true at the start). Human checks are listed in HANDOFF and PROGRESS. |
| CRIT-15 | confirmed | Scene 1 "No computer today can split it."; Scene 3 `finish.ts` "age of the universe" and "every step into one quantum state at once"; Scene 4 "nobody can" (`GridScene.tsx`); Scene 7 "Copies nobody can open" (`BankScene.tsx`, `CollectorDashboard.tsx`); "safe from Shor" in the scanner; "simply" in Scene 5 Go deeper. |
| UI-01 | confirmed | `src/scenes/listener/ListenerScene.tsx`: the remainder dial (55 ticks and a hand) is the main device; no teaching of "mod", of a, or of x. |
| UI-02 | not re-measured yet | `src/scenes/bank/BankScene.tsx` / `bank.css`; to be measured at 1366×768 in item 1.8. |
