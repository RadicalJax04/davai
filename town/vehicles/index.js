// Shop Floor 3D slot 'vehicles' (game/CONTRACTS.md section 0): drivable cars, AI traffic, townspeople, co-worker commutes.
// Integration: copy modules/vehicles/web/ to game/web/vehicles/ (with models/), server/ to game/server/vehicles/,
// add "vehicles" to web/modules.json (before "tutorial") and server/modules.json. See ../INTEGRATION.md.
//
//  - Gene's pickup in the lot + the co-workers' cars (each in their stall while they're at work) are drivable:
//    F (or click) near the driver door to get in / out, W/S throttle / brake+reverse, A/D steer, Space handbrake,
//    C chase cam <-> cab view, H horn, L headlights (auto on at night), mouse looks around. Cars persist in the save.
//  - collisions with walls / props / cars / other modules' trucks (dents, smoke, broken lights, dead engine);
//    hitting a person = damage through combat's damage API + combat:hit/down (perception incident, witnesses, 911).
//  - AI traffic on the road graph (modules/town/data/roads.json, placeholder until it exists) + a delivery van.
//  - townspeople on the sidewalks, fleeing danger, talkable (proximity chat: look at them and talk; E on them).
//  - co-workers drive in / out (G.npcs.runOne wrapped by src/commute.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Car, SPECS, preload } from './src/car.js';
import { Sim } from './src/sim.js';
import { Driver, ahead } from './src/drivers.js';
import { loadRoads, placeholderProps } from './src/roads.js';
import { removeBakedCars } from './src/lot.js';
import { makeCommute, COMMUTERS, GENE, stallPose } from './src/commute.js';
import { makePeds } from './src/peds.js';
import * as SND from './src/audio.js';

