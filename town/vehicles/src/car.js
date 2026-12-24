// A car: the glb model (modules/vehicles/models, built by _build/cars/car.py; the events van reused when present),
// arcade-realistic physics (bicycle model with a grip budget: throttle, brake, reverse, handbrake, speed-sensitive
// steering, low grip on snow / slush), wheel spin + steer, doors, lights (head / brake / reverse), damage without
// crumple (dents pushed into the body mesh, smoke, broken lights, a dead engine) and an oriented box for collisions.
// Coordinates: x = east, z = south (game/CONTRACTS.md). Heading h: the car faces (sin h, cos h); rotation.y = h.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader(); const cache = new Map();
export const MODEL_URL = (name) => new URL(`../models/${name}.glb`, import.meta.url).href;
const VAN_URL = MODEL_URL('suv_grey'); // no van here

// per kind: body extents along the car (rear/front from the rear axle), width, wheelbase, wheel radius, driver eye, door
export const SPECS = {
  sedan: { rear: 1.08, front: 3.80, w: 1.84, h: 1.44, wb: 2.82, r: 0.335, eye: [0.36, 1.16, 1.36], seat: [0.4, 1.35], mass: 1500, power: 3.6, top: 46 },
  suv: { rear: 1.02, front: 3.78, w: 1.92, h: 1.76, wb: 2.85, r: 0.37, eye: [0.36, 1.46, 1.40], seat: [0.42, 1.35], mass: 1900, power: 3.4, top: 44 },
  pickup: { rear: 1.42, front: 4.45, w: 2.0, h: 1.94, wb: 3.55, r: 0.39, eye: [0.36, 1.60, 1.64], seat: [0.42, 1.55], mass: 2300, power: 3.8, top: 45 },
  van: { rear: 2.2, front: 5.17, w: 2.3, h: 3.0, wb: 3.95, r: 0.41, eye: [0.55, 2.05, 3.35], seat: [0.55, 3.4], mass: 3600, power: 2.4, top: 33 },
};
export const kindOf = (model) => (model.startsWith('pickup') ? 'pickup' : model.startsWith('suv') ? 'suv' : model === 'van' ? 'van' : 'sedan');

async function loadModel(model) {
  if (!cache.has(model)) {
    const url = model === 'van' ? VAN_URL : MODEL_URL(model);
    cache.set(model, loader.loadAsync(url).catch((e) => { if (model === 'van') return loadModel('suv_grey'); throw e; }));
  }
  return cache.get(model);
}
export const preload = (models) => Promise.all(models.map((m) => loadModel(m).catch(() => null)));

const tmpV = new THREE.Vector3(); const tmpV2 = new THREE.Vector3();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const angWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

