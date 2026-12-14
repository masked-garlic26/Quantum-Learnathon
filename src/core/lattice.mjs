// Scene 4: the grid. The Shortest Vector Problem in 2D and 3D.
// The long arrows (bad basis) are public; the short ones (good basis) are the secret.

/** @typedef {number[]} Vec */

export const BAD_2D = Object.freeze([[7, 14], [11, 23]]);
export const GOOD_2D = Object.freeze([[2, 1], [-1, 3]]);
export const BAD_3D = Object.freeze([[5, 3, 7], [3, 4, 1], [6, 7, 5]]);
export const GOOD_3D = Object.freeze([[2, 1, 0], [-1, 2, 1], [0, -1, 3]]);

/** The film's four moves in Scene 4, each landing closer. */
export const FILM_MOVES_2D = Object.freeze([[1, 0], [2, -1], [3, -2], [5, -3]]);

/** Steps along each arrow, the range the steppers allow. */
export const STEP_RANGE = Object.freeze({ min: -8, max: 8 });

/** Where you land after c[i] steps along arrow i. @param {readonly (readonly number[])[]} basis @param {number[]} c @returns {Vec} */
export function combine(basis, c) {
  const dim = basis[0].length;
  const v = new Array(dim).fill(0);
  basis.forEach((b, i) => b.forEach((x, k) => (v[k] += c[i] * x)));
  return v;
}

/** @param {number[]} v */
export const length = (v) => Math.hypot(...v);

/**
 * The shortest hop to another dot, by trying every combination of steps in
 * the range. Fine for 2 or 3 dimensions; hopeless for hundreds.
 * @param {readonly (readonly number[])[]} basis
 */
export function shortestHop(basis, range = STEP_RANGE) {
  const dim = basis.length;
  let best = null;
  const c = new Array(dim).fill(range.min);
  for (;;) {
    if (c.some((x) => x !== 0)) {
      const v = combine(basis, c);
      const L = length(v);
      // prefer the first-found sign so the answer is stable
      if (!best || L < best.length - 1e-9) best = { steps: [...c], vector: v, length: L };
    }
    let i = 0;
    while (i < dim && c[i] === range.max) c[i++] = range.min;
    if (i === dim) break;
    c[i]++;
  }
  return best;
}

/**
 * Guesses to try: every step count from -8 to 8 along every arrow, 17 per
 * arrow. 289 in two dimensions, 4,913 in three, a 945-digit number in 768.
 * @param {number} dims
 */
export function guessesToTry(dims) {
  const per = BigInt(STEP_RANGE.max - STEP_RANGE.min + 1);
  return per ** BigInt(dims);
}

/**
 * Every dot within `radius` of the centre: whole-number combinations of the
 * good basis (the grid is the same, whichever basis draws it).
 * @param {readonly (readonly number[])[]} basis @param {number} radius @param {number} [reach]
 */
export function dotsWithin(basis, radius, reach = 12) {
  const dim = basis.length;
  const out = [];
  const c = new Array(dim).fill(-reach);
  for (;;) {
    const v = combine(basis, c);
    if (length(v) <= radius) out.push(v);
    let i = 0;
    while (i < dim && c[i] === reach) c[i++] = -reach;
    if (i === dim) break;
    c[i]++;
  }
  return out;
}

/** Integer determinant of a 2x2 or 3x3 matrix (same value means the same grid density). @param {readonly (readonly number[])[]} m */
export function det(m) {
  if (m.length === 2) return m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const [a, b, c] = m;
  return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}

/** Integer adjugate of a 2x2 or 3x3 matrix: m · adj(m) = det(m) · I. @param {readonly (readonly number[])[]} m */
export function adjugate(m) {
  if (m.length === 2) return [[m[1][1], -m[0][1]], [-m[1][0], m[0][0]]];
  const cof = (r, c) => {
    const rows = [0, 1, 2].filter((i) => i !== r), cols = [0, 1, 2].filter((j) => j !== c);
    const [a, b] = rows, [x, y] = cols;
    return (r + c) % 2 === 0 ? m[a][x] * m[b][y] - m[a][y] * m[b][x] : -(m[a][x] * m[b][y] - m[a][y] * m[b][x]);
  };
  // adj = transpose of the cofactor matrix
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => cof(j, i)));
}

/** Squared length, exact for whole numbers. @param {number[]} v */
export const sqLength = (v) => v.reduce((t, x) => t + x * x, 0);

/**
 * The shortest hop in the whole grid, not just in the steppers' range, with
 * a proof, in exact whole-number arithmetic (V9 2.3).
 *
 * Any dot is v = c·B (c whole numbers, B's rows the arrows), so c = v·B⁻¹
 * and B⁻¹ = adj(B) / det(B). Cauchy–Schwarz: |cᵢ| ≤ |v| · |column i of
 * B⁻¹|, so for |v|² ≤ L²: cᵢ² · det² ≤ L² · |column i of adj(B)|². Every
 * dot as short as L has its steps inside those bounds; trying every step
 * vector inside them finds the shortest. L² starts as the shortest arrow.
 * @param {readonly (readonly number[])[]} basis
 * @returns {{ steps: number[], vector: number[], sqLength: number, length: number, bounds: number[], checked: number, startSq: number, det: number }}
 */
export function provenShortest(basis) {
  const dim = basis.length;
  const D = det(basis);
  if (D === 0) throw new Error("the arrows are flat: not a grid");
  const adj = adjugate(basis);
  const colSq = Array.from({ length: dim }, (_, i) => adj.reduce((t, row) => t + row[i] * row[i], 0));
  const L2 = Math.min(...basis.map((b) => sqLength(b)));
  // the largest whole cᵢ with cᵢ²·D² ≤ L2·colSq[i]
  const bounds = colSq.map((s) => {
    let k = Math.floor(Math.sqrt((L2 * s) / (D * D)));
    while ((k + 1) * (k + 1) * D * D <= L2 * s) k++;
    while (k > 0 && k * k * D * D > L2 * s) k--;
    return k;
  });
  let best = null, checked = 0;
  const c = bounds.map((b) => -b);
  for (;;) {
    checked++;
    if (c.some((x) => x !== 0)) {
      const v = combine(basis, c);
      const s = sqLength(v);
      if (!best || s < best.sqLength) best = { steps: [...c], vector: v, sqLength: s };
    }
    let i = 0;
    while (i < dim && c[i] === bounds[i]) {
      c[i] = -bounds[i];
      i++;
    }
    if (i === dim) break;
    c[i]++;
  }
  return { ...best, length: Math.sqrt(best.sqLength), bounds, checked, startSq: L2, det: D };
}
