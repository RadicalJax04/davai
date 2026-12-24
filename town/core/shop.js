// The Fennimore Precision Medical shop (seed-3d.json shop_layout), built in prototype B2's style.
// x = east, z = south, y = up; floor y = 0. Seed coords (x from west wall, y from north wall) -> x - 12.5, z = y - 9.
// Everything still is added to a Builder and merged into one mesh per material. Dynamic things (doors) are returned
// as descriptions; main.js builds them. This file must stay importable in Node (tools/export_scene.mjs): no DOM.
import * as THREE from 'three';
import { Builder, rboxGeo } from './build.js';
import { atlasPlane } from './atlas.js';
import { FLOOR } from './look.js';

export const X0 = -12.5, X1 = 12.5, Z0 = -9, Z1 = 9, EAVE = 6.8, T = 0.22, BLOCK_H = 2.6;
export const OFF = { z: -4, h: 3.0, ceil: 2.85, xs: [-6.5, -1.5, 4.5, 9.5] }; // office strip along the north wall
export const CMM = { x0: 7.5, x1: X1, z0: -4, z1: 2, h: 2.9 };
export const DOCK = { x0: -11.0, x1: -8.0, h: 3.1 };        // roll-up in the south wall
export const SHIPD = { z0: 4.0, z1: 7.0, h: 3.0 };          // roll-up in the east wall
export const WELL = { x0: -16.5, x1: -2.5, z0: Z1 + T, z1: 24, y: -1.2, ramp: 8 }; // recessed truck well south of the dock
export const GROUND = -0.15;
const PI = Math.PI;
let seed = 4242; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const C = {
  blockPaint: 0xd8d3c6, blockLow: 0x8a8f94, tinIn: 0xd4d8da, steel: 0x6c7279, primer: 0x5d6670, machineWhite: 0xe4e4df, machineDark: 0x3a3f45,
  anthracite: 0x50565d, rackBlue: 0x24569c, rackOrange: 0xd8661a, ti: 0xc4c0b8, ss: 0xd6d9dc, cardboard: 0xb08458, pallet: 0x9c7b55, black: 0x18191b,
  red: 0xc62828, yellow: 0xe8b511, alu: 0x9da4ab, office: 0xe9e5da, officeLow: 0x8d9196, desk: 0xd7c3a2,
};

// doors: swing doors are leaves hinged on one jamb; 'roll' doors are roll-ups. axis = the wall's direction.
export const DOORS = [
  { id: 'main_door', name: 'Main entrance', kind: 'swing', axis: 'x', a: 0.5, fixed: Z0, w: 1.0, h: 2.15, swing: 1, glass: true },
  { id: 'd_insp_lab', name: 'Inspection lab door', kind: 'swing', axis: 'x', a: -8.2, fixed: OFF.z, w: 0.95, h: 2.1, swing: -1 },
  { id: 'd_qa_office', name: 'QA office door', kind: 'swing', axis: 'x', a: -2.6, fixed: OFF.z, w: 0.95, h: 2.1, swing: -1 },
  { id: 'd_front_office', name: 'Front office door', kind: 'swing', axis: 'x', a: 1.2, fixed: OFF.z, w: 0.95, h: 2.1, swing: -1 },
  { id: 'd_break_room', name: 'Break room door', kind: 'swing', axis: 'x', a: 6.8, fixed: OFF.z, w: 0.95, h: 2.1, swing: -1 },
  { id: 'd_restrooms', name: 'Restroom door', kind: 'swing', axis: 'x', a: 10.6, fixed: OFF.z, w: 0.9, h: 2.1, swing: -1 },
  { id: 'd_cmm', name: 'CMM room door', kind: 'swing', axis: 'z', a: -0.2, fixed: CMM.x0, w: 0.95, h: 2.1, swing: 1, glass: true },
  { id: 'cage_door', name: 'Nonconforming cage gate', kind: 'swing', axis: 'x', a: -1.0, fixed: 4.0, w: 1.0, h: 2.0, swing: -1, wire: true },
  { id: 'dock_door', name: 'Dock door', kind: 'roll', axis: 'x', a: (DOCK.x0 + DOCK.x1) / 2, fixed: Z1, w: DOCK.x1 - DOCK.x0, h: DOCK.h },
  { id: 'ship_door', name: 'Shipping door', kind: 'roll', axis: 'z', a: (SHIPD.z0 + SHIPD.z1) / 2, fixed: X1, w: SHIPD.z1 - SHIPD.z0, h: SHIPD.h },
];

// stations: where each person works (standing / sitting spot, facing yaw: 0 = -z/north, PI/2 = -x/west, -PI/2 = +x/east, PI = +z/south)
export const STATIONS = [
  { id: 'st_P01', person: 'P01', zone: 'front_office', pos: { x: 3.3, z: -4.75 }, yaw: 0, anim: 'sit', name: "Gene's desk" },
  { id: 'st_P02', person: 'P02', zone: 'qa_office', pos: { x: -4.4, z: -7.55 }, yaw: 0, anim: 'sit', name: "Denise's desk" },
  { id: 'st_P03', person: 'P03', zone: 'insp_lab', pos: { x: -10.0, z: -5.95 }, yaw: 0, anim: 'work', name: 'Granite surface plate' },
  { id: 'st_P04', person: 'P04', zone: 'front_office', pos: { x: -0.2, z: -6.85 }, yaw: PI / 2, anim: 'sit', name: "Tammy's desk" },
  { id: 'st_P05', person: 'P05', zone: 'dock', pos: { x: -7.5, z: 6.3 }, yaw: PI / 2, anim: 'work', name: 'Receiving desk' },
  { id: 'st_P06', person: 'P06', zone: 'swiss', pos: { x: 0.75, z: -0.85 }, yaw: 0.15, anim: 'work', name: 'Swiss lathe control' },
  { id: 'st_P07', person: 'P07', zone: 'mill', pos: { x: 4.75, z: 0.2 }, yaw: 0.3, anim: 'work', name: '5-axis mill control' },
  { id: 'st_P08', person: 'P08', zone: 'finishing', pos: { x: 2.4, z: 6.2 }, yaw: 0, anim: 'work', name: 'Deburr bench' },
  { id: 'st_P09', person: 'P09', zone: 'final_insp', pos: { x: 10.0, z: 0.1 }, yaw: 0, anim: 'work', name: 'CMM' },
  { id: 'st_P10', person: 'P10', zone: 'front_office', pos: { x: 3.3, z: -7.2 }, yaw: 0, anim: 'sit', name: "Rick's desk" },
  { id: 'st_P11', person: 'P11', zone: 'saw', pos: { x: -6.3, z: 1.35 }, yaw: 0, anim: 'work', name: 'Band saw' },
];
// where visitors stand in each zone (non-owners), and the break-room seats
export const VISIT = {
  dock: [[-9.5, 7.2, PI], [-10.6, 5.2, PI / 2], [-8.5, 4.8, -PI / 2]], hold: [[-4.6, 3.6, PI], [-3.2, 4.4, PI], [-5.8, 3.5, PI]],
  nc_cage: [[-1.0, 3.3, PI]], rack: [[-10.2, -2.2, PI / 2], [-10.2, 1.4, PI / 2]], saw: [[-5.4, 1.6, 0.4], [-7.6, 1.8, -0.3]],
  swiss: [[-0.6, -0.7, 0], [-2.4, -0.9, 0]], mill: [[3.4, 0.1, 0], [2.4, 0.5, -0.4]], finishing: [[4.2, 6.3, 0], [1.2, 5.0, 0.4]],
  final_insp: [[9.0, 0.6, 0.3], [11.2, 0.6, -0.3]], packing: [[9.2, 6.3, PI], [8.0, 5.4, PI], [10.8, 5.6, -PI / 2]],
  insp_lab: [[-11.4, -5.3, 0], [-8.4, -5.6, PI / 2]], qa_office: [[-3.2, -6.4, PI / 2], [-5.4, -5.6, 0]],
  front_office: [[1.6, -6.4, -PI / 2], [0.6, -5.0, 0]], restrooms: [[11.6, -7.2, 0]],
  break_room: [[6.25, -7.35, -PI / 2, 'sit'], [7.75, -7.35, PI / 2, 'sit'], [6.25, -6.35, -PI / 2, 'sit'], [7.75, -6.35, PI / 2, 'sit'], [7.0, -8.1, 0, 'sit'], [8.6, -5.0, 0], [5.4, -5.0, 0]],
};
export const SPAWN = { road_east: { x: 40, z: -40 }, road_west: { x: -40, z: -40 }, parking: { x: 1.5, z: -14.6 }, truck_bay: { x: -9.5, z: 16 },
  main_door: { x: 0.5, z: -10.2 }, dock_door: { x: -9.5, z: 7.6 }, ship_door: { x: 13.8, z: 5.5 } };

export function buildShop(scene, M, A) {
  seed = 4242;
  const B = new Builder({ ...M, atlas: A.lit, atlasGlow: A.glow });
  B.terminals = []; B.props = [];
  building(B); offices(B); dockArea(B); outside(B); lights(B); rack(B); saw(B, -6.5, 0.2);
  swissLathe(B, 0.0, -2.2); fiveAxis(B, 3.9, -2.0); toolChest(B, -10.3, -3.3);
  receiving(B); ncCage(B); finishing(B); cmmRoom(B); packing(B, 9.0, 7.6); panels(B); details(B);
  doorFrames(B);
  const meshes = B.build(scene);
  return { B, meshes, colliders: B.colliders, footprints: B.footprints, terminals: B.terminals, props: B.props };
}

// ---------------- walls with holes ----------------
function wall(B, along, fixed, a0, a1, side, holes, opt = {}) {
  const cuts = new Set([a0, a1]); for (const h of holes) { cuts.add(Math.max(a0, h.a0)); cuts.add(Math.min(a1, h.a1)); }
  const xs = [...cuts].sort((p, q) => p - q); const y0 = opt.y0 ?? 0; const top = opt.top ?? EAVE;
  for (let i = 0; i < xs.length - 1; i++) {
    const s = xs[i]; const e = xs[i + 1]; if (e - s < 1e-4) continue; const mid = (s + e) / 2;
    const hs = holes.filter((h) => mid > h.a0 && mid < h.a1).sort((p, q) => p.y0 - q.y0);
    let y = y0; const spans = [];
    for (const h of hs) { if (h.y0 > y) spans.push([y, h.y0]); y = Math.max(y, h.y1); }
    if (y < top) spans.push([y, top]);
    for (const [sy, ey] of spans) {
      const segs = []; const bh = opt.allBlock ? 99 : BLOCK_H;
      if (sy < bh) segs.push(['block', sy, Math.min(ey, bh)]); if (ey > bh) segs.push(['tin', Math.max(sy, bh), ey]);
      for (const [mat, q0, q1] of segs) {
        const lo = opt.lowCol ?? C.blockLow; const hi = opt.col ?? C.blockPaint;
        if (mat === 'block' && q0 < 1.1 && !opt.noBand) {
          if (q0 < 1.1) put(B, 'block', along, fixed, side, s, e, q0, Math.min(1.1, q1), lo, opt.t);
          if (q1 > 1.1) put(B, 'block', along, fixed, side, s, e, 1.1, q1, hi, opt.t);
        } else put(B, mat, along, fixed, side, s, e, q0, q1, mat === 'tin' ? C.tinIn : hi, opt.t);
      }
    }
  }
}
function put(B, mat, along, fixed, side, s, e, y0, y1, col, t = T) {
  const len = e - s; const h = y1 - y0; const c = (s + e) / 2; const off = fixed + side * t / 2;
  if (along === 'x') B.box(mat, len, h, t, c, (y0 + y1) / 2, off, { col }); else B.box(mat, t, h, len, off, (y0 + y1) / 2, c, { col });
}
function windowUnit(B, along, fixed, side, a0, a1, y0, y1, glass = 'glassDirty', depth = 0.09) {
  const fw = 0.06; const off = fixed + side * 0.05; const c = (a0 + a1) / 2; const len = a1 - a0;
  const bx = (w, h, a, y) => (along === 'x' ? B.box('steel', w, h, depth, a, y, off, { col: 0x3b4046, ao: false }) : B.box('steel', depth, h, w, off, y, a, { col: 0x3b4046, ao: false }));
  bx(len, fw, c, y0 + fw / 2); bx(len, fw, c, y1 - fw / 2); bx(fw, y1 - y0, a0 + fw / 2, (y0 + y1) / 2); bx(fw, y1 - y0, a1 - fw / 2, (y0 + y1) / 2); if (len > 1.4) bx(0.05, y1 - y0, c, (y0 + y1) / 2);
  if (along === 'x') B.box(glass, len, y1 - y0, 0.01, c, (y0 + y1) / 2, off, { col: glass === 'glassDirty' ? 0xd9c9a8 : 0xd7e6ea, ao: false });
  else B.box(glass, 0.01, y1 - y0, len, off, (y0 + y1) / 2, c, { col: glass === 'glassDirty' ? 0xd9c9a8 : 0xd7e6ea, ao: false });
}
// a wall-collider along an axis, leaving gaps
function wallCollide(B, along, fixed, a0, a1, gaps, t = 0.12) {
  const g = [...gaps].sort((p, q) => p[0] - q[0]); let a = a0;
  for (const [g0, g1] of [...g, [a1, a1]]) { if (g0 > a) { if (along === 'x') B.collide(a, fixed - t, g0, fixed + t); else B.collide(fixed - t, a, fixed + t, g0); } a = Math.max(a, g1); }
}
const doorHole = (d) => ({ a0: d.a - d.w / 2 - 0.05, a1: d.a + d.w / 2 + 0.05, y0: 0, y1: d.h + 0.05 });
const D = (id) => DOORS.find((d) => d.id === id);

