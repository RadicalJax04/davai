// The ordinary people: they come in from the street, queue, order, sit down and talk about their lives, and leave again. Walk up and listen, or press T and join in.
// What they say to each other is written down in content/extras.json; only an answer to you is made up on the spot. rus/venues.js knows where everything stands.
import { OPEN, WHERE, venues } from './venues.js';
const P = 'models/people/'; const S = 'places/models/staff/';
const POOL = [
  ['x1', 'm', 'grandpa', P + 'P01', { coat: '#3a3f45', long: 0.6, ushanka: '#5a4636', scarf: '#7a2a2a' }], ['x7', 'f', 'woman', P + 'P02', { coat: '#6a2338', long: 0.62, beanie: '#d9cbb4', scarf: '#d9cbb4' }], ['x4', 'm', 'lad', P + 'P05', { coat: '#a8321f', puffer: true, beanie: '#1d1f24' }], ['x9', 'f', 'girl', P + 'P08', { coat: '#7fc2ac', puffer: true, beanie: '#f1ece0' }],
  ['x2', 'm', 'man', P + 'P10', { coat: '#4f5a3a', puffer: true, beanie: '#2a2d22' }], ['x10', 'f', 'woman', P + 'P09', { coat: '#b08a5c', long: 0.62, scarf: '#2f3b52' }], ['x5', 'm', 'man', P + 'P07', { coat: '#20242b', puffer: true, scarf: '#8a8f96' }], ['x11', 'f', 'girl', S + 'S03', { coat: '#efe9ee', puffer: true, beanie: '#d889a4', scarf: '#d889a4' }],
  ['x3', 'm', 'man', S + 'S02', { coat: '#2d3f5c', puffer: true, ushanka: '#3a3029' }], ['x8', 'f', 'woman', P + 'P04', { coat: '#2f6f78', puffer: true, long: 0.62, beanie: '#e8dcc4' }], ['x6', 'm', 'lad', S + 'S11', { coat: '#27324a', scarf: '#c9a24a' }], ['x12', 'f', 'woman', S + 'S10', { coat: '#8f7fb0', puffer: true, beanie: '#4a4062' }],
  ['g1', 'm', 'lad', P + 'P05'], ['g3', 'f', 'girl', P + 'P08'], ['g2', 'm', 'man', P + 'P07'], ['g4', 'f', 'woman', P + 'P04'], ['g5', 'm', 'man', P + 'P10'],
].map(([id, sex, as, body, wear]) => ({ id, sex, as, body: body + '.glb', wear, pool: id[0] }));
const PI = Math.PI; const rnd = (a, b) => a + Math.random() * (b - a); const pick = (a) => a[Math.floor(Math.random() * a.length)]; const mix = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); const HEARD = 'town.heard'; const LIVE = 34; const GONE = 46;
const YOUNG = new Set(['lad', 'girl']); // a scene can ask for somebody young ('y') or older ('o'): a mother needs a son who could be hers
const DOING = { cafe: ['having a coffee', 'about to order a coffee'], food: ['eating with somebody', 'about to order something to eat'], bar: ['having a drink', 'about to order a drink'], gym: ['in the middle of your workout', 'at the front desk of the gym'], shop: ['doing your shopping', 'at the till with your shopping'], tools: ['looking for something for your home', 'at the counter with a repair problem'], bank: ['waiting for your turn', 'at the teller window'], grill: ['waiting for your shawarma', 'waiting for your shawarma'] };

