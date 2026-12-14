// Scene 2 positions, as shares of the screen (the same units the cast layer
// uses), so lines drawn by the scene meet the cast exactly.

export const SPOTS = {
  // the wire runs from you (a phone, left) to the bank (right)
  wireY: 0.28,
  youX: 0.39,
  keeperX: 0.81,
  keeperScale: 0.75,
  // the locked statement travels from the bank...
  statementFromX: 0.71,
  // ...to you
  statementToX: 0.47,
  statementScale: 0.36,
  // the clamp on the wire, and the pile under it
  dropX: 0.575,
  collectorY: 0.55,
  collectorScale: 1.15,
  stackTopY: 0.5,
  // one copy, opened: it sits on the pile, then lifts off
  miniX: 0.69,
  miniY: 0.41,
  miniScale: 0.42,
  // the Listener arrives from the right and stops beside the pile
  listenerFromX: 0.93,
  listenerX: 0.8,
  listenerY: 0.44,
  listenerScale: 0.8,
  timeY: 0.82,
  timeFrom: 0.39,
  timeTo: 0.84,
} as const;

/** Scales shrink on short screens, so the scene fits from 1080 down to 650 tall. */
export const hs = () => (typeof window === "undefined" ? 1 : Math.min(1, window.innerHeight / 1000));
export const s2Scale = (base: number) => base * hs();

/** A left position inside the scene's view (which starts a third of the way across). */
export const vx = (f: number) => `calc(${f * 100}vw - 33.333vw)`;
/** A top position inside the scene's view (which starts one margin down). */
export const vy = (f: number) => `calc(${f * 100}vh - var(--margin))`;
