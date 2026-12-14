import { Suspense, lazy, useEffect, useImperativeHandle, useRef, useState } from "react";
import realNumber from "../../core/real-617-digit-number.txt?raw";
import { isPrime } from "../../core/rsa.mjs";
import { Button } from "../../ui/Button";
import type { ViewProps } from "../../film/types";
import { DEFAULT_PAIR } from "../../core/pairs.mjs";
import { getStory, setPair, useStory } from "../../film/story";
import { vx, vy } from "../collector/layout";
import { reducedMotion } from "../../ui/motion";
import { Bricks2D } from "./Bricks2D";
import { brickWords, trySplit, type Tried } from "./bricks";
import "./lock.css";

const Bricks3D = lazy(() => import("./Bricks3D"));

export type LockSceneHandle = {
  /** Opening position: no tray, nothing picked, nothing public. */
  reset(): void;
  /** Step 2: the tray appears. In Film (or replay) 5 and 11 are picked, the same way a click picks them. */
  primes(instant: boolean): void;
  /** Step 3: 55 rises to the top, in public; 5 and 11 slide behind the Keeper. */
  publish(instant: boolean): void;
  /** Step 5: 55 becomes the real 617-digit number. */
  real(instant: boolean): void;
};

/** The tray of primes (section 8). */
export const TRAY = [5, 7, 11, 13] as const;
/** Primes the "Now undo it" steppers walk through. */
const STEPPER_PRIMES = Array.from({ length: 60 }, (_, i) => i).filter(isPrime);

/** Where things sit, as fractions of the whole screen. */
export const S1 = {
  statementX: 0.45,
  statementY: 0.5,
  statementScale: 0.9,
  keeperX: 0.74,
  keeperY: 0.55,
  trayY: 0.76,
  trayX: [0.595, 0.66, 0.725, 0.79],
  eqY: 0.3,
  eqA: 0.6,
  eqTimes: 0.645,
  eqB: 0.69,
  eqEquals: 0.735,
  eqN: 0.785,
  publicX: 0.69,
  publicY: 0.13,
  /** V9 2.5: the prime bricks, in the free column to the right of the bank. */
  bricksX: 0.868,
  bricksY: 0.52,
  linksY: 0.86,
} as const;

type Phase = "none" | "tray" | "public";

const REAL = realNumber.trim();
/** The real number runs edge to edge just under the statement (half its height is 200px × scale). */
// Below the statement, but never down in the caption and Go deeper zone on short screens.
const realTop = (offsetPx = 0) =>
  `min(calc(${S1.statementY * 100}vh + ${200 * S1.statementScale + 34 + offsetPx}px - var(--margin)), calc(100vh - 2 * var(--margin) - ${120 - offsetPx}px))`;

/**
 * Scene 1: the lock. RSA with small numbers.
 * Play: pick any two primes; they multiply into N and the statement locks.
 * Then "Now undo it": two steppers to find which primes made N. Then the real one.
 */
