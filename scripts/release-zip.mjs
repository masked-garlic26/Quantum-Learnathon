// npm run release-zip: a clean source archive of the committed tree.
//
// Uses `git archive`, so only committed files go in: never bank/ (keys,
// passphrase, captured traffic), node_modules/, dist/, .venv*/ or anything
// else the .gitignore keeps out. Then it lists the archive and refuses to
// keep it if any forbidden path slipped in. Uncommitted changes are not
// included; the script says so if there are any.
//
// Output: release/relock-<short commit>.zip (release/ is ignored by git).

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

/** Paths that must never be in a release. Exported for the test. */
export const FORBIDDEN = [
  /^bank\//, // the sample bank (keys, passphrase, captured traffic); src/scenes/bank/ is code
  /(^|\/)keys\//,
  /\.pem$/i,
  /passphrase/i,
  /(^|\/)collected\//,
  /\.bin$/i,
  /(^|\/)\.venv[^/]*\//,
  /(^|\/)node_modules\//,
  /(^|\/)dist\//,
  /__pycache__|\.pyc$/,
  /(^|\/)quantum\/\.tmp\//,
  /\.env$/,
];

/** The paths that would go in, and any that break the rules. */
export function plan() {
  const files = git("ls-files").split("\n").filter(Boolean);
  const bad = files.filter((f) => FORBIDDEN.some((r) => r.test(f)));
  return { files, bad };
}

function main() {
  const { files, bad } = plan();
  if (bad.length) {
    console.error("Refusing to package. These committed files must not be released:\n  " + bad.join("\n  "));
    process.exit(1);
  }
  const dirty = git("status", "--porcelain", "--untracked-files=no");
  if (dirty) console.warn("Note: uncommitted changes are not in the archive:\n" + dirty);
  const sha = git("rev-parse", "--short", "HEAD");
  const out = join("release", `relock-${sha}.zip`);
  mkdirSync("release", { recursive: true });
  rmSync(out, { force: true });
  execFileSync("git", ["archive", "--format=zip", `--prefix=relock-${sha}/`, "-o", out, "HEAD"]);
  // double-check the archive itself: list what is really inside (bsdtar reads zip)
  let listed = files;
  try {
    const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
    listed = execFileSync(tar, ["-tf", out], { encoding: "utf8" }).split("\n").filter(Boolean).map((f) => f.replace(/^relock-[^/]+\//, ""));
  } catch {
    console.warn("Note: no tar to list the zip; checked the committed file list instead.");
  }
  const leaked = listed.filter((f) => FORBIDDEN.some((r) => r.test(f)));
  if (leaked.length) {
    rmSync(out, { force: true });
    console.error("Removed the archive: forbidden paths found:\n  " + leaked.join("\n  "));
    process.exit(1);
  }
  console.log(`${out}: ${files.length} files, ${(statSync(out).size / 1024).toFixed(0)} KB, from commit ${sha}.`);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("release-zip.mjs")) main();
