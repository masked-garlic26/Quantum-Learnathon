import * as THREE from "three";
import { COLOR } from "./palette";
import type { Kit } from "./stage";

/**
 * V11 1.2: shared models, built in code from simple shapes (no downloaded
 * models or textures). Each takes a Kit (materials + track) so the same code
 * builds them in the app and for the AR export.
 */

export type Tone = "rust" | "sage" | "burgundy" | "gold" | "grey";

export function toneMaterial(kit: Kit, tone: Tone): THREE.MeshStandardMaterial {
  const m = kit.materials;
  return tone === "rust" ? m.glowRust : tone === "sage" ? m.glowSage : tone === "burgundy" ? m.glowBurgundy : tone === "gold" ? m.quantumGold : m.matteGrey;
}

/** A Kit with no stage, for the AR export and tests. */
export async function standaloneKit(): Promise<Kit & { dispose(): void }> {
  const { makeMaterials } = await import("./palette");
  const owned: { dispose(): void }[] = [];
  const materials = makeMaterials();
  owned.push(...Object.values(materials));
  return {
    materials,
    track: (t) => (owned.push(t), t),
    dispose: () => owned.forEach((t) => t.dispose()),
  };
}

const mesh = (kit: Kit, g: THREE.BufferGeometry, m: THREE.Material) => {
  const x = new THREE.Mesh(kit.track(g), m);
  x.castShadow = true;
  x.receiveShadow = true;
  return x;
};

// ---------------------------------------------------------------------------
// Beam: a glowing cylinder between two points.

export type Beam = THREE.Mesh & { setEnds(a: THREE.Vector3, b: THREE.Vector3): void };

export function beam(kit: Kit, a: THREE.Vector3, b: THREE.Vector3, tone: Tone = "sage", radius = 0.03): Beam {
  const geo = kit.track(new THREE.CylinderGeometry(radius, radius, 1, 10, 1, true));
  geo.translate(0, 0.5, 0);
  geo.rotateX(Math.PI / 2); // along +z, from 0 to 1
  const m = new THREE.Mesh(geo, toneMaterial(kit, tone)) as unknown as Beam;
  m.castShadow = false;
  const dir = new THREE.Vector3();
  m.setEnds = (p, q) => {
    m.position.copy(p);
    dir.subVectors(q, p);
    m.scale.set(1, 1, Math.max(1e-4, dir.length()));
    m.lookAt(q);
  };
  m.setEnds(a, b);
  return m;
}

// ---------------------------------------------------------------------------
// Particle stream: instanced spheres moving along a path. Hidden when quality drops particles.

export type Stream = THREE.InstancedMesh & { advance(dt: number): void; setRate(r: number): void };

