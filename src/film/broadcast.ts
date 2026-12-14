// Keeps the presenter page (/notes, step 5.3) in step with the film.

export type FilmState = {
  type: "state";
  sceneId: string;
  mark: number | null;
  step: number;
  steps: number;
  mode: "film" | "drive";
  caption: string | null;
  /** When the film started, for the presenter's timer (ms since epoch), or null on the landing page. */
  startedAt: number | null;
};

export type NotesCommand =
  | { type: "command"; command: "next" | "back" | "film" | "drive" }
  /** Sent by a presenter page when it opens: the film answers with its state. */
  | { type: "hello" };

const NAME = "relock-film";

export function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(NAME);
}
