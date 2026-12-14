import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { DioramaState } from "./Diorama2D";

const PAPER = 0xf1efe9;
const INK = 0x2b2b2a;
const RISK = 0x863822; // --risk, rust: an opened copy
const GLASS = 0x9d9a92;
const BG = 0xd9d8d4;

/** Where things stand along the time axis (x): the line and the jar today, the quantum computer later. */
const JAR_X = -2.2;
const QC_X = 3.0;
/** How far the camera travels along time for the marker going from 0 to 1. */
const TRAVEL = 3.0;

/**
 * Scene 2 in 3D (V9 3.6): a small diorama. Sealed envelopes glow as they
 * travel through the pipe; the thief's tap drops a copy into a glass jar for
 * every visit (the same count as the stack on the main screen). As the time
 * marker moves, the camera moves forward in time, and the quantum computer
 * comes out of the haze; when it arrives, its rings pulse and the copies in
 * the jar turn rust, one after another. Lazy-loaded; disposed on leaving;
 * calls onFail if WebGL fails.
 */
export default function Diorama3D(props: DioramaState & { onFail?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const want = useRef(props);
  want.current = props;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      props.onFail?.();
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a877f, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(-3, 8, 6);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(32, 1.7, 0.1, 100);
    const trash: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(t: T) => (trash.push(t), t);
    const lambert = (c: number, extra: THREE.MeshLambertMaterialParameters = {}) => keep(new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra }));

    // ---- the ground: a faint line for the time axis ----
    const axis = new THREE.Mesh(keep(new THREE.BoxGeometry(9, 0.01, 0.01)), lambert(INK, { transparent: true, opacity: 0.35 }));
    axis.position.set(0.4, 0, 0.9);
    scene.add(axis);

    // ---- the pipe: the line between you and your bank ----
    const PIPE_Y = 1.25, PIPE_FROM = -4.4, PIPE_TO = -0.2;
    const pipe = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.15, 0.15, PIPE_TO - PIPE_FROM, 20, 1, true)), lambert(GLASS, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set((PIPE_FROM + PIPE_TO) / 2, PIPE_Y, 0);
    scene.add(pipe);

    // the glow: a soft round sprite, drawn once
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,250,235,0.95)");
    grad.addColorStop(0.4, "rgba(255,244,220,0.45)");
    grad.addColorStop(1, "rgba(255,244,220,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const glowTex = keep(new THREE.CanvasTexture(c));
    const glowMat = keep(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false }));

    // sealed envelopes, travelling through the pipe
    const envGeom = keep(new THREE.BoxGeometry(0.24, 0.05, 0.16));
    const envMat = keep(new THREE.MeshBasicMaterial({ color: PAPER }));
    const sealGeom = keep(new THREE.BoxGeometry(0.05, 0.055, 0.05));
    const sealMat = lambert(INK);
    const envelopes = Array.from({ length: 4 }, () => {
      const e = new THREE.Group();
      e.add(new THREE.Mesh(envGeom, envMat));
      e.add(new THREE.Mesh(sealGeom, sealMat));
      const halo = new THREE.Sprite(glowMat);
      halo.scale.set(0.7, 0.7, 1);
      e.add(halo);
      scene.add(e);
      return e;
    });

    // ---- the thief's tap, and the jar under it ----
    const tap = new THREE.Mesh(keep(new THREE.BoxGeometry(0.18, 0.4, 0.36)), lambert(INK));
    tap.position.set(JAR_X, PIPE_Y, 0);
    scene.add(tap);
    const drop = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, PIPE_Y - 0.95, 8)), lambert(INK));
    drop.position.set(JAR_X, (PIPE_Y + 0.95) / 2, 0);
    scene.add(drop);
    const JAR_H = 0.95;
    const jar = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.42, 0.4, JAR_H, 28, 1, true)), lambert(GLASS, { transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    jar.position.set(JAR_X, JAR_H / 2, 0);
    scene.add(jar);
    const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 28)), lambert(GLASS));
    base.position.set(JAR_X, 0.01, 0);
    scene.add(base);
    // the copies in the jar: up to 17, the same count as the main screen's stack
    const MAX = 17;
    const copyGeom = keep(new THREE.BoxGeometry(0.5, 0.03, 0.34));
    const copies = Array.from({ length: MAX }, (_, i) => {
      const m = new THREE.Mesh(copyGeom, lambert(PAPER));
      m.position.set(JAR_X + Math.sin(i * 2.4) * 0.04, 0.04 + i * 0.05, Math.cos(i * 1.7) * 0.03);
      m.rotation.y = Math.sin(i * 1.3) * 0.5;
      m.visible = false;
      scene.add(m);
      return { m, fall: 0, mat: m.material as THREE.MeshLambertMaterial };
    });

    // ---- the quantum computer, later, in the haze: stacked plates and its rings ----
    const qc = new THREE.Group();
    qc.position.set(QC_X, 0, 0);
    const qcMats: THREE.Material[] = [];
    const qcMat = lambert(INK, { transparent: true });
    const plateMat = lambert(0x6f6c66, { transparent: true });
    qcMats.push(qcMat, plateMat);
    [0.42, 0.34, 0.26].forEach((r, i) => {
      const plate = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, 0.05, 28)), plateMat);
      plate.position.y = 1.5 - i * 0.42;
      qc.add(plate);
    });
    for (let k = 0; k < 4; k++) {
      const rod = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6)), qcMat);
      rod.position.set(Math.cos((k * Math.PI) / 2) * 0.2, 1.08, Math.sin((k * Math.PI) / 2) * 0.2);
      qc.add(rod);
    }
    const chip = new THREE.Mesh(keep(new THREE.BoxGeometry(0.2, 0.08, 0.2)), qcMat);
    chip.position.y = 0.55;
    qc.add(chip);
    const ringMat = lambert(INK, { transparent: true, opacity: 0 });
    qcMats.push(ringMat);
    const rings = [0, 1, 2].map(() => {
      const r = new THREE.Mesh(keep(new THREE.TorusGeometry(0.5, 0.015, 6, 40)), ringMat);
      r.position.y = 1.0;
      qc.add(r);
      return r;
    });
    scene.add(qc);

    // ---- motion ----
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let time = want.current.time;
    let shown = 0;
    let arrivedAt = 0;
    const t0 = performance.now();
    const rust = new THREE.Color(RISK);
    const paper = new THREE.Color(PAPER);

    let raf = 0;
    const render = () => {
      const now = performance.now();
      const s = want.current;
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h;

      // the camera moves forward in time with the marker
      time = reduced ? s.time : time + (s.time - time) * 0.08;
      const camX = JAR_X + 0.4 + time * TRAVEL;
      const half = 3.6; // keep about 7 units across in view, whatever the panel's shape
      const d = Math.max(half / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect), 1.3 / Math.tan((camera.fov * Math.PI) / 360));
      camera.position.set(camX, 0.75 + d * 0.32, d);
      camera.lookAt(camX, 0.7, 0);
      camera.updateProjectionMatrix();

      // the envelopes keep travelling, glowing
      const secs = reduced ? 0 : (now - t0) / 1000;
      envelopes.forEach((e, i) => {
        const span = PIPE_TO - PIPE_FROM;
        const x = PIPE_FROM + (((secs * 0.7 + (i * span) / envelopes.length) % span) + span) % span;
        e.position.set(x, PIPE_Y, 0);
      });

      // the copies: one per visit, each drops from the tap into the jar
      const n = Math.min(MAX, s.copies);
      copies.forEach((c, i) => {
        const on = i < n;
        if (on && !c.m.visible) c.fall = reduced || i < shown ? 0 : 1;
        c.m.visible = on;
        if (!on) return;
        c.fall = Math.max(0, c.fall - 0.05);
        c.m.position.y = 0.04 + i * 0.05 + c.fall * (PIPE_Y - 0.04 - i * 0.05);
        // opened copies turn rust
        c.mat.color.lerp(i < s.opened ? rust : paper, reduced ? 1 : 0.15);
      });
      shown = n;

      // the quantum computer: hidden in the haze until the marker passes it
      const seen = Math.max(0, Math.min(1, (time - s.hazeFrom) / (1 - s.hazeFrom) + 0.2));
      qcMats.forEach((m) => ((m as THREE.MeshLambertMaterial).opacity = seen));
      qc.visible = seen > 0.01;
      if (s.opened > 0 && !arrivedAt) arrivedAt = now;
      if (s.opened === 0) arrivedAt = 0;
      if (arrivedAt) {
        const k = reduced ? 0.5 : ((now - arrivedAt) / 1400) % 1;
        rings.forEach((r, i) => {
          const p = (k + i / 3) % 1;
          r.scale.setScalar(0.6 + p * 1.4);
          r.rotation.x = Math.PI / 2;
        });
        ringMat.opacity = seen * 0.7;
      } else ringMat.opacity = 0;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    scene.background = null;
    renderer.setClearColor(BG, 0);

    return () => {
      cancelAnimationFrame(raf);
      trash.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="s2__diorama-canvas" aria-hidden="true" />;
}
