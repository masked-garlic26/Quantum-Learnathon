import { Suspense, lazy, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { BAD_2D, FILM_MOVES_2D, GOOD_2D, combine, guessesToTry, length } from "../../core/lattice.mjs";
import { cue } from "../../sound/cues";
import { Button } from "../../ui/Button";
import { Fader } from "../../ui/Fader";
import { reducedMotion } from "../../ui/motion";
import { Stepper } from "../../ui/Stepper";
import type { ViewProps } from "../../film/types";
import { ARROW_LABEL, answerSteps, answerVector, basisFor, hintsFor, hintsShown, isWin, shortestLength, winLine, winWords, type Dims } from "./hints";
import "./grid.css";

// three.js is loaded only when the grid tilts into 3D (section 13).
const Grid3D = lazy(() => import("./Grid3D"));

export type GridSceneHandle = {
  reset(): void;
  /** Step 1: the two long arrows from the start dot. */
  arrows(instant: boolean): void;
  /** Step 2: four moves, each landing closer (Film), or the viewer's steppers (Drive). */
  hop(instant: boolean): void;
  /** Step 3: the grid tilts into 3D and turns slowly. */
  tilt(instant: boolean): void;
  /** Step 4: the dimension slider runs up. */
  dims(instant: boolean): void;
};

/** The 2D field at rest: x from -8 to 20, y from -4 to 25, so both long arrows fit (section 8). */
const BOX = { x0: -8, y0: -4, w: 28, h: 29 };
type Box = typeof BOX;
const RANGE = { min: -8, max: 8 };
/** Dimension slider: 0 to 1 → 2 to 768 dimensions. */
const dimsAt = (t: number) => Math.max(2, Math.min(768, Math.round(2 * Math.pow(384, t))));
const tFor = (d: number) => Math.log(d / 2) / Math.log(384);

const fmt = (n: number) => n.toFixed(1);
const vec = (v: number[]) => `(${v.map((x) => (x < 0 ? `−${-x}` : x)).join(", ")})`;
const ARROW_NAMES = ["arrow 1", "arrow 2", "arrow 3"];

/** The hops of a path: each step along arrow 1, then arrow 2 (then arrow 3), as segments. */
function hopsOf(basis: number[][], steps: number[]): { from: number[]; to: number[]; arrow: number }[] {
  const out: { from: number[]; to: number[]; arrow: number }[] = [];
  let at = new Array(basis[0].length).fill(0);
  steps.forEach((n, i) => {
    const dir = Math.sign(n);
    for (let k = 0; k < Math.abs(n); k++) {
      const next = at.map((x, j) => x + dir * basis[i][j]);
      out.push({ from: at, to: next, arrow: i });
      at = next;
    }
  });
  return out;
}

/** The view that holds the resting field, the start, the whole path and the landing dot, with a margin. */
function boxFor(points: number[][]): Box {
  let x0 = BOX.x0, x1 = BOX.x0 + BOX.w, y0 = BOX.y0, y1 = BOX.y0 + BOX.h;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x - 3);
    x1 = Math.max(x1, x + 3);
    y0 = Math.min(y0, y - 3);
    y1 = Math.max(y1, y + 3);
  }
  const side = Math.max(x1 - x0, y1 - y0);
  return { x0: (x0 + x1) / 2 - side / 2, y0: (y0 + y1) / 2 - side / 2, w: side, h: side };
}

/** An arrowhead at `to`, pointing away from `from`, `size` long. */
function head(from: number[], to: number[], size: number) {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const bx = to[0] - ux * size, by = to[1] - uy * size;
  const px = -uy * size * 0.45, py = ux * size * 0.45;
  return `${to[0]},${-to[1]} ${bx + px},${-(by + py)} ${bx - px},${-(by - py)}`;
}

/** The grid's dots repeat every 7 in x and y (the good arrows' grid has 7 dots per 7 × 7 square), so one tile draws them all at any zoom. */
const TILE = Array.from({ length: 7 }, (_, x) => [x, (3 * x) % 7]);

