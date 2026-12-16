import { $, fmt, escapeHtml } from '../core/util.js';
import { Store } from './store.js';

const RAR = (r) => `<span class="tag r-${r}">${r}</span>`;

Store.prototype.render = function render() {
  const b = this.bank;
  $('wallet').textContent = fmt(b.wallet('feathers'));
  $('wallet-bucks').textContent = fmt(b.wallet('bucks'));
  $('store-tabs').innerHTML = this.shop.tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === this.tab ? 'active' : ''}">${escapeHtml(t.name)}</button>`).join('');
  const views = { skins: this.viewSkins, weapons: this.viewWeapons, perks: this.viewPerks, market: this.viewMarket, bank: this.viewBank };
  const focusedAct = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.act : null;
  $('store-body').innerHTML = views[this.tab].call(this);
  if (focusedAct) { const el = $('store-body').querySelector(`[data-act="${focusedAct}"]`); if (el && el.tagName === 'INPUT') el.focus(); }
};

Store.prototype.swatch = function swatch(s) {
  const bg = s.glow ? `radial-gradient(circle, ${s.glow}55, #0c1020 70%)` : 'radial-gradient(circle, #2a3350, #0c1020 70%)';
  return `<div class="swatch" style="background:${bg}"><div class="bird" style="background:${s.body};--beak:${s.beak};--belly:${s.belly}"><div class="belly"></div></div></div>`;
};

Store.prototype.viewSkins = function viewSkins() {
  return `<div class="items">${this.shop.skins.map((s) => {
    const owned = this.owned.skins.includes(s.id), equipped = this.save.state.skin === s.id;
    const btn = equipped ? `<button class="btn owned" disabled>Equipped</button>` : owned ? `<button class="btn" data-act="equip" data-id="${s.id}">Equip</button>` : `<button class="btn" data-act="buySkin" data-id="${s.id}">Buy</button>`;
    return `<div class="item ${s.rarity}">${RAR(s.rarity)}${this.swatch(s)}<h4>${escapeHtml(s.name)}</h4>${owned ? '<p>Owned</p>' : `<p></p>${this.price(s.currency, s.price)}`}${btn}</div>`;
  }).join('')}</div>`;
};

Store.prototype.viewWeapons = function viewWeapons() {
  return `<div class="items">${this.shop.weapons.map((w) => {
    const def = this.weapons.find((x) => x.id === w.id);
    const owned = this.owned.weapons.includes(w.id);
    return `<div class="item rare"><div class="swatch" style="background:radial-gradient(circle, ${def.color}55, #0c1020 70%)"><div style="width:34px;height:42px;border-radius:50%;background:${def.color};box-shadow:0 0 24px ${def.color}"></div></div>
      <h4>${escapeHtml(def.name)}</h4><p>${escapeHtml(w.desc)}<br>DMG ${def.damage} &middot; ${def.count} egg${def.count > 1 ? 's' : ''} &middot; normally LV ${def.unlockLevel}</p>
      ${owned ? '<button class="btn owned" disabled>Unlocked</button>' : `${this.price(w.currency || 'feathers', w.price)}<button class="btn" data-act="buyWeapon" data-id="${w.id}">Unlock</button>`}</div>`;
  }).join('')}</div>`;
};

Store.prototype.viewPerks = function viewPerks() {
  return `<div class="items">${this.shop.perks.map((p) => {
    const rank = this.owned.perks[p.id] || 0, max = rank >= p.maxRank, cur = p.currency || 'feathers';
    return `<div class="item ${p.maxRank === 1 ? 'legendary' : ''}"><h4>${escapeHtml(p.name)}</h4><p>${escapeHtml(p.desc)}</p>
      <div class="ranks">${Array.from({ length: p.maxRank }, (_, i) => `<i class="${i < rank ? 'on' : ''}"></i>`).join('')}</div>
      ${max ? '<button class="btn owned" disabled>Maxed</button>' : `${this.price(cur, this.perkPrice(p))}<button class="btn" data-act="buyPerk" data-id="${p.id}">Upgrade</button>`}</div>`;
  }).join('')}</div>`;
};

Store.prototype.viewMarket = function viewMarket() {
  const m = this.shop.market;
  const greet = m.greetings[new Date().getDate() % m.greetings.length];
  const ms = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').getTime() + 86400000 - Date.now();
  const deals = this.deals().map((it) => {
    const owned = this.isOwned(it.type, it.id);
    return `<div class="item ${it.rarity}"><span class="deal">-${Math.round(it.disc * 100)}%</span>${RAR(it.type)}<h4>${escapeHtml(it.name)}</h4><p>Daily deal</p>
      ${owned ? '<button class="btn owned" disabled>Owned</button>' : `${this.price(it.cur, it.deal, it.price)}<button class="btn" data-act="buyDeal" data-type="${it.type}" data-id="${it.id}" data-price="${it.deal}">Buy deal</button>`}</div>`;
  }).join('');
  const bundles = m.bundles.map((bu) => `<div class="item epic"><h4>${escapeHtml(bu.name)}</h4><p>${escapeHtml(bu.desc)}</p>${this.bundleUseful(bu) ? `${this.price('feathers', bu.price)}<button class="btn" data-act="buyBundle" data-id="${bu.id}">Buy bundle</button>` : '<button class="btn owned" disabled>Owned</button>'}</div>`).join('');
  const sellable = this.shop.skins.filter((s) => s.price > 0 && this.owned.skins.includes(s.id) && this.save.state.skin !== s.id);
  const sells = sellable.length ? sellable.map((s) => {
    const gross = Math.floor(s.price * m.sellbackRate), fee = this.bank.fee(gross);
    return `<div class="item ${s.rarity}">${this.swatch(s)}<h4>${escapeHtml(s.name)}</h4><p>Fees: ${this.sym(s.currency)} ${fee.total}</p>${this.price(s.currency, gross - fee.total)}<button class="btn" data-act="sellSkin" data-id="${s.id}">Sell</button></div>`;
  }).join('') : '<p class="muted">Buy skins to trade them here. Equipped skins cannot be sold.</p>';
  return `<div class="trader"><div class="avatar">&#128038;</div><div><b>${escapeHtml(m.trader)}</b><p>"${escapeHtml(greet)}"</p></div><div class="reset">New deals in<br><b>${Math.floor(ms / 3600000)}h ${Math.floor((ms % 3600000) / 60000)}m</b></div></div>
    <div class="section-title">Daily deals</div><div class="items">${deals}</div>
    <div class="section-title">Bundles</div><div class="items">${bundles}</div>
    <div class="section-title">Sell to the trader (${Math.round(m.sellbackRate * 100)}% of price, minus fees)</div><div class="items">${sells}</div>`;
};
