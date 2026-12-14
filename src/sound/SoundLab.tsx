import { useState } from "react";
import { Button } from "../ui/Button";
import { unlockAudio, setMuted, isMuted } from "./audio";
import { cue, type Cue } from "./cues";
import { noteFor } from "./recipes";

const CUES: { name: Cue; label: string; detail?: object }[] = [
  { name: "clunk", label: "Clunk" },
  { name: "release", label: "Release" },
  { name: "pluck", label: "Pluck 12", detail: { value: 12 } },
  { name: "beat", label: "Beat 12, 34, 23, 1", detail: { values: [12, 34, 23, 1] } },
  { name: "static", label: "Static" },
  { name: "thud", label: "Thud" },
  { name: "paper", label: "Paper" },
  { name: "hum", label: "Hum" },
  { name: "beat", label: "Beat, left speaker", detail: { values: [12, 34, 23, 1], pan: -1 } },
  { name: "static", label: "Static, right speaker", detail: { pan: 1 } },
];

/** /lab section for step 5.1: hear every cue. */
export function SoundLab() {
  const [muted, setM] = useState(isMuted());
  return (
    <section className="lab__section">
      <h2 className="lab__h">Sound</h2>
      <div className="lab__row">
        {CUES.map((c) => (
          <Button
            key={c.label}
            onClick={() => {
              unlockAudio();
              cue(c.name, c.detail);
            }}
          >
            {c.label}
          </Button>
        ))}
        <Button
          quiet
          onClick={() => {
            setMuted(!muted);
            setM(!muted);
          }}
        >
          {muted ? "Sound off" : "Sound on"}
        </Button>
      </div>
      <p className="secondary mono">
        Notes for the remainders 12, 34, 23, 1: {[12, 34, 23, 1].map((v) => `${noteFor(v).toFixed(1)} Hz`).join(" · ")}
      </p>
    </section>
  );
}
