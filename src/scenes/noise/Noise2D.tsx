import { MAX_SIGMA } from "../../core/lwe.mjs";

/** What Scene 5's 3D shows, from the scene's own numbers. */
export type NoiseView = {
  /** The noise spread from the slider (0 to 128). */
  sigma: number;
  /** The equation solver's measured success rate at this slider position (0 to 1). */
  hacker: number;
  /** The Keeper's measured success rate at this slider position (0 to 1). */
  keeper: number;
};

/** Points on each side: one per secret number. */
export const POINTS = 8;

/** The spread on the slider's own log scale, 0 to 1. */
export const jitterOf = (sigma: number) => (sigma <= 0 ? 0 : Math.log2(1 + sigma) / Math.log2(1 + MAX_SIGMA));
/** How far the ruler misses: none when the solver gets in every time. */
export const missOf = (hacker: number) => 1 - Math.max(0, Math.min(1, hacker));
/** How many points the magnet pulls back: the Keeper's success rate, of POINTS. */
export const snappedOf = (keeper: number) => Math.round(Math.max(0, Math.min(1, keeper)) * POINTS);

/** A fixed small offset per point, so the flat version is the same every time. */
const offset = (i: number, k: number) => Math.sin(i * 12.9898 + k * 78.233) * 0.5;

/** The flat version (reduced motion, or no WebGL): the same three ideas, still. */
export function Noise2D({ sigma, hacker, keeper }: NoiseView) {
  const j = jitterOf(sigma) * 18;
  const miss = missOf(hacker);
  const snapped = snappedOf(keeper);
  const xs = Array.from({ length: POINTS }, (_, i) => 14 + i * 16);
  return (
    <svg className="s5__three-flat" viewBox="0 0 300 70" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect x="0" y="0" width="300" height="70" fill="var(--bg)" opacity={0.15 + 0.5 * jitterOf(sigma)} />
      {xs.map((x, i) => (
        <circle key={`h${i}`} cx={x + offset(i, 1) * j} cy={35 + offset(i, 2) * j * 1.4} r="3.2" fill="var(--text)" />
      ))}
      <line x1="8" x2="136" y1={35 - miss * 14} y2={35 + miss * 14} stroke={miss < 0.05 ? "var(--safe)" : "var(--risk)"} strokeWidth="3" />
      {xs.map((x, i) => {
        const back = i < snapped;
        return (
          <g key={`k${i}`}>
            <circle cx={x + 150} cy="35" r="5" fill="none" stroke="var(--safe)" strokeWidth="1" />
            <circle cx={x + 150 + (back ? 0 : offset(i, 3) * j)} cy={35 + (back ? 0 : offset(i, 4) * j * 1.4)} r="3.2" fill="var(--text)" />
          </g>
        );
      })}
      <path d="M 196 6 v 8 a 14 8 0 0 0 28 0 v -8" fill="none" stroke={snapped === POINTS ? "var(--safe)" : "var(--text)"} strokeWidth="4" />
    </svg>
  );
}
