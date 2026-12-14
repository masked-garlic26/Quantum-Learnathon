import { useId, useLayoutEffect, useRef } from "react";
import { dur, gsap, reducedMotion } from "../ui/motion";
import { grainTile } from "../ui/grainTile";

/**
 * The lock on the statement.
 * - none: no lock (the statement is open).
 * - old: shut, graphite (locked with RSA or X25519).
 * - broken: Shor broke it. The shackle has sprung open and the body is rust.
 * - new: the new lock (lattice, relocked): sage, with the 12% grain.
 */
export type LockLook = "none" | "old" | "broken" | "new";

/**
 * A plain padlock: a rounded body and a shackle. Snapping shut drops the
 * shackle home and the body settles by a pixel or two (the old bolt's idle
 * movement lives here now). Breaking springs the shackle up and tilts it open.
 * The clunk and release sounds are played by whoever changes the state
 * (the statement's scramble), so the sound and the movement land together.
 */
export function Padlock({ look, instant, className }: { look: LockLook; instant?: boolean; className?: string }) {
  const root = useRef<SVGSVGElement>(null);
  const shackle = useRef<SVGPathElement>(null);
  const body = useRef<SVGGElement>(null);
  const prev = useRef<LockLook | null>(null);
  const gid = "pg" + useId().replace(/[^a-zA-Z0-9]/g, "");

  useLayoutEffect(() => {
    const from = prev.current;
    prev.current = look;
    const shut = { y: 0, rotation: 0 };
    const open = { y: -9, rotation: -28 };
    const ctx = gsap.context(() => {
      const set = () => {
        gsap.set(root.current, { autoAlpha: look === "none" ? 0 : 1 });
        gsap.set(shackle.current, look === "broken" ? open : shut);
        gsap.set(body.current, { y: 0 });
      };
      if (from === null || instant || from === look) return set();
      const still = reducedMotion();
      if (look === "none") return void gsap.to(root.current, { autoAlpha: 0, duration: dur(300) });
      if (look === "broken") {
        gsap.set(root.current, { autoAlpha: 1 });
        // springs open: up, then tilts on its right leg
        if (still) return void gsap.fromTo(shackle.current, { opacity: 0 }, { ...open, opacity: 1, duration: dur(200) });
        return void gsap.timeline().to(shackle.current, { y: -11, duration: 0.12, ease: "power2.out" }).to(shackle.current, { ...open, duration: 0.45, ease: "back.out(2)" });
      }
      // old or new: it snaps shut, then settles
      if (from === "none") {
        gsap.set(root.current, { autoAlpha: 0 });
        gsap.set(shackle.current, { y: -9, rotation: 0 });
      }
      if (still) {
        gsap.set(shackle.current, shut);
        return void gsap.to(root.current, { autoAlpha: 1, duration: dur(200) });
      }
      gsap
        .timeline()
        .to(root.current, { autoAlpha: 1, duration: 0.2 })
        .to(shackle.current, { ...shut, duration: 0.14, ease: "power3.in" }, from === "none" ? 0.35 : 0)
        .to(body.current, { y: 1.5, duration: 0.07, ease: "power1.out" })
        .to(body.current, { y: 0, duration: 0.4, ease: "power1.inOut" });
    });
    return () => ctx.kill();
  }, [look, instant]);

  const grain = typeof document !== "undefined" ? grainTile() : "";
  const tone = look === "broken" ? "var(--risk)" : look === "new" ? "var(--safe)" : "var(--text)";
  return (
    <svg ref={root} className={"padlock" + (className ? " " + className : "")} viewBox="-4 -16 44 64" role="img" aria-label={look === "broken" ? "Lock broken open" : look === "new" ? "New lock, shut" : "Lock, shut"}>
      <defs>
        <pattern id={gid} patternUnits="userSpaceOnUse" width="64" height="64">
          {grain && <image href={grain} width="64" height="64" />}
        </pattern>
      </defs>
      {/* the shackle pivots on its right leg */}
      <path ref={shackle} d="M8 20 V10 A10 10 0 0 1 28 10 V20" fill="none" stroke={tone} strokeWidth="4.5" style={{ transformOrigin: "28px 20px", transformBox: "view-box" } as React.CSSProperties} />
      <g ref={body}>
        <rect x="0" y="18" width="36" height="28" rx="3" fill={tone} />
        {look === "new" && <rect x="0" y="18" width="36" height="28" rx="3" fill={`url(#${gid})`} opacity="0.12" />}
        <circle cx="18" cy="29" r="3.2" fill="var(--raised)" />
        <rect x="16.6" y="30" width="2.8" height="7" fill="var(--raised)" />
      </g>
    </svg>
  );
}
