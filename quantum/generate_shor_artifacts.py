"""Generate Relock's Shor order-finding artifacts on Qiskit Aer.

An isolated build tool. The app never runs Python; it reads the JSON written here.

Inputs are only the public N and a (gcd(a, N) = 1) and the size settings.
This file never computes the order, never uses the prime factors and never
imports the app's remainder sequence. A Node test reads this file to check that.

The circuit (order finding by phase estimation):
  * target register: t = ceil(log2 N) qubits, starting in |1>
  * counting register: m = 2t qubits, each with a Hadamard gate
  * for each counting qubit j: a controlled multiply-by-(a^(2^j) mod N) on the
    target, built as ONE unitary gate on 1 + t qubits (an exact small-register
    multiplication oracle, not a scalable modular-exponentiation circuit):
        x -> (a^(2^j) * x) mod N  for x < N,     x -> x  for N <= x < 2^t
  * an inverse QFT on the counting register (QFTGate(m).inverse())
  * measure the counting register into classical bits 0..m-1

Bit order: Qiskit is little-endian. Counting qubit j is measured into
classical bit j, and in a counts bitstring classical bit 0 is the RIGHTMOST
character. So int(bitstring, 2) is the measured integer y, and the phase
estimate is y / 2^m.

Usage:
    python quantum/generate_shor_artifacts.py                 # all 18 cases
    python quantum/generate_shor_artifacts.py --only 55:12     # one case
    python quantum/generate_shor_artifacts.py --only 55:12 --seed 2024 --suffix seed2
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import platform
import sys
import time
from pathlib import Path

import numpy as np
import qiskit
import qiskit_aer
from qiskit import ClassicalRegister, QuantumCircuit, QuantumRegister, transpile
from qiskit.circuit.library import QFTGate, UnitaryGate
from qiskit_aer import AerSimulator

SCHEMA = "relock-shor-aer/1"
HERE = Path(__file__).resolve().parent
OUT = HERE / "artifacts" / "shor"

# The 18 public (N, a) cases: the three starting numbers Scene 3 offers for
# each N. Kept in step with STARTS in src/core/pairs.mjs (a Node test checks).
CASES = {
    35: (8, 2, 19),
    55: (12, 2, 19),
    65: (12, 3, 2),
    77: (12, 2, 6),
    91: (8, 2, 10),
    143: (21, 2, 10),
}

SHOTS = 8192
SEED_SIMULATOR = 1789
SEED_TRANSPILER = 1729
OPTIMIZATION_LEVEL = 1


def sizes(N: int) -> tuple[int, int]:
    """t = ceil(log2 N) target qubits, m = 2t counting qubits."""
    t = math.ceil(math.log2(N))
    return t, 2 * t


def controlled_multiplier(b: int, N: int, t: int) -> UnitaryGate:
    """|c>|x> -> |c>|b*x mod N> when c = 1 and x < N; identity otherwise.

    The gate acts on qargs [target_0 .. target_{t-1}, control]. In Qiskit's
    little-endian convention the basis index is x + 2^t * c.
    """
    if math.gcd(b, N) != 1:
        raise ValueError(f"gcd({b}, {N}) != 1: multiplying would not be a permutation")
    dim_t = 2**t
    perm = np.arange(2 * dim_t)
    for x in range(N):
        perm[dim_t + x] = dim_t + (b * x) % N
    if sorted(perm.tolist()) != list(range(2 * dim_t)):
        raise AssertionError("not a permutation")
    U = np.zeros((2 * dim_t, 2 * dim_t), dtype=complex)
    U[perm, np.arange(2 * dim_t)] = 1.0
    return UnitaryGate(U, label=f"x{b} mod {N}")


def order_finding_circuit(N: int, a: int) -> QuantumCircuit:
    if math.gcd(a, N) != 1:
        raise ValueError(f"gcd({a}, {N}) != 1")
    t, m = sizes(N)
    count = QuantumRegister(m, "count")
    target = QuantumRegister(t, "target")
    out = ClassicalRegister(m, "y")
    qc = QuantumCircuit(count, target, out)
    qc.x(target[0])  # |1>
    qc.h(count)
    for j in range(m):
        b = pow(a, 2**j, N)  # a^(2^j) mod N, by repeated squaring of public numbers
        qc.append(controlled_multiplier(b, N, t), [*target, count[j]])
    qc.append(QFTGate(m).inverse(), count)
    qc.measure(count, out)
    return qc


def generator_hash() -> str:
    return hashlib.sha256(Path(__file__).read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def run_case(N: int, a: int, seed_sim: int, seed_tr: int) -> dict:
    t, m = sizes(N)
    qc = order_finding_circuit(N, a)
    sim = AerSimulator(method="statevector", seed_simulator=seed_sim)
    started = time.perf_counter()
    tqc = transpile(qc, sim, optimization_level=OPTIMIZATION_LEVEL, seed_transpiler=seed_tr)
    result = sim.run(tqc, shots=SHOTS).result()
    seconds = time.perf_counter() - started
    counts = result.get_counts()
    if sum(counts.values()) != SHOTS:
        raise AssertionError("counts do not add up to the shot count")
    ordered = dict(sorted(counts.items()))  # deterministic: by bitstring
    return {
        "schema": SCHEMA,
        "N": N,
        "a": a,
        "t": t,
        "m": m,
        "Q": 2**m,
        "qubits": t + m,
        "shots": SHOTS,
        "backend": "AerSimulator",
        "method": result.results[0].metadata.get("method", "statevector"),
        "device": "CPU",
        "versions": {
            "qiskit": qiskit.__version__,
            "qiskit_aer": qiskit_aer.__version__,
            "numpy": np.__version__,
            "python": platform.python_version(),
        },
        "seeds": {"simulator": seed_sim, "transpiler": seed_tr},
        "optimization_level": OPTIMIZATION_LEVEL,
        "circuit": {
            "depth": tqc.depth(),
            "ops": dict(sorted((k, int(v)) for k, v in tqc.count_ops().items())),
            "oracle": "exact small-register multiplication oracle: one unitary gate on 1 + t qubits per counting qubit",
            "inverse_qft": "QFTGate(m).inverse()",
        },
        "bit_order": "little-endian: classical bit j = counting qubit j; bit 0 is the rightmost character; y = int(bitstring, 2)",
        "seconds": round(seconds, 3),
        "generator_sha256": generator_hash(),
        "counts": ordered,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="N:a, e.g. 55:12")
    ap.add_argument("--seed", type=int, default=SEED_SIMULATOR)
    ap.add_argument("--suffix", default="")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    todo = [(N, a) for N, starts in CASES.items() for a in starts]
    if args.only:
        n, x = (int(v) for v in args.only.split(":"))
        todo = [(n, x)]
    for N, a in todo:
        art = run_case(N, a, args.seed, SEED_TRANSPILER)
        name = f"N{N}-a{a}{'-' + args.suffix if args.suffix else ''}.json"
        (OUT / name).write_text(json.dumps(art, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"{name}: {art['qubits']} qubits, Q = {art['Q']}, {len(art['counts'])} distinct outcomes, {art['seconds']} s", flush=True)
    print(f"python {sys.version.split()[0]}, qiskit {qiskit.__version__}, qiskit-aer {qiskit_aer.__version__}")


if __name__ == "__main__":
    main()
