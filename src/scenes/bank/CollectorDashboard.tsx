import { useEffect, useRef, useState } from "react";
import { countKey, getCopies, hex4, kb, type Copies, type Counts } from "./api";
import { classifyGroup } from "../../core/tlsgroups.mjs";

type Props = {
  /** Copies seen on the wire since this screen opened (the pile's counts). */
  counts: Counts;
  open: boolean;
  onToggle: (open: boolean) => void;
};

/** Bytes per line of the opened-up copy: as many as the left column holds (each about 30px wide). */
const perLine = () => (typeof window === "undefined" ? 8 : Math.max(8, Math.min(16, Math.floor((window.innerWidth / 3 - 130) / 30))));
/** Only X25519MLKEM768 (0x11ec) counts as the new lock (src/core/tlsgroups.mjs). */
const isNew = (g: number) => countKey(g) === "hybrid";
const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour12: false });

/**
 * The Collector's dashboard, top left. Collapsed to one line; opens in place
 * over the left column (click, or C; Escape or a second click closes it).
 * Everything in it is read from his real copies on disk (GET /api/copies).
 */
export function CollectorDashboard({ counts, open, onToggle }: Props) {
  const [data, setData] = useState<Copies | null>(null);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);

  // While open, read his copies again every second: they keep arriving.
  useEffect(() => {
    alive.current = true;
    if (!open) return;
    const read = () =>
      getCopies()
        .then((d) => {
          if (!alive.current) return;
          setData(d);
          setFailed(false);
        })
        .catch(() => alive.current && setFailed(true));
    read();
    const t = window.setInterval(read, 1000);
    return () => {
      alive.current = false;
      window.clearInterval(t);
    };
  }, [open]);

  // C opens and closes it; Escape closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element | null)?.closest("input, textarea, select")) return;
      if (e.key === "c" || e.key === "C") onToggle(!open);
      else if (e.key === "Escape" && open) onToggle(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onToggle]);

  // Never down to the caption: stop 16px above its top.
  const [bottom, setBottom] = useState<number | null>(null);
  useEffect(() => {
    if (!open) return;
    const fit = () => {
      const cap = document.querySelector(".caption");
      const top = cap ? cap.getBoundingClientRect().top : window.innerHeight * 0.75;
      setBottom(Math.max(120, window.innerHeight - top + 16));
    };
    fit();
    const t = window.setInterval(fit, 500); // captions change with the steps
    window.addEventListener("resize", fit);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("resize", fit);
    };
  }, [open]);

  const total = counts.classical + counts.hybrid + counts.other;
  const n = data?.newest;
  const bytes = n ? n.hex.match(/../g)! : [];
  const per = perLine();

  return (
    <section className={"s7dash" + (open ? " s7dash--open" : "")} aria-label="The Collector's copies" style={open && bottom !== null ? { bottom } : undefined}>
      <button className="s7dash__line" aria-expanded={open} onClick={() => onToggle(!open)}>
        The Collector: <span className="mono">{total}</span> {total === 1 ? "copy" : "copies"}
      </button>
      {open && (
        <div className="s7dash__body">
          <p className="s7dash__count s7dash__count--old">
            A quantum computer could open: <span className="mono">{counts.classical}</span>
          </p>
          <p className="s7dash__count s7dash__count--new">
            On the new lock: <span className="mono">{counts.hybrid}</span>
          </p>

          <h3 className="s7dash__head">His latest copies</h3>
          {failed && <p className="secondary">His copies can't be read right now.</p>}
          <ol className="s7dash__latest">
            {data?.latest.map((c) => (
              <li key={c.id} className={isNew(c.group) ? "s7dash__copy--new" : "s7dash__copy--old"}>
                <span className="mono">#{c.id}</span> · {clock(c.at)} · {kb(c.bytes)} · {c.lock} ({classifyGroup(c.group).short})
              </li>
            ))}
          </ol>

          {n && (
            <>
              <h3 className="s7dash__head">
                Copy #{n.id}, opened: 64 bytes of the bank's reply
              </h3>
              <div className="s7dash__hex mono" style={{ gridTemplateColumns: `repeat(${per}, auto)` }} aria-label={`Key share ${hex4(n.group)}: ${n.lock}`}>
                {bytes.map((b, i) => (
                  <span key={i} className={i === n.groupIndex || i === n.groupIndex + 1 ? (isNew(n.group) ? "s7dash__ks s7dash__ks--new" : "s7dash__ks s7dash__ks--old") : undefined}>
                    {b}
                  </span>
                ))}
              </div>
              <p className="s7dash__note">
                <span className="mono">{n.hex.slice(n.groupIndex * 2, n.groupIndex * 2 + 2)} {n.hex.slice(n.groupIndex * 2 + 2, n.groupIndex * 2 + 4)}</span> = {n.lock}: the key share.{" "}
                <span className="secondary">After the two hellos, all {kb(n.bytes)} of it is encrypted. Unreadable without the key.</span>
              </p>
            </>
          )}
          <p className="s7dash__last">This is everything he stole. Today it's noise. With a quantum computer, the rust ones open.</p>
        </div>
      )}
    </section>
  );
}
