// Scene 1's tray gives six pairs of primes. Whichever pair the viewer picks
// becomes the bank's pair for the rest of the story. Everything shown for a
// pair is worked out by the real code (makeKeys, lock, shorAttack); the only
// things chosen by hand are the three starting numbers offered in Scene 3,
// picked so that one works, one works with a longer beat and one is a dead end.

import { TRAY, lock, makeKeys } from "./rsa.mjs";

/** The statement's key, locked in every case. */
export const MESSAGE = 9;

/** The bank's own choice, and the pair Film mode always uses. */
export const DEFAULT_PAIR = Object.freeze([5, 11]);

/**
 * Scene 3's three choices for each N: [works, works with a longer beat, dead end].
 * These are inputs (a teacher's choice of examples), not results: the beats,
 * halfway points and factors come from shorAttack() at run time.
 */
export const STARTS = Object.freeze({
  35: Object.freeze([8, 2, 19]),
  55: Object.freeze([12, 2, 19]),
  65: Object.freeze([12, 3, 2]),
  77: Object.freeze([12, 2, 6]),
  91: Object.freeze([8, 2, 10]),
  143: Object.freeze([21, 2, 10]),
});

/** Every pair the tray allows, smaller prime first. */
export const PAIRS = Object.freeze(
  TRAY.flatMap((p, i) => TRAY.slice(i + 1).map((q) => Object.freeze([p, q]))),
);

/**
 * Everything the story needs for one pair, computed. Numbers as plain numbers
 * (they are small); the keys as BigInt too.
 * @param {number} p @param {number} q
 */
export function pairFacts(p, q) {
  const [a, b] = p < q ? [p, q] : [q, p];
  const k = makeKeys(a, b);
  const N = Number(k.n);
  const starts = STARTS[N];
  if (!starts) throw new Error(`No starting numbers for ${a} × ${b}`);
  return {
    p: a,
    q: b,
    N,
    e: Number(k.e),
    d: Number(k.d),
    phi: Number(k.phi),
    keys: k,
    message: MESSAGE,
    locked: Number(lock(MESSAGE, k)),
    starts: { works: starts[0], longer: starts[1], deadEnd: starts[2], all: [...starts] },
  };
}
