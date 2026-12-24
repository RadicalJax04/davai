// What you do inside: order from a menu (diner / bar: served to your seat by the waitress / bartender; store / hardware:
// into the inventory), pay with cash or the company card, sit in a booth or on a stool, eat and drink what was served,
// the bank teller and ATM, gas pumps (fuel hook for the vehicles module), the jukebox.
import * as THREE from 'three';
import { fmt } from './money.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROLE_AT = { diner: ['S01'], gas: ['S03'], bar: ['S04'], hardware: ['S07'], bank: ['S08'] };
const SPORT = new Set(['magazine', 'ammo']);
const TANK = 26; // gallons, Gene's pickup

export function makeActivities(G, P) {
  const A = { orders: [], served: [], seat: null, refusedUntil: {} };
  const server = (p) => ROLE_AT[p.kind].map((id) => P.staff.get(id)).find((s) => s && s.npc.visible && s.npc.alive && s.place === p.id) || null;
  const inv = (id) => `pl_${id}`;

  // ---------------- menus
  A.openMenu = (p, o = {}) => {
    const sv = server(p); if (!sv) { G.hud.toast('Nobody is at the counter right now.', 'info', 3); return; }
    if ((A.refusedUntil[p.id] || 0) > G.clock.t) { sv.npc.say(p.kind === 'bar' ? "I'm cutting you off, Gene. Water's free." : "I'm not serving you right now."); return; }
    if (P.crime?.wanted?.() && P.crime.recognised(sv)) { sv.npc.say("You've got some nerve coming back in here."); P.crime.spotted(p, sv); return; }
    let items = (p.cfg.menu || []).filter((m) => (o.filter ? o.filter(m) : true));
    if (p.kind === 'hardware' && !o.sport) items = items.filter((m) => !SPORT.has(m.id));
    if (o.sport) items = items.filter((m) => SPORT.has(m.id));
    const qty = Object.fromEntries(items.map((m) => [m.id, o.pre === m.id ? 1 : 0]));
    const el = document.createElement('div'); el.className = 'pl-menu';
    const verb = p.kind === 'diner' || p.kind === 'bar' ? 'Order' : 'Buy';
    const render = () => {
      const total = items.reduce((s, m) => s + m.price * qty[m.id], 0);
      el.innerHTML = `<div class="pl-menu-head"><b>${esc(p.name)}</b><span class="dim">${esc(sv.def.first)} - ${esc(sv.def.role)}</span></div>
        <table>${items.map((m) => `<tr><td>${esc(m.name)}${m.desc ? `<div class="dim">${esc(m.desc)}</div>` : ''}</td><td class="pr">${fmt(m.price)}</td>
          <td class="q"><button data-d="${m.id}" ${qty[m.id] ? '' : 'disabled'}>-</button><span>${qty[m.id]}</span><button data-i="${m.id}">+</button></td></tr>`).join('')}</table>
        <div class="pl-total">Total <b>${fmt(total)}</b>${p.kind === 'diner' ? '<span class="dim"> + tip on the table</span>' : ''}</div>
        ${total > 0 ? P.money.payButtons(total, p.cfg.card !== false) : `<p class="dim">Pick something (+). ${verb === 'Order' ? 'It comes to your seat.' : 'It goes in your inventory.'}</p>`}`;
      el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { qty[b.dataset.i] = Math.min(9, qty[b.dataset.i] + 1); render(); }));
      el.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { qty[b.dataset.d] = Math.max(0, qty[b.dataset.d] - 1); render(); }));
      el.querySelectorAll('[data-pay]').forEach((b) => (b.onclick = () => {
        const picked = items.filter((m) => qty[m.id]).map((m) => ({ ...m, n: qty[m.id] })); const tot = picked.reduce((s, m) => s + m.price * m.n, 0);
        if (!P.money.pay(tot, b.dataset.pay, picked.map((m) => `${m.n}x ${m.name}`).join(', '), p.name)) return;
        panel.close(); A.fulfil(p, sv, picked, b.dataset.pay);
      }));
    };
    const panel = G.ui.openPanel({ name: 'places-menu', title: o.title || (p.kind === 'diner' ? 'Menu' : p.kind === 'bar' ? 'Drinks & bar food' : p.name), element: el, width: 560, cls: 'pl-panel' });
    render(); sv.npc.face({ x: G.player.position.x, z: G.player.position.z }); G.bus.emit('places:menu', { id: p.id });
    return panel;
  };

  // ---------------- after paying
  A.fulfil = (p, sv, picked, how) => {
    G.bus.emit('places:bought', { place: p.id, items: picked.map((m) => ({ id: m.id, n: m.n })), how });
    const serveKinds = p.kind === 'diner' || p.kind === 'bar';
    const toInv = []; const toServe = [];
    for (const m of picked) {
      if (m.id === 'pool') { P.games?.poolCredits(m.n); continue; }
      if (m.id === 'prepay20' || m.id === 'prepay40') { P.sec.prepaid = (P.sec.prepaid || 0) + m.price * m.n; G.hud.toast(`${fmt(P.sec.prepaid)} on pump 1 or 2. Go fuel up.`, 'good', 4); continue; }
      if (serveKinds && !m.toGo) for (let i = 0; i < m.n; i++) toServe.push(m); else toInv.push(m);
    }
    for (const m of toInv) { const r = G.inventory.add(P.items.idFor(m), m.n); if (r === false || r === 0) G.hud.toast('Your inventory is full.', 'bad', 3); }
    if (toInv.length) { G.hud.toast(`Bought: ${toInv.map((m) => `${m.n > 1 ? m.n + 'x ' : ''}${m.name}`).join(', ')}`, 'good', 4); sv.npc.say(pick(['There ya go.', 'Have a good one.', 'Stay warm out there.', 'Need a bag?'])); }
    if (toServe.length) {
      const seat = A.seat?.place === p.id ? A.seat.i : nearestSeat(p, G.player.position); A.order(p, sv, toServe, seat);
      sv.npc.say(p.kind === 'bar' ? pick(['Comin\' up.', 'You got it.']) : pick(['Be right out, hon.', 'Comin\' right up, sugar.', 'I\'ll put that right in.']));
    }
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function nearestSeat(p, pos, free = true) { const L = p.L; let best = 0, bd = 1e9; (L.seats || []).forEach((s, i) => { if (free && A.taken(p, i)) return; const w = p.fr.toWorld(s.x, s.z); const d = Math.hypot(w.x - pos.x, w.z - pos.z); if (d < bd) { bd = d; best = i; } }); return best; }
  A.nearestSeat = nearestSeat;

  // ---------------- serving (waitress walks the nav graph: kitchen pass -> the table)
  A._q = {}; A.order = (p, ...a) => (A._q[p.id] = (A._q[p.id] || Promise.resolve()).then(() => doOrder(p, ...a)).catch((e) => console.warn('[places] order', e))); // one queue per place
  const doOrder = async (p, sv, items, seatIdx, o = {}) => {
    const L = p.L; const seat = L.seats[seatIdx]; const ord = { p, items, seatIdx, t: G.clock.t }; A.orders.push(ord);
    const w = (lx, lz) => p.fr.toWorld(lx, lz);
    const route = (from, to) => navRoute(L.nav, from, to).map(([x, z]) => w(x, z));
    const tablePt = seat.booth != null ? L.booths[seat.booth].front : { x: seat.x + (seat.stool && p.kind === 'diner' ? 0 : 0), z: seat.z };
    if (p.kind === 'diner') {
      const n = sv.npc; const here = p.fr.toLocal(n.position.x, n.position.z);
      await P.staff.walk(n, route([here.x, here.z], L.nav.nodes.passS), { anim: 'idle', yaw: p.fr.yaw(0) });
      if (!o.quick) await sleep(seat.stool ? 6000 : 9000); // the cook plates it
      P.staff.get('S02')?.npc.say?.(pick(['Order up!', 'Pickup!', 'Order up, Darla.']), { seconds: 2 });
      if (seat.stool) { await P.staff.walk(n, route(L.nav.nodes.passS, [seat.x, L.counter.z1 + 0.5]), { anim: 'idle', yaw: p.fr.yaw(0) }); }
      else { await P.staff.walk(n, route(L.nav.nodes.passS, [tablePt.x, tablePt.z]), { anim: 'idle' }); n.face(w(L.booths[seat.booth].x, L.booths[seat.booth].z)); }
      A.place(p, seatIdx, items, o); if (!o.silent) n.say(pick(['Here ya go, hon. Holler if you need anything.', 'Careful, plate\'s hot.', 'Enjoy. Pie\'s fresh today.']));
      await sleep(2500); await P.staff.walk(n, route(p.fr.toLocal(n.position.x, n.position.z), L.nav.nodes.back), { anim: 'idle', yaw: p.fr.yaw(0) });
    } else { // bar: the bartender pours and sets it on the bar (or brings food to a table seat)
      const n = sv.npc; await sleep(2500); n.playAnim('work'); await sleep(2000); n.playAnim('idle'); A.place(p, seatIdx, items, o);
    }
    A.orders.splice(A.orders.indexOf(ord), 1);
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function navRoute(nav, from, to) { // nearest node to each end, BFS between them
    const N = nav.nodes; const names = Object.keys(N); const near = (pt) => names.reduce((b, k) => (Math.hypot(N[k][0] - pt[0], N[k][1] - pt[1]) < Math.hypot(N[b][0] - pt[0], N[b][1] - pt[1]) ? k : b), names[0]);
    const a = near(from), b = near(to); const prev = { [a]: null }; const q = [a];
    while (q.length) { const c = q.shift(); if (c === b) break; for (const [u, v] of nav.edges) { const nx = u === c ? v : v === c ? u : null; if (nx && !(nx in prev)) { prev[nx] = c; q.push(nx); } } }
    const path = []; for (let c = b; c; c = prev[c]) path.unshift(N[c]); return [...path, to];
  }
  A.navRoute = navRoute;

  // plates / mugs / glasses on the table in front of a seat; each one is "Eat" / "Drink"
  const MAT = {}; const mat = (c, r = 0.5, o = {}) => (MAT[c + ':' + r] ||= new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o }));
  function dishMesh(m) {
    const g = new THREE.Group(); const k = m.kind;
    if (k === 'drink' || k === 'cup' || k === 'mug') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 12), mat(0xf2efe8, 0.4)); c.position.y = 0.05; g.add(c); const t = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), mat(m.id === 'cocoa' ? 0x5a3220 : 0x2a1608, 0.2)); t.rotation.x = -Math.PI / 2; t.position.y = 0.09; g.add(t); }
    else if (k === 'beer' || k === 'glass' || k === 'bottle') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.16, 12), mat(m.id === 'pop' ? 0x3a1a10 : 0xd89a2a, 0.15, { transparent: true, opacity: 0.85 })); c.position.y = 0.08; g.add(c); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.02, 12), mat(0xf6f0e0, 0.6)); f.position.y = 0.165; if (m.id !== 'pop') g.add(f); }
    else if (k === 'shot') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.06, 10), mat(0xb8741a, 0.15, { transparent: true, opacity: 0.85 })); c.position.y = 0.03; g.add(c); }
    else { const pl = new THREE.Mesh(k === 'basket' ? new THREE.BoxGeometry(0.22, 0.05, 0.15) : new THREE.CylinderGeometry(0.13, 0.11, 0.02, 20), mat(0xf4f1ea, 0.35)); pl.position.y = 0.01; g.add(pl);
      const col = { eggs: 0xe8c04a, pancakes: 0xc8893a, biscuits: 0xd8cfb8, tenderloin: 0xc49a4a, meatloaf: 0x6a3a26, burger: 0x8a5a2a, chili: 0x7a2a14, grilledcheese: 0xe0a83a, pie: 0xeedd9a, wings: 0xb8451a, pretzel: 0x9a5a20 }[m.id] || 0xb08050;
      const f = new THREE.Mesh(k === 'bowl' ? new THREE.SphereGeometry(0.08, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.BoxGeometry(m.id === 'pie' ? 0.08 : 0.14, 0.04, m.id === 'pie' ? 0.1 : 0.1), mat(col, 0.7)); f.position.y = k === 'bowl' ? 0.02 : 0.04; if (k === 'bowl') f.scale.y = 0.6; g.add(f); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); return g;
  }
  A.place = (p, seatIdx, items, o = {}) => {
    const L = p.L; const seat = L.seats[seatIdx]; const tbl = seat.table; const yTop = p.kind === 'bar' && seat.stool ? L.bar.y : seat.stool ? (L.counter?.y ?? 1.06) : 0.76;
    items.forEach((m, k) => {
      const off = (k - (items.length - 1) / 2) * 0.17; const lt = { x: tbl.x, z: tbl.z };
      // spread along the table edge facing the seat
      const sy = seat.yaw; const ex = Math.cos(sy), ez = -Math.sin(sy); lt.x += ex * off; lt.z += ez * off;
      const wp = p.fr.toWorld(lt.x, lt.z); const mesh = dishMesh(m); mesh.position.set(wp.x, p.floorY + yTop, wp.z); G.scene.add(mesh);
      const dish = { id: `places:dish${++dishN}`, m, mesh, p, owner: o.owner || 'player' }; A.served.push(dish);
      if (dish.owner === 'player') dish.h = G.interact.register({ id: dish.id, kind: 'thing', name: m.name, sphere: { center: [wp.x, p.floorY + yTop + 0.06, wp.z], r: 0.14 }, reach: 2.0,
        prompts: { use: /drink|cup|beer|glass|shot|can|mug/.test(m.kind) ? 'Drink' : 'Eat' }, onUse: () => A.consume(dish) });
    });
  };
  let dishN = 0;
  A.consume = (dish) => {
    P.effects.consume(dish.m); dish.h?.remove(); G.bus.emit('places:ate', { place: dish.p.id, item: dish.m.id });
    // leave an empty plate / glass a while
    dish.mesh.children.slice(1).forEach((c) => (c.visible = false)); setTimeout(() => A.clear(dish), 90_000);
  };
  A.clear = (dish) => { dish.mesh.removeFromParent(); dish.h?.remove(); const i = A.served.indexOf(dish); if (i >= 0) A.served.splice(i, 1); };
  A.clearPlace = (pid, owner) => { for (const d of [...A.served]) if (d.p.id === pid && (!owner || d.owner === owner)) A.clear(d); };

  // ---------------- sitting (any key to stand up)
  A.taken = (p, i) => (P.lunch?.seatsTaken?.(p.id) || new Set()).has(i) || (P.staff.seatTaken?.(p.id, i)) || (A.seat && A.seat.place === p.id && A.seat.i === i);
  A.sit = (p, i) => {
    const s = p.L.seats[i]; const w = p.fr.toWorld(s.x, s.z); const yaw = p.fr.yaw(s.yaw);
    G.player.teleport(w.x, w.z, yaw); G.player.pitch = -0.25; A.seat = { place: p.id, i, h: s.h, yaw, x: w.x, z: w.z }; G.player.freeze('places-sit', true);
    G.hud.toast(`${s.stool ? 'On a stool' : 'In a booth'}. Move to stand up.${p.kind === 'diner' ? ' Order from the menu on the table, or talk to Darla.' : ''}`, 'info', 4);
    G.bus.emit('places:sat', { place: p.id, seat: i });
  };
  A.stand = () => { if (!A.seat) return; G.player.freeze('places-sit', false); A.seat = null; G.bus.emit('places:stood', {}); };
  addEventListener('keydown', (e) => { if (A.seat && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code) && !G.ui.anyOpen() && !document.activeElement?.closest?.('input,textarea')) A.stand(); });
  A.update = () => { // seated eye height: after the player's own camera update, before render
    if (!A.seat) return; const cam = G.camera; const p = G.player.position; p.x = A.seat.x; p.z = A.seat.z; cam.position.set(p.x, p.y + A.seat.h + 0.72, p.z); G.player.eye.copy(cam.position);
  };

  // ---------------- bank: teller + ATM
  A.bank = (p, atm) => {
    const sv = atm ? null : server(p); if (!atm && !sv) { G.hud.toast('No teller at the window.', 'info', 3); return; }
    if (!atm && P.crime?.wanted?.() && P.crime.recognised(sv)) { sv.npc.say('Sir... please wait right there.'); P.crime.spotted(p, sv); return; }
    const W = P.money.W; const el = document.createElement('div'); el.className = 'pl-bank';
    const render = (msg = '') => {
      el.innerHTML = `<div class="pl-menu-head"><b>${atm ? 'Lakeland Savings ATM' : 'Teller window - ' + esc(sv.def.name)}</b><span class="dim">Checking ...0219</span></div>
        <div class="pl-cards"><div class="pl-card ck"><small>Checking balance</small><b>${fmt(W.checking)}</b></div><div class="pl-card cash"><small>Cash on you</small><b>${fmt(W.cash)}</b></div></div>
        <div class="pl-row"><b>Withdraw</b> ${(atm ? [20, 40, 60, 100, 200] : [20, 50, 100, 200, 500]).map((v) => `<button data-w="${v}">${fmt(v)}</button>`).join('')} <input data-wi type="number" min="0" step="${atm ? 20 : 1}" placeholder="other"><button data-wgo>OK</button></div>
        ${atm ? '' : `<div class="pl-row"><b>Deposit</b> <button data-dall>All cash</button> <input data-di type="number" min="0" step="1" placeholder="amount"><button data-dgo>OK</button></div>`}
        <p class="pl-msg">${esc(msg)}</p>${atm ? '<p class="dim">Deposits at the teller (Mon-Fri 9-5, Sat 9-12).</p>' : ''}`;
      const wd = (v) => { v = Math.round(+v * 100) / 100; if (!(v > 0)) return render('Enter an amount.'); if (atm && v % 20) return render('ATM gives twenties only.'); if (atm && v > 500) return render('Daily ATM limit is $500.'); if (P.money.withdraw(v, atm ? 'Lakeland ATM' : 'Lakeland Savings teller')) { render(`Withdrew ${fmt(v)}.`); sv?.npc.say(pick(['Here you are. Anything else today?', 'Twenties okay? There you go.'])); } else render('Insufficient funds.'); };
      el.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => wd(b.dataset.w))); el.querySelector('[data-wgo]').onclick = () => wd(el.querySelector('[data-wi]').value);
      if (!atm) { const dp = (v) => { v = Math.round(+v * 100) / 100; if (!(v > 0)) return render('Enter an amount.'); if (P.money.deposit(v)) { render(`Deposited ${fmt(v)}.`); sv.npc.say('All set. That\'ll show up right away.'); } else render('You don\'t have that much cash on you.'); };
        el.querySelector('[data-dall]').onclick = () => dp(W.cash); el.querySelector('[data-dgo]').onclick = () => dp(el.querySelector('[data-di]').value); }
      el.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
    };
    G.ui.openPanel({ name: 'places-bank', title: atm ? 'ATM' : 'Lakeland Savings Bank', element: el, width: 520, cls: 'pl-panel' }); render();
  };

  // ---------------- fuel (hook: vehicles module may expose api.fuel; else places keeps the tank level)
  const pickup = () => G.modules.vehicles?.S?.byOwner?.get('P01') || G.modules.vehicles?.api?.car?.('P01') || null;
  const fuelApi = () => G.modules.vehicles?.api?.fuel || null;
  A.fuelLevel = (carId = 'car-P01') => { const f = fuelApi(); if (f?.get) return f.get(carId); P.sec.fuel ||= {}; return P.sec.fuel[carId] ?? TANK * 0.35; };
  A.fuelCapacity = (carId = 'car-P01') => fuelApi()?.capacity?.(carId) ?? TANK;
  A.fuelAdd = (carId, gal) => { const f = fuelApi(); if (f?.add) return f.add(carId, gal); P.sec.fuel ||= {}; P.sec.fuel[carId] = Math.min(A.fuelCapacity(carId), A.fuelLevel(carId) + gal); return P.sec.fuel[carId]; };
  A.atPump = (p, pump) => {
    const car = pickup(); const cp = car?.pos || car?.root?.position;
    if (!car || !cp || Math.hypot(cp.x - pump.x, cp.z - pump.z) > 5.5) { G.hud.toast('Pull your pickup up to the pump first.', 'info', 3); return; }
    if (G.modules.vehicles?.S?.player) { G.hud.toast('Shut the engine off and get out first.', 'info', 3); return; }
    const id = car.id || 'car-P01'; const have = A.fuelLevel(id); const cap = A.fuelCapacity(id); const price = p.cfg.fuelPrice; const need = Math.max(0, cap - have);
    const el = document.createElement('div'); el.className = 'pl-bank';
    const prepaid = P.sec.prepaid || 0;
    el.innerHTML = `<div class="pl-menu-head"><b>Pump ${pump.n} - Regular unleaded</b><span class="dim">${fmt(price)}/gal</span></div>
      <p>Tank: <b>${have.toFixed(1)}</b> of ${cap} gal. A fill-up is about <b>${need.toFixed(1)} gal = ${fmt(need * price)}</b>.</p>
      <div class="pl-pay">${prepaid > 0 ? `<button data-f="prepaid">Use ${fmt(prepaid)} prepaid</button>` : ''}<button data-f="card">Pay at pump: company card ...${esc(P.money.W.card)}</button></div>
      <p class="dim">Paying cash? Prepay inside at the counter first.</p>`;
    const panel = G.ui.openPanel({ name: 'places-pump', title: 'Pantry Plus - pay at the pump', element: el, width: 500, cls: 'pl-panel' });
    el.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => {
      let gal = need; let cost = Math.round(gal * price * 100) / 100;
      if (b.dataset.f === 'prepaid') { cost = Math.min(cost, prepaid); gal = cost / price; P.sec.prepaid = Math.round((prepaid - cost) * 100) / 100; P.money.log('cash', 0, `Fuel ${gal.toFixed(2)} gal (prepaid)`, p.name); }
      else if (!P.money.pay(cost, 'card', `Fuel ${gal.toFixed(2)} gal`, p.name)) return;
      panel.close(); A.fuelAdd(id, gal); G.hud.toast(`Pumped ${gal.toFixed(1)} gal for ${fmt(cost)}.${P.sec.prepaid > 0 ? ` ${fmt(P.sec.prepaid)} prepaid left - ask inside for change.` : ''}`, 'good', 5);
      G.bus.emit('places:fueled', { carId: id, gallons: gal, cost, level: A.fuelLevel(id) });
    }));
  };

  A.jukebox = () => { if (!P.money.pay(1, 'cash', 'Jukebox, 3 plays', 'The Rusty Plow')) return; const s = pick(['"Small Town" - the bar\'s favourite', 'a Bob Seger song', 'an old Hank Williams number', '"Back Home Again in Indiana"', 'something by John Mellencamp']); G.hud.toast(`The jukebox plays ${s}.`, 'info', 5); G.bus.emit('places:jukebox', {}); };
  A.server = server;
  return A;
}
