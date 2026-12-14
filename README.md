# Relock

**Quantum computers will break your encryption. See how, then relock it.**

Quantum Learn-a-thon 2026 · Track 04: Post-Quantum Cryptography · Team **DeMSNgers**

Relock is an interactive post-quantum cryptography lesson and migration demo. It is built as a short film in eight scenes. The first six scenes teach how RSA works, how Shor's algorithm finds the hidden period that breaks it, and why lattice-based locks do not show the same pattern. The last two scenes are hands-on: a made-up bank runs live on the laptop, Relock scans it for quantum-vulnerable cryptography and migrates what it safely can, and the viewer then locks and relocks a statement of their own with real cryptography in the browser.

- **Demo video (3 to 5 min):** _add link_
- **Live app:** _add link_

---

## Contents

1. [The problem](#the-problem)
2. [The eight scenes](#the-eight-scenes)
3. [How Relock covers Track 04](#how-relock-covers-track-04)
4. [Running it](#running-it)
5. [Controls](#controls)
6. [What is real, and what is not claimed](#what-is-real-and-what-is-not-claimed)
7. [Cryptography used](#cryptography-used)
8. [Architecture](#architecture)
9. [The Qiskit build tool](#the-qiskit-build-tool)
10. [Tests](#tests)
11. [Project structure](#project-structure)
12. [Team](#team)

---

## The problem

Most encrypted data is protected by AES, and the AES key itself is shared or wrapped with RSA or elliptic curves. Shor's algorithm, on a large enough fault-tolerant quantum computer, targets RSA and elliptic curves. AES-256 keeps a large safety margin, because Grover's algorithm only gives a quadratic speed-up for brute-force search.

No current quantum computer can factor RSA-2048. The risk is already real, though: an attacker can record encrypted traffic today and keep it until such a machine exists. This is **harvest now, decrypt later**. Signatures are a separate case, since they could be forged in the future, not decrypted.

NIST has standardised the replacements: ML-KEM (FIPS 203) for key establishment and ML-DSA (FIPS 204) for signatures. Relock shows why the old locks fall, why the new ones resist the same attack, and what a migration looks like in practice.

---

## The eight scenes

Relock runs in two modes. **Film** plays the whole story by itself in about 4 minutes. **Drive** lets the viewer take control of every step, with extra lesson cards that explain each formula.

| # | Scene | Question | What the viewer sees and does |
|---|---|---|---|
| 1 | The lock | How do you lock something so anyone can close it, but only you can open it? | Two secret primes (5 and 11) multiply into the public number 55. In Drive, the viewer picks any pair from 5, 7, 11 and 13, and that pair is used for the rest of the story. The number grows into the real 617-digit modulus of an RSA-2048 key. |
| 2 | The Collector | Why worry now, if quantum computers aren't ready? | A thief taps the line between the customer and the bank and keeps every locked copy. A timeline runs to a future marked "Nobody knows when". When the quantum computer arrives, every stored copy opens. |
| 3 | The Listener | How does a quantum computer find the secret primes? | The pattern is built by hand: 12^x mod 55 gives 1, 12, 34, 23, 1, so the period is r = 4. Halfway is 34, and its neighbours 33 and 35 share 11 and 5 with 55. A real Qiskit order-finding circuit (12 counting qubits) is then shown, simulated 8,192 times on Qiskit Aer; the counts cluster near multiples of 4,096 ÷ 4, and classical post-processing reads r = 4. |
| 4 | The grid | Can you find the shortest hop between two dots? | The viewer moves along two long arrows to find the shortest lattice vector (best possible √5 ≈ 2.2), then does the same in 3D and flies through the lattice. A dimension slider shows naive guessing reaching a 945-digit number of guesses at 768 dimensions. |
| 5 | The noise | What if every clue is slightly wrong? | A small Learning With Errors experiment: with perfect clues, an equation solver finds the secret. A little noise locks the solver out (0%) while the Keeper, who knows the secret, still gets in (100%). Too much noise and even the Keeper is guessing. |
| 6 | Two locks | Side by side: does each lock's public sequence have a beat? | One classical Fourier chart per lock. RSA's sequence repeats, so it shows two spikes up to 50%. The lattice sequence never rises above 2%. Labelled on screen as an analogy, not an attack and not a proof. |
| 7 | The sample bank | (live demo) | A made-up bank runs on 127.0.0.1 with a real HTTPS site, a visit every 0.7 s and a wiretap that copies each visit. Relock scans 11 assets, wraps file keys with X-Wing, switches the website's TLS group from X25519 to X25519MLKEM768, and re-scans to verify. Result: 3 relocked, 5 need other parties. |
| 8 | Lock your own | Can you lock your own statement? | The viewer writes a made-up statement and locks it in the browser the way banks do today, sees the weak lock detected from the file's bytes, then relocks it with X-Wing and an ML-DSA-65 signature. |

End line: *Others explain the quantum threat. We show you yours, and fix it.*

---

## How Relock covers Track 04

Track 04 asks for *Shor's period finding vs. lattices that resist it*.

| Requirement | Where |
|---|---|
| Shor's period finding on RSA, with a real quantum circuit | Scene 3 (Qiskit + Aer) |
| Lattices and the Shortest Vector Problem, interactive, in 2D and 3D | Scene 4 |
| Small error noise makes the secret hard to recover | Scene 5 |
| RSA's periodic structure against a lattice sequence with no such pattern | Scene 6 |
| From theory to a real migration | Scenes 7 and 8 |

Relock keeps two ideas apart, because they are often confused. Lattice clues have no repeating pattern for Shor's method to find (Scene 6). Noise is a second, separate wall, which stops ordinary algebra (Scene 5).

---

## Running it

**Requirements:** Node.js 22 or newer with OpenSSL 3.5 or newer (`node -p process.versions.openssl`). Node 24+ is recommended; one test file needs ML-KEM support in `node:crypto`. Chrome at 1920 × 1080 is the main target.

```bash
npm install
npm run demo
```

`npm run demo` builds the app, starts everything on 127.0.0.1 and prints:

```
Open Relock: http://127.0.0.1:4173
```

Press **Show me** to watch the film, or **I'll drive** to take control.

| Command | What it does |
|---|---|
| `npm run demo` | Build, then serve the app, API, bank site and wiretap |
| `npm run dev` | Development server on http://127.0.0.1:5173 (API on 4173) |
| `npm test` | Run the test suite (Vitest) |
| `npm run build` | Type-check and build (`tsc -b` + Vite) |
| `npm run make-bank` | Recreate the sample bank's files |

The whole demo works offline. Nothing is loaded from outside 127.0.0.1, and there are no accounts, analytics, CDNs or outside fonts.

**Ports (all on 127.0.0.1):** 4173 app and API · 8443 the bank's HTTPS site · 8444 the wiretap.

The `bank/` folder (sample data with demo keys) is created on first start and is never committed.

---

## Controls

| Key | Action |
|---|---|
| Right arrow / Page Down | Next step |
| Left arrow / Page Up | Back |
| 1 to 8 | Jump to a scene |
| P | Switch between Film and Drive |
| M | Mute |
| R | Reset to the landing page |
| C | Open the Collector's panel (Scene 7) |
| Escape | Close a panel |

A presenter page at `/notes` shows the script, the current step and a timer, and stays in step with the film.

---

## What is real, and what is not claimed

The bank and its customers are sample data, labelled as such on screen. The calculations and cryptography are real.

**Real:**
- Scene 3's measurement counts come from a Qiskit Aer simulation of a real order-finding circuit, generated ahead of time and checked by tests. The period is read from the counts with continued fractions and modular checks.
- The attacker only ever receives public numbers. Small examples are labelled "Small numbers, real method."
- Scene 5's meters are measured from random trials.
- Every sheet on the bank's wire takes its colour from the key-share group the wiretap reads in the server's TLS ServerHello. A row counts as relocked only after a new scan finds the new lock.
- Scene 8 runs real WebCrypto and noble-library operations in the browser. Nothing leaves the page.

**Not claimed:**
- No attack on RSA-2048, and no quantum hardware or speed-up. Aer is a classical simulator.
- The Scene 5 toy can be broken by guessing; it is not ML-KEM. Full-size ML-KEM rests on Module-LWE: well studied, not proven.
- The Scene 6 chart is a classical analogy, not a security proof.
- The scanner covers only the formats and rules it checks. "Not found" is never shown as "safe".
- Migration protects data from now on. Copies already stolen keep their old risk.
- Relock is a teaching and engineering demo, not a production banking platform or PKI.

---

## Cryptography used

| Job | Classical | Post-quantum |
|---|---|---|
| Data encryption | AES-256-GCM | AES-256-GCM (unchanged) |
| File key wrapping (Scene 7) | RSA-OAEP (RSA-2048) | **X-Wing** (ML-KEM-768 + X25519) |
| Key sharing (Scene 8) | X25519 + HKDF-SHA-256 | **X-Wing** (ML-KEM-768 + X25519) |
| Live website (TLS 1.3) | X25519 (key share 0x001d) | **X25519MLKEM768** (key share 0x11ec) |
| Signatures (Scene 8) | RSA-PSS 2048 | **ML-DSA-65** |

X-Wing, the hybrid KEM used for file envelopes, is different from X25519MLKEM768, the TLS 1.3 hybrid group used by the live website. The hybrid design means an attacker has to break both the classical and the post-quantum part.

Libraries: WebCrypto, `@noble/curves`, `@noble/post-quantum` (pinned versions). These implement the FIPS standards; that is not the same as FIPS validation.

---

## Architecture

```
Browser (React + TypeScript + Vite, GSAP, three.js)
   │  scenes, Film/Drive player, lesson cards, Scene 8 crypto (WebCrypto + noble)
   │
   ▼
Node.js server on 127.0.0.1
   ├─ :4173  app + API  (/api/scan, /api/relock, /api/reset, /api/status, /api/live, /api/copies)
   ├─ :8443  Sample Bank HTTPS site
   └─ :8444  wiretap: passes TLS bytes through, reads the key-share group, keeps each copy

Python (build time only): Qiskit + Qiskit Aer → verified JSON artifacts read by the app
```

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Motion and 3D | GSAP, three.js (lattice and diorama scenes) |
| Runtime | Node.js, local HTTPS, TCP wiretap |
| Cryptography | WebCrypto, `@noble/post-quantum`, `@noble/curves`, Node `crypto` |
| Quantum build tool | Python, Qiskit, Qiskit Aer |
| Sound | Web Audio API (no audio files) |
| Tests | Vitest |

The app never runs Python. `npm run demo` needs only Node.

---

## The Qiskit build tool

`quantum/` holds the generator and verifier for Scene 3's circuit results.

- Counting register: 2⌈log₂N⌉ qubits (12 for N = 55); target register ⌈log₂N⌉ qubits, starting at |1⟩.
- Hadamards on the counting register, controlled multiplications by a^(2^j) mod N, an inverse QFT, then measurement.
- The controlled multiplication is an exact small-register unitary oracle, not a scalable modular-exponentiation circuit.
- 6 moduli (35, 55, 65, 77, 91, 143) and 18 (N, a) cases, at least 8,192 shots each, with fixed seeds.
- The generator never uses the known period or prime factors to produce its counts; a test checks this.

To regenerate (optional, build time only): see `quantum/README.md` (`scripts/setup-qiskit.ps1`, then `quantum/generate_shor_artifacts.py` and `quantum/verify_shor_artifacts.py`).

---

## Tests

`npm test` runs more than 230 tests. They cover, among other things:

- The RSA, Shor post-processing, lattice, LWE and Fourier maths, including all six prime pairs end to end.
- The proof that the shortest hop shown in Scene 4 is the shortest within computed bounds.
- The Qiskit artifacts: validation, recovery of the period from measured counts, and that the generator does not use the answer.
- The bank: scanning, relocking round trips, reset, and the wiretap reading X25519 before and X25519MLKEM768 after.
- Scene 8: locking and relocking round trips, signatures (a changed byte fails), and a file whose label lies about its lock.
- That `docs/DEMO.md` matches the on-screen captions word for word, and that no step opens a new window.

---

## Project structure

```
src/
  core/      maths and scanner: rsa, shor, qiskitArtifacts, fourier, lattice, lwe, pairs, scan, lockyourown
  film/      player (Film/Drive), steps, keys, story state
  scenes/    one folder per scene
  cast/      the statement, the bank, the Collector, the Listener
  teach/     lesson cards
  report/    printable report and CBOM (CycloneDX)
  sound/     Web Audio recipes
  notes/     presenter page (/notes)
server/      API, sample bank, wiretap, relocking
quantum/     Qiskit generator, verifier and artifacts
docs/        DEMO script, decisions, crypto design, scientific model and sources, test evidence
scripts/     setup and release helpers
```

---

## Team

**DeMSNgers**

| Name | Register number |
|---|---|
| B Nitheesh | 26BEC1162 |
| Mahin Kumar Padhi | 26BEC1278 |
| M Sharmesh | 26BCE5620 |
| PN Dhiya | 26BEC1382 |

Built for the Quantum Learn-a-thon 2026, School of Computer Science and Engineering (SCOPE), VIT Chennai.
