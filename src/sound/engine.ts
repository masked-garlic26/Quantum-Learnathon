// Plays the cues. Everything goes through one master gain at 0.35 and a
// gentle compressor. M mutes (the master gain goes to zero); every sound has
// something visible happening at the same moment, so nothing is lost on mute.

import { audioContext, isMuted, onMuteChange, unlockAudio } from "./audio";
import { onCue, type Cue } from "./cues";
import * as R from "./recipes";

export const MASTER_LEVEL = 0.35;

/** Optional details a cue can carry. */
export type CueDetail = {
  /** -1 is the left speaker, 1 the right (Scene 6: RSA left, lattice right). */
  pan?: number;
  /** A remainder, for a pluck. */
  value?: number;
  /** The remainders in order, for a beat. */
  values?: number[];
  /** N, for the notes: remainders are mapped onto the scale as a share of N. */
  modulus?: number;
  /** Gap between a beat's notes, in seconds (0.42 by default). */
  gap?: number;
  /** How long static or hum lasts. */
  seconds?: number;
};

let master: GainNode | null = null;
let lastPaper = 0;

function chain(ctx: AudioContext): GainNode {
  if (master && master.context === ctx) return master;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 12;
  comp.ratio.value = 3;
  comp.attack.value = 0.005;
  comp.release.value = 0.2;
  master = ctx.createGain();
  master.gain.value = isMuted() ? 0 : MASTER_LEVEL;
  master.connect(comp).connect(ctx.destination);
  return master;
}

/** Plays one cue now. Silent (and harmless) before the first click. */
export function play(name: Cue, detail: CueDetail = {}): void {
  const ctx = audioContext();
  if (!ctx || ctx.state === "closed") return;
  if (ctx.state === "suspended") void ctx.resume();
  let dest: AudioNode = chain(ctx);
  if (detail.pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, detail.pan));
    p.connect(dest);
    dest = p;
  }
  const o: R.Out = { ctx, dest, t: ctx.currentTime + 0.005 };
  switch (name) {
    case "clunk": return R.clunk(o);
    case "release": return R.release(o);
    case "pluck": return R.pluck(o, detail.value ?? 12, detail.modulus);
    case "beat": return R.beat(o, detail.values, detail.modulus, detail.gap);
    case "static": return R.staticNoise(o, detail.seconds);
    case "thud": return R.thud(o);
    case "hum": return R.hum(o, detail.seconds);
    case "paper": {
      // at most three a second
      const now = performance.now();
      if (now - lastPaper < 333) return;
      lastPaper = now;
      return R.paper(o);
    }
  }
}

let installed = false;
/** Connects cues to sound. Call once at start-up. */
export function installSound(): void {
  if (installed) return;
  installed = true;
  onCue((name, detail) => play(name, (detail ?? {}) as CueDetail));
  onMuteChange((m) => {
    const ctx = audioContext();
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : MASTER_LEVEL, ctx.currentTime, 0.03);
  });
}

export { unlockAudio };
