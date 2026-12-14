import { useEffect, useRef } from "react";
import * as THREE from "three";
import { BAD_3D, GOOD_3D, dotsWithin } from "../../core/lattice.mjs";
import { answerVector } from "./hints";

type Props = {
  /** Steps along each of the three long arrows. */
  steps: number[];
  /** Turn slowly by itself (stops while the viewer drags). */
  turning: boolean;
  /** Hint: a dotted sage arrow to the shortest hop, and the grid turns to show it best. */
  hint?: boolean;
  /** Won: the hop turns sage. */
  won?: boolean;
  /** The landing is the proven shortest hop (also after "Show me"): it glows. */
  glow?: boolean;
};

const GRAPHITE = 0x2b2b2a;
const PAPER = 0xd9d8d4;
/** Each arrow its own shade, matching the swatches beside the steppers (grid.css). */
const SHADES = [0x2b2b2a, 0x6f6c66, 0x9d9a92];
const SAGE = 0x5f7a5f;

/**
 * Scene 4 in 3D: every combination of (2, 1, 0), (-1, 2, 1) and (0, -1, 3)
 * within 8 of the centre. Small graphite spheres, no lines, a gentle depth
 * fade. The long arrows and the viewer's move are drawn on top.
 * The only place three.js is used. Everything is disposed on leaving.
 */
