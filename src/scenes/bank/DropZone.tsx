import { useState } from "react";
import { ACCEPTED, STATE, fileStatus, rowState } from "../../core/scan.mjs";
import type { Finding, Item } from "./api";

/**
 * Try it yourself: drop in a file and it is scanned on the spot, in the
 * browser. Files never leave the browser.
 */
export function DropZone({ onResult }: { onResult: (row: Item) => void }) {
  const [over, setOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const take = async (files: FileList | null) => {
    setOver(false);
    for (const f of Array.from(files ?? [])) {
      // Format and size are checked before anything is read.
      const pre = fileStatus(f.name, "", f.size);
      if (pre.state === STATE.unsupported || (pre.state === STATE.notScanned && f.size > 0)) {
        setNote(`${f.name}: ${pre.state}. ${pre.why}.`);
        continue;
      }
      const status = fileStatus(f.name, await f.text(), f.size);
      if (status.state === STATE.notScanned) {
        setNote(`${f.name}: ${status.state}. ${status.why}.`);
        continue;
      }
      const findings = status.findings as Finding[];
      const state = rowState(findings) as Item["state"];
      const weak = findings.filter((x) => x.kind === "weak");
      const shown = weak.length ? weak : findings;
      setNote(null);
      onResult({
        id: `drop-${f.name}-${Date.now()}`,
        name: f.name,
        files: [f.name],
        state,
        lock: [...new Set(shown.map((x) => x.lock))].join(", "),
        line: shown.length === 1 ? shown[0].line ?? null : null,
        plain:
          status.state === STATE.unknown
            ? status.why
            : state === "weak"
            ? `${[...new Set(shown.map((x) => x.lock))].join(", ")}${shown.length === 1 && shown[0].line ? `, line ${shown[0].line}` : ""}`
            : state === "pq"
              ? "Already on the new lock"
              : state === "safe"
                ? "No public-key lock (symmetric only)"
                : status.why,
        fix: "team",
        scene: null,
        findings,
      });
    }
  };

  return (
    <label
      className={"s7__drop" + (over ? " s7__drop--over" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        take(e.dataTransfer.files);
      }}
    >
      <input type="file" accept={ACCEPTED.join(",")} multiple onChange={(e) => take(e.currentTarget.files)} hidden />
      <span>Drop in a file</span>
      <span className="secondary s7__drop-note">{note ?? "Scanned here, in the browser. It never leaves this page."}</span>
    </label>
  );
}
