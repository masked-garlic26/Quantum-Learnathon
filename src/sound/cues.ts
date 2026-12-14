// Every sound in the film is asked for by name here, at the moment something
// visible happens. Step 5.1 plugs the Web Audio recipes in; until then a cue
// is silent, which is also how everything must work on mute.

export type Cue =
  | "clunk"
  | "release"
  | "pluck"
  | "beat"
  | "static"
  | "thud"
  | "paper"
  | "hum";

type Listener = (cue: Cue, detail?: unknown) => void;
const listeners = new Set<Listener>();

export function cue(name: Cue, detail?: unknown): void {
  for (const l of listeners) l(name, detail);
}

export function onCue(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
