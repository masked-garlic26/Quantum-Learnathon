// V9 1.6: every lesson follows the teaching rule, with computed numbers,
// and comes before the formula it teaches.
import { describe, expect, it } from "vitest";
import { SCENES } from "../scenes";
import { DEFAULT_STORY, getStory } from "../film/story";
import { pairFacts, PAIRS } from "../core/pairs.mjs";
import { words } from "../film/types";
import { lessonArrows, lessonClues, lessonLocking, lessonPrimes, lessonThreeJobs } from "./lessons";

const scene = (id: string) => SCENES.find((s) => s.id === id)!;
const at = (id: string, text: string) => scene(id).steps.findIndex((st) => (words(st.caption, DEFAULT_STORY) ?? "").includes(text));
const lessonAt = (id: string) => scene(id).steps.findIndex((st) => !!st.teach);

describe("lessons follow the teaching rule", () => {
  const all = [lessonPrimes(DEFAULT_STORY), lessonLocking(DEFAULT_STORY), lessonArrows(), lessonClues(), lessonThreeJobs()];
  it("each has a question, a picture, a tiny example and our numbers; formulas come last with every symbol explained", () => {
    for (const l of all) {
      expect(l.question.endsWith("?")).toBe(true);
      expect(l.pictureWords.length).toBeGreaterThan(10);
      expect(l.example.length).toBeGreaterThanOrEqual(2);
      expect(l.real.length).toBeGreaterThanOrEqual(2);
      if (l.formula) for (const p of l.formula.parts) expect(l.formula.expr).toContain(p.sym.split(/[ ,]/)[0]);
    }
  });
  it("Scene 1: 5 × 11 = 55, lock 9 → 14 with e = 3, unlock with d = 27", () => {
    const p = lessonPrimes(DEFAULT_STORY);
    expect(p.real.join(" ")).toContain("5 × 11 = 55");
    const l = lessonLocking(DEFAULT_STORY);
    expect(l.real.join(" ")).toContain("9 × 9 × 9 = 729 = 13 × 55 + 14");
    expect(l.real.join(" ")).toContain("d = 27");
    expect(l.example.join(" ")).toContain("2 × 2 × 2 = 8");
    expect(l.formula!.parts.find((x) => x.sym === "d")!.secret).toBe(true);
  });
  it("Scene 1's locking lesson works for every pair the viewer can pick", () => {
    for (const [p, q] of PAIRS) expect(() => lessonLocking({ ...pairFacts(p, q), start: 0 })).not.toThrow();
  });
  it("Scene 4: the long arrows land on (2, 1), √5 ≈ 2.2", () => {
    const l = lessonArrows();
    expect(l.real.join(" ")).toContain("(2, 1)");
    expect(l.real.join(" ")).toContain("√5 ≈ 2.2");
  });
  it("Scene 5: the worked clue 2 × 3 + 4 × 5 = 26, + 1 = 27; the scene's own first clue", () => {
    const l = lessonClues();
    expect(l.example.join(" ")).toContain("2 × 3 + 4 × 5 = 26");
    expect(l.example.join(" ")).toContain("b = 27");
    expect(l.real.join(" ")).toMatch(/\d+·s₁ \+ \d+·s₂ \+ \d+·s₃ \+ … = \d+/);
  });
  it("Scenes 7 and 8: integrity, authenticity and decryption are three things; signatures are not decrypted", () => {
    const t = lessonThreeJobs().real.join(" ");
    for (const w of ["Integrity", "Authenticity", "Decryption"]) expect(t).toContain(w);
    expect(t).toContain("not decrypted");
  });
});

describe("each lesson comes before the formula it teaches", () => {
  it("Scene 1: primes before the multiplication; locking before 'Anyone can lock'", () => {
    const steps = scene("lock").steps;
    const primes = steps.findIndex((s) => s.teach && s.caption === "What is a prime, and why multiply two of them?");
    const lockL = steps.findIndex((s) => s.teach && s.caption === "How does a number lock a message, and how does the bank open it?");
    expect(primes).toBeGreaterThanOrEqual(0);
    expect(primes).toBeLessThan(at("lock", "multiplies them"));
    expect(lockL).toBeLessThan(at("lock", "Anyone can lock"));
  });
  it("Scenes 4, 5 and 7: the lesson is the first step", () => {
    for (const id of ["grid", "noise", "bank"]) expect(lessonAt(id), id).toBe(0);
  });
  it("lesson steps are Drive only, so the Film's length doesn't change", () => {
    for (const s of SCENES) for (const st of s.steps) if (st.teach) expect(st.driveOnly).toBe(true);
  });
  it("the story isn't changed by reading a lesson", () => {
    const before = getStory();
    lessonLocking(before);
    expect(getStory()).toBe(before);
  });
});