function building(B) {
  // south wall: clerestory windows (the low winter sun comes through them) and the dock door
  const southWins = [-6.0, -2.4, 1.2, 4.8, 8.4].map((c) => ({ a0: c - 1.3, a1: c + 1.3, y0: 4.3, y1: 5.7 }));
  wall(B, 'x', Z1, X0 - T, X1 + T, +1, [{ a0: DOCK.x0, a1: DOCK.x1, y0: 0, y1: DOCK.h }, ...southWins]);
  southWins.forEach((w) => windowUnit(B, 'x', Z1, +1, w.a0, w.a1, w.y0, w.y1));
  // north wall: main entrance, office windows (low) and a high band
  const md = D('main_door');
  const northLow = [-10.5, -8.0, -4.0, 2.9, 7.0].map((c) => ({ a0: c - 0.75, a1: c + 0.75, y0: 1.0, y1: 2.2 }));
  const northHigh = [-9.5, -3.5, 2.5, 8.5].map((c) => ({ a0: c - 1.2, a1: c + 1.2, y0: 4.6, y1: 5.8 }));
  wall(B, 'x', Z0, X0 - T, X1 + T, -1, [doorHole(md), { a0: -0.7, a1: -0.1, y0: 0.0, y1: 2.2 }, ...northLow, ...northHigh]);
  northLow.forEach((w) => windowUnit(B, 'x', Z0, -1, w.a0, w.a1, w.y0, w.y1, 'glassDirty'));
  windowUnit(B, 'x', Z0, -1, -0.7, -0.1, 0.05, 2.2, 'glass'); // sidelight by the main door
  northHigh.forEach((w) => windowUnit(B, 'x', Z0, -1, w.a0, w.a1, w.y0, w.y1));
  // east wall: shipping roll-up, high windows
  const eastWins = [-1.0, 1.8].map((c) => ({ a0: c - 1.0, a1: c + 1.0, y0: 4.6, y1: 5.8 }));
  wall(B, 'z', X1, Z0, Z1, +1, [{ a0: SHIPD.z0, a1: SHIPD.z1, y0: 0, y1: SHIPD.h }, ...eastWins]);
  eastWins.forEach((w) => windowUnit(B, 'z', X1, +1, w.a0, w.a1, w.y0, w.y1));
  // west wall: high windows over the material rack
  const westWins = [-1.5, 4.5].map((c) => ({ a0: c - 1.2, a1: c + 1.2, y0: 4.6, y1: 5.8 }));
  wall(B, 'z', X0, Z0, Z1, -1, westWins);
  westWins.forEach((w) => windowUnit(B, 'z', X0, -1, w.a0, w.a1, w.y0, w.y1));
  // perimeter footing / skirt down to the outside grade (and to the truck well on the dock side)
  B.box('cwall', X1 - X0 + 2 * T, 0.5, T, 0, GROUND - 0.25 + 0.15, Z0 - T / 2, { col: 0xb8b0a4 });
  B.box('cwall', T, 0.5, Z1 - Z0 + 2 * T, X1 + T / 2, GROUND - 0.25 + 0.15, 0, { col: 0xb8b0a4 });
  B.box('cwall', T, 0.5, Z1 - Z0 + 2 * T, X0 - T / 2, GROUND - 0.25 + 0.15, 0, { col: 0xb8b0a4 });
  B.box('cwall', X1 - X0 + 2 * T, 1.4, T, 0, -0.7, Z1 + T / 2, { col: 0xb8b0a4 });
  // roof deck + steel
  B.box('tin', X1 - X0 + 0.8, 0.12, Z1 - Z0 + 0.8, 0, EAVE + 0.36, 0, { col: 0x9a9e9f, ao: false });
  for (let x = -10; x <= 10; x += 5) {
    B.box('steel', 0.18, 0.02, Z1 - Z0, x, EAVE - 0.18, 0, { col: C.primer, ao: false }); B.box('steel', 0.18, 0.02, Z1 - Z0, x, EAVE + 0.29, 0, { col: C.primer, ao: false });
    B.box('steel', 0.012, 0.46, Z1 - Z0, x, EAVE + 0.06, 0, { col: C.primer, ao: false });
    for (const z of [Z1 - 0.12]) { B.boxOn('steel', 0.2, EAVE + 0.3, 0.02, x, 0, z + 0.08, { col: C.primer }); B.boxOn('steel', 0.012, EAVE + 0.3, 0.18, x, 0, z, { col: C.primer }); B.boxOn('steel', 0.2, EAVE + 0.3, 0.02, x, 0, z - 0.08, { col: C.primer }); }
    for (const z of [Z0 + 0.12]) { B.box('steel', 0.2, EAVE + 0.3 - OFF.h, 0.02, x, (EAVE + 0.3 + OFF.h) / 2, z - 0.08, { col: C.primer }); B.box('steel', 0.012, EAVE + 0.3 - OFF.h, 0.18, x, (EAVE + 0.3 + OFF.h) / 2, z, { col: C.primer }); B.box('steel', 0.2, EAVE + 0.3 - OFF.h, 0.02, x, (EAVE + 0.3 + OFF.h) / 2, z + 0.08, { col: C.primer }); }
  }
  for (let z = -8; z <= 8; z += 2) B.box('steel', X1 - X0, 0.2, 0.06, 0, EAVE + 0.2, z, { col: 0x77808a, ao: false });
  const fg = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0); fg.rotateX(-PI / 2); const uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (X1 - X0) / 3, uv.getY(i) * (Z1 - Z0) / 3);
  B.floorGeo = fg;
  wallCollide(B, 'x', Z0, X0 - 1, X1 + 1, [[md.a - md.w / 2, md.a + md.w / 2]], 0.2);
  wallCollide(B, 'x', Z1, X0 - 1, X1 + 1, [[DOCK.x0, DOCK.x1]], 0.2);
  wallCollide(B, 'z', X1, Z0 - 1, Z1 + 1, [[SHIPD.z0, SHIPD.z1]], 0.2);
  wallCollide(B, 'z', X0, Z0 - 1, Z1 + 1, [], 0.2);
}

// ---------------- the office strip (north): insp lab, QA office, front office, break room, restrooms ----------------
function iwall(B, along, fixed, a0, a1, holes, opt = {}) { wall(B, along, fixed, a0, a1, 0, holes, { top: OFF.h, allBlock: true, t: 0.15, col: C.office, lowCol: C.officeLow, ...opt }); }
function offices(B) {
  const fz = OFF.z; const [xa, xb, xc, xd] = OFF.xs;
  // front wall (faces the shop): door holes + interior windows (glass fronts on the lab and the QA office)
  const lab = D('d_insp_lab'); const qa = D('d_qa_office'); const fo = D('d_front_office'); const br = D('d_break_room'); const rr = D('d_restrooms');
  const glassLab = { a0: -12.0, a1: -8.9, y0: 0.9, y1: 2.3 }; const glassLab2 = { a0: -7.5, a1: -6.8, y0: 0.9, y1: 2.3 };
  const glassQa = { a0: -6.1, a1: -3.3, y0: 0.9, y1: 2.3 }; const glassFo = { a0: 2.2, a1: 3.9, y0: 1.0, y1: 2.2 }; const glassBr = { a0: 7.6, a1: 9.0, y0: 1.0, y1: 2.2 };
  iwall(B, 'x', fz, X0, X1, [doorHole(lab), doorHole(qa), doorHole(fo), doorHole(br), doorHole(rr), glassLab, glassLab2, glassQa, glassFo, glassBr]);
  for (const g of [glassLab, glassLab2, glassQa, glassFo, glassBr]) windowUnit(B, 'x', fz, 0, g.a0, g.a1, g.y0, g.y1, 'glass', 0.17);
  // partitions
  for (const x of [xa, xb, xc, xd]) iwall(B, 'z', x, Z0, fz - 0.075, []);
  // ceiling slab over the whole strip (its top is the "roof" seen from the shop) + a drop ceiling grid underneath
  B.box('matte', X1 - X0, 0.15, fz - Z0, 0, OFF.h - 0.075, (Z0 + fz) / 2, { col: 0xe6e4de, ao: false });
  for (let x = X0 + 0.6; x < X1; x += 0.6) B.box('steel', 0.018, 0.012, fz - Z0, x, OFF.h - 0.156, (Z0 + fz) / 2, { col: 0xd9d9d4, ao: false });
  // cap on top of the front wall + a little parapet rail
  B.box('steel', X1 - X0, 0.06, 0.2, 0, OFF.h + 0.03, fz, { col: 0x77808a });
  // office troffers (glow) - one or two per room
  for (const [x, z] of [[-9.5, -6.5], [-4.0, -6.5], [1.5, -6.5], [3.4, -6.5], [7.0, -6.5], [11.0, -6.5]]) B.box('lamp', 1.15, 0.012, 0.55, x, OFF.h - 0.16, z, { col: 0xeef3ff, ao: false });
  // room signs over the doors (shop side)
  for (const [d, s] of [[lab, 'sInsp'], [qa, 'sQa'], [fo, 'sFront'], [br, 'sBreak'], [rr, 'sRest']]) B.geo('atlas', atlasPlane(s, 0.9, 0.18), { x: d.a, y: 2.42, z: fz + 0.08, ry: 0, ao: false });
  // colliders: front wall with door gaps, partitions
  wallCollide(B, 'x', fz, X0, X1, [lab, qa, fo, br, rr].map((d) => [d.a - d.w / 2, d.a + d.w / 2]), 0.1);
  for (const x of [xa, xb, xc, xd]) wallCollide(B, 'z', x, Z0, fz, [], 0.1);
  inspLab(B); qaOffice(B); frontOffice(B); breakRoom(B); restrooms(B);
}

function desk(B, x, z, ry, w = 1.4, d = 0.7, opt = {}) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z); const top = 0.75;
  B.box('ply', w, 0.035, d, 0, top, 0, { parent: m, col: opt.col ?? C.desk, r: 0.01, seg: 1 });
  for (const s of [-1, 1]) { B.boxOn('steel', 0.04, top - 0.02, d - 0.08, s * (w / 2 - 0.05), 0, 0, { parent: m, col: 0x3a3d42 }); }
  B.box('steel', w - 0.1, 0.3, 0.02, 0, top - 0.2, -d / 2 + 0.05, { parent: m, col: 0x4a4e54 }); // modesty panel
  if (opt.pedestal !== false) B.boxOn('steel', 0.4, 0.6, d - 0.1, w / 2 - 0.3, 0, 0, { parent: m, col: 0x777c82 });
  if (opt.pc !== false) { // monitor facing the sitter (+z local), keyboard, mouse
    B.boxOn('steel', 0.22, 0.015, 0.18, 0, top + 0.018, -d / 2 + 0.2, { parent: m, col: 0x222 }); B.box('steel', 0.03, 0.25, 0.03, 0, top + 0.15, -d / 2 + 0.2, { parent: m, col: 0x222 });
    B.box('plastic', 0.6, 0.36, 0.04, 0, top + 0.42, -d / 2 + 0.22, { parent: m, col: 0x141518, r: 0.01, seg: 1 });
    B.geo('atlasGlow', atlasPlane(opt.screen || 'qmsScreen', 0.56, 0.32), { parent: m, x: 0, y: top + 0.42, z: -d / 2 + 0.245, ao: false });
    B.box('plastic', 0.44, 0.015, 0.15, 0, top + 0.024, -d / 2 + 0.45, { parent: m, col: 0x1a1a1a }); B.geo('atlas', atlasPlane('keys', 0.42, 0.14), { parent: m, x: 0, y: top + 0.033, z: -d / 2 + 0.45, rx: -PI / 2, ao: false });
    B.box('plastic', 0.06, 0.02, 0.1, 0.32, top + 0.028, -d / 2 + 0.45, { parent: m, col: 0x1a1a1a, r: 0.008, seg: 1 });
  }
  B.box('matte', 0.3, 0.01, 0.22, -w / 2 + 0.3, top + 0.023, 0.05, { parent: m, col: 0xf2f2ee, ry: 0.2 }); // papers
  const c = new THREE.Vector3(w / 2, 0, d / 2).applyMatrix4(new THREE.Matrix4().makeRotationY(ry));
  B.collide(x - Math.abs(c.x), z - Math.abs(c.z), x + Math.abs(c.x), z + Math.abs(c.z)); B.foot(x - Math.abs(c.x), z - Math.abs(c.z), x + Math.abs(c.x), z + Math.abs(c.z), 0.4);
  if (opt.pc !== false && opt.terminal) { const p = new THREE.Vector3(0, top + 0.42, -d / 2 + 0.22).applyMatrix4(m); B.terminals.push({ id: opt.terminal, name: opt.tname || 'QMS terminal', pos: p.toArray() }); }
  if (opt.chair !== false) chair(B, ...new THREE.Vector3(0, 0, d / 2 + 0.32).applyMatrix4(m).toArray().filter((_, i) => i !== 1), ry);
}
function chair(B, x, z, ry) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  B.cyl('steel', 0.03, 0.4, 0, 0.23, 0, { parent: m, col: 0x222, seg: 8 }); B.box('cloth', 0.48, 0.08, 0.46, 0, 0.47, 0, { parent: m, col: 0x23262b, r: 0.03 });
  B.box('cloth', 0.45, 0.5, 0.07, 0, 0.8, 0.24, { parent: m, col: 0x23262b, r: 0.03, rx: -0.1 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; B.box('steel', 0.3, 0.03, 0.04, Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15, { parent: m, ry: -a, col: 0x222 }); }
}
function cabinet(B, x, z, ry, h = 1.3, col = 0x8b9095) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
  B.boxOn('paint', 0.5, h, 0.62, 0, 0, 0, { parent: m, col, r: 0.01, seg: 1 });
  for (let i = 0; i < Math.round(h / 0.33); i++) B.box('chrome', 0.14, 0.02, 0.02, 0, 0.25 + i * 0.3, 0.32, { parent: m, col: 0xbbbbbb });
  const c = Math.abs(Math.sin(ry)) > 0.5 ? [0.31, 0.25] : [0.25, 0.31]; B.collide(x - c[0], z - c[1], x + c[0], z + c[1]);
}
function inspLab(B) {
  inspectionBench(B, -10.0, -6.85);
  // calibration cabinet (glass front) on the west wall, XRF on a side bench, the PC desk
  { const x = X0 + 0.3; const z = -7.9; B.boxOn('paint', 0.5, 1.9, 1.0, x, 0, z, { col: 0x9aa0a6, r: 0.01, seg: 1 }); B.box('glass', 0.01, 1.6, 0.9, x + 0.26, 1.0, z, { col: 0xd7e6ea, ao: false });
    for (const y of [0.5, 0.9, 1.3, 1.7]) { B.box('steel', 0.45, 0.015, 0.95, x, y, z, { col: 0x8a9096 }); for (let i = 0; i < 4; i++) B.boxOn('plastic', 0.2, 0.06, 0.12, x, y + 0.01, z - 0.35 + i * 0.23, { col: [0x2a62c4, 0x333, 0xc62828, 0x2e7d32][(i + Math.round(y * 3)) % 4] }); }
    B.collide(x - 0.25, z - 0.5, x + 0.27, z + 0.5); B.terminals.push({ id: 'cal_cabinet', kind: 'tool', name: 'Calibration cabinet (gauges)', pos: [x + 0.3, 1.1, z] }); }
  desk(B, -7.6, -8.3, 0, 1.4, 0.7, { terminal: 'pc_insp_lab', tname: 'Inspection lab PC', chair: false });
  chair(B, -7.6, -7.6, 0);
  { const x = -11.9; const z = -5.0; B.box('ply', 0.7, 0.04, 1.2, x, 0.9, z, { col: 0xcfc8b8 }); for (const s of [-1, 1]) B.boxOn('steel', 0.6, 0.88, 0.04, x, 0, z + s * 0.55, { col: 0x4f6f8f });
    B.box('plastic', 0.12, 0.25, 0.08, x + 0.05, 1.05, z - 0.2, { col: 0xf2c200, r: 0.02, rz: 0.4 }); B.box('plastic', 0.3, 0.12, 0.22, x, 0.98, z + 0.25, { col: 0x2b2f34, r: 0.02 }); // XRF + its dock
    B.collide(x - 0.35, z - 0.6, x + 0.35, z + 0.6); B.props.push({ id: 'xrf', kind: 'tool', name: 'Olympus Vanta XRF analyzer', pos: [x + 0.05, 1.05, z - 0.2] }); }
  B.geo('atlas', atlasPlane('binders', 1.1, 0.3), { x: -7.2, y: 1.77, z: Z0 + 0.12, ao: false }); B.box('steel', 1.6, 0.025, 0.3, -7.3, 1.6, Z0 + 0.16, { col: 0x777c82 });
}
function qaOffice(B) {
  desk(B, -4.4, -8.25, 0, 1.6, 0.75, { terminal: 'pc_qa_office', tname: "Denise's QMS terminal", screen: 'monitor', chair: false });
  chair(B, -4.4, -7.45, 0);
  cabinet(B, -2.0, -8.55, 0); cabinet(B, -2.55, -8.55, 0); cabinet(B, -6.1, -7.4, -PI / 2, 1.3, 0x6d7378);
  B.props.push({ id: 'doc_masters', kind: 'paper', name: 'Controlled document masters', pos: [-2.3, 1.0, -8.3] });
  B.box('steel', 1.6, 0.025, 0.3, -4.4, 1.7, Z0 + 0.16, { col: 0x777c82 }); B.geo('atlas', atlasPlane('binders', 1.1, 0.3), { x: -4.5, y: 1.87, z: Z0 + 0.12, ao: false });
  B.geo('atlas', atlasPlane('whiteboard', 1.6, 0.95), { x: -6.5 + 0.09, y: 1.6, z: -5.6, ry: PI / 2, ao: false }); B.box('steel', 0.02, 1.0, 1.66, -6.5 + 0.08, 1.6, -5.6, { col: 0xb5bbc1 });
}
function frontOffice(B) {
  desk(B, -0.6, -6.85, -PI / 2, 1.4, 0.7, { terminal: 'pc_front_tammy', tname: "Tammy's PC (purchasing / ERP)", chair: false });
  chair(B, -0.15 + 0.12, -6.85, -PI / 2);
  B.cyl('plastic', 0.07, 0.04, -0.75, 0.79, -7.35, { col: 0x9fd0ff, seg: 14 }); // candy dish
  desk(B, 3.3, -7.95, 0, 1.4, 0.7, { terminal: 'pc_front_rick', tname: "Rick's PC (schedule)", chair: false }); chair(B, 3.3, -7.15, 0);
  desk(B, 3.3, -5.5, PI, 1.4, 0.7, { terminal: 'pc_front_gene', tname: "Gene's PC", chair: false, col: 0x9a7a55 }); chair(B, 3.3, -4.95 + 0.25, PI);
  B.geo('atlas', atlasPlane('whiteboard', 1.6, 0.95), { x: 4.5 - 0.09, y: 1.6, z: -7.4, ry: -PI / 2, ao: false }); B.box('steel', 0.02, 1.0, 1.66, 4.5 - 0.08, 1.6, -7.4, { col: 0xb5bbc1 });
  cabinet(B, -1.15, -8.55, 0, 1.0); cabinet(B, 4.15, -4.6, -PI / 2, 1.0);
  // lobby: a mat, a coat rack, a plant, the company sign outside
  B.box('rubber', 1.2, 0.012, 0.9, 0.5, 0.006, -8.4, { col: 0x2a2724, ao: false });
  B.cyl('plastic', 0.18, 0.4, -1.1, 0.2, -4.5, { col: 0x5a4632, seg: 14 }); B.geo('paint', new THREE.IcosahedronGeometry(0.35, 1), { x: -1.1, y: 0.75, z: -4.5, sy: 1.3, col: 0x3d5a2a });
}
function breakRoom(B) {
  const tx = 7.0; const tz = -6.85; // table + 5 chairs
  B.box('ply', 1.0, 0.04, 1.6, tx, 0.74, tz, { col: 0xd9d4c8, r: 0.01, seg: 1 }); B.cyl('steel', 0.05, 0.72, tx, 0.36, tz - 0.5, { col: 0x333, seg: 10 }); B.cyl('steel', 0.05, 0.72, tx, 0.36, tz + 0.5, { col: 0x333, seg: 10 });
  for (const [x, z, r] of [[6.25, -7.35, -PI / 2], [7.75, -7.35, PI / 2], [6.25, -6.35, -PI / 2], [7.75, -6.35, PI / 2], [7.0, -8.1, 0]]) { const m = new THREE.Matrix4().makeRotationY(r + PI).setPosition(x, 0, z);
    B.boxOn('plastic', 0.42, 0.04, 0.42, 0, 0.44, 0, { parent: m, col: 0x2e5c8a }); B.box('plastic', 0.42, 0.35, 0.03, 0, 0.66, 0.2, { parent: m, col: 0x2e5c8a }); for (const s of [-1, 1]) for (const t of [-1, 1]) B.boxOn('steel', 0.02, 0.44, 0.02, s * 0.18, 0, t * 0.18, { parent: m, col: 0x333 }); }
  B.collide(tx - 0.55, tz - 0.85, tx + 0.55, tz + 0.85);
  // counter with sink, coffee maker, microwave; fridge; bulletin board + policy poster; vending
  B.boxOn('ply', 2.6, 0.9, 0.6, 7.6, 0, Z0 + 0.35, { col: 0xb9a888 }); B.box('granite', 2.65, 0.04, 0.64, 7.6, 0.92, Z0 + 0.35, { col: 0x3a3a3e });
  B.box('steel', 0.5, 0.02, 0.4, 8.2, 0.935, Z0 + 0.35, { col: 0x9aa0a6 }); B.box('plastic', 0.25, 0.35, 0.28, 6.9, 1.12, Z0 + 0.32, { col: 0x111, r: 0.02 }); B.box('steel', 0.5, 0.3, 0.38, 7.5, 1.1, Z0 + 0.35, { col: 0xd5d5d0, r: 0.02 });
  B.collide(6.3, Z0, 8.9, Z0 + 0.65); B.boxOn('paint', 0.75, 1.8, 0.7, 5.0, 0, Z0 + 0.4, { col: 0xe9e9e4, r: 0.03 }); B.collide(4.6, Z0, 5.4, Z0 + 0.8);
  B.geo('atlas', atlasPlane('policy', 1.0, 0.7), { x: 9.5 - 0.09, y: 1.55, z: -6.8, ry: -PI / 2, ao: false }); B.box('ply', 0.02, 0.76, 1.06, 9.5 - 0.08, 1.55, -6.8, { col: 0x8a6a40 });
  B.geo('atlas', atlasPlane('safety', 0.8, 0.4), { x: 9.5 - 0.09, y: 1.55, z: -5.4, ry: -PI / 2, ao: false });
  B.props.push({ id: 'bulletin', kind: 'paper', name: 'Bulletin board (quality policy, org chart)', pos: [9.4, 1.55, -6.8] });
  B.cyl('plastic', 0.2, 0.55, 5.3, 0.27, -4.5, { col: 0x2e6b9c, seg: 16 });
}
function restrooms(B) {
  for (const x of [10.3, 11.4]) { B.boxOn('paint', 0.03, 1.8, 1.4, x, 0.15, -8.25, { col: 0x9aa7b4 }); }
  B.boxOn('paint', 1.1, 1.8, 0.03, 10.85, 0.15, -7.55, { col: 0x9aa7b4 });
  B.boxOn('paint', 0.45, 0.45, 0.6, 10.85, 0, -8.6, { col: 0xf4f4f0, r: 0.08 }); B.boxOn('paint', 0.45, 0.45, 0.6, 11.95, 0, -8.6, { col: 0xf4f4f0, r: 0.08 });
  B.box('paint', 0.5, 0.15, 0.45, 9.85, 0.85, -5.2, { col: 0xf4f4f0, r: 0.04 }); B.box('glassDirty', 0.01, 0.7, 0.5, 9.5 + 0.09, 1.5, -5.2, { col: 0xd7e6ea, ao: false });
  B.collide(10.25, Z0, 10.35, -7.5); B.collide(11.35, Z0, 11.45, -7.5);
}

