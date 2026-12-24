// Co-workers commute in their own cars instead of appearing at the lot edge (hooks the core routine runner through
// the adapter: G.npcs.runOne is wrapped, nothing in game/ changes). Arrival: their car drives in from the end of the
// road a little before their first routine step, parks in their stall, they get out at the driver door and the core
// routine walks them in. Leaving: they walk out of the main door to their car, get in, back out and drive off.
// Three people are dropped off / picked up at the kerb. A car the boss has taken (moved / wrecked) changes that:
// at home time they walk to the empty stall, say so, remember it ("my car was stolen") and get a ride.
import { Driver } from './drivers.js';

export const STALL_Z = -14.45;
export const COMMUTERS = {
  P02: { model: 'sedan_white', x: -9.3, label: "Denise's sedan" }, P03: { model: 'sedan_silver', x: -6.6, label: "Nolan's sedan" },
  P10: { model: 'suv_grey', x: -1.2, label: "Rick's SUV" }, P04: { model: 'sedan_red', x: 4.2, label: "Tammy's sedan" },
  P06: { model: 'sedan_navy', x: 6.9, label: "Ivan's sedan" }, P07: { model: 'suv_olive', x: 9.6, label: "Luis's SUV" },
  P11: { model: 'pickup_white', x: -12.0, label: "Butch's pickup" },
  P05: { dropoff: 'suv_olive', by: 'his mom' }, P08: { dropoff: 'pickup_white', by: 'her husband' }, P09: { dropoff: 'sedan_silver', by: 'her partner' },
};
export const GENE = { model: 'pickup_gene', x: -3.9, label: "Gene's pickup" };
const KERB = { x: 2.6, z: -21.6 }; // drop-off / pick-up point in the aisle (faces west)
const LOT_ENTRY = [{ x: 4.0, z: -27.0, v: 4 }, { x: 3.2, z: -24.0, v: 3.5 }];

// where a commuter gets in / out: the driver-side rear corner, in the aisle (the gap between stall cars is too
// narrow for the nav grid; the door still swings)
const kerbSide = (car) => car.local(car.S.w / 2 + 0.35, -car.S.rear - 0.55);
export function stallPose(S, x) { const oz = STALL_Z - (S.front - S.rear) / 2; return { x, z: oz, h: 0 }; }

