import * as THREE from 'three';
import { damp } from '../core/util.js';
import { createDodoModel, applySkin } from './dodoModel.js';

export { applySkin };

export class Player {
  constructor(scene, cfg) {
    this.cfg = cfg;
    this.model = createDodoModel();
    scene.add(this.model.root);
    this.position = this.model.root.position;
    this.velocity = new THREE.Vector3();
    this.reset();
  }

  reset(bonus = {}) {
    const c = this.cfg;
    this.stats = {
      maxHealth: c.maxHealth + (bonus.maxHealth || 0), damageMul: 1 + (bonus.damage || 0), speedMul: 1 + (bonus.speed || 0),
      fireRateMul: 1, dashCdMul: 1, regen: 0, lifesteal: 0, multishot: 0, critChance: 0.05, magnet: 1, poundMul: 1, projSpeedMul: 1,
    };
    this.health = this.stats.maxHealth;
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.grounded = false; this.canFlap = true;
    this.dashTime = 0; this.dashCd = 0; this.dashDir = new THREE.Vector3();
    this.pounding = false; this.poundCd = 0; this.poundQueued = 0;
    this.invuln = 0; this.fireCd = 0; this.animT = 0; this.dead = false;
    this.revives = bonus.revives || 0;
  }

  get speed() { return this.cfg.walkSpeed * this.stats.speedMul; }

  damage(amount) {
    if (this.invuln > 0 || this.dead || this.dashTime > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invuln = 0.5;
    return true;
  }

  heal(amount) { this.health = Math.min(this.stats.maxHealth, this.health + amount); }

  update(dt, input, camYaw, world, aiming) {
    const c = this.cfg, ev = {};
    this.invuln = Math.max(0, this.invuln - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.poundCd = Math.max(0, this.poundCd - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    if (this.stats.regen) this.heal(this.stats.regen * dt);

    const mv = input.move();
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    const dir = new THREE.Vector3(mv.x * cos + mv.z * sin, 0, -mv.x * sin + mv.z * cos);
    const moving = dir.lengthSq() > 0.01;
    const sprint = input.down('sprint') && !aiming;
    const target = this.speed * (sprint ? c.sprintSpeed / c.walkSpeed : 1) * (aiming ? 0.7 : 1);

    if (input.pressed('dash') && this.dashCd <= 0) {
      this.dashDir.copy(moving ? dir.clone().normalize() : new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)));
      this.dashTime = c.dashDuration; this.dashCd = c.dashCooldown * this.stats.dashCdMul; ev.dash = true;
    }
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.velocity.x = this.dashDir.x * c.dashSpeed; this.velocity.z = this.dashDir.z * c.dashSpeed;
      this.velocity.y = Math.max(this.velocity.y, 0);
    } else {
      const accel = this.grounded ? 14 : 5;
      this.velocity.x = damp(this.velocity.x, dir.x * target, accel, dt);
      this.velocity.z = damp(this.velocity.z, dir.z * target, accel, dt);
    }

    if (input.pressed('jump')) {
      if (this.grounded) { this.velocity.y = c.jumpVelocity; this.grounded = false; ev.jump = true; }
      else if (this.canFlap && !this.pounding) { this.velocity.y = c.flapVelocity; this.canFlap = false; ev.flap = true; }
    }
    if (input.pressed('pound') && this.poundCd <= 0 && !this.pounding && this.poundQueued <= 0) {
      if (this.grounded) { this.velocity.y = c.jumpVelocity * 0.75; this.grounded = false; this.poundQueued = 0.22; }
      else this.startPound();
    }
    if (this.poundQueued > 0) { this.poundQueued -= dt; if (this.poundQueued <= 0) this.startPound(); }

    const glide = this.velocity.y < 0 && input.down('jump') && !this.pounding;
    this.velocity.y -= c.gravity * dt * (glide ? 0.45 : 1);
    this.position.addScaledVector(this.velocity, dt);

    const gh = Math.max(world.groundHeight(this.position.x, this.position.z), world.waterLevel - 0.6);
    if (this.position.y <= gh) {
      if (this.pounding) { ev.poundLand = this.position.clone(); this.pounding = false; this.poundCd = c.groundPoundCooldown; }
      this.position.y = gh; this.velocity.y = 0; this.grounded = true; this.canFlap = true;
    } else if (this.position.y > gh + 0.15) this.grounded = false;

    const faceTarget = aiming || input.down('fire') ? camYaw : (moving ? Math.atan2(-dir.x, -dir.z) : this.yaw);
    let d = faceTarget - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 14);
    this.model.root.rotation.y = this.yaw + Math.PI;

    this.animate(dt, moving, sprint);
    return ev;
  }

  startPound() { this.pounding = true; this.velocity.set(0, -this.cfg.groundPoundSpeed, 0); this.poundQueued = 0; }

  animate(dt, moving, sprint) {
    const m = this.model;
    this.animT += dt * (moving ? (sprint ? 16 : 11) : 3);
    const s = Math.sin(this.animT);
    m.legs[0].rotation.x = moving && this.grounded ? s * 0.8 : 0;
    m.legs[1].rotation.x = moving && this.grounded ? -s * 0.8 : 0;
    m.body.position.y = this.grounded ? Math.abs(s) * (moving ? 0.12 : 0.03) : 0;
    const flap = !this.grounded ? Math.sin(this.animT * 4) * 0.9 + 0.6 : (moving ? s * 0.15 : 0.05);
    m.wings[0].rotation.z = -flap; m.wings[1].rotation.z = flap;
    m.neck.rotation.x = moving ? 0.25 + s * 0.05 : Math.sin(this.animT * 0.7) * 0.06;
    m.body.rotation.x = this.pounding ? 0.6 : damp(m.body.rotation.x, this.dashTime > 0 ? 0.5 : 0, 10, dt);
    m.root.visible = this.invuln <= 0 || Math.floor(this.invuln * 20) % 2 === 0;
  }
}
