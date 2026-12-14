import * as THREE from "three";
import { padlock, type Kit, type Stage, type Tone } from "../../core";

/**
 * A field of padlocks on a dark floor, drawn with two instanced meshes (bodies
 * and shackles) so hundreds cost two draw calls. One padlock stands apart and
 * glows: the landing's focal point. setTone recolours the whole field (the end
 * screen turns every padlock sage).
 */
export type PadlockField = {
  group: THREE.Group;
  hero: ReturnType<typeof padlock>;
  setTone(tone: Tone, k?: number): void;
  count: number;
};

/** Grid positions for the field: rows × cols, gently jittered (seeded, so every run looks the same). */
export function fieldPositions(rows: number, cols: number, gap = 2.2, seed = 7): [number, number, number][] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: [number, number, number][] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (Math.abs(r - Math.floor(rows / 2)) <= 1 && Math.abs(c - Math.floor(cols / 2)) <= 1) continue; // room around the hero
      out.push([(c - (cols - 1) / 2) * gap + (rnd() - 0.5) * 0.5, 0, (r - (rows - 1) / 2) * gap + (rnd() - 0.5) * 0.5]);
    }
  return out;
}

export function padlockField(kit: Kit, rows = 15, cols = 21): PadlockField {
  const group = new THREE.Group();
  const pos = fieldPositions(rows, cols);
  const bodyGeo = kit.track(new THREE.BoxGeometry(1, 0.8, 0.38));
  const shackleGeo = kit.track(new THREE.TorusGeometry(0.3, 0.075, 8, 16, Math.PI));
  const bodyMat = kit.track(kit.materials.matteGrey.clone());
  bodyMat.color.set(0x8a8782);
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, pos.length);
  const shackles = new THREE.InstancedMesh(shackleGeo, kit.materials.matteGrey, pos.length);
  bodies.receiveShadow = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  pos.forEach(([x, y, z], i) => {
    e.set(0, ((i * 37) % 17) / 17 - 0.5, 0);
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, y + 0.4, z), q, one);
    bodies.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, y + 0.95, z), q, one);
    shackles.setMatrixAt(i, m);
  });
  group.add(bodies, shackles);

  const floor = new THREE.Mesh(kit.track(new THREE.PlaneGeometry(120, 120)), kit.track(new THREE.MeshStandardMaterial({ color: 0x1a1918, roughness: 1 })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const hero = padlock(kit, "rust", 1.25);
  hero.position.set(0, 0.5, 0);
  group.add(hero);

  const base = new THREE.Color(0x8a8782);
  const tones: Record<Tone, number> = { rust: 0x863822, sage: 0x3f5239, burgundy: 0x6b0f26, gold: 0x8c7440, grey: 0x6f6c67 };
  const glow: Record<Tone, number> = { rust: 0xc2573a, sage: 0x7fa070, burgundy: 0xb0223f, gold: 0xd8b46a, grey: 0x000000 };
  return {
    group,
    hero,
    count: pos.length + 1,
    setTone(tone, k = 1) {
      bodyMat.color.copy(base).lerp(new THREE.Color(tones[tone]), k);
      bodyMat.emissive.set(glow[tone]);
      bodyMat.emissiveIntensity = tone === "grey" ? 0 : 0.35 * k;
      hero.setTone(tone === "grey" ? "rust" : tone);
    },
  };
}

/** The landing: a slow drift over the field, the one glowing padlock ahead. */
export function buildLanding(stage: Stage) {
  const field = padlockField(stage);
  stage.root.add(field.group);
  stage.scene.fog = new THREE.FogExp2(0x141413, 0.045);
  stage.camera.position.set(-6, 5.2, 16);
  const look = new THREE.Vector3(0, 0.6, 0);
  let t = 0;
  stage.onFrame((dt) => {
    t += dt;
    // a slow drift: the camera glides along an arc, always looking at the hero
    const a = -0.35 + Math.sin(t * 0.05) * 0.35;
    stage.camera.position.set(Math.sin(a) * 15, 4.6 + Math.sin(t * 0.11) * 0.4, Math.cos(a) * 15);
    stage.camera.lookAt(look);
    field.hero.rotation.y = Math.sin(t * 0.4) * 0.25;
  });
  stage.camera.lookAt(look);
  return field;
}
