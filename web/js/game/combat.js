import * as THREE from 'three';
import { fmt } from '../core/util.js';
import { perkBonuses } from '../ui/store.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

export class Combat {
  constructor(game) {
    const g = (this.g = game);
    this.weaponIdx = 0; this.wave = 0; this.runTime = 0; this.pendingUpgrades = 0; this.finished = true;
    this.fxApi = {
      enemyShot: (from, t, s, d, c) => { g.fx.enemyShot(from, t, s, d, c); this.sfx('enemyShot'); },
      enemyRing: (from, n, s, d, c) => { g.fx.enemyRing(from, n, s, d, c); g.audio.play('enemyShot'); },
      summon: (boss) => { for (let i = 0; i < 3; i++) g.enemies.spawn('drone', boss.pos.x + (Math.random() - 0.5) * 12, boss.pos.z + (Math.random() - 0.5) * 12, g.world, this.wave); g.hud.feed('The Overlord summons drones!', '#e58bff'); },
      playerHit: (dmg, e) => this.playerHit(dmg, e.pos),
    };
    const self = this;
    this.fxCtx = {
      get world() { return g.world; }, get enemies() { return g.enemies; }, get player() { return g.player; },
      get magnetRadius() { return g.data.config.player.pickupRadius * g.player.stats.magnet; },
      onEggHit: (e, egg, pos) => self.onEggHit(e, egg, pos),
      onShotHit: (s) => self.playerHit(s.damage, s.mesh.position),
      onPickup: (pk) => self.onPickup(pk),
    };
  }

  get cfg() { return this.g.data.config; }
  get weapon() { return this.g.data.weapons[this.weaponIdx]; }

  startRun(mode) {
    const g = this.g;
    this.cleanup();
    const bonus = perkBonuses(g.save, g.data.shop);
    g.player.reset(bonus);
    g.snapPlayerToGround();
    g.prog.reset(bonus.xpGain);
    this.coinGain = 1 + bonus.coinGain;
    this.mode = mode; this.wave = 0; this.waveState = 'intermission'; this.timer = 3; this.toSpawn = 0; this.spawnT = 0;
    this.weaponIdx = 0; this.runTime = 0; this.pendingUpgrades = 0; this.bucksEarned = 0; this.ambientT = 6; this.lastBiome = null; this.sfxT = 0;
    this.finished = false;
    this.prevBest = { ...g.save.stats };
    g.save.stats.runs++; g.save.save();
    g.hud.banner(mode === 'survival' ? 'SURVIVE' : 'FREE ROAM', mode === 'survival' ? 'Protect the last dodo on Earth' : 'Explore the world - press Enter and type /help', 2800);
  }

  cleanup() { this.g.enemies.clear(); this.g.fx.clear(); this.g.hud.setBoss(null); }

  isUnlocked(w) { return this.mode === 'explore' || this.g.prog.level >= w.unlockLevel || this.g.save.state.owned.weapons.includes(w.id); }

  selectWeapon(i) {
    const ws = this.g.data.weapons;
    if (i >= 0 && i < ws.length && this.isUnlocked(ws[i]) && i !== this.weaponIdx) { this.weaponIdx = i; this.g.audio.play('ui'); this.g.hud.feed(ws[i].name, ws[i].color); }
  }

  cycleWeapon(dir) {
    const ws = this.g.data.weapons, n = ws.length;
    for (let k = 1; k <= n; k++) { const i = (((this.weaponIdx + dir * k) % n) + n) % n; if (this.isUnlocked(ws[i])) return this.selectWeapon(i); }
  }

  sfx(name) { if (this.sfxT <= 0) { this.g.audio.play(name); this.sfxT = 0.08; } }

