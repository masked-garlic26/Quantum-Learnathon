/**
 * The Collector's tap on the line: a clamp bolted onto the wire, and a solid
 * branch running down to his pile. Copies split off at the clamp and slide
 * down the branch (the scene draws them; the original carries on along the wire).
 * Positions are CSS lengths in the scene's own box.
 */
export function Tap({ x, wireY, toY }: { x: string; wireY: string; toY: string }) {
  return (
    <>
      <div className="tap__branch" style={{ left: x, top: wireY, height: `calc(${toY} - ${wireY})` }} aria-hidden="true" />
      <svg className="tap__clamp" style={{ left: x, top: wireY }} viewBox="0 0 34 30" role="img" aria-label="The Collector's tap on the line">
        {/* two jaws gripping the wire, bolted together on one side */}
        <rect x="2" y="4" width="26" height="8" rx="1.5" />
        <rect x="2" y="18" width="26" height="8" rx="1.5" />
        <rect x="24" y="2" width="8" height="26" rx="1.5" />
        <circle cx="28" cy="15" r="2" className="tap__bolt" />
      </svg>
    </>
  );
}
