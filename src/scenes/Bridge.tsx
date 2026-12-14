import { useImperativeHandle, useRef } from "react";
import { Button } from "../ui/Button";
import type { ViewProps } from "../film/types";
import "./bridge.css";

export type BridgeHandle = Record<string, never>;

/**
 * The bridge (6 seconds): the opened statement (cast layer) slides back into
 * the middle of the empty page. "You just watched RSA fall. Are your systems
 * still using it?" [Check my systems]. Film mode presses the button itself
 * when the 6 seconds are up (the player moves on).
 */
export function Bridge({ ref, next }: ViewProps<BridgeHandle>) {
  const btn = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({}));
  return (
    <div className="bridge">
      <p className="takeaway bridge__line">You just watched RSA fall. Are your systems still using it?</p>
      <div ref={btn}>
        <Button main onClick={next}>Check my systems</Button>
      </div>
    </div>
  );
}
