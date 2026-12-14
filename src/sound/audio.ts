// The one AudioContext. Browsers block sound until a click, so it is created
// by the landing page's buttons and resumed if the browser suspended it.
// Step 5.1 adds the master gain (0.35), the compressor and the recipes.

let ctx: AudioContext | null = null;
let muted = false;
const muteListeners = new Set<(m: boolean) => void>();

export function unlockAudio(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null; // no audio: everything must still work on mute
  }
  return ctx;
}

export function audioContext(): AudioContext | null {
  return ctx;
}

// Development only: lets a test driver see the live audio state.
if (import.meta.env.DEV && typeof window !== "undefined") {
  (window as unknown as { __relockAudio: () => object }).__relockAudio = () => ({ state: ctx?.state ?? null, muted });
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(m: boolean): void {
  muted = m;
  for (const l of muteListeners) l(m);
}

export function onMuteChange(l: (m: boolean) => void): () => void {
  muteListeners.add(l);
  return () => muteListeners.delete(l);
}
