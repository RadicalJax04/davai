// Street furniture + vegetation: utility poles + wires, street lights (+ light pools), signs, the traffic signal, snowbanks,
// trees (3D near, impostor far), the far treeline ring, mailboxes, hydrants, benches, park bits. Mostly instanced.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './layout.js';
import { INTER, edgeTrim, curbDrives, houseDriveways } from './ground.js';
import { rnd, srand } from './textures.js';
import { signQuad } from './buildings.js';

const g = L.GROUND; const PI = Math.PI;
const _m = new THREE.Matrix4(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3(); const _p = new THREE.Vector3(); const _e = new THREE.Euler();
export function inst(geo, mat, list, name) {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; im.name = name;
  list.forEach((o, i) => { _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e); _p.set(o.x, o.y ?? g, o.z); _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); _m.compose(_p, _q, _s); im.setMatrixAt(i, _m); if (o.col != null) im.setColorAt(i, new THREE.Color(o.col)); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; return im;
}
// vertex-coloured merged geometry from parts [geo, matrix-ish {x,y,z,rx,ry,rz,sx,sy,sz}, colour]
export function colGeo(parts) {
  const gs = parts.map(([geo, o, col]) => { const gg = (geo.index ? geo.toNonIndexed() : geo.clone()); _e.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_e); _p.set(o.x || 0, o.y || 0, o.z || 0); _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); gg.applyMatrix4(_m.compose(_p, _q, _s));
    const c = new THREE.Color(col); const n = gg.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } gg.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return gg; });
  return mergeGeometries(gs);
}
const BOX = new THREE.BoxGeometry(1, 1, 1); const CYL = (s = 8) => new THREE.CylinderGeometry(0.5, 0.5, 1, s);

// is (x, z) clear of roads, lots, buildings, houses, sidewalks, rail, the property?
export function makeClear() {
  const rects = [];
  for (const e of L.EDGES) { const G = L.edgeGeom(e); const w = e.width / 2 + 2; rects.push([Math.min(G.a.x, G.b.x) - (Math.abs(G.dx) > 0.5 ? 0 : w), Math.min(G.a.z, G.b.z) - (Math.abs(G.dz) > 0.5 ? 0 : w), Math.max(G.a.x, G.b.x) + (Math.abs(G.dx) > 0.5 ? 0 : w), Math.max(G.a.z, G.b.z) + (Math.abs(G.dz) > 0.5 ? 0 : w)]); }
  for (const l of L.LOTS) rects.push(l.rect.map((v, i) => v + (i < 2 ? -2 : 2))); for (const b of L.BUILDINGS) rects.push(b.rect.map((v, i) => v + (i < 2 ? -3 : 3)));
  for (const h of L.HOUSES) rects.push(L.houseRect(h).map((v, i) => v + (i < 2 ? -2.5 : 2.5))); for (const r of curbDrives()) rects.push(r); for (const d of houseDriveways()) rects.push(d.rect.map((v, i) => v + (i < 2 ? -1 : 1)));
  rects.push([L.PROPERTY.x0 - 4, L.PROPERTY.z0 - 2, L.PROPERTY.x1 + 4, L.PROPERTY.z1 + 4], [-60, -22, -36, 18], [36, -4, 58, 28], [L.RAIL.x0, L.RAIL.z - 5, L.RAIL.x1, L.RAIL.z + 9], [60, 100, 106, 140], [-75, -150, -50, -112]);
  const P = L.PARK.pond; const walks = L.WALKS.flatMap((w) => w.pts.slice(0, -1).map((p, i) => [p, w.pts[i + 1], w.w / 2 + 1.2]));
  return (x, z, pad = 0) => {
    if (rects.some((r) => x > r[0] - pad && x < r[2] + pad && z > r[1] - pad && z < r[3] + pad)) return false;
    if (((x - P.x) / (P.rx + 2)) ** 2 + ((z - P.z) / (P.rz + 2)) ** 2 < 1) return false;
    for (const [a, b, r] of walks) { const dx = b[0] - a[0]; const dz = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < r + pad) return false; }
    return true;
  };
}

