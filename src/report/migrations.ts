// V9 2.4: what each relock really did, kept for the report. Recorded by the
// bank screen from the server's own relock results and from the wiretap; read
// by the report. In memory only; Reset clears it.

import type { RelockResult } from "../scenes/bank/api";

export type AssetId = "statements" | "backup" | "website";

export type Migration = {
  id: AssetId;
  /** The scan time the server returned with this relock (ISO). */
  at: string;
  results: RelockResult[];
  /** The website only: the key-share group codes the wiretap read, before and after. Null if none was seen. */
  wire?: { before: number | null; after: number | null };
};

export type Migrations = Partial<Record<AssetId, Migration>>;

let store: Migrations = {};
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Which asset a relock group belongs to. */
export const assetOf = (group: string): AssetId => (group === "statements" ? "statements" : group.startsWith("backup") ? "backup" : "website");

export function recordMigration(group: string, at: string, results: RelockResult[], wireBefore?: number | null) {
  const id = assetOf(group);
  store = { ...store, [id]: { id, at, results, ...(id === "website" ? { wire: { before: wireBefore ?? null, after: null } } : {}) } };
  changed();
}

/** The first visit the wiretap read after the website's relock. */
export function recordWireAfter(group: number) {
  const w = store.website;
  if (!w || !w.wire || w.wire.after !== null) return;
  store = { ...store, website: { ...w, wire: { ...w.wire, after: group } } };
  changed();
}

export const getMigrations = (): Migrations => store;
export function clearMigrations() {
  store = {};
  changed();
}
export function onMigrations(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