// ---------------- dock, truck well ----------------
function dockArea(B) {
  const zc = Z1; const dx = (DOCK.x0 + DOCK.x1) / 2; const dw = DOCK.x1 - DOCK.x0;
  B.cyl('shutter', 0.32, dw + 0.5, dx, DOCK.h + 0.55, zc - 0.42, { rz: PI / 2, seg: 20, col: 0x9ea3a6 });
  for (const x of [DOCK.x0 - 0.05, DOCK.x1 + 0.05]) B.boxOn('steel', 0.1, DOCK.h + 0.8, 0.1, x, 0, zc - 0.12, { col: 0x7a8088 });
  for (const x of [DOCK.x0 - 0.28, DOCK.x1 + 0.28]) { B.cyl('paint', 0.08, 1.1, x, 0.55, zc - 0.3, { col: C.yellow }); B.cyl('rubber', 0.082, 0.06, x, 0.72, zc - 0.3, { col: C.black }); B.collide(x - 0.1, zc - 0.4, x + 0.1, zc - 0.2); }
  B.box('plate', dw - 0.6, 0.05, 2.0, dx, 0.0, zc - 1.0, { col: 0x9a9a96 }); // leveler
  B.box('plate', 2.3, 0.03, 0.45, dx, 0.0, zc + 0.2, { col: 0x9a9a96 });
  for (const x of [DOCK.x0 - 0.15, DOCK.x1 + 0.15]) { B.boxOn('rubber', 0.3, DOCK.h, 0.3, x, 0, zc + T + 0.15, { col: 0x202224, r: 0.05 }); B.box('rubber', 0.25, 0.45, 0.12, x, -0.55, zc + T + 0.06, { col: 0x151617 }); }
  B.box('rubber', dw + 0.6, 0.6, 0.35, dx, DOCK.h - 0.1, zc + T + 0.18, { col: 0x202224, r: 0.05 });
  B.geo('atlas', atlasPlane('recv', 1.8, 0.45), { x: dx, y: DOCK.h + 1.15, z: zc - 0.02, ry: PI, ao: false });
  B.props.push({ id: 'dock_leveler', kind: 'other', name: 'Dock leveler', pos: [dx, 0.1, zc - 1.0] });
}

function outside(B) {
  // grade around the building; recessed truck well south of the dock (with a ramp up to the yard), driveway east, road + parking north
  const g = GROUND;
  const slab = (x0, z0, x1, z1, y = g, mat = 'asphaltFar', col = 0xffffff) => B.box(mat, x1 - x0, 0.1, z1 - z0, (x0 + x1) / 2, y - 0.05, (z0 + z1) / 2, { col, ao: false });
  slab(-70, -70, 70, Z1 + T); slab(-70, Z1 + T, WELL.x0, 70); slab(WELL.x1, Z1 + T, 70, 70); slab(WELL.x0, WELL.z1 + WELL.ramp, WELL.x1, 70);
  slab(WELL.x0, WELL.z0, WELL.x1, WELL.z1, WELL.y);
  { const len = Math.hypot(WELL.ramp, g - WELL.y); const ang = Math.atan2(g - WELL.y, WELL.ramp);
    B.box('asphaltFar', WELL.x1 - WELL.x0, 0.1, len, (WELL.x0 + WELL.x1) / 2, (WELL.y + g) / 2 - 0.05, WELL.z1 + WELL.ramp / 2, { rx: -ang, col: 0xffffff, ao: false }); }
  for (const x of [WELL.x0 - 0.15, WELL.x1 + 0.15]) { B.box('cwallFar', 0.3, (g - WELL.y) + 0.5, WELL.z1 - WELL.z0 + WELL.ramp, x, (WELL.y + g) / 2 + 0.2, (WELL.z0 + WELL.z1 + WELL.ramp) / 2, { col: 0xb4aca0, ao: false });
    B.collide(x - 0.15, WELL.z0, x + 0.15, WELL.z1 + WELL.ramp * 0.6); }
  for (let z = WELL.z0 + 3; z < WELL.z1; z += 4) for (const x of [WELL.x0 - 0.15, WELL.x1 + 0.15]) B.cyl('paintFar', 0.08, 1.0, x, g + 0.5, z, { col: C.yellow, ao: false });
  // grass verges (dormant January), sidewalk, parking stripes, road with a centre line
  const grass = (x0, z0, x1, z1) => B.box('grassFar', x1 - x0, 0.04, z1 - z0, (x0 + x1) / 2, g + 0.005, (z0 + z1) / 2, { col: 0x8a8560, ao: false });
  grass(-40, -26, -14, -12); grass(16, -26, 40, -12); grass(-40, -12, -14.5, 30); grass(20, -10, 40, 30);
  B.box('cwallFar', 3.0, 0.08, 3.0, 0.5, g + 0.04, -10.7, { col: 0xb9b2a6, ao: false }); // entrance slab
  B.box('cwallFar', 28, 0.06, 1.6, 0, g + 0.03, -9.0 - T - 0.8, { col: 0xb9b2a6, ao: false }); // walk along the north face
  for (let x = -12; x <= 12; x += 2.7) B.box('paintFar', 0.1, 0.012, 5.0, x, g + 0.006, -14.5, { col: 0xe8e6de, ao: false });
  B.box('paintFar', 24.4, 0.012, 0.1, 0, g + 0.006, -17.0, { col: 0xe8e6de, ao: false });
  B.box('asphaltFar', 140, 0.02, 8, 0, g + 0.012, -32, { col: 0x7a7a7a, ao: false });
  for (let x = -66; x < 70; x += 6) B.box('paintFar', 3.0, 0.012, 0.12, x, g + 0.025, -32, { col: 0xd6b23a, ao: false });
  // parked cars (simple shapes) in the lot
  const car = (x, z, col, ry = 0) => { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, g, z);
    B.box('paintFar', 1.8, 0.62, 4.4, 0, 0.55, 0, { parent: m, col, r: 0.12, seg: 2 }); B.box('paintFar', 1.6, 0.5, 2.2, 0, 1.1, -0.2, { parent: m, col, r: 0.15, seg: 2 });
    B.box('glassDirtyFar', 1.62, 0.36, 2.0, 0, 1.12, -0.2, { parent: m, col: 0x222833, ao: false });
    for (const s of [-1, 1]) for (const t of [-1.35, 1.35]) B.cyl('rubberFar', 0.33, 0.22, s * 0.82, 0.33, t, { parent: m, rz: PI / 2, col: 0x151515, seg: 14 }); };
  car(-9.3, -14.4, 0x7d1c1c); car(-6.6, -14.4, 0x9aa1a8); car(-1.2, -14.6, 0x23324a); car(4.2, -14.4, 0x3d3f3a); car(6.9, -14.5, 0xd8d6cf); car(9.6, -14.5, 0x5a6b3f);
  for (const x of [-9.3, -6.6, -1.2, 4.2, 6.9, 9.6]) B.collide(x - 0.95, -16.7, x + 0.95, -12.2);
  // company sign by the road, a flag pole, light poles, a dumpster, the neighbour's building, utility poles
  B.boxOn('cwallFar', 3.6, 0.5, 0.5, 6.0, g, -27.0, { col: 0x8a8580, ao: false }); B.box('paintFar', 3.4, 1.0, 0.2, 6.0, g + 1.0, -27.0, { col: 0x1c3d6e, ao: false });
  B.geo('atlas', atlasPlane('company', 3.2, 0.85), { x: 6.0, y: g + 1.0, z: -27.11, ry: PI, ao: false }); B.geo('atlas', atlasPlane('company', 3.2, 0.85), { x: 6.0, y: g + 1.0, z: -26.89, ao: false });
  B.geo('atlas', atlasPlane('company', 4.2, 1.1), { x: 0.5, y: 3.6, z: Z0 - T - 0.02, ry: PI, ao: false });
  B.cyl('chromeFar', 0.05, 8, -3.0, g + 4, -11.2, { col: 0xc0c0c0, seg: 8, ao: false });
  for (const [x, z] of [[-14, -18], [14, -18], [-18, 12], [18, 4]]) { B.cyl('steelFar', 0.08, 7, x, g + 3.5, z, { col: 0x5a5f63, seg: 8, ao: false }); B.box('steelFar', 0.6, 0.15, 0.3, x, g + 7, z, { col: 0x333, ao: false }); }
  B.boxOn('paintFar', 1.9, 1.4, 1.2, 15.5, g, 9.0, { col: 0x2a5d34, ao: false }); B.collide(14.5, 8.35, 16.5, 9.65);
  B.box('tinFar', 16, 7, 30, -48, 3.3, -2, { col: 0x9fa3a0, ao: false }); B.box('tinFar', 17, 0.5, 31, -48, 6.95, -2, { col: 0x6a6e70, ao: false });
  B.box('cwallFar', 14, 5, 22, 46, 2.3, 12, { col: 0xb7aa98, ao: false });
  for (let i = 0; i < 5; i++) B.cyl('plyFar', 0.13, 11, -44 + i * 22, g + 5.5, -37, { col: 0x5a4632, seg: 8, ao: false });
  B.box('steelFar', 0.3, 0.4, Z1 - Z0 + 0.8, X0 - T - 0.15, EAVE + 0.3, 0, { col: 0x5b6066, ao: false }); B.box('steelFar', 0.3, 0.4, Z1 - Z0 + 0.8, X1 + T + 0.15, EAVE + 0.3, 0, { col: 0x5b6066, ao: false });
  B.box('steelFar', X1 - X0 + 0.8, 0.4, 0.3, 0, EAVE + 0.3, Z0 - T - 0.15, { col: 0x5b6066, ao: false }); B.box('steelFar', X1 - X0 + 0.8, 0.4, 0.3, 0, EAVE + 0.3, Z1 + T + 0.15, { col: 0x5b6066, ao: false });
  B.box('steelFar', 2.4, 0.12, 1.6, 0.5, 2.6, Z0 - T - 0.8, { col: 0x3b4046, ao: false }); // entrance canopy
  // the walkable world ends at a fence
  B.collide(-60, -60, 60, -59); B.collide(-60, 59, 60, 60); B.collide(-60, -60, -59, 60); B.collide(59, -60, 60, 60);
}

