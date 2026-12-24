// HUD (crosshair, mode, hotbar, prompts, clock, toasts, health, name tags, speech bubbles, F3 stats) and the menus/panels
// (main menu, pause + settings, inventory grid, phone). CONTRACTS.md section 9.
import * as THREE from 'three';

export const lockPointer = (G) => { try { const p = G.renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* headless */ } };
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (d) => (!d ? '' : /^(https?:|\/|\.|data:)/.test(d.icon || '') ? `<img src="${esc(d.icon)}" alt="">` : `<span class="ico">${esc(d.icon || '?')}</span>`);

export class Hud {
  constructor(G) {
    this.G = G; this.el = $('#hud'); this.statusMap = new Map(); this.bubbles = new Map();
    this.el.innerHTML = `
      <div id="cross"></div><div id="prompt" hidden></div><div id="nametag" hidden></div>
      <div id="modeBox"><span id="modeName">WORK</span><kbd>;</kbd></div>
      <div id="clockBox"><div id="clockTime">06:00</div><div id="clockDate">Mon 4 Jan 2027</div><div id="clockSpeed"></div></div>
      <div id="status"></div>
      <div id="healthBox"><div id="healthBar"><i></i></div></div>
      <div id="hotbar"></div><div id="heldName"></div>
      <div id="toasts"></div><div id="flash"></div><pre id="stats" hidden></pre>`;
    this.hotbar(); G.bus.on('inventory:changed', () => this.hotbar()); G.bus.on('inventory:select', () => this.hotbar());
  }
  mode(m) { const b = $('#modeBox'); b.className = m; $('#modeName').textContent = m === 'work' ? 'WORK' : 'HUMAN'; }
  hotbar() {
    const inv = this.G.inventory; const h = $('#hotbar'); h.innerHTML = '';
    for (let i = 0; i < 9; i++) { const s = inv.slots[i]; const d = s && this.G.items.get(s.itemId); const c = document.createElement('div'); c.className = 'slot' + (i === inv.selected ? ' sel' : '');
      c.innerHTML = `<b>${i + 1}</b>${icon(d)}${s && s.count > 1 ? `<em>${s.count}</em>` : ''}`; c.title = d?.name || ''; h.appendChild(c); }
    const held = inv.held(); const hn = $('#heldName'); hn.textContent = held?.def?.name || 'Empty hand'; hn.classList.remove('show'); void hn.offsetWidth; hn.classList.add('show');
  }
  prompt(t) {
    const p = $('#prompt'); const tag = $('#nametag');
    if (!t) { p.hidden = true; tag.hidden = true; $('#cross').className = ''; return; }
    const e = t.entry; const m = this.G.player.mode; const pr = { use: 'Use', inspect: 'Look closer', talk: 'Talk', ...(e.prompts || {}) }; const parts = [];
    if (m === 'work') { if (pr.use && (e.onUse || e.kind !== 'person')) parts.push(`<span><b>LMB</b>${esc(pr.use)}</span>`); if (pr.inspect) parts.push(`<span><b>RMB</b>${esc(pr.inspect)}</span>`); }
    else { parts.push(`<span><b>LMB</b>${esc(this.G.inventory.held()?.def?.verb || 'Punch')}</span>`, `<span><b>RMB</b>${e.kind === 'person' ? 'Shove' : 'Touch'}</span>`); }
    if (pr.talk && (e.kind === 'person' || e.onTalk)) parts.push(`<span><b>E</b>${esc(pr.talk)}</span>`);
    p.innerHTML = `<div class="pname">${esc(e.name)}</div>${parts.join('')}`; p.hidden = false; $('#cross').className = 'on ' + m;
    if (e.npc) { tag.innerHTML = `<b>${esc(e.npc.name)}</b><span>${esc(e.npc.title)}</span>${e.npc.activity ? `<i>${esc(e.npc.activity)}</i>` : ''}`; tag.hidden = false; } else tag.hidden = true;
  }
  clock(c) { $('#clockTime').textContent = c.time(); const d = c.dateObj(); $('#clockDate').textContent = `${c.weekday()} ${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`; $('#clockSpeed').textContent = c.paused ? 'paused' : c.speed !== 1 ? `x${c.speed}` : ''; }
  health(f) { $('#healthBar i').style.width = `${Math.max(0, f) * 100}%`; $('#healthBox').className = f < 0.35 ? 'low' : ''; }
  flash() { const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  toast(text, kind = 'info', seconds = 5) { const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = text; $('#toasts').appendChild(d); setTimeout(() => d.classList.add('out'), seconds * 1000); setTimeout(() => d.remove(), seconds * 1000 + 400); this.G.bus.emit('notify', { text, kind }); }
  setStatus(key, text) { if (text == null) this.statusMap.delete(key); else this.statusMap.set(key, text); $('#status').innerHTML = [...this.statusMap.values()].map((t) => `<div>${esc(t)}</div>`).join(''); }
  bubble(npc, text, seconds) { let b = this.bubbles.get(npc.id); if (!b) { b = { el: document.createElement('div') }; b.el.className = 'bubble'; this.el.appendChild(b.el); this.bubbles.set(npc.id, b); } b.el.textContent = text; b.until = performance.now() + seconds * 1000; b.npc = npc; }
  updateBubbles(camera) {
    const now = performance.now(); const v = new THREE.Vector3();
    for (const [id, b] of this.bubbles) { if (now > b.until || !b.npc.visible) { b.el.remove(); this.bubbles.delete(id); continue; }
      v.copy(b.npc.headPos()).add(new THREE.Vector3(0, 0.32, 0)).project(camera); const d = b.npc.position.distanceTo(camera.position);
      if (v.z > 1 || d > 18) { b.el.style.display = 'none'; continue; } b.el.style.display = ''; b.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; b.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`; b.el.style.opacity = String(Math.min(1, (b.until - now) / 400)); }
  }
  toggleStats() { const s = $('#stats'); s.hidden = !s.hidden; }
  stats(txt) { const s = $('#stats'); if (!s.hidden) s.textContent = txt; }
}

export class Ui {
  constructor(G) { this.G = G; this.stack = []; this.root = $('#panels'); this.phoneApps = new Map(); this.phone = this.makePhone(); }
  anyOpen() { return this.stack.length > 0 || !$('#menu').hidden; }
  isOpen(name) { return this.stack.some((p) => p.name === name); }
  openPanel({ name = 'panel', title = '', html = '', element = null, width = 640, onClose = null, cls = '' }) {
    this.closePanel(name);
    const wrap = document.createElement('div'); wrap.className = 'panel ' + cls; wrap.style.width = typeof width === 'number' ? width + 'px' : width;
    wrap.innerHTML = `<header><h2>${esc(title)}</h2><button class="x" title="Close (Esc)">Close <kbd>Esc</kbd></button></header><div class="body"></div>`;
    const body = wrap.querySelector('.body'); if (element) body.appendChild(element); else body.innerHTML = html;
    this.root.appendChild(wrap); this.root.hidden = false;
    const p = { name, el: body, wrap, close: () => this.closePanel(name), onClose }; this.stack.push(p);
    wrap.querySelector('.x').onclick = p.close;
    this.G.player.freeze('panel', true); this.G.clock.pause('panel:' + name); if (document.pointerLockElement) document.exitPointerLock();
    this.G.bus.emit('ui:open', { name }); return p;
  }
  closePanel(name) {
    const i = name ? this.stack.findIndex((p) => p.name === name) : this.stack.length - 1; if (i < 0) return;
    const [p] = this.stack.splice(i, 1); p.wrap.remove(); this.G.clock.resume('panel:' + p.name); if (p.onClose) try { p.onClose(); } catch (e) { console.error(e); }
    if (!this.stack.length) { this.root.hidden = true; this.G.player.freeze('panel', false); if (this.G.started && $('#menu').hidden) lockPointer(this.G); }
    this.G.bus.emit('ui:close', { name: p.name });
  }
  closeTop() { if (this.stack.length) this.closePanel(); else if (!$('#menu').hidden && this.G.started) this.resumeGame(); }
  onLock(locked) {
    $('#clickToPlay').hidden = locked || this.anyOpen() || !this.G.started;
    if (!locked && this.G.started && !this.stack.length && !this._noPause) this.pauseMenu();
    this._noPause = false;
  }
  // ---------------- main / pause menu ----------------
  mainMenu(hasSave) {
    const m = $('#menu'); m.hidden = false; const people = this.G.seed.org_chart.people;
    m.innerHTML = `<div class="card">
      <h1>Shop Floor 3D</h1><p class="sub">Fennimore Precision Medical, Inc. &middot; Pierceton, Indiana &middot; ISO 13485</p>
      <div class="btns">
        ${hasSave ? '<button data-a="continue" class="primary">Continue</button>' : ''}
        <button data-a="campaign" class="${hasSave ? '' : 'primary'}">Campaign <small>you are Gene Haverstock, the owner. Mon 4 Jan 2027, 06:00</small></button>
        <button data-a="role">Role mode <small>work a day in someone else's seat</small></button>
      </div>
      <div class="btns"><button data-a="reset" class="reset">Reset game to zero</button></div>
      <div id="roles" hidden>${people.map((p) => `<button data-seat="${p.id}"><b>${esc(p.name)}</b><small>${esc(p.title)}</small></button>`).join('')}</div>
      <p class="keys"><kbd>WASD</kbd> move <kbd>Shift</kbd> sprint <kbd>Ctrl</kbd>/<kbd>C</kbd> crouch <kbd>Space</kbd> jump <kbd>;</kbd> WORK / HUMAN <kbd>LMB</kbd> <kbd>RMB</kbd> <kbd>E</kbd> talk <kbd>1-9</kbd> <kbd>Tab</kbd> inventory <kbd>Esc</kbd> pause <kbd>F3</kbd> stats</p>
    </div>`;
    m.onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'continue') this.G.start({ continue: true });
      if (b.dataset.a === 'campaign') this.G.start({ campaign: 'campaign', seat: 'P01' });
      if (b.dataset.a === 'role') $('#roles').hidden = !$('#roles').hidden;
      if (b.dataset.seat) this.G.start({ campaign: 'role', seat: b.dataset.seat });
      if (b.dataset.a === 'reset') this.confirmReset(); };
  }
  pauseMenu() {
    const G = this.G; const m = $('#menu'); m.hidden = false; G.clock.pause('menu'); G.player.freeze('menu', true); G.save.write();
    const S = G.settings; const chk = (k, label) => `<label class="tog"><input type="checkbox" data-k="${k}" ${S.get(k) ? 'checked' : ''}> ${label}</label>`;
    m.innerHTML = `<div class="card"><h1>Paused</h1><p class="sub">${esc(G.clock.stamp())} &middot; ${esc(G.seatPerson().name)}, ${esc(G.seatPerson().title)}</p>
      <div class="btns"><button data-a="resume" class="primary">Resume</button><button data-a="save">Save now</button><button data-a="menu">Main menu</button></div>
      <h3>Settings</h3><div class="settings">
        ${chk('detroitMode', 'Detroit mode')}${chk('spontaneousAudits', 'Spontaneous audits')}${chk('music', 'Music')}${chk('headBob', 'Head bob')}${chk('tts', 'NPC voices (TTS)')}${chk('shopOnly', 'Shop only (QMS focus)')}
        <label>Graphics <select data-k="quality">${['high', 'med', 'low'].map((q) => `<option ${S.get('quality') === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
        <label>Mouse sensitivity <input type="range" min="0.2" max="3" step="0.05" data-k="mouseSens" value="${S.get('mouseSens')}"><output>${(+S.get('mouseSens')).toFixed(2)}</output></label>
        <button data-a="robbery" class="danger">Spawn a robbery now</button>
        <button data-a="reset" class="reset">Reset game to zero</button>
        <label>Clock speed <select data-k="clockSpeed">${[0.5, 1, 2, 5, 10, 20, 60].map((q) => `<option value="${q}" ${+S.get('clockSpeed') === q ? 'selected' : ''}>${q} game min / s</option>`).join('')}</select></label>
      </div></div>`;
    m.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'resume') this.resumeGame(); if (b.dataset.a === 'save') { G.save.write(true); G.hud.toast('Saved', 'good', 2); } if (b.dataset.a === 'menu') { G.save.write(true).then(() => location.reload()); } if (b.dataset.a === 'reset') this.confirmReset(); if (b.dataset.a === 'robbery') this.spawnRobbery(); };
    m.onchange = m.oninput = (e) => { const k = e.target.dataset.k; if (!k) return; let v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; if (k === 'mouseSens' || k === 'clockSpeed') v = +v; if (k === 'mouseSens') e.target.nextElementSibling.textContent = v.toFixed(2); S.set(k, v); };
  }
  // Spawn a robbery on demand (works with Detroit mode on or off): close the menu, then robbers arrive in a few seconds
  spawnRobbery() {
    const api = this.G.modules.combat?.api;
    if (!api?.spawnRobbery) { this.G.hud.toast('Combat module not loaded', 'bad', 3); return; }
    const ev = api.spawnRobbery({});
    this.resumeGame();
    this.G.hud.toast(ev?.byCar ? 'A car just pulled up outside...' : 'Someone is coming in...', 'bad', 4);
  }
  // Reset game to zero (integrator): confirm, then the server wipes the save + every module's data; reload to the menu
  confirmReset() {
    const card = $('#menu .card'); if (!card || card.querySelector('.reset-confirm')) return;
    const d = document.createElement('div'); d.className = 'reset-confirm';
    d.innerHTML = `<h3>Reset the game to zero?</h3><p>This wipes the save, every QMS record and the audit trail, everyone's memories of you, injuries and deaths, audits and deliveries. The clock goes back to Mon 4 Jan 2027, 06:00. It cannot be undone.</p>
      <div class="btns"><button data-r="yes" class="danger">Reset everything</button><button data-r="no" class="primary">Cancel</button></div>`;
    card.appendChild(d); d.querySelector('[data-r="no"]').focus();
    d.onclick = async (e) => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.r === 'no') { d.remove(); return; }
      b.disabled = true; b.textContent = 'Resetting...'; this.G.started = false; // no more save writes from this page
      try { const r = await fetch('/api/reset', { method: 'POST' }).then((x) => x.json()); if (!r.ok) throw new Error(r.error); location.href = location.pathname; }
      catch (err) { b.textContent = 'Reset failed: ' + err.message; } };
  }
  resumeGame() { const m = $('#menu'); m.hidden = true; this.G.clock.resume('menu'); this.G.player.freeze('menu', false); lockPointer(this.G); }
  // ---------------- inventory grid ----------------
  openInventory() {
    const G = this.G; const el = document.createElement('div'); el.className = 'invgrid'; let pick = null;
    const draw = () => { el.innerHTML = `<p class="hint">Click a slot, then another to swap. Slots 1-9 are the hotbar.</p><div class="row hb"></div><div class="row bag"></div>`;
      G.inventory.slots.forEach((s, i) => { const d = s && G.items.get(s.itemId); const c = document.createElement('button'); c.className = 'slot' + (i === pick ? ' pick' : '') + (i === G.inventory.selected ? ' sel' : '');
        c.innerHTML = `${i < 9 ? `<b>${i + 1}</b>` : ''}${icon(d)}<span class="nm">${esc(d?.name || '')}</span>${s && s.count > 1 ? `<em>${s.count}</em>` : ''}`;
        c.onclick = () => { if (pick == null) pick = i; else { if (pick !== i) G.inventory.move(pick, i); pick = null; } draw(); };
        el.querySelector(i < 9 ? '.hb' : '.bag').appendChild(c); }); };
    draw(); this.openPanel({ name: 'inventory', title: 'Inventory', element: el, width: 720 });
  }
  // ---------------- phone (QMS anywhere; the QMS module registers apps) ----------------
  makePhone() {
    const ui = this;
    return {
      setApp(name, render, label) { ui.phoneApps.set(name, { render, label: label || name }); },
      open(app) {
        const G = ui.G; const el = document.createElement('div'); el.className = 'phone';
        const home = () => { el.innerHTML = `<div class="ph-top"><span>${esc(G.clock.time())}</span><span>FPM</span></div><div class="ph-apps">${[...ui.phoneApps.entries()].map(([k, a]) => `<button data-app="${esc(k)}">${esc(a.label)}</button>`).join('') || '<p class="empty">QMS not installed yet.<br><small>(wave 2a adds the QMS app here)</small></p>'}</div>`;
          el.querySelectorAll('[data-app]').forEach((b) => (b.onclick = () => openApp(b.dataset.app))); };
        const openApp = (k) => { const a = ui.phoneApps.get(k); el.innerHTML = '<div class="ph-top"><button class="back">&larr; Home</button></div><div class="ph-app"></div>'; el.querySelector('.back').onclick = home; a.render(el.querySelector('.ph-app'), G); };
        ui.openPanel({ name: 'phone', title: 'Phone', element: el, width: 420, cls: 'phonepanel' }); if (app && ui.phoneApps.has(app)) openApp(app); else home();
      },
    };
  }
}

export class Settings {
  constructor(G) { this.G = G; this.v = { detroitMode: false, spontaneousAudits: false, music: true, headBob: true, quality: 'med', mouseSens: 1.0, clockSpeed: 1, tts: true, shopOnly: false }; }
  get(k) { return this.v[k]; }
  set(k, v) { this.v[k] = v; this.G.bus.emit('settings:changed', { key: k, value: v, settings: { ...this.v } }); this.G.save.dirty = true; }
  load(o) { Object.assign(this.v, o || {}); for (const [k, v] of Object.entries(this.v)) this.G.bus.emit('settings:changed', { key: k, value: v, settings: { ...this.v } }); }
  toJSON() { return { ...this.v }; }
}
