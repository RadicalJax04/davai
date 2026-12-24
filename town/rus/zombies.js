// Zombies, brought over from the house game: same bodies, falls, sounds, damage and waves, on this map. Loaded only when the mode starts.
// They walk up from the street, bang on the door if you hide inside, force it, and shout about it in Russian the whole time.
import * as THREE from 'three';
import { loadPerson, Body, Walker } from './assets/zombies/body.js';
import { RAPIER, DT, G as MASK } from './assets/zombies/physics.js';
import { Audio as Sounds } from './assets/zombies/audio.js';
import { LINES, VOICES } from './assets/zombies/lines.js';
import { route, free } from './crowd.js';
const V = THREE.Vector3; const rnd = (a, b) => a + Math.random() * (b - a); const { clamp } = THREE.MathUtils; const NORMAL = 3; const MOST = 10; const BODIES = 5; const HURT = { head: 100, chest: 36, hips: 34 }; const ALIVE = 10;
const KINDS = [{ glb: 'zed1', speed: 0.85, lean: 0.16, tilt: 0.28, drag: 'L', reach: [1, 0.55], voice: 1 }, { glb: 'zed2', speed: 1.35, lean: 0.24, tilt: -0.2, drag: null, reach: [0.75, 0.9], voice: 1.55 }, { glb: 'zed3', speed: 0.68, lean: 0.12, tilt: 0.12, drag: 'R', reach: [0.35, 0.95], voice: 0.74 }];
const el = (id, css) => { const o = document.createElement('div'); o.id = id; o.className = 'u'; o.style.cssText = css; o.hidden = true; document.body.appendChild(o); return o; };

