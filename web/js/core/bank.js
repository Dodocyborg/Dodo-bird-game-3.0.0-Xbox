const HOUR = 3600 * 1000;
const DAY_MS = 24 * HOUR;
const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

export class Bank {
  constructor(save, cfg) {
    this.save = save;
    this.cfg = cfg;
    this.listeners = new Set();
  }
  get s() { return this.save.state; }
  onChange(fn) { this.listeners.add(fn); }
  emit() { this.save.save(); for (const fn of this.listeners) fn(); }

  wallet(cur) { return Math.floor(this.s.wallet[cur] || 0); }
  vault(cur) { return Math.floor(this.s.vault[cur] || 0); }
  treasury(who, cur) { return Math.floor(this.s.treasury[who][cur] || 0); }

  log(type, cur, amount, note, fee = null) {
    this.s.history.unshift({ t: Date.now(), type, cur, amount: Math.floor(amount), note, fee: fee ? fee.total : 0 });
    this.s.history.length = Math.min(this.s.history.length, this.cfg.historyLimit);
  }

  fee(amount) {
    const f = this.cfg.fees;
    const dev = Math.floor(amount * f.dev), company = Math.floor(amount * f.company);
    return { dev, company, total: dev + company };
  }

  collect(cur, fee) {
    const t = this.s.treasury;
    t.dev[cur] = (t.dev[cur] || 0) + fee.dev;
    t.company[cur] = (t.company[cur] || 0) + fee.company;
  }

  earn(cur, amount, note = 'Earned') {
    amount = Math.floor(amount);
    if (amount <= 0) return 0;
    this.s.wallet[cur] = this.wallet(cur) + amount;
    this.log('earn', cur, amount, note);
    this.emit();
    return amount;
  }

  canAfford(cur, amount) { return this.wallet(cur) >= amount; }

  spend(cur, amount, note = 'Purchase') {
    amount = Math.floor(amount);
    if (!this.canAfford(cur, amount)) return false;
    this.s.wallet[cur] = this.wallet(cur) - amount;
    const fee = this.fee(amount);
    this.collect(cur, fee);
    this.log('spend', cur, -amount, note, fee);
    this.emit();
    return true;
  }

  payout(cur, gross, note = 'Sale') {
    const fee = this.fee(gross);
    const net = Math.floor(gross) - fee.total;
    this.s.wallet[cur] = this.wallet(cur) + net;
    this.collect(cur, fee);
    this.log('sale', cur, net, note, fee);
    this.emit();
    return net;
  }

  deposit(cur, amount) {
    amount = Math.min(Math.floor(amount), this.wallet(cur));
    if (amount <= 0) return false;
    this.accrueInterest();
    this.s.wallet[cur] -= amount;
    this.s.vault[cur] = this.vault(cur) + amount;
    this.log('deposit', cur, -amount, 'Deposit to vault');
    this.emit();
    return true;
  }

  withdraw(cur, amount) {
    amount = Math.min(Math.floor(amount), this.vault(cur));
    if (amount <= 0) return false;
    this.accrueInterest();
    this.s.vault[cur] -= amount;
    this.s.wallet[cur] = this.wallet(cur) + amount;
    this.log('withdraw', cur, amount, 'Withdraw to wallet');
    this.emit();
    return true;
  }

  tier() {
    const bal = this.vault('feathers');
    let t = this.cfg.interest.tiers[0];
    for (const tier of this.cfg.interest.tiers) if (bal >= tier.min) t = tier;
    return t;
  }

  hourlyRate() { return this.cfg.interest.ratePerHour + this.tier().bonus; }

  accrueInterest() {
    const now = Date.now();
    const v = this.s.vault;
    if (!v.lastInterest) v.lastInterest = now;
    const elapsed = (now - v.lastInterest) / HOUR;
    const whole = Math.min(Math.floor(elapsed), this.cfg.interest.maxHours);
    if (whole < 1) return 0;
    v.lastInterest = elapsed > this.cfg.interest.maxHours ? now : v.lastInterest + whole * HOUR;
    if (v.feathers < this.cfg.interest.minBalance) { this.save.save(); return 0; }
    const gained = Math.floor(v.feathers * (Math.pow(1 + this.hourlyRate(), whole) - 1));
    if (gained > 0) {
      v.feathers += gained;
      this.log('interest', 'feathers', gained, `Vault interest (${whole}h)`);
      this.emit();
    }
    return gained;
  }

  nextInterestIn() {
    const last = this.s.vault.lastInterest || Date.now();
    return Math.max(0, last + HOUR - Date.now());
  }

  buyBucks(bucks) {
    const base = bucks * this.cfg.exchange.feathersPerBuck;
    const fee = this.fee(base);
    const cost = base + fee.total;
    if (bucks <= 0 || !this.canAfford('feathers', cost)) return false;
    this.s.wallet.feathers -= cost;
    this.s.wallet.bucks = this.wallet('bucks') + bucks;
    this.collect('feathers', fee);
    this.log('exchange', 'bucks', bucks, `Bought with ${cost} Feathers`, fee);
    this.emit();
    return true;
  }

  sellBucks(bucks) {
    if (bucks <= 0 || !this.canAfford('bucks', bucks)) return false;
    const gross = bucks * this.cfg.exchange.buckToFeathers;
    const fee = this.fee(gross);
    const gain = gross - fee.total;
    this.s.wallet.bucks -= bucks;
    this.s.wallet.feathers = this.wallet('feathers') + gain;
    this.collect('feathers', fee);
    this.log('exchange', 'feathers', gain, `Sold ${bucks} Bucks`, fee);
    this.emit();
    return true;
  }

  dailyStatus() {
    const d = this.s.daily;
    const today = dayKey();
    const yesterday = dayKey(Date.now() - DAY_MS);
    const available = d.last !== today;
    const streak = d.last === yesterday || d.last === today ? d.streak : 0;
    const n = this.cfg.daily.length;
    const day = available ? streak % n : (streak - 1 + n) % n;
    return { available, streak, day };
  }

  claimDaily() {
    const st = this.dailyStatus();
    if (!st.available) return null;
    const reward = this.cfg.daily[st.day];
    this.s.daily = { last: dayKey(), streak: st.streak + 1 };
    for (const cur of ['feathers', 'bucks']) {
      if (reward[cur]) { this.s.wallet[cur] = this.wallet(cur) + reward[cur]; this.log('daily', cur, reward[cur], `Daily reward day ${st.day + 1}`); }
    }
    this.emit();
    return reward;
  }
}
