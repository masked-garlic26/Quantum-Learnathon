import { useEffect, useMemo, useState } from "react";
import demo from "../../docs/DEMO.md?raw";
import { openChannel, type FilmState, type NotesCommand } from "../film/broadcast";
import { Button } from "../ui/Button";
import { parseScript, sectionFor } from "./script";
import "./notes.css";

const TARGET_SECONDS = 180; // the team presents in three minutes

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * The presenter page, /notes: open it in a second window on the laptop while
 * the projector shows the film. Stays in step through a BroadcastChannel.
 * Keys here: Right / Left move the film, P switches Film and Drive, T resets
 * the timer, J opens the judge questions.
 */
export function Notes() {
  const script = useMemo(() => parseScript(demo), []);
  const [state, setState] = useState<FilmState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [timerFrom, setTimerFrom] = useState<number | null>(null);
  const [judge, setJudge] = useState(false);
  const [channel, setChannel] = useState<BroadcastChannel | null>(null);

  useEffect(() => {
    const ch = openChannel();
    setChannel(ch);
    if (!ch) return;
    ch.onmessage = (ev: MessageEvent<FilmState>) => {
      if (ev.data?.type === "state") setState(ev.data);
    };
    ch.postMessage({ type: "hello" } satisfies NotesCommand);
    return () => ch.close();
  }, []);

  // The timer starts with the film; T resets it to now.
  useEffect(() => {
    if (state?.startedAt === null) setTimerFrom(null);
    else if (state?.startedAt && timerFrom === null) setTimerFrom(state.startedAt);
  }, [state?.startedAt, timerFrom]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  const send = (command: "next" | "back" | "film" | "drive") =>
    channel?.postMessage({ type: "command", command } satisfies NotesCommand);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") send("next");
      else if (e.key === "ArrowLeft" || e.key === "PageUp") send("back");
      else if (e.key === "p" || e.key === "P") send(state?.mode === "film" ? "drive" : "film");
      else if (e.key === "t" || e.key === "T") setTimerFrom(Date.now());
      else if (e.key === "j" || e.key === "J") setJudge((j) => !j);
      else if (e.key === "Escape") setJudge(false);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const section = state ? sectionFor(script, state.sceneId, state.mark) : undefined;
  const elapsed = timerFrom ? (now - timerFrom) / 1000 : 0;
  const lastStep = state ? state.step >= state.steps - 1 : false;

  let nextThing = "Open the film in the other window.";
  if (state) {
    if (state.sceneId === "landing") nextThing = "Click Show me (it plays itself) or I'll drive (you press Right).";
    else if (state.sceneId === "bridge") nextThing = "Click Check my systems, or press Right.";
    else if (state.mode === "film") nextThing = "Film is playing by itself. Press P to take over.";
    else if (lastStep && state.mark === 8) nextThing = "End of the demo. Print the report, or R to reset.";
    else if (state.sceneId === "bank")
      nextThing = [
        "Click Check every lock (or press Right).",
        "Click Relock what's safe to change. It relocks all three, the website last.",
        "Relocking. The website goes next, by itself.",
        "Let them watch the wire turn sage. Then click See the result.",
        "Press Right for the end screen.",
      ][state.step] ?? "Press Right for the next step.";
    else if (lastStep) nextThing = "Press Right for the next scene.";
    else nextThing = "Press Right for the next step.";
  }

  return (
    <main className="notes">
      <header className="notes__top">
        <div className="notes__where">
          {state ? (
            <>
              <span>{section?.title ?? state.sceneId}</span>
              <span className="secondary">
                {" "}· step {state.step + 1} of {state.steps} · {state.mode === "film" ? "Film" : "Drive"}
              </span>
            </>
          ) : (
            <span className="secondary">Waiting for the film…</span>
          )}
        </div>
        <div className={"notes__timer mono" + (elapsed > TARGET_SECONDS ? " risk" : "")} aria-label="Time since the film started">
          {mmss(elapsed)}
          <span className="secondary notes__target"> / {mmss(TARGET_SECONDS)}</span>
        </div>
      </header>

      {section?.question && <p className="notes__question">{section.question}</p>}

      <ol className="notes__lines">
        {section?.lines.map((line, i) => (
          <li key={i} className={"notes__line" + (state && i === Math.min(state.step, section.lines.length - 1) ? " notes__line--now" : "")}>
            {line}
          </li>
        ))}
      </ol>

      <footer className="notes__bottom">
        <p className="notes__next">
          <span className="secondary">Next: </span>
          {nextThing}
        </p>
        <div className="notes__actions">
          <Button onClick={() => send("back")}>Back</Button>
          <Button main onClick={() => send("next")}>Next</Button>
          <Button onClick={() => setJudge(true)}>Judge questions</Button>
        </div>
      </footer>

      <aside className={"deeper" + (judge ? " deeper--open" : "")} aria-hidden={!judge} aria-label="Judge questions">
        <Button quiet className="deeper__close" onClick={() => setJudge(false)}>Close</Button>
        <h2>Judge questions</h2>
        {script.judge.map((j) => (
          <div key={j.q} className="notes__qa">
            <p className="notes__q">{j.q}</p>
            <p>{j.a}</p>
          </div>
        ))}
      </aside>
    </main>
  );
}
