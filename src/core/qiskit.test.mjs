// V9 1.4: the real Shor order-finding circuit, simulated on Qiskit Aer.
// The artifacts are made by quantum/generate_shor_artifacts.py and checked by
// quantum/verify_shor_artifacts.py; these tests check them again from Node,
// where the app reads them. The prime factors appear here only to check results.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STARTS, pairFacts, PAIRS } from "./pairs.mjs";
import { SCHEMA, artifactName, artifactNames, bitsToY, getArtifact, measuredOutcomes, rawArtifact, validateArtifact } from "./qiskitArtifacts.mjs";
import { factorsFromOrder, recoverOrder, remainders, shorAttack, sizesFor, theoreticalQpeDistribution, totalVariation, totalVariationTolerance } from "./shor.mjs";

const CASES = Object.entries(STARTS).flatMap(([N, starts]) => starts.map((a) => [Number(N), a]));
const generator = readFileSync(new URL("../../quantum/generate_shor_artifacts.py", import.meta.url), "utf8");
const verification = JSON.parse(readFileSync(new URL("../../quantum/artifacts/verification.json", import.meta.url), "utf8"));
const primesOf = Object.fromEntries(PAIRS.map(([p, q]) => [p * q, [p, q]]));

describe("the Qiskit Aer artifacts", () => {
  it("all 18 (N, a) cases from STARTS have an artifact, and the generator lists the same cases", () => {
    expect(CASES).toHaveLength(18);
    for (const [N, a] of CASES) expect(getArtifact(N, a), artifactName(N, a)).not.toBeNull();
    const py = Object.fromEntries([...generator.matchAll(/^\s+(\d+): \((\d+), (\d+), (\d+)\),$/gm)].map((m) => [m[1], [+m[2], +m[3], +m[4]]]));
    expect(py).toEqual(Object.fromEntries(Object.entries(STARTS).map(([N, s]) => [N, [...s]])));
  });

  it("every committed artifact passes schema validation, with the real register sizes", () => {
    for (const name of artifactNames()) {
      const art = rawArtifact(name);
      expect(validateArtifact(art), name).toEqual([]);
      expect(art.schema).toBe(SCHEMA);
      const s = sizesFor(art.N);
      expect([art.t, art.m, art.Q, art.qubits]).toEqual([s.t, s.m, s.Q, s.qubits]);
      expect(art.shots).toBeGreaterThanOrEqual(8192);
      expect(art.backend).toBe("AerSimulator");
      expect(art.versions.qiskit).toMatch(/^\d+\.\d+/);
      expect(art.circuit.ops.unitary).toBe(art.m); // one multiplication oracle per counting qubit
    }
  });

  it("the register sizes follow m = 2⌈log2 N⌉ (not 4,096 for every case)", () => {
    expect([35, 55, 65, 77, 91, 143].map((N) => [sizesFor(N).t, sizesFor(N).m, sizesFor(N).Q, sizesFor(N).qubits])).toEqual([
      [6, 12, 4096, 18], [6, 12, 4096, 18], [7, 14, 16384, 21], [7, 14, 16384, 21], [7, 14, 16384, 21], [8, 16, 65536, 24],
    ]);
  });

  it("the counts add up to the shot count", () => {
    for (const name of artifactNames()) {
      const art = rawArtifact(name);
      expect(Object.values(art.counts).reduce((s, n) => s + n, 0), name).toBe(art.shots);
    }
  });

  it("bit order: Qiskit's little-endian bitstrings read as plain binary", () => {
    expect(bitsToY("010000000000")).toBe(1024);
    expect(bitsToY("000000000001")).toBe(1); // classical bit 0 is the rightmost character
    expect(verification.checks["bit order: known phase k/2^m measures y = int(bitstring, 2) = k"].ok).toBe(true);
  });

  it("N = 55, a = 12 lands only on the four expected spikes, 0, 1024, 2048 and 3072", () => {
    const out = measuredOutcomes(getArtifact(55, 12));
    expect(out.map((o) => o.y)).toEqual([0, 1024, 2048, 3072]);
    for (const o of out) expect(o.count / 8192).toBeGreaterThan(0.2);
  });

  it("the Aer counts agree with the ideal theory, within a tolerance set by the shot count", () => {
    for (const name of artifactNames()) {
      const art = rawArtifact(name);
      const ideal = theoreticalQpeDistribution(art.a, art.N, art.Q);
      const d = totalVariation(measuredOutcomes(art), ideal, art.shots);
      const tol = totalVariationTolerance(ideal, art.shots);
      expect(d, `${name}: distance ${d.toFixed(4)} vs ${tol.toFixed(4)}`).toBeLessThanOrEqual(tol);
    }
  });

  it("a different seed changes the counts but still agrees statistically", () => {
    for (const base of [[55, 12], [55, 2]]) {
      const one = getArtifact(base[0], base[1]);
      const two = getArtifact(base[0], base[1], "seed2");
      expect(two).not.toBeNull();
      expect(two.seeds.simulator).not.toBe(one.seeds.simulator);
      expect(JSON.stringify(two.counts)).not.toBe(JSON.stringify(one.counts));
      const ideal = theoreticalQpeDistribution(base[1], base[0], one.Q);
      expect(totalVariation(measuredOutcomes(two), ideal, two.shots)).toBeLessThanOrEqual(totalVariationTolerance(ideal, two.shots));
    }
  });

  it("the verifier ran on these exact artifacts and every check passed", () => {
    expect(verification.ok).toBe(true);
    for (const [name, c] of Object.entries(verification.checks)) expect(c.ok, name).toBe(true);
    for (const name of artifactNames()) expect(verification.artifacts[name]?.agrees, name).toBe(true);
    for (const name of artifactNames()) expect(rawArtifact(name).generator_sha256).toBe(verification.generator_sha256);
  });
});

