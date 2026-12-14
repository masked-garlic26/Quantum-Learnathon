// Loads and checks the Qiskit Aer artifacts made by quantum/generate_shor_artifacts.py.
// The app never runs Python: it reads these committed JSON files, and a file
// that is missing or fails these checks counts as "simulation not available".
// Never substitute the ideal chart for a measurement.

export const SCHEMA = "relock-shor-aer/1";
/** The shot policy: the same for every case, and at least this many. */
export const MIN_SHOTS = 8192;

// Every committed artifact, bundled at build time (Vite / Vitest).
const FILES = import.meta.glob("../../quantum/artifacts/shor/*.json", { eager: true, import: "default" });

const isInt = (v) => Number.isInteger(v);

/**
 * Checks one artifact against the schema. Returns a list of problems (empty when valid).
 * @param {any} art
 * @returns {string[]}
 */
export function validateArtifact(art) {
  const p = [];
  if (!art || typeof art !== "object") return ["not an object"];
  if (art.schema !== SCHEMA) p.push(`schema is ${art.schema}, expected ${SCHEMA}`);
  for (const k of ["N", "a", "t", "m", "Q", "qubits", "shots", "optimization_level"]) if (!isInt(art[k])) p.push(`${k} is not a whole number`);
  if (p.length) return p;
  const { N, a, t, m, Q, shots } = art;
  if (N < 3) p.push("N too small");
  if (a < 2 || a >= N) p.push("a out of range");
  if (gcdNum(a, N) !== 1) p.push("a shares a factor with N");
  if (t !== Math.ceil(Math.log2(N))) p.push("t is not ceil(log2 N)");
  if (m !== 2 * t) p.push("m is not 2t");
  if (Q !== 2 ** m) p.push("Q is not 2^m");
  if (art.qubits !== t + m) p.push("qubits is not t + m");
  if (shots < MIN_SHOTS) p.push(`fewer than ${MIN_SHOTS} shots`);
  if (art.backend !== "AerSimulator") p.push("backend is not AerSimulator");
  if (typeof art.method !== "string") p.push("no simulation method");
  const v = art.versions ?? {};
  for (const k of ["qiskit", "qiskit_aer", "python", "numpy"]) if (typeof v[k] !== "string") p.push(`no ${k} version`);
  if (!isInt(art.seeds?.simulator) || !isInt(art.seeds?.transpiler)) p.push("seeds missing");
  if (!isInt(art.circuit?.depth) || typeof art.circuit?.ops !== "object") p.push("circuit depth or operation counts missing");
  if (!/^[0-9a-f]{64}$/.test(art.generator_sha256 ?? "")) p.push("generator hash missing");
  if (!art.counts || typeof art.counts !== "object" || Array.isArray(art.counts)) return [...p, "counts missing"];
  let total = 0;
  const re = new RegExp(`^[01]{${m}}$`);
  for (const [bits, n] of Object.entries(art.counts)) {
    if (!re.test(bits)) p.push(`bad bitstring ${bits}`);
    if (!isInt(n) || n <= 0) p.push(`bad count for ${bits}`);
    total += n;
  }
  if (total !== shots) p.push(`counts add up to ${total}, not ${shots}`);
  return p;
}

function gcdNum(x, y) {
  while (y) [x, y] = [y, x % y];
  return x;
}

/**
 * Qiskit's bit order is little-endian: classical bit j holds counting qubit j,
 * and bit 0 is the RIGHTMOST character of the bitstring. So the measured
 * integer is the bitstring read as ordinary binary.
 * @param {string} bits
 */
export const bitsToY = (bits) => parseInt(bits, 2);

/**
 * The measured outcomes, parsed: [{ bits, y, count }] sorted by y.
 * @param {{ counts: Record<string, number> }} art
 */
export function measuredOutcomes(art) {
  return Object.entries(art.counts)
    .map(([bits, count]) => ({ bits, y: bitsToY(bits), count }))
    .sort((u, v) => u.y - v.y);
}

/** The file name for a case. */
export const artifactName = (N, a, variant = "") => `N${N}-a${a}${variant ? "-" + variant : ""}.json`;

const byName = new Map(Object.entries(FILES).map(([path, json]) => [path.split("/").pop(), json]));

/**
 * The artifact for (N, a), checked. null when there is none or it fails the
 * checks: the screens then say "simulation not available".
 * @param {number} N @param {number} a @param {string} [variant]
 */
export function getArtifact(N, a, variant = "") {
  const art = byName.get(artifactName(N, a, variant));
  if (!art) return null;
  return validateArtifact(art).length === 0 && art.N === N && art.a === a ? art : null;
}

/** Every committed artifact's file name. */
export const artifactNames = () => [...byName.keys()].sort();
/** The raw (unchecked) JSON for a file name, for the tests. */
export const rawArtifact = (name) => byName.get(name);
