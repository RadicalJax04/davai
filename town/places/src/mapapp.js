// Phone "Map" app: the town from the town's roads.json (roads, sidewalks, lots, park, rail, houses, businesses, the
// shop), every business with its hours and open/closed right now, and "Go here": a glowing floor trail in the
// tutorial's style (amber chevrons + ring + bobbing arrow) along the sidewalk graph (crosswalks included), through the
// shop property with the core nav path, out of the door first if you are inside a business.
import * as THREE from 'three';
import { hm } from './places.js';

const MAX = 64; const SPACING = 0.9;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function makeMap(G, P, roads) {
  const M = { target: null, route: null };
  const SW = roads?.sidewalks; const nodes = new Map((SW?.nodes || []).map((n) => [n.id, n])); const adj = new Map();
  for (const e of SW?.edges || []) { if (!nodes.has(e.a) || !nodes.has(e.b)) continue; const L = e.len || Math.hypot(nodes.get(e.a).x - nodes.get(e.b).x, nodes.get(e.a).z - nodes.get(e.b).z);
    (adj.get(e.a) || adj.set(e.a, []).get(e.a)).push([e.b, L]); (adj.get(e.b) || adj.set(e.b, []).get(e.b)).push([e.a, L]); }
  const link = roads?.propertyLinks?.[0] || { x: 2, z: -26.5, sidewalkNode: 'w105' }; const PROP = roads?.property || { x0: -40, z0: -27.5, x1: 40, z1: 42 };
  const SHOP_DOOR = { x: 0.5, z: -10.2 };

  // ---------------- destinations: every town business (+ the shop)
  M.dests = () => {
    const out = [{ id: 'shop', name: 'Fennimore Precision Medical (the shop)', kind: 'shop', x: SHOP_DOOR.x, z: SHOP_DOOR.z, node: link.sidewalkNode, hours: null, mine: false }];
    for (const e of roads?.entrances || []) {
      const tp = roads.places?.find((p) => p.id === e.placeId); const pl = P.places.byId.get(e.placeId); if (!tp && !pl && !e.enterable) continue; if (!tp) continue;
      out.push({ id: e.placeId, name: tp.name || e.name, kind: tp.kind, x: e.x, z: e.z, door: e.door, node: e.sidewalkNode, hours: tp.hours, mine: !!pl, rect: tp.rect });
    }
    if (!roads) for (const p of P.places.list) out.push({ id: p.id, name: p.name, kind: p.kind, x: p.entrance.x, z: p.entrance.z, node: null, hours: p.hours, mine: true, rect: p.rect });
    return out;
  };
  const openNow = (d) => { if (!d.hours) return null; const pl = P.places.byId.get(d.id); if (pl) return P.places.hoursFor(pl); const m = G.clock.minuteOfDay(); const a = hm(d.hours[0]); let b = hm(d.hours[1]); if (b <= a) b += 1440; return (m >= a && m < b) || (m + 1440 >= a && m + 1440 < b); };
  const hoursTxt = (d) => { const pl = P.places.byId.get(d.id); if (pl) return P.places.hoursText(pl); if (!d.hours) return ''; const f = (s) => { const m = hm(s) % 1440; const H = Math.floor(m / 60); return `${(H + 11) % 12 + 1}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}${H < 12 ? 'am' : 'pm'}`; }; return `${f(d.hours[0])}-${f(d.hours[1])}`; };

  // ---------------- routing
  function dijkstra(a, b) {
    if (!adj.has(a) || !adj.has(b)) return null; const dist = new Map([[a, 0]]); const prev = new Map(); const q = [[0, a]]; const done = new Set();
    while (q.length) { q.sort((x, y) => x[0] - y[0]); const [d, u] = q.shift(); if (done.has(u)) continue; done.add(u); if (u === b) break; for (const [v, w] of adj.get(u) || []) { const nd = d + w; if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); q.push([nd, v]); } } }
    if (!dist.has(b)) return null; const path = []; for (let u = b; u; u = prev.get(u)) path.unshift(nodes.get(u)); return path;
  }
  const nearestNode = (x, z) => { let best = null, bd = Infinity; for (const n of nodes.values()) { if (!adj.has(n.id)) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; best = n; } } return best; };
  const inProp = (x, z) => x > PROP.x0 && x < PROP.x1 && z > PROP.z0 && z < PROP.z1;
  const navPath = (from, to) => { try { const p = G.world.path(from, to); if (p?.length) return p; } catch { /* no path */ } return [to]; };
  M.routeTo = (d) => {
    const pp = G.player.position; const poly = [{ x: pp.x, z: pp.z }]; let startNode = null;
    const here = P.current();
    if (here) { const di = here.fr.toWorld(here.fr.doorX, 0.4); const out = here.fr.toWorld(here.fr.doorX, -1.2); poly.push(di, out); startNode = nodes.get(here.entrance.node) || nearestNode(out.x, out.z); }
    else if (inProp(pp.x, pp.z)) { if (d.id === 'shop') { poly.push(...navPath(pp, SHOP_DOOR)); return poly; } poly.push(...navPath(pp, link)); startNode = nodes.get(link.sidewalkNode); }
    else startNode = nearestNode(pp.x, pp.z);
    const endNode = d.node ? nodes.get(d.node) : nearestNode(d.x, d.z);
    const mid = startNode && endNode ? dijkstra(startNode.id, endNode.id) : null; if (mid) poly.push(...mid.map((n) => ({ x: n.x, z: n.z })));
    if (d.id === 'shop') { poly.push({ x: link.x, z: link.z }, ...navPath(link, SHOP_DOOR)); } else { poly.push({ x: d.x, z: d.z }); if (d.door) poly.push({ x: d.door.x, z: d.door.z }); }
    return poly;
  };

  // ---------------- the trail (tutorial look)
  const shape = new THREE.Shape(); shape.moveTo(0.26, 0); shape.lineTo(-0.16, -0.24); shape.lineTo(-0.04, 0); shape.lineTo(-0.16, 0.24); shape.closePath();
  const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const trail = new THREE.InstancedMesh(geo, mat, MAX); trail.count = 0; trail.frustumCulled = false; trail.renderOrder = 10; trail.name = 'places:trail'; trail.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 10;
  const arrow = new THREE.Group(); const am = new THREE.MeshBasicMaterial({ color: 0xffd60a, toneMapped: false });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 4), am); cone.rotation.x = Math.PI; cone.position.y = 0.13; const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 6), am); stem.position.y = 0.38; arrow.add(cone, stem);
  for (const o of [trail, ring, arrow]) { o.visible = false; G.scene.add(o); } M.trail = trail;
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0); const s1 = new THREE.Vector3(1, 1, 1); const pos = new THREE.Vector3(); const col = new THREE.Color();
  let pts = []; let lastFrom = null; let reT = 0;
  function resample(poly) { pts = []; let carry = 1.2; for (let i = 1; i < poly.length && pts.length < MAX; i++) { const a = poly[i - 1], b = poly[i]; const dx = b.x - a.x, dz = b.z - a.z; const L = Math.hypot(dx, dz); if (L < 1e-4) continue; let d = carry; while (d <= L && pts.length < MAX) { pts.push({ x: a.x + dx * d / L, z: a.z + dz * d / L, yaw: Math.atan2(-dz, dx) }); d += SPACING; } carry = d - L; } }
  M.go = (d) => { M.target = d; lastFrom = null; reT = 0; G.hud.toast(`Route to ${d.name}: follow the arrows.`, 'info', 3); G.bus.emit('places:waypoint', { id: d.id }); G.hud.setStatus('places-route', `Going to ${d.name.replace(/ \(.*\)/, '')}`); };
  M.clear = () => { M.target = null; M.route = null; trail.visible = ring.visible = arrow.visible = false; G.hud.setStatus('places-route', null); };
  M.update = (dt) => {
    const d = M.target; if (!d || !G.started) return; const p = G.player.position; reT -= dt;
    if (!lastFrom || Math.hypot(p.x - lastFrom.x, p.z - lastFrom.z) > 1.0) { if (reT <= 0) { M.route = M.routeTo(d); resample(M.route); lastFrom = { x: p.x, z: p.z }; reT = 0.5; } }
    const end = d.door || d; const dist = Math.hypot(p.x - end.x, p.z - end.z);
    if (dist < 1.6 || (d.id !== 'shop' && P.current()?.id === d.id)) { G.hud.toast(`You're at ${d.name.replace(/ \(.*\)/, '')}.`, 'good', 3); M.clear(); return; }
    const t = performance.now() / 1000; trail.visible = pts.length > 0; trail.count = pts.length;
    for (let i = 0; i < pts.length; i++) { const c = pts[i]; pos.set(c.x, Math.max(G.world.groundAt(c.x, c.z), -0.08) + 0.04, c.z); /* town sidewalks/terrain sit at about -0.08 */ q.setFromAxisAngle(up, c.yaw); m4.compose(pos, q, s1); trail.setMatrixAt(i, m4);
      const w = 0.55 + 0.45 * Math.sin(t * 4 - i * 0.55); const fade = Math.min(1, (MAX - i) / 10); col.setRGB(1.0 * w * fade, 0.84 * w * fade, 0.04 * w * fade); trail.setColorAt(i, col); }
    trail.instanceMatrix.needsUpdate = true; trail.instanceColor.needsUpdate = true;
    ring.visible = arrow.visible = true; const gy = G.world.groundAt(end.x, end.z); ring.position.set(end.x, gy + 0.04, end.z); ring.scale.setScalar(1 + 0.08 * Math.sin(t * 3)); arrow.position.set(end.x, gy + 2.3 + 0.12 * Math.sin(t * 2.4), end.z); arrow.rotation.y = t;
  };

  // ---------------- the phone app
  const B = { x0: -130, z0: -160, x1: 160, z1: 130 };
  M.render = (el) => {
    const W = 350, H = Math.round(W * (B.z1 - B.z0) / (B.x1 - B.x0)); const sx = (x) => (x - B.x0) / (B.x1 - B.x0) * W; const sz = (z) => (z - B.z0) / (B.z1 - B.z0) * H; const s = W / (B.x1 - B.x0);
    const ds = M.dests(); const pp = G.player.position;
    el.innerHTML = `<div class="pl-map"><canvas width="${W * 2}" height="${H * 2}" style="width:${W}px;height:${H}px"></canvas>
      <div class="pl-map-key"><span><i style="background:#ffc542"></i>open</span><span><i style="background:#6b6f76"></i>closed</span><span><i style="background:#4fc3f7"></i>you</span><span><i style="background:#ffd60a;height:3px"></i>route</span></div>
      ${M.target ? `<div class="pl-map-route">Going to <b>${esc(M.target.name)}</b> <button data-clear>Clear route</button></div>` : ''}
      <div class="pl-map-list">${ds.map((d, i) => { const o = openNow(d); const dist = Math.hypot(d.x - pp.x, d.z - pp.z); return `<div class="pl-map-row"><div><b>${esc(d.name)}</b><div class="dim">${d.hours ? esc(hoursTxt(d)) + ' - ' : ''}${o == null ? '' : o ? '<span class="ok">open now</span>' : '<span class="no">closed</span>'} - ${dist / 1609 < 0.1 ? Math.round(dist * 3.28) + ' ft' : (dist / 1609).toFixed(2) + ' mi'}${d.mine || d.id === 'shop' ? '' : ' - <i>not open to visitors yet</i>'}</div></div><button data-go="${i}">Go here</button></div>`; }).join('')}</div></div>`;
    const x = el.querySelector('canvas').getContext('2d'); x.scale(2, 2);
    x.fillStyle = '#e9e6df'; x.fillRect(0, 0, W, H);
    // park, lots, property, rail
    if (roads?.park) { const r = roads.park.rect; x.fillStyle = '#bcd5a8'; x.fillRect(sx(r[0]), sz(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s); const pd = roads.park.pond; if (pd) { x.fillStyle = '#9cc3dc'; x.beginPath(); x.ellipse(sx(pd.x), sz(pd.z), pd.rx * s, pd.rz * s, 0, 0, 7); x.fill(); } }
    x.fillStyle = '#d3d0c9'; for (const l of roads?.lots || []) { const r = l.rect; x.fillRect(sx(r[0]), sz(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s); }
    x.fillStyle = '#cfe0ef'; x.fillRect(sx(PROP.x0), sz(PROP.z0), (PROP.x1 - PROP.x0) * s, (PROP.z1 - PROP.z0) * s); x.strokeStyle = '#7da3c4'; x.strokeRect(sx(PROP.x0), sz(PROP.z0), (PROP.x1 - PROP.x0) * s, (PROP.z1 - PROP.z0) * s);
    x.fillStyle = '#6d8fae'; x.fillRect(sx(-15), sz(-12), 30 * s, 24 * s);
    if (roads?.rail) { const R = roads.rail; x.strokeStyle = '#7a6a5a'; x.lineWidth = 2; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(sx(R.x0), sz(R.z)); x.lineTo(sx(R.x1), sz(R.z)); x.stroke(); x.setLineDash([]); }
    // roads
    const RN = new Map((roads?.nodes || []).map((n) => [n.id, n])); x.lineCap = 'round';
    for (const e of roads?.edges || []) { const a = RN.get(e.a), b = RN.get(e.b); if (!a || !b) continue; x.strokeStyle = '#8b8d90'; x.lineWidth = Math.max(2, e.width * s); x.beginPath(); x.moveTo(sx(a.x), sz(a.z)); x.lineTo(sx(b.x), sz(b.z)); x.stroke(); }
    for (const e of roads?.edges || []) { const a = RN.get(e.a), b = RN.get(e.b); if (!a || !b) continue; x.strokeStyle = '#f2e9c9'; x.lineWidth = 0.6; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(sx(a.x), sz(a.z)); x.lineTo(sx(b.x), sz(b.z)); x.stroke(); x.setLineDash([]); }
    x.strokeStyle = '#c9c5bb'; x.lineWidth = 1; for (const e of SW?.edges || []) { const a = nodes.get(e.a), b = nodes.get(e.b); if (!a || !b) continue; x.beginPath(); x.moveTo(sx(a.x), sz(a.z)); x.lineTo(sx(b.x), sz(b.z)); x.stroke(); }
    x.fillStyle = '#b9b2a6'; for (const h of roads?.houses || []) { const r = h.rect; x.fillRect(sx(r[0]), sz(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s); }
    // businesses
    x.font = '600 9px system-ui, sans-serif'; x.textAlign = 'center';
    for (const d of ds) { if (!d.rect) continue; const r = d.rect; const o = openNow(d); x.fillStyle = o ? '#ffc542' : '#6b6f76'; x.fillRect(sx(r[0]), sz(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s); x.strokeStyle = '#3a3a3a'; x.lineWidth = 0.8; x.strokeRect(sx(r[0]), sz(r[1]), (r[2] - r[0]) * s, (r[3] - r[1]) * s);
      x.fillStyle = '#1f2328'; x.fillText(d.name.replace(/ \(.*\)/, '').replace(/^(The |Pierceton )/, ''), sx((r[0] + r[2]) / 2), sz(r[1]) - 3); }
    x.fillStyle = '#1f2328'; x.fillText('FPM (shop)', sx(0), sz(-12) - 3);
    if (roads?.park) x.fillText(roads.park.name, sx((roads.park.rect[0] + roads.park.rect[2]) / 2), sz(roads.park.rect[3]) - 4);
    // route + you
    const route = M.target ? (M.route || M.routeTo(M.target)) : null; if (route) { x.strokeStyle = '#ffd60a'; x.lineWidth = 3; x.beginPath(); route.forEach((q, i) => (i ? x.lineTo(sx(q.x), sz(q.z)) : x.moveTo(sx(q.x), sz(q.z)))); x.stroke(); }
    const yw = G.player.yaw; x.save(); x.translate(sx(pp.x), sz(pp.z)); x.rotate(-yw); x.fillStyle = '#4fc3f7'; x.strokeStyle = '#0b3954'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 5); x.lineTo(0, 2.5); x.lineTo(-5, 5); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.fillStyle = '#555'; x.textAlign = 'left'; x.fillText('N', 8, 14); x.beginPath(); x.moveTo(11, 18); x.lineTo(8, 26); x.lineTo(14, 26); x.fill();
    el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { M.go(ds[+b.dataset.go]); G.ui.closePanel('phone'); }));
    el.querySelector('[data-clear]')?.addEventListener('click', () => { M.clear(); M.render(el); });
  };
  return M;
}
