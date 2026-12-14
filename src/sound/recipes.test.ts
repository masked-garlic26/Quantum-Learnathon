import { describe, expect, it } from "vitest";
import { noteFor } from "./recipes";

describe("notes from the real remainders", () => {
  it("12, 34, 23 and 1 give four clearly different notes", () => {
    const hz = [12, 34, 23, 1].map((v) => noteFor(v));
    expect(new Set(hz.map((h) => h.toFixed(1))).size).toBe(4);
    // at least a semitone apart from each other
    for (let i = 0; i < hz.length; i++)
      for (let j = i + 1; j < hz.length; j++) expect(Math.abs(Math.log2(hz[i] / hz[j]) * 12)).toBeGreaterThanOrEqual(1);
  });

  it("maps round(value / 55 × 14) onto a minor pentatonic scale from 196Hz", () => {
    expect(noteFor(0)).toBeCloseTo(196);
    // 12 → round(3.05) = 3 → 7 semitones
    expect(noteFor(12)).toBeCloseTo(196 * 2 ** (7 / 12));
    // 34 → round(8.65) = 9 → octave + 10 semitones
    expect(noteFor(34)).toBeCloseTo(196 * 2 ** (22 / 12));
  });
});
