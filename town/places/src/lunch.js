// Co-workers who go to the Lakeview Diner for lunch (data/places.json "lunch": who, per weekday). At their lunch step
// they walk out to the parking lot and "drive" (hidden; the vehicles module may animate their car - 'places:lunch'
// events), sit together in a booth, Darla brings their plates, and they drive back for the end of lunch, when the core
// routine takes them again. Gene can sit with them and talk (proximity chat goes to them as usual - they are co-workers).
// Works from the clock (idempotent: a clock jump lands everyone in the right phase).
import { hm } from './places.js';

export function makeLunch(G, P) {
  const cfg = P.data.lunch; const L = { st: new Map(), taken: new Map() }; // id -> { tok, phase, seat }
  const OWNER = 'places-lunch';
  const today = (t) => (G.clock.isOpenDay(t) ? cfg[G.clock.weekday(t)] || [] : []);
  const phaseAt = (t) => { const m = G.clock.minuteOfDay(t); const a = hm(cfg.leave), b = hm(cfg.back), d = cfg.driveMin;
    return m < a ? null : m < a + d ? 'out' : m < b - d ? 'diner' : m < b ? 'back' : null; };
  L.seatsTaken = (pid) => L.taken.get(pid) || new Set();
  function seatFor(p, k, n) { // booth seats: up to 3 in one booth (leaves a seat for Gene), 4 = two booths side by side
    const seats = p.L.seats.map((s, i) => ({ s, i })).filter((x) => x.s.booth != null);
    const b0 = n <= 3 ? 0 : Math.floor(k / 2); const inBooth = seats.filter((x) => x.s.booth === b0); return (inBooth[n <= 3 ? [0, 2, 1][k] : (k % 2) * 2] || seats[k]).i; /* facing benches first */
  }
  async function go(id, phase, p, k, n) {
    const npc = G.npcs.get(id); if (!npc || !npc.alive) return; let st = L.st.get(id);
    if (!st) { if (npc.controller && npc.controller !== OWNER) return; const tok = npc.takeControl(OWNER); if (!tok) return; st = { tok, phase: null }; L.st.set(id, st); }
    if (st.phase === phase) return; const prev = st.phase; st.phase = phase;
    const hide = () => { npc.visible = npc.root.visible = false; };
    if (phase === 'out') {
      G.bus.emit('places:lunch', { id, phase: 'leaving', place: p.id });
      const pk = G.world.spawnPoints.parking; const near = Math.hypot(npc.position.x - G.player.position.x, npc.position.z - G.player.position.z) < 30 && npc.visible;
      if (near) { npc.say(['Headin\' to the Lakeview, back in a bit.', 'Lunch at the diner. Want anything, boss?', 'Goin\' to grab a tenderloin.'][k % 3], { seconds: 3 }); await npc.goTo(pk).catch(() => {}); }
      if (st.phase === 'out') hide();
    } else if (phase === 'diner') {
      const i = seatFor(p, k, n); st.seat = i; const set = L.taken.get(p.id) || new Set(); set.add(i); L.taken.set(p.id, set);
      const s = p.L.seats[i]; const w = p.fr.toWorld(s.x, s.z); npc.visible = npc.root.visible = true; P.staff.placeAt(npc, { x: w.x, z: w.z, yaw: p.fr.yaw(s.yaw) }, 'sit');
      npc.activity = 'Lunch at the Lakeview Diner'; G.bus.emit('places:lunch', { id, phase: 'seated', place: p.id, seat: i });
      // Darla brings their plates a little later
      setTimeout(() => { if (st.phase !== 'diner') return; const sv = P.activities.server(p); const menu = p.cfg.menu; const pick = menu.filter((m) => m.kind === 'plate'); const dish = pick[(id.charCodeAt(2) + k) % pick.length];
        if (sv) P.activities.order(p, sv, [dish, menu.find((m) => m.id === 'coffee')], i, { owner: id, silent: true, quick: true }); }, 6000 + k * 1500);
    } else if (phase === 'back') {
      L.taken.get(p.id)?.delete(st.seat); P.activities.clearPlace(p.id, id); hide(); G.bus.emit('places:lunch', { id, phase: 'driving-back', place: p.id });
    }
    void prev;
  }
  function release(id) { const st = L.st.get(id); if (!st) return; const npc = G.npcs.get(id); L.st.delete(id); for (const s of L.taken.values()) s.delete(st.seat);
    if (npc) { const pk = G.world.spawnPoints.parking; npc.visible = npc.root.visible = true; npc.position.set(pk.x, G.world.groundAt(pk.x, pk.z), pk.z); npc.activity = null; npc.releaseControl(st.tok); G.bus.emit('places:lunch', { id, phase: 'back', place: 'lakeview_diner' }); } }
  L.sync = (t = G.clock.t) => {
    const p = P.places.byId.get('lakeview_diner'); if (!p?.built) return; const ids = today(t).filter((id) => G.npcs.get(id)); const ph = phaseAt(t);
    for (const id of [...L.st.keys()]) if (!ids.includes(id) || !ph) release(id);
    if (!ph || !hoursFor(p)) return; ids.forEach((id, k) => go(id, ph, p, k, ids.length));
  };
  const hoursFor = (p) => P.places.hoursFor(p);
  G.bus.on('clock:minute', ({ t }) => L.sync(t)); G.bus.on('clock:set', ({ t }) => setTimeout(() => L.sync(t), 50)); G.bus.on('places:built', ({ id }) => { if (id === 'lakeview_diner') L.sync(); });
  L.who = () => [...L.st.entries()].map(([id, s]) => ({ id, phase: s.phase, seat: s.seat }));
  return L;
}
