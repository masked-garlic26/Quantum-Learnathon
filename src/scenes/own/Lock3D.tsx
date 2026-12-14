import { useEffect, useRef } from "react";
import * as THREE from "three";

import type { LockKind } from "./Lock2D";

const RISK = 0x863822; // --risk, rust
const SAFE = 0x3f5239; // --safe, sage
const BOX = 0x8f8c86;
const INK = 0x2b2b2a;
const PAPER = 0xf1efe9;

/**
 * Scene 8 in 3D (V9 3.6), following the three real steps on screen:
 * 1. the key is shared and wraps (the wrap is rust for X25519, sage for X-Wing);
 * 2. the statement drops into a box and the lid shuts (AES-256-GCM, always sage);
 * 3. the bank's padlock shuts on the box (rust for RSA-2048, sage for ML-DSA-65).
 * Everything eases towards the state for `steps`, so Back and jumps land right.
 * Lazy-loaded; disposed on leaving; calls onFail if WebGL fails.
 */
export default function Lock3D({ steps, kind, onFail }: { steps: number; kind: LockKind; onFail?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const want = useRef({ steps, kind });
  want.current = { steps, kind };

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
    sun.position.set(-3, 7, 6);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(26, 3, 0.1, 100);
    const trash: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(t: T) => (trash.push(t), t);
    const lambert = (c: number, extra: THREE.MeshLambertMaterialParameters = {}) => keep(new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra }));

    // ---- the box: a floor, four walls and a lid hinged at the back ----
    const W = 1.5, D = 1.0, H = 0.5, T = 0.05;
    const boxMat = lambert(BOX);
    const box = new THREE.Group();
    box.position.set(0.45, 0, 0);
    const part = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), boxMat);
      m.position.set(x, y, z);
      box.add(m);
    };
    part(W, T, D, 0, T / 2, 0);
    part(W, H, T, 0, H / 2, D / 2 - T / 2);
    part(W, H, T, 0, H / 2, -D / 2 + T / 2);
    part(T, H, D, W / 2 - T / 2, H / 2, 0);
    part(T, H, D, -W / 2 + T / 2, H / 2, 0);
    const hinge = new THREE.Group();
    hinge.position.set(0, H, -D / 2);
    const lid = new THREE.Mesh(keep(new THREE.BoxGeometry(W + 0.04, T, D + 0.02)), boxMat);
    lid.position.set(0, T / 2, D / 2);
    hinge.add(lid);
    box.add(hinge);
    scene.add(box);

    // ---- the statement: a sheet with three ink lines ----
    const sheet = new THREE.Group();
    const paper = new THREE.Mesh(keep(new THREE.BoxGeometry(1.0, 0.02, 0.72)), lambert(PAPER));
    sheet.add(paper);
    const lineGeom = keep(new THREE.BoxGeometry(0.7, 0.005, 0.04));
    const inkMat = lambert(INK);
    [-0.18, 0, 0.18].forEach((z) => {
      const l = new THREE.Mesh(lineGeom, inkMat);
      l.position.set(0, 0.013, z);
      sheet.add(l);
    });
    box.add(sheet);

    // ---- the key, and the wrap around it ----
    const key = new THREE.Group();
    key.position.set(-1.25, 0.35, 0.1);
    const keyMat = lambert(INK);
    const bow = new THREE.Mesh(keep(new THREE.TorusGeometry(0.16, 0.05, 10, 24)), keyMat);
    bow.position.x = -0.32;
    const shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 10)), keyMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.04;
    const bit = new THREE.Mesh(keep(new THREE.BoxGeometry(0.08, 0.14, 0.05)), keyMat);
    bit.position.set(0.28, -0.08, 0);
    key.add(bow, shaft, bit);
    key.rotation.set(-0.55, 0, 0.12); // face the camera, which looks down a little
    scene.add(key);
    const wrapMat = lambert(RISK);
    const wrap = new THREE.Group();
    [-0.05, 0.12].forEach((x) => {
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.11, 0.028, 8, 22)), wrapMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = x;
      wrap.add(ring);
    });
    key.add(wrap);

    // ---- the bank's padlock, on the front of the box ----
    const lockMat = lambert(RISK);
    const padlock = new THREE.Group();
    padlock.position.set(0, H * 0.55, D / 2 + 0.06);
    const body = new THREE.Mesh(keep(new THREE.BoxGeometry(0.32, 0.26, 0.1)), lockMat);
    const shackle = new THREE.Mesh(keep(new THREE.TorusGeometry(0.1, 0.03, 8, 20, Math.PI)), lockMat);
    padlock.add(body, shackle);
    box.add(padlock);

    // ---- the motion: everything eases towards the state the steps ask for ----
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = { key: 0, wrap: 0, sheet: 0, lid: 0, lock: 0, shut: 0 };
    let spin = 0;
    const toward = (k: keyof typeof now, to: number, rate: number) => {
      now[k] = reduced ? to : now[k] + (to - now[k]) * rate;
    };
    const tmp = new THREE.Color();

    let raf = 0;
    const render = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // fit about 3.4 units across and 1.6 up, whatever the panel's shape
      const fitW = 3.4 / 2 / Math.tan((camera.fov * Math.PI) / 360) / camera.aspect;
      const fitH = 1.6 / 2 / Math.tan((camera.fov * Math.PI) / 360);
      const d = Math.max(fitW, fitH) + 1;
      camera.position.set(0, d * 0.55, d * 0.85);
      camera.lookAt(-0.1, 0.25, 0);
      camera.updateProjectionMatrix();

      const { steps: s, kind: k } = want.current;
      toward("key", s >= 1 ? 1 : 0, 0.12);
      toward("wrap", s >= 1 ? 1 : 0, 0.06);
      toward("sheet", s >= 2 ? 1 : 0, 0.08);
      toward("lid", s >= 2 && now.sheet > 0.85 ? 1 : 0, 0.1);
      toward("lock", s >= 3 ? 1 : 0, 0.12);
      toward("shut", s >= 3 && now.lock > 0.8 ? 1 : 0, 0.14);

      // 1. the key grows in, the wrap tightens and turns around it
      key.scale.setScalar(Math.max(0.001, now.key));
      key.visible = now.key > 0.01;
      wrap.scale.setScalar(Math.max(0.001, 1.9 - 0.9 * now.wrap));
      wrap.visible = now.wrap > 0.02;
      if (!reduced) spin += 0.02 * (1 - now.wrap) + 0.004;
      wrap.rotation.x = spin;
      tmp.setHex(k === "old" ? RISK : SAFE);
      wrapMat.color.lerp(tmp, reduced ? 1 : 0.1);
      // 2. the statement drops in, the lid shuts
      sheet.position.set(0, 0.07 + (1 - now.sheet) * 0.9, 0);
      sheet.rotation.z = (1 - now.sheet) * 0.25;
      sheet.visible = s >= 1 || now.sheet > 0.01;
      hinge.rotation.x = -1.9 * (1 - now.lid);
      // 3. the padlock appears, its shackle comes down
      padlock.visible = now.lock > 0.01;
      padlock.scale.setScalar(Math.max(0.001, now.lock));
      shackle.position.y = 0.13 + 0.14 * (1 - now.shut);
      tmp.setHex(k === "old" ? RISK : SAFE);
      lockMat.color.lerp(tmp, reduced ? 1 : 0.1);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      trash.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="s8__box3d-canvas" aria-hidden="true" />;
}
