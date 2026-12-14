import { Suspense, lazy, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { SECRET_SIZE, ZONES, clueLines, makeLock, rng, sliderToSigma } from "../../core/lwe.mjs";
import { cue } from "../../sound/cues";
import { NOISE_LOCK_SEED } from "../../teach/lessons";
import { Fader } from "../../ui/Fader";
import { GrainLayer } from "../../ui/Grain";
import type { ViewProps } from "../../film/types";
import { vx, vy } from "../collector/layout";
import { metersReady, metersState, onMetersReady, readingAt, startMeters, stopMeters } from "./meterStore";
import { reducedMotion } from "../../ui/motion";
import { Noise2D } from "./Noise2D";
import "./noise.css";

// three.js is loaded only for the points in fog (V9 3.6).
const Noise3D = lazy(() => import("./Noise3D"));
/** The 3D strip only shows when the gap under the clues is at least this tall. */
const MIN_STRIP = 56;

export type NoiseSceneHandle = {
  reset(): void;
  /** Step 1: the covered secret and five clue lines. */
  clues(instant: boolean): void;
  /** Step 2: the slider at zero and the two meters, both full. */
  meters(instant: boolean): void;
  /** Steps 3 to End: move the Noise slider, the same control a person drags. */
  noise(to: number, instant: boolean, sound?: "thud" | "static"): void;
};

export const S5 = { leftX: 0.37, secretY: 0.12, cluesY: 0.3, meterX: 0.72, meterY: 0.12, sliderY: 0.76 } as const;

/** A little noise: the middle of "just right". */
export const A_LITTLE = 0.36;

/** The same lock every time the scene runs, so the clue numbers stay put while only the errors change. */
const LOCK_SEED = NOISE_LOCK_SEED;

/** Words on a meter, from the real share (section 8). */
function meterWord(share: number, who: "hacker" | "keeper") {
  if (share >= 0.95) return "Gets in";
  if (share <= 0.05) return "Locked out";
  if (who === "keeper" && share >= 0.4 && share <= 0.62) return "Just guessing";
  return "Gets in sometimes";
}

/**
 * Scene 5: the noise. Learning With Errors, small: 8 secret numbers, 16 clues.
 * Play: one slider, Noise. The meters are real trials, run in a worker at start-up.
 */
export function NoiseScene({ ref }: ViewProps<NoiseSceneHandle>) {
  const [showClues, setShowClues] = useState(false);
  const [showMeters, setShowMeters] = useState(false);
  const [x, setX] = useState(0);
  const [ready, setReady] = useState(metersReady());
  const [, setRound] = useState(0);
  /** The words follow the slider 150 ms behind, so a screen reader isn't flooded while it moves. */
  const [wordsX, setWordsX] = useState(0);
  const [still, setStill] = useState(false);
  const raf = useRef<number | null>(null);
  const [flat, setFlat] = useState(() => reducedMotion());
  const root = useRef<HTMLDivElement>(null);
  const cluesEl = useRef<HTMLDivElement>(null);
  const sliderEl = useRef<HTMLDivElement>(null);
  const metersEl = useRef<HTMLDivElement>(null);
  /** The free strip between the clues and the slider, measured. */
  const [strip, setStrip] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const xRef = useRef(0);

  useEffect(() => {
    startMeters();
    return onMetersReady(() => {
      setReady(true);
      setRound((r) => r + 1);
    });
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setWordsX(x), 150);
    return () => clearTimeout(t);
  }, [x]);
  useEffect(() => () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
  }, []);

  const set = (v: number) => {
    xRef.current = v;
    setX(v);
  };
  const glide = (to: number, ms: number, done?: () => void) => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    const from = xRef.current;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      set(from + (to - from) * e);
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else {
        raf.current = null;
        done?.();
      }
    };
    raf.current = requestAnimationFrame(tick);
  };

  useImperativeHandle(ref, () => ({
    reset() {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      setShowClues(false);
      setShowMeters(false);
      set(0);
      setStill(true);
    },
    clues(instant) {
      setStill(instant);
      setShowClues(true);
    },
    meters(instant) {
      setStill(instant);
      setShowClues(true);
      setShowMeters(true);
      set(0);
    },
    noise(to, instant, sound) {
      setStill(instant);
      setShowClues(true);
      setShowMeters(true);
      if (instant) {
        if (raf.current !== null) cancelAnimationFrame(raf.current);
        set(to);
        return;
      }
      if (sound === "static") cue("static", { seconds: 3 });
      glide(to, 1300, () => sound === "thud" && cue("thud"));
    },
  }));

  useLayoutEffect(() => {
    const measure = () => {
      const r = root.current?.getBoundingClientRect();
      const c = cluesEl.current?.getBoundingClientRect();
      const sl = sliderEl.current?.getBoundingClientRect();
      if (!r || !c || !sl) return setStrip(null);
      const top = c.bottom - r.top + 14;
      const height = Math.min(240, sl.top - r.top - 14 - top);
      if (height < MIN_STRIP) return setStrip(null);
      // never under the meters
      const m = metersEl.current?.getBoundingClientRect();
      const room = m ? m.left - c.left - 24 : sl.width;
      setStrip({ left: c.left - r.left, top, width: Math.min(sl.width, height * 6, 620, room), height });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [showClues, showMeters]);

  const sigma = sliderToSigma(x);
  const lock = useMemo(() => makeLock(sigma, rng(LOCK_SEED)), [sigma]);
  const lines = clueLines(lock);
  const reading = readingAt(x);
  const words = readingAt(still ? x : wordsX);
  const state = metersState();
  // Grain thickens over the secret as the noise rises: 0 to 35%.
  const grain = sigma === 0 ? 0 : 0.08 + 0.27 * Math.min(1, (x - ZONES.justRight) / (1 - ZONES.justRight));

  return (
    <div ref={root} className={"s5" + (still ? " s5--still" : "")}>
      {/* the secret: eight covered numbers */}
      <div className="s5__secret" style={{ left: vx(S5.leftX), top: vy(S5.secretY) }}>
        <p className="secondary s5__label">
          <span className="secret-word">The secret</span>: {SECRET_SIZE} numbers
        </p>
        <div className="s5__cells">
          {Array.from({ length: SECRET_SIZE }, (_, i) => (
            <span key={i} className="s5__cell" aria-hidden="true" />
          ))}
          <GrainLayer amount={grain} style={{ inset: -6 }} />
        </div>
      </div>

      {/* five of the public clues */}
      {showClues && (
        <div ref={cluesEl} className="s5__clues" style={{ left: vx(S5.leftX), top: vy(S5.cluesY) }}>
          <p className="secondary s5__label">Clues, public</p>
          {lines.map((l, i) => (
            <p key={i} className="s5__clue mono" style={{ animationDelay: `${i * 90}ms` }}>
              {l}
            </p>
          ))}
        </div>
      )}

      {/* two tall meters */}
      {showMeters && (
        <div ref={metersEl} className="s5__meters" style={{ left: vx(S5.meterX), top: vy(S5.meterY) }}>
          {(["hacker", "keeper"] as const).map((who) => {
            const v = reading ? reading[who] : null;
            const w = words?.at;
            const wins = w ? (who === "hacker" ? w.hackerWins : w.keeperWins) : 0;
            const ci = words ? (who === "hacker" ? words.hackerCI : words.keeperCI) : null;
            return (
              <div key={who} className="s5__meter">
                <div className="s5__bar" aria-hidden="true">
                  <div className="s5__fill" style={{ height: `${(v ?? 0) * 100}%` }} />
                </div>
                <p className="s5__who" title={who === "hacker" ? "A direct equation solver: school algebra on the first 8 clues" : undefined}>{who === "hacker" ? "Equation solver" : "Keeper"}</p>
                <p className="s5__reading" aria-live="polite">
                  {!w ? (
                    <span className="secondary">Working it out…</span>
                  ) : (
                    <>
                      {meterWord(wins / w.trials, who)} <span className="mono">{Math.round((wins / w.trials) * 100)}%</span>
                    </>
                  )}
                </p>
                {w && ci && (
                  <p className="s5__count secondary" title="Successes / trials, and the 95% Wilson interval: where the true rate probably lies">
                    <span className="mono">
                      {wins.toLocaleString("en-US")}/{w.trials.toLocaleString("en-US")}
                    </span>
                    <br />
                    {(ci[0] * 100).toFixed(1)}–{(ci[1] * 100).toFixed(1)}%
                  </p>
                )}
              </div>
            );
          })}
          <p className="s5__legend secondary">
            Successes / trials, 95% range. {state.done ? "" : state.stopped ? "Stopped." : "More trials running… "}
            {!state.done && !state.stopped && state.trials > 0 && (
              <button type="button" className="s5__stop" onClick={stopMeters}>
                Stop
              </button>
            )}
          </p>
        </div>
      )}

      {/* V9 3.6: points jitter in fog; the solver's ruler misses; the Keeper's magnet snaps them back. From the meters' own numbers. */}
      {showMeters && strip && reading && (
        <figure className="s5__three" aria-hidden="true" style={strip}>
          {flat ? (
            <Noise2D sigma={sigma} hacker={reading.hacker} keeper={reading.keeper} />
          ) : (
            <Suspense fallback={<Noise2D sigma={sigma} hacker={reading.hacker} keeper={reading.keeper} />}>
              <Noise3D sigma={sigma} hacker={reading.hacker} keeper={reading.keeper} onFail={() => setFlat(true)} />
            </Suspense>
          )}
        </figure>
      )}

      {/* the one control */}
      {showMeters && (
        <div ref={sliderEl} className="s5__slider" style={{ left: vx(S5.leftX), top: vy(S5.sliderY) }}>
          <Fader
            label="Noise"
            value={x}
            onChange={(v) => {
              if (raf.current !== null) cancelAnimationFrame(raf.current);
              setStill(false);
              set(v);
            }}
            zones={[
              { from: 0, label: "no noise" },
              { from: ZONES.justRight, label: "just right" },
              { from: ZONES.tooMuch, label: "too much" },
            ]}
          />
        </div>
      )}
    </div>
  );
}
