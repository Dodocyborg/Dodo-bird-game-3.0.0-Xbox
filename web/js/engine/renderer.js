import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const QUALITY = {
  low: { pixelRatio: 0.75, shadows: false, shadowSize: 512, viewRadius: 3 },
  medium: { pixelRatio: 1, shadows: true, shadowSize: 1024, viewRadius: 4 },
  high: { pixelRatio: Math.min(devicePixelRatio, 1.5), shadows: true, shadowSize: 2048, viewRadius: 5 },
  ultra: { pixelRatio: Math.min(devicePixelRatio, 2), shadows: true, shadowSize: 4096, viewRadius: 6 },
};

export class GameRenderer {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 900);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.shakeAmt = 0;
    this.shakeEnabled = true;
    this.quality = QUALITY.high;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  apply(settings) {
    this.quality = QUALITY[settings.quality] || QUALITY.high;
    this.renderer.setPixelRatio(this.quality.pixelRatio);
    this.renderer.shadowMap.enabled = this.quality.shadows;
    this.bloom.enabled = settings.bloom;
    this.camera.fov = settings.fov;
    this.shakeEnabled = settings.shake;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
  }

  shake(amount) { if (this.shakeEnabled) this.shakeAmt = Math.min(1.5, this.shakeAmt + amount); }

  render(dt) {
    let ox = 0, oy = 0;
    if (this.shakeAmt > 0.001) {
      ox = (Math.random() - 0.5) * this.shakeAmt * 0.6;
      oy = (Math.random() - 0.5) * this.shakeAmt * 0.6;
      this.camera.position.x += ox; this.camera.position.y += oy;
      this.shakeAmt *= Math.exp(-dt * 9);
    }
    this.composer.render(dt);
    this.camera.position.x -= ox; this.camera.position.y -= oy;
  }
}
