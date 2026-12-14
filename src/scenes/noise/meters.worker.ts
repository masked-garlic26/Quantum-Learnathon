// Scene 5's meters: real trials at 40 slider positions, run in rounds so the
// screen gets numbers fast and better numbers as it goes (V9 2.2).
//
// Each round runs ROUND trials at every position and posts the running
// counts; it stops at MAX_TRIALS per position, or when told to stop. It
// yields between positions so a "stop" message is heard at once.
//
// Seed policy: the page passes a seed. Interactive runs use a fresh random
// seed per visit, shown in Go deeper; tests use fixed seeds (core.test.mjs).
// Round r at position i uses seed + r * 1000 + i, so every round is new data.
import { meters, sliderToSigma } from "../../core/lwe.mjs";
import { MAX_TRIALS, POSITIONS, ROUND } from "./meterConfig";

type Count = { x: number; sigma: number; trials: number; hackerWins: number; keeperWins: number; stuck: number };

let stop = false;
self.onmessage = (e: MessageEvent<{ seed?: number; stop?: boolean }>) => {
  if (e.data.stop) stop = true;
  else if (typeof e.data.seed === "number") void run(e.data.seed);
};

const breathe = () => new Promise((r) => setTimeout(r, 0));

async function run(seed: number) {
  const counts: Count[] = Array.from({ length: POSITIONS }, (_, i) => {
    const x = i / (POSITIONS - 1);
    return { x, sigma: sliderToSigma(x), trials: 0, hackerWins: 0, keeperWins: 0, stuck: 0 };
  });
  for (let round = 0; counts[0].trials < MAX_TRIALS; round++) {
    const n = Math.min(ROUND, MAX_TRIALS - counts[0].trials);
    for (let i = 0; i < POSITIONS; i++) {
      if (stop) return postMessage({ seed, results: counts, done: true, stopped: true });
      const m = meters(counts[i].sigma, n, seed + round * 1000 + i);
      counts[i].trials += n;
      counts[i].hackerWins += m.hackerWins;
      counts[i].keeperWins += m.keeperWins;
      counts[i].stuck += m.stuck;
      await breathe();
    }
    postMessage({ seed, results: counts, done: counts[0].trials >= MAX_TRIALS, stopped: false });
  }
}
