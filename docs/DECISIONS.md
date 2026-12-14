# Decisions

Only decisions the prompt left open are recorded here.

- 2026-12-10: Dev server is Vite on `127.0.0.1:5173`, proxying `/api` to the Node server on `127.0.0.1:4173` (the address the prompt gives the app in demo mode).
- 2026-12-11: The `reference/` folder (ready-made code, 23 tests), `AGENTS.md` and `CLAUDE.md` were never found (searched the machine; the zips in Downloads are the earlier Catch Eve project). The user agreed that the core is written fresh in `src/core/`, keeping the prompt's function names and tested numbers, with tests for every number the prompt states. If the originals turn up, compare them against these tests.
- 2026-12-11: Scene 3's Go deeper does not show the prompt's Qiskit counts (2040, 2064, 2018, 2070): nobody has run the circuit here, and showing them would be a typed-in result presented as measured. The team then chose to leave the Qiskit column out altogether, rather than install Qiskit and fill it from a simulator. The table shows only what quantumSpectrum() calculates.
- 2026-12-11: The Shor maths is not compared against the team's earlier Q-Break code (not on this computer). The team chose to rely on the tests in src/core/core.test.mjs, which check every number the prompt states.
- 2026-12-11: The 617-digit number for Scene 1 is the public modulus of a real RSA-2048 key generated on this machine with Node's crypto; the private key was never saved.
- 2026-12-10: Git for Windows was installed from the signed official installer because winget's download kept being reset.

## The bank (group 4)

