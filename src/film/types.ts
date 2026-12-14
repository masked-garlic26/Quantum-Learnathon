import type { ComponentType, ReactNode, Ref } from "react";
import type { CastHandle } from "../cast/CastLayer";
import type { Story } from "./story";
import type { Lesson } from "../teach/lessons";

export type Mode = "film" | "drive";

/** What a step or a scene's start() gets to work with. */
export type Ctx<H> = {
  /** The scene's own view, through its handle: the same controls a person would use. */
  view: H;
  /** The cast layer above every scene: statement, Keeper, Collector, Listener. */
  cast: CastHandle;
  /**
   * true when replaying to reach an earlier step (Back): set the end state
   * at once, with no animation and no sound.
   */
  instant: boolean;
};

export type StepDef<H> = {
  /**
   * Final copy; null for a step with no caption. A function when the words
   * carry the story's numbers (the viewer's primes, Scene 3's starting number).
   */
  caption: string | null | ((s: Story) => string);
  /** The takeaway replaces the caption at the end of a scene. */
  takeaway?: boolean;
  /** A smaller second line under the caption or takeaway. */
  sub?: string | ((s: Story) => string);
  /** Scene 6's takeaway: alone on the page, 96px. */
  huge?: boolean;
  /** An empty page: the headline fades away too (Scene 6's two seconds of silence). Implied by huge. */
  bare?: boolean;
  /** How long Film mode stays on this step. */
  seconds: number;
  /**
   * Drive only: part of the full step-by-step teaching. Film skips it (and its
   * seconds don't count toward the Film's length). Its run() must not be needed
   * by the steps after it: each step sets its whole state.
   */
  driveOnly?: boolean;
  /**
   * A lesson card (V9 1.6): the question, a picture, a tiny example, our
   * numbers, then the formula. Covers the scene's view while this step is on.
   */
  teach?: (s: Story) => Lesson;
  /** Which half of the lesson: 1, the picture and a tiny example; 2, our numbers and the formula. */
  teachPart?: 1 | 2;
  run?: (c: Ctx<H>) => void;
};

/** Props every scene view receives. */
export type ViewProps<H> = {
  ref?: Ref<H>;
  /** Go to the next step, exactly like the right arrow (for in-scene buttons such as Check my systems). */
  next: () => void;
  /** Start the film from the landing page. */
  begin: (mode: Mode) => void;
  mode: Mode;
  /** The cast layer, for scenes whose controls move the cast (Scene 2's marker grows the stack). */
  cast: () => CastHandle | null;
  /** Jump to a scene by its mark (1 to 8), like the number keys. */
  jump: (mark: number) => void;
};

/** A step's caption (or sub line) in words, for the story as it stands. */
export function words(c: string | null | undefined | ((s: Story) => string), s: Story): string | null {
  return typeof c === "function" ? c(s) : (c ?? null);
}

export type SceneDef<H = any> = {
  id: string;
  /** Which of the eight hairlines at the bottom right this lights; null shows no chrome (landing). */
  mark: number | null;
  /** stage: headline top left, view in the right two thirds. full: the view owns the whole page. */
  layout?: "stage" | "full";
  /** The one question, as the headline. */
  question: string | null;
  /** Quiet label once per scene, e.g. "Small numbers, real method." */
  smallPrint?: string;
  steps: StepDef<H>[];
  /** Puts everything, including the cast, in the scene's opening position. */
  start: (c: Ctx<H>) => void;
  View: ComponentType<ViewProps<H>>;
  /** Go deeper panel content. Film mode never opens it. */
  deeper?: ReactNode;
};
