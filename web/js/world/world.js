import * as THREE from 'three';
import { SimplexNoise, mulberry32, hashSeed, pick } from '../core/util.js';
import { createFloraKinds, FLORA_BY_BIOME } from './flora.js';

const RES = 24;

export class World {
  constructor(scene, biomes, cfg) {
    this.scene = scene;
    this.biomes = biomes;
    this.size = cfg.chunkSize;
    this.waterLevel = cfg.waterLevel;
    this.viewRadius = 4;
    this.chunks = new Map();
    this.override = null;
    this.kinds = createFloraKinds();
    this.terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    const water = new THREE.PlaneGeometry(1, 1);
    water.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(water, new THREE.MeshStandardMaterial({ color: 0x2a7fc9, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.1 }));
    this.water.scale.set(2000, 1, 2000);
    this.water.position.y = this.waterLevel;
    this.water.receiveShadow = true;
    scene.add(this.water);
    this.setSeed(Math.floor(Math.random() * 1e9));
  }

  setSeed(seed) {
    this.seed = seed;
    this.terrain = new SimplexNoise(seed);
    this.climate = new SimplexNoise(seed ^ 0x5bd1e995);
    this.detail = new SimplexNoise(seed ^ 0x1b873593);
  }

  biomeWeights(x, z) {
    if (this.override) return this.biomes.map((b) => (b.id === this.override ? 1 : 0));
    const temp = this.climate.fbm(x * 0.0022, z * 0.0022, 3) * 0.75 + 0.6;
    const hum = this.climate.fbm(x * 0.0022 + 400, z * 0.0022 - 300, 3) * 0.75 + 0.5;
    const w = this.biomes.map((b) => {
      const d = (temp - b.temperature) ** 2 + (hum - b.humidity) ** 2;
      return Math.exp(-d * 22);
    });
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    return w.map((v) => v / sum);
  }

  dominantBiome(x, z) {
    const w = this.biomeWeights(x, z);
    let best = 0;
    for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
    return this.biomes[best];
  }

  heightAt(x, z, w) {
    const n = this.terrain.fbm(x * 0.011, z * 0.011, 5);
    const ridge = 1 - Math.abs(this.detail.noise2D(x * 0.018, z * 0.018));
    const fine = this.detail.noise2D(x * 0.08, z * 0.08) * 0.3;
    let h = 0;
    for (let i = 0; i < this.biomes.length; i++) {
      if (w[i] < 0.001) continue;
      const b = this.biomes[i];
      let hb = b.baseHeight * 3 + n * b.roughness * 8 + fine;
      if (b.id === 'cathedral') hb += Math.pow(ridge, 4) * 34;
      if (b.id === 'alien') hb += Math.pow(ridge, 2.5) * 12 + Math.max(0, this.detail.noise2D(x * 0.05, z * 0.05)) * 5;
      if (b.id === 'desert') hb += Math.abs(this.detail.noise2D(x * 0.03, z * 0.012)) * 3;
      h += hb * w[i];
    }
    return h + 2;
  }

  groundHeight(x, z) {
    return this.heightAt(x, z, this.biomeWeights(x, z));
  }

  buildChunk(cx, cz) {
    const S = this.size;
    const geo = new THREE.PlaneGeometry(S, S, RES, RES);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();
    const ox = cx * S + S / 2, oz = cz * S + S / 2;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + ox, z = pos.getZ(i) + oz;
      const w = this.biomeWeights(x, z);
      const h = this.heightAt(x, z, w);
      pos.setY(i, h);
      let r = 0, gg = 0, b = 0;
      for (let k = 0; k < this.biomes.length; k++) { const c = this.biomes[k].color; r += c[0] * w[k]; gg += c[1] * w[k]; b += c[2] * w[k]; }
      col.setRGB(r, gg, b);
      if (h < this.waterLevel + 0.8) col.lerp(new THREE.Color(0.86, 0.8, 0.58), 0.7);
      if (h > 22) col.lerp(new THREE.Color(0.97, 0.98, 1), Math.min(1, (h - 22) / 8));
      const v = 0.9 + this.detail.noise2D(x * 0.3, z * 0.3) * 0.1;
      colors[i * 3] = col.r * v; colors[i * 3 + 1] = col.g * v; colors[i * 3 + 2] = col.b * v;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.position.set(ox, 0, oz);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    const group = new THREE.Group();
    group.add(mesh);
    this.addFlora(group, cx, cz);
    this.scene.add(group);
    return { group, cx, cz };
  }

  addFlora(group, cx, cz) {
    const S = this.size;
    const rng = mulberry32(hashSeed(this.seed, cx, cz));
    const center = this.dominantBiome(cx * S + S / 2, cz * S + S / 2);
    const count = Math.floor(28 * center.floraDensity + rng() * 4);
    const buckets = {};
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const x = cx * S + rng() * S, z = cz * S + rng() * S;
      const biome = this.dominantBiome(x, z);
      const h = this.groundHeight(x, z);
      if (h < this.waterLevel + 0.5) continue;
      const kind = pick(FLORA_BY_BIOME[biome.flora] || FLORA_BY_BIOME.tree, rng);
      const sc = 0.7 + rng() * 0.8;
      q.setFromEuler(new THREE.Euler(0, rng() * Math.PI * 2, 0));
      m.compose(p.set(x, h - 0.2, z), q, s.set(sc, sc, sc));
      (buckets[kind] ||= []).push(m.clone());
    }
    for (const [kind, mats] of Object.entries(buckets)) {
      for (const part of this.kinds[kind]) {
        const inst = new THREE.InstancedMesh(part.geo, part.mat, mats.length);
        mats.forEach((mm, i) => inst.setMatrixAt(i, mm));
        inst.castShadow = kind !== 'fern';
        inst.receiveShadow = true;
        group.add(inst);
      }
    }
  }

  disposeChunk(chunk) {
    this.scene.remove(chunk.group);
    chunk.group.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  }

  occluders(x, z) {
    const S = this.size, cx = Math.floor(x / S), cz = Math.floor(z / S), out = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = this.chunks.get((cx + dx) + "," + (cz + dz));
      if (c) for (const o of c.group.children) if (o.isInstancedMesh) out.push(o);
    }
    return out;
  }

  update(px, pz, budget = 2) {
    const S = this.size, R = this.viewRadius;
    const pcx = Math.floor(px / S), pcz = Math.floor(pz / S);
    this.water.position.x = px; this.water.position.z = pz;
    const needed = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dz * dz > R * R + 1) continue;
      const key = `${pcx + dx},${pcz + dz}`;
      if (!this.chunks.has(key)) needed.push({ key, cx: pcx + dx, cz: pcz + dz, d: dx * dx + dz * dz });
    }
    needed.sort((a, b) => a.d - b.d);
    for (let i = 0; i < Math.min(budget, needed.length); i++) {
      const n = needed[i];
      this.chunks.set(n.key, this.buildChunk(n.cx, n.cz));
    }
    for (const [key, c] of this.chunks) {
      const dx = c.cx - pcx, dz = c.cz - pcz;
      if (dx * dx + dz * dz > (R + 2) * (R + 2)) { this.disposeChunk(c); this.chunks.delete(key); }
    }
    return needed.length;
  }

  regenerate(newSeed = true) {
    for (const c of this.chunks.values()) this.disposeChunk(c);
    this.chunks.clear();
    if (newSeed) this.setSeed(Math.floor(Math.random() * 1e9));
  }

  setOverride(id) {
    this.override = id;
    this.regenerate(false);
  }
}
