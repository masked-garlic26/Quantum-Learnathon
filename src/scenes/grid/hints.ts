// Scene 4's game rules: the win check and the staged hints, from shortestHop()
// only. No answer is typed in: the hints read the steps off the search.

import { BAD_2D, BAD_3D, combine, guessesToTry, provenShortest, shortestHop, sqLength } from "../../core/lattice.mjs";

export type Dims = 2 | 3;
export const basisFor = (d: Dims) => (d === 2 ? BAD_2D : BAD_3D) as number[][];

const SHORTEST = { 2: shortestHop(BAD_2D)!, 3: shortestHop(BAD_3D)! };

/**
 * V9 2.3: the shortest hop in the whole grid, proven by exact enumeration
 * within Cauchy–Schwarz bounds (lattice.mjs). The steppers' answer is the
 * search within their range; a test checks the two have the same length.
 */
export const PROOF = { 2: provenShortest(BAD_2D), 3: provenShortest(BAD_3D) };

/** The shortest hop's length (√5 for both grids here), from the proof. */
export const shortestLength = (d: Dims) => PROOF[d].length;

/** The answer, signed so its first step is forwards: 5 and −3 in 2D, 1, 3 and −2 in 3D. */
export function answerSteps(d: Dims): number[] {
  const s = SHORTEST[d].steps;
  const first = s.find((x: number) => x !== 0)!;
  return first < 0 ? s.map((x: number) => -x) : [...s];
}

/** Where the answer lands: (2, 1) in 2D, (2, 1, 0) in 3D. */
export const answerVector = (d: Dims) => combine(basisFor(d), answerSteps(d));

/** A win is any landing as short as shortestHop() finds, either sign. */
export function isWin(d: Dims, steps: number[]): boolean {
  if (!steps.some((x) => x !== 0)) return false;
  return sqLength(combine(basisFor(d), steps)) === PROOF[d].sqLength; // exact whole numbers
}

/** "√5": the length as a square root of a whole number. */
export function rootText(d: Dims): string {
  const sq = PROOF[d].sqLength;
  return Number.isInteger(Math.sqrt(sq)) ? String(Math.sqrt(sq)) : `√${sq}`;
}

const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));
const stepsWord = (n: number) => (Math.abs(n) === 1 ? "step" : "steps");

/** A hint: words, or the dotted arrow to the shortest hop. */
export type Hint = { kind: "text"; text: string } | { kind: "arrow"; text: string };

export const ARROW_LABEL = "This is the hop you're looking for.";

/** The hints, in order. 2D: three; 3D: five. */
export function hintsFor(d: Dims): Hint[] {
  const a = answerSteps(d);
  if (d === 2) {
    return [
      { kind: "text", text: "Try going forward on one arrow and backward on the other." },
      { kind: "arrow", text: ARROW_LABEL },
      { kind: "text", text: `Try ${signed(a[0])} along arrow 1.` },
    ];
  }
  return [
    { kind: "text", text: "Mix forwards and backwards across the three arrows." },
    { kind: "arrow", text: ARROW_LABEL },
    ...a.map((n, i): Hint => ({ kind: "text", text: `Arrow ${i + 1}: ${signed(n)} ${stepsWord(n)}.` })),
  ];
}

/**
 * How many hints to show after this many moves without your best distance
 * improving. 2D: one every 3 moves. 3D: from 2 moves, one every 2.
 */
export function hintsShown(d: Dims, movesSinceBest: number): number {
  const every = d === 2 ? 3 : 2;
  return Math.min(hintsFor(d).length, Math.floor(movesSinceBest / every));
}

/** The win's follow-up line. */
export function winLine(d: Dims): string {
  if (d === 2) return "With the short arrows this is easy. The bank keeps them secret. Everyone else gets the long ones.";
  return `3 arrows: ${guessesToTry(3).toLocaleString("en-US")} guesses. Real locks have 768 directions.`;
}

export const winWords = (d: Dims) => `You found it! The shortest hop is ${rootText(d)} ≈ ${shortestLength(d).toFixed(1)}.`;