  update(dt) {
    const g = this.g, p = g.player, input = g.input;
    this.runTime += dt; g.save.stats.playTime += dt; this.sfxT -= dt;
    const ev = p.update(dt, input, g.camYaw, g.world, g.aiming);
    if (ev.jump) g.audio.play('jump');
    if (ev.flap) { g.audio.play('flap'); g.fx.burst(p.position.clone().setY(p.position.y + 1), '#ffffff', 6, 4); }
    if (ev.dash) { g.audio.play('dash'); g.fx.burst(p.position.clone().setY(p.position.y + 1), '#9fe8ff', 10, 6); }
    if (ev.poundLand) this.pound(ev.poundLand);
    const slot = input.weaponSlotPressed();
    if (slot >= 0) this.selectWeapon(slot);
    if (input.pressed('nextWeapon') || input.wheel > 0) this.cycleWeapon(1);
    if (input.pressed('prevWeapon') || input.wheel < 0) this.cycleWeapon(-1);
    if (input.down('fire') && p.fireCd <= 0) this.fire();
    g.enemies.update(dt, p, g.world, this.fxApi);
    g.fx.update(dt, this.fxCtx);
    g.prog.update(dt);
    if (this.mode === 'survival') this.updateWaves(dt); else this.updateAmbient(dt);
    const biome = g.world.dominantBiome(p.position.x, p.position.z);
    if (biome !== this.lastBiome) {
      if (this.lastBiome) g.hud.feed(`Entering ${biome.name}`, biome.tint);
      this.lastBiome = biome;
      g.prog.run.biomes.add(biome.id);
      g.prog.stat('biomesVisited', g.prog.run.biomes.size);
    }
    if (p.health <= 0 && !p.dead) this.die();
    this.syncHud(dt, biome);
  }

  fire() {
    const g = this.g, p = g.player, w = this.weapon;
    p.fireCd = w.fireRate * p.stats.fireRateMul;
    const fwd = V(); g.camera.getWorldDirection(fwd);
    const flat = V(fwd.x, 0, fwd.z).normalize();
    const origin = p.position.clone().add(V(0, 1.9, 0)).addScaledVector(flat, 0.9);
    let target = g.camera.position.clone().addScaledVector(fwd, 80);
    if (g.input.lastDevice === 'pad') {
      let best = 0.14;
      for (const e of g.enemies.list) {
        const to = e.pos.clone().sub(g.camera.position);
        const ang = to.angleTo(fwd);
        if (ang < best && to.length() < 70) { best = ang; target = e.pos.clone(); }
      }
    }
    const dir = target.sub(origin).normalize();
    g.fx.fireEgg(origin, dir, w, p.stats);
    g.audio.play(w.id === 'egg' ? 'shoot' : w.id);
    g.input.rumble(0.05, 0.2, 40);
  }

  onEggHit(e, egg, pos) {
    const s = this.g.player.stats, w = egg.weapon;
    const crit = Math.random() < s.critChance;
    const dmg = w.damage * s.damageMul * (crit ? 2 : 1);
    if (w.explosive) return this.explode(pos.clone(), w.explosionRadius, dmg);
    if (e) this.hitEnemy(e, dmg, pos.clone(), crit);
  }

  explode(pos, r, dmg) {
    const g = this.g;
    g.fx.burst(pos, '#ffb800', 30, 14); g.fx.shockwave(pos, r, '#ffcc4d');
    g.audio.play('explode'); g.gr.shake(0.5);
    for (const e of g.enemies.list) {
      const d = e.pos.distanceTo(pos);
      if (d < r + e.radius) this.hitEnemy(e, dmg * (1 - (0.5 * d) / (r + e.radius)), e.pos.clone(), false);
    }
  }

  hitEnemy(e, dmg, pos, crit) {
    const g = this.g;
    if (e.dead) return;
    const killed = g.enemies.damage(e, dmg);
    g.fx.burst(pos, e.def.color, 5, 6);
    g.hud.hitmarker(crit);
    if (g.save.settings.damageNumbers) g.hud.damageNumber(pos, dmg, crit, g.camera);
    this.sfx(crit ? 'crit' : 'hit');
    if (killed) this.kill(e);
  }

  kill(e) {
    const g = this.g, p = g.player, earn = g.data.shop.earn, boss = e.type === 'boss';
    g.prog.registerKill();
    const pts = g.prog.addScore(e.def.points);
    const levels = g.prog.addXp(e.def.xp);
    g.fx.burst(e.pos, e.def.color, boss ? 80 : 22, boss ? 20 : 11);
    g.audio.play(boss ? 'explode' : 'kill');
    g.gr.shake(boss ? 1.2 : 0.15);
    if (p.stats.lifesteal) p.heal(p.stats.lifesteal);
    g.prog.coins += earn.perKill;
    if (Math.random() < 0.45 || boss) for (let i = 0; i < (boss ? 10 : 1); i++) g.fx.spawnPickup('coin', e.pos.clone(), randInt(earn.pickupMin, earn.pickupMax));
    if (Math.random() < 0.12 || boss) for (let i = 0; i < (boss ? 3 : 1); i++) g.fx.spawnPickup('health', e.pos.clone(), 20);
    g.hud.feed(`${e.def.name}  +${fmt(pts)}`, e.def.color);
    if (boss) {
      g.prog.run.bossKills++;
      g.prog.stat('bossKills', 1);
      g.prog.coins += earn.perBoss;
      const b = g.data.bank.bucksRewards.boss;
      this.bucksEarned += g.bank.earn('bucks', b, 'Boss defeated');
      g.hud.banner('OVERLORD DEFEATED', `+${earn.perBoss} Feathers  +D$ ${b}`, 3000);
    }
    if (levels) this.levelUp(levels);
  }

