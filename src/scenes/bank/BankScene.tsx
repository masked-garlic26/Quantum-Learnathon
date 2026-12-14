import { Suspense, lazy, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { SheetKind } from "../../cast/Collector";
import { Tap } from "../../cast/Tap";
import { cue } from "../../sound/cues";
import { Button } from "../../ui/Button";
import type { ViewProps } from "../../film/types";
import { ROWS } from "../../core/scan.mjs";
import { NO_COUNTS, countKey, getScan, getStatus, kb, listen, postRelock, postReset, type Counts, type Item, type RelockResult, type Visit } from "./api";
import { CollectorDashboard } from "./CollectorDashboard";
import { DropZone } from "./DropZone";
import { RelockStory, type Story } from "./RelockStory";
import { SidePanel } from "./SidePanel";
import { downloadCbom, printReport } from "../../report/report";
import { clearMigrations, getMigrations, recordMigration, recordWireAfter } from "../../report/migrations";
import { Bank2D, type RoomTone } from "./Bank2D";
import { reducedMotion } from "../../ui/motion";
import "./bank.css";

const Bank3D = lazy(() => import("./Bank3D"));

export type BankSceneHandle = {
  /**
   * Start: back to the weak bank, the wire running, nothing scanned.
   * keepCopies (Back within the scene): the Collector keeps what he already
   * copied, because copies already taken don't go away.
   */
  reset(keepCopies?: boolean): void;
  /** Check every lock: rows appear one by one, each turning rust or sage. */
  scan(instant: boolean): void;
  /** Relock the files: statements, then the November backup. */
  relockFiles(instant: boolean): void;
  /** Relock the website connection, last. The wire shows it. */
  relockWebsite(instant: boolean): void;
  /** The result: what's left gets "Needs your team". */
  result(instant: boolean): void;
  /** The end screen. */
  end(instant: boolean): void;
  /** Film: open the Collector's dashboard for a few seconds, once the first sheets have arrived. */
  peek(instant: boolean): void;
};

/** Where things sit, as shares of the whole screen (the bank owns the page). */
export const S7 = {
  wireY: 0.16,
  wireFrom: 0.21,
  wireTo: 0.84,
  keeperX: 0.885,
  keeperScale: 0.55,
  collectorX: 0.3,
  collectorY: 0.235,
} as const;

/** The Collector is drawn smaller on short screens (1366 by 768 and below), so all eleven rows fit. */
export const s7CollectorScale = () => (typeof window !== "undefined" && window.innerHeight < 900 ? 0.75 : 1);

/** Before the scan: every row, greyed, with what it is. */
const UNCHECKED = ROWS.map((r) => ({ id: r.id, name: r.name, what: r.what.split(": ").slice(1).join(": ") }));
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

/** One sheet's trip along the wire, and when its copy drops (at the middle). */
const TRAVEL_MS = 1600;
const STACK_MAX = 24;

type Phase = "idle" | "scanning" | "scanned" | "relocking" | "relocked" | "result" | "end";

const SCENE_MARK: Record<string, number> = { lock: 1, collector: 2, listener: 3, grid: 4, noise: 5 };

/**
 * Scene 7: the sample bank, really running on this laptop. The wire shows
 * every real visit; its colour comes only from the wiretap. The list is the
 * scanner's, and every change of state comes from scanning again.
 */
export function BankScene({ ref, next, mode, cast, jump }: ViewProps<BankSceneHandle>) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [items, setItems] = useState<Item[]>([]);
  const [shown, setShown] = useState(0);
  const [relocked, setRelocked] = useState<Record<string, boolean>>({});
  const [extra, setExtra] = useState<Item[]>([]);
  const [open, setOpen] = useState<Item | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sheets, setSheets] = useState<(Visit & { seen: number })[]>([]);
  const [counts, setCounts] = useState<Counts>(NO_COUNTS);
  const [still, setStill] = useState(true);
  const [latest, setLatest] = useState<Visit | null>(null);
  const [story, setStory] = useState<Story | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [dash, setDash] = useState(false);
  // The cast draws above the scene, so the open Collector panel can't cover his figure: hide it while the panel is open.
  useEffect(() => {
    document.documentElement.classList.toggle("s7-dash-open", dash);
    return () => document.documentElement.classList.remove("s7-dash-open");
  }, [dash]);
  const lastOld = useRef<number | null>(null);
  const waitingNew = useRef<((g: number) => void) | null>(null);

  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timers = useRef<number[]>([]);
  const stack = useRef<SheetKind[]>([]);
  const alive = useRef(true);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(() => alive.current && fn(), ms));
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  /**
   * Bank operations run one after another, in the order the film asks for them.
   * Each reset starts a new generation: operations from an older one are
   * skipped, and a reset waits for any request still in flight, so a late
   * relock can never land on the bank after it was reset.
   */
  const gen = useRef(0);
  const enqueue = (op: (ok: () => boolean) => Promise<unknown>) => {
    const g = gen.current;
    const ok = () => alive.current && g === gen.current;
    queue.current = queue.current
      .then(() => (ok() ? op(ok) : undefined))
      .catch((e: Error) => ok() && setProblem(e.message));
  };

  // ---- the wire: real visits from the wiretap, while this screen is open ----
  useEffect(() => {
    alive.current = true;
    getStatus()
      .then((s) => {
        if (!alive.current) return;
        if (!s.ok) setProblem(s.problem);
      })
      .catch((e: Error) => alive.current && setProblem(e.message));
    const stop = listen(
      (v) => {
        if (!alive.current) return;
        const seen = performance.now();
        setSheets((s) => [...s.filter((x) => seen - x.seen < TRAVEL_MS + 100), { ...v, seen }]);
        setLatest(v);
        // The wiretap's proof for the website relock: the last old group, then the first new one.
        if (countKey(v.group) === "hybrid") waitingNew.current?.(v.group);
        else lastOld.current = v.group;
        // As it passes the middle, a copy drops onto the Collector's stack.
        window.setTimeout(() => {
          if (!alive.current) return;
          const k = countKey(v.group);
          const fresh = k === "hybrid";
          setCounts((c) => ({ ...c, [k]: c[k] + 1 }));
          if (stack.current.length < STACK_MAX) {
            stack.current = [...stack.current, fresh ? "lattice" : "old"];
            cast()?.place({ collector: { sheets: stack.current } });
          }
        }, TRAVEL_MS / 2);
      },
      () => alive.current && setProblem((p) => p ?? "The wiretap stopped. Restart Relock to see the live wire again."),
    );
    // Closing the stream on leaving also stops the visitors (section 12).
    return () => {
      alive.current = false;
      stop();
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sheets leave the wire once they reach the Keeper.
  useEffect(() => {
    if (!sheets.length) return;
    const t = window.setTimeout(() => setSheets((s) => s.filter((x) => performance.now() - x.seen < TRAVEL_MS + 100)), TRAVEL_MS + 150);
    return () => window.clearTimeout(t);
  }, [sheets]);

  const markRelocked = (group: string, instant: boolean) => {
    const id = group === "statements" ? "statements" : group.startsWith("backup") ? "backup" : "website";
    setRelocked((r) => ({ ...r, [id]: true }));
    if (!instant) cue("clunk");
  };

  /** The latest scan's time, for the report. */
  const scanAt = useRef<string | undefined>(undefined);
  const relockGroup = (group: string, instant: boolean, ok: () => boolean, wireBefore?: number | null) =>
    postRelock(group).then((r) => {
      if (!ok()) return null;
      recordMigration(group, r.at, r.results, wireBefore); // the report's before → after comes from this record
      scanAt.current = r.at;
      setItems(r.items); // the new state comes from the scanner, not from the button
      setShown(r.items.length); // skipping ahead finishes the row-by-row reveal
      markRelocked(group, instant);
      return r.results;
    });

  useImperativeHandle(ref, () => ({
    reset(keepCopies) {
      clearTimers();
      setStill(true);
      setPhase("idle");
      setItems([]);
      setShown(0);
      setRelocked({});
      clearMigrations();
      setOpen(null);
      setStory(null);
      setSaid(null);
      setDash(false);
      waitingNew.current = null;
      if (!keepCopies) {
        setCounts(NO_COUNTS);
        stack.current = [];
      }
      gen.current++;
      enqueue((ok) => postReset().then(() => ok() && setProblem(null)));
    },
    scan(instant) {
      setStill(instant);
      setPhase("scanning");
      enqueue((ok) =>
        getScan().then((s) => {
          if (!ok()) return;
          scanAt.current = s.at;
          setItems(s.items);
          const weak = s.items.filter((i) => i.state === "weak");
          const now = weak.filter((i) => i.fix === "relock").length;
          setSaid(`Found ${weak.length} weak locks. ${now} can be changed safely now. ${weak.length - now} need your team.`);
          if (instant) {
            setShown(s.items.length);
            setPhase("scanned");
            return;
          }
          // Rows appear one by one over about 4 seconds.
          setShown(0);
          s.items.forEach((_, i) => later(120 + i * 360, () => setShown(i + 1)));
          // Only if nothing has moved on meanwhile: a late timer must never undo a later step.
          later(120 + s.items.length * 360 + 200, () => setPhase((p) => (p === "scanning" ? "scanned" : p)));
        }),
      );
    },
    relockFiles(instant) {
      setStill(instant);
      setPhase("relocking");
      setOpen(null);
      setSaid(null);
      enqueue(async (ok) => {
        const results = await relockGroup("statements", instant, ok);
        if (!ok() || !results) return;
        // One statement in full, then the other five and the backup quickly.
        setStory({ kind: "files", results, backup: null, instant });
        if (!instant) await new Promise((r) => window.setTimeout(r, 5300));
        if (!ok()) return;
        const backup = await relockGroup("backup/backup-november.json", instant, ok);
        if (!ok() || !backup) return;
        setStory({ kind: "files", results, backup: backup[0], instant: true });
        // In Drive, one press relocks everything: the website goes last.
        if (!instant && modeRef.current === "drive") later(2600, next);
      });
    },
    relockWebsite(instant) {
      setStill(instant);
      setPhase("relocking");
      setSaid(null);
      enqueue(async (ok) => {
        const before = lastOld.current;
        const r = await relockGroup("website/settings.json", instant, ok, before);
        if (!ok() || !r) return;
        setStory({ kind: "website", result: r[0], before, after: null, instant });
        // The proof comes off the wire: the first visit the wiretap reads with the new group.
        const line = "Relock changed the website's lock. New visits now arrive sage. His old copies are still readable.";
        waitingNew.current = (g) => {
          waitingNew.current = null;
          recordWireAfter(g); // the report's "as observed on the wire"
          setStory((st) => (st?.kind === "website" ? { ...st, after: g } : st));
          if (instant) return setSaid(line);
          // The proof stays up for 5 s, then the one line says what happened.
          later(5000, () => {
            setStory((st) => (st?.kind === "website" ? null : st));
            setSaid(line);
          });
          // Film: then open his copies once more, so new ones are seen arriving sage beside the old rust ones.
          if (modeRef.current === "film") {
            later(5200, () => setDash(true));
            later(10600, () => setDash(false));
          }
        };
        setPhase("relocked");
      });
    },
    peek(instant) {
      if (instant || modeRef.current !== "film") return; // in Drive it stays closed unless clicked
      later(4000, () => setDash(true));
      later(9500, () => setDash(false));
    },
    result(instant) {
      setStill(instant);
      enqueue(async (ok) => {
        if (!ok()) return;
        setStory(null);
        setSaid(null);
        setDash(false);
        setPhase("result");
      });
    },
    end(instant) {
      setStill(instant);
      setOpen(null);
      setDash(false);
      enqueue(async (ok) => {
        if (ok()) setPhase("end");
      });
    },
  }));

  const scanned = phase !== "idle" && phase !== "scanning";
  const label = phase === "idle" ? "Check every lock" : phase === "scanned" ? "Relock what's safe to change" : phase === "relocked" ? "See the result" : null;
  // E8: counted from the scan, never typed in.
  const nRelocked = items.filter((i) => relocked[i.id] && i.state === "pq").length;
  const nTeam = items.filter((i) => i.state === "weak").length;
  const nFine = items.filter((i) => !relocked[i.id] && i.state !== "weak").length;
  const showResult = phase === "result" || phase === "end";
  const wire = `${S7.wireY * 100}vh`;
  // V9 1.8: one padlock per room, in row order, from the real scan.
  const tones = useMemo<RoomTone[]>(
    () =>
      UNCHECKED.map((u, n) => {
        const it = n < shown ? items.find((x) => x.id === u.id) : undefined;
        if (!it) return "unchecked";
        const re = relocked[it.id] && it.state === "pq";
        return re || it.state === "pq" ? "safe" : it.state === "weak" ? "risk" : "none";
      }),
    [items, shown, relocked],
  );
  const toneWords = { unchecked: "not checked", risk: "weak", safe: "new lock", none: "no public-key lock" } as const;
  const [flatBank, setFlatBank] = useState(() => reducedMotion());

  return (
    <div
      className={"s7" + (still ? " s7--still" : "") + (phase === "end" ? " s7--end" : "")}
      style={{ "--s7-wire": wire, "--s7-counts": `max(calc(${S7.collectorY * 100}vh + ${Math.round(48 * s7CollectorScale())}px), calc(${wire} + 112px))` } as React.CSSProperties}
    >
      {/* ---- the live wire ---- */}
      <div className="s7__wire-area">
        <div className="s7__visitors">
          <span className="s7__devices" aria-hidden="true">
            <svg viewBox="0 0 14 22" className="s7__phone">
              <rect x="1" y="1" width="12" height="20" rx="2" />
              <path d="M5 18 H9" />
            </svg>
            <svg viewBox="0 0 26 18" className="s7__laptop">
              <rect x="4" y="1" width="18" height="12" rx="1" />
              <path d="M1 16 H25" />
            </svg>
          </span>
          <span>Customers visiting the website</span>
        </div>
        <div className="s7__wire" style={{ top: wire, left: `${S7.wireFrom * 100}vw`, width: `${(S7.wireTo - S7.wireFrom) * 100}vw` }}>
          {sheets.map((v) => (
            <div key={v.id} className={"s7__sheet" + (countKey(v.group) === "classical" ? " s7__sheet--old" : countKey(v.group) === "hybrid" ? " s7__sheet--new grained" : "")} title={`${v.lock}, ${v.bytes} bytes`} />
          ))}
        </div>
        {/* the tap: a clamp on the wire, a branch down to his pile; each visit's copy splits off and slides down */}
        <Tap x={`${S7.collectorX * 100}vw`} wireY={wire} toY={`${S7.collectorY * 100}vh`} />
        {sheets.map((v) => (
          <div
            key={"c" + v.id}
            className={"tap__copy s7__copy" + (countKey(v.group) === "hybrid" ? " tap__copy--new grained" : " tap__copy--old")}
            style={{ left: `${S7.collectorX * 100}vw`, top: wire, "--to": `calc(${S7.collectorY * 100}vh - ${wire} - 30px)` } as React.CSSProperties}
            aria-hidden="true"
          />
        ))}
        {/* E3: two plain counters under his pile */}
        <div className="s7__counts" aria-live="off">
          <span className="s7__count s7__count--old">
            Copies a quantum computer could open: <span className="mono">{counts.classical}</span>
          </span>
          <span className="s7__count s7__count--new">
            Copies on the new lock: <span className="mono">{counts.hybrid}</span>
          </span>
          {counts.other > 0 && (
            <span className="s7__count s7__count--other">
              Other groups, not counted as safe: <span className="mono">{counts.other}</span>
            </span>
          )}
        </div>
        {/* E2: what's travelling on the wire, from the wiretap's own event */}
        <div className="s7__callout">
          {/* At the result, the rule takes the callout's place. */}
          {showResult ? (
            <p className="s7__rule">Relock changes only what the bank controls on its own. Anything another party also has to understand needs your team.</p>
          ) : latest && (
            <p className="s7__callout-text">
              <span>A customer opening their statement page. A new one every 0.7 seconds.</span>
              <span>
                Sent encrypted (TLS 1.3), locked with <span className={countKey(latest.group) === "hybrid" ? "s7__new" : "s7__old"}>{latest.lock}</span>. {kb(latest.bytes)}.
              </span>
            </p>
          )}
        <ul className="s7__legend" aria-label="Legend">
          <li>
            <span className="s7__swatch s7__swatch--old" aria-hidden="true" />
            Old lock: X25519, classical
          </li>
          <li>
            <span className="s7__swatch s7__swatch--new grained" aria-hidden="true" />
            New lock: X25519MLKEM768, hybrid
          </li>
        </ul>
        </div>
        {problem && <p className="s7__problem">{problem}</p>}
      </div>

      {/* ---- V9 1.8: the bank at the end of the wire, a padlock per room ---- */}
      <figure
        className="s7__bank3d"
        style={{ left: `${S7.keeperX * 100}vw`, top: wire }}
        aria-label={"The bank. One padlock per room: " + UNCHECKED.map((u, i) => `${u.name}, ${toneWords[tones[i]]}`).join("; ")}
      >
        {flatBank ? (
          <Bank2D tones={tones} />
        ) : (
          <Suspense fallback={<Bank2D tones={tones} />}>
            <Bank3D tones={tones} onFail={() => setFlatBank(true)} />
          </Suspense>
        )}
        <figcaption>The bank</figcaption>
      </figure>

      {/* ---- left: what each button did, the relocking, the drop zone ---- */}
      <div className="s7__left">
        {phase === "scanning" && <p className="s7__said s7__said--quiet">Reading key bytes, code calls and settings. Ignoring comments.</p>}
        {said && !showResult && <p className="s7__said">{said}</p>}
        {story && phase !== "result" && phase !== "end" && <RelockStory story={story} />}
        {showResult && (
          <p className="s7__said s7__summary">
            {nRelocked} relocked · {nTeam} need your team · {nFine} already fine
          </p>
        )}
        {(phase === "idle" || phase === "scanning" || phase === "scanned") && <DropZone onResult={(row) => setExtra((e) => [...e, row])} />}
      </div>

      {/* ---- E1: the bank, before anything moves ---- */}
      <section className="s7__bank" aria-label="What's in this bank">
        <div className="s7__bank-head">
          <h2 className="s7__bank-title">
            Sample Bank: made-up data,
            <br />
            running live on this laptop
          </h2>
          {label && !problem && (
            <Button main onClick={next}>
              {label}
            </Button>
          )}
        </div>
        <ol className="s7__list">
          {UNCHECKED.map((u, n) => {
            const it = n < shown ? items.find((x) => x.id === u.id) : undefined;
            if (!it) {
              return (
                <li key={u.id} className="s7__row s7__row--unchecked">
                  <span className="s7__row-btn">
                    <span className="s7__name">{u.name}</span>
                    <span className="s7__plain">{cap(u.what)}</span>
                    <span className="s7__state">Not checked yet</span>
                  </span>
                </li>
              );
            }
            const re = relocked[it.id] && it.state === "pq";
            const team = showResult && it.state === "weak" && it.fix === "team";
            const tone = re || it.state === "pq" || it.state === "safe" ? "safe" : it.state === "weak" ? "risk" : "none";
            const word = re ? (it.id === "website" ? "Relocked, live" : "Relocked") : team ? "Needs your team" : it.state === "weak" ? "Weak lock" : it.state === "none" ? "No lock found" : it.state === "pq" ? "New lock" : "AES only";
            return (
              <li key={it.id} className={`s7__row s7__row--${tone}` + (re ? " s7__row--relocked" : "") + (team ? " s7__row--team" : "")}>
                <button className="s7__row-btn" onClick={() => setOpen(it)}>
                  <span className="s7__name">{it.name}</span>
                  <span className="s7__plain">{cap(u.what)}</span>
                  <span className="s7__state">{word}</span>
                </button>
              </li>
            );
          })}
          {extra.map((it) => (
            <li key={it.id + it.files.join()} className={`s7__row s7__row--${it.state === "weak" ? "risk" : it.state === "none" ? "none" : "safe"}`}>
              <button className="s7__row-btn" onClick={() => setOpen(it)}>
                <span className="s7__name">{it.name}</span>
                <span className="s7__plain">{it.plain}</span>
                <span className="s7__state">{it.state === "weak" ? "Weak lock" : it.state === "none" ? "No lock found" : it.state === "pq" ? "New lock" : "AES only"}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      {/* ---- the Collector's dashboard, top left ---- */}
      {phase !== "end" && <CollectorDashboard counts={counts} open={dash} onToggle={setDash} />}

      {open && <SidePanel item={open} relocked={!!relocked[open.id]} onClose={() => setOpen(null)} onScene={open.scene && SCENE_MARK[open.scene] ? () => jump(SCENE_MARK[open.scene!]) : undefined} />}

      {/* ---- the end screen ---- */}
      {phase === "end" && (
        <div className="s7__end">
          <p className="s7__name-big">Relock</p>
          <div className="s7__end-buttons">
            <Button quiet onClick={() => printReport(items, getMigrations(), scanAt.current)}>Print the report</Button>
            <Button quiet onClick={() => downloadCbom(items)}>Download inventory (CBOM)</Button>
          </div>
        </div>
      )}
    </div>
  );
}
