// World queries (CONTRACTS.md section 6): zones, stations, ground height, colliders, nav grid + A*, raycasts, doors.
import * as THREE from 'three';
import { X0, X1, Z0, Z1, T, EAVE, WELL, GROUND, STATIONS, VISIT, SPAWN, DOORS, OFF } from './shop.js';

const toW = (z) => ({ x0: z.rect_m.x + X0, z0: z.rect_m.y + Z0, x1: z.rect_m.x + z.rect_m.w + X0, z1: z.rect_m.y + z.rect_m.h + Z0 });

export class World {
  constructor(G, shop) {
    this.G = G; this.colliders = shop.colliders.map((c) => [...c]);
    this.zones = (G.seed.shop_layout?.zones || []).map((z) => { const r = toW(z); return { id: z.id, name: z.name, owner: z.owner || null, rect: r, center: { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, indoor: true }; });
    const ext = [['truck_bay', 'Truck bay (dock well)', WELL.x0, WELL.z0, WELL.x1, WELL.z1 + WELL.ramp], ['parking', 'Parking lot', -14, -20, 16, Z0 - T], ['road', 'Road', -70, -36, 70, -28],
      ['yard', 'Yard', X1 + T, -12, 40, 30]];
    for (const [id, name, x0, z0, x1, z1] of ext) this.zones.push({ id, name, owner: null, rect: { x0, z0, x1, z1 }, center: { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, indoor: false });
    this.stations = STATIONS.map((s) => ({ ...s }));
    this.visit = VISIT; this.spawnPoints = SPAWN; this.doors = []; this.terminals = shop.terminals; this.props = shop.props;
    this.dyn = new Set(); // dynamic colliders (closed doors, modules)
    this.buildNav();
  }
  zone(id) { return this.zones.find((z) => z.id === id) || null; }
  zoneAt(x, z) {
    for (const zn of this.zones) { const r = zn.rect; if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) return zn.id; }
    if (x > X0 && x < X1 && z > Z0 && z < Z1) return 'shop_floor';
    return 'outside';
  }
  station(id) { return this.stations.find((s) => s.id === id) || null; }
  inside(x, z) { return x > X0 - T && x < X1 + T && z > Z0 - T && z < Z1 + T; }
  groundAt(x, z) {
    if (this.inside(x, z)) return 0;
    if (x > WELL.x0 && x < WELL.x1 && z >= WELL.z0 - 0.001) { if (z <= WELL.z1) return WELL.y; if (z < WELL.z1 + WELL.ramp) return WELL.y + (GROUND - WELL.y) * (z - WELL.z1) / WELL.ramp; }
    return GROUND;
  }
  addObject(obj) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.G.scene.add(obj); return () => this.G.scene.remove(obj); }
  addCollider(box) { const c = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3]), box[4]]; this.dyn.add(c); return () => this.dyn.delete(c); }
  *allColliders() { yield* this.colliders; yield* this.dyn; }
  // push a circle (p.x, p.z, radius r) out of every collider; returns true if it moved
  collide(p, r) {
    let hit = false;
    for (let it = 0; it < 3; it++) for (const c of this.allColliders()) {
      const [x0, z0, x1, z1] = c; if (p.x < x0 - r || p.x > x1 + r || p.z < z0 - r || p.z > z1 + r) continue;
      const cx = Math.max(x0, Math.min(p.x, x1)); const cz = Math.max(z0, Math.min(p.z, z1)); const dx = p.x - cx; const dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) { hit = true; if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; } else {
        const o = [[x0 - r - p.x, 0], [x1 + r - p.x, 0], [0, z0 - r - p.z], [0, z1 + r - p.z]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1])); p.x += o[0][0]; p.z += o[0][1]; } }
    }
    return hit;
  }

  // ---------------- nav grid (0.25 m) + A* + string pulling ----------------
  buildNav() {
    const N = this.nav = { x0: -46, z0: -44, cs: 0.25, w: 0, h: 0, grid: null }; N.w = Math.round(92 / N.cs); N.h = Math.round(76 / N.cs);
    const g = N.grid = new Uint8Array(N.w * N.h); const R = 0.22;
    for (const [x0, z0, x1, z1] of this.colliders) {
      const i0 = Math.max(0, Math.floor((x0 - R - N.x0) / N.cs)); const i1 = Math.min(N.w - 1, Math.floor((x1 + R - N.x0) / N.cs));
      const j0 = Math.max(0, Math.floor((z0 - R - N.z0) / N.cs)); const j1 = Math.min(N.h - 1, Math.floor((z1 + R - N.z0) / N.cs));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * N.w + i] = 1;
    }
    // doorways stay open (walkers open the doors themselves)
    for (const d of DOORS) { const half = d.w / 2 - 0.12; const along = d.axis === 'x';
      for (let s = -half; s <= half; s += N.cs / 2) for (let k = -0.5; k <= 0.5; k += N.cs / 2) { const x = along ? d.a + s : d.fixed + k; const z = along ? d.fixed + k : d.a + s;
        const i = Math.floor((x - N.x0) / N.cs); const j = Math.floor((z - N.z0) / N.cs); if (i >= 0 && j >= 0 && i < N.w && j < N.h) g[j * N.w + i] = 0; } }
    // steep edges (dock edge into the truck well) are walls for walkers
    for (let j = 0; j < N.h; j++) for (let i = 0; i < N.w; i++) { const x = N.x0 + (i + 0.5) * N.cs; const z = N.z0 + (j + 0.5) * N.cs; const y = this.groundAt(x, z);
      for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) if (Math.abs(this.groundAt(x + dx, z + dz) - y) > 0.4) { g[j * N.w + i] = 1; break; } }
  }
  cell(x, z) { const N = this.nav; return [Math.floor((x - N.x0) / N.cs), Math.floor((z - N.z0) / N.cs)]; }
  free(i, j) { const N = this.nav; return i >= 0 && j >= 0 && i < N.w && j < N.h && !N.grid[j * N.w + i]; }
  nearestFree(i, j) { if (this.free(i, j)) return [i, j]; for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && this.free(i + di, j + dj)) return [i + di, j + dj]; return [i, j]; }
  los(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z); const n = Math.ceil(d / 0.1); for (let k = 1; k < n; k++) { const t = k / n; const [i, j] = this.cell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); if (!this.free(i, j)) return false; } return true; }
  path(from, to) {
    const N = this.nav; const [si, sj] = this.nearestFree(...this.cell(from.x, from.z)); const [ti, tj] = this.nearestFree(...this.cell(to.x, to.z));
    const W = N.w; const start = sj * W + si; const goal = tj * W + ti; if (start === goal) return [{ x: to.x, z: to.z }];
    const gS = new Float32Array(W * N.h).fill(Infinity); const came = new Int32Array(W * N.h).fill(-1); const closed = new Uint8Array(W * N.h);
    const heap = []; const push = (f, id) => { heap.push([f, id]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const hfun = (i, j) => { const dx = Math.abs(i - ti); const dz = Math.abs(j - tj); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    gS[start] = 0; push(hfun(si, sj), start); let found = false; let iter = 0;
    const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    while (heap.length && iter++ < 200000) {
      const [, id] = pop(); if (closed[id]) continue; closed[id] = 1; if (id === goal) { found = true; break; }
      const i = id % W; const j = (id - i) / W;
      for (const [di, dj, c] of nb) { const ni = i + di; const nj = j + dj; if (!this.free(ni, nj)) continue; if (di && dj && (!this.free(i + di, j) || !this.free(i, j + dj))) continue;
        const nid = nj * W + ni; const ng = gS[id] + c; if (ng < gS[nid]) { gS[nid] = ng; came[nid] = id; push(ng + hfun(ni, nj), nid); } }
    }
    if (!found) return null;
    const cells = []; for (let id = goal; id !== -1; id = came[id]) cells.push(id); cells.reverse();
    const pts = cells.map((id) => { const i = id % W; const j = (id - i) / W; return { x: N.x0 + (i + 0.5) * N.cs, z: N.z0 + (j + 0.5) * N.cs }; });
    pts[0] = { x: from.x, z: from.z }; pts[pts.length - 1] = { x: to.x, z: to.z };
    const out = [pts[0]]; let a = 0; // string pulling
    while (a < pts.length - 1) { let b = pts.length - 1; while (b > a + 1 && !this.los(pts[a], pts[b])) b--; out.push(pts[b]); a = b; }
    return out.slice(1);
  }

  // ---------------- queries ----------------
  peopleNear(pos, r) {
    const out = []; const pp = this.G.player.position; const dp = Math.hypot(pp.x - pos.x, pp.z - pos.z); if (dp <= r) out.push({ id: this.G.player.seat, dist: dp, isPlayer: true });
    for (const n of this.G.npcs.list()) { if (!n.visible) continue; const d = Math.hypot(n.position.x - pos.x, n.position.z - pos.z); if (d <= r) out.push({ id: n.id, dist: d, isPlayer: false }); }
    return out.sort((a, b) => a.dist - b.dist);
  }
  nearest(kind, pos, maxDist = Infinity) {
    let best = null;
    if (kind === 'person') { for (const n of this.G.npcs.list()) { if (!n.visible) continue; const d = Math.hypot(n.position.x - pos.x, n.position.z - pos.z); if (d < maxDist && (!best || d < best.dist)) best = { id: n.id, dist: d, npc: n }; } return best; }
    for (const e of this.G.interact.list(kind)) { const c = e.centre(); const d = Math.hypot(c.x - pos.x, c.z - pos.z); if (d < maxDist && (!best || d < best.dist)) best = { id: e.id, dist: d, entry: e }; }
    return best;
  }
  // ray vs walls/colliders (as boxes up to their height), floor, and NPC bodies
  raycast(origin, dir, maxDist = 100, opt = {}) {
    const people = opt.people !== false; const walls = opt.walls !== false; let best = null;
    const o = origin; const d = dir.clone().normalize();
    const consider = (t, what, normal, extra) => { if (t > 1e-4 && t < maxDist && (!best || t < best.distance)) best = { distance: t, what, normal, ...extra }; };
    if (walls) for (const c of this.allColliders()) {
      const h = c[4] ?? (this.isOuterWall(c) ? EAVE : 2.4); const mn = [c[0], -2, c[1]]; const mx = [c[2], h, c[3]];
      let t0 = -Infinity; let t1 = Infinity; let ax = -1; const oo = [o.x, o.y, o.z]; const dd = [d.x, d.y, d.z]; let ok = true;
      for (let k = 0; k < 3; k++) { if (Math.abs(dd[k]) < 1e-9) { if (oo[k] < mn[k] || oo[k] > mx[k]) { ok = false; break; } continue; }
        let a = (mn[k] - oo[k]) / dd[k]; let b = (mx[k] - oo[k]) / dd[k]; if (a > b) [a, b] = [b, a]; if (a > t0) { t0 = a; ax = k; } t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; } }
      if (ok && t0 > 0) { const n = new THREE.Vector3(); n.setComponent(ax, -Math.sign(dd[ax])); consider(t0, 'wall', n); }
    }
    if (d.y < -1e-4) { // floor: march a little for the outside grade
      const t = (this.groundAt(o.x, o.z) - o.y) / d.y; if (t > 0) consider(t, 'floor', new THREE.Vector3(0, 1, 0));
    }
    if (people) for (const n of this.G.npcs.list()) {
      if (!n.visible || !n.alive && n.state === 'gone') continue; const hit = n.rayHit(o, d); if (hit) consider(hit.t, 'npc', hit.normal, { npcId: n.id, part: hit.part });
    }
    if (best) best.point = o.clone().addScaledVector(d, best.distance);
    return best;
  }
  isOuterWall(c) { return (c[2] - c[0] > 20) || (c[3] - c[1] > 15); }
}

// ---------------- doors: swing leaves (instanced, 3 looks) + roll-ups ----------------
export class Doors {
  constructor(G, M) {
    this.G = G; this.list = []; const s = G.scene;
    const leafGeo = new THREE.BoxGeometry(1, 1, 1); leafGeo.translate(0.5, 0.5, 0); // hinge at local x=0, bottom at y=0
    const mk = (mat, n) => { const im = new THREE.InstancedMesh(leafGeo, mat, Math.max(1, n)); im.castShadow = true; im.receiveShadow = true; im.count = n; im.frustumCulled = false; s.add(im); return im; };
    const solid = new THREE.MeshStandardMaterial({ color: 0x6f7c86, roughness: 0.55, metalness: 0.35 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xd7e6ea, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
    const wire = M.wire.clone(); wire.vertexColors = false; wire.color.set(0x6a6f75); wire.userData = {};
    const swing = DOORS.filter((d) => d.kind === 'swing');
    const groups = { solid: swing.filter((d) => !d.glass && !d.wire), glass: swing.filter((d) => d.glass), wire: swing.filter((d) => d.wire) };
    this.meshes = { solid: mk(solid, groups.solid.length), glass: mk(glass, groups.glass.length), wire: mk(wire, groups.wire.length) };
    this.meshes.glass.castShadow = false; this.meshes.glass.renderOrder = 2;
    for (const [k, arr] of Object.entries(groups)) arr.forEach((d, i) => this.list.push(this.makeSwing(d, this.meshes[k], i)));
    const shutterMat = M.shutter.clone(); shutterMat.vertexColors = false; shutterMat.color.set(0xa9adae); shutterMat.userData = {}; shutterMat.lightMap = null;
    for (const d of DOORS.filter((x) => x.kind === 'roll')) this.list.push(this.makeRoll(d, shutterMat));
    for (const d of this.list) d.apply(true);
  }
  makeSwing(d, im, idx) {
    const G = this.G; const door = { id: d.id, name: d.name, kind: 'swing', def: d, open: false, a: 0, target: 0, lastUse: 0, autoBy: null, coll: null };
    // hinge on the low-a jamb; leaf spans +a; swings toward d.swing side of the wall
    const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const sc = new THREE.Vector3(d.w - 0.02, d.h - 0.02, 0.045); const pos = new THREE.Vector3(); const up = new THREE.Vector3(0, 1, 0);
    door.apply = (force) => {
      const base = d.axis === 'x' ? 0 : -Math.PI / 2; // leaf along +x (or +z)
      const ang = base + d.swing * door.a * (Math.PI / 2) * (d.axis === 'x' ? -1 : 1);
      if (d.axis === 'x') pos.set(d.a - d.w / 2 + 0.01, 0.01, d.fixed); else pos.set(d.fixed, 0.01, d.a - d.w / 2 + 0.01);
      q.setFromAxisAngle(up, ang); m.compose(pos, q, sc); im.setMatrixAt(idx, m); im.instanceMatrix.needsUpdate = true;
      const closed = door.a < 0.05; if (closed && !door.coll) door.coll = G.world.addCollider(d.axis === 'x' ? [d.a - d.w / 2, d.fixed - 0.06, d.a + d.w / 2, d.fixed + 0.06, d.h] : [d.fixed - 0.06, d.a - d.w / 2, d.fixed + 0.06, d.a + d.w / 2, d.h]);
      if (!closed && door.coll) { door.coll(); door.coll = null; }
    };
    door.centre = () => (d.axis === 'x' ? new THREE.Vector3(d.a, 1.1, d.fixed) : new THREE.Vector3(d.fixed, 1.1, d.a));
    door.set = (open, by = 'player') => { if (open === door.open) return; door.open = open; door.target = open ? 1 : 0; door.lastUse = performance.now(); G.bus.emit(open ? 'door:open' : 'door:close', { id: d.id, by }); };
    door.toggle = (by) => door.set(!door.open, by);
    return door;
  }
  makeRoll(d, mat) {
    const G = this.G; const geo = new THREE.BoxGeometry(d.w + 0.1, 1, 0.05); geo.translate(0, -0.5, 0);
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; G.scene.add(mesh);
    if (d.axis === 'x') mesh.position.set(d.a, d.h, d.fixed - 0.14); else { mesh.position.set(d.fixed - 0.14, d.h, d.a); mesh.rotation.y = Math.PI / 2; }
    const door = { id: d.id, name: d.name, kind: 'roll', def: d, open: d.id === 'dock_door', a: d.id === 'dock_door' ? 1 : 0, target: d.id === 'dock_door' ? 1 : 0, coll: null, mesh, lastUse: 0 };
    door.apply = () => { const h = Math.max(0.02, d.h * (1 - door.a)); mesh.scale.y = h; mesh.visible = door.a < 0.995;
      const closed = door.a < 0.6; if (closed && !door.coll) door.coll = G.world.addCollider(d.axis === 'x' ? [d.a - d.w / 2, d.fixed - 0.2, d.a + d.w / 2, d.fixed + 0.05, d.h] : [d.fixed - 0.2, d.a - d.w / 2, d.fixed + 0.05, d.a + d.w / 2, d.h]);
      if (!closed && door.coll) { door.coll(); door.coll = null; } };
    door.centre = () => (d.axis === 'x' ? new THREE.Vector3(d.a, 1.3, d.fixed - 0.2) : new THREE.Vector3(d.fixed - 0.2, 1.3, d.a));
    door.set = (open, by = 'player') => { if (open === door.open) return; door.open = open; door.target = open ? 1 : 0; door.lastUse = performance.now(); G.bus.emit(open ? 'door:open' : 'door:close', { id: d.id, by }); };
    door.toggle = (by) => door.set(!door.open, by);
    return door;
  }
  update(dt) {
    const now = performance.now(); const G = this.G;
    for (const d of this.list) {
      // NPCs (and modules' walkers) open swing doors when they come close; they close again a few seconds after
      if (d.kind === 'swing' && d.def.id !== 'cage_door') {
        const c = d.centre(); let near = false; for (const n of G.npcs.list()) if (n.visible && n.state === 'walking' && Math.hypot(n.position.x - c.x, n.position.z - c.z) < 1.5) { near = true; break; }
        if (near && !d.open) { d.set(true, 'npc'); d.autoBy = 'npc'; }
        if (near) d.lastUse = now;
        if (d.open && d.autoBy === 'npc' && now - d.lastUse > 3500 && Math.hypot(G.player.position.x - c.x, G.player.position.z - c.z) > 1.3) { d.set(false, 'npc'); d.autoBy = null; }
      }
      const sp = d.kind === 'roll' ? 0.35 : 2.2; const a0 = d.a;
      if (d.a < d.target) d.a = Math.min(d.target, d.a + dt * sp); else if (d.a > d.target) d.a = Math.max(d.target, d.a - dt * sp);
      if (d.a !== a0) d.apply();
    }
  }
  get(id) { return this.list.find((d) => d.id === id); }
}
