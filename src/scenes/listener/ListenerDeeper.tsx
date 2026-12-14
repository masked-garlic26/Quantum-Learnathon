import { shorAttack, theoreticalQpeDistribution } from "../../core/shor.mjs";
import { useStory } from "../../film/story";
import { usedStart } from "./finish";

/** Rows shown at most. */
const MAX_ROWS = 6;
const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;

/**
 * Scene 3's Go deeper, for the bank's pair and the starting number that works.
 * Three separate sources, labelled: the Aer measurements (a committed Qiskit
 * Aer artifact), the ideal theory (calculated from the known period), and the
 * classical finish (fractions, checks, gcd) read from the measurements only.
 */
export function ListenerDeeper() {
  const s = useStory();
  const a = usedStart(s);
  const r = shorAttack(a, s.N);
  const m = r.measurement;
  if (!m) {
    return (
      <p>
        <strong>Simulation not available</strong> for {a} with N = {s.N}. The ideal chart is never shown in its place.
      </p>
    );
  }
  const ideal = theoreticalQpeDistribution(a, s.N, m.Q);
  const top = [...m.outcomes].sort((u, v) => v.count - u.count || u.y - v.y).slice(0, MAX_ROWS);
  const art = m.artifact;
  return (
    <>
      <h2>The quantum part: finding how often it repeats</h2>
      <p>
        The circuit holds many step counts at once in <strong>superposition</strong>, multiplies by {a} under the control of each counting qubit, then
        uses <strong>interference</strong> in the <strong>inverse Quantum Fourier Transform</strong>: it sets up the steps so that wrong answers cancel
        and the repeat stands out. One run gives one number. Run it {m.shots.toLocaleString("en-US")} times and count.
      </p>
      <table className="deeper__table mono">
        <thead>
          <tr>
            <th>Measured number</th>
            <th>Aer measurements</th>
            <th>Ideal theory</th>
          </tr>
        </thead>
        <tbody>
          {top.map((o) => (
            <tr key={o.y}>
              <td>{o.y.toLocaleString("en-US")}</td>
              <td>
                {o.count.toLocaleString("en-US")} ({pct(o.count / m.shots)})
              </td>
              <td>{pct(ideal[o.y])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Spikes sit near multiples of {m.Q.toLocaleString("en-US")} ÷ beat. One run can miss, which is why there are many shots. The ideal theory is
        calculated from the known period; it is a reference, not a measurement.
      </p>
      <h2>The classical part: from measured numbers to the beat</h2>
      <ol>
        {r.trace.filter((t) => t.candidate !== null || t.y === 0).slice(0, 3).map((t) => (
          <li key={t.y}>
            {t.fraction}
            {t.convergents.length ? ` → fractions ${t.convergents.join(", ")}` : ""} → {t.check ? `${t.check} → ` : ""}
            {t.result}
          </li>
        ))}
      </ol>
      <p>
        Then halfway, its neighbours and the biggest shared factor, on an ordinary computer:{" "}
        {r.reason}
      </p>
      <h2>Where these numbers come from</h2>
      <p className="secondary">
        Qiskit {art.versions.qiskit}, Qiskit Aer {art.versions.qiskit_aer} ({art.backend}, {art.method}, CPU), Python {art.versions.python}.{" "}
        {m.t} target qubits + {m.m} counting qubits = {m.qubits}. Simulator seed {art.seeds.simulator}, transpiler seed {art.seeds.transpiler},
        optimisation level {art.optimization_level}, circuit depth {art.circuit.depth}. Each controlled multiplication is an exact small-register
        multiplication oracle (one unitary gate), not a scalable modular-exponentiation circuit. A classical computer simulating a small educational
        circuit: not quantum hardware, not an attack on RSA-2048, and no speed-up.
      </p>
    </>
  );
}
