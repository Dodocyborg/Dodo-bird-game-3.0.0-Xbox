import { $, fmt, escapeHtml } from '../core/util.js';

export class Hud {
  constructor() {
    this.el = $('hud');
    this.map = $('minimap').getContext('2d');
    this.mapBg = document.createElement('canvas');
    this.mapBg.width = this.mapBg.height = 180;
    this.mapT = 99;
    this.bannerTimer = null;
    this.cache = {};
  }

  show(on) { this.el.classList.toggle('hidden', !on); }

  set(id, prop, value) {
    const key = id + prop;
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    const el = $(id);
    if (prop === 'text') el.textContent = value;
    else if (prop === 'width') el.style.width = value;
    else if (prop === 'height') el.style.height = value;
  }

  setHealth(h, max) {
    this.set('hp-fill', 'width', `${(h / max) * 100}%`);
    this.set('hp-text', 'text', `${Math.ceil(h)} / ${Math.ceil(max)}`);
  }
  setXp(frac, level) { this.set('xp-fill', 'width', `${frac * 100}%`); this.set('hud-level', 'text', String(level)); }
  setScore(score) { this.set('hud-score', 'text', fmt(score)); }
  setCoins(n) { this.set('hud-coins', 'text', fmt(n)); }
  setWave(text, objective) { this.set('hud-wave', 'text', text); this.set('hud-objective', 'text', objective); }
  setBiome(name) { this.set('hud-biome', 'text', name); }
  setTime(label) { this.set('hud-time', 'text', label); }

  setCombo(count, mult, frac) {
    $('combo').classList.toggle('hidden', count < 2);
    if (count < 2) return;
    if (this.cache.combo !== count) { this.cache.combo = count; const c = $('combo'); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; }
    this.set('combo-count', 'text', String(count));
    this.set('combo-mult', 'text', `x${mult.toFixed(1)}`);
    $('combo-fill').style.width = `${frac * 100}%`;
  }

  setAbilities(dashFrac, poundFrac, padMode) {
    $('ab-dash').querySelector('.cd').style.height = `${dashFrac * 100}%`;
    $('ab-pound').querySelector('.cd').style.height = `${poundFrac * 100}%`;
    const mode = padMode ? 'pad' : 'kb';
    if (this.cache.abMode !== mode) {
      this.cache.abMode = mode;
      $('ab-dash').querySelector('b').textContent = padMode ? 'B' : 'Q';
      $('ab-pound').querySelector('b').textContent = padMode ? 'X' : 'E';
    }
  }

  setWeapons(weapons, active, isUnlocked) {
    const key = weapons.map((w, i) => `${w.id}${isUnlocked(w) ? 1 : 0}${i === active ? 'a' : ''}`).join();
    if (this.cache.weapons === key) return;
    this.cache.weapons = key;
    $('weapons').innerHTML = weapons.map((w, i) => `<div class="weapon ${i === active ? 'active' : ''} ${isUnlocked(w) ? '' : 'locked'}"><kbd>${i + 1}</kbd><i style="background:${w.color};box-shadow:0 0 10px ${w.color}"></i>${isUnlocked(w) ? escapeHtml(w.name) : `LV ${w.unlockLevel}`}</div>`).join('');
  }

  setBoss(e) {
    $('boss-bar').classList.toggle('hidden', !e);
    if (!e) return;
    this.set('boss-name', 'text', e.def.name.toUpperCase());
    this.set('boss-fill', 'width', `${Math.max(0, e.hp / e.maxHp) * 100}%`);
  }

  banner(title, sub = '', ms = 2200) {
    $('banner-title').textContent = title;
    $('banner-sub').textContent = sub;
    $('banner').classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => $('banner').classList.remove('show'), ms);
  }

  feed(text, color = '#fff') {
    const d = document.createElement('div');
    d.textContent = text; d.style.color = color;
    const f = $('feed');
    f.prepend(d);
    while (f.children.length > 6) f.lastChild.remove();
    setTimeout(() => d.remove(), 3000);
  }

  damageNumber(pos, amount, crit, camera) {
    const v = pos.clone().project(camera);
    if (v.z > 1) return;
    const d = document.createElement('div');
    d.className = 'dmg' + (crit ? ' crit' : '');
    d.textContent = Math.max(1, Math.round(amount * 10));
    d.style.left = `${(v.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 30}px`;
    d.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    $('dmg-layer').appendChild(d);
    setTimeout(() => d.remove(), 800);
  }

  hitmarker(crit) {
    const h = $('hitmarker');
    h.classList.toggle('crit', !!crit);
    h.classList.add('on');
    clearTimeout(this.hmTimer);
    this.hmTimer = setTimeout(() => h.classList.remove('on'), 60);
  }

  hurt() {
    const f = $('hurt-flash');
    f.classList.add('on');
    clearTimeout(this.hurtTimer);
    this.hurtTimer = setTimeout(() => f.classList.remove('on'), 80);
  }

  toast(small, title, desc = '') {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<small>${escapeHtml(small)}</small><b>${escapeHtml(title)}</b>${desc ? `<p>${escapeHtml(desc)}</p>` : ''}`;
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 5200);
  }

  chat(text, color) {
    const d = document.createElement('div');
    d.textContent = text;
    if (color) d.style.color = color;
    const log = $('chat-log');
    log.appendChild(d);
    while (log.children.length > 8) log.firstChild.remove();
    setTimeout(() => d.remove(), 8000);
  }

  minimap(dt, player, camYaw, enemies, pickups, world) {
    const R = 90, scale = 0.6, ctx = this.map;
    this.mapT += dt;
    const px = player.position.x, pz = player.position.z;
    if (this.mapT > 0.6) {
      this.mapT = 0;
      this.mapCenter = { x: px, z: pz };
      const b = this.mapBg.getContext('2d');
      const cell = 6;
      for (let y = 0; y < 180; y += cell) for (let x = 0; x < 180; x += cell) {
        const wx = px + (x - R) / scale, wz = pz + (y - R) / scale;
        const h = world.groundHeight(wx, wz);
        b.fillStyle = h < world.waterLevel ? '#1f5f9a' : world.dominantBiome(wx, wz).map;
        b.fillRect(x, y, cell, cell);
      }
    }
    ctx.save();
    ctx.clearRect(0, 0, 180, 180);
    ctx.beginPath(); ctx.arc(R, R, R, 0, Math.PI * 2); ctx.clip();
    const off = this.mapCenter || { x: px, z: pz };
    ctx.globalAlpha = 0.85;
    ctx.drawImage(this.mapBg, (off.x - px) * scale, (off.z - pz) * scale);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 0, 180, 180);
    for (const pk of pickups) {
      const x = R + (pk.mesh.position.x - px) * scale, y = R + (pk.mesh.position.z - pz) * scale;
      ctx.fillStyle = pk.kind === 'health' ? '#ff5a7a' : pk.kind === 'coin' ? '#ffcc4d' : '#3ee6ff';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    for (const e of enemies) {
      let x = (e.pos.x - px) * scale, y = (e.pos.z - pz) * scale;
      const d = Math.hypot(x, y);
      if (d > R - 6) { x *= (R - 6) / d; y *= (R - 6) / d; }
      ctx.fillStyle = e.def.color;
      ctx.beginPath(); ctx.arc(R + x, R + y, e.type === 'boss' ? 6 : 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.translate(R, R);
    ctx.rotate(-camYaw);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 60, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6); ctx.fill();
    ctx.fillStyle = '#ffcc4d';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.stroke();
  }
}
