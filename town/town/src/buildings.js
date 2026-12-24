// Business shells (enterable: door opening + empty floor + interior lining for the places module), houses (instanced),
// the church, the gas station, the grain elevator, signs. Everything static goes into the Kit (merged per material).
import * as THREE from 'three';
import * as L from './layout.js';
import { rnd, srand } from './textures.js';
import { onion } from '../../rus/blocks.js';
export { onFace, faceWall, flatRoof };

const g = L.GROUND; const PI = Math.PI; const T = 0.3;
const FACE_N = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

// a straight wall along one face of rect, with holes [{a0, a1, y0, y1}] (a = coordinate along the face)
function faceWall(kit, mat, col, rect, face, y0, y1, holes = [], t = T) {
  const [x0, z0, x1, z1] = rect; const alongX = face === 'n' || face === 's';
  const A0 = alongX ? x0 : z0; const A1 = alongX ? x1 : z1; const fixed = face === 'n' ? z0 + t / 2 : face === 's' ? z1 - t / 2 : face === 'e' ? x1 - t / 2 : x0 + t / 2;
  const put = (a0, a1, b0, b1) => { if (a1 - a0 < 0.01 || b1 - b0 < 0.01) return; const c = (a0 + a1) / 2; const yc = (b0 + b1) / 2;
    if (alongX) kit.box(mat, a1 - a0, b1 - b0, t, c, yc, fixed, { col, ao: false }); else kit.box(mat, t, b1 - b0, a1 - a0, fixed, yc, c, { col, ao: false }); };
  const hs = [...holes].sort((p, q) => p.a0 - q.a0); let a = A0;
  for (const h of hs) { put(a, h.a0, y0, y1); put(h.a0, h.a1, y0, h.y0); put(h.a0, h.a1, h.y1, y1); a = h.a1; }
  put(a, A1, y0, y1);
}
// something flat on the outside of a face: offset outward by d; w x h centred at (a, y)
function onFace(kit, mat, col, rect, face, a, y, w, h, d = 0.05, depth = 0.06, o = {}) {
  const [x0, z0, x1, z1] = rect; const [nx, nz] = FACE_N[face];
  const x = face === 'e' ? x1 + d : face === 'w' ? x0 - d : a; const z = face === 's' ? z1 + d : face === 'n' ? z0 - d : a;
  if (face === 'n' || face === 's') kit.box(mat, w, h, depth, x, y, z, { col, ao: false, ...o }); else kit.box(mat, depth, h, w, x, y, z, { col, ao: false, ...o });
  return { x, z, nx, nz };
}
// a sign quad from the atlas, facing outward from a face
function signOn(kit, mat, slot, rect, face, a, y, w, h, d = 0.12) {
  const geo = new THREE.PlaneGeometry(w, h); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? slot.u1 : slot.u0, uv.getY(i) ? slot.v1 : slot.v0);
  const [x0, z0, x1, z1] = rect; const ry = { s: 0, n: PI, e: PI / 2, w: -PI / 2 }[face];
  const x = face === 'e' ? x1 + d : face === 'w' ? x0 - d : a; const z = face === 's' ? z1 + d : face === 'n' ? z0 - d : a;
  kit.geo(mat, geo, { x, y, z, ry, ao: false });
}
export function signQuad(kit, mat, slot, x, y, z, ry, w, h, rz = 0) {
  const geo = new THREE.PlaneGeometry(w, h); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? slot.u1 : slot.u0, uv.getY(i) ? slot.v1 : slot.v0);
  kit.geo(mat, geo, { x, y, z, ry, rz, order: 'YXZ', ao: false });
}
// triangular gable end (wall material) between y0 and the ridge, along the face
function gableEnd(kit, mat, col, rect, face, y0, rise, inset = 0) {
  const [x0, z0, x1, z1] = rect; const alongX = face === 'n' || face === 's'; const A0 = (alongX ? x0 : z0) + inset; const A1 = (alongX ? x1 : z1) - inset; const am = (A0 + A1) / 2;
  const fixed = face === 'n' ? z0 + T / 2 : face === 's' ? z1 - T / 2 : face === 'e' ? x1 - T / 2 : x0 + T / 2;
  const s = new THREE.Shape(); s.moveTo(A0 - am, 0); s.lineTo(A1 - am, 0); s.lineTo(0, rise); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }); geo.translate(0, 0, -T / 2);
  if (alongX) kit.geo(mat, geo, { x: am, y: y0, z: fixed, col, ao: false }); else kit.geo(mat, geo, { x: fixed, y: y0, z: am, ry: PI / 2, col, ao: false });
}
// gable roof over rect, ridge along 'x' or 'z'. roof panels = roof material (snowy), overhang o
function gableRoof(kit, rect, y0, rise, ridge, o = 0.4, roofMat = 'roof', thick = 0.16) {
  const [x0, z0, x1, z1] = rect; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
  const span = (ridge === 'x' ? z1 - z0 : x1 - x0) / 2 + o; const len = (ridge === 'x' ? x1 - x0 : z1 - z0) + 2 * o; const slope = Math.atan2(rise, span - o); const sl = span / Math.cos(slope);
  for (const s of [-1, 1]) {
    if (ridge === 'x') kit.box(roofMat, len, thick, sl, cx, y0 + rise / 2 - (o * Math.tan(slope)) / 2 + thick / 2, cz + s * (sl / 2) * Math.cos(slope), { rx: s * slope, col: 0xffffff, ao: false });
    else kit.box(roofMat, sl, thick, len, cx + s * (sl / 2) * Math.cos(slope), y0 + rise / 2 - (o * Math.tan(slope)) / 2 + thick / 2, cz, { rz: -s * slope, col: 0xffffff, ao: false });
  }
  if (ridge === 'x') kit.box('trim', len, 0.12, 0.2, cx, y0 + rise + 0.1, cz, { col: 0x3c3a38 }); else kit.box('trim', 0.2, 0.12, len, cx, y0 + rise + 0.1, cz, { col: 0x3c3a38 });
}
function flatRoof(kit, rect, h, parapet = 0.6, col = 0x8a857e, mat = 'concrete') {
  const [x0, z0, x1, z1] = rect; const w = x1 - x0; const d = z1 - z0; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
  kit.box('trim', w - 0.1, 0.3, d - 0.1, cx, g + h + 0.15, cz, { col: 0x4b4a48 });
  for (const [ww, dd, x, z] of [[w + 0.1, 0.3, cx, z0 + 0.1], [w + 0.1, 0.3, cx, z1 - 0.1], [0.3, d, x0 + 0.1, cz], [0.3, d, x1 - 0.1, cz]]) kit.box(mat, ww, parapet, dd, x, g + h + parapet / 2, z, { col, ao: false });
  kit.box('snow', w - 0.7, 0.14, d - 0.7, cx, g + h + 0.37, cz, { col: 0xffffff, ao: false }); // snow on the roof
  for (const [ww, dd, x, z] of [[w + 0.1, 0.3, cx, z0 + 0.1], [w + 0.1, 0.3, cx, z1 - 0.1], [0.3, d, x0 + 0.1, cz], [0.3, d, x1 - 0.1, cz]]) kit.box('snow', ww, 0.06, dd, x, g + h + parapet + 0.03, z, { col: 0xffffff, ao: false });
}
function rooftopUnit(kit, x, z, y) { kit.boxOn('metal', 2.2, 1.1, 1.4, x, y, z, { col: 0x9aa0a3 }); kit.box('snow', 2.25, 0.1, 1.45, x, y + 1.15, z, { col: 0xffffff }); }

