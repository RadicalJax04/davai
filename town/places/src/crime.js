// Crime outside the shop. Spending is real, so is stealing - and it is a crime the perception + police layers handle:
//  - shoplifting: "pocket it" at a shelf; any staff (or co-worker) who can see you (G.perception.sees, real line of
//    sight) catches it.
//  - robbery: hold a gun on the cashier / teller / bartender / waitress / clerk (HUMAN mode, gun drawn, aimed at them
//    ~1.5 s, or say "this is a robbery") - they hand over the register / teller drawer, then call 911.
//  - break-in: crowbar on a closed business door (alarm at the bank, gas station, hardware store).
//  - Detroit mode: Pantry Plus can be held up at night while you are inside (scripted robber S11; draw on him and he
//    fights through the combat module's api.attack).
// Every crime becomes a perception incident (witness co-workers learn what they saw) + 'places:crime'. Police: the
// emergency module only dispatches to the shop's address today, so places runs its own response (two officers walk
// up and arrest you: fine/bond, guns confiscated as evidence, a night in the county jail) and emits 'places:police'.
import { fmt } from './money.js';

const TILL = { diner: [120, 300], gas: [150, 380], bar: [200, 520], hardware: [250, 620], bank: [2200, 4800] };
const say = (s, t, o) => (s?.extSay ? s.extSay(t, o?.seconds) : s?.npc?.alive && s.npc.say(t, o)); // extSay: emergency's officers (own voices)

