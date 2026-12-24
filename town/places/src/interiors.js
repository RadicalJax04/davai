// The five interiors. Room coordinates: x across the front (door) wall, z = depth into the building (door wall at
// z = 0, back wall at z = D), y up from the floor. W x D come from the town's building rect (inner size = rect minus
// walls), the door sits where the town put it (doorX). Each builder returns the Room (geometry + bake setup) and the
// gameplay layout: staff spots, seats, walk graph, interactable boxes, props anchors.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Room, bakedMaterial, LIN } from './kit.js';
import { T } from './tex.js';
import { scan } from '../../core/look.js';

const PI = Math.PI;
// yaw (contract): 0 = facing -z, PI = facing +z, -PI/2 = facing +x, PI/2 = facing -x
export const YAW = { toFront: 0, toBack: PI, toRight: -PI / 2, toLeft: PI / 2 };

function mats(r, extra = {}) {
  const sc = (n) => scan(n);
  const base = {
    concrete: bakedMaterial('concrete', { map: sc('floor').map, normalMap: sc('floor').normalMap, roughness: 0.7 }),
    block: bakedMaterial('block', { map: sc('block').map, roughness: 0.95 }),
    ply: bakedMaterial('ply', { map: sc('ply').map, roughness: 0.8 }),
    ceiling: bakedMaterial('ceiling', { map: T.ceiling(), roughness: 0.95 }),
    paintW: bakedMaterial('paintW', { map: T.paint('w', '#d8d2c4'), roughness: 0.9 }),
    paintD: bakedMaterial('paintD', { map: T.paint('d', '#2c2c2e'), roughness: 0.6 }),
    steel: bakedMaterial('steel', { metal: true, roughness: 0.35, metalColor: 0xb4b8be }),
    chrome: bakedMaterial('chrome', { metal: true, roughness: 0.12, metalColor: 0xd8dce2 }),
    plain: bakedMaterial('plain', { roughness: 0.6 }),
    glass: bakedMaterial('glass', { roughness: 0.05, transparent: true, opacity: 0.14, env: 1.2, side: THREE.DoubleSide, gain: 0.25 }),
  };
  for (const [k, m] of Object.entries({ ...base, ...extra })) r.mat(k, m, { uv: m.userData.uv ?? (k === 'ceiling' ? 1.2 : 2) });
  r.mat('plainS', base.plain, { uv: 1 }); // small-scale uv for signs placed with uvAttr
}
// unbaked glowing panels (signs, cooler doors, screens, neon): MeshBasic, scaled by "lamps on" in places.js
export function glowPanel(tex, w, h, o = {}) {
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.transparent, toneMapped: o.toneMapped ?? true, color: new THREE.Color(o.color ?? 0xffffff).multiplyScalar(o.k ?? 1), side: o.side ?? (o.add ? THREE.DoubleSide : THREE.FrontSide), depthWrite: !o.transparent, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.userData.glowK = o.k ?? 1; m.userData.always = !!o.always;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.userData.glow = true; return p;
}
// a flat baked "decal" quad (poster, menu board, sign that isn't lit): its own material so its texture maps 0..1
function decal(r, key, tex, x, y, z, w, h, ry = 0, o = {}) {
  if (!r.mats[key]) r.mat(key, bakedMaterial(key, { map: tex, roughness: o.rough ?? 0.7 }), { uv: 1 });
  const g = new THREE.PlaneGeometry(w, h); g.rotateY(ry); g.translate(x, y, z); r.geo(g, key, { uvAttr: true });
}
function place(o, x, y, z, ry = 0) { o.position.set(x, y, z); o.rotation.y = ry; return o; }

// ---------------- the shell: floor, ceiling, 4 walls, front windows + door ----------------
function shell(r, { floor, wall, front, ceil = 'ceiling', H, doorX, doorW = 1.8, windows = [], wallTint = 0xffffff, frontTint, floorUV = 2 }) {
  const { W, D } = r; const t = 0.25;
  r.box(-W / 2 - t, -0.25, -t, W / 2 + t, 0, D + t, floor, { skip: { px: 1, nx: 1, ny: 1, pz: 1, nz: 1 }, step: 0.33, uv: floorUV });
  r.box(-W / 2 - t, H, -t, W / 2 + t, H + 0.25, D + t, ceil, { skip: { px: 1, nx: 1, py: 1, pz: 1, nz: 1 }, step: 0.5 });
  r.box(-W / 2 - t, 0, -t, -W / 2, H, D + t, wall, { skip: { nx: 1, py: 1, ny: 1 }, tint: wallTint, solid: H });
  r.box(W / 2, 0, -t, W / 2 + t, H, D + t, wall, { skip: { px: 1, py: 1, ny: 1 }, tint: wallTint, solid: H });
  r.box(-W / 2, 0, D, W / 2, H, D + t, wall, { skip: { pz: 1, py: 1, ny: 1 }, tint: wallTint, solid: H });
  // front wall with openings (door + windows), built in vertical strips
  const fw = front || wall; const ft = frontTint ?? wallTint; const dx0 = doorX - doorW / 2, dx1 = doorX + doorW / 2;
  const ops = [{ x0: dx0, x1: dx1, y0: 0, y1: 2.3, door: true }, ...windows.map(([x0, x1, y0 = 0.85, y1 = 2.35]) => ({ x0, x1, y0, y1 }))].sort((a, b) => a.x0 - b.x0);
  let x = -W / 2; const strip = (x0, x1, y0, y1) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) r.box(x0, y0, -t, x1, y1, 0, fw, { skip: { nz: 1 }, tint: ft }); };
  for (const o of ops) { strip(x, o.x0, 0, H); strip(o.x0, o.x1, 0, o.y0); strip(o.x0, o.x1, o.y1, H); x = o.x1; }
  strip(x, W / 2, 0, H);
  // glass + the view behind each window, the door (glass door in a steel frame)
  const views = [];
  for (const o of ops) {
    if (o.door) continue; const w = o.x1 - o.x0, h = o.y1 - o.y0, cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
    const g = new THREE.PlaneGeometry(w, h); g.translate(cx, cy, 0.012); r.geo(g, 'glass', { uvAttr: true });
    r.box(o.x0, o.y0 - 0.05, -0.08, o.x1, o.y0, 0.12, 'steel', { occ: false });
    const v = glowPanel(T.view(r.id + views.length, false), w, h, { k: 0.42, toneMapped: false }); /* unlit, not tone-mapped: the indoor exposure would blow it out */ v.position.set(cx, cy, 0.004); /* in front of the town's wall lining (inner face -0.02) */ v.userData.view = { key: r.id + views.length }; views.push(v); r.add(v);
    r.window(cx, cy, 0.02, w, h, [0, -0.15, 1], { i: 2.6 });
  }
  // door frame (the town's door leaf / opening is the real door; daylight comes in through it)
  r.box(dx0 - 0.07, 0, -0.1, dx0, 2.32, 0.03, 'steel', { occ: false }); r.box(dx1, 0, -0.1, dx1 + 0.07, 2.32, 0.03, 'steel', { occ: false }); r.box(dx0 - 0.07, 2.25, -0.1, dx1 + 0.07, 2.32, 0.03, 'steel', { occ: false });
  r.window(doorX, 1.1, 0.02, doorW, 2.1, [0, -0.1, 1], { i: 1.4, nx: 1 });
  return views;
}
const winsAround = (W, doorX, doorW, gap = 0.6, ww = 2.2) => { const out = []; let x = -W / 2 + 0.6; while (x + ww <= W / 2 - 0.5) { if (!(x + ww > doorX - doorW / 2 - gap && x < doorX + doorW / 2 + gap)) out.push([x, x + ww]); x += ww + 0.45; } return out; };
const stool = (r, x, z, h = 0.76, seat = 'vinyl') => { r.cyl(x, z, 0, h - 0.06, 0.03, 'chrome', { seg: 8 }); r.cyl(x, z, 0, 0.03, 0.2, 'chrome', { seg: 12 }); r.cyl(x, z, h - 0.08, h, 0.19, seat, { seg: 14 }); };
const lampShade = (r, x, y, z, key = 'paintD') => { r.cyl(x, z, y, y + 0.22, 0.2, key, { r1: 0.05, seg: 12 }); r.cyl(x, z, y + 0.22, 3.6, 0.008, 'steel', { seg: 4 }); };
const people = (spots) => spots;

