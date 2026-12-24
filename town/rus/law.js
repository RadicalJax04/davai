// Shooting people: it can be done, and it costs you. Bodies, hits and falls are the engine's own (core/npcs.js); this is what comes after.
const AWAY = 15 * 60000; const LIE = 40; const POLICE = 25; const HURT = { head: 100, torso: 50, legs: 30 };
export class Law {
  /** o: G, me, st, gun, folk (list, changed in place), crowd, inZombies(), square(), saw(ids, text), said, speak, dasha(), keep, hud, home(), where(p), disarm() */
  constructor(o) {
    Object.assign(this, o); this.wanted = 0; this.kills = 0; this.lying = []; this.gone = []; this.busy = false; this.st.dead ||= {};
    const now = Date.now(); for (const [id, back] of Object.entries(this.st.dead)) { const p = this.folk.find((q) => q.id === id); if (p && back > now) { this.leave(p); this.hide(p.npc, true); this.gone.push({ p, back }); } else delete this.st.dead[id]; }
    this.G.bus.on('npc:died', ({ id, source }) => this.died(id, source === 'player'));
  }
  leave(p) { for (const list of [this.folk, this.crowd.all]) { const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); } }
  hide(n, yes) { n.visible = n.root.visible = !yes; }
  isGone(p) { return this.gone.some((g) => g.p === p); }
  /** a shot along o, d: does it hit somebody before it hits a wall? */
  hit(o, d, far) {
    if (this.inZombies()) return false; let best = null; let who = null;
    for (const n of this.G.npcs.list()) { if (!n.visible || !n.root.visible || !n.alive) continue; const p = this.folk.find((q) => q.npc === n); const from = p?.seat ? o.clone().setY(o.y + 0.42) : o; const h = n.rayHit(from, d); if (h && h.t < far && (!best || h.t < best.t)) { best = h; who = n; } }
    if (!who) return false; const p = this.folk.find((q) => q.npc === who); who.damage(HURT[best.part] || 50, { source: 'player', dir: d, part: best.part }); this.scare();
    if (who.alive && p) { this.saw([p.id], 'The user shot you with a pistol. You are hurt and frightened.'); this.run(p); }
    return true;
  }
  run(p) { if (p.fixed) return; p.follow = false; p.calm ??= p.speed; p.speed = 3.4; p.fear = 14; const s = p.walks.map((k) => [k, this.spots[k]]).filter(([, q]) => q).sort((a, b) => Math.hypot(b[1].x - this.me.x, b[1].z - this.me.z) - Math.hypot(a[1].x - this.me.x, a[1].z - this.me.z))[0]; p.held = 0; if (s) this.crowd.send(p, s[0]); }
  scare() { const near = (q) => Math.hypot(q.x - this.me.x, q.z - this.me.z) < 30; for (const p of this.folk) if (!p.fairy && near(p)) this.run(p); this.square()?.scare?.(); }
  died(id, mine) {
    const p = this.folk.find((q) => q.id === id); const n = this.G.npcs.get(id); if (!n) return; if (!mine || !this.ready) { this.lying.push({ n, t: 9, p: null }); return; }
    this.kills++; this.lying.push({ n, t: 0, p }); if (this.wanted <= 0) this.wanted = POLICE;
    if (p) {
      const at = this.where(p); const ids = this.folk.filter((q) => q !== p && !q.fairy).map((q) => q.id); const saw = this.folk.filter((q) => q !== p && (q.fairy || Math.hypot(q.x - p.x, q.z - p.z) < 25)).map((q) => q.id); this.leave(p); const back = Date.now() + AWAY; this.gone.push({ p, back }); this.st.dead[id] = back; this.keep();
      this.saw(saw, `You watched the user shoot ${p.name} dead ${at}. You are horrified, and afraid of the user.`); this.saw(ids.filter((q) => !saw.includes(q)), `Everyone is saying that the user, the new neighbour, shot ${p.name} dead ${at}.`);
    } else { const all = this.folk.filter((q) => q.fairy || Math.hypot(q.x - this.me.x, q.z - this.me.z) < 25).map((q) => q.id); this.saw(all, 'You watched the user shoot a passer-by dead in the street. You are horrified, and afraid of the user.'); }
    const d = this.dasha(); this.said(`<small>${d.name}</small><div class="ru" lang="ru">Что ты де́лаешь?! Сейча́с прие́дет поли́ция!</div><div>What are you doing?! The police are on their way!</div>`, 7); d.talk = 2; this.speak('Что ты де́лаешь?! Сейча́с прие́дет поли́ция!', d);
  }
  siren(v) { const c = this.ac(); if (!c) return; const o = c.createOscillator(); const g = c.createGain(); const t = c.currentTime; const vol = v * (globalThis.gameVolume?.gain ?? 1); o.type = 'triangle'; o.frequency.setValueAtTime(620, t); o.frequency.linearRampToValueAtTime(1150, t + 0.9); o.frequency.linearRampToValueAtTime(620, t + 1.8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.2); g.gain.linearRampToValueAtTime(0, t + 1.85); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.9); }
  tick(dt) {
    if (this.inZombies()) return; this.ready = true;
    for (const p of this.folk) if (p.npc) { if (p.npc.health < 100) p.npc.heal(dt); if (p.fear > 0 && (p.fear -= dt) <= 0) { p.speed = p.calm; } }
    for (const b of [...this.lying]) { b.t += dt; const far = Math.hypot(b.n.position.x - this.me.x, b.n.position.z - this.me.z); if (b.t < LIE || (far < 14 && b.t < LIE * 2)) continue; this.lying.splice(this.lying.indexOf(b), 1); if (b.p) this.hide(b.n, true); else { b.n.heal(100); b.n.flinch = 0; this.square()?.again?.(b.n); } }
    for (const g of [...this.gone]) if (Date.now() > g.back && !this.lying.some((b) => b.p === g.p)) { const p = g.p; const s = this.spots[p.home]; this.gone.splice(this.gone.indexOf(g), 1); delete this.st.dead[p.id]; this.keep(); Object.assign(p, { x: s.x, z: s.z, face: s.face || 0, seat: !!s.seat, spot: p.home, path: null, goal: null, follow: false, held: 0, moving: false, fear: 0, speed: p.calm ?? p.speed, rest: 20 }); p.npc.heal(100); p.npc.flinch = 0; this.hide(p.npc, false); this.folk.push(p); this.crowd.all.push(p);
      this.saw([p.id], 'The user shot you and left you for dead. The doctors saved you, and today you came out of hospital. You have not forgotten, and you do not feel safe near the user.'); this.saw(this.folk.filter((q) => q !== p).map((q) => q.id), `${p.name} survived after all and is back from the hospital.`); }
    if (this.wanted > 0) { const w = this.wanted; this.wanted -= dt; if (Math.floor(w / 1.9) !== Math.floor(this.wanted / 1.9)) this.siren(0.02 + 0.14 * (1 - Math.max(0, this.wanted) / POLICE)); if (this.wanted <= 0) { if (this.driving()) this.wanted = 2; else this.arrest(); } }
  }
  async arrest() {
    if (this.busy) return; this.busy = true; const b = document.createElement('div'); b.id = 'arrest'; b.style.cssText = 'position:fixed;inset:0;background:#05070a;z-index:45;opacity:0;transition:opacity .6s;pointer-events:none;display:grid;place-items:center;text-align:center;color:#e6e9f0;font:22px/1.5 Inter,"Noto Sans",sans-serif'; const { st } = this; const fine = Math.floor(st.money / 2);
    b.innerHTML = `<div><div lang="ru" style="font:700 clamp(38px,5vw,72px) 'Noto Serif',serif;color:#ff7a80">Вы аресто́ваны</div><p>You are under arrest.</p><p>They took the pistol${st.bag.length ? ', your shopping' : ''} and ${fine} ₽.<br>The whole yard knows what you did.</p></div>`; document.body.appendChild(b); b.style.opacity = 1; const nap = (ms) => new Promise((r) => setTimeout(r, ms)); await nap(700);
    try { st.money -= fine; st.bag = []; st.order = []; st.total = 0; this.disarm(); this.keep(); this.hud(); if (this.square()?.here) await this.square().travel(false, true); this.home(); } catch (e) { console.error('arrest', e); }
    this.kills = 0; await nap(4200); b.style.opacity = 0; await nap(700); b.remove(); this.busy = false;
  }
}
