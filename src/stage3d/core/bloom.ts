import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { setComposerFactory, type ComposerLike } from "./stage";

/**
 * Bloom for the stage: UnrealBloomPass at half resolution, so only the
 * glowing things (data, secrets, the quantum machine, the current answer)
 * bloom and it stays cheap. Imported once by the app; tests never load it.
 */
setComposerFactory((r, scene, cam, w, h): ComposerLike | null => {
  if (!(r instanceof THREE.WebGLRenderer)) return null;
  const composer = new EffectComposer(r);
  composer.addPass(new RenderPass(scene, cam));
  // strength, radius, threshold: a high threshold keeps matte greys from blooming
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.85, 0.55, 0.62);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return {
    render: () => composer.render(),
    setSize(nw, nh) {
      composer.setSize(nw, nh);
      bloom.setSize(Math.ceil(nw / 2), Math.ceil(nh / 2));
    },
    setBloom(on) {
      bloom.enabled = on;
    },
    dispose() {
      bloom.dispose();
      composer.dispose();
    },
  };
});

export {};
