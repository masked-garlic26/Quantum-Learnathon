// Scene 3's words, built only from shorAttack() and remainders(): the row of
// remainders, the worked line, and the three steps that light up at the end.
// Nothing here is typed in per number.

import { remainders, shorAttack } from "../../core/shor.mjs";
import type { Story } from "../../film/story";

export type Attack = ReturnType<typeof shorAttack>;
export type StepState = "pass" | "fail";
export type FinishStep = { key: "beat" | "halfway" | "neighbours"; text: string; state: StepState };

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 12 and 2 → "12²". */
export const power = (a: number, k: number) => `${a}${String(k).replace(/\d/g, (d) => SUP[+d])}`;

/** "12 × 12 = 144. 144 − 2 × 55 = 34.": keeping what's left, once, as a worked line. */
export function workedLine(a: number, N: number): string {
  const sq = a * a;
  const k = Math.floor(sq / N);
  const left = sq - k * N;
  if (k === 0) return `${a} × ${a} = ${sq}, already less than ${N}, so keep ${sq}.`;
  return `${a} × ${a} = ${sq}. ${sq} − ${k === 1 ? "" : `${k} × `}${N} = ${left}.`;
}

/** Longest loop written out in full; longer ones show their start, "…", and the 1 that closes them. */
export const ROW_MAX = 6;

/**
 * The row under the dial. Short beats: two whole loops, then "…".
 * Long beats: the first loop, shortened to its first few values, "…" and its closing 1.
 */
export function rowFor(a: number, N: number): { loop: number[]; loops: (number | "…")[][]; beat: number } {
  const loop = remainders(a, N);
  if (loop.length <= ROW_MAX) return { loop, loops: [loop, loop], beat: loop.length };
  return { loop, loops: [[...loop.slice(0, ROW_MAX - 1), "…", loop[loop.length - 1]]], beat: loop.length };
}

/**
 * The three steps, as far as this starting number gets. A step that fails is
 * the last one shown; its reason is the attack's own.
 */
export function finishSteps(r: Attack): FinishStep[] {
  if (r.failsAt === "start") return [];
  const steps: FinishStep[] = [];
  steps.push({
    key: "beat",
    text: r.period === null ? "The beat: none clear" : `The beat: ${r.period}`,
    state: r.failsAt === "beat" ? "fail" : "pass",
  });
  if (r.failsAt === "beat" || r.period === null || r.halfway === null) return steps;
  steps.push({
    key: "halfway",
    text: `Halfway: ${power(r.a, r.period / 2)} leaves ${r.halfway} after dividing by ${r.N}.`,
    state: r.failsAt === "halfway" ? "fail" : "pass",
  });
  if (r.failsAt === "halfway" || !r.neighbours || !r.factors) return steps;
  const [lo, hi] = r.neighbours;
  const [f1, f2] = shares(lo, hi, r.N);
  steps.push({
    key: "neighbours",
    text: `Neighbours: ${lo} and ${hi} → ${lo} shares ${f1} with ${r.N}, and ${hi} shares ${f2} with ${r.N} → the primes.`,
    state: "pass",
  });
  return steps;
}

const gcdN = (x: number, y: number): number => (y === 0 ? x : gcdN(y, x % y));
const shares = (lo: number, hi: number, N: number) => [gcdN(lo, N), gcdN(hi, N)] as const;

/** The starting number the film's later steps use: the one tried, if it worked; otherwise the pair's working one. */
export function usedStart(s: Story): number {
  return shorAttack(s.start, s.N).outcome === "broken" ? s.start : s.starts.works;
}

/** The Listener's three lines, shown one at a time. */
export const LISTENER_LINES = [
  "A normal computer walks this row one step at a time until it repeats. For the real 617-digit number, the row is far too long to walk.",
  "The Listener sets up the steps so that wrong answers cancel and the repeat stands out.",
  "Measuring gives numbers near the spikes. Ordinary arithmetic then turns them into the beat.",
] as const;