// windows along a face: n windows of w x h with sills, skipping around [skipA0, skipA1]
function windowRow(kit, rect, face, sill, w, h, n, skip = null, frameCol = 0xe8e4dc) {
  const [x0, z0, x1, z1] = rect; const alongX = face === 'n' || face === 's'; const A0 = alongX ? x0 : z0; const A1 = alongX ? x1 : z1; const len = A1 - A0;
  for (let i = 0; i < n; i++) { const a = A0 + (len * (i + 0.5)) / n; if (skip && a + w / 2 > skip[0] && a - w / 2 < skip[1]) continue;
    onFace(kit, 'trim', frameCol, rect, face, a, g + sill + h / 2, w + 0.16, h + 0.16, 0.03, 0.06);
    onFace(kit, 'winGlow', 0x20262c, rect, face, a, g + sill + h / 2, w, h, 0.07, 0.03);
    onFace(kit, 'trim', frameCol, rect, face, a, g + sill - 0.05, w + 0.3, 0.08, 0.1, 0.18); }
}

// ---------------- businesses ----------------
const STYLE = {
  diner: { wall: 'panelWall', col: 0xd9d4c6, base: 0x8a2a24, roof: 'flat' }, store: { wall: 'block', col: 0xcfc8ba, roof: 'flat' },
  bank: { wall: 'brick', col: 0xb2715a, roof: 'flat' }, brick: { wall: 'brick', col: 0xa65f49, roof: 'flat' }, brick2: { wall: 'brick', col: 0x9c6650, roof: 'flat' },
  bar: { wall: 'brick', col: 0x8a5a48, roof: 'flat' }, church: { wall: 'siding', col: 0xf2efe8, roof: 'gable' },
  steelbldg: { wall: 'panelWall', col: 0xb9c0c3, roof: 'metal' }, tin: { wall: 'tin', col: 0xa8a39a, roof: 'metal' },
};
export function business(kit, b, atlas, out) {
  const st = STYLE[b.style]; const R = b.rect; const [x0, z0, x1, z1] = R; const h = b.h; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
  const door = L.doorPoint(R, b.door.face, b.door.at); const dw = b.door.w; const dh = 2.3;
  for (const face of ['n', 's', 'e', 'w']) {
    const holes = []; if (face === b.door.face) holes.push({ a0: b.door.at - dw / 2, a1: b.door.at + dw / 2, y0: g - 1, y1: g + dh });
    for (const r of b.rollups || []) if (r.face === face) holes.push({ a0: r.at - r.w / 2, a1: r.at + r.w / 2, y0: g - 1, y1: g + r.h });
    faceWall(kit, st.wall, st.col, R, face, g - 0.2, g + h, holes);
    // interior lining (lit by the interior material, not the sun) - the places module dresses it
    const inR = [x0 + T, z0 + T, x1 - T, z1 - T]; faceWall(kit, 'interior', 0xd8d2c4, inR, face, g + 0.05, g + h - 0.05, holes.map((q) => ({ ...q })), 0.04);
  }
  kit.box('interiorFloor', x1 - x0 - 2 * T, 0.1, z1 - z0 - 2 * T, cx, g + 0.01, cz, { col: b.kind === 'industrial' || b.kind === 'grain' ? 0x8d8c88 : 0xa89c88 });
  kit.box('interior', x1 - x0 - 2 * T, 0.05, z1 - z0 - 2 * T, cx, g + h - 0.03, cz, { col: 0xe4e2dc });
  // door frame + canopy light over it
  const dl = door.yaw; const fx = -Math.sin(dl); const fz = -Math.cos(dl);
  onFace(kit, 'trim', 0x2d2f31, R, b.door.face, b.door.at, g + dh + 0.08, dw + 0.25, 0.16, 0.02, 0.36);
  onFace(kit, 'lampGlow', 0xffe2b0, R, b.door.face, b.door.at, g + dh + 0.45, 0.35, 0.18, 0.12, 0.12);
  out.doors.push({ id: b.id, x: door.x, z: door.z, yaw: door.yaw, w: dw, h: dh, face: b.door.face, glass: b.kind !== 'industrial' && b.kind !== 'grain' });
  // windows
  const df = b.door.face; const skip = [b.door.at - dw / 2 - 0.6, b.door.at + dw / 2 + 0.6]; const len = (f) => (f === 'n' || f === 's' ? x1 - x0 : z1 - z0);
  if (b.kind === 'industrial' || b.kind === 'grain') { for (const da of [-2.0, 2.0]) { const a = b.door.at + da; if ((b.rollups || []).some((r) => Math.abs(r.at - a) < r.w / 2 + 1)) continue;
      onFace(kit, 'trim', 0x55595c, R, df, a, g + 1.6, 1.3, 1.1, 0.03, 0.06); onFace(kit, 'winGlow', 0x20262c, R, df, a, g + 1.6, 1.1, 0.9, 0.07, 0.03); } }
  else if (b.kind === 'church') { for (const f of ['e', 'w']) windowRow(kit, R, f, 1.2, 1.0, 3.0, 4, null, 0xf4f2ec); }
  else { windowRow(kit, R, df, 0.55, 2.2, 1.9, Math.max(2, Math.floor(len(df) / 3.2)), skip, b.kind === 'diner' ? 0xc8ccd0 : 0x3a3a3a);
    for (const f of ['n', 's', 'e', 'w']) if (f !== df && !(b.kind === 'gas' && f !== 'e') && len(f) > 8) windowRow(kit, R, f, 1.1, 1.3, 1.2, Math.floor(len(f) / 5), null, 0x3a3a3a); }
  if (st.base) for (const f of ['n', 's', 'e', 'w']) { const holes = f === df ? [{ a0: skip[0] + 0.4, a1: skip[1] - 0.4 }] : []; const A0 = f === 'n' || f === 's' ? x0 : z0; const A1 = f === 'n' || f === 's' ? x1 : z1; let a = A0;
    for (const hh of [...holes, { a0: A1, a1: A1 }]) { if (hh.a0 - a > 0.1) onFace(kit, 'trim', st.base, R, f, (a + hh.a0) / 2, g + 0.25, hh.a0 - a, 0.5, 0.04, 0.08); a = hh.a1; } }
  if (b.kind === 'diner') for (const f of ['n', 's', 'e', 'w']) { const A0 = f === 'n' || f === 's' ? x0 : z0; const A1 = f === 'n' || f === 's' ? x1 : z1; onFace(kit, 'metal', 0xc9ced2, R, f, (A0 + A1) / 2, g + h - 0.45, A1 - A0 + 0.2, 0.5, 0.06, 0.1); }
  // roof
  if (st.roof === 'flat') { flatRoof(kit, R, h, b.kind === 'hardware' ? 1.6 : 0.6, b.style.startsWith('brick') || b.kind === 'bank' ? st.col : 0x8a857e, b.style.startsWith('brick') || b.kind === 'bank' ? 'brick' : 'concrete');
    rooftopUnit(kit, cx + (x1 - x0) * 0.2, cz, g + h + 0.3); if (x1 - x0 > 16) rooftopUnit(kit, cx - (x1 - x0) * 0.22, cz + 2, g + h + 0.3); }
  else { const ridge = (x1 - x0) > (z1 - z0) ? 'x' : 'z'; const span = ridge === 'x' ? z1 - z0 : x1 - x0; const rise = b.kind === 'church' ? span * 0.6 : st.roof === 'metal' ? span * 0.12 : span * 0.3;
    gableRoof(kit, R, g + h, rise, ridge, 0.45, st.roof === 'metal' ? 'roofMetal' : 'roof');
    for (const f of ridge === 'x' ? ['e', 'w'] : ['n', 's']) gableEnd(kit, st.wall, st.col, R, f, g + h, rise, 0); }
  // gutters/downspouts on the corners
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) kit.box('metal', 0.1, h, 0.1, x + (x === x0 ? -0.06 : 0.06), g + h / 2, z + (z === z0 ? -0.06 : 0.06), { col: 0x8e9294 });
  // the sign
  const lit = ['diner', 'gas', 'bar', 'hardware', 'bank', 'gym', 'food'].includes(b.kind);
  const slot = atlas.slots['sign_' + b.id]; const ratio = slot.w / slot.h; const sw = Math.min(len(df) - 1.0, b.sign.length * 0.62 + 1, 1.3 * ratio); const sh = sw / ratio;
  const sy = b.kind === 'hardware' ? g + h + 0.75 : g + h - sh / 2 - 0.2;
  if (b.kind !== 'church' && b.kind !== 'gas') signOn(kit, lit ? 'signLit' : 'signPaint', slot, R, df, b.kind === 'industrial' || b.kind === 'grain' ? (b.door.at + (b.rollups?.[0]?.at ?? b.door.at)) / 2 : (df === 'n' || df === 's' ? cx : cz), sy, sw, sh);
  // roll-up doors (closed) + bollards
  for (const r of b.rollups || []) { onFace(kit, 'shutter', 0xb9bcbd, R, r.face, r.at, g + r.h / 2, r.w, r.h, -0.05, 0.08); for (const s of [-1, 1]) onFace(kit, 'paint', 0xe8b511, R, r.face, r.at + s * (r.w / 2 + 0.4), g + 0.6, 0.2, 1.2, 0.5, 0.2); }
  out.lit.push({ id: b.id, kind: b.kind, rect: R, hours: b.hours, lit });
  // colliders: walls with the door gap (+ the closed door leaf is added by the door system)
  out.colliders.push(...wallColliders(R, b.door, h));
  out.zones.push({ id: b.id, name: b.name, rect: { x0, z0, x1, z1 }, indoor: true });
}
export function wallColliders(R, door, h) {
  const [x0, z0, x1, z1] = R; const c = [];
  for (const face of ['n', 's', 'e', 'w']) { const alongX = face === 'n' || face === 's'; const A0 = alongX ? x0 : z0; const A1 = alongX ? x1 : z1; const f = face === 'n' ? z0 : face === 's' ? z1 : face === 'e' ? x1 : x0;
    const segs = face === door.face ? [[A0, door.at - door.w / 2], [door.at + door.w / 2, A1]] : [[A0, A1]];
    for (const [a, b] of segs) c.push(alongX ? [a, f - 0.15, b, f + 0.15, h] : [f - 0.15, a, f + 0.15, b, h]); }
  return c;
}

