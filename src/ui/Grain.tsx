import type { CSSProperties } from "react";

/** The page-wide grain, about 3%. Place once, at the root. */
export function PageGrain() {
  return <div className="page-grain" aria-hidden="true" />;
}

/**
 * A grain layer laid over something, at a chosen strength (0 to 1).
 * Scene 5 drives this from 0 to about 0.35 as the noise rises.
 * The parent must be positioned.
 */
export function GrainLayer({ amount, style }: { amount: number; style?: CSSProperties }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        backgroundImage: "var(--grain-url)",
        backgroundRepeat: "repeat",
        opacity: Math.max(0, Math.min(1, amount)),
        borderRadius: "inherit",
        ...style,
      }}
    />
  );
}
