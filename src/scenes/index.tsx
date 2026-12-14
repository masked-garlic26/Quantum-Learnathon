import type { Placement } from "../cast/CastLayer";
import { PILE_LOCKED } from "../cast/Collector";
import type { Ctx, SceneDef, StepDef } from "../film/types";
import { Bridge, type BridgeHandle } from "./Bridge";
import { use3D } from "../stage3d/flags";
import { Landing, type LandingHandle } from "./Landing";
import { CollectorScene, type CollectorSceneHandle } from "./collector/CollectorScene";
import { SPOTS as S2, s2Scale } from "./collector/layout";
import { LockScene, S1, type LockSceneHandle } from "./lock/LockScene";
import { LockDeeper } from "./lock/LockDeeper";
import { usedStart } from "./listener/finish";
import { shorAttack } from "../core/shor.mjs";
import { Word, word, type Story } from "../film/story";
import type { Lesson } from "../teach/lessons";
import { ListenerScene, S3, type ListenerSceneHandle } from "./listener/ListenerScene";
import { ListenerDeeper } from "./listener/ListenerDeeper";
import { C3 } from "./listener/captions";
import { lessonArrows, lessonClues, lessonLocking, lessonPrimes, lessonThreeJobs } from "../teach/lessons";

/** A lesson as two Drive-only steps (V9 1.6): the question with a picture and a tiny example, then our numbers and the formula. */
export const LESSON_PART_TWO = "Now with our numbers, then the formula.";
const lesson = (make: (s: Story) => Lesson, question: string, second = LESSON_PART_TWO) => [
  { caption: question, seconds: 12, driveOnly: true, teach: make, teachPart: 1 as const },
  { caption: second, seconds: 12, driveOnly: true, teach: make, teachPart: 2 as const },
];
import { GridProof } from "./grid/GridProof";
import { GridScene, type GridSceneHandle } from "./grid/GridScene";
import { NoiseExperiment } from "./noise/NoiseDeeper";
import { A_LITTLE, NoiseScene, type NoiseSceneHandle } from "./noise/NoiseScene";
import { S6, TwoLocksScene, type TwoLocksSceneHandle } from "./twolocks/TwoLocksScene";
import { TwoLocksDeeper } from "./twolocks/TwoLocksDeeper";
import { BankScene, S7, s7CollectorScale, type BankSceneHandle } from "./bank/BankScene";
import { OwnScene, type OwnSceneHandle } from "./own/OwnScene";
import { OwnDeeper } from "./own/OwnDeeper";

// The film: one list of scenes, each a list of steps. Captions and timings
// are final copy from the master prompt, section 8. Scenes still marked as
// placeholders get their real view in the build step named on them.

const SMALL = "Small numbers, real method.";

/** Cast spots used by more than one scene. */
const PARKED: Placement = {
  keeper: { x: 0.93, y: 0.3, scale: 0.5, rotate: 0, show: true },
  listener: { x: 0.93, y: 0.55, scale: 0.45, show: true },
  collector: { x: 0.93, y: 0.76, scale: 0.6, show: true },
};

const landing: SceneDef<LandingHandle> = {
  id: "landing",
  mark: null,
  layout: "full",
  question: null,
  View: Landing,
  start: ({ cast, instant }) => {
    cast.listener()?.beat(null);
    cast.place(
      {
        // V11: the 3D landing has its own focal point (the glowing padlock), so the paper statement waits.
        statement: { x: 0.62, y: 0.53, rotate: -2.5, scale: 1, show: !use3D("landing"), state: "open" },
        keeper: { show: false },
        collector: { show: false, sheets: [] },
        listener: { show: false },
      },
      instant,
    );
  },
  // In ?loop mode the landing waits this long, then the film starts by itself.
  steps: [{ caption: null, seconds: 5 }],
};

