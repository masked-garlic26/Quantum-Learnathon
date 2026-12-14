"""Verify Relock's Shor artifacts and the circuit that made them.

The validation layer: unlike the generator, it may use the known order (to
build the ideal distribution) and the prime factors (to check the result).

Checks:
  1. Each controlled multiplier is a permutation of the full 2^(t+1) basis,
     and acts as x -> a^(2^j) x mod N on x < N when the control is 1.
  2. The controlled powers equal a^(2^j) mod N (checked against repeated multiplication).
  3. The inverse QFT and the bit order: a one-qubit-target phase-estimation
     circuit with a known phase k/2^m measures exactly y = k, read as int(bitstring, 2).
  4. Every artifact: schema fields, counts add up to the shots, the generator
     hash matches this generator, and the counts agree with the ideal theory
     (total variation distance within the tolerance in docs/SCIENTIFIC_MODEL.md).
  5. Seed runs: a second seed gives different counts that still agree.

Writes quantum/artifacts/verification.json. Exit code 1 on any failure.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate
from qiskit.quantum_info import Operator
from qiskit_aer import AerSimulator

sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_shor_artifacts as gen  # noqa: E402

ART = gen.OUT
problems: list[str] = []
report: dict = {"checks": {}, "artifacts": {}}


def check(name: str, ok: bool, detail: str = "") -> None:
    report["checks"][name] = {"ok": bool(ok), **({"detail": detail} if detail else {})}
    if not ok:
        problems.append(f"{name}: {detail}")


def order(a: int, N: int) -> int:  # validation only
    r, v = 1, a % N
    while v != 1:
        v = (v * a) % N
        r += 1
    return r


def ideal(a: int, N: int, Q: int) -> np.ndarray:
    r = order(a, N)
    y = np.arange(Q)
    theta = 2 * np.pi * y * r / Q
    s = np.sin(theta / 2)
    total = np.zeros(Q)
    for x0 in range(r):
        m = math.ceil((Q - x0) / r)
        with np.errstate(divide="ignore", invalid="ignore"):
            term = np.where(np.abs(s) < 1e-12, m * m, (np.sin(m * theta / 2) / s) ** 2)
        total += term
    return total / (Q * Q)


def tvd_and_tol(counts: dict, p: np.ndarray, shots: int) -> tuple[float, float]:
    emp = np.zeros_like(p)
    for bits, n in counts.items():
        emp[int(bits, 2)] += n / shots
    tvd = 0.5 * float(np.abs(emp - p).sum())
    tol = 1.5 * 0.5 * float(np.sqrt(p * (1 - p) / shots).sum())
    return tvd, tol


# 1 and 2: the multipliers
perm_ok, power_ok = True, True
for N, starts in gen.CASES.items():
    t, m = gen.sizes(N)
    for a in starts:
        b = 1
        for j in range(m):
            expected = a
            for _ in range(j):
                expected = (expected * expected) % N
            if pow(a, 2**j, N) != expected:
                power_ok = False
            U = gen.controlled_multiplier(pow(a, 2**j, N), N, t).to_matrix()
            if not (np.allclose(U @ U.conj().T, np.eye(len(U))) and np.all((np.abs(U) > 0.5).sum(axis=0) == 1) and np.all((np.abs(U) > 0.5).sum(axis=1) == 1)):
                perm_ok = False
            dim_t = 2**t
            for x in range(dim_t):
                col_c0 = int(np.argmax(np.abs(U[:, x])))
                col_c1 = int(np.argmax(np.abs(U[:, dim_t + x])))
                want = dim_t + ((pow(a, 2**j, N) * x) % N if x < N else x)
                if col_c0 != x or col_c1 != want:
                    perm_ok = False
check("multipliers are permutations of the full target basis, x -> a^(2^j) x mod N", perm_ok)
check("controlled powers equal a^(2^j) mod N", power_ok)

# 3: inverse QFT and bit order, with known phases
sim = AerSimulator(method="statevector", seed_simulator=7)
bit_ok = True
for m in (4, 6):
    for k in (1, 3, 2 ** (m - 1) + 1):
        c = QuantumRegister(m, "c")
        tq = QuantumRegister(1, "t")
        out = ClassicalRegister(m, "y")
        qc = QuantumCircuit(c, tq, out)
        qc.x(tq[0])
        qc.h(c)
        for j in range(m):
            qc.cp(2 * np.pi * k * (2**j) / 2**m, c[j], tq[0])  # eigenphase k/2^m of a phase gate on |1>
        qc.append(QFTGate(m).inverse(), c)
        qc.measure(c, out)
        got = sim.run(transpile(qc, sim, seed_transpiler=1), shots=64).result().get_counts()
        if list(got.keys()) != [format(k, f"0{m}b")] or int(next(iter(got)), 2) != k:
            bit_ok = False
qft_ok = all(np.allclose(Operator(QFTGate(m)).data @ Operator(QFTGate(m).inverse()).data, np.eye(2**m)) for m in (3, 5))
check("inverse QFT undoes the QFT", qft_ok)
check("bit order: known phase k/2^m measures y = int(bitstring, 2) = k", bit_ok)

# 4: every artifact
h = gen.generator_hash()
for f in sorted(ART.glob("*.json")):
    art = json.loads(f.read_text(encoding="utf-8"))
    N, a, Q, shots = art["N"], art["a"], art["Q"], art["shots"]
    p = ideal(a, N, Q)
    tvd, tol = tvd_and_tol(art["counts"], p, shots)
    entry = {
        "N": N, "a": a, "Q": Q, "shots": shots, "seed": art["seeds"]["simulator"],
        "sum_ok": sum(art["counts"].values()) == shots,
        "generator_hash_ok": art["generator_sha256"] == h,
        "tvd": round(tvd, 5), "tolerance": round(tol, 5), "agrees": tvd <= tol,
        "distinct_outcomes": len(art["counts"]),
    }
    report["artifacts"][f.name] = entry
    if not (entry["sum_ok"] and entry["generator_hash_ok"] and entry["agrees"]):
        problems.append(f"{f.name}: {entry}")

# 5: seed runs
for base in ("N55-a12", "N55-a2"):
    one, two = ART / f"{base}.json", ART / f"{base}-seed2.json"
    if one.exists() and two.exists():
        c1 = json.loads(one.read_text())["counts"]
        c2 = json.loads(two.read_text())["counts"]
        check(f"{base}: a different seed changes the counts", c1 != c2)

report["generator_sha256"] = h
report["ok"] = not problems
report["problems"] = problems
(gen.HERE / "artifacts" / "verification.json").write_text(json.dumps(report, indent=1) + "\n", encoding="utf-8")
print("OK" if not problems else "FAILED:\n  " + "\n  ".join(problems))
sys.exit(1 if problems else 0)
