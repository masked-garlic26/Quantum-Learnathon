import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { latticeNumbers, rsaNumbers, spectrum } from "../../core/fourier.mjs";
import { remainders } from "../../core/shor.mjs";
import { Statement } from "../../cast/Statement";
import { cue } from "../../sound/cues";
import { Button } from "../../ui/Button";
import type { ViewProps } from "../../film/types";
import { getStory, useStory, word } from "../../film/story";
import { vx, vy } from "../collector/layout";
import "./twolocks.css";

export type TwoLocksSceneHandle = {
  /** Step 1: two locks, one hairline, the Listener between. Charts empty. */
  reset(): void;
  /** Step 2: Listen to both (the same button a person presses). */
  listen(instant: boolean): void;
  /** Step 3: everything stops and fades to nothing. */
  empty(instant: boolean): void;
};

/** Where things sit, as fractions of the whole screen. */
export const S6 = {
  splitX: 0.64,
  leftX: 0.49,
  rightX: 0.79,
  labelY: 0.12,
  statementY: 0.32,
  statementScale: 0.55,
  listenerX: 0.64,
  listenerY: 0.3,
  listenerScale: 0.8,
  chartY: 0.52,
  chartH: 0.18,
  chartW: 0.24,
  buttonY: 0.875,
} as const;

/** Same vertical scale for both charts: 0 to 50%. */
const SCALE = 0.5;

type Spectra = { rsa: Float64Array; lattice: Float64Array; run: number };

/** The same transform, the same 256 positions, for both locks. Fresh lattice samples every time. RSA uses the bank's pair and its working start. */
function measure(run: number): Spectra {
  const s = getStory();
  return { rsa: spectrum(rsaNumbers(s.starts.works, s.N)), lattice: spectrum(latticeNumbers()), run };
}

/** Spikes: positions holding more than 5% of the strength. */
export const spikesIn = (v: Float64Array) => Array.from(v).filter((x) => x > 0.05).length;

/**
 * Scene 6: same attack, two locks. The moment that wins the track.
 * Play: press Listen to both again, as often as you like.
 */
export function TwoLocksScene({ ref, cast }: ViewProps<TwoLocksSceneHandle>) {
  useStory(); // re-measure labels if the pair changes
  const [data, setData] = useState<Spectra | null>(null);
  const [opened, setOpened] = useState(false);
  const [held, setHeld] = useState(false);
  const [gone, setGone] = useState(false);
  const [still, setStill] = useState(true);
  const timers = useRef<number[]>([]);
  const runs = useRef(0);

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  /** Pressing Listen to both: the same for the viewer and the film. */
  const listen = (instant: boolean) => {
    clearTimers();
    setStill(instant);
    setGone(false);
    setData(measure(++runs.current));
    if (instant) {
      setOpened(true);
      setHeld(true);
      cast()?.place({ statement: { state: "stolen" } }, true);
      return;
    }
    setOpened(false);
    setHeld(false);
    cast()?.place({ statement: { state: "rsa" } }, true);
    // Left: the beat, from the left speaker; the rings pulse with it; the lock opens.
    later(900, () => {
      const s = getStory();
      cue("beat", { values: remainders(s.starts.works, s.N).slice(0, 8), modulus: s.N, pan: -1 });
      cast()?.listener()?.beat(420);
    });
    later(2700, () => {
      setOpened(true);
      cast()?.place({ statement: { state: "stolen" } });
    });
    // Right: static from the right speaker, a dull thud; the lock holds.
    later(3400, () => {
      cast()?.listener()?.beat(null);
      cue("static", { seconds: 2.2, pan: 1 });
    });
    later(5600, () => {
      cue("thud", { pan: 1 });
      setHeld(true);
    });
  };

  useImperativeHandle(ref, () => ({
    reset() {
      clearTimers();
      setData(null);
      setOpened(false);
      setHeld(false);
      setGone(false);
      setStill(true);
    },
    listen,
    empty(instant) {
      clearTimers();
      setStill(instant);
      setGone(true);
      cast()?.listener()?.beat(null);
    },
  }));

  return (
    <div className={"s6" + (still ? " s6--still" : "") + (gone ? " s6--gone" : "")}>
      <div className="s6__split" style={{ left: vx(S6.splitX) }} />
      <p className="s6__name" style={{ left: vx(S6.leftX), top: vy(S6.labelY) }}>
        RSA
      </p>
      <p className="s6__name" style={{ left: vx(S6.rightX), top: vy(S6.labelY) }}>
        Lattice
      </p>

      {/* the lattice statement: grained, and it holds */}
      <div className={"s6__lattice" + (held ? " s6__lattice--held" : "")} style={{ left: vx(S6.rightX), top: vy(S6.statementY) }}>
        <Statement state="lattice" instant />
      </div>

      {(["rsa", "lattice"] as const).map((which) => {
        const values = data?.[which];
        const peak = values ? Math.max(...values) : 0;
        return (
          <div
            key={which}
            className="s6__chart"
            style={{ left: vx(which === "rsa" ? S6.leftX : S6.rightX), top: vy(S6.chartY), width: `${S6.chartW * 100}vw`, height: `${S6.chartH * 100}vh` }}
            role="img"
            aria-label={values ? `${which === "rsa" ? "RSA" : "Lattice"}: highest spike ${Math.round(peak * 100)}%` : undefined}
          >
            <span className="s6__axis">50%</span>
            {values &&
              Array.from(values, (v, i) =>
                v < 0.0015 ? null : (
                  <div
                    key={`${data!.run}-${i}`}
                    className={"s6__bar" + (v > 0.1 ? " s6__bar--spike" : "")}
                    style={{ left: `${(i / values.length) * 100}%`, height: `${Math.min(1, v / SCALE) * 100}%` }}
                  />
                ),
              )}
            {values && (
              <span className="s6__peak mono">
                {which === "rsa" ? `${word(spikesIn(values))} spike${spikesIn(values) === 1 ? "" : "s"}, up to` : "never above"} {Math.round(peak * 100)}%
              </span>
            )}
          </div>
        );
      })}

      {!gone && (
        <div className="s6__button" style={{ left: vx(S6.splitX), top: vy(S6.buttonY) }}>
          <Button main onClick={() => listen(false)}>
            Listen to both
          </Button>
        </div>
      )}
      <span className="s6__sr" aria-live="polite">
        {opened ? "The RSA lock opens. " : ""}
        {held ? "The lattice lock holds." : ""}
      </span>
    </div>
  );
}
