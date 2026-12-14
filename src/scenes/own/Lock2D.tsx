/** Which lock is being made: today's (X25519 + RSA-2048) or the new one (X-Wing + ML-DSA-65). */
export type LockKind = "old" | "new";

/** The same three moments, flat (reduced motion, or no WebGL). */
export function Lock2D({ steps, kind }: { steps: number; kind: LockKind }) {
  const tone = kind === "old" ? "var(--risk)" : "var(--safe)";
  return (
    <svg className="s8__box2d" viewBox="0 0 300 100" aria-hidden="true">
      {steps >= 1 && (
        <g transform="translate(28 50)">
          <circle cx="0" cy="0" r="11" fill="none" stroke="var(--text)" strokeWidth="5" />
          <rect x="10" y="-3" width="42" height="6" fill="var(--text)" />
          <rect x="44" y="3" width="7" height="10" fill="var(--text)" />
          <rect x="18" y="-8" width="6" height="16" rx="2" fill={tone} />
          <rect x="30" y="-8" width="6" height="16" rx="2" fill={tone} />
        </g>
      )}
      <g transform="translate(120 30)">
        <rect x="0" y="12" width="130" height="50" fill="#8f8c86" />
        {steps >= 2 ? <rect x="-2" y="6" width="134" height="8" fill="#8f8c86" /> : <rect x="0" y="-26" width="8" height="40" fill="#8f8c86" />}
        {steps < 2 && steps >= 1 && <rect x="30" y="-18" width="70" height="26" fill="#f1efe9" stroke="var(--text)" strokeWidth="1" />}
        {steps >= 3 && (
          <g transform="translate(65 40)">
            <path d="M -9 -2 V -10 A 9 9 0 0 1 9 -10 V -2" fill="none" stroke={tone} strokeWidth="4" />
            <rect x="-14" y="-3" width="28" height="22" rx="2" fill={tone} />
          </g>
        )}
      </g>
    </svg>
  );
}
