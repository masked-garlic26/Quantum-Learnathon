import * as THREE from "three";
import { gsap } from "gsap";
import { COLOR, makeMaterials, type MaterialName } from "./palette";
import { features, pixelRatio, sharedQuality, type Quality, type QualityFeatures } from "./quality";

/**
 * V11 1.2: the shared stage every scene builds on.
 *
 * One Three.js renderer with fog, a warm key light, a cool rim light and one
 * shadow light; bloom (UnrealBloomPass, half resolution) for the things that
 * glow; camera shots driven by GSAP (stage.shot(name)) for Film and Drive;
 * the six shared materials; crisp HTML labels pinned to 3D points; automatic
 * quality; and a dispose that frees everything it made.
 *
 * createStage throws WebGLUnavailable when no WebGL context can be made: the
 * caller (Stage3D) then shows the scene's 2D view.
 */

export class WebGLUnavailable extends Error {
  constructor(cause?: unknown) {
    super("WebGL is not available");
    this.name = "WebGLUnavailable";
    (this as { cause?: unknown }).cause = cause;
  }
}

/** The renderer surface the stage needs. THREE.WebGLRenderer fits it; tests pass a fake. */
export type RendererLike = {
  domElement: HTMLElement | { style?: unknown };
  setPixelRatio(r: number): void;
  setSize(w: number, h: number, updateStyle?: boolean): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
  shadowMap: { enabled: boolean; type?: THREE.ShadowMapType };
  toneMapping?: THREE.ToneMapping;
  toneMappingExposure?: number;
  outputColorSpace?: string;
  forceContextLoss?(): void;
  setClearColor?(c: number, a?: number): void;
};

export type ComposerLike = {
  render(dt?: number): void;
  setSize(w: number, h: number): void;
  setBloom(on: boolean): void;
  dispose(): void;
};

/** A camera shot: where the camera stands, what it looks at. */
export type Shot = {
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
  /** Move length in seconds (default 1.6). Reduced motion makes every move a cut. */
  seconds?: number;
};

export type LabelTone = "plain" | "rust" | "sage" | "burgundy" | "gold";
export type LabelOptions = { tone?: LabelTone; size?: number; mono?: boolean; offset?: [number, number, number]; className?: string };
export type Label = {
  el: HTMLElement | null;
  text: string;
  set(text: string): void;
  show(on: boolean): void;
  remove(): void;
};

/** What model builders need: the shared materials and a way to hand over things to dispose. */
export type Kit = {
  materials: Record<MaterialName, THREE.MeshStandardMaterial>;
  track<T extends { dispose(): void }>(t: T): T;
};

export type FrameFn = (dt: number, t: number) => void;

export type Stage = Kit & {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Put the scene's things under this group. */
  root: THREE.Group;
  renderer: RendererLike;
  quality: Quality;
  features(): QualityFeatures;
  /** The shadow-casting light: models that should cast shadows set castShadow themselves. */
  shadowLight: THREE.DirectionalLight;
  defineShots(shots: Record<string, Shot>): void;
  /** Move the camera to a named shot. Returns a promise that settles when the move ends. */
  shot(name: string, instant?: boolean): Promise<void>;
  currentShot(): string | null;
  onFrame(fn: FrameFn): () => void;
  label(text: string, at: THREE.Object3D | THREE.Vector3, opts?: LabelOptions): Label;
  /** Average frames per second over the last 2 seconds (for the progress record). */
  fps(): number;
  renderOnce(): void;
  resize(): void;
  readonly reduced: boolean;
  readonly disposed: boolean;
  dispose(): void;
};

export type StageOptions = {
  host?: HTMLElement | null;
  /** Make the renderer. Default: a real WebGLRenderer. Throw to signal no WebGL. */
  makeRenderer?: () => RendererLike;
  /** Make the bloom composer; null for none. Default: EffectComposer + UnrealBloomPass at half resolution. */
  makeComposer?: (r: RendererLike, scene: THREE.Scene, cam: THREE.PerspectiveCamera, w: number, h: number) => ComposerLike | null;
  quality?: Quality;
  /** Reduced motion: camera moves become cuts and particles stop. */
  reduced?: boolean;
  /** Start the animation loop (default true when a window exists). */
  loop?: boolean;
  fog?: number;
};

/** For the leak test: how many stages are alive, and how many tracked things are not yet freed. */
export const stageStats = { live: 0, created: 0, tracked: 0 };

function defaultRenderer(): RendererLike {
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    if (!r.getContext()) throw new Error("no context");
    return r as unknown as RendererLike;
  } catch (e) {
    throw new WebGLUnavailable(e);
  }
}

/** Composer built on demand so tests (no WebGL) never load the passes. */
let composerFactory: StageOptions["makeComposer"] | null = null;
/** Called once by the app (stage3d/core/bloom.ts) to plug in bloom. */
export function setComposerFactory(f: NonNullable<StageOptions["makeComposer"]>) {
  composerFactory = f;
}

