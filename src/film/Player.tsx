import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CastLayer, type CastHandle } from "../cast/CastLayer";
import { setMuted, unlockAudio } from "../sound/audio";
import { Caption } from "../ui/Caption";
import { SceneMarks, TopRight } from "../ui/Chrome";
import { GoDeeper } from "../ui/GoDeeper";
import { TeachCard } from "../teach/TeachCard";
import { openChannel, type FilmState, type NotesCommand } from "./broadcast";
import { back, enter, jumpToMark, next, perform, type Cursor } from "./cursor";
import { resetStory, useStory } from "./story";
import { words, type Mode, type SceneDef } from "./types";
import "./player.css";

type Props = {
  scenes: SceneDef[];
  /** ?loop: replay the film forever, for an unattended stall. */
  loop?: boolean;
};

/** Is this element one of the controls a person can touch? */
const isControl = (el: Element | null) => !!el?.closest("button, [role=slider], a, input, select, textarea");

/**
 * The film player. One list of scenes; each scene a list of steps.
 * Film mode runs a step, waits its duration, runs the next. Drive mode runs a
 * step and waits for a key. Both walk the same beats.
 */
export function Player({ scenes, loop = false }: Props) {
  const [cursor, setCursor] = useState<Cursor>(() => enter(0));
  const [mode, setMode] = useState<Mode>(loop ? "film" : "drive");
  const [muted, setMutedState] = useState(false);
  const [deeper, setDeeper] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const story = useStory();
  const view = useRef<unknown>(null);
  const cast = useRef<CastHandle>(null);

  const getCast = useCallback(() => cast.current, []);
  const scene = scenes[cursor.scene];
  const step = scene.steps[cursor.step];
  const onLanding = scene.mark === null;

  // Latest values for event handlers that outlive a render.
  const live = useRef({ cursor, mode, onLanding });
  live.current = { cursor, mode, onLanding };

  // ---- moving through the film -------------------------------------------

  const goNext = useCallback((film = false) => {
    const n = next(live.current.cursor, scenes, film);
    if (n) {
      setCursor(n);
      if (live.current.onLanding) setStartedAt(Date.now());
    } else if (loop) {
      setCursor(enter(0)); // back to the landing page; it starts again by itself
      setStartedAt(null);
    }
  }, [scenes, loop]);

  /** For in-scene buttons: never passes a click event as the Film flag. */
  const goNextDrive = useCallback(() => goNext(false), [goNext]);

  const goBack = useCallback(() => {
    const b = back(live.current.cursor, scenes);
    if (b) setCursor(b);
  }, [scenes]);

  const begin = useCallback(
    (m: Mode) => {
      unlockAudio();
      // Film mode always tells the story with the bank's own 5 and 11.
      if (m === "film") resetStory();
      setMode(m);
      setStartedAt(Date.now());
      setCursor(enter(1));
    },
    [],
  );

  const reset = useCallback(() => {
    setDeeper(false);
    setMode(loop ? "film" : "drive");
    setStartedAt(null);
    resetStory();
    setCursor(enter(0));
    // The bank goes back to its weak locks too (it is fine if it isn't running).
    fetch("/api/reset", { method: "POST" }).catch(() => {});
  }, [loop]);

  const jump = useCallback(
    (mark: number) => {
      const j = jumpToMark(mark, scenes, live.current.mode === "film");
      if (j) setCursor(j);
    },
    [scenes],
  );

  // Carry out each move on the mounted scene: start(), then the step.
  // Once per move: StrictMode runs effects twice in development (section 12).
  const performed = useRef(0);
  useLayoutEffect(() => {
    if (!cast.current || performed.current === cursor.n) return;
    performed.current = cursor.n;
    perform(cursor, scene, view.current, cast.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor.n]);

  // Go deeper closes when the scene changes.
  useEffect(() => setDeeper(false), [cursor.scene]);

  // Film mode: wait the step's duration, then the next step.
  useEffect(() => {
    if (mode !== "film") return;
    const t = window.setTimeout(() => goNext(true), step.seconds * 1000);
    return () => window.clearTimeout(t);
  }, [cursor.n, mode, step.seconds, goNext]);

  // ---- keys ---------------------------------------------------------------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as Element | null;
      if (t?.closest("input, textarea, select, [role=slider]")) return; // a focused control keeps its own keys
      unlockAudio();
      const k = e.key;
      const takeOver = () => setMode("drive"); // touching any control in Film mode hands over

      if (k === "ArrowRight" || k === "PageDown") {
        e.preventDefault();
        if (live.current.mode === "film" && !live.current.onLanding) takeOver();
        goNext();
      } else if (k === "ArrowLeft" || k === "PageUp") {
        e.preventDefault();
        if (live.current.mode === "film") takeOver();
        goBack();
      } else if (/^[1-8]$/.test(k)) {
        const j = jumpToMark(Number(k), scenes, live.current.mode === "film"); // in Film, land past the Drive-only lesson cards
        if (j) {
          if (live.current.onLanding) setStartedAt(Date.now());
          setCursor(j);
        }
      } else if (k === "p" || k === "P") {
        if (live.current.onLanding) begin("film");
        else setMode((m) => (m === "film" ? "drive" : "film"));
      } else if (k === "m" || k === "M") {
        setMutedState((m) => !m);
      } else if (k === "r" || k === "R") {
        reset();
      } else if (k === "Escape") {
        setDeeper(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scenes, goNext, goBack, begin, reset]);

  useEffect(() => setMuted(muted), [muted]);

  // ---- presenter page -----------------------------------------------------

  const channel = useRef<BroadcastChannel | null>(null);
  const lastState = useRef<FilmState | null>(null);
  useEffect(() => {
    channel.current = openChannel();
    const ch = channel.current;
    if (!ch) return;
    ch.onmessage = (ev: MessageEvent<NotesCommand>) => {
      if (ev.data?.type === "hello") {
        if (lastState.current) ch.postMessage(lastState.current);
        return;
      }
      if (ev.data?.type !== "command") return;
      if (ev.data.command === "next") goNext(false);
      if (ev.data.command === "back") goBack();
      if (ev.data.command === "film" || ev.data.command === "drive") setMode(ev.data.command);
    };
    return () => ch.close();
  }, [goNext, goBack]);

  useEffect(() => {
    const msg: FilmState = {
      type: "state",
      sceneId: scene.id,
      mark: scene.mark,
      step: cursor.step,
      steps: scene.steps.length,
      mode,
      caption: words(step.caption, story),
      startedAt,
    };
    lastState.current = msg;
    channel.current?.postMessage(msg);
    // V11: the headless walker (scripts/walk3d.mjs) reads where the film is.
    (window as { __relockFilm?: FilmState }).__relockFilm = msg;
  }, [cursor.n, mode, startedAt, scene, step, cursor.step, story]);

  // ---- layout -------------------------------------------------------------

  const handOver = (target: Element) => {
    if (mode === "film" && !onLanding && isControl(target) && !target.closest(".top-right")) setMode("drive");
  };

  const full = scene.layout === "full";
  const View = scene.View;

  return (
    <div
      className="film"
      // Touching any control in Film mode hands over to Drive. Pointer presses
      // catch slider drags; clicks catch buttons pressed with the keyboard.
      onPointerDownCapture={(e) => handOver(e.target as Element)}
      onClickCapture={(e) => handOver(e.target as Element)}
    >
      {!full && scene.question && (
        <div className={"film__head" + (step.bare || step.huge ? " film__head--gone" : "")} key={scene.id}>
          <h1 className="headline">{scene.question}</h1>
          {scene.smallPrint && <p className="film__small">{scene.smallPrint}</p>}
        </div>
      )}
      {full && scene.smallPrint && <p className="film__small film__small--full">{scene.smallPrint}</p>}

      <div className={"film__view" + (full ? " film__view--full" : "")}>
        <View key={scene.id} ref={view} next={goNextDrive} begin={begin} mode={mode} cast={getCast} jump={jump} />
      </div>

      <CastLayer ref={cast} />

      {step.teach && (
        <div className={"film__teach" + (full ? " film__teach--full" : "")} key={`teach-${cursor.scene}-${cursor.step}`}>
          <TeachCard lesson={step.teach(story)} part={step.teachPart ?? 1} />
        </div>
      )}

      {step.caption && <Caption text={words(step.caption, story)!} takeaway={step.takeaway} huge={step.huge} sub={words(step.sub, story) ?? undefined} />}

      {scene.deeper && (
        <GoDeeper open={deeper} onOpenChange={setDeeper}>
          {scene.deeper}
        </GoDeeper>
      )}

      {scene.mark !== null && (
        <>
          <SceneMarks current={scene.mark} />
          <TopRight mode={mode} onMode={setMode} soundOn={!muted} onSound={(on) => setMutedState(!on)} />
        </>
      )}
    </div>
  );
}