/**
 * Scene 4: the grid. The Shortest Vector Problem, small.
 * Play, 2D: steppers for steps along each arrow; the path shows every hop.
 * Play, 3D: the same with three arrows; drag to rotate.
 */
export function GridScene({ ref, mode }: ViewProps<GridSceneHandle>) {
  const [showArrows, setShowArrows] = useState(false);
  const [three, setThree] = useState(false);
  const [s2, setS2] = useState<number[]>([0, 0]);
  const [s3, setS3] = useState<number[]>([0, 0, 0]);
  const [best, setBest] = useState<{ 2: number | null; 3: number | null }>({ 2: null, 3: null });
  const [since, setSince] = useState<{ 2: number; 3: number }>({ 2: 0, 3: 0 });
  const [shown, setShown] = useState<{ 2: boolean; 3: boolean }>({ 2: false, 3: false });
  const [dimsOn, setDimsOn] = useState(false);
  const [t, setT] = useState(0);
  const [instantFrame, setInstantFrame] = useState(false);
  const [vb, setVb] = useState<Box>(BOX);
  const timers = useRef<number[]>([]);
  const latest = useRef({ 2: [0, 0], 3: [0, 0, 0] } as Record<Dims, number[]>);
  const bestRef = useRef<{ 2: number | null; 3: number | null }>({ 2: null, 3: null });
  const raf = useRef<number | null>(null);
  const zoomRaf = useRef<number | null>(null);
  const vbRef = useRef<Box>(BOX);

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach((x) => window.clearTimeout(x));
    timers.current = [];
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
  };
  useEffect(
    () => () => {
      clearTimers();
      if (zoomRaf.current !== null) cancelAnimationFrame(zoomRaf.current);
    },
    [],
  );

  const dims: Dims = three ? 3 : 2;
  const steps = three ? s3 : s2;
  const bad = basisFor(dims);
  const landing = combine(bad, steps);
  const moved = steps.some((x) => x !== 0);
  const len = length(landing);
  const won = isWin(dims, steps) && !shown[dims];
  const drive = mode === "drive";

  /** A move, the same for a click and for the film: record it, pluck; release on a win. */
  const move = (d: Dims, next: number[], sound: boolean, viaShowMe = false) => {
    latest.current[d] = next;
    (d === 2 ? setS2 : setS3)(next);
    setShown((s) => ({ ...s, [d]: viaShowMe }));
    const L = length(combine(basisFor(d), next));
    // "Show me" is the answer, not a try: it doesn't count towards your best or the hints.
    if (next.some((x) => x !== 0) && !viaShowMe) {
      const b = bestRef.current[d];
      const improved = b === null || L < b - 1e-9;
      bestRef.current = { ...bestRef.current, [d]: improved ? L : b };
      setBest(bestRef.current);
      // "Moves since your best distance improved", for the hints.
      setSince((s) => ({ ...s, [d]: improved ? 0 : s[d] + 1 }));
    }
    if (!sound) return;
    setInstantFrame(false);
    if (isWin(d, next) && !viaShowMe) cue("release");
    else cue("pluck", { value: Math.max(1, 54 - Math.round(L * 3)) });
  };

  const filmMoves = (instant: boolean) => {
    if (instant) {
      FILM_MOVES_2D.forEach((m) => move(2, [...m], false));
      return;
    }
    FILM_MOVES_2D.forEach((m, i) => later(300 + i * 1050, () => move(2, [...m], true)));
  };

  /** Auto-zoom: about 400 ms, eased, so the start, the whole path and the landing dot fit. */
  const points2 = useMemo(() => [[0, 0], ...hopsOf(BAD_2D as number[][], s2).map((h) => h.to)], [s2]);
  const target = useMemo(() => boxFor(points2), [points2]);
  useEffect(() => {
    if (zoomRaf.current !== null) cancelAnimationFrame(zoomRaf.current);
    const from = vbRef.current;
    if (instantFrame || reducedMotion()) {
      vbRef.current = target;
      setVb(target);
      return;
    }
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 400);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      const b = { x0: from.x0 + (target.x0 - from.x0) * e, y0: from.y0 + (target.y0 - from.y0) * e, w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e };
      vbRef.current = b;
      setVb(b);
      if (k < 1) zoomRaf.current = requestAnimationFrame(tick);
    };
    zoomRaf.current = requestAnimationFrame(tick);
  }, [target, instantFrame]);

  const resetPlay = () => {
    setS2([0, 0]);
    setS3([0, 0, 0]);
    latest.current = { 2: [0, 0], 3: [0, 0, 0] };
    bestRef.current = { 2: null, 3: null };
    setBest(bestRef.current);
    setSince({ 2: 0, 3: 0 });
    setShown({ 2: false, 3: false });
  };

  useImperativeHandle(ref, () => ({
    reset() {
      clearTimers();
      setShowArrows(false);
      setThree(false);
      resetPlay();
      setDimsOn(false);
      setT(0);
      setInstantFrame(true);
    },
    arrows(instant) {
      setShowArrows(true);
      setInstantFrame(instant);
    },
    hop(instant) {
      clearTimers();
      setShowArrows(true);
      setInstantFrame(instant);
      if (mode === "film" || instant) filmMoves(instant);
    },
    tilt(instant) {
      clearTimers();
      setThree(true);
      setInstantFrame(instant);
    },
    dims(instant) {
      clearTimers();
      setThree(true);
      setDimsOn(true);
      setInstantFrame(instant);
      if (instant) {
        setT(1);
        return;
      }
      // 2, then 3, then all the way up to 768.
      setT(0);
      later(500, () => setT(tFor(3)));
      later(1100, () => {
        const from = tFor(3);
        const t0 = performance.now();
        const tick = (now: number) => {
          const k = Math.min(1, (now - t0) / 1300);
          setT(from + (1 - from) * k * k);
          if (k < 1) raf.current = requestAnimationFrame(tick);
        };
        raf.current = requestAnimationFrame(tick);
      });
    },
  }));

  // the 2D field, at the current zoom
  const k = vb.w / BOX.w; // 1 at rest, bigger when zoomed out
  const dotR = Math.min(0.2 * Math.sqrt(k), 0.9);
  // Far out, the dots get dense: they lighten, but never vanish.
  const dotFade = Math.max(0.35, Math.min(1, 2.2 / k));
  const hops2 = useMemo(() => hopsOf(BAD_2D as number[][], s2), [s2]);
  const landing2 = combine(BAD_2D as number[][], s2);
  const moved2 = s2.some((x) => x !== 0);
  const won2 = isWin(2, s2) && !shown[2];

  // hints, in sage: Drive only, after moves that don't improve your best
  const hints = drive && !won && !shown[dims] ? hintsFor(dims).slice(0, hintsShown(dims, since[dims])) : [];
  const hintArrow = hints.some((h) => h.kind === "arrow");
  // Shown: the dotted arrow's label once it appears, and the latest words. 3D's step counts add up on one line.
  const texts = hints.filter((h) => h.kind === "text").map((h) => h.text);
  const numbered = texts.filter((x) => x.startsWith("Arrow "));
  const latestWords = numbered.length ? numbered.join(" ") : texts.at(-1);

  const d = dimsAt(t);
  const guesses = guessesToTry(d).toString();
  const guessText = guesses.length <= 7 ? Number(guesses).toLocaleString("en-US") : guesses;
  const best2 = shortestLength(2);
  const answer = answerSteps(dims);

  return (
    <div className={"s4" + (instantFrame ? " s4--instant" : "") + (three ? " s4--three" : "") + (dimsOn && guesses.length > 7 ? " s4--huge" : "")}>
      <div className="s4__wrap">
        {/* what you're doing, before anything is touched */}
        <div className="s4__goal">
          <p>
            <strong>Goal:</strong> land on the dot closest to the big start dot.
          </p>
          <p>
            <strong>How:</strong> choose how many steps to take along each arrow (negative means go backwards).
          </p>
          <p>
            <strong>Score:</strong> the "away" number is your distance from the start. Smaller is better. Best possible: {fmt(best2)}.
          </p>
        </div>
        <p className="s4__lattice secondary">This is the lattice idea. Finding the shortest hop is the attacker's job. In hundreds of dimensions, guessing gets nowhere.</p>

        <div className="s4__main">
          <div className="s4__field">
            {/* 2D */}
            <svg
              className="s4__svg"
              viewBox={`${vb.x0} ${-(vb.y0 + vb.h)} ${vb.w} ${vb.h}`}
              role="img"
              aria-label="A field of dots, with two long arrows from the start dot"
            >
              <defs>
                <pattern id="s4-dots" patternUnits="userSpaceOnUse" x="0" y="0" width="7" height="7">
                  {TILE.flatMap(([x, y]) =>
                    [0, 7].flatMap((ox) => [0, 7].map((oy) => <circle key={`${x}-${y}-${ox}-${oy}`} cx={x + ox} cy={y + oy} r={dotR} className="s4__dot" />)),
                  )}
                </pattern>
              </defs>
              <rect x={vb.x0} y={-(vb.y0 + vb.h)} width={vb.w} height={vb.h} fill="url(#s4-dots)" opacity={dotFade} />

              {showArrows &&
                (BAD_2D as number[][]).map((v, i) => (
                  <g key={i} className={`s4__arrow s4__arrow--${i + 1}`}>
                    <line x1="0" y1="0" x2={v[0]} y2={-v[1]} vectorEffect="non-scaling-stroke" />
                    <polygon points={head([0, 0], v, 1.1 * k)} />
                    {/* labels sit beside the tips, away from the other arrow, on a halo of paper */}
                    <text x={v[0] + (i === 0 ? -0.9 : 0.9) * k} y={-v[1] + 0.35 * k} textAnchor={i === 0 ? "end" : "start"} className="s4__label" style={{ fontSize: 1.15 * k }}>
                      {vec(v)}
                    </text>
                  </g>
                ))}
              {shown[2] &&
                !three &&
                (GOOD_2D as number[][]).map((v, i) => (
                  <g key={"g" + i} className="s4__good">
                    <line x1="0" y1="0" x2={v[0]} y2={-v[1]} vectorEffect="non-scaling-stroke" />
                    <polygon points={head([0, 0], v, 0.8 * k)} />
                  </g>
                ))}

              {/* the path: every hop, in its arrow's shade, then the landing dot */}
              {moved2 && !three && (
                <g className={"s4__path" + (won2 ? " s4__path--won" : "")}>
                  {hops2.map((h, i) => (
                    <g key={i} className={`s4__hop s4__hop--${h.arrow + 1}`}>
                      <line x1={h.from[0]} y1={-h.from[1]} x2={h.to[0]} y2={-h.to[1]} vectorEffect="non-scaling-stroke" />
                      <circle cx={h.to[0]} cy={-h.to[1]} r={0.22 * Math.sqrt(k)} />
                    </g>
                  ))}
                  {won2 && <line className="s4__won" x1="0" y1="0" x2={landing2[0]} y2={-landing2[1]} vectorEffect="non-scaling-stroke" />}
                  <circle cx={landing2[0]} cy={-landing2[1]} r={0.75 * Math.sqrt(k)} className="s4__land" vectorEffect="non-scaling-stroke" />
                </g>
              )}

              {/* hint: a dotted sage arrow from the start to the nearest dot */}
              {hintArrow && !three && (
                <g className="s4__hint-arrow">
                  <line x1="0" y1="0" x2={answerVector(2)[0]} y2={-answerVector(2)[1]} vectorEffect="non-scaling-stroke" />
                  <polygon points={head([0, 0], answerVector(2), 0.8 * k)} />
                </g>
              )}

              {/* the start dot: drawn last, so it is always on top, with a soft pulsing ring */}
              <circle cx="0" cy="0" r={0.42 * Math.sqrt(k)} className="s4__dot--start" />
              <circle cx="0" cy="0" r={0.9 * Math.sqrt(k)} className="s4__start-ring" vectorEffect="non-scaling-stroke" />
            </svg>

            {/* 3D, loaded on first use */}
            {three && (
              <Suspense fallback={null}>
                <Grid3D steps={s3} turning={!drive || !moved} hint={hintArrow} won={won} glow={isWin(3, s3)} />
              </Suspense>
            )}

          </div>

          {/* the play */}
          <div className="s4__panel">
            {!dimsOn && (
              <>
                {(three ? [0, 1, 2] : [0, 1]).map((i) => (
                  <div key={`${dims}-${i}`} className="s4__row">
                    <span className="s4__arrow-name">
                      <span className={`s4__swatch s4__swatch--${i + 1}`} aria-hidden="true" />
                      Steps along {ARROW_NAMES[i]}
                    </span>
                    <Stepper
                      label={`Steps along ${ARROW_NAMES[i]}`}
                      value={steps[i]}
                      min={RANGE.min}
                      max={RANGE.max}
                      onChange={(v) => {
                        if (!showArrows) setShowArrows(true);
                        const next = [...latest.current[dims]];
                        next[i] = v;
                        move(dims, next, true);
                      }}
                    />
                  </div>
                ))}
                <div className="s4__readout" aria-live="polite">
                  {moved ? (
                    <p>
                      Lands on <span className="mono">{vec(landing)}</span>, <span className="mono">{fmt(len)}</span> away.
                      {best[dims] !== null && !won && !shown[dims] && (
                        <span className="secondary">
                          {" "}
                          Your shortest so far: <span className="mono">{fmt(best[dims]!)}</span>
                        </span>
                      )}
                    </p>
                  ) : (
                    <p className="secondary">You're on the start dot.</p>
                  )}
                  {won && (
                    <>
                      <p className="s4__win">{winWords(dims)}</p>
                      <p>{winLine(dims)}</p>
                    </>
                  )}
                  {shown[dims] && (
                    <p className="secondary">
                      The answer: <span className="mono">{answer.map((x) => (x < 0 ? `−${-x}` : x)).join(", ")}</span> lands on{" "}
                      <span className="mono">{vec(answerVector(dims))}</span>.
                      {!three && " The short arrows (2, 1) and (−1, 3) draw the same grid."}
                    </p>
                  )}
                  {hintArrow && <p className="s4__hint s4__hint--arrow">{ARROW_LABEL}</p>}
                  {latestWords && (
                    <p key={latestWords} className="s4__hint">
                      {latestWords}
                    </p>
                  )}
                </div>
                <div className="s4__actions">
                  {drive && !shown[dims] && !won && (
                    <Button quiet onClick={() => move(dims, answerSteps(dims), true, true)}>
                      Show me
                    </Button>
                  )}
                  {three && <span className="secondary">Drag to turn it. Scroll or pinch to fly in.</span>}
                </div>
              </>
            )}

            {/* the dimension slider */}
            {dimsOn && (
              <div className="s4__dims">
                <Fader label="Dimensions" value={t} onChange={setT} ticks={8} />
                <div className="s4__dims-ends secondary">
                  <span>2</span>
                  <span>768</span>
                </div>
                {guesses.length <= 7 && (
                  <div className="s4__guesses">
                    <p className="s4__guesses-head">
                      Naive guessing in <span className="mono">{d}</span> dimensions (every step count on every arrow):
                    </p>
                    <p className="s4__guesses-n mono">{guessText}</p>
                  </div>
                )}
              </div>
            )}
          </div>
          {/* the huge number of guesses covers the field and the panel */}
          {dimsOn && guesses.length > 7 && (
            <div className="s4__guesses s4__guesses--huge">
              <p className="s4__guesses-head">
                Naive guessing in <span className="mono">{d}</span> dimensions: try every step count on every arrow. {guesses.length} digits:
              </p>
              <p className="s4__guesses-note">This is not how hard ML-KEM really is to attack. It shows why guessing fails.</p>
              <p className="s4__guesses-n mono">{guessText}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
