import * as THREE from 'three';

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

function g(geo, y = 0, sx = 1, sy = 1, sz = 1) {
  geo.scale(sx, sy, sz);
  geo.translate(0, y, 0);
  return geo;
}

// Each flora kind = list of parts { geometry, material }, instanced together per chunk.
export function createFloraKinds() {
  const trunk = mat(0x6b4a2b);
  return {
    tree: [
      { geo: g(new THREE.CylinderGeometry(0.25, 0.4, 3, 6), 1.5), mat: trunk },
      { geo: g(new THREE.IcosahedronGeometry(1.8, 0), 4.2, 1, 1.15, 1), mat: mat(0x3f9a3a) },
    ],
    pine: [
      { geo: g(new THREE.CylinderGeometry(0.2, 0.3, 2, 5), 1), mat: trunk },
      { geo: g(new THREE.ConeGeometry(1.6, 5, 7), 4.2), mat: mat(0x2a6b3c) },
    ],
    spire: [
      { geo: g(new THREE.ConeGeometry(1.4, 11, 5), 5.5), mat: mat(0xb9bcc8) },
      { geo: g(new THREE.ConeGeometry(0.6, 6, 5), 3, 1, 1, 1).translate(1.6, 0, 0.4), mat: mat(0xd8dae2) },
    ],
    jungle: [
      { geo: g(new THREE.CylinderGeometry(0.35, 0.6, 7, 6), 3.5), mat: mat(0x4e3620) },
      { geo: g(new THREE.DodecahedronGeometry(2.8, 0), 7.5, 1.3, 0.7, 1.3), mat: mat(0x1d7a2a) },
    ],
    fern: [
      { geo: g(new THREE.ConeGeometry(1.2, 1.4, 6), 0.7, 1, 1, 1), mat: mat(0x2fa040) },
    ],
    cactus: [
      { geo: g(new THREE.CylinderGeometry(0.45, 0.5, 4, 7), 2), mat: mat(0x4f9a3f) },
      { geo: g(new THREE.CylinderGeometry(0.3, 0.3, 1.6, 6), 2.6).rotateZ(0.0).translate(0.85, 0, 0), mat: mat(0x4f9a3f) },
    ],
    crystal: [
      { geo: g(new THREE.OctahedronGeometry(1.2, 0), 2.2, 0.7, 2.2, 0.7), mat: mat(0xa45bff, { emissive: 0x7a2bff, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.3 }) },
      { geo: g(new THREE.OctahedronGeometry(0.6, 0), 1.0, 0.7, 2, 0.7).translate(1.1, 0, 0.3), mat: mat(0x3ee6ff, { emissive: 0x18b8ff, emissiveIntensity: 1.8, roughness: 0.2 }) },
    ],
    rock: [
      { geo: g(new THREE.DodecahedronGeometry(1, 0), 0.3, 1.4, 0.9, 1.1), mat: mat(0x8a8780) },
    ],
  };
}

export const FLORA_BY_BIOME = {
  tree: ['tree', 'tree', 'pine', 'rock'],
  spire: ['spire', 'spire', 'pine', 'rock'],
  jungle: ['jungle', 'jungle', 'fern', 'fern', 'tree'],
  cactus: ['cactus', 'cactus', 'rock'],
  crystal: ['crystal', 'crystal', 'rock'],
};