class Zombie {
  constructor(app, body, nav, kind) { this.app = app; this.b = body; this.w = new Walker(app, body, nav); this.free = true; this.kind = kind; body.mesh.castShadow = body.mesh.receiveShadow = true; }
  get pos() { return this.b.pos; }
  spawn(x, z, o, who) { this.free = false; this.dead = false; this.hp = 100; this.state = 'hunt'; this.t = 0; this.next = 0; this.style = o; this.who = who; this.moan = rnd(0, 3); this.swear = rnd(4, 9); this.saw = false; this.hitT = 0; this.lost = 0; this.D = 99; this.b.p = { ...this.b.goal }; const g = this.app.prey(); this.w.solid = true; this.w.place(x, this.app.world.ground(x, z), z, Math.atan2(g.x - x, g.z - z)); this.w.rate = 3.4; this.b.root.visible = true; this.b.frame(0); }
  shot(h, d) {
    const A = this.app; A.audio.flesh(h.point);
    if (this.dead) { const r = this.b.rag; const L = r?.L[h.part]; if (L) { r.t = 0; r.set = false; for (const o of r.list) { o.body.setBodyType(0, true); o.body.setAngularDamping(2.2); o.body.setLinearDamping(0.15); } L.body.applyImpulseAtPoint({ x: d.x * 14, y: d.y * 14 + 3, z: d.z * 14 }, h.point, true); } return; }
    this.hp -= HURT[h.part] ?? 20; const s = Math.sin(this.b.yaw); const c = Math.cos(this.b.yaw); this.b.flinch.x += (d.x * s + d.z * c) * 0.5; this.b.flinch.y += (d.x * c - d.z * s) * 0.4 + rnd(-0.2, 0.2); this.hitT = 0.35;
    if (this.hp <= 0) return this.die(h, d); if (!A.shout(this, 'hit')) A.audio.zombie(this.b.joint('head'), 'hurt', this.style.voice);
  }
  die(h, d) { const A = this.app; this.dead = true; this.t = 0; const k = h.part === 'head' ? 9 : 26; A.world.around(this.pos); this.b.fall({ x: Math.sin(this.b.yaw) * this.w.v, z: Math.cos(this.b.yaw) * this.w.v }, h.part, h.point, { x: d.x * k, y: d.y * k + 2, z: d.z * k }); this.w.solid = false; A.audio.zombie(this.b.vis, 'die', this.style.voice); A.killed(this); }
  remove() { this.b.dropRag(); this.b.root.visible = false; this.free = true; this.dead = false; this.w.solid = false; }
  tick(dt, all) {
    const A = this.app; const b = this.b; const w = this.w; const o = this.style; this.t += dt; this.hitT -= dt; if ((this.moan -= dt) < 0) { this.moan = rnd(3.5, 9); A.audio.zombie(b.joint('head'), 'moan', o.voice); }
    const g = A.prey(); const dx = g.x - this.pos.x; const dz = g.z - this.pos.z; const D = this.D = Math.hypot(dx, dz); const reach = A.driving() ? 1.9 : 0.92;
    w.want = o.speed * (this.hitT > 0 ? 0.15 : 1 + clamp((D - 5) / 8, 0, 1) * 1.1); // out here the distances are longer than in the house: they hurry until they are close
    if (!this.saw && D < 16 && this.sees(g)) { this.saw = true; A.shout(this, 'spot'); } else if ((this.swear -= dt) < 0) { this.swear = rnd(5, 11); if (D < 26) A.shout(this, this.state === 'bang' || this.saw ? 'chase' : 'spot'); }
    if (this.state === 'bang') { // at a closed door: a few blows, then it gives
      const d = this.d; w.faceTo(d.x, d.z, dt); w.move(0, 0, dt); w.v = 0; if (d.open) { this.state = 'hunt'; this.next = 0; return; }
      if (this.t > 0.62) { this.t = 0; this.strike = 1; const p = { x: d.x, y: this.pos.y + 1.2, z: d.z }; if (--this.bang < 0) { A.force(d); A.audio.bash(p, 1); } else A.audio.bash(p, 0.6); } return;
    }
    if (this.state === 'bite') { w.faceTo(g.x, g.z, dt, 6); w.move(0, 0, dt); w.v = 0; if (!this.bit && this.t > 0.42) { this.bit = true; if (D < reach + 0.2 && this.sees(g)) A.hurt(17, this); } if (this.t > 1.15) { this.state = 'hunt'; this.next = 0; } return; }
    if (D < reach && Math.abs(g.y - this.pos.y) < 1.3 && this.sees(g)) { this.state = 'bite'; this.t = 0; this.bit = false; A.audio.zombie(b.joint('head'), 'bite', o.voice); return; }
    if ((this.next -= dt) < 0 && A.may()) { this.next = clamp(D * 0.16, 0.35, 1.6); if (D < 2.2 && w.nav.clear(this.pos.x, this.pos.z, g.x, g.z)) { w.path = [[this.pos.x, this.pos.z], [g.x, g.z]]; w.i = 1; w.to = null; } else w.go(g.x, g.z); }
    w.step(dt, all, (d) => { this.state = 'bang'; this.d = d; this.t = 0; this.bang = Math.round(rnd(3, 5)); }); if (w.stuck > 1.6) { w.stuck = 0; this.next = 0; }
    this.lost = w.v < 0.15 && this.state === 'hunt' && D > 3 ? this.lost + dt : Math.max(0, this.lost - dt); if ((this.lost > 6 || D > 60) && !A.seen(this)) this.remove(); // wedged somewhere or left behind: the next wave has another one
  }
  sees(g) { const p = this.pos; const d = new V(g.x - p.x, 0, g.z - p.z); const L = d.length(); return L < 0.1 || this.app.driving() || !this.app.world.ray({ x: p.x, y: p.y + 1.25, z: p.z }, d.normalize(), L); }
  frame(dt) {
    const b = this.b; const w = this.w; const o = this.style; if (this.free) return; if (this.dead) { if (!b.rag?.set || !b.rag.shown) { b.frame(dt); if (b.rag) b.rag.shown = b.rag.set; } return; } const v = w.v; const g = b.gait(v, dt, { cycle: 0.72, grow: 0.35, drag: o.drag }); const s = Math.sin(b.breath * 1.1); const r = o.reach; g.lean += o.lean + 0.03 * s; g.side += 0.09 * Math.sin(b.phase * Math.PI * 2 + 0.7) * Math.min(1, v * 2); g.hr = o.tilt + 0.06 * Math.sin(b.breath * 0.8); g.hp = -o.lean * 0.7 + 0.05 * s; g.hy = 0.12 * Math.sin(b.breath * 0.5); g.drop += 0.025;
    const near = clamp(1.5 - this.D / 3, 0.25, 1); g.Lx = 1.35 * r[0] * near + 0.1 + 0.08 * s; g.Rx = 1.35 * r[1] * near + 0.1 - 0.08 * s; g.Le = 0.35 + 0.25 * r[1]; g.Re = 0.35 + 0.25 * r[0]; g.Lz = g.Rz = 0.12; g.Ly = g.Ry = 0.12; let k = 6;
    if (this.state === 'bang') { this.strike = Math.max(0, (this.strike || 0) - dt * 2.6); g.Lx = 1.9 - this.strike; g.Rx = 1.9 - 0.9 * this.strike; g.Le = g.Re = 1.25 - 0.8 * this.strike; g.lean += 0.12 * this.strike; k = 16; } else if (this.state === 'bite') { const t = this.t; const q = t < 0.3 ? -t / 0.3 * 0.5 : t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.5); g.lean += 0.34 * q; g.Lx = g.Rx = 1.45 + 0.15 * q; g.Le = g.Re = 0.95 - 0.75 * Math.max(0, q); g.hp = -0.35 * q; g.hz = 0.08 * Math.max(0, q); g.LFz = 0.16; k = 15; }
    b.frame(dt, k);
  }
}