export function particleStream(
  kit: Kit,
  path: (u: number, i: number) => THREE.Vector3,
  { count = 60, tone = "sage" as Tone, size = 0.05, speed = 0.25 } = {},
): Stream {
  const geo = kit.track(new THREE.SphereGeometry(size, 8, 6));
  const im = new THREE.InstancedMesh(geo, toneMaterial(kit, tone), count) as unknown as Stream;
  im.userData.particles = true;
  const phase = Array.from({ length: count }, (_, i) => i / count);
  const mtx = new THREE.Matrix4();
  let rate = speed;
  im.setRate = (r) => (rate = r);
  im.advance = (dt) => {
    for (let i = 0; i < count; i++) {
      phase[i] = (phase[i] + dt * rate) % 1;
      mtx.makeTranslation(path(phase[i], i));
      im.setMatrixAt(i, mtx);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  im.advance(0);
  return im;
}

// ---------------------------------------------------------------------------
// Pulse ring: a flat ring that grows and fades once per pulse().

export type PulseRing = THREE.Mesh & { pulse(): void; advance(dt: number): void };

export function pulseRing(kit: Kit, tone: Tone = "sage", radius = 1): PulseRing {
  const geo = kit.track(new THREE.RingGeometry(radius * 0.92, radius, 64));
  geo.rotateX(-Math.PI / 2);
  const mat = kit.track(toneMaterial(kit, tone).clone());
  mat.transparent = true;
  mat.opacity = 0;
  mat.side = THREE.DoubleSide;
  mat.depthWrite = false;
  const r = new THREE.Mesh(geo, mat) as unknown as PulseRing;
  let t = 1;
  r.pulse = () => (t = 0);
  r.advance = (dt) => {
    t = Math.min(1, t + dt / 1.2);
    r.scale.setScalar(0.4 + t * 1.4);
    mat.opacity = t >= 1 ? 0 : (1 - t) * 0.9;
  };
  r.advance(0);
  return r;
}

// ---------------------------------------------------------------------------
// Padlock: body and shackle. setShut(k) slides the shackle (0 open, 1 shut); setTone recolours the body.

export type Padlock = THREE.Group & { setShut(k: number): void; setTone(t: Tone): void; shackle: THREE.Mesh; body: THREE.Mesh };

export function padlock(kit: Kit, tone: Tone = "grey", size = 1): Padlock {
  const g = new THREE.Group() as Padlock;
  const body = mesh(kit, new THREE.BoxGeometry(1 * size, 0.8 * size, 0.38 * size, 2, 2, 1), toneMaterial(kit, tone));
  const shackle = mesh(kit, new THREE.TorusGeometry(0.3 * size, 0.075 * size, 10, 24, Math.PI), kit.materials.matteGrey);
  const legGeo = new THREE.CylinderGeometry(0.075 * size, 0.075 * size, 0.3 * size, 10);
  const legL = mesh(kit, legGeo, kit.materials.matteGrey);
  const legR = mesh(kit, legGeo, kit.materials.matteGrey);
  legL.position.set(-0.3 * size, -0.15 * size, 0);
  legR.position.set(0.3 * size, -0.15 * size, 0);
  shackle.add(legL, legR);
  const hole = mesh(kit, new THREE.CylinderGeometry(0.07 * size, 0.07 * size, 0.05 * size, 12), new THREE.MeshBasicMaterial({ color: 0x141413 }));
  kit.track(hole.material as THREE.Material);
  hole.rotation.x = Math.PI / 2;
  hole.position.set(0, -0.05 * size, 0.2 * size);
  body.add(hole);
  g.add(body, shackle);
  g.body = body;
  g.shackle = shackle;
  g.setShut = (k) => {
    const c = Math.max(0, Math.min(1, k));
    shackle.position.y = (0.55 + (1 - c) * 0.3) * size;
    shackle.rotation.y = (1 - c) * 0.9;
    shackle.position.x = (1 - c) * 0.3 * size;
  };
  g.setTone = (t) => (body.material = toneMaterial(kit, t));
  g.setShut(1);
  return g;
}

// ---------------------------------------------------------------------------
// Statement sheet: a paper sheet with grey lines and one burgundy total.

export function statementSheet(kit: Kit, w = 1.4, h = 1.9): THREE.Group {
  const g = new THREE.Group();
  const sheet = mesh(kit, new THREE.BoxGeometry(w, h, 0.02), kit.materials.paper);
  g.add(sheet);
  const lineGeo = kit.track(new THREE.BoxGeometry(w * 0.7, 0.04, 0.005));
  const lineMat = kit.track(new THREE.MeshStandardMaterial({ color: COLOR.greyDark, roughness: 1 }));
  for (let i = 0; i < 7; i++) {
    const l = new THREE.Mesh(lineGeo, lineMat);
    l.position.set(-w * 0.03, h * 0.32 - i * h * 0.09, 0.013);
    l.scale.x = i === 0 ? 0.6 : 1 - (i % 3) * 0.15;
    g.add(l);
  }
  const total = new THREE.Mesh(kit.track(new THREE.BoxGeometry(w * 0.32, 0.07, 0.005)), kit.materials.glowBurgundy);
  total.position.set(w * 0.16, -h * 0.36, 0.013);
  g.add(total);
  return g;
}

// ---------------------------------------------------------------------------
// The bank: a low-poly hall with a pediment, columns and N small rooms (cut-away front).

export type BankModel = THREE.Group & { rooms: THREE.Group[] };

export function bankModel(kit: Kit, roomCount = 11): BankModel {
  const g = new THREE.Group() as BankModel;
  const grey = kit.materials.matteGrey;
  const base = mesh(kit, new THREE.BoxGeometry(8, 0.3, 4), grey);
  base.position.y = 0.15;
  const back = mesh(kit, new THREE.BoxGeometry(8, 3.2, 0.2), grey);
  back.position.set(0, 1.9, -1.9);
  const roof = mesh(kit, new THREE.BoxGeometry(8.4, 0.25, 4.2), grey);
  roof.position.y = 3.6;
  g.add(base, back, roof);
  const colGeo = new THREE.CylinderGeometry(0.12, 0.14, 3.2, 10);
  for (let i = 0; i < 6; i++) {
    const c = mesh(kit, colGeo, grey);
    c.position.set(-3.6 + i * 1.44, 1.9, 1.8);
    g.add(c);
  }
  const pedFace = mesh(kit, new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.2, 0, 0), new THREE.Vector3(4.2, 0, 0), new THREE.Vector3(0, 1.1, 0)]), grey);
  pedFace.geometry.computeVertexNormals();
  pedFace.position.set(0, 3.72, 2.05);
  g.add(pedFace);
  // rooms on two floors, cut away at the front
  g.rooms = [];
  const roomGeo = new THREE.BoxGeometry(1.15, 1.2, 0.05);
  const perRow = Math.ceil(roomCount / 2);
  for (let i = 0; i < roomCount; i++) {
    const row = i < perRow ? 0 : 1;
    const col = row === 0 ? i : i - perRow;
    const inRow = row === 0 ? perRow : roomCount - perRow;
    const room = new THREE.Group();
    const wall = mesh(kit, roomGeo, grey);
    room.add(wall);
    room.position.set((col - (inRow - 1) / 2) * 1.25, 0.95 + row * 1.45, -1.7);
    room.userData.index = i;
    g.add(room);
    g.rooms.push(room);
  }
  return g;
}

