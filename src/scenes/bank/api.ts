import { CATEGORY, CLASSICAL_NAME, HYBRID_NAME, classifyGroup, hex4 as groupHex } from "../../core/tlsgroups.mjs";
// The bank screen's side of /api (server/index.mjs). Every call can fail:
// the film must work without the bank, so failures become one sentence.

export type RowState = "weak" | "safe" | "pq" | "none";

export type Finding = { lock: string; kind: "weak" | "safe" | "pq"; line?: number; detail: string; path?: string; today?: boolean };

export type Item = {
  id: string;
  name: string;
  files: string[];
  state: RowState;
  lock: string;
  line: number | null;
  plain: string;
  fix: "relock" | "team" | "none";
  scene: string | null;
  findings: Finding[];
};

export type Scan = { items: Item[]; at: string };
export type RelockResult = {
  path: string;
  before: string;
  after: string;
  inside?: string;
  /** The envelope's algorithm field before and after, as stored in the file (e.g. RSA-OAEP → X25519+ML-KEM-768). */
  algBefore?: string;
  algAfter?: string;
  /** True when the file was already on the new lock, so nothing was written. */
  unchanged?: boolean;
  /** Bytes locking the data key: 256 of RSA-2048 before, a 1,120-byte hybrid ciphertext after. */
  wrapBefore?: number;
  wrapAfter?: number;
  dataBytes?: number;
  sameData?: boolean;
  /** The website: its setting line before and after. */
  lineBefore?: string;
  lineAfter?: string;
};
export type Relock = Scan & { group: string; results: RelockResult[] };
/** One visit, as the wiretap saw it: the lock and its two-byte group code read from the bank's hello. */
export type Visit = { id: number; lock: string; group: number; category?: string; bytes: number; at: number };

/** The pile's counts, by key-share category (src/core/tlsgroups.mjs). "other": standalone PQ, drafts and unknown groups. */
export type Counts = { classical: number; hybrid: number; other: number };
export const NO_COUNTS: Counts = { classical: 0, hybrid: 0, other: 0 };

/** Which counter a key-share code goes in. Read from the code itself, never from a label. */
export function countKey(group: number | null | undefined): keyof Counts {
  const c = classifyGroup(group).category;
  return c === CATEGORY.hybridPq ? "hybrid" : c === CATEGORY.classical ? "classical" : "other";
}

/** The Collector's copies, read from the real files on disk. */
export type Copies = {
  total: number;
  byCategory: Record<string, number>;
  latest: { id: number; bytes: number; at: number; group: number; lock: string; category: string }[];
  newest: { id: number; bytes: number; lock: string; group: number; category: string; start: number; hex: string; groupIndex: number; rest: number } | null;
};

export const NOT_RUNNING = "The sample bank isn't running. Start Relock with npm run demo, and the bank will start with it.";

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(NOT_RUNNING);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? NOT_RUNNING);
  return data as T;
}

export const getStatus = () => call<{ ok: boolean; problem: string | null; lock: string | null }>("GET", "/api/status");
export const getCopies = () => call<Copies>("GET", "/api/copies");
export const getScan = () => call<Scan>("GET", "/api/scan");
export const postRelock = (group: string) => call<Relock>("POST", "/api/relock", { group });
export const postReset = () => call<{ ok: boolean }>("POST", "/api/reset");

/** The wiretap's visits. Returns a function that closes the stream (which also stops the visitors). */
export function listen(onVisit: (v: Visit) => void, onFail: () => void): () => void {
  const es = new EventSource("/api/live");
  es.onmessage = (e) => {
    try {
      onVisit(JSON.parse(e.data));
    } catch {
      /* a malformed event: skip it */
    }
  };
  es.onerror = () => {
    if (es.readyState === EventSource.CLOSED) onFail();
  };
  return () => es.close();
}

/** The wiretap's names for the two locks, as read from the ServerHello's key share. */
export const OLD_WIRE = CLASSICAL_NAME;
export const NEW_WIRE = HYBRID_NAME;

/** "0x001d" */
export const hex4 = (n: number) => groupHex(n);
/** "4.2 KB" */
export const kb = (n: number) => (n < 1000 ? `${n} bytes` : `${(n / 1000).toFixed(1)} KB`);