// ---------------- high-bays ----------------
export const LAMPS = [];
export const OFFICE_LIGHTS = [[-9.5, -6.5], [-4.0, -6.5], [2.4, -6.5], [7.0, -6.5], [11.0, -6.5], [10.0, -1.0]];
function lights(B) {
  LAMPS.length = 0;
  for (const x of [-9, -3, 3, 9]) for (const z of [-0.5, 5.5]) {
    const y = 5.5; LAMPS.push(new THREE.Vector3(x, y, z));
    B.cyl('steel', 0.01, EAVE + 0.15 - y, x, (y + EAVE + 0.15) / 2, z, { col: 0x333, seg: 4, ao: false });
    B.geo('paintDark', new THREE.CylinderGeometry(0.16, 0.34, 0.32, 20, 1, true), { x, y: y + 0.1, z, col: 0x5a6068, ao: false });
    B.cyl('paintDark', 0.17, 0.12, x, y + 0.3, z, { col: 0x2f3338, seg: 16, ao: false });
    B.cyl('lamp', 0.31, 0.02, x, y - 0.05, z, { col: 0xfff1d8, seg: 20, ao: false });
  }
}

// ---------------- material racks (cantilever, along the west wall): Ti (north) and stainless (south) ----------------
function rack(B) {
  const xb = X0 + 0.2;
  const unit = (z0, z1, metal, label) => {
    const zs = [z0 + 0.2, (z0 + z1) / 2, z1 - 0.2];
    for (const z of zs) { B.boxOn('paint', 0.2, 2.7, 0.16, xb + 0.1, 0, z, { col: C.rackBlue }); B.boxOn('paint', 1.2, 0.14, 0.14, xb + 0.7, 0, z, { col: C.rackBlue });
      for (const y of [0.55, 1.15, 1.75, 2.35]) { B.box('paint', 0.95, 0.09, 0.08, xb + 0.65, y, z, { col: C.rackOrange }); B.box('paint', 0.04, 0.07, 0.08, xb + 1.1, y + 0.07, z, { col: C.rackOrange }); } }
    B.box('paint', 0.08, 0.08, z1 - z0, xb + 0.1, 2.6, (z0 + z1) / 2, { col: C.rackBlue });
    const levels = [[0.55, 0.075, 4], [1.15, 0.05, 7], [1.75, 0.032, 10], [2.35, 0.019, 13]];
    for (const [y, d, n] of levels) for (let i = 0; i < n; i++) {
      const x = xb + 0.3 + (i / Math.max(1, n - 1)) * 0.7; const len = (z1 - z0) - 0.1 - rnd() * 0.25; const zz0 = z0 + 0.05 + rnd() * 0.1; const yy = y + 0.045 + d / 2;
      B.cyl('ti', d / 2, len, x, yy, zz0 + len / 2, { rx: PI / 2, seg: 12, col: metal });
      B.cyl('plastic', d / 2 + 0.001, 0.025, x, yy, zz0 + len - 0.012, { rx: PI / 2, seg: 12, col: [0x1f6fd1, 0x2e9d48, 0x1f6fd1, 0xd8a514][Math.floor(y)] });
    }
    B.geo('atlas', atlasPlane(label, 0.9, 0.18), { x: xb + 1.25, y: 2.85, z: (z0 + z1) / 2, ry: -PI / 2, ao: false });
    B.collide(X0, z0, xb + 1.25, z1); B.foot(X0, z0, xb + 1.3, z1, 0.6);
  };
  unit(-3.7, -0.6, C.ti, 'sRackTi'); unit(-0.2, 2.8, C.ss, 'sRackSs');
  B.props.push({ id: 'rack_ti', kind: 'material', name: 'Titanium bar rack (F136)', pos: [xb + 0.8, 1.2, -2.15] }, { id: 'rack_ss', kind: 'material', name: 'Stainless bar rack (F138)', pos: [xb + 0.8, 1.2, 1.3] });
}

// ---------------- horizontal band saw with roller stands ----------------
function saw(B, cx, cz) {
  B.boxOn('paint', 1.6, 0.65, 0.75, cx, 0, cz, { col: 0x5e7f4a, r: 0.03 }); // base / coolant tank
  B.box('paint', 1.7, 0.12, 0.85, cx, 0.72, cz, { col: 0x4b6b3a, r: 0.02 }); // bed
  B.box('steel', 0.5, 0.18, 0.35, cx - 0.15, 0.87, cz, { col: 0x3a3f45 }); // vise
  // the saw frame (bow) tilted a little up, with the blade wheels' covers
  const m = new THREE.Matrix4().makeRotationZ(0.08).setPosition(cx + 0.1, 1.05, cz - 0.05);
  B.box('paint', 1.55, 0.45, 0.18, 0, 0.12, -0.1, { parent: m, col: 0x6b8f52, r: 0.03 }); for (const s of [-1, 1]) B.cyl('paint', 0.3, 0.2, s * 0.72, 0.1, -0.1, { parent: m, rx: PI / 2, col: 0x6b8f52, seg: 22 });
  B.box('steel', 1.2, 0.02, 0.003, 0, -0.12, 0.0, { parent: m, col: 0xc8c8c8 });
  B.box('paintDark', 0.25, 0.35, 0.2, cx + 0.95, 1.15, cz + 0.25, { col: 0x2b2f34 }); B.geo('atlas', atlasPlane('panel', 0.22, 0.12), { x: cx + 0.95, y: 1.22, z: cz + 0.352, ao: false });
  // roller stands in and out, bar on the infeed
  for (const x of [cx - 1.5, cx - 2.2, cx + 1.3]) { B.boxOn('steel', 0.08, 0.68, 0.08, x, 0, cz, { col: 0x3a3f45 }); B.boxOn('steel', 0.5, 0.04, 0.5, x, 0, cz, { col: 0x3a3f45 }); B.cyl('chrome', 0.04, 0.45, x, 0.76, cz, { rx: PI / 2, col: 0xb0b4b8, seg: 12 }); }
  B.cyl('ti', 0.016, 2.0, cx - 1.6, 0.82, cz, { rz: PI / 2, col: C.ti, seg: 12 });
  // blank tote + chips
  B.boxOn('plastic', 0.5, 0.25, 0.35, cx + 0.5, 0, cz + 0.65, { col: 0x2a62c4 });
  for (let i = 0; i < 8; i++) B.cyl('ti', 0.012, 0.06, cx + 0.38 + (i % 4) * 0.07, 0.26, cz + 0.6 + Math.floor(i / 4) * 0.06, { rz: PI / 2, col: C.ti, seg: 8 });
  B.collide(cx - 2.5, cz - 0.45, cx + 1.6, cz + 0.45); B.foot(cx - 0.85, cz - 0.4, cx + 0.85, cz + 0.4, 1);
  B.geo('atlas', atlasPlane('caution', 0.16, 0.14), { x: cx - 0.5, y: 0.45, z: cz + 0.378, ao: false });
}

// ---------------- Swiss-type CNC lathe (from B2) ----------------
function enclosureWithWindow(B, mat, col, cx, y0, cz, w, h, d, win, frameCol) {
  const t = 0.04; const zf = cz + d / 2;
  B.box(mat, w, h, t, cx, y0 + h / 2, cz - d / 2 + t / 2, { col, r: 0.012, seg: 1 }); B.box(mat, w, t, d, cx, y0 + h - t / 2, cz, { col, r: 0.012, seg: 1 }); B.box(mat, w, t, d, cx, y0 + t / 2, cz, { col, r: 0.012, seg: 1 });
  B.box(mat, t, h, d, cx - w / 2 + t / 2, y0 + h / 2, cz, { col, r: 0.012, seg: 1 }); B.box(mat, t, h, d, cx + w / 2 - t / 2, y0 + h / 2, cz, { col, r: 0.012, seg: 1 });
  const [wx0, wx1, wy0, wy1] = win;
  if (wx0 > cx - w / 2) B.box(mat, wx0 - (cx - w / 2), h, t, (cx - w / 2 + wx0) / 2, y0 + h / 2, zf - t / 2, { col, r: 0.012, seg: 1 });
  if (wx1 < cx + w / 2) B.box(mat, cx + w / 2 - wx1, h, t, (wx1 + cx + w / 2) / 2, y0 + h / 2, zf - t / 2, { col, r: 0.012, seg: 1 });
  B.box(mat, wx1 - wx0, wy0 - y0, t, (wx0 + wx1) / 2, (y0 + wy0) / 2, zf - t / 2, { col, r: 0.012, seg: 1 }); B.box(mat, wx1 - wx0, y0 + h - wy1, t, (wx0 + wx1) / 2, (wy1 + y0 + h) / 2, zf - t / 2, { col, r: 0.012, seg: 1 });
  const fw = 0.05; const fz = zf + 0.01;
  B.box('paintDark', wx1 - wx0 + fw * 2, fw, 0.05, (wx0 + wx1) / 2, wy0 - fw / 2, fz, { col: frameCol }); B.box('paintDark', wx1 - wx0 + fw * 2, fw, 0.05, (wx0 + wx1) / 2, wy1 + fw / 2, fz, { col: frameCol });
  B.box('paintDark', fw, wy1 - wy0, 0.05, wx0 - fw / 2, (wy0 + wy1) / 2, fz, { col: frameCol }); B.box('paintDark', fw, wy1 - wy0, 0.05, wx1 + fw / 2, (wy0 + wy1) / 2, fz, { col: frameCol });
  B.box('glass', wx1 - wx0, wy1 - wy0, 0.01, (wx0 + wx1) / 2, (wy0 + wy1) / 2, zf - 0.005, { col: 0xcfe0e6, ao: false });
}
function lightTower(B, x, y, z, live = 'green') {
  B.cyl('steel', 0.015, 0.25, x, y + 0.125, z, { col: 0x888888, seg: 8 });
  const cols = [['red', 0x8a1c1c, 0xff2a1a], ['amber', 0x8a6410, 0xffa21a], ['green', 0x1c6b2a, 0x2aff5a]];
  cols.forEach(([n, dim, lit], i) => { const yy = y + 0.27 + i * 0.09; if (n === live) B.cyl('glow', 0.04, 0.085, x, yy, z, { col: lit, seg: 14, ao: false }); else B.cyl('plastic', 0.04, 0.085, x, yy, z, { col: dim, seg: 14, ao: false }); });
  B.cyl('paintDark', 0.042, 0.03, x, y + 0.27 + 3 * 0.09 - 0.03, z, { col: 0x222, seg: 14 });
}
function pendant(B, x, y, z, w, h, screen, ry = 0) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  B.box('paintDark', w, h, 0.1, 0, 0, 0, { col: 0x2b2f34, r: 0.02, parent: m });
  B.geo('atlasGlow', atlasPlane(screen, w * 0.62, h * 0.5), { x: -w * 0.12, y: h * 0.18, z: 0.052, parent: m, ao: false });
  B.geo('atlas', atlasPlane('panel', w * 0.9, h * 0.3), { x: 0, y: -h * 0.3, z: 0.052, parent: m, ao: false });
  B.geo('atlas', atlasPlane('keys', w * 0.24, h * 0.46), { x: w * 0.36, y: h * 0.18, z: 0.052, parent: m, ao: false });
  B.cyl('plastic', 0.028, 0.03, w * 0.4, -h * 0.38, 0.06, { rx: PI / 2, parent: m, col: 0xd01818, seg: 14 }); B.cyl('plastic', 0.04, 0.01, w * 0.4, -h * 0.38, 0.052, { rx: PI / 2, parent: m, col: 0xf2c200, seg: 14 });
}
function mat(B, x, z, w, d) { B.box('rubber', w, 0.016, d, x, 0.008, z, { col: 0x161718, r: 0.006, seg: 1, ao: false }); }

