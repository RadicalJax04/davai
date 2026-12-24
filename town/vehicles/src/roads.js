// The road graph the AI drives on. Source: modules/town/data/roads.json (written by the town builder; in the game it
// is served from the town slot) = { nodes:[{id,x,z}], edges:[{a,b,lanes,speed}], parking:[{id,x,z,ry}], sidewalks:[...],
// entrances:[{placeId,x,z,door}] } in game world coordinates. Until it exists a PLACEHOLDER graph around the shop is
// used (the existing road at z -32 plus two side roads), with a placeholder stop sign, traffic light and rail crossing
// drawn by this module (only while the placeholder is active - the town module draws the real ones).
// Read tolerantly: traffic controls may come as node.control / node.stop / node.signal / node.rail, or top-level
// stops / signals / lights / rail / crossings arrays; sidewalks as polylines ([[x,z]..] / {pts|points|path}) or segments.
import * as THREE from 'three';
import { bell } from './audio.js';

const LANE = 1.8; // lane centre offset from the edge centreline (right-hand traffic)
const mps = (s) => (s == null ? 11 : s > 20 ? s * 0.447 : s); // > 20 = mph

export const PLACEHOLDER = {
  placeholder: true,
  nodes: [
    { id: 'W3', x: -58, z: -32 }, { id: 'RX', x: -45, z: -32, control: 'rail' }, { id: 'W2', x: -36, z: -32 }, { id: 'SIG', x: -20, z: -32, control: 'signal' },
    { id: 'S1', x: -20, z: -57 }, { id: 'LOTW', x: -4, z: -32 }, { id: 'LOT', x: 4, z: -32 }, { id: 'E1', x: 30, z: -32 }, { id: 'N1', x: 30, z: -57 }, { id: 'E2', x: 58, z: -32 },
  ],
  edges: [
    { a: 'W3', b: 'RX', lanes: 2, speed: 25 }, { a: 'RX', b: 'W2', lanes: 2, speed: 25 }, { a: 'W2', b: 'SIG', lanes: 2, speed: 25 }, { a: 'SIG', b: 'LOTW', lanes: 2, speed: 25 },
    { a: 'LOTW', b: 'LOT', lanes: 2, speed: 25 }, { a: 'LOT', b: 'E1', lanes: 2, speed: 25 }, { a: 'E1', b: 'E2', lanes: 2, speed: 25 },
    { a: 'SIG', b: 'S1', lanes: 2, speed: 20 }, { a: 'E1', b: 'N1', lanes: 2, speed: 20 },
  ],
  stops: [{ node: 'E1', from: 'N1' }], // the side road stops; the main road has right of way
  parking: [], entrances: [
    { placeId: 'shop', x: 0.5, z: -10.4, door: 0 },
  ],
  sidewalks: [
    [[-58, -27.4], [-23, -27.4], [-23, -12.5], [-14.5, -12.5]], [[-17, -27.4], [-4, -27.4]], [[8, -27.4], [27, -27.4]], [[33, -27.4], [58, -27.4]],
    [[-58, -36.6], [-23, -36.6], [-23, -57]], [[-17, -57], [-17, -36.6], [27, -36.6], [27, -57]], [[33, -57], [33, -36.6], [58, -36.6]],
  ],
};

