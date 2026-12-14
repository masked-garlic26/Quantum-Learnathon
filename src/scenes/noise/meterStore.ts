import { sliderToSigma, wilson } from "../../core/lwe.mjs";

// Scene 5's meter readings: real trials, run in a worker in rounds (V9 2.2).
// The bars blend between the two nearest slider positions; the counts shown
// are the nearest position's own, never blended.

export type Count = { x: number; sigma: number; trials: number; hackerWins: number; keeperWins: number; stuck: number };
export type Reading = {
  hacker: number;
  keeper: number;
  /** The nearest measured position: its real counts. */
  at: Count;
  hackerCI: [number, number];
  keeperCI: [number, number];
};

let results: Count[] | null = null;
let seed: number | null = null;
let done = false;
let stopped = false;
let worker: Worker | null = null;
const listeners = new Set<() => void>();
let started = false;

/**
 * Starts the worker (once). Safe to call from anywhere. Interactive seed
 * policy: a fresh random seed per visit, unless the page address has
 * ?seed=N (for a repeatable run); the seed is shown in Go deeper.
 */
export function startMeters(): void {
  if (started || typeof Worker === "undefined") return;
  started = true;
  const fromUrl = Number(new URLSearchParams(globalThis.location?.search ?? "").get("seed"));
  const s = Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : (Math.random() * 2 ** 31) >>> 0;
  worker = new Worker(new URL("./meters.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<{ seed: number; results: Count[]; done: boolean; stopped: boolean }>) => {
    results = e.data.results.map((c) => ({ ...c }));
    seed = e.data.seed;
    done = e.data.done;
    stopped = e.data.stopped;
    if (done) {
      worker?.terminate();
      worker = null;
    }
    listeners.forEach((l) => l());
  };
  worker.postMessage({ seed: s });
}

/** Stops the trials where they are; the counts so far stay. */
export function stopMeters(): void {
  worker?.postMessage({ stop: true });
}

export const metersReady = () => results !== null;
export const metersSeed = () => seed;
export const metersState = () => ({ seed, done, stopped, trials: results?.[0].trials ?? 0 });

export function onMetersReady(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The meters at slider position x (0 to 1). Null until the first round is in. */
export function readingAt(x: number): Reading | null {
  if (!results) return null;
  const f = Math.max(0, Math.min(1, x)) * (results.length - 1);
  const i = Math.floor(f);
  const j = Math.min(results.length - 1, i + 1);
  const k = f - i;
  const rate = (c: Count) => ({ hacker: c.hackerWins / c.trials, keeper: c.keeperWins / c.trials });
  const a = results[i], b = results[j];
  // No blending across the jump at "no noise" → "just right": the solver's
  // result there is a cliff, not a slope.
  let at: Count;
  let bar: { hacker: number; keeper: number };
  if (a.sigma === 0 && b.sigma > 0) {
    at = sliderToSigma(x) === 0 ? a : b;
    bar = rate(at);
  } else {
    at = k < 0.5 ? a : b;
    const ra = rate(a), rb = rate(b);
    bar = { hacker: ra.hacker + (rb.hacker - ra.hacker) * k, keeper: ra.keeper + (rb.keeper - ra.keeper) * k };
  }
  return { ...bar, at, hackerCI: wilson(at.hackerWins, at.trials), keeperCI: wilson(at.keeperWins, at.trials) };
}
