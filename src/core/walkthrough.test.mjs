// V9 1.5: Scene 3's remainder walkthrough, one calculation model.
import { describe, expect, it } from "vitest";
import { STARTS } from "./pairs.mjs";
import { remainders } from "./shor.mjs";
import { checkStart, crates, primeFactors, sharedBricks, walkthrough } from "./walkthrough.mjs";

describe("crates (what mod means)", () => {
  it("14 blocks in crates of 5: 2 full crates, 4 left over", () => {
    expect(crates(14, 5)).toEqual({ value: 14n, size: 5n, crates: 2n, leftover: 4n });
  });
  it("the answer is the leftover, not the crates, and it is not rounding", () => {
    const c = crates(144, 55);
    expect([c.crates, c.leftover]).toEqual([2n, 34n]);
    expect(Number(c.leftover)).not.toBe(Math.round(144 / 55));
    expect(crates(54, 55).leftover).toBe(54n); // 54/55 would round to 1
  });
  it("works for numbers far beyond floating point, exactly", () => {
    const big = 12n ** 60n;
    const c = crates(big, 143);
    expect(c.crates * 143n + c.leftover).toBe(big);
    expect(c.leftover).toBeLessThan(143n);
  });
});

describe("the three numbers", () => {
  it("55 = 5 × 11 and 12 = 2 × 2 × 3: nothing in common", () => {
    expect(primeFactors(55)).toEqual([5, 11]);
    expect(primeFactors(12)).toEqual([2, 2, 3]);
    expect(checkStart(12, 55)).toMatchObject({ ok: true, shared: [], gcd: 1 });
  });
  it("a bad pick: 10 shares 5 with 55", () => {
    expect(checkStart(10, 55)).toMatchObject({ ok: false, shared: [5], gcd: 5 });
    expect(walkthrough(10, 55).rows).toEqual([]);
  });
  it("another valid a: 2 with 55", () => {
    const w = walkthrough(2, 55);
    expect(w.ok).toBe(true);
    expect(w.period).toBe(20);
  });
});

describe("the rows", () => {
  it("the default sequence 1, 12, 34, 23, 1 with r = 4", () => {
    const w = walkthrough(12, 55);
    expect(w.rows.map((r) => r.leftover)).toEqual([1, 12, 34, 23, 1]);
    expect(w.period).toBe(4);
    expect(w.stairs).toEqual([1, 12, 34, 23, 1, 12, 34, 23, 1]);
  });
  it("row by row, exactly as the scene says", () => {
    const [r0, r1, r2, r3, r4] = walkthrough(12, 55).rows;
    expect([r0.long.value, r0.leftover, r0.shortcut]).toEqual([1n, 1, null]);
    expect(r1.shortcut).toEqual({ from: 1, product: 12, crates: 0, leftover: 12 });
    expect(r2.shortcut).toEqual({ from: 12, product: 144, crates: 2, leftover: 34 });
    expect(r3.shortcut).toEqual({ from: 34, product: 408, crates: 7, leftover: 23 });
    expect([r3.long.value, r3.long.crates, r3.long.leftover]).toEqual([1728n, 31n, 23n]);
    expect(r4.shortcut).toEqual({ from: 23, product: 276, crates: 5, leftover: 1 });
    expect([r4.long.value, r4.long.crates, r4.long.leftover]).toEqual([20736n, 377n, 1n]);
  });
  it("every row's identity and bounds, for all 18 cases (BigInt, no overflow)", () => {
    for (const [N, starts] of Object.entries(STARTS)) {
      for (const a of starts) {
        const w = walkthrough(a, Number(N));
        expect(w.period, `${a} mod ${N}`).toBe(remainders(a, Number(N)).length);
        for (const r of w.rows) {
          expect(r.long.crates * BigInt(N) + r.long.leftover).toBe(BigInt(a) ** BigInt(r.x));
          expect(r.leftover).toBeGreaterThanOrEqual(0);
          expect(r.leftover).toBeLessThan(Number(N));
          if (r.shortcut) {
            expect(r.shortcut.crates * Number(N) + r.shortcut.leftover).toBe(r.shortcut.product);
            expect(r.shortcut.leftover).toBe(Number(r.long.leftover));
          }
        }
      }
    }
  });
  it("changing N or a recomputes everything: no stale rows", () => {
    const one = walkthrough(12, 55);
    const two = walkthrough(2, 55);
    const three = walkthrough(12, 65);
    expect(two.rows.length).toBe(21);
    expect(three.rows.map((r) => r.leftover)).toEqual([1, 12, 14, 38, 1]);
    expect(one.rows.length).toBe(5);
    expect(two.rows.every((r) => r.long.value === 2n ** BigInt(r.x))).toBe(true);
  });
});

describe("from the period to the primes", () => {
  it("halfway is x = 2, leftover 34; 33 = 3 × 11 and 35 = 5 × 7 share 11 and 5 with 55", () => {
    const h = walkthrough(12, 55).halfway;
    expect([h.x, h.value, h.neighbours]).toEqual([2, 34, [33, 35]]);
    expect(h.left).toMatchObject({ bricks: [3, 11], shared: [11], gcd: 11 });
    expect(h.right).toMatchObject({ bricks: [5, 7], shared: [5], gcd: 5 });
    expect(sharedBricks(33, 55)).toEqual([11]);
  });
  it("a dead end: 19 with 55 has halfway 54 = N − 1", () => {
    const h = walkthrough(19, 55).halfway;
    expect([h.value, h.isMinusOne]).toEqual([54, true]);
  });
  it("an odd period has no halfway", () => {
    expect(walkthrough(16, 55)).toMatchObject({ period: 5, halfway: null });
  });
});
