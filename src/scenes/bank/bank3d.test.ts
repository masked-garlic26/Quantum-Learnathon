// V9 1.8: the 3D bank has a padlock for every room, and nothing in Scene 3 or
// Scene 7's 3D loads unless the scene is open (lazy imports).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROWS } from "../../core/scan.mjs";
import { roomGrid } from "./Bank2D";

describe("the 3D bank", () => {
  it("has a place for every room on the list", () => {
    for (let n = 1; n <= 20; n++) {
      const g = roomGrid(n);
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n);
      expect(g.cols).toBeLessThanOrEqual(5);
    }
    expect(ROWS.length).toBe(11);
  });
  it("three.js views are loaded lazily, per scene", () => {
    const bank = readFileSync(new URL("./BankScene.tsx", import.meta.url), "utf8");
    const s3 = readFileSync(new URL("../listener/ListenerScene.tsx", import.meta.url), "utf8");
    expect(bank).toMatch(/lazy\(\(\) => import\("\.\/Bank3D"\)\)/);
    expect(s3).toMatch(/lazy\(\(\) => import\("\.\/Walk3D"\)\)/);
    expect(bank).not.toMatch(/from "three"/);
    expect(s3).not.toMatch(/from "three"/);
  });
  it("every 3D view disposes what it made and has a flat fallback", () => {
    for (const f of ["./Bank3D.tsx", "../listener/Walk3D.tsx", "../grid/Grid3D.tsx"]) {
      const src = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(src, f).toMatch(/renderer\.dispose\(\)/);
      expect(src, f).toMatch(/cancelAnimationFrame/);
    }
    expect(readFileSync(new URL("./Bank2D.tsx", import.meta.url), "utf8")).toMatch(/export function Bank2D/);
    expect(readFileSync(new URL("./Bank2D.tsx", import.meta.url), "utf8")).not.toMatch(/from "three"/);
    expect(readFileSync(new URL("../listener/Walk2D.tsx", import.meta.url), "utf8")).not.toMatch(/Walk3D"/);
  });
});