/** the walls near a falling body, and the ground; nothing is simulated while nobody is falling */
class Walls {
  constructor(G) { this.G = G; this.w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); this.w.timestep = DT; this.have = new Map(); this.slab(0, -0.15, 0, 400); }
  slab(x, top, z, r) { return this.w.createCollider(RAPIER.ColliderDesc.cuboid(r, 0.5, r).setTranslation(x, top - 0.5, z).setFriction(0.9).setCollisionGroups(MASK.STATIC)); }
  around(p) {
    const y = this.ground(p.x, p.z); if (y > -0.14) { const k = `${Math.round(p.x)},${Math.round(p.z)}`; if (!this.have.has(k)) this.have.set(k, this.slab(p.x, y, p.z, 2.5)); }
    for (const c of this.G.world.allColliders()) { if (this.have.has(c) || p.x < c[0] - 6 || p.x > c[2] + 6 || p.z < c[1] - 6 || p.z > c[3] + 6) continue; const top = c[4] ?? 2.4; if (top < 0) continue; this.have.set(c, this.w.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.01, (c[2] - c[0]) / 2), (top + 1) / 2, Math.max(0.01, (c[3] - c[1]) / 2)).setTranslation((c[0] + c[2]) / 2, (top - 1) / 2, (c[1] + c[3]) / 2).setFriction(0.7).setCollisionGroups(MASK.STATIC))); }
  }
  forget() { for (const c of this.have.values()) this.w.removeCollider(c, false); this.have.clear(); }
  ground(x, z) { return this.G.world.groundAt(x, z); }
  collide(p, r) { return this.G.world.collide(p, r); }
  ray(o, d, max) { const h = this.G.world.raycast(new V(o.x, o.y, o.z), d, max, { people: false }); return h ? { t: h.distance, point: h.point, normal: h.normal } : null; }
}

