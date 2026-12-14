import { unlock } from "../../core/rsa.mjs";
import { useStory } from "../../film/story";

const fmt = (n: bigint | number) => n.toLocaleString("en-US");

/** Scene 1's Go deeper, for the pair the viewer picked. Every number is worked out here. */
export function LockDeeper() {
  const s = useStory();
  const m = BigInt(s.message);
  const power = m ** BigInt(s.e);
  const opened = Number(unlock(s.locked, s.keys));
  const times = s.e === 3 ? `${s.message} × ${s.message} × ${s.message} = ${fmt(power)}` : `${s.message} multiplied by itself ${s.e} times is ${fmt(power)}`;
  return (
    <>
      <p>
        <strong>Toy RSA</strong> (tiny numbers, the real method). The bank also publishes a number, <strong>e = {s.e}</strong>, and keeps another,{" "}
        <strong>d = {s.d}</strong>. To lock the key {s.message}: {times}, which leaves <strong>{s.locked}</strong> when divided by {s.N}. To unlock:{" "}
        {s.locked} multiplied by itself {s.d} times leaves <strong>{opened}</strong>. Working out {s.d} needs {s.p} and {s.q}.
      </p>
      <p>
        No known method can feasibly factor a properly made RSA-2048 number with today's publicly known computers. That is a statement about
        known methods and today's machines, not a proof that it can never be done.
      </p>
      <p>
        <strong>Envelope encryption.</strong> Real systems lock the data itself with <strong>AES</strong>, and use RSA or ECDH only to protect that
        small AES key. Websites share that key with <strong>ECDH</strong>, and Shor breaks that too.
      </p>
    </>
  );
}
