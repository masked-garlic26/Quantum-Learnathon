import { LEGEND } from "./palette";

/** The colour legend: Rust old/exposed, Sage new/safe, Burgundy secret, Gold quantum. */
export function Legend({ className }: { className?: string }) {
  return (
    <div className={["stage3d-legend", className].filter(Boolean).join(" ")} role="list" aria-label="Colour legend">
      {LEGEND.map((l) => (
        <span key={l.name} role="listitem">
          <i style={{ background: l.css }} />
          {l.meaning}
        </span>
      ))}
    </div>
  );
}

/** One small honesty line. */
export function Honest({ children, className }: { children: string; className?: string }) {
  return <div className={["stage3d-honest", className].filter(Boolean).join(" ")}>{children}</div>;
}
