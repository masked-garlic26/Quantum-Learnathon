// Shor's attack on small numbers. The attacker only ever receives public
// numbers: N and a chosen starting number a. Never the primes.
//
// Three separate data sources, never mixed:
//   1. The teaching sequence: remainders(), climbed by hand, step by step
//      (Scene 3's walkthrough). climbAttack() finishes the attack from it.
//   2. The ideal theory: theoreticalQpeDistribution(), calculated from the
//      known period. Not a measurement.
//   3. The measurement: real counts from a Qiskit Aer simulation, read from a
//      committed artifact (qiskitArtifacts.mjs). recoverOrder() reads the
//      period from those counts only, and shorAttack() uses nothing else.

import { gcd, modPow } from "./rsa.mjs";
import { getArtifact, measuredOutcomes } from "./qiskitArtifacts.mjs";

/**
 * Register sizes for N: t = ceil(log2 N) target qubits, m = 2t counting
 * qubits, Q = 2^m possible measured numbers.
 * @param {number} N
 */
export function sizesFor(N) {
  const t = Math.ceil(Math.log2(N));
  const m = 2 * t;
  return { t, m, Q: 2 ** m, qubits: t + m };
}

/**
 * Keep multiplying by a; each time keep what's left after dividing by N.
 * Starts at a^1 and stops at the first 1: for a = 12, N = 55 that is 12, 34, 23, 1.
 * The teaching sequence (climbed by hand). Never used to make or read a measurement.
 * @param {number} a @param {number} N @param {number} [limit]
 * @returns {number[]}
 */
export function remainders(a, N, limit = 1000) {
  const out = [];
  let v = a % N;
  for (let k = 0; k < limit; k++) {
    out.push(v);
    if (v === 1) return out;
    v = (v * a) % N;
  }
  return out;
}

/**
 * The ideal probabilities of each measured number y (0 to Q − 1) after the
 * inverse QFT, calculated from the known period. Not a measurement: it is
 * the reference the Aer counts are compared with.
 * @param {number} a @param {number} N @param {number} [q]
 * @returns {Float64Array} probabilities, summing to 1
 */
export function theoreticalQpeDistribution(a, N, q = sizesFor(N).Q) {
  const r = remainders(a, N).length; // the known period: theory only
  const p = new Float64Array(q);
  for (let y = 0; y < q; y++) {
    const theta = (2 * Math.PI * y * r) / q;
    const s = Math.sin(theta / 2);
    let total = 0;
    for (let x0 = 0; x0 < r; x0++) {
      const m = Math.ceil((q - x0) / r); // how many x in 0..q-1 have f(x) = f(x0)
      total += Math.abs(s) < 1e-12 ? m * m : (Math.sin((m * theta) / 2) / s) ** 2;
    }
    p[y] = total / (q * q);
  }
  return p;
}

/**
 * The best fraction k/r ≈ y/q with r ≤ maxDen (continued fractions).
 * @param {number} y @param {number} q @param {number} maxDen
 */
export function bestFraction(y, q, maxDen) {
  const c = convergents(y, q, maxDen);
  return c.length ? c[c.length - 1] : { num: 0, den: 1 };
}

/**
 * Every continued-fraction convergent of y/q whose denominator is at most maxDen.
 * @param {number} y @param {number} q @param {number} maxDen
 * @returns {{ num: number, den: number }[]}
 */
export function convergents(y, q, maxDen) {
  const out = [];
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let [num, den] = [y, q];
  while (den) {
    const a = Math.floor(num / den);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    [h0, h1, k0, k1] = [h1, h2, k1, k2];
    out.push({ num: h1, den: k1 });
    [num, den] = [den, num - a * den];
  }
  return out;
}

const lcm = (a, b) => (a / Number(gcd(BigInt(a), BigInt(b)))) * b;
const returnsToOne = (a, r, N) => r > 0 && modPow(BigInt(a), BigInt(r), BigInt(N)) === 1n;

/** The smallest r' dividing a verified multiple r with a^r' mod N = 1. */
function reduceOrder(a, r, N) {
  let best = r;
  for (let p = 2; p <= best; p++) {
    while (best % p === 0 && returnsToOne(a, best / p, N)) best /= p;
  }
  return best;
}

