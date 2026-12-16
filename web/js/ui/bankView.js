import { fmt, escapeHtml } from '../core/util.js';
import { Store } from './store.js';

Store.prototype.viewBank = function viewBank() {
  const b = this.bank, cfg = this.bankCfg, ex = cfg.exchange, fees = cfg.fees;
  const tier = b.tier();
  const next = b.nextInterestIn();
  const daily = b.dailyStatus();
  const cur = (c) => `<span style="color:${cfg.currencies[c].color}">${cfg.currencies[c].symbol}</span>`;
  const days = cfg.daily.map((r, i) => {
    const claimed = daily.available ? i < daily.day : i <= daily.day;
    const isToday = daily.available && i === daily.day;
    return `<div class="${claimed ? 'claimed' : ''} ${isToday ? 'today' : ''}"><b>DAY ${i + 1}</b>${cur('feathers')} ${r.feathers}${r.bucks ? `<br>${cur('bucks')} ${r.bucks}` : ''}</div>`;
  }).join('');
  const hist = this.save.state.history.slice(0, 40).map((h) => {
    const d = new Date(h.t);
    return `<div><time>${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</time><span>${escapeHtml(h.note)}${h.fee ? ` <small class="muted">(fee ${h.fee})</small>` : ''}</span><span class="${h.amount >= 0 ? 'pos' : 'neg'}">${h.amount >= 0 ? '+' : ''}${fmt(h.amount)} ${cfg.currencies[h.cur].symbol}</span></div>`;
  }).join('') || '<p class="muted">No transactions yet.</p>';

  return `<div class="bank-grid">
    <div class="bank-card"><h3>${escapeHtml(cfg.bankName)}</h3>
      <div class="bank-bal"><span></span><span class="h">Wallet</span><span class="h">Vault</span>
        <span>${cur('feathers')} Feathers</span><b>${fmt(b.wallet('feathers'))}</b><b>${fmt(b.vault('feathers'))}</b>
        <span>${cur('bucks')} Bucks</span><b>${fmt(b.wallet('bucks'))}</b><b>${fmt(b.vault('bucks'))}</b></div>
      <div class="bank-actions"><input id="bank-amt" data-act="amount" type="number" min="0" step="10" value="100" />
        <button class="btn" data-act="deposit" data-cur="feathers">Deposit ${cur('feathers')}</button><button class="btn" data-act="withdraw" data-cur="feathers">Withdraw ${cur('feathers')}</button></div>
      <div class="bank-actions"><button class="btn" data-act="deposit" data-cur="feathers" data-all="1">Deposit all ${cur('feathers')}</button><button class="btn" data-act="withdraw" data-cur="feathers" data-all="1">Withdraw all ${cur('feathers')}</button></div>
      <div class="bank-actions"><button class="btn" data-act="deposit" data-cur="bucks">Deposit ${cur('bucks')}</button><button class="btn" data-act="withdraw" data-cur="bucks">Withdraw ${cur('bucks')}</button></div>
      <p class="bank-note"><b>${escapeHtml(tier.name)}</b> &middot; Vault Feathers earn <b>${(b.hourlyRate() * 100).toFixed(2)}% per hour</b> (compounding, up to ${cfg.interest.maxHours}h while away, min balance ${fmt(cfg.interest.minBalance)}). Next payout in ${Math.ceil(next / 60000)} min.<br>Tiers: ${cfg.interest.tiers.map((t) => `${escapeHtml(t.name)} (${fmt(t.min)}+)`).join(' &middot; ')}</p>
    </div>
    <div class="bank-card"><h3>Currency exchange</h3>
      <p class="bank-note">Buy: ${cur('feathers')} ${ex.feathersPerBuck} = ${cur('bucks')} 1 &nbsp;&middot;&nbsp; Sell: ${cur('bucks')} 1 = ${cur('feathers')} ${ex.buckToFeathers}<br>Every exchange pays ${Math.round(fees.dev * 100)}% ${escapeHtml(fees.devLabel)} + ${Math.round(fees.company * 100)}% ${escapeHtml(fees.companyLabel)}.</p>
      <div class="bank-actions"><button class="btn" data-act="buyBucks" data-n="1">Buy 1 ${cur('bucks')}</button><button class="btn" data-act="buyBucks" data-n="10">Buy 10 ${cur('bucks')}</button>
        <button class="btn" data-act="sellBucks" data-n="1">Sell 1 ${cur('bucks')}</button><button class="btn" data-act="sellBucks" data-n="10">Sell 10 ${cur('bucks')}</button></div>
      <h3 style="margin-top:18px">Daily login rewards <small class="muted">streak ${daily.streak}</small></h3>
      <div class="daily">${days}</div>
      <div class="bank-actions"><button class="btn" data-act="daily" ${daily.available ? '' : 'disabled'}>${daily.available ? 'Claim today\'s reward' : 'Come back tomorrow'}</button></div>
    </div>
    <div class="bank-card"><h3>Fees &amp; treasury</h3>
      <p class="bank-note">Every purchase, sale and exchange sends ${Math.round(fees.dev * 100)}% to the ${escapeHtml(fees.devLabel)} and ${Math.round(fees.company * 100)}% to the ${escapeHtml(fees.companyLabel)} account.</p>
      <div class="bank-bal"><span></span><span class="h">${escapeHtml(fees.devLabel)}</span><span class="h">${escapeHtml(fees.companyLabel)}</span>
        <span>${cur('feathers')} Feathers</span><b>${fmt(b.treasury('dev', 'feathers'))}</b><b>${fmt(b.treasury('company', 'feathers'))}</b>
        <span>${cur('bucks')} Bucks</span><b>${fmt(b.treasury('dev', 'bucks'))}</b><b>${fmt(b.treasury('company', 'bucks'))}</b></div>
    </div>
    <div class="bank-card"><h3>Transaction history</h3><div class="history">${hist}</div></div>
  </div>
  <p class="disclaimer">All currency in Dodo Bird 3D is play money. It cannot be bought with or exchanged for real money.</p>`;
};
