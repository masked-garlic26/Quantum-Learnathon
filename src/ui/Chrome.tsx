import { Button } from "./Button";

/** Bottom right: eight short hairlines, the current scene thicker and darker. */
export function SceneMarks({ current, total = 8 }: { current: number; total?: number }) {
  return (
    <div className="scene-marks" aria-label={`Scene ${current} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={"scene-mark" + (i + 1 === current ? " scene-mark--current" : "")} />
      ))}
    </div>
  );
}

type TopRightProps = {
  mode: "film" | "drive";
  onMode: (m: "film" | "drive") => void;
  soundOn: boolean;
  onSound: (on: boolean) => void;
};

/** Top right, small: Film or Drive, and Sound on/off. */
export function TopRight({ mode, onMode, soundOn, onSound }: TopRightProps) {
  return (
    <div className="top-right">
      <Button plain className="toggle" aria-pressed={mode === "film"} onClick={() => onMode("film")}>
        Film
      </Button>
      <Button plain className="toggle" aria-pressed={mode === "drive"} onClick={() => onMode("drive")}>
        Drive
      </Button>
      <Button plain className="toggle" aria-pressed={soundOn} onClick={() => onSound(!soundOn)}>
        {soundOn ? "Sound on" : "Sound off"}
      </Button>
    </div>
  );
}
