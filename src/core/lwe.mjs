// Scene 5: Learning With Errors, small. b = A·s + e (mod q).
// Wall 2: noise stops ordinary algebra. With perfect clues, school algebra
// finds the secret; with slightly wrong clues, it collapses. The Keeper, who
// knows s, subtracts the big part and rounds the small error away.
// (Noise is not what stops Shor: that is the missing rhythm, Scene 6.)

export const Q_MOD = 257;
/** How many secret numbers. ML-KEM-768 hides 768. */
export const SECRET_SIZE = 8;
/** How many clues the Keeper publishes. */
export const CLUES = 16;
/** How many clues the Keeper adds together to lock one bit. */
export const SUBSET = 4;

/** Small seeded random numbers, so results can be repeated. @param {number} seed */
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A rounded bell-curve error with spread sigma. @param {number} sigma @param {() => number} rand */
export function noise(sigma, rand) {
  if (sigma <= 0) return 0;
  const u = Math.max(rand(), 1e-12);
  const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  return Math.round(g * sigma);
}

const mod = (x, q = Q_MOD) => ((x % q) + q) % q;

/** The largest noise spread the slider reaches (the Keeper is guessing by then). */
export const MAX_SIGMA = 128;

/**
 * The slider's scale: 0 to 1 → noise spread. Zero at the bottom, then 1 to
 * 128 on a log scale. Measured with meters(): spread 1 already stops the
 * hacker (0%) while the Keeper reads 100%; the Keeper falls below 90% near 20
 * and to a coin flip by about 64.
 * @param {number} x
 */
export function sliderToSigma(x) {
  if (x < ZONES.justRight) return 0;
  const t = (x - ZONES.justRight) / (1 - ZONES.justRight);
  return Math.pow(MAX_SIGMA, Math.min(1, t));
}

/**
 * Where each zone begins on the slider (spread 0, 1 and 20). "No noise" gets
 * the first 16% so its words have room under the slider, even at 1366 wide.
 */
export const ZONES = Object.freeze({ none: 0, justRight: 0.16, tooMuch: 0.679 });

/** Makes a lock: secret s, clues (A, b). @param {number} sigma @param {() => number} rand */
export function makeLock(sigma, rand, n = SECRET_SIZE, m = CLUES) {
  const s = Array.from({ length: n }, () => Math.floor(rand() * Q_MOD));
  const A = Array.from({ length: m }, () => Array.from({ length: n }, () => Math.floor(rand() * Q_MOD)));
  const e = Array.from({ length: m }, () => noise(sigma, rand));
  const b = A.map((row, i) => mod(row.reduce((t, a, j) => t + a * s[j], 0) + e[i]));
  return { s, A, b, e, sigma };
}

/** a^-1 mod q (q prime). */
function inv(a, q = Q_MOD) {
  let r = 1, base = mod(a, q), e = q - 2;
  while (e > 0) {
    if (e & 1) r = (r * base) % q;
    base = (base * base) % q;
    e >>= 1;
  }
  return r;
}

/**
 * The hacker: school algebra on the first n clues (Gaussian elimination mod q).
 * Receives only the public clues. Returns the secret it finds, or null.
 * @param {number[][]} A @param {number[]} b
 */
export function hackerSolve(A, b) {
  const n = A[0].length;
  const M = A.slice(0, n).map((row, i) => [...row.map((v) => mod(v)), mod(b[i])]);
  for (let col = 0; col < n; col++) {
    const piv = M.findIndex((row, i) => i >= col && row[col] !== 0);
    if (piv < 0) return null; // these clues don't pin it down
    [M[col], M[piv]] = [M[piv], M[col]];
    const iv = inv(M[col][col]);
    M[col] = M[col].map((v) => (v * iv) % Q_MOD);
    for (let i = 0; i < n; i++) {
      if (i === col || M[i][col] === 0) continue;
      const f = M[i][col];
      M[i] = M[i].map((v, k) => mod(v - f * M[col][k]));
    }
  }
  return M.map((row) => row[n]);
}

/**
 * The Keeper locks one bit with the public clues, then opens it with s.
 * Returns whether the bit came back right.
 * @param {{ s: number[], A: number[][], b: number[] }} lock @param {() => number} rand
 */
