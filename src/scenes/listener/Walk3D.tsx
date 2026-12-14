import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Scene 3's 3D views, built in code (no outside assets), low-poly, loaded only
 * in this scene and disposed on leaving. Drag to turn; nothing spins by itself.
 * The 2D fallback (Walk2D) is used with reduced motion or if WebGL fails.
 *
 * crates:  value blocks packed into crates of size; the leftover blocks stand apart, darker.
 * stairs:  the leftovers as steps of a spiral, r steps per turn, so equal heights stack into columns.
 * ripple:  waves across the counting register: before the inverse QFT every number is equally likely;
 *          after it, wrong answers cancel and the repeating ones reinforce (ideal theory).
 * bars:    the Aer measurements as bars, with the ideal theory as outlines.
 */
import { MAX_DRAWN_CRATES, type Walk3DProps } from "./walkShared";

export type { Walk3DProps };

const GRAPHITE = 0x2b2b2a;
const MID = 0x8f8c86;
const LIGHT = 0xc9c7c1;
const PAPER = 0xd9d8d4;
const SAGE = 0x3f5239;
const RUST = 0x863822;


export default function Walk3D(props: Walk3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const key = JSON.stringify(props, (k, v) => (k === "onFail" ? undefined : v));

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
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 10, 6);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 2000);
    const world = new THREE.Group();
    scene.add(world);
    const disposables: { dispose(): void }[] = [];
    const mat = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) => {
      const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
      disposables.push(m);
      return m;
    };
    const geo = <G extends THREE.BufferGeometry>(g: G) => (disposables.push(g), g);
    let frame: ((t: number) => void) | null = null;
    let target = new THREE.Vector3();
    let dist = 20;
    let tilt = 0.5;
    let turn = 0.6;

    const p = props;
    if (p.mode === "crates") {
      const size = Math.max(1, p.size);
      const cols = Math.ceil(Math.sqrt(size));
      const rows = Math.ceil(size / cols);
      const full = Math.floor(p.value / size);
      const left = p.value - full * size;
      const drawn = Math.min(full, MAX_DRAWN_CRATES);
      const cube = geo(new THREE.BoxGeometry(0.82, 0.82, 0.82));
      const crateW = cols + 0.8;
      const crateD = rows + 0.8;
      const gap = 1.2;
      const blocks = drawn * size + left;
      const inst = new THREE.InstancedMesh(cube, mat(LIGHT), Math.max(1, drawn * size));
      const leftInst = new THREE.InstancedMesh(cube, mat(GRAPHITE), Math.max(1, left));
      const m4 = new THREE.Matrix4();
      let i = 0;
      for (let c = 0; c < drawn; c++) {
        const ox = c * (crateW + gap);
        for (let k = 0; k < size; k++) inst.setMatrixAt(i++, m4.makeTranslation(ox + (k % cols) - (cols - 1) / 2, 0.45, Math.floor(k / cols) - (rows - 1) / 2));
        const box = new THREE.LineSegments(geo(new THREE.EdgesGeometry(geo(new THREE.BoxGeometry(crateW, 1.4, crateD)))), new THREE.LineBasicMaterial({ color: MID }));
        disposables.push(box.material as THREE.Material);
        box.position.set(ox, 0.6, 0);
        world.add(box);
      }
      inst.count = drawn * size;
      const lx = drawn * (crateW + gap) + (drawn ? 0.6 : 0);
      for (let k = 0; k < left; k++) leftInst.setMatrixAt(k, m4.makeTranslation(lx + (k % cols) - (cols - 1) / 2, 0.45, Math.floor(k / cols) - (rows - 1) / 2));
      leftInst.count = left;
      world.add(inst, leftInst);
      const span = Math.max(lx + cols, crateW);
      target.set(span / 2 - crateW / 2, 0, 0);
      dist = Math.max(10, span * 1.25 + rows);
      void blocks;
    } else if (p.mode === "stairs") {
      const r = Math.max(1, p.period);
      const R = Math.max(3, r * 0.55);
      const H = 4;
      const lift = H + 1.2;
      const step = geo(new THREE.BoxGeometry(1.6, 1, 1.1));
      const top = mat(GRAPHITE);
      const side = mat(LIGHT);
      p.values.forEach((v, x) => {
        const turnNo = Math.floor(x / r);
        const ang = (2 * Math.PI * (x % r)) / r;
        const h = Math.max(0.12, (v / p.N) * H);
        const mesh = new THREE.Mesh(step, x === p.mark ? mat(SAGE) : v === 1 ? top : side);
        mesh.scale.set(1, h, 1);
        mesh.position.set(Math.cos(ang) * R, turnNo * lift + h / 2, Math.sin(ang) * R);
        mesh.rotation.y = -ang;
        world.add(mesh);
      });
      const turns = Math.ceil(p.values.length / r);
      target.set(0, (turns * lift) / 2, 0);
      dist = Math.max(R * 4, turns * lift * 1.9);
      tilt = 0.35;
    } else if (p.mode === "ripple") {
      const W = p.ideal.length;
      const D = 18;
      const plane = geo(new THREE.PlaneGeometry(W * 0.4, D * 0.5, W - 1, D - 1));
      plane.rotateX(-Math.PI / 2);
      const surf = new THREE.Mesh(plane, mat(LIGHT, { side: THREE.DoubleSide }));
      const wire = new THREE.LineSegments(geo(new THREE.WireframeGeometry(plane)), new THREE.LineBasicMaterial({ color: MID }));
      disposables.push(wire.material as THREE.Material);
      world.add(surf, wire);
      const peak = Math.max(...p.ideal, 1e-9);
      const amp = p.ideal.map((v) => Math.sqrt(v / peak));
      const pos = plane.attributes.position as THREE.BufferAttribute;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let mix = p.after ? 0 : 1;
      frame = (t) => {
        mix += ((p.after ? 1 : 0) - mix) * 0.04;
        for (let k = 0; k < pos.count; k++) {
          const col = k % W;
          const row = Math.floor(k / W);
          const a = (1 - mix) * 0.45 + mix * amp[col];
          pos.setY(k, a * 1.6 * Math.sin((reduce ? 0 : t / 600) - row * 0.6));
        }
        pos.needsUpdate = true;
        plane.computeVertexNormals();
      };
      target.set(0, 0, 0);
      dist = W * 0.42;
      tilt = 0.6;
      turn = 0.15;
    } else if (p.mode === "bars") {
      const n = p.measured.length;
      const peak = Math.max(...p.measured, ...(p.showIdeal ? p.ideal : []), 1e-9);
      const box = geo(new THREE.BoxGeometry(0.7, 1, 0.7));
      const bar = mat(GRAPHITE);
      p.measured.forEach((v, i) => {
        if (v <= 0) return;
        const h = (v / peak) * 8;
        const m = new THREE.Mesh(box, bar);
        m.scale.set(1, h, 1);
        m.position.set(i - n / 2, h / 2, 0);
        world.add(m);
      });
      if (p.showIdeal) {
        const edges = geo(new THREE.EdgesGeometry(geo(new THREE.BoxGeometry(0.9, 1, 0.9))));
        const lm = new THREE.LineBasicMaterial({ color: SAGE });
        disposables.push(lm);
        p.ideal.forEach((v, i) => {
          if (v < 0.002) return;
          const h = (v / peak) * 8;
          const e = new THREE.LineSegments(edges, lm);
          e.scale.set(1, h, 1);
          e.position.set(i - n / 2, h / 2, 0);
          world.add(e);
        });
      }
      const floor = new THREE.Mesh(geo(new THREE.BoxGeometry(n + 1, 0.08, 2)), mat(PAPER));
      floor.position.y = -0.04;
      world.add(floor);
      target.set(0, 3, 0);
      dist = n * 0.85;
      tilt = 0.3;
      turn = 0.25;
    }
    void RUST;

    // drag to turn; nothing turns by itself
    let dragging = false;
    let lx = 0;
    let ly = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      turn += (e.clientX - lx) * 0.008;
      tilt = Math.max(0.05, Math.min(1.3, tilt + (e.clientY - ly) * 0.006));
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = () => (dragging = false);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    let raf = 0;
    const render = (t: number) => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const fit = Math.max(1, (1.4 * 1) / camera.aspect);
      camera.position.set(
        target.x + Math.sin(turn) * Math.cos(tilt) * dist * fit,
        target.y + Math.sin(tilt) * dist * fit,
        target.z + Math.cos(turn) * Math.cos(tilt) * dist * fit,
      );
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      frame?.(t);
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
      world.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={host} className="s3w__3d" aria-hidden="true" />;
}
