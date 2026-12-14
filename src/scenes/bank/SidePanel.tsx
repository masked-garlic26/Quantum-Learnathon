import { useEffect } from "react";
import { Button } from "../../ui/Button";
import type { Item } from "./api";

type Explain = { why: string; change: string; who: string };

/**
 * Why each row is weak (or fine), what to change it to, and who has to agree.
 * The team's table (RELOCK_CHANGES_V7, E6), and the three rows Relock changes itself.
 */
const EXPLAIN: Record<string, Explain> = {
  statements: {
    why: "The statements themselves are locked with AES-256, which is safe. But the small key that opens them is locked with RSA-2048, and Shor can recover it from a copy.",
    change: "X-Wing (ML-KEM-768 + X25519) around the same AES key",
    who: "Nobody else. Only the bank opens these files, so Relock can change them on its own.",
  },
  backup: {
    why: "Looks safe: the balances are locked with AES-256. But its key is locked with RSA-2048, just like the statements, so a stolen copy opens once Shor can run.",
    change: "X-Wing (ML-KEM-768 + X25519) around the same AES key",
    who: "Nobody else. Only the bank opens its backups.",
  },
  website: {
    why: "Every visit shares its key with X25519. A recorded visit can be opened later, once a quantum computer can run Shor.",
    change: "X25519MLKEM768, the TLS 1.3 hybrid group (RFC 10024)",
    who: "Nobody else. Current browsers already support it, and older ones still connect with X25519.",
  },
  certificate: {
    why: "Issued by a certificate authority. It needs a new certificate, and browsers don't widely accept post-quantum certificates yet. Meanwhile the key sharing (already relocked) is what protects recorded visits.",
    change: "A post-quantum (ML-DSA) certificate when CAs and browsers support it",
    who: "The certificate authority, and the browsers.",
  },
  payments: {
    why: "Uses RSA to lock payments for the processor. The processor holds the other half, so both must switch together.",
    change: "A post-quantum key exchange (for TLS, X25519MLKEM768) agreed with the processor",
    who: "The payment processor.",
  },
  login: {
    why: "ECDH with the mobile app. The other half lives in the app on customers' phones, so the app must update first.",
    change: "A post-quantum key exchange (ML-KEM, for example X25519MLKEM768 in TLS) in both app and server",
    who: "The mobile app team, and customers updating the app.",
  },
  tokens: {
    why: "Every service that checks logins must accept the new signature first. Switch the signer too early and nobody can log in.",
    change: "ML-DSA, accepting both during the switch",
    who: "Every team whose service checks logins.",
  },
  vendor: {
    why: "Belongs to another company. Only they can replace it. Weak even today, so it's the most urgent.",
    change: "Ask the vendor for a new key now",
    who: "The vendor.",
  },
  vault: {
    why: "Fine. AES-256 with a password: there's no public-key lock, so Shor has nothing to attack.",
    change: "Nothing",
    who: "Nobody.",
  },
  notes: {
    why: "Fine. It only mentions RSA in comments and a name. The scanner reads code and key bytes, not words.",
    change: "Nothing",
    who: "Nobody.",
  },
  newVault: {
    why: "Fine. Already on the new lock. The scanner checked the size of the locked key (a 1,120-byte ciphertext), not just its label.",
    change: "Nothing",
    who: "Nobody.",
  },
};

/** The detail behind one row: what we found, why it's weak, what to change it to, who has to agree. */
export function SidePanel({ item, relocked, onClose, onScene }: { item: Item; relocked: boolean; onClose: () => void; onScene?: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  const ex = EXPLAIN[item.id];
  const fine = item.state !== "weak";

  return (
    <aside className="s7__panel" aria-label={`${item.name}: details`}>
      <div className="s7__panel-head">
        <h2>{item.name}</h2>
        <Button quiet onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="s7__panel-plain secondary">{item.plain}</p>
      {relocked && item.state === "pq" && <p className="s7__panel-plain s7__panel-done">{item.id === "website" ? "Relocked: the website now offers X25519MLKEM768, read off the wire from the bank's reply." : "Relocked to X-Wing (ML-KEM-768 + X25519). It opens to the same contents as before."}</p>}

      <h3 className="s7__panel-h">What we found</h3>
      <ul className="s7__findings">
        {item.findings.length === 0 && <li className="secondary">No lock found in {item.files.join(", ")}. That is not the same as safe: it means the scanner found nothing to check.</li>}
        {item.findings.map((f, i) => (
          <li key={i}>
            <span className="mono s7__where">
              {f.path ?? item.files[0]}
              {f.line ? `, line ${f.line}` : ""}
            </span>
            <span>
              {f.lock}. {f.detail}
            </span>
          </li>
        ))}
      </ul>

      {ex && !(relocked && item.state === "pq") && (
        <>
          <h3 className="s7__panel-h">{fine ? "Why it's fine" : "Why it's weak"}</h3>
          <p className="s7__panel-p">{ex.why}</p>
          <h3 className="s7__panel-h">What to change it to</h3>
          <p className="s7__panel-p">{ex.change}</p>
          <h3 className="s7__panel-h">Who has to agree</h3>
          <p className="s7__panel-p">{ex.who}</p>
        </>
      )}
      {onScene && item.state === "weak" && (
        <Button quiet onClick={onScene}>
          See how this breaks
        </Button>
      )}
    </aside>
  );
}