/**
 * Reads the order (the beat) from measured outcomes only.
 *   1. y is the measured integer; the phase estimate is y/Q.
 *   2. y = 0 is skipped for recovery (its count is still shown).
 *   3. Continued-fraction convergents of y/Q, denominators up to N.
 *   4. Each candidate r is checked with modular exponentiation (public a and N only).
 *   5. Denominators are combined across outcomes (least common multiple) when
 *      one outcome gives only a divisor of the order.
 *   6. A verified multiple is reduced to the smallest order by testing its divisors.
 *   7. The smallest verified r, or null ("not enough measurement evidence").
 *      Never falls back to a classically computed period.
 * @param {{ y: number, count: number }[]} outcomes @param {number} a @param {number} N @param {number} Q
 * @returns {{ r: number | null, trace: { y: number, count: number, fraction: string, convergents: string[], candidate: number | null, check: string, result: string }[] }}
 */
export function recoverOrder(outcomes, a, N, Q) {
  const trace = [];
  if (!Array.isArray(outcomes) || !Number.isInteger(Q) || Q < 2 || !Number.isInteger(N) || !Number.isInteger(a)) return { r: null, trace };
  const clean = outcomes.filter((o) => Number.isInteger(o?.y) && o.y >= 0 && o.y < Q && Number.isInteger(o.count) && o.count > 0);
  // Most often measured first; ties by y, so the trace is deterministic.
  const order = [...clean].sort((u, v) => v.count - u.count || u.y - v.y);
  let best = null;
  let combined = 1;
  for (const o of order) {
    if (o.y === 0) {
      trace.push({ y: 0, count: o.count, fraction: `0/${Q}`, convergents: [], candidate: null, check: "", result: "skipped: 0 carries no information about the beat" });
      continue;
    }
    const conv = convergents(o.y, Q, N).filter((c) => c.den > 1);
    let found = null;
    let check = "";
    for (const c of conv) {
      if (returnsToOne(a, c.den, N)) {
        found = reduceOrder(a, c.den, N);
        check = `${a}^${c.den} mod ${N} = 1`;
        break;
      }
    }
    let result;
    if (found !== null) result = `beat ${found}`;
    else {
      // Only a divisor of the order? Combine with earlier outcomes.
      const d = conv.length ? conv[conv.length - 1].den : 1;
      const next = lcm(combined, d);
      combined = next <= N ? next : d;
      if (combined > 1 && returnsToOne(a, combined, N)) {
        found = reduceOrder(a, combined, N);
        check = `${a}^${combined} mod ${N} = 1 (least common multiple of denominators)`;
        result = `beat ${found}, combining outcomes`;
      } else {
        check = conv.length ? `${a}^${d} mod ${N} ≠ 1` : "no fraction with a small enough denominator";
        result = "not yet";
      }
    }
    trace.push({ y: o.y, count: o.count, fraction: `${o.y}/${Q}`, convergents: conv.map((c) => `${c.num}/${c.den}`), candidate: found, check, result });
    if (found !== null && (best === null || found < best)) best = found;
    if (trace.length >= 24) break; // the most frequent outcomes are plenty
  }
  return { r: best, trace };
}

/** Total variation distance between measured counts and ideal probabilities. */
export function totalVariation(outcomes, ideal, shots) {
  const seen = new Map(outcomes.map((o) => [o.y, o.count / shots]));
  let d = 0;
  for (let y = 0; y < ideal.length; y++) d += Math.abs((seen.get(y) ?? 0) - ideal[y]);
  return d / 2;
}

/**
 * How far finite-shot counts may sit from the ideal and still agree. With S
 * shots, each outcome's share has standard deviation sqrt(p(1 − p)/S), and the
 * expected distance is at most ½ Σ of those (Jensen). We allow 1.5 times that bound.
 */
export function totalVariationTolerance(ideal, shots) {
  let s = 0;
  for (const p of ideal) s += Math.sqrt((p * (1 - p)) / shots);
  return 1.5 * 0.5 * s;
}

/**
 * The classical finish, from an order r: halfway, neighbours, gcd.
 * Shared by the measured attack and the hand-climbed teaching path.
 */