// ================================================================== DINER
export function buildDiner(id, W, D, doorX, cfg) {
  const H = 3.2; const r = new Room(id, { W, D, H });
  mats(r, { checker: bakedMaterial('checker', { map: T.checker(), roughness: 0.35, env: 0.6 }), vinyl: bakedMaterial('vinyl', { map: T.vinyl(), roughness: 0.4, env: 0.5 }),
    formica: bakedMaterial('formica', { map: T.formica(), roughness: 0.3, env: 0.6 }), panel: bakedMaterial('panel', { map: T.panel(), roughness: 0.7 }), tileW: bakedMaterial('tileW', { map: T.tile('dtile', '#e9e4d6', '#dcd5c3'), roughness: 0.4 }) });
  r.mats.checker.uv = 1.6; r.mats.panel.uv = 1.2; r.mats.tileW.uv = 1.0;
  r.ambient = { L: [0.05, 0.045, 0.04], D: [0.03, 0.035, 0.04] };
  const doorW = cfg.doorW || 1.8; const windows = winsAround(W, doorX, doorW);
  const views = shell(r, { floor: 'checker', wall: 'tileW', front: 'panel', H, doorX, doorW, windows, floorUV: 1.6 });
  // wainscot (wood panel to 1.0 m) on the side walls + a chrome strip
  r.box(-W / 2, 0, 0, -W / 2 + 0.03, 1.0, D, 'panel', { occ: false }); r.box(W / 2 - 0.03, 0, 0, W / 2, 1.0, D, 'panel', { occ: false });
  r.box(-W / 2, 1.0, 0, -W / 2 + 0.04, 1.04, D, 'chrome', { occ: false }); r.box(W / 2 - 0.04, 1.0, 0, W / 2, 1.04, D, 'chrome', { occ: false });
  const L = { seats: [], booths: [], tables: [], staff: {}, nav: [], boxes: [], sit: [] };
  // ---- booths along the front windows (table against the glass, benches either side)
  const boothAt = (cx, along = 'x', wallSide = 0, label) => {
    // along x: table at the front wall (z 0.15..0.95), benches at cx-0.95 / cx+0.95 facing each other
    if (along === 'x') {
      const tz0 = 0.12, tz1 = 0.95; r.box(cx - 0.42, 0.72, tz0, cx + 0.42, 0.76, tz1, 'formica'); r.box(cx - 0.44, 0.7, tz0, cx + 0.44, 0.72, tz1, 'chrome', { occ: false }); r.cyl(cx, (tz0 + tz1) / 2, 0, 0.7, 0.05, 'chrome');
      for (const s of [-1, 1]) { const bx = cx + s * 0.75; r.box(bx - 0.25, 0, 0.05, bx + 0.25, 0.44, 1.35, 'vinyl', { solid: 0.44 }); r.box(s < 0 ? bx - 0.27 : bx + 0.13, 0.44, 0.05, s < 0 ? bx - 0.13 : bx + 0.27, 1.15, 1.35, 'vinyl', { solid: 1.15 });
        L.seats.push({ x: bx + s * 0.02, z: 0.75, yaw: s < 0 ? YAW.toRight : YAW.toLeft, h: 0.46, table: { x: cx, z: 0.55 }, booth: L.booths.length });
        L.seats.push({ x: bx + s * 0.02, z: 1.12, yaw: s < 0 ? YAW.toRight : YAW.toLeft, h: 0.46, table: { x: cx, z: 0.9 }, booth: L.booths.length, aisle: true }); }
      r.solids.push([cx - 0.44, tz0, cx + 0.44, tz1, 0.76]);
      L.booths.push({ x: cx, z: 0.55, front: { x: cx, z: 1.75 }, menu: { x: cx + 0.25, y: 0.79, z: 0.25 }, plates: [[cx - 0.2, 0.4], [cx + 0.2, 0.4], [cx - 0.2, 0.8], [cx + 0.2, 0.8]] });
    } else { // along z against the left wall: table at x -W/2..-W/2+0.85, benches at cz-0.75 / cz+0.75
      const x0 = -W / 2 + 0.05, x1 = -W / 2 + 0.88; const cz = cx; r.box(x0, 0.72, cz - 0.42, x1, 0.76, cz + 0.42, 'formica'); r.box(x0, 0.7, cz - 0.44, x1, 0.72, cz + 0.44, 'chrome', { occ: false }); r.cyl((x0 + x1) / 2, cz, 0, 0.7, 0.05, 'chrome');
      for (const s of [-1, 1]) { const bz = cz + s * 0.75; r.box(-W / 2, 0, bz - 0.25, -W / 2 + 1.3, 0.44, bz + 0.25, 'vinyl', { solid: 0.44 }); r.box(-W / 2, 0.44, s < 0 ? bz - 0.27 : bz + 0.13, -W / 2 + 1.3, 1.15, s < 0 ? bz - 0.13 : bz + 0.27, 'vinyl', { solid: 1.15 });
        L.seats.push({ x: -W / 2 + 0.7, z: bz + s * 0.02, yaw: s < 0 ? YAW.toBack : YAW.toFront, h: 0.46, table: { x: -W / 2 + 0.5, z: cz }, booth: L.booths.length });
        L.seats.push({ x: -W / 2 + 1.07, z: bz + s * 0.02, yaw: s < 0 ? YAW.toBack : YAW.toFront, h: 0.46, table: { x: -W / 2 + 0.85, z: cz }, booth: L.booths.length, aisle: true }); }
      r.solids.push([x0, cz - 0.44, x1, cz + 0.44, 0.76]);
      L.booths.push({ x: -W / 2 + 0.47, z: cz, front: { x: -W / 2 + 1.9, z: cz }, side: true, menu: { x: -W / 2 + 0.2, y: 0.79, z: cz + 0.2 }, plates: [[-W / 2 + 0.3, cz - 0.22], [-W / 2 + 0.3, cz + 0.22], [-W / 2 + 0.68, cz - 0.22], [-W / 2 + 0.68, cz + 0.22]] });
    }
  };
  for (const [x0, x1] of windows) { const n = Math.floor((x1 - x0 + 0.4) / 1.95); for (let i = 0; i < n; i++) boothAt(x0 + 0.95 + i * 1.95 - 0.2 + (x1 - x0 - n * 1.95) / 2 + 0.2); }
  for (const cz of [4.2, 6.3]) boothAt(cz, 'z');
  // ---- counter with stools, service aisle, back counter, kitchen wall with the pass
  const cz0 = D - 6.6, cz1 = D - 5.95; const cx0 = -W / 2 + 3.6, cx1 = W / 2 - 1.2; // counter
  r.box(cx0, 0, cz0, cx1, 1.0, cz1, 'panel', { solid: 1.06 }); r.box(cx0 - 0.05, 1.0, cz0 - 0.12, cx1 + 0.05, 1.06, cz1 + 0.02, 'formica'); r.box(cx0 - 0.06, 0.98, cz0 - 0.14, cx1 + 0.06, 1.0, cz1 + 0.04, 'chrome', { occ: false });
  r.box(cx0, 0, cz0 - 0.02, cx1, 0.12, cz0, 'chrome', { occ: false });
  for (let x = cx0 + 0.5; x < cx1 - 0.3; x += 0.85) { stool(r, x, cz0 - 0.55); L.seats.push({ x, z: cz0 - 0.5, yaw: YAW.toBack, h: 0.74, stool: true, table: { x, z: cz0 + 0.1 } }); }
  const kz = D - 3.1; // kitchen wall
  const passX0 = -0.6, passX1 = 1.9;
  r.box(-W / 2, 0, kz, passX0, H, kz + 0.15, 'tileW', { solid: H }); r.box(passX1, 0, kz, W / 2, H, kz + 0.15, 'tileW', { solid: H });
  r.box(passX0, 0, kz, passX1, 1.15, kz + 0.15, 'tileW', { solid: H }); r.box(passX0, 1.72, kz, passX1, H, kz + 0.15, 'tileW');
  r.box(passX0 - 0.05, 1.15, kz - 0.18, passX1 + 0.05, 1.19, kz + 0.33, 'steel'); // the pass shelf
  r.box(passX0, 1.62, kz - 0.12, passX1, 1.72, kz + 0.2, 'steel', { occ: false });
  // swinging kitchen door gap at the left end of the wall
  const kdx = -W / 2 + 1.6; r.box(kdx - 0.45, 0, kz, kdx + 0.45, 2.1, kz + 0.15, 'ply', { tint: 0x8a6a48 }); // (closed leaf, decorative)
  // back counter (coffee, pie case) against the kitchen wall on the service side
  r.box(passX1 + 0.1, 0, kz - 0.62, W / 2 - 0.3, 0.9, kz - 0.02, 'steel', { solid: 0.95 }); r.box(passX1 + 0.1, 0.9, kz - 0.64, W / 2 - 0.3, 0.94, kz - 0.02, 'formica');
  r.box(-W / 2 + 2.2, 0, kz - 0.62, passX0 - 0.1, 0.9, kz - 0.02, 'steel', { solid: 0.95 }); r.box(-W / 2 + 2.2, 0.9, kz - 0.64, passX0 - 0.1, 0.94, kz - 0.02, 'formica');
  // coffee machine + pots
  const cmx = passX1 + 0.9; r.box(cmx - 0.35, 0.94, kz - 0.5, cmx + 0.35, 1.6, kz - 0.1, 'steel'); r.box(cmx - 0.3, 1.0, kz - 0.56, cmx + 0.3, 1.08, kz - 0.48, 'paintD', { occ: false });
  for (const dx of [-0.17, 0.17]) r.cyl(cmx + dx, kz - 0.56, 0.98, 1.17, 0.07, 'glass', { seg: 10 });
  // pie case on the counter
  const pcx = cx1 - 0.7; r.box(pcx - 0.35, 1.06, cz0 + 0.05, pcx + 0.35, 1.08, cz1 - 0.05, 'chrome', { occ: false }); r.cyl(pcx, (cz0 + cz1) / 2, 1.08, 1.42, 0.3, 'glass', { seg: 16, open: true });
  for (const [dx, c] of [[-0.12, 0xe8d6a0], [0.12, 0x9a3040]]) r.cyl(pcx + dx, (cz0 + cz1) / 2, 1.09, 1.15, 0.1, 'plain', { tint: c, seg: 12 });
  // napkin dispensers, sugar, ketchup on booth tables
  for (const b of L.booths) { r.box(b.x - 0.05, 0.76, b.z - 0.06, b.x + 0.05, 0.88, b.z + 0.06, 'chrome', { occ: false }); r.cyl(b.x + 0.12, b.z, 0.76, 0.9, 0.025, 'plain', { tint: 0xa01818, seg: 8 }); }
  // kitchen: flat-top, fryer, hood, prep table
  r.box(-1.2, 0, D - 0.9, 1.6, 0.92, D - 0.05, 'steel', { solid: 0.95 }); r.box(-1.2, 0.92, D - 0.9, 1.6, 0.96, D - 0.05, 'paintD');
  r.box(-1.4, 2.0, D - 1.2, 1.8, 2.6, D - 0.02, 'steel'); r.box(2.0, 0, D - 0.9, 3.0, 1.0, D - 0.05, 'steel', { solid: 1.0 }); r.box(-0.8, 0, kz + 0.9, 1.4, 0.9, kz + 1.5, 'steel', { solid: 0.9 });
  r.box(W / 2 - 1.0, 0, kz + 0.3, W / 2 - 0.05, 1.9, D - 0.1, 'steel', { solid: 1.9 });
  // menu board over the pass (service side), restroom door, posters, clock
  decal(r, 'menuboard', T.menuBoard('diner', cfg.name || 'Lakeview Diner', cfg.menu || []), (passX0 + passX1) / 2 + 2.3, 2.45, kz - 0.01, 3.2, 1.25, PI);
  decal(r, 'restroom', T.sign('rr', ['RESTROOMS'], { bg: '#3a2a1a', color: '#f0e6d0', w: 256, h: 64 }), W / 2 - 0.02, 2.3, D - 4.6, 0.9, 0.22, -PI / 2);
  r.box(W / 2 - 0.06, 0, D - 5.1, W / 2, 2.1, D - 4.1, 'ply', { tint: 0x7a5a3a, occ: false });
  decal(r, 'poster1', T.poster('lions', ['LIONS CLUB', 'Pancake Breakfast', 'Sat Feb 6', '6 - 10 am', 'Pierceton', 'Fire Station']), -W / 2 + 0.02, 1.75, 8.8, 0.5, 0.7, PI / 2);
  decal(r, 'poster2', T.poster('fair', ['KOSCIUSKO', 'COUNTY FAIR', 'July 2027', 'Warsaw, IN', 'Tractor pull', '4-H show'], '#c8d8e8'), -W / 2 + 0.02, 1.75, 9.6, 0.5, 0.7, PI / 2);
  // lamps: pendants over the counter, ceiling fixtures over the booths, warm kitchen
  for (let x = cx0 + 0.8; x < cx1; x += 1.8) { lampShade(r, x, 2.15, cz0 + 0.25, 'vinyl'); r.light(x, 2.12, cz0 + 0.25, { c: 0xffd2a0, i: 2.2, r: 7, dir: [0, -1, 0], pow: 0.8, soft: 0.1 }); }
  for (const b of L.booths) { r.cyl(b.x, b.z, H - 0.1, H - 0.02, 0.24, 'plain', { tint: 0xfff4d8, seg: 14 }); r.light(b.x, H - 0.15, b.z, { c: 0xffe6c0, i: 2.4, r: 8, dir: [0, -1, 0], pow: 0.6, soft: 0.2 }); }
  for (const [x, z] of [[0, 3.5], [3.5, 3.6], [-2.5, D - 8], [2.5, D - 8], [W / 2 - 2, D - 8]]) { r.box(x - 0.6, H - 0.06, z - 0.3, x + 0.6, H, z + 0.3, 'plain', { tint: 0xfff6e0, occ: false }); r.light(x, H - 0.1, z, { c: 0xfff0d8, i: 3.0, r: 9, dir: [0, -1, 0], pow: 0.5, soft: 0.4 }); }
  for (const x of [-0.5, 1.6]) r.light(x, 2.3, D - 1.6, { c: 0xfff4e4, i: 3.2, r: 6, dir: [0, -1, 0], pow: 0.4 });
  r.light((passX0 + passX1) / 2, 1.6, kz + 0.07, { c: 0xffa060, i: 1.0, r: 3, dir: [0, -1, 0], pow: 1 }); // heat lamps at the pass
  // neon OPEN in the window + glowing pie case
  const glow = [];
  { const n = glowPanel(T.neon('open', 'Open', '#ff3a3a', { font: 'Arial, sans-serif', size: 90 }), 0.9, 0.3, { transparent: true, add: true, k: 1.6 }); place(n, windows[0] ? (windows[0][0] + windows[0][1]) / 2 : doorX + 1.5, 1.95, 0.06, PI); glow.push(n); r.add(n); }
  // ---- gameplay layout
  L.staff.S01 = { x: 1.4, z: cz1 + 0.6, yaw: YAW.toFront, anim: 'idle', home: true };
  L.staff.S02 = { x: (passX0 + passX1) / 2, z: kz + 0.5, yaw: YAW.toFront, anim: 'work', home: true };
  L.pass = { x: (passX0 + passX1) / 2, y: 1.19, z: kz - 0.02 };
  L.counter = { x0: cx0, x1: cx1, z0: cz0, z1: cz1, y: 1.06 };
  L.coffee = { x: cmx, z: kz - 0.7 };
  // walk graph (waitress): behind the counter -> around the left end -> the floor aisles
  const az = cz0 - 1.4; const gapX = cx0 - 0.55;
  L.nav = { nodes: { back: [1.4, cz1 + 0.6], passS: [L.pass.x, kz - 0.55], coffee: [cmx, kz - 0.75], backL: [gapX, cz1 + 0.55], gap: [gapX, az], aisleL: [-W / 2 + 2.0, az], aisleR: [W / 2 - 1.6, az], front: [doorX, 2.2], frontL: [-W / 2 + 2.0, 2.2], frontR: [W / 2 - 1.6, 2.2] },
    edges: [['back', 'passS'], ['back', 'coffee'], ['passS', 'coffee'], ['back', 'backL'], ['backL', 'gap'], ['gap', 'aisleL'], ['gap', 'aisleR'], ['aisleL', 'frontL'], ['aisleR', 'frontR'], ['frontL', 'front'], ['frontR', 'front'], ['gap', 'front']] };
  L.spawn = { x: doorX, z: 1.2, yaw: PI };
  L.boxes.push({ id: 'counter', name: 'Counter', min: [cx0, 0.8, cz0 - 0.2], max: [cx1, 1.2, cz1], prompts: { use: 'Order at the counter' }, act: 'menu' });
  L.boxes.push({ id: 'piecase', name: 'Pie case', min: [pcx - 0.35, 1.05, cz0], max: [pcx + 0.35, 1.45, cz1], prompts: { use: 'Order pie' }, act: 'menu' });
  L.booths.forEach((b, i) => L.boxes.push({ id: 'menu' + i, name: 'Menu', min: [b.menu.x - 0.15, 0.74, b.menu.z - 0.15], max: [b.menu.x + 0.15, 0.95, b.menu.z + 0.15], prompts: { use: 'Read the menu / order' }, act: 'menu', booth: i }));
  r.box(0, 0, 0, 0, 0, 0, 'plain'); // (keeps the plain material in the merge list)
  for (const b of L.booths) { const mm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.012, 0.3), new THREE.MeshStandardMaterial({ map: T.sign('dmenu', ['MENU'], { bg: '#7a1a1a', color: '#f3d27a', w: 128, h: 128 }), roughness: 0.6 })); mm.position.set(b.menu.x, 0.766, b.menu.z); mm.rotation.y = 0.3; r.add(mm); }
  return { room: r, L, views, glow, env: { wall: 0xc8b8a0, floor: 0x6a6460, ceil: 0xd8d4cc, lamp: 0xffe0b0, lampI: 3.2, window: 0xb8c8d8, size: [W, H, D] }, key: { dir: [0.3, 1, 0.4], i: 1.2, c: 0xffe8cc } };
}

