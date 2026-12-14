import { CLUES, MAX_SIGMA, Q_MOD, SECRET_SIZE, SUBSET, solvableChance } from "../../core/lwe.mjs";
import { MAX_TRIALS, POSITIONS, ROUND } from "./meterConfig";
import { metersState } from "./meterStore";

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = (n: number) => [...String(n)].map((d) => SUP[Number(d)]).join("");

/** V9 2.2: exactly what the meters measure. Every number comes from the code. */
export function NoiseExperiment() {
  const s = metersState();
  const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
  return (
    <>
      <h2>The experiment behind the meters</h2>
      <ul>
        <li>
          Each trial makes a fresh lock: a secret of n = {SECRET_SIZE} numbers and m = {CLUES} clues, every number modulo q = {Q_MOD}. Each clue's error is a
          rounded bell curve (normal distribution) with the spread the slider sets, from 0 up to {MAX_SIGMA}.
        </li>
        <li>
          <strong>Equation solver</strong>: Gaussian elimination modulo q on the first {SECRET_SIZE} clues. It wins only if it finds the exact secret.
        </li>
        <li>
          <strong>Keeper</strong>: locks one random bit, 0 or 1, by adding {SUBSET} clues chosen at random and adding (q − 1)/2 = {Math.floor(Q_MOD / 2)} for
          a 1. To open it, takes away the secret's part and rounds: near 0 means 0, near {Math.floor(Q_MOD / 2)} means 1. It wins if the bit comes back
          right; 50% is a coin flip.
        </li>
        <li>
          {POSITIONS} slider positions, run in rounds of {ROUND} trials each, up to {MAX_TRIALS.toLocaleString("en-US")} trials per position. Under each
          meter: successes / trials, then the 95% Wilson interval, where the true rate probably lies. Between positions the bar blends; the counts are the
          nearest position's own.
        </li>
        <li>
          Seeds: tests use fixed seeds. This visit's seed is {s.seed ?? "not set yet"} ({s.done ? `done, ${s.trials.toLocaleString("en-US")} trials each` : s.stopped ? `stopped at ${s.trials.toLocaleString("en-US")} trials each` : `${s.trials.toLocaleString("en-US")} trials each so far`}); add ?seed= and a
          number to the address to repeat a run.
        </li>
      </ul>
      <h2>Why "no noise" is just under 100%</h2>
      <p>
        With no noise, the solver fails only when its {SECRET_SIZE} random clues are not independent: then they don't pin the secret down. The chance they are
        independent is (1 − 1/{Q_MOD})(1 − 1/{Q_MOD}²)…(1 − 1/{Q_MOD}
        {sup(SECRET_SIZE)}) = {pct(solvableChance())}. So the meter reads about that, not 100%.
      </p>
      <p>
        At the far end the errors are so large that the Keeper is reduced to guessing too: the "too much" zone.
      </p>
    </>
  );
}