export function makeCommute(G, ctx) {
  const st = new Map(); // id -> { phase, car, drop }
  const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const firstStep = (n) => { const r = n.routine; return r?.length ? hm(r[0].time) - 10 : 6 * 60; };
  const orig = G.npcs.runOne.bind(G.npcs);
  // commuters live out of town: they come and go by the Tamworth Rd ends when the graph has them
  const roadEnd = () => { const R = ctx.roads; const tam = R.ends.filter((e) => Math.abs(e.z + 32) < 12); const ends = tam.length ? tam : R.ends; return ends[Math.floor(Math.random() * ends.length)] || R.ends[0]; };
  const lotNode = () => ctx.roads.lotNode || ctx.roads.nearestNode(4, -32);
  // road part from an end node to the lot (lane points), then the lot points
  function inRoute(lotPts) { const R = ctx.roads; const a = roadEnd(); const ids = R.route(a.id, lotNode().id) || [a.id, lotNode().id]; const pts = R.lanePath(ids);
    if (!R.lotNode) { pts.pop(); pts.push(...LOT_ENTRY); } else pts.push({ x: pts[pts.length - 1].x + 0.6, z: -22.6, v: 3 });
    return { pts: [...pts, ...lotPts], start: a }; }
  function outRoute(fromPts) { const R = ctx.roads; const b = roadEnd(); const ids = R.route(lotNode().id, b.id) || [lotNode().id, b.id]; const pts = R.lanePath(ids);
    if (!R.lotNode) { pts.shift(); pts.unshift({ x: 3.4, z: -25.5, v: 4 }); } else pts.unshift({ x: pts[0].x + 0.4, z: -21.6, v: 3 });
    return [...fromPts, ...pts.map((p, i) => (i === pts.length - 1 ? { ...p, vend: true } : p))]; }
  function placeAtStart(car, pts) { const p0 = pts[0], p1 = pts[1]; car.pos.set(p0.x, 0, p0.z); car.h = Math.atan2(p1.x - p0.x, p1.z - p0.z); car.pos.x += Math.sin(car.h) * car.S.rear; car.pos.z += Math.cos(car.h) * car.S.rear; car.vel.set(Math.sin(car.h) * 8, Math.cos(car.h) * 8); car.y = G.world.groundAt(car.pos.x, car.pos.z); }
  function stallIn(car, x) { const P = stallPose(car.S, x); const fz = P.z + car.S.wb; const side = x < 3.2 ? 1 : -1; return [{ x: x + 3.4 * side, z: -21.4, v: 3 }, { x: x + 1.0 * side, z: -19.6, v: 2.2 }, { x, z: fz - 1.2, v: 1.6 }, { x, z: fz, v: 1.0 }]; }
  function stallOut(car, x) { // back out (rear axle points) swinging the tail away from the exit, then forward to the aisle
    const P = stallPose(car.S, x); const ex = ctx.roads.lotNode ? ctx.roads.lotNode.x : 3.2; const e = x < ex ? -1 : 1;
    return [{ x, z: P.z, rev: true, v: 1.5 }, { x, z: P.z - 2.2, rev: true, v: 1.5 }, { x: x + 1.0 * e, z: P.z - 4.6, rev: true, v: 1.3 }, { x: x + 2.8 * e, z: P.z - 6.6, rev: true, v: 1.2 }, { x: x - 1.5 * e, z: -22.6, v: 2.5 }]; }
  const inLot = (car) => car && car.pos.x > -15 && car.pos.x < 16 && car.pos.z > -24 && car.pos.z < -9;
  const atStall = (car, x) => car && Math.hypot(car.pos.x - x, car.pos.z - stallPose(car.S, x).z) < 1.2 && Math.abs(Math.sin(car.h)) < 0.2;

  function parkAt(car, x) { const P = stallPose(car.S, x); car.pos.set(P.x, 0, P.z); car.h = 0; car.vel.set(0, 0); car.yawRate = 0; car.steer = 0; car.y = G.world.groundAt(P.x, P.z); car.root.visible = true; ctx.sleep(car); car.apply(); }
  function stash(car) { ctx.sleep(car); car.unblock(); car.root.visible = false; car.pos.set(0, 0, -200); car.apply(); }
  const free = (car) => car && car.health > 0 && ctx.playerCar() !== car && !car.driver;

  function startIn(n, s) {
    const C = COMMUTERS[n.id]; const fast = G.clock.speed > 4;
    if (C.dropoff) { const car = ctx.spareCar(C.dropoff, n.id + ':ride'); s.car = car; if (!car) { s.phase = 'in-car'; return; }
      if (fast) { s.phase = 'in-car'; return; }
      const { pts } = inRoute([{ x: 2.0, z: -22.3, v: 3 }, { x: KERB.x - 1.5, z: KERB.z, v: 1.2, vend: false }]); placeAtStart(car, pts); car.root.visible = true; s.phase = 'driving-in';
      ctx.drive(car, pts, { name: C.by, onDone: () => { s.phase = 'in-car'; s.dropCar = car; } }); return; }
    const car = s.car; if (!car || car.health <= 0) { s.phase = 'in-car'; s.noCar = true; return; } // wrecked: got a ride (appears at the kerb)
    if (!free(car)) { s.phase = 'in-car'; s.noCar = true; return; }
    if (fast || (inLot(car) && atStall(car, C.x))) { parkAt(car, C.x); s.phase = 'in-car'; return; }
    const { pts } = inRoute(stallIn(car, C.x)); placeAtStart(car, pts); car.root.visible = true; s.phase = 'driving-in';
    ctx.drive(car, pts, { name: n.name, onDone: () => { parkAt(car, C.x); car.block(); s.phase = 'in-car'; G.bus.emit('vehicles:parked', { id: n.id, carId: car.id }); } });
  }
  function emerge(n, s) {
    const C = COMMUTERS[n.id]; let at;
    if (C.dropoff || s.noCar) { const car = s.dropCar; at = car ? car.local(-car.S.w / 2 - 0.7, car.S.seat[1]) : { x: KERB.x, z: KERB.z + 1.2 };
      if (car) { car.doorCycle(400); ctx.after(2.2, () => leaveWith(car)); s.dropCar = null; } }
    else { const car = s.car; at = kerbSide(car); car.doorCycle(500); ctx.clunk(car); }
    n.position.set(at.x, G.world.groundAt(at.x, at.z), at.z); n.visible = n.root.visible = true; n.offsite = false; n.stepIdx = -1; s.phase = 'present'; s.noCar = false;
    G.bus.emit('vehicles:arrived', { id: n.id });
  }
  function leaveWith(car) { const pts = outRoute([{ x: KERB.x - 4, z: -21.8, v: 3 }, { x: -9, z: -22.2, v: 4 }]); ctx.drive(car, [{ x: car.pos.x + Math.sin(car.h) * car.S.wb, z: car.pos.z + Math.cos(car.h) * car.S.wb, v: 2 }, ...pts], { onDone: () => ctx.releaseSpare(car) }); }
  async function leave(n, s) {
    const C = COMMUTERS[n.id]; s.phase = 'leaving'; n.offsite = true; n.stepTarget = null; n.activity = 'Going home';
    const W = G.world; const ok1 = await n.goTo(W.spawnPoints.main_door); if (!ok1 || s.phase !== 'leaving') return abort(n, s);
    const car = s.car;
    if (C.dropoff || !car) { const ok = await n.goTo({ x: KERB.x, z: KERB.z + 1.4 }); if (!ok || s.phase !== 'leaving') return abort(n, s);
      const ride = ctx.spareCar(C.dropoff || 'sedan_silver', n.id + ':ride');
      if (!ride || G.clock.speed > 4) { gone(n, s); return; }
      const { pts } = inRoute([{ x: 2.0, z: -22.3, v: 3 }, { x: KERB.x - 1.5, z: KERB.z, v: 1.2 }]); placeAtStart(ride, pts); ride.root.visible = true; s.phase = 'waiting-ride';
      ctx.drive(ride, pts, { onDone: () => { ride.doorCycle(400); ctx.after(0.9, () => { gone(n, s); leaveWith(ride); }); } }); return; }
    if (!free(car) || !inLot(car)) { // somebody took my car
      const ok = await n.goTo({ x: C.x + 1.6, z: STALL_Z }); if (!ok || s.phase !== 'leaving') return abort(n, s);
      n.say(car && car.health <= 0 ? 'My car... somebody wrecked my car!' : 'Where the hell is my car?!', { seconds: 4 }); s.stolen = true;
      G.perception?.learn?.(n.id, 'car-stolen@' + G.clock.date(), car && car.health <= 0 ? 'my car got wrecked in the lot' : 'my car was gone from the lot when I left work - someone took it', 2, 'found');
      G.bus.emit('vehicles:carMissing', { id: n.id, carId: car?.id }); ctx.after(6, () => gone(n, s)); return;
    }
    const door = kerbSide(car); const ok = await n.goTo({ x: door.x, z: door.z }); if (!ok || s.phase !== 'leaving') return abort(n, s);
    n.visible = n.root.visible = false; car.doorCycle(400); ctx.clunk(car); car.unblock(); s.phase = 'driving-out';
    ctx.after(0.9, () => { if (ctx.playerCar() === car) { s.phase = 'away'; return; } ctx.drive(car, outRoute(stallOut(car, C.x)), { name: n.name, onDone: () => { stash(car); s.phase = 'away'; } }); });
  }
  function gone(n, s) { n.visible = n.root.visible = false; s.phase = 'away'; n.offsite = true; }
  function abort(n, s) { if (s.phase === 'leaving') { s.phase = 'present'; n.offsite = false; } }

  // the wrapped runner
  G.npcs.runOne = function (n, snap = false) {
    const C = COMMUTERS[n.id]; if (!C || n.controller || !n.alive || !n.managed || !ctx.enabled()) return orig(n, snap);
    const s = st.get(n.id); const p = this.plan(n, G.clock.t);
    if (snap) { // load / time jump: straight to where things should be
      const car = s.car; if (car) ctx.cancel(car); if (s.dropCar) { ctx.releaseSpare(s.dropCar); s.dropCar = null; }
      if (!C.dropoff && car) { const stashed = !car.root.visible || car.pos.z < -150; if (!stashed && !atStall(car, C.x)) s.displaced = true; }
      if (p.kind === 'step') { s.phase = 'present'; if (!C.dropoff && car && free(car) && !s.displaced) { parkAt(car, C.x); car.block(); } }
      else { s.phase = 'away'; if (!C.dropoff && car && free(car) && !s.displaced) stash(car); }
      return orig(n, snap);
    }
    if (p.kind === 'off') {
      if (s.phase === 'present' && n.visible && !n.offsite) { leave(n, s); return; }
      if (s.phase !== 'away') return; return orig(n, snap);
    }
    if (p.kind === 'step') {
      if (s.phase === 'away') { startIn(n, s); return; }
      if (s.phase === 'driving-in') return;
      if (s.phase === 'in-car') { emerge(n, s); return orig(n, snap); }
      if (s.phase === 'leaving' || s.phase === 'driving-out' || s.phase === 'waiting-ride') return; // came back mid-way: let it finish
    }
    return orig(n, snap);
  };

  return {
    st,
    async init(carsByOwner) {
      for (const id of Object.keys(COMMUTERS)) st.set(id, { phase: 'away', car: carsByOwner.get(id) || null });
    },
    // look ahead: start driving in a little before the routine wants them
    update() {
      if (!ctx.enabled()) return; const t = G.clock.t; const m = G.clock.minuteOfDay(t);
      for (const [id, s] of st) {
        const n = G.npcs.get(id); if (!n || !n.alive || n.controller || s.phase !== 'away' || !G.clock.isOpenDay(t)) continue;
        const lead = Math.min(120, 40 * G.clock.speed + 2); const f = firstStep(n);
        if (m >= f - lead && m < f && G.npcs.plan(n, t).kind === 'off') startIn(n, s);
      }
    },
    returned(car) { for (const [id, s] of st) if (s.car === car && COMMUTERS[id].x != null && atStall(car, COMMUTERS[id].x)) s.displaced = false; },
    phase: (id) => st.get(id)?.phase, setDisplaced(id, v) { const s = st.get(id); if (s) s.displaced = v; },
    toJSON() { const o = {}; for (const [id, s] of st) if (s.stolen) o[id] = { stolen: true }; return o; },
  };
}
