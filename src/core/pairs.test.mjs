// Every pair the tray allows, end to end: keys, locking and unlocking the
// statement's key 9, and Shor from Scene 3's three starting numbers. The
// expected values are the team's table (RELOCK_CHANGES_V7, B1); the code
// must reproduce them.
import { describe, expect, it } from "vitest";
import { PAIRS, STARTS, pairFacts } from "./pairs.mjs";
import { lock, makeKeys, unlock } from "./rsa.mjs";
import { climbAttack, remainders, shorAttack } from "./shor.mjs";

const TABLE = [
  // p, q, N, e, d, 9 locks to, [works, beat, halfway, neighbours], [longer, beat], [dead end, beat, halfway]
  [5, 7, 35, 5, 5, 4, [8, 4, 29, [28, 30]], [2, 12], [19, 6, 34]],
  [5, 11, 55, 3, 27, 14, [12, 4, 34, [33, 35]], [2, 20], [19, 10, 54]],
  [5, 13, 65, 5, 29, 29, [12, 4, 14, [13, 15]], [3, 12], [2, 12, 64]],
  [7, 11, 77, 7, 43, 37, [12, 6, 34, [33, 35]], [2, 30], [6, 10, 76]],
  [7, 13, 91, 5, 29, 81, [8, 4, 64, [63, 65]], [2, 12], [10, 6, 90]],
  [11, 13, 143, 7, 103, 48, [21, 4, 12, [11, 13]], [2, 60], [10, 6, 142]],
];

describe("every pair from the tray, end to end", () => {
  it("the tray gives exactly the six pairs of the table", () => {
    expect(PAIRS.map(([p, q]) => `${p}x${q}`)).toEqual(TABLE.map(([p, q]) => `${p}x${q}`));
  });

  for (const [p, q, N, e, d, locked, works, longer, dead] of TABLE) {
    it(`${p} × ${q}: keys, lock and unlock, Shor from all three starting numbers`, () => {
      const k = makeKeys(p, q);
      expect([Number(k.n), Number(k.e), Number(k.d)]).toEqual([N, e, d]);
      expect(Number(lock(9, k))).toBe(locked);
      expect(Number(unlock(lock(9, k), k))).toBe(9);

      const f = pairFacts(q, p); // either order
      expect([f.p, f.q, f.N, f.e, f.d, f.locked]).toEqual([p, q, N, e, d, locked]);
      expect(STARTS[N]).toEqual([works[0], longer[0], dead[0]]);

      // works: the beat, halfway, its neighbours, and the factors are the pair
      const w = shorAttack(works[0], N);
      expect(w.outcome).toBe("broken");
      expect([w.period, w.halfway, w.neighbours]).toEqual([works[1], works[2], works[3]]);
      expect(w.factors).toEqual([p, q]);
      // the beat read from the Aer counts is the true length of the loop
      expect(w.source).toBe("aer");
      expect(w.period).toBe(remainders(works[0], N).length);

      // works with a longer beat
      const l = shorAttack(longer[0], N);
      expect(l.outcome).toBe("broken");
      expect(l.period).toBe(longer[1]);
      expect(l.period).toBeGreaterThan(w.period);
      expect(l.factors).toEqual([p, q]);

      // dead end: halfway is N - 1
      const x = shorAttack(dead[0], N);
      expect(x.outcome).toBe("dead-end");
      expect([x.period, x.halfway]).toEqual([dead[1], dead[2]]);
      expect(x.halfway).toBe(N - 1);
      expect(x.factors).toBeNull();
    });
  }

  it("12, the default start for 55, is a dead end for 91", () => {
    expect(climbAttack(12, 91).outcome).toBe("dead-end");
    // no Aer artifact for (91, 12): the measured attack says so, and never climbs instead
    expect(shorAttack(12, 91).outcome).toBe("no-simulation");
  });
});