- Written fresh, like the core: reference/ was never supplied.
- The wiretap reads the lock from the bytes on the wire (the key_share group in the server's TLS 1.3 hello), not from the server's settings. That is the only source of the sheets' colour.
- The main button and the summary sit in the left column, above the caption, instead of bottom right: the list needs the full right two thirds for eleven rows at 1366 by 768.
- In Drive, one press of "Relock what's safe to change" relocks all three in order (files, then the website), moving the film on by itself to step 4. Film mode does the same on its clock.
- Encrypted files are envelopes: relocking changes only the wrapping of the data key, as real key rotation does, and is checked by opening the result.

## Round 2 (V7)

- The master prompt's "Never" list bans hooded hackers and padlock clip-art; V7 asks for a hooded Collector and a real padlock. That is a style rule, not an honesty rule, so the team's newer request wins. Both are drawn flat and geometric in the cast's own style (no face, no gloss).
- The bank's grain is the same pre-drawn tile, laid over the building at 10% through an SVG pattern (no live filter).
- Cast labels ("The bank", "The Listener", "The Collector", the pile) live inside the cast members and are counter-scaled, so they stay at 18px however small the member is drawn.
- The padlock sits in the statement's top-right corner, inside the paper, so it never pokes into a neighbouring element. The clunk and release it shows are the statement's existing sounds.
- The tap's branch runs into the middle of the pile and hides behind the sheets, so it meets the pile at every size.
- The chosen pair lives in one small store (src/film/story.ts). Captions that carry numbers are functions of it; DEMO.md and the script test use 5 and 11. Film and R reset it to 5 and 11.
- Pressing Right in Scene 1 before two primes are picked keeps the pair the story already has (5 and 11 unless changed), the same as the old behaviour.
- Scene 3's starting numbers per pair (works, longer, dead end) are inputs taken from the team's table, kept in src/core/pairs.mjs; every result is computed, and a test checks the code reproduces the whole table.
- Scene 6's RSA chart uses the chosen pair's working start; its label counts the spikes (positions over 5%) rather than saying "two". For 77 that is "four spikes, up to 24%".
- Scene 2's step 3 now takes 7 seconds in Film (was 4), for the opening sequence. Scene 2 is 18 s.
- Scene 2 scales its cast by screen height (up to 1000px tall), and the Listener stops beside the pile, so its two-line label stays clear of the timeline at 1280x650.
- The opening copy's notes use the chosen N for the pitch (pluck and beat take a modulus).
- Scene 3's Film steps 4 and 5 carry on with the starting number that works if the one tried in Drive failed (usedStart in src/scenes/listener/finish.ts). Captions follow the same rule.
- shorAttack() now names the step that fails (failsAt: start, beat or halfway) and uses the team's exact reasons. The halfway reason names the neighbours and N from the result, never typed per number.
- Scene 3's three steps stack as a numbered list in a column beside the chart (not side by side): the step texts are long, and a row would not fit at 1280x650. They still light up one after another.
- The Listener's three lines share that column, one at a time, before the steps. The rings pulse once per beat for beats up to 12 (gap 0.18 to 0.42 s); longer beats pulse 12 times, with the first 12 notes.
- The remainders row shows two loops when they fit beside the column, otherwise one loop and "…". Beats longer than 6 show the first five values, "…" and the closing 1; the bracket always says the true length.
- Scene 3's chart has a 56px gutter on the left for its top value, so the spike at position 0 never covers it. Its label sits under the chart: the team's sentence, then "4,096 positions".
- "Public N" sits beside the statement in Scene 3, not under it, to leave room for the row.
- Scene 3 is 37 s in Film (was 30): step 3, Find the beat, takes 12 s for the row, the Listener's lines and the spikes.
- The overlap check now also compares text from different parts of a scene with each other, not only with the caption and controls. It found older collisions in Scenes 1 and 2 at 1536x730 and 1366x768, fixed here: the statement and the bank move up for the 617-digit number on screens under 900px tall, and the Listener stops higher in Scene 2.
- Scene 4 lays itself out with flexbox (goal box, one line, then the field beside the panel), so the field takes whatever height is left at every size instead of fixed fractions.
- The 2D dots are one repeating 7 × 7 tile (the good arrows' grid has 7 dots in every 7 × 7 square), so zooming out to any path costs nothing. Far out they lighten to no less than 35% and keep at least about 1px.
- Arrow shades are greys (graphite, mid, light); the path is drawn hop by hop in each arrow's shade, with a knot at every hop and a ring on the landing dot. Labels sit beside the tips on a halo of paper.
- The 3D camera aims at the middle of the start, the path and the landing dot, and backs off to fit them; dots and knots grow a little as it backs off, so they never vanish.
- Hints count only in Drive. The dotted arrow's label shows in the panel (in sage, with a dotted mark), because the field is too small for a sentence. Only the latest words show; in 3D the step counts add up on one line.
- "Show me" doesn't count as a try (no best, no hints, no win); it shows the answer and, in 2D, the short arrows. It now exists in 3D too.
- Film's fourth move lands on the shortest hop, so Film shows the win too.
- The November backup's key is now locked with RSA-2048 (RSA-OAEP), like the statements, so the relock animation (256 → 1,120 bytes) is true for both. The bank has a version marker (bank/version.txt); an older bank/ is made again on start.
- Relock results carry the real sizes read from the files: the wrapped key before (256 bytes) and the hybrid ciphertext after (1,120), plus the data's size, which doesn't change.
- Visits carry the two-byte group code the wiretap read. Only 0x11ec, 0x0201 and 0x6399 count as the new lock; every other group counts as old.
- The wiretap clears bank/collected/ when it starts, so copy numbers and files match this run.
- The dashboard's 64 bytes are the bank's reply up to just past its key share, not the first 64 bytes of the file (those are the visitor's hello, which has no key share yet). The line under it says what's true in TLS 1.3: after the two hellos, everything is encrypted.
- Scene 7 layout: wire at 16% height; the Collector hangs from it in the left column with his name beside him; counters under him; the callout and legend under the wire on the right; the bank panel below them with the main button in its head (so the dashboard can cover the left column without hiding it). At the result the rule takes the callout's place.
- Scene 7 step 3's caption is the team's sentence ("The data itself was always safe…"), replacing "Now it changes them. The bank stays open."; "The site never went down." now says the second half. The step is 9 s.
- The website's proof stays 5 s, then gives way to the E4 line; in Film the dashboard opens just after, so new sage copies are seen arriving.
- The rows' second column is the plain "what it is" line before and after the scan; the scan's own words go in the side panel.
- The overlap check now ignores text clipped by a scrolling parent and text under an opaque panel meant to cover it (the dashboard, a row's side panel).
- Scene 8's file format "lock-your-own/1": data (AES-256-GCM: ciphertext, 12-byte IV, 16-byte tag), keyShare (both X25519 public keys as SPKI PEM; or the bank's 1,216-byte hybrid key and the 1,120-byte hybrid ciphertext), stamp (the bank's public key as SPKI PEM and the signature), and a label block for people. The stamp covers IV, ciphertext and tag.
- HKDF-SHA-256 uses a zero salt and the info "lock-your-own/1". RSA-PSS uses SHA-256 and a 32-byte salt.
- The scanner reads a "lock-your-own/1" file before looking for PEM blocks, because its keys sit inside JSON strings. It never reads the label block; a label that claims ML-KEM over X25519 keys is named in the finding.
- The hex strips show each OID with its DER tag and length (06 03 2b 65 6e; 06 09 2a 86 …; 06 09 60 86 … 12), the first 8 bytes of the hybrid ciphertext, and the first 8 bytes of the AES tag.
- AES-256 is the one thing the scanner can't read from bytes (the key is never in the file); the finding says what it did read: a 12-byte IV and a 16-byte GCM tag.
- Scene 8 is laid out as the form (left) and the live card (right); then the three steps (left) beside the card; while scanning, the findings (left, wider) beside the file and the buttons. The card grows for six rows.
- The end screen ("Relock", Print the report, Download inventory) moved from Scene 7 to the last step of Scene 8, with the takeaway; the headline fades for it. The report and inventory use the bank's scan as it stands.
- Scene 8's captions: "Make a statement. Made-up details only: nothing leaves this page." / "Locked the way banks do today. The key itself was never sent." / "The lock's name is written inside the file. A thief finds it just as fast." / "Relocked: a new way to share the key, a new stamp. AES was never the problem." / "Safe from quantum computers, as far as anyone knows." 46 s with the end screen.
- The Film is 222 s (3:42); its test now keeps it between 200 and 240 s.
- Groups E and F are one commit: they share the scene list, the scanner, DEMO.md and the tests, and E's end screen moved into F.

## V9

- 1.2 supersedes the earlier "0x11ec, 0x0201 and 0x6399 count as the new lock": now only 0x11ec (X25519MLKEM768) counts as the hybrid new lock; 0x0201 is standalone PQ, 0x6399 an obsolete draft, and unknown codes are counted apart ("Other groups, not counted as safe"). See `src/core/tlsgroups.mjs`.
- 1.3: the stored `keyLock.alg` string "X25519+ML-KEM-768" is kept as a file-format identifier so files made before V9 still open; every name shown to people is "X-Wing (ML-KEM-768 + X25519)".
- 1.4 Qiskit: Python 3.12.10 in `.venv-qiskit` (3.14 and 3.13 are not installed here; `scripts/setup-qiskit.ps1` tries them first). Qiskit 2.6.3, qiskit-aer 0.18.4, numpy 2.5.5, pinned in `quantum/requirements.txt`.
- 1.4: each controlled multiplication is one exact UnitaryGate (a permutation built from the multiplication table). Honest for 6–8 target qubits and labelled as such; it is not a scalable modular-exponentiation circuit.
- 1.4: 8,192 shots, simulator seed 1789, transpiler seed 1729, optimisation level 1. Second-seed runs (2024) for N55-a12 and N55-a2 show the counts change but agree. One extra artifact, N55-a16-odd, gives a measured odd-order dead end.
- 1.4: three data sources kept apart. `shorAttack()` reads only the Aer artifact (and says "simulation not available" without one); `climbAttack()` finishes from the classical staircase; `theoreticalQpeDistribution()` is the ideal theory, always labelled so.
- 1.4: agreement tolerance is 1.5 × ½ Σ √(p(1 − p)/S) on total variation distance (justified in `docs/SCIENTIFIC_MODEL.md`). All 21 artifacts pass.
- 1.4: the generator's error message no longer says "factor" (the test forbids factor/period words in the generator), so all artifacts were regenerated once; the hash in each artifact matches the committed generator.
- 1.5: Scene 3 is a 19-part walkthrough (goal, N, a, x, mod with crates, rows 0–3, the rest, the repeat, the period, halfway, the primes, why quantum, the circuit, the Aer measurement, the formula). Steps can be marked `driveOnly`: Film skips them and their seconds don't count. Film plays 11 of the 20 steps (53 s, was 37 s). The Film is now 238 s (3:58).
- 1.5: one calculation model, `src/core/walkthrough.mjs` (BigInt, each row checks value = crates × N + leftover with 0 ≤ leftover < N, and the shortcut against the long way). Captions in `captions.ts` are built from it; DEMO.md carries the words for 55 and 12.
- 1.5: 3D views (`Walk3D.tsx`): crates, a spiral staircase with r steps per turn, a ripple tank (ideal theory, after the inverse QFT), and bars (Aer) with ideal outlines. Low-poly, built in code, lazy-loaded, drag to turn, never turning by itself, disposed on leaving. Reduced motion or a WebGL failure shows `Walk2D.tsx`, the same information flat and still. At most 12 crates are drawn; the card states the true count.
- 1.5: Scene 3's statement moved to x = 0.6 so the progress dots don't run into it.
- 1.7 (started early): `--secret: #6b0f26` (burgundy) and `.secret-word`, `.risk-word`, `.safe-word` in `tokens.css`; Scene 3's primes use it.
- 1.6: lessons are cards over the scene's view (opaque, z 25, under the caption and chrome), two Drive-only steps each, so Film's 238 s is unchanged. In Scene 7 (full layout) a plain page covers the bank behind the card. Film enters a scene at its first non-Drive-only step, and number-key jumps in Film do the same.
- 1.6: Scene 5's clue lines use s₁, s₂, s₃ instead of a, b, c, because b is the clue's answer in b = A·s + e and a was Scene 3's starting number.
- 1.6: a test that read Scene 1's third step by position now reads the fifth (the same caption, after the lesson's two steps).
- 1.7: measured contrast (WCAG 2.x) on --bg #d9d8d4 / --raised #e4e3df: the test computes them; all text tokens pass 4.5:1. Scene 4's short arrows changed from sage to burgundy: they are the secret key, not "safe". The win hop in 3D stays sage (a success).
- 1.7: "Burgundy marks a secret." is a sub line on Scene 1's "Everyone can see 55" step, so Film says it too.
- 1.8: Scene 7 hides the cast's flat bank icon and draws the 3D bank at the same spot (S7.keeperX, the wire's height), so the wire still ends at the bank. Padlocks sit in front of the columns, one per gap, so all eleven can be seen at 1280 × 650.
- 1.8: shared types and the flat versions live in `walkShared.ts` and `Bank2D.tsx`, so the static imports don't pull three.js into the main chunk (Vite warned about it).
- 1.8: the walker's remaining flags in Scene 7 are the RelockStory cross-fade mid-animation (256 → 1,120 bytes, RSA-2048 → X-Wing) and text under an opaque lesson card; neither is visible at rest.
- 2.1: integrity = the stamp verifies over the canonical manifest with the key the file claims; authenticity = that key is the pinned key, the key ID matches, and the stamp verifies with the pinned key; decryption = the AES key comes back from the key sharing and the GCM seal checks. So an attacker's self-stamped file shows integrity ✓, authenticity ✗.
- 2.1: the manifest is a JSON array of the stored strings, so its order is fixed. The HKDF info string is the format name, so version 2 keys differ from version 1's.
- 2.1: the scanner still reads version 1 and 2 files (it reads bytes); only verification refuses version 1.
- 2.1: Scene 8's three-jobs reminder moved from a caption sub line (too big) to a small line above the steps; it steps aside below 700 px tall.
- 2.2: the counts under each meter come from the nearest measured slider position, never blended; only the bar height blends. 2,000 trials per position keeps the worker's run to a few seconds on the presenting laptop (about 3 s per 1,000 in Node).
- 2.2: Scene 5's constants live in `meterConfig.ts`, not the worker, because importing the worker module would run its message handler on the page.
- 2.2: in Film, the number keys jump to the scene's first Film step (past the Drive-only lesson cards), as Film's own scene changes already did.
- 2.3: Scene 4 proves the shortest hop over the whole grid (exact Cauchy–Schwarz enumeration) rather than rewording to "in the range shown". The steppers still use the in-range search for the answer and hints; a test checks both give √5. Also: the 945-digit number had shrunk to a cut-off sliver at 650 px tall; it now keeps at least two lines and fades out.
- 2.4: the report no longer writes "before" from a typed table. If Scene 7 didn't relock in this session (no record), Scene 8's report lists nothing as changed, even if the files are already on the new lock; those rows read "Already on the new lock".
- 2.4: the website's "after" is the first group code the wiretap reads after the change, not the settings file; until a visit arrives the report says it hasn't been observed on the wire.
- 2.5: the bricks sit to the right of the bank, not between "Public" and the bank: at 650 px tall there was no room there. Film shows only the fuse (the split is a Drive interaction), so Film timing is unchanged.
