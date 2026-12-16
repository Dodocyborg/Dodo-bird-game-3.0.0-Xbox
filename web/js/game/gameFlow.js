import { $, fmt, escapeHtml } from '../core/util.js';

export const flow = {
  onAction(a) {
    switch (a) {
      case 'title': this.state = 'title'; this.menus.reset('title'); break;
      case 'enterMenu': this.toMenu(); this.dailyNotice(); break;
      case 'survival': case 'explore': this.startRun(a); break;
      case 'store': this.store.tab = 'skins'; this.menus.show('store'); break;
      case 'bank': this.store.tab = 'bank'; this.menus.show('store'); break;
      case 'achievements': case 'settings': case 'controls': case 'credits': this.menus.show(a); break;
      case 'support': {
        const url = this.data.config.supportUrl;
        if (url) window.open(url, '_blank', 'noopener');
        else this.hud.toast('Support the Dev', 'Coming soon', 'A tip link has not been set up yet.');
        break;
      }
      case 'resume': this.resume(); break;
      case 'quit': this.quit(); break;
      default: break;
    }
  },

  dailyNotice() {
    const gained = this.bank.accrueInterest();
    if (gained > 0) this.hud.toast('Bank', `Vault interest +${fmt(gained)} Feathers`, 'Your savings grew while you were away.');
    if (this.bank.dailyStatus().available) this.hud.toast('Daily reward', 'Your daily reward is ready', 'Claim it in the Bank.');
  },

  toMenu() {
    this.audio.unlock();
    this.audio.startMusic();
    this.audio.setIntensity(0);
    this.state = 'menu';
    this.hud.show(false);
    this.menus.reset('main-menu');
  },

  startRun(mode) {
    this.mode = mode;
    this.audio.unlock();
    this.audio.startMusic();
    this.combat.startRun(mode);
    this.camYaw = this.player.yaw;
    this.menus.hideAll();
    this.menus.stack = [];
    this.hud.show(true);
    this.state = 'playing';
    this.input.lock();
  },

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    if (this.chatOpen) this.closeChat();
    this.navBlockUntil = performance.now() + 350;
    this.input.unlock();
    const c = this.combat, p = this.prog;
    const rows = [['Mode', this.mode === 'survival' ? 'Survival' : 'Free Roam'], ['Wave', c.wave], ['Score', fmt(p.score)], ['Level', p.level], ['Kills', p.run.kills], ['Feathers this run', fmt(p.coins)], ['Time', this.formatTime(c.runTime)]];
    $('pause-stats').innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
    this.menus.reset('pause');
  },

  resume() {
    this.menus.hideAll();
    this.state = 'playing';
    this.input.lock();
  },

  quit() {
    if (this.state !== 'gameover') this.combat.finishRun();
    this.combat.cleanup();
    this.toMenu();
  },

  gameOver(sum) {
    this.state = 'gameover';
    if (this.chatOpen) this.closeChat();
    this.input.unlock();
    this.audio.setIntensity(0);
    const nb = (f) => (f ? '<span class="new">NEW BEST</span>' : '');
    const rows = [['Score', `${fmt(sum.score)}${nb(sum.newBestScore)}`], ['Wave reached', `${sum.wave}${nb(sum.newBestWave)}`], ['Level', sum.level], ['Kills', sum.kills], ['Best combo', sum.bestCombo], ['Time survived', this.formatTime(sum.time)], ['Feathers earned', `&#10022; ${fmt(sum.feathers)}`], ['Dodo Bucks earned', `D$ ${fmt(sum.bucks)}`]];
    $('go-stats').innerHTML = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
    setTimeout(() => { if (this.state === 'gameover') this.menus.reset('gameover'); }, 1200);
  },

  showUpgrades() {
    this.state = 'upgrade';
    this.input.unlock();
    const cards = this.prog.rollUpgrades(3);
    $('cards').innerHTML = cards.map((u, i) => `<div class="card ${u.rarity}" data-i="${i}"><div class="icon">${u.icon}</div><h4>${escapeHtml(u.name)}</h4><p>${escapeHtml(u.desc)}</p><span class="rarity r-${u.rarity}">${u.rarity}</span></div>`).join('');
    $('cards').querySelectorAll('.card').forEach((el) => el.addEventListener('click', () => {
      this.prog.applyUpgrade(this.player, cards[Number(el.dataset.i)]);
      this.audio.play('buy');
      this.combat.pendingUpgrades--;
      if (this.combat.pendingUpgrades > 0) this.showUpgrades(); else this.resume();
    }));
    this.navBlockUntil = performance.now() + 500;
    this.menus.reset('upgrade');
  },

  openChat() {
    this.chatOpen = true;
    this.input.enabled = false;
    const c = $('chat-input');
    c.classList.remove('hidden'); c.value = ''; c.focus();
  },

  closeChat() {
    const c = $('chat-input');
    c.classList.add('hidden'); c.blur();
    this.chatOpen = false;
    this.input.enabled = true;
    this.input.keys.clear();
    if (this.state === 'playing') this.input.lock();
  },

  regenerateWorld(seed = null) {
    if (seed != null) { this.world.setSeed(seed); this.world.regenerate(false); } else this.world.regenerate(true);
    this.snapPlayerToGround();
    this.world.update(this.player.position.x, this.player.position.z, 14);
    this.audio.play('regen');
    this.gr.shake(0.6);
    this.hud.banner('NEW WORLD', `Seed ${this.world.seed}`);
    this.hud.chat(`World regenerated (seed ${this.world.seed}).`, '#9fd3ff');
    this.prog.stat('worldRegens', 1);
  },

  snapPlayerToGround() {
    const p = this.player.position;
    p.y = Math.max(this.world.groundHeight(p.x, p.z), this.world.waterLevel - 0.6) + 0.1;
    this.player.velocity.set(0, 0, 0);
  },

  formatTime(t) { return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; },
};