export class Roads {
  constructor(G, data) {
    this.G = G; this.placeholder = !!data.placeholder; this.raw = data;
    this.nodes = new Map(); for (const n of data.nodes || []) this.nodes.set(String(n.id), { ...n, id: String(n.id), out: [] });
    this.edges = []; this.edgeById = new Map();
    const P = (p) => (Array.isArray(p) ? { x: +p[0], z: +p[1] } : { x: +p.x, z: +p.z });
    for (const e of data.edges || []) { const a = this.nodes.get(String(e.a)); const b = this.nodes.get(String(e.b)); if (!a || !b) continue;
      const E = { id: e.id || `${a.id}-${b.id}`, a: a.id, b: b.id, lanes: e.lanes ?? 2, speed: e.mph != null ? e.mph * 0.447 : mps(e.speed), len: Math.hypot(b.x - a.x, b.z - a.z), oneway: !!e.oneway, name: e.name || null,
        laneOff: e.laneOff ?? LANE, lane_ab: e.lane_ab?.map(P) || null, lane_ba: e.lane_ba?.map(P) || null, cls: e.cls || null };
      this.edges.push(E); this.edgeById.set(E.id, E); a.out.push({ to: b.id, e: E }); if (!E.oneway) b.out.push({ to: a.id, e: E }); }
    // controls: nodeId -> { type: 'stop'|'signal'|'rail', from?: Set(node ids of the approaches that must stop) }
    this.ctrl = new Map();
    const put = (id, type, from) => { id = String(id); const c = this.ctrl.get(id) || { type, from: null }; c.type = type; if (from) (c.from ||= new Set()).add(String(from)); this.ctrl.set(id, c); };
    const otherEnd = (edgeId, node) => { const E = this.edgeById.get(edgeId); return E ? (E.a === node ? E.b : E.a) : null; };
    for (const n of data.nodes || []) {
      const t = n.ctl || n.control || (n.stop ? 'stop' : n.signal || n.light ? 'signal' : n.rail ? 'rail' : null); if (!t || t === 'end') continue;
      if (t === 'stop' && n.stopFrom) { for (const eid of n.stopFrom) { const f = otherEnd(eid, String(n.id)) || eid; put(n.id, 'stop', f); } continue; }
      if (String(t).startsWith('stop:')) { for (const eid of t.slice(5).split(/[,/]/)) put(n.id, 'stop', otherEnd(eid, String(n.id)) || eid); continue; }
      put(n.id, t === 'allstop' ? 'stop' : t === 'light' ? 'signal' : t === 'crossing' ? 'rail' : t);
    }
    for (const s of data.stops || []) put(s.node ?? s.id, 'stop', s.from);
    this.sigDefs = new Map();
    for (const s of [...(data.signals || []), ...(data.lights || [])]) { put(s.node ?? s.id, 'signal'); if (s.phases) this.sigDefs.set(String(s.node), s); }
    const xs = Array.isArray(data.rail) ? data.rail : [...(data.rail?.crossings || []), ...(data.crossings || [])];
    this.crossingNode = new Map(); // town crossing id -> node id
    for (const s of xs) { let node = s.node ?? (s.x != null ? this.nearestNode(s.x, s.z)?.id : s.id); if (!node) continue; put(node, 'rail'); if (s.id) this.crossingNode.set(String(s.id), String(node)); }
    this.parking = (data.parking || []).map((p) => ({ ...p }));
    this.entrances = (data.entrances || []).map((p) => ({ ...p, x: p.x ?? p.door?.x, z: p.z ?? p.door?.z })).filter((p) => p.enterable !== false);
    this.sidewalks = this.normWalks(data.sidewalks);
    this.ends = [...this.nodes.values()].filter((n) => n.out.length === 1 && !n.property);
    this.lotNode = this.nodes.get('P_LOT') || null; // the shop lot drive (town graph)
    this.signalT = 0; this.rail = { active: false, t: 0, next: 50 + Math.random() * 40, nodes: new Map() };
    G.bus.on('town:crossing', (e) => { const node = this.crossingNode.get(String(e.id)) || e.node; if (node) this.rail.nodes.set(String(node), !!e.active); this.rail.active = [...this.rail.nodes.values()].some(Boolean); });
  }
  normWalks(list) {
    const P = (p) => (Array.isArray(p) ? { x: +p[0], z: +p[1] } : { x: +p.x, z: +p.z });
    const out = [];
    if (list && !Array.isArray(list) && list.nodes && list.edges) { // graph form { nodes:[{id,x,z}], edges:[{a,b,kind}] }: one segment per edge
      const N = new Map(list.nodes.map((n) => [String(n.id), P(n)])); this.walkGraph = list;
      for (const e of list.edges) { const a = N.get(String(e.a)), b = N.get(String(e.b)); if (a && b) { const w = [a, b]; w.kind = e.kind || 'sidewalk'; out.push(w); } }
      return out;
    }
    for (const s of list || []) {
      if (Array.isArray(s)) out.push(s.map(P));
      else if (s.pts || s.points || s.path) out.push((s.pts || s.points || s.path).map(P));
      else if (s.a && s.b) out.push([P(s.a), P(s.b)]);
      else if (s.x0 != null) out.push([{ x: s.x0, z: s.z0 }, { x: s.x1, z: s.z1 }]);
    }
    if (!out.length) for (const e of this.edges) { // derive: both sides of every edge, 5.5 m out
      const a = this.nodes.get(e.a), b = this.nodes.get(e.b); const L = e.len || 1; const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; const o = e.lanes * LANE / 2 + 3.6;
      for (const s of [1, -1]) out.push([{ x: a.x + nx * o * s, z: a.z + nz * o * s }, { x: b.x + nx * o * s, z: b.z + nz * o * s }]);
    }
    return out.filter((w) => w.length >= 2);
  }
  nearestNode(x, z) { let best = null, bd = Infinity; for (const n of this.nodes.values()) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } } return best; }
  // shortest path (node ids)
  route(from, to) {
    const dist = new Map([[from, 0]]); const prev = new Map(); const open = new Set([from]);
    while (open.size) { let u = null, du = Infinity; for (const k of open) { const d = dist.get(k); if (d < du) { du = d; u = k; } } open.delete(u); if (u === to) break;
      for (const { to: v, e } of this.nodes.get(u).out) { const nd = du + e.len; if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); open.add(v); } } }
    if (!dist.has(to)) return null; const ids = [to]; while (ids[0] !== from) ids.unshift(prev.get(ids[0])); return ids;
  }
  randomTrip(rng = Math.random) { const ends = this.ends.length >= 2 ? this.ends : [...this.nodes.values()]; const a = ends[Math.floor(rng() * ends.length)]; let b = a; for (let i = 0; i < 8 && b === a; i++) b = ends[Math.floor(rng() * ends.length)]; return this.route(a.id, b.id); }
  edgeOf(a, b) { return this.nodes.get(a)?.out.find((o) => o.to === b)?.e || null; }
  // drivable waypoints along node ids: lane-offset points (right side), with the control info at each node
  lanePath(ids, { startPt = null, endPt = null } = {}) {
    const pts = [];
    for (let i = 0; i < ids.length - 1; i++) {
      const a = this.nodes.get(ids[i]), b = this.nodes.get(ids[i + 1]); const e = this.edgeOf(a.id, b.id); const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const dx = (b.x - a.x) / L, dz = (b.z - a.z) / L; const rx = -dz, rz = dx; // right of travel (x east, z south): (-dz, dx)
      const off = e && e.lanes <= 1 ? 0 : (e?.laneOff ?? LANE); const trim = Math.min(L / 2.5, 6);
      const isStart = i === 0; const isEnd = i === ids.length - 2; const v = e?.speed ?? 11;
      const c = this.ctrl.get(b.id); const applies = c && (!c.from || c.from.has(a.id)); const back = isEnd ? 0 : (c?.type === 'rail' ? 9 : trim);
      // the town gives lane polylines per direction; else offset the centreline
      let lane = e && (e.a === a.id ? e.lane_ab : e.lane_ba); if (!lane || lane.length < 2) lane = [{ x: a.x + rx * off, z: a.z + rz * off }, { x: b.x + rx * off, z: b.z + rz * off }];
      const first = { x: lane[0].x + dx * (isStart ? 0 : trim), z: lane[0].z + dz * (isStart ? 0 : trim) }; const lastP = lane[lane.length - 1];
      pts.push({ ...first, v, node: isStart ? a.id : null });
      for (let k = 1; k < lane.length - 1; k++) pts.push({ x: lane[k].x, z: lane[k].z, v });
      // long straight edges: intermediate points so the look-ahead never cuts across
      const endP = { x: lastP.x - dx * back, z: lastP.z - dz * back }; const seg = Math.hypot(endP.x - first.x, endP.z - first.z);
      if (lane.length === 2 && seg > 30) for (let k = 1; k < Math.floor(seg / 25); k++) { const r = k / Math.floor(seg / 25); pts.push({ x: first.x + (endP.x - first.x) * r, z: first.z + (endP.z - first.z) * r, v }); }
      // approach point before b (where a stop happens) - tagged with the control at b for this approach
      pts.push({ ...endP, v, stopAt: applies ? { node: b.id, type: c.type } : null, node: isEnd ? b.id : null, from: a.id });
    }
    if (startPt) pts.unshift({ ...startPt, v: 5 }); if (endPt) pts.push({ ...endPt, v: 4 });
    return pts;
  }
  // ---------------- signals + the (placeholder) rail crossing state
  update(dt) {
    this.signalT += dt;
    const town = this.G.modules.town?.api;
    if (town?.railActive) this.rail.active = !!town.railActive(); else if (this.placeholder) { // placeholder train every ~1.5-2.5 real minutes
      this.rail.t += dt; if (!this.rail.active && this.rail.t > this.rail.next) { this.rail.active = true; this.rail.t = 0; this.rail.dur = 26; }
      else if (this.rail.active && this.rail.t > this.rail.dur) { this.rail.active = false; this.rail.t = 0; this.rail.next = 90 + Math.random() * 60; } }
    if (this.props) this.props.update(dt);
  }
  // signal at a node for an approach from node `from`: 'green' | 'yellow' | 'red' | 'flashred' (= treat as a stop sign)
  signal(node, from) {
    const town = this.G.modules.town?.api; if (town?.signalState) { const s = town.signalState(node, from); if (s) return s; }
    const def = this.sigDefs.get(node);
    if (def) { // the town's phase table: ns / ew approach edges, seconds per phase, night flash by game time
      const E = this.edgeOf(from, node); const grp = E && def.ew?.includes(E.id) ? 'ew' : 'ns';
      const nf = def.nightFlash; if (nf) { const m = this.G.clock.minuteOfDay(); const hm = (t) => { const [h, mm] = t.split(':').map(Number); return h * 60 + mm; }; const a = hm(nf.from), b = hm(nf.to);
        if (a > b ? m >= a || m < b : m >= a && m < b) return nf[grp] === 'red' ? 'flashred' : 'green'; }
      const T = def.phases.reduce((s, p) => s + p.s, 0); let t = this.signalT % T; for (const p of def.phases) { if (t < p.s) return p[grp]; t -= p.s; } return 'red';
    }
    const n = this.nodes.get(node), f = this.nodes.get(from); if (!n || !f) return 'green'; const main = Math.abs(f.z - n.z) < Math.abs(f.x - n.x); // east-west approach = phase A
    const T = 34; const t = (this.signalT + (n.x * 7 % 11)) % T; const ph = t < 15 ? 'A' : t < 17 ? 'Ay' : t < 32 ? 'B' : 'By';
    if (main) return ph === 'A' ? 'green' : ph === 'Ay' ? 'yellow' : 'red';
    return ph === 'B' ? 'green' : ph === 'By' ? 'yellow' : 'red';
  }
  railActive(node) { if (node && this.rail.nodes.has(String(node))) return this.rail.nodes.get(String(node)); return this.rail.active; }
}

