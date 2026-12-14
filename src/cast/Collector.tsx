import { useLayoutEffect, useRef } from "react";
import { cue } from "../sound/cues";
import { dur, gsap } from "../ui/motion";
import "./cast.css";

/**
 * A copied sheet: locked with RSA (smooth), opened by a thief (rust edge, flips open),
 * an old lock a quantum computer could open (rust edge, the bank's wire), or the new
 * lock (sage edge, grained).
 */
export type SheetKind = "rsa" | "opened" | "old" | "lattice";

/** The stack stops growing visually at 24 sheets; the counts carry on. */
export const MAX_VISIBLE_SHEETS = 24;
const SHEET_STEP = 4; // px between sheets

/** What the label under his pile says. */
export const PILE_LOCKED = "Locked copies. Unreadable, for now.";

type Props = {
  sheets: SheetKind[];
  /** Show new sheets at once, with no landing and no sound (Back, jumps). */
  instant?: boolean;
  className?: string;
  /** The label under the pile; null hides it. The live count follows it. */
  pileLabel?: string | null;
  /** How many copies he really has, when that is more than the sheets drawn. */
  count?: number;
};

// A fixed, tiny sideways offset per sheet, so the stack looks hand-placed.
const jitter = (i: number) => [0, 1, -1, 2, 0, -2, 1, -1][i % 8];

/**
 * The Collector: a thief who copies locked data and waits. A flat hooded
 * figure, in graphite, beside his pile of copies: a thin, low stack of sheets,
 * 110 wide, one sheet per copy. Barely moves: the pile settles by a pixel or
 * two as each sheet lands. Never hurries.
 * The box is centred on the pile, so scenes can place the pile under the tap.
 */
export function Collector({ sheets, instant, className, pileLabel = PILE_LOCKED, count }: Props) {
  const stack = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const visible = sheets.slice(0, MAX_VISIBLE_SHEETS);

  const remount = useRef<{ len: number; before: number } | null>(null);

  useLayoutEffect(() => {
    const el = stack.current!;
    // StrictMode's second run (same length right after a cleanup) lands the
    // same new sheets again; any other run starts from what is shown.
    const r = remount.current;
    remount.current = null;
    const before = r && r.len === visible.length ? r.before : shown.current;
    shown.current = visible.length;
    if (visible.length <= before || instant) return;
    const ctx = gsap.context(() => {
      const added = Array.from(el.children).slice(before) as HTMLElement[];
      added.forEach((s, k) => {
        gsap
          .timeline({ delay: k * 0.34 }) // at most three papers a second
          .fromTo(s, { y: -18, opacity: 0 }, { y: 0, opacity: 1, duration: dur(320), ease: "power2.in" })
          .add(() => cue("paper"))
          .fromTo(el, { y: 0 }, { y: 1.5, duration: 0.08, ease: "power1.out" })
          .to(el, { y: 0, duration: dur(400), ease: "power1.inOut" });
      });
    }, el);
    // Revert: interrupted sheets jump to their place on the stack.
    return () => {
      ctx.revert();
      remount.current = { len: visible.length, before };
    };
  }, [visible.length]);

  const total = count ?? sheets.length;
  return (
    <div className={"collector" + (instant ? " collector--instant" : "") + (className ? " " + className : "")} role="img" aria-label={`The Collector: ${total} copies`}>
      {/* the thief: a hood, shoulders, nothing else. No face. */}
      <svg className="collector__figure" viewBox="0 0 64 96" aria-hidden="true">
        <path d="M32 2 C16 2 8 16 8 32 V44 C8 50 12 54 18 56 L6 94 H58 L46 56 C52 54 56 50 56 44 V32 C56 16 48 2 32 2 Z" fill="var(--text)" />
        <path d="M32 16 C22 16 18 26 18 34 V44 H46 V34 C46 26 42 16 32 16 Z" fill="var(--text-2)" />
      </svg>
      <span className="cast__label collector__name">The Collector</span>
      <div ref={stack} className="collector__stack" style={{ height: MAX_VISIBLE_SHEETS * SHEET_STEP + 4 }}>
        {visible.map((kind, i) => (
          <div
            key={i}
            className={
              "collector__sheet" +
              (kind === "opened" ? " collector__sheet--opened collector__sheet--flip" : "") +
              (kind === "old" ? " collector__sheet--opened" : "") +
              (kind === "lattice" ? " collector__sheet--lattice grained" : "")
            }
            style={{ bottom: i * SHEET_STEP, transform: `translateX(${jitter(i)}px)` }}
          />
        ))}
      </div>
      {pileLabel && (
        <span className="cast__label collector__pile">
          {pileLabel} <span className="mono">{total}</span>
        </span>
      )}
    </div>
  );
}