function swissLathe(B, cx, cz) {
  const L = 2.5; const Dp = 1.15; const front = cz + Dp / 2;
  B.boxOn('paintDark', L, 0.82, Dp, cx, 0, cz, { col: C.machineDark, r: 0.03 });
  B.box('steel', L - 0.1, 0.08, 0.04, cx, 0.06, front, { col: 0x15171a });
  enclosureWithWindow(B, 'paint', C.machineWhite, cx, 0.82, cz, L, 1.02, Dp, [cx - 1.0, cx + 0.25, 1.05, 1.62], 0x2b2f34);
  B.box('paint', L + 0.02, 0.12, Dp + 0.02, cx, 1.9, cz, { col: 0xd5d6d2, r: 0.04 });
  B.box('paint', L + 0.01, 0.05, 0.02, cx, 0.95, front + 0.005, { col: 0x1f5fa8 });
  B.box('matte', L - 0.1, 0.02, Dp - 0.1, cx, 0.86, cz, { col: 0x3f4448 }); B.box('steel', L - 0.12, 0.98, 0.02, cx, 1.33, cz - Dp / 2 + 0.06, { col: 0x5d6368 });
  B.cyl('chrome', 0.09, 0.5, cx - 0.7, 1.32, cz, { rz: PI / 2, col: 0xbfc3c6, seg: 20 }); B.cyl('steel', 0.06, 0.12, cx - 0.4, 1.32, cz, { rz: PI / 2, col: 0x9aa0a6 });
  B.cyl('ti', 0.012, 0.25, cx - 0.25, 1.32, cz, { rz: PI / 2, col: C.ti, seg: 10 });
  for (let i = 0; i < 5; i++) { B.box('steel', 0.04, 0.03, 0.18, cx - 0.12 + i * 0.07, 1.42, cz + 0.05, { col: 0x777d83 }); B.box('steel', 0.012, 0.012, 0.06, cx - 0.12 + i * 0.07, 1.39, cz - 0.02, { col: 0xd4b44a }); }
  B.box('steel', 0.4, 0.06, 0.3, cx, 1.47, cz + 0.05, { col: 0x5a6066 }); B.box('steel', 0.3, 0.3, 0.3, cx + 0.45, 1.3, cz - 0.1, { col: 0x4b5157 });
  B.box('glow', 1.6, 0.02, 0.03, cx - 0.4, 1.78, cz + 0.2, { col: 0x9fc4ff, ao: false });
  B.box('paintDark', 0.08, 0.5, 0.08, cx + 0.95, 1.55, front + 0.08, { col: 0x2b2f34 });
  pendant(B, cx + 0.95, 1.55, front + 0.17, 0.5, 0.56, 'latheHMI', -0.15);
  lightTower(B, cx + 1.1, 1.96, cz - 0.4);
  const bfx0 = cx - L / 2 - 3.2; B.box('paint', 3.2, 0.36, 0.42, bfx0 + 1.6, 1.25, cz - 0.05, { col: C.machineWhite, r: 0.03 });
  B.box('paintDark', 3.2, 0.06, 0.44, bfx0 + 1.6, 1.05, cz - 0.05, { col: C.machineDark });
  for (const x of [bfx0 + 0.3, bfx0 + 2.9]) { B.boxOn('steel', 0.08, 1.02, 0.08, x, 0, cz - 0.05, { col: 0x3a3f45 }); B.boxOn('steel', 0.5, 0.05, 0.08, x, 0, cz - 0.05, { col: 0x3a3f45 }); }
  B.box('paintDark', 0.3, 0.4, 0.3, bfx0 + 3.05, 1.45, cz - 0.05, { col: 0x2b2f34 });
  B.boxOn('paintDark', 0.7, 0.55, 0.9, cx + L / 2 + 0.36, 0, cz - 0.05, { col: 0x464b50, r: 0.02 });
  mat(B, cx - 0.3, front + 0.55, 2.0, 0.8);
  B.geo('atlas', atlasPlane('plateA', 0.36, 0.12), { x: cx - 0.85, y: 1.78, z: front + 0.013, ao: false }); B.geo('atlas', atlasPlane('caution', 0.16, 0.14), { x: cx + 0.42, y: 1.45, z: front + 0.003, ao: false });
  B.geo('atlas', atlasPlane('wear', 1.3, 0.22), { x: cx - 0.47, y: 0.94, z: front + 0.005, ao: false });
  B.collide(cx - L / 2, cz - Dp / 2, cx + L / 2 + 0.72, front + 0.3); B.collide(bfx0, cz - 0.3, cx - L / 2, cz + 0.2);
  B.foot(cx - L / 2, cz - Dp / 2, cx + L / 2 + 0.72, front, 1); B.foot(bfx0, cz - 0.3, cx - L / 2, cz + 0.2, 0.5);
}
function fiveAxis(B, cx, cz) {
  const W = 2.5; const Dp = 2.3; const H = 2.75; const front = cz + Dp / 2;
  B.boxOn('paintDark', W, 0.75, Dp, cx, 0, cz, { col: C.machineDark, r: 0.03 });
  enclosureWithWindow(B, 'paint', 0xcfd2d3, cx, 0.75, cz, W, H - 0.75, Dp, [cx - 0.95, cx + 0.55, 1.0, 2.15], 0x2b2f34);
  B.box('paint', W + 0.02, 0.1, Dp + 0.02, cx, H + 0.03, cz, { col: C.anthracite, r: 0.04 });
  B.box('paint', 0.6, H - 0.85, 0.02, cx + 0.95, 0.8 + (H - 0.85) / 2, front + 0.01, { col: C.anthracite });
  B.box('paint', W + 0.01, 0.06, 0.02, cx, 0.82, front + 0.01, { col: 0xd8661a });
  B.box('chrome', 0.04, 0.5, 0.05, cx - 0.1, 1.55, front + 0.06, { col: 0xb0b4b8 });
  B.box('matte', W - 0.1, 0.02, Dp - 0.1, cx, 0.8, cz, { col: 0x3b3f43 });
  B.cyl('paintDark', 0.24, 1.3, cx - 0.2, 1.12, cz, { rz: PI / 2, col: 0x4a5056, seg: 20 });
  for (const s of [-1, 1]) B.boxOn('paintDark', 0.18, 0.55, 0.6, cx - 0.2 + s * 0.72, 0.8, cz, { col: 0x3a3f45 });
  B.cyl('steel', 0.3, 0.08, cx - 0.2, 1.4, cz, { col: 0x8d9399, seg: 28 }); B.boxOn('ti', 0.18, 0.1, 0.12, cx - 0.2, 1.44, cz, { col: C.ti });
  B.box('paintDark', 0.42, 0.75, 0.5, cx - 0.2, 2.35, cz - 0.2, { col: 0x5a6168 }); B.cyl('steel', 0.08, 0.3, cx - 0.2, 1.85, cz - 0.05, { col: 0x9aa0a6, seg: 20 });
  B.cyl('chrome', 0.012, 0.12, cx - 0.2, 1.64, cz - 0.05, { col: 0xdddddd, seg: 10 });
  B.box('glow', 1.8, 0.02, 0.03, cx - 0.2, H - 0.12, cz + 0.6, { col: 0x9fc4ff, ao: false });
  B.box('paintDark', 0.08, 0.08, 0.5, cx + 1.25, 2.2, front, { col: 0x2b2f34 }); B.box('paintDark', 0.08, 0.45, 0.08, cx + 1.25, 1.97, front + 0.25, { col: 0x2b2f34 });
  pendant(B, cx + 1.25, 1.55, front + 0.35, 0.56, 0.66, 'millHMI', -0.35);
  lightTower(B, cx + 1.0, H + 0.08, cz - 0.8);
  B.box('paintDark', 0.5, 0.55, 1.5, cx + W / 2 + 0.25, 0.65, cz - 0.2, { col: 0x3e4449, rz: -0.25 }); B.boxOn('paintDark', 0.5, 0.45, 0.6, cx + W / 2 + 0.6, 0, cz + 0.5, { col: 0x5f2a22 });
  B.boxOn('paint', 0.9, 2.0, 0.4, cx + 0.5, 0, cz - Dp / 2 - 0.2, { col: 0xc9cccd });
  mat(B, cx - 0.2, front + 0.55, 1.8, 0.8);
  B.geo('atlas', atlasPlane('plateB', 0.42, 0.14), { x: cx - 0.55, y: 2.45, z: front + 0.003, ao: false }); B.geo('atlas', atlasPlane('caution', 0.18, 0.16), { x: cx - 1.3 + 0.0, y: 1.7, z: front + 0.003, ao: false });
  B.geo('atlas', atlasPlane('clip', 0.23, 0.32), { x: cx - 1.05, y: 1.25, z: front + 0.011, rx: -0.05, ao: false });
  B.collide(cx - W / 2, cz - Dp / 2 - 0.4, cx + W / 2 + 0.85, front + 0.45); B.foot(cx - W / 2, cz - Dp / 2 - 0.4, cx + W / 2 + 0.85, front, 1);
  // fixture shelf + probe station beside it
  { const x = 6.2; const z = -3.2; B.boxOn('steel', 0.5, 1.5, 0.9, x, 0, z, { col: 0x5c636b }); for (const y of [0.4, 0.8, 1.2]) for (let i = 0; i < 3; i++) B.boxOn('steel', 0.18, 0.12, 0.2, x, y + 0.01, z - 0.3 + i * 0.3, { col: [0x8d9399, 0xc4c0b8, 0x2a62c4][i] }); B.collide(x - 0.26, z - 0.46, x + 0.26, z + 0.46); }
}
function toolChest(B, x, z) {
  B.boxOn('paint', 1.1, 0.95, 0.55, x, 0.1, z, { col: 0xb3221d, r: 0.02 });
  for (let i = 0; i < 6; i++) { B.box('chrome', 0.9, 0.012, 0.012, x, 0.25 + i * 0.13, z + 0.28, { col: 0xc8c8c8 }); B.box('steel', 1.06, 0.004, 0.005, x, 0.32 + i * 0.13, z + 0.278, { col: 0x401010 }); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) B.cyl('rubber', 0.05, 0.04, x + s * 0.45, 0.05, z + t * 0.2, { rx: PI / 2, col: 0x111 });
  B.boxOn('steel', 0.5, 0.06, 0.3, x - 0.1, 1.05, z, { col: 0x555 }); B.cyl('ti', 0.02, 0.2, x + 0.3, 1.07, z, { rz: PI / 2, col: C.ti });
  B.collide(x - 0.6, z - 0.3, x + 0.6, z + 0.35); B.foot(x - 0.6, z - 0.3, x + 0.6, z + 0.3, 0.6);
  B.props.push({ id: 'tool_crib', kind: 'tool', name: 'Tool chest (tool crib)', pos: [x, 1.0, z] });
}

