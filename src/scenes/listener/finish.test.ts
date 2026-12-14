import { describe, expect, it } from "vitest";
import { PAIRS, pairFacts } from "../../core/pairs.mjs";
import { climbAttack, shorAttack } from "../../core/shor.mjs";
import { DEFAULT_STORY } from "../../film/story";
import { finishSteps, rowFor, usedStart, workedLine } from "./finish";

describe("Scene 3's finish, from shorAttack() only", () => {
  it("12 with 55: the three steps, exactly as the team wrote them", () => {
    expect(finishSteps(shorAttack(12, 55)).map((s) => [s.text, s.state])).toEqual([
      ["The beat: 4", "pass"],
      ["Halfway: 12² leaves 34 after dividing by 55.", "pass"],
      ["Neighbours: 33 and 35 → 33 shares 11 with 55, and 35 shares 5 with 55 → the primes.", "pass"],
    ]);
    expect(workedLine(12, 55)).toBe("12 × 12 = 144. 144 − 2 × 55 = 34.");
    expect(rowFor(12, 55).loops).toEqual([
      [12, 34, 23, 1],
      [12, 34, 23, 1],
    ]);
  });

  it("19 with 55 stops at halfway, in rust, with the attack's reason", () => {
    const r = shorAttack(19, 55);
    const steps = finishSteps(r);
    expect(steps.map((s) => s.state)).toEqual(["pass", "fail"]);
    expect(steps[1].text).toBe("Halfway: 19⁵ leaves 54 after dividing by 55.");
    expect(r.reason).toContain("Halfway is 54, which is 55 − 1.");
  });

  it("an odd beat stops at the beat; a lucky guess has no steps", () => {
    expect(finishSteps(climbAttack(16, 55)).map((s) => [s.key, s.state])).toEqual([["beat", "fail"]]);
    expect(finishSteps(shorAttack(10, 55))).toEqual([]);
  });

  it("long beats show the start of the loop, then … and the closing 1; the bracket keeps the true length", () => {
    const row = rowFor(2, 55);
    expect(row.beat).toBe(20);
    expect(row.loops).toEqual([[2, 4, 8, 16, 32, "…", 1]]);
  });

  for (const [p, q] of PAIRS) {
    it(`${p} × ${q}: works and longer light all three steps; the dead end stops in rust`, () => {
      const f = pairFacts(p, q);
      for (const a of [f.starts.works, f.starts.longer]) {
        const steps = finishSteps(shorAttack(a, f.N));
        expect(steps.map((s) => s.state)).toEqual(["pass", "pass", "pass"]);
        expect(steps[2].text).toContain(`→ the primes.`);
      }
      const dead = finishSteps(shorAttack(f.starts.deadEnd, f.N));
      expect(dead.at(-1)!.state).toBe("fail");
    });
  }

  it("Film's later steps carry on with a starting number that works", () => {
    expect(usedStart({ ...DEFAULT_STORY, start: 19 })).toBe(12);
    expect(usedStart({ ...DEFAULT_STORY, start: 2 })).toBe(2);
  });
});
