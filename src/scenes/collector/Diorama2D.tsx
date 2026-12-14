/** Scene 2's diorama state, shared by the 3D and the flat version. */
export type DioramaState = {
  /** Copies in the jar: the same count as the stack on the main screen. */
  copies: number;
  /** How many of them are opened (999: all). */
  opened: number;
  /** The time marker, 0 (today) to 1 (later). */
  time: number;
  /** Where the future turns to haze: the quantum computer is only seen past it. */
  hazeFrom: number;
};

/** The flat diorama (reduced motion, or no WebGL): the pipe, the jar of copies, the quantum computer in the haze. */
export function Diorama2D({ copies, opened, time, hazeFrom }: DioramaState) {
  const seen = Math.max(0, Math.min(1, (time - hazeFrom) / (1 - hazeFrom) + 0.25));
  return (
    <svg className="s2__diorama-flat" viewBox="0 0 300 170" aria-hidden="true">
      <rect x="10" y="34" width="150" height="12" rx="6" fill="none" stroke="var(--text)" strokeWidth="1.5" opacity="0.6" />
      {[30, 70, 110].map((x) => (
        <rect key={x} x={x} y="36" width="16" height="8" rx="1.5" fill="#f1efe9" stroke="var(--text)" strokeWidth="0.8" />
      ))}
      <line x1="85" y1="46" x2="85" y2="78" stroke="var(--text)" strokeWidth="1.5" />
      <path d="M 60 78 V 158 H 110 V 78" fill="none" stroke="var(--text)" strokeWidth="1.5" opacity="0.6" />
      {Array.from({ length: Math.min(copies, 17) }, (_, i) => (
        <rect key={i} x="64" y={152 - i * 4.4} width="42" height="3" fill={i < opened ? "var(--risk)" : "#f1efe9"} stroke="var(--text)" strokeWidth="0.5" />
      ))}
      <g transform="translate(240 100)" opacity={seen}>
        {[34, 24, 14].map((r) => (
          <circle key={r} r={r} fill="none" stroke="var(--text)" strokeWidth="1.2" />
        ))}
        <rect x="-6" y="-6" width="12" height="12" fill="var(--text)" />
      </g>
    </svg>
  );
}
