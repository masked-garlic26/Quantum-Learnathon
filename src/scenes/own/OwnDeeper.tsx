/** Scene 8's Go deeper: why hybrid, why AES stays, what ML-DSA is. */
export function OwnDeeper() {
  return (
    <>
      <h2>Why two locks at once (hybrid)?</h2>
      <p>
        The new key sharing is <strong>X-Wing</strong>, a hybrid KEM built from ML-KEM-768 and X25519, as implemented by the pinned noble library. Its shared
        secret is the output of X-Wing itself: one SHA3-256 hash over the ML-KEM result, the X25519 result and the X25519 public values. It is not two
        secrets glued together. To learn it, an attacker has to break both parts. If ML-KEM ever turns out weaker than hoped, X25519 still holds against
        today's computers; against a quantum computer, there is no known practical attack on the ML-KEM part.
      </p>
      <p>
        X-Wing is not the same thing as <strong>X25519MLKEM768</strong>, the TLS 1.3 hybrid group (RFC 10024) the bank's website uses in Scene 7. Both mix
        ML-KEM-768 with X25519, but they combine them differently and are used in different places.
      </p>
      <h2>Why AES-256 stays</h2>
      <p>
        AES has no public key for Shor to attack. The best known quantum attack on it, Grover's search, only halves its strength: AES-256 keeps about 128 bits,
        still far out of reach. So the data's lock stays, and only the small lock on its key changes.
      </p>
      <h2>What ML-DSA is</h2>
      <p>
        ML-DSA-65 is the new stamp (signature), standardised by NIST as FIPS 204. It is built on lattices, like ML-KEM. Its keys and stamps are bigger: 1,952 and
        3,309 bytes here, against 256 bytes for an RSA-2048 stamp.
      </p>
      <h2>Who stamped it? Three separate checks</h2>
      <p>
        <strong>Integrity</strong>: nothing changed since the file was stamped. <strong>Authenticity</strong>: the stamp is the bank's. <strong>Decryption</strong>:
        the statement opens. A file can pass one and fail another: a forger can stamp their own file with their own key, and it hangs together, but it isn't the
        bank's. So the key inside the file is only a claim. This page makes a "demo bank" identity when it opens, keeps its private key in memory, and pins its
        public key and fingerprint outside the file; every check is made against that pinned key. That is a teaching set-up, not a real bank's certificate system.
      </p>
      <p>
        The stamp covers one fixed encoding of everything that matters: the format and version, the asset ID, the three algorithm labels, the IV, the
        ciphertext, the seal, the key-sharing material and the key ID. Change any of them and the stamp fails. Files of the older version are refused.
      </p>
      <h2>Is this real?</h2>
      <p>
        Yes. It runs in this browser with WebCrypto (AES-256-GCM, HKDF-SHA-256, RSA-PSS) and the noble libraries (X25519, X-Wing, ML-DSA-65). They implement the NIST standards (FIPS 203 and FIPS 204); that is not the same as FIPS validation. Nothing is sent
        anywhere and nothing is stored.
      </p>
    </>
  );
}
