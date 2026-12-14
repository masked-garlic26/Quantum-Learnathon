import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blockSize, brickWords, trySplit } from "./bricks";

describe("Scene 1 prime bricks (V9 2.5)", () => {
  it("only a split that really makes N comes apart; everything else bounces", () => {
    expect(trySplit(55, 5, 11)).toBe("apart");
    expect(trySplit(55, 11, 5)).toBe("apart");
    expect(trySplit(55, 1, 55)).toBe("bounce");
    expect(trySplit(55, 3, 3)).toBe("bounce");
    expect(trySplit(55, 7, 11)).toBe("bounce");
    for (let a = 2; a < 60; a++) for (let b = 2; b < 60; b++) expect(trySplit(91, a, b)).toBe(a * b === 91 ? "apart" : "bounce");
  });
  it("the block has exactly p × q cubes, and the words are computed from the pair", () => {
    expect(blockSize(5, 11)).toEqual({ across: 11, deep: 5, cubes: 55 });
    expect(brickWords(7, 13, null)).toBe("91 cubes, one block: no seam shows where 91 splits.");
    expect(brickWords(5, 11, { a: 5, b: 11, result: "apart" })).toBe("5 × 11: it comes apart.");
    expect(brickWords(5, 11, { a: 3, b: 3, result: "bounce" })).toBe("3 × 3 = 9: it bounces back.");
  });
  it("3D is lazy-loaded with a flat fallback for reduced motion and for WebGL failure", () => {
    const scene = readFileSync("src/scenes/lock/LockScene.tsx", "utf8");
    expect(scene).toMatch(/lazy\(\(\) => import\("\.\/Bricks3D"\)\)/);
    expect(scene).toMatch(/useState\(\(\) => reducedMotion\(\)\)/);
    expect(scene).toMatch(/onFail=\{\(\) => setFlatBricks\(true\)\}/);
    const three = readFileSync("src/scenes/lock/Bricks3D.tsx", "utf8");
    expect(three).toContain("0x6b0f26"); // the secrets' burgundy
    expect(three).toMatch(/renderer\.dispose\(\)/);
  });
});