export function keeperRoundTrip(lock, rand) {
  const bit = rand() < 0.5 ? 0 : 1;
  const pick = new Set();
  while (pick.size < SUBSET) pick.add(Math.floor(rand() * lock.A.length));
  const n = lock.s.length;
  const u = new Array(n).fill(0);
  let v = bit * Math.floor(Q_MOD / 2);
  for (const i of pick) {
    lock.A[i].forEach((a, j) => (u[j] += a));
    v += lock.b[i];
  }
  // The Keeper subtracts the big part and rounds the small error away.
  const d = mod(v - u.reduce((t, a, j) => t + a * lock.s[j], 0));
  const got = d > Q_MOD / 4 && d < (3 * Q_MOD) / 4 ? 1 : 0;
  return got === bit;
}

/**
 * The 95% Wilson score interval for k successes in n trials: where the true
 * rate probably lies. Better than ± near 0% and 100%.
 * @param {number} k @param {number} n @param {number} [z] 1.96 for 95%
 * @returns {[number, number]}
 */
export function wilson(k, n, z = 1.96) {
  if (n <= 0) return [0, 1];
  const p = k / n;
  const z2 = z * z;
  const den = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / den;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

/**
 * Both meters at one noise level, from real trials.
 * hacker: share of locks whose secret the equation solver recovers.
 * keeper: share of bits the Keeper opens correctly (50% is just guessing).
 * stuck: locks whose first 8 clues aren't independent, so the solver can't
 * pin the secret down even with no noise (why "no noise" reads about 99.6%, not 100%).
 * Each trial: a fresh secret, 16 fresh clues with fresh errors, one fresh bit.
 * @param {number} sigma @param {number} trials @param {number} seed
 */
export function meters(sigma, trials = 300, seed = 1) {
  const rand = rng(seed);
  let hacker = 0, keeper = 0, stuck = 0;
  for (let t = 0; t < trials; t++) {
    const lock = makeLock(sigma, rand);
    const found = hackerSolve(lock.A, lock.b);
    if (found === null) stuck++;
    else if (found.every((v, i) => v === lock.s[i])) hacker++;
    if (keeperRoundTrip(lock, rand)) keeper++;
  }
  return {
    sigma,
    trials,
    seed,
    hackerWins: hacker,
    keeperWins: keeper,
    stuck,
    hacker: hacker / trials,
    keeper: keeper / trials,
    hackerCI: wilson(hacker, trials),
    keeperCI: wilson(keeper, trials),
  };
}

/** "297 / 300 (97.1% to 99.7%)": the count and its 95% Wilson interval. @param {number} k @param {number} n */
export function countWords(k, n) {
  const [lo, hi] = wilson(k, n);
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  return `${k.toLocaleString("en-US")} / ${n.toLocaleString("en-US")} (${pct(lo)} to ${pct(hi)})`;
}

/**
 * Five clue lines for the screen, e.g. "41·s₁ + 3·s₂ + 250·s₃ + … = 117", with ≈
 * once there is noise.
 * @param {{ A: number[][], b: number[], sigma: number }} lock
 */
export function clueLines(lock, count = 5) {
  // s₁, s₂ …: the secret's numbers (not a, b, c: b is the clue's answer, and a was Scene 3's start)
  const sub = "₀₁₂₃₄₅₆₇₈₉";
  return lock.A.slice(0, count).map((row, i) => {
    const terms = row.slice(0, 3).map((a, j) => `${a}·s${sub[j + 1]}`).join(" + ");
    return `${terms} + … ${lock.sigma > 0 ? "≈" : "="} ${lock.b[i]}`;
  });
}

/**
 * The chance that n random rows mod a prime q are independent, so the
 * equation solver can pin the secret down: (1 − q⁻¹)(1 − q⁻²)…(1 − q⁻ⁿ).
 * For n = 8, q = 257 it is about 99.61%: with no noise, that is why the
 * solver's meter reads just under 100%. (Exact, not measured.)
 * @param {number} [n] @param {number} [q]
 */
export function solvableChance(n = SECRET_SIZE, q = Q_MOD) {
  let p = 1;
  for (let i = 1; i <= n; i++) p *= 1 - q ** -i;
  return p;
}
