// V9 2.5: Scene 1's prime bricks. Two burgundy bricks, p and q long, fuse
// into one grey block of p × q small cubes with no seam to see. "Now undo it"
// tries a split: a × b comes apart only if it really makes N; otherwise the
// block bounces back whole.

/** What a tried split does. Never "apart" for 1 × N: that is no split at all. */
export function trySplit(N: number, a: number, b: number): "apart" | "bounce" {
  return a > 1 && b > 1 && a * b === N ? "apart" : "bounce";
}

/** The block's size in cubes: q across, p deep, one high. */
export const blockSize = (p: number, q: number) => ({ across: Math.max(p, q), deep: Math.min(p, q), cubes: p * q });

/** The words under the bricks. Every number comes from the pair. */
export function brickWords(p: number, q: number, tried: { a: number; b: number; result: "apart" | "bounce" } | null): string {
  const N = p * q;
  if (!tried) return `${N} cubes, one block: no seam shows where ${N} splits.`;
  return tried.result === "apart" ? `${tried.a} × ${tried.b}: it comes apart.` : `${tried.a} × ${tried.b} = ${tried.a * tried.b}: it bounces back.`;
}

export type Tried = { a: number; b: number; result: "apart" | "bounce"; n: number };
