const KEY = 'dodo3d.save.v1';

export const DEFAULT_SETTINGS = {
  master: 0.8, music: 0.5, sfx: 0.8, sensitivity: 1, invertY: false,
  fov: 70, quality: 'high', bloom: true, shake: true, showFps: false, damageNumbers: true,
};

const STAT_KEYS = ['kills', 'bossKills', 'bestWave', 'bestCombo', 'bestLevel', 'bestScore', 'worldRegens', 'bestPound', 'biomesVisited', 'runs', 'playTime'];

export class Save {
  constructor(bankCfg) {
    this.bankCfg = bankCfg;
    this.state = this.load() || this.fresh();
    this.migrate();
  }
  fresh() {
    return {
      settings: { ...DEFAULT_SETTINGS },
      stats: Object.fromEntries(STAT_KEYS.map((k) => [k, 0])),
      achievements: {},
      wallet: { feathers: this.bankCfg.start.feathers, bucks: this.bankCfg.start.bucks },
      vault: { feathers: 0, bucks: 0, lastInterest: Date.now() },
      history: [],
      treasury: { dev: { feathers: 0, bucks: 0 }, company: { feathers: 0, bucks: 0 } },
      daily: { last: null, streak: 0 },
      owned: { skins: ['classic'], weapons: [], perks: {} },
      skin: 'classic',
    };
  }
  migrate() {
    const f = this.fresh();
    for (const k of Object.keys(f)) if (this.state[k] === undefined) this.state[k] = f[k];
    this.state.settings = { ...DEFAULT_SETTINGS, ...this.state.settings };
    for (const k of STAT_KEYS) if (this.state.stats[k] === undefined) this.state.stats[k] = 0;
  }
  load() {
    try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* storage unavailable */ }
  }
  get settings() { return this.state.settings; }
  get stats() { return this.state.stats; }
  reset() { this.state = this.fresh(); this.save(); }
}
