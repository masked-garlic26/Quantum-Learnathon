import type { Ctx, SceneDef } from "./types";

/**
 * Where the film is, and how it got there:
 * - enter: arrived at a scene (in order or by jumping). start(), then play step 0.
 * - advance: the next step of the same scene. Play it.
 * - replay: going back. start() instantly, then replay steps 0..step instantly.
 */
export type Cursor = {
  scene: number;
  step: number;
  how: "enter" | "advance" | "replay";
  /** Changes on every move, so the same position can be re-entered. */
  n: number;
};

let counter = 0;
const make = (scene: number, step: number, how: Cursor["how"]): Cursor => ({ scene, step, how, n: ++counter });

export function enter(scene: number, step = 0): Cursor {
  return make(scene, step, "enter");
}

/** The first step Film plays in a scene: Drive-only teaching steps are skipped. */
export function firstFilmStep(scene: SceneDef): number {
  const k = scene.steps.findIndex((s) => !s.driveOnly);
  return k < 0 ? 0 : k;
}

/** Next step, then next scene. null at the very end. Film skips Drive-only steps. */
export function next(c: Cursor, scenes: SceneDef[], film = false): Cursor | null {
  const steps = scenes[c.scene].steps;
  let k = c.step + 1;
  if (film) while (k < steps.length && steps[k].driveOnly) k++;
  if (k < steps.length) return make(c.scene, k, "advance");
  if (c.scene < scenes.length - 1) return enter(c.scene + 1, film ? firstFilmStep(scenes[c.scene + 1]) : 0);
  return null;
}

/** Previous step, then the last step of the previous scene. null at the start. */
export function back(c: Cursor, scenes: SceneDef[]): Cursor | null {
  if (c.step > 0) return make(c.scene, c.step - 1, "replay");
  if (c.scene > 0) return make(c.scene - 1, scenes[c.scene - 1].steps.length - 1, "replay");
  return null;
}

/** Keys 1 to 7: the first entry that lights that scene mark. */
export function jumpToMark(mark: number, scenes: SceneDef[], film = false): Cursor | null {
  const i = scenes.findIndex((s) => s.mark === mark);
  return i < 0 ? null : enter(i, film ? firstFilmStep(scenes[i]) : 0);
}

/** Carries out a cursor on a mounted scene. */
export function perform<H>(c: Cursor, scene: SceneDef<H>, view: H, cast: Ctx<H>["cast"]): void {
  if (c.how === "advance") {
    scene.steps[c.step].run?.({ view, cast, instant: false });
    return;
  }
  if (c.how === "enter") {
    scene.start({ view, cast, instant: false });
    scene.steps[c.step].run?.({ view, cast, instant: false });
    return;
  }
  scene.start({ view, cast, instant: true });
  for (let k = 0; k <= c.step; k++) scene.steps[k].run?.({ view, cast, instant: true });
}

/** Total Film-mode running time in seconds (landing excluded). */
export function filmSeconds(scenes: SceneDef[]): number {
  return scenes.filter((s) => s.mark !== null).reduce((t, s) => t + s.steps.reduce((a, st) => a + (st.driveOnly ? 0 : st.seconds), 0), 0);
}
