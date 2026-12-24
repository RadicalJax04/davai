// Townspeople: a few MPFB people (models/people/T01..T06.glb, built with the game's own MPFB pipeline copied to
// _build/mh) walking the sidewalks, going into places (entrances) for a while, fleeing danger (gunshots heard through
// G.perception.hears, a car speeding at them, a car hitting someone nearby), and answering when addressed (a small
// generic persona, one cheap model call per line through this module's server slot - only when spoken to).
// They are core NPC bodies (G.npcs.spawn, no routine) so combat, perception, emergency and the world queries see them.
const PEOPLE = [
  { id: 'T02', name: 'Прохо́жий', age: 45, voice: 'igor' }, { id: 'T03', name: 'Прохо́жий', age: 31, voice: 'eugene' }, { id: 'T04', name: 'Де́вушка', age: 24, voice: 'vika' },
  { id: 'T05', name: 'Дед', age: 71, voice: 'arkady' }, { id: 'T06', name: 'Же́нщина', age: 39, voice: 'galya' },
];
const RUN = 3.2; const WALK = 1.25;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function makePeds(G, ctx) {
  const roads = ctx.roads; const peds = new Map(); // id -> { def, n, mode, walk, idx, dir, insideT, fleeT, talk: [] }
  const url = (id) => new URL(`../models/people/${id}.glb`, import.meta.url).href;
  const walks = roads.sidewalks;
  const B = roads.raw?.bounds || { x0: -58, z0: -58, x1: 58, z1: 58 }; const within = (p) => p.x > B.x0 + 4 && p.x < B.x1 - 4 && p.z > B.z0 + 4 && p.z < B.z1 - 4;

  function startWalk(P, from = null) {
    const n = P.n; let w, i, dir;
    if (from) { // continue on the polyline that starts / ends near here, else turn round
      const opts = []; for (const cand of walks) for (const [k, d] of [[0, 1], [cand.length - 1, -1]]) { const q = cand[k]; const dd = Math.hypot(q.x - from.x, q.z - from.z); if (dd < 3.5 && cand !== P.walk && within(cand[cand.length - 1 - k])) opts.push({ cand, k, d, dd }); }
      const best = opts.length ? opts[Math.floor(Math.random() * opts.length)] : null;
      if (best && Math.random() < 0.75) { w = best.cand; i = best.k; dir = best.d; } else { w = P.walk; dir = -P.dir; i = dir > 0 ? 0 : w.length - 1; }
    } else { w = pick(walks); i = Math.floor(Math.random() * (w.length - 1)); dir = Math.random() < 0.5 ? 1 : -1; if (dir < 0) i = Math.min(w.length - 1, i + 1); }
    P.walk = w; P.dir = dir; P.idx = i;
    const pts = []; for (let k = i + dir; k >= 0 && k < w.length; k += dir) pts.push({ x: w[k].x + rnd(-0.4, 0.4), z: w[k].z + rnd(-0.4, 0.4) });
    if (!pts.length) pts.push({ x: w[i].x, z: w[i].z });
    // sometimes stop at a place on the way (an entrance close to this walk)
    const ent = roads.entrances.filter((e) => e.placeId !== 'shop' && pts.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 14));
    P.visit = ent.length && Math.random() < 0.45 ? pick(ent) : null;
    if (P.visit) { const k = pts.reduce((b, p, j) => (Math.hypot(p.x - P.visit.x, p.z - P.visit.z) < Math.hypot(pts[b].x - P.visit.x, pts[b].z - P.visit.z) ? j : b), 0); pts.length = k + 1; pts.push({ x: P.visit.x, z: P.visit.z }); }
    walkPath(P, pts, WALK);
  }
  function walkPath(P, pts, speed) { const n = P.n; n.path = pts; n.goal = { target: 'walk', to: pts[pts.length - 1] }; n.speed = speed; n.state = 'walking'; n.playAnim('walk'); P.mode = speed > 2 ? 'flee' : 'walk'; }
  async function spawnOne(def, at) {
    const n = await G.npcs.spawn({ id: def.id, name: def.name, model: url(def.id), at: { x: at.x, z: at.z, yaw: 0 }, person: undefined });
    n.managed = false; n.title = 'Townsperson'; n.person = { id: def.id, name: def.name, title: 'Townsperson', townsperson: true, age: def.age };
    const P = { def, n, mode: 'idle', walk: null, idx: 0, dir: 1, insideT: 0, fleeT: 0, talk: [], lastSeen: 0 };
    peds.set(def.id, P);
    const proxy = G.interact.register({ id: def.id, kind: 'person', name: def.name, npc: n, reach: 3.0, prompts: { use: null, inspect: 'Look at', talk: 'Talk' },
      onInspect: () => G.hud.toast(`${def.name} - lives nearby`, 'info', 3) });
    P.proxy = proxy; startWalk(P); return P;
  }
  // spawn out of the player's sight on a sidewalk
  function spawnPoint() {
    const pp = G.player.position; let best = null;
    for (let k = 0; k < 30; k++) { const w = pick(walks); const a = pick(w); const p = { x: a.x + rnd(-1, 1), z: a.z + rnd(-1, 1) }; if (!within(p)) continue; const d = Math.hypot(p.x - pp.x, p.z - pp.z); if (d > 25 && d < 90 && (!best || Math.random() < 0.5)) best = p; }
    if (!best) for (const w of walks) for (const a of w) { const d = Math.hypot(a.x - pp.x, a.z - pp.z); if (d > 20 && d < 120 && within(a)) return { x: a.x, z: a.z }; }
    return best || { x: walks[0][0].x, z: walks[0][0].z };
  }
  const want = () => { const m = G.clock.minuteOfDay(); return m >= 7 * 60 && m < 19 * 60 ? 5 : m >= 6 * 60 && m < 22 * 60 ? 3 : 1; };

  let acc = 0;
  return {
    peds,
    async init() { const n = want(); const defs = PEOPLE; for (let i = 0; i < defs.length; i++) { const P = await spawnOne(defs[i], spawnPoint()); if (i >= n) hide(P); } },
    update(dt) {
      acc += dt; const tick = acc > 0.5; if (tick) acc = 0;
      let visible = 0; for (const P of peds.values()) if (P.n.visible && P.mode !== 'inside') visible++;
      for (const P of peds.values()) {
        const n = P.n; if (!n.alive || n.state === 'down') { P.mode = 'down'; continue; }
        if (n.controller && n.controller !== 'vehicles') continue; // combat / someone else drives the body
        if (P.mode === 'hidden') { if (tick && visible < want() && Math.random() < 0.08) { const p = spawnPoint(); n.position.set(p.x, G.world.groundAt(p.x, p.z), p.z); n.visible = n.root.visible = true; P.proxy?.update?.({}); startWalk(P); visible++; } continue; }
        if (P.mode === 'inside') { P.insideT -= dt; if (P.insideT <= 0) { n.visible = n.root.visible = true; startWalk(P, { x: n.position.x, z: n.position.z }); } continue; }
        if (P.mode === 'talk') { P.talkT -= dt; if (P.talkT <= 0 || n.position.distanceTo(G.player.position) > 7) { P.mode = 'walk'; startWalk(P, { x: n.position.x, z: n.position.z }); } else n.face(G.player.position); continue; }
        if (n.state !== 'walking' || !n.path) { // arrived
          if (P.mode === 'flee') { P.mode = 'shaken'; P.fleeT = rnd(4, 8); n.playAnim('idle'); continue; }
          if (P.mode === 'shaken') { P.fleeT -= dt; if (P.fleeT > 0) continue; }
          if (P.visit && Math.hypot(n.position.x - P.visit.x, n.position.z - P.visit.z) < 1.5) { P.mode = 'inside'; P.insideT = rnd(25, 70); n.visible = n.root.visible = false; P.visit = null; continue; }
          if (tick && ((visible > want() && Math.random() < 0.3) || n.position.distanceTo(G.player.position) > 130) && n.position.distanceTo(G.player.position) > 30) { hide(P); visible--; continue; }
          startWalk(P, { x: n.position.x, z: n.position.z });
        }
      }
    },
    // danger at pos (shot, crash, a car hitting someone): everyone who perceives it runs away from it
    danger(pos, kind = 'gunshot', exceptId = null) {
      for (const P of peds.values()) {
        const n = P.n; if (!n.visible || !n.alive || n.state === 'down' || P.def.id === exceptId || (n.controller && n.controller !== 'vehicles')) continue;
        const d = Math.hypot(n.position.x - pos.x, n.position.z - pos.z);
        const perceived = G.perception ? (G.perception.hears(P.def.id, pos, kind === 'gunshot' ? 'gunshot' : 'scream') || G.perception.sees(P.def.id, new G.THREE.Vector3(pos.x, 1, pos.z))) : d < 40;
        if (!perceived || d > (kind === 'gunshot' ? 90 : 30)) continue;
        flee(P, pos, kind);
      }
    },
    flee: (id, pos, kind) => { const P = peds.get(id); if (P) flee(P, pos, kind); },
    // a car is coming at people fast: those in its path jump / run aside
    dodge(car) {
      const sp = Math.abs(car.speed); if (sp < 7) return; const f = car.fwd();
      for (const P of peds.values()) { const n = P.n; if (!n.visible || P.mode === 'flee' || n.state === 'down' || (n.controller && n.controller !== 'vehicles')) continue;
        const dx = n.position.x - car.pos.x, dz = n.position.z - car.pos.z; const along = dx * f.x + dz * f.z; const lat = dx * f.z - dz * f.x;
        if (along > 0 && along < sp * 2.2 + 4 && Math.abs(lat) < 3.2) {
          const now = ctx.now(); P.dodged ||= new Map(); if (now - (P.dodged.get(car.id) ?? -99) < 4) continue; P.dodged.set(car.id, now);
          if (this.noDodge || (!this.forceDodge && Math.random() < 0.4)) { n.stop(); n.playAnim('idle'); P.mode = 'shaken'; P.fleeT = 2.5; n.face(car.pos); n.say(pick(['Whoa!', 'No no no!', 'Hey!']), { seconds: 2 }); continue; } // froze in the headlights
          const side = lat >= 0 ? 1 : -1; walkPath(P, [{ x: n.position.x + f.z * side * 4, z: n.position.z - f.x * side * 4 }], RUN); P.mode = 'flee';
          if (Math.random() < 0.6) n.say(pick(['Whoa!', 'Hey! Slow down!', 'Jesus!', 'Watch it, idiot!', 'Are you crazy?!']), { seconds: 2.5 }); G.bus.emit('vehicles:dodge', { id: P.def.id, carId: car.id }); } }
    },
    startTalk(id, secs = 25) { const P = peds.get(id); if (!P) return null; P.mode = 'talk'; P.talkT = secs; P.n.stop(); P.n.playAnim('idle'); P.n.face(G.player.position); return P; },
    get: (id) => peds.get(id), PEOPLE,
    toJSON() { return {}; },
  };
  function hide(P) { const n = P.n; n.stop(); n.visible = n.root.visible = false; P.mode = 'hidden'; }
  function flee(P, pos, kind) {
    const n = P.n; const dx = n.position.x - pos.x, dz = n.position.z - pos.z; const L = Math.hypot(dx, dz) || 1; const far = kind === 'gunshot' ? 22 : 12;
    let tx = n.position.x + (dx / L) * far, tz = n.position.z + (dz / L) * far; tx = Math.max(-56, Math.min(56, tx)); tz = Math.max(-56, Math.min(56, tz));
    if (P.mode === 'inside' || P.mode === 'hidden') return;
    walkPath(P, [{ x: tx, z: tz }], RUN); P.mode = 'flee';
    if (Math.random() < 0.7) n.say(kind === 'gunshot' ? pick(['Oh my God!', 'Gun! Run!', 'Somebody call 911!', 'Get down!']) : pick(['Oh no!', 'Somebody help!', 'Call 911!', 'Oh my God, he hit him!']), { seconds: 3 });
  }
}