// ---------------- placeholder props (only while the placeholder graph is used): stop sign, signal heads, rail crossing + train
export function placeholderProps(G, roads) {
  const grp = new THREE.Group(); grp.name = 'vehicles:placeholder-roads';
  const pole = new THREE.MeshStandardMaterial({ color: 0x6a6e72, roughness: 0.6, metalness: 0.5 }); const red = new THREE.MeshStandardMaterial({ color: 0xa01515, roughness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.6 }); const dark = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.7 });
  const cyl = (r, h, m) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), m); const box = (x, y, z, m) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
  const add = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; grp.add(o); return o; };
  const lamps = []; const lampMat = (c) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 0.05 });
  for (const [id, c] of roads.ctrl) {
    const n = roads.nodes.get(id);
    if (c.type === 'stop') for (const from of c.from || []) { const f = roads.nodes.get(from); const L = Math.hypot(f.x - n.x, f.z - n.z); const dx = (f.x - n.x) / L, dz = (f.z - n.z) / L; const x = n.x + dx * 6 - dz * 4.2, z = n.z + dz * 6 + dx * 4.2;
      add(cyl(0.04, 2.2, pole), x, -0.15 + 1.1, z); const s = add(new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 8), red), x, -0.15 + 2.3, z); s.rotation.set(Math.PI / 2, Math.atan2(dx, dz), 0, 'YXZ'); }
    if (c.type === 'signal') { for (const a of n.out) { const f = roads.nodes.get(a.to); const L = Math.hypot(f.x - n.x, f.z - n.z); const dx = (f.x - n.x) / L, dz = (f.z - n.z) / L; const x = n.x + dx * 6.5 - dz * 5, z = n.z + dz * 6.5 + dx * 5;
      add(cyl(0.07, 4.4, pole), x, -0.15 + 2.2, z); const head = add(box(0.32, 0.9, 0.25, dark), x, -0.15 + 4.0, z, Math.atan2(dx, dz));
      const ls = ['red', 'yellow', 'green'].map((k, i) => { const m = lampMat({ red: 0xff2a1a, yellow: 0xffb21a, green: 0x2aff6a }[k]); const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m); b.position.set(0, 0.28 - i * 0.28, 0.13); head.add(b); return [k, m]; });
      lamps.push({ node: id, from: a.to, ls }); } }
    if (c.type === 'rail') {
      const rails = new THREE.Group(); const tie = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.12, 0.25), new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.9 }), 40);
      const m4 = new THREE.Matrix4(); for (let i = 0; i < 40; i++) { m4.makeTranslation(n.x, -0.12, -72 + i * 1.3); tie.setMatrixAt(i, m4); } rails.add(tie);
      for (const s of [-0.72, 0.72]) { const r = box(0.08, 0.12, 52, new THREE.MeshStandardMaterial({ color: 0x7a7570, roughness: 0.4, metalness: 0.8 })); r.position.set(n.x + s, -0.03, -46); rails.add(r); }
      grp.add(rails);
      for (const side of [1, -1]) { const x = n.x + 3.2 * side, z = n.z + 6.2 * side; add(cyl(0.06, 3.6, white), x, -0.15 + 1.8, z);
        const cb = add(box(1.3, 0.18, 0.03, white), x, -0.15 + 3.2, z); cb.rotation.set(0, Math.PI / 2, 0.7); const cb2 = add(box(1.3, 0.18, 0.03, white), x, -0.15 + 3.2, z); cb2.rotation.set(0, Math.PI / 2, -0.7);
        const fl = [0, 1].map((k) => { const m = lampMat(0xff2a1a); const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), m); b.position.set(x, -0.15 + 2.5, z + (k ? 0.3 : -0.3)); grp.add(b); return m; });
        const arm = new THREE.Group(); arm.position.set(x - 0.2 * side, -0.15 + 1.0, z); const bar = box(0.08, 0.08, 4.0, white); bar.position.z = -2.0 * side; arm.add(bar); grp.add(arm);
        lamps.push({ rail: true, fl, arm, side }); }
      // placeholder train: a locomotive + boxcars as plain boxes running along x = n.x
      const train = new THREE.Group(); const tm = new THREE.MeshStandardMaterial({ color: 0x3b4a5c, roughness: 0.6, metalness: 0.4 }); const tm2 = new THREE.MeshStandardMaterial({ color: 0x6b3b28, roughness: 0.8 });
      for (let i = 0; i < 6; i++) { const car = box(3.0, 3.6, 15, i ? tm2 : tm); car.position.set(0, 2.0, -i * 16); car.castShadow = true; train.add(car); }
      train.position.set(n.x, -0.15, 200); train.visible = false; grp.add(train); grp.userData.train = train; grp.userData.railNode = n;
    }
  }
  G.scene.add(grp);
  let bellSnd = null; const bellOn = { value: false };
  return {
    group: grp,
    update(dt) {
      for (const L of lamps) {
        if (L.rail) { const on = roads.rail.active; const blink = on && (performance.now() / 500 | 0) % 2; L.fl[0].emissiveIntensity = on && blink ? 4 : 0.05; L.fl[1].emissiveIntensity = on && !blink ? 4 : 0.05;
          L.arm.rotation.x += ((on ? 0 : -Math.PI / 2 * 0.98) * L.side * -1 - L.arm.rotation.x) * Math.min(1, dt * 1.5); continue; }
        const s = roads.signal(L.node, L.from); for (const [k, m] of L.ls) m.emissiveIntensity = s === k ? 5 : 0.05;
      }
      const tr = grp.userData.train; if (tr) { const R = roads.rail; if (R.active && R.t > 7 && R.t < R.dur - 2) { tr.visible = true; tr.position.z = -110 + (R.t - 7) * 16; tr.children.forEach((c) => { c.visible = tr.position.z + c.position.z < -21; }); } else tr.visible = false;
        bellOn.value = R.active; if (R.active && !bellSnd && G.settings.get('vehicles.sound') !== false) bellSnd = bell({ x: grp.userData.railNode.x, z: grp.userData.railNode.z, y: 2 }, bellOn); if (!R.active && bellSnd) { bellSnd.stop(); bellSnd = null; } }
    },
    remove() { G.scene.remove(grp); bellSnd?.stop(); },
  };
}

export async function loadRoads(G) {
  if (new URLSearchParams(location.search).has('veh-placeholder')) return new Roads(G, PLACEHOLDER); // test switch
  for (const url of [new URL('../../town/data/roads.json', import.meta.url).href, '/api/town/roads', new URL('../../../modules/town/data/roads.json', location.href).href]) {
    try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) continue; let j = await r.json(); if (j && j.ok !== undefined && j.data) j = j.data; if (j?.nodes?.length && j?.edges?.length) { console.info('[vehicles] road graph from', url); return new Roads(G, j); } } catch { /* next */ }
  }
  console.info('[vehicles] no town roads.json yet - placeholder road graph');
  return new Roads(G, PLACEHOLDER);
}
