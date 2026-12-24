// Interactable registry (CONTRACTS.md section 3) + item definitions and the player's inventory (section 4).
import * as THREE from 'three';

const _ray = new THREE.Ray(); const _box = new THREE.Box3(); const _v = new THREE.Vector3(); const _s = new THREE.Sphere();

export class Interact {
  constructor(G) { this.G = G; this.map = new Map(); this.current = null; }
  register(def) {
    const e = { reach: 2.6, prompts: {}, ...def }; if (!e.id) throw new Error('interactable needs an id');
    e.centre = () => { if (e.object) { _box.setFromObject(e.object); return _box.getCenter(new THREE.Vector3()); } if (e.box) return new THREE.Vector3().fromArray(e.box.min).add(new THREE.Vector3().fromArray(e.box.max)).multiplyScalar(0.5); if (e.sphere) return new THREE.Vector3().fromArray(e.sphere.center); if (e.npc) return e.npc.headPos().setY(e.npc.position.y + 1.0); return new THREE.Vector3(); };
    this.map.set(e.id, e);
    return { entry: e, update: (p) => Object.assign(e, p), remove: () => this.map.delete(e.id) };
  }
  get(id) { return this.map.get(id) || null; }
  list(kind) { return [...this.map.values()].filter((e) => !kind || e.kind === kind); }
  target() { return this.current ? this.current.entry : null; }
  setHandler(id, name, fn) { const e = this.map.get(id); if (!e) return false; e[name] = fn; return true; }
  // the nearest usable thing within reach that the view is pointing *almost* at (within `deg`), or null
  nearMiss(origin, dir, deg = 12) {
    const cosMax = Math.cos(deg * Math.PI / 180); let best = null; let bestCos = cosMax; const c = new THREE.Vector3();
    for (const e of this.map.values()) {
      if (e.enabled && !e.enabled()) continue; if (e.kind === 'door') continue;
      if (e.npc) { if (!e.npc.visible) continue; c.copy(e.npc.position); c.y += 1.2; }
      else if (e.object) { _box.setFromObject(e.object); _box.getCenter(c); }
      else if (e.box) { _box.min.fromArray(e.box.min); _box.max.fromArray(e.box.max); _box.getCenter(c); }
      else if (e.sphere) c.fromArray(e.sphere.center); else continue;
      const dist = c.distanceTo(origin); if (dist > (e.reach || 2.5) + 0.6 || dist < 0.05) continue;
      const cos = c.sub(origin).normalize().dot(dir); if (cos > bestCos) { bestCos = cos; best = e; }
    }
    return best;
  }
  // pick the entry under the crosshair: nearest proxy hit within reach that is not behind a wall
  pick(origin, dir) {
    _ray.set(origin, dir); let best = null; let bestT = Infinity;
    for (const e of this.map.values()) {
      if (e.enabled && !e.enabled()) continue; let t = null;
      if (e.npc) { if (!e.npc.visible) continue; const h = e.npc.rayHit(origin, dir); if (h) t = h.t; }
      else if (e.object) { _box.setFromObject(e.object); if (_ray.intersectBox(_box, _v)) t = _v.distanceTo(origin); }
      else if (e.box) { _box.min.fromArray(e.box.min); _box.max.fromArray(e.box.max); if (_box.containsPoint(origin)) t = null; else if (_ray.intersectBox(_box, _v)) t = _v.distanceTo(origin); }
      else if (e.sphere) { _s.center.fromArray(e.sphere.center); _s.radius = e.sphere.r; if (_ray.intersectSphere(_s, _v)) t = _v.distanceTo(origin); }
      if (t != null && t <= e.reach && t < bestT) { best = e; bestT = t; }
    }
    if (best) { const w = this.G.world.raycast(origin, dir, bestT, { people: false }); if (w && w.distance < bestT - 0.25 && w.what === 'wall' && !best.npc) best = null; }
    return best ? { entry: best, t: bestT, point: origin.clone().addScaledVector(dir, bestT) } : null;
  }
}

export class Items {
  constructor(G) { this.G = G; this.defs = new Map(); this.handlers = new Map(); }
  define(def) { const d = { stack: 1, hold: { pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 }, tags: [], ...def }; this.defs.set(d.id, d); this.G.bus.emit('items:defined', { id: d.id }); return d; }
  get(id) { return this.defs.get(id) || null; }
  list() { return [...this.defs.values()]; }
  handler(name, fn) { this.handlers.set(name, fn); }
  run(name, ctx) { const fn = this.handlers.get(name); if (!fn) { console.warn('no item handler', name); return false; } try { fn(ctx); } catch (e) { console.error(`item handler ${name} failed`, e); this.G.hud.toast(`${name} failed: ${e.message}`, 'bad'); } return true; }
}

