# Relock: demo script

Quantum computers will break your encryption. See how, then relock it.

The captions below are the on-screen copy (V11: one line, 12 words or fewer; headlines 6 words or fewer). After each short caption, *Say:* gives the fuller words the presenter speaks: the screen shows, the presenter talks. The presenter page (`/notes`) reads this file, so keep one copy of the words here. Update it whenever a screen changes.

## Landing

Relock. Main button: **Show me**. Link: **I'll drive**.

## Scene 1: The lock

**Two primes, one lock**

Say: How do you lock something so anyone can close it, but only you can open it?

1. This is the bank. It locks your statement.
2. What is a prime, and why multiply two of them? *(Drive: lesson card)*
3. Now with our numbers, then the formula. *(Drive: lesson card)*
4. It picks two secret primes and multiplies them.
5. Everyone can see 55. Only the bank knows 5 and 11. *Burgundy marks a secret.*
6. How does a number lock a message? *Say: How does a number lock a message, and how does the bank open it?* *(Drive: lesson card)*
7. Now with our numbers, then the formula. *(Drive: lesson card)*
8. Anyone can lock with it. Only the bank can unlock.
9. Real keys: 617 digits. No known method splits them today. *Say: The real number has 617 digits. No known method can split it on today's computers.*

Takeaway: **Multiplying primes is easy. Undoing it isn't.**

## Scene 2: The Collector

**Copy now, read later**

Say: Why worry now, if quantum computers aren't ready?

1. A thief copies it today. He can't read it. Yet. *Say: A thief taps the line and copies your locked statement. He can't read it. Yet.*
2. And he waits.
3. When a quantum computer arrives, every copy opens at once.

Takeaway: **The theft is today. The reading comes later.**

## Scene 3: The Listener

**Find the beat**

Say: How does a quantum computer find the secret primes?

Lines marked *(Drive)* are part of the full step-by-step teaching in Drive mode; Film skips them.

1. Meet the Listener: a quantum computer.
2. The secret is two primes. A repeating pattern gives them away. *Say: The bank's secret is two primes. A quantum computer finds them by spotting a repeating pattern. Let's build that pattern by hand first.*
3. N is the bank's public number from Scene 1: 55. *(Drive)*
4. a = 12, our pick. It shares no factor with 55. *Say: a is a number we choose. 12 shares no factor with 55, so it can be used.*
5. x counts how many times we multiply by 12. *Say: x is the step counter: how many times we've multiplied by 12 so far.* *(Drive)*
6. 14 mod 5 = 4: two full crates of 5, 4 left. *Say: What mod means: 14 blocks packed into crates of 5 make 2 full crates and 4 left over. So 14 mod 5 = 4.* *(Drive)*
7. mod 55: crates of 55. Keep the leftover, 0 to 54. *Say: mod 55 means: pack into crates of 55 and keep only the leftover, always between 0 and 54.*
8. x = 0: no multiplying yet, so we start at 1. *Say: x = 0: we haven't multiplied by 12 yet, so we start at 1.* *(Drive)*
9. x = 1: 12 blocks. 0 full crates, 12 left. *(Drive)*
10. x = 2: 12 × 12 = 144 = 2 × 55 + 34. The leftover is 34.
11. x = 3: multiply the leftover: 34 × 12 = 408 = 7 × 55 + 23. *Say: x = 3: multiply the leftover, not the huge number: 34 × 12 = 408 = 7 × 55 + 23.* *(Drive)*
12. Keep going until the leftover is 1 again: x = 4. *Say: Keep going until the leftover is 1 again: at x = 4 it is.*
13. Back at 1 at x = 4. It repeats: 12, 34, 23, 1… *Say: At x = 4 the leftover is 1 again, the same as at x = 0. From here it repeats: 12, 34, 23, 1…* *(Drive)*
14. Back to 1 after 4 steps: the period, r = 4. *Say: The first step after 0 where we're back at 1 is the period, r = 4.*
15. Halfway is x = 2, leftover 34. Its neighbours are 33 and 35.
16. 33 shares 11 with 55; 35 shares 5. Primes: 5 and 11. *Say: 33 and 55 share 11. 35 and 55 share 5. The primes are 5 and 11.*
17. Real numbers: far too tall to climb. The circuit finds the repeat. *Say: For a 617-digit number this staircase is far too tall to climb. The quantum circuit finds how often it repeats without climbing it.* *(Drive)*
18. Counting qubits, controlled multiplications, inverse QFT, then a measurement. *Say: The circuit: counting qubits, multiplications controlled by them, an inverse QFT where wrong answers cancel, then a measurement.* *(Drive)*
19. 8,192 simulated runs cluster near multiples of 4,096 ÷ 4: r = 4. *Say: Run on a simulator 8,192 times: the measured numbers cluster near multiples of 4,096 ÷ 4. Ordinary arithmetic reads r = 4 from them.*

Takeaway: **RSA hides a repeating pattern. Shor's algorithm finds it.**

## Scene 4: The grid

**Find the shortest hop**

Say: Can you find the shortest hop between two dots?

1. What is an arrow here, and how far away is a dot? *(Drive: lesson card)*
2. Now with our numbers, then the formula. *(Drive: lesson card)*
3. A new lock. Start here. Move only along these two arrows. *Say: A new kind of lock. Start at this dot. You can only move along these two arrows.*
4. Find the shortest hop to another dot.
5. Two dimensions: easy. Three: harder.
6. Real ones have hundreds.

