// Every number the master prompt states, checked against the code that
// computes it. If one of these fails, the screens would be showing a wrong number.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXAMPLE, gcd, lock, makeKeys, modInverse, modPow, unlock } from "./rsa.mjs";
import { bestFraction, climbAttack, recoverOrder, remainders, shorAttack, theoreticalQpeDistribution } from "./shor.mjs";
import { latticeNumbers, rsaNumbers, spectrum } from "./fourier.mjs";
import { BAD_2D, BAD_3D, FILM_MOVES_2D, GOOD_2D, GOOD_3D, combine, det, guessesToTry, length, shortestHop } from "./lattice.mjs";
import { MAX_SIGMA, ZONES, clueLines, hackerSolve, makeLock, meters, rng, sliderToSigma } from "./lwe.mjs";

describe("rsa", () => {
  it("5 and 11 give N = 55, e = 3, d = 27", () => {
    const k = makeKeys(5, 11);
    expect([k.n, k.e, k.d]).toEqual([55n, 3n, 27n]);
    expect([EXAMPLE.n, EXAMPLE.e, EXAMPLE.d]).toEqual([k.n, k.e, k.d]);
  });
  it("locks 9 into 14 and unlocks it back", () => {
    const k = makeKeys(5, 11);
    expect(lock(9, k)).toBe(14n);
    expect(unlock(14, k)).toBe(9n);
    expect(EXAMPLE.locked).toBe(14n);
  });
  it("every message 0 to 54 comes back unchanged, for every pair from the tray", () => {
    for (const [p, q] of [[5, 11], [5, 7], [7, 13], [11, 13], [5, 13], [7, 11]]) {
      const k = makeKeys(p, q);
      for (let m = 0n; m < k.n; m++) expect(unlock(lock(m, k), k)).toBe(m);
    }
  });
  it("refuses non-primes and repeats", () => {
    expect(() => makeKeys(4, 11)).toThrow();
    expect(() => makeKeys(5, 5)).toThrow();
  });
  it("helpers", () => {
    expect(gcd(33n, 55n)).toBe(11n);
    expect(modPow(12n, 2n, 55n)).toBe(34n);
    expect(modInverse(3n, 40n)).toBe(27n);
  });
  it("the real number has 617 digits and is not prime-looking-small", () => {
    const n = readFileSync(new URL("./real-617-digit-number.txt", import.meta.url), "utf8").trim();
    expect(n).toMatch(/^\d{617}$/);
    expect(BigInt(n) % 2n).toBe(1n);
  });
});

describe("shor", () => {
  it("12 mod 55 gives the remainders 12, 34, 23, 1", () => {
    expect(remainders(12, 55)).toEqual([12, 34, 23, 1]);
  });
  it("the spikes for a = 12 sit at 0, 1024, 2048 and 3072 out of 4096", () => {
    const p = theoreticalQpeDistribution(12, 55);
    const top = Array.from(p.keys()).sort((i, j) => p[j] - p[i]).slice(0, 4).sort((a, b) => a - b);
    expect(top).toEqual([0, 1024, 2048, 3072]);
    expect(p.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 6);
  });
  it("breaks 55 from public numbers only: beat 4, halfway 34, neighbours 33 and 35, factors 5 and 11", () => {
    const r = shorAttack(12, 55);
    expect(r.outcome).toBe("broken");
    expect(r.period).toBe(4);
    expect(r.halfway).toBe(34);
    expect(r.neighbours).toEqual([33, 35]);
    expect(r.factors).toEqual([5, 11]);
  });
  it("can fail: 54 has beat 2 and halfway 54, a dead end", () => {
    const r = climbAttack(54, 55);
    expect(r.outcome).toBe("dead-end");
    expect(r.factors).toBeNull();
  });
  it("a number sharing a prime with N is called a lucky guess, not the method", () => {
    const r = shorAttack(10, 55);
    expect([r.outcome, r.failsAt]).toEqual(["lucky", "start"]);
    expect(r.reason).toBe("That number already shares 5 with 55. That's luck, not the method.");
    // an odd beat fails at the beat itself
    const odd = climbAttack(16, 55); // 16 has beat 5
    expect([odd.outcome, odd.period, odd.failsAt]).toEqual(["dead-end", 5, "beat"]);
    expect(odd.reason).toBe("The beat is 5, an odd number, so there's no halfway point. Pick another.");
  });
  it("for every starting number, the period read from outcomes drawn from the ideal theory is the true one", () => {
    // 64 outcomes drawn (seeded) from the ideal distribution: recoverOrder() sees only those, a and N.
    for (let a = 2; a < 55; a++) {
      if (gcd(BigInt(a), 55n) !== 1n) continue;
      const p = theoreticalQpeDistribution(a, 55);
      const rand = rng(a);
      const counts = new Map();
      for (let s = 0; s < 64; s++) {
        let u = rand(), y = 0;
        while (y < p.length - 1 && (u -= p[y]) > 0) y++;
        counts.set(y, (counts.get(y) ?? 0) + 1);
      }
      const { r } = recoverOrder([...counts].map(([y, count]) => ({ y, count })), a, 55, 4096);
      expect(r, `a = ${a}`).toBe(remainders(a, 55).length);
      const c = climbAttack(a, 55);
      expect(c.period).toBe(r);
      if (c.outcome === "broken") expect(c.factors).toEqual([5, 11]);
    }
  });
  it("Scene 3's choices: 2 has a beat of 20 and works, 19 is a dead end at halfway 54", () => {
    const two = shorAttack(2, 55);
    expect([two.outcome, two.period, two.halfway]).toEqual(["broken", 20, 34]);
    const nineteen = shorAttack(19, 55);
    expect([nineteen.outcome, nineteen.period, nineteen.halfway]).toEqual(["dead-end", 10, 54]);
    expect(nineteen.failsAt).toBe("halfway");
    expect(nineteen.reason).toBe(
      "Halfway is 54, which is 55 − 1. Its neighbours are 53 and 55, and 55 is the public number itself, so they tell us nothing. Real attacks just pick another starting number.",
    );
  });
  it("of the 52 numbers from 2 to 53: 30 work, 8 are dead ends, 14 are lucky guesses", () => {
    const tally = { broken: 0, "dead-end": 0, lucky: 0 };
    for (let a = 2; a <= 53; a++) tally[climbAttack(a, 55).outcome]++;
    expect(tally).toEqual({ broken: 30, "dead-end": 8, lucky: 14 });
  });
  it("continued fractions", () => {
    expect(bestFraction(1024, 4096, 55)).toEqual({ num: 1, den: 4 });
    expect(bestFraction(3072, 4096, 55)).toEqual({ num: 3, den: 4 });
  });
});

