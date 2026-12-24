// Collisions for the cars: oriented boxes (SAT) against the world's axis-aligned colliders (walls, fences, machines,
// other modules' parked trucks), against each other, against the events / emergency vehicles while they drive
// (kinematic: infinite mass), against steps in the ground (dock edge, truck-well walls) and against people
// (player on foot, co-workers, townspeople, combat bodies). Impacts dent the car and report hits on people.
const E = 0.18; // restitution

function obb(car) { const c = car.centre; const f = car.fwd(); const l = car.left(); return { cx: c.x, cz: c.z, f, l, hw: car.S.w / 2, hl: car.L / 2 }; }
const proj = (b, nx, nz) => b.hw * Math.abs(b.l.x * nx + b.l.z * nz) + b.hl * Math.abs(b.f.x * nx + b.f.z * nz);
// SAT: returns { nx, nz, depth } pushing A out of B, or null
function sat(A, B) {
  let best = null; const dx = A.cx - B.cx, dz = A.cz - B.cz;
  for (const ax of [A.f, A.l, B.f, B.l]) {
    const d = dx * ax.x + dz * ax.z; const o = proj(A, ax.x, ax.z) + proj(B, ax.x, ax.z) - Math.abs(d);
    if (o <= 0) return null; if (!best || o < best.depth) best = { nx: ax.x * Math.sign(d || 1), nz: ax.z * Math.sign(d || 1), depth: o };
  }
  return best;
}
// nearest point of box B to the centre of A (approximate contact point)
function contact(A, B) { const dx = A.cx - B.cx, dz = A.cz - B.cz; const lx = Math.max(-B.hw, Math.min(B.hw, dx * B.l.x + dz * B.l.z)); const lz = Math.max(-B.hl, Math.min(B.hl, dx * B.f.x + dz * B.f.z)); return { x: B.cx + B.l.x * lx + B.f.x * lz, z: B.cz + B.l.z * lx + B.f.z * lz }; }
const AX = { f: { x: 0, z: 1 }, l: { x: 1, z: 0 } };

