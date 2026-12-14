import { BAD_2D, BAD_3D, GOOD_2D, GOOD_3D, provenShortest } from "../../core/lattice.mjs";

const root = (sq: number) => (Number.isInteger(Math.sqrt(sq)) ? String(Math.sqrt(sq)) : `√${sq}`);

/** V9 2.3: why "shortest" is proven here, not guessed. Every number comes from provenShortest(). */
export function GridProof() {
  const rows = [
    ["2D, long arrows (public)", provenShortest(BAD_2D)],
    ["2D, short arrows (secret)", provenShortest(GOOD_2D)],
    ["3D, long arrows (public)", provenShortest(BAD_3D)],
    ["3D, short arrows (secret)", provenShortest(GOOD_3D)],
  ] as const;
  return (
    <>
      <h2>How we know it's the shortest</h2>
      <p>
        Every dot is some whole number of steps <em>c</em> along each arrow: v = c·B. Turned round, c = v·B⁻¹. A short hop can only need a few steps:
        for any hop no longer than L, each step count is at most L times the length of a column of B⁻¹ (the Cauchy–Schwarz inequality). Starting from L =
        the shortest arrow, the code tries every step count inside those bounds, in whole numbers, so nothing is rounded. Same grid, either set of arrows:
      </p>
      <ul>
        {rows.map(([name, p]) => (
          <li key={name}>
            {name}: steps up to {p.bounds.map((b) => (b === 0 ? "0" : `±${b}`)).join(", ")}, {p.checked.toLocaleString("en-US")} tried, shortest {root(p.sqLength)}
          </li>
        ))}
      </ul>
      <p>
        The bad arrows need far more tries for the same answer: that is the secret's advantage. In hundreds of dimensions these bounds explode, which is
        why real attacks use lattice reduction instead, and why the security estimates come from those.
      </p>
    </>
  );
}
