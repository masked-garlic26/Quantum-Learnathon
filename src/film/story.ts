// The story's state that outlives a scene: the pair of primes the viewer
// picked in Scene 1 (the bank's pair from then on) and the starting number
// tried in Scene 3. Kept outside React so Back, jumps and every scene see the
// same thing. Film mode and Reset always go back to 5 and 11.

import { useSyncExternalStore } from "react";
import { DEFAULT_PAIR, pairFacts, type PairFacts } from "../core/pairs.mjs";

export type Story = PairFacts & {
  /** Scene 3's starting number. Defaults to the one that works for this pair. */
  start: number;
};

const make = (p: number, q: number, start?: number): Story => {
  const f = pairFacts(p, q);
  return { ...f, start: start ?? f.starts.works };
};

export const DEFAULT_STORY: Story = make(DEFAULT_PAIR[0], DEFAULT_PAIR[1]);

let story: Story = DEFAULT_STORY;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function getStory(): Story {
  return story;
}

/** The viewer's pair becomes the bank's pair. Scene 3's start goes back to the one that works. */
export function setPair(p: number, q: number): void {
  if (story.p === Math.min(p, q) && story.q === Math.max(p, q)) return;
  story = make(p, q);
  emit();
}

/** Scene 3: the starting number being tried. */
export function setStart(a: number): void {
  if (story.start === a) return;
  story = { ...story, start: a };
  emit();
}

/** Back to the bank's own 5 and 11 (Reset, and Film mode). */
export function resetStory(): void {
  if (story === DEFAULT_STORY) return;
  story = DEFAULT_STORY;
  emit();
}

export function subscribeStory(f: () => void): () => void {
  subs.add(f);
  return () => subs.delete(f);
}

export function useStory(): Story {
  return useSyncExternalStore(subscribeStory, getStory, getStory);
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** "four", or "20" past twelve. */
export const word = (n: number) => (n <= 12 ? WORDS[n] : String(n));
export const Word = (n: number) => {
  const w = word(n);
  return w[0].toUpperCase() + w.slice(1);
};
