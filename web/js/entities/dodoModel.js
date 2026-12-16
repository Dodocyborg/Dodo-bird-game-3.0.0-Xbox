import * as THREE from 'three';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, flatShading: true, ...extra });

export function createDodoModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mats = { body: std(0x7a8798), belly: std(0xc9d1db), beak: std(0xe8b640), wing: std(0x5d6a7c), leg: std(0xe8a23a), eye: std(0x111111, { roughness: 0.2 }), white: std(0xffffff) };
  const add = (geo, mat, x, y, z, parent = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };

  add(new THREE.SphereGeometry(0.9, 12, 10), mats.body, 0, 1.25, 0).scale.set(1, 0.95, 1.2);
  add(new THREE.SphereGeometry(0.7, 10, 8), mats.belly, 0, 1.05, 0.45).scale.set(0.95, 0.9, 0.7);
  const neck = new THREE.Group(); neck.position.set(0, 1.8, 0.55); body.add(neck);
  add(new THREE.CylinderGeometry(0.28, 0.38, 0.7, 8), mats.body, 0, 0.2, 0, neck).rotation.x = 0.35;
  const head = new THREE.Group(); head.position.set(0, 0.62, 0.15); neck.add(head);
  add(new THREE.SphereGeometry(0.45, 12, 10), mats.body, 0, 0, 0, head);
  add(new THREE.ConeGeometry(0.22, 0.75, 8), mats.beak, 0, -0.08, 0.55, head).rotation.x = Math.PI / 2 + 0.25;
  add(new THREE.SphereGeometry(0.2, 8, 6), mats.beak, 0, -0.18, 0.88, head).scale.set(1, 0.8, 1);
  for (const sx of [-1, 1]) {
    add(new THREE.SphereGeometry(0.11, 8, 6), mats.white, sx * 0.3, 0.1, 0.25, head);
    add(new THREE.SphereGeometry(0.06, 6, 5), mats.eye, sx * 0.34, 0.12, 0.32, head);
  }
  const wings = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.82, 1.4, 0); body.add(pivot);
    add(new THREE.SphereGeometry(0.42, 8, 6), mats.wing, sx * 0.12, -0.2, -0.05, pivot).scale.set(0.35, 0.9, 1.2);
    wings.push(pivot);
  }
  add(new THREE.ConeGeometry(0.35, 0.7, 6), mats.belly, 0, 1.55, -1.05).rotation.x = -2.2;
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.38, 0.6, 0.1); body.add(pivot);
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.6, 6), mats.leg, 0, -0.3, 0, pivot);
    add(new THREE.BoxGeometry(0.3, 0.06, 0.4), mats.leg, 0, -0.6, 0.1, pivot);
    legs.push(pivot);
  }
  const glow = new THREE.PointLight(0xffffff, 0, 6);
  glow.position.set(0, 1.4, 0);
  root.add(glow);
  return { root, body, head, neck, wings, legs, mats, glow };
}

export function applySkin(model, skin) {
  model.mats.body.color.set(skin.body);
  model.mats.belly.color.set(skin.belly);
  model.mats.beak.color.set(skin.beak);
  model.mats.wing.color.set(skin.wing);
  const glow = !!skin.glow;
  for (const k of ['beak', 'wing']) { model.mats[k].emissive.set(glow ? skin[k] : 0x000000); model.mats[k].emissiveIntensity = glow ? 0.9 : 0; }
  model.glow.color.set(skin.glow || 0xffffff);
  model.glow.intensity = glow ? 6 : 0;
}
