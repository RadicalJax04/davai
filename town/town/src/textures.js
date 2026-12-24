// Canvas textures for the town (no image files): brick, lap siding, shingles, gravel, the sign/text atlas, tree impostors,
// the treeline strip. All deterministic (seeded) so screenshots compare.
import * as THREE from 'three';

let sd = 1; export const srand = (s) => { sd = s >>> 0 || 1; }; export const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function tex(c, srgb = true, repeat = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; }

// brick: 1 repeat = 1.2 m (16 courses x 4 bricks); greyish-white base so vertex colour tints it
export function brick() {
  srand(11); const S = 512; const [c, x] = cv(S); x.fillStyle = '#b9b4ad'; x.fillRect(0, 0, S, S);
  const rows = 16; const bh = S / rows; const bw = S / 4;
  for (let r = 0; r < rows; r++) for (let i = -1; i < 5; i++) { const off = (r % 2) * bw / 2; const v = 150 + rnd() * 70; const tint = rnd() * 18;
    x.fillStyle = `rgb(${v + tint},${v * 0.93},${v * 0.88})`; x.fillRect(i * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
    for (let k = 0; k < 6; k++) { x.fillStyle = `rgba(0,0,0,${rnd() * 0.12})`; x.fillRect(i * bw + off + 2 + rnd() * bw, r * bh + 2 + rnd() * bh * 0.7, 3 + rnd() * 9, 2 + rnd() * 3); } }
  // grime: streaks from the top, darker lower course (road salt splash)
  for (let i = 0; i < 40; i++) { const gx = rnd() * S; const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(30,30,30,0.10)'); g.addColorStop(1, 'rgba(30,30,30,0)'); x.fillStyle = g; x.fillRect(gx, 0, 4 + rnd() * 10, S * rnd()); }
  return tex(c);
}
// horizontal lap siding: 1 repeat = 2.4 m (12 boards of 0.2 m), white base
export function siding() {
  srand(12); const S = 256; const [c, x] = cv(S); x.fillStyle = '#e8e8e6'; x.fillRect(0, 0, S, S);
  const n = 12; const h = S / n;
  for (let i = 0; i < n; i++) { const g = x.createLinearGradient(0, i * h, 0, (i + 1) * h); g.addColorStop(0, '#cfcfcc'); g.addColorStop(0.18, '#f4f4f2'); g.addColorStop(1, '#e2e2df'); x.fillStyle = g; x.fillRect(0, i * h, S, h); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, (i + 1) * h - 1.5, S, 1.5); }
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(80,80,70,${rnd() * 0.05})`; x.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 30, 1); }
  return tex(c);
}
// snowy roof: mostly snow with dark shingle showing near the edges and in streaks (u along the eave, v up the slope)
export function roofSnow() {
  srand(13); const S = 256; const [c, x] = cv(S); x.fillStyle = '#f0f3f6'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(150,160,175,${rnd() * 0.12})`; x.beginPath(); x.ellipse(rnd() * S, rnd() * S, 10 + rnd() * 40, 3 + rnd() * 8, 0, 0, 7); x.fill(); }
  for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(55,52,50,${0.25 + rnd() * 0.35})`; x.fillRect(rnd() * S, 0, 2 + rnd() * 6, S * (0.05 + rnd() * 0.12)); }
  return tex(c);
}
// gravel / ballast
export function gravel() {
  srand(14); const S = 256; const [c, x] = cv(S); x.fillStyle = '#6d6862'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 5000; i++) { const v = 70 + rnd() * 110; x.fillStyle = `rgb(${v},${v * 0.96},${v * 0.9})`; x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1 + rnd() * 3); }
  return tex(c);
}
// corrugated metal is the core 'tin' scan; this is a flat painted steel panel with seams (Kessler)
export function panel() {
  srand(15); const S = 256; const [c, x] = cv(S); x.fillStyle = '#e4e6e6'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 32) { x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(i, 0, 2, S); x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(i + 2, 0, 1, S); }
  for (let i = 0; i < 30; i++) { const g = x.createLinearGradient(0, S, 0, S * 0.6); g.addColorStop(0, 'rgba(90,80,60,0.18)'); g.addColorStop(1, 'rgba(90,80,60,0)'); x.fillStyle = g; x.fillRect(rnd() * S, S * 0.6, 6 + rnd() * 20, S * 0.4); }
  return tex(c);
}

// ---------------- text / sign atlas ----------------
// alloc(w, h) -> slot {u0, v0, u1, v1, x, y, w, h, ctx}; draw into it with the 2D context. One texture for every sign.
export class Atlas {
  constructor(S = 2048, H = S) { [this.c, this.x] = cv(S, H); this.S = S; this.H = H; this.cx = 0; this.cy = 0; this.rowH = 0; this.slots = {}; this.x.fillStyle = '#000'; this.x.fillRect(0, 0, S, H); }
  alloc(name, w, h) {
    if (this.cx + w > this.S) { this.cx = 0; this.cy += this.rowH + 4; this.rowH = 0; }
    const s = { x: this.cx, y: this.cy, w, h }; this.cx += w + 4; this.rowH = Math.max(this.rowH, h);
    if (s.y + h > this.H) console.warn('[town] sign atlas full at', name);
    s.u0 = (s.x + 1) / this.S; s.u1 = (s.x + w - 1) / this.S; s.v0 = 1 - (s.y + h - 1) / this.H; s.v1 = 1 - (s.y + 1) / this.H; // flipY texture
    return (this.slots[name] = s);
  }
  // a sign panel: background, border, centred text lines (auto-fit)
  sign(name, w, h, lines, o = {}) {
    const s = this.alloc(name, w, h); const x = this.x; x.save(); x.translate(s.x, s.y);
    x.fillStyle = o.bg || '#1d3557'; x.fillRect(0, 0, w, h);
    if (o.border !== false) { x.strokeStyle = o.border || '#e8e2d0'; x.lineWidth = Math.max(2, h * 0.04); x.strokeRect(x.lineWidth, x.lineWidth, w - 2 * x.lineWidth, h - 2 * x.lineWidth); }
    const n = lines.length; const lh = (h * (o.fill ?? 0.72)) / n;
    lines.forEach((t, i) => { let fs = lh * 0.86; x.font = `${o.weight || 700} ${fs}px ${o.font || 'Helvetica, Arial, sans-serif'}`; const mw = x.measureText(t).width; if (mw > w * 0.9) { fs *= (w * 0.9) / mw; x.font = `${o.weight || 700} ${fs}px ${o.font || 'Helvetica, Arial, sans-serif'}`; }
      x.fillStyle = o.fg || '#f4efe2'; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = fs * 0.35; }
      x.fillText(t, w / 2, h / 2 + (i - (n - 1) / 2) * lh); x.shadowBlur = 0; });
    x.restore(); return s;
  }
  texture() { if (!this._t) { this._t = tex(this.c, true, false); this._t.wrapS = this._t.wrapT = THREE.ClampToEdgeWrapping; } return this._t; }
}

// stop sign (octagon) + railroad crossbuck + speed limit
export function drawStop(A) { const s = A.alloc('stop', 128, 128); const x = A.x; x.save(); x.translate(s.x + 64, s.y + 64);
  const oct = (r) => { x.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); };
  x.fillStyle = '#fff'; oct(64); x.fill(); x.fillStyle = '#b3141c'; oct(58); x.fill(); x.fillStyle = '#fff'; x.font = '700 38px Helvetica, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('STOP', 0, 2); x.restore(); return s; }
export function drawCrossbuck(A) { for (const [k, t] of [['crossbuck', 'RAILROAD'], ['crossbuck2', 'CROSSING']]) { const s = A.alloc(k, 256, 48); const x = A.x; x.fillStyle = '#f2f2ee'; x.fillRect(s.x, s.y, 256, 48); x.strokeStyle = '#111'; x.lineWidth = 3; x.strokeRect(s.x + 2, s.y + 2, 252, 44); x.fillStyle = '#111'; x.font = '700 28px Helvetica, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, s.x + 128, s.y + 25); } }

// bare deciduous tree impostor (alpha) + pine impostor, drawn as 2D silhouettes
export function treeImpostors() {
  const [c, x] = cv(512, 256); srand(21);
  // left half: bare tree
  const branch = (px, py, ang, len, w, d) => { if (d > 6 || len < 3) return; const ex = px + Math.cos(ang) * len; const ey = py - Math.sin(ang) * len; x.strokeStyle = d < 2 ? '#3b332c' : '#4a423a'; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    if (d > 1) { x.strokeStyle = 'rgba(235,240,245,0.55)'; x.lineWidth = Math.max(0.6, w * 0.35); x.beginPath(); x.moveTo(px, py - w * 0.3); x.lineTo(ex, ey - w * 0.3); x.stroke(); }
    const n = 2 + (rnd() < 0.4 ? 1 : 0); for (let i = 0; i < n; i++) branch(ex, ey, ang + (rnd() - 0.5) * 1.3, len * (0.62 + rnd() * 0.18), w * 0.66, d + 1); };
  branch(128, 255, Math.PI / 2, 70, 11, 0); x.globalAlpha = 0.25; for (let i = 0; i < 300; i++) { x.fillStyle = '#5a5048'; x.fillRect(40 + rnd() * 176, 20 + rnd() * 150, 1.2, 1.2); } x.globalAlpha = 1;
  // right half: snowy pine
  const cx = 384; for (let i = 0; i < 9; i++) { const y = 250 - i * 26; const w = 110 - i * 11; x.fillStyle = i % 2 ? '#1f3326' : '#243a2b'; x.beginPath(); x.moveTo(cx - w, y); x.lineTo(cx + w, y); x.lineTo(cx, y - 60); x.closePath(); x.fill();
    x.fillStyle = 'rgba(236,241,246,0.85)'; x.beginPath(); x.moveTo(cx - w * 0.9, y - 4); x.quadraticCurveTo(cx, y - 18, cx + w * 0.9, y - 4); x.lineTo(cx + w * 0.6, y - 10); x.quadraticCurveTo(cx, y - 24, cx - w * 0.6, y - 10); x.closePath(); x.fill(); }
  x.fillStyle = '#3a2e26'; x.fillRect(cx - 6, 236, 12, 20);
  const t = tex(c, true, false); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
// distant treeline / farm strip (alpha), tiles horizontally
export function treeline() {
  const W = 2048; const Hh = 256; const [c, x] = cv(W, Hh); srand(22);
  for (let layer = 0; layer < 2; layer++) {
    const col = layer ? '#4a4640' : '#625d57';
    for (let i = 0; i < 420; i++) { const px = rnd() * W; const h = (layer ? 90 : 60) + rnd() * (layer ? 110 : 70); const w = 18 + rnd() * 40; x.fillStyle = col; x.globalAlpha = layer ? 0.9 : 0.6;
      if (rnd() < 0.18) { x.beginPath(); x.moveTo(px - w * 0.5, Hh); x.lineTo(px, Hh - h * 1.05); x.lineTo(px + w * 0.5, Hh); x.fill(); }
      else { x.beginPath(); x.ellipse(px, Hh - h * 0.55, w, h * 0.5, 0, 0, 7); x.fill(); x.fillRect(px - 2, Hh - h * 0.3, 4, h * 0.3); } }
  }
  x.globalAlpha = 1; // a farmstead: barn + silo + house
  for (const bx of [300, 1210, 1730]) { x.fillStyle = '#5b3a33'; x.fillRect(bx, Hh - 46, 70, 46); x.beginPath(); x.moveTo(bx - 4, Hh - 46); x.lineTo(bx + 35, Hh - 72); x.lineTo(bx + 74, Hh - 46); x.fill(); x.fillStyle = '#8d8a84'; x.fillRect(bx + 80, Hh - 90, 18, 90); x.beginPath(); x.arc(bx + 89, Hh - 90, 9, Math.PI, 0); x.fill(); x.fillStyle = '#d9dde2'; x.fillRect(bx - 4, Hh - 48, 78, 4); }
  const g = x.createLinearGradient(0, Hh - 30, 0, Hh); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
  const t = tex(c, true, false); t.wrapS = THREE.RepeatWrapping; return t;
}

// one concrete panel of a Russian block, 2.8 m across, tarred seams and rain stains
export function ruPanel() { const [c, x] = cv(256, 256); srand(71); x.fillStyle = '#c9c8c2'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const v = 150 + rnd() * 90; x.fillStyle = `rgba(${v},${v},${v * 0.97},.22)`; x.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (let i = 0; i < 12; i++) { const X = rnd() * 256; const G = x.createLinearGradient(0, 0, 0, 200); G.addColorStop(0, 'rgba(70,68,62,.22)'); G.addColorStop(1, 'rgba(70,68,62,0)'); x.fillStyle = G; x.fillRect(X, 0, 3 + rnd() * 12, 200); }
  x.fillStyle = '#6d6b66'; x.fillRect(0, 0, 256, 5); x.fillRect(0, 0, 5, 256); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(5, 5, 251, 2); return tex(c); }

/** the red carpet that hangs on every Russian wall */
export function rugCanvas() { const [c, x] = cv(1024, 640); const box = (m, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.strokeRect(m, m, 1024 - 2 * m, 640 - 2 * m); }; const dia = (X, Y, a, b, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(X, Y - b); x.lineTo(X + a, Y); x.lineTo(X, Y + b); x.lineTo(X - a, Y); x.closePath(); x.fill(); };
  x.fillStyle = '#7d0f1a'; x.fillRect(0, 0, 1024, 640); box(14, '#1b2447', 20); box(38, '#d9b061', 5); box(70, '#26356b', 44); box(98, '#d9b061', 5);
  for (let i = 0; i < 26; i++) for (const y of [70, 570]) { dia(70 + i * 35.4, y, 14, 16, i % 2 ? '#d9b061' : '#a5202c'); dia(70 + i * 35.4, y, 6, 7, '#f0e3c4'); } for (let i = 1; i < 15; i++) for (const X of [70, 954]) { dia(X, 70 + i * 33.4, 14, 14, i % 2 ? '#a5202c' : '#d9b061'); dia(X, 70 + i * 33.4, 6, 6, '#f0e3c4'); }
  for (const [X, k] of [[512, 1], [270, 0.62], [754, 0.62]]) for (const [a, col] of [[190, '#26356b'], [168, '#d9b061'], [156, '#94131f'], [118, '#f0e3c4'], [108, '#26356b'], [66, '#d9b061'], [54, '#7d0f1a'], [22, '#f0e3c4']]) dia(X, 320, a * k, a * k * 1.05, col);
  for (let i = 0; i < 60; i++) { const a = i * 2.399; const r = 130 + (i % 7) * 42; dia(512 + Math.cos(a) * r * 1.5, 320 + Math.sin(a) * r * 0.62, 9, 11, ['#d9b061', '#f0e3c4', '#3a4c8c'][i % 3]); }
  for (let y = 0; y < 640; y += 3) { x.fillStyle = `rgba(0,0,0,${0.05 + ((y * 7) % 5) * 0.015})`; x.fillRect(0, y, 1024, 1); } return c; }
export const rug = () => tex(rugCanvas());
