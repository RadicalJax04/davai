// First-person player (CONTRACTS.md section 7): GTA-feel movement (acceleration, walk/sprint/crouch, jump, gravity, step-up,
// collisions with walls, doors and people), head bob, the two input modes (WORK / HUMAN, toggled with ';'),
// the held item in the gloved first-person hand, and all the mouse/keyboard dispatch.
import * as THREE from 'three';
import { fpMaterial } from './realism.js';
import { placeholderModel } from './interact.js';
import { lockPointer } from './ui.js';

const EYE = 1.64; const CROUCH_EYE = 1.08; const R = 0.3;
const SPEED = { walk: 3.0, sprint: 5.8, crouch: 1.4 };

export class Player {
  constructor(G, arm) {
    this.G = G; this.seat = 'P01'; this.position = new THREE.Vector3(0.5, 0, -10.4); this.yaw = Math.PI; this.pitch = -0.02; this.vel = new THREE.Vector3(); this.vy = 0;
    this.onGround = true; this.eyeH = EYE; this.bob = 0; this.bobAmt = 0; this.mode = 'work'; this.health = 100; this.maxHealth = 100; this.freezes = new Set(); this.keys = {}; this.zone = null;
    this.eye = new THREE.Vector3(); this.locked = false; this.landKick = 0;
    // held item rig: the gloved arm from fp_arm.glb with the prop at the grip
    this.hand = new THREE.Group(); G.camera.add(this.hand); this.arm = arm; this.hand.add(arm.root);
    if (arm.parts.bar) arm.parts.bar.visible = false; if (arm.parts.cap) arm.parts.cap.visible = false;
    this.prop = null; this.HAND = { x: 0.2, y: -0.2, z: -0.34 }; this.swing = 0; this.equip = 0;
    this.bind();
  }
  get frozen() { return this.freezes.size > 0; }
  freeze(reason, on) { if (on) this.freezes.add(reason); else this.freezes.delete(reason); }
  setMode(m) { if (m !== 'work' && m !== 'human') return; if (m === this.mode) return; this.mode = m; this.G.bus.emit('player:mode', { mode: m }); this.G.hud.mode(m); }
  teleport(x, z, yaw) { this.position.set(x, this.G.world.groundAt(x, z), z); if (yaw != null) this.yaw = yaw; this.vel.set(0, 0, 0); this.vy = 0; }
  lookDir() { return new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')); }
  damage(amount, source = null) { if (this.health <= 0) return; this.health = Math.max(0, this.health - amount); this.G.hud.health(this.health / this.maxHealth); this.G.hud.flash(); this.G.bus.emit('player:damaged', { amount, source, health: this.health }); if (this.health <= 0) this.G.bus.emit('player:died', { source }); }
  heal(n) { this.health = Math.min(this.maxHealth, this.health + n); this.G.hud.health(this.health / this.maxHealth); }

  // ---------------- held item ----------------
  showHeld() {
    const held = this.G.inventory.held(); if (this.prop) { this.arm.root.remove(this.prop); this.prop = null; }
    if (held && held.def) { const d = held.def; let obj = null;
      if (typeof d.model === 'function') obj = d.model(THREE); else if (d.model === 'placeholder' || !d.model) obj = placeholderModel(d.id); else if (d.model instanceof THREE.Object3D) obj = d.model;
      if (obj) { obj.traverse((o) => { if (o.isMesh) fpMaterial(o); }); const h = d.hold || {}; obj.position.fromArray(h.pos || [0, 0, 0]); obj.rotation.fromArray([...(h.rot || [0, 0, 0]), 'XYZ']); obj.scale.setScalar(h.scale || 1); this.arm.root.add(obj); this.prop = obj; } }
    this.equip = 1;
  }
  // ---------------- input ----------------
  bind() {
    const G = this.G; const el = G.renderer.domElement;
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; G.ui.onLock(this.locked); });
    addEventListener('mousemove', (e) => { if (!this.locked || this.frozen) return; const k = 0.0022 * (G.settings.get('mouseSens') || 1); this.yaw -= e.movementX * k; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * k)); });
    el.addEventListener('mousedown', (e) => { if (!this.locked) { if (!G.ui.anyOpen()) lockPointer(G); return; } if (this.frozen) return; this.click(e.button === 2 ? 'rmb' : e.button === 0 ? 'lmb' : 'mmb'); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (!this.locked || this.frozen) return; G.inventory.select(G.inventory.selected + Math.sign(e.deltaY)); }, { passive: true });
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
      this.keys[e.code] = true;
      if (e.code === 'F3') { e.preventDefault(); G.hud.toggleStats(); return; }
      if (e.code === 'Tab') { e.preventDefault(); if (G.ui.isOpen('inventory')) G.ui.closePanel('inventory'); else if (!G.ui.anyOpen() && G.started) G.ui.openInventory(); return; }
      if (e.code === 'Escape') { if (G.ui.anyOpen()) G.ui.closeTop(); return; }
      if (!this.locked || this.frozen) return;
      if (e.code === 'Semicolon') this.setMode(this.mode === 'work' ? 'human' : 'work');
      if (/^Digit[1-9]$/.test(e.code)) G.inventory.select(+e.code.slice(5) - 1);
      if (e.code === 'KeyE') this.talk();
      if (e.code === 'KeyM' && !e.repeat) G.items.run('phone.open', { G, item: G.items.get('phone'), mode: this.mode, button: 'key' }); // ShopTrack on the phone, anywhere
      if (e.code === 'Space' && this.onGround) { this.vy = 4.2; this.onGround = false; }
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
  }
  aim() { const o = this.G.camera.getWorldPosition(new THREE.Vector3()); const d = this.lookDir(); return { o, d }; }
  click(btn) {
    const G = this.G; const t = G.interact.current; const held = G.inventory.held(); const item = held?.def || null;
    const hit = t ? { point: t.point.toArray(), distance: t.t } : null; const base = { id: t?.entry.id || null, kind: t?.entry.kind || null, entry: t?.entry || null, item, slot: held?.slot ?? null, mode: this.mode, hit, G };
    this.swing = 1;
    if (this.mode === 'work') {
      if (t && btn === 'lmb') { G.bus.emit('interact:use', base); if (t.entry.onUse) t.entry.onUse(base); else if (t.entry.kind === 'person') t.entry.onTalk?.(base); return; }
      if (t && btn === 'rmb') { G.bus.emit('interact:inspect', base); if (t.entry.onInspect) t.entry.onInspect(base); return; }
      if (!t && btn === 'lmb' && item?.use) {
        // phone / clipboard: a click that just misses something you were aiming at must not open ShopTrack
        if (item.tags?.includes('qms') || item.id === 'clipboard') { const { o, d } = this.aim(); const near = G.interact.nearMiss(o, d, 12); if (near) { G.hud.toast(`Aim right at the ${near.name} to use it (M opens ShopTrack anywhere)`, 'info', 3); return; } }
        this.useItem('lmb', base); return; }
      if (!t && btn === 'rmb' && item?.alt) { this.useItem('rmb', base); return; }
      return;
    }
    // HUMAN mode: RMB = touch / grab / shove, LMB = punch or use the held item
    const { o, d } = this.aim(); const w = G.world.raycast(o, d, 3.0); const npcId = w && w.what === 'npc' ? w.npcId : (t?.entry.npc ? t.entry.id : null);
    const hh = w ? { point: w.point.toArray(), distance: w.distance, normal: w.normal?.toArray(), part: w.part || null, what: w.what } : hit;
    if (btn === 'rmb') {
      if (item?.alt) { this.useItem('rmb', { ...base, npcId, hit: hh }); return; }
      G.bus.emit('human:touch', { ...base, id: npcId || base.id, npcId, hit: hh });
      if (npcId && w.distance < 1.6) { const n = G.npcs.get(npcId); n.shove(d, 0.45); }
      return;
    }
    if (btn === 'lmb') { G.bus.emit('human:attack', { ...base, id: npcId || base.id, npcId, hit: hh }); this.useItem('lmb', { ...base, npcId, hit: hh }); }
  }
  useItem(button, ctx) {
    const G = this.G; const held = G.inventory.held(); const item = held?.def; const name = item ? (button === 'rmb' ? item.alt : item.use) : 'fists';
    if (!name) return; G.items.run(name, { ...ctx, item, slot: held?.slot ?? null, button, target: ctx.npcId ? G.npcs.get(ctx.npcId) : ctx.entry || null });
    G.bus.emit('item:use', { itemId: item?.id || 'fists', slot: held?.slot ?? null, mode: this.mode, button, target: ctx.npcId || ctx.id || null });
  }
  talk() { const G = this.G; const t = G.interact.current; if (!t) return; const base = { id: t.entry.id, kind: t.entry.kind, entry: t.entry, npcId: t.entry.npc ? t.entry.id : undefined, mode: this.mode, G };
    G.bus.emit('interact:talk', base); if (t.entry.onTalk) t.entry.onTalk(base); }

  // ---------------- per frame ----------------
  update(dt) {
    const G = this.G; const k = this.keys; const can = this.locked && !this.frozen;
    const crouch = can && (k.ControlLeft || k.KeyC); const sprint = can && (k.ShiftLeft || k.ShiftRight) && !crouch;
    let mx = 0; let mz = 0; if (can) { if (k.KeyW) mz += 1; if (k.KeyS) mz -= 1; if (k.KeyD) mx += 1; if (k.KeyA) mx -= 1; }
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const want = new THREE.Vector3(); if (mx || mz) want.addScaledVector(fwd, mz).addScaledVector(right, mx).normalize().multiplyScalar(crouch ? SPEED.crouch : sprint && mz > 0 ? SPEED.sprint : SPEED.walk);
    const acc = this.onGround ? (want.lengthSq() ? 16 : 13) : 3; const dv = want.clone().sub(new THREE.Vector3(this.vel.x, 0, this.vel.z)); const mxd = acc * dt;
    if (dv.length() > mxd) dv.setLength(mxd); this.vel.x += dv.x; this.vel.z += dv.z;
    // horizontal move + collisions (walls, closed doors, people); refuse steps up more than 0.45 m
    const p = this.position; const old = p.clone(); p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    G.world.collide(p, R);
    for (const n of G.npcs.list()) { if (!n.visible || n.state === 'down') continue; const dx = p.x - n.position.x; const dz = p.z - n.position.z; const d = Math.hypot(dx, dz); const rr = R + 0.26; if (d < rr && d > 1e-5) { p.x = n.position.x + dx / d * rr; p.z = n.position.z + dz / d * rr; } }
    const gNew = G.world.groundAt(p.x, p.z); if (gNew - p.y > 0.45) { p.x = old.x; p.z = old.z; this.vel.x = 0; this.vel.z = 0; }
    // vertical
    const ground = G.world.groundAt(p.x, p.z);
    if (this.onGround && p.y - ground < 0.3 && p.y - ground > -0.5) { p.y = ground; this.vy = 0; } else { this.vy -= 15 * dt; p.y += this.vy * dt; if (p.y <= ground) { if (!this.onGround && this.vy < -6) { this.landKick = Math.min(1, -this.vy / 12); if (this.vy < -9) this.damage(Math.round((-this.vy - 9) * 8), 'fall'); } p.y = ground; this.vy = 0; this.onGround = true; } else this.onGround = p.y - ground < 0.02; }
    if (p.y > ground + 0.3) this.onGround = false;
    // eye + bob
    this.eyeH += ((crouch ? CROUCH_EYE : EYE) - this.eyeH) * Math.min(1, dt * 10);
    const spd = Math.hypot(this.vel.x, this.vel.z); this.bob += spd * dt * 2.1; const bobOn = G.settings.get('headBob') !== false;
    this.bobAmt += ((this.onGround && spd > 0.3 ? Math.min(1, spd / 4) : 0) - this.bobAmt) * Math.min(1, dt * 8);
    this.landKick = Math.max(0, this.landKick - dt * 3);
    const by = bobOn ? Math.sin(this.bob * 2) * 0.028 * this.bobAmt - this.landKick * 0.08 : 0; const bx = bobOn ? Math.cos(this.bob) * 0.018 * this.bobAmt : 0;
    const cam = G.camera; cam.position.set(p.x + Math.cos(this.yaw) * bx, p.y + this.eyeH + by, p.z - Math.sin(this.yaw) * bx); cam.rotation.set(this.pitch, this.yaw, bobOn ? -bx * 0.25 : 0, 'YXZ');
    this.eye.copy(cam.position);
    // held hand sway, swing on click, equip raise
    this.swing = Math.max(0, this.swing - dt * 4); this.equip = Math.max(0, this.equip - dt * 4);
    const t = performance.now() / 1000; const H = this.HAND;
    this.hand.position.set(H.x + Math.sin(this.bob) * 0.008 * this.bobAmt, H.y + Math.abs(Math.cos(this.bob)) * 0.012 * this.bobAmt + Math.sin(t * 1.5) * 0.003 - this.equip * 0.25, H.z - Math.sin(this.swing * Math.PI) * 0.12);
    this.hand.rotation.set(0.12 - Math.sin(this.swing * Math.PI) * 0.25, 0.42, -0.05);
    this.hand.visible = G.settings.get('showHand') !== false;
    const zn = G.world.zoneAt(p.x, p.z); if (zn !== this.zone) { const from = this.zone; this.zone = zn; G.bus.emit('player:zone', { from, to: zn }); G.bus.emit('zone:enter', { zone: zn, who: 'player' }); if (from) G.bus.emit('zone:exit', { zone: from, who: 'player' }); }
  }
  toJSON() { return { seat: this.seat, x: this.position.x, z: this.position.z, yaw: this.yaw, pitch: this.pitch, health: this.health, mode: this.mode }; }
}