export class Inventory {
  constructor(G) { this.G = G; this.slots = new Array(27).fill(null); this.selected = 0; }
  held() { const s = this.slots[this.selected]; if (!s) return null; return { def: this.G.items.get(s.itemId), slot: this.selected, count: s.count, data: s.data }; }
  changed() { this.G.bus.emit('inventory:changed', { slots: this.slots }); }
  add(itemId, count = 1, data) {
    const def = this.G.items.get(itemId); if (!def) throw new Error('unknown item ' + itemId); let left = count;
    for (let i = 0; i < 27 && left > 0; i++) { const s = this.slots[i]; if (s && s.itemId === itemId && s.count < def.stack) { const k = Math.min(left, def.stack - s.count); s.count += k; left -= k; } }
    for (let i = 0; i < 27 && left > 0; i++) if (!this.slots[i]) { const k = Math.min(left, def.stack); this.slots[i] = { itemId, count: k, data: data ?? null }; left -= k; }
    this.changed(); if (this.slots[this.selected]?.itemId === itemId) this.G.bus.emit('inventory:select', { slot: this.selected, itemId });
    return left === 0;
  }
  remove(itemId, count = 1) { let n = 0; for (let i = 26; i >= 0 && n < count; i--) { const s = this.slots[i]; if (s && s.itemId === itemId) { const k = Math.min(s.count, count - n); s.count -= k; n += k; if (!s.count) this.slots[i] = null; } } if (n) { this.changed(); this.G.bus.emit('inventory:select', { slot: this.selected, itemId: this.slots[this.selected]?.itemId || null }); } return n; }
  has(itemId) { return this.slots.reduce((a, s) => a + (s && s.itemId === itemId ? s.count : 0), 0); }
  select(i) { i = ((i % 9) + 9) % 9; if (i === this.selected) return; this.selected = i; this.G.bus.emit('inventory:select', { slot: i, itemId: this.slots[i]?.itemId || null }); }
  move(a, b) { [this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]; this.changed(); this.G.bus.emit('inventory:select', { slot: this.selected, itemId: this.slots[this.selected]?.itemId || null }); }
  toJSON() { return { slots: this.slots, selected: this.selected }; }
  load(o) { if (!o) return; this.slots = (o.slots || []).concat(new Array(27).fill(null)).slice(0, 27).map((s) => (s && this.G.items.get(s.itemId) ? s : null)); this.selected = o.selected || 0; this.changed(); this.G.bus.emit('inventory:select', { slot: this.selected, itemId: this.slots[this.selected]?.itemId || null }); }
}

// ---------------- placeholder held models (combat / QMS modules may replace them) ----------------
export function placeholderModel(id) {
  const g = new THREE.Group(); const m = (c, r = 0.5, mt = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt });
  const box = (w, h, d, mat, x = 0, y = 0, z = 0, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); return b; };
  if (id === 'phone') { box(0.075, 0.155, 0.009, m(0x111216, 0.3)); const s = box(0.068, 0.145, 0.002, new THREE.MeshStandardMaterial({ color: 0x1c3d6e, emissive: 0x3a6ab0, emissiveIntensity: 0.9 }), 0, 0, 0.0055); s.name = 'screen'; }
  if (id === 'clipboard') { box(0.23, 0.32, 0.006, m(0x6b4a2b, 0.7)); box(0.21, 0.28, 0.002, m(0xf6f4ee, 0.9), 0, -0.01, 0.004); box(0.09, 0.03, 0.012, m(0x9aa0a6, 0.3, 0.8), 0, 0.15, 0.006); }
  if (id === 'glock19') { const k = m(0x1b1c1e, 0.45, 0.2); box(0.03, 0.03, 0.185, k, 0, 0.055, -0.03); box(0.028, 0.11, 0.05, k, 0, 0, 0.03, -0.25); box(0.01, 0.02, 0.03, k, 0, 0.02, 0.0); }
  if (id === 'knife') { box(0.022, 0.026, 0.11, m(0x2a2522, 0.8)); const bl = box(0.004, 0.03, 0.13, m(0xc9ccd0, 0.2, 1), 0, 0.004, -0.12); bl.name = 'blade'; box(0.04, 0.034, 0.008, m(0x777, 0.4, 0.8), 0, 0, -0.056); }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; o.renderOrder = 10; } });
  return g;
}
