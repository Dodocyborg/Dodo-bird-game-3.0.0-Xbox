import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.eggs = []; this.shots = []; this.particles = []; this.pickups = []; this.rings = [];
    this.eggGeo = new THREE.SphereGeometry(0.22, 10, 8); this.eggGeo.scale(1, 1.3, 1);
    this.shotGeo = new THREE.SphereGeometry(0.35, 8, 6);
    this.partGeo = new THREE.TetrahedronGeometry(0.18, 0);
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40); this.ringGeo.rotateX(-Math.PI / 2);
    this.pickupGeo = { health: new THREE.OctahedronGeometry(0.45, 0), coin: new THREE.CylinderGeometry(0.4, 0.4, 0.1, 14).rotateX(Math.PI / 2), xp: new THREE.IcosahedronGeometry(0.3, 0) };
    this.pickupMat = {
      health: new THREE.MeshStandardMaterial({ color: 0xff3b5c, emissive: 0xff1040, emissiveIntensity: 1.6 }),
      coin: new THREE.MeshStandardMaterial({ color: 0xffcc4d, emissive: 0xff9f1c, emissiveIntensity: 1.2, metalness: 0.8, roughness: 0.3 }),
      xp: new THREE.MeshStandardMaterial({ color: 0x3ee6ff, emissive: 0x3ee6ff, emissiveIntensity: 2 }),
    };
    this.matCache = new Map();
  }

  mat(color, emissive = 1.5) {
    const key = color + ':' + emissive;
    if (!this.matCache.has(key)) this.matCache.set(key, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: emissive, roughness: 0.4 }));
    return this.matCache.get(key);
  }

  clear() {
    for (const arr of [this.eggs, this.shots, this.particles, this.pickups, this.rings]) { for (const o of arr) this.scene.remove(o.mesh); arr.length = 0; }
  }

  fireEgg(origin, dir, weapon, stats) {
    const count = weapon.count + stats.multishot;
    for (let i = 0; i < count; i++) {
      const d = dir.clone();
      const spread = weapon.spread + (count > 1 && weapon.spread === 0 ? 0.05 : 0);
      if (spread) { d.x += (Math.random() - 0.5) * spread * 2; d.y += (Math.random() - 0.5) * spread * 2; d.z += (Math.random() - 0.5) * spread * 2; d.normalize(); }
      const mesh = new THREE.Mesh(this.eggGeo, this.mat(weapon.color, 0.6));
      mesh.scale.setScalar(weapon.size);
      mesh.position.copy(origin);
      this.scene.add(mesh);
      this.eggs.push({ mesh, vel: d.multiplyScalar(weapon.speed * stats.projSpeedMul), weapon, life: 2.5 });
    }
  }

  enemyShot(from, target, speed, damage, color) {
    const dir = new THREE.Vector3(target.x - from.x, target.y + 1.2 - from.y, target.z - from.z).normalize();
    this.spawnShot(from, dir, speed, damage, color);
  }

  enemyRing(from, n, speed, damage, color) {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.spawnShot(from, new THREE.Vector3(Math.cos(a), -0.08, Math.sin(a)), speed, damage, color); }
  }

  spawnShot(from, dir, speed, damage, color) {
    const mesh = new THREE.Mesh(this.shotGeo, this.mat(color, 3));
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.shots.push({ mesh, vel: dir.multiplyScalar(speed), damage, life: 4 });
  }

  burst(pos, color, count = 14, speed = 9) {
    if (this.particles.length > 400) return;
    const m = this.mat(color, 2);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.partGeo, m);
      mesh.position.copy(pos);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      this.scene.add(mesh);
      this.particles.push({ mesh, vel: v, life: 0.5 + Math.random() * 0.5, spin: Math.random() * 10 });
    }
  }

  shockwave(pos, radius, color = '#ffffff') {
    const mesh = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.copy(pos).y += 0.3;
    this.scene.add(mesh);
    this.rings.push({ mesh, radius, life: 0.45, max: 0.45 });
  }

  spawnPickup(kind, pos, value) {
    const mesh = new THREE.Mesh(this.pickupGeo[kind], this.pickupMat[kind]);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.pickups.push({ mesh, kind, value, vel: new THREE.Vector3((Math.random() - 0.5) * 6, 6 + Math.random() * 3, (Math.random() - 0.5) * 6), life: 25, t: Math.random() * 6 });
  }

  update(dt, ctx) {
    const { world, enemies, player } = ctx;
    for (const egg of this.eggs) {
      egg.life -= dt;
      egg.vel.y -= egg.weapon.gravity * dt;
      egg.mesh.position.addScaledVector(egg.vel, dt);
      egg.mesh.quaternion.setFromUnitVectors(UP, this.tmpDir(egg.vel));
      const p = egg.mesh.position;
      let hit = false;
      for (const e of enemies.list) {
        if (e.dead) continue;
        if (p.distanceToSquared(e.pos) < (e.radius + 0.35 * egg.weapon.size) ** 2) { ctx.onEggHit(e, egg, p); hit = true; break; }
      }
      if (!hit && p.y < world.groundHeight(p.x, p.z)) { hit = true; if (egg.weapon.explosive) ctx.onEggHit(null, egg, p); else this.burst(p, '#fff6e0', 5, 4); }
      if (hit) egg.life = 0;
    }
    for (const s of this.shots) {
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      const p = s.mesh.position;
      const dx = p.x - player.position.x, dy = p.y - (player.position.y + 1.2), dz = p.z - player.position.z;
      if (dx * dx + dy * dy + dz * dz < 1.3) { ctx.onShotHit(s); s.life = 0; }
      else if (p.y < world.groundHeight(p.x, p.z)) s.life = 0;
    }
    for (const pt of this.particles) {
      pt.life -= dt; pt.vel.y -= 22 * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += pt.spin * dt; pt.mesh.rotation.y += pt.spin * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 1.6));
    }
    for (const r of this.rings) {
      r.life -= dt;
      const k = 1 - r.life / r.max;
      r.mesh.scale.setScalar(0.5 + k * r.radius);
      r.mesh.material.opacity = 0.9 * (1 - k);
    }
    const magnet = ctx.magnetRadius;
    for (const pk of this.pickups) {
      pk.life -= dt; pk.t += dt;
      const p = pk.mesh.position;
      const to = new THREE.Vector3().subVectors(player.position, p).add(new THREE.Vector3(0, 1, 0));
      const dist = to.length();
      if (dist < magnet * 3) { pk.vel.lerp(to.normalize().multiplyScalar(20), Math.min(1, dt * 6)); }
      else { pk.vel.y -= 20 * dt; pk.vel.x *= 0.96; pk.vel.z *= 0.96; }
      p.addScaledVector(pk.vel, dt);
      const gh = world.groundHeight(p.x, p.z) + 0.7;
      if (p.y < gh) { p.y = gh; pk.vel.y = 0; }
      pk.mesh.rotation.y += dt * 3;
      if (dist < magnet * 0.6) { ctx.onPickup(pk); pk.life = 0; }
    }
    this.cull(this.eggs); this.cull(this.shots); this.cull(this.particles); this.cull(this.pickups);
    this.rings = this.rings.filter((r) => { if (r.life <= 0) { this.scene.remove(r.mesh); r.mesh.material.dispose(); return false; } return true; });
  }

  tmpDir(v) { return (this._d ||= new THREE.Vector3()).copy(v).normalize(); }

  cull(arr) {
    let j = 0;
    for (let i = 0; i < arr.length; i++) { if (arr[i].life > 0) arr[j++] = arr[i]; else this.scene.remove(arr[i].mesh); }
    arr.length = j;
  }
}
