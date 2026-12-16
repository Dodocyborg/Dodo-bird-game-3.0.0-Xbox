import * as THREE from 'three';
import { $, damp, clamp } from '../core/util.js';
import { Save } from '../core/save.js';
import { Bank } from '../core/bank.js';
import { AudioEngine } from '../core/audio.js';
import { Input } from '../core/input.js';
import { GameRenderer } from '../engine/renderer.js';
import { World } from '../world/world.js';
import { SkyCycle } from '../world/sky.js';
import { Player, applySkin } from '../entities/dodo.js';
import { Enemies } from '../entities/enemies.js';
import { Effects } from '../entities/projectiles.js';
import { Hud } from '../ui/hud.js';
import { Menus } from '../ui/menus.js';
import { Store } from '../ui/store.js';
import '../ui/storeViews.js';
import '../ui/bankView.js';
import { Progression } from './progression.js';
import { Combat } from './combat.js';
import { runCommand } from './commands.js';
import { flow } from './gameFlow.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

export class Game {
  constructor(data) {
    this.data = data;
    this.save = new Save(data.bank);
    this.bank = new Bank(this.save, data.bank);
    this.audio = new AudioEngine();
    this.state = 'boot'; this.mode = null;
    this.camYaw = 0; this.camPitch = 0.2; this.camDist = 9; this.aiming = false;
    this.chatOpen = false; this.navBlockUntil = 0;
    this.ray = new THREE.Raycaster();
    this.clock = new THREE.Clock(); this.fpsT = 0; this.fpsN = 0;
  }

  async init(progress) {
    const d = this.data;
    this.gr = new GameRenderer($('game'));
    this.scene = this.gr.scene; this.camera = this.gr.camera;
    this.input = new Input(this.gr.canvas);
    this.sky = new SkyCycle(this.scene, d.config.world);
    this.world = new World(this.scene, d.biomes, d.config.world);
    this.player = new Player(this.scene, d.config.player);
    this.enemies = new Enemies(this.scene, d.enemies);
    this.fx = new Effects(this.scene);
    this.hud = new Hud();
    this.prog = new Progression(d, this.save, this.bank, this.hud, this.audio);
    this.store = new Store(d, this.save, this.bank, this.audio, this.hud, (id) => this.equipSkin(id));
    this.menus = new Menus(this);
    this.combat = new Combat(this);
    $('version').textContent = d.config.version;
    this.equipSkin(this.save.state.skin);
    this.applySettings();
    progress('Generating world');
    await tick();
    while (this.world.update(0, 0, 6) > 0) await tick();
    this.snapPlayerToGround();
    this.bindEvents();
    progress('Compiling shaders');
    this.updateCamera(0.016, false);
    this.gr.render(0.016);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  bindEvents() {
    document.addEventListener('pointerlockchange', () => {
      if (!this.input.locked && this.state === 'playing' && !this.chatOpen) this.pause();
    });
    this.gr.canvas.addEventListener('click', () => { if (this.state === 'playing' && !this.chatOpen) this.input.lock(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
    const chat = $('chat-input');
    chat.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = chat.value.trim();
        this.closeChat();
        if (text.startsWith('/')) runCommand(this, text);
        else if (text) this.hud.chat(`Dodo: ${text}`);
      } else if (e.key === 'Escape') this.closeChat();
    });
  }

  equipSkin(id) {
    const skin = this.data.shop.skins.find((s) => s.id === id) || this.data.shop.skins[0];
    applySkin(this.player.model, skin);
  }

  applySettings() {
    const s = this.save.settings;
    this.gr.apply(s);
    this.audio.setVolumes(s);
    this.input.sensitivity = s.sensitivity;
    this.input.invertY = s.invertY;
    this.world.viewRadius = this.gr.quality.viewRadius;
    this.sky.setShadowSize(this.gr.quality.shadowSize);
    const far = this.world.viewRadius * this.world.size * 0.95;
    this.scene.fog.far = far; this.scene.fog.near = far * 0.3;
    $('fps').classList.toggle('hidden', !s.showFps);
  }

  updateCamera(dt, active) {
    const s = this.save.settings;
    if (active) {
      const look = this.input.look(dt);
      this.camYaw -= look.x;
      this.camPitch = clamp(this.camPitch + look.y, -0.35, 1.1);
      this.aiming = this.input.down('aim');
    } else {
      this.aiming = false;
      if (this.state === 'menu' || this.state === 'title') { this.camYaw += dt * 0.08; this.camPitch = damp(this.camPitch, 0.15, 2, dt); }
    }
    this.camDist = damp(this.camDist, this.aiming ? 4 : active ? 7.5 : 9, 8, dt);
    const shoulder = active ? 1.1 : 0;
    const yaw = this.camYaw, pitch = this.camPitch;
    let d = this.camDist;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const pivot = this.player.position.clone().add(new THREE.Vector3(0, 2.3, 0)).addScaledVector(right, shoulder);
    const back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    if (active) {
      this.ray.set(pivot, back); this.ray.far = d;
      const hit = this.ray.intersectObjects(this.world.occluders(pivot.x, pivot.z), false)[0];
      if (hit) d = Math.max(1.2, hit.distance - 0.4);
    }
    const cam = this.camera.position;
    cam.set(pivot.x + Math.sin(yaw) * Math.cos(pitch) * d, pivot.y + Math.sin(pitch) * d, pivot.z + Math.cos(yaw) * Math.cos(pitch) * d);
    cam.y = Math.max(cam.y, this.world.groundHeight(cam.x, cam.z) + 0.8);
    this.camera.lookAt(pivot);
    const fov = s.fov * (this.aiming ? 0.8 : 1);
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = damp(this.camera.fov, fov, 10, dt); this.camera.updateProjectionMatrix(); }
  }

  loop() {
    requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const input = this.input;
    input.poll();
    if (this.state === 'playing') {
      if (input.pressed('pause')) this.pause();
      else if (input.pressed('chat') && !this.chatOpen) this.openChat();
      else if (input.pressed('regen') && this.mode === 'explore') this.regenerateWorld();
      if (this.state === 'playing') { this.combat.update(dt); this.updateCamera(dt, true); }
    } else {
      if (performance.now() > this.navBlockUntil) this.menus.update(input);
      if (this.state === 'menu' || this.state === 'title') this.player.animate(dt, false, false);
      this.updateCamera(dt, false);
    }
    const p = this.player.position;
    this.world.update(p.x, p.z, 2);
    this.sky.update(dt, p, this.world.dominantBiome(p.x, p.z).tint);
    this.gr.render(dt);
    input.endFrame();
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT > 0.5) { $('fps').textContent = `${Math.round(this.fpsN / this.fpsT)} FPS`; this.fpsN = 0; this.fpsT = 0; }
  }
}

Object.assign(Game.prototype, flow);
