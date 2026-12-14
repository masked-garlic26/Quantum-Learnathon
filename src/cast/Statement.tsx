import { useLayoutEffect, useRef } from "react";
import { cue } from "../sound/cues";
import { VAULT, dur, gsap } from "../ui/motion";
import { Padlock, type LockLook } from "./Padlock";
import "./cast.css";

/**
 * Open: readable. RSA: smooth, text replaced by rows of mono characters.
 * Lattice: the same, carrying fine grain. Stolen: readable again, rust edge.
 * ("Copied" is the smaller duplicate on the Collector's stack.)
 */
export type StatementState = "open" | "rsa" | "lattice" | "stolen";

export type Row = { label: string; amount: string; kind?: "name" | "total" };

export const STATEMENT_ROWS: Row[] = [
  { label: "R. Iyer · savings account", amount: "", kind: "name" },
  { label: "Groceries", amount: "₹ 3,240.00" },
  { label: "Rent", amount: "₹ 18,000.00" },
  { label: "Electricity", amount: "₹ 1,615.00" },
  { label: "Train pass", amount: "₹ 960.00" },
  { label: "Closing balance", amount: "₹ 48,210.00", kind: "total" },
];

// What a locked row looks like. This is a picture of locked text, not a real
// ciphertext; the real locking happens with numbers in Scene 1 and in the bank.
const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789+/";
function cipherFor(i: number, len = 21): string {
  let s = 0x9e3779b9 ^ (i * 2654435761);
  let out = "";
  for (let k = 0; k < len; k++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    out += GLYPHS[(s >>> 0) % GLYPHS.length];
  }
  return out;
}
const CIPHERS = STATEMENT_ROWS.map((_, i) => cipherFor(i + 1));
const plainOf = (r: Row) => (r.amount ? `${r.label}  ${r.amount}` : r.label);
const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

const isLocked = (s: StatementState) => s === "rsa" || s === "lattice";
const LOOK: Record<StatementState, LockLook> = { open: "none", rsa: "old", lattice: "new", stolen: "broken" };

type Props = {
  state: StatementState;
  /** Set the state at once, with no scramble and no sound (Back, jumps). */
  instant?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Other rows (Scene 8: the viewer's own statement). Defaults to the sample statement. */
  rows?: Row[];
  /** What each row looks like locked: real ciphertext (Scene 8). Defaults to a picture of locked text. */
  ciphers?: string[];
  /** slow: one line at a time, each character cycling a few times before it settles (Scene 2's opening). */
  pace?: "normal" | "slow";
  /** Who issued it, at the top. */
  bank?: string;
  sub?: string;
};

/**
 * The statement: a sheet of raised paper, 300 by 400. Changing `state`
 * animates the change (the text scrambles row by row); the first render
 * sets it instantly, so a scene's start() can put it anywhere.
 */
export function Statement({ state, instant, className, style, rows: rowsIn, ciphers: ciphersIn, pace = "normal", bank = "Sample Bank", sub = "Statement · November" }: Props) {
  const ROWS = rowsIn ?? STATEMENT_ROWS;
  const CIPH = ciphersIn ?? (rowsIn ? rowsIn.map((_, i) => cipherFor(i + 1)) : CIPHERS);
  const root = useRef<HTMLDivElement>(null);
  const prev = useRef<StatementState | null>(null);

  useLayoutEffect(() => {
    const el = root.current!;
    const rows = Array.from(el.querySelectorAll<HTMLElement>(".statement__row"));
    const ciphers = rows.map((r) => r.querySelector<HTMLElement>(".statement__cipher")!);
    const edge = el.querySelector<HTMLElement>(".statement__edge")!;
    const from = prev.current;
    prev.current = state;

    const ctx = gsap.context(() => {
      const lockNow = isLocked(state);
      const edgeOn = state === "stolen";

      // First render, or no change in lockedness: set instantly.
      if (from === null || instant || isLocked(from) === lockNow) {
        rows.forEach((r, i) => {
          r.dataset.locked = lockNow ? "1" : "0";
          ciphers[i].textContent = CIPH[i] ?? "";
        });
        gsap.set(edge, { scaleY: edgeOn ? 1 : 0 });
        return;
      }

      const tl = gsap.timeline();
      const slow = pace === "slow";
      const gap = slow ? 0.42 : 0.06;
      const each = slow ? 700 : 520;
      rows.forEach((r, i) => {
        const plain = plainOf(ROWS[i]);
        const target = lockNow ? (CIPH[i] ?? "") : plain;
        const source = lockNow ? plain : (CIPH[i] ?? "");
        const len = Math.max(source.length, target.length);
        const p = { t: 0 };
        tl.add(() => {
          r.dataset.locked = "1"; // show the mono layer while it scrambles
        }, i * gap);
        tl.to(
          p,
          {
            t: 1,
            duration: dur(each),
            ease: "none",
            onUpdate() {
              // left to right: settled characters, then a noisy tail
              const n = Math.floor(p.t * target.length);
              let s = target.slice(0, n);
              for (let k = n; k < len * (1 - p.t * 0.4) && k < 24; k++) s += randomGlyph();
              ciphers[i].textContent = s;
            },
            onComplete() {
              ciphers[i].textContent = CIPH[i] ?? "";
              r.dataset.locked = lockNow ? "1" : "0";
            },
          },
          i * gap,
        );
      });
      tl.add(() => cue(lockNow ? "clunk" : "release"), lockNow ? ">-0.05" : 0);
      tl.to(edge, { scaleY: edgeOn ? 1 : 0, duration: dur(700), ease: VAULT }, lockNow ? 0 : ">-0.2");
    }, el);
    // kill, not revert: the sheet must stay where the last state put it.
    return () => ctx.kill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, instant]);

  const grained = state === "lattice";
  return (
    <div
      ref={root}
      className={"statement" + (grained ? " grained" : "") + (className ? " " + className : "")}
      style={style}
      aria-label={isLocked(state) ? `Statement, locked with ${state === "rsa" ? "RSA" : "a lattice"}` : "Statement"}
    >
      <div className="statement__edge" aria-hidden="true" />
      <Padlock look={LOOK[state]} instant={instant} className="statement__lock" />
      <div className="statement__bank">{bank}</div>
      <div className="statement__sub">{sub}</div>
      <div className="statement__rows">
        {ROWS.map((r, i) => (
          <div
            key={i}
            className={"statement__row" + (r.kind ? ` statement__row--${r.kind}` : "")}
            data-locked="0"
          >
            <span className="statement__open">
              <span>{r.label}</span>
              {r.amount && <span className="mono">{r.amount}</span>}
            </span>
            <span className="statement__cipher" aria-hidden="true" />
          </div>
        ))}
      </div>
    </div>
  );
}
