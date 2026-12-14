import { Suspense, lazy, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PILE_LOCKED, type SheetKind } from "../../cast/Collector";
import { Statement, type StatementState } from "../../cast/Statement";
import { Tap } from "../../cast/Tap";
import { remainders } from "../../core/shor.mjs";
import { getStory } from "../../film/story";
import { cue } from "../../sound/cues";
import { Fader } from "../../ui/Fader";
import { VAULT, dur, gsap, reducedMotion } from "../../ui/motion";
import type { ViewProps } from "../../film/types";
import { SPOTS, s2Scale, vx, vy } from "./layout";
import { Diorama2D } from "./Diorama2D";
import "./collector.css";

// three.js is loaded only for the diorama (V9 3.6).
const Diorama3D = lazy(() => import("./Diorama3D"));

export type CollectorSceneHandle = {
  /** Opening position: marker at today, empty stack. */
  reset(): void;
  /** Step 1: the locked statement travels from the bank to you; a copy splits off at the clamp into his pile. */
  copy(instant: boolean): void;
  /** Step 2: the marker moves from today towards later; the stack grows. */
  wait(instant: boolean): void;
  /** Step 3: the Listener arrives at the pile, one copy opens line by line, then every other copy. */
  arrive(instant: boolean): void;
};

/** Where on the timeline the future turns to haze: nobody knows when. */
const HAZE_FROM = 0.62;
/** One copy per visit to the bank: the stack follows the marker in both directions. */
const sheetsAt = (v: number) => 1 + Math.round(v * 16);
/** The first `opened` sheets have been opened; the rest are still locked. */
const stackOf = (n: number, opened: number): SheetKind[] => Array.from({ length: n }, (_, i) => (i < opened ? "opened" : "rsa"));
export const PILE_OPENED = "Opened copies. Readable now.";

/**
 * Scene 2: the Collector. Harvest now, decrypt later.
 * Your statement travels between you and your bank; a thief's clamp on the
 * line copies it. Play: drag the marker from today to later; the stack
 * follows it. No year is ever put on the arrival: nobody knows it.
 */
