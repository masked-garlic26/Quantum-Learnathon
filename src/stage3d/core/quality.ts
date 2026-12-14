/**
 * V11 1.2: automatic quality. When the frame rate sags, step down in this
 * order: bloom off, then shadows off, then particles off. Q toggles between
 * automatic and a fixed level. Pure logic: no DOM, no WebGL, so it is tested.
 */
export type QualityLevel = 3 | 2 | 1 | 0;
export type QualityFeatures = { bloom: boolean; shadows: boolean; particles: boolean };

export const LEVEL_NAME: Record<QualityLevel, string> = { 3: "High", 2: "Medium", 1: "Low", 0: "Lowest" };

export function features(level: QualityLevel): QualityFeatures {
  return { bloom: level >= 3, shadows: level >= 2, particles: level >= 1 };
}

/** Pixel-ratio cap for every stage. */
export const PIXEL_RATIO_CAP = 1.5;
export const pixelRatio = (device: number) => Math.min(PIXEL_RATIO_CAP, Math.max(1, device || 1));

export type QualityMode = "auto" | "high" | "low";

export class Quality {
  level: QualityLevel = 3;
  mode: QualityMode = "auto";
  private frames: number[] = [];
  private lastStepAt = -Infinity;
  private listeners = new Set<(l: QualityLevel) => void>();

  /** Average fps below this for a full window steps one level down. */
  static readonly FLOOR_FPS = 48;
  /** Frames in one measuring window. */
  static readonly WINDOW = 90;
  /** After a step, wait this long (ms) before judging again. */
  static readonly SETTLE_MS = 1500;

  onChange(fn: (l: QualityLevel) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(l: QualityLevel) {
    if (l === this.level) return;
    this.level = l;
    this.frames = [];
    for (const fn of this.listeners) fn(l);
  }

  /** Feed one frame's duration (ms) at time now (ms). Returns the level after it. */
  frame(dtMs: number, now: number): QualityLevel {
    if (this.mode !== "auto" || dtMs <= 0 || dtMs > 1000) return this.level;
    if (now - this.lastStepAt < Quality.SETTLE_MS) return this.level;
    this.frames.push(dtMs);
    if (this.frames.length < Quality.WINDOW) return this.level;
    const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
    this.frames = [];
    if (1000 / avg < Quality.FLOOR_FPS && this.level > 0) {
      this.lastStepAt = now;
      this.set((this.level - 1) as QualityLevel);
    }
    return this.level;
  }

  /** The Q key: auto → high → low → auto. */
  toggle(): QualityMode {
    this.mode = this.mode === "auto" ? "high" : this.mode === "high" ? "low" : "auto";
    this.lastStepAt = -Infinity;
    this.set(this.mode === "low" ? 1 : 3);
    return this.mode;
  }

  get features(): QualityFeatures {
    return features(this.level);
  }
}

/** One quality for every stage, so a step down carries across scenes. */
export const sharedQuality = new Quality();