export function LockScene({ ref, cast, mode }: ViewProps<LockSceneHandle>) {
  const story = useStory();
  const [phase, setPhase] = useState<Phase>("none");
  const [picked, setPicked] = useState<number[]>([]);
  const [showReal, setShowReal] = useState(false);
  const [undo, setUndo] = useState(false);
  const [guess, setGuess] = useState<[number, number]>([2, 3]);
  /** The last split tried with the steppers, for the bricks. */
  const [tried, setTried] = useState<Tried | null>(null);
  const [flatBricks, setFlatBricks] = useState(() => reducedMotion());
  const [instantFrame, setInstantFrame] = useState(false);
  const timers = useRef<number[]>([]);
  const live = useRef({ picked, phase });
  live.current = { picked, phase };

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  // An instant change shows its end state with no transitions, for one frame.
  useEffect(() => {
    if (!instantFrame) return;
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setInstantFrame(false)));
    return () => cancelAnimationFrame(r);
  }, [instantFrame]);

  const lockStatement = (instant: boolean) => cast()?.place({ statement: { state: "rsa" } }, instant);

  /**
   * Picking works the same for a click and for the film. Whatever two primes
   * are picked stay picked: they become the bank's pair for the whole story.
   */
  const pick = (p: number, instant = false) => {
    const now = live.current.picked;
    if (live.current.phase !== "tray" || now.length >= 2 || now.includes(p)) return;
    const next = [...now, p];
    live.current.picked = next;
    setPicked(next);
    if (next.length < 2) return;
    // Two primes: they multiply into N, the pair is the bank's from now on, and the statement locks.
    setPair(next[0], next[1]);
    if (mode === "drive") lockStatement(instant);
  };

  /** Changing your mind: take a prime back off and pick again. */
  const unpick = (p: number) => {
    if (live.current.phase !== "tray") return;
    const next = live.current.picked.filter((x) => x !== p);
    live.current.picked = next;
    setPicked(next);
  };

  useImperativeHandle(ref, () => ({
    reset() {
      clearTimers();
      live.current = { picked: [], phase: "none" };
      setPhase("none");
      setPicked([]);
      setShowReal(false);
      setUndo(false);
      setGuess([2, 3]);
      setTried(null);
      setInstantFrame(true);
    },
    primes(instant) {
      clearTimers();
      live.current = { picked: [], phase: "tray" };
      setPhase("tray");
      setPicked([]);
      if (instant) setInstantFrame(true);
      // Film picks 5 and 11, the same way a click would. In Drive, the viewer picks.
      // Replaying (Back) shows the pair already chosen.
      if (instant) {
        const s = getStory();
        live.current.picked = [s.p, s.q];
        setPicked([s.p, s.q]);
      } else if (mode === "film") {
        later(700, () => pick(DEFAULT_PAIR[0]));
        later(1500, () => pick(DEFAULT_PAIR[1]));
      }
    },
    publish(instant) {
      clearTimers();
      // Two picked: that pair. Nothing picked (Right pressed early): the pair the story already has.
      const now = live.current.picked;
      if (now.length === 2) setPair(now[0], now[1]);
      const s = getStory();
      live.current = { picked: [s.p, s.q], phase: "public" };
      setPicked([s.p, s.q]);
      setPhase("public");
      if (instant) setInstantFrame(true);
    },
    real(instant) {
      setShowReal(true);
      setUndo(false);
      if (instant) setInstantFrame(true);
    },
  }));

  const product = picked.length === 2 ? picked[0] * picked[1] : null;
  const N = phase === "public" ? story.N : product;

  /** Where each tray prime sits now. */
  const chipSpot = (p: number, i: number) => {
    const at = picked.indexOf(p);
    if (phase === "public") {
      // 5 and 11 slide behind the Keeper, out of sight; the others leave.
      if (at >= 0) return { x: S1.keeperX, y: S1.keeperY, cls: " s1__chip--hidden" };
      return { x: S1.trayX[i], y: S1.trayY, cls: " s1__chip--gone" };
    }
    if (at === 0) return { x: S1.eqA, y: S1.eqY, cls: " s1__chip--picked" };
    if (at === 1) return { x: S1.eqB, y: S1.eqY, cls: " s1__chip--picked" };
    return { x: S1.trayX[i], y: S1.trayY, cls: phase === "tray" ? "" : " s1__chip--gone" };
  };

  const stepGuess = (which: 0 | 1, dir: 1 | -1) => {
    const i = STEPPER_PRIMES.indexOf(guess[which]);
    const j = Math.max(0, Math.min(STEPPER_PRIMES.length - 1, i + dir));
    const out: [number, number] = [...guess];
    out[which] = STEPPER_PRIMES[j];
    setGuess(out);
    // every try is shown on the bricks: a right split comes apart, a wrong one bounces
    setTried((t) => ({ a: out[0], b: out[1], result: trySplit(story.N, out[0], out[1]), n: (t?.n ?? 0) + 1 }));
  };
  const guessProduct = guess[0] * guess[1];
  // Checked against the chosen N.
  const guessWords =
    guessProduct === story.N
      ? `Found them: ${guess[0]} × ${guess[1]} = ${story.N}. Easy with ${story.N}.`
      : guessProduct < story.N
        ? "Too small."
        : "Too big.";

  const drive = mode === "drive";
  /** Short screens: opening "Now undo it" lifts the bank (as the real-number step does), so the steppers, words and link all fit. */
  const short = typeof window !== "undefined" && window.innerHeight < 760;
  const openUndo = () => {
    setUndo(true);
    if (short) cast()?.place({ keeper: { y: 0.42 } }, false);
  };

  return (
    <div className={"s1" + (instantFrame ? " s1--instant" : "")}>
      {/* the tray, then the multiplication */}
      {phase !== "none" &&
        TRAY.map((p, i) => {
          const s = chipSpot(p, i);
          const chosen = picked.includes(p);
          return (
            <Button
              plain
              key={p}
              className={"s1__chip mono" + s.cls}
              style={{ left: vx(s.x), top: vy(s.y) }}
              aria-pressed={chosen}
              aria-label={`Prime ${p}`}
              tabIndex={phase === "tray" ? 0 : -1}
              onClick={() => (chosen ? unpick(p) : pick(p, false))}
            >
              {p}
            </Button>
          );
        })}
      {phase === "tray" && (
        <div className="s1__label" style={{ left: vx(S1.trayX[0] - 0.03), top: `calc(${vy(S1.trayY)} - 64px)` }}>
          {drive && picked.length < 2 ? "Pick any two primes" : "Primes"}
        </div>
      )}

      <div className={"s1__op mono" + (product && phase === "tray" ? " s1__op--on" : "")} style={{ left: vx(S1.eqTimes), top: vy(S1.eqY) }}>
        ×
      </div>
      <div className={"s1__op mono" + (product && phase === "tray" ? " s1__op--on" : "")} style={{ left: vx(S1.eqEquals), top: vy(S1.eqY) }}>
        =
      </div>

      {/* N: in the equation, then up top in public, then the real one */}
      {phase !== "none" && (
        <div
          className={"s1__n mono" + (N !== null ? " s1__n--on" : "") + (phase === "public" ? " s1__n--public" : "") + (showReal ? " s1__n--real" : "")}
          style={
            showReal
              ? { left: vx(S1.publicX), top: realTop() }
              : phase === "public"
                ? { left: vx(S1.publicX), top: vy(S1.publicY) }
                : { left: vx(S1.eqN), top: vy(S1.eqY) }
          }
        >
          <span className="s1__n-small">{N ?? ""}</span>
          <span className="s1__n-real" aria-label="A real 617-digit RSA number">
            {REAL}
          </span>
        </div>
      )}
      {phase === "public" && (
        <div className="s1__label s1__label--center" style={{ left: vx(S1.publicX), top: showReal ? realTop(-58) : vy(S1.publicY + 0.09) }}>
          {showReal ? "617 digits, public" : "Public"}
        </div>
      )}

      {/* V9 2.5: the prime bricks, fused into one block of N */}
      {phase === "public" && !showReal && (
        <figure className="s1bricks" style={{ left: vx(S1.bricksX), top: vy(S1.bricksY) }}>
          {flatBricks ? (
            <Bricks2D p={story.p} q={story.q} tried={drive && undo ? tried : null} />
          ) : (
            <Suspense fallback={<Bricks2D p={story.p} q={story.q} tried={null} />}>
              <Bricks3D p={story.p} q={story.q} tried={drive && undo ? tried : null} onFail={() => setFlatBricks(true)} />
            </Suspense>
          )}
          <figcaption className="s1bricks__words secondary">{brickWords(story.p, story.q, drive && undo ? tried : null)}</figcaption>
        </figure>
      )}

      {/* the play: try to undo it */}
      {drive && phase === "public" && (
        <div className="s1__undo" style={{ left: vx(S1.trayX[0] - 0.03), top: vy(undo && short ? 0.585 : S1.trayY - 0.04) }}>
          {undo && !showReal && (
            <>
              <div className="s1__steppers mono">
                <Stepper value={guess[0]} onStep={(d) => stepGuess(0, d)} label="First prime" />
                <span>×</span>
                <Stepper value={guess[1]} onStep={(d) => stepGuess(1, d)} label="Second prime" />
                <span>= {guessProduct}</span>
              </div>
              <p className={"s1__guess" + (guessProduct === story.N ? "" : " secondary")}>{guessWords}</p>
            </>
          )}
          <div className="s1__links">
            {!undo && !showReal && (
              <Button quiet onClick={openUndo}>
                Now undo it
              </Button>
            )}
            {undo && !showReal && (
              <Button quiet onClick={() => setShowReal(true)}>
                Try the real one
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stepper({ value, onStep, label }: { value: number; onStep: (d: 1 | -1) => void; label: string }) {
  return (
    <span className="s1__stepper" role="group" aria-label={label}>
      <Button plain className="s1__step" aria-label="Smaller" onClick={() => onStep(-1)}>
        −
      </Button>
      <span className="s1__step-value">{value}</span>
      <Button plain className="s1__step" aria-label="Bigger" onClick={() => onStep(1)}>
        +
      </Button>
    </span>
  );
}
