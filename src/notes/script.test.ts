import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCENES } from "../scenes";
import { parseScript, sectionFor } from "./script";
import { DEFAULT_STORY } from "../film/story";
import { words } from "../film/types";

const md = readFileSync(new URL("../../docs/DEMO.md", import.meta.url), "utf8");
const script = parseScript(md);

describe("docs/DEMO.md, the spoken script", () => {
  it("has a section for every scene, the landing and the bridge", () => {
    for (const s of SCENES) expect(sectionFor(script, s.id, s.mark), s.id).toBeDefined();
  });

  it("matches the screens: one line per step, same words as the captions", () => {
    for (const s of SCENES) {
      if (s.id === "landing" || s.id === "bridge") continue;
      const sec = sectionFor(script, s.id, s.mark)!;
      expect(sec.lines.length, `${s.id}: lines vs steps`).toBe(s.steps.length);
      s.steps.forEach((st, i) => {
        // Captions with numbers in them are checked for the bank's own pair, 5 and 11.
        const c = words(st.caption, DEFAULT_STORY);
        if (c) expect(sec.lines[i], `${s.id} step ${i + 1}`).toContain(c);
        const sub = words(st.sub, DEFAULT_STORY);
        if (sub) expect(sec.lines[i], `${s.id} step ${i + 1}, second line`).toContain(sub);
      });
      if (s.question) expect(sec.question).toBe(s.question);
    }
  });

  it("has judge questions with answers", () => {
    expect(script.judge.length).toBeGreaterThanOrEqual(3);
    for (const j of script.judge) expect(j.a.length).toBeGreaterThan(10);
  });
});

describe("captions that carry numbers", () => {
  it("match docs/DEMO.md for the default pair, 5 and 11", () => {
    const one = sectionFor(script, "lock", 1)!;
    const s1 = SCENES.find((s) => s.id === "lock")!;
    // step 4: the lesson card on primes (Drive only) sits before the multiplication
    expect(words(s1.steps[4].caption, DEFAULT_STORY)).toBe("Everyone can see 55. Only the bank knows 5 and 11.");
    expect(one.lines[4]).toContain("Everyone can see 55. Only the bank knows 5 and 11.");
  });
});