/** K is what rus/index.js hands over: the pistol, the crowd, and how to clear the street and fill it again */
export class Zombies {
  constructor(K) {
    this.K = K; const G = this.G = K.G; this.scene = G.scene; this.list = []; this.active = false; this.p = new V(); this.level = NORMAL; this.talking = []; this.last = ''; this.acc = 0; this.forced = new Set(); this.settings = { volume: 1 }; this.camera = G.camera; this.player = { get feet() { return G.player.position; } }; this.audio = new Sounds(this);
    const T = this; this.nav = { get doors() { return G.town._town.doors; }, clear: (x, z, tx, tz) => { const n = Math.ceil(Math.hypot(tx - x, tz - z) / 0.15); for (let i = 1; i < n; i++) { const c = { x: x + (tx - x) * i / n, z: z + (tz - z) * i / n }; const a = c.x; const b = c.z; if (G.world.collide(c, 0.2) && Math.hypot(c.x - a, c.z - b) > 0.02) return false; } return true; }, route: (x, z, tx, tz) => { T.routed = true; const r = route(x, z, tx, tz); return r && r.length > 1 ? [[x, z], ...r.slice(1, -1).map((q) => [q.x, q.z]), [tx, tz]] : [[x, z], [tx, tz]]; } };
    this.red = el('zred', 'position:fixed;inset:0;z-index:38;pointer-events:none;opacity:0;transition:opacity .15s;background:radial-gradient(ellipse at center,#5a060000 38%,#5a0600cc 100%)'); this.over_ = el('zover', 'position:fixed;inset:0;z-index:50;background:#0b0505;display:grid;place-items:center;text-align:center;font-size:clamp(38px,5vw,64px);font-weight:650'); this.say_ = el('zsay', 'position:fixed;left:28px;bottom:120px;max-width:min(560px,42vw);background:#0f1218b8;padding:8px 18px;border-left:4px solid #6f8f3a;pointer-events:none'); this.note_ = el('znote', 'position:fixed;right:28px;top:26px;text-align:right;text-shadow:0 1px 4px #000;pointer-events:none');
    addEventListener('keydown', (e) => { if (e.code === 'KeyZ' && !e.repeat && this.again && K.on && !K.typing) this.start(); });
  }
  async load() {
    if (this.ready) return; await RAPIER.init(); this.world = new Walls(this.G); this.gltf = await Promise.all(KINDS.map((k) => loadPerson(k.glb))); this.secs = await (await fetch('rus/assets/zombies/say/secs.json')).json(); this.clips = {};
    for (const g of this.gltf) g.scene.traverse((o) => { if (o.isMesh) o.material.envMapIntensity = 0.8; });
    for (const n of [0, 1, 2, 0, 1, 2]) this.add(n);
    const im = this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 5, 4), new THREE.MeshStandardMaterial({ color: '#5a0806', roughness: 0.3 }), 90); im.count = 0; im.frustumCulled = false; this.scene.add(im); this.bits = [];
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = 'rgba(70,4,3,.92)'; for (let i = 0; i < 46; i++) { const a = Math.random() * 7; const d = Math.random() ** 1.7 * 56; const r = (1 - d / 67) * rnd(3, 13); x.beginPath(); x.ellipse(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r * rnd(1, 1.6), r, a, 0, 7); x.fill(); }
    const m = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }); m.map.colorSpace = THREE.SRGBColorSpace; const q = new THREE.PlaneGeometry(1, 1); this.stains = Array.from({ length: 24 }, () => { const o = new THREE.Mesh(q, m); o.visible = false; this.scene.add(o); return o; }); this.stain = 0; this.ready = true;
  }
  add(n) { const z = new Zombie(this, new Body(this, this.gltf[n], KINDS[n].glb), this.nav, n); this.list.push(z); return z; }

  // ---------------- on and off
  async start() {
    if (this.active || this.starting) return; this.starting = true; try { if (!this.ready) this.note('Zombies are on their way…', 9); await this.load(); } finally { this.starting = false; }
    this.active = true; this.again = false; this.level = clamp(+(localStorage['town.zombies'] || NORMAL), 1, MOST); this.rate(); this.kills = 0; this.wave = 0; this.hp = 100; this.calm = 9; this.over = false; this.timer = rnd(4, 7); this.K.clear(); this.audio.start(); this.note('<b>Zombies</b><br>Click to shoot, R to reload', 6); this.K.changed?.();
  }
  stop() {
    if (!this.active) return; this.active = false; for (const z of this.list) if (!z.free) z.remove(); this.world.forget(); this.forced.clear(); this.talking = []; this.bits = []; this.drops.count = 0; for (const s of this.stains) s.visible = false; this.G.player.freeze('zombies', false); this.over_.hidden = true; this.red.hidden = true; this.say_.hidden = true; this.audio.ctx?.suspend?.(); this.K.back(); this.K.changed?.();
  }
  rate() { this.much = Math.max(0, (this.level - NORMAL) / (MOST - NORMAL)); this.live = Math.min(ALIVE, Math.round(4 + 10 * this.much)); }
  setLevel(v) { this.level = clamp(+v, 1, MOST); this.rate(); if (this.active) this.timer = Math.min(this.timer, this.gap()); }
  gap() { const g = rnd(28, 75); return this.level < NORMAL ? g * NORMAL / this.level : g * 0.03 ** this.much; }

  // ---------------- what they need to know
  prey() { const c = this.G.modules.vehicles?.S?.player; return c ? this.p.set(c.centre.x, this.G.player.position.y, c.centre.z) : this.p.copy(this.G.player.position); }
  driving() { return !!this.G.modules.vehicles?.S?.player; }
  get alive() { return this.list.filter((z) => !z.free && !z.dead); }
  may() { return !this.routed; }
  force(d) { this.forced.add(d.id); this.G.town.doors.set(d.id, true); }
  /** a forced door stays open while one of them is in it (asked by the door loop in index.js) */
  door(d) { if (!this.active || !this.forced.has(d.id)) return false; if (this.alive.some((z) => Math.hypot(z.pos.x - d.x, z.pos.z - d.z) < 2.4)) return true; this.forced.delete(d.id); return false; }
  seen(z) { const c = this.camera; const d = z.b.vis.clone().sub(c.position); d.y += 1; const L = d.length(); if (L < 1.2) return true; d.normalize(); return d.dot(new V(0, 0, -1).applyQuaternion(c.quaternion)) > 0.55 && L < 45 && !this.world.ray(c.position, d, L); }

  /** does this way lead through a locked door (then it starts inside a building nobody can leave) */
  shut(p) { return this.nav.doors.some((d) => d.locked && p.some((b, i) => { if (!i) return false; const a = p[i - 1]; const ux = b.x - a.x; const uz = b.z - a.z; const t = clamp(((d.x - a.x) * ux + (d.z - a.z) * uz) / (ux * ux + uz * uz || 1), 0, 1); return Math.hypot(a.x + ux * t - d.x, a.z + uz * t - d.z) < d.w / 2; })); }

  // ---------------- waves
  /** a spot in the open they can walk from, out of your sight if there is one */
  place() {
    const g = this.prey(); const W = this.K.inside; const home = W(g.x, g.z); let c = g; if (home) c = [...this.nav.doors].filter((d) => !d.locked).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0] || g; let spare = null; const t = { b: { vis: new V() } };
    for (let i = 0, n = 0; i < 90 && n < 8; i++) { const a = rnd(0, Math.PI * 2); const r = home ? rnd(6, 14) : rnd(13, 26); const x = c.x + Math.sin(a) * r; const z = c.z + Math.cos(a) * r; if (W(x, z)) continue; const q = { x, z }; if (this.G.world.collide(q, 0.35)) continue; const grid = free(g.x, g.z); if (grid && !free(x, z)) continue; if (grid) { n++; const p = route(x, z, g.x, g.z); if (!p) continue; let L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z); if (L > 60 || this.shut([{ x, z }, ...p])) continue; } t.b.vis.set(x, this.world.ground(x, z), z); if (!this.seen(t)) return q; spare ||= q; }
    return spare;
  }
  spawn(n = 1) {
    const at = this.place(); if (!at) return 0; let got = 0; for (const [dx, dz] of [[0, 0], [0.7, 0.6], [-0.7, 0.8], [0.1, 1.4]].slice(0, n)) { if (this.alive.length >= this.live) break; let F = this.list.filter((z) => z.free); if (!F.length && this.list.length < this.live + 4) F = [this.add(this.list.length % 3)]; if (!F.length) { this.list.filter((z) => z.dead).sort((a, b) => b.t - a.t)[0]?.remove(); F = this.list.filter((z) => z.free); } if (!F.length) break; const z = F[Math.random() * F.length | 0]; const k = KINDS[z.kind]; const p = { x: at.x + dx, z: at.z + dz }; this.G.world.collide(p, 0.3); z.spawn(p.x, p.z, { ...k, speed: k.speed * rnd(0.88, 1.14) }, VOICES[Math.random() * VOICES.length | 0]); got++; } return got;
  }
  killed(z) { this.kills++; this.count(); const o = this.alive.filter((q) => q.pos.distanceTo(z.pos) < 10).sort((a, b) => a.pos.distanceTo(z.pos) - b.pos.distanceTo(z.pos))[0]; if (o) this.shout(o, 'ally'); }
  count() { this.note(`Killed: ${this.kills}<br>Wave ${this.wave}`, 1e9); }
  hurt(n, by) {
    if (this.over || !this.active) return; const P = this.G.player; this.hp -= this.driving() ? n / 2 : n; this.calm = 0; this.pain(true); this.audio.hurt(); const d = new V().subVectors(P.position, by.pos).setY(0).normalize(); P.vel.x += d.x * 2.2; P.vel.z += d.z * 2.2; P.pitch = clamp(P.pitch + rnd(-0.05, 0.03), -1.5, 1.5); P.yaw += rnd(-0.07, 0.07); if (this.hp <= 0) this.lose(by); else if (Math.random() < 0.5) this.shout(by, 'got');
  }
  pain(hit) { const v = 1 - this.hp / 100; this.red.hidden = v <= 0; this.red.style.opacity = String(Math.max(hit ? 0.45 : 0, Math.min(1, v * 1.15))); }
  lose(by) { this.over = true; this.left = 3.2; this.talking = []; this.shout(by, 'got'); if (this.driving()) this.G.modules.vehicles.exit(true); this.G.player.freeze('zombies', true); this.over_.innerHTML = `<div>They got you<br><small style="font-size:22px;font-weight:400">Killed: ${this.kills}. Wave ${this.wave}.</small></div>`; this.over_.hidden = false; }

  // ---------------- the shouting: never more than two at once, never the same line twice in a row
  shout(z, kind) {
    if (this.talking.length >= 2 || this.talking.some((t) => t.z === z)) return false; const L = LINES[kind]; let i; do i = Math.random() * L.length | 0; while (kind + i === this.last); this.last = kind + i; const key = `${z.who}/${kind}${i}`; const D = z.pos.distanceTo(this.prey()); if (D > 34) return false;
    this.talking.push({ z, t: (this.secs[key] || 1.5) + 0.15 }); this.said = [L[i][0], L[i][1]]; const p = z.b.joint('head').clone(); this.play(key, p); this.say_.innerHTML = `<div class="ru" lang="ru" style="font-size:22px">${L[i][0]}</div><small style="color:#c8cedb;font-size:16px">${L[i][1]}</small>`; this.say_.hidden = false; this.sayT = 3.2; return true;
  }
  async play(key, p) { const c = this.audio.ctx; if (!c) return; try { const b = await (this.clips[key] ||= fetch(`rus/assets/zombies/say/${key}.opus`).then((r) => r.arrayBuffer()).then((a) => c.decodeAudioData(a))); if (this.active) this.audio.play(b, p, 1.5, rnd(0.96, 1.04), 4); } catch (e) { delete this.clips[key]; console.warn('zombie voice', key, e.message); } }
  note(h, t) { this.note_.innerHTML = h; this.note_.hidden = !h; this.noteT = t; }

  // ---------------- the pistol
  /** called for every shot; true when a zombie took it */
  shot(o, d, wall) {
    if (!this.active) return false; let who = null; let b = null; const far = wall ? wall.distance : 60; for (const z of this.list) { if (z.free) continue; const h = z.b.hit(o, d, b ? b.t : far); if (h) { b = h; who = z; } } if (!who) return false; const dir = d.clone(); who.shot(b, dir);
    for (let i = 0; i < 15 && this.bits.length < 90; i++) this.bits.push({ p: b.point.clone(), v: new V(rnd(-1, 1), rnd(-0.6, 1.2), rnd(-1, 1)).multiplyScalar(0.6).addScaledVector(dir, rnd(0.3, 2.1)), r: 0.0045 * rnd(0.6, 2), t: rnd(0.35, 0.8) });
    const w = this.world.ray(b.point.clone().addScaledVector(dir, 0.3), dir, 2.6); if (w) { const s = this.stains[this.stain++ % this.stains.length]; s.position.copy(w.point).addScaledVector(w.normal, 0.012); s.quaternion.setFromUnitVectors(new V(0, 0, 1), w.normal); s.rotateZ(rnd(0, 6)); s.scale.setScalar(rnd(0.22, 0.5)); s.visible = true; } return true;
  }

  // ---------------- every frame
  update(dt) {
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note('', 0); if (!this.active || !this.K.on) return; this.routed = false; this.world.tick = (this.world.tick || 0) + 2;
    this.talking = this.talking.filter((t) => (t.t -= dt) > 0); if (this.sayT > 0 && (this.sayT -= dt) <= 0) this.say_.hidden = true;
    if (this.over) { if ((this.left -= dt) < 0) { this.stop(); this.K.wake(); this.again = true; this.note('Press <b>Z</b> to go again', 20); } return; }
    if ((this.calm += dt) > 5 && this.hp < 100) { this.hp = Math.min(100, this.hp + dt * 14); this.pain(); } else if (this.calm > 0.3 && this.calm < 0.3 + dt * 2) this.pain();
    const up = this.alive; const all = up.map((z) => z.w); for (const z of up) { z.tick(dt, all); if (this.over) return; } let falling = false; for (const z of this.list) if (z.dead) { z.t += dt; if (z.b.rag && !z.b.rag.set) falling = true; }
    if (falling) { this.acc = Math.min(this.acc + dt, 6 * DT); while (this.acc >= DT) { this.acc -= DT; for (const z of this.list) if (z.dead) z.b.stepRag(); this.world.w.step(); } }
    const dead = this.list.filter((z) => z.dead).sort((a, b) => b.t - a.t); if (dead.length && (dead.length > BODIES || dead[0].t > 45) && (dead.length > BODIES + 1 || !this.seen(dead[0]))) dead[0].remove();
    if (!up.length || (this.much && up.length < this.live)) this.timer -= dt; if (this.timer < 0) { const n = this.much > 0.5 ? 3 : this.wave < 1 ? 1 : 1 + (Math.random() * Math.min(3, 0.8 + (this.wave + 1) * 0.4) | 0); if (this.spawn(n)) { this.wave++; this.timer = this.gap(); this.count(); } else this.timer = 1; }
    for (const z of this.list) z.frame(dt); this.audio.frame();
    if (this.bits.length || this.drops.count) { const M = new THREE.Matrix4(); this.bits = this.bits.filter((b) => (b.t -= dt) > 0); this.bits.forEach((b, i) => { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); const r = b.r * Math.min(1, b.t * 6); this.drops.setMatrixAt(i, M.makeScale(r, r, r).setPosition(b.p)); }); this.drops.count = this.bits.length; this.drops.instanceMatrix.needsUpdate = true; }
  }
}
