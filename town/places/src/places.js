// The enterable businesses: each interior is a self-contained Group built by interiors.js in its own room frame and
// attached inside the town's building shell at the town's door (modules/town builds the walls, door opening, empty floor
// and an interior lining "for the places module to dress"). Without the town (harness / town not merged yet) a plain
// placeholder shell is built at the same rect so everything still works. Handles: frames (local room <-> world),
// opening hours, lazy build + bake, lamps/daylight on the baked interior, the "inside" lighting mode (sun dimmed,
// interior reflection probe), floor height, zones, furniture colliders, closed doors, gas pumps, interactables.
import * as THREE from 'three';
import { BUILDERS } from './interiors.js';
import { interiorEnv } from './kit.js';
import { T } from './tex.js';

const INSET = 0.36; // town wall 0.30 + lining 0.04 + gap
const GROUND = -0.15;
const PI = Math.PI;
export const hm = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ---------------- town data: live module, its data file, or the bundled snapshot
export async function loadTown(G, data) {
  let roads = G.modules.town?.api?.roads?.() || G.modules.town?.roads || G.town?.roads || null;
  if (!roads) for (const u of ['../../town/data/roads.json', '../../town/web/data/roads.json']) {
    try { const r = await fetch(new URL(u, import.meta.url)); if (r.ok) { roads = await r.json(); break; } } catch { /* next */ }
  }
  const out = {};
  for (const [id, cfg] of Object.entries(data.places)) {
    const tp = roads?.places?.find((p) => p.id === id); const te = roads?.entrances?.find((e) => e.placeId === id); const fb = data.fallbackEntrances.find((e) => e.placeId === id);
    const rect = tp?.rect || fb.rect; const door = tp?.door ? { face: tp.door.face, at: tp.door.at, w: tp.door.w } : { face: fb.door.face, at: fb.door.face === 'n' || fb.door.face === 's' ? fb.door.x : fb.door.z, w: fb.door.w };
    out[id] = { id, cfg, rect, door, h: tp?.h || 4.2, hours: tp?.hours || cfg.hours, entrance: te ? { x: te.x, z: te.z, node: te.sidewalkNode } : { x: fb.x, z: fb.z }, fromTown: !!tp, canopy: fb.canopy || null };
  }
  return { roads, places: out, fromTown: !!roads };
}

// ---------------- room frame: local x across the door wall, local z = inward, origin on the inner face of the door wall
export function frameFor(rect, door, inset = INSET) {
  const [x0, z0, x1, z1] = rect; const f = { e: [-1, 0], w: [1, 0], s: [0, -1], n: [0, 1] }[door.face];
  const along = door.face === 'n' || door.face === 's';
  const fx = door.face === 'e' ? x1 : door.face === 'w' ? x0 : (x0 + x1) / 2; const fz = door.face === 's' ? z1 : door.face === 'n' ? z0 : (z0 + z1) / 2;
  const o = { x: fx + f[0] * inset, z: fz + f[1] * inset }; const ax = [f[1], -f[0]]; const rotY = Math.atan2(f[0], f[1]);
  const W = (along ? x1 - x0 : z1 - z0) - 2 * inset; const D = (along ? z1 - z0 : x1 - x0) - 2 * inset;
  const dw = along ? { x: door.at, z: fz } : { x: fx, z: door.at }; const doorX = (dw.x - o.x) * ax[0] + (dw.z - o.z) * ax[1];
  return {
    o, f, ax, rotY, W, D, doorX,
    toWorld: (lx, lz) => ({ x: o.x + ax[0] * lx + f[0] * lz, z: o.z + ax[1] * lx + f[1] * lz }),
    toLocal: (x, z) => ({ x: (x - o.x) * ax[0] + (z - o.z) * ax[1], z: (x - o.x) * f[0] + (z - o.z) * f[1] }),
    yaw: (ly) => ly + rotY,
    box: (mn, mx, y0) => { const a = this_tw(o, ax, f, mn[0], mn[2]); const b = this_tw(o, ax, f, mx[0], mx[2]); return { min: [Math.min(a.x, b.x), y0 + mn[1], Math.min(a.z, b.z)], max: [Math.max(a.x, b.x), y0 + mx[1], Math.max(a.z, b.z)] }; },
    rect2: (lx0, lz0, lx1, lz1) => { const a = this_tw(o, ax, f, lx0, lz0); const b = this_tw(o, ax, f, lx1, lz1); return [Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)]; },
  };
}
const this_tw = (o, ax, f, lx, lz) => ({ x: o.x + ax[0] * lx + f[0] * lz, z: o.z + ax[1] * lx + f[1] * lz });

