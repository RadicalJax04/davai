// The yard between the coffee shop and the savings bank: garages, benches, chess, shawarma, the bus stop. Built into the town's own merged geometry.
import * as THREE from 'three';
import { signQuad } from '../town/src/buildings.js';
const g = -0.15; const PI = Math.PI;
export function G_signs(A) {
  A.sign('shaurma', 1024, 150, ['ШАУРМА'], { bg: '#ffd23f', fg: '#a8121f', border: '#a8121f', weight: 800 }); A.sign('stopRu', 640, 110, ['ОСТАНОВКА «ДВОР»'], { bg: '#ffd23f', fg: '#161616', border: '#161616' });
  A.sign('garage', 640, 110, ['НЕ СТАВИТЬ МАШИНЫ!'], { bg: '#5d6b62', fg: '#f2f0e8', border: false }); A.sign('ads', 400, 300, ['СДАМ КОМНАТУ', 'БЕЗ ЖИВОТНЫХ', 'И МЕДВЕДЕЙ', '8-900-555-01-48'], { bg: '#f4f3ec', fg: '#1a1a1a', fill: 0.86 });
}
export function yard(kit, atlas, out) {
  const S = atlas.slots; const solid = (x0, z0, x1, z1, h) => out.colliders.push([x0, z0, x1, z1, h]); const snow = (w, d, x, y, z, h = 0.07) => kit.box('snow', w, h, d, x, y, z, { col: 0xffffff });
  // tin garages along the bank's wall
  [[86, 0x54705f], [89.2, 0x7a4a3a], [92.4, 0x5b6578]].forEach(([x, c], i) => {
    kit.boxOn('tin', 3.05, 2.35, 4.4, x, g, -74.9, { col: c }); snow(3.2, 4.6, x, g + 2.4, -74.9, 0.12); for (const s of [-0.7, 0.7]) { kit.box('shutterPaint', 1.34, 2.0, 0.06, x + s, g + 1.08, -72.67, { col: c }); for (const y of [0.5, 1.65]) kit.box('metal', 1.2, 0.05, 0.04, x + s, g + y, -72.62, { col: 0x3c4144 }); }
    kit.box('metal', 0.18, 0.24, 0.08, x, g + 1.1, -72.6, { col: 0x24282b }); if (i === 1) signQuad(kit, 'signPaint', S.garage, x, g + 1.85, -72.6, 0, 2.2, 0.36); solid(x - 1.53, -77.1, x + 1.53, -72.65, g + 2.4);
  });
  // benches: painted slats on iron legs, trodden snow around them
  const bench = (x, z, col) => { for (let i = 0; i < 4; i++) kit.box('wood', 2.1, 0.045, 0.1, x, g + 0.45, z - 0.2 + i * 0.13, { col }); for (let i = 0; i < 3; i++) kit.box('wood', 2.1, 0.1, 0.04, x, g + 0.62 + i * 0.15, z + 0.28 + i * 0.03, { col }); for (const s of [-0.85, 0.85]) { kit.box('metal', 0.05, 0.45, 0.45, x + s, g + 0.22, z, { col: 0x24282b }); kit.box('metal', 0.05, 0.6, 0.05, x + s, g + 0.7, z + 0.33, { col: 0x24282b }); } snow(2.1, 0.06, x, g + 1.0, z + 0.36, 0.05); solid(x - 1.05, z - 0.2, x + 1.05, z + 0.38, g + 0.95); };
  bench(96.9, -61.75, 0x3f6b4a); bench(89.65, -61.25, 0x2f5f8a);
  // chess table and two stools
  kit.cyl('concrete', 0.12, 0.7, 93.5, g + 0.35, -65.1, { col: 0x9c998f }); kit.box('concrete', 0.95, 0.07, 0.95, 93.5, g + 0.73, -65.1, { col: 0xb3b0a6 }); solid(93.05, -65.55, 93.95, -64.65, g + 0.76);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) kit.box('trim', 0.085, 0.006, 0.085, 93.5 + (i - 3.5) * 0.09, g + 0.768, -65.1 + (j - 3.5) * 0.09, { col: 0x2b2018 });
  for (const [i, j, w] of [[0, 0, 0], [3, 0, 0], [4, 1, 0], [1, 2, 0], [6, 1, 0], [2, 5, 1], [4, 7, 1], [5, 6, 1], [3, 4, 1], [6, 6, 1], [7, 7, 1]]) { const h = 0.05 + ((i * 3 + j) % 4) * 0.014; const c = w ? 0xeadfc4 : 0x241a14; const x = 93.5 + (i - 3.5) * 0.09; const z = -65.1 + (j - 3.5) * 0.09; kit.cyl('trim', 0.022, 0.02, x, g + 0.78, z, { col: c, seg: 12 }); kit.cyl('trim', 0.012, h, x, g + 0.78 + h / 2, z, { col: c, seg: 10 }); kit.geo('trim', new THREE.SphereGeometry(0.017, 10, 8), { x, y: g + 0.79 + h, z, col: c }); }
  for (const z of [-64.05, -66.15]) { kit.cyl('concrete', 0.2, 0.44, 93.5, g + 0.22, z, { col: 0x9c998f }); solid(93.3, z - 0.2, 93.7, z + 0.2, g + 0.45); }
  // the shawarma stand
  const kx = 98.2; const kz = -74; kit.box('tin', 4, 2.7, 0.1, kx, g + 1.35, kz - 1.45, { col: 0xf0ede6 }); for (const s of [-1.95, 1.95]) kit.box('tin', 0.1, 2.7, 2.9, kx + s, g + 1.35, kz, { col: 0xf0ede6 }); kit.box('shutterPaint', 3.8, 1.02, 0.12, kx, g + 0.51, kz + 1.4, { col: 0xa8121f }); kit.box('metal', 4, 0.06, 0.6, kx, g + 1.06, kz + 1.35, { col: 0xc6cbce }); kit.box('interiorFloor', 3.9, 0.06, 2.9, kx, g + 0.03, kz, { col: 0x8d8c88 });
  kit.box('shutterPaint', 4.5, 0.16, 3.7, kx, g + 2.78, kz + 0.25, { col: 0xa8121f }); snow(4.5, 3.7, kx, g + 2.92, kz + 0.25, 0.12); kit.box('trim', 4.3, 0.62, 0.1, kx, g + 2.4, kz + 1.95, { col: 0x7d0a15 }); signQuad(kit, 'signLit', S.shaurma, kx, g + 2.4, kz + 2.01, 0, 4, 0.56);
  kit.box('lampGlow', 3, 0.05, 0.14, kx, g + 2.62, kz + 0.3, { col: 0xffe8c8 }); kit.boxOn('metal', 0.9, 0.95, 0.6, kx + 1.3, g, kz - 1.0, { col: 0xb9bec2 }); kit.cyl('metal', 0.015, 1.0, kx + 1.3, g + 1.45, kz - 1, { col: 0xd0d3d5, seg: 8 });
  for (let i = 0; i < 9; i++) kit.cyl('wood', 0.1 + Math.sin((i + 1) * 0.33) * 0.09, 0.075, kx + 1.3 + (i % 2) * 0.012, g + 1.04 + i * 0.078, kz - 1, { col: [0x9a5a30, 0x7d4322, 0xb06c3a][i % 3], seg: 14 }); kit.box('lampGlow', 0.06, 0.8, 0.45, kx + 1.72, g + 1.42, kz - 1, { col: 0xff7a3a });
  for (const [i, c] of [[0, 0xc0392b], [1, 0xf2efe4], [2, 0xd9a520]]) kit.cyl('paint', 0.035, 0.2, kx - 1.2 + i * 0.12, g + 1.19, kz + 1.35, { col: c, seg: 10 });
  solid(kx - 2, kz - 1.5, kx + 2, kz - 1.4, g + 2.7); solid(kx - 2, kz - 1.5, kx - 1.9, kz + 1.5, g + 2.7); solid(kx + 1.9, kz - 1.5, kx + 2, kz + 1.5, g + 2.7); solid(kx - 2, kz + 1.1, kx + 2, kz + 1.65, g + 1.1);
  // bus stop
  kit.box('metal', 0.06, 2.4, 4, 100.55, g + 1.2, -99, { col: 0x3f6f8f }); for (const z of [-101, -97]) kit.box('metal', 1.3, 2.4, 0.06, 101.2, g + 1.2, z, { col: 0x3f6f8f }); kit.box('metal', 1.7, 0.08, 4.3, 101.3, g + 2.45, -99, { col: 0x2f4a5c }); snow(1.7, 4.3, 101.3, g + 2.54, -99, 0.1); for (let i = 0; i < 3; i++) kit.box('wood', 0.11, 0.05, 2.6, 100.8 + i * 0.14, g + 0.46, -99, { col: 0x7b4a28 });
  for (const z of [-100, -98]) kit.box('metal', 0.3, 0.44, 0.05, 100.95, g + 0.22, z, { col: 0x24282b }); signQuad(kit, 'signPaint', S.stopRu, 102.18, g + 2.75, -99, PI / 2, 2.9, 0.5); kit.box('metal', 0.05, 0.5, 2.9, 102.14, g + 2.75, -99, { col: 0x24282b }); signQuad(kit, 'signPaint', S.ads, 100.6, g + 1.5, -98.2, PI / 2, 0.8, 0.6); solid(100.5, -101.05, 100.62, -96.95, g + 2.4); solid(100.5, -101.05, 101.85, -100.95, g + 2.4); solid(100.5, -97.05, 101.85, -96.95, g + 2.4); solid(100.7, -100.3, 101.2, -97.7, g + 0.46);
  // the plank with the bottles, a carpet on its beating rail, the mushroom from every Soviet sandpit
  kit.box('wood', 4, 0.06, 0.3, 88.2, g + 0.74, -59.05, { col: 0x7b4a28 }); for (const x of [86.5, 89.9]) kit.boxOn('concrete', 0.35, 0.71, 0.3, x, g, -59.05, { col: 0x8f8a80 }); solid(86.2, -59.2, 90.2, -58.9, g + 0.8);
  for (const x of [95.2, 97.8]) kit.box('metal', 0.07, 2, 0.07, x, g + 1, -66.9, { col: 0x3f6b4a }); kit.box('metal', 2.67, 0.07, 0.07, 96.5, g + 2, -66.9, { col: 0x3f6b4a }); kit.box('rug', 1.7, 1.5, 0.05, 96.5, g + 1.25, -66.86, { col: 0xffffff }); solid(95.2, -67, 97.8, -66.8, g + 2);
  kit.cyl('wood', 0.09, 2.1, 86.2, g + 1.05, -64.8, { col: 0xe8e4d8, seg: 10 }); kit.geo('paint', new THREE.SphereGeometry(1.15, 22, 8, 0, PI * 2, 0, 1.35), { x: 86.2, y: g + 1.55, z: -64.8, col: 0xb3202e }); for (let i = 0; i < 9; i++) { const a = i * 2.4; const e = 0.35 + (i % 3) * 0.3; kit.geo('paint', new THREE.SphereGeometry(0.13, 10, 8), { x: 86.2 + Math.cos(a) * Math.sin(e) * 1.13, y: g + 1.55 + Math.cos(e) * 1.13, z: -64.8 + Math.sin(a) * Math.sin(e) * 1.13, col: 0xf4f1ea }); } solid(86.05, -64.95, 86.35, -64.65, g + 2);
  // heaps of cleared snow
  for (const [x, z, r] of [[94.9, -71.4, 0.8], [84.9, -70.2, 1.0], [100.9, -76.2, 0.7], [92, -59.4, 0.7], [85.2, -60, 0.8]]) kit.geo('snowV', new THREE.SphereGeometry(r, 14, 7, 0, PI * 2, 0, PI / 2), { x, y: g - 0.03, z, sy: 0.55, sx: 1.3, col: 0xe8eef5 });
}
