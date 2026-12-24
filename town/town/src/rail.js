// The railway: ballast, ties, rails, the grain siding (stub-ended, a cut of hoppers parked on it), two grade crossings
// with flashing lights, bells and gates, and freight trains on the game-clock schedule (they move in real time).
// Sounds are synthesised with WebAudio (bells, horn, rumble), quiet by distance; setting 'town.sound' (default on).
import * as THREE from 'three';
import * as L from './layout.js';
import { inst, colGeo } from './props.js';
import { signQuad } from './buildings.js';
import { srand, rnd } from './textures.js';

const g = L.GROUND; const PI = Math.PI; const RZ = L.RAIL.z; const TOP = g + 0.68; // top of rail
const BOX = new THREE.BoxGeometry(1, 1, 1); const CYL = (s = 12) => new THREE.CylinderGeometry(0.5, 0.5, 1, s);
const _m = new THREE.Matrix4(); const _q = new THREE.Quaternion(); const _s = new THREE.Vector3(); const _p = new THREE.Vector3(); const _e = new THREE.Euler();

function ballastGeo(x0, x1, z) { const s = new THREE.Shape(); s.moveTo(-2.4, 0); s.lineTo(2.4, 0); s.lineTo(1.5, 0.45); s.lineTo(-1.5, 0.45); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }); geo.rotateY(PI / 2); geo.translate(x0, g + 0.02, z); return geo; }

// rolling stock: local +x = forward, origin = car centre at top of rail
const CARS = {
  loco: { len: 22, parts: () => [[BOX, { y: 2.3, sx: 20, sy: 3.0, sz: 2.9 }, 0x23324a], [BOX, { x: 7.6, y: 2.6, sx: 3.6, sy: 3.6, sz: 3.0 }, 0x23324a], [BOX, { y: 1.05, sx: 21.6, sy: 0.35, sz: 3.1 }, 0x1b1b1b],
    [BOX, { y: 1.5, sx: 20.2, sy: 0.25, sz: 2.95 }, 0xd3a72c], [BOX, { x: 8.6, y: 3.3, sx: 1.6, sy: 0.9, sz: 3.02 }, 0x15191c], [BOX, { y: 3.85, sx: 19.6, sy: 0.12, sz: 2.6 }, 0xe8ecf0], [BOX, { x: 2, y: 0.55, sx: 7, sy: 0.9, sz: 2.2 }, 0x202020],
    [BOX, { x: -7, y: 0.45, sx: 3.6, sy: 0.75, sz: 2.6 }, 0x161616], [BOX, { x: 6.8, y: 0.45, sx: 3.6, sy: 0.75, sz: 2.6 }, 0x161616], [BOX, { x: 11, y: 0.55, sx: 0.4, sy: 0.9, sz: 3.0 }, 0x2a2a2a]] },
  hopper: { len: 18, parts: () => [[BOX, { y: 2.6, sx: 16.8, sy: 3.2, sz: 3.15 }, 0x8c877d], [BOX, { y: 4.25, sx: 16.4, sy: 0.12, sz: 2.4 }, 0xe8ecf0], [BOX, { y: 0.85, sx: 17.4, sy: 0.3, sz: 2.6 }, 0x2a2826],
    ...[-5, 0, 5].map((x) => [BOX, { x, y: 1.05, sx: 3.2, sy: 0.9, sz: 2.5, rz: 0 }, 0x77726a]), [BOX, { x: -6.5, y: 0.45, sx: 2.6, sy: 0.7, sz: 2.4 }, 0x161616], [BOX, { x: 6.5, y: 0.45, sx: 2.6, sy: 0.7, sz: 2.4 }, 0x161616], [BOX, { y: 2.2, sx: 16.82, sy: 0.6, sz: 3.17 }, 0x6f6a62]] },
  box: { len: 17.5, parts: () => [[BOX, { y: 2.65, sx: 16.4, sy: 3.6, sz: 3.0 }, 0x6b2f25], [BOX, { y: 4.5, sx: 16.4, sy: 0.12, sz: 3.0 }, 0xe8ecf0], [BOX, { y: 2.5, sx: 3.0, sy: 3.0, sz: 3.06 }, 0x5e2920], [BOX, { y: 0.75, sx: 17, sy: 0.3, sz: 2.6 }, 0x262626],
    [BOX, { x: -6.3, y: 0.45, sx: 2.6, sy: 0.7, sz: 2.4 }, 0x161616], [BOX, { x: 6.3, y: 0.45, sx: 2.6, sy: 0.7, sz: 2.4 }, 0x161616]] },
  tank: { len: 18, parts: () => [[CYL(16), { y: 2.3, rz: PI / 2, sx: 3.0, sy: 15.8, sz: 3.0 }, 0x1d1e20], [new THREE.SphereGeometry(1.5, 12, 8), { x: 7.9, y: 2.3 }, 0x1d1e20], [new THREE.SphereGeometry(1.5, 12, 8), { x: -7.9, y: 2.3 }, 0x1d1e20],
    [BOX, { y: 3.82, sx: 6, sy: 0.08, sz: 1.2 }, 0xe8ecf0], [BOX, { y: 0.75, sx: 17.4, sy: 0.3, sz: 2.4 }, 0x262626], [BOX, { x: -6.5, y: 0.45, sx: 2.6, sy: 0.7, sz: 2.4 }, 0x161616], [BOX, { x: 6.5, y: 0.45, sx: 2.6, sy: 0.7, sz: 2.4 }, 0x161616]] },
};