export class Sim {
  constructor(G, hooks) { this.G = G; this.hooks = hooks; this.ext = []; this.extT = 0; this.personHit = new Map(); }
  // other modules' vehicles (events trucks/vans/sedans, emergency ambulance/police) as kinematic boxes
  scanExternal() {
    const out = [];
    for (const o of this.G.scene.children) {
      if (!/^(events|emergency):(box_truck|van|sedan|ambulance|police)/.test(o.name || '') || !o.visible) continue;
      if (!o.userData.vbox) { const b = new this.G.THREE.Box3(); const inv = o.matrixWorld.clone().invert(); o.updateMatrixWorld(true); o.traverse((m) => { if (m.isMesh) { m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv); b.union(bb); } }); o.userData.vbox = b; }
      out.push(o);
    }
    this.ext = out;
  }
  extBox(o) { const b = o.userData.vbox; const h = o.rotation.y; const f = { x: Math.sin(h), z: Math.cos(h) }; const l = { x: Math.cos(h), z: -Math.sin(h) };
    const cxl = (b.min.x + b.max.x) / 2, czl = (b.min.z + b.max.z) / 2; return { cx: o.position.x + l.x * cxl + f.x * czl, cz: o.position.z + l.z * cxl + f.z * czl, f, l, hw: (b.max.x - b.min.x) / 2, hl: (b.max.z - b.min.z) / 2, o, prev: o.userData.vprev }; }

  step(dt, cars, grip) {
    this.extT -= dt; if (this.extT <= 0) { this.extT = 1; this.scanExternal(); }
    const awake = cars.filter((c) => !c.asleep && c.root.visible !== false);
    const n = dt > 0.025 ? 2 : 1; const h = dt / n;
    for (let s = 0; s < n; s++) {
      for (const c of awake) { const px = c.pos.x, pz = c.pos.z; c.step(h, grip(c)); this.ground(c, px, pz); this.statics(c); }
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { const a = cars[i], b = cars[j]; if (a.asleep && b.asleep) continue; if (a.root.visible === false || b.root.visible === false) continue; this.pair(a, b); }
      for (const c of awake) for (const o of this.ext) this.external(c, o, dt);
    }
    for (const o of this.ext) o.userData.vprev = { x: o.position.x, z: o.position.z, t: performance.now() };
    for (const c of awake) { c.settle(dt); c.apply(); }
  }
  // steps: a wheel may not climb more than 0.35 m (dock edge, well walls) - treat it like a wall
  ground(c, px, pz) {
    const W = this.G.world; const f = c.fwd(); const sp = c.speed; const ahead = sp >= 0 ? c.S.front * 0.85 : -c.S.rear * 0.85;
    const g0 = W.groundAt(px + f.x * ahead, pz + f.z * ahead); const g1 = W.groundAt(c.pos.x + f.x * ahead, c.pos.z + f.z * ahead);
    if (g1 - g0 > 0.35 && g1 - c.y > 0.35) { c.pos.x = px; c.pos.z = pz; const s = c.speed; this.hooks.impact(c, { x: c.pos.x + f.x * ahead, z: c.pos.z + f.z * ahead }, -f.x * Math.sign(s), -f.z * Math.sign(s), Math.abs(s)); c.vel.multiplyScalar(-0.15); }
  }
  statics(c) {
    const W = this.G.world; let A = obb(c); const R = A.hl + 0.5;
    const skip = this.hooks.ownColliders();
    for (const k of W.allColliders()) {
      if (skip.has(k)) continue; const [x0, z0, x1, z1] = k; if (A.cx + R < x0 || A.cx - R > x1 || A.cz + R < z0 || A.cz - R > z1) continue;
      if ((k[4] ?? 2.4) < 0.25) continue;
      const B = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, f: AX.f, l: AX.l, hw: (x1 - x0) / 2, hl: (z1 - z0) / 2 };
      const r = sat(A, B); if (!r) continue;
      c.pos.x += r.nx * r.depth; c.pos.z += r.nz * r.depth;
      const vn = c.vel.x * r.nx + c.vel.y * r.nz;
      if (vn < 0) { const p = contact(A, B); c.vel.x -= (1 + E) * vn * r.nx; c.vel.y -= (1 + E) * vn * r.nz; c.vel.multiplyScalar(0.85);
        const cc = c.centre; const rx = p.x - cc.x, rz = p.z - cc.z; c.yawRate += (rz * (-vn * r.nx) - rx * (-vn * r.nz)) * 0.12;
        this.hooks.impact(c, p, r.nx, r.nz, -vn); }
      A = obb(c);
    }
  }
  pair(a, b) {
    const A = obb(a), B = obb(b); const r = sat(A, B); if (!r) return;
    const ma = a.asleep ? a.S.mass * 1.6 : a.S.mass, mb = b.asleep ? b.S.mass * 1.6 : b.S.mass; const ia = 1 / ma, ib = 1 / mb;
    a.pos.x += r.nx * r.depth * ia / (ia + ib); a.pos.z += r.nz * r.depth * ia / (ia + ib); b.pos.x -= r.nx * r.depth * ib / (ia + ib); b.pos.z -= r.nz * r.depth * ib / (ia + ib);
    const vn = (a.vel.x - b.vel.x) * r.nx + (a.vel.y - b.vel.y) * r.nz; if (vn >= 0) return;
    const j = -(1 + E) * vn / (ia + ib);
    a.vel.x += j * ia * r.nx; a.vel.y += j * ia * r.nz; b.vel.x -= j * ib * r.nx; b.vel.y -= j * ib * r.nz;
    const p = contact(A, B); const ca = a.centre.clone(); const cb = b.centre.clone();
    a.yawRate += ((p.z - ca.z) * (j * r.nx) - (p.x - ca.x) * (j * r.nz)) / (ma * (a.L * a.L + a.S.w * a.S.w) / 12) * 0.6;
    b.yawRate -= ((p.z - cb.z) * (j * r.nx) - (p.x - cb.x) * (j * r.nz)) / (mb * (b.L * b.L + b.S.w * b.S.w) / 12) * 0.6;
    if (a.asleep && Math.abs(-vn) > 0.6) this.hooks.wake(a); if (b.asleep && Math.abs(-vn) > 0.6) this.hooks.wake(b);
    this.hooks.impact(a, p, r.nx, r.nz, -vn, b); this.hooks.impact(b, p, -r.nx, -r.nz, -vn, a);
  }
  external(c, o, dt) {
    const B = this.extBox(o); const A = obb(c); const r = sat(A, B); if (!r) return;
    c.pos.x += r.nx * r.depth; c.pos.z += r.nz * r.depth;
    const pv = B.prev; const vx = pv ? (o.position.x - pv.x) / Math.max(dt, 0.016) : 0, vz = pv ? (o.position.z - pv.z) / Math.max(dt, 0.016) : 0;
    const vn = (c.vel.x - vx) * r.nx + (c.vel.y - vz) * r.nz; if (vn >= 0) return;
    c.vel.x -= (1 + E) * vn * r.nx; c.vel.y -= (1 + E) * vn * r.nz; this.hooks.impact(c, contact(A, B), r.nx, r.nz, -vn, null);
  }
  // people: circles (r 0.3) vs the car boxes. Returns nothing; reports hits through hooks.personHit
  people(cars, persons) {
    for (const c of cars) {
      if (c.root.visible === false) continue; const A = obb(c); const R = A.hl + 1;
      for (const p of persons) {
        const P = p.pos; if (Math.abs(P.x - A.cx) > R || Math.abs(P.z - A.cz) > R) continue;
        const dx = P.x - A.cx, dz = P.z - A.cz; const lx = dx * A.l.x + dz * A.l.z, lz = dx * A.f.x + dz * A.f.z;
        const qx = Math.max(-A.hw, Math.min(A.hw, lx)), qz = Math.max(-A.hl, Math.min(A.hl, lz)); let ex = lx - qx, ez = lz - qz; let d = Math.hypot(ex, ez); const rr = 0.32;
        if (d >= rr) continue;
        if (d < 1e-4) { // centre inside the box: out through the nearest side
          const o = [[A.hw - lx, 1, 0], [A.hw + lx, -1, 0], [A.hl - lz, 0, 1], [A.hl + lz, 0, -1]].sort((a, b) => a[0] - b[0])[0]; ex = o[1]; ez = o[2]; d = 0; }
        const L = Math.hypot(ex, ez) || 1; const nlx = ex / L, nlz = ez / L; const nx = A.l.x * nlx + A.f.x * nlz, nz = A.l.z * nlx + A.f.z * nlz; const push = rr - d + (d === 0 ? Math.max(A.hw, A.hl) * 0 : 0);
        // the car's velocity at that point toward the person
        const vn = c.vel.x * nx + c.vel.y * nz;
        p.push(nx * (d === 0 ? (Math.min(A.hw - Math.abs(lx), A.hl - Math.abs(lz)) + rr) : push), nz * (d === 0 ? (Math.min(A.hw - Math.abs(lx), A.hl - Math.abs(lz)) + rr) : push));
        if (vn > 2.2) { const key = c.id + '|' + p.id; const now = performance.now(); if (now - (this.personHit.get(key) || 0) > 1200) { this.personHit.set(key, now); this.hooks.personHit(c, p, vn, nx, nz); }
          c.vel.x -= nx * vn * 0.08; c.vel.y -= nz * vn * 0.08; }
      }
    }
  }
}