// ---------------- trees ----------------
function bareTreeGeo(seed) {
  srand(seed); const parts = [];
  const br = (x, y, z, dir, len, r, d) => { const end = new THREE.Vector3(x, y, z).addScaledVector(dir, len); const mid = new THREE.Vector3(x, y, z).lerp(end, 0.5);
    const geo = new THREE.CylinderGeometry(r * 0.7, r, len, d < 2 ? 6 : 4, 1, true); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const e = new THREE.Euler().setFromQuaternion(q); parts.push([geo, { x: mid.x, y: mid.y, z: mid.z, rx: e.x, ry: e.y, rz: e.z }, 0x4a4038]);
    if (d >= 4 || len < 0.7) return; const n = d === 0 ? 4 : 2 + (rnd() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) { const a = rnd() * PI * 2; const up = d === 0 ? 0.55 + rnd() * 0.3 : 0.35 + rnd() * 0.5; const nd = new THREE.Vector3(Math.cos(a) * (1 - up), up, Math.sin(a) * (1 - up)).normalize().lerp(dir, 0.35).normalize();
      const t = d === 0 ? 0.45 + rnd() * 0.5 : 0.6 + rnd() * 0.4; br(x + (end.x - x) * t, y + (end.y - y) * t, z + (end.z - z) * t, nd, len * (0.55 + rnd() * 0.2), r * 0.6, d + 1); } };
  br(0, -0.3, 0, new THREE.Vector3(0, 1, 0), 4.6, 0.26, 0);
  const geo = colGeo(parts); geo.computeVertexNormals(); const N = geo.attributes.normal; const C = geo.attributes.color; const P = geo.attributes.position;
  for (let i = 0; i < N.count; i++) { const k = THREE.MathUtils.smoothstep(N.getY(i), 0.35, 0.8) * THREE.MathUtils.smoothstep(P.getY(i), 2.0, 4.0); C.setXYZ(i, C.getX(i) + (0.85 - C.getX(i)) * k, C.getY(i) + (0.88 - C.getY(i)) * k, C.getZ(i) + (0.92 - C.getZ(i)) * k); }
  return geo;
}
function pineGeo() {
  const parts = [[CYL(6), { y: 0.8, sx: 0.35, sz: 0.35, sy: 1.6 }, 0x3a2e26]];
  for (let i = 0; i < 5; i++) { const r = 2.6 - i * 0.45; const y = 1.4 + i * 1.5; parts.push([new THREE.ConeGeometry(r, 2.6, 9, 1), { y: y + 1.3, ry: i }, i % 2 ? 0x1f3326 : 0x243a2b]); }
  const geo = colGeo(parts); geo.computeVertexNormals(); const N = geo.attributes.normal; const C = geo.attributes.color;
  for (let i = 0; i < N.count; i++) { const k = THREE.MathUtils.smoothstep(N.getY(i), 0.25, 0.6) * 0.8; C.setXYZ(i, C.getX(i) + (0.86 - C.getX(i)) * k, C.getY(i) + (0.89 - C.getY(i)) * k, C.getZ(i) + (0.93 - C.getZ(i)) * k); }
  return geo;
}
export function treeSpots(clear) {
  srand(777); const bare = []; const pine = [];
  const tryAdd = (list, x, z, s) => { if (!clear(x, z, 1.0)) return; if ([...bare, ...pine].some((t) => Math.hypot(t.x - x, t.z - z) < 3.5)) return; list.push({ x, z, s, ry: rnd() * 6.28 }); };
  // park: bare trees around, pines in a clump
  for (let i = 0; i < 90; i++) tryAdd(rnd() < 0.7 ? bare : pine, -68 + rnd() * 56, -98 + rnd() * 50, 0.9 + rnd() * 0.5);
  // yards: behind/beside houses
  for (const h of L.HOUSES) for (let k = 0; k < 3; k++) { const a = rnd() * 6.28; const r = 8 + rnd() * 6; tryAdd(rnd() < 0.75 ? bare : pine, h.x + Math.cos(a) * r, h.z + Math.sin(a) * r, 0.8 + rnd() * 0.6); }
  // street trees along Elm + Church (front yards)
  for (let z = -186; z < -40; z += 17) for (const x of [-109.5, -90.5]) tryAdd(bare, x + rnd(), z + rnd() * 3, 1.0 + rnd() * 0.3);
  for (let x = -90; x < 100; x += 17) for (const z of [-119.5, -100.5]) tryAdd(bare, x + rnd() * 3, z + rnd(), 1.0 + rnd() * 0.3);
  // fencerows / windbreaks out in the fields
  for (let x = -195; x < 195; x += 6 + rnd() * 6) { tryAdd(rnd() < 0.5 ? pine : bare, x, -186 + rnd() * 4, 1.0 + rnd() * 0.5); tryAdd(rnd() < 0.3 ? pine : bare, x, 182 + rnd() * 6, 1.0 + rnd() * 0.5); }
  for (let z = -180; z < 180; z += 6 + rnd() * 6) { tryAdd(bare, -190 + rnd() * 4, z, 1.0 + rnd() * 0.5); tryAdd(rnd() < 0.4 ? pine : bare, 190 + rnd() * 4, z, 1.0 + rnd() * 0.5); }
  for (let x = -150; x < 40; x += 7 + rnd() * 5) tryAdd(bare, x, 62 + rnd() * 3, 0.9 + rnd() * 0.5); // creek line south of the shop
  for (let i = 0; i < 60; i++) tryAdd(rnd() < 0.6 ? bare : pine, -190 + rnd() * 380, -190 + rnd() * 380, 0.9 + rnd() * 0.6);
  return { bare, pine };
}
export class Trees {
  constructor(group, spots, mats) {
    this.spots = spots; this.near = 120;
    const bg = bareTreeGeo(5); const pg = pineGeo();
    this.bare = new THREE.InstancedMesh(bg, mats.tree, spots.bare.length); this.pine = new THREE.InstancedMesh(pg, mats.tree, spots.pine.length);
    // impostor: two crossed quads, uv = left (bare) or right (pine) half of the impostor sheet
    const q = (u0) => { const a = new THREE.PlaneGeometry(1, 1); a.translate(0, 0.5, 0); const uv = a.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * 0.5); const b = a.clone(); b.rotateY(PI / 2); return mergeGeometries([a, b]); };
    this.bareFar = new THREE.InstancedMesh(q(0), mats.impostor, spots.bare.length); this.pineFar = new THREE.InstancedMesh(q(0.5), mats.impostor, spots.pine.length);
    for (const m of [this.bare, this.pine, this.bareFar, this.pineFar]) { m.frustumCulled = false; m.count = 0; m.name = 'town:trees'; group.add(m); }
    this.t = 1e9; this.cam = new THREE.Vector3(1e9, 0, 0);
  }
  update(cam, dt) {
    this.t += dt; if (this.t < 0.4 && cam.distanceToSquared(this.cam) < 100) return; this.t = 0; this.cam.copy(cam);
    for (const [list, nearM, farM, sc] of [[this.spots.bare, this.bare, this.bareFar, [7.5, 9]], [this.spots.pine, this.pine, this.pineFar, [6.5, 9.5]]]) {
      let n = 0; let f = 0;
      for (const t of list) { const d = Math.hypot(t.x - cam.x, t.z - cam.z);
        if (d < this.near) { _e.set(0, t.ry, 0); _q.setFromEuler(_e); _m.compose(_p.set(t.x, g, t.z), _q, _s.set(t.s, t.s, t.s)); nearM.setMatrixAt(n++, _m); }
        else { const yaw = Math.atan2(cam.x - t.x, cam.z - t.z) + PI / 4; _e.set(0, yaw, 0); _q.setFromEuler(_e); _m.compose(_p.set(t.x, g, t.z), _q, _s.set(sc[0] * t.s, sc[1] * t.s, sc[0] * t.s)); farM.setMatrixAt(f++, _m); } }
      nearM.count = n; farM.count = f; nearM.instanceMatrix.needsUpdate = true; farM.instanceMatrix.needsUpdate = true;
    }
  }
}
// distant treeline + farms: a ring of impostor strips (fog does the rest)
export function treelineRing(mat) {
  const geos = []; srand(31);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * PI * 2 + rnd() * 0.05; const r = 250 + rnd() * 50; const w = 2 * r * Math.sin(PI / 40) * 1.25; const h = 16 + rnd() * 10;
    const p = new THREE.PlaneGeometry(w, h); p.translate(0, h / 2 - 1, 0); const uv = p.attributes.uv; const u0 = rnd(); for (let k = 0; k < uv.count; k++) uv.setX(k, u0 + uv.getX(k) * (w / 200));
    p.rotateY(-a - PI / 2); p.translate(Math.cos(a) * r, g, Math.sin(a) * r); geos.push(p); }
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.name = 'town:treeline'; m.frustumCulled = false; return m;
}

