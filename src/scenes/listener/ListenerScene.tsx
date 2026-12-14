import { Suspense, lazy, useEffect, useImperativeHandle, useMemo, useState } from "react";
import { shorAttack, theoreticalQpeDistribution } from "../../core/shor.mjs";
import { crates, fmt, primeFactors, sharedBricks } from "../../core/walkthrough.mjs";
import { getStory, setStart as storeStart, useStory } from "../../film/story";
import { cue } from "../../sound/cues";
import { Button } from "../../ui/Button";
import { reducedMotion } from "../../ui/motion";
import type { ViewProps } from "../../film/types";
import { badPickFor, walkFor } from "./captions";
import { Walk2D } from "./Walk2D";
import type { Walk3DProps } from "./walkShared";
import "./listener.css";

const Walk3D = lazy(() => import("./Walk3D"));

/** The walkthrough, in order. Film plays the ones marked in scenes/index.tsx; Drive plays them all. */
export const STAGES = [
  "goal", "n", "a", "x", "modTiny", "modN", "row0", "row1", "row2", "row3", "rows",
  "repeat", "period", "halfway", "primes", "why", "circuit", "measured", "takeaway",
] as const;
export type Stage = (typeof STAGES)[number];

export type ListenerSceneHandle = {
  /** Opening position: nothing shown yet. */
  reset(): void;
  /** Sets the whole screen for one stage of the walkthrough. Each stage sets its full state. */
  go(stage: Stage, instant: boolean): void;
};

/** Where the cast sits: a row along the top of the view, small. */
export const S3 = {
  topY: 0.15,
  statementX: 0.6,
  statementScale: 0.3,
  listenerX: 0.7,
  listenerScale: 0.75,
  keeperX: 0.88,
  keeperScale: 0.45,
} as const;

/** Chart columns: the Q possible measured numbers, summed into 64 columns. */
const COLUMNS = 64;

const idx = (s: Stage) => STAGES.indexOf(s);
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = (n: number) => String(n).replace(/\d/g, (d) => SUP[+d]);

