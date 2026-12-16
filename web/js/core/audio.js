const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
const ROOTS = [45, 41, 43, 40];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.8 };
    this.intensity = 0;
    this.musicOn = false;
    this.step = 0;
    this.bar = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolumes(s) { this.vol = { master: s.master, music: s.music, sfx: s.sfx }; this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master;
    this.musicBus.gain.value = this.vol.music * 0.5;
    this.sfxBus.gain.value = this.vol.sfx;
  }

  tone(freq, dur, { type = 'square', vol = 0.2, slide = 0, delay = 0, bus = this.sfxBus, attack = 0.005 } = {}) {
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, { vol = 0.2, freq = 1200, q = 0.8, type = 'lowpass', delay = 0, bus = this.sfxBus, sweep = 0 } = {}) {
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  play(name) {
    if (!this.ctx) return;
    const T = (...a) => this.tone(...a), N = (...a) => this.noise(...a);
    switch (name) {
      case 'shoot': T(520, 0.09, { type: 'square', vol: 0.08, slide: -300 }); N(0.05, { vol: 0.06, freq: 3000 }); break;
      case 'scatter': N(0.18, { vol: 0.2, freq: 1800, sweep: -1400 }); T(180, 0.15, { type: 'sawtooth', vol: 0.08, slide: -120 }); break;
      case 'golden': T(140, 0.35, { type: 'sawtooth', vol: 0.15, slide: -90 }); N(0.3, { vol: 0.15, freq: 900, sweep: -700 }); break;
      case 'rapid': T(900, 0.04, { type: 'square', vol: 0.05, slide: -500 }); break;
      case 'jump': T(300, 0.15, { type: 'triangle', vol: 0.18, slide: 300 }); break;
      case 'flap': N(0.12, { vol: 0.15, freq: 700, type: 'bandpass', q: 2 }); T(420, 0.1, { type: 'triangle', vol: 0.1, slide: 200 }); break;
      case 'dash': N(0.22, { vol: 0.22, freq: 400, type: 'bandpass', q: 1.5, sweep: 2600 }); break;
      case 'pound': T(90, 0.5, { type: 'sine', vol: 0.5, slide: -60 }); N(0.45, { vol: 0.35, freq: 600, sweep: -500 }); break;
      case 'hit': T(240, 0.06, { type: 'square', vol: 0.1, slide: -100 }); break;
      case 'crit': T(1200, 0.08, { type: 'square', vol: 0.09 }); T(1600, 0.08, { type: 'square', vol: 0.07, delay: 0.04 }); break;
      case 'kill': T(660, 0.08, { type: 'square', vol: 0.1 }); T(990, 0.12, { type: 'square', vol: 0.08, delay: 0.06 }); N(0.2, { vol: 0.12, freq: 2000, sweep: -1500 }); break;
      case 'explode': T(70, 0.6, { type: 'sine', vol: 0.45, slide: -40 }); N(0.6, { vol: 0.4, freq: 1400, sweep: -1300 }); break;
      case 'hurt': T(200, 0.25, { type: 'sawtooth', vol: 0.2, slide: -140 }); break;
      case 'enemyShot': T(700, 0.15, { type: 'sine', vol: 0.06, slide: -400 }); break;
      case 'pickup': T(880, 0.08, { type: 'triangle', vol: 0.15 }); T(1320, 0.12, { type: 'triangle', vol: 0.12, delay: 0.07 }); break;
      case 'coin': T(1400, 0.06, { type: 'square', vol: 0.06 }); T(2100, 0.1, { type: 'square', vol: 0.05, delay: 0.05 }); break;
      case 'wave': [0, 4, 7, 12].forEach((s, i) => T(mtof(60 + s), 0.25, { type: 'sawtooth', vol: 0.1, delay: i * 0.1 })); break;
      case 'boss': T(55, 1.6, { type: 'sawtooth', vol: 0.25, slide: 20, attack: 0.3 }); T(58, 1.6, { type: 'sawtooth', vol: 0.2, attack: 0.3 }); N(1.4, { vol: 0.15, freq: 300 }); break;
      case 'levelup': [0, 4, 7, 11, 14].forEach((s, i) => T(mtof(67 + s), 0.3, { type: 'triangle', vol: 0.14, delay: i * 0.07 })); break;
      case 'achievement': [0, 7, 12, 16].forEach((s, i) => T(mtof(72 + s), 0.4, { type: 'sine', vol: 0.14, delay: i * 0.09 })); break;
      case 'buy': T(1046, 0.08, { type: 'square', vol: 0.08 }); T(1568, 0.18, { type: 'square', vol: 0.08, delay: 0.08 }); break;
      case 'error': T(160, 0.18, { type: 'square', vol: 0.1 }); break;
      case 'ui': T(1200, 0.04, { type: 'triangle', vol: 0.08 }); break;
      case 'uiMove': T(800, 0.03, { type: 'triangle', vol: 0.05 }); break;
      case 'regen': N(1.2, { vol: 0.2, freq: 200, type: 'bandpass', q: 3, sweep: 3000 }); T(100, 1.2, { type: 'sine', vol: 0.2, slide: 400 }); break;
      default: break;
    }
  }

  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 50);
  }
  stopMusic() { this.musicOn = false; clearInterval(this.timer); }
  setIntensity(v) { this.intensity = Math.max(0, Math.min(1, v)); }

  schedule() {
    const spb = 60 / (100 + this.intensity * 40) / 4;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      const s = this.step % 16;
      const root = ROOTS[this.bar % ROOTS.length];
      const d = this.nextTime - this.ctx.currentTime;
      const bus = this.musicBus;
      if (s % 4 === 0) this.tone(mtof(root - 12), spb * 3.5, { type: 'sawtooth', vol: 0.12, delay: d, bus });
      if (s % 2 === 0) this.tone(mtof(root + 12 + SCALE[(s * 3 + this.bar) % SCALE.length]), spb * 1.6, { type: 'triangle', vol: 0.05 + this.intensity * 0.03, delay: d, bus });
      if (s === 0) this.tone(mtof(root + 24 + SCALE[this.bar % 4]), spb * 14, { type: 'sine', vol: 0.03, delay: d, bus, attack: 0.4 });
      if (this.intensity > 0.15) {
        if (s % 4 === 0) { this.tone(110, 0.18, { type: 'sine', vol: 0.35, slide: -70, delay: d, bus }); }
        if (s % 8 === 4) this.noise(0.14, { vol: 0.12, freq: 1800, type: 'bandpass', delay: d, bus });
      }
      if (this.intensity > 0.5 && s % 2 === 1) this.noise(0.04, { vol: 0.05, freq: 8000, type: 'highpass', delay: d, bus });
      this.nextTime += spb;
      this.step++;
      if (this.step % 16 === 0) this.bar++;
    }
  }
}