// ---------------- poles, wires, street lights ----------------
export function poles(group, mats, out) {
  const P = L.utilityPoles(); const mine = P.filter((p) => !p.core); const H = 11;
  group.add(inst(CYL(8), mats.wood, mine.map((p) => ({ x: p.x, y: g + H / 2, z: p.z, sx: 0.26, sz: 0.26, sy: H })), 'town:poles'));
  const arm = (p) => { const along = p.line === 'tam' ? 'x' : 'z'; return { x: p.x, y: g + H - 0.7, z: p.z, sx: along === 'x' ? 0.12 : 2.6, sz: along === 'x' ? 2.6 : 0.12, sy: 0.12 }; };
  group.add(inst(BOX, mats.wood, P.map(arm), 'town:crossarms'));
  const tr = P.filter((p, i) => i % 4 === 1); group.add(inst(CYL(10), mats.metal, tr.map((p) => ({ x: p.x + 0.35, y: g + H - 2.2, z: p.z + 0.35, sx: 0.55, sz: 0.55, sy: 1.1 })), 'town:transformers'));
  for (const p of mine) out.colliders.push([p.x - 0.2, p.z - 0.2, p.x + 0.2, p.z + 0.2, H]);
  // wires: 3 per line between consecutive poles + a lower phone/cable line; parabolic sag
  const pts = []; const lines = {}; for (const p of P) (lines[p.line] ||= []).push(p);
  for (const [line, list] of Object.entries(lines)) { const along = line === 'tam' ? 'x' : 'z'; list.sort((a, b) => a[along] - b[along]);
    for (let i = 0; i < list.length - 1; i++) { const a = list[i]; const b = list[i + 1]; const span = Math.hypot(b.x - a.x, b.z - a.z); if (span > 60) continue;
      for (const [off, y, sag] of [[-1.15, H - 0.55, 0.7], [1.15, H - 0.55, 0.7], [0, H + 0.05, 0.5], [0, H - 3.4, 1.0]]) {
        const ox = along === 'x' ? 0 : off; const oz = along === 'x' ? off : 0; let prev = null;
        for (let k = 0; k <= 8; k++) { const t = k / 8; const v = new THREE.Vector3(a.x + (b.x - a.x) * t + ox, g + y - sag * 4 * t * (1 - t) * (span / 22), a.z + (b.z - a.z) * t + oz); if (prev) pts.push(prev, v); prev = v; } } } }
  const wg = new THREE.BufferGeometry().setFromPoints(pts); const wires = new THREE.LineSegments(wg, mats.wire); wires.name = 'town:wires'; wires.frustumCulled = false; group.add(wires);
}
export function streetLights(group, mats, out) {
  const SL = L.streetLights(); const heads = []; const arms = []; const pools = [];
  const lotPoles = [[76, -50], [78, -86], [78, -128], [151, -90], [86, -20], [-92, -19], [70, 135], [142, -128]];
  for (const [x, z] of lotPoles) { SL.push({ x, z, armTo: [x + 0.8, z], lot: true }); }
  for (const s of SL) { const dx = s.armTo[0] - s.x; const dz = s.armTo[1] - s.z; const len = Math.hypot(dx, dz); const yaw = Math.atan2(dx, dz); const y = s.lot ? g + 8 : g + 8.6;
    arms.push({ x: s.x + dx / 2, y: y + 0.4, z: s.z + dz / 2, ry: yaw, sx: 0.1, sy: 0.1, sz: len });
    heads.push({ x: s.armTo[0], y: y + 0.25, z: s.armTo[1], ry: yaw, sx: s.lot ? 0.9 : 0.5, sy: 0.18, sz: s.lot ? 0.6 : 0.95 });
    pools.push({ x: s.armTo[0], y: g + 0.08, z: s.armTo[1], sx: 20, sz: 20, sy: 1 });
    if (s.lot) { out.colliders.push([s.x - 0.2, s.z - 0.2, s.x + 0.2, s.z + 0.2, 8]); out.lotPoleList.push({ x: s.x, z: s.z }); } }
  const lp = out.lotPoleList; if (lp.length) group.add(inst(CYL(8), mats.metal, lp.map((p) => ({ x: p.x, y: g + 4, z: p.z, sx: 0.18, sz: 0.18, sy: 8, col: 0x5a5f63 })), 'town:lotpoles'));
  group.add(inst(BOX, mats.metal, arms.map((a) => ({ ...a, col: 0x6a6f72 })), 'town:lightarms'));
  group.add(inst(BOX, mats.metal, heads.map((h) => ({ ...h, col: 0x7b8083 })), 'town:lightheads'));
  const lens = inst(BOX, mats.lens, heads.map((h) => ({ ...h, y: h.y - 0.1, sx: h.sx * 0.8, sz: h.sz * 0.8, sy: 0.03 })), 'town:lenses'); group.add(lens);
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-PI / 2); const pm = inst(pg, mats.pool, pools, 'town:pools'); pm.renderOrder = 3; group.add(pm);
  out.lights = heads.map((h) => ({ x: h.x, y: h.y, z: h.z }));
  return { lens, pools: pm };
}

