import { Suspense, lazy, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Statement, type Row, type StatementState } from "../../cast/Statement";
import { cue } from "../../sound/cues";
import { Button } from "../../ui/Button";
import type { ViewProps } from "../../film/types";
import { FORMAT, LIMITS, MAX_ROWS, SAMPLE, b64, clean, closing, lockNew, lockToday, makeBankIdentity, short, verifyFile } from "../../core/lockyourown.mjs";
import { scanFile } from "../../core/scan.mjs";
import { getScan, type Item } from "../bank/api";
import { downloadCbom, printReport } from "../../report/report";
import { getMigrations } from "../../report/migrations";
import { REMINDERS } from "../../teach/lessons";
import { reducedMotion } from "../../ui/motion";
import { Lock2D } from "./Lock2D";
import "./own.css";

// three.js is loaded only when the box is first shown (V9 3.6).
const Lock3D = lazy(() => import("./Lock3D"));

export type OwnSceneHandle = {
  /** The form and the live card (everything cleared). */
  make(instant: boolean): void;
  /** Lock it the way banks do today: X25519, AES-256-GCM, an RSA-2048 stamp. */
  lockToday(instant: boolean): void;
  /** Run the weak lock detector on the locked file. */
  scan(instant: boolean): void;
  /** Relock it: X-Wing (ML-KEM-768 + X25519), AES-256-GCM again, an ML-DSA-65 stamp. */
  relock(instant: boolean): void;
  /** Scan the new file. */
  scanAgain(instant: boolean): void;
  /** The end screen. */
  end(instant: boolean): void;
};

type Form = { name: string; account: "savings" | "current"; rows: { label: string; amount: string }[] };
type Checked = Awaited<ReturnType<typeof verifyFile>>;
type Today = Awaited<ReturnType<typeof lockToday>> & { check: Checked };
type Fresh = Awaited<ReturnType<typeof lockNew>> & { check: Checked };

/**
 * V9 2.1: the "demo bank" identities for this page session. The private keys
 * live only inside these objects, in memory; the app pins each public key and
 * its fingerprint here, outside any file. A teaching set-up, not a real bank's
 * certificate system. Nothing leaves the page.
 */
const identities: Partial<Record<"rsa-pss" | "ml-dsa-65", ReturnType<typeof makeBankIdentity>>> = {};
const bankIdentity = (kind: "rsa-pss" | "ml-dsa-65") => (identities[kind] ??= makeBankIdentity(kind));
type Finding = { part: string; lock: string; kind: string; detail: string; read: string; readWhat: string };
type Scan = { findings: Finding[]; ms: number };
type Phase = "make" | "today" | "scan" | "relock" | "again" | "end";

const startForm = (): Form => ({ name: SAMPLE.name, account: SAMPLE.account as Form["account"], rows: SAMPLE.rows.map((r) => ({ label: r.label, amount: String(r.amount) })) });
const toStatement = (f: Form) => clean({ name: f.name, account: f.account, rows: f.rows.map((r) => ({ label: r.label, amount: Number(r.amount.replace(/[^\d]/g, "")) })), opening: SAMPLE.opening });
const rupees = (n: number) => "₹ " + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** When each of the three animated steps starts, in seconds. */
const STEP_AT = [0, 3.2, 6.4];

