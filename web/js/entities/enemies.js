import * as THREE from 'three';
import { weightedPick } from '../core/util.js';

function buildModel(type, def) {
  const color = new THREE.Color(def.color);
  const shell = new THREE.MeshStandardMaterial({ color: 0x1c1f2b, roughness: 0.35, metalness: 0.7, flatShading: true });
  const core = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.3 });
  const g = new THREE.Group();
  const add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  if (type === 'drone') {
    add(new THREE.IcosahedronGeometry(0.9, 0), shell);
    add(new THREE.SphereGeometry(0.45, 10, 8), core).position.z = 0.6;
    const ring = add(new THREE.TorusGeometry(1.3, 0.08, 6, 20), core); ring.rotation.x = Math.PI / 2; g.userData.spin = ring;
  } else if (type === 'charger') {
    add(new THREE.OctahedronGeometry(1, 0), shell).scale.set(1, 0.8, 1.4);
    for (let i = 0; i < 6; i++) { const s = add(new THREE.ConeGeometry(0.22, 1.1, 5), core); const a = (i / 6) * Math.PI * 2; s.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.7, 0.2); s.rotation.z = a - Math.PI / 2; }
    add(new THREE.ConeGeometry(0.3, 1.4, 6), core).rotation.x = Math.PI / 2;
    g.children[g.children.length - 1].position.z = 1.4;
  } else if (type === 'spitter') {
    add(new THREE.SphereGeometry(1, 12, 10), shell).scale.set(1, 1.1, 1);
    add(new THREE.CylinderGeometry(0.35, 0.5, 0.6, 10), core).rotation.x = Math.PI / 2;
    g.children[1].position.z = 0.95;
    const halo = add(new THREE.TorusGeometry(0.8, 0.06, 6, 18), core, 1.1); halo.rotation.x = Math.PI / 2; g.userData.spin = halo;
  } else if (type === 'tank') {
    add(new THREE.DodecahedronGeometry(1, 0), shell);
    for (let i = 0; i < 4; i++) { const p = add(new THREE.BoxGeometry(0.3, 0.3, 0.3), core); const a = (i / 4) * Math.PI * 2; p.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95); }
  } else {
    add(new THREE.IcosahedronGeometry(1, 1), shell);
    add(new THREE.SphereGeometry(0.55, 14, 12), core).position.z = 0.75;
    const orbit = new THREE.Group(); g.add(orbit); g.userData.spin = orbit;
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), core); const a = (i / 8) * Math.PI * 2; s.position.set(Math.cos(a) * 1.6, Math.sin(a * 2) * 0.3, Math.sin(a) * 1.6); orbit.add(s); }
    const crown = add(new THREE.TorusGeometry(0.9, 0.1, 6, 24), core, 0.9); crown.rotation.x = Math.PI / 2;
  }
  g.scale.setScalar(def.scale);
  g.userData.core = core;
  return g;
}

export class Enemies {
  constructor(scene, defs) {
    this.scene = scene;
    this.defs = defs;
    this.list = [];
    this.tmp = new THREE.Vector3();
  }

  remove(e) {
    this.scene.remove(e.mesh);
    e.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }

  clear() { for (const e of this.list) if (!e.dead) this.remove(e); this.list.length = 0; }

  get boss() { return this.list.find((e) => e.type === 'boss' && !e.dead) || null; }

  pickType(wave) {
    const pool = Object.entries(this.defs).filter(([, d]) => d.unlockWave <= wave && d.weight > 0);
    return weightedPick(pool, ([, d]) => d.weight)[0];
  }

  spawn(type, x, z, world, wave) {
    const def = this.defs[type];
    const mesh = buildModel(type, def);
    const hpScale = 1 + (wave - 1) * 0.12;
    const hp = type === 'boss' ? def.hp + def.hpPerWave * wave : def.hp * hpScale;
    const y = world.groundHeight(x, z) + 2 + def.radius;
    mesh.position.set(x, y + 12, z);
    this.scene.add(mesh);
    const e = { type, def, mesh, pos: mesh.position, hp, maxHp: hp, radius: def.radius, vel: new THREE.Vector3(), state: 'move', timer: 1 + Math.random() * 2, hitCd: 0, flash: 0, t: Math.random() * 10, dead: false, spawnT: 0.6 };
    this.list.push(e);
    return e;
  }

