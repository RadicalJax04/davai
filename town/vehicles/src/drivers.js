// AI drivers: follow a list of waypoints ({x, z, v, stopAt?, rev?}) with pure-pursuit steering through the same car
// physics as the player (so collisions, snow and damage are shared), keep their lane speed, slow for bends, stop at
// stop signs (full stop, then go when the junction is clear), traffic lights and an active rail crossing, brake for
// anything in the lane ahead (cars, other modules' trucks, people, the player), and honk if blocked by the player.
import { horn } from './audio.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Driver {
  constructor(ctx, car, pts, opt = {}) {
    this.ctx = ctx; this.car = car; this.pts = pts; this.i = 1; this.opt = opt; this.done = false; this.wait = 0; this.stopped = null; this.blockedT = 0; this.honkT = 0;
    this.onDone = opt.onDone || null; this.vmax = opt.vmax || 99; this.name = opt.name || 'driver'; car.driver = this; car.role = 'ai'; car.asleep = false; car.engine = true;
    this.stunT = 0;
  }
  get target() { return this.pts[Math.min(this.i, this.pts.length - 1)]; }
  update(dt) {
    const c = this.car; const I = c.input; if (this.done) { I.throttle = 0; I.brake = 1; return; }
    if (c.health <= 0) { I.throttle = 0; I.brake = 1; I.steer = 0; return; }
    if (this.stunT > 0) { this.stunT -= dt; I.throttle = 0; I.brake = 1; return; }
    const p = this.pts; const rev = !!this.target.rev; const sp = c.speed; const asp = Math.abs(sp);
    // reference point: front axle forward, rear axle in reverse
    const f = c.fwd(); const rx = rev ? c.pos.x : c.pos.x + f.x * c.S.wb, rz = rev ? c.pos.z : c.pos.z + f.z * c.S.wb;
    // advance waypoints we've passed
    while (this.i < p.length) { const t = p[this.i]; const prev = p[this.i - 1]; const sx = t.x - prev.x, sz = t.z - prev.z; const L = Math.hypot(sx, sz) || 1;
      const along = ((rx - prev.x) * sx + (rz - prev.z) * sz) / L; const tight = t.stopAt || t.rev || this.i === p.length - 1; if (along >= L - (tight ? 0.4 : 1.5) || (Math.hypot(t.x - rx, t.z - rz) < (tight ? 0.6 : 2.2))) {
        if (t.stopAt && !this.cleared(t) && along < L + 1.0) break; /* past the line by a metre = committed */ if (t.rev !== p[Math.min(this.i + 1, p.length - 1)]?.rev && Math.abs(sp) > 0.3 && this.i < p.length - 1) break; this.i++; this.stopped = null; } else break; }
    if (this.i >= p.length) { this.done = true; I.throttle = 0; I.brake = 1; I.steer = 0; this.onDone?.(this); return; }
    const t = p[this.i];
    // pure pursuit look-ahead along the polyline
    const ld = clamp(3 + asp * 0.7, 3, 11); const aim = this.lookAhead(rx, rz, ld);
    let ang = Math.atan2(aim.x - rx, aim.z - rz); let head = c.h; if (rev) head = wrap(head + Math.PI);
    const alpha = wrap(ang - head); let steer = Math.atan2(2 * c.S.wb * Math.sin(alpha), ld) / 0.62; if (rev) steer = -steer;
    I.steer = clamp(steer, -1, 1);
    // speed: lane limit, bend, remaining distance (stop at stops / the end), obstacles
    let v = Math.min(t.v ?? 8, this.vmax) * (rev ? 0.8 : 1); v = Math.min(v, rev ? 1.8 : 99);
    v = Math.min(v, Math.max(2.5, 20 * (1 - Math.min(1, Math.abs(alpha) / 0.7))));
    v = Math.min(v, this.turnLimit(rx, rz));
    const stopD = this.distToStop(rx, rz); if (stopD != null) v = Math.min(v, Math.sqrt(Math.max(0, 2 * 2.6 * (stopD - 0.3))));
    const ob = this.ctx.obstacle(c, rev); if (ob) { v = Math.min(v, Math.sqrt(Math.max(0, 2 * (ob.person ? 6 : 3.2) * (ob.d - (ob.person ? 2.4 : 1.6))))); } // people: emergency braking
    // honk at the player in the way (or at their car) after a few seconds stuck
    if (ob && ob.player && asp < 0.5) { this.blockedT += dt; this.honkT -= dt; if (this.blockedT > 2.5 && this.honkT <= 0) { this.honkT = 5 + Math.random() * 3; this.ctx.honk(c, 0.5 + Math.random() * 0.5); } } else this.blockedT = 0;
    // controller (signed for reverse)
    const want = rev ? -v : v; const err = want - sp;
    I.reverse = rev && (sp < 0.3 || want < 0);
    if (rev) { if (err < -0.1) { I.throttle = clamp(-err * 0.5, 0, 0.6); I.brake = 0; } else if (err > 0.15) { I.throttle = 0; I.brake = clamp(err * 0.6, 0, 1); } else { I.throttle = 0.05; I.brake = 0; } }
    else { if (err > 0.1) { I.throttle = clamp(err * 0.35, 0, 0.85); I.brake = 0; } else if (err < -0.2) { I.throttle = 0; I.brake = clamp(-err * 0.35, 0.1, 1); } else { I.throttle = 0.05; I.brake = 0; } }
    if (v < 0.05 && asp < 0.4) { I.throttle = 0; I.brake = 1; }
    I.handbrake = false;
  }
  lookAhead(x, z, ld) {
    const p = this.pts; let acc = 0; let px = x, pz = z;
    for (let k = this.i; k < p.length; k++) { const q = p[k]; if (!!q.rev !== !!p[this.i].rev) return { x: px, z: pz }; const d = Math.hypot(q.x - px, q.z - pz); if (acc + d >= ld) { const r = (ld - acc) / d; return { x: px + (q.x - px) * r, z: pz + (q.z - pz) * r }; } acc += d; px = q.x; pz = q.z; }
    return { x: px, z: pz };
  }
  // slow down for bends / junction turns ahead: v at a corner of angle th, reachable with ~2.6 m/s2 of braking
  turnLimit(x, z) {
    const p = this.pts; let acc = Math.hypot(p[this.i].x - x, p[this.i].z - z); let lim = 99;
    for (let k = this.i; k < p.length - 1 && acc < 45; k++) { if (k > this.i) acc += Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z);
      const a = p[k - 1] || { x, z }, b = p[k], c = p[k + 1]; const th = Math.abs(wrap(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z)));
      if (th < 0.15) continue; const vt = Math.max(3.2, 11 * (1 - th / 1.8)); lim = Math.min(lim, Math.sqrt(vt * vt + 2 * 2.6 * acc)); }
    return lim;
  }
  // distance to the next point we must stop at (an uncleared control, the end of the route, a direction change)
  distToStop(x, z) {
    const p = this.pts; const t0 = p[this.i], pr = p[this.i - 1] || t0; const sx = t0.x - pr.x, sz = t0.z - pr.z; const L0 = Math.hypot(sx, sz);
    let acc = L0 > 0.1 ? Math.max(0, L0 - ((x - pr.x) * sx + (z - pr.z) * sz) / L0) : Math.hypot(t0.x - x, t0.z - z); // along the lane: never negative past the line
    for (let k = this.i; k < p.length; k++) { const q = p[k]; if (k > this.i) acc += Math.hypot(q.x - p[k - 1].x, q.z - p[k - 1].z);
      if (q.stopAt && !this.cleared(q)) return acc; if (k === p.length - 1) return q.vend ? null : acc; if (p[k + 1] && !!p[k + 1].rev !== !!q.rev) return acc; if (acc > 45) return null; }
    return null;
  }
  // may we pass this control point now?
  cleared(t) {
    const s = t.stopAt; const R = this.ctx.roads; if (!s) return true;
    if (s.type === 'rail') return !R.railActive(s.node);
    let type = s.type;
    if (type === 'signal') { const from = t.from || this.fromNode(t); const st = R.signal(s.node, from); if (st === 'flashred') type = 'stop'; else { if (st === 'green') return true; if (st === 'yellow' && Math.abs(this.car.speed) > 6) return true; return false; } }
    if (type === 'stop') { // full stop for 1.2 s, then go when nothing else is inside the junction
      const near = Math.hypot(t.x - this.car.pos.x - this.car.fwd().x * this.car.S.wb, t.z - this.car.pos.z - this.car.fwd().z * this.car.S.wb) < 2.5;
      if (!near) return false; if (Math.abs(this.car.speed) > 0.3) return false;
      if (!this.stopped || this.stopped.t !== t) this.stopped = { t, at: this.ctx.now() };
      if (this.ctx.now() - this.stopped.at < 1.2) return false;
      const n = R.nodes.get(s.node); return !this.ctx.anyCarNear(n.x, n.z, 9, this.car);
    }
    return true;
  }
  fromNode(t) { const k = this.pts.indexOf(t); for (let j = k; j >= 0; j--) if (this.pts[j].node) return this.pts[j].node; const n = this.ctx.roads.nearestNode(this.pts[Math.max(0, k - 1)].x, this.pts[Math.max(0, k - 1)].z); return n?.id; }
}

// corridor test helper used by the module: is `pos` in front of the car within the lane?
export function ahead(car, x, z, rev, maxD, halfW = 1.5) {
  const f = car.fwd(); const s = rev ? -1 : 1; const ox = rev ? car.pos.x - f.x * car.S.rear : car.pos.x + f.x * car.S.front, oz = rev ? car.pos.z - f.z * car.S.rear : car.pos.z + f.z * car.S.front;
  const dx = x - ox, dz = z - oz; const along = (dx * f.x + dz * f.z) * s; if (along < -0.5 || along > maxD) return null;
  // bend the corridor with the steering a little
  const lat = dx * f.z - dz * f.x - car.steer * along * 0.35 * s; if (Math.abs(lat) > halfW) return null; return Math.max(0, along);
}
export { horn };
