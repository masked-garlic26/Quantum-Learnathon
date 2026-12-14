// Scene 3's captions, built from one calculation model (walkthrough.mjs) and
// the Aer measurement (shorAttack). Nothing typed in per number. docs/DEMO.md
// carries the words for the bank's own 5 and 11 with the start 12.

import { shorAttack } from "../../core/shor.mjs";
import { fmt, walkthrough } from "../../core/walkthrough.mjs";
import type { Story } from "../../film/story";

export const walkFor = (s: Story) => walkthrough(s.start, s.N);

/** A number that shares a factor with N: twice its smallest prime (10 for 55). */
export const badPickFor = (N: number) => {
  for (let p = 2; p <= N; p++) if (N % p === 0) return 2 * p < N ? 2 * p : p;
  return N;
};

export const C3 = {
  goal: "The secret is two primes. A repeating pattern gives them away.",
  n: (s: Story) => `N is the bank's public number from Scene 1: ${s.N}.`,
  a: (s: Story) => `a = ${s.start}, our pick. It shares no factor with ${s.N}.`,
  x: (s: Story) => `x counts how many times we multiply by ${s.start}.`,
  modTiny: "14 mod 5 = 4: two full crates of 5, 4 left.",
  modN: (s: Story) => `mod ${s.N}: crates of ${s.N}. Keep the leftover, 0 to ${s.N - 1}.`,
  row0: (s: Story) => `x = 0: no multiplying yet, so we start at 1.`,
  row1: (s: Story) => {
    const r = walkFor(s).rows[1];
    return `x = 1: ${s.start} blocks. ${r.shortcut!.crates} full crates, ${r.leftover} left.`;
  },
  row2: (s: Story) => {
    const r = walkFor(s).rows[2];
    return r ? `x = 2: ${s.start} × ${s.start} = ${fmt(r.shortcut!.product)} = ${r.shortcut!.crates} × ${s.N} + ${r.leftover}. The leftover is ${r.leftover}.` : `x = 2: back at 1 already.`;
  },
  row3: (s: Story) => {
    const r = walkFor(s).rows[3];
    return r
      ? `x = 3: multiply the leftover: ${r.shortcut!.from} × ${s.start} = ${fmt(r.shortcut!.product)} = ${r.shortcut!.crates} × ${s.N} + ${r.leftover}.`
      : `x = 3: the pattern has already come back to 1.`;
  },
  rows: (s: Story) => `Keep going until the leftover is 1 again: x = ${walkFor(s).period}.`,
  repeat: (s: Story) => {
    const w = walkFor(s);
    const loop = w.rows.slice(1).map((r) => r.leftover);
    const shown = loop.length > 4 ? [...loop.slice(0, 3)] : loop;
    return `Back at 1 at x = ${w.period}. It repeats: ${shown.join(", ")}…`;
  },
  period: (s: Story) => `Back to 1 after ${walkFor(s).period} steps: the period, r = ${walkFor(s).period}.`,
  halfway: (s: Story) => {
    const w = walkFor(s);
    if (!w.halfway) return `Period ${w.period} is odd: no halfway. Pick another start.`;
    const h = w.halfway;
    if (h.isMinusOne) return `Halfway, x = ${h.x}: ${h.value} = ${s.N} − 1. A dead end.`;
    return `Halfway is x = ${h.x}, leftover ${h.value}. Its neighbours are ${h.neighbours[0]} and ${h.neighbours[1]}.`;
  },
  primes: (s: Story) => {
    const h = walkFor(s).halfway;
    if (!h || h.isMinusOne) return `No primes from ${s.start}. Real attacks pick another starting number.`;
    const ps = [h.left.gcd, h.right.gcd].sort((x, y) => x - y);
    return `${h.left.n} shares ${h.left.gcd} with ${s.N}; ${h.right.n} shares ${h.right.gcd}. Primes: ${ps[0]} and ${ps[1]}.`;
  },
  why: "Real numbers: far too tall to climb. The circuit finds the repeat.",
  circuit: "Counting qubits, controlled multiplications, inverse QFT, then a measurement.",
  measured: (s: Story) => {
    const r = shorAttack(s.start, s.N);
    const m = r.measurement;
    if (!m) return "Simulation not available for this starting number.";
    if (r.period === null) return `${fmt(m.shots)} simulated runs don't pin down the period this time.`;
    return `${fmt(m.shots)} simulated runs cluster near multiples of ${fmt(m.Q)} ÷ ${r.period}: r = ${r.period}.`;
  },
  takeaway: "RSA hides a repeating pattern. Shor's algorithm finds it.",
};
