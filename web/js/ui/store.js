import { $, fmt, escapeHtml, mulberry32, hashSeed } from '../core/util.js';

const today = () => new Date().toISOString().slice(0, 10);

export function perkBonuses(save, shop) {
  const out = { maxHealth: 0, damage: 0, speed: 0, coinGain: 0, xpGain: 0, revives: 0 };
  for (const p of shop.perks) out[p.stat] += (save.state.owned.perks[p.id] || 0) * p.perRank;
  return out;
}

export class Store {
  constructor(data, save, bank, audio, hud, onSkin) {
    this.shop = data.shop; this.bankCfg = data.bank; this.weapons = data.weapons;
    this.save = save; this.bank = bank; this.audio = audio; this.hud = hud; this.onSkin = onSkin;
    this.tab = 'skins';
    $('store-body').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) this.act(b.dataset); });
    $('store-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { this.tab = b.dataset.tab; this.audio.play('ui'); this.render(); } });
    bank.onChange(() => { if (!$('store').classList.contains('hidden')) this.render(); });
  }

  get owned() { return this.save.state.owned; }
  sym(cur) { return this.bankCfg.currencies[cur].symbol; }
  price(cur, amt, old) { return `<span class="price ${cur}">${old ? `<s>${fmt(old)}</s>` : ''}${this.sym(cur)} ${fmt(amt)}</span>`; }
  perkPrice(p) { return Math.round(p.basePrice * Math.pow(p.growth, this.owned.perks[p.id] || 0)); }
  weaponName(id) { return (this.weapons.find((w) => w.id === id) || {}).name || id; }

  cycleTab(dir) {
    const ids = this.shop.tabs.map((t) => t.id);
    this.tab = ids[(ids.indexOf(this.tab) + dir + ids.length) % ids.length];
    this.render();
  }

  open(tab) { if (tab) this.tab = tab; this.bank.accrueInterest(); this.render(); }

  deals() {
    const rng = mulberry32(hashSeed('deals', today()));
    const pool = [
      ...this.shop.skins.filter((s) => s.price > 0).map((s) => ({ type: 'skin', id: s.id, name: s.name, price: s.price, cur: s.currency, rarity: s.rarity })),
      ...this.shop.weapons.map((w) => ({ type: 'weapon', id: w.id, name: this.weaponName(w.id), price: w.price, cur: w.currency || 'feathers', rarity: 'rare' })),
    ];
    const out = [];
    const m = this.shop.market;
    while (out.length < m.dealsPerDay && pool.length) {
      const it = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      const disc = Math.round((m.discountMin + rng() * (m.discountMax - m.discountMin)) * 20) / 20;
      out.push({ ...it, disc, deal: Math.round(it.price * (1 - disc)) });
    }
    return out;
  }

  isOwned(type, id) { return type === 'skin' ? this.owned.skins.includes(id) : this.owned.weapons.includes(id); }

  bundleUseful(bu) {
    return bu.grants.some((g) => (g.type === 'perk' ? (this.owned.perks[g.id] || 0) < this.shop.perks.find((p) => p.id === g.id).maxRank : !this.isOwned(g.type, g.id)));
  }

  grant(type, id) {
    if (type === 'skin' && !this.owned.skins.includes(id)) this.owned.skins.push(id);
    if (type === 'weapon' && !this.owned.weapons.includes(id)) this.owned.weapons.push(id);
    if (type === 'perk') { const p = this.shop.perks.find((x) => x.id === id); this.owned.perks[id] = Math.min(p.maxRank, (this.owned.perks[id] || 0) + 1); }
  }

  buy(cur, amt, note, after) {
    if (!this.bank.spend(cur, amt, note)) { this.audio.play('error'); this.hud.toast('Not enough funds', `Need ${this.sym(cur)} ${fmt(amt)}`, 'Earn more by playing or visit the Bank.'); return; }
    after();
    this.audio.play('buy');
    this.save.save();
    this.render();
  }

  act(d) {
    const amtInput = $('bank-amt');
    const amt = amtInput ? Math.max(0, Math.floor(Number(amtInput.value) || 0)) : 0;
    const b = this.bank;
    switch (d.act) {
      case 'buySkin': { const s = this.shop.skins.find((x) => x.id === d.id); this.buy(s.currency, s.price, `Skin: ${s.name}`, () => this.grant('skin', s.id)); break; }
      case 'equip': this.save.state.skin = d.id; this.save.save(); this.onSkin(d.id); this.audio.play('ui'); this.render(); break;
      case 'sellSkin': {
        const s = this.shop.skins.find((x) => x.id === d.id);
        this.owned.skins = this.owned.skins.filter((x) => x !== s.id);
        const net = b.payout(s.currency, Math.floor(s.price * this.shop.market.sellbackRate), `Sold skin: ${s.name}`);
        this.hud.toast('Marketplace', `Sold ${s.name}`, `Received ${this.sym(s.currency)} ${fmt(net)} after fees`);
        this.audio.play('coin');
        break;
      }
      case 'buyWeapon': { const w = this.shop.weapons.find((x) => x.id === d.id); this.buy(w.currency || 'feathers', w.price, `Weapon: ${this.weaponName(w.id)}`, () => this.grant('weapon', w.id)); break; }
      case 'buyPerk': { const p = this.shop.perks.find((x) => x.id === d.id); this.buy(p.currency || 'feathers', this.perkPrice(p), `Perk: ${p.name}`, () => this.grant('perk', p.id)); break; }
      case 'buyDeal': {
        const it = this.deals().find((x) => x.id === d.id && x.type === d.type);
        if (!it || it.deal !== Number(d.price)) { this.hud.toast('Marketplace', 'Deal expired', 'New daily deals are in.'); this.render(); break; }
        this.buy(it.cur, it.deal, `Deal: ${it.name}`, () => this.grant(it.type, it.id)); break; }
      case 'buyBundle': {
        const bu = this.shop.market.bundles.find((x) => x.id === d.id);
        if (!this.bundleUseful(bu)) { this.audio.play('error'); break; }
        this.buy('feathers', bu.price, `Bundle: ${bu.name}`, () => bu.grants.forEach((g) => this.grant(g.type, g.id))); break; }
      case 'deposit': if (!b.deposit(d.cur, d.all ? b.wallet(d.cur) : amt)) this.audio.play('error'); else this.audio.play('coin'); break;
      case 'withdraw': if (!b.withdraw(d.cur, d.all ? b.vault(d.cur) : amt)) this.audio.play('error'); else this.audio.play('coin'); break;
      case 'buyBucks': if (!b.buyBucks(Number(d.n))) this.audio.play('error'); else this.audio.play('buy'); break;
      case 'sellBucks': if (!b.sellBucks(Number(d.n))) this.audio.play('error'); else this.audio.play('coin'); break;
      case 'daily': { const r = b.claimDaily(); if (r) { this.audio.play('achievement'); this.hud.toast('Daily reward', 'Reward claimed!', [r.feathers && `${this.sym('feathers')} ${r.feathers}`, r.bucks && `D$ ${r.bucks}`].filter(Boolean).join('  ')); } break; }
      default: break;
    }
  }
}