export function makeCrime(G, P) {
  const C = P.sec.crime ||= { wanted: null, record: [], robbedDay: {}, detroitDay: -1 };
  const X = {};
  const per = () => G.perception || G.modules.npcmind?.perception || null;
  const coworkersHere = (p) => G.npcs.list().filter((n) => /^P(0[2-9]|1[01])$/.test(n.id) && n.visible && n.alive && P.places.at(n.position.x, n.position.z) === p);
  const sees = (id) => { const pc = per(); if (pc?.sees) { try { return pc.sees(id, 'player'); } catch { /* fall through */ } } const n = G.npcs.get(id); return !!n && n.visible && Math.hypot(n.position.x - G.player.position.x, n.position.z - G.player.position.z) < 10; };
  const witnesses = (p) => [...P.staff.list.values()].filter((s) => s.place === p.id && s.npc.visible && s.npc.alive && s.def.role !== 'robber' && sees(s.id));

  X.wanted = () => C.wanted; X.recognised = (s) => !!C.wanted && (s.place === C.wanted.place || C.wanted.level >= 3 || (C.wanted.seenBy || []).includes(s.id));
  function incident(kind, p, extra = {}) {
    const pc = per(); const id = `places-${kind}-${Date.now().toString(36)}`; const pos = { x: G.player.position.x, y: 1.2, z: G.player.position.z };
    const inc = { id, kind, actor: extra.actor || 'player', victim: extra.victim || p.id, weapon: extra.weapon || null, where: p.name, pos, when: G.clock.stamp() };
    if (pc?.incidents?.set) { pc.incidents.set(id, inc); G.bus.emit('perception:incident', inc); }
    for (const n of coworkersHere(p)) if (pc?.sees?.(n.id, extra.actor || 'player')) pc.learn?.(n.id, `${kind}:${id}`, extra.text || `I saw Gene ${kind === 'robbery' ? 'rob' : kind === 'shoplifting' ? 'steal from' : 'break into'} ${p.name}`, 3, 'saw', inc);
    return inc;
  }
  function crime(kind, p, level, o = {}) {
    const inc = incident(kind, p, o); const w = { kind, place: p.id, placeName: p.name, level: Math.max(level, C.wanted?.level || 0), at: G.clock.t, seenBy: o.seenBy || [], loot: (C.wanted?.loot || 0) + (o.loot || 0), inc: inc.id };
    C.wanted = w; C.record.push({ kind, place: p.id, t: G.clock.stamp(), loot: o.loot || 0 }); G.bus.emit('places:crime', { kind, place: p.id, level: w.level, loot: o.loot || 0, witnesses: w.seenBy });
    G.hud.setStatus('places-wanted', `WANTED - ${kind} at ${p.name}`); G.save.dirty = true;
    if (o.police !== false) X.police(p, o.delay ?? 60, kind);
  }

  // ---------------- shoplifting (shelves: right-click / inspect = "Pocket something")
  const SHELF = { snacks: ['chips', 'jerky', 'candy'], drinks: ['energydrink', 'water'], auto: ['washer', 'scraper'], TOOLS: ['tapemeasure', 'crowbar', 'flashlight'], ELECTRICAL: ['flashlight'], PLUMBING: ['ducttape'], FASTENERS: ['ducttape', 'gloves'], PAINT: ['icemelt', 'gloves'] };
  X.shelfItems = (p, kind) => (SHELF[kind] || []).map((id) => p.cfg.menu.find((m) => m.id === id)).filter(Boolean);
  X.shelf = (p, b) => {
    const kind = b.act.split(':')[1]; const items = X.shelfItems(p, kind); if (!items.length) return;
    const el = document.createElement('div'); el.className = 'pl-menu';
    el.innerHTML = `<table>${items.map((m) => `<tr><td>${m.name}</td><td class="pr">${fmt(m.price)}</td><td><button data-buy="${m.id}">Take to the counter</button> <button class="ghost" data-steal="${m.id}">Pocket it</button></td></tr>`).join('')}</table><p class="dim">Pocketing it is shoplifting.</p>`;
    const panel = G.ui.openPanel({ name: 'places-shelf', title: b.name, element: el, width: 560, cls: 'pl-panel' });
    el.querySelectorAll('[data-buy]').forEach((x) => (x.onclick = () => { panel.close(); P.act(p, { act: 'menu', pre: x.dataset.buy }, {}); }));
    el.querySelectorAll('[data-steal]').forEach((x) => (x.onclick = () => { panel.close(); X.steal(p, items.find((m) => m.id === x.dataset.steal)); }));
  };
  X.shoplift = (p, b) => X.shelf(p, b);
  X.steal = (p, m) => {
    G.inventory.add(P.items.idFor(m), 1); const w = witnesses(p); const co = coworkersHere(p).filter((n) => sees(n.id));
    if (!w.length && !co.length) { G.hud.toast(`You slip the ${m.name.toLowerCase()} into your coat. Nobody saw.`, 'warn', 3); G.bus.emit('places:stole', { place: p.id, item: m.id, seen: false }); return; }
    const s = w[0]; if (s) { s.npc.face({ x: G.player.position.x, z: G.player.position.z }); say(s, `Hey! You gonna pay for that ${m.name.split(',')[0].toLowerCase()}?`); }
    G.bus.emit('places:stole', { place: p.id, item: m.id, seen: true });
    crime('shoplifting', p, 1, { seenBy: w.map((x) => x.id).concat(co.map((n) => n.id)), loot: m.price, delay: 90, text: `I saw Gene pocket a ${m.name} at ${p.name} without paying` });
  };

  // ---------------- robbery at gunpoint
  let aimT = 0; let aimId = null;
  const gunDrawn = () => G.player.mode === 'human' && (G.inventory.held()?.def?.tags || []).some((t) => t === 'gun' || t === 'weapon') && G.inventory.held()?.def?.id === 'glock19';
  X.update = (dt) => {
    const p = P.current(); if (!p || !gunDrawn()) { aimT = 0; aimId = null; return; }
    const { o, d } = G.player.aim(); const hit = G.world.raycast(o, d, 8, { people: true }); const s = hit?.what === 'npc' ? P.staff.get(hit.npcId) : null;
    if (s && s.place === p.id && P.activities.server(p) === s) { if (aimId !== s.id) { aimId = s.id; aimT = 0; } aimT += dt; if (aimT > 1.4) { aimT = -999; X.rob(p, s); } }
    else if (s?.def.role === 'robber') { if (!s._fight) { s._fight = true; G.modules.combat?.api?.attack?.(s.id, 'player', 'glock19'); say(s, 'Back off!'); } }
    else { aimT = 0; aimId = null; }
  };
  G.bus.on('npcmind:playerSaid', ({ text }) => { const p = P.current(); if (!p || !gunDrawn()) return; if (/\b(robbery|stick ?up|hold ?up|give me (the|all the|your) (money|cash)|empty the (register|drawer|till))\b/i.test(text)) { const s = P.activities.server(p); if (s) X.rob(p, s); } });
  X.rob = (p, s) => {
    const day = Math.floor(G.clock.t / 1440); if (C.robbedDay[p.id] === day) { say(s, "There's nothing left in here! You already took it!"); return; }
    C.robbedDay[p.id] = day; const [a, b] = TILL[p.kind]; const loot = Math.round(a + Math.random() * (b - a));
    s.npc.face({ x: G.player.position.x, z: G.player.position.z }); s.npc.playAnim('idle');
    say(s, { diner: 'Okay, okay! Take it, just take it, hon!', gas: 'Oh my God. Okay. Here, here, take it.', bar: 'Easy, easy. It\'s yours.', hardware: 'Gene? Lord. Okay. Here.', bank: 'Please don\'t hurt anybody. Here it is.' }[p.kind] || 'Take it!', { seconds: 4 });
    setTimeout(() => { P.money.addCash(loot, `Robbery: ${p.name}`, p.name, true); G.hud.toast(`${s.def.first} hands over ${fmt(loot)}.`, 'warn', 4); }, 1800);
    const w = witnesses(p).map((x) => x.id).concat(coworkersHere(p).filter((n) => sees(n.id)).map((n) => n.id));
    crime('robbery', p, 3, { seenBy: w, loot, weapon: 'glock19', victim: s.id, delay: p.kind === 'bank' ? 35 : 55, text: `I saw Gene hold up ${p.name} with a gun` });
  };
  // ---------------- break-in with the crowbar
  X.breakIn = (p) => {
    if (!p.doorBlock || p.doorBlock.forced) { G.hud.toast('That door won\'t give.', 'info', 2); return; }
    if (p.doorBlock.town) { if (!G.town?.doors?.isLocked?.(p.id)) { G.hud.toast('That door won\'t give.', 'info', 2); return; } G.town.doors.lock(p.id, false, { forced: true }); p.doorBlock.forced = true; }
    else { p.doorBlock.rm(); p.doorBlock.rm = () => {}; p.doorBlock.forced = true; } G.hud.toast(`You pry the door of ${p.name}.${['bank', 'gas', 'hardware'].includes(p.kind) ? ' An alarm starts ringing.' : ''}`, 'warn', 4);
    crime('burglary', p, 2, { delay: ['bank', 'gas', 'hardware'].includes(p.kind) ? 45 : 240, police: ['bank', 'gas', 'hardware'].includes(p.kind) });
  };
  X.spotted = (p, s) => { C.wanted.seenBy = [...new Set([...(C.wanted.seenBy || []), s.id])]; X.police(p, 50, 'spotted'); };

  // ---------------- police: the emergency module's patrol car + officers drive the town roads to the address and hand
  // the arrest back to us (X.arrest); without the emergency module our own two deputies walk up (fallback)
  let response = null; X._reset = () => { response = null; C.wanted = null; G.hud.setStatus('places-wanted', null); }; // tests
  X.police = (p, delaySec, why, at = null) => {
    if (response) return; const em = G.modules.emergency?.api; const pt = p ? p.fr.toWorld(p.fr.doorX, -2) : at || { x: G.player.position.x, z: G.player.position.z };
    if (em?.dispatchPolice) {
      const R = (response = { p, t: Infinity, why, phase: 'emergency', at });
      em.dispatchPolice({ placeId: p?.id || null, x: pt.x, z: pt.z, why, eta: delaySec, wanted: () => !!C.wanted,
        onScene: (cops) => { if (response !== R) return; if (!cops?.length) { response = null; G.bus.emit('places:police', { phase: 'searching' }); return; }
          R.cops = cops.map((r) => ({ id: r.id, npc: r.npc, ext: true, extSay: (t, secs) => r.say(t, secs) })); X.arrest(R); } });
      G.bus.emit('places:police', { phase: 'dispatched', via: 'emergency', place: p?.id || null, eta: delaySec }); return;
    }
    response = { p, t: delaySec, why, phase: 'coming', at }; G.bus.emit('places:police', { phase: 'dispatched', via: 'places', place: p?.id || null, eta: delaySec });
  };
  // drunk driving (vehicles module: seen by police while drunk, or a crash): pulled over, then the arrest flow
  X.dui = (o = {}) => {
    if (response && C.wanted?.kind === 'drunk driving') return;
    C.wanted = { kind: 'drunk driving', place: null, placeName: 'the road', level: Math.max(2, C.wanted?.level || 0), at: G.clock.t, seenBy: [], loot: C.wanted?.loot || 0 };
    C.record.push({ kind: 'drunk driving', place: null, t: G.clock.stamp(), loot: 0 }); G.bus.emit('places:crime', { kind: 'drunk driving', place: null, level: 2, loot: 0, witnesses: [], why: o.why });
    G.hud.setStatus('places-wanted', 'WANTED - drunk driving'); G.save.dirty = true;
    G.hud.toast(o.why === 'crash' ? 'You crashed, drunk. Somebody is calling the police.' : 'Red and blue lights behind you. Pull over.', 'bad', 5);
    setTimeout(() => { try { G.modules.vehicles?.api?.exit?.(); } catch { /* */ } }, 2500);
    X.police(null, o.why === 'police' ? 4 : 35, 'drunk driving', { x: o.x ?? G.player.position.x, z: o.z ?? G.player.position.z });
  };
  X.tick = async (dt) => {
    if (!response) { if (C.wanted && G.clock.t - C.wanted.at > 1440 * 3) { C.wanted = null; G.hud.setStatus('places-wanted', null); } return; }
    const R = response; R.t -= dt;
    if (R.phase === 'coming' && R.t <= 0) {
      R.phase = 'arriving'; const here = P.current(); const near = here || (R.p && Math.hypot(G.player.position.x - R.p.center.x, G.player.position.z - R.p.center.z) < 80 ? R.p : null);
      if (!near && !R.at && !G.world.inside(G.player.position.x, G.player.position.z)) { response = null; G.hud.toast('A sheriff\'s cruiser rolls past slowly. They\'re looking for someone.', 'warn', 5); G.bus.emit('places:police', { phase: 'searching' }); return; }
      const start = near ? near.fr.toWorld(near.fr.doorX, -3) : { x: G.player.position.x + 6, z: G.player.position.z + 6 };
      R.cops = []; for (const [i, id] of ['S09', 'S10'].entries()) { const s = P.staff.get(id) || await P.staff.spawn(id, { x: start.x + i * 0.8, z: start.z, yaw: 0 }, { use: 'Talk' }); P.staff.show(s, true); s.place = near?.id || null; P.staff.placeAt(s.npc, { x: start.x + i * 0.8, z: start.z, yaw: 0 }); R.cops.push(s); }
      say(R.cops[0], 'Kosciusko County Sheriff! Gene Haverstock, stay right where you are!', { seconds: 4 }); G.bus.emit('places:police', { phase: 'arrived', place: near?.id || null });
      const walk = (s, k) => { const pp = G.player.position; const pts = near ? [near.fr.toWorld(near.fr.doorX, -0.6), near.fr.toWorld(near.fr.doorX, 1.2), { x: pp.x + (k ? 0.9 : -0.9), z: pp.z + 0.9 }] : [{ x: pp.x + (k ? 0.9 : -0.9), z: pp.z + 1 }]; return P.staff.walk(s.npc, pts, { speed: 1.9 }); };
      await Promise.all(R.cops.map(walk)); if (!R.cops.some((s) => s.npc.alive)) { response = null; C.wanted.level = 5; G.hud.toast('Officers down. The state police are on their way.', 'bad', 6); return; }
      X.arrest(R);
    }
  };
  X.arrest = (R) => {
    const w = C.wanted || { kind: R.why, level: 1, loot: 0 }; const cop = R.cops.find((s) => s.npc.alive);
    say(cop, `Hands where I can see 'em. You're under arrest for ${w.kind}.`, { seconds: 4 }); G.player.freeze('places-arrest', true);
    setTimeout(() => {
      const fade = document.createElement('div'); fade.className = 'pl-fade on'; fade.innerHTML = `<div><b>Kosciusko County Jail, Warsaw</b><p>Booked for ${w.kind}. ${w.loot ? `${fmt(w.loot)} recovered as evidence. ` : ''}${G.inventory.has('glock19') ? 'Your Glock was seized. ' : ''}Released on bond the next morning.</p></div>`; document.body.appendChild(fade);
      const fine = { shoplifting: 250, burglary: 1500, robbery: 5000, spotted: 250, 'drunk driving': 1200 }[w.kind] || 500 * w.level;
      if (w.loot) P.money.takeCash(Math.min(P.money.cash(), w.loot), 'Evidence (recovered)', 'Sheriff'); P.money.fine(fine, `Bond / fines (${w.kind})`);
      if (G.inventory.has('glock19')) G.inventory.remove('glock19', 1);
      for (const s of R.cops) if (!s.ext) P.staff.show(s, false); C.wanted = null; G.hud.setStatus('places-wanted', null);
      const t = G.clock.t; let next = Math.floor(t / 1440) * 1440 + 7 * 60; while (next < t + 300) next += 1440; /* 07:00, at least 5 h in a cell */ G.clock.set(next); const pk = G.world.spawnPoints.parking; G.player.teleport(pk.x, pk.z, Math.PI);
      G.player.freeze('places-arrest', false); response = null; G.bus.emit('places:police', { phase: 'arrested', kind: w.kind, fine });
      setTimeout(() => { fade.classList.remove('on'); setTimeout(() => fade.remove(), 900); }, 4200);
    }, 3500);
  };
  // staff killed / hurt by the player = a crime too
  G.bus.on('combat:death', (e) => { const s = P.staff.get(e.targetId); if (!s || s.def.role === 'robber' || /^S(09|10)$/.test(s.id)) return; const p = P.places.byId.get(s.place); if (p) crime('homicide', p, 4, { victim: s.id, delay: 40 }); });

  // ---------------- Detroit mode: the gas station gets held up at night while you're in it
  let det = null;
  X.detroit = (p) => {
    if (!G.settings.get('detroitMode') || p.kind !== 'gas') return; const day = Math.floor(G.clock.t / 1440); const h = G.clock.minuteOfDay() / 60;
    if (C.detroitDay === day || !(h >= 19 || h < 5) || Math.random() > (X.forceDetroit ? 1 : 0.35)) return; C.detroitDay = day;
    clearTimeout(det); det = setTimeout(() => X.robberIn(p), (X.forceDetroit ? 2 : 15 + Math.random() * 25) * 1000);
  };
  // where a robbery at this place happens (combat's spawnRobberyAt): door, a spot outside, inside stands, the till, the kerb
  X.robberySpot = (p) => {
    if (!p) return null; const W = (x, z) => { const q = p.fr.toWorld(x, z); return [q.x, q.z]; }; const dx = p.fr.doorX; const L = p.L || {};
    const sv = P.activities.server?.(p); const till = L.register && L.counter ? W(L.register.x + 0.2, L.counter.z0 - 0.9) : sv ? [sv.npc.position.x, sv.npc.position.z] : W(dx, 4);
    const out = W(dx, -3.5); let kerb = out; let bd = Infinity; const R = G.town?.roads; const prop = new Set((R?.nodes || []).filter((n) => n.property).map((n) => n.id));
    for (const e of R?.edges || []) { if (e.cls === 'drive' || prop.has(e.a) || prop.has(e.b)) continue; for (const ln of [e.lane_ab, e.lane_ba]) for (let k = 0; ln && k < ln.length - 1; k++) { // the getaway car stops on the nearest lane
      const A = ln[k], B = ln[k + 1]; const L2 = (B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2 || 1; const t = Math.max(0, Math.min(1, ((out[0] - A[0]) * (B[0] - A[0]) + (out[1] - A[1]) * (B[1] - A[1])) / L2));
      const q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; const d = Math.hypot(q[0] - out[0], q[1] - out[1]); if (d < bd) { bd = d; kerb = q; } } } const door = W(dx, -0.3); const yaw = Math.atan2(door[0] - out[0], door[1] - out[1]);
    const r = p.inner; const xs = [r[0], r[2], out[0], kerb[0]], zs = [r[1], r[3], out[1], kerb[1]];
    return { placeId: p.id, name: p.name, door, outside: out, kerb, spawn: out, exit: out, yaw, inside: [W(dx, 2.2), W(dx + 1.3, 3.0), W(dx - 1.3, 3.0)], cash: till, cashierId: sv?.id || null,
      rect: [Math.min(...xs) - 3, Math.min(...zs) - 3, Math.max(...xs) + 3, Math.max(...zs) + 3] };
  };
  X.robberIn = async (p) => {
    if (P.current() !== p) return;
    const cb = G.modules.combat?.api; if (cb?.spawnRobberyAt) { cb.spawnRobberyAt({ placeId: p.id, count: 1, byCar: true }); return; } // combat's robbers + brains (fallback below) const door = p.fr.toWorld(p.fr.doorX, -1.5); const s = P.staff.get('S11') || await P.staff.spawn('S11', { x: door.x, z: door.z, yaw: 0 }, { use: null, title: 'Stranger', place: p.id });
    s.place = p.id; s._fight = false; P.staff.show(s, true); P.staff.placeAt(s.npc, { x: door.x, z: door.z, yaw: 0 }); const cashier = P.activities.server(p);
    const L = p.L; const front = p.fr.toWorld(L.register.x + 0.2, L.counter.z0 - 0.9);
    G.bus.emit('places:robbery', { place: p.id, phase: 'in' }); G.modules.combat?.api && G.bus.emit('combat:robbery:incoming', { id: 'places-gas', entry: p.id, byCar: false, count: 1 });
    await P.staff.walk(s.npc, [p.fr.toWorld(p.fr.doorX, 0.6), front], { speed: 1.8 }); if (!s.npc.alive) return;
    s.npc.face({ x: cashier?.npc.position.x ?? front.x, z: cashier?.npc.position.z ?? front.z }); say(s, 'Nobody move! Empty the register, NOW!', { seconds: 4 });
    setTimeout(() => say(cashier, 'Okay! Okay, don\'t shoot, please!', { seconds: 3 }), 1500);
    setTimeout(async () => { if (!s.npc.alive) return; say(s, 'Don\'t follow me.', { seconds: 2 }); await P.staff.walk(s.npc, [p.fr.toWorld(p.fr.doorX, 0.6), p.fr.toWorld(p.fr.doorX, -6)], { speed: 2.6 }); P.staff.show(s, false);
      G.bus.emit('places:robbery', { place: p.id, phase: 'gone' }); say(cashier, 'Oh my God. I gotta call 911.'); }, 9000);
    incident('robbery', p, { actor: 'S11', text: 'I saw a masked man rob Pantry Plus at gunpoint', victim: cashier?.id }); // witnesses: co-workers there
  };
  return X;
}
