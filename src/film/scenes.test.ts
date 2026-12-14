import { describe, expect, it } from "vitest";
import { SCENES } from "../scenes";
import { back, enter, filmSeconds, jumpToMark, next, perform, type Cursor } from "./cursor";

/** Stands in for any view or cast handle: every method exists, records its calls, and returns another stand-in. */
function standIn(calls: string[] = [], path = ""): any {
  const fn = (..._args: unknown[]) => standIn(calls, path);
  return new Proxy(fn, {
    get: (_t, prop) => {
      if (prop === "then") return undefined; // not a promise
      return (...args: unknown[]) => {
        calls.push(`${path}${String(prop)}`);
        void args;
        return standIn(calls, `${path}${String(prop)}.`);
      };
    },
  });
}

describe("the film", () => {
  it("every scene can be jumped to directly, and every step replayed", () => {
    for (let i = 0; i < SCENES.length; i++) {
      const s = SCENES[i];
      const calls: string[] = [];
      expect(() => perform(enter(i), s, standIn(calls), standIn(calls))).not.toThrow();
      expect(calls, `${s.id} start() must place the cast`).toContain("place");
      for (let k = 0; k < s.steps.length; k++) {
        const c: Cursor = { scene: i, step: k, how: "replay", n: 0 };
        expect(() => perform(c, s, standIn(), standIn())).not.toThrow();
      }
    }
  });

  it("keys 1 to 8 reach every scene mark", () => {
    for (let m = 1; m <= 8; m++) {
      const c = jumpToMark(m, SCENES);
      expect(c, `scene ${m}`).not.toBeNull();
      expect(SCENES[c!.scene].mark).toBe(m);
      expect(c!.step).toBe(0);
    }
  });

  it("next walks every step of every scene once, in order, then stops", () => {
    let c: Cursor | null = enter(0);
    let count = 1;
    while ((c = next(c!, SCENES))) count++;
    expect(count).toBe(SCENES.reduce((t, s) => t + s.steps.length, 0));
  });

  it("back from the first step of a scene lands on the last step of the one before", () => {
    const c = back(enter(2), SCENES)!;
    expect(c.scene).toBe(1);
    expect(c.step).toBe(SCENES[1].steps.length - 1);
    expect(c.how).toBe("replay");
    expect(back(enter(0), SCENES)).toBeNull();
  });

  it("Film mode runs 4 minutes or less (about 3 minutes 40 seconds)", () => {
    const t = filmSeconds(SCENES);
    expect(t).toBeGreaterThanOrEqual(200);
    expect(t).toBeLessThanOrEqual(240);
  });

  it("Film skips Drive-only teaching steps; Drive plays every one", () => {
    const i = SCENES.findIndex((s) => s.id === "listener");
    const steps = SCENES[i].steps;
    expect(steps.some((s) => s.driveOnly)).toBe(true);
    const walk = (film: boolean) => {
      const seen: number[] = [];
      let c: Cursor | null = enter(i);
      while (c && c.scene === i) {
        seen.push(c.step);
        c = next(c, SCENES, film);
      }
      return seen;
    };
    expect(walk(false)).toEqual(steps.map((_, k) => k));
    const film = walk(true);
    for (const k of film.slice(1)) expect(steps[k].driveOnly, `step ${k + 1}`).toBeFalsy();
    expect(film.length).toBe(1 + steps.slice(1).filter((s) => !s.driveOnly).length);
    // and the takeaway is always the last thing Film shows
    expect(steps[film.at(-1)!].takeaway).toBe(true);
  });
});
