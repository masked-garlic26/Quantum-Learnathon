import { rsaNumbers, spectrum } from "../../core/fourier.mjs";
import { remainders } from "../../core/shor.mjs";
import { useStory, word } from "../../film/story";
import { spikesIn } from "./TwoLocksScene";

/** Scene 6's Go deeper, for the bank's pair. The beat and the spike count are worked out here. */
export function TwoLocksDeeper() {
  const s = useStory();
  const beat = remainders(s.starts.works, s.N).length;
  const sp = spectrum(rsaNumbers(s.starts.works, s.N));
  const spikes = spikesIn(sp);
  const share = Array.from(sp).filter((x) => x > 0.05).reduce((a, b) => a + b, 0);
  return (
    <p>
      Both charts use exactly the same transform, on 256 numbers that each lock shows to the public. RSA's repeat every {word(beat)} steps, so {share > 0.99 ? "all" : "most"}
      of their strength lands on {word(spikes)} spike{spikes === 1 ? "" : "s"}. The lattice's never repeat, so it spreads everywhere. Two different walls
      protect a lattice: <strong>no rhythm</strong> stops Shor, and <strong>noise</strong> stops algebra. This shows the missing rhythm. It is a
      classical Fourier chart on an ordinary computer: an analogy, not an attack and not a proof of security. The real quantum transform is the one in Scene 3.
    </p>
  );
}
