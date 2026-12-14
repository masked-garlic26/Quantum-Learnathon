// Shared by Walk3D (three.js, lazy) and Walk2D (flat), so the flat one never pulls three.js in.

export type Walk3DProps =
  | { mode: "crates"; value: number; size: number; onFail?: () => void }
  | { mode: "stairs"; values: number[]; period: number; N: number; mark?: number | null; onFail?: () => void }
  | { mode: "ripple"; ideal: number[]; after: boolean; onFail?: () => void }
  | { mode: "bars"; measured: number[]; ideal: number[]; showIdeal: boolean; onFail?: () => void };

/** At most this many blocks drawn in crates; the card states the true count. */
export const MAX_DRAWN_CRATES = 12;
