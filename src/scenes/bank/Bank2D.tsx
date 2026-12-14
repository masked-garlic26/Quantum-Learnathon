// The flat bank (reduced motion, no WebGL) and what the 3D one shares with it.

/** One padlock per room (per row of the bank's list), coloured by the real scan. */
export type RoomTone = "unchecked" | "risk" | "safe" | "none";

/** Rows of rooms on the front wall: as even as possible, never more than 4 across. */
export function roomGrid(n: number) {
  const cols = Math.min(5, Math.max(1, Math.ceil(Math.sqrt(n * 1.4))));
  return { cols, rows: Math.ceil(n / cols) };
}

/** The same bank, flat and still: for reduced motion or no WebGL. */
export function Bank2D({ tones }: { tones: RoomTone[] }) {
  const { cols, rows } = roomGrid(tones.length);
  return (
    <svg className="s7__bank3d-canvas" viewBox="0 0 120 90" aria-hidden="true">
      <polygon points="8,26 60,6 112,26" className="s7__b2-roof" />
      <rect x="12" y="26" width="96" height="52" className="s7__b2-wall" />
      <rect x="6" y="78" width="108" height="6" className="s7__b2-base" />
      {tones.map((t, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const x = 60 - ((cols - 1) * 22) / 2 + c * 22;
        const y = 34 + r * (40 / Math.max(rows, 1));
        return (
          <g key={i} className={`s7__b2-lock s7__b2-lock--${t}`} transform={`translate(${x} ${y})`}>
            <path d={t === "risk" ? "M-3,-1 V-6 A3,3 0 0 1 3,-6 V-4" : "M-3,0 V-4 A3,3 0 0 1 3,-4 V0"} />
            <rect x="-4.5" y="0" width="9" height="7" rx="1" />
          </g>
        );
      })}
    </svg>
  );
}