  levelUp(n) {
    const g = this.g, lvl = g.prog.level;
    this.pendingUpgrades += n;
    g.audio.play('levelup');
    g.hud.banner(`LEVEL ${lvl}`, this.mode === 'survival' ? 'Upgrade ready when the wave ends' : 'Choose an upgrade', 2000);
    for (const w of g.data.weapons) if (w.unlockLevel > lvl - n && w.unlockLevel <= lvl) g.hud.feed(`New weapon unlocked: ${w.name}`, w.color);
    if (this.mode === 'explore') setTimeout(() => { if (g.state === 'playing' && this.pendingUpgrades > 0) g.showUpgrades(); }, 700);
  }

  playerHit(dmg, from) {
    const g = this.g, p = g.player;
    if (!p.damage(dmg)) return;
    g.hud.hurt(); g.audio.play('hurt'); g.gr.shake(0.35); g.input.rumble(0.6, 0.8, 200);
    const k = V(p.position.x - from.x, 0, p.position.z - from.z);
    if (k.lengthSq() > 0.001) { k.normalize(); p.velocity.x += k.x * 10; p.velocity.z += k.z * 10; }
    p.velocity.y = Math.max(p.velocity.y, 5);
  }

  pound(pos) {
    const g = this.g, s = g.player.stats, pc = this.cfg.player;
    const r = pc.groundPoundRadius * s.poundMul, dmg = pc.groundPoundDamage * s.damageMul * s.poundMul;
    g.fx.shockwave(pos, r, '#3ee6ff'); g.fx.burst(pos, '#c9b48a', 24, 12);
    g.audio.play('pound'); g.gr.shake(0.9); g.input.rumble(1, 1, 300);
    let hits = 0;
    for (const e of g.enemies.list) {
      const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, d = Math.hypot(dx, dz);
      if (d < r + e.radius && e.pos.y - pos.y < r + 3) {
        hits++;
        if (d > 0.01) { e.vel.x += (dx / d) * 18; e.vel.z += (dz / d) * 18; }
        this.hitEnemy(e, dmg, e.pos.clone(), false);
      }
    }
    if (hits > g.prog.run.bestPound) { g.prog.run.bestPound = hits; g.prog.stat('bestPound', hits); }
  }

  onPickup(pk) {
    const g = this.g;
    if (pk.kind === 'health') { g.player.heal(pk.value); g.audio.play('pickup'); g.hud.feed(`+${pk.value} HP`, '#ff5a7a'); }
    else { const v = Math.round(pk.value * this.coinGain); g.prog.coins += v; g.audio.play('coin'); }
  }

  spawnEnemy(type) {
    const g = this.g, p = g.player.position;
    const a = Math.random() * Math.PI * 2, d = 38 + Math.random() * 14;
    return g.enemies.spawn(type, p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, g.world, Math.max(1, this.wave));
  }