// ---------------- pallets, boxes; receiving + hold ----------------
function pallet(B, x, z, y = 0, ry = 0) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  for (const k of [-0.5, 0, 0.5]) B.box('ply', 1.2, 0.1, 0.1, 0, 0.05, k, { parent: m, col: C.pallet });
  for (let i = 0; i < 7; i++) B.box('ply', 0.14, 0.02, 1.0, -0.54 + i * 0.18, 0.11, 0, { parent: m, col: C.pallet });
}
function boxes(B, x, z, y0, nx, nz, ny, s = 0.5, ry = 0) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y0, z);
  for (let k = 0; k < ny; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const w = s * (0.95 - rnd() * 0.05); const h = s * 0.8; const d = s * (0.95 - rnd() * 0.05); const px = (i - (nx - 1) / 2) * s; const pz = (j - (nz - 1) / 2) * s; const py = k * h + h / 2;
    const c = new THREE.Color(C.cardboard).offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
    B.box('cardboard', w, h, d, px, py, pz, { parent: m, col: c, r: 0.008, seg: 1, ry: (rnd() - 0.5) * 0.06 });
    B.box('plastic', 0.06, 0.003, d + 0.004, px, py + h / 2 + 0.001, pz, { parent: m, col: 0xc9a36a });
  }
}
function barBundle(B, x, z, n, d, len, col, y0 = 0.12) { // strapped bundle of bars on a pallet, along x
  for (let i = 0; i < n; i++) { const r = Math.floor(i / 5); const c = i % 5; B.cyl('ti', d / 2, len, x, y0 + d / 2 + r * d * 0.9, z - 0.2 + c * (d + 0.004) * 1.2, { rz: PI / 2, col, seg: 10 }); }
  for (const s of [-0.4, 0.4]) B.box('plastic', 0.03, 0.14, 0.55, x + s * len / 2, y0 + 0.05, z, { col: 0x1c4f9a });
}
function receiving(B) {
  // dock: a receiving desk (stand-up), the pallet jack, a forklift, incoming freight just off the truck
  { const x = -7.0; const z = 6.3; B.boxOn('ply', 0.6, 1.05, 1.2, x, 0, z, { col: 0x8a6c49 }); B.box('ply', 0.7, 0.03, 1.3, x, 1.07, z, { col: 0xd0b48a, rz: 0.12 });
    B.geo('atlas', atlasPlane('clip', 0.23, 0.32), { x: x - 0.1, y: 1.09, z: z + 0.2, rx: -PI / 2, rz: PI / 2 + 0.2, ao: false });
    B.collide(x - 0.35, z - 0.65, x + 0.35, z + 0.65); B.terminals.push({ id: 'pc_dock', kind: 'paper', name: 'Receiving desk (packing slips, BOLs)', pos: [x, 1.1, z] }); }
  // integrator: the events module's animated pallet jack is the shop's jack; this baked one is collapsed to a point
  // (same vertex count, so the baked lightmaps still line up - no rebake)
  const m = new THREE.Matrix4().makeRotationY(0.35).scale(new THREE.Vector3(1e-3, 1e-3, 1e-3)).setPosition(-11.4, 0, 6.6);
  for (const s of [-1, 1]) B.box('paint', 1.15, 0.06, 0.16, 0.5, 0.06, s * 0.27, { parent: m, col: 0xd8a514 });
  B.box('paint', 0.3, 0.25, 0.7, -0.15, 0.2, 0, { parent: m, col: 0xd8a514, r: 0.02 }); B.cyl('steel', 0.05, 0.4, -0.2, 0.5, 0, { parent: m, col: 0x333 });
  B.box('steel', 0.035, 1.1, 0.035, -0.35, 0.85, 0, { parent: m, col: 0x222, rz: 0.35 }); B.box('rubber', 0.04, 0.04, 0.3, -0.53, 1.36, 0, { parent: m, col: 0x111 });
  B.collide(-12.1, 6.0, -10.6, 7.2);
  forklift(B, -10.8, 3.9, PI / 2);
  pallet(B, -9.4, 7.0, 0, 0.05); barBundle(B, -9.4, 7.0, 10, 0.032, 1.15, C.ti); B.collide(-10.05, 6.45, -8.75, 7.55); B.foot(-10.05, 6.45, -8.75, 7.55, 0.5);
  B.props.push({ id: 'dock_pallet', kind: 'material', name: 'Incoming pallet on the dock', pos: [-9.4, 0.4, 7.0] });
  // HOLD area (yellow floor tape): two pallets of incoming bar waiting for receiving inspection, F-743-01 in a sleeve, a stand sign
  pallet(B, -5.4, 6.6); barBundle(B, -5.4, 6.6, 12, 0.05, 1.15, C.ti); B.geo('atlas', atlasPlane('label', 0.15, 0.1), { x: -5.4, y: 0.3, z: 7.1 + 0.02, ao: false });
  pallet(B, -3.6, 7.6, 0, 0.1); boxes(B, -3.6, 7.6, 0.12, 2, 2, 1, 0.5);
  B.collide(-6.05, 6.05, -4.75, 7.15); B.collide(-4.25, 7.0, -2.95, 8.2); B.foot(-6.05, 6.05, -4.75, 7.15, 0.5); B.foot(-4.25, 7.0, -2.95, 8.2, 0.5);
  B.boxOn('steel', 0.04, 1.2, 0.04, -4.5, 0, 4.2, { col: 0x333 }); B.cyl('rubber', 0.2, 0.04, -4.5, 0.02, 4.2, { col: 0x222 });
  B.geo('atlas', atlasPlane('sHold', 0.6, 0.3), { x: -4.5, y: 1.25, z: 4.225, ao: false }); B.box('steel', 0.62, 0.32, 0.01, -4.5, 1.25, 4.215, { col: 0x333 });
  B.props.push({ id: 'hold_pallet_1', kind: 'material', name: 'Hold area pallet (awaiting receiving inspection)', pos: [-5.4, 0.4, 6.6] }, { id: 'hold_pallet_2', kind: 'material', name: 'Hold area pallet (boxed)', pos: [-3.6, 0.5, 7.6] });
  B.props.push({ id: 'hold_paperwork', kind: 'paper', name: 'Hold area paperwork (F-743-01)', pos: [-4.5, 1.25, 4.2] });
}
function forklift(B, x, z, ry) {
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z); const Y = 0xe0a91b;
  B.box('paint', 1.0, 0.7, 1.9, 0, 0.55, 0, { parent: m, col: Y, r: 0.08 }); B.box('paintDark', 1.0, 0.5, 0.5, 0, 0.8, -0.85, { parent: m, col: 0x2b2d30, r: 0.06 });
  for (const s of [-1, 1]) { B.box('steel', 0.06, 2.0, 0.06, s * 0.45, 1.45, 0.15, { parent: m, col: 0x1e2022 }); B.box('steel', 0.06, 2.0, 0.06, s * 0.45, 1.45, -0.6, { parent: m, col: 0x1e2022 }); }
  B.box('steel', 1.0, 0.05, 0.85, 0, 2.45, -0.22, { parent: m, col: 0x1e2022 });
  for (const s of [-1, 1]) { B.box('steel', 0.08, 2.1, 0.08, s * 0.3, 1.1, 1.0, { parent: m, col: 0x2b2d30 }); B.box('steel', 0.12, 0.05, 1.1, s * 0.25, 0.06, 1.6, { parent: m, col: 0x2b2d30 }); }
  B.box('cloth', 0.5, 0.15, 0.45, 0, 1.0, -0.2, { parent: m, col: 0x1a1a1a, r: 0.04 }); B.cyl('rubber', 0.18, 0.04, 0, 1.45, 0.25, { parent: m, rx: 1.1, col: 0x111, seg: 16 });
  for (const s of [-1, 1]) for (const t of [0.55, -0.6]) B.cyl('rubber', 0.27, 0.22, s * 0.5, 0.27, t, { parent: m, rz: PI / 2, col: 0x141516, seg: 18 });
  B.collide(x - 1.3, z - 0.6, x + 1.0, z + 0.6); B.foot(x - 1.0, z - 0.55, x + 1.0, z + 0.55, 0.5);
  B.props.push({ id: 'forklift', kind: 'machine', name: 'Toyota 8FGU15 forklift', pos: [x, 1.0, z] });
}
// ---------------- locked nonconforming cage ----------------
export const CAGE = { x0: -2.5, x1: 0.5, z0: 4.0, z1: Z1 };
function ncCage(B) {
  const { x0, x1, z0, z1 } = CAGE; const h = 2.2; const g = D('cage_door');
  const post = (x, z) => B.boxOn('paint', 0.05, h, 0.05, x, 0, z, { col: 0x3a3d42 });
  const panel = (along, fixed, a0, a1) => { if (along === 'x') { B.box('wire', a1 - a0, h - 0.15, 0.01, (a0 + a1) / 2, h / 2 + 0.05, fixed, { col: 0x6a6f75, ao: false }); B.box('paint', a1 - a0, 0.04, 0.04, (a0 + a1) / 2, h, fixed, { col: 0x3a3d42 }); B.box('paint', a1 - a0, 0.04, 0.04, (a0 + a1) / 2, 0.05, fixed, { col: 0x3a3d42 }); }
    else { B.box('wire', 0.01, h - 0.15, a1 - a0, fixed, h / 2 + 0.05, (a0 + a1) / 2, { col: 0x6a6f75, ao: false }); B.box('paint', 0.04, 0.04, a1 - a0, fixed, h, (a0 + a1) / 2, { col: 0x3a3d42 }); B.box('paint', 0.04, 0.04, a1 - a0, fixed, 0.05, (a0 + a1) / 2, { col: 0x3a3d42 }); } };
  const gx0 = g.a - g.w / 2 - 0.03; const gx1 = g.a + g.w / 2 + 0.03;
  panel('x', z0, x0, gx0); panel('x', z0, gx1, x1); panel('z', x0, z0, z1 - 0.15); panel('z', x1, z0, z1 - 0.15);
  for (const x of [x0, gx0, gx1, x1]) post(x, z0); for (const z of [(z0 + z1) / 2, z1 - 0.15]) { post(x0, z); post(x1, z); }
  B.box('paint', gx1 - gx0, 0.04, 0.04, (gx0 + gx1) / 2, h, z0, { col: 0x3a3d42 });
  // inside: a shelf with red-tagged parts and a tagged bar bundle; log sheet on the gate post
  B.boxOn('steel', 0.5, 1.6, 2.0, x0 + 0.35, 0, 6.8, { col: 0x5c636b }); for (const y of [0.5, 1.0, 1.5]) { B.box('steel', 0.5, 0.02, 2.0, x0 + 0.35, y, 6.8, { col: 0x777c82 }); B.boxOn('plastic', 0.3, 0.14, 0.4, x0 + 0.35, y + 0.01, 6.3 + y * 0.4, { col: 0x2a62c4 }); }
  B.geo('atlas', atlasPlane('tag', 0.14, 0.09), { x: x0 + 0.61, y: 1.1, z: 6.7, ry: PI / 2, ao: false });
  pallet(B, -0.5, 7.6); barBundle(B, -0.5, 7.6, 6, 0.032, 1.15, C.ti); B.geo('atlas', atlasPlane('tag', 0.18, 0.12), { x: -0.5, y: 0.25, z: 8.105, ao: false });
  B.geo('atlas', atlasPlane('holdSign', 0.6, 0.3), { x: -1.75, y: 2.45, z: z0 - 0.03, ry: PI, ao: false }); B.box('steel', 0.62, 0.32, 0.01, -1.75, 2.45, z0 - 0.02, { col: 0x333 });
  B.geo('atlas', atlasPlane('clip', 0.2, 0.28), { x: gx0 - 0.15, y: 1.4, z: z0 - 0.02, ry: PI, ao: false });
  wallCollide(B, 'x', z0, x0, x1, [[gx0, gx1]], 0.05); B.collide(x0 - 0.05, z0, x0 + 0.05, z1); B.collide(x1 - 0.05, z0, x1 + 0.05, z1);
  B.collide(x0, 5.75, x0 + 0.62, 7.85); B.collide(-1.15, 7.05, 0.15, 8.15); B.foot(-1.15, 7.05, 0.15, 8.15, 0.5);
  B.props.push({ id: 'nc_log', kind: 'paper', name: 'NC cage log sheet', pos: [gx0 - 0.15, 1.4, z0 - 0.05] }, { id: 'nc_shelf', kind: 'material', name: 'Red-tagged parts (nonconforming)', pos: [x0 + 0.35, 1.0, 6.8] }, { id: 'nc_bars', kind: 'material', name: 'Red-tagged bar bundle', pos: [-0.5, 0.3, 7.6] });
}
// ---------------- deburr / passivation / laser marking ----------------
function finishing(B) {
  // deburr bench with two stereo microscopes (operator stands south of it, facing north)
  { const cx = 2.4; const cz = 5.4; const top = 0.92;
    B.box('ply', 2.0, 0.04, 0.8, cx, top, cz, { col: 0xd9d6cc, r: 0.008, seg: 1 }); B.box('rubber', 1.9, 0.005, 0.7, cx, top + 0.022, cz, { col: 0x2e6b4a, ao: false });
    for (const s of [-1, 1]) for (const t of [-1, 1]) B.boxOn('steel', 0.05, top - 0.02, 0.05, cx + s * 0.94, 0, cz + t * 0.34, { col: 0x4a5058 });
    for (const s of [-0.5, 0.5]) { const x = cx + s; B.boxOn('steel', 0.24, 0.03, 0.28, x, top + 0.025, cz - 0.05, { col: 0xe8e8e4 }); B.box('steel', 0.04, 0.4, 0.04, x, top + 0.25, cz - 0.15, { col: 0x222 });
      B.box('paintDark', 0.1, 0.12, 0.18, x, top + 0.36, cz - 0.05, { col: 0xe8e8e4, rx: -0.4 }); for (const e of [-0.025, 0.025]) B.cyl('steel', 0.016, 0.1, x + e, top + 0.43, cz + 0.02, { rx: -0.6, col: 0x111, seg: 10 }); B.box('glow', 0.06, 0.004, 0.06, x, top + 0.27, cz - 0.04, { col: 0xf0f6ff, ao: false }); }
    for (let i = 0; i < 6; i++) B.cyl('ti', 0.008, 0.04, cx - 0.2 + i * 0.05, top + 0.045, cz + 0.2, { col: C.ti, seg: 8 });
    B.box('plastic', 0.5, 0.06, 0.3, cx + 0.6, top + 0.055, cz + 0.15, { col: 0x2a62c4 });
    B.collide(cx - 1.02, cz - 0.42, cx + 1.02, cz + 0.42); B.foot(cx - 1.0, cz - 0.4, cx + 1.0, cz + 0.4, 0.5);
    B.props.push({ id: 'microscope', kind: 'tool', name: 'Olympus SZ61 stereo microscope', pos: [cx - 0.5, top + 0.35, cz - 0.05] }); }
  // passivation line along the south wall: ultrasonic, 3 citric tanks, DI rinse, with a hood
  { const z = 8.35; const x0 = 0.9; const names = ['Ultrasonic', 'Citric 1', 'Citric 2', 'Citric 3', 'DI rinse'];
    for (let i = 0; i < 5; i++) { const x = x0 + 0.4 + i * 0.85; B.boxOn('plastic', 0.78, 0.95, 0.75, x, 0, z, { col: i === 0 ? 0xb0b6bc : 0xdfe3e6, r: 0.02 });
      B.box(i === 0 ? 'steel' : 'glassDirty', 0.66, 0.02, 0.62, x, 0.94, z, { col: i === 4 ? 0x9fd6ff : 0xc9d18a, ao: false }); B.box('plastic', 0.7, 0.04, 0.68, x, 0.96, z, { col: 0x5a6068 }); }
    B.box('steel', 4.4, 0.5, 0.9, x0 + 2.1, 2.5, z, { col: 0xb5bbc1 }); B.box('steel', 0.4, 4.0, 0.4, x0 + 3.9, 4.6, z + 0.2, { col: 0xb5bbc1 });
    B.collide(x0, z - 0.4, x0 + 4.25, Z1); B.foot(x0, z - 0.38, x0 + 4.25, Z1, 0.5);
    B.props.push({ id: 'passivation', kind: 'machine', name: 'Citric passivation line (stainless only)', pos: [x0 + 2.0, 1.0, z] }); }
  // laser marker station
  { const x = 5.6; const z = 4.4; B.boxOn('paint', 0.9, 0.85, 0.8, x, 0, z, { col: 0x2f3338, r: 0.02 }); B.boxOn('paint', 0.8, 0.7, 0.7, x, 0.85, z, { col: 0x5e6a76, r: 0.02 }); B.box('glass', 0.6, 0.4, 0.01, x, 1.25, z + 0.355, { col: 0x60ff60, ao: false });
    B.box('glow', 0.18, 0.12, 0.01, x + 0.28, 1.05, z + 0.405, { col: 0x3a8fff, ao: false });
    B.collide(x - 0.46, z - 0.41, x + 0.46, z + 0.41); B.foot(x - 0.46, z - 0.41, x + 0.46, z + 0.41, 0.8);
    B.props.push({ id: 'laser_marker', kind: 'machine', name: 'Trumpf TruMark laser marker', pos: [x, 1.2, z + 0.3] }); }
  B.geo('atlas', atlasPlane('sFinish', 0.9, 0.18), { x: 3.5, y: 3.4, z: Z1 - 0.12, ry: PI, ao: false });
}
// ---------------- temperature-controlled CMM room ----------------
function cmmRoom(B) {
  const { x0, x1, z0, z1, h } = CMM; const d = D('d_cmm');
  // glass walls: south (z1) and west (x0, with the door)
  const mull = (x, z) => B.boxOn('steel', 0.06, h, 0.06, x, 0, z, { col: C.alu, ao: false });
  B.box('steel', x1 - x0, 0.1, 0.07, (x0 + x1) / 2, h - 0.05, z1, { col: C.alu }); B.box('steel', x1 - x0, 0.1, 0.07, (x0 + x1) / 2, 0.05, z1, { col: C.alu });
  B.box('glass', x1 - x0, h - 0.2, 0.012, (x0 + x1) / 2, h / 2, z1, { col: 0xd7e6ea, ao: false });
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) mull(x, z1);
  const da = d.a - d.w / 2 - 0.03; const db = d.a + d.w / 2 + 0.03;
  for (const [a, b] of [[z0, da], [db, z1]]) { B.box('steel', 0.07, 0.1, b - a, x0, h - 0.05, (a + b) / 2, { col: C.alu }); B.box('steel', 0.07, 0.1, b - a, x0, 0.05, (a + b) / 2, { col: C.alu }); B.box('glass', 0.012, h - 0.2, b - a, x0, h / 2, (a + b) / 2, { col: 0xd7e6ea, ao: false }); }
  for (const z of [z0, da, db, z1]) mull(x0, z);
  B.box('steel', 0.07, h - d.h, db - da, x0, (h + d.h) / 2, d.a, { col: C.alu });
  B.box('matte', x1 - x0, 0.06, z1 - z0, (x0 + x1) / 2, h + 0.03, (z0 + z1) / 2, { col: 0xe6e4de, ao: false });
  B.box('lamp', 1.2, 0.01, 0.6, 10.0, h - 0.005, -1.0, { col: 0xdde8ff, ao: false });
  B.geo('atlas', atlasPlane('sCmm', 1.6, 0.32), { x: (x0 + x1) / 2, y: h + 0.32, z: z1 + 0.02, ao: false }); B.box('matte', 1.7, 0.4, 0.03, (x0 + x1) / 2, h + 0.32, z1, { col: 0x1c3d6e, ao: false });
  B.boxOn('paint', 0.5, 0.35, 0.25, x1 - 0.3, 2.2, -3.6, { col: 0xe9e9e4 }); // AC unit
  // the CMM: granite table on a base, bridge, column, probe; the PC beside it
  { const cx = 10.0; const cz = -1.6;
    B.boxOn('paintDark', 1.3, 0.6, 2.0, cx, 0, cz, { col: 0x9aa0a6, r: 0.02 }); B.box('granite', 1.25, 0.25, 1.95, cx, 0.72, cz, { col: 0x3a3a40, r: 0.01, seg: 1 });
    for (const s of [-1, 1]) B.boxOn('paint', 0.12, 0.85, 0.2, cx + s * 0.58, 0.85, cz - 0.2, { col: 0x2c5fa0, r: 0.02 }); B.box('paint', 1.35, 0.18, 0.22, cx, 1.78, cz - 0.2, { col: 0x2c5fa0, r: 0.03 });
    B.box('paint', 0.18, 0.7, 0.18, cx + 0.15, 1.45, cz - 0.2, { col: 0xd8d8d4, r: 0.02 }); B.cyl('chrome', 0.006, 0.08, cx + 0.15, 1.06, cz - 0.2, { col: 0xdddddd, seg: 8 }); B.geo('paint', new THREE.SphereGeometry(0.01, 10, 8), { x: cx + 0.15, y: 1.02, z: cz - 0.2, col: 0xc0392b });
    B.boxOn('ti', 0.12, 0.05, 0.06, cx - 0.1, 0.845, cz + 0.2, { col: C.ti });
    B.collide(cx - 0.7, cz - 1.05, cx + 0.7, cz + 1.05); B.foot(cx - 0.7, cz - 1.05, cx + 0.7, cz + 1.05, 0.8);
    B.props.push({ id: 'cmm', kind: 'machine', name: 'Zeiss Contura G2 CMM', pos: [cx, 1.1, cz] }); }
  desk(B, 8.4, -3.45, 0, 1.4, 0.7, { terminal: 'pc_cmm', tname: 'CMM / inspection PC', screen: 'monitor' });
  { const x = 12.05; const z = 0.6; B.box('ply', 0.7, 0.04, 1.6, x, 0.9, z, { col: 0xcfc8b8 }); for (const s of [-1, 1]) B.boxOn('steel', 0.6, 0.88, 0.04, x, 0, z + s * 0.75, { col: 0x4f6f8f });
    B.boxOn('paint', 0.4, 0.55, 0.45, x, 0.92, z - 0.35, { col: 0x3a3f45, r: 0.02 }); B.box('paint', 0.1, 0.25, 0.1, x - 0.1, 1.35, z - 0.35, { col: 0xd8d8d4 }); // vision system
    B.boxOn('paint', 0.3, 0.45, 0.35, x, 0.92, z + 0.4, { col: 0xc62828, r: 0.02 }); // hardness tester
    B.collide(x - 0.36, z - 0.82, X1, z + 0.82);
    B.props.push({ id: 'vision', kind: 'machine', name: 'Mitutoyo Quick Vision system', pos: [x, 1.2, z - 0.35] }, { id: 'rockwell', kind: 'tool', name: 'Wilson Rockwell hardness tester', pos: [x, 1.1, z + 0.4] }); }
  const g = [d.a - d.w / 2, d.a + d.w / 2]; wallCollide(B, 'z', x0, z0, z1, [g], 0.06); B.collide(x0, z1 - 0.06, x1, z1 + 0.06);
}
// ---------------- packing / shipping ----------------
function packing(B, cx, cz) {
  const top = 0.92; const W = 2.4; const Dp = 0.95;
  B.box('ply', W, 0.04, Dp, cx, top - 0.02, cz, { col: 0xd0b48a, r: 0.008, seg: 1 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) B.boxOn('steel', 0.05, top - 0.04, 0.05, cx + s * (W / 2 - 0.06), 0, cz + t * (Dp / 2 - 0.06), { col: 0x4a5058 });
  B.box('ply', W - 0.1, 0.02, Dp - 0.1, cx, 0.22, cz, { col: 0xc2a57a });
  for (let i = 0; i < 6; i++) B.box('cardboard', 0.9, 0.012, 0.7, cx - 0.5, 0.24 + i * 0.013, cz, { col: 0xa9805a });
  B.cyl('cardboard', 0.09, W - 0.3, cx, top + 0.35, cz + Dp / 2 - 0.05, { rz: PI / 2, col: 0x9a7048, seg: 20 });
  for (const s of [-1, 1]) B.box('steel', 0.04, 0.45, 0.04, cx + s * (W / 2 - 0.1), top + 0.22, cz + Dp / 2 - 0.05, { col: 0x4a5058 });
  B.box('cardboard', 0.45, 0.3, 0.35, cx - 0.3, top + 0.15, cz - 0.05, { col: C.cardboard });
  B.box('plastic', 0.16, 0.12, 0.22, cx + 0.5, top + 0.06, cz - 0.15, { col: 0xe6e6e6, r: 0.02 }); B.box('glow', 0.06, 0.005, 0.04, cx + 0.5, top + 0.122, cz - 0.12, { col: 0x55aaff, ao: false });
  B.box('steel', 0.35, 0.04, 0.35, cx + 0.95, top + 0.02, cz - 0.1, { col: 0x9da3a9 });
  B.box('plastic', 0.18, 0.1, 0.05, cx + 0.15, top + 0.06, cz - 0.3, { col: 0xc62828, r: 0.015 });
  B.geo('atlas', atlasPlane('ship', 1.6, 0.4), { x: cx, y: 2.3, z: Z1 - 0.01, ry: PI, ao: false });
  B.collide(cx - W / 2, cz - Dp / 2, cx + W / 2, cz + Dp / 2); B.foot(cx - W / 2, cz - Dp / 2, cx + W / 2, cz + Dp / 2, 0.5);
  B.terminals.push({ id: 'pc_packing', kind: 'terminal', name: 'Packing station (label printer, shipping release)', pos: [cx + 0.5, top + 0.1, cz - 0.15] });
  // released-lot cage (small, locked) against the south wall and an outgoing pallet by the ship door
  { const x0 = 6.7; const x1 = 7.9; const z0 = 7.8; for (const x of [x0, x1]) B.boxOn('paint', 0.04, 1.8, 0.04, x, 0, z0, { col: 0x3a3d42 });
    B.box('wire', x1 - x0, 1.7, 0.01, (x0 + x1) / 2, 0.9, z0, { col: 0x6a6f75, ao: false }); B.box('wire', 0.01, 1.7, Z1 - z0, x0, 0.9, (z0 + Z1) / 2, { col: 0x6a6f75, ao: false }); B.box('wire', 0.01, 1.7, Z1 - z0, x1, 0.9, (z0 + Z1) / 2, { col: 0x6a6f75, ao: false });
    B.boxOn('steel', 1.0, 1.2, 0.5, (x0 + x1) / 2, 0, Z1 - 0.35, { col: 0x5c636b }); B.boxOn('cardboard', 0.3, 0.2, 0.25, (x0 + x1) / 2 - 0.2, 1.2, Z1 - 0.35, { col: C.cardboard });
    B.collide(x0, z0, x1, Z1); B.props.push({ id: 'release_cage', kind: 'material', name: 'Released lots cage (locked)', pos: [(x0 + x1) / 2, 1.0, z0] }); }
  pallet(B, 11.2, 8.0); boxes(B, 11.2, 8.0, 0.12, 2, 2, 2, 0.48); B.geo('atlas', atlasPlane('label', 0.15, 0.1), { x: 11.2, y: 0.5, z: 8.0 - 0.49, ry: PI, ao: false });
  B.collide(10.6, 7.4, 11.8, 8.6); B.foot(10.6, 7.4, 11.8, 8.6, 0.7);
  B.props.push({ id: 'outgoing_pallet', kind: 'material', name: 'Outgoing shipment pallet', pos: [11.2, 0.6, 8.0] });
  // ship door hardware (inside): coil + tracks + sign
  const zc = (SHIPD.z0 + SHIPD.z1) / 2; const dw = SHIPD.z1 - SHIPD.z0;
  B.cyl('shutter', 0.3, dw + 0.4, X1 - 0.4, SHIPD.h + 0.5, zc, { rx: PI / 2, seg: 20, col: 0x9ea3a6 });
  for (const z of [SHIPD.z0 - 0.05, SHIPD.z1 + 0.05]) B.boxOn('steel', 0.1, SHIPD.h + 0.7, 0.1, X1 - 0.12, 0, z, { col: 0x7a8088 });
  for (const z of [SHIPD.z0 - 0.3, SHIPD.z1 + 0.3]) { B.cyl('paint', 0.08, 1.1, X1 - 0.35, 0.55, z, { col: C.yellow }); B.collide(X1 - 0.45, z - 0.1, X1 - 0.25, z + 0.1); }
}
// ---------------- electrical panels (north side of the shop floor, on the office front wall) ----------------
function panels(B) {
  B.boxOn('paint', 0.9, 1.6, 0.3, -5.2, 0.3, OFF.z + 0.23, { col: 0x9ea6a8 }); B.boxOn('paint', 0.6, 1.0, 0.25, -4.3, 0.8, OFF.z + 0.2, { col: 0x9ea6a8 });
  B.geo('atlas', atlasPlane('lockout', 0.24, 0.18), { x: -5.2, y: 1.5, z: OFF.z + 0.385, ao: false });
  B.collide(-5.7, OFF.z, -3.95, OFF.z + 0.4);
}
// ---------------- details ----------------
function cable(B, matName, pts, r, col, seg = 6, n = 40) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  B.geo(matName, new THREE.TubeGeometry(curve, n, r, seg, false), { col, ao: false });
}
function details(B) {
  // cable tray over the machine row, drops to each machine
  B.box('steel', 16, 0.06, 0.3, -1.5, 3.6, -3.6, { col: 0x8f969c }); for (let x = -9; x <= 6; x += 1.5) B.box('steel', 0.03, 0.4, 0.03, x, 3.82, -3.6, { col: 0x555a60, ao: false });
  cable(B, 'rubber', [[0.1, 3.6, -3.55], [0.2, 3.0, -3.2], [0.2, 2.3, -2.9], [0.1, 1.92, -2.6]], 0.022, 0x151617);
  cable(B, 'rubber', [[4.4, 3.6, -3.55], [4.4, 3.2, -3.4], [4.4, 2.85, -3.1]], 0.025, 0x151617);
  cable(B, 'rubber', [[-6.5, 3.6, -3.55], [-6.5, 2.6, -1.5], [-6.6, 1.3, 0.0]], 0.018, 0x151617);
  // floor terminal kiosk between the machines (shop-floor QMS PC)
  { const x = 1.9; const z = 0.9; B.boxOn('paint', 0.5, 1.0, 0.4, x, 0, z, { col: 0x3a3f45, r: 0.02 }); B.box('plastic', 0.55, 0.36, 0.05, x, 1.32, z + 0.05, { col: 0x141518, r: 0.01, seg: 1, rx: -0.2 });
    B.geo('atlasGlow', atlasPlane('qmsScreen', 0.5, 0.3), { x, y: 1.32, z: z + 0.08, rx: -0.2, ao: false }); B.box('steel', 0.05, 0.3, 0.05, x, 1.1, z, { col: 0x222 });
    B.box('plastic', 0.42, 0.02, 0.14, x, 1.01, z + 0.12, { col: 0x1a1a1a }); B.collide(x - 0.27, z - 0.22, x + 0.27, z + 0.22);
    B.terminals.push({ id: 'pc_floor', kind: 'terminal', name: 'Shop-floor QMS terminal', pos: [x, 1.32, z + 0.06] }); }
  // tool cart by the Swiss
  { const x = -2.9; const z = -0.6; const m = new THREE.Matrix4().makeRotationY(0.12).setPosition(x, 0, z);
    for (const y of [0.18, 0.5, 0.86]) { B.box('paint', 0.78, 0.025, 0.46, 0, y, 0, { parent: m, col: 0x8a1a17, r: 0.008, seg: 1 }); for (const s of [-1, 1]) B.box('paint', 0.78, 0.04, 0.01, 0, y + 0.03, s * 0.225, { parent: m, col: 0x8a1a17 }); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) { B.box('steel', 0.025, 0.84, 0.025, s * 0.37, 0.52, t * 0.21, { parent: m, col: 0x2e3135 }); B.cyl('rubber', 0.04, 0.03, s * 0.34, 0.045, t * 0.19, { parent: m, rx: PI / 2, col: 0x111, seg: 10 }); }
    B.box('paint', 0.3, 0.06, 0.12, 0.15, 0.9, 0.05, { parent: m, col: 0x1e4f91, r: 0.01, seg: 1 }); B.cyl('chrome', 0.012, 0.2, -0.15, 0.885, -0.1, { parent: m, rz: PI / 2, col: 0xcccccc, seg: 8 });
    B.collide(x - 0.45, z - 0.3, x + 0.45, z + 0.3); B.foot(x - 0.42, z - 0.26, x + 0.42, z + 0.26, 0.35);
    B.props.push({ id: 'mic_cart', kind: 'tool', name: 'Micrometer and gauges on the tool cart', pos: [x - 0.15, 0.9, z - 0.1] }); }
  // chip hopper by the mill
  { const x = 6.0; const z = -0.8;
    B.boxOn('paint', 0.7, 0.05, 0.6, x, 0.12, z, { col: 0x4b5a3c });
    for (const s of [-1, 1]) B.box('paint', 0.04, 0.5, 0.6, x + s * 0.33, 0.42, z, { col: 0x4b5a3c }); B.box('paint', 0.7, 0.5, 0.04, x, 0.42, z - 0.28, { col: 0x4b5a3c }); B.box('paint', 0.7, 0.36, 0.04, x, 0.35, z + 0.28, { col: 0x4b5a3c, rx: 0.35 });
    for (const s of [-1, 1]) for (const t of [-1, 1]) B.cyl('rubber', 0.05, 0.04, x + s * 0.28, 0.06, z + t * 0.24, { rx: PI / 2, col: 0x111, seg: 10 });
    for (let i = 0; i < 50; i++) B.geo('steel', new THREE.TorusGeometry(0.02 + rnd() * 0.02, 0.0025, 3, 8, PI * (1 + rnd())), { x: x + (rnd() - 0.5) * 0.56, y: 0.2 + rnd() * 0.28, z: z + (rnd() - 0.5) * 0.48, rx: rnd() * 6, ry: rnd() * 6, col: rnd() > 0.5 ? 0x9a8f80 : 0x6d6f72, ao: false });
    B.collide(x - 0.4, z - 0.35, x + 0.4, z + 0.35); B.foot(x - 0.38, z - 0.32, x + 0.38, z + 0.32, 0.5); }
  // coolant drum + SDS station by the mill cell back
  { const x = 1.9; const z = -3.5;
    for (const y of [0.29, 0.59]) B.cyl('paint', 0.307, 0.03, x, y, z, { col: 0x163d70, seg: 28 });
    B.cyl('steel', 0.016, 0.6, x + 0.12, 1.2, z, { col: 0x888, seg: 8 });
    B.geo('atlas', atlasPlane('drum', 0.42, 0.28), { x, y: 0.47, z: z + 0.305, ao: false });
    B.cyl('paint', 0.3, 0.88, x, 0.44, z, { col: 0x1d4f91, seg: 28 });
    B.collide(x - 0.33, z - 0.33, x + 0.33, z + 0.33); B.foot(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0.6); }
  B.box('paint', 0.3, 0.38, 0.06, -6.2, 1.4, OFF.z + 0.11, { col: 0xe8b511 }); B.geo('atlas', atlasPlane('sds', 0.26, 0.33), { x: -6.2, y: 1.4, z: OFF.z + 0.142, ao: false });
  // fire extinguishers
  const ext = (x, z, ry) => { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
    B.box('steel', 0.1, 0.06, 0.03, 0, 1.12, 0, { parent: m, col: 0x333 });
    B.cyl('paint', 0.075, 0.42, 0, 0.82, 0.09, { parent: m, col: 0xb71c1c, seg: 20 }); B.geo('paint', new THREE.SphereGeometry(0.075, 20, 8, 0, PI * 2, 0, PI / 2), { parent: m, y: 1.03, z: 0.09, col: 0xb71c1c });
    B.box('chrome', 0.03, 0.07, 0.03, 0, 1.12, 0.09, { parent: m, col: 0x888 });
    B.geo('atlas', atlasPlane('extLabel', 0.08, 0.12), { parent: m, y: 0.82, z: 0.166, ao: false });
    B.geo('atlas', atlasPlane('extSign', 0.2, 0.27), { parent: m, y: 1.6, z: 0.006, ao: false }); };
  ext(-7.0, OFF.z + 0.08, 0); ext(X1 - 0.12, 2.6, -PI / 2); ext(X0 + 0.12, 5.5, PI / 2); ext(0.0, -9 + 0.12 + 0.6, 0);
  B.geo('atlas', atlasPlane('ppe', 0.6, 0.4), { x: -1.0, y: 2.55, z: OFF.z + 0.085, ao: false });
  B.geo('atlas', atlasPlane('sSaw', 0.9, 0.18), { x: -6.5, y: 2.6, z: OFF.z + 0.085, ao: false });
  // broom, shop vac, trash cans
  B.cyl('ply', 0.013, 1.35, -7.9, 0.7, OFF.z + 0.18, { rx: -0.14, col: 0xb08a5a, seg: 8 }); B.box('rubber', 0.45, 0.07, 0.06, -7.9, 0.05, OFF.z + 0.28, { col: 0x222 });
  { const x = 5.9; const z = 7.9; B.cyl('plastic', 0.24, 0.62, x, 0.31, z, { col: 0x5a5f63, seg: 24 }); B.collide(x - 0.26, z - 0.26, x + 0.26, z + 0.26); }
  { const x = -6.1; const z = -3.4; B.cyl('plastic', 0.2, 0.6, x, 0.3, z, { col: 0x2e6b9c, seg: 20 }); B.collide(x - 0.22, z - 0.22, x + 0.22, z + 0.22); }
}
// door frames (static): jambs + head on both faces of each swing door
function doorFrames(B) {
  for (const d of DOORS) {
    if (d.kind !== 'swing') continue; const col = d.wire ? 0x3a3d42 : 0x6b737b; const t = d.wire ? 0.06 : 0.2;
    const pa = (a, y, w, h) => (d.axis === 'x' ? B.box('steel', w, h, t, a, y, d.fixed, { col }) : B.box('steel', t, h, w, d.fixed, y, a, { col }));
    pa(d.a - d.w / 2 - 0.03, d.h / 2, 0.06, d.h); pa(d.a + d.w / 2 + 0.03, d.h / 2, 0.06, d.h); pa(d.a, d.h + 0.03, d.w + 0.12, 0.06);
  }
}

