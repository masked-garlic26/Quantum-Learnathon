# quantum/: the Shor order-finding artifacts

An isolated build tool. It runs a real Qiskit circuit for small order-finding problems on **Qiskit Aer**, a classical simulator, and writes the counts to JSON files that the app reads. **The app never runs Python**: `npm run demo` needs only Node. Aer is not quantum hardware, and nothing here shows a quantum speed-up or an attack on RSA-2048.

## Pinned versions

Installed clean on Windows 11 with 64-bit Python **3.12.10** (Python 3.14 was not installed on this machine; the setup script tries 3.14, 3.13, then 3.12):

| Package | Version |
|---|---|
| qiskit | 2.6.3 |
| qiskit-aer | 0.18.4 |
| numpy | 2.5.5 |

No Jupyter, no IBM cloud runtime, no credentials, no GPU packages.

## Windows (PowerShell)

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-qiskit.ps1
.\.venv-qiskit\Scripts\python.exe quantum\generate_shor_artifacts.py
.\.venv-qiskit\Scripts\python.exe quantum\generate_shor_artifacts.py --only 55:12 --seed 2024 --suffix seed2
.\.venv-qiskit\Scripts\python.exe quantum\generate_shor_artifacts.py --only 55:2 --seed 2024 --suffix seed2
.\.venv-qiskit\Scripts\python.exe quantum\verify_shor_artifacts.py
npm test
```

By hand instead of the script: `py -3.12 -m venv .venv-qiskit`, `.\.venv-qiskit\Scripts\Activate.ps1`, `python -m pip install --upgrade pip`, `python -m pip install -r quantum\requirements.txt`.

`.venv-qiskit/` is never committed (`.gitignore`).

## The circuit

Order finding by phase estimation, from the public N and a only (gcd(a, N) = 1):

- Target register: t = ⌈log2 N⌉ qubits, starting in |1⟩.
- Counting register: m = 2t qubits, each with a Hadamard gate.
- For each counting qubit j: a controlled multiply-by-(a^(2^j) mod N) on the target, built as **one unitary gate on 1 + t qubits** (512 × 512 at most). It maps x → (a^(2^j)·x) mod N for x < N and leaves N ≤ x < 2^t alone, so it is a permutation and unitary. This is **an exact small-register multiplication oracle**, not a scalable modular-exponentiation circuit. Aer runs unitary gates directly.
- An inverse QFT on the counting register (`QFTGate(m).inverse()`), then the counting register is measured.

The generator never uses the remainder sequence, the known period or the prime factors (a Node test reads the file to check).

| N | t | m | Q = 2^m | qubits |
|---|---|---|---|---|
| 35, 55 | 6 | 12 | 4,096 | 18 |
| 65, 77, 91 | 7 | 14 | 16,384 | 21 |
| 143 | 8 | 16 | 65,536 | 24 |

**Bit order.** Qiskit is little-endian: counting qubit j is measured into classical bit j, and classical bit 0 is the rightmost character of a counts bitstring. So the measured integer is `y = int(bitstring, 2)` and the phase estimate is y/Q. `verify_shor_artifacts.py` checks this with known phases, and `src/core/qiskit.test.mjs` checks the parser.

## Cases, shots and seeds

- The 18 (N, a) cases: the three starting numbers per N in `STARTS` (`src/core/pairs.mjs`), mirrored in `CASES` in the generator (a test checks they match).
- 8,192 shots per case, the same for every case.
- `AerSimulator(method="statevector")` on CPU; simulator seed 1789, transpiler seed 1729, optimisation level 1.
- Two extra runs with simulator seed 2024 (`N55-a12-seed2.json`, `N55-a2-seed2.json`) show that a different seed changes the counts and still agrees with the theory.

Timings on this laptop (CPU): N = 55, a = 12: 0.3 s. N = 143, a = 21: 19.7 s (first timing run), 20.1 s in the full run. N = 143, a = 2: 126 s. All 18 cases: about 5 minutes.

## Artifact schema (`relock-shor-aer/1`)

Compact JSON, one file per case, `artifacts/shor/N{N}-a{a}[-variant].json`:

| Field | Meaning |
|---|---|
| `schema` | `"relock-shor-aer/1"` |
| `N`, `a`, `t`, `m`, `Q`, `qubits` | the public inputs and register sizes |
| `shots` | 8192 |
| `backend`, `method`, `device` | `AerSimulator`, `statevector`, `CPU` |
| `versions` | qiskit, qiskit_aer, numpy, python |
| `seeds` | `{ simulator, transpiler }` |
| `optimization_level` | the transpiler's |
| `circuit` | `depth`, `ops` (operation counts after transpiling), the oracle and inverse-QFT descriptions |
| `bit_order` | the sentence above |
| `seconds` | how long the simulation took |
| `generator_sha256` | SHA-256 of `generate_shor_artifacts.py` (line endings normalised) |
| `counts` | `{ bitstring: count }`, sorted by bitstring, exactly as Aer returned them |

`artifacts/verification.json` is written by the verifier: each check, each artifact's total variation distance from the ideal theory and its tolerance.

## How the app uses them

`src/core/qiskitArtifacts.mjs` loads and validates each file; a missing or invalid file means "simulation not available", never the ideal chart. `src/core/shor.mjs` `recoverOrder()` reads the beat from the measured counts only (continued fractions, checked with modular exponentiation, combined across outcomes, reduced to the smallest order). `theoreticalQpeDistribution()` is the ideal reference, labelled "ideal theory" on screen.
