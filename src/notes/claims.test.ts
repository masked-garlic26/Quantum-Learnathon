// V9, CRIT-15: the "never claim" list and the teaching rule's banned words,
// checked across every screen's source and the spoken script.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(tsx?|mjs)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}

/** Text a person can see: string literals and JSX text, not code comments. */
function visibleText(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

const NEVER = [
  /no computer (today )?can/i,
  /unbreakable/i,
  /nobody can open/i,
  /can't open/i,
  /age of the universe/i,
  /every step (at once|into one)/i,
  /tries every answer/i,
  /is FIPS[- ]validated/i,
  /\bsignatures? (get|gets|are|is) decrypted/i,
  /quantum speed-?up is shown/i,
  /safe from quantum computers/i,
  /safe from Shor/i,
  /\bobviously\b/i,
  /\bsimply\b/i,
  /\bas you know\b/i,
  /\bperfect score\b|100\/100|guaranteed to win/i,
];

describe("never claim (V9 section 2.4)", () => {
  const sources = [...files(path.join(ROOT, "src")), path.join(ROOT, "docs/DEMO.md")];
  for (const re of NEVER) {
    it(`nothing on screen or in the script says ${re}`, () => {
      const hits = sources.filter((f) => re.test(visibleText(readFileSync(f, "utf8"))));
      expect(hits.map((h) => path.relative(ROOT, h))).toEqual([]);
    });
  }
});