describe("fourier (Scene 6)", () => {
  it("RSA's numbers make tall spikes; a lattice's stay flat, with the same code", () => {
    const rsa = spectrum(rsaNumbers());
    const lat = spectrum(latticeNumbers(rng(3)));
    expect(Math.max(...rsa)).toBeGreaterThan(0.3);
    expect(Math.max(...lat)).toBeLessThan(0.05);
  });
  it("RSA's strength sits only at multiples of 256 / 4 (the beat of 4)", () => {
    const rsa = spectrum(rsaNumbers());
    // 128 is a multiple too, but 12 − 34 + 23 − 1 = 0, so it is empty
    expect(rsa[64] + rsa[192]).toBeCloseTo(1, 9);
    expect(rsa[64]).toBeCloseTo(0.5, 9);
  });
  it("new lattice samples every time stay flat (no lucky draw)", () => {
    for (let s = 1; s <= 20; s++) expect(Math.max(...spectrum(latticeNumbers(rng(s))))).toBeLessThan(0.06);
  });
});

describe("lattice (Scene 4)", () => {
  it("the long and short arrows draw the same grid", () => {
    expect(Math.abs(det(BAD_2D))).toBe(Math.abs(det(GOOD_2D)));
    expect(Math.abs(det(BAD_3D))).toBe(Math.abs(det(GOOD_3D)));
  });
  it("the shortest hop is the same from either set of arrows, length √5", () => {
    expect(shortestHop(BAD_2D).length).toBeCloseTo(Math.sqrt(5));
    expect(shortestHop(GOOD_2D).length).toBeCloseTo(Math.sqrt(5));
    expect(shortestHop(BAD_3D).length).toBeCloseTo(Math.sqrt(5));
    expect(shortestHop(GOOD_3D).length).toBeCloseTo(Math.sqrt(5));
  });
  it("the film's four moves each land closer, and the last is the shortest hop", () => {
    const L = FILM_MOVES_2D.map((c) => length(combine(BAD_2D, c)));
    for (let i = 1; i < L.length; i++) expect(L[i]).toBeLessThan(L[i - 1]);
    expect(L[L.length - 1]).toBeCloseTo(Math.sqrt(5));
  });
  it("guesses: 289 in 2D, 4,913 in 3D, a 945-digit number for 768 directions", () => {
    expect(guessesToTry(2)).toBe(289n);
    expect(guessesToTry(3)).toBe(4913n);
    expect(guessesToTry(768).toString().length).toBe(945);
  });
});