// ---------------- the church ----------------
export function churchExtras(kit, b, atlas) {
  const [x0, z0, x1, z1] = b.rect; const cx = (x0 + x1) / 2; const h = b.h;
  // steeple at the south (street) end: tower, belfry, spire, cross
  const tw = 4.2; const tz = z1 + 1.6; kit.boxOn('siding', tw, h + 4.5, tw, cx, g, tz, { col: 0xf2efe8 });
  kit.box('trim', tw + 0.3, 0.3, tw + 0.3, cx, g + h + 4.6, tz, { col: 0xe9e6de });
  for (const s of [-1, 1]) { kit.box('trim', 0.25, 2.6, tw + 0.1, cx + s * (tw / 2 - 0.4), g + h + 6.1, tz, { col: 0xf2efe8 }); kit.box('trim', tw + 0.1, 2.6, 0.25, cx, g + h + 6.1, tz + s * (tw / 2 - 0.4), { col: 0xf2efe8 }); }
  kit.box('trim', tw - 0.6, 2.4, tw - 0.6, cx, g + h + 6.1, tz, { col: 0x26292c });
  kit.box('trim', tw + 0.4, 0.3, tw + 0.4, cx, g + h + 7.5, tz, { col: 0xe9e6de });
  onion(kit, cx, g + h + 7.6, tz, 2.3); for (const [dx, dz] of [[-5, -4], [5, -4], [-5, -13], [5, -13]]) { kit.cyl('trim', 0.66, 5, cx + dx * 0.72, g + h + 2.6, tz + dz, { col: 0xf4f1ea, seg: 16 }); onion(kit, cx + dx * 0.72, g + h + 5, tz + dz, 1.2); } onion(kit, cx, g + h + 6, tz - 9, 2.0);
  // double door in the tower front + steps + a lawn sign
  kit.box('trim', 2.0, 2.6, 0.12, cx, g + 1.3, tz + tw / 2 + 0.04, { col: 0x5b2e22 }); kit.box('concrete', 3.6, 0.3, 1.6, cx, g + 0.12, tz + tw / 2 + 0.8, { col: 0xc0bbb3 });
  kit.box('trim', 0.12, 2.8, 0.12, cx - 1.1, g + 1.4, tz + tw / 2 + 0.06, { col: 0xf2efe8 }); kit.box('trim', 0.12, 2.8, 0.12, cx + 1.1, g + 1.4, tz + tw / 2 + 0.06, { col: 0xf2efe8 });
  const s = atlas.slots['sign_' + b.id]; const sx = cx + 6; const sz = -116.8 + 1.2;
  kit.boxOn('brick', 3.4, 0.6, 0.5, sx, g, sz, { col: 0xa65f49 }); kit.box('trim', 3.2, 1.6, 0.18, sx, g + 1.4, sz, { col: 0x2a2a28 }); signQuad(kit, 'signPaint', s, sx, g + 1.4, sz + 0.1, 0, 3.0, 1.4);
  kit.box('snow', 3.4, 0.08, 0.5, sx, g + 2.25, sz, { col: 0xffffff });
}

