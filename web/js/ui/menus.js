import { $, fmt, escapeHtml } from '../core/util.js';
import { DEFAULT_SETTINGS } from '../core/save.js';

const SETTINGS = [
  { key: 'master', label: 'Master volume', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: 'music', label: 'Music volume', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: 'sfx', label: 'Effects volume', type: 'range', min: 0, max: 1, step: 0.05 },
  { key: 'sensitivity', label: 'Look sensitivity', type: 'range', min: 0.2, max: 3, step: 0.1 },
  { key: 'invertY', label: 'Invert Y axis', type: 'check' },
  { key: 'fov', label: 'Field of view', type: 'range', min: 55, max: 100, step: 1 },
  { key: 'quality', label: 'Graphics quality', type: 'select', options: ['low', 'medium', 'high', 'ultra'] },
  { key: 'bloom', label: 'Bloom / glow', type: 'check' },
  { key: 'shake', label: 'Screen shake', type: 'check' },
  { key: 'damageNumbers', label: 'Damage numbers', type: 'check' },
  { key: 'showFps', label: 'Show FPS', type: 'check' },
];

const KB = [['Move', 'W A S D'], ['Look / aim', 'Mouse'], ['Shoot', 'Left click / F'], ['Aim (zoom)', 'Right click'], ['Jump / flap', 'Space (x2)'], ['Glide', 'Hold Space'], ['Sprint', 'Shift'], ['Dash', 'Q'], ['Ground pound', 'E'], ['Weapons', '1-4 / Wheel'], ['Chat / commands', 'Enter'], ['Pause', 'Esc / P']];
const PAD = [['Move', 'Left stick'], ['Look / aim', 'Right stick'], ['Shoot', 'RT'], ['Aim (zoom)', 'LT'], ['Jump / flap', 'A (x2)'], ['Sprint', 'L3'], ['Dash', 'B'], ['Ground pound', 'X'], ['Weapons', 'LB / RB / Y'], ['New world', 'View'], ['Pause', 'Menu'], ['Menus', 'D-pad + A / B']];