describe("the generator", () => {
  it("never uses the remainder sequence, the known period or the prime factors", () => {
    const code = generator.replace(/"""[\s\S]*?"""/g, "").replace(/#.*$/gm, "");
    expect(code).not.toMatch(/remainders|period|order\(|factor|isPrime|\bp\s*\*\s*q\b|src\/core|pairs\.mjs/i);
    expect(code).not.toMatch(/^\s*(from|import)\s+(?!__future__|argparse|hashlib|json|math|platform|sys|time|pathlib|numpy|qiskit|qiskit_aer)/m);
    // the only arithmetic on a is a^(2^j) mod N for the oracles, and the gcd check
    expect(code).toMatch(/pow\(a, 2\*\*j, N\)/);
  });
});

describe("order recovery, from the measured counts only", () => {
  for (const [N, a] of CASES) {
    it(`N = ${N}, a = ${a}: the beat read from Aer's counts is the true order, and the finish is right`, () => {
      const r = shorAttack(a, N);
      expect(r.source).toBe("aer");
      expect(r.measurement.shots).toBe(8192);
      // validation layer: the true order and the primes, used only to check
      expect(r.period).toBe(remainders(a, N).length);
      if (r.outcome === "broken") {
        expect(r.factors).toEqual(primesOf[N]);
        expect(r.factors[0] * r.factors[1]).toBe(N);
      } else {
        expect(r.outcome).toBe("dead-end");
        expect(r.factors).toBeNull();
      }
      expect(r.trace.length).toBeGreaterThan(0);
    });
  }

  it("every working start from the table breaks its N; every dead end stays a dead end", () => {
    for (const [p, q] of PAIRS) {
      const f = pairFacts(p, q);
      expect(shorAttack(f.starts.works, f.N).outcome).toBe("broken");
      expect(shorAttack(f.starts.longer, f.N).outcome).toBe("broken");
      expect(shorAttack(f.starts.deadEnd, f.N).outcome).toBe("dead-end");
    }
  });

  it("odd orders and halfway = N − 1 are dead ends", () => {
    expect(factorsFromOrder(16, 55, 5)).toMatchObject({ outcome: "dead-end", failsAt: "beat", factors: null });
    expect(factorsFromOrder(19, 55, 10)).toMatchObject({ outcome: "dead-end", failsAt: "halfway", halfway: 54, factors: null });
    expect(factorsFromOrder(12, 55, 4)).toMatchObject({ outcome: "broken", factors: [5, 11] });
    // and from a real measurement: 16 mod 55 has an odd order, read from Aer's counts
    const odd = shorAttack(16, 55, getArtifact(55, 16, "odd"));
    expect([odd.source, odd.outcome, odd.period, odd.failsAt, odd.factors]).toEqual(["aer", "dead-end", 5, "beat", null]);
  });

  it("malformed or insufficient counts never produce factors", () => {
    const good = getArtifact(55, 12);
    // only y = 0: nothing to read
    const zero = { ...good, counts: { "000000000000": 8192 } };
    expect(validateArtifact(zero)).toEqual([]);
    const z = shorAttack(12, 55, zero);
    expect([z.outcome, z.factors, z.period]).toEqual(["dead-end", null, null]);
    expect(z.reason).toContain("Not enough measurement evidence");
    // malformed: wrong length, not binary, counts that don't add up, missing fields
    for (const bad of [
      { ...good, counts: { "0100": 8192 } },
      { ...good, counts: { "01000000000x": 8192 } },
      { ...good, counts: { "010000000000": 100 } },
      { ...good, counts: { "010000000000": -1, "000000000000": 8193 } },
      { ...good, Q: 4095 },
      { ...good, shots: 100, counts: { "010000000000": 100 } },
      { ...good, schema: "something-else" },
      { ...good, generator_sha256: "nope" },
    ]) expect(validateArtifact(bad).length).toBeGreaterThan(0);
    // recoverOrder ignores garbage and never invents a beat
    expect(recoverOrder([{ y: -3, count: 5 }, { y: 1.5, count: 2 }, { y: 99999, count: 9 }], 12, 55, 4096).r).toBeNull();
    expect(recoverOrder(null, 12, 55, 4096).r).toBeNull();
    // a missing artifact is "simulation not available", never the ideal chart
    const none = shorAttack(12, 55, null);
    expect([none.outcome, none.period, none.factors]).toEqual(["no-simulation", null, null]);
  });

  it("one outcome that gives only a divisor is combined with others (least common multiple)", () => {
    // a = 2 mod 55 has order 20. 1024/4096 = 1/4 gives 4 (a divisor); 2048/4096 gives 2; 3277 ≈ 4/5·4096 gives 5.
    const { r, trace } = recoverOrder([{ y: 1024, count: 9 }, { y: 3277, count: 8 }], 2, 55, 4096);
    expect(r).toBe(20);
    expect(trace.at(-1).result).toMatch(/combining/);
  });
});
