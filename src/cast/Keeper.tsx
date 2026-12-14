import { useId, useImperativeHandle, useRef, type Ref } from "react";
import { cue } from "../sound/cues";
import { VAULT, dur, gsap, reducedMotion } from "../ui/motion";
import { grainTile } from "../ui/grainTile";
import "./cast.css";

export type KeeperHandle = {
  /** Enters from the right in a straight line, then seats with a clunk. */
  arrive(fromX?: number): Promise<void>;
  /** Just the seat: a short drop and a clunk. */
  seat(): Promise<void>;
};

/**
 * The bank (it used to be the Keeper, a plain block). A flat bank building:
 * a triangular roof, four columns and steps, in graphite with a slight grain,
 * and "The bank" written under it. Straight lines only: it arrives and seats.
 * The idle movement moved to the padlock on the statement (a settle when it locks).
 */
export function Keeper({ ref, className, label = "The bank" }: { ref?: Ref<KeeperHandle>; className?: string; label?: string | null }) {
  const svg = useRef<SVGSVGElement>(null);
  const gid = "kg" + useId().replace(/[^a-zA-Z0-9]/g, "");

  useImperativeHandle(ref, () => ({
    arrive(fromX = 360) {
      return new Promise((resolve) => {
        if (reducedMotion()) {
          gsap.fromTo(svg.current, { x: 0, y: 0, opacity: 0 }, { opacity: 1, duration: dur(200), onComplete: () => (cue("clunk"), resolve()) });
          return;
        }
        gsap
          .timeline({ onComplete: resolve })
          .set(svg.current, { opacity: 1 })
          .fromTo(svg.current, { x: fromX, y: -10 }, { x: 0, duration: dur(800), ease: VAULT })
          .to(svg.current, { y: 0, duration: 0.18, ease: "power2.in" })
          .add(() => cue("clunk"), "<0.16");
      });
    },
    seat() {
      return new Promise((resolve) => {
        gsap
          .timeline({ onComplete: resolve })
          .set(svg.current, { y: -10 })
          .to(svg.current, { y: 0, duration: dur(180), ease: "power2.in" })
          .add(() => cue("clunk"));
      });
    },
  }));

  const grain = typeof document !== "undefined" ? grainTile() : "";
  // One shape for the whole building, so the grain lies on exactly the same outline.
  const building =
    "M60 4 L116 32 V40 H4 V32 Z " + // roof and the beam under it
    "M10 44 H110 V50 H10 Z " + // the frieze
    [16, 40, 66, 90].map((x) => `M${x} 54 H${x + 14} V100 H${x} Z`).join(" ") + // four columns
    " M8 104 H112 V110 H8 Z M2 114 H118 V120 H2 Z"; // two steps

  return (
    <div className={"keeper" + (className ? " " + className : "")}>
      <svg ref={svg} className="keeper__svg" viewBox="0 0 120 120" role="img" aria-label="The bank">
        <defs>
          <pattern id={gid} patternUnits="userSpaceOnUse" width="128" height="128">
            {grain && <image href={grain} width="128" height="128" />}
          </pattern>
        </defs>
        <path d={building} fill="var(--text)" />
        <path d={building} fill={`url(#${gid})`} opacity="0.1" />
      </svg>
      {label && <span className="cast__label keeper__label">{label}</span>}
    </div>
  );
}
