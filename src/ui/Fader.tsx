import { useRef, type KeyboardEvent, type PointerEvent } from "react";

type Zone = { from: number; label: string };

type Props = {
  /** 0 to 1 */
  value: number;
  onChange: (value: number) => void;
  /** Called when a person (not the film) touches it, e.g. to hand over to Drive. */
  onTouch?: () => void;
  label: string;
  /** Words marked under the rail, each starting at a position from 0 to 1. */
  zones?: Zone[];
  /** Small ticks along the rail. */
  ticks?: number;
  /** Keyboard step, as a share of the range. */
  step?: number;
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * The slider: a long hairline with a solid graphite block as the handle,
 * like a fader on a mixing desk.
 *
 * Arrow keys only move it while it was focused by Tab. A pointer drag ends
 * with a blur, so the film's keys are never swallowed (section 7).
 */
export function Fader({ value, onChange, onTouch, label, zones, ticks = 0, step = 0.025 }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const v = clamp01(value);

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = ref.current!.getBoundingClientRect();
    onChange(clamp01((e.clientX - r.left) / r.width));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = v + step;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = v - step;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = 1;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation(); // the film player must not see this key
    onTouch?.();
    onChange(clamp01(next));
  };

  const activeZone = zones
    ? [...zones].reverse().find((z) => v >= z.from - 1e-9)?.label
    : undefined;

  return (
    <div>
      <div
        ref={ref}
        className="fader"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v * 100)}
        aria-valuetext={activeZone}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          onTouch?.();
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={(e) => {
          dragging.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
          e.currentTarget.blur();
        }}
        onMouseDown={(e) => e.preventDefault() /* no focus from a click */}
      >
        <div className="fader__rail" />
        {Array.from({ length: ticks }, (_, i) => (
          <div
            key={i}
            className="fader__tick"
            style={{ left: `${(i / Math.max(1, ticks - 1)) * 100}%` }}
          />
        ))}
        <div className="fader__handle" style={{ left: `${v * 100}%` }} />
      </div>
      {zones && (
        <div className="fader__zones" aria-hidden="true">
          {zones.map((z) => (
            <span
              key={z.label}
              className={"fader__zone" + (z.label === activeZone ? " fader__zone--active" : "")}
              style={{ left: `${z.from * 100}%` }}
            >
              {z.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