export class Rail {
  constructor(G, group, kit, mats, atlas, out) {
    this.G = G; this.group = group; this.mats = mats; this.out = out; this.train = null; this.cross = {}; this.audio = null; this.hornQ = [];
    const R = L.RAIL; const S = R.siding;
    // ballast + ties + rails (main + siding + turnout leg)
    const bal = [ballastGeo(R.x0, R.x1, RZ), ballastGeo(S.x0, S.x1 + 4, S.z)];
    { const dx = S.x0 - S.from; const dz = S.z - RZ; const len = Math.hypot(dx, dz); const leg = ballastGeo(0, len, 0); leg.rotateY(-Math.atan2(dz, dx)); leg.translate(S.from, 0, RZ); bal.push(leg); this.leg = { len, ang: Math.atan2(dz, dx) }; }
    for (const b of bal) kit.geo('gravel', b, { col: 0x8b847a, ao: false });
    const ties = []; for (let x = R.x0; x < R.x1; x += 0.62) if (!R.crossings.some((c) => Math.abs(x - c.x) < c.width / 2 + 1)) ties.push({ x, y: g + 0.53, z: RZ, sx: 0.24, sy: 0.17, sz: 2.6 });
    for (let x = S.x0; x < S.x1 + 2; x += 0.62) if (Math.abs(x - 60) > 5) ties.push({ x, y: g + 0.53, z: S.z, sx: 0.24, sy: 0.17, sz: 2.6 });
    for (let t = 0; t < this.leg.len; t += 0.62) ties.push({ x: S.from + Math.cos(this.leg.ang) * t, y: g + 0.53, z: RZ + Math.sin(this.leg.ang) * t, ry: -this.leg.ang, sx: 0.24, sy: 0.17, sz: 2.6 });
    group.add(inst(BOX, mats.tie, ties, 'town:ties'));
    for (const z of [-0.7175, 0.7175]) { kit.box('steelRail', R.x1 - R.x0, 0.16, 0.08, (R.x0 + R.x1) / 2, TOP - 0.08, RZ + z, { col: 0x6a5a4e }); kit.box('steelRail', S.x1 - S.x0 + 2, 0.16, 0.08, (S.x0 + S.x1 + 2) / 2, TOP - 0.08, S.z + z, { col: 0x6a5a4e });
      const cx = S.from + Math.cos(this.leg.ang) * this.leg.len / 2; const cz = RZ + Math.sin(this.leg.ang) * this.leg.len / 2; kit.box('steelRail', this.leg.len, 0.16, 0.08, cx - Math.sin(this.leg.ang) * z * 0 , TOP - 0.08, cz + z, { ry: -this.leg.ang, col: 0x6a5a4e }); }
    kit.boxOn('paint', 0.4, 1.0, 2.4, S.x1 + 2.2, g + 0.4, S.z, { col: 0xc8a018 }); // bumper
    // crossings: rubber/concrete panels, masts with crossbucks + lights, gates
    const lamps = []; const arms = [];
    for (const c of R.crossings) {
      const tracks = [RZ, ...(Math.abs(c.x - 60) < 1 ? [S.z] : [])];
      for (const tz of tracks) kit.box('concrete', c.width + 1, 0.1, 2.8, c.x, g + 0.62, tz, { col: 0x5c5a57 });
      const half = c.width / 2; const masts = [{ x: c.x + half + 1.4, z: RZ + 4.6 + (tracks.length > 1 ? 6 : 0), face: 0, arm: -1 }, { x: c.x - half - 1.4, z: RZ - 4.6, face: PI, arm: 1 }];
      this.cross[c.id] = { ...c, active: false, gate: 0, t: 0, masts };
      for (const m of masts) { kit.cyl('metal', 0.1, 4.4, m.x, g + 2.2, m.z, { col: 0xd8dadb, seg: 8 }); kit.boxOn('metal', 0.5, 0.9, 0.5, m.x, g, m.z, { col: 0x8e9294 });
        this.out.colliders.push([m.x - 0.35, m.z - 0.35, m.x + 0.35, m.z + 0.35, 4.4]);
        [PI / 4, -PI / 4].forEach((r, k) => { for (const side of [1, -1]) signQuad(kit, 'signPaint', atlas.slots[k ? 'crossbuck2' : 'crossbuck'], m.x, g + 4.05, m.z + side * (0.025 + k * 0.01), side > 0 ? 0 : PI, 1.3, 0.24, side > 0 ? r : -r); });
        kit.box('metal', 1.4, 0.1, 0.1, m.x, g + 3.1, m.z, { col: 0x222 }); kit.cyl('metal', 0.18, 0.25, m.x, g + 4.6, m.z, { col: 0x2b2b2b, seg: 10 });
        const fz = m.face === 0 ? 1 : -1; // lights face the approaching traffic
        for (const s of [-1, 1]) { kit.box('paint', 0.55, 0.55, 0.05, m.x + s * 0.6, g + 3.1, m.z + fz * 0.05, { col: 0x111 }); lamps.push({ x: m.x + s * 0.6, y: g + 3.1, z: m.z + fz * 0.12, sx: 0.28, sy: 0.28, sz: 0.06, cross: c.id, side: s }); }
        kit.boxOn('metal', 0.5, 0.6, 0.6, m.x + m.arm * 0.5, g + 0.6, m.z, { col: 0x8e9294 });
        arms.push({ cross: c.id, px: m.x + m.arm * 0.5, py: g + 1.25, pz: m.z + 0.35 * -fz, dir: m.arm, len: half + 0.6 }); }
    }
    this.lamps = inst(new THREE.SphereGeometry(0.5, 10, 6), mats.lens, lamps.map((l) => ({ ...l, col: 0x200404 })), 'town:xlights'); this.lampList = lamps; group.add(this.lamps);
    const ag = colGeo(Array.from({ length: 8 }, (_, i) => [BOX, { x: i + 0.5, sx: 1.0, sy: 0.12, sz: 0.1 }, i % 2 ? 0xf2f2ee : 0xc4161c])); // 8 m striped arm, pivot at x = 0
    this.armList = arms; this.arms = new THREE.InstancedMesh(ag, mats.vcol, arms.length); this.arms.frustumCulled = false; this.arms.name = 'town:gates'; group.add(this.arms); this.setArms();
    // rolling stock: one instanced mesh per car type (shared by the running train and the cut on the siding)
    this.types = {}; for (const [k, d] of Object.entries(CARS)) { const geo = colGeo(d.parts()); geo.computeVertexNormals(); const im = new THREE.InstancedMesh(geo, mats.vcol, 80); im.count = 0; im.frustumCulled = false; im.name = 'town:train_' + k; group.add(im); this.types[k] = im; }
    this.parked = []; for (let i = 0; i < 7; i++) this.parked.push({ type: 'hopper', x: S.x1 - 10 - i * 18.6, z: S.z });
    this.headlight = null; this.placeCars();
    this.bell = 0;
    G.bus.on('clock:minute', ({ time }) => { for (const s of R.schedule) if (s.at === time && !this.train) this.spawn(s.dir, s.cars); });
    const wake = () => { this.ensureAudio(); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  }
  setArms() { this.armList.forEach((a, i) => { const ang = (1 - (this.cross[a.cross]?.gate || 0)) * (PI / 2 - 0.08); _e.set(0, a.dir > 0 ? 0 : PI, ang); _q.setFromEuler(_e); _m.compose(_p.set(a.px, a.py, a.pz), _q, _s.set(a.len / 8, 1, 1)); this.arms.setMatrixAt(i, _m); }); this.arms.instanceMatrix.needsUpdate = true; }
  spawn(dir = 1, cars = 40) {
    srand(Math.floor(this.G.clock.t)); const list = [{ type: 'loco' }, { type: 'loco' }];
    for (let i = 0; i < cars; i++) { const r = rnd(); list.push({ type: r < 0.6 ? 'hopper' : r < 0.8 ? 'box' : 'tank' }); }
    let off = 0; for (const c of list) { c.off = off + CARS[c.type].len / 2; off += CARS[c.type].len + 0.9; }
    this.train = { dir, list, length: off, head: dir > 0 ? L.RAIL.x0 - 10 : L.RAIL.x1 + 10, speed: L.RAIL.speedMs, horn: {} };
    this.G.bus.emit('town:train', { phase: 'approaching', dir, cars });
  }
  placeCars() {
    const counts = {}; for (const k in this.types) counts[k] = 0;
    const put = (type, x, z, yaw) => { const im = this.types[type]; if (counts[type] >= 80) return; _e.set(0, yaw, 0); _q.setFromEuler(_e); _m.compose(_p.set(x, TOP, z), _q, _s.set(1, 1, 1)); im.setMatrixAt(counts[type]++, _m); };
    for (const c of this.parked) put(c.type, c.x, c.z, 0);
    const T = this.train; if (T) for (const c of T.list) { const x = T.head - T.dir * c.off; if (x < L.RAIL.x0 - 20 || x > L.RAIL.x1 + 20) continue; put(c.type, x, RZ, T.dir > 0 ? 0 : PI); }
    for (const [k, im] of Object.entries(this.types)) { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; }
  }
  // crossing state for vehicles / places: { down, active }
  crossing(id) { const c = this.cross[id]; return c ? { active: c.active, down: c.gate > 0.5, gate: c.gate } : null; }
  update(dt, cam) {
    const T = this.train; const R = L.RAIL;
    if (T) { T.head += T.dir * T.speed * dt; const tail = T.head - T.dir * T.length;
      if ((T.dir > 0 && tail > R.x1 + 20) || (T.dir < 0 && tail < R.x0 - 20)) { this.train = null; this.G.bus.emit('town:train', { phase: 'gone', dir: T.dir }); }
      this.placeCars();
      // horn: 2 long, 1 short, 1 long, starting ~ 16 s before the first crossing on its way
      const first = T.dir > 0 ? Math.min(...R.crossings.map((c) => c.x)) : Math.max(...R.crossings.map((c) => c.x));
      const dist = (first - T.head) * T.dir;
      if (!T.horn.started && dist < T.speed * 16 && dist > 0) { T.horn.started = true; this.hornQ = [[0, 2.2], [2.8, 2.2], [5.6, 0.8], [6.8, 6.5]].map(([a, d]) => ({ at: a, dur: d })); this.hornT = 0; }
    }
    // crossings
    for (const c of Object.values(this.cross)) {
      let active = false; if (this.train) { const t = this.train; const tail = t.head - t.dir * t.length; active = t.dir > 0 ? t.head > c.x - t.speed * R.warnSeconds && tail < c.x + R.clearSeconds * t.speed : t.head < c.x + t.speed * R.warnSeconds && tail > c.x - R.clearSeconds * t.speed; }
      if (active !== c.active) { c.active = active; c.t = 0; this.G.bus.emit('town:crossing', { id: c.id, active }); }
      c.t += dt; const target = c.active && c.t > 4 ? 1 : 0; const was = c.gate > 0.5; c.gate += Math.sign(target - c.gate) * Math.min(Math.abs(target - c.gate), dt / 7); if ((c.gate > 0.5) !== was) this.G.bus.emit('town:crossing', { id: c.id, down: c.gate > 0.5 });
    }
    this.setArms();
    const ph = (performance.now() / 1000) % 1.1 < 0.55; const on = new THREE.Color(); this.lampList.forEach((l, i) => { const c = this.cross[l.cross]; const lit = c.active && ((l.side > 0) === ph); this.lamps.setColorAt(i, on.setRGB(lit ? 9 : 0.12, lit ? 0.5 : 0.01, lit ? 0.3 : 0.01)); }); this.lamps.instanceColor.needsUpdate = true;
    this.sound(dt, cam);
  }
  // ---------------- audio ----------------
  ensureAudio() { if (this.audio || this.G.settings?.get?.('town.sound') === false) return; try { const ac = new AudioContext(); const master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
      const n = ac.sampleRate * 2; const buf = ac.createBuffer(1, n, ac.sampleRate); const d = buf.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160; const rg = ac.createGain(); rg.gain.value = 0; src.connect(lp).connect(rg).connect(master); src.start();
      this.audio = { ac, master, rumble: rg, horn: null }; } catch (e) { this.audio = null; } }
  gainAt(x, z, cam, k = 18) { const d = Math.hypot(x - cam.x, z - cam.z); return d > 450 ? 0 : 1 / (1 + Math.pow(d / k, 1.4)); }
  sound(dt, cam) {
    const A = this.audio; if (!A || A.ac.state !== 'running') { if (A && A.ac.state === 'suspended') A.ac.resume().catch(() => {}); return; }
    const muted = this.G.settings?.get?.('town.sound') === false; A.master.gain.value = muted ? 0 : 0.5; if (muted) return;
    const now = A.ac.currentTime;
    // bells: ding every 0.5 s at each active crossing
    this.bell += dt; if (this.bell > 0.5) { this.bell = 0; for (const c of Object.values(this.cross)) if (c.active) { const gn = this.gainAt(c.x, RZ, cam, 12) * 0.35; if (gn < 0.003) continue;
      for (const [f, a] of [[1180, 1], [2650, 0.35]]) { const o = A.ac.createOscillator(); o.frequency.value = f; const gg = A.ac.createGain(); gg.gain.setValueAtTime(gn * a, now); gg.gain.exponentialRampToValueAtTime(0.0001, now + 0.4); o.connect(gg).connect(A.master); o.start(now); o.stop(now + 0.42); } } }
    const T = this.train;
    // rumble: nearest point of the train
    let rg = 0; if (T) { const tail = T.head - T.dir * T.length; const lo = Math.min(T.head, tail); const hi = Math.max(T.head, tail); const nx = Math.max(lo, Math.min(hi, cam.x)); rg = this.gainAt(nx, RZ, cam, 25) * 0.9; }
    A.rumble.gain.setTargetAtTime(rg, now, 0.3);
    // horn
    if (T && this.hornQ.length) { this.hornT += dt; const q = this.hornQ[0]; const gn = this.gainAt(T.head, RZ, cam, 40) * 0.25;
      if (this.hornT >= q.at && !q.on) { q.on = true; const os = [311, 370, 466].map((f) => { const o = A.ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; return o; }); const lp = A.ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; const gg = A.ac.createGain();
        gg.gain.setValueAtTime(0, now); gg.gain.linearRampToValueAtTime(gn, now + 0.08); gg.gain.setValueAtTime(gn, now + q.dur - 0.1); gg.gain.linearRampToValueAtTime(0, now + q.dur); for (const o of os) { o.connect(lp); o.start(now); o.stop(now + q.dur + 0.05); } lp.connect(gg).connect(A.master); }
      if (this.hornT >= q.at + q.dur) this.hornQ.shift(); }
  }
}
