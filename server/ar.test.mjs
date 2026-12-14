// V11 section 5: the AR server serves only public/ar/, and the main demo stays on 127.0.0.1.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { arFile, arHandler, readArStatus } from "./ar-server.mjs";
import { HOST } from "./live.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "relock-ar-"));
fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html><title>AR</title>");
fs.mkdirSync(path.join(dir, "models"));
fs.writeFileSync(path.join(dir, "models", "bank.glb"), "glb");
fs.writeFileSync(path.join(dir, ".secret.json"), "{}");
fs.writeFileSync(path.join(dir, "notes.md"), "no");
fs.writeFileSync(path.join(path.dirname(dir), "outside.html"), "outside");

async function get(server, p, method = "GET") {
  const { port } = server.address();
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port, path: p, method }, (r) => {
      let body = "";
      r.on("data", (c) => (body += c));
      r.on("end", () => resolve({ status: r.statusCode, body }));
    });
    req.end();
  });
}

describe("V11 AR server scope", () => {
  it("serves gallery files and nothing outside public/ar/ (404)", async () => {
    const server = http.createServer(arHandler(dir));
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      expect((await get(server, "/")).status).toBe(200);
      expect((await get(server, "/index.html")).status).toBe(200);
      expect((await get(server, "/models/bank.glb")).status).toBe(200);
      for (const p of ["/../outside.html", "/%2e%2e/outside.html", "/..%2Foutside.html", "/.secret.json", "/notes.md", "/models", "/api/status", "/api/scan", "/nope.glb", "/models/..%5C..%5Coutside.html"]) {
        expect((await get(server, p)).status, p).toBe(404);
      }
      expect((await get(server, "/index.html", "POST")).status).toBe(404);
    } finally {
      server.close();
    }
  });

  it("arFile never resolves outside the folder", () => {
    expect(arFile("/../../package.json", dir)).toBeNull();
    expect(arFile("/%00index.html", dir)).toBeNull();
    expect(arFile("/index.html", dir)).toBe(path.join(dir, "index.html"));
  });

  it("reports off when npm run ar isn't running", async () => {
    expect(await readArStatus(1)).toEqual({ on: false });
  });
});

describe("V11: the main demo binds to 127.0.0.1 only", () => {
  it("every listen in the demo server uses 127.0.0.1", () => {
    expect(HOST).toBe("127.0.0.1");
    const root = path.resolve(import.meta.dirname, "..");
    for (const f of ["server/index.mjs", "server/live.mjs"]) {
      const src = fs.readFileSync(path.join(root, f), "utf8");
      const listens = [...src.matchAll(/\.listen\(([^)]*)\)/g)].map((m) => m[1]);
      expect(listens.length, f).toBeGreaterThan(0);
      for (const l of listens) expect(l, `${f}: listen(${l})`).toMatch(/HOST/);
    }
    expect(fs.readFileSync(path.join(root, "vite.config.ts"), "utf8")).toMatch(/host: "127\.0\.0\.1"/);
  });
});
