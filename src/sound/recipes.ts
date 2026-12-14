// The physical sounds from section 6 of the master prompt. Each recipe takes
// an AudioContext (live or offline), where to send its sound, and when to
// start, so the same code plays in the film and renders in tests.
// No sci-fi beeps, no music, no files.

export type Out = { ctx: BaseAudioContext; dest: AudioNode; t: number };

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
/** One second of white noise per context, made once. */
function noise(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBuffers.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (s / 0x7fffffff) * 2 - 1;
    }
    noiseBuffers.set(ctx, b);
  }
  return b;
}

function env(ctx: BaseAudioContext, dest: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

function noiseBurst(o: Out, seconds: number, filter: BiquadFilterType, freq: number, peak: number, q = 0.7, attack = 0.002) {
  const { ctx, dest, t } = o;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f).connect(env(ctx, dest, t, peak, attack, seconds));
  src.start(t, Math.random() * 0.5);
  src.stop(t + attack + seconds + 0.05);
}

function sweep(o: Out, type: OscillatorType, from: number, to: number, seconds: number, peak: number, attack = 0.004) {
  const { ctx, dest, t } = o;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  osc.connect(env(ctx, dest, t, peak, attack, seconds));
  osc.start(t);
  osc.stop(t + attack + seconds + 0.05);
}

/** Clunk: something locks or seats. Sine falling 70 to 45Hz over 180ms, plus a 60ms noise burst below 400Hz. */
export function clunk(o: Out, level = 1) {
  sweep(o, "sine", 70, 45, 0.18, 0.9 * level);
  noiseBurst(o, 0.06, "lowpass", 400, 0.5 * level);
}

/** Release: something unlocks. 12ms noise click above 2kHz, then a sine from 900 to 600Hz over 40ms. */
export function release(o: Out) {
  noiseBurst(o, 0.012, "highpass", 2000, 0.35, 0.7, 0.001);
  sweep({ ...o, t: o.t + 0.012 }, "sine", 900, 600, 0.04, 0.3);
}

/**
 * The notes come from the real remainders: round(value / 55 × 14) on a minor
 * pentatonic scale (0, 3, 5, 7, 10 semitones) from 196Hz.
 * 12, 34, 23 and 1 give four clearly different notes.
 */
export function noteFor(value: number, modulus = 55): number {
  const i = Math.round((value / modulus) * 14);
  const scale = [0, 3, 5, 7, 10];
  const semis = 12 * Math.floor(i / 5) + scale[i % 5];
  return 196 * Math.pow(2, semis / 12);
}

/** Pluck: one remainder. Triangle wave through a 1.8kHz low-pass, 4ms attack, 350ms decay. */
export function pluck(o: Out, value: number, modulus = 55) {
  const { ctx, dest, t } = o;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.value = noteFor(value, modulus);
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 1800;
  osc.connect(f).connect(env(ctx, dest, t, 0.5, 0.004, 0.35));
  osc.start(t);
  osc.stop(t + 0.4);
}

/** Beat: Shor finds the rhythm. The plucks in order, 0.42s apart, with a soft clunk under the first. */
export function beat(o: Out, values: number[] = [12, 34, 23, 1], modulus = 55, gap = 0.42) {
  values.forEach((v, i) => pluck({ ...o, t: o.t + i * gap }, v, modulus));
  clunk(o, 0.45);
}

/** Static: the lattice. Noise through a wide 1.2kHz band-pass, very quiet (0.04), slow fades. */
export function staticNoise(o: Out, seconds = 2.5) {
  const { ctx, dest, t } = o;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 1200;
  f.Q.value = 0.35; // wide
  const g = ctx.createGain();
  const fadeIn = Math.min(0.6, seconds / 3);
  const fadeOut = Math.min(0.8, seconds / 3);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.04, t + fadeIn);
  g.gain.setValueAtTime(0.04, t + seconds - fadeOut);
  g.gain.linearRampToValueAtTime(0, t + seconds);
  src.connect(f).connect(g).connect(dest);
  src.start(t);
  src.stop(t + seconds + 0.05);
}

/** Thud: an attack fails. 55Hz sine, 250ms, plus noise below 200Hz. */
export function thud(o: Out) {
  sweep(o, "sine", 55, 52, 0.25, 0.9, 0.006);
  noiseBurst(o, 0.12, "lowpass", 200, 0.6);
}

/** Paper: a sheet lands on the stack. 40ms of noise around 3kHz, very quiet. */
export function paper(o: Out) {
  noiseBurst(o, 0.04, "bandpass", 3000, 0.08, 1.2, 0.003);
}

/** Hum: the Listener is near. 55Hz and 110Hz sines at 0.02, fading in and out slowly. */
export function hum(o: Out, seconds = 4) {
  const { ctx, dest, t } = o;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.02, t + seconds * 0.35);
  g.gain.setValueAtTime(0.02, t + seconds * 0.6);
  g.gain.linearRampToValueAtTime(0, t + seconds);
  g.connect(dest);
  for (const hz of [55, 110]) {
    const osc = ctx.createOscillator();
    osc.frequency.value = hz;
    osc.connect(g);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }
}
