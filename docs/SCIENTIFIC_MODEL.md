# Scientific model

What each part of Relock does, and what it does not show. Every number on screen comes from the code named here or from a committed, verified artifact.

## Shor's algorithm (Scene 3)

**What runs.** Order finding by quantum phase estimation, as a real Qiskit circuit, simulated on Qiskit Aer (`quantum/`). For each of the 18 public (N, a) cases: t = ⌈log2 N⌉ target qubits starting in |1⟩, m = 2t counting qubits with Hadamards, one controlled multiply-by-(a^(2^j) mod N) per counting qubit, an inverse QFT, and a measurement of the counting register. 8,192 shots per case, fixed seeds. See `quantum/README.md`.

**What it shows.** How the algorithm works: measured numbers y cluster near multiples of Q/r, where r is the order of a mod N, and ordinary arithmetic turns them into r and then into the factors.

**What it does not show.**
- Aer is a classical simulator, not a quantum computer. Nothing here runs on quantum hardware.
- There is no quantum speed-up: simulating the circuit costs more than climbing the staircase for numbers this small.
- Each controlled multiplication is an exact small-register multiplication oracle (one unitary gate built from the known multiplication table of a^(2^j) mod N), not a scalable modular-exponentiation circuit. A real attack would need a reversible arithmetic circuit and error correction.
- It is not an attack on RSA-2048. No current quantum computer can factor RSA-2048.

**QPE and the QFT.** The counting register picks up phases e^(2πi·k/r); the inverse QFT turns those phases into a peaked distribution over y. In the scene's words: it sets up the steps so that wrong answers cancel and the repeat stands out. It does not try every answer and read them all out: one run gives one number.

**Classical post-processing** (`src/core/shor.mjs`, `recoverOrder()`, from the measured counts only): skip y = 0; continued-fraction convergents of y/Q with denominators up to N; check each candidate with a^r mod N = 1; combine denominators across outcomes with the least common multiple when an outcome gives only a divisor; reduce a verified multiple to the smallest order; otherwise report "not enough measurement evidence". Never falls back to the classically computed period. Then: r odd → dead end; x = a^(r/2) mod N; x = N − 1 → dead end; p = gcd(x − 1, N), q = gcd(x + 1, N), accepted only if 1 < p, q < N and p·q = N.

**Three data sources, kept apart.**
1. The teaching sequence: `remainders()`, the staircase climbed by hand (classical, step by step). `climbAttack()` finishes from it; it is never shown as a measurement.
2. The ideal theory: `theoreticalQpeDistribution()`, the exact probabilities calculated from the known period. Labelled "ideal theory".
3. The measurement: the Aer counts. Labelled "Aer measurements". `shorAttack()` uses nothing else; with no valid artifact it says "simulation not available".

**Agreement with theory.** For S shots, each outcome's measured share has standard deviation √(p(1 − p)/S). By Jensen's inequality the expected total variation distance between the measured shares and the ideal probabilities is at most ½ Σ √(p(1 − p)/S). We accept a measured distribution if its distance is at most 1.5 times that bound. All 18 cases and the two second-seed runs pass (`quantum/artifacts/verification.json`).

## RSA (Scene 1)

Toy RSA with real arithmetic (`src/core/rsa.mjs`): two primes from the tray, N = p·q, e the smallest odd number sharing no factor with φ = (p − 1)(q − 1) (3 for 55), d its inverse mod φ. The 617-digit number is the public modulus of a real RSA-2048 key made on this laptop; no known method can feasibly factor a properly made RSA-2048 number with today's publicly known computers. Real systems use RSA or ECDH only to protect an AES key (envelope encryption).

## The grid: shortest vectors (Scene 4)

A 2D and a 3D lattice with a long public basis and a short secret basis (`src/core/lattice.mjs`). `shortestHop()` searches every combination of −8 to 8 steps. The 17^d count is naive guessing (every step count on every arrow); it is not how hard ML-KEM is to attack. Lattice reduction does far better than guessing, and published security estimates come from such attacks.

### Shortest hop, proven (V9 2.3)

`provenShortest(B)`: any lattice vector is v = c·B, so c = v·adj(B)/det(B). By Cauchy–Schwarz, for |v|² ≤ L²: cᵢ²·det(B)² ≤ L²·|column i of adj(B)|². Starting from L² = the shortest basis vector's squared length, every whole c inside those bounds is tried, in exact integer arithmetic. This finds the true shortest nonzero vector of these small lattices (√5 for all four bases), not only the shortest within the steppers' range of −8 to 8.

## LWE (Scene 5)

A teaching toy (`src/core/lwe.mjs`): n = 8 secret numbers, m = 16 clues, q = 257. The attacker on screen is one method, a direct equation solver (Gaussian elimination mod q on the first 8 clues). It is small enough to break by guessing; it is not secure. It shows how noise stops this particular method while the Keeper, who knows s, can still read.

### The meters' experiment (V9 2.2)

- Per trial: a fresh secret of n = 8 numbers, m = 16 clues, q = 257; each error is a rounded normal sample with the slider's spread σ (0, then 1 to 128 on a log scale).
- Equation solver: Gaussian elimination mod q on the first 8 clues; a success only if it returns the exact secret. A lock whose first 8 clues are dependent is counted as "stuck".
- Keeper: encodes one random bit by summing 4 random clues and adding 128 for a 1; decodes by subtracting the secret's part and rounding (between q/4 and 3q/4 → 1).
- 40 slider positions, rounds of 300 trials, up to 2,000 per position, in a Web Worker that yields between positions and can be stopped. The screen shows successes / trials and the 95% Wilson interval of the nearest position.
- With no noise the solver succeeds with probability ∏(1 − 257⁻ⁱ), i = 1…8 ≈ 99.61% (exact; `solvableChance()`). A 4,000-trial test confirms the Wilson interval contains it and that every miss is "stuck".
- Seeds: tests use fixed seeds; interactive runs use a fresh random seed per visit, shown in Go deeper, or `?seed=N` to repeat a run.

## Module-LWE and ML-KEM

ML-KEM-768 (FIPS 203) is built on Module-LWE with rank k = 3, polynomials of n = 256 coefficients, modulus q = 3,329: k·n = 768 numbers. It is not a plain 768-dimensional grid puzzle. Its security rests on the hardness of Module-LWE, a well-studied assumption, not a proof. ML-KEM is not "unbreakable"; there is no known practical attack, classical or quantum.

## Scene 6: the Fourier chart

A classical discrete Fourier transform of 256 public numbers from each lock (`src/core/fourier.mjs`). RSA's remainder sequence repeats; the toy LWE sequence shows no simple repeat. An analogy, not an attack and not a proof. The real quantum transform is in Scene 3.

## X-Wing, the TLS hybrid and ML-DSA

See `docs/CRYPTO_DESIGN.md`. X-Wing (ML-KEM-768 + X25519) locks the file envelopes; X25519MLKEM768 (RFC 10024) is the TLS 1.3 group the bank's website offers. ML-DSA-65 (FIPS 204) stamps Scene 8's relocked file. One quantum-safe handshake does not make an organisation quantum-safe, and relocking does not protect copies already stolen.
