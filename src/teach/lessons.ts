// V9 1.6: the teaching rule, applied to the formulas on the main screens.
// Each lesson follows the same five parts: the question, a picture, a tiny
// example, our real numbers, and only then the formula, with each symbol
// pointed at its meaning. Every number is computed here from the core code.

import { length, combine, BAD_2D, FILM_MOVES_2D } from "../core/lattice.mjs";
import { Q_MOD, SECRET_SIZE, makeLock, rng } from "../core/lwe.mjs";
import { gcd, modInverse, modPow } from "../core/rsa.mjs";
import { crates, fmt, primeFactors } from "../core/walkthrough.mjs";
import type { Story } from "../film/story";

export type Picture =
  | { kind: "bricks"; numbers: { n: number; secret?: boolean }[] }
  | { kind: "crates"; value: number; size: number }
  | { kind: "ruler"; x: number; y: number }
  | { kind: "clue"; A: number[]; s: number[]; e: number; q: number }
  | { kind: "three-jobs" };

export type Lesson = {
  /** The question, in plain words. Also the step's caption. */
  question: string;
  picture: Picture;
  /** What the picture shows, in words (also its accessible name). */
  pictureWords: string;
  /** A tiny example: small numbers, every step shown. */
  example: string[];
  /** Our numbers: the project's actual values, every step computed. */
  real: string[];
  /** The formula, last. Each symbol with an arrow to what it means. Secret symbols are marked. */
  formula: { expr: string; parts: { sym: string; means: string; secret?: boolean }[] } | null;
  /** Three-way distinctions and other plain lines that close the lesson. */
  after?: string[];
};

const big = (n: bigint) => fmt(n);
const SUB = "₀₁₂₃₄₅₆₇₈₉";
/** The seed Scene 5 makes its lock with, so the lesson shows the scene's own clue. */
export const NOISE_LOCK_SEED = 41;

// ---------------------------------------------------------------- Scene 1

/** Primes, then N = p × q, with bricks. */
export function lessonPrimes(s: Story): Lesson {
  return {
    question: "What is a prime, and why multiply two of them?",
    picture: { kind: "bricks", numbers: [{ n: 12 }, { n: s.p, secret: true }, { n: s.q, secret: true }, { n: s.N }] },
    pictureWords: `Numbers as bricks. 12 breaks into ${primeFactors(12).join(", ")}. A prime is one brick that can't be split. ${s.N} is built from the two bricks ${s.p} and ${s.q}.`,
    example: [
      "A prime has no whole-number factors except 1 and itself: 2, 3, 5, 7, 11, 13 …",
      `12 is not prime: 12 = ${primeFactors(12).join(" × ")}.`,
      "Two small primes: 3 × 5 = 15. Anyone can multiply them. Going back from 15 to 3 and 5 means searching.",
    ],
    real: [
      `The bank picked ${s.p} and ${s.q}. Both are prime.`,
      `${s.p} × ${s.q} = ${s.N}. Everyone sees ${s.N}; the bricks ${s.p} and ${s.q} stay secret.`,
      "Burgundy marks a secret, here and in every scene.",
    ],
    formula: {
      expr: "N = p × q",
      parts: [
        { sym: "N", means: `the public number (${s.N})` },
        { sym: "p", means: `the first secret prime (${s.p})`, secret: true },
        { sym: "q", means: `the second secret prime (${s.q})`, secret: true },
      ],
    },
  };
}

/**
 * Locking and unlocking as "multiply by itself e times, keep the leftover".
 * The tiny example uses N = 15; ours uses the story's keys.
 */