const MODELS = ['pickup_gene', 'pickup_white', 'sedan_red', 'sedan_silver', 'sedan_navy', 'sedan_white', 'suv_olive', 'suv_grey'];
const TRAFFIC_MODELS = ['sedan_red', 'sedan_silver', 'sedan_navy', 'sedan_white', 'suv_olive', 'suv_grey', 'pickup_white'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// fuel: tank (gal) and road mpg by body kind; Gene's pickup holds 26 gal
const TANK = { pickup: 26, suv: 19, sedan: 14, van: 25 }; const MPG = { pickup: 17, suv: 21, sedan: 28, van: 15 };
const fuelCap = (c) => TANK[c.kind] || 18;
const CSS = `.vh-hud{position:fixed;right:22px;bottom:84px;font:600 13px/1.3 system-ui,sans-serif;color:#eef1f4;text-align:right;pointer-events:none;z-index:9990;text-shadow:0 1px 3px #000a;display:none}
.vh-hud .sp{font-size:34px;font-weight:700;letter-spacing:-1px}.vh-hud .u{font-size:12px;opacity:.7;margin-left:4px}.vh-hud .st{opacity:.8}.vh-hud .bar{width:120px;height:4px;background:#fff3;margin:5px 0 0 auto;border-radius:2px}.vh-hud .bar i{display:block;height:100%;border-radius:2px;background:#e6c34a}
.vh-tip{position:fixed;left:50%;bottom:36px;transform:translateX(-50%);font:12px system-ui,sans-serif;color:#fff;opacity:.6;z-index:9990;pointer-events:none;display:none}`;

const mod = {
  id: 'vehicles',
  saveSection: 'vehicles',
  async init(G) {
    this.G = G;
    const S = (this.S = { timers: [], cars: [], byOwner: new Map(), player: null, cam: 'chase', camYaw: 0, camPitch: -0.08, lookT: 0, drivers: new Set(), spares: [], traffic: new Set(), pending: [], snd: new Map(), keys: {}, lightsManual: null, t: 0 });
    for (const [k, v] of [['vehicles.sound', true], ['vehicles.traffic', true], ['vehicles.peds', true], ['vehicles.commute', true]]) if (G.settings.get(k) === undefined) try { G.settings.set(k, v); } catch { /* */ }
    const sec = G.save.section('vehicles');
    await preload([...MODELS, 'van']);
    const roads = (this.roads = await loadRoads(G)); if (roads.placeholder) roads.props = placeholderProps(G, roads);
    removeBakedCars(G);

    // ---------------- context shared by the parts
    const ctx = (this.ctx = {
      roads, now: () => S.t, after: (sec, fn) => S.timers.push({ at: S.t + sec, fn }), enabled: () => G.settings.get('vehicles.commute') !== false,
      playerCar: () => S.player, sleep: (c) => this.sleep(c), clunk: (c) => this.sound() && SND.clunk({ x: c.pos.x, z: c.pos.z, y: 1 }),
      cancel: (car) => { if (car.driver) { car.driver.done = true; S.drivers.delete(car.driver); car.driver = null; } },
      drive: (car, pts, opt) => this.drive(car, pts, opt), spareCar: (model, key) => this.spare(model, key), releaseSpare: (c) => this.release(c),
      obstacle: (car, rev) => this.obstacle(car, rev), honk: (car, s) => this.honk(car, s), anyCarNear: (x, z, r, me) => S.cars.some((c) => c !== me && c.root.visible && Math.hypot(c.pos.x - x, c.pos.z - z) < r && Math.abs(c.speed) > 0.5),
    });
    this.sim = new Sim(G, {
      impact: (c, p, nx, nz, sp, other) => this.impact(c, p, nx, nz, sp, other), wake: (c) => this.wake(c),
      ownColliders: () => this._own || (this._own = new Set()), personHit: (c, p, sp, nx, nz) => this.hitPerson(c, p, sp, nx, nz),
    });

    // ---------------- cars: from the save, else Gene's pickup + every commuter's car
    const mk = async (o) => { const c = await Car.create(G, o); G.world.addObject(c.root); c.root.traverse((m) => { if (m.isMesh && m.parent?.name?.startsWith?.('lights')) m.castShadow = false; if (m.isMesh && /^wheel|^steer/.test(m.parent?.name || m.name)) m.castShadow = false; }); S.cars.push(c); this.register(c); return c; };
    if (Array.isArray(sec.cars) && sec.cars.length) { for (const o of sec.cars) { const c = await mk({ ...o, role: 'parked' }); c.pos.set(o.x, 0, o.z); c.h = o.h; c.y = G.world.groundAt(o.x, o.z); c.apply(); if (o.owner) S.byOwner.set(o.owner, c); if (o.away) { c.root.visible = false; c.pos.set(0, 0, -200); } } }
    else {
      const seat = G.player.seat || 'P01';
      const gp = stallPose(SPECS.pickup, GENE.x); S.byOwner.set('P01', await mk({ id: 'car-P01', model: GENE.model, owner: 'P01', label: seat === 'P01' ? 'Your pickup' : GENE.label, x: gp.x, z: gp.z, h: 0 }));
      for (const [id, C] of Object.entries(COMMUTERS)) { if (C.dropoff) continue; const k = C.model.startsWith('pickup') ? 'pickup' : C.model.startsWith('suv') ? 'suv' : 'sedan'; const p = stallPose(SPECS[k], C.x);
        const c = await mk({ id: 'car-' + id, model: C.model, owner: id, label: id === seat ? 'Your car' : C.label, x: p.x, z: p.z, h: 0 }); S.byOwner.set(id, c); }
    }
    for (const c of S.cars) { c.y = G.world.groundAt(c.pos.x, c.pos.z); c.apply(); if (c.root.visible) this.sleep(c); }
    // fuel (gallons) per car: from the save, else Gene's pickup starts where places kept it (35 % of 26 gal), others 60 %
    { const saved = new Map((sec.cars || []).map((o) => [o.id, o.fuel])); const plFuel = G.save.section('places')?.fuel || {};
      for (const c of S.cars) c.fuel = saved.get(c.id) ?? plFuel[c.id] ?? fuelCap(c) * (c.owner === 'P01' ? 0.35 : 0.6); }
    // spare cars: drop-off rides + traffic (stashed until used)
    for (const m of [...TRAFFIC_MODELS, 'suv_olive', 'pickup_white', 'sedan_silver', 'van']) { const c = await Car.create(G, { model: m, role: 'spare', label: m === 'van' ? 'Delivery van' : 'Car' }); G.world.addObject(c.root); c.root.traverse((o) => { if (o.isMesh && o.parent?.name !== 'body' && o.name !== 'body') o.castShadow = false; }); c.spare = true; c.inUse = false; c.root.visible = false; c.pos.set(0, 0, -200); c.apply(); S.cars.push(c); S.spares.push(c); this.register(c); }

    this.commute = makeCommute(G, ctx); await this.commute.init(S.byOwner);
    this.peds = makePeds(G, ctx); if (G.settings.get('vehicles.peds') !== false) await this.peds.init();
    // player's headlight (one shadowless spot, always in the scene so toggling never recompiles shaders)
    const hl = (this.headLight = new THREE.SpotLight(0xfff1d8, 0, 70, 0.55, 0.6, 1.6)); hl.castShadow = false; G.scene.add(hl, hl.target);
    this.cone = this.makeCone(G);

    // ---------------- HUD + input
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.hud = document.createElement('div'); this.hud.className = 'vh-hud'; document.body.appendChild(this.hud);
    this.tip = document.createElement('div'); this.tip.className = 'vh-tip'; this.tip.textContent = 'W/S drive · A/D steer · Space handbrake · F get out · C camera · H horn · L lights'; document.body.appendChild(this.tip);
    const DRIVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'KeyH', 'KeyL', 'ShiftLeft', 'ControlLeft', 'Semicolon', 'KeyE', 'Tab']);
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
      if (!G.started) return; S.keys[e.code] = true;
      if (e.code === 'KeyF' && !e.repeat && G.player.locked && !G.ui.anyOpen()) { e.stopImmediatePropagation(); if (S.player) this.exit(); else this.tryEnter(); return; }
      if (!S.player) return;
      if (e.code === 'KeyC' && !e.repeat) S.cam = S.cam === 'chase' ? 'cab' : 'chase';
      if (e.code === 'KeyH' && !e.repeat) this.honk(S.player, 0.5);
      if (e.code === 'KeyL' && !e.repeat) S.lightsManual = !(S.lightsManual ?? S.player.headOn);
      if (DRIVE_KEYS.has(e.code)) { e.stopImmediatePropagation(); if (e.code === 'Space' || e.code === 'Tab') e.preventDefault(); }
    }, true);
    addEventListener('keyup', (e) => { S.keys[e.code] = false; });
    addEventListener('blur', () => { S.keys = {}; });
    addEventListener('mousemove', (e) => { if (!S.player || !document.pointerLockElement) return; const k = 0.0022 * (G.settings.get('mouseSens') || 1); S.camYaw -= e.movementX * k; S.camPitch = clamp(S.camPitch - e.movementY * k, -0.9, 0.5); S.lookT = 1.6; });

    // ---------------- bus
    G.bus.on('combat:shot', (e) => { const p = e.pos || G.player.position; this.peds.danger(p, 'gunshot'); this.shotCars(e); });
    G.bus.on('combat:death', (e) => { const a = G.modules.combat?.api?.combat?.actor?.(e.targetId); if (a) this.peds.danger(a.pos, 'scream', e.targetId); });
    G.bus.on('player:died', () => { if (S.player) this.exit(true); });
    G.bus.on('npcmind:playerSaid', (e) => this.pedHeard(e));
    G.bus.on('interact:talk', (e) => { const P = this.peds.get(e.id); if (!P) return; this.pinPed = e.id; G.modules.npcmind?.prox?.open?.(); });
    G.bus.on('clock:set', () => { for (const d of [...S.drivers]) if (d.car.spare) { d.done = true; this.release(d.car); } }); // time jump: traffic resets
    // proximity chat preview: show the townsperson you're addressing (the core list only knows co-workers)
    setInterval(() => { const box = document.querySelector('.pc-in.on'); if (!box) return; const to = box.querySelector('.to'); if (!to || !/nobody/.test(to.textContent)) return; const id = this.pedTarget(); if (id) to.textContent = 'to ' + this.peds.get(id).def.name.split(' ')[0]; }, 200);

    this.api = this.makeApi(G);
    G.bus.on('vehicles:crash', (e) => { const pc = S.player; if (pc && e.carId === pc.id && e.speed > 4) this.checkDui('crash'); });
    window.__test = window.__test || {}; window.__test.vehicles = this.testApi(G);
    console.info(`[modules] vehicles ready: ${S.cars.length} cars (${S.spares.length} spare), ${this.peds.peds.size} townspeople, roads ${roads.placeholder ? 'placeholder' : 'town'} (${roads.nodes.size} nodes)`);
  },

  // ---------------- interactables: each car's driver door
  register(c) {
    const G = this.G || window.G; this.G = G;
    c.proxy = G.interact.register({ id: c.id, kind: 'other', name: c.label, object: c.body, reach: 3.2, prompts: { use: 'Get in (F)', inspect: 'Look' }, enabled: () => c.root.visible && !c.driver && this.S.player !== c,
      onUse: () => this.enter(c), onInspect: () => G.hud.toast(`${c.label}${c.health < 100 ? ` - ${c.health <= 0 ? 'wrecked' : c.health < 50 ? 'badly dented' : 'dented'}` : ''}`, 'info', 3) });
  },
  tryEnter() {
    const G = this.G; const p = G.player.position; let best = null;
    for (const c of this.S.cars) { if (!c.root.visible || c.driver) continue; const d = c.driverDoor(); const dd = Math.hypot(d.x - p.x, d.z - p.z); const cc = c.centre; const dc = Math.hypot(cc.x - p.x, cc.z - p.z); const k = Math.min(dd, dc - 1.2); if (k < 2.6 && (!best || k < best.k)) best = { c, k }; }
    if (best) this.enter(best.c); else G.hud.toast('No car close enough', 'info', 1.5);
  },
  enter(c) {
    const G = this.G; const S = this.S; if (S.player || c.driver) return;
    if (G.player.mode === 'human') G.player.setMode('work'); // holster: no gun hand in the cab
    S.player = c; c.role = 'player'; this.wake(c); c.engine = c.health > 0 && (c.fuel ?? 1) > 0; S.steerLag = 0; S.sputter = 0; c.doorCycle(350); if (this.sound()) SND.clunk({ x: c.pos.x, z: c.pos.z, y: 1 });
    G.player.freeze('vehicles', true); S.camYaw = 0; S.camPitch = -0.08; S.lightsManual = null; c.unblock();
    if (c.owner && c.owner !== G.player.seat && COMMUTERS[c.owner]) { this.commute.setDisplaced(c.owner, true); c.stolenBy = 'player'; this.witnessTheft(c); }
    G.bus.emit('vehicles:enter', { carId: c.id, owner: c.owner }); G.hud.toast(`${c.label}${c.health <= 0 ? ' - the engine is dead' : (c.fuel ?? 1) <= 0 ? ' - out of gas' : ''}`, 'info', 2.5);
  },
  exit(force = false) {
    const G = this.G; const S = this.S; const c = S.player; if (!c) return;
    const sp = Math.abs(c.speed); if (sp > 9 && !force) { G.hud.toast('Too fast to get out', 'warn', 1.2); return; }
    let at = c.driverDoor(); const p = { x: at.x, z: at.z }; G.world.collide(p, 0.3); if (Math.hypot(p.x - at.x, p.z - at.z) > 0.4) { at = c.local(-c.S.w / 2 - 0.75, c.S.seat[1]); p.x = at.x; p.z = at.z; G.world.collide(p, 0.3); }
    G.player.teleport(p.x, p.z, c.h + Math.PI); G.player.pitch = 0; G.player.freeze('vehicles', false);
    if (sp > 3) G.player.damage(Math.round(sp * 2), 'vehicles:bail');
    G.player.hand.visible = true; G.player.showHeld?.(); this.commute.returned?.(c);
    c.role = 'free'; c.input = { throttle: 0, brake: 0, steer: 0, handbrake: sp < 1, reverse: false }; c.engine = false; S.player = null; c.doorCycle(350);
    if (this.sound()) SND.clunk({ x: c.pos.x, z: c.pos.z, y: 1 }); this.stopSnd(c); this.headLight.intensity = 0;
    G.bus.emit('vehicles:exit', { carId: c.id, x: c.pos.x, z: c.pos.z }); G.save.write();
  },
  sleep(c) { c.asleep = true; c.vel.set(0, 0); c.yawRate = 0; c.input = { throttle: 0, brake: 0, steer: 0, handbrake: true, reverse: false }; if (c.root.visible) c.block(); if (c.collArr) (this._own ||= new Set()).add(c.collArr); this.mergeParked(c, true); },
  wake(c) { if (c.collArr) this._own?.delete(c.collArr); c.unblock(); c.asleep = false; this.mergeParked(c, false); },
  // parked cars: body + door + wheels merged into one draw (same atlas material); lights hidden when far + off
  mergeParked(c, on) {
    if (on && !c.merged) { try { const geos = []; let mat = null; c.root.updateMatrixWorld(true); const inv = c.root.matrixWorld.clone().invert(); const parts = [];
        c.body.traverse((o) => { if (!o.isMesh || /lights/.test(o.name + (o.parent?.name || ''))) return; if (mat && o.material !== mat) return; mat = mat || o.material; const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); geos.push(g); parts.push(o); });
        const mg = geos.length > 1 ? mergeGeometries(geos.map((g) => (g.index ? g : g)), false) : null; geos.forEach((g) => g.dispose());
        if (mg) { const m = new THREE.Mesh(mg, mat); m.castShadow = true; m.receiveShadow = true; m.name = 'vehicles:merged'; c.root.add(m); c.merged = { m, parts }; for (const p of parts) p.visible = false; } } catch (e) { console.warn('[vehicles] merge', e.message); } }
    if (!on && c.merged) { for (const p of c.merged.parts) p.visible = true; c.root.remove(c.merged.m); c.merged.m.geometry.dispose(); c.merged = null; }
  },

  // ---------------- AI driving
  drive(car, pts, opt = {}) {
    const old = car.driver; if (old) { old.done = true; this.S.drivers.delete(old); }
    this.wake(car); car.root.visible = true; car.headOn = this.night();
    const d = new Driver(this.ctx, car, pts, { ...opt, onDone: (dd) => { this.S.drivers.delete(dd); car.driver = null; car.role = 'parked'; opt.onDone?.(dd); if (!car.spare && car.role === 'parked' && car.root.visible) this.sleep(car); } });
    this.S.drivers.add(d); return d;
  },
  spare(model, key) { const S = this.S; let c = S.spares.find((x) => !x.inUse && x.model === model) || S.spares.find((x) => !x.inUse && x.model !== 'van'); if (!c) return null; c.inUse = key || true; c.health = 100; c.broken = {}; return c; },
  release(c) { c.inUse = false; if (c.driver) { c.driver.done = true; this.S.drivers.delete(c.driver); c.driver = null; } this.S.traffic.delete(c); this.stopSnd(c); c.asleep = true; c.unblock(); c.root.visible = false; c.pos.set(0, 0, -200); c.vel.set(0, 0); c.apply(); },
  // traffic: a handful of cars + the van on random trips between road ends, spawned / removed out of sight
  traffic(dt) {
    const G = this.G; const S = this.S; const R = this.roads; this._trafT = (this._trafT || 0) - dt; if (this._trafT > 0) return; this._trafT = 1.5;
    const m = G.clock.minuteOfDay(); const on = G.settings.get('vehicles.traffic') !== false;
    const want = !on ? 0 : m >= 6 * 60 && m < 21 * 60 ? 4 : m >= 5 * 60 && m < 23 * 60 ? 2 : 1;
    for (const c of [...S.traffic]) { if (!c.driver || c.driver.done) { const far = c.pos.distanceTo(G.player.position) > 35; if (far || c.driver?.done) this.release(c); } }
    if (S.traffic.size >= want + (want > 1 ? 1 : 0)) return;
    const vanOut = [...S.traffic].some((c) => c.model === 'van'); const model = !vanOut && want > 1 && Math.random() < 0.35 ? 'van' : pick(TRAFFIC_MODELS);
    const c = this.spare(model, 'traffic'); if (!c) return;
    const ids = R.randomTrip(); if (!ids || ids.length < 2) { c.inUse = false; return; }
    if (!this.launch(c, ids, 30)) c.inUse = false;
  },
  // put a spare car at the start of a node route and drive it (false if the start is in view / occupied)
  launch(c, ids, minDist = 30) {
    const G = this.G; const S = this.S; const pts = this.roads.lanePath(ids); const p0 = pts[0], p1 = pts[1]; const pp = G.player.position;
    if (Math.hypot(p0.x - pp.x, p0.z - pp.z) < minDist || S.cars.some((o) => o !== c && o.root.visible && Math.hypot(o.pos.x - p0.x, o.pos.z - p0.z) < 12)) return false;
    c.pos.set(p0.x, 0, p0.z); c.h = Math.atan2(p1.x - p0.x, p1.z - p0.z); c.pos.x += Math.sin(c.h) * c.S.rear; c.pos.z += Math.cos(c.h) * c.S.rear; c.vel.set(Math.sin(c.h) * 7, Math.cos(c.h) * 7); c.y = G.world.groundAt(c.pos.x, c.pos.z); // rear bumper on the end node
    pts[pts.length - 1].vend = true; S.traffic.add(c); const van = c.model === 'van';
    this.drive(c, pts, { name: van ? 'the delivery driver' : 'a driver', vmax: van ? 10 : 12, onDone: () => this.release(c) }); return true;
  },
  // the nearest thing in this car's lane ahead (or behind when reversing)
  obstacle(car, rev) {
    const G = this.G; const S = this.S; const maxD = 6 + Math.abs(car.speed) * 2.2; let best = null;
    const test = (x, z, o) => { const d = ahead(car, x, z, rev, maxD, o.person ? 1.3 : 1.6); if (d != null && (!best || d < best.d)) best = { d, ...o }; };
    for (const c of S.cars) { if (c === car || !c.root.visible) continue; for (const p of [c.centre.clone(), c.local(0, -c.S.rear + 0.3), c.local(0, c.S.front - 0.3)]) test(p.x, p.z, { car: c, player: c === S.player }); }
    for (const o of this.sim.ext) { const b = this.sim.extBox(o); for (const k of [-1, 0, 1]) test(b.cx + b.f.x * b.hl * k * 0.9, b.cz + b.f.z * b.hl * k * 0.9, { ext: true }); }
    if (!S.player) test(G.player.position.x, G.player.position.z, { person: true, player: true });
    const CA = G.modules.combat?.api?.combat;
    for (const n of G.npcs.list()) { if (!n.visible || !n.alive) continue; const a = CA?.actor?.(n.id); if (n.root.visible === false && !a) continue; const p = a && n.root.visible === false ? a.pos : n.position; test(p.x, p.z, { person: true }); }
    return best;
  },
  honk(car, secs = 0.5) { if (this.sound()) SND.horn({ x: car.pos.x, z: car.pos.z, y: 1 }, secs); this.G.bus.emit('vehicles:honk', { carId: car.id, player: car === this.S.player }); if (car === this.S.player) this.peds.dodge(car); },

  // ---------------- impacts + people
  impact(c, p, nx, nz, sp, other) {
    if (sp < 1.6) return; const G = this.G; const dmg = c.impact(p.x, p.z, nx, nz, sp);
    if (c.asleep && sp > 0.6) this.wake(c);
    const now = performance.now(); if (now - (c._snd || 0) > 250) { c._snd = now; if (this.sound()) SND.crash({ x: p.x, z: p.z, y: 0.8 }, sp); }
    if (c === this.S.player && sp > 4) { this.shake = Math.min(1, sp / 14); if (sp > 9) G.player.damage(Math.round((sp - 8) * 3), 'vehicles:crash'); }
    if (c.driver && sp > 3) { c.driver.stunT = 2 + sp * 0.3; if (other === this.S.player || (!other && this.S.player && c.pos.distanceTo(this.S.player.pos) < 8)) this.ctx.after(0.6, () => this.honk(c, 1.0)); }
    if (sp > 6) this.peds.danger({ x: p.x, z: p.z }, 'scream');
    if (dmg > 0) G.bus.emit('vehicles:crash', { carId: c.id, speed: +sp.toFixed(1), health: Math.round(c.health), other: other?.id || null });
  },
  persons() {
    const G = this.G; const out = []; const C = G.modules.combat?.api?.combat;
    if (!this.S.player && G.player.health > 0) { const pp = G.player.position; out.push({ id: 'player', pos: pp, push: (dx, dz) => { pp.x += dx; pp.z += dz; } }); }
    for (const n of G.npcs.list()) { if (!n.visible || !n.alive) continue; const a = C?.actor?.(n.id); if (a && n.root.visible === false) { if (a.alive && !a.isDown) out.push({ id: n.id, pos: a.pos, actor: a, push: (dx, dz) => { a.pos.x += dx; a.pos.z += dz; } }); continue; }
      if (n.state === 'down' || n.root.visible === false) continue; out.push({ id: n.id, pos: n.position, npc: n, push: (dx, dz) => { n.position.x += dx; n.position.z += dz; } }); }
    for (const a of C?.actors || []) { if (G.npcs.get(a.id) || !a.alive || a.isDown || a.root.visible === false) continue; out.push({ id: a.id, pos: a.pos, actor: a, push: (dx, dz) => { a.pos.x += dx; a.pos.z += dz; } }); }
    for (const r of G.emergency?.officers?.() || []) out.push({ id: r.id, pos: r.pos, push: (dx, dz) => { r.pos.x += dx; r.pos.z += dz; } });
    return out;
  },
  hitPerson(c, p, sp, nx, nz) {
    const G = this.G; const S = this.S; const src = c === S.player ? 'player' : null;
    if (this.sound()) SND.crash({ x: p.pos.x, z: p.pos.z, y: 1 }, sp * 0.4);
    if (p.id === 'player') { G.player.damage(Math.round(clamp((sp - 2) * 7, 4, 90)), 'vehicles:hit'); G.player.position.x += nx * 1.2; G.player.position.z += nz * 1.2; G.hud.flash?.(); return; }
    const dmg = Math.round(clamp((sp - 2) * 7.5, 6, 140)); const C = G.modules.combat?.api?.combat;
    this.S.pending.push({ id: p.id, dmg, sp, nx, nz, src, carId: c.id, carLabel: c.label, driverName: c.driver?.name || null, t0: performance.now() });
    if (src) G.emergency?.engageOfficer?.(p.id, src); // an officer on his script gets a body that can fall
    if (C && !C.actor(p.id) && G.npcs.get(p.id)) G.modules.combat._heat?.(G); // engage the combat bodies (falls, marks)
    G.bus.emit('vehicles:hitPerson', { id: p.id, carId: c.id, speed: +sp.toFixed(1), driver: src || c.driver?.name || null });
    this.peds.danger({ x: p.pos.x, z: p.pos.z }, 'scream', p.id);
  },
  processHits() {
    const G = this.G; const C = G.modules.combat?.api?.combat; const now = performance.now();
    for (const h of [...this.S.pending]) {
      const a = C?.actor?.(h.id); const n = G.npcs.get(h.id); const dir = new THREE.Vector3(h.nx, 0.15, h.nz).normalize();
      if (a && a.root.visible !== false) {
        const src = h.src === 'player' ? C.player : null; const wasUp = a.alive && !a.isDown;
        C.applyDamage(a, { amount: h.dmg, part: h.sp > 8 ? 'torso' : pick(['legL', 'legR']), point: a.pos.clone().setY(a.pos.y + (h.sp > 8 ? 1.1 : 0.6)), dir, kind: 'vehicle', source: src });
        a.push(dir, Math.min(9, h.sp * 0.7));
        if (wasUp && a.alive && !a.isDown && h.sp > 5) { a.goDown(C.fallDir(a, dir), 'down'); a.stunned = true; G.bus.emit('combat:down', { targetId: a.id, sourceId: h.src, role: a.role, stunned: true }); this.ctx.after(rnd(5, 9), () => { if (a.alive && a.isDown && a.health > 30) { a.getUp(); a.stunned = false; } }); }
        this.afterHit(h, a.pos); this.S.pending.splice(this.S.pending.indexOf(h), 1);
      } else if (now - h.t0 > 1500 || !C) { if (n) { n.damage(h.dmg, { source: h.src, dir }); this.afterHit(h, n.position); } this.S.pending.splice(this.S.pending.indexOf(h), 1); }
    }
  },
  // witnesses: co-workers get it through perception (combat:hit / combat:down); townspeople who saw it learn it here,
  // and the first witness calls 911 if someone is down
  afterHit(h, pos) {
    const G = this.G; const P = G.perception; if (!P) return; const victim = h.id; const vName = P.name?.(victim) || 'someone';
    const inc = [...(P.incidents?.values?.() || [])].reverse().find((i) => i.victim === victim) || null; const who = h.src === 'player' ? P.name('player') : h.driverName ? `a driver` : 'a car';
    const witnesses = [];
    for (const [id, Pd] of this.peds.peds) { if (id === victim || !Pd.n.visible || !Pd.n.alive) continue; const at = new THREE.Vector3(pos.x, 0.9, pos.z); if (!P.sees(id, at)) continue;
      P.learn(id, `carhit:${victim}@${G.clock.stamp()}`, `I saw ${who} run ${vName} down with ${/pickup/.test(h.carLabel) ? 'a pickup truck' : /SUV/.test(h.carLabel) ? 'an SUV' : 'a car'} ${P.zoneLabel(pos) === 'outside' ? 'outside on Tamworth Road' : 'in ' + P.zoneLabel(pos)}`, 3, 'saw', inc, { who: h.src || null }); witnesses.push(id); }
    for (const n of G.npcs.list()) if (/^P(0[2-9]|1[01])$/.test(n.id) && n.id !== victim && P.known(n.id).some((f) => f.incidentId && f.incidentId === inc?.id)) witnesses.push(n.id);
    const C = G.modules.combat?.api?.combat; const a = C?.actor?.(victim); const down = a ? !a.alive || a.isDown : G.npcs.get(victim)?.state === 'down';
    if (witnesses.length && (down || h.sp > 6) && G.modules.emergency?.api?.call911 && !this._called?.has(inc?.id || victim)) {
      (this._called ||= new Set()).add(inc?.id || victim); const caller = witnesses.find((w) => this.peds.get(w)) || witnesses[0];
      this.ctx.after(rnd(9, 18), () => { const r = G.modules.emergency.api.call911(caller, {}); G.bus.emit('vehicles:911', { caller, ok: !!r?.ok, reason: r?.reason || null }); if (r?.ok && this.peds.get(caller)) this.peds.get(caller).n.say('911? Somebody just got run over out here!', { seconds: 4 }); });
    }
    G.bus.emit('vehicles:witnesses', { victim, witnesses, incident: inc?.id || null });
  },
  // someone sees the boss drive off in a co-worker's car
  witnessTheft(c) {
    const G = this.G; const P = G.perception; if (!P) return; const owner = c.owner;
    for (const n of G.npcs.list()) if (/^P(0[2-9]|1[01])$/.test(n.id) && P.sees(n.id, new THREE.Vector3(c.pos.x, 1.2, c.pos.z))) P.learn(n.id, `cartheft:${c.id}@${G.clock.date()}`, n.id === owner ? `I saw ${P.name('player')} get into MY car and drive it off` : `I saw ${P.name('player')} take ${P.name(owner)}'s car from the lot`, 2, 'saw');
  },
  shotCars(e) {
    if (!e.pos || !e.dir) return; const o = e.pos, d = e.dir; let best = null;
    for (const c of this.S.cars) { if (!c.root.visible) continue; const cc = c.centre.clone(); const f = c.fwd(), l = c.left(); const ox = o.x - cc.x, oz = o.z - cc.z;
      const lo = { x: ox * l.x + oz * l.z, z: ox * f.x + oz * f.z }, ld = { x: d.x * l.x + d.z * l.z, z: d.x * f.x + d.z * f.z }; let t0 = 0, t1 = 150;
      for (const [p, v, h] of [[lo.x, ld.x, c.S.w / 2], [lo.z, ld.z, c.L / 2]]) { if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) { t0 = 1e9; break; } continue; } let a = (-h - p) / v, b = (h - p) / v; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); }
      if (t0 > t1 || t0 > 150) continue; const y = o.y + d.y * t0; if (y < c.y + 0.25 || y > c.y + c.S.h) continue; if (!best || t0 < best.t) best = { t: t0, c }; }
    if (!best) return; const c = best.c; const px = o.x + d.x * best.t, pz = o.z + d.z * best.t; c.impact(px, pz, -d.x, -d.z, 3.4); if (Math.random() < 0.2) { const lp = c.toLocal(px, pz); if (lp.z > c.S.front - 0.8) c.broken.head = true; else if (lp.z < -c.S.rear + 0.6) c.broken.tail = true; }
    this.G.bus.emit('vehicles:shot', { carId: c.id });
  },

  // ---------------- townspeople talk (proximity chat lines nobody else took)
  pedTarget() {
    const G = this.G; if (this.pinPed && this.peds.get(this.pinPed)?.n.position.distanceTo(G.player.position) < 6) return this.pinPed;
    const t = G.interact.target?.(); if (t && this.peds.get(t.id)) return t.id;
    const eye = G.player.eye; const look = G.player.lookDir(); let best = null;
    for (const [id, P] of this.peds.peds) { const n = P.n; if (!n.visible || !n.alive) continue; const v = n.headPos().sub(eye); const d = v.length(); if (d > 8) continue; const a = v.normalize().angleTo(look); if (a < 0.12 + 0.4 / Math.max(d, 1) && (!best || a < best.a)) best = { id, a }; if (d < 3 && (!best || d < 1.5)) best = best || { id, a }; }
    return best?.id || (this.talkPed && this.peds.get(this.talkPed)?.n.position.distanceTo(G.player.position) < 6 ? this.talkPed : null);
  },
  pedTagLater() { setTimeout(() => { const to = document.querySelector('.pc-in .to'); if (to && this.pinPed) to.textContent = 'to ' + this.peds.get(this.pinPed).def.name.split(' ')[0]; }, 30); },
  async pedHeard(e) {
    const G = this.G; if (e.to?.length) return; const id = this.pedTarget(); this.pinPed = null; if (!id) return;
    const P = this.peds.startTalk(id, 40); if (!P) return; this.talkPed = id; const n = P.n; const def = P.def;
    P.talk.push({ who: 'Gene', text: e.text }); if (P.talk.length > 12) P.talk.splice(0, P.talk.length - 12);
    const knows = (G.perception?.known?.(id) || []).slice(-4).map((f) => f.text);
    const sit = { time: G.clock.time(), date: G.clock.date(), weekday: G.clock.weekday(), where: G.perception?.zoneLabel?.(n.position) || 'outside', weather: 'January, snow on the ground, cold', near: 'Fennimore Precision Medical (a small machine shop, 1180 Tamworth Rd)', knows,
      boss: S_NAME(G), bossDriving: !!this.S.player, bossHolding: G.inventory.held()?.def?.name || null };
    n.say('...', { seconds: 6 });
    try {
      const r = await G.api('/api/vehicles/talk', { id, name: def.name, age: def.age, persona: def.persona, history: P.talk, situation: sit });
      const line = String(r?.say || '').trim() || "Sorry, I've got to go."; P.talk.push({ who: def.name.split(' ')[0], text: line }); n.say(line, { seconds: Math.min(9, 2.5 + line.length / 14) });
      if (r?.action === 'leave') { P.talkT = 2; } if (r?.action === 'flee') this.peds.flee(id, G.player.position, 'scream');
      G.bus.emit('vehicles:pedSaid', { id, text: line });
    } catch (err) { n.say(pick(["Hm? Sorry, can't stop.", 'Cold out, huh.', "I'm late, sorry."]), { seconds: 3 }); console.warn('[vehicles] talk', err.message); }
  },

  // ---------------- fuel: burn while the engine runs (distance at the car's mpg x vehicles.fuelBurn, plus idle); empty = sputter, stall
  burnFuel(dt, c) {
    const G = this.G; const S = this.S; if (!c.engine || c.fuel == null) return;
    const k = Number(G.settings.get('vehicles.fuelBurn') ?? 10); const mpg = MPG[c.kind] || 22;
    c.fuel = Math.max(0, c.fuel - (Math.abs(c.speed) * dt / 1609.34 / mpg + 0.4 * dt / 3600) * k);
    if (c.fuel < 0.35 && c.fuel > 0) { S.sputter = (S.sputter || 0) + dt; if (Math.sin(S.sputter * 11) + Math.sin(S.sputter * 4.3) > 0.6) c.input.throttle = 0;
      if (!S.lowWarned) { S.lowWarned = true; G.hud.toast('The engine is sputtering - almost out of gas', 'warn', 3); } }
    if (c.fuel <= 0) { c.engine = false; c.input.throttle = 0; G.hud.toast('Out of gas. The engine dies.', 'bad', 4); G.bus.emit('vehicles:outOfGas', { carId: c.id }); }
    if (c.fuel > 0.6) S.lowWarned = false;
  },
  // ---------------- drunk driving: steering lags and wanders with G.places.drunk() (0..1); over 0.3 near police = DUI
  drunkInput(dt, c) {
    const G = this.G; const S = this.S; const d = Math.max(0, Math.min(1, Number(G.places?.drunk?.() ?? 0) || 0)); const I = c.input;
    if (d < 0.05) { S.steerLag = I.steer; return; }
    const tau = 0.06 + 0.55 * d; S.steerLag = (S.steerLag ?? 0) + (I.steer - (S.steerLag ?? 0)) * Math.min(1, dt / tau);
    const wob = (Math.sin(S.t * 1.7) * 0.6 + Math.sin(S.t * 0.53 + 1.3) * 0.4) * 0.38 * d;
    I.steer = clamp(S.steerLag + wob, -1, 1); if (I.throttle > 0 && Math.sin(S.t * 2.3) > 1 - d) I.throttle = Math.min(1, I.throttle * 1.0) * (0.6 + 0.4 * Math.random());
    S._duiT = (S._duiT || 0) - dt; if (S._duiT <= 0) { S._duiT = 1; if (d >= 0.3 && Math.abs(c.speed) > 2 && this.policeNear(c.pos, 28)) this.checkDui('police'); }
  },
  policeNear(p, r) {
    const G = this.G; const near = (q) => q && Math.hypot(q.x - p.x, q.z - p.z) < r;
    try { if ((G.modules.emergency?.api?.policeUnits?.() || []).some(near)) return true; } catch { /* */ }
    for (const id of ['S09', 'S10']) { const n = G.npcs.get(id); if (n?.visible && n.root.visible !== false && near(n.position)) return true; }
    const C = G.modules.combat?.api?.combat; if (C?.actors?.some?.((a) => a.kind === 'police' && a.alive && near(a.pos))) return true;
    return false;
  },
  checkDui(why) {
    const G = this.G; const S = this.S; const c = S.player; if (!c || (S._duiAt && S.t - S._duiAt < 120)) return;
    const d = Number(G.places?.drunk?.() ?? 0) || 0; if (d < 0.3) return; S._duiAt = S.t;
    G.bus.emit('vehicles:dui', { carId: c.id, why, drunk: +d.toFixed(2), x: c.pos.x, z: c.pos.z });
    if (G.places?.dui) { c.input.throttle = 0; c.input.brake = 1; G.places.dui({ x: c.pos.x, z: c.pos.z, why, carId: c.id }); }
  },
  // ---------------- module API (G.modules.vehicles.api): fuel for places' pumps, cars for other modules
  makeApi(G) {
    const self = this; const S = this.S; const car = (id = 'P01') => S.cars.find((c) => c.id === id) || S.byOwner.get(id) || null;
    return {
      car, player: () => S.player?.id || null,
      fuel: { get: (id = 'car-P01') => car(id)?.fuel ?? null, capacity: (id = 'car-P01') => { const c = car(id); return c ? fuelCap(c) : 26; },
        add: (id, gal) => { const c = car(id); if (!c) return null; c.fuel = Math.min(fuelCap(c), (c.fuel ?? 0) + Math.max(0, gal)); if (c.fuel > 0 && c === S.player && c.health > 0) c.engine = true; return c.fuel; } },
      exit: () => self.exit(true),
      // a spare car drives the road graph from a map edge to `to` (a kerb point) and stops; resolves { car, leave() } when parked
      arrive: (to, o = {}) => new Promise((res) => {
        const R = self.roads; const c = self.spare(o.model || 'sedan_navy', o.key || 'arrive'); if (!c) { res(null); return; }
        // the kerb: the nearest point on a lane (keep right) next to `to`; drive to that lane's start node, then along it
        let best = null; for (const e of R.edges) { if (e.cls === 'drive' || R.nodes.get(e.a)?.property || R.nodes.get(e.b)?.property) continue;
          for (const [from, ln] of [[e.a, e.lane_ab], [e.b, e.lane_ba]]) { if (!ln || ln.length < 2) continue;
            for (let k = 0; k < ln.length - 1; k++) { const A = ln[k], B = ln[k + 1]; const L2 = (B.x - A.x) ** 2 + (B.z - A.z) ** 2 || 1; const t = Math.max(0, Math.min(1, ((to.x - A.x) * (B.x - A.x) + (to.z - A.z) * (B.z - A.z)) / L2));
              const q = { x: A.x + (B.x - A.x) * t, z: A.z + (B.z - A.z) * t }; const d = Math.hypot(q.x - to.x, q.z - to.z); if (!best || d < best.d) best = { d, q, from }; } } }
        const pp = G.player.position; const destId = best ? best.from : R.nearestNode(to.x, to.z).id; const endPt = best ? best.q : { x: to.x, z: to.z };
        const ends = [...R.ends].filter((n) => !n.property && n.id !== destId).sort((a, b) => Math.hypot(b.x - pp.x, b.z - pp.z) - Math.hypot(a.x - pp.x, a.z - pp.z));
        let ids = null; for (const e of ends) { ids = R.route(e.id, destId); if (ids && ids.length >= 2) break; }
        if (!ids || ids.length < 2) { c.inUse = false; res(null); return; }
        const pts = R.lanePath(ids, { endPt }); const p0 = pts[0], p1 = pts[1];
        c.pos.set(p0.x, 0, p0.z); c.h = Math.atan2(p1.x - p0.x, p1.z - p0.z); c.vel.set(0, 0); c.y = G.world.groundAt(c.pos.x, c.pos.z); c.label = o.label || 'Car'; c.engine = true;
        pts[pts.length - 1].vend = true;
        const leave = () => new Promise((done) => { const from = R.nearestNode(c.pos.x, c.pos.z); const end = ends[0]; const ids2 = R.route(from.id, end.id);
          if (!ids2 || ids2.length < 2) { self.release(c); done(); return; } const pts2 = R.lanePath(ids2, { startPt: { x: c.pos.x, z: c.pos.z } }); pts2[pts2.length - 1].vend = true;
          c.engine = true; self.drive(c, pts2, { name: o.name || 'a driver', vmax: 14, onDone: () => { self.release(c); done(); } }); });
        self.drive(c, pts, { name: o.name || 'a driver', vmax: o.vmax || 13, onDone: () => { c.inUse = o.key || 'arrive'; self.sleep(c); res({ car: c, pos: { x: c.pos.x, z: c.pos.z }, door: c.driverDoor?.() || { x: c.pos.x, z: c.pos.z }, leave }); } });
      }),
    };
  },

  // ---------------- per frame
  update(dt, G) {
    const S = this.S; if (!S) return; S.t += dt;
    if (S.timers.length) for (const tm of S.timers.filter((x) => x.at <= S.t)) { S.timers.splice(S.timers.indexOf(tm), 1); try { tm.fn(); } catch (e) { console.error('[vehicles] timer', e); } }
    this.roads.update(dt);
    // player input
    const pc = S.player;
    if (pc) { const k = S.keys; const I = pc.input; const fw = !!k.KeyW, bk = !!k.KeyS; const sp = pc.speed;
      I.handbrake = !!k.Space; I.steer = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0);
      if (fw) { I.throttle = 1; I.brake = sp < -0.5 ? 1 : 0; I.reverse = false; }
      else if (bk) { if (sp > 0.6) { I.brake = 1; I.throttle = 0; I.reverse = false; } else { I.reverse = true; I.throttle = 1; I.brake = 0; } }
      else { I.throttle = 0; I.brake = 0; I.reverse = false; }
      if (!G.player.locked || G.ui.anyOpen()) { I.throttle = 0; I.brake = 0.3; }
      this.drunkInput(dt, pc); this.burnFuel(dt, pc);
    }
    for (const d of [...S.drivers]) d.update(dt);
    // physics + collisions
    const grip = (c) => this.grip(c);
    this.sim.step(dt, S.cars.filter((c) => c.root.visible !== false), grip);
    for (const c of S.cars) { if (c.role === 'free' && !c.asleep && Math.abs(c.speed) < 0.05 && Math.abs(c.yawRate) < 0.02) { c.role = 'parked'; this.sleep(c); } c.animate(dt); }
    const vis = S.cars.filter((c) => c.root.visible !== false); this.sim.people(vis.filter((c) => !c.asleep || c.root.visible), this.persons());
    this.processHits();
    for (const c of vis) if (!c.asleep && Math.abs(c.speed) > 7) this.peds.dodge(c);
    // lights: AI at dusk / night, the player auto unless toggled (L)
    const night = this.night(); for (const c of vis) { if (c === pc) c.headOn = S.lightsManual ?? night; else if (c.driver) c.headOn = night; else if (c.role === 'parked') c.headOn = false; }
    this.updateHeadlight(pc); this.pools(vis, pc);
    // the player's body + camera
    if (pc) this.camera(dt, pc); else if (this._cabCar) this.cabGlass(null, false); this.hudUpdate(pc);
    this.smoke(dt, vis);
    this.sounds(vis);
    this.traffic(dt);
    if (G.settings.get('vehicles.peds') !== false) this.peds.update(dt);
    this._cm = (this._cm || 0) + dt; if (this._cm > 1) { this._cm = 0; this.commute.update(); }
    // LOD for parked cars: lights off + far -> hidden lenses
    const cp = G.camera.position; for (const c of vis) { if (!c.asleep) continue; const far = Math.hypot(c.pos.x - cp.x, c.pos.z - cp.z) > 22; for (const k of ['lights_head', 'lights_brake', 'lights_reverse', 'lights_marker']) { const nd = c.nodes[k]; if (nd) nd.visible = !far; } }
  },
  grip(c) {
    const G = this.G; if (G.world.inside(c.pos.x, c.pos.z)) return 1.0;
    const W = G.modules.town?.api?.weather?.() || G.weather || null; const snow = W?.snow ?? W?.snowCover ?? 0.8;
    const onRoad = this.roads.edges.some((e) => { const a = this.roads.nodes.get(e.a), b = this.roads.nodes.get(e.b); const L = e.len || 1; const t = clamp(((c.pos.x - a.x) * (b.x - a.x) + (c.pos.z - a.z) * (b.z - a.z)) / (L * L), 0, 1); return Math.hypot(a.x + (b.x - a.x) * t - c.pos.x, a.z + (b.z - a.z) * t - c.pos.z) < e.lanes * 2 + 1; });
    return onRoad ? 1 - 0.42 * snow : (G.world.zoneAt(c.pos.x, c.pos.z) === 'parking' ? 1 - 0.5 * snow : 1 - 0.58 * snow);
  },
  night() { const s = this.G.clock.sun; return s.elevation < 4 || s.day < 0.35; },
  updateHeadlight(pc) {
    const L = this.headLight; const on = pc && pc.headOn && !pc.broken.head; L.intensity = on ? 2600 : 0; this.cone.visible = false;
    if (!pc) return; const f = pc.fwd(); const p = pc.local(0, pc.S.front + 0.35); L.position.set(p.x, pc.y + 0.72, p.z); // just ahead of the bumper: lights the road, not the hood L.target.position.set(p.x + f.x * 20, pc.y - 1.5, p.z + f.z * 20); L.target.updateMatrixWorld();
  },
  // headlight pools for every other car with lights on: one additive ground quad each (no real lights: shader cost)
  pools(cars, pc) {
    const G = this.G; if (!this._poolTex) { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const x = cv.getContext('2d');
      const im = x.createImageData(64, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const u = (i - 31.5) / 32, v = j / 127; // v 0 = at the bumper
        const w = 0.35 + 0.65 * v; const side = Math.max(0, 1 - (u / w) ** 2); const along = Math.min(1, v * 6) * (1 - v) ** 1.6; const a = side * along; const o = (j * 64 + i) * 4;
        im.data[o] = 255; im.data[o + 1] = 236; im.data[o + 2] = 208; im.data[o + 3] = Math.round(255 * Math.min(1, a * 1.4)); }
      x.putImageData(im, 0, 0); x.globalCompositeOperation = 'copy'; this._poolTex = new THREE.CanvasTexture(cv); this._poolTex.colorSpace = THREE.SRGBColorSpace; }
    for (const c of cars) { const on = c.headOn && !c.broken.head && c.root.visible;
      if (!c.pool && !on) continue;
      if (!c.pool) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 11), new THREE.MeshBasicMaterial({ map: this._poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }));
        m.rotation.x = -Math.PI / 2; m.renderOrder = 2; m.name = 'vehicles:pool'; c.root.add(m); m.position.set(0, 0.03, c.S.front + 5.3); c.pool = m; m.frustumCulled = true; }
      c.pool.visible = on; if (on) c.pool.material.opacity = 0.4 * (1 - Math.min(1, this.G.clock.sun.day * 2)); }
  },
  makeCone(G) { const g = new THREE.PlaneGeometry(1, 1); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0.0, depthWrite: false })); m.visible = false; G.scene.add(m); return m; },
  camera(dt, c) {
    const G = this.G; const S = this.S; const cam = G.camera; S.lookT -= dt; if (S.lookT <= 0) { S.camYaw *= 1 - Math.min(1, dt * 2.2); S.camPitch += (-0.08 - S.camPitch) * Math.min(1, dt * 1.5); }
    const pp = c.local(c.S.eye[0], c.S.seat[1]); G.player.position.set(pp.x, c.y, pp.z); G.player.yaw = c.h + Math.PI; G.player.hand.visible = false;
    const sh = this.shake || 0; this.shake = Math.max(0, sh - dt * 2.5); const jx = (Math.random() - 0.5) * sh * 0.12, jy = (Math.random() - 0.5) * sh * 0.12;
    this.cabGlass(c, S.cam === 'cab');
    if (S.cam === 'cab') {
      const e = c.local(c.S.eye[0], c.S.eye[2]); cam.position.set(e.x + jx, c.y + c.S.eye[1] + c.pitch * 0.5 + jy, e.z);
      cam.rotation.set(S.camPitch + c.pitch * 0.9, c.h + Math.PI + S.camYaw, -c.roll * 0.8, 'YXZ'); cam.updateMatrixWorld(); this.camPos = null; return;
    }
    const cc = c.centre.clone(); const yaw = c.h + S.camYaw + (Math.abs(c.speed) > 0.5 && c.speed < -0.5 && S.lookT <= 0 ? 0 : 0);
    const dist = 6.2 + Math.min(2.5, Math.abs(c.speed) * 0.08) + c.L * 0.25; const hgt = 1.6 + c.S.h * 0.55 - S.camPitch * 4;
    const want = new THREE.Vector3(cc.x - Math.sin(yaw) * dist, c.y + hgt, cc.z - Math.cos(yaw) * dist);
    const pivot = new THREE.Vector3(cc.x, c.y + c.S.h * 0.75, cc.z); const dir = want.clone().sub(pivot); const L = dir.length(); dir.normalize();
    const hit = G.world.raycast(pivot, dir, L, { people: false }); if (hit && hit.what === 'wall') want.copy(pivot).addScaledVector(dir, Math.max(1.2, hit.distance - 0.35));
    if (!this.camPos) this.camPos = want.clone(); else this.camPos.lerp(want, Math.min(1, dt * 7));
    const gy = G.world.groundAt(this.camPos.x, this.camPos.z) + 0.4; if (this.camPos.y < gy) this.camPos.y = gy;
    cam.position.set(this.camPos.x + jx, this.camPos.y + jy, this.camPos.z); cam.lookAt(pivot.x + Math.sin(c.h) * 2, pivot.y + 0.2, pivot.z + Math.cos(c.h) * 2); cam.updateMatrixWorld();
  },
  // the atlas bakes the glass opaque and dark; from the driver's seat its back faces are dropped so you see out
  cabGlass(c, on) {
    if (this._cabCar && (this._cabCar !== c || !on)) { const k = this._cabCar; k.body.traverse((o) => { if (o.isMesh && o.userData.matOut) { o.material = o.userData.matOut; o.userData.matOut = null; } }); this._cabCar = null; }
    if (!on || this._cabCar === c) return; this._cabCar = c;
    c.body.traverse((o) => { if (!o.isMesh || /^lights/.test(o.parent?.name || o.name)) return; const m0 = o.material; if (!m0.map) return;
      const m = (m0.userData.cabClone ||= (() => { const m = m0.clone(); m.side = THREE.DoubleSide; m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) < 0.032) discard;'); }; m.customProgramCacheKey = () => 'vehicles-cab'; return m; })());
      o.userData.matOut = m0; o.material = m; });
  },
  hudUpdate(c) {
    const on = !!c && this.G.started; this.hud.style.display = on ? 'block' : 'none'; this.tip.style.display = on && this.G.player.locked ? 'block' : 'none'; if (!on) return;
    const mph = Math.abs(c.speed) * 2.237; const g = c.input.reverse && c.speed < 0.5 ? 'R' : Math.abs(c.speed) < 0.3 ? 'N' : 'D';
    const fu = c.fuel ?? fuelCap(c); const k = `${Math.round(mph)}|${g}|${Math.round(c.health)}|${c.headOn}|${this.S.cam}|${fu.toFixed(1)}`; if (k === this._hk) return; this._hk = k;
    this.hud.innerHTML = `<div class="st">${c.label}</div><div><span class="sp">${Math.round(mph)}</span><span class="u">mph ${g}</span></div><div class="st">${c.headOn ? 'lights on · ' : ''}${this.S.cam === 'cab' ? 'cab view' : 'chase cam'}</div><div class="bar"><i style="width:${Math.max(0, c.health)}%;background:${c.health < 35 ? '#d9534f' : c.health < 70 ? '#e6a23c' : '#7bc47f'}"></i></div><div class="st">fuel ${fu.toFixed(1)} / ${fuelCap(c)} gal${fu < 0.35 ? ' - EMPTY' : fu < fuelCap(c) * 0.12 ? ' - low' : ''}</div>`;
  },
  // damaged engines smoke (sprite puffs, pooled)
  smoke(dt, cars) {
    const G = this.G; if (!this.puffs) { const tex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); return t; })();
      this.puffs = []; for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: 0x777777 })); s.visible = false; G.scene.add(s); this.puffs.push({ s, t: 0, life: 0, v: new THREE.Vector3() }); } this.puffI = 0; }
    for (const c of cars) { if (c.health >= 45) continue; c._smk = (c._smk || 0) - dt; if (c._smk > 0) continue; c._smk = c.health <= 0 ? 0.08 : c.health < 25 ? 0.14 : 0.3;
      const P = this.puffs[this.puffI++ % this.puffs.length]; const p = c.local(0, c.S.front - 0.7); P.s.position.set(p.x + rnd(-0.2, 0.2), c.y + c.S.h * 0.6, p.z + rnd(-0.2, 0.2)); P.v.set(rnd(-0.2, 0.2), rnd(0.8, 1.4), rnd(-0.2, 0.2)); P.t = 0; P.life = rnd(1.8, 2.8); P.s.visible = true; P.s.material.color.setHex(c.health <= 0 ? 0x222222 : 0x8a8a8a); }
    for (const P of this.puffs) { if (!P.s.visible) continue; P.t += dt; if (P.t > P.life) { P.s.visible = false; continue; } const k = P.t / P.life; P.s.position.addScaledVector(P.v, dt); P.s.scale.setScalar(0.5 + k * 2.2); P.s.material.opacity = 0.45 * (1 - k); }
  },
  sound() { return this.G.settings.get('vehicles.sound') !== false; },
  stopSnd(c) { const s = this.S.snd.get(c); if (s) { s.stop(); this.S.snd.delete(c); } },
  sounds(cars) {
    const G = this.G; const S = this.S; if (!this.sound()) { for (const c of [...S.snd.keys()]) this.stopSnd(c); return; }
    if (!SND.audioReady() && !S.player) return; SND.listener(G.camera); const cp = G.camera.position;
    const near = cars.filter((c) => c.engine && !c.asleep && c.root.visible).map((c) => ({ c, d: Math.hypot(c.pos.x - cp.x, c.pos.z - cp.z) })).filter((x) => x.d < 40 || x.c === S.player).sort((a, b) => a.d - b.d).slice(0, 4);
    const keep = new Set(near.map((x) => x.c)); for (const c of [...S.snd.keys()]) if (!keep.has(c)) this.stopSnd(c);
    for (const { c } of near) { let s = S.snd.get(c); if (!s) { s = SND.engineSound(c.kind); if (!s) continue; S.snd.set(c, s); } s.update({ x: c.pos.x, z: c.pos.z, y: c.y + 0.6 }, c.rpm, c.slip, c.speed, c.engine && c.health > 0, c === S.player); }
  },
  serialize(G) { const S = this.S; return { cars: S.cars.filter((c) => !c.spare).map((c) => ({ ...c.toJSON(), fuel: +(c.fuel ?? fuelCap(c)).toFixed(3), away: !c.root.visible })), commute: this.commute.toJSON() }; },

  // ---------------- test hooks (window.__test.vehicles)
  testApi(G) {
    const self = this; const S = this.S;
    return {
      state: () => ({ cars: S.cars.filter((c) => c.root.visible).map((c) => ({ id: c.id, model: c.model, role: c.role, x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), h: +c.h.toFixed(2), v: +c.speed.toFixed(1), health: Math.round(c.health), asleep: c.asleep, head: c.headOn, driver: c.driver?.name || null })),
        player: S.player?.id || null, cam: S.cam, traffic: S.traffic.size, drivers: S.drivers.size, peds: [...self.peds.peds.values()].map((P) => ({ id: P.def.id, mode: P.mode, x: +P.n.position.x.toFixed(1), z: +P.n.position.z.toFixed(1), vis: P.n.visible })),
        commute: Object.fromEntries([...self.commute.st].map(([k, v]) => [k, v.phase])), roads: self.roads.placeholder ? 'placeholder' : 'town', rail: self.roads.rail.active }),
      enter: (id) => self.enter(S.cars.find((c) => c.id === id) || S.byOwner.get(id || 'P01')), exit: () => self.exit(true),
      keys: (o) => { for (const [k, v] of Object.entries(o)) S.keys[k] = v; },
      cam: (m) => { S.cam = m; }, car: (id) => S.cars.find((c) => c.id === id) || S.byOwner.get(id), self,
      place: (id, x, z, h) => { const c = S.cars.find((q) => q.id === id) || S.byOwner.get(id); self.wake(c); c.pos.set(x, 0, z); c.h = h; c.vel.set(0, 0); c.y = G.world.groundAt(x, z); c.apply(); return c.id; },
      rail: (on) => { self.roads.rail.active = on; self.roads.rail.t = on ? 0 : 0; self.roads.rail.dur = 60; },
      // fixed-step run without rendering (SwiftShader draws a frame in seconds): the core loop minus post.render
      run: (sec, dt = 0.05) => { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { G.clock.tick(dt); G.player.update(dt); G.npcs.update(dt); G.doors?.update?.(dt);
        for (const m of Object.values(G.modules)) if (m.update) { try { m.update(dt, G); } catch (e) { console.error('[vehicles test] update', e); } } G.bus.emit('game:tick', { dt, t: G.clock.t }); } return n; },
      through: (node, n = 2) => { const R = self.roads; const out = []; const ends = R.ends;
        for (let k = 0; k < n; k++) for (let tries = 0; tries < 40; tries++) { const a = pick(ends), b = pick(ends); if (a === b) continue; const nn = R.nodes.get(node); if (nn && Math.hypot(a.x - nn.x, a.z - nn.z) < 30) continue; const ids = R.route(a.id, b.id); if (!ids || !ids.slice(1, -1).includes(node)) continue;
          const c = self.spare(pick(TRAFFIC_MODELS), 'traffic'); if (!c) break; if (self.launch(c, ids, 0)) { out.push(ids.join('>')); break; } c.inUse = false; }
        return out; },
      spawnTraffic: () => { self._trafT = 0; self.traffic(0); }, peds: self.peds, commute: self.commute,
    };
  },
};
function S_NAME(G) { return G.seatPerson?.()?.name || 'Gene Haverstock'; }
export default mod;