// ---------------- gas station canopy, pumps, price sign ----------------
export function gasExtras(kit, b, atlas, out) {
  const c = b.canopy; const y = g + c.h;
  kit.box('metal', c.w, 0.25, c.d, c.x, y + 0.1, c.z, { col: 0xd8dadb }); kit.box('snow', c.w - 0.3, 0.12, c.d - 0.3, c.x, y + 0.88, c.z, { col: 0xffffff });
  for (const [w, d, dx, dz] of [[c.w + 0.1, 0.12, 0, -c.d / 2], [c.w + 0.1, 0.12, 0, c.d / 2], [0.12, c.d, -c.w / 2, 0], [0.12, c.d, c.w / 2, 0]]) kit.box('signLitPlain', w, 0.8, d, c.x + dx, y + 0.5, c.z + dz, { col: 0xb8242a });
  const slot = atlas.slots['sign_' + b.id]; for (const [ry, dz] of [[0, c.d / 2 + 0.08], [PI, -c.d / 2 - 0.08]]) signQuad(kit, 'signLit', slot, c.x, y + 0.5, c.z + dz, ry, 5.0, 0.72);
  signQuad(kit, 'signLit', slot, c.x + c.w / 2 + 0.08, y + 0.5, c.z, PI / 2, 5.0, 0.72);
  for (const ix of [-3.5, 3.5]) { kit.box('concrete', 1.2, 0.2, 5.0, c.x + ix, g + 0.1, c.z, { col: 0xbdb8ae });
    kit.cyl('metal', 0.25, c.h, c.x + ix, g + c.h / 2, c.z - 2.2, { col: 0xd8dadb, seg: 10 });
    for (const pz of [-0.9, 0.9]) { kit.boxOn('paint', 0.9, 1.75, 0.55, c.x + ix, g + 0.2, c.z + pz, { col: 0xe8e8e4 }); kit.box('paint', 0.92, 0.3, 0.57, c.x + ix, g + 1.85, c.z + pz, { col: 0xb8242a });
      kit.box('winGlow', 0.4, 0.3, 0.58, c.x + ix, g + 1.4, c.z + pz, { col: 0x1d2a33 }); out.colliders.push([c.x + ix - 0.5, c.z + pz - 0.35, c.x + ix + 0.5, c.z + pz + 0.35, 2]); }
    out.colliders.push([c.x + ix - 0.3, c.z - 2.5, c.x + ix + 0.3, c.z - 1.9, c.h]); }
  out.canopyLights.push({ x: c.x, z: c.z, w: c.w, d: c.d, y });
  // canopy underside light panels
  for (const ix of [-5, 0, 5]) for (const iz of [-2.5, 2.5]) kit.box('lampGlow', 1.4, 0.04, 0.5, c.x + ix, y - 0.03, c.z + iz, { col: 0xfff2dc });
  // price pylon at the corner
  const px = 121; const pz = -42; kit.boxOn('brick', 1.6, 1.0, 1.0, px, g, pz, { col: 0x8f5643 }); kit.box('metal', 0.3, 6.0, 0.3, px, g + 3.5, pz, { col: 0x5a5f63 });
  const ps = atlas.slots.price; for (const ry of [PI / 2, -PI / 2]) signQuad(kit, 'signLit', ps, px + (ry > 0 ? 0.2 : -0.2), g + 5.4, pz, ry, 2.6, 2.6);
  kit.box('paint', 0.36, 2.8, 2.8, px, g + 5.4, pz, { col: 0x1a1a1a }); out.colliders.push([px - 0.8, pz - 0.5, px + 0.8, pz + 0.5, 7]);
  // ice chest + propane cage by the door
  kit.boxOn('paint', 1.6, 1.1, 0.8, 140.5, g, -59.3, { col: 0xeef2f4 }); kit.boxOn('paint', 1.4, 1.6, 0.9, 143.8, g, -59.3, { col: 0x9da6ab });
  out.colliders.push([139.7, -59.8, 144.6, -58.8, 1.6]);
}