const TONE_CSS: Record<LabelTone, string> = { plain: "", rust: "rust", sage: "sage", burgundy: "burgundy", gold: "gold" };

export function createStage(opts: StageOptions = {}): Stage {
  const host = opts.host ?? null;
  const reduced = !!opts.reduced;
  const quality = opts.quality ?? sharedQuality;
  let renderer: RendererLike;
  try {
    renderer = (opts.makeRenderer ?? defaultRenderer)();
  } catch (e) {
    throw e instanceof WebGLUnavailable ? e : new WebGLUnavailable(e);
  }

  stageStats.live++;
  stageStats.created++;
  const owned = new Set<{ dispose(): void }>();
  const track = <T extends { dispose(): void }>(t: T): T => {
    if (!owned.has(t)) {
      owned.add(t);
      stageStats.tracked++;
    }
    return t;
  };

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(COLOR.stageDeep, opts.fog ?? 0.028);
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 400);
  camera.position.set(0, 3, 12);
  const look = new THREE.Vector3(0, 0, 0);
  camera.lookAt(look);
  const root = new THREE.Group();
  scene.add(root);

  // Lights: warm key, cool rim, one soft shadow light, a dim fill so nothing goes black.
  const key = new THREE.DirectionalLight(0xffe2c4, 1.6);
  key.position.set(-5, 8, 6);
  const rim = new THREE.DirectionalLight(0x9fb8d8, 1.1);
  rim.position.set(6, 4, -8);
  const shadowLight = new THREE.DirectionalLight(0xffffff, 0.6);
  shadowLight.position.set(2, 12, 4);
  shadowLight.castShadow = true;
  shadowLight.shadow.mapSize.set(1024, 1024);
  shadowLight.shadow.radius = 4;
  const cam = shadowLight.shadow.camera;
  cam.left = cam.bottom = -12;
  cam.right = cam.top = 12;
  cam.near = 0.5;
  cam.far = 40;
  const fill = new THREE.HemisphereLight(0x3a3936, 0x121211, 0.9);
  scene.add(key, rim, shadowLight, fill);

  const materials = makeMaterials();
  for (const m of Object.values(materials)) track(m);

  renderer.setPixelRatio(pixelRatio(typeof window !== "undefined" ? window.devicePixelRatio : 1));
  renderer.shadowMap.enabled = quality.features.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ("toneMapping" in renderer) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
  }
  renderer.setClearColor?.(0x000000, 0);

  // Label layer: HTML over the canvas, so text stays crisp at any quality.
  let labelLayer: HTMLDivElement | null = null;
  const canvas = renderer.domElement as HTMLElement;
  const isEl = (x: unknown): x is HTMLElement => typeof HTMLElement !== "undefined" && x instanceof HTMLElement;
  if (host && typeof document !== "undefined") {
    host.classList.add("stage3d");
    if (isEl(canvas)) {
      canvas.classList.add("stage3d-canvas");
      host.appendChild(canvas);
    }
    labelLayer = document.createElement("div");
    labelLayer.className = "stage3d-labels";
    labelLayer.setAttribute("aria-hidden", "false");
    host.appendChild(labelLayer);
  }

  let w = 1366, h = 768;
  let composer: ComposerLike | null = null;
  const makeComposer = opts.makeComposer ?? composerFactory;

  const resize = () => {
    if (host) {
      w = Math.max(1, host.clientWidth || w);
      h = Math.max(1, host.clientHeight || h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, true);
    composer?.setSize(w, h);
  };
  resize();
  if (makeComposer) {
    try {
      composer = makeComposer(renderer, scene, camera, w, h);
    } catch {
      composer = null;
    }
  }

  const applyQuality = () => {
    const f = quality.features;
    renderer.shadowMap.enabled = f.shadows;
    shadowLight.castShadow = f.shadows;
    composer?.setBloom(f.bloom);
    scene.traverse((o) => {
      if ((o as { userData: { particles?: boolean } }).userData.particles) o.visible = f.particles && !reduced;
    });
  };
  const offQuality = quality.onChange(applyQuality);
  applyQuality();

  // Shots
  const shots = new Map<string, Shot>();
  let current: string | null = null;
  let tween: gsap.core.Timeline | null = null;
  const shot = (name: string, instant = false): Promise<void> => {
    const s = shots.get(name);
    if (!s) return Promise.resolve();
    current = name;
    tween?.kill();
    tween = null;
    const cut = instant || reduced || !(s.seconds ?? 1.6);
    if (cut) {
      camera.position.set(...s.pos);
      look.set(...s.look);
      if (s.fov) camera.fov = s.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(look);
      return Promise.resolve();
    }
    return new Promise((done) => {
      const secs = s.seconds ?? 1.6;
      const tl = gsap.timeline({ onComplete: () => done(), onInterrupt: () => done() });
      const update = () => {
        camera.updateProjectionMatrix();
        camera.lookAt(look);
      };
      tl.to(camera.position, { x: s.pos[0], y: s.pos[1], z: s.pos[2], duration: secs, ease: "power2.inOut", onUpdate: update }, 0);
      tl.to(look, { x: s.look[0], y: s.look[1], z: s.look[2], duration: secs, ease: "power2.inOut" }, 0);
      if (s.fov) tl.to(camera, { fov: s.fov, duration: secs, ease: "power2.inOut" }, 0);
      tween = tl;
    });
  };

  // Labels
  const labels = new Set<{ label: Label; at: THREE.Object3D | THREE.Vector3; offset: THREE.Vector3; el: HTMLElement | null; on: boolean }>();
  const label = (text: string, at: THREE.Object3D | THREE.Vector3, o: LabelOptions = {}): Label => {
    let el: HTMLElement | null = null;
    if (labelLayer) {
      el = document.createElement("div");
      el.className = ["stage3d-label", TONE_CSS[o.tone ?? "plain"], o.mono ? "mono" : "", o.className ?? ""].filter(Boolean).join(" ");
      el.style.fontSize = `${Math.max(18, o.size ?? 20)}px`;
      el.textContent = text;
      labelLayer.appendChild(el);
    }
    const rec = { label: null as unknown as Label, at, offset: new THREE.Vector3(...(o.offset ?? [0, 0, 0])), el, on: true };
    rec.label = {
      el,
      text,
      set(t) {
        rec.label.text = t;
        if (el) el.textContent = t;
      },
      show(on) {
        rec.on = on;
        if (el) el.style.opacity = on ? "1" : "0";
      },
      remove() {
        el?.remove();
        labels.delete(rec);
      },
    };
    labels.add(rec);
    return rec.label;
  };
  const tmp = new THREE.Vector3();
  const placeLabels = () => {
    if (!labelLayer) return;
    for (const r of labels) {
      if (!r.el) continue;
      if (r.at instanceof THREE.Vector3) tmp.copy(r.at);
      else r.at.getWorldPosition(tmp);
      tmp.add(r.offset).project(camera);
      const behind = tmp.z > 1;
      const x = (tmp.x * 0.5 + 0.5) * w;
      const y = (-tmp.y * 0.5 + 0.5) * h;
      r.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      r.el.style.visibility = behind || !r.on ? "hidden" : "visible";
    }
  };

  // Loop
  const frameFns = new Set<FrameFn>();
  const onFrame = (fn: FrameFn) => {
    frameFns.add(fn);
    return () => frameFns.delete(fn);
  };
  const samples: number[] = [];
  let last = 0;
  let raf = 0;
  let disposed = false;
  const renderOnce = () => {
    if (disposed) return;
    if (composer && quality.features.bloom) composer.render();
    else renderer.render(scene, camera);
    placeLabels();
  };
  const tick = (now: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = last ? now - last : 16.7;
    last = now;
    samples.push(dt);
    if (samples.length > 120) samples.shift();
    quality.frame(dt, now);
    const sec = Math.min(dt, 100) / 1000;
    for (const fn of frameFns) fn(reduced ? 0 : sec, now / 1000);
    renderOnce();
  };
  const loop = opts.loop ?? typeof window !== "undefined";
  if (loop && typeof requestAnimationFrame !== "undefined") raf = requestAnimationFrame(tick);

  const ro = host && typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
  if (ro && host) ro.observe(host);

  const freeMaterial = (m: THREE.Material) => {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
    m.dispose();
  };

  const stage: Stage = {
    scene,
    camera,
    root,
    renderer,
    quality,
    materials,
    track,
    shadowLight,
    features: () => features(quality.level),
    defineShots(s) {
      for (const [k, v] of Object.entries(s)) shots.set(k, v);
    },
    shot,
    currentShot: () => current,
    onFrame,
    label,
    fps() {
      if (!samples.length) return 0;
      return 1000 / (samples.reduce((a, b) => a + b, 0) / samples.length);
    },
    renderOnce,
    resize,
    reduced,
    get disposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (raf && typeof cancelAnimationFrame !== "undefined") cancelAnimationFrame(raf);
      tween?.kill();
      offQuality();
      ro?.disconnect();
      frameFns.clear();
      for (const r of [...labels]) r.label.remove();
      labelLayer?.remove();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach(freeMaterial);
        else if (mat) freeMaterial(mat);
        const sh = (o as THREE.DirectionalLight).shadow as THREE.LightShadow | undefined;
        sh?.map?.dispose();
      });
      for (const t of owned) t.dispose();
      stageStats.tracked -= owned.size;
      owned.clear();
      scene.clear();
      composer?.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (isEl(canvas)) canvas.remove();
      host?.classList.remove("stage3d");
      stageStats.live--;
    },
  };
  return stage;
}

/** The pinned-label and stage CSS class names, for scene stylesheets. */
export const STAGE_CLASSES = { host: "stage3d", canvas: "stage3d-canvas", labels: "stage3d-labels", label: "stage3d-label" } as const;