// ================================================================== GAS STATION / CONVENIENCE STORE
export function buildGas(id, W, D, doorX, cfg) {
  const H = 3.3; const r = new Room(id, { W, D, H });
  mats(r, { tile: bakedMaterial('tile', { map: T.tile('gtile'), roughness: 0.35, env: 0.6 }), goodsA: bakedMaterial('goodsA', { map: T.shelfGoods('snack', ['#d32f2f', '#f9a825', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00', '#fafafa']), roughness: 0.6 }),
    goodsB: bakedMaterial('goodsB', { map: T.shelfGoods('auto', ['#1e88e5', '#fdd835', '#43a047', '#e53935', '#424242', '#00acc1']), roughness: 0.6 }), counterTop: bakedMaterial('counterTop', { map: T.formica('gfor', '#b8b2a6'), roughness: 0.35 }) });
  r.mats.tile.uv = 1.8; r.mats.goodsA.uv = 2.4; r.mats.goodsB.uv = 2.4;
  r.ambient = { L: [0.06, 0.062, 0.065], D: [0.03, 0.035, 0.04] };
  const doorW = cfg.doorW || 2.0; const windows = winsAround(W, doorX, doorW, 0.5, 2.6);
  const views = shell(r, { floor: 'tile', wall: 'paintW', H, doorX, doorW, windows, floorUV: 1.8 });
  const L = { seats: [], staff: {}, boxes: [], shelves: [] };
  // counter (left of the door), register, lottery case, hot dog roller
  const kx0 = -W / 2 + 0.4, kx1 = -W / 2 + 4.2, kz0 = 2.0, kz1 = 2.75;
  r.box(kx0 + 1.4, 0, kz0, kx1, 1.0, kz1, 'paintD', { solid: 1.0 }); r.box(kx0 + 1.35, 1.0, kz0 - 0.05, kx1 + 0.05, 1.05, kz1 + 0.05, 'counterTop');
  r.box(kx1 - 0.75, 0, kz1, kx1, 1.0, 5.2, 'paintD', { solid: 1.0 }); r.box(kx1 - 0.8, 1.0, kz1, kx1 + 0.05, 1.05, 5.25, 'counterTop'); // L return
  r.box(kx0 + 2.2, 1.05, kz0 + 0.2, kx0 + 2.6, 1.32, kz0 + 0.55, 'paintD'); r.box(kx0 + 2.25, 1.3, kz0 + 0.15, kx0 + 2.55, 1.5, kz0 + 0.3, 'plain', { tint: 0x222 }); // register + screen
  r.box(kx1 - 0.7, 1.05, 3.2, kx1 - 0.1, 1.22, 3.9, 'steel'); for (let i = 0; i < 5; i++) r.cyl(kx1 - 0.4, 3.3 + i * 0.13, 1.22, 1.22, 0.02, 'plain', { tint: 0xc05a30, seg: 6 }); // roller grill
  r.box(-W / 2 + 0.05, 1.0, 1.0, -W / 2 + 0.35, 2.4, 4.6, 'paintD'); // back wall case (lottery / phone cards)
  decal(r, 'lotto', T.sign('lotto', ['HOOSIER LOTTERY', 'SCRATCH-OFFS'], { bg: '#0d47a1', color: '#ffeb3b', w: 512, h: 128 }), -W / 2 + 0.36, 2.15, 2.8, 2.6, 0.5, PI / 2);
  { const g = glowPanel(T.shelfGoods('tickets', ['#ffeb3b', '#e91e63', '#00e676', '#ff9100', '#40c4ff']), 3.4, 1.0, { k: 0.9 }); place(g, -W / 2 + 0.37, 1.45, 2.8, PI / 2); r.add(g); }
  // gondolas
  for (const [gx, mat] of [[-1.2, 'goodsA'], [2.0, 'goodsA'], [5.2, 'goodsB']]) { const z0 = 3.6, z1 = D - 3.2;
    r.box(gx - 0.45, 0, z0, gx + 0.45, 1.55, z1, mat, { solid: 1.55, uv: 2.4 }); r.box(gx - 0.47, 1.55, z0, gx + 0.47, 1.6, z1, 'paintW');
    L.shelves.push({ x: gx, z0, z1, kind: mat === 'goodsA' ? 'snacks' : 'auto' }); }
  // coolers along the back wall (glowing doors) + coffee station on the right wall
  const cz = D - 0.9; const glow = [];
  r.box(-W / 2 + 4.5, 0, cz, W / 2 - 0.5, 2.3, D, 'steel', { solid: 2.3 });
  { const parts = []; for (let x = -W / 2 + 4.9; x < W / 2 - 1.3; x += 0.95) { const pg = new THREE.PlaneGeometry(0.85, 1.75); pg.rotateY(PI); pg.translate(x + 0.42, 1.1, cz - 0.01); parts.push(pg); r.box(x - 0.03, 0.2, cz - 0.05, x, 2.0, cz, 'chrome', { occ: false }); }
    const g = glowPanel(T.coolerFill(), 1, 1, { k: 1.3 }); g.geometry.dispose(); g.geometry = mergeGeometries(parts); glow.push(g); r.add(g); }
  r.light(0, 1.2, cz - 0.4, { c: 0xe6f4ff, i: 2.2, r: 5, dir: [0, 0, -1], pow: 0.5 }); r.light(6, 1.2, cz - 0.4, { c: 0xe6f4ff, i: 2.2, r: 5, dir: [0, 0, -1], pow: 0.5 });
  const ccx = W / 2 - 0.45; r.box(ccx - 0.4, 0, 2.0, W / 2, 0.95, 4.6, 'paintD', { solid: 0.95 }); r.box(ccx - 0.45, 0.95, 2.0, W / 2, 1.0, 4.6, 'counterTop');
  for (const z of [2.5, 3.2, 3.9]) { r.box(ccx - 0.3, 1.0, z - 0.2, ccx + 0.2, 1.55, z + 0.2, 'steel'); }
  decal(r, 'coffee', T.sign('gcoffee', ['FRESH COFFEE', 'any size $1.29'], { bg: '#4e342e', color: '#ffe0b2', w: 512, h: 128 }), W / 2 - 0.02, 2.0, 3.3, 1.8, 0.45, -PI / 2);
  decal(r, 'prepay', T.sign('prepay', ['PLEASE PREPAY', 'or pay at the pump'], { bg: '#b71c1c', color: '#fff', w: 512, h: 128 }), doorX + 1.6, 2.6, 0.02, 1.2, 0.3, 0);
  decal(r, 'brand', T.sign('pplus', ['PANTRY PLUS'], { bg: '#c62828', color: '#fff', w: 512, h: 96, border: '#ffeb3b' }), -W / 2 + 0.02, 2.75, 7.0, 3.0, 0.55, PI / 2);
  // fluorescent troffers
  for (let x = -W / 2 + 2.5; x < W / 2 - 1; x += 3.4) for (let z = 2.0; z < D - 1; z += 3.2) { r.box(x - 0.6, H - 0.04, z - 0.3, x + 0.6, H, z + 0.3, 'plain', { tint: 0xf4f8ff, occ: false }); r.light(x, H - 0.1, z, { c: 0xeef4ff, i: 2.6, r: 8, dir: [0, -1, 0], pow: 0.5, soft: 0.4 }); }
  L.staff.S03 = { x: kx0 + 2.4, z: kz0 + 1.25, yaw: YAW.toFront, anim: 'idle', home: true };
  L.register = { x: kx0 + 2.4, y: 1.1, z: kz0 + 0.35 }; L.counter = { x0: kx0 + 1.4, x1: kx1, z0: kz0, z1: kz1 };
  L.nav = { nodes: { home: [kx0 + 2.4, kz0 + 1.25], side: [kx0 + 0.9, 4.0] }, edges: [['home', 'side']] };
  L.spawn = { x: doorX, z: 1.2, yaw: PI };
  L.boxes.push({ id: 'counter', name: 'Counter / register', min: [kx0 + 1.4, 0.8, kz0 - 0.25], max: [kx1, 1.4, kz1], prompts: { use: 'Buy / pay for gas' }, act: 'menu' });
  L.boxes.push({ id: 'lottery', name: 'Scratch-off tickets', min: [kx0 + 1.4, 1.0, kz0 - 0.1], max: [kx0 + 2.0, 1.3, kz0 + 0.5], prompts: { use: 'Buy a scratch-off' }, act: 'lottery' });
  L.boxes.push({ id: 'coffeebar', name: 'Coffee station', min: [ccx - 0.5, 0.9, 2.0], max: [W / 2, 1.6, 4.6], prompts: { use: 'Get a coffee' }, act: 'buy:gcoffee' });
  L.boxes.push({ id: 'roller', name: 'Hot dog roller', min: [kx1 - 0.75, 1.0, 3.1], max: [kx1, 1.3, 4.0], prompts: { use: 'Get a hot dog' }, act: 'buy:hotdog' });
  L.boxes.push({ id: 'coolers', name: 'Coolers', min: [-W / 2 + 4.5, 0.3, cz - 0.3], max: [W / 2 - 0.5, 2.0, cz], prompts: { use: 'Take a drink' }, act: 'shelf:drinks', steal: true });
  L.shelves.forEach((s, i) => L.boxes.push({ id: 'shelf' + i, name: s.kind === 'snacks' ? 'Snack aisle' : 'Car care aisle', min: [s.x - 0.55, 0.2, s.z0], max: [s.x + 0.55, 1.6, s.z1], prompts: { use: 'Look at the shelf' }, act: 'shelf:' + s.kind, steal: true }));
  return { room: r, L, views, glow, env: { wall: 0xe8e8e4, floor: 0xb0aca2, ceil: 0xe8ecf0, lamp: 0xeef4ff, lampI: 3.6, window: 0xc0ccd8, size: [W, H, D] }, key: { dir: [-0.2, 1, 0.3], i: 1.3, c: 0xf0f4ff } };
}

// ================================================================== BAR
export function buildBar(id, W, D, doorX, cfg) {
  const H = 3.3; const r = new Room(id, { W, D, H });
  mats(r, { planks: bakedMaterial('planks', { map: T.planks('barfloor', [92, 60, 38]), roughness: 0.55, env: 0.5 }), brick: bakedMaterial('brick', { map: T.brick(), roughness: 0.95 }),
    panel: bakedMaterial('panel', { map: T.panel('bpanel', [70, 44, 28]), roughness: 0.6 }), bartop: bakedMaterial('bartop', { map: T.planks('bartop', [120, 72, 36]), roughness: 0.25, env: 0.8 }),
    bottles: bakedMaterial('bottles', { map: T.bottles(), roughness: 0.3, env: 0.8 }), felt: bakedMaterial('felt', { map: T.felt(), roughness: 0.95 }), vinyl: bakedMaterial('vinyl', { map: T.vinyl('bvinyl', '#2a1a14'), roughness: 0.5 }) });
  r.mats.planks.uv = 2.2; r.mats.brick.uv = 2.4; r.mats.bottles.uv = 3.0;
  r.ambient = { L: [0.15, 0.115, 0.09], D: [0.05, 0.05, 0.055] };
  const doorW = cfg.doorW || 1.6; const windows = winsAround(W, doorX, doorW, 0.8, 1.4).filter((_, i) => i % 2 === 0).map(([a, b]) => [a, b, 1.2, 2.2]);
  const views = shell(r, { floor: 'planks', wall: 'brick', front: 'panel', H, doorX, doorW, windows, floorUV: 2.2 });
  r.box(-W / 2, 0, 0, -W / 2 + 0.03, 1.1, D, 'panel', { occ: false }); r.box(-W / 2, 0, D - 0.03, W / 2, 1.1, D, 'panel', { occ: false });
  const L = { seats: [], staff: {}, boxes: [] }; const glow = [];
  // the bar: along the right wall
  const bx0 = W / 2 - 3.2, bx1 = W / 2 - 2.55, bz0 = 2.6, bz1 = D - 2.0;
  r.box(bx0, 0, bz0, bx1, 1.05, bz1, 'panel', { solid: 1.1 }); r.box(bx0 - 0.15, 1.05, bz0 - 0.1, bx1 + 0.05, 1.1, bz1 + 0.05, 'bartop'); r.box(bx0 - 0.06, 0.12, bz0, bx0, 0.17, bz1, 'chrome', { occ: false });
  r.box(bx0, 0, bz0 - 0.65, W / 2, 1.05, bz0, 'panel', { solid: 1.1 }); r.box(bx0 - 0.15, 1.05, bz0 - 0.75, W / 2, 1.1, bz0, 'bartop');
  for (let z = bz0 + 0.45; z < bz1 - 0.2; z += 0.8) { stool(r, bx0 - 0.55, z, 0.78, 'vinyl'); L.seats.push({ x: bx0 - 0.5, z, yaw: YAW.toRight, h: 0.76, stool: true, table: { x: bx0 + 0.1, z } }); }
  // back bar: shelves of bottles, mirror, taps
  r.box(W / 2 - 0.55, 0, bz0, W / 2, 0.95, bz1, 'panel', { solid: 0.95 }); r.box(W / 2 - 0.6, 0.95, bz0, W / 2, 0.99, bz1, 'bartop');
  r.box(W / 2 - 0.3, 1.1, bz0 + 0.2, W / 2 - 0.02, 2.5, bz1 - 0.2, 'bottles', { uv: 3.0 });
  for (let i = 0; i < 5; i++) { const z = bz0 + 1.4 + i * 0.22; r.cyl(bx0 + 0.35, z, 1.1, 1.45, 0.022, 'chrome', { seg: 6 }); r.box(bx0 + 0.3, 1.4, z - 0.03, bx0 + 0.4, 1.55, z + 0.03, 'plain', { tint: [0xb08020, 0x203060, 0xa02020, 0x207040, 0xd0d0c0][i] }); }
  // pool table
  const px = -1.2, pz = D - 4.6; const PT = { x: px, z: pz, L: 2.24, Wd: 1.12, y: 0.8 };
  r.box(px - 0.7, 0, pz - 1.25, px + 0.7, 0.68, pz + 1.25, 'panel', { solid: 0.8 }); r.box(px - PT.Wd / 2, 0.68, pz - PT.L / 2, px + PT.Wd / 2, PT.y, pz + PT.L / 2, 'felt');
  for (const [a, b, c, d] of [[-0.7, -0.56, -1.25, 1.25], [0.56, 0.7, -1.25, 1.25], [-0.56, 0.56, -1.25, -1.12], [-0.56, 0.56, 1.12, 1.25]]) r.box(px + a, 0.68, pz + c, px + b, 0.86, pz + d, 'panel');
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) r.cyl(px + a * 0.55, pz + b * 1.1, 0, 0.68, 0.08, 'panel', { seg: 8 });
  r.box(px - 0.5, 1.25, pz - 0.8, px + 0.5, 1.4, pz + 0.8, 'paintD', { occ: false }); r.light(px, 1.25, pz - 0.5, { c: 0xfff0d0, i: 3.4, r: 4, dir: [0, -1, 0], pow: 1.5, soft: 0.1 }); r.light(px, 1.25, pz + 0.5, { c: 0xfff0d0, i: 3.4, r: 4, dir: [0, -1, 0], pow: 1.5, soft: 0.1 });
  { const g = glowPanel(T.sign('plowlamp', ['THE RUSTY PLOW'], { bg: '#2a1810', color: '#ffcc80', w: 512, h: 96 }), 1.0, 0.15, { k: 0.8 }); place(g, px, 1.33, pz, PI / 2); g.rotation.x = 0; r.add(g); glow.push(g); }
  // darts: board on the left wall, oche line on the floor
  const DB = { x: -W / 2 + 0.06, y: 1.73, z: 3.6, r: 0.2255 };
  r.box(-W / 2, 1.2, DB.z - 0.7, -W / 2 + 0.04, 2.3, DB.z + 0.7, 'paintD'); // backboard
  { const g = new THREE.Mesh(new THREE.CircleGeometry(DB.r, 48), new THREE.MeshStandardMaterial({ map: T.dartboard(), roughness: 0.8 })); g.position.set(DB.x, DB.y, DB.z); g.rotation.y = PI / 2; g.name = 'dartboard'; r.add(g); }
  r.box(-W / 2 + 2.37, 0, DB.z - 0.4, -W / 2 + 2.41, 0.006, DB.z + 0.4, 'chrome', { occ: false }); r.light(-W / 2 + 1.2, 2.6, DB.z, { c: 0xfff4e0, i: 1.8, r: 4, dir: [-0.6, -1, 0], pow: 1.2 });
  decal(r, 'chalk', T.sign('chalk', ['301', 'TINA  -  KENNY', '  ', 'LEAGUE THURS 7PM'], { bg: '#1e2a22', color: '#e8e8e0', w: 256, h: 256, weight: 500 }), -W / 2 + 0.02, 1.7, DB.z + 1.3, 0.6, 0.6, PI / 2);
  // high-top tables + a booth bench along the front
  for (const [tx, tz] of [[-W / 2 + 3.2, D - 1.8], [-3.6, 2.3], [-0.6, 2.3]]) { r.cyl(tx, tz, 0, 1.02, 0.05, 'paintD', { seg: 8 }); r.cyl(tx, tz, 1.0, 1.05, 0.38, 'bartop', { seg: 18 }); r.cyl(tx, tz, 0, 0.03, 0.25, 'paintD', { seg: 10 }); r.solids.push([tx - 0.4, tz - 0.4, tx + 0.4, tz + 0.4, 1.05]);
    for (const a of [0.6, 2.6]) { const sx = tx + Math.cos(a) * 0.6, sz = tz + Math.sin(a) * 0.6; stool(r, sx, sz, 0.76, 'vinyl'); L.seats.push({ x: sx, z: sz, yaw: Math.atan2(sx - tx, sz - tz) + 0, h: 0.76, stool: true, table: { x: tx, z: tz } }); } }
  // jukebox + neon beer signs
  { r.box(-W / 2 + 0.5, 0, D - 0.7, -W / 2 + 1.4, 1.5, D - 0.1, 'paintD', { solid: 1.5 }); const g = glowPanel(T.sign('juke', ['JUKEBOX', '3 PLAYS $1'], { bg: '#4a148c', color: '#ffeb3b', glow: '#ff4081', w: 256, h: 128 }), 0.8, 0.6, { k: 1.4 }); place(g, -W / 2 + 0.95, 1.05, D - 0.71, PI); r.add(g); glow.push(g); }
  for (const [s, c, x, y, z, ry] of [['Kessler Lager', '#ffb300', W / 2 - 0.05, 2.75, (bz0 + bz1) / 2, -PI / 2], ['Old Wabash', '#29b6f6', -W / 2 + 0.06, 2.6, 7.5, PI / 2], ['Cold Beer', '#ff1744', doorX + 2.6, 2.0, 0.08, 0]]) {
    const g = glowPanel(T.neon(s, s, c), 1.4, 0.44, { transparent: true, add: true, k: 1.8 }); place(g, x, y, z, ry); r.add(g); glow.push(g); r.light(x + (ry === -PI / 2 ? -0.4 : ry === PI / 2 ? 0.4 : 0), y, z + (ry === PI ? 0.4 : 0), { c: LIN(c), i: 1.6, r: 5 }); }
  // lamps: dim pendants over the bar, wall sconces
  for (let z = bz0 + 0.8; z < bz1; z += 1.9) { lampShade(r, bx0 - 0.1, 2.0, z, 'paintD'); r.light(bx0 - 0.1, 1.98, z, { c: 0xffc890, i: 3.4, r: 6, dir: [0, -1, 0], pow: 1.2, soft: 0.1 }); }
  for (const z of [3, 7, D - 2]) r.light(-W / 2 + 0.3, 2.1, z, { c: 0xffb070, i: 1.9, r: 5 });
  r.light(W / 2 - 1.3, 2.6, (bz0 + bz1) / 2, { c: 0xffd8a0, i: 2.8, r: 8 }); r.light(W / 2 - 1.3, 2.6, bz0 + 1.2, { c: 0xffd8a0, i: 1.8, r: 6 });
  L.staff.S04 = { x: W / 2 - 1.5, z: bz0 + 2.2, yaw: YAW.toLeft, anim: 'idle', home: true };
  L.staff.S05 = { seat: 2 }; // Merle on the third stool
  L.staff.S06 = { x: -W / 2 + 2.9, z: DB.z + 1.4, yaw: YAW.toLeft, anim: 'idle', home: true };
  L.bar = { x0: bx0, x1: bx1, z0: bz0, z1: bz1, y: 1.1 }; L.darts = DB; L.pool = PT; L.oche = { x: -W / 2 + 2.6, z: DB.z };
  L.nav = { nodes: { home: [W / 2 - 1.5, bz0 + 2.2], taps: [bx0 + 0.7, bz0 + 2.3], end: [W / 2 - 1.5, bz1 - 0.5] }, edges: [['home', 'taps'], ['home', 'end']] };
  L.spawn = { x: doorX, z: 1.2, yaw: PI };
  L.boxes.push({ id: 'bar', name: 'The bar', min: [bx0 - 0.2, 0.9, bz0], max: [bx1, 1.3, bz1], prompts: { use: 'Order a drink' }, act: 'menu' });
  L.boxes.push({ id: 'darts', name: 'Dartboard', min: [-W / 2, 1.1, DB.z - 0.8], max: [-W / 2 + 0.2, 2.4, DB.z + 0.8], reach: 4.0, prompts: { use: 'Throw a dart' }, act: 'darts' });
  L.boxes.push({ id: 'pool', name: 'Pool table', min: [px - 0.75, 0.6, pz - 1.3], max: [px + 0.75, 0.95, pz + 1.3], reach: 2.4, prompts: { use: 'Play pool ($1)' }, act: 'pool' });
  L.boxes.push({ id: 'jukebox', name: 'Jukebox', min: [-W / 2 + 0.5, 0.4, D - 0.75], max: [-W / 2 + 1.4, 1.5, D - 0.1], prompts: { use: 'Play a song ($1)' }, act: 'jukebox' });
  return { room: r, L, views, glow, env: { wall: 0x6a3a28, floor: 0x3a2618, ceil: 0x2a2220, lamp: 0xffb070, lampI: 1.4, window: 0x202838, size: [W, H, D] }, key: { dir: [0.4, 1, 0.2], i: 0.55, c: 0xffd0a0 } };
}

// ================================================================== HARDWARE STORE
export function buildHardware(id, W, D, doorX, cfg) {
  const H = 3.8; const r = new Room(id, { W, D, H });
  mats(r, { goods: bakedMaterial('goods', { map: T.shelfGoods('hw', ['#c62828', '#f9a825', '#1565c0', '#2e7d32', '#795548', '#9e9e9e', '#ff7043'], true), roughness: 0.6 }),
    paint: bakedMaterial('paintcans', { map: T.shelfGoods('paint', ['#eeeeee', '#bdbdbd', '#90caf9', '#a5d6a7', '#fff59d', '#ef9a9a', '#8d6e63']), roughness: 0.5 }),
    peg: bakedMaterial('peg', { map: T.pegboard(), roughness: 0.8 }), planks: bakedMaterial('planks', { map: T.planks('hwfloor', [128, 98, 66]), roughness: 0.6, env: 0.4 }), counterTop: bakedMaterial('counterTop', { map: T.planks('hwtop', [140, 100, 60]), roughness: 0.4 }) });
  r.mats.goods.uv = 2.6; r.mats.paint.uv = 2.2; r.mats.peg.uv = 2.4; r.mats.planks.uv = 2.4;
  r.ambient = { L: [0.06, 0.058, 0.054], D: [0.03, 0.034, 0.04] };
  const doorW = cfg.doorW || 2.0; const windows = winsAround(W, doorX, doorW, 0.6, 2.6);
  const views = shell(r, { floor: 'planks', wall: 'block', H, doorX, doorW, windows, wallTint: 0xd8d0c4, floorUV: 2.4 });
  const L = { seats: [], staff: {}, boxes: [], aisles: [] }; const glow = [];
  // checkout counter to the right of the door
  const cx0 = doorX + 2.2, cx1 = doorX + 4.8, cz0 = 2.2, cz1 = 2.95;
  r.box(cx0, 0, cz0, cx1, 0.95, cz1, 'ply', { solid: 1.0, tint: 0x8a6a48 }); r.box(cx0 - 0.05, 0.95, cz0 - 0.05, cx1 + 0.05, 1.0, cz1 + 0.05, 'counterTop');
  r.box(cx0 + 0.4, 1.0, cz0 + 0.15, cx0 + 0.8, 1.25, cz0 + 0.5, 'paintD');
  // aisles (shelving units) + aisle signs
  const names = ['TOOLS', 'ELECTRICAL', 'PLUMBING', 'FASTENERS', 'PAINT'];
  const ax = [-W / 2 + 3.2, -W / 2 + 6.4, -W / 2 + 9.6, -W / 2 + 12.8, -W / 2 + 16.0];
  ax.forEach((x, i) => { const z0 = 5.0, z1 = D - 5.2; const mat = names[i] === 'PAINT' ? 'paint' : 'goods'; r.box(x - 0.55, 0, z0, x + 0.55, 2.2, z1, mat, { solid: 2.2, uv: 2.6 }); r.box(x - 0.58, 2.2, z0, x + 0.58, 2.25, z1, 'steel');
    for (const [dz, ry] of [[-0.01, PI], [0.01, 0]]) { const s = glowPanel(T.sign('aisle' + i, [names[i]], { bg: '#c62828', color: '#fff', w: 256, h: 64 }), 1.2, 0.3, { k: 0.7 }); place(s, x, 3.0, z0 + 0.4 + dz, ry); r.add(s); glow.push(s); }
    L.aisles.push({ x, z0, z1, name: names[i] }); });
  // pegboard wall (left) + lumber/bins along the right wall
  r.box(-W / 2, 0.6, 3.0, -W / 2 + 0.05, 2.6, D - 2.0, 'peg', { occ: false });
  for (let z = 4; z < D - 3; z += 1.6) { r.box(W / 2 - 0.9, 0, z, W / 2, 0.9, z + 1.4, 'steel', { solid: 0.9 }); r.box(W / 2 - 0.85, 0.9, z + 0.05, W / 2 - 0.05, 0.95, z + 1.35, 'goods', { uv: 1.0 }); }
  // sporting goods counter at the back (glass case)
  const sx0 = -1.5, sx1 = 4.5, sz = D - 2.6; r.box(sx0, 0, sz, sx1, 0.95, sz + 0.65, 'ply', { solid: 1.0, tint: 0x6a5a48 }); r.box(sx0, 0.95, sz, sx1, 1.0, sz + 0.65, 'glass');
  r.box(sx0, 1.8, D - 0.2, sx1, 2.5, D - 0.05, 'paintD'); decal(r, 'sporting', T.sign('sport', ['SPORTING GOODS', 'ID REQUIRED FOR AMMUNITION'], { bg: '#1b5e20', color: '#fff', w: 512, h: 128 }), (sx0 + sx1) / 2, 2.15, D - 0.21, 3.2, 0.6, PI);
  decal(r, 'weller', T.sign('weller', ['WELLER HARDWARE', 'since 1952'], { bg: '#7a1a12', color: '#f8e8c8', w: 512, h: 128, font: 'Georgia, serif' }), -W / 2 + 0.06, 3.0, D / 2, 4.0, 1.0, PI / 2);
  // fluorescent strips
  for (const x of ax.concat([W / 2 - 2.2])) for (let z = 3.5; z < D - 1; z += 4.0) { r.box(x - 0.1, H - 0.08, z - 1.2, x + 0.1, H, z + 1.2, 'plain', { tint: 0xf4f8ff, occ: false }); r.light(x, H - 0.15, z, { c: 0xeef3ff, i: 3.2, r: 9, dir: [0, -1, 0], pow: 0.4, soft: 0.5 }); }
  r.light(cx0 + 1.2, 2.6, cz0 + 0.5, { c: 0xfff0d8, i: 2.0, r: 5, dir: [0, -1, 0] });
  L.staff.S07 = { x: (cx0 + cx1) / 2, z: cz1 + 0.75, yaw: YAW.toFront, anim: 'idle', home: true };
  L.counter = { x0: cx0, x1: cx1, z0: cz0, z1: cz1 }; L.sporting = { x0: sx0, x1: sx1, z: sz };
  L.nav = { nodes: { home: [(cx0 + cx1) / 2, cz1 + 0.75], mid: [W / 2 - 3.4, cz1 + 0.75], back: [W / 2 - 3.4, sz - 0.9], sport: [(sx0 + sx1) / 2, sz + 1.2], sportF: [(sx0 + sx1) / 2, sz - 0.8] }, edges: [['home', 'mid'], ['mid', 'back'], ['back', 'sportF']] };
  L.spawn = { x: doorX, z: 1.2, yaw: PI };
  L.boxes.push({ id: 'checkout', name: 'Checkout', min: [cx0, 0.8, cz0 - 0.2], max: [cx1, 1.3, cz1], prompts: { use: 'Buy' }, act: 'menu' });
  L.boxes.push({ id: 'sporting', name: 'Sporting goods counter', min: [sx0, 0.8, sz - 0.1], max: [sx1, 1.2, sz + 0.65], prompts: { use: 'Ask for a magazine / ammo' }, act: 'menu:sport' });
  L.aisles.forEach((a, i) => L.boxes.push({ id: 'aisle' + i, name: `Aisle: ${a.name.toLowerCase()}`, min: [a.x - 0.62, 0.2, a.z0], max: [a.x + 0.62, 2.2, a.z1], prompts: { use: 'Browse the aisle' }, act: 'shelf:' + a.name, steal: true }));
  return { room: r, L, views, glow, env: { wall: 0xd0c8bc, floor: 0x8a6a48, ceil: 0xd8dce0, lamp: 0xeef3ff, lampI: 3.2, window: 0xc0ccd8, size: [W, H, D] }, key: { dir: [0.2, 1, -0.3], i: 1.2, c: 0xf4f4ff } };
}

// ================================================================== BANK
export function buildBank(id, W, D, doorX, cfg) {
  const H = 3.6; const r = new Room(id, { W, D, H });
  mats(r, { carpet: bakedMaterial('carpet', { map: T.carpet(), roughness: 1 }), marble: bakedMaterial('marble', { map: T.formica('marble', '#d9d4ca'), roughness: 0.2, env: 0.9 }),
    panel: bakedMaterial('panel', { map: T.panel('bkpanel', [110, 78, 52]), roughness: 0.45, env: 0.6 }), tileB: bakedMaterial('tileB', { map: T.tile('btile', '#c8c2b6', '#b8b2a6'), roughness: 0.3, env: 0.7 }) });
  r.mats.carpet.uv = 1.5; r.mats.panel.uv = 1.2;
  r.ambient = { L: [0.05, 0.05, 0.05], D: [0.03, 0.034, 0.04] };
  const doorW = cfg.doorW || 1.8; const windows = winsAround(W, doorX, doorW, 0.7, 2.0);
  const views = shell(r, { floor: 'carpet', wall: 'paintW', front: 'panel', H, doorX, doorW, windows, wallTint: 0xe8e2d4, floorUV: 1.5 });
  r.box(-W / 2, 0, 0, -W / 2 + 0.03, 1.1, D, 'panel', { occ: false }); r.box(W / 2 - 0.03, 0, 0, W / 2, 1.1, D, 'panel', { occ: false });
  const L = { seats: [], staff: {}, boxes: [] }; const glow = [];
  // vestibule: glass partition with an inner door, tile floor, the ATM on the left wall
  const vz = 2.8; r.box(-W / 2, 0.001, 0, W / 2, 0.004, vz, 'tileB', { occ: false });
  const idx0 = doorX - 0.9, idx1 = doorX + 0.9;
  r.box(-W / 2, 0, vz - 0.04, idx0, H, vz + 0.04, 'glass', { solid: H, occ: false }); r.box(idx1, 0, vz - 0.04, W / 2, H, vz + 0.04, 'glass', { solid: H, occ: false });
  for (const x of [-W / 2 + 2, idx0, idx1, W / 2 - 2]) r.box(x - 0.04, 0, vz - 0.06, x + 0.04, H, vz + 0.06, 'steel', { occ: false });
  r.box(-W / 2, 2.4, vz - 0.06, W / 2, 2.48, vz + 0.06, 'steel', { occ: false });
  const atm = { x: -W / 2 + 0.35, z: 1.4 }; r.box(-W / 2, 0, atm.z - 0.45, -W / 2 + 0.55, 1.75, atm.z + 0.45, 'steel', { solid: 1.75 });
  { const g = glowPanel(T.sign('atmscr', ['LAKELAND', 'SAVINGS BANK', 'INSERT CARD'], { bg: '#0d3b66', color: '#e0f0ff', w: 256, h: 192 }), 0.32, 0.24, { k: 1.2, always: true }); place(g, -W / 2 + 0.56, 1.3, atm.z, PI / 2); r.add(g); glow.push(g); }
  { const g = glowPanel(T.sign('atm', ['ATM'], { bg: '#0d3b66', color: '#fff', w: 256, h: 96 }), 0.5, 0.18, { k: 1.4, always: true }); place(g, -W / 2 + 0.56, 1.95, atm.z, PI / 2); r.add(g); glow.push(g); }
  r.light(-W / 2 + 1.2, 2.3, 1.4, { c: 0xe8f0ff, i: 1.6, r: 5, dir: [0, -1, 0], pow: 0.6, layer: 'L' });
  // teller line: counter with glass above, 3 windows
  const tz0 = D - 5.2, tz1 = D - 4.5; const tx0 = -W / 2 + 2.0, tx1 = W / 2 - 2.0;
  r.box(tx0, 0, tz0, tx1, 1.1, tz1, 'panel', { solid: H }); r.box(tx0 - 0.05, 1.1, tz0 - 0.15, tx1 + 0.05, 1.16, tz1 + 0.05, 'marble');
  r.box(tx0, 1.16, tz0 + 0.3, tx1, 2.4, tz0 + 0.34, 'glass', { occ: false }); for (let x = tx0; x <= tx1 + 0.01; x += (tx1 - tx0) / 3) r.box(x - 0.04, 1.16, tz0 + 0.26, x + 0.04, 2.45, tz0 + 0.38, 'steel', { occ: false });
  r.box(tx0, 2.4, tz0 + 0.2, tx1, 2.9, tz0 + 0.45, 'panel');
  for (let i = 0; i < 3; i++) { const x = tx0 + (i + 0.5) * (tx1 - tx0) / 3; const g = glowPanel(T.sign('tw' + i, [i === 1 ? 'TELLER  ' + (i + 1) : 'CLOSED'], { bg: i === 1 ? '#1b5e20' : '#5d1a1a', color: '#fff', w: 256, h: 64 }), 0.5, 0.13, { k: 0.9 }); place(g, x, 2.62, tz0 + 0.19, PI); r.add(g); glow.push(g); }
  // stanchions
  for (let i = 0; i < 4; i++) { const x = -2 + i * 1.3; r.cyl(x, tz0 - 2.0, 0, 0.95, 0.03, 'chrome', { seg: 8 }); r.cyl(x, tz0 - 2.0, 0, 0.03, 0.16, 'chrome', { seg: 10 }); if (i < 3) r.box(x, 0.84, tz0 - 2.02, x + 1.3, 0.88, tz0 - 1.98, 'plain', { tint: 0x7a1a1a, occ: false }); }
  // desks behind the counter, the vault door, a writing table, a clock
  for (const x of [-3, 3]) { r.box(x - 0.8, 0, D - 2.6, x + 0.8, 0.76, D - 1.8, 'panel', { solid: 0.76 }); r.box(x - 0.2, 0.76, D - 2.4, x + 0.25, 1.1, D - 2.3, 'paintD'); }
  const vx = W / 2 - 2.4; r.box(vx - 1.2, 0, D - 0.25, vx + 1.2, 2.6, D, 'steel'); r.cyl(vx, D - 0.3, 0.2, 2.4, 1.0, 'chrome', { seg: 28 }); // vault door (decor; seen edge-on as a disk)
  r.box(-2.6, 0, tz0 - 3.6, -0.8, 1.05, tz0 - 3.0, 'marble', { solid: 1.05 });
  decal(r, 'slips', T.sign('slips', ['DEPOSIT', 'SLIPS'], { bg: '#e8e2d4', color: '#333', w: 256, h: 128 }), -1.7, 1.07, tz0 - 3.3, 0.5, 0.25, 0);
  decal(r, 'bankname', T.sign('bname', ['LAKELAND SAVINGS BANK', 'Member FDIC  -  est. 1911'], { bg: '#0d3b66', color: '#f0e6c8', w: 1024, h: 160, font: 'Georgia, serif' }), 0, 3.0, D - 0.01, 4.6, 0.7, PI);
  for (const [x, z] of [[-3, 5], [3, 5], [0, 7.5], [-3, D - 2], [3, D - 2], [-4, 1.4], [3.5, 1.4]]) { r.box(x - 0.6, H - 0.05, z - 0.6, x + 0.6, H, z + 0.6, 'plain', { tint: 0xfff6ea, occ: false }); r.light(x, H - 0.1, z, { c: 0xfff2e0, i: 2.4, r: 8, dir: [0, -1, 0], pow: 0.6, soft: 0.4 }); }
  L.staff.S08 = { x: 0, z: tz1 + 0.75, yaw: YAW.toFront, anim: 'idle', home: true };
  L.atm = atm; L.vestibule = vz; L.counter = { x0: tx0, x1: tx1, z0: tz0, z1: tz1 }; L.innerDoor = [idx0, idx1];
  L.nav = { nodes: { home: [0, tz1 + 0.75], desk: [-3, D - 1.4], vault: [vx, D - 1.2] }, edges: [['home', 'desk'], ['home', 'vault']] };
  L.spawn = { x: doorX, z: 1.2, yaw: PI };
  L.boxes.push({ id: 'atm', name: 'ATM', min: [-W / 2, 0.9, atm.z - 0.45], max: [-W / 2 + 0.6, 1.75, atm.z + 0.45], prompts: { use: 'Use the ATM' }, act: 'atm', always: true });
  L.boxes.push({ id: 'teller', name: 'Teller window', min: [-1.0, 1.0, tz0 - 0.2], max: [1.0, 1.6, tz0 + 0.35], prompts: { use: 'Deposit / withdraw' }, act: 'bank' });
  L.boxes.push({ id: 'slips', name: 'Deposit slips', min: [-2.6, 0.9, tz0 - 3.6], max: [-0.8, 1.2, tz0 - 3.0], prompts: { use: 'Fill a slip' }, act: 'bank' });
  return { room: r, L, views, glow, env: { wall: 0xe0d8c8, floor: 0x3c4656, ceil: 0xe8e4dc, lamp: 0xfff2e0, lampI: 3.0, window: 0xc0ccd8, size: [W, H, D] }, key: { dir: [0, 1, 0.3], i: 1.1, c: 0xfff4e8 } };
}

export const BUILDERS = { diner: buildDiner, gas: buildGas, bar: buildBar, hardware: buildHardware, bank: buildBank };

export { mats, shell, decal, lampShade, place };
