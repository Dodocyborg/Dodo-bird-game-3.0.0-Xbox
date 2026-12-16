import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export class SkyCycle {
  constructor(scene, cfg) {
    this.scene = scene;
    this.dayLength = cfg.dayLengthSeconds;
    this.time = cfg.startTimeOfDay;
    this.sky = new Sky();
    this.sky.scale.setScalar(4000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
    scene.add(this.sky);

    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 300;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x4a3b28, 0.9);
    scene.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0x7f9cff, 0);
    scene.add(this.moon, this.moon.target);

    scene.fog = new THREE.Fog(0xa9cbe8, 60, 220);
    this.fogDay = new THREE.Color(0xa9cbe8);
    this.fogNight = new THREE.Color(0x0a0f22);
    this.tint = new THREE.Color(0xffffff);

    const starGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random());
      pos[i * 3] = Math.sin(ph) * Math.cos(th) * 600;
      pos[i * 3 + 1] = Math.cos(ph) * 600;
      pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 600;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    scene.add(this.stars);
    this.sunDir = new THREE.Vector3();
  }

  setShadowSize(size) { this.sun.shadow.mapSize.set(size, size); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }

  get daylight() { return Math.max(0, Math.sin(this.time * Math.PI * 2)); }
  get isNight() { return this.daylight < 0.12; }
  get label() {
    const t = this.time;
    if (t < 0.05 || t > 0.95) return 'Night';
    if (t < 0.12) return 'Dawn';
    if (t < 0.4) return 'Day';
    if (t < 0.5) return 'Dusk';
    return 'Night';
  }

  update(dt, center, biomeTint) {
    this.time = (this.time + dt / this.dayLength) % 1;
    const ang = this.time * Math.PI * 2;
    this.sunDir.set(Math.cos(ang) * 0.8, Math.sin(ang), 0.45).normalize();
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    this.sky.position.copy(center);
    this.stars.position.copy(center);
    this.stars.rotation.y += dt * 0.004;

    const day = this.daylight;
    const dusk = Math.max(0, 1 - Math.abs(Math.sin(ang)) * 4) * (Math.cos(ang) > -2 ? 1 : 0);
    this.sun.intensity = 2.6 * Math.pow(day, 0.6);
    this.sun.color.setRGB(1, 0.8 + day * 0.2, 0.6 + day * 0.4);
    this.sun.position.copy(center).addScaledVector(this.sunDir, 120);
    this.sun.target.position.copy(center);
    this.moon.intensity = (1 - Math.min(1, day * 5)) * 0.45;
    this.moon.position.copy(center).add(new THREE.Vector3(-40, 90, -30));
    this.moon.target.position.copy(center);
    this.hemi.intensity = 0.25 + day * 0.75;
    this.starMat.opacity = Math.max(0, 1 - day * 6);

    if (biomeTint) this.tint.lerp(new THREE.Color(biomeTint), Math.min(1, dt * 0.8));
    const fog = this.fogNight.clone().lerp(this.fogDay, Math.min(1, day * 2.2)).multiply(this.tint);
    fog.lerp(new THREE.Color(0xff9a5c), dusk * 0.35);
    this.scene.fog.color.copy(fog);
  }
}