export function lessonLocking(s: Story): Lesson {
  const tinyN = 15n;
  const tinyE = 3n;
  const tinyPhi = 8n; // (3 − 1)(5 − 1)
  const tinyD = modInverse(tinyE, tinyPhi);
  const tinyC = modPow(2n, tinyE, tinyN);
  const tinyBack = modPow(tinyC, tinyD, tinyN);
  const m = BigInt(s.message);
  const N = BigInt(s.N);
  const e = BigInt(s.e);
  const d = BigInt(s.d);
  const cube = m ** e;
  const c = crates(cube, N);
  const back = modPow(c.leftover, d, N);
  if (Number(c.leftover) !== s.locked || back !== m) throw new Error("lessonLocking: the keys don't round-trip");
  if (gcd(e, BigInt(s.phi)) !== 1n) throw new Error("lessonLocking: e shares a factor with phi");
  return {
    question: "How does a number lock a message, and how does the bank open it?",
    picture: { kind: "crates", value: Number(cube), size: s.N },
    pictureWords: `${big(cube)} blocks packed into crates of ${s.N}: ${big(c.crates)} full crates, ${big(c.leftover)} left over. The leftover is the locked message.`,
    example: [
      `Public number 15, lock number 3. Message 2.`,
      `Lock: multiply 2 by itself 3 times: 2 × 2 × 2 = 8. Keep the leftover after crates of 15: ${tinyC}.`,
      `Unlock with the private number ${tinyD}: ${tinyC} × ${tinyC} × ${tinyC} = ${tinyC ** 3n} = ${(tinyC ** 3n) / tinyN} × 15 + ${tinyBack}. The message ${tinyBack} is back.`,
    ],
    real: [
      `Message ${s.message}. Lock number e = ${s.e}, public number N = ${s.N}.`,
      `${Array(Number(e)).fill(String(m)).join(" × ")} = ${big(cube)} = ${big(c.crates)} × ${s.N} + ${big(c.leftover)}. Locked: ${big(c.leftover)}.`,
      `To open it the bank multiplies ${big(c.leftover)} by itself d = ${s.d} times, keeping the leftover each time: back to ${back}.`,
      `Public: N = ${s.N} and e = ${s.e}. Private: d = ${s.d}, which needs the secret primes to work out.`,
    ],
    formula: {
      expr: "locked = message^e mod N;  message = locked^d mod N",
      parts: [
        { sym: "e", means: `the public lock number (${s.e})` },
        { sym: "d", means: `the private unlock number (${s.d})`, secret: true },
        { sym: "N", means: `the public number (${s.N})` },
        { sym: "mod", means: "keep the leftover after packing into crates of N" },
      ],
    },
  };
}

// ---------------------------------------------------------------- Scene 4

/** Arrows, whole-number steps along them, and length with a ruler. */
export function lessonArrows(): Lesson {
  const [u, v] = BAD_2D as number[][];
  const moves = FILM_MOVES_2D as number[][];
  const last = moves[moves.length - 1];
  const land = combine(BAD_2D, last) as number[];
  const len = length(land);
  const tiny = combine([[2, 1], [-1, 3]], [1, 1]) as number[];
  const tinyLen = length(tiny);
  const sq = (x: number) => (x < 0 ? `(−${-x})²` : `${x}²`);
  const neg = (x: number) => (x < 0 ? `−${-x}` : String(x));
  return {
    question: "What is an arrow here, and how far away is a dot?",
    picture: { kind: "ruler", x: land[0], y: land[1] },
    pictureWords: `A ruler laid from the start dot to the dot at (${land[0]}, ${land[1]}): ${land[0]} across, ${land[1]} up, ${len.toFixed(2)} long.`,
    example: [
      "An arrow is a fixed move: (2, 1) means 2 across and 1 up.",
      "You may take whole steps along each arrow, forwards or backwards: 1, 2, −1 … never half a step.",
      `1 step along (2, 1) and 1 step along (−1, 3): (2 − 1, 1 + 3) = (${tiny[0]}, ${tiny[1]}).`,
      `How far is (${tiny[0]}, ${tiny[1]})? Across and up make a right angle, so the ruler reads √(${sq(tiny[0])} + ${sq(tiny[1])}) = √${tiny[0] ** 2 + tiny[1] ** 2} ≈ ${tinyLen.toFixed(1)}.`,
    ],
    real: [
      `The long arrows: (${u.join(", ")}) and (${v.join(", ")}).`,
      `${neg(last[0])} steps along the first and ${neg(last[1])} along the second land on (${land[0]}, ${land[1]}).`,
      `Its length: √(${sq(land[0])} + ${sq(land[1])}) = √${land[0] ** 2 + land[1] ** 2} ≈ ${len.toFixed(1)}. The shortest hop.`,
    ],
    formula: {
      expr: "dot = a × arrow₁ + b × arrow₂;  length = √(x² + y²)",
      parts: [
        { sym: "a, b", means: "whole numbers of steps along each arrow" },
        { sym: "arrow₁, arrow₂", means: "the two public arrows" },
        { sym: "x, y", means: "how far across and how far up the dot is" },
        { sym: "√", means: "square root: the ruler's reading" },
      ],
    },
  };
}

