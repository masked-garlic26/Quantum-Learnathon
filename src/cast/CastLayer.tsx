import { useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { VAULT, dur, gsap, reducedMotion } from "../ui/motion";
import { Collector, PILE_LOCKED, type SheetKind } from "./Collector";
import { Keeper, type KeeperHandle } from "./Keeper";
import { Listener, type ListenerHandle, type ListenerLabel } from "./Listener";
import { Statement, type StatementState } from "./Statement";

/** A position on the stage: the member's centre, as a share of the screen's width and height. */
export type Spot = {
  x?: number;
  y?: number;
  show?: boolean;
  scale?: number;
  rotate?: number;
};

export type Placement = {
  statement?: Spot & { state?: StatementState; pace?: "normal" | "slow" };
  keeper?: Spot & { label?: string | null };
  /** pileLabel: the words under his pile (null hides them); count: his real total, when more than are drawn. */
  collector?: Spot & { sheets?: SheetKind[]; pileLabel?: string | null; count?: number | null };
  /** label: "long" the first time ("The Listener: a quantum computer"), then "short". */
  listener?: Spot & { label?: ListenerLabel };
};

export type CastHandle = {
  /**
   * Moves cast members to new spots. They travel (slide, seat), never
   * vanish and reappear. Members left out of `p` stay where they are.
   */
  place(p: Placement, instant?: boolean): void;
  keeper(): KeeperHandle | null;
  listener(): ListenerHandle | null;
  /** The sheets currently on the Collector's stack. */
  sheets(): SheetKind[];
  /** Everything hidden and still, as on a fresh start. */
  reset(): void;
};

type Who = "statement" | "keeper" | "collector" | "listener";
const WHO: Who[] = ["statement", "keeper", "collector", "listener"];
const TRAVEL_MS = 850;

/**
 * The one layer above the scenes where the statement, Keeper, Collector and
 * Listener live, so they travel from scene to scene. This continuity is what
 * makes it a film instead of slides.
 */
export function CastLayer({ ref }: { ref?: Ref<CastHandle> }) {
  const boxes = useRef<Record<Who, HTMLDivElement | null>>({ statement: null, keeper: null, collector: null, listener: null });
  const keeper = useRef<KeeperHandle>(null);
  const listener = useRef<ListenerHandle>(null);
  const [stState, setStState] = useState<StatementState>("open");
  const [sheets, setSheets] = useState<SheetKind[]>([]);
  const [instant, setInstant] = useState(false);
  const [pace, setPace] = useState<"normal" | "slow">("normal");
  const [keeperLabel, setKeeperLabel] = useState<string | null>("The bank");
  const [listenerLabel, setListenerLabel] = useState<ListenerLabel>("short");
  const [pileLabel, setPileLabel] = useState<string | null>(PILE_LOCKED);
  const [count, setCount] = useState<number | null>(null);
  const sheetsRef = useRef<SheetKind[]>([]);
  /** Which members are meant to be visible (a fade may still be running). */
  const vis = useRef<Record<Who, boolean>>({ statement: false, keeper: false, collector: false, listener: false });
  const ready = useRef(false);

  // Once only: StrictMode runs layout effects twice in development, and a
  // second run would hide what the first scene already showed.
  useLayoutEffect(() => {
    if (ready.current) return;
    ready.current = true;
    for (const w of WHO) gsap.set(boxes.current[w], { xPercent: -50, yPercent: -50, left: "50%", top: "50%", autoAlpha: 0, "--s": 1 });
  }, []);

  useImperativeHandle(ref, () => ({
    place(p, inst = false) {
      setInstant(inst);
      const fade = reducedMotion();
      for (const w of WHO) {
        const spot = p[w];
        const el = boxes.current[w];
        if (!spot || !el) continue;
        const vars: gsap.TweenVars = {};
        if (spot.x !== undefined) vars.left = `${spot.x * 100}%`;
        if (spot.y !== undefined) vars.top = `${spot.y * 100}%`;
        // --s lets labels inside keep their size (never under 18px) however the member is scaled.
        if (spot.scale !== undefined) (vars.scale = spot.scale), (vars["--s"] = spot.scale);
        if (spot.rotate !== undefined) vars.rotation = spot.rotate;
        if (spot.show !== undefined) vars.autoAlpha = spot.show ? 1 : 0;
        const hidden = !vis.current[w];
        if (spot.show !== undefined) vis.current[w] = spot.show;
        const keys = Object.keys(vars);
        if (keys.length === 0) continue;
        // Stop only what this placement changes, so a fade-in still running
        // isn't cut off by a move in the same step.
        gsap.killTweensOf(el, keys.filter((k) => !k.startsWith("--")).map((k) => (k === "autoAlpha" ? "autoAlpha,opacity,visibility" : k)).join(","));
        if (inst || hidden || fade) {
          // Appearing from nothing, replaying, or reduced motion: no travel.
          // With reduced motion, a short cross-fade stands in for movement.
          if (fade && !inst && !hidden && (vars.left || vars.top)) {
            gsap.timeline()
              .to(el, { autoAlpha: 0, duration: dur(150) })
              .set(el, { ...vars, autoAlpha: 0 })
              .to(el, { autoAlpha: spot.show === false ? 0 : 1, duration: dur(150) });
          } else if (hidden && !inst && spot.show) {
            gsap.set(el, { ...vars, autoAlpha: 0 });
            gsap.to(el, { autoAlpha: 1, duration: dur(400), ease: "none" });
          } else {
            gsap.set(el, vars);
          }
        } else {
          gsap.to(el, { ...vars, duration: dur(TRAVEL_MS), ease: VAULT });
        }
      }
      if (p.statement?.pace) setPace(p.statement.pace);
      else if (p.statement?.state) setPace("normal");
      if (p.statement?.state) setStState(p.statement.state);
      if (p.keeper && "label" in p.keeper) setKeeperLabel(p.keeper.label ?? null);
      if (p.listener?.label) setListenerLabel(p.listener.label);
      if (p.collector && "pileLabel" in p.collector) setPileLabel(p.collector.pileLabel ?? null);
      if (p.collector && "count" in p.collector) setCount(p.collector.count ?? null);
      if (p.collector?.sheets) {
        sheetsRef.current = p.collector.sheets;
        setSheets(p.collector.sheets);
      }
    },
    keeper: () => keeper.current,
    listener: () => listener.current,
    sheets: () => sheetsRef.current,
    reset() {
      listener.current?.beat(null);
      for (const w of WHO) {
        gsap.killTweensOf(boxes.current[w]);
        gsap.set(boxes.current[w], { autoAlpha: 0, scale: 1, rotation: 0 });
        vis.current[w] = false;
      }
      setInstant(true);
      setStState("open");
      setKeeperLabel("The bank");
      setListenerLabel("short");
      setPileLabel(PILE_LOCKED);
      setCount(null);
      sheetsRef.current = [];
      setSheets([]);
    },
  }));

  const box = (w: Who, child: ReactNode) => (
    <div className="cast__member" data-who={w} ref={(el) => { boxes.current[w] = el; }}>
      {child}
    </div>
  );

  return (
    <div className="cast" aria-hidden={false}>
      {box("collector", <Collector sheets={sheets} instant={instant} pileLabel={pileLabel} count={count ?? undefined} />)}
      {box("keeper", <Keeper ref={keeper} label={keeperLabel} />)}
      {box("listener", <Listener ref={listener} label={listenerLabel} />)}
      {box("statement", <Statement state={stState} instant={instant} pace={pace} />)}
    </div>
  );
}
