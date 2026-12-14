import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Tried } from "./bricks";

const SECRET = 0x6b0f26; // --secret, burgundy
const GREY = 0x8f8c86;
const U = 0.32; // one small cube

/**
 * Scene 1's prime bricks in 3D (V9 2.5). Two burgundy bricks, p and q cubes
 * long, slide together; one grey block of p × q cubes grows between them and
 * takes them in, with no seam. A tried split either comes apart into two
 * burgundy bricks (it really makes N) or bounces back whole. Lazy-loaded;
 * disposed on leaving; calls onFail if WebGL fails.
 */
export default function Bricks3D({ p, q, tried, onFail }: { p: number; q: number; tried: Tried | null; onFail?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ tryIt(t: Tried | null): void } | null>(null);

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
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a877f, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(-3, 8, 6);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(28, 2, 0.1, 100);
    const trash: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(t: T) => (trash.push(t), t);

    const across = Math.max(p, q), deep = Math.min(p, q);
    const W = across * U, D = deep * U;
    const secret = keep(new THREE.MeshLambertMaterial({ color: SECRET, flatShading: true, transparent: true }));
    const grey = keep(new THREE.MeshLambertMaterial({ color: GREY, flatShading: true, transparent: true }));

    // the block: one box, so there is no seam between the cubes
    const block = new THREE.Mesh(keep(new THREE.BoxGeometry(W, U, D)), grey);
    scene.add(block);
    // the two prime bricks: one along the front edge, one along the left edge
    const brickA = new THREE.Mesh(keep(new THREE.BoxGeometry(W, U, U)), keep(secret.clone()));
    const brickB = new THREE.Mesh(keep(new THREE.BoxGeometry(U, U, D)), keep(secret.clone()));
    scene.add(brickA, brickB);
    // a tried split: two burgundy bricks of the tried lengths
    let partA: THREE.Mesh | null = null, partB: THREE.Mesh | null = null;

    const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
    type Anim = (t: number) => boolean; // returns false when done
    let anim: Anim | null = null;
    let t0 = performance.now();
    const play = (a: Anim) => {
      anim = a;
      t0 = performance.now();
    };

    // 1. fuse: bricks slide in, the block grows from their corner, the bricks fade into it
    const fuse: Anim = (ms) => {
      const k = Math.min(1, ms / 1800);
      const slide = ease(Math.min(1, k / 0.35));
      brickA.position.set(0, 0, D / 2 + U / 2 + (1 - slide) * 1.2);
      brickB.position.set(-W / 2 - U / 2 - (1 - slide) * 1.2, 0, 0);
      const grow = ease(Math.max(0, Math.min(1, (k - 0.35) / 0.4)));
      block.visible = grow > 0;
      block.scale.set(Math.max(grow, 0.001), 1, Math.max(grow, 0.001));
      block.position.set(-W / 2 + (W * grow) / 2, 0, D / 2 - (D * grow) / 2);
      const fade = Math.max(0, Math.min(1, (k - 0.7) / 0.3));
      // the bricks move into the block's edge and go grey, then vanish: one block, no seam
      brickA.position.z = D / 2 + U / 2 - fade * U;
      brickB.position.x = -W / 2 - U / 2 + fade * U;
      (brickA.material as THREE.MeshLambertMaterial).color.setHex(SECRET).lerp(new THREE.Color(GREY), fade);
      (brickB.material as THREE.MeshLambertMaterial).color.setHex(SECRET).lerp(new THREE.Color(GREY), fade);
      if (k >= 1) brickA.visible = brickB.visible = false;
      return k < 1;
    };

    const clearParts = () => {
      for (const m of [partA, partB]) if (m) {
        scene.remove(m);
        m.geometry.dispose();
      }
      partA = partB = null;
    };

    // 2a. a right split: the block opens into two burgundy bricks that move apart
    const apart = (a: number, b: number): Anim => {
      clearParts();
      const la = Math.max(a, b) * U, lb = Math.min(a, b) * U;
      partA = new THREE.Mesh(new THREE.BoxGeometry(la, U, U), secret);
      partB = new THREE.Mesh(new THREE.BoxGeometry(U, U, lb), secret);
      scene.add(partA, partB);
      return (ms) => {
        const k = Math.min(1, ms / 900);
        const e = ease(k);
        block.visible = true;
        grey.opacity = 1 - e;
        block.scale.set(1, 1, 1);
        block.position.set(0, 0, 0);
        partA!.position.set(0, 0, D / 2 + U / 2 + e * 0.3);
        partB!.position.set(-W / 2 - U / 2 - e * 0.3, 0, 0);
        if (k >= 1) block.visible = false;
        return k < 1;
      };
    };

    // 2b. a wrong split: the block jumps, squashes and settles, still whole
    const bounce: Anim = (ms) => {
      clearParts();
      block.visible = true;
      grey.opacity = 1;
      const k = Math.min(1, ms / 650);
      const hop = Math.sin(k * Math.PI) * 0.35 * (1 - k);
      block.position.set(Math.sin(k * Math.PI * 6) * 0.06 * (1 - k), hop, 0);
      const squash = 1 - Math.sin(k * Math.PI * 2) * 0.12 * (1 - k);
      block.scale.set(1, squash, 1);
      return k < 1;
    };

    api.current = {
      tryIt(t) {
        if (!t) return;
        play(t.result === "apart" ? apart(t.a, t.b) : bounce);
      },
    };
    play(fuse);

    let raf = 0;
    const render = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // room for the bricks around the block, and for a split moving them apart
      const size = Math.max(W + 2 * U + 0.9, (D + 2 * U + 0.9) * camera.aspect * 0.9);
      const d = (size / 2 / Math.tan((camera.fov * Math.PI) / 360)) / camera.aspect + 1.5;
      camera.position.set(-d * 0.35, d * 0.75, d * 0.65);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      if (anim && !anim(performance.now() - t0)) anim = null;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      clearParts();
      api.current = null;
      trash.forEach((t) => t.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, q]);

  useEffect(() => {
    api.current?.tryIt(tried);
  }, [tried]);

  return <div ref={host} className="s1bricks__canvas" aria-hidden="true" />;
}