const lock: SceneDef<LockSceneHandle> = {
  id: "lock",
  mark: 1,
  question: "Two primes, one lock",
  smallPrint: SMALL,
  View: LockScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    view.reset();
    cast.place(
      {
        statement: { x: 0.62, y: 0.53, rotate: -2.5, scale: 1, show: true, state: "open" },
        keeper: { x: S1.keeperX, y: S1.keeperY, scale: 1, rotate: 0, show: false },
        collector: { show: false, sheets: [] },
        listener: { show: false },
      },
      instant,
    );
  },
  steps: [
    {
      caption: "This is the bank. It locks your statement.",
      seconds: 4,
      run: ({ cast, instant }) => {
        cast.place({ statement: { x: S1.statementX, y: S1.statementY, scale: S1.statementScale, rotate: 0 }, keeper: { show: true } }, instant);
        if (!instant) void cast.keeper()?.arrive();
      },
    },
    ...lesson(lessonPrimes, "What is a prime, and why multiply two of them?"),
    { caption: "It picks two secret primes and multiplies them.", seconds: 4, run: ({ view, instant }) => view.primes(instant) },
    { caption: (s) => `Everyone can see ${s.N}. Only the bank knows ${s.p} and ${s.q}.`, sub: "Burgundy marks a secret.", seconds: 4, run: ({ view, instant }) => view.publish(instant) },
    ...lesson(lessonLocking, "How does a number lock a message?"),
    {
      caption: "Anyone can lock with it. Only the bank can unlock.",
      seconds: 3,
      run: ({ cast, instant }) => cast.place({ statement: { state: "rsa" } }, instant),
    },
    {
      caption: "Real keys: 617 digits. No known method splits them today.",
      seconds: 4,
      run: ({ view, cast, instant }) => {
        view.real(instant);
        // On short screens the statement and the bank move up and shrink, so the real number has its own line.
        if (typeof window !== "undefined" && window.innerHeight < 900) {
          const k = Math.min(1, window.innerHeight / 1000);
          cast.place({ statement: { y: 0.4, scale: S1.statementScale * 0.8 * k }, keeper: { y: 0.4 } }, instant);
        }
      },
    },
    { caption: "Multiplying primes is easy. Undoing it isn't.", seconds: 3, takeaway: true },
  ],
  deeper: <LockDeeper />,
};

const collector: SceneDef<CollectorSceneHandle> = {
  id: "collector",
  mark: 2,
  question: "Copy now, read later",
  View: CollectorScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    view.reset();
    cast.place(
      {
        statement: { x: S2.statementFromX, y: S2.wireY, rotate: 0, scale: s2Scale(S2.statementScale), show: true, state: "rsa" },
        keeper: { x: S2.keeperX, y: S2.wireY, scale: s2Scale(S2.keeperScale), rotate: 0, show: true, label: "The bank" },
        collector: { x: S2.dropX, y: S2.collectorY, scale: s2Scale(S2.collectorScale), show: true, sheets: [], pileLabel: PILE_LOCKED, count: null },
        // The first time it appears, it says what it is.
        listener: { x: S2.listenerFromX, y: S2.listenerY, scale: s2Scale(S2.listenerScale), show: false, label: "long" },
      },
      instant,
    );
  },
  steps: [
    {
      caption: "A thief copies it today. He can't read it. Yet.",
      seconds: 4,
      run: ({ cast, view, instant }) => {
        cast.place({ statement: { x: S2.statementToX } }, instant);
        view.copy(instant);
      },
    },
    { caption: "And he waits.", seconds: 4, run: ({ view, instant }) => view.wait(instant) },
    {
      caption: "When a quantum computer arrives, every copy opens at once.",
      // The Listener arrives, a copy opens line by line, then all the others (about 6 seconds).
      seconds: 7,
      run: ({ view, instant }) => view.arrive(instant),
    },
    { caption: "The theft is today. The reading comes later.", seconds: 3, takeaway: true },
  ],
  deeper: (
    <>
    <p>
      This is called <strong>harvest now, decrypt later</strong>. A simple test: add the years your data must stay secret to the
      years it takes you to upgrade. If that's longer than the years until a big quantum computer, you're already late. An OTP
      that expires in five minutes doesn't matter. A medical record does.
    </p>
    <ul className="deeper__risks">
      <li>
        <strong>Key sharing and key wrapping</strong> (RSA, ECDH, X25519): a copy taken today <span className="risk-word">can be read later</span>.
      </li>
      <li>
        <strong>Signatures</strong> (RSA, ECDSA): they are never "decrypted". A future attacker could <span className="risk-word">forge new ones</span>,
        so the risk starts when the quantum computer arrives, not before.
      </li>
      <li>
        <strong>The data itself</strong>, locked with AES-256: <span className="safe-word">fine</span>. Shor doesn't apply to it.
      </li>
      <li>Moving to a new lock protects what is sent from then on. Copies taken before stay on the old lock.</li>
    </ul>
    </>
  ),
};

