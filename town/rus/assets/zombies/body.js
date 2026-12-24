// Copied from the house game (js/body.js); the walking uses the town's own walls and doors.
// A person: skinned body with a procedural gait (feet planted by leg IK), a capsule that shoves furniture, bullet hit test per limb, and a jointed ragdoll run by the physics engine.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RAPIER, DT, G } from './physics.js';
const V = THREE.Vector3, Q = THREE.Quaternion, E = THREE.Euler, clamp = THREE.MathUtils.clamp, C38 = Math.cos(38 * Math.PI / 180), S38 = Math.sin(38 * Math.PI / 180), cache = new Map(), X = new V(1, 0, 0), one = new V(1, 1, 1), tv = new V(), tq = new Q(), te = new E();
export const loadPerson = async n => { if (!cache.has(n)) cache.set(n, new GLTFLoader().loadAsync(`rus/assets/zombies/${n}.glb`)); return cache.get(n); };
const KEYS = ['drop', 'hz', 'roll', 'lean', 'twist', 'side', 'hp', 'hy', 'hr', 'Lx', 'Ly', 'Lz', 'Le', 'Rx', 'Ry', 'Rz', 'Re', 'LFx', 'LFy', 'LFz', 'LFp', 'RFx', 'RFy', 'RFz', 'RFp'], FOOT = /F[xyzp]$/;
export const STAND = { drop: .012, hz: 0, roll: 0, lean: .02, twist: 0, side: 0, hp: 0, hy: 0, hr: 0, Lx: .02, Ly: -.32, Lz: -.02, Le: .30, Rx: .02, Ry: -.32, Rz: -.02, Re: .30, LFx: 0, LFy: 0, LFz: .02, LFp: 0, RFx: 0, RFy: 0, RFz: -.03, RFp: 0 };
const EN = { L: new V(C38, S38, 0), R: new V(C38, -S38, 0) };
// part, starts at, ends at, radius, kg, parent, swing limit, spring | bullets: region
const PARTS = [['hips', 'hips', 'chest', .115, 16, null], ['chest', 'chest', 'neck', .135, 22, 'hips', .55, 160], ['head', 'head', 'top', .088, 5, 'chest', .6, 18], ...['L', 'R'].flatMap(s => [['arm' + s, 'arm' + s, 'fore' + s, .047, 2.4, 'chest', 1.5, 9], ['fore' + s, 'fore' + s, 'tip' + s, .038, 1.7, 'arm' + s], ['thigh' + s, 'thigh' + s, 'shin' + s, .078, 8.5, 'hips', 1.0, 60], ['shin' + s, 'shin' + s, 'foot' + s, .052, 4.5, 'thigh' + s]])];
export class Body {
  constructor(app, gltf, name) {
    this.app = app; this.name = name; const r = this.root = new THREE.Group(), g = clone(gltf.scene); r.add(g); this.bones = {}; g.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) this.mesh = o; }); this.mesh.frustumCulled = false; r.updateMatrixWorld(true); this.rest = {}; for (const [k, b] of Object.entries(this.bones)) this.rest[k] = b.getWorldPosition(new V());
    this.h = +(g.children.find(o => o.userData.height)?.userData.height || 1.78); const s = this.s = this.h / 1.78, R = this.rest; R.top = new V(0, this.h, 0); for (const k of ['L', 'R']) { const q = k === 'L' ? 1 : -1; R['tip' + k] = R['hand' + k].clone().add(new V(q * S38, -C38, 0).multiplyScalar(.15 * s)); }
    this.l1 = R.thighL.distanceTo(R.shinL); this.l2 = R.shinL.distanceTo(R.footL); this.hipDy = R.hips.y - R.thighL.y; this.p = { ...STAND }; this.goal = { ...STAND }; this.phase = Math.random(); this.pos = new V(); this.vis = new V(); this.yaw = 0; this.vy = 0; this.flinch = new V(); this.breath = Math.random() * 9;
    this.e = { name, node: r, kind: 'person', mid: new V(0, 1, 0), awake: true, zr: null }; r.visible = false; app.scene.add(r); app.gfx?.addPerson(this.mesh, this.e);
  }
  /** one pose, in plain numbers: arms hang at 0 and swing forward with x, out with z; feet are placed, the legs follow */
  apply() {
    const p = this.p, B = this.bones, R = this.rest, s = this.s; B.hips.position.set(0, R.hips.y - p.drop * s, p.hz * s); B.hips.rotation.set(0, 0, p.roll); const f = this.flinch;
    B.spine.rotation.set(p.lean * .5 + f.x * .4, p.twist * .4 + f.y * .4, p.side * .5); B.chest.rotation.set(p.lean * .5 + f.x * .6, p.twist * .6 + f.y * .6, p.side * .5 + f.z); B.neck.rotation.set(p.hp * .35, p.hy * .35, p.hr * .4); B.head.rotation.set(p.hp * .65 - f.x * .5, p.hy * .65, p.hr * .6);
    for (const k of ['L', 'R']) {
      const q = k === 'L' ? 1 : -1; B['arm' + k].quaternion.setFromEuler(te.set(-p[k + 'x'], q * p[k + 'y'], q * (p[k + 'z'] - .62), 'XYZ')); B['fore' + k].quaternion.setFromAxisAngle(EN[k], -p[k + 'e']);
      const H = R['thigh' + k], F = R['foot' + k], dz = p[k + 'Fz'] * s - p.hz * s + F.z, dy = F.y + p[k + 'Fy'] * s - (H.y - p.drop * s), dx = p[k + 'Fx'] * s, D = clamp(Math.hypot(dy, dz), .12, this.l1 + this.l2 - .002), a = Math.atan2(dz, -dy), kn = Math.PI - Math.acos(clamp((this.l1 ** 2 + this.l2 ** 2 - D * D) / (2 * this.l1 * this.l2), -1, 1)), th = a + Math.acos(clamp((this.l1 ** 2 + D * D - this.l2 ** 2) / (2 * this.l1 * D), -1, 1));
      B['thigh' + k].quaternion.setFromEuler(te.set(-th, 0, Math.atan2(dx, -dy) - p.roll, 'ZXY')); B['shin' + k].rotation.set(kn, 0, 0); B['foot' + k].rotation.set(th - kn + p[k + 'Fp'], 0, 0);
    }
    if (this.blend > 0) { const k = 1 - this.blend; for (const [n, b] of Object.entries(B)) { const o = this.grab[n]; b.quaternion.slerpQuaternions(o.q, tq.copy(b.quaternion), k * k * (3 - 2 * k)); if (n === 'hips') b.position.lerpVectors(o.p, tv.copy(b.position), k * k * (3 - 2 * k)); } }
  }
  /** walking: v m/s, style changes how it looks */
  gait(v, dt, st = {}) {
    const g = this.goal, m = Math.min(1, v / .35), Lc = (st.cycle || .82) + (st.grow ?? .42) * v; this.phase = (this.phase + dt * v / Lc / this.s) % 1; const duty = v > 2 ? .42 : .62, A = Lc * duty / 2;
    for (const [k, o] of [['L', 0], ['R', .5]]) { const p = (this.phase + o) % 1, drag = st.drag === k; let z, y = 0, r = 0; if (p < duty) { const t = p / duty; z = A * (1 - 2 * t); r = drag ? .25 : t < .2 ? -.28 * (1 - t / .2) : t > .62 ? .75 * ((t - .62) / .38) ** 1.4 : 0; y = t > .62 ? .095 * ((t - .62) / .38) ** 1.4 * (drag ? .3 : 1) : 0; } else { const t = (p - duty) / (1 - duty), e = t * t * (3 - 2 * t); z = A * (2 * e - 1); y = drag ? .035 : .095 * (1 - t) ** 2 + Math.sin(t * Math.PI) * (.055 + .05 * Math.max(0, v - 1.3)); r = drag ? .5 : .75 * (1 - t) ** 1.5 - .28 * t * t; } g[k + 'Fz'] = z * m + STAND[k + 'Fz'] * (1 - m); g[k + 'Fy'] = y * m; g[k + 'Fp'] = r * m; g[k + 'Fx'] = 0; }
    const w = this.phase * Math.PI * 2, c = Math.cos(w); g.drop = STAND.drop + m * (.030 + .016 * Math.cos(2 * w + .6) + .03 * Math.max(0, v - 1.6)); g.hz = 0; g.roll = m * .035 * Math.sin(w); g.twist = -m * .10 * c; g.side = -g.roll * 1.2; g.lean = STAND.lean + m * (.03 + .05 * Math.max(0, v - 1)); const sw = m * (.30 + .22 * Math.max(0, v - 1)); g.Lx = STAND.Lx - sw * c; g.Rx = STAND.Rx + sw * c; g.Le = STAND.Le + m * .12 + Math.max(0, v - 1.6) * .8 - sw * .3 * c; g.Re = STAND.Re + m * .12 + Math.max(0, v - 1.6) * .8 + sw * .3 * c; g.Lz = g.Rz = STAND.Lz; g.Ly = g.Ry = STAND.Ly; g.hr = 0; return g;
  }
  frame(dt, rate = 9) {
    if (this.rag) return this.fromRag(); const k = 1 - Math.exp(-rate * dt), kf = 1 - Math.exp(-28 * dt); for (const n of KEYS) this.p[n] += (this.goal[n] - this.p[n]) * (FOOT.test(n) ? kf : k); this.flinch.multiplyScalar(Math.exp(-7 * dt)); this.breath += dt; if (this.blend > 0) this.blend = Math.max(0, this.blend - dt / 1.5);
    this.vis.lerp(this.pos, 1 - Math.exp(-26 * dt)); const l = this.p.lean; this.p.lean += Math.sin(this.breath * 1.7) * .008; this.root.position.copy(this.vis); this.root.rotation.set(0, this.yaw, 0); this.apply(); this.p.lean = l; this.root.updateMatrixWorld(true); this.app.gfx?.movePerson(this.e, this.vis);
  }
  joint(n, o = new V()) { const b = this.bones[n]; if (b) return o.setFromMatrixPosition(b.matrixWorld); const m = this.bones[n === 'top' ? 'head' : 'hand' + n[3]], r = this.rest; return o.copy(r[n]).sub(r[m.name]).applyMatrix4(m.matrixWorld); }
  /** nearest limb a ray goes through: { t, part, point } */
  hit(o, d, max) {
    const a = new V(), b = new V(), u = new V(), w = new V(); let best = null; for (const [part, from, to, r0] of PARTS) { this.joint(from, a); this.joint(to, b); const r = r0 * this.s * 1.06 + (part === 'head' ? .012 : 0); u.subVectors(b, a); w.subVectors(a, o); const uu = u.dot(u), ud = u.dot(d), wu = w.dot(u), wd = w.dot(d), den = uu - ud * ud; let s = clamp(den > 1e-8 ? (ud * wd - wu) / den : 0, 0, 1); const t = s * ud + wd; if (t < 0) continue; s = clamp((t * ud - wu) / uu, 0, 1); const q = w.clone().addScaledVector(u, s).addScaledVector(d, -t).lengthSq(); if (q > r * r) continue; const tt = t - Math.sqrt(r * r - q); if (tt < max && (!best || tt < best.t)) best = { t: tt, part, point: o.clone().addScaledVector(d, tt) }; }
    return best;
  }
  // ---------------------------------------------------------------- ragdoll
  fall(vel, part, at, imp) {
    if (this.rag) return; const w = this.app.world.w, R = this.rest, L = {}, list = [], JD = RAPIER.JointData, W = this.app.world; this.apply(); this.root.updateMatrixWorld(true);
    // arms or head already poking through a wall would be dragged into it: pull them in, and step back from it
    const c0 = this.joint('hips').setY(this.pos.y + 1.2); c0.x = this.pos.x; c0.z = this.pos.z; if (['handL', 'handR', 'top', 'foreL', 'foreR'].some(n => { const q = this.joint(n).setY(c0.y).sub(c0), L = q.length() + .06; return L > .1 && W.ray(c0, q.normalize(), L, G.FIXED); })) { Object.assign(this.p, { Lx: .1, Rx: .1, Le: .3, Re: .3, Lz: 0, Rz: 0, Ly: 0, Ry: 0, lean: 0, side: 0, twist: 0 }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = new V(Math.sin(a), 0, Math.cos(a)), h = W.ray(c0, d, .32, G.FIXED); if (h) this.vis.addScaledVector(d, h.t - .32); } this.root.position.copy(this.vis); }
    this.apply(); this.root.updateMatrixWorld(true); const rq = new Q();
    for (const [n, from, to, r0, kg, par, lim, k] of PARTS) {
      const b = this.bones[from]; const p = b.getWorldPosition(new V()), q = b.getWorldQuaternion(new Q()), d = R[to].clone().sub(R[from]), len = d.length(), r = r0 * this.s; rq.setFromUnitVectors(tv.set(0, 1, 0), d.clone().normalize());
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(vel.x, 0, vel.z).setLinearDamping(.15).setCcdEnabled(!/arm|shin/.test(n)).setAngularDamping(n === 'head' ? 5 : par ? 2.2 : 1.6)); const h = Math.max(.01, len / 2 - r * (n === 'chest' || n === 'hips' ? .55 : .35)), col = w.createCollider(RAPIER.ColliderDesc.capsule(h, r).setTranslation(d.x / 2, d.y / 2, d.z / 2).setRotation(rq).setMass(kg * this.s).setFriction(.9).setRestitution(0).setCollisionGroups(G.RAGDOLL), body); void col;
      if (n.startsWith('shin')) w.createCollider(RAPIER.ColliderDesc.cuboid(.04, .03, .11).setTranslation(d.x, d.y - .035, d.z + .05).setMass(1).setFriction(.8).setCollisionGroups(G.RAGDOLL), body);
      const o = L[n] = { n, body, bone: b, lim, k, par: par && L[par], neutral: n.startsWith('thigh') ? new Q().setFromAxisAngle(X, -.45) : n.startsWith('arm') ? new Q().setFromEuler(new E(-.35, 0, n[3] === 'L' ? -.3 : .3)) : new Q() }; list.push(o);
      if (par) { const a = R[from].clone().sub(R[PARTS.find(x => x[0] === par)[1]]), z = { x: 0, y: 0, z: 0 }; let j; if (n.startsWith('shin')) { j = w.createImpulseJoint(JD.revolute(a, z, X), L[par].body, body, true); j.setLimits(0, 2.3); } else if (n.startsWith('fore')) { j = w.createImpulseJoint(JD.revolute(a, z, EN[n[4]]), L[par].body, body, true); j.setLimits(-2.3, 0); } else j = w.createImpulseJoint(JD.spherical(a, z), L[par].body, body, true); j.setContactsEnabled(false); }
    }
    this.rag = { list, L, t: 0 }; if (part && imp) L[part].body.applyImpulseAtPoint(imp, at, true);
  }
  /** joints that would bend further than a body can are pushed back */
  stepRag() {
    const r = this.rag; if (!r) return; r.t += DT; const h = r.L.hips.body; if (r.set || h.isSleeping()) return; if (r.t > 7) { r.set = true; for (const o of r.list) o.body.setBodyType(RAPIER.RigidBodyType.Fixed, false); return; } if (r.t > 1.2 && r.t < 6 && (r.n = (r.n || 0) + 1) % 12 === 0) for (const o of r.list) { o.body.setAngularDamping(2.2 + (r.t - 1.2) * 9); o.body.setLinearDamping(.15 + (r.t - 1.2) * 1.6); }      // comes to rest instead of twitching
    for (const o of r.list) { if (!o.lim) continue; const a = o.par.body, b = o.body, qa = a.rotation(), qb = b.rotation(); tq.set(qa.x, qa.y, qa.z, qa.w).multiply(o.neutral).invert().multiply(new Q(qb.x, qb.y, qb.z, qb.w)); if (tq.w < 0) tq.set(-tq.x, -tq.y, -tq.z, -tq.w); const ang = 2 * Math.acos(Math.min(1, tq.w)); if (ang < o.lim) continue; tv.set(tq.x, tq.y, tq.z).normalize().applyQuaternion(o.neutral).applyQuaternion(new Q(qa.x, qa.y, qa.z, qa.w)).multiplyScalar(-Math.min(ang - o.lim, .8) * o.k * DT); b.applyTorqueImpulse(tv, true); a.applyTorqueImpulse(tv.negate(), true); }
  }
  fromRag() {
    const L = this.rag.L, B = this.bones, wq = {}, get = n => { const r = L[n].body.rotation(); return wq[n] = new Q(r.x, r.y, r.z, r.w); }; const t = L.hips.body.translation(); this.root.rotation.set(0, 0, 0); this.root.position.set(0, 0, 0); B.hips.position.set(t.x, t.y, t.z); B.hips.quaternion.copy(get('hips')); get('chest'); const mid = wq.hips.clone().slerp(wq.chest, .5), rel = (n, q, p) => B[n].quaternion.copy(p).invert().multiply(q);
    rel('spine', mid, wq.hips); rel('chest', wq.chest, mid); get('head'); const nk = wq.chest.clone().slerp(wq.head, .5); rel('neck', nk, wq.chest); rel('head', wq.head, nk); for (const s of ['L', 'R']) { for (const [n, p] of [['arm', 'chest'], ['fore', 'arm'], ['thigh', 'hips'], ['shin', 'thigh']]) rel(n + s, get(n + s), wq[p === 'chest' || p === 'hips' ? p : p + s]); B['foot' + s].quaternion.setFromAxisAngle(X, .35); B['hand' + s].quaternion.identity(); }
    this.vis.set(t.x, t.y, t.z); this.root.updateMatrixWorld(true); const c = L.chest.body.translation(); this.joint('chest', tv); B.hips.position.add(tv.set(c.x - tv.x, c.y - tv.y, c.z - tv.z).multiplyScalar(.6)); this.root.updateMatrixWorld(true); this.app.gfx?.movePerson(this.e, this.vis);
  }
  dropRag() { if (!this.rag) return; for (const o of this.rag.list) this.app.world.w.removeRigidBody(o.body); this.rag = null; }
  /** climb back to the feet from however the body lies */
  rise(y) {
    const t = this.rag.L.hips.body.translation(), c = this.rag.L.chest.body.translation(); this.fromRag(); this.pos.set(t.x, y, t.z); this.yaw = Math.atan2(c.x - t.x, c.z - t.z); const inv = new THREE.Matrix4().compose(this.pos, tq.setFromAxisAngle(new V(0, 1, 0), this.yaw), one).invert(); this.grab = {}; for (const [n, b] of Object.entries(this.bones)) this.grab[n] = { q: b.quaternion.clone(), p: b.position.clone() };
    const m = inv.multiply(this.bones.hips.matrixWorld), s = new V(); m.decompose(this.grab.hips.p, this.grab.hips.q, s); this.dropRag(); this.vis.copy(this.pos); this.blend = 1; Object.assign(this.p, STAND, { drop: .3, lean: .7 });
  }
}
// ==================================================================== somebody who walks about
export class Walker {
  constructor(app, body, nav, r = .17) {
    this.app = app; this.b = body; this.nav = nav; this.r = r + .08; this.path = null; this.i = 0; this.v = 0; this.want = 1; this.stuck = 0; this.solid = true;
  }
  get pos() { return this.b.pos; }
  place(x, y, z, yaw) { this.b.pos.set(x, y, z); this.b.vis.copy(this.b.pos); this.b.yaw = yaw; this.path = null; this.v = 0; this.stuck = 0; this.sync(true); }
  sync() {}
  go(x, z, y = 0) { this.to = [x, z, y]; this.path = this.nav.route(this.b.pos.x, this.b.pos.z, x, z, this.b.pos.y, y); this.i = 1; this.stuck = 0; return this.path; }
  stop() { this.path = null; }
  get done() { return !this.path || this.i >= this.path.length; }
  turn(yaw, dt, rate = 5) { let d = yaw - this.b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.b.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); }
  faceTo(x, z, dt, rate) { return this.turn(Math.atan2(x - this.b.pos.x, z - this.b.pos.z), dt, rate); }
  /** the closed door this route goes through next, if it is within arm's reach */
  door() { const P = this.path, p = this.b.pos; if (!P) return null; for (const d of this.nav.doors) { if (d.locked || Math.hypot(p.x - d.x, p.z - d.z) > d.w / 2 + .95) continue; let ax = p.x, az = p.z; for (let i = this.i; i < Math.min(P.length, this.i + 3); i++) { const [bx, bz] = P[i], ux = bx - ax, uz = bz - az, t = clamp(((d.x - ax) * ux + (d.z - az) * uz) / (ux * ux + uz * uz || 1), 0, 1); if (Math.hypot(ax + ux * t - d.x, az + uz * t - d.z) < d.w / 2) return d; ax = bx; az = bz; } } return null; }
  open(d) { return d.open; }
  /** dt seconds along the route. others = walkers to keep clear of */
  step(dt, others, onDoor) {
    const b = this.b, p = b.pos; let vx = 0, vz = 0, sp = 0; if (!this.done) {
      let [tx, tz] = this.path[this.i]; while (Math.hypot(tx - p.x, tz - p.z) < .16) { if (++this.i >= this.path.length) break; [tx, tz] = this.path[this.i]; } const d = this.door(), wait = d && !this.open(d); if (wait) onDoor?.(d, dt);
      if (!this.done && !wait) { const dx = tx - p.x, dz = tz - p.z, L = Math.hypot(dx, dz) || 1, off = this.turn(Math.atan2(dx, dz), dt, this.rate || 5.5), k = this.i === this.path.length - 1 ? Math.min(1, L / .35 + .25) : 1; sp = this.want * k * clamp(1.25 - off / 1.3, .08, 1); vx = dx / L * sp; vz = dz / L * sp; }
    }
    for (const o of others) { if (o === this || !o.solid) continue; const dx = p.x - o.pos.x, dz = p.z - o.pos.z, L = Math.hypot(dx, dz); if (L < .5 && L > 1e-3) { const f = (.5 - L) * 3; vx += dx / L * f; vz += dz / L * f; } } const P = this.app.player.feet, ex = p.x - P.x, ez = p.z - P.z, EL = Math.hypot(ex, ez); if (EL < .56 && EL > 1e-3 && Math.abs(P.y - p.y) < 1.2 && !this.rude) { const f = (.56 - EL) * 9, in_ = Math.min(0, (vx * ex + vz * ez) / EL); vx += ex / EL * (f - in_) - ez / EL * in_ * .6; vz += ez / EL * (f - in_) + ex / EL * in_ * .6; }      // goes round you, never through or into you
    this.move(vx, vz, dt); this.v += (Math.min(sp, Math.hypot(this.dx, this.dz) / dt) - this.v) * (1 - Math.exp(-10 * dt));
    if (sp > .15 && Math.hypot(this.dx, this.dz) < sp * dt * .25) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * .5); if (this.stuck > .45 && this.to && this.app.world.tick - (this.again || 0) > 80) { this.again = this.app.world.tick; const k = this.stuck; this.go(...this.to); this.stuck = k; }
  }
  move(vx, vz, dt) {
    const p = this.b.pos, x = p.x, z = p.z; p.x += vx * dt; p.z += vz * dt; if (vx || vz) this.app.world.collide(p, this.r); this.dx = p.x - x; this.dz = p.z - z; const h = this.app.world.ground(p.x, p.z); p.y += clamp(h - p.y, -1.6 * dt, 1.9 * dt);
  }
}