// ---------------- inspection bench (from B2), used in the inspection lab ----------------
function inspectionBench(B, cx, cz) {
  const top = 0.9; const pw = 1.2; const pd = 0.9;
  for (const s of [-1, 1]) for (const t of [-1, 1]) B.boxOn('paintDark', 0.05, top - 0.15, 0.05, cx + s * 0.5, 0, cz + t * 0.35, { col: 0x4f6f8f });
  for (const t of [-1, 1]) { B.box('paintDark', 1.05, 0.05, 0.05, cx, top - 0.17, cz + t * 0.35, { col: 0x4f6f8f }); B.box('paintDark', 1.05, 0.04, 0.04, cx, 0.2, cz + t * 0.35, { col: 0x4f6f8f }); }
  B.box('steel', 1.0, 0.02, 0.7, cx, 0.22, cz, { col: 0x4a4f55 });
  B.box('granite', pw, 0.15, pd, cx, top - 0.075, cz, { col: 0x5a5a60, r: 0.01, seg: 1 });
  B.box('paint', 0.18, 0.003, 0.05, cx + 0.48, top + 0.001, cz + 0.38, { col: 0xe7e2d0 });
  { const m = new THREE.Matrix4().makeRotationY(0.4).setPosition(cx - 0.25, top + 0.012, cz + 0.12);
    B.geo('paint', new THREE.TorusGeometry(0.045, 0.012, 8, 20, PI * 1.1), { parent: m, rx: -PI / 2, rz: PI * 0.45, sz: 0.6, col: 0xc9ccd0 });
    B.cyl('chrome', 0.006, 0.05, -0.045, 0, 0.0, { parent: m, rz: PI / 2, col: 0xdddddd, seg: 10 });
    B.cyl('chrome', 0.012, 0.05, 0.065, 0, -0.012, { parent: m, rz: PI / 2, col: 0xc0c0c0, seg: 14 }); B.cyl('steel', 0.014, 0.045, 0.11, 0, -0.012, { parent: m, rz: PI / 2, col: 0x9ea4aa, seg: 14 }); }
  { const m = new THREE.Matrix4().makeRotationY(-0.25).setPosition(cx + 0.18, top + 0.004, cz + 0.2);
    B.box('chrome', 0.24, 0.004, 0.018, 0, 0, 0, { parent: m, col: 0xd5d8da }); B.box('chrome', 0.008, 0.004, 0.05, -0.115, 0, -0.03, { parent: m, col: 0xd5d8da });
    B.box('plastic', 0.05, 0.012, 0.032, -0.03, 0.004, 0.004, { parent: m, col: 0x2a2c2e }); }
  B.boxOn('steel', 0.14, 0.06, 0.1, cx + 0.38, top, cz - 0.2, { col: 0x3b3f44 }); B.boxOn('chrome', 0.03, 0.45, 0.02, cx + 0.38, top + 0.06, cz - 0.2, { col: 0xcfd3d6 });
  B.box('plastic', 0.07, 0.05, 0.03, cx + 0.38, top + 0.3, cz - 0.18, { col: 0x2a2c2e });
  for (let i = 0; i < 5; i++) B.cyl('ti', 0.012, 0.05, cx - 0.42 + i * 0.05, top + 0.025, cz - 0.28, { col: C.ti, seg: 12 });
  B.box('matte', 0.42, 0.002, 0.3, cx - 0.05, top + 0.001, cz - 0.15, { col: 0xeeeeea, ry: 0.08 });
  B.cyl('paintDark', 0.015, 0.45, cx - 0.5, top + 0.22, cz - 0.4, { col: 0xe0e0e0, seg: 8 }); B.box('paintDark', 0.014, 0.4, 0.014, cx - 0.4, top + 0.55, cz - 0.3, { col: 0xe0e0e0, rx: 0.6, rz: -0.4 });
  B.geo('paintDark', new THREE.TorusGeometry(0.09, 0.022, 8, 24), { x: cx - 0.3, y: top + 0.66, z: cz - 0.13, rx: -PI / 2 + 0.3, col: 0xe8e8e8 });
  B.collide(cx - pw / 2 - 0.05, cz - pd / 2 - 0.05, cx + pw / 2 + 0.05, cz + pd / 2 + 0.05); B.foot(cx - 0.6, cz - 0.45, cx + 0.6, cz + 0.45, 0.6);
  B.props.push({ id: 'surface_plate', kind: 'tool', name: 'Granite surface plate + micrometer, caliper, height gauge', pos: [cx, top + 0.1, cz] });
}

