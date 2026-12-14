import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createStage, stageStats, WebGLUnavailable, type RendererLike } from "./stage";
import { features, pixelRatio, Quality } from "./quality";
import { bankModel, beam, collectorFigure, listenerModel, padlock, particleStream, pulseRing, statementSheet } from "./models";

function fakeRenderer() {
  const r = {
    domElement: {},
    disposed: 0,
    renders: 0,
    shadowMap: { enabled: true } as RendererLike["shadowMap"],
    setPixelRatio() {},
    setSize() {},
    render() {
      r.renders++;
    },
    dispose() {
      r.disposed++;
    },
  };
  return r;
}

function buildEverything(stage: ReturnType<typeof createStage>) {
  const k = stage;
  stage.root.add(
    padlock(k, "rust"),
    statementSheet(k),
    bankModel(k),
    listenerModel(k),
    collectorFigure(k),
    beam(k, new THREE.Vector3(), new THREE.Vector3(1, 2, 3), "burgundy"),
    particleStream(k, (u) => new THREE.Vector3(u, 0, 0), { count: 20 }),
    pulseRing(k, "sage"),
  );
  stage.label("55", new THREE.Vector3(0, 1, 0));
  stage.defineShots({ wide: { pos: [0, 4, 12], look: [0, 0, 0] } });
}

describe("V11 stage: create and dispose", () => {
  it("frees every geometry and material across 20 scene changes (no leak)", () => {
    const live0 = stageStats.live, tracked0 = stageStats.tracked;
    let created = 0, freed = 0;
    const seen = new Set<object>();
    for (let i = 0; i < 20; i++) {
      const r = fakeRenderer();
      const stage = createStage({ makeRenderer: () => r, loop: false });
      buildEverything(stage);
      stage.renderOnce();
      stage.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        for (const thing of [m.geometry, ...(Array.isArray(m.material) ? m.material : m.material ? [m.material] : [])]) {
          if (!thing || seen.has(thing)) continue;
          seen.add(thing);
          created++;
          (thing as THREE.EventDispatcher<{ dispose: object }>).addEventListener("dispose", () => freed++);
        }
      });
      expect(stageStats.live).toBe(live0 + 1);
      stage.dispose();
      stage.dispose(); // twice is harmless
      expect(r.disposed).toBe(1);
      expect(stage.disposed).toBe(true);
      expect(stage.scene.children.length).toBe(0);
    }
    expect(created).toBeGreaterThan(20 * 10);
    expect(freed).toBeGreaterThanOrEqual(created);
    expect(stageStats.live).toBe(live0);
    expect(stageStats.tracked).toBe(tracked0);
  });

  it("camera shots cut at once when instant or reduced motion", async () => {
    const stage = createStage({ makeRenderer: fakeRenderer, loop: false, reduced: true });
    stage.defineShots({ top: { pos: [0, 20, 0.1], look: [0, 0, 0], fov: 50 } });
    await stage.shot("top");
    expect(stage.camera.position.y).toBe(20);
    expect(stage.camera.fov).toBe(50);
    expect(stage.currentShot()).toBe("top");
    stage.dispose();
  });
});

describe("V11 stage: WebGL fallback", () => {
  it("throws WebGLUnavailable when the renderer cannot be made, and leaves nothing alive", () => {
    const live0 = stageStats.live;
    expect(() =>
      createStage({
        makeRenderer: () => {
          throw new Error("context lost");
        },
        loop: false,
      }),
    ).toThrow(WebGLUnavailable);
    expect(stageStats.live).toBe(live0);
  });

  it("the default renderer fails cleanly where there is no WebGL (as in Node)", () => {
    expect(() => createStage({ loop: false })).toThrow(WebGLUnavailable);
  });
});

describe("V11 stage: quality steps down", () => {
  it("drops bloom, then shadows, then particles when frames are slow", () => {
    const q = new Quality();
    const seen: number[] = [];
    q.onChange((l) => seen.push(l));
    let now = 0;
    const run = (ms: number, frames: number) => {
      for (let i = 0; i < frames; i++) q.frame(ms, (now += ms));
    };
    run(16.7, 400); // 60 fps: stays High
    expect(q.level).toBe(3);
    run(40, 2000); // 25 fps: steps down, one level per window
    expect(seen).toEqual([2, 1, 0]);
    expect(features(2)).toEqual({ bloom: false, shadows: true, particles: true });
    expect(features(1)).toEqual({ bloom: false, shadows: false, particles: true });
    expect(features(0)).toEqual({ bloom: false, shadows: false, particles: false });
  });

  it("the Q key cycles auto, high, low; fixed modes never step", () => {
    const q = new Quality();
    expect(q.toggle()).toBe("high");
    let now = 0;
    for (let i = 0; i < 1000; i++) q.frame(50, (now += 50));
    expect(q.level).toBe(3);
    expect(q.toggle()).toBe("low");
    expect(q.level).toBe(1);
    expect(q.toggle()).toBe("auto");
    expect(q.level).toBe(3);
  });

  it("caps the pixel ratio at 1.5 and a stage applies quality to shadows and particles", () => {
    expect(pixelRatio(3)).toBe(1.5);
    expect(pixelRatio(1)).toBe(1);
    const q = new Quality();
    const r = fakeRenderer();
    const stage = createStage({ makeRenderer: () => r, loop: false, quality: q });
    const s = particleStream(stage, () => new THREE.Vector3(), { count: 4 });
    stage.root.add(s);
    q.toggle(); // high
    q.toggle(); // low: no bloom, no shadows, particles on
    expect(r.shadowMap.enabled).toBe(false);
    expect(s.visible).toBe(true);
    stage.dispose();
  });
});
