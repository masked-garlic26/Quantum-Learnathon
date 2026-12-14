# Test evidence, V9

Recorded on this machine (Windows 11, Node v24.14.0 with OpenSSL 3.5.5; system OpenSSL 3.5.7). Updated at the end of each tier.

## Commands and results

| Command | Result |
|---|---|
| `npm test` (Vitest) | **240 passed, 0 failed, in 24 files** after Tier 3.3 to 3.5 (227 in 23 files at the end of Tier 2 and the fuzzing item; 183 at the end of Tier 1; baseline before V9: 80) |
| `npm run build` (`tsc -b` + Vite) | Passes. One warning: the main chunk (660 kB) and three.js (573 kB) are over 500 kB; three.js is its own chunk, and the 3D views (Grid3D 4.2 kB, Walk3D 4.3 kB, Bank3D 2.9 kB, Bricks3D 2.9 kB) load only in their scenes |
| `npm run release-zip` | `release/relock-<commit>.zip`: 186 files, 3,128 kB at f2fb222 (165 files, 544 kB before the evidence screenshots were added); listed with Windows bsdtar; no `bank/`, keys, PEM, passphrase, traffic, venv or build files |
| `.venv-qiskit/Scripts/python.exe quantum/generate_shor_artifacts.py` | 18 cases plus `--only 55:12 --seed 2024 --suffix seed2`, `--only 55:2 --seed 2024 --suffix seed2`, `--only 55:16 --suffix odd`: 21 artifacts. The slowest is N143-a2 (24 qubits) at about 2 minutes 40 seconds |
| `.venv-qiskit/Scripts/python.exe quantum/verify_shor_artifacts.py` | `OK`; writes `quantum/artifacts/verification.json` |

## Tests per file

| Tests | File | What it covers |
|---:|---|---|
| 26 | `src/core/trust.test.mjs` | Scene 8 trust (2.1): valid RSA-PSS and ML-DSA-65 files, every tamper case, attacker's own key, another identity, old/unknown versions, lengths, base64, PEM keys and OpenSSL |
| 32 | `src/core/qiskit.test.mjs` | every Aer artifact: schema, sizes, counts sum, bit order, agreement with theory, second seed, verification file and hashes, the generator never uses the answer, recovery per case, dead ends from measurements, LCM combining |
| 33 | `src/core/core.test.mjs` | RSA, LWE, lattice, Fourier, ideal QPE spikes, the staircase attacks; Wilson intervals and the exact no-noise rate (2.2); the proven shortest hop (2.3) |
| 16 | `src/notes/claims.test.ts` | never-claim phrases in `src/` and DEMO.md |
| 13 | `src/core/walkthrough.test.mjs` | Scene 3: crates, rows (identity and bounds), BigInt for all 18 cases, other and invalid a, no stale rows, halfway, gcd |
| 13 | `src/ui/contrast.test.ts` | text tokens ≥ 4.5:1 on both backgrounds; statuses carry words |
| 11 | `src/scenes/listener/finish.test.ts` | Scene 3's finishing steps |
| 10 | `src/teach/lessons.test.ts` | lessons follow the teaching rule, computed numbers, placed before their formula, Drive only |
| 9 | `src/core/tlsgroups.test.mjs` | every TLS group code and category; a sweep of all 65,536 codes |
| 8 | `src/core/pairs.test.mjs` | every tray pair, Aer outcomes per pair |
| 8 | `src/core/lockyourown.test.mjs` | Scene 8's crypto |
| 6 | `server/bank.test.mjs` | the bank, the relock, the wiretap's categories |
| 6 | `src/film/scenes.test.ts` | the player, Film ≤ 240 s, Film skips Drive-only steps |
| 5 | `src/scenes/grid/hints.test.ts` | Scene 4's hints and win |
| 4 | `src/notes/script.test.ts` | DEMO.md matches the captions word for word |
| 4 | `src/notes/release.test.ts` | the release rules and `.gitignore` |
| 3 | `src/scenes/bank/bank3d.test.ts` | the 3D bank's rooms, lazy loading, disposal, flat fallback |
| 8 | `src/report/report.test.ts` | the printed report and CBOM; before → after for statements, backup and website separately from real relock records (2.4) |
| 3 | `server/fuzz.test.mjs` | the wiretap's parsers against 25,000 mutated or random inputs (Tier 3) |
| 3 | `src/scenes/lock/bricks.test.ts` | Scene 1's prime bricks (2.5) |
| 2 | `src/core/naming.test.mjs` | X-Wing vs X25519MLKEM768 names |
| 2 | `src/film/oneflow.test.ts` | one flow, no new windows |
| 2 | `src/sound/recipes.test.ts` | sounds |

## Qiskit provenance