// ---------------- the floor canvases: painted layout + office tile + grime/oil/AO ----------------
export function paintFloor(cv, footprints) {
  const { ppm } = FLOOR; const P = (x) => (x - FLOOR.x0) * ppm; const Q = (z) => (z - FLOOR.z0) * ppm;
  const p = cv.paint.getContext('2d'); p.clearRect(0, 0, cv.paint.width, cv.paint.height);
  const line = (x0, z0, x1, z1, col, w = 0.1) => { p.strokeStyle = col; p.lineWidth = w * ppm; p.lineCap = 'butt'; p.beginPath(); p.moveTo(P(x0), Q(z0)); p.lineTo(P(x1), Q(z1)); p.stroke(); };
  const rect = (x0, z0, x1, z1, col, w = 0.1) => { p.strokeStyle = col; p.lineWidth = w * ppm; p.strokeRect(P(x0) + w * ppm / 2, Q(z0) + w * ppm / 2, (x1 - x0 - w) * ppm, (z1 - z0 - w) * ppm); };
  const hatch = (x0, z0, x1, z1, c1, c2, step = 0.3) => { p.save(); p.beginPath(); p.rect(P(x0), Q(z0), (x1 - x0) * ppm, (z1 - z0) * ppm); p.clip(); p.fillStyle = c2; p.fillRect(P(x0), Q(z0), (x1 - x0) * ppm, (z1 - z0) * ppm);
    p.strokeStyle = c1; p.lineWidth = step * ppm / 2; for (let k = -40; k < 80; k++) { const a = x0 + k * step; p.beginPath(); p.moveTo(P(a), Q(z0)); p.lineTo(P(a + (z1 - z0)), Q(z1)); p.stroke(); } p.restore(); };
  const text = (s, x, z, size, col, rot = 0) => { p.save(); p.translate(P(x), Q(z)); p.rotate(rot); p.fillStyle = col; p.font = `800 ${size * ppm}px "DejaVu Sans", sans-serif`; p.textAlign = 'center'; p.fillText(s, 0, 0); p.restore(); };
  const tiles = (x0, z0, x1, z1, a, b, s = 0.3) => { for (let x = x0; x < x1 - 1e-6; x += s) for (let z = z0; z < z1 - 1e-6; z += s) { p.fillStyle = (Math.round((x - x0) / s) + Math.round((z - z0) / s)) % 2 ? a : b; p.fillRect(P(x), Q(z), Math.min(s, x1 - x) * ppm + 0.5, Math.min(s, z1 - z) * ppm + 0.5); } };
  const Y = '#e8b20f'; const RED = '#c4261d'; const G = '#2e8b3e';
  // offices: vinyl tile (lab + QA + front office), break room checker, restroom tile
  tiles(X0, Z0, -1.5, OFF.z, 'rgba(196,192,182,0.92)', 'rgba(184,180,170,0.92)', 0.3); tiles(-1.5, Z0, 4.5, OFF.z, 'rgba(170,160,140,0.92)', 'rgba(160,150,132,0.92)', 0.3);
  tiles(4.5, Z0, 9.5, OFF.z, 'rgba(200,196,188,0.94)', 'rgba(80,90,104,0.94)', 0.3); tiles(9.5, Z0, X1, OFF.z, 'rgba(214,216,214,0.95)', 'rgba(206,208,206,0.95)', 0.15);
  tiles(CMM.x0, CMM.z0, CMM.x1, CMM.z1, 'rgba(206,206,200,0.92)', 'rgba(196,196,190,0.92)', 0.6);
  // aisles: east-west main aisle (z 1.2..3.6), walkway in front of the offices, north-south lane by the CMM room
  line(-10.8, 1.2, 7.3, 1.2, Y); line(-10.8, 3.6, 12.3, 3.6, Y); line(-10.8, -3.55, 7.3, -3.55, Y); line(7.3, -3.55, 7.3, 1.2, Y);
  // dock: zone corners + door hatch + "RECEIVING DOCK" text
  for (const [x, z, sx, sz] of [[-12.3, 3.8, 1, 1], [-6.7, 3.8, -1, 1], [-12.3, 8.8, 1, -1], [-6.7, 8.8, -1, -1]]) { line(x, z, x + sx * 0.7, z, Y); line(x, z, x, z + sz * 0.7, Y); }
  hatch(DOCK.x0, Z1 - 0.6, DOCK.x1, Z1, '#111', Y, 0.25);
  // hold area: yellow taped box + text
  rect(-6.4, 3.9, -2.75, 8.9, Y, 0.1); text('HOLD - AWAITING RECEIVING INSPECTION', -4.55, 4.55, 0.16, Y);
  // NC cage: red/white hatch at the gate + red border inside
  hatch(-2.4, 4.05, 0.4, 4.35, RED, 'rgba(255,255,255,0.85)', 0.2); rect(-2.45, 4.05, 0.45, 8.95, RED, 0.06); text('NONCONFORMING', -1.0, 5.2, 0.2, RED);
  // released-lot cage: green
  rect(6.7, 7.8, 7.9, 9.0, G, 0.06);
  // machine work zones, saw keep-out, keep-clear at the panels and the ship door
  rect(-4.6, -3.4, 2.1, -0.25, Y, 0.06); rect(2.5, -3.6, 6.6, 0.85, Y, 0.06); rect(-8.9, -0.6, -4.3, 1.0, Y, 0.06);
  hatch(-5.8, OFF.z + 0.4, -3.9, OFF.z + 1.2, '#111', Y, 0.3); hatch(X1 - 1.0, SHIPD.z0, X1, SHIPD.z1, '#111', Y, 0.25);
  text('Ti', -10.6, -2.2, 0.4, '#e8e4da', Math.PI / 2); text('SS', -10.6, 1.3, 0.4, '#e8e4da', Math.PI / 2);
  // wear
  p.globalCompositeOperation = 'destination-out';
  let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 30000; i++) { p.globalAlpha = 0.15 + r() * 0.6; const x = r() * cv.paint.width; const y = r() * cv.paint.height; p.fillRect(x, y, 1 + r() * 3, 1 + r() * 3); }
  p.globalAlpha = 0.3; for (let i = 0; i < 80; i++) { const x = P(-12 + r() * 22); const y = Q(1.3 + r() * 2.2); p.fillRect(x, y, 30 + r() * 120, 2 + r() * 4); }
  p.globalAlpha = 1; p.globalCompositeOperation = 'source-over';
  // grime: r = dirt, g = oil (gloss), b = AO
  const g = cv.grime.getContext('2d'); const W = cv.grime.width; const H = cv.grime.height;
  g.fillStyle = 'rgb(30,0,255)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const blob = (x, z, rad, rgb, a) => { const gr = g.createRadialGradient(P(x), Q(z), 0, P(x), Q(z), rad * ppm); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(P(x) - rad * ppm, Q(z) - rad * ppm, rad * 2 * ppm, rad * 2 * ppm); };
  for (let i = 0; i < 260; i++) { const x = FLOOR.x0 + r() * FLOOR.w; const z = OFF.z + r() * (Z1 - OFF.z); blob(x, z, 0.4 + r() * 1.6, '60,0,0', 0.18 * r()); }
  for (let i = 0; i < 160; i++) blob(-11 + r() * 22, 2.4 + (r() - 0.5) * 1.6, 0.5 + r(), '70,0,0', 0.12);
  for (let i = 0; i < 40; i++) blob(-11 + r() * 4, 4 + r() * 4.5, 0.5 + r(), '70,0,0', 0.14);
  for (let i = 0; i < 30; i++) blob(-12 + r() * 25, -8.5 + r() * 4.2, 0.5 + r() * 0.5, '40,0,0', 0.06);
  const oil = (x, z, rad, a = 0.7) => { blob(x, z, rad, '150,200,0', a); for (let k = 0; k < 4; k++) blob(x + (r() - 0.5) * rad, z + (r() - 0.5) * rad, rad * (0.3 + r() * 0.4), '90,150,0', a * 0.7); };
  oil(-0.6, -1.3, 0.7); oil(0.8, -1.2, 0.45); oil(3.6, -0.5, 0.8); oil(5.4, -0.3, 0.4); oil(-9.6, 8.2, 0.5, 0.5); oil(-6.5, 0.9, 0.35, 0.4); oil(-10.8, 4.0, 0.6, 0.6); oil(-3.4, -1.9, 0.3, 0.6);
  g.globalCompositeOperation = 'multiply';
  g.filter = `blur(${Math.round(0.18 * ppm)}px)`;
  for (const [x0, z0, x1, z1, k] of footprints) { const v = Math.round(255 * (1 - 0.55 * k)); g.fillStyle = `rgb(255,255,${v})`; g.fillRect(P(x0 - 0.08), Q(z0 - 0.08), (x1 - x0 + 0.16) * ppm, (z1 - z0 + 0.16) * ppm); }
  g.filter = 'none';
  for (const [x0, z0, x1, z1, k] of footprints) { const v = Math.round(255 * (1 - 0.35 * k)); g.fillStyle = `rgb(255,255,${v})`; g.fillRect(P(x0 + 0.03), Q(z0 + 0.03), (x1 - x0 - 0.06) * ppm, (z1 - z0 - 0.06) * ppm); }
  const edge = (x0, y0, x1, y1, w0, w1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgb(205,255,150)'); gr.addColorStop(1, 'rgb(255,255,255)'); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), w0, w1); };
  const e = 0.6 * ppm; edge(0, 0, 0, e, W, e); edge(0, H, 0, H - e, W, -e); edge(0, 0, e, 0, e, H); edge(W, 0, W - e, 0, -e, H);
  g.globalCompositeOperation = 'source-over';
}
