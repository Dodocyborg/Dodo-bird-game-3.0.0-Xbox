import { weightedPick } from '../core/util.js';

const RARITY_WEIGHT = { common: 10, rare: 5, epic: 2, legendary: 1 };
const ADDITIVE = new Set(['kills', 'bossKills', 'worldRegens']);

export class Progression {
  constructor(data, save, bank, hud, audio) {
    this.cfg = data.config.progression;
    this.upgrades = data.upgrades;
    this.achievements = data.achievements;
    this.bucksReward = data.bank.bucksRewards;
    this.save = save; this.bank = bank; this.hud = hud; this.audio = audio;
    this.reset();
  }

  reset(xpGain = 0) {
    this.level = 1; this.xp = 0; this.score = 0; this.coins = 0;
    this.combo = 0; this.comboTimer = 0; this.mult = 1;
    this.xpGain = 1 + xpGain;
    this.run = { kills: 0, bossKills: 0, bestCombo: 0, bestPound: 0, biomes: new Set(), wave: 0 };
    this.taken = {};
  }

  xpNeeded(level = this.level) { return Math.floor(this.cfg.xpBase * Math.pow(this.cfg.xpGrowth, level - 1)); }
  get xpFrac() { return Math.min(1, this.xp / this.xpNeeded()); }

  addXp(n) {
    this.xp += n * this.xpGain;
    let gained = 0;
    while (this.xp >= this.xpNeeded()) { this.xp -= this.xpNeeded(); this.level++; gained++; }
    if (gained) this.stat('bestLevel', this.level);
    return gained;
  }

  addScore(base) { const pts = Math.floor(base * this.mult); this.score += pts; this.stat('bestScore', this.score); return pts; }

  registerKill() {
    this.combo++;
    this.comboTimer = this.cfg.comboWindow;
    this.mult = Math.min(this.cfg.maxMultiplier, 1 + Math.floor(this.combo / 3) * this.cfg.comboStep * 3);
    this.run.kills++;
    if (this.combo > this.run.bestCombo) { this.run.bestCombo = this.combo; this.stat('bestCombo', this.combo); }
    this.stat('kills', 1);
    return this.mult;
  }

  update(dt) {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) { this.combo = 0; this.mult = 1; }
    }
  }

  get comboFrac() { return Math.max(0, this.comboTimer / this.cfg.comboWindow); }

  rollUpgrades(n = 3) {
    const pool = this.upgrades.filter((u) => !(u.stat === 'multishot' && (this.taken.multishot || 0) >= 3));
    const out = [];
    while (out.length < n && pool.length) {
      const u = weightedPick(pool, (x) => RARITY_WEIGHT[x.rarity] || 1);
      out.push(u);
      pool.splice(pool.indexOf(u), 1);
    }
    return out;
  }

  applyUpgrade(player, up) {
    const s = player.stats;
    this.taken[up.stat] = (this.taken[up.stat] || 0) + 1;
    if (up.op === 'add') s[up.stat] = (s[up.stat] || 0) + up.value;
    else s[up.stat] = (s[up.stat] || 1) * up.value;
    if (up.stat === 'maxHealth') player.heal(up.value);
  }

  stat(name, value) {
    const st = this.save.stats;
    if (ADDITIVE.has(name)) st[name] = (st[name] || 0) + value;
    else if (value > (st[name] || 0)) st[name] = value;
    else return;
    this.checkAchievements(name);
  }

  checkAchievements(changed) {
    const st = this.save.stats, done = this.save.state.achievements;
    for (const a of this.achievements) {
      if (done[a.id] || (changed && a.stat !== changed)) continue;
      if ((st[a.stat] || 0) >= a.target) {
        done[a.id] = Date.now();
        this.hud.toast('Achievement unlocked', a.name, `${a.desc}  +D$ ${this.bucksReward.achievement}`);
        this.audio.play('achievement');
        this.bank.earn('bucks', this.bucksReward.achievement, `Achievement: ${a.name}`);
      }
    }
    this.save.save();
  }

  progressOf(a) { return Math.min(1, (this.save.stats[a.stat] || 0) / a.target); }
}
