import { MAX_DRAWN_CRATES, type Walk3DProps } from "./walkShared";

/**
 * The flat, still version of every Scene 3 view: used with reduced motion or
 * when WebGL fails. Same numbers, same meaning, no movement.
 */
export function Walk2D(p: Walk3DProps) {
  if (p.mode === "crates") {
    const full = Math.floor(p.value / p.size);
    const left = p.value - full * p.size;
    const drawn = Math.min(full, MAX_DRAWN_CRATES);
    const cols = Math.ceil(Math.sqrt(p.size));
    const rows = Math.ceil(p.size / cols);
    const cw = cols * 6 + 6;
    const ch = rows * 6 + 6;
    const W = (drawn + 1) * (cw + 8) + 8;
    return (
      <svg className="s3w__2d" viewBox={`0 0 ${W} ${ch + 12}`} role="img" aria-label={`${p.value} blocks: ${full} full crates of ${p.size}, ${left} left over`}>
        {Array.from({ length: drawn }, (_, c) => (
          <g key={c} transform={`translate(${8 + c * (cw + 8)} 6)`}>
            <rect width={cw} height={ch} className="s3w__crate" />
            {Array.from({ length: p.size }, (_, k) => (
              <rect key={k} x={3 + (k % cols) * 6} y={3 + Math.floor(k / cols) * 6} width={5} height={5} className="s3w__block" />
            ))}
          </g>
        ))}
        <g transform={`translate(${8 + drawn * (cw + 8)} 6)`}>
          {Array.from({ length: left }, (_, k) => (
            <rect key={k} x={3 + (k % cols) * 6} y={3 + Math.floor(k / cols) * 6} width={5} height={5} className="s3w__block s3w__block--left" />
          ))}
        </g>
      </svg>
    );
  }
  if (p.mode === "stairs") {
    // A still row: the repeats lined up under each other, one line per turn.
    const r = p.period;
    const turns = Math.ceil(p.values.length / r);
    const bw = Math.max(6, Math.min(40, 600 / r));
    return (
      <svg className="s3w__2d" viewBox={`0 0 ${r * bw + 20} ${turns * 70 + 10}`} role="img" aria-label={`The leftovers, ${r} per line: each line repeats the one above`}>
        {p.values.map((v, x) => {
          const h = Math.max(2, (v / p.N) * 56);
          const row = Math.floor(x / r);
          return (
            <rect
              key={x}
              x={10 + (x % r) * bw}
              y={row * 70 + 64 - h}
              width={bw - 3}
              height={h}
              className={"s3w__step" + (v === 1 ? " s3w__step--one" : "") + (x === p.mark ? " s3w__step--mark" : "")}
            />
          );
        })}
      </svg>
    );
  }
  if (p.mode === "ripple") {
    const n = p.ideal.length;
    const peak = Math.max(...p.ideal, 1e-9);
    const pts = p.ideal.map((v, i) => `${(i / (n - 1)) * 600},${100 - (p.after ? Math.sqrt(v / peak) : 0.45) * 90}`).join(" ");
    return (
      <svg className="s3w__2d" viewBox="0 0 600 110" role="img" aria-label={p.after ? "After the inverse QFT: tall where the repeat is, flat elsewhere" : "Before the inverse QFT: every number equally likely"}>
        <polyline points={pts} className="s3w__wave" />
        <line x1="0" x2="600" y1="100" y2="100" className="s3w__axis" />
      </svg>
    );
  }
  const n = p.measured.length;
  const peak = Math.max(...p.measured, ...(p.showIdeal ? p.ideal : []), 1e-9);
  return (
    <svg className="s3w__2d" viewBox={`0 0 ${n * 10} 110`} role="img" aria-label="Aer measurements as bars; ideal theory as outlines">
      {p.measured.map((v, i) => (v > 0 ? <rect key={i} x={i * 10 + 1} y={104 - (v / peak) * 100} width={8} height={(v / peak) * 100} className="s3w__bar" /> : null))}
      {p.showIdeal && p.ideal.map((v, i) => (v >= 0.002 ? <rect key={"i" + i} x={i * 10} y={104 - (v / peak) * 100} width={10} height={(v / peak) * 100} className="s3w__ideal" /> : null))}
      <line x1="0" x2={n * 10} y1="104" y2="104" className="s3w__axis" />
    </svg>
  );
}
