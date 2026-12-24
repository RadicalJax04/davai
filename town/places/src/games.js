// Bar games + the scratch-off:
//  - Darts (in the 3D bar): stand behind the oche, aim with the crosshair, click the board. Real board geometry and
//    scoring, 301 straight out, 3 darts a turn against Tina (if she's there). Aim jitter grows with drink + sway.
//  - Pool: a top-down table in a panel; drag back from the cue ball to aim, release to shoot (longer drag = harder).
//    Simple 2D physics (ball-ball, cushions, 6 pockets). Practice rack: pot all 15 in as few shots as you can.
//  - Scratch-off tickets: scratch the 6 spots with the mouse; 3 matching amounts wins that amount.
import * as THREE from 'three';
import { fmt } from './money.js';

const SECT = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export function dartScore(dx, dy, r) { // dx right, dy up (metres) on a board of radius r (0.2255 m: ring radii per regulation)
  const mm = Math.hypot(dx, dy) / r * 225; if (mm > 170) return { s: 0, label: 'Miss' }; if (mm <= 6.35) return { s: 50, label: 'Bull' }; if (mm <= 15.9) return { s: 25, label: 'Outer bull' };
  let a = Math.atan2(dx, dy) * 180 / Math.PI; a = (a + 360 + 9) % 360; const n = SECT[Math.floor(a / 18)];
  if (mm >= 99 && mm <= 107) return { s: n * 3, label: 'Treble ' + n }; if (mm >= 162) return { s: n * 2, label: 'Double ' + n }; return { s: n, label: String(n) };
}