// ---------------- signs, signal, hydrants, mailboxes, benches ----------------
export function streetSigns(kit, atlas, out) {
  for (const s of L.STREET_SIGNS) {
    kit.cyl('metal', 0.04, 3.0, s.x, g + 1.5, s.z, { col: 0x5d6a5e, seg: 6 }); out.colliders.push([s.x - 0.1, s.z - 0.1, s.x + 0.1, s.z + 0.1, 3]);
    s.names.forEach((n, i) => { const slot = atlas.slots['street_' + n]; const ry = i === 0 ? 0 : PI / 2; const y = g + 2.85 + i * 0.24;
      kit.box('metal', i === 0 ? 1.1 : 0.03, 0.2, i === 0 ? 0.03 : 1.1, s.x, y, s.z, { col: 0x1f5b34 });
      for (const side of [1, -1]) signQuad(kit, 'signPaint', slot, s.x + (i === 1 ? side * 0.02 : 0), y, s.z + (i === 0 ? side * 0.02 : 0), ry + (side < 0 ? PI : 0) + (i === 1 ? 0 : 0), 1.05, 0.19); });
    if (s.stop) { const ry = s.yaw ?? 0; const fx = -Math.sin(ry); const fz = -Math.cos(ry); signQuad(kit, 'signPaint', atlas.slots.stop, s.x - fx * 0.05, g + 2.1, s.z - fz * 0.05, ry + PI, 0.76, 0.76);
      kit.box('metal', 0.7, 0.7, 0.02, s.x, g + 2.1, s.z, { ry, col: 0x8c9196 }); }
  }
  // speed limits + town limit signs
  for (const [x, z, ry, key, w, h] of [[42, -26.6, PI / 2, 'speed30', 0.6, 0.75], [-98, -26.6, PI / 2, 'speed40', 0.6, 0.75], [104, -60, 0, 'speed35', 0.6, 0.75], [-150, -26.6, PI / 2, 'townlimit', 1.6, 0.9], [117, -160, PI, 'townlimit', 1.6, 0.9], [104, 70, 0, 'speed35', 0.6, 0.75]]) {
    kit.cyl('metal', 0.04, 2.6, x, g + 1.3, z, { col: 0x8c9196, seg: 6 }); signQuad(kit, 'signPaint', atlas.slots[key], x - Math.sin(ry) * 0.04, g + 2.1, z - Math.cos(ry) * 0.04, ry, w, h); kit.box('metal', w, h, 0.02, x, g + 2.1, z, { ry, col: 0x8c9196 }); out.colliders.push([x - 0.1, z - 0.1, x + 0.1, z + 0.1, 3]); }
}
// span-wire traffic signal at T_HWY: 2 strain poles on opposite corners, 4 heads hanging in the middle
export function trafficSignal(kit, group, mats, out) {
  const n = L.nodeById('T_HWY'); const c = [n.x, n.z]; const poles = [[n.x - 7.2, n.z - 7.2], [n.x + 7.2, n.z + 7.2]]; const H = 9;
  for (const [x, z] of poles) { kit.cyl('wood', 0.15, H, x, g + H / 2, z, { col: 0x5a4632, seg: 8 }); out.colliders.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2, H]); }
  const wire = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(poles[0][0], g + H - 0.3, poles[0][1]), new THREE.Vector3(c[0], g + H - 1.0, c[1]), new THREE.Vector3(c[0], g + H - 1.0, c[1]), new THREE.Vector3(poles[1][0], g + H - 0.3, poles[1][1])]);
  const lw = new THREE.LineSegments(wire, mats.wire); lw.frustumCulled = false; group.add(lw);
  const lamps = []; const y0 = g + H - 1.5;
  // heads face each approach: N approach (traffic coming from the north faces south -> head faces -z ...)
  const heads = [{ ry: 0, dir: 'ns', off: [0, 0.45] }, { ry: PI, dir: 'ns', off: [0, -0.45] }, { ry: PI / 2, dir: 'ew', off: [0.45, 0] }, { ry: -PI / 2, dir: 'ew', off: [-0.45, 0] }];
  for (const h of heads) { const x = c[0] + h.off[0]; const z = c[1] + h.off[1]; kit.box('paint', 0.38, 1.1, 0.3, x, y0, z, { ry: h.ry, col: 0x2f3d2c }); kit.box('paint', 0.55, 1.3, 0.03, x + h.off[0] * 0.4, y0, z + h.off[1] * 0.4, { ry: h.ry, col: 0x111111 });
    const fx = -Math.sin(h.ry); const fz = -Math.cos(h.ry);
    ['red', 'yellow', 'green'].forEach((col, i) => lamps.push({ x: x + fx * 0.16, y: y0 + 0.34 - i * 0.34, z: z + fz * 0.16, sx: 0.2, sy: 0.2, sz: 0.04, ry: h.ry, dir: h.dir, col })); }
  const im = inst(new THREE.SphereGeometry(0.5, 10, 6), mats.lens, lamps.map((l) => ({ ...l, col: 0x111111 })), 'town:signal'); group.add(im);
  return { mesh: im, lamps };
}
export function smallProps(group, mats, out) {
  // mailboxes at the end of each house driveway
  const mb = colGeo([[BOX, { y: 0.55, sx: 0.09, sz: 0.09, sy: 1.1 }, 0x5a4a3a], [CYL(10), { y: 1.18, rx: PI / 2, sx: 0.24, sz: 0.24, sy: 0.48 }, 0x2a2b2d], [BOX, { y: 1.1, sx: 0.24, sz: 0.48, sy: 0.14 }, 0x2a2b2d], [BOX, { y: 1.34, sx: 0.22, sz: 0.46, sy: 0.06 }, 0xe8ecf0]]);
  const boxes = []; for (const d of houseDriveways()) { const h = L.HOUSES.find((q) => q.id === d.house); const r = d.rect; let x; let z; let ry;
    if (h.face === 'e') { x = r[2] - 0.6; z = r[1] - 0.5; ry = PI / 2; } else if (h.face === 'w') { x = r[0] + 0.6; z = r[1] - 0.5; ry = -PI / 2; } else if (h.face === 's') { x = r[0] - 0.5; z = r[3] - 0.6; ry = 0; } else { x = r[0] - 0.5; z = r[1] + 0.6; ry = PI; }
    boxes.push({ x, z, ry }); out.colliders.push([x - 0.15, z - 0.15, x + 0.15, z + 0.15, 1.3]); }
  group.add(inst(mb, mats.vcol, boxes, 'town:mailboxes'));
  // hydrants near intersections + downtown
  const hy = colGeo([[CYL(10), { y: 0.38, sx: 0.26, sz: 0.26, sy: 0.76 }, 0xb3201a], [new THREE.SphereGeometry(0.15, 10, 6), { y: 0.78 }, 0xb3201a], [CYL(8), { y: 0.45, rz: PI / 2, sx: 0.1, sz: 0.1, sy: 0.5 }, 0xc9a52a], [BOX, { y: 0.9, sx: 0.3, sz: 0.3, sy: 0.04 }, 0xeef1f4]]);
  const hs = [[-93, -40], [103, -41], [117, -24], [-93, -102], [103, -102], [55, -26], [104, 30], [117, -84], [102, -124], [-108, -150], [20, -40], [-20, -102]];
  group.add(inst(hy, mats.vcol, hs.map(([x, z]) => ({ x, z })), 'town:hydrants')); for (const [x, z] of hs) out.colliders.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2, 0.9]);
  // benches (park + downtown) with snow on the seat
  const bn = colGeo([[BOX, { y: 0.45, sx: 1.8, sy: 0.06, sz: 0.45 }, 0x6b4f37], [BOX, { y: 0.52, sx: 1.8, sy: 0.04, sz: 0.4 }, 0xe8ecf0], [BOX, { y: 0.75, z: -0.22, sx: 1.8, sy: 0.4, sz: 0.05 }, 0x6b4f37], [BOX, { x: -0.8, y: 0.22, sx: 0.06, sy: 0.45, sz: 0.4 }, 0x2a2a2a], [BOX, { x: 0.8, y: 0.22, sx: 0.06, sy: 0.45, sz: 0.4 }, 0x2a2a2a]]);
  const bs = [[-46, -57.5, PI], [-34, -57.5, PI], [-56, -78, -PI / 2], [-24, -78, PI / 2], [-40, -88.5, 0], [101.6, -62, -PI / 2], [101.6, -100, -PI / 2], [118.6, -110, PI / 2], [118.6, -74, PI / 2]];
  group.add(inst(bn, mats.vcol, bs.map(([x, z, ry]) => ({ x, z, ry })), 'town:benches')); for (const [x, z] of bs) out.colliders.push([x - 0.8, z - 0.8, x + 0.8, z + 0.8, 0.9]);
  // a blue collection box at the post office, trash cans downtown
  const cb = colGeo([[BOX, { y: 0.7, sx: 0.55, sy: 1.0, sz: 0.55 }, 0x1d3f7a], [new THREE.CylinderGeometry(0.275, 0.275, 0.55, 12, 1, false, 0, PI), { y: 1.2, rz: PI / 2, ry: PI / 2 }, 0x1d3f7a], [BOX, { x: -0.18, y: 0.1, sx: 0.06, sy: 0.2, sz: 0.06 }, 0x1d3f7a], [BOX, { x: 0.18, y: 0.1, sx: 0.06, sy: 0.2, sz: 0.06 }, 0x1d3f7a]]);
  group.add(inst(cb, mats.vcol, [{ x: 101.6, z: -132 }], 'town:mailbox_blue')); out.colliders.push([101.3, -132.3, 101.9, -131.7, 1.4]);
  const tc = colGeo([[CYL(12), { y: 0.5, sx: 0.6, sz: 0.6, sy: 1.0 }, 0x2f3b33], [CYL(12), { y: 1.02, sx: 0.64, sz: 0.64, sy: 0.06 }, 0xe8ecf0]]);
  const ts = [[102, -45], [118, -45], [102, -112], [118, -97]]; group.add(inst(tc, mats.vcol, ts.map(([x, z]) => ({ x, z })), 'town:trashcans')); for (const [x, z] of ts) out.colliders.push([x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1]);
}
// park pavilion + sign
export function parkBits(kit, atlas, out) {
  const x = -40; const z = -50.5; const w = 7; const d = 5;
  kit.box('concrete', w + 1, 0.15, d + 1, x, g + 0.07, z, { col: 0xb9b4aa });
  for (const [px, pz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) { kit.box('wood', 0.22, 2.6, 0.22, x + px, g + 1.3, z + pz, { col: 0x6b4f37 }); out.colliders.push([x + px - 0.15, z + pz - 0.15, x + px + 0.15, z + pz + 0.15, 2.6]); }
  out.pavilion = { rect: [x - w / 2 - 0.3, z - d / 2 - 0.3, x + w / 2 + 0.3, z + d / 2 + 0.3], y: g + 2.6 };
  kit.boxOn('brick', 2.8, 0.5, 0.4, -16, g, -44.5, { col: 0x8e4f3c }); kit.box('trim', 2.6, 1.0, 0.12, -16, g + 1.1, -44.5, { col: 0x3d3a33 }); signQuad(kit, 'signPaint', atlas.slots.park, -16, g + 1.1, -44.43, 0, 2.5, 0.9); out.colliders.push([-17.4, -44.8, -14.6, -44.2, 1.6]);
}

// ---------------- snowbanks ----------------
export function snowbanks(group, mats, out) {
  srand(4242); const list = [];
  const cuts = [...L.CURB_CUTS.map((c) => [c[1], c[2], 5.5]), ...L.CROSSWALKS.flatMap(([a, b]) => [[a[0], a[1], 2.2], [b[0], b[1], 2.2]]), ...L.NODES.filter((n) => n.ctl === 'rail').map((n) => [n.x, n.z, 9]),
    ...houseDriveways().map((d) => [(d.rect[0] + d.rect[2]) / 2, (d.rect[1] + d.rect[3]) / 2, Math.max(d.rect[2] - d.rect[0], d.rect[3] - d.rect[1]) / 2 + 0.5])];
  const blockedRect = (x, z) => (x > L.PROPERTY.x0 - 1 && x < L.PROPERTY.x1 + 1 && z > L.PROPERTY.z0 - 0.5 && z < L.PROPERTY.z1) || L.BUILDINGS.some((b) => x > b.rect[0] - 0.5 && x < b.rect[2] + 0.5 && z > b.rect[1] - 0.5 && z < b.rect[3] + 0.5);
  const hit = (x, z, r) => cuts.some(([cx, cz, cr]) => Math.abs(cx - x) < cr + r && Math.abs(cz - z) < cr + r) || blockedRect(x, z) || L.LOTS.some((l) => x > l.rect[0] && x < l.rect[2] && z > l.rect[1] && z < l.rect[3]);
  for (const e of L.EDGES) { if (e.cls === 'drive') continue; const G = L.edgeGeom(e); const ta = edgeTrim(e, 'a') + 1.5; const tb = edgeTrim(e, 'b') + 1.5; const town = !!e.parkingLane;
    for (const s of [-1, 1]) for (let t = ta; t < G.len - tb;) { const len = 4 + rnd() * 5; const mid = t + len / 2; if (mid > G.len - tb) break;
      const off = town ? e.width / 2 - 0.45 : e.width / 2 + 0.55 + rnd() * 0.3; const x = G.a.x + G.dx * mid + G.nx * off * s; const z = G.a.z + G.dz * mid + G.nz * off * s;
      if (!hit(x, z, len / 2) && Math.abs(x) < 205 && Math.abs(z) < 205) list.push({ x, y: g + 0.02, z, ry: Math.atan2(G.dx, G.dz), sx: (town ? 0.7 : 1.1 + rnd() * 0.5), sy: town ? 0.3 + rnd() * 0.15 : 0.45 + rnd() * 0.5, sz: len * 0.62 });
      t += len + (rnd() < 0.15 ? 2 + rnd() * 3 : 0.2); } }
  // big plow piles in lot corners
  for (const l of L.LOTS) { if (!(l.rows || []).length) continue; const [x0, z0, x1, z1] = l.rect; const c = [[x0 + 2, z0 + 2], [x1 - 2, z1 - 2]][Math.floor(rnd() * 2)]; list.push({ x: c[0], y: g, z: c[1], ry: rnd() * 3, sx: 2.6 + rnd(), sy: 1.4 + rnd() * 0.8, sz: 3 + rnd() * 2 }); out.colliders.push([c[0] - 2, c[1] - 2, c[0] + 2, c[1] + 2, 1.5]); }
  const geo = new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI / 2); const P = geo.attributes.position; const n = P.count; const col = new Float32Array(n * 3); srand(9);
  for (let i = 0; i < n; i++) { const y = P.getY(i); P.setXYZ(i, P.getX(i) * (1 + (rnd() - 0.5) * 0.12), y * (1 + (rnd() - 0.5) * 0.2), P.getZ(i) * (1 + (rnd() - 0.5) * 0.12)); const k = THREE.MathUtils.smoothstep(y, 0.0, 0.6); col[i * 3] = 0.5 + 0.36 * k; col[i * 3 + 1] = 0.49 + 0.39 * k; col[i * 3 + 2] = 0.47 + 0.45 * k; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = inst(geo, mats.snowV, list, 'town:snowbanks'); group.add(m); return list.length;
}
