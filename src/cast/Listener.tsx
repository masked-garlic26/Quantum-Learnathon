import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { gsap, reducedMotion } from "../ui/motion";
import "./cast.css";

export type ListenerHandle = {
  /** One pulse outward through the rings. */
  pulse(): void;
  /**
   * Pulse exactly in time with a beat: every `intervalMs`, until stopped.
   * Pass null to fall completely still again. `count` stops after that many pulses.
   */
  beat(intervalMs: number | null, count?: number): void;
};

/** The first time it appears it says what it is; after that, just its name. */
export type ListenerLabel = "long" | "short" | "none";

const RADII = [22, 36, 50, 64, 79.5];
/** The chip at the centre: a flat square with a few pins on each side. */
const CHIP = 22;
const PINS = [-6, 0, 6];

/**
 * The Listener: the quantum computer, which hears rhythms. Five concentric
 * hairline rings, 160 across, around a small flat chip with pins, so it reads
 * as a machine, not a target. Completely still until it finds a beat; then
 * the rings pulse outward exactly in time with it.
 */
export function Listener({ ref, className, label = "short" }: { ref?: Ref<ListenerHandle>; className?: string; label?: ListenerLabel }) {
  const rings = useRef<(SVGCircleElement | null)[]>([]);
  const beatTimer = useRef<number | null>(null);

  const pulse = () => {
    const els = rings.current.filter(Boolean) as SVGCircleElement[];
    gsap.killTweensOf(els);
    if (reducedMotion()) {
      // No movement: the rings darken and fade back instead.
      els.forEach((c) => gsap.timeline().to(c, { strokeWidth: 2.2, duration: 0.06 }).to(c, { strokeWidth: 1, duration: 0.3 }));
      return;
    }
    els.forEach((c, i) => {
      gsap
        .timeline({ delay: i * 0.045 })
        .to(c, { scale: 1.07, strokeWidth: 2.2, duration: 0.09, ease: "power2.out" })
        .to(c, { scale: 1, strokeWidth: 1, duration: 0.42, ease: "power2.inOut" });
    });
  };

  const stop = () => {
    if (beatTimer.current !== null) window.clearInterval(beatTimer.current);
    beatTimer.current = null;
  };

  useEffect(() => () => {
    stop();
    gsap.killTweensOf(rings.current);
  }, []);

  useImperativeHandle(ref, () => ({
    pulse,
    beat(intervalMs, count) {
      stop();
      if (intervalMs === null) return;
      pulse();
      let left = (count ?? Infinity) - 1;
      if (left <= 0) return;
      beatTimer.current = window.setInterval(() => {
        pulse();
        if (--left <= 0) stop();
      }, intervalMs);
    },
  }));

  const c = 80;
  const h = CHIP / 2;
  return (
    <div className={"listener" + (className ? " " + className : "")}>
      <svg className="listener__svg" viewBox="0 0 160 160" role="img" aria-label="The Listener: a quantum computer">
        {RADII.map((r, i) => (
          <circle key={r} ref={(el) => { rings.current[i] = el; }} cx={c} cy={c} r={r} className="listener__ring" />
        ))}
        {/* the core: a flat chip with three pins on each side */}
        <g className="listener__chip">
          {PINS.map((d) => (
            <g key={d}>
              <rect x={c + d - 1.5} y={c - h - 5} width="3" height="5" />
              <rect x={c + d - 1.5} y={c + h} width="3" height="5" />
              <rect x={c - h - 5} y={c + d - 1.5} width="5" height="3" />
              <rect x={c + h} y={c + d - 1.5} width="5" height="3" />
            </g>
          ))}
          <rect x={c - h} y={c - h} width={CHIP} height={CHIP} rx="2" />
          <rect x={c - 5} y={c - 5} width="10" height="10" className="listener__die" />
        </g>
      </svg>
      {label !== "none" && (
        <span className={"cast__label listener__label" + (label === "long" ? " listener__label--long" : "")}>
          {label === "long" ? (
            <>
              The Listener:
              <br />a quantum computer
            </>
          ) : (
            "The Listener"
          )}
        </span>
      )}
    </div>
  );
}
