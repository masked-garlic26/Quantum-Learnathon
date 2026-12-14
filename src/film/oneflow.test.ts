// E9: everything happens inside the app, in one flow. No step in Film or
// Drive opens another window, tab or address: the source never asks for one.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "..");
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return files(p);
    return /\.(tsx?|mjs)$/.test(d.name) && !/\.test\./.test(d.name) ? [p] : [];
  });

describe("one flow", () => {
  it("never opens a new window or tab", () => {
    const found = files(SRC).filter((f) => /window\.open\(|target=["{]_blank|target: ?["']_blank/.test(fs.readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });

  it("never links to the bank's site or the wiretap", () => {
    const found = files(SRC).filter((f) => /127\.0\.0\.1:844[34]/.test(fs.readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });
});
