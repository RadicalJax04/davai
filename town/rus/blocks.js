// Panel blocks instead of American houses, flats on top of the shops, and gold domes for the church.
import * as THREE from 'three';
import * as L from '../town/src/layout.js';
import { onFace, faceWall, flatRoof } from '../town/src/buildings.js';
import { rnd, srand } from '../town/src/textures.js';
const g = L.GROUND; const F = 2.8; const BALC = [0x7d8f9c, 0x9a6b4f, 0x6f7f5c, 0xb8a06a, 0x8a4a44, 0x5f7a8c];
const glass = () => ((0x10 + Math.floor(rnd() * 0x20)) << 16) | 0x2329; // the red part is this window's own number: it decides if somebody is home
/** walls, windows and balconies of a block over a rectangle, from y0 up */
export function block(kit, R, y0, floors, o = {}) {
  const [x0, z0, x1, z1] = R; const top = y0 + floors * F; const wall = o.wall || 'ruPanel';
  for (const f of ['n', 's', 'e', 'w']) {
    faceWall(kit, wall, 0xffffff, R, f, y0, top, []); const along = f === 'n' || f === 's'; const a0 = along ? x0 : z0; const len = (along ? x1 : z1) - a0; const n = Math.max(2, Math.round(len / F)); const p = len / n; const side = !(o.fronts || ['n', 's']).includes(f);
    for (let k = 0; k < floors; k++) for (let i = 0; i < n; i++) {
      if (side && (i + 1) % 3) continue; const a = a0 + p * (i + 0.5); const y = y0 + k * F + 1.55; const stairs = !side && o.stairs !== undefined && f === (o.front || 's') && i === o.stairs;
      const w = stairs ? 1.0 : 1.35; const h = stairs ? 0.9 : 1.4; onFace(kit, 'trim', 0xe9e8e2, R, f, a, y, w + 0.16, h + 0.16, 0.02, 0.06); onFace(kit, 'houseWin', glass(), R, f, a, y, w, h, 0.06, 0.03); if (stairs) continue;
      onFace(kit, 'trim', 0xe9e8e2, R, f, a + 0.18, y, 0.07, h, 0.075, 0.03); onFace(kit, 'snow', 0xffffff, R, f, a, y - h / 2 - 0.06, w + 0.2, 0.05, 0.12, 0.22);
      const balcony = !side && (i % 5 === 1 || i % 5 === 3) && (k > 0 || y0 > 1); if (!balcony) { if (rnd() < 0.09) { onFace(kit, 'metal', 0xe4e6e6, R, f, a + 0.95, y - 0.3, 0.75, 0.5, 0.2, 0.32); } continue; }
      const c = BALC[Math.floor(rnd() * BALC.length)]; const bw = Math.min(p - 0.1, 2.7); onFace(kit, 'concrete', 0xb9b6ae, R, f, a, y - 1.45, bw, 0.14, 0.5, 1.0); onFace(kit, 'shutterPaint', c, R, f, a, y - 0.88, bw, 1.0, 0.98, 0.05);
      onFace(kit, 'snow', 0xffffff, R, f, a, y - 0.35, bw, 0.05, 0.98, 0.1); if (rnd() < 0.6) { onFace(kit, 'houseWin', glass(), R, f, a, y + 0.3, bw - 0.1, 1.25, 0.96, 0.03); for (const q of [-0.5, -0.17, 0.17, 0.5]) onFace(kit, 'trim', 0xe9e8e2, R, f, a + q * (bw - 0.08), y + 0.3, 0.06, 1.3, 0.97, 0.06); onFace(kit, 'concrete', 0xb9b6ae, R, f, a, y + 0.99, bw, 0.08, 0.5, 1.0); onFace(kit, 'snow', 0xffffff, R, f, a, y + 1.06, bw, 0.06, 0.5, 1.0); }
    }
  }
  flatRoof(kit, R, top - g, 0.7, 0xb5b3ac, 'concrete'); const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; kit.boxOn('ruPanel', 3.2, 2.2, 3, cx, top, cz, { col: 0xd8d6d0 }); kit.box('snow', 3.3, 0.12, 3.1, cx, top + 2.26, cz, { col: 0xffffff });
  for (const d of [-3.5, 3.5]) { kit.box('metal', 0.05, 2.6, 0.05, cx + d, top + 1.3, cz, { col: 0x54585b }); for (const q of [1.8, 2.2, 2.5]) kit.box('metal', 1.1, 0.03, 0.03, cx + d, top + q, cz, { col: 0x54585b }); }
}
export function houseTypes(makeKit) {
  return [5, 9, 5].map((floors, t) => {
    srand(311 + t * 77); const kit = makeKit(); const W = L.HOUSE.w; const D = L.HOUSE.d; const R = [-W / 2, -D / 2, W / 2, D / 2]; block(kit, R, g + 0.5, floors, { stairs: 2, wall: t === 2 ? 'brick' : 'ruPanel' });
    kit.box('concrete', W + 0.15, 0.8, D + 0.15, 0, g + 0.2, 0, { col: 0x7f7c76 });
    kit.box('trim', 1.5, 2.2, 0.08, 0, g + 1.3, D / 2 + 0.05, { col: [0x5b3226, 0x3e4a52, 0x4a3b2a][t] }); kit.box('concrete', 2.8, 0.14, 1.6, 0, g + 2.75, D / 2 + 0.8, { col: 0xb3b0a8 }); kit.box('snow', 2.8, 0.1, 1.6, 0, g + 2.87, D / 2 + 0.8, { col: 0xffffff }); kit.box('concrete', 2.6, 0.3, 1.6, 0, g + 0.1, D / 2 + 0.8, { col: 0x9b988f });
    onFace(kit, 'lampGlow', 0xffe2b0, R, 's', 0, g + 2.55, 0.3, 0.14, 0.1, 0.12); for (const s of [-1, 1]) { kit.box('wood', 0.4, 0.07, 1.5, s * 2.1, g + 0.5, D / 2 + 1.0, { col: 0x3f6b4a }); kit.box('concrete', 0.35, 0.45, 0.12, s * 2.1, g + 0.22, D / 2 + 0.5, { col: 0x9b988f }); kit.box('concrete', 0.35, 0.45, 0.12, s * 2.1, g + 0.22, D / 2 + 1.5, { col: 0x9b988f }); }
    return { kit, chimney: [0, g + floors * F + 3, 0], h: floors * F };
  });
}
/** the flats above the shops; their windows light up with the shop windows' own switch */
export function overShops(kit) { for (const o of L.OVER) { const b = L.BUILDINGS.find((x) => x.id === o.id); srand(900 + b.rect[0] + b.rect[1]); const swap = { box: (m, ...a) => kit.box(m === 'houseWin' ? 'overWin' : m, ...a), boxOn: (m, ...a) => kit.boxOn(m === 'houseWin' ? 'overWin' : m, ...a) }; block(swap, b.rect, g + b.h + (b.kind === 'hardware' ? 1.7 : 0.75), o.floors, { fronts: b.door.face === 'e' || b.door.face === 'w' ? ['e', 'w'] : ['n', 's'], front: b.door.face }); } }
export function onion(kit, x, y, z, r) {
  kit.cyl('trim', r * 0.55, r * 1.5, x, y + r * 0.75, z, { col: 0xf4f1ea, seg: 16 }); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; kit.box('trim', r * 0.16, r * 0.8, r * 0.16, x + Math.cos(a) * r * 0.54, y + r * 0.8, z + Math.sin(a) * r * 0.54, { col: 0x2b3440, ry: -a }); }
  const pts = [[0.56, 0], [0.62, 0.08], [0.86, 0.35], [1, 0.72], [0.96, 1.05], [0.78, 1.4], [0.5, 1.75], [0.24, 2.1], [0.09, 2.45], [0.03, 2.8]].map(([a, b]) => new THREE.Vector2(a * r, b * r)); const curve = new THREE.SplineCurve(pts).getPoints(26);
  const Y = y + r * 1.5; kit.geo('gold', new THREE.LatheGeometry(curve, 28), { x, y: Y, z, col: 0xffffff, ao: false }); const c = Y + r * 2.8; const u = Math.max(0.5, r * 0.5); kit.box('gold', u * 0.1, u * 2, u * 0.1, x, c + u * 0.9, z, { col: 0xffffff }); kit.box('gold', u * 0.95, u * 0.1, u * 0.1, x, c + u * 1.25, z, { col: 0xffffff }); kit.box('gold', u * 0.5, u * 0.09, u * 0.09, x, c + u * 1.6, z, { col: 0xffffff }); kit.box('gold', u * 0.65, u * 0.09, u * 0.09, x, c + u * 0.6, z, { col: 0xffffff, rz: 0.4 });
}