function Bricks({ n, shared = [], secret = false }: { n: number; shared?: number[]; secret?: boolean }) {
  const left = [...shared];
  return (
    <span className="s3w__bricks" aria-label={`${n} = ${primeFactors(n).join(" × ")}`}>
      {primeFactors(n).map((p, i) => {
        const k = left.indexOf(p);
        const hit = k >= 0;
        if (hit) left.splice(k, 1);
        return (
          <span key={i} className={"s3w__brick mono" + (hit ? " s3w__brick--shared" : "") + (secret ? " s3w__brick--secret" : "")}>
            {p}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Scene 3, rebuilt as a walkthrough a beginner can follow: the goal, the three
 * numbers (N, a, x), what "mod" means with crates, the rows one at a time, the
 * staircase, the period, halfway and the primes; then why a quantum computer,
 * the circuit, the Aer measurements, and only at the end the formula.
 * Every value comes from walkthrough.mjs (the teaching sequence) or from the
 * Aer artifact (the measurement); the two are never mixed.
 */
export function ListenerScene({ ref, cast, mode }: ViewProps<ListenerSceneHandle>) {
  const story = useStory();
  const N = story.N;
  const a = story.start;
  const [stage, setStage] = useState<Stage | null>(null);
  const [instantFrame, setInstantFrame] = useState(true);
  const [arith, setArith] = useState(false);
  const [showIdeal, setShowIdeal] = useState(true);
  const [tiny, setTiny] = useState({ value: 14, size: 5 });
  const [flat, setFlat] = useState(() => reducedMotion());
  const drive = mode === "drive";

  const w = useMemo(() => walkFor(story), [story]);
  const attack = useMemo(() => (idx(stage ?? "goal") >= idx("measured") ? shorAttack(a, N) : null), [a, N, stage]);
  const r = w.period ?? 0;
  const at = stage ? idx(stage) : -1;
  const past = (s: Stage) => at >= idx(s);

  // reduced motion can change while the page is open
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setFlat(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const placeCast = (s: Stage, instant: boolean) => {
    const c = cast();
    if (!c) return;
    const broken = w.halfway && !w.halfway.isMinusOne;
    c.place({ statement: { state: idx(s) >= idx("primes") && broken ? "stolen" : "rsa" } }, instant);
  };

  useImperativeHandle(ref, () => ({
    reset() {
      setStage(null);
      setArith(false);
      setInstantFrame(true);
    },
    go(s, instant) {
      setInstantFrame(instant);
      setStage(s);
      placeCast(s, instant);
      if (instant) return;
      const ww = walkFor(getStory());
      if (s.startsWith("row")) {
        const k = s === "rows" ? ww.period ?? 0 : Number(s.slice(3));
        const row = ww.rows[k];
        if (row) cue("pluck", { value: row.leftover, modulus: getStory().N });
      }
      if (s === "primes") cue(ww.halfway && !ww.halfway.isMinusOne ? "release" : "thud");
      if (s === "halfway" && (!ww.halfway || ww.halfway.isMinusOne)) cue("thud");
    },
  }));

  // ---- the visual for this stage ----
  let visual: Walk3DProps | null = null;
  let visualLabel = "";
  if (stage === "modTiny") {
    visual = { mode: "crates", value: tiny.value, size: tiny.size };
    visualLabel = `${tiny.value} blocks in crates of ${tiny.size}`;
  } else if (stage === "modN" && w.rows[2]) {
    visual = { mode: "crates", value: w.rows[2].shortcut!.product, size: N };
    visualLabel = `${fmt(w.rows[2].shortcut!.product)} blocks in crates of ${N}`;
  } else if (stage && stage.startsWith("row")) {
    const k = stage === "rows" ? r : Number(stage.slice(3));
    const row = w.rows[Math.min(k, w.rows.length - 1)];
    const value = row.shortcut ? row.shortcut.product : 1;
    visual = { mode: "crates", value, size: N };
    visualLabel = `x = ${row.x}: ${fmt(value)} blocks in crates of ${N}, ${row.leftover} left over`;
  } else if (stage && past("repeat") && !past("circuit")) {
    const mark = stage === "halfway" || stage === "primes" ? w.halfway?.x ?? null : stage === "period" ? r : null;
    visual = { mode: "stairs", values: w.stairs, period: r, N, mark };
    visualLabel = `The staircase: each step's height is its leftover; ${r} steps per turn`;
  } else if (stage === "circuit") {
    const Q = 4096;
    const ideal = Array.from({ length: COLUMNS }, () => 0);
    theoreticalQpeDistribution(a, N, Q).forEach((v, i) => (ideal[Math.floor((i / Q) * COLUMNS)] += v));
    visual = { mode: "ripple", ideal, after: true };
    visualLabel = "Ripple tank (ideal theory): waves from wrong answers cancel, the repeating ones reinforce";
  } else if (stage && past("measured") && attack?.measurement) {
    const m = attack.measurement;
    const per = m.Q / COLUMNS;
    const measured = new Array<number>(COLUMNS).fill(0);
    for (const o of m.outcomes) measured[Math.floor(o.y / per)] += o.count / m.shots;
    const ideal = new Array<number>(COLUMNS).fill(0);
    theoreticalQpeDistribution(a, N, m.Q).forEach((v, i) => (ideal[Math.floor(i / per)] += v));
    visual = { mode: "bars", measured, ideal, showIdeal };
    visualLabel = `Aer measurements${showIdeal ? " (bars), ideal theory (outlines)" : ""}: ${fmt(m.Q)} possible numbers in ${COLUMNS} columns`;
  }

  // ---- the card for this stage ----
  const rowsShown = (() => {
    if (!stage || !stage.startsWith("row")) return [];
    const k = stage === "rows" ? r : Number(stage.slice(3));
    const upto = Math.min(k, w.rows.length - 1);
    const list = w.rows.slice(0, upto + 1);
    return list.length > 5 ? [...list.slice(0, 2), null, ...list.slice(-2)] : list;
  })();
  const activeX = stage === "rows" ? r : stage?.startsWith("row") ? Number(stage.slice(3)) : -1;
  const bad = badPickFor(N);
  const tinyC = crates(tiny.value, tiny.size);

  const card = (() => {
    if (!stage) return null;
    switch (stage) {
      case "goal":
        return (
          <div className="s3w__goal">
            <p>
              <span className="mono s3w__big">{N}</span> <span className="secondary">public: everyone can see it</span>
            </p>
            <p>
              <span className="mono s3w__big secret-word">? × ?</span> <span className="secondary">the secret: two primes (burgundy marks a secret)</span>
            </p>
          </div>
        );
      case "n":
        return (
          <dl className="s3w__defs">
            <dt className="mono">N = {N}</dt>
            <dd>← the bank's public number from Scene 1</dd>
          </dl>
        );
      case "a":
        return (
          <div className="s3w__three">
            <dl className="s3w__defs">
              <dt className="mono">a = {a}</dt>
              <dd>← a number we choose, between 1 and N</dd>
            </dl>
            <p className="s3w__line">
              <span className="mono">{N} =</span> <Bricks n={N} /> <span className="mono">and {a} =</span> <Bricks n={a} />
            </p>
            {w.ok ? (
              <p className="s3w__line">
                <span className="safe-word">Nothing in common</span> ✓ so {a} can be used.
              </p>
            ) : (
              <p className="s3w__line risk-word">{a} shares a factor with {N}.</p>
            )}
            <p className="s3w__line s3w__bad">
              A bad pick: <span className="mono">{bad} =</span> <Bricks n={bad} shared={sharedBricks(bad, N)} />{" "}
              <span className="risk-word">shares {sharedBricks(bad, N).join(" × ")} with {N}</span>. That's luck, not the method: it needs no pattern at all.
            </p>
            {drive && (
              <div className="s3w__choose">
                <span className="secondary">Try another a:</span>
                {story.starts.all.map((s) => (
                  <Button quiet key={s} className="s3w__start mono" aria-pressed={a === s} onClick={() => storeStart(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            )}
          </div>
        );
      case "x":
        return (
          <div>
            <dl className="s3w__defs">
              <dt className="mono">x = 0, 1, 2, 3 …</dt>
              <dd>← the step counter: how many times we've multiplied by a. It is not a third chosen number.</dd>
            </dl>
            <p className="s3w__line secondary">x = 0: not multiplied yet. x = 1: multiplied once. x = 2: twice.</p>
          </div>
        );
      case "modTiny":
        return (
          <div>
            <p className="s3w__line">
              <span className="mono">{tiny.value}</span> blocks in crates of <span className="mono">{tiny.size}</span>:{" "}
              <span className="mono">{String(tinyC.crates)}</span> full crates, <strong className="mono">{String(tinyC.leftover)}</strong> left over.
            </p>
            <p className="s3w__line">
              So <span className="mono">{tiny.value} mod {tiny.size} = </span>
              <strong className="mono">{String(tinyC.leftover)}</strong>.
            </p>
            <p className="s3w__line secondary">The answer is the leftover, not the number of crates. And it isn't rounding.</p>
            {drive && (
              <div className="s3w__try">
                <span className="secondary">Try your own:</span>
                <Stepper label="Blocks" value={tiny.value} min={1} max={60} onChange={(v) => setTiny((t) => ({ ...t, value: v }))} />
                <Stepper label="Crate size" value={tiny.size} min={2} max={12} onChange={(v) => setTiny((t) => ({ ...t, size: v }))} />
              </div>
            )}
          </div>
        );
      case "modN": {
        const r2 = w.rows[2];
        return (
          <div>
            <p className="s3w__line">
              <span className="mono">mod {N}</span>: pack into crates of {N}, keep only the leftover. It is always between 0 and {N - 1}.
            </p>
            {r2 && (
              <p className="s3w__line">
                For example <span className="mono">{fmt(r2.shortcut!.product)}</span> blocks: <span className="mono">{r2.shortcut!.crates}</span> full crates of {N},{" "}
                <strong className="mono">{r2.leftover}</strong> left over.
              </p>
            )}
          </div>
        );
      }
      case "row0": case "row1": case "row2": case "row3": case "rows":
        return (
          <div>
            <ol className="s3w__rows" aria-label="Each step: x, the working, the crates and the leftover">
              <li className="s3w__row s3w__row--head" aria-hidden="true">
                <span>x</span>
                <span>working</span>
                <span>leftover</span>
              </li>
              {rowsShown.map((row, i) =>
                row === null ? (
                  <li key={"gap" + i} className="s3w__row s3w__row--gap mono" aria-label="more steps">
                    …
                  </li>
                ) : (
                  <li
                    key={row.x}
                    className={"s3w__row" + (row.x === activeX ? " s3w__row--on" : "")}
                    aria-label={`x = ${row.x}. ${row.shortcut ? `${row.shortcut.from} × ${a} = ${row.shortcut.product}` : "not multiplied yet"}. ${row.shortcut ? `${row.shortcut.crates} full crates of ${N}` : "no crates"}. Leftover ${row.leftover}.`}
                  >
                    <span className="mono">{row.x}</span>
                    <span className="s3w__work">
                      {row.shortcut ? (
                        <>
                          <span className="mono">
                            {row.shortcut.from} × {a} = {fmt(row.shortcut.product)} = {row.shortcut.crates} × {N} + {row.leftover}
                          </span>
                          {arith && row.x >= 2 && (
                            <span className="mono s3w__long">
                              the long way: {a}
                              {sup(row.x)} = {fmt(row.long.value)} = {fmt(row.long.crates)} × {N} + {String(row.long.leftover)}
                            </span>
                          )}
                        </>
                      ) : (
                        <span>not multiplied yet, so we start at 1 ({a}⁰ = 1)</span>
                      )}
                    </span>
                    <strong className="mono">{row.leftover}</strong>
                  </li>
                ),
              )}
            </ol>
            {activeX === 3 && (
              <p className="s3w__line s3w__note">
                Why the shortcut works: the full crates we dropped only ever add whole crates when multiplied by {a}, so they can't change the leftover.
              </p>
            )}
            {drive && (
              <Button quiet className="s3w__arith" aria-pressed={arith} onClick={() => setArith((v) => !v)}>
                {arith ? "Hide the long way" : "Show the long way"}
              </Button>
            )}
          </div>
        );
      case "repeat": case "period": case "halfway": case "primes": case "why": {
        const loopRow = w.stairs.slice(0, Math.min(w.stairs.length, 2 * Math.min(r, 6) + 1));
        return (
          <div>
            {r <= 12 && (
              <table className="s3w__line-up mono" aria-label={`Leftovers for x = 0 to ${loopRow.length - 1}`}>
                <tbody>
                  <tr>
                    <th scope="row">x</th>
                    {loopRow.map((_, x) => <td key={x}>{x}</td>)}
                  </tr>
                  <tr>
                    <th scope="row">left</th>
                    {loopRow.map((v, x) => (
                      <td key={x} className={(v === 1 ? "s3w__one" : "") + (stage !== "repeat" && w.halfway && x === w.halfway.x ? " s3w__half" : "")}>{v}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            )}
            {r > 12 && <p className="s3w__line mono">{w.stairs.slice(0, 6).join(", ")}, … back to 1 at x = {r}</p>}
            {past("period") && (
              <p className="s3w__line">
                The period: <strong className="mono">r = {r}</strong>
              </p>
            )}
            {past("halfway") && !w.halfway && <p className="s3w__line risk-word">r = {r} is odd: no halfway point. A dead end.</p>}
            {past("halfway") && w.halfway && (
              <p className={"s3w__line" + (w.halfway.isMinusOne ? " risk-word" : "")}>
                Halfway: x = {w.halfway.x}, leftover <span className="mono">{w.halfway.value}</span>
                {w.halfway.isMinusOne ? ` = ${N} − 1. A dead end.` : `. Neighbours ${w.halfway.neighbours[0]} and ${w.halfway.neighbours[1]}.`}
              </p>
            )}
            {past("primes") && w.halfway && !w.halfway.isMinusOne && (
              <div className="s3w__gcd">
                <p className="s3w__line secondary">Biggest shared factor, with bricks:</p>
                <p className="s3w__line">
                  <span className="mono">{w.halfway.left.n} =</span> <Bricks n={w.halfway.left.n} shared={w.halfway.left.shared} />
                  <span className="secondary"> and </span>
                  <span className="mono">{N} =</span> <Bricks n={N} shared={w.halfway.left.shared} /> → share <span className="mono">{w.halfway.left.gcd}</span>
                </p>
                <p className="s3w__line">
                  <span className="mono">{w.halfway.right.n} =</span> <Bricks n={w.halfway.right.n} shared={w.halfway.right.shared} />
                  <span className="secondary"> and </span>
                  <span className="mono">{N} =</span> <Bricks n={N} shared={w.halfway.right.shared} /> → share <span className="mono">{w.halfway.right.gcd}</span>
                </p>
                <p className="s3w__line s3w__found">
                  <span className="mono">{N} =</span> <span className="s3w__prime mono secret-word">{Math.min(w.halfway.left.gcd, w.halfway.right.gcd)}</span>
                  <span className="mono">×</span>
                  <span className="s3w__prime mono secret-word">{Math.max(w.halfway.left.gcd, w.halfway.right.gcd)}</span>
                </p>
              </div>
            )}
            {stage === "why" && <p className="s3w__line">For the real 617-digit number, the staircase is far too tall for anyone to climb step by step.</p>}
          </div>
        );
      }
      case "circuit":
        return (
          <ol className="s3w__parts">
            <li>
              A row of qubits that can hold many step counts x at once: <strong>the counting register</strong>.
            </li>
            <li>
              Multiply by {a} once for every step counted, but only where a counting qubit says so: <strong>controlled multiplications</strong>.
            </li>
            <li>
              Waves from wrong answers cancel and the repeating ones reinforce: <strong>the inverse QFT</strong> (the ripple tank).
            </li>
            <li>
              Reading the counting qubits gives one number per run: <strong>measurement</strong>.
            </li>
            <li>
              Fractions, a check and the biggest shared factor on an ordinary computer: <strong>classical post-processing</strong>.
            </li>
          </ol>
        );
      case "measured": case "takeaway": {
        const m = attack?.measurement;
        if (!m) return <p className="s3w__line risk-word">Simulation not available for this starting number.</p>;
        const step = attack!.trace.find((t) => t.candidate !== null);
        return (
          <div>
            <p className="s3w__line">
              Qiskit Aer · simulation · {fmt(m.shots)} shots · {m.m} counting qubits
            </p>
            <p className="s3w__line secondary">A classical computer simulating a small educational circuit. Not a run on quantum hardware.</p>
            {stage === "measured" && (
              <p className="s3w__line secondary">
                What did the circuit actually measure? Each bar is how often that number was measured. The spikes sit at multiples of {fmt(m.Q)} ÷ r. One run can miss.
              </p>
            )}
            {step && (
              <div className="s3w__line">
                <p className="secondary s3w__tight">Classical part, on an ordinary computer:</p>
                <p className="mono s3w__tight">
                  {fmt(step.y)}/{fmt(m.Q)} → {step.convergents.at(-1)} → {step.check} → <strong>r = {attack!.period}</strong>
                </p>
              </div>
            )}
            {stage === "takeaway" && (
              <div className="s3w__formula" aria-label={`The formula: ${a} to the power x, mod ${N}. ${a} is a, the number we chose. x is the step. ${N} is N. mod means keep the leftover.`}>
                <p className="mono s3w__formula-main">
                  <span>{a}</span>
                  <sup>x</sup> <span>mod</span> <span>{N}</span>
                </p>
                <ul className="s3w__arrows">
                  <li>
                    <span className="mono">{a}</span> ← a, the number we chose
                  </li>
                  <li>
                    <span className="mono">x</span> ← the step
                  </li>
                  <li>
                    <span className="mono">mod</span> ← keep the leftover
                  </li>
                  <li>
                    <span className="mono">{N}</span> ← N, the bank's public number
                  </li>
                </ul>
              </div>
            )}
            {drive && stage === "measured" && (
              <Button quiet className="s3w__arith" aria-pressed={showIdeal} onClick={() => setShowIdeal((v) => !v)}>
                {showIdeal ? "Hide the ideal theory" : "Show the ideal theory"}
              </Button>
            )}
          </div>
        );
      }
    }
  })();

  const n = at + 1;
  return (
    <div className={"s3w" + (instantFrame ? " s3w--instant" : "")}>
      {stage && (
        <p className="s3w__progress secondary" aria-label={`Part ${n} of ${STAGES.length}`}>
          <span className="s3w__dots" aria-hidden="true">
            {STAGES.map((s, i) => (
              <span key={s} className={"s3w__dot" + (i < n ? " s3w__dot--on" : "")} />
            ))}
          </span>
          {n} of {STAGES.length}
        </p>
      )}
      <div className="s3w__panel" key={stage ?? "none"}>
        <div className="s3w__card" aria-live="polite">
          {card}
        </div>
        {visual && (
          <figure className="s3w__visual">
            {flat ? (
              <Walk2D {...visual} />
            ) : (
              <Suspense fallback={<Walk2D {...visual} />}>
                <Walk3D {...visual} onFail={() => setFlat(true)} />
              </Suspense>
            )}
            <figcaption className="secondary">
              {visualLabel}
              {!flat && " · drag to turn"}
            </figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <span className="s3w__stepper">
      <span className="secondary">{label}</span>
      <Button quiet aria-label={`${label}: fewer`} onClick={() => onChange(Math.max(min, value - 1))}>
        −
      </Button>
      <span className="mono" aria-live="polite">
        {value}
      </span>
      <Button quiet aria-label={`${label}: more`} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </Button>
    </span>
  );
}