// ---------------- hours
export function hoursFor(p, G, t = G.clock.t) {
  const cfg = p.cfg; const wd = G.clock.weekday(t); const md = G.clock.minuteOfDay(t);
  const span = (day) => { if ((cfg.closed || []).includes(day)) return null; if (day === 'Sat' && cfg.satHours) return cfg.satHours; return p.hours; };
  const inSpan = (sp, m, prevDay) => { if (!sp) return false; const a = hm(sp[0]); let b = hm(sp[1]); if (b <= a) b += 1440; return prevDay ? m + 1440 >= a && m + 1440 < b : m >= a && m < b; };
  const today = span(wd); const yday = span(WD[(WD.indexOf(wd) + 6) % 7]);
  return inSpan(today, md, false) || inSpan(yday, md, true);
}
export function hoursText(p, G) {
  const cfg = p.cfg; const h = p.hours; if (h[0] === '00:00' && (h[1] === '24:00' || h[1] === '00:00')) return 'Open 24 hours';
  const fmt = (s) => { const m = hm(s) % 1440; const H = Math.floor(m / 60); return `${(H + 11) % 12 + 1}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}${H < 12 ? 'am' : 'pm'}`; };
  let t = `${fmt(h[0])}-${fmt(h[1])}`; if (cfg.satHours) t += `, Sat ${fmt(cfg.satHours[0])}-${fmt(cfg.satHours[1])}`; if (cfg.closed?.length) t += `, closed ${cfg.closed.join('/')}`; return t;
}
export function nextOpen(p, G) { for (let k = 1; k < 60 * 24 * 8; k += 15) { const t = G.clock.t + k; if (hoursFor(p, G, t)) { const days = Math.floor(t / 1440) - Math.floor(G.clock.t / 1440); return (days === 0 ? '' : days === 1 ? 'tomorrow ' : G.clock.weekday(t) + ' ') + G.clock.time(Math.ceil(t / 15) * 15); } } return 'not soon'; }