export class Extras {
  /** o: G, me, fwd, data, frame, inRoom, inside(x, z), body(p), pose(p, dt, now), route(...), by, folk(), st, gun, over, subs, speak, fetchVoice, esc, quiet(), userTalks(p), keep, hud, lang */
  constructor(o) {
    Object.assign(this, o); this.list = venues(o); this.people = []; this.staff = []; this.now = null; this.focus = null; this.pause = 0; this.scan = 0; this.loading = null; this.voices = new Map(); this.acts = []; this.sitting = null; this.count = null; this.game = null; this.greeted = {}; this.hum = null; this.humT = 5; this.t = 0;
    try { this.heard = new Set(JSON.parse(localStorage[HEARD] || '[]')); } catch { this.heard = new Set(); }
    for (const v of this.list) { v.groups = []; v.line = []; v.live = false; v.nextG = 0; v.nextC = 0; v.cool = 0; v.gunT = 0; v.center ||= this.frame(v.room).center; for (const a of v.acts || []) this.acts.push({ ...a, v }); if (v.staff) { v.host = { ...this.person(v.key), ...v.staff, id: v.key, home: v.staff.face, venue: v, isStaff: true }; this.staff.push(v.host); } }
    this.st.card ??= 5000;
  }
  person(as) { const l = this.data.labels[as]; return { extra: true, as, name: l.ru, role: l.en, x: 0, z: 0, face: 0, speed: 1.25, path: null, seat: false, moving: false, talk: 0, held: 0, facing: null, log: [], wear: undefined }; }
  of(npc) { return this.people.find((e) => e.npc === npc) || this.staff.find((e) => e.npc === npc); }
  clerk(v) { return v.host ? (v.host.npc?.alive ? v.host : null) : this.folk().find((p) => p.id === v.clerk) || null; }
  here(v) { return v.room ? this.inside(this.me.x, this.me.z) === v.key : !this.inside(this.me.x, this.me.z) && gap(this.me, v.center) < 13; }
  /** can the player see this spot from where they stand? */
  hidden(q) { const a = this.inside(this.me.x, this.me.z); const d = gap(q, this.me); if ((a || null) !== (this.inside(q.x, q.z) || null)) return a ? true : d > 7; return d > 34 || (d > 6 && (this.fwd.x * (q.x - this.me.x) + this.fwd.z * (q.z - this.me.z)) / d < 0.1); }

