import { useEffect, useRef, useState, type ReactNode } from "react";
import { reducedMotion } from "../../ui/motion";
import { createStage, WebGLUnavailable, type Stage, type StageOptions } from "./stage";
import { LEVEL_NAME, sharedQuality } from "./quality";
import "./bloom";
import "./stage3d.css";

/**
 * V11 1.2: mounts a shared stage in a div and hands it to the scene's build
 * function. If WebGL fails (or build throws), it shows `fallback` instead:
 * the scene's current 2D view. The stage is disposed on unmount.
 *
 *   <Stage3D build={(stage) => mySceneController(stage)} onReady={(c) => (ref.current = c)} fallback={<Scene2D />} />
 */
export function Stage3D<C>({
  build,
  onReady,
  fallback,
  className,
  options,
}: {
  build: (stage: Stage) => C;
  onReady?: (controller: C | null, stage: Stage | null) => void;
  fallback: ReactNode;
  className?: string;
  options?: Omit<StageOptions, "host">;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let stage: Stage | null = null;
    try {
      stage = createStage({ host: el, reduced: reducedMotion(), ...options });
      const c = build(stage);
      onReady?.(c, stage);
      (window as { __relockStage?: Stage }).__relockStage = stage;
    } catch (e) {
      if (!(e instanceof WebGLUnavailable)) console.error(e);
      stage?.dispose();
      stage = null;
      onReady?.(null, null);
      setFailed(true);
      return;
    }
    return () => {
      onReady?.(null, null);
      stage?.dispose();
    };
    // build once per mount: scenes drive the controller, not props
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) return <>{fallback}</>;
  return <div ref={host} className={["stage3d-host", className].filter(Boolean).join(" ")} />;
}

/** The Q key cycles quality (auto, high, low) everywhere. A small badge shows the change. */
export function installQualityKey() {
  if (typeof window === "undefined" || (window as { __relockQ?: boolean }).__relockQ) return;
  (window as { __relockQ?: boolean }).__relockQ = true;
  window.addEventListener("keydown", (e) => {
    if (e.key !== "q" && e.key !== "Q") return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    const mode = sharedQuality.toggle();
    let badge = document.querySelector<HTMLDivElement>(".stage3d-qbadge");
    if (!badge) {
      badge = document.createElement("div");
      badge.className = "stage3d-qbadge";
      document.body.appendChild(badge);
    }
    badge.textContent = `Quality: ${mode === "auto" ? "Auto" : LEVEL_NAME[sharedQuality.level]}`;
    badge.classList.add("on");
    clearTimeout(Number(badge.dataset.t));
    badge.dataset.t = String(window.setTimeout(() => badge!.classList.remove("on"), 1400));
  });
}
installQualityKey();