// ---------------------------------------------------------------- Scene 5

/** The roles of s, A, b, e and q, with one worked clue, before b = A·s + e (mod q). */
export function lessonClues(): Lesson {
  // the tiny example: two secret numbers, one clue, small noise, and one wrap-around
  const s = [3, 5];
  const A = [2, 4];
  const As = A[0] * s[0] + A[1] * s[1];
  const e = 1;
  const wrapQ = 17;
  // our numbers: the scene's own lock (same seed, so the same public numbers), before any noise
  const lock = makeLock(0, rng(NOISE_LOCK_SEED));
  const row = lock.A[0];
  return {
    question: "What is a clue, and what does each letter in it mean?",
    picture: { kind: "clue", A, s, e, q: wrapQ },
    pictureWords: `One clue: public numbers ${A.join(" and ")} times secret numbers ${s.join(" and ")}, plus a small error ${e}.`,
    example: [
      `Secret s = (${s.join(", ")}). Public numbers A = (${A.join(", ")}).`,
      `Multiply and add: ${A[0]} × ${s[0]} + ${A[1]} × ${s[1]} = ${As}.`,
      `Add a small error e = ${e}: the clue b = ${As + e}. Without the error, two clues would solve it with school algebra.`,
      `Wrap-around q: count like a clock with ${wrapQ} marks. ${As + e} on that clock reads ${(As + e) % wrapQ}.`,
    ],
    real: [
      `The scene's secret has ${SECRET_SIZE} numbers, and every clue wraps around at q = ${Q_MOD}.`,
      `Its first clue: ${row.slice(0, 3).map((a, j) => `${a}·s${SUB[j + 1]}`).join(" + ")} + … = ${lock.b[0]} before any noise.`,
      "Everyone sees A and b. Only the Keeper knows s.",
    ],
    formula: {
      expr: "b = A·s + e  (mod q)",
      parts: [
        { sym: "s", means: "the secret numbers", secret: true },
        { sym: "A", means: "the public numbers in each clue" },
        { sym: "e", means: "a small error added to each clue" },
        { sym: "b", means: "the clue's answer, public" },
        { sym: "mod q", means: `wrap around at q = ${Q_MOD}, like a clock` },
      ],
    },
    after: ["Letters reused: in Scene 3, a was the starting number. Here A is a different thing: the clues' public numbers."],
  };
}

// ---------------------------------------------------------------- Scenes 7 and 8

/** Key sharing, the seal (tag) and the stamp (signature), before any bytes or hex. */
export function lessonThreeJobs(): Lesson {
  return {
    question: "What does each part of a locked file do?",
    picture: { kind: "three-jobs" },
    pictureWords: "Three jobs: a key-sharing step, a seal, and a stamp.",
    example: [
      "Key sharing: the data is locked with one AES key. That key is itself locked so only the bank can recover it. Today RSA does this; after relocking, X-Wing does.",
      "The seal (the AES-GCM tag): 16 bytes that change completely if any bit of the locked data changes. It shows nothing was altered.",
      "The stamp (a signature): made with the bank's private key, checked with its public key. It shows who made the file.",
    ],
    real: [
      "Integrity: nothing changed (the seal checks out).",
      "Authenticity: the bank made it (the stamp checks out).",
      "Decryption: the statement opens (the key sharing gives the AES key back).",
      "Three different questions. A file can pass one and fail another. Signatures are checked, not decrypted.",
    ],
    formula: null,
  };
}

/** One-line reminders when a formula comes back later. */
export const REMINDERS = {
  mod: "Reminder: mod N means keep the leftover after packing into crates of N.",
  threeJobs: "Reminder: the seal checks integrity, the stamp checks who made it, the key opens it.",
} as const;
