/**
 * V11 1.2: one line per scene. true = the V11 3D stage, false = the current
 * 2D (or V9) view. A scene that isn't ready when time runs out stays false.
 */
export const FLAGS = {
  landing: true,
  scene1: false,
  scene2: false,
  scene3: false,
  scene4: false,
  scene5: false,
  scene6: false,
  scene7: false,
  scene8: false,
  ar: false,
} as const;

export type FlagName = keyof typeof FLAGS;

/** ?flat in the address forces every scene to its 2D view (for checks and old machines). */
export function use3D(name: FlagName): boolean {
  if (typeof location !== "undefined" && new URLSearchParams(location.search).has("flat")) return false;
  return FLAGS[name];
}