function finish(a, N, period, base) {
  if (period === null) return { ...base, outcome: "dead-end", period, halfway: null, neighbours: null, factors: null, failsAt: "beat", reason: base.reason ?? "No clear beat. Pick another." };
  if (period % 2 === 1) {
    return { ...base, outcome: "dead-end", period, halfway: null, neighbours: null, factors: null, failsAt: "beat",
      reason: `The beat is ${period}, an odd number, so there's no halfway point. Pick another.` };
  }
  const halfway = Number(modPow(BigInt(a), BigInt(period / 2), BigInt(N)));
  /** @type {[number, number]} */
  const neighbours = [halfway - 1, halfway + 1];
  if (halfway === 1 || halfway === N - 1) {
    return { ...base, outcome: "dead-end", period, halfway, neighbours, factors: null, failsAt: "halfway",
      reason: halfway === 1
        ? `Halfway is 1 already, so ${period} isn't the beat. Pick another.`
        : `Halfway is ${halfway}, which is ${N} − 1. Its neighbours are ${neighbours[0]} and ${neighbours[1]}, and ${N} is the public number itself, so they tell us nothing. Real attacks just pick another starting number.` };
  }
  const f1 = Number(gcd(BigInt(neighbours[0]), BigInt(N)));
  const f2 = Number(gcd(BigInt(neighbours[1]), BigInt(N)));
  const ok = f1 > 1 && f2 > 1 && f1 < N && f2 < N && f1 * f2 === N;
  if (!ok) return { ...base, outcome: "dead-end", period, halfway, neighbours, factors: null, failsAt: "halfway", reason: "The neighbours don't split the number. Pick another." };
  return {
    ...base, outcome: "broken", period, halfway, neighbours, failsAt: null,
    factors: /** @type {[number, number]} */ ([f1, f2].sort((x, y) => x - y)),
    reason: `${neighbours[0]} shares ${f1} with ${N}. ${neighbours[1]} shares ${f2} with ${N}.`,
  };
}

function lucky(a, N, source) {
  const g = Number(gcd(BigInt(a), BigInt(N)));
  if (g === 1) return null;
  const f = [g, N / g].sort((x, y) => x - y);
  return {
    outcome: "lucky", source, a, N, measurement: null, trace: [], period: null, halfway: null, neighbours: null,
    factors: /** @type {[number, number]} */ (f), failsAt: "start",
    reason: `That number already shares ${g} with ${N}. That's luck, not the method.`,
  };
}

/**
 * Shor's attack from a Qiskit Aer measurement. Receives only the public N and
 * a, and the measured counts. The period comes from recoverOrder() on those
 * counts; with no valid artifact the result is "no-simulation".
 * @param {number} a @param {number} N @param {any} [artifact]
 * @returns {{
 *   outcome: "broken" | "dead-end" | "lucky" | "no-simulation",
 *   source: "aer" | "climb",
 *   a: number, N: number,
 *   measurement: { Q: number, m: number, t: number, qubits: number, shots: number, outcomes: { bits: string, y: number, count: number }[], artifact: any } | null,
 *   trace: any[],
 *   period: number | null,
 *   halfway: number | null,
 *   neighbours: [number, number] | null,
 *   factors: [number, number] | null,
 *   failsAt: "start" | "beat" | "halfway" | null,
 *   reason: string,
 * }}
 * failsAt names the step that fails: "start" (the number already shares a
 * prime with N, so there is nothing to find), "beat" (no clear beat, or an
 * odd one), "halfway" (halfway is N − 1), or null when it works.
 */
export function shorAttack(a, N, artifact = getArtifact(N, a)) {
  const l = lucky(a, N, "aer");
  if (l) return l;
  if (!artifact) {
    return { outcome: "no-simulation", source: "aer", a, N, measurement: null, trace: [], period: null, halfway: null, neighbours: null, factors: null, failsAt: "beat",
      reason: "Simulation not available for this starting number." };
  }
  const outcomes = measuredOutcomes(artifact);
  const { r, trace } = recoverOrder(outcomes, a, N, artifact.Q);
  const measurement = { Q: artifact.Q, m: artifact.m, t: artifact.t, qubits: artifact.qubits, shots: artifact.shots, outcomes, artifact };
  return finish(a, N, r, { source: "aer", a, N, measurement, trace, reason: r === null ? "Not enough measurement evidence: the measured numbers don't pin down the beat. Pick another." : undefined });
}

/**
 * The same attack, finished from the staircase climbed by hand (the teaching
 * sequence). Classical, step by step: fine for tiny N, hopeless for real ones.
 * Never shown as a measurement.
 * @param {number} a @param {number} N
 */
export function climbAttack(a, N) {
  const l = lucky(a, N, "climb");
  if (l) return l;
  const loop = remainders(a, N);
  const period = loop[loop.length - 1] === 1 ? loop.length : null;
  return finish(a, N, period, { source: "climb", a, N, measurement: null, trace: [] });
}

/**
 * The classical step on its own: from an order r to the factors, or the reason it's a dead end.
 * @param {number} a @param {number} N @param {number | null} r
 */
export const factorsFromOrder = (a, N, r) => finish(a, N, r, { source: "aer", a, N, measurement: null, trace: [] });
