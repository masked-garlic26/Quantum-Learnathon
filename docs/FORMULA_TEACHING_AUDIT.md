# Formula teaching audit

Every formula shown on the main screens, with where it is taught. The rule (V9 Section 3): the question, a picture, a tiny example, our numbers, then the formula last with each symbol pointed at its meaning. Lesson content lives in `src/teach/lessons.ts` (all numbers computed) and is shown by `src/teach/TeachCard.tsx` as two Drive-only steps. Film skips lesson steps, so its length doesn't change; Film's captions use words, not equations. Tests: `src/teach/lessons.test.ts`, `src/core/walkthrough.test.mjs`.

| Scene | Formula on screen | Purpose | Symbols | Tiny example | Our numbers | Where it is taught |
|---|---|---|---|---|---|---|
| 1 | N = p × q | The public number is two secret primes multiplied | N public; p, q secret primes (burgundy) | 12 = 2 × 2 × 3; 3 × 5 = 15 | 5 × 11 = 55 (or the viewer's pair) | Lesson "What is a prime…", Drive steps 2–3, before the multiplication appears (step 4) |
| 1 | locked = message^e mod N; message = locked^d mod N | How the lock and the unlock work | e public lock number; d private (burgundy); N; mod | N = 15, e = 3, d = 3: 2 → 8 → 2 | 9 × 9 × 9 = 729 = 13 × 55 + 14; d = 27 opens it | Lesson "How does a number lock…", Drive steps 6–7, before "Anyone can lock with it" |
| 3 | 12^x mod 55 (a^x mod N) | The repeating pattern Shor's algorithm finds | a, x, N, mod | 14 mod 5 = 4 (crates, with steppers) | rows x = 0 … 4: 1, 12, 34, 23, 1 | The 19-part walkthrough; the formula is the last part, with arrows (V9 1.5) |
| 3 | gcd (biggest shared factor) | From halfway to the primes | — | 33 = 3 × 11 and 55 = 5 × 11 share 11 (bricks) | 33 → 11, 35 → 5 | Walkthrough parts "halfway" and "primes", with prime bricks |
| 3 | y/Q → fraction → r | Reading the period from a measurement | y measured number, Q possible numbers, r period | — | 3,072/4,096 → 3/4 → 12^4 mod 55 = 1 → r = 4 | Walkthrough part "measured": the classical part, after the circuit has been explained |
| 4 | dot = a × arrow₁ + b × arrow₂ | Which dots you can reach | a, b whole steps; arrows | (2, 1) + (−1, 3) = (1, 4) | 5 × (7, 14) − 3 × (11, 23) = (2, 1) | Lesson "What is an arrow here…", Drive steps 1–2, before the arrows appear |
| 4 | length = √(x² + y²), "√5 ≈ 2.2" | How far a dot is | x across, y up, √ | √(1² + 4²) = √17 ≈ 4.1 (a ruler) | √(2² + 1²) = √5 ≈ 2.2 | Same lesson; the ruler picture comes before "√5" appears in the win line |
| 4 | 17^d guesses | Why naive guessing fails | d dimensions | — | 17² = 289 … 17^768 | Spelled out on screen as "Naive guessing in d dimensions: try every step count on every arrow" |
| 5 | b = A·s + e (mod q); clue lines "14·s₁ + 182·s₂ + … = 91" | What a clue is | s secret (burgundy), A public, e error, b answer, q wrap-around | 2 × 3 + 4 × 5 + 1 = 27; 27 on a 17-mark clock reads 10 | q = 257, 8 secret numbers, the scene's own first clue | Lesson "What is a clue…", Drive steps 1–2, before the clues appear. The secret's numbers are s₁, s₂ … (not a, b, c), and the lesson notes that A is not Scene 3's a |
| 7 | byte sizes, 64-byte hex, "256 → 1,120 bytes" | What changes when relocking | — | — | — | Lesson "What does each part of a locked file do?", Drive steps 1–2, before the dashboard's bytes: key sharing, seal (tag) and stamp (signature), and integrity / authenticity / decryption as three things |
| 8 | hex strips, OIDs, key and signature sizes | What the file holds | — | — | — | One-line reminder above the locking steps in Scene 8; the lesson itself is in Scene 7 |
| 6 | (none: a chart) | — | — | — | — | Caption says it is a classical analogy |

## Reminders

- "mod" reappears in Scene 5 as "mod q": the lesson's formula line says "wrap around at q = 257, like a clock".
- The three jobs reappear in Scene 8 as a small line above the locking steps: "Reminder: the seal checks integrity, the stamp checks who made it, the key opens it."

## Go deeper panels (V9 Tier 3)

Every formula or calculation that appears in a Go deeper panel, read from the panel's source on 2026-12-14. Scene 7 has no Go deeper panel. "Computed" means the panel calculates the number when it renders; nothing in these panels is typed in by hand.

| Scene | Panel (file) | Formula or calculation | Purpose | Symbols | Our numbers | Where it is taught | Gap |
|---|---|---|---|---|---|---|---|
| 1 | Toy RSA (`lock/LockDeeper.tsx`) | message^e mod N to lock; locked^d mod N to unlock, in words ("multiplied by itself d times leaves …") | The same lock and unlock as the main screen, with the viewer's own pair | e public, d private, N, "leaves … when divided by" (mod) | Computed from the viewer's pair (default 9 × 9 × 9 = 729, leaves 14; d = 27 opens it) | Lesson "How does a number lock…" (main table, row 2) | None. Note: the earlier audit said Scene 1's panel shows φ, gcd(e, φ) = 1 and the inverse. It does not; it says only "Working out d needs p and q". |
| 2 | Harvest now, decrypt later (`index.tsx`, collector) | years data must stay secret + years to upgrade > years until a large quantum computer → "already late" | When the risk starts | None (words only) | No numbers; examples: a five-minute OTP, a medical record | The panel itself, in words | None needed: no symbols |
| 3 | The quantum part (`listener/ListenerDeeper.tsx`) | Spikes near multiples of Q ÷ beat | Why the measured numbers bunch | Q possible numbers, beat r | Computed from the committed Aer artifact (Q = 4,096 for N = 55, a = 12) | Walkthrough part "measured" | None |
| 3 | The classical part (same file) | y/Q → fractions (convergents) → check a^r mod N = 1 → result; then halfway, neighbours, gcd | From measured numbers to the primes | y, Q, r, a, N, gcd | Computed per measured outcome, top three rows | Walkthrough parts "measured", "halfway" and "primes" | The panel lists the continued-fraction convergents but does not say how they are made. Left as is: the walkthrough shows the one fraction that matters (3,072/4,096 → 3/4). |
| 3 | Where these numbers come from (same file) | target qubits + counting qubits = qubits | Circuit size | t, m | Computed from the artifact (18 qubits for N = 55) | The panel itself | None |
| 4 | What ML-KEM-768 really is (`index.tsx`, grid) | k × n = 3 × 256 = 768; numbers from 0 to q − 1 = 3,328 (q = 3,329) | Where "768" comes from; it is not a plain 768-dimensional grid | k polynomials, n numbers each, q modulus | Fixed by the ML-KEM-768 standard (FIPS 203) | The panel itself; Scene 5's panel repeats it | None |
| 4 | Naive guessing (same) | 17^d (every step count from −8 to 8 on every arrow) | Why guessing fails, not how hard ML-KEM is | d dimensions | 289, 4,913, 17^768 (computed on the slider) | Main table, row "17^d guesses" | None |
| 4 | How we know it's the shortest (`grid/GridProof.tsx`) | v = c·B; c = v·B⁻¹; each \|c_i\| ≤ L × (length of column i of B⁻¹) (Cauchy–Schwarz) | Proves the shortest hop by exact enumeration | v dot, c step counts, B arrows, B⁻¹, L length bound | Computed: bad 2D bounds ±57, ±35, 8,165 tried; bad 3D ±4, ±12, ±9, 4,275 tried; good bases 3 tried; shortest √5 each | The panel itself, in words ("turned round") | B⁻¹ and Cauchy–Schwarz are named and described in one sentence each, not taught with an example. Acceptable for an optional panel; noted for a person to judge. |
| 5 | Learning With Errors (`index.tsx`, noise) | b = A·s + e (mod q) | What a clue is | s, A, e, b, q | q = 257, 8 secret numbers | Lesson "What is a clue…" (main table) | None |
| 5 | The experiment (`noise/NoiseDeeper.tsx`) | Keeper adds (q − 1)/2 for a 1 and rounds: near 0 → 0, near (q − 1)/2 → 1 | How the Keeper reads through noise | q | (257 − 1)/2 = 128, computed | The panel itself | None |
| 5 | The experiment (same) | successes / trials, 95% Wilson interval | How sure the meters are | — | Live counts per slider position | Under each meter on the main screen ("Successes / trials, 95% range.") | The Wilson formula itself is named, not written out (deliberate: the panel says what it means, "where the true rate probably lies") |
| 5 | Why "no noise" is under 100% (same) | (1 − 1/q)(1 − 1/q²)…(1 − 1/q⁸) | Chance that 8 random clues pin the secret down | q, 8 clues | 99.61%, computed by `solvableChance()` | The panel itself | None |
| 6 | (`twolocks/TwoLocksDeeper.tsx`) | None: a Fourier chart, described in words | Rhythm vs no rhythm | — | Beat and spike counts computed | The panel says it is a classical analogy | None |
| 8 | Why two locks at once (`own/OwnDeeper.tsx`) | X-Wing shared secret = one SHA3-256 hash over the ML-KEM result, the X25519 result and the X25519 public values (in words) | Why hybrid is not two glued secrets | — | None | The panel itself | None |
| 8 | Why AES-256 stays (same) | Grover halves the strength: 256 → about 128 bits | Why the data's lock stays | — | 256, 128 | The panel itself | None |
| 8 | What ML-DSA is (same) | Sizes: 1,952-byte key, 3,309-byte stamp, against 256 bytes for RSA-2048 | Cost of the new stamp | — | Fixed by the standards; the main screen reads them from the real file | Scene 7's lesson on what each part of a file does | None |
| 8 | Who stamped it? (same) | None: three checks in words (integrity, authenticity, decryption) | Trust | — | — | Scene 7's lesson; ✓ checks on the main screen | None. HKDF-SHA-256 is named in "Is this real?" without a formula, as before. |