export class Menus {
  constructor(game) {
    this.game = game;
    this.stack = [];
    this.current = 'boot';
    this.focus = 0;
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-action]');
      if (a && !a.closest('.hidden')) { game.audio.play('ui'); game.onAction(a.dataset.action); return; }
      if (e.target.closest('[data-back]')) { game.audio.play('ui'); this.back(); }
    });
    document.addEventListener('mouseover', (e) => {
      const b = e.target.closest('.screen:not(.hidden) button, .screen:not(.hidden) .card');
      if (b) { const list = this.focusables(); const i = list.indexOf(b); if (i >= 0 && i !== this.focus) { this.focus = i; this.applyFocus(false); game.audio.play('uiMove'); } }
    });
    $('settings-form').addEventListener('input', (e) => this.onSetting(e.target));
    $('kb-table').innerHTML = KB.map(([a, k]) => `<tr><td>${a}</td><td><kbd>${k}</kbd></td></tr>`).join('');
    $('pad-table').innerHTML = PAD.map(([a, k]) => `<tr><td>${a}</td><td><kbd>${k}</kbd></td></tr>`).join('');
  }

  blurActive() { const a = document.activeElement; if (a && a !== document.body) a.blur(); }

  hideAll() {
    this.blurActive(); document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden')); this.current = null; }

  show(id, push = true) {
    this.blurActive();
    if (push && this.current && this.current !== id && !['boot', 'title'].includes(this.current)) this.stack.push(this.current);
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('hidden', s.id !== id));
    this.current = id;
    this.focus = 0;
    const render = { settings: () => this.renderSettings(), achievements: () => this.renderAchievements(), 'main-menu': () => this.renderProfile(), store: () => this.game.store.open() };
    if (render[id]) render[id]();
    this.applyFocus(false);
  }

  reset(id) { this.stack = []; this.show(id, false); }

  back() {
    if (this.current === 'pause') return this.game.resume();
    if (['main-menu', 'title', 'boot', 'upgrade', null].includes(this.current)) return;
    const prev = this.stack.pop() || 'main-menu';
    this.show(prev, false);
  }

  focusables() {
    const s = this.current && $(this.current);
    if (!s) return [];
    return [...s.querySelectorAll('button, .card, input, select')].filter((el) => el.offsetParent !== null);
  }

  applyFocus(scroll = true) {
    const list = this.focusables();
    list.forEach((el, i) => el.classList.toggle('focus', i === this.focus));
    const el = list[this.focus];
    if (el && scroll && this.game.input.lastDevice === 'pad') { el.scrollIntoView({ block: 'nearest' }); if (el.tagName === 'INPUT' || el.tagName === 'SELECT') el.focus(); }
  }

  update(input) {
    if (this.current === 'title') { if (input.anyPressed) this.game.onAction('enterMenu'); return; }
    if (!this.current || this.current === 'boot') return;
    const nav = input.nav();
    if (!nav) return;
    const list = this.focusables();
    const el = list[this.focus];
    if (nav === 'back') { this.game.audio.play('ui'); return this.back(); }
    if ((nav === 'tabPrev' || nav === 'tabNext') && this.current === 'store') { this.game.store.cycleTab(nav === 'tabNext' ? 1 : -1); this.game.audio.play('uiMove'); this.focus = 0; return this.applyFocus(); }
    if ((nav === 'left' || nav === 'right') && el && el.type === 'range') {
      el.value = Number(el.value) + Number(el.step) * (nav === 'right' ? 1 : -1);
      return this.onSetting(el);
    }
    if (el && el.tagName === 'SELECT' && (nav === 'left' || nav === 'right' || nav === 'accept')) {
      const n = el.options.length;
      el.selectedIndex = (el.selectedIndex + (nav === 'left' ? -1 : 1) + n) % n;
      return this.onSetting(el);
    }
    if (nav === 'accept' && el) {
      if (el.type === 'checkbox') { el.checked = !el.checked; return this.onSetting(el); }
      if (el.disabled) return;
      el.click();
      return this.applyFocus(false);
    }
    const delta = nav === 'up' || nav === 'left' ? -1 : nav === 'down' || nav === 'right' ? 1 : 0;
    if (delta && list.length) { this.focus = (this.focus + delta + list.length) % list.length; this.applyFocus(); this.game.audio.play('uiMove'); }
  }

  renderSettings() {
    const s = this.game.save.settings;
    $('settings-form').innerHTML = SETTINGS.map((o) => {
      let input;
      if (o.type === 'range') input = `<input type="range" name="${o.key}" min="${o.min}" max="${o.max}" step="${o.step}" value="${s[o.key]}">`;
      else if (o.type === 'check') input = `<input type="checkbox" name="${o.key}" ${s[o.key] ? 'checked' : ''}>`;
      else input = `<select name="${o.key}">${o.options.map((v) => `<option value="${v}" ${s[o.key] === v ? 'selected' : ''}>${v[0].toUpperCase() + v.slice(1)}</option>`).join('')}</select>`;
      return `<label>${o.label}</label>${input}`;
    }).join('') + `<label>Defaults</label><button type="button" class="btn" id="reset-settings">Reset settings</button>`;
    $('reset-settings').onclick = () => { Object.assign(s, DEFAULT_SETTINGS); this.game.save.save(); this.game.applySettings(); this.renderSettings(); };
  }

  onSetting(el) {
    const o = SETTINGS.find((x) => x.key === el.name);
    if (!o) return;
    const s = this.game.save.settings;
    s[o.key] = o.type === 'check' ? el.checked : o.type === 'range' ? Number(el.value) : el.value;
    this.game.save.save();
    this.game.applySettings();
  }

  renderAchievements() {
    const done = this.game.save.state.achievements;
    const list = this.game.data.achievements;
    $('ach-count').textContent = `${Object.keys(done).length} / ${list.length}`;
    $('ach-list').innerHTML = list.map((a) => {
      const p = this.game.prog.progressOf(a);
      return `<div class="ach ${done[a.id] ? 'done' : ''}"><i>&#9733;</i><div><b>${escapeHtml(a.name)}</b><p>${escapeHtml(a.desc)}</p><div class="prog"><div style="width:${p * 100}%"></div></div></div></div>`;
    }).join('');
  }

  renderProfile() {
    const st = this.game.save.stats, b = this.game.bank;
    $('profile-card').innerHTML = `<span>Best wave</span><b>${st.bestWave}</b><span>Best score</span><b>${fmt(st.bestScore)}</b>
      <span>Total kills</span><b>${fmt(st.kills)}</b><span>Achievements</span><b>${Object.keys(this.game.save.state.achievements).length}/${this.game.data.achievements.length}</b>
      <span>Feathers</span><b>&#10022; ${fmt(b.wallet('feathers') + b.vault('feathers'))}</b><span>Dodo Bucks</span><b style="color:var(--green)">D$ ${fmt(b.wallet('bucks') + b.vault('bucks'))}</b>`;
  }
}