Takeaway: **Easy on paper. Guessing is hopeless in hundreds of dimensions.**

## Scene 5: The noise

**Noise beats algebra**

Say: What if every clue is slightly wrong?

1. What is a clue, and what does each letter in it mean? *(Drive: lesson card)*
2. Now with our numbers, then the formula. *(Drive: lesson card)*
3. To make the lock, the Keeper hands out clues about a secret.
4. With perfect clues, an equation solver finds it with school algebra.
5. Now make every clue slightly wrong.
6. Too much, and even the bank gets lost.

Takeaway: **A little noise stops the equation solver, but not the Keeper.**
Below it: *Teaching model: breakable by guessing. ML-KEM: well studied, not proven. *Say: This toy can be broken by guessing. Full-size ML-KEM rests on Module-LWE: well studied, not proven.**

## Scene 6: Same attack, two locks

**Same attack, two locks**

Say: Side by side: does each lock's public sequence have a beat?

1. One chart, two locks. Analogy: not an attack, not a proof. *Say: One chart, two locks. A classical Fourier chart: an analogy, not an attack and not a proof.*
2. (Listen to both. No caption.)
3. (Silence. No caption.)

Takeaway: **RSA has a beat. Lattices don't.**

## The bridge

You just watched RSA fall. Are your systems still using it? **Check my systems**

## Scene 7: The sample bank

1. What does each part of a locked file do? *(Drive: lesson card)*
2. Three different questions: integrity, authenticity, decryption. *(Drive: lesson card)*
3. A sample bank, live on this laptop. He copies every visit. *Say: This is a sample bank, running live on this laptop. He's copying every visit.*
4. Relock checks every lock.
5. The data was always safe. Only the key's small lock changes. *Say: The data itself was always safe. Only the small lock on its key was weak, so that's all we change.*
6. New lock. Still copied, but no known practical quantum attack. *Say: New lock. He's still copying, but there's no known practical quantum attack on these copies.*
7. 3 relocked. 5 need your team. *He keeps the old copies. Start today. *Say: The Collector still has the old copies. That's why the day to start is today.**

## Scene 8: Lock your own

**Can you lock your own statement?**

1. Make a statement. Made-up details only: nothing leaves this page.
2. Locked the way banks do today. The key itself was never sent.
3. The lock's name is inside the file. Thieves read it too. *Say: The lock's name is written inside the file. A thief finds it just as fast.*
4. Relocked: new key sharing, new stamp. AES was never the problem. *Say: Relocked: a new way to share the key, a new stamp. AES was never the problem.*
5. No known practical quantum attack on the new lock.

End: **Others explain the quantum threat. We show you yours, and fix it.**

## Judge questions

**What is Relock?**
An interactive post-quantum cryptography lesson and migration demo. It teaches why Shor's algorithm threatens RSA and elliptic-curve cryptography, introduces lattices and Module-LWE, then scans a made-up local bank and shows a verified migration.

**Is the Shor circuit real?**
Yes. A real Qiskit circuit for a small order-finding problem, simulated on Qiskit Aer. Aer is a classical simulator, not quantum hardware. It shows how the algorithm works, not an attack on RSA-2048, and not a speed-up.

**Does Shor break AES?**
No. Shor targets factoring and discrete logarithms (RSA and elliptic curves). Grover only speeds up brute-force search; AES-256 keeps a large safety margin.

**Does Scene 5 implement ML-KEM?**
No. It's a small LWE teaching toy. ML-KEM is a standardised Module-LWE scheme with very different parameters.

**Does the Fourier chart prove lattices are safe?**
No. It's a classical analogy: the RSA sequence repeats, the toy LWE sequence doesn't show the same simple pattern. It's not an attack or a proof.

**What is X-Wing?**
The hybrid KEM (ML-KEM-768 plus X25519) the file envelopes use, from the pinned Noble library. It's different from the TLS 1.3 group X25519MLKEM768 (RFC 10024) seen on the live website.

**What does the wiretap see?**
It passes the TLS bytes through and reads the chosen key-share group from the ServerHello. It can't read the encrypted content.

**Does migration protect copies already stolen?**
No. It protects traffic and files from now on. Old copies keep their old risk.

**Is it production-ready?**
No. It's a local teaching and engineering demo with a made-up bank, a scanner with limited coverage and demo key handling. The cryptographic operations are real.

**Wasn't your lattice just attacked?**
There have been claimed attacks on lattice schemes; the ones published so far were not shown to be practical against ML-KEM. That is the current evidence, not a proof. The file envelopes also combine ML-KEM with X25519 (X-Wing), so an attacker has to break both.

**Is this real?**
The bank is sample data. The maths runs: the noise meters, the bank's traffic, the scan and the relocking all run on this laptop. Scene 3's measurements come from a Qiskit Aer simulation generated ahead of time and checked by tests.

**Why can't Relock fix everything itself?**
Relock changes only what the bank controls on its own. Anything another party also has to understand needs your team: the payment processor, the mobile app, every service that checks logins, the vendor, the certificate authority and the browsers.

**Is the crypto in Scene 8 real?**
Yes. It runs in the browser with WebCrypto (AES-256-GCM, HKDF-SHA-256, RSA-PSS) and the noble libraries (X25519, X-Wing, ML-DSA-65), and nothing is sent anywhere. The libraries implement the FIPS standards; that is not the same as FIPS validation.

**Can quantum computers do this today?**
No. No current quantum computer can factor RSA-2048. But anything copied today could be read if one is built: harvest now, decrypt later.