const listener: SceneDef<ListenerSceneHandle> = {
  id: "listener",
  mark: 3,
  question: "Find the beat",
  smallPrint: SMALL,
  View: ListenerScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    view.reset();
    cast.place(
      {
        statement: { x: S3.statementX, y: S3.topY, rotate: 0, scale: s2Scale(S3.statementScale), show: true, state: "rsa" },
        keeper: { x: S3.keeperX, y: S3.topY, scale: s2Scale(S3.keeperScale), rotate: 0, show: true, label: "The bank" },
        collector: { show: false },
        listener: { ...PARKED.listener, label: "short" },
      },
      instant,
    );
  },
  // The walkthrough (V9 1.5). Film plays the main line; Drive adds every teaching step.
  // Each step sets the whole screen for its stage, so Back and jumps land correctly.
  steps: [
    {
      caption: "Meet the Listener: a quantum computer.",
      seconds: 4,
      run: ({ cast, view, instant }) => {
        cast.place({ listener: { x: S3.listenerX, y: S3.topY, scale: s2Scale(S3.listenerScale), show: true } }, instant);
        view.go("goal", instant);
      },
    },
    { caption: C3.goal, seconds: 6, run: ({ view, instant }) => view.go("goal", instant) },
    { caption: C3.n, seconds: 4, driveOnly: true, run: ({ view, instant }) => view.go("n", instant) },
    { caption: C3.a, seconds: 5, run: ({ view, instant }) => view.go("a", instant) },
    { caption: C3.x, seconds: 5, driveOnly: true, run: ({ view, instant }) => view.go("x", instant) },
    { caption: C3.modTiny, seconds: 7, driveOnly: true, run: ({ view, instant }) => view.go("modTiny", instant) },
    { caption: C3.modN, seconds: 5, run: ({ view, instant }) => view.go("modN", instant) },
    { caption: C3.row0, seconds: 4, driveOnly: true, run: ({ view, instant }) => view.go("row0", instant) },
    { caption: C3.row1, seconds: 4, driveOnly: true, run: ({ view, instant }) => view.go("row1", instant) },
    { caption: C3.row2, seconds: 5, run: ({ view, instant }) => view.go("row2", instant) },
    { caption: C3.row3, seconds: 6, driveOnly: true, run: ({ view, instant }) => view.go("row3", instant) },
    { caption: C3.rows, seconds: 5, run: ({ view, instant }) => view.go("rows", instant) },
    { caption: C3.repeat, seconds: 6, driveOnly: true, run: ({ view, instant }) => view.go("repeat", instant) },
    { caption: C3.period, seconds: 4, run: ({ view, instant }) => view.go("period", instant) },
    { caption: C3.halfway, seconds: 5, run: ({ view, instant }) => view.go("halfway", instant) },
    { caption: C3.primes, seconds: 6, run: ({ view, instant }) => view.go("primes", instant) },
    { caption: C3.why, seconds: 6, driveOnly: true, run: ({ view, instant }) => view.go("why", instant) },
    { caption: C3.circuit, seconds: 7, driveOnly: true, run: ({ view, instant }) => view.go("circuit", instant) },
    { caption: C3.measured, seconds: 5, run: ({ view, instant }) => view.go("measured", instant) },
    { caption: C3.takeaway, seconds: 3, takeaway: true, run: ({ view, instant }) => view.go("takeaway", instant) },
  ],
  deeper: <ListenerDeeper />,
};

const grid: SceneDef<GridSceneHandle> = {
  id: "grid",
  mark: 4,
  question: "Find the shortest hop",
  smallPrint: SMALL,
  View: GridScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    view.reset();
    cast.place({ ...PARKED, collector: { show: false }, listener: { show: false }, keeper: { show: false }, statement: { show: false } }, instant);
  },
  steps: [
    ...lesson(lessonArrows, "What is an arrow here, and how far away is a dot?"),
    { caption: "A new lock. Start here. Move only along these two arrows.", seconds: 4, run: ({ view, instant }) => view.arrows(instant) },
    { caption: "Find the shortest hop to another dot.", seconds: 4, run: ({ view, instant }) => view.hop(instant) },
    { caption: "Two dimensions: easy. Three: harder.", seconds: 4, run: ({ view, instant }) => view.tilt(instant) },
    { caption: "Real ones have hundreds.", seconds: 3, run: ({ view, instant }) => view.dims(instant) },
    { caption: "Easy on paper. Guessing is hopeless in hundreds of dimensions.", seconds: 3, takeaway: true },
  ],
  deeper: (
    <>
      <p>
        This is the <strong>Shortest Vector Problem</strong>. The long arrows are a <em>bad basis</em>, which is public. The short
        arrows are a <em>good basis</em>, which is the secret. Two or three dimensions really are easy.
      </p>
      <p>
        The big number on the slider is <strong>naive guessing</strong>: try every step count from −8 to 8 on every arrow. This is not how
        hard ML-KEM really is to attack. It shows why guessing fails. Smarter methods (lattice reduction) do far better than guessing, and
        the real security estimates come from them.
      </p>
      <p>
        <strong>What ML-KEM-768 really is.</strong> It is built on <em>Module-LWE</em>, not on a plain 768-dimensional grid. Its secret is{" "}
        <strong>k = 3</strong> small polynomials, each with <strong>n = 256</strong> numbers, every number kept between 0 and{" "}
        <strong>q − 1 = 3,328</strong> (q = 3,329). That is k × n = 3 × 256 = 768 numbers in all, which is where the "768" comes from. The
        hard problem is the noise puzzle of Scene 5 with that structure, which a lattice attacker would have to solve. It is a
        well-studied assumption, not a proof.
      </p>
      <GridProof />
    </>
  ),
};