  damage(e, amount) {
    if (e.dead) return false;
    e.hp -= amount;
    e.flash = 0.12;
    if (e.hp <= 0) { e.dead = true; this.remove(e); return true; }
    return false;
  }

  update(dt, player, world, fx) {
    const ppos = player.position;
    for (const e of this.list) {
      if (e.dead) continue;
      const d = e.def;
      e.t += dt; e.hitCd = Math.max(0, e.hitCd - dt); e.timer -= dt;
      const to = this.tmp.set(ppos.x - e.pos.x, 0, ppos.z - e.pos.z);
      const dist = to.length();
      to.normalize();
      let speed = d.speed, hover = 1.8 + d.radius;

      if (d.behavior === 'charge') {
        if (e.state === 'move' && dist < 16 && e.timer <= 0) { e.state = 'windup'; e.timer = 0.75; e.chargeDir = to.clone(); }
        else if (e.state === 'windup') { speed = 0; if (e.timer <= 0) { e.state = 'charge'; e.timer = 0.7; } }
        else if (e.state === 'charge') { speed = 0; e.vel.copy(e.chargeDir).multiplyScalar(d.chargeSpeed); if (e.timer <= 0) { e.state = 'move'; e.timer = 2; } }
      } else if (d.behavior === 'ranged') {
        const ideal = d.range * 0.6;
        if (dist < ideal - 3) to.negate(); else if (dist < ideal + 3) to.set(-to.z, 0, to.x);
        if (e.timer <= 0 && dist < d.range) { e.timer = d.fireRate; fx.enemyShot(e.pos, ppos, d.projectileSpeed, d.damage, d.color); }
      } else if (d.behavior === 'boss') {
        hover = 3 + d.radius;
        if (e.timer <= 0) {
          e.timer = 2.6;
          e.attack = ((e.attack || 0) + 1) % 3;
          if (e.attack === 0) fx.enemyRing(e.pos, 16, d.projectileSpeed, d.damage * 0.6, d.color);
          else if (e.attack === 1) for (let i = 0; i < 3; i++) setTimeout(() => !e.dead && fx.enemyShot(e.pos, ppos, d.projectileSpeed * 1.2, d.damage * 0.6, d.color), i * 180);
          else fx.summon(e);
        }
      }
      if (e.state !== 'charge') { e.vel.x += (to.x * speed - e.vel.x) * Math.min(1, dt * 3); e.vel.z += (to.z * speed - e.vel.z) * Math.min(1, dt * 3); }
      e.pos.x += e.vel.x * dt; e.pos.z += e.vel.z * dt;
      const gy = Math.max(world.groundHeight(e.pos.x, e.pos.z), world.waterLevel) + hover + Math.sin(e.t * 2.5) * 0.35;
      e.pos.y += (gy - e.pos.y) * Math.min(1, dt * (e.spawnT > 0 ? 2 : 6));
      e.spawnT -= dt;
      e.mesh.rotation.y = Math.atan2(to.x, to.z);
      if (e.mesh.userData.spin) e.mesh.userData.spin.rotation.z += dt * 3;
      const core = e.mesh.userData.core;
      e.flash = Math.max(0, e.flash - dt);
      core.emissiveIntensity = e.flash > 0 ? 8 : (e.state === 'windup' ? 4 + Math.sin(e.t * 40) * 3 : 2.2);
      if (e.state === 'windup') e.mesh.position.x += (Math.random() - 0.5) * 0.2;

      const dy = ppos.y + 1.2 - e.pos.y;
      if (dist < e.radius + 0.9 && Math.abs(dy) < e.radius + 1.4 && e.hitCd <= 0) {
        e.hitCd = 0.9;
        fx.playerHit(d.damage, e);
      }
    }
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) {
      const a = this.list[i], b = this.list[j];
      if (a.dead || b.dead) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, min = a.radius + b.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) { const d = Math.sqrt(d2), push = (min - d) * 0.5; a.pos.x -= (dx / d) * push; a.pos.z -= (dz / d) * push; b.pos.x += (dx / d) * push; b.pos.z += (dz / d) * push; }
    }
    this.list = this.list.filter((e) => !e.dead);
  }
}