  // ---------- bodies, one file at a time, only for places that are near ----------
  async load(def) {
    const e = def.isStaff ? def : { ...this.person(def.as), ...def }; await this.body(e); e.npc.visible = e.npc.root.visible = !!e.isStaff; e.free = true; e.pool = def.pool; if (!e.isStaff) this.people.push(e);
  }
  want() {
    if (this.loading) return; const live = this.list.filter((v) => v.live); const host = live.find((v) => v.host && !v.host.npc && !v.host.failed)?.host; const pools = new Set(live.map((v) => (v.pool ? [v.pool, 'x'] : ['x'])).flat()); const def = host || POOL.filter((d) => pools.has(d.pool) && !d.failed && !this.people.some((e) => e.id === d.id)).sort((a, b) => (live[0]?.pool === 'g' ? (b.pool === 'g') - (a.pool === 'g') : 0))[0]; if (!def) return;
    this.loading = this.load(def).catch((e) => { def.failed = true; console.error('body of ' + def.id, e); }).finally(() => setTimeout(() => { this.loading = null; }, 120));
  }
  // ---------- moving about ----------
  put(e, s) { e.x = s.x; e.z = s.z; e.path = null; this.arrive(e, s); }
  arrive(e, s) { e.path = null; e.goal = null; e.at = s; e.x = s.x; e.z = s.z; e.seat = !!s.seat; e.moving = false; e.anim = s.run ? 'walk' : s.anim || null; e.up = s.up || 0; if (s.face !== undefined) e.face = s.face; }
  send(e, s, then = null, speed = 1.25) { if (e.at?.via) { e.x = e.at.via.x; e.z = e.at.via.z; } Object.assign(e, { at: null, seat: false, anim: null, up: 0, facing: null, then, speed, goal: s }); const v = s.via || s; const r = this.route(e.x, e.z, v.x, v.z); if (!r) { this.put(e, s); e.then = null; then?.(); return; } e.path = [...r, { x: v.x, z: v.z }]; }
  walk(e, dt) {
    e.moving = false; if (e.held > 0) { e.held -= dt; if (!e.facing) { if (!e.seat && !e.anim) this.turn(e, this.me, dt); } else if (!e.seat && !e.anim) this.turn(e, e.facing, dt); if (e.held <= 0) e.facing = null; return; }
    if (!e.path) { if (e.facing && !e.seat && !e.anim) this.turn(e, e.facing, dt); else if (!e.facing && !e.seat && !e.anim && e.at?.face !== undefined) this.turnTo(e, e.at.face, dt * 3); return; }
    const t = e.path[0]; const dx = t.x - e.x; const dz = t.z - e.z; const r = Math.hypot(dx, dz); const step = e.speed * dt; const g = gap(e, this.me); if (g < 0.9 && dx * (this.me.x - e.x) + dz * (this.me.z - e.z) > 0 && (e.stuck = (e.stuck || 0) + dt) < 1.6) return; if (g > 1.2) e.stuck = 0;
    this.turnTo(e, Math.atan2(dx, dz), dt * 9); e.moving = true; if (r > step) { e.x += dx / r * step; e.z += dz / r * step; return; } e.x = t.x; e.z = t.z; e.path.shift(); if (!e.path.length) { const f = e.then; e.then = null; this.arrive(e, e.goal); f?.(); }
  }
  turnTo(e, a, k) { const d = a - e.face; e.face += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, k); }
  turn(e, o, dt) { this.turnTo(e, Math.atan2(o.x - e.x, o.z - e.z), dt * 5); }
  show(e, on) { e.npc.visible = e.npc.root.visible = on; }
  retire(e) { this.show(e, false); if (e.npc.health < 100) e.npc.heal(100); Object.assign(e, { free: true, path: null, then: null, goal: null, at: null, facing: null, held: 0, talk: 0, group: null, venue: null, leaving: 0, seat: false, anim: null, log: [], down: false }); }
  take(v, sexes, pool, ages = []) { const got = []; for (const [k, s] of sexes.entries()) { const e = mix(this.people).find((q) => q.free && q.pool === pool && q.sex === s && (!ages[k] || (ages[k] === 'y') === YOUNG.has(q.as)) && !got.includes(q) && q.npc.alive); if (!e) return null; got.push(e); } for (const e of got) { e.free = false; e.venue = v; e.log = []; e.poked = false; } return got; }
  door(d) { return this.people.some((e) => !e.free && e.path && gap(e, d) < 1.8); }
  way(v, seen = false) { const l = v.out.filter((o) => seen || this.hidden(o)); return l.length ? pick(l) : null; }
  leave(e, speed = 1.3) { if (!e.npc.alive) return; e.group = null; e.leaving = 0.01; e.held = 0; e.talk = 0; const v = e.venue; const o = v.inside && e.pool === 'g' ? pick(v.inside) : pick(v.out); this.send(e, { x: o.x + rnd(-0.5, 0.5), z: o.z + rnd(-0.5, 0.5) }, null, speed); }
  // ---------- who comes, and what they will say ----------
  scene(v, kind, ok) { const all = this.data.scenes.filter((s) => s.place === v.key && s.kind === kind && !this.list.some((w) => w.groups.concat(w.line).some((g) => g.scene === s)) && ok(s)); let l = all.filter((s) => !this.heard.has(s.id)); if (!l.length && all.length) { const rest = all.map((s) => s.id); if (this.data.scenes.filter((s) => s.place === v.key && s.kind === kind).every((s) => this.heard.has(s.id))) rest.forEach((id) => this.heard.delete(id)); l = all; } return mix(l); }
  table(v, instant) {
    const free = v.slots.filter((s) => !v.groups.some((g) => g.slot === s)); if (!free.length) return false; const pool = v.pool || 'x';
    for (const s of this.scene(v, 'table', (q) => free.some((f) => f[q.cast.length])).slice(0, 8)) {
      const o = instant ? null : v.inside ? pick(v.inside) : this.way(v); if (!instant && !o) return false; const people = this.take(v, s.cast, pool, s.ages); if (!people) continue; const slot = free.find((f) => f[s.cast.length]); const g = { v, slot, scene: s, people, i: 0, wait: 0, done: 0, life: rnd(110, 220), fake: rnd(0, 3) }; v.groups.push(g);
      people.forEach((e, k) => { e.group = g; const spot = slot[s.cast.length][k]; if (instant) this.put(e, spot); else { e.x = o.x + (k % 2) * 0.8; e.z = o.z + k * 0.6; e.at = null; this.send(e, spot); } this.show(e, true); }); return true;
    } return false;
  }
  customer(v, instant) {
    for (const s of this.scene(v, 'counter', () => true).slice(0, 6)) {
      const o = instant ? null : this.way(v); if (!instant && !o) return false; const people = this.take(v, [s.cast[0]], 'x', s.ages); if (!people) continue; const e = people[0]; const g = { v, counter: true, scene: s, people, i: 0, wait: 0, idle: 0, fake: 0 }; e.group = g; v.line.push(g);
      if (instant) { const k = v.line.length - 1; g.spot = k ? v.queue[k - 1] : v.order; this.put(e, g.spot); } else { e.x = o.x; e.z = o.z; e.at = null; if (v.browse && Math.random() < 0.6) { g.look = rnd(4, 9); this.send(e, pick(v.browse)); } } this.show(e, true); return true;
    } return false;
  }
  served(v, g) { v.line.splice(v.line.indexOf(g), 1); const e = g.people[0]; const slot = v.stay && Math.random() < v.stay && v.slots.find((s) => s[2] && !v.groups.some((q) => q.slot === s)); if (!slot) return this.leave(e); const lone = { v, slot, people: [e], lone: true, i: 0, wait: 0, life: rnd(35, 80), fake: 0 }; e.group = lone; v.groups.push(lone); this.send(e, slot[2][0]); }
  drop(g, speed) { const l = g.counter ? g.v.line : g.v.groups; const i = l.indexOf(g); if (i >= 0) l.splice(i, 1); g.dead = true; if (this.focus === g) this.focus = null; for (const e of g.people) if (!e.free) this.leave(e, speed); }
  clear(v) { for (const g of [...v.groups, ...v.line]) g.dead = true; v.groups = []; v.line = []; for (const e of this.people) if (e.venue === v && e.npc.alive) this.retire(e); if (this.focus?.v === v) this.focus = null; }
  /** somebody is speaking, or in the middle of a conversation you are listening to */
  get engaged() { return !!this.now || !!(this.focus && !this.focus.dead && this.focus.i > 0); }
  empty() { for (const v of this.list) { this.clear(v); v.live = v.near = false; } this.stand(); if (this.hum) { this.hum.pause(); this.hum = null; } }
  stand() { if (!this.sitting) return; const p = this.G.player; const b = this.sitting.back; this.sitting = null; p.keys.KeyC = false; p.teleport(b.x, b.z); }
  /** everybody out: shots, or a pistol in your hand */
  flee(v, speed = 3.4) { v.cool = 75; for (const g of [...v.groups, ...v.line]) this.drop(g, speed); }
  shot() { for (const v of this.list) if (v.live && gap(v.center, this.me) < 30 && v.cool <= 0) { const near = this.people.filter((e) => e.venue === v && !e.free && e.npc.alive).sort((a, b) => gap(a, this.me) - gap(b, this.me))[0]; this.flee(v); if (near && this.sameRoom(near)) this.react(near, 'shot'); } }
  sameRoom(e) { return (this.inside(e.x, e.z) || null) === (this.inside(this.me.x, this.me.z) || null); }

  // ---------- being heard ----------
  loud(e) { const d = gap(e, this.me); return this.sameRoom(e) ? Math.max(0.05, Math.min(1, 1.2 - d / 9)) : 0.03; }
  voice(text, e) { const k = `${e.id}|${text}`; let v = this.voices.get(k); if (!v) { v = this.fetchVoice(text, e); this.voices.set(k, v); v.then((b) => { if (!b) this.voices.delete(k); }); if (this.voices.size > 40) this.voices.delete(this.voices.keys().next().value); } return v; }
  html(e, o, l) { const { esc } = this; return `<small>${esc(e.name)}${o ? ` → ${esc(o.name)}` : ''}</small><div class="ru" lang="${this.lang}">${esc(l.ru)}</div><div>${esc(l.en)}</div>`; }
  async utter(e, o, l, big = false) { const t = 1 + l.ru.length * 0.075; e.talk = t; (big ? this.subs : this.over)(this.html(e, o, l), t + 3.5); await this.speak(l.ru, e, () => this.loud(e), this.voice(l.ru, e)); e.talk = Math.min(e.talk, 0.2); }
  react(e, kind) { const l = pick(this.data.react[kind]); if (!l || this.now) return false; e.log.push({ who: 'me', text: l.ru }); this.now = this.utter(e, null, l, true).catch(() => {}).finally(() => { this.now = null; this.pause = 0.8; }); return true; }
  who(g, w) { return g.counter && g.scene.cast[w] === 'clerk' ? this.clerk(g.v) : g.people[w]; }
  async line(g) {
    const l = g.scene.lines[g.i]; const e = this.who(g, l.w); const all = g.scene.cast.map((_, k) => this.who(g, k)); const next = g.scene.lines[g.i + 1]; if (!e || all.some((q) => !q)) { g.wait = 2; return; } const prev = g.scene.lines[g.i - 1]; const o = all.length === 2 ? all[1 - l.w] : (prev && prev.w !== l.w && all[prev.w]) || (next && next.w !== l.w && all[next.w]) || all.find((q) => q !== e);
    for (const q of all) { q.facing = q === e ? o : e; if (!q.extra) q.held = Math.max(q.held, 25); q.log?.push({ who: q === e ? 'me' : 'other', text: l.ru }); } if (next) { const n = this.who(g, next.w); if (n) this.voice(next.ru, n); }
    const t0 = performance.now(); await this.utter(e, o, l); if (g.dead) return; if (this.quiet() && performance.now() - t0 < 600 + l.ru.length * 45) return; // you cut in: they say it again afterwards
    g.i++; g.idle = 0; this.pause = 0.32; if (next) return; this.heard.add(g.scene.id); localStorage[HEARD] = JSON.stringify([...this.heard]); this.pause = 1.2; this.over('', 0); this.end(g);
  }
  end(g) {
    for (const q of g.scene.cast.map((_, k) => this.who(g, k))) if (q) { q.facing = null; if (!q.extra) q.held = Math.min(q.held, 0.5); } if (g.counter) return this.served(g.v, g); g.i = 0; g.done++; g.wait = rnd(6, 11); g.life = Math.max(g.life, 25);
    const same = g.done < 3 && this.scene(g.v, 'table', (s) => s.cast.length === g.people.length && s.cast.every((c, k) => c === g.people[k].sex)).find((s) => !this.heard.has(s.id)); if (same) g.scene = same; else this.drop(g);
  }
  ready(g) { return !g.lone && !g.dead && g.people.every((e) => e.at && !e.path && e.held <= 0 && e.npc.alive) && (!g.counter || (g.v.line[0] === g && g.spot === g.v.order && this.clerkFree(g))); }
  clerkFree(g) { const c = this.clerk(g.v); return !!c && !(c.held > 0 && !c.facing?.extra) && !c.path && !this.userTalks(c); }
  listen(dt) {
    if (this.now) return; if (this.quiet() || this.others()) { this.pause = 1.5; return; } if ((this.pause -= dt) > 0) return; let best = null; let bs = 1e9;
    for (const v of this.list) if (v.near && v.cool <= 0) for (const g of [...v.groups, v.line[0]]) if (g && !(g.wait > 0) && this.ready(g)) { const d = Math.min(...g.people.map((e) => gap(e, this.me))); if (d > 11) continue; const s = d - (g === this.focus && g.i ? 2.5 : 0) - (g.counter ? 0.8 : 0); if (s < bs) { bs = s; best = g; } }
    this.focus = best; if (best) this.now = this.line(best).catch((e) => { console.warn('extras', e.message); best.wait = 5; }).finally(() => { this.now = null; });
  }
  /** voices further off, very quiet: lines you have already heard */
  murmur(dt) { if (this.hum && (this.quiet() || !this.busyRoom)) { this.hum.pause(); this.hum = null; } if (!this.busyRoom || this.quiet() || (this.humT -= dt) > 0 || this.voices.size < 6) return; this.humT = rnd(2.5, 6); pick([...this.voices.values()]).then((b) => { if (!b || this.hum || this.quiet()) return; const u = URL.createObjectURL(b); const a = this.hum = new Audio(u); a.volume = 0.05 * Math.min(1, window.gameVolume?.gain ?? 1); a.playbackRate = rnd(0.9, 1.08); a.onended = () => { URL.revokeObjectURL(u); if (this.hum === a) this.hum = null; }; a.play().catch(() => { this.hum = null; }); }); }

  // ---------- you ----------
  close() { return [...this.people.filter((e) => !e.free), ...this.staff.filter((e) => e.npc)].filter((e) => e.npc.alive && e.npc.root.visible && gap(e, this.me) < (e.isStaff ? 3.2 : 2.5) && this.sameRoom(e)).sort((a, b) => gap(a, this.me) - gap(b, this.me)); }
  about(e) { const v = e.venue; return { id: e.id, who: e.role, at: WHERE[v.key], doing: e.isStaff ? 'at work' : e.leaving ? 'on your way out' : DOING[v.key][e.group?.counter ? 1 : 0], log: e.log.slice(-14) }; }
  /** after a talk: what they said stays with them until they leave */
  note(e, text, j) { if (text) e.log.push({ who: 'user', text }); e.log.push({ who: 'me', text: j.ru }); if (e.group) e.group.life = Math.max(e.group.life, 60); if (j.cash) { this.st.card -= j.cash; this.st.money += j.cash; return `${j.cash > 0 ? `You got ${j.cash} ₽` : `You paid in ${-j.cash} ₽`}. In the bank: ${this.st.card} ₽`; } return ''; }
  seatNear() { let best = null; for (const v of this.list) if (v.near) for (const s of v.slots) for (const q of new Set([...(s[2] || []), ...(s[3] || [])])) if (q.seat && gap(q, this.me) < 1.25 && ![...this.people, ...this.folk()].some((e) => gap(e, q) < 0.35 || (e.goal && gap(e.goal, q) < 0.3)) && (!best || gap(q, this.me) < gap(best, this.me))) best = q; return best; }
  act() { if (this.gun.have) return null; return this.acts.find((a) => a.v.near && gap(a, this.me) < (a.kind === 'atm' ? 1.3 : 1.7)) || null; }
  hint() { if (this.sitting) return '<div>Walk to get up</div>'; const a = this.act(); if (a) return `<div>E: ${{ atm: 'take 500 ₽ out', darts: 'throw a dart', run: 'run', press: 'bench press, one more', lift: 'lift the dumbbells, one more', box: 'hit the bag' }[a.kind]}</div>`; return !this.gun.have && this.seatNear() ? '<div>E: sit down</div>' : ''; }
  use() {
    if (this.sitting || this.gun.have) return false; const a = this.act(); if (!a) { const s = this.seatNear(); if (!s) return false; this.sitting = { x: s.x, z: s.z, back: s.via || s }; this.G.player.teleport(s.x, s.z, s.face + PI); return true; } const { st } = this;
    if (a.kind === 'atm') { if (st.card < 500) this.subs(`The machine is out of your money: ${st.card} ₽ left.`, 4); else { st.card -= 500; st.money += 500; this.keep(); this.hud(); this.subs(`You took out 500 ₽. In the bank: ${st.card} ₽`, 4); } return true; }
    const N = this.data.numbers; const host = this.clerk(a.v); const say = (n, extra = '') => { const w = N[n - 1]; this.subs(`<div class="ru" lang="${this.lang}">${w.ru}</div><div>${w.tr} · ${w.en}</div>${extra}`, 4); if (host && !this.quiet()) { host.talk = 0.8; this.speak(w.ru, host, () => 0.9, this.voice(w.ru, host)); } };
    if (a.kind === 'darts') { const g = this.game && this.t - this.game.t < 40 && this.game.n < 3 ? this.game : (this.game = { n: 0, sum: 0 }); const n = 1 + Math.floor(Math.random() * 20); g.n++; g.sum += n; g.t = this.t; say(n, `<div class="tip">Dart ${g.n} of 3, together ${g.sum}</div>`); return true; }
    const c = this.count && this.count.a === a && this.t - this.count.t < 9 ? this.count : (this.count = { a, n: 0 }); if (this.t - (c.t ?? -9) < 0.35) return true; c.n++; c.t = this.t; this.dip = 1; if (c.n > 20) { this.count = null; if (host) this.react(host, 'done'); return true; } say(c.n); return true;
  }
  // ---------- every frame ----------
  tick(dt, now) {
    this.t += dt; if ((this.scan -= dt) < 0) { this.scan = 0.5; const d = (v) => (this.here(v) ? -1 : gap(v.center, this.me)); const order = [...this.list].sort((a, b) => d(a) - d(b)); order.forEach((v, i) => { const on = i < 2 && d(v) < (v.live ? GONE : LIVE); if (v.live && !on) this.clear(v); v.live = on; if (v.host?.npc) this.show(v.host, on); }); this.want(); this.busyRoom = this.list.some((v) => v.near && v.groups.length > 1); }
    for (const v of this.list) if (v.live) this.run(v, dt); else v.near = false;
    for (const e of this.staff) if (e.npc?.alive && e.venue.live) { e.up = 0; if (e.held > 0) { e.held -= dt; this.turn(e, e.facing || this.me, dt); if (e.held <= 0) e.facing = null; } else this.turnTo(e, e.facing ? Math.atan2(e.facing.x - e.x, e.facing.z - e.z) : e.home, dt * 3); this.pose(e, dt, now); }
    for (const e of this.people) { if (e.free) continue; if (!e.npc.alive) { if (!e.down) { e.down = true; const g = e.group; if (g) { g.people = g.people.filter((q) => q !== e); this.drop(g, 3.4); } } continue; } if (e.down) { this.retire(e); continue; }
      this.walk(e, dt); if (e.leaving && !e.path && e.held <= 0) { e.leaving += dt; if (this.hidden(e) || e.leaving > 25) { this.retire(e); continue; } if (e.leaving > 9 && e.leaving < 9 + dt * 1.5) { const l = e.leaving; const o = pick(e.venue.out); this.send(e, { x: o.x, z: o.z }); e.leaving = l; } } this.pose(e, dt, now); if (e.up) e.npc.position.y += e.up; }
    this.listen(dt); this.murmur(dt); const p = this.G.player; if (this.sitting) { const k = p.keys; if (k.KeyW || k.KeyS || k.KeyA || k.KeyD || k.Space) this.stand(); else { k.KeyC = true; p.position.x = this.sitting.x; p.position.z = this.sitting.z; p.vel.set(0, 0, 0); } } if (this.dip > 0) { this.dip = Math.max(0, this.dip - dt * 2.4); this.G.camera.position.y -= Math.sin(this.dip * PI) * 0.09; }
  }
  run(v, dt) {
    const was = v.near; v.near = this.here(v); if (v.near && !was) { v.nextC = Math.min(v.nextC, 5); v.nextG = Math.max(v.nextG, 8); } if (v.cool > 0) { v.cool -= dt; return; }
    if (v.near && this.gun.have && v.groups.length + v.line.length) { if ((v.gunT += dt) > 2 && !this.now && !this.quiet()) { v.gunT = 0; const e = this.people.filter((q) => q.venue === v && !q.free && q.npc.alive).sort((a, b) => gap(a, this.me) - gap(b, this.me))[0]; this.flee(v, 2.4); if (e) this.react(e, 'gun'); return; } } else v.gunT = 0;
    if (v.groups.length < v.max && (v.nextG -= dt) < 0) v.nextG = this.table(v, !v.near) ? (v.near ? rnd(14, 30) : 0.4) : 2; if (v.line.length < (v.near && v.queue.length > 1 ? 2 : 1) && (v.nextC -= dt) < 0) v.nextC = this.customer(v, !v.near) ? (v.near ? rnd(9, 20) : 1) : 2;
    const h = v.host; if (h?.npc?.alive && v.near && !this.now && !this.quiet() && !v.line[0]?.i && gap(h, this.me) < 3 && this.t - (this.greeted[h.id] ?? -1e9) > 400) { this.greeted[h.id] = this.t; h.held = 4; this.react(h, h.id); }
    v.line.forEach((g, k) => { const e = g.people[0]; if (e.path || e.held > 0) return; if (g.look > 0) { g.look -= dt; return; } const s = k ? v.queue[Math.min(k, v.queue.length) - 1] : v.order; if (g.spot !== s) { g.spot = s; this.send(e, s); } });
    const f = v.line[0]; if (f && v.near && f !== this.focus && this.ready(f) && (f.idle += dt) > 40) { f.dead = true; this.served(v, f); }
    for (const g of [...v.groups]) { if (g.wait > 0) g.wait -= dt; const on = g.people.every((e) => e.at && !e.path); if (!on) continue; const busy = g === this.focus || g.i > 0; if (v.near && !busy && (g.life -= dt) < 0) { this.drop(g); continue; }
      if (g !== this.focus && !g.lone && (g.fake -= dt) < 0) { g.fake = rnd(2.2, 4.6); const e = pick(g.people); for (const q of g.people) q.facing = q === e ? g.people.find((x) => x !== e) : e; if (e.held <= 0) e.talk = rnd(1.2, 2.6); }
      if (v.near && !g.lone && !g.poked && g.people.some((e) => gap(e, this.me) < 1.15)) { if ((g.poke = (g.poke || 0) + dt) > 6 && !this.now && !this.quiet()) { g.poked = true; this.react(g.people.slice().sort((a, b) => gap(a, this.me) - gap(b, this.me))[0], 'close'); } } }
  }
}
export { OPEN, WHERE };