const noise: SceneDef<NoiseSceneHandle> = {
  id: "noise",
  mark: 5,
  question: "Noise beats algebra",
  smallPrint: SMALL,
  View: NoiseScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    view.reset();
    cast.place({ keeper: { show: false }, listener: { show: false }, collector: { show: false }, statement: { show: false } }, instant);
  },
  steps: [
    ...lesson(lessonClues, "What is a clue, and what does each letter in it mean?"),
    { caption: "To make the lock, the Keeper hands out clues about a secret.", seconds: 3, run: ({ view, instant }) => view.clues(instant) },
    { caption: "With perfect clues, an equation solver finds it with school algebra.", seconds: 3, run: ({ view, instant }) => view.meters(instant) },
    { caption: "Now make every clue slightly wrong.", seconds: 4, run: ({ view, instant }) => view.noise(A_LITTLE, instant, "thud") },
    { caption: "Too much, and even the bank gets lost.", seconds: 3, run: ({ view, instant }) => view.noise(1, instant) },
    {
      caption: "A little noise stops the equation solver, but not the Keeper.",
      seconds: 4,
      takeaway: true,
      sub: "Teaching model: breakable by guessing. ML-KEM: well studied, not proven.",
      run: ({ view, instant }) => view.noise(A_LITTLE, instant, "static"),
    },
  ],
  deeper: (
    <>
      <p>
        The attacker on screen is one specific method: <strong>a direct equation solver</strong> (school algebra on the first 8 clues).
        This toy is small enough to break by guessing. It's not secure. It shows how noise stops this particular method, while the Keeper
        can still read.
      </p>
      <p>
        This is <strong>Learning With Errors</strong>. The secret <em>s</em> is 8 numbers. Each public clue is a row of numbers{" "}
        <em>A</em> and an answer <em>b</em>. The noise <em>e</em> is a small error added to each answer. Everything wraps around at{" "}
        <em>q</em> = 257, like a clock with 257 marks. In one line: b = A·s + e (mod q). The equation solver's algebra multiplies every
        small error until the answer is nonsense. The Keeper, who knows <em>s</em>, takes away the big part and rounds the small error
        away.
      </p>
      <p>
        <strong>ML-KEM-768</strong> uses <em>Module-LWE</em>: the same kind of noisy clues, with k = 3 polynomials of n = 256 numbers
        each, modulo q = 3,329. It is a well-studied hardness assumption, not a proof.
      </p>
      <NoiseExperiment />
    </>
  ),
};

const twoLocks: SceneDef<TwoLocksSceneHandle> = {
  id: "two-locks",
  mark: 6,
  question: "Same attack, two locks",
  View: TwoLocksScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    view.reset();
    cast.place(
      {
        statement: { x: S6.leftX, y: S6.statementY, rotate: 0, scale: S6.statementScale, show: true, state: "rsa" },
        listener: { x: S6.listenerX, y: S6.listenerY, scale: S6.listenerScale, show: true, label: "short" },
        keeper: { show: false },
        collector: { show: false },
      },
      instant,
    );
  },
  steps: [
    { caption: "One chart, two locks. Analogy: not an attack, not a proof.", seconds: 3 },
    { caption: null, seconds: 7, run: ({ view, instant }) => view.listen(instant) },
    {
      caption: null,
      seconds: 2,
      bare: true,
      run: ({ view, cast, instant }) => {
        view.empty(instant);
        cast.place({ statement: { show: false }, listener: { show: false } }, instant);
      },
    },
    { caption: "RSA has a beat. Lattices don't.", seconds: 5, takeaway: true, huge: true },
  ],
  deeper: <TwoLocksDeeper />,
};

