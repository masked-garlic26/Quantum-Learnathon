import type { Tried } from "./bricks";

/** The flat bricks: for reduced motion, or when WebGL isn't there. Same story, no movement. */
export function Bricks2D({ p, q, tried }: { p: number; q: number; tried: Tried | null }) {
  const apart = tried?.result === "apart";
  return (
    <div className="s1b2d" aria-hidden="true">
      {apart ? (
        <>
          <span className="s1b2d__brick mono">{tried!.a}</span>
          <span className="s1b2d__times">×</span>
          <span className="s1b2d__brick mono">{tried!.b}</span>
        </>
      ) : (
        <span className="s1b2d__block mono">{p * q}</span>
      )}
    </div>
  );
}
