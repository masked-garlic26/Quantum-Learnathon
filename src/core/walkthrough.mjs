// Scene 3's walkthrough: building the repeating pattern by hand.
// One calculation model for a chosen N and a. Every value on screen comes
// from here; nothing is typed in. Each row is checked as it is made:
// value = crates × N + leftover, and 0 ≤ leftover < N.
//
// This is the teaching sequence (the staircase climbed step by step). The
// measured results in Scene 3 always come from the Aer artifact instead.

/** Prime factors with repeats, smallest first: 12 → [2, 2, 3]. @param {number} n */
export function primeFactors(n) {
  const out = [];
  let m = Math.abs(Math.trunc(n));
  for (let p = 2; p * p <= m; p++) while (m % p === 0) (out.push(p), (m /= p));
  if (m > 1) out.push(m);
  return out;
}

/** Biggest shared factor. @param {number} x @param {number} y */
export function gcd(x, y) {
  x = Math.abs(x);
  y = Math.abs(y);
  while (y) [x, y] = [y, x % y];
  return x;
}

/**
 * Packs `value` blocks into crates of `size`: full crates and the leftover.
 * Exact for any size of number (BigInt). Checks its own answer.
 * @param {bigint | number} value @param {bigint | number} size
 * @returns {{ value: bigint, size: bigint, crates: bigint, leftover: bigint }}
 */
export function crates(value, size) {
  const v = BigInt(value);
  const s = BigInt(size);
  if (s <= 0n || v < 0n) throw new Error("crates: whole numbers only");
  const c = v / s;
  const left = v - c * s;
  if (c * s + left !== v || left < 0n || left >= s) throw new Error(`crates: ${v} ≠ ${c} × ${s} + ${left}`);
  return { value: v, size: s, crates: c, leftover: left };
}

/** "2 × 2 × 3"; a prime stays itself. @param {number} n */
export const bricks = (n) => primeFactors(n).join(" × ");

/**
 * The bricks two numbers share (with repeats), e.g. 33 and 55 share [11].
 * @param {number} x @param {number} y
 */
export function sharedBricks(x, y) {
  const a = primeFactors(x);
  const b = [...primeFactors(y)];
  const out = [];
  for (const p of a) {
    const i = b.indexOf(p);
    if (i >= 0) (out.push(p), b.splice(i, 1));
  }
  return out;
}

/**
 * Checks a starting number: it must be between 1 and N and share no factor with N.
 * @param {number} a @param {number} N
 */
export function checkStart(a, N) {
  const g = gcd(a, N);
  return {
    a,
    N,
    aBricks: primeFactors(a),
    nBricks: primeFactors(N),
    shared: sharedBricks(a, N),
    gcd: g,
    inRange: a > 1 && a < N,
    ok: g === 1 && a > 1 && a < N,
  };
}

/**
 * One row of the walkthrough for step x.
 * - long: a^x the long way (exact BigInt), packed into crates of N.
 * - shortcut: the previous leftover × a, packed into crates of N (from x = 2 on).
 * Both give the same leftover; the code checks that they do.
 * @typedef {{ x: number, long: { value: bigint, crates: bigint, leftover: bigint }, shortcut: { from: number, product: number, crates: number, leftover: number } | null, leftover: number }} Row
 */

/**
 * The whole walkthrough for (a, N).
 * rows: x = 0 up to and including the first return to 1 (x = r).
 * stairs: the leftovers for x = 0 … 2r (the staircase keeps going).
 * @param {number} a @param {number} N @param {{ maxSteps?: number }} [opts]
 */
export function walkthrough(a, N, { maxSteps = 400 } = {}) {
  const start = checkStart(a, N);
  if (!start.ok) return { ...start, rows: [], stairs: [], period: null, halfway: null };
  const A = BigInt(a);
  const n = BigInt(N);
  /** @type {Row[]} */
  const rows = [];
  let prev = 1;
  let period = null;
  for (let x = 0; x <= maxSteps; x++) {
    const long = crates(A ** BigInt(x), n);
    let shortcut = null;
    let leftover;
    if (x === 0) leftover = 1;
    else {
      const product = prev * a;
      const c = crates(product, N);
      shortcut = { from: prev, product, crates: Number(c.crates), leftover: Number(c.leftover) };
      leftover = shortcut.leftover;
    }
    // The leftovers agree: (prev × a) mod N = a^x mod N.
    if (Number(long.leftover) !== leftover) throw new Error(`row ${x}: shortcut ${leftover} ≠ long way ${long.leftover}`);
    rows.push({ x, long: { value: long.value, crates: long.crates, leftover: long.leftover }, shortcut, leftover });
    prev = leftover;
    if (x > 0 && leftover === 1) {
      period = x;
      break;
    }
  }
  const stairs = period === null ? rows.map((r) => r.leftover) : Array.from({ length: 2 * period + 1 }, (_, x) => rows[x % period].leftover);
  let halfway = null;
  if (period !== null && period % 2 === 0) {
    const x = period / 2;
    const v = rows[x].leftover;
    halfway = {
      x,
      value: v,
      neighbours: /** @type {[number, number]} */ ([v - 1, v + 1]),
      isMinusOne: v === N - 1,
      left: { n: v - 1, bricks: primeFactors(v - 1), shared: sharedBricks(v - 1, N), gcd: gcd(v - 1, N) },
      right: { n: v + 1, bricks: primeFactors(v + 1), shared: sharedBricks(v + 1, N), gcd: gcd(v + 1, N) },
    };
  }
  return { ...start, rows, stairs, period, halfway };
}

/** "1,728" @param {bigint | number} v */
export const fmt = (v) => BigInt(v).toLocaleString("en-US");
