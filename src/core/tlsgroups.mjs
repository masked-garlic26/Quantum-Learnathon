// TLS 1.3 key-share groups, by their two-byte code in the Supported Groups /
// key_share extensions. Sources: the IANA TLS Supported Groups registry and
// RFC 10024 (the TLS 1.3 PQ/T hybrid groups). These numbers mean something
// else in other TLS registries (cipher suites, signature schemes): use this
// table only for a code read from key_share or supported_groups.
//
// Shared by the wiretap (Node) and the screens (browser).

/** The categories. Only "hybrid-pq" turns a sheet sage in the demo. */
export const CATEGORY = Object.freeze({
  classical: "classical",
  hybridPq: "hybrid-pq",
  standalonePq: "standalone-pq",
  draft: "draft",
  unknown: "unknown",
});

/** Plain words for each category, for the legend, the dashboard and the counters. */
export const CATEGORY_WORDS = Object.freeze({
  [CATEGORY.classical]: "classical (a quantum computer could open it)",
  [CATEGORY.hybridPq]: "standardised hybrid post-quantum",
  [CATEGORY.standalonePq]: "standalone post-quantum, not hybrid",
  [CATEGORY.draft]: "obsolete pre-standard draft",
  [CATEGORY.unknown]: "unknown, never counted as safe",
});

/** One or two words for each category, for tight spaces. */
export const CATEGORY_SHORT = Object.freeze({
  [CATEGORY.classical]: "classical",
  [CATEGORY.hybridPq]: "hybrid post-quantum",
  [CATEGORY.standalonePq]: "post-quantum only",
  [CATEGORY.draft]: "old draft",
  [CATEGORY.unknown]: "unknown",
});

/** The groups this demo knows, by wire code. */
export const GROUPS = Object.freeze({
  0x001d: { name: "X25519", category: CATEGORY.classical },
  0x0017: { name: "P-256", category: CATEGORY.classical },
  0x0018: { name: "P-384", category: CATEGORY.classical },
  0x11ec: { name: "X25519MLKEM768", category: CATEGORY.hybridPq, note: "RFC 10024" },
  0x0201: { name: "MLKEM768", category: CATEGORY.standalonePq, note: "standalone ML-KEM-768, draft-referenced" },
  0x6399: { name: "X25519Kyber768Draft00", category: CATEGORY.draft, note: "pre-standard Kyber draft" },
});

/** "0x11ec". @param {number | null | undefined} code */
export const hex4 = (code) => (code == null ? "none" : `0x${code.toString(16).padStart(4, "0")}`);

/**
 * What a key-share code is. Unknown codes stay unknown and are never counted as safe.
 * @param {number | null | undefined} code
 * @returns {{ code: number | null, hex: string, name: string, category: string, words: string, short: string }}
 */
export function classifyGroup(code) {
  const g = code == null ? null : GROUPS[code];
  const category = g ? g.category : CATEGORY.unknown;
  return {
    code: code ?? null,
    hex: hex4(code),
    name: g ? g.name : code == null ? "unknown" : `group ${hex4(code)}`,
    category,
    words: CATEGORY_WORDS[category],
    short: CATEGORY_SHORT[category],
  };
}

/** The one group that turns a sheet sage in the main demo: X25519MLKEM768 (0x11ec). @param {number | null | undefined} code */
export const isHybridPq = (code) => classifyGroup(code).category === CATEGORY.hybridPq;

/** The wire name of the new lock, as read from a real ServerHello. */
export const HYBRID_NAME = GROUPS[0x11ec].name;
/** The wire name of the old lock. */
export const CLASSICAL_NAME = GROUPS[0x001d].name;
