# Relock Visual (V11): progress

Prompt: `RELOCK_VISUAL_PROMPT_V11.md.pdf` (fast build). Replaces V10.

## 1.1 Starting point (2026-12-14)

- No `.git` folder: ran `git init`, committed everything as "Visual: starting point" (b5552f4).
- `.gitignore` already excluded `bank/`, keys (`**/keys/`, `*.pem`, `*passphrase*`), captured traffic (`**/collected/`, `*.bin`), `node_modules/`, `dist/` and `.venv*/`.
- `npm install`: already installed. `npm test`: **24 files, 240 tests, all passed** (5.5 s). `npm run build`: **passes** (one chunk-size warning, as in V9).
- Ports moved so this version and the original can run side by side: app **4273**, bank **8543**, wiretap **8544** (Vite dev 5273).
  Note: a `bank/` folder made before the move still says `https://127.0.0.1:8443` in its settings file; `npm run make-bank` (or deleting `bank/`) makes it again with 8543.

## 1.2 Shared stage (`src/stage3d/`)

- `core/stage.ts`: `createStage()`: one renderer, fog, warm key light, cool rim light, one soft shadow light, dim fill; GSAP camera shots (`stage.defineShots`, `stage.shot(name)`; reduced motion makes every move a cut); `stage.onFrame`; crisp HTML labels pinned to 3D points (`stage.label`, 18px or more, on a dark panel); `track()` and a `dispose()` that frees every geometry, material, texture, label and the renderer. Throws `WebGLUnavailable` when there is no WebGL.
- `core/bloom.ts`: `UnrealBloomPass` from `three/examples/jsm`, at half resolution, with `OutputPass`.
- `core/quality.ts`: automatic quality; steps down bloom, then shadows, then particles; the **Q** key cycles Auto / High / Low; pixel-ratio cap 1.5.
- `core/palette.ts`: stage colours and the six shared materials (matte grey, glow rust, glow sage, glow burgundy, quantum gold, paper); the legend.
- `core/models.ts`: beam, instanced particle stream, pulse ring, padlock, statement sheet, bank (11 rooms), the Listener, the Collector figure. They take a `Kit`, so the AR export builds the same models.
- `core/Stage3D.tsx`: React wrapper; shows the scene's 2D view if WebGL fails. `core/Legend.tsx`: legend and honesty line.
- `flags.ts`: one line per scene (3D or 2D). `?flat` forces 2D everywhere.
- `scripts/walk3d.mjs`: headless Chrome/Edge run of one scene in Film or Drive at any size, with screenshots, console errors, requests outside 127.0.0.1 and frame rate.
- Tests: `src/stage3d/core/stage.test.ts`: create/dispose across 20 scene changes (no leak), WebGL fallback, quality stepping, Q toggle, pixel-ratio cap.

## Scenes

| Scene | Flag | Status |
|---|---|---|
| Landing | 2D | not started |
| 1 | 2D | not started |
| 2 | 2D | not started |
| 3 | 2D | not started |
| 4 | 2D | not started |
| 5 | 2D | not started |
| 6 | 2D | not started |
| 7 | 2D | not started |
| 8 | 2D | not started |
| AR | off | not started |