- Python 3.12.10, Qiskit 2.6.3, qiskit-aer 0.18.4, numpy 2.5.5 (pinned in `quantum/requirements.txt`; recorded in each artifact).
- `AerSimulator(method="statevector")`, 8,192 shots, simulator seed 1789, transpiler seed 1729, optimisation level 1. Second-seed runs use simulator seed 2024.
- Artifacts (`quantum/artifacts/shor/`): N35-a2, N35-a8, N35-a19; N55-a2, N55-a12, N55-a19; N65-a2, N65-a3, N65-a12; N77-a2, N77-a6, N77-a12; N91-a2, N91-a8, N91-a10; N143-a2, N143-a10, N143-a21; N55-a12-seed2, N55-a2-seed2; N55-a16-odd.
- Each artifact carries the SHA-256 of the generator that made it (line endings normalised); the test checks it against the committed generator.

### A sample result: N = 55, a = 12

- t = 6 target qubits, m = 12 counting qubits, Q = 4,096; 18 qubits; circuit depth 38 (66 cp, 24 h, 12 unitary, 6 swap, 1 x, 12 measure).
- Counts (bit strings little-endian, y = int(bits, 2)): `000000000000` 2,028 (y = 0); `010000000000` 2,050 (y = 1,024); `100000000000` 1,965 (y = 2,048); `110000000000` 2,149 (y = 3,072). Sum 8,192.
- Ideal theory: 1/4 at each of 0, 1,024, 2,048, 3,072. Total variation distance 0.0126, tolerance 0.0144.
- Post-processing: y = 0 skipped; 3,072/4,096 → 3/4 → 12⁴ mod 55 = 1 → r = 4; halfway 12² mod 55 = 34; gcd(33, 55) = 11, gcd(35, 55) = 5.
- Generator SHA-256: `e61b9a5a04f13a460d1fe4b962b2269b2cb25ccce97c34ec219040ee75f00c6f`.

## TLS group on the wire

Read by the wiretap from the bank's ServerHello key share during the headless walk of Scene 7: **0x001d (X25519, classical) before** the relock, **0x11ec (X25519MLKEM768, hybrid) after** (screenshot `docs/evidence/v9/scene7-bank3d-1280x650.png`, left column).

## Screens checked (headless Chrome)

Sizes: 1920 × 1080, 1366 × 768, 1536 × 690, 1280 × 650 (and 1536 × 730 for Tier 1.1). Drive and Film; reduced motion for Scene 3.

- Scene 3 in Drive: all 20 steps at four sizes; reduced motion shows the flat views.
- Scene 3 in Film: 11 steps, then Scene 4 entered past its lesson card.
- Lesson cards in Scenes 1, 4, 5 and 7 at 1280 × 650 and 1920 × 1080.
- Scene 7 with the 3D bank at 1280 × 650, 1366 × 768 and 1920 × 1080.

Remaining flags from the walker, none visible at rest: text under an opaque lesson card; the RelockStory cross-fade sampled mid-animation; the Collector fading out between Scenes 7 and 8; Scene 1's two hidden primes stacked behind the bank.

Screenshots: `docs/evidence/v9/`.

## Needs a person (NEEDS HUMAN VERIFICATION)

- A run on the presenting laptop with Wi-Fi physically off.
- The speakers.
- The projector, from the back of the room.
- The live TLS relock on that laptop's Node and OpenSSL.
- Qiskit generation and verification on another Windows machine.
- One Film run timed with a stopwatch (238 s by step durations).
- A beginner test of Scene 3 (V9 Section 10's seven questions), and fixing what confuses them.

## Tier 2 evidence

- Soak (built app on 127.0.0.1:4173, before Tier 2): 3 full Film runs from Reset, each reaching the end screen in 231 s; then 150 seeded random keys. Console errors and exceptions: 0. Requests outside 127.0.0.1: 0. Page alive at the end.
- 2.1: OpenSSL 3.5.7 `openssl pkey -pubin -text` on Scene 8's keys prints "ML-KEM-768 Public-Key" and "ML-DSA-65 Public-Key"; `trust.test.mjs` (26 tests) runs the same check on all four keys when OpenSSL 3.5+ is installed.
- 2.4: live check in headless Chrome at 1366×768: Scene 7 in Drive through the relock, then "Print the report". The report read: "Customer statements (6 files): RSA-OAEP (RSA-2048) → X-Wing (ML-KEM-768 + X25519): 6 files; the data key is now locked by 1,120 bytes instead of 256 …" and "Website connection: X25519 → X25519MLKEM768 (setting …). As observed on the wire: X25519 (0x001d) before, X25519MLKEM768 (0x11ec) after."
- Note: server code is not hot-reloaded; the dev server must be restarted after changes under server/.
- Final soak (build at f2fb222, 127.0.0.1:4173): 1 full Film run from Reset to the end screen in 231 s, then 100 seeded random keys. Console errors: 0. Requests outside 127.0.0.1: 0.
- Film length by step durations: 238 s (3:58).
