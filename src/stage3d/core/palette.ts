import * as THREE from "three";

/**
 * V11 section 3: the stage's colours. Glow means something: only data,
 * secrets, the quantum machine and the current answer glow.
 *   Rust = old or exposed. Sage = new or safe. Burgundy = secret. Gold = quantum.
 */
export const COLOR = {
  stageDeep: 0x141413,
  stageLift: 0x1d1c1a,
  greyDark: 0x8a8782,
  greyLight: 0xd9d8d4,
  rust: 0x863822,
  rustGlow: 0xc2573a,
  sage: 0x3f5239,
  sageGlow: 0x7fa070,
  burgundy: 0x6b0f26,
  burgundyGlow: 0xb0223f,
  gold: 0xd8b46a,
  paper: 0xefeae0,
  softWhite: 0xf4f1ea,
} as const;

export type MaterialName = "matteGrey" | "glowRust" | "glowSage" | "glowBurgundy" | "quantumGold" | "paper";

/** The legend shown once in Scene 1 and in a corner where needed. */
export const LEGEND: { name: string; meaning: string; css: string }[] = [
  { name: "Rust", meaning: "old or exposed", css: "#c2573a" },
  { name: "Sage", meaning: "new or safe", css: "#7fa070" },
  { name: "Burgundy", meaning: "secret", css: "#b0223f" },
  { name: "Gold", meaning: "quantum computer", css: "#d8b46a" },
];

/** A fresh set of the six shared materials. The stage owns and disposes them. */
export function makeMaterials(): Record<MaterialName, THREE.MeshStandardMaterial> {
  const glow = (base: number, emissive: number, intensity: number) =>
    new THREE.MeshStandardMaterial({ color: base, emissive, emissiveIntensity: intensity, roughness: 0.55, metalness: 0.05 });
  return {
    matteGrey: new THREE.MeshStandardMaterial({ color: 0xb4b1ab, roughness: 0.92, metalness: 0 }),
    glowRust: glow(COLOR.rust, COLOR.rustGlow, 1.1),
    glowSage: glow(COLOR.sage, COLOR.sageGlow, 1.1),
    glowBurgundy: glow(COLOR.burgundy, COLOR.burgundyGlow, 1.2),
    quantumGold: glow(0x8c7440, COLOR.gold, 1.4),
    paper: new THREE.MeshStandardMaterial({ color: COLOR.paper, roughness: 0.95, metalness: 0 }),
  };
}