// ---------------- the controller
export function makePlaces(G, P) {
  const THREE_ = THREE; void THREE_;
  const list = []; const byId = new Map();
  let sun = null; let coreEnv = null; let envOn = null; let insideId = null;
  const findSun = () => sun || (sun = G.scene.children.find((o) => o.isDirectionalLight)) || null;

  function add(def) {
    const fr = frameFor(def.rect, def.door); const floorY = GROUND + 0.07;
    const p = { ...def, name: def.cfg.name, kind: def.cfg.kind, fr, floorY, group: null, built: false, open: false, handles: [], colliders: [], shell: null, glow: [], views: [], night: null, L: null, env: null, room: null, doorBlock: null };
    const inner = fr.rect2(-fr.W / 2, 0, fr.W / 2, fr.D); p.inner = inner; p.center = { x: (inner[0] + inner[2]) / 2, z: (inner[1] + inner[3]) / 2 };
    list.push(p); byId.set(p.id, p); return p;
  }

  // ---------------- build an interior (bake on first need)
  function build(p) {
    if (p.built) return p; const t0 = performance.now();
    const B = BUILDERS[p.kind]; const res = B(p.id, p.fr.W, p.fr.D, p.fr.doorX, { ...p.cfg, doorW: p.door.w });
    const g = res.room.finish(); g.position.set(p.fr.o.x, p.floorY, p.fr.o.z); g.rotation.y = p.fr.rotY; g.updateMatrixWorld(true);
    g.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } }); g.updateMatrixWorld(true);
    G.scene.add(g); p.group = g; p.room = res.room; p.L = res.L; p.glow = res.glow; p.views = res.views; p.envCfg = res.env; p.key = res.key; p.built = true;
    p.mats = Object.values(res.room.mats).map((m) => m.material).filter((m, i, a) => a.indexOf(m) === i);
    for (const s of res.room.solids) { const r = p.fr.rect2(s[0], s[1], s[2], s[3]); p.colliders.push(G.world.addCollider([r[0], r[1], r[2], r[3], p.floorY + s[4]])); }
    for (const b of res.L.boxes) {
      const wb = p.fr.box(b.min, b.max, p.floorY);
      p.handles.push(G.interact.register({ id: `places:${p.id}:${b.id}`, kind: 'thing', name: b.name, box: wb, reach: b.reach || 2.6, prompts: { ...b.prompts, inspect: b.steal ? 'Pocket something' : null },
        enabled: () => (b.always || p.open) && P.current() === p, onUse: (ctx) => P.act(p, b, ctx), onInspect: b.steal ? () => P.crime?.shoplift(p, b) : undefined }));
    }
    // sit spots: one per booth seat / stool
    (res.L.seats || []).forEach((s, i) => { const w = p.fr.toWorld(s.x, s.z);
      p.handles.push(G.interact.register({ id: `places:${p.id}:seat${i}`, kind: 'thing', name: s.stool ? 'Stool' : 'Booth seat', sphere: { center: [w.x, p.floorY + s.h + 0.1, w.z], r: 0.28 }, reach: 2.2, prompts: { use: 'Sit down' },
        enabled: () => P.current() === p && !P.seatTaken(p, i), onUse: () => P.sit(p, i) })); });
    p.bakeMs = performance.now() - t0; p.verts = res.room.verts;
    console.info(`[places] built ${p.id}: ${p.verts} verts, ${g.children.length} meshes, ${p.bakeMs.toFixed(0)} ms`);
    G.bus.emit('places:built', { id: p.id, ms: p.bakeMs });
    P.onBuilt?.(p);
    return p;
  }
  // local helpers for other parts
  const W = (p, lx, lz) => p.fr.toWorld(lx, lz);
  const spot = (p, s) => { const w = p.fr.toWorld(s.x, s.z); return { x: w.x, z: w.z, yaw: p.fr.yaw(s.yaw ?? 0) }; };

  // ---------------- placeholder shells (no town): 4 walls with the door gap + roof + floor, colliders, zone
  function placeholderShell(p) {
    const [x0, z0, x1, z1] = p.rect; const h = p.h; const t = 0.3; const g = new THREE.Group(); g.name = 'places:shell:' + p.id;
    const m = new THREE.MeshStandardMaterial({ color: { diner: 0xd9d4c6, gas: 0xcfc8ba, bar: 0x5a3f33, hardware: 0xcfc8ba, bank: 0xb2715a }[p.kind] || 0xcccccc, roughness: 0.9 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.95 });
    const bx = (a, b, c, d, y0, y1, mat = m) => { const geo = new THREE.BoxGeometry(c - a, y1 - y0, d - b); geo.translate((a + c) / 2, (y0 + y1) / 2, (b + d) / 2); const me = new THREE.Mesh(geo, mat); me.castShadow = me.receiveShadow = true; g.add(me); };
    const y0 = GROUND - 0.1, y1 = GROUND + h; const D = p.door; const dw = D.w / 2;
    const wall = (face) => { const alongX = face === 'n' || face === 's'; const A0 = alongX ? x0 : z0; const A1 = alongX ? x1 : z1; const segs = face === D.face ? [[A0, D.at - dw], [D.at + dw, A1]] : [[A0, A1]];
      for (const [a, b] of segs) { if (b - a < 0.01) continue; const r = face === 'n' ? [a, z0, b, z0 + t] : face === 's' ? [a, z1 - t, b, z1] : face === 'w' ? [x0, a, x0 + t, b] : [x1 - t, a, x1, b]; bx(r[0], r[1], r[2], r[3], y0, y1); p.colliders.push(G.world.addCollider([r[0], r[1], r[2], r[3], y1])); }
      if (face === D.face) { const r = face === 'n' ? [D.at - dw, z0, D.at + dw, z0 + t] : face === 's' ? [D.at - dw, z1 - t, D.at + dw, z1] : face === 'w' ? [x0, D.at - dw, x0 + t, D.at + dw] : [x1 - t, D.at - dw, x1, D.at + dw]; bx(r[0], r[1], r[2], r[3], GROUND + 2.3, y1); } };
    for (const f of ['n', 's', 'e', 'w']) wall(f);
    bx(x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3, y1, y1 + 0.3, roof);
    // the sign over the door
    const s = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6, p.name.length * 0.32 + 1), 0.7), new THREE.MeshBasicMaterial({ map: T.sign('ext:' + p.id, [p.name.toUpperCase()], { bg: '#1a1a1a', color: '#f3e2b8', w: 512, h: 96 }) }));
    const dp = D.face === 'e' ? [x1 + 0.02, D.at] : D.face === 'w' ? [x0 - 0.02, D.at] : D.face === 's' ? [D.at, z1 + 0.02] : [D.at, z0 - 0.02];
    s.position.set(D.face === 'e' || D.face === 'w' ? dp[0] : dp[0], GROUND + 3.0, D.face === 'e' || D.face === 'w' ? dp[1] : dp[1]); s.rotation.y = { n: PI, s: 0, e: PI / 2, w: -PI / 2 }[D.face]; g.add(s);
    G.scene.add(g); p.shell = g;
  }
  // gas pumps under the canopy (town builds the canopy; nobody builds pumps yet)
  function pumps(p) {
    const cp = p.canopy || { x: (p.rect[0] + p.rect[2]) / 2 - 1, z: p.rect[1] + 13, w: 16, d: 9, h: 4.8 }; const g = new THREE.Group(); g.name = 'places:pumps';
    const body = new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.5 }); const red = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.45 }); const dark = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.6 });
    const scr = new THREE.MeshBasicMaterial({ map: T.sign('pumpscr', ['$3.19', 'REGULAR'], { bg: '#0b1a0b', color: '#7cff7c', w: 128, h: 96 }) });
    p.pumps = [];
    for (const dx of [-cp.w / 4, cp.w / 4]) {
      const x = cp.x + dx, z = cp.z; const island = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 4.4), dark); island.position.set(x, GROUND + 0.09, z); g.add(island);
      const pb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.75, 1.1), body); pb.position.set(x, GROUND + 0.18 + 0.875, z); g.add(pb);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.28, 1.12), red); top.position.set(x, GROUND + 0.18 + 1.75 + 0.14, z); g.add(top);
      for (const s of [-1, 1]) { const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), scr); sc.position.set(x + s * 0.381, GROUND + 1.45, z - 0.2); sc.rotation.y = s * PI / 2; g.add(sc);
        const hose = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), dark); hose.position.set(x + s * 0.42, GROUND + 1.0, z + 0.3); g.add(hose); }
      for (const s of [-1, 1]) { const bo = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0xe8b511, roughness: 0.5 })); bo.position.set(x, GROUND + 0.45, z + s * 2.0); g.add(bo); }
      p.colliders.push(G.world.addCollider([x - 0.6, z - 2.2, x + 0.6, z + 2.2, GROUND + 0.2])); p.colliders.push(G.world.addCollider([x - 0.4, z - 0.6, x + 0.4, z + 0.6, GROUND + 2.2]));
      const id = `places:pump${p.pumps.length + 1}`; const pump = { id, x, z, n: p.pumps.length + 1 }; p.pumps.push(pump);
      p.handles.push(G.interact.register({ id, kind: 'thing', name: `Pump ${pump.n}`, box: { min: [x - 0.9, GROUND, z - 0.7], max: [x + 0.9, GROUND + 2.0, z + 0.7] }, reach: 3.0, prompts: { use: 'Fuel up' }, onUse: () => P.fuel?.atPump(p, pump) }));
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); G.scene.add(g); p.pumpGroup = g;
  }

  // ---------------- closed doors: the town's door lock (G.town.doors.lock); without the town: a collider + a "Closed" sign
  function setDoorClosed(p, closed) {
    if (!!p.doorBlock === closed) return;
    if (closed) {
      if (p.kind === 'bank' && p.cfg.atm24h) { // the vestibule (ATM) stays open; the lobby's inner glass door locks
        if (!p.built) return; const [i0, i1] = p.L.innerDoor; const vz = p.L.vestibule; const a = p.fr.rect2(i0, vz - 0.06, i1, vz + 0.06);
        const rm = G.world.addCollider([a[0], a[1], a[2], a[3], p.floorY + 2.4]);
        const h = G.interact.register({ id: `places:${p.id}:closed`, kind: 'thing', name: 'Lobby - closed', box: p.fr.box([i0, 0, vz - 0.3], [i1, 2.2, vz + 0.1], p.floorY), reach: 2.6, prompts: { use: `Lobby closed - opens ${nextOpen(p, G)} (ATM open 24h)` }, onUse: () => G.hud.toast(`The lobby is closed. Hours: ${hoursText(p, G)}. The ATM is open 24 hours.`, 'info', 4) });
        p.doorBlock = { rm, h }; return;
      }
      const a = p.fr.rect2(p.fr.doorX - p.door.w / 2, -0.5, p.fr.doorX + p.door.w / 2, -0.3); const lock = G.town?.doors?.lock; try { G.town?.doors?.set?.(p.id, false); } catch { /* no town door */ }
      if (lock) { lock(p.id, true, { prompt: `Closed - opens ${nextOpen(p, G)}`, message: `${p.name} is closed. Hours: ${hoursText(p, G)}.` }); p.doorBlock = { town: true }; return; }
      const rm = G.world.addCollider([a[0], a[1], a[2], a[3], p.floorY + 2.3]);
      const box = p.fr.box([p.fr.doorX - p.door.w / 2, 0, -0.75], [p.fr.doorX + p.door.w / 2, 2.2, -0.2], p.floorY);
      const h = G.interact.register({ id: `places:${p.id}:closed`, kind: 'thing', name: `${p.name} - closed`, box, reach: 2.6, prompts: { use: `Closed - opens ${nextOpen(p, G)}` }, onUse: () => G.hud.toast(`${p.name} is closed. Hours: ${hoursText(p, G)}.`, 'info', 4) });
      p.doorBlock = { rm, h };
    } else {
      if (p.doorBlock.town) G.town?.doors?.lock?.(p.id, false); else { p.doorBlock.rm(); p.doorBlock.h.remove(); }
      p.doorBlock = null;
    }
  }

  // ---------------- ground + zones (wrapped outermost on game:ready so the town's own wrap stays underneath)
  function wrapWorld() {
    const w = G.world; if (w.groundAt.__places) return;
    const og = w.groundAt.bind(w); const f = (x, z) => { for (const p of list) { const r = p.inner; if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return p.floorY; } return og(x, z); }; f.__places = true; w.groundAt = f;
    for (const p of list) if (!w.zones.some((z) => z.id === p.id)) { const [x0, z0, x1, z1] = p.rect; w.zones.push({ id: p.id, name: p.name, rect: { x0, z0, x1, z1 }, indoor: true, places: true }); }
  }
  const containsPt = (p, x, z, m = 0) => x > p.inner[0] - m && x < p.inner[2] + m && z > p.inner[1] - m && z < p.inner[3] + m;
  const at = (x, z) => list.find((p) => containsPt(p, x, z)) || null;

  // ---------------- per frame: build when near, visibility, lamps/daylight, inside lighting mode
  let buildQ = performance.now();
  let fill = null;
  function update(dt) { if (list._freeze) return; // tests: hold visibility
    const cam = G.camera.getWorldPosition(_v); const day = G.clock.sun?.day ?? 1; const pp = G.player.position;
    let builtThisFrame = false;
    for (const p of list) {
      const d = Math.hypot(cam.x - p.center.x, cam.z - p.center.z);
      p.open = hoursFor(p, G);
      if (!p.built && !builtThisFrame && (d < 70 || (performance.now() - buildQ > 4000 && G.started))) { build(p); builtThisFrame = true; buildQ = performance.now(); }
      setDoorClosed(p, !p.open);
      if (!p.built) continue;
      // drawn when you're in it, or near enough to see in through the door (outside, in front of the door wall)
      let vis = containsPt(p, cam.x, cam.z, 0.6);
      if (!vis && d < 45) { const l = p.fr.toLocal(cam.x, cam.z); vis = l.z < 0.2 && Math.abs(l.x - p.fr.doorX) < -l.z * 1.8 + p.door.w; }
      p.group.visible = vis; if (!vis) continue;
      const lamp = p.open ? 1 : (p.kind === 'bank' ? 0.25 : 0.08); const dk = day * (p.kind === 'bar' ? 0.6 : 1);
      for (const m of p.mats) { const U = m.userData.places; if (U) { U.lamp.value = lamp; U.day.value = dk; } }
      for (const g of p.glow) { const k = g.material.userData.glowK; g.material.color.setScalar(k * (p.open || g.material.userData.always ? 1 : 0.06)); }
      const night = day < 0.3; if (night !== p.night) { p.night = night; for (const v of p.views) { v.material.map = T.view(v.userData.view.key, night); v.material.needsUpdate = true; } }
    }
    // inside lighting mode
    const here = at(pp.x, pp.z);
    if (here?.built) {
      const s = findSun(); if (s) { s.intensity *= here.kind === 'bar' ? 0.12 : 0.25; s.castShadow = false; }
      // fill for people / dishes (baked surfaces have a black base colour, so this only lights the dynamic things)
      if (!fill) { fill = new THREE.HemisphereLight(0xfff0dc, 0x3a2a20, 0); fill.name = 'places:fill'; G.scene.add(fill); }
      fill.intensity = { bar: 1.7, diner: 1.4, gas: 1.6, hardware: 1.5, bank: 1.4, food: 2.1, gym: 2.1 }[here.kind] ?? 1.4;
      here.env ||= interiorEnv(G.renderer, here.envCfg);
      if (G.scene.environment !== here.env.texture) { if (!list.some((p) => p.env?.texture === G.scene.environment)) coreEnv = G.scene.environment; G.scene.environment = here.env.texture; envOn = here.id; }
    } else if (fill) fill.intensity = 0; /* stays in the scene: no shader recompiles on enter/exit */ if (!here?.built && envOn) { if (G.scene.environment && list.some((p) => p.env?.texture === G.scene.environment)) G.scene.environment = coreEnv; envOn = null; }
    if ((here?.id || null) !== insideId) { const was = insideId; insideId = here?.id || null; if (was) G.bus.emit('places:exit', { id: was }); if (insideId) { G.bus.emit('places:enter', { id: insideId }); P.onEnter?.(here); } }
  }
  const _v = new THREE.Vector3();

  return { list, byId, add, build, placeholderShell, pumps, wrapWorld, at, containsPt, update, spot, W, current: () => (insideId ? byId.get(insideId) : null), hoursFor: (p, t) => hoursFor(p, G, t), hoursText: (p) => hoursText(p, G), nextOpen: (p) => nextOpen(p, G) };
}