// ---------------- the grain elevator ----------------
export function elevator(kit, atlas, out) {
  const E = L.ELEVATOR;
  for (const [x, z] of E.silos) { kit.cyl('concrete', E.siloR, E.siloH, x, g + E.siloH / 2, z, { col: 0xc4bdb0, seg: 28 }); kit.cyl('snow', E.siloR - 0.05, 0.15, x, g + E.siloH + 0.05, z, { col: 0xffffff, seg: 28 }); out.colliders.push([x - E.siloR * 0.85, z - E.siloR * 0.85, x + E.siloR * 0.85, z + E.siloR * 0.85, E.siloH]); }
  kit.boxOn('concrete', 8 + 2 * E.siloR, 3.2, 8 + 2 * E.siloR, 84, g + E.siloH, 114, { col: 0xbdb6a9 }); kit.box('snow', 15.6, 0.12, 15.6, 84, g + E.siloH + 3.26, 114, { col: 0xffffff });
  const hh = E.headhouse; kit.boxOn('concrete', hh.w, hh.h, hh.d, hh.x, g, hh.z, { col: 0xc8c1b4 }); kit.box('snow', hh.w - 0.2, 0.12, hh.d - 0.2, hh.x, g + hh.h + 0.06, hh.z, { col: 0xffffff });
  kit.boxOn('tin', hh.w + 0.4, 4, hh.d + 0.4, hh.x, g + hh.h, hh.z, { col: 0x9d9a92 }); kit.box('snow', hh.w + 0.2, 0.12, hh.d + 0.2, hh.x, g + hh.h + 4.06, hh.z, { col: 0xffffff });
  out.colliders.push([hh.x - hh.w / 2, hh.z - hh.d / 2, hh.x + hh.w / 2, hh.z + hh.d / 2, hh.h]);
  const s = atlas.slots.sign_elevator; signQuad(kit, 'signPaint', s, hh.x, g + hh.h - 3, hh.z - hh.d / 2 - 0.05, PI, hh.w - 0.6, (hh.w - 0.6) / (s.w / s.h));
  // gallery from the headhouse to the bins, spouts down to the siding, the dump pit shed
  kit.box('tin', 22, 2.2, 2.4, 89, g + 24, 125, { col: 0x9d9a92, ry: 0 }); kit.box('snow', 22, 0.1, 2.5, 89, g + 25.15, 125, { col: 0xffffff });
  for (const [x, z, r, hgt] of E.bins) { kit.cyl('tin', r, hgt, x, g + hgt / 2, z, { col: 0xb8b8b2, seg: 24 }); kit.geo('roofMetal', new THREE.ConeGeometry(r + 0.3, 3.2, 24, 1), { x, y: g + hgt + 1.6, z, col: 0xffffff, ao: false }); out.colliders.push([x - r * 0.85, z - r * 0.85, x + r * 0.85, z + r * 0.85, hgt]); }
  for (const x of [90, 98]) { kit.cyl('metal', 0.18, 20, x, g + 15, 104, { col: 0x8a8e90, seg: 8, rx: 0.35 }); }
  kit.boxOn('tin', 12, 5.5, 8, 98, g, 125, { col: 0xa39f96 }); kit.box('snow', 12.4, 0.12, 8.4, 98, g + 5.56, 125, { col: 0xffffff }); out.colliders.push([92, 121, 104, 129, 5.5]);
  // ladder cage up the headhouse
  kit.box('metal', 0.6, hh.h - 2, 0.6, hh.x + hh.w / 2 + 0.35, g + hh.h / 2 + 1, hh.z, { col: 0x55595c });
  // truck scale by the office
  kit.box('concrete', 3.4, 0.2, 18, 70, g + 0.06, 130, { col: 0x9c978e });
}