export function CollectorScene({ ref, cast }: ViewProps<CollectorSceneHandle>) {
  const [marker, setMarkerState] = useState(0);
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(0);
  const [mini, setMini] = useState<StatementState>("rsa");
  const [flat, setFlat] = useState(() => reducedMotion());
  const ghost = useRef<HTMLDivElement>(null);
  const miniEl = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const ctx = useRef<gsap.Context | null>(null);
  const live = useRef({ copied, opened });
  live.current = { copied, opened };

  useEffect(() => {
    ctx.current = gsap.context(() => {}, root);
    return () => ctx.current?.revert();
  }, []);

  const markerRef = useRef(0);
  const lastCount = useRef(-1);

  /** The marker is the one control; the stack is always derived from it. */
  const setMarker = (v: number, instant: boolean, opts?: { copied?: boolean; opened?: number }) => {
    const isCopied = opts?.copied ?? live.current.copied;
    const nOpened = opts?.opened ?? live.current.opened;
    markerRef.current = v;
    setMarkerState(v);
    const n = isCopied ? sheetsAt(v) : 0;
    lastCount.current = n;
    cast()?.place({ collector: { sheets: stackOf(n, nOpened >= 999 ? n : nOpened), pileLabel: nOpened > 0 ? PILE_OPENED : PILE_LOCKED } }, instant);
  };

  const tweenMarker = (to: number, seconds: number) => {
    const p = { v: markerRef.current };
    ctx.current?.add(() => {
      gsap.to(p, {
        v: to,
        duration: dur(seconds * 1000),
        ease: "power1.inOut",
        onUpdate: () => {
          markerRef.current = p.v;
          setMarkerState(p.v);
          // The stack only changes when a whole sheet is added.
          if (live.current.copied && sheetsAt(p.v) !== lastCount.current) setMarker(p.v, false);
        },
      });
    });
  };

  /** The opened copy, on top of the pile or lifted off it. */
  const miniAt = (where: "pile" | "lifted" | "gone") => {
    const s = s2Scale(1);
    // On the pile: its bottom edge rests on the top sheets.
    // A little right of centre, so it never touches his name on short screens.
    const onPile = { left: `calc(${vx(SPOTS.dropX)} + ${16 * s}px)`, top: `calc(${vy(SPOTS.collectorY)} - ${(56 + 30) * s}px)`, scale: 0.26 * s };
    if (where === "gone") return { autoAlpha: 0, ...onPile };
    if (where === "pile") return { autoAlpha: 1, ...onPile };
    return { autoAlpha: 1, left: vx(SPOTS.miniX), top: vy(SPOTS.miniY), scale: SPOTS.miniScale * s };
  };

  useImperativeHandle(ref, () => ({
    reset() {
      ctx.current?.kill();
      ctx.current = gsap.context(() => {}, root);
      setCopied(false);
      setOpened(0);
      setMini("rsa");
      live.current = { copied: false, opened: 0 };
      markerRef.current = 0;
      lastCount.current = 0;
      setMarkerState(0);
      gsap.set(ghost.current, { autoAlpha: 0 });
      gsap.set(miniEl.current, miniAt("gone"));
    },
    copy(instant) {
      if (instant) {
        setCopied(true);
        live.current.copied = true;
        setMarker(0, true, { copied: true });
        return;
      }
      // The copy splits off at the clamp as the statement passes, and slides down the branch.
      ctx.current?.add(() => {
        gsap
          .timeline({ delay: 0.35 })
          .fromTo(
            ghost.current,
            { autoAlpha: 1, top: vy(SPOTS.wireY), scale: 1 },
            { top: vy(SPOTS.stackTopY), scale: 0.7, duration: dur(620), ease: "power2.in" },
          )
          .set(ghost.current, { autoAlpha: 0 })
          .add(() => {
            setCopied(true);
            live.current.copied = true;
            setMarker(0, false, { copied: true });
          });
      });
    },
    wait(instant) {
      if (instant) return setMarker(0.5, true, { copied: true });
      tweenMarker(0.5, 3);
    },
    arrive(instant) {
      const story = getStory();
      if (instant) {
        setOpened(999);
        live.current.opened = 999;
        setMini("stolen");
        setMarker(0.86, true, { copied: true, opened: 999 });
        cast()?.place({ listener: { x: SPOTS.listenerX, show: true } }, true);
        gsap.set(miniEl.current, miniAt("lifted"));
        return;
      }
      const still = reducedMotion();
      tweenMarker(0.86, 1.1);
      ctx.current?.add(() => {
        const n = sheetsAt(0.86);
        const tl = gsap.timeline();
        // 1. The Listener arrives, saying what it is, and moves to the pile.
        tl.add(() => {
          cast()?.place({ listener: { x: SPOTS.listenerFromX, show: true } });
          cue("hum", { seconds: 6 });
        }, 0.5);
        tl.add(() => cast()?.place({ listener: { x: SPOTS.listenerX } }), 0.9);
        // 2. Its rings pulse onto one locked copy, with the beat.
        tl.set(miniEl.current, { ...miniAt("pile"), autoAlpha: 0 }, 1.6);
        tl.to(miniEl.current, { autoAlpha: 1, duration: dur(300) }, 1.6);
        tl.add(() => {
          cast()?.listener()?.beat(420, 4);
          cue("beat", { values: remainders(story.start, story.N).slice(0, 4), modulus: story.N });
        }, 1.8);
        // 3. The scrambled characters turn into the real statement, line by line. A rust edge appears.
        tl.add(() => setMini("stolen"), 3.4);
        // 4. The readable statement lifts off the pile...
        tl.to(miniEl.current, { ...miniAt("lifted"), duration: dur(700), ease: VAULT }, 5.0);
        // ...then every other copy flips open with a rust edge, quickly, one after another.
        for (let k = 1; k <= n; k++) {
          tl.add(() => {
            live.current.opened = k;
            setOpened(k);
            setMarker(0.86, false, { copied: true, opened: k });
          }, (still ? 5.6 : 5.5) + k * 0.05);
        }
      });
    },
  }));

  // The diorama shows the same copies as the stack: one per visit, from the marker.
  const dio = { copies: copied ? sheetsAt(marker) : 0, opened: Math.min(opened, copied ? sheetsAt(marker) : 0), time: marker, hazeFrom: HAZE_FROM };
  const hazeLeft = `${HAZE_FROM * 100}%`;
  const hazeMid = `${((HAZE_FROM + 1) / 2) * 100}%`;

  return (
    <div ref={root} className="s2">
      {/* V9 3.6: the same story as a small diorama, in the empty column under the question */}
      <figure className="s2__diorama" aria-hidden="true">
        {flat ? (
          <Diorama2D {...dio} />
        ) : (
          <Suspense fallback={<Diorama2D {...dio} />}>
            <Diorama3D {...dio} onFail={() => setFlat(true)} />
          </Suspense>
        )}
      </figure>

      {/* You, on your phone, at one end of the line */}
      <div className="s2__you" style={{ left: vx(SPOTS.youX), top: vy(SPOTS.wireY) }}>
        <svg viewBox="0 0 36 60" className="s2__phone" role="img" aria-label="Your phone">
          <rect x="1" y="1" width="34" height="58" rx="6" />
          <rect x="5" y="9" width="26" height="40" rx="1.5" className="s2__screen" />
          <rect x="14" y="53" width="8" height="2.5" rx="1.2" className="s2__screen" />
        </svg>
        <span className="s2__you-label">You</span>
      </div>

      {/* the line between you and your bank, and the thief's tap on it */}
      <div className="s2__wire" style={{ left: vx(SPOTS.youX), width: `${(SPOTS.keeperX - SPOTS.youX) * 100}vw`, top: vy(SPOTS.wireY) }} />
      <Tap x={vx(SPOTS.dropX)} wireY={vy(SPOTS.wireY)} toY={vy(SPOTS.collectorY)} />
      <div ref={ghost} className="s2__ghost" style={{ left: vx(SPOTS.dropX) }} aria-hidden="true" />

      {/* one copy: locked on the pile, opened line by line, then lifted off */}
      <div ref={miniEl} className="s2__mini">
        <Statement state={mini} pace="slow" />
      </div>

      {/* the timeline: today to later, fading into a haze. No year: nobody knows it. Kept above the scene marks on short screens. */}
      <div className="s2__time" style={{ left: vx(SPOTS.timeFrom), width: `${(SPOTS.timeTo - SPOTS.timeFrom) * 100}vw`, top: `min(${vy(SPOTS.timeY)}, calc(100vh - 2 * var(--margin) - 132px))` }}>
        <span className="s2__time-label">Time</span>
        <Fader label="Time" value={marker} onChange={(v) => setMarker(v, false)} />
        <div className="s2__fade" style={{ left: hazeLeft }} aria-hidden="true" />
        <div className="s2__haze" style={{ left: hazeLeft }} aria-hidden="true">
          <span className="s2__q">?</span>
        </div>
        <div className="s2__ends">
          <span>today</span>
          <span>later</span>
        </div>
        <div className="s2__unknown" style={{ left: hazeMid }}>
          Nobody knows when
        </div>
      </div>
      <span className="s2__sr" aria-live="polite">
        {opened > 0 ? "A quantum computer opens every copy." : ""}
      </span>
    </div>
  );
}
