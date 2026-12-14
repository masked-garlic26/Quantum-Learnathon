import { useEffect, useRef } from "react";
import * as THREE from "three";
import { POINTS, jitterOf, missOf, snappedOf, type NoiseView } from "./Noise2D";

const INK = 0x2b2b2a;
const RISK = 0x863822; // --risk, rust
const SAFE = 0x3f5239; // --safe, sage
const BG = 0xd9d8d4; // --bg: the fog's colour
const STEEL = 0x8f8c86;

/**
 * Scene 5 in 3D (V9 3.6), driven only by the scene's own numbers:
 * - Left: eight points jitter in fog. The jitter and the fog follow the noise
 *   spread from the slider (on the slider's log scale). The equation solver's
 *   ruler tries to lie through their true places; it misses by an amount set
 *   by its measured success rate (none at 100%), rust when it misses.
 * - Right: the same jittering points under the Keeper's magnet. It snaps back
 *   as many of the eight as its measured success rate says (all at 100%,
 *   about half when it is only guessing); its true places are sage rings.
 * A picture of the meters, not a separate experiment: the numbers stay under
 * the meters. Lazy-loaded; disposed on leaving; calls onFail if WebGL fails.
 */
export default function Noise3D(props: NoiseView & { onFail?: () => void }) {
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
    const fog = new THREE.FogExp2(BG, 0);
    scene.fog = fog;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a877f, 2.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(-2, 6, 5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(30, 4, 0.1, 100);
    const trash: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(t: T) => (trash.push(t), t);
    const lambert = (c: number, extra: THREE.MeshLambertMaterialParameters = {}) => keep(new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra }));

    const GAP = 0.42; // between points
    const SIDE = (POINTS - 1) * GAP; // one row's length
    const LEFT_X = -SIDE - 0.5; // left row starts here
    const RIGHT_X = 0.5; // right row starts here
    const dotGeom = keep(new THREE.SphereGeometry(0.075, 14, 10));
    const dotMat = lambert(INK);
    const ringGeom = keep(new THREE.TorusGeometry(0.11, 0.012, 6, 24));
    const ringMat = lambert(SAFE);

    type Dot = { m: THREE.Mesh; home: THREE.Vector3; target: THREE.Vector3; at: THREE.Vector3; pull: number };
    const row = (x0: number, rings: boolean): Dot[] =>
      Array.from({ length: POINTS }, (_, i) => {
        const home = new THREE.Vector3(x0 + i * GAP, 0, 0);
        const m = new THREE.Mesh(dotGeom, dotMat);
        m.position.copy(home);
        scene.add(m);
        if (rings) {
          const r = new THREE.Mesh(ringGeom, ringMat);
          r.position.copy(home);
          scene.add(r);
        }
        return { m, home, target: home.clone(), at: home.clone(), pull: 0 };
      });
    const solverDots = row(LEFT_X, false);
    const keeperDots = row(RIGHT_X, true);

    // the solver's ruler: a long flat bar through where the points ought to be
    const rulerMat = lambert(SAFE);
    const ruler = new THREE.Mesh(keep(new THREE.BoxGeometry(SIDE + 0.5, 0.035, 0.12)), rulerMat);
    const ticks = new THREE.Group();
    for (let i = 0; i < POINTS; i++) {
      const t = new THREE.Mesh(keep(new THREE.BoxGeometry(0.015, 0.04, 0.06)), lambert(INK));
      t.position.set(-SIDE / 2 + i * GAP, 0.03, -0.03);
      ticks.add(t);
    }
    const rulerGroup = new THREE.Group();
    rulerGroup.add(ruler, ticks);
    rulerGroup.position.set(LEFT_X + SIDE / 2, -0.16, 0);
    scene.add(rulerGroup);

    // the Keeper's magnet: a U above the right row, its tips over the middle points
    const magnet = new THREE.Group();
    const magMat = lambert(STEEL);
    const arc = new THREE.Mesh(keep(new THREE.TorusGeometry(0.22, 0.07, 10, 24, Math.PI)), magMat);
    arc.rotation.z = Math.PI;
    arc.position.y = 0.0;
    const legGeom = keep(new THREE.BoxGeometry(0.14, 0.22, 0.14));
    const tipMats = [lambert(RISK), lambert(STEEL)];
    const legs = [-0.22, 0.22].map((x, i) => {
      const leg = new THREE.Mesh(legGeom, magMat);
      leg.position.set(x, 0.11, 0);
      const tip = new THREE.Mesh(keep(new THREE.BoxGeometry(0.15, 0.06, 0.15)), tipMats[i]);
      tip.position.set(x, -0.0, 0);
      magnet.add(leg, tip);
      return leg;
    });
    void legs;
    magnet.add(arc);
    magnet.rotation.z = Math.PI; // U opening downwards, towards the points
    magnet.position.set(RIGHT_X + SIDE / 2, 0.62, 0);
    scene.add(magnet);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // a seeded random walk for the jitter, so every run looks the same
    let seed = 0x9e3779b9;
    const rand = () => {
      seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
      return seed / 4294967296;
    };
    const gauss = () => {
      const u = Math.max(1e-9, rand()), v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    let lastHop = 0;
    let miss = missOf(want.current.hacker);
    const sage = new THREE.Color(SAFE), rust = new THREE.Color(RISK), steel = new THREE.Color(STEEL);

    let raf = 0;
    const render = () => {
      const now = performance.now();
      const s = want.current;
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const halfW = SIDE + 0.9, halfH = 0.75;
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const d = Math.max(halfW / (tan * camera.aspect), halfH / tan);
      camera.position.set(0, d * 0.35, d);
      camera.lookAt(0, 0.12, 0);
      camera.updateProjectionMatrix();

      const j = jitterOf(s.sigma);
      fog.density = 0.012 * j * (12 / Math.max(4, d)); // thicker as the noise rises
      // new jitter targets every 260 ms (only once with reduced motion)
      const hop = reduced ? lastHop === 0 : now - lastHop > 260;
      if (hop) lastHop = now || 1;
      const snapped = snappedOf(s.keeper);
      const amp = 0.22 * j;
      const all = [...solverDots, ...keeperDots];
      all.forEach((dot, idx) => {
        if (hop) dot.target.set(dot.home.x + gauss() * amp * 0.6, dot.home.y + gauss() * amp, dot.home.z + gauss() * amp * 0.8);
        const keeperIdx = idx - POINTS;
        const pulled = keeperIdx >= 0 && keeperIdx < snapped;
        dot.pull += ((pulled ? 1 : 0) - dot.pull) * (reduced ? 1 : 0.12);
        const ease = reduced ? 1 : 0.12;
        dot.at.lerp(dot.target, ease);
        dot.m.position.copy(dot.at).lerp(dot.home, dot.pull);
      });

      // the ruler misses by its measured failure rate
      miss += (missOf(s.hacker) - miss) * (reduced ? 1 : 0.08);
      const wobble = reduced ? 1 : 1 + 0.15 * Math.sin(now / 420);
      rulerGroup.rotation.z = 0.32 * miss * wobble;
      rulerGroup.position.y = -0.16 + 0.32 * miss;
      rulerMat.color.lerp(miss < 0.05 ? sage : rust, reduced ? 1 : 0.1);
      // the magnet is sage when it brings every point back
      magMat.color.lerp(snapped === POINTS ? sage : steel, reduced ? 1 : 0.1);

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

  return <div ref={host} className="s5__three-canvas" aria-hidden="true" />;
}