  updateWaves(dt) {
    const g = this.g, wc = this.cfg.waves;
    if (this.waveState === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) this.nextWave();
    } else if (this.toSpawn > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnT = wc.spawnInterval; this.spawnEnemy(g.enemies.pickType(this.wave)); this.toSpawn--; }
    } else if (g.enemies.list.length === 0) this.waveCleared();
  }

  nextWave() {
    const g = this.g, wc = this.cfg.waves;
    this.wave++;
    g.prog.run.wave = this.wave;
    g.prog.stat('bestWave', this.wave);
    this.toSpawn = wc.baseCount + wc.perWave * (this.wave - 1);
    if (this.wave % wc.bossEvery === 0) {
      this.spawnEnemy('boss');
      this.toSpawn = Math.ceil(this.toSpawn / 2);
      g.audio.play('boss');
      g.hud.banner(`WAVE ${this.wave}`, `BOSS INCOMING: ${g.data.enemies.boss.name}`, 3000);
    } else {
      g.audio.play('wave');
      g.hud.banner(`WAVE ${this.wave}`, `${this.toSpawn} hostiles inbound`);
    }
    if (this.wave === 10) this.bucksEarned += g.bank.earn('bucks', g.data.bank.bucksRewards.wave10, 'Reached wave 10');
    this.waveState = 'active';
    this.spawnT = 0.5;
  }

  waveCleared() {
    const g = this.g, wc = this.cfg.waves, earn = g.data.shop.earn;
    this.waveState = 'intermission';
    this.timer = wc.interWaveDelay;
    g.prog.coins += earn.perWave;
    g.player.heal(wc.healBetweenWaves);
    g.audio.play('wave');
    g.hud.banner(`WAVE ${this.wave} CLEARED`, `+${earn.perWave} Feathers  +${wc.healBetweenWaves} HP`);
    if (this.pendingUpgrades > 0) setTimeout(() => { if (g.state === 'playing') g.showUpgrades(); }, 900);
  }

  updateAmbient(dt) {
    this.ambientT -= dt;
    if (this.ambientT <= 0) {
      this.ambientT = 8;
      if (this.g.enemies.list.length < 5) this.spawnEnemy(this.g.enemies.pickType(1 + Math.floor(this.runTime / 60)));
    }
  }

  die() {
    const g = this.g, p = g.player;
    if (p.revives > 0) {
      p.revives--; p.health = p.stats.maxHealth * 0.5; p.invuln = 2;
      g.fx.burst(p.position.clone().setY(p.position.y + 1), '#ff9f1c', 60, 14);
      g.audio.play('levelup');
      g.hud.banner('PHOENIX EGG', 'You rose from the ashes!');
      return;
    }
    p.dead = true;
    g.fx.burst(p.position.clone().setY(p.position.y + 1), '#c9d1db', 50, 10);
    p.model.root.visible = false;
    g.gameOver(this.finishRun());
  }

  finishRun() {
    const g = this.g, pr = g.prog;
    if (this.finished) return this.summary;
    this.finished = true;
    const feathers = Math.round((pr.coins + pr.score / g.data.shop.earn.scoreDivisor) * this.coinGain);
    if (feathers > 0) g.bank.earn('feathers', feathers, `${this.mode === 'survival' ? 'Survival' : 'Free Roam'} run earnings`);
    g.player.model.root.visible = true;
    g.save.save();
    this.summary = {
      mode: this.mode, wave: this.wave, score: pr.score, level: pr.level, kills: pr.run.kills, bestCombo: pr.run.bestCombo,
      time: this.runTime, feathers, bucks: this.bucksEarned,
      newBestScore: pr.score > (this.prevBest.bestScore || 0) && pr.score > 0, newBestWave: this.wave > (this.prevBest.bestWave || 0),
    };
    return this.summary;
  }

  syncHud(dt, biome) {
    const g = this.g, p = g.player, pr = g.prog, h = g.hud, pc = this.cfg.player;
    h.setHealth(p.health, p.stats.maxHealth);
    h.setXp(pr.xpFrac, pr.level);
    h.setScore(pr.score);
    h.setCoins(pr.coins);
    if (this.mode === 'survival') h.setWave(`WAVE ${Math.max(1, this.wave)}`, this.waveState === 'intermission' ? `Next wave in ${Math.ceil(this.timer)}` : `${g.enemies.list.length + this.toSpawn} hostiles remaining`);
    else h.setWave('FREE ROAM', `Seed ${g.world.seed}`);
    h.setBiome(biome.name);
    h.setTime(g.sky.label);
    h.setCombo(pr.combo, pr.mult, pr.comboFrac);
    h.setAbilities(p.dashCd / (pc.dashCooldown * p.stats.dashCdMul), p.poundCd / pc.groundPoundCooldown, g.input.lastDevice === 'pad');
    h.setWeapons(g.data.weapons, this.weaponIdx, (w) => this.isUnlocked(w));
    const boss = g.enemies.boss;
    h.setBoss(boss);
    h.minimap(dt, p, g.camYaw, g.enemies.list, g.fx.pickups, g.world);
    h.set('pad-status', 'text', g.input.pad ? 'Controller connected' : '');
    const n = g.enemies.list.length;
    g.audio.setIntensity(n ? Math.min(1, 0.3 + n / 12 + (boss ? 0.4 : 0)) : 0.1);
  }
}
