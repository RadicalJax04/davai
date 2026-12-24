// NPC bodies + the scripted daily-routine runner (CONTRACTS.md section 5). No AI here.
import * as THREE from 'three';
import { gltf } from './realism.js';
import { hm } from './clock.js';

const WALK = 1.35; const RUN = 3.2;
const FLOOR_PEOPLE = new Set(['P03', 'P05', 'P06', 'P07', 'P08', 'P09', 'P11']);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export class Npc {
  constructor(G, def, gl) {
    this.G = G; this.def = def; this.id = def.id; this.person = def.person || def; this.name = def.name || this.person.name || def.id; this.title = this.person.title || def.title || '';
    this.root = gl.scene; this.root.name = 'npc:' + this.id; this.position = this.root.position; this.heading = 0;
    this.health = 100; this.maxHealth = 100; this.alive = true; this.state = 'idle'; this.controller = null; this._token = null;
    this.zone = null; this.activity = ''; this.visible = true; this.height = def.height || 1.75; this.onHit = null;
    this.path = null; this.goal = null; this._resolve = null; this.speed = WALK; this.waitT = 0; this.routine = this.person.personality?.daily_routine || def.routine || [];
    this.mixer = new THREE.AnimationMixer(this.root); this.actions = {}; this.cur = null;
    for (const clip of gl.animations) this.actions[clip.name] = this.mixer.clipAction(clip);
    const sph = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3);
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.boundingSphere = sph.clone();
      const m = o.material; if (m.name === 'skin') { m.roughness = 0.55; m.envMapIntensity = 0.7; } if (m.name === 'lens') m.envMapIntensity = 1.6; if (m.name === 'clothes') m.envMapIntensity = 0.8; } });
    this.bones = {}; this.root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.flinch = 0; this.flinchDir = 0; this.fall = 0; this.push = new THREE.Vector3();
    this.playAnim('idle', { fade: 0 }); this.mixer.update(Math.random() * 5);
    this.stepIdx = -1; this.stepTarget = null; this.offsite = false;
  }
  get yaw() { return this.heading - Math.PI; }               // contract yaw (0 = facing -z)
  setHeading(h) { this.heading = h; this.root.rotation.y = h; }
  face(t) { const h = typeof t === 'number' ? t + Math.PI : Math.atan2(t.x - this.position.x, t.z - this.position.z); this.turnTo = h; }
  playAnim(name, o = {}) {
    const a = this.actions[name] || this.actions.idle; if (!a) return; const fade = o.fade ?? 0.25;
    if (this.cur === a) return; a.reset(); a.setLoop(o.loop === false ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = o.loop === false;
    a.enabled = true; a.setEffectiveWeight(1); a.play(); if (this.cur && fade > 0) this.cur.crossFadeTo(a, fade, false); else if (this.cur) this.cur.stop();
    this.cur = a; this.animName = name;
  }
  headPos() { return new THREE.Vector3(this.position.x, this.position.y + this.height * 0.93, this.position.z); }
  goTo(target, o = {}) {
    let to = target; if (typeof target === 'string') { const st = this.G.world.station(target); if (st) to = st.pos; else { const z = this.G.world.zone(target); if (!z) return Promise.resolve(false); to = z.center; } }
    if (this._resolve) { this._resolve(false); this._resolve = null; }
    const path = this.G.world.path(this.position, to); if (!path) return Promise.resolve(false);
    this.path = path; this.goal = { target, to, anim: o.anim, yaw: o.yaw }; this.speed = o.run ? RUN : WALK; this.state = 'walking'; this.playAnim('walk');
    return new Promise((res) => { this._resolve = res; });
  }
  stop() { if (this._resolve) { this._resolve(false); this._resolve = null; } this.path = null; if (this.state === 'walking') { this.state = 'idle'; this.playAnim('idle'); } }
  say(text, o = {}) { this.G.hud.bubble(this, text, o.seconds ?? Math.min(9, 2.5 + text.length / 14)); if (this.G.npcs.tts) try { this.G.npcs.tts(text, this); } catch (e) { console.warn(e); } this.G.bus.emit('npc:said', { id: this.id, text }); }
  setRoutine(steps) { this.routine = steps; this.stepIdx = -1; }
  takeControl(owner, force = false) { if (this.controller && !force) return null; this.controller = owner; this._token = owner + ':' + Math.random().toString(36).slice(2); this.stop(); this.G.bus.emit('npc:control', { id: this.id, owner }); return this._token; }
  releaseControl(token) { if (token !== this._token) return false; this.controller = null; this._token = null; this.stepIdx = -1; this.G.bus.emit('npc:control', { id: this.id, owner: null }); return true; }
  damage(amount, info = {}) {
    if (!this.alive) return 0; this.health = Math.max(0, this.health - amount); this.flinch = 1; this.flinchDir = (Math.random() - 0.5);
    if (info.dir) { this.push.set(info.dir.x, 0, info.dir.z).normalize().multiplyScalar(0.25); }
    this.G.bus.emit('npc:damaged', { id: this.id, amount, source: info.source || null, health: this.health, part: info.part || null });
    if (this.onHit) try { this.onHit({ amount, ...info, health: this.health }); } catch (e) { console.error(e); }
    if (this.health <= 0) { this.alive = false; this.stop(); this.state = 'down'; this.G.bus.emit('npc:died', { id: this.id, source: info.source || null }); }
    return this.health;
  }
  heal(n) { this.health = Math.min(this.maxHealth, this.health + n); if (this.health > 0 && !this.alive) { this.alive = true; this.fall = 0; this.state = 'idle'; this.root.rotation.x = 0; } }
  shove(dir, strength = 0.45) { this.push.set(dir.x, 0, dir.z).normalize().multiplyScalar(strength); this.flinch = 0.7; }
  // ray vs a three-part body: legs + torso capsules (as cylinders) and a head sphere
  rayHit(o, d) {
    const p = this.position; const s = this.height / 1.75; let best = null;
    const cyl = (y0, y1, r, part) => { const ox = o.x - p.x; const oz = o.z - p.z; const a = d.x * d.x + d.z * d.z; const b = 2 * (ox * d.x + oz * d.z); const c = ox * ox + oz * oz - r * r; const disc = b * b - 4 * a * c; if (disc < 0 || a < 1e-9) return;
      const t = (-b - Math.sqrt(disc)) / (2 * a); if (t <= 0) return; const y = o.y + d.y * t; if (y < p.y + y0 || y > p.y + y1) return; if (!best || t < best.t) best = { t, part, normal: new THREE.Vector3(ox + d.x * t, 0, oz + d.z * t).normalize() }; };
    if (this.state === 'down') { cyl(0, 0.35, 0.5, 'torso'); return best; }
    cyl(0, 0.86 * s, 0.17, 'legs'); cyl(0.86 * s, 1.47 * s, 0.23, 'torso');
    const hc = new THREE.Vector3(p.x, p.y + 1.62 * s, p.z); const oc = o.clone().sub(hc); const b = oc.dot(d); const c = oc.lengthSq() - 0.115 * 0.115; const disc = b * b - c;
    if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0 && (!best || t < best.t)) best = { t, part: 'head', normal: o.clone().addScaledVector(d, t).sub(hc).normalize() }; }
    return best;
  }
  update(dt) {
    const G = this.G; if (!this.visible) return;
    // movement along the path
    if (this.path && this.state === 'walking') {
      const tgt = this.path[0]; const dx = tgt.x - this.position.x; const dz = tgt.z - this.position.z; const dist = Math.hypot(dx, dz);
      // wait if the player stands right in the way
      const pp = G.player.position; const pdx = pp.x - this.position.x; const pdz = pp.z - this.position.z; const pd = Math.hypot(pdx, pdz);
      const blocked = pd < 0.75 && (pdx * dx + pdz * dz) / Math.max(1e-6, dist * pd) > 0.5;
      if (blocked) { this.waitT += dt; if (this.waitT > 0.4 && this.animName !== 'idle') this.playAnim('idle'); if (this.waitT > 2.5 && !this._said) { this._said = true; this.say(['Scuse me.', 'Pardon me, boss.', 'Coming through.'][hash(this.id) % 3], { seconds: 2 }); } }
      else {
        if (this.waitT > 0.4) this.playAnim('walk'); this.waitT = 0; this._said = false;
        const step = this.speed * dt;
        if (dist <= step) { this.position.x = tgt.x; this.position.z = tgt.z; this.path.shift(); if (!this.path.length) this.arrive(); }
        else { this.position.x += (dx / dist) * step; this.position.z += (dz / dist) * step; this.turnTo = Math.atan2(dx, dz); }
      }
      if (this.actions.walk && this.cur === this.actions.walk) this.cur.timeScale = this.speed / WALK;
      // stuck recovery: no progress for 4 s (and not waiting for the player) -> hop to the next waypoint
      if (!blocked) { this.stuckT = (this.stuckT || 0) + dt; if (this.stuckT > 1) { const moved = this._sp ? Math.hypot(this._sp.x - this.position.x, this._sp.z - this.position.z) : 1; this._sp = { x: this.position.x, z: this.position.z }; this.stuckN = moved < 0.3 ? (this.stuckN || 0) + 1 : 0; this.stuckT = 0;
        if (this.stuckN >= 4 && this.path?.length) { console.warn(`[npcs] ${this.id} stuck at ${this.position.x.toFixed(1)},${this.position.z.toFixed(1)}; skipping a waypoint`); const p = this.path.shift(); this.position.x = p.x; this.position.z = p.z; this.stuckN = 0; if (!this.path.length) this.arrive(); } } }
    } else if (this.state === 'walking' && !this.path) { this.state = 'idle'; this.playAnim('idle'); }
    if (this.push.lengthSq() > 1e-5) { const k = Math.min(1, dt * 8); this.position.x += this.push.x * k; this.position.z += this.push.z * k; this.push.multiplyScalar(1 - k); G.world.collide(this.position, 0.28); }
    this.position.y = G.world.groundAt(this.position.x, this.position.z);
    if (this.turnTo != null) { const d = angDiff(this.heading, this.turnTo); const s = Math.min(Math.abs(d), dt * 6); this.setHeading(this.heading + Math.sign(d) * s); if (Math.abs(d) < 0.01) this.turnTo = null; }
    this.mixer.update(dt);
    // procedural hit reaction (on top of the clip) and the fall when health hits 0
    if (this.flinch > 0) { this.flinch = Math.max(0, this.flinch - dt * 3); const sp = this.bones.spine_02; if (sp) { sp.rotation.x -= 0.35 * this.flinch; sp.rotation.z += 0.25 * this.flinch * this.flinchDir; } }
    if (this.state === 'down' && this.fall < 1) { this.fall = Math.min(1, this.fall + dt * 1.8); this.root.rotation.x = -this.fall * Math.PI / 2 * 0.98; this.position.y += 0.15 * Math.sin(this.fall * Math.PI); if (this.fall >= 1) this.playAnim('idle'); }
    const zn = G.world.zoneAt(this.position.x, this.position.z); if (zn !== this.zone) { if (this.zone) G.bus.emit('zone:exit', { zone: this.zone, who: this.id }); this.zone = zn; G.bus.emit('zone:enter', { zone: zn, who: this.id }); }
  }
  arrive() {
    this.path = null; const goal = this.goal; this.state = 'idle'; this.playAnim(goal?.anim || 'idle');
    if (goal?.anim) this.state = goal.anim === 'work' ? 'working' : goal.anim === 'sit' ? 'sitting' : goal.anim === 'talk' ? 'talking' : 'idle';
    if (goal?.yaw != null) this.face(goal.yaw);
    this.G.bus.emit('npc:arrived', { id: this.id, zone: this.zone, target: goal?.target });
    if (this._resolve) { const r = this._resolve; this._resolve = null; r(true); }
  }
}

