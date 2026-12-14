import { describe, expect, it } from "vitest";
import { BAD_2D, BAD_3D, combine, length, shortestHop } from "../../core/lattice.mjs";
import { answerSteps, answerVector, hintsFor, hintsShown, isWin, winLine, winWords } from "./hints";

describe("Scene 4: the win and the hints, from shortestHop()", () => {
  it("any landing as short as shortestHop() wins, either sign", () => {
    expect(isWin(2, [5, -3])).toBe(true);
    expect(isWin(2, [-5, 3])).toBe(true);
    expect(isWin(2, [3, -2])).toBe(false);
    expect(isWin(2, [0, 0])).toBe(false);
    expect(isWin(3, [1, 3, -2])).toBe(true);
    expect(isWin(3, [-1, -3, 2])).toBe(true);
    expect(isWin(3, [1, 3, -1])).toBe(false);
    // the check is shortestHop()'s length, not a stored answer
    expect(length(combine(BAD_2D as number[][], [5, -3]))).toBeCloseTo(shortestHop(BAD_2D)!.length, 12);
  });

  it("the 2D hints: the team's words, and their numbers land on the shortest hop", () => {
    expect(hintsFor(2).map((h) => h.text)).toEqual([
      "Try going forward on one arrow and backward on the other.",
      "This is the hop you're looking for.",
      "Try 5 along arrow 1.",
    ]);
    expect(answerSteps(2)).toEqual([5, -3]);
    expect(answerVector(2)).toEqual([2, 1]);
    expect(isWin(2, answerSteps(2))).toBe(true);
  });

  it("the 3D hints: the team's words, and their numbers land on the shortest hop", () => {
    expect(hintsFor(3).map((h) => h.text)).toEqual([
      "Mix forwards and backwards across the three arrows.",
      "This is the hop you're looking for.",
      "Arrow 1: 1 step.",
      "Arrow 2: 3 steps.",
      "Arrow 3: −2 steps.",
    ]);
    expect(answerVector(3)).toEqual([2, 1, 0]);
    expect(length(combine(BAD_3D as number[][], answerSteps(3)))).toBeCloseTo(Math.sqrt(5), 12);
  });

  it("hints come in stages: every 3 moves without improving in 2D, every 2 in 3D", () => {
    expect([0, 2, 3, 5, 6, 9, 30].map((n) => hintsShown(2, n))).toEqual([0, 0, 1, 1, 2, 3, 3]);
    expect([0, 1, 2, 4, 6, 8, 10, 40].map((n) => hintsShown(3, n))).toEqual([0, 0, 1, 2, 3, 4, 5, 5]);
  });

  it("the win's words", () => {
    expect(winWords(2)).toBe("You found it! The shortest hop is √5 ≈ 2.2.");
    expect(winLine(3)).toBe("3 arrows: 4,913 guesses. Real locks have 768 directions.");
  });
});