/** Downloads a locked file, in this page (no new tab). */
function download(name: string, file: object) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Findings({ scan, shown }: { scan: Scan; shown: number }) {
  return (
    <ol className="s8__findings">
      {scan.findings.slice(0, shown).map((f) => (
        <li key={f.part} className={"s8__finding s8__finding--" + (f.kind === "weak" ? "old" : "new")}>
          <span className="s8__finding-line">{f.detail.split(" The label says")[0]}</span>
          {f.read && (
            <span className="s8__read">
              <span className="s8__hex mono">{f.read}</span>
              <span className="secondary">Read: {f.readWhat}</span>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Scene 8: lock your own statement, for real, in this browser. Nothing is sent anywhere and nothing is stored. */
export function OwnScene({ ref, next, mode }: ViewProps<OwnSceneHandle>) {
  const [phase, setPhase] = useState<Phase>("make");
  const [form, setForm] = useState<Form>(startForm);
  const [today, setToday] = useState<Today | null>(null);
  const [fresh, setFresh] = useState<Fresh | null>(null);
  const [scan1, setScan1] = useState<Scan | null>(null);
  const [scan2, setScan2] = useState<Scan | null>(null);
  const [steps, setSteps] = useState(0); // how many of the three steps show
  const [shown, setShown] = useState(0); // how many findings show
  const [card, setCard] = useState<StatementState>("open");
  const [instantCard, setInstantCard] = useState(true);
  const [items, setItems] = useState<Item[]>([]);
  const [scanAt, setScanAt] = useState<string | undefined>(undefined);
  const [flatBox, setFlatBox] = useState(() => reducedMotion());
  const gen = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timers = useRef<number[]>([]);
  const formRef = useRef(form);
  formRef.current = form;
  const todayRef = useRef<Today | null>(null);
  const freshRef = useRef<Fresh | null>(null);

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  /** Runs after everything queued so far; drops out if the scene moved on meanwhile. */
  const enqueue = (fn: (ok: () => boolean) => Promise<unknown>) => {
    const g = gen.current;
    const ok = () => gen.current === g;
    queue.current = queue.current.then(() => (ok() ? fn(ok) : undefined)).catch(() => undefined);
  };
  /** Shows the three steps one after another (or all at once). */
  const reveal = (instant: boolean, onCard: () => void) => {
    if (instant) {
      setSteps(3);
      onCard();
      return;
    }
    setSteps(1);
    later(STEP_AT[1] * 1000, () => {
      setSteps(2);
      onCard();
    });
    later(STEP_AT[2] * 1000, () => {
      setSteps(3);
      cue("clunk");
    });
  };
  const runScan = (file: object): Scan => {
    const text = JSON.stringify(file, null, 2);
    const t0 = performance.now();
    const findings = scanFile("my-statement.json", text) as Finding[];
    return { findings, ms: performance.now() - t0 };
  };
  const showFindings = (instant: boolean) => {
    if (instant) return setShown(3);
    setShown(0);
    [0, 1, 2].forEach((i) => later(300 + i * 700, () => setShown(i + 1)));
  };

  useImperativeHandle(ref, () => ({
    make() {
      clearTimers();
      gen.current++;
      setPhase("make");
      setToday(null);
      setFresh(null);
      todayRef.current = null;
      freshRef.current = null;
      setScan1(null);
      setScan2(null);
      setSteps(0);
      setShown(0);
      setInstantCard(true);
      setCard("open");
    },
    lockToday(instant) {
      setPhase("today");
      setSteps(0);
      enqueue(async (ok) => {
        const l = await lockToday(toStatement(formRef.current), await bankIdentity("rsa-pss"));
        const r = { ...l, check: await verifyFile(l.file, (await bankIdentity("rsa-pss")).trust, l.secrets) };
        if (!ok()) return;
        todayRef.current = r;
        setToday(r);
        setInstantCard(instant);
        reveal(instant, () => setCard("rsa"));
      });
    },
    scan(instant) {
      setPhase("scan");
      enqueue(async (ok) => {
        if (!ok() || !todayRef.current) return;
        setScan1(runScan(todayRef.current.file));
        showFindings(instant);
      });
    },
    relock(instant) {
      setPhase("relock");
      setSteps(0);
      enqueue(async (ok) => {
        const l = await lockNew(toStatement(formRef.current), await bankIdentity("ml-dsa-65"));
        const r = { ...l, check: await verifyFile(l.file, (await bankIdentity("ml-dsa-65")).trust, l.secrets) };
        if (!ok()) return;
        freshRef.current = r;
        setFresh(r);
        setInstantCard(true);
        reveal(instant, () => setCard("lattice"));
      });
    },
    scanAgain(instant) {
      setPhase("again");
      enqueue(async (ok) => {
        if (!ok() || !freshRef.current) return;
        setScan2(runScan(freshRef.current.file));
        showFindings(instant);
      });
    },
    end() {
      setPhase("end");
      // The report and the inventory are the bank's, as the scanner sees it now.
      getScan()
        .then((s) => {
          setScanAt(s.at);
          setItems(s.items);
        })
        .catch(() => setItems([]));
    },
  }));

  // ---- the live card: built from the form as they type ----
  const st = toStatement(form);
  const rows: Row[] = [
    { label: `${st.name || "Your name"} · ${st.account} account`, amount: "", kind: "name" },
    ...st.rows.map((r: { label: string; amount: number }) => ({ label: r.label || "—", amount: rupees(r.amount) })),
    { label: "Closing balance", amount: rupees(closing(st)), kind: "total" },
  ];
  const locked = fresh && (phase === "relock" || phase === "again") ? fresh : today;
  // Each row locked shows a slice of the real ciphertext.
  const ct = locked ? b64(locked.values.ciphertext) : "";
  const ciphers = rows.map((_, i) => ct.slice(i * 21, i * 21 + 21) || ct.slice(0, 21));

  const setRow = (i: number, k: "label" | "amount", v: string) => setForm((f) => ({ ...f, rows: f.rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
  const editing = phase === "make";

  if (phase === "end") {
    // V9 2.4: before → after comes from Scene 7's migration records, not from guesses.
    return (
      <div className="s8 s8--end">
        <p className="s8__name-big">Relock</p>
        <div className="s8__end-buttons">
          <Button quiet onClick={() => printReport(items, getMigrations(), scanAt)}>
            Print the report
          </Button>
          <Button quiet onClick={() => downloadCbom(items)}>
            Download inventory (CBOM)
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={"s8" + (phase === "scan" || phase === "again" ? " s8--scan" : "")}>
      {/* ---- left: the form, then the card ---- */}
      <div className="s8__left">
        {phase === "scan" && scan1 ? (
          <Findings scan={scan1} shown={shown} />
        ) : phase === "again" && scan2 ? (
          <Findings scan={scan2} shown={shown} />
        ) : editing ? (
          <form className="s8__form" onSubmit={(e) => (e.preventDefault(), next())} aria-label="Make a statement">
            <div className="s8__who">
              <input aria-label="Name" placeholder="Name" value={form.name} maxLength={LIMITS.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="off" />
              <select aria-label="Account type" value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value as Form["account"] })}>
                <option value="savings">Savings</option>
                <option value="current">Current</option>
              </select>
            </div>
            {form.rows.map((r, i) => (
              <div className="s8__row" key={i}>
                <input aria-label={`Row ${i + 1}: what`} value={r.label} maxLength={LIMITS.label} onChange={(e) => setRow(i, "label", e.target.value)} autoComplete="off" />
                <input aria-label={`Row ${i + 1}: amount in rupees`} className="mono" inputMode="numeric" value={r.amount} maxLength={7} onChange={(e) => setRow(i, "amount", e.target.value.replace(/[^\d]/g, ""))} autoComplete="off" />
                <Button quiet onClick={() => setForm({ ...form, rows: form.rows.filter((_, j) => j !== i) })} aria-label={`Remove row ${i + 1}`}>
                  Remove
                </Button>
              </div>
            ))}
            <div className="s8__form-end">
              {form.rows.length < MAX_ROWS && (
                <Button quiet onClick={() => setForm({ ...form, rows: [...form.rows, { label: "", amount: "" }] })}>
                  Add a row
                </Button>
              )}
              <Button main onClick={next}>
                Lock it
              </Button>
            </div>
            <p className="s8__note">Made-up details only. Nothing leaves this page.</p>
          </form>
        ) : (
          <Steps phase={phase} steps={steps} today={today} fresh={fresh} />
        )}
        {mode === "drive" && (phase === "today" || phase === "relock") && steps >= 3 && (
          <div className="s8__next">
            <Button main onClick={next}>
              {phase === "today" ? "Run the weak lock detector" : "Scan again"}
            </Button>
          </div>
        )}
      </div>

      {/* ---- right: the card, then what the scanner read ---- */}
      <div className="s8__right">
        {(phase === "make" || phase === "today" || phase === "relock") && (
          <div className="s8__card">
            <Statement state={card} instant={instantCard} rows={rows} ciphers={ciphers} sub="Statement · made up" />
          </div>
        )}
        {(phase === "today" || phase === "relock") && (
          <figure className="s8__box3d" aria-hidden="true">
            {flatBox ? (
              <Lock2D steps={steps} kind={phase === "today" ? "old" : "new"} />
            ) : (
              <Suspense fallback={<Lock2D steps={steps} kind={phase === "today" ? "old" : "new"} />}>
                <Lock3D steps={steps} kind={phase === "today" ? "old" : "new"} onFail={() => setFlatBox(true)} />
              </Suspense>
            )}
          </figure>
        )}
        {(phase === "scan" || phase === "again") && <Steps phase={phase} steps={steps} today={today} fresh={fresh} />}
        {phase === "scan" && scan1 && (
          <div className="s8__scan">
            {shown >= 3 && (
              <>
                <p className="s8__time">
                  Found in <span className="mono">{Math.max(1, Math.round(scan1.ms))}</span> ms, measured on this laptop.
                </p>
                <div className="s8__actions">
                  <Button main onClick={next}>
                    Relock it
                  </Button>
                  <Button quiet onClick={() => today && download("my-statement-locked-today.json", today.file)}>
                    Download my locked file
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
        {phase === "again" && scan2 && (
          <div className="s8__scan">
            {shown >= 3 && (
              <>
                <div className="s8__actions">
                  <Button quiet onClick={() => fresh && download("my-statement-relocked.json", fresh.file)}>
                    Download my locked file (new lock)
                  </Button>
                  <Button quiet onClick={() => today && download("my-statement-locked-today.json", today.file)}>
                    Download the old one
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** The three steps, with the real values, shortened (first 8 and last 4 hex characters). */
/** V9 2.1: three separate answers, each a word with its mark, then one line saying why. */
function Checks({ c, keyId }: { c: Checked; keyId: string }) {
  const parts = [
    ["Integrity", c.integrity],
    ["Authenticity", c.authenticity],
    ["Decryption", c.decryption],
  ] as const;
  const failed = parts.find(([, r]) => !r.ok);
  return (
    <div className="s8__checks">
      <ul aria-label="Three checks">
        {parts.map(([name, r]) => (
          <li key={name} className={r.ok ? "safe-word" : "risk-word"} title={r.why}>
            {r.ok ? "✓" : "✗"} {name}
          </li>
        ))}
      </ul>
      <p className="secondary">{failed ? `${failed[0]}: ${failed[1].why}` : `Checked against the pinned bank, key ${keyId.slice(0, 8)}…`}</p>
    </div>
  );
}

function Steps({ phase, steps, today, fresh }: { phase: Phase; steps: number; today: Today | null; fresh: Fresh | null }) {
  if (today && phase === "today") {
    const v = today.values;
    return (
      <ol className="s8__steps">
        <li className="s8__reminder secondary">{REMINDERS.threeJobs}</li>
        <li className="s8__step s8__step--old">
          <h3>1. Share a key: X25519</h3>
          <p className="mono">You: {short(v.youPublic)}</p>
          <p className="mono">Bank: {short(v.bankPublic)}</p>
          <p>
            Both work out <span className="mono">{short(v.youShared)}</span> {v.match ? <span className="s8__ok">Match ✓</span> : "No match"}
          </p>
          <p className="secondary">The key itself was never sent.</p>
        </li>
        {steps >= 2 && (
          <li className="s8__step s8__step--safe">
            <h3>2. Lock it: AES-256-GCM</h3>
            <p>
              Key from HKDF-SHA-256: <span className="mono">{short(v.aesKey)}</span>
            </p>
            <p>
              Tamper seal, 16 bytes: <span className="mono">{short(v.tag)}</span>
            </p>
          </li>
        )}
        {steps >= 3 && (
          <li className="s8__step s8__step--old">
            <h3>3. The bank's stamp: RSA-2048</h3>
            <p>
              Stamp, {v.signature.length} bytes: <span className="mono">{short(v.signature)}</span>
            </p>
            <Checks c={today.check} keyId={today.trust.keyId} />
          </li>
        )}
      </ol>
    );
  }
  if (fresh && phase === "relock") {
    const v = fresh.values;
    return (
      <ol className="s8__steps">
        <li className="s8__reminder secondary">{REMINDERS.threeJobs}</li>
        <li className="s8__step s8__step--new">
          <h3>1. Share a key: X-Wing (ML-KEM-768 + X25519)</h3>
          <p>
            Bank's key, {v.bankPublic.length.toLocaleString("en-US")} bytes: <span className="mono">{short(v.bankPublic)}</span>
          </p>
          <p>
            Your ciphertext, {v.cipherText.length.toLocaleString("en-US")} bytes: <span className="mono">{short(v.cipherText)}</span>
          </p>
          <p>
            Both work out <span className="mono">{short(v.youShared)}</span> {v.match ? <span className="s8__ok">Match ✓</span> : "No match"}
          </p>
        </li>
        {steps >= 2 && (
          <li className="s8__step s8__step--safe">
            <h3>2. AES-256-GCM stays</h3>
            <p>AES was never the problem. Locked again under the new key.</p>
          </li>
        )}
        {steps >= 3 && (
          <li className="s8__step s8__step--new">
            <h3>3. The bank's stamp: ML-DSA-65</h3>
            <p>
              Key {v.dsaPublic.length.toLocaleString("en-US")} bytes, stamp {v.signature.length.toLocaleString("en-US")} bytes
            </p>
            <Checks c={fresh.check} keyId={fresh.trust.keyId} />
          </li>
        )}
      </ol>
    );
  }
  // Scanning: the steps give way to a short recap of what's in the file.
  if (phase === "scan" || phase === "again") {
    const f = phase === "scan" ? today : fresh;
    return (
      <div className="s8__file">
        <h3>The locked file</h3>
        <p className="secondary">{phase === "scan" ? `${FORMAT}: the ciphertext, its IV and seal, both X25519 public keys, the bank's RSA public key and key ID, the stamp over all of it.` : `${FORMAT}: the ciphertext, its IV and seal, the 1,120-byte X-Wing ciphertext, the X-Wing key as two PEM keys, the bank's ML-DSA-65 key and key ID, the stamp over all of it.`}</p>
        {f && (
          <p className="mono s8__file-size">
            {JSON.stringify(f.file).length.toLocaleString("en-US")} bytes
          </p>
        )}
      </div>
    );
  }
  return <p className="secondary">Locking…</p>;
}