export function makeGames(G, P) {
  const Gm = { credits: 0, darts: null };
  // ---------------- darts
  const dartMat = new THREE.MeshStandardMaterial({ color: 0x202020, roughness: 0.4 }); const flight = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.6, side: THREE.DoubleSide });
  function dartMesh(color) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.003, 0.12, 6), dartMat); b.rotation.z = Math.PI / 2; b.position.x = 0.06; g.add(b);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.03), color ? new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }) : flight); f.position.x = 0.12; g.add(f); const f2 = f.clone(); f2.rotation.x = Math.PI / 2; g.add(f2); return g; }
  function boardFrame(p) { const DB = p.L.darts; const c = p.fr.toWorld(DB.x, DB.z); const n = p.fr.toWorld(DB.x + 1, DB.z); const nx = n.x - c.x, nz = n.z - c.z; // board normal (into the room)
    const r = p.fr.toWorld(DB.x, DB.z - 1); const rx = r.x - c.x, rz = r.z - c.z; // board "right" as seen from the oche (local -z)
    return { c: new THREE.Vector3(c.x, p.floorY + DB.y, c.z), n: new THREE.Vector3(nx, 0, nz), right: new THREE.Vector3(rx, 0, rz), R: DB.r }; }
  Gm.dart = (p) => {
    const tina = P.staff.get('S06'); const vsTina = !!(tina && tina.npc.visible && tina.place === p.id);
    let D = Gm.darts; if (!D || D.place !== p.id) D = Gm.darts = { place: p.id, you: 301, tina: 301, turn: 'you', thrown: 0, start: 301, meshes: [], vs: vsTina, turnStart: 301, log: [] };
    if (D.turn !== 'you') { G.hud.toast('Tina\'s throwing.', 'info', 1.5); return; }
    const B = boardFrame(p); const pp = G.player.position; const local = p.fr.toLocal(pp.x, pp.z); const oche = p.L.oche;
    if (local.x < oche.x - 0.25 || Math.abs(local.z - oche.z) > 1.6) { G.hud.toast('Step back to the line (the strip on the floor) to throw.', 'info', 2.5); return; }
    if (D.thrown === 0) { D.meshes.forEach((m) => m.removeFromParent()); D.meshes = []; D.turnStart = D.you; }
    const { o, d } = G.player.aim(); const t = B.c.clone().sub(o).dot(B.n) / d.dot(B.n); if (!(t > 0)) return;
    const hit = o.clone().addScaledVector(d, t); const j = P.effects.aimJitter() * (t / 2.4); const ang = Math.random() * 6.283; const rr = Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * 0.5 * j;
    const rel = hit.clone().sub(B.c); let dx = rel.dot(B.right.clone().normalize()) + Math.cos(ang) * rr; let dy = rel.y + Math.sin(ang) * rr - 0.004;
    const sc = dartScore(dx, dy, B.R); throwMesh(B, dx, dy, D, null);
    D.thrown++; const left = D.you - sc.s;
    if (left < 0 || left === 1 && false) { G.hud.toast(`${sc.label} - bust! Back to ${D.turnStart}.`, 'bad', 3); D.you = D.turnStart; D.thrown = 3; }
    else { D.you = left; G.hud.toast(`${sc.label}${sc.s ? ` (${sc.s})` : ''} - ${D.you} left`, sc.s >= 40 ? 'good' : 'info', 2.5); }
    G.bus.emit('places:dart', { score: sc.s, label: sc.label, left: D.you });
    if (D.you === 0) { G.hud.toast(D.vs ? 'You checked out! Tina buys the next round.' : 'Checked out! 301 done.', 'good', 5); if (D.vs) tina?.npc.say('Well, hell. Nice darts, Gene.'); Gm.darts = null; status(); return; }
    if (D.thrown >= 3) { D.thrown = 0; if (D.vs) { D.turn = 'tina'; setTimeout(() => tinaTurn(p, D, B), 1600); } }
    status();
  };
  function throwMesh(B, dx, dy, D, color) { const m = dartMesh(color); const pos = B.c.clone().addScaledVector(B.right.clone().normalize(), dx); pos.y += dy; pos.addScaledVector(B.n, 0.005); m.position.copy(pos); m.rotation.y = Math.atan2(-B.n.z, B.n.x); G.scene.add(m); D.meshes.push(m); }
  function tinaTurn(p, D, B) {
    const tina = P.staff.get('S06'); D.meshes.forEach((m) => m.removeFromParent()); D.meshes = []; const start = D.tina; let n = 0;
    tina?.npc.face({ x: B.c.x, z: B.c.z }); tina?.npc.playAnim('work');
    const one = () => {
      const target = D.tina > 60 ? { s: 'T20', dx: 0, dy: 0.103 } : D.tina > 40 ? { s: '20', dx: 0, dy: 0.13 } : { s: 'D', dx: 0, dy: 0.166 * (D.tina % 2 === 0 && D.tina <= 40 ? 1 : 0.6) };
      const sd = 0.03; const g = () => Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * Math.cos(6.283 * Math.random()) * sd;
      const dx = target.dx + g(), dy = target.dy + g(); const sc = dartScore(dx, dy, B.R); throwMesh(B, dx, dy, D, 0x1565c0);
      if (D.tina - sc.s < 0) { D.tina = start; n = 3; tina?.npc.say('Bust. Damn it.'); } else D.tina -= sc.s; n++;
      if (D.tina === 0) { tina?.npc.say(['Game! Buy me a beer, Gene.', 'And that\'s how it\'s done.'][Math.floor(Math.random() * 2)]); G.hud.toast('Tina checked out. She wins.', 'info', 4); Gm.darts = null; tina?.npc.playAnim('idle'); status(); return; }
      status(); if (n < 3) setTimeout(one, 1300); else { D.turn = 'you'; tina?.npc.playAnim('idle'); G.hud.toast(`Tina has ${D.tina} left. Your throw.`, 'info', 2.5); setTimeout(() => { D.meshes.forEach((m) => m.removeFromParent()); D.meshes = []; }, 2500); }
    };
    setTimeout(one, 900);
  }
  function status() { const D = Gm.darts; G.hud.setStatus('places-darts', D ? `Darts 301 - you ${D.you}${D.vs ? `, Tina ${D.tina}` : ''} - dart ${D.thrown + 1}/3` : null); }
  G.bus.on('places:exit', () => { if (Gm.darts) { Gm.darts.meshes.forEach((m) => m.removeFromParent()); Gm.darts = null; status(); } });

  // ---------------- pool
  Gm.poolCredits = (n) => { Gm.credits += n; G.hud.toast('Quarters in. Use the pool table to rack up.', 'good', 3); };
  Gm.pool = (p) => {
    if (Gm.credits <= 0) { P.act(p, { act: 'menu' }, {}); G.hud.toast('A rack is $1 - order "Rack of pool" from the bar.', 'info', 3); return; }
    Gm.credits--; const el = document.createElement('div'); el.className = 'pl-pool';
    const Wc = 720, Hc = 380; el.innerHTML = `<canvas width="${Wc}" height="${Hc}"></canvas><div class="pl-pool-info"><span data-i></span><span class="dim">Drag back from the white ball, release to shoot. Esc to quit.</span></div>`;
    const cv = el.querySelector('canvas'); const x = cv.getContext('2d'); const info = el.querySelector('[data-i]');
    const TL = 2.24, TW = 1.12, S = (Wc - 80) / TL, R = 0.0286, PR = 0.055; const OX = 40, OY = 40 + (Hc - 80 - TW * S) / 2;
    const pockets = [[0, 0], [TL / 2, -0.01], [TL, 0], [0, TW], [TL / 2, TW + 0.01], [TL, TW]];
    const cols = ['#f0f0f0', '#f6c23e', '#1c4fc4', '#d32f2f', '#6a1b9a', '#ef6c00', '#2e7d32', '#7b1f1f', '#111', '#f6c23e', '#1c4fc4', '#d32f2f', '#6a1b9a', '#ef6c00', '#2e7d32', '#7b1f1f'];
    const balls = [{ n: 0, x: TL * 0.25, y: TW / 2, vx: 0, vy: 0, in: false }]; let k = 1; const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
    for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) balls.push({ n: order[k++ - 1], x: TL * 0.72 + row * R * 1.75, y: TW / 2 + (i - row / 2) * R * 2.02, vx: 0, vy: 0, in: false });
    let shots = 0, potted = 0, drag = null, run = true, moving = false; const jitter = () => (Math.random() - 0.5) * 2 * P.effects.aimJitter() * 1.6;
    const toTab = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) * Wc / r.width - OX) / S, y: ((e.clientY - r.top) * Hc / r.height - OY) / S }; };
    cv.onmousedown = (e) => { if (moving) return; drag = toTab(e); }; cv.onmousemove = (e) => { if (drag) drag.cur = toTab(e); };
    cv.onmouseup = (e) => { if (!drag || moving) return; const c = balls[0]; const cur = toTab(e); let dx = c.x - cur.x, dy = c.y - cur.y; const len = Math.hypot(dx, dy); drag = null; if (len < 0.02) return;
      const a = Math.atan2(dy, dx) + jitter(); const pw = Math.min(1, len / 0.6) * 4.2; c.vx = Math.cos(a) * pw; c.vy = Math.sin(a) * pw; shots++; G.bus.emit('places:pool', { shot: shots }); };
    const step = (dt) => {
      moving = false;
      for (const b of balls) { if (b.in) continue; b.x += b.vx * dt; b.y += b.vy * dt; const sp = Math.hypot(b.vx, b.vy); if (sp > 0) { const f = Math.max(0, sp - 0.55 * dt) / sp; b.vx *= f; b.vy *= f; if (sp > 0.01) moving = true; else b.vx = b.vy = 0; }
        for (const [px, py] of pockets) if (Math.hypot(b.x - px, b.y - py) < PR) { b.in = true; b.vx = b.vy = 0; if (b.n === 0) { setTimeout(() => { b.in = false; b.x = TL * 0.25; b.y = TW / 2; }, 600); info.textContent = 'Scratch!'; } else potted++; }
        if (b.in) continue; if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.8; } if (b.x > TL - R) { b.x = TL - R; b.vx = -Math.abs(b.vx) * 0.8; } if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.8; } if (b.y > TW - R) { b.y = TW - R; b.vy = -Math.abs(b.vy) * 0.8; } }
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], b = balls[j]; if (a.in || b.in) continue; const dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy); if (d >= 2 * R || d === 0) continue;
        const nx = dx / d, ny = dy / d; const ov = 2 * R - d; a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2; const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (rv < 0) { a.vx += rv * nx * 0.96; a.vy += rv * ny * 0.96; b.vx -= rv * nx * 0.96; b.vy -= rv * ny * 0.96; } }
    };
    const draw = () => {
      x.fillStyle = '#3a2416'; x.fillRect(0, 0, Wc, Hc); x.fillStyle = '#1d5a3a'; x.fillRect(OX, OY, TL * S, TW * S);
      x.fillStyle = '#0b0b0b'; for (const [px, py] of pockets) { x.beginPath(); x.arc(OX + px * S, OY + py * S, PR * S, 0, 7); x.fill(); }
      for (const b of balls) { if (b.in) continue; x.fillStyle = cols[b.n]; x.beginPath(); x.arc(OX + b.x * S, OY + b.y * S, R * S, 0, 7); x.fill(); if (b.n > 8) { x.fillStyle = '#f0f0f0'; x.fillRect(OX + (b.x - R * 0.9) * S, OY + (b.y - R * 0.35) * S, R * 1.8 * S, R * 0.7 * S); x.fillStyle = cols[b.n]; } }
      if (drag?.cur && !moving) { const c = balls[0]; x.strokeStyle = 'rgba(255,255,255,.55)'; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(OX + c.x * S, OY + c.y * S); x.lineTo(OX + (2 * c.x - drag.cur.x) * S, OY + (2 * c.y - drag.cur.y) * S); x.stroke(); x.setLineDash([]);
        x.strokeStyle = '#c8a060'; x.lineWidth = 4; x.beginPath(); x.moveTo(OX + drag.cur.x * S, OY + drag.cur.y * S); x.lineTo(OX + (drag.cur.x - (c.x - drag.cur.x) * 1.6) * S, OY + (drag.cur.y - (c.y - drag.cur.y) * 1.6) * S); x.stroke(); x.lineWidth = 1; }
      if (!info.textContent.startsWith('Scratch') || !moving) info.textContent = potted >= 15 ? `Cleared in ${shots} shots!` : `Shots ${shots}  -  potted ${potted}/15`;
    };
    let last = performance.now(); const loop = () => { if (!run) return; const now = performance.now(); let dt = Math.min(0.05, (now - last) / 1000); last = now; for (let i = 0; i < 4; i++) step(dt / 4); draw(); requestAnimationFrame(loop); };
    G.ui.openPanel({ name: 'places-pool', title: 'Pool - practice rack', element: el, width: 760, cls: 'pl-panel', onClose: () => { run = false; G.bus.emit('places:poolDone', { shots, potted }); } }); loop();
    Gm._pool = { balls, shoot: (ang, pw) => { const c = balls[0]; c.vx = Math.cos(ang) * pw; c.vy = Math.sin(ang) * pw; shots++; } };
  };

  // ---------------- scratch-offs
  Gm.scratch = (price) => {
    const table = price === 5 ? [[0.62, 0], [0.2, 5], [0.1, 10], [0.05, 20], [0.025, 50], [0.004, 500], [0.001, 7777]] : [[0.68, 0], [0.18, 2], [0.08, 4], [0.04, 10], [0.018, 25], [0.002, 500]];
    let r = Math.random(), win = 0; for (const [p, v] of table) { if (r < p) { win = v; break; } r -= p; }
    const amts = table.map((t) => t[1]).filter((v) => v > 0); const spots = []; if (win) { spots.push(win, win, win); } while (spots.length < 6) { const v = amts[Math.floor(Math.random() * amts.length)]; if (spots.filter((s) => s === v).length < (win ? (v === win ? 3 : 2) : 2)) spots.push(v); }
    spots.sort(() => Math.random() - 0.5);
    const el = document.createElement('div'); el.className = 'pl-scratch'; const Wc = 420, Hc = 260;
    el.innerHTML = `<div class="pl-ticket ${price === 5 ? 'gold7' : ''}"><b>${price === 5 ? 'LUCKY 7s' : 'HOOSIER GOLD'}</b><span>Match 3 amounts, win that amount</span><div class="pl-spots" style="position:relative;width:${Wc}px;height:${Hc}px">${spots.map((v, i) => `<i style="left:${(i % 3) * 140 + 10}px;top:${Math.floor(i / 3) * 130 + 10}px">${fmt(v).replace('.00', '')}</i>`).join('')}<canvas width="${Wc}" height="${Hc}"></canvas></div></div><p class="pl-msg" data-m>Scratch with the mouse.</p>`;
    const cv = el.querySelector('canvas'); const x = cv.getContext('2d'); x.fillStyle = '#b8b8b8'; x.fillRect(0, 0, Wc, Hc); x.fillStyle = '#9a9a9a'; for (let i = 0; i < 400; i++) x.fillRect(Math.random() * Wc, Math.random() * Hc, 3, 3);
    x.globalCompositeOperation = 'destination-out'; let down = false; let paid = false;
    const scr = (e) => { const b = cv.getBoundingClientRect(); x.beginPath(); x.arc((e.clientX - b.left) * Wc / b.width, (e.clientY - b.top) * Hc / b.height, 16, 0, 7); x.fill(); check(); };
    const check = () => { if (paid) return; const d = x.getImageData(0, 0, Wc, Hc).data; let clear = 0; for (let i = 3; i < d.length; i += 64) if (d[i] === 0) clear++; if (clear / (d.length / 64) > 0.55) { paid = true; done(); } };
    const done = () => { const m = el.querySelector('[data-m]'); if (win) { P.money.addCash(win, `Scratch-off win (${price === 5 ? 'Lucky 7s' : 'Hoosier Gold'})`, 'Pantry Plus'); m.innerHTML = `<b>Winner! ${fmt(win)}</b> - cashed in.`; } else m.textContent = 'Not a winner.'; G.bus.emit('places:lottery', { price, win }); };
    cv.onmousedown = (e) => { down = true; scr(e); }; cv.onmousemove = (e) => { if (down) scr(e); }; addEventListener('mouseup', () => (down = false));
    G.ui.openPanel({ name: 'places-scratch', title: 'Scratch-off', element: el, width: 470, cls: 'pl-panel', onClose: () => { if (!paid) { paid = true; done(); } } });
    Gm._scratch = { scratchAll: () => { x.fillRect(0, 0, Wc, Hc); check(); }, win };
  };
  return Gm;
}