describe("lwe (Scene 5)", () => {
  it("no noise: school algebra recovers the secret", () => {
    const l = makeLock(0, rng(5));
    expect(hackerSolve(l.A, l.b)).toEqual(l.s);
  });
  it("the three zones, from real trials", () => {
    const none = meters(sliderToSigma(0.01), 200, 11);
    expect(none.hacker).toBeGreaterThan(0.95);
    expect(none.keeper).toBe(1);
    const right = meters(sliderToSigma(0.3), 200, 11);
    expect(right.hacker).toBe(0);
    expect(right.keeper).toBeGreaterThan(0.98);
    const tooMuch = meters(sliderToSigma(1), 400, 11);
    expect(tooMuch.hacker).toBe(0);
    expect(tooMuch.keeper).toBeGreaterThan(0.4);
    expect(tooMuch.keeper).toBeLessThan(0.6);
  });
  it("the zone edges sit at spread 1 and spread 20", () => {
    expect(sliderToSigma(ZONES.justRight)).toBeCloseTo(1);
    expect(sliderToSigma(ZONES.tooMuch)).toBeCloseTo(20, 0);
    expect(sliderToSigma(1)).toBe(MAX_SIGMA);
  });
  it("clue lines say = without noise and ≈ with it", () => {
    expect(clueLines(makeLock(0, rng(1)))[0]).toContain(" = ");
    expect(clueLines(makeLock(4, rng(1)))[0]).toContain(" ≈ ");
  });
});

// V9 2.2: honest statistics for Scene 5.
import { countWords as v9countWords, meters as v9meters, solvableChance as v9solvable, wilson as v9wilson } from "./lwe.mjs";
describe("Scene 5 statistics (V9 2.2)", () => {
  it("the Wilson interval matches known values and stays inside 0 to 1", () => {
    const [lo, hi] = v9wilson(297, 300);
    expect(lo).toBeCloseTo(0.971, 3);
    expect(hi).toBeCloseTo(0.9966, 3);
    expect(v9wilson(0, 50)[0]).toBe(0);
    expect(v9wilson(50, 50)[1]).toBe(1);
    expect(v9wilson(0, 50)[1]).toBeCloseTo(0.0713, 3);
    expect(v9countWords(1994, 2000)).toBe("1,994 / 2,000 (99.3% to 99.9%)");
  });
  it("with no noise, every miss is a lock whose first 8 clues aren't independent, at the rate the formula gives", () => {
    const r = v9meters(0, 4000, 2024);
    expect(r.hackerWins + r.stuck).toBe(r.trials);
    expect(v9solvable()).toBeCloseTo(0.99609, 4);
    const [lo, hi] = v9wilson(r.hackerWins, r.trials);
    expect(lo).toBeLessThanOrEqual(v9solvable());
    expect(hi).toBeGreaterThanOrEqual(v9solvable());
  });
  it("a fixed seed gives the same counts every time", () => {
    expect(v9meters(4, 300, 7)).toEqual(v9meters(4, 300, 7));
  });
});

// V9 2.3: "shortest" proven, not only within the steppers' range.
import { BAD_2D as P_BAD_2D, BAD_3D as P_BAD_3D, GOOD_2D as P_GOOD_2D, GOOD_3D as P_GOOD_3D, STEP_RANGE as P_RANGE, adjugate as pAdj, combine as pCombine, det as pDet, provenShortest as pProven, shortestHop as pHop, sqLength as pSq } from "./lattice.mjs";
describe("Scene 4 shortest hop, proven (V9 2.3)", () => {
  const all = { BAD_2D: P_BAD_2D, GOOD_2D: P_GOOD_2D, BAD_3D: P_BAD_3D, GOOD_3D: P_GOOD_3D };
  it("the adjugate is exact: B · adj(B) = det(B) · I", () => {
    for (const B of Object.values(all)) {
      const A = pAdj(B), D = pDet(B), n = B.length;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) expect(B[i].reduce((t, x, k) => t + x * A[k][j], 0)).toBe(i === j ? D : 0);
    }
  });
  it("both bases of each grid have the same shortest hop, √5, and the steppers' range reaches it", () => {
    for (const [name, B] of Object.entries(all)) {
      const p = pProven(B);
      expect(p.sqLength, name).toBe(5);
      expect(pSq(pCombine(B, p.steps))).toBe(5);
      const inRange = pHop(B);
      expect(pSq(inRange.vector), name).toBe(p.sqLength);
      expect(inRange.steps.every((x) => x >= P_RANGE.min && x <= P_RANGE.max)).toBe(true);
    }
  });
  it("the bounds are sound: a brute force over a much wider box finds nothing shorter", () => {
    for (const B of [P_BAD_2D, P_GOOD_2D]) {
      let min = Infinity;
      for (let a = -80; a <= 80; a++) for (let b = -80; b <= 80; b++) if (a || b) min = Math.min(min, pSq(pCombine(B, [a, b])));
      expect(min).toBe(pProven(B).sqLength);
    }
    for (const B of [P_BAD_3D, P_GOOD_3D]) {
      let min = Infinity;
      for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) for (let c = -20; c <= 20; c++) if (a || b || c) min = Math.min(min, pSq(pCombine(B, [a, b, c])));
      expect(min).toBe(pProven(B).sqLength);
    }
  });
  it("the bad (public) basis needs far more tries than the good (secret) one", () => {
    expect(pProven(P_BAD_2D).checked).toBeGreaterThan(100 * pProven(P_GOOD_2D).checked);
    expect(pProven(P_BAD_3D).checked).toBeGreaterThan(100 * pProven(P_GOOD_3D).checked);
  });
});
