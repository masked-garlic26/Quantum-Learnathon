// V9 1.7: every coloured text token meets 4.5:1 on both backgrounds, and
// colour is never the only signal for a status.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
const token = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`no --${name}`);
  return m[1];
};
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe("colour contrast (WCAG 2.x, 4.5:1 for text)", () => {
  const backgrounds = ["bg", "raised"];
  const texts = ["text", "text-2", "risk", "safe", "secret"];
  for (const t of texts)
    for (const b of backgrounds)
      it(`--${t} on --${b}`, () => {
        expect(contrast(token(t), token(b))).toBeGreaterThanOrEqual(4.5);
      });
  it("burgundy is #6b0f26 and reads about 8:1 on the cream", () => {
    expect(token("secret").toLowerCase()).toBe("#6b0f26");
    expect(contrast(token("secret"), token("raised"))).toBeGreaterThan(8);
  });
  it("the lighter burgundy is only for lines and fills, never text", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".css")) files.push(p);
      }
    };
    walk(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/(^|[^-])color:\s*var\(--secret-line\)/m);
    }
  });
});

describe("statuses always carry a word", () => {
  it("no coloured status class sits on an empty element", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".tsx")) files.push(p);
      }
    };
    walk(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
    expect(files.length).toBeGreaterThan(20);
    const selfClosing = /<\w+[^>]*className=[^>]*\b(state--risk|state--safe|risk-word|safe-word|secret-word)\b[^>]*\/>/;
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(selfClosing);
  });
});
