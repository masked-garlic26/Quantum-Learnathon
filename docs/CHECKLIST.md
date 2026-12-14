# Checklist

Everything the finished demo must have. Tick as done.

## Running
- [x] `npm run demo` is the only command needed (builds, starts app, bank and wiretap, opens the browser)
- [x] Works with Wi-Fi off (fonts local, no network calls) (no outside URL is fetched; **still to do by hand: one run with Wi-Fi physically off**)
- [x] Node server listens on 127.0.0.1 only (app 4273, bank 8543, wiretap 8544)
- [x] Tests pass: 240 in 24 files (V9; see `docs/TEST_EVIDENCE_V9.md`), including "every scene can be jumped to directly"
- [x] Clear one-sentence message if a port is busy or Node is too old; scenes 1 to 6 still work

## Track requirements (judges must not miss them)
- [x] Interactive 2D and 3D grids showing the Shortest Vector Problem (Scene 4)
- [x] Small noise shuts out the hacker, not the Keeper; "No known attack, normal or quantum, comes close to breaking the full-size version." readable at 28px+ for 4 s (Scene 5)
- [x] Same transform: RSA spikes vs flat lattice, same scale (Scenes 3 and 6)

## Film
- [x] Film mode runs start to finish (238 s, 3:58, by the step durations) and ends on the end screen (**still to do by hand: time one full Film run with a stopwatch after V9**)
- [x] Drive mode: every step waits for a key
- [x] Keys: Right/PgDn, Left/PgUp, 1 to 8, P, M, R, Escape
- [x] Touching a control in Film hands over to Drive
- [x] `?loop` replays forever
- [x] Arrow keys never swallowed by a focused control
- [x] Every scene has a question, a thing to play with, an aha, a takeaway, Go deeper
- [x] The cast never disappears between scenes
- [x] Reduced motion: cross-fades instead of movement

## Honesty
- [x] "Sample bank" label; "Small numbers, real method." once per scene
- [x] Scene 3's bars are Qiskit Aer measurements (committed artifacts), the period comes from `shorAttack()` reading only those counts; the ideal theory and the hand-climbed staircase are labelled as separate sources (V9 1.4)
- [x] Wire colours come from the wiretap only
- [x] Relocked state comes from a re-scan, not the button
- [x] Nothing in the "Never say" column appears anywhere
- [x] Scene 5 never suggests noise flattens the spikes

## Look and sound
- [x] Palette, type sizes and 96px margins as section 5; nothing under 18px
- [x] Grain: 3% page, 0 to 35% in Scene 5, 12% on relocked things
- [x] Sounds as section 6, master gain 0.35, M mutes, everything readable on mute (**still to do by hand: listen on the presenting laptop's speakers**)
- [x] Checked at 1920x1080 and 1366x768, and from the back of the room (**still to do by hand: the back-of-the-room look, on the real projector**)

## Bank
- [x] 11 rows; 3 relocked, 5 need your team, 3 stay as they are
- [x] Live wire turns sage after the website is relocked
- [x] Report prints; CBOM downloads (CycloneDX 1.6)
- [x] Drop zone scans files in the browser
- [x] Everything happens inside the app: no step opens another page, tab or address (the bank and the wiretap run in the background)

## Presenter
- [x] `/notes` follows the film via BroadcastChannel, shows lines from this repo's `docs/DEMO.md`, timer, Judge questions

## Round 2 (V7)
- [x] A. The bank is a bank building; a padlock on the statement; the Listener's chip and label; the Collector hooded, with a clamp on the line (checked at five sizes)
- [x] B. The picked pair carries through Scenes 1 to 3, captions and Go deeper included; Scene 2 shows the theft, the haze, "Nobody knows when" and the opening (`pairs.test.mjs` checks every tray pair)
- [x] C. Scene 3: dial with N ticks, the row and its bracket, the worked line, three starts and Find the beat, the team's reasons for luck and halfway (`finish.test.ts`)
- [x] D. Scene 4: goal box, auto-zoom, hop chain, staged hints that land on the shortest hop, the win from shortestHop() (`hints.test.ts`), 3D framing
- [x] E1. Scene 7 introduces the bank: eleven greyed rows, "Not checked yet", each with what it is
- [x] E2. The wire explains itself: customers' devices, a callout with the real lock and size, the legend
- [x] E3. "Copies a quantum computer could open" and "Copies nobody can open" under his pile
- [x] E4. One line after every button, counted from the scan
- [x] E5. Relocking shown row by row with real sizes (256 → 1,120 bytes) and the wiretap's key-share codes (0x001d → 0x11ec); the backup is now RSA-2048-wrapped (`bank.test.mjs`)
- [x] E6. The rule, and every row's panel: What we found, Why it's weak, What to change it to, Who has to agree
- [x] E7. The scanning line; E8. "3 relocked · 5 need your team · 3 already fine", computed
- [x] E9. One flow: no Visit the bank, no certificate step; `npm run demo` prints one line; the Collector's dashboard reads his real copies (`/api/copies`); no window or tab ever opens (`oneflow.test.ts`)
- [x] F. Scene 8, Lock your own: form and live card; X25519, HKDF-SHA-256, AES-256-GCM, RSA-PSS; the scanner reads the bytes (OIDs, sizes), a lying label is flagged; relock with X25519 + ML-KEM-768 and ML-DSA-65; downloads; Go deeper; keys 1 to 8 (`lockyourown.test.mjs`)
- [x] F7. The end screen follows Scene 8
- [x] G. Wiretap counts only ML-KEM groups as new; HANDOFF rewritten; DEMO.md and /notes carry the new captions and two new judge questions
- [x] Film 3:42 (222 s, under 4:00); per-scene seconds in PROGRESS.md

## V9
- [x] 1.1 wording; 1.2 TLS group codes; 1.3 X-Wing vs X25519MLKEM768 names
- [x] 1.4 real Shor on Qiskit Aer, artifacts verified (`quantum/`)
- [x] 1.5 Scene 3 walkthrough with 3D crates, staircase, ripple tank and bars
- [x] 1.6 lesson cards before every main formula (`docs/FORMULA_TEACHING_AUDIT.md`)
- [x] 1.7 burgundy for secrets; contrast tested
- [x] 1.8 3D bank with scan-driven padlocks; Scene 7 fits at 1280 × 650 without cut-off names
- [x] 1.9 `.gitignore`, `npm run release-zip` (refuses keys, PEM files, passphrases, traffic, venvs), docs with real counts
- [x] 2.1 Scene 8 pinned "demo bank" identity, signed canonical manifest, three separate checks, PEM X-Wing keys, tamper tests
- [x] 2.2 Scene 5 successes / trials with 95% Wilson intervals; the exact 99.61% explained; seed policy
- [x] 2.3 Scene 4 shortest hop proven for both bases
- [x] 2.4 report before → after from real relock records and the wire
- [x] 2.5 Scene 1 prime bricks (3D, flat fallback)
- [x] Tier 3: wiretap parser fuzzing (found and fixed a crash). Not done: CBOM schema validation, envelope AAD and rollback, the rest
- [ ] Needs a person: Film timed by stopwatch; Wi-Fi physically off; speakers; projector; Qiskit re-run on a second machine (`scripts/setup-qiskit.ps1`, then the verifier)
