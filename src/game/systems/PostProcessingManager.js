import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { GAME_CONFIG } from "../config";

/**
 * Scalable EffectComposer Pipeline:
 * - RenderPass
 * - GTAOPass (soft ambient occlusion for buildings, trees, rocks & ground contact)
 * - UnrealBloomPass (subtle highlight glow on fireflies, crystals, windows & campfires)
 * - SMAAPass (edge anti-aliasing on High)
 * - OutputPass (ACESFilmicToneMapping + sRGB output conversion)
 */
export class PostProcessingManager {
  constructor({ renderer, scene, camera, width, height, quality = "medium" }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = GAME_CONFIG.graphicsPresets[quality] ? quality : "medium";

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.gtaoPass = new GTAOPass(scene, camera, width, height);
    this.gtaoPass.output = GTAOPass.OUTPUT.Default;
    this.gtaoPass.blendIntensity = 0.38;
    this.gtaoPass.updateGtaoMaterial({
      radius: 0.55,
      distanceExponent: 1.5,
      thickness: 1.15,
      scale: 1.0,
      samples: 10,
    });
    this.composer.addPass(this.gtaoPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.35, 0.88);
    this.composer.addPass(this.bloomPass);

    this.smaaPass = new SMAAPass();
    this.composer.addPass(this.smaaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.setQuality(this.quality);
  }

  setQuality(quality) {
    const cfg = GAME_CONFIG.graphicsPresets[quality] || GAME_CONFIG.graphicsPresets.medium;
    this.quality = quality;
    this.composerEnabled = cfg.composerEnabled;
    this.gtaoPass.enabled = cfg.gtaoEnabled;
    this.bloomPass.enabled = cfg.bloomEnabled;
    this.smaaPass.enabled = cfg.smaaEnabled;
  }

  setSize(width, height) {
    this.composer.setSize(width, height);
    this.gtaoPass.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  render() {
    if (!this.composerEnabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  dispose() {
    this.gtaoPass.dispose?.();
    this.bloomPass.dispose?.();
    this.smaaPass.dispose?.();
    this.outputPass.dispose?.();
    this.composer.dispose();
  }
}
