// V9 1.9: the release archive never carries keys, the passphrase, captured
// traffic or local tooling, and the .gitignore keeps them out of commits.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FORBIDDEN, plan } from "../../scripts/release-zip.mjs";

const forbidden = (p: string) => (FORBIDDEN as RegExp[]).some((r) => r.test(p));

describe("release archive", () => {
  it("refuses the sample bank, keys, PEM files, passphrases, captured traffic, venvs, builds", () => {
    for (const p of ["bank/keys/bank.pem", "bank/vault-passphrase.txt", "bank/collected/visit-1.bin", ".venv-qiskit/Lib/x.py", "node_modules/a/b.js", "dist/index.html", "quantum/.tmp/a", "quantum/__pycache__/x.pyc", "website/certificate.pem", ".env"])
      expect(forbidden(p), p).toBe(true);
  });
  it("keeps the source, including the bank scene's code and the Aer artifacts", () => {
    for (const p of ["src/scenes/bank/BankScene.tsx", "server/bank-server.mjs", "quantum/artifacts/shor/N55-a12.json", "docs/DEMO.md", "package.json"]) expect(forbidden(p), p).toBe(false);
  });
  it("nothing committed today breaks the rules", () => {
    const { files, bad } = plan();
    expect(files.length).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  });
  it(".gitignore covers keys, passphrases, traffic, venvs, caches, builds, OS and editor files", () => {
    const gi = readFileSync(new URL("../../.gitignore", import.meta.url), "utf8");
    for (const line of ["node_modules/", "dist/", "/bank/", "**/keys/", "*.pem", "*passphrase*", "**/collected/", ".venv*/", "__pycache__/", "quantum/.tmp/", "release/", ".vscode/", "Thumbs.db"])
      expect(gi).toContain(line);
  });
});
