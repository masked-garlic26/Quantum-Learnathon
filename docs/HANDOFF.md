# Handoff

Where things stand right now, for whoever picks this up next.

## What this is

Relock: a hackathon demo, offline on 127.0.0.1. A short film in eight scenes (Film plays itself; Drive lets you take the controls), then a live sample bank that Relock scans and relocks, and a scene where you lock your own statement.

- Prompts: `RELOCK_MASTER_PROMPT_V5.pdf` (the build), `RELOCK_CHANGES_V7.md.pdf` (round 2, groups A to G), then `RELOCK_MASTER_PROMPT_V9.md.pdf` (accuracy, real Shor, teaching, 3D). See `docs/PROGRESS.md` for what is done; `docs/V9_AUDIT.md` for the starting state.
- The science and its limits: `docs/SCIENTIFIC_MODEL.md`, sources in `docs/SCIENTIFIC_SOURCES.md`, the crypto in `docs/CRYPTO_DESIGN.md`, test evidence in `docs/TEST_EVIDENCE_V9.md`.
- Decisions, one line each: `docs/DECISIONS.md`. Spoken script, word for word: `docs/DEMO.md`. Stage checklist: `docs/CHECKLIST.md`.

## Running it

- `npm run dev`: the app on http://127.0.0.1:5273, with the API on 4273, the bank's HTTPS site on 8543 and the wiretap on 8544. Restart it after changing anything in `server/` (the API's modules are cached).
- `npm run demo`: builds, prints "Open Relock: http://127.0.0.1:4273" and opens it.
- `npm test` (Vitest) and `npm run build` (`tsc -b` + Vite).
- `npm run release-zip`: a clean source zip of the last commit in `release/` (never bank/, keys, PEM files, passphrases, captured traffic, venvs or builds).
- Qiskit (build time only, never at runtime): `scripts/setup-qiskit.ps1` makes `.venv-qiskit`; `quantum/generate_shor_artifacts.py` then `quantum/verify_shor_artifacts.py`. See `quantum/README.md`.
- `bank/` is made on first start (real keys, sample data). It is never committed. If `bank/version.txt` is older than `BANK_VERSION` in `server/make-bank.mjs`, it is made again.

## Where things are

- `quantum/`: the Qiskit Aer generator and verifier, and the committed artifacts the app reads.
- `src/teach/`: the lesson cards (V9 1.6).
- `src/report/`: the report and CBOM; `migrations.ts` keeps what each relock really did (V9 2.4).
- `src/core/`: the real maths and the scanner. `rsa`, `shor` (Aer post-processing), `qiskitArtifacts`, `walkthrough` (Scene 3's rows), `tlsgroups`, `fourier`, `lattice`, `lwe`, `pairs` (the tray pairs), `scan` (reads key bytes, code calls, settings, the bank's envelopes and Scene 8's files), `lockyourown` (Scene 8's crypto).
- `src/film/`: the player (Film/Drive, keys 1 to 8, P, M, R, Escape), the step cursor, the story store (the viewer's pair and starting number).
- `src/scenes/`: one folder per scene; `index.tsx` lists the scenes and their steps (captions, seconds).
- `src/cast/`: the statement, the bank, the Collector, the Listener, the tap.
- `server/`: `index.mjs` (API: scan, relock, reset, status, live events, copies), `live.mjs` (bank site, wiretap, visitors), `bank-server.mjs`, `make-bank.mjs`, `relock-crypto.mjs`.

## Film length

238 s (3:58). Per scene: 1: 22, 2: 18, 3: 53, 4: 18, 5: 17, 6: 17, bridge: 6, 7: 41, 8: 46 (including the end screen). `src/film/scenes.test.ts` keeps it between 200 and 240. Drive-only steps (Scene 3's full walkthrough, the lesson cards) don't count: Film skips them.

## Still needs a person

- One run on the presenting laptop with Wi-Fi physically off.
- Listening to the sound on that laptop's speakers.
- The back-of-the-room look on the real projector.
- One Film run timed with a stopwatch (238 s by the step durations; scene transitions add a little).
- Re-running the Qiskit generator on another machine and checking the verifier passes (the artifacts' counts will differ only if Qiskit/Aer versions differ).
- A reader's check of the lesson cards and Scene 3's walkthrough with someone new to the maths (the seven Scene 3 questions).
- The live TLS relock on the presenting laptop (seen here: 0x001d before, 0x11ec after).
- Server code is not hot-reloaded: restart `npm run demo` after changing anything in `server/`.
