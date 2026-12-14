import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";

gsap.registerPlugin(CustomEase);

/** Section 5: slow and weighty, like a vault door. cubic-bezier(0.2, 0, 0, 1). */
export const VAULT = CustomEase.create("vault", "M0,0 C0.2,0 0,1 1,1");

export function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Duration in seconds; with reduced motion, everything becomes a short cross-fade. */
export function dur(ms: number): number {
  return (reducedMotion() ? Math.min(ms, 200) : ms) / 1000;
}

export { gsap };
