// RSA with small numbers: make keys, lock, unlock. Small numbers, real method.
// BigInt throughout, so the same code works for the 617-digit number.

/** @param {bigint} a @param {bigint} b @returns {bigint} */
export function gcd(a, b) {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

/** base^exp mod m, by repeated squaring. @param {bigint} base @param {bigint} exp @param {bigint} m */
export function modPow(base, exp, m) {
  if (m === 1n) return 0n;
  let r = 1n;
  base %= m;
  if (base < 0n) base += m;
  while (exp > 0n) {
    if (exp & 1n) r = (r * base) % m;
    base = (base * base) % m;
    exp >>= 1n;
  }
  return r;
}

/** The inverse of a mod m (a·x leaves 1 when divided by m). @param {bigint} a @param {bigint} m */
export function modInverse(a, m) {
  let [r0, r1] = [((a % m) + m) % m, m];
  let [x0, x1] = [1n, 0n];
  while (r1) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [x0, x1] = [x1, x0 - q * x1];
  }
  if (r0 !== 1n) throw new Error(`${a} has no inverse mod ${m}`);
  return ((x0 % m) + m) % m;
}

/** @param {number} n */
export function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

/**
 * Makes an RSA key pair from two primes. Uses e = 3 when it works (it does
 * for 5 and 11); otherwise the smallest odd e that shares nothing with
 * (p-1)(q-1).
 * @param {number|bigint} p @param {number|bigint} q @param {number|bigint} [preferE]
 * @returns {{ p: bigint, q: bigint, n: bigint, phi: bigint, e: bigint, d: bigint }}
 */
export function makeKeys(p, q, preferE = 3n) {
  p = BigInt(p);
  q = BigInt(q);
  if (!isPrime(Number(p)) || !isPrime(Number(q))) throw new Error("both numbers must be prime");
  if (p === q) throw new Error("the two primes must differ");
  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  let e = BigInt(preferE);
  while (gcd(e, phi) !== 1n) e += 2n;
  const d = modInverse(e, phi);
  return { p, q, n, phi, e, d };
}

/** Lock with the public numbers. @param {bigint|number} m @param {{ n: bigint, e: bigint }} pub */
export function lock(m, pub) {
  return modPow(BigInt(m), pub.e, pub.n);
}

/** Unlock with the private number. @param {bigint|number} c @param {{ n: bigint, d: bigint }} key */
export function unlock(c, key) {
  return modPow(BigInt(c), key.d, key.n);
}

/** The bank's example, used everywhere: primes 5 and 11, N = 55, e = 3, d = 27, key 9. */
export const EXAMPLE = Object.freeze({ p: 5n, q: 11n, n: 55n, e: 3n, d: 27n, key: 9n, locked: 14n });

/** Primes in Scene 1's tray. */
export const TRAY = Object.freeze([5, 7, 11, 13]);