export default function Grid3D({ steps, turning, hint = false, won = false, glow = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setMove(steps: number[], won: boolean): void; setTurning(on: boolean): void; setHint(on: boolean): void; setGlow(on: boolean): void } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(PAPER, 26, 46);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 3000);
    camera.position.set(0, 0, 34);

    const world = new THREE.Group();
    world.rotation.set(-0.5, 0.6, 0);
    scene.add(world);

    // the dots
    const dots = dotsWithin(GOOD_3D, 8, 10);
    const sphere = new THREE.SphereGeometry(0.2, 12, 8);
    const graphite = new THREE.MeshBasicMaterial({ color: GRAPHITE });
    const field = new THREE.InstancedMesh(sphere, graphite, dots.length);
    const m = new THREE.Matrix4();
    dots.forEach((p, i) => {
      const s = p.every((x: number) => x === 0) ? 2.2 : 1;
      m.makeScale(s, s, s).setPosition(p[0], p[1], p[2]);
      field.setMatrixAt(i, m);
    });
    world.add(field);

    // the three long arrows, each in its own shade
    const arrows: THREE.Object3D[] = [];
    (BAD_3D as number[][]).forEach((v, i) => {
      const dir = new THREE.Vector3(v[0], v[1], v[2]);
      const a = new THREE.ArrowHelper(dir.clone().normalize(), new THREE.Vector3(), dir.length(), SHADES[i], 0.9, 0.45);
      world.add(a);
      arrows.push(a);
    });

    // the viewer's path: a chain of hops in each arrow's shade, the landing dot marked, and the hop itself on a win
    const path = new THREE.Group();
    world.add(path);
    const hopMats = SHADES.map((c) => new THREE.LineBasicMaterial({ color: c }));
    const knot = new THREE.SphereGeometry(0.16, 8, 6);
    const knotMats = SHADES.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    const landGeom = new THREE.SphereGeometry(0.55, 16, 12);
    const landMat = new THREE.MeshBasicMaterial({ color: GRAPHITE, wireframe: true });
    const land = new THREE.Mesh(landGeom, landMat);
    const wonGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const wonLine = new THREE.Line(wonGeom, new THREE.LineBasicMaterial({ color: SAGE }));
    land.visible = wonLine.visible = false;
    world.add(land, wonLine);

    // the hint: a dotted sage arrow to the shortest hop
    const target = answerVector(3);
    const hintGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(target[0], target[1], target[2])]);
    const hintLine = new THREE.Line(hintGeom, new THREE.LineDashedMaterial({ color: SAGE, dashSize: 0.25, gapSize: 0.18 }));
    hintLine.computeLineDistances();
    const hintHead = new THREE.ArrowHelper(new THREE.Vector3(...target).normalize(), new THREE.Vector3(...target).multiplyScalar(0.999), 0.001, SAGE, 0.55, 0.3);
    hintLine.visible = hintHead.visible = false;
    world.add(hintLine, hintHead);

    // V9 3.6: the proven shortest hop as a glowing path. The end point comes from
    // answerVector(3), which reads the steps off the proof's search: nothing typed in.
    const glowTo = new THREE.Vector3(target[0], target[1], target[2]);
    const glowCurve = new THREE.LineCurve3(new THREE.Vector3(), glowTo);
    const coreGeom = new THREE.TubeGeometry(glowCurve, 1, 0.12, 10, false);
    const haloGeom = new THREE.TubeGeometry(glowCurve, 1, 0.3, 14, false);
    const coreMat = new THREE.MeshBasicMaterial({ color: SAGE });
    const haloMat = new THREE.MeshBasicMaterial({ color: SAGE, transparent: true, opacity: 0.4, depthWrite: false });
    const glowPath = new THREE.Group();
    const endGeom = new THREE.SphereGeometry(0.42, 18, 12);
    const endHalo = new THREE.Mesh(endGeom, haloMat);
    endHalo.position.copy(glowTo);
    glowPath.add(new THREE.Mesh(coreGeom, coreMat), new THREE.Mesh(haloGeom, haloMat), endHalo);
    glowPath.visible = false;
    world.add(glowPath);
    let glowing = false;
    let glowSince = 0;

    let spinning = true;
    /** Flying: scroll or pinch moves the camera in and out (0.45 to 2.2 times the framed distance). */
    let zoom = 1;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchFrom = 0;
    let dragging = false;
    let hinting = false;
    let last = { x: 0, y: 0 };
    /** The camera backs off so the start, the whole path and the landing dot stay in view. */
    let camTarget = 34;
    const aim = new THREE.Vector3();
    const aimNow = new THREE.Vector3();
    let dotScale = 1;
    const clearPath = () => {
      for (const o of [...path.children]) {
        path.remove(o);
        (o as THREE.Line).geometry?.dispose();
      }
    };
    api.current = {
      setMove(s, isWon) {
        clearPath();
        let at = new THREE.Vector3();
        const box = new THREE.Box3(new THREE.Vector3(-4, -4, -4), new THREE.Vector3(4, 4, 4));
        s.forEach((n, i) => {
          const b = (BAD_3D as number[][])[i];
          const step = new THREE.Vector3(b[0], b[1], b[2]).multiplyScalar(Math.sign(n));
          for (let k = 0; k < Math.abs(n); k++) {
            const next = at.clone().add(step);
            path.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([at, next]), hopMats[i]));
            const dot = new THREE.Mesh(knot, knotMats[i]);
            dot.position.copy(next);
            path.add(dot);
            at = next;
            box.expandByPoint(at);
          }
        });
        const moved = s.some((x) => x !== 0);
        land.visible = moved;
        land.position.copy(at);
        landMat.color.set(isWon ? SAGE : GRAPHITE);
        wonLine.visible = moved && isWon;
        wonGeom.setFromPoints([new THREE.Vector3(), at]);
        // Frame the start, the whole path and the landing dot: aim at their middle, back off to fit them.
        box.getCenter(aim);
        const radius = box.getSize(new THREE.Vector3()).length() / 2;
        camTarget = Math.max(34, radius * 2.9);
        // Far out, the dots and knots grow a little, so they shrink on screen but never vanish.
        const want = Math.max(1, Math.sqrt(camTarget / 34) * 1.4 - 0.4);
        const f = want / dotScale;
        if (Math.abs(f - 1) > 0.01) {
          sphere.scale(f, f, f);
          knot.scale(f, f, f);
          landGeom.scale(f, f, f);
          dotScale = want;
        }
      },
      setTurning(on) {
        spinning = on;
      },
      setHint(on) {
        hinting = on;
        hintLine.visible = hintHead.visible = on;
      },
      setGlow(on) {
        if (on && !glowing) glowSince = performance.now();
        glowing = on;
        glowPath.visible = on;
      },
    };

    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const clampZoom = (z: number) => Math.min(2.2, Math.max(0.45, z));
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragging = true;
      last = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      if (pointers.size === 2) pinchFrom = spread();
    };
    const moveP = (e: PointerEvent) => {
      if (!dragging) return;
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        // two fingers: pinch to fly in or out
        const now = spread();
        if (pinchFrom > 0 && now > 0) zoom = clampZoom(zoom * (pinchFrom / now));
        pinchFrom = now;
        return;
      }
      world.rotation.y += (e.clientX - last.x) * 0.008;
      world.rotation.x += (e.clientY - last.y) * 0.008;
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchFrom = 0;
      if (pointers.size === 0) dragging = false;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = clampZoom(zoom * Math.exp(e.deltaY * 0.0012));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", moveP);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    // The angle that shows the hint's arrow best: nearly flat to the screen, a little tilt for depth.
    const BEST = { x: -0.18, y: 0.28 };
    const loop = () => {
      if (hinting && !dragging) {
        const ease = reduced ? 1 : 0.06;
        world.rotation.x += (BEST.x - world.rotation.x) * ease;
        // the shortest way round to the target angle
        const dy = ((((BEST.y - world.rotation.y) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
        world.rotation.y += dy * ease;
      } else if (spinning && !dragging && !reduced) world.rotation.y += 0.0035;
      // zoom: back off or come closer, eased (about 400 ms)
      const ease = reduced ? 1 : 0.12;
      world.updateMatrixWorld();
      const c = aim.clone().applyMatrix4(world.matrixWorld);
      aimNow.lerp(c, ease);
      camera.position.set(aimNow.x, aimNow.y, camera.position.z + (camTarget * zoom + aimNow.z - camera.position.z) * ease);
      if (glowing) {
        // a slow breath, about 1.6 s; held still with reduced motion
        const k = reduced ? 1 : 0.5 + 0.5 * Math.sin(((performance.now() - glowSince) / 1600) * 2 * Math.PI - Math.PI / 2);
        haloMat.opacity = 0.26 + 0.24 * k;
        const grow = 1 + 0.12 * k;
        endHalo.scale.set(grow, grow, grow);
      }
      (scene.fog as THREE.Fog).near = camera.position.z - 8;
      (scene.fog as THREE.Fog).far = camera.position.z + 12;
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", moveP);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      api.current = null;
      // three.js keeps GPU memory until told otherwise (section 13).
      scene.traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        const mat = (o as THREE.Mesh).material;
        g?.dispose();
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      clearPath();
      knot.dispose();
      [...hopMats, ...knotMats].forEach((m) => m.dispose());
      field.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => api.current?.setMove(steps, won), [steps, won]);
  useEffect(() => api.current?.setTurning(turning), [turning]);
  useEffect(() => api.current?.setHint(hint), [hint]);
  useEffect(() => api.current?.setGlow(glow), [glow]);

  return (
    <div
      ref={host}
      className="s4__three"
      aria-label={`The grid in three dimensions. Drag to turn it; scroll or pinch to fly in.${glow ? " The shortest hop glows." : ""}`}
      role="img"
    />
  );
}