const bridge: SceneDef<BridgeHandle> = {
  id: "bridge",
  mark: 6,
  layout: "full",
  question: null,
  View: Bridge,
  start: ({ cast, instant }) => {
    cast.listener()?.beat(null);
    cast.place(
      {
        // To the right of the question, and smaller on short screens, so the two never meet.
        statement: { x: 0.68, y: 0.44, rotate: 0, scale: typeof window !== "undefined" ? Math.min(0.95, window.innerHeight / 1080) : 0.95, show: true, state: "stolen" },
        listener: { show: false },
        keeper: { show: false },
        collector: { show: false },
      },
      instant,
    );
  },
  steps: [{ caption: null, seconds: 6 }],
};

const bank: SceneDef<BankSceneHandle> = {
  id: "bank",
  mark: 7,
  layout: "full",
  question: null,
  // The bank's own panel says what it is; the top left is the Collector's dashboard.
  smallPrint: undefined,
  View: BankScene,
  start: ({ cast, view, instant }) => {
    cast.listener()?.beat(null);
    // Going Back inside the bank: the bank resets, but the Collector keeps his copies.
    view.reset(instant);
    cast.place(
      {
        statement: { show: false },
        listener: { show: false },
        // Scene 7 draws its own bank (3D, a padlock per room), at the same spot.
        keeper: { x: S7.keeperX, y: S7.wireY, scale: S7.keeperScale, rotate: 0, show: false },
        // A smaller Collector on short screens (1366 by 768), so all eleven rows fit.
        // The counters under his pile say it in words, so the pile's own label stays off here.
        collector: { x: S7.collectorX, y: S7.collectorY, scale: s7CollectorScale(), show: true, pileLabel: null, ...(instant ? {} : { sheets: [] }) },
      },
      instant,
    );
  },
  steps: [
    ...lesson(lessonThreeJobs, "What does each part of a locked file do?", "Three different questions: integrity, authenticity, decryption."),
    { caption: "A sample bank, live on this laptop. He copies every visit.", seconds: 6, run: ({ view, instant }) => view.peek(instant) },
    { caption: "Relock checks every lock.", seconds: 8, run: ({ view, instant }) => view.scan(instant) },
    {
      caption: "The data was always safe. Only the key's small lock changes.",
      seconds: 9,
      run: ({ view, instant }) => view.relockFiles(instant),
    },
    {
      caption: "New lock. Still copied, but no known practical quantum attack.",
      seconds: 12,
      run: ({ view, instant }) => view.relockWebsite(instant),
    },
    {
      caption: "3 relocked. 5 need your team.",
      sub: "He keeps the old copies. Start today.",
      seconds: 6,
      run: ({ view, instant }) => view.result(instant),
    },
  ],
};

const own: SceneDef<OwnSceneHandle> = {
  id: "own",
  mark: 8,
  question: "Can you lock your own statement?",
  smallPrint: "Real locks, in this browser. Nothing is sent anywhere.",
  View: OwnScene,
  deeper: <OwnDeeper />,
  start: ({ cast, view, instant }) => {
    cast.place({ statement: { show: false }, keeper: { show: false }, collector: { show: false }, listener: { show: false } }, instant);
    view.make(instant);
  },
  steps: [
    { caption: "Make a statement. Made-up details only: nothing leaves this page.", seconds: 5 },
    { caption: "Locked the way banks do today. The key itself was never sent.", seconds: 10, run: ({ view, instant }) => view.lockToday(instant) },
    { caption: "The lock's name is inside the file. Thieves read it too.", seconds: 7, run: ({ view, instant }) => view.scan(instant) },
    { caption: "Relocked: new key sharing, new stamp. AES was never the problem.", seconds: 10, run: ({ view, instant }) => view.relock(instant) },
    { caption: "No known practical quantum attack on the new lock.", seconds: 6, run: ({ view, instant }) => view.scanAgain(instant) },
    {
      caption: "Others explain the quantum threat. We show you yours, and fix it.",
      seconds: 8,
      takeaway: true,
      bare: true,
      run: ({ view, instant }) => view.end(instant),
    },
  ],
};

export const SCENES: SceneDef[] = [landing, lock, collector, listener, grid, noise, twoLocks, bridge, bank, own];
