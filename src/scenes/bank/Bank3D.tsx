import { useEffect, useRef } from "react";
import * as THREE from "three";

import { roomGrid, type RoomTone } from "./Bank2D";

export type { RoomTone };

const GRAPHITE = 0x2b2b2a;
const STONE = 0xc6c4bf;
const PAPER = 0xe4e3df;
const MID = 0x8f8c86;
const TONES: Record<RoomTone, number> = { unchecked: 0xafada8, risk: 0x863822, safe: 0x3f5239, none: 0x6f6c66 };

/**
 * Scene 7's bank, low-poly and built in code: a plinth, columns, a pediment,
 * and one small padlock per room on the front wall. Padlocks are grey until
 * checked, rust when weak, sage when relocked or already new. Drag to turn;
 * it never turns by itself. Disposed on leaving. Calls onFail if WebGL fails.
 */
export default function Bank3D({ tones, onFail }: { tones: RoomTone[]; onFail?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ set(t: RoomTone[]): void } | null>(null);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      onFail?.();
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a877f, 2.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.3);
    sun.position.set(3, 6, 8);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const world = new THREE.Group();
    scene.add(world);
    const trash: { dispose(): void }[] = [];
    const mat = (c: number) => {
      const m = new THREE.MeshLambertMaterial({ color: c, flatShading: true });
      trash.push(m);
      return m;
    };
    const geo = <G extends THREE.BufferGeometry>(g: G) => (trash.push(g), g);

    // plinth, steps, wall, roof
    const stone = mat(STONE);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      world.add(o);
      return o;
    };
    add(geo(new THREE.BoxGeometry(7.2, 0.35, 3.2)), stone, 0, 0.175, 0);
    add(geo(new THREE.BoxGeometry(6.8, 0.3, 2.8)), mat(PAPER), 0, 0.5, 0);
    add(geo(new THREE.BoxGeometry(6, 3, 1.6)), mat(PAPER), 0, 2.15, -0.4);
    const col = geo(new THREE.CylinderGeometry(0.2, 0.22, 3, 6));
    for (let i = 0; i < 6; i++) add(col, stone, -2.75 + i * 1.1, 2.15, 0.85);
    add(geo(new THREE.BoxGeometry(6.6, 0.35, 2.6)), stone, 0, 3.8, 0.1);
    const roof = new THREE.Shape();
    roof.moveTo(-3.4, 0);
    roof.lineTo(3.4, 0);
    roof.lineTo(0, 1.1);
    roof.closePath();
    const ped = add(geo(new THREE.ExtrudeGeometry(roof, { depth: 2.6, bevelEnabled: false })), mat(GRAPHITE), 0, 3.97, -1.2);
    void ped;

    // padlocks on the wall, between the columns: a body and a shackle each
    const body = geo(new THREE.BoxGeometry(0.56, 0.46, 0.16));
    const shackle = geo(new THREE.TorusGeometry(0.18, 0.06, 4, 8, Math.PI));
    const lockMats = new Map<RoomTone, THREE.Material>();
    const lockMat = (t: RoomTone) => {
      if (!lockMats.has(t)) lockMats.set(t, mat(TONES[t]));
      return lockMats.get(t)!;
    };
    let locks: THREE.Group[] = [];
    const build = (t: RoomTone[]) => {
      locks.forEach((g) => world.remove(g));
      locks = [];
      const { cols, rows } = roomGrid(t.length);
      t.forEach((tone, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const g = new THREE.Group();
        const b = new THREE.Mesh(body, lockMat(tone));
        const s = new THREE.Mesh(shackle, lockMat(tone));
        s.position.y = 0.23;
        // weak: the shackle lifted, as if open
        if (tone === "risk") s.position.y = 0.36;
        g.add(b, s);
        // in front of the columns, one per gap between them, so every padlock can be seen
        g.position.set(-((cols - 1) * 1.1) / 2 + c * 1.1, 3.05 - r * (2.2 / Math.max(rows, 1)), 1.25);
        world.add(g);
        locks.push(g);
      });
    };
    build(tones);
    api.current = { set: build };

    const edges = new THREE.LineSegments(geo(new THREE.EdgesGeometry(geo(new THREE.BoxGeometry(6, 3, 1.6)))), new THREE.LineBasicMaterial({ color: MID }));
    trash.push(edges.material as THREE.Material);
    edges.position.set(0, 2.15, -0.4);
    world.add(edges);

    let turn = -0.25;
    let dragging = false;
    let lx = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lx = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      turn = Math.max(-1.2, Math.min(1.2, turn + (e.clientX - lx) * 0.01));
      lx = e.clientX;
    };
    const up = () => (dragging = false);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    let raf = 0;
    const render = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const d = 15 * Math.max(1, 1.45 / camera.aspect);
      camera.position.set(Math.sin(turn) * d, 3.2, Math.cos(turn) * d);
      camera.lookAt(0, 2.5, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      api.current = null;
      trash.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.set(tones);
  }, [tones]);

  return <div ref={host} className="s7__bank3d-canvas" aria-hidden="true" />;
}