let carSeq = 0;
export class Car {
  static async create(G, opt) { const gl = await loadModel(opt.model); const c = new Car(G, opt, gl.scene.clone(true)); return c; }
  constructor(G, opt, root) {
    this.G = G; this.id = opt.id || 'car' + (++carSeq); this.model = opt.model; this.kind = kindOf(opt.model === 'van' && !root.getObjectByName('van') ? 'suv' : opt.model);
    this.S = SPECS[this.kind]; this.owner = opt.owner || null; this.label = opt.label || 'Car'; this.role = opt.role || 'parked'; // parked | player | ai
    this.root = new THREE.Group(); this.root.name = 'vehicles:' + this.id; this.body = root; this.root.add(root);
    this.nodes = {}; root.traverse((o) => { if (o.name) this.nodes[o.name] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.lights = {}; for (const k of ['lights_head', 'lights_brake', 'lights_reverse', 'lights_marker']) { const n = this.nodes[k]; if (!n) continue; n.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); this.lights[k] = o.material; } }); }
    this.bodyMesh = null; root.traverse((o) => { if (o.isMesh && !this.bodyMesh && (o.name === 'body' || o.parent?.name === 'body' || o.name.startsWith('body'))) this.bodyMesh = o; });
    // state
    this.pos = new THREE.Vector3(opt.x || 0, 0, opt.z || 0); this.h = opt.h || 0; this.vel = new THREE.Vector2(); this.yawRate = 0; this.y = 0; this.pitch = 0; this.roll = 0;
    this.steer = 0; this.wheelAng = 0; this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, reverse: false };
    this.health = opt.health ?? 100; this.dents = opt.dents ? opt.dents.slice() : []; this.broken = { ...(opt.broken || {}) };
    this.headOn = false; this.doorA = 0; this.doorT = 0; this.asleep = this.role === 'parked'; this.locked = !!opt.locked;
    this.lastHit = 0; this.slip = 0; this.rpm = 0.12; this.engine = this.role !== 'parked'; this.horn = false; this.coll = null; this.collArr = null; this.driver = null;
    this.setLight('lights_marker', false); this.setLight('lights_head', false); this.setLight('lights_brake', false); this.setLight('lights_reverse', false);
    for (const d of this.dents) this.applyDent(d, true);
    this.apply();
  }
  get L() { return this.S.rear + this.S.front; }
  get centre() { const c = (this.S.front - this.S.rear) / 2; return tmpV2.set(this.pos.x + Math.sin(this.h) * c, 0, this.pos.z + Math.cos(this.h) * c); }
  get speed() { return this.vel.x * Math.sin(this.h) + this.vel.y * Math.cos(this.h); } // signed forward speed m/s
  fwd() { return { x: Math.sin(this.h), z: Math.cos(this.h) }; }
  left() { return { x: Math.cos(this.h), z: -Math.sin(this.h) }; }   // the car's +X (driver side)
  local(x, z) { const c = Math.cos(this.h), s = Math.sin(this.h); return { x: this.pos.x + x * c + z * s, z: this.pos.z - x * s + z * c }; }
  toLocal(px, pz) { const dx = px - this.pos.x, dz = pz - this.pos.z; const c = Math.cos(this.h), s = Math.sin(this.h); return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  // world corners of the body box (for drawing / AABB)
  corners(pad = 0) { const S = this.S; const w = S.w / 2 + pad; return [[-w, -S.rear - pad], [w, -S.rear - pad], [w, S.front + pad], [-w, S.front + pad]].map(([x, z]) => this.local(x, z)); }
  driverDoor() { return this.local(this.S.w / 2 + 0.75, this.S.seat[1]); }
  setLight(k, on, k2 = 1) {
    const m = this.lights[k]; if (!m) return; const c = m.userData.emissive_on || [1, 1, 1];
    if (k === 'lights_marker') m.emissive.setRGB(1, 1, 1); else m.emissive.setRGB(c[0], c[1], c[2]);
    const broken = (k === 'lights_head' && this.broken.head) || ((k === 'lights_brake' || k === 'lights_reverse') && this.broken.tail);
    m.emissiveIntensity = on && !broken ? 1.6 * k2 : 0.02; if (broken) m.color.setRGB(0.12, 0.12, 0.12);
  }
  // ---------------- parked collider (AABB) so the player / NPC pushes keep out of a still car
  block() { this.unblock(); const cs = this.corners(0.05); const xs = cs.map((p) => p.x); const zs = cs.map((p) => p.z); const W = this.G.world;
    this.coll = W.addCollider([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), this.S.h]); this.collArr = [...W.dyn].pop(); }
  unblock() { if (this.coll) { this.coll(); this.coll = null; this.collArr = null; } }

  // ---------------- physics step (dt seconds); grip = surface grip 0..1 (dry asphalt 1, slush ~0.55, packed snow ~0.45)
  step(dt, grip) {
    const S = this.S; const I = this.input; const dead = this.health <= 0 || !this.engine;
    let u = this.speed; const sh = Math.sin(this.h), ch = Math.cos(this.h);
    let v = this.vel.x * ch - this.vel.y * sh; // lateral (+ = toward the car's left)
    // ---- longitudinal
    const thr = dead ? 0 : I.throttle; const top = S.top * (this.health < 40 ? 0.55 + this.health / 90 : 1);
    let a = 0;
    if (I.reverse) { a = -thr * S.power * 0.55; if (u < -8) a = 0; }
    else a = thr * S.power * Math.max(0.15, 1 - Math.max(0, u) / top) * (0.75 + 0.25 * grip);
    const brk = I.brake * 9.0 * (0.35 + 0.65 * grip);
    if (brk > 0 && Math.abs(u) > 0.05) a -= Math.sign(u) * brk;
    a -= 0.0042 * u * Math.abs(u) + 0.18 * u * 0.06 + (Math.abs(u) > 0.05 ? Math.sign(u) * 0.12 : 0); // drag + rolling
    if (I.handbrake) a -= Math.sign(u) * Math.min(Math.abs(u) / dt, 4.5 * grip);
    const u0 = u; u += a * dt; if (brk > 0 && Math.sign(u) !== Math.sign(u0) && Math.abs(u0) > 0) u = 0;
    if (!thr && !I.reverse && Math.abs(u) < 0.08) u = 0;
    // ---- steering (speed sensitive, rate limited)
    const maxSt = 0.62 * (1 / (1 + Math.abs(u) / 14));
    const st = clamp(I.steer, -1, 1) * maxSt; this.steer += clamp(st - this.steer, -dt * 2.6, dt * 2.6);
    // ---- yaw + lateral: the tyres pull the car toward rolling without sliding as fast as the grip allows
    const want = u * Math.tan(this.steer) / S.wb;
    const g = grip * (I.handbrake ? 0.38 : 1);
    this.yawRate += (want - this.yawRate) * Math.min(1, dt * (2.5 + 9 * g)) + (I.handbrake ? this.steer * Math.min(Math.abs(u), 12) * 0.12 * dt : 0);
    // lateral: the grip budget (mu*g) caps how fast sideways speed can be killed
    const latCap = 9.81 * (0.95 * g + 0.05) * dt * 1.15; const dv = clamp(-v, -latCap, latCap); v += dv;
    // centrifugal slip beyond the budget: on low grip the car carries on sideways a bit (understeer / drift)
    const need = Math.abs(u * this.yawRate); const budget = 9.81 * (0.9 * g + 0.1);
    if (need > budget) { const over = (need - budget) / Math.max(need, 1e-3); v -= Math.sign(this.yawRate * u) * over * Math.abs(u) * 0.9 * dt * 3; this.yawRate *= 1 - over * 0.25 * dt * 10; }
    this.slip = Math.min(1, Math.abs(v) / 3 + (I.handbrake && Math.abs(u) > 3 ? 0.5 : 0) + (brk > 4 && Math.abs(u) > 6 && grip < 0.7 ? 0.35 : 0) + (thr > 0.8 && Math.abs(u) < 5 && grip < 0.6 && !dead ? 0.45 : 0));
    this.h = angWrap(this.h + this.yawRate * dt);
    const s2 = Math.sin(this.h), c2 = Math.cos(this.h);
    this.vel.set(s2 * u + c2 * v, c2 * u - s2 * v);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.y * dt;
    this.wheelAng += (u / S.r) * dt;
    const targetRpm = dead ? 0 : clamp(0.12 + Math.abs(u) / top * 0.75 + thr * 0.25 - Math.floor(Math.abs(u) / 13) * 0.18, 0.1, 1);
    this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 4);
  }
  // ground following: rear/front axle heights from the world's ground (truck well ramp etc.)
  settle(dt) {
    const W = this.G.world; const S = this.S; const f = this.fwd(); const l = this.left();
    const gr = W.groundAt(this.pos.x, this.pos.z); const fx = this.pos.x + f.x * S.wb, fz = this.pos.z + f.z * S.wb; const gf = W.groundAt(fx, fz);
    const gl = W.groundAt(this.pos.x + f.x * S.wb / 2 + l.x * S.w / 2.4, this.pos.z + f.z * S.wb / 2 + l.z * S.w / 2.4); const grr = W.groundAt(this.pos.x + f.x * S.wb / 2 - l.x * S.w / 2.4, this.pos.z + f.z * S.wb / 2 - l.z * S.w / 2.4);
    const y = (gr + gf) / 2; const p = Math.atan2(gf - gr, S.wb); const r = Math.atan2(gl - grr, S.w / 1.2);
    const k = Math.min(1, dt * 10); this.y += (y - this.y) * (Math.abs(y - this.y) > 0.6 ? 1 : k); this.pitch += (p - this.pitch) * k; this.roll += (r - this.roll) * k;
  }
  apply() {
    this.root.position.set(this.pos.x, this.y, this.pos.z);
    this.root.rotation.set(0, 0, 0); this.root.rotateY(this.h); this.root.rotateX(-this.pitch); this.root.rotateZ(this.roll + clamp(-this.yawRate * this.speed * 0.004, -0.05, 0.05));
    for (const k of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const w = this.nodes[k]; if (w) w.rotation.x = this.wheelAng; }
    for (const k of ['steer_FL', 'steer_FR']) { const n = this.nodes[k]; if (n) n.rotation.y = this.steer; }
    const d = this.nodes.door_driver; if (d) { if (this.kind === 'van') d.position.z = (d.userData.z0 ??= d.position.z) - this.doorA * 0.78; else d.rotation.y = -this.doorA * 1.05; }
  }
  // doors: open -> close animation (simplified: swing out, swing back)
  doorCycle(holdMs = 500) { this.doorT = 1; this.doorHold = 0.38 + holdMs / 1000; } // game-time, see animate()
  animate(dt) {
    if (this.doorHold > 0) { this.doorHold -= dt; if (this.doorHold <= 0) this.doorT = 0; }
    if (this.doorA !== this.doorT) { this.doorA += clamp(this.doorT - this.doorA, -dt * 3.2, dt * 3.2); }
    const u = this.speed;
    this.setLight('lights_brake', this.headOn || (this.input.brake > 0.1 && Math.abs(u) > 0.2) || (this.role !== 'parked' && this.engine && Math.abs(u) < 0.2), (this.input.brake > 0.1 || Math.abs(u) < 0.2) && this.role !== 'parked' ? 1 : 0.35);
    this.setLight('lights_reverse', this.input.reverse && u < 0.1 && this.engine);
    this.setLight('lights_head', this.headOn); this.setLight('lights_marker', this.headOn);
  }
  // ---------------- damage
  // impact at a world point with a local normal speed; returns the damage done
  impact(px, pz, nx, nz, sp) {
    if (sp < 1.6) return 0; const lp = this.toLocal(px, pz); const ln = this.toLocalDir(nx, nz);
    const dmg = Math.min(60, (sp - 1.5) * (sp - 1.5) * 0.55); this.health = Math.max(0, this.health - dmg); this.lastHit = performance.now();
    const depth = Math.min(0.16, 0.015 + sp * 0.009);
    const d = [+lp.x.toFixed(2), 0.7, +lp.z.toFixed(2), +ln.x.toFixed(2), +ln.z.toFixed(2), +depth.toFixed(3)];
    this.dents.push(d); if (this.dents.length > 14) this.dents.shift(); this.applyDent(d);
    if (sp > 5.5 && lp.z > this.S.front - 0.9) this.broken.head = true;
    if (sp > 5.5 && lp.z < -this.S.rear + 0.7) this.broken.tail = true;
    return dmg;
  }
  toLocalDir(x, z) { const c = Math.cos(this.h), s = Math.sin(this.h); return { x: x * c - z * s, z: x * s + z * c }; }
  // push the body skin in around a local point (no crumple: a shallow dent with a smooth falloff)
  applyDent(d) {
    const m = this.bodyMesh; if (!m) return; const [lx, , lz, nx, nz, depth] = d;
    if (!m.userData.ownGeo) { m.geometry = m.geometry.clone(); m.userData.ownGeo = true; }
    const pos = m.geometry.attributes.position; const R = 0.55 + depth * 2;
    // body mesh space = car space (the body node sits at the root with no transform)
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (y < 0.2) continue;
      const dd = Math.hypot(x - lx, z - lz, (y - 0.75) * 0.8); if (dd > R) continue;
      const k = depth * (1 - dd / R) ** 2;
      pos.setXYZ(i, x + nx * k, y - k * 0.25, z + nz * k);
    }
    pos.needsUpdate = true; m.geometry.computeVertexNormals();
  }
  toJSON() { return { id: this.id, model: this.model, owner: this.owner, label: this.label, x: +this.pos.x.toFixed(2), z: +this.pos.z.toFixed(2), h: +this.h.toFixed(3), health: Math.round(this.health), dents: this.dents, broken: this.broken }; }
}
