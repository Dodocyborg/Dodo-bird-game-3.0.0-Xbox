const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const DEAD = 0.18;
const dz = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

const ACTIONS = {
  jump: { keys: ['Space'], pad: [PAD.A] },
  fire: { mouse: [0], keys: ['KeyF'], pad: [PAD.RT] },
  aim: { mouse: [2], pad: [PAD.LT] },
  sprint: { keys: ['ShiftLeft', 'ShiftRight'], pad: [PAD.LS] },
  dash: { keys: ['KeyQ'], pad: [PAD.B] },
  pound: { keys: ['KeyE', 'KeyC'], pad: [PAD.X] },
  nextWeapon: { pad: [PAD.RB, PAD.Y] },
  prevWeapon: { pad: [PAD.LB] },
  pause: { keys: ['Escape', 'KeyP'], pad: [PAD.START] },
  chat: { keys: ['Enter', 'Slash'] },
  regen: { pad: [PAD.BACK] },
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.keysPressed = new Set();
    this.mouse = new Set();
    this.mousePressed = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.pad = null; this.padPrev = []; this.padNow = [];
    this.enabled = true;
    this.sensitivity = 1; this.invertY = false;
    this.lastDevice = 'kb';
    this.anyPressed = false;

    addEventListener('keydown', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.target && e.target.tagName === 'SELECT' && e.code !== 'Escape') return;
      if (['Enter', 'NumpadEnter', 'Space'].includes(e.code) && e.target !== document.body && e.target.tagName !== 'CANVAS') return;
      if (!this.keys.has(e.code)) this.keysPressed.add(e.code);
      this.keys.add(e.code);
      this.lastDevice = 'kb'; this.anyPressed = true;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.clear(); });
    canvas.addEventListener('mousedown', (e) => { this.mouse.add(e.button); this.mousePressed.add(e.button); this.lastDevice = 'kb'; });
    addEventListener('mouseup', (e) => this.mouse.delete(e.button));
    addEventListener('mousedown', () => { this.anyPressed = true; });
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) { this.mdx += e.movementX; this.mdy += e.movementY; }
    });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get locked() { return document.pointerLockElement === this.canvas; }
  lock() { if (!this.locked && this.canvas.requestPointerLock) { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } }
  unlock() { if (this.locked) document.exitPointerLock(); }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    this.padPrev = this.padNow;
    this.padNow = this.pad ? this.pad.buttons.map((b) => b.pressed || b.value > 0.5) : [];
    if (this.pad) {
      const moved = this.pad.axes.some((a) => Math.abs(a) > 0.4);
      if (this.padNow.some(Boolean) || moved) this.lastDevice = 'pad';
      if (this.padNow.some((b, i) => b && !this.padPrev[i])) this.anyPressed = true;
    }
  }

  endFrame() {
    this.keysPressed.clear(); this.mousePressed.clear();
    this.mdx = 0; this.mdy = 0; this.wheel = 0; this.anyPressed = false;
  }

  padDown(i) { return !!this.padNow[i]; }
  padHit(i) { return !!this.padNow[i] && !this.padPrev[i]; }

  down(action) {
    const a = ACTIONS[action];
    if (!a || !this.enabled) return false;
    return (a.keys || []).some((k) => this.keys.has(k)) || (a.mouse || []).some((m) => this.mouse.has(m)) || (a.pad || []).some((p) => this.padDown(p));
  }

  pressed(action) {
    const a = ACTIONS[action];
    if (!a) return false;
    if (!this.enabled && action !== 'pause') return false;
    return (a.keys || []).some((k) => this.keysPressed.has(k)) || (a.mouse || []).some((m) => this.mousePressed.has(m)) || (a.pad || []).some((p) => this.padHit(p));
  }

  weaponSlotPressed() {
    for (let i = 1; i <= 4; i++) if (this.keysPressed.has('Digit' + i)) return i - 1;
    return -1;
  }

  move() {
    let x = 0, z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.pad) { x += dz(this.pad.axes[0] || 0); z += dz(this.pad.axes[1] || 0); }
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x: this.enabled ? x : 0, z: this.enabled ? z : 0 };
  }

  look(dt) {
    let x = this.mdx * 0.0022, y = this.mdy * 0.0022;
    if (this.pad) { x += dz(this.pad.axes[2] || 0) * 2.8 * dt; y += dz(this.pad.axes[3] || 0) * 2.2 * dt; }
    x *= this.sensitivity; y *= this.sensitivity * (this.invertY ? -1 : 1);
    return this.enabled ? { x, y } : { x: 0, y: 0 };
  }

  nav() {
    const k = this.keysPressed;
    const ax = this.pad ? this.pad.axes[1] || 0 : 0;
    const axh = this.pad ? this.pad.axes[0] || 0 : 0;
    const prevAx = this._prevAx || 0, prevAxh = this._prevAxh || 0;
    this._prevAx = ax; this._prevAxh = axh;
    if (k.has('ArrowUp') || k.has('KeyW') || this.padHit(PAD.UP) || (ax < -0.6 && prevAx >= -0.6)) return 'up';
    if (k.has('ArrowDown') || k.has('KeyS') || this.padHit(PAD.DOWN) || (ax > 0.6 && prevAx <= 0.6)) return 'down';
    if (k.has('ArrowLeft') || this.padHit(PAD.LEFT) || (axh < -0.6 && prevAxh >= -0.6)) return 'left';
    if (k.has('ArrowRight') || this.padHit(PAD.RIGHT) || (axh > 0.6 && prevAxh <= 0.6)) return 'right';
    if (this.padHit(PAD.A) || k.has('Enter') || k.has('NumpadEnter') || k.has('Space')) return 'accept';
    if (this.padHit(PAD.B) || k.has('Escape') || k.has('Backspace')) return 'back';
    if (this.padHit(PAD.LB)) return 'tabPrev';
    if (this.padHit(PAD.RB)) return 'tabNext';
    return null;
  }

  rumble(strong = 0.5, weak = 0.5, ms = 120) {
    const act = this.pad && this.pad.vibrationActuator;
    if (act && act.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
  }
}
