// Scene 6: the same transform for both locks, on the numbers each lock shows
// to the public. RSA's repeat; a lattice's don't. An illustration of the
// missing rhythm, not a proof of security.

import { remainders } from "./shor.mjs";

export const POSITIONS = 256;

/**
 * Share of the strength at each position, after taking away the average
 * (position 0). The same code for both locks.
 * @param {number[]} numbers
 * @returns {Float64Array} shares summing to 1 (position 0 is always 0)
 */
export function spectrum(numbers) {
  const n = numbers.length;
  const mean = numbers.reduce((s, v) => s + v, 0) / n;
  const x = numbers.map((v) => v - mean);
  const power = new Float64Array(n);
  let total = 0;
  for (let k = 1; k < n; k++) {
    let re = 0, im = 0;
    for (let t = 0; t < n; t++) {
      const ang = (-2 * Math.PI * k * t) / n;
      re += x[t] * Math.cos(ang);
      im += x[t] * Math.sin(ang);
    }
    power[k] = re * re + im * im;
    total += power[k];
  }
  if (total > 0) for (let k = 0; k < n; k++) power[k] /= total;
  return power;
}

/** What RSA shows the public: 12^x mod 55 for x = 1 … 256. It repeats every four. */
export function rsaNumbers(a = 12, N = 55, count = POSITIONS) {
  const loop = remainders(a, N);
  return Array.from({ length: count }, (_, i) => loop[i % loop.length]);
}

/**
 * What a lattice lock shows the public: b = a·s + e mod q, for fresh random
 * rows a and small errors e. Fresh samples every call.
 * @param {() => number} [rand] @param {number} [count]
 */
export function latticeNumbers(rand = Math.random, count = POSITIONS, q = 257, n = 8) {
  const s = Array.from({ length: n }, () => Math.floor(rand() * q));
  const out = [];
  for (let i = 0; i < count; i++) {
    let b = 0;
    for (let j = 0; j < n; j++) b += Math.floor(rand() * q) * s[j];
    const e = Math.round((rand() + rand() + rand() - 1.5) * 2);
    out.push((((b + e) % q) + q) % q);
  }
  return out;
}
