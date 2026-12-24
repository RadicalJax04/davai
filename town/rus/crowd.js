// Where people go and whom they run into, on the real map: walls, shops, parked things. No graphics.
import { spots } from './spots.js';
const S = 0.35; const A = { x0: 66, z0: -140, x1: 146, z1: 2 }; const NX = Math.round((A.x1 - A.x0) / S); const NZ = Math.round((A.z1 - A.z0) / S); let cost = null;
/** reads the walls once the rooms exist. doors are left out: people open them */
export function survey(world, doors) {
  cost = new Uint8Array(NX * NZ).fill(1); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = A.x0 + i * S; const z = A.z0 + j * S; const cross = Math.abs(z + 110) < 7.5 || Math.abs(z + 38.6) < 2; if (x > 104.6 && x < 115.4) cost[j * NX + i] = cross ? 2 : 8; else if (z > -115 && z < -105) cost[j * NX + i] = Math.abs(x - 103.4) < 1.5 ? 1 : 4; else if (z > -36 && z < -28) cost[j * NX + i] = Math.abs(x - 103.4) < 1.5 || Math.abs(x - 118.6) < 1.5 ? 1 : 3; }
  const R = 0.27; for (const [x0, z0, x1, z1, top] of world.allColliders()) { if (top !== undefined && top < 0.12) continue; const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2; if (doors.some((d) => Math.hypot(d.x - cx, d.z - cz) < 0.35 && Math.max(x1 - x0, z1 - z0) < d.w + 0.4)) continue; for (let j = Math.max(0, Math.ceil((z0 - R - A.z0) / S)); j <= Math.min(NZ - 1, (z1 + R - A.z0) / S); j++) for (let i = Math.max(0, Math.ceil((x0 - R - A.x0) / S)); i <= Math.min(NX - 1, (x1 + R - A.x0) / S); i++) cost[j * NX + i] = 0; }
}
const open = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && cost[j * NX + i];
export const free = (x, z) => !!open(Math.round((x - A.x0) / S), Math.round((z - A.z0) / S));
const near = (x, z) => { const a = Math.round((x - A.x0) / S); const b = Math.round((z - A.z0) / S); let best = null; let bd = 1e9; for (let j = b - 4; j <= b + 4; j++) for (let i = a - 4; i <= a + 4; i++) if (open(i, j)) { const d = Math.hypot(A.x0 + i * S - x, A.z0 + j * S - z); if (d < bd) { bd = d; best = j * NX + i; } } return best; };
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
const clear = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.15); const c0 = cost[near(p.x, p.z)]; for (let k = 1; k < n; k++) { const i = Math.round((p.x + ((q.x - p.x) * k) / n - A.x0) / S); const j = Math.round((p.z + ((q.z - p.z) * k) / n - A.z0) / S); if (!open(i, j) || cost[j * NX + i] > c0) return false; } return true; };
/** the way from one spot to another as a list of points, or null */
export function route(x, z, tx, tz) {
  const s = near(x, z); const g = near(tx, tz); if (s === null || g === null) return null; const from = new Int32Array(NX * NZ).fill(-1); const best = new Float32Array(NX * NZ).fill(1e9); best[s] = 0; const heap = [[0, s]]; const gi = g % NX; const gj = (g / NX) | 0;
  const push = (n) => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0]; const e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return r; };
  while (heap.length) {
    const [f, c] = pop(); const i = c % NX; const j = (c / NX) | 0; if (f > best[c] + Math.hypot(i - gi, j - gj) + 0.01) continue;
    if (c === g) { const pts = []; for (let q = c; q >= 0; q = from[q]) pts.push({ x: A.x0 + (q % NX) * S, z: A.z0 + ((q / NX) | 0) * S }); pts.reverse(); const out = [pts[0]]; let a = 0; while (a < pts.length - 1) { let b = Math.min(pts.length - 1, a + 60); while (b > a + 1 && !clear(pts[a], pts[b])) b--; out.push(pts[b]); a = b; } return out; }
    for (const [a, b, w] of DIRS) { if (!open(i + a, j + b) || (a && b && (!open(i + a, j) || !open(i, j + b)))) continue; const k = (j + b) * NX + i + a; const n = best[c] + w * cost[k]; if (n < best[k] - 1e-4) { best[k] = n; from[k] = c; push([n + Math.hypot(i + a - gi, j + b - gj), k]); } }
  } return null;
}
const turn = (p, a, k) => { const d = a - p.face; p.face += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, k); };
export class Crowd {
  constructor(people, rnd = Math.random) { this.all = people.filter((p) => !p.fairy); this.rnd = rnd; this.quiet = 25; for (const p of this.all) Object.assign(p, { path: null, rest: 5 + rnd() * 25, held: 0, walked: 0, spot: p.home || null, seat: !!p.home && !!spots[p.home].seat, moving: false, met: {} }); }
  /** sends somebody to a named spot, or a point */
  send(p, to) { if (p.fixed) return false; const s = typeof to === 'string' ? spots[to] : to; this.stand(p); const v = s.via || s; const r = route(p.x, p.z, v.x, v.z); if (!r) return false; p.path = r; p.goal = typeof to === 'string' ? to : null; p.end = v; p.seat = false; p.spot = null; return true; }
  /** off the bench, onto the open ground next to it */
  stand(p) { const v = p.seat && spots[p.spot]?.via; if (v) { p.x = v.x; p.z = v.z; } p.seat = false; }
  hold(p, sec) { p.held = Math.max(p.held, sec); }
  tick(dt, me) {
    for (const p of this.all) {
      p.moving = false; if (p.held > 0) { p.held -= dt; const o = p.facing || me; if (!p.seat) turn(p, Math.atan2(o.x - p.x, o.z - p.z), dt * 6); continue; } p.facing = null; if (p.fixed) { turn(p, p.face0 ||= p.face, dt * 2); continue; }
      const gap = Math.hypot(me.x - p.x, me.z - p.z);
      if (p.follow) { p.plan = (p.plan || 0) - dt; if (gap < 2) { p.path = null; turn(p, Math.atan2(me.x - p.x, me.z - p.z), dt * 5); continue; } if (p.plan < 0 || !p.path) { p.plan = 0.6; this.stand(p); const r = route(p.x, p.z, me.x, me.z); if (r) { p.path = r.length > 1 ? r.slice(1) : r; p.goal = null; p.end = null; p.seat = false; p.spot = null; } } }
      if (p.path) {
        const t = p.path[0] || p.end; if (!t) { p.path = null; continue; } const dx = t.x - p.x; const dz = t.z - p.z; const r = Math.hypot(dx, dz); const v = (p.follow && gap > 5 ? 4.2 : p.speed) * dt;
        if (gap < 0.95 && dx * (me.x - p.x) + dz * (me.z - p.z) > 0) { p.stuck = (p.stuck || 0) + dt; if (p.stuck < 1.5) continue; } else p.stuck = 0; // waits for you to step aside, then squeezes past
        turn(p, Math.atan2(dx, dz), dt * 9); p.moving = true;
        if (r <= v) { p.x = t.x; p.z = t.z; p.path.shift(); if (!p.path.length && (t === p.end || !p.end)) { p.path = null; if (p.goal) { const s = spots[p.goal]; p.spot = p.goal; p.rest = 25 + this.rnd() * 60; if (s.seat) { p.x = s.x; p.z = s.z; p.seat = true; p.moving = false; } if (s.face !== undefined) p.face = s.face; } } } else { p.x += dx / r * v; p.z += dz / r * v; } p.walked += v; continue;
      }
      if ((p.rest -= dt) < 0) { const free = p.walks.filter((k) => k !== p.spot && !this.all.some((o) => o !== p && (o.spot === k || o.goal === k && o.path))); p.rest = 10; if (free.length) this.send(p, free[Math.floor(this.rnd() * free.length)]); }
    }
  }
  /** two people close to each other and to you, with nothing better to do; not the same pair twice in ten minutes */
  meeting(dt, me, now, hear = 13) {
    if ((this.quiet -= dt) > 0) return null; this.quiet = 4; const near = this.all.filter((p) => !p.follow && p.held <= 0 && Math.hypot(p.x - me.x, p.z - me.z) < hear); const pairs = [];
    for (const a of near) for (const b of near) if (a.id < b.id && Math.hypot(a.x - b.x, a.z - b.z) < 3.2 && !(now - (a.met[b.id] ?? -1e9) < 600)) pairs.push([a, b]);
    if (!pairs.length) return null; const [a, b] = pairs[Math.floor(this.rnd() * pairs.length)]; a.met[b.id] = now; this.quiet = 100; return this.rnd() < 0.5 ? [a, b] : [b, a];
  }
}