export class Npcs {
  constructor(G) { this.G = G; this.map = new Map(); this.tts = null; this.meta = {}; }
  list() { return [...this.map.values()]; }
  get(id) { return this.map.get(id) || null; }
  async spawn(def) {
    const G = this.G; const file = def.model && def.model.includes('/') ? def.model : `models/people/${def.model || def.id}.glb`;
    const gl = await gltf.loadAsync(file);
    const n = new Npc(G, { ...def, height: def.height || this.meta[def.model || def.id]?.height_m }, gl);
    const at = def.at || G.world.spawnPoints.parking; n.position.set(at.x, G.world.groundAt(at.x, at.z), at.z); n.setHeading((at.yaw ?? 0) + Math.PI);
    if (def.routine) n.routine = def.routine; n.managed = def.routine !== undefined || !!def.person;
    G.scene.add(n.root); this.map.set(n.id, n); G.bus.emit('npc:spawned', { id: n.id });
    return n;
  }
  remove(id) { const n = this.map.get(id); if (!n) return; n.stop(); this.G.scene.remove(n.root); this.map.delete(id); }
  // ---------------- routine runner ----------------
  shiftEnd(n) { return FLOOR_PEOPLE.has(n.id) ? hm('14:30') : hm('15:30'); }
  plan(n, t) { // -> { kind:'off' } or { kind:'step', idx, step }
    const C = this.G.clock; const r = n.routine; if (!r || !r.length) return { kind: 'free' };
    if (!C.isOpenDay(t)) return { kind: 'off' };
    const m = C.minuteOfDay(t); const first = hm(r[0].time) - 10; const leave = Math.max(hm(r[r.length - 1].time) + 45, this.shiftEnd(n));
    if (m < first || m >= leave) return { kind: 'off', leaving: m >= leave };
    let idx = 0; for (let i = 0; i < r.length; i++) if (hm(r[i].time) <= m) idx = i;
    return { kind: 'step', idx, step: r[idx] };
  }
  targetFor(n, step) {
    const W = this.G.world; const home = n.person.home_zone;
    const st = W.stations.find((s) => s.person === n.id && s.zone === step.zone);
    if (st) return { pos: st.pos, yaw: st.yaw, anim: st.anim, station: st.id };
    const spots = W.visit[step.zone] || []; if (!spots.length) { const z = W.zone(step.zone); return { pos: z ? z.center : W.spawnPoints.parking, yaw: 0, anim: 'idle' }; }
    // pick a spot not taken by someone else heading there
    const taken = new Set(this.list().filter((o) => o !== n && o.stepTarget).map((o) => `${o.stepTarget.pos.x},${o.stepTarget.pos.z}`));
    const start = hash(n.id + step.zone) % spots.length;
    for (let k = 0; k < spots.length; k++) { const s = spots[(start + k) % spots.length]; if (!taken.has(`${s[0]},${s[1]}`)) return { pos: { x: s[0], z: s[1] }, yaw: s[2], anim: s[3] || (step.zone === home ? 'work' : (/talk|check|meet|review|with/i.test(step.activity) ? 'talk' : 'idle')) }; }
    const s = spots[start]; return { pos: { x: s[0] + 0.5, z: s[1] + 0.5 }, yaw: s[2], anim: 'idle' };
  }
  place(n, tgt) { n.stop(); n.position.set(tgt.pos.x, this.G.world.groundAt(tgt.pos.x, tgt.pos.z), tgt.pos.z); n.setHeading(tgt.yaw + Math.PI); n.turnTo = null; n.playAnim(tgt.anim || 'idle', { fade: 0 }); n.state = tgt.anim === 'sit' ? 'sitting' : tgt.anim === 'work' ? 'working' : 'idle'; }
  // snap everyone to where they should be right now (load / time jump)
  settle() { for (const n of this.list()) { n.stepIdx = -2; this.runOne(n, true); } }
  runOne(n, snap = false) {
    if (n.controller || !n.alive || !n.managed) return; const G = this.G; const p = this.plan(n, G.clock.t);
    if (p.kind === 'free') return;
    if (p.kind === 'off') {
      if (snap || !n.visible) { n.visible = n.root.visible = false; n.stepIdx = -1; n.stepTarget = null; n.offsite = true; return; }
      if (!n.offsite) { n.offsite = true; n.stepTarget = null; n.activity = 'Going home'; const door = G.world.spawnPoints.main_door;
        n.goTo(door).then((ok) => { if (ok) return n.goTo(G.world.spawnPoints.parking); return false; }).then((ok) => { if (ok && n.offsite) { n.visible = n.root.visible = false; } }); }
      return;
    }
    if (n.offsite || !n.visible) { // arrive for the day: appear at the car, walk in
      n.offsite = false; n.visible = n.root.visible = true; const pk = G.world.spawnPoints.parking;
      if (!snap) { n.position.set(pk.x + ((hash(n.id) % 5) - 2) * 0.3, G.world.groundAt(pk.x, pk.z), pk.z + ((hash(n.id + 'z') % 5) - 2) * 0.5); n.stepIdx = -1; }
    }
    if (p.idx === n.stepIdx) return;
    n.stepIdx = p.idx; const step = p.step; const tgt = this.targetFor(n, step); n.stepTarget = tgt; n.activity = step.activity;
    G.bus.emit('npc:activity', { id: n.id, zone: step.zone, activity: step.activity });
    if (snap) { this.place(n, tgt); return; }
    n.goTo(tgt.pos, { anim: tgt.anim, yaw: tgt.yaw }).then((ok) => { if (!ok && !n.path && !n.controller && n.stepTarget === tgt) { console.warn(`[npcs] ${n.id}: no path to ${step.zone}, placing`); this.place(n, tgt); } });
  }
  update(dt) {
    this._acc = (this._acc || 0) + dt; if (this._acc > 0.5) { this._acc = 0; for (const n of this.list()) this.runOne(n); }
    for (const n of this.list()) n.update(dt);
  }
  toJSON() { const o = {}; for (const n of this.list()) o[n.id] = { health: n.health, alive: n.alive }; return o; }
}