// ---------------- houses (instanced) ----------------
// builds 3 house types into local space (front = +z, centred), returns {type: [{mat, geo}]} merged per material
export function houseTypes(makeKit) {
  const types = [];
  for (let t = 0; t < 3; t++) {
    const kit = makeKit(); const W = L.HOUSE.w; const D = L.HOUSE.d; const H = t === 2 ? 5.6 : L.HOUSE.h; const R = [-W / 2, -D / 2, W / 2, D / 2];
    const doorA = 1.5; const holes = { s: [{ a0: doorA - 0.48, a1: doorA + 0.48, y0: g - 1, y1: g + 2.1 }] };
    kit.box('concrete', W + 0.1, 0.6, D + 0.1, 0, g + 0.1, 0, { col: 0x8f8a82 }); // foundation
    for (const f of ['n', 's', 'e', 'w']) faceWall(kit, 'sidingTint', 0xffffff, R, f, g + 0.35, g + H, holes[f] || []);
    kit.box('trim', 0.96, 2.05, 0.06, doorA, g + 1.38, D / 2 + 0.02, { col: [0x6d2a22, 0x2e3b4c, 0x3e4a36][t] });
    onFace(kit, 'lampGlow', 0xffe2b0, R, 's', doorA + 0.8, g + 2.2, 0.16, 0.24, 0.08, 0.1);
    // windows: front (around the door), sides, back; second floor for type 2
    const win = (face, a, y, w = 0.95, h = 1.3) => { onFace(kit, 'trim', 0xf4f2ee, R, face, a, y, w + 0.18, h + 0.18, 0.03, 0.06); onFace(kit, 'houseWin', 0x1e2329, R, face, a, y, w, h, 0.07, 0.03);
      onFace(kit, 'shutterPaint', [0x2c3a2e, 0x1f2c3d, 0x3b2b27][t], R, face, a - w / 2 - 0.32, y, 0.38, h, 0.06, 0.04); onFace(kit, 'shutterPaint', [0x2c3a2e, 0x1f2c3d, 0x3b2b27][t], R, face, a + w / 2 + 0.32, y, 0.38, h, 0.06, 0.04); };
    for (const a of [-3.2, -1.2]) win('s', a, g + 1.6); if (t !== 1) win('s', 3.6, g + 1.6);
    for (const a of [-2, 2]) { win('e', a, g + 1.6); win('w', a, g + 1.6); win('n', a * 1.3, g + 1.6); }
    if (t === 2) for (const a of [-3, 0, 3]) win('s', a, g + 4.2, 0.9, 1.2);
    // porch: slab, posts, roof
    kit.box('concrete', 4.6, 0.25, 2.0, 0.6, g + 0.2, D / 2 + 1.0, { col: 0xb3ada3 });
    for (const x of [-1.5, 2.7]) kit.box('trim', 0.14, 2.4, 0.14, x, g + 1.45, D / 2 + 1.85, { col: 0xf4f2ee });
    kit.box('roof', 4.8, 0.12, 2.3, 0.6, g + 2.75, D / 2 + 1.05, { rx: -0.18, col: 0xffffff });
    // roof: type 0 = front gable (ridge along z), 1 = side gable low ranch (ridge along x) + garage, 2 = two-storey side gable
    const ridge = t === 0 ? 'z' : 'x'; const span = ridge === 'x' ? D : W; const rise = t === 1 ? span * 0.22 : span * 0.38;
    gableRoof(kit, R, g + H, rise, ridge, 0.45);
    for (const f of ridge === 'x' ? ['e', 'w'] : ['n', 's']) gableEnd(kit, 'sidingTint', 0xffffff, R, f, g + H, rise, 0);
    if (t === 1) { const GR = [W / 2, -D / 2 + 1, W / 2 + 4, D / 2]; for (const f of ['n', 'e']) faceWall(kit, 'sidingTint', 0xffffff, GR, f, g, g + 2.8, []); kit.box('shutter', 3.0, 2.3, 0.1, W / 2 + 2, g + 1.15, D / 2 + 0.02, { col: 0xe6e6e2 }); gableRoof(kit, GR, g + 2.8, 1.2, 'z', 0.3); gableEnd(kit, 'sidingTint', 0xffffff, GR, 's', g + 2.8, 1.2); gableEnd(kit, 'sidingTint', 0xffffff, GR, 'n', g + 2.8, 1.2); }
    // chimney (brick) through the roof
    const chx = t === 0 ? -W / 2 + 0.6 : -W / 2 + 1.6; const chz = t === 0 ? -1.5 : -0.4; kit.boxOn('brick', 0.9, H + rise + 1.4, 0.7, chx, g, chz, { col: 0x8e4f3c }); kit.box('snow', 0.95, 0.08, 0.75, chx, g + H + rise + 1.44, chz, { col: 0xffffff });
    types.push({ kit, chimney: [chx, g + H + rise + 1.5, chz], h: H + rise });
  }
  return types;
}
export function houseMatrix(h) { const ry = { s: 0, n: PI, e: PI / 2, w: -PI / 2 }[h.face]; return new THREE.Matrix4().makeRotationY(ry).setPosition(h.x, 0, h.z); }
export const SIDING_COLS = [0xffffff, 0xf2dfb8, 0xd8e4e8, 0xf0cdb8, 0xe6e2d2, 0xcfdccb, 0xffffff, 0xdcd6cc];
export function houseSchedule(i) { srand(9001 + i * 31); return { eveOff: 21.3 + rnd() * 2.6, mornOn: 5.0 + rnd() * 1.4, away: rnd() < 0.15, col: SIDING_COLS[Math.floor(rnd() * SIDING_COLS.length)], smoke: rnd() < 0 }; }
