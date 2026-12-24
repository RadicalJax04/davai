// Money: Gene's wallet (cash + the company card), his personal checking account (bank / ATM) and the company's
// operating account (the card charges it). The shop pays Gene a weekly owner's draw into checking (Fri 15:30).
// Every change is a transaction line (shown in the phone's Wallet app). Spending is real: no money, no sale.
export const fmt = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const r2 = (n) => Math.round(n * 100) / 100;

export function makeMoney(G, sec, cfg) {
  const W = sec.wallet ||= { cash: cfg.cash, checking: cfg.checking, company: cfg.company, card: cfg.cardLast4, tx: [], lastDraw: null, stolenCash: 0 };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function log(acct, amount, what, where) {
    W.tx.unshift({ t: G.clock.stamp(), acct, amount: r2(amount), what, where: where || null }); if (W.tx.length > 120) W.tx.length = 120;
    G.bus.emit('places:money', { acct, amount: r2(amount), what, where, wallet: snapshot() }); refreshHud(); G.save.dirty = true;
  }
  const snapshot = () => ({ cash: W.cash, checking: W.checking, company: W.company });
  function refreshHud() { G.hud.setStatus('places-cash', `Cash ${fmt(W.cash)}`); }
  // pay `amount` with 'cash' or 'card'; returns true when paid
  function pay(amount, how, what, where) {
    amount = r2(amount); if (amount <= 0) return true;
    if (how === 'card') { if (W.company < amount) { G.hud.toast('Card declined.', 'bad', 3); return false; } W.company = r2(W.company - amount); log('card', -amount, what, where); return true; }
    if (W.cash < amount) { G.hud.toast(`Not enough cash (${fmt(W.cash)}).`, 'bad', 3); return false; }
    W.cash = r2(W.cash - amount); log('cash', -amount, what, where); return true;
  }
  const api = {
    W, fmt, pay, log, snapshot, refreshHud,
    cash: () => W.cash, checking: () => W.checking, company: () => W.company,
    addCash(n, what, where, stolen = false) { W.cash = r2(W.cash + n); if (stolen) W.stolenCash = r2((W.stolenCash || 0) + n); log('cash', n, what, where); },
    takeCash(n, what, where) { const k = Math.min(W.cash, r2(n)); W.cash = r2(W.cash - k); log('cash', -k, what, where); return k; },
    withdraw(n, where = 'Lakeland Savings Bank') { n = r2(n); if (n <= 0) return false; if (W.checking < n) { G.hud.toast(`Insufficient funds (checking ${fmt(W.checking)}).`, 'bad', 3); return false; } W.checking = r2(W.checking - n); W.cash = r2(W.cash + n); log('checking', -n, 'Withdrawal', where); log('cash', n, 'Withdrawal', where); return true; },
    deposit(n, where = 'Lakeland Savings Bank') { n = r2(n); if (n <= 0 || W.cash < n) { G.hud.toast('Not that much cash on you.', 'bad', 3); return false; } W.cash = r2(W.cash - n); W.checking = r2(W.checking + n); log('cash', -n, 'Deposit', where); log('checking', n, 'Deposit', where); return true; },
    fine(n, what) { n = r2(n); const fromCash = Math.min(W.cash, n); W.cash = r2(W.cash - fromCash); const rest = r2(n - fromCash); W.checking = r2(W.checking - rest); log('cash', -fromCash, what); if (rest) log('checking', -rest, what); },
    // pay buttons for a panel: "Pay $x cash" / "Card ...4417"
    payButtons(amount, cardOk = true) { return `<div class="pl-pay"><button data-pay="cash" ${W.cash < amount ? 'disabled' : ''}>Pay ${fmt(amount)} cash</button>${cardOk ? `<button data-pay="card">Company card ...${esc(W.card)}</button>` : ''}<span class="dim">cash on you ${fmt(W.cash)}</span></div>`; },
    renderApp(el) {
      const rows = W.tx.slice(0, 40).map((t) => `<tr><td class="dim">${esc(t.t.slice(5))}</td><td>${esc(t.what)}${t.where ? `<div class="dim">${esc(t.where)}</div>` : ''}</td><td class="dim">${t.acct}</td><td style="text-align:right;color:${t.amount < 0 ? '#ff9b8a' : '#9be3a4'}">${fmt(t.amount)}</td></tr>`).join('');
      el.innerHTML = `<div class="pl-wallet"><h3>Wallet</h3>
        <div class="pl-cards"><div class="pl-card cash"><small>Cash</small><b>${fmt(W.cash)}</b></div>
        <div class="pl-card co"><small>Company card ...${esc(W.card)}</small><b>${fmt(W.company)}</b><em>FPM operating account</em></div>
        <div class="pl-card ck"><small>Checking (Lakeland Savings)</small><b>${fmt(W.checking)}</b><em>owner's draw ${fmt(cfg.draw)} / week, ${cfg.drawDay} ${cfg.drawTime}</em></div></div>
        <table class="pl-tx">${rows || '<tr><td class="dim">No transactions yet.</td></tr>'}</table></div>`;
    },
  };
  // weekly owner's draw: Friday 15:30 (office close) from the company account into checking
  G.bus.on('clock:minute', ({ t, time, weekday, date }) => {
    if (weekday !== cfg.drawDay || time !== cfg.drawTime || W.lastDraw === date) return;
    if (G.player.seat !== 'P01') return; // only the owner draws
    W.lastDraw = date; W.company = r2(W.company - cfg.draw); W.checking = r2(W.checking + cfg.draw);
    log('company', -cfg.draw, "Owner's draw (weekly)", 'FPM'); log('checking', cfg.draw, "Owner's draw from FPM", 'direct deposit');
    G.hud.toast(`Payday: your weekly draw of ${fmt(cfg.draw)} hit checking.`, 'good', 6);
  });
  refreshHud();
  return api;
}
