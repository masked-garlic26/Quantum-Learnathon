import { useEffect, useState } from "react";
import { hex4, type RelockResult } from "./api";
import { classifyGroup } from "../../core/tlsgroups.mjs";

export type FilesStory = { kind: "files"; results: RelockResult[]; backup: RelockResult | null; instant: boolean };
export type WebsiteStory = { kind: "website"; result: RelockResult; before: number | null; after: number | null; instant: boolean };
export type Story = FilesStory | WebsiteStory;

const bytes = (n?: number) => (n === undefined ? "" : `${n.toLocaleString("en-US")} bytes`);

/** When each stage of the first statement starts, in seconds (Film pace). */
const STAGES = [0, 1.1, 2.1, 3.1, 3.9, 5.2];

/**
 * Relocking, shown one row at a time. Files: the first statement in full (its
 * key lifts out of the old RSA-2048 envelope and into the new one, with the
 * real sizes; it opens to the same contents), then the rest quickly.
 * Website: the setting line, and the proof the wiretap read off the wire.
 * Click to skip ahead in Drive.
 */
export function RelockStory({ story }: { story: Story }) {
  const [stage, setStage] = useState(story.instant ? STAGES.length - 1 : 0);
  const [flipped, setFlipped] = useState(story.instant ? 99 : 0);

  useEffect(() => {
    if (story.kind !== "files" || story.instant) return;
    const t = STAGES.slice(1).map((s, i) => window.setTimeout(() => setStage(i + 1), s * 1000));
    // then the other five statements and the backup, quickly
    const rest = Array.from({ length: 8 }, (_, i) => window.setTimeout(() => setFlipped(i + 1), (STAGES[5] + 0.2 + i * 0.16) * 1000));
    return () => [...t, ...rest].forEach((x) => window.clearTimeout(x));
  }, [story]);

  const skip = () => {
    setStage(STAGES.length - 1);
    setFlipped(99);
  };

  if (story.kind === "website") {
    const r = story.result;
    return (
      <div className="s7story" role="status">
        <p className="s7story__line mono" title="website/settings.json">
          <span className="s7story__old">{r.lineBefore}</span>
          <span className="s7story__arrow" aria-hidden="true">
            →
          </span>
          <span className="s7story__new">{r.lineAfter}</span>
        </p>
        {story.before != null && (
          <p className="s7story__proof">
            Read off the wire. Bank's reply: key share{" "}
            <span className="s7story__proof--old">
              <span className="mono">{hex4(story.before)}</span> ({classifyGroup(story.before).name}, {classifyGroup(story.before).short})
            </span>
          </p>
        )}
        {story.after != null ? (
          <>
            <p className="s7story__proof">
              Now:{" "}
              <span className="s7story__proof--new">
                <span className="mono">{hex4(story.after)}</span> ({classifyGroup(story.after).name}, {classifyGroup(story.after).short})
              </span>
            </p>
            <p className="s7story__done">The site never went down.</p>
          </>
        ) : (
          <p className="secondary">Waiting for the next visit…</p>
        )}
      </div>
    );
  }

  const first = story.results[0];
  // The other statements, then the backup's slot (sage once the server has relocked it).
  const others = [...story.results.slice(1).map((r) => r.path), "backup"];
  return (
    <div className="s7story" role="status" onClick={skip}>
      <h3 className="s7story__file mono">{first.path}</h3>
      <div className="s7story__file-parts">
        {/* the data: AES-256, safe all along */}
        <div className="s7story__box">
          <span className="s7story__box-name">AES-256</span>
          <span className="s7story__box-sub">safe</span>
          <span className="s7story__size">{bytes(first.dataBytes)}</span>
        </div>
        {/* the small lock on its key: the old envelope, the key, the new envelope */}
        <div className="s7story__envs">
          <div className={"s7story__env s7story__env--old" + (stage >= 4 ? " s7story__env--gone" : "")}>
            <span>RSA-2048</span>
            <span className="s7story__size">{bytes(first.wrapBefore)}</span>
          </div>
          <div className={"s7story__env s7story__env--new grained" + (stage >= 2 ? " s7story__env--on" : "")}>
            <span>
              X-Wing <span className="s7story__nowrap">(ML-KEM-768 + X25519)</span>
            </span>
            <span className="s7story__size">{bytes(first.wrapAfter)}</span>
          </div>
          <div className={"s7story__key s7story__key--" + (stage === 0 ? "in-old" : stage === 1 ? "lifted" : "in-new")} aria-hidden="true">
            <svg viewBox="0 0 28 12">
              <circle cx="6" cy="6" r="4.5" />
              <path d="M10.5 6 H26 M21 6 V10 M25 6 V9" />
            </svg>
          </div>
        </div>
      </div>
      {stage >= 3 && <p className="s7story__check">Opens to the same contents ✓</p>}
      {stage >= 5 && (
        <p className="s7story__rest">
          <span className="s7story__marks" aria-hidden="true">
            {others.map((o, i) => (
              <span key={o} className={"s7story__mark" + (i < flipped && (o !== "backup" || story.backup) ? " s7story__mark--new grained" : "")} />
            ))}
          </span>
          <span>
            {story.results.length - 1} more and the backup
          </span>
        </p>
      )}
    </div>
  );
}