// ---------------------------------------------------------------------------
// The Listener: the quantum computer, gold rings around a glowing core.

export function listenerModel(kit: Kit): THREE.Group & { advance(dt: number): void } {
  const g = new THREE.Group() as THREE.Group & { advance(dt: number): void };
  const gold = kit.materials.quantumGold;
  const core = mesh(kit, new THREE.IcosahedronGeometry(0.42, 1), gold);
  g.add(core);
  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = mesh(kit, new THREE.TorusGeometry(0.75 + i * 0.22, 0.03, 8, 48), gold);
    r.rotation.set(Math.PI / 2 + i * 0.5, i * 0.7, 0);
    rings.push(r);
    g.add(r);
  }
  // the chandelier stem the quantum machine hangs from
  const stem = mesh(kit, new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), kit.materials.matteGrey);
  stem.position.y = 1.2;
  g.add(stem);
  g.advance = (dt) => rings.forEach((r, i) => (r.rotation.z += dt * (0.4 + i * 0.25)));
  return g;
}

// ---------------------------------------------------------------------------
// The Collector: a grey figure with a clamp and a glass jar.

export function collectorFigure(kit: Kit): THREE.Group & { jar: THREE.Mesh } {
  const g = new THREE.Group() as THREE.Group & { jar: THREE.Mesh };
  const grey = kit.materials.matteGrey;
  const body = mesh(kit, new THREE.CylinderGeometry(0.32, 0.42, 1.3, 12), grey);
  body.position.y = 0.65;
  const head = mesh(kit, new THREE.SphereGeometry(0.26, 16, 12), grey);
  head.position.y = 1.55;
  const brim = mesh(kit, new THREE.CylinderGeometry(0.45, 0.45, 0.04, 20), grey);
  brim.position.y = 1.72;
  const crown = mesh(kit, new THREE.CylinderGeometry(0.24, 0.26, 0.3, 16), grey);
  crown.position.y = 1.88;
  const clamp = mesh(kit, new THREE.TorusGeometry(0.16, 0.05, 8, 16, Math.PI * 1.4), kit.materials.glowRust);
  clamp.position.set(0.55, 0.95, 0.1);
  const glassMat = kit.track(new THREE.MeshPhysicalMaterial({ color: 0xcfd8d6, transparent: true, opacity: 0.28, roughness: 0.1, transmission: 0.6 }));
  const jar = mesh(kit, new THREE.CylinderGeometry(0.32, 0.32, 0.7, 20, 1, true), glassMat);
  jar.castShadow = false;
  jar.position.set(-0.75, 0.35, 0.2);
  g.add(body, head, brim, crown, clamp, jar);
  g.jar = jar;
  return g;
}
