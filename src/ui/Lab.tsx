import { useState } from "react";
import { CastLab } from "../cast/CastLab";
import { SoundLab } from "../sound/SoundLab";
import { Button } from "./Button";
import { Caption } from "./Caption";
import { SceneMarks, TopRight } from "./Chrome";
import { Fader } from "./Fader";
import { GoDeeper } from "./GoDeeper";
import { GrainLayer } from "./Grain";
import "./lab.css";

/**
 * Step 1.1 test page (/lab): every building block from section 5 in one place.
 * Development only; not part of the film.
 */
export function Lab() {
  const [noise, setNoise] = useState(0.3);
  const [deeper, setDeeper] = useState(false);
  const [takeaway, setTakeaway] = useState(false);
  const [scene, setScene] = useState(3);
  const [mode, setMode] = useState<"film" | "drive">("drive");
  const [sound, setSound] = useState(true);
  const [pressed, setPressed] = useState("nothing yet");

  const swatches: [string, string, string][] = [
    ["--bg", "#D9D8D4", "Page"],
    ["--panel", "#C6C4BF", "Stone"],
    ["--raised", "#E4E3DF", "Paper"],
    ["--line", "#AFADA8", "Hairline"],
    ["--text", "#2B2B2A", "Graphite"],
    ["--text-2", "#4A4947", "Slate"],
    ["--risk", "#863822", "Rust: at risk"],
    ["--safe", "#3F5239", "Sage: safe"],
  ];

  return (
    <div className="lab">
      <header className="lab__section">
        <h1 className="headline">How do you lock something so anyone can close it, but only you can open it?</h1>
        <p className="caption-text secondary lab__note">
          Test page for step 1.1. Headline 56, caption 28, smallest text 18. Everything scales down to 1366 wide.
        </p>
      </header>

      <section className="lab__section">
        <h2 className="lab__h">Colour</h2>
        <div className="lab__swatches">
          {swatches.map(([v, hex, name]) => (
            <div key={v} className="lab__swatch">
              <div className="lab__chip" style={{ background: `var(${v})` }} />
              <div>{name}</div>
              <div className="mono secondary">{hex}</div>
            </div>
          ))}
        </div>
        <div className="lab__row lab__states">
          <span className="state state--risk">At risk</span>
          <span className="state state--safe">Relocked</span>
          <span className="state state--team">Needs your team</span>
          <span className="state state--none">No weak lock found</span>
        </div>
        <div className="lab__row lab__panel">
          <span>Graphite on stone</span>
          <span className="secondary">Slate on stone</span>
          <span className="risk">Rust on stone</span>
          <span className="safe">Sage on stone</span>
        </div>
      </section>

      <section className="lab__section">
        <h2 className="lab__h">Type</h2>
        <p className="huge">RSA has a beat. Lattices don't.</p>
        <p className="takeaway lab__gap">Multiplying primes is easy. Undoing it isn't.</p>
        <p className="caption-text lab__gap">Keep multiplying by 12. Each time, keep what's left after dividing by 55.</p>
        <p className="mono caption-text lab__gap">
          N = 55 · e = 3 · d = 27 · 9³ mod 55 = 14 · 12, 34, 23, 1
        </p>
        <p className="lab__gap secondary">Smallest text anywhere: 18px, in slate. Never faded with opacity.</p>
      </section>

      <section className="lab__section">
        <h2 className="lab__h">Grain</h2>
        <div className="lab__row lab__grain">
          <div className="lab__sheet">
            <div className="lab__sheet-title">At risk</div>
            <div className="mono secondary">smooth and bare</div>
          </div>
          <div className="lab__sheet grained">
            <div className="lab__sheet-title">Relocked</div>
            <div className="mono secondary">fine grain, 12%</div>
          </div>
          <div className="lab__sheet lab__sheet--live">
            <div className="lab__sheet-title">Scene 5 secret</div>
            <div className="mono secondary">grain {Math.round(noise * 35)}%</div>
            <GrainLayer amount={noise * 0.35} />
          </div>
          <div className="lab__sheet lab__sheet--team hatch">
            <div className="lab__sheet-title">Needs your team</div>
            <div className="mono secondary">diagonal hatch</div>
          </div>
        </div>
      </section>

      <CastLab />
      <SoundLab />

      <section className="lab__section">
        <h2 className="lab__h">Slider</h2>
        <div className="lab__fader">
          <Fader
            label="Noise"
            value={noise}
            onChange={setNoise}
            ticks={21}
            zones={[
              { from: 0, label: "no noise" },
              { from: 0.15, label: "just right" },
              { from: 0.7, label: "too much" },
            ]}
          />
        </div>
        <p className="secondary">
          Drag it, or Tab to it and use the arrow keys. A click never leaves it focused.
        </p>
      </section>

      <section className="lab__section">
        <h2 className="lab__h">Buttons</h2>
        <div className="lab__row">
          <Button main onClick={() => setPressed("Show me")}>Show me</Button>
          <Button onClick={() => setPressed("Listen")}>Listen</Button>
          <Button disabled>Relocking…</Button>
          <Button quiet onClick={() => setPressed("I'll drive")}>I'll drive</Button>
        </div>
        <p className="secondary">Last pressed: {pressed}</p>
      </section>

      <section className="lab__section">
        <h2 className="lab__h">Stage: caption, Go deeper, scene marks, toggles</h2>
        <div className="lab__row">
          <Button onClick={() => setTakeaway((t) => !t)}>{takeaway ? "Show caption" : "Show takeaway"}</Button>
          <Button onClick={() => setScene((s) => (s % 7) + 1)}>Next scene mark</Button>
        </div>
      </section>

      <div className="lab__stage">
        <TopRight mode={mode} onMode={setMode} soundOn={sound} onSound={setSound} />
        <h1 className="headline">How does a quantum computer find the secret primes?</h1>
        {takeaway ? (
          <Caption takeaway text="A little noise stops the equation solver, but not the Keeper." sub="This toy can be broken by guessing. Full-size ML-KEM rests on Module-LWE: well studied, not proven." />
        ) : (
          <Caption text="It sounds random. But there's a rhythm inside." />
        )}
        <GoDeeper open={deeper} onOpenChange={setDeeper} title="Go deeper">
          <p>
            The Listener puts every step into <strong>superposition</strong>, then uses{" "}
            <strong>interference</strong>, in a step called the <strong>Quantum Fourier Transform</strong>.
            Wrong answers cancel out and the rhythm stands out. It doesn't try every answer and pick one.
          </p>
        </GoDeeper>
        <SceneMarks current={scene} />
      </div>
    </div>
  );
}
