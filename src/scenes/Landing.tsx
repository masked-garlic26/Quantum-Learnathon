import { useImperativeHandle } from "react";
import { unlockAudio } from "../sound/audio";
import { Button } from "../ui/Button";
import type { ViewProps } from "../film/types";
import "./landing.css";
import { Stage3D } from "../stage3d/core/Stage3D";
import { use3D } from "../stage3d/flags";
import { buildLanding } from "../stage3d/scenes/landing/padlockField";

export type LandingHandle = Record<string, never>;

/**
 * Landing: nearly empty. Relock top left, large; the pitch line under it.
 * The open statement (from the cast layer) lies just right of centre, as if
 * left on a desk. Main button: Show me. Quiet text link: I'll drive.
 */
export function Landing({ ref, begin }: ViewProps<LandingHandle>) {
  useImperativeHandle(ref, () => ({}));
  const start = (mode: "film" | "drive") => {
    unlockAudio(); // sound starts with the first click
    begin(mode);
  };

  const in3D = use3D("landing");
  return (
    <>
    {in3D && <Stage3D build={buildLanding} fallback={null} className="landing__stage" />}
    <div className={in3D ? "landing landing--3d" : "landing"}>
      <h1 className="huge landing__name">Relock</h1>
      <p className="takeaway landing__pitch">
        Quantum computers will break your encryption. See how, then relock it.
      </p>
      <div className="landing__actions">
        <Button main onClick={() => start("film")}>Show me</Button>
        <Button quiet onClick={() => start("drive")}>I'll drive</Button>
      </div>
    </div>
    </>
  );
}
